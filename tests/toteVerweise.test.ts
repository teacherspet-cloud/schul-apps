/**
 * Tote Materialkennungen (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren"): Der Lernzielkasten zeigte
 * „M{fehlerhafte-konstruktion}" (kein solches Material) und ★★★ „M{konstruktionsdaten}" (die Fläche hieß dort
 * „konstruktionsflaeche"). Geprüft wurden nur Aufgaben; jetzt jeder Baustein, und die Erzeugung bereinigt ohne KI.
 */
import { describe, expect, it } from 'vitest'
import { checkIntegrity, toteVerweiseBereinigen } from '../src/renderer/src/modules/arbeitsblatt/didactics/integrity'
import { mitBereinigtenVerweisen } from '../src/renderer/src/modules/arbeitsblatt/generation/generate'
import type { Sheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const ziele = (goals: string[]): WsBlock => ({ id: 'lz', type: 'learningGoals', title: 'Lernziele', goals } as unknown as WsBlock)
const flaeche = (ref: string): WsBlock =>
  ({
    id: 'g1',
    type: 'grid',
    ref,
    kind: 'mm',
    title: 'Konstruktionsfläche',
    caption: '',
    cellMm: 1,
    heightMm: 90,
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
  } as unknown as WsBlock)
const text = (ref: string, body: string): WsBlock => ({ id: `t-${ref}`, type: 'text', ref, title: '', body } as unknown as WsBlock)
const blatt = (blocks: WsBlock[]): Sheet => ({ id: 's', label: 'A', blocks } as Sheet)

describe('tote Materialkennungen', () => {
  const vorher = blatt([
    ziele([
      'Ich kann anhand von M{seitenlaengen} untersuchen, welche Seitenlängen ein Dreieck ermöglichen.',
      'Ich kann anhand von M{konstruktionsdaten} ein Dreieck als SSS-Konstruktion zeichnen.',
      'Ich kann mithilfe von M{fehlerhafte-konstruktion} beurteilen, ob eine Konstruktion stimmt.'
    ]),
    text('seitenlaengen', 'Satz A: 4 cm, 5 cm, 6 cm (vgl. M{fehlerhafte-konstruktion}).'),
    flaeche('konstruktionsflaeche')
  ])

  it('meldet tote Kennungen auch außerhalb von Aufgaben (Lernziele, Materialtexte)', () => {
    const befunde = checkIntegrity(vorher)
    expect(befunde.map((f) => f.blockId)).toEqual(expect.arrayContaining(['lz', 't-seitenlaengen']))
    expect(befunde.filter((f) => f.blockId === 'lz').map((f) => f.message)).toEqual([
      expect.stringMatching(/^Der Baustein verweist auf „M\{konstruktionsdaten\}“/),
      expect.stringMatching(/^Der Baustein verweist auf „M\{fehlerhafte-konstruktion\}“/)
    ])
  })

  it('löst eindeutig Gemeintes auf und entfernt Erfundenes samt Wendung', () => {
    const { sheet, bereinigt } = toteVerweiseBereinigen(vorher)
    const lz = sheet.blocks[0] as unknown as { goals: string[] }
    expect(lz.goals[0]).toContain('M{seitenlaengen}')
    expect(lz.goals[1]).toBe('Ich kann anhand von M{konstruktionsflaeche} ein Dreieck als SSS-Konstruktion zeichnen.')
    expect(lz.goals[2]).toBe('Ich kann beurteilen, ob eine Konstruktion stimmt.')
    expect((sheet.blocks[1] as unknown as { body: string }).body).toBe('Satz A: 4 cm, 5 cm, 6 cm.')
    expect(bereinigt).toHaveLength(2)
    expect(checkIntegrity(sheet)).toEqual([])
  })

  it('fasst nichts an, was in Ordnung ist, und lässt Hinweise unberührt', () => {
    const gut = blatt([ziele(['Ich kann mit M{seitenlaengen} arbeiten.']), text('seitenlaengen', 'x')])
    expect(toteVerweiseBereinigen(gut).sheet).toBe(gut)
    const mitHinweis = blatt([{ ...ziele(['ok']), warnings: ['[Nachgebessert] … „M{weg}“ …'] } as WsBlock, text('a', 'x')])
    expect(toteVerweiseBereinigen(mitHinweis).sheet).toBe(mitHinweis)
  })

  it('Mehrdeutiges wird nicht geraten, sondern entfernt', () => {
    const zwei = blatt([ziele(['Zeichne in M{konstruktion} ein Dreieck.']), flaeche('konstruktion-a'), { ...flaeche('konstruktion-b'), id: 'g2' } as WsBlock])
    expect((toteVerweiseBereinigen(zwei).sheet.blocks[0] as unknown as { goals: string[] }).goals[0]).toBe('Zeichne ein Dreieck.')
  })

  it('englische Wendungen und Vermerk für die Lehrkraft', () => {
    const en = blatt([ziele(['I can write a review based on M{film}.']), text('notes', 'x')])
    const neu = mitBereinigtenVerweisen(en)
    expect((neu.blocks[0] as unknown as { goals: string[] }).goals[0]).toBe('I can write a review.')
    expect(neu.blocks[0].warnings?.[0]).toMatch(/^\[Nachgebessert\] Verweise ohne passendes Material: „M\{film\}“ entfernt/)
  })
})
