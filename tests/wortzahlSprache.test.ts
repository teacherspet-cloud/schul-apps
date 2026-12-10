import { describe, expect, it } from 'vitest'
import { wortzahlIstFremd, wortzahlSprache, wortzahlText, wortzahlUmschaltbar } from '../src/renderer/src/shared/kopfSprache'

describe('Wortanzahl in der Fremdsprache (10.12.2026)', () => {
  it('ohne Wahl wie die Beschriftung des Blatts', () => {
    expect(wortzahlSprache({}, 'en')).toBe('de')
    expect(wortzahlSprache({ labelLanguage: 'en' }, 'en')).toBe('en')
  })
  it('Umschalter an: Sprache des Fachs; aus: Deutsch', () => {
    expect(wortzahlSprache({ wortzahlFremd: true }, 'fr')).toBe('fr')
    expect(wortzahlText(245, wortzahlSprache({ wortzahlFremd: true }, 'en'))).toBe('245 words')
    expect(wortzahlSprache({ labelLanguage: 'en', wortzahlFremd: false }, 'en')).toBe('de')
    expect(wortzahlIstFremd({ labelLanguage: 'en' }, 'en')).toBe(true)
  })
  it('kein Umschalter ohne Fremdsprache (Geschichte, Latein ohne eigene Beschriftung)', () => {
    expect(wortzahlUmschaltbar(undefined)).toBe(false)
    expect(wortzahlUmschaltbar('la')).toBe(false)
    expect(wortzahlUmschaltbar('es')).toBe(true)
  })
})
