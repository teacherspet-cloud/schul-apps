// Befund 30.11.2026: Die KI bekam beim Kürzen nur „höchstens 24 Wörter je Stichpunkt" – die Tafel blieb bei 146 Wörtern.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { kuerzBudget, kuerzenAnfrage } from '../src/renderer/src/modules/tafelbild/prompt'
import type { TafelbildMeta, TbInhalt } from '../src/renderer/src/modules/tafelbild/model'

const inhalt = JSON.parse(readFileSync(new URL('./daten/tafelbild-zeitleiste-machtkampf.json', import.meta.url), 'utf8')) as TbInhalt
const meta = {
  title: '',
  subjectId: 'geschichte',
  subjectLabel: 'Geschichte',
  grade: 6,
  formate: ['klapptafel', 'whiteboard', 'flipchart', 'heft'],
  regler: { detail: 3, zeichnungen: 2, textmenge: 3, sprache: 'standard', stil: 'ausformuliert' },
  varianten: { luecke: false, schritte: true, niveaus: false, merksatz: true }
} as unknown as TafelbildMeta

describe('Kürzen mit Wortgrenze der ganzen Tafel', () => {
  const ids = inhalt.knoten.map((k) => k.id)
  it('Grenze der engsten Tafel, Ziel je Kasten', () => {
    const b = kuerzBudget(meta, inhalt, ids)
    expect(b.gesamt).toBe(55)
    expect(b.ist).toBeGreaterThan(120)
    expect(b.je).toBeGreaterThanOrEqual(5)
    expect(b.ziel).toBeLessThan(b.ist / 2)
  })
  it('die Anfrage nennt die Gesamtgrenze', () => {
    const a = kuerzenAnfrage(meta, inhalt, ids, 24)
    expect(a.user).toMatch(/höchstens etwa 55 Wörter/)
  })
})
