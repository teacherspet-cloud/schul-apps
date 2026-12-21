import { describe, expect, it } from 'vitest'
import type { Reihe } from '../src/shared/reihe'
import { reiheKontext, reiheZeile } from '../src/renderer/src/modules/arbeitsblatt/generation/reiheKontext'
import { reiheFuerGruppe } from '../src/renderer/src/modules/arbeitsblatt/steps/ReiheWahl'

const schritt = (titel: string, stunde?: number) => ({ id: titel, titel, lernziele: [], rolle: 'pflicht', ...(stunde !== undefined ? { stunde } : {}) })
const reihe = (extra: Partial<Reihe> = {}): Reihe =>
  ({
    id: 'r1',
    titel: 'Julikrise 1914',
    fachId: 'geschichte',
    fachLabel: 'Geschichte',
    stateId: 'NI',
    schoolTypeId: 'gym',
    grade: 9,
    oberthema: 'Erster Weltkrieg',
    lernziele: [{ text: 'die Verantwortung für den Kriegsausbruch beurteilen', ichKann: '' }],
    schritte: [schritt('Bündnissysteme', 0), schritt('Attentat von Sarajevo', 1), schritt('Blankoscheck', 2), schritt('Kriegserklärungen', 3)],
    stunden: ['einzel', 'einzel', 'einzel', 'einzel'],
    // Montag und Donnerstag ab Mo 2.11.2026 (ohne Kalenderdaten ist jeder Wochentag Schultag): 2.11., 5.11., 9.11., 12.11.
    stundenTermine: { beginn: '2026-11-02', tage: [1, 4] },
    ...extra
  } as unknown as Reihe)

describe('Unterrichtsreihe im Arbeitsblatt (21.12.2026)', () => {
  it('Stelle nach Datum: Behandeltes, diese Stunde, Späteres', () => {
    const k = reiheKontext(reihe({ verlauf: { '2': { ziel: 'Rolle des Deutschen Reichs klären', phasen: [] } } }), '2026-11-08')
    expect(k).toContain('Reihe „Julikrise 1914" (Oberthema: Erster Weltkrieg)')
    expect(k).toContain('- die Verantwortung für den Kriegsausbruch beurteilen')
    expect(k).toMatch(/Bisher in der Reihe behandelt[^\n]*\n- Bündnissysteme\n- Attentat von Sarajevo/)
    expect(k).toContain('Diese Stunde (3. von 4, 2026-11-09): Stundenziel „Rolle des Deutschen Reichs klären". Geplant: Blankoscheck')
    expect(k).toMatch(/Danach geplant \(NICHT vorwegnehmen\):\n- Kriegserklärungen/)
  })
  it('nach der letzten Stunde: sichern; vor der ersten bzw. ohne Termine: alle Schritte in Reihenfolge', () => {
    expect(reiheKontext(reihe(), '2026-12-01')).toContain('Die geplanten Stunden der Reihe sind vorbei')
    expect(reiheKontext(reihe(), '2026-10-01')).toContain('Die Reihe beginnt erst')
    const ohne = reiheKontext(reihe({ stundenTermine: undefined }), '2026-11-08')
    expect(ohne).toContain('1. Bündnissysteme\n2. Attentat von Sarajevo')
    expect(ohne).not.toContain('beginnt erst')
  })
  it('Zeile für die KI nur mit Reihe', () => {
    expect(reiheZeile({})).toBe('')
    expect(reiheZeile({ reihe: { id: 'r1', titel: 'x', kontext: 'Reihe „x"' } })).toMatch(/^UNTERRICHTSREIHE.*\nReihe „x"$/s)
  })
  it('Vorauswahl: Reihe des Fachs zur Lerngruppe, zuletzt geändert zuerst', () => {
    const k = (id: string, fachId: string, lerngruppen: string[], geaendert: string) => ({ id, titel: id, fachId, lerngruppen, schritte: 3, geaendert })
    const liste = [k('alt', 'geschichte', ['g9c'], '2026-10-01'), k('neu', 'geschichte', ['g9c'], '2026-12-01'), k('andere', 'deutsch', ['g9c'], '2026-12-20')]
    expect(reiheFuerGruppe(liste, 'geschichte', 'g9c')?.id).toBe('neu')
    expect(reiheFuerGruppe(liste, 'geschichte', 'g8a')).toBeNull()
    expect(reiheFuerGruppe(liste, 'geschichte', undefined)).toBeNull()
  })
})
