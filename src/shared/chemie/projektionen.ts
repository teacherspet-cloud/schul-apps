/**
 * Welche Stoffe der Molekülliste es als Fischer-, Haworth- und Sesselform gibt (22.12.2026).
 *
 * Quelle sind die Fischer-Vorlagen (D-Zucker, L-Aminosäuren). Haworth und Sessel rechnet projektion.ts nach den
 * Lehrbuchregeln daraus; tests/projektion.test.ts prüft jede Form mit RDKit gegen den Listeneintrag (gleicher
 * InChIKey) und die Fischer-Formen gegen die R/S-Angaben aus dem Lehrbuch.
 */
import {
  dlZeile,
  CYCLOHEXAN_RING,
  fischerSvg,
  gespiegelt,
  ringAusFischer,
  ringModell,
  ringSvg,
  zweiModell,
  type FischerVorlage,
  type ProjektionsBild,
  type ProjektionsOptionen,
  type RaumBild,
  type ZweiVorlage
} from './projektion'
import { geometrieVon } from './molekuelGeometrie'
import { aromatenRinge, strukturSvg } from './struktur'

const OH_R = { l: 'H', r: 'OH' } as const
const OH_L = { l: 'OH', r: 'H' } as const
const HH = { l: 'H', r: 'H' } as const

/** D-Zucker in der Kettenform (rechts/links = Seite der OH-Gruppe) */
export const ZUCKER = {
  glycerinaldehyd: { oben: 'CHO', zeilen: [OH_R], unten: 'CH2OH' },
  glucose: { oben: 'CHO', zeilen: [OH_R, OH_L, OH_R, OH_R], unten: 'CH2OH' },
  galactose: { oben: 'CHO', zeilen: [OH_R, OH_L, OH_L, OH_R], unten: 'CH2OH' },
  mannose: { oben: 'CHO', zeilen: [OH_L, OH_L, OH_R, OH_R], unten: 'CH2OH' },
  fructose: { oben: 'CH2OH', zeilen: ['keto', OH_L, OH_R, OH_R], unten: 'CH2OH' },
  ribose: { oben: 'CHO', zeilen: [OH_R, OH_R, OH_R], unten: 'CH2OH' },
  desoxyribose: { oben: 'CHO', zeilen: [HH, OH_R, OH_R], unten: 'CH2OH' },
  erythrose: { oben: 'CHO', zeilen: [OH_R, OH_R], unten: 'CH2OH' },
  threose: { oben: 'CHO', zeilen: [OH_L, OH_R], unten: 'CH2OH' },
  xylose: { oben: 'CHO', zeilen: [OH_R, OH_L, OH_R], unten: 'CH2OH' },
  arabinose: { oben: 'CHO', zeilen: [OH_L, OH_R, OH_R], unten: 'CH2OH' }
} satisfies Record<string, FischerVorlage>

const aminosaeure = (rest: FischerVorlage['unten']): FischerVorlage => ({ oben: 'COOH', zeilen: [{ l: 'NH2', r: 'H' }], unten: rest })

/** Fischer-Projektion je Listeneintrag */
export const FISCHER: Record<string, FischerVorlage> = {
  'd-glycerinaldehyd': ZUCKER.glycerinaldehyd,
  'l-glycerinaldehyd': gespiegelt(ZUCKER.glycerinaldehyd),
  'glucose-kette': ZUCKER.glucose,
  'galactose-kette': ZUCKER.galactose,
  'mannose-kette': ZUCKER.mannose,
  'fructose-kette': ZUCKER.fructose,
  'ribose-kette': ZUCKER.ribose,
  'desoxyribose-kette': ZUCKER.desoxyribose,
  'erythrose-kette': ZUCKER.erythrose,
  'threose-kette': ZUCKER.threose,
  'xylose-kette': ZUCKER.xylose,
  'arabinose-kette': ZUCKER.arabinose,
  glycin: { oben: 'COOH', zeilen: [{ l: 'NH2', r: 'H' }], unten: 'H' },
  alanin: aminosaeure('CH3'),
  'd-alanin': gespiegelt(aminosaeure('CH3')),
  serin: aminosaeure('CH2OH'),
  cystein: aminosaeure('CH2SH'),
  valin: aminosaeure('CH(CH3)2'),
  leucin: aminosaeure('CH2CH(CH3)2'),
  phenylalanin: aminosaeure('CH2C6H5'),
  asparaginsaeure: aminosaeure('CH2COOH'),
  glutaminsaeure: aminosaeure('CH2CH2COOH'),
  lysin: aminosaeure('(CH2)4NH2'),
  methionin: aminosaeure('CH2CH2SCH3'),
  tyrosin: aminosaeure('CH2C6H4OH'),
  asparagin: aminosaeure('CH2CONH2'),
  glutamin: aminosaeure('CH2CH2CONH2'),
  arginin: aminosaeure('(CH2)3NHC(NH)NH2'),
  'l-milchsaeure': { oben: 'COOH', zeilen: [OH_L], unten: 'CH3' },
  'd-milchsaeure': { oben: 'COOH', zeilen: [OH_R], unten: 'CH3' },
  // L-(+)-Weinsäure = (2R,3R): unteres OH links (L), oberes rechts
  'l-weinsaeure': { oben: 'COOH', zeilen: [OH_R, OH_L], unten: 'COOH' },
  'meso-weinsaeure': { oben: 'COOH', zeilen: [OH_R, OH_R], unten: 'COOH' }
}

/** Zweifachzucker: erster Ring links, Brücke, zweiter Ring rechts (Lehrbuchlage) */
const ZWEI: Record<string, () => ZweiVorlage> = {
  // α-1,4: unten → unten
  maltose: () => ({
    a: ringAusFischer(ZUCKER.glucose, 'alpha'),
    b: ringAusFischer(ZUCKER.glucose, 'beta'),
    vonC: 0,
    vonSeite: 'unten',
    zuC: 3,
    zuSeite: 'unten',
    drehenB: 'keine'
  }),
  // β-1,4: oben → zweiter Ring umgeklappt (Ring-O vorn), sein C4-O zeigt dann nach oben
  lactose: () => ({
    a: ringAusFischer(ZUCKER.galactose, 'beta'),
    b: ringAusFischer(ZUCKER.glucose, 'beta'),
    vonC: 0,
    vonSeite: 'oben',
    zuC: 3,
    zuSeite: 'unten',
    drehenB: 'quer'
  }),
  // α-Glc(1→2)β-Fru: Fructose in der Blickebene gedreht, beide Bindungen zeigen nach unten
  saccharose: () => ({
    a: ringAusFischer(ZUCKER.glucose, 'alpha'),
    b: ringAusFischer(ZUCKER.fructose, 'beta'),
    vonC: 0,
    vonSeite: 'unten',
    zuC: 0,
    zuSeite: 'oben',
    drehenB: 'ansicht'
  })
}

/** Ringformen je Listeneintrag */
const RING: Record<string, () => ReturnType<typeof ringAusFischer>> = {
  'alpha-glucose': () => ringAusFischer(ZUCKER.glucose, 'alpha'),
  'beta-glucose': () => ringAusFischer(ZUCKER.glucose, 'beta'),
  'alpha-galactose': () => ringAusFischer(ZUCKER.galactose, 'alpha'),
  'beta-galactose': () => ringAusFischer(ZUCKER.galactose, 'beta'),
  'alpha-fructose': () => ringAusFischer(ZUCKER.fructose, 'alpha'),
  'beta-fructose': () => ringAusFischer(ZUCKER.fructose, 'beta'),
  'alpha-ribose': () => ringAusFischer(ZUCKER.ribose, 'alpha'),
  'beta-ribose': () => ringAusFischer(ZUCKER.ribose, 'beta'),
  'beta-desoxyribose': () => ringAusFischer(ZUCKER.desoxyribose, 'beta'),
  cyclohexan: () => CYCLOHEXAN_RING
}

/**
 * D oder L eines Zuckers bzw. einer Aminosäure (22.12.2026, Wunsch der Lehrkraft: im Namen unter der Formel, auf Schüler-
 * und Lösungsblatt gleich). Maßgeblich ist die Fischer-Vorlage: Gruppe in der entscheidenden Zeile rechts = D, links = L.
 * Ringformen (α-/β-…) gehören zum Zucker ihrer Kettenform. Glycin (kein Stereozentrum) und Zweifachzucker: keine Angabe.
 */
export function dlVon(id: string): 'D' | 'L' | null {
  if (id === 'glycin' || id === 'glycin-zwitterion') return null
  const basis = FISCHER[id] ?? FISCHER[`${id.replace(/^(alpha|beta)-/, '')}-kette`]
  if (!basis) return null
  const n = dlZeile(basis)
  const z = n >= 0 ? basis.zeilen[n] : 'keto'
  if (z === 'keto') return null
  return z.r !== 'H' ? 'D' : 'L'
}

/** Name mit D-/L- davor (α-D-Glucose, L-Serin); steht schon eine Raumangabe darin, bleibt er */
export function nameMitDL(name: string, dl: 'D' | 'L' | null): string {
  // Alltagsnamen (Traubenzucker, Fruchtzucker) ohne Raumangabe – „D-Traubenzucker“ sagt niemand
  if (!dl || /zucker$/i.test(name.trim()) || /(^|[-\s(])[DL]-/.test(name) || /\([RS]\)/.test(name)) return name
  const ab = /^([αβ]-)/.exec(name)
  return ab ? `${ab[1]}${dl}-${name.slice(ab[1].length)}` : `${dl}-${name}`
}

export type ProjektionsArt = 'fischer' | 'haworth' | 'sessel'

/** Welche Darstellungen gibt es für diesen Stoff? */
export function projektionenVon(id: string): ProjektionsArt[] {
  const aus: ProjektionsArt[] = []
  if (FISCHER[id]) aus.push('fischer')
  if ((RING[id] && id !== 'cyclohexan') || ZWEI[id]) aus.push('haworth')
  if (RING[id] && (id === 'cyclohexan' || RING[id]().art === 'pyranose')) aus.push('sessel')
  return aus
}

/** Raummodell (für die Prüfung) */
export function raumModell(id: string, art: 'haworth' | 'sessel'): RaumBild | null {
  if (art === 'haworth' && ZWEI[id]) return zweiModell(ZWEI[id]())
  if (!RING[id] || !projektionenVon(id).includes(art)) return null
  return ringModell(RING[id](), art)
}

/** Zeichnung der Projektion; null, wenn es sie für den Stoff nicht gibt */
export function projektionSvg(id: string, art: ProjektionsArt, o: ProjektionsOptionen = {}): ProjektionsBild | null {
  if (art === 'fischer') return FISCHER[id] ? fischerSvg(FISCHER[id], o) : null
  const m = raumModell(id, art)
  return m ? ringSvg(m, o) : null
}

/** Zucker mit Ring: bei „Valenzstrichformel" automatisch Haworth (abgestimmt – α/β bleibt sichtbar) */
export const valenzAlsHaworth = (id: string): boolean => projektionenVon(id).includes('haworth')

// ---------- Eine Zeichenfunktion für alle Darstellungen ----------

export type DarstellungsArt = 'valenz' | 'skelett' | ProjektionsArt

export interface StoffOptionen {
  maxBreiteMm?: number
  maxHoeheMm?: number
  bindungMm?: number
  /** Aromaten mit Kreis im Ring */
  kreis?: boolean
  /** Lösungsblatt: bei Fischer die Gruppe farbig, die über D/L entscheidet */
  loesung?: boolean
  /** Atome rot (Fehlersuche) – nur Valenz/Skelett */
  rot?: number[]
}

/**
 * Zeichnung eines Listenstoffs. Fischer/Haworth/Sessel nur, wo es eine geprüfte Vorlage gibt – sonst die
 * Valenzstrichformel. „valenz" bei Zuckerringen = Haworth (abgestimmt: α/β bleibt sichtbar).
 */
export function stoffSvg(id: string, art: DarstellungsArt, o: StoffOptionen = {}): (ProjektionsBild & { art: DarstellungsArt }) | null {
  const geo = geometrieVon(id)
  const proj = projektionenVon(id)
  const p: ProjektionsOptionen = { maxBreiteMm: o.maxBreiteMm, maxHoeheMm: o.maxHoeheMm, bindungMm: o.bindungMm, loesung: o.loesung }
  if ((art === 'fischer' || art === 'haworth' || art === 'sessel') && proj.includes(art)) return { ...projektionSvg(id, art, p)!, art }
  if (art !== 'skelett' && valenzAlsHaworth(id)) return { ...projektionSvg(id, 'haworth', p)!, art: 'haworth' }
  if (!geo) return null
  const wirklich: 'valenz' | 'skelett' = art === 'skelett' || !geo.v ? 'skelett' : 'valenz'
  return {
    ...strukturSvg(wirklich === 'valenz' ? geo.v! : geo.s, {
      art: wirklich,
      maxBreiteMm: o.maxBreiteMm,
      maxHoeheMm: o.maxHoeheMm,
      bindungMm: o.bindungMm,
      kreis: o.kreis,
      rot: o.rot
    }),
    art: wirklich
  }
}

/** Hat der Stoff einen Aromatenring (Kreis wählbar)? */
export function hatAromat(id: string): boolean {
  const g = geometrieVon(id)
  return !!g && aromatenRinge(g.s).length > 0
}

/** Beschreibung in Worten (Probe-KI sieht keine Bilder) – genau das, was gezeichnet ist */
export function projektionText(id: string, art: ProjektionsArt): string {
  if (art === 'fischer' && FISCHER[id]) {
    const f = FISCHER[id]
    return `Fischer-Projektion: oben ${f.oben}; ${f.zeilen
      .map((z, i) => (z === 'keto' ? `C${i + 1}: C=O` : `C${i + 1}: links ${z.l}, rechts ${z.r}`))
      .join('; ')}; unten ${f.unten}`
  }
  const ring = RING[id]?.()
  if (ring && (art === 'haworth' || art === 'sessel')) {
    return `${art === 'haworth' ? 'Haworth-Ring' : 'Sesselform'} (${ring.art === 'furanose' ? 'Fünfring' : 'Sechsring'}, Ring-O hinten): ${ring.c
      .map(([o, u], i) => `Ring-C ${i + 1} (ab dem C neben dem Ring-O, im Uhrzeigersinn): oben ${o}, unten ${u}`)
      .join('; ')}`
  }
  if (ZWEI[id]) return 'Zweifachzucker als Haworth-Formel (zwei Ringe über ein O verbunden)'
  return ''
}
