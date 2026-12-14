// „Eigener Baustein mit KI …" Etappe 4 (14.12.2026): Prüfungsregeln in Klassenarbeit/LZK/Grammatiktest, gestaltete Felder
// im Onlinetest (Lücke, Sprechblase, Wortgitter zum Antippen) und Aufgabennummer für gestaltete Bausteine mit Feldern.
import { describe, expect, it } from 'vitest'
import { eigenerBaustein, pruefungsRegel } from '../src/renderer/src/modules/arbeitsblatt/generation/generate'
import { defaultMeta } from '../src/renderer/src/modules/arbeitsblatt/model/defaults'
import { newBlock } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import { istNummeriert, wortgitterBauen } from '../src/renderer/src/modules/arbeitsblatt/model/gestaltet'
import type { GestaltetBlock, Sheet, TaskBlock, TextBlock, Worksheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { profileFromMeta, taskNumbersFor } from '../src/renderer/src/modules/arbeitsblatt/render/SheetPages'
import { bewerte, feldAutomatisch } from '../src/renderer/src/modules/onlinetest/kern'
import { onlineFassungAusBloecke } from '../src/renderer/src/modules/onlinetest/kernBlatt'

const meta = { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), subjectId: 'englisch', grade: 7, topic: 'Simple past' }
const text = { ...(newBlock('text') as TextBlock), title: 'Story', body: 'Yesterday Tom went to the zoo.' } as WsBlock
const aufgabe = { ...(newBlock('task') as TaskBlock), id: 'a1', instruction: '**Write** three sentences.', solution: '…' } as WsBlock
const sheet: Sheet = { id: 's', label: 'A', blocks: [text, aufgabe] }
const ws = { meta, sheets: [sheet], sources: [] } as unknown as Worksheet
const profile = profileFromMeta(meta)
const KEIN_FREI = { position: -1, title: '', anweisung: '', spalten: 1, karten: false, felder: [] }
const task = {
  type: 'task',
  instruction: '**Complete** the sentences.',
  answer: { kind: 'lines', count: 2 },
  parts: [],
  solution: 'went, saw',
  points: 4,
  afb: 'II'
}
const tipp = { type: 'scaffold', title: 'Tipp', body: 'Use the past form.' }

describe('Prüfungsregeln', () => {
  it('nur in Prüfungen: Regeln im Auftrag, Punkte bleiben, Hilfen fallen weg', async () => {
    expect(pruefungsRegel('arbeitsblatt')).toBe('')
    expect(pruefungsRegel('klassenarbeit')).toMatch(/Klassenarbeit[\s\S]*Punkte[\s\S]*Erwartungshorizont[\s\S]*KEINE Tipps/)
    let user = ''
    const ai = (async (req: { user: string }) => ((user = req.user), { rueckfragen: [], hinweis: '', bausteine: [tipp, task], frei: KEIN_FREI })) as never
    const auftrag = { wunsch: 'Lückensätze', nebenId: text.id, versatz: 1 as const, antworten: [{ frage: 'a', antwort: 'b' }] }
    const ka = await eigenerBaustein(ws, sheet, { ...auftrag, programm: 'klassenarbeit' }, profile, ai)
    expect(user).toMatch(/PRÜFUNG \(Klassenarbeit\)/)
    expect(ka.bausteine.map((b) => b.type)).toEqual(['task'])
    expect((ka.bausteine[0] as TaskBlock).points).toBe(4)
    const ab = await eigenerBaustein(ws, sheet, auftrag, profile, ai)
    expect(user).not.toMatch(/PRÜFUNG/)
    expect(ab.bausteine.map((b) => b.type)).toEqual(['scaffold', 'task'])
    expect((ab.bausteine[1] as TaskBlock).points).toBe(0)
  })
})

const feld = (id: string, art: string, x: Record<string, unknown> = {}) => ({ id, art, text: '', ...x })
let saat = 7
const zufall = (): number => ((saat = (saat * 16807) % 2147483647) - 1) / 2147483646
const { zeilen, fehlt } = wortgitterBauen(['HUND', 'KATZE'], zufall)
const comic: GestaltetBlock = {
  ...(newBlock('gestaltet') as GestaltetBlock),
  id: 'g1',
  title: 'Comic',
  anweisung: 'Fill in the bubbles.',
  spalten: 2,
  felder: [
    feld('f1', 'bild', { bild: { beschreibung: 'Tom am Zoo' } }),
    feld('f2', 'sprechblase', { loesung: 'I went to the zoo.' }),
    feld('f3', 'sprechblase', { text: 'Hello!' }),
    feld('f4', 'luecke', { text: 'Tom ___ a lion.', loesung: 'saw / has seen' }),
    feld('f5', 'gitter', { text: zeilen.join('\n'), loesung: 'Hund, Katze' })
  ] as GestaltetBlock['felder']
}
const domino: GestaltetBlock = {
  ...comic,
  id: 'g2',
  karten: true,
  felder: [feld('k1', 'text', { text: '1/2' }), feld('k2', 'text', { text: '0,5' })] as GestaltetBlock['felder']
}

describe('Gestaltete Felder', () => {
  it('Aufgabennummer nur mit Feldern zum Ausfüllen', () => {
    expect(istNummeriert(comic)).toBe(true)
    expect(istNummeriert(domino)).toBe(false)
    const nr = taskNumbersFor({ id: 's', label: '', blocks: [domino, comic, aufgabe] })
    expect([...nr]).toEqual([
      ['g1', 1],
      ['a1', 2]
    ])
  })

  it('Onlinetest: Lücke eindeutig, Sprechblase per KI, Wortgitter je Wort; gegebene Blase nicht', () => {
    expect(fehlt).toEqual([])
    const f = onlineFassungAusBloecke([comic], { materialHtml: () => '<div>Comic</div>', stil: '', nummern: new Map() })
    expect(f.aufgaben.map((a) => a.art)).toEqual(['material', 'open'])
    const a = f.aufgaben[1]
    expect(a.anweisung).toBe('Fill in the bubbles.')
    expect(a.eintraege.map((e) => e.felder[0].art)).toEqual(['langtext', 'text', 'gitter'])
    expect(f.loesungen['g1.f2']).toMatchObject({ art: 'ki', erwartung: 'I went to the zoo.' })
    expect(f.loesungen['g1.f4']).toEqual({ art: 'genau', werte: ['saw', 'has seen'] })
    expect(f.punkte).toBe(4)
    // Wortgitter: angetippte Zellen; ein Wort ganz markiert = ein Punkt
    const z = (f.loesungen['g1.f5.w0'] as { zellen: string[] }).zellen
    expect(feldAutomatisch(f.loesungen['g1.f5.w0'], z.join(';')).ok).toBe(true)
    expect(feldAutomatisch(f.loesungen['g1.f5.w0'], z.slice(1).join(';')).ok).toBe(false)
    const b = bewerte(f, { 'g1.f5': z.join(';'), 'g1.f4': 'saw', 'g1.f2': 'I was at the zoo.' })
    expect(b['g1.f5.w0'].status).toBe('richtig')
    expect(b['g1.f5.w1'].status).toBe('falsch')
    expect(b['g1.f4'].status).toBe('richtig')
    expect(b['g1.f2'].status).toBe('ki')
  })

  it('Karten ohne Felder: nur Material', () => {
    const f = onlineFassungAusBloecke([domino], { materialHtml: () => '<div>Domino</div>', stil: '', nummern: new Map() })
    expect(f.aufgaben.map((a) => a.art)).toEqual(['material'])
    expect(f.punkte).toBe(0)
  })
})
