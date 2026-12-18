import { describe, expect, it } from 'vitest'
import {
  ablaufEnglisch,
  englischBloecke,
  englischPruefen,
  englischRegeln,
  klingtDeutsch,
  setupEnglisch,
  type EnAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/rollenspielEnglisch'
import { istRollenspielBlatt, rollenspielMoeglich } from '../src/renderer/src/modules/arbeitsblatt/didactics/rollenspiel'
import type { InfoBoxBlock, PhrasesBlock, TableBlock, TaskBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const meta = (grade: number, topic = 'Shopping for clothes'): WorksheetMeta =>
  ({
    subjectId: 'englisch',
    subjectLabel: 'Englisch',
    grade,
    topic,
    learningGoals: '',
    priorKnowledge: '',
    cefrLevel: 'A2',
    rollenspiel: { format: 'dialog', anlassArt: 'konflikt', anzahl: 3 }
  } as unknown as WorksheetMeta)

const rolle = (name: string, ziel: string, anspruch: number) => ({
  name,
  alter: '13',
  wer: 'a student at Hillside School',
  lage: 'You saved money for weeks. Today you want to spend it.',
  ziel,
  geheimnis: 'You lost ten pounds on the way.',
  profil: ['Why is this party so important to you?', 'Who do you want to impress?', 'What will you do if the others say no?'],
  hotseat: ['What do you like about your friends?', 'Why do you need the money?', 'How do you feel today?', 'What is your plan?'],
  anspruch
})

const gut: EnAntwort = {
  titel: 'The party budget',
  situation: {
    titel: 'Planning the party',
    ort: 'the school canteen',
    ausgangslage: 'Three friends want to plan a party for their class. They have only thirty pounds.',
    aufgabe: 'Agree on food, music and a place.'
  },
  rollen: [rolle('Mia', 'You want pizza for everyone.', 1), rolle('Leo', 'You want a DJ.', 2), rolle('Sam', 'You want to save money for a trip.', 3)],
  wendungen: ['Your teacher says the canteen is closed on Friday.', 'Mia finds ten pounds.', 'It starts to rain.', 'A new student wants to join.'],
  redemittel: [
    {
      funktion: 'Making suggestions',
      zeilen: ["Why don't we order pizza?", 'Let us ask the teacher.'],
      anfaenge: ["Why don't we", 'How about'],
      stichwoerter: ['idea', 'suggest']
    },
    {
      funktion: 'Disagreeing politely',
      zeilen: ["I see your point, but it's too expensive."],
      anfaenge: ['I see your point, but'],
      stichwoerter: ['too expensive', 'not sure']
    },
    { funktion: 'Finding a compromise', zeilen: ['Maybe we can do both.'], anfaenge: ['What if we'], stichwoerter: ['compromise', 'fair deal'] }
  ],
  wortschatz: [{ wort: 'budget', erklaerung: 'Geld, das man ausgeben kann' }],
  cando: ['I can make suggestions.', 'I can disagree politely.', 'I can find a compromise.'],
  stufe: 'A2',
  teacherNote: 'Wortschatz vorher klären.'
}

describe('Rollenspiel Englisch (Etappe 3)', () => {
  it('ist für Englisch wählbar', () => {
    expect(rollenspielMoeglich('englisch')).toBe(true)
    expect(istRollenspielBlatt(meta(7))).toBe(true)
    expect(setupEnglisch({ rollenspiel: { format: 'konferenz', anzahl: 9 } }).anzahl).toBe(5)
  })
  it('Prompt: Rollen weiterentwickeln, Anlass, Sprache nach Jahrgang', () => {
    const p6 = englischRegeln(meta(6), meta(6).rollenspiel!)
    expect(p6).toMatch(/ENTWICKELN IHRE ROLLEN SELBST WEITER/)
    expect(p6).toMatch(/GENAU 3/)
    expect(p6).toMatch(/Konflikt/)
    expect(p6).toMatch(/höchstens 12 Wörtern/)
    expect(p6).toMatch(/deutsche Bedeutung/)
    expect(englischRegeln(meta(9), meta(9).rollenspiel!)).toMatch(/einfache englische Erklärung/)
    expect(englischRegeln(meta(8, 'Bullying at school'), meta(8).rollenspiel!)).toMatch(/Niemand spielt Opfer oder Täter/)
  })
  it('gute Antwort: keine Probleme, Mappe vollständig', () => {
    expect(englischPruefen(meta(7), meta(7).rollenspiel!, gut).probleme).toEqual([])
    const g = englischBloecke(meta(7), meta(7).rollenspiel!, gut)
    const titel = g.bloecke.map((b) => (b as { title?: string }).title ?? '')
    expect(titel.filter((t) => t.startsWith('Role card'))).toHaveLength(3)
    expect(titel).toContain('How it works')
    expect(g.bloecke.filter((b) => b.type === 'task' && (b as TaskBlock).instruction.startsWith('**Hot seating'))).toHaveLength(3)
    expect(titel).toContain('Level 1 – example sentences (lots of help)')
    expect(titel).toContain('Level 3 – key words (little help)')
    expect(titel.some((t) => t.startsWith('Twist cards'))).toBe(true)
    expect(titel).toContain('Prüfbericht für die Lehrkraft')
    // Rollenkarte je eigene Seite, Geheimnis drauf
    const karte = g.bloecke.find((b) => (b as InfoBoxBlock).title?.startsWith('Role card: Mia')) as InfoBoxBlock
    expect(karte.pageBreakBefore).toBe(true)
    expect(karte.body).toMatch(/Only you know/)
    // Satzanfänge enden offen
    const st2 = g.bloecke.find((b) => (b as PhrasesBlock).title === 'Level 2 – sentence starters') as PhrasesBlock
    expect(st2.groups[0].items[0].text).toBe("Why don't we …")
    // Beobachtungsbogen mit Spalten je Figur, Raster nur für die Lehrkraft
    const beob = g.bloecke.find((b) => b.type === 'task' && (b as TaskBlock).instruction.includes('Observation sheet')) as TaskBlock
    expect((beob.answer as { headers: string[] }).headers).toEqual(['The character …', 'Mia', 'Leo', 'Sam'])
    const profil = g.bloecke.find((b) => b.type === 'task' && (b as TaskBlock).instruction.includes('Role on the wall – Mia')) as TaskBlock
    const zeilen = (profil.answer as { rows: string[][] }).rows
    expect(zeilen).toHaveLength(5)
    expect(new Set(zeilen.map((z) => z[0])).size).toBe(5)
    expect(zeilen[0][1]).toBe('Why is this party so important to you?')
    const raster = g.bloecke.find((b) => (b as TableBlock).title?.startsWith('Bewertungsraster')) as TableBlock
    expect(raster.nurLoesung).toBe(true)
  })
  it('Klasse 5/6: Anweisungen deutsch, Spielinhalt englisch', () => {
    const g = englischBloecke(meta(5), meta(5).rollenspiel!, gut)
    const titel = g.bloecke.map((b) => (b as { title?: string }).title ?? '')
    expect(titel).toContain('So geht ihr vor')
    expect(titel.filter((t) => t.startsWith('Rollenkarte'))).toHaveLength(3)
    expect(ablaufEnglisch(false, 3)[2][2]).toMatch(/Hot seating/)
  })
  it('Prüfungen: Rollenzahl, gleiche Ziele, Stufen, Deutsch, Can-do', () => {
    const schlecht: EnAntwort = {
      ...gut,
      rollen: [rolle('Mia', 'You want pizza.', 1), rolle('Leo', 'You want pizza.', 2)],
      redemittel: [
        { funktion: 'Suggesting', zeilen: ['How about pizza?'], anfaenge: ['How about pizza.'], stichwoerter: ['a very long list of many words'] },
        { funktion: 'Agreeing', zeilen: ['Yes.'], anfaenge: [], stichwoerter: ['ok'] }
      ],
      wendungen: ['Du hast dein Geld verloren und bist nicht froh.'],
      cando: ['Suggest things']
    }
    const p = englischPruefen(meta(7), meta(7).rollenspiel!, schlecht).probleme.join(' | ')
    expect(p).toMatch(/2 Rollen statt genau 3/)
    expect(p).toMatch(/dasselbe Ziel/)
    expect(p).toMatch(/Stichwörter sind zu lang/)
    expect(p).toMatch(/Satzanfänge sind ganze Sätze/)
    expect(p).toMatch(/fehlt eine der drei Stufen/)
    expect(p).toMatch(/Wendungskarten/)
    expect(p).toMatch(/Deutsch statt Englisch/)
    expect(p).toMatch(/I can/)
  })
  it('Deutsch-Erkennung', () => {
    expect(klingtDeutsch('Du bist nicht froh und willst mit ihr gehen.')).toBe(true)
    expect(klingtDeutsch('You are not happy and you want to go with her.')).toBe(false)
    expect(klingtDeutsch('I die laughing in the dark.')).toBe(false)
  })
})
