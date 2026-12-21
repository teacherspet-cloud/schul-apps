import { describe, expect, it } from 'vitest'
import {
  escapeBloecke,
  escapeFormPasst,
  escapeRegeln,
  escapeReihenfolge,
  tabellenArt,
  type EscapeAntwort,
  type EscapeRaetselAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { verraet, zahlenFehlen } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeBasis'
import { istFunktionsThema, stufenPruefung, umkehrPlan, type RechenItem } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeQualitaet'
import type { EscapeBlock, EscapeSetup, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

/**
 * Escape Room für JEDES Mathematikthema (18.12.2026, Praxislauf mit fünf zufälligen Themen): Pythagoras scheiterte am
 * fehlenden √, Runden verriet das Ergebnis im Text, Wahrscheinlichkeit schrieb die Rechnung in den Text, das Graph-Trio
 * bekam in Klasse 5 Exponentialterme, Stufe 4/5 wirkte nur beim Wachstumsthema.
 */
const metaVon = (topic: string, grade: number, learningGoals = ''): WorksheetMeta =>
  ({ grade, sheetType: 'uebung', schoolTypeName: 'Gymnasium', topic, learningGoals, subjectId: 'mathematik' } as unknown as WorksheetMeta)

describe('Zahlen im Text: Formelkonstanten', () => {
  it('erlaubt Zahlen, die aus der Formel kommen', () => {
    expect(zahlenFehlen(['Die Katheten sind 5 cm und 12 cm lang. Wie lang ist die Hypotenuse?'], '√(5^2 + 12^2)')).toEqual([])
    expect(zahlenFehlen(['Kreis mit Radius 7 cm: Flächeninhalt, auf ganze cm² gerundet'], 'runde(π · 7^2; 0)')).toEqual([])
    expect(zahlenFehlen(['Dreieck mit g = 8 cm und h = 5 cm: Flächeninhalt'], '8 · 5 / 2')).toEqual([])
    expect(zahlenFehlen(['Pyramide: Grundfläche 36 cm², Höhe 10 cm. Volumen?'], '1/3 · 36 · 10')).toEqual([])
    expect(zahlenFehlen(['Zweimal Blau mit je 0,2: Wahrscheinlichkeit in Prozent'], '0,2 · 0,2 · 100')).toEqual([])
    expect(zahlenFehlen(['Runde 18.462 auf Tausender.'], 'runde(18462; -3)')).toEqual([])
    expect(zahlenFehlen(['Ein Kreisausschnitt mit r = 6 cm und α = 60°: Bogenlänge auf ganze cm gerundet'], 'runde(60/360 · 2 · π · 6; 0)')).toEqual([])
    expect(zahlenFehlen(['2,5 km in m'], '2,5 · 1000')).toEqual([])
  })
  it('findet weiter fehlende Angaben (wie vorher)', () => {
    expect(zahlenFehlen(['Berechne den Bestand nach 2 Schritten.'], '200 · 1,5^2')).toEqual(['200', '1,5'])
    expect(zahlenFehlen(['Kreis: Flächeninhalt auf ganze cm² gerundet'], 'runde(π · 7^2; 0)')).toEqual(['7'])
    expect(zahlenFehlen(['Rechteck: Flächeninhalt'], '12 · 7')).toEqual(['12', '7'])
    // 1000 ohne Einheit im Text bleibt eine echte Angabe
    expect(zahlenFehlen(['Berechne 2,5 mal so viel'], '2,5 · 1000')).toEqual(['1000'])
  })
})

describe('Verrät der Text die Lösung?', () => {
  it('Ergebnis im Text (Runden, Praxislauf)', () => {
    expect(verraet('Bestimme 18.462 auf Tausender gerundet; prüfe den möglichen Wert 18.000.', 'runde(18462; -3)', 18000)).toMatch(/Ergebnis/)
    expect(verraet('Runde 18.462 auf Tausender.', 'runde(18462; -3)', 18000)).toBeNull()
  })
  it('vollständige Rechnung im Text (Wahrscheinlichkeit, Praxislauf) – ein reiner Term bleibt erlaubt', () => {
    expect(verraet('Berechne in Prozent: zweimal Blau mit je 0,2 Wahrscheinlichkeit; 0,2 · 0,2 · 100.', '0,2 · 0,2 · 100', 4)).toMatch(/Rechnung/)
    expect(verraet('50 · 3²', '50 · 3^2', 450)).toBeNull()
    expect(verraet('Berechne 3/4 von 48.', '3/4 · 48', 36)).toBeNull()
    expect(verraet('200 Zellen, +50 % je Stunde: Bestand nach 2 h', '200 · 1,5^2', 450)).toBeNull()
  })
  it('Rundung muss im Text stehen', () => {
    expect(verraet('Kreis mit Radius 7 cm: Flächeninhalt', 'runde(π · 7^2; 0)', 154)).toMatch(/gerundet/)
    expect(verraet('Kreis mit Radius 7 cm: Flächeninhalt auf ganze cm² gerundet', 'runde(π · 7^2; 0)', 154)).toBeNull()
  })
})

describe('Formen passend zum Thema', () => {
  it('Graph-Trio nur bei Funktionen und Zuordnungen', () => {
    expect(istFunktionsThema('Exponentielles Wachstum')).toBe(true)
    expect(istFunktionsThema('Lineare Funktionen')).toBe(true)
    expect(istFunktionsThema('Zuordnungen: proportional und antiproportional')).toBe(true)
    expect(istFunktionsThema('Schriftliches Multiplizieren und Dividieren')).toBe(false)
    expect(istFunktionsThema('Satz des Pythagoras')).toBe(false)
    expect(istFunktionsThema('Trigonometrie im rechtwinkligen Dreieck Sinus Kosinus Tangens')).toBe(false)
    expect(escapeFormPasst('trio', metaVon('Schriftliches Multiplizieren und Dividieren', 5))).toMatch(/Funktionen/)
    expect(escapeFormPasst('trio', metaVon('Lineare Funktionen', 8))).toBeNull()
    expect(escapeFormPasst('tabelle', metaVon('Große Zahlen und Runden', 5))).toBeNull()
    expect(escapeFormPasst('trio', undefined)).toBeNull()
  })
  it('Reihenfolge lässt unpassende Formen weg, ohne Thema wie bisher', () => {
    expect(escapeReihenfolge(['verteilt', 'trio', 'tabelle', 'fehler'], metaVon('Schriftliches Multiplizieren', 5))).toEqual(['verteilt', 'tabelle', 'fehler'])
    expect(escapeReihenfolge(['verteilt', 'trio', 'tabelle', 'fehler'])).toEqual(['verteilt', 'trio', 'tabelle', 'fehler'])
    expect(escapeReihenfolge(['verteilt', 'trio', 'tabelle', 'fehler'], metaVon('Lineare Funktionen', 8))).toEqual(['verteilt', 'trio', 'tabelle', 'fehler'])
  })
  it('Tabellen: Faktor, Zuwachs oder Regel je nach Term', () => {
    expect(tabellenArt(['50 · 2^x', '6400 · 0,5^x', '81 · (1/3)^x'])).toBe('faktor')
    expect(tabellenArt(['36 · x', '3x + 5', '420 + 135x'])).toBe('zuwachs')
    expect(tabellenArt(['x^2', '3x + 5', 'runde(π · x^2; 0)'])).toBe('regel')
  })
})

describe('KI-Auftrag ohne Wachstumsbeispiele bei anderen Themen', () => {
  const setup: EscapeSetup = { formen: ['domino', 'labyrinth', 'sortieren', 'luecken'], geschichte: '', gruppe: '2–4', stufe: 3 }
  it('anderes Thema: neutrale Beispiele, Rechner, Themenbindung, allgemeine Umkehraufgaben', () => {
    const r = escapeRegeln(metaVon('Satz des Pythagoras', 9), setup, setup.formen)
    expect(r).not.toMatch(/Bakterien|Kolonien|Sporen|200 · 1,5|50 · 3\^2|Labor, in dem sich etwas ausbreitet|Bestand nach 2 h|linear statt exponentiell/)
    expect(r).toMatch(/√\(…\) für Wurzeln/)
    expect(r).toMatch(/runde\(Wert; Stellen\)/)
    expect(r).toMatch(/Alle Rätsel üben das Thema „Satz des Pythagoras"/)
    expect(r).toMatch(/STUFE 3 – VERNETZUNG: mehrschrittige Wege, Wechsel zwischen Darstellungen/)
    expect(r).toMatch(/umkehr \(eine Ausgangsgröße ist gesucht/)
    expect(r).toMatch(/PFLICHTPLAN UMKEHRAUFGABEN.*art „umkehr"/)
    expect(r).toMatch(/GENAU die Größe, über die die Aussage etwas behauptet/)
  })
  it('Wachstumsthema: die bisherigen Beispiele und Arten bleiben', () => {
    const r = escapeRegeln(metaVon('Exponentielles Wachstum', 10), setup, setup.formen)
    expect(r).toMatch(/200 Zellen, \+50 % je Stunde/)
    expect(r).toMatch(/anfang \(Anfangswert aus Endwert/)
    expect(r).toMatch(/STUFE 3 – VERNETZUNG: mehrschrittige Wege, Wechsel zwischen Term, Tabelle, Graph und Situation/)
    expect(r).not.toMatch(/Alle Rätsel üben das Thema/)
    expect(r).toMatch(/√\(…\) für Wurzeln/)
  })
})

describe('Stufenregeln für jedes Thema', () => {
  const item = (art: RechenItem['art'], i: number): RechenItem => ({ nr: 2, marke: `A${i}`, text: `t${i}`, rechnung: `${i} + 1`, wert: i + 1, art, bezug: 0 })
  it('Stufe 4 mit nur direkten Aufgaben fällt auf, auch ohne Wachstum', () => {
    const p = stufenPruefung(
      4,
      ['sortieren', 'domino'],
      [0, 1, 2, 3, 4, 5].map((i) => item('wert', i)),
      [],
      [],
      false
    )
    expect(p.probleme.join(' ')).toMatch(/Zu viele direkte Aufgaben/)
    expect(p.probleme.join(' ')).toMatch(/mindestens 3 Umkehraufgaben/)
    expect(p.bericht.kompetenzen).toEqual([])
  })
  it('mit Umkehraufgaben erfüllt', () => {
    const items = [item('umkehr', 0), item('umkehr', 1), item('umkehr', 2), item('vergleich', 3), item('wert', 4)]
    const p = stufenPruefung(4, ['sortieren', 'domino'], items, [{ von: 1, nach: 2, wert: '5' }], [], false)
    expect(p.probleme).toEqual([])
  })
  it('Umkehrplan: allgemeine Art bei anderen Themen, Wachstumsarten beim Wachstum', () => {
    expect(new Set([...umkehrPlan(['tabelle', 'sortieren', 'domino'], 3, false).values()].flat())).toEqual(new Set(['umkehr']))
    expect([...umkehrPlan(['tabelle', 'sortieren', 'domino'], 3, true).values()].flat()).not.toContain('umkehr')
  })
})

describe('Ganzer Escape Room zum Satz des Pythagoras (Antwort wie von der KI)', () => {
  const leer: EscapeRaetselAntwort = { form: 'domino', titel: '', einleitung: 'Weiter geht es.', tipp1: 'a', tipp2: 'b', tipp3: 'c' }
  const domino: EscapeRaetselAntwort = {
    ...leer,
    form: 'domino',
    titel: 'Die Baukarten',
    loesungswort: 'GARTEN',
    karten: [
      { text: 'Katheten 3 cm und 4 cm: Hypotenuse', rechnung: '√(3^2 + 4^2)', art: 'wert' },
      { text: 'Katheten 6 cm und 8 cm: Hypotenuse', rechnung: '√(6^2 + 8^2)', art: 'wert' },
      { text: 'Hypotenuse 13 cm, Kathete 5 cm: andere Kathete', rechnung: '√(13^2 - 5^2)', art: 'umkehr' },
      { text: 'Katheten 8 cm und 15 cm: Hypotenuse', rechnung: '√(8^2 + 15^2)', art: 'wert' },
      { text: 'Hypotenuse 25 cm, Kathete 7 cm: andere Kathete', rechnung: '√(25^2 - 7^2)', art: 'umkehr' },
      { text: 'Katheten 20 cm und 21 cm: Hypotenuse', rechnung: '√(20^2 + 21^2)', art: 'wert' }
    ]
  }
  const labyrinth: EscapeRaetselAntwort = {
    ...leer,
    form: 'labyrinth',
    titel: 'Der Gang',
    taeuschAussagen: [
      { text: 'Täuschaussage A', wahr: 'wahr' },
      { text: 'Täuschaussage B', wahr: 'falsch' },
      { text: 'Täuschaussage C', wahr: 'wahr' },
      { text: 'Täuschaussage D', wahr: 'falsch' }
    ],
    aussagen: [
      { text: 'Bei Katheten von 12 m und 35 m ist die Hypotenuse 37 m lang.', wahr: 'wahr', rechnung: '√(12^2 + 35^2)', behauptet: '37', art: 'wert' },
      { text: 'Bei Katheten von 9 m und 40 m ist die Hypotenuse 49 m lang.', wahr: 'falsch', rechnung: '√(9^2 + 40^2)', behauptet: '49', art: 'wert' },
      { text: 'Die Hypotenuse liegt dem rechten Winkel gegenüber.', wahr: 'wahr', rechnung: '', behauptet: '', art: 'sonstiges' },
      { text: 'Hypotenuse 17 m, Kathete 15 m: Die andere Kathete ist 2 m lang.', wahr: 'falsch', rechnung: '√(17^2 - 15^2)', behauptet: '2', art: 'umkehr' },
      { text: 'Der Satz des Pythagoras gilt in jedem Dreieck.', wahr: 'falsch', rechnung: '', behauptet: '', art: 'sonstiges' }
    ]
  }
  const sortieren: EscapeRaetselAntwort = {
    ...leer,
    form: 'sortieren',
    titel: 'Die Leitern',
    loesungswort: 'KOFFER',
    karten: [
      { text: 'Leiter 10 m, Fuß 6 m von der Wand: Höhe an der Wand', rechnung: '√(10^2 - 6^2)', art: 'umkehr' },
      { text: 'Katheten 5 m und 12 m: Hypotenuse', rechnung: '√(5^2 + 12^2)', art: 'wert' },
      { text: 'Hypotenuse 29 m, Kathete 21 m: andere Kathete', rechnung: '√(29^2 - 21^2)', art: 'umkehr' },
      { text: 'Katheten 7 m und 24 m: Hypotenuse', rechnung: '√(7^2 + 24^2)', art: 'wert' },
      { text: 'Hypotenuse 34 m, Kathete 16 m: andere Kathete', rechnung: '√(34^2 - 16^2)', art: 'umkehr' },
      { text: 'Quadrat mit Seite 11 m: Diagonale auf ganze m gerundet', rechnung: 'runde(√(11^2 + 11^2); 0)', art: 'wert' }
    ]
  }
  const luecken: EscapeRaetselAntwort = {
    ...leer,
    form: 'luecken',
    titel: 'Das Merkbuch',
    saetze: [
      'Im rechtwinkligen Dreieck heißt die längste Seite [[Hypotenuse]].',
      'Die beiden kürzeren Seiten heißen [[Katheten]].',
      'Der Satz gilt nur im [[rechtwinkligen]] Dreieck.',
      'Die Hypotenuse liegt dem rechten [[Winkel]] gegenüber.'
    ],
    ablenker: ['Höhe', 'spitzwinkligen']
  }
  const antwort: EscapeAntwort = {
    titel: 'Die Baustelle',
    geschichte: { titel: 'Eingeschlossen im Bauwagen', text: 'Die Tür des Bauwagens fällt zu. Nur wer die Maße prüft, kommt hinaus.' },
    vorkenntnisse: 'Satz des Pythagoras',
    raetsel: [domino, labyrinth, sortieren, luecken]
  }
  const setup: EscapeSetup = { formen: ['domino', 'labyrinth', 'sortieren', 'luecken'], geschichte: '', gruppe: '2–4', stufe: 2 }

  it('baut alle Rätsel mit Codes, ohne Befund', () => {
    const g = escapeBloecke(metaVon('Satz des Pythagoras', 9), setup, antwort, 7)
    expect(g.probleme).toEqual([])
    const koepfe = g.bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel')
    expect(koepfe).toHaveLength(4)
    expect(koepfe.every((k) => k.code)).toBe(true)
  })
  it('meldet ein verratenes Ergebnis und eine Rechnung ohne Rechenweg', () => {
    const mitFehler: EscapeAntwort = {
      ...antwort,
      raetsel: [
        {
          ...domino,
          karten: [
            { text: 'Katheten 3 cm und 4 cm: Hypotenuse (prüfe 5 cm)', rechnung: '√(3^2 + 4^2)', art: 'wert' },
            ...domino.karten!.slice(1, 5),
            { text: 'Katheten 20 cm und 21 cm: Hypotenuse', rechnung: '29', art: 'wert' }
          ]
        },
        labyrinth,
        sortieren,
        luecken
      ]
    }
    const p = escapeBloecke(metaVon('Satz des Pythagoras', 9), setup, mitFehler, 7).probleme.join(' ')
    expect(p).toMatch(/„29" ist nur das Ergebnis/)
  })
})

describe('Formelkonstanten: Umfang', () => {
  it('2πr und 2 · (a + b)', () => {
    expect(zahlenFehlen(['Kreis mit r = 6 cm: Umfang auf ganze cm gerundet'], 'runde(2π · 6; 0)')).toEqual([])
    expect(zahlenFehlen(['Rechteck 12 cm × 7 cm: Umfang'], '2 · (12 + 7)')).toEqual([])
    expect(zahlenFehlen(['Rechteck: Umfang'], '2 · (12 + 7)')).toEqual(['12', '7'])
  })
})

describe('Runden ohne Hilfszahlen im Text (Praxislauf 2)', () => {
  it('die Stelle in Worten vertritt ihre Hilfszahlen', () => {
    expect(zahlenFehlen(['Bestimme die größte ganze Zahl, die auf Hunderter gerundet 5600 ergibt.'], '5600 + 49')).toEqual([])
    expect(zahlenFehlen(['Bestimme die kleinste ganze Zahl, die auf Zehner gerundet 7860 ergibt.'], '7860 - 5')).toEqual([])
    expect(zahlenFehlen(['Bestimme den Nachfolger von 2896.'], '2896 + 1')).toEqual([])
    expect(zahlenFehlen(['Bestimme die größte ganze Zahl, die gerundet 5600 ergibt.'], '5600 + 49')).toEqual(['49'])
  })
  it('keine Lösungswörter mehr (21.12.2026): die App vergibt Ziffern', () => {
    const setup: EscapeSetup = { formen: ['domino', 'sortieren', 'fehler'], geschichte: '', gruppe: '2–4', stufe: 2 }
    const r = escapeRegeln(metaVon('Brüche addieren', 6), setup, setup.formen)
    expect(r).not.toMatch(/LÖSUNGSWÖRTER|Alltagswort/)
    expect(r).toMatch(/loesungswort bleibt leer/)
  })
})
