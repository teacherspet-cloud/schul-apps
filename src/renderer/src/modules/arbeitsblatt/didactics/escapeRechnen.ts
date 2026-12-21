/**
 * Rechenwerk für Escape Rooms (17.12.2026, abgestimmt: „Codes rechnet das Programm nach, nicht die KI").
 *
 * Die KI liefert zu Rätseln Rechenausdrücke in Schulschreibweise („200 · 1,5^3", „6400 · 0,5³", „(3 + 4) : 7"); hier
 * werden sie sicher ausgewertet – ohne eval. Erweiterung 18.12.2026 (Praxislauf mit zufälligen Themen: Pythagoras
 * scheiterte an √, Runden ließ sich nicht als Rechnung schreiben): √ bzw. sqrt/wurzel, π, sin/cos/tan im Gradmaß und
 * ihre Umkehrungen (arcsin bzw. sin⁻¹ …), runde(x; n) (n Nachkommastellen; −1 Zehner, −2 Hunderter …), ggT, kgV, abs, max, min,
 * „%" als Hundertstel. Argumente stehen mit „;" getrennt (das Komma ist das Dezimalzeichen). Ein Ausdruck mit anderen
 * Zeichen ergibt `null` (dann gilt das Rätsel als nicht nachrechenbar und bekommt einen Hinweis).
 */

const HOCH: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' }

/** Funktionswörter → ein Zeichen für den Zerleger (S/C/T sin/cos/tan, s/c/t Umkehrungen, R runde, G ggT, K kgV, A abs) */
const WOERTER: Record<string, string> = {
  sqrt: '√',
  wurzel: '√',
  pi: 'π',
  sin: 'S',
  cos: 'C',
  tan: 'T',
  arcsin: 's',
  asin: 's',
  arccos: 'c',
  acos: 'c',
  arctan: 't',
  atan: 't',
  runde: 'R',
  rund: 'R',
  round: 'R',
  gerundet: 'R',
  ggt: 'G',
  gcd: 'G',
  kgv: 'K',
  lcm: 'K',
  abs: 'A',
  betrag: 'A',
  max: 'M',
  min: 'N',
  // Chemie (21.12.2026): pH, pKS, Henderson-Hasselbalch – dekadischer und natürlicher Logarithmus
  lg: 'L',
  log10: 'L',
  ln: 'X'
}
const FUNKTIONEN = 'SCTsctRGKAMNLX'

type Token = { art: 'zahl'; wert: number } | { art: 'op'; wert: string } | { art: 'fn'; wert: string }

/** Schulschreibweise vereinheitlichen: Komma = Dezimalzeichen, Tausenderpunkte weg, Malpunkt/Geteilt-Zeichen → * und / */
function normal(s: string): string | null {
  let t = String(s ?? '')
    .replace(/\$/g, '')
    .replace(/\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\sqrt/g, '√')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\(sin|cos|tan|arcsin|arccos|arctan)\b/g, '$1')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\left|\\right/g, '')
    .replace(/°/g, '')
    .replace(/[{}]/g, (z) => (z === '{' ? '(' : ')'))
    .replace(/[·⋅×]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–]/g, '-')
  // Argumenttrenner: „;" – oder (nur in Ausdrücken mit Funktion) ein Komma mit Leerzeichen danach („runde(12,5, 0)");
  // ohne Funktion bleibt „3 , 4" wie bisher die Dezimalzahl 3,4
  if (/[A-Za-z]\s*\(/.test(t)) t = t.replace(/,\s+/g, ';')
  t = t.replace(/\s+/g, '')
  // Hochgestellte Ziffern → ^(…)
  t = t.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^(${[...m].map((c) => HOCH[c]).join('')})`)
  // Funktionswörter; jedes andere Wort macht den Ausdruck unbrauchbar
  let fremd = false
  t = t.replace(/[A-Za-zÄÖÜäöüß]+/g, (w) => {
    const z = WOERTER[w.toLowerCase()]
    if (!z) fremd = true
    return z ?? ''
  })
  if (fremd) return null
  // sin⁻¹(…) / sin^-1(…) → Umkehrfunktion
  t = t.replace(/([SCT])\^\(?-1\)?/g, (_, f: string) => f.toLowerCase())
  // Prozent als Hundertstel
  t = t.replace(/%/g, '*0.01')
  // Tausenderpunkt (1.600 → 1600) nur vor genau drei Ziffern, danach das Komma als Dezimalzeichen
  // („0.125" bleibt eine Dezimalzahl: Eine Zahl mit Tausenderpunkt beginnt nie mit 0)
  t = t.replace(/(?<![\d.,])[1-9]\d{0,2}(?:\.\d{3})+(?![\d.,])/g, (m) => m.replace(/\./g, '')).replace(/(\d),(\d)/g, '$1.$2')
  return new RegExp(`^[\\d.+\\-*/^();√π${FUNKTIONEN}]+$`).test(t) && t.length > 0 ? t : null
}

function zerlege(t: string): Token[] | null {
  const aus: Token[] = []
  for (let i = 0; i < t.length; ) {
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(t.slice(i))
    if (m) {
      aus.push({ art: 'zahl', wert: Number(m[0]) })
      i += m[0].length
      continue
    }
    if (t[i] === 'π') {
      aus.push({ art: 'zahl', wert: Math.PI })
      i++
      continue
    }
    if (FUNKTIONEN.includes(t[i])) {
      aus.push({ art: 'fn', wert: t[i] })
      i++
      continue
    }
    if ('+-*/^();√'.includes(t[i])) {
      aus.push({ art: 'op', wert: t[i] })
      i++
      continue
    }
    return null
  }
  return aus
}

const GRAD = Math.PI / 180
/** Runden auf n Nachkommastellen (n < 0: Zehner, Hunderter …), kaufmännisch – mit Schutz gegen 2,675 → 2,67 */
export function runde(x: number, n = 0): number {
  const f = 10 ** n
  const y = x * f
  return (Math.sign(y) * Math.round(Math.abs(y) + 1e-9 * Math.max(1, Math.abs(y)))) / f
}
const ggT2 = (a: number, b: number): number => {
  a = Math.abs(a)
  b = Math.abs(b)
  while (b) [a, b] = [b, a % b]
  return a
}
/** Funktion anwenden; NaN bei unpassenden Argumenten */
function anwenden(f: string, args: number[]): number {
  const [a, b] = args
  const eins = args.length === 1
  const ganzeZahlen = args.length >= 2 && args.every((x) => Number.isInteger(x) && x !== 0)
  switch (f) {
    case 'S':
      return eins ? Math.sin(a * GRAD) : NaN
    case 'C':
      return eins ? Math.cos(a * GRAD) : NaN
    case 'T':
      return eins && Math.abs(Math.cos(a * GRAD)) > 1e-12 ? Math.tan(a * GRAD) : NaN
    case 's':
      return eins && Math.abs(a) <= 1 ? Math.asin(a) / GRAD : NaN
    case 'c':
      return eins && Math.abs(a) <= 1 ? Math.acos(a) / GRAD : NaN
    case 't':
      return eins ? Math.atan(a) / GRAD : NaN
    case 'R':
      return args.length <= 2 && (b === undefined || Number.isInteger(b)) ? runde(a, b ?? 0) : NaN
    case 'G':
      return ganzeZahlen ? args.reduce(ggT2) : NaN
    case 'K':
      return ganzeZahlen ? args.reduce((x, y) => Math.abs(x * y) / ggT2(x, y)) : NaN
    case 'A':
      return eins ? Math.abs(a) : NaN
    case 'M':
      return args.length >= 2 ? Math.max(...args) : NaN
    case 'N':
      return args.length >= 2 ? Math.min(...args) : NaN
    case 'L':
      return eins && a > 0 ? Math.log10(a) : NaN
    case 'X':
      return eins && a > 0 ? Math.log(a) : NaN
  }
  return NaN
}

/** Ausdruck auswerten; `null` bei unbekannten Zeichen, Klammerfehlern, Division durch 0 oder nicht endlichem Ergebnis */
export function rechne(ausdruck: string): number | null {
  const n = normal(ausdruck)
  if (!n) return null
  const t = zerlege(n)
  if (!t) return null
  let p = 0
  const sieh = (): Token | undefined => t[p]
  const istOp = (w: string): boolean => sieh()?.art === 'op' && sieh()!.wert === w
  // Grammatik: summe := produkt (('+'|'-') produkt)* ; produkt := vorz (('*'|'/'|implizit) vorz)* ; vorz := '-' vorz | potenz ;
  // potenz := atom ('^' vorz)? (rechtsassoziativ) ; atom := zahl | '(' summe ')' | fn '(' summe (';' summe)* ')' | '√' potenz
  const summe = (): number => {
    let w = produkt()
    while (istOp('+') || istOp('-')) {
      const op = t[p++].wert
      const r = produkt()
      w = op === '+' ? w + r : w - r
    }
    return w
  }
  const produkt = (): number => {
    let w = vorz()
    for (;;) {
      if (istOp('*') || istOp('/')) {
        const op = t[p++].wert
        const r = vorz()
        if (op === '/' && r === 0) throw new Error('durch 0')
        w = op === '*' ? w * r : w / r
      } else if (istOp('(') || istOp('√') || sieh()?.art === 'zahl' || sieh()?.art === 'fn') {
        // Implizites Mal: 2(3+4), (1+2)(3+4), 2π, 3√2, 5 sin(30)
        w *= vorz()
      } else return w
    }
  }
  const vorz = (): number => {
    if (istOp('-')) {
      p++
      return -vorz()
    }
    if (istOp('+')) {
      p++
      return vorz()
    }
    return potenz()
  }
  const potenz = (): number => {
    const basis = atom()
    if (istOp('^')) {
      p++
      return basis ** vorz()
    }
    return basis
  }
  const atom = (): number => {
    const z = sieh()
    if (!z) throw new Error('Ende')
    if (z.art === 'zahl') {
      p++
      return z.wert
    }
    if (z.art === 'fn') {
      p++
      if (!istOp('(')) throw new Error('Klammer')
      p++
      const args = [summe()]
      while (istOp(';')) {
        p++
        args.push(summe())
      }
      if (!istOp(')')) throw new Error('Klammer')
      p++
      return anwenden(z.wert, args)
    }
    if (z.wert === '√') {
      p++
      const w = potenz()
      if (w < 0) throw new Error('Wurzel')
      return Math.sqrt(w)
    }
    if (z.wert === '(') {
      p++
      const w = summe()
      if (!istOp(')')) throw new Error('Klammer')
      p++
      return w
    }
    throw new Error('unerwartet')
  }
  try {
    const w = summe()
    if (p !== t.length || !Number.isFinite(w)) return null
    return w
  } catch {
    return null
  }
}

/** Enthält der Ausdruck eine Rundung (runde(…))? Dann muss der Aufgabentext sagen, worauf gerundet wird. */
export const mitRundung = (ausdruck: string): boolean => /\b(runde|rund|round|gerundet)\s*\(/i.test(String(ausdruck ?? ''))

/** Zahl aus einer Ergebnisangabe („1.600", „1600 Bakterien", „≈ 337,5") – die erste Zahl darin */
export function zahlAus(s: string | number): number | null {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null
  const m = /-?\d{1,3}(?:\.\d{3})+(?:,\d+)?(?!\d)|-?\d+(?:[.,]\d+)?/.exec(String(s ?? '').replace(/[−–]/g, '-'))
  if (!m) return null
  // „1.600" / „12.800,5" = Tausenderpunkte; sonst Komma (oder Punkt) als Dezimalzeichen
  const tausender = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(m[0])
  const w = Number(tausender ? m[0].replace(/\./g, '').replace(',', '.') : m[0].replace(',', '.'))
  return Number.isFinite(w) ? w : null
}

/** Stimmen Rechnung und angegebenes Ergebnis überein? Toleranz: halbe Einheit der letzten angegebenen Stelle (gerundete Angaben) */
export function stimmt(rechnung: string, ergebnis: string | number): boolean {
  const w = rechne(rechnung)
  const e = zahlAus(ergebnis)
  if (w === null || e === null) return false
  const nachkomma = typeof ergebnis === 'number' ? 0 : /[.,](\d+)\s*\D*$/.exec(String(ergebnis))?.[1]?.length ?? 0
  const tol = Math.max(1e-9, 0.5 * 10 ** -nachkomma) + 1e-9 * Math.abs(e)
  return Math.abs(w - e) <= tol
}

/** Ganzzahl? (mit Gleitkomma-Toleranz) */
export const ganz = (w: number): boolean => Math.abs(w - Math.round(w)) < 1e-9

/** Zahl in deutscher Schreibweise: Tausenderpunkte ab 10 000, Komma; bis zu 4 Nachkommastellen ohne Nullen am Ende */
export function deZahl(w: number): string {
  const r = Math.round(w * 10000) / 10000
  const [ganzTeil, komma] = Math.abs(r).toString().split('.')
  const mitPunkten = ganzTeil.length > 4 ? ganzTeil.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ganzTeil
  return `${r < 0 ? '−' : ''}${mitPunkten}${komma ? `,${komma}` : ''}`
}
