import { describe, expect, it } from 'vitest'
import {
  eintragBereinigt,
  passtAuswahl,
  quellenFingerabdruck,
  schlagwortAnfrage,
  schlagwoerterAusAntwort,
  schlagwoerterAusDaten,
  schlagwoerterVon,
  swFilter,
  swSchluessel,
  verschlagwortbar,
  zaehle,
  type MedienQuelle
} from '../src/shared/schlagwoerter'

const quelle = (id: string, text = 'Tom: Hi Anna, what did you do at the weekend? Anna: I went to the cinema with my friends.'): MedienQuelle => ({
  id,
  art: 'Hörtext',
  titel: 'Weekend',
  fach: 'Englisch',
  jahrgang: 6,
  thema: '',
  lernziel: '',
  textSorte: 'Dialog',
  text
})

describe('KI-Schlagwörter (16.12.2026)', () => {
  it('Antwort: nur gelieferte ids, höchstens drei je Art, Niveau und Sprecherzahl kommen nicht von der KI', () => {
    const roh = {
      medien: [
        {
          id: 'h:a',
          thema: ['Freizeit', 'freizeit', 'Wochenende', 'Kino', 'Freunde'],
          sprachmittel: ['simple past'],
          textsorte: ['Dialog', '2 Sprecher'],
          kompetenz: ['Detailverstehen', 'A2']
        },
        { id: 'h:fremd', thema: ['x'], sprachmittel: [], textsorte: [], kompetenz: [] }
      ]
    }
    const m = schlagwoerterAusAntwort(roh, ['h:a', 'h:b'])
    expect([...m.keys()]).toEqual(['h:a'])
    const a = m.get('h:a')!
    expect(a.filter((s) => s.art === 'thema').map((s) => s.text)).toEqual(['Freizeit', 'Wochenende', 'Kino'])
    expect(a.some((s) => s.text === 'A2' || s.text === '2 Sprecher')).toBe(false)
    expect(a).toContainEqual({ art: 'sprachmittel', text: 'simple past' })
  })

  it('aus den Daten: Sprecherzahl ab zwei und GER-Niveau', () => {
    expect(schlagwoerterAusDaten({ sprecher: 2, niveau: 'a2' })).toEqual([
      { art: 'textsorte', text: '2 Sprecher' },
      { art: 'kompetenz', text: 'A2' }
    ])
    expect(schlagwoerterAusDaten({ sprecher: 1, niveau: 'Klasse 7' })).toEqual([])
  })

  it('entfernte KI-Schlagwörter bleiben weg, eigene bleiben stehen', () => {
    const e = eintragBereinigt({
      id: 'v:x',
      fp: 'f',
      ki: [
        { art: 'thema', text: 'Freizeit' },
        { art: 'thema', text: 'Kino' }
      ],
      eigene: [{ art: 'thema', text: 'Lieblingsthema' }],
      entfernt: [swSchluessel({ art: 'thema', text: 'kino' })]
    })!
    expect(schlagwoerterVon(e).map((s) => s.text)).toEqual(['Freizeit', 'Lieblingsthema'])
  })

  it('Ablage: unbekannte Arten und fremde Kennungen fallen weg, Text wird gesäubert', () => {
    expect(eintragBereinigt({ id: 'x:1' })).toBeNull()
    const e = eintragBereinigt({
      id: 'h:1',
      ki: [
        { art: 'quatsch', text: 'x' },
        { art: 'thema', text: '  #„Schule"  ' }
      ]
    })!
    expect(e.ki).toEqual([{ art: 'thema', text: 'Schule' }])
  })

  it('Fingerabdruck ändert sich mit dem Text, nicht mit dem Titel', () => {
    const a = quelle('h:a')
    expect(quellenFingerabdruck({ ...a, titel: 'Anders' })).toBe(quellenFingerabdruck(a))
    expect(quellenFingerabdruck({ ...a, text: a.text + ' More.' })).not.toBe(quellenFingerabdruck(a))
  })

  it('zu wenig Inhalt wird nicht verschlagwortet; Anfrage bündelt und nutzt das sparsame Modell', () => {
    expect(verschlagwortbar(quelle('h:a', 'kurz'))).toBe(false)
    expect(verschlagwortbar(quelle('h:a'))).toBe(true)
    const r = schlagwortAnfrage([quelle('h:a'), quelle('h:b')])
    expect(r.sparsam).toBe(true)
    expect(r.user).toContain('### id: h:a')
    expect(r.user).toContain('### id: h:b')
  })

  it('Filter: in einer Gruppe ODER, zwischen Gruppen UND; Anzahl ohne die eigene Gruppe', () => {
    const f1 = swFilter({ art: 'thema', text: 'Freizeit' })
    const f2 = swFilter({ art: 'thema', text: 'Schule' })
    const a = new Set([f1, 'fach:Englisch'])
    const b = new Set([f2, 'fach:Englisch'])
    const c = new Set([f2, 'fach:Französisch'])
    expect(passtAuswahl(a, [f1, f2])).toBe(true)
    expect(passtAuswahl(c, [f2, 'fach:Englisch'])).toBe(false)
    const n = zaehle([a, b, c], [f1])
    // Thema zählt ohne die Thema-Auswahl, Fach nur unter den Freizeit-Medien
    expect(n.get(f2)).toBe(2)
    expect(n.get('fach:Englisch')).toBe(1)
    expect(n.get('fach:Französisch')).toBeUndefined()
  })
})
