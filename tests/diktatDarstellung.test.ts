import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import JSZip from 'jszip'
import type { DiktatBlock, Worksheet } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { BlockInhalt } from '../src/renderer/src/modules/arbeitsblatt/render/baustein/blockview'
import { WsContext, type WsContextValue } from '../src/renderer/src/modules/arbeitsblatt/render/WsContext'
import { buildWorksheetDocx } from '../src/renderer/src/modules/arbeitsblatt/export/docx'
import { niederschrift } from '../src/renderer/src/modules/arbeitsblatt/didactics/diktat'
import { DiktatInfoSeite, VorleseSeite } from '../src/renderer/src/modules/arbeitsblatt/render/DiktatSeiten'
import { buildWorksheetHtml } from '../src/renderer/src/modules/arbeitsblatt/render/printHtml'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const deps = { logo: null, schoolName: '', sizer: async () => ({ width: 10, height: 10 }), raster: async () => PNG, sidebar: async () => PNG }
const ctx = (mode: WsContextValue['mode']): WsContextValue => ({
  mode,
  taskNumbers: new Map(),
  materialNumbers: new Map(),
  showStars: false,
  taskStyle: { numberStyle: 'circle', showSocialFormIcons: false }
})
const diktat = (form: DiktatBlock['form']): DiktatBlock => ({
  id: 'd1',
  type: 'diktat',
  title: 'Im Zoo',
  form,
  text: 'Im Zoo / gibt es viele Tiere. / Der große Löwe / schläft im Gras.',
  phaenomene: ['s-Laute'],
  zielwoerter: ['große'],
  kommasDiktiert: false,
  zaehlart: 'isb',
  sechsAbProzent: 10
})
const zeige = (b: DiktatBlock, mode: WsContextValue['mode']): string =>
  renderToStaticMarkup(createElement(WsContext.Provider, { value: ctx(mode) }, createElement(BlockInhalt, { block: b })))

describe('Diktat auf Blatt und in Word (26.11.2026)', () => {
  it('klassisch: Schülerblatt ohne Text, im Lösungsteil nur der Verweis auf die Seiten vorn (30.11.2026)', () => {
    expect(zeige(diktat('klassisch'), 'print')).toBe('')
    const l = zeige(diktat('klassisch'), 'key')
    expect(l).toContain('data-diktat-verweis')
    expect(l).not.toContain('Löwe')
    // Im Editor bleibt alles bearbeitbar, mit Schalter für den Flattersatz
    const e = zeige(diktat('klassisch'), 'edit')
    expect(e).toContain('Ablauf beim Vorlesen')
    expect(e).toContain('data-diktat-flattersatz')
  })
  it('Vorleseseite: Text mit Pausen, ohne Fettdruck, Blocksatz ohne Trennung; Hinweise auf eigener Seite', () => {
    const v = renderToStaticMarkup(createElement(VorleseSeite, { block: diktat('klassisch'), meta: { subjectLabel: 'Deutsch', grade: 5 } as never, fontFamily: 'Arial' }))
    // Pausen als „ / “, der Strich mit geschütztem Leerzeichen am Wort davor
    expect(v.replace(/ |&nbsp;/g, ' ')).toContain('Im Zoo / gibt es viele Tiere. / Der große Löwe / schläft im Gras.')
    expect(v).toMatch(/Zoo( |&nbsp;)\//)
    expect(v).not.toMatch(/<strong|<b>/)
    expect(v).toContain('data-keine-trennung')
    expect(v).toContain('ws-teacher-page')
    expect(v).not.toContain('ws-vorlesetext-flatter')
    const f = renderToStaticMarkup(createElement(VorleseSeite, { block: { ...diktat('klassisch'), flattersatz: true }, meta: {} as never, fontFamily: 'Arial' }))
    expect(f).toContain('ws-vorlesetext-flatter')
    const h = renderToStaticMarkup(createElement(DiktatInfoSeite, { block: diktat('klassisch'), meta: {} as never, fontFamily: 'Arial' }))
    expect(h).toContain('Ablauf beim Vorlesen')
    expect(h).toContain('Notenvorschlag')
    expect(h).not.toContain('Löwe')
  })
  it('Laufdiktat: Streifen auf dem Schülerblatt', () => {
    const s = zeige(diktat('laufdiktat'), 'print')
    expect(s).toContain('Laufzettel')
    expect(s.match(/ws-diktat-streifen-eins/g)).toHaveLength(2)
  })
  it('Word: Lehrkraftblatt im Lösungsteil, Schülerblatt ohne Diktattext', async () => {
    const basis = JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet as Worksheet
    const d = diktat('klassisch')
    const ws: Worksheet = { ...basis, sheets: [{ ...basis.sheets[0], blocks: [d, niederschrift(d)] }] }
    const xml = async (includeKey: boolean): Promise<string> =>
      (await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: [ws.sheets[0].id], includeKey }, deps))).file('word/document.xml')!.async('string')
    expect(await xml(false)).not.toContain('Löwe')
    // Lösungsteil: nur der Verweis
    expect(await xml(true)).not.toContain('Ablauf beim Vorlesen')
    // Für die Lehrkraft: Vorlesetext und Hinweise VOR den Schülerseiten, Vorlesestil ohne Silbentrennung
    const zip = await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: [ws.sheets[0].id], includeKey: true, includeDiktat: true }, deps))
    const doc = await zip.file('word/document.xml')!.async('string')
    expect(doc.indexOf('Löwe')).toBeGreaterThan(-1)
    expect(doc.indexOf('Löwe')).toBeLessThan(doc.indexOf('Ablauf beim Vorlesen'))
    expect(doc).toContain('w:val="both"')
    const stile = await zip.file('word/styles.xml')!.async('string')
    expect(stile).toMatch(/w:styleId="Vorlesetext"[\s\S]*?<w:suppressAutoHyphens\/>/)
  })
  it('Druck: Diktatseiten nur mit includeDiktat, vor den Schülerseiten', () => {
    const basis = JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet as Worksheet
    const d = diktat('klassisch')
    const ws: Worksheet = { ...basis, meta: { ...basis.meta, coverPage: false }, sheets: [{ ...basis.sheets[0], blocks: [d, niederschrift(d)] }] }
    const ohne = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false }, null, '')
    expect(ohne).not.toContain('data-diktat-vorlesen')
    const mit = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: true, includeDiktat: true }, null, '')
    const vor = mit.indexOf('data-diktat-vorlesen')
    expect(vor).toBeGreaterThan(-1)
    expect(vor).toBeLessThan(mit.indexOf('data-diktat-info'))
    expect(mit.indexOf('data-diktat-info')).toBeLessThan(mit.indexOf('data-diktat-verweis'))
  })
})
