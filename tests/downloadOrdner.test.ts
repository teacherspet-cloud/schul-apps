import { describe, expect, it } from 'vitest'
import { neuesVideo, type OrdnerGriff } from '../src/renderer/src/modules/lernvideos/downloadOrdner'

/*
 * NotebookLM-Rückweg (10.12.2026): Aus dem verbundenen Download-Ordner nur ein NEUES, FERTIG geladenes Video nehmen –
 * nicht ältere Dateien, nicht halbe Downloads (.crdownload), erst wenn die Größe zwischen zwei Abfragen gleich bleibt.
 */
const datei = (name: string, size: number, lastModified: number): File => ({ name, size, lastModified }) as unknown as File

function ordner(dateien: () => File[]): OrdnerGriff {
  return {
    name: 'Downloads',
    values: async function* () {
      for (const f of dateien()) yield { kind: 'file' as const, name: f.name, getFile: async () => f }
      yield { kind: 'directory' as const, name: 'Unterordner' }
    }
  }
}

describe('neues Video im Download-Ordner', () => {
  const seit = 1_000_000
  it('nimmt nur neue, fertige Videos – erst wenn die Größe stehen bleibt', async () => {
    let groesse = 10
    const g = ordner(() => [
      datei('alt.mp4', 50, seit - 60_000),
      datei('notiz.pdf', 5, seit + 1000),
      datei('Video.mp4.crdownload', 7, seit + 1000),
      datei('Erklaervideo.mp4', groesse, seit + 2000)
    ])
    const g2 = new Map<string, number>()
    expect(await neuesVideo(g, seit, g2)).toBeNull() // erste Abfrage: Größe noch unbekannt
    groesse = 20
    expect(await neuesVideo(g, seit, g2)).toBeNull() // wächst noch
    const f = await neuesVideo(g, seit, g2) // gleich geblieben → fertig
    expect(f?.name).toBe('Erklaervideo.mp4')
  })

  it('nimmt bei mehreren das neueste, leere Dateien nie', async () => {
    const g = ordner(() => [datei('a.mp4', 10, seit + 1000), datei('b.webm', 10, seit + 3000), datei('leer.mp4', 0, seit + 5000)])
    const m = new Map<string, number>()
    await neuesVideo(g, seit, m)
    expect((await neuesVideo(g, seit, m))?.name).toBe('b.webm')
  })
})
