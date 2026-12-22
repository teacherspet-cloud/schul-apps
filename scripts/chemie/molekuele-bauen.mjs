// Startet molekuele-bauen.ts (mit esbuild gebündelt, RDKit bleibt außen vor)
import { build } from 'esbuild'
import { execFileSync } from 'child_process'
import { join } from 'path'

// im Projekt bündeln, damit node das Paket @rdkit/rdkit findet
const ziel = join(process.cwd(), 'node_modules', '.cache', 'molekuele-bauen.mjs')
await build({
  entryPoints: ['scripts/chemie/molekuele-bauen.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: ziel,
  external: ['@rdkit/rdkit'],
  logLevel: 'error'
})
execFileSync(process.execPath, [ziel], { stdio: 'inherit' })
