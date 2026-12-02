/**
 * Formeln auf der Tafel lesbar groß (02.12.2026, Befund Flipchart/Heft „Beispiele zur Dreiecksungleichung": winzige
 * Formeln, die an ihre Beschriftung stießen – das Layout nahm für jede Formel Seitenverhältnis 3,2 und drei
 * Zeilenhöhen an). Wächter für alle Formate: Formel nahe der Tafelschrift, Abstand zur Beschriftung, keine
 * Überlappung mit anderen Elementen, alle Kästen passen weiterhin.
 */
import { describe, expect, it } from 'vitest'
import { setzeLayout } from '../src/renderer/src/modules/tafelbild/layout'
import { leeresTafelbild, type TbInhalt } from '../src/renderer/src/modules/tafelbild/model'
import { passtNicht } from '../src/renderer/src/modules/tafelbild/kasten'
import { FORMAT_IDS, standardSchrift } from '../src/renderer/src/modules/tafelbild/formate'
import { elementBildSvg, kontextFuer } from '../src/renderer/src/modules/tafelbild/svg'
import { formelVerhaeltnis } from '../src/renderer/src/modules/tafelbild/formelSatz'

const TEX = '4\\,\\mathrm{cm}+5\\,\\mathrm{cm}>6\\,\\mathrm{cm}\\qquad 2\\,\\mathrm{cm}+3\\,\\mathrm{cm}<6\\,\\mathrm{cm}'
const knoten = (id: string, titel: string, punkte: string[]): unknown => ({ id, titel, punkte, rolle: 'schritt', farbe: 'gelb', niveau: 1, schritt: 1, lueckenWoerter: [] })
const inhalt = (zeichnungen: unknown[]): TbInhalt =>
  ({
    titel: 'Wie konstruiert und prüft man ein Dreieck aus drei Seitenlängen?',
    struktur: 'fluss',
    impuls: 'Untersuche Seitenlängensätze und notiere Rechnungen.',
    knoten: [
      knoten('k1', 'Wann ist SSS möglich?', ['Dreiecksungleichung', '4+5>6: möglich', '2+3<6: unmöglich']),
      knoten('k2', 'Konstruktionsdaten', ['a=6 cm, b=5 cm, c=4 cm']),
      knoten('k3', 'SSS-Konstruktion', ['AB=c zeichnen', 'Kreisbögen: b, a', 'C: Schnittpunkt verbinden']),
      knoten('k4', 'Schnittpunkt C', ['AC=b=5 cm', 'BC=a=6 cm'])
    ],
    beziehungen: [{ von: 'k1', nach: 'k2', beschriftung: 'ermöglicht', art: 'pfeil' }],
    aspekte: [],
    merksatz: { titel: 'Merke!', text: 'Eine SSS-Konstruktion gelingt, wenn die Dreiecksungleichung gilt.', lueckenWoerter: [] },
    hausaufgabe: '',
    zeichnungen,
    farbLegende: [],
    schritte: []
  }) as unknown as TbInhalt

const formel = { art: 'formel', bezug: '', schritt: 1, beschriftung: 'Beispiele zur Dreiecksungleichung', tex: TEX }
const ueberlappen = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean =>
  a.x < b.x + b.w - 1e-4 && b.x < a.x + a.w - 1e-4 && a.y < b.y + b.h - 1e-4 && b.y < a.y + a.h - 1e-4

describe('Formel auf der Tafel', () => {
  const t = leeresTafelbild()
  it('misst das echte Seitenverhältnis', () => {
    expect(formelVerhaeltnis(TEX)).toBeGreaterThan(8)
    expect(formelVerhaeltnis('a^2+b^2=c^2')).toBeLessThan(formelVerhaeltnis(TEX))
  })

  for (const format of FORMAT_IDS)
    it(`${format}: lesbar groß, mit Abstand zur Beschriftung, ohne Überlappung`, () => {
      const { tafel } = setzeLayout(inhalt([formel]), format, { regler: t.meta.regler, varianten: t.meta.varianten })
      const e = tafel.elemente.find((x) => x.typ === 'formel')!
      expect(e).toBeTruthy()
      const k = kontextFuer(tafel)
      const g = (e.schrift ?? 0.04) * k.H
      const { svg } = elementBildSvg(tafel, e)
      // eingebettete Formel: <svg x y width height …>, Beschriftung: <text … y=…>
      const f = /<svg x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"[^>]*viewBox/.exec(svg)!
      const formelUnten = Number(f[2]) + Number(f[4])
      expect(Number(f[4])).toBeGreaterThan(g * 0.8)
      const textY = Math.min(...[...svg.matchAll(/<text x="[\d.-]+" y="([\d.-]+)"/g)].map((m) => Number(m[1])))
      // Grundlinie der Beschriftung minus Oberlänge liegt unter der Formel
      expect(textY - g * 0.8).toBeGreaterThan(formelUnten)
      for (const x of tafel.elemente) if (x !== e && x.typ !== 'verbinder' && x.typ !== 'pfeil') expect(ueberlappen(e, x), `${x.typ} ${x.titel ?? x.text}`).toBe(false)
      const zuVoll = tafel.elemente.filter((x) => passtNicht(x, format, tafel.schrift ?? standardSchrift(format)))
      expect(zuVoll.map((x) => x.titel ?? x.text)).toEqual([])
    })

  it('kurze Formel bleibt kompakt (nicht über die ganze Breite)', () => {
    const { tafel } = setzeLayout(inhalt([{ ...formel, tex: 'a^2+b^2=c^2', beschriftung: 'Pythagoras' }]), 'heft', { regler: t.meta.regler, varianten: t.meta.varianten })
    const e = tafel.elemente.find((x) => x.typ === 'formel')!
    expect(e.w).toBeLessThan(0.5)
  })
})
