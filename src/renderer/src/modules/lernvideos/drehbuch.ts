/**
 * KI-Drehbuch für Erklärfilme (Etappe 2, 10.12.2026; shared/lernvideo.ts).
 *
 * Die Anfrage nimmt alles mit, was die App über die Zielgruppe weiß (Fach, Jahrgang, Schulform, Bundesland, GER,
 * Lehrwerk, Vorwissen der Lerngruppe ohne Namen) und übersetzt die abgestimmten Regeln in feste Vorgaben:
 * Länge (Wortzahl des Sprechtexts), Sprache der Erklärung, Sprachniveau, Basis/Plus, Aufbau nach den Grundsätzen des
 * Multimedia-Lernens (ein Thema, Leitfrage → Regel → vorgemachtes Beispiel → Merksatz; Folien knapp, die Stimme liest
 * sie nicht ab; Lernende werden geduzt).
 */
import type { StructuredRequest } from '@shared/types'
import {
  drehbuchSekunden,
  fragenBereinigen,
  kapitelSetzen,
  NEUE_WOERTER_MAX,
  sprechtempo,
  sprechWoerterFuer,
  type Kontrollfrage,
  type Lernvideo,
  type Szene
} from '@shared/lernvideo'
import { fachVon } from '@shared/faecher'
import { arr, enumOf, int, obj, str } from '../../shared/aiSchema'

const SPRACH_NAME: Record<string, string> = { en: 'Englisch', fr: 'Französisch', es: 'Spanisch', it: 'Italienisch', ru: 'Russisch', nl: 'Niederländisch', pl: 'Polnisch', tr: 'Türkisch', zh: 'Chinesisch' }

export const zielsprache = (fachId: string): string | null => fachVon(fachId)?.sprache ?? null
export const sprachName = (code: string): string => SPRACH_NAME[code] ?? code

const neueId = (): string => Math.random().toString(36).slice(2, 10)

/** Wpm des Videos aus Jahrgang, Sprache und Niveau */
export const wpmFuer = (v: Pick<Lernvideo, 'ziel' | 'sprache'>): number => sprechtempo(v.ziel.jahrgang, v.sprache, v.ziel.niveau)

const SPRACHNIVEAU_TEXT = {
  einfach: 'Einfache Sprache: kurze Hauptsätze, Alltagswörter, jedes Fachwort beim ersten Auftreten mit einem Beispiel erklären.',
  standard: 'Klare Sprache für die Altersstufe: überwiegend kurze Sätze, Fachbegriffe einführen und danach konsequent verwenden.',
  fach: 'Fachsprache der Oberstufe: präzise Fachbegriffe, auch Nebensätze, Bezüge zu Operatoren und Anforderungsbereichen.'
} as const

const STUFE_TEXT = {
  standard: 'Fassung für die ganze Lerngruppe.',
  basis:
    'BASIS-Fassung (Förderung): dieselbe Kernaussage, aber kleinere Schritte, ein zusätzliches, besonders einfaches Beispiel, Ausnahmen weglassen, häufige Fehler ausdrücklich zeigen und richtigstellen.',
  plus: 'PLUS-Fassung (Forderung): dieselbe Kernaussage knapper, dafür Ausnahmen, Sonderfälle und eine Transfer-Anwendung in einem neuen Zusammenhang.'
} as const

/** Die Regeln als Text (auch für NotebookLM als Steuerungstext genutzt) */
export function vorgabenText(v: Lernvideo): string[] {
  const z = v.ziel
  const code = zielsprache(z.fachId)
  const wpm = wpmFuer(v)
  const woerter = sprechWoerterFuer(v.zielSekunden, wpm)
  const zeilen = [
    `Fach: ${z.fach}; Jahrgang ${z.jahrgang}${z.schulform ? `; Schulform: ${z.schulform}` : ''}${z.bundesland ? `; Bundesland: ${z.bundesland}` : ''}${z.niveau ? `; GER-Niveau: ${z.niveau}` : ''}.`,
    ...(z.lehrwerk ? [`Lehrwerk-Stand der Lerngruppe: ${z.lehrwerk}.`] : []),
    `Länge: etwa ${Math.round(v.zielSekunden / 60 * 10) / 10} Minuten gesprochener Text (rund ${woerter} Wörter Sprechtext insgesamt, bei ruhigem Tempo).`,
    SPRACHNIVEAU_TEXT[v.sprachNiveau],
    STUFE_TEXT[v.stufe]
  ]
  if (code) {
    zeilen.push(
      v.sprache === 'ziel'
        ? `Sprache der Erklärung: ${sprachName(code)} (einsprachig). Nur Wortschatz, den die Lernenden kennen; höchstens ${NEUE_WOERTER_MAX} neue Wörter, die auf einer Folie mit deutscher Bedeutung stehen.`
        : `Sprache der Erklärung: Deutsch. Alle Beispielsätze in ${sprachName(code)}, mit bekanntem Wortschatz; Beispielsätze auf den Folien in ${sprachName(code)}, die Stimme liest sie vor und erklärt sie auf Deutsch.`
    )
    if (z.bekannteWoerter?.length) zeilen.push(`Bekannte Wörter der Lerngruppe (Auszug, für Beispiele nutzen): ${z.bekannteWoerter.slice(0, 120).join(', ')}.`)
  } else zeilen.push('Sprache: Deutsch.')
  if (z.vorwissen?.trim()) zeilen.push(`Vorwissen der Lerngruppe (zusammengefasst, ohne Namen) – daran anknüpfen, Unsicheres eigens absichern, häufige Fehler aufgreifen:\n${z.vorwissen.trim()}`)
  return zeilen
}

const SYSTEM = [
  'Du schreibst das Drehbuch für ein kurzes Erklärvideo für Schülerinnen und Schüler (Folien mit Sprechtext, eine Stimme).',
  'Grundsätze (Multimedia-Lernen nach Mayer, Merkmale guter Erklärvideos):',
  '- EIN Lernziel, nichts Zusätzliches. Beginne mit einer Leitfrage oder einer kurzen Alltagssituation, die neugierig macht.',
  '- Aufbau: Titel → Regel/Erklärung in kleinen Schritten → mindestens ein vollständig vorgemachtes Beispiel → Merksatz bzw. Zusammenfassung am Ende.',
  '- Folien knapp: Überschrift + höchstens 4 Stichpunkte, je höchstens 10 Wörter. Keine Textwände.',
  '- Die Stimme liest die Folie NICHT vor, sondern erklärt dazu. Beispielsätze auf der Folie darf sie vorlesen.',
  '- Wichtige Wörter oder Wortteile (z. B. Endungen, Signalwörter) in „hervorheben" angeben – sie stehen wörtlich in den Stichpunkten.',
  '- Sprechtext: natürlich, freundlich, die Lernenden mit „du" bzw. „ihr" ansprechen; kurze Sätze; keine Füllfloskeln; keine Begrüßung mit Namen.',
  '- Beispiele aus der Lebenswelt der Altersstufe. Fachlich korrekt; keine erfundenen Fakten, Zahlen oder Zitate.',
  '- Keine Personen- oder Markennamen realer Personen; keine Verweise auf Seiten im Lehrwerk.',
  '- Folienarten: titel (nur am Anfang), regel, beispiel, merksatz, zusammenfassung.',
  'Kontrollfragen: 2–3 kurze Multiple-Choice-Fragen (3–4 Optionen, genau eine richtig), jeweils direkt NACH der Folie, deren Inhalt sie prüfen („nachSzene" = Index der Folie, ab 0); mit einer Erklärung in einem Satz.'
].join('\n')

const SZENE = obj({
  art: enumOf(['titel', 'regel', 'beispiel', 'merksatz', 'zusammenfassung']),
  ueberschrift: str(),
  punkte: arr(str(), 'Stichpunkte auf der Folie, höchstens 4'),
  hervorheben: arr(str(), 'Wörter/Wortteile aus den Stichpunkten, die farbig markiert werden'),
  sprechtext: str('Was die Stimme zu dieser Folie sagt')
})
const FRAGE = obj({ nachSzene: int(), frage: str(), optionen: arr(str()), richtig: int('Index der richtigen Option, ab 0'), erklaerung: str() })

export const DREHBUCH_SCHEMA = obj({ titel: str('Kurzer, motivierender Titel'), szenen: arr(SZENE), fragen: arr(FRAGE) })

export interface DrehbuchAntwort {
  titel?: string
  szenen?: Partial<Szene>[]
  fragen?: Partial<Kontrollfrage>[]
}

export function drehbuchAnfrage(v: Lernvideo, wunsch = ''): StructuredRequest {
  const user = [
    `Thema: ${v.thema.trim()}`,
    `Lernziel: ${v.lernziel.trim() || '(aus dem Thema ableiten)'}`,
    ...(v.ichKann?.trim() ? [`Ziel für die Lernenden (die Kontrollfragen prüfen genau das): ${v.ichKann.trim()}`] : []),
    '',
    'Zielgruppe und Vorgaben:',
    ...vorgabenText(v).map((z) => `- ${z}`),
    ...(wunsch.trim() ? ['', `Wunsch der Lehrkraft: ${wunsch.trim()}`] : []),
    ...(v.drehbuch?.length && wunsch.trim()
      ? ['', 'Bisheriges Drehbuch (überarbeiten, nicht neu erfinden):', JSON.stringify(v.drehbuch.map(({ id: _i, kapitel: _k, ...s }) => s))]
      : [])
  ].join('\n')
  return { system: SYSTEM, user, schemaName: 'lernvideo_drehbuch', schema: DREHBUCH_SCHEMA }
}

/** KI-Antwort → Drehbuch (bereinigt, Kapitel gesetzt) und Fragen */
export function drehbuchAus(a: DrehbuchAntwort, v: Lernvideo): { titel: string; drehbuch: Szene[]; fragen: Kontrollfrage[] } {
  const arten = new Set(['titel', 'regel', 'beispiel', 'merksatz', 'zusammenfassung'])
  const szenen: Szene[] = (a.szenen ?? [])
    .map((s) => ({
      id: neueId(),
      art: (arten.has(String(s.art)) ? s.art : 'regel') as Szene['art'],
      ueberschrift: String(s.ueberschrift ?? '').trim(),
      punkte: (Array.isArray(s.punkte) ? s.punkte : []).map((p) => String(p).trim()).filter(Boolean).slice(0, 6),
      hervorheben: (Array.isArray(s.hervorheben) ? s.hervorheben : []).map((p) => String(p).trim()).filter(Boolean),
      sprechtext: String(s.sprechtext ?? '').trim()
    }))
    .filter((s) => s.ueberschrift || s.sprechtext)
  const drehbuch = kapitelSetzen(szenen, wpmFuer(v))
  return { titel: String(a.titel ?? '').trim() || v.titel, drehbuch, fragen: fragenBereinigen(a.fragen ?? [], drehbuch.length, neueId) }
}

/** Steuerungstext für NotebookLM (Video-Übersicht „Anpassen"): dieselben Vorgaben in kurzer Form */
export function notebookLmText(v: Lernvideo): string {
  return [
    `Erstelle ein Erklärvideo zum Thema „${v.thema.trim()}"${v.lernziel.trim() ? ` mit dem Lernziel: ${v.lernziel.trim()}` : ''}.`,
    ...vorgabenText(v),
    'Aufbau: Leitfrage → Erklärung in kleinen Schritten → vorgemachtes Beispiel → Merksatz. Folien knapp, die Lernenden duzen.',
    'Nur die hochgeladenen Quellen verwenden; nichts erfinden.'
  ].join('\n')
}

export const geschaetzteSekunden = (v: Lernvideo): number => (v.drehbuch?.length ? drehbuchSekunden(v.drehbuch, wpmFuer(v)) : 0)
