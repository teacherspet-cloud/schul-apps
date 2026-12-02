/**
 * Bereiche einer Aufgabe (02.12.2026, Befund der Lehrkraft: Aufgabe 3 mit Lineal und Zirkel in der Zeichenfläche M3
 * bearbeitet – das Feedback sagte „Bitte zuerst etwas eintragen").
 */
import { describe, expect, it } from 'vitest'
import { aufgabenBereiche } from '../src/renderer/src/modules/onlinetest/aufgabenBereiche'

const seiten = [
  { y: 0, h: 1100 },
  { y: 1120, h: 1100 }
]

describe('aufgabenBereiche', () => {
  it('Aufgabe bis zur nächsten auf derselben Seite', () => {
    const b = aufgabenBereiche(1, [{ nr: 1, seite: 0, y: 100 }, { nr: 2, seite: 0, y: 500 }], seiten)
    expect(b).toEqual([{ seite: 0, von: 90, bis: 490 }])
  })

  it('letzte Aufgabe der Seite: Fortsetzung auf der Folgeseite bis zur ersten Aufgabe dort', () => {
    const b = aufgabenBereiche(3, [{ nr: 3, seite: 0, y: 900 }, { nr: 4, seite: 1, y: 1120 + 400 }], seiten)
    expect(b).toEqual([
      { seite: 0, von: 890, bis: 1100 },
      { seite: 1, von: 0, bis: 390 }
    ])
  })

  it('verwiesenes Material zählt mit, auch über der Aufgabe', () => {
    const b = aufgabenBereiche(
      3,
      [
        { nr: 2, seite: 0, y: 100 },
        { nr: 3, seite: 0, y: 700, anweisung: 'Zeichne anhand von M3 ein Dreieck.' },
        { nr: 4, seite: 0, y: 900 }
      ],
      seiten,
      [
        { nr: 'M3', seite: 0, y: 300, h: 350 },
        { nr: 'M4', seite: 1, y: 1200, h: 300 }
      ]
    )
    expect(b).toContainEqual({ seite: 0, von: 296, bis: 654 })
    expect(b.some((x) => x.seite === 1)).toBe(false)
  })
})
