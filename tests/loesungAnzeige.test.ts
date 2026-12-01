/**
 * Lösungen ohne Dopplung (01.12.2026, Befund Gradnetz-Blatt): Lösung nur bei der Teilaufgabe, und wo sie im Antwortfeld
 * steht, nur Zusatzhinweise. Die Fälle sind dem Blatt nachgebaut.
 */
import { describe, expect, it } from 'vitest'
import { feldLoesungText, loesungsAnzeige, nachBuchstaben, nurZusatzhinweise } from '../src/renderer/src/modules/arbeitsblatt/model/loesungAnzeige'
import { emptyAnswer } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import type { Answer, TaskBlock, TaskPart } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const antwort = (kind: Answer['kind'], extra: Partial<Answer> = {}): Answer => ({ ...emptyAnswer(kind), ...extra })
const teil = (instruction: string, answer: Answer, solution: string): TaskPart => ({ id: instruction.slice(0, 6), instruction, answer, solution })
const aufgabe = (parts: TaskPart[], solution: string, answer: Answer = antwort('none'), instruction = 'Aufgabe'): TaskBlock =>
  ({ id: 't', type: 'task', instruction, operator: '', afb: 'I', socialForm: 'EA', minutes: 5, points: 0, solution, answer, parts } as unknown as TaskBlock)

describe('Lösung nur bei der Teilaufgabe', () => {
  it('der Block „a) … b) …" am Ende entfällt, die ausführlichere Fassung steht bei der Teilaufgabe', () => {
    const b = aufgabe(
      [
        teil('Nenne, wo ein Planquadrat gilt.', antwort('lines'), 'Ein Planquadrat gilt nur für einen bestimmten Plan.'),
        teil('Überprüfe die Aussage.', antwort('lines'), 'Die Aussage ist falsch.')
      ],
      'a) Ein Planquadrat gilt nur für einen bestimmten Plan. Auf dem Ozean gibt es keine Planquadrate. b) Die Aussage ist falsch. Zusatz (nicht verlangt): Mit Minuten ist die Angabe genau.'
    )
    const a = loesungsAnzeige(b)
    expect(a.aufgabe).toBe('')
    expect(a.teile[0]).toContain('Auf dem Ozean gibt es keine Planquadrate')
    expect(a.teile[1]).toContain('Zusatz (nicht verlangt)')
  })

  it('eine von Hand geänderte Teillösung wird nicht von der alten Gesamtlösung verdrängt', () => {
    const b = aufgabe(
      [teil('Nenne.', antwort('lines'), 'Meine eigene Fassung der Lehrkraft.'), teil('Erkläre.', antwort('lines'), 'x')],
      'a) Ganz etwas anderes, viel länger als die Fassung. b) y'
    )
    expect(loesungsAnzeige(b).teile[0]).toBe('Meine eigene Fassung der Lehrkraft.')
  })

  it('Übergreifendes vor „a)" bleibt, Wiederholtes und „Siehe Teilaufgaben" fallen weg', () => {
    const teile = [teil('Nenne.', antwort('lines'), 'Erste Lösung hier.'), teil('Erkläre.', antwort('lines'), 'Zweite Lösung hier.')]
    expect(loesungsAnzeige(aufgabe(teile, 'Bewertet wird die Begründung. a) Erste Lösung hier. b) Zweite Lösung hier.')).aufgabe).toBe(
      'Bewertet wird die Begründung.'
    )
    expect(loesungsAnzeige(aufgabe(teile, 'Siehe Teilaufgaben.')).aufgabe).toBe('')
  })

  it('erkennt nur eine echte Gliederung ab a)', () => {
    expect(nachBuchstaben('Breite (N oder S) und Länge')).toBeNull()
    expect(nachBuchstaben('a) eins b) zwei')?.stuecke.get(1)).toBe('zwei')
  })
})

describe('Lösung schon im Antwortfeld: nur Zusatzhinweise', () => {
  it('Lückentext 1b: Wiederholung weg, „auch umgekehrt richtig" bleibt', () => {
    const b = aufgabe(
      [
        teil(
          'Beschreibe, wie die Linien verlaufen.',
          antwort('gapText', {
            gapText:
              'Die Breitenkreise laufen von [[Westen]] nach [[Osten]].\nDie Längenhalbkreise laufen vom [[Nordpol]] zum [[Südpol]].\nZu den Polen hin werden sie [[kleiner]].'
          }),
          'Westen – Osten (auch umgekehrt richtig); Nordpol – Südpol (auch umgekehrt richtig); kleiner.'
        )
      ],
      ''
    )
    expect(loesungsAnzeige(b).teile[0]).toBe('Westen – Osten (auch umgekehrt richtig); Nordpol – Südpol (auch umgekehrt richtig).')
  })

  it('reine Wiederholungen der Lücken entfallen ganz', () => {
    const luecken = antwort('gapText', {
      gapText: 'Von 50°14′ bis 50°00′ sind es [[14]] Minuten.\nVon 50°00′ bis 49°57′ sind es [[3]] Minuten.\nZusammen sind es [[17]] Minuten.'
    })
    expect(loesungsAnzeige(aufgabe([teil('Berechne den Abstand.', luecken, '14; 3; 17.')], '')).teile[0]).toBe('')
    const orte = antwort('gapText', { gapText: 'Ort 2: 52° N, 10° [[W]]\nOrt 3: 52° [[S]], 10° [[O]]' })
    expect(loesungsAnzeige(aufgabe([teil('Ergänze.', orte, 'Ort 2: W; Ort 3: S und O.')], '')).teile[0]).toBe('')
  })

  it('Ausfülltabelle: Werte weg, Toleranz und Worauf-es-ankommt bleiben', () => {
    const tabelle = antwort('tableFill', {
      headers: ['Stadt', 'Breite', 'Länge'],
      rows: [
        ['Kairo', '30° N', ''],
        ['Sydney', '', '']
      ],
      solutionRows: [
        ['', '', '31° O'],
        ['', '34° S', '151° O']
      ]
    })
    const a = loesungsAnzeige(
      aufgabe(
        [],
        'Je nach Atlas sind Abweichungen von etwa 1–2° richtig. Kairo: 30° N, 31° O; Sydney: 34° S, 151° O. Wichtig ist jeweils der richtige Buchstabe.',
        tabelle
      )
    )
    expect(a.aufgabe).toBe('Je nach Atlas sind Abweichungen von etwa 1–2° richtig. Wichtig ist jeweils der richtige Buchstabe.')
  })

  it('Zeichenfläche mit eingetragener Lösung: Beschreibungen der Eintragung entfallen, auch bei Teilaufgaben ohne eigenes Feld', () => {
    const flaeche = antwort('diagram', {
      diagram: {
        loesung: {
          punkte: [{ x: 7, y: 7, zeichen: 'kreuz', text: 'Notposition' }],
          linien: [],
          saeulen: [],
          achsenWerte: [{ achse: 'x', wert: 0, text: '52° W' }],
          ereignisse: []
        }
      } as never
    })
    const b = aufgabe(
      [
        teil('Beschrifte die Achsen.', antwort('none'), 'Unten alle 4 Kästchen: 52° W, 51° W.'),
        teil('Trage die Notposition ein.', antwort('none'), 'Kreuz 7 Kästchen rechts von 52° W und 7 Kästchen über 40° N.'),
        teil('Trage den Fundort ein.', flaeche, 'Kreis 8 Kästchen rechts von 52° W; ein halbes Kästchen daneben ist auch richtig.')
      ],
      'a) Achsen … b) Kreuz … c) Kreis …'
    )
    const a = loesungsAnzeige(b)
    expect(a.teile).toEqual(['', '', 'ein halbes Kästchen daneben ist auch richtig.'])
    expect(a.aufgabe).toBe('')
  })

  it('ohne Lösung im Feld (Schreiblinien) bleibt der Text unverändert', () => {
    expect(loesungsAnzeige(aufgabe([], 'Die Aussage ist falsch, weil …', antwort('lines'))).aufgabe).toBe('Die Aussage ist falsch, weil …')
    expect(nurZusatzhinweise('Osten (auch „Südosten“ ist richtig).', ['Osten'])).toBe('Osten (auch „Südosten“ ist richtig).')
  })

  it('Prüfungen bekommen die eingetragene Lösung als Text', () => {
    expect(feldLoesungText(antwort('gapText', { gapText: 'von [[Westen]] nach [[Osten]]' }))).toBe('Westen Osten')
    expect(feldLoesungText(antwort('multipleChoice', { options: ['a dog', 'a cat'], correct: [1] }))).toBe('a cat')
  })
})

describe('Hinweise mit Fortsetzung', () => {
  it('„Typischer Fehler: …; Fortsetzung" bleibt ganz, „…richtig); kleiner." nicht', () => {
    expect(
      nurZusatzhinweise('Punkt bei 106′. Typischer Fehler: 52° W rechts anzuordnen; westliche Länge nimmt nach Westen, also nach links, zu.', ['52° W'], true)
    ).toBe('Typischer Fehler: 52° W rechts anzuordnen; westliche Länge nimmt nach Westen, also nach links, zu.')
    expect(nurZusatzhinweise('Nordpol – Südpol (auch umgekehrt richtig); kleiner.', ['Nordpol', 'Südpol', 'kleiner'])).toBe(
      'Nordpol – Südpol (auch umgekehrt richtig).'
    )
  })
})
