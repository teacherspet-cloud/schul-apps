import { describe, expect, it } from 'vitest'
import { kandidatenAusZeilen, kcAbschnitt, kcAuswahlAus, kcKandidaten, kcKandidatenMitKi, paketAus, stammWoerter, zieleSammeln } from '../src/renderer/src/shared/lernzielPaket'
import { bereinigeLernziele } from '../src/renderer/src/modules/arbeitsblatt/generation/lernziele'
import { blattAngaben, lernzielPaketAnfrage, lernzielPaketAus } from '../src/renderer/src/modules/arbeitsblatt/generation/lernzielPaketBlatt'
import { buildLearnerProfile } from '../src/renderer/src/modules/arbeitsblatt/didactics/profile'
import { reihenLernziele } from '../src/renderer/src/modules/unterrichtsreihe/lernzieleKi'
import type { KatalogThema } from '../src/renderer/src/shared/themenVorschlag'
import type { WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import type { Reihe } from '../src/shared/reihe'

const OPS = [
  { name: 'nennen', afb: 1 as const },
  { name: 'erklären', afb: 2 as const },
  { name: 'beurteilen', afb: 3 as const }
]

describe('Lehrplan-Einträge als Grundlage', () => {
  const themen: KatalogThema[] = [
    {
      name: 'Weimarer Republik',
      quelle: 'lehrplan',
      jahrgaenge: [9, 10],
      pfad: ['Demokratie und Diktatur'],
      wortlaut: 'erklären die Gefährdung der Weimarer Demokratie'
    },
    { name: 'Industrialisierung', quelle: 'lehrplan', jahrgaenge: [8], pfad: ['Wandel'] },
    { name: 'Unit 3', quelle: 'lehrwerk' }
  ]
  it('nur passende Einträge des Jahrgangs, mit Pfad', () => {
    const k = kcKandidaten(themen, { thema: 'Weimarer Republik – Demokratie ohne Demokraten?', jahrgang: 9 })
    expect(k).toHaveLength(1)
    expect(k[0]).toMatchObject({ id: 'K1', pfad: 'Demokratie und Diktatur' })
    expect(kcKandidaten(themen, { thema: 'Weimarer Republik', jahrgang: 8 })).toEqual([])
  })
  it('Rahmenwörter wie „Beispiel" ziehen keine fremden Einträge (Befund Nürnberger Prozesse, 25.12.2026)', () => {
    const fremd: KatalogThema[] = [
      { name: 'Beispiele deutscher Siedlungsprojekte', quelle: 'lehrplan', jahrgaenge: [12], pfad: ['Deutsche Auswanderung in die USA im 19. Jahrhundert'] },
      { name: 'Wege in die Unabhängigkeit: Rolle Simón Bolívars, Beispiele: Mexiko', quelle: 'lehrplan', jahrgaenge: [12], pfad: ['Spanischer Kolonialismus'] }
    ]
    expect(kcKandidaten(fremd, { thema: 'Nürnberger Prozesse am Beispiel von Nürnberg (2025)', jahrgang: 12 })).toEqual([])
    expect(stammWoerter('Fallbeispiel: Einführung und Überblick zu Aspekten der Industrialisierung')).toEqual(['indust'])
  })
  it('trägt die Wortsuche nicht, wählt die KI aus allen Einträgen des Jahrgangs (25.12.2026)', async () => {
    const q: KatalogThema[] = [
      { name: 'Beispiele deutscher Siedlungsprojekte', quelle: 'lehrplan', jahrgaenge: [12], pfad: ['Deutsche Auswanderung'] },
      { name: 'Lehren aus der nationalsozialistischen Diktatur', quelle: 'lehrplan', jahrgaenge: [12], pfad: ['Deutschland auf dem Weg zur Demokratie'] },
      { name: 'Vergangenheitsbewältigung', quelle: 'lehrplan', jahrgaenge: [12], pfad: ['Deutschland auf dem Weg zur Demokratie'] },
      { name: 'Weimarer Republik', quelle: 'lehrplan', jahrgaenge: [9] }
    ]
    let anfrage = ''
    const ki = async (r: { user: string }): Promise<unknown> => {
      anfrage = r.user
      return { eintraege: ['E3', 'e2', 'E9', 'E3'] }
    }
    const k = await kcKandidatenMitKi(q, { thema: 'Nürnberger Prozesse am Beispiel von Nürnberg (2025)', jahrgang: 12, fach: 'Geschichte' }, ki)
    expect(anfrage).toMatch(/E1: Deutsche Auswanderung › Beispiele/)
    expect(anfrage).not.toMatch(/Weimarer/)
    expect(k).toEqual([
      { id: 'K1', text: 'Vergangenheitsbewältigung', pfad: 'Deutschland auf dem Weg zur Demokratie' },
      { id: 'K2', text: 'Lehren aus der nationalsozialistischen Diktatur', pfad: 'Deutschland auf dem Weg zur Demokratie' }
    ])
    // Starke Wortsuche: keine KI-Anfrage
    let gefragt = false
    const w = await kcKandidatenMitKi(themen, { thema: 'Weimarer Republik', jahrgang: 9, fach: 'Geschichte' }, async () => ((gefragt = true), {}))
    expect(gefragt).toBe(false)
    expect(w).toHaveLength(1)
    // KI-Fehler: Ergebnis der Wortsuche bleibt
    expect(await kcKandidatenMitKi(q, { thema: 'Nürnberger Prozesse', jahrgang: 12, fach: 'Geschichte' }, async () => Promise.reject(new Error('x')))).toEqual([])
    expect(kcAuswahlAus({ eintraege: 'E1' }, [])).toEqual([])
  })
  it('Abschnitt mit Pflicht zur Kennung, sonst KMK-Rückfall ohne Fundstellen', () => {
    expect(kcAbschnitt([{ id: 'K1', text: 'x', pfad: '' }], 'Kerncurriculum').join('\n')).toMatch(/GENAU EINEN/)
    expect(kcAbschnitt([], 'Kerncurriculum')[0]).toMatch(/KMK/)
  })
})

describe('Antwort lesen', () => {
  const k = kandidatenAusZeilen(['Gefährdung der Demokratie erklären', 'Haltungen anhand von Quellen beurteilen'])
  it('Ziele ohne gültige Kennung oder fremden Operator fallen weg', () => {
    const roh = [
      { text: 'die Gefährdung der Weimarer Demokratie anhand von Wahlergebnissen erklären', operator: 'erklären', kc: 'K1' },
      { text: 'Haltungen von Arbeitern zur Republik anhand einer Quelle beurteilen', operator: 'beurteilen', kc: 'K9' },
      { text: 'die Parteien der Weimarer Koalition nennen', operator: 'nennen', kc: 'k2' },
      { text: 'die Republik verstehen', operator: 'verstehen', kc: 'K1' }
    ]
    const aus = paketAus(roh, OPS, k, bereinigeLernziele)
    expect(aus.map((v) => v.operator)).toEqual(['erklären', 'nennen'])
    expect(aus[0].kc?.text).toMatch(/Gefährdung/)
    expect(aus[1].afb).toBe(1)
  })
  it('ohne Einträge kein Beleg und kein Zwang', () => {
    expect(paketAus([{ text: 'die Parteien nennen', operator: 'nennen' }], OPS, [], bereinigeLernziele)).toHaveLength(1)
  })
})

describe('Arbeitsblatt: Paket mit allen Angaben zum Blatt', () => {
  const meta = {
    subjectId: 'geschichte',
    subjectLabel: 'Geschichte',
    topic: 'Weimarer Republik',
    learningGoals: '',
    priorKnowledge: 'Unsicher: Verfassung lesen',
    stateId: 'NI',
    schoolTypeId: 'gym',
    schoolTypeName: 'Gymnasium',
    grade: 9,
    courseLevel: 'mixed',
    languageMode: 'standard',
    sheetType: 'erarbeitung',
    pages: 2,
    minutes: 45,
    taskCount: 4,
    socialForms: ['PA'],
    differentiation: { levels: 3, mode: 'separate' }
  } as unknown as WorksheetMeta
  it('Art, Umfang, Differenzierung, Sozialform, Vorwissen, Material', () => {
    const z = blattAngaben(meta, [{ fileName: 'Buch S. 50', useAsBasis: true, text: 'Am 9. November 1918 …' } as never]).join('\n')
    expect(z).toMatch(/neues Thema/)
    expect(z).toMatch(/2 Seite\(n\), 4 Aufgaben, etwa 45 Minuten/)
    expect(z).toMatch(/3 Niveaus/)
    expect(z).toMatch(/Partnerarbeit/)
    expect(z).toMatch(/Unsicher: Verfassung/)
    expect(z).toMatch(/\[M1\] Buch S\. 50/)
  })
  it('vier Ziele bzw. ein Ziel, Kennung im Schema nur mit Einträgen', () => {
    const profile = buildLearnerProfile(meta as never)
    const k = kandidatenAusZeilen(['Gefährdung der Demokratie erklären'])
    const a = lernzielPaketAnfrage(meta, profile, { vorhanden: ['x'], kandidaten: k, anzahl: 4 })
    expect(a.system).toMatch(/Genau 4 Ziele/)
    expect(a.system).toMatch(/mit den schon gewählten/)
    expect(a.system).toMatch(/K1: Gefährdung/)
    expect(JSON.stringify(a.schema)).toMatch(/"kc"/)
    const b = lernzielPaketAnfrage(meta, profile, { vorhanden: [], kandidaten: [], anzahl: 1 })
    expect(b.system).toMatch(/Genau EIN weiteres/)
    expect(JSON.stringify(b.schema)).not.toMatch(/"kc"/)
    const ein = lernzielPaketAus(
      {
        vorschlaege: [
          { text: 'die Gefährdung der Weimarer Demokratie erklären', kc: 'K1' },
          { text: 'die Parteien der Republik nennen', kc: 'K1' }
        ]
      },
      meta,
      k,
      1
    )
    expect(ein.length).toBeLessThanOrEqual(1)
  })
})

describe('Unterrichtsreihe: Ziele am Kerncurriculum verankert', () => {
  it('Kennungen in der Anfrage, Beleg in der Herkunft, ohne Kennung kein Ziel', async () => {
    let anfrage = ''
    const ki = async <T>(req: { user: string }): Promise<T> => {
      anfrage = req.user
      return {
        lernziele: [
          { kc: 'K2', text: 'Haltungen zur Republik anhand von Quellen beurteilen', ichKann: 'Ich kann Meinungen zur Republik beurteilen.' },
          { kc: 'K7', text: 'erfunden', ichKann: 'Ich kann etwas.' }
        ]
      } as T
    }
    const r = {
      fachLabel: 'Geschichte',
      grade: 9,
      stateId: 'NI',
      schoolTypeId: 'gym',
      oberthema: 'Weimarer Republik',
      titel: 'Weimar',
      schritte: []
    } as unknown as Reihe
    const z = await reihenLernziele(r, { auszug: ['Gefährdung erklären', 'Haltungen beurteilen'], quelle: 'Kerncurriculum NI Geschichte' }, ki as never)
    expect(anfrage).toMatch(/K1: Gefährdung erklären/)
    expect(z).toHaveLength(1)
    expect(z[0].quelle).toBe('Kerncurriculum NI Geschichte · Haltungen beurteilen')
  })
})

describe('Vier Ziele je Klick (22.12.2026)', () => {
  it('fordert nach, bis vier verschiedene da sind; Vorhandenes und Dubletten zählen nicht', async () => {
    const runden: { vorhanden: string[]; fehlend: number }[] = []
    const antworten = [
      [{ text: 'A erklären' }, { text: 'B nennen' }],
      [{ text: 'b nennen' }, { text: 'C beurteilen' }, { text: 'Alt beschreiben' }],
      [{ text: 'D vergleichen' }, { text: 'E darstellen' }]
    ]
    const z = await zieleSammeln(
      async (vorhanden, fehlend) => {
        runden.push({ vorhanden, fehlend })
        return antworten[runden.length - 1]
      },
      ['Alt beschreiben']
    )
    expect(z.map((x) => x.text)).toEqual(['A erklären', 'B nennen', 'C beurteilen', 'D vergleichen'])
    expect(runden.map((r) => r.fehlend)).toEqual([4, 2, 1])
    expect(runden[2].vorhanden).toEqual(['Alt beschreiben', 'A erklären', 'B nennen', 'C beurteilen'])
  })
  it('höchstens drei Runden; Fehler erst nach der ersten Runde behält das Erreichte', async () => {
    let n = 0
    const wenig = await zieleSammeln(async () => (++n, [{ text: 'immer dasselbe' }]), [])
    expect(n).toBe(3)
    expect(wenig).toHaveLength(1)
    let m = 0
    const teil = await zieleSammeln(async () => {
      if (m++) throw new Error('weg')
      return [{ text: 'eins' }]
    }, [])
    expect(teil).toHaveLength(1)
    await expect(zieleSammeln(async () => Promise.reject(new Error('KI aus')), [])).rejects.toThrow('KI aus')
  })
})
