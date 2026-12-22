/**
 * Fischer-, Haworth- und Sesselform (22.12.2026, mit der Lehrkraft abgestimmt).
 *
 * Grundsatz: Jede Darstellung ist ein RÄUMLICHES Modell (Atome mit x = rechts, y = nach hinten, z = nach oben). Aus
 * demselben Modell entstehen die Zeichnung (Projektion aufs Blatt) und eine SMILES mit Raumangabe (@/@@, aus dem
 * Spatprodukt der Nachbarrichtungen). tests/projektion.test.ts lässt RDKit daraus R/S bestimmen und vergleicht mit
 * dem Lehrbuch – eine falsch gezeichnete OH-Gruppe fällt so als falsches D/L bzw. α/β auf.
 *
 * Quelle sind allein die Fischer-Vorlagen. Haworth und Sessel entstehen daraus nach den Lehrbuchregeln:
 * rechts in der Fischer-Projektion → unten im Haworth-Ring; beim D-Zucker zeigt die Restkette am ringschließenden C
 * nach oben; α = anomere OH-Gruppe auf der Gegenseite dieser Restkette, β = auf derselben Seite.
 */

/** Sesselform: Höhe der Ringatome über/unter der Mittelebene und Neigung der Blickrichtung (Probe 22.12.2026) */
const SESSEL_Z = 0.36
const SESSEL_T = 0.45
/** Sessel: Breite des Rings (Schrift stößt sonst zusammen) */
const SESSEL_B = 2.0
/** Sessel leicht gedreht: vordere und hintere Atome liegen sonst übereinander (axiales H auf dem Ring-O) */
const SESSEL_D = -0.25

// ---------- Gruppen ----------

/** Seitengruppe: SMILES-Stück (erstes Atom bindet an), Text auf dem Blatt (Ziffern tiefgestellt), Text links vom Strich */
interface Gruppe {
  smiles: string
  text: string
  links?: string
}
const G: Record<string, Gruppe> = {
  H: { smiles: '[H]', text: 'H' },
  OH: { smiles: 'O', text: 'OH', links: 'HO' },
  NH2: { smiles: 'N', text: 'NH2', links: 'H2N' },
  CH3: { smiles: 'C', text: 'CH3', links: 'H3C' },
  CHO: { smiles: 'C=O', text: 'CHO', links: 'OHC' },
  COOH: { smiles: 'C(=O)O', text: 'COOH', links: 'HOOC' },
  CH2OH: { smiles: 'CO', text: 'CH2OH', links: 'HOCH2' },
  CH2SH: { smiles: 'CS', text: 'CH2SH', links: 'HSH2C' },
  'CH(CH3)2': { smiles: 'C(C)C', text: 'CH(CH3)2' },
  'CH2CH(CH3)2': { smiles: 'CC(C)C', text: 'CH2CH(CH3)2' },
  CH2C6H5: { smiles: 'Cc1ccccc1', text: 'CH2C6H5' },
  CH2COOH: { smiles: 'CC(=O)O', text: 'CH2COOH' },
  CH2CH2COOH: { smiles: 'CCC(=O)O', text: 'CH2CH2COOH' },
  '(CH2)4NH2': { smiles: 'CCCCN', text: '(CH2)4NH2' },
  CH2CH2SCH3: { smiles: 'CCSC', text: 'CH2CH2SCH3' },
  CH2C6H4OH: { smiles: 'Cc1ccc(O)cc1', text: 'CH2C6H4OH' },
  CH2CONH2: { smiles: 'CC(N)=O', text: 'CH2CONH2' },
  CH2CH2CONH2: { smiles: 'CCC(N)=O', text: 'CH2CH2CONH2' },
  '(CH2)3NHC(NH)NH2': { smiles: 'CCCNC(=N)N', text: '(CH2)3NHC(NH)NH2' }
}
export type GruppenName = keyof typeof G

// ---------- Räumliches Modell und SMILES ----------

type V3 = [number, number, number]
interface Knoten {
  /** Atom (Element) oder Gruppe (dann ein Blatt mit SMILES-Stück) */
  el?: string
  gruppe?: string
  /** Lage im Raum (für Raumangabe und Zeichnung) */
  p: V3
}
interface Modell {
  k: Knoten[]
  /** Bindungen: a, b, Ordnung */
  b: [number, number, number][]
  /** Atome, deren Raumangabe zählt */
  stereo: number[]
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const spat = (a: V3, b: V3, c: V3): number => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])

/**
 * SMILES mit Raumangabe. Reihenfolge der Nachbarn wie in der SMILES-Regel: Vorgänger, Ringziffern, Äste, Fortsetzung.
 * „@": vom ersten Nachbarn aus gesehen laufen die übrigen gegen den Uhrzeigersinn. Das Vorzeichen des Spatprodukts
 * ist mit L-Alanin (S) und D-Glycerinaldehyd (R) geeicht (tests/projektion.test.ts).
 */
export function modellSmiles(m: Modell, richtung: { vektoren?: Map<number, Map<number, V3>> } = {}): string {
  const nb = (i: number): number[] => m.b.filter(([a, b]) => a === i || b === i).map(([a, b]) => (a === i ? b : a))
  const ord = (i: number, j: number): number => m.b.find(([a, b]) => (a === i && b === j) || (a === j && b === i))![2]
  const start = m.k.findIndex((k) => k.el && k.el !== 'H')
  // 1. Durchlauf: Baum und Ringschlüsse
  const besucht = new Set<number>()
  const kinder = new Map<number, number[]>()
  const ringe: [number, number][] = []
  const tief = (i: number, von: number): void => {
    besucht.add(i)
    kinder.set(i, [])
    for (const n of nb(i)) {
      if (n === von) continue
      if (besucht.has(n)) {
        if (!ringe.some(([a, b]) => (a === n && b === i) || (a === i && b === n))) ringe.push([n, i])
        continue
      }
      kinder.get(i)!.push(n)
      tief(n, i)
    }
  }
  tief(start, -1)
  const ziffer = new Map<string, number>()
  ringe.forEach(([a, b], k) => ziffer.set(`${a}-${b}`, k + 1))
  // 2. Durchlauf: schreiben
  const zeichen = (o: number): string => (o === 2 ? '=' : o === 3 ? '#' : '')
  const schreib = (i: number, von: number): string => {
    const k = m.k[i]
    const reihe: number[] = von >= 0 ? [von] : []
    let ringText = ''
    for (const [a, b] of ringe) {
      if (a === i || b === i) {
        const anderer = a === i ? b : a
        ringText += zeichen(ord(a, b)) + ziffer.get(`${a}-${b}`)
        reihe.push(anderer)
      }
    }
    const ks = kinder.get(i) ?? []
    reihe.push(...ks)
    let atom: string
    if (k.gruppe) return G[k.gruppe].smiles
    if (m.stereo.includes(i) && reihe.length === 4) {
      const vek = (n: number): V3 => richtung.vektoren?.get(i)?.get(n) ?? sub(m.k[n].p, k.p)
      const [v0, v1, v2, v3] = reihe.map(vek)
      const s = spat(sub(v1, v0), sub(v2, v0), sub(v3, v0))
      atom = `[${k.el}${s > 0 ? '@@' : '@'}]`
    } else atom = k.el === 'C' || k.el === 'O' || k.el === 'N' || k.el === 'S' ? k.el : `[${k.el}]`
    const teile = ks.map((n) => {
      const t = zeichen(ord(i, n)) + (m.k[n].gruppe ? G[m.k[n].gruppe!].smiles : schreib(n, i))
      return t
    })
    const letzter = teile.pop()
    return atom + ringText + teile.map((t) => `(${t})`).join('') + (letzter ?? '')
  }
  return schreib(start, -1)
}

// ---------- Fischer ----------

/** Eine Zeile der Fischer-Projektion: Gruppen links und rechts am C; `keto`: C=O ohne Raumangabe */
export interface FischerZeile {
  l: GruppenName
  r: GruppenName
}
export interface FischerVorlage {
  oben: GruppenName
  zeilen: (FischerZeile | 'keto')[]
  unten: GruppenName
}

/** Fischer: waagerechte Bindungen nach vorn (y < 0), senkrechte nach hinten */
const LINKS3: V3 = [-1, -1, 0]
const RECHTS3: V3 = [1, -1, 0]
const HOCH3: V3 = [0, 1, 1]
const TIEF3: V3 = [0, 1, -1]

/**
 * Fischer-Modell: senkrechte Bindungen zeigen nach hinten, waagerechte nach vorn (y = hinten, also y < 0 = vorn).
 * Jedes C bekommt seine eigenen Richtungen – die Kette ist im Raum gekrümmt, die Projektion stapelt die Zentren.
 */
function fischerModell(f: FischerVorlage): { m: Modell; vektoren: Map<number, Map<number, V3>> } {
  const k: Knoten[] = []
  const b: [number, number, number][] = []
  const stereo: number[] = []
  const vektoren = new Map<number, Map<number, V3>>()
  const vor: V3 = [0, 0, 0]
  const oben = k.push({ gruppe: f.oben, p: vor }) - 1
  let zuletzt = oben
  const zentren: number[] = []
  f.zeilen.forEach((z) => {
    const c = k.push({ el: 'C', p: vor }) - 1
    b.push([zuletzt, c, 1])
    zentren.push(c)
    if (z === 'keto') {
      const o = k.push({ el: 'O', p: vor }) - 1
      b.push([c, o, 2])
    } else {
      const l = k.push({ gruppe: z.l, p: vor }) - 1
      const r = k.push({ gruppe: z.r, p: vor }) - 1
      b.push([c, l, 1], [c, r, 1])
      stereo.push(c)
      vektoren.set(
        c,
        new Map([
          [l, LINKS3],
          [r, RECHTS3]
        ])
      )
    }
    zuletzt = c
  })
  const unten = k.push({ gruppe: f.unten, p: vor }) - 1
  b.push([zuletzt, unten, 1])
  // senkrechte Nachbarn: oben/unten, nach hinten
  zentren.forEach((c, n) => {
    const v = vektoren.get(c)
    if (!v) return
    v.set(n === 0 ? oben : zentren[n - 1], HOCH3)
    v.set(n === zentren.length - 1 ? unten : zentren[n + 1], TIEF3)
  })
  return { m: { k, b, stereo }, vektoren }
}

export function fischerSmiles(f: FischerVorlage): string {
  const { m, vektoren } = fischerModell(f)
  return modellSmiles(m, { vektoren })
}

/** Spiegelbild (D ↔ L): links und rechts tauschen */
export const gespiegelt = (f: FischerVorlage): FischerVorlage => ({ ...f, zeilen: f.zeilen.map((z) => (z === 'keto' ? z : { l: z.r, r: z.l })) })

// ---------- Ringformen (Haworth, Sessel) aus der Fischer-Vorlage ----------

/** Ring: Atome in Ringreihenfolge ab dem Ring-O, je Ring-C die Gruppe oben und unten */
export interface RingVorlage {
  /** 'pyranose' (Sechsring) oder 'furanose' (Fünfring) */
  art: 'pyranose' | 'furanose' | 'cyclohexan'
  /** je Ring-C (in Reihenfolge ab dem anomeren C, im Uhrzeigersinn von oben gesehen): oben, unten */
  c: [GruppenName, GruppenName][]
}

/**
 * Ringform nach Lehrbuchregel. anomer: Zeile des anomeren C (0 = oberste Gruppe ist CHO bei Aldosen → C1;
 * Ketosen: die keto-Zeile), schluss: Zeile, deren OH den Ring schließt.
 */
export function ringAusFischer(f: FischerVorlage, anomerie: 'alpha' | 'beta'): RingVorlage {
  const aldose = f.oben === 'CHO'
  const ketoZeile = f.zeilen.indexOf('keto')
  const schluss = f.zeilen.length - 1 // ringschließendes C: unterstes Stereozentrum
  const anfang = aldose ? -1 : ketoZeile // −1 = das CHO oben ist C1
  const groesse = schluss - anfang + 1 // Ring-C
  if (groesse !== 5 && groesse !== 4) throw new Error('Ringgröße nicht unterstützt')
  const zeile = (n: number): FischerZeile => f.zeilen[n] as FischerZeile
  const sZ = zeile(schluss)
  const dZucker = sZ.r === 'OH'
  const rest: GruppenName = f.unten // Restkette am ringschließenden C (CH2OH)
  const restOben = dZucker
  // anomeres C
  const anomerAnders: GruppenName = aldose ? 'H' : f.oben // Aldose: H; Ketose: CH2OH (C1)
  const ohOben = anomerie === 'beta' ? restOben : !restOben
  const c: [GruppenName, GruppenName][] = [ohOben ? ['OH', anomerAnders] : [anomerAnders, 'OH']]
  for (let n = anfang + 1; n < schluss; n++) {
    const z = zeile(n)
    // rechts → unten
    c.push([z.l, z.r])
  }
  c.push(restOben ? [rest, 'H'] : ['H', rest])
  return { art: groesse === 5 ? 'pyranose' : 'furanose', c }
}

export const CYCLOHEXAN_RING: RingVorlage = { art: 'cyclohexan', c: Array.from({ length: 6 }, () => ['H', 'H'] as [GruppenName, GruppenName]) }

/** Winkel der Ringplätze (von oben, Uhrzeigersinn ab dem Ring-O hinten rechts) */
function ringWinkel(n: number): number[] {
  // Sechsring: O 60°, C1 0°, C2 −60°, … ; Fünfring: O 90°, dann im Abstand 72°
  const start = n === 6 ? 60 : 90
  const schritt = 360 / n
  return Array.from({ length: n }, (_, k) => ((start - k * schritt) * Math.PI) / 180)
}

export interface RaumBild {
  m: Modell
  /** je Ring-C: Index der oberen/unteren Gruppe (für Zeichnung) */
  ring: number[]
  /** Paare (Atom, Gruppe) mit Bindung – für Strichrichtungen */
  art: 'haworth' | 'sessel'
}

/**
 * Raummodell eines Rings. haworth: flacher Ring, Gruppen senkrecht; sessel: Sesselform (⁴C₁), Gruppen axial bzw.
 * äquatorial – „oben" am oberen Ringatom ist axial, am unteren äquatorial.
 * drehen: 'keine' | 'ansicht' (180° um die Blickachse: links↔rechts, oben↔unten – Fructose in der Saccharose) |
 * 'quer' (180° um die Waagerechte: oben↔unten, vorn↔hinten – zweiter Ring bei β-1,4).
 */
export function ringModell(
  r: RingVorlage,
  art: 'haworth' | 'sessel',
  versatz: V3 = [0, 0, 0],
  drehen: 'keine' | 'ansicht' | 'quer' = 'keine'
): RaumBild & { cIndex: number[]; gruppen: [number, number][] } {
  const mitO = r.art !== 'cyclohexan'
  const n = r.c.length + (mitO ? 1 : 0)
  const w = ringWinkel(n).map((x) => (art === 'sessel' ? x + SESSEL_D : x))
  const k: Knoten[] = []
  const b: [number, number, number][] = []
  const ringAtome: number[] = []
  const dreh = (p: V3): V3 => {
    const q: V3 = drehen === 'ansicht' ? [-p[0], p[1], -p[2]] : drehen === 'quer' ? [p[0], -p[1], -p[2]] : p
    return [q[0] + versatz[0], q[1] + versatz[1], q[2] + versatz[2]]
  }
  const R = art === 'haworth' ? 1 : 1
  const hoehe = (i: number): number => (art === 'sessel' ? (i % 2 === 0 ? SESSEL_Z : -SESSEL_Z) : 0)
  // Sessel: Plätze abwechselnd oben/unten – C1 (Platz 1) unten, C4 (Platz 4) oben → ⁴C₁
  for (let i = 0; i < n; i++) {
    // Haworth: Hinterkante etwas schmaler (Perspektive)
    const breit = art === 'haworth' ? (n === 5 ? 1.9 : 1.55) * (Math.sin(w[i]) > 0.5 ? 0.82 : 1) : SESSEL_B
    const p: V3 = [Math.cos(w[i]) * R * breit, Math.sin(w[i]) * R, hoehe(i)]
    const el = mitO && i === 0 ? 'O' : 'C'
    ringAtome.push(k.push({ el, p: dreh(p) }) - 1)
  }
  for (let i = 0; i < n; i++) b.push([ringAtome[i], ringAtome[(i + 1) % n], 1])
  const gruppen: [number, number][] = []
  const cIndex: number[] = []
  r.c.forEach(([oben, unten], j) => {
    const platz = j + (mitO ? 1 : 0)
    const a = ringAtome[platz]
    cIndex.push(a)
    const pa = k[a].p
    const roh: V3 = [
      Math.cos(w[platz]) * (art === 'haworth' ? (n === 5 ? 1.9 : 1.55) * (Math.sin(w[platz]) > 0.5 ? 0.82 : 1) : SESSEL_B),
      Math.sin(w[platz]),
      hoehe(platz)
    ]
    let vOben: V3
    let vUnten: V3
    if (art === 'haworth') {
      // Striche ins Ringinnere (vorn nach oben, hinten nach unten) kurz – sonst treffen sie die Beschriftung gegenüber
      const t = Math.sin(w[platz])
      vOben = [0, 0, t < -0.5 ? 0.5 : 1]
      vUnten = [0, 0, t > 0.5 ? -0.5 : -1]
    } else {
      const auf = hoehe(platz) > 0
      // äquatorial: parallel zu den übernächsten Ringbindungen (Lehrbuchregel), nach außen
      const lage = (q: number): V3 => {
        const j2 = ((q % n) + n) % n
        return [Math.cos(w[j2]) * SESSEL_B, Math.sin(w[j2]), hoehe(j2)]
      }
      const d1 = sub(lage(platz - 1), lage(platz - 2))
      const d2 = sub(lage(platz + 1), lage(platz + 2))
      const e: V3 = [d1[0] + d2[0], d1[1] + d2[1], d1[2] + d2[2]]
      const le = Math.hypot(...e) || 1
      const axial: V3 = [0, 0, auf ? 0.8 : -0.8]
      const aequ: V3 = [(e[0] / le) * 0.85, (e[1] / le) * 0.85, (e[2] / le) * 0.85]
      vOben = auf ? axial : aequ
      vUnten = auf ? aequ : axial
    }
    const pos = (v: V3): V3 => dreh([roh[0] + v[0], roh[1] + v[1], roh[2] + v[2]])
    void pa
    const go = k.push({ gruppe: oben, p: pos(vOben) }) - 1
    const gu = k.push({ gruppe: unten, p: pos(vUnten) }) - 1
    b.push([a, go, 1], [a, gu, 1])
    gruppen.push([go, gu])
  })
  return { m: { k, b, stereo: cIndex }, ring: ringAtome, art, cIndex, gruppen }
}

export function ringSmiles(r: RingVorlage, art: 'haworth' | 'sessel' = 'haworth'): string {
  return modellSmiles(ringModell(r, art).m)
}

// ---------- Zweifachzucker ----------

export interface ZweiVorlage {
  /** erster Ring (links), zweiter Ring (rechts) */
  a: RingVorlage
  b: RingVorlage
  /** Bindung: Ring-C-Nummer (0 = anomeres C) am ersten und am zweiten Ring, und welche Seite (oben/unten) dort ersetzt wird */
  vonC: number
  vonSeite: 'oben' | 'unten'
  zuC: number
  zuSeite: 'oben' | 'unten'
  drehenB: 'keine' | 'ansicht' | 'quer'
}

/** Zwei Ringe, verbunden über ein O (die OH-Gruppen an den Bindungsstellen fallen weg) */
export function zweiModell(z: ZweiVorlage): RaumBild & { teile: ReturnType<typeof ringModell>[]; bruecke: number } {
  const A = ringModell(z.a, 'haworth')
  const B = ringModell(z.b, 'haworth', [4.0, 0, 0], z.drehenB)
  const k: Knoten[] = [...A.m.k]
  const versatz = k.length
  k.push(...B.m.k)
  const b: [number, number, number][] = [...A.m.b, ...B.m.b.map(([x, y, o]) => [x + versatz, y + versatz, o] as [number, number, number])]
  const stereo = [...A.m.stereo, ...B.m.stereo.map((x) => x + versatz)]
  // Gruppen an den Bindungsstellen (OH) ersetzen: der erste wird zum Brücken-O, der zweite entfällt
  const gA = A.gruppen[z.vonC][z.vonSeite === 'oben' ? 0 : 1]
  const gB = B.gruppen[z.zuC][z.zuSeite === 'oben' ? 0 : 1] + versatz
  const cB = B.cIndex[z.zuC] + versatz
  const pA = k[gA].p
  const pB = k[gB].p
  k[gA] = { el: 'O', p: [(pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2, (pA[2] + pB[2]) / 2] }
  // Bindung cB–gB auf cB–Brücke umlegen; gB bleibt als leerer Knoten ohne Bindung (wird nicht gezeichnet)
  const idx = b.findIndex(([x, y]) => (x === cB && y === gB) || (x === gB && y === cB))
  b[idx] = [cB, gA, 1]
  k[gB] = { gruppe: 'H', p: pB }
  const ohneB = b
  // Der leere Knoten gB darf in der SMILES nicht vorkommen: entfernen und Indizes schieben
  const weg = gB
  const neuK = k.filter((_, i) => i !== weg)
  const schieb = (i: number): number => (i > weg ? i - 1 : i)
  const neuB = ohneB.map(([x, y, o]) => [schieb(x), schieb(y), o] as [number, number, number])
  const teile = [
    A,
    {
      ...B,
      cIndex: B.cIndex.map((x) => schieb(x + versatz)),
      ring: B.ring.map((x) => schieb(x + versatz)),
      gruppen: B.gruppen.map(([o, u]) => [o + versatz === weg ? -1 : schieb(o + versatz), u + versatz === weg ? -1 : schieb(u + versatz)] as [number, number])
    }
  ]
  return { m: { k: neuK, b: neuB, stereo: stereo.map(schieb) }, ring: [], art: 'haworth', teile, bruecke: schieb(gA) }
}

// ---------- Zeichnen ----------

export interface ProjektionsBild {
  svg: string
  widthMm: number
  heightMm: number
}
const SCHWARZ = '#1b1f24'
const MARKE = '#c62828'
const r2 = (x: number): number => Math.round(x * 100) / 100
const FAM = 'font-family="Arial, Helvetica, sans-serif"'

/** Text mit tiefgestellten Ziffern; Anker start/middle/end; liefert SVG und Breite */
function formelText(t: string, x: number, y: number, fs: number, anker: 'start' | 'middle' | 'end', farbe = SCHWARZ): { svg: string; breite: number } {
  let breite = 0
  const teile = [...t].map((ch) => {
    if (/[0-9]/.test(ch)) {
      breite += fs * 0.42
      return `<tspan dy="${r2(fs * 0.25)}" font-size="${r2(fs * 0.72)}">${ch}</tspan><tspan dy="${r2(-fs * 0.25)}">\u200b</tspan>`
    }
    breite += fs * (/[A-Z]/.test(ch) ? 0.68 : ch === '(' || ch === ')' ? 0.34 : 0.5)
    return ch
  })
  return {
    svg: `<text x="${r2(x)}" y="${r2(y + fs * 0.36)}" ${FAM} font-size="${r2(fs)}" fill="${farbe}" text-anchor="${anker}">${teile.join('')}</text>`,
    breite
  }
}

class Leinwand {
  teile: string[] = []
  x0 = Infinity
  y0 = Infinity
  x1 = -Infinity
  y1 = -Infinity
  constructor(public L: number) {}
  dehne(x: number, y: number): void {
    this.x0 = Math.min(this.x0, x)
    this.y0 = Math.min(this.y0, y)
    this.x1 = Math.max(this.x1, x)
    this.y1 = Math.max(this.y1, y)
  }
  linie(x1: number, y1: number, x2: number, y2: number, w = this.L * 0.075, f = SCHWARZ): void {
    this.teile.push(`<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${f}" stroke-width="${r2(w)}" stroke-linecap="round"/>`)
    this.dehne(x1, y1)
    this.dehne(x2, y2)
  }
  text(t: string, x: number, y: number, fs: number, anker: 'start' | 'middle' | 'end', f = SCHWARZ): number {
    const { svg, breite } = formelText(t, x, y, fs, anker, f)
    this.teile.push(svg)
    const links = anker === 'start' ? x : anker === 'end' ? x - breite : x - breite / 2
    this.dehne(links, y - fs * 0.6)
    this.dehne(links + breite, y + fs * 0.6)
    return breite
  }
  fertig(maxB?: number, maxH?: number): ProjektionsBild {
    const rand = this.L * 0.25
    const w0 = this.x1 - this.x0 + 2 * rand
    const h0 = this.y1 - this.y0 + 2 * rand
    const f = Math.min(1, maxB ? maxB / w0 : 1, maxH ? maxH / h0 : 1)
    const widthMm = r2(w0 * f)
    const heightMm = r2(h0 * f)
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="${r2(this.x0 - rand)} ${r2(this.y0 - rand)} ${r2(
        w0
      )} ${r2(h0)}">${this.teile.join('')}</svg>`,
      widthMm,
      heightMm
    }
  }
}

export interface ProjektionsOptionen {
  bindungMm?: number
  maxBreiteMm?: number
  maxHoeheMm?: number
  /** Lösung: die Gruppe, die über D/L entscheidet, farbig */
  loesung?: boolean
}

/** Zeile, die über D/L entscheidet: unterstes Stereozentrum (Zucker), bei einem Zentrum dieses */
export function dlZeile(f: FischerVorlage): number {
  for (let n = f.zeilen.length - 1; n >= 0; n--) {
    const z = f.zeilen[n]
    if (z !== 'keto' && z.l !== z.r) return n
  }
  return -1
}

/** Fischer-Projektion im Schulstil: C ausgeschrieben, waagerechte Gruppen links/rechts */
export function fischerSvg(f: FischerVorlage, o: ProjektionsOptionen = {}): ProjektionsBild {
  const L = o.bindungMm ?? 7
  const fs = L * 0.46
  const c = new Leinwand(L)
  const dl = o.loesung ? dlZeile(f) : -1
  const abstand = L * 1.25
  const n = f.zeilen.length
  const yC = (i: number): number => (i + 1) * abstand
  const randC = fs * 0.62
  // oben
  c.text(G[f.oben].text, 0, 0, fs, 'middle')
  for (let i = 0; i < n; i++) {
    const y = yC(i)
    c.linie(0, y - abstand + randC, 0, y - randC)
    c.text('C', 0, y, fs, 'middle')
    const z = f.zeilen[i]
    if (z === 'keto') {
      // C=O nach rechts
      const d = L * 0.1
      c.linie(randC, y - d, L - randC * 0.7, y - d)
      c.linie(randC, y + d, L - randC * 0.7, y + d)
      c.text('O', L, y, fs, 'middle')
      continue
    }
    const farbe = (g: GruppenName): string => (i === dl && g !== 'H' ? MARKE : SCHWARZ)
    c.linie(-randC, y, -L + randC * 0.4, y, undefined, farbe(z.l))
    c.text(G[z.l].links ?? G[z.l].text, -L + randC * 0.1, y, fs, 'end', farbe(z.l))
    c.linie(randC, y, L - randC * 0.4, y, undefined, farbe(z.r))
    c.text(G[z.r].text, L - randC * 0.1, y, fs, 'start', farbe(z.r))
  }
  const yU = yC(n)
  c.linie(0, yU - abstand + randC, 0, yU - randC)
  c.text(G[f.unten].text, 0, yU, fs, 'middle')
  return c.fertig(o.maxBreiteMm, o.maxHoeheMm)
}

/** Projektion aufs Blatt: x bleibt, hinten liegt höher, oben ist oben */
const proj = (art: 'haworth' | 'sessel', p: V3): [number, number] => (art === 'haworth' ? [p[0], -p[1] * 0.85 - p[2]] : [p[0], -p[1] * SESSEL_T - p[2]])

/** Haworth- bzw. Sesselform zeichnen – aus dem Raummodell, also genau so, wie die Raumangabe geprüft ist */
export function ringSvg(bild: RaumBild & { teile?: ReturnType<typeof ringModell>[]; bruecke?: number }, o: ProjektionsOptionen = {}): ProjektionsBild {
  const L = (o.bindungMm ?? 7) * (bild.art === 'haworth' ? 1.15 : 1.45)
  const fs = (o.bindungMm ?? 7) * 0.4
  const c = new Leinwand(L)
  const m = bild.m
  const P = m.k.map((k) => proj(bild.art, k.p).map((v) => v * L) as [number, number])
  const teile = bild.teile ?? [bild as ReturnType<typeof ringModell>]
  const beschriftetO = new Set(m.k.map((k, i) => (k.el === 'O' ? i : -1)).filter((i) => i >= 0))
  const randO = fs * 0.6
  const kuerze = (a: number, b: number): [number, number, number, number] => {
    let [x1, y1] = P[a]
    let [x2, y2] = P[b]
    const d = Math.hypot(x2 - x1, y2 - y1) || 1
    const ux = (x2 - x1) / d
    const uy = (y2 - y1) / d
    if (beschriftetO.has(a)) (x1 += ux * randO), (y1 += uy * randO)
    if (beschriftetO.has(b)) (x2 -= ux * randO), (y2 -= uy * randO)
    return [x1, y1, x2, y2]
  }
  for (const t of teile) {
    const ring = t.ring
    const tiefe = ring.map((i) => m.k[i].p[1])
    const vorn = Math.min(...tiefe)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const b = ring[(i + 1) % ring.length]
      const mittel = (m.k[a].p[1] + m.k[b].p[1]) / 2
      // Haworth: vordere Kanten fett
      const fett = bild.art === 'haworth' && mittel < vorn + 0.6
      c.linie(...kuerze(a, b), fett ? L * 0.16 : L * 0.065)
    }
    // Ring-O
    for (const i of ring) if (m.k[i].el === 'O') c.text('O', P[i][0], P[i][1], fs, 'middle')
    // Gruppen
    t.cIndex.forEach((a, j) => {
      for (const g of t.gruppen[j]) {
        if (g < 0) continue
        const kn = m.k[g]
        if (!kn.gruppe && g !== bild.bruecke) continue
        if (g === bild.bruecke) continue
        const [x, y] = P[g]
        const [xa, ya] = P[a]
        const nachOben = y < ya
        const d = Math.hypot(x - xa, y - ya) || 1
        const ende: [number, number] = [x - ((x - xa) / d) * fs * 0.55, y - ((y - ya) / d) * fs * 0.55]
        c.linie(xa, ya, ende[0], ende[1], L * 0.06)
        const gr = G[kn.gruppe!]
        const waagerecht = Math.abs(x - xa) > Math.abs(y - ya) * 0.8
        if (waagerecht) c.text(x < xa ? gr.links ?? gr.text : gr.text, x + (x < xa ? fs * 0.25 : -fs * 0.25), y, fs, x < xa ? 'end' : 'start')
        else {
          // Seitenatome des Rings: Beschriftung nach außen ausgerichtet (stößt nicht an die Nachbarn innen)
          const ringMitteX = t.ring.reduce((s2, i) => s2 + P[i][0], 0) / t.ring.length
          const aussen = Math.abs(xa - ringMitteX) > L * 1.3 && gr.text.length > 2
          const dy = nachOben ? -fs * 0.05 : fs * 0.1
          if (aussen && xa > ringMitteX) c.text(gr.text, x - fs * 0.35, y + dy, fs, 'start')
          else if (aussen) c.text(gr.links ?? gr.text, x + fs * 0.35, y + dy, fs, 'end')
          else c.text(gr.text, x, y + dy, fs, 'middle')
        }
      }
    })
  }
  // Brücken-O (Zweifachzucker)
  if (bild.bruecke !== undefined) {
    const o2 = bild.bruecke
    for (const [a, b] of m.b) if (a === o2 || b === o2) c.linie(...kuerze(a === o2 ? b : a, o2), L * 0.06)
    c.text('O', P[o2][0], P[o2][1], fs, 'middle')
  }
  return c.fertig(o.maxBreiteMm, o.maxHoeheMm)
}
