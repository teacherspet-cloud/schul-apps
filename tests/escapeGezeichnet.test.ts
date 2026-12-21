// Escape Room Etappe 2 (17.12.2026): gezeichnete Rätselformen – die App baut Kette, Graphen, Ausmal- und Punktebild
// selbst und rechnet alles nach. Mit ESCAPE_VORSCHAU=<ordner> entstehen blatt2.html/loesung2.html zum Ansehen.
import { describe, expect, it } from 'vitest'
import { escapeBloecke, escapeKette, type EscapeAntwort } from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { ausmalRaster, PIXEL_ZIFFERN, schoeneTeilung, ZUG_ZIFFERN } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeGezeichnet'
import { deZahl, rechne } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeRechnen'
import { zahlenFehlen, zeige } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeBasis'
import type { EscapeBlock, EscapeMaterial, EscapeSetup, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = {
  grade: 10,
  sheetType: 'uebung',
  schoolTypeName: 'Gymnasium',
  topic: 'Exponentielles Wachstum',
  subjectId: 'mathematik'
} as unknown as WorksheetMeta
const setup: EscapeSetup = { formen: ['domino', 'trio', 'ausmal', 'punkte', 'verteilt'], geschichte: '', gruppe: '3–4', stufe: 1 }
const leer = {
  teile: [],
  loesungswort: '',
  karten: [],
  saetze: [],
  ablenker: [],
  trios: [],
  achsen: { x: '', y: '' },
  kurzaufgaben: [],
  infokarten: [],
  frage: '',
  rechnung: ''
}
const kurz = (paare: [string, string][]) => paare.map(([rechnung, fehlrechnung], i) => ({ text: `Aufgabe ${i + 1}: ${rechnung}`, rechnung, fehlrechnung }))

const antwort: EscapeAntwort = {
  titel: 'Das Algenlabor',
  geschichte: { titel: 'Grüner See', text: 'Der See färbt sich grün …' },
  vorkenntnisse: 'f(x) = a · b^x',
  raetsel: [
    {
      ...leer,
      form: 'domino',
      titel: 'Dominokette',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      loesungswort: 'GURKEN',
      karten: [
        { text: '2^7', rechnung: '2^7' },
        { text: '7^3', rechnung: '7^3' },
        { text: '50 · 2^2', rechnung: '50 · 2^2' },
        { text: '10 · 3^3', rechnung: '10 · 3^3' },
        { text: '1000 · 0,5^3', rechnung: '1000 · 0,5^3' },
        { text: '4^3', rechnung: '4^3' }
      ]
    },
    {
      ...leer,
      form: 'trio',
      titel: 'Drei Messreihen',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      trios: [
        { term: '20 · 1,5^x', situation: 'Eine Kultur mit 20 Zellen wächst stündlich um 50 %.' },
        { term: '200 · 0,7^x', situation: 'Von 200 mg Wirkstoff werden stündlich 30 % abgebaut.' },
        { term: '50 · 1,2^x', situation: '50 Algen vermehren sich täglich um 20 %.' }
      ],
      ablenker: ['20 + 30x'],
      achsen: { x: 'Zeit', y: 'Bestand' }
    },
    {
      ...leer,
      form: 'ausmal',
      titel: 'Das Zahlenbild',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      kurzaufgaben: kurz([
        ['200 · 1,5^2', '200 · 1,5 · 2'],
        ['800 · 0,5^3', '800 · 0,5 · 3'],
        ['50 · 2^4', '50 · 2 · 4'],
        ['3^5', '3 · 5'],
        ['1000 · 0,9^2', '1000 · 0,1^2'],
        ['64 · 1,5^2', '64 · 1,5 · 2']
      ])
    },
    {
      ...leer,
      form: 'punkte',
      titel: 'Punkt für Punkt',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      kurzaufgaben: kurz([
        ['2^3', '2 · 3'],
        ['2^4', '2 · 4'],
        ['2^5', '2 · 5'],
        ['2^6', '2 · 6'],
        ['3^2', '3 · 2'],
        ['3^3', '3 · 3'],
        ['3^4', '3 · 4'],
        ['5^2', '5 · 2'],
        ['5^3', '5 · 3'],
        ['4^4', '4 · 4'],
        ['10 · 2^2', '10 · 2 · 2'],
        ['10 · 3^2', '10 · 3 · 2'],
        ['7^2', '7 · 2'],
        ['6^2', '6 · 2']
      ])
    },
    {
      ...leer,
      form: 'verteilt',
      titel: 'Vier Notizen',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      infokarten: [
        'Am Montag bedeckt der Algenteppich 250 m² des Sees.',
        'Die Fläche wächst jeden Tag um 20 %.',
        'Gemessen wird 3 Tage nach Montag.',
        'Der See ist 12.000 m² groß.'
      ],
      frage: 'Wie viele m² bedeckt der Algenteppich bei der Messung?',
      rechnung: '250 · 1,2^3'
    }
  ],
  teacherNote: ''
}

const gebaut = escapeBloecke(meta, setup, antwort, 7)
const material = (art: EscapeMaterial['art']) =>
  gebaut.bloecke.find((b): b is EscapeBlock & { material: EscapeMaterial } => b.type === 'escape' && b.rolle === 'material' && b.material?.art === art)!
    .material
const { glieder } = escapeKette(gebaut.bloecke)

describe('Etappe 2: gezeichnete Rätsel', () => {
  it('baut alle fünf Formen ohne Befund, Material steht nach dem Kopf', () => {
    expect(gebaut.probleme, gebaut.probleme.join('\n')).toEqual([])
    expect(glieder.map((g) => g.form)).toEqual(['domino', 'trio', 'ausmal', 'punkte', 'verteilt'])
    const i = gebaut.bloecke.findIndex((b) => b.type === 'escape' && b.rolle === 'raetsel')
    expect(gebaut.bloecke[i + 1]).toMatchObject({ type: 'escape', rolle: 'material', form: 'domino' })
  })
  it('Domino: Kette ist geschlossen, Buchstaben ergeben das Wort', () => {
    const m = material('domino')
    if (m.art !== 'domino') throw new Error()
    const reihe = m.kette.map((i) => m.karten[i])
    expect(reihe[0].links).toBe('START')
    expect(reihe[reihe.length - 1].rechts).toBe('ZIEL')
    for (let k = 1; k < reihe.length; k++) expect(reihe[k].links).toBe(deZahl(rechne(reihe[k - 1].rechts)!))
    // Zahlencode statt Lösungswort (21.12.2026): die Ziffern in Legereihenfolge
    expect(reihe.map((k) => k.buchstabe).join('')).toBe(glieder[0].code)
    expect(glieder[0].code).toMatch(/^[1-9]\d{5}$/)
    expect(m.kette).not.toEqual(m.kette.map((_, i) => i))
  })
  it('Trio: Ziffern der passenden Graphen ergeben den Code, Situationen passen', () => {
    const m = material('trio')
    if (m.art !== 'trio') throw new Error()
    expect(m.graphen).toHaveLength(4)
    expect(m.terme.map((t) => t.term)).toEqual(['20 · 1,5^x', '200 · 0,7^x', '50 · 1,2^x'])
    m.loesung.forEach((l, i) => {
      expect(m.graphen.find((g) => g.ziffer === l.graph)!.term).toBe(m.terme[i].term)
      expect(m.situationen.find((x) => x.marke === l.situation)!.text).toBe(antwort.raetsel![1].trios![i].situation)
    })
    expect(glieder[1].code).toBe(m.loesung.map((l) => l.graph).join(''))
    expect(m.fenster.yMax).toBeGreaterThanOrEqual(227)
  })
  it('Trio: Terme in verschiedener Größenordnung oder gleich verlaufend werden gemeldet', () => {
    const r = antwort.raetsel![1]
    const gross = escapeBloecke(
      meta,
      { ...setup, formen: ['trio'] },
      { ...antwort, raetsel: [{ ...r, trios: [{ ...r.trios![0], term: '20000 · 1,5^x' }, ...r.trios!.slice(1)] }] },
      1
    )
    expect(gross.probleme.some((p) => /flach am Boden/.test(p))).toBe(true)
    // Zwei Terme des Trios fast gleich: gemeldet
    const gleich = escapeBloecke(
      meta,
      { ...setup, formen: ['trio'] },
      { ...antwort, raetsel: [{ ...r, trios: [r.trios![0], { ...r.trios![1], term: '21 · 1,5^x' }, r.trios![2]] }] },
      1
    )
    expect(gleich.probleme.some((p) => /kaum zu unterscheiden/.test(p))).toBe(true)
  })
  it('Trio: zu ähnlicher Ablenker fällt weg, statt das Rätsel zu kippen (Befund Praxislauf 17.12.2026)', () => {
    const r = antwort.raetsel![1]
    const e = escapeBloecke(meta, { ...setup, formen: ['trio'] }, { ...antwort, raetsel: [{ ...r, ablenker: ['20 · 1,51^x'] }] }, 1)
    expect(e.probleme).toEqual([])
    const m = e.bloecke.find((b) => b.type === 'escape' && b.rolle === 'material')
    if (!m || m.type !== 'escape' || m.material?.art !== 'trio') throw new Error('kein Trio')
    expect(m.material.graphen).toHaveLength(3)
    const kopf = e.bloecke.find((b) => b.type === 'escape' && b.rolle === 'raetsel')
    if (!kopf || kopf.type !== 'escape') throw new Error()
    expect(kopf.herleitung).toMatch(/weggelassen/)
    expect(kopf.text).not.toMatch(/Ein Graph gehört zu keinem Term/)
    expect(JSON.stringify(e.bloecke)).not.toMatch(/Ein Graph bleibt übrig/)
  })
  it('Ausmalbild: ausgemalte Felder tragen genau die richtigen Ergebnisse und zeigen den Code', () => {
    const m = material('ausmal')
    if (m.art !== 'ausmal') throw new Error()
    const richtige = new Set(antwort.raetsel![2].kurzaufgaben!.map((k) => deZahl(rechne(k.rechnung!)!)))
    expect(m.zellen.filter((z) => z.farbig).every((z) => richtige.has(z.wert))).toBe(true)
    expect(m.zellen.filter((z) => !z.farbig).every((z) => !richtige.has(z.wert))).toBe(true)
    expect([...richtige].every((w) => m.zellen.some((z) => z.wert === w))).toBe(true)
    const code = glieder[2].code
    expect(code).toMatch(/^[1-9]\d\d$/)
    expect(m.zellen.map((z) => z.farbig)).toEqual(ausmalRaster(code).farbig)
    expect(m.zellen.filter((z) => z.farbig)).toHaveLength([...code].reduce((a, z) => a + PIXEL_ZIFFERN[z].join('').split('1').length - 1, 0))
  })
  it('Punktebild: je Feld die Ecken einer Ziffer in Aufgabenreihenfolge, Ablenker sind keine Ergebnisse', () => {
    const m = material('punkte')
    if (m.art !== 'punkte') throw new Error()
    const code = glieder[3].code
    expect(code).toHaveLength(3)
    const ergebnisse = antwort.raetsel![3].kurzaufgaben!.map((k) => deZahl(rechne(k.rechnung!)!))
    let a = 0
    m.felder.forEach((f, k) => {
      const zug = f.punkte.filter((p) => p.nr > 0).sort((x, y) => x.nr - y.nr)
      expect(zug.map((p) => [p.x, p.y])).toEqual(ZUG_ZIFFERN[code[k]])
      expect(zug.map((p) => p.wert)).toEqual(ergebnisse.slice(a, a + zug.length))
      a += zug.length
      expect(f.punkte.filter((p) => !p.nr).every((p) => !ergebnisse.includes(p.wert))).toBe(true)
    })
  })
  it('Verteiltes Wissen: Ergebnis ist der Code; fehlt eine Zahl auf den Karten, meldet die App es', () => {
    expect(glieder[4].code).toBe('432')
    const r = antwort.raetsel![4]
    const ohne = escapeBloecke(
      meta,
      { ...setup, formen: ['verteilt'] },
      // Zahlwörter zählen seit 21.12.2026 mit („drei Tage" = 3) – fehlen muss die Zahl wirklich
      { ...antwort, raetsel: [{ ...r, infokarten: r.infokarten!.map((k) => k.replace('3 Tage', 'einige Tage')) }] },
      1
    )
    expect(ohne.probleme.some((p) => /Zahl\(en\) 3 der Rechnung stehen auf keiner Karte/.test(p))).toBe(true)
  })
  it('Anzeige: Hochzahlen und geschütztes Leerzeichen vor %', () => {
    expect(zeige('20 · 1,5^x')).toBe('20 · 1,5ˣ')
    expect(zeige('3^4 + 2^{-1}')).toBe('3⁴ + 2⁻¹')
    expect(zeige('a^(x+1)')).toBe('a^(x+1)')
    expect(zeige('um 20 % mehr')).toBe('um 20\u00A0% mehr')
  })
  it('Aufgabentext muss die Zahlen der Rechnung enthalten (Befund Praxislauf 17.12.2026)', () => {
    expect(zahlenFehlen(['**Berechne** den Bestand nach 2 Schritten.'], '300 · 0,5^2')).toEqual(['300', '0,5'])
    expect(zahlenFehlen(['50 · 3²'], '50 · 3^2')).toEqual([])
    expect(zahlenFehlen(['Start 200, +20 % je Stunde: nach 3 h'], '200 · 1,2^3')).toEqual([])
    expect(zahlenFehlen(['64 Bakterien verdoppeln sich stündlich. Bestand nach 3 Stunden?'], '64 · 2^3')).toEqual([])
    expect(zahlenFehlen(['Von 800 mg bleibt jede Stunde die Hälfte: nach drei Stunden'], '800 · 0,5^3')).toEqual([])
    expect(zahlenFehlen(['12.800 Zellen, je Tag 15 % weniger, nach 2 Tagen'], '12800 · 0,85^2')).toEqual([])
    const r = antwort.raetsel![0]
    const ohne = escapeBloecke(
      meta,
      { ...setup, formen: ['domino'] },
      { ...antwort, raetsel: [{ ...r, karten: r.karten!.map((k) => ({ ...k, text: 'Berechne den Bestand.' })) }] },
      1
    )
    expect(ohne.probleme.some((p) => /Im Aufgabentext fehlen Zahlen der Rechnung/.test(p))).toBe(true)
    // gebaut wird trotzdem – die Lehrkraft sieht den Hinweis am Rätsel
    expect(ohne.bloecke.some((b) => b.type === 'escape' && b.rolle === 'material')).toBe(true)
  })
  it('schöne Achsenteilung', () => {
    expect(schoeneTeilung(228)).toEqual({ step: 50, top: 250 })
    expect(schoeneTeilung(6400)).toEqual({ step: 2000, top: 8000 })
  })
})

describe('Etappe 2: Druck und Word', () => {
  it('Bilder und Karten im Blatt, Lösungen nur im Lösungsteil; Word baut', async () => {
    const { readFileSync, writeFileSync } = await import('fs')
    const JSZip = (await import('jszip')).default
    const { buildWorksheetHtml } = await import('../src/renderer/src/modules/arbeitsblatt/render/printHtml')
    const { buildWorksheetDocx } = await import('../src/renderer/src/modules/arbeitsblatt/export/docx')
    const basis = JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet
    const ws = {
      ...basis,
      meta: { ...basis.meta, coverPage: false, subjectId: 'mathematik', subjectLabel: 'Mathematik', grade: 10, escape: setup },
      sheets: [{ ...basis.sheets[0], blocks: gebaut.bloecke }]
    }
    const blatt = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false }, null, '')
    const loesung = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false, keyOnly: true }, null, '')
    expect((blatt.match(/data-escape-domino/g) ?? []).length).toBe(7)
    expect((blatt.match(/data-escape-info/g) ?? []).length).toBe(4)
    expect(blatt).toContain('alt="Graph ')
    expect(blatt).toContain('alt="Ausmalbild"')
    expect(blatt).toContain('alt="Feld 3"')
    expect(blatt).not.toContain('Karte der Kette')
    expect(loesung).toContain('ws-escape-domino-platz')
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    const deps = { logo: null, schoolName: '', sizer: async () => ({ width: 10, height: 10 }), raster: async () => PNG, sidebar: async () => PNG }
    const doc = await (await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: [ws.sheets[0].id], includeKey: true }, deps)))
      .file('word/document.xml')!
      .async('string')
    expect(doc).toContain('Person A · nur vorlesen, nicht zeigen')
    expect(doc).toContain('Karte der Kette')
    expect(doc).toContain('START')
    if (process.env.ESCAPE_VORSCHAU) {
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/blatt2.html`, blatt)
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/loesung2.html`, loesung)
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/bloecke2.json`, JSON.stringify(gebaut.bloecke))
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/attrappe2.json`, JSON.stringify({ verzoegerungMs: 500, antworten: { escape_room: antwort } }))
    }
  })
})
