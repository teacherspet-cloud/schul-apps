import { describe, expect, it } from 'vitest'
import { klasseAusEingabe, passtLernende, sucheLernende } from '../src/shared/lernendeSuche'

/* Einzelne Lernende freigeben (10.12.2026): intelligente Suche über alle Schülerkonten */
const L = [
  { benutzer: 'j.oez', name: 'Jürgen Öztürk', klasse: '7b' },
  { benutzer: 'l.sch', name: 'Lea Schmidt', klasse: '7b', eigen: true },
  { benutzer: 'm.gro', name: 'Manuel Groß', klasse: '10a' },
  { benutzer: 'z.bel', name: 'Zoë Béla', klasse: '7a', eigen: true }
]

describe('Suche nach Lernenden', () => {
  it('Umlaute, Akzente, Wortanfänge, Reihenfolge egal', () => {
    for (const q of ['jürgen', 'juergen', 'jurgen', 'JÜR', 'öztürk', 'oeztuerk', 'ozturk', 'ozt jur']) expect(passtLernende(L[0], q), q).toBe(true)
    expect(passtLernende(L[2], 'gross')).toBe(true)
    expect(passtLernende(L[3], 'zoe bela')).toBe(true)
    expect(passtLernende(L[0], 'lea')).toBe(false)
    expect(passtLernende(L[0], 'rgen')).toBe(false)
  })
  it('Klasse als Suchwort, auch mit Name kombiniert; eigene Lerngruppen zuerst', () => {
    expect(sucheLernende(L, '7b').map((l) => l.benutzer)).toEqual(['l.sch', 'j.oez'])
    expect(sucheLernende(L, '7b lea').map((l) => l.benutzer)).toEqual(['l.sch'])
    // Eigene zuerst (7a vor 7b), dann die übrigen nach Klasse (7b vor 10a)
    expect(sucheLernende(L, '').map((l) => l.benutzer)).toEqual(['z.bel', 'l.sch', 'j.oez', 'm.gro'])
  })
  it('„alle aus 7b" nur bei genau einer Klasse', () => {
    expect(klasseAusEingabe(L, '7b')?.lernende.map((l) => l.benutzer)).toEqual(['j.oez', 'l.sch'])
    expect(klasseAusEingabe(L, 'Klasse 10A')?.klasse).toBe('10a')
    expect(klasseAusEingabe(L, '7')).toBeNull()
    expect(klasseAusEingabe(L, 'lea')).toBeNull()
  })
})

describe('mit IServ verbundene Gastkonten (10.12.2026)', () => {
  it('findet über den IServ-Benutzernamen, auch wenn der Gastname gekürzt ist', () => {
    const l = [{ benutzer: 'gast-x1', name: 'Jost D.', klasse: '7b', auch: 'jost.diekmann' }]
    expect(sucheLernende(l, 'jost diekmann')).toHaveLength(1)
    expect(sucheLernende(l, 'diekm')).toHaveLength(1)
    expect(sucheLernende(l, 'jost')).toHaveLength(1)
    expect(sucheLernende(l, 'meier')).toHaveLength(0)
  })
})
