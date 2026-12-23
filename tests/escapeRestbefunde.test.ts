import { describe, expect, it } from 'vitest'
import {
  befundGewicht,
  escapeProbeBefunde,
  ohneKombinatorik,
  probeHinweis,
  probeMischen,
  probeUmnummern,
  wortBefundeErsetzen,
  verfasserWortTreffer,
  wortFamilieDrin,
  type ProbeErgebnis
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeProbe'
import { baueVerfasser, leitjahreAus, leitjahreRegel } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeGeschichte'
import { verteiltGeschichte, type FachRaetselAntwort } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeFach'
import { baueVerteilt } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeGezeichnet'
import { bezuegeErgaenzen, escapeBloecke, standardEscape } from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { EscapeBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

/* Restbefunde der Escape-Räume (23.12.2026, abgestimmt): Punkte 4–7 */
const A = (x: unknown): FachRaetselAntwort => x as FachRaetselAntwort
const meta = {
  subjectId: 'geschichte',
  subjectLabel: 'Geschichte',
  grade: 8,
  topic: 'Französische Revolution',
  learningGoals: '',
  priorKnowledge: '',
  sheetType: 'uebung',
  schoolTypeName: 'Gymnasium'
} as unknown as WorksheetMeta

describe('Rauschfilter im Probelauf', () => {
  it('reine Kombinatorik fällt weg, inhaltliche Gründe bleiben', () => {
    expect(
      ohneKombinatorik('Da jede Stelle nur drei Möglichkeiten hat, könnte man den Code durch Ausprobieren erraten; die Zusatzrechnung verhindert das nicht.')
    ).toBe('die Zusatzrechnung verhindert das nicht.')
    expect(ohneKombinatorik('Bei sechs Aussagen gäbe es 64 mögliche Codes.')).toBe('')
    expect(
      ohneKombinatorik('Da genau drei von sieben Zeilen falsch sein sollen, gibt es nur 35 mögliche Zeilenkombinationen; Zeile 2 fällt zudem sofort auf.')
    ).toBe('Zeile 2 fällt zudem sofort auf.')
    expect(ohneKombinatorik('Das Wort „Lohn" verrät den Gesellen.')).toBe('Das Wort „Lohn" verrät den Gesellen.')
  })
  it('Mehrdeutig ohne Folgen für den Code ist ein Hinweis, mit Folgen ein Befund (23.12.2026)', () => {
    const sicht = [{ nr: 1, titel: 'T', sicht: 'x', code: '123', form: 'urteil' }]
    const e = escapeProbeBefunde(
      {
        raetsel: [
          {
            nr: '1',
            code: '123',
            schritteJeZiffer: '2',
            mehrdeutig: [
              { stelle: '„volle Jahre" verlangt eigentlich Tagesdaten', andererCode: 'nein' },
              { stelle: '„nach 1800" kann 1801 oder 1810 heißen', andererCode: 'ja' }
            ]
          }
        ]
      },
      sicht as never,
      4,
      false,
      []
    )
    expect(e.befunde.get(1)).toEqual(['Mehrdeutig: „nach 1800" kann 1801 oder 1810 heißen'])
    expect(e.hinweise.get(1)?.join(' ')).toMatch(/ohne Folgen für den Code: „volle Jahre"/)
  })
  it('Hinweis an gerettete Rätsel', () => {
    const e = probeHinweis({ befunde: new Map(), hinweise: new Map(), ok: true, text: '', nrs: [1] }, [2], 'Erst in der Rettungsrunde gültig.')
    expect(e.nrs).toEqual([1, 2])
    expect(e.text).toMatch(/Rätsel 2: .*Erst in der Rettungsrunde gültig/)
  })
  it('kein Befund „Ratbar", wenn nur Kombinatorik genannt ist', () => {
    const sicht = [{ nr: 1, titel: 'T', sicht: 'x', code: '123', form: 'urteil' }]
    const e = escapeProbeBefunde(
      { raetsel: [{ nr: '1', code: '123', schritteJeZiffer: '2', raten: 'Es gibt nur 27 Kombinationen, man könnte sie durchprobieren.' }] },
      sicht as never,
      4,
      false,
      []
    )
    expect(e.ok).toBe(true)
    expect(e.nrs).toEqual([1])
    expect(e.text).toBe('Rätsel 1: Stufe erreicht.')
  })
})

describe('Einzelrunde: Probelauf mischen', () => {
  const erg = (b: Record<number, string[]>): ProbeErgebnis => ({
    befunde: new Map(Object.entries(b).map(([k, v]) => [Number(k), v])),
    hinweise: new Map(),
    ok: false,
    text: '',
    nrs: [1, 2, 3]
  })
  it('übernommen nur für die besseren Rätsel, Text neu', () => {
    const alt = erg({ 1: ['Mehrdeutig: a'], 2: ['Zu offensichtlich: b', 'Ratbar: c'], 3: [] })
    const neu = erg({ 1: ['Mehrdeutig: x', 'Ratbar: y'], 2: [], 3: ['Mehrdeutig: z'] })
    const m = probeMischen(alt, neu, new Set([2]))
    expect(m.befunde.get(1)).toEqual(['Mehrdeutig: a'])
    expect(m.befunde.get(2)).toEqual([])
    expect(m.befunde.get(3)).toEqual([])
    expect(m.ok).toBe(false)
    expect(m.text).toBe('Rätsel 1: Mehrdeutig: a · Rätsel 2: Stufe erreicht. · Rätsel 3: Stufe erreicht.')
    expect(befundGewicht(erg({ 1: ['Fachfehler: f', 'Ratbar: r'] }), 1)).toBe(11)
    expect(befundGewicht(null, 1)).toBe(Infinity)
  })
  it('nach dem Entfernen rücken die Befunde mit auf', () => {
    const alt = erg({ 1: ['Mehrdeutig: weg'], 2: ['Mehrdeutig: datieren'], 3: ['Mehrdeutig: urteil'] })
    const neu = probeUmnummern(
      alt,
      new Map([
        [2, 1],
        [3, 2]
      ])
    )
    expect(neu.befunde.get(1)).toEqual(['Mehrdeutig: datieren'])
    expect(neu.befunde.get(2)).toEqual(['Mehrdeutig: urteil'])
    expect(neu.befunde.has(3)).toBe(false)
    expect(neu.nrs).toEqual([1, 2])
    expect(neu.text).toBe('Rätsel 1: Mehrdeutig: datieren · Rätsel 2: Mehrdeutig: urteil')
  })
  it('Wortlaut-Befunde nach dem Umschreiben ersetzt, andere bleiben', () => {
    const alt = erg({ 1: [], 2: ['Mehrdeutig: a', 'Ratbar über ein Wort: Auszug 1 …'], 3: [] })
    const neu = wortBefundeErsetzen(alt, new Map())
    expect(neu.befunde.get(2)).toEqual(['Mehrdeutig: a'])
    expect(neu.text).toBe('Rätsel 1: Stufe erreicht. · Rätsel 2: Mehrdeutig: a · Rätsel 3: Stufe erreicht.')
    const ok = wortBefundeErsetzen(erg({ 2: ['Ratbar über ein Wort: x'] }), new Map())
    expect(ok.ok).toBe(true)
  })
})

describe('Wer schrieb was? – Wort gezielt ersetzen', () => {
  it('Treffer nur bei richtiger Ziffer an derselben Stelle', () => {
    const sicht = [{ nr: 2, titel: 'T', sicht: 'x', code: '473', form: 'verfasser' }]
    const t = verfasserWortTreffer(
      {
        zuordnungen: [
          { nr: '2', auszug: '1', ziffer: '4', wort: 'Werkstatt' },
          { nr: '2', auszug: '2', ziffer: '1', wort: 'Gebet' },
          { nr: '2', auszug: '3', ziffer: '', wort: '' }
        ]
      },
      sicht as never,
      3
    )
    expect(t).toEqual([{ nr: 2, auszug: 0, wort: 'Werkstatt' }])
    expect(verfasserWortTreffer({ zuordnungen: [{ nr: '2', auszug: '1', ziffer: '4', wort: 'W' }] }, sicht as never, 2)).toEqual([])
  })
  it('Wortfamilie: Stamm erkannt, kurze Wörter nur genau', () => {
    expect(wortFamilieDrin('Die Werkstätten standen still.', 'Werkstatt')).toBe(true)
    expect(wortFamilieDrin('In der Schuhmacherwerkstatt war es kalt.', 'Werkstatt')).toBe(true)
    expect(wortFamilieDrin('Mein Meister zahlt wenig.', 'Werkstatt')).toBe(false)
    expect(wortFamilieDrin('Ich bete jeden Tag.', 'Gebet')).toBe(false)
    expect(wortFamilieDrin('Das Gebet hilft.', 'Gebet')).toBe(true)
  })
})

describe('Wer schrieb was? – Steckbriefe ab Stufe 4', () => {
  const auszuege = [
    {
      text: 'Wir arbeiten vierzehn Stunden, und am Ende reicht der Lohn kaum für Brot.',
      verfasser: 'Pariser Geselle',
      merkmal: 'Not',
      merkmal2: 'fremder Lohn',
      zweitkandidat: 'Pariser Schuhmacher',
      steckbrief: 'verdient Tageslohn bei einem anderen und hofft auf Eigenes'
    },
    {
      text: 'Gott hat jedem seinen Platz gegeben; wer daran rüttelt, versündigt sich.',
      verfasser: 'Bischof von Lyon',
      merkmal: 'Ständeordnung verteidigt',
      merkmal2: 'religiöse Begründung',
      zweitkandidat: 'Adliger Gutsherr',
      steckbrief: 'gehört zum ersten Stand und lebt von den Einnahmen der Kirche'
    },
    {
      text: 'Meine Werkstatt steht still, das Brot kostet einen halben Tageslohn.',
      verfasser: 'Pariser Schuhmacher',
      merkmal: 'Not',
      merkmal2: 'eigene Werkstatt',
      zweitkandidat: 'Pariser Geselle',
      steckbrief: 'besitzt einen kleinen Laden in der Stadt und verkauft selbst Gefertigtes'
    },
    {
      text: 'Ich habe die Rechte meiner Familie seit Jahrhunderten geerbt.',
      verfasser: 'Adliger Gutsherr',
      merkmal: 'Privilegien',
      merkmal2: 'Erbe der Familie',
      zweitkandidat: 'Bischof von Lyon',
      steckbrief: 'erbt Land und Vorrechte und lässt andere die Felder bestellen'
    }
  ]
  const r = (x: object = {}) =>
    A({ auszuege, ablenkerVerfasser: ['Englischer Kaufmann'], ablenkerSteckbriefe: ['handelt mit Waren über das Meer und besucht fremde Häfen'], ...x })
  it('Kasten zeigt Lagen statt Berufe, Lösung nennt beides', () => {
    const g = baueVerfasser(r(), 3, createRng(4), 4)
    expect(g.probleme).toEqual([])
    expect(g.kasten).toHaveLength(5)
    expect(g.kasten!.join(' ')).not.toMatch(/Geselle|Bischof|Schuhmacher|Gutsherr|Kaufmann/)
    expect(g.kasten!.join(' ')).toMatch(/handelt mit Waren über das Meer/)
    const json = JSON.stringify(g.bloecke)
    expect(json).toMatch(/Lebenslage der Verfasser/)
    expect(json).toMatch(/Pariser Geselle \(„verdient Tageslohn/)
  })
  it('Echo: Steckbrief wiederholt ein Wort seines Auszugs → Hinweis, Füllwörter zählen nicht', () => {
    const echo = auszuege.map((a, i) => (i === 3 ? { ...a, steckbrief: 'hat Rechte und Land seit Jahrhunderten in der Familie' } : a))
    expect(baueVerfasser(r({ auszuege: echo }), 3, createRng(4), 4).probleme.join(' ')).toMatch(/Steckbrief zu Auszug 4 wiederholt ein Wort des Auszugs/)
    const fuell = auszuege.map((a, i) => (i === 3 ? { ...a, steckbrief: 'erbt Land und Vorrechte, keine eigene Arbeit auf einem Acker' } : a))
    expect(baueVerfasser(r({ auszuege: fuell }), 3, createRng(4), 4).probleme).toEqual([])
  })
  it('Stufe 3 bleibt bei Namen', () => {
    const g = baueVerfasser(r(), 3, createRng(4), 3)
    expect(g.kasten!.join(' ')).toMatch(/Pariser Geselle/)
  })
  it('fehlender oder verräterischer Steckbrief → Namen und Hinweis, Code bleibt', () => {
    const ohne = baueVerfasser(r({ ablenkerSteckbriefe: [] }), 3, createRng(4), 4)
    expect(ohne.code).toHaveLength(4)
    expect(ohne.probleme.join(' ')).toMatch(/Zu „Englischer Kaufmann" fehlt ein Steckbrief/)
    expect(ohne.kasten!.join(' ')).toMatch(/Englischer Kaufmann/)
    const verraet = baueVerfasser(
      r({ auszuege: auszuege.map((a, i) => (i === 1 ? { ...a, steckbrief: 'ein Bischof, der vom Zehnten lebt und predigt' } : a)) }),
      3,
      createRng(4),
      4
    )
    expect(verraet.probleme.join(' ')).toMatch(/Steckbrief zu „Bischof von Lyon" nennt den Verfasser/)
    expect(verraet.code).toHaveLength(4)
  })
})

describe('Leitjahre (blinde KI-Liste)', () => {
  it('Liste säubern und Regel', () => {
    const l = leitjahreAus({
      jahre: [
        { jahr: '1789', ereignis: 'Sturm auf die Bastille' },
        { jahr: '1789', ereignis: 'doppelt' },
        { jahr: '1792–1793', ereignis: 'Spanne' },
        { jahr: '1799', ereignis: 'Staatsstreich' },
        { jahr: '44', ereignis: 'zu kurz' }
      ]
    })
    expect(l).toEqual([
      { jahr: '1789', ereignis: 'Sturm auf die Bastille' },
      { jahr: '1799', ereignis: 'Staatsstreich' }
    ])
    expect(leitjahreRegel(l)).toMatch(/^BEKANNTE JAHRE DES THEMAS.*1789 \(Sturm auf die Bastille\), 1799 \(Staatsstreich\)\. Kein Code/)
    expect(leitjahreRegel([])).toBe('')
    expect(leitjahreAus(null)).toEqual([])
  })
  const einstieg = { titel: 'G', text: 'Ihr seid im Archiv eingeschlossen. Nur wer die Akten prüft, kommt hinaus.' }
  const textfehler = {
    form: 'textfehler',
    titel: 'Ausstellungstext',
    einleitung: 'Ein Entwurf.',
    tipp1: 'a',
    tipp2: 'b',
    tipp3: 'c',
    textzeilen: [
      'Die Revolution begann in Paris.',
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
  const verteilt = {
    form: 'verteilt',
    titel: 'Der Beschluss',
    einleitung: 'Drei Karten.',
    tipp1: 'a',
    tipp2: 'b',
    tipp3: 'c',
    infokarten: [
      '1787 scheiterte die Versammlung der Notabeln.',
      'Acht Jahre danach gab sich das Land eine neue Verfassung.',
      'Sie beendete die Schreckensherrschaft.'
    ],
    frage: 'In welchem Jahr kam die neue Verfassung?',
    rechnung: '1787 + 8'
  }
  it('Code = bekanntes Jahr → Befund und Prüfbericht; ohne Liste kein Befund', () => {
    const setup = { ...standardEscape('geschichte'), formen: ['verteilt', 'textfehler'] as never, stufe: 2 as const }
    const raum = { titel: 'T', geschichte: einstieg, vorkenntnisse: '', raetsel: [verteilt, textfehler] }
    const ohne = escapeBloecke(meta, setup, raum as never, 3)
    const codes = (ohne.bloecke.filter((b) => b.type === 'escape' && b.rolle === 'raetsel') as EscapeBlock[]).map((b) => b.code)
    expect(codes).toContain('1795')
    expect(ohne.probleme.join(' ')).not.toMatch(/bekanntes Jahr/)
    const mit = escapeBloecke(meta, setup, { ...raum, leitjahre: [{ jahr: '1795', ereignis: 'Direktorialverfassung' }] } as never, 3)
    expect(mit.probleme.join(' ')).toMatch(/Der Code 1795 ist ein bekanntes Jahr des Themas \(Direktorialverfassung\)/)
    const bericht = (mit.bloecke[0] as EscapeBlock).bericht!.pruefungen.find((p) => p.name === 'Bekannte Jahre des Themas')!
    expect(bericht.ok).toBe(false)
    const anders = escapeBloecke(meta, setup, { ...raum, leitjahre: [{ jahr: '1789', ereignis: 'Bastille' }] } as never, 3)
    expect(anders.probleme.join(' ')).not.toMatch(/bekanntes Jahr/)
    expect((anders.bloecke[0] as EscapeBlock).bericht!.pruefungen.find((p) => p.name === 'Bekannte Jahre des Themas')!.ok).toBe(true)
  })
})

describe('Rechnung mit angehängtem Ergebnis (Probe-Raum Weimar)', () => {
  it('„= 1795" fällt weg, ein falsches Ergebnis wird gemeldet', () => {
    const setup = { ...standardEscape('geschichte'), formen: ['verteilt'] as never, stufe: 2 as const }
    const v = (rechnung: string) => ({
      form: 'verteilt',
      titel: 'Der Beschluss',
      einleitung: 'Drei Karten.',
      tipp1: 'a',
      tipp2: 'b',
      tipp3: 'c',
      infokarten: [
        '1787 scheiterte die Versammlung der Notabeln.',
        'Acht Jahre danach gab sich das Land eine neue Verfassung.',
        'Sie beendete die Schreckensherrschaft.'
      ],
      frage: 'In welchem Jahr kam die neue Verfassung?',
      rechnung
    })
    const raum = (rechnung: string) => ({ titel: 'T', geschichte: { titel: 'G', text: 'Im Archiv.' }, vorkenntnisse: '', raetsel: [v(rechnung)] })
    const gut = escapeBloecke(meta, setup, raum('1787 + 8 = 1795') as never, 3)
    expect((gut.bloecke.find((b) => b.type === 'escape' && b.rolle === 'raetsel') as EscapeBlock).code).toBe('1795')
    expect(gut.probleme.join(' ')).not.toMatch(/auswerten|geht nicht auf/)
    expect(escapeBloecke(meta, setup, raum('1787 + 8 = 1796') as never, 3).probleme.join(' ')).toMatch(/geht nicht auf/)
  })
})

describe('Stufe 5: Mini-Schritte und volle Verkettung', () => {
  it('Infokarten mit „+ 1" auf Stufe 5 beanstandet, auf Stufe 4 nicht', () => {
    const r = A({
      form: 'verteilt',
      titel: 'T',
      einleitung: 'E',
      infokarten: ['1791 floh der König.', 'Ein Jahr danach fiel die Monarchie.', 'Wieder ein Jahr danach starb er.'],
      frage: 'In welchem Jahr starb der König?',
      rechnung: '1791 + 1 + 1'
    })
    expect(verteiltGeschichte(baueVerteilt(r as never, 4), r, 4, 5).probleme.join(' ')).toMatch(/Mini-Schritt/)
    expect(verteiltGeschichte(baueVerteilt(r as never, 4), r, 4, 4).probleme.join(' ')).not.toMatch(/Mini-Schritt/)
  })
  it('Quelle eines KI-Bezugs auf ein inneres Ergebnis darf selbst verknüpft werden', () => {
    const g = (code: string) => ({ bloecke: [], code, herleitung: 'h', schritte: ['Der Code.'], probleme: [] })
    const gebaut = [
      { nr: 1, g: g('4821') },
      { nr: 2, g: g('3571') },
      { nr: 3, g: g('912') },
      { nr: 4, g: g('6634') }
    ]
    // KI-Bezug 2 → 3 über das Wort „Bastille" (inneres Ergebnis): Rätsel 2 ist trotzdem ein Ziel
    const neu = bezuegeErgaenzen(gebaut, [{ von: 2, nach: 3, wert: 'Bastille' }], 3, 5, false, false, createRng(2))
    expect(neu.map((b) => b.nach).sort()).toEqual([2, 4])
    // Bezug auf den Code selbst: Rätsel 2 bleibt unverändert
    const gebaut2 = gebaut.map((x) => ({ ...x, g: g(x.nr === 2 ? '3571' : x.g.code) }))
    gebaut2[0].g.code = '4821'
    const neu2 = bezuegeErgaenzen(gebaut2, [{ von: 2, nach: 3, wert: '3571' }], 3, 5, false, false, createRng(2))
    expect(neu2.map((b) => b.nach)).not.toContain(2)
    // Wert = Code, aber der Hinweis meint das innere Ergebnis (Probe-Raum Revolution): verknüpfbar; „Code" im Hinweis: nicht
    const jahr = gebaut.map((x) => ({ ...x, g: g(x.nr === 2 ? '1797' : x.g.code) }))
    const neu3 = bezuegeErgaenzen(
      jahr,
      [{ von: 2, nach: 3, wert: '1797', hinweis: 'Nutzt das gesuchte Jahr des Staatsstreichs.' }],
      3,
      5,
      false,
      false,
      createRng(2)
    )
    expect(neu3.map((b) => b.nach)).toContain(2)
    const code = gebaut.map((x) => ({ ...x, g: g(x.nr === 2 ? '1797' : x.g.code) }))
    const neu4 = bezuegeErgaenzen(code, [{ von: 2, nach: 3, wert: '1797', hinweis: 'Nehmt den Code aus Rätsel 2.' }], 3, 5, false, false, createRng(2))
    expect(neu4.map((b) => b.nach)).not.toContain(2)
  })
})
