import { describe, expect, it } from 'vitest'
import { elternBaum, klasseVon, schuljahrVon, sonderHoch, sonderPfad, sonderTeile } from '../src/renderer/src/shared/components/explorer/explorerSonder'

/* Explorer Etappe 2 (09.12.2026): Sonderbereiche Unterrichtsreihen, Freigaben, Elternbriefe (Schuljahr › Klasse) */
describe('Elternbriefe: Schuljahr › Klasse', () => {
  it('Schuljahr wechselt im August, Klasse aus „Klasse 5a"', () => {
    expect(schuljahrVon('2026-07-31T10:00:00Z')).toBe('2025/26')
    expect(schuljahrVon('2026-08-01T10:00:00Z')).toBe('2026/27')
    expect(schuljahrVon('2099-12-01')).toBe('2099/00')
    expect(schuljahrVon('kaputt')).toBe('Ohne Datum')
    expect(klasseVon('Klasse 5a')).toBe('5a')
    expect(klasseVon('Elternbriefe')).toBe('Ohne Klasse')
  })
  it('neueste Schuljahre zuerst, Klassen natürlich sortiert, „Ohne Klasse" zuletzt', () => {
    const b = (id: string, d: string, k?: string) => ({ id, name: id, updatedAt: d, subjectLabel: k })
    const baum = elternBaum([b('a', '2025-09-01', 'Klasse 10b'), b('b', '2026-09-01', 'Klasse 5a'), b('c', '2026-10-01'), b('d', '2026-09-03', 'Klasse 5a'), b('e', '2025-10-01', 'Klasse 9a')])
    expect(baum.map((j) => j.jahr)).toEqual(['2026/27', '2025/26'])
    expect(baum[0].klassen.map((k) => k.klasse)).toEqual(['5a', 'Ohne Klasse'])
    expect(baum[0].klassen[0].briefe.map((x) => x.id)).toEqual(['d', 'b'])
    expect(baum[1].klassen.map((k) => k.klasse)).toEqual(['9a', '10b'])
  })
})

describe('Orte', () => {
  it('Teile, eine Ebene höher, Adresszeile', () => {
    expect(sonderTeile('eltern:2026/27:5a')).toEqual(['eltern', '2026/27', '5a'])
    expect(sonderHoch('eltern:2026/27:5a')).toBe('eltern:2026/27')
    expect(sonderHoch('eltern:2026/27')).toBe('eltern')
    expect(sonderHoch('eltern')).toBeNull()
    expect(sonderHoch('reihe:r1')).toBe('reihen')
    expect(sonderPfad('reihe:r1', () => 'Ökologie').map((p) => p.name)).toEqual(['Unterrichtsreihen', 'Ökologie'])
    expect(sonderPfad('eltern:2026/27:5a', () => '').map((p) => p.name)).toEqual(['Elternbriefe', 'Schuljahr 2026/27', 'Klasse 5a'])
  })
})

describe('Fachschaft (Etappe 3)', () => {
  it('Fachschaft › Fach: Teile, höher, Adresse', () => {
    expect(sonderTeile('fachschaft:mathematik')).toEqual(['fachschaft', 'mathematik'])
    expect(sonderHoch('fachschaft:mathematik')).toBe('fachschaft')
    expect(sonderHoch('fachschaft')).toBeNull()
    expect(sonderPfad('fachschaft:mathematik', () => '', () => 'Mathematik').map((p) => p.name)).toEqual(['Fachschaft', 'Mathematik'])
  })
})
