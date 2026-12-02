/**
 * Musterkonstruktionen (02.12.2026) – siehe `Konstruktion` in model/types.ts.
 *
 * Befund Mathe „Dreiecke sicher konstruieren": Zu „Zeichne ein Dreieck mit a = 6 cm, b = 5 cm, c = 4 cm" stand im
 * Lösungsblatt nur der Konstruktionstext. Die KI liefert jetzt die Konstruktion als Punkte in Zentimetern und
 * Beziehungen (Strecke A–B, Zirkelbogen um A mit 5 cm durch C, Winkel bei A); die App zeichnet sie selbst – Längen
 * und Bögen sind damit exakt, keine freihändige SVG der KI. Alles, was die KI liefert, geht durch
 * `sanitizeKonstruktion`: Verweise auf unbekannte Punkte fallen weg, Zahlen werden begrenzt.
 */
import type { Konstruktion } from './types'

const zahl = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null
}
const text = (v: unknown, max = 40): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const liste = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []) as Record<string, unknown>[]

/** Bereinigt eine Konstruktion der KI; ohne Punkte oder ohne etwas zu zeichnen: undefined */
export function sanitizeKonstruktion(roh: unknown): Konstruktion | undefined {
  if (!roh || typeof roh !== 'object') return undefined
  const k = roh as Record<string, unknown>
  const punkte: Konstruktion['punkte'] = []
  for (const p of liste(k.punkte)) {
    const name = text(p.name, 8)
    const x = zahl(p.x)
    const y = zahl(p.y)
    if (!name || x === null || y === null || Math.abs(x) > 60 || Math.abs(y) > 60 || punkte.some((q) => q.name === name)) continue
    punkte.push({ name, x, y })
  }
  const da = new Set(punkte.map((p) => p.name))
  const strecken = liste(k.strecken)
    .map((s) => ({ von: text(s.von, 8), bis: text(s.bis, 8), text: text(s.text) }))
    .filter((s) => da.has(s.von) && da.has(s.bis) && s.von !== s.bis)
    .slice(0, 40)
  const kreise = liste(k.kreise)
    .map((c) => ({ mitte: text(c.mitte, 8), radius: zahl(c.radius) ?? 0, durch: text(c.durch, 8), text: text(c.text) }))
    .filter((c) => da.has(c.mitte) && c.radius > 0.05 && c.radius <= 40)
    .map((c) => (da.has(c.durch) ? c : { ...c, durch: '' }))
    .slice(0, 20)
  const winkel = liste(k.winkel)
    .map((w) => ({ scheitel: text(w.scheitel, 8), von: text(w.von, 8), bis: text(w.bis, 8), text: text(w.text) }))
    .filter((w) => da.has(w.scheitel) && da.has(w.von) && da.has(w.bis) && w.von !== w.scheitel && w.bis !== w.scheitel)
    .slice(0, 12)
  if (!punkte.length || (!strecken.length && !kreise.length && punkte.length < 2)) return undefined
  return { punkte: punkte.slice(0, 30), strecken, kreise, winkel }
}

const cm = (n: number): string => `${String(Math.round(n * 10) / 10).replace('.', ',')} cm`

/** Die Konstruktion in Worten – für die KI (Auswertung der Schülerlösung, Lösungstext) */
export function konstruktionText(k: Konstruktion): string {
  const p = new Map(k.punkte.map((q) => [q.name, q]))
  const laenge = (a: string, b: string): number => Math.hypot(p.get(a)!.x - p.get(b)!.x, p.get(a)!.y - p.get(b)!.y)
  return [
    `Punkte (cm): ${k.punkte.map((q) => `${q.name}(${String(q.x).replace('.', ',')}|${String(q.y).replace('.', ',')})`).join(', ')}`,
    k.strecken.length ? `Strecken: ${k.strecken.map((s) => `${s.von}${s.bis} = ${cm(laenge(s.von, s.bis))}`).join(', ')}` : '',
    k.kreise.length
      ? `Zirkel: ${k.kreise.map((c) => `${c.durch ? 'Bogen' : 'Kreis'} um ${c.mitte} mit r = ${cm(c.radius)}${c.durch ? ` durch ${c.durch}` : ''}`).join(', ')}`
      : '',
    k.winkel.length ? `Winkel: ${k.winkel.map((w) => `${w.text || `bei ${w.scheitel}`} = ${Math.round(winkelGrad(k, w))}°`).join(', ')}` : ''
  ]
    .filter(Boolean)
    .join('; ')
}

/** Winkel am Scheitel zwischen den Schenkeln in Grad (0–180) */
export function winkelGrad(k: Konstruktion, w: Konstruktion['winkel'][number]): number {
  const p = new Map(k.punkte.map((q) => [q.name, q]))
  const s = p.get(w.scheitel)!
  const a = Math.atan2(p.get(w.von)!.y - s.y, p.get(w.von)!.x - s.x)
  const b = Math.atan2(p.get(w.bis)!.y - s.y, p.get(w.bis)!.x - s.x)
  let d = Math.abs(a - b) * (180 / Math.PI)
  if (d > 180) d = 360 - d
  return d
}

/** Halber Öffnungswinkel eines Zirkelbogens um seinen Punkt (Grad) – so zeichnet ihn render/konstruktionSvg.ts */
export const BOGEN_HALB = 22

/** Ausdehnung in cm: Punkte, ganze Kreise, Enden und Mitte der Zirkelbögen */
export function konstruktionAusdehnung(k: Konstruktion): { minX: number; maxX: number; minY: number; maxY: number } {
  const p = new Map(k.punkte.map((q) => [q.name, q]))
  const xs: number[] = []
  const ys: number[] = []
  for (const q of k.punkte) xs.push(q.x), ys.push(q.y)
  for (const c of k.kreise) {
    const m = p.get(c.mitte)!
    if (!c.durch) {
      xs.push(m.x - c.radius, m.x + c.radius)
      ys.push(m.y - c.radius, m.y + c.radius)
      continue
    }
    const d = p.get(c.durch)!
    const t = Math.atan2(d.y - m.y, d.x - m.x)
    for (let s = -1; s <= 1; s += 0.25) {
      const a = t + (s * BOGEN_HALB * Math.PI) / 180
      xs.push(m.x + c.radius * Math.cos(a))
      ys.push(m.y + c.radius * Math.sin(a))
    }
  }
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

/**
 * Höhe (mm), in der die Konstruktion in ORIGINALGRÖSSE Platz hat: Figur + 6 mm Rand oben und unten + Beschriftung.
 * Flächen mit Figur oder Musterkonstruktion wachsen darauf (generation/convert.ts) – verkleinert wird nur, was auch
 * dann nicht passt (breiter als der Satzspiegel).
 */
export function konstruktionHoeheMm(k: Konstruktion): number {
  const a = konstruktionAusdehnung(k)
  return Math.max(30, Math.min(200, Math.ceil((a.maxY - a.minY) * 10 + 20)))
}
