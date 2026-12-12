// Transkript von selbst (12.12.2026): wofür es gilt, nur passend zum Inhalt, Ausschnitt zwischen Start und Ende,
// Vorrang des eingefügten Transkripts im Fragenkatalog.
import { describe, expect, it } from 'vitest'
import { autoTranskript, transkriptAusschnitt, transkriptFuer, type Lernvideo } from '../src/shared/lernvideo'
import { katalogQuelle } from '../src/shared/lernvideoFragen'

const link = (url: string, extra: Partial<Lernvideo> = {}): Lernvideo =>
  ({ id: 'x', art: 'link', titel: 't', link: { url }, fragen: [], fragenAn: false, ...extra }) as unknown as Lernvideo

const TEXT = ['[0:01] Anfang', '[0:40] Regel', 'weiter Regel', '[2:00] Ausnahme', '[3:30] Schluss'].join('\n')

describe('Transkript von selbst', () => {
  it('gilt für die Adresse bzw. die Dateien', () => {
    expect(transkriptFuer(link('https://youtu.be/aVrK66h-wGI'))).toBe('https://youtu.be/aVrK66h-wGI')
    expect(transkriptFuer({ art: 'erklaerfilm' } as Lernvideo)).toBe('')
  })

  it('nur, wenn es zum jetzigen Inhalt passt und fertig ist', () => {
    const fertig = { status: 'fertig' as const, fuer: 'https://a', text: TEXT, zeit: '' }
    expect(autoTranskript(link('https://a', { transkriptAuto: fertig }))).toBe(TEXT)
    expect(autoTranskript(link('https://b', { transkriptAuto: fertig }))).toBe('')
    expect(autoTranskript(link('https://a', { transkriptAuto: { ...fertig, status: 'laeuft' } }))).toBe('')
  })

  it('Ausschnitt zwischen Start und Ende, Zeilen ohne Marke gehören zur vorigen', () => {
    expect(transkriptAusschnitt(TEXT, 30, 100)).toBe('[0:40] Regel\nweiter Regel')
    expect(transkriptAusschnitt(TEXT)).toBe(TEXT)
    expect(transkriptAusschnitt('ohne Marken', 10, 20)).toBe('ohne Marken')
  })

  it('Fragenkatalog: eingefügtes Transkript vor dem automatischen, YouTube nur im Ausschnitt', () => {
    const v = link('https://a', { transkriptAuto: { status: 'fertig', fuer: 'https://a', text: TEXT, zeit: '' } })
    expect(katalogQuelle(v).text).toBe(TEXT)
    expect(katalogQuelle({ ...v, link: { url: 'https://a', start: '0:30', ende: '2:30' } }).text).toBe('[0:40] Regel\nweiter Regel\n[2:00] Ausnahme')
    expect(katalogQuelle({ ...v, transkript: '[0:05] eigenes' }).text).toBe('[0:05] eigenes')
  })
})
