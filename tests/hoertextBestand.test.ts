import { describe, expect, it } from 'vitest'
import {
  aufnahmeEntfernen,
  aufnahmeZurueck,
  findeHoertext,
  hoertextBloecke,
  hoertexteAusDokument,
  nutzungenJeDatei,
  passtHoertext,
  setzeHoertext
} from '../src/shared/hoertextBestand'
import { textSchluessel } from '../src/shared/vertonung'

const hoertext = (id: string, datei = '', mehr: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  type: 'audio',
  title: `Hörtext ${id}`,
  textType: 'Interview',
  transcript: 'Anna: Hello Tom!\nTom: Hi Anna, how are you?',
  speakers: [],
  plays: 2,
  beforeListening: '',
  seconds: 40,
  ...(datei ? { audio: { fileName: datei, sekunden: 42.4, zeitmarken: [0, 2.1], skript: textSchluessel('Anna: Hello Tom!\nTom: Hi Anna, how are you?') } } : {}),
  ...mehr
})

const blatt = (bloecke: unknown[]): Record<string, unknown> => ({
  id: 'ws1',
  name: 'Mein Blatt',
  updatedAt: '2026-12-10T08:00:00.000Z',
  payload: { meta: { subjectLabel: 'Englisch', subjectId: 'englisch', grade: 6, cefrLevel: 'A2' }, sheets: [{ id: 's1', blocks: bloecke }] }
})

// Klassenarbeit mit zwei Fassungen: derselbe Hörtext steht in beiden
const arbeit = (): Record<string, unknown> => ({
  id: 'ka1',
  name: 'KA 1',
  updatedAt: '2026-12-09T08:00:00.000Z',
  payload: {
    meta: { subjectLabel: 'Englisch', grade: 8 },
    parts: [{ blocks: [hoertext('h1', 'h1.mp3'), { id: 't1', type: 'task' }], weitereFassungen: [[hoertext('h1', 'h1.mp3'), { id: 't2', type: 'task' }]] }]
  }
})

describe('Hörtext-App: Bestand (10.12.2026)', () => {
  it('findet Hörtexte in Arbeitsblatt und Klassenarbeit (jede Fassung zählt)', () => {
    const ws = hoertexteAusDokument('arbeitsblatt', blatt([hoertext('a', 'a.mp3'), { id: 'x', type: 'task' }, hoertext('b')]))
    expect(ws.map((e) => e.blockId)).toEqual(['a', 'b'])
    expect(ws[0]).toMatchObject({ fach: 'Englisch', jahrgang: 6, niveau: 'A2', datei: 'a.mp3', sekunden: 42, sprecher: ['Anna', 'Tom'], aufnahmePasst: true })
    expect(ws[1].datei).toBe('')
    const ka = hoertexteAusDokument('klassenarbeit', arbeit())
    expect(ka).toHaveLength(1)
    expect(ka[0].fassungen).toBe(2)
  })

  it('erkennt ein nach dem Vertonen geändertes Skript', () => {
    const e = hoertexteAusDokument('arbeitsblatt', blatt([hoertext('a', 'a.mp3', { transcript: 'Anna: Goodbye!' })]))[0]
    expect(e.aufnahmePasst).toBe(false)
    const original = hoertexteAusDokument('arbeitsblatt', blatt([hoertext('a', 'a.mp3', { transcript: 'Anna: Goodbye!', origin: 'archiv' })]))[0]
    expect(original.aufnahmePasst).toBe(true)
  })

  it('setzt einen bearbeiteten Hörtext in jede Fassung – als eigene Kopie', () => {
    const p = arbeit().payload
    const neu = { ...hoertext('h1', 'h1.mp3'), transcript: 'Anna: Neu.' }
    expect(setzeHoertext(p, neu)).toBe(2)
    const alle = hoertextBloecke(p)
    expect(alle.every((b) => b.transcript === 'Anna: Neu.')).toBe(true)
    expect(alle[0]).not.toBe(alle[1])
    expect(findeHoertext(p, 'h1')?.transcript).toBe('Anna: Neu.')
  })

  it('Aufnahme löschen: Ton weg, Skript bleibt; Wiederherstellen bringt Zeitmarken zurück', () => {
    const p = arbeit().payload
    const jetzt = new Date('2026-12-10T09:00:00.000Z')
    expect(aufnahmeEntfernen(p, 'h1.mp3', jetzt)).toBe(2)
    const b = findeHoertext(p, 'h1')!
    expect(b.audio).toBeUndefined()
    expect(b.transcript).toContain('Hello Tom')
    const e = hoertexteAusDokument('klassenarbeit', { id: 'ka1', name: 'KA', payload: p }, jetzt.getTime() + 1000)[0]
    expect(e.imKorb?.datei).toBe('h1.mp3')
    expect(e.imKorb?.bis.startsWith('2027-01-09')).toBe(true)
    expect(aufnahmeZurueck(p, 'h1.mp3')).toBe(2)
    const z = findeHoertext(p, 'h1')!
    expect(z.audio).toMatchObject({ fileName: 'h1.mp3', zeitmarken: [0, 2.1] })
    expect(z.aufnahmeImKorb).toBeUndefined()
  })

  it('nach 30 Tagen zeigt der Eintrag keinen Papierkorb mehr', () => {
    const p = arbeit().payload
    aufnahmeEntfernen(p, 'h1.mp3', new Date('2026-11-01T00:00:00.000Z'))
    const e = hoertexteAusDokument('klassenarbeit', { id: 'ka1', name: 'KA', payload: p }, new Date('2026-12-10T00:00:00.000Z').getTime())[0]
    expect(e.imKorb).toBeNull()
  })

  it('andere Aufnahmen bleiben unberührt', () => {
    const p = blatt([hoertext('a', 'a.mp3'), hoertext('b', 'b.mp3')]).payload
    expect(aufnahmeEntfernen(p, 'a.mp3')).toBe(1)
    expect(findeHoertext(p, 'b')?.audio).toBeTruthy()
  })

  it('zählt Materialien, die dieselbe Aufnahme teilen (Kopien)', () => {
    const a = hoertexteAusDokument('arbeitsblatt', blatt([hoertext('a', 'gleich.mp3')]))
    const b = hoertexteAusDokument('arbeitsblatt', { ...blatt([hoertext('a', 'gleich.mp3')]), id: 'ws2', name: 'Kopie' })
    expect(nutzungenJeDatei([...a, ...b]).get('gleich.mp3')).toHaveLength(2)
  })

  it('Suche: Wörter in beliebiger Reihenfolge, Umlaute egal, auch im Skript', () => {
    const e = hoertexteAusDokument('arbeitsblatt', blatt([hoertext('a', 'a.mp3', { title: 'Im Café' })]))[0]
    expect(passtHoertext(e, 'cafe interview')).toBe(true)
    expect(passtHoertext(e, 'tom englisch')).toBe(true)
    expect(passtHoertext(e, 'französisch')).toBe(false)
  })
})
