/**
 * Stellungsfehler (22.12.2026, Entscheidung der Lehrkraft): „Fehler finden" bei der Wortstellung als Richtig oder falsch –
 * das verrutschte Wort antippen, dann die Stelle, wohin es gehört. Einlesen, Bank-Regeln und Prüfen.
 */
import { describe, expect, it } from 'vitest'
import { paketBereinigt, pruefeGrammatik, stellungsfehler, wortVersetzt } from '../src/shared/grammatiktrainer'
import { aufgabeMangel } from '../src/shared/grammatikAufgabenRegeln'

const roh = {
  regeln: [{ id: 'r1', titel: 'Adverbs of frequency', erklaerung: 'Vor dem Vollverb, nach be.', beispiele: ['She is always late.'] }],
  aufgaben: [
    {
      id: 'a1',
      art: 'richtigfalsch',
      regelId: 'r1',
      anweisung: 'Ist der Satz richtig? Wenn nicht: Tippe das Wort an, das an der falschen Stelle steht, und dann die richtige Stelle.',
      satz: 'Tom always is late for school.',
      korrekt: false,
      fehlerWort: 'always',
      loesungen: ['Tom is always late for school.']
    },
    {
      id: 'a2',
      art: 'richtigfalsch',
      regelId: 'r1',
      anweisung: 'Ist der Satz richtig? Wenn nicht: Tippe das falsche Wort an und schreibe es richtig.',
      satz: 'She play football every day.',
      korrekt: false,
      fehlerWort: 'play',
      loesungen: ['plays']
    }
  ]
}

describe('Stellungsfehler', () => {
  const p = paketBereinigt(roh, 'Adverbs of frequency')
  const [stellung, wort] = p.aufgaben

  it('übersteht das Einlesen und die Bank-Regeln', () => {
    expect(p.aufgaben).toHaveLength(2)
    expect(aufgabeMangel(stellung)).toBe('')
  })

  it('erkennt nur echte Stellungsfehler', () => {
    expect(stellungsfehler(stellung)).toBe(true)
    expect(stellungsfehler(wort)).toBe(false)
    expect(stellungsfehler({ ...stellung, korrekt: true })).toBe(false)
  })

  it('versetzt das Wort an die gewählte Lücke', () => {
    // Wörter: Tom(0) always(1) is(2) late … → ohne „always": Tom is late for school; Lücke 2 = nach „is"
    expect(wortVersetzt(stellung.satz, 1, 2)).toBe('Tom is always late for school')
    expect(wortVersetzt(stellung.satz, 1, 0)).toBe('always Tom is late for school')
  })

  it('prüft die Wortfolge, nicht Satzzeichen und Großschreibung', () => {
    const antwort = (korrektur: string, w = 'always'): string => JSON.stringify({ richtig: false, wort: w, korrektur })
    expect(pruefeGrammatik(stellung, antwort('Tom is always late for school')).urteil).toBe('richtig')
    expect(pruefeGrammatik(stellung, antwort('Tom is late always for school')).urteil).toBe('fast')
    // anderes Wort verschoben, Satz trotzdem richtig („Tom" ans Ende wäre falsch, aber „is" vor „always" ergibt den Satz)
    expect(pruefeGrammatik(stellung, antwort('Tom is always late for school', 'is')).urteil).toBe('richtig')
    expect(pruefeGrammatik(stellung, JSON.stringify({ richtig: true })).urteil).toBe('falsch')
    expect(pruefeGrammatik(stellung, antwort('x')).richtig).toBe('Tom is always late for school.')
    // Wortfehler wie bisher
    expect(pruefeGrammatik(wort, JSON.stringify({ richtig: false, wort: 'play', korrektur: 'plays' })).urteil).toBe('richtig')
  })
})
