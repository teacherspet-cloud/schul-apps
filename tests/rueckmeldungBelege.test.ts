import { describe, expect, it } from 'vitest'
import { kriterienNamen, kriteriumVon, wiederholungen, zaehlText, zaehlung, zaehlungFuerKi } from '../src/renderer/src/modules/rueckmeldung/belege'
import type { Abgabe, RandKommentar, Rueckmeldung } from '../src/renderer/src/modules/rueckmeldung/model/types'

/*
 * Etappe 3 (09.12.2026, abgestimmt): Markierung ↔ Kriterium, Belege je Kriterium, Fehler gezählt (Flüchtigkeit
 * getrennt, „s. o." nicht doppelt), Fehlerquote nur als Information und nicht, wo das Land sie ausschließt.
 */
const NAMEN = ['Inhalt und Aufbau', 'Ausdruck und Wortschatz', 'Sprachrichtigkeit']
const k = (id: string, x: Partial<RandKommentar>): RandKommentar => ({ id, zitat: 'wort', text: '', art: 'fehler', ...x })

describe('Kriterium einer Markierung', () => {
  it('gewählt vor abgeleitet; R → Sprachrichtigkeit, A → Ausdruck, Inh → Inhalt; Lob ohne Zeichen ohne Kriterium', () => {
    expect(kriteriumVon({ zeichen: 'R' }, NAMEN)).toEqual({ name: 'Sprachrichtigkeit', abgeleitet: true })
    expect(kriteriumVon({ zeichen: 'A' }, NAMEN)).toEqual({ name: 'Ausdruck und Wortschatz', abgeleitet: true })
    expect(kriteriumVon({ zeichen: 'Inh' }, NAMEN)?.name).toBe('Inhalt und Aufbau')
    expect(kriteriumVon({ zeichen: 'R', kriterium: 'Inhalt und Aufbau' }, NAMEN)).toEqual({ name: 'Inhalt und Aufbau', abgeleitet: false })
    expect(kriteriumVon({ kriterium: 'gibt es nicht' }, NAMEN)).toBeNull()
    expect(kriteriumVon({}, NAMEN)).toBeNull()
  })
  it('Kriterien: Bewertungstabelle, sonst „Worauf es ankam"', () => {
    const r = { tabelle: { kriterien: [{ kriterium: 'A' }, { kriterium: 'B' }] } } as unknown as Rueckmeldung
    expect(kriterienNamen(r, {} as Abgabe)).toEqual(['A', 'B'])
    expect(kriterienNamen({} as Rueckmeldung, { bogen: { kriterien: [{ kriterium: 'C' }] } } as unknown as Abgabe)).toEqual(['C'])
  })
})

describe('Zählung', () => {
  const rand: RandKommentar[] = [
    k('1', { zitat: 'wit', zeichen: 'R' }),
    k('2', { zitat: 'Whil', zeichen: 'R', fluechtig: true }),
    k('3', { zitat: 'wit', zeichen: 'R' }), // derselbe Fehler noch einmal → s. o.
    k('4', { zitat: 'goed', zeichen: 'Gr' }),
    k('5', { zitat: 'nice', zeichen: 'A' }),
    k('6', { zitat: 'These', art: 'lob', kriterium: 'Inhalt und Aufbau' }),
    k('7', { zitat: 'neu', zeichen: 'R', vorschlag: true }), // Vorschlag der KI zählt noch nicht
    k('8', { zitat: 'Sinn?', art: 'hinweis' })
  ]
  const r = { meta: { stateId: 'NI', grade: 9 }, tabelle: { kriterien: NAMEN.map((kriterium) => ({ kriterium })) } } as unknown as Rueckmeldung
  const a = { text: 'eins zwei drei vier fünf sechs sieben acht neun zehn '.repeat(5), bogen: { rand } } as unknown as Abgabe
  it('Wiederholungsfehler automatisch erkannt, ausdrücklich aufhebbar', () => {
    expect([...wiederholungen(rand)]).toEqual(['3'])
    expect([...wiederholungen(rand.map((x) => (x.id === '3' ? { ...x, wiederholung: false } : x)))]).toEqual([])
  })
  it('je Kriterium: Fehler je Zeichen, Flüchtigkeit, s. o., Lob; Vorschläge zählen nicht; ohne Kriterium gesammelt', () => {
    const z = zaehlung(r, a)
    const sprache = z.kriterien.find((x) => x.name === 'Sprachrichtigkeit')!
    expect(sprache.fehler).toEqual({ R: 2, Gr: 1 })
    expect(sprache.fluechtig).toBe(1)
    expect(sprache.wiederholung).toBe(1)
    expect(zaehlText(sprache)).toBe('2 R, 1 Gr · davon 1 Flüchtigkeit · 1 s. o. (nicht gewertet)')
    expect(z.kriterien.find((x) => x.name === 'Inhalt und Aufbau')!.lob).toBe(1)
    expect(z.ohneKriterium.map((x) => x.id)).toEqual(['8'])
    expect(z.woerter).toBe(50)
    expect(z.sprachfehler).toBe(3)
    expect(z.je100).toBe(6)
  })
  it('keine Fehlerquote, wo das Land sie ausschließt (Berlin)', () => {
    const be = { ...r, meta: { stateId: 'BE', grade: 9 } } as unknown as Rueckmeldung
    expect(zaehlung(be, a).je100).toBeNull()
  })
  it('Feststellung für die KI nennt Zählung, Belege und Umfang', () => {
    const t = zaehlungFuerKi(zaehlung(r, a))
    expect(t).toMatch(/FESTSTELLUNGEN DER LEHRKRAFT/)
    expect(t).toMatch(/- Sprachrichtigkeit: 2 R, 1 Gr/)
    expect(t).toMatch(/Umfang: 50 Wörter/)
  })
})
