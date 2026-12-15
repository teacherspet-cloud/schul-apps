import { describe, expect, it } from 'vitest'
import { FORMAT_IDS, formatInfo } from '../src/renderer/src/modules/tafelbild/formate'
import { kastenInhalt, kastenSatz, trenntWort } from '../src/renderer/src/modules/tafelbild/kasten'
import { setzeLayout } from '../src/renderer/src/modules/tafelbild/layout'
import { leeresTafelbild } from '../src/renderer/src/modules/tafelbild/model'
import { inhaltAus } from '../src/renderer/src/modules/tafelbild/prompt'
import { textBreite, umbrechen } from '../src/renderer/src/modules/tafelbild/textsatz'
import { GLIEDERUNG } from './tafelbildBeispiele'

/*
 * Befund 15.12.2026 (Tafelbild „How can I review Project Hail Mary?"): Auf Klapptafel und Flipchart standen fünf schmale
 * Kästen nebeneinander; „recommendation", „information", „techniques" liefen über den Rahmen, andere Wörter waren
 * zerhackt („cl-ose-ups", „Ev-al-ua-ti-on"); beim Whiteboard reichte ein fetter Titel bis an den Rand.
 */
describe('Umbruch', () => {
  it('trennt JEDES zu lange Wort, nicht nur das erste des Absatzes – keine Zeile ist breiter als die Fläche', () => {
    const breite = textBreite('information', 1, 'druck') * 0.7
    const zeilen = umbrechen('• flashbacks: information\n• sci-fi recommendation', breite, 1, 'druck')
    for (const z of zeilen) expect(textBreite(z, 1, 'druck'), z).toBeLessThanOrEqual(breite + 1e-9)
    // Folgezeilen eines Stichpunkts bleiben eingerückt
    expect(zeilen.filter((z) => !z.startsWith('•')).every((z) => z.startsWith('  '))).toBe(true)
  })

  it('kein Umbruch, wo das Wort passt', () => {
    expect(umbrechen('clear plot', 100, 1, 'druck')).toEqual(['clear plot'])
  })
})

describe('Gliederung mit fünf Aspekten', () => {
  const m = { ...leeresTafelbild().meta, varianten: { luecke: true, schritte: true, niveaus: false, merksatz: true } }
  const inhalt = inhaltAus(GLIEDERUNG, m)
  for (const format of FORMAT_IDS) {
    it(`${format}: kein Wort getrennt, keine Zeile breiter als ihr Kasten`, () => {
      const { tafel } = setzeLayout(inhalt, format, { regler: m.regler, varianten: m.varianten })
      const f = formatInfo(format)
      for (const e of tafel.elemente.filter((x) => x.typ === 'kasten' || x.typ === 'merksatz')) {
        expect(trenntWort(e, format, tafel.schrift), `${e.titel}`).toBe(false)
        const g = (e.schrift ?? 0) * f.hoehe
        const s = kastenSatz(kastenInhalt(e), e.w * f.breite, g, tafel.schrift)
        const innen = e.w * f.breite - 2 * s.pad
        for (const z of s.textZeilen) expect(textBreite(z, g, tafel.schrift), z).toBeLessThanOrEqual(innen + 1e-6)
        // Titel fett (6 % breiter) samt Symbol
        for (const z of s.titelZeilen)
          expect(textBreite(z, s.titelGroesse, tafel.schrift) * 1.06 + (s.icon ? s.icon + s.pad * 0.6 : 0), z).toBeLessThanOrEqual(innen + 1e-6)
      }
    })
  }

  it('Flipchart (hochkant): höchstens zwei Kästen nebeneinander', () => {
    const { tafel } = setzeLayout(inhalt, 'flipchart', { regler: m.regler, varianten: m.varianten })
    const kaesten = tafel.elemente.filter((e) => e.typ === 'kasten' && e.knoten)
    const reihen = new Map<number, number>()
    for (const e of kaesten) reihen.set(Math.round(e.y * 100), (reihen.get(Math.round(e.y * 100)) ?? 0) + 1)
    expect(Math.max(...reihen.values())).toBeLessThanOrEqual(2)
  })
})
