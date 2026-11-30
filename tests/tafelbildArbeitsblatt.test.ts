import { describe, expect, it } from 'vitest'
import { BLATT_WUNSCH, tafelbildMetaFuer, verknuepftesTafelbild } from '../src/renderer/src/modules/arbeitsblatt/generation/tafelbildApp'
import { leeresTafelbild } from '../src/renderer/src/modules/tafelbild/model'
import { inhaltAus } from '../src/renderer/src/modules/tafelbild/prompt'
import type { BoardPlan, Worksheet } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const blatt = (n: number): Worksheet =>
  ({
    meta: {
      title: 'Cars in the Lion City',
      topic: 'Verkehr in Singapur',
      subjectId: 'englisch',
      subjectLabel: 'Englisch',
      grade: 11,
      stateId: 'NI',
      schoolTypeId: 'gymnasium',
      schoolTypeName: 'Gymnasium',
      learningGoals: 'Das COE-System erklären'
    },
    outline: { learningGoals: ['Übertragbarkeit beurteilen'] },
    sheets: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, label: String(i + 1), blocks: [] }))
  }) as unknown as Worksheet

describe('Tafelbild zum Arbeitsblatt wie in der Tafelbild-App (28.11.2026)', () => {
  it('Einstellungen aus dem Blatt: Fach, Ziele, Material, Wunsch, Formate der App', () => {
    const m = tafelbildMetaFuer(blatt(2), 'als Gegenüberstellung')
    expect(m.subjectId).toBe('englisch')
    expect(m.grade).toBe(11)
    expect(m.thema).toBe('Verkehr in Singapur')
    expect(m.lernziel).toContain('COE-System')
    expect(m.lernziel).toContain('Übertragbarkeit')
    expect(m.appMaterial).toHaveLength(2)
    expect(m.varianten.niveaus).toBe(true)
    expect(m.wuensche.startsWith(BLATT_WUNSCH)).toBe(true)
    expect(m.wuensche).toContain('als Gegenüberstellung')
    expect(m.formate).toEqual(['klapptafel', 'whiteboard', 'flipchart', 'heft'])
  })
  it('Herkunft je Kasten und erwartete Beiträge werden übernommen', () => {
    const i = inhaltAus(
      {
        titel: 'Was lernen wir von Singapur?',
        struktur: 'netz',
        knoten: [
          { id: 'k1', titel: 'COE', punkte: ['10 Jahre'], rolle: 'zentrum', farbe: 'grund', ausAufgaben: 'A1' },
          { id: 'k2', titel: 'Deutschland', punkte: ['Land braucht Autos'], rolle: 'aspekt', farbe: 'grund', ausAufgaben: '' }
        ],
        schritte: [{ nr: 1, phase: 'Einstieg', impuls: 'Erkläre …', erwartet: 'Zertifikat nötig' }]
      },
      leeresTafelbild().meta
    )
    expect(i.knoten.find((k) => k.id === 'k1')?.ausAufgaben).toBe('A1')
    expect(i.knoten.find((k) => k.id === 'k2')?.ausAufgaben).toBeUndefined()
    expect(i.schritte[0].erwartet).toBe('Zertifikat nötig')
  })
  it('Verknüpftes Tafelbild finden', () => {
    const b = (id?: string): BoardPlan => ({ title: '', layout: 'flow', sections: [], conclusion: '', steps: [], ...(id ? { bild: { dataUrl: 'data:', tafelbildId: id, format: 'heft', seitenverhaeltnis: 0.7 } } : {}) })
    expect(verknuepftesTafelbild([b(), b('tb1')])).toBe('tb1')
    expect(verknuepftesTafelbild([b()])).toBeUndefined()
  })
})
