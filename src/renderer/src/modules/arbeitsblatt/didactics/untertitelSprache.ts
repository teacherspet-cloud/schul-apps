/**
 * Sprache der Untertitel zu einem Film (25.12.2026, abgestimmt mit der Lehrkraft; Gedächtnis „Filminhalt absichern").
 *
 * Befund vorher: Die Suche bei OpenSubtitles fragte immer „Deutsch, Englisch“ an und sortierte nach Downloads – in Geschichte
 * stand eine englische Fassung oben, in Französisch kam nie eine französische. Die Einstellung „Untertitel“ (Fremdsprachen)
 * stand immer auf „ohne“.
 *
 * Regel:
 *  - Deutschsprachige Fächer (auch Latein/Griechisch – keine Filme in der Zielsprache): deutsche Untertitel; gibt es keine,
 *    englische als deutlich markierter Ersatz.
 *  - Moderne Fremdsprachen nach dem GER-Niveau des Blatts (es folgt aus Land, Schulform, Jahrgang und 1./2./3. Fremdsprache,
 *    shared/cefr.ts › suggestLevel):
 *      A1     → deutsche Untertitel (das Verstehen scheitert sonst); gesucht wird Deutsch, danach die Zielsprache
 *      A2–B1  → Untertitel in der Zielsprache (förderlich für den Wortschatz, VISION KINO)
 *      ab B2  → für die Lernenden ohne Untertitel; gesucht wird trotzdem die Zielsprache als Quelle für die KI
 *    Ersatz: Deutsch.
 * Die Lehrkraft kann die Einstellung „Untertitel“ ändern; die Suche folgt ihr.
 */
import { fachVon } from '@shared/faecher'
import type { CefrLevel } from '@shared/types'
import type { SubtitleMode } from './videoTasks'

const NAMEN: Record<string, string> = {
  de: 'Deutsch',
  en: 'Englisch',
  fr: 'Französisch',
  es: 'Spanisch',
  it: 'Italienisch',
  ru: 'Russisch',
  nl: 'Niederländisch',
  pl: 'Polnisch',
  tr: 'Türkisch',
  zh: 'Chinesisch'
}
export const sprachName = (code: string): string => NAMEN[code] ?? code.toUpperCase()

/** Zielsprache eines Fachs (nur moderne Fremdsprachen), sonst null */
export const filmZielsprache = (subjectId: string): string | null => fachVon(subjectId)?.sprache ?? null

/** Vorschlag für die Untertitel der Lernenden nach GER-Niveau */
export function untertitelVorgabe(cefr: CefrLevel | undefined): SubtitleMode {
  const s = String(cefr ?? 'A2').toUpperCase()
  if (s.startsWith('A1') || s === 'PRE-A1') return 'deutsch'
  if (s.startsWith('A2') || s.startsWith('B1')) return 'zielsprache'
  return 'keine'
}

/** Wirksame Einstellung: gewählt oder Vorschlag (nur Fremdsprachen) */
export const untertitelWirksam = (subjectId: string, cefr: CefrLevel | undefined, gewaehlt?: SubtitleMode): SubtitleMode | null =>
  filmZielsprache(subjectId) ? gewaehlt ?? untertitelVorgabe(cefr) : null

/** Sprachen für die Untertitelsuche: zuerst `reihe` (in dieser Rangfolge), ohne Treffer `ersatz` (markiert) */
export function untertitelSuchSprachen(subjectId: string, cefr: CefrLevel | undefined, gewaehlt?: SubtitleMode): { reihe: string[]; ersatz: string[] } {
  const ziel = filmZielsprache(subjectId)
  if (!ziel) return { reihe: ['de'], ersatz: ['en'] }
  const modus = untertitelWirksam(subjectId, cefr, gewaehlt)
  if (modus === 'deutsch') return { reihe: ['de', ziel], ersatz: [] }
  return { reihe: [ziel], ersatz: ['de'] }
}
