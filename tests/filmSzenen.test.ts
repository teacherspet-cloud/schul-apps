import { describe, expect, it } from 'vitest'
import {
  abgleichBefunde,
  filmAbgleich,
  filmSzenenRecherchieren,
  handlungsTeil,
  szenenAktuell,
  szenenBereit,
  szenenlisteBauen,
  szenenRegel,
  untertitelLesen
} from '../src/renderer/src/modules/arbeitsblatt/generation/filmSzenen'
import type { Sheet, VideoSetup, WorksheetMeta, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const video = (p: Partial<VideoSetup> = {}): VideoSetup => ({
  title: 'Das Wunder von Bern',
  url: '',
  kind: 'spielfilm' as VideoSetup['kind'],
  platform: '',
  minutes: 118,
  section: '',
  summary: '',
  during: 'auto',
  groups: 0,
  ...p
})

describe('Untertitel einlesen', () => {
  it('liest SRT mit Formatierung, bündelt und entfernt Wiederholungen', () => {
    const srt =
      '\uFEFF1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>Hallo</i> Matthias!\r\n\r\n2\r\n00:00:05,500 --> 00:00:07,000\r\n{\\an8}Komm her.\r\n\r\n3\r\n00:00:05,500 --> 00:00:07,000\r\nKomm her.\r\n\r\n4\r\n00:01:02,000 --> 00:01:04,000\r\nDas Spiel beginnt.\r\n'
    expect(untertitelLesen(srt)).toBe('[0:01] Hallo Matthias! Komm her.\n[1:02] Das Spiel beginnt.')
  })
  it('liest WebVTT mit Stunden und Kopf', () => {
    const vtt = 'WEBVTT\n\nNOTE x\n\n01:02:03.000 --> 01:02:05.000 align:start\nTor!\n'
    expect(untertitelLesen(vtt)).toBe('[1:02:03] Tor!')
  })
  it('liefert nichts ohne Zeitangaben', () => {
    expect(untertitelLesen('nur Text')).toBe('')
  })
})

describe('Handlungsteil einer Fundstelle', () => {
  it('springt zum Sequenzprotokoll vor der Inhaltsangabe', () => {
    const t = `Menü Handlung Kritik\n\nHandlung\nDer Film spielt 1954. Matthias wartet. Sein Vater kehrt heim. Es gibt Streit.\n\nSequenzprotokoll\n1. 0:00 Bahnhof. Matthias wartet. Der Zug kommt. Der Vater steigt aus.`
    expect(handlungsTeil(t).startsWith('Sequenzprotokoll')).toBe(true)
  })
  it('überspringt den Menüeintrag „Handlung“', () => {
    const t = `Menü Handlung Kritik Besetzung\n\nHandlung\nDer Film spielt 1954. Matthias wartet. Sein Vater kehrt heim. Es gibt Streit.`
    expect(handlungsTeil(t).startsWith('Handlung\nDer Film')).toBe(true)
  })
})

describe('Szenenliste bauen', () => {
  const quellen = [
    { nr: 'U', titel: 'Untertitel', art: 'untertitel' as const, text: '' },
    { nr: 'Q1', titel: 'Wikipedia', url: 'https://de.wikipedia.org/wiki/x', art: 'netz' as const, text: '' }
  ]
  it('verwirft Szenen ohne vorhandene Quelle, nummeriert und markiert Widersprüche', () => {
    const l = szenenlisteBauen(
      {
        szenen: [
          {
            zeit: '0:30',
            ort: 'Bahnhof',
            figuren: 'Matthias, Richard',
            geschehen: 'Der Vater kehrt aus der Gefangenschaft zurück.',
            quellen: ['u', 'Q1'],
            status: 'belegt'
          },
          { zeit: '', ort: 'Küche', figuren: 'Familie', geschehen: 'Erfundene Szene.', quellen: ['Q7'], status: 'belegt' },
          { zeit: '0:20', ort: 'Wohnung', figuren: 'Richard', geschehen: 'Streit am Tisch.', quellen: ['Q1'], status: 'widerspruch' }
        ],
        widersprueche: ['Q1 nennt den Streit vor der Ankunft.']
      },
      quellen,
      video(),
      false
    )
    expect(l.text).toBe(
      '1. [0:30] Bahnhof – Matthias, Richard: Der Vater kehrt aus der Gefangenschaft zurück. (U, Q1)\n2. [0:20] Wohnung – Richard: Streit am Tisch. (Q1) [Quellen widersprechen sich – prüfen]'
    )
    expect(l.hinweise.join(' ')).toMatch(/1 Szene\(n\) ohne nachprüfbare Quelle/)
    expect(l.hinweise.join(' ')).toMatch(/Szene 2: Die Zeitmarke 0:20 liegt vor der vorigen/)
    expect(l.hinweise.join(' ')).toMatch(/Quellen widersprechen sich: Q1 nennt/)
    expect(l.quellen[0]).not.toHaveProperty('text')
  })
  it('ohne Quelle: W zählt, Liste ist ungeprüft', () => {
    const l = szenenlisteBauen({ szenen: [{ geschehen: 'Ankunft', quellen: ['W'] }] }, [], video(), true)
    expect(l.ungeprueft).toBe(true)
    expect(l.text).toBe('1. Ankunft (W)')
    expect(l.hinweise[0]).toMatch(/^UNGEPRÜFT/)
  })
})

describe('Stand der Szenenliste', () => {
  it('veraltet, wenn sich Titel oder Untertitel ändern; bereit nur bestätigt', () => {
    const v = video()
    const l = szenenlisteBauen({ szenen: [{ geschehen: 'x', quellen: ['W'] }] }, [], v, true)
    const mit = { ...v, szenenliste: l }
    expect(szenenAktuell(mit)).toBe(true)
    expect(szenenBereit(mit)).toBe(false)
    expect(szenenBereit({ ...mit, szenenBestaetigt: true })).toBe(true)
    expect(szenenAktuell({ ...mit, untertitel: { name: 'a.srt', text: '[0:01] x' } })).toBe(false)
    expect(szenenAktuell({ ...mit, title: 'Anderer Film' })).toBe(false)
    expect(szenenRegel({ ...mit, szenenBestaetigt: true })).toMatch(/EINZIGE Grundlage[\s\S]*1\. x \(W\)[\s\S]*nicht nach Einzelheiten/)
    expect(szenenRegel(mit)).toBe('')
  })
})

describe('Recherche', () => {
  it('nimmt Untertitel, Filmprotokoll, Lehrkraft und geladene Fundstellen als Quellen; erfundene Adressen fallen heraus', async () => {
    let auftrag = ''
    const v = video({
      untertitel: { name: 'film.srt', text: '[0:01] Hallo' },
      filmprotokoll: { name: 'film.mp4', text: '[0:00] Bahnhof' },
      summary: 'Ein Junge wartet auf den Vater.'
    })
    const l = await filmSzenenRecherchieren(v, { subjectLabel: 'Geschichte', topic: 'Nachkriegszeit', grade: '9' } as unknown as WorksheetMeta, {
      netzsuche: async () => [
        { titel: 'W', url: 'https://de.wikipedia.org/wiki/Das_Wunder_von_Bern', herkunft: 'netz', auszug: '' },
        { titel: 'Erfunden', url: 'https://example.org/gibtsnicht', herkunft: 'netz', auszug: '' }
      ],
      laden: async (url) =>
        url.includes('wikipedia')
          ? { url, titel: 'Das Wunder von Bern – Wikipedia', text: `Handlung\n${'Matthias wartet am Bahnhof. '.repeat(60)}`, wortzahl: 240 }
          : { url, titel: '', text: '', wortzahl: 0, fehler: '404' },
      ai: (async (req: { user: string }) => {
        auftrag = req.user
        return { szenen: [{ geschehen: 'Ankunft am Bahnhof', quellen: ['F', 'U', 'Q1', 'Q2'] }] }
      }) as never
    })
    expect(auftrag).toMatch(/\[U\] Untertitel \(film\.srt\)/)
    expect(auftrag).toMatch(/\[F\] Sequenzprotokoll aus der Filmdatei/)
    expect(auftrag).toMatch(/\[L\] Inhaltsangabe der Lehrkraft/)
    expect(auftrag).toMatch(/\[Q1\] Das Wunder von Bern – Wikipedia/)
    expect(auftrag).not.toMatch(/Q2/)
    expect(l.text).toBe('1. Ankunft am Bahnhof (F, U, Q1)')
    expect(l.ungeprueft).toBeUndefined()
  })
})

describe('Abgleich', () => {
  const bloecke = [
    { id: 'a', type: 'task' },
    { id: 'b', type: 'task' }
  ] as WsBlock[]
  it('meldet nur Unbelegtes, Widersprüche und Reihenfolgefehler am richtigen Baustein', () => {
    const b = abgleichBefunde(
      {
        aussagen: [
          { eintrag: 1, aussage: 'Matthias wartet am Bahnhof', urteil: 'belegt' },
          { eintrag: 2, aussage: 'Der Vater schlägt Matthias', urteil: 'widerspricht', korrektur: 'Der Vater schlachtet die Kaninchen', stelle: '9' },
          { eintrag: 2, aussage: 'Erst das Spiel, dann die Rückkehr', urteil: 'reihenfolge' },
          { eintrag: 5, aussage: 'außerhalb', urteil: 'nicht_belegt' }
        ]
      },
      bloecke
    )
    expect(b).toEqual([
      { blockId: 'b', text: '„Der Vater schlägt Matthias" widerspricht der Szenenliste – laut Szenenliste: Der Vater schlachtet die Kaninchen (Szene 9)' },
      { blockId: 'b', text: '„Erst das Spiel, dann die Rückkehr" falsche Reihenfolge' }
    ])
  })
  it('läuft nur mit bestätigter Szenenliste', async () => {
    let gerufen = false
    const ai = (async () => {
      gerufen = true
      return { aussagen: [] }
    }) as never
    const sheet = { blocks: bloecke } as Sheet
    const v = video()
    expect(await filmAbgleich(sheet, { video: v } as WorksheetMeta, ai)).toEqual([])
    expect(gerufen).toBe(false)
    const l = szenenlisteBauen({ szenen: [{ geschehen: 'x', quellen: ['W'] }] }, [], v, true)
    await filmAbgleich(sheet, { video: { ...v, szenenliste: l, szenenBestaetigt: true } } as WorksheetMeta, ai)
    expect(gerufen).toBe(true)
  })
})

describe('Echtlauf-Befunde 24.12.2026', () => {
  it('Sequenzprotokoll mit vielen Zeitmarken wird nicht nach 14 000 Zeichen abgeschnitten', () => {
    const zeilen = Array.from({ length: 120 }, (_, i) => `${Math.floor(i / 2)}:${i % 2 ? '30' : '00'} Szene ${i}. ${'Es geschieht etwas. '.repeat(10)}`)
    const t = `Sequenzprotokoll\n${zeilen.join('\n')}`
    expect(t.length).toBeGreaterThan(14000)
    expect(handlungsTeil(t)).toContain('Szene 119.')
  })
  it('der Prüfer nimmt Fachdefinitionen ausdrücklich aus', async () => {
    let system = ''
    let user = ''
    const v = video()
    const l = szenenlisteBauen({ szenen: [{ geschehen: 'x', quellen: ['W'] }] }, [], v, true)
    await filmAbgleich(
      { blocks: [{ id: 'a', type: 'infoBox', title: 'Autokratie', body: 'Autokratie bedeutet …' }] } as unknown as Sheet,
      { video: { ...v, szenenliste: l, szenenBestaetigt: true } } as WorksheetMeta,
      (async (req: { system: string; user: string }) => {
        system = req.system
        user = req.user
        return { aussagen: [] }
      }) as never
    )
    expect(system).toMatch(/allgemeines Fachwissen \(Definitionen/)
    expect(user).toMatch(/Definitionen und Fachbegriffe/)
  })
})

describe('Verfilmung als Werk im Rollenspiel', () => {
  it('nutzt nur Szenenliste, Untertitel und Notizen; ohne bestätigte Liste kein Steckbrief', async () => {
    const { figurenRecherchieren, rechercheFuer } = await import('../src/renderer/src/modules/arbeitsblatt/generation/lektuereRecherche')
    const v = video({ title: 'Tschick (2016)', untertitel: { name: 'a.srt', text: '[0:10] Maik: Ich bin langweilig.' } })
    const liste = szenenlisteBauen(
      { szenen: [{ geschehen: 'Maik sitzt allein auf der Party.', quellen: ['U'] }] },
      [{ nr: 'U', titel: 'U', art: 'untertitel', text: '' }],
      v,
      false
    )
    let netz = 0
    let auftrag = ''
    const dienste = {
      netzsuche: async () => {
        netz++
        return []
      },
      laden: async () => ({ url: '', titel: '', text: '', wortzahl: 0 }),
      ai: (async (req: { user: string }) => {
        auftrag = req.user
        return {
          figuren: [
            {
              name: 'Maik',
              angaben: [
                { text: 'sitzt allein', art: 'belegt', quelle: 'S', zeitpunkt: 'vor' },
                { text: 'hält sich für langweilig', art: 'belegt', quelle: 'U', zeitpunkt: 'vor' }
              ]
            }
          ]
        }
      }) as never
    }
    await expect(figurenRecherchieren({ werk: 'Tschick (2016)', film: { ...v, szenenliste: liste } }, 'Maik', 'deutsch', dienste)).rejects.toThrow(
      /Szenenliste/
    )
    const l = { werk: 'Tschick (2016)', film: { ...v, szenenliste: liste, szenenBestaetigt: true } }
    const sb = await figurenRecherchieren(l, 'Maik', 'deutsch', dienste)
    expect(netz).toBe(0)
    expect(auftrag).toMatch(/WERK: Film „Tschick \(2016\)"/)
    expect(auftrag).toMatch(/--- S: Szenenliste/)
    expect(auftrag).toMatch(/--- U: Untertitel/)
    expect(sb.figuren[0].text).toMatch(/sitzt allein \(S\)/)
    expect(sb.figuren[0].text).toMatch(/langweilig \(U\)/)
    // Eine geänderte Szenenliste macht den Steckbrief veraltet
    expect(rechercheFuer(l, 'Maik')).not.toBe(rechercheFuer({ ...l, film: { ...l.film, szenenliste: { ...liste, text: liste.text + '\n2. mehr' } } }, 'Maik'))
    expect(rechercheFuer({ werk: 'Tschick' }, 'Maik')).toBe('tschick|||maik')
  })
})
