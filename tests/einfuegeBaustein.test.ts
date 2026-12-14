// Einfüge-Baustein (14.12.2026): Text aus PDF/Excel ohne HTML, KI-Optimierung mit Bildern und verbundenen Zellen
import { describe, expect, it } from 'vitest'
import { textZuBausteinen } from '../src/renderer/src/modules/arbeitsblatt/generation/einfuegen'
import { eingefuegtOptimieren } from '../src/renderer/src/modules/arbeitsblatt/generation/generate'
import { defaultMeta } from '../src/renderer/src/modules/arbeitsblatt/model/defaults'
import { newBlock } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import type { ImageBlock, Sheet, TableBlock, TextBlock, Worksheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { verbundKarte } from '../src/renderer/src/modules/arbeitsblatt/render/tabelleMasse'
import { profileFromMeta } from '../src/renderer/src/modules/arbeitsblatt/render/SheetPages'

describe('Reiner Text', () => {
  it('Absätze, Aufzählungen und Sonderzeichen', () => {
    const b = textZuBausteinen('Erster Absatz\nzweite Zeile\n\n• Punkt eins\n• Punkt zwei\n\nPreis: 5 $ * 2') as TextBlock[]
    expect(b).toHaveLength(1)
    expect(b[0].body).toBe('Erster Absatz\nzweite Zeile\n\n- Punkt eins\n- Punkt zwei\n\nPreis: 5 \\$ ∗ 2')
  })

  it('Tabulator-Zeilen (Excel) werden eine Tabelle', () => {
    const b = textZuBausteinen('Vorher\nLand\tHauptstadt\nFrankreich\tParis\nItalien\tRom\nNachher')
    expect(b.map((x) => x.type)).toEqual(['text', 'table', 'text'])
    const t = b[1] as TableBlock
    expect(t.headers).toEqual(['Land', 'Hauptstadt'])
    expect(t.rows).toEqual([
      ['Frankreich', 'Paris'],
      ['Italien', 'Rom']
    ])
  })
})

describe('Verbundene Zellen', () => {
  it('Anker und überdeckte Zellen mit Zeile des Ankers', () => {
    const { anker, verdeckt } = verbundKarte([
      { r: -1, c: 0, zeilen: 3, spalten: 2 },
      { r: 1, c: 1, zeilen: 2, spalten: 1 }
    ])
    expect(anker.get('-1,0')).toEqual({ zeilen: 1, spalten: 2 })
    expect(verdeckt.get('-1,1')).toBe(-1)
    expect(verdeckt.has('0,0')).toBe(false)
    expect(verdeckt.get('2,1')).toBe(1)
  })
})

describe('eingefuegtOptimieren', () => {
  const meta = { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), subjectId: 'erdkunde', grade: 7, topic: 'Europa' }
  const sheet: Sheet = { id: 's', label: 'A', blocks: [] }
  const ws = { meta, sheets: [sheet], sources: [] } as unknown as Worksheet
  const PNG = 'data:image/png;base64,iVBORw0KGgo='
  const text = { ...(newBlock('text') as TextBlock), body: '1. Nenne drei Hauptstädte.\nParis ist die Hauptstadt.' } as WsBlock
  const bild = { ...(newBlock('image') as ImageBlock), description: 'Karte', image: { dataUrl: PNG, source: 'own' } } as WsBlock
  const tab = {
    ...(newBlock('table') as TableBlock),
    headers: ['Land', 'Stadt'],
    rows: [['F', 'Paris']],
    verbunden: [{ r: -1, c: 0, zeilen: 1, spalten: 2 }]
  } as WsBlock

  it('holt Bilder per Kennung zurück, behält verbundene Zellen und hängt vergessene Bilder an', async () => {
    let user = ''
    const ai = (async (req: { user: string; schemaName: string }) => {
      user = req.user
      expect(req.schemaName).toBe('eingefuegt_optimieren')
      return {
        hinweis: 'Aufgabe erkannt.',
        bausteine: [
          { type: 'image', description: 'B1', caption: 'Europa' },
          { type: 'text', title: '', body: 'Paris ist die Hauptstadt.' },
          { type: 'table', title: '', headers: ['Land', 'Stadt'], rows: [['F', 'Paris']] },
          { type: 'task', instruction: '**Nenne** drei Hauptstädte.', answer: { kind: 'lines', count: 3 }, parts: [], solution: 'Paris, Rom, Madrid' }
        ]
      }
    }) as never
    const e = await eingefuegtOptimieren(
      ws,
      sheet,
      { bausteine: [text, bild, tab], ziele: ['aufgaben'], anweisung: '', nebenId: '', versatz: 0 },
      profileFromMeta(meta),
      ai
    )
    expect(user).toContain('AUFGABEN ERKENNEN')
    expect(user).toContain('Bild [B1]: Karte')
    expect(e.hinweis).toBe('Aufgabe erkannt.')
    expect(e.bausteine.map((b) => b.type)).toEqual(['image', 'text', 'table', 'task'])
    const b0 = e.bausteine[0] as ImageBlock
    expect(b0.image?.dataUrl).toBe(PNG)
    expect(b0.caption).toBe('Europa')
    expect((e.bausteine[2] as TableBlock).verbunden).toHaveLength(1)
  })

  it('Bild nicht genannt → bleibt am Ende; freie Anweisung steht im Auftrag', async () => {
    let user = ''
    const ai = (async (req: { user: string }) => {
      user = req.user
      return { hinweis: '', bausteine: [{ type: 'text', title: '', body: 'kurz' }] }
    }) as never
    const e = await eingefuegtOptimieren(
      ws,
      sheet,
      { bausteine: [text, bild], ziele: [], anweisung: 'kürzer', nebenId: '', versatz: 0 },
      profileFromMeta(meta),
      ai
    )
    expect(user).toContain('Wunsch der Lehrkraft (genau umsetzen): kürzer')
    expect(e.bausteine.map((b) => b.type)).toEqual(['text', 'image'])
  })

  it('nur Bilder zurück = Fehler', async () => {
    const ai = (async () => ({ hinweis: '', bausteine: [] })) as never
    await expect(
      eingefuegtOptimieren(ws, sheet, { bausteine: [bild], ziele: ['layout'], anweisung: '', nebenId: '', versatz: 0 }, profileFromMeta(meta), ai)
    ).rejects.toThrow()
  })
})
