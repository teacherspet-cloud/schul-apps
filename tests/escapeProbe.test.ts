import { describe, expect, it } from 'vitest'
import {
  escapeLehrkraftSicht,
  fachBefunde,
  fachPruefAnfrage,
  mitFachBefunden,
  anspruchRegeln,
  buchAbschnitte,
  escapeMaterialAuftrag,
  escapeProbeBefunde,
  escapeSchuelerSicht,
  fundstellenProbleme,
  probeAnfrage
} from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeProbe'
import { baueTextfehler, baueZeitstrahl, type FachRaetselAntwort } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeFach'
import { escapeRegeln, standardEscape } from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { probeZeilen } from '../src/renderer/src/modules/arbeitsblatt/generation/escapeBlatt'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { SourceMaterial, WorksheetMeta, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = (sheetType: string): WorksheetMeta =>
  ({
    subjectId: 'geschichte',
    subjectLabel: 'Geschichte',
    grade: 9,
    topic: 'Weimarer Republik',
    learningGoals: '',
    priorKnowledge: '',
    sheetType,
    schoolTypeName: 'Gymnasium'
  } as unknown as WorksheetMeta)

const buch = {
  id: 'q1',
  fileName: 'Buch S. 50-53',
  useAsBasis: true,
  text: '',
  schulbuch: {
    abschnitte: [
      { kennung: 'VT1', art: 'Verfassertext', titel: 'Revolution', seite: '50', text: 'Am 9. November 1918 rief Scheidemann die Republik aus.' },
      { kennung: 'Q1', art: 'Quelle', titel: 'Ausrufung', seite: '51', text: 'Das Alte und Morsche ist zusammengebrochen.' }
    ]
  }
} as unknown as SourceMaterial

describe('Material und Erarbeitung im Auftrag', () => {
  it('Buchseiten mit Kennung kommen in den Auftrag', () => {
    expect(buchAbschnitte([buch]).map((b) => b.kennung)).toEqual(['VT1', 'Q1'])
    const t = escapeMaterialAuftrag(meta('uebung'), [buch], true)
    expect(t).toMatch(/BUCHSEITEN/)
    expect(t).toMatch(/\[VT1\]/)
    expect(t).not.toMatch(/NEUES THEMA/)
  })
  it('Erarbeitung verlangt nur Blatt + Buch und Fundstellen', () => {
    const t = escapeMaterialAuftrag(meta('erarbeitung'), [buch], true)
    expect(t).toMatch(/NEUES THEMA/)
    expect(t).toMatch(/fundstellen/)
    expect(t).toMatch(/VT1, Q1/)
  })
  it('escapeRegeln für Geschichte enthält Material, Anspruch und Bezugspflicht', () => {
    const r = escapeRegeln(meta('erarbeitung'), { ...standardEscape('geschichte'), stufe: 5 }, standardEscape('geschichte').formen, [buch])
    expect(r).toMatch(/BUCHSEITEN/)
    expect(r).toMatch(/ANSPRUCH DER STUFE 5/)
    // Stufe 5 seit 22.12.2026: zwei Schritte je Ziffer (Schwierigkeit über Verkettung und Meta-Schloss)
    expect(r).toMatch(/mindestens 2 verknüpfte/)
    expect(r).toMatch(/BEZÜGE ZWISCHEN RÄTSELN/)
    expect(r).toMatch(/soziale Medien/)
  })
  it('Stufe 1–2 ohne Bezugspflicht', () => {
    const r = escapeRegeln(meta('uebung'), { ...standardEscape('geschichte'), stufe: 2 }, standardEscape('geschichte').formen)
    expect(r).not.toMatch(/BEZÜGE ZWISCHEN RÄTSELN/)
    expect(anspruchRegeln(2, true)).toMatch(/nicht ratbar/)
  })
})

describe('Fundstellen', () => {
  it('fehlende, erfundene und „Material" ohne Infotext werden gemeldet', () => {
    expect(fundstellenProbleme('R1', ['a', 'b'], ['VT1'], ['VT1'], '')[0]).toMatch(/Fundstelle/)
    expect(fundstellenProbleme('R1', ['a'], ['D7'], ['VT1', 'Q1'], '')[0]).toMatch(/gibt es nicht/)
    expect(fundstellenProbleme('R1', ['a'], ['Material'], ['VT1'], '')[0]).toMatch(/infotext/)
    expect(fundstellenProbleme('R1', ['a', 'b'], ['VT 1', 'Material'], ['VT1'], 'Info')).toEqual([])
  })
})

describe('Stufenhebel in den Bauern', () => {
  const ereignisse = (jahre: number[]): FachRaetselAntwort =>
    ({ ereignisse: jahre.map((j, i) => ({ text: `Ereignis ${String.fromCharCode(65 + i)}`, jahr: String(j) })) } as unknown as FachRaetselAntwort)
  it('Zeitstrahl ab Stufe 3 braucht nahe Jahre', () => {
    expect(baueZeitstrahl(ereignisse([1918, 1923, 1929, 1933]), 1, createRng(3), 3).code).toBe('')
    expect(baueZeitstrahl(ereignisse([1918, 1919, 1929, 1933]), 1, createRng(3), 3).code).not.toBe('')
    expect(baueZeitstrahl(ereignisse([1918, 1923, 1929, 1933]), 1, createRng(3), 2).code).not.toBe('')
  })
  it('Textfehler ab Stufe 4 ohne „drei Zeilen"', () => {
    const r = {
      textzeilen: [
        'Zeile eins stimmt.',
        'Zeile zwei ist falsch.',
        'Zeile drei ist falsch.',
        'Zeile vier stimmt.',
        'Zeile fünf stimmt.',
        'Zeile sechs ist falsch.'
      ],
      fehlerliste: [
        { zeile: '2', falsch: 'falsch', richtig: 'richtig' },
        { zeile: '3', falsch: 'falsch', richtig: 'richtig' },
        { zeile: '6', falsch: 'falsch', richtig: 'richtig' }
      ]
    } as unknown as FachRaetselAntwort
    const drei = JSON.stringify(baueTextfehler(r, 1, false, 'geschichte', 3).bloecke)
    const vier = JSON.stringify(baueTextfehler(r, 1, false, 'geschichte', 4).bloecke)
    expect(drei).toMatch(/In drei Zeilen/)
    expect(vier).not.toMatch(/drei Zeilen/)
    // Probelauf 21.12.2026: Die Berichtigungsfelder dürfen die Zeilennummern (= Code) nicht nennen
    expect(vier).not.toMatch(/\\n[236]: \[\[/)
    // Probe-Räume 22.12.2026: ab Stufe 4 verrät auch das Lückenfeld die Anzahl nicht – ein Feld für alle Zeilen
    expect(vier).toMatch(/Fehler in den Zeilen: \[\[2, 3, 6\]\]/)
    expect(vier).toMatch(/Berichtigung: \[\[richtig; richtig; richtig\]\]/)
    const g4 = baueTextfehler(r, 1, false, 'geschichte', 4)
    expect(g4.schritte.join(' ')).not.toMatch(/drei/)
    // vier Fehler sind ab Stufe 4 erlaubt, auf Stufe 3 nicht
    const r4 = { ...r, fehlerliste: [...(r.fehlerliste ?? []), { zeile: '5', falsch: 'stimmt', richtig: 'passt' }] } as FachRaetselAntwort
    expect(baueTextfehler(r4, 1, false, 'geschichte', 4).code).toBe('2356')
    // Muster in den Fehlerzeilen (Probe-Räume 22.12.2026: 246, 2468)
    const muster = {
      ...r,
      textzeilen: (r.textzeilen ?? []).map((_, i) => `Zeile ${i + 1} ist falsch.`),
      fehlerliste: (r.fehlerliste ?? []).map((f, i) => ({ ...f, zeile: String([2, 4, 6][i]) }))
    } as FachRaetselAntwort
    expect(baueTextfehler(muster, 1, false, 'geschichte', 3).probleme.join(' ')).toMatch(/bilden ein Muster/)
    expect(baueTextfehler(r4, 1, false, 'geschichte', 3).code).toBe('')
  })
})

describe('Schüler-Probelauf', () => {
  const bloecke = [
    { id: 'r', type: 'escape', rolle: 'raetsel', title: 'Die Chronik', text: 'Ordnet.', code: '4213', kettenNr: 1, form: 'zeitstrahl' },
    {
      id: 't',
      type: 'task',
      instruction: 'Ordnet die Karten.',
      solution: 'GEHEIM 4213',
      answer: { kind: 'ordering', items: ['A (1)', 'B (2)'], displayOrder: [1, 0] }
    },
    { id: 's', type: 'escape', rolle: 'schloss', title: '', text: '' },
    { id: 'r2', type: 'escape', rolle: 'raetsel', title: 'Die Quelle', text: 'Lest.', code: '73', kettenNr: 2, form: 'textfehler' },
    { id: 'h', type: 'task', nurLoesung: true, instruction: 'Lösung', solution: '73', answer: { kind: 'none' } }
  ] as unknown as WsBlock[]

  it('Schülersicht ohne Lösung, Code, Lehrkraftteil', () => {
    const sicht = escapeSchuelerSicht(bloecke)
    expect(sicht.map((r) => r.nr)).toEqual([1, 2])
    expect(sicht[0].sicht).toMatch(/B \(2\)[\s\S]*A \(1\)/)
    expect(sicht.map((r) => r.sicht).join(' ')).not.toMatch(/GEHEIM|4213|Lösung/)
    const a = probeAnfrage(meta('erarbeitung'), sicht, [buch], [2])
    expect(a.system).toMatch(/NEU/)
    // Probe-Räume 22.12.2026: absichtliche Fehler zählen nicht als Fachfehler
    expect(a.system).toMatch(/ABSICHTLICHE FEHLER SIND KEINE FACHFEHLER/)
    expect(a.user).toMatch(/EURE BUCHSEITEN/)
    expect(a.user).not.toMatch(/4213/)
  })

  it('Programm wertet gegen die Stufe aus', () => {
    const sicht = escapeSchuelerSicht(bloecke)
    const e = escapeProbeBefunde(
      {
        raetsel: [
          { nr: '1', code: '4213', schritteJeZiffer: '3', raten: '', mehrdeutig: [], vorwissen: [], offensichtlich: [], bezugNoetig: 'nein' },
          { nr: '2', code: '37', schritteJeZiffer: '1', raten: 'nur eine Zeile wirkt modern', vorwissen: ['Präsidialkabinette'], bezugNoetig: 'nein' }
        ]
      },
      sicht,
      5,
      true,
      [2]
    )
    expect(e.ok).toBe(false)
    expect(e.befunde.get(1) ?? []).toEqual([])
    const b2 = (e.befunde.get(2) ?? []).join(' ')
    expect(b2).toMatch(/„37" statt „73"/)
    expect(b2).toMatch(/mindestens 2/)
    expect(b2).toMatch(/Ratbar/)
    expect(b2).toMatch(/Vorwissen außerhalb/)
    expect(b2).toMatch(/Bezug/)
    // Ohne Erarbeitung ist Vorwissen nur ein Hinweis
    const f = escapeProbeBefunde({ raetsel: [{ nr: '1', code: '4213', schritteJeZiffer: '2', vorwissen: ['x'] }] }, sicht.slice(0, 1), 3, false, [])
    expect(f.ok).toBe(true)
    expect(f.text).toMatch(/Stufe erreicht.*Hinweis/)
  })

  it('Prüfbericht: Probelauf ersetzt die „Stufe"-Einschätzung', () => {
    const vorher = [
      { name: 'Stufe 5', ok: true, art: 'heuristisch' as const, text: 'bitte beim Durchsehen prüfen' },
      { name: 'Code', ok: true, art: 'hart' as const, text: '' }
    ]
    const sicht = escapeSchuelerSicht(bloecke).slice(0, 1)
    const e = escapeProbeBefunde({ raetsel: [{ nr: '1', code: '4213', schritteJeZiffer: '3' }] }, sicht, 5, false, [])
    const z = probeZeilen(vorher, e, 5, ['Rätsel 3 (verteilt)'])
    expect(z.map((p) => p.name)).toEqual(['Code', 'Schüler-Probelauf · Stufe 5', 'Rätsel ohne gültigen Code'])
    expect(probeZeilen(vorher, null, 5).at(-1)?.ok).toBe(false)
  })
})

describe('Bezüge in den Fächern', () => {
  it('gültiger Bezug: Wert kommt im früheren Rätsel heraus und steht im späteren nicht', async () => {
    const { escapeBloecke } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escape')
    const setup = { ...standardEscape('geschichte'), formen: ['zeitstrahl', 'zuordnung'] as never, stufe: 3 as const }
    const antwort = {
      titel: 'T',
      geschichte: { titel: 'G', text: 'Ihr seid im Archiv eingeschlossen und müsst die Akten ordnen, um herauszukommen.' },
      vorkenntnisse: '',
      raetsel: [
        {
          form: 'zeitstrahl',
          titel: 'Chronik',
          einleitung: 'Ordnet.',
          tipp1: 'a',
          tipp2: 'b',
          tipp3: 'c',
          ereignisse: [
            { text: 'Ausrufung der Republik', jahr: '1918' },
            { text: 'Wahl zur Nationalversammlung', jahr: '1919' },
            { text: 'Ruhrbesetzung', jahr: '1923' },
            { text: 'Weltwirtschaftskrise', jahr: '1929' }
          ]
        },
        {
          form: 'textfehler',
          titel: 'Der Bericht',
          einleitung: 'Ein Zeitungsbericht aus dem Wahljahr.',
          tipp1: 'a',
          tipp2: 'b',
          tipp3: 'c',
          bezugVon: '1',
          bezugWert: '1919',
          bezugHinweis: 'Der Bericht stammt aus dem Jahr der Wahl aus der Chronik.',
          textzeilen: [
            'Die Nationalversammlung tagt in Weimar.',
            'Frauen dürfen zum ersten Mal nicht wählen.',
            'Die Verfassung gibt dem Kaiser viel Macht.',
            'Friedrich Ebert wird Reichspräsident.',
            'Der Reichstag wird vom Volk gewählt.',
            'Der Vertrag von Versailles wird in Berlin unterzeichnet.'
          ],
          fehlerliste: [
            { zeile: '2', falsch: 'nicht wählen', richtig: 'wählen' },
            { zeile: '3', falsch: 'Kaiser', richtig: 'Reichspräsidenten' },
            { zeile: '6', falsch: 'Berlin', richtig: 'Versailles' }
          ]
        }
      ]
    }
    const setup2 = { ...setup, formen: ['zeitstrahl', 'textfehler'] as never }
    // Ohne Spuren (Stufe 3) erschließt niemand das Jahr 1919 – es steht nur in der Lösung (Probe-Raum Jg. 9, 22.12.2026)
    expect(escapeBloecke(meta('uebung'), setup2, antwort as never, 5).probleme.join(' ')).toMatch(/bekommen die Lernenden in Rätsel 1 nicht heraus/)
    // Stufe 4: Anker und Spuren – dann rechnet man 1919 aus; die Berichtigung braucht das Jahr
    const spuren = [
      { anker: 'ja', spur: '' },
      { anker: 'nein', spurVon: '1', spur: 'ein Jahr nach der Ausrufung der Republik' },
      { anker: 'nein', spurVon: '2', spur: 'vier Jahre nach der Wahl zur Nationalversammlung' },
      { anker: 'nein', spurVon: '3', spur: 'sechs Jahre nach der Ruhrbesetzung' }
    ]
    antwort.raetsel[0].ereignisse = antwort.raetsel[0].ereignisse!.map((e, i) => ({ ...e, ...spuren[i] }))
    ;(antwort.raetsel[1].fehlerliste![0] as { erklaerung?: string }).erklaerung = 'Seit 1919 dürfen Frauen wählen.'
    antwort.raetsel[1].fehlerliste!.push({ zeile: '5', falsch: 'Reichstag', richtig: 'Reichstag (stimmt)' })
    antwort.raetsel[1].fehlerliste!.pop()
    const setup4 = { ...setup2, stufe: 4 as const }
    const g = escapeBloecke(meta('uebung'), setup4, antwort as never, 5)
    expect(g.probleme).toEqual([])
    const r2 = g.bloecke.find((b) => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === 2) as { bezuege?: unknown[]; text: string }
    expect(r2.bezuege).toEqual([{ von: 1, wert: '1919' }])
    expect(r2.text).toMatch(/Jahr der Wahl/)
    // Wert steht im späteren Rätsel → ungültig
    const doppelt = structuredClone(antwort)
    doppelt.raetsel[1].einleitung = 'Ein Bericht von 1919.'
    expect(escapeBloecke(meta('uebung'), setup4, doppelt as never, 5).probleme.join(' ')).toMatch(/steht schon in Rätsel 2/)
    // Bezug ohne Nutzen: keine Berichtigung braucht das Jahr
    const unnoetig = structuredClone(antwort)
    unnoetig.raetsel[1].fehlerliste!.forEach((f) => ((f as { erklaerung?: string }).erklaerung = ''))
    expect(escapeBloecke(meta('uebung'), setup4, unnoetig as never, 5).probleme.join(' ')).toMatch(/braucht keine Berichtigung/)
  })
})

describe('Zeitstrahl ab Stufe 4: Spur zum Jahr', () => {
  type E = { spur?: string; spurVon?: string; anker?: string }
  const mit = (e: E[]): FachRaetselAntwort =>
    ({
      ereignisse: [
        { text: 'Ausrufung der Republik', jahr: '1918', ...e[0] },
        { text: 'Wahl zur Nationalversammlung', jahr: '1919', ...e[1] },
        { text: 'Kapp-Putsch', jahr: '1920', ...e[2] },
        { text: 'Hyperinflation', jahr: '1923', ...e[3] }
      ]
    } as unknown as FachRaetselAntwort)
  const gut: E[] = [
    { anker: 'ja' },
    { spurVon: '1', spur: 'ein Jahr nach der Ausrufung der Republik' },
    { spurVon: '2', spur: 'im Jahr nach der Wahl' },
    { spurVon: '3', spur: 'drei Jahre nach dem Kapp-Putsch' }
  ]
  const fehler = (aenderung: Record<number, E>): string =>
    baueZeitstrahl(mit(gut.map((x, i) => ({ ...x, ...(aenderung[i] ?? {}) }))), 1, createRng(2), 4).probleme.join(' ')
  it('Anker mit offenem Jahr, Spuren mit geprüftem Abstand, verschiedene Ziffern', () => {
    const ok = baueZeitstrahl(mit(gut), 1, createRng(2), 4)
    expect(ok.probleme).toEqual([])
    const json = JSON.stringify(ok.bloecke)
    expect(json).toMatch(/Jahr:\* 1918/)
    expect(json).toMatch(/Spur:\* ein Jahr nach/)
    expect(json).toMatch(/folgt dazu seiner Spur/)
    expect(new Set(ok.code).size).toBe(4)
    // Die Jahre bekommt man heraus – sie zählen als Ergebnisse für Bezüge
    expect(ok.ergebnisse).toEqual(expect.arrayContaining(['1919', '1923']))
  })
  it('Befunde: kein Anker, falscher Abstand, falsche Richtung, getrennte Kette, Jahreszahl in der Spur', () => {
    expect(fehler({ 0: { anker: 'nein' } })).toMatch(/Anker/)
    expect(fehler({ 3: { spur: 'zwei Jahre nach dem Kapp-Putsch' } })).toMatch(/passt nicht – .* liegen 3 Jahre/)
    expect(fehler({ 1: { spur: 'ein Jahr vor der Ausrufung der Republik' } })).toMatch(/falsche Richtung/)
    expect(fehler({ 3: { spurVon: '4' } })).toMatch(/zeigt auf kein anderes Ereignis/)
    expect(fehler({ 2: { spurVon: '4', spur: 'drei Jahre vor der Hyperinflation' } })).toMatch(/hängen über ihre Spuren/)
    expect(fehler({ 1: { spur: '1919, ein Jahr nach dem Krieg' } })).toMatch(/nennt eine Jahreszahl/)
    // Zahlwort über zehn (Probe-Raum Jg. 9: „fünfzehn Jahre vor dem Sozialistengesetz")
    expect(fehler({ 3: { spur: 'drei Jahre nach dem Kapp-Putsch' } })).toBe('')
  })
  it('Stufe 3 bleibt ohne Spur', () => {
    expect(JSON.stringify(baueZeitstrahl(mit([{}, {}, {}, {}]), 1, createRng(2), 3).bloecke)).not.toMatch(/Spur/)
  })
})

describe('Bezugswert als ganzes Wort (Probelauf Chemie 21.12.2026)', () => {
  it('„6" steckt nicht in „0,060", wohl aber in „um den Faktor 6"', async () => {
    const { alsWort } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escape')
    expect(alsWort('Eine 0,060 mol/L Lösung wird verdünnt', '6')).toBe(false)
    expect(alsWort('Verdünnt um den Faktor 6.', '6')).toBe(true)
    expect(alsWort('Das Jahr 1919 war wichtig', '1919')).toBe(true)
    expect(alsWort('Frauenwahlrecht', 'Frauen')).toBe(false)
    expect(alsWort('Die Frauen durften wählen', 'Frauen')).toBe(true)
  })
})

describe('Fachprüfung (21.12.2026)', () => {
  const bloecke = [
    { id: 'r', type: 'escape', rolle: 'raetsel', title: 'Puffer', text: 'Ordnet.', code: '4213', kettenNr: 1, form: 'zuordnung', herleitung: 'Kette 4-2-1-3' },
    { id: 't', type: 'task', instruction: 'Legt die Kette.', solution: 'pH 4,58 gehört zum Puffer', answer: { kind: 'none' } }
  ] as unknown as WsBlock[]
  it('Lehrkraftsicht enthält Lösung und Herleitung, Anfrage prüft auch Lösungen', () => {
    const l = escapeLehrkraftSicht(bloecke)
    expect(l[0].text).toMatch(/LÖSUNG: Code 4213 – Kette 4-2-1-3/)
    expect(l[0].text).toMatch(/pH 4,58 gehört/)
    const a = fachPruefAnfrage({ subjectLabel: 'Chemie', grade: 12, topic: 'Puffer' } as never, l)
    expect(a.system).toMatch(/erst Neutralisation, dann pH/)
    expect(a.system).toMatch(/als FALSCH gekennzeichnete/)
  })
  it('Fachfehler machen den Probelauf rot – aus Testgruppe und Fachprüfung', () => {
    const sicht = escapeSchuelerSicht(bloecke)
    const e = escapeProbeBefunde(
      { raetsel: [{ nr: '1', code: '4213', schritteJeZiffer: '3', fachfehler: ['„pH 4,58": nach Neutralisation 10:10, also 4,76'] }] },
      sicht,
      1,
      false,
      []
    )
    expect(e.ok).toBe(false)
    expect(e.befunde.get(1)?.[0]).toMatch(/^Fachfehler: /)
    const ohne = escapeProbeBefunde({ raetsel: [{ nr: '1', code: '4213', schritteJeZiffer: '3' }] }, sicht, 1, false, [])
    expect(ohne.ok).toBe(true)
    const f = fachBefunde(
      { befunde: [{ nr: '1', stelle: 'pH ≈ 4,58', fehler: 'Neutralisation vergessen.', korrektur: 'pH = 4,76 + lg(10:10) = 4,76' }] },
      sicht
    )
    const m = mitFachBefunden(ohne, f)
    expect(m.ok).toBe(false)
    expect(m.befunde.get(1)?.[0]).toMatch(/Fachfehler \(Fachprüfung\).*4,76/)
    expect(mitFachBefunden(ohne, new Map()).ok).toBe(true)
  })
})

describe('Wortlaut-Prüfung „Wer schrieb was?" (22.12.2026)', () => {
  it('Befund nur, wenn ein Wort den richtigen Verfasser trifft; ab Stufe 3', async () => {
    const { verfasserWortlautAnfrage, verfasserWortlautBefunde } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeProbe')
    const sicht = [
      { nr: 1, titel: 'Zeitstrahl', form: 'zeitstrahl', code: '123', sicht: '…' },
      { nr: 2, titel: 'Stimmen', form: 'verfasser', code: '5279', sicht: 'Auszug 1 … Kasten: Meister ⟨5⟩ …' }
    ]
    const anfrage = verfasserWortlautAnfrage(sicht)
    expect(anfrage?.user).toMatch(/RÄTSEL 2/)
    expect(anfrage?.user).not.toMatch(/RÄTSEL 1/)
    expect(verfasserWortlautAnfrage([sicht[0]])).toBeNull()
    const antwort = {
      zuordnungen: [
        { nr: '2', auszug: '1', ziffer: '5', wort: 'ausbilde' },
        { nr: '2', auszug: '2', ziffer: '9', wort: 'Reise' },
        { nr: '2', auszug: '3', ziffer: '', wort: '' }
      ]
    }
    const b = verfasserWortlautBefunde(antwort, sicht, 3).get(2) ?? []
    expect(b).toHaveLength(1)
    expect(b[0]).toMatch(/Auszug 1 .*„ausbilde"/)
    expect(verfasserWortlautBefunde(antwort, sicht, 2).size).toBe(0)
  })
})

describe('Probelauf mit Meta-Schloss (22.12.2026)', () => {
  it('nur das innere Ergebnis genannt → kein Befund; falsches Ergebnis → Befund', async () => {
    const { escapeProbeBefunde } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/escapeProbe')
    const sicht = [{ nr: 4, titel: 'Geheim', form: 'chiffre', code: '651473261', sicht: 'Text … Schlussschloss: Euer Ergebnis hier allein …' }]
    const p = (code: string) => ({ raetsel: [{ nr: '4', code, schritteJeZiffer: '2', raten: '', bezugNoetig: 'nein' }] })
    expect(escapeProbeBefunde(p('473261'), sicht, 4, false, []).befunde.get(4) ?? []).toEqual([])
    expect(escapeProbeBefunde(p('651473261'), sicht, 4, false, []).befunde.get(4) ?? []).toEqual([])
    expect((escapeProbeBefunde(p('473262'), sicht, 4, false, []).befunde.get(4) ?? []).join(' ')).toMatch(/statt/)
  })
})
