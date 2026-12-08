import { expect, it } from 'vitest'
import { ohneQuellenVorsatz } from '../src/shared/quellenVorsatz'

// Befund der Lehrkraft 08.12.2026 (Blatt „Review of Belfast"): „Quelle: Quelle: …"
it('Quellenangabe ohne doppeltes „Quelle:"', () => {
  expect(ohneQuellenVorsatz('Quelle: The Guardian, 2021')).toBe('The Guardian, 2021')
  expect(ohneQuellenVorsatz('Source: BBC')).toBe('BBC')
  expect(ohneQuellenVorsatz('Quelle: Quelle: eigene')).toBe('eigene')
  expect(ohneQuellenVorsatz('Mark Kermode, Quelle: …')).toBe('Mark Kermode, Quelle: …')
})
