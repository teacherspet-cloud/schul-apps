/**
 * Gradnetz der Erde als eigene Zeichnung (01.12.2026, Befund der Lehrkraft, Erdkunde Kl. 5 „Gradnetz der Erde"):
 * Gewählt war ein schräger Wikimedia-Globus – Äquator und Nullmeridian nicht hervorgehoben, die Beschriftungspunkte
 * vor der Bildwahl geschätzt (und dann gelöscht). Die Aufgabe „Benenne die drei markierten Linien" ließ offen, welche
 * Linien gemeint sind. Wie Schaltpläne (schaltplan.ts) zeichnet die App dieses Schema selbst: Kugel in
 * Normalansicht (Äquator waagerecht, Nullmeridian senkrecht in der Mitte), Breitenkreise und Längenhalbkreise alle
 * 15°, Äquator und Nullmeridian dick und farbig. Die Beschriftungspunkte sitzen genau auf den gemeinten Linien.
 */
import type { ImageBlock, ImageLabel } from '../model/types'

/** Ein Bild-Baustein, der das Gradnetz auf einer Erdkugel zeigen soll (kein Kartenausschnitt) */
export function istGradnetzSchema(b: Pick<ImageBlock, 'description' | 'caption' | 'search'>): boolean {
  const t = `${b.caption} ${b.description} ${b.search ?? ''}`
  const netz = /gradnetz|graticule|breitenkreis|längen(halb)?kreis|meridian|latitude.*longitude|longitude.*latitude/i.test(t)
  const kugel = /globus|globe|erdkugel|kugel|erde\b|schema/i.test(t)
  // Ausschnitte (Nordatlantik, Europa …) und Karten sind kein Globus-Schema
  const karte = /ausschnitt|atlas|landkarte|weltkarte|stadtplan|nordatlantik|europa|deutschland|planquadrat/i.test(t)
  return netz && kugel && !karte
}

const W = 400
const M = 200
const R = 170
const rad = (g: number): number => (g * Math.PI) / 180
/** Normalansicht: Blick auf 0° Breite, 0° Länge */
const punkt = (breite: number, laenge: number): { x: number; y: number } => ({
  x: M + R * Math.cos(rad(breite)) * Math.sin(rad(laenge)),
  y: M - R * Math.sin(rad(breite))
})
const pfad = (punkte: { x: number; y: number }[]): string =>
  punkte.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')

/**
 * Wo ein Begriff im Schema zu zeigen ist (Bildpunkt in px) – null: nicht eindeutig zeigbar. Liegt der Punkt auf einer
 * WAAGERECHTEN Linie (Äquator, Breitenkreis), läuft die Hinweislinie sonst genau auf ihr entlang: `ausY` ist die Höhe
 * zwischen zwei Gitterlinien, auf der sie das Bild verlässt (kurzer senkrechter Leitweg). Punkte liegen nie auf einer
 * Kreuzung, die Hinweislinien nie auf einer Gitterlinie (Abstand 7,5° zu beiden Nachbarn).
 */
export function gradnetzStelle(begriff: string): { x: number; y: number; ausY?: number } | null {
  const t = begriff.toLowerCase().replace(/-/g, '').replace(/ae/g, 'ä').replace(/ue/g, 'ü')
  const mitAus = (p: { x: number; y: number }, breiteAus: number): { x: number; y: number; ausY: number } => ({ ...p, ausY: punkt(breiteAus, 0).y })
  if (/nordpol/.test(t)) return { x: M, y: M - R }
  if (/südpol|suedpol/.test(t)) return { x: M, y: M + R }
  if (/äquator|aequator/.test(t)) return mitAus(punkt(0, 37.5), 7.5)
  if (/nullmeridian|greenwich/.test(t)) return punkt(37.5, 0)
  if (/breitenkreis|breitengrad|parallelkreis/.test(t)) return mitAus(punkt(45, -37.5), 37.5)
  if (/längenhalbkreis|längenkreis|längengrad|meridian/.test(t)) return punkt(-22.5, 60)
  if (/nordhalbkugel/.test(t)) return punkt(52.5, 22.5)
  if (/südhalbkugel/.test(t)) return punkt(-52.5, 22.5)
  if (/westhalbkugel|westliche halbkugel/.test(t)) return punkt(-7.5, -52.5)
  if (/osthalbkugel|östliche halbkugel/.test(t)) return punkt(-7.5, 82.5)
  return null
}

/** Die Zeichnung als SVG (ohne Schrift – Beschriftungen setzt die App als Linien am Bild) */
export function gradnetzSvg(): string {
  const linien: string[] = []
  const duenn = 'fill="none" stroke="#5b7f99" stroke-width="1.1"'
  for (let b = -75; b <= 75; b += 15) {
    if (b === 0) continue
    linien.push(`<path d="${pfad(Array.from({ length: 37 }, (_, i) => punkt(b, -90 + i * 5)))}" ${duenn}/>`)
  }
  for (let l = -75; l <= 75; l += 15) {
    if (l === 0) continue
    linien.push(`<path d="${pfad(Array.from({ length: 37 }, (_, i) => punkt(-90 + i * 5, l)))}" ${duenn}/>`)
  }
  const aequator = `<path d="${pfad(Array.from({ length: 37 }, (_, i) => punkt(0, -90 + i * 5)))}" fill="none" stroke="#c81e1e" stroke-width="4.5"/>`
  const nullmeridian = `<path d="${pfad(Array.from({ length: 37 }, (_, i) => punkt(-90 + i * 5, 0)))}" fill="none" stroke="#1d4ed8" stroke-width="4.5"/>`
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}">`,
    `<circle cx="${M}" cy="${M}" r="${R}" fill="#e6f2fa" stroke="#24435a" stroke-width="2"/>`,
    ...linien,
    aequator,
    nullmeridian,
    `<circle cx="${M}" cy="${M - R}" r="5" fill="#24435a"/>`,
    `<circle cx="${M}" cy="${M + R}" r="5" fill="#24435a"/>`,
    '</svg>'
  ].join('')
}

const dataUrl = (svg: string): string => {
  const bytes = new TextEncoder().encode(svg)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return `data:image/svg+xml;base64,${btoa(bin)}`
}

/**
 * Bild und Beschriftungen: Für jeden Begriff, den das Schema eindeutig zeigen kann, eine Linie am Bild (`blank`:
 * Schülerblatt leer, Lösung mit Text) bzw. eine Ziffer (`nummeriert`: in Reihenfolge der Begriffe, geschrieben wird
 * auf den Linien der Aufgabe). `fehlend`: Begriffe ohne eindeutige Stelle.
 */
export function gradnetzBild(begriffe: string[], art: 'linien' | 'nummeriert' = 'linien'): { dataUrl: string; labels: ImageLabel[]; fehlend: string[] } {
  const labels: ImageLabel[] = []
  const fehlend: string[] = []
  begriffe.forEach((begriff, i) => {
    const p = gradnetzStelle(begriff)
    if (!p) return void fehlend.push(begriff)
    const pr = (v: number): number => Math.round((v / W) * 1000) / 10
    const x = pr(p.x)
    const y = pr(p.y)
    labels.push({
      id: `gn${i + 1}`,
      text: art === 'linien' ? begriff : String(i + 1),
      x,
      y,
      side: p.x < M ? 'left' : 'right',
      blank: art === 'linien',
      ...(p.ausY !== undefined ? { route: [{ x, y }, { x, y: pr(p.ausY) }] } : {})
    })
  })
  return { dataUrl: dataUrl(gradnetzSvg()), labels, fehlend }
}

const ZAHLWORT = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']

/**
 * Anzahl in der Arbeitsanweisung an die tatsächlich zu beschriftenden Stellen anpassen (01.12.2026, Befund „Benenne
 * die drei markierten Linien" bei sechs Begriffen): „drei leeren Linien" → „sechs leeren Linien".
 */
export function anzahlAnpassen(text: string, n: number): string {
  if (!text || n < 1) return text
  const wort = n < ZAHLWORT.length ? ZAHLWORT[n] : String(n)
  return text.replace(
    /\b(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|\d+)(\s+(?:leeren|markierten|nummerierten|eingezeichneten|hervorgehobenen|gekennzeichneten))?(\s+(?:Linien(?: und Punkte)?|Stellen|Punkte|Teile|Begriffe|Ziffern))/gi,
    (ganz, zahl: string, adj: string | undefined, rest: string) => {
      const ist = /^\d+$/.test(zahl) ? Number(zahl) : ZAHLWORT.indexOf(zahl.toLowerCase())
      return ist === n ? ganz : `${wort}${adj ?? ''}${rest}`
    }
  )
}
