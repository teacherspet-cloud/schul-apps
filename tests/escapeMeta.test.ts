import { describe, expect, it } from 'vitest'
import { baueMetaSchloss, istJahrCode, META_REGEL, metaHerleitung, metaNoetig, metaText } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeMeta'
import { alsDu } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeBasis'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'

describe('Meta-Schlussschloss (22.12.2026)', () => {
  it('wann: ab Stufe 4 immer, in Geschichte darunter nur bei einem Jahr', () => {
    expect(metaNoetig(4, false, ['123', 'ABC', '45'])).toBe(true)
    expect(metaNoetig(3, false, ['123', '45'])).toBe(false)
    expect(metaNoetig(2, true, ['123', '1789'])).toBe(true)
    expect(metaNoetig(2, true, ['123', '45'])).toBe(false)
    // ohne früheren Zahlencode oder mit Wort am Schluss: kein Meta-Schloss
    expect(metaNoetig(5, true, ['ROM', '1789'])).toBe(false)
    expect(metaNoetig(5, true, ['12', 'ROM'])).toBe(false)
    expect(istJahrCode('1789')).toBe(true)
    expect(istJahrCode('42')).toBe(false)
    expect(istJahrCode('2500')).toBe(false)
  })
  it('höchstens drei frühere Codes, je eine echte Ziffer, die erste nie 0, dahinter das Ergebnis', () => {
    for (let seed = 1; seed < 40; seed++) {
      const kette = [
        { nr: 1, code: '0710' },
        { nr: 2, code: 'BURG' },
        { nr: 3, code: '305' },
        { nr: 4, code: '62' },
        { nr: 5, code: '908' },
        { nr: 6, code: '1789' }
      ]
      const m = baueMetaSchloss(kette, createRng(seed))!
      expect(m.teile.map((t) => t.nr)).toEqual([3, 4, 5])
      for (const t of m.teile) expect(kette.find((k) => k.nr === t.nr)!.code[t.stelle - 1]).toBe(t.ziffer)
      expect(m.code[0]).not.toBe('0')
      expect(m.code.endsWith('1789')).toBe(true)
      expect(m.code).toHaveLength(7)
      expect(m.letzte).toBe(6)
    }
  })
  it('höchstens 9 Ziffern: bei langem Schlussergebnis weniger Teile, aber mindestens einer', () => {
    const kette = [
      { nr: 1, code: '432' },
      { nr: 2, code: '34384' },
      { nr: 3, code: '3581287' },
      { nr: 4, code: '3605419' }
    ]
    const m = baueMetaSchloss(kette, createRng(5))!
    expect(m.teile.map((t) => t.nr)).toEqual([2, 3])
    expect(m.code).toHaveLength(9)
    const lang = baueMetaSchloss(
      [
        { nr: 1, code: '12' },
        { nr: 2, code: '1790179211' }
      ],
      createRng(5)
    )!
    expect(lang.teile).toHaveLength(1)
  })
  it('Texte für Lernende (ihr/du/Englisch) und Lehrkraft', () => {
    const m = {
      code: '531789',
      teile: [
        { nr: 1, stelle: 2, ziffer: '5' },
        { nr: 3, stelle: 1, ziffer: '3' }
      ],
      letzte: 4
    }
    const name = (n: number): string => `Rätsel ${n}`
    expect(metaText(m, name, false, false)).toMatch(
      /der zweiten Ziffer des Codes von Rätsel 1, der ersten Ziffer des Codes von Rätsel 3 und – dahinter – eurem Ergebnis/
    )
    expect(metaText(m, name, false, true)).toMatch(/dein/i)
    expect(metaText(m, (n) => `puzzle ${n}`, true, false)).toMatch(/the second digit of the code of puzzle 1/)
    expect(metaHerleitung(m, '1789')).toBe('Schlussschloss: Rätsel 1, 2. Ziffer = 5 · Rätsel 3, 1. Ziffer = 3 · Ergebnis Rätsel 4 = 1789 → 531789')
    expect(alsDu(META_REGEL)).toMatch(/^Notiere jeden Code/)
  })
})
