import { beforeAll, describe, expect, it } from 'vitest'
import initRDKit from '@rdkit/rdkit'
import { MOLEKUELE } from '../src/shared/chemie/molekuele'
import { geometrieVon } from '../src/shared/chemie/molekuelGeometrie'
import { namePruefen, systematischerName } from '../src/shared/chemie/namen'
import { smilesPruefenMit, type RdKitLike } from '../src/shared/chemie/smiles'
import type { StrukturGeo } from '../src/shared/chemie/struktur'

/*
 * Namensgeber (22.12.2026): Prüfstein ist die Molekülliste – jeder Listenstoff im Bereich muss mit seinem Namen
 * (oder einem der anderen Namen) anerkannt werden. Dazu Stoffe außerhalb der Liste über RDKit.
 */
let rd: RdKitLike
beforeAll(async () => {
  rd = (await initRDKit()) as unknown as RdKitLike
})
const geo = (smiles: string): StrukturGeo => {
  const e = smilesPruefenMit(rd, smiles, '')
  expect(e.geo, smiles).toBeTruthy()
  return e.geo!.s
}

/** In der Liste nur mit Trivialnamen (systematischer Name steht nicht dabei) */
const NUR_TRIVIAL = new Set([
  'linolsaeure',
  'd-alanin',
  'serin',
  'valin',
  'leucin',
  'asparaginsaeure',
  'glutaminsaeure',
  'lysin',
  'glucose-kette',
  'galactose-kette',
  'mannose-kette',
  'fructose-kette',
  'ribose-kette',
  'desoxyribose-kette',
  // ergänzt 22.12.2026
  'isoleucin',
  'threonin',
  'erythrose-kette',
  'threose-kette',
  'xylose-kette',
  'arabinose-kette'
])

describe('Namensgeber an der Molekülliste', () => {
  it('jeder Listenstoff im Bereich wird mit einem seiner Namen anerkannt', () => {
    const falsch: string[] = []
    let imBereich = 0
    for (const m of MOLEKUELE) {
      const g = geometrieVon(m.id)!.s
      const r = systematischerName(g)
      if (!r || NUR_TRIVIAL.has(m.id)) continue
      imBereich++
      if (![m.name, ...(m.auch ?? [])].some((n) => namePruefen(n, g).ok)) falsch.push(`${m.id}: ${r.name}`)
    }
    expect(falsch).toEqual([])
    expect(imBereich).toBeGreaterThan(90)
  })

  it('Trivial-Stoffe: der systematische Name stimmt', () => {
    const name = (id: string): string => systematischerName(geometrieVon(id)!.s)!.name
    expect(name('serin')).toBe('2-Amino-3-hydroxypropansäure')
    expect(name('lysin')).toBe('2,6-Diaminohexansäure')
    expect(name('glucose-kette')).toBe('2,3,4,5,6-Pentahydroxyhexanal')
    expect(name('fructose-kette')).toBe('1,3,4,5,6-Pentahydroxyhexan-2-on')
    expect(name('linolsaeure')).toBe('Octadeca-9,12-diensäure')
    expect(name('isoleucin')).toBe('2-Amino-3-methylpentansäure')
    expect(name('xylose-kette')).toBe('2,3,4,5-Tetrahydroxypentanal')
  })

  it('außerhalb: Aromaten, Ringe mit O, Amide, Ionen', () => {
    for (const id of ['benzol', 'phenol', 'alpha-glucose', 'ethanamid', 'acetat', 'harnstoff', 'zitronensaeure'])
      expect(systematischerName(geometrieVon(id)!.s), id).toBeNull()
  })
})

describe('Schreibweisen', () => {
  const ok = (name: string, smiles: string): boolean => namePruefen(name, geo(smiles)).ok
  it('neue und alte Ortsangaben', () => {
    expect(ok('Propan-2-ol', 'CC(C)O')).toBe(true)
    expect(ok('2-Propanol', 'CC(C)O')).toBe(true)
    expect(ok('Propanol', 'CC(C)O')).toBe(false)
    expect(ok('Propan-1-ol', 'CC(C)O')).toBe(false)
    expect(ok('2-Methylbutan-2-ol', 'CCC(C)(C)O')).toBe(true)
    expect(ok('2-Methyl-2-butanol', 'CCC(C)(C)O')).toBe(true)
    expect(ok('But-3-en-2-ol', 'CC(O)C=C')).toBe(true)
    expect(ok('3-Buten-2-ol', 'CC(O)C=C')).toBe(true)
    expect(ok('1,3-Butadien', 'C=CC=C')).toBe(true)
    // ohne Orte mehrdeutig (Buta-1,2-dien gibt es auch)
    expect(ok('Butadien', 'C=CC=C')).toBe(false)
  })
  it('Ringe: „2-Methylcyclohexanol" wie „2-Methylcyclohexan-1-ol"', () => {
    expect(namePruefen('x', geo('CC1CCCCC1O')).ok === false && namePruefen('2-Methylcyclohexan-1-ol', geo('CC1CCCCC1O')).ok).toBe(true)
    expect(ok('2-Methylcyclohexanol', 'CC1CCCCC1O')).toBe(true)
    expect(ok('Methylcyclohexan', 'CC1CCCCC1')).toBe(true)
  })
  it('Ester, Ether, Amine in beiden Schreibweisen', () => {
    expect(ok('Ethansäure-1-methylethylester', 'CC(=O)OC(C)C')).toBe(true)
    expect(ok('Isopropylethanoat', 'CC(=O)OC(C)C')).toBe(true)
    expect(ok('Essigsäureethylester', 'CCOC(C)=O')).toBe(true)
    expect(ok('Ethylacetat', 'CCOC(C)=O')).toBe(true)
    expect(ok('Methylethanoat', 'CCOC(C)=O')).toBe(false)
    expect(ok('Ethylmethylether', 'CCOC')).toBe(true)
    expect(ok('Methoxyethan', 'CCOC')).toBe(true)
    expect(ok('1-Methoxypropan', 'CCCOC')).toBe(true)
    expect(ok('N-Methylethanamin', 'CCNC')).toBe(true)
    expect(ok('Ethylmethylamin', 'CCNC')).toBe(true)
    expect(ok('Propan-2-amin', 'CC(C)N')).toBe(true)
  })
  it('Stereoangaben stören nicht', () => {
    expect(ok('(S)-2-Hydroxypropansäure', 'C[C@H](O)C(=O)O')).toBe(true)
    expect(ok('trans-But-2-en', 'C/C=C/C')).toBe(true)
    expect(ok('(E)-Pent-2-en', 'CC/C=C/C')).toBe(true)
  })
  it('falscher Name: Ablehnung mit dem richtigen Namen', () => {
    const r = namePruefen('Butan-2-ol', geo('CCCCO'))
    expect(r).toEqual({ ok: false, grund: 'falsch', richtig: 'Butan-1-ol' })
    expect(namePruefen('3-Methylbutan', geo('CC(C)CC'))).toMatchObject({ ok: false, richtig: '2-Methylbutan' })
    // falsche Hauptkette
    expect(namePruefen('2-Ethylbutan', geo('CCC(CC)C'))).toMatchObject({ ok: false, richtig: '3-Methylpentan' })
    expect(namePruefen('Isopropanol', geo('CC(C)O'))).toMatchObject({ ok: false, richtig: 'Propan-2-ol' })
  })
  it('Hauptkette: längste Kette (2013) und Mehrfachbindungen zuerst (früher) gelten beide', () => {
    // 2013 wäre „3-Methylidenhexan" (Methyliden gehört nicht zum Schulbereich) – die Schule nimmt die Kette mit der Doppelbindung
    expect(namePruefen('3-Methylhexan', geo('C=C(CC)CCC'))).toMatchObject({ ok: false, richtig: '2-Ethylpent-1-en' })
    // Kette mit Dreifachbindung gegen längere gesättigte Kette über Vorsilbe: hier gibt es keine – beide Regeln gleich
    expect(ok('3-Ethylpent-1-in', 'C#CC(CC)CC')).toBe(true)
  })
})
