import { describe, expect, it } from 'vitest'
import { deZahl, rechne, stimmt, zahlAus } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeRechnen'
import {
  escapeBloecke,
  escapeKette,
  escapeReihenfolge,
  STANDARD_ESCAPE,
  lueckenKollision,
  termWert,
  type EscapeAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import type { EscapeBlock, TaskBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

describe('Rechenwerk', () => {
  it('rechnet Schulschreibweise', () => {
    expect(rechne('200 · 1,5^3')).toBeCloseTo(675)
    expect(rechne('6400 · 0,5³')).toBeCloseTo(800)
    expect(rechne('(3 + 4) : 7')).toBe(1)
    expect(rechne('2(3+4)')).toBe(14)
    expect(rechne('1.600 + 0,125')).toBeCloseTo(1600.125)
    expect(rechne('0.125 · 8')).toBe(1)
    expect(rechne('-2^2')).toBe(-4)
    expect(rechne('2^-1')).toBe(0.5)
    expect(rechne('$500 \\cdot 1{,}2^{2}$')).toBeNull() // {,} ist kein Ausdruck der Schulschreibweise
    expect(rechne('500 · 1,2^{2}')).toBeCloseTo(720)
    expect(rechne('x + 1')).toBeNull()
    expect(rechne('5 / 0')).toBeNull()
    expect(rechne('(1 + 2')).toBeNull()
  })
  it('liest Ergebnisangaben', () => {
    expect(zahlAus('1.600 Bakterien')).toBe(1600)
    expect(zahlAus('≈ 337,5')).toBe(337.5)
    expect(zahlAus('12.800,5')).toBe(12800.5)
  })
  it('prüft Rechnung gegen Ergebnis mit Rundungstoleranz', () => {
    expect(stimmt('200 · 1,5^3', '675')).toBe(true)
    expect(stimmt('200 · 1,05^3', '231,53')).toBe(true) // 231,525 gerundet
    expect(stimmt('200 · 1,05^3', '231,6')).toBe(false)
    expect(stimmt('200 · 0,05^3', '231,53')).toBe(false)
  })
  it('setzt in Terme ein', () => {
    expect(termWert('200 · 1,5^x', 2)).toBeCloseTo(450)
    expect(termWert('N(t) = 6400 · 0,5^t', 3)).toBe(800)
    expect(termWert('3x + 2', 4)).toBe(14)
    expect(termWert('a · 2^x', 1)).toBeNull()
  })
  it('schreibt deutsch', () => {
    expect(deZahl(12800)).toBe('12.800')
    expect(deZahl(1600)).toBe('1600')
    expect(deZahl(2.5)).toBe('2,5')
  })
})

describe('Reihenfolge', () => {
  it('alle Formen ergeben Zahlencodes (21.12.2026) – die gewählte Reihenfolge bleibt', () => {
    expect(escapeReihenfolge(['tabelle', 'sortieren'])).toEqual(['tabelle', 'sortieren'])
    expect(escapeReihenfolge(['sortieren'])).toEqual(['sortieren'])
    expect(escapeReihenfolge(STANDARD_ESCAPE.formen)).toEqual(['tabelle', 'fehler', 'sortieren', 'luecken'])
  })
})

const meta = {
  grade: 10,
  sheetType: 'uebung',
  schoolTypeName: 'Gymnasium',
  topic: 'Exponentielles Wachstum',
  subjectId: 'mathematik'
} as unknown as WorksheetMeta

const antwort: EscapeAntwort = {
  titel: 'Ausbruch aus dem Labor',
  geschichte: { titel: 'Im Labor eingeschlossen', text: 'Die Tür fällt ins Schloss …' },
  vorkenntnisse: 'Exponentialfunktionen f(x) = a · b^x',
  raetsel: [
    {
      form: 'tabelle',
      titel: 'Die Petrischalen',
      einleitung: 'Drei Schalen, drei Kulturen.',
      tipp1: 'Wie ändert sich der Wert von Zeile zu Zeile?',
      tipp2: 'Teilt zwei aufeinanderfolgende Werte.',
      teile: [
        {
          situation: 'Bakterien verdoppeln sich stündlich, Start 50.',
          term: '50 · 2^x',
          xName: 'Zeit x in h',
          yName: 'Bakterien',
          xWerte: ['0', '1', '2', '3', '4', '5', '6']
        },
        {
          situation: 'Start 64, Wachstum 50 % je Stunde.',
          term: '64 · 1,5^x',
          xName: 'Zeit x in h',
          yName: 'Anzahl',
          xWerte: ['0', '1', '2', '3', '4', '5', '6']
        },
        {
          situation: 'Ein Stoff zerfällt, Start 6400, Halbierung je Tag.',
          term: '6400 · 0,5^x',
          xName: 'Zeit x in Tagen',
          yName: 'Menge in mg',
          xWerte: ['0', '1', '2', '3', '4', '5']
        }
      ]
    },
    {
      form: 'fehler',
      titel: 'Die falschen Notizen',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      teile: [1, 2, 3].map((k) => ({
        aufgabe: `Aufgabe ${k}`,
        zeilen: [
          { text: 'Start: 200', rechnung: '', ergebnis: '' },
          { text: 'Faktor: 1,5', rechnung: '', ergebnis: '' },
          { text: 'N(2) = 200 · 1,5² = 450', rechnung: '200 · 1,5^2', ergebnis: k === 1 ? '400' : '450' },
          { text: 'N(3) = 200 · 1,5³ = 675', rechnung: '200 · 1,5^3', ergebnis: '675' }
        ],
        fehlerZeile: k === 1 ? '3' : k === 2 ? '2' : '4',
        erklaerung: 'Erklärung'
      }))
    },
    {
      form: 'sortieren',
      titel: 'Die Karten',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      loesungswort: 'PINSEL',
      karten: [
        { text: '2^3', rechnung: '2^3' },
        { text: '2^4', rechnung: '2^4' },
        { text: '3^2', rechnung: '3^2' },
        { text: '100 · 0,5', rechnung: '100 · 0,5' },
        { text: '1,5^2', rechnung: '1,5^2' },
        { text: '10^2', rechnung: '10^2' }
      ]
    },
    {
      form: 'luecken',
      titel: 'Der Merkzettel',
      einleitung: '',
      tipp1: 'a',
      tipp2: 'b',
      saetze: [
        'Der Bestand wird je Zeitschritt mit dem [[Wachstumsfaktor]] multipliziert.',
        'Ist der Faktor kleiner als 1, spricht man von [[Abnahme]].',
        'Die Zeit bis zur Verdopplung heißt [[Verdopplungszeit]].',
        'Die Zeit bis zur Halbierung heißt [[Halbwertszeit]].',
        'Der Wert bei x = 0 ist der [[Anfangswert]].'
      ],
      ablenker: ['Steigung', 'Achsenabschnitt', 'Wachstumsfaktor']
    }
  ]
}

/** Die bisherigen Testdaten entsprechen Stufe 1 (direkte Werte, keine Bezüge) */
const ALT = { ...STANDARD_ESCAPE, stufe: 1 as const }

describe('Mappe', () => {
  const { bloecke, probleme } = escapeBloecke(meta, ALT, antwort, 42)
  const { je, glieder } = escapeKette(bloecke)
  it('baut vier Rätsel mit nachgerechneten Codes', () => {
    expect(probleme, probleme.join('\n')).toEqual([])
    expect(glieder.map((g) => g.form)).toEqual(['tabelle', 'fehler', 'sortieren', 'luecken'])
    expect(glieder[1].code).toBe('324')
    // Sortieren: sechs Karten → sechsstelliger Zahlencode (21.12.2026)
    expect(glieder[2].code).toMatch(/^[1-9]\d{5}$/)
    expect(glieder[3].letztes).toBe(true)
    // Lückentext: eine Ziffer je Satz (5 Sätze), erste nicht 0
    expect(glieder[3].code).toMatch(/^[1-9]\d{4}$/)
  })
  it('Kette: jedes Rätsel öffnet mit dem Code des vorigen', () => {
    expect(glieder[0].oeffnetMit).toBeUndefined()
    glieder.slice(1).forEach((g, i) => expect(g.oeffnetMit).toBe(glieder[i].code))
    const schloesser = bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'schloss')
    expect(schloesser.map((s) => je.get(s.id)?.nr)).toEqual([1, 2, 3, 4])
    expect(bloecke.filter((b) => b.type === 'escape' && b.rolle === 'raetsel').every((b) => b.pageBreakBefore)).toBe(true)
  })
  it('Tabellen: fehlender x-Wert ist die Ziffer, die Tabelle bestätigt ihn', () => {
    const tabellen = bloecke.filter((b): b is TaskBlock => b.type === 'task' && b.answer.kind === 'tableFill').slice(0, 3)
    const ziffern = tabellen.map((t) => {
      const i = t.answer.rows.findIndex((r) => r[0] === '')
      // Zeile ohne x steht UNTEN, und es kommen mindestens zwei x-Werte infrage (Befund Praxislauf 17.12.2026)
      expect(i).toBe(t.answer.rows.length - 1)
      const gezeigt = new Set(
        t.answer.rows
          .map((r) => r[0])
          .filter(Boolean)
          .map(Number)
      )
      const hoechst = Math.max(...gezeigt)
      const frei = Array.from({ length: hoechst + 2 }, (_, x) => x).filter((x) => !gezeigt.has(x))
      expect(frei.length).toBeGreaterThanOrEqual(2)
      expect(t.answer.rows.slice(0, 2).every((r) => r[0] && r[1])).toBe(true)
      return t.answer.solutionRows[i][0]
    })
    expect(ziffern.join('')).toBe(glieder[0].code)
  })
  it('Sortieren: Ziffern in Wertreihenfolge = Code, Anzeige gemischt', () => {
    const t = bloecke.find((b): b is TaskBlock => b.type === 'task' && b.answer.kind === 'ordering')!
    expect(t.answer.items.map((x) => x.slice(2, 3)).join('')).toBe(glieder[2].code)
    expect(t.answer.displayOrder).not.toEqual([0, 1, 2, 3, 4, 5])
  })
  it('Lückentext: Ablenker, die eine Lösung sind, fallen weg; Code = Ziffern in Satzreihenfolge', () => {
    const kopf = bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.form === 'luecken')!
    expect(kopf.kasten).toHaveLength(7)
    const ziffern = kopf.kasten!.map((w) => Number(/⟨(\d)⟩/.exec(w)![1]))
    expect(new Set(ziffern).size).toBe(ziffern.length)
    const zeile = bloecke.filter((b): b is TaskBlock => b.type === 'task' && b.answer.kind === 'gapText').pop()!
    const code = [...zeile.answer.gapText.matchAll(/\[\[(\d)\]\]/g)].map((m) => m[1]).join('')
    expect(code).toBe(glieder[3].code)
    expect(code[0]).not.toBe('0')
  })
  it('Lückentext: keine falsche Zuordnung ergibt denselben Code (positionsabhängig)', () => {
    for (let n = 3; n <= 6; n++)
      for (let a = 0; a <= 3 && n + a <= 10; a++)
        expect(
          lueckenKollision(
            [...Array(n + a).keys()].map((i) => (i * 7 + 3) % 10),
            n
          )
        ).toBe(false)
  })
  it('meldet, was nicht nachrechenbar ist', () => {
    const kaputt: EscapeAntwort = {
      ...antwort,
      raetsel: antwort.raetsel!.map((r) =>
        r.form === 'tabelle'
          ? { ...r, teile: r.teile!.map((t, k) => (k === 1 ? { ...t, term: '100 · 1,05^x' } : t)) }
          : r.form === 'fehler'
          ? { ...r, teile: r.teile!.map((t) => ({ ...t, fehlerZeile: '1' })) }
          : r
      )
    }
    const { probleme: p } = escapeBloecke(meta, ALT, kaputt, 1)
    expect(p.some((x) => /keine glatten Werte/.test(x))).toBe(true)
    expect(p.some((x) => /rechnet falsch, ist aber nicht als Fehlerzeile/.test(x))).toBe(true)
  })
})

describe('Druck und Word (17.12.2026)', () => {
  it('Schülerblatt ohne Codes, Lösungsteil mit Übersicht; Word mit Seitenumbruch', async () => {
    const { readFileSync, writeFileSync } = await import('fs')
    const JSZip = (await import('jszip')).default
    const { buildWorksheetHtml } = await import('../src/renderer/src/modules/arbeitsblatt/render/printHtml')
    const { buildWorksheetDocx } = await import('../src/renderer/src/modules/arbeitsblatt/export/docx')
    const basis = JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet
    const { bloecke } = escapeBloecke(meta, ALT, antwort, 42)
    const ws = {
      ...basis,
      meta: { ...basis.meta, coverPage: false, subjectId: 'mathematik', subjectLabel: 'Mathematik', grade: 10, escape: ALT },
      sheets: [{ ...basis.sheets[0], blocks: bloecke }]
    }
    const blatt = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false }, null, '')
    const loesung = buildWorksheetHtml(ws, new Map(), { sheetIds: [ws.sheets[0].id], includeKey: false, keyOnly: true }, null, '')
    const { glieder } = escapeKette(bloecke)
    expect(blatt).toContain('STARTRÄTSEL')
    expect(blatt).toContain(`CODE ${glieder[0].code}`)
    expect(blatt).toContain('Abschlusscode')
    expect(blatt).not.toContain('Hinweise für die Lehrkraft')
    expect(blatt).not.toContain(glieder[3].herleitung)
    expect(loesung).toContain('Hinweise für die Lehrkraft')
    expect(loesung).toContain('Umschlag-Aufschrift')
    expect(loesung).toContain(glieder[3].code)
    const doc = await (await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: [ws.sheets[0].id], includeKey: true }, deps)))
      .file('word/document.xml')!
      .async('string')
    expect(doc).toContain('STARTRÄTSEL')
    expect(doc).toContain('pageBreakBefore')
    expect(doc).toContain('Umschlag-Aufschrift')
    if (process.env.ESCAPE_VORSCHAU) {
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/blatt.html`, blatt)
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/loesung.html`, loesung)
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/bloecke.json`, JSON.stringify(bloecke))
      writeFileSync(`${process.env.ESCAPE_VORSCHAU}/attrappe.json`, JSON.stringify({ verzoegerungMs: 500, antworten: { escape_room: antwort } }))
    }
  })
})

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const deps = { logo: null, schoolName: '', sizer: async () => ({ width: 10, height: 10 }), raster: async () => PNG, sidebar: async () => PNG }
