// Freier Baustein „Gestaltet" (14.12.2026): Blatt, Lösungsblatt und Word zeigen dieselben Felder
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import JSZip from 'jszip'
import type { GestaltetBlock, Worksheet } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { BlockInhalt } from '../src/renderer/src/modules/arbeitsblatt/render/baustein/blockview'
import { WsContext, type WsContextValue } from '../src/renderer/src/modules/arbeitsblatt/render/WsContext'
import { buildWorksheetDocx } from '../src/renderer/src/modules/arbeitsblatt/export/docx'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const deps = { logo: null, schoolName: '', sizer: async () => ({ width: 10, height: 10 }), raster: async () => PNG, sidebar: async () => PNG }
const ctx = (mode: WsContextValue['mode']): WsContextValue => ({
  mode,
  taskNumbers: new Map(),
  materialNumbers: new Map(),
  showStars: false,
  taskStyle: { numberStyle: 'circle', showSocialFormIcons: false }
})
const block: GestaltetBlock = {
  id: 'g1',
  type: 'gestaltet',
  title: 'Tier-Domino',
  anweisung: '**Schneide** die Karten aus.',
  spalten: 2,
  karten: true,
  felder: [
    { id: 'f1', art: 'text', text: 'START', betont: true },
    { id: 'f2', art: 'luecke', text: 'The dog', loesung: 'barks' },
    { id: 'f3', art: 'bild', text: '', bild: { beschreibung: 'ein bellender Hund' } },
    { id: 'f4', art: 'sprechblase', text: 'Wuff!' },
    { id: 'f5', art: 'gitter', text: 'HUNDX\nKATZE', loesung: 'Hund, Katze', breite: 2 },
    { id: 'f6', art: 'linien', text: 'Schreibe:', hoeheMm: 20 }
  ]
}
const zeige = (b: GestaltetBlock, mode: WsContextValue['mode']): string =>
  renderToStaticMarkup(createElement(WsContext.Provider, { value: ctx(mode) }, createElement(BlockInhalt, { block: b })))

describe('Gestalteter Baustein', () => {
  it('Schülerblatt: Karten, Zeilen, Bildplatz ohne Beschreibung, Gitter ohne Markierung, keine Lösung', () => {
    const h = zeige(block, 'print')
    expect(h).toContain('ws-gestaltet-karten')
    expect(h.match(/data-unit/g)!.length).toBeGreaterThanOrEqual(4)
    expect(h).toContain('data-gestaltet-bild-offen')
    expect(h).not.toContain('ein bellender Hund')
    expect(h).toContain('ws-gestaltet-gitter')
    expect(h).not.toContain('ws-gestaltet-treffer')
    expect(h).not.toContain('barks')
    expect(h).toContain('Wuff!')
  })

  it('Lösungsblatt: Lückenlösung und Gitterwörter markiert', () => {
    const h = zeige(block, 'key')
    expect(h).toContain('barks')
    expect(h.match(/ws-gestaltet-treffer/g)).toHaveLength(9)
  })

  it('Bearbeiten: Bildplatz nennt die Beschreibung', () => {
    expect(zeige(block, 'edit')).toContain('ein bellender Hund')
  })

  it('Word: Felder als Tabelle, Lösung nur im Lösungsteil', async () => {
    const basis = JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet as Worksheet
    const mitBild: GestaltetBlock = {
      ...block,
      felder: block.felder.map((f) => (f.art === 'bild' ? { ...f, bild: { beschreibung: 'Hund', dataUrl: PNG } } : f))
    }
    const ws: Worksheet = { ...basis, sheets: [{ ...basis.sheets[0], blocks: [mitBild] }] }
    const xml = async (includeKey: boolean): Promise<string> =>
      (await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: [ws.sheets[0].id], includeKey }, deps))).file('word/document.xml')!.async('string')
    const ohne = await xml(false)
    expect(ohne).toContain('Tier-Domino')
    expect(ohne).toContain('START')
    expect(ohne).toContain('Wuff!')
    expect(ohne).toContain('w:val="dashed"')
    expect(ohne).not.toContain('barks')
    expect(ohne).toContain('<w:drawing>')
    const mit = await xml(true)
    expect(mit).toContain('barks')
    expect(mit).toContain('FDE2E2')
  })
})
