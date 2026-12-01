// Befund „Gradnetz der Erde" (01.12.2026): Globus ohne hervorgehobenen Äquator/Nullmeridian, Aufgabe „Benenne die drei
// markierten Linien" ohne Markierungen bei sechs Begriffen. Ursachen: Bildprüfung kannte die Begriffe nicht, Punkte
// entstanden vor der Bildwahl, die Anzahl in der Anweisung stimmte nicht.
import { describe, expect, it } from 'vitest'
import type { OnlineImageHit, StructuredRequest } from '@shared/types'
import type { ImageServices } from '../src/renderer/src/shared/imageChoice'
import { anzahlAnpassen, gradnetzBild, gradnetzStelle, istGradnetzSchema } from '../src/renderer/src/modules/arbeitsblatt/generation/gradnetz'
import { beschriftungsAnforderung, completeWorksheetImages, verorteBegriffe } from '../src/renderer/src/modules/arbeitsblatt/generation/worksheetImages'
import { defaultMeta } from '../src/renderer/src/modules/arbeitsblatt/model/defaults'
import { emptyAnswer } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import type { ImageBlock, TaskBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const BEGRIFFE = ['Nordpol', 'Südpol', 'Äquator', 'Nullmeridian', 'Breitenkreis', 'Längenhalbkreis']
const meta = { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), subjectId: 'erdkunde', subjectLabel: 'Erdkunde', topic: 'Gradnetz', grade: 5 } as WorksheetMeta
const globus = (): ImageBlock => ({
  id: 'g1',
  type: 'image',
  ref: 'globus',
  caption: 'Gradnetz der Erde (Schema)',
  description: 'Schematische Zeichnung eines Globus mit Gradnetz. Waagerechte Kreislinien und gebogene Linien von Pol zu Pol.',
  search: 'globe latitude longitude graticule',
  widthPercent: 100
})
const aufgabe = (): TaskBlock =>
  ({
    id: 't1',
    type: 'task',
    instruction: '**Benenne** in M{globus} die drei markierten Linien und Punkte mit den passenden Fachbegriffen aus M{gradnetz}.',
    operator: 'benennen',
    parts: [],
    answer: { ...emptyAnswer('labels'), count: 3, labels: [...BEGRIFFE] },
    solution: ''
  }) as unknown as TaskBlock

describe('Gradnetz-Schema', () => {
  it('erkennt das Globus-Schema, nicht den Kartenausschnitt', () => {
    expect(istGradnetzSchema(globus())).toBe(true)
    expect(istGradnetzSchema({ caption: 'Gradnetz-Ausschnitt des Nordatlantiks', description: 'Gitter mit Breitenkreisen und Meridianen', search: '' })).toBe(false)
    expect(istGradnetzSchema({ caption: 'Hafen von Hamburg', description: 'Foto', search: 'harbour' })).toBe(false)
  })
  it('zeigt jeden Begriff genau auf der gemeinten Linie', () => {
    const aeq = gradnetzStelle('Äquator')!
    const null0 = gradnetzStelle('Nullmeridian')!
    expect(aeq.y).toBe(200) // Mitte: der Äquator ist die waagerechte Mittellinie
    expect(null0.x).toBe(200) // der Nullmeridian die senkrechte
    expect(gradnetzStelle('Nordpol')!.y).toBeLessThan(gradnetzStelle('Südpol')!.y)
    const bild = gradnetzBild(BEGRIFFE)
    expect(bild.fehlend).toEqual([])
    expect(bild.labels.every((l) => l.blank)).toBe(true)
    expect(atob(bild.dataUrl.split(',')[1])).toContain('#c81e1e') // Äquator hervorgehoben
  })
  it('Anzahl in der Anweisung folgt den Begriffen', () => {
    expect(anzahlAnpassen('Benenne die drei markierten Linien und Punkte.', 6)).toBe('Benenne die sechs markierten Linien und Punkte.')
    expect(anzahlAnpassen('Beschrifte die drei leeren Linien in M{globus}.', 6)).toBe('Beschrifte die sechs leeren Linien in M{globus}.')
    expect(anzahlAnpassen('Nenne drei Gründe.', 6)).toBe('Nenne drei Gründe.')
  })
  it('Blatt: Schema gezeichnet, Begriffe als Linien am Bild, Aufgabe ohne eigene Nummern und mit richtiger Anzahl', async () => {
    const b = globus()
    const t = aufgabe()
    const services: ImageServices = {
      searchOpenMoji: async () => [],
      openMojiPng: async () => '',
      search: async () => [] as OnlineImageHit[],
      fetchImage: async (u) => u,
      normalize: async (d) => d
    }
    const ai = async <T,>(): Promise<T> => ({ choices: [] }) as T
    const stats = await completeWorksheetImages([b, t], meta, { ai, services, variants: (q) => [q] })
    expect(stats.gezeichnet).toBe(1)
    expect(b.image?.source).toBe('own')
    expect(b.labels?.map((l) => l.text)).toEqual(BEGRIFFE)
    expect(t.answer.kind).toBe('none')
    expect(t.instruction).toContain('sechs markierten Linien')
    expect(t.instruction).toContain('(Linien an M{globus})')
  })
})

describe('Bilder für Beschriftungsaufgaben (alle Fächer)', () => {
  it('die Bildprüfung kennt die zu benennenden Teile', () => {
    expect(beschriftungsAnforderung(['Äquator', 'Nullmeridian'])).toMatch(/Äquator, Nullmeridian.*eindeutig.*ungeeignet/)
    expect(beschriftungsAnforderung([])).toBe('')
  })
  it('Punkte am gewählten Bild: nur eindeutige Stellen', async () => {
    let gesehen: StructuredRequest | null = null
    const ai = async <T,>(req: StructuredRequest): Promise<T> => {
      gesehen = req
      return {
        stellen: [
          { begriff: 'Äquator', eindeutig: true, x: 70, y: 50 },
          { begriff: 'Nullmeridian', eindeutig: false, x: 50, y: 30 },
          { begriff: 'Erfunden', eindeutig: true, x: 1, y: 1 }
        ]
      } as T
    }
    const m = await verorteBegriffe('data:image/png;base64,AAA', ['Äquator', 'Nullmeridian'], ai)
    expect(gesehen!.images).toEqual(['data:image/png;base64,AAA'])
    expect([...m.keys()]).toEqual(['Äquator'])
  })
})
