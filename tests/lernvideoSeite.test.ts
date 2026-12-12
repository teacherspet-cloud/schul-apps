// Abspielseite /v/<kennung> (12.12.2026): das eingebettete Skript muss sich übersetzen lassen – ein Syntaxfehler legt
// sonst jede Abspielseite still (Befund: youtube() zwischen if/else geraten).
import { describe, expect, it } from 'vitest'
import { SEITEN_JS } from '../src/server/lernvideos'

describe('Abspielseite', () => {
  it('Skript ist gültiges JavaScript', () => {
    expect(() => new Function(SEITEN_JS)).not.toThrow()
  })
})
