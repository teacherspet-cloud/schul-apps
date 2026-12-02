/**
 * Satz einer Formel auf der Tafel – gemeinsam für Layout (layout.ts) und Zeichnen (svg.ts).
 *
 * 02.12.2026, Befund Flipchart/Heft „Beispiele zur Dreiecksungleichung": Die Formeln waren winzig und stießen an
 * ihre Beschriftung. Ursache: Das Layout nahm für jede Formel ein festes Seitenverhältnis von 3,2 und eine Höhe von
 * drei Textzeilen an. Eine lange Formel („4 cm + 5 cm > 6 cm   2 cm + 3 cm < 6 cm", Verhältnis ≈ 15) bekam damit ein
 * Feld von nur ~10 Zeilenhöhen Breite – ihre Höhe schrumpfte auf einen Bruchteil der Schrift; die Beschriftung
 * zeichnet svg.ts IN diesem Feld, ohne dass das Layout Platz für sie vorsah, und ohne Abstand.
 * Jetzt: das echte Seitenverhältnis (MathJax misst), Höhe = Formel in Tafelschrift + Beschriftung + Abstand.
 */
import { texToSvg } from '../../shared/richtext/math'
import { ZEILENHOEHE, type Schriftart } from './formate'
import { textBreite, umbrechen } from './textsatz'

/** ex je em der Formelschrift (TeX) und Vergrößerung gegenüber dem Text, damit Formeln gut lesbar sind */
const EX_JE_EM = 0.45
const FORMEL_ZU_TEXT = 1.2

/** Echtes Seitenverhältnis (Breite/Höhe) einer Formel, begrenzt auf vernünftige Werte */
export function formelVerhaeltnis(tex: string): number {
  const m = texToSvg(tex || ' ', true)
  return Math.min(30, Math.max(0.5, m.widthEx / Math.max(0.5, m.heightEx)))
}

/** Höhe der Formel bei Schriftgröße g (gleiche Einheit wie g) */
export function formelHoehe(tex: string, g: number): number {
  const m = texToSvg(tex || ' ', true)
  return Math.max(1, m.heightEx) * EX_JE_EM * g * FORMEL_ZU_TEXT
}

/** Abstand zwischen Formel und Beschriftung */
export const formelLuft = (g: number): number => g * 0.35

/**
 * Platz, den eine Formel mit Beschriftung bei Schriftgröße g braucht, höchstens `maxW` breit (wird es enger, schrumpft
 * die Formel – nie die Beschriftung unter ihre Zeilen).
 */
export function formelBedarf(tex: string, beschriftung: string, g: number, maxW: number, schrift: Schriftart): { w: number; h: number } {
  const v = formelVerhaeltnis(tex)
  let fh = formelHoehe(tex, g)
  if (fh * v > maxW) fh = maxW / v
  const t = beschriftung.trim()
  const textW = t ? Math.min(maxW, textBreite(t, g, schrift) * 1.04) : 0
  const w = Math.min(maxW, Math.max(fh * v, textW))
  const zeilen = t ? Math.min(2, umbrechen(t, w, g, schrift).length) : 0
  return { w, h: fh + (zeilen ? formelLuft(g) + zeilen * g * ZEILENHOEHE : 0) }
}
