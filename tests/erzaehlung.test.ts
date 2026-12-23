import { describe, expect, it } from 'vitest'
import {
  erzaehlFakten,
  erzaehlSetup,
  erzaehlungBloecke,
  erzaehlungRegeln,
  erzaehlZeitangaben,
  istErzaehlungBlatt,
  type ErzaehlAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/erzaehlung'
import { hoerToeneAus } from '../src/renderer/src/modules/onlinetest/HoerAbspieler'
import { checkNarration } from '../src/renderer/src/modules/arbeitsblatt/didactics/narration'
import type { AudioBlock, TableBlock, TaskBlock, TextBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = { grade: 8, topic: 'Weberaufstand 1844' }
const satz = (n: number): string =>
  Array.from({ length: n }, (_, i) => `Der Webstuhl klapperte bis spät in die Nacht, und ich zählte die Ellen Leinwand${i % 2 ? ' noch einmal' : ''}.`).join(
    ' '
  )

const antwort = (): ErzaehlAntwort => ({
  titel: 'Das Lied der Weber',
  zeitOrt: 'Peterswaldau, Juni 1844',
  figuren: [
    { name: 'Anna', beschreibung: 'Weberin, 34 Jahre, drei Kinder', erfunden: 'ja', geschlecht: 'w' },
    { name: 'Karl', beschreibung: 'ihr Mann, Weber', erfunden: 'ja', geschlecht: 'm' },
    { name: 'Zwanziger', beschreibung: 'Fabrikant in Peterswaldau', erfunden: 'nein', geschlecht: 'm' }
  ],
  teile: [
    {
      erzaehler: 'Anna',
      abschnitte: [
        { sprecher: 'Erzähler', text: `Ich sitze seit dem Morgengrauen am Stuhl. ${satz(6)}`, absatz: 'ja' },
        { sprecher: 'Karl', text: 'Für das Stück zahlt Zwanziger wieder weniger', absatz: 'nein' },
        { sprecher: 'Erzähler', text: `sagte Karl am Abend. Die Fabrikanten Zwanziger drückten die Löhne. ${satz(5)}`, absatz: 'nein' },
        { sprecher: 'Anna', text: 'Wovon sollen wir das Brot bezahlen?', absatz: 'ja' },
        { sprecher: 'Erzähler', text: `fragte ich. Am 4. Juni zogen die Weber vor das Haus der Fabrikanten. ${satz(5)}`, absatz: 'nein' },
        { sprecher: 'Karl', text: 'Wir singen das Blutgericht', absatz: 'ja' },
        { sprecher: 'Erzähler', text: `rief Karl. Mein Nachbar Gottlieb hatte die Verse auswendig gelernt. ${satz(4)}`, absatz: 'nein' }
      ]
    }
  ],
  kennzeichnung: [
    { stelle: 'Die Fabrikanten Zwanziger drückten die Löhne', art: 'belegt', erklaerung: 'Berichte der Zeit über die Gebrüder Zwanziger' },
    { stelle: 'Am 4. Juni zogen die Weber vor das Haus', art: 'belegt', erklaerung: 'Beginn des Aufstands, 4. Juni 1844' },
    { stelle: 'Ich sitze seit dem Morgengrauen am Stuhl', art: 'erfunden', erklaerung: 'Anna ist erfunden, ihr Alltag aus Berichten erschlossen' },
    { stelle: 'Mein Nachbar Gottlieb hatte die Verse auswendig gelernt', art: 'erfunden', erklaerung: 'Gottlieb ist erfunden; das Lied ist belegt' }
  ],
  nachwort: 'Belegt sind Ort, Zeit und das Lied „Das Blutgericht". Anna und Karl sind erfunden. Umstritten ist, wie weit der Aufstand politisch war.',
  quellenbasis: 'Bericht von Wilhelm Wolff (1844, sinngemäß); Darstellungen zur Industrialisierung in Schlesien',
  glossar: [
    { term: 'Elle', explanation: 'altes Längenmaß, etwa 60 cm' },
    { term: 'Verlagssystem', explanation: 'Heimarbeit für einen Kaufmann' }
  ],
  fragen: [
    { frage: 'Warum ist Anna verzweifelt?', antwort: 'Der Lohn reicht nicht für Brot.' },
    { frage: 'Was geschah am 4. Juni?', antwort: 'Die Weber zogen vor das Haus der Fabrikanten.' },
    { frage: 'Welches Lied singen die Weber?', antwort: 'Das Blutgericht.' }
  ],
  blindeFlecken: ['Was die Fabrikanten denken', 'wie die Regierung in Berlin reagiert'],
  gegenperspektive: { figur: 'einer der Fabrikanten Zwanziger', unterschied: 'sähe Konkurrenz durch englische Maschinenware und Aufruhr' },
  schreibauftrag: { sicht: 'eines preußischen Soldaten', hinweis: 'Befehl, Unsicherheit, Mitleid oder Abwehr' },
  teacherNote: 'Zum Vorlesen etwa 5 Minuten.'
})

describe('Geschichtserzählung (23.12.2026)', () => {
  it('nur in Geschichte und Politik; Dekonstruktion ist Pflicht', () => {
    expect(istErzaehlungBlatt({ subjectId: 'geschichte', erzaehlung: {} })).toBe(true)
    expect(istErzaehlungBlatt({ subjectId: 'mathematik', erzaehlung: {} })).toBe(false)
    expect(erzaehlSetup({ aufgaben: ['inhalt', 'schreiben'] }).aufgaben).toEqual(['inhalt', 'perspektive', 'schreiben'])
    expect(erzaehlSetup({}).aufgaben).toEqual(['inhalt', 'fakt', 'perspektive', 'schreiben'])
  })

  it('Regeln: Kern und Rahmen, keine Rede realer Personen, Geräusche nur auf Wunsch', () => {
    const r = erzaehlungRegeln(meta, {})
    expect(r).toMatch(/ERFUNDENE, für die Zeit typische Figur/)
    expect(r).toMatch(/Reale Personen sprechen NIE wörtlich/)
    expect(r).toMatch(/KEINE Abschnitte mit sprecher „Geräusch"/)
    expect(erzaehlungRegeln(meta, { geraeusche: true })).toMatch(/GERÄUSCHE/)
    expect(erzaehlungRegeln(meta, { perspektive: 'mehrere' })).toMatch(/ZWEI Teile/)
  })

  it('baut Text mit Rede in „…", Hörfassung mit Stimmen, vier Aufgaben, Nachwort und Prüfbericht', () => {
    const g = erzaehlungBloecke(meta, { laenge: 'kurz' }, antwort())
    expect(g.probleme).toEqual([])
    const [audio, text] = g.bloecke as [AudioBlock, TextBlock]
    expect(text.type).toBe('text')
    expect(text.narration).toEqual({ perspective: 'ich', fictional: true, redeErfunden: true })
    expect(text.body).toMatch(/„Für das Stück zahlt Zwanziger wieder weniger“ sagte Karl/)
    expect(text.body.split('\n\n').length).toBe(3)
    // Glossar nur mit Begriffen aus dem Text
    expect(text.glossary.map((g) => g.term)).toEqual(['Elle'])
    expect(audio.type).toBe('audio')
    expect(audio.vertontText).toBe(text.id)
    expect(audio.speakers.map((sp) => [sp.name, sp.geschlecht])).toEqual([
      ['Anna', 'w'],
      ['Karl', 'm']
    ])
    expect(audio.transcript.split('\n')[0]).toMatch(/^Anna: Ich sitze/)
    expect(audio.transcript).toMatch(/\nKarl: Für das Stück/)
    // Annas eigene Rede bleibt in ihrer Erzählstimme
    expect(audio.transcript).toMatch(/Anna: .*„Wovon sollen wir das Brot bezahlen\?“ fragte ich/)
    const aufgaben = g.bloecke.filter((b) => b.type === 'task') as TaskBlock[]
    expect(aufgaben).toHaveLength(4)
    expect(aufgaben[1].answer.kind).toBe('tableFill')
    expect(aufgaben[1].answer.solutionRows.map((r) => r[1])).toEqual(['erfunden', 'belegt', 'belegt', 'erfunden'])
    expect(aufgaben[2].parts.map((p) => p.instruction).join(' ')).toMatch(/Fabrikanten Zwanziger dieselben Ereignisse/)
    expect(aufgaben[3].instruction).toMatch(/preußischen Soldaten/)
    expect(g.bloecke.some((b) => b.type === 'text' && b.title === 'Was wir wissen – und was nicht')).toBe(true)
    // Die narration-Prüfung beanstandet die Rede erfundener Figuren nicht und findet die Dekonstruktion
    expect(checkNarration({ id: 's', label: '', blocks: g.bloecke } as never, { subjectId: 'geschichte' } as WorksheetMeta)).toEqual([])
  })

  it('Befunde: reale Person spricht, Kennzeichnung nicht wörtlich, Jahr nach der Handlung, zu kurz', () => {
    const d = antwort()
    d.teile![0].abschnitte!.push({ sprecher: 'Zwanziger', text: 'Die Weber sollen Gras fressen', absatz: 'nein' })
    d.kennzeichnung![0].stelle = 'Die Löhne sanken überall'
    d.teile![0].abschnitte![0].text += ' Erst 1848 sollte sich alles ändern.'
    const p = erzaehlungBloecke(meta, { laenge: 'kurz' }, d).probleme.join(' ')
    expect(p).toMatch(/Reale Personen sprechen wörtlich \(Zwanziger\)/)
    expect(p).toMatch(/nicht wörtlich im Text/)
    expect(p).toMatch(/nennt das Jahr 1848/)
    expect(erzaehlungBloecke(meta, { laenge: 'lang' }, antwort()).probleme.join(' ')).toMatch(/Wörter – gewünscht sind etwa 900/)
  })

  it('Ich-Erzählung einer realen Person ist nicht erlaubt', () => {
    const d = antwort()
    d.figuren![0].erfunden = 'nein'
    expect(erzaehlungBloecke(meta, { laenge: 'kurz' }, d).probleme.join(' ')).toMatch(/reale Person – eine Ich-Erzählung/)
  })

  it('ohne Hörfassung kein Hörtext; Geräusche nur mit Schalter; Faktenangaben', () => {
    expect(erzaehlungBloecke(meta, { laenge: 'kurz', vertonen: false }, antwort()).bloecke.some((b) => b.type === 'audio')).toBe(false)
    const d = antwort()
    d.teile![0].abschnitte!.splice(1, 0, { sprecher: 'Geräusch', text: 'Webstühle klappern', absatz: 'nein' })
    const ohne = erzaehlungBloecke(meta, { laenge: 'kurz' }, d).bloecke.find((b) => b.type === 'audio') as AudioBlock
    expect(ohne.transcript).not.toMatch(/Geräusch/)
    const mit = erzaehlungBloecke(meta, { laenge: 'kurz', geraeusche: true }, d)
    const a = mit.bloecke.find((b) => b.type === 'audio') as AudioBlock
    expect(a.transcript).toMatch(/\nGeräusch: Webstühle klappern\n/)
    expect(a.geraeusche).toBe(true)
    expect((mit.bloecke[1] as TextBlock).body).not.toMatch(/Webstühle klappern/)
    expect(erzaehlFakten(antwort())).toEqual([
      'Peterswaldau, Juni 1844: Die Fabrikanten Zwanziger drückten die Löhne (Berichte der Zeit über die Gebrüder Zwanziger)',
      'Peterswaldau, Juni 1844: Am 4. Juni zogen die Weber vor das Haus (Beginn des Aufstands, 4. Juni 1844)'
    ])
  })

  it('zwei Sichten: zwei Teile mit Überschrift, zwei Erzählstimmen', () => {
    const d = antwort()
    d.figuren!.push({ name: 'Wilhelm', beschreibung: 'Kontorist bei Zwanziger', erfunden: 'ja', geschlecht: 'm' })
    d.teile!.push({ erzaehler: 'Wilhelm', abschnitte: [{ sprecher: 'Erzähler', text: `Ich führte die Bücher im Kontor. ${satz(3)}`, absatz: 'ja' }] })
    const g = erzaehlungBloecke(meta, { laenge: 'kurz', perspektive: 'mehrere' }, d)
    const text = g.bloecke[1] as TextBlock
    expect(text.body).toMatch(/^\*\*1\. Sicht: Anna/)
    expect(text.body).toMatch(/\*\*2\. Sicht: Wilhelm \(Kontorist bei Zwanziger\)\*\*/)
    const a = g.bloecke[0] as AudioBlock
    expect(a.speakers.map((sp) => sp.name)).toEqual(['Anna', 'Karl', 'Wilhelm'])
    expect(erzaehlungBloecke(meta, { laenge: 'kurz', perspektive: 'mehrere' }, antwort()).probleme.join(' ')).toMatch(/genau zwei Teile/)
    expect((g.bloecke.find((b) => b.type === 'task' && b.instruction.includes('Perspektive')) as TaskBlock).parts[0].instruction).toMatch(/Vergleiche/)
  })

  it('Prüfbericht nur im Lösungsteil', async () => {
    const { erzaehlBericht } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/erzaehlung')
    const t = erzaehlBericht([{ name: 'Länge', ok: true, text: '350 Wörter' }]) as TableBlock & { nurLoesung?: boolean }
    expect(t.nurLoesung).toBe(true)
    expect(t.rows).toEqual([['Länge', 'in Ordnung', '350 Wörter']])
  })

  it('Praxislauf 23.12.2026: Rede ohne Zuordnung, Selbstkommentar, Begleitsatz im selben Absatz, Satzbau der Aufgaben', () => {
    const d = antwort()
    // Begleitsatz „sagte Karl" steht im nächsten Abschnitt mit absatz „ja" – bleibt trotzdem bei der Rede
    d.teile![0].abschnitte![2].absatz = 'ja'
    d.gegenperspektive!.figur = 'Ein erfundener Schreiber des Kaufmanns'
    d.schreibauftrag!.sicht = 'Aus der Sicht eines jungen Soldaten.'
    const g = erzaehlungBloecke(meta, { laenge: 'kurz' }, d)
    expect(g.probleme).toEqual([])
    expect((g.bloecke[1] as TextBlock).body).toMatch(/weniger“ sagte Karl am Abend/)
    const aufgaben = g.bloecke.filter((b) => b.type === 'task') as TaskBlock[]
    expect(aufgaben[2].parts[2].instruction).toMatch(/wie ein erfundener Schreiber des Kaufmanns dieselben/)
    expect(aufgaben[3].instruction).toMatch(/aus einer anderen Sicht: eines jungen Soldaten \(etwa 150/)
    // Rede ohne Namen daneben, Figur kommentiert ihre Erfindung
    const f = antwort()
    f.teile![0].abschnitte![2].text =
      'Am Abend war es still. Die Fabrikanten Zwanziger drückten die Löhne. ' +
      f.teile![0].abschnitte![2].text!.replace(/^sagte Karl am Abend\. Die Fabrikanten Zwanziger drückten die Löhne\. /, '')
    f.teile![0].abschnitte![0].text = 'Mich hat es nicht wirklich gegeben. ' + f.teile![0].abschnitte![0].text
    const p = erzaehlungBloecke(meta, { laenge: 'kurz' }, f).probleme.join(' ')
    expect(p).toMatch(/ohne Zuordnung im Text: „Für das Stück zahlt Zwanziger wieder weniger" \(Karl\)/)
    expect(p).toMatch(/kommentiert sich selbst \(„Mich hat es nicht wirklich gegeben\."\)/)
  })

  it('Zweitprüfung bekommt Sätze mit Daten und Uhrzeiten in Textfolge', () => {
    const d = antwort()
    d.fragen![1].antwort = 'Am 4. Juni 1844 zogen sie vor das Haus.'
    const g = erzaehlungBloecke(meta, { laenge: 'kurz' }, d)
    const z = erzaehlZeitangaben(g.text, d)
    expect(z.some((x) => /^Am 4\. Juni zogen die Weber/.test(x))).toBe(true)
    expect(z.length).toBeLessThanOrEqual(15)
    expect(z.at(-1)).toBe('(Musterantwort) Am 4. Juni 1844 zogen sie vor das Haus.')
    expect(z.every((x) => /\d|juni/i.test(x))).toBe(true)
    expect(erzaehlZeitangaben('Meine Schicht endet am 9. November um sieben Uhr. Gegen 23.30 Uhr öffnet sich der Schlagbaum. Ich sah 1989 alles.', {})).toEqual(
      ['Gegen 23.30 Uhr öffnet sich der Schlagbaum.', 'Ich sah 1989 alles.']
    )
  })

  it('zwei Sichten: kurze Überschrift, eigene Musterlösung zum Vergleich', () => {
    const d = antwort()
    d.figuren!.push({ name: 'Wilhelm', beschreibung: 'Erfundener Kontorist bei Zwanziger; fürchtet um seine Stelle.', erfunden: 'ja', geschlecht: 'm' })
    d.teile!.push({ erzaehler: 'Wilhelm', abschnitte: [{ sprecher: 'Erzähler', text: `Ich führte die Bücher im Kontor. ${satz(3)}`, absatz: 'ja' }] })
    d.vergleich = 'Beide sehen die Not; Anna erlebt sie, Wilhelm fürchtet den Aufruhr.'
    const g = erzaehlungBloecke(meta, { laenge: 'kurz', perspektive: 'mehrere' }, d)
    expect((g.bloecke[1] as TextBlock).body).toMatch(/\*\*2\. Sicht: Wilhelm \(Kontorist bei Zwanziger\)\*\*/)
    const p = g.bloecke.find((b) => b.type === 'task' && b.instruction.includes('Perspektive')) as TaskBlock
    expect(p.parts[0].solution).toBe(d.vergleich)
  })

  it('Erzähler von außen: Hauptfigur in der Lösung, Apposition mit Komma', () => {
    const d = antwort()
    d.teile![0].erzaehler = 'Erzähler'
    d.teile![0].abschnitte = d.teile![0].abschnitte!.map((a) => ({
      ...a,
      text: (a.text ?? '').replace(/\bich\b/g, 'Anna').replace(/^Ich sitze/, 'Anna sitzt')
    }))
    d.gegenperspektive!.figur = 'Wilhelm, der Kontorist'
    const g = erzaehlungBloecke(meta, { laenge: 'kurz', perspektive: 'aussen' }, d)
    const p = g.bloecke.find((b) => b.type === 'task' && b.instruction.includes('Perspektive')) as TaskBlock
    expect(p.parts[0].solution).toBe('Weberin, 34 Jahre, drei Kinder')
    expect(p.parts[1].instruction).toMatch(/die Hauptfigur nicht wissen/)
    expect(p.parts[2].instruction).toMatch(/wie Wilhelm, der Kontorist, dieselben/)
    expect((g.bloecke[0] as AudioBlock).speakers[0].name).toBe('Erzähler')
  })

  it('Online-Blatt: Anker der Hörfassung → Abspieler mit eigenem Serverpfad', () => {
    const html =
      '<div class="ws-audio"><span hidden="" class="ws-hoer-ton" data-hoer-ton="https://schule.example/h/AbCdEfGhIjKlMnOpQr12" data-hoer-titel="Zum Anhören: &quot;Weber&quot; &amp; Co"></span></div>' +
      '<span data-hoer-ton="https://schule.example/h/AbCdEfGhIjKlMnOpQr12" data-hoer-titel="doppelt"></span><span data-hoer-ton="https://fremd.example/x.mp3"></span>'
    expect(hoerToeneAus(html)).toEqual([{ pfad: '/h/AbCdEfGhIjKlMnOpQr12/ton.mp3', titel: 'Zum Anhören: "Weber" & Co' }])
    expect(hoerToeneAus('<p>kein Ton</p>')).toEqual([])
  })
})
