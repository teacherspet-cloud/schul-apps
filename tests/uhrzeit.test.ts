import { describe, expect, it } from 'vitest'
import { bankAufgabeBereinigt, wortschatzStandServer } from '../src/server/grammatikBank'
import { selbsttest } from '../src/shared/grammatikSelbsttest'
import { formWoerter, unbekannteWoerter } from '../src/shared/lehrwerkWortschatz'
import { pruefeGrammatik } from '../src/shared/grammatiktrainer'
import {
  UHRZEIT_SCHLUESSEL,
  mitPastTo,
  mitZahlen,
  sprechweisen,
  uhrSvg,
  uhrzeitAufgaben,
  uhrzeitBank,
  zahlBindestricheEgal,
  zeitLesen,
  zufallAus
} from '../src/shared/uhrzeit'

/*
 * Uhrzeit per Programm (08.12.2026, Auftrag der Lehrkraft: Green Line 1, Unit 2, Station 3 „What's the time, please?").
 * Beispiele aus dem Buch: 3:00 three o'clock, 3:30 half past three, 3:15 quarter past three, 3:45 quarter to four,
 * 2:55 five to three, 4:07 seven past four, 6:43 six forty-three, 1:09 one – „oh" – nine.
 */
describe('Uhrzeit: Sprechweisen wie im Buch', () => {
  const z = (s: string) => zeitLesen(s)!
  it('past/to und Zahlenform', () => {
    expect(mitPastTo(z('3:00'))).toBe("three o'clock")
    expect(mitPastTo(z('3:30'))).toBe('half past three')
    expect(mitPastTo(z('3:15'))).toBe('quarter past three')
    expect(mitPastTo(z('3:45'))).toBe('quarter to four')
    expect(mitPastTo(z('2:55'))).toBe('five to three')
    expect(mitPastTo(z('4:07'))).toBe('seven past four')
    expect(mitPastTo(z('12:50'))).toBe('ten to one')
    expect(mitPastTo(z('11:35'))).toBe('twenty-five to twelve')
    expect(mitZahlen(z('6:43'))).toBe('six forty-three')
    expect(mitZahlen(z('1:09'))).toBe('one oh nine')
    expect(mitZahlen(z('15:20'))).toBe('three twenty')
    expect(sprechweisen(z('4:07'))).toEqual(['seven past four', 'seven minutes past four', 'four oh seven'])
  })
  it('Bindestriche in Zahlwörtern zählen nicht', () => {
    expect(zahlBindestricheEgal('six forty-three')).toBe('six forty three')
    expect(zahlBindestricheEgal('one-oh-nine')).toBe('one oh nine')
    expect(zahlBindestricheEgal('a well-known clock')).toBe('a well-known clock')
  })
  it('Zifferblatt: Zeiger an der richtigen Stelle', () => {
    const svg = uhrSvg('3:00')
    // Minutenzeiger nach oben (12), Stundenzeiger nach rechts (3)
    expect(svg).toContain('x2="100.00" y2="26.00"')
    expect(svg).toContain('x2="144.00" y2="100.00"')
    expect(svg).toContain('aria-label="Uhr: 3:00"')
  })
})

describe('Uhrzeit: Aufgaben per Programm', () => {
  const bank = uhrzeitBank()
  it('je Stufe 13 Aufgaben (4/4/3/1/1), 39 insgesamt', () => {
    expect(bank).toHaveLength(39)
    for (const n of ['g', 'm', 'a']) expect(bank.filter((a) => a.niveau === n)).toHaveLength(13)
  })
  it('jede Aufgabe ohne Mangel, Selbsttest bestanden, eigene Lösung richtig, Wortschatz der Station', () => {
    const ws = wortschatzStandServer(UHRZEIT_SCHLUESSEL, 'en')
    expect(ws?.stelle).toMatchObject({ buch: 'Green Line 1', unit: 'Unit 2' })
    const befunde: string[] = []
    // Auch viele weitere Durchgänge (die Lehrkraft erzeugt in der App neue) – alle müssen die Regeln bestehen
    const alle = [...bank, ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((s) => uhrzeitBank(s))]
    alle.forEach((roh, i) => {
      const b = bankAufgabeBereinigt(roh, `i${String(i).padStart(12, '0')}`, UHRZEIT_SCHLUESSEL)
      const satz = `${roh.art} ${String(roh.uhr ?? '')} ${String(roh.satz ?? '').slice(0, 50)}`
      if (!b) return befunde.push(`${satz}: fällt beim Bereinigen weg`)
      if (b.pruefen) befunde.push(`${satz}: ${b.pruefen}`)
      const st = selbsttest(b.a)
      if (st.length) befunde.push(`${satz}: Selbsttest ${st[0]}`)
      if (roh.uhr && b.a.uhr !== roh.uhr) befunde.push(`${satz}: Uhr fehlt nach dem Bereinigen`)
      if (['luecke', 'umformen'].includes(b.a.art) && pruefeGrammatik(b.a, b.a.loesungen[0]).urteil !== 'richtig') befunde.push(`${satz}: eigene Lösung nicht richtig`)
      if (ws) {
        const u = unbekannteWoerter(b.a, ws.bekannt, formWoerter(UHRZEIT_SCHLUESSEL), ws.lexikon)
        if (u.length) befunde.push(`${satz}: Wortschatz ${u.join(', ')}`)
      }
    })
    expect([...new Set(befunde)]).toEqual([])
  })
  it('Antworten: Bindestriche, Kurzform und beide Sprechweisen', () => {
    const [a] = uhrzeitAufgaben('anwenden', 'a', 2, zufallAus(5)).slice(1)
    const b = bankAufgabeBereinigt(a, 'x1', UHRZEIT_SCHLUESSEL)!.a
    const z = zeitLesen(/(\d{1,2}:\d{2})/.exec(b.satz)![1])!
    expect(pruefeGrammatik(b, `${b.anfang} ${mitZahlen(z).replace(/ /g, '-').replace(/^(\w+)-/, '$1 ')}`).urteil).toBe('richtig')
    expect(pruefeGrammatik(b, `${b.anfang} ${mitPastTo(z)}`).urteil).toBe('richtig')
    const u = bankAufgabeBereinigt(uhrzeitAufgaben('bilden', 'g', 3, zufallAus(9))[2], 'x2', UHRZEIT_SCHLUESSEL)!.a
    expect(pruefeGrammatik(u, u.loesungen[0].replace("It's", 'It is')).urteil).toBe('richtig')
  })
  it('Fehler finden: genau ein falsches Wort, die Berichtigung ergibt die Uhrzeit', () => {
    for (const s of [1, 2, 3, 4, 5]) {
      for (const n of ['g', 'm', 'a'] as const) {
        const [f] = uhrzeitAufgaben('fehler', n, 1, zufallAus(s))
        const z = zeitLesen(String(f.uhr))!
        const berichtigt = String(f.satz).replace(new RegExp(`\\b${f.fehlerWort}\\b`), f.loesungen[0])
        expect(berichtigt).toBe(`It's ${mitPastTo(z)}.`)
      }
    }
  })
})

describe('Nachtrag Uhrzeit in Kursen mit Green Line 1 Unit 2 (09.12.2026)', () => {
  it('erkennt GL1 Unit 2 an der Unit-Angabe oder am Genitiv, nicht andere Bände oder Units', async () => {
    const { istGl1Unit2 } = await import('../src/server/grammatik')
    expect(istGl1Unit2({ lehrwerk: { buch: 'Green Line 1', unit: 'Unit 2' } })).toBe(true)
    expect(istGl1Unit2({ lehrwerk: { buch: 'Green Line 1 (2024)', unit: '2' } })).toBe(true)
    expect(istGl1Unit2({ lehrwerk: { buch: 'Green Line 1' }, bank: ['en.noun.genitive/s-genitiv'] })).toBe(true)
    expect(istGl1Unit2({ lehrwerk: { buch: 'Green Line 1', unit: 'Unit 3' }, bank: ['en.verb.present_simple/fragen'] })).toBe(false)
    expect(istGl1Unit2({ lehrwerk: { buch: 'Green Line 1', unit: 'Unit 12' } })).toBe(false)
    expect(istGl1Unit2({ lehrwerk: { buch: 'Green Line 2', unit: 'Unit 2' } })).toBe(false)
  })
})
