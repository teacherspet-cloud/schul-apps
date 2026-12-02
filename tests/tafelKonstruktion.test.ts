/**
 * Konstruktionen des Arbeitsblatts im Tafelbild (02.12.2026, Wunsch der Lehrkraft: „sinnvolle Zeichnungen aus den
 * Lösungsblättern ggfs. auch auf den Tafelbildern benutzen und korrekt anzeigen").
 */
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { blattKonstruktionen } from '../src/renderer/src/modules/arbeitsblatt/generation/tafelbildApp'
import type { Worksheet } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { inhaltAus } from '../src/renderer/src/modules/tafelbild/prompt'
import { inhaltsRegeln } from '../src/renderer/src/modules/tafelbild/regeln'
import { setzeLayout } from '../src/renderer/src/modules/tafelbild/layout'
import { leeresTafelbild } from '../src/renderer/src/modules/tafelbild/model'
import { FORMAT_IDS } from '../src/renderer/src/modules/tafelbild/formate'
import { tafelSvg } from '../src/renderer/src/modules/tafelbild/svg'

const cx = (16 + 25 - 36) / 8
const SSS = {
  punkte: [
    { name: 'A', x: 0, y: 0 },
    { name: 'B', x: 4, y: 0 },
    { name: 'C', x: cx, y: Math.sqrt(25 - cx * cx) }
  ],
  strecken: [
    { von: 'A', bis: 'B', text: 'c = 4 cm' },
    { von: 'A', bis: 'C', text: 'b = 5 cm' },
    { von: 'B', bis: 'C', text: 'a = 6 cm' }
  ],
  kreise: [
    { mitte: 'A', radius: 5, durch: 'C', text: '' },
    { mitte: 'B', radius: 6, durch: 'C', text: '' }
  ],
  winkel: []
}

const ws = {
  meta: { title: 'Dreiecke sicher konstruieren', topic: 'SSS', subjectId: 'mathematik', grade: '7' },
  sheets: [
    {
      id: 's1',
      label: '★',
      blocks: [
        { id: 't1', type: 'task', instruction: 'Zeichne ein Dreieck mit $a=6\\,\\mathrm{cm}$.', parts: [], answer: { kind: 'space', konstruktion: SSS } },
        { id: 'g1', type: 'grid', title: 'Konstruktion zum Prüfen', figur: SSS }
      ]
    },
    { id: 's2', label: '★★', blocks: [{ id: 't2', type: 'task', instruction: 'Zeichne …', parts: [], answer: { kind: 'space', konstruktion: SSS } }] }
  ]
} as unknown as Worksheet

describe('Konstruktion im Tafelbild', () => {
  const liste = blattKonstruktionen(ws)
  it('das Blatt liefert seine Konstruktionen, Doppeltes einmal, ohne TeX im Titel', () => {
    expect(liste).toHaveLength(1)
    expect(liste[0]).toMatchObject({ id: 'K1' })
    expect(liste[0].titel).toContain('a=6 cm')
    expect(liste[0].titel).not.toMatch(/[$\\]/)
  })

  const t = leeresTafelbild()
  const meta = { ...t.meta, konstruktionen: liste, regler: { ...t.meta.regler, zeichnungen: 1 as const } }
  it('die KI-Regel nennt die Kennungen', () => {
    expect(inhaltsRegeln(meta).join('\n')).toMatch(/konstruktion: name = Kennung .*K1/)
  })

  const roh = {
    titel: 'Dreieck aus drei Seiten',
    struktur: 'fluss',
    impuls: '',
    knoten: [{ id: 'k1', titel: 'SSS', punkte: ['c zeichnen', 'Bögen um A und B'], rolle: 'schritt', farbe: 'gelb', niveau: 1, schritt: 1 }],
    beziehungen: [],
    zeichnungen: [
      { art: 'konstruktion', bezug: '', name: 'K1', beschriftung: 'Musterkonstruktion', schritt: 2 },
      { art: 'konstruktion', bezug: '', name: 'K9', beschriftung: 'gibt es nicht', schritt: 2 }
    ],
    merksatz: { titel: 'Merke!', text: 'Der Schnittpunkt der Bögen ist C.' }
  }
  const inhalt = inhaltAus(roh, meta)
  it('nur vorhandene Kennungen werden zur Zeichnung', () => {
    expect(inhalt.zeichnungen).toHaveLength(1)
    expect(inhalt.zeichnungen[0].konstruktion?.punkte).toHaveLength(3)
  })

  for (const format of FORMAT_IDS)
    it(`${format}: Element gesetzt und mit Strecken und Bögen gezeichnet`, async () => {
      const { tafel } = setzeLayout(inhalt, format, { regler: t.meta.regler, varianten: t.meta.varianten })
      const e = tafel.elemente.find((x) => x.typ === 'konstruktion')
      expect(e).toBeTruthy()
      const svg = tafelSvg(tafel, { ohneTextur: true })
      expect(svg).toContain('data-konstruktion')
      expect((svg.match(/<line /g) ?? []).length).toBeGreaterThanOrEqual(3)
      if (process.env.ZIEL) await sharp(Buffer.from(svg)).resize({ width: 1200 }).png().toFile(`${process.env.ZIEL}/tk-${format}.png`)
    })
})
