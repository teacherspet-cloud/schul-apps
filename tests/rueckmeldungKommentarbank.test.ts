import { describe, expect, it } from 'vitest'
import {
  bankText,
  eintraegeBereinigt,
  eintragAus,
  grundbank,
  passendeEintraege,
  randSprache,
  zielspracheVon
} from '../src/renderer/src/modules/rueckmeldung/kommentarbank'
import { tastenAuswertung } from '../src/renderer/src/modules/rueckmeldung/steps/MarkierWerkzeug'
import { kommentareBereinigt, vorgabenBereinigt } from '../src/shared/fachvorgaben'
import { ZEICHEN_GRUPPEN } from '../src/renderer/src/shared/korrekturzeichen'

/*
 * Etappe 4 (09.12.2026, abgestimmt): Kommentarbank je Fach – Grundbank, eigene, Fachgruppe; Zielsprache auch in Sek I
 * (umstellbar); Tastenkürzel. Recherche: recherche/kommentarbank-feedback-2026-12-09.md.
 */
describe('Grundbank', () => {
  it('jede Fachgruppe hat Fehler-, Lob- und Vorgehens-/Selbstkontroll-Kommentare; Lob ist nie nur „gut"', () => {
    for (const { id } of ZEICHEN_GRUPPEN) {
      const b = grundbank(id)
      expect(b.length, id).toBeGreaterThanOrEqual(10)
      expect(
        b.some((e) => e.art === 'fehler'),
        id
      ).toBe(true)
      expect(
        b.some((e) => e.art === 'lob'),
        id
      ).toBe(true)
      expect(
        b.some((e) => e.ebene !== 'aufgabe'),
        id
      ).toBe(true)
      for (const e of b.filter((x) => x.art === 'lob')) expect(e.text.split(/\s+/).length, e.text).toBeGreaterThan(2)
      // eindeutige Kennungen
      expect(new Set(b.map((e) => e.id)).size).toBe(b.length)
    }
  })
  it('Fremdsprachen: jeder Eintrag auf Englisch, Französisch und Spanisch', () => {
    for (const e of grundbank('fremdsprache')) expect(Object.keys(e.ziel ?? {}).sort(), e.text).toEqual(['en', 'es', 'fr'])
  })
  it('unpersönlich wie am Rand (kein du/Sie in der Grundbank)', () => {
    for (const { id } of ZEICHEN_GRUPPEN)
      for (const e of grundbank(id).filter((x) => x.ebene === 'aufgabe')) expect(e.text, e.text).not.toMatch(/\b(du|dein\w*|Sie|Ihr\w*)\b/)
  })
})

describe('Sprache und Text', () => {
  it('Zielsprache als Vorgabe, umstellbar; Latein und Deutsch deutsch', () => {
    expect(zielspracheVon('englisch')).toBe('en')
    expect(randSprache({ subjectId: 'englisch' })).toBe('en')
    expect(randSprache({ subjectId: 'englisch', kommentarSprache: 'de' })).toBe('de')
    expect(randSprache({ subjectId: 'latein' })).toBe('de')
    expect(randSprache({ subjectId: 'deutsch' })).toBe('de')
  })
  it('Platzhalter: Verbesserung eingesetzt, ohne sie kein hängender Doppelpunkt', () => {
    const e = grundbank('fremdsprache').find((x) => x.zeichen === 'T' && x.text.includes('{verbesserung}'))!
    expect(bankText(e, 'en', 'went')).toBe('Tense: went')
    expect(bankText(e, 'en')).toBe('Tense')
    expect(bankText(e, 'de', 'went')).toBe('Zeitform: went')
  })
})

describe('Passende Einträge', () => {
  const liste = [
    ...eintraegeBereinigt([{ id: 'x', gruppe: 'deutsch', text: 'Mein eigener R-Kommentar', art: 'fehler', zeichen: 'R' }], 'eigen'),
    ...grundbank('deutsch')
  ]
  it('gleiches Zeichen und eigene zuerst; Werkzeug zählt; Suche', () => {
    expect(passendeEintraege(liste, { art: 'fehler', zeichen: 'R' })[0].id).toBe('x')
    expect(passendeEintraege(liste, { art: 'hinweis', werkzeug: 'klammer' })[0].werkzeug).toBe('klammer')
    expect(passendeEintraege(liste, {}, 'zeilenangabe').every((e) => /zeilenangabe/i.test(e.text))).toBe(true)
  })
  it('eigener Eintrag aus einer Notiz; Bereinigung', () => {
    const e = eintragAus({ art: 'fehler', text: ' Satzbau prüfen ', zeichen: 'Sb', markierung: 'welle' }, 'deutsch', 'eigen')
    expect(e).toMatchObject({ gruppe: 'deutsch', art: 'fehler', text: 'Satzbau prüfen', zeichen: 'Sb', werkzeug: 'welle', quelle: 'eigen' })
    expect(eintraegeBereinigt([{ text: '' }, { text: 'ok', art: 'frage' }, 7], 'eigen')).toMatchObject([{ text: 'ok', art: 'hinweis' }])
  })
  it('Fachgruppe: geteilte Kommentare in den Fachvorgaben, ohne Doppelte', () => {
    const k = kommentareBereinigt([{ text: 'A' }, { text: 'a' }, { text: 'B', art: 'lob', von: 'Frau X' }, { text: '' }])
    expect(k.map((x) => x.text)).toEqual(['A', 'B'])
    expect(vorgabenBereinigt({ kommentare: [{ text: 'C' }] }).kommentare?.[0].text).toBe('C')
  })
})

describe('Tastenkürzel', () => {
  const zeichen = ['R', 'Z', 'Gr', 'W', 'Wdh', 'A']
  it('eindeutiges Zeichen sofort, mehrdeutiges wartet, Groß-/Kleinschreibung egal', () => {
    expect(tastenAuswertung('R', zeichen)).toEqual({ fertig: 'R', warten: false })
    expect(tastenAuswertung('r', zeichen)).toEqual({ fertig: 'R', warten: false })
    expect(tastenAuswertung('G', zeichen)).toEqual({ fertig: null, warten: true })
    expect(tastenAuswertung('Gr', zeichen)).toEqual({ fertig: 'Gr', warten: false })
    expect(tastenAuswertung('W', zeichen)).toEqual({ fertig: null, warten: true })
    expect(tastenAuswertung('x', zeichen)).toEqual({ fertig: null, warten: false })
  })
})
