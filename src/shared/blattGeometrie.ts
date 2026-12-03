/**
 * Lineal und Zirkel auf dem freigegebenen Arbeitsblatt (02.12.2026, Wunsch der Lehrkraft; Bedienung abgestimmt:
 * Zirkel „wie echt" – Einstich, Radius aufziehen, Bogen drehen –, Messwerte live und danach klein am Objekt, KI-
 * Rückmeldung als Text mit Messwerten).
 *
 * Gemessen wird in echten Zentimetern des gedruckten Blatts: Die Seiten sind in CSS-Pixeln angelegt (A4 = 794 px
 * breit = 210 mm), und CSS rechnet mit 96 px je Zoll. Dieselben Zahlen sehen die Lernenden, der Ausdruck und die KI.
 *
 * Objekte (shared/blattObjekte.ts):
 *  - Strecke (t: 'strecke'): x/y → x2/y2 in Seitenpixeln.
 *  - Zirkelbogen (t: 'bogen'): Einstich x/y, Radius r in Seitenpixeln, Anfang a1 und Drehung a2 in Grad
 *    (Bildschirmwinkel: 0° = rechts, positiv = im Uhrzeigersinn); |a2| ≥ 360 = ganzer Kreis.
 */
import type { BlattObjekt } from './blattObjekte'

/** Seitenpixel je Zentimeter (CSS: 96 px je Zoll) */
export const PX_JE_CM = 96 / 2.54
/** Längen rasten auf ganze Millimeter ein */
export const PX_JE_MM = PX_JE_CM / 10

/** „4,5 cm" – auf Millimeter genau */
export const cmText = (px: number): string => `${(Math.round((px / PX_JE_CM) * 10) / 10).toFixed(1).replace('.', ',')} cm`
/** Länge in cm auf Millimeter gerundet */
export const cmWert = (px: number): number => Math.round((px / PX_JE_CM) * 10) / 10

/** Winkel einer Strecke zur Waagerechten, wie im Mathematikunterricht: gegen den Uhrzeigersinn, 0°–180° */
export function streckenWinkel(o: { x: number; y: number; x2?: number; y2?: number }): number {
  let w = (Math.atan2(-((o.y2 ?? o.y) - o.y), (o.x2 ?? o.x) - o.x) * 180) / Math.PI
  if (w < 0) w += 180
  if (w >= 180) w -= 180
  return Math.round(w)
}

/** Länge einer Strecke in Seitenpixeln */
export const streckenLaenge = (o: { x: number; y: number; x2?: number; y2?: number }): number => Math.hypot((o.x2 ?? o.x) - o.x, (o.y2 ?? o.y) - o.y)

/** Ist der Bogen ein ganzer Kreis? */
export const istVollkreis = (o: Pick<BlattObjekt, 'a2'>): boolean => Math.abs(o.a2 ?? 360) >= 359.5

/** Punkt auf dem Bogen bei Bildschirmwinkel `grad` */
export const aufKreis = (o: { x: number; y: number; r?: number }, grad: number): { x: number; y: number } => ({
  x: o.x + (o.r ?? 0) * Math.cos((grad * Math.PI) / 180),
  y: o.y + (o.r ?? 0) * Math.sin((grad * Math.PI) / 180)
})

const r1 = (n: number): number => Math.round(n * 10) / 10
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

/** SVG-Pfad des Bogens (ganzer Kreis als zwei Halbbögen) */
export function bogenPfad(o: { x: number; y: number; r?: number; a1?: number; a2?: number }): string {
  const r = o.r ?? 0
  if (istVollkreis(o))
    return `M ${r1(o.x + r)} ${r1(o.y)} A ${r1(r)} ${r1(r)} 0 1 1 ${r1(o.x - r)} ${r1(o.y)} A ${r1(r)} ${r1(r)} 0 1 1 ${r1(o.x + r)} ${r1(o.y)}`
  const a1 = o.a1 ?? 0
  const a2 = o.a2 ?? 0
  const p = aufKreis(o, a1)
  const q = aufKreis(o, a1 + a2)
  return `M ${r1(p.x)} ${r1(p.y)} A ${r1(r)} ${r1(r)} 0 ${Math.abs(a2) > 180 ? 1 : 0} ${a2 > 0 ? 1 : 0} ${r1(q.x)} ${r1(q.y)}`
}

/** Schrift mit weißem Rand – lesbar über Linien und Text des Blatts */
const schild = (x: number, y: number, t: string, farbe: string, extra = '', anker = 'middle'): string =>
  `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${anker}" font-size="11" font-weight="600" font-family="sans-serif" fill="${farbe}" stroke="#ffffff" stroke-width="3" paint-order="stroke" data-mass=""${extra}>${esc(t)}</text>`

/** Beschriftung einer Strecke: Länge an der Mitte, etwas neben der Linie, mitgedreht (nie kopfüber) */
export function streckenMass(o: BlattObjekt): { x: number; y: number; winkel: number; text: string } {
  const x2 = o.x2 ?? o.x
  const y2 = o.y2 ?? o.y
  let winkel = (Math.atan2(y2 - o.y, x2 - o.x) * 180) / Math.PI
  if (winkel > 90) winkel -= 180
  if (winkel < -90) winkel += 180
  const rad = (winkel * Math.PI) / 180
  return { x: (o.x + x2) / 2 + Math.sin(rad) * 8, y: (o.y + y2) / 2 - Math.cos(rad) * 8 + 4, winkel: r1(winkel), text: cmText(streckenLaenge(o)) }
}

/** Strecke als SVG (Blatt, Druck, KI-Bild): Linie, kleine Endstriche, Länge */
export function streckeSvg(o: BlattObjekt): string {
  const f = o.farbe ?? '#1d4ed8'
  const w = o.staerke === 1 ? 1.1 : o.staerke === 3 ? 2.6 : 1.6
  const x2 = o.x2 ?? o.x
  const y2 = o.y2 ?? o.y
  const teile = [`<line x1="${o.x}" y1="${o.y}" x2="${x2}" y2="${y2}" stroke="${f}" stroke-width="${w}" stroke-linecap="round"/>`]
  // Endpunkte als kurze Querstriche – wie beim Zeichnen mit dem Geodreieck
  const l = streckenLaenge(o) || 1
  const nx = (-(y2 - o.y) / l) * 4
  const ny = ((x2 - o.x) / l) * 4
  for (const [px, py] of [
    [o.x, o.y],
    [x2, y2]
  ])
    teile.push(`<line x1="${r1(px - nx)}" y1="${r1(py - ny)}" x2="${r1(px + nx)}" y2="${r1(py + ny)}" stroke="${f}" stroke-width="1"/>`)
  if (!o.ohneMass && l >= 12) {
    const m = streckenMass(o)
    teile.push(schild(m.x, m.y, m.text, f, ` transform="rotate(${m.winkel} ${r1(m.x)} ${r1(m.y)})"`))
  }
  return teile.join('')
}

/** Zirkelbogen als SVG: Bogen, Einstich als kleines Kreuz, Radius am Bogenende */
export function bogenSvg(o: BlattObjekt): string {
  const f = o.farbe ?? '#1d4ed8'
  const w = o.staerke === 1 ? 0.9 : o.staerke === 3 ? 2.2 : 1.3
  const teile = [`<path d="${bogenPfad(o)}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round"/>`]
  teile.push(
    `<path d="M ${r1(o.x - 3)} ${r1(o.y - 3)} L ${r1(o.x + 3)} ${r1(o.y + 3)} M ${r1(o.x - 3)} ${r1(o.y + 3)} L ${r1(o.x + 3)} ${r1(
      o.y - 3
    )}" stroke="${f}" stroke-width="1"/>`
  )
  if (!o.ohneMass) {
    const ende = aufKreis(o, istVollkreis(o) ? -45 : (o.a1 ?? 0) + (o.a2 ?? 0))
    teile.push(schild(ende.x + 6, ende.y - 6, `r = ${cmText(o.r ?? 0)}`, f, '', 'start'))
  }
  return teile.join('')
}

// ---------- Fangpunkte: Enden, Einstiche, Schnittpunkte ----------

export interface Fangpunkt {
  x: number
  y: number
  art: 'ende' | 'einstich' | 'schnitt'
}

/** Schnittpunkte zweier Kreise (Seitenpixel) */
function kreisSchnitt(a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }): { x: number; y: number }[] {
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  if (d < 1e-6 || d > a.r + b.r || d < Math.abs(a.r - b.r)) return []
  const l = (a.r * a.r - b.r * b.r + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, a.r * a.r - l * l))
  const mx = a.x + (l * (b.x - a.x)) / d
  const my = a.y + (l * (b.y - a.y)) / d
  return [
    { x: mx + (h * (b.y - a.y)) / d, y: my - (h * (b.x - a.x)) / d },
    { x: mx - (h * (b.y - a.y)) / d, y: my + (h * (b.x - a.x)) / d }
  ]
}

/** Schnittpunkte einer Strecke mit einem Kreis */
function streckeKreis(s: { x: number; y: number; x2: number; y2: number }, k: { x: number; y: number; r: number }): { x: number; y: number }[] {
  const dx = s.x2 - s.x
  const dy = s.y2 - s.y
  const fx = s.x - k.x
  const fy = s.y - k.y
  const a = dx * dx + dy * dy
  const b = 2 * (fx * dx + fy * dy)
  const c = fx * fx + fy * fy - k.r * k.r
  const disk = b * b - 4 * a * c
  if (a < 1e-6 || disk < 0) return []
  const w = Math.sqrt(disk)
  return [(-b - w) / (2 * a), (-b + w) / (2 * a)].filter((t) => t >= -0.01 && t <= 1.01).map((t) => ({ x: s.x + t * dx, y: s.y + t * dy }))
}

/** Schnittpunkt zweier Strecken */
function streckenSchnitt(a: { x: number; y: number; x2: number; y2: number }, b: { x: number; y: number; x2: number; y2: number }): { x: number; y: number }[] {
  const d = (a.x2 - a.x) * (b.y2 - b.y) - (a.y2 - a.y) * (b.x2 - b.x)
  if (Math.abs(d) < 1e-6) return []
  const t = ((b.x - a.x) * (b.y2 - b.y) - (b.y - a.y) * (b.x2 - b.x)) / d
  const u = ((b.x - a.x) * (a.y2 - a.y) - (b.y - a.y) * (a.x2 - a.x)) / d
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [{ x: a.x + t * (a.x2 - a.x), y: a.y + t * (a.y2 - a.y) }] : []
}

/** Liegt der Bildschirmwinkel `grad` auf dem Bogen? */
function aufBogen(o: BlattObjekt, p: { x: number; y: number }): boolean {
  if (istVollkreis(o)) return true
  const w = (Math.atan2(p.y - o.y, p.x - o.x) * 180) / Math.PI
  const a1 = o.a1 ?? 0
  const a2 = o.a2 ?? 0
  const rel = ((((w - a1) * Math.sign(a2 || 1)) % 360) + 360) % 360
  return rel <= Math.abs(a2) + 2
}

const alsStrecke = (o: BlattObjekt): { x: number; y: number; x2: number; y2: number } => ({ x: o.x, y: o.y, x2: o.x2 ?? o.x, y2: o.y2 ?? o.y })
const alsKreis = (o: BlattObjekt): { x: number; y: number; r: number } => ({ x: o.x, y: o.y, r: o.r ?? 0 })

/**
 * Fangpunkte der Konstruktion: Enden von Strecken und Verbindungslinien, Einstiche, Schnittpunkte von Bögen und
 * Strecken. Daran rasten Lineal und Zirkel ein – so trifft der Zirkel den Schnittpunkt zweier Bögen genau (SSS).
 */
export function fangpunkte(objekte: BlattObjekt[]): Fangpunkt[] {
  const strecken = objekte.filter((o) => o.t === 'strecke' || o.t === 'linie')
  const boegen = objekte.filter((o) => o.t === 'bogen')
  const aus: Fangpunkt[] = []
  for (const s of strecken) aus.push({ x: s.x, y: s.y, art: 'ende' }, { x: s.x2 ?? s.x, y: s.y2 ?? s.y, art: 'ende' })
  for (const b of boegen) aus.push({ x: b.x, y: b.y, art: 'einstich' })
  for (let i = 0; i < boegen.length; i++)
    for (let j = i + 1; j < boegen.length; j++)
      for (const p of kreisSchnitt(alsKreis(boegen[i]), alsKreis(boegen[j])))
        if (aufBogen(boegen[i], p) && aufBogen(boegen[j], p)) aus.push({ ...p, art: 'schnitt' })
  for (const s of strecken)
    for (const b of boegen) for (const p of streckeKreis(alsStrecke(s), alsKreis(b))) if (aufBogen(b, p)) aus.push({ ...p, art: 'schnitt' })
  for (let i = 0; i < strecken.length; i++)
    for (let j = i + 1; j < strecken.length; j++)
      for (const p of streckenSchnitt(alsStrecke(strecken[i]), alsStrecke(strecken[j]))) aus.push({ ...p, art: 'schnitt' })
  return aus
}

/** Nächster Fangpunkt im Umkreis `radius` (Seitenpixel) */
export function fangen(q: { x: number; y: number }, punkte: Fangpunkt[], radius = 12): Fangpunkt | null {
  let best: Fangpunkt | null = null
  let d0 = radius
  for (const p of punkte) {
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    // Schnittpunkte gehen bei gleichem Abstand vor (die gesuchte Ecke)
    if (d < d0 || (best && d <= d0 + 0.5 && p.art === 'schnitt' && best.art !== 'schnitt')) {
      best = p
      d0 = d
    }
  }
  return best
}

/** Länge auf ganze Millimeter: Endpunkt in derselben Richtung so verschieben, dass die Länge glatt ist */
export function aufMillimeter(von: { x: number; y: number }, nach: { x: number; y: number }): { x: number; y: number } {
  const l = Math.hypot(nach.x - von.x, nach.y - von.y)
  if (l < 1e-6) return nach
  const glatt = Math.round(l / PX_JE_MM) * PX_JE_MM
  return { x: von.x + ((nach.x - von.x) / l) * glatt, y: von.y + ((nach.y - von.y) / l) * glatt }
}

/** Richtung auf ganze Grad; nahe 0°/45°/90° … (± 2°) rastet sie dort ein */
export function aufGrad(von: { x: number; y: number }, nach: { x: number; y: number }): { x: number; y: number } {
  const l = Math.hypot(nach.x - von.x, nach.y - von.y)
  let w = (Math.atan2(nach.y - von.y, nach.x - von.x) * 180) / Math.PI
  const glatt = Math.round(w / 45) * 45
  w = Math.abs(w - glatt) <= 2 ? glatt : Math.round(w)
  return { x: von.x + l * Math.cos((w * Math.PI) / 180), y: von.y + l * Math.sin((w * Math.PI) / 180) }
}

// ---------- Für die KI: gemessene Werte ----------

/** Lage in cm vom oberen linken Seitenrand („(3,2|5,1)") */
const lage = (x: number, y: number): string => `(${(x / PX_JE_CM).toFixed(1).replace('.', ',')}|${(y / PX_JE_CM).toFixed(1).replace('.', ',')})`

/** Innenwinkel bei P zwischen Q und R in Grad */
const innenwinkel = (p: { x: number; y: number }, q: { x: number; y: number }, r: { x: number; y: number }): number => {
  const a = Math.atan2(q.y - p.y, q.x - p.x)
  const b = Math.atan2(r.y - p.y, r.x - p.x)
  let d = Math.abs(a - b) * (180 / Math.PI)
  if (d > 180) d = 360 - d
  return d
}

/**
 * Lineal- und Zirkelarbeit in Worten, von der App gemessen (02.12.2026): Längen, Winkel, Radien, Lage in cm, erkannte
 * Dreiecke mit Seiten und Winkeln, und auf welchen Zirkelbögen die Ecken liegen. Die KI liest das statt am Bild zu
 * schätzen; das Seitenbild zeigt zusätzlich die Lage.
 */
export function geometrieText(objekte: BlattObjekt[]): string {
  const strecken = objekte.filter((o) => o.t === 'strecke')
  const boegen = objekte.filter((o) => o.t === 'bogen')
  if (!strecken.length && !boegen.length) return ''
  const zeilen = [`${GEOMETRIE_MARKE}, Lage in cm vom oberen linken Seitenrand, y nach unten):`]
  strecken.forEach((s, i) =>
    zeilen.push(
      `- Lineal-Strecke ${i + 1}: ${cmText(streckenLaenge(s))} von ${lage(s.x, s.y)} nach ${lage(
        s.x2 ?? s.x,
        s.y2 ?? s.y
      )}, Winkel zur Waagerechten ${streckenWinkel(s)}°`
    )
  )
  // Bögen mit gleichem Einstich und gleichem Radius (± 1 mm) sind ein Bogen in mehreren Zügen – etwa erst zu kurz
  // gezogen, dann nachgebessert (03.12.2026). Sie zählen als ein Zirkel, sonst bemängelt die KI einen „doppelten" Bogen.
  const gruppen: BlattObjekt[][] = []
  for (const b of boegen) {
    const g = gruppen.find(
      ([e]) => Math.hypot(e.x - b.x, e.y - b.y) <= PX_JE_MM && Math.abs((e.r ?? 0) - (b.r ?? 0)) <= PX_JE_MM
    )
    if (g) g.push(b)
    else gruppen.push([b])
  }
  gruppen.forEach((g, i) => {
    const [b] = g
    const grad = Math.min(360, g.reduce((s, x) => s + (istVollkreis(x) ? 360 : Math.abs(x.a2 ?? 0)), 0))
    zeilen.push(
      `- Zirkel ${i + 1}: ${grad >= 359.5 ? 'ganzer Kreis' : `Bogen über ${Math.round(grad)}°`} um ${lage(b.x, b.y)} mit r = ${cmText(b.r ?? 0)}${
        g.length > 1 ? ` (in ${g.length} Zügen gezogen, also nachgebessert – zählt als EIN Bogen)` : ''
      }`
    )
  })
  /** Nummern der Zirkel, auf deren Bogen der Punkt liegt */
  const zirkelDurch = (e: { x: number; y: number }): number[] =>
    gruppen
      .map((g, gi) =>
        g.some((b) => Math.abs(Math.hypot(e.x - b.x, e.y - b.y) - (b.r ?? 0)) <= PX_JE_MM && aufBogen(b, e)) ? gi + 1 : 0
      )
      .filter(Boolean)
  // Dreiecke aus drei Strecken, deren Enden sich (± 2 mm) treffen
  const nah = (p: { x: number; y: number }, q: { x: number; y: number }): boolean => Math.hypot(p.x - q.x, p.y - q.y) <= 2 * PX_JE_MM
  const enden = (s: BlattObjekt): { x: number; y: number }[] => [
    { x: s.x, y: s.y },
    { x: s.x2 ?? s.x, y: s.y2 ?? s.y }
  ]
  const gemeinsam = (a: BlattObjekt, b: BlattObjekt): { x: number; y: number } | null => {
    for (const p of enden(a)) for (const q of enden(b)) if (nah(p, q)) return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
    return null
  }
  let n = 0
  for (let i = 0; i < strecken.length && n < 4; i++)
    for (let j = i + 1; j < strecken.length && n < 4; j++)
      for (let k = j + 1; k < strecken.length && n < 4; k++) {
        const e1 = gemeinsam(strecken[i], strecken[j])
        const e2 = gemeinsam(strecken[j], strecken[k])
        const e3 = gemeinsam(strecken[k], strecken[i])
        if (!e1 || !e2 || !e3 || nah(e1, e2) || nah(e2, e3) || nah(e1, e3)) continue
        n++
        const ecken = [e1, e2, e3]
        const auf = ecken.map(zirkelDurch)
        // Bogen um eine Ecke prüft die App selbst: Er passt, wenn er durch eine andere Ecke geht – sein Radius ist dann
        // genau die Seite dorthin. Welche Ecke welchen Radius bekommt, ist frei (gespiegeltes Dreieck ist richtig).
        const umEcken: string[] = []
        ecken.forEach((e) =>
          gruppen.forEach((g, gi) => {
            if (!nah(e, g[0])) return
            const ziel = ecken.find((q) => q !== e && zirkelDurch(q).includes(gi + 1))
            umEcken.push(
              ziel
                ? `Zirkel ${gi + 1} um die Ecke ${lage(e.x, e.y)} mit r = ${cmText(g[0].r ?? 0)} geht durch die Ecke ${lage(ziel.x, ziel.y)} – Radius = Länge dieser Dreiecksseite, also richtig`
                : `Zirkel ${gi + 1} um die Ecke ${lage(e.x, e.y)} mit r = ${cmText(g[0].r ?? 0)} geht durch keine andere Ecke`
            )
          })
        )
        zeilen.push(
          `- Dreieck aus den Strecken ${i + 1}, ${j + 1}, ${k + 1}: Seiten ${[strecken[i], strecken[j], strecken[k]]
            .map((s) => cmText(streckenLaenge(s)))
            .join(', ')}; Innenwinkel ${ecken
            .map((e, m) => `${Math.round(innenwinkel(e, ecken[(m + 1) % 3], ecken[(m + 2) % 3]))}° bei ${lage(e.x, e.y)}`)
            .join(', ')}${
            auf.some((a) => a.length)
              ? `; Ecken auf Zirkelbögen: ${ecken
                  .map((e, m) => (auf[m].length ? `${lage(e.x, e.y)} auf Zirkel ${auf[m].join(' und ')}` : ''))
                  .filter(Boolean)
                  .join('; ')}`
              : ''
          }${umEcken.length ? `; Bögen um die Ecken (von der App geprüft): ${umEcken.join('; ')}` : ''}`
        )
      }
  // Schnittpunkte der Bögen – die markierte Stelle einer Konstruktion
  // (nachgebesserte Bögen liefern denselben Schnittpunkt mehrfach – nur einmal nennen)
  const schnitte = fangpunkte(boegen)
    .filter((p) => p.art === 'schnitt')
    .filter((p, i, alle) => alle.findIndex((q) => Math.hypot(p.x - q.x, p.y - q.y) <= PX_JE_MM) === i)
  if (schnitte.length)
    zeilen.push(
      `- Schnittpunkte der Zirkelbögen: ${schnitte
        .slice(0, 6)
        .map((p) => lage(p.x, p.y))
        .join(', ')}`
    )
  return zeilen.join('\n')
}

/** Anfang der gemessenen Werte in der Antwort – daran erkennt die Anfrage, dass die Konstruktionsregel gilt */
export const GEOMETRIE_MARKE = 'GEOMETRIE (von der App gemessen'

/** Regel für die KI-Rückmeldung (während der Bearbeitung und beim Einreichen) */
export const KONSTRUKTIONS_REGEL =
  '- KONSTRUKTION MIT LINEAL UND ZIRKEL: Die Werte unter „GEOMETRIE" hat die App exakt gemessen – sie sind verbindlich; schätze Längen und Winkel nie am Seitenbild. Toleranz: ±1 mm bei Längen und Radien, ±1° bei Winkeln. Prüfe die verlangten Maße, ob die Figur geschlossen ist und – wenn die Aufgabe eine Konstruktion verlangt – ob die Konstruktion sichtbar ist (z. B. Dreieck aus drei Seiten: Grundseite, Zirkelbögen um ihre Enden mit den beiden anderen Seitenlängen, dritte Ecke im Schnittpunkt der Bögen). Die Lage ist frei: Ein gespiegeltes oder gedrehtes Dreieck ist richtig, und welcher Endpunkt der Grundseite welchen der beiden Radien bekommt, entscheiden die Lernenden – ein Bogen um eine Ecke ist richtig, wenn sein Radius die Länge der Seite von dieser Ecke zur dritten Ecke hat (steht unter „Bögen um die Ecken"); verlange nie, die Radien zu tauschen. Ein Zirkel „in mehreren Zügen gezogen" ist eine Nachbesserung, kein doppelter Bogen – bemängle das nicht. Nenne unter „fehlt" jede Abweichung mit dem gemessenen Wert („Die Seite von (2,0|5,0) nach (6,6|5,0) misst 4,6 cm.", „Um die zweite Ecke fehlt der Zirkelbogen."); die in der Aufgabe vorgegebenen Maße darfst du nennen. Im „schritt" ein konkreter Handgriff mit Lineal oder Zirkel („Stelle den Zirkel auf die verlangte Länge ein und stich in den rechten Endpunkt ein."). Mit dem Stift freihändig Gezeichnetes beurteilst du am Seitenbild nur grob.'
