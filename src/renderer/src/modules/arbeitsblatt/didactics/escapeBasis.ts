/**
 * Gemeinsame Bausteine der Escape-Room-Rätsel (17.12.2026): Text säubern, Aufgabe anlegen, Term auswerten und die
 * Form eines gebauten Rätsels. escape.ts (Etappe 1) und escapeGezeichnet.ts (Etappe 2) bauen damit ihre Rätsel.
 */
import { newId } from '../../vokabeltest/model/random'
import type { EscapeMaterial, TaskBlock, WsBlock } from '../model/types'
import { mitRundung, rechne } from './escapeRechnen'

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
  // Übrige Buchstaben dürfen nur Funktionswörter des Rechners sein (√, π, sin, runde … – Erweiterung 18.12.2026)
  const rest = eingesetzt.replace(
    /\\(cdot|times|sqrt|pi|frac|left|right)|\b(sqrt|wurzel|pi|a?sin|a?cos|a?tan|arc(sin|cos|tan)|runde|round|ggt|kgv|abs|max|min)\b/gi,
    ''
  )
  return /[a-zA-Z]/.test(rest) ? null : rechne(eingesetzt)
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
  /**
   * Was die Lernenden beim Lösen wirklich herausbekommen (22.12.2026, Bezugsprüfung): Ohne Angabe zählen Code und
   * Lösungstexte der Aufgaben. Der Zeitstrahl nennt seine Jahre nur, wenn man sie über Spuren erschließt.
   */
  ergebnisse?: string[]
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
  [/\bzehn\b/i, [10]],
  // Runden (18.12.2026): Die Stelle in Worten vertritt ihre Hilfszahlen – Zehner 10 (Hälfte 5, Grenzen ±4/9) usw.
  [/zehner/i, [10, 5, 4, 9]],
  [/hunderter/i, [100, 50, 49, 99]],
  [/tausender/i, [1000, 500, 499, 999]],
  [/zehntausender/i, [10000, 5000, 4999, 9999]],
  [/nachfolger|vorgänger/i, [1]]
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

/**
 * Formelkonstanten (Erweiterung 18.12.2026, Praxislauf mit zufälligen Themen): Zahlen, die aus einer FORMEL stammen und
 * darum nicht im Aufgabentext stehen müssen – Hochzahl 2/3 (Fläche, Pythagoras, Volumen), „: 2", „2π", „2 · (a + b)" und „1/3", „4/3"
 * (Dreieck, Kegel/Pyramide, Kugel), „· 100" bei Prozentangaben, 360/180 bei Winkeln und Kreisteilen, Umrechnungszahlen
 * (10, 100, 1000, 60, 3600) bei Einheiten. Bei runde(x; n) zählt n nicht (die Stelle nennt der Text in Worten).
 */
function ohneFormelkonstanten(rechnung: string, text: string): string {
  let r = rechnung
    .replace(/(runde|rund|round)\s*\(((?:[^();]|\([^()]*\))*)[;,]\s*-?\d+\s*\)/gi, '$1($2)')
    .replace(/\^\s*\(?\s*[23]\s*\)?(?!\d)|\^\{\s*[23]\s*\}|[²³]/g, '')
    .replace(/(?<![\d,.])([14])\s*\/\s*3(?![\d,])/g, '')
    .replace(/[:/÷]\s*[23](?![\d,])/g, '')
    // 2πr und 2 · (a + b): Umfangsformeln
    .replace(/(?<![\d,.])2\s*[·*×⋅]?\s*(?=π|\\pi|pi\b|\()/gi, '')
    .replace(/(\d)\s*\/\s*(360|180)(?![\d,])|[:/÷·*×]\s*(360|180)(?![\d,])/g, '$1')
  if (/prozent|%/i.test(text)) r = r.replace(/[·*×:/÷]\s*100(?![\d,])/g, '')
  if (
    /\b(mm|cm|dm|m|km|ml|cl|dl|l|g|kg|t|s|min|h|ha|a|cm²|m²|km²|cm³|m³|dm³|millimeter|zentimeter|meter|kilometer|liter|gramm|kilogramm|tonnen?|sekunden?|minuten?|stunden?)\b/i.test(
      text
    )
  )
    r = r.replace(/[·*×:/÷]\s*(10|100|1000|1\.000|60|3600|3\.600)(?![\d,])/g, '')
  return r
}

export function zahlenFehlen(texte: string[], rechnung: string, zusaetzlich: number[] = []): string[] {
  const vorhanden = [...sichtbareZahlen(texte), ...zusaetzlich]
  const zahlen = [...new Set(ohneFormelkonstanten(rechnung, texte.join(' ')).match(/\d+(?:,\d+)?/g) ?? [])].filter((z) => !['0', '1'].includes(z))
  return zahlen.filter((z) => {
    const v = zahlWert(z)
    return !vorhanden.some((q) => nahe(q, v) || nahe(1 + q / 100, v) || nahe(1 - q / 100, v))
  })
}

/** Ausdruck kompakt für den Textvergleich: ohne Leerzeichen, einheitliche Rechenzeichen, Hochzahlen als ^n */
const kompakt = (t: string): string =>
  t
    .replace(/\*\*/g, '')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (h) => `^${[...h].map((c) => RUECK[c]).join('')}`)
    .replace(/\^\{?\(?(\d+)\)?\}?/g, '^$1')
    .replace(/[·⋅×*]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, '')
    .toLowerCase()

/**
 * Verrät der Aufgabentext, was die Lernenden herausfinden sollen? (Praxislauf 18.12.2026: „Bestimme 18.462 auf Tausender
 * gerundet; prüfe den möglichen Wert 18.000." und „Berechne in Prozent: … 0,2 · 0,2 · 100.") Geprüft wird:
 *  - das Ergebnis steht als Zahl im Text (ab 10, damit kleine Zahlen nicht zufällig zusammenfallen),
 *  - der Text enthält die vollständige Rechnung UND erzählt noch etwas dazu (ein reiner Term wie „50 · 3²" ist erlaubt),
 *  - eine Rundung in der Rechnung, ohne dass der Text sagt, worauf gerundet wird.
 */
export function verraet(text: string, rechnung: string, wert: number): string | null {
  const t = s(text)
  const r = s(rechnung)
  if (!t || !r) return null
  const operanden = (r.match(/\d+(?:[.,]\d+)?/g) ?? []).map(zahlWert)
  if (Number.isFinite(wert) && Math.abs(wert) >= 10 && !operanden.some((o) => nahe(o, wert)) && sichtbareZahlen([t]).some((q) => nahe(q, wert)))
    return 'Das Ergebnis steht schon im Aufgabentext.'
  const kr = kompakt(r)
  if (/[-+*/^√(]/.test(kr.replace(/^-/, '')) && /\d/.test(kr) && kompakt(t).includes(kr)) {
    const rest = t.replace(/[\d.,·⋅×*:÷/+\-−–^²³()√%=]+/g, ' ').match(/[A-Za-zÄÖÜäöüß]{3,}/g) ?? []
    if (rest.length >= 3) return 'Der Aufgabentext enthält schon die vollständige Rechnung – so bleibt nichts zu überlegen.'
  }
  if (mitRundung(r) && !/rund|gerundet|auf (ganze|zehntel|hundertstel|tausendstel|eine|zwei) |stelle|genau|ungefähr|etwa|≈/i.test(t))
    return 'Die Rechnung rundet, der Text sagt aber nicht, worauf gerundet wird.'
  return null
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

/**
 * Zahlencode statt Lösungswort (Praxisrückmeldung 21.12.2026, abgestimmt: „Das sollte alles ein Zahlencode bleiben" –
 * Wörter wie KISSEN oder JACKE ließen sich nach zwei, drei Buchstaben erraten). Die App vergibt je Karte bzw. Ereignis
 * eine Ziffer: erste Ziffer nicht 0, keine zwei gleichen Ziffern hintereinander, keine durchgehend auf- oder absteigende
 * Folge (1234 …) und nicht überall dieselbe – so verrät die Form des Codes nichts.
 */
export function zifferncode(n: number, rng: () => number, verschieden = false): string[] {
  const ziffer = (): string => String(Math.floor(rng() * 10))
  for (let versuch = 0; versuch < 200; versuch++) {
    const z: string[] = []
    while (z.length < n) {
      const c = ziffer()
      if ((z.length === 0 && c === '0') || c === z[z.length - 1]) continue
      z.push(c)
    }
    const d = z.slice(1).map((c, i) => Number(c) - Number(z[i]))
    const folge = n >= 3 && (d.every((x) => x === 1) || d.every((x) => x === -1))
    // verschieden (Zeitstrahl, 22.12.2026): zwei Karten mit derselben Ziffer – Vertauschen fiele nicht auf
    if (!folge && new Set(z).size >= (verschieden && n <= 10 ? n : Math.min(3, n))) return z
  }
  return Array.from({ length: n }, (_, i) => String((i * 7 + 3) % 10))
}

/**
 * Zeilentext ohne eigene Nummer (Praxisrückmeldung 21.12.2026, „Zeile 1 und 1"): Die KI schrieb „1. N(x) = 80 · 2ˣ",
 * die App setzt „Zeile 1:" davor. Eine führende Nummer („1.", „1)", „Zeile 1:", „Line 1:") fällt weg.
 */
export const ohneZeilenNummer = (t: string): string =>
  s(t)
    .replace(/^\s*(?:\*\*)?(?:(?:zeile|line|schritt|step)\s*)?\d{1,2}\s*[.):](?:\*\*)?\s+(?=\S)/i, '')
    .trim()

/**
 * Formelschreibweise in Klartext (Probelauf Chemie 21.12.2026: Text „$4{,}25\,\mathrm{mL}$", Beleg „4,25 mL"):
 * Dezimalkomma, schmale Leerzeichen, \mathrm/\text und Dollarzeichen vereinheitlichen.
 */
export const formelKlartext = (t: string): string =>
  t
    .replace(/\{,\}/g, ',')
    .replace(/\\[,;:!]|~/g, ' ')
    .replace(/\\(?:mathrm|text|textrm|ce)\{([^{}]*)\}/g, '$1')
    .replace(/\$/g, '')
