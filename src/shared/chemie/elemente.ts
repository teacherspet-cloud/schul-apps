/**
 * Chemie-Rechenwerk für Escape Rooms (18.12.2026, abgestimmt: „das Programm prüft jede Chemie-Form selbst nach").
 *
 *  - Elementtabelle (alle 118 Elemente): Ordnungszahl, Symbol, deutscher Name, Atommasse (IUPAC-Standardwerte,
 *    gekürzt; bei instabilen Elementen die Massenzahl des langlebigsten Isotops), Gruppe (1–18, f-Block = 0), Periode.
 *  - Summenformeln lesen: H2O, Ca(OH)2, Fe2(SO4)3, [Cu(NH3)4]SO4, CuSO4·5H2O; Zustände (s)/(l)/(g)/(aq) werden
 *    überlesen, Ladungen abgelehnt (Ionengleichungen gibt es in diesem Rätsel nicht).
 *  - Molare Masse, Reaktionsgleichungen ausgleichen (ganzzahliger Kern der Atombilanz – eindeutig oder nicht).
 */

export interface Element {
  z: number
  symbol: string
  name: string
  masse: number
  /** Gruppe 1–18 (IUPAC); 0 = Lanthanoide/Actinoide (f-Block, außer La/Ac) */
  gruppe: number
  periode: number
}

// Z, Symbol, Name, Atommasse, Gruppe
const ROH: [string, string, number, number][] = [
  ['H', 'Wasserstoff', 1.008, 1],
  ['He', 'Helium', 4.003, 18],
  ['Li', 'Lithium', 6.94, 1],
  ['Be', 'Beryllium', 9.012, 2],
  ['B', 'Bor', 10.81, 13],
  ['C', 'Kohlenstoff', 12.011, 14],
  ['N', 'Stickstoff', 14.007, 15],
  ['O', 'Sauerstoff', 15.999, 16],
  ['F', 'Fluor', 18.998, 17],
  ['Ne', 'Neon', 20.18, 18],
  ['Na', 'Natrium', 22.99, 1],
  ['Mg', 'Magnesium', 24.305, 2],
  ['Al', 'Aluminium', 26.982, 13],
  ['Si', 'Silicium', 28.085, 14],
  ['P', 'Phosphor', 30.974, 15],
  ['S', 'Schwefel', 32.06, 16],
  ['Cl', 'Chlor', 35.45, 17],
  ['Ar', 'Argon', 39.95, 18],
  ['K', 'Kalium', 39.098, 1],
  ['Ca', 'Calcium', 40.078, 2],
  ['Sc', 'Scandium', 44.956, 3],
  ['Ti', 'Titan', 47.867, 4],
  ['V', 'Vanadium', 50.942, 5],
  ['Cr', 'Chrom', 51.996, 6],
  ['Mn', 'Mangan', 54.938, 7],
  ['Fe', 'Eisen', 55.845, 8],
  ['Co', 'Cobalt', 58.933, 9],
  ['Ni', 'Nickel', 58.693, 10],
  ['Cu', 'Kupfer', 63.546, 11],
  ['Zn', 'Zink', 65.38, 12],
  ['Ga', 'Gallium', 69.723, 13],
  ['Ge', 'Germanium', 72.63, 14],
  ['As', 'Arsen', 74.922, 15],
  ['Se', 'Selen', 78.971, 16],
  ['Br', 'Brom', 79.904, 17],
  ['Kr', 'Krypton', 83.798, 18],
  ['Rb', 'Rubidium', 85.468, 1],
  ['Sr', 'Strontium', 87.62, 2],
  ['Y', 'Yttrium', 88.906, 3],
  ['Zr', 'Zirconium', 91.224, 4],
  ['Nb', 'Niob', 92.906, 5],
  ['Mo', 'Molybdän', 95.95, 6],
  ['Tc', 'Technetium', 98, 7],
  ['Ru', 'Ruthenium', 101.07, 8],
  ['Rh', 'Rhodium', 102.91, 9],
  ['Pd', 'Palladium', 106.42, 10],
  ['Ag', 'Silber', 107.87, 11],
  ['Cd', 'Cadmium', 112.41, 12],
  ['In', 'Indium', 114.82, 13],
  ['Sn', 'Zinn', 118.71, 14],
  ['Sb', 'Antimon', 121.76, 15],
  ['Te', 'Tellur', 127.6, 16],
  ['I', 'Iod', 126.9, 17],
  ['Xe', 'Xenon', 131.29, 18],
  ['Cs', 'Caesium', 132.91, 1],
  ['Ba', 'Barium', 137.33, 2],
  ['La', 'Lanthan', 138.91, 3],
  ['Ce', 'Cer', 140.12, 0],
  ['Pr', 'Praseodym', 140.91, 0],
  ['Nd', 'Neodym', 144.24, 0],
  ['Pm', 'Promethium', 145, 0],
  ['Sm', 'Samarium', 150.36, 0],
  ['Eu', 'Europium', 151.96, 0],
  ['Gd', 'Gadolinium', 157.25, 0],
  ['Tb', 'Terbium', 158.93, 0],
  ['Dy', 'Dysprosium', 162.5, 0],
  ['Ho', 'Holmium', 164.93, 0],
  ['Er', 'Erbium', 167.26, 0],
  ['Tm', 'Thulium', 168.93, 0],
  ['Yb', 'Ytterbium', 173.05, 0],
  ['Lu', 'Lutetium', 174.97, 0],
  ['Hf', 'Hafnium', 178.49, 4],
  ['Ta', 'Tantal', 180.95, 5],
  ['W', 'Wolfram', 183.84, 6],
  ['Re', 'Rhenium', 186.21, 7],
  ['Os', 'Osmium', 190.23, 8],
  ['Ir', 'Iridium', 192.22, 9],
  ['Pt', 'Platin', 195.08, 10],
  ['Au', 'Gold', 196.97, 11],
  ['Hg', 'Quecksilber', 200.59, 12],
  ['Tl', 'Thallium', 204.38, 13],
  ['Pb', 'Blei', 207.2, 14],
  ['Bi', 'Bismut', 208.98, 15],
  ['Po', 'Polonium', 209, 16],
  ['At', 'Astat', 210, 17],
  ['Rn', 'Radon', 222, 18],
  ['Fr', 'Francium', 223, 1],
  ['Ra', 'Radium', 226, 2],
  ['Ac', 'Actinium', 227, 3],
  ['Th', 'Thorium', 232.04, 0],
  ['Pa', 'Protactinium', 231.04, 0],
  ['U', 'Uran', 238.03, 0],
  ['Np', 'Neptunium', 237, 0],
  ['Pu', 'Plutonium', 244, 0],
  ['Am', 'Americium', 243, 0],
  ['Cm', 'Curium', 247, 0],
  ['Bk', 'Berkelium', 247, 0],
  ['Cf', 'Californium', 251, 0],
  ['Es', 'Einsteinium', 252, 0],
  ['Fm', 'Fermium', 257, 0],
  ['Md', 'Mendelevium', 258, 0],
  ['No', 'Nobelium', 259, 0],
  ['Lr', 'Lawrencium', 266, 0],
  ['Rf', 'Rutherfordium', 267, 4],
  ['Db', 'Dubnium', 268, 5],
  ['Sg', 'Seaborgium', 269, 6],
  ['Bh', 'Bohrium', 270, 7],
  ['Hs', 'Hassium', 277, 8],
  ['Mt', 'Meitnerium', 278, 9],
  ['Ds', 'Darmstadtium', 281, 10],
  ['Rg', 'Roentgenium', 282, 11],
  ['Cn', 'Copernicium', 285, 12],
  ['Nh', 'Nihonium', 286, 13],
  ['Fl', 'Flerovium', 289, 14],
  ['Mc', 'Moscovium', 290, 15],
  ['Lv', 'Livermorium', 293, 16],
  ['Ts', 'Tenness', 294, 17],
  ['Og', 'Oganesson', 294, 18]
]

const periodeVon = (z: number): number => (z <= 2 ? 1 : z <= 10 ? 2 : z <= 18 ? 3 : z <= 36 ? 4 : z <= 54 ? 5 : z <= 86 ? 6 : 7)

export const ELEMENTE: Element[] = ROH.map(([symbol, name, masse, gruppe], i) => ({ z: i + 1, symbol, name, masse, gruppe, periode: periodeVon(i + 1) }))

const NACH_SYMBOL = new Map(ELEMENTE.map((e) => [e.symbol, e]))
const NACH_NAME = new Map(ELEMENTE.map((e) => [e.name.toLowerCase(), e]))
// Gängige Schreibweisen, die Lernende und Schulbücher auch verwenden
for (const [alt, sym] of [
  ['jod', 'I'],
  ['silizium', 'Si'],
  ['kobalt', 'Co'],
  ['zirkonium', 'Zr'],
  ['cäsium', 'Cs'],
  ['wismut', 'Bi'],
  ['kalzium', 'Ca']
] as const)
  NACH_NAME.set(alt, NACH_SYMBOL.get(sym)!)

/** Element aus Symbol („Na") oder Name („Natrium") */
export const elementVon = (x: string): Element | undefined => {
  const t = x.trim()
  return NACH_SYMBOL.get(t) ?? NACH_NAME.get(t.toLowerCase()) ?? NACH_SYMBOL.get(t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
}

/** Hauptgruppe (I–VIII als 1–8) oder null bei Nebengruppen/f-Block */
export const hauptgruppe = (e: Element): number | null => (e.gruppe === 1 || e.gruppe === 2 ? e.gruppe : e.gruppe >= 13 ? e.gruppe - 10 : null)

/** Außenelektronen (Valenzelektronen) bei Hauptgruppenelementen; Helium 2 */
export const valenzelektronen = (e: Element): number | null => (e.symbol === 'He' ? 2 : hauptgruppe(e))

// ---------- Summenformeln ----------

export type Atome = Map<string, number>

const addiere = (a: Atome, b: Atome, faktor = 1): void => {
  for (const [k, v] of b) a.set(k, (a.get(k) ?? 0) + v * faktor)
}

/**
 * Summenformel → Atomzahlen. Liefert einen Fehlertext statt zu raten (unbekanntes Symbol, Ladung, Koeffizient davor).
 * Zustände in Klammern am Ende werden entfernt; Hydratwasser mit „·", „*" oder „." wird mitgezählt.
 */
export function formelAtome(formel: string): { atome: Atome } | { fehler: string } {
  let f = formel
    .trim()
    .replace(/\$|\\ce\{|\}/g, '')
    .replace(/[₀-₉]/g, (z) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(z)))
    .replace(/\s+/g, '')
  f = f.replace(/\((s|l|g|aq|fl|f)\)$/i, '')
  if (!f) return { fehler: 'Die Formel ist leer.' }
  if (/[+\-−–⁺⁻^]/.test(f)) return { fehler: `„${formel}" trägt eine Ladung – hier nur ungeladene Stoffe.` }
  if (/^\d/.test(f)) return { fehler: `„${formel}" beginnt mit einer Zahl – Formeln ohne Koeffizienten angeben.` }
  const teile = f.split(/[·*•.]/)
  const gesamt: Atome = new Map()
  for (const [k, teil] of teile.entries()) {
    const m = k > 0 ? /^(\d*)(.*)$/.exec(teil)! : (['', '', teil] as unknown as RegExpExecArray)
    const faktor = k > 0 && m[1] ? Number(m[1]) : 1
    const r = gruppe(m[2], 0)
    if ('fehler' in r) return { fehler: `„${formel}": ${r.fehler}` }
    if (r.ende !== m[2].length) return { fehler: `„${formel}": Klammern passen nicht.` }
    addiere(gesamt, r.atome, faktor)
  }
  if (!gesamt.size) return { fehler: `„${formel}" enthält kein Element.` }
  return { atome: gesamt }
}

const HOCH_ZIFFER = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/**
 * Teilchen mit Ladung (21.12.2026, Ionen- und Redoxgleichungen ab Stufe 4): „H3O+", „OH-", „Fe^3+", „SO4^2-", „SO₄²⁻",
 * Elektronen „e-". Ohne „^" zählt nur das Vorzeichen am Ende (Ziffern davor sind Indizes: „NH4+" = NH₄⁺).
 */
export function formelTeilchen(formel: string): { atome: Atome; ladung: number } | { fehler: string } {
  let f = formel
    .trim()
    .replace(/\$|\\ce\{|[{}]/g, '')
    .replace(/[₀-₉]/g, (z) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(z)))
    .replace(/\s+/g, '')
    .replace(/\((s|l|g|aq|fl|f)\)$/i, '')
    .replace(/([⁰-⁹¹²³]*)([⁺⁻])$/, (_, z: string, v: string) => `^${[...z].map((c) => HOCH_ZIFFER.indexOf(c)).join('')}${v === '⁺' ? '+' : '-'}`)
    .replace(/[−–]$/, '-')
  if (/^e\^?-$/.test(f)) return { atome: new Map(), ladung: -1 }
  let ladung = 0
  const mit = /\^(\d*)([+-])$/.exec(f)
  const ohne = mit ? null : /([+-])$/.exec(f)
  if (mit) {
    ladung = (mit[1] ? Number(mit[1]) : 1) * (mit[2] === '+' ? 1 : -1)
    f = f.slice(0, mit.index)
  } else if (ohne) {
    ladung = ohne[1] === '+' ? 1 : -1
    f = f.slice(0, -1)
  }
  if (ladung === 0 && /[+\-^]/.test(f)) return { fehler: `„${formel}": Ladung nicht lesbar (Schreibweise H3O+, OH-, Fe^3+, SO4^2-).` }
  const a = formelAtome(f)
  return 'fehler' in a ? a : { atome: a.atome, ladung }
}

/** Liest ab `i` bis zur schließenden Klammer bzw. zum Ende */
function gruppe(f: string, i: number): { atome: Atome; ende: number } | { fehler: string } {
  const atome: Atome = new Map()
  while (i < f.length) {
    const c = f[i]
    if (c === ')' || c === ']') return { atome, ende: i }
    let teil: Atome
    if (c === '(' || c === '[') {
      const innen = gruppe(f, i + 1)
      if ('fehler' in innen) return innen
      const zu = f[innen.ende]
      if ((c === '(' && zu !== ')') || (c === '[' && zu !== ']')) return { fehler: 'Klammern passen nicht.' }
      teil = innen.atome
      i = innen.ende + 1
    } else if (/[A-Z]/.test(c)) {
      const sym = /^[A-Z][a-z]?/.exec(f.slice(i))![0]
      // Zwei Buchstaben nur, wenn es das Symbol gibt (sonst „Co" ≠ „C" + „o")
      const s = NACH_SYMBOL.has(sym) ? sym : NACH_SYMBOL.has(c) && sym.length === 2 ? null : sym
      if (s === null || !NACH_SYMBOL.has(s)) return { fehler: `unbekanntes Elementsymbol „${sym}".` }
      teil = new Map([[s, 1]])
      i += s.length
    } else return { fehler: `unerwartetes Zeichen „${c}".` }
    const zahl = /^\d+/.exec(f.slice(i))
    const n = zahl ? Number(zahl[0]) : 1
    if (zahl) i += zahl[0].length
    if (n === 0) return { fehler: 'Index 0.' }
    addiere(atome, teil, n)
  }
  return { atome, ende: i }
}

/** Molare Masse in g/mol (mit den Tabellenwerten); `massen` erlaubt Schultabellen mit gerundeten Werten */
export function molareMasse(formel: string, massen: (e: Element) => number = (e) => e.masse): number | null {
  const r = formelAtome(formel)
  if ('fehler' in r) return null
  let m = 0
  for (const [sym, n] of r.atome) m += massen(NACH_SYMBOL.get(sym)!) * n
  return m
}

/** Schultabelle: eine Nachkommastelle (Cl 35,5; Cu 63,5) */
export const schulMasse = (e: Element): number => Math.round(e.masse * 10) / 10

// ---------- Reaktionsgleichungen ----------

export interface Reaktion {
  edukte: string[]
  produkte: string[]
}

/** „H2 + O2 -> H2O" (auch →, =, ⟶) in Stofflisten; Koeffizienten davor werden NICHT akzeptiert */
export function reaktionLesen(t: string): Reaktion | { fehler: string } {
  const seiten = t
    .replace(/\$|\\ce\{|\}/g, '')
    .split(/\s*(?:->|→|⟶|=|⇌|<=>|⇄)\s*/)
    .filter((x) => x.trim())
  if (seiten.length !== 2) return { fehler: `„${t}" hat keinen eindeutigen Reaktionspfeil.` }
  const [edukte, produkte] = seiten.map((x) =>
    x
      .split(/\s+\+\s+/)
      .map((y) => y.trim())
      .filter(Boolean)
  )
  if (!edukte.length || !produkte.length) return { fehler: `„${t}": Ausgangsstoffe oder Produkte fehlen.` }
  return { edukte, produkte }
}

const ggt = (a: number, b: number): number => (b ? ggt(b, a % b) : Math.abs(a))

/**
 * Kleinste ganzzahlige Koeffizienten (Edukte, dann Produkte). Eindeutig nur, wenn die Atombilanz genau EINE Lösung
 * bis auf Vielfache hat (sonst sind zwei Teilreaktionen vermischt) und alle Koeffizienten positiv sind.
 */
export function ausgleichen(r: Reaktion, ionen = false): { koeffizienten: number[] } | { fehler: string } {
  const stoffe = [...r.edukte, ...r.produkte]
  const atome: Atome[] = []
  for (const s of stoffe) {
    // Ionen (21.12.2026): die Ladung ist eine weitere Bilanz („±"), Elektronen tragen nur Ladung
    const a = ionen ? formelTeilchen(s) : formelAtome(s)
    if ('fehler' in a) return { fehler: a.fehler }
    const m = new Map(a.atome)
    if ('ladung' in a && typeof a.ladung === 'number' && a.ladung) m.set('±', a.ladung)
    atome.push(m)
  }
  const elemente = [...new Set(atome.flatMap((a) => [...a.keys()]))]
  for (const e of elemente) {
    if (e === '±') continue
    const links = atome.slice(0, r.edukte.length).some((a) => a.has(e))
    const rechts = atome.slice(r.edukte.length).some((a) => a.has(e))
    if (links !== rechts) return { fehler: `Das Element ${e} steht nur auf einer Seite – die Gleichung lässt sich nicht ausgleichen.` }
  }
  // Matrix Elemente × Stoffe (Produkte negativ), Kern über Brüche als [Zähler, Nenner]
  const n = stoffe.length
  const M = elemente.map((e) => stoffe.map((_, j) => (atome[j].get(e) ?? 0) * (j < r.edukte.length ? 1 : -1)))
  // Gauß-Elimination mit ganzen Zahlen (Bareiss-artig, Zahlen bleiben klein)
  const zeilen = M.map((z) => [...z])
  const pivots: number[] = []
  let reihe = 0
  for (let sp = 0; sp < n && reihe < zeilen.length; sp++) {
    const p = zeilen.findIndex((z, i) => i >= reihe && z[sp] !== 0)
    if (p < 0) continue
    ;[zeilen[reihe], zeilen[p]] = [zeilen[p], zeilen[reihe]]
    for (let i = 0; i < zeilen.length; i++) {
      if (i === reihe || zeilen[i][sp] === 0) continue
      const a = zeilen[reihe][sp]
      const b = zeilen[i][sp]
      zeilen[i] = zeilen[i].map((x, k) => x * a - zeilen[reihe][k] * b)
      const g = zeilen[i].reduce((acc, x) => ggt(acc, x), 0)
      if (g > 1) zeilen[i] = zeilen[i].map((x) => x / g)
    }
    pivots.push(sp)
    reihe++
  }
  const frei = Array.from({ length: n }, (_, j) => j).filter((j) => !pivots.includes(j))
  if (frei.length === 0) return { fehler: 'Die Atombilanz hat keine Lösung – die Stoffe passen nicht zusammen.' }
  if (frei.length > 1) return { fehler: 'Die Gleichung lässt sich auf mehrere Arten ausgleichen (zwei Reaktionen vermischt) – nicht eindeutig.' }
  // Freie Variable = gemeinsames Vielfaches der Pivot-Elemente; dann x_pivot = −zeile[frei]·t / zeile[pivot]
  const f = frei[0]
  let t = 1
  pivots.forEach((sp, i) => {
    const a = Math.abs(zeilen[i][sp])
    t = (t * a) / ggt(t, a)
  })
  const x = new Array(n).fill(0)
  x[f] = t
  pivots.forEach((sp, i) => (x[sp] = (-zeilen[i][f] * t) / zeilen[i][sp]))
  const g = x.reduce((acc, v) => ggt(acc, v), 0)
  const k = x.map((v) => v / g)
  const vorzeichen = Math.sign(k.find((v) => v !== 0) ?? 1)
  const kk = k.map((v) => v * vorzeichen)
  if (kk.some((v) => v <= 0 || !Number.isInteger(v)))
    return { fehler: 'Beim Ausgleichen ergibt sich ein Koeffizient ≤ 0 – ein Stoff steht auf der falschen Seite.' }
  return { koeffizienten: kk }
}

/** Formel für die Anzeige (mhchem): „H2O" → „$\ce{H2O}$" */
export const ce = (formel: string): string => `$\\ce{${formel.replace(/\s+/g, '')}}$`
