import { describe, expect, it } from 'vitest'
import { kommentarAus, markerKriterien, markerLegende, werkzeugVon } from '../src/renderer/src/modules/rueckmeldung/markieren'
import { MARKER_FARBEN, markenStil, randLayout } from '../src/renderer/src/modules/rueckmeldung/korrekturrand'
import { teilHtml, teilStil } from '../src/renderer/src/modules/rueckmeldung/blattLayout'
import { markenHtml, markenTeile } from '../src/renderer/src/modules/rueckmeldung/handschrift/darstellung'
import { auswahlVon, seitenWoerter, wortIndexAn, type Handschrift } from '../src/renderer/src/modules/rueckmeldung/handschrift/lage'
import type { Abgabe, RandKommentar, Rueckmeldung } from '../src/renderer/src/modules/rueckmeldung/model/types'

/*
 * Etappe 1 des Konzepts „Korrigieren wie auf Papier" (09.12.2026, abgestimmt): Strecken über Zeilen, Klammer für
 * Passagen, Einfügen und Streichen, Textmarker je Kriterium – gleich für getippten Text und Handschrift.
 */

describe('Werkzeuge', () => {
  it('jedes Werkzeug setzt Art und Markierung; Einfügen mit „^", wenn das Fach es führt', () => {
    expect(kommentarAus('fehler', [])).toEqual({ art: 'fehler', markierung: 'strich' })
    expect(kommentarAus('welle', [])).toMatchObject({ art: 'fehler', markierung: 'welle' })
    expect(kommentarAus('lob', [])).toMatchObject({ art: 'lob', markierung: 'strich' })
    expect(kommentarAus('klammer', [])).toMatchObject({ art: 'hinweis', markierung: 'klammer' })
    expect(kommentarAus('einfuegen', [{ zeichen: '^' }])).toMatchObject({ art: 'fehler', markierung: 'einfuegen', zeichen: '^' })
    expect(kommentarAus('einfuegen', [])).not.toHaveProperty('zeichen')
    expect(kommentarAus('marker', [], { farbe: '#8ce99a', kriterium: 'These' })).toMatchObject({ markierung: 'marker', farbe: '#8ce99a', kriterium: 'These' })
  })
  it('Stil: gewählte Markierung vor Art und Zeichen; ältere Kommentare wie bisher', () => {
    expect(markenStil({ art: 'fehler', zeichen: 'A' })).toBe('wellig')
    expect(markenStil({ art: 'fehler', zeichen: 'A', markierung: 'strich' })).toBe('fehler')
    expect(markenStil({ art: 'hinweis', markierung: 'klammer' })).toBe('klammer')
    expect(markenStil({ art: 'lob', markierung: 'welle' })).toBe('wellig')
    expect(werkzeugVon({ art: 'lob', markierung: 'strich' })).toBe('lob')
    expect(werkzeugVon({ art: 'hinweis', markierung: 'marker' })).toBe('marker')
  })
  it('Textmarker je Kriterium: Tabelle, sonst Kriterien des Bogens, sonst vier freie Farben; Legende', () => {
    const r = { tabelle: { kriterien: [{ kriterium: 'These' }, { kriterium: 'Beleg' }, { kriterium: 'These' }] } } as unknown as Rueckmeldung
    expect(markerKriterien(r, {} as Abgabe)).toEqual([
      { farbe: MARKER_FARBEN[0], kriterium: 'These' },
      { farbe: MARKER_FARBEN[1], kriterium: 'Beleg' }
    ])
    const a = { bogen: { kriterien: [{ kriterium: 'Filmische Mittel' }] } } as unknown as Abgabe
    expect(markerKriterien({} as Rueckmeldung, a)[0].kriterium).toBe('Filmische Mittel')
    expect(markerKriterien({} as Rueckmeldung, {} as Abgabe)).toHaveLength(4)
    const rand: RandKommentar[] = [
      { id: '1', zitat: 'x', text: '', art: 'hinweis', markierung: 'marker', farbe: '#a', kriterium: 'These' },
      { id: '2', zitat: 'y', text: 'Beispiel', art: 'hinweis', markierung: 'marker', farbe: '#b' },
      { id: '3', zitat: 'z', text: '', art: 'hinweis', markierung: 'marker', farbe: '#a', kriterium: 'These' }
    ]
    expect(markerLegende(rand)).toEqual([
      { farbe: '#a', name: 'These' },
      { farbe: '#b', name: 'Beispiel' }
    ])
  })
})

describe('Getippter Text', () => {
  const text = 'Ich finde das Handyverbot falsch. Wir brauchen es im Unterricht.'
  const rand: RandKommentar[] = [
    { id: 'k', zitat: 'Ich finde das Handyverbot falsch.', text: 'These', art: 'hinweis', markierung: 'klammer' },
    { id: 'e', zitat: 'brauchen', text: 'Objekt fehlt', art: 'fehler', markierung: 'einfuegen' },
    { id: 'm', zitat: 'im Unterricht', text: '', art: 'hinweis', markierung: 'marker', farbe: '#a5d8ff' }
  ]
  const teile = randLayout(text, rand).absaetze[0].teile
  const stil = (nr: number | undefined): ReturnType<typeof markenStil> => markenStil(rand[(nr ?? 1) - 1])
  const html = teile.map((t) => teilHtml(t, stil)).join('')
  it('Klammer um die Passage, Einfügezeichen nach der Stelle, Textmarker als Hintergrund', () => {
    expect(html).toContain('<span class="bl-kl">[</span><span class="bl-m klammer">Ich finde das Handyverbot falsch.</span><span class="bl-kl">]</span>')
    expect(html).toMatch(/<span class="bl-m einfuegen">brauchen<\/span><span class="bl-einf">∧<\/span>/)
    expect(html).toContain('<span class="bl-m marker" style="background-color:#a5d8ff">im Unterricht</span>')
  })
  it('Stelle über einen Absatzwechsel: der Teil ohne Nummer behält seinen Stil', () => {
    const zwei = randLayout('Erster Satz geht\nweiter hier.', [{ id: 's', zitat: 'geht weiter', text: '', art: 'fehler', markierung: 'streichen' }])
    const vorn = zwei.absaetze[0].teile.find((t) => t.art)!
    expect(vorn.nr).toBeUndefined()
    expect(teilStil(vorn, () => 'fehler')).toBe('streichen')
  })
})

describe('Handschrift', () => {
  const hs: Handschrift = {
    seiten: [{ b: 1000, h: 1400 }],
    zeilen: [
      { seite: 0, text: 'The family has', woerter: ['The', 'family', 'has'].map((t, i) => ({ t, k: { x: 10 + i * 15, y: 20, w: 12, h: 3 } })) },
      { seite: 0, text: 'to deal wit', woerter: ['to', 'deal', 'wit'].map((t, i) => ({ t, k: { x: 10 + i * 15, y: 24, w: 12, h: 3 } })) }
    ]
  }
  const liste = seitenWoerter(hs, 0)
  it('Ziehen über Zeilen: Zitat und je Zeile ein Kasten, Richtung egal', () => {
    const vor = auswahlVon(liste, 1, 4, 0)
    expect(vor.zitat).toBe('family has to deal')
    expect(vor.stellen).toEqual([
      { seite: 0, x: 25, y: 20, w: 27, h: 3 },
      { seite: 0, x: 10, y: 24, w: 27, h: 3 }
    ])
    expect(auswahlVon(liste, 4, 1, 0)).toEqual(vor)
    expect(wortIndexAn(liste, 41, 25)).toBe(5)
    expect(wortIndexAn(liste, 90, 90)).toBe(-1)
  })
  it('Klammer über die Passage, Einfügezeichen am Ende, Textmarker mit Farbe, Durchstreichen', () => {
    const k = (id: string, markierung: RandKommentar['markierung'], extra: Partial<RandKommentar> = {}): { nr: number; k: RandKommentar } => ({
      nr: 1,
      k: { id, zitat: '', text: '', art: 'hinweis', markierung, stellen: auswahlVon(liste, 1, 4, 0).stellen, ...extra }
    })
    const notizen = [
      k('kl', 'klammer'),
      k('ei', 'einfuegen', { art: 'fehler' }),
      k('ma', 'marker', { farbe: '#8ce99a' }),
      k('st', 'streichen', { art: 'fehler' })
    ]
    const teile = markenTeile(notizen, 0, (g) => markenStil(g.k), 170)
    const klammer = teile.find((t) => t.klasse === 'bl-hs-klammer')!
    expect(klammer.stil).toEqual({ left: '52.8%', top: '20%', height: '7%' })
    // Am rechten Rand der Schrift (wie am Heftrand), nicht mitten in der Zeile
    expect(markenTeile(notizen, 0, (g) => markenStil(g.k), 170, 80).find((t) => t.klasse === 'bl-hs-klammer')!.stil.left).toBe('80.8%')
    expect(teile.filter((t) => t.klasse === 'bl-hs-einf')).toHaveLength(1)
    expect(teile.find((t) => t.id === 'ma')!.stil.backgroundColor).toBe('#8ce99a')
    expect(teile.filter((t) => t.klasse === 'bl-hs-stelle streichen')).toHaveLength(2)
    expect(markenHtml(notizen, 0, (g) => markenStil(g.k), 170)).toContain('background-color:#8ce99a')
  })
})

describe('Vorschläge der KI (Etappe 2)', () => {
  it('übernehmen, verwerfen, offene zählen', async () => {
    const { offeneVorschlaege, vorschlaegeUebernehmen, vorschlaegeVerwerfen } = await import('../src/renderer/src/modules/rueckmeldung/markieren')
    const b = { rand: [{ id: '1', zitat: 'a', text: '', art: 'fehler', vorschlag: true }, { id: '2', zitat: 'b', text: '', art: 'lob' }] as RandKommentar[] }
    expect(offeneVorschlaege(b).map((k) => k.id)).toEqual(['1'])
    const c = structuredClone(b)
    vorschlaegeUebernehmen(c)
    expect(offeneVorschlaege(c)).toHaveLength(0)
    expect(c.rand).toHaveLength(2)
    vorschlaegeVerwerfen(b)
    expect(b.rand.map((k) => k.id)).toEqual(['2'])
  })
  it('im Bogen für die Lernenden fehlen Vorschläge, in der Ansicht stehen sie da', async () => {
    const { blattModell } = await import('../src/renderer/src/modules/rueckmeldung/blattLayout')
    const r = { meta: { formen: ['rand'], anrede: 'du', subjectLabel: 'Deutsch', grade: 7, title: '' }, grundlage: { titel: 'T', aufgaben: '', erwartung: '' } } as unknown as Rueckmeldung
    const a = {
      id: 'a',
      kuerzel: 'S1',
      name: '',
      dateiname: '',
      text: 'Ich finde das gut.',
      bilder: [],
      bogen: {
        staerken: [],
        schritte: [],
        kriterien: [],
        rand: [
          { id: 'v', zitat: 'finde', text: 'KI', art: 'fehler', vorschlag: true },
          { id: 'b', zitat: 'gut', text: 'bestätigt', art: 'lob' }
        ]
      }
    } as unknown as Abgabe
    const druck = blattModell(r, a).absaetze!.flatMap((x) => x.notizen.map((g) => g.k.id))
    const ansicht = blattModell(r, a, { ansicht: true }).absaetze!.flatMap((x) => x.notizen.map((g) => g.k.id))
    expect(druck).toEqual(['b'])
    expect(ansicht.sort()).toEqual(['b', 'v'])
  })
})
