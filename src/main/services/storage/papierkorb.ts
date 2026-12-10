/**
 * Papierkorb (09.12.2026, Explorer Etappe 4; abgestimmt 03.12.2026: „Papierkorb, 30 Tage"): Gelöschtes Material kommt
 * nicht sofort weg, sondern als vollständige Kopie samt Themenbereich hierher – 30 Tage lang wiederherstellbar, danach
 * endgültig gelöscht (beim Auflisten und beim Start aufgeräumt). Gilt in der Exe und am Server gleich (kanaele.ts).
 *
 * NICHT in den Papierkorb kommen Rückmeldungen: Sie enthalten Schülerdaten, das Löschkonzept verlangt das Löschen sofort.
 * Der Papierkorb selbst ist immer verschlüsselt (Elternbriefe nennen Kinder) – Ordner „papierkorb" in lokaleDaten.ts.
 */
import { randomBytes } from 'crypto'
import { erzeugeAblage } from './dokumente'
import { leseThemen, themenZuordnen } from './themen'
import { WEGE } from '../paket/wege'
import type { PaketArt } from '../paket/paket'

export const PAPIERKORB_TAGE = 30
const TAG_MS = 86_400_000

/** Kanal-Anfang → Programm (nur, was in den Papierkorb kommt) */
export const KORB_ARTEN: Record<string, PaketArt> = {
  sheets: 'arbeitsblatt',
  tests: 'vokabeltest',
  exams: 'klassenarbeit',
  kurztests: 'lernzielkontrolle',
  grammarTests: 'grammatiktest',
  elternbriefe: 'elternbrief',
  tafelbilder: 'tafelbild'
}

export interface KorbEintrag {
  /** Kennung im Papierkorb */
  id: string
  art: PaketArt
  docId: string
  name: string
  /** Wann gelöscht (ISO) */
  geloescht: string
  /** Endgültig weg ab (ISO) */
  bis: string
}

const korb = erzeugeAblage('papierkorb', 'Papierkorb')

/** Interne Aufräumarbeiten (stille Arbeitskopien der Fachschaft) löschen ohne Papierkorb */
let korbAus = 0
export function ohneKorb<T>(fn: () => T): T {
  korbAus++
  try {
    return fn()
  } finally {
    korbAus--
  }
}

/** Vor dem Löschen: vollständige Kopie samt Themenbereich in den Papierkorb (Fehler verhindern das Löschen nicht) */
export function inDenKorb(art: PaketArt, docId: string): void {
  if (korbAus) return
  try {
    const dok = WEGE[art].get(docId) as Record<string, unknown>
    if (!dok) return
    const z = leseThemen().zuordnungen[`${art}:${docId}`]
    korb.save({
      id: `k${Date.now().toString(36)}${randomBytes(4).toString('hex')}`,
      name: String(dok.name ?? 'Ohne Namen'),
      stats: { art, docId, geloescht: new Date().toISOString(), ...(z?.bereichId ? { bereichId: z.bereichId } : {}) },
      payload: dok
    })
  } catch {
    // Nicht lesbar: dann wird nur gelöscht (wie bisher)
  }
}

/** Abgelaufene Einträge endgültig löschen – liefert die Anzahl */
export function korbAufraeumen(jetzt = Date.now()): number {
  let n = 0
  for (const m of korb.list())
    if (jetzt - new Date(String(m.geloescht ?? m.createdAt)).getTime() > PAPIERKORB_TAGE * TAG_MS) {
      korb.delete(m.id)
      n++
    }
  return n
}

export function korbListe(): KorbEintrag[] {
  korbAufraeumen()
  return korb
    .list()
    .map((m) => {
      const geloescht = String(m.geloescht ?? m.createdAt)
      return {
        id: m.id,
        art: m.art as PaketArt,
        docId: String(m.docId ?? ''),
        name: m.name,
        geloescht,
        bis: new Date(new Date(geloescht).getTime() + PAPIERKORB_TAGE * TAG_MS).toISOString()
      }
    })
    .sort((a, b) => b.geloescht.localeCompare(a.geloescht))
}

/** Wiederherstellen: zurück in die Ablage des Programms und in seinen Themenbereich (wenn es ihn noch gibt) */
export function korbWiederherstellen(id: string): { art: PaketArt; id: string; name: string } {
  const e = korb.get(id) as Record<string, unknown> & { payload: unknown }
  const art = e.art as PaketArt
  if (!WEGE[art]) throw new Error('Unbekannte Art im Papierkorb.')
  const dok = (e.payload ?? {}) as Record<string, unknown>
  const { id: docId, name, createdAt: _c, updatedAt: _u, payload, thumb, ...stats } = dok
  const neu = WEGE[art].save({ id: String(docId), name: String(name ?? e.name), stats, payload, ...(typeof thumb === 'string' && thumb ? { thumb } : {}) })
  const bereichId = typeof e.bereichId === 'string' ? e.bereichId : null
  if (bereichId && leseThemen().bereiche.some((b) => b.id === bereichId))
    themenZuordnen({ [`${art}:${neu.id}`]: { bereichId, von: 'hand', am: new Date().toISOString() } })
  korb.delete(id)
  return { art, id: neu.id, name: String(name ?? e.name) }
}

export function korbEndgueltig(id: string): KorbEintrag[] {
  korb.delete(id)
  return korbListe()
}

export function korbLeeren(): KorbEintrag[] {
  for (const m of korb.list()) korb.delete(m.id)
  return []
}
