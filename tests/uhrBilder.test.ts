import { describe, expect, it } from 'vitest'
import { convertBlock } from '../src/renderer/src/modules/arbeitsblatt/generation/convert'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { TaskBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { uhrBildSvg, uhrStilBereinigt, uhrSvgFuerBlatt, zeitNormiert, UHR_ARTEN } from '../src/shared/uhrBilder'
import { ohneQuellenVorsatz } from '../src/shared/quellenVorsatz'

/*
 * Uhren für Arbeitsblätter (08.12.2026, abgestimmt): Zifferblatt, Digitaluhr, Armbanduhr (analog/digital), Wecker,
 * Bahnhofsuhr; Uhr → Uhrzeit schreiben, Zeiger einzeichnen, Digitalanzeige ausfüllen, Zuordnen über eine Uhrenreihe;
 * ohne Ziffern, 24 Stunden, Minutenhilfe; die KI wählt, die Lehrkraft stellt um.
 */
describe('Uhrenbilder', () => {
  it('jede Art zeichnet, leer ohne Zeiger, Lösung mit roten Zeigern', () => {
    for (const art of UHR_ARTEN) {
      expect(uhrBildSvg('3:15', { art }), art).toMatch(/^<svg[\s\S]*<\/svg>$/)
      expect(uhrBildSvg('', { art, leer: true }), art).toContain('zum Ausfüllen')
    }
    const leer = uhrSvgFuerBlatt('3:15', { leer: true })
    const loesung = uhrSvgFuerBlatt('3:15', { leer: true }, true)
    expect(leer).not.toContain('#c92a2a')
    expect(loesung).toContain('#c92a2a')
    expect(leer).toMatch(/width="24\.00mm"/)
  })
  it('Digitaluhr: 12 bzw. 24 Stunden; Bahnhofsuhr und „ohne Ziffern" ohne Ziffern', () => {
    // 15:45 als 12-Stunden-Anzeige 3:45 – die „1" der Stunde fehlt (keine Ziffer an erster Stelle)
    expect(uhrBildSvg('15:45', { art: 'digital' })).not.toBe(uhrBildSvg('15:45', { art: 'digital', h24: true }))
    expect(uhrBildSvg('3:15', { art: 'bahnhof' })).not.toContain('>12</text>')
    expect(uhrBildSvg('3:15', { ohneZiffern: true })).not.toContain('>12</text>')
    expect(uhrBildSvg('3:15', { hilfe: true })).toContain('quarter')
  })
  it('Stil bereinigt: nur passende Angaben', () => {
    expect(uhrStilBereinigt({ art: 'digital', hilfe: true, ohneZiffern: true, h24: true })).toEqual({ art: 'digital', h24: true })
    expect(uhrStilBereinigt({ art: 'analog', h24: true, hilfe: true })).toEqual({ hilfe: true })
    expect(uhrStilBereinigt({ art: 'quatsch' })).toEqual({})
    expect(zeitNormiert('07:05')).toBe('7:05')
    expect(zeitNormiert('25:00')).toBe('')
  })
})

describe('Arbeitsblatt: Uhren aus der KI-Antwort', () => {
  const teil = (x: Record<string, unknown>) => ({
    instruction: 'What’s the time?',
    answer: { kind: 'lines', count: 1 },
    solution: 'falsch von der KI',
    stufe: 0,
    stufeGrund: '',
    uhr: '',
    uhrArt: '',
    uhrLeer: false,
    uhrOhneZiffern: false,
    uhrHilfe: false,
    uhr24: false,
    ...x
  })
  const block = convertBlock(
    {
      type: 'task',
      instruction: 'Match the clocks.',
      operator: 'Match',
      answer: { kind: 'none' },
      parts: [
        teil({ uhr: '15:15', uhrArt: 'analog' }),
        teil({ uhr: '7:40', uhrArt: 'digital', uhr24: false }),
        teil({ uhr: '18:30', uhrArt: 'digital', uhr24: true, uhrLeer: true, instruction: 'Fill in: half past six (in the evening).' }),
        teil({ instruction: 'Ohne Uhr' })
      ],
      uhren: [
        { zeit: '7:40', art: 'digital', leer: false, ohneZiffern: false, hilfe: false, h24: false },
        { zeit: '3:15', art: 'wecker', leer: false, ohneZiffern: false, hilfe: true, h24: false }
      ]
    },
    createRng(1),
    []
  ) as TaskBlock
  it('Uhrzeit, Art und Lösung je Teilaufgabe – die Lösung rechnet die App', () => {
    expect(block.parts[0]).toMatchObject({ uhr: '3:15', solution: "B: It's quarter past three. / It's three fifteen." })
    expect(block.parts[0].uhrStil).toBeUndefined()
    expect(block.parts[1]).toMatchObject({ uhr: '7:40', uhrStil: { art: 'digital' }, solution: "A: It's twenty to eight. / It's seven forty." })
    expect(block.parts[2]).toMatchObject({ uhr: '18:30', uhrStil: { art: 'digital', leer: true, h24: true } })
    expect(block.parts[2].solution).toMatch(/^18:30 – It's half past six\./)
    expect(block.parts[3].uhr).toBeUndefined()
  })
  it('Uhrenreihe als Material – Wecker ohne Minutenhilfe (nur Zifferblatt)', () => {
    expect(block.uhren).toEqual([
      { zeit: '7:40', stil: { art: 'digital' } },
      { zeit: '3:15', stil: { art: 'wecker' } }
    ])
  })
})

it('Quellenangabe ohne doppeltes „Quelle:" auch beim Erzeugen', () => {
  expect(ohneQuellenVorsatz('Quelle: Quelle: BBC')).toBe('BBC')
})
