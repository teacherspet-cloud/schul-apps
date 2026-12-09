/**
 * Handschrift in einem PDF erkennen (09.12.2026, Fehlerbericht der Lehrkraft: Filmreview „Belfast" mit Schülerhandschrift
 * vom iPad – der Text kam nur in Bruchstücken an).
 *
 * Ursache: Am iPad geschriebene Seiten enthalten die Handschrift als gezeichnete Striche und darüber eine UNSICHTBARE
 * Textebene aus Apples Schrifterkennung (Textdarstellung 3 = unsichtbar). Die App las bisher die Textebene, sobald sie
 * etwas Text fand – das gedruckte Arbeitsblatt plus die lückenhafte, zerstückelte Erkennung. Die Handschrift selbst
 * (die Striche) blieb ungelesen. Ein Scan mit Texterkennung hat dasselbe Muster (Bild + unsichtbarer Text).
 *
 * Befund je Seite aus der Befehlsliste von pdf.js: unsichtbare Textstücke und gezeichnete Kurvenstriche (Tinte).
 * Gedruckte Linien und Kästen sind gerade Striche, Logos gefüllte Flächen – beides zählt nicht.
 */

/** Befehlsnummern aus pdf.js (OPS) – als Parameter, damit der Befund ohne pdf.js prüfbar bleibt */
export interface PdfOps {
  setTextRenderingMode: number
  showText: number
  showSpacedText: number
  constructPath: number
  stroke: number
  closeStroke: number
  fill: number
  eoFill: number
  fillStroke: number
  eoFillStroke: number
  closeFillStroke: number
  closeEOFillStroke: number
}

export interface SeitenBefund {
  /** Textstücke insgesamt / davon unsichtbar (Texterkennung über Bild oder Tinte) */
  text: number
  unsichtbar: number
  /** Gezeichnete Pfade mit Kurven (Stift-Striche) */
  tinte: number
}

/** Ab so vielen Kurvenstrichen gilt eine Seite als handschriftlich – etwa vier geschriebene Zeilen (eine iPad-Zeile hat ~40 Striche; Titelgrafiken der Lehrpläne bis 84) */
export const TINTE_AB = 150
/** Ab so vielen unsichtbaren Textstücken liegt eine Texterkennung über der Seite */
export const UNSICHTBAR_AB = 5

/** Zeichenbefehle im Pfad von pdf.js 5/6: [Befehl, Werte …] – moveTo/lineTo 2 Werte, curveTo 6, quadraticCurveTo 4, closePath 0 */
const WERTE = [2, 2, 6, 4, 0]
function hatKurve(daten: unknown): boolean {
  if (!daten || typeof (daten as ArrayLike<number>).length !== 'number') return false
  const d = daten as ArrayLike<number>
  for (let i = 0; i < d.length; ) {
    const op = d[i]
    if (op === 2 || op === 3) return true
    const n = WERTE[op]
    if (n === undefined) return false
    i += 1 + n
  }
  return false
}

export function seitenBefund(fnArray: ArrayLike<number>, argsArray: ArrayLike<unknown>, OPS: PdfOps): SeitenBefund {
  const befund: SeitenBefund = { text: 0, unsichtbar: 0, tinte: 0 }
  // Nur reine Striche: Gefüllte Kurvenflächen sind Logos, Titelgrafiken, abgerundete Kästen (Gegenprobe mit Lehrplänen
  // und Formularen 09.12.2026) – die Stift-Striche vom iPad sind gezogene Linien
  const malen = new Set([OPS.stroke, OPS.closeStroke])
  let modus = 0
  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i]
    const a = argsArray[i] as unknown[] | null
    if (fn === OPS.setTextRenderingMode) modus = Number(a?.[0] ?? 0)
    else if (fn === OPS.showText || fn === OPS.showSpacedText) {
      befund.text++
      // 3 = unsichtbar, 7 = unsichtbar als Beschneidung
      if (modus % 4 === 3) befund.unsichtbar++
    } else if (fn === OPS.constructPath && a && malen.has(Number(a[0]))) {
      const pfade = Array.isArray(a[1]) ? a[1] : [a[1]]
      if (pfade.some(hatKurve)) befund.tinte++
    }
  }
  return befund
}

/** Handschrift oder Texterkennung auf der Seite? Dann taugt die Textebene nicht als Schülertext */
export const istHandschriftSeite = (b: SeitenBefund): boolean => b.tinte >= TINTE_AB || b.unsichtbar >= UNSICHTBAR_AB
