/**
 * Lernziele am Lehrplan verankern (18.12.2026, abgestimmt mit der Lehrkraft).
 *
 * „Kompetenz vorschlagen" kannte bis dahin nur das Thema. Künftig zählt alles, was zum Blatt feststeht – Form,
 * Umfang, Differenzierung, Sozialform, Lerngruppe, Material, sprachliche Mittel –, ABER: „achte darauf, dass die
 * Kompetenzen KC-/vorgabenentsprechend bleiben". Deshalb:
 *  - Die Einträge der Lehrplandatei des Landes (resources/lehrplaene/<LAND>.json), die zum Thema passen, gehen als
 *    nummerierte Liste (K1, K2 …) an die KI. Jedes Ziel MUSS einen davon nennen; ohne gültigen Beleg fällt es weg.
 *  - Die Angaben zum Blatt steuern nur Auswahl, Tiefe und Operator – sie erfinden keine neuen Inhalte.
 *  - Gibt es für Fach und Land keine Lehrplandatei, bleibt es beim Rückfall auf die KMK-Bildungsstandards.
 *
 * Genutzt von Arbeitsblatt (Lernziele & Vorwissen), Tafelbild (LernzielFeld) und Unterrichtsreihe (lernzieleKi.ts).
 */
import { lehrplanSchulform } from '@shared/lehrplan'
import { operatorenAuswahl } from '@shared/operatoren/zugriff'
import { katalogFuer, ladeLehrplan } from './themenKatalog'
import type { KatalogThema } from './themenVorschlag'

/** Ein Lehrplan-Eintrag, auf den sich ein Ziel stützen darf */
export interface KcKandidat {
  /** „K1", „K2" … – nur innerhalb einer Anfrage gültig */
  id: string
  /** Wortlaut des Eintrags (bzw. sein Name) */
  text: string
  /** Oberthemen von oben nach unten, mit „›" verbunden; leer auf oberster Ebene */
  pfad: string
}

/** Beleg zum Anzeigen: „Oberthema › Unterthema › Eintrag" */
export const kcBeleg = (k: Pick<KcKandidat, 'text' | 'pfad'>): string => (k.pfad ? `${k.pfad} › ${k.text}` : k.text)

const FUELL = new Set(
  'eine einer eines einem einen der die das den dem des und oder sowie mit von vom zur zum über unter durch für gegen ohne anhand bei nach aus auf ihre seine sich wie was warum welche zwischen sowie können schüler schülerinnen thema themen'.split(
    ' '
  )
)

/** Inhaltswörter, grob auf den Stamm gekürzt (erste 6 Zeichen) */
export function stammWoerter(text: string): string[] {
  return [
    ...new Set(
      text
        .toLocaleLowerCase('de')
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => (w.length >= 4 || /^\d{3,4}$/.test(w)) && !FUELL.has(w))
        .map((w) => w.slice(0, 6))
    )
  ]
}

const gleich = (a: string, b: string): boolean => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de')

/**
 * Die Lehrplan-Einträge, die zum Thema passen – bestenfalls `max` Stück, die besten zuerst.
 *
 * Wertung: Wörter des Themas im Eintrag selbst zählen doppelt, in seinen Oberthemen einfach; ein vorgewähltes
 * Lehrplan-Thema (Überthema/Oberthema) bringt seine Einträge nach vorn. Passt gar nichts, kommen die Einträge des
 * vorgewählten Lehrplan-Themas, sonst keine – lieber kein Beleg als ein fremder.
 */
export function kcKandidaten(themen: KatalogThema[], p: { thema: string; oberthema?: string; jahrgang: number }, max = 24): KcKandidat[] {
  const passend = themen.filter((t) => t.quelle === 'lehrplan' && (!t.jahrgaenge?.length || t.jahrgaenge.includes(p.jahrgang)))
  const such = stammWoerter(p.thema)
  const ober = p.oberthema?.trim() ?? ''
  const imOberthema = (t: KatalogThema): boolean => Boolean(ober) && (gleich(t.name, ober) || (t.pfad ?? []).some((x) => gleich(x, ober)))
  const gewertet = passend.map((t) => {
    const eigen = new Set(stammWoerter(`${t.name} ${t.wortlaut ?? ''} ${t.zusatz ?? ''}`))
    const oben = new Set(stammWoerter((t.pfad ?? []).join(' ')))
    const punkte = such.reduce((n, w) => n + (eigen.has(w) ? 2 : oben.has(w) ? 1 : 0), 0) + (imOberthema(t) ? 3 : 0)
    return { t, punkte }
  })
  let auswahl = gewertet.filter((x) => x.punkte > 0)
  if (!auswahl.length && ober) auswahl = gewertet.filter((x) => imOberthema(x.t))
  const gesehen = new Set<string>()
  const aus: KcKandidat[] = []
  for (const { t } of auswahl.sort((a, b) => b.punkte - a.punkte)) {
    const text = (t.wortlaut ?? t.name).replace(/\s+/g, ' ').trim().slice(0, 240)
    const pfad = (t.pfad ?? []).join(' › ')
    const k = `${pfad}|${text}`.toLocaleLowerCase('de')
    if (!text || gesehen.has(k)) continue
    gesehen.add(k)
    aus.push({ id: `K${aus.length + 1}`, text, pfad })
    if (aus.length >= max) break
  }
  return aus
}

/** Dasselbe mit der Lehrplandatei des Landes (einmal je Sitzung geladen) */
export async function ladeKcKandidaten(p: {
  stateId: string
  fachId: string
  schoolTypeId?: string
  grade: number
  thema: string
  oberthema?: string
}): Promise<KcKandidat[]> {
  const lp = await ladeLehrplan(p.stateId)
  const themen = katalogFuer(p.fachId, lp, lehrplanSchulform(p.schoolTypeId), p.stateId)
  return kcKandidaten(themen, { thema: p.thema, oberthema: p.oberthema, jahrgang: p.grade })
}

// ---------- Operatoren der Landesliste ----------

export interface LernzielOperator {
  name: string
  afb: 1 | 2 | 3
}

const AFB_ZAHL: Record<string, 1 | 2 | 3> = { I: 1, 'I–II': 1, II: 2, 'II–III': 2, III: 3, 'I–III': 2 }

/** Operatoren der Landesliste für Fach, Stufe und Schulform (wie im Einrichten-Schritt) */
export function lernzielOperatoren(m: { stateId: string; subjectId: string; grade: number; schoolTypeId: string }): {
  operatoren: LernzielOperator[]
  quelle: string
} {
  const a = operatorenAuswahl({ stateId: m.stateId, fach: m.subjectId, stufe: m.grade >= 11 ? 'sek2' : 'sek1', schulform: m.schoolTypeId })
  if (!a) return { operatoren: [], quelle: '' }
  const operatoren = a.operatoren.filter((o) => o.definition.trim() && o.afb).map((o) => ({ name: o.operator, afb: AFB_ZAHL[o.afb!] ?? 2 }))
  return { operatoren, quelle: a.quelle }
}

export const operatorListe = (operatoren: LernzielOperator[]): string =>
  operatoren.length
    ? operatoren.map((o) => `${o.name} (AFB ${'I'.repeat(o.afb)})`).join(', ')
    : 'nennen, beschreiben, erklären, erläutern, vergleichen, beurteilen, bewerten (gängige Operatoren; keine Landesliste vorhanden)'

// ---------- Anfrage und Antwort ----------

/** Abschnitt der Anfrage mit den Lehrplan-Einträgen und der Regel dazu (leer ohne Einträge) */
export function kcAbschnitt(kandidaten: KcKandidat[], lehrplanName: string): string[] {
  if (!kandidaten.length)
    return [
      `Für dieses Fach liegt kein Auszug aus dem ${lehrplanName} vor: Orientiere dich an den KMK-Bildungsstandards; zitiere KEINE Lehrplanstellen und erfinde keine Fundstellen.`
    ]
  return [
    `EINTRÄGE DES ${lehrplanName.toUpperCase()}S zu diesem Thema (Grundlage jedes Ziels):`,
    ...kandidaten.map((k) => `${k.id}: ${kcBeleg(k)}`),
    '',
    'VERANKERUNG IM LEHRPLAN (verbindlich):',
    '- Jedes Ziel stützt sich auf GENAU EINEN der Einträge oben und nennt dessen Kennung im Feld "kc".',
    '- Inhalt und Kompetenz des Ziels kommen aus diesem Eintrag; die übrigen Angaben (Form, Umfang, Lerngruppe, Material) bestimmen nur, WELCHE Einträge gewählt werden, wie tief und mit welchem Operator.',
    '- Nichts, was der Eintrag nicht hergibt; keine anderen Lehrplanstellen, Kapitel- oder Kompetenznummern nennen.'
  ]
}

export interface PaketVorschlag {
  /** Satz ohne die Einleitung „Die Schülerinnen und Schüler …" */
  text: string
  operator: string
  afb: 1 | 2 | 3
  bereich: string
  /** Lehrplan-Eintrag, auf den sich das Ziel stützt; fehlt nur ohne Lehrplandatei */
  kc?: KcKandidat
}

const normal = (s: string): string => s.toLocaleLowerCase('de').replace(/\s+/g, ' ').trim()

/** Operator der Liste: der genannte, sonst der, der im Satz steht (als letztes Wort bzw. irgendwo) */
export function operatorIn(text: string, genannt: string, operatoren: LernzielOperator[]): LernzielOperator | undefined {
  return (
    operatoren.find((o) => normal(o.name) === normal(genannt)) ??
    operatoren.find((o) => normal(text).endsWith(normal(o.name))) ??
    operatoren.find((o) => new RegExp(`\\b${normal(o.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(normal(text)))
  )
}

/** Beleg der Antwort prüfen: nur Kennungen der Anfrage; ohne Einträge gibt es keinen Beleg (und keinen Zwang) */
export function kcAus(roh: unknown, kandidaten: KcKandidat[]): { ok: boolean; kc?: KcKandidat } {
  if (!kandidaten.length) return { ok: true }
  const id = String(roh ?? '')
    .trim()
    .toUpperCase()
  const kc = kandidaten.find((k) => k.id === id)
  return kc ? { ok: true, kc } : { ok: false }
}

export const AFB_ROEMISCH = ['', 'I', 'II', 'III'] as const

// ---------- Paket auf Knopfdruck (gemeinsam für Arbeitsblatt, Tafelbild, Unterrichtsreihe) ----------

/** Feste Einträge (z. B. Auszug der Unterrichtsreihe) als Kandidaten – eine Zeile je Eintrag */
export const kandidatenAusZeilen = (zeilen: string[], max = 40): KcKandidat[] =>
  [...new Set(zeilen.map((z) => z.replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, max).map((text, i) => ({ id: `K${i + 1}`, text, pfad: '' }))

/** Feld „kc" für das Antwortschema (nur mit Einträgen) */
export const KC_FELD_TEXT = 'Kennung des Lehrplan-Eintrags, auf den sich das Ziel stützt (K1, K2 …), genau wie oben'

export interface PaketRoh {
  text?: unknown
  operator?: unknown
  afb?: unknown
  bereich?: unknown
  kc?: unknown
}

/**
 * Antwort lesen: bereinigt (keine Dubletten, keine Kompetenzformeln), Operator aus der Landesliste (bestimmt den AFB),
 * Beleg aus der Liste der Anfrage. Ohne gültigen Beleg fällt das Ziel weg – „KC-/vorgabenentsprechend" geht vor Menge.
 */
export function paketAus(
  roh: PaketRoh[] | unknown,
  operatoren: LernzielOperator[],
  kandidaten: KcKandidat[],
  bereinige: (texte: string[], max: number) => string[]
): PaketVorschlag[] {
  if (!Array.isArray(roh)) return []
  const liste = roh as PaketRoh[]
  const texte = bereinige(
    liste.map((v) => String(v?.text ?? '').replace(/^die schülerinnen und schüler( können)?\s*/i, '')),
    8
  )
  const aus: PaketVorschlag[] = []
  for (const text of texte) {
    const v = liste.find((x) => String(x?.text ?? '').includes(text)) ?? {}
    const op = operatorIn(text, String(v.operator ?? '').trim(), operatoren)
    if (operatoren.length && !op) continue
    const beleg = kcAus(v.kc, kandidaten)
    if (!beleg.ok) continue
    const afb = op?.afb ?? AFB_ZAHL[String(v.afb ?? 'II')] ?? 2
    aus.push({
      text: text.replace(/[.;]+$/, ''),
      operator: op?.name ?? String(v.operator ?? '').trim(),
      afb,
      bereich: String(v.bereich ?? '').trim(),
      ...(beleg.kc ? { kc: beleg.kc } : {})
    })
  }
  return aus
}

// ---------- Vier Ziele je Klick (22.12.2026) ----------

/**
 * Wunsch über die Lehrkraft (22.12.2026): schon der erste Klick liefert mehrere Kompetenzen. Abgestimmt: immer 4,
 * gleich ins Feld (angehängt), die KI wählt die Bereiche frei. Ziele ohne Operator der Landesliste oder ohne
 * Lehrplan-Beleg fallen weiter weg – statt still mit weniger zu enden, fragt die App nach den fehlenden.
 */
export const ZIELE_JE_KLICK = 4

const zielSchluessel = (t: string): string =>
  t
    .toLocaleLowerCase('de')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/**
 * Ziele holen, bis `anzahl` neue, verschiedene da sind – höchstens `runden` Anfragen. `hole` bekommt die schon
 * vorhandenen Ziele (nicht wiederholen) und die Zahl der fehlenden. Ein Fehler in der ersten Runde geht an den
 * Aufrufer; später bleibt es bei dem, was schon da ist.
 */
export async function zieleSammeln<T extends { text: string }>(
  hole: (vorhanden: string[], fehlend: number) => Promise<T[]>,
  vorhanden: string[],
  anzahl = ZIELE_JE_KLICK,
  runden = 3
): Promise<T[]> {
  const aus: T[] = []
  const gesehen = new Set(vorhanden.map(zielSchluessel))
  for (let r = 0; r < runden && aus.length < anzahl; r++) {
    let neu: T[]
    try {
      neu = await hole([...vorhanden, ...aus.map((x) => x.text)], anzahl - aus.length)
    } catch (e) {
      if (r === 0) throw e
      break
    }
    for (const v of neu) {
      const k = zielSchluessel(v.text)
      if (!k || gesehen.has(k)) continue
      gesehen.add(k)
      aus.push(v)
      if (aus.length >= anzahl) break
    }
  }
  return aus
}
