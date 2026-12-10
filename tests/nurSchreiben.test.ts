import { describe, expect, it } from 'vitest'
import { linkRunde, NUR_SCHREIBEN, schreibUebungFuer, type Vokabel, type WortStand } from '../src/shared/vokabeltrainer'

/* „Nur schreiben" (10.12.2026, Elternwunsch): jede Abfrage selbst eintippen; neue Wörter erst Lernkarte */
const st = (fach: number, versuche = 3): WortStand => ({ fach, faellig: 0, frei: [], erkannt: 0, erkennenVersuche: 0, versuche, falsch: 0, fehlerTexte: [], zuletzt: 0 })
const v: Vokabel = { id: 'w1', term: 'house', translation: 'Haus', example: 'This is my house.' }

describe('Nur schreiben', () => {
  it('nur Schreibformen – in jedem Fach, bei jedem Zufall', () => {
    for (let fach = 0; fach <= 6; fach++)
      for (let i = 0; i < 40; i++) {
        const u = schreibUebungFuer(st(fach), v, i / 40, 0)
        expect(['frei', 'luecke', 'diktat'], `${fach}/${u}`).toContain(u)
      }
  })
  it('ganz neues Wort: Lernkarte; Fremdsprache → Deutsch: Bedeutung schreiben', () => {
    expect(schreibUebungFuer(st(0, 0), v)).toBe('karte')
    expect(schreibUebungFuer(st(1), v, 0.5, 0, 'fsde')).toBe('freiDe')
    expect(NUR_SCHREIBEN).not.toContain('auswahl')
    expect(NUR_SCHREIBEN).not.toContain('buchstaben')
  })
  it('dieselben Wörter wie „Heute üben", als Schreibrunde markiert', () => {
    const liste = [v, { id: 'w2', term: 'tree', translation: 'Baum' }]
    const runde = linkRunde('runde', liste, {}, Date.now(), 10)
    const schreiben = linkRunde('schreiben', liste, {}, Date.now(), 10)
    expect(schreiben?.woerter.map((w) => w.id)).toEqual(runde?.woerter.map((w) => w.id))
    expect(schreiben?.schreiben).toBe(true)
    expect(runde?.schreiben).toBeUndefined()
  })
})
