/**
 * Lineal und Zirkel auf dem Schülerblatt (02.12.2026): Messen in echten Zentimetern, Fangpunkte (Schnitt zweier
 * Zirkelbögen = dritte Ecke bei SSS), gemessene Werte als Text für die KI, Speichern und Druck.
 */
import { describe, expect, it } from 'vitest'
import { PX_JE_CM, aufGrad, aufMillimeter, cmText, fangen, fangpunkte, geometrieText, streckenWinkel, KONSTRUKTIONS_REGEL } from '../src/shared/blattGeometrie'
import { objekteAus, objekteSvg, objekteText, type BlattObjekt } from '../src/shared/blattObjekte'
import { aufgabenFeedbackAnfrage } from '../src/shared/blattFreigabe'

const cm = (n: number): number => n * PX_JE_CM
// SSS: c = AB = 4 cm, b = AC = 5 cm, a = BC = 6 cm; A bei (3|10) cm
const A = { x: cm(3), y: cm(10) }
const B = { x: cm(7), y: cm(10) }
const cx = (16 + 25 - 36) / 8
const C = { x: cm(3 + cx), y: cm(10 - Math.sqrt(25 - cx * cx)) }
const o = (x: Partial<BlattObjekt> & Pick<BlattObjekt, 't' | 'x' | 'y'>, id: string): BlattObjekt => ({ id, s: 0, ...x })
const konstruktion: BlattObjekt[] = [
  o({ t: 'strecke', x: A.x, y: A.y, x2: B.x, y2: B.y }, 's1'),
  o({ t: 'bogen', x: A.x, y: A.y, r: cm(5), a1: -110, a2: 60 }, 'b1'),
  o({ t: 'bogen', x: B.x, y: B.y, r: cm(6), a1: -150, a2: 50 }, 'b2')
]

describe('Lineal und Zirkel', () => {
  it('misst in echten Zentimetern des Drucks (96 px je Zoll)', () => {
    expect(cmText(cm(4))).toBe('4,0 cm')
    expect(cmText(cm(4.55))).toBe('4,6 cm')
    expect(streckenWinkel({ x: 0, y: 0, x2: 10, y2: -10 })).toBe(45)
    expect(streckenWinkel({ x: 0, y: 0, x2: -10, y2: 0 })).toBe(0)
  })

  it('rastet Länge auf Millimeter und Richtung auf Grad (nahe 45° genau)', () => {
    const nach = aufMillimeter({ x: 0, y: 0 }, { x: cm(4.23), y: 0 })
    expect(nach.x).toBeCloseTo(cm(4.2), 5)
    const w = aufGrad({ x: 0, y: 0 }, { x: 100, y: 101.5 })
    expect(w.x).toBeCloseTo(w.y, 5)
  })

  it('Schnittpunkt der beiden Bögen ist Fangpunkt – genau die dritte Ecke', () => {
    const schnitt = fangpunkte(konstruktion).filter((p) => p.art === 'schnitt')
    expect(schnitt.some((p) => Math.hypot(p.x - C.x, p.y - C.y) < 0.01)).toBe(true)
    const f = fangen({ x: C.x + 6, y: C.y - 5 }, fangpunkte(konstruktion))
    expect(f && Math.hypot(f.x - C.x, f.y - C.y)).toBeLessThan(0.01)
  })

  it('beschreibt die Konstruktion mit Messwerten und erkennt das Dreieck', () => {
    const fertig = [...konstruktion, o({ t: 'strecke', x: A.x, y: A.y, x2: C.x, y2: C.y }, 's2'), o({ t: 'strecke', x: B.x, y: B.y, x2: C.x, y2: C.y }, 's3')]
    const t = geometrieText(fertig)
    expect(t).toMatch(/^GEOMETRIE \(von der App gemessen/)
    expect(t).toContain('Lineal-Strecke 1: 4,0 cm von (3,0|10,0) nach (7,0|10,0), Winkel zur Waagerechten 0°')
    expect(t).toContain('Zirkel 1: Bogen über 60° um (3,0|10,0) mit r = 5,0 cm')
    expect(t).toMatch(/Dreieck aus den Strecken 1, 2, 3: Seiten 4,0 cm, 5,0 cm, 6,0 cm/)
    expect(t).toMatch(/auf Zirkel 1 und 2/)
    expect(objekteText(fertig)).toContain('GEOMETRIE')
  })

  it('speichert, zeichnet für Druck und KI-Bild, Maß ausblendbar', () => {
    const roh = JSON.stringify([...konstruktion, { id: 'x', s: 0, t: 'bogen', x: 1, y: 1, r: 0 }, { ...konstruktion[0], id: 'm', ohneMass: true }])
    const liste = objekteAus(roh)
    expect(liste.map((x) => x.t)).toEqual(['strecke', 'bogen', 'bogen', 'strecke'])
    expect(liste[1]).toMatchObject({ r: expect.closeTo(cm(5), 0), a1: -110, a2: 60 })
    const svg = objekteSvg(liste, 794, 1123)
    expect(svg).toContain('>4,0 cm<')
    expect(svg).toContain('>r = 5,0 cm<')
    expect((svg.match(/data-mass/g) ?? []).length).toBe(3)
  })

  it('die KI bekommt die Konstruktionsregel nur bei gemessener Geometrie', () => {
    const aufgabe = { nr: 3, anweisung: 'Zeichne ein Dreieck mit a = 6 cm, b = 5 cm, c = 4 cm.', erwartung: 'SSS' } as Parameters<
      typeof aufgabenFeedbackAnfrage
    >[0]
    expect(aufgabenFeedbackAnfrage(aufgabe, geometrieText(konstruktion), []).user).toContain(KONSTRUKTIONS_REGEL)
    expect(aufgabenFeedbackAnfrage(aufgabe, 'Ich habe gezeichnet.', []).user).not.toContain('KONSTRUKTION MIT LINEAL')
  })
})
