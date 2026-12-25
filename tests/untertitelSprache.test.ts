import { describe, expect, it } from 'vitest'
import { untertitelSuchSprachen, untertitelVorgabe, untertitelWirksam } from '../src/renderer/src/modules/arbeitsblatt/didactics/untertitelSprache'

describe('Untertitelsprache nach Fach und GER-Niveau (25.12.2026)', () => {
  it('deutschsprachige Fächer: Deutsch, Ersatz Englisch – auch Latein', () => {
    for (const fach of ['geschichte', 'deutsch', 'politik', 'latein']) expect(untertitelSuchSprachen(fach, 'B1')).toEqual({ reihe: ['de'], ersatz: ['en'] })
    expect(untertitelWirksam('geschichte', 'A1')).toBeNull()
  })
  it('Fremdsprachen: A1 deutsch, A2–B1 Zielsprache, ab B2 ohne', () => {
    expect(untertitelVorgabe('A1')).toBe('deutsch')
    expect(untertitelVorgabe('A2')).toBe('zielsprache')
    expect(untertitelVorgabe('B1')).toBe('zielsprache')
    expect(untertitelVorgabe('B2')).toBe('keine')
    expect(untertitelVorgabe('C1')).toBe('keine')
    expect(untertitelSuchSprachen('franzoesisch', 'A1')).toEqual({ reihe: ['de', 'fr'], ersatz: [] })
    expect(untertitelSuchSprachen('englisch', 'A2')).toEqual({ reihe: ['en'], ersatz: ['de'] })
    // ohne Untertitel für die Lernenden: die Zielsprache bleibt die Quelle für die KI
    expect(untertitelSuchSprachen('spanisch', 'B2')).toEqual({ reihe: ['es'], ersatz: ['de'] })
  })
  it('die Wahl der Lehrkraft geht vor', () => {
    expect(untertitelSuchSprachen('englisch', 'B2', 'deutsch')).toEqual({ reihe: ['de', 'en'], ersatz: [] })
    expect(untertitelWirksam('englisch', 'A1', 'zielsprache')).toBe('zielsprache')
  })
})
