/**
 * RDKit im Hauptprozess der Exe bzw. im Server (22.12.2026): prüft Stoffe, die die KI außerhalb der Molekülliste
 * vorschlägt (Kanal „chemie:smiles-pruefen"). Geladen erst beim ersten Aufruf; die WASM-Datei liest das Paket
 * selbst aus node_modules. Die Oberfläche bekommt nur das Ergebnis – ihre CSP bleibt ohne WebAssembly.
 * iPad-App: mobil/stubs/rdkit.ts (keine Prüfung, nur die Liste).
 */
import { SMILES_HOECHSTENS, SMILES_LAENGE, smilesPruefenMit, type RdKitLike, type SmilesErgebnis } from '@shared/chemie/smiles'

let laden: Promise<RdKitLike | null> | null = null

function rdkit(): Promise<RdKitLike | null> {
  laden ??= import('@rdkit/rdkit')
    .then(async (m) => {
      const init = ((m as { default?: unknown }).default ?? m) as () => Promise<RdKitLike>
      return await init()
    })
    .catch((e: unknown) => {
      console.warn('RDKit ließ sich nicht laden:', e instanceof Error ? e.message : e)
      laden = null
      return null
    })
  return laden
}

/** Liste prüfen; null, wenn RDKit nicht verfügbar ist (dann gelten nur die Stoffe der Liste) */
export async function smilesListePruefen(liste: unknown): Promise<SmilesErgebnis[] | null> {
  if (!Array.isArray(liste)) throw new Error('Erwartet wird eine Liste von Stoffen.')
  const eintraege = liste.slice(0, SMILES_HOECHSTENS).map((x) => {
    const o = (x ?? {}) as { smiles?: unknown; formel?: unknown }
    return { smiles: String(o.smiles ?? '').slice(0, SMILES_LAENGE + 1), formel: String(o.formel ?? '').slice(0, 60) }
  })
  const rd = await rdkit()
  if (!rd) return null
  return eintraege.map((e) => {
    try {
      return smilesPruefenMit(rd, e.smiles, e.formel)
    } catch {
      return { fehler: `RDKit konnte „${e.smiles.slice(0, 40)}" nicht verarbeiten.` }
    }
  })
}
