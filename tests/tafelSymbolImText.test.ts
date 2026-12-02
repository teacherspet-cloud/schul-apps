/**
 * Symbolnamen im Tafeltext (02.12.2026, Befund Tafelbild „Dreiecke sicher konstruieren": Stichpunkt
 * „blitz 2+3<6: unmöglich" – auf der Tafel stand das Wort statt des Blitzes).
 */
import { describe, expect, it } from 'vitest'
import { symbolAusText } from '../src/renderer/src/modules/tafelbild/symbole'
import { leeresTafelbild, normalisiere, type Tafelbild } from '../src/renderer/src/modules/tafelbild/model'
import { inhaltsRegeln } from '../src/renderer/src/modules/tafelbild/regeln'

describe('Symbolname im Text', () => {
  it('löst den Namen vorn oder hinten heraus, auch in Klammern, und behält Aufzählungszeichen', () => {
    expect(symbolAusText('blitz 2+3<6: unmöglich')).toEqual({ text: '2+3<6: unmöglich', symbol: 'blitz' })
    expect(symbolAusText('• Dreiecksungleichung\n• 4+5>6: möglich\n• blitz 2+3<6: unmöglich')).toEqual({
      text: '• Dreiecksungleichung\n• 4+5>6: möglich\n• 2+3<6: unmöglich',
      symbol: 'blitz'
    })
    expect(symbolAusText('[idee] Kreise schneiden sich')).toEqual({ text: 'Kreise schneiden sich', symbol: 'idee' })
    expect(symbolAusText('Seiten passen nicht achtung')).toEqual({ text: 'Seiten passen nicht', symbol: 'achtung' })
  })

  it('lässt gewöhnliche Wörter stehen', () => {
    for (const s of ['Blitz und Donner', 'plus 3 ergibt 7', 'minus 2', 'Ziel: Dreieck zeichnen', 'blitz', 'Krise der Republik'])
      expect(symbolAusText(s)).toEqual({ text: s })
  })

  it('gespeicherte Tafelbilder heilen beim Öffnen: Wort weg, Kasten bekommt das Symbol', () => {
    const t = leeresTafelbild()
    const alt = {
      ...t,
      inhalt: { titel: 'Dreiecke', knoten: [{ id: 'k1', titel: 'Seiten prüfen', punkte: ['4+5>6: möglich', 'blitz 2+3<6: unmöglich'] }] },
      tafeln: [{ format: 'klapptafel', elemente: [{ id: 'e1', typ: 'kasten', titel: 'Seiten prüfen', text: '• 4+5>6: möglich\n• blitz 2+3<6: unmöglich' }] }]
    } as unknown as Tafelbild
    const n = normalisiere(alt)
    expect(n.inhalt!.knoten[0]).toMatchObject({ punkte: ['4+5>6: möglich', '2+3<6: unmöglich'], symbol: 'blitz' })
    expect(n.tafeln[0].elemente[0]).toMatchObject({ text: '• 4+5>6: möglich\n• 2+3<6: unmöglich', symbol: 'blitz' })
  })

  it('die Regel sagt der KI, dass Symbole nie als Wort in den Text gehören', () => {
    const t = leeresTafelbild()
    const regeln = inhaltsRegeln({ ...t.meta, regler: { ...t.meta.regler, zeichnungen: 2 } }).join('\n')
    expect(regeln).toMatch(/NIE als Wort in Titel, Stichpunkten oder Merksatz/)
  })
})
