// Freier Baustein „Gestaltet" (14.12.2026, Etappe 2): Raster aus Feldern, Wortgitter von der App, KI-Antwort bereinigt
import { describe, expect, it } from 'vitest'
import { eigenerBaustein } from '../src/renderer/src/modules/arbeitsblatt/generation/generate'
import { describeBlock } from '../src/renderer/src/modules/arbeitsblatt/generation/describe'
import { defaultMeta } from '../src/renderer/src/modules/arbeitsblatt/model/defaults'
import { EINFUEGBARE_LABELS, newBlock } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import {
  beschreibeGestaltet,
  gestaltetAus,
  gitterTreffer,
  gitterWoerter,
  gitterZeilen,
  offeneBilder,
  wortgitterBauen,
  zeilenVon
} from '../src/renderer/src/modules/arbeitsblatt/model/gestaltet'
import type { GestaltetBlock, GestaltetFeld, Sheet, TextBlock, Worksheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { profileFromMeta } from '../src/renderer/src/modules/arbeitsblatt/render/SheetPages'

const feld = (breite?: number): GestaltetFeld => ({ id: String(Math.random()), art: 'text', text: 'x', ...(breite ? { breite } : {}) })

function zufall(seed = 7): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

describe('Raster', () => {
  it('packt Felder zeilenweise und gibt zu breiten Feldern eine eigene Zeile', () => {
    const z = zeilenVon([feld(), feld(), feld(), feld(3), feld()], 3)
    expect(z.map((r) => r.length)).toEqual([3, 1, 1])
    expect(zeilenVon([feld(9)], 2)).toHaveLength(1)
  })

  it('macht Gitterzeilen gleich lang und groß', () => {
    expect(gitterZeilen('ab c\nD')).toEqual([
      ['A', 'B', 'C'],
      ['D', '', '']
    ])
  })
})

describe('Wortgitter', () => {
  it('liest Wörter aus einer Liste ohne Doppelte', () => {
    expect(gitterWoerter('Hund, Katze; hund / Maus\nÄpfel, x')).toEqual(['HUND', 'KATZE', 'MAUS', 'ÄPFEL'])
  })

  it('versteckt alle Wörter waagerecht oder senkrecht und findet sie wieder', () => {
    const woerter = ['HUND', 'KATZE', 'MAUS', 'PFERD', 'VOGEL']
    const { zeilen, fehlt } = wortgitterBauen(woerter, zufall())
    expect(fehlt).toEqual([])
    const g = gitterZeilen(zeilen.join('\n'))
    expect(new Set(g.map((z) => z.length)).size).toBe(1)
    expect(g.length).toBe(g[0].length)
    const treffer = gitterTreffer(g, woerter)
    expect(treffer.size).toBeGreaterThanOrEqual(woerter.join('').length - 6)
    for (const w of woerter) expect(gitterTreffer(g, [w]).size).toBeGreaterThanOrEqual(w.length)
  })

  it('gleicher Zufall = gleiches Gitter', () => {
    expect(wortgitterBauen(['SONNE', 'MOND'], zufall(3)).zeilen).toEqual(wortgitterBauen(['SONNE', 'MOND'], zufall(3)).zeilen)
  })
})

describe('gestaltetAus (KI-Antwort bereinigen)', () => {
  it('ohne Felder kein Baustein', () => {
    expect(gestaltetAus({ title: 'x', felder: [] })).toBeNull()
    expect(gestaltetAus({ felder: [{ art: 'bild', text: '', bild: '' }] })).toBeNull()
  })

  it('übernimmt Karten, begrenzt Spalten, setzt Bild nur als Beschreibung und baut das Gitter selbst', () => {
    const b = gestaltetAus({
      title: 'Domino',
      anweisung: '**Schneide** die Karten aus.',
      spalten: 99,
      karten: true,
      felder: [
        { art: 'text', text: 'START', betont: true, ausrichtung: 'mitte', rahmen: 'quatsch' },
        { art: 'bild', text: '', bild: 'ein Hund im Park', hoeheMm: 40 },
        { art: 'gitter', text: 'egal', loesung: 'Hund, Katze' },
        { art: 'unbekannt', text: 'wird Text', breite: 2 }
      ]
    })!
    expect(b.type).toBe('gestaltet')
    expect(b.spalten).toBe(6)
    expect(b.karten).toBe(true)
    expect(b.felder.map((f) => f.art)).toEqual(['text', 'bild', 'gitter', 'text'])
    expect(b.felder[0]).toMatchObject({ betont: true, ausrichtung: 'mitte' })
    expect(b.felder[0].rahmen).toBeUndefined()
    expect(b.felder[1]).toMatchObject({ text: '', hoeheMm: 40, bild: { beschreibung: 'ein Hund im Park' } })
    expect(b.felder[1].bild?.dataUrl).toBeUndefined()
    expect(b.felder[2].text).not.toBe('egal')
    expect(b.felder[2].loesung).toBe('Hund, Katze')
    expect(b.felder[3].breite).toBe(2)
    expect(offeneBilder(b)).toHaveLength(1)
    const klar = beschreibeGestaltet(b)
    expect(klar).toContain('Karten zum Ausschneiden')
    expect(klar).toContain('Bild: ein Hund im Park')
    expect(describeBlock(b as WsBlock)).toContain('Gestalteter Baustein')
  })
})

describe('Einbindung', () => {
  it('fehlt in den Einfügen-Menüs, lässt sich aber als leerer Baustein anlegen', () => {
    expect(Object.keys(EINFUEGBARE_LABELS)).not.toContain('gestaltet')
    const b = newBlock('gestaltet') as GestaltetBlock
    expect(b.felder).toHaveLength(2)
  })

  it('eigenerBaustein setzt den freien Baustein an die gewünschte Stelle', async () => {
    const meta = { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), subjectId: 'mathematik', grade: 6, topic: 'Brüche' }
    const text = { ...(newBlock('text') as TextBlock), title: 'Einstieg', body: 'Brüche als Dezimalzahl.' } as WsBlock
    const sheet: Sheet = { id: 's', label: 'A', blocks: [text] }
    const ws = { meta, sheets: [sheet], sources: [] } as unknown as Worksheet
    let user = ''
    const ai = (async (req: { user: string }) => {
      user = req.user
      return {
        rueckfragen: [],
        hinweis: 'Domino mit 2 Karten.',
        bausteine: [{ type: 'infoBox', title: 'Merke', body: 'Zähler durch Nenner.', variant: 'merke' }],
        frei: {
          position: 0,
          title: 'Bruch-Domino',
          anweisung: '**Schneide** die Karten aus und **lege** sie aneinander.',
          spalten: 4,
          karten: true,
          felder: [
            { art: 'text', text: 'START', betont: true },
            { art: 'text', text: '1/2' },
            { art: 'text', text: '0,5' },
            { art: 'text', text: 'ZIEL', betont: true }
          ]
        }
      }
    }) as never
    const e = await eigenerBaustein(ws, sheet, { wunsch: 'Domino zu Brüchen', nebenId: text.id, versatz: 1, antworten: [] }, profileFromMeta(meta), ai)
    expect(user).toContain('Domino')
    expect(user).toMatch(/frei/)
    expect(e.bausteine.map((b) => b.type)).toEqual(['gestaltet', 'infoBox'])
    const g = e.bausteine[0] as GestaltetBlock
    expect(g.karten).toBe(true)
    expect(g.felder).toHaveLength(4)
  })

  it('position -1 = kein freier Baustein', async () => {
    const meta = { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), subjectId: 'mathematik', grade: 6, topic: 'Brüche' }
    const sheet: Sheet = { id: 's', label: 'A', blocks: [] }
    const ws = { meta, sheets: [sheet], sources: [] } as unknown as Worksheet
    const ai = (async () => ({
      rueckfragen: [],
      hinweis: '',
      bausteine: [{ type: 'infoBox', title: 'Merke', body: 'Zähler durch Nenner.', variant: 'merke' }],
      frei: { position: -1, felder: [{ art: 'text', text: 'x' }] }
    })) as never
    const e = await eigenerBaustein(ws, sheet, { wunsch: 'Merkkasten', nebenId: '', versatz: 0, antworten: [] }, profileFromMeta(meta), ai)
    expect(e.bausteine.map((b) => b.type)).toEqual(['infoBox'])
  })
})
