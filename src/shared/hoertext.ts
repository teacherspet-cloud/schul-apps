/**
 * Eigene Hörtexte der Hörtext-App (12.12.2026, abgestimmt – Plan „Neue Oberfläche für Lernvideos und Hörtexte“).
 *
 *  - Ein Hörtext kann ohne Material bestehen. Kern ist derselbe Baustein wie im Arbeitsblatt (`AudioBlock`, hier
 *    ohne Renderer-Typ als `block`), dazu Zielgruppe, Thema, Fragen, Zuordnung, Lerngruppen und Freigabe – wie beim Lernvideo.
 *  - „In Arbeitsblatt verwenden“ legt eine KOPIE an (Entscheidung vom 10.12.2026: je Material eine eigene Kopie).
 *  - Die Aufnahme liegt wie alle Hörtexte im Ordner `hoertexte` (MP3); hier steht nur ihr Dateiname.
 *  - Löschen: 30 Tage Papierkorb wie bei den Lernvideos.
 */
import type { Kontrollfrage, LernvideoZuordnung, Zielgruppe } from './lernvideo'

export interface EigenerHoertext {
  id: string
  titel: string
  thema: string
  /** Für die KI: worum es genau geht */
  lernziel: string
  /** Für die Lernenden („Ich kann …“) */
  ichKann?: string
  ziel: Zielgruppe
  /** Hörtextsorte (Kennung aus LISTENING_FORMATS, „auto“ = die KI wählt) */
  format: string
  /** Gewünschte Spieldauer in Sekunden (0 = nach GER-Niveau) */
  zielSekunden: number
  /** Der Hörtext-Baustein (AudioBlock des Arbeitsblatts) – ohne Tondaten (`audio.dataUrl` wird nicht gespeichert) */
  block: HoertextBaustein
  fragen: Kontrollfrage[]
  fragenAn: boolean
  /**
   * Wie die Lernenden hören (16.12.2026, abgestimmt): 'halte' = der Ton hält an jeder Frage (Standard), 'pruefung' = wie in
   * der Prüfung (alle Aufgaben vorab sichtbar, Ton läuft durch), 'wahl' = die Lernenden wählen zum Üben selbst.
   */
  hoermodus?: Hoermodus
  /** Sprache der Fragen: Deutsch oder Zielsprache */
  sprache: 'de' | 'ziel'
  /** Eigenes Transkript für den Fragenkatalog (sonst das Skript mit Zeitmarken) */
  transkript?: string
  zuordnungen?: LernvideoZuordnung[]
  gruppen?: { id: string; name: string }[]
  /** 'vorschau' = nur die Lehrkraft; 'frei' = für Lernende */
  freigabe?: 'vorschau' | 'frei'
  /** Seit wann eine Kopie in einem Material steht (ISO): Der QR-Code des Blatts spielt den Ton dann auch vor der Freigabe
   *  (ohne Fragen), und der Papierkorb löscht die Aufnahme nicht mit */
  imMaterial?: string
  /** Wann in den Papierkorb gelegt (ISO) */
  geloescht?: string
  erstellt: string
  geaendert: string
}

/** Der Baustein, so weit ihn Hauptprozess und Server kennen müssen */
export interface HoertextBaustein {
  id: string
  type: 'audio'
  title: string
  textType: string
  transcript: string
  speakers: { id: string; name: string; voiceId: string; voiceName: string }[]
  plays: number
  beforeListening: string
  seconds: number
  audio?: { dataUrl?: string; fileName?: string; sekunden?: number; zeitmarken?: number[]; segmente?: unknown[]; skript?: string }
  url?: string
  [k: string]: unknown
}

export type Hoermodus = 'halte' | 'pruefung' | 'wahl'
export const HOERMODI: { value: Hoermodus; label: string; text: string }[] = [
  { value: 'halte', label: 'Mit Haltepunkten', text: 'Der Ton hält an jeder Frage an.' },
  { value: 'pruefung', label: 'Wie in der Prüfung', text: 'Alle Aufgaben vorab sichtbar, der Ton läuft ohne Halt durch.' },
  { value: 'wahl', label: 'Lernende wählen', text: 'Zum Üben: Die Lernenden schalten zwischen beiden Arten um.' }
]

export const HOERTEXT_ID = /^ht[A-Za-z0-9_-]{4,60}$/

/** Neue Kennung („ht…“; der Baustein heißt „<id>-b“) */
export const neueHoertextId = (): string => `ht${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Zum Speichern: ohne Tondaten, ohne Fremdes */
export function hoertextBereinigt(h: EigenerHoertext): EigenerHoertext {
  const b = h.block
  const audio = b.audio ? (({ dataUrl: _d, ...rest }) => rest)(b.audio) : undefined
  return {
    ...h,
    titel: String(h.titel ?? '').slice(0, 200),
    block: { ...b, audio },
    fragen: Array.isArray(h.fragen) ? h.fragen.slice(0, 40) : [],
    fragenAn: Boolean(h.fragenAn),
    ...(h.hoermodus && HOERMODI.some((m) => m.value === h.hoermodus) ? { hoermodus: h.hoermodus } : { hoermodus: undefined })
  }
}

/** Ist eine passende Aufnahme da? (Skript nach dem Vertonen nicht geändert) */
export const hatAufnahme = (h: Pick<EigenerHoertext, 'block'>): boolean => Boolean(h.block.audio?.fileName)

/** Sprecher in Skriptzeilen „Name: Text“ */
export function sprecherImSkript(skript: string): string[] {
  const namen = skript
    .split('\n')
    .map((z) => /^\s*([^:\n]{1,40}):\s*\S/.exec(z)?.[1]?.trim() ?? '')
    .filter(Boolean)
  return [...new Set(namen)]
}
