/**
 * Musterlösung IN der Zeichenfläche (01.12.2026, Befund Gradnetz-Blatt „Titanic"): Im Lösungsblatt stand nur Text,
 * Kreuz, Kreis und Achsenwerte fehlten. Jetzt liefert die KI `diagram.loesung` in Achsenwerten, die App zeichnet sie rot.
 */
import { mkdirSync, writeFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import { sanitizeDiagram } from '../src/renderer/src/modules/arbeitsblatt/model/diagram'
import { LOESUNG_ROT, diagramDrawing } from '../src/renderer/src/modules/arbeitsblatt/render/diagramSvg'
import { convertAnswer } from '../src/renderer/src/modules/arbeitsblatt/generation/convert'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'

const LEER = { punkte: [], linien: [], saeulen: [], achsenWerte: [], ereignisse: [] }

// So kam die Fläche der Wrack-Aufgabe vom Server: 16 × 12 Kästchen à 15′, ohne Zahlen an den Achsen
const titanic = {
  kind: 'koordinaten',
  heightMm: 70,
  axes: {
    xLabel: 'westliche Länge (1 Kästchen = 15′)',
    yLabel: 'nördliche Breite (1 Kästchen = 15′)',
    xMin: 0,
    xMax: 16,
    xStep: 1,
    yMin: 0,
    yMax: 12,
    yStep: 1,
    showNumbers: false
  },
  loesung: {
    ...LEER,
    punkte: [
      { x: 7, y: 7, z: 0, zeichen: 'kreuz', text: 'Notposition' },
      { x: 8, y: 7, z: 0, zeichen: 'kreis', text: 'Wrack' }
    ],
    achsenWerte: [
      { achse: 'x', wert: 0, text: '52° W' },
      { achse: 'x', wert: 4, text: '51° W' },
      { achse: 'y', wert: 0, text: '40° N' },
      { achse: 'y', wert: 4, text: '41° N' }
    ]
  }
}

const kreuzLinien = (svg: string): number => (svg.match(new RegExp(`<line[^>]*stroke="${LOESUNG_ROT}"`, 'g')) ?? []).length

describe('Musterlösung der Zeichenfläche', () => {
  it('kommt durch die Umwandlung der KI-Antwort und die Bereinigung', () => {
    const a = convertAnswer({ kind: 'diagram', diagram: titanic }, createRng(1))
    expect(a.diagram?.loesung?.punkte).toHaveLength(2)
    expect(a.diagram?.loesung?.punkte[0]).toMatchObject({ x: 7, y: 7, zeichen: 'kreuz', text: 'Notposition' })
    expect(a.diagram?.loesung?.punkte[0].z).toBeUndefined()
    expect(a.diagram?.loesung?.achsenWerte).toHaveLength(4)
  })

  it('leere Lösung fällt weg, Unlesbares wird aussortiert', () => {
    expect(sanitizeDiagram({ ...titanic, loesung: LEER } as never).loesung).toBeUndefined()
    const d = sanitizeDiagram({
      ...titanic,
      loesung: {
        ...LEER,
        punkte: [
          { x: 'a', y: 1 },
          { x: '2,5', y: 1, zeichen: 'quatsch' }
        ],
        linien: [{ punkte: [{ x: 1, y: 1 }] }]
      }
    } as never)
    expect(d.loesung?.punkte).toEqual([{ x: 2.5, y: 1, zeichen: 'punkt', text: '' }])
    expect(d.loesung?.linien).toEqual([])
  })

  it('steht nur im Lösungsblatt in der Fläche – rot, an der richtigen Stelle', () => {
    const spec = sanitizeDiagram(titanic as never)
    const schueler = diagramDrawing(spec, 160)
    const loesung = diagramDrawing(spec, 160, { loesung: true })
    expect(schueler.svg).not.toContain(LOESUNG_ROT)
    expect(loesung.svg).toContain(LOESUNG_ROT)
    expect(loesung.svg).toContain('Notposition')
    expect(loesung.svg).toContain('52° W')
    // Maße bleiben gleich – die Lösung liegt in derselben Fläche
    expect(loesung.widthMm).toBe(schueler.widthMm)
    expect(loesung.heightMm).toBe(schueler.heightMm)
    // Kreuz (2 Linien) + 4 Achsenmarken, Kreis als circle
    expect(kreuzLinien(loesung.svg)).toBe(6)
    expect(loesung.svg).toMatch(new RegExp(`<circle[^>]*fill="none" stroke="${LOESUNG_ROT}"`))
    // Kreuz bei x = 7 Kästchen: Mitte = linker Rand + 7/16 der Breite
    const f = loesung.frame
    const mitte = f.left + (7 / 16) * f.width
    const m = new RegExp(`<line x1="([\\d.]+)" y1="[\\d.]+" x2="([\\d.]+)"[^>]*stroke="${LOESUNG_ROT}"`).exec(loesung.svg)!
    expect((Number(m[1]) + Number(m[2])) / 2).toBeCloseTo(mitte, 1)
  })

  it('Beschriftungen nebeneinanderliegender Punkte überdecken sich nicht', () => {
    const svg = diagramDrawing(sanitizeDiagram(titanic as never), 160, { loesung: true }).svg
    const texte = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*text-anchor="(\w+)"[^>]*>(Notposition|Wrack)</g)].map((m) => ({
      x: Number(m[1]),
      y: Number(m[2]),
      anchor: m[3],
      w: m[4].length * 2.8 * 0.55
    }))
    expect(texte).toHaveLength(2)
    const box = (t: (typeof texte)[number]): number[] => {
      const x0 = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - t.w : t.x - t.w / 2
      return [x0, x0 + t.w, t.y - 2.8, t.y + 0.6]
    }
    const [a, b] = texte.map(box)
    const ueber = a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2]
    expect(ueber).toBe(false)
  })

  it('zeichnet Graph, Klima-Säulen und Zeitleisten-Ereignisse', () => {
    const graph = diagramDrawing(
      sanitizeDiagram({
        kind: 'koordinaten',
        axes: { xMin: -3, xMax: 3, xStep: 1, yMin: 0, yMax: 9, yStep: 1, showNumbers: true },
        loesung: { ...LEER, linien: [{ punkte: [-3, -2, -1, 0, 1, 2, 3].map((x) => ({ x, y: x * x, z: 0 })), text: 'y = x²', glatt: true }] }
      } as never),
      160,
      { loesung: true }
    )
    expect(graph.svg).toMatch(new RegExp(`<path d="M [\\d.]+ [\\d.]+ C[^"]*" fill="none" stroke="${LOESUNG_ROT}"`))

    const klima = diagramDrawing(
      sanitizeDiagram({
        kind: 'klima',
        loesung: {
          ...LEER,
          saeulen: Array.from({ length: 12 }, (_, i) => ({ x: i + 1, y: 40 + i * 5 })),
          linien: [{ punkte: Array.from({ length: 12 }, (_, i) => ({ x: i + 1, y: 2 + i, z: 0 })), text: '', glatt: false }]
        }
      } as never),
      160,
      { loesung: true }
    )
    expect((klima.svg.match(new RegExp(`<rect[^>]*fill="${LOESUNG_ROT}"`, 'g')) ?? []).length).toBe(12)

    const zeit = diagramDrawing(
      sanitizeDiagram({
        kind: 'zeitleiste',
        timeline: { unit: 'year', from: '1910', to: '1920', step: 1, events: [{ date: '1914', text: 'Kriegsbeginn' }] },
        loesung: { ...LEER, ereignisse: [{ date: '1918-11-11', text: 'Waffenstillstand', strand: 0, level: -1 }] }
      } as never),
      160,
      { loesung: true }
    )
    expect(zeit.svg).toMatch(new RegExp(`fill="${LOESUNG_ROT}"[^>]*>Waffenstillstand<`))
    expect(zeit.svg).not.toMatch(new RegExp(`fill="${LOESUNG_ROT}"[^>]*>Kriegsbeginn<`))

    mkdirSync('test-results', { recursive: true })
    const titanicSvg = diagramDrawing(sanitizeDiagram(titanic as never), 160, { loesung: true }).svg
    writeFileSync(
      'test-results/diagramm-loesung.html',
      `<!doctype html><meta charset="utf-8"><body style="padding:10mm">${[titanicSvg, graph.svg, klima.svg, zeit.svg].join('<br><br>')}</body>`
    )
  })
})
