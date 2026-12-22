// Strukturformel-Liste (22.12.2026): jeder SMILES muss gültig sein und genau die von Hand eingetragene Summenformel
// ergeben – so fällt ein vertippter SMILES auf, bevor er als Strukturformel auf einem Arbeitsblatt landet.
import { describe, it, expect, beforeAll } from 'vitest'
import initRDKit from '@rdkit/rdkit'
import { MOLEKUELE, molekuelZuName } from '../src/shared/chemie/molekuele'
import geometrie from '../src/shared/chemie/molekuelGeometrie.json'
import { fehlerEinbauen, paarRichtungen, rasterLage, strukturSvg, summenformel, valenzFehler, type StrukturGeo } from '../src/shared/chemie/struktur'

const GEO = geometrie as unknown as Record<string, { s: StrukturGeo; v?: StrukturGeo }>

type RD = Awaited<ReturnType<typeof initRDKit>>
let RDKit: RD

const zaehle = (formel: string): Record<string, number> => {
  const z: Record<string, number> = {}
  for (const [, el, n] of formel.matchAll(/([A-Z][a-z]?)(\d*)/g)) z[el] = (z[el] ?? 0) + (n ? Number(n) : 1)
  return z
}
const formelAusSmiles = (smi: string): Record<string, number> | null => {
  const mol = RDKit.get_mol(smi)
  if (!mol || !mol.is_valid()) return null
  const mitH = RDKit.get_mol(mol.add_hs())
  const zeilen = mitH!.get_molblock().split('\n')
  const n = Number(zeilen[3].slice(0, 3))
  const z: Record<string, number> = {}
  for (const l of zeilen.slice(4, 4 + n)) {
    const el = l.slice(31, 34).trim()
    z[el] = (z[el] ?? 0) + 1
  }
  mol.delete()
  mitH!.delete()
  return z
}

describe('Schulmoleküle', () => {
  beforeAll(async () => {
    RDKit = await initRDKit()
  }, 60000)

  it('jeder SMILES ist gültig und passt zur Summenformel', () => {
    const fehler: string[] = []
    for (const m of MOLEKUELE) {
      const ist = formelAusSmiles(m.smiles)
      if (!ist) fehler.push(`${m.id}: SMILES ungültig`)
      else if (JSON.stringify(Object.entries(ist).sort()) !== JSON.stringify(Object.entries(zaehle(m.formel)).sort()))
        fehler.push(`${m.id}: ${JSON.stringify(ist)} statt ${m.formel}`)
    }
    expect(fehler).toEqual([])
  })

  it('Kennungen und Namen sind eindeutig', () => {
    const ids = MOLEKUELE.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    const namen = MOLEKUELE.flatMap((m) => [m.name, ...(m.auch ?? [])].map((n) => n.toLowerCase()))
    expect(namen.filter((n, i) => namen.indexOf(n) !== i)).toEqual([])
  })

  it('Namenssuche findet IUPAC- und Trivialnamen', () => {
    expect(molekuelZuName('Essigsäure')?.id).toBe('ethansaeure')
    expect(molekuelZuName('propan-2-ol')?.id).toBe('propan-2-ol')
    expect(molekuelZuName('ACETON')?.id).toBe('propanon')
    expect(molekuelZuName('Glucose (Kettenform)')?.formel).toBe('C6H12O6')
    expect(molekuelZuName('Unobtainium')).toBeUndefined()
  })

  it('Koordinaten: zu jedem Molekül da, Summenformel stimmt, Valenzstrichformeln ohne Oktettfehler', () => {
    for (const m of MOLEKUELE) {
      const g = GEO[m.id]
      expect(g, m.id).toBeTruthy()
      expect(zaehle(summenformel(g.s)), m.id).toEqual(zaehle(m.formel))
      if (g.v) {
        expect(zaehle(summenformel(g.v)), m.id).toEqual(zaehle(m.formel))
        expect(valenzFehler(g.v), m.id).toEqual([])
      }
    }
    expect(Object.values(GEO).filter((g) => g.v).length).toBeGreaterThan(150)
  })

  it('Ketten liegen rechtwinklig, Ethanol endet waagerecht mit –O–H', () => {
    const r = rasterLage(GEO.ethanol.v!)!
    expect(r).toBeTruthy()
    for (const [a, b] of r.b) expect(r.a[a][1] === r.a[b][1] || r.a[a][2] === r.a[b][2]).toBe(true)
    const o = r.a.findIndex((x) => x[0] === 'O')
    const h = r.b.map(([a, b]) => (a === o ? b : b === o ? a : -1)).find((k) => k >= 0 && r.a[k][0] === 'H')!
    expect(r.a[h][2]).toBe(r.a[o][2])
    expect(rasterLage(GEO.cyclohexan.v!)).toBeNull()
  })

  it('freie Elektronenpaare: auf freie Achsen, bei C=O quer zur Bindung', () => {
    const w = paarRichtungen([0], 2).map((x) => Math.abs(Math.round(Math.cos(x) * 10) / 10))
    expect(w).toEqual([0, 0])
    expect(paarRichtungen([Math.PI, -Math.PI / 2], 2)).toHaveLength(2)
  })

  it('Fehlerbilder sind wirklich falsch, die Vorlagen bleiben richtig', () => {
    const ethanol = GEO.ethanol.v!
    for (const art of ['c5', 'c3', 'o3', 'paar'] as const) {
      const f = fehlerEinbauen(ethanol, art, () => 0)
      expect(f, art).toBeTruthy()
      expect(valenzFehler(f!.geo).length, art).toBeGreaterThan(0)
      for (const i of f!.atome) expect(valenzFehler(f!.geo)).toContain(i)
    }
    expect(valenzFehler(ethanol)).toEqual([])
    expect(fehlerEinbauen(GEO.wasser.v!, 'c5', () => 0)).toBeNull()
  })

  it('SVG ohne NaN, Größe in mm, verkleinert auf Höchstmaß', () => {
    for (const id of ['ethanol', 'ass', 'tristearin', 'glycin-zwitterion', 'wasserstoff']) {
      for (const art of ['valenz', 'skelett'] as const) {
        const g = art === 'valenz' ? GEO[id].v : GEO[id].s
        if (!g) continue
        const b = strukturSvg(g, { art, maxBreiteMm: 50 })
        expect(b.svg).not.toMatch(/NaN|Infinity/)
        expect(b.widthMm).toBeLessThanOrEqual(50)
        expect(b.heightMm).toBeGreaterThan(0)
      }
    }
  })
})
