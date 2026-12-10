/**
 * Ton und Video bleiben unverschlüsselt (10.12.2026): writeAtomic schreibt über „x.mp3.1a2b3c4d.tmp" – auch diese
 * Zwischendatei darf nicht verschlüsselt werden, sonst streamen /h/ und /v/ verschlüsselte Bytes. Schon verschlüsselte
 * Aufnahmen repariert klarZumStreamen.
 */
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ORDNER = mkdtempSync(join(tmpdir(), 'schulapps-ton-'))
process.env.SCHULAPPS_DATEN = ORDNER
const { setzeSchluesselFuerTests } = await import('../src/server/geheim')
setzeSchluesselFuerTests(randomBytes(32))
const shim = await import('../src/server/shims/fs')

describe('Ton/Video ohne Verschlüsselung', () => {
  const dir = join(ORDNER, 'nutzer', 'u1', 'hoertexte')
  mkdirSync(dir, { recursive: true })
  it('auch Zwischendateien von writeAtomic gelten als Ton', () => {
    expect(shim.geschuetzteDatei(join(dir, 'a.mp3'))).toBe(false)
    expect(shim.geschuetzteDatei(join(dir, 'a.mp3.1a2b3c4d.tmp'))).toBe(false)
    expect(shim.geschuetzteDatei(join(dir, 'v.mp4.deadbeef.tmp'))).toBe(false)
    expect(shim.geschuetzteDatei(join(dir, 'a.json.1a2b3c4d.tmp'))).toBe(true)
  })
  it('verschlüsselte Aufnahme wird zum Streamen klar zurückgeschrieben', () => {
    const klar = Buffer.from('ID3' + 'x'.repeat(200))
    const p = join(dir, 'alt.mp3')
    writeFileSync(p, shim.dateiZu(klar))
    expect(shim.klarZumStreamen(p)).toBe(true)
    expect(readFileSync(p).equals(klar)).toBe(true)
    expect(shim.klarZumStreamen(p)).toBe(false)
  })
})
