/**
 * Uhren für Arbeitsblätter (08.12.2026, abgestimmt mit der Lehrkraft): Zifferblatt, Digitaluhr, Armbanduhr (analog und
 * digital), Wecker, Bahnhofsuhr; leer zum Ausfüllen (Zeiger einzeichnen, Digitalanzeige ausfüllen), Zifferblatt ohne
 * Ziffern, 24-Stunden-Anzeige und Minutenhilfe am Rand wie im Buch (past/to, quarter, half, five … twenty-five).
 *
 * Alles als SVG-Text – dieselbe Zeichnung in Vorschau, PDF und Word (dort gerastert).
 */
export type UhrArt = 'analog' | 'digital' | 'armband' | 'armband-digital' | 'wecker' | 'bahnhof'
export const UHR_ARTEN: UhrArt[] = ['analog', 'digital', 'armband', 'armband-digital', 'wecker', 'bahnhof']
export const UHR_ART_NAME: Record<UhrArt, string> = {
  analog: 'Zifferblatt',
  digital: 'Digitaluhr',
  armband: 'Armbanduhr',
  'armband-digital': 'Armbanduhr (digital)',
  wecker: 'Wecker',
  bahnhof: 'Bahnhofsuhr'
}
export const istUhrArt = (x: unknown): x is UhrArt => typeof x === 'string' && (UHR_ARTEN as string[]).includes(x)

export interface UhrStil {
  art?: UhrArt
  /** Ohne Zeiger bzw. leere Digitalanzeige – die Lernenden tragen die Uhrzeit ein */
  leer?: boolean
  /** Zifferblatt nur mit Strichen (Bahnhofsuhr immer) */
  ohneZiffern?: boolean
  /** Minutenhilfe am Rand: o'clock, five, ten, quarter, twenty, twenty-five, half – rechts past, links to */
  hilfe?: boolean
  /** Digitalanzeige mit 24 Stunden (15:15 statt 3:15) */
  h24?: boolean
}

/** „15:15", „3:15", „03:15" → Stunde 0–23 und Minute; sonst null */
export function zeit24(s: string | undefined | null): { h: number; m: number } | null {
  const t = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(String(s ?? ''))
  if (!t) return null
  const h = Number(t[1])
  const m = Number(t[2])
  return h > 23 || m > 59 ? null : { h, m }
}
/** Einheitlich „H:MM" (Stunde 0–23 bleibt) */
export const zeitNormiert = (s: string | undefined | null): string => {
  const z = zeit24(s)
  return z ? `${z.h}:${String(z.m).padStart(2, '0')}` : ''
}
export const istDigital = (art: UhrArt | undefined): boolean => art === 'digital' || art === 'armband-digital'

/** Seitenverhältnis (Breite/Höhe) je Art – für Platz im Layout und im Word-Export */
export function uhrMasse(stil: UhrStil = {}): { b: number; h: number } {
  const art = stil.art ?? 'analog'
  if (art === 'digital') return { b: 220, h: 110 }
  if (art === 'armband' || art === 'armband-digital') return { b: 200, h: 340 }
  if (art === 'wecker') return { b: 240, h: 250 }
  if (stil.hilfe) return { b: 300, h: 300 }
  return { b: 200, h: 200 }
}

const r2 = (n: number): string => n.toFixed(2)
const SCHRIFT = 'Arial, Helvetica, sans-serif'

/** Inhalt eines Zifferblatts um (cx|cy), Radius 94 (Maßstab s) */
function zifferblatt(cx: number, cy: number, s: number, z: { h: number; m: number } | null, o: UhrStil & { farbe: string; zeiger: string; bahnhof?: boolean }): string {
  const punkt = (winkel: number, abstand: number): [number, number] => {
    const w = ((winkel - 90) * Math.PI) / 180
    return [cx + abstand * s * Math.cos(w), cy + abstand * s * Math.sin(w)]
  }
  const f = o.farbe
  const t: string[] = [`<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(94 * s)}" fill="#ffffff" stroke="${f}" stroke-width="${r2(4 * s)}"/>`]
  // Minutenhilfe (Buch): rechte Hälfte past, linke Hälfte to – farbige Bögen innen
  if (o.hilfe) {
    const bogen = (von: number, bis: number, farbe: string): string => {
      const [x1, y1] = punkt(von, 50)
      const [x2, y2] = punkt(bis, 50)
      return `<path d="M ${r2(x1)} ${r2(y1)} A ${r2(50 * s)} ${r2(50 * s)} 0 0 1 ${r2(x2)} ${r2(y2)}" fill="none" stroke="${farbe}" stroke-width="${r2(5 * s)}" stroke-opacity="0.35"/>`
    }
    t.push(bogen(4, 176, '#2f9e44'), bogen(184, 356, '#1971c2'))
    // past/to unten in den Ecken – im Zifferblatt lägen sie unter den Zeigern
    t.push(`<text x="${r2(cx + 112 * s)}" y="${r2(cy + 132 * s)}" text-anchor="middle" font-family="${SCHRIFT}" font-size="${r2(16 * s)}" font-weight="700" font-style="italic" fill="#2f9e44">past →</text>`)
    t.push(`<text x="${r2(cx - 112 * s)}" y="${r2(cy + 132 * s)}" text-anchor="middle" font-family="${SCHRIFT}" font-size="${r2(16 * s)}" font-weight="700" font-style="italic" fill="#1971c2">← to</text>`)
  }
  for (let i = 0; i < 60; i++) {
    const voll = i % 5 === 0
    const [x1, y1] = punkt(i * 6, o.bahnhof ? (voll ? 72 : 84) : voll ? 80 : 85)
    const [x2, y2] = punkt(i * 6, 90)
    t.push(`<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${f}" stroke-width="${r2((voll ? (o.bahnhof ? 7 : 3) : o.bahnhof ? 2.4 : 1.2) * s)}" stroke-linecap="${o.bahnhof ? 'butt' : 'round'}"/>`)
  }
  if (!o.ohneZiffern && !o.bahnhof)
    for (let i = 1; i <= 12; i++) {
      const [x, y] = punkt(i * 30, 66)
      t.push(`<text x="${r2(x)}" y="${r2(y)}" text-anchor="middle" dominant-baseline="central" font-family="${SCHRIFT}" font-size="${r2(19 * s)}" font-weight="700" fill="${f}">${i}</text>`)
    }
  // Minutenwörter außen am Rand
  if (o.hilfe) {
    const woerter = ["o'clock", 'five', 'ten', 'quarter', 'twenty', 'twenty-five', 'half', 'twenty-five', 'twenty', 'quarter', 'ten', 'five']
    woerter.forEach((w, i) => {
      const [x, y] = punkt(i * 30, i === 0 || i === 6 ? 108 : 102)
      const farbe = i === 0 || i === 6 ? f : i < 6 ? '#2f9e44' : '#1971c2'
      const anker = i === 0 || i === 6 ? 'middle' : i < 6 ? 'start' : 'end'
      t.push(`<text x="${r2(x)}" y="${r2(y)}" text-anchor="${anker}" dominant-baseline="central" font-family="${SCHRIFT}" font-size="${r2(13 * s)}" font-weight="700" fill="${farbe}">${w}</text>`)
    })
  }
  if (z && !o.leer) {
    const [hx, hy] = punkt(((z.h % 12) + z.m / 60) * 30, 44)
    const [mx, my] = punkt(z.m * 6, 74)
    t.push(`<line x1="${r2(cx)}" y1="${r2(cy)}" x2="${r2(hx)}" y2="${r2(hy)}" stroke="${o.zeiger}" stroke-width="${r2((o.bahnhof ? 10 : 8) * s)}" stroke-linecap="${o.bahnhof ? 'butt' : 'round'}"/>`)
    t.push(`<line x1="${r2(cx)}" y1="${r2(cy)}" x2="${r2(mx)}" y2="${r2(my)}" stroke="${o.zeiger}" stroke-width="${r2((o.bahnhof ? 6.5 : 4.5) * s)}" stroke-linecap="${o.bahnhof ? 'butt' : 'round'}"/>`)
  }
  t.push(`<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(6 * s)}" fill="${z && !o.leer ? o.zeiger : f}"/>`)
  return t.join('')
}

// Sieben-Segment-Ziffern: a oben, b rechts oben, c rechts unten, d unten, e links unten, f links oben, g Mitte
const SEGMENTE: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg'
}
function ziffer(x: number, y: number, b: number, h: number, z: string, farbe: string): string {
  const d = b * 0.18
  const an = SEGMENTE[z] ?? ''
  const waag = (yy: number): string => `M ${r2(x + d * 0.6)} ${r2(yy)} h ${r2(b - d * 1.2)}`
  const senk = (xx: number, y1: number, y2: number): string => `M ${r2(xx)} ${r2(y1 + d * 0.6)} V ${r2(y2 - d * 0.6)}`
  const seg: Record<string, string> = {
    a: waag(y),
    g: waag(y + h / 2),
    d: waag(y + h),
    f: senk(x, y, y + h / 2),
    b: senk(x + b, y, y + h / 2),
    e: senk(x, y + h / 2, y + h),
    c: senk(x + b, y + h / 2, y + h)
  }
  return Object.entries(seg)
    .map(([k, p]) => `<path d="${p}" stroke="${an.includes(k) ? farbe : '#e9ecef'}" stroke-width="${r2(d)}" stroke-linecap="round" fill="none"/>`)
    .join('')
}

/** Anzeige einer Digitaluhr im Rechteck (x|y, b×h) */
function anzeige(x: number, y: number, b: number, h: number, z: { h: number; m: number } | null, o: UhrStil & { farbe: string; zeiger: string }): string {
  const t: string[] = [`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(b)}" height="${r2(h)}" rx="${r2(h * 0.12)}" fill="#f8f9fa" stroke="${o.farbe}" stroke-width="3"/>`]
  const zb = b * 0.15
  const zh = h * 0.56
  const oben = y + (h - zh) / 2
  const xs = [x + b * 0.08, x + b * 0.27, x + b * 0.54, x + b * 0.73]
  const doppel = `<circle cx="${r2(x + b * 0.485)}" cy="${r2(oben + zh * 0.3)}" r="${r2(zb * 0.13)}" fill="${o.farbe}"/><circle cx="${r2(x + b * 0.485)}" cy="${r2(oben + zh * 0.7)}" r="${r2(zb * 0.13)}" fill="${o.farbe}"/>`
  if (!z || o.leer) {
    // Leere Anzeige: zwei Kästchen zum Eintragen
    t.push(`<rect x="${r2(xs[0] - 2)}" y="${r2(oben)}" width="${r2(xs[1] + zb - xs[0] + 4)}" height="${r2(zh)}" fill="#ffffff" stroke="#868e96" stroke-width="1.5" stroke-dasharray="5 4"/>`)
    t.push(`<rect x="${r2(xs[2] - 2)}" y="${r2(oben)}" width="${r2(xs[3] + zb - xs[2] + 4)}" height="${r2(zh)}" fill="#ffffff" stroke="#868e96" stroke-width="1.5" stroke-dasharray="5 4"/>`)
    t.push(doppel)
    return t.join('')
  }
  const stunde = o.h24 ? z.h : ((z.h + 11) % 12) + 1
  const hh = String(stunde).padStart(2, ' ')
  const mm = String(z.m).padStart(2, '0')
  ;[hh[0], hh[1], mm[0], mm[1]].forEach((c, i) => {
    if (c !== ' ') t.push(ziffer(xs[i], oben, zb, zh, c, o.zeiger))
  })
  t.push(doppel)
  return t.join('')
}

/**
 * Uhr als SVG. `zeit` „3:15" bzw. „15:15" (bei h24 zählt die Stunde 0–23, analog immer 12 Stunden). `zeigerFarbe` färbt
 * Zeiger bzw. Ziffern der Anzeige (Lösungsblatt rot). `groesse` = Breite (Höhe nach Seitenverhältnis).
 */
export function uhrBildSvg(zeit: string, stil: UhrStil = {}, o: { breite?: number; einheit?: string; farbe?: string; zeigerFarbe?: string } = {}): string {
  const art = stil.art ?? 'analog'
  const z = zeit24(zeit)
  if (!z && !stil.leer) return ''
  const f = o.farbe ?? '#1f2933'
  const opt = { ...stil, farbe: f, zeiger: o.zeigerFarbe ?? f }
  const { b, h } = uhrMasse(stil)
  const teile: string[] = []
  if (art === 'digital') teile.push(anzeige(6, 6, 208, 98, z, opt))
  else if (art === 'armband' || art === 'armband-digital') {
    // Armband oben und unten mit Löchern, Gehäuse in der Mitte
    teile.push(`<path d="M 62 0 L 138 0 L 132 92 L 68 92 Z" fill="#ced4da" stroke="${f}" stroke-width="3"/>`)
    teile.push(`<path d="M 68 248 L 132 248 L 138 340 L 62 340 Z" fill="#ced4da" stroke="${f}" stroke-width="3"/>`)
    for (const y of [282, 302, 322]) teile.push(`<circle cx="100" cy="${y}" r="3.5" fill="${f}"/>`)
    teile.push(`<rect x="186" y="160" width="10" height="20" rx="3" fill="${f}"/>`)
    if (art === 'armband') teile.push(`<circle cx="100" cy="170" r="90" fill="${f}"/>`, zifferblatt(100, 170, 0.88, z, opt))
    else teile.push(`<rect x="14" y="92" width="172" height="156" rx="26" fill="${f}"/>`, anzeige(26, 128, 148, 84, z, opt))
  } else if (art === 'wecker') {
    // Glocken, Hammer und Füße
    teile.push(`<path d="M 28 64 A 34 34 0 0 1 82 22 Z" fill="${f}"/>`, `<path d="M 212 64 A 34 34 0 0 0 158 22 Z" fill="${f}"/>`)
    teile.push(`<rect x="114" y="14" width="12" height="22" rx="3" fill="${f}"/>`)
    teile.push(`<line x1="66" y1="214" x2="44" y2="246" stroke="${f}" stroke-width="9" stroke-linecap="round"/>`, `<line x1="174" y1="214" x2="196" y2="246" stroke="${f}" stroke-width="9" stroke-linecap="round"/>`)
    teile.push(`<circle cx="120" cy="140" r="102" fill="${f}"/>`, zifferblatt(120, 140, 0.95, z, opt))
  } else if (stil.hilfe) teile.push(zifferblatt(150, 150, 1, z, opt))
  else teile.push(zifferblatt(100, 100, 1, z, { ...opt, bahnhof: art === 'bahnhof' }))
  const e = o.einheit ?? ''
  const breite = `${r2(o.breite ?? b)}${e}`
  const hoehe = `${r2(((o.breite ?? b) * h) / b)}${e}`
  const text = !z ? 'leer' : `${z.h}:${String(z.m).padStart(2, '0')}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${b} ${h}" width="${breite}" height="${hoehe}" role="img" aria-label="${UHR_ART_NAME[art]}: ${stil.leer ? 'zum Ausfüllen' : text}">${teile.join('')}</svg>`
}

/** Breite auf dem Blatt in mm je Art – Höhe nach Seitenverhältnis (uhrMasse) */
export function uhrBreiteMm(stil: UhrStil = {}): number {
  const art = stil.art ?? 'analog'
  if (art === 'digital') return 32
  if (art === 'armband' || art === 'armband-digital') return 16
  if (art === 'wecker') return 27
  return stil.hilfe ? 40 : 24
}

/** Stil aus beliebigen Daten (KI, gespeichertes Blatt) – nur gesetzte Angaben */
export function uhrStilBereinigt(roh: unknown): UhrStil {
  const r = (roh ?? {}) as Record<string, unknown>
  const art = istUhrArt(r.art) ? r.art : 'analog'
  return {
    ...(art !== 'analog' ? { art } : {}),
    ...(r.leer === true ? { leer: true } : {}),
    ...(r.ohneZiffern === true && !istDigital(art) ? { ohneZiffern: true } : {}),
    ...(r.hilfe === true && art === 'analog' ? { hilfe: true } : {}),
    ...(r.h24 === true && istDigital(art) ? { h24: true } : {})
  }
}

/** Für das Arbeitsblatt (Vorschau, PDF, Word): Größe in mm; leere Uhren auf dem Lösungsblatt mit roten Zeigern bzw. Ziffern */
export function uhrSvgFuerBlatt(zeit: string, stil: UhrStil = {}, loesung = false): string {
  const zeigen = Boolean(loesung && stil.leer)
  return uhrBildSvg(zeit, zeigen ? { ...stil, leer: false } : stil, { breite: uhrBreiteMm(stil), einheit: 'mm', ...(zeigen ? { zeigerFarbe: '#c92a2a' } : {}) })
}
