/**
 * Scan mit eingezeichneten Markern (29.09.2026) – für den Word-Export. Im PDF liegen die Marker
 * als Ebene über dem Bild; Word kennt keine frei liegenden Formen in Tabellenzellen, deshalb
 * werden sie hier in eine Kopie des Bildes gezeichnet (Canvas, nur im Fenster verfügbar).
 */
import { HANDSCHRIFT, MARKER_FARBEN, markenStil } from './blattLayout'
import { SCAN_BREITE_MM, scanHoeheMm, schriftRandVon, verbesserungOben } from './handschrift/darstellung'
import { BLOCK_BREITE_MM, FREIHAND_FARBE, type FreihandStrich } from './freihand'
import { scanReihenfolge } from './korrekturrand'
import type { Abgabe } from './model/types'

const FARBE: Record<string, string> = { fehler: '#c62828', lob: '#2e7d32', hinweis: '#1565c0' }
/** Handschriftähnliche Schrift für Verbesserungen im Bild – dieselbe wie im Blatt */
const HAND = HANDSCHRIFT

function ladeBild(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, fehler) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => fehler(new Error('Das Bild des Scans ließ sich nicht laden.'))
    img.src = src
  })
}

/** Alle Seiten einer Abgabe mit Markern; höchstens 1600 px breit (Word-Dateien bleiben handlich) */
export async function scanMitMarkern(a: Abgabe): Promise<{ dataUrl: string; width: number; height: number }[]> {
  // Vorschläge der KI (nicht bestätigt) stehen nicht im Bogen für die Lernenden (Etappe 2)
  const reihe = scanReihenfolge((a.bogen?.rand ?? []).filter((k) => !k.vorschlag))
  const out: { dataUrl: string; width: number; height: number }[] = []
  for (const [s, src] of (a.scans ?? []).entries()) {
    const img = await ladeBild(src)
    const f = Math.min(1, 1600 / img.naturalWidth)
    const w = Math.round(img.naturalWidth * f)
    const h = Math.round(img.naturalHeight * f)
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')
    if (!g) throw new Error('Zeichnen ist in diesem Fenster nicht möglich.')
    g.drawImage(img, 0, 0, w, h)
    const r = Math.max(14, Math.round(w / 55))
    for (const { nr, k } of reihe.filter((x) => (x.k.seite ?? 0) === s || x.k.stellen?.some((st) => st.seite === s))) {
      const stellen = (k.stellen ?? []).filter((st) => st.seite === s)
      if (stellen.length) {
        // Handschrift (09.12.2026): wie von Hand – Unterstreichung bzw. Welle, Verbesserung darüber, Haken bei Lob
        const farbe = k.art === 'lob' ? FARBE.lob : FARBE.fehler
        const stil = markenStil(k)
        g.strokeStyle = farbe
        g.fillStyle = farbe
        g.lineCap = 'round'
        stellen.forEach((st, i) => {
          const x0 = (st.x / 100) * w
          const x1 = ((st.x + st.w) / 100) * w
          const y0 = ((st.y + st.h) / 100) * h + 2
          g.lineWidth = Math.max(2, w / (stil === 'hinweis' ? 600 : 380))
          // Textmarker: halbdurchsichtige Fläche, mit der Tinte multipliziert (wie im Blatt)
          if (stil === 'marker') {
            g.save()
            g.globalCompositeOperation = 'multiply'
            g.globalAlpha = 0.55
            g.fillStyle = k.farbe ?? MARKER_FARBEN[0]
            g.fillRect(x0, (st.y / 100) * h, x1 - x0, (st.h / 100) * h)
            g.restore()
          }
          g.beginPath()
          if (stil === 'marker' || stil === 'klammer' || stil === 'einfuegen') {
            // keine Linie unter der Stelle
          } else if (stil === 'streichen') {
            const ym = ((st.y + st.h * 0.52) / 100) * h
            g.moveTo(x0, ym)
            g.lineTo(x1, ym)
          } else if (stil === 'wellig') {
            const welle = Math.max(6, w / 160)
            g.moveTo(x0, y0)
            for (let x = x0, n = 0; x < x1; x += welle / 2, n++)
              g.quadraticCurveTo(x + welle / 4, y0 + (n % 2 ? welle / 3 : -welle / 3), Math.min(x1, x + welle / 2), y0)
          } else {
            g.moveTo(x0, y0)
            g.lineTo(x1, y0)
          }
          g.stroke()
          const gr = Math.max(14, Math.round(w / 58))
          g.font = `${gr}px ${HAND}`
          g.textBaseline = 'alphabetic'
          g.textAlign = 'left'
          // Über dem Wort nur bei genug Platz zwischen den Zeilen (wie im Blatt), sonst steht sie am Rand
          if (i === 0 && verbesserungOben(k, scanHoeheMm(h / w))) {
            // Klein auf der Schreiblinie über dem Wort, rote Schrift mit feinem hellem Rand (wie im Blatt)
            const ty = (st.y / 100) * h + gr * 0.4
            g.lineWidth = Math.max(2, gr / 8)
            g.strokeStyle = '#ffffff'
            g.strokeText(k.verbesserung ?? '', x0, ty)
            g.fillStyle = farbe
            g.fillText(k.verbesserung ?? '', x0, ty)
            g.strokeStyle = farbe
          }
          if (i === stellen.length - 1 && k.art === 'lob' && stil !== 'marker') g.fillText('✓', x1 + 3, (st.y / 100) * h + gr * 0.8)
          if (i === stellen.length - 1 && stil === 'einfuegen') {
            g.font = `bold ${gr}px Calibri, Arial, sans-serif`
            g.textAlign = 'center'
            g.fillText('∧', x1, ((st.y + st.h) / 100) * h + gr * 0.45)
          }
        })
        if (stil === 'klammer') {
          // Klammer rechts neben der Passage über alle ihre Zeilen
          const xr = (Math.min(98, Math.max(schriftRandVon(a.handschrift, s) ?? 0, ...stellen.map((st) => st.x + st.w)) + 0.8) / 100) * w
          const yo = (Math.min(...stellen.map((st) => st.y)) / 100) * h
          const yu = (Math.max(...stellen.map((st) => st.y + st.h)) / 100) * h
          const b = Math.max(6, w / 150)
          g.lineWidth = Math.max(2, w / 300)
          g.strokeStyle = farbe
          g.beginPath()
          g.moveTo(xr, yo)
          g.lineTo(xr + b, yo)
          g.lineTo(xr + b, yu)
          g.lineTo(xr, yu)
          g.stroke()
        }
        continue
      }
      if ((k.seite ?? 0) !== s) continue
      const x = ((k.x ?? 50) / 100) * w
      const y = ((k.y ?? 50) / 100) * h
      g.beginPath()
      g.arc(x, y, r + 3, 0, Math.PI * 2)
      g.fillStyle = '#ffffff'
      g.fill()
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fillStyle = FARBE[k.art] ?? FARBE.fehler
      g.fill()
      g.fillStyle = '#ffffff'
      g.font = `bold ${Math.round(r * 1.1)}px Calibri, Arial, sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(String(nr), x, y + 1)
    }
    // Freihand (Etappe 5): Striche dieser Seite (mm ab Block-Ecke → Bildpunkte; Bild ab 1 mm, 120,5 mm breit)
    const hoeheMm = scanHoeheMm(h / w)
    for (const st of (a.bogen?.freihand ?? []).filter((x) => x.basis === `scan-${s}`)) {
      const p = st.punkte
      g.strokeStyle = FREIHAND_FARBE[st.farbe] ?? FREIHAND_FARBE.rot
      g.lineWidth = Math.max(1.5, (st.breite / SCAN_BREITE_MM) * w)
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.beginPath()
      for (let i = 0; i < p.length; i += 2) {
        const x = (p[i] / SCAN_BREITE_MM) * w
        const y = ((p[i + 1] - 1) / hoeheMm) * h
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
    }
    out.push({ dataUrl: c.toDataURL('image/jpeg', 0.88), width: w, height: h })
  }
  return out
}

/**
 * Freihand-Striche eines Blocks als durchsichtiges PNG (Word, getippter Text): 180 mm breit, so hoch wie der tiefste
 * Strich; null ohne Striche. 6 Bildpunkte je mm.
 */
export function freihandPng(striche: FreihandStrich[]): { dataUrl: string; breiteMm: number; hoeheMm: number } | null {
  if (!striche.length) return null
  const PX = 6
  let unten = 5
  for (const s of striche) for (let i = 1; i < s.punkte.length; i += 2) unten = Math.max(unten, s.punkte[i] + 3)
  const hoeheMm = Math.ceil(unten)
  const c = document.createElement('canvas')
  c.width = BLOCK_BREITE_MM * PX
  c.height = hoeheMm * PX
  const g = c.getContext('2d')
  if (!g) return null
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const st of striche) {
    const p = st.punkte
    g.strokeStyle = FREIHAND_FARBE[st.farbe] ?? FREIHAND_FARBE.rot
    g.lineWidth = Math.max(1, st.breite * PX)
    g.beginPath()
    for (let i = 0; i < p.length; i += 2) {
      if (i) g.lineTo(p[i] * PX, p[i + 1] * PX)
      else g.moveTo(p[i] * PX, p[i + 1] * PX)
    }
    g.stroke()
  }
  return { dataUrl: c.toDataURL('image/png'), breiteMm: BLOCK_BREITE_MM, hoeheMm }
}

export async function scanBilderFuer(abgaben: Abgabe[]): Promise<Map<string, { dataUrl: string; width: number; height: number }[]>> {
  const map = new Map<string, { dataUrl: string; width: number; height: number }[]>()
  for (const a of abgaben)
    if (a.scans?.length && (a.bogen?.rand?.some((k) => k.seite != null) || a.handschrift?.zeilen.length)) map.set(a.id, await scanMitMarkern(a))
  return map
}
