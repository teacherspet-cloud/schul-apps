/**
 * Musterkonstruktion als SVG (02.12.2026) – Lösungsblatt am Bildschirm, im Druck und in Word.
 *
 * Maßstabsgetreu: 1 cm der Konstruktion = 10 mm auf dem Blatt (die Flächen rechnen in echten Millimetern, siehe
 * gridSvg.ts), damit die Lehrkraft die Musterlösung auf die Schülerlösung legen oder nachmessen kann. Nur wenn die
 * Figur nicht in die Fläche passt, wird sie verkleinert, und der Maßstab steht dabei. Rot wie alle Lösungen; eine
 * vorgegebene Figur (Material, `GridBlock.figur`) steht dunkel auf dem Schülerblatt.
 */
import type { Konstruktion } from '../model/types'
import { BOGEN_HALB, konstruktionAusdehnung, konstruktionHoeheMm, winkelGrad } from '../model/konstruktion'
import { LOESUNG_ROT } from './diagramSvg'

const r2 = (n: number): number => Math.round(n * 100) / 100
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Beschriftung in der Farbe der Konstruktion, mit weißem Rand (lesbar über dem Gitter) */
const schriftIn =
  (farbe: string, rand = '#ffffff') =>
  (x: number, y: number, t: string, anker = 'middle', groesse = 3.2): string =>
    `<text x="${r2(x)}" y="${r2(y)}" font-family="Arial, Helvetica, sans-serif" font-size="${groesse}" fill="${farbe}" text-anchor="${anker}"${
      rand === 'none' ? '' : ` stroke="${rand}" stroke-width="0.6" paint-order="stroke"`
    }>${esc(t)}</text>`

/** Farbe einer vorgegebenen Figur (Material) – wie Achsen und Beschriftungen der Flächen */
export const FIGUR_FARBE = '#1f2937'

/** Maßstäbe, auf die verkleinert wird (mm je cm) */
const MASSSTAEBE = [10, 8, 7.5, 5, 4, 2.5, 2, 1]

/**
 * Die Konstruktion als SVG-Elemente in Millimetern, eingepasst in die Fläche `f` (Lage in der umgebenden SVG).
 * `massstab` = mm je cm (10 = Originalgröße).
 */
export function konstruktionTeile(
  k: Konstruktion,
  f: { x: number; y: number; w: number; h: number },
  /** Rot im Lösungsblatt; vorgegebene Figuren (Material) dunkel */
  farbe = LOESUNG_ROT,
  /** Gitterlinien der Fläche (gridSvg.ts) – der Ursprung (0|0) der Figur rastet auf eine Linie ein */
  raster?: { ursprung: number; zelle: number },
  /** Tafelbild (02.12.2026): ohne Hinweis „verkleinert" – an der Tafel ist die Figur nie maßstabsgetreu */
  o: { ohneMassstabHinweis?: boolean; schriftRand?: string } = {}
): { svg: string; massstab: number } {
  const p = new Map(k.punkte.map((q) => [q.name, q]))
  // Ausdehnung in cm: Punkte, ganze Kreise, Bogenenden
  const { minX, maxX, minY, maxY } = konstruktionAusdehnung(k)
  const rand = 6
  const verfuegbarW = Math.max(10, f.w - 2 * rand)
  const verfuegbarH = Math.max(10, f.h - 2 * rand)
  const massstab = MASSSTAEBE.find((m) => (maxX - minX) * m <= verfuegbarW && (maxY - minY) * m <= verfuegbarH) ?? 1
  // Mittig in der Fläche …
  let x0 = f.x + (f.w - (maxX - minX) * massstab) / 2
  let y0 = f.y + (f.h - (maxY - minY) * massstab) / 2
  /*
   * … und auf dem Karo eingerastet (02.12.2026, Befund ★★★ „Konstruktion zum Prüfen": die Grundseite lag zwischen
   * zwei Karolinien). Zentriert wurde nach der Ausdehnung der Figur; ragt sie links oder oben über die Grundseite
   * hinaus (C bei x = −1, Bögen), verschob sich alles um Bruchteile eines Kästchens. Jetzt rastet nur die
   * Grundseite ein – die Strecke, die die Lernenden zuerst zeichnen (erste waagerechte Strecke, sonst (0|0)):
   * ihr Anfangspunkt liegt auf einem Gitterpunkt. Die übrigen Punkte liegen, wo ihre Maße sie hinlegen.
   */
  if (raster && raster.zelle > 0 && massstab === 10) {
    const grund = k.strecken.map((s) => [p.get(s.von), p.get(s.bis)]).find(([a, b]) => a && b && Math.abs(a.y - b.y) < 1e-6)?.[0]
    const g = grund ?? { x: 0, y: 0 }
    const rasten = (v: number): number => raster.ursprung + Math.round((v - raster.ursprung) / raster.zelle) * raster.zelle - v
    x0 += rasten(x0 + (g.x - minX) * massstab)
    y0 += rasten(y0 + (maxY - g.y) * massstab)
  }
  const X = (x: number): number => x0 + (x - minX) * massstab
  const Y = (y: number): number => y0 + (maxY - y) * massstab
  // Schwerpunkt: Beschriftungen rücken von ihm weg (außen an die Figur)
  const sx = k.punkte.reduce((s, q) => s + X(q.x), 0) / k.punkte.length
  const sy = k.punkte.reduce((s, q) => s + Y(q.y), 0) / k.punkte.length
  const teile: string[] = []
  const strich = (w: number): string => `stroke="${farbe}" stroke-width="${w}" fill="none" stroke-linecap="round"`
  const schrift = schriftIn(farbe, o.schriftRand)

  // Zirkel: dünn, unter den Strecken
  for (const c of k.kreise) {
    const m = p.get(c.mitte)!
    const R = c.radius * massstab
    if (!c.durch) {
      teile.push(`<circle cx="${r2(X(m.x))}" cy="${r2(Y(m.y))}" r="${r2(R)}" ${strich(0.3)}/>`)
      if (c.text) teile.push(schrift(X(m.x) + R * 0.72 + 1, Y(m.y) - R * 0.72 - 1, c.text, 'start', 2.8))
      continue
    }
    const d = p.get(c.durch)!
    // Bildschirmwinkel (y nach unten)
    const t = Math.atan2(-(d.y - m.y), d.x - m.x)
    const h = (BOGEN_HALB * Math.PI) / 180
    const a = { x: X(m.x) + R * Math.cos(t - h), y: Y(m.y) + R * Math.sin(t - h) }
    const b = { x: X(m.x) + R * Math.cos(t + h), y: Y(m.y) + R * Math.sin(t + h) }
    teile.push(`<path d="M ${r2(a.x)} ${r2(a.y)} A ${r2(R)} ${r2(R)} 0 0 1 ${r2(b.x)} ${r2(b.y)}" ${strich(0.3)}/>`)
    if (c.text) teile.push(schrift(b.x + 1, b.y + 1.2, c.text, 'start', 2.8))
  }
  // Strecken mit Beschriftung außen an der Mitte
  for (const s of k.strecken) {
    const a = p.get(s.von)!
    const b = p.get(s.bis)!
    teile.push(`<line x1="${r2(X(a.x))}" y1="${r2(Y(a.y))}" x2="${r2(X(b.x))}" y2="${r2(Y(b.y))}" ${strich(0.45)}/>`)
    if (!s.text) continue
    const mx = (X(a.x) + X(b.x)) / 2
    const my = (Y(a.y) + Y(b.y)) / 2
    const l = Math.hypot(X(b.x) - X(a.x), Y(b.y) - Y(a.y)) || 1
    let nx = -(Y(b.y) - Y(a.y)) / l
    let ny = (X(b.x) - X(a.x)) / l
    if (nx * (mx - sx) + ny * (my - sy) < 0) (nx = -nx), (ny = -ny)
    teile.push(schrift(mx + nx * 3.2, my + ny * 3.2 + 1.1, s.text, Math.abs(nx) > 0.6 ? (nx > 0 ? 'start' : 'end') : 'middle'))
  }
  // Winkelbögen
  for (const w of k.winkel) {
    const s = p.get(w.scheitel)!
    const S = { x: X(s.x), y: Y(s.y) }
    const ta = Math.atan2(Y(p.get(w.von)!.y) - S.y, X(p.get(w.von)!.x) - S.x)
    const tb = Math.atan2(Y(p.get(w.bis)!.y) - S.y, X(p.get(w.bis)!.x) - S.x)
    let d = tb - ta
    while (d <= -Math.PI) d += 2 * Math.PI
    while (d > Math.PI) d -= 2 * Math.PI
    const r = 5.5
    const a = { x: S.x + r * Math.cos(ta), y: S.y + r * Math.sin(ta) }
    const b = { x: S.x + r * Math.cos(ta + d), y: S.y + r * Math.sin(ta + d) }
    teile.push(`<path d="M ${r2(a.x)} ${r2(a.y)} A ${r} ${r} 0 0 ${d > 0 ? 1 : 0} ${r2(b.x)} ${r2(b.y)}" ${strich(0.3)}/>`)
    const mitte = ta + d / 2
    teile.push(schrift(S.x + (r + 3.6) * Math.cos(mitte), S.y + (r + 3.6) * Math.sin(mitte) + 1, w.text || `${Math.round(winkelGrad(k, w))}°`, 'middle', 2.8))
  }
  // Punkte: kleines Kreuz und Name
  for (const q of k.punkte) {
    const x = X(q.x)
    const y = Y(q.y)
    teile.push(`<path d="M ${r2(x - 1)} ${r2(y - 1)} L ${r2(x + 1)} ${r2(y + 1)} M ${r2(x - 1)} ${r2(y + 1)} L ${r2(x + 1)} ${r2(y - 1)}" ${strich(0.35)}/>`)
    const dx = x - sx
    const dy = y - sy
    const l = Math.hypot(dx, dy) || 1
    teile.push(schrift(x + (dx / l) * 3.4, y + (dy / l) * 3.4 + 1.2, q.name, 'middle', 3.4))
  }
  if (massstab < 10 && !o.ohneMassstabHinweis) teile.push(schrift(f.x + f.w - 2, f.y + f.h - 2, `verkleinert, 1 cm ≙ ${String(massstab).replace('.', ',')} mm`, 'end', 2.6))
  return { svg: `<g data-konstruktion="">${teile.join('')}</g>`, massstab }
}

/** Höhe für die Konstruktion in Originalgröße (model/konstruktion.ts) */
export { konstruktionHoeheMm }

/** Ganze Fläche als eigene SVG (liegt im Lösungsblatt über Kästchen bzw. freier Fläche) */
export function konstruktionSkizze(k: Konstruktion, breiteMm: number, hoeheMm: number): string {
  const { svg } = konstruktionTeile(k, { x: 0, y: 0, w: breiteMm, h: hoeheMm })
  return `<svg xmlns="http://www.w3.org/2000/svg" data-masshaltig="" viewBox="0 0 ${r2(breiteMm)} ${r2(hoeheMm)}" width="${r2(breiteMm)}mm" height="${r2(
    hoeheMm
  )}mm">${svg}</svg>`
}

/** In eine fertige Zeichnung (Gitternetz in mm) einsetzen – gleiche Koordinaten */
export function mitKonstruktion<T extends { svg: string; widthMm: number; heightMm: number; raster?: { ursprung: number; zelle: number } }>(
  zeichnung: T,
  k: Konstruktion | undefined,
  farbe = LOESUNG_ROT
): T {
  if (!k) return zeichnung
  const { svg } = konstruktionTeile(k, { x: 0, y: 0, w: zeichnung.widthMm, h: zeichnung.heightMm }, farbe, zeichnung.raster)
  const ende = zeichnung.svg.lastIndexOf('</svg>')
  return ende < 0 ? zeichnung : { ...zeichnung, svg: `${zeichnung.svg.slice(0, ende)}${svg}</svg>` }
}

/**
 * Konstruktion auf der Tafel (02.12.2026, tafelbild/svg.ts): in ein Feld beliebiger Einheiten eingepasst, Schrift etwa
 * `schrift` Einheiten hoch (Tafelschrift), in der Farbe der Tafel. Gezeichnet wird wie im Lösungsblatt (Millimeter), dann
 * als Ganzes skaliert – Striche und Beschriftungen bleiben im Verhältnis zur Schrift.
 */
export function konstruktionAufTafel(k: Konstruktion, f: { x: number; y: number; w: number; h: number }, schrift: number, farbe: string): string {
  const s = Math.max(0.01, (schrift * 0.8) / 3.2)
  const { svg } = konstruktionTeile(k, { x: 0, y: 0, w: f.w / s, h: f.h / s }, farbe, undefined, { ohneMassstabHinweis: true, schriftRand: 'none' })
  return `<g transform="translate(${r2(f.x)} ${r2(f.y)}) scale(${Math.round(s * 10000) / 10000})">${svg}</g>`
}

/** Seitenverhältnis (Breite/Höhe) und Größe in mm, wie die Konstruktion in Originalgröße mit Rand gezeichnet würde */
export function konstruktionMass(k: Konstruktion): { wMm: number; hMm: number } {
  const { minX, maxX, minY, maxY } = konstruktionAusdehnung(k)
  return { wMm: (maxX - minX) * 10 + 12, hMm: (maxY - minY) * 10 + 12 }
}
