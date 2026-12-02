/**
 * Kein Text unter dem Kastenrand (02.12.2026, Befund Flipchart „Dreiecke sicher konstruieren": nach dem nachträglich
 * gesetzten Blitz-Symbol brach die Überschrift um, der letzte Stichpunkt stand unter dem Rahmen). Wächter für alle
 * Formate: nach dem Setzen und nach dem Öffnen passt jeder Text in seinen Kasten.
 */
import { describe, expect, it } from 'vitest'
import { setzeLayout } from '../src/renderer/src/modules/tafelbild/layout'
import { leeresTafelbild, normalisiere, type Tafelbild, type TbInhalt } from '../src/renderer/src/modules/tafelbild/model'
import { einpassen, passtNicht } from '../src/renderer/src/modules/tafelbild/kasten'
import { FORMAT_IDS, standardSchrift } from '../src/renderer/src/modules/tafelbild/formate'

const inhalt = {
  titel: 'Wie konstruiert und prüft man ein Dreieck aus drei Seitenlängen?',
  struktur: 'fluss',
  impuls: 'Untersuche Seitenlängensätze und notiere Rechnungen.',
  knoten: [
    {
      id: 'k1',
      titel: 'Wann ist SSS möglich?',
      punkte: ['Dreiecksungleichung', '4+5>6: möglich', '2+3<6: unmöglich'],
      rolle: 'schritt',
      farbe: 'gelb',
      symbol: 'blitz',
      niveau: 1,
      schritt: 1,
      lueckenWoerter: []
    },
    { id: 'k2', titel: 'Konstruktionsdaten', punkte: ['a=6 cm, b=5 cm, c=4 cm'], rolle: 'schritt', farbe: 'grund', niveau: 1, schritt: 1, lueckenWoerter: [] },
    {
      id: 'k3',
      titel: 'SSS-Konstruktion',
      punkte: ['AB=c zeichnen', 'Kreisbögen: b, a', 'C: Schnittpunkt verbinden'],
      rolle: 'schritt',
      farbe: 'gelb',
      niveau: 1,
      schritt: 1,
      lueckenWoerter: []
    },
    {
      id: 'k4',
      titel: 'Schnittpunkt C',
      punkte: ['AC=b=5 cm', 'BC=a=6 cm'],
      rolle: 'ergebnis',
      farbe: 'blau',
      symbol: 'haken',
      niveau: 1,
      schritt: 1,
      lueckenWoerter: []
    },
    {
      id: 'k5',
      titel: 'Fehler',
      punkte: ['Radien vertauscht', 'A: b, B: a'],
      rolle: 'problem',
      farbe: 'rot',
      symbol: 'achtung',
      niveau: 1,
      schritt: 1,
      lueckenWoerter: []
    }
  ],
  beziehungen: [
    { von: 'k1', nach: 'k2', beschriftung: 'ermöglicht', art: 'pfeil' },
    { von: 'k2', nach: 'k3', beschriftung: 'liefert Maße', art: 'pfeil' }
  ],
  aspekte: [],
  merksatz: {
    titel: 'Merke!',
    text: 'Eine SSS-Konstruktion gelingt, wenn die Dreiecksungleichung gilt und der Schnittpunkt beide Zirkelradien erfüllt.',
    lueckenWoerter: []
  },
  hausaufgabe: 'Beurteile eine fehlerhafte SSS-Konstruktion.',
  zeichnungen: [],
  farbLegende: [],
  schritte: []
} as unknown as TbInhalt

describe('Text bleibt im Kasten', () => {
  const t = leeresTafelbild()
  for (const format of FORMAT_IDS)
    it(`${format}: nach dem Setzen passt jeder Text in seinen Kasten`, () => {
      const { tafel } = setzeLayout(inhalt, format, { regler: t.meta.regler, varianten: t.meta.varianten })
      const zuVoll = tafel.elemente.filter((e) => passtNicht(e, format, tafel.schrift ?? standardSchrift(format)))
      expect(zuVoll.map((e) => e.titel ?? e.text)).toEqual([])
    })

  it('beim Öffnen: nachträglich gesetztes Symbol bricht die Überschrift um → Schrift dieses Kastens kleiner, nie größer', () => {
    const { tafel } = setzeLayout({ ...inhalt, knoten: inhalt.knoten.map((k) => ({ ...k, symbol: undefined })) }, 'flipchart', {
      regler: t.meta.regler,
      varianten: t.meta.varianten
    })
    const i = tafel.elemente.findIndex((e) => e.titel === 'Wann ist SSS möglich?')
    // Wie gespeichert vor 0.4.361: Kasten ohne Symbol gesetzt, Symbol später dazu
    tafel.elemente[i] = { ...tafel.elemente[i], symbol: 'blitz', schrift: 0.02, h: 0.126, w: 0.405 }
    const vorher = tafel.elemente[i]
    expect(passtNicht(vorher, 'flipchart', 'druck')).toBe(true)
    const n = normalisiere({ ...t, tafeln: [tafel] } as Tafelbild)
    const nachher = n.tafeln[0].elemente[i]
    expect(passtNicht(nachher, 'flipchart', 'druck')).toBe(false)
    expect(nachher.schrift!).toBeLessThan(0.02)
    expect(nachher.h).toBe(vorher.h)
  })

  it('einpassen lässt Passendes unverändert', () => {
    const { tafel } = setzeLayout(inhalt, 'heft', { regler: t.meta.regler, varianten: t.meta.varianten })
    for (const e of tafel.elemente) expect(einpassen(e, 'heft', tafel.schrift ?? 'druck')).toBe(e)
  })
})
