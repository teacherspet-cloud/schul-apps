/**
 * Namensgeber (22.12.2026, abgestimmt „eigener Namensgeber", ohne Netz): aus der Struktur den systematischen
 * Namen nach den Schulregeln bilden und mit dem Namen vergleichen, den die KI zu einer eigenen SMILES liefert.
 * Passt er nicht oder liegt der Stoff außerhalb des Bereichs, lehnt die App ihn ab und die KI bessert nach.
 *
 * Bereich: Alkane, Alkene, Alkine, Halogenalkane, Alkohole, Aldehyde, Ketone, Carbonsäuren (auch Hydroxy-,
 * Oxo- und Aminosäuren), Ester, Ether, Amine; ein Kohlenstoffring (Cycloalkane). Keine Aromaten, keine Ringe mit
 * O/N, keine Amide, keine geladenen Teilchen. Stereoangaben (cis/trans, R/S, D/L, α/β) prüft der Namensgeber nicht.
 *
 * Schreibweisen (abgestimmt „beide, aktuelle anzeigen"): „Propan-2-ol" und „2-Propanol", „Ethylethanoat" und
 * „Ethansäureethylester", „Ethanamin" und „Ethylamin", „Ethoxyethan" und „Diethylether" gelten; angezeigt wird die
 * aktuelle IUPAC-Form. Hauptkette nach IUPAC 2013 (längste Kette vor den meisten Mehrfachbindungen); die ältere
 * Regel (Mehrfachbindungen zuerst) gilt ebenfalls.
 */
import type { StrukturGeo } from './struktur'

const STAMM = [
  '',
  'Meth',
  'Eth',
  'Prop',
  'But',
  'Pent',
  'Hex',
  'Hept',
  'Oct',
  'Non',
  'Dec',
  'Undec',
  'Dodec',
  'Tridec',
  'Tetradec',
  'Pentadec',
  'Hexadec',
  'Heptadec',
  'Octadec',
  'Nonadec',
  'Icos'
]
const ZAHLWORT = ['', '', 'di', 'tri', 'tetra', 'penta', 'hexa']
const HALOGEN: Record<string, string> = { F: 'Fluor', Cl: 'Chlor', Br: 'Brom', I: 'Iod' }

type Art = 'saeure' | 'al' | 'on' | 'ol' | 'amin'
const RANG: Art[] = ['saeure', 'al', 'on', 'ol', 'amin']
const ENDUNG: Record<Art, string> = { saeure: 'säure', al: 'al', on: 'on', ol: 'ol', amin: 'amin' }

interface Atom {
  el: string
  h: number
  nb: number[]
}
interface Mol {
  at: Atom[]
  ord: (a: number, b: number) => number
  ring: number[] | null
}

/** Ausgabe: aktueller Name und alle Schreibweisen, die als richtig gelten */
export interface NamenErgebnis {
  name: string
  varianten: string[]
}

function lesen(g: StrukturGeo): Mol | null {
  const at: Atom[] = g.a.map((a) => ({ el: a[0], h: a[4] ?? 0, nb: [] }))
  const o = new Map<string, number>()
  for (const [a, b, ord] of g.b) {
    at[a].nb.push(b)
    at[b].nb.push(a)
    o.set(a < b ? `${a},${b}` : `${b},${a}`, ord)
  }
  if (g.a.some((a) => (a[3] ?? 0) !== 0)) return null
  // ausdrückliche H-Atome (Stereo) in die H-Zahl
  for (let i = 0; i < at.length; i++) if (at[i].el === 'H') for (const n of at[i].nb) at[n].h++
  if (g.r.length > 1) return null
  const ring = g.r[0] ?? null
  if (ring && ring.some((i) => at[i].el !== 'C')) return null
  // Benzolring (abwechselnde Doppelbindungen) gehört nicht zum Bereich
  if (
    ring &&
    ring.filter((x, k) => (o.get(x < ring[(k + 1) % ring.length] ? `${x},${ring[(k + 1) % ring.length]}` : `${ring[(k + 1) % ring.length]},${x}`) ?? 0) === 2)
      .length >= 3
  )
    return null
  return { at, ord: (a, b) => o.get(a < b ? `${a},${b}` : `${b},${a}`) ?? 0, ring }
}

/** Ein- und mehrfach verzweigte Alkylgruppe (nur C, gesättigt): Name ab dem Bindungsatom */
function alkyl(m: Mol, start: number, von: number): { name: string; c: number; varianten: string[] } | null {
  const teil: number[] = []
  const stapel = [start]
  const gesehen = new Set([von])
  while (stapel.length) {
    const x = stapel.pop()!
    if (gesehen.has(x)) continue
    gesehen.add(x)
    if (m.at[x].el === 'H') continue
    if (m.at[x].el !== 'C' || (m.ring && m.ring.includes(x))) return null
    teil.push(x)
    for (const n of m.at[x].nb)
      if (!gesehen.has(n)) {
        if (m.ord(x, n) !== 1) return null
        stapel.push(n)
      }
  }
  // längste Kette ab dem Bindungsatom
  const kind = (x: number, p: number): number[] => m.at[x].nb.filter((n) => n !== p && m.at[n].el === 'C')
  const laengste = (x: number, p: number): number[] => {
    let best: number[] = []
    for (const k of kind(x, p)) {
      const w = laengste(k, x)
      if (w.length > best.length) best = w
    }
    return [x, ...best]
  }
  const kette = laengste(start, von)
  const zweige: { pos: number; name: string }[] = []
  kette.forEach((x, i) => {
    for (const k of kind(x, i ? kette[i - 1] : von)) if (k !== kette[i + 1]) zweige.push({ pos: i + 1, name: alkyl(m, k, x)!.name })
  })
  const n = kette.length
  const grund = `${STAMM[n].toLowerCase()}yl`
  const name = zweige.length ? `${vorsilben(zweige.map((z) => ({ loc: String(z.pos), name: z.name })))}${grund}` : grund
  const v: string[] = []
  const NAMEN: Record<string, string[]> = {
    '1-methylethyl': ['isopropyl', 'propan-2-yl'],
    '2-methylpropyl': ['isobutyl'],
    '1-methylpropyl': ['sec-butyl', 'butan-2-yl'],
    '1,1-dimethylethyl': ['tert-butyl'],
    '3-methylbutyl': ['isopentyl', 'isoamyl']
  }
  v.push(...(NAMEN[name.toLowerCase()] ?? []))
  return { name: name.toLowerCase(), c: teil.length, varianten: v }
}

/** Vorsilben alphabetisch (ohne di/tri), gleiche zusammengefasst: „2-Chlor-2-methyl", „2,3-Dimethyl", „N,N-Dimethyl" */
function vorsilben(p: { loc: string; name: string }[], mitOrt = true): string {
  const je = new Map<string, string[]>()
  for (const x of p) je.set(x.name, [...(je.get(x.name) ?? []), x.loc])
  const sortiert = [...je].sort(([a], [b]) => a.replace(/[^a-z]/gi, '').localeCompare(b.replace(/[^a-z]/gi, ''), 'de'))
  return sortiert
    .map(([name, locs]) => {
      const teil = `${ZAHLWORT[locs.length]}${/\d/.test(name) ? `(${name})` : name}`
      // N-Orte bleiben immer stehen
      const orte = mitOrt ? locs : locs.filter((l) => l === 'N')
      return orte.length === locs.length ? `${orte.sort(ortSort).join(',')}-${teil}` : teil
    })
    .join('-')
    .replace(/-(?=[a-z(])/g, (m2, i: number, ganz: string) => (/[\dN]/.test(ganz[i - 1] ?? '') ? m2 : ''))
}
const grossAnfang = (s2: string): string => s2.replace(/^((?:[\dN,]+-)*\(?)([a-zäöü])/, (_, a: string, c: string) => a + c.toUpperCase())
const ortSort = (a: string, b: string): number => (a === 'N' ? (b === 'N' ? 0 : -1) : b === 'N' ? 1 : Number(a) - Number(b))

interface Gruppen {
  /** Carbonyl-C mit OH (Säure) bzw. H (Aldehyd) bzw. zwei C (Keton) */
  saeureC: Set<number>
  aldC: Set<number>
  /** Hauptgruppen am C: Art je Vorkommen */
  an: Map<number, Art[]>
  /** Nebengruppen am C (Vorsilbe): Name je Vorkommen */
  neben: Map<number, { name: string; varianten?: string[] }[]>
  /** sekundäres/tertiäres Amin: N, die C-Nachbarn */
  aminN: number | null
  ether: number | null
  ester: { o: number; carbonyl: number; alkylC: number } | null
}

function gruppen(m: Mol): Gruppen | null {
  const { at } = m
  const g: Gruppen = { saeureC: new Set(), aldC: new Set(), an: new Map(), neben: new Map(), aminN: null, ether: null, ester: null }
  const istCarbonyl = (c: number): boolean => at[c].el === 'C' && at[c].nb.some((n) => at[n].el === 'O' && m.ord(c, n) === 2)
  const add = (c: number, a: Art): void => void g.an.set(c, [...(g.an.get(c) ?? []), a])
  for (let i = 0; i < at.length; i++) {
    const a = at[i]
    if (a.el === 'H' || a.el === 'C') continue
    if (HALOGEN[a.el]) {
      if (a.nb.length !== 1 || at[a.nb[0]].el !== 'C') return null
      continue
    }
    if (a.el === 'O') {
      const c = a.nb.filter((n) => at[n].el !== 'H')
      if (c.some((n) => at[n].el !== 'C')) return null
      if (c.length === 1 && m.ord(i, c[0]) === 2) continue
      if (c.length === 1 && a.h === 1) continue
      if (c.length === 2) {
        const carb = c.filter(istCarbonyl)
        if (carb.length === 2) return null
        if (carb.length === 1) {
          if (g.ester || g.ether !== null) return null
          g.ester = { o: i, carbonyl: carb[0], alkylC: c.find((n) => n !== carb[0])! }
        } else {
          if (g.ether !== null || g.ester) return null
          g.ether = i
        }
        continue
      }
      return null
    }
    if (a.el === 'N') {
      const c = a.nb.filter((n) => at[n].el !== 'H')
      if (c.some((n) => at[n].el !== 'C' || m.ord(i, n) !== 1 || istCarbonyl(n))) return null
      if (c.length === 1) continue
      if (g.aminN !== null) return null
      g.aminN = i
      continue
    }
    return null
  }
  // Kohlenstoff: Carbonylgruppen einordnen
  for (let i = 0; i < at.length; i++) {
    if (at[i].el !== 'C') continue
    const os = at[i].nb.filter((n) => at[n].el === 'O')
    const doppel = os.filter((n) => m.ord(i, n) === 2)
    const oh = os.filter((n) => m.ord(i, n) === 1 && at[n].nb.length === 1)
    const cs = at[i].nb.filter((n) => at[n].el === 'C')
    for (const n of at[i].nb) {
      if (m.ord(i, n) > 1 && at[n].el !== 'C' && at[n].el !== 'O') return null
      if (m.ord(i, n) === 3 && at[n].el !== 'C') return null
    }
    if (doppel.length > 1) return null
    if (doppel.length) {
      if (at[i].nb.some((n) => at[n].el === 'N')) return null
      if (g.ester && g.ester.carbonyl === i) continue
      if (oh.length === 1) {
        if (os.length !== 2) return null
        g.saeureC.add(i)
        add(i, 'saeure')
      } else if (oh.length) return null
      else if (cs.length <= 1) {
        if (os.length !== 1) return null
        g.aldC.add(i)
        add(i, 'al')
      } else add(i, 'on')
      continue
    }
    for (let k = 0; k < oh.length; k++) add(i, 'ol')
    for (const n of at[i].nb) if (at[n].el === 'N' && n !== g.aminN) add(i, 'amin')
  }
  return g
}

// ---------- Hauptkette ----------

interface Kandidat {
  p: number[]
  ring: boolean
  haupt: number[]
  mehrfach: { loc: number; ord: number }[]
  vor: { loc: string; name: string; varianten?: string[] }[]
  /** freie H an der Kette (0 = voll besetzt, z. B. Tetrafluorethen) */
  frei: number
}

/** Vergleich zweier Zahlenfolgen: erste Stelle, an der sie sich unterscheiden */
const kleiner = (a: number[], b: number[]): number => {
  const x = [...a].sort((p, q) => p - q)
  const y = [...b].sort((p, q) => p - q)
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}

function bewerten(k: Kandidat, alt: boolean): (number | number[] | string)[] {
  const zahl = (x: string): number => (x === 'N' ? 0 : Number(x))
  const alphabetisch = [...k.vor].sort((a, b) => a.name.localeCompare(b.name, 'de')).map((v) => zahl(v.loc))
  const mehr = -k.mehrfach.length
  const laenge = -k.p.length
  return [
    -k.haupt.length,
    alt ? mehr : laenge,
    alt ? laenge : mehr,
    -k.mehrfach.filter((x) => x.ord === 2).length,
    k.haupt,
    k.mehrfach.map((x) => x.loc),
    k.mehrfach.filter((x) => x.ord === 2).map((x) => x.loc),
    -k.vor.length,
    k.vor.map((v) => zahl(v.loc)),
    alphabetisch.join(',')
  ]
}
function vergleich(a: Kandidat, b: Kandidat, alt: boolean): number {
  const x = bewerten(a, alt)
  const y = bewerten(b, alt)
  for (let i = 0; i < x.length; i++) {
    const p = x[i]
    const q = y[i]
    const d = Array.isArray(p)
      ? kleiner(p, q as number[])
      : typeof p === 'string'
      ? p < (q as string)
        ? -1
        : p > (q as string)
        ? 1
        : 0
      : (p as number) - (q as number)
    if (d) return d
  }
  return 0
}

function kandidaten(m: Mol, g: Gruppen, haupt: Art | null, komponente: Set<number>, ausgenommen: Set<number>): Kandidat[] {
  const { at } = m
  const cs = [...komponente]
  const folgen: { p: number[]; ring: boolean }[] = []
  if (m.ring && m.ring.every((x) => komponente.has(x))) {
    const r = m.ring
    for (let s = 0; s < r.length; s++) for (const d of [1, -1]) folgen.push({ p: r.map((_, i) => r[(s + d * i + r.length * 2) % r.length]), ring: true })
  } else {
    // Baum: alle Wege zwischen zwei C (beide Richtungen)
    for (const u of cs) {
      const vor = new Map<number, number>([[u, -1]])
      const schlange = [u]
      while (schlange.length) {
        const x = schlange.shift()!
        for (const n of at[x].nb)
          if (komponente.has(n) && !vor.has(n)) {
            vor.set(n, x)
            schlange.push(n)
          }
      }
      for (const v of cs) {
        const p: number[] = []
        for (let x = v; x !== -1; x = vor.get(x)!) p.unshift(x)
        folgen.push({ p, ring: false })
      }
    }
  }
  const aus: Kandidat[] = []
  folgen: for (const { p, ring } of folgen) {
    const drin = new Set(p)
    // Säure- und Aldehyd-C der Hauptgruppe müssen in der Kette liegen
    if (haupt === 'saeure' && [...g.saeureC].some((c) => komponente.has(c) && !drin.has(c))) continue
    if (haupt === 'al' && [...g.aldC].some((c) => komponente.has(c) && !drin.has(c))) continue
    const k: Kandidat = { p, ring, haupt: [], mehrfach: [], vor: [], frei: p.reduce((z, x) => z + at[x].h, 0) }
    for (let i = 0; i < p.length; i++) {
      const x = p[i]
      const loc = String(i + 1)
      const naechst = ring ? p[(i + 1) % p.length] : p[i + 1]
      if (naechst !== undefined && naechst !== x) {
        const o = m.ord(x, naechst)
        if (o > 1) k.mehrfach.push({ loc: i + 1, ord: o })
      }
      for (const a of g.an.get(x) ?? []) {
        if (a === haupt) k.haupt.push(i + 1)
        else if (a === 'ol') k.vor.push({ loc, name: 'hydroxy' })
        else if (a === 'on' || a === 'al') k.vor.push({ loc, name: 'oxo' })
        else if (a === 'amin') k.vor.push({ loc, name: 'amino' })
        else continue folgen
      }
      for (const n of at[x].nb) {
        if (drin.has(n) || at[n].el === 'H') continue
        const el = at[n].el
        if (HALOGEN[el]) k.vor.push({ loc, name: HALOGEN[el].toLowerCase() })
        else if (el === 'C') {
          // Doppelbindung zur Seitenkette (Methyliden) gehört nicht zum Bereich – dann muss sie in die Hauptkette
          if (m.ord(x, n) !== 1 || g.an.has(n) || g.saeureC.has(n)) continue folgen
          if ((g.ester && (n === g.ester.carbonyl || n === g.ester.alkylC)) || ausgenommen.has(n)) continue folgen
          const r = alkyl(m, n, x)
          if (!r) continue folgen
          k.vor.push({ loc, name: r.name, varianten: r.varianten })
        } else if (el === 'O' && n === g.ether) {
          const anderer = at[n].nb.find((c) => c !== x && at[c].el === 'C')!
          const r = alkyl(m, anderer, n)
          if (!r) continue folgen
          k.vor.push({ loc, name: alkoxy(r.name), varianten: r.varianten.map(alkoxy) })
        } else if (el === 'N' && n === g.aminN) {
          if (haupt !== 'amin') continue folgen
          k.haupt.push(i + 1)
          for (const c of at[n].nb)
            if (c !== x && at[c].el === 'C') {
              const r = alkyl(m, c, n)
              if (!r) continue folgen
              k.vor.push({ loc: 'N', name: r.name, varianten: r.varianten })
            }
        } else if (el === 'O' && g.ester && n === g.ester.o) {
          // Esterteil: der Säurerest wird wie die Säure benannt
          if (haupt !== 'saeure') continue folgen
        }
      }
    }
    aus.push(k)
  }
  return aus
}
const alkoxy = (n: string): string => (/^(meth|eth|prop|but)yl$/.test(n) ? n.replace(/yl$/, 'oxy') : `${n}oxy`)

// ---------- Name zusammensetzen ----------

function zusammensetzen(k: Kandidat, haupt: Art | null, ohneOrt: { haupt: boolean; mehr: boolean; vor: boolean }): string {
  const n = k.p.length
  let stamm = (k.ring ? 'Cyclo' + STAMM[n].toLowerCase() : STAMM[n]) as string
  const en = k.mehrfach.filter((x) => x.ord === 2).map((x) => x.loc)
  const ins = k.mehrfach.filter((x) => x.ord === 3).map((x) => x.loc)
  const teile: string[] = []
  const ort = (l: number[], weg: boolean): string => (weg ? '' : `-${l.sort((a, b) => a - b).join(',')}-`)
  if (!en.length && !ins.length) teile.push('an')
  else {
    if (en.length) teile.push(`${ort(en, ohneOrt.mehr)}${ZAHLWORT[en.length]}en`)
    if (ins.length) teile.push(`${ort(ins, ohneOrt.mehr)}${ZAHLWORT[ins.length]}in`)
    if (en.length > 1 || ins.length > 1) stamm += 'a'
  }
  let name = stamm + teile.join('')
  if (haupt) {
    const endung = `${ZAHLWORT[k.haupt.length]}${ENDUNG[haupt]}`
    const terminal = haupt === 'saeure' || haupt === 'al'
    name += terminal || ohneOrt.haupt ? endung : `${ort(k.haupt, false)}${endung}`
  }
  name = name.replace(/--/g, '-').replace(/-$/, '')
  const vor = k.vor.length ? vorsilben(k.vor, !ohneOrt.vor) : ''
  return grossAnfang(vor ? `${vor}${name.toLowerCase()}` : name)
}

/** Ortsangaben weglassen, wo der Name ohne sie eindeutig ist (Ethanol, Propen, Butanon, Cyclohexanol …) */
function ortsfrei(k: Kandidat, haupt: Art | null): { haupt: boolean; mehr: boolean; vor: boolean } {
  const n = k.p.length
  const terminal = haupt === 'saeure' || haupt === 'al'
  const nurN = k.vor.every((v) => v.loc === 'N')
  // Hauptgruppe: Ethanol, Methanamin, Propanon/Butanon (C=O nur an C2 möglich), Cyclohexanol
  let h = !haupt || terminal
  if (!h && k.haupt.length === 1 && !k.mehrfach.length) {
    if (k.ring) h = !k.vor.length
    else if (haupt === 'on') h = n <= 4
    else h = n <= 2
  }
  // Mehrfachbindung: Ethen/Propen/Propin, Propensäure, Cyclohexen
  let mb = !k.mehrfach.length
  if (!mb && k.mehrfach.length === 1 && (!k.haupt.length || terminal)) mb = k.ring ? !k.vor.length : n <= 3
  // Vorsilben: Methan-Abkömmlinge; Ethan nur, wenn die Verteilung feststeht
  let v = !k.vor.length || nurN || n === 1
  if (!v && n === 2) v = terminal || (k.vor.length === 1 && !k.haupt.length) || k.frei === 0
  if (!v && k.ring && k.vor.length === 1 && !k.haupt.length && !k.mehrfach.length) v = true
  return { haupt: h, mehr: mb, vor: v }
}

function bestes(m: Mol, g: Gruppen, haupt: Art | null, komp: Set<number>, aus: Set<number>, alt: boolean): Kandidat | null {
  const ks = kandidaten(m, g, haupt, komp, aus)
  if (!ks.length) return null
  return ks.sort((a, b) => vergleich(a, b, alt))[0]
}

/** Kohlenstoff-Teile, die über die C-C-Bindungen zusammenhängen */
function teile(m: Mol): Set<number>[] {
  const aus: Set<number>[] = []
  const gesehen = new Set<number>()
  m.at.forEach((a, i) => {
    if (a.el !== 'C' || gesehen.has(i)) return
    const t = new Set<number>()
    const st = [i]
    while (st.length) {
      const x = st.pop()!
      if (gesehen.has(x)) continue
      gesehen.add(x)
      t.add(x)
      for (const n of m.at[x].nb) if (m.at[n].el === 'C') st.push(n)
    }
    aus.push(t)
  })
  return aus
}

function namen(m: Mol, g: Gruppen, haupt: Art | null, komp: Set<number>, aus: Set<number>): { k: Kandidat; voll: string; kurz: string }[] {
  const ergebnis: { k: Kandidat; voll: string; kurz: string }[] = []
  for (const alt of [false, true]) {
    const k = bestes(m, g, haupt, komp, aus, alt)
    if (!k) continue
    const frei = ortsfrei(k, haupt)
    ergebnis.push({
      k,
      kurz: zusammensetzen(k, haupt, frei),
      voll: zusammensetzen(k, haupt, { haupt: !haupt || haupt === 'saeure' || haupt === 'al', mehr: false, vor: false })
    })
  }
  return ergebnis
}

/**
 * Systematischer Name einer Struktur; null = außerhalb des Bereichs. `name` ist die aktuelle Form,
 * `varianten` alle Schreibweisen, die gelten.
 */
export function systematischerName(geo: StrukturGeo): NamenErgebnis | null {
  const m = lesen(geo)
  if (!m) return null
  const g = gruppen(m)
  if (!g) return null
  if (!m.at.some((a) => a.el === 'C')) return null
  const t = teile(m)
  const gross = grossAnfang

  // Ester: Säurerest wie die Säure benennen, Alkylrest davor bzw. dahinter
  if (g.ester) {
    const { carbonyl, alkylC, o } = g.ester
    if (g.an.size || g.aminN !== null) return null
    const saeureTeil = t.find((x) => x.has(carbonyl))!
    const r = alkyl(m, alkylC, o)
    if (!r) return null
    // Säure: das Ester-O zählt als OH
    g.saeureC.add(carbonyl)
    g.an.set(carbonyl, ['saeure'])
    const s = namen(m, g, 'saeure', saeureTeil, new Set([alkylC]))
    if (!s.length) return null
    const out: string[] = []
    const TRIVIAL: Record<string, string[]> = {
      methansäure: ['ameisensäure', 'formiat'],
      ethansäure: ['essigsäure', 'acetat'],
      propansäure: ['propionsäure', 'propionat'],
      butansäure: ['buttersäure', 'butyrat']
    }
    for (const { kurz, voll } of s)
      for (const saeure of [kurz, voll]) {
        const stamm = saeure.replace(/säure$/, '')
        const alkyle = [r.name, ...r.varianten]
        for (const a of alkyle) {
          const strich = /^\d/.test(a) ? '-' : ''
          out.push(gross(`${a}${stamm.toLowerCase()}oat`), `${saeure}${strich}${a}ester`)
          for (const tri of TRIVIAL[saeure.toLowerCase()] ?? []) {
            if (tri.endsWith('säure')) out.push(gross(`${tri}${strich}${a}ester`))
            else out.push(gross(`${a}${tri}`))
          }
        }
      }
    return { name: out[0], varianten: [...new Set(out)] }
  }

  // Hauptgruppe = ranghöchste vorhandene
  const arten = new Set([...g.an.values()].flat())
  if (g.aminN !== null) arten.add('amin')
  const haupt = RANG.find((a) => arten.has(a)) ?? null

  // Teil mit der Hauptkette: Hauptgruppen dürfen nur in einem Teil liegen
  let komp: Set<number> | undefined
  const mitHaupt = t.filter((x) => [...x].some((c) => (g.an.get(c) ?? []).includes(haupt as Art)))
  if (haupt === 'amin' && g.aminN !== null) {
    if (arten.size > 1 || g.an.size) return null
    // Amin: größter Alkylrest am N trägt den Namen
    const anN = m.at[g.aminN].nb.filter((c) => m.at[c].el === 'C')
    komp = anN.map((c) => t.find((x) => x.has(c))!).sort((a, b) => b.size - a.size)[0]
  } else if (mitHaupt.length > 1) return null
  else if (mitHaupt.length === 1) komp = mitHaupt[0]
  else komp = [...t].sort((a, b) => b.size - a.size || (m.ring && a.has(m.ring[0]) ? -1 : 1))[0]
  if (g.ether !== null) {
    // Ether: der andere Teil muss eine reine Alkylgruppe sein
    const seiten = m.at[g.ether].nb.filter((c) => m.at[c].el === 'C').map((c) => t.find((x) => x.has(c))!)
    if (!seiten.includes(komp)) {
      // Alkoxy-Teil könnte der größere sein, der Hauptteil aber Gruppen tragen – dann bleibt komp
      return null
    }
    // ohne Hauptgruppe: größerer Teil (bei Gleichstand gleichgültig)
    if (!haupt) komp = seiten.sort((a, b) => b.size - a.size)[0]
  }
  for (const x of t) if (x !== komp && g.aminN === null && g.ether === null) return null
  const n = namen(m, g, haupt, komp, new Set())
  if (!n.length) return null
  const out = n.flatMap((x) => [x.kurz, x.voll])

  // Andere Schreibweisen: Ethylamin/Dimethylamin, Diethylether/Ethylmethylether
  const reinAlkyl = (c: number, von: number): ReturnType<typeof alkyl> => alkyl(m, c, von)
  if ((g.aminN !== null || (haupt === 'amin' && arten.size === 1 && [...g.an.values()].flat().length === 1)) && !m.ring) {
    const nIdx = g.aminN ?? m.at.findIndex((a) => a.el === 'N')
    const reste = m.at[nIdx].nb.filter((c) => m.at[c].el === 'C').map((c) => reinAlkyl(c, nIdx))
    if (reste.every(Boolean)) {
      const je = new Map<string, number>()
      for (const r of reste) je.set(r!.name, (je.get(r!.name) ?? 0) + 1)
      out.push(
        gross(
          [...je]
            .sort(([a], [b]) => a.localeCompare(b, 'de'))
            .map(([a, z]) => `${ZAHLWORT[z]}${a}`)
            .join('') + 'amin'
        )
      )
    }
  }
  if (g.ether !== null && !haupt && !m.ring) {
    const reste = m.at[g.ether].nb.filter((c) => m.at[c].el === 'C').map((c) => reinAlkyl(c, g.ether!))
    if (reste.every(Boolean)) {
      const [a, b] = reste.map((r) => r!.name)
      if (a === b) out.push(gross(`di${a}ether`))
      else out.push(gross(`${a}${b}ether`), gross(`${b}${a}ether`))
    }
  }
  return { name: out[0], varianten: [...new Set(out)] }
}

// ---------- Vergleich ----------

const STEREO = /^(?:\((?:\d*[RSEZ](?:,\s*\d*[RSEZ])*)\)-|cis-|trans-|meso-|[DL]-|n-|[αβ]-|alpha-|beta-)+/i
function zerlegen(name: string): { buchstaben: string; orte: string } {
  const ohne = name
    .trim()
    .replace(STEREO, '')
    .replace(/\((?:\d*[RSEZ](?:,\s*\d*[RSEZ])*)\)-?/g, '')
  const orte = [...ohne.matchAll(/(?:^|[-(\s])((?:\d+|N)(?:,(?:\d+|N))*)(?=-)/g)].map((x) => x[1]).join('|')
  const buchstaben = ohne
    .replace(/(?:^|[-(\s])((?:\d+|N)(?:,(?:\d+|N))*)(?=-)/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/[^a-z]/g, '')
  return { buchstaben, orte }
}

/** Passt der Name zur Struktur? Liefert die anzuzeigende (aktuelle) Schreibweise. */
export function namePruefen(gegeben: string, geo: StrukturGeo): { ok: true; anzeige: string } | { ok: false; grund: 'unbekannt' | 'falsch'; richtig?: string } {
  const r = systematischerName(geo)
  if (!r) return { ok: false, grund: 'unbekannt' }
  const z = zerlegen(gegeben)
  const passt = r.varianten.some((v) => {
    const w = zerlegen(v)
    if (w.buchstaben !== z.buchstaben) return false
    if (w.orte === z.orte) return true
    // „Cyclohexanol" für „Cyclohexan-1-ol" bzw. „2-Methylcyclohexanol": die 1 der einzigen Hauptgruppe im Ring darf fehlen
    return /^cyclo|cyclo/.test(w.buchstaben) && w.orte.replace(/\|?1$/, '') === z.orte
  })
  return passt ? { ok: true, anzeige: r.name } : { ok: false, grund: 'falsch', richtig: r.name }
}
