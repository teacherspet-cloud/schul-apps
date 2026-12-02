/**
 * Musterkonstruktionen (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren": im Lösungsblatt nur Text, keine
 * Zeichnung). Die KI liefert Punkte in cm, die App zeichnet maßstabsgetreu – 4 cm sind 40 mm auf dem Blatt.
 */
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { gridDrawing } from '../src/renderer/src/modules/arbeitsblatt/render/gridSvg'
import type { GridBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { objekteSvg } from '../src/shared/blattObjekte'
import { konstruktionText, sanitizeKonstruktion } from '../src/renderer/src/modules/arbeitsblatt/model/konstruktion'
import { FIGUR_FARBE, konstruktionSkizze, konstruktionTeile, mitKonstruktion } from '../src/renderer/src/modules/arbeitsblatt/render/konstruktionSvg'
import { convertAnswer, convertBlock } from '../src/renderer/src/modules/arbeitsblatt/generation/convert'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'

// SSS: c = AB = 4 cm, b = AC = 5 cm, a = BC = 6 cm → C = (0,625 | 4,961)
const cx = (16 + 25 - 36) / 8
const cy = Math.sqrt(25 - cx * cx)
const SSS = {
  punkte: [
    { name: 'A', x: 0, y: 0 },
    { name: 'B', x: 4, y: 0 },
    { name: 'C', x: cx, y: cy },
    { name: 'X', x: 'kaputt', y: 1 }
  ],
  strecken: [
    { von: 'A', bis: 'B', text: 'c = 4 cm' },
    { von: 'A', bis: 'C', text: 'b = 5 cm' },
    { von: 'B', bis: 'C', text: 'a = 6 cm' },
    { von: 'A', bis: 'Q', text: 'unbekannter Punkt' }
  ],
  kreise: [
    { mitte: 'A', radius: 5, durch: 'C', text: '' },
    { mitte: 'B', radius: 6, durch: 'C', text: '' }
  ],
  winkel: []
}

describe('Musterkonstruktion', () => {
  it('bereinigt: unbekannte Punkte und kaputte Zahlen fallen weg', () => {
    const k = sanitizeKonstruktion(SSS)!
    expect(k.punkte.map((p) => p.name)).toEqual(['A', 'B', 'C'])
    expect(k.strecken).toHaveLength(3)
    expect(k.kreise).toHaveLength(2)
    expect(sanitizeKonstruktion({ punkte: [], strecken: [] })).toBeUndefined()
    expect(konstruktionText(k)).toContain('AB = 4 cm')
    expect(konstruktionText(k)).toContain('Bogen um A mit r = 5 cm durch C')
  })

  it('zeichnet in Originalgröße: 4 cm = 40 mm, Bögen mit 50 und 60 mm Radius', () => {
    const k = sanitizeKonstruktion(SSS)!
    const { svg, massstab } = konstruktionTeile(k, { x: 0, y: 0, w: 160, h: 90 })
    expect(massstab).toBe(10)
    const linie = /<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/.exec(svg)!
    expect(Math.hypot(+linie[3] - +linie[1], +linie[4] - +linie[2])).toBeCloseTo(40, 1)
    expect(svg).toMatch(/A 50 50 0 0 1/)
    expect(svg).toMatch(/A 60 60 0 0 1/)
    expect(svg).toContain('#c62828')
    expect(svg).toContain('>c = 4 cm<')
  })

  it('verkleinert nur, wenn die Figur nicht passt – und sagt es', () => {
    const k = sanitizeKonstruktion(SSS)!
    const { svg, massstab } = konstruktionTeile(k, { x: 0, y: 0, w: 160, h: 40 })
    expect(massstab).toBeLessThan(10)
    expect(svg).toContain('verkleinert')
  })

  it('Skizze bleibt maßhaltig, Gitternetz bekommt die Konstruktion eingesetzt', () => {
    const k = sanitizeKonstruktion(SSS)!
    expect(konstruktionSkizze(k, 160, 90)).toMatch(/^<svg [^>]*data-masshaltig="" viewBox="0 0 160 90" width="160mm" height="90mm">/)
    const z = mitKonstruktion({ svg: '<svg viewBox="0 0 160 90"><rect/></svg>', widthMm: 160, heightMm: 90 }, k)
    expect(z.svg).toMatch(/<rect\/><g data-konstruktion="">.*<\/g><\/svg>$/)
  })

  it('kommt aus der KI-Antwort in Antwortbereich und Gitter-Material', () => {
    const a = convertAnswer({ kind: 'space', heightMm: 90, konstruktion: SSS }, createRng(1))
    expect(a.konstruktion?.punkte).toHaveLength(3)
    expect(convertAnswer({ kind: 'lines', konstruktion: SSS }, createRng(1)).konstruktion).toBeUndefined()
    const g = convertBlock({ type: 'grid', variant: 'mm', ref: 'flaeche', title: 'Fläche', heightMm: 90, konstruktion: SSS }, createRng(1), [], 'du')
    expect(g && g.type === 'grid' && g.konstruktion?.kreise).toHaveLength(2)
  })

  it('vorgegebene Figur (Material) steht dunkel auf dem Schülerblatt, die Lösung rot nur im Lösungsblatt', () => {
    const g = convertBlock(
      { type: 'grid', variant: 'karo', ref: 'fehler', title: 'Fehlerhafte Konstruktion', heightMm: 80, figur: SSS },
      createRng(1),
      [],
      'du'
    )
    expect(g && g.type === 'grid' && g.figur?.strecken).toHaveLength(3)
    const k = sanitizeKonstruktion(SSS)!
    const z = mitKonstruktion({ svg: '<svg></svg>', widthMm: 160, heightMm: 80 }, k, FIGUR_FARBE)
    expect(z.svg).toContain(`stroke="${FIGUR_FARBE}"`)
    expect(z.svg).not.toContain('#c62828')
  })

  it('bleibt gültiges SVG – als Bild im Browser und in Word (Attribut ohne Wert brach die ganze Fläche)', async () => {
    const k = sanitizeKonstruktion(SSS)!
    const g = {
      kind: 'karo',
      cellMm: 5,
      heightMm: 80,
      axes: {
        xLabel: '',
        yLabel: '',
        y2Label: '',
        xMin: 0,
        xMax: 10,
        xStep: 1,
        yMin: 0,
        yMax: 10,
        yStep: 1,
        y2Min: 0,
        y2Max: 0,
        y2Step: 0,
        showNumbers: false,
        months: false
      }
    } as unknown as GridBlock
    const z = mitKonstruktion(mitKonstruktion(gridDrawing(g, 170), k, FIGUR_FARBE), k)
    await expect(sharp(Buffer.from(z.svg)).metadata()).resolves.toMatchObject({ format: 'svg' })
    await expect(sharp(Buffer.from(konstruktionSkizze(k, 160, 80))).metadata()).resolves.toMatchObject({ format: 'svg' })
    const schueler = objekteSvg(
      [
        { id: 's', s: 0, t: 'strecke', x: 10, y: 10, x2: 200, y2: 60 },
        { id: 'b', s: 0, t: 'bogen', x: 100, y: 100, r: 80, a1: -120, a2: 70 },
        { id: 'k', s: 0, t: 'bogen', x: 300, y: 300, r: 50, a1: 0, a2: 360 }
      ],
      794,
      1123
    )
    await expect(sharp(Buffer.from(schueler)).metadata()).resolves.toMatchObject({ format: 'svg' })
  })

  it('Flächen mit Figur oder Musterkonstruktion wachsen, bis sie in Originalgröße passt (nie verkleinert, weil zu niedrig)', () => {
    // ★★★-Befund: Radien vertauscht, die Bögen ragen über C hinaus – 70 mm reichten nicht
    const x = (16 + 36 - 25) / 8
    const vertauscht = {
      ...SSS,
      punkte: [SSS.punkte[0], SSS.punkte[1], { name: 'C', x, y: Math.sqrt(36 - x * x) }],
      kreise: [
        { mitte: 'A', radius: 6, durch: 'C', text: '' },
        { mitte: 'B', radius: 5, durch: 'C', text: '' }
      ]
    }
    const g = convertBlock({ type: 'grid', variant: 'karo', ref: 'f', title: 'Figur', heightMm: 40, figur: vertauscht }, createRng(1), [], 'du')
    expect(g?.type === 'grid' && g.heightMm).toBeGreaterThan(60)
    if (g?.type !== 'grid') throw new Error('kein Gitter')
    expect(konstruktionTeile(g.figur!, { x: 0, y: 0, w: 170, h: g.heightMm }).massstab).toBe(10)
    const a = convertAnswer({ kind: 'space', heightMm: 20, konstruktion: SSS }, createRng(1))
    expect(konstruktionTeile(a.konstruktion!, { x: 0, y: 0, w: 160, h: a.heightMm }).massstab).toBe(10)
  })
})

describe('Grundseite rastet auf dem Karo ein', () => {
  // Befund ★★★ (02.12.2026): C links von A (x = −1) – die Grundseite lag zwischen zwei Karolinien
  const figur = sanitizeKonstruktion({
    punkte: [
      { name: 'A', x: 0, y: 0 },
      { name: 'B', x: 4, y: 0 },
      { name: 'C', x: -1, y: 4.899 }
    ],
    strecken: [
      { von: 'A', bis: 'B', text: '4 cm' },
      { von: 'A', bis: 'C', text: '' },
      { von: 'B', bis: 'C', text: '' }
    ],
    kreise: [
      { mitte: 'A', radius: 5, durch: 'C', text: '' },
      { mitte: 'B', radius: 7, durch: 'C', text: '' }
    ],
    winkel: []
  })!
  for (const kind of ['karo', 'mm'] as const)
    it(`${kind}: Grundseite AB liegt auf einer Gitterlinie, A auf einem Gitterpunkt`, () => {
      const block = { kind, cellMm: 5, heightMm: 79, axes: {} } as unknown as GridBlock
      const z = mitKonstruktion(gridDrawing(block, 170), figur, FIGUR_FARBE)
      const m = /<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"[^>]*stroke="#1f2937"/.exec(z.svg)!
      const zelle = kind === 'mm' ? 10 : 5
      for (const v of m.slice(1).map(Number)) {
        const rest = (((v - 0.3) % zelle) + zelle) % zelle
        expect(Math.min(rest, zelle - rest)).toBeLessThan(0.02)
      }
    })
})

describe('Grundseite außerhalb des Ursprungs', () => {
  it('rastet die erste waagerechte Strecke ein, nicht (0|0)', () => {
    const k = sanitizeKonstruktion({
      punkte: [
        { name: 'C', x: 1.3, y: 4.2 },
        { name: 'A', x: 0.37, y: 0.21 },
        { name: 'B', x: 4.37, y: 0.21 }
      ],
      strecken: [
        { von: 'A', bis: 'B', text: '' },
        { von: 'A', bis: 'C', text: '' },
        { von: 'B', bis: 'C', text: '' }
      ],
      kreise: [],
      winkel: []
    })!
    const z = mitKonstruktion(gridDrawing({ kind: 'karo', cellMm: 5, heightMm: 70, axes: {} } as unknown as GridBlock, 170), k, FIGUR_FARBE)
    const m = /<line x1="([\d.]+)" y1="([\d.]+)"[^>]*stroke="#1f2937"/.exec(z.svg)!
    for (const v of [Number(m[1]), Number(m[2])]) {
      const rest = (((v - 0.3) % 5) + 5) % 5
      expect(Math.min(rest, 5 - rest)).toBeLessThan(0.02)
    }
  })
})
