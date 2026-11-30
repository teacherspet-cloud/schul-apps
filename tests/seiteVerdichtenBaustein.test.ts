// Jeder Baustein darf seine Seite leicht verdichten (30.11.2026, Befund „Der letzte Abend an der Nordsee"):
// Aufgabe 1 mit kurzer Fehlertabelle fehlten 15 px – sie wanderte ganz auf Seite 2, Seite 1 blieb zur Hälfte leer.
import { describe, expect, it } from 'vitest'
import { paginate, paginateDicht, VERDICHTEN_BAUSTEIN, type MeasuredItem } from '../src/renderer/src/shared/render/paginate'

// Die gemessenen Werte des Befunds (Druckfassung, px)
const ziele: MeasuredItem = { id: 'ziele', height: 180, headHeight: 60, units: [40, 40, 40] }
const kasten: MeasuredItem = { id: 'kasten', height: 193, headHeight: 62, units: [40, 66, 26] }
const diktat: MeasuredItem = { id: 'diktat', height: 0 }
// Kurze Tabelle: alle Einheiten aneinander gebunden
const aufgabe1: MeasuredItem = { id: 'a1', height: 542, headHeight: 130, units: [77, 111, 111, 111], unitGlue: [true, true, true, false] }
const aufgabe2: MeasuredItem = { id: 'a2', height: 698, headHeight: 90, units: [50, 111, 111, 111, 111, 111], unitGlue: [true, true, true, true, true, false] }

describe('Seite leicht verdichten – jeder Baustein', () => {
  it('Befund: Aufgabe 1 bleibt auf Seite 1, die Seite wird kaum merklich verkleinert', () => {
    const p = paginateDicht([ziele, kasten, diktat, aufgabe1, aufgabe2], 900, 943, [], undefined, VERDICHTEN_BAUSTEIN)
    // Mit Logo und Schulname im Kopf (Seite 1 rund 40 px kürzer) ebenso
    const mitLogo = paginateDicht([ziele, kasten, diktat, aufgabe1, aufgabe2], 860, 943, [], undefined, VERDICHTEN_BAUSTEIN)
    expect(mitLogo[0].items.map((i) => i.id)).toEqual(['ziele', 'kasten', 'diktat', 'a1'])
    expect(p[0].items.map((i) => i.id)).toEqual(['ziele', 'kasten', 'diktat', 'a1'])
    expect(p[0].massstab).toBeGreaterThanOrEqual(VERDICHTEN_BAUSTEIN)
    expect(p[0].massstab).toBeLessThan(1)
    // Was folgt, beginnt auf der nächsten Seite – in voller Größe
    expect(p[1].items.map((i) => i.id)).toEqual(['a2'])
    expect(p[1].massstab).toBeUndefined()
  })
  it('ohne den Schalter (Vokabeltest, alte Rechnung): wandert wie bisher', () => {
    const p = paginateDicht([ziele, kasten, diktat, aufgabe1], 900, 943)
    expect(p[0].items.map((i) => i.id)).toEqual(['ziele', 'kasten', 'diktat'])
    expect(p[0].massstab).toBeUndefined()
  })
  it('fehlt mehr als 10 %: keine Verkleinerung, der Baustein wandert', () => {
    const p = paginate([ziele, kasten, aufgabe1], 800, 943, [], undefined, undefined, VERDICHTEN_BAUSTEIN)
    expect(p[0].items.map((i) => i.id)).toEqual(['ziele', 'kasten'])
    expect(p[0].massstab).toBeUndefined()
  })
  it('geteilter Baustein: fehlt der nächsten Einheit wenig, kommt sie noch auf die Seite', () => {
    // Untersuchen-Aufgabe des Befunds: Einheiten 316/214/316/214/316, Seite 943
    const gross: MeasuredItem = { id: 'a3', height: 1506, headHeight: 130, units: [316, 214, 316, 214, 316], continuedHead: 30 }
    const ohne = paginate([gross], 943, 943)
    expect(ohne[0].items[0]).toMatchObject({ from: 0, to: 2 })
    const mit = paginate([gross], 943, 943, [], undefined, undefined, VERDICHTEN_BAUSTEIN)
    expect(mit[0].items[0]).toMatchObject({ from: 0, to: 3 })
    expect(mit[0].massstab).toBeGreaterThanOrEqual(VERDICHTEN_BAUSTEIN)
    expect(mit[1].items[0]).toMatchObject({ from: 3, continued: true })
  })
  it('2000 zufällige Blätter: nie über den Rand (auch verdichtet), nie unter 90 %, nichts verloren', () => {
    let zufall = 7
    const rnd = (): number => ((zufall = (zufall * 1103515245 + 12345) % 2147483648) / 2147483648)
    for (let lauf = 0; lauf < 2000; lauf++) {
      const items: MeasuredItem[] = Array.from({ length: 2 + Math.floor(rnd() * 8) }, (_, i) => {
        if (rnd() < 0.4) return { id: `b${i}`, height: 40 + Math.round(rnd() * 500) }
        const units = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => 20 + Math.round(rnd() * 200))
        const head = 20 + Math.round(rnd() * 100)
        return { id: `b${i}`, height: head + units.reduce((a, b) => a + b, 0), headHeight: head, units, continuedHead: 20, unitGlue: units.map(() => rnd() < 0.3) }
      })
      const seite = 900
      const plaene = paginate(items, seite, seite, [], undefined, undefined, VERDICHTEN_BAUSTEIN)
      const nach = new Map(items.map((i) => [i.id, i]))
      for (const p of plaene) {
        if (p.overflow) continue
        const h = p.items.reduce((s, it) => {
          const m = nach.get(it.id)!
          if (!m.units) return s + m.height
          const von = it.from ?? 0
          const bis = it.to ?? m.units.length
          return s + (von === 0 ? (m.headHeight ?? 0) : (m.continuedHead ?? 0)) + m.units.slice(von, bis).reduce((a, b) => a + b, 0)
        }, 0)
        const m = p.massstab ?? 1
        expect(m).toBeGreaterThanOrEqual(VERDICHTEN_BAUSTEIN)
        expect(h * m).toBeLessThanOrEqual(seite + 1)
      }
      // Jeder Baustein vollständig gesetzt
      for (const it of items) {
        const stuecke = plaene.flatMap((p) => p.items.filter((x) => x.id === it.id))
        if (it.units) expect(stuecke.reduce((n, s) => n + ((s.to ?? it.units!.length) - (s.from ?? 0)), 0)).toBe(it.units.length)
        else expect(stuecke).toHaveLength(1)
      }
    }
  })
})
