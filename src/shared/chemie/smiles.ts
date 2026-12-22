/**
 * SMILES mit RDKit prüfen und für den eigenen Zeichner aufbereiten (22.12.2026).
 *
 * Läuft NICHT in der Oberfläche: Deren Sicherheitsregel (CSP) erlaubt kein WebAssembly, und das bleibt so.
 * Die Exe prüft im Hauptprozess, der Server im Node-Prozess (main/services/chemie/rdkit.ts, Kanal
 * „chemie:smiles-pruefen"); die iPad-App hat keine Prüfung – dort gelten nur die Stoffe der Molekülliste.
 */
import { geoAusRdkit, summenformel, valenzFehler, type StrukturGeo } from './struktur'

export interface RdMol {
  is_valid(): boolean
  get_molblock(): string
  get_json(): string
  add_hs(): string
  set_new_coords(b?: boolean): boolean
  normalize_depiction(): number
  straighten_depiction(): void
  delete(): void
}
export interface RdKitLike {
  get_mol(smiles: string): RdMol | null
}

/** Ergebnis je Stoff: Geometrie (Skelett s, Valenzstrich v bis 20 schwere Atome) oder ein Fehlertext für die KI */
export type SmilesErgebnis = { geo?: { s: StrukturGeo; v?: StrukturGeo }; fehler?: string }

export const SMILES_HOECHSTENS = 24
export const SMILES_LAENGE = 300

/** Summenformel als Vergleichsschlüssel (Reihenfolge der Elemente egal) */
export const zaehle = (f: string): string =>
  JSON.stringify(
    Object.entries(
      [...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce<Record<string, number>>((z, [, e, n]) => ((z[e] = (z[e] ?? 0) + (n ? Number(n) : 1)), z), {})
    ).sort()
  )

function lage(mol: RdMol): void {
  for (const f of [() => mol.set_new_coords(true), () => mol.normalize_depiction(), () => mol.straighten_depiction()])
    try {
      f()
    } catch {
      // Lage davor bleibt
    }
}

/** Ein Stoff: gültig? passt die Summenformel? Dann Lage für Skelett- und (wenn klein genug) Valenzstrichformel */
export function smilesPruefenMit(rd: RdKitLike, smiles: string, formel: string): SmilesErgebnis {
  if (!smiles || smiles.length > SMILES_LAENGE) return { fehler: `Die SMILES „${smiles.slice(0, 40)}" fehlen oder sind zu lang.` }
  const mol = rd.get_mol(smiles)
  if (!mol || !mol.is_valid()) {
    mol?.delete()
    return { fehler: `Die SMILES „${smiles}" sind keine gültige Struktur.` }
  }
  try {
    lage(mol)
    const sGeo = geoAusRdkit(mol.get_molblock(), mol.get_json())
    const ist = summenformel(sGeo)
    if (formel && zaehle(ist) !== zaehle(formel.replace(/\s/g, ''))) return { fehler: `Die SMILES „${smiles}" ergeben ${ist}, nicht ${formel}.` }
    let v: StrukturGeo | undefined
    if (sGeo.a.length <= 20) {
      const mitH = rd.get_mol(mol.add_hs())
      if (mitH?.is_valid()) {
        lage(mitH)
        v = geoAusRdkit(mitH.get_molblock(), mitH.get_json())
        if (valenzFehler(v).length) v = undefined
      }
      mitH?.delete()
    }
    return { geo: { s: sGeo, ...(v ? { v } : {}) } }
  } finally {
    mol.delete()
  }
}
