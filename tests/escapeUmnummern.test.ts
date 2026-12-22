import { describe, expect, it } from 'vitest'
import { bezuegeUmnummern } from '../src/renderer/src/modules/arbeitsblatt/generation/escapeBlatt'

describe('Bezüge nach dem Entfernen von Rätseln (22.12.2026)', () => {
  it('rückt Nummern nach, ein Bezug auf ein entferntes Rätsel fällt weg', () => {
    // Raum 1–5, Rätsel 2 und 5 entfernt: 1→1, 3→2, 4→3
    const aus = bezuegeUmnummern([
      { nr: 1, r: { form: 'anachronismus', bezugVon: '' } },
      { nr: 3, r: { form: 'urteil', bezugVon: '2', bezugWert: 'Geselle', bezugHinweis: 'Nehmt …' } },
      { nr: 4, r: { form: 'verteilt', bezugVon: '3', bezugWert: '1791', bezugHinweis: 'Aus dem Urteil …', aufgaben: [{ text: 'x', bezug: '1' }] } }
    ])
    expect(aus[1]).toMatchObject({ bezugVon: '', bezugWert: '', bezugHinweis: '' })
    expect(aus[2]).toMatchObject({ bezugVon: '2', bezugWert: '1791' })
    expect((aus[2] as { aufgaben: { bezug: string }[] }).aufgaben[0].bezug).toBe('1')
  })
})
