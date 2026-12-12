import { describe, expect, it } from 'vitest'
import {
  antwortPruefen,
  fragePhase,
  fuerLernendeFrei,
  liegtImLehrwerk,
  oeffentlicheFassung,
  passtZurForm,
  youtubeKennung,
  zeitSekunden,
  zeitText,
  zuordnungenBereinigt,
  type Lernvideo
} from '../src/shared/lernvideo'
import { hatZeitangaben, katalogAnfrage, katalogAus, katalogQuelle } from '../src/shared/lernvideoFragen'

const basis = (p: Partial<Lernvideo> = {}): Lernvideo => ({
  id: 'lvtest01',
  titel: 'Simple past',
  art: 'link',
  thema: 'Simple past',
  lernziel: '',
  ziel: { fachId: 'englisch', fach: 'Englisch', jahrgang: 6 },
  stufe: 'standard',
  sprache: 'de',
  sprachNiveau: 'einfach',
  zielSekunden: 180,
  fragen: [],
  fragenAn: true,
  herkunft: 'eigen',
  erstellt: '2026-12-12T00:00:00Z',
  geaendert: '2026-12-12T00:00:00Z',
  ...p
})

describe('YouTube und Zeiten', () => {
  it('erkennt YouTube-Adressen', () => {
    expect(youtubeKennung('https://www.youtube.com/watch?v=aVrK66h-wGI&t=10')).toBe('aVrK66h-wGI')
    expect(youtubeKennung('https://youtu.be/aVrK66h-wGI')).toBe('aVrK66h-wGI')
    expect(youtubeKennung('https://www.youtube.com/shorts/aVrK66h-wGI')).toBe('aVrK66h-wGI')
    expect(youtubeKennung('https://example.org/video')).toBeNull()
  })
  it('liest und schreibt Zeiten', () => {
    expect(zeitSekunden('1:10')).toBe(70)
    expect(zeitSekunden('1:02:03')).toBe(3723)
    expect(zeitSekunden('abc')).toBeUndefined()
    expect(zeitText(70)).toBe('1:10')
    expect(zeitText(3723)).toBe('1:02:03')
  })
  it('öffentliche Fassung: YouTube mit Start/Ende und Quelle, offene Aufgabe ohne Lösung', () => {
    const v = basis({
      link: { url: 'https://youtu.be/aVrK66h-wGI', start: '0:30', ende: '2:00', quelle: 'Kanal „X“' },
      fragen: [{ id: 'a', nachSzene: 0, frage: 'Erkläre', optionen: [], richtig: -1, art: 'offen', erklaerung: 'geheim', phase: 'nach' }]
    })
    const o = oeffentlicheFassung(v, 'en')
    expect(o.link).toEqual({ url: 'https://youtu.be/aVrK66h-wGI', youtube: 'aVrK66h-wGI', start: 30, ende: 120, quelle: 'Kanal „X“' })
    expect(JSON.stringify(o)).not.toContain('geheim')
    expect(antwortPruefen(v, 'a', -1)).toEqual({ richtig: true, loesung: -1, erklaerung: 'geheim' })
  })
})

describe('Phase und Freigabe', () => {
  it('ältere Fragen bei Datei/Link kommen nach dem Video, mit Zeitmarke währenddessen', () => {
    expect(fragePhase({ art: 'link' }, {})).toBe('nach')
    expect(fragePhase({ art: 'datei' }, { zeit: 30 })).toBe('waehrend')
    expect(fragePhase({ art: 'erklaerfilm' }, {})).toBe('waehrend')
    expect(fragePhase({ art: 'erklaerfilm' }, { phase: 'nach' })).toBe('nach')
  })
  it('ältere Videos ohne Angabe gelten als frei', () => {
    expect(fuerLernendeFrei({})).toBe(true)
    expect(fuerLernendeFrei({ freigabe: 'vorschau' })).toBe(false)
  })
})

describe('Zuordnung', () => {
  const v = basis({
    zuordnungen: zuordnungenBereinigt([
      { art: 'form', text: 'Simple past: Fragen', kennungen: ['en.verb.past_simple/fragen'], buch: 'Green Line 2', unit: 'Unit 1' },
      { art: 'form', text: 'Simple past: Fragen', kennungen: ['en.verb.past_simple/fragen'] },
      { art: 'thema', name: 'Daily life', fachId: 'englisch' },
      { art: 'lehrwerk', buch: '' },
      { art: 'quatsch' }
    ])
  })
  it('bereinigt ungültige Einträge und Dopplungen', () => {
    expect(v.zuordnungen).toHaveLength(2)
  })
  it('passt über Katalogkennungen auch zum ganzen Thema', () => {
    expect(passtZurForm(v, ['en.verb.past_simple'])).toBe(true)
    expect(passtZurForm(v, ['en.verb.present_perfect'])).toBe(false)
  })
  it('Lehrwerk und Unit über die Form', () => {
    expect(liegtImLehrwerk(v, 'Green Line 2', 'Unit 1')).toBe(true)
    expect(liegtImLehrwerk(v, 'Green Line 2', 'Unit 2')).toBe(false)
  })
})

describe('KI-Fragenkatalog', () => {
  const transkript = '0:05 Heute geht es um das simple past.\n0:40 Regelmäßige Verben bekommen -ed.\n1:30 Unregelmäßige Verben lernst du auswendig.'
  const v = basis({ transkript, link: { url: 'https://youtu.be/aVrK66h-wGI' } })
  it('Quelle: Transkript mit Zeitangaben bzw. Drehbuch', () => {
    expect(hatZeitangaben(transkript)).toBe(true)
    expect(hatZeitangaben('ohne Zeiten')).toBe(false)
    expect(katalogQuelle(v).mitZeit).toBe(true)
    const film = basis({
      art: 'erklaerfilm',
      drehbuch: [{ id: 's', art: 'regel', ueberschrift: 'Regel', punkte: [], hervorheben: [], sprechtext: 'Text' }],
      ton: { fileName: 'x.mp3', sekunden: 10, zeitmarken: [0], skript: '', stimme: '' }
    })
    expect(katalogQuelle(film)).toMatchObject({ folien: true, text: 'Folie 1 [0:00]: Regel\nText' })
  })
  it('ohne Zeitangaben nur after-viewing in der Anfrage', () => {
    const a = katalogAnfrage(basis({ transkript: 'nur Text' }), { phase: 'beides', typ: 'gemischt', waehrend: 3, nach: 2, sprache: 'de' }, 'en')
    expect(a.user).toContain('while-viewing: keine')
  })
  it('Anzahl 0 je Phase: keine Aufgaben danach bzw. keine Fragen während', () => {
    const ohneDanach = katalogAnfrage(v, { phase: 'beides', typ: 'gemischt', waehrend: 3, nach: 0, sprache: 'de' }, 'en')
    expect(ohneDanach.user).toContain('while-viewing: 3 Fragen')
    expect(ohneDanach.user).toContain('after-viewing: keine')
    const ohneWaehrend = katalogAnfrage(v, { phase: 'beides', typ: 'gemischt', waehrend: 0, nach: 2, sprache: 'de' }, 'en')
    expect(ohneWaehrend.user).toContain('while-viewing: keine')
    expect(ohneWaehrend.user).toContain('after-viewing: 2 Aufgaben')
  })
  it('prüft die Antwort der KI', () => {
    const aus = katalogAus(
      {
        fragen: [
          {
            phase: 'waehrend',
            art: 'mc',
            frage: 'Was bekommen regelmäßige Verben?',
            optionen: ['-ed', '-ing', '-s'],
            richtig: 0,
            erklaerung: 'Regel',
            folie: 0,
            zeit: '0:45',
            teil: 0
          },
          { phase: 'waehrend', art: 'mc', frage: 'Ohne Zeit', optionen: ['a', 'b'], richtig: 0, erklaerung: '', folie: 0, zeit: '', teil: 0 },
          { phase: 'waehrend', art: 'mc', frage: 'Falsche Lösung', optionen: ['a', 'b'], richtig: 5, erklaerung: '', folie: 0, zeit: '0:10', teil: 0 },
          {
            phase: 'nach',
            art: 'offen',
            frage: 'Schreibe drei Sätze über gestern.',
            optionen: [],
            richtig: -1,
            erklaerung: 'drei Sätze im simple past',
            folie: 0,
            zeit: '',
            teil: 0
          }
        ]
      },
      v,
      { typ: 'gemischt' }
    )
    expect(aus.map((f) => f.frage)).toEqual(['Was bekommen regelmäßige Verben?', 'Schreibe drei Sätze über gestern.'])
    expect(aus[0].zeit).toBe(45)
    expect(aus[1]).toMatchObject({ phase: 'nach', art: 'offen', richtig: -1 })
  })
  it('nur Auswahlfragen verwirft offene', () => {
    const aus = katalogAus(
      { fragen: [{ phase: 'nach', art: 'offen', frage: 'x', optionen: [], richtig: -1, erklaerung: '', folie: 0, zeit: '', teil: 0 }] },
      v,
      { typ: 'mc' }
    )
    expect(aus).toEqual([])
  })
})
