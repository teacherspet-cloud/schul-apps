/**
 * Freier Baustein „Gestaltet" (14.12.2026): Raster aus Feldern – Aufteilung in Zeilen, Bereinigen der KI-Antwort und
 * Klartext für KI-Zusammenhang und Prüfungen. Gemeinsam für Darstellung (render/baustein/gestaltet.tsx) und Word-Export.
 */
import { newId } from '../../vokabeltest/model/random'
import type { GestaltetBlock, GestaltetFeld, GestaltetFeldArt, WsBlock } from './types'

export const FELD_ARTEN: GestaltetFeldArt[] = ['text', 'linien', 'kaestchen', 'luecke', 'bild', 'sprechblase', 'gitter', 'leer']
export const MAX_SPALTEN = 6
export const MAX_FELDER = 60

/** Mindesthöhe je Art in mm, wenn die KI keine angibt */
export const STANDARD_HOEHE: Record<GestaltetFeldArt, number> = {
  text: 0,
  linien: 17,
  kaestchen: 30,
  luecke: 0,
  bild: 35,
  sprechblase: 18,
  gitter: 0,
  leer: 20
}

const zahl = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

/** Felder in Zeilen packen: jede Zeile füllt höchstens `spalten` Spalten (ein zu breites Feld bekommt eine eigene Zeile) */
export function zeilenVon(felder: GestaltetFeld[], spalten: number): GestaltetFeld[][] {
  const zeilen: GestaltetFeld[][] = []
  let zeile: GestaltetFeld[] = []
  let belegt = 0
  for (const f of felder) {
    const b = Math.min(spalten, Math.max(1, f.breite ?? 1))
    if (belegt + b > spalten && zeile.length) {
      zeilen.push(zeile)
      zeile = []
      belegt = 0
    }
    zeile.push(f)
    belegt += b
  }
  if (zeile.length) zeilen.push(zeile)
  return zeilen
}

/** Wortgitter: Zeilen gleich lang, nur Buchstaben, groß */
export function gitterZeilen(text: string): string[][] {
  const zeilen = text
    .split('\n')
    .map((z) => [...z.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase()])
    .filter((z) => z.length)
  const breite = Math.max(0, ...zeilen.map((z) => z.length))
  return zeilen.map((z) => [...z, ...Array(breite - z.length).fill('')])
}

/** Ein Feld aus der KI-Antwort bereinigen */
export function feldAus(roh: any): GestaltetFeld | null {
  const art: GestaltetFeldArt = FELD_ARTEN.includes(roh?.art) ? roh.art : 'text'
  const text = String(roh?.text ?? '').trim()
  const beschreibung = String(roh?.bild ?? roh?.bildBeschreibung ?? '').trim()
  if (art === 'bild' && !beschreibung && !text) return null
  // Wortgitter: Raster aus den Wörtern der Lösung bauen – die KI verteilt Buchstaben nicht verlässlich
  if (art === 'gitter') {
    const woerter = gitterWoerter(String(roh?.loesung ?? ''))
    if (!woerter.length) return null
    const { zeilen, fehlt } = wortgitterBauen(woerter)
    const drin = woerter.filter((w) => !fehlt.includes(w))
    return { id: newId(), art, text: zeilen.join('\n'), loesung: drin.map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(', '), breite: MAX_SPALTEN }
  }
  const rahmen = ['voll', 'gestrichelt', 'ohne'].includes(roh?.rahmen) ? roh.rahmen : undefined
  const hoehe = Number(roh?.hoeheMm)
  return {
    id: newId(),
    art,
    text: art === 'bild' ? '' : text,
    ...(String(roh?.loesung ?? '').trim() ? { loesung: String(roh.loesung).trim() } : {}),
    ...(Number(roh?.breite) > 1 ? { breite: zahl(roh.breite, 1, MAX_SPALTEN, 1) } : {}),
    ...(hoehe > 0 ? { hoeheMm: zahl(hoehe, 5, 200, STANDARD_HOEHE[art]) } : {}),
    ...(rahmen ? { rahmen } : {}),
    ...(roh?.ausrichtung === 'mitte' ? { ausrichtung: 'mitte' as const } : {}),
    ...(roh?.betont === true ? { betont: true } : {}),
    ...(art === 'bild' ? { bild: { beschreibung: beschreibung || text } } : {})
  }
}

/** Den freien Baustein aus der KI-Antwort bauen; ohne ein einziges Feld gibt es keinen */
export function gestaltetAus(roh: any): GestaltetBlock | null {
  const felder = (Array.isArray(roh?.felder) ? roh.felder : [])
    .slice(0, MAX_FELDER)
    .map(feldAus)
    .filter((f: GestaltetFeld | null): f is GestaltetFeld => Boolean(f))
  if (!felder.length) return null
  return {
    id: newId(),
    type: 'gestaltet',
    title: String(roh?.title ?? '').trim(),
    anweisung: String(roh?.anweisung ?? roh?.instruction ?? '').trim(),
    spalten: zahl(roh?.spalten, 1, MAX_SPALTEN, 2),
    ...(roh?.karten === true ? { karten: true } : {}),
    felder
  }
}

const ART_NAME: Record<GestaltetFeldArt, string> = {
  text: 'Text',
  linien: 'Schreiblinien',
  kaestchen: 'Kästchen',
  luecke: 'Lücke',
  bild: 'Bild',
  sprechblase: 'Sprechblase',
  gitter: 'Wortgitter',
  leer: 'freie Fläche'
}

/** Klartext für den KI-Zusammenhang (describe.ts) und fürs Nachbessern */
export function beschreibeGestaltet(b: GestaltetBlock): string {
  const felder = b.felder
    .map((f, i) => {
      const inhalt = f.art === 'bild' ? f.bild?.beschreibung ?? '' : f.text.replace(/\n/g, ' / ')
      return `  ${i + 1}. ${ART_NAME[f.art]}${(f.breite ?? 1) > 1 ? ` (${f.breite} Spalten)` : ''}: ${inhalt}${f.loesung ? ` [Lösung: ${f.loesung}]` : ''}`
    })
    .join('\n')
  return `Gestalteter Baustein${b.title ? ` „${b.title}"` : ''}, ${b.spalten} Spalten${b.karten ? ', Karten zum Ausschneiden' : ''}${
    b.anweisung ? `\nAnweisung: ${b.anweisung}` : ''
  }\nFelder:\n${felder}`
}

/** Bildfelder, die noch auf die Lehrkraft warten */
export const offeneBilder = (b: GestaltetBlock): GestaltetFeld[] => b.felder.filter((f) => f.art === 'bild' && !f.bild?.dataUrl)

// ---------- Wortgitter: die App baut das Raster, die KI nennt nur die Wörter ----------

const BUCHSTABEN = 'ABCDEFGHIJKLMNOPRSTUVWZ'

/** Wörter aus einer Liste („Hund, Katze; Maus") – nur Buchstaben, groß, ohne Doppelte */
export function gitterWoerter(liste: string): string[] {
  return [
    ...new Set(
      liste
        .split(/[,;\n/]+/)
        .map((w) => w.replace(/[^\p{L}]/gu, '').toUpperCase())
        .filter((w) => w.length >= 2)
    )
  ]
}

/**
 * Baut ein Wortgitter: Wörter waagerecht (links → rechts) und senkrecht (oben → unten), Rest mit Zufallsbuchstaben.
 * Gleiche Wörter + gleicher Zufall = gleiches Gitter. Wörter, die nicht passen, bleiben weg (Rückgabe `fehlt`).
 */
export function wortgitterBauen(woerter: string[], zufall: () => number = Math.random): { zeilen: string[]; fehlt: string[] } {
  const laengste = Math.max(0, ...woerter.map((w) => w.length))
  const groesse = Math.min(16, Math.max(8, laengste + 2, Math.ceil(Math.sqrt(woerter.join('').length * 2.2))))
  const g: string[][] = Array.from({ length: groesse }, () => Array(groesse).fill(''))
  const fehlt: string[] = []
  for (const w of [...woerter].sort((a, b) => b.length - a.length)) {
    if (w.length > groesse) {
      fehlt.push(w)
      continue
    }
    let gesetzt = false
    for (let versuch = 0; versuch < 200 && !gesetzt; versuch++) {
      const senkrecht = zufall() < 0.5
      const r = Math.floor(zufall() * (senkrecht ? groesse - w.length + 1 : groesse))
      const c = Math.floor(zufall() * (senkrecht ? groesse : groesse - w.length + 1))
      const passt = [...w].every((b, i) => {
        const x = senkrecht ? g[r + i][c] : g[r][c + i]
        return x === '' || x === b
      })
      if (!passt) continue
      ;[...w].forEach((b, i) => (senkrecht ? (g[r + i][c] = b) : (g[r][c + i] = b)))
      gesetzt = true
    }
    if (!gesetzt) fehlt.push(w)
  }
  return { zeilen: g.map((z) => z.map((b) => b || BUCHSTABEN[Math.floor(zufall() * BUCHSTABEN.length)]).join('')), fehlt }
}

/** Zellen („zeile,spalte"), in denen die gesuchten Wörter stehen – für die Markierung im Lösungsblatt */
/** Zellen je Wort (erste Fundstelle waagerecht oder senkrecht) – für die Auswertung im Onlinetest */
export function gitterZellenJeWort(raster: string[][], woerter: string[]): Map<string, string[]> {
  const aus = new Map<string, string[]>()
  for (const w of woerter)
    suche: for (let r = 0; r < raster.length; r++)
      for (let c = 0; c < raster[r].length; c++)
        for (const [dr, dc] of [
          [0, 1],
          [1, 0]
        ]) {
          if (![...w].every((b, i) => raster[r + dr * i]?.[c + dc * i] === b)) continue
          aus.set(
            w,
            [...w].map((_, i) => `${r + dr * i},${c + dc * i}`)
          )
          break suche
        }
  return aus
}

/** Felder, die Lernende ausfüllen (Lücke, Linien, Kästchen, leere Sprechblase, Wortgitter) */
export function ausfuellbar(f: GestaltetFeld): boolean {
  if (f.art === 'luecke' || f.art === 'linien' || f.art === 'kaestchen' || f.art === 'gitter') return true
  return f.art === 'sprechblase' && (!f.text.trim() || Boolean(f.loesung?.trim()))
}

/**
 * Zählt der Baustein als nummerierte Aufgabe? Aufgaben immer, gestaltete Bausteine mit Feldern zum Ausfüllen auch
 * (14.12.2026, Entscheidung der Lehrkraft: Nummer wie eine Aufgabe – damit das Schülerblatt sie auswertet). Domino,
 * Karten und Bildvorlagen ohne Felder bleiben ohne Nummer.
 */
export function istNummeriert(b: WsBlock): boolean {
  return b.type === 'task' || (b.type === 'gestaltet' && b.felder.some(ausfuellbar))
}

export function gitterTreffer(raster: string[][], woerter: string[]): Set<string> {
  const treffer = new Set<string>()
  const h = raster.length
  for (const w of woerter) {
    for (let r = 0; r < h; r++)
      for (let c = 0; c < raster[r].length; c++)
        for (const [dr, dc] of [
          [0, 1],
          [1, 0]
        ]) {
          if (![...w].every((b, i) => raster[r + dr * i]?.[c + dc * i] === b)) continue
          ;[...w].forEach((_, i) => treffer.add(`${r + dr * i},${c + dc * i}`))
        }
  }
  return treffer
}
