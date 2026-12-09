import { describe, expect, it } from 'vitest'
import {
  ausduennen,
  freihandSvg,
  pfadD,
  stricheBereinigt,
  stricheFuer,
  strichNahe,
  type FreihandStrich
} from '../src/renderer/src/modules/rueckmeldung/freihand'
import { blattHtml } from '../src/renderer/src/modules/rueckmeldung/blattLayout'
import type { Abgabe, Rueckmeldung } from '../src/renderer/src/modules/rueckmeldung/model/types'

/*
 * Etappe 5 (09.12.2026, abgestimmt): Freihand als eigene Ebene – je Block (mm ab der Ecke), im Druck als SVG über dem
 * Block, löschbar; zählt nicht in die Bewertung.
 */
const s = (id: string, basis: string, von: number, punkte: number[]): FreihandStrich => ({ id, basis, von, farbe: 'rot', breite: 0.6, punkte })

describe('Striche', () => {
  it('Pfad, Ausdünnen, Nähe', () => {
    expect(pfadD([0, 0, 10, 0])).toBe('M0 0L10 0')
    expect(pfadD([0, 0, 1, 1, 2, 0, 3, 1])).toBe('M0 0Q1 1 1.5 0.5Q2 0 2.5 0.5L3 1')
    expect(ausduennen([0, 0, 0.1, 0, 0.2, 0, 1, 0, 2, 0])).toEqual([0, 0, 1, 0, 2, 0])
    expect(strichNahe(s('a', 'x', 0, [10, 10, 20, 10]), 20.5, 11)).toBe(true)
    expect(strichNahe(s('a', 'x', 0, [10, 10, 20, 10]), 40, 40)).toBe(false)
  })
  it('Block-Zuordnung: gleicher Grundschlüssel; nach neuem Umbruch der passende Teil', () => {
    const alle = [s('1', 'abs-0', 0, [1, 1, 2, 2]), s('2', 'abs-0', 120, [1, 1, 2, 2]), s('3', 'scan-0', 0, [1, 1, 2, 2])]
    expect(stricheFuer(alle, 'abs-0', 0, [0]).map((x) => x.id)).toEqual(['1', '2'])
    expect(stricheFuer(alle, 'abs-0', 100, [0, 100]).map((x) => x.id)).toEqual(['2'])
    expect(stricheFuer(alle, 'scan-0', 0, [0]).map((x) => x.id)).toEqual(['3'])
  })
  it('SVG in mm, Bereinigung', () => {
    const svg = freihandSvg([s('1', 'abs-0', 0, [5, 5, 50, 20])])
    expect(svg).toMatch(/^<svg class="bl-fh" viewBox="0 0 180 23" style="width:180mm;height:23mm"/)
    expect(svg).toContain('stroke="#c62828"')
    expect(freihandSvg([])).toBe('')
    expect(stricheBereinigt([{ basis: 'x', punkte: [1, 2] }, { punkte: [1] }, 3])).toMatchObject([{ basis: 'x', farbe: 'rot', breite: 0.6 }])
  })
})

describe('Im Bogen', () => {
  const r = {
    meta: { formen: ['schriftlich'], anrede: 'du', subjectLabel: 'Deutsch', grade: 7, title: '' },
    grundlage: { titel: 'T', aufgaben: '', erwartung: '' }
  } as unknown as Rueckmeldung
  it('die Ebene steht im Block, zu dem der Strich gehört', () => {
    const a = {
      id: 'a',
      kuerzel: 'S1',
      name: '',
      dateiname: '',
      text: 'Ich finde das gut.',
      bilder: [],
      bogen: { staerken: ['x'], schritte: [], kriterien: [], freihand: [s('1', 'kopf', 0, [150, 5, 170, 15])] }
    } as unknown as Abgabe
    const html = blattHtml(r, a)
    const kopf = html.slice(html.indexOf('data-bl="kopf"'), html.indexOf('data-bl="kopf"') + 2000)
    expect(kopf).toContain('<svg class="bl-fh"')
    expect(html.match(/class="bl-fh"/g)).toHaveLength(1)
  })
})
