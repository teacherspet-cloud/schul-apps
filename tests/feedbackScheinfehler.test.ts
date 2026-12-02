/**
 * Scheinfehler im Aufgaben-Feedback (02.12.2026, Befund der Lehrkraft, Mathe Aufgabe 4b: „Satzzeichen am Satzende
 * fehlt" an „wurde." – der Punkt stand da; die KI las den Schreibschrift-Text vom Seitenbild).
 */
import { describe, expect, it } from 'vitest'
import { aufgabenFeedbackAnfrage, ohneScheinfehler, type AufgabenFeedback, type BlattAufgabe } from '../src/shared/blattFreigabe'

const antwort = '1) AB ist 4 cm BC ist 7 cm CA ist 5 cm. Das bedeutet, dass a (= 6 cm) nicht korrekt eingezeichnet ist, da a mit 7 cm eingezeichnet wurde.'
const fb = (m: NonNullable<AufgabenFeedback['markierungen']>): AufgabenFeedback => ({ einschaetzung: 'teilweise', text: '', markierungen: m })

describe('ohneScheinfehler', () => {
  it('„Satzzeichen fehlt", obwohl der Punkt dasteht → weg', () => {
    const r = ohneScheinfehler(fb([{ zitat: 'wurde', art: 'fehler', text: 'Satzzeichen am Satzende fehlt.', zeichen: 'Sch', verbesserung: 'wurde.' }]), antwort)
    expect(r.markierungen).toBeUndefined()
  })

  it('Verbesserung, die nur Satzzeichen ergänzt und schon dasteht → weg; andere Markierungen bleiben', () => {
    const r = ohneScheinfehler(
      fb([
        { zitat: 'wurde', art: 'fehler', text: 'Punkt', zeichen: 'Z', verbesserung: 'wurde.' },
        { zitat: 'AB ist 4 cm', art: 'lob', text: 'Grundseite passend gemessen' }
      ]),
      antwort
    )
    expect(r.markierungen?.map((m) => m.zitat)).toEqual(['AB ist 4 cm'])
  })

  it('echte Fehler bleiben (fehlendes Komma, falsches Wort)', () => {
    const a = 'Ich glaube dass die Seite das richtige Maß hat'
    const r = ohneScheinfehler(
      fb([
        { zitat: 'glaube dass', art: 'fehler', text: 'Komma vor dem Nebensatz fehlt', zeichen: 'Z', verbesserung: 'glaube, dass' },
        { zitat: 'hat', art: 'fehler', text: 'Satzzeichen am Satzende fehlt', zeichen: 'Z', verbesserung: 'hat.' }
      ]),
      a
    )
    expect(r.markierungen).toHaveLength(2)
  })

  it('Auftrag: getippter Text zählt für die Zeichensetzung, nicht das Bild', () => {
    const a = { nr: 4, anweisung: 'Begründe …', erwartung: '…' } as BlattAufgabe
    const mitBild = aufgabenFeedbackAnfrage(a, antwort, ['data:image/png;base64,AAAA'])
    expect(mitBild.user).toMatch(/GETIPPTER TEXT/)
    expect(mitBild.user).toMatch(/FACHLICH RICHTIG BLEIBT RICHTIG/)
  })
})
