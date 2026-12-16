import { describe, expect, it } from 'vitest'
import { newBlock } from '../src/renderer/src/modules/arbeitsblatt/model/factory'
import { defaultMeta } from '../src/renderer/src/modules/arbeitsblatt/model/defaults'
import { geltenderKopfStil, normalizeDesign, presetDesigns } from '../src/shared/design'
import type { ImageBlock, TextBlock, Worksheet } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { quellenAnhang } from '../src/renderer/src/modules/arbeitsblatt/render/quellenAnhang'
import { edukiPruefung, edukiSteckbrief, realistischesKiBild } from '../src/renderer/src/modules/arbeitsblatt/render/eduki'
import { akzentFarbe, akzentSchrift } from '../src/renderer/src/shared/fachfarben'
import { deckblattKurztext } from '../src/renderer/src/modules/arbeitsblatt/render/coverDesigns'
import { edukiFuer } from '../src/server/eduki'

/* eduki-Funktionen, neue Köpfe und Deckblätter (15.12.2026) */
const blatt = (bloecke: unknown[], meta: Record<string, unknown> = {}): Worksheet =>
  ({
    version: 1,
    meta: { ...defaultMeta('NI', 'gymnasium', 'Gymnasium'), title: 'Write a film review', subjectLabel: 'Englisch', grade: 9, quellenanhang: true, ...meta },
    design: presetDesigns()[0],
    outline: null,
    sheets: [{ id: 's', label: '', stars: 1, blocks: bloecke }],
    sources: [],
    createdAt: new Date().toISOString()
  } as unknown as Worksheet)

const bild = (image: Record<string, unknown>): ImageBlock => ({
  ...(newBlock('image') as ImageBlock),
  id: 'b',
  image: { dataUrl: 'data:image/png;base64,AA', ...image } as never
})

describe('eduki-Prüfung', () => {
  it('NC-Lizenz ist ein Fehler, Netzbild ohne Lizenz eine Warnung, Schulbuchtext ein Fehler', () => {
    const nc = bild({ source: 'openverse', citation: { license: 'CC BY-NC 4.0' } })
    const ohne = { ...bild({ source: 'wikimedia' }), id: 'c' }
    const buch = { ...(newBlock('text') as TextBlock), id: 't', title: 'Text', source: 'Green Line 5, Klett 2019, S. 12' }
    const b = edukiPruefung(blatt([nc, ohne, buch]), 'TeachersPet')
    expect(b.find((x) => x.blockId === 'b')?.stufe).toBe('fehler')
    expect(b.find((x) => x.blockId === 'c')?.stufe).toBe('warnung')
    expect(b.find((x) => x.blockId === 't')?.stufe).toBe('fehler')
  })
  it('ohne Quellenverzeichnis ein Fehler, ohne Namen eine Warnung', () => {
    const b = edukiPruefung(blatt([], { quellenanhang: false }), '')
    expect(b.some((x) => x.stufe === 'fehler' && x.text.includes('Quellenverzeichnis'))).toBe(true)
    expect(b.some((x) => x.stufe === 'warnung' && x.text.includes('Namen'))).toBe(true)
  })
})

describe('KI-Bilder kennzeichnen', () => {
  it('nur realistisch wirkende KI-Bilder', () => {
    expect(realistischesKiBild({ dataUrl: '', source: 'ai', aiPrompt: 'Photorealistic portrait of an astronaut man' })).toBe(true)
    expect(realistischesKiBild({ dataUrl: '', source: 'ai', aiPrompt: 'Flat vector illustration of a film clapper' })).toBe(false)
    expect(realistischesKiBild({ dataUrl: '', source: 'own' })).toBe(false)
  })
})

describe('Quellenverzeichnis im eduki-Modus', () => {
  it('Urhebervermerk mit Namen, Nutzungshinweis nach eduki, Werkzeuge, Deckblatt-Figur, KI-Texte ehrlich benannt', () => {
    const text = { ...(newBlock('text') as TextBlock), id: 't', title: 'Review', source: '' }
    const ws = blatt([text], { eduki: { autor: 'TeachersPet' }, coverPage: true, coverImage: 'data:x', ki: { anbieter: 'X', modell: 'Y', am: '2026-12-15' } })
    const a = quellenAnhang(ws, ws.sheets[0], 'Gymnasium Musterstadt', new Date('2026-12-15'))
    const hinweis = a.find((x) => x.titel === 'Nutzungshinweis')!.zeilen[0]
    expect(hinweis.label).toBe('© 2026 TeachersPet')
    expect(hinweis.text).toContain('eduki')
    expect(hinweis.text).not.toContain('kommerzielle Nutzung')
    expect(a.some((x) => x.titel === 'Werkzeuge')).toBe(true)
    expect(a.find((x) => x.titel === 'Bilder')!.zeilen.some((z) => z.label.startsWith('Deckblatt'))).toBe(true)
    expect(a.find((x) => x.titel === 'Texte')!.zeilen[0].text).toBe('Selbst erstellt mit X, redaktionell bearbeitet')
  })
})

describe('Steckbrief', () => {
  it('höchstens zwei Klassenstufen, Fach, Titel', () => {
    const s = edukiSteckbrief(blatt([]))
    expect(s.klassenstufen).toBe('9–10')
    expect(s.fach).toBe('Englisch')
    expect(s.titel).toBe('Write a film review')
  })
})

describe('Freischaltung', () => {
  it('nur das eingetragene Konto', () => {
    expect(edukiFuer('9c33542bd1e6434b9496')?.vorschlag).toBe('TeachersPet')
    expect(edukiFuer('jemand-anderes')).toBeNull()
  })
})

describe('Köpfe und Deckblätter', () => {
  it('Kopfstil: Blatt vor Vorlage, ohne Angabe Band; Einfach-Vorlagen „klar"', () => {
    const d = presetDesigns()[0]
    expect(geltenderKopfStil({ ...d, header: { ...d.header, stil: undefined } })).toBe('band')
    expect(geltenderKopfStil(d, 'reiter')).toBe('reiter')
    expect(normalizeDesign({ ...presetDesigns().find((p) => p.id === 'preset-schlicht')!, header: { ...d.header, stil: undefined } }).header.stil).toBe('klar')
  })
  it('Akzentfarbe hebt sich ab, Akzentschrift ist auf Weiß lesbar', () => {
    expect(akzentFarbe('#1f4e8c')).not.toBe('#1f4e8c')
    const hex = akzentSchrift(akzentFarbe('#1f4e8c')).replace('#', '')
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThanOrEqual(4.5)
  })
  it('Kurztext: eigener Satz, sonst das Lernziel; geleert bleibt leer', () => {
    expect(deckblattKurztext({ learningGoals: 'eine Filmkritik schreiben' })).toBe('Eine Filmkritik schreiben.')
    expect(deckblattKurztext({ coverText: '', learningGoals: 'x' })).toBe('')
  })
})
