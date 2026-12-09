import { describe, expect, it } from 'vitest'
import { istHandschriftSeite, seitenBefund, type PdfOps } from '../src/renderer/src/shared/files/pdfHandschrift'

/*
 * Handschrift im PDF (09.12.2026, Filmreview „Belfast" vom iPad): Tinte als Kurvenstriche und eine unsichtbare
 * Texterkennung darüber – die Abgabe muss über die Seitenbilder gelesen werden, nicht über die Textebene.
 */
const OPS: PdfOps = {
  setTextRenderingMode: 38,
  showText: 44,
  showSpacedText: 45,
  constructPath: 91,
  stroke: 20,
  closeStroke: 21,
  fill: 22,
  eoFill: 23,
  fillStroke: 24,
  eoFillStroke: 25,
  closeFillStroke: 26,
  closeEOFillStroke: 27
}
// Pfaddaten wie in pdf.js 6: [Befehl, Werte …] – 0 moveTo, 1 lineTo, 2 curveTo
const gerade = new Float32Array([0, 10, 10, 1, 200, 10])
const kurve = new Float32Array([0, 10, 10, 2, 12, 14, 15, 16, 18, 20])
// Ein gerader Strich, dessen Koordinate zufällig 2 ist, ist keine Kurve
const zweiAlsWert = new Float32Array([0, 2, 2, 1, 2, 200])

function seite(teile: { linien?: number; striche?: number; text?: number; unsichtbar?: number }): [number[], unknown[]] {
  const fn: number[] = []
  const args: unknown[] = []
  const add = (f: number, a: unknown): void => {
    fn.push(f)
    args.push(a)
  }
  for (let i = 0; i < (teile.linien ?? 0); i++) add(OPS.constructPath, [OPS.stroke, [i % 2 ? gerade : zweiAlsWert], null])
  for (let i = 0; i < (teile.striche ?? 0); i++) add(OPS.constructPath, [OPS.stroke, [kurve], null])
  add(OPS.setTextRenderingMode, [0])
  for (let i = 0; i < (teile.text ?? 0); i++) add(OPS.showText, [[]])
  add(OPS.setTextRenderingMode, [3])
  for (let i = 0; i < (teile.unsichtbar ?? 0); i++) add(OPS.showText, [[]])
  return [fn, args]
}

describe('Handschrift im PDF', () => {
  it('gedrucktes Arbeitsblatt mit Schreiblinien: keine Handschrift', () => {
    const b = seitenBefund(...seite({ linien: 40, text: 300 }), OPS)
    expect(b).toEqual({ text: 300, unsichtbar: 0, tinte: 0 })
    expect(istHandschriftSeite(b)).toBe(false)
  })
  it('iPad-Seite: Kurvenstriche und unsichtbare Erkennung', () => {
    const b = seitenBefund(...seite({ linien: 30, striche: 500, text: 200, unsichtbar: 99 }), OPS)
    expect(b).toMatchObject({ tinte: 500, unsichtbar: 99 })
    expect(istHandschriftSeite(b)).toBe(true)
  })
  it('nur Striche (ohne Erkennung) oder nur unsichtbarer Text (Scan mit Texterkennung) zählen je für sich', () => {
    expect(istHandschriftSeite(seitenBefund(...seite({ striche: 160, text: 100 }), OPS))).toBe(true)
    expect(istHandschriftSeite(seitenBefund(...seite({ unsichtbar: 40 }), OPS))).toBe(true)
    expect(istHandschriftSeite(seitenBefund(...seite({ striche: 90, text: 100 }), OPS))).toBe(false)
  })
})

it('gefüllte Kurvenflächen (Logo, Titelgrafik, abgerundete Kästen) sind keine Tinte', () => {
  const fn: number[] = []
  const args: unknown[] = []
  for (let i = 0; i < 200; i++) {
    fn.push(OPS.constructPath)
    args.push([i % 2 ? OPS.fill : OPS.fillStroke, [kurve], null])
  }
  const b = seitenBefund(fn, args, OPS)
  expect(b.tinte).toBe(0)
  expect(istHandschriftSeite(b)).toBe(false)
})
