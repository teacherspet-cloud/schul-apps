import { describe, expect, it } from 'vitest'
import { aufnahmeKennung } from '../src/renderer/src/modules/arbeitsblatt/aufnahmeName'

describe('Name der Aufnahme (Kopie überschreibt nicht das Original, 22.12.2026)', () => {
  it('Original und Kopie mit gleichem Baustein bekommen verschiedene Dateien', () => {
    const original = aufnahmeKennung('0abc123', 'b-hoertext-1')
    const kopie = aufnahmeKennung('1xyz789', 'b-hoertext-1')
    expect(original).not.toBe(kopie)
    // Neu vertonen im selben Material: dieselbe Datei (QR-Adresse bleibt)
    expect(aufnahmeKennung('0abc123', 'b-hoertext-1')).toBe(original)
  })
  it('nur erlaubte Zeichen, höchstens 76, Dokumentkennung bleibt beim Kürzen', () => {
    const k = aufnahmeKennung('0abc123', `x/${'y'.repeat(120)}`)
    expect(k).toMatch(/^[A-Za-z0-9_-]{1,76}$/)
    expect(k.startsWith('0abc123-')).toBe(true)
  })
})
