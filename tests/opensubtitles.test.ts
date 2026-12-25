import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ safeStorage: {}, app: { getPath: () => '' } }))
vi.mock('../src/main/services/storage/settings', () => ({ getSecret: () => 'k' }))
vi.mock('../src/main/services/ai/attrappe', () => ({ attrappeAktiv: () => false }))
import { trefferAus } from '../src/main/services/sources/opensubtitles'

describe('OpenSubtitles-Treffer', () => {
  it('nimmt je Untertitel die erste Datei, maschinelle nach hinten, sonst nach Downloads', () => {
    const t = trefferAus({
      data: [
        {
          attributes: { language: 'de', release: 'DVD', download_count: 10, files: [{ file_id: 1 }], feature_details: { movie_name: 'Die Welle', year: 2008 } }
        },
        { attributes: { language: 'de', release: 'KI', download_count: 999, machine_translated: true, files: [{ file_id: 2 }] } },
        { attributes: { language: 'en', release: 'BluRay', download_count: 50, hearing_impaired: true, files: [{ file_id: 3, file_name: 'wave.srt' }] } },
        { attributes: { language: 'de', files: [] } }
      ]
    })
    expect(t.map((x) => x.fileId)).toEqual([3, 1, 2])
    expect(t[1]).toMatchObject({ titel: 'Die Welle', jahr: 2008, sprache: 'de', release: 'DVD', hoergeschaedigt: false, maschinell: false })
    expect(t[0]).toMatchObject({ titel: 'wave.srt', hoergeschaedigt: true })
  })
})

describe('Rangfolge der Sprachen', () => {
  it('gewünschte Sprache zuerst, auch bei weniger Downloads; innerhalb der Sprache bleibt die Ordnung', async () => {
    const { nachSprache } = await import('../src/main/services/sources/opensubtitles')
    const t = trefferAus({
      data: [
        { attributes: { language: 'en', download_count: 900, files: [{ file_id: 1 }] } },
        { attributes: { language: 'de', download_count: 20, files: [{ file_id: 2 }] } },
        { attributes: { language: 'de', download_count: 80, files: [{ file_id: 3 }] } },
        { attributes: { language: 'pt-BR', download_count: 999, files: [{ file_id: 4 }] } }
      ]
    })
    expect(nachSprache(t, 'de,en').map((x) => x.fileId)).toEqual([3, 2, 1, 4])
  })
})
