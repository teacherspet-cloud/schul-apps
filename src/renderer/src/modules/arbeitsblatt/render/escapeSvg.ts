/**
 * Zeichnungen der gezeichneten Escape-Rätsel (Etappe 2, 17.12.2026) als SVG in Millimetern – dieselben Bilder für
 * Bildschirm, Druck (data:-URL im <img>) und Word (über ctx.deps.raster zu PNG), wie die Diagramm-Bausteine.
 *  - Graph eines Terms im gemeinsamen Fenster (Graph – Term – Situation) mit Ziffer in der Ecke
 *  - Zahlenraster des Ausmalbilds (im Lösungsteil sind die auszumalenden Felder grau, der Code ist sichtbar)
 *  - ein Feld des Punktebilds (im Lösungsteil ist die Ziffer rot nachgezogen)
 */
import { termWert } from '../didactics/escapeBasis'
import { strukturSvg } from '@shared/chemie/struktur'
import { stoffSvg } from '@shared/chemie/projektionen'
import type { EscapeFenster, EscapeMaterial } from '../model/types'
import { line, num, round, svgWrap, text } from './gridSvg'

export interface EscapeZeichnung {
  svg: string
  widthMm: number
  heightMm: number
}

const ROT = '#c62828'
const RASTER = '#d5dce3'
const ACHSE = '#333c44'

export const escapeDataUrl = (z: EscapeZeichnung): string => `data:image/svg+xml;utf8,${encodeURIComponent(z.svg)}`

/** Graph eines Terms – alle Graphen eines Rätsels im selben Fenster, damit man sie vergleichen kann */
export function graphZeichnung(term: string, f: EscapeFenster, ziffer: string, achsen: { x: string; y: string }, widthMm = 76): EscapeZeichnung {
  const heightMm = Math.round(widthMm * 0.72)
  const links = 13
  const unten = 9
  const oben = 10
  const rechts = 4
  const w = widthMm - links - rechts
  const h = heightMm - oben - unten
  const px = (x: number): number => links + (x / f.xMax) * w
  const py = (y: number): number => oben + h - (y / f.yMax) * h
  const teile: string[] = []
  // Raster und Achsenzahlen
  for (let x = 0; x <= f.xMax; x++) {
    teile.push(line(px(x), oben, px(x), oben + h, RASTER, 0.2))
    teile.push(text(px(x), oben + h + 3.6, String(x), { size: 2.6 }))
  }
  const schritte = Math.round(f.yMax / f.yStep)
  for (let k = 0; k <= schritte; k++) {
    const y = k * f.yStep
    teile.push(line(links, py(y), links + w, py(y), RASTER, 0.2))
    teile.push(text(links - 1.2, py(y) + 0.9, num(y), { size: 2.4, anchor: 'end' }))
  }
  teile.push(line(links, oben + h, links + w, oben + h, ACHSE, 0.35), line(links, oben, links, oben + h, ACHSE, 0.35))
  teile.push(text(links + w, oben + h + 7.4, achsen.x, { size: 2.4, anchor: 'end' }))
  teile.push(text(2.2, oben + h / 2, achsen.y, { size: 2.4, rotate: -90 }))
  // Kurve (am oberen Rand abgeschnitten)
  const punkte: string[] = []
  for (let i = 0; i <= 120; i++) {
    const x = (i / 120) * f.xMax
    const y = termWert(term, x)
    if (y === null || !Number.isFinite(y)) continue
    punkte.push(`${round(px(x))},${round(py(Math.min(Math.max(y, 0), f.yMax * 1.02)))}`)
  }
  teile.push(`<polyline points="${punkte.join(' ')}" fill="none" stroke="#1f4e8c" stroke-width="0.7"/>`)
  // Ziffer ÜBER der Zeichenfläche (Befund Vorschau 17.12.2026: im Feld lief ein steigender Graph durch den Kreis)
  teile.push(`<circle cx="${round(links + w / 2)}" cy="4.6" r="3.8" fill="#ffffff" stroke="${ACHSE}" stroke-width="0.45"/>`)
  teile.push(text(links + w / 2, 6, ziffer, { size: 4.2, bold: true }))
  return { svg: svgWrap(widthMm, heightMm, teile.join('')), widthMm, heightMm }
}

/** Zahlenraster des Ausmalbilds */
export function ausmalZeichnung(
  m: { spalten: number; zeilen: number; zellen: { wert: string; farbig: boolean }[] },
  loesung: boolean,
  widthMm = 160
): EscapeZeichnung {
  const zelle = widthMm / m.spalten
  const hoehe = Math.min(zelle, 11)
  const heightMm = hoehe * m.zeilen
  const laengste = Math.max(...m.zellen.map((z) => z.wert.length))
  const schrift = Math.min(3.4, (zelle * 0.82) / Math.max(1, laengste * 0.56))
  const teile: string[] = []
  m.zellen.forEach((z, i) => {
    const x = (i % m.spalten) * zelle
    const y = Math.floor(i / m.spalten) * hoehe
    const fuell = loesung && z.farbig ? '#c9cfd6' : '#ffffff'
    teile.push(`<rect x="${round(x)}" y="${round(y)}" width="${round(zelle)}" height="${round(hoehe)}" fill="${fuell}" stroke="#7d8b97" stroke-width="0.25"/>`)
    teile.push(text(x + zelle / 2, y + hoehe / 2 + schrift * 0.36, z.wert, { size: round(schrift) }))
  })
  return { svg: svgWrap(widthMm, heightMm + 0.3, teile.join('')), widthMm, heightMm: heightMm + 0.3 }
}

/** Ein Feld des Punktebilds (Feldkoordinaten x 0–2, y 0–4) */
export function punkteZeichnung(punkte: { x: number; y: number; wert: string; nr: number }[], loesung: boolean, titel: string, widthMm = 48): EscapeZeichnung {
  const rand = 9
  const einheit = (widthMm - 2 * rand) / 2
  const heightMm = 4 * einheit + 2 * rand + 5
  const px = (x: number): number => rand + x * einheit
  const py = (y: number): number => rand + 5 + y * einheit
  const teile: string[] = [text(widthMm / 2, 4.2, titel, { size: 3.2, bold: true })]
  teile.push(`<rect x="0.2" y="6" width="${round(widthMm - 0.4)}" height="${round(heightMm - 6.2)}" fill="none" stroke="#a8b4bf" stroke-width="0.3" rx="1.5"/>`)
  if (loesung) {
    const zug = punkte.filter((p) => p.nr > 0).sort((a, b) => a.nr - b.nr)
    teile.push(
      `<polyline points="${zug
        .map((p) => `${round(px(p.x))},${round(py(p.y))}`)
        .join(' ')}" fill="none" stroke="${ROT}" stroke-width="0.9" stroke-linejoin="round"/>`
    )
  }
  for (const p of punkte) {
    teile.push(`<circle cx="${round(px(p.x))}" cy="${round(py(p.y))}" r="0.9" fill="${ACHSE}"/>`)
    // Beschriftung nach AUSSEN (links am linken Rand, sonst rechts) – die Linien der Ziffer laufen innen
    const rechts = p.x >= 1
    teile.push(text(px(p.x) + (rechts ? 1.6 : -1.6), py(p.y) - 1.4, p.wert, { size: 2.6, anchor: rechts ? 'start' : 'end' }))
  }
  return { svg: svgWrap(widthMm, heightMm, teile.join('')), widthMm, heightMm }
}

/** Kreuzzahlgitter (Etappe 7): leere Kästchen mit Eintragsnummer; markierte Kästchen grau; im Lösungsteil die Ziffern rot */
export function kreuzzahlZeichnung(
  m: { zeilen: number; spalten: number; zellen: { r: number; c: number; ziffer: string; nr?: number; markiert?: boolean }[] },
  loesung: boolean,
  maxBreiteMm = 150
): EscapeZeichnung {
  const zelle = Math.min(11, maxBreiteMm / m.spalten)
  const widthMm = zelle * m.spalten + 0.6
  const heightMm = zelle * m.zeilen + 0.6
  const teile: string[] = []
  for (const z of m.zellen) {
    const x = 0.3 + z.c * zelle
    const y = 0.3 + z.r * zelle
    teile.push(
      `<rect x="${round(x)}" y="${round(y)}" width="${round(zelle)}" height="${round(zelle)}" fill="${
        z.markiert ? '#c9cfd6' : '#ffffff'
      }" stroke="${ACHSE}" stroke-width="0.35"/>`
    )
    if (z.nr) teile.push(text(x + 0.9, y + 2.6, String(z.nr), { size: 2.3, anchor: 'start' }))
    if (loesung)
      teile.push(text(x + zelle / 2, y + zelle * 0.68, z.ziffer, { size: round(zelle * 0.52), bold: true }).replace('fill="', `fill="${ROT}" data-x="`))
  }
  return { svg: svgWrap(widthMm, heightMm, teile.join('')), widthMm, heightMm }
}

/** Lochschablone (Etappe 7): Zahlenfeld (zum Ausschneiden, gestrichelt) bzw. Buchstabenfeld gleicher Größe */
export function schablonenZeichnung(
  m: { groesse: number; zahlen: string[]; buchstaben: string[]; loch: boolean[] },
  art: 'zahlen' | 'buchstaben',
  loesung: boolean,
  widthMm = 78
): EscapeZeichnung {
  const zelle = widthMm / m.groesse
  const teile: string[] = []
  const inhalt = art === 'zahlen' ? m.zahlen : m.buchstaben
  const laengste = Math.max(...m.zahlen.map((z) => z.length))
  const schrift = art === 'zahlen' ? Math.min(3.6, (zelle * 0.8) / Math.max(1, laengste * 0.56)) : Math.min(6, zelle * 0.5)
  inhalt.forEach((w, i) => {
    const x = (i % m.groesse) * zelle
    const y = Math.floor(i / m.groesse) * zelle
    const grau = loesung && m.loch[i]
    teile.push(
      `<rect x="${round(x + 0.2)}" y="${round(y + 0.2)}" width="${round(zelle - 0.4)}" height="${round(zelle - 0.4)}" fill="${
        grau ? '#c9cfd6' : '#ffffff'
      }" stroke="#7d8b97" stroke-width="0.3"${art === 'zahlen' ? ' stroke-dasharray="1.2 0.8"' : ''}/>`
    )
    teile.push(text(x + zelle / 2, y + zelle / 2 + schrift * 0.36, w, { size: round(schrift), bold: art === 'buchstaben' }))
  })
  return { svg: svgWrap(widthMm + 0.2, widthMm + 0.2, teile.join('')), widthMm: widthMm + 0.2, heightMm: widthMm + 0.2 }
}

/**
 * Die neun GHS-Piktogramme mit den Nummern des Rätsels (Chemie, 18.12.2026): fünf in der ersten, vier in der zweiten
 * Reihe; die Zeichnungen sind als data:-URL eingebettet (gemeinfreie Originale von Wikimedia Commons).
 */
export function piktogrammZeichnung(tafeln: { ghs: string; nr: string }[], bildVon: (ghs: string) => string | undefined): EscapeZeichnung {
  const zelle = 28
  const bild = 23
  const hoehe = bild + 8
  const proReihe = 5
  const widthMm = zelle * Math.min(proReihe, tafeln.length)
  const heightMm = hoehe * Math.ceil(tafeln.length / proReihe)
  const teile = tafeln.map((t, i) => {
    const r = Math.floor(i / proReihe)
    const inReihe = Math.min(proReihe, tafeln.length - r * proReihe)
    const x0 = (widthMm - inReihe * zelle) / 2 + (i % proReihe) * zelle
    const y0 = r * hoehe
    const href = bildVon(t.ghs) ?? ''
    return [
      `<image x="${round(x0 + (zelle - bild) / 2)}" y="${round(y0)}" width="${bild}" height="${bild}" href="${href}"/>`,
      text(x0 + zelle / 2, y0 + bild + 5.5, `Nr. ${t.nr}`, { size: 4.2, bold: true })
    ].join('')
  })
  return { svg: svgWrap(widthMm, heightMm, teile.join('')), widthMm, heightMm }
}

/**
 * Nummerierte Strukturformeln (Chemie, 22.12.2026): drei Karten je Reihe, jede Formel im Schulstil gezeichnet
 * (shared/chemie/struktur.ts) und als verschachteltes SVG eingesetzt. Im Lösungsteil sind die Fehleratome rot.
 */
export function strukturKartenZeichnung(m: Extract<EscapeMaterial, { art: 'strukturen' }>, loesung: boolean): EscapeZeichnung {
  const spalten = 3
  const zelle = 58
  const innen = zelle - 6
  const bilder = m.karten.map((k) =>
    k.bild
      ? stoffSvg(k.bild.id, k.bild.art, { maxBreiteMm: innen, maxHoeheMm: 40, loesung }) ??
        strukturSvg(k.geo, { art: 'skelett', maxBreiteMm: innen, maxHoeheMm: 40 })
      : strukturSvg(k.geo, {
          art: m.darstellung === 'valenz' ? 'valenz' : 'skelett',
          maxBreiteMm: innen,
          maxHoeheMm: 40,
          ...(loesung && k.rot ? { rot: k.rot } : {})
        })
  )
  const reihen = Math.ceil(m.karten.length / spalten)
  const mitName = m.karten.some((k) => k.name)
  const kopf = 8
  const fuss = mitName ? 6 : 2
  const reiheHoehe = Array.from(
    { length: reihen },
    (_, r) => kopf + fuss + Math.max(...bilder.slice(r * spalten, r * spalten + spalten).map((b) => b.heightMm))
  )
  const widthMm = zelle * Math.min(spalten, m.karten.length)
  const heightMm = reiheHoehe.reduce((a, b) => a + b + 2, 0)
  const teile: string[] = []
  let y0 = 0
  for (let r = 0; r < reihen; r++) {
    for (let c = 0; c < spalten; c++) {
      const i = r * spalten + c
      const k = m.karten[i]
      if (!k) continue
      const b = bilder[i]
      const x0 = c * zelle
      teile.push(
        `<rect x="${round(x0 + 1)}" y="${round(y0 + 0.5)}" width="${zelle - 2}" height="${round(
          reiheHoehe[r]
        )}" rx="2.5" fill="#ffffff" stroke="#9aa5b1" stroke-width="0.3"/>`
      )
      teile.push(`<circle cx="${round(x0 + 6)}" cy="${round(y0 + 5.2)}" r="3.6" fill="#ffffff" stroke="${ACHSE}" stroke-width="0.4"/>`)
      teile.push(text(x0 + 6, y0 + 6.7, k.nr, { size: 4, bold: true }))
      // Formel mittig in der Karte, unter der Nummer
      const bx = x0 + (zelle - b.widthMm) / 2
      const by = y0 + kopf + (reiheHoehe[r] - kopf - fuss - b.heightMm) / 2
      teile.push(
        b.svg.replace(
          /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="[\d.]+mm" height="[\d.]+mm"/,
          `<svg x="${round(bx)}" y="${round(by)}" width="${round(b.widthMm)}" height="${round(b.heightMm)}"`
        )
      )
      if (k.name) teile.push(text(x0 + zelle / 2, y0 + reiheHoehe[r] - 1.6, k.name, { size: 3.1 }))
    }
    y0 += reiheHoehe[r] + 2
  }
  return { svg: svgWrap(widthMm, heightMm, teile.join('')), widthMm, heightMm }
}
