import { describe, expect, it } from 'vitest'
import {
  ablaufZeilen,
  anachronismen,
  faktenAngaben,
  gesperrteRolle,
  istRollenspielBlatt,
  rollenspielBloecke,
  rollenspielRegeln,
  setupVon,
  type RollenAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/rollenspiel'
import type { InfoBoxBlock, TableBlock, TaskBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = (topic: string): WorksheetMeta =>
  ({
    subjectId: 'geschichte',
    subjectLabel: 'Geschichte',
    grade: 10,
    topic,
    learningGoals: '',
    priorKnowledge: '',
    rollenspiel: { format: 'konferenz' }
  } as unknown as WorksheetMeta)

const rolle = (
  name: string,
  gruppe: string,
  amt: string,
  anspruch: number,
  extra: Partial<RollenAntwort['rollen'] extends (infer R)[] | undefined ? R : never> = {}
) => ({
  name,
  typ: 'historisch',
  gruppe,
  amt,
  lebensdaten: '1850–1930',
  rollenart: 'entscheidungstraeger',
  kurz: `Du bist ${name}. Du vertrittst ${gruppe}.`,
  vertiefung: 'Du musst auf dein Parlament Rücksicht nehmen.',
  ziele: ['Sicherheit', 'Entschädigung'],
  grenzen: ['keine Zugeständnisse bei X'],
  fakten: [
    { text: 'rund 1,3 Mio. gefallene Soldaten', beleg: 'amtliche Statistik' },
    { text: 'Kriegskosten hoch', beleg: 'Schulbuchwissen' }
  ],
  argumente: [
    { argument: 'A1', beleg: 'B1' },
    { argument: 'A2', beleg: 'B2' },
    { argument: 'A3', beleg: 'B3' }
  ],
  anspruch,
  bildSuche: `${name} 1919`,
  ...extra
})

const antwort = (): RollenAntwort => ({
  titel: 'Die Friedenskonferenz von Paris 1919',
  vorpruefung: {
    geeignet: true,
    entscheidungssituation: 'Friedensbedingungen',
    handlungsspielraum: 'groß',
    perspektiven: ['Sieger', 'Besiegte'],
    begruendung: 'Offen.'
  },
  szenario: { titel: 'Paris, Frühjahr 1919', datum: 'Mai 1919', jahr: 1919, ort: 'Paris', ausgangslage: 'Der Krieg ist vorbei …' },
  rollen: [
    rolle('Georges Clemenceau', 'Frankreich', 'Ministerpräsident', 3),
    rolle('Woodrow Wilson', 'USA', 'Präsident', 2),
    rolle('David Lloyd George', 'Großbritannien', 'Premierminister', 2),
    rolle('Vittorio Emanuele Orlando', 'Italien', 'Ministerpräsident', 1),
    rolle('Ulrich von Brockdorff-Rantzau', 'Deutschland', 'Außenminister', 3)
  ] as RollenAntwort['rollen'],
  moderation: { bezeichnung: 'Konferenzleitung', aufgabe: 'Du eröffnest …', fragen: ['Wer trägt die Schuld?'] },
  streitfragen: [
    { frage: 'Kriegsschuld?', optionen: ['gemeinsam', 'Deutschland', 'niemand', 'Entente'], historisch: 'B – Artikel 231' },
    { frage: 'Reparationen?', optionen: ['alles', 'anteilig', 'jeder', 'keine'], historisch: 'A' },
    { frage: 'Elsass-Lothringen?', optionen: ['D', 'F', 'Volksabstimmung', 'neutral'], historisch: 'B' }
  ],
  ausgang: 'Der Vertrag wird am 28. Juni 1919 unterzeichnet …',
  urteilsfrage: 'War der Vertrag ein tragfähiger Frieden?',
  bilder: [{ beschreibung: 'Karte Europa 1914', suche: 'Europa 1914 Karte', nachDemSpiel: false }],
  redemittel: [{ gruppe: 'widersprechen', saetze: ['Da muss ich widersprechen …'] }],
  teacherNote: 'Hinweis'
})

describe('Rollenspiel Geschichte: Sperre', () => {
  it('Führungsfiguren und Täter totalitärer Regime sind gesperrt', () => {
    expect(gesperrteRolle('Adolf Hitler')).toMatch(/gesperrt/)
    expect(gesperrteRolle('Joseph Goebbels', 'Propagandaminister')).toMatch(/gesperrt/)
    expect(gesperrteRolle('Josef Stalin')).toMatch(/gesperrt/)
    expect(gesperrteRolle('Ein SS-Wachmann')).toMatch(/Täterrolle/)
    expect(gesperrteRolle('Gustav Stresemann', 'Außenminister')).toBeNull()
    expect(gesperrteRolle('Georg Elser')).toBeNull()
  })
  it('Sperre und Vorprüfung stehen im KI-Auftrag; heikle Themen mit Zusatz', () => {
    const r = rollenspielRegeln(meta('Versailler Vertrag'), { format: 'konferenz' })
    expect(r).toMatch(/SPERRE/)
    expect(r).toMatch(/VORPRÜFUNG/)
    expect(r).not.toMatch(/DIESES THEMA IST HEIKEL/)
    expect(rollenspielRegeln(meta('Holocaust'), { format: 'talkshow' })).toMatch(/DIESES THEMA IST HEIKEL/)
  })
  it('gesperrte Rolle in der Antwort wird beanstandet; bei heiklem Thema kein Entscheidungsträger', () => {
    const d = antwort()
    d.rollen![4] = rolle('Adolf Hitler', 'NSDAP', 'Parteiführer', 2) as never
    expect(rollenspielBloecke(meta('Versailler Vertrag'), { format: 'konferenz' }, d).probleme.join(' ')).toMatch(/Hitler" ist als Spielrolle gesperrt/)
    const h = rollenspielBloecke(meta('Judenverfolgung im Nationalsozialismus'), { format: 'konferenz' }, antwort())
    expect(h.probleme.join(' ')).toMatch(/als Entscheidungsträger nicht zulässig/)
  })
})

describe('Rollenspiel Geschichte: Prüfungen und Mappe', () => {
  it('Anachronismus: spätere Jahreszahl in einem Rollentext', () => {
    const d = antwort()
    d.rollen![0].argumente![0].argument = 'Denkt an die Weltwirtschaftskrise von 1929!'
    expect(anachronismen(d)[0]).toMatch(/Georges Clemenceau: nennt 1929/)
    expect(anachronismen(antwort())).toEqual([])
  })
  it('Mappe: Lehrkraftteil nur in der Lösung, Ablauf vom Programm, Karten, Bögen offen + A–D, erst nach dem Spiel, Prüfbericht', () => {
    const g = rollenspielBloecke(meta('Versailler Vertrag'), { format: 'konferenz', ablauf: 'puzzle' }, antwort())
    expect(g.probleme).toEqual([])
    expect(g.bloecke[0]).toMatchObject({ type: 'infoBox', nurLoesung: true })
    const ablauf = g.bloecke.find((b) => b.type === 'table' && b.title.startsWith('Ablauf')) as TableBlock
    expect(ablauf.rows[1][0]).toBe('2. Delegationsgruppe')
    const karten = g.bloecke.filter((b): b is InfoBoxBlock => b.type === 'infoBox' && b.title.startsWith('Rollenkarte'))
    expect(karten).toHaveLength(5)
    expect(karten[0].title).toBe('Rollenkarte: Frankreich ★★★')
    expect(karten[0].body).toMatch(/\*\*Das Wichtigste\*\*/)
    expect(karten[0].body).toMatch(/\*\*Vertiefung/)
    expect(karten[0].body).toMatch(/\(amtliche Statistik\)/)
    expect(g.bloecke.filter((b) => b.type === 'image' && b.original && b.side === 'left')).toHaveLength(5)
    expect(karten[0].body).toMatch(/\*\*Deine Argumente/)
    expect(g.bloecke.filter((b) => b.type === 'scaffold' && b.variant === 'hilfekarten')).toHaveLength(0)
    const boegen = g.bloecke.filter((b): b is TaskBlock => b.type === 'task' && b.answer.kind === 'tableFill')
    expect(boegen[0].instruction).toMatch(/Verhandlungsbogen \(offen\)/)
    const ad = g.bloecke.find((b): b is TaskBlock => b.type === 'task' && b.instruction.includes('mit Auswahl'))!
    expect(ad.parts.map((p) => p.answer.kind)).toEqual(['multipleChoice', 'multipleChoice', 'multipleChoice'])
    expect(ad.parts[0].answer.options).toEqual(['gemeinsam', 'Deutschland', 'niemand', 'Entente'])
    const nach = g.bloecke.findIndex((b) => b.type === 'infoBox' && b.title.startsWith('Erst nach dem Spiel'))
    const ablegen = g.bloecke.findIndex((b) => b.type === 'task' && b.instruction.startsWith('**Rolle ablegen'))
    expect(nach).toBeGreaterThan(0)
    expect(ablegen).toBeGreaterThan(nach)
    const bericht = g.bloecke.at(-1) as TableBlock
    expect(bericht).toMatchObject({ type: 'table', title: 'Prüfbericht für die Lehrkraft', nurLoesung: true })
    expect(bericht.rows.map((x) => x[0])).toEqual(['Vorprüfung', 'Rollensperre', 'Belege auf den Karten', 'Rollen nach Anspruch', 'Anachronismen'])
  })
  it('nicht geeignet: kein Spiel, sondern Begründung und Vorschlag', () => {
    const d = {
      ...antwort(),
      rollen: [],
      vorpruefung: { geeignet: false, begruendung: 'Keine offene Entscheidung.', alternative: 'Gedenkdebatte im Stadtrat 2020' }
    }
    const g = rollenspielBloecke(meta('Thema'), { format: 'konferenz' }, d)
    expect(g.bloecke.some((b) => b.type === 'infoBox' && b.title === 'Für dieses Thema kein Rollenspiel' && b.body.includes('Gedenkdebatte'))).toBe(true)
    expect(g.bloecke.some((b) => b.type === 'task')).toBe(false)
  })
  it('fehlende Belege und zu wenige Rollen werden beanstandet', () => {
    const d = antwort()
    d.rollen = d.rollen!.slice(0, 4)
    d.rollen[0].argumente![1].beleg = ''
    const p = rollenspielBloecke(meta('x'), { format: 'konferenz', anzahl: 5 }, d).probleme.join(' ')
    expect(p).toMatch(/4 Rollen – verlangt sind genau 5/)
    expect(p).toMatch(/Clemenceau: ein Argument ohne Beleg/)
  })
  it('Faktenangaben für die zweite Prüfung nennen Amt zum Zeitpunkt', () => {
    expect(faktenAngaben(antwort())[0]).toBe('Georges Clemenceau: Amt zum Zeitpunkt (Mai 1919, 1919) = „Ministerpräsident"; Lebensdaten 1850–1930')
  })
  it('Abläufe je Format; Rollenspiel nur in Geschichte', () => {
    expect(ablaufZeilen('dialog', 'kugellager', ['A', 'B'])[1][0]).toBe('2. Kugellager')
    expect(ablaufZeilen('talkshow', 'direkt', ['A'])[0][1]).toMatch(/Gäste allein/)
    expect(setupVon({ rollenspiel: { format: 'dialog', anzahl: 5 } })).toMatchObject({ anzahl: 2, ablauf: 'paare' })
    expect(istRollenspielBlatt({ subjectId: 'geschichte', rollenspiel: { format: 'dialog' } })).toBe(true)
    expect(istRollenspielBlatt({ subjectId: 'mathematik', rollenspiel: { format: 'dialog' } })).toBe(false)
  })
})

describe('Rollenspiel: Befunde aus dem Praxislauf 18.12.2026', () => {
  it('Optionen ohne doppelten Buchstaben', async () => {
    const { optionText } = await import('../src/renderer/src/modules/arbeitsblatt/didactics/rollenspiel')
    expect(optionText('A: Das Rheinland wird annektiert.')).toBe('Das Rheinland wird annektiert.')
    expect(optionText('(B) Keine Reparationen')).toBe('Keine Reparationen')
    expect(optionText('Alles bleibt')).toBe('Alles bleibt')
  })
  it('fehlt ein Porträt, behält die Rollenkarte den Seitenumbruch', async () => {
    const { blattOhneFehlendeBilder } = await import('../src/renderer/src/modules/arbeitsblatt/generation/bildFehlt')
    const sheet = {
      id: 's',
      label: 'Rollenspiel',
      blocks: [
        { id: 'k1', type: 'infoBox', variant: 'wissen', title: 'Rollenkarte 1', body: '' },
        { id: 'b2', type: 'image', description: 'Porträt', caption: '', widthPercent: 28, pageBreakBefore: true },
        { id: 'k2', type: 'infoBox', variant: 'wissen', title: 'Rollenkarte 2', body: '' }
      ]
    }
    const { sheet: neu } = blattOhneFehlendeBilder(sheet as never)
    expect(neu.blocks.map((b) => b.id)).toEqual(['k1', 'k2'])
    expect(neu.blocks[1].pageBreakBefore).toBe(true)
  })
})
