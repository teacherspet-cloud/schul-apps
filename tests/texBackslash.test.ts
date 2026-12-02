/**
 * Verlorene Backslashes in Formeln (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren": „a = 6, mathrmcm").
 */
import { describe, expect, it } from 'vitest'
import { heileTex, texToSvg } from '../src/renderer/src/shared/richtext/math'

describe('heileTex', () => {
  it('ergänzt fehlende Backslashes vor Befehlen', () => {
    expect(heileTex('a=6,mathrm{cm}')).toBe('a=6\\,\\mathrm{cm}')
    expect(heileTex('frac{1}{2} cdot 4')).toBe('\\frac{1}{2} \\cdot 4')
    expect(heileTex('60^circ')).toBe('60^\\circ')
  })

  it('stellt zu Steuerzeichen gewordene Befehle wieder her', () => {
    expect(heileTex('\frac{1}{2}')).toBe('\\frac{1}{2}')
    expect(heileTex('\text{cm}')).toBe('\\text{cm}')
    expect(heileTex('\beta + \right)')).toBe('\\beta + \\right)')
    expect(heileTex('a \neq b')).toBe('a \\neq b')
  })

  it('lässt richtige Formeln und Variablenfolgen unverändert', () => {
    for (const s of ['a=6\\,\\mathrm{cm}', '\\frac{a}{b}', 'pm + div', 'x_{text}', 'a\nb', '\\sqrt{2}', 'context{x}'])
      expect(heileTex(s)).toBe(s)
  })

  it('das Blatt setzt „6,mathrm{cm}“ als Einheit, nicht als Buchstaben', () => {
    expect(texToSvg('a=6,mathrm{cm}').svg).toBe(texToSvg('a=6\\,\\mathrm{cm}').svg)
  })
})
