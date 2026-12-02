/**
 * Sollwerte sichtbar (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren", Aufgabe 5: „Beurteile mithilfe von M4,
 * ob die Konstruktion ein Dreieck mit den angegebenen Seitenlängen beweist" – die Maße standen nur in Aufgabe 3).
 */
import { describe, expect, it } from 'vitest'
import { checkIntegrity, sollwerteFehlen } from '../src/renderer/src/modules/arbeitsblatt/didactics/integrity'
import type { Sheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const figur = (title: string): WsBlock =>
  ({
    id: 'fk',
    type: 'grid',
    ref: 'fehlerhafte-konstruktion',
    kind: 'karo',
    title,
    caption: 'In Originalgröße gezeichnet – miss mit dem Lineal nach.',
    cellMm: 5,
    heightMm: 70,
    figur: {
      punkte: [
        { name: 'A', x: 0, y: 0 },
        { name: 'B', x: 4, y: 0 },
        { name: 'C', x: 2, y: 4.583 }
      ],
      strecken: [{ von: 'A', bis: 'B', text: '4 cm' }],
      kreise: [],
      winkel: []
    },
    // Unsichtbares zählt nicht
    konstruktion: { punkte: [], strecken: [{ von: 'A', bis: 'C', text: 'b = 5 cm' }], kreise: [], winkel: [] }
  }) as unknown as WsBlock
const aufgabe = (instruction: string): WsBlock =>
  ({ id: 'a5', type: 'task', instruction, parts: [], solution: 'Nein, der Bogen um B hat 5 cm statt 6 cm.', answer: { kind: 'lines' } }) as unknown as WsBlock
const zeichnen = aufgabe('**Zeichne** ein Dreieck mit $a=6\\,\\mathrm{cm}$, $b=5\\,\\mathrm{cm}$ und $c=4\\,\\mathrm{cm}$.')

describe('Sollwerte sichtbar', () => {
  it('meldet „angegebene Seitenlängen“, wenn sie nur in einer anderen Aufgabe stehen', () => {
    const t = aufgabe('**Beurteile** mithilfe von M{fehlerhafte-konstruktion}, ob die Konstruktion ein Dreieck mit den angegebenen Seitenlängen beweist.')
    const dok = [{ ...zeichnen, id: 'a3' }, figur('Konstruktion zum Prüfen'), t]
    expect(sollwerteFehlen(t, dok)).toHaveLength(1)
    const sheet = { id: 's', label: 'A', blocks: dok } as Sheet
    expect(checkIntegrity(sheet).some((f) => f.blockId === 'a5' && /Sollwerte/.test(f.message))).toBe(true)
  })

  it('still, wenn die Werte im Material oder in der Aufgabe stehen', () => {
    const t = aufgabe('**Beurteile** mithilfe von M{fehlerhafte-konstruktion}, ob die Konstruktion die angegebenen Seitenlängen erfüllt.')
    expect(sollwerteFehlen(t, [figur('Konstruktion zum Prüfen – Soll: $a=6\\,\\mathrm{cm}$, $b=5\\,\\mathrm{cm}$, $c=4\\,\\mathrm{cm}$'), t])).toEqual([])
    const t2 = aufgabe('**Beurteile**, ob M{fehlerhafte-konstruktion} die angegebenen Seitenlängen $a=6$ cm, $b=5$ cm und $c=4$ cm erfüllt.')
    expect(sollwerteFehlen(t2, [figur('Konstruktion zum Prüfen'), t2])).toEqual([])
  })

  it('still ohne Berufung auf Vorgaben', () => {
    expect(sollwerteFehlen(zeichnen, [zeichnen])).toEqual([])
    const t = aufgabe('**Miss** in M{fehlerhafte-konstruktion} die Seiten nach.')
    expect(sollwerteFehlen(t, [figur('Konstruktion zum Prüfen'), t])).toEqual([])
  })
})
