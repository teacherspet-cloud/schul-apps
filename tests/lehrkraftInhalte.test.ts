import { describe, expect, it } from 'vitest'
import { hilfekartenTitel, hilfenZuordnung } from '../src/renderer/src/modules/arbeitsblatt/didactics/aufgabenVerweise'
import { ohneVerwaisteHilfekarten } from '../src/renderer/src/modules/arbeitsblatt/generation/generate'
import { fehltMustertext, mustertexteNachholen } from '../src/renderer/src/modules/arbeitsblatt/generation/mustertext'
import { BLATT_WUNSCH } from '../src/renderer/src/modules/arbeitsblatt/generation/tafelbildApp'
import type { Worksheet, WsBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const aufgabe = (id: string, extra: Record<string, unknown> = {}): WsBlock =>
  ({ id, type: 'task', instruction: 'Write a review.', answer: { kind: 'lines', count: 10 }, parts: [], ...extra } as unknown as WsBlock)
const karten = (id: string, title = 'Hilfekarten zu Aufgabe'): WsBlock =>
  ({ id, type: 'scaffold', variant: 'hilfekarten', title, items: ['a'] } as unknown as WsBlock)
const merke = (id: string): WsBlock => ({ id, type: 'infoBox', variant: 'merke', title: 'Film music', body: '' } as unknown as WsBlock)

describe('Hilfekarten (16.12.2026)', () => {
  it('Titel ohne Nummer bekommt die Nummer der Aufgabe', () => {
    expect(hilfekartenTitel('Hilfekarten zu Aufgabe', 2)).toBe('Hilfekarten zu Aufgabe 2')
    expect(hilfekartenTitel('Hilfekarten', 3)).toBe('Hilfekarten zu Aufgabe 3')
    expect(hilfekartenTitel('Hilfekarten zu Aufgabe 4', 2)).toBe('Hilfekarten zu Aufgabe 4')
    expect(hilfekartenTitel('Tipps zur Filmmusik', 2)).toBe('Tipps zur Filmmusik')
    expect(hilfekartenTitel('Hilfekarten zu Aufgabe', undefined)).toBe('Hilfekarten zu Aufgabe')
  })

  it('Zuordnung: Karten hinter Aufgabe 2 gehören zu Aufgabe 2', () => {
    const z = hilfenZuordnung({ blocks: [aufgabe('a1'), aufgabe('a2'), karten('k')] })
    expect(z.get('k')).toBe(2)
  })

  it('Eigener Baustein: Karten ohne Aufgabe fallen weg, mit Aufgabe oder Wunsch bleiben sie', () => {
    const neu = [merke('m'), karten('k')]
    expect(ohneVerwaisteHilfekarten(neu, [merke('x'), undefined], 'Erkläre Filmmusik').map((b) => b.id)).toEqual(['m'])
    expect(ohneVerwaisteHilfekarten(neu, [aufgabe('a'), undefined], 'Erkläre Filmmusik')).toHaveLength(2)
    expect(ohneVerwaisteHilfekarten(neu, [undefined, undefined], 'Hilfekarten zur Aufgabe 3')).toHaveLength(2)
    expect(ohneVerwaisteHilfekarten([aufgabe('a'), karten('k')], [], 'x')).toHaveLength(2)
  })
})

describe('Mustertext nachholen (16.12.2026)', () => {
  const brief = {
    situation: '',
    audience: 'students',
    textType: 'review',
    purpose: '',
    words: 140,
    points: ['plot'],
    notes: [],
    form: [],
    criteria: [],
    expected: [],
    model: ''
  }
  it('erkennt Schreibaufgaben ohne Mustertext', () => {
    expect(fehltMustertext(aufgabe('a', { skill: 'writing', brief }))).toBe(true)
    expect(fehltMustertext(aufgabe('a', { skill: 'writing', brief: { ...brief, model: 'Text' } }))).toBe(false)
    expect(fehltMustertext(aufgabe('a', { brief }))).toBe(false)
    expect(fehltMustertext(aufgabe('a', { skill: 'writing' }))).toBe(false)
  })

  it('setzt den Text der KI ein und lässt das Blatt bei Fehlern, wie es ist', async () => {
    const ws = {
      meta: { subjectLabel: 'Englisch', grade: 9, cefrLevel: 'B1' },
      sheets: [{ id: 's', blocks: [aufgabe('a', { skill: 'writing', brief })] }]
    } as unknown as Worksheet
    const n = await mustertexteNachholen(ws, (async () => ({ model: 'A great film.' })) as never)
    expect(n).toBe(1)
    expect((ws.sheets[0].blocks[0] as { brief: { model: string } }).brief.model).toBe('A great film.')
    const ws2 = { ...ws, sheets: [{ id: 's', blocks: [aufgabe('a', { skill: 'writing', brief })] }] } as unknown as Worksheet
    expect(await mustertexteNachholen(ws2, (async () => Promise.reject(new Error('x'))) as never)).toBe(0)
  })
})

describe('Tafelbild zum Blatt (16.12.2026)', () => {
  it('verlangt echte Aufgabennummern, alle Aufgaben und echte Phasen', () => {
    expect(BLATT_WUNSCH).toContain('nicht pauschal A1')
    expect(BLATT_WUNSCH).toContain('Aufbau der Textsorte')
    expect(BLATT_WUNSCH).toContain('nicht jeder Schritt „Sicherung"')
  })
})

describe('eduki: KI-Tool beim Namen (16.12.2026)', () => {
  it('nennt das Produkt statt des Anbieters', async () => {
    const { kiWerkzeug } = await import('../src/shared/kiKennzeichnung')
    expect(kiWerkzeug({ anbieter: 'OpenAI' })).toBe('ChatGPT')
    expect(kiWerkzeug({ anbieter: 'Anthropic' })).toBe('Claude')
    expect(kiWerkzeug({ anbieter: 'Google' })).toBe('Gemini')
    expect(kiWerkzeug({ anbieter: 'Mistral' })).toBe('Mistral')
  })
})
