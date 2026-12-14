// „Eigener Baustein mit KI …" (14.12.2026, Etappe 1): Wunsch → Rückfragen (nur erste Runde) → Bausteine; Nachbessern
import { describe, expect, it } from 'vitest'
import { EIGENER_MAX, eigenerBaustein } from '../src/renderer/src/modules/arbeitsblatt/generation/generate'
import { defaultMeta } from '../src/renderer/src/modules/arbeitsblatt/model/defaults'
import { newBlock } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import type { Sheet, TaskBlock, TextBlock, Worksheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { profileFromMeta } from '../src/renderer/src/modules/arbeitsblatt/render/SheetPages'

const meta = { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), subjectId: 'mathematik', grade: 6, topic: 'Brüche und Dezimalzahlen' }
const text = { ...(newBlock('text') as TextBlock), title: 'Einstieg', body: 'Brüche lassen sich als Dezimalzahl schreiben.' } as WsBlock
const ende = { ...(newBlock('task') as TaskBlock), instruction: '**Berechne** 1/4 + 0,5.', solution: '0,75' } as WsBlock
const sheet: Sheet = { id: 's', label: 'A', blocks: [text, ende] }
const ws = { meta, sheets: [sheet], sources: [] } as unknown as Worksheet
const profile = profileFromMeta(meta)

const tabelle = {
  type: 'task',
  instruction: '**Ordne** jedem Bruch die passende Dezimalzahl zu.',
  answer: { kind: 'matching', left: ['1/2', '1/4', '3/4'], right: ['0,5', '0,25', '0,75'] },
  parts: [],
  solution: '1/2 = 0,5; 1/4 = 0,25; 3/4 = 0,75'
}
const merke = { type: 'infoBox', title: 'Merke', body: 'Zähler durch Nenner teilen.', variant: 'merke' }

describe('eigenerBaustein', () => {
  it('stellt in der ersten Runde Rückfragen und liefert dann keine Bausteine', async () => {
    const anfragen: { user: string; schemaName: string }[] = []
    const ai = (async (req: { user: string; schemaName: string }) => {
      anfragen.push(req)
      return {
        rueckfragen: [
          { frage: 'Wie viele Karten?', optionen: ['8', '12', '16'] },
          { frage: 'Mit Lösung?', optionen: ['ja', 'nein'] },
          { frage: 'dritte', optionen: [] }
        ],
        hinweis: '',
        bausteine: []
      }
    }) as never
    const e = await eigenerBaustein(ws, sheet, { wunsch: 'Domino', nebenId: text.id, versatz: 1 }, profile, ai)
    expect(e.rueckfragen).toHaveLength(2)
    expect(e.bausteine).toEqual([])
    expect(anfragen).toHaveLength(1)
    expect(anfragen[0].schemaName).toBe('eigener_baustein')
    expect(anfragen[0].user).toContain('Domino')
    expect(anfragen[0].user).toMatch(/höchstens zwei kurze Rückfragen/)
    expect(anfragen[0].user).toContain('Davor steht')
  })

  it('nach den Antworten: keine Rückfragen mehr, mehrere Bausteine mit neuen Kennungen, ohne Punkte', async () => {
    let user = ''
    const ai = (async (req: { user: string }) => {
      user = req.user
      return {
        rueckfragen: [{ frage: 'Noch was?', optionen: ['a'] }],
        hinweis: 'Domino als Zuordnung angenähert.',
        bausteine: [merke, { ...tabelle, points: 5 }]
      }
    }) as never
    const e = await eigenerBaustein(
      ws,
      sheet,
      { wunsch: 'Domino', nebenId: text.id, versatz: 1, antworten: [{ frage: 'Wie viele Karten?', antwort: '12' }] },
      profile,
      ai
    )
    expect(user).toMatch(/Wie viele Karten\? → 12/)
    expect(user).toMatch(/Keine Rückfragen mehr/)
    expect(e.rueckfragen).toEqual([])
    expect(e.hinweis).toContain('angenähert')
    expect(e.bausteine.map((b) => b.type)).toEqual(['infoBox', 'task'])
    expect(new Set(e.bausteine.map((b) => b.id)).size).toBe(2)
    expect(e.bausteine.some((b) => b.id === text.id || b.id === ende.id)).toBe(false)
    expect((e.bausteine[1] as TaskBlock).points).toBe(0)
  })

  it(`höchstens ${EIGENER_MAX} Bausteine; leere Antwort wird einmal nachgefordert`, async () => {
    let n = 0
    const ai = (async () =>
      n++ === 0 ? { rueckfragen: [], hinweis: '', bausteine: [] } : { rueckfragen: [], hinweis: '', bausteine: Array(7).fill(merke) }) as never
    const e = await eigenerBaustein(ws, sheet, { wunsch: 'Merkkästen', nebenId: ende.id, versatz: 0 }, profile, ai)
    expect(n).toBe(2)
    expect(e.bausteine).toHaveLength(EIGENER_MAX)
  })

  it('Nachbessern nennt den bisherigen Vorschlag und die Änderung', async () => {
    let user = ''
    const ai = (async (req: { user: string }) => ((user = req.user), { rueckfragen: [], hinweis: '', bausteine: [tabelle] })) as never
    const vorher = (await eigenerBaustein(ws, sheet, { wunsch: 'Zuordnung', nebenId: text.id, versatz: 1 }, profile, ai)).bausteine
    await eigenerBaustein(ws, sheet, { wunsch: 'Zuordnung', nebenId: text.id, versatz: 1, vorher, aenderung: 'nur zwei Paare' }, profile, ai)
    expect(user).toMatch(/Bisheriger Vorschlag/)
    expect(user).toMatch(/nur zwei Paare/)
    expect(user).toMatch(/Keine Rückfragen mehr/)
  })

  it('ohne jeden Baustein: verständlicher Fehler', async () => {
    const ai = (async () => ({ rueckfragen: [], hinweis: '', bausteine: [] })) as never
    await expect(
      eigenerBaustein(ws, sheet, { wunsch: 'x', nebenId: text.id, versatz: 1, antworten: [{ frage: 'a', antwort: 'b' }] }, profile, ai)
    ).rejects.toThrow(/keinen Baustein/)
  })
})
