/**
 * Koordinaten der Schulmoleküle mit RDKit erzeugen (22.12.2026) → src/shared/chemie/molekuelGeometrie.json.
 * Je Molekül s = Skelettformel (schwere Atome, implizite H) und v = Valenzstrichformel (alle H explizit, nur bis
 * 20 schwere Atome). Prüft jede Summenformel gegen die Liste.
 *   node scripts/chemie/molekuele-bauen.mjs   (bündelt diese Datei mit esbuild und führt sie aus)
 */
import initRDKit from '@rdkit/rdkit'
import { writeFileSync } from 'fs'
import { MOLEKUELE } from '../../src/shared/chemie/molekuele'
import { geoAusRdkit, summenformel, type StrukturGeo } from '../../src/shared/chemie/struktur'

const zaehle = (f: string): string =>
  JSON.stringify(
    Object.entries(
      [...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce<Record<string, number>>((z, [, e, n]) => ((z[e] = (z[e] ?? 0) + (n ? Number(n) : 1)), z), {})
    ).sort()
  )

const RDKit = await initRDKit()
type Mol = NonNullable<ReturnType<typeof RDKit.get_mol>>
/** CoordGen-Lage, begradigt; wirft RDKit bei einem Schritt, bleibt die Lage davor (Befund: einzelne Stoffe) */
function lageSetzen(mol: Mol, name: string): void {
  for (const [schritt, f] of [
    ['CoordGen', () => mol.set_new_coords(true)],
    ['normalize', () => mol.normalize_depiction()],
    ['straighten', () => mol.straighten_depiction()]
  ] as const)
    try {
      f()
    } catch {
      console.log(`  ${name}: ${schritt} nicht möglich – Lage davor bleibt`)
    }
}
const aus: Record<string, { s: StrukturGeo; v?: StrukturGeo }> = {}
const fehler: string[] = []
for (const m of MOLEKUELE) {
  const mol = RDKit.get_mol(m.smiles)
  if (!mol || !mol.is_valid()) {
    fehler.push(`${m.id}: ungültig`)
    continue
  }
  lageSetzen(mol, m.id)
  const s = geoAusRdkit(mol.get_molblock(), mol.get_json())
  if (zaehle(summenformel(s)) !== zaehle(m.formel)) fehler.push(`${m.id}: ${summenformel(s)} statt ${m.formel}`)
  const eintrag: { s: StrukturGeo; v?: StrukturGeo } = { s }
  if (s.a.length <= 20) {
    const mitH = RDKit.get_mol(mol.add_hs())
    if (mitH?.is_valid()) {
      lageSetzen(mitH, `${m.id} (mit H)`)
      eintrag.v = geoAusRdkit(mitH.get_molblock(), mitH.get_json())
      mitH.delete()
    } else if (s.a.every((x) => !x[4])) eintrag.v = s // H schon explizit (Wasserstoff)
    else fehler.push(`${m.id}: Valenzstrichformel nicht erzeugbar`)
  }
  aus[m.id] = eintrag
  mol.delete()
}
if (fehler.length) {
  console.error(fehler.join('\n'))
  process.exit(1)
}
writeFileSync('src/shared/chemie/molekuelGeometrie.json', JSON.stringify(aus))
console.log(`${Object.keys(aus).length} Moleküle, ${Object.values(aus).filter((x) => x.v).length} mit Valenzstrichformel`)
