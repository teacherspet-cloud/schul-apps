import { describe, expect, it } from 'vitest'
import { cleanBackground, hexToRgb, KEY_GREEN, type PixelData } from '../src/renderer/src/shared/imageCleanup'

/*
 * Befund der Lehrkraft (14.12.2026): „Neongrün ist nicht konsequent herausgechromakeyed". Typische Reste bei KI-Bildern:
 * dunkler grüner Schatten unter der Figur, hellgrüner Schein, grüner Saum an Kanten, Figur reicht bis an den Bildrand.
 */
function image(width: number, height: number, fn: (x: number, y: number) => [number, number, number]): PixelData {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = fn(x, y)
      data.set([r, g, b, 255], (y * width + x) * 4)
    }
  return { data, width, height }
}
const px = (d: PixelData, x: number, y: number): number[] => [...d.data.slice((y * d.width + x) * 4, (y * d.width + x) * 4 + 4)]
const G = hexToRgb(KEY_GREEN)
const mische = (a: number[], b: number[], t: number): [number, number, number] =>
  [0, 1, 2].map((i) => Math.round(a[i] * (1 - t) + b[i] * t)) as [number, number, number]
const HAUT: [number, number, number] = [235, 190, 160]

describe('Chromakey ohne grüne Reste', () => {
  it('nimmt dunkle grüne Schatten und hellen grünen Schein mit', () => {
    const d = image(80, 80, (x, y) => {
      if (x > 30 && x < 50 && y > 20 && y < 50) return HAUT
      if (y >= 50 && y < 56 && x > 20 && x < 60) return [0, 70, 25] // Schatten unter der Figur
      if (y < 6) return [140, 255, 175] // heller Schein oben
      return G
    })
    expect(cleanBackground(d)).toBe('chroma')
    expect(px(d, 40, 52)[3]).toBe(0)
    expect(px(d, 40, 3)[3]).toBe(0)
    expect(px(d, 40, 35)).toEqual([...HAUT, 255])
  })

  it('lässt keinen grünen Saum an weichen Kanten', () => {
    // Kante über 4 Pixel von Grün zu Haut
    const d = image(80, 80, (x) => (x < 36 ? G : x >= 40 ? HAUT : mische(G, HAUT, (x - 35) / 5)))
    expect(cleanBackground(d)).toBe('chroma')
    for (let x = 30; x < 44; x++) {
      const [r, g, b, a] = px(d, x, 40)
      if (a > 0) expect(g, `x=${x}`).toBeLessThanOrEqual(Math.max(r, b))
    }
  })

  it('erkennt den Greenscreen auch, wenn die Figur bis an den Rand reicht', () => {
    // Figur steht unten auf dem Bildrand und reicht seitlich bis fast an den Rand
    const d = image(80, 80, (x, y) => (y > 30 && x > 4 && x < 76 ? HAUT : G))
    expect(cleanBackground(d)).toBe('chroma')
    expect(px(d, 5, 5)[3]).toBe(0)
    expect(px(d, 40, 60)[3]).toBe(255)
  })

  it('lässt kräftiges Laubgrün und dunkle Umrisse im Motiv stehen', () => {
    const d = image(80, 80, (x, y) => (x > 25 && x < 55 && y > 25 && y < 55 ? (x < 40 ? [34, 139, 34] : [15, 30, 18]) : G))
    expect(cleanBackground(d)).toBe('chroma')
    expect(px(d, 30, 40)[3]).toBe(255)
    expect(px(d, 50, 40)[3]).toBe(255)
  })
})

describe('Nachkeyen schon freigestellter Maskottchen', () => {
  it('entfernt Schattenreste, meldet beim zweiten Mal nichts mehr', () => {
    // früher freigestellt: Rand durchsichtig (Canvas speichert dort Schwarz), Schattenrest halb sichtbar
    const d = image(60, 60, (x, y) => (x > 20 && x < 40 && y > 15 && y < 40 ? HAUT : y >= 40 && y < 45 && x > 15 && x < 45 ? [0, 70, 25] : [0, 0, 0]))
    for (let p = 0; p < 3600; p++) {
      const x = p % 60
      const y = Math.floor(p / 60)
      if (!(x > 15 && x < 45 && y > 15 && y < 45)) d.data[p * 4 + 3] = 0
      else if (y >= 40) d.data[p * 4 + 3] = 130
    }
    expect(cleanBackground(d)).toBe('none')
    expect(cleanBackground(d, { nachkeyen: true })).toBe('chroma')
    expect(px(d, 30, 42)[3]).toBe(0)
    expect(px(d, 30, 30)).toEqual([...HAUT, 255])
    expect(cleanBackground(d, { nachkeyen: true })).toBe('none')
  })
})

describe('Knopf „Neongrün entfernen"', () => {
  it('findet Neongrün mitten im Bild und entfernt es, auch wenn der Rand weiß ist', async () => {
    const { neongruenImBild, neongruenKeyen } = await import('../src/renderer/src/shared/imageCleanup')
    const d = image(60, 60, (x, y) => (x > 20 && x < 40 && y > 20 && y < 40 ? [20, 235, 70] : x > 10 && x < 50 && y > 10 && y < 50 ? HAUT : [255, 255, 255]))
    expect(neongruenImBild(d).anteil).toBeGreaterThan(0.05)
    // Seit 15.12.2026 nimmt schon das Freistellen nach der Bild-KI das Grün heraus (Befund: grüner Grund ohne grünen Rand)
    const kopie = { ...d, data: new Uint8ClampedArray(d.data) }
    expect(cleanBackground(kopie)).toBe('chroma')
    expect(px(kopie, 30, 30)[3]).toBe(0)
    expect(neongruenKeyen(d)).toBe(true)
    expect(px(d, 30, 30)[3]).toBe(0)
    expect(px(d, 15, 15)).toEqual([...HAUT, 255])
    expect(px(d, 2, 2)).toEqual([255, 255, 255, 255])
    expect(neongruenImBild(d).anteil).toBe(0)
  })

  it('meldet bei Laubgrün, Himmel und Hautfarben kein Neongrün', async () => {
    const { neongruenImBild } = await import('../src/renderer/src/shared/imageCleanup')
    const d = image(60, 60, (x) => (x < 20 ? [34, 139, 34] : x < 40 ? [120, 170, 235] : HAUT))
    expect(neongruenImBild(d).anteil).toBe(0)
  })

  it('findet und ersetzt Bilder überall im Baustein', async () => {
    const { bilderImBaustein, ersetzeBilder } = await import('../src/renderer/src/shared/neongruen')
    const b = {
      type: 'image',
      image: { dataUrl: 'data:image/png;base64,AAA' },
      items: [{ image: { dataUrl: 'data:image/jpeg;base64,BBB' } }],
      svg: { dataUrl: 'data:image/svg+xml,x' }
    }
    expect(bilderImBaustein(b)).toEqual(['data:image/png;base64,AAA', 'data:image/jpeg;base64,BBB'])
    ersetzeBilder(b, new Map([['data:image/jpeg;base64,BBB', 'data:image/png;base64,NEU']]))
    expect(b.items[0].image.dataUrl).toBe('data:image/png;base64,NEU')
  })
})
