/**
 * Strukturformeln zeichnen (22.12.2026, abgestimmt: Valenzstrichformel UND Skelettformel, „Liste + Prüfung").
 *
 * RDKit liefert Koordinaten, Bindungen, Ringe und Ladungen (Bauskript scripts/chemie/molekuele-bauen.ts für die
 * Liste, im Programm nur für KI-Vorschläge außerhalb der Liste). Gezeichnet wird hier, ohne RDKit, im Schulstil:
 *  - Valenzstrichformel: alle Atome beschriftet, schwarz, freie Elektronenpaare als Striche am Atom; Ketten ohne
 *    Ring werden wie im Schulbuch rechtwinklig gelegt (Hauptkette waagerecht, H oben/unten), sonst RDKit-Lage.
 *  - Skelettformel: Zickzack ohne C und ohne H am C; Heteroatome mit ihren H („OH", „H2N"), Keile für Stereo.
 * Ergebnis ist ein SVG in Millimetern – derselbe Weg wie die gezeichneten Escape-Rätsel (Bildschirm, PDF, Word).
 */

/** Atom: Element, x, y (y nach unten, Bindungslänge ≈ 1), Ladung, implizite H, feste Zahl freier Elektronenpaare */
export type GeoAtom = [string, number, number, number, number, number?]
/** Bindung: Atom a, Atom b, Ordnung 1–3, Keil (0 = keiner, 1 = ausgefüllt, 6 = gestrichelt; Spitze an a) */
export type GeoBindung = [number, number, number, number]
export interface StrukturGeo {
  a: GeoAtom[]
  b: GeoBindung[]
  /** Ringe (Atomindizes) – für die innere Linie der Doppelbindung */
  r: number[][]
}

const r2 = (x: number): number => Math.round(x * 100) / 100

/** Aus RDKit-Ausgaben (V2000-Molblock + get_json) – gemeinsam für Bauskript und Programm */
export function geoAusRdkit(molblock: string, json: string): StrukturGeo {
  const zeilen = molblock.split('\n')
  const na = Number(zeilen[3].slice(0, 3))
  const nb = Number(zeilen[3].slice(3, 6))
  const j = JSON.parse(json) as {
    defaults: { atom: { impHs: number; chg: number } }
    molecules: { atoms: { impHs?: number; chg?: number }[]; extensions?: { atomRings?: number[][] }[] }[]
  }
  const mol = j.molecules[0]
  const a: GeoAtom[] = []
  for (let i = 0; i < na; i++) {
    const l = zeilen[4 + i]
    const at = mol.atoms[i] ?? {}
    a.push([
      l.slice(31, 34).trim(),
      r2(Number(l.slice(0, 10))),
      r2(-Number(l.slice(10, 20))),
      at.chg ?? j.defaults.atom.chg ?? 0,
      at.impHs ?? j.defaults.atom.impHs ?? 0
    ])
  }
  const b: GeoBindung[] = []
  for (let i = 0; i < nb; i++) {
    const l = zeilen[4 + na + i]
    const st = Number(l.slice(9, 12))
    b.push([Number(l.slice(0, 3)) - 1, Number(l.slice(3, 6)) - 1, Number(l.slice(6, 9)), st === 1 || st === 6 ? st : 0])
  }
  const r = mol.extensions?.find((e) => e.atomRings)?.atomRings ?? []
  // RDKit kann bei reinem Wasserstoff keine Lage rechnen: dann nebeneinander
  if (a.some((x) => !Number.isFinite(x[1]) || !Number.isFinite(x[2]))) a.forEach((x, i) => ((x[1] = i), (x[2] = 0)))
  return { a, b, r }
}

// ---------- Chemische Größen aus der Zeichnung ----------

const VE: Record<string, number> = { H: 1, B: 3, C: 4, Si: 4, N: 5, P: 5, O: 6, S: 6, F: 7, Cl: 7, Br: 7, I: 7, Na: 1, K: 1, Li: 1 }

export const bindungsZahl = (g: StrukturGeo, i: number): number => g.b.reduce((n, [x, y, o]) => n + (x === i || y === i ? o : 0), 0) + g.a[i][4]

/** Freie Elektronenpaare eines Atoms (fest eingetragene Zahl hat Vorrang – Fehlerbilder behalten die alten Paare) */
export function freiePaare(g: StrukturGeo, i: number): number {
  const [el, , , q, , fest] = g.a[i]
  if (fest !== undefined) return fest
  const ve = VE[el]
  if (ve === undefined) return 0
  return Math.max(0, Math.floor((ve - q - bindungsZahl(g, i)) / 2))
}

/** Summenformel (Hill: C, H, dann alphabetisch; ohne C alles alphabetisch) */
export function summenformel(g: StrukturGeo): string {
  const z: Record<string, number> = {}
  for (const [el, , , , h] of g.a) {
    z[el] = (z[el] ?? 0) + 1
    if (h) z.H = (z.H ?? 0) + h
  }
  const reihe = z.C
    ? [
        'C',
        ...(z.H ? ['H'] : []),
        ...Object.keys(z)
          .filter((e) => e !== 'C' && e !== 'H')
          .sort()
      ]
    : Object.keys(z).sort()
  return reihe.map((e) => `${e}${z[e] > 1 ? z[e] : ''}`).join('')
}

/** Nachbarn eines Atoms */
const nachbarn = (g: StrukturGeo, i: number): number[] => g.b.filter(([x, y]) => x === i || y === i).map(([x, y]) => (x === i ? y : x))

// ---------- Rechtwinklige Lage für Ketten (Valenzstrichformel wie im Schulbuch) ----------

type Richtung = [number, number]
const RECHTS: Richtung = [1, 0]
const LINKS: Richtung = [-1, 0]
const OBEN: Richtung = [0, -1]
const UNTEN: Richtung = [0, 1]
const senkrecht = (d: Richtung): Richtung[] => (d[0] !== 0 ? [OBEN, UNTEN] : [LINKS, RECHTS])

/**
 * Ketten ohne Ring (mit expliziten H) rechtwinklig legen: längste Kette waagerecht, Äste senkrecht, H in die freien
 * Richtungen. Stoßen zwei Atome zusammen, werden Äste gestreckt; geht es dann noch nicht, bleibt die RDKit-Lage (null).
 */
export function rasterLage(g: StrukturGeo): StrukturGeo | null {
  if (g.r.length) return null
  // Wasserstoff: zwei H nebeneinander
  if (g.a.length === 2 && g.a.every((x) => x[0] === 'H')) return { ...g, a: g.a.map((x, i) => [x[0], i, 0, x[3], x[4]] as GeoAtom) }
  const schwer = g.a.map((x, i) => (x[0] !== 'H' ? i : -1)).filter((i) => i >= 0)
  if (schwer.length < 2 || schwer.length > 16) return null
  // zusammenhängend?
  const gesehen = new Set([0])
  const stapel = [0]
  while (stapel.length) for (const n of nachbarn(g, stapel.pop()!)) if (!gesehen.has(n)) gesehen.add(n), stapel.push(n)
  if (gesehen.size !== g.a.length) return null
  // längste Kette der schweren Atome über alle Paare; bei gleicher Länge die mit den meisten C-Atomen
  // (Propanon: C–C–C waagerecht, =O nach oben), Heteroatom ans rechte Ende (Ethanol: H3C–CH2–OH)
  const wege = (start: number): Map<number, number> => {
    const vor = new Map<number, number>([[start, -1]])
    const q = [start]
    while (q.length) {
      const x = q.shift()!
      for (const n of nachbarn(g, x)) if (g.a[n][0] !== 'H' && !vor.has(n)) vor.set(n, x), q.push(n)
    }
    return vor
  }
  const cZahl = (w: number[]): number => w.filter((i) => g.a[i][0] === 'C').length
  const mehrfach = (w: number[]): number =>
    w.slice(1).filter((x, k) => g.b.some(([p, q, o]) => o > 1 && ((p === x && q === w[k]) || (q === x && p === w[k])))).length
  let kette: number[] = [schwer[0]]
  for (const st of schwer) {
    const vor = wege(st)
    for (const ende of vor.keys()) {
      const w: number[] = []
      for (let x = ende; x !== -1; x = vor.get(x)!) w.push(x)
      const besser = w.length - kette.length || cZahl(w) - cZahl(kette) || mehrfach(kette) - mehrfach(w) // Doppelbindungen lieber als Ast (C=O nach oben, –OH waagerecht)
      if (besser > 0) kette = w
    }
  }
  if (g.a[kette[0]][0] !== 'C' && g.a[kette[kette.length - 1]][0] === 'C') kette.reverse()
  // linear gebundene Atome (Dreifachbindung oder zwei Doppelbindungen) brauchen gegenüberliegende Nachbarn
  const linear = (i: number): boolean => {
    const os = g.b.filter(([x, y]) => x === i || y === i).map((b) => b[2])
    if (os.length !== 2) return false
    return os.includes(3) || os.filter((o) => o === 2).length >= 2
  }
  for (const strecke of [1, 2]) {
    const lage = new Map<number, [number, number]>()
    const belegt = new Map<string, number>()
    const setze = (i: number, p: [number, number]): boolean => {
      const k = `${p[0]},${p[1]}`
      if (belegt.has(k)) return false
      belegt.set(k, i)
      lage.set(i, p)
      return true
    }
    kette.forEach((i, k) => setze(i, [k, 0]))
    let ok = true
    const lege = (i: number, eltern: number[], vorzug: Richtung[]): void => {
      if (!ok) return
      const p = lage.get(i)!
      const kinder = nachbarn(g, i)
        .filter((n) => !eltern.includes(n) && !lage.has(n))
        .sort((x, y) => (g.a[x][0] === 'H' ? 1 : 0) - (g.a[y][0] === 'H' ? 1 : 0))
      const frei = vorzug.filter((d) => {
        const q: [number, number] = [p[0] + d[0], p[1] + d[1]]
        return !belegt.has(`${q[0]},${q[1]}`)
      })
      for (const kind of kinder) {
        const h = g.a[kind][0] === 'H'
        let gelegt = false
        for (const d of [...frei]) {
          const laenge = h ? 1 : strecke
          const q: [number, number] = [p[0] + d[0] * laenge, p[1] + d[1] * laenge]
          // gestreckter Ast: die Zwischenpunkte müssen frei bleiben
          const zwischen = Array.from({ length: laenge - 1 }, (_, s) => `${p[0] + d[0] * (s + 1)},${p[1] + d[1] * (s + 1)}`)
          if (zwischen.some((z) => belegt.has(z))) continue
          if (!setze(kind, q)) continue
          zwischen.forEach((z) => belegt.set(z, -1))
          frei.splice(frei.indexOf(d), 1)
          gelegt = true
          if (!h) {
            const weiter: Richtung[] = linear(kind) ? [d] : [d, ...senkrecht(d)]
            lege(kind, [i], weiter)
          }
          break
        }
        if (!gelegt) return void (ok = false)
      }
    }
    kette.forEach((i, k) => {
      const nb = [kette[k - 1], kette[k + 1]].filter((x) => x !== undefined)
      // Kettenenden: zuerst geradeaus weiter (–O–H am Ende waagerecht), dann oben/unten
      const vorzug: Richtung[] = linear(i)
        ? [k === 0 ? LINKS : RECHTS]
        : [...(k === 0 ? [LINKS] : []), ...(k === kette.length - 1 ? [RECHTS] : []), OBEN, UNTEN]
      if (linear(i) && k === 0 && kette.length === 1) vorzug.push(RECHTS)
      lege(i, nb, vorzug)
    })
    if (!ok || lage.size !== g.a.length) continue
    // lineare Atome: Nachbarn gegenüber?
    const gerade = g.a.every((_, i) => {
      if (!linear(i)) return true
      const ns = nachbarn(g, i).map((n) => lage.get(n)!)
      const p = lage.get(i)!
      if (ns.length !== 2) return true
      const [u, v] = ns.map((q) => [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])])
      return u[0] === -v[0] && u[1] === -v[1]
    })
    if (!gerade) continue
    return {
      ...g,
      a: g.a.map((x, i) => [x[0], lage.get(i)![0], lage.get(i)![1], x[3], x[4], ...(x[5] !== undefined ? [x[5]] : [])] as GeoAtom),
      b: g.b.map((b) => [b[0], b[1], b[2], 0])
    }
  }
  return null
}

// ---------- Zeichnen ----------

const VOLL = 2 * Math.PI
const norm2pi = (w: number): number => ((w % VOLL) + VOLL) % VOLL

/**
 * Richtungen der freien Elektronenpaare: liegen alle Bindungen auf den Achsen (rechtwinklige Lage), kommen die Paare
 * auf freie Achsen – bei einer Bindung und zwei Paaren quer zur Bindung (Ō=C=Ō). Sonst gleichmäßig in die Lücken
 * zwischen den Bindungen, die größte Lücke zuerst.
 */
export function paarRichtungen(bindungen: number[], p: number): number[] {
  const ACHSEN = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]
  const aufAchse = (w: number): number => ACHSEN.findIndex((a) => Math.abs(Math.atan2(Math.sin(w - a), Math.cos(w - a))) < 0.05)
  const achsen = bindungen.map(aufAchse)
  if (achsen.every((k) => k >= 0)) {
    const frei = ACHSEN.filter((_, k) => !achsen.includes(k))
    if (p <= frei.length) {
      // oben zuerst (−π/2 = 3π/2), dann unten, dann links/rechts; bei einer Bindung und zwei Paaren: quer
      const reihe = [(3 * Math.PI) / 2, Math.PI / 2, Math.PI, 0]
      let wahl = reihe.filter((w) => frei.some((f) => Math.abs(f - w) < 0.01))
      if (bindungen.length === 1 && p === 2) {
        const quer = wahl.filter((w) => Math.abs(Math.cos(w - bindungen[0])) < 0.01)
        if (quer.length === 2) wahl = quer
      }
      return wahl.slice(0, p)
    }
  }
  if (!bindungen.length) return Array.from({ length: p }, (_, k) => -Math.PI / 2 + (k * VOLL) / p)
  const w = bindungen.map(norm2pi).sort((x, y) => x - y)
  const luecken = w.map((a, k) => ({ von: a, groesse: k + 1 < w.length ? w[k + 1] - a : w[0] + VOLL - a, n: 0 }))
  for (let k = 0; k < p; k++) luecken.reduce((best, l) => (l.groesse / (l.n + 1) > best.groesse / (best.n + 1) ? l : best)).n++
  return luecken.flatMap((l) => Array.from({ length: l.n }, (_, k) => l.von + (l.groesse * (k + 1)) / (l.n + 1)))
}

/**
 * Ringe in der Valenzstrichformel (22.12.2026, abgestimmt „eigene Ringform"): schwere Atome aus der RDKit-Lage
 * (regelmäßige Vielecke), die H-Atome neu gesetzt – gleichmäßig in die Lücken zwischen den übrigen Bindungen, also
 * am Ring-CH2 gefächert nach außen, am Ring-CH genau nach außen. Kürzere H-Bindung, damit der Ring nicht zuwächst.
 */
export function ringLage(g: StrukturGeo): StrukturGeo {
  if (!g.r.length) return g
  const schwer = (i: number): boolean => g.a[i][0] !== 'H'
  const bindungen = g.b.filter(([x, y]) => schwer(x) && schwer(y))
  const laenge = bindungen.length ? bindungen.reduce((s2, [x, y]) => s2 + Math.hypot(g.a[x][1] - g.a[y][1], g.a[x][2] - g.a[y][2]), 0) / bindungen.length : 1
  const f = 1 / (laenge || 1)
  const a = g.a.map((x) => [x[0], x[1] * f, x[2] * f, x[3], x[4], ...(x[5] !== undefined ? [x[5]] : [])] as GeoAtom)
  for (let i = 0; i < a.length; i++) {
    if (!schwer(i)) continue
    const nb = nachbarn(g, i)
    const hs = nb.filter((k) => !schwer(k))
    if (!hs.length) continue
    const belegt = nb.filter(schwer).map((k) => Math.atan2(a[k][2] - a[i][2], a[k][1] - a[i][1]))
    const imRing = g.r.some((r) => r.includes(i))
    let w: number[]
    if (imRing && belegt.length >= 2) {
      // Ringatom: nach außen (Gegenrichtung der Ringbindungen), zwei H um ±35° gefächert
      const aussen = Math.atan2(-belegt.reduce((s2, x) => s2 + Math.sin(x), 0), -belegt.reduce((s2, x) => s2 + Math.cos(x), 0))
      w = hs.length === 1 ? [aussen] : [aussen - 0.61, aussen + 0.61, aussen].slice(0, hs.length)
    } else w = paarRichtungen(belegt.length ? belegt : [Math.PI], hs.length)
    hs.forEach((h, k) => {
      const lh = 0.85
      a[h] = [a[h][0], r2(a[i][1] + Math.cos(w[k]) * lh), r2(a[i][2] + Math.sin(w[k]) * lh), a[h][3], a[h][4]]
    })
  }
  return { ...g, a }
}

/** Sechsringe mit abwechselnden Bindungen (Benzol, Naphthalin …): Kreis statt Doppelbindungen möglich */
export function aromatenRinge(g: StrukturGeo): number[][] {
  const ord = (x: number, y: number): number => g.b.find(([p, q]) => (p === x && q === y) || (p === y && q === x))?.[2] ?? 0
  return g.r.filter((ring) => {
    if (ring.length !== 6 || !ring.every((i) => g.a[i][0] === 'C' || g.a[i][0] === 'N')) return false
    const os = ring.map((x, k) => ord(x, ring[(k + 1) % 6]))
    if (os.some((o) => o !== 1 && o !== 2)) return false
    // jedes Ringatom hat genau eine Doppelbindung
    return ring.every((i) => g.b.filter(([p, q, o]) => (p === i || q === i) && o === 2).length === 1)
  })
}

export type StrukturArt = 'valenz' | 'skelett'
export interface StrukturBild {
  svg: string
  widthMm: number
  heightMm: number
}
export interface StrukturOptionen {
  art: StrukturArt
  /** Länge einer Bindung in mm (Vorgabe 7 bzw. 6) */
  bindungMm?: number
  /** höchstens so breit/hoch (mm) – sonst verkleinert */
  maxBreiteMm?: number
  maxHoeheMm?: number
  farbig?: boolean
  /** freie Elektronenpaare zeichnen (Vorgabe: bei Valenzstrichformel ja) */
  paare?: boolean
  /** Atome rot hervorheben (Lösungsblatt der Fehlersuche) */
  rot?: number[]
  /** Aromaten mit Kreis im Ring statt abwechselnder Doppelbindungen (abgestimmt: wählbar, Vorgabe Kekulé) */
  kreis?: boolean
}

const FARBE: Record<string, string> = { O: '#c62828', N: '#1f4e9c', Cl: '#2e7d32', F: '#2e7d32', Br: '#8d3b1c', I: '#6a1b9a', S: '#b08900', P: '#d35400' }
const SCHWARZ = '#1b1f24'
const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const breiteZeichen = (t: string, fs: number): number => [...t].reduce((n, c) => n + (/[A-Z]/.test(c) ? 0.68 : /[0-9]/.test(c) ? 0.56 : 0.46), 0) * fs

/**
 * Lage drehen (Vielfache von 30°, damit die Zickzack-Winkel bleiben), wenn das Bild dadurch deutlich flacher wird –
 * Ketten liegen dann waagerecht auf dem Blatt.
 */
export function ausrichten(g: StrukturGeo): StrukturGeo {
  if (g.a.length < 3) return g
  const hoehe = (w: number): { h: number; b: number } => {
    const c = Math.cos(w)
    const sn = Math.sin(w)
    const ys = g.a.map((a) => a[1] * sn + a[2] * c)
    const xs = g.a.map((a) => a[1] * c - a[2] * sn)
    return { h: Math.max(...ys) - Math.min(...ys), b: Math.max(...xs) - Math.min(...xs) }
  }
  const jetzt = hoehe(0)
  let best = 0
  let bestH = jetzt.h
  for (let k = 1; k < 12; k++) {
    const w = (k * Math.PI) / 6
    const x = hoehe(w)
    if (x.h < bestH - 1e-6 && x.b >= x.h) (best = w), (bestH = x.h)
  }
  if (!best || bestH > jetzt.h * 0.75) return g
  const c = Math.cos(best)
  const sn = Math.sin(best)
  return { ...g, a: g.a.map((a) => [a[0], r2(a[1] * c - a[2] * sn), r2(a[1] * sn + a[2] * c), a[3], a[4], ...(a[5] !== undefined ? [a[5]] : [])] as GeoAtom) }
}

/** Zeichnung als SVG (mm). Valenzstrichformel: übergib die Lage mit expliziten H. */
export function strukturSvg(geo: StrukturGeo, o: StrukturOptionen): StrukturBild {
  const g = (o.art === 'valenz' && rasterLage(geo)) || ausrichten(o.art === 'valenz' ? ringLage(geo) : geo)
  const L = o.bindungMm ?? (o.art === 'valenz' ? 7 : 6)
  const fs = L * (o.art === 'valenz' ? 0.46 : 0.5)
  const paare = o.paare ?? o.art === 'valenz'
  const n = g.a.length
  const grad = g.a.map((_, i) => nachbarn(g, i).length)
  // Welche Atome bekommen eine Beschriftung?
  // Skelettformel: kleine Moleküle (höchstens zwei C) mit beschrifteten C („H2C=CH2", „H3C–Cl")
  const wenigC = g.a.filter((x) => x[0] === 'C').length <= 2
  const beschriftet = g.a.map(([el, , , q], i) => o.art === 'valenz' || el !== 'C' || q !== 0 || grad[i] === 0 || wenigC)
  const farbe = (i: number): string => (o.rot?.includes(i) ? '#d0021b' : o.farbig ? FARBE[g.a[i][0]] ?? SCHWARZ : SCHWARZ)
  // Text je Atom: Element, H-Zahl (Skelett) auf der freien Seite
  // H-Seite: rechts, wenn dort keine Bindung liegt, sonst links, sonst oben oder unten (H über dem C wie bei „CHO")
  type Seite = 'rechts' | 'links' | 'oben' | 'unten'
  type Marke = { hZahl: number; seite: Seite }
  const marken: (Marke | null)[] = g.a.map(([, x, y, , h], i) => {
    if (!beschriftet[i]) return null
    const ws = nachbarn(g, i).map((k) => Math.atan2(g.a[k][2] - y, g.a[k][1] - x))
    const frei = (w: number): number => ws.reduce((mn, v) => Math.min(mn, Math.abs(Math.atan2(Math.sin(w - v), Math.cos(w - v)))), Math.PI)
    const kandidaten: [Seite, number][] = [
      ['rechts', 0],
      ['links', Math.PI],
      ['oben', -Math.PI / 2],
      ['unten', Math.PI / 2]
    ]
    const seite = (kandidaten.find(([, w]) => frei(w) > Math.PI / 3 + 0.01) ?? kandidaten.reduce((a, b) => (frei(b[1]) > frei(a[1]) ? b : a)))[0]
    return { hZahl: h, seite }
  })
  // Lage in mm
  const xs = g.a.map((a) => a[1] * L)
  const ys = g.a.map((a) => a[2] * L)
  const teile: string[] = []
  const linie = (x1: number, y1: number, x2: number, y2: number, f = SCHWARZ, w = L * 0.075): string =>
    `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${f}" stroke-width="${r2(w)}" stroke-linecap="round"/>`
  // Ende einer Bindung an einem beschrifteten Atom zurücknehmen
  const rand = (i: number): number => (beschriftet[i] ? fs * 0.62 : 0)
  const ringMitte = (a: number, b: number): [number, number] | null => {
    const ring = g.r.filter((r) => r.includes(a) && r.includes(b)).sort((p, q) => p.length - q.length)[0]
    if (!ring) return null
    return [ring.reduce((s, k) => s + xs[k], 0) / ring.length, ring.reduce((s, k) => s + ys[k], 0) / ring.length]
  }
  // Kreis im Aromatenring: dessen Bindungen einfach zeichnen
  const kreisRinge = o.kreis ? aromatenRinge(g) : []
  const imKreis = (a: number, b: number): boolean => kreisRinge.some((r) => r.includes(a) && r.includes(b) && Math.abs(r.indexOf(a) - r.indexOf(b)) % 4 === 1)
  for (const r of kreisRinge) {
    const cx = r.reduce((s2, k) => s2 + xs[k], 0) / r.length
    const cy = r.reduce((s2, k) => s2 + ys[k], 0) / r.length
    const innen = Math.hypot((xs[r[0]] + xs[r[1]]) / 2 - cx, (ys[r[0]] + ys[r[1]]) / 2 - cy)
    teile.push(`<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(innen * 0.62)}" fill="none" stroke="${SCHWARZ}" stroke-width="${r2(L * 0.075)}"/>`)
  }
  for (const [a, b, ordRoh, keil] of g.b) {
    const ord = imKreis(a, b) ? 1 : ordRoh
    const dx = xs[b] - xs[a]
    const dy = ys[b] - ys[a]
    const len = Math.hypot(dx, dy) || 1
    const ux = dx / len
    const uy = dy / len
    const ax = xs[a] + ux * rand(a)
    const ay = ys[a] + uy * rand(a)
    const bx = xs[b] - ux * rand(b)
    const by = ys[b] - uy * rand(b)
    const nx = -uy
    const ny = ux
    const f = o.rot?.includes(a) && o.rot?.includes(b) ? '#d0021b' : SCHWARZ
    if (keil && ord === 1 && o.art === 'skelett') {
      const w = L * 0.13
      if (keil === 1)
        teile.push(`<polygon points="${r2(ax)},${r2(ay)} ${r2(bx + nx * w)},${r2(by + ny * w)} ${r2(bx - nx * w)},${r2(by - ny * w)}" fill="${f}"/>`)
      else
        for (let k = 1; k <= 6; k++) {
          const t = k / 6
          const px = ax + (bx - ax) * t
          const py = ay + (by - ay) * t
          teile.push(linie(px + nx * w * t, py + ny * w * t, px - nx * w * t, py - ny * w * t, f, L * 0.05))
        }
      continue
    }
    const d = L * 0.15
    if (ord === 1) teile.push(linie(ax, ay, bx, by, f))
    else if (ord === 3)
      teile.push(
        linie(ax, ay, bx, by, f),
        linie(ax + nx * d, ay + ny * d, bx + nx * d, by + ny * d, f),
        linie(ax - nx * d, ay - ny * d, bx - nx * d, by - ny * d, f)
      )
    else {
      const mitte = ringMitte(a, b)
      if (mitte) {
        // im Ring: zweite Linie innen, etwas kürzer
        const seite = Math.sign((mitte[0] - xs[a]) * nx + (mitte[1] - ys[a]) * ny) || 1
        const k = L * 0.14
        teile.push(
          linie(ax, ay, bx, by, f),
          linie(
            ax + nx * d * 1.3 * seite + ux * k,
            ay + ny * d * 1.3 * seite + uy * k,
            bx + nx * d * 1.3 * seite - ux * k,
            by + ny * d * 1.3 * seite - uy * k,
            f
          )
        )
      } else
        teile.push(
          linie(ax + (nx * d) / 2, ay + (ny * d) / 2, bx + (nx * d) / 2, by + (ny * d) / 2, f),
          linie(ax - (nx * d) / 2, ay - (ny * d) / 2, bx - (nx * d) / 2, by - (ny * d) / 2, f)
        )
    }
  }
  // Beschriftungen, Ladungen, freie Elektronenpaare
  const grenzen = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  const dehne = (x: number, y: number): void => {
    grenzen.x0 = Math.min(grenzen.x0, x)
    grenzen.y0 = Math.min(grenzen.y0, y)
    grenzen.x1 = Math.max(grenzen.x1, x)
    grenzen.y1 = Math.max(grenzen.y1, y)
  }
  for (let i = 0; i < n; i++) {
    dehne(xs[i], ys[i])
    const m = marken[i]
    if (!m) continue
    const [el, , , q] = g.a[i]
    const f = farbe(i)
    const bEl = breiteZeichen(el, fs)
    const yText = ys[i] + fs * 0.36
    const hText = m.hZahl ? `H${m.hZahl > 1 ? `<tspan dy="${r2(fs * 0.25)}" font-size="${r2(fs * 0.72)}">${m.hZahl}</tspan>` : ''}` : ''
    const bH = m.hZahl ? breiteZeichen('H', fs) + (m.hZahl > 1 ? breiteZeichen(String(m.hZahl), fs * 0.72) : 0) : 0
    const fam = 'font-family="Arial, Helvetica, sans-serif"'
    const hLinks = m.hZahl > 0 && m.seite === 'links'
    const hNeben = m.hZahl > 0 && (m.seite === 'links' || m.seite === 'rechts')
    if (hLinks)
      teile.push(
        `<text x="${r2(xs[i] + bEl / 2)}" y="${r2(yText)}" ${fam} font-size="${r2(fs)}" fill="${f}" text-anchor="end">${hText}${
          m.hZahl > 1 ? `<tspan dy="${r2(-fs * 0.25)}">${esc(el)}</tspan>` : esc(el)
        }</text>`
      )
    else
      teile.push(
        `<text x="${r2(xs[i] - bEl / 2)}" y="${r2(yText)}" ${fam} font-size="${r2(fs)}" fill="${f}" text-anchor="start">${esc(el)}${hNeben ? hText : ''}</text>`
      )
    if (m.hZahl && !hNeben) {
      // H über bzw. unter dem Zeichen
      const yH = m.seite === 'oben' ? ys[i] - fs * 0.78 : ys[i] + fs * 1.5
      teile.push(
        `<text x="${r2(xs[i] - breiteZeichen('H', fs) / 2)}" y="${r2(yH)}" ${fam} font-size="${r2(fs)}" fill="${f}" text-anchor="start">${hText}</text>`
      )
      dehne(xs[i] - bH / 2, m.seite === 'oben' ? yH - fs * 0.8 : yH + fs * 0.25)
      dehne(xs[i] + bH, yH)
    }
    const links = hLinks ? xs[i] - bEl / 2 - bH : xs[i] - bEl / 2
    const rechts = hLinks ? xs[i] + bEl / 2 : xs[i] + bEl / 2 + (hNeben ? bH : 0)
    dehne(links, ys[i] - fs * 0.6)
    dehne(rechts, ys[i] + fs * 0.6)
    if (q) {
      const t = `${Math.abs(q) > 1 ? Math.abs(q) : ''}${q > 0 ? '+' : '−'}`
      const qx = (hLinks ? xs[i] + bEl / 2 : rechts) + fs * 0.12
      // Ladung im Kreis wie im Schulbuch
      const rq = fs * 0.3
      teile.push(`<circle cx="${r2(qx + rq)}" cy="${r2(ys[i] - fs * 0.62)}" r="${r2(rq)}" fill="none" stroke="${f}" stroke-width="${r2(L * 0.035)}"/>`)
      teile.push(
        `<text x="${r2(qx + rq)}" y="${r2(ys[i] - fs * 0.62 + fs * 0.2)}" ${fam} font-size="${r2(fs * 0.55)}" fill="${f}" text-anchor="middle">${t}</text>`
      )
      dehne(qx + 2 * rq, ys[i] - fs * 0.9)
    }
    // freie Elektronenpaare als Striche in die größten Lücken
    const p = paare ? freiePaare(g, i) : 0
    if (p > 0 && !m.hZahl) {
      const belegt = nachbarn(g, i).map((k) => Math.atan2(ys[k] - ys[i], xs[k] - xs[i]))
      const gewaehlt = paarRichtungen(belegt, p)
      for (const w of gewaehlt) {
        const cx = Math.cos(w)
        const cy = Math.sin(w)
        // waagerecht: weiter weg (Zeichen ist breiter als hoch)
        const rr = Math.abs(cx) > 0.7 ? bEl / 2 + fs * 0.22 : fs * 0.62
        const px = xs[i] + cx * rr
        const py = ys[i] + cy * rr
        const h = fs * 0.32
        teile.push(linie(px - cy * h, py + cx * h, px + cy * h, py - cx * h, f, L * 0.06))
        dehne(px + cx * fs * 0.1, py + cy * fs * 0.1)
      }
    }
  }
  const rahmen = fs * 0.4
  const w0 = grenzen.x1 - grenzen.x0 + 2 * rahmen
  const h0 = grenzen.y1 - grenzen.y0 + 2 * rahmen
  const faktor = Math.min(1, o.maxBreiteMm ? o.maxBreiteMm / w0 : 1, o.maxHoeheMm ? o.maxHoeheMm / h0 : 1)
  const widthMm = r2(w0 * faktor)
  const heightMm = r2(h0 * faktor)
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="${r2(grenzen.x0 - rahmen)} ${r2(grenzen.y0 - rahmen)} ${r2(
      w0
    )} ${r2(h0)}">`,
    ...teile,
    '</svg>'
  ].join('')
  return { svg, widthMm, heightMm }
}

// ---------- Fehlerbilder für die Fehlersuche ----------

export interface Fehlerbild {
  geo: StrukturGeo
  /** betroffene Atome (rot im Lösungsteil) */
  atome: number[]
  text: string
}

const NAME: Record<string, string> = { C: 'C-Atom', O: 'O-Atom', N: 'N-Atom', H: 'H-Atom', Cl: 'Cl-Atom', Br: 'Br-Atom', S: 'S-Atom' }

/**
 * Einen typischen Fehler in eine Valenzstrichformel (mit expliziten H) einbauen. Die freien Elektronenpaare werden
 * vorher festgeschrieben, damit sie den Fehler nicht „heilen". `art` wählt den Fehler; null = passt hier nicht.
 */
export function fehlerEinbauen(geo: StrukturGeo, art: 'c5' | 'c3' | 'o3' | 'paar', wahl: (n: number) => number): Fehlerbild | null {
  const g: StrukturGeo = {
    a: geo.a.map((x, i) => [x[0], x[1], x[2], x[3], x[4], freiePaare(geo, i)] as GeoAtom),
    b: geo.b.map((b) => [...b] as GeoBindung),
    r: geo.r
  }
  const el = (i: number): string => g.a[i][0]
  const hAn = (i: number): number[] => nachbarn(g, i).filter((k) => el(k) === 'H')
  const zufall = <T>(l: T[]): T | null => (l.length ? l[wahl(l.length)] : null)
  if (art === 'c5') {
    // C–C-Einfachbindung zur Doppelbindung, H bleiben: beide C fünfbindig
    const b = zufall(g.b.filter(([x, y, o]) => o === 1 && el(x) === 'C' && el(y) === 'C' && hAn(x).length && hAn(y).length))
    if (!b) return null
    b[2] = 2
    return { geo: g, atome: [b[0], b[1]], text: `Die beiden ${NAME.C}e der Doppelbindung haben je fünf Bindungen (Kohlenstoff ist vierbindig).` }
  }
  if (art === 'c3') {
    // ein H an einem C fehlt: C dreibindig
    const c = zufall(g.a.map((_, i) => i).filter((i) => el(i) === 'C' && hAn(i).length >= 2))
    if (c === null) return null
    const h = hAn(c)[wahl(hAn(c).length)]
    const neu = ohneAtom(g, h)
    return { geo: neu, atome: [c > h ? c - 1 : c], text: `Am markierten ${NAME.C} fehlt ein H-Atom – es hat nur drei Bindungen.` }
  }
  if (art === 'o3') {
    // O einer OH- oder C–O–C-Gruppe bekommt eine Doppelbindung: O dreibindig (und C fünfbindig)
    const b = zufall(g.b.filter(([x, y, o]) => o === 1 && ((el(x) === 'O' && el(y) === 'C') || (el(y) === 'O' && el(x) === 'C'))))
    if (!b) return null
    b[2] = 2
    return {
      geo: g,
      atome: [b[0], b[1]],
      text: `Das ${NAME.O} hat drei Bindungen und dazu seine freien Elektronenpaare – mehr als ein Oktett; das C-Atom ist fünfbindig.`
    }
  }
  // freies Elektronenpaar fehlt an O, N oder Halogen
  const x = zufall(g.a.map((_, i) => i).filter((i) => /^(O|N|Cl|Br)$/.test(el(i)) && (g.a[i][5] ?? 0) > 0))
  if (x === null) return null
  g.a[x][5] = (g.a[x][5] ?? 1) - 1
  return { geo: g, atome: [x], text: `Am ${NAME[el(x)] ?? 'Atom'} fehlt ein freies Elektronenpaar (kein Oktett).` }
}

function ohneAtom(g: StrukturGeo, weg: number): StrukturGeo {
  const neu = (i: number): number => (i > weg ? i - 1 : i)
  return {
    a: g.a.filter((_, i) => i !== weg),
    b: g.b.filter(([x, y]) => x !== weg && y !== weg).map(([x, y, o, k]) => [neu(x), neu(y), o, k]),
    r: g.r.map((r) => r.map(neu))
  }
}

/** Gibt es ein Atom mit falscher Bindigkeit oder ohne Oktett? (Prüfung der Fehlerbilder und der richtigen Formeln) */
export function valenzFehler(g: StrukturGeo): number[] {
  const aus: number[] = []
  g.a.forEach(([el, , , q], i) => {
    const ve = VE[el]
    if (ve === undefined) return
    const bind = bindungsZahl(g, i)
    const p = freiePaare(g, i)
    const elektronen = 2 * bind + 2 * p
    const soll = el === 'H' || el === 'Li' || el === 'Na' || el === 'K' ? (q > 0 ? 0 : 2) : 8
    // Elemente der 3. Periode dürfen mehr Bindungen haben (H2SO4, H3PO4)
    if (/^(S|P)$/.test(el) ? elektronen < 8 : elektronen !== soll) aus.push(i)
    else if (ve - q !== bind + 2 * p && !/^(S|P)$/.test(el)) aus.push(i)
  })
  return aus
}

/** Die Zeichnung als Text (für den Schüler-Probelauf der KI, die keine Bilder sieht) */
export function strukturText(g: StrukturGeo, art: StrukturArt): string {
  const je: Record<string, number> = {}
  const namen = g.a.map(([el]) => `${el}${(je[el] = (je[el] ?? 0) + 1)}`)
  const zeichen = ['', '–', '=', '≡']
  const bindungen = g.b.map(([x, y, o]) => `${namen[x]}${zeichen[o] ?? '–'}${namen[y]}`).join(', ')
  const extra = g.a
    .map((a, i) => {
      const t: string[] = []
      if (art === 'skelett' && a[4]) t.push(`${a[4]} H`)
      if (a[3]) t.push(`Ladung ${a[3] > 0 ? '+' : ''}${a[3]}`)
      if (art === 'valenz') {
        const p = freiePaare(g, i)
        if (p) t.push(`${p} freie Paare`)
      }
      return t.length ? `${namen[i]}: ${t.join(', ')}` : ''
    })
    .filter(Boolean)
    .join('; ')
  return `Bindungen ${bindungen}${extra ? `; ${extra}` : ''}`
}
