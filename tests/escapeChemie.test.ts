import { describe, expect, it } from 'vitest'
import { ausgleichen, elementVon, ELEMENTE, formelAtome, molareMasse, reaktionLesen, schulMasse } from '../src/shared/chemie/elemente'
import { GHS } from '../src/shared/chemie/ghs'
import {
  escapeBloecke,
  escapeFormPasst,
  escapeKette,
  escapeMoeglich,
  escapeRegeln,
  standardEscape
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { baueElement, baueGhs, baueGleichung, baueMolmasse, merkmale, schulSchreibweise } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeChemie'
import { escapeFreigabeAus } from '../src/shared/escapeDigital'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { EscapeBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = (topic: string, grade = 8, learningGoals = ''): WorksheetMeta =>
  ({
    subjectId: 'chemie',
    subjectLabel: 'Chemie',
    grade,
    topic,
    learningGoals,
    priorKnowledge: '',
    sheetType: 'uebung',
    schoolTypeName: 'Gymnasium'
  } as unknown as WorksheetMeta)

const koeff = (t: string): number[] | string => {
  const r = reaktionLesen(t)
  if ('fehler' in r) return r.fehler
  const a = ausgleichen(r)
  return 'fehler' in a ? a.fehler : a.koeffizienten
}

describe('Chemie-Rechenwerk', () => {
  it('Elementtabelle vollständig und stimmig', () => {
    expect(ELEMENTE).toHaveLength(118)
    expect(new Set(ELEMENTE.map((e) => e.symbol)).size).toBe(118)
    expect(elementVon('Cl')).toMatchObject({ z: 17, gruppe: 17, periode: 3 })
    expect(elementVon('Natrium')?.symbol).toBe('Na')
    expect(elementVon('Jod')?.symbol).toBe('I')
    expect(elementVon('Og')).toMatchObject({ z: 118, periode: 7 })
    // Massen steigen (bis auf die bekannten Ausnahmen Ar/K, Co/Ni, Te/I, Th/Pa, U/Np …) – Tippfehler fielen hier auf
    const ausnahmen = ['K', 'Ni', 'I', 'Pa', 'Np', 'Pu', 'Am', 'Bk', 'Es', 'Og', 'Mc', 'Rf']
    for (let i = 1; i < ELEMENTE.length; i++) if (!ausnahmen.includes(ELEMENTE[i].symbol)) expect(ELEMENTE[i].masse).toBeGreaterThan(ELEMENTE[i - 1].masse)
  })
  it('Summenformeln mit Klammern, Hydrat, Zustand; Ladungen und Koeffizienten abgelehnt', () => {
    const atome = (f: string): Record<string, number> => {
      const r = formelAtome(f)
      return 'fehler' in r ? { fehler: 1 } : Object.fromEntries(r.atome)
    }
    expect(atome('Ca(OH)2')).toEqual({ Ca: 1, O: 2, H: 2 })
    expect(atome('Fe2(SO4)3')).toEqual({ Fe: 2, S: 3, O: 12 })
    expect(atome('CuSO4·5H2O')).toEqual({ Cu: 1, S: 1, O: 9, H: 10 })
    expect(atome('[Cu(NH3)4]SO4')).toEqual({ Cu: 1, N: 4, H: 12, S: 1, O: 4 })
    expect(atome('H2O(l)')).toEqual({ H: 2, O: 1 })
    expect(atome('CO')).toEqual({ C: 1, O: 1 })
    expect(atome('Co')).toEqual({ Co: 1 })
    expect(atome('Na+')).toEqual({ fehler: 1 })
    expect(atome('2H2O')).toEqual({ fehler: 1 })
    expect(atome('Xy2')).toEqual({ fehler: 1 })
  })
  it('molare Masse wie im Schulbuch', () => {
    expect(Math.round(molareMasse('H2O')!)).toBe(18)
    expect(Math.round(molareMasse('H2SO4')!)).toBe(98)
    expect(Math.round(molareMasse('NaCl')!)).toBe(58)
    expect(molareMasse('NaCl', schulMasse)).toBeCloseTo(58.5, 5)
    expect(Math.round(molareMasse('C6H12O6')!)).toBe(180)
  })
  it('gleicht Reaktionsgleichungen eindeutig aus', () => {
    expect(koeff('H2 + O2 -> H2O')).toEqual([2, 1, 2])
    expect(koeff('CH4 + O2 -> CO2 + H2O')).toEqual([1, 2, 1, 2])
    expect(koeff('Fe + O2 → Fe2O3')).toEqual([4, 3, 2])
    expect(koeff('C3H8 + O2 -> CO2 + H2O')).toEqual([1, 5, 3, 4])
    expect(koeff('Al + HCl -> AlCl3 + H2')).toEqual([2, 6, 2, 3])
    expect(koeff('Ca(OH)2 + HCl -> CaCl2 + H2O')).toEqual([1, 2, 1, 2])
    expect(koeff('KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2')).toEqual([2, 16, 2, 2, 8, 5])
    expect(koeff('Mg + O2 -> MgO')).toEqual([2, 1, 2])
    // nicht eindeutig: zwei Reaktionen vermischt / unmöglich / Element nur links
    expect(koeff('H2 + O2 -> H2O + H2O2')).toMatch(/mehrere Arten/)
    expect(koeff('Na + Cl2 -> NaCl + O2')).toMatch(/nur auf einer Seite/)
    expect(koeff('H2O -> H2O2')).toMatch(/keine Lösung/)
  })
})

describe('Chemie-Rätsel', () => {
  const rng = createRng(3)
  it('Gleichungen: Code = Koeffizient vor dem markierten Stoff (> 1), Lücken mit allen Zahlen', () => {
    const g = baueGleichung(
      {
        gleichungen: [
          { reaktion: 'Mg + O2 -> MgO', beschreibung: 'Magnesium verbrennt' },
          { reaktion: 'CH4 + O2 -> CO2 + H2O', beschreibung: 'Erdgas verbrennt' },
          { reaktion: 'Fe + O2 -> Fe2O3', beschreibung: 'Eisen rostet' }
        ]
      },
      1,
      rng
    )
    expect(g.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    expect(g.code).toMatch(/^[2-9]{3}$/)
    const gap = (g.bloecke[0] as { answer: { gapText: string } }).answer.gapText
    expect(gap).toMatch(/\[\[4\]\] \$(\\boxed\{)?\\ce\{Fe\}/)
    // Code-Stoff eingerahmt (22.12.2026) – „**" um eine Formel blieb als Sternchen stehen
    expect(gap.match(/\$\\boxed\{\\ce\{[^}]+\}\}\$/g)).toHaveLength(3)
    expect(gap).not.toContain('**')
    expect(g.code).not.toMatch(/^(\d)\1\1$/)
  })
  it('Schwefel und Phosphor bis Klasse 10 einatomig (S statt S8, P statt P4)', () => {
    expect(schulSchreibweise('S8 + O2 -> SO2', 9)).toBe('S + O2 -> SO2')
    expect(schulSchreibweise('Fe + S8 -> FeS', 8)).toBe('Fe + S -> FeS')
    expect(schulSchreibweise('P4 + O2 -> P4O10', 10)).toBe('P + O2 -> P4O10')
    // Oberstufe: wie geliefert
    expect(schulSchreibweise('S8 + O2 -> SO2', 11)).toBe('S8 + O2 -> SO2')
    const g = baueGleichung({ gleichungen: [{ reaktion: 'S8 + O2 -> SO2' }, { reaktion: 'Mg + O2 -> MgO' }, { reaktion: 'H2 + O2 -> H2O' }] }, 1, rng, 9)
    const text = JSON.stringify(g)
    expect(text).not.toMatch(/S8|S_8|S_\{8\}/)
    expect(g.probleme.filter((p) => /Koeffizient/.test(p))).toEqual([])
  })
  it('Gleichungen: bereits ausgeglichene und nicht eindeutige werden abgelehnt', () => {
    const g = baueGleichung({ gleichungen: [{ reaktion: 'C + O2 -> CO2' }, { reaktion: 'H2 + O2 -> H2O + H2O2' }, { reaktion: 'Mg + O2 -> MgO' }] }, 2, rng)
    expect(g.code).toBe('')
    expect(g.probleme.join(' ')).toMatch(/schon ausgeglichen/)
    expect(g.probleme.join(' ')).toMatch(/mehrere Arten/)
  })
  it('Element-Steckbriefe: Merkmale an der Tabelle geprüft, Code = Ordnungszahlen', () => {
    expect(merkmale('Ich stehe in der 3. Periode und in der VII. Hauptgruppe.').map((m) => m.text)).toEqual(['3. Periode', 'VII. Hauptgruppe'])
    const ok = baueElement(
      {
        elemente: [
          { hinweis: 'Ich stehe in der 3. Periode und in der VII. Hauptgruppe. Als Gas bin ich gelbgrün.', symbol: 'Cl' },
          { hinweis: 'Ich bin ein Edelgas der 2. Periode und leuchte in Reklameröhren rot.', symbol: 'Ne' },
          { hinweis: 'Mein Atom hat 6 Protonen; ich bin Grundbaustein aller Lebewesen.', symbol: 'C' }
        ]
      },
      1
    )
    expect(ok.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    expect(ok.code).toBe('17106')
    const falsch = baueElement(
      {
        elemente: [
          { hinweis: 'Ich bin ein Alkalimetall der 4. Periode.', symbol: 'Na' },
          { hinweis: 'Ich bin Natrium und reagiere heftig.', symbol: 'Na' },
          { hinweis: 'Ich bin silbrig und weich.', symbol: 'K' }
        ]
      },
      2
    )
    const text = falsch.probleme.join(' ')
    expect(text).toMatch(/4\. Periode.*passt nicht zu Natrium/)
    expect(text).toMatch(/nennt das Element selbst/)
    expect(text).toMatch(/kein prüfbares Merkmal/)
  })
  it('Molare Masse: nachgerechnet, Rundungsgrenze und nicht glatte Stoffmengen abgelehnt', () => {
    const ok = baueMolmasse(
      {
        rechnungen: [
          { text: 'Berechnet die molare Masse von Schwefelsäure $\\ce{H2SO4}$. Rundet auf ganze Zahlen.', formel: 'H2SO4', gesucht: 'M' },
          { text: 'Wie viel mol sind 36 g Wasser? Rundet auf ganze Zahlen.', formel: 'H2O', gesucht: 'n', masse: '36' },
          { text: 'Welche Masse haben 3 mol Kohlenstoffdioxid? Rundet auf ganze Gramm.', formel: 'CO2', gesucht: 'm', stoffmenge: '3' }
        ]
      },
      1
    )
    expect(ok.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    expect(ok.code).toBe('982132')
    const schlecht = baueMolmasse(
      {
        rechnungen: [
          { text: 'Molare Masse von Kochsalz?', formel: 'NaCl', gesucht: 'M' },
          { text: 'Wie viel mol sind 50 g Wasser?', formel: 'H2O', gesucht: 'n', masse: '50' }
        ]
      },
      2
    )
    expect(schlecht.probleme.join(' ')).toMatch(/Rundungsgrenze/)
    expect(schlecht.probleme.join(' ')).toMatch(/nicht glatt/)
  })
  it('GHS: Nummern gemischt, Code = Nummern in Reihenfolge der Gefahren, Doppelte abgelehnt', () => {
    expect(GHS).toHaveLength(9)
    expect(GHS.every((g) => g.bild.startsWith('data:image/svg+xml;base64,'))).toBe(true)
    const g = baueGhs(
      {
        gefahren: [
          { text: 'Spiritus: Die Dämpfe entzünden sich schon an einem Funken.', ghs: 'GHS02' },
          { text: 'Natronlauge zerstört Haut und Augen.', ghs: 'GHS05' },
          { text: 'Gelangt der Stoff ins Abwasser, sterben Fische.', ghs: 'GHS09' }
        ]
      },
      1,
      createRng(5)
    )
    expect(g.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    expect(g.material?.art).toBe('piktogramme')
    const tafeln = g.material?.art === 'piktogramme' ? g.material.tafeln : []
    expect(tafeln.map((t) => t.nr)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9'])
    const nr = (code: string): string => tafeln.find((t) => t.ghs === code)!.nr
    expect(g.code).toBe(nr('GHS02') + nr('GHS05') + nr('GHS09'))
    const doppelt = baueGhs(
      {
        gefahren: [
          { text: 'a', ghs: 'GHS02' },
          { text: 'b', ghs: 'GHS02' },
          { text: 'c', ghs: 'GHS05' }
        ]
      },
      2,
      rng
    )
    expect(doppelt.probleme.join(' ')).toMatch(/zweimal/)
  })
})

describe('Escape Room Chemie: Einbindung', () => {
  it('Chemie ist möglich, mit eigenen Formen; Molare Masse nur bei Stoffmengen-Themen', () => {
    expect(escapeMoeglich('chemie')).toBe(true)
    expect(standardEscape('chemie').formen).toEqual(['ghs', 'element', 'zuordnung', 'gleichung'])
    const m = { topic: 'Atombau und Periodensystem', learningGoals: '', subjectId: 'chemie' }
    expect(escapeFormPasst('molmasse', m)).toMatch(/Stoffmenge/)
    expect(escapeFormPasst('molmasse', { ...m, topic: 'Stoffmenge und molare Masse' })).toBeNull()
    expect(escapeFormPasst('grammatik', m)).toMatch(/in Chemie nicht/)
    expect(escapeFormPasst('ghs', { topic: 'Bruchrechnung', learningGoals: '', subjectId: 'mathematik' })).toMatch(/nur in Englisch, Geschichte und Chemie/)
  })
  it('KI-Auftrag mit Chemiedidaktik und nur Papier', () => {
    const r = escapeRegeln(meta('Chemische Reaktionen', 8), standardEscape('chemie'), ['ghs', 'element', 'zuordnung', 'gleichung'])
    expect(r).toMatch(/Fach Chemie/)
    expect(r).toMatch(/CHEMIEDIDAKTIK/)
    expect(r).toMatch(/FORM gleichung/)
    expect(r).toMatch(/STUFE 3 – FORMELSPRACHE/)
    expect(r).not.toMatch(/GESCHICHTSDIDAKTIK|RECHNUNGEN/)
  })
  it('ganzer Raum: Codes vom Programm, Piktogramme als Material, Bericht mit Chemie-Stufe', () => {
    const antwort = {
      titel: 'Laboralarm',
      geschichte: {
        titel: 'Im Labor eingeschlossen',
        text: 'Nach dem Versuch fällt die Labortür ins Schloss. Auf dem Pult liegt ein Umschlag mit Aufgaben der Laborleiterin.'
      },
      vorkenntnisse: 'Periodensystem, Reaktionsgleichungen',
      raetsel: [
        {
          form: 'ghs',
          titel: 'Sicherheit zuerst',
          einleitung: 'Erst die Schränke.',
          tipp1: 'a',
          tipp2: 'b',
          tipp3: 'c',
          afb: 'I',
          gefahren: [
            { text: 'Spiritus: Die Dämpfe entzünden sich schon an einem Funken.', ghs: 'GHS02' },
            { text: 'Natronlauge zerstört Haut und Augen.', ghs: 'GHS05' },
            { text: 'Gelangt der Stoff ins Abwasser, sterben Fische.', ghs: 'GHS09' }
          ]
        },
        {
          form: 'element',
          titel: 'Wer bin ich?',
          einleitung: 'Ein Zettel.',
          tipp1: 'a',
          tipp2: 'b',
          tipp3: 'c',
          afb: 'I',
          elemente: [
            { hinweis: 'Ich stehe in der 3. Periode und in der VII. Hauptgruppe.', symbol: 'Cl' },
            { hinweis: 'Ich bin ein Edelgas der 2. Periode.', symbol: 'Ne' },
            { hinweis: 'Mein Atom hat 6 Protonen.', symbol: 'C' }
          ]
        },
        {
          form: 'gleichung',
          titel: 'Ausgleich',
          einleitung: 'Die Tafel.',
          tipp1: 'a',
          tipp2: 'b',
          tipp3: 'c',
          afb: 'II',
          gleichungen: [{ reaktion: 'Mg + O2 -> MgO' }, { reaktion: 'CH4 + O2 -> CO2 + H2O' }, { reaktion: 'Fe + O2 -> Fe2O3' }]
        }
      ],
      teacherNote: ''
    }
    const setup = { ...standardEscape('chemie'), formen: ['ghs', 'element', 'gleichung'] as never }
    const g = escapeBloecke(meta('Chemische Reaktionen', 8), setup, antwort as never, 11)
    expect(g.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    const kette = escapeKette(g.bloecke).glieder
    expect(kette.map((x) => x.code)[1]).toBe('17106')
    expect(g.bloecke.some((b) => b.type === 'escape' && b.rolle === 'material' && b.material?.art === 'piktogramme')).toBe(true)
    const ein = g.bloecke[0] as EscapeBlock
    expect(ein.bericht!.pruefungen.map((p) => p.name).join(' ')).toMatch(/Schwierigkeit 3 von 5: mittel \(Schwerpunkt Formelsprache\)/)
  })
  it('Freigabe-Daten behalten das Fach Chemie (Hinweise am Schloss als Chemielehrkraft)', () => {
    const roh = { raetsel: [{ titel: 'x', code: '123', tipps: [] }], fach: 'chemie' }
    expect(escapeFreigabeAus(roh)?.fach).toBe('chemie')
  })
})

describe('Chemie: Kreuzzahl, Lochschablone, Verteiltes Wissen (Ergänzung)', () => {
  it('Chemie-Rechnungen: Funktionen aus dem Periodensystem, Rundungsgrenze abgelehnt', async () => {
    const { chemieWert } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeChemie')
    const w = (a: string): number | string => {
      const r = chemieWert(a)
      return 'wert' in r ? r.wert : r.fehler
    }
    expect(w('2 · M(H2SO4)')).toBe(196)
    expect(w('Z(Na) + Z(Cl)')).toBe(28)
    expect(w('Atome(C6H12O6)')).toBe(24)
    expect(w('Atome(C6H12O6; H)')).toBe(12)
    expect(w('VE(Cl) · P(Cl)')).toMatch(/multipliziert oder teilt zwei/)
    expect(w('VE(Cl)')).toBe(7)
    expect(w('P(Cl)')).toBe(3)
    expect(w('HG(Mg)')).toBe(2)
    expect(w('K(Fe + O2 -> Fe2O3; Fe)')).toBe(4)
    expect(w('88 : M(CO2)')).toBe(2)
    expect(w('M(Ca(OH)2)')).toBe(74)
    expect(w('M(NaCl)')).toMatch(/Rundungsgrenze/)
    expect(w('Z(Xx)')).toMatch(/kein Element/)
    expect(w('VE(Fe)')).toMatch(/kein Hauptgruppenelement/)
    // Praxislauf: Größen verschiedener Art addiert
    expect(w('176 : M(CO2) + Z(C) + Z(O)')).toMatch(/verschiedener Art/)
    expect(w('Z(O) + VE(O)')).toMatch(/verschiedener Art/)
    expect(w('12 · (Z(Na) + Z(Cl))')).toBe(336)
    expect(w('Z(Mo) · Z(S)')).toMatch(/multipliziert oder teilt zwei/)
    expect(w('M(H2SO4) : M(H2O)')).toMatch(/multipliziert oder teilt zwei/)
    expect(w('10 · Z(Hg) + Z(Mg)')).toBe(812)
    expect(w('1800 : M(C6H12O6)')).toBe(10)
    expect(w('M(H2O) + M(CO2)')).toBe(62)
    expect(w('K(CH4 + O2 -> CO2 + H2O; O2) + K(H2 + O2 -> H2O; H2)')).toBe(4)
  })
  const raum = (raetsel: unknown[], formen: string[]) =>
    escapeBloecke(
      meta('Stoffmenge und molare Masse', 9),
      { ...standardEscape('chemie'), formen: formen as never },
      {
        titel: 'Labor',
        geschichte: { titel: 'Labor', text: 'Die Labortür fällt ins Schloss. Auf dem Tisch liegen Proben und ein Periodensystem.' },
        vorkenntnisse: '',
        raetsel,
        teacherNote: ''
      } as never,
      4
    )
  const kopf = { titel: 'x', einleitung: 'y', tipp1: 'a', tipp2: 'b', tipp3: 'c', afb: 'II' }
  it('Lochschablone mit Chemie-Rechnungen und typischen Denkfehlern', () => {
    const g = raum(
      [
        {
          ...kopf,
          form: 'lochschablone',
          loesungswort: 'GARTEN',
          kurzaufgaben: [
            { text: 'Teilchenmasse von Wasser in u', rechnung: 'M(H2O)', fehlrechnung: 'M(HO)' },
            { text: 'Teilchenmasse von Kohlenstoffdioxid in u', rechnung: 'M(CO2)', fehlrechnung: 'M(CO)' },
            { text: 'Ordnungszahl von Schwefel', rechnung: 'Z(S)', fehlrechnung: 'M(S)' },
            { text: 'Zahl der Atome in Glucose', rechnung: 'Atome(C6H12O6)', fehlrechnung: 'Atome(CHO)' },
            { text: 'Teilchenmasse von Ammoniak in u', rechnung: 'M(NH3)', fehlrechnung: 'M(NH)' },
            { text: 'Ordnungszahl von Calcium', rechnung: 'Z(Ca)', fehlrechnung: 'VE(Ca)' }
          ]
        },
        {
          ...kopf,
          form: 'ghs',
          gefahren: [
            { text: 'Dämpfe entzünden sich an einem Funken.', ghs: 'GHS02' },
            { text: 'Zerstört Haut und Augen.', ghs: 'GHS05' },
            { text: 'Schädigt Fische im Gewässer.', ghs: 'GHS09' }
          ]
        }
      ],
      ['lochschablone', 'ghs']
    )
    expect(g.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    const kette = escapeKette(g.bloecke).glieder
    expect(kette[0].code).toMatch(/^[1-9]\d{5}$/)
    const aufgabe = g.bloecke.find((b) => b.type === 'task' && b.instruction === 'Berechnet die Aufgaben.') as { solution: string }
    expect(aufgabe.solution).toContain('M(H2O) = 18')
  })
  it('Verteiltes Wissen: Zahlen der Rechnung auf einer Karte, Stoffe dürfen umschrieben sein', () => {
    const gut = raum(
      [
        {
          ...kopf,
          form: 'verteilt',
          infokarten: [
            'Die Probe ist ein farbloses Gas, das Kalkwasser trübt: Kohlenstoffdioxid.',
            'Die Waage zeigt 88 g.',
            'Gesucht ist die Stoffmenge in mol.'
          ],
          frage: 'Wie viel mol des Gases liegen vor? Multipliziert mit 50 – das ist der Code.',
          rechnung: '88 : M(CO2) · 50'
        }
      ],
      ['verteilt']
    )
    expect(gut.probleme.join(' ')).toMatch(/Die Zahl 50 der Rechnung steht auf keiner Karte/)
    const ok = raum(
      [
        {
          ...kopf,
          form: 'verteilt',
          infokarten: ['Ein Atom hat 11 Protonen.', 'Das zweite Element ist Chlor.', 'Gesucht ist die Summe der Ordnungszahlen beider Elemente.'],
          frage: 'Welche Summe ergibt sich?',
          rechnung: 'Z(Na) + Z(Cl)'
        }
      ],
      ['verteilt']
    )
    // Natrium steht nur als „11 Protonen" auf der Karte – das herauszufinden ist das Rätsel
    expect(ok.probleme.filter((p) => !/Bezug/.test(p))).toEqual([])
    expect(escapeKette(ok.bloecke).glieder[0].code).toBe('28')
    const loesung = ok.bloecke.find((b) => b.type === 'task') as { solution: string }
    expect(loesung.solution).toContain('Z(Na) + Z(Cl) = 28')
  })
})

describe('Chemie: berechnete Werte nachrechnen (Probelauf Jg. 12, 21.12.2026)', () => {
  it('pH, Puffer, schwache Säure – falsche Werte fallen auf, richtige nicht', async () => {
    const { chemieZahlPruefen } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeChemie')
    const { rechne } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeRechnen')
    expect(rechne('-lg(0,01)')).toBeCloseTo(2)
    expect(rechne('ln(1)')).toBe(0)
    // Der Fehler aus dem Probelauf: 12 mmol HA + 8 mmol A⁻, 2 mmol OH⁻ → 10:10 → pH 4,76, nicht 4,58
    expect(chemieZahlPruefen('R3', 'Die Rechnung ergibt pH ≈ 4,58', '4,76 + lg((8 + 2) : (12 - 2))', '4,58')).toMatch(/nachgerechnet 4,76 statt 4,58/)
    expect(chemieZahlPruefen('R3', 'Die Rechnung ergibt pH ≈ 4,76', '4,76 + lg((8 + 2) : (12 - 2))', '4,76')).toBeNull()
    expect(chemieZahlPruefen('R3', 'pH ≈ 3,17', '-lg(√(1,8 · 10^(-5) · 0,025))', '3,17')).toBeNull()
    expect(chemieZahlPruefen('R3', 'pH = 2,00', '-lg(0,060 : 6)', '2,00')).toBeNull()
    // Als falsch markierte Aussage darf nicht stimmen
    expect(chemieZahlPruefen('R2', 'Der pH-Wert beträgt 4,67.', '4,76 + lg(9 : 11)', '4,67', false)).toMatch(/als falsch angegeben/)
    // Wert muss im Text stehen, Rechnung und Wert gehören zusammen
    expect(chemieZahlPruefen('R3', 'pH ≈ 2,6', '-lg(2,5 · 10^(-3))', '2,60')).toMatch(/steht nicht im Text/)
    expect(chemieZahlPruefen('R3', 'pH ≈ 2,60', '', '2,60')).toMatch(/fehlt die Rechnung/)
    expect(chemieZahlPruefen('R3', 'Molare Masse 18 g/mol', '2 · M(H) + M(O)', '18')).toBeNull()
  })
})
