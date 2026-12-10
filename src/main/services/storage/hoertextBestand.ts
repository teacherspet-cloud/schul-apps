/**
 * Hörtext-App (10.12.2026): alle Hörtexte der eigenen Materialien auflisten; Aufnahmen in den Papierkorb legen und
 * zurückholen. Die Regeln stehen in shared/hoertextBestand.ts.
 *
 * Die Bausteine der Materialien ändert die OBERFLÄCHE (über „Ergebnis ablegen", shared/auftraege.ts): Ist ein Material
 * gerade offen, landet die Änderung dort als Rückgängig-Schritt – sonst überschriebe die Sicherung des offenen Editors
 * eine Änderung, die hier direkt in die Datei ginge. Hier wird nur gelesen und die MP3-Datei verschoben.
 *
 * Papierkorb der Aufnahmen: Ordner `hoertexte/korb`. Die Datei behält ihren Namen; ihr Änderungsdatum ist der
 * Löschzeitpunkt. Nach 30 Tagen wird sie endgültig gelöscht. Am Server spielt /h/<kennung> sie bis dahin weiter ab.
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from 'fs'
import { join } from 'path'
import {
  AUFNAHME_KORB_TAGE,
  aufnahmeEntfernen,
  aufnahmeZurueck,
  hoertexteAusDokument,
  setzeHoertext,
  type HoertextArt,
  type HoertextEintrag
} from '@shared/hoertextBestand'
import { pruefeAudioName } from '../audio/elevenlabs'
import { WEGE } from '../paket/wege'
import { listExams } from './exams'
import { listKurztests } from './kurztests'
import { listWorksheets } from './worksheets'

const TAG_MS = 86_400_000

const LISTEN: Record<HoertextArt, () => { id: string }[]> = {
  arbeitsblatt: listWorksheets,
  klassenarbeit: listExams,
  lernzielkontrolle: listKurztests
}

const gueltig = (datei: string): string => {
  pruefeAudioName(datei)
  return datei
}

export function korbOrdner(wurzel = app.getPath('userData')): string {
  const d = join(wurzel, 'hoertexte', 'korb')
  if (!existsSync(d)) mkdirSync(d, { recursive: true })
  return d
}

/** Abgelaufene Aufnahmen im Papierkorb endgültig löschen – liefert die Anzahl */
export function aufnahmeKorbAufraeumen(jetzt = Date.now(), wurzel = app.getPath('userData')): number {
  const d = join(wurzel, 'hoertexte', 'korb')
  if (!existsSync(d)) return 0
  let n = 0
  for (const f of readdirSync(d)) {
    if (!f.endsWith('.mp3')) continue
    try {
      if (jetzt - statSync(join(d, f)).mtimeMs > AUFNAHME_KORB_TAGE * TAG_MS) {
        rmSync(join(d, f), { force: true })
        n++
      }
    } catch {
      // Nicht lesbar: beim nächsten Mal
    }
  }
  return n
}

/** Alle Hörtexte der eigenen Arbeitsblätter, Klassenarbeiten und Lernzielkontrollen */
export function hoertextListe(): HoertextEintrag[] {
  aufnahmeKorbAufraeumen()
  const out: HoertextEintrag[] = []
  for (const art of Object.keys(LISTEN) as HoertextArt[])
    for (const m of LISTEN[art]()) {
      try {
        const dok = WEGE[art].get(m.id)
        if (dok) out.push(...hoertexteAusDokument(art, dok))
      } catch {
        // Ein unlesbares Material verhindert die Liste nicht
      }
    }
  return out.sort((a, b) => b.geaendert.localeCompare(a.geaendert))
}

/** Material ändern und unter derselben Kennung speichern (Kennzahlen, Name und Vorschaubild bleiben) */
function materialAendern(art: HoertextArt, docId: string, aendern: (payload: unknown) => number): number {
  const dok = WEGE[art].get(docId)
  if (!dok) return 0
  const { id, name, createdAt: _c, updatedAt: _u, payload, thumb, ...stats } = dok as Record<string, unknown>
  const n = aendern(payload)
  if (n) WEGE[art].save({ id: String(id), name: String(name ?? ''), stats, payload, ...(typeof thumb === 'string' && thumb ? { thumb } : {}) })
  return n
}

/** Alle eigenen Materialien durchgehen – außer den gerade offenen (`offen`: „art:docId"; die ändert die Oberfläche) */
function alleMaterialien(offen: string[], aendern: (payload: unknown) => number): string[] {
  const getroffen: string[] = []
  const auslassen = new Set(offen)
  for (const art of Object.keys(LISTEN) as HoertextArt[])
    for (const m of LISTEN[art]()) {
      if (auslassen.has(`${art}:${m.id}`)) continue
      try {
        if (materialAendern(art, m.id, aendern)) getroffen.push(`${art}:${m.id}`)
      } catch {
        // Ein unlesbares Material hält die übrigen nicht auf
      }
    }
  return getroffen
}

const istArt = (art: string): art is HoertextArt => art in LISTEN

/** Bearbeiteten Hörtext ins (nicht offene) Material schreiben – in jede Fassung, in der er steht */
export function hoertextSetzen(art: string, docId: string, block: Record<string, unknown>): number {
  if (!istArt(art)) throw new Error('Unbekannte Materialart.')
  if (!block || block.type !== 'audio' || typeof block.id !== 'string') throw new Error('Kein Hörtext.')
  // Ton gehört in die Datei, nicht ins Material (wie withoutAudioData beim Speichern der Programme)
  const ohneTon = { ...block, ...(block.audio && typeof block.audio === 'object' ? { audio: { ...(block.audio as object), dataUrl: undefined } } : {}) }
  const n = materialAendern(art, String(docId), (p) => setzeHoertext(p, JSON.parse(JSON.stringify(ohneTon)) as Record<string, unknown>))
  if (!n) throw new Error('Der Hörtext steht nicht mehr in diesem Material.')
  return n
}

/**
 * Aufnahme in den Papierkorb (Skript und Aufgaben bleiben im Material): Datei verschieben und in allen nicht offenen
 * Materialien, die sie abspielen, vermerken. Liefert die geänderten Materialien.
 */
export function aufnahmeInKorb(datei: string, offen: string[] = []): { datei: string; bis: string; materialien: string[] } {
  gueltig(datei)
  const materialien = alleMaterialien(offen, (p) => aufnahmeEntfernen(p, datei))
  return { ...dateiInKorb(datei), materialien }
}

/** Aufnahme zurückholen und in allen nicht offenen Materialien wieder anhängen */
export function aufnahmeAusKorb(datei: string, offen: string[] = []): { ok: boolean; materialien: string[] } {
  if (!dateiAusKorb(datei)) return { ok: false, materialien: [] }
  return { ok: true, materialien: alleMaterialien(offen, (p) => aufnahmeZurueck(p, datei)) }
}

function dateiInKorb(datei: string): { datei: string; bis: string } {
  const quelle = pruefeAudioName(gueltig(datei))
  const ziel = join(korbOrdner(), datei)
  if (existsSync(quelle)) {
    if (existsSync(ziel)) rmSync(ziel, { force: true })
    renameSync(quelle, ziel)
  }
  // Änderungsdatum = Löschzeitpunkt (Grundlage der 30 Tage)
  if (existsSync(ziel)) {
    const jetzt = new Date()
    utimesSync(ziel, jetzt, jetzt)
  }
  return { datei, bis: new Date(Date.now() + AUFNAHME_KORB_TAGE * TAG_MS).toISOString() }
}

/** Datei aus dem Papierkorb zurückholen; false, wenn sie dort nicht (mehr) liegt */
function dateiAusKorb(datei: string): boolean {
  const ziel = pruefeAudioName(gueltig(datei))
  const quelle = join(korbOrdner(), datei)
  if (existsSync(ziel)) return true
  if (!existsSync(quelle)) return false
  renameSync(quelle, ziel)
  return true
}
