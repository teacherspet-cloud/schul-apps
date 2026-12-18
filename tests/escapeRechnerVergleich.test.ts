import { readFileSync } from 'fs'
import { expect, it } from 'vitest'
import { rechne as alt } from './daten/escapeRechnenAlt'
import { rechne as neu } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeRechnen'

// Rechner-Erweiterung 18.12.2026: alle Rechnungen aus echten KI-Läufen und den alten Tests – gleiches Ergebnis wie vorher
it('neuer Rechner = alter Rechner überall, wo der alte ein Ergebnis hatte', () => {
  const korpus: string[] = JSON.parse(readFileSync('tests/daten/escapeRechnungen.json', 'utf8'))
  const extra = [
    '200 · 1,5^3',
    '6400 · 0,5³',
    '(3 + 4) : 7',
    '2(3+4)',
    '1.600 + 0,125',
    '0.125 · 8',
    '-2^2',
    '2^-1',
    '$500 \\cdot 1{,}2^{2}$',
    '500 · 1,2^{2}',
    'x + 1',
    '5 / 0',
    '(1 + 2',
    '12.800,5 − 0,5',
    '1,5, 2',
    '3 , 4'
  ]
  const alle = [...korpus, ...korpus.map((k) => k.replace(/(?<![a-zA-Z])[xtn](?![a-zA-Z])/g, '(3)')), ...extra]
  let mitWert = 0
  const neuDazu: string[] = []
  const abweichend: string[] = []
  for (const a of alle) {
    const w0 = alt(a)
    const w1 = neu(a)
    if (w0 === null) {
      if (w1 !== null) neuDazu.push(`${a} → ${w1}`)
      continue
    }
    mitWert++
    if (w1 === null || Math.abs(w0 - w1) > 1e-9 * Math.max(1, Math.abs(w0))) abweichend.push(`${a}: alt ${w0}, neu ${w1}`)
  }
  console.log(`${alle.length} Ausdrücke, ${mitWert} mit Ergebnis im alten Rechner, abweichend: ${abweichend.length}; neu auswertbar: ${neuDazu.length}`)
  expect(abweichend).toEqual([])
})
