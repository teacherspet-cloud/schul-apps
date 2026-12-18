import { describe, expect, it } from 'vitest'
import {
  befundLage,
  codeNormal,
  codePruefen,
  ENDE_MARKE,
  ESCAPE_PAUSE_MS,
  escapeFreigabeAus,
  escapeHtmlBis,
  ESCAPE_HTML_GESPERRT,
  escapeLageAus,
  escapeLegenAus,
  lageAblesen,
  escapeSicht,
  escapeUebersicht,
  hinweisVerraet,
  naechsteKarte,
  neuerStand,
  stufenMarke,
  type EscapeFreigabe
} from '../src/shared/escapeDigital'
import { escapeFreigabeDaten, legeMaterial } from '../src/renderer/src/modules/arbeitsblatt/generation/escapeFreigabe'
import type { Sheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const f: EscapeFreigabe = {
  raetsel: [
    { nr: 1, titel: 'Start', code: '354', schritte: '', tipps: ['Denkanstoß 1', 'Fast die Lösung 1'], aufgaben: [1] },
    { nr: 2, titel: 'Mitte', code: 'FAKTOR', schritte: '', tipps: ['Denkanstoß 2'], aufgaben: [2, 3] },
    { nr: 3, titel: 'Ende', code: '458', schritte: '', tipps: [], aufgaben: [4] }
  ]
}

describe('Escape Room digital: Schloss', () => {
  it('richtiger Code öffnet die nächste Stufe, Groß/Klein und Leerzeichen egal', () => {
    const r = codePruefen(f, neuerStand(0), ' 3 5 4 ', 1000)
    expect(r.art).toBe('richtig')
    expect(r.stand.stufe).toBe(2)
    const r2 = codePruefen(f, r.stand, 'faktor', 2000)
    expect(r2.art).toBe('richtig')
    expect(codeNormal('Fußball')).toBe('FUSSBALL')
  })
  it('nach 3 falschen Codes 1 Minute Pause, währenddessen gesperrt, danach wieder frei', () => {
    let s = neuerStand(0)
    for (let i = 0; i < 2; i++) {
      const r = codePruefen(f, s, '111', 1000 + i)
      expect(r.art === 'falsch' && !r.pause).toBe(true)
      s = r.stand
    }
    const r3 = codePruefen(f, s, '111', 2000)
    expect(r3.art === 'falsch' && r3.pause).toBe(true)
    s = r3.stand
    expect(codePruefen(f, s, '354', 3000).art).toBe('gesperrt')
    // Auch der richtige Code zählt während der Pause nicht
    expect(escapeSicht(f, s, 3000).sperreSekunden).toBeGreaterThan(50)
    const danach = codePruefen(f, s, '354', 2000 + ESCAPE_PAUSE_MS + 1)
    expect(danach.art).toBe('richtig')
  })
  it('alle gelöst: fertig; Sicht verrät keinen Code', () => {
    let s = neuerStand(0)
    for (const c of ['354', 'FAKTOR', '458']) s = codePruefen(f, s, c, 1).stand
    expect(s.stufe).toBe(4)
    expect(codePruefen(f, s, 'x', 2).art).toBe('fertig')
    const sicht = escapeSicht(f, neuerStand(0), 0)
    expect(JSON.stringify(sicht)).not.toMatch(/354|FAKTOR|458/)
    expect(sicht.laenge).toBe(3)
    const lk = escapeUebersicht(f, s, 5)
    expect(lk.fertig).toBe(true)
    // Keine Arbeitszeiten für Lehrkräfte (Regel 23.10.2026)
    expect(Object.keys(lk).some((k) => /minute|zeit|dauer/i.test(k))).toBe(false)
  })
  it('Hilfekarten der Reihe nach, dann keine mehr', () => {
    const s = neuerStand(0)
    expect(naechsteKarte(f, s)).toBe('Denkanstoß 1')
    s.hinweise['1'] = [{ text: 'Denkanstoß 1', art: 'karte', zeit: 0 }]
    expect(naechsteKarte(f, s)).toBe('Fast die Lösung 1')
    // KI-Hinweise zählen nicht als Karte
    s.hinweise['1'].push({ text: 'KI', art: 'ki', zeit: 0 })
    expect(naechsteKarte(f, s)).toBe('Fast die Lösung 1')
    s.hinweise['1'].push({ text: 'Fast die Lösung 1', art: 'karte', zeit: 0 })
    expect(naechsteKarte(f, s)).toBeNull()
  })
  it('Schülerblatt nur bis zur erreichten Stufe', () => {
    const html = `<body><div class="ws-page">E+R1</div>${stufenMarke(2)}<div class="ws-page">R2 CODE 354</div>${stufenMarke(
      3
    )}<div class="ws-page">R3 CODE FAKTOR</div>${ENDE_MARKE}<div class="ws-page">Quellen</div></body>`
    const eins = escapeHtmlBis(html, 1)
    expect(eins).toContain('E+R1')
    expect(eins).toContain('Quellen')
    expect(eins).not.toMatch(/354|FAKTOR/)
    expect(escapeHtmlBis(html, 2)).toContain('CODE 354')
    expect(escapeHtmlBis(html, 2)).not.toContain('FAKTOR')
    expect(escapeHtmlBis(html, 3)).toBe(html)
    expect(escapeHtmlBis(html, 4)).toBe(html)
    // Mit Zahl der Rätsel (18.12.2026): sicher geschlossen – ohne Marken geht nie das ganze Blatt hinaus
    expect(escapeHtmlBis(html, 1, 3)).toBe(eins)
    expect(escapeHtmlBis(html, 3, 3)).toBe(html)
    const ohneMarken = '<body><div class="ws-page">E+R1</div><div class="ws-page">R2 CODE 354</div></body>'
    expect(escapeHtmlBis(ohneMarken, 1, 2)).toBe(ESCAPE_HTML_GESPERRT)
    expect(escapeHtmlBis(ohneMarken, 1, 2)).not.toContain('354')
    expect(escapeHtmlBis(ohneMarken, 2, 2)).toBe(ohneMarken)
  })
  it('Freigabe aus der Anfrage: nur mit Codes, gekürzt', () => {
    expect(escapeFreigabeAus({ raetsel: [{ code: '' }] })).toBeNull()
    expect(escapeFreigabeAus({})).toBeNull()
    const g = escapeFreigabeAus({ raetsel: [{ code: 'ab c', titel: 'x', tipps: ['t', 5], aufgaben: [1, 'z', -1, 2] }] })!
    expect(g.raetsel[0]).toMatchObject({ nr: 1, code: 'ABC', tipps: ['t', '5'], aufgaben: [1, 2] })
  })
  it('Befund und Lösungsfilter', () => {
    expect(befundLage({ aufgaben: [{ nr: 1, richtig: 2, gesamt: 3, falsch: [] }] })).toBe('fehler')
    expect(befundLage({ aufgaben: [{ nr: 1, richtig: 3, gesamt: 3, falsch: [] }] })).toBe('alles-richtig')
    expect(befundLage({ aufgaben: [{ nr: 1, richtig: 0, gesamt: 0, falsch: [] }] })).toBe('nicht-pruefbar')
    expect(hinweisVerraet('Euer Code ist 3 5 4.', '354', [])).toBe(true)
    expect(hinweisVerraet('In Zeile 3 kommt 432 heraus.', '354', ['432'])).toBe(true)
    expect(hinweisVerraet('Prüft in Aufgabe 2, ob ihr zuerst die Potenz berechnet habt.', '354', ['432'])).toBe(false)
  })
})

describe('Escape Room digital: Freigabe aus dem Blatt', () => {
  it('Codes, Hilfekarten und Aufgaben je Rätsel', () => {
    const b = (x: Partial<WsBlock> & { type: string; id: string }): WsBlock => x as unknown as WsBlock
    const sheet = {
      id: 's',
      title: '',
      blocks: [
        b({ type: 'escape', id: 'e', rolle: 'einstieg', title: 'E', text: '' } as never),
        b({ type: 'escape', id: 'r1', rolle: 'raetsel', title: 'Eins', text: 'Schritt 1: rechnen', code: '354' } as never),
        b({ type: 'task', id: 't1', instruction: 'a', parts: [], answer: {} } as never),
        b({ type: 'scaffold', id: 'h1', variant: 'hilfekarten', items: ['Tipp A', 'Tipp B'] } as never),
        b({ type: 'escape', id: 's1', rolle: 'schloss', title: '', text: '' } as never),
        b({ type: 'escape', id: 'r2', rolle: 'raetsel', title: 'Zwei', text: '', code: 'faktor' } as never),
        b({ type: 'task', id: 't2', instruction: 'b', parts: [], answer: {} } as never),
        b({ type: 'task', id: 't3', instruction: 'c', parts: [], answer: {} } as never),
        b({ type: 'scaffold', id: 'h2', variant: 'hilfekarten', items: ['Tipp C'] } as never)
      ]
    } as unknown as Sheet
    const d = escapeFreigabeDaten(sheet)!
    expect(d.raetsel.map((r) => r.code)).toEqual(['354', 'FAKTOR'])
    expect(d.raetsel[0].tipps).toEqual(['Tipp A', 'Tipp B'])
    expect(d.raetsel[1].tipps).toEqual(['Tipp C'])
    expect(d.raetsel[0].aufgaben).toHaveLength(1)
    expect(d.raetsel[1].aufgaben).toHaveLength(2)
    expect(d.raetsel[0].schritte).toMatch(/rechnen/)
    // Ohne Code: keine digitale Freigabe
    const ohne = { ...sheet, blocks: sheet.blocks.map((x) => (x.id === 'r2' ? { ...x, code: '' } : x)) } as Sheet
    expect(escapeFreigabeDaten(ohne)).toBeNull()
  })
})

describe('Escape Room digital: Legefläche (Etappe 5)', () => {
  const domino = {
    art: 'domino' as const,
    karten: [
      { links: 'START', rechts: '2³', buchstabe: 'F' },
      { links: '8', rechts: '3²', buchstabe: 'A' },
      { links: '9', rechts: 'ZIEL', buchstabe: '' }
    ]
  }
  it('Lage wird nur in der Form geprüft, Ablesen ergibt die Buchstaben', () => {
    expect(escapeLageAus(domino, { kette: [0, 1, 2] })).toEqual({ kette: [0, 1, 2] })
    expect(escapeLageAus(domino, { kette: [0, 0] })).toBeNull()
    expect(escapeLageAus(domino, { kette: [5] })).toBeNull()
    expect(lageAblesen(domino, { kette: [0, 1, 2] })).toBe('FA')
    expect(lageAblesen(domino, { kette: [1, 0] })).toBe('AF')
  })
  it('Trio: nur bekannte Marken, Ablesen in Termreihenfolge', () => {
    const trio = {
      art: 'trio' as const,
      terme: [
        { marke: 'A', term: 'x' },
        { marke: 'B', term: 'y' }
      ],
      graphen: [
        { ziffer: '9', bild: 'data:image/svg+xml;utf8,x' },
        { ziffer: '1', bild: 'data:image/svg+xml;utf8,y' }
      ],
      situationen: [{ marke: 'I', text: '' }]
    }
    const l = escapeLageAus(trio, { zu: { A: { graph: '9', situation: 'I' }, B: { graph: '7' }, Z: { graph: '1' } } })
    expect(l).toEqual({ zu: { A: { graph: '9', situation: 'I' } } })
    expect(lageAblesen(trio, l!)).toBe('9·')
  })
  it('Legematerial: Bilder nur als SVG, Längen begrenzt', () => {
    const t = escapeLegenAus({
      art: 'trio',
      terme: [{ marke: 'A', term: 'x' }],
      graphen: [
        { ziffer: '1', bild: 'javascript:alert(1)' },
        { ziffer: '2', bild: 'data:image/svg+xml;utf8,ok' }
      ],
      situationen: [{ marke: 'I', text: 't' }]
    })
    expect(t && t.art === 'trio' && t.graphen.map((g) => g.ziffer)).toEqual(['2'])
    expect(escapeLegenAus({ art: 'domino', karten: [{}] })).toBeUndefined()
  })
  it('Freigabe-Material verrät keine Lösung (keine Kette, keine Terme an den Graphen)', () => {
    const trioM = {
      art: 'trio' as const,
      fenster: { xMax: 6, yMax: 400, yStep: 100 },
      terme: [{ marke: 'A', term: '20 · 1,5^x' }],
      graphen: [
        { ziffer: '4', term: '20 · 1,5^x' },
        { ziffer: '7', term: '200 · 0,7^x' }
      ],
      situationen: [{ marke: 'I', text: 'Zellen' }],
      loesung: [{ graph: '4', situation: 'I' }],
      xName: 'Zeit',
      yName: 'Bestand'
    }
    const l = legeMaterial(trioM)!
    expect(JSON.stringify(l)).not.toMatch(/loesung|0,7/)
    expect(l.art === 'trio' && l.terme[0].term).toBe('20 · 1,5ˣ')
    const d = legeMaterial({ art: 'domino', karten: [{ links: 'START', rechts: '**Berechne** 2^3', buchstabe: 'F' }], kette: [0] })!
    expect(d).toEqual({ art: 'domino', karten: [{ links: 'START', rechts: 'Berechne 2³', buchstabe: 'F' }] })
  })
})
