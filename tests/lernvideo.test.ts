import { describe, expect, it } from 'vitest'
import {
  antwortPruefen,
  drehbuchSekunden,
  fragenBereinigen,
  gueltigeTeilKennung,
  kapitelSetzen,
  korbAbgelaufen,
  laengeRichtwert,
  mitTeilen,
  oeffentlicheFassung,
  pruefeDrehbuch,
  sprachNiveauVorschlag,
  sprachVorschlag,
  sprechtempo,
  szeneZurZeit,
  teileVon,
  videoIdVonDatei,
  vorschlaegeFuer,
  zielLaenge,
  type Lernvideo,
  type Szene,
  type VideoTeil
} from '../src/shared/lernvideo'
import { drehbuchAnfrage, drehbuchAus, notebookLmText, vorgabenText } from '../src/renderer/src/modules/lernvideos/drehbuch'

const szene = (p: Partial<Szene> = {}): Szene => ({ id: Math.random().toString(36).slice(2), art: 'regel', ueberschrift: 'Regel', punkte: ['kurz'], hervorheben: [], sprechtext: 'eins zwei drei vier fünf', ...p })

const video = (p: Partial<Lernvideo> = {}): Lernvideo => ({
  id: 'lvtest1',
  titel: 'Simple past',
  art: 'erklaerfilm',
  thema: 'simple past – regelmäßige Verben',
  lernziel: 'Die Lernenden bilden das simple past regelmäßiger Verben.',
  ziel: { fachId: 'englisch', fach: 'Englisch', jahrgang: 6, niveau: 'A2', lehrwerk: 'Green Line 2, Unit 1', vorwissen: 'Sicher: simple present', bekannteWoerter: ['play', 'walk'] },
  stufe: 'standard',
  sprache: 'de',
  sprachNiveau: 'einfach',
  zielSekunden: 150,
  fragen: [],
  fragenAn: true,
  herkunft: 'ki',
  erstellt: '2026-12-10T10:00:00.000Z',
  geaendert: '2026-12-10T10:00:00.000Z',
  ...p
})

describe('Anpassung an die Lerngruppe (abgestimmt 10.12.2026)', () => {
  it('Länge nach Richtwerten je Jahrgang', () => {
    expect(laengeRichtwert(5)).toEqual([120, 180])
    expect(laengeRichtwert(8)).toEqual([180, 240])
    expect(laengeRichtwert(10)).toEqual([240, 300])
    expect(laengeRichtwert(12)).toEqual([300, 480])
    expect(zielLaenge(6)).toBe(150)
    expect(zielLaenge(12)).toBe(390)
  })
  it('Sprache: Unterstufe Deutsch, ab Klasse 9 oder B1 Zielsprache, andere Fächer Deutsch', () => {
    expect(sprachVorschlag({ jahrgang: 7, niveau: 'A2' }, true)).toBe('de')
    expect(sprachVorschlag({ jahrgang: 9 }, true)).toBe('ziel')
    expect(sprachVorschlag({ jahrgang: 8, niveau: 'B1' }, true)).toBe('ziel')
    expect(sprachVorschlag({ jahrgang: 12 }, false)).toBe('de')
  })
  it('Sprachniveau und Tempo', () => {
    expect(sprachNiveauVorschlag(5)).toBe('einfach')
    expect(sprachNiveauVorschlag(8)).toBe('standard')
    expect(sprachNiveauVorschlag(12)).toBe('fach')
    expect(sprechtempo(6, 'ziel', 'A2')).toBeLessThan(sprechtempo(10, 'ziel', 'B2'))
    expect(sprechtempo(5, 'de')).toBeLessThan(sprechtempo(12, 'de'))
  })
  it('Vorschläge in einem Schritt', () => {
    expect(vorschlaegeFuer(video().ziel, true)).toEqual({ sprache: 'de', sprachNiveau: 'einfach', zielSekunden: 150 })
  })
  it('Vorgaben für die KI enthalten Zielgruppe, Länge, Sprache, Wortschatz, Vorwissen', () => {
    const t = vorgabenText(video()).join('\n')
    expect(t).toContain('Jahrgang 6')
    expect(t).toContain('Green Line 2, Unit 1')
    expect(t).toMatch(/Sprache der Erklärung: Deutsch/)
    expect(t).toContain('play, walk')
    expect(t).toContain('Sicher: simple present')
    expect(vorgabenText(video({ sprache: 'ziel' })).join('\n')).toMatch(/Englisch \(einsprachig\)/)
    expect(vorgabenText(video({ stufe: 'basis' })).join('\n')).toContain('BASIS-Fassung')
    expect(vorgabenText(video({ stufe: 'plus' })).join('\n')).toContain('PLUS-Fassung')
    expect(drehbuchAnfrage(video()).user).toContain('simple past')
    expect(notebookLmText(video())).toContain('Jahrgang 6')
  })
})

describe('Drehbuch', () => {
  it('Prüfung: zu lang, volle Folie, Ablesen, fehlender Merksatz, leerer Sprechtext', () => {
    const lang = Array.from({ length: 10 }, () => szene({ sprechtext: 'wort '.repeat(80) }))
    expect(pruefeDrehbuch(lang, 120, 120).map((b) => b.art)).toContain('zu-lang')
    const voll = [szene({ punkte: ['wort '.repeat(45)] }), szene({ art: 'merksatz' })]
    expect(pruefeDrehbuch(voll, 10, 120).map((b) => b.art)).toContain('folie-voll')
    const abgelesen = [
      szene({ punkte: ['Regelmäßige Verben bekommen die Endung ed', 'Nach e wird nur ein d angehängt'], sprechtext: 'Also: Regelmäßige Verben bekommen die Endung ed. Und: Nach e wird nur ein d angehängt.' }),
      szene({ art: 'merksatz' })
    ]
    expect(pruefeDrehbuch(abgelesen, 10, 120).map((b) => b.art)).toContain('ablesen')
    expect(pruefeDrehbuch([szene()], 3, 120).map((b) => b.art)).toContain('kein-merksatz')
    expect(pruefeDrehbuch([szene({ sprechtext: '' }), szene({ art: 'merksatz' })], 3, 120).map((b) => b.art)).toContain('leer')
  })
  it('Dauer, Kapitel ab 5 Minuten, Folie zur Zeit', () => {
    const kurz = [szene(), szene()]
    expect(drehbuchSekunden(kurz, 120)).toBe(Math.round(2 * (5 / 120) * 60 + 1.6))
    expect(kapitelSetzen(kurz, 120).every((s) => !s.kapitel)).toBe(true)
    const lang = Array.from({ length: 8 }, (_, i) => szene({ art: i % 2 ? 'beispiel' : 'regel', sprechtext: 'wort '.repeat(100) }))
    const k = kapitelSetzen(lang, 120)
    expect(Math.max(...k.map((s) => s.kapitel ?? 0))).toBeGreaterThan(1)
    expect(szeneZurZeit([0, 4.2, 9], 5)).toBe(1)
    expect(szeneZurZeit([0, 4.2, 9], 0)).toBe(0)
  })
  it('KI-Antwort bereinigen: Folienarten, Fragen mit gültigem Index, höchstens 3', () => {
    const e = drehbuchAus(
      {
        titel: 'Was ist passiert?',
        szenen: [
          { art: 'titel', ueberschrift: 'Simple past', punkte: [], hervorheben: [], sprechtext: 'Heute geht es um gestern.' },
          { art: 'quatsch' as never, ueberschrift: 'Regel', punkte: ['Verb + ed'], hervorheben: ['ed'], sprechtext: 'An das Verb hängst du ed.' },
          { ueberschrift: '', sprechtext: '' }
        ],
        fragen: [
          { nachSzene: 1, frage: 'Welche Endung?', optionen: ['-ed', '-ing', '-s'], richtig: 0, erklaerung: 'Regelmäßig: -ed.' },
          { nachSzene: 9, frage: 'Ohne Lösung', optionen: ['a', 'b'], richtig: 5 },
          { nachSzene: 0, frage: 'Zu wenig', optionen: ['a'], richtig: 0 }
        ]
      },
      video()
    )
    expect(e.titel).toBe('Was ist passiert?')
    expect(e.drehbuch.map((s) => s.art)).toEqual(['titel', 'regel'])
    expect(e.fragen).toHaveLength(1)
    expect(e.fragen[0].nachSzene).toBe(1)
    expect(fragenBereinigen(Array.from({ length: 5 }, () => ({ frage: 'f', optionen: ['a', 'b'], richtig: 1 })), 2, () => 'x')).toHaveLength(3)
  })
})

describe('Abspielseite und Papierkorb', () => {
  const v = video({
    drehbuch: [szene({ id: 's1', sprechtext: 'Hallo' }), szene({ id: 's2', art: 'merksatz' })],
    ton: { fileName: 'lv-lvtest1.mp3', sekunden: 8, zeitmarken: [0, 4], skript: 'Hallo', stimme: 'x' },
    fragen: [{ id: 'f1', nachSzene: 0, frage: 'Welche Endung?', optionen: ['-ed', '-ing'], richtig: 0, erklaerung: 'Weil regelmäßig.' }]
  })
  it('öffentliche Fassung ohne Lösungen und ohne Zielgruppe', () => {
    const o = oeffentlicheFassung(v, 'en')
    expect(JSON.stringify(o)).not.toContain('richtig')
    expect(JSON.stringify(o)).not.toContain('Weil regelmäßig')
    expect(JSON.stringify(o)).not.toContain('Green Line')
    expect(JSON.stringify(o)).not.toContain('simple present')
    expect(o.fragen[0]).toEqual({ id: 'f1', nachSzene: 0, frage: 'Welche Endung?', optionen: ['-ed', '-ing'] })
    expect(o.zeitmarken).toEqual([0, 4])
    expect(o.sprache).toBe('de')
    expect(oeffentlicheFassung({ ...v, sprache: 'ziel' }, 'en').sprache).toBe('en')
    expect(oeffentlicheFassung({ ...v, fragenAn: false }, 'en').fragen).toEqual([])
  })
  it('Antwort prüft der Server', () => {
    expect(antwortPruefen(v, 'f1', 0)).toEqual({ richtig: true, loesung: 0, erklaerung: 'Weil regelmäßig.' })
    expect(antwortPruefen(v, 'f1', 1)?.richtig).toBe(false)
    expect(antwortPruefen(v, 'nix', 0)).toBeNull()
  })
  it('30 Tage Papierkorb', () => {
    const t = Date.parse('2026-12-10T00:00:00Z')
    expect(korbAbgelaufen('2026-11-15T00:00:00Z', t)).toBe(false)
    expect(korbAbgelaufen('2026-11-05T00:00:00Z', t)).toBe(true)
  })
})

describe('mehrere Videodateien je Lernvideo (12.12.2026)', () => {
  const t = (id: string, fileName: string, sekunden?: number): VideoTeil => ({ id, titel: id, fileName, bytes: 10, mime: 'video/mp4', ...(sekunden ? { sekunden } : {}) })

  it('ältere Stände mit nur datei gelten als ein Teil', () => {
    expect(teileVon({ datei: { fileName: 'abcd.mp4', bytes: 5, mime: 'video/mp4' } })).toEqual([{ id: 'eins', titel: '', fileName: 'abcd.mp4', bytes: 5, mime: 'video/mp4' }])
    expect(teileVon({})).toEqual([])
  })

  it('datei = erster Teil mit Gesamtdauer, nur wenn alle Teile eine Dauer haben', () => {
    expect(mitTeilen([t('eins', 'abcd.mp4', 30), t('x1', 'abcd-tx1.mp4', 45)]).datei).toEqual({ fileName: 'abcd.mp4', bytes: 10, mime: 'video/mp4', sekunden: 75 })
    expect(mitTeilen([t('eins', 'abcd.mp4', 30), t('x1', 'abcd-tx1.mp4')]).datei?.sekunden).toBe(30)
    expect(mitTeilen([])).toEqual({ teile: undefined, datei: undefined })
  })

  it('Dateinamen weiterer Teile gehören zum Video', () => {
    expect(videoIdVonDatei('abcd1234-tq9z.webm')).toBe('abcd1234')
    expect(gueltigeTeilKennung('q9z')).toBe(true)
    expect(gueltigeTeilKennung('../x')).toBe(false)
  })

  it('öffentliche Fassung nennt Titel, keine Dateinamen', () => {
    const v = video({ art: 'datei', ...mitTeilen([t('eins', 'abcdefgh.mp4', 30), { ...t('x1', 'abcdefgh-tx1.mp4'), titel: ' ' }]) })
    const o = oeffentlicheFassung(v, 'de')
    expect(o.teile).toEqual([{ titel: 'eins', sekunden: 30 }, { titel: 'Teil 2' }])
    expect(JSON.stringify(o)).not.toContain('.mp4')
  })
})
