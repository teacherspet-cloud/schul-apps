/**
 * Weitere Frageformate für Hörtexte (16.12.2026, abgestimmt nach Recherche: IQB/VERA, Cambridge A2 Key/B1 Preliminary,
 * Abitur-Hörverstehen): Richtig/Falsch (optional „nicht gesagt"), Zuordnen, Notizen/Lücken ergänzen, Reihenfolge ordnen.
 *
 * Eine Kontrollfrage dieser Arten ist ein kleiner Aufgabenblock: `frage` ist die Arbeitsanweisung, die Einträge stehen in
 * eigenen Feldern. Die Lösung bleibt auf dem Server (`oeffentlicheFrage`), geprüft wird dort (`pruefeAntwort`).
 * Ohne Oberfläche prüfbar (tests/hoerFragen.test.ts).
 */

export type NeueFrageArt = 'rf' | 'zuordnen' | 'luecke' | 'reihe'
export type FrageArt = 'mc' | 'offen' | NeueFrageArt

export const FRAGE_ARTEN: { art: FrageArt; name: string; kurz: string }[] = [
  { art: 'mc', name: 'Auswahlfrage', kurz: 'Auswahl' },
  { art: 'rf', name: 'Richtig / falsch', kurz: 'R/F' },
  { art: 'zuordnen', name: 'Zuordnen', kurz: 'Zuordnen' },
  { art: 'luecke', name: 'Notizen / Lücken ergänzen', kurz: 'Lücken' },
  { art: 'reihe', name: 'Reihenfolge ordnen', kurz: 'Reihenfolge' },
  { art: 'offen', name: 'Offene Aufgabe', kurz: 'Offen' }
]

export const frageArtName = (art: FrageArt | undefined): string => FRAGE_ARTEN.find((a) => a.art === (art ?? 'mc'))?.name ?? 'Auswahlfrage'

/** r = richtig, f = falsch, n = nicht gesagt */
export type RfWert = 'r' | 'f' | 'n'

/** Felder der neuen Arten (an Kontrollfrage angehängt) */
export interface FrageFelder {
  /** rf: Aussagen mit Lösung */
  aussagen?: { text: string; loesung?: RfWert }[]
  /** rf: dritte Spalte „nicht gesagt" */
  mitNicht?: boolean
  /** zuordnen: Ziele (z. B. Sprecher), Einträge (Aussagen) und je Eintrag der Index des Ziels (-1 = passt zu keinem) */
  ziele?: string[]
  eintraege?: string[]
  zuordnung?: number[]
  /** luecke: Zeilen „vor ___ nach" mit erlaubten Antworten */
  luecken?: { vor: string; nach: string; antworten: string[] }[]
  /** reihe: Schritte in der richtigen Reihenfolge */
  schritte?: string[]
}

type Frage = FrageFelder & { id: string; art?: FrageArt; optionen: string[]; richtig: number; erklaerung?: string }

const MAX = 10

/** Gemischte Reihenfolge, für Server und Seite gleich (aus der Kennung der Frage) */
export function mischung(id: string, n: number): number[] {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  const p = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    const j = h % (i + 1)
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  // Nie zufällig schon richtig (ab drei Schritten)
  if (n > 2 && p.every((x, i) => x === i)) p.push(p.shift() as number)
  return p
}

/** Felder ohne Lösung – für die Seite der Lernenden */
export function oeffentlicheFelder(f: Frage): FrageFelder {
  switch (f.art) {
    case 'rf':
      return { aussagen: (f.aussagen ?? []).map((a) => ({ text: a.text })), mitNicht: Boolean(f.mitNicht) }
    case 'zuordnen':
      return { ziele: f.ziele ?? [], eintraege: f.eintraege ?? [] }
    case 'luecke':
      return { luecken: (f.luecken ?? []).map((l) => ({ vor: l.vor, nach: l.nach, antworten: [] })) }
    case 'reihe': {
      const s = f.schritte ?? []
      return { schritte: mischung(f.id, s.length).map((i) => s[i]) }
    }
    default:
      return {}
  }
}

/** Antwort vergleichen: Groß/klein, Satzzeichen und doppelte Leerzeichen egal; ab 5 Buchstaben ein Tippfehler erlaubt */
export function textPasst(eingabe: string, erlaubt: string[]): boolean {
  const n = (s: string): string =>
    s
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[’'`´]/g, "'")
      .replace(/[.,;:!?"„“”()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const e = n(eingabe)
  if (!e) return false
  return erlaubt.some((a) => {
    const z = n(a)
    if (!z) return false
    if (z === e) return true
    return z.replace(/\s/g, '').length >= 5 && abstand(z, e) <= 1
  })
}

/** Tippabstand mit Vertauschung zweier Nachbarbuchstaben als EIN Fehler (Damerau, eingeschränkt) */
function abstand(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const k = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + k)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

export interface Pruefung {
  richtig: boolean
  /** Auswahl: Index der Lösung; neue Arten: -1 */
  loesung: number
  erklaerung?: string
  /** Neue Arten: je Eintrag richtig/falsch */
  teile?: boolean[]
  /** Neue Arten: Auflösung zum Anzeigen (rf: Werte, zuordnen: Ziel-Index, luecke: erste Antwort, reihe: Texte in richtiger Reihenfolge) */
  aufloesung?: (string | number)[]
}

/**
 * Antwort prüfen. `wahl`: Auswahl = Zahl; rf = ['r','f',…]; zuordnen = Ziel-Index je Eintrag; luecke = Texte;
 * reihe = Indizes der GEMISCHTEN Liste in der gewählten Reihenfolge.
 */
export function pruefeAntwort(f: Frage, wahl: unknown): Pruefung {
  const erkl = f.erklaerung ? { erklaerung: f.erklaerung } : {}
  const liste = Array.isArray(wahl) ? (wahl as unknown[]) : []
  const fertig = (teile: boolean[], aufloesung: (string | number)[]): Pruefung => ({
    richtig: teile.length > 0 && teile.every(Boolean),
    loesung: -1,
    teile,
    aufloesung,
    ...erkl
  })
  switch (f.art) {
    case 'offen':
      return { richtig: true, loesung: -1, ...erkl }
    case 'rf': {
      const a = f.aussagen ?? []
      return fertig(
        a.map((x, i) => liste[i] === x.loesung),
        a.map((x) => x.loesung ?? '')
      )
    }
    case 'zuordnen': {
      const z = f.zuordnung ?? []
      return fertig(
        (f.eintraege ?? []).map((_, i) => Number(liste[i]) === (z[i] ?? -1)),
        (f.eintraege ?? []).map((_, i) => z[i] ?? -1)
      )
    }
    case 'luecke': {
      const l = f.luecken ?? []
      return fertig(
        l.map((x, i) => textPasst(String(liste[i] ?? ''), x.antworten)),
        l.map((x) => x.antworten[0] ?? '')
      )
    }
    case 'reihe': {
      const s = f.schritte ?? []
      const p = mischung(f.id, s.length)
      // gewählte Reihenfolge in Originalindizes; richtig je Platz
      const gewaehlt = liste.map((x) => p[Number(x)])
      return fertig(
        s.map((_, i) => gewaehlt[i] === i),
        s
      )
    }
    default: {
      const w = Number(wahl)
      return { richtig: w === f.richtig, loesung: f.richtig, ...erkl }
    }
  }
}

/** Ist die Frage vollständig (sonst nicht an Lernende)? */
export function frageVollstaendig(f: Frage & { frage: string }): boolean {
  switch (f.art) {
    case 'rf':
      return (f.aussagen ?? []).filter((a) => a.text.trim()).length >= 2
    case 'zuordnen':
      return (f.ziele ?? []).filter((z) => z.trim()).length >= 2 && (f.eintraege ?? []).filter((e) => e.trim()).length >= 2
    case 'luecke':
      return (f.luecken ?? []).some((l) => l.antworten.some((a) => a.trim()))
    case 'reihe':
      return (f.schritte ?? []).filter((s) => s.trim()).length >= 3
    case 'offen':
      return Boolean(f.frage.trim())
    default:
      return Boolean(f.frage.trim()) && f.optionen.filter((o) => o.trim()).length >= 2
  }
}

/** KI-Felder einer neuen Art lesen und begrenzen (unbrauchbar → null) */
export function felderAusKi(art: NeueFrageArt, roh: Record<string, unknown>): FrageFelder | null {
  const s = (x: unknown, max = 300): string => (typeof x === 'string' ? x.trim().slice(0, max) : '')
  const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
  if (art === 'rf') {
    const mitNicht = Boolean(roh.mitNicht)
    const aussagen = arr(roh.aussagen)
      .map((a) => a as { text?: unknown; loesung?: unknown })
      .map((a) => ({ text: s(a.text), loesung: (['r', 'f', 'n'].includes(String(a.loesung)) ? String(a.loesung) : '') as RfWert }))
      .filter((a) => a.text && a.loesung && (mitNicht || a.loesung !== 'n'))
      .slice(0, MAX)
    return aussagen.length >= 2 ? { aussagen, mitNicht } : null
  }
  if (art === 'zuordnen') {
    const ziele = arr(roh.ziele)
      .map((z) => s(z, 120))
      .filter(Boolean)
      .slice(0, 8)
    const paare = arr(roh.eintraege)
      .map((e) => e as { text?: unknown; ziel?: unknown })
      .map((e) => ({ text: s(e.text), ziel: Number(e.ziel) }))
      .filter((e) => e.text && Number.isInteger(e.ziel) && e.ziel >= 0 && e.ziel <= ziele.length)
      .slice(0, MAX)
    // KI zählt ab 1, 0 = passt zu keinem
    return ziele.length >= 2 && paare.length >= 2 ? { ziele, eintraege: paare.map((p) => p.text), zuordnung: paare.map((p) => p.ziel - 1) } : null
  }
  if (art === 'luecke') {
    const luecken = arr(roh.luecken)
      .map((l) => l as { vor?: unknown; nach?: unknown; antworten?: unknown })
      .map((l) => ({
        vor: s(l.vor),
        nach: s(l.nach),
        antworten: arr(l.antworten)
          .map((a) => s(a, 60))
          .filter(Boolean)
          .slice(0, 5)
      }))
      .filter((l) => (l.vor || l.nach) && l.antworten.length)
      .slice(0, MAX)
    return luecken.length ? { luecken } : null
  }
  const schritte = arr(roh.schritte)
    .map((x) => s(x))
    .filter(Boolean)
    .slice(0, 8)
  return schritte.length >= 3 ? { schritte } : null
}
