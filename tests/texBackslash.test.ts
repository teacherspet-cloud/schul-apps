/**
 * Verlorene Backslashes in Formeln (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren": „a = 6, mathrmcm").
 */
import { describe, expect, it } from 'vitest'
import { zeichenAlsText, heileTex, texToSvg } from '../src/renderer/src/shared/richtext/math'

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
    for (const s of ['a=6\\,\\mathrm{cm}', '\\frac{a}{b}', 'pm + div', 'x_{text}', 'a\nb', '\\sqrt{2}', 'context{x}']) expect(heileTex(s)).toBe(s)
  })

  it('das Blatt setzt „6,mathrm{cm}“ als Einheit, nicht als Buchstaben', () => {
    expect(texToSvg('a=6,mathrm{cm}').svg).toBe(texToSvg('a=6\\,\\mathrm{cm}').svg)
  })
})

describe('€ in Formeln (14.12.2026, Mathe-Blatt Proportionen)', () => {
  it('setzt € außerhalb von Text als Textzeichen', () => {
    expect(zeichenAlsText('6\\,€')).toBe('6\\,\\text{€}')
    expect(zeichenAlsText('6\\,\\mathrm{€}')).toBe('6\\,\\text{€}')
    expect(zeichenAlsText('\\text{Preis in €}')).toBe('\\text{Preis in €}')
    expect(zeichenAlsText('\\frac{12\\,€}{3}')).toBe('\\frac{12\\,\\text{€}}{3}')
  })
  it('die Formel erscheint nicht mehr als roter Rohtext', () => {
    for (const t of ['6\\,€', '6\\,\\mathrm{€}', '6\\,€ \\cdot 2 = 12\\,€', '\\text{Preis: } 6\\,€', '6,mathrm{€}'])
      expect(texToSvg(t).svg).not.toContain('c62828')
  })
  it('kein Zeichen ohne Eintrag in der MathJax-Tabelle bringt den Formelsatz zum Absturz (Währungen, Lautschrift, Emojis)', () => {
    for (const z of ['€', '₹', '₽', '₿', '₺', 'ə', 'ʃ', '␣', '🪙', '£', '¥', '°', 'ä', '≤', '×']) {
      expect(texToSvg(`3\\,${z} + x`).svg, z).not.toContain('c62828')
      expect(texToSvg(`\\mathbf{5\\,${z}}`).svg, z).not.toContain('c62828')
    }
  })
  it('lässt Zeichen mit Tabelleneintrag und Textgruppen unverändert', () => {
    expect(zeichenAlsText('6\\,£ \\le 7°')).toBe('6\\,£ \\le 7°')
    expect(zeichenAlsText('\\text{a \\{ € \\}} + ₹')).toBe('\\text{a \\{ € \\}} + \\text{₹}')
    expect(zeichenAlsText('\\mathbf{€}')).toBe('\\textbf{€}')
  })
})
