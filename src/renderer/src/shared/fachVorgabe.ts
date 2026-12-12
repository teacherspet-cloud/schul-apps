/**
 * Fach für ein neues Material vorgeben (Rest aus Paket 10b, erledigt in Paket 11).
 *
 * Wer in einem Themenbereich „Neu in diesem Bereich" wählt, meint das Fach dieses Bereichs –
 * ein Blatt für „Biologie › Ökologie" soll nicht mit „Englisch" im Formular beginnen, nur weil
 * zuletzt Englisch gewählt war. Die Programme legen ein neues Dokument aber erst an, wenn ihr
 * Formular erscheint (asynchron, nach dem Laden der Länderdaten). Deshalb merkt sich diese
 * Datei die Vorgabe, und jedes Programm holt sie beim Anlegen genau einmal ab.
 *
 * Der Vokabeltest kennt kein Fach, nur die Sprache: Für ihn wird die Sprache als zuletzt
 * gewählte gemerkt – dort liest sein erster Schritt sie ohnehin.
 */
import { FACH_ZU_SPRACHE } from './fachfarben'
import { saveLastChoice } from './lastChoice'

const offen = new Map<string, string>()

export function setzeFachVorgabe(moduleId: string, fachId: string): void {
  if (!fachId) return
  if (moduleId === 'vokabeltest') {
    const sprache = Object.entries(FACH_ZU_SPRACHE).find(([, fach]) => fach === fachId)?.[0]
    if (sprache) saveLastChoice('vokabeltest', { targetLanguage: sprache })
    return
  }
  offen.set(moduleId, fachId)
}

/** Die Vorgabe abholen (danach ist sie weg); null = keine */
export function nimmFachVorgabe(moduleId: string): string | null {
  const fach = offen.get(moduleId) ?? null
  offen.delete(moduleId)
  return fach
}

/**
 * Thema für ein neues Arbeitsblatt vorgeben (29.09.2026): „Übungsblatt dazu erstellen" aus dem
 * Fehlerprofil der Rückmeldung. Wie das Fach wird die Vorgabe beim Anlegen genau einmal abgeholt.
 */
export interface ThemaVorgabe {
  topic: string
  learningGoals?: string
  priorKnowledge?: string
  grade?: number
  /** Schwerpunkt (Sprachen), z. B. 'listening' für „Neuer Hörtext“ (10.12.2026) */
  skillFocus?: string
  /** Fertiger Hörtext aus der Hörtext-App (12.12.2026, „In Arbeitsblatt verwenden“) */
  hoertextVorlage?: import('../modules/arbeitsblatt/model/types').HoertextVorlage
  /** GER-Niveau (Hörtext-App) */
  cefrLevel?: string
}

const themen = new Map<string, ThemaVorgabe>()

export function setzeThemaVorgabe(moduleId: string, v: ThemaVorgabe): void {
  if (v.topic.trim()) themen.set(moduleId, v)
}

export function nimmThemaVorgabe(moduleId: string): ThemaVorgabe | null {
  const v = themen.get(moduleId) ?? null
  themen.delete(moduleId)
  return v
}

/**
 * Jahrgang für ein neues Material vorgeben (08.10.2026, „Arbeitsblatt erstellen" in Meine Klassen): Jahrgang der
 * Klasse („7b" → 7). Wie Fach und Thema genau einmal abgeholt.
 */
const jahrgaenge = new Map<string, number>()

export function setzeJahrgangVorgabe(moduleId: string, grade: number): void {
  if (Number.isInteger(grade) && grade >= 1 && grade <= 13) jahrgaenge.set(moduleId, grade)
}

export function nimmJahrgangVorgabe(moduleId: string): number | null {
  const g = jahrgaenge.get(moduleId) ?? null
  jahrgaenge.delete(moduleId)
  return g
}

/**
 * Lerngruppe für ein neues Material vorgeben (13.10.2026, „Erstellen" in Meine Klassen): Das Programm lädt damit das
 * Vorwissen der Lerngruppe (shared/lerngruppeVorwissen.tsx). Wie Fach und Thema genau einmal abgeholt.
 */
const lerngruppen = new Map<string, { id: string; name: string }>()

export function setzeLerngruppeVorgabe(moduleId: string, g: { id: string; name: string }): void {
  if (g.id) lerngruppen.set(moduleId, g)
}

export function nimmLerngruppeVorgabe(moduleId: string): { id: string; name: string } | null {
  const g = lerngruppen.get(moduleId) ?? null
  lerngruppen.delete(moduleId)
  return g
}
