import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { bankAufgabeBereinigt, wortschatzStandServer } from '../src/server/grammatikBank'
import { selbsttest } from '../src/shared/grammatikSelbsttest'
import { formWoerter, unbekannteWoerter } from '../src/shared/lehrwerkWortschatz'
import { pruefeGrammatik } from '../src/shared/grammatiktrainer'

/*
 * Green Line 1, Unit 2, Station 3 (08.12.2026, Befund der Lehrkraft): „word order (adverbials of time)" – die Aufgaben
 * übten Satzstellung allgemein (always/often, because-/that-Sätze, Ort vor Zeit). Abgestimmt: nur Zeitangaben (vorn oder
 * hinten, S–V–O bleibt), beide Felder neu (word order + gemischt mit he/she/it-s), dazu die Uhrzeit per Programm.
 */
type E = { schluessel: string; aufgabe: Record<string, unknown> }
const d = JSON.parse(readFileSync('resources/grammatik-bank/greenline1-u2s3-2026-12-08.json', 'utf8')) as {
  regeln: Record<string, unknown>
  regelnErsetzen: Record<string, { titel: string; erklaerung: string; beispiele: string[] }>
  leeren: string[]
  neu: E[]
}
const S = 'en.syn.word_order/svo'
const M = 'mix:en.syn.word_order/svo+en.verb.present_simple/bejahung'
const texte = (e: E): string => JSON.stringify(e.aufgabe)

describe('Green Line 1, Unit 2, Station 3: word order mit Zeitangaben und Uhrzeit', () => {
  it('jede Aufgabe ohne Mangel, Selbsttest bestanden, eigene Lösung richtig, Wortschatz der Station', () => {
    const befunde: string[] = []
    const stand = new Map<string, ReturnType<typeof wortschatzStandServer>>()
    d.neu.forEach((e, i) => {
      const b = bankAufgabeBereinigt(e.aufgabe, `i${String(i).padStart(12, '0')}`, e.schluessel)
      const satz = String(e.aufgabe.satz || e.aufgabe.anweisung || '').slice(0, 60)
      if (!b) return befunde.push(`${e.schluessel} „${satz}": fällt beim Bereinigen weg`)
      if (b.pruefen) befunde.push(`${e.schluessel} „${satz}": ${b.pruefen}`)
      const st = selbsttest(b.a)
      if (st.length) befunde.push(`${e.schluessel} „${satz}": Selbsttest ${st[0]}`)
      if (['luecke', 'umformen', 'verbinden', 'frage', 'satzbau'].includes(b.a.art) && pruefeGrammatik(b.a, b.a.loesungen[0]).urteil !== 'richtig')
        befunde.push(`${e.schluessel} „${satz}": eigene Lösung nicht richtig`)
      const k = e.schluessel
      if (!stand.has(k)) stand.set(k, wortschatzStandServer(k, 'en'))
      const ws = stand.get(k)
      if (ws) {
        const u = unbekannteWoerter(b.a, ws.bekannt, formWoerter(k), ws.lexikon)
        if (u.length) befunde.push(`${k} „${satz}": Wortschatz ${u.join(', ')}`)
      }
    })
    expect(befunde).toEqual([])
  })

  it('je Schlüssel und Stufe 13 Aufgaben (4/4/3/1/1); die alten Aufgaben beider Felder fallen weg', () => {
    const z = new Map<string, number>()
    for (const e of d.neu) z.set(`${e.schluessel}|${e.aufgabe.niveau}|${e.aufgabe.uebung}`, (z.get(`${e.schluessel}|${e.aufgabe.niveau}|${e.aufgabe.uebung}`) ?? 0) + 1)
    for (const k of [S, M, 'en.num.time'])
      for (const n of ['g', 'm', 'a'])
        expect([4, 4, 3, 1, 1], `${k} ${n}`).toEqual(['erkennen', 'bilden', 'anwenden', 'unterscheiden', 'fehler'].map((u) => z.get(`${k}|${n}|${u}`) ?? 0))
    expect(d.neu).toHaveLength(117)
    expect(d.leeren.sort()).toEqual([S, M].sort())
    expect(Object.keys(d.regelnErsetzen).sort()).toEqual([S, M].sort())
  })

  it('Vorgaben der Lehrkraft: nur Zeitangaben – keine Häufigkeitsadverbien, keine Nebensätze', () => {
    for (const e of d.neu.filter((x) => x.schluessel !== 'en.num.time')) {
      const t = texte(e)
      expect(t, t).not.toMatch(/\b(always|usually|often|sometimes|never)\b/i)
      expect(t, t).not.toMatch(/\b(because|when|that|if)\b/i)
      expect(t, t).not.toMatch(/\b(have|has) got\b|\b(did|didn't|don't|doesn't)\b/i)
    }
    // Jede word-order-Aufgabe enthält eine Zeitangabe
    const zeit = /\b(o'clock|half past|morning|afternoon|evening|evenings|weekend|before|after|every|on (mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays))\b|\bAm Abend|Nach der Schule|halb acht/i
    for (const e of d.neu.filter((x) => x.schluessel === S)) expect(texte(e), texte(e)).toMatch(zeit)
  })
})
