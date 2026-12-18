// Stand vor der Rechner-Erweiterung 18.12.2026 (Commit 8a0d680f) – NUR als Vergleich für tests/escapeRechnerVergleich.test.ts
/**
 * Rechenwerk für Escape Rooms (17.12.2026, abgestimmt: „Codes rechnet das Programm nach, nicht die KI").
 *
 * Die KI liefert zu Rätseln Rechenausdrücke in Schulschreibweise („200 · 1,5^3", „6400 · 0,5³", „(3 + 4) : 7"); hier
 * werden sie sicher ausgewertet – ohne eval, nur Zahlen, + − · : × * / ^, hochgestellte Ziffern und Klammern. Ein Ausdruck,
 * der etwas anderes enthält, ergibt `null` (dann gilt das Rätsel als nicht nachrechenbar und bekommt einen Hinweis).
 */

const HOCH: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' }

type Token = { art: 'zahl'; wert: number } | { art: 'op'; wert: string }

/** Schulschreibweise vereinheitlichen: Komma = Dezimalzeichen, Tausenderpunkte weg, Malpunkt/Geteilt-Zeichen → * und / */
function normal(s: string): string | null {
  let t = String(s ?? '')
    .replace(/\$/g, '')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\left|\\right/g, '')
    .replace(/[{}]/g, (z) => (z === '{' ? '(' : ')'))
    .replace(/[·⋅×]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, '')
  // Hochgestellte Ziffern → ^(…)
  t = t.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^(${[...m].map((c) => HOCH[c]).join('')})`)
  // Tausenderpunkt (1.600 → 1600) nur vor genau drei Ziffern, danach das Komma als Dezimalzeichen
  // („0.125" bleibt eine Dezimalzahl: Eine Zahl mit Tausenderpunkt beginnt nie mit 0)
  t = t.replace(/(?<![\d.,])[1-9]\d{0,2}(?:\.\d{3})+(?![\d.,])/g, (m) => m.replace(/\./g, '')).replace(/(\d),(\d)/g, '$1.$2')
  return /^[\d.+\-*/^()]+$/.test(t) && t.length > 0 ? t : null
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
    if ('+-*/^()'.includes(t[i])) {
      aus.push({ art: 'op', wert: t[i] })
      i++
      continue
    }
    return null
  }
  return aus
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
  // potenz := atom ('^' vorz)? (rechtsassoziativ) ; atom := zahl | '(' summe ')'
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
      } else if (istOp('(') || sieh()?.art === 'zahl') {
        // Implizites Mal: 2(3+4), (1+2)(3+4)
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
