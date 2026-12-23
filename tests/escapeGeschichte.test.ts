import { escapeSchuelerSicht } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeProbe'
import { describe, expect, it } from 'vitest'
import {
  baueAnachronismus,
  baueChiffre,
  baueDatieren,
  baueUrteil,
  baueVerfasser,
  verfasserNennungen,
  caesar,
  vigenere,
  fehlerzeilenMuster,
  signalwortVerrat,
  zahlenImText
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeGeschichte'
import { baueTextlabyrinth, fachRegeln, verteiltGeschichte, type FachRaetselAntwort } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeFach'
import { baueVerteilt } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeGezeichnet'
import { escapeBloecke, escapeFormPasst, standardEscape } from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { EscapeBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = {
  subjectId: 'geschichte',
  subjectLabel: 'Geschichte',
  grade: 9,
  topic: 'Industrialisierung',
  learningGoals: '',
  priorKnowledge: '',
  sheetType: 'uebung',
  schoolTypeName: 'Gymnasium'
} as unknown as WorksheetMeta
const A = (x: unknown): FachRaetselAntwort => x as FachRaetselAntwort

const QUELLE =
  'Wir Weber aus dem Eulengebirge schreiben diese Bittschrift, weil der Lohn für ein Stück Leinwand immer weiter sinkt. Seit der Zollverein die Grenzen zwischen den Ländern geöffnet hat, kommt billiges Garn aus den Fabriken zu uns. Die Eisenbahn zwischen Nürnberg und Fürth fährt schon, und man sagt, bald werde es überall solche Bahnen geben. Wir hoffen, dass der König uns eines Tages eine Verfassung gibt, in der auch arme Leute gehört werden. Noch hat niemand unsere Klagen in einer Versammlung aller Deutschen vorgetragen, und wir wissen nicht, ob es so etwas je geben wird. Unsere Kinder arbeiten am Webstuhl mit, sobald sie die Hände gebrauchen können. Wir bitten um Brot und um gerechten Lohn.'
const TAFEL = [
  {
    ereignis: 'Gründung des Deutschen Zollvereins',
    jahr: '1834',
    rolle: 'erwaehnt',
    beleg: 'Seit der Zollverein die Grenzen zwischen den Ländern geöffnet hat'
  },
  { ereignis: 'Erste deutsche Eisenbahn Nürnberg–Fürth', jahr: '1835', rolle: 'erwaehnt', beleg: 'Die Eisenbahn zwischen Nürnberg und Fürth fährt schon' },
  { ereignis: 'Thronwechsel in Preußen', jahr: '1840', rolle: 'ablenker', beleg: '' },
  { ereignis: 'Weberaufstand in Schlesien', jahr: '1844', rolle: 'ablenker', beleg: '' },
  {
    ereignis: 'Frankfurter Nationalversammlung',
    jahr: '1848',
    rolle: 'nochnicht',
    beleg: 'Noch hat niemand unsere Klagen in einer Versammlung aller Deutschen vorgetragen'
  }
]

describe('Quelle datieren', () => {
  it('frühestes und spätestes Jahr ergeben den Code, Ablenker dazwischen', () => {
    const g = baueDatieren(A({ quelle: { text: QUELLE, art: 'nachempfunden', herkunft: 'Bittschrift schlesischer Weber' }, zeittafel: TAFEL }), 2, 3)
    expect(g.probleme).toEqual([])
    expect(g.code).toBe('18351848')
    expect(g.ergebnisse).toEqual(['18351848', '1835', '1848'])
    const json = JSON.stringify(g.bloecke)
    expect(json).toMatch(/frühestens im Jahr des spätesten Ereignisses/)
    expect(json).toMatch(/\*\*1844\*\*/)
  })
  it('Befunde: Beleg nicht wörtlich, kein Ablenker dazwischen, Jahr in der Quelle, Reihenfolge', () => {
    const p = (tafel: unknown[], text = QUELLE, stufe: 1 | 2 | 3 | 4 | 5 = 3): string =>
      baueDatieren(A({ quelle: { text, art: 'nachempfunden', herkunft: 'Weber' }, zeittafel: tafel }), 2, stufe).probleme.join(' ')
    expect(p(TAFEL.map((z, i) => (i === 0 ? { ...z, beleg: 'Der Zollverein brachte uns Glück' } : z)))).toMatch(/nicht wörtlich/)
    const ohneMitte = TAFEL.map((z) => (z.jahr === '1840' || z.jahr === '1844' ? { ...z, jahr: String(Number(z.jahr) + 20) } : z))
    expect(p(ohneMitte)).toMatch(/zwischen 1835 und 1848/)
    expect(p(ohneMitte, QUELLE, 2)).toBe('')
    expect(p(TAFEL, QUELLE.replace('fährt schon', 'fährt seit 1835'))).toMatch(/nennt das Jahr 1835/)
    expect(p(TAFEL.map((z) => (z.rolle === 'nochnicht' ? { ...z, jahr: '1830' } : z)))).toMatch(/liegt nicht vor/)
    // Stufe 4: mindestens drei bekannte und zwei noch nicht geschehene Ereignisse
    expect(p(TAFEL, QUELLE, 4)).toMatch(/drei Ereignisse/)
    // Ab Stufe 4 (22.12.2026): Belege wiederholen „Zollverein", „Eisenbahn …" aus der Zeittafel → Befund
    expect(p(TAFEL, QUELLE, 4)).toMatch(/wiederholen Stichwörter.*Zollverein/)
    expect(p(TAFEL, QUELLE, 3)).not.toMatch(/wiederholen Stichwörter/)
  })
})

describe('Anachronismus finden', () => {
  const zeilen = [
    'Heute zog die Menge vor die Bastille.',
    'Mein Nachbar las die Nachricht im Telegramm aus Lyon.',
    'Die Abgeordneten tagen in Versailles.',
    'Auf dem Markt zahlte ich mit Euro.',
    'Der König ist noch in Versailles.',
    'Morgen wollen wir weiterziehen.',
    'Abends sangen alle die Marseillaise.'
  ]
  const fehler = [
    { zeile: '2', falsch: 'Telegramm', richtig: 'Brief', erklaerung: 'elektrische Telegrafie erst ab 1840ern', seit: '1844' },
    { zeile: '4', falsch: 'Euro', richtig: 'Livre', erklaerung: 'Euro ab 2002', seit: '2002' },
    { zeile: '7', falsch: 'Marseillaise', richtig: 'Ça ira', erklaerung: 'Marseillaise entstand 1792', seit: '1792' }
  ]
  it('Zeilennummern als Code, seit muss nach dem Datum liegen', () => {
    const g = baueAnachronismus(A({ textzeilen: zeilen, datum: '1789', fehlerliste: fehler, quelle: { herkunft: 'Tagebuch eines Handwerkers' } }), 1, 3)
    expect(g.probleme).toEqual([])
    expect(g.code).toBe('247')
    expect(JSON.stringify(g.bloecke)).toMatch(/aus dem Jahr 1789/)
    const falsch = baueAnachronismus(A({ textzeilen: zeilen, datum: '1795', fehlerliste: fehler }), 1, 3)
    expect(falsch.probleme.join(' ')).toMatch(/kein Anachronismus für einen Bericht von 1795/)
  })
  it('ab Stufe 4 drei oder vier, ohne Anzahl im Text', () => {
    const vier = [...fehler, { zeile: '6', falsch: 'weiterziehen', richtig: 'bleiben', erklaerung: 'x', seit: '1800' }]
    const g = baueAnachronismus(A({ textzeilen: zeilen, datum: '1789', fehlerliste: vier }), 1, 4)
    expect(g.code).toBe('2467')
    expect(JSON.stringify(g.bloecke)).not.toMatch(/drei Zeilen/)
    expect(baueAnachronismus(A({ textzeilen: zeilen, datum: '1789', fehlerliste: vier }), 1, 3).code).toBe('')
  })
  it('Stufe 5: Ersatz aus dem Kasten mit Ablenkern, Code in Zeilenfolge (22.12.2026)', () => {
    const r = A({ textzeilen: zeilen, datum: '1789', fehlerliste: fehler, ersatzAblenker: ['Franc', 'Rundfunk'] })
    const g = baueAnachronismus(r, 1, 5, createRng(3))
    expect(g.probleme).toEqual([])
    expect(g.kasten).toHaveLength(5)
    const ziffer = (w: string): string => /⟨(\d)⟩/.exec(g.kasten!.find((k) => k.startsWith(w))!)![1]
    // Zeile 2 Brief, Zeile 4 Livre, Zeile 7 Ça ira
    expect(g.code).toBe(ziffer('Brief') + ziffer('Livre') + ziffer('Ça ira'))
    expect(JSON.stringify(g.bloecke)).toMatch(/nicht alles im Kasten passt/)
    expect(baueAnachronismus({ ...r, ersatzAblenker: ['Franc'] }, 1, 5).probleme.join(' ')).toMatch(/2–3 ersatzAblenker/)
    expect(baueAnachronismus({ ...r, ersatzAblenker: ['Franc', 'Brief'] }, 1, 5).probleme.join(' ')).toMatch(/zugleich ein richtiger Ersatz/)
  })
  it('ab Stufe 5 zwei Antwortzeilen mehr, damit die Zahl nichts verrät (23.12.2026)', () => {
    const g = baueAnachronismus(A({ textzeilen: zeilen, datum: '1789', fehlerliste: fehler, ersatzAblenker: ['Franc', 'Rundfunk'] }), 1, 5)
    const gap = JSON.stringify(g.bloecke)
    expect((gap.match(/Zeile ____/g) ?? []).length).toBe(2)
    expect(gap).toMatch(/Nicht alle Antwortzeilen müssen gefüllt werden/)
  })
  it('Jahreszahl nach dem Bericht in einer Zeile → Befund (22.12.2026)', () => {
    const z = zeilen.map((x, i) => (i === 4 ? 'Der König ist seit 1791 in Versailles.' : x))
    expect(baueAnachronismus(A({ textzeilen: z, datum: '1789', fehlerliste: fehler }), 1, 3).probleme.join(' ')).toMatch(/Zeile 5 nennt das Jahr 1791/)
  })
})

describe('Wer schrieb was?', () => {
  const auszuege = [
    {
      text: 'Unsere Felder geben kaum genug, und doch fordert der Herr den Zehnten.',
      verfasser: 'Bäuerin aus der Normandie',
      merkmal: 'Abgaben',
      merkmal2: 'eigene Felder',
      zweitkandidat: 'Pariser Schuhmacher'
    },
    {
      text: 'Gott hat die Ordnung der Stände gewollt; wer sie stürzt, versündigt sich.',
      verfasser: 'Bischof von Lyon',
      merkmal: 'Ständeordnung verteidigt',
      merkmal2: 'religiöse Begründung',
      zweitkandidat: 'Adliger Gutsherr'
    },
    {
      text: 'Meine Werkstatt steht still, das Brot kostet einen halben Tageslohn.',
      verfasser: 'Pariser Schuhmacher',
      merkmal: 'Not',
      merkmal2: 'Werkstatt in der Stadt',
      zweitkandidat: 'Bäuerin aus der Normandie'
    },
    {
      text: 'Ich habe die Rechte meiner Familie seit Jahrhunderten geerbt.',
      verfasser: 'Adliger Gutsherr',
      merkmal: 'Privilegien',
      merkmal2: 'Erbe der Familie',
      zweitkandidat: 'Bischof von Lyon'
    }
  ]
  it('verschiedene Ziffern, Kasten mit Ablenker, Code in Auszugsreihenfolge', () => {
    const g = baueVerfasser(A({ auszuege, ablenkerVerfasser: ['Englischer Kaufmann'] }), 3, createRng(4), 3)
    expect(g.probleme).toEqual([])
    expect(g.code).toHaveLength(4)
    expect(g.kasten).toHaveLength(5)
    const ziffern = g.kasten!.map((k) => /⟨(\d)⟩/.exec(k)![1])
    expect(new Set(ziffern).size).toBe(5)
    expect(g.code[0]).not.toBe('0')
  })
  it('Auszug nennt seinen Verfasser → Befund', () => {
    const verraten = auszuege.map((a, i) => (i === 2 ? { ...a, text: 'Als Schuhmacher in Paris verdiene ich nichts mehr.' } : a))
    expect(baueVerfasser(A({ auszuege: verraten, ablenkerVerfasser: ['Kaufmann'] }), 3, createRng(4), 3).probleme.join(' ')).toMatch(/nennt seinen Verfasser/)
    expect(baueVerfasser(A({ auszuege, ablenkerVerfasser: [] }), 3, createRng(4), 3).probleme.join(' ')).toMatch(/weiterer Verfasser/)
  })
  it('Selbstnennung wird mit dem Wort gefunden, das umgeschrieben werden muss (23.12.2026)', () => {
    const verraten = auszuege.map((a, i) => (i === 2 ? { ...a, text: 'Als Schuhmacher in Paris verdiene ich nichts mehr.' } : a))
    expect(verfasserNennungen(A({ auszuege: verraten }))).toEqual([{ auszug: 2, wort: 'Schuhmacher' }])
    expect(verfasserNennungen(A({ auszuege }))).toEqual([])
  })
  it('Zweitkandidat unscharf abgeglichen, nie der eigene Verfasser (23.12.2026)', () => {
    const umgestellt = auszuege.map((a, i) => (i === 0 ? { ...a, zweitkandidat: 'Schuhmacher aus Paris' } : a))
    expect(baueVerfasser(A({ auszuege: umgestellt, ablenkerVerfasser: ['Englischer Kaufmann'] }), 3, createRng(4), 3).probleme).toEqual([])
    const eigen = auszuege.map((a, i) => (i === 0 ? { ...a, zweitkandidat: 'Bäuerin in der Normandie' } : a))
    expect(baueVerfasser(A({ auszuege: eigen, ablenkerVerfasser: ['Englischer Kaufmann'] }), 3, createRng(4), 3).probleme.join(' ')).toMatch(/zweitkandidat/)
  })
  it('ab Stufe 3 zwei Merkmale und ein Zweitkandidat aus dem Kasten (22.12.2026)', () => {
    const ohne = auszuege.map((a, i) => (i === 1 ? { ...a, merkmal2: '' } : a))
    expect(baueVerfasser(A({ auszuege: ohne, ablenkerVerfasser: ['Englischer Kaufmann'] }), 3, createRng(4), 3).probleme.join(' ')).toMatch(
      /zwei verschiedene Merkmale/
    )
    const fremd = auszuege.map((a, i) => (i === 0 ? { ...a, zweitkandidat: 'Kardinal in Rom' } : a))
    expect(baueVerfasser(A({ auszuege: fremd, ablenkerVerfasser: ['Englischer Kaufmann'] }), 3, createRng(4), 3).probleme.join(' ')).toMatch(/zweitkandidat/)
    // Stufe 2: ohne diese Angaben gültig
    const schlicht = auszuege.map(({ text, verfasser, merkmal }) => ({ text, verfasser, merkmal }))
    expect(baueVerfasser(A({ auszuege: schlicht, ablenkerVerfasser: ['Englischer Kaufmann'] }), 3, createRng(4), 2).probleme).toEqual([])
    // Lösung nennt das entscheidende Merkmal
    expect(JSON.stringify(baueVerfasser(A({ auszuege, ablenkerVerfasser: ['Englischer Kaufmann'] }), 3, createRng(4), 3).bloecke)).toMatch(
      /entscheidend: Werkstatt in der Stadt/
    )
  })
})

describe('Sach- oder Werturteil', () => {
  const urteile = [
    { text: 'Am 14. Juli 1789 wurde die Bastille gestürmt.', art: 'sachaussage', begruendung: '' },
    { text: 'Die Finanzkrise war eine Hauptursache der Revolution.', art: 'sachurteil', begruendung: '' },
    { text: 'Die Menschenrechtserklärung sollte die Rechte aller sichern und veränderte das Denken in Europa.', art: 'sachurteil', begruendung: '' },
    { text: 'Die Hinrichtung des Königs war ungerecht.', art: 'werturteil', begruendung: '' },
    { text: 'Robespierres Terror ist durch nichts zu rechtfertigen.', art: 'werturteil', begruendung: '' }
  ]
  it('je Zeile drei verschiedene Ziffern, Code aus den richtigen', () => {
    const g = baueUrteil(A({ urteile }), 4, createRng(9))
    expect(g.probleme).toEqual([])
    expect(g.code).toHaveLength(5)
    expect(g.code[0]).not.toBe('0')
    expect(JSON.stringify(g.bloecke)).toMatch(/Sachaussage ⟨\d⟩ · Sachurteil ⟨\d⟩ · Werturteil ⟨\d⟩/)
  })
  it('Signalwörter nur in den Werturteilen → Befund ab Stufe 3', () => {
    const verraten = urteile.map((u, i) => (i === 2 ? { ...u, text: 'Die Menschenrechtserklärung veränderte das Denken in Europa.' } : u))
    expect(baueUrteil(A({ urteile: verraten }), 4, createRng(9), 4).probleme.join(' ')).toMatch(
      /Signalwörter \(Aussage 4: „ungerecht", Aussage 5: „rechtfertigen"\)/
    )
    expect(baueUrteil(A({ urteile: verraten }), 4, createRng(9), 2).probleme).toEqual([])
  })
  it('zu wenige Werturteile → Befund', () => {
    const p = baueUrteil(A({ urteile: urteile.map((u) => (u.art === 'werturteil' ? { ...u, art: 'sachurteil' } : u)) }), 4, createRng(9)).probleme
    expect(p.join(' ')).toMatch(/zwei Werturteile/)
  })
})

describe('Caesar-Chiffre', () => {
  it('verschiebt Buchstaben, schreibt Umlaute aus', () => {
    expect(caesar('Abc xyz', 3)).toBe('DEF ABC')
    expect(caesar('Bürger', 1)).toBe('CVFSHFS')
    expect(caesar(caesar('Die drei Stände', 7), 19)).toBe('DIE DREI STAENDE')
  })
  it('Schlüsselfrage oder Bezug; wahr/falsch-Ziffern ergeben den Code', () => {
    const geheimAussagen = [
      { text: 'Der Dritte Stand zahlte die meisten Steuern.', wahr: 'wahr' },
      { text: 'Ludwig XVI. starb im Jahr 1815.', wahr: 'falsch' },
      { text: 'Die Bastille war ein Gefängnis in Paris.', wahr: 'wahr' }
    ]
    expect(baueChiffre(A({ geheimAussagen, schluesselFrage: 'F?', schluesselwort: 'Zunft' }), 2, createRng(5), 3, 8).probleme.join(' ')).toMatch(
      /5 bis 6 Aussagen/
    )
    const fuenf = [...geheimAussagen, { text: 'Paris war die Hauptstadt Frankreichs.', wahr: 'wahr' }, { text: 'Napoleon war ein Bauer.', wahr: 'falsch' }]
    // Caesar bis Stufe 2 (ab Stufe 3 Schlüsselwort, eigener Test)
    const g = baueChiffre(
      A({ geheimAussagen: fuenf, schluesselFrage: 'Wie viele Jahre dauerte der Siebenjährige Krieg?', schluessel: '7' }),
      2,
      createRng(5),
      2,
      8
    )
    expect(g.probleme).toEqual([])
    expect(g.code).toHaveLength(5)
    const json = JSON.stringify(g.bloecke)
    expect(json).toMatch(/Schlüsselfrage:\*\* Wie viele Jahre/)
    expect(json).toContain(caesar('Die Bastille war ein Gefängnis in Paris.', 7))
    expect((g.bloecke[0] as { instruction: string }).instruction).not.toMatch(/Bastille/i)
    // Jüngere Klassen bekommen ein Beispiel
    expect(JSON.stringify(baueChiffre(A({ geheimAussagen, schluesselFrage: 'F?', schluessel: '3' }), 2, createRng(5), 2, 6).bloecke)).toMatch(/Beispiel/)
    // Bezug: Schlüssel aus dem früheren Rätsel, keine Frage nötig
    const b = baueChiffre(A({ geheimAussagen: fuenf, bezugVon: '1', bezugWert: '7', bezugHinweis: 'Nehmt die Ziffer …' }), 2, createRng(5), 2, 9)
    expect(b.probleme).toEqual([])
    expect(JSON.stringify(b.bloecke)).toContain(caesar('Die Bastille war ein Gefängnis in Paris.', 7))
    expect(baueChiffre(A({ geheimAussagen, schluesselFrage: 'F?', schluessel: '30' }), 2, createRng(5), 2, 8).probleme.join(' ')).toMatch(/1 bis 25/)
  })
  it('ab Stufe 3 Schlüsselwort (Vigenère): A = 1 … Z = 26, jede Aussage beginnt neu', () => {
    expect(vigenere('Abc', 'A')).toBe('BCD')
    expect(vigenere('Abc abc', 'AB')).toBe('BDD CCE')
    expect(vigenere('Zz', 'Z')).toBe('ZZ')
    expect(vigenere(vigenere('Die Stände', 'Zunft'), 'Zunft', true)).toBe('DIE STAENDE')
    const fuenf = [
      { text: 'Der Dritte Stand zahlte Steuern.', wahr: 'wahr' },
      { text: 'Ludwig XVI. starb 1815.', wahr: 'falsch' },
      { text: 'Die Bastille war ein Gefängnis.', wahr: 'wahr' },
      { text: 'Paris war die Hauptstadt.', wahr: 'wahr' },
      { text: 'Napoleon war ein Bauer.', wahr: 'falsch' }
    ]
    const g = baueChiffre(
      A({ geheimAussagen: fuenf, schluesselFrage: 'Wie heißt die Versammlung der Stände (11 Buchstaben)?', schluesselwort: 'Generalstaende' }),
      2,
      createRng(5),
      3,
      8
    )
    expect(g.probleme.join(' ')).toMatch(/4 bis 10 Buchstaben/)
    const w = baueChiffre(
      A({ geheimAussagen: fuenf, schluesselFrage: 'Welcher Stand zahlte (6 Buchstaben)?', schluesselwort: 'Dritte' }),
      2,
      createRng(5),
      3,
      8
    )
    expect(w.probleme).toEqual([])
    const json = JSON.stringify(w.bloecke)
    expect(json).toContain(vigenere('Die Bastille war ein Gefängnis.', 'DRITTE'))
    expect(json).toMatch(/die Antwort \(ein Wort\) ist euer Schlüssel/)
    expect(json).toMatch(/A1 B2 C3/)
    expect(json).toMatch(/Schlüssel DRITTE/)
    // zu lange Aussagen und zu einfache Wörter
    expect(baueChiffre(A({ geheimAussagen: fuenf, schluesselFrage: 'F?', schluesselwort: 'AAAA' }), 2, createRng(5), 3, 8).probleme.join(' ')).toMatch(
      /3 verschiedenen/
    )
    // von Hand zu entschlüsseln: höchstens etwa 35 Buchstaben je Aussage
    const lang = fuenf.map((a, i) => (i === 0 ? { ...a, text: 'Gedruckte Flugschriften verbreiteten reformatorische Gedanken.' } : a))
    expect(baueChiffre(A({ geheimAussagen: lang, schluesselFrage: 'F?', schluesselwort: 'Dritte' }), 2, createRng(5), 3, 8).probleme.join(' ')).toMatch(
      /zu lang zum Entschlüsseln/
    )
    // Probelauf: die Testgruppe bekommt den Klartext ohne Urteil (Sprachmodelle verrechnen sich beim Verschieben)
    const sicht = escapeSchuelerSicht([
      { id: 'k', type: 'escape', rolle: 'raetsel', title: 'G', text: 'x', form: 'chiffre', kettenNr: 1, code: w.code } as never,
      ...w.bloecke
    ])
    expect(sicht[0].sicht).toMatch(
      /NUR FÜR EUCH ALS TESTGRUPPE – NICHT AUF DEM SCHÜLERBLATT.*Prüft hier nur den Inhalt:\n1\. DER DRITTE STAND ZAHLTE STEUERN\./
    )
    expect(sicht[0].sicht).not.toMatch(/STEUERN\. – wahr/)
    // Bezug mit Wort
    const b = baueChiffre(
      A({ geheimAussagen: fuenf, bezugVon: '1', bezugWert: 'Varennes', bezugHinweis: 'Euer Schlüssel ist der richtige Fluchtort.' }),
      2,
      createRng(5),
      4,
      9
    )
    expect(b.probleme).toEqual([])
    expect(JSON.stringify(b.bloecke)).toContain(vigenere('Napoleon war ein Bauer.', 'VARENNES'))
  })
})

describe('Fehlerzeilen ohne Muster', () => {
  it('gleiche Abstände oder nur gerade/ungerade Zeilen → Befund', () => {
    expect(fehlerzeilenMuster([2, 4, 6, 8], 'R')).toMatch(/gleiche Abstände/)
    expect(fehlerzeilenMuster([2, 4, 8], 'R')).toMatch(/nur gerade/)
    expect(fehlerzeilenMuster([1, 5, 7], 'R')).toMatch(/nur ungerade/)
    expect(fehlerzeilenMuster([1, 4, 7], 'R')).toMatch(/gleiche Abstände/)
    expect(fehlerzeilenMuster([2, 3, 7], 'R')).toBeNull()
  })
})

describe('Signalwörter verraten Fehler', () => {
  it('nur in falschen Aussagen → Befund; auch in richtigen → keiner', () => {
    expect(signalwortVerrat(['Viele zogen nach Paris.', 'Der König floh.'], ['Sämtliche Bauern zahlten.', 'Nur Adlige durften wählen.'], 'R1')).toMatch(
      /absolute Wörter/
    )
    expect(signalwortVerrat(['Alle Stände tagten.', 'Der König floh.'], ['Sämtliche Bauern zahlten.', 'Nur Adlige durften wählen.'], 'R1')).toBeNull()
    expect(signalwortVerrat(['a'], ['Natur und Kultur', 'b'], 'R1')).toBeNull()
  })
  it('Labyrinth ab Stufe 3 prüft die Aussagen', () => {
    const text = Array.from({ length: 70 }, (_, i) => `wort${i}`).join(' ') + ' Die Bauern zahlten Abgaben an den Grundherrn und an die Kirche.'
    const r = A({
      quelle: { text, art: 'nachempfunden', herkunft: 'Bauer' },
      aussagen: [
        { text: 'Die Bauern zahlten Abgaben.', wahr: 'wahr', beleg: 'Die Bauern zahlten Abgaben' },
        { text: 'Die Kirche bekam Abgaben.', wahr: 'wahr', beleg: 'an die Kirche' },
        { text: 'Ausschließlich der König bekam Abgaben.', wahr: 'falsch', beleg: 'an den Grundherrn' },
        { text: 'Sämtliche Abgaben gingen an den Adel.', wahr: 'falsch', beleg: 'an die Kirche' }
      ],
      taeuschAussagen: [
        { text: 'x', wahr: 'wahr' },
        { text: 'y', wahr: 'falsch' }
      ]
    })
    expect(baueTextlabyrinth(r, 1, createRng(1), false, 'geschichte', 3).probleme.join(' ')).toMatch(/absolute Wörter/)
    expect(baueTextlabyrinth(r, 1, createRng(1), false, 'geschichte', 2).probleme.join(' ')).not.toMatch(/absolute Wörter/)
  })
})

describe('Infokarten in Geschichte (Stufen)', () => {
  const karten = [
    'Chronik: 1878 erließ der Reichstag das Sozialistengesetz.',
    'Darstellung: Fünf Jahre nach diesem Gesetz kam die Krankenversicherung.',
    'Reichstagsbericht (nachempfunden): Acht Jahre nach der Krankenversicherung wurde der Arbeiterschutz erweitert.',
    'Fabrikinspektor (nachempfunden): Die Reform regelte die Sonntagsruhe.'
  ]
  const bau = (r: Record<string, unknown>, stufe: 1 | 2 | 3 | 4 | 5): string[] => {
    const a = A({ infokarten: karten, frage: 'In welchem Jahr wurde der Arbeiterschutz erweitert?', ...r })
    return verteiltGeschichte(baueVerteilt(a as never, 4), a, 4, stufe).probleme
  }
  it('ab Stufe 3 zwei Schritte über verschiedene Karten', () => {
    expect(bau({ rechnung: '1878 + 5 + 8' }, 3)).toEqual([])
    expect(
      bau({ rechnung: '1883 + 8', infokarten: ['1883 kam die Krankenversicherung.', 'Acht Jahre danach kam die Reform.', 'x', 'y'] }, 3).join(' ')
    ).toMatch(/zwei Schritte/)
    expect(bau({ rechnung: '1878 + 5 + 8' }, 2).join(' ')).toMatch(/Rechenschritte/)
  })
  it('Karten ohne Beitrag und Uhrzeiten als Ablenker', () => {
    const k = [...karten.slice(0, 3), 'Die Sitzung begann um 9 Uhr.']
    expect(bau({ rechnung: '1878 + 5 + 8', infokarten: k }, 3).join(' ')).toMatch(/ohne historischen Bezug/)
    const zweiLeer = ['1878 + 5 + 8: Das Sozialistengesetz kam 1878, fünf und acht Jahre später …', 'Die Reform betraf Frauen.', 'Sie regelte Sonntagsruhe.']
    expect(bau({ rechnung: '1878 + 5 + 8', infokarten: zweiLeer }, 3).join(' ')).toMatch(/alle auf einer Karte|tragen nichts/)
  })
  it('ab Stufe 4 widersprüchliche Karte mit anderem Jahr', () => {
    const k = [...karten.slice(0, 3), 'Spätere Erinnerung eines Gewerkschafters (nachempfunden): Die Reform kam zehn Jahre nach der Krankenversicherung.']
    const ok = A({
      infokarten: k,
      frage: 'In welchem Jahr …?',
      rechnung: '1878 + 5 + 8',
      widerspruchKarte: '4',
      widerspruchRechnung: '1878 + 5 + 10',
      widerspruchGrund: 'späte Erinnerung'
    })
    const g = verteiltGeschichte(baueVerteilt(ok as never, 4), ok, 4, 4)
    expect(g.probleme).toEqual([])
    expect(JSON.stringify(g.bloecke)).toMatch(/Zwei Karten widersprechen sich/)
    expect(JSON.stringify(g.bloecke)).toMatch(/Karte \[\[D\]\]/)
    const ohne = A({ infokarten: k, frage: 'In welchem Jahr …?', rechnung: '1878 + 5 + 8' })
    expect(verteiltGeschichte(baueVerteilt(ohne as never, 4), ohne, 4, 4).probleme.join(' ')).toMatch(/widersprechen sich zwei Karten/)
  })
})

describe('Raum als Ganzes', () => {
  const einstieg = { titel: 'G', text: 'Ihr seid im Archiv eingeschlossen. Nur wer die Akten prüft, kommt hinaus.' }
  const textfehler = {
    form: 'textfehler',
    titel: 'Ausstellungstext',
    einleitung: 'Ein Entwurf.',
    tipp1: 'a',
    tipp2: 'b',
    tipp3: 'c',
    textzeilen: [
      'Die Revolution begann im Jahr 1789 in Paris.',
      'Der König berief die Generalstände nach Rom.',
      'Der Dritte Stand erklärte sich zur Nationalversammlung.',
      'Die Bastille wurde in Lyon gestürmt.',
      'Viele Bauern zahlten hohe Abgaben.',
      'Die Marktfrauen zogen nach Berlin.'
    ],
    fehlerliste: [
      { zeile: '2', falsch: 'Rom', richtig: 'Versailles' },
      { zeile: '4', falsch: 'Lyon', richtig: 'Paris' },
      { zeile: '6', falsch: 'Berlin', richtig: 'Versailles' }
    ]
  }
  const verteilt = (rechnung: string, karten: string[]) => ({
    form: 'verteilt',
    titel: 'Der Beschluss',
    einleitung: 'Vier Karten.',
    tipp1: 'a',
    tipp2: 'b',
    tipp3: 'c',
    infokarten: karten,
    frage: 'In welchem Jahr fiel der Beschluss?',
    rechnung
  })
  it('Schlusscode, der schon im Raum steht, wird beanstandet', () => {
    const setup = { ...standardEscape('geschichte'), formen: ['textfehler', 'verteilt'] as never, stufe: 2 as const }
    const m = { ...meta, topic: 'Französische Revolution', grade: 8 } as WorksheetMeta
    const leitjahr = {
      titel: 'T',
      geschichte: einstieg,
      vorkenntnisse: '',
      raetsel: [textfehler, verteilt('1787 + 2', ['1787 scheiterte die Versammlung.', 'Zwei Jahre danach fiel der Beschluss.', 'Er betraf Vorrechte.'])]
    }
    // Seit 22.12.2026 („nie ein Jahr als Schlusscode"): Das Meta-Schloss hängt eine Ziffer des früheren Codes davor –
    // das Leitjahr allein öffnet das Schloss nicht mehr
    const e = escapeBloecke(m, setup, leitjahr as never, 3)
    expect(e.probleme.join(' ')).not.toMatch(/Schlusscode/)
    const r = e.bloecke.filter((b) => b.type === 'escape' && b.rolle === 'raetsel') as EscapeBlock[]
    expect(r[1].code).toMatch(/^\d1789$/)
    expect(r[0].code).toContain(r[1].code![0])
    expect(r[1].text).toMatch(/Schlussschloss:.*Ziffer des Codes von Rätsel 1/)
    expect(r[1].herleitung).toMatch(/Schlussschloss: Rätsel 1/)
    const start = e.bloecke[0] as EscapeBlock
    expect(start.text).toMatch(/Notiert jeden Code/)
    expect(start.text).not.toMatch(/Der Code des letzten Rätsels öffnet das Schloss/)
  })
  it('Geheimschrift: Schlüssel aus dem Fehlertext; trägt der Bezug nicht, gilt die Schlüsselfrage', () => {
    const setup = { ...standardEscape('geschichte'), formen: ['textfehler', 'chiffre'] as never, stufe: 2 as const }
    const fehlerText = {
      ...textfehler,
      textzeilen: [...textfehler.textzeilen, 'Der König floh nach Varennes.'],
      fehlerliste: [
        { zeile: '2', falsch: 'Rom', richtig: 'Versailles' },
        { zeile: '3', falsch: 'Nationalversammlung', richtig: 'Nationalversammlung (stimmt)' },
        { zeile: '7', falsch: 'Varennes', richtig: 'Varennes (stimmt)' }
      ]
    }
    fehlerText.textzeilen[2] = 'Der Dritte Stand erklärte sich zur Nationalversammlung in Rom.'
    fehlerText.fehlerliste[1] = { zeile: '3', falsch: 'in Rom', richtig: 'in Versailles' }
    fehlerText.textzeilen[6] = 'Der König floh 1791 nach Moskau.'
    fehlerText.fehlerliste[2] = { zeile: '7', falsch: 'Moskau', richtig: 'Varennes' }
    const chiffre = (bezugWert: string) => ({
      form: 'chiffre',
      titel: 'Geheimbrief',
      einleitung: 'Ein verschlüsselter Brief.',
      tipp1: 'a',
      tipp2: 'b',
      tipp3: 'c',
      geheimAussagen: [
        { text: 'Der Dritte Stand zahlte die meisten Steuern.', wahr: 'wahr' },
        { text: 'Ludwig XVI. starb im Jahr 1815.', wahr: 'falsch' },
        { text: 'Die Bastille war ein Gefängnis in Paris.', wahr: 'wahr' },
        { text: 'Paris war die Hauptstadt Frankreichs.', wahr: 'wahr' },
        { text: 'Napoleon war ein Bauer.', wahr: 'falsch' }
      ],
      bezugVon: '1',
      bezugWert,
      bezugHinweis: 'Euer Schlüssel ist die Nummer der letzten Fehlerzeile.',
      schluesselFrage: 'Wie viele Jahre dauerte der Siebenjährige Krieg?',
      schluessel: '7'
    })
    const m = { ...meta, topic: 'Französische Revolution', grade: 8 } as WorksheetMeta
    const gut = escapeBloecke(m, setup, { titel: 'T', geschichte: einstieg, vorkenntnisse: '', raetsel: [fehlerText, chiffre('7')] } as never, 3)
    expect(gut.probleme).toEqual([])
    const kopf = gut.bloecke.find((b) => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === 2) as { text: string; bezuege?: unknown[] }
    expect(kopf.bezuege).toEqual([{ von: 1, wert: '7' }])
    // Kleiner Schlüssel trotz Nummerierung „2." in den Aussagen gültig (Probe-Raum Jg. 10)
    const klein = { ...fehlerText, fehlerliste: fehlerText.fehlerliste.map((f) => f), textzeilen: fehlerText.textzeilen }
    const zwei = escapeBloecke(
      m,
      setup,
      {
        titel: 'T',
        geschichte: einstieg,
        vorkenntnisse: '',
        raetsel: [klein, { ...chiffre('2'), bezugHinweis: 'Nehmt die Nummer der ersten Fehlerzeile.' }]
      } as never,
      3
    )
    expect(zwei.probleme.join(' ')).not.toMatch(/steht schon/)
    expect(kopf.text).toMatch(/letzten Fehlerzeile/)
    // Bezugswert, den es im Fehlertext nicht gibt → Ersatz: Schlüsselfrage steht im Rätsel
    const ersatz = escapeBloecke(m, setup, { titel: 'T', geschichte: einstieg, vorkenntnisse: '', raetsel: [fehlerText, chiffre('9')] } as never, 3)
    const aufgaben = JSON.stringify(ersatz.bloecke)
    expect(aufgaben).toMatch(/Schlüsselfrage:\*\* Wie viele Jahre/)
    // Wort statt Zahl als Bezug (Probe-Raum Jg. 7: „Zunftmeister") → Schlüsselfrage, kein gültiger Bezug
    const wort = escapeBloecke(m, setup, { titel: 'T', geschichte: einstieg, vorkenntnisse: '', raetsel: [fehlerText, chiffre('Moskau')] } as never, 3)
    expect(JSON.stringify(wort.bloecke)).toMatch(/Schlüsselfrage:\*\* Wie viele Jahre/)
    expect(wort.probleme.join(' ')).toMatch(/Schlüssel der Geheimschrift ist eine Zahl/)
  })
  it('neue Formen sind in Geschichte wählbar und im KI-Auftrag beschrieben', () => {
    for (const f of ['datieren', 'anachronismus', 'verfasser', 'urteil', 'chiffre'] as const) expect(escapeFormPasst(f, meta)).toBeNull()
    expect(escapeFormPasst('datieren', { ...meta, subjectId: 'englisch' } as WorksheetMeta)).toMatch(/gibt es in Englisch nicht/)
    const setup = { ...standardEscape('geschichte'), formen: ['zeitstrahl', 'datieren', 'chiffre', 'verteilt'] as never, stufe: 4 as const }
    const regeln = fachRegeln(meta, setup, setup.formen, 'geschichte')
    expect(regeln).toMatch(/FORM datieren/)
    expect(regeln).toMatch(/FORM chiffre/)
    expect(regeln).toMatch(/WIDERSPRÜCHLICHE KARTEN/)
    expect(regeln).toMatch(/ANKER/)
    expect(regeln).not.toMatch(/Temperatur, Uhrzeit, ein anderes Jahr/)
  })
  it('Zahlwörter über zehn', () => {
    expect(zahlenImText('fünfzehn Jahre vor dem Gesetz')).toContain(15)
    expect(zahlenImText('einundzwanzig Jahre später')).toContain(21)
    expect(zahlenImText('vier Jahre nach 1945')).toEqual(expect.arrayContaining([4, 1945]))
  })
})
