/**
 * Zeichenstand der Tafelbilder auf dem Blatt (02.12.2026: Flipchart-Bild aus 0.4.360 behielt den Text unter dem
 * Kastenrand, weil nichts das fertige Bild nach dem Fix in 0.4.361 neu zeichnete).
 */
import { describe, expect, it } from 'vitest'
import { TAFEL_BILD_STAND, tafelBildVeraltet } from '../src/renderer/src/modules/arbeitsblatt/generation/tafelbildApp'
import type { BoardPlan } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const plan = (bild?: Partial<NonNullable<BoardPlan['bild']>>): BoardPlan =>
  ({
    sections: [],
    steps: [],
    ...(bild ? { bild: { dataUrl: '', tafelbildId: 'tb1', format: 'flipchart', seitenverhaeltnis: 1, ...bild } } : {})
  } as unknown as BoardPlan)

describe('Tafelbild-Zeichenstand', () => {
  it('Bild ohne Stand (vor 0.4.362) oder mit älterem Stand gilt als veraltet', () => {
    expect(tafelBildVeraltet(plan({}))).toBe(true)
    expect(tafelBildVeraltet(plan({ stand: TAFEL_BILD_STAND - 1 }))).toBe(true)
  })
  it('aktuelles Bild und Stichpunkt-Tafelbild ohne Bild nicht', () => {
    expect(tafelBildVeraltet(plan({ stand: TAFEL_BILD_STAND }))).toBe(false)
    expect(tafelBildVeraltet(plan())).toBe(false)
  })
})
