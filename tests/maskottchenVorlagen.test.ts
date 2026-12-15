import { existsSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { newBlock } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import { defaultMeta } from '../src/renderer/src/modules/arbeitsblatt/model/defaults'
import { presetDesigns } from '../src/shared/design'
import type { TaskBlock, TextBlock, Worksheet } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { deckblattFigur, szenenAnfrage, szenenBildPrompt } from '../src/renderer/src/modules/arbeitsblatt/render/maskottchen'
import { useMaskottchen } from '../src/renderer/src/shared/maskottchenStore'
import { cleanBackground, hexToRgb, KEY_GREEN, type PixelData } from '../src/renderer/src/shared/imageCleanup'
import type { MaskottchenInfo } from '../src/shared/maskottchen'

/* Maskottchen nach Vorlage (15.12.2026): mitgelieferte Figuren, Szene je Material, Chromakey ohne grünen Rand */
const blatt = (bloecke: unknown[], meta: Record<string, unknown> = {}): Worksheet =>
  ({
    version: 1,
    meta: { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), title: 'Write a film review', topic: 'Film reviews', subjectLabel: 'Englisch', grade: 9, ...meta },
    design: presetDesigns()[0],
    outline: null,
    sheets: [{ id: 's', label: '', stars: 1, blocks: bloecke }],
    sources: [],
    createdAt: new Date().toISOString()
  } as unknown as Worksheet)

const figur = (id: string, extra: Partial<MaskottchenInfo> = {}): MaskottchenInfo => ({
  id,
  name: id,
  beschreibung: `Beschreibung ${id}`,
  quelle: 'ki',
  angelegt: '2026-12-15T00:00:00.000Z',
  vorlage: `data:image/png;base64,${id}`,
  posen: {},
  mitgeliefert: true,
  ...extra
})

describe('Mitgelieferte Figuren', () => {
  const root = join(__dirname, '..', 'resources', 'maskottchen')
  it('je Tier Lehrkraft, Schüler und Schülerin mit Vorlage und Angaben', () => {
    const ids = readdirSync(root).sort()
    const tiere = ['baer', 'eule', 'fuchs', 'igel', 'katze', 'pinguin']
    expect(ids).toEqual(tiere.flatMap((t) => ['lehrkraft', 'schueler', 'schuelerin'].map((r) => `${t}-${r}`)))
    for (const id of ids) {
      const meta = JSON.parse(readFileSync(join(root, id, 'figur.json'), 'utf8'))
      expect(meta).toMatchObject({ id, mitgeliefert: true, tier: id.split('-')[0], rolle: id.split('-')[1] })
      expect(meta.beschreibung.length).toBeGreaterThan(60)
      expect(existsSync(join(root, id, 'vorlage.png'))).toBe(true)
      // Klein genug für die Liste an Netzclients
      expect(readFileSync(join(root, id, 'vorlage.png')).length).toBeLessThan(200_000)
    }
  })
})

describe('Figur des Deckblatts', () => {
  useMaskottchen.setState({
    liste: [figur('fuchs-lehrkraft'), figur('fuchs-schuelerin'), figur('eule-schueler'), figur('meine', { mitgeliefert: undefined })],
    geladen: true
  })
  const meta = (m: Record<string, unknown>) => blatt([], m).meta

  it('Fuchs als Lehrkraft, wenn nichts gewählt und nichts gezeichnet ist', () => {
    expect(deckblattFigur(meta({}))?.id).toBe('fuchs-lehrkraft')
  })
  it('feste Rolle und anderes Tier', () => {
    expect(deckblattFigur(meta({ coverRolle: 'schuelerin' }))?.id).toBe('fuchs-schuelerin')
    expect(deckblattFigur(meta({ coverMascot: 'tier', coverAnimal: 'eule', coverRolle: 'schueler' }))?.id).toBe('eule-schueler')
  })
  it('„passend zum Material": die zuletzt gezeichnete Rolle, solange das Tier passt', () => {
    expect(deckblattFigur(meta({ coverGezeichnet: { figurId: 'fuchs-schuelerin', szene: '' } }))?.id).toBe('fuchs-schuelerin')
    expect(deckblattFigur(meta({ coverMascot: 'tier', coverAnimal: 'eule', coverGezeichnet: { figurId: 'fuchs-schuelerin', szene: '' } }))).toBeUndefined()
  })
  it('eigene Figur', () => {
    expect(deckblattFigur(meta({ coverMascot: 'figur', coverFigurId: 'meine' }))?.id).toBe('meine')
  })
})

describe('Szene zum Material', () => {
  const text = { ...(newBlock('text') as TextBlock), title: 'M1 **Review** of a film' }
  const aufgabe = { ...(newBlock('task') as TaskBlock), instruction: 'Write a review of your favourite film.' }
  it('liest Titel, Thema, Materialien und Aufgaben', () => {
    const req = szenenAnfrage(blatt([text, aufgabe]), true)
    expect(req.user).toContain('Write a film review')
    expect(req.user).toContain('M1 Review of a film')
    expect(req.user).toContain('Write a review of your favourite film.')
    expect(req.system).toContain('Wähle die Rolle')
    expect(req.sparsam).toBe(true)
  })
  it('vorgegebene Rolle bleibt', () => {
    expect(szenenAnfrage(blatt([]), false).system).toContain('Rolle ist vorgegeben')
  })
  it('Bildauftrag: dieselbe Figur wie die Vorlage, auf Neongrün, ohne Text', () => {
    const p = szenenBildPrompt(figur('fuchs-lehrkraft'), 'Der Fuchs hält eine Filmklappe.')
    expect(p).toContain('Beschreibung fuchs-lehrkraft')
    expect(p).toContain('Filmklappe')
    expect(p).toContain(KEY_GREEN)
    expect(p).toContain('Ohne Text')
  })
})

describe('Neongrün ohne grünen Rand', () => {
  /** Grünes Feld mit weißem Rahmen und rotem Motiv (Befund 15.12.2026: blieb stehen) */
  const bild = (): PixelData => {
    const n = 60
    const data = new Uint8ClampedArray(n * n * 4)
    const gruen = hexToRgb(KEY_GREEN)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const rahmen = x < 6 || y < 6 || x >= n - 6 || y >= n - 6
        const motiv = x > 25 && x < 35 && y > 25 && y < 35
        data.set([...(rahmen ? [255, 255, 255] : motiv ? [220, 40, 30] : gruen), 255], (y * n + x) * 4)
      }
    return { data, width: n, height: n }
  }
  const alpha = (d: PixelData, x: number, y: number): number => d.data[(y * d.width + x) * 4 + 3]

  it('nimmt das Grün trotzdem heraus, Rahmen und Motiv bleiben', () => {
    const d = bild()
    expect(cleanBackground(d)).toBe('chroma')
    expect(alpha(d, 15, 15)).toBe(0)
    expect(alpha(d, 30, 30)).toBe(255)
    expect(alpha(d, 2, 2)).toBe(255)
  })
  it('Laubgrün in einem Foto bleibt', () => {
    const d = bild()
    for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 1] === hexToRgb(KEY_GREEN)[1] && d.data[i] === 0) d.data.set([60, 120, 50], i)
    expect(cleanBackground(d)).toBe('none')
  })
})
