/**
 * Freihand mit Stift (09.12.2026, Konzept „Korrigieren wie auf Papier", Etappe 5, abgestimmt): eine eigene Ebene
 * über dem Bogen – auf Handschrift und getipptem Text, löschbar und rückgängig zu machen, sichtbar in Ansicht, PDF und
 * Word (auf Handschrift-Seiten ins Seitenbild gezeichnet; bei getipptem Text als schwebendes Bild am Absatz – Word
 * umbricht den Text selbst, die Striche stehen dort deshalb nur ungefähr an derselben Stelle).
 * Zählt nicht in die Bewertung, die KI sieht sie nicht.
 *
 * Ein Strich hängt an seinem Block (Seite der Handschrift bzw. Absatz: `basis` + `von` wie im Seitenplan) und hat
 * Koordinaten in mm ab der linken oberen Ecke des Blocks (Breite des Satzspiegels 180 mm) – so bleibt er beim
 * Umbrechen der Seiten an seiner Stelle.
 */

export type FreihandFarbe = 'rot' | 'gruen' | 'blau'

export interface FreihandStrich {
  id: string
  /** Block: Grundschlüssel und Beginn (wie data-bl-basis / data-bl-von) */
  basis: string
  von: number
  farbe: FreihandFarbe
  /** Strichbreite in mm */
  breite: number
  /** x, y, x, y … in mm (eine Nachkommastelle) */
  punkte: number[]
}

export const FREIHAND_FARBE: Record<FreihandFarbe, string> = { rot: '#c62828', gruen: '#2e7d32', blau: '#1565c0' }
/** Breite des Satzspiegels (Text 124 mm + Rand 56 mm) – so breit ist jeder Block */
export const BLOCK_BREITE_MM = 180

/** Glatter Pfad durch die Punkte (Mittelpunkte als Stützstellen, quadratische Kurven) */
export function pfadD(p: number[]): string {
  if (p.length < 2) return ''
  if (p.length < 6) return `M${p[0]} ${p[1]}L${p[p.length - 2] ?? p[0]} ${p[p.length - 1] ?? p[1]}`
  let d = `M${p[0]} ${p[1]}`
  for (let i = 2; i < p.length - 2; i += 2) {
    const mx = Math.round(((p[i] + p[i + 2]) / 2) * 10) / 10
    const my = Math.round(((p[i + 1] + p[i + 3]) / 2) * 10) / 10
    d += `Q${p[i]} ${p[i + 1]} ${mx} ${my}`
  }
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`
}

/** Punkte ausdünnen: nur Punkte mit mindestens `abstand` mm zum vorigen */
export function ausduennen(p: number[], abstand = 0.4): number[] {
  if (p.length <= 4) return p
  const out = [p[0], p[1]]
  for (let i = 2; i < p.length; i += 2) {
    if (Math.hypot(p[i] - out[out.length - 2], p[i + 1] - out[out.length - 1]) >= abstand || i === p.length - 2) out.push(p[i], p[i + 1])
  }
  return out.map((v) => Math.round(v * 10) / 10)
}

/** Striche eines Blocks: derselbe Grundschlüssel, der passende Teil (größtes `von` ≤ Strich-`von`) */
export function stricheFuer(alle: FreihandStrich[] | undefined, basis: string, von: number, vonListe: number[]): FreihandStrich[] {
  return (alle ?? []).filter((s) => {
    if (s.basis !== basis) return false
    // Der Block, in dem der Strich gezogen wurde, kann beim Umbrechen anders geteilt sein – dann gehört er zum Teil
    // mit dem größten Beginn, der nicht nach seinem liegt
    const passend = vonListe.filter((v) => v <= s.von).sort((a, b) => b - a)[0] ?? vonListe[0]
    return passend === von
  })
}

/** Liegt ein Strich in der Nähe eines Punkts (Radierer)? */
export const strichNahe = (s: FreihandStrich, x: number, y: number, radius = 2): boolean => {
  for (let i = 0; i < s.punkte.length; i += 2) if (Math.hypot(s.punkte[i] - x, s.punkte[i + 1] - y) < radius) return true
  return false
}

const esc = (s: string): string => s.replace(/[<>&"]/g, '')

/** Ebene eines Blocks als SVG (mm-Koordinaten) – leer ohne Striche */
export function freihandSvg(striche: FreihandStrich[]): string {
  if (!striche.length) return ''
  let unten = 10
  for (const s of striche) for (let i = 1; i < s.punkte.length; i += 2) unten = Math.max(unten, s.punkte[i] + 3)
  const h = Math.ceil(unten)
  return `<svg class="bl-fh" viewBox="0 0 ${BLOCK_BREITE_MM} ${h}" style="width:${BLOCK_BREITE_MM}mm;height:${h}mm" aria-hidden="true">${striche
    .map(
      (s) =>
        `<path d="${esc(pfadD(s.punkte))}" fill="none" stroke="${FREIHAND_FARBE[s.farbe] ?? FREIHAND_FARBE.rot}" stroke-width="${
          s.breite
        }" stroke-linecap="round" stroke-linejoin="round"/>`
    )
    .join('')}</svg>`
}

/** Striche um `dy` mm nach unten verschoben (Word: Teil eines Blocks, der dort anders beginnt) */
export const verschoben = (striche: FreihandStrich[], dy: number): FreihandStrich[] =>
  dy ? striche.map((s) => ({ ...s, punkte: s.punkte.map((v, i) => (i % 2 ? Math.round((v + dy) * 10) / 10 : v)) })) : striche

/**
 * Word (09.12.2026): Striche der Absätze des Schülertexts auf die Absatz-Teile des Word-Dokuments verteilen. Das Blatt
 * teilt Absatz `abs-<i>` an gemessenen Stellen (`von` = Zeichen im Absatz), Word an geschätzten. Jeder Strich kommt in
 * den Word-Teil, in dem sein Blatt-Teil beginnt, verschoben um die geschätzten Zeilen dazwischen.
 * `teile`: je Word-Teil der Absatz (Index im Blatt) und sein erstes Zeichen; Ergebnis: Striche je Word-Teil.
 */
export function stricheJeWordTeil(
  alle: FreihandStrich[] | undefined,
  teile: { absatz: number; ab: number }[],
  zeile: { mm: number; zeichen: number }
): FreihandStrich[][] {
  const out: FreihandStrich[][] = teile.map(() => [])
  for (const s of alle ?? []) {
    const m = /^abs-(\d+)$/.exec(s.basis)
    if (!m) continue
    const absatz = Number(m[1])
    let ziel = -1
    teile.forEach((t, j) => {
      if (t.absatz === absatz && t.ab <= s.von) ziel = j
    })
    if (ziel < 0) continue
    const dy = Math.floor((s.von - teile[ziel].ab) / zeile.zeichen) * zeile.mm
    out[ziel].push(...verschoben([s], dy))
  }
  return out
}

/** Gespeicherte Striche bereinigen */
export function stricheBereinigt(roh: unknown): FreihandStrich[] {
  return (Array.isArray(roh) ? roh : [])
    .map((x) => (x ?? {}) as Record<string, unknown>)
    .filter((x) => Array.isArray(x.punkte) && (x.punkte as unknown[]).length >= 2 && typeof x.basis === 'string')
    .slice(0, 2000)
    .map((x, i) => ({
      id: String(x.id ?? `fh-${i}`),
      basis: String(x.basis),
      von: Number(x.von) || 0,
      farbe: (['rot', 'gruen', 'blau'].includes(String(x.farbe)) ? x.farbe : 'rot') as FreihandFarbe,
      breite: Math.max(0.2, Math.min(3, Number(x.breite) || 0.6)),
      punkte: (x.punkte as unknown[]).map((v) => Math.round((Number(v) || 0) * 10) / 10).slice(0, 4000)
    }))
}

/** CSS der Ebene (Teil des Blatt-CSS) */
export const FREIHAND_CSS = `
.bl-block:has(> .bl-fh) { position: relative; }
.bl-fh { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; z-index: 3; }
`
