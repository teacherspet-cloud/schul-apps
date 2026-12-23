import { describe, expect, it } from 'vitest'
import {
  escapeBloecke,
  escapeFormPasst,
  escapeKette,
  escapeMoeglich,
  escapeRegeln,
  escapeReihenfolge,
  standardEscape
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import {
  baueTextfehler,
  baueTextlabyrinth,
  baueZeitstrahl,
  baueZuordnung,
  jahrAus,
  quellenZeile,
  verteiltGeschichte,
  type FachRaetselAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeFach'
import { baueVerteilt } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeGezeichnet'
import { ablenkerHinweis } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeAblenker'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { EscapeBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = (subjectId: string, grade: number, topic: string): WorksheetMeta =>
  ({
    subjectId,
    subjectLabel: subjectId,
    grade,
    topic,
    learningGoals: '',
    priorKnowledge: '',
    sheetType: 'uebung',
    schoolTypeName: 'Gymnasium'
  } as unknown as WorksheetMeta)

const LESETEXT =
  'Last summer Tom visited his aunt in Brighton for two weeks. Every morning they walked along the beach with her old dog Max. On the first Sunday it rained all day, so they went to the aquarium instead. Tom liked the sharks best, but his aunt preferred the colourful little fish. In the second week Tom learned to sail with a local club. He fell into the water twice, but he did not give up. On his last evening his aunt made fish and chips, and Tom promised to come back next year. He took the train home on Saturday morning.'

const EN_ANTWORT = {
  titel: 'Escape from the Museum',
  geschichte: {
    titel: 'Locked in',
    text: 'You stayed too long in the city museum. Now the doors are closed and the guard has gone home. A note on the wall says: only clever visitors find the way out.'
  },
  vorkenntnisse: 'simple past, present perfect',
  raetsel: [
    {
      form: 'zuordnung',
      titel: 'The word cards',
      einleitung: 'The first door has strange cards.',
      tipp1: 'Read the definitions carefully.',
      tipp2: 'A museum guard looks after things.',
      tipp3: 'START → museum guard',
      afb: 'I',
      loesungswort: 'TIGER',
      paare: [
        { frage: 'a person who looks after a museum', antwort: 'guard' },
        { frage: 'a very old object', antwort: 'antique' },
        { frage: 'a picture made with paint', antwort: 'painting' },
        { frage: 'the room where you buy tickets', antwort: 'entrance hall' },
        { frage: 'a person who visits a place', antwort: 'visitor' }
      ]
    },
    {
      form: 'grammatik',
      titel: 'The broken sign',
      einleitung: 'Somebody wrote on the sign.',
      tipp1: 'Look for signal words.',
      tipp2: 'yesterday → simple past',
      tipp3: 'Sentence 1: went',
      afb: 'II',
      saetze: [
        'Yesterday we [[went]] to the museum.',
        'She [[has lived]] in London since 2019.',
        'Look! The guard [[is closing]] the door.',
        'Last year Tom [[visited]] Brighton.',
        'I [[have never seen]] a real mummy.'
      ],
      ablenker: ['goed', 'have lived', 'closes']
    },
    {
      form: 'textlabyrinth',
      titel: 'The holiday letter',
      einleitung: 'A letter lies on the desk.',
      tipp1: 'Find the sentence in the text.',
      tipp2: 'Look at what happened on Sunday.',
      tipp3: 'Statement 1 is true.',
      afb: 'II',
      quelle: { text: LESETEXT, art: 'lesetext', herkunft: '' },
      taeuschAussagen: [
        { text: 'Täuschaussage A', wahr: 'wahr' },
        { text: 'Täuschaussage B', wahr: 'falsch' },
        { text: 'Täuschaussage C', wahr: 'wahr' },
        { text: 'Täuschaussage D', wahr: 'falsch' }
      ],
      aussagen: [
        { text: 'Tom stayed in Brighton for two weeks.', wahr: 'wahr', beleg: 'visited his aunt in Brighton for two weeks' },
        { text: 'On the first Sunday the sun was shining.', wahr: 'falsch', beleg: 'On the first Sunday it rained all day' },
        { text: 'Tom liked the sharks best.', wahr: 'wahr', beleg: 'Tom liked the sharks best' },
        { text: 'Tom never fell into the water.', wahr: 'falsch', beleg: 'He fell into the water twice' },
        { text: 'Tom went home by train.', wahr: 'wahr', beleg: 'He took the train home on Saturday morning' }
      ]
    },
    {
      form: 'textfehler',
      titel: 'The guard’s email',
      einleitung: 'The last door needs a corrected email.',
      tipp1: 'Check the verb forms.',
      tipp2: 'One mistake is in a past tense form.',
      tipp3: 'Line 2 has a mistake.',
      afb: 'II',
      textzeilen: [
        'Dear Ms Brown,',
        'yesterday I goed to the museum with my class.',
        'We saw many old paintings and a real mummy.',
        'The guide was very friendly and helpful.',
        'He have worked there for twenty years.',
        'After the tour we bought postcards in the shop.',
        'I like the Egyptian room more good than the others.',
        'Best wishes, Tom'
      ],
      fehlerliste: [
        { zeile: '2', falsch: 'goed', richtig: 'went', erklaerung: 'unregelmäßiges Verb' },
        { zeile: '5', falsch: 'have worked', richtig: 'has worked', erklaerung: '3. Person Singular' },
        { zeile: '7', falsch: 'more good', richtig: 'better', erklaerung: 'unregelmäßige Steigerung' }
      ]
    }
  ],
  teacherNote: 'Auf Signalwörter achten.'
}

describe('Escape Room Englisch/Geschichte: Fach und Formen', () => {
  it('Escape Room in Mathematik, Englisch und Geschichte möglich, anderswo nicht', () => {
    expect(escapeMoeglich('mathematik')).toBe(true)
    expect(escapeMoeglich('englisch')).toBe(true)
    expect(escapeMoeglich('geschichte')).toBe(true)
    expect(escapeMoeglich('biologie')).toBe(false)
  })
  it('Formen je Fach: Mathe-Formen nicht in Englisch, Fachformen nicht in Mathe', () => {
    expect(escapeFormPasst('tabelle', meta('englisch', 8, 'Museum'))).toBeTruthy()
    expect(escapeFormPasst('grammatik', meta('englisch', 8, 'Museum'))).toBeNull()
    expect(escapeFormPasst('zeitstrahl', meta('englisch', 8, 'Museum'))).toBeTruthy()
    expect(escapeFormPasst('zeitstrahl', meta('geschichte', 8, 'Reformation'))).toBeNull()
    expect(escapeFormPasst('grammatik', meta('mathematik', 8, 'Brüche'))).toBeTruthy()
    expect(escapeFormPasst('verteilt', meta('geschichte', 8, 'Reformation'))).toBeNull()
  })
  it('Reihenfolge: nur Zahlencodes (21.12.2026); leere Wahl → Grundeinstellung des Fachs', () => {
    expect(escapeReihenfolge(['zuordnung'], meta('englisch', 7, 'x'))).toEqual(['zuordnung'])
    expect(escapeReihenfolge(['tabelle'], meta('geschichte', 9, 'x'))).toEqual(standardEscape('geschichte').formen)
    expect(standardEscape('mathematik').formen).toContain('tabelle')
  })
  it('KI-Auftrag Englisch: ab Jg. 7 alles Englisch, Jg. 5/6 Regeln Deutsch', () => {
    const r7 = escapeRegeln(meta('englisch', 7, 'Holidays'), standardEscape('englisch'), ['zuordnung', 'textfehler'])
    expect(r7).toMatch(/auf ENGLISCH/)
    const r5 = escapeRegeln(meta('englisch', 5, 'My family'), standardEscape('englisch'), ['zuordnung', 'textfehler'])
    expect(r5).toMatch(/auf DEUTSCH \(Klasse 5\/6\)/)
    expect(r5).not.toMatch(/RECHNUNGEN|Wachstum/)
  })
  it('KI-Auftrag Geschichte: nachempfundene Quellen, keine Verharmlosung, eigene Quellen haben Vorrang', () => {
    const r = escapeRegeln(meta('geschichte', 8, 'Reformation'), { ...standardEscape('geschichte'), quellen: 'Luther, 95 Thesen (1517): …' }, [
      'zeitstrahl',
      'textlabyrinth'
    ])
    expect(r).toMatch(/nachempfunden/)
    expect(r).toMatch(/verharmlosende/)
    expect(r).toMatch(/QUELLEN DER LEHRKRAFT/)
  })
})

describe('Escape Room Englisch: ganzer Raum', () => {
  const m = meta('englisch', 8, 'Museum visit')
  const setup = { ...standardEscape('englisch'), formen: ['zuordnung', 'grammatik', 'textlabyrinth', 'textfehler'] as never }
  const g = escapeBloecke(m, setup, EN_ANTWORT as never, 7)
  it('baut ohne Befund, Codes vom Programm', () => {
    expect(g.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    const kette = escapeKette(g.bloecke).glieder
    expect(kette.map((x) => x.code)).toHaveLength(4)
    expect(kette[0].code).toMatch(/^[1-9]\d{4}$/)
    // Stufe 3 verlangt einen Bezug, die KI lieferte keinen: die App ergänzt ihn im letzten Rätsel (23.12.2026) – aus 257 wird
    // 257 + Ziffer je Stelle, nur die Einerstelle zählt
    expect(kette[3].code).toMatch(/^[1-9]\d{2}$/)
    expect(kette[3].code).not.toBe('257')
    const d = (Number(kette[3].code[0]) - 2 + 10) % 10
    expect(kette[3].code).toBe([2, 5, 7].map((z) => (z + d) % 10).join(''))
    const kopf4 = g.bloecke.find((b) => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === 4) as EscapeBlock
    expect(kopf4.text).toMatch(/Before you enter it: add the \w+ digit of the code from puzzle [123] to every digit of your code; only the last digit counts/)
    // der Wert der Ziffer steht nicht im Text
    expect(kopf4.text).not.toMatch(new RegExp(`add ${d} `))
    expect(g.probleme.join(' ')).not.toMatch(/verlangt einen Bezug/)
    expect(kette.every((x) => x.en)).toBe(true)
  })
  it('Jg. 8: Spielregeln, Schritte und Hilfekarten-Titel auf Englisch', () => {
    const ein = g.bloecke[0] as EscapeBlock
    expect(ein.en).toBe(true)
    expect(ein.text).toMatch(/How to get out/)
    const kopf = g.bloecke.find((b) => b.type === 'escape' && b.rolle === 'raetsel') as EscapeBlock
    expect(kopf.text).toMatch(/Cut out the domino cards/)
    const hilfe = g.bloecke.find((b) => b.type === 'scaffold') as { title: string }
    expect(hilfe.title).toMatch(/^Puzzle 1/)
  })
  it('Labyrinth trägt true/false, Lesetext steht davor', () => {
    const mat = g.bloecke.find((b) => b.type === 'escape' && b.rolle === 'material' && b.material?.art === 'labyrinth') as EscapeBlock
    expect(mat.material?.art === 'labyrinth' && mat.material.tueren).toEqual({ wahr: 'true', falsch: 'false' })
    expect(g.bloecke.some((b) => b.type === 'text' && b.body === LESETEXT)).toBe(true)
    // 22.12.2026: der Lesetext steht VOR den Feldern, nicht erst danach (sonst Blättern zwischen Text und Karten)
    const iText = g.bloecke.findIndex((b) => b.type === 'text' && b.body === LESETEXT)
    expect(iText).toBeLessThan(g.bloecke.indexOf(mat))
  })
  it('Prüfbericht ohne Rechenregeln, mit Stufe des Fachs', () => {
    const ein = g.bloecke[0] as EscapeBlock
    const namen = ein.bericht!.pruefungen.map((p) => p.name)
    expect(namen.join(' ')).not.toMatch(/Anteil|Umkehr|Kompetenz/)
    expect(namen.some((n) => /Schwierigkeit 3 von 5: mittel \(Schwerpunkt Leseverstehen\)/.test(n))).toBe(true)
    expect(ein.steckbrief?.ziel).toMatch(/Leseverstehen/)
  })
  it('Jg. 6: Schritte Deutsch, Labyrinth-Türen true/false', () => {
    const g6 = escapeBloecke(meta('englisch', 6, 'Museum'), setup, EN_ANTWORT as never, 7)
    expect(g6.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    const ein = g6.bloecke[0] as EscapeBlock
    expect(ein.en).toBeUndefined()
    expect(ein.text).toMatch(/So kommt ihr hinaus/)
  })
})

describe('Escape Room: Prüfungen der neuen Formen', () => {
  const rng = (): (() => number) => createRng(3)
  it('Domino: doppelte Antwort und verratene Antwort werden erkannt', () => {
    const r = baueZuordnung(
      {
        loesungswort: 'BEAR',
        paare: [
          { frage: 'a', antwort: 'x' },
          { frage: 'b', antwort: 'x' },
          { frage: 'c', antwort: 'y' },
          { frage: 'the word dog', antwort: 'dog' }
        ]
      },
      1,
      rng(),
      true
    )
    expect(r.probleme.join(' ')).toMatch(/gleich/)
    expect(r.probleme.join(' ')).toMatch(/enthält schon ihre Antwort/)
  })
  it('Fehlersuche: Fehler muss wörtlich in der Zeile stehen', () => {
    const r = baueTextfehler(
      {
        textzeilen: ['a b', 'c d', 'e f', 'g h', 'i j', 'k l'],
        fehlerliste: [
          { zeile: '1', falsch: 'b', richtig: 'B' },
          { zeile: '2', falsch: 'zz', richtig: 'Z' },
          { zeile: '3', falsch: 'f', richtig: 'f' }
        ]
      },
      2,
      false,
      'geschichte'
    )
    expect(r.probleme.join(' ')).toMatch(/steht nicht wörtlich in Zeile 2/)
    expect(r.probleme.join(' ')).toMatch(/Berichtigung zu „f"/)
  })
  it('Labyrinth: Beleg muss im Text stehen; Geschichte mit belegt/widerlegt und Quellenkennzeichnung', () => {
    const a: FachRaetselAntwort = {
      quelle: { text: LESETEXT, art: 'nachempfunden', herkunft: 'Brief eines Jungen, 2020' },
      taeuschAussagen: [
        { text: 'Täuschaussage A', wahr: 'wahr' },
        { text: 'Täuschaussage B', wahr: 'falsch' },
        { text: 'Täuschaussage C', wahr: 'wahr' },
        { text: 'Täuschaussage D', wahr: 'falsch' }
      ],
      aussagen: [
        { text: 'A', wahr: 'wahr', beleg: 'for two weeks' },
        { text: 'B', wahr: 'falsch', beleg: 'it rained all day' },
        { text: 'C', wahr: 'wahr', beleg: 'Tom liked the sharks best' },
        { text: 'D', wahr: 'falsch', beleg: 'this is not in the text' }
      ]
    }
    const r = baueTextlabyrinth(a, 3, rng(), false, 'geschichte')
    expect(r.probleme.join(' ')).toMatch(/Station 4: Der Beleg/)
    a.aussagen![3].beleg = 'fell into the water twice'
    const ok = baueTextlabyrinth(a, 3, rng(), false, 'geschichte')
    expect(ok.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    expect(ok.material?.art === 'labyrinth' && ok.material.tueren).toEqual({ wahr: 'belegt', falsch: 'widerlegt' })
    const quelle = ok.bloecke.find((b) => b.type === 'text') as { source: string }
    expect(quelle.source).toMatch(/^Nachempfundene Quelle \(Brief eines Jungen, 2020\)/)
    expect(quellenZeile({ art: 'echt', herkunft: '' }, 'geschichte').problem).toMatch(/ohne Herkunft/)
  })
  it('Zeitstrahl: Jahreszahl im Text verrät die Ordnung; v. Chr. zählt negativ', () => {
    expect(jahrAus('44 v. Chr.')).toBe(-44)
    expect(jahrAus('-753')).toBe(-753)
    expect(jahrAus('1517')).toBe(1517)
    const r = baueZeitstrahl(
      {
        loesungswort: 'ROSE',
        ereignisse: [
          { text: 'Thesenanschlag 1517', jahr: '1517' },
          { text: 'Gründung Roms', jahr: '-753' },
          { text: 'Caesar ermordet', jahr: '44 v. Chr.' },
          { text: 'Mauerfall', jahr: '1989' }
        ]
      },
      1,
      rng()
    )
    expect(r.probleme.join(' ')).toMatch(/nennt seine Jahreszahl/)
    const ok = baueZeitstrahl(
      {
        loesungswort: 'ROSE',
        ereignisse: [
          { text: 'Luther veröffentlicht seine Thesen', jahr: '1517' },
          { text: 'Gründung Roms (Sage)', jahr: '-753' },
          { text: 'Caesar wird ermordet', jahr: '44 v. Chr.' },
          { text: 'Fall der Berliner Mauer', jahr: '1989' }
        ]
      },
      1,
      rng()
    )
    expect(ok.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    expect(ok.code).toMatch(/^[1-9]\d{3}$/)
    const z = ok.code.split('')
    expect(ok.herleitung).toBe(`${z[0]} = 753 v. Chr. < ${z[1]} = 44 v. Chr. < ${z[2]} = 1517 < ${z[3]} = 1989`)
  })
})

describe('Escape Room Geschichte: Befunde aus dem Praxislauf 18.12.2026', () => {
  const pruefe = (r: FachRaetselAntwort): string => verteiltGeschichte(baueVerteilt(r as never, 3, false), r, 3).probleme.join(' ')
  it('„Archivprüfzahl" aus Artikelnummer und Mengen wird verworfen', () => {
    const p = pruefe({
      form: 'verteilt',
      infokarten: [
        'Artikel 231 … Die Zahl der Karte lautet 231.',
        'Heer auf 100 Tausend Mann begrenzt: 100.',
        'Reparationen 132 Milliarden Goldmark: 132.',
        'Dawesplan 1924.'
      ],
      frage: 'Welche Archivprüfzahl entsteht, wenn ihr von der Jahreszahl abzieht?',
      rechnung: '1924 - 231 - 132 - 100'
    })
    expect(p).toMatch(/3 Rechenschritte/)
    expect(p).toMatch(/nicht nach einem Jahr/)
  })
  it('Summe von Zeitabständen wird verworfen', () => {
    const p = pruefe({
      form: 'verteilt',
      infokarten: ['Im Jahr 1517 …', 'Im Jahr 1521 …', 'Im Jahr 1530 …', 'Im Jahr 1555 …'],
      frage: 'Wie groß ist die Summe der drei Zeitabstände?',
      rechnung: '(1521 - 1517) + (1530 - 1521) + (1555 - 1530)'
    })
    expect(p).toMatch(/Rechenschritte/)
  })
  it('Jahreszahl durch Verknüpfen der Karten ist in Ordnung; steht sie schon auf einer Karte, nicht', () => {
    const gut: FachRaetselAntwort = {
      form: 'verteilt',
      infokarten: [
        'Ein Ruhrbergmann (nachempfunden): Französische und belgische Truppen besetzten 1923 das Ruhrgebiet.',
        'Eine Bankangestellte (nachempfunden): Im Jahr der Ruhrbesetzung erreichte die Inflation ihren Höhepunkt.',
        'Ein Reichstagsabgeordneter (nachempfunden): Ein Jahr nach dem Höhepunkt der Inflation regelte ein neuer Plan die Reparationen.',
        'Ein Zeitungsredakteur (nachempfunden): Der Plan trug den Namen des amerikanischen Bankiers Charles Dawes.'
      ],
      frage: 'In welchem Jahr wurde der Dawes-Plan beschlossen?',
      rechnung: '1923 + 1'
    }
    expect(pruefe(gut)).toBe('')
    expect(pruefe({ ...gut, infokarten: [...gut.infokarten!.slice(0, 3), 'Der Dawes-Plan von 1924 …'] })).toMatch(/steht schon auf einer Karte/)
  })
  it('Quellenangabe doppelt „nachempfunden" nicht; Ablenkerseite ohne Rechenwort', () => {
    expect(quellenZeile({ art: 'nachempfunden', herkunft: 'Nachempfunden einem Kommentar einer Lokalzeitung, um 1922.' }, 'geschichte').zeile).toBe(
      'Nachempfundene Quelle (einem Kommentar einer Lokalzeitung, um 1922) – für dieses Material verfasst, kein historisches Dokument.'
    )
    expect(ablenkerHinweis({ code: '28988', art: 'ziffer' }, false, false, true)).not.toMatch(/Rechnung/)
  })
})
