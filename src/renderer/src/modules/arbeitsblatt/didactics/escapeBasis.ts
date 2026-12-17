/**
 * Gemeinsame Bausteine der Escape-Room-Rätsel (17.12.2026): Text säubern, Aufgabe anlegen, Term auswerten und die
 * Form eines gebauten Rätsels. escape.ts (Etappe 1) und escapeGezeichnet.ts (Etappe 2) bauen damit ihre Rätsel.
 */
import { newId } from '../../vokabeltest/model/random'
import type { EscapeMaterial, TaskBlock, WsBlock } from '../model/types'
import { rechne } from './escapeRechnen'

export const s = (x: unknown): string => String(x ?? '').trim()

export function aufgabe(instruction: string, answer: TaskBlock['answer'], solution: string, operator = 'berechne'): TaskBlock {
  return {
    id: newId(),
    type: 'task',
    instruction,
    operator,
    afb: 'II',
    afbReason: 'Escape-Room-Rätsel',
    socialForm: 'GA',
    answer,
    parts: [],
    solution,
    points: 0,
    minutes: 5
  }
}

/** Term in x an der Stelle x auswerten (die Variable darf x, t oder n heißen) */
export function termWert(term: string, x: number): number | null {
  const ohne = s(term).replace(/^[a-zA-Z]\s*\(\s*[a-z]\s*\)\s*=|^y\s*=/, '')
  const eingesetzt = ohne.replace(/(?<![a-zA-Z])[xtn](?![a-zA-Z])/g, `(${x})`)
  return /[a-zA-Z]/.test(eingesetzt.replace(/\\cdot|\\times/g, '')) ? null : rechne(eingesetzt)
}

/** Ein gebautes Rätsel: Bausteine (Aufgaben), Code, Herleitung für die Lehrkraft, Schritte für die Lernenden */
export interface Gebaut {
  bloecke: WsBlock[]
  code: string
  herleitung: string
  schritte: string[]
  kasten?: string[]
  /** Etappe 2: gezeichnetes Material (steht zwischen Kopf und Aufgaben) */
  material?: EscapeMaterial
  probleme: string[]
}

const HOCH: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  x: 'ˣ',
  t: 'ᵗ',
  n: 'ⁿ',
  '-': '⁻'
}

/**
 * Anzeige von Termen und kurzen Texten (Befund Vorschau 17.12.2026): „1,5^x" → „1,5ˣ", „3^4" → „3⁴"; geschütztes
 * Leerzeichen vor „%", damit „20 %" nicht umbricht. Gerechnet wird weiter mit dem Rohtext.
 */
export function zeige(text: string | undefined): string {
  return s(text)
    .replace(/\^\{?(-?[0-9xtn]+)\}?/g, (ganz, exp: string) => ([...exp].every((c) => HOCH[c]) ? [...exp].map((c) => HOCH[c]).join('') : ganz))
    .replace(/(\d) %/g, '$1\u00A0%')
}

const RUECK: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' }
/** Zahlwörter und Wachstumswörter, die eine Zahl der Rechnung vertreten dürfen */
const WORTZAHLEN: [RegExp, number[]][] = [
  [/verdopp|doppel/i, [2]],
  [/verdreifach|dreifach/i, [3]],
  [/vervierfach|vierfach/i, [4]],
  [/halbier|hälfte/i, [0.5, 2]],
  [/drittel/i, [3]],
  [/viertel/i, [4, 0.25]],
  [/\bzwei\b/i, [2]],
  [/\bdrei\b/i, [3]],
  [/\bvier\b/i, [4]],
  [/\bfünf\b/i, [5]],
  [/\bsechs\b/i, [6]],
  [/\bsieben\b/i, [7]],
  [/\bacht\b/i, [8]],
  [/\bneun\b/i, [9]],
  [/\bzehn\b/i, [10]]
]
const zahlWert = (t: string): number => Number(t.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'))
const nahe = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9

/**
 * Zahlen einer Rechnung, die im sichtbaren Text NICHT vorkommen (Befund Praxislauf 17.12.2026: „Berechne den Bestand
 * nach 2 Schritten." – Startwert und Faktor standen nur in der versteckten Rechnung, die Aufgabe war unlösbar).
 * Erlaubt sind Hochzahlen (3²), ein Faktor als Prozentsatz (1,2 ← „20 %", 0,85 ← „15 %") und Wörter wie „verdoppelt".
 */
/** Zahlen, die im sichtbaren Text stehen (Hochzahlen, Zahlwörter, „verdoppelt" … eingeschlossen) */
export function sichtbareZahlen(texte: string[]): number[] {
  const text = texte.join(' ').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (h) => ` ${[...h].map((c) => RUECK[c]).join('')} `)
  const vorhanden = (text.match(/\d+(?:\.\d{3})*(?:,\d+)?/g) ?? []).map(zahlWert)
  for (const [muster, werte] of WORTZAHLEN) if (muster.test(text)) vorhanden.push(...werte)
  return vorhanden
}

export function zahlenFehlen(texte: string[], rechnung: string, zusaetzlich: number[] = []): string[] {
  const vorhanden = [...sichtbareZahlen(texte), ...zusaetzlich]
  const zahlen = [...new Set(rechnung.match(/\d+(?:,\d+)?/g) ?? [])].filter((z) => !['0', '1'].includes(z))
  return zahlen.filter((z) => {
    const v = zahlWert(z)
    return !vorhanden.some((q) => nahe(q, v) || nahe(1 + q / 100, v) || nahe(1 - q / 100, v))
  })
}

/**
 * Einzelarbeit (17.12.2026, Wunsch der Lehrkraft): feste Anweisungen der App von „ihr" auf „du" umstellen. Nur die Texte,
 * die die App selbst schreibt (Schritte, Arbeitsaufträge) – die KI schreibt ihre Texte in Einzelarbeit gleich mit „du".
 */
const DU_VERBEN: Record<string, string> = {
  achtet: 'achte',
  beantwortet: 'beantworte',
  beginnt: 'beginne',
  berechnet: 'berechne',
  bestimmt: 'bestimme',
  bildet: 'bilde',
  ergänzt: 'ergänze',
  findet: 'finde',
  folgt: 'folge',
  geht: 'gehe',
  kreist: 'kreise',
  legt: 'lege',
  lest: 'lies',
  malt: 'male',
  markiert: 'markiere',
  nehmt: 'nimm',
  notiert: 'notiere',
  ordnet: 'ordne',
  prüft: 'prüfe',
  rechnet: 'rechne',
  schneidet: 'schneide',
  schreibt: 'schreibe',
  setzt: 'setze',
  streicht: 'streiche',
  sucht: 'suche',
  tragt: 'trage',
  überlegt: 'überlege',
  verbindet: 'verbinde',
  vergleicht: 'vergleiche',
  zählt: 'zähle'
}
const DU_WOERTER: Record<string, string> = {
  ihr: 'du',
  euer: 'dein',
  eure: 'deine',
  euren: 'deinen',
  eurem: 'deinem',
  eurer: 'deiner',
  eures: 'deines',
  euch: 'dich',
  braucht: 'brauchst',
  habt: 'hast',
  seid: 'bist',
  könnt: 'kannst',
  müsst: 'musst',
  dürft: 'darfst',
  wisst: 'weißt'
}
const grossWie = (vorlage: string, wort: string): string => (vorlage[0] === vorlage[0].toUpperCase() ? wort[0].toUpperCase() + wort.slice(1) : wort)

export function alsDu(text: string): string {
  return text.replace(/[A-Za-zÄÖÜäöüß]+/g, (w) => {
    const k = w.toLowerCase()
    const neu = DU_VERBEN[k] ?? DU_WOERTER[k]
    return neu ? grossWie(w, neu) : w
  })
}

/** Reste der Gruppenansprache in einem Text (für Tests und die Prüfung der KI-Texte) */
export const ihrReste = (text: string): string[] =>
  (text.match(/[A-Za-zÄÖÜäöüß]+/g) ?? []).filter((w) => {
    const k = w.toLowerCase()
    return k in DU_VERBEN || ['ihr', 'euer', 'eure', 'euren', 'eurem', 'eurer', 'eures', 'euch'].includes(k)
  })
