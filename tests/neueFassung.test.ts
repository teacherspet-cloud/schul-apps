import { describe, expect, it } from 'vitest'
import { istNeueFassung } from '../src/renderer/src/shared/neueFassung'

describe('Neue Fassung (Leiste „Neu laden")', () => {
  it('meldet nur eine echte Änderung', () => {
    expect(istNeueFassung('0.4.452', '0.4.453')).toBe(true)
    expect(istNeueFassung('0.4.452', '0.4.452')).toBe(false)
    // Server kurz nicht erreichbar oder alte Fassung ohne Angabe: nie als neu werten
    expect(istNeueFassung('0.4.452', '')).toBe(false)
    expect(istNeueFassung('', '0.4.453')).toBe(false)
  })
})
