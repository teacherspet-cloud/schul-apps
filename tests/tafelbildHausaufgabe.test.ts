import { describe, expect, it } from 'vitest'
import { ohneWiederholteHausaufgabe, ueberdeckung } from '../src/renderer/src/modules/tafelbild/hausaufgabe'
import { SYSTEM_GRUNDSAETZE } from '../src/renderer/src/modules/tafelbild/regeln'
import type { TbInhalt } from '../src/renderer/src/modules/tafelbild/model'

const inhalt = (hausaufgabe: string, impuls = 'Arbeite heraus, welche Ursachen zum Ersten Weltkrieg führten.'): TbInhalt =>
  ({
    titel: 'Warum kam es zum Ersten Weltkrieg?',
    struktur: 'fluss',
    strukturGrund: '',
    impuls,
    knoten: [],
    beziehungen: [],
    merksatz: null,
    hausaufgabe,
    zeichnungen: [],
    farbLegende: [],
    schritte: [{ nr: 1, phase: 'Erarbeitung', impuls: 'Lies M1 und markiere die Bündnisse.' }]
  }) as unknown as TbInhalt

describe('Hausaufgabe am Tafelbild (10.12.2026)', () => {
  it('fällt weg, wenn sie den Arbeitsauftrag der Stunde wiederholt', () => {
    const r = ohneWiederholteHausaufgabe(inhalt('Arbeite heraus, welche Ursachen zum Ersten Weltkrieg führten.'))
    expect(r.entfernt).toBe(true)
    expect(r.inhalt.hausaufgabe).toBe('')
  })

  it('fällt weg, wenn sie eine Aufgabe des Materials wiederholt (auch leicht umformuliert)', () => {
    const material = ['A3 Erkläre mithilfe von M2, warum das Attentat von Sarajevo zur Julikrise führte.']
    const r = ohneWiederholteHausaufgabe(inhalt('Erkläre mithilfe von M2, warum das Attentat in Sarajevo die Julikrise auslöste.'), material)
    expect(r.entfernt).toBe(true)
  })

  it('bleibt, wenn sie den Inhalt vertieft oder erweitert', () => {
    const material = ['A3 Erkläre mithilfe von M2, warum das Attentat von Sarajevo zur Julikrise führte.']
    const ha = 'Verfasse einen Tagebucheintrag eines Berliner Zeitungslesers vom 1. August 1914.'
    const r = ohneWiederholteHausaufgabe(inhalt(ha), material)
    expect(r.entfernt).toBe(false)
    expect(r.inhalt.hausaufgabe).toBe(ha)
  })

  it('lange Lesetexte zählen nicht als Aufgabe', () => {
    const lesetext = Array.from({ length: 60 }, (_, i) => `Wort${i}`).join(' ') + ' Tagebucheintrag Zeitungsleser August'
    expect(ohneWiederholteHausaufgabe(inhalt('Verfasse einen Tagebucheintrag eines Zeitungslesers vom August 1914.'), [lesetext]).entfernt).toBe(false)
  })

  it('leere Hausaufgabe bleibt leer', () => {
    expect(ohneWiederholteHausaufgabe(inhalt('')).entfernt).toBe(false)
  })

  it('Überdeckung ignoriert Füllwörter und Groß/klein', () => {
    expect(ueberdeckung('Lies den Text', 'LIES DEN TEXT')).toBe(1)
  })

  it('der KI-Auftrag verlangt: keine erzwungene Hausaufgabe', () => {
    const regel = SYSTEM_GRUNDSAETZE.find((z) => z.startsWith('- HAUSAUFGABE'))
    expect(regel).toMatch(/übt, vertieft oder erweitert/)
    expect(regel).toMatch(/LEER/)
  })
})
