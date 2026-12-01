// Befund der Lehrkraft (01.12.2026): Bei if-clauses galten grammatisch richtige Sätze als falsch, weil der Hauptsatz
// vor dem if-Satz stand. Beispiele aus der Grammatik-Bank des Schulservers.
import { describe, expect, it } from 'vitest'
import { pruefeGrammatik, teilsaetzeVertauscht, type GrammatikAufgabe } from '../src/shared/grammatiktrainer'

const aufgabe = (o: Partial<GrammatikAufgabe>): GrammatikAufgabe => ({ id: 'a', art: 'umformen', anweisung: '', satz: '', loesungen: [], erklaerung: '', ...o }) as GrammatikAufgabe

describe('if-clauses: Hauptsatz zuerst ist auch richtig', () => {
  it('Satzanfang vorgegeben, Kind schreibt den ganzen Satz mit dem Hauptsatz zuerst (Bezug getauscht)', () => {
    const a = aufgabe({
      anweisung: 'Schreibe den Satz über Tom. Achte auf die Verbformen.',
      satz: 'If I eat ice cream in winter, I feel cold.',
      anfang: 'If Tom',
      loesungen: ['If Tom eats ice cream in winter, he feels cold.']
    })
    const e = pruefeGrammatik(a, 'Tom feels cold if he eats ice cream in winter.')
    expect(e.urteil).toBe('richtig')
    expect(e.hinweis).toMatch(/Auch richtig.*If Tom/)
    expect(pruefeGrammatik(a, 'eats ice cream in winter, he feels cold.').urteil).toBe('richtig')
    // Falsche Verbform bleibt falsch
    expect(pruefeGrammatik(a, 'Tom feel cold if he eat ice cream in winter.').urteil).toBe('falsch')
  })
  it('Nomen mit Begleiter („my brother") und Verneinung', () => {
    const a = aufgabe({ anfang: 'If my brother', loesungen: ["If my brother goes to the park, he takes the dog with him."] })
    expect(pruefeGrammatik(a, 'My brother takes the dog with him if he goes to the park.').urteil).toBe('richtig')
    const v = aufgabe({ anweisung: 'Verneine beide Satzteile.', loesungen: ["If it isn't warm, we won't swim in the lake."] })
    expect(pruefeGrammatik(v, "We won't swim in the lake if it isn't warm.").urteil).toBe('richtig')
    expect(pruefeGrammatik(v, 'We will not swim in the lake if it is not warm.').urteil).toBe('richtig')
  })
  it('umgekehrt: Lösung mit Hauptsatz zuerst, Kind beginnt mit dem if-Satz', () => {
    const a = aufgabe({ art: 'verbinden', loesungen: ['I could call her if I knew her phone number.'] })
    expect(pruefeGrammatik(a, 'If I knew her phone number, I could call her.').urteil).toBe('richtig')
    const b = aufgabe({ art: 'verbinden', loesungen: ['Grandpa will come to our school concert if he feels better next week.'] })
    expect(pruefeGrammatik(b, 'If Grandpa feels better next week, he will come to our school concert.').urteil).toBe('richtig')
  })
  it('unless, when, even if', () => {
    expect(pruefeGrammatik(aufgabe({ loesungen: ["Unless the bus comes soon, I'll walk home."] }), "I'll walk home unless the bus comes soon.").urteil).toBe('richtig')
    expect(pruefeGrammatik(aufgabe({ loesungen: ['When Lisa finishes her homework, she will watch TV.'] }), 'Lisa will watch TV when she finishes her homework.').urteil).toBe('richtig')
    expect(teilsaetzeVertauscht('even if it rains, we will go')).toContain('we will go even if it rains')
  })
  it('übt die Aufgabe die Stellung, zählt nur die verlangte Reihenfolge', () => {
    const a = aufgabe({
      anweisung: 'Stelle den if-Satz an den Anfang. Denk an das Komma.',
      satz: 'The teacher will be angry if the class is too loud.',
      anfang: 'If',
      kommaPruefen: true,
      loesungen: ['If the class is too loud, the teacher will be angry.']
    })
    expect(pruefeGrammatik(a, 'The teacher will be angry if the class is too loud.').urteil).toBe('falsch')
    const u = aufgabe({ anweisung: 'Schreibe die Regel mit unless. Beginne mit dem vorgegebenen Anfang.', anfang: "You can't speak", loesungen: ["You can't speak unless you put your hand up."] })
    expect(pruefeGrammatik(u, "Unless you put your hand up, you can't speak.").urteil).toBe('falsch')
  })
  it('Kommaregel: die vertauschte Fassung braucht das Komma nur vorn', () => {
    const a = aufgabe({ kommaPruefen: true, loesungen: ['If you eat too many sweets, you feel sick.'] })
    expect(pruefeGrammatik(a, 'You feel sick if you eat too many sweets.').urteil).toBe('richtig')
    expect(pruefeGrammatik(aufgabe({ kommaPruefen: true, loesungen: ['You feel sick if you eat too many sweets.'] }), 'If you eat too many sweets you feel sick.').urteil).not.toBe('richtig')
  })
})
