// Fragen-Werkstatt (12.12.2026): Transkript in Absätze mit Zeitmarken und Teilen.
import { describe, expect, it } from 'vitest'
import { transkriptAbsaetze, KATALOG_VORLAGEN } from '../src/shared/lernvideoFragen'

describe('transkriptAbsaetze', () => {
  it('liest verschiedene Zeitangaben und hängt Folgezeilen an', () => {
    const a = transkriptAbsaetze('[0:00] Hallo\n1:05 Regelmäßige Verben\nbekommen -ed.\n(1:02:03) – Ende')
    expect(a).toEqual([
      { teil: 0, t: 0, text: 'Hallo' },
      { teil: 0, t: 65, text: 'Regelmäßige Verben bekommen -ed.' },
      { teil: 0, t: 3723, text: 'Ende' }
    ])
  })
  it('kennt Teile mehrerer Videodateien', () => {
    const a = transkriptAbsaetze('=== Teil 1: Einstieg ===\n0:01 A\n=== Teil 2: Regel (Zeitangaben ab Beginn dieses Teils) ===\n0:03 B')
    expect(a.map((x) => [x.teil, x.t, x.text])).toEqual([
      [0, 1, 'A'],
      [1, 3, 'B']
    ])
  })
  it('Text ohne Zeitangaben bleibt ein Absatz', () => {
    expect(transkriptAbsaetze('Nur Text\nnoch mehr')).toEqual([{ teil: 0, text: 'Nur Text noch mehr' }])
  })
  it('Vorlagen: „Nur danach“ ohne Fragen während', () => {
    expect(KATALOG_VORLAGEN.nach.wunsch.phase).toBe('nach')
  })
})
