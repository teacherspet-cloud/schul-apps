/**
 * Markierungen auf der Handschrift (09.12.2026, abgestimmt: „Rotstift wie von Hand"): an der Stelle rot unterstrichen
 * (Wellenlinie bei Ausdruck/Stil, grün mit Haken bei Lob), die Verbesserung klein darüber, Zeichen und Kommentar am
 * Rand auf Höhe der Zeile. Gemeinsam für Ansicht, PDF (HTML) und Bearbeiten; Word zeichnet dasselbe ins Bild (scanBild.ts).
 */
import type { NummerierterKommentar } from '../korrekturrand'
import type { RandKommentar } from '../model/types'
import type { Stelle } from './lage'

/** Breite des Seitenbilds auf dem Blatt (Textspalte ohne ihren rechten Innenabstand) */
export const SCAN_BREITE_MM = 124 - 3.5
/** Abstand des Bildes zur Oberkante seines Blocks (.bl-scanbild margin-top) */
const BILD_OBEN_MM = 1

/**
 * Verbesserung über dem Wort nur, wenn zwischen den Zeilen Platz ist (Zeile auf dem Blatt mindestens 7 mm hoch) – sonst
 * steht sie am Rand neben dem Zeichen („R: with"). Befund am echten iPad-Review 09.12.2026: Auf dem Bogen ist die Seite
 * verkleinert, eine Schreibzeile knapp 5 mm hoch; darüber geschrieben verdeckte die Verbesserung die Zeile darüber.
 */
export const VERBESSERUNG_OBEN_MM = 7
export function verbesserungOben(k: Pick<RandKommentar, 'verbesserung' | 'stellen'>, hoeheMm: number): boolean {
  const st = k.stellen?.[0]
  return Boolean(k.verbesserung && st && (st.h / 100) * hoeheMm >= VERBESSERUNG_OBEN_MM)
}
/** Verbesserung am Rand (statt über dem Wort) */
export const verbesserungAmRand = (k: Pick<RandKommentar, 'verbesserung' | 'stellen'>, hoeheMm: number): boolean =>
  Boolean(k.verbesserung) && !verbesserungOben(k, hoeheMm)

/** Hat der Kommentar Stellen auf der Handschrift? Dann ohne Nummer, wie von Hand */
export const anDerHandschrift = (k: Pick<RandKommentar, 'stellen'>): boolean => Boolean(k.stellen?.length)

/** Höhe des Seitenbilds in mm bei bekanntem Seitenverhältnis (Höhe/Breite; ohne Angabe A4) */
export const scanHoeheMm = (verhaeltnis?: number): number => SCAN_BREITE_MM * (verhaeltnis && verhaeltnis > 0.3 && verhaeltnis < 3 ? verhaeltnis : 297 / 210)

/** Geschätzte Höhe einer Randnotiz in mm (Handschrift-Schrift, Randbreite 52 mm) */
export function notizHoeheMm(text: string, gross = false, mass = 1): number {
  const zeichenJeZeile = (gross ? 23 : 31) / mass
  const zeilen = Math.max(1, Math.ceil(text.length / zeichenJeZeile))
  const zeile = (gross ? 14 : 10.5) * 0.3528 * 1.22 * mass
  return zeilen * zeile + 1.5
}

export interface RandLage {
  /** Oberkante in mm ab Oberkante des Blocks */
  oben: number
  /** Schriftmaß (1 = normal, kleiner bei vollem Rand) */
  mass: number
}

/**
 * Randnotizen auf Höhe ihrer Zeile – überlappende rutschen nach unten; reicht der Rand nicht, rücken sie von unten
 * wieder hoch und werden notfalls kleiner. `text` liefert den angezeigten Text je Notiz (für die Höhe).
 */
export function randLagen(notizen: NummerierterKommentar[], hoeheMm: number, text: (k: RandKommentar) => string, gross = false): Map<string, RandLage> {
  const out = new Map<string, RandLage>()
  const liste = notizen.map((g) => ({
    id: g.k.id,
    soll: BILD_OBEN_MM + ((g.k.stellen?.[0] ? g.k.stellen[0].y : (g.k.y ?? 50) - 2) / 100) * hoeheMm,
    t: `${g.k.zeichen ? `${g.k.zeichen}: ` : ''}${verbesserungAmRand(g.k, hoeheMm) ? `${g.k.verbesserung} – ` : ''}${text(g.k)}`
  }))
  liste.sort((a, b) => a.soll - b.soll)
  const unten = BILD_OBEN_MM + hoeheMm
  for (const mass of [1, 0.9, 0.8, 0.7]) {
    const hoehe = liste.map((x) => notizHoeheMm(x.t, gross, mass))
    const oben: number[] = []
    liste.forEach((x, i) => (oben[i] = Math.max(x.soll, i ? oben[i - 1] + hoehe[i - 1] : 0)))
    // Unten über den Rand? Von unten her hochschieben
    for (let i = liste.length - 1; i >= 0; i--) {
      const grenze = i === liste.length - 1 ? unten : oben[i + 1]
      if (oben[i] + hoehe[i] > grenze) oben[i] = grenze - hoehe[i]
    }
    if (!liste.length || oben[0] >= 0 || mass === 0.7) {
      liste.forEach((x, i) => out.set(x.id, { oben: Math.round(Math.max(0, oben[i]) * 10) / 10, mass }))
      return out
    }
  }
  return out
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Art der Linie unter der Stelle */
export type StrichStil = 'lob' | 'wellig' | 'hinweis' | 'fehler'

/** Lage-Stil eines Kastens (Prozent der Seite) */
export const kastenStil = (s: Stelle): string => `left:${s.x}%;top:${s.y}%;width:${s.w}%;height:${s.h}%`

/** Markierungen einer Seite als HTML (über dem Bild, absolut in Prozent) */
export function markenHtml(notizen: NummerierterKommentar[], seite: number, stil: (g: NummerierterKommentar) => StrichStil, hoeheMm: number): string {
  const out: string[] = []
  for (const g of notizen) {
    const k = g.k
    const stellen = (k.stellen ?? []).filter((s) => s.seite === seite)
    if (!stellen.length) {
      // Ohne Stelle in der Handschrift: nummerierter Marker an der Schätzung (wie bisher)
      if ((k.seite ?? 0) === seite) out.push(`<span class="bl-marker ${k.art}" style="left:${k.x ?? 50}%;top:${k.y ?? 50}%">${g.nr}</span>`)
      continue
    }
    const s = stil(g)
    stellen.forEach((st, i) => {
      out.push(`<span class="bl-hs-stelle ${s}" style="${kastenStil(st)}" data-hs-stelle="${esc(k.id)}"></span>`)
      if (i === 0 && verbesserungOben(k, hoeheMm)) out.push(`<span class="bl-hs-verb" style="left:${st.x}%;top:${st.y}%">${esc(k.verbesserung ?? '')}</span>`)
      if (i === stellen.length - 1 && k.art === 'lob') out.push(`<span class="bl-hs-haken" style="left:${st.x + st.w}%;top:${st.y}%">✓</span>`)
    })
  }
  return out.join('')
}

/** Stil der Markierungen – Teil des Blatt-CSS (blattLayout.ts) */
export const HANDSCHRIFT_CSS = `
.bl-hs-stelle { position: absolute; pointer-events: none; box-sizing: border-box; }
.bl-hs-stelle::after { content: ''; position: absolute; left: -0.5mm; right: -0.5mm; bottom: -0.6mm; height: 0.55mm; background: var(--rot); border-radius: 0.3mm; opacity: 0.9; }
.bl-hs-stelle.hinweis::after { height: 0.35mm; }
.bl-hs-stelle.lob::after { background: var(--gruen); height: 0.6mm; }
.bl-hs-stelle.wellig::after { height: 1.6mm; bottom: -1.3mm; background: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='6' viewBox='0 0 12 6'%3E%3Cpath d='M0 3 Q3 0 6 3 T12 3' fill='none' stroke='%23c62828' stroke-width='1.4'/%3E%3C/svg%3E");
  background-size: 2.4mm 1.6mm; background-repeat: repeat-x; }
/* Verbesserung klein zwischen die Zeilen, auf der Schreiblinie über dem Wort – rote Schrift über der Tinte wie beim
   Rotstift, nur mit feinem hellem Rand (ein heller Grund verdeckte Wörter der Zeile darüber) */
.bl-hs-verb { position: absolute; transform: translate(-0.2mm, -58%); font-family: var(--hand); color: var(--rot); font-size: 9pt; line-height: 1; white-space: nowrap;
  text-shadow: 0 0 0.35mm #fff, 0 0 0.35mm #fff; pointer-events: none; }
.blatt.gross .bl-hs-verb { font-size: 11pt; }
.bl-hs-haken { position: absolute; transform: translate(0.6mm, -20%); font-family: var(--hand); color: var(--gruen); font-size: 13pt; font-weight: 700; line-height: 1; pointer-events: none; }
.bl-scan .bl-rand.bl-hs-rand { position: relative; padding: 0; }
.bl-hs-rand .bl-hs-vr { font-weight: 700; }
.bl-hs-rand .bl-notiz { position: absolute; left: 4mm; right: 0; margin: 0; font-size: calc(var(--nf) * var(--mass, 1)); }
`
