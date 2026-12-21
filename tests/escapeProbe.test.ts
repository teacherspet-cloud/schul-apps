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
    expect(r).toMatch(/mindestens 3 verknüpfte/)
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
        'Zeile drei stimmt.',
        'Zeile vier ist falsch.',
        'Zeile fünf stimmt.',
        'Zeile sechs ist falsch.'
      ],
      fehlerliste: [
        { zeile: '2', falsch: 'falsch', richtig: 'richtig' },
        { zeile: '4', falsch: 'falsch', richtig: 'richtig' },
        { zeile: '6', falsch: 'falsch', richtig: 'richtig' }
      ]
    } as unknown as FachRaetselAntwort
    const drei = JSON.stringify(baueTextfehler(r, 1, false, 'geschichte', 3).bloecke)
    const vier = JSON.stringify(baueTextfehler(r, 1, false, 'geschichte', 4).bloecke)
    expect(drei).toMatch(/In drei Zeilen/)
    expect(vier).not.toMatch(/drei Zeilen/)
    // Probelauf 21.12.2026: Die Berichtigungsfelder dürfen die Zeilennummern (= Code) nicht nennen
    expect(vier).toMatch(/Berichtigung 1: \[\[richtig\]\]/)
    expect(vier).not.toMatch(/\\n[246]: \[\[/)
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
    expect(b2).toMatch(/mindestens 3/)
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
            'Friedrich Ebert wird Reichspräsident.',
            'Die Verfassung gibt dem Kaiser viel Macht.',
            'Der Reichstag wird vom Volk gewählt.',
            'Der Vertrag von Versailles wird in Berlin unterzeichnet.'
          ],
          fehlerliste: [
            { zeile: '2', falsch: 'nicht wählen', richtig: 'wählen' },
            { zeile: '4', falsch: 'Kaiser', richtig: 'Reichspräsidenten' },
            { zeile: '6', falsch: 'Berlin', richtig: 'Versailles' }
          ]
        }
      ]
    }
    const setup2 = { ...setup, formen: ['zeitstrahl', 'textfehler'] as never }
    const g = escapeBloecke(meta('uebung'), setup2, antwort as never, 5)
    expect(g.probleme).toEqual([])
    const r2 = g.bloecke.find((b) => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === 2) as { bezuege?: unknown[]; text: string }
    expect(r2.bezuege).toEqual([{ von: 1, wert: '1919' }])
    expect(r2.text).toMatch(/Jahr der Wahl/)
    // Wert steht im späteren Rätsel → ungültig
    const doppelt = structuredClone(antwort)
    doppelt.raetsel[1].einleitung = 'Ein Bericht von 1919.'
    expect(escapeBloecke(meta('uebung'), setup2, doppelt as never, 5).probleme.join(' ')).toMatch(/steht schon in Rätsel 2/)
  })
})

describe('Zeitstrahl ab Stufe 4: Spur zum Jahr', () => {
  const mit = (spuren: string[]): FachRaetselAntwort =>
    ({
      ereignisse: [
        { text: 'Ausrufung der Republik', jahr: '1918', spur: 'Das Jahr steht in VT1.' },
        { text: 'Wahl zur Nationalversammlung', jahr: '1919', spur: spuren[0] },
        { text: 'Kapp-Putsch', jahr: '1920', spur: spuren[1] },
        { text: 'Hyperinflation', jahr: '1923', spur: 'Das Jahr steht in VT4.' }
      ]
    } as unknown as FachRaetselAntwort)
  it('Spuren auf den Karten, mindestens zwei Bezüge, keine Jahreszahl', () => {
    const ok = baueZeitstrahl(mit(['ein Jahr nach der Ausrufung der Republik', 'im Jahr nach der Wahl']), 1, createRng(2), 4)
    expect(ok.probleme).toEqual([])
    expect(JSON.stringify(ok.bloecke)).toMatch(/Spur:\* ein Jahr nach/)
    expect(JSON.stringify(ok.bloecke)).toMatch(/folgt dazu seiner Spur/)
    expect(baueZeitstrahl(mit(['ein Jahr nach der Ausrufung', 'Das Jahr steht in VT2.']), 1, createRng(2), 4).probleme.join()).toMatch(/mindestens zwei Spuren/)
    expect(baueZeitstrahl(mit(['1919, nach dem Krieg', 'im Jahr nach der Wahl']), 1, createRng(2), 4).probleme.join()).toMatch(/nennt eine Jahreszahl/)
    // Stufe 3 bleibt wie bisher (ohne Spur)
    expect(JSON.stringify(baueZeitstrahl(mit(['', '']), 1, createRng(2), 3).bloecke)).not.toMatch(/Spur/)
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
