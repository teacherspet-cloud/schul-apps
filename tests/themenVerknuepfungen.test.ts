import { describe, expect, it } from 'vitest'
import { bereichLoeschen, leereThemen, pruefeThemen, verknuepfen, verknuepftIn, type ThemenDaten } from '../src/shared/themen'

/* Explorer Etappe 4 (09.12.2026): Verknüpfungen – Material zusätzlich in einem Ordner, das Material bleibt, wo es ist */
const basis = (): ThemenDaten => ({
  ...leereThemen(),
  bereiche: [
    { id: 'oeko0001', fachId: 'biologie', name: 'Ökologie', reihenfolge: 0, angelegt: '' },
    { id: 'evo00001', fachId: 'biologie', name: 'Evolution', reihenfolge: 1, angelegt: '' }
  ],
  zuordnungen: { 'arbeitsblatt:a1': { bereichId: 'oeko0001', von: 'hand', am: '' } }
})

describe('Verknüpfungen', () => {
  it('anlegen, nicht doppelt, nicht in den eigenen Ordner, entfernen', () => {
    let d = verknuepfen(basis(), 'evo00001', ['arbeitsblatt:a1', 'arbeitsblatt:a1'], true)
    expect(d.verknuepfungen).toEqual({ evo00001: ['arbeitsblatt:a1'] })
    expect(d.zuordnungen['arbeitsblatt:a1'].bereichId).toBe('oeko0001')
    expect(verknuepfen(d, 'oeko0001', ['arbeitsblatt:a1'], true).verknuepfungen?.oeko0001).toBeUndefined()
    expect(verknuepftIn(d, 'arbeitsblatt:a1')).toEqual(['evo00001'])
    d = verknuepfen(d, 'evo00001', ['arbeitsblatt:a1'], false)
    expect(d.verknuepfungen).toEqual({})
    expect(() => verknuepfen(basis(), 'gibtsnicht', ['arbeitsblatt:a1'], true)).toThrow()
  })
  it('Ordner gelöscht: seine Verknüpfungen fallen weg; Einlesen prüft', () => {
    const d = verknuepfen(basis(), 'evo00001', ['arbeitsblatt:a1'], true)
    expect(bereichLoeschen(d, 'evo00001').verknuepfungen).toEqual({})
    const roh = { ...d, verknuepfungen: { evo00001: ['arbeitsblatt:a1', 7, 'kaputt'], weg00001: ['x:y'] } }
    expect(pruefeThemen(roh).verknuepfungen).toEqual({ evo00001: ['arbeitsblatt:a1'] })
  })
})
