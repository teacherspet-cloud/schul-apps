import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { bankAufgabeBereinigt, wortschatzStandServer } from '../src/server/grammatikBank'
import { selbsttest } from '../src/shared/grammatikSelbsttest'
import { formWoerter, unbekannteWoerter } from '../src/shared/lehrwerkWortschatz'
import { pruefeGrammatik, stellungsfehler, woerterVon, wortVersetzt } from '../src/shared/grammatiktrainer'

/*
 * Stellungsfehler und leere Felder (22.12.2026, Entscheidung der Lehrkraft): „Fehler finden" bei Formen der Wortstellung
 * als Richtig oder falsch mit einem verrutschten Wort – die Lernenden tippen es an und dann die Stelle, wohin es gehört.
 */
type E = { schluessel: string; aufgabe: Record<string, unknown> }
const d = JSON.parse(readFileSync('resources/grammatik-bank/greenline-stellung-2026-12-22.json', 'utf8')) as { neu: E[] }

describe('Green Line: Stellungsfehler und leere Felder „Fehler finden"', () => {
  it('jede Aufgabe ohne Mangel, Selbsttest bestanden, Wortschatz der frühesten Einführung', () => {
    const befunde: string[] = []
    d.neu.forEach((e, i) => {
      const b = bankAufgabeBereinigt(e.aufgabe, `i${String(i).padStart(12, '0')}`, e.schluessel)
      const satz = String(e.aufgabe.satz).slice(0, 60)
      if (!b) return befunde.push(`${e.schluessel} „${satz}": fällt beim Bereinigen weg`)
      if (b.pruefen) befunde.push(`${e.schluessel} „${satz}": ${b.pruefen}`)
      const st = selbsttest(b.a)
      if (st.length) befunde.push(`${e.schluessel} „${satz}": Selbsttest ${st[0]}`)
      if (b.a.uebung !== 'fehler') befunde.push(`${e.schluessel} „${satz}": Übungsart ${b.a.uebung}`)
      const ws = wortschatzStandServer(e.schluessel, 'en')
      if (ws) {
        const u = unbekannteWoerter(b.a, ws.bekannt, formWoerter(e.schluessel), ws.lexikon)
        if (u.length) befunde.push(`${e.schluessel} „${satz}": Wortschatz ${u.join(', ')}`)
      }
    })
    expect(befunde).toEqual([])
  })

  it('Stellungsfehler: das verrutschte Wort an die richtige Stelle getippt ergibt eine Lösung', () => {
    const st = d.neu.filter((e) => e.aufgabe.art === 'richtigfalsch')
    expect(st).toHaveLength(22)
    for (const e of st) {
      const b = bankAufgabeBereinigt(e.aufgabe, 'x', e.schluessel)!
      expect(stellungsfehler(b.a), String(b.a.satz)).toBe(true)
      const w = woerterVon(b.a.satz)
      const i = w.findIndex((x) => x.toLowerCase() === String(b.a.fehlerWort).toLowerCase())
      const treffer = Array.from(
        { length: w.length },
        (_, l) => pruefeGrammatik(b.a, JSON.stringify({ richtig: false, wort: b.a.fehlerWort, korrektur: wortVersetzt(b.a.satz, i, l) })).urteil
      ).filter((u) => u === 'richtig')
      expect(treffer.length, String(b.a.satz)).toBeGreaterThan(0)
      expect(treffer.length, String(b.a.satz)).toBe(b.a.loesungen.length)
    }
  })

  it('Wortfehler: die Berichtigung gilt', () => {
    for (const e of d.neu.filter((x) => x.aufgabe.art === 'fehler')) {
      const b = bankAufgabeBereinigt(e.aufgabe, 'x', e.schluessel)!
      expect(pruefeGrammatik(b.a, b.a.loesungen[0], b.a.fehlerWort).urteil, String(b.a.satz)).toBe('richtig')
    }
  })
})
