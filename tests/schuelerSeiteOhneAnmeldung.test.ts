import { describe, expect, it } from 'vitest'
import { schuelerSeiteOhneAnmeldung } from '../src/server/http'

const u = (p: string): URL => new URL(p, 'https://schule.test')

describe('Schülerseite ohne Anmeldung (25.12.2026, Befund persönlicher Code mit IServ)', () => {
  it('„Mit Code öffnen" (/s/?code=…) geht auch mit IServ – sonst ging der Code bei der Umleitung verloren', () => {
    expect(schuelerSeiteOhneAnmeldung(u('/s/?code=ZX4QW9PL'), true)).toBe(true)
    expect(schuelerSeiteOhneAnmeldung(u('/s?code=ab12cd&von=anmelden'), true)).toBe(true)
  })
  it('mit IServ sonst weiter zur Anmeldung', () => {
    expect(schuelerSeiteOhneAnmeldung(u('/s/'), true)).toBe(false)
    expect(schuelerSeiteOhneAnmeldung(u('/s/w/AB12CD'), true)).toBe(false)
    expect(schuelerSeiteOhneAnmeldung(u('/s/?code=<x>'), true)).toBe(false)
    expect(schuelerSeiteOhneAnmeldung(u('/s/?code=ABC'), true)).toBe(false)
  })
  it('ohne IServ wie bisher', () => {
    expect(schuelerSeiteOhneAnmeldung(u('/s/'), false)).toBe(true)
    expect(schuelerSeiteOhneAnmeldung(u('/s/vt/AB12CD'), false)).toBe(true)
    expect(schuelerSeiteOhneAnmeldung(u('/s/b/123'), false)).toBe(false)
  })
})
