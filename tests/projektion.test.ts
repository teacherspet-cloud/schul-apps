import { beforeAll, describe, expect, it } from 'vitest'
import initRDKit from '@rdkit/rdkit'
import { dlZeile, fischerSmiles, modellSmiles } from '../src/shared/chemie/projektion'
import { FISCHER, projektionSvg, projektionenVon, raumModell } from '../src/shared/chemie/projektionen'
import { molekuelVon } from '../src/shared/chemie/molekuele'

/*
 * Fischer-, Haworth- und Sesselform (22.12.2026): Jede Form ist ein Raummodell; RDKit bestimmt aus der daraus
 * geschriebenen SMILES R/S und den InChIKey. Erwartet wird, was im Lehrbuch steht – so fällt eine falsch
 * gezeichnete OH-Gruppe als falsches D/L bzw. α/β auf.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let rd: any
beforeAll(async () => {
  rd = await initRDKit()
})
const info = (smi: string): { key: string; cip: string } => {
  const m = rd.get_mol(smi)
  expect(m, smi).toBeTruthy()
  const tags = (JSON.parse(m.get_stereo_tags()).CIP_atoms ?? []) as [number, string][]
  const aus = { key: rd.get_inchikey_for_inchi(m.get_inchi()) as string, cip: tags.map(([, c]) => c.replace(/[()]/g, '')).join('') }
  m.delete()
  return aus
}

/** R/S der Stereozentren von oben nach unten (Fischer) bzw. ab C1/C2 im Ring – Lehrbuchwerte */
const LEHRBUCH: Record<string, string> = {
  'd-glycerinaldehyd': 'R',
  'l-glycerinaldehyd': 'S',
  'glucose-kette': 'RSRR',
  'galactose-kette': 'RSSR',
  'mannose-kette': 'SSRR',
  'fructose-kette': 'SRR',
  'ribose-kette': 'RRR',
  'desoxyribose-kette': 'SR',
  alanin: 'S',
  'd-alanin': 'R',
  serin: 'S',
  cystein: 'R',
  valin: 'S',
  leucin: 'S',
  phenylalanin: 'S',
  asparaginsaeure: 'S',
  glutaminsaeure: 'S',
  lysin: 'S',
  methionin: 'S',
  tyrosin: 'S',
  asparagin: 'S',
  glutamin: 'S',
  arginin: 'S',
  'erythrose-kette': 'RR',
  'threose-kette': 'SR',
  'xylose-kette': 'RSR',
  'arabinose-kette': 'SRR',
  'l-milchsaeure': 'S',
  'd-milchsaeure': 'R',
  'l-weinsaeure': 'RR',
  'meso-weinsaeure': 'RS',
  // Ringe: C1…C5 (Aldopyranosen), C2…C5 (Fructofuranose), C1…C4 (Ribofuranose)
  'alpha-glucose': 'SRSSR',
  'beta-glucose': 'RRSSR',
  'alpha-galactose': 'SRSRR',
  'beta-galactose': 'RRSRR',
  'alpha-fructose': 'SSSR',
  'beta-fructose': 'RSSR',
  'alpha-ribose': 'SRSR',
  'beta-ribose': 'RRSR',
  'beta-desoxyribose': 'RSR'
}

/** Aminosäuren ohne Fischer-Vorlage (zweites Zentrum, Ring, Heteroaromat): R/S der Liste, sortiert (22.12.2026) */
const NUR_LISTE: Record<string, string> = { isoleucin: 'SS', threonin: 'RS', prolin: 'S', tryptophan: 'S', histidin: 'S' }

describe('Aminosäuren ohne Fischer-Vorlage', () => {
  it.each(Object.keys(NUR_LISTE))('%s: L-Form wie im Lehrbuch', (id) => {
    const liste = molekuelVon(id)
    expect(liste, id).toBeTruthy()
    expect([...info(liste!.smiles).cip].sort().join(''), id).toBe(NUR_LISTE[id])
  })
})

describe('Fischer-Projektion', () => {
  it.each(Object.keys(FISCHER))('%s: Raumangabe wie im Lehrbuch und wie in der Molekülliste', (id) => {
    const smi = fischerSmiles(FISCHER[id])
    const i = info(smi)
    if (LEHRBUCH[id] !== undefined) expect(i.cip, id).toBe(LEHRBUCH[id])
    const liste = molekuelVon(id)
    expect(liste, id).toBeTruthy()
    expect(i.key, `${id}: Liste ${liste!.smiles}, Vorlage ${smi}`).toBe(info(liste!.smiles).key)
  })

  it('D/L: die entscheidende Zeile ist das unterste Stereozentrum, L-Aminosäuren mit NH2 links', () => {
    expect(dlZeile(FISCHER['glucose-kette'])).toBe(3)
    const z = FISCHER.alanin.zeilen[dlZeile(FISCHER.alanin)]
    expect(z !== 'keto' && z.l).toBe('NH2')
    for (const id of Object.keys(FISCHER).filter((x) => x.startsWith('d-') || x.endsWith('-kette'))) {
      const f = FISCHER[id]
      const zz = f.zeilen[dlZeile(f)]
      // D: die Heteroatom-Gruppe steht rechts (OH bei Zuckern, NH2 bei D-Aminosäuren)
      expect(zz !== 'keto' && zz.r !== 'H', id).toBe(true)
    }
  })

  it('Lösung: nur dort ist die entscheidende Gruppe farbig', () => {
    expect(projektionSvg('glucose-kette', 'fischer')!.svg).not.toContain('#c62828')
    expect(projektionSvg('glucose-kette', 'fischer', { loesung: true })!.svg).toContain('#c62828')
  })
})

describe('Haworth- und Sesselform', () => {
  const ringe = [
    'alpha-glucose',
    'beta-glucose',
    'alpha-galactose',
    'beta-galactose',
    'alpha-fructose',
    'beta-fructose',
    'alpha-ribose',
    'beta-ribose',
    'beta-desoxyribose'
  ]
  it.each(ringe)('%s: Haworth nach Lehrbuchregel aus Fischer, gleiche Struktur wie in der Liste', (id) => {
    const smi = modellSmiles(raumModell(id, 'haworth')!.m)
    const i = info(smi)
    expect(i.cip, id).toBe(LEHRBUCH[id])
    expect(i.key, id).toBe(info(molekuelVon(id)!.smiles).key)
  })

  it.each(['maltose', 'lactose', 'saccharose'])('%s: Zweifachzucker mit richtiger glycosidischer Bindung', (id) => {
    const i = info(modellSmiles(raumModell(id, 'haworth')!.m))
    expect(i.key, id).toBe(info(molekuelVon(id)!.smiles).key)
  })

  it.each(['alpha-glucose', 'beta-glucose', 'alpha-galactose', 'beta-galactose'])('%s: Sessel zeigt dieselbe Struktur wie Haworth', (id) => {
    const s = info(modellSmiles(raumModell(id, 'sessel')!.m))
    expect(s.key).toBe(info(molekuelVon(id)!.smiles).key)
  })

  it('Angebot: Zucker im Ring Haworth (Pyranosen auch Sessel), Ketten Fischer, Cyclohexan Sessel', () => {
    expect(projektionenVon('beta-glucose')).toEqual(['haworth', 'sessel'])
    expect(projektionenVon('beta-fructose')).toEqual(['haworth'])
    expect(projektionenVon('glucose-kette')).toEqual(['fischer'])
    expect(projektionenVon('cyclohexan')).toEqual(['sessel'])
    expect(projektionenVon('ethanol')).toEqual([])
  })

  it('Zeichnungen ohne NaN, alle Stoffe', () => {
    for (const id of [...Object.keys(FISCHER), 'beta-glucose', 'maltose', 'lactose', 'saccharose', 'cyclohexan', 'beta-ribose'])
      for (const art of projektionenVon(id)) {
        const b = projektionSvg(id, art)!
        expect(b.svg, `${id} ${art}`).not.toContain('NaN')
        expect(b.widthMm).toBeGreaterThan(10)
      }
  })
})

describe('D/L im Namen unter der Formel (22.12.2026)', () => {
  it('Zucker D, Aminosäuren L, Ringe mit α-D-, Glycin und Zweifachzucker ohne', async () => {
    const { dlVon, nameMitDL } = await import('../src/shared/chemie/projektionen')
    expect(dlVon('glucose-kette')).toBe('D')
    expect(dlVon('alpha-glucose')).toBe('D')
    expect(dlVon('beta-desoxyribose')).toBe('D')
    expect(dlVon('serin')).toBe('L')
    expect(dlVon('d-alanin')).toBe('D')
    expect(dlVon('glycin')).toBeNull()
    expect(dlVon('maltose')).toBeNull()
    expect(dlVon('ethanol')).toBeNull()
    expect(nameMitDL('Glucose (Kettenform)', 'D')).toBe('D-Glucose (Kettenform)')
    expect(nameMitDL('α-Glucose', 'D')).toBe('α-D-Glucose')
    expect(nameMitDL('L-Serin', 'L')).toBe('L-Serin')
    expect(nameMitDL('D-Alanin', 'D')).toBe('D-Alanin')
    expect(nameMitDL('Serin', null)).toBe('Serin')
  })
  it('Baustein im Text zeigt den Namen mit D/L', async () => {
    const { strukturZeichnung } = await import('../src/renderer/src/shared/richtext/struktur')
    expect(strukturZeichnung({ name: 'Serin', art: 'fischer', mitName: true })?.name).toBe('L-Serin')
    expect(strukturZeichnung({ name: 'Traubenzucker', art: 'fischer', mitName: true })?.name).toBe('Traubenzucker')
    expect(strukturZeichnung({ name: 'Ethanol', mitName: true })?.name).toBe('Ethanol')
  })
})
