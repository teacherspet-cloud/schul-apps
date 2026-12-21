import { describe, expect, it } from 'vitest'
import { ausgleichen, formelTeilchen, reaktionLesen } from '../src/shared/chemie/elemente'
import { baueGleichung, baueMolmasse, chemieStufenProbleme } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeChemie'
import { baueZuordnung } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeFach'
import { formStufenProbleme, formStufenRegeln, stammWoerter, zeitform } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeStufenFormen'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'

const koeff = (x: string): number[] | string => {
  const a = ausgleichen(reaktionLesen(x) as never, true)
  return 'fehler' in a ? a.fehler : a.koeffizienten
}

describe('Ionen und Elektronen ausgleichen', () => {
  it('Ladungen lesen', () => {
    expect(formelTeilchen('NH4+')).toMatchObject({ ladung: 1 })
    expect(formelTeilchen('SO4^2-')).toMatchObject({ ladung: -2 })
    expect(formelTeilchen('SO₄²⁻')).toMatchObject({ ladung: -2 })
    expect(formelTeilchen('Fe^3+')).toMatchObject({ ladung: 3 })
    expect(formelTeilchen('e-')).toMatchObject({ ladung: -1 })
    expect(formelTeilchen('H2O')).toMatchObject({ ladung: 0 })
  })
  it('Atome und Ladung bilanziert', () => {
    expect(koeff('MnO4- + H3O+ + e- -> Mn^2+ + H2O')).toEqual([1, 8, 5, 1, 12])
    expect(koeff('Al + Cu^2+ -> Al^3+ + Cu')).toEqual([2, 3, 2, 3])
    expect(koeff('Fe^3+ + OH- -> Fe(OH)3')).toEqual([1, 3, 1])
    // ohne Ionen-Schalter bleibt die alte Ablehnung (andere Aufrufer)
    expect(ausgleichen(reaktionLesen('Fe^3+ + OH- -> Fe(OH)3') as never)).toHaveProperty('fehler')
  })
  it('Gleichungs-Rätsel baut mit Ionen', () => {
    const g = baueGleichung(
      { gleichungen: [{ reaktion: 'Al + Cu^2+ -> Al^3+ + Cu' }, { reaktion: 'Fe^3+ + OH- -> Fe(OH)3' }, { reaktion: 'H2 + O2 -> H2O' }] },
      1,
      createRng(3)
    )
    expect(g.probleme).toEqual([])
    expect(g.code).toMatch(/^\d{3}$/)
  })
})

describe('Chemie-Formen: Stufen 4 und 5', () => {
  it('Gleichung: Ionen ab 4, Elektronen ab 5', () => {
    const neutral = { gleichungen: [{ reaktion: 'H2 + O2 -> H2O' }, { reaktion: 'Mg + O2 -> MgO' }, { reaktion: 'CH4 + O2 -> CO2 + H2O' }] }
    expect(chemieStufenProbleme('gleichung', neutral, 3, 1)).toEqual([])
    expect(chemieStufenProbleme('gleichung', neutral, 4, 1)[0]).toMatch(/Ionen- oder Protolysegleichung/)
    const ionen = { gleichungen: [...neutral.gleichungen, { reaktion: 'Al + Cu^2+ -> Al^3+ + Cu' }] }
    expect(chemieStufenProbleme('gleichung', ionen, 4, 1)).toEqual([])
    expect(chemieStufenProbleme('gleichung', ionen, 5, 1)[0]).toMatch(/Elektronen/)
    const redox = { gleichungen: [...ionen.gleichungen, { reaktion: 'MnO4- + H3O+ + e- -> Mn^2+ + H2O' }] }
    expect(chemieStufenProbleme('gleichung', redox, 5, 1)).toEqual([])
  })
  it('Molmasse: Konzentration rechnet, Schritte zählen', () => {
    const g = baueMolmasse(
      {
        rechnungen: [
          { text: '4 g Natriumhydroxid werden in 0,5 L Wasser gelöst. Rundet auf ganze Zahlen.', formel: 'NaOH', gesucht: 'c', masse: '4', volumen: '0,5' },
          {
            text: 'Wie viel Gramm Kaliumchlorid braucht man für 0,5 L einer Lösung mit 1 mol/L?',
            formel: 'KCl',
            gesucht: 'mc',
            konzentration: '1',
            volumen: '0,5'
          }
        ]
      },
      2
    )
    expect(g.probleme).toEqual([])
    expect(g.herleitung).toMatch(/≈ 200 mmol\/L/)
    expect(g.herleitung).toMatch(/≈ 37 g/)
    const nurM = { rechnungen: [{ gesucht: 'M' }, { gesucht: 'n' }] }
    expect(chemieStufenProbleme('molmasse', nurM, 4, 2)[0]).toMatch(/zwei Rechenschritte/)
    expect(chemieStufenProbleme('molmasse', { rechnungen: [{ gesucht: 'n' }, { gesucht: 'c' }] }, 5, 2)[0]).toMatch(/drei Schritten/)
    expect(chemieStufenProbleme('molmasse', { rechnungen: [{ gesucht: 'mc' }, { gesucht: 'c' }] }, 5, 2)).toEqual([])
  })
  it('Steckbrief: kein Merkmal allein, ab 5 drei Merkmale', () => {
    expect(chemieStufenProbleme('element', { elemente: [{ hinweis: 'Ich habe die Ordnungszahl 17 und bin ein Halogen.', symbol: 'Cl' }] }, 4, 3)[0]).toMatch(
      /allein/
    )
    expect(chemieStufenProbleme('element', { elemente: [{ hinweis: 'Ich stehe in der 3. Periode und bin ein Halogen.', symbol: 'Cl' }] }, 4, 3)).toEqual([])
    expect(chemieStufenProbleme('element', { elemente: [{ hinweis: 'Ich stehe in der 3. Periode und bin ein Halogen.', symbol: 'Cl' }] }, 5, 3)[0]).toMatch(
      /drei prüfbare/
    )
  })
  it('GHS: Gefahr nicht benennen', () => {
    expect(chemieStufenProbleme('ghs', { gefahren: [{ text: 'Spiritus ist leicht entzündlich.', ghs: 'GHS02' }] }, 4, 4)[0]).toMatch(/benennt die Gefahr/)
    expect(chemieStufenProbleme('ghs', { gefahren: [{ text: 'Spiritus: Flammpunkt 12 °C.', ghs: 'GHS02' }] }, 4, 4)).toEqual([])
    expect(chemieStufenProbleme('ghs', { gefahren: [{ text: 'Spiritus ist leicht entzündlich.', ghs: 'GHS02' }] }, 3, 4)).toEqual([])
  })
})

describe('Domino, Verteiltes Wissen, Grammatik, Labyrinth', () => {
  const paare = [
    { frage: 'Ein Mensch, der unterrichtet', antwort: 'Lehrkraft' },
    { frage: 'Ort zum Ausleihen von Büchern', antwort: 'Bibliothek' },
    { frage: 'Gegenteil von hell', antwort: 'dunkel' },
    { frage: 'Ein Tier mit Rüssel', antwort: 'Elefant' }
  ]
  it('Domino: gemeinsamer Wortstamm ab 4, Ablenker ab 5, Ablenker nicht in der Kette', () => {
    expect(stammWoerter('Wer unterrichtet?').has('unter')).toBe(true)
    const verraten = [...paare.slice(1), { frage: 'Wer unterrichtet?', antwort: 'die Unterrichtende' }]
    expect(formStufenProbleme('zuordnung', { paare: verraten }, 4, 'englisch', 1, '1234')[0]).toMatch(/teilen ein Wort/)
    expect(formStufenProbleme('zuordnung', { paare }, 4, 'englisch', 1, '1234')).toEqual([])
    expect(formStufenProbleme('zuordnung', { paare }, 5, 'englisch', 1, '1234')[0]).toMatch(/zwei Ablenkerkarten/)
    const ablenkerKarten = [
      { links: 'Schüler', rechts: 'Gegenteil von laut' },
      { links: 'Buchhandlung', rechts: 'Ein Tier mit Mähne' }
    ]
    expect(formStufenProbleme('zuordnung', { paare, ablenkerKarten }, 5, 'englisch', 1, '1234')).toEqual([])
    const g = baueZuordnung({ paare, ablenkerKarten }, 1, createRng(5), false)
    expect(g.material?.art).toBe('domino')
    if (g.material?.art !== 'domino') return
    expect(g.material.karten).toHaveLength(paare.length + 1 + 2)
    expect(g.material.kette).toHaveLength(paare.length + 1)
    const inKette = new Set(g.material.kette)
    const frei = g.material.karten.filter((_, i) => !inKette.has(i))
    expect(frei.map((k) => k.links).sort()).toEqual(['Buchhandlung', 'Schüler'])
  })
  it('Verteiltes Wissen: überflüssige Angabe ab 4, zwei Schritte und kein Abkürzen ab 5', () => {
    const r = { infokarten: ['Im Labor stehen 88 g Kohlenstoffdioxid.', 'Das Gas ist farblos.', 'Gesucht ist die Stoffmenge.'], rechnung: '88 : M(CO2)' }
    expect(formStufenProbleme('verteilt', r, 4, 'chemie', 2, '2')[0]).toMatch(/nicht braucht/)
    const mitExtra = { ...r, infokarten: [...r.infokarten, 'Die Temperatur beträgt 25 °C.'] }
    expect(formStufenProbleme('verteilt', mitExtra, 4, 'chemie', 2, '2')).toEqual([])
    expect(formStufenProbleme('verteilt', mitExtra, 5, 'chemie', 2, '2')[0]).toMatch(/zwei verknüpfte Rechenschritte/)
    const ge = { infokarten: ['1919 trat die Verfassung in Kraft.', 'Ein Jahr danach …', 'In einer Kneipe saßen 40 Gäste.'], rechnung: '1919 + 1' }
    expect(formStufenProbleme('verteilt', ge, 5, 'geschichte', 3, '1920')[0]).toMatch(/zwei Jahreszahlen/)
    const ge2 = { ...ge, infokarten: [...ge.infokarten, '1918 endete der Krieg.'] }
    expect(formStufenProbleme('verteilt', ge2, 5, 'geschichte', 3, '1920')).toEqual([])
    expect(formStufenProbleme('verteilt', ge2, 5, 'geschichte', 3, '1920', 'Buch S. 12: Im Jahr 1920 kam es zum Putsch.')[0]).toMatch(/steht schon im Material/)
  })
  it('Englisch-Grammatik: Signalwörter ab 4, gemischte Zeiten ab 5', () => {
    expect(zeitform('has lived')).toBe('present perfect')
    expect(zeitform('went')).toBe('simple past')
    expect(zeitform('will go')).toBe('will-future')
    expect(zeitform('was reading')).toBe('past progressive')
    const signal = { saetze: ['Yesterday we [[went]] home.', 'She [[has lived]] here since 2019.', 'Tom [[plays]] now.', 'They [[sang]] a song.'] }
    expect(formStufenProbleme('grammatik', signal, 4, 'englisch', 1, '1234')[0]).toMatch(/Signalwort/)
    const ohne = {
      saetze: [
        'Look at the clouds – it [[will rain]].',
        'The tickets? I [[have bought]] them.',
        'When I came in, she [[was reading]].',
        'Tom [[plays]] football.'
      ]
    }
    expect(formStufenProbleme('grammatik', ohne, 5, 'englisch', 1, '1234')).toEqual([])
    const eineZeit = { saetze: ['We [[went]] home.', 'She [[saw]] him.', 'They [[sang]] a song.'] }
    expect(formStufenProbleme('grammatik', eineZeit, 5, 'englisch', 1, '123')[0]).toMatch(/drei verschiedene Zeitformen/)
  })
  it('Text-Labyrinth: zweite Textstelle ab 4', () => {
    const quelle = { text: 'Der Puffer enthält Essigsäure. Er enthält auch Natriumacetat. Der pH-Wert ändert sich kaum.' }
    const r1 = { quelle, aussagen: [{ text: 'Der Puffer enthält nur Essigsäure.', wahr: 'falsch', beleg: 'Der Puffer enthält Essigsäure' }] }
    expect(formStufenProbleme('textlabyrinth', r1, 4, 'chemie', 2, '1')[0]).toMatch(/zweite, andere Textstelle/)
    const r2 = { quelle, aussagen: [{ ...r1.aussagen[0], beleg2: 'Er enthält auch Natriumacetat' }] }
    expect(formStufenProbleme('textlabyrinth', r2, 4, 'chemie', 2, '1')).toEqual([])
    expect(formStufenProbleme('textlabyrinth', r1, 3, 'chemie', 2, '1')).toEqual([])
  })
  it('KI-Auftrag nennt die Stufenregeln', () => {
    expect(formStufenRegeln(3, ['zuordnung'], 'chemie')).toBe('')
    const r = formStufenRegeln(5, ['zuordnung', 'verteilt', 'gleichung', 'molmasse', 'element', 'ghs', 'textlabyrinth'], 'chemie')
    expect(r).toMatch(/ablenkerKarten/)
    expect(r).toMatch(/Redox-Teilgleichung/)
    expect(r).toMatch(/beleg2/)
    expect(r).toMatch(/Flammpunkt/)
    expect(formStufenRegeln(4, ['grammatik'], 'englisch')).toMatch(/höchstens EIN Satz mit Signalwort/)
  })
})

describe('Probelauf Chemie Jg. 12 (21.12.2026): Formelschreibweise und Fachprüfung', () => {
  it('Werte in $…{,}…$ werden gefunden, Belege vergleichen ohne Formelzeichen', async () => {
    const { chemieZahlPruefen } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeChemie')
    const { textNormal } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeFach')
    expect(chemieZahlPruefen('R2', 'daraus folgt $\\mathrm{pH}=4{,}25$', '4,76 + lg(8 : 26)', '4,25')).toBeNull()
    expect(chemieZahlPruefen('R2', 'daraus folgt $\\mathrm{pH}=4{,}58$', '4,76 + lg(10 : 10)', '$4{,}58$')).toMatch(/nachgerechnet 4,76/)
    expect(textNormal('$15{,}0\\,\\mathrm{mL}$ Salzsäure')).toBe(textNormal('15,0 mL Salzsäure'))
  })
  it('Fachbefund: Scheinbefund zum Code fällt weg, Zitat bestimmt das Rätsel', async () => {
    const { fachBefunde } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeProbe')
    const sicht = [
      { nr: 1, text: 'Gleicht aus: H2 + O2 -> H2O\nLÖSUNG: Code 3323' },
      { nr: 2, text: 'Karte: Nach der Reaktion liegen $8\\,\\mathrm{mmol}$ Acetat vor; daraus folgt der pH-Wert 4,58' }
    ]
    const m = fachBefunde(
      {
        befunde: [
          { nr: '1', stelle: '„LÖSUNG: Code"', fehler: 'Die Lösung ist unvollständig.', korrektur: 'pH 4,25' },
          { nr: '1', stelle: 'Nach der Reaktion liegen 8 mmol Acetat vor', fehler: 'pH falsch.', korrektur: '4,25' }
        ]
      },
      sicht
    )
    expect(m.get(1)).toBeUndefined()
    expect(m.get(2)?.[0]).toMatch(/pH falsch/)
  })
})

describe('Befunde Probelauf Stufe 5 (21.12.2026, zweiter Lauf)', () => {
  it('Bezugswert „4" steckt nicht in „4,76"', async () => {
    const { alsWort } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escape')
    expect(alsWort('Der pKS-Wert beträgt 4,76.', '4')).toBe(false)
    expect(alsWort('Es sind 0,4 mol.', '4')).toBe(false)
    expect(alsWort('Es sind 4 mol.', '4')).toBe(true)
    expect(alsWort('Koeffizient: 4.', '4')).toBe(true)
  })
  it('Füllverben wie „ergibt" zählen nicht als gemeinsamer Wortstamm', () => {
    const paare = [
      { frage: 'Welcher pH-Wert ergibt sich für 0,025 mol/L Methansäure?', antwort: 'Die Berechnung ergibt 2,67.' },
      { frage: 'Gegenteil von hell', antwort: 'dunkel' },
      { frage: 'Ort zum Ausleihen von Büchern', antwort: 'Bibliothek' },
      { frage: 'Ein Tier mit Rüssel', antwort: 'Elefant' }
    ]
    expect(formStufenProbleme('zuordnung', { paare }, 4, 'chemie', 2, '1234')).toEqual([])
  })
  it('Molmasse passt jetzt auch zu pH- und Pufferthemen', async () => {
    const { escapeReihenfolge } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escape')
    const f = escapeReihenfolge(
      ['gleichung', 'molmasse', 'zuordnung'] as never,
      { topic: 'Säure-Base-Reaktionen: pH-Wert und Puffer', subjectId: 'chemie' } as never
    )
    expect(f).toContain('molmasse')
  })
})
