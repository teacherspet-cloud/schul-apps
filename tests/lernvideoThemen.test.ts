import { describe, expect, it } from 'vitest'
import { aehnlich, kandidatenAus, kiVorschlaegeAus, kontextText, type ThemenKontext } from '../src/shared/lernvideoThemen'

/*
 * Themenvorschläge für Lernvideos und Hörtexte (10.12.2026): Stufe 1 ohne KI aus den Daten der Lerngruppe – Reihe zuerst,
 * dann Fehler/Unsicheres, Lehrwerk, Material, Kerncurriculum; Doppeltes fällt weg; vorhandene Videos werden erkannt.
 */
const basis: ThemenKontext = {
  fachId: 'englisch',
  fach: 'Englisch',
  jahrgang: 7,
  lehrwerk: 'Green Line 3, Unit 2',
  reihen: [
    {
      titel: 'Holidays in Britain',
      lernziele: [{ text: 'Die Lernenden berichten über vergangene Ferien.' }],
      naechste: [{ titel: 'Simple past: Fragen mit did', lernziele: [{ text: 'Die Lernenden bilden Fragen im simple past.', ichKann: 'Ich kann Fragen mit did stellen.' }] }]
    }
  ],
  fehler: ['since und for verwechselt (9 von 24)'],
  unsicher: ['Present perfect: Bildung (6 von 24)', 'Wörter castle (3 von 24); beach (3 von 24)'],
  grammatik: { aktuell: ['present perfect: Bildung', 'since / for'], naechste: ['will-future'], unit: 'Unit 2', naechsteUnit: 'Unit 3' },
  kapitel: { aktuell: 'London: Wow! (London; Sehenswürdigkeiten)', naechste: 'A trip to Scotland' },
  materialien: ['Arbeitsblatt Present perfect'],
  kc: ['Sprachmittlung', 'Hör-/Hörsehverstehen'],
  vorhanden: [{ id: 'lv1', titel: 'Since oder for?', thema: 'since und for' }]
}

describe('Stufe 1: Kandidaten ohne KI', () => {
  it('Reihe zuerst mit ihrem Lernziel, dann Fehler mit Anteil; Wortlisten nicht als Videothema', () => {
    const k = kandidatenAus(basis, 'video')
    expect(k[0]).toMatchObject({ quelle: 'reihe', thema: 'Simple past: Fragen mit did', lernziel: 'Die Lernenden bilden Fragen im simple past.', ichKann: 'Ich kann Fragen mit did stellen.', hinweis: 'Holidays in Britain' })
    expect(k[1]).toMatchObject({ quelle: 'fehler', thema: 'since und for verwechselt', hinweis: '9 von 24' })
    expect(k.some((v) => /castle/.test(v.thema))).toBe(false)
    expect(k.find((v) => v.quelle === 'unsicher')?.hinweis).toBe('6 von 24')
  })

  it('Doppeltes fällt weg (present perfect aus Vorwissen und Lehrwerk nur einmal), nächste Unit als Vorbereitung', () => {
    const k = kandidatenAus(basis, 'video')
    expect(k.filter((v) => /present perfect/i.test(v.thema))).toHaveLength(1)
    expect(k.find((v) => v.quelle === 'naechste')).toMatchObject({ thema: 'will-future', hinweis: 'Vorbereitung Unit 3' })
  })

  it('erkennt ein vorhandenes eigenes Lernvideo zum selben Thema', () => {
    const k = kandidatenAus(basis, 'video')
    expect(k.find((v) => v.quelle === 'fehler')?.vorhanden).toEqual({ id: 'lv1', titel: 'Since oder for?' })
  })

  it('Hörtext: Kapitelthemen statt Grammatik und Fehler, Hörverstehens-Lernziel', () => {
    const k = kandidatenAus(basis, 'hoertext')
    expect(k.some((v) => v.quelle === 'fehler' || v.quelle === 'lehrwerk')).toBe(false)
    const kap = k.find((v) => v.quelle === 'kapitel')!
    expect(kap.thema).toContain('London')
    expect(kap.lernziel).toMatch(/Hörtext/)
    expect(k.some((v) => v.vorhanden)).toBe(false)
  })

  it('ohne Lerngruppe nur Lehrplan; leerer Kontext liefert nichts', () => {
    const k = kandidatenAus({ fachId: 'geschichte', fach: 'Geschichte', jahrgang: 8, kc: ['Französische Revolution', 'Industrialisierung'] }, 'video')
    expect(k.map((v) => v.quelle)).toEqual(['kc', 'kc'])
    expect(kandidatenAus({ fachId: 'mathe', fach: 'Mathematik', jahrgang: 6 }, 'video')).toEqual([])
  })
})

describe('Stufe 2: KI-Antwort', () => {
  it('übernimmt nur vollständige Vorschläge, bekannte Quellen/Arten, höchstens fünf', () => {
    const v = kiVorschlaegeAus(
      {
        vorschlaege: [
          { thema: 'since oder for?', lernziel: 'Die Lernenden unterscheiden since und for.', ichKann: 'Ich kann …', quelle: 'fehler', art: 'erklaerfilm', begruendung: '9 von 24 verwechseln es.' },
          { thema: 'ohne Lernziel', lernziel: '' },
          { thema: 'Did-Fragen', lernziel: 'Fragen bilden', quelle: 'quatsch', art: 'kino' }
        ]
      },
      basis,
      'video'
    )
    expect(v).toHaveLength(2)
    expect(v[0]).toMatchObject({ quelle: 'fehler', art: 'erklaerfilm', vorhanden: { id: 'lv1' } })
    expect(v[1].quelle).toBe('ki')
    expect(v[1].art).toBeUndefined()
  })

  it('Kontext für die KI enthält Reihe, Fehler, Lehrwerk und vorhandene Videos – keine Namen', () => {
    const t = kontextText(basis)
    expect(t).toContain('Holidays in Britain')
    expect(t).toContain('since und for verwechselt (9 von 24)')
    expect(t).toContain('Green Line 3, Unit 2')
    expect(t).toContain('nicht noch einmal vorschlagen')
  })

  it('Ähnlichkeit über Wortstämme', () => {
    expect(aehnlich('Present perfect: Bildung', 'present perfect – Bildung der Formen')).toBe(true)
    expect(aehnlich('since / for', 'will-future')).toBe(false)
    expect(aehnlich('past progressive', 'Simple past')).toBe(false)
  })
})
