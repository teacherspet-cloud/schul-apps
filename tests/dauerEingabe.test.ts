import { describe, expect, it } from 'vitest'
import { dauerAlsText, leseDauer } from '../src/renderer/src/shared/dauer'

describe('Dauer eintippen (16.12.2026, Befund „1:30 bei Hörtexten")', () => {
  it('versteht Minuten:Sekunden', () => {
    expect(leseDauer('1:30', 'min')).toBe(90)
    expect(leseDauer('0:45', 'min')).toBe(45)
    expect(leseDauer('2:05', 'sek')).toBe(125)
    expect(leseDauer('1:75', 'min')).toBeNull()
  })
  it('bloße Zahl in der Grundeinheit des Feldes, Komma und Punkt', () => {
    expect(leseDauer('1,5', 'min')).toBe(90)
    expect(leseDauer('1.5', 'min')).toBe(90)
    expect(leseDauer('2', 'min')).toBe(120)
    expect(leseDauer('90', 'sek')).toBe(90)
  })
  it('Einheiten im Text haben Vorrang', () => {
    expect(leseDauer('90 s', 'min')).toBe(90)
    expect(leseDauer('90 Sek.', 'min')).toBe(90)
    expect(leseDauer('2 min', 'sek')).toBe(120)
    expect(leseDauer('1 min 30 s', 'sek')).toBe(90)
    expect(leseDauer('1min30', 'min')).toBe(90)
  })
  it('leer = 0, Unsinn = null', () => {
    expect(leseDauer('  ', 'min')).toBe(0)
    expect(leseDauer('abc', 'min')).toBeNull()
    expect(leseDauer('1:', 'min')).toBeNull()
  })
  it('zeigt m:ss', () => {
    expect(dauerAlsText(90)).toBe('1:30')
    expect(dauerAlsText(45)).toBe('0:45')
    expect(dauerAlsText(600)).toBe('10:00')
    expect(dauerAlsText(0)).toBe('')
  })
})
