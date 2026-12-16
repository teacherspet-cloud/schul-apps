// Weitere Frageformate für Hörtexte (16.12.2026): Prüfung, Lösung bleibt auf dem Server, KI-Auslese.
import { describe, expect, it } from 'vitest'
import { felderAusKi, frageVollstaendig, mischung, oeffentlicheFelder, pruefeAntwort, textPasst } from '../src/shared/hoerFragen'
import { fragenOeffentlich } from '../src/server/hoertexte'
import { katalogAnfrage, katalogAus } from '../src/shared/lernvideoFragen'
import type { Kontrollfrage, Lernvideo } from '../src/shared/lernvideo'

const basis = { nachSzene: 0, frage: 'Aufgabe', optionen: [] as string[], richtig: -1 }
const rf: Kontrollfrage = {
  ...basis,
  id: 'rf1',
  art: 'rf',
  mitNicht: true,
  aussagen: [
    { text: 'A', loesung: 'r' },
    { text: 'B', loesung: 'f' },
    { text: 'C', loesung: 'n' }
  ]
}
const zu: Kontrollfrage = {
  ...basis,
  id: 'zu1',
  art: 'zuordnen',
  ziele: ['Anna', 'Tom'],
  eintraege: ['mag Tee', 'mag Kaffee', 'mag nichts'],
  zuordnung: [0, 1, -1]
}
const lu: Kontrollfrage = {
  ...basis,
  id: 'lu1',
  art: 'luecke',
  luecken: [
    { vor: 'Zug um', nach: 'Uhr', antworten: ['10', 'ten'] },
    { vor: 'Gleis', nach: '', antworten: ['platform two', 'two'] }
  ]
}
const re: Kontrollfrage = { ...basis, id: 're1', art: 'reihe', schritte: ['erst', 'dann', 'danach', 'zuletzt'] }

describe('Prüfung der neuen Formate', () => {
  it('Richtig/Falsch/Nicht gesagt je Aussage', () => {
    expect(pruefeAntwort(rf, ['r', 'f', 'n'])).toMatchObject({ richtig: true, teile: [true, true, true] })
    const p = pruefeAntwort(rf, ['r', 'r'])
    expect(p.richtig).toBe(false)
    expect(p.teile).toEqual([true, false, false])
    expect(p.aufloesung).toEqual(['r', 'f', 'n'])
  })
  it('Zuordnen inklusive „passt zu keinem“', () => {
    expect(pruefeAntwort(zu, [0, 1, -1]).richtig).toBe(true)
    expect(pruefeAntwort(zu, [1, 1, -1]).teile).toEqual([false, true, true])
  })
  it('Lücken: Groß/klein, Varianten, ein Tippfehler ab fünf Buchstaben', () => {
    expect(pruefeAntwort(lu, [' Ten ', 'Platform Two.']).richtig).toBe(true)
    expect(pruefeAntwort(lu, ['10', 'platfrom two']).richtig).toBe(true)
    expect(pruefeAntwort(lu, ['11', 'two']).teile).toEqual([false, true])
    expect(textPasst('to', ['two'])).toBe(false)
  })
  it('Reihenfolge: Indizes der gemischten Liste', () => {
    const p = mischung('re1', 4)
    expect([...p].sort()).toEqual([0, 1, 2, 3])
    expect(p).not.toEqual([0, 1, 2, 3])
    // richtige Reihenfolge in gemischten Indizes: Position des Originals 0, 1, 2, 3 in p
    const richtig = [0, 1, 2, 3].map((o) => p.indexOf(o))
    expect(pruefeAntwort(re, richtig).richtig).toBe(true)
    expect(pruefeAntwort(re, [...richtig].reverse()).richtig).toBe(false)
  })
  it('Auswahl und offen wie bisher', () => {
    const mc: Kontrollfrage = { ...basis, id: 'm', optionen: ['a', 'b'], richtig: 1 }
    expect(pruefeAntwort(mc, 1)).toMatchObject({ richtig: true, loesung: 1 })
    expect(pruefeAntwort({ ...mc, art: 'offen' }, -1).richtig).toBe(true)
  })
})

describe('Lösung bleibt auf dem Server', () => {
  it('öffentliche Felder ohne Lösung, Reihenfolge gemischt', () => {
    const o = fragenOeffentlich({ fragen: [rf, zu, lu, re, { ...basis, id: 'm', optionen: ['a', 'b'], richtig: 1, erklaerung: 'geheim' }], fragenAn: true })
    const text = JSON.stringify(o)
    expect(text).not.toMatch(/loesung|zuordnung|"antworten":\["|richtig|geheim/)
    expect(o[3].schritte).toEqual(mischung('re1', 4).map((i) => re.schritte![i]))
    expect(oeffentlicheFelder(lu).luecken?.[0]).toEqual({ vor: 'Zug um', nach: 'Uhr', antworten: [] })
  })
  it('vollständig erst mit genug Einträgen', () => {
    expect(frageVollstaendig(rf)).toBe(true)
    expect(frageVollstaendig({ ...re, schritte: ['a', 'b'] })).toBe(false)
  })
})

describe('KI-Vorschlag mit weiteren Formaten', () => {
  const v = {
    id: 'h',
    titel: 'Station',
    art: 'datei',
    thema: 'Bahnhof',
    lernziel: '',
    ziel: { fachId: 'englisch', fach: 'Englisch', jahrgang: 6, niveau: 'A2' },
    stufe: 'standard',
    sprache: 'ziel',
    sprachNiveau: 'standard',
    zielSekunden: 60,
    fragen: [],
    fragenAn: true,
    transkript: '[0:00] Anna: When does the train leave?\n[0:04] Tom: At ten from platform two.',
    herkunft: 'ki',
    erstellt: '',
    geaendert: ''
  } as unknown as Lernvideo
  it('Hörtext + gemischt: Schema und Regeln mit den gewählten Formaten', () => {
    const a = katalogAnfrage(v, { phase: 'beides', typ: 'gemischt', waehrend: 3, nach: 1, sprache: 'ziel', formate: ['rf', 'luecke'] }, 'en', 'hoertext')
    expect(JSON.stringify(a.schema)).toContain('"luecken"')
    expect(a.system).toMatch(/luecke \(Notizen ergänzen\)/)
    expect(a.system).not.toMatch(/zuordnen: bei mehreren/)
    // Video: altes Schema
    expect(JSON.stringify(katalogAnfrage(v, { phase: 'beides', typ: 'gemischt', waehrend: 3, nach: 1, sprache: 'ziel' }, 'en').schema)).not.toContain('luecken')
  })
  it('Auslese: Lücke mit Zeile, Zuordnung ab 1, Unbrauchbares weg', () => {
    const leer = {
      optionen: [],
      richtig: -1,
      erklaerung: '',
      folie: 0,
      zeit: '',
      teil: 0,
      aussagen: [],
      mitNicht: false,
      ziele: [],
      eintraege: [],
      luecken: [],
      schritte: []
    }
    const aus = katalogAus(
      {
        fragen: [
          { ...leer, phase: 'waehrend', art: 'luecke', frage: 'Notiere.', zeile: 2, luecken: [{ vor: 'Train at', nach: '', antworten: ['ten', '10'] }] },
          {
            ...leer,
            phase: 'nach',
            art: 'zuordnen',
            frage: 'Wer?',
            ziele: ['Anna', 'Tom'],
            eintraege: [
              { text: 'fragt', ziel: 1 },
              { text: 'antwortet', ziel: 2 },
              { text: 'singt', ziel: 0 }
            ]
          },
          { ...leer, phase: 'nach', art: 'reihe', frage: 'Ordne.', schritte: ['nur', 'zwei'] }
        ]
      },
      v,
      { typ: 'gemischt' }
    )
    expect(aus).toHaveLength(2)
    expect(aus[0]).toMatchObject({ art: 'luecke', luecken: [{ vor: 'Train at', antworten: ['ten', '10'] }] })
    expect(aus[0].zeit).toBeGreaterThan(4)
    expect(aus[1]).toMatchObject({ art: 'zuordnen', zuordnung: [0, 1, -1], phase: 'nach' })
    expect(
      felderAusKi('rf', {
        aussagen: [
          { text: 'x', loesung: 'n' },
          { text: 'y', loesung: 'r' }
        ],
        mitNicht: false
      })
    ).toBeNull()
  })
})
