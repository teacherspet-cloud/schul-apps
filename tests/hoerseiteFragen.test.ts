// Hörseite /h/<kennung> mit Fragen (12.12.2026): Skript gültig, CSP mit Hash, Fragen ohne Lösung.
import { describe, expect, it } from 'vitest'
import { abspielCsp, abspielseite, fragenOeffentlich, HOER_JS } from '../src/server/hoertexte'

describe('Hörseite mit Fragen', () => {
  it('Skript ist gültiges JavaScript', () => {
    expect(() => new Function(HOER_JS)).not.toThrow()
  })
  it('CSP erlaubt das Skript nur mit Fragen, Abruf nur zum eigenen Server', () => {
    expect(abspielCsp(false, false)).not.toContain('script-src')
    expect(abspielCsp(false, true)).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+';/)
    expect(abspielCsp(false, true)).toContain("connect-src 'self'")
    expect(abspielCsp(true, true).match(/'sha256-/g)).toHaveLength(2)
  })
  it('Seite enthält den Fragen-Teil nur mit Fragen', () => {
    const mit = abspielseite('k'.repeat(22), 'Test', '', true)
    expect(mit).toContain('id="fragen"')
    expect(mit).toContain(HOER_JS)
    const ohne = abspielseite('k'.repeat(22), 'Test')
    expect(ohne).not.toContain('<script>')
    expect(ohne).toContain('zum Material')
  })
  it('Knopf „Alle Fragen ansehen“ (16.12.2026) steht im Skript', () => {
    expect(HOER_JS).toContain('Alle Fragen ansehen')
    expect(HOER_JS).toContain('data-alle-fragen')
  })
  it('Fragen ohne Lösung und Erwartung; aus, wenn abgeschaltet', () => {
    const fragen = [
      { id: 'a', nachSzene: 0, frage: 'Wann?', optionen: ['9', '10'], richtig: 1, erklaerung: 'zehn', zeit: 3 },
      { id: 'b', nachSzene: 0, frage: 'Schreibe.', optionen: ['x'], richtig: -1, erklaerung: 'Erwartung', art: 'offen' as const, phase: 'nach' as const }
    ]
    const o = fragenOeffentlich({ fragen, fragenAn: true })
    expect(JSON.stringify(o)).not.toMatch(/richtig|erklaerung|zehn|Erwartung/)
    expect(o[1].optionen).toEqual([])
    expect(o[0].zeit).toBe(3)
    expect(fragenOeffentlich({ fragen, fragenAn: false })).toEqual([])
  })
})
