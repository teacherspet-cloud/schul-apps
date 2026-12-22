import { describe, expect, it, vi } from 'vitest'

// Der Systemauftrag braucht das volle Lernprofil – für „Rätsel neu erzeugen" mit Attrappe genügt ein leerer
vi.mock('../src/renderer/src/modules/arbeitsblatt/generation/prompts', async (orig) => ({ ...(await orig<object>()), systemPrompt: () => '' }))
import {
  escapeBloecke,
  escapeKette,
  lueckenKollision,
  type EscapeAntwort,
  type EscapeRaetselAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { alsDu } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeBasis'
import {
  baueKreuzzahl,
  baueLabyrinth,
  baueLochschablone,
  kreuzAnordnung,
  kreuzGitter,
  zahlenMuster,
  labyrinthAlleWege
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeNeu'
import {
  artPasst,
  escapeMinuten,
  geschichteProbleme,
  wiederholungen,
  wortZuNah,
  type RechenItem
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeQualitaet'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { EscapeBlock, EscapeSetup, TaskBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

/**
 * Umbau des Escape-Room-Generators (17.12.2026): Stufen, Umkehraufgaben, Bezüge zwischen Rätseln, positionsabhängiger
 * Lückencode, Berichtigung in der Fehlersuche, neue Formen (Labyrinth, Kreuzzahl, Lochschablone), Suchmodus, Bericht.
 */
const meta = {
  grade: 10,
  sheetType: 'uebung',
  schoolTypeName: 'Gymnasium',
  topic: 'Exponentielles Wachstum',
  subjectId: 'mathematik'
} as unknown as WorksheetMeta

const leer: EscapeRaetselAntwort = { form: 'tabelle', titel: '', einleitung: '', tipp1: 'a', tipp2: 'b', tipp3: 'c' }

const tabelle: EscapeRaetselAntwort = {
  ...leer,
  form: 'tabelle',
  titel: 'Die Petrischalen',
  einleitung: 'Die Messprotokolle sind lückenhaft.',
  teile: [
    {
      situation: 'Eine Bakterienkultur, stündlich gemessen.',
      term: '50 · 2^x',
      xName: 'Zeit x in h',
      yName: 'Bakterien',
      xWerte: ['0', '1', '2', '3', '4', '5', '6']
    },
    { situation: 'Hefezellen in einer Nährlösung.', term: '64 · 1,5^x', xName: 'Zeit x in h', yName: 'Anzahl', xWerte: ['0', '1', '2', '3', '4', '5', '6'] },
    { situation: 'Ein Wirkstoff wird abgebaut.', term: '6400 · 0,5^x', xName: 'Zeit x in Tagen', yName: 'Menge in mg', xWerte: ['0', '1', '2', '3', '4', '5'] }
  ]
}

const fehler: EscapeRaetselAntwort = {
  ...leer,
  form: 'fehler',
  titel: 'Die falschen Notizen',
  teile: [
    {
      aufgabe: 'Ein Bestand von 200 wächst um 50 % je Stunde. Wie groß ist er nach 3 Stunden?',
      zeilen: [
        { text: 'Anfangswert: 200', rechnung: '', ergebnis: '' },
        { text: 'Faktor: 1,05', rechnung: '', ergebnis: '' },
        { text: '200 · 1,05³ ≈ 231,5', rechnung: '200 · 1,05^3', ergebnis: '231,5' }
      ],
      fehlerZeile: '2',
      erklaerung: '50 % sind der Faktor 1,5.',
      korrektur: '200 · 1,5^3'
    },
    {
      aufgabe: 'Ein Kapital von 1000 € wird 2 Jahre mit 10 % verzinst.',
      zeilen: [
        { text: 'Faktor: 1,1', rechnung: '', ergebnis: '' },
        { text: '1000 · 1,1 · 2 = 2200', rechnung: '1000 · 1,1 · 2', ergebnis: '2200' },
        { text: 'Nach 2 Jahren: 2200 €', rechnung: '', ergebnis: '' }
      ],
      fehlerZeile: '2',
      erklaerung: 'Hoch 2 statt mal 2.',
      korrektur: '1000 · 1,1^2'
    },
    {
      aufgabe: 'Ein Stoff von 800 mg halbiert sich täglich. Wie viel ist nach 4 Tagen übrig?',
      zeilen: [
        { text: 'Faktor: 0,5', rechnung: '', ergebnis: '' },
        { text: '800 · 0,5³ = 100', rechnung: '800 · 0,5^3', ergebnis: '100' },
        { text: 'Nach 4 Tagen: 100 mg', rechnung: '', ergebnis: '' }
      ],
      fehlerZeile: '2',
      erklaerung: 'Hochzahl 4, nicht 3.',
      korrektur: '800 · 0,5^4'
    }
  ]
}

const sortieren: EscapeRaetselAntwort = {
  ...leer,
  form: 'sortieren',
  titel: 'Die Laborkarten',
  loesungswort: 'PINSEL',
  karten: [
    { text: 'Eine Kultur mit 80 Zellen wächst mit dem Faktor 2 je Stunde. Nach wie vielen Stunden sind es 2560?', rechnung: '5', art: 'zeit', bezug: '' },
    { text: 'Nach 3 Tagen sind es 1350 Sporen, Faktor 1,5 je Tag. Wie viele waren es zu Beginn?', rechnung: '1350 / 1,5^3', art: 'anfang', bezug: '' },
    { text: 'Ein Guthaben wächst in 2 Jahren von 2500 € auf 2704 €. Um wie viel Prozent je Jahr?', rechnung: '4', art: 'prozent', bezug: '' },
    { text: 'Ein Bestand wächst in 2 Wochen von 300 auf 1200. Wie groß ist der Wachstumsfaktor je Woche?', rechnung: '2', art: 'faktor', bezug: '' },
    {
      text: 'Nehmt Startwert und Faktor der Hefezellen aus Rätsel 1. Wie viele Zellen sind es nach 4 Stunden?',
      rechnung: '64 · 1,5^4',
      art: 'wert',
      bezug: '1'
    },
    {
      text: 'Angebot A: 1000 € wachsen 2 Jahre mit dem Faktor 1,2. Angebot B: 1000 € plus 2 · 200 €. Um wie viel Euro ist A besser?',
      rechnung: '1000 · 1,2^2 - (1000 + 2 · 200)',
      art: 'vergleich',
      bezug: ''
    }
  ]
}

const labyrinth: EscapeRaetselAntwort = {
  ...leer,
  form: 'labyrinth',
  titel: 'Der Lüftungsschacht',
  taeuschAussagen: [
    { text: 'Täuschaussage A', wahr: 'wahr' },
    { text: 'Täuschaussage B', wahr: 'falsch' },
    { text: 'Täuschaussage C', wahr: 'wahr' },
    { text: 'Täuschaussage D', wahr: 'falsch' }
  ],
  aussagen: [
    { text: 'Bei einer Abnahme um 20 % je Jahr ist der Faktor 0,8.', wahr: 'wahr', rechnung: '', behauptet: '', art: 'sonstiges' },
    { text: '500 · 1,1² = 600', wahr: 'falsch', rechnung: '500 · 1,1^2', behauptet: '600', art: 'vergleich' },
    { text: '300 · 2³ = 2400', wahr: 'wahr', rechnung: '300 · 2^3', behauptet: '2400', art: 'vergleich' },
    {
      text: 'Bei 5 % Zunahme je Jahr verdoppelt sich ein Betrag in 10 Jahren genau (1,05^10 = 2).',
      wahr: 'falsch',
      rechnung: '1,05^10',
      behauptet: '2',
      art: 'vergleich'
    },
    { text: 'Ein Faktor von 1,25 bedeutet 25 % Zunahme.', wahr: 'wahr', rechnung: '', behauptet: '', art: 'sonstiges' }
  ]
}

const luecken: EscapeRaetselAntwort = {
  ...leer,
  form: 'luecken',
  titel: 'Der Merkzettel',
  saetze: [
    'Der Bestand wird je Zeitschritt mit dem [[Wachstumsfaktor]] multipliziert.',
    'Ist der Faktor kleiner als 1, spricht man von [[Abnahme]].',
    'Die Zeit bis zur Verdopplung heißt [[Verdopplungszeit]].',
    'Der Wert bei x = 0 ist der [[Anfangswert]].'
  ],
  ablenker: ['Steigung', 'Achsenabschnitt']
}

const antwort: EscapeAntwort = {
  titel: 'Ausbruch aus dem Labor',
  geschichte: {
    titel: 'Im Labor eingeschlossen',
    text: 'Die Tür fällt ins Schloss. Jedes gelöste Rätsel liefert einen Code, der das nächste Rätsel öffnet. Beginnt mit dem ersten Rätsel.'
  },
  vorkenntnisse: 'Exponentialfunktionen',
  raetsel: [tabelle, fehler, sortieren, labyrinth, luecken]
}
const setup: EscapeSetup = { formen: ['tabelle', 'fehler', 'sortieren', 'labyrinth', 'luecken'], geschichte: '', gruppe: '2–4', stufe: 3 }

describe('Stufe 3: Umkehraufgaben, Bezüge, Berichtigung', () => {
  const g = escapeBloecke(meta, setup, antwort, 11)
  const { glieder } = escapeKette(g.bloecke)
  it('baut ohne Befund und mit Bericht', () => {
    expect(g.probleme, g.probleme.join('\n')).toEqual([])
    const einstieg = g.bloecke[0] as EscapeBlock
    expect(einstieg.bericht?.stufe).toBe(3)
    expect(einstieg.bericht?.abhaengigkeiten).toEqual([{ von: 1, nach: 3, wert: '64, 1,5' }])
    expect(einstieg.bericht?.anteilWert).toBeLessThanOrEqual(0.4)
    expect(einstieg.bericht?.pruefungen.every((p) => p.art === 'heuristisch' || p.ok)).toBe(true)
  })
  it('Fehlersuche: Code = Fehlerzeilen 1 und 2, dann das berichtigte Ergebnis von Lösung 3', () => {
    expect(glieder[1].code).toBe('2250')
  })
  it('Rätsel mit Bezug trägt den Wert, Hilfekarte nennt ihn (keine Sackgasse)', () => {
    const kopf = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.form === 'sortieren')!
    expect(kopf.bezuege).toEqual([{ von: 1, wert: '64, 1,5' }])
    const hilfe = g.bloecke.find((b) => b.type === 'scaffold' && b.title.includes('Laborkarten'))
    expect(JSON.stringify(hilfe)).toContain('Aus Rätsel 1 braucht ihr 64 bzw. 1,5')
  })
  it('meldet: Faktor in der Situation, fehlende Berichtigung, Bezug ohne Quelle, falsche Umkehrart', () => {
    const kaputt: EscapeAntwort = {
      ...antwort,
      raetsel: [
        { ...tabelle, teile: tabelle.teile!.map((t, i) => (i === 0 ? { ...t, situation: 'Bakterien verdoppeln sich, Faktor 2 je Stunde.' } : t)) },
        { ...fehler, teile: fehler.teile!.map((t, i) => (i === 2 ? { ...t, korrektur: '' } : t)) },
        {
          ...sortieren,
          karten: sortieren.karten!.map((k, i) =>
            i === 4 ? { ...k, rechnung: '77 · 1,5^4' } : i === 1 ? { ...k, text: 'Wie viele Sporen waren es zu Beginn?' } : k
          )
        },
        labyrinth,
        luecken
      ]
    }
    const p = escapeBloecke(meta, setup, kaputt, 3).probleme.join('\n')
    expect(p).toMatch(/nennt den Faktor \(2\)/)
    expect(p).toMatch(/Berichtigung \(korrektur\) fehlt/)
    expect(p).toMatch(/77 kommt weder im Text noch in Rätsel 1 vor/)
    expect(p).toMatch(/ist als anfang angegeben, lässt sich aber aus den genannten Zahlen nicht so lösen/)
  })
  it('Geschichte gegen die Mechanik', () => {
    expect(geschichteProbleme('Für jedes gelöste Rätsel erscheint ein Teil des Codes. Die Zeitmessung läuft.', 5)).toHaveLength(2)
    expect(geschichteProbleme('Fünf Umschläge liegen bereit.', 4)[0]).toMatch(/fünf Umschläge/i)
    expect(geschichteProbleme('Jeder Code öffnet das nächste Rätsel.', 4)).toEqual([])
  })
  it('Lösungswort: Fachbegriffe und Wörter aus der Geschichte sind zu leicht', () => {
    expect(wortZuNah('FAKTOR', [])).toMatch(/Fach- oder Spielbegriff/)
    expect(wortZuNah('KOMPASS', ['Im Labor liegt ein Kompass.'])).toMatch(/steht schon/)
    expect(wortZuNah('PINSEL', ['Labor'])).toBeNull()
  })
  it('Wiederholungen: gleiche Rechnung mit anderen Worten', () => {
    const it0 = (marke: string, text: string, rechnung: string): RechenItem => ({ nr: 1, marke, text, rechnung, wert: 1024, art: 'wert', bezug: 0 })
    const w = wiederholungen([it0('A', '16 Datenpakete verdoppeln sich 6 Mal', '16 · 2^6'), it0('B', 'Sechsmal verdoppeln sich 16 Pakete', '16 · 2^6')], 3)
    expect(w[0]).toMatch(/dieselbe Rechnung/)
  })
  it('Umkehrarten aus sichtbaren Zahlen', () => {
    expect(artPasst('zeit', ['80 Zellen, Faktor 2 je Stunde. Wann 2560?'], 5)).toBe(true)
    expect(artPasst('zeit', ['80 Zellen, Faktor 2 je Stunde. Wann 2560?'], 4)).toBe(false)
    expect(artPasst('prozent', ['von 2500 auf 2704 in 2 Jahren'], 4)).toBe(true)
    expect(artPasst('faktor', ['von 300 auf 1200 in 2 Wochen'], 2)).toBe(true)
  })
  it('Dauer aus Formen und Stufe', () => {
    const leicht = escapeMinuten(['tabelle', 'luecken'], 1)
    const schwer = escapeMinuten(['tabelle', 'luecken'], 5)
    expect(schwer.von).toBeGreaterThan(leicht.von)
  })
})

describe('Neue Formen', () => {
  it('Labyrinth: genau ein Weg, Türen ergeben den Code, falsch bewertete Aussage wird erkannt', () => {
    const g = baueLabyrinth(labyrinth, 4, createRng(5))
    expect(g.probleme, g.probleme.join('\n')).toEqual([])
    const m = g.material as Extract<NonNullable<typeof g.material>, { art: 'labyrinth' }>
    expect(m.stationen.map((s) => (s.richtig === 'wahr' ? s.wahr : s.falsch)).join('')).toBe(g.code)
    // 21.12.2026: keine beschrifteten Sackgassen mehr – Täuschfelder und mehrere Ausgänge mit derselben Prüfzahl
    expect(m.sackgassen ?? []).toEqual([])
    expect(m.taeusch!.length).toBe(4)
    expect(m.ausgaenge!.filter((a) => a.echt)).toHaveLength(1)
    expect(m.ausgaenge!.length).toBeGreaterThanOrEqual(3)
    const echt = m.ausgaenge!.find((a) => a.echt)!.feld
    m.stationen.forEach((s, i) => {
      const weiter = s.richtig === 'wahr' ? s.zielWahr : s.zielFalsch
      expect(weiter).toBe(i + 1 < m.stationen.length ? m.stationen[i + 1].feld : echt)
    })
    // Nur der richtige Weg kommt an einem Ausgang auf die Prüfzahl; falsche Wege sind gleich lang wie der richtige
    const wege = labyrinthAlleWege({ stationen: m.stationen as never, taeusch: m.taeusch!, ausgaenge: m.ausgaenge! })
    const summe = (z: string[]): number => z.reduce((n, x) => n + Number(x), 0)
    const treffer = wege.filter((w) => summe(w.zeichen) === m.pruefzahl)
    expect(treffer).toHaveLength(1)
    expect(treffer[0].zeichen.join('')).toBe(g.code)
    expect(wege.filter((w) => w.zeichen.length === g.code.length).length).toBeGreaterThan(3)
    // Jeder falsche Ausgang ist erreichbar (sonst wäre er als Attrappe erkennbar)
    for (const a of m.ausgaenge!) expect(wege.some((w) => w.ausgang === a.feld)).toBe(true)
    expect(JSON.stringify(g.bloecke)).toMatch(/nur EINER ist echt/)
    const falsch = baueLabyrinth({ ...labyrinth, aussagen: labyrinth.aussagen!.map((a, i) => (i === 2 ? { ...a, wahr: 'falsch' } : a)) }, 4, createRng(5))
    expect(falsch.probleme.join()).toMatch(/nachgerechnet aber wahr/)
  })
  it('Kreuzzahl: echtes Kreuzgitter (Kreuzung an jeder gleichen Ziffer), widerspruchsfrei, Code aus markierten Feldern', () => {
    const zahlen = ['1250', '0640', '6561', '1024', '4096', '6250', '5120', '2048', '8192', '2187', '7290', '3125']
    const lage = kreuzAnordnung(zahlen, createRng(3))
    expect(lage.length).toBeGreaterThanOrEqual(5)
    const gitter = kreuzGitter(lage)
    expect(gitter).not.toBeNull()
    // Waagerecht und senkrecht wechseln sich ab, jede Zahl höchstens einmal
    expect(new Set(lage.map((e) => e.zahl)).size).toBe(lage.length)
    expect(lage.some((e) => e.richtung === 'senkrecht')).toBe(true)
    // Kein Eintrag berührt einen parallelen seitlich: jedes Kästchen gehört höchstens einem waagerechten und einem senkrechten
    const zelle = (e: (typeof lage)[0], k: number): string => (e.richtung === 'waagerecht' ? `${e.r},${e.c + k}` : `${e.r + k},${e.c}`)
    const belegt = new Map<string, number>()
    for (const e of lage) for (let k = 0; k < e.zahl.length; k++) belegt.set(zelle(e, k), (belegt.get(zelle(e, k)) ?? 0) + 1)
    expect([...belegt.values()].every((n) => n <= 2)).toBe(true)
    // Mindestens eine Kreuzung mitten in einem Eintrag (keine Treppe mehr)
    expect(lage.some((e) => [...Array(e.zahl.length).keys()].slice(1, -1).some((k) => belegt.get(zelle(e, k)) === 2))).toBe(true)
    // Nummern wie im Kreuzworträtsel (Startkästchen in Lesereihenfolge)
    expect(lage.map((e) => e.nr)).toEqual([...lage.map((e) => e.nr!)].sort((a, b) => a - b))
    const r: EscapeRaetselAntwort = {
      ...leer,
      form: 'kreuzzahl',
      kreuzaufgaben: [
        ['1000 · 1,25', '1000 · 1,25'],
        ['5 · 2^10', '5 · 2^10'],
        ['3^8', '3^8'],
        ['2^10', '2^10'],
        ['4^6', '4^6'],
        ['10000 · 0,5^3', '10000 · 0,5^3'],
        ['2^11', '2^11'],
        ['2^13', '2^13'],
        ['3^7', '3^7'],
        ['10 · 3^6', '10 · 3^6'],
        ['5^5', '5^5'],
        ['4^5', '4^5']
      ].map(([text, rechnung]) => ({ text: `Berechne ${text}.`, rechnung, art: 'wert', bezug: '' }))
    }
    const g = baueKreuzzahl(r, 2, createRng(9))
    expect(g.probleme).toEqual([])
    const m = g.material as Extract<NonNullable<typeof g.material>, { art: 'kreuzzahl' }>
    const markiert = m.zellen.filter((z) => z.markiert).sort((a, b) => a.r - b.r || a.c - b.c)
    expect(markiert.map((z) => z.ziffer).join('')).toBe(g.code)
    expect(g.code).toMatch(/^[1-9]\d\d$/)
  })
  it('Kreuzzahl: Zahlenmuster werden erkannt und aussortiert (Befund Reaktionskinetik 22.12.2026: 123 → 345 → 567 …)', () => {
    for (const z of ['123', '345', '4321', '2468', '1111', '9753']) expect(zahlenMuster(z)).toBe(true)
    for (const z of ['128', '846', '1024', '6561', '463', '2187']) expect(zahlenMuster(z)).toBe(false)
    // Aufgaben wie im Raum der Lehrkraft (Ergebnisse 123, 345, 567, 789, 912, 234) plus sechs unauffällige
    const werte = ['211 - 88', '528 - 183', '842 - 275', '1127 - 338', '1583 - 671', '391 - 157', '3^8', '2^10', '4^6', '2^11', '3^7', '5^5']
    const r: EscapeRaetselAntwort = {
      ...leer,
      form: 'kreuzzahl',
      kreuzaufgaben: werte.map((rechnung) => ({ text: `Berechnet ${rechnung}.`, rechnung, art: 'wert', bezug: '' }))
    }
    const g = baueKreuzzahl(r, 2, createRng(4))
    expect(g.probleme).toEqual([])
    const m = g.material as Extract<NonNullable<typeof g.material>, { art: 'kreuzzahl' }>
    const eingetragen = new Set(g.genutzt.map((i) => i))
    // Keine der Musterzahlen 123, 345, 567, 789, 234 im Gitter (genug andere da) – 912 ist kein Muster
    expect([0, 1, 2, 3, 5].some((i) => eingetragen.has(i))).toBe(false)
    expect(m.eintraege.length).toBeGreaterThanOrEqual(4)
    expect(zahlenMuster(g.code)).toBe(false)
  })
  it('Lochschablone: Löcher zeilenweise = Lösungswort, Zahlen in den Löchern = richtige Ergebnisse', () => {
    const r: EscapeRaetselAntwort = {
      ...leer,
      form: 'lochschablone',
      loesungswort: 'GARTEN',
      kurzaufgaben: [
        ['2^5', '2 · 5'],
        ['3^4', '3 · 4'],
        ['100 · 1,5^2', '100 · 1,5 · 2'],
        ['50 · 2^3', '50 · 2 · 3'],
        ['1000 · 0,5^2', '1000 · 0,5 · 2'],
        ['7^2', '7 · 2']
      ].map(([rechnung, fehlrechnung]) => ({ text: `Berechne ${rechnung}.`, rechnung, fehlrechnung, art: 'wert', bezug: '' }))
    }
    const g = baueLochschablone(r, 3, createRng(2))
    expect(g.probleme).toEqual([])
    const m = g.material as Extract<NonNullable<typeof g.material>, { art: 'lochschablone' }>
    expect(m.zahlen).toHaveLength(m.groesse ** 2)
    // Unter den Löchern liegen die Ziffern des Codes (21.12.2026), sonst Zufallsziffern
    expect(m.buchstaben.filter((_, i) => m.loch[i]).join('')).toBe(g.code)
    expect(m.buchstaben.every((b) => /^\d$/.test(b))).toBe(true)
    expect(
      m.zahlen
        .filter((_, i) => m.loch[i])
        .map((z) => Number(z.replace(/\./g, '').replace(',', '.')))
        .sort((a, b) => a - b)
    ).toEqual([32, 49, 81, 225, 250, 400])
    expect(new Set(m.zahlen).size).toBe(m.zahlen.length)
  })
})

describe('Suchmodus und Einzelarbeit', () => {
  it('Rätsel gemischt (Start bleibt vorn), Kette folgt kettenNr', () => {
    const g = escapeBloecke(meta, { ...setup, ausgabe: 'suche' }, antwort, 4)
    const reihe = g.bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel')
    expect(reihe[0].kettenNr).toBe(1)
    const { glieder, je } = escapeKette(g.bloecke)
    expect(glieder.map((x) => x.form)).toEqual(setup.formen)
    expect(glieder.every((x) => x.suche)).toBe(true)
    // Schlösser gehören zum Rätsel davor im Blatt
    const schloesser = g.bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'schloss')
    expect(schloesser.map((s) => je.get(s.id)?.raetselId)).toEqual(reihe.map((r) => r.id))
    // Mindestens eine Saat mischt wirklich
    const gemischt = [1, 2, 3, 4, 5, 6].some((seed) =>
      escapeBloecke(meta, { ...setup, ausgabe: 'suche' }, antwort, seed)
        .bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel')
        .some((b, i) => b.kettenNr !== i + 1)
    )
    expect(gemischt).toBe(true)
  })
  it('Einzelarbeit: feste Texte mit „du"', () => {
    expect(alsDu('Berechnet die Werte und tragt sie ein.')).toBe('Berechne die Werte und trage sie ein.')
    const g = escapeBloecke(meta, { ...setup, einzel: true }, antwort, 4)
    const texte = g.bloecke.filter((b): b is TaskBlock => b.type === 'task').map((t) => t.instruction)
    expect(texte.join(' ')).not.toMatch(/\b(Berechnet|Tragt|Setzt|Prüft)\b/)
  })
})

describe('Massentest: 10.000 Saaten ohne KI', () => {
  it('jede Saat: ohne Befund, Codes verschieden, Lückencode ohne Kollision, Kette vollständig', () => {
    const fehlerhaft: string[] = []
    for (let seed = 0; seed < 10000; seed++) {
      const g = escapeBloecke(meta, { ...setup, ausgabe: seed % 2 ? 'suche' : undefined }, antwort, seed)
      const { glieder } = escapeKette(g.bloecke)
      const codes = glieder.map((x) => x.code)
      const luecke = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.form === 'luecken')!
      const ziffern = luecke.kasten!.map((w) => Number(/⟨(\d)⟩/.exec(w)![1]))
      // Kasten ist alphabetisch – die richtigen Ziffern in Satzreihenfolge stehen im Code
      const richtig = [...glieder.find((x) => x.form === 'luecken')!.code].map(Number)
      const kastenZiffern = [...richtig, ...ziffern.filter((z) => !richtig.includes(z))]
      const fehlerSeed =
        g.probleme.length > 0 ||
        new Set(codes).size !== codes.length ||
        codes.some((c) => !c) ||
        glieder.length !== 5 ||
        new Set(ziffern).size !== ziffern.length ||
        richtig[0] === 0 ||
        lueckenKollision(kastenZiffern, richtig.length)
      if (fehlerSeed) fehlerhaft.push(`${seed}: ${g.probleme.join(' ')} ${codes.join(' / ')}`)
    }
    expect(fehlerhaft.slice(0, 5)).toEqual([])
  }, 120000)
})

describe('Druck und Word: neue Formen, Bericht, Szenenbild, Suchmodus', () => {
  it('rendert Labyrinth, Kreuzzahl und Lochschablone, Bericht im Lösungsteil; Word ohne Fehler', async () => {
    const { readFileSync, writeFileSync } = await import('fs')
    const JSZip = (await import('jszip')).default
    const { buildWorksheetHtml } = await import('../src/renderer/src/modules/arbeitsblatt/render/printHtml')
    const { buildWorksheetDocx } = await import('../src/renderer/src/modules/arbeitsblatt/export/docx')
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    const deps = { logo: null, schoolName: '', sizer: async () => ({ width: 10, height: 10 }), raster: async () => PNG, sidebar: async () => PNG }
    const kreuz: EscapeRaetselAntwort = {
      ...leer,
      form: 'kreuzzahl',
      titel: 'Das Gitter',
      kreuzaufgaben: ['1000 · 1,25', '5 · 2^10', '3^8', '2^10', '4^6', '10000 · 0,5^3', '2^11', '2^13', '3^7', '10 · 3^6', '5^5', '4^5'].map((r) => ({
        text: `Berechne ${r}.`,
        rechnung: r,
        art: 'wert',
        bezug: ''
      }))
    }
    const loch: EscapeRaetselAntwort = {
      ...leer,
      form: 'lochschablone',
      titel: 'Die Schablone',
      loesungswort: 'GARTEN',
      kurzaufgaben: ['2^5', '3^4', '100 · 1,5^2', '50 · 2^3', '1000 · 0,5^2', '7^2'].map((r) => ({
        text: `Berechne ${r}.`,
        rechnung: r,
        fehlrechnung: '',
        art: 'wert',
        bezug: ''
      }))
    }
    const s2: EscapeSetup = { formen: ['tabelle', 'labyrinth', 'lochschablone', 'kreuzzahl'], geschichte: '', gruppe: '2–4', stufe: 1, ausgabe: 'suche' }
    const g = escapeBloecke(meta, s2, { ...antwort, raetsel: [tabelle, labyrinth, loch, kreuz] }, 8)
    expect(g.probleme, g.probleme.join('\n')).toEqual([])
    const einstieg = g.bloecke[0] as EscapeBlock
    einstieg.bild = PNG
    const basis = JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet
    const ws = {
      ...basis,
      meta: { ...basis.meta, coverPage: false, subjectId: 'mathematik', subjectLabel: 'Mathematik', grade: 10, escape: s2 },
      sheets: [{ ...basis.sheets[0], blocks: g.bloecke }]
    }
    const blatt = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false }, null, '')
    const loesung = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false, keyOnly: true }, null, '')
    expect(blatt).toContain('data-escape-station')
    expect(blatt).toContain('Sackgasse')
    expect(blatt).toContain('Codefeld')
    expect(blatt).toContain('data-escape-szene')
    // Suchmodus: Schülerblatt ohne Rätselnummern, START statt STARTRÄTSEL
    expect(blatt).not.toMatch(/class="ws-escape-nr"/)
    expect(blatt).toContain('START')
    expect(loesung).toContain('data-escape-bericht')
    expect(loesung).toContain('Qualitätsprüfung')
    expect(loesung).toContain('Seite trägt')
    const doc = await (await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: [ws.sheets[0].id], includeKey: true }, deps)))
      .file('word/document.xml')!
      .async('string')
    expect(doc).toContain('Sackgasse')
    expect(doc).toContain('Qualitätsprüfung')
    if (process.env.ESCAPE_VORSCHAU) {
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/blatt3.html`, blatt)
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/loesung3.html`, loesung)
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/bloecke3.json`, JSON.stringify(g.bloecke))
    }
  })
})

describe('Rätsel neu erzeugen', () => {
  it('ersetzt nur die Bausteine des Rätsels, prüft die Kette neu und behält anderes', async () => {
    const { escapeRaetselNeu } = await import('../src/renderer/src/modules/arbeitsblatt/generation/escapeBlatt')
    const g = escapeBloecke(meta, setup, antwort, 11)
    const einstieg = g.bloecke[0] as EscapeBlock
    einstieg.roh = antwort
    einstieg.seed = 11
    const ws = {
      meta: { ...meta, escape: setup, title: 'X' },
      sheets: [{ id: 's1', label: 'Escape Room', blocks: g.bloecke }]
    } as never
    // Lehrkraft hat am Lückentext etwas geändert – das muss bleiben
    const lk = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.form === 'luecken')!
    lk.title = 'Von Hand geändert'
    const kopf = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.form === 'labyrinth')!
    const neuesLab = {
      ...labyrinth,
      titel: 'Der neue Schacht',
      aussagen: labyrinth.aussagen!.map((a, i) => (i === 0 ? { ...a, text: 'Bei einer Abnahme um 10 % je Jahr ist der Faktor 0,9.' } : a))
    }
    const ai = (async () => ({ ...antwort, raetsel: antwort.raetsel!.map((r) => (r.form === 'labyrinth' ? neuesLab : r)) })) as never
    const r = await escapeRaetselNeu(ws, 's1', kopf.id, {} as never, ai)
    expect(r.probleme, r.probleme.join('\n')).toEqual([])
    const titel = r.bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel').map((b) => b.title)
    expect(titel).toContain('Der neue Schacht')
    expect(titel).toContain('Von Hand geändert')
    expect(titel).not.toContain('Der Lüftungsschacht')
    expect(r.bloecke.length).toBe(g.bloecke.length)
    const e = r.bloecke[0] as EscapeBlock
    expect((e.roh as EscapeAntwort).raetsel![3].titel).toBe('Der neue Schacht')
    expect(escapeKette(r.bloecke).glieder).toHaveLength(5)
  })
})

describe('Umkehraufgaben ohne zwei Bestände (Praxislauf C)', () => {
  it('Prozentsatz aus Faktor und Faktor aus Prozentsatz sind lösbar', () => {
    expect(artPasst('prozent', ['Bestimme den prozentualen Zuwachs bei einem Wachstumsfaktor von 1,25.'], 25)).toBe(true)
    expect(artPasst('prozent', ['Bestimme die prozentuale Abnahme bei einem Abnahmefaktor von 0,85.'], 15)).toBe(true)
    expect(artPasst('faktor', ['Ein Bestand nimmt jährlich um 15 % ab. Bestimme den Abnahmefaktor.'], 0.85)).toBe(true)
    expect(artPasst('prozent', ['Bestimme den prozentualen Zuwachs bei einem Wachstumsfaktor von 1,25.'], 20)).toBe(false)
  })
})

describe('Ablenkerseiten im Suchmodus (18.12.2026)', () => {
  it('typische Fehlcodes: Sortieren rückwärts, Lückentext vertauscht, nie ein echter Code, nie führende 0', async () => {
    const { ablenkerCode, ablenkerHinweis } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeAblenker')
    const rng = createRng(3)
    expect(ablenkerCode('PINSEL', 'sortieren', rng, new Set())).toEqual({ code: 'LESNIP', art: 'richtung' })
    for (let i = 0; i < 300; i++) {
      const r = createRng(i)
      const l = ablenkerCode('52817', 'luecken', r, new Set(['25817']))!
      expect(l.art).toBe('reihenfolge')
      expect(l.code).not.toBe('25817')
      expect([...l.code].sort().join('')).toBe('12578')
      const z = ablenkerCode('105', 'tabelle', r, new Set())!
      expect(z.code).not.toMatch(/^0/)
      expect(z.code).not.toBe('105')
    }
    // Ohne mögliche Abweichung: kein Ablenker
    expect(ablenkerCode('77', 'luecken', rng, new Set())).toBeNull()
    const du = ablenkerHinweis({ code: '12', art: 'ziffer' }, false, true)
    expect(du).toMatch(/Sackgasse/)
    expect(du).not.toMatch(/\b(ihr|euer|eures|euren|Geht|Prüft)\b/)
  })

  it('je Code eine Ablenkerseite mit dem Titel der echten Seite; Kette, Codes und Schlösser unberührt', () => {
    for (let seed = 0; seed < 300; seed++) {
      const g = escapeBloecke(meta, { ...setup, ausgabe: 'suche' }, antwort, seed)
      expect(g.probleme).toEqual([])
      const { glieder, ablenker, je } = escapeKette(g.bloecke)
      expect(glieder).toHaveLength(5)
      expect(ablenker).toHaveLength(4)
      const echte = new Set(glieder.map((x) => x.code))
      const alle = [...echte, ...ablenker.map((a) => a.code)]
      expect(new Set(alle).size).toBe(alle.length)
      for (const a of ablenker) {
        const ziel = glieder.find((x) => x.oeffnetMit === a.statt)!
        expect(ziel.titel).toBe(a.titel)
      }
      // Das Starträtsel steht direkt nach dem Einstieg
      const b1 = g.bloecke[1] as EscapeBlock
      expect(b1.rolle === 'raetsel' && b1.kettenNr === 1).toBe(true)
      // Jedes Schloss gehört zu einem Rätsel
      for (const b of g.bloecke) if (b.type === 'escape' && b.rolle === 'schloss') expect(je.get(b.id)).toBeTruthy()
    }
    // Ausgeschaltet oder mit Umschlägen: keine Ablenker
    expect(escapeKette(escapeBloecke(meta, { ...setup, ausgabe: 'suche', ablenker: false }, antwort, 2).bloecke).ablenker).toHaveLength(0)
    expect(escapeKette(escapeBloecke(meta, setup, antwort, 2).bloecke).ablenker).toHaveLength(0)
  })

  it('digital (Kettenfolge) fallen die Ablenkerseiten weg', async () => {
    const { escapeKettenfolge } = await import('../src/renderer/src/modules/arbeitsblatt/generation/escapeFreigabe')
    const g = escapeBloecke(meta, { ...setup, ausgabe: 'suche' }, antwort, 5)
    const ws = { meta: { ...meta }, sheets: [{ id: 's1', label: 'Escape Room', blocks: g.bloecke }] } as never
    const neu = escapeKettenfolge(ws, 's1') as unknown as { sheets: { blocks: EscapeBlock[] }[] }
    const bl = neu.sheets[0].blocks
    expect(bl.some((b) => b.type === 'escape' && b.rolle === 'ablenker')).toBe(false)
    expect(bl.filter((b) => b.type === 'escape' && b.rolle === 'raetsel').map((b) => b.kettenNr)).toEqual([1, 2, 3, 4, 5])
  })

  it('Druck und Word zeigen die Ablenkerseite, der Lösungsteil führt sie in der Übersicht', async () => {
    const { readFileSync } = await import('fs')
    const JSZip = (await import('jszip')).default
    const { buildWorksheetHtml } = await import('../src/renderer/src/modules/arbeitsblatt/render/printHtml')
    const { buildWorksheetDocx } = await import('../src/renderer/src/modules/arbeitsblatt/export/docx')
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    const deps = { logo: null, schoolName: '', sizer: async () => ({ width: 10, height: 10 }), raster: async () => PNG, sidebar: async () => PNG }
    const s2: EscapeSetup = { ...setup, ausgabe: 'suche' }
    const g = escapeBloecke(meta, s2, antwort, 9)
    const basis = JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet
    const ws = {
      ...basis,
      meta: { ...basis.meta, coverPage: false, subjectId: 'mathematik', subjectLabel: 'Mathematik', grade: 10, escape: s2 },
      sheets: [{ ...basis.sheets[0], blocks: g.bloecke }]
    }
    const { ablenker } = escapeKette(g.bloecke)
    const blatt = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false }, null, '')
    const loesung = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false, keyOnly: true }, null, '')
    expect(blatt).toContain(`data-escape-ablenker="${ablenker[0].code}"`)
    expect(blatt).toContain('ws-escape-notizbox')
    // Schülerblatt verrät nicht, welche Seite ein Ablenker ist (kein Wort „Ablenker" im Kopf)
    expect(blatt).not.toContain('Ablenkerseite')
    expect(loesung).toContain('data-escape-ablenker-zeile')
    expect(loesung).toContain(`Sackgasse statt CODE ${ablenker[0].statt}`)
    const doc = await (await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: [ws.sheets[0].id], includeKey: true }, deps)))
      .file('word/document.xml')!
      .async('string')
    expect(doc).toContain(`CODE ${ablenker[0].code}`)
    expect(doc).toContain('Ablenkerseite')
  })

  it('Rätsel neu erzeugen: Ablenker zum geänderten Code ziehen nach', async () => {
    const { escapeRaetselNeu } = await import('../src/renderer/src/modules/arbeitsblatt/generation/escapeBlatt')
    const s2: EscapeSetup = { ...setup, ausgabe: 'suche' }
    const g = escapeBloecke(meta, s2, antwort, 11)
    const einstieg = g.bloecke[0] as EscapeBlock
    einstieg.roh = antwort
    einstieg.seed = 11
    const ws = { meta: { ...meta, escape: s2, title: 'X' }, sheets: [{ id: 's1', label: 'Escape Room', blocks: g.bloecke }] } as never
    const kopf = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.form === 'sortieren')!
    const neuSort = { ...sortieren, titel: 'Neu sortiert', loesungswort: 'GURKEN' }
    const ai = (async () => ({ ...antwort, raetsel: antwort.raetsel!.map((r) => (r.form === 'sortieren' ? neuSort : r)) })) as never
    const r = await escapeRaetselNeu(ws, 's1', kopf.id, {} as never, ai)
    const { glieder, ablenker } = escapeKette(r.bloecke)
    const neuCode = glieder.find((x) => x.form === 'sortieren')!.code
    // Zahlencode (21.12.2026): gleiche Saat und Kartenzahl → derselbe Code; der Ablenker passt zum Code der neuen Seite
    expect(neuCode).toMatch(/^[1-9]\d{5}$/)
    const zuNeu = ablenker.find((a) => a.statt === neuCode)
    expect(zuNeu?.code).toBeTruthy()
    expect(zuNeu?.code).not.toBe(neuCode)
    // Ablenker vor der neuen Seite tragen deren neuen Titel
    const zuSort = ablenker.find((a) => a.statt === glieder[glieder.findIndex((x) => x.form === 'sortieren') - 1].code)
    expect(zuSort?.titel).toBe('Neu sortiert')
  })
})

describe('Spielregeln und Pflichtplan (18.12.2026)', () => {
  it('Spielregeln hängt die App an – Zahl, Suchmodus, Ablenker, du', async () => {
    const { escapeSpielregeln } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escape')
    expect(escapeSpielregeln(5, false, false, false)).toMatch(/fünf Rätsel.*das nächste Rätsel öffnet.*Schloss/)
    expect(escapeSpielregeln(4, true, true, false)).toMatch(/Sackgasse/)
    expect(escapeSpielregeln(4, true, false, false)).not.toMatch(/Sackgasse/)
    const du = escapeSpielregeln(4, true, true, true)
    expect(du).toMatch(/So kommst du hinaus/)
    expect(du).not.toMatch(/\b(ihr|euch|euren|Beginnt|Sucht)\b/)
    const g = escapeBloecke(meta, setup, antwort, 3)
    const e = g.bloecke[0] as EscapeBlock
    expect(e.text.endsWith(escapeSpielregeln(5, false, false, false))).toBe(true)
    expect(geschichteProbleme('Ihr habt ein Zeitlimit von 30 Minuten.', 5).length).toBe(1)
  })

  it('Umkehraufgaben: konkrete Arten je Rätsel, ab Stufe 3 mindestens zwei Arten, Start möglichst frei', async () => {
    const { umkehrPlan } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeQualitaet')
    const { escapeRegeln } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escape')
    const p3 = umkehrPlan(['sortieren', 'fehler', 'domino', 'verteilt'], 3, true)
    const arten = [...p3.values()].flat()
    expect(arten.length).toBe(3)
    expect(new Set(arten).size).toBeGreaterThanOrEqual(2)
    expect(p3.has(1)).toBe(false)
    expect(p3.get(4)?.length ?? 0).toBeLessThanOrEqual(1)
    expect(umkehrPlan(['sortieren'], 1, true).size).toBe(0)
    // Andere Themen (18.12.2026): allgemeine Umkehraufgaben statt gar keiner
    expect([...umkehrPlan(['sortieren', 'domino'], 3, false).values()].flat()).toEqual(['umkehr', 'umkehr', 'umkehr'])
    expect(umkehrPlan(['tabelle', 'fehler'], 4, true).size).toBe(0)
    const nur = umkehrPlan(['tabelle', 'sortieren'], 5, true)
    expect(nur.get(2)?.length).toBe(2)
    const regeln = escapeRegeln(meta, setup, setup.formen)
    expect(regeln).toMatch(/PFLICHTPLAN UMKEHRAUFGABEN.*Rätsel 3 \(sortieren\)/)
    expect(regeln).not.toMatch(/Es gibt 5 Rätsel/)
  })
})

describe('Pflichtplan Bezüge (Praxislauf D)', () => {
  it('nennt Ziel und Quelle konkret, Stufe 5 auch am Ende der Kette', async () => {
    const { bezugPlan } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeQualitaet')
    const { escapeRegeln } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escape')
    expect(bezugPlan(['tabelle', 'sortieren', 'fehler', 'domino', 'lochschablone'], 3)).toEqual([
      { nach: 5, von: 3, was: 'das richtige (berichtigte) Ergebnis einer Rechnung' }
    ])
    const p5 = bezugPlan(['tabelle', 'sortieren', 'fehler', 'domino', 'lochschablone'], 5)
    expect(p5).toHaveLength(2)
    expect(p5.map((p) => p.nach)).toEqual([5, 4])
    expect(new Set(p5.map((p) => p.von)).size).toBe(2)
    expect(p5.every((p) => p.von < p.nach)).toBe(true)
    expect(bezugPlan(['tabelle', 'sortieren'], 2)).toEqual([])
    expect(bezugPlan(['tabelle', 'fehler', 'luecken'], 3)).toEqual([])
    expect(escapeRegeln(meta, setup, setup.formen)).toMatch(
      /PFLICHTPLAN BEZÜGE.*In Rätsel 3 \(sortieren\) braucht eine Aufgabe das richtige \(berichtigte\) Ergebnis einer Rechnung aus Rätsel 2 \(fehler\)/
    )
  })
})
