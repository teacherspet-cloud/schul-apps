// Befund „He, she, it: add -s!" (30.11.2026): Kästen der Klapptafel ragten über die Flügelkanten, Verbinder kreuzten
// sich, Beschriftungen standen in zu schmalen Lücken. Echter Inhalt des Tafelbilds (ohne Zeichnungen).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { flussPlaetze, setzeLayout } from '../src/renderer/src/modules/tafelbild/layout'
import { zonen } from '../src/renderer/src/modules/tafelbild/formate'
import type { TbElement, TbInhalt } from '../src/renderer/src/modules/tafelbild/model'

const inhalt = JSON.parse(readFileSync(new URL('./daten/tafelbild-he-she-it.json', import.meta.url), 'utf8')) as TbInhalt
const optionen = { regler: { stil: 'ausformuliert' as const }, varianten: { luecke: true, schritte: true, niveaus: true, merksatz: true } }

const mitte = (e: TbElement): { x: number; y: number } => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 })
/** Schneiden sich die Strecken p1–p2 und p3–p4 (echt, nicht nur berühren)? */
function kreuzen(p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }, p4: { x: number; y: number }): boolean {
  const d = (a: typeof p1, b: typeof p1, c: typeof p1): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  return d(p1, p2, p3) * d(p1, p2, p4) < 0 && d(p3, p4, p1) * d(p3, p4, p2) < 0
}

describe('Klapptafel: Felder und Verbinder', () => {
  const tafel = setzeLayout(inhalt, 'klapptafel', optionen).tafel
  const el = tafel.elemente
  const [f1, f2] = zonen('klapptafel').fluegel!

  it('Impuls bleibt im linken Flügel, Merksatz und Hausaufgabe im rechten', () => {
    const impuls = el.find((e) => e.titel === 'Impuls')!
    const merke = el.find((e) => e.typ === 'merksatz')!
    expect(impuls.x + impuls.w).toBeLessThanOrEqual(f1 + 1e-6)
    expect(merke.x).toBeGreaterThanOrEqual(f2 - 1e-6)
    const ha = el.find((e) => e.titel === 'Hausaufgabe')
    if (ha) expect(ha.x).toBeGreaterThanOrEqual(f2 - 1e-6)
  })

  it('Kästen der Struktur bleiben in der Mitte', () => {
    for (const e of el.filter((x) => x.typ === 'kasten' && x.knoten)) {
      expect(e.x).toBeGreaterThanOrEqual(f1 - 1e-6)
      expect(e.x + e.w).toBeLessThanOrEqual(f2 + 1e-6)
    }
  })

  it('keine zwei Verbinder kreuzen sich', () => {
    const nachId = new Map(el.map((e) => [e.id, e]))
    const linien = el.filter((e) => e.typ === 'verbinder').map((v) => [mitte(nachId.get(v.von!)!), mitte(nachId.get(v.nach!)!)] as const)
    for (let i = 0; i < linien.length; i++)
      for (let j = i + 1; j < linien.length; j++) expect(kreuzen(linien[i][0], linien[i][1], linien[j][0], linien[j][1])).toBe(false)
  })
})

describe('Plätze im Fluss nach den Vorgängern', () => {
  const r = (x: number, y: number) => ({ x, y, w: 10, h: 10 })
  it('Verzweigung: der Nachfolger des rechten Kastens steht rechts', () => {
    const knoten = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
    const bez = [
      { von: 'a', nach: 'b' },
      { von: 'b', nach: 'c' },
      { von: 'c', nach: 'd' },
      { von: 'b', nach: 'e' }
    ]
    const p = flussPlaetze(knoten, bez, [r(0, 0), r(20, 0), r(40, 0), r(10, 30), r(30, 30)])
    // e (von b, Mitte) links, d (von c, rechts) rechts
    expect(p[4].x).toBeLessThan(p[3].x)
  })
  it('Kette in derselben Reihe bleibt in Leserichtung', () => {
    const knoten = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
    const bez = [
      { von: 'b', nach: 'c' },
      { von: 'c', nach: 'd' }
    ]
    const p = flussPlaetze(knoten, bez, [r(0, 0), r(20, 0), r(0, 30), r(20, 30)])
    expect(p[2].x).toBeLessThan(p[3].x)
  })
})

// Befund „Machtkampf zwischen König und Papst" (30.11.2026): Zeitleiste mit zu viel Text – entzerre() schob drei
// Ereignisse in den rechten Flügel und unter die Tafel, danach wurde alles verkleinert. Jetzt: kleinere Schrift im Feld.
describe('Klapptafel: Zeitleiste mit zu viel Text bleibt in ihrem Feld', () => {
  const zl = JSON.parse(readFileSync(new URL('./daten/tafelbild-zeitleiste-machtkampf.json', import.meta.url), 'utf8')) as TbInhalt
  const r = setzeLayout(zl, 'klapptafel', {
    regler: { stil: 'ausformuliert' as const },
    varianten: { luecke: false, schritte: true, niveaus: false, merksatz: true }
  })
  const el = r.tafel.elemente
  const [f1, f2] = zonen('klapptafel').fluegel!
  const kaesten = el.filter((e) => e.typ === 'kasten' && e.knoten)
  const achse = el.find((e) => e.typ === 'diagramm' && e.diagramm?.art === 'zeitstrahl')!

  it('alle Ereignisse in der Mitte, auf der Tafel', () => {
    expect(kaesten).toHaveLength(6)
    for (const e of kaesten) {
      expect(e.x).toBeGreaterThanOrEqual(f1 - 1e-6)
      expect(e.x + e.w).toBeLessThanOrEqual(f2 + 1e-6)
      expect(e.y + e.h).toBeLessThanOrEqual(1)
    }
  })
  it('drei Ereignisse über, drei unter der Achse', () => {
    expect(kaesten.filter((e) => e.y + e.h <= achse.y + 1e-6)).toHaveLength(3)
    expect(kaesten.filter((e) => e.y >= achse.y + achse.h - 1e-6)).toHaveLength(3)
  })
  it('kein zweiter Zeitstrahl als Zeichnung, Befund zur Textmenge', () => {
    expect(el.filter((e) => e.diagramm?.art === 'zeitstrahl')).toHaveLength(1)
    expect(r.ueberlauf.join(' ')).toMatch(/kürzen/i)
  })
})
