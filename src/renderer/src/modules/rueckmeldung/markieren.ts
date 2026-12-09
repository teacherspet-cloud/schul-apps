/**
 * Markierungswerkzeuge (09.12.2026, Konzept „Korrigieren wie auf Papier", Etappe 1): Nach dem Markieren einer Stelle –
 * im getippten Text per Auswahl, in der Handschrift per Ziehen über die Wörter – wählt die Lehrkraft, WIE angestrichen
 * wird: Unterstreichen (Fehler), Wellenlinie (Ausdruck), Haken (Lob), Hinweis, Klammer für Passagen, Einfügezeichen,
 * Durchstreichen, Textmarker je Kriterium der Bewertung (Legende im Bogen).
 */
import { MARKER_FARBEN } from './korrekturrand'
import type { Abgabe, Markierung, RandKommentar, Rueckmeldung } from './model/types'

export type WerkzeugId = 'fehler' | 'welle' | 'lob' | 'hinweis' | 'klammer' | 'einfuegen' | 'streichen' | 'marker'

export interface Werkzeug {
  id: WerkzeugId
  label: string
  /** Kurzzeichen auf dem Knopf */
  symbol: string
  hilfe: string
}

export const WERKZEUGE: Werkzeug[] = [
  { id: 'fehler', label: 'Fehler', symbol: 'U̲', hilfe: 'Unterstreichen – Fehler' },
  { id: 'welle', label: 'Ausdruck', symbol: '〰', hilfe: 'Wellenlinie – Ausdruck, Stil, Wortwahl' },
  { id: 'lob', label: 'Lob', symbol: '✓', hilfe: 'Gelungen – grün mit Haken' },
  { id: 'hinweis', label: 'Hinweis', symbol: 'i', hilfe: 'Hinweis oder Frage' },
  { id: 'klammer', label: 'Passage', symbol: '[ ]', hilfe: 'Klammer um eine Passage – Kommentar zum ganzen Abschnitt' },
  { id: 'einfuegen', label: 'Fehlt', symbol: '∧', hilfe: 'Einfügezeichen nach der Stelle – hier fehlt etwas' },
  { id: 'streichen', label: 'Streichen', symbol: 'S̶', hilfe: 'Durchstreichen – überflüssig' },
  { id: 'marker', label: 'Textmarker', symbol: '▮', hilfe: 'Farbig hervorheben – je Kriterium der Bewertung' }
]

/** Ein Textmarker: Farbe und das Kriterium, für das sie steht */
export interface MarkerWahl {
  farbe: string
  kriterium: string
}

/**
 * Textmarker-Farben je Kriterium (abgestimmt): die Kriterien der Bewertungstabelle, sonst die des Bogens („Worauf es
 * ankam"); ohne Kriterien vier freie Farben (Bedeutung steht dann im Kommentar und in der Legende).
 */
export function markerKriterien(r: Rueckmeldung, a: Abgabe): MarkerWahl[] {
  const namen = (r.tabelle?.kriterien.length ? r.tabelle.kriterien.map((k) => k.kriterium) : (a.bogen?.kriterien ?? []).map((k) => k.kriterium))
    .map((n) => n.trim())
    .filter(Boolean)
  const eindeutig = [...new Set(namen)]
  if (!eindeutig.length) return MARKER_FARBEN.slice(0, 4).map((farbe) => ({ farbe, kriterium: '' }))
  return eindeutig.map((kriterium, i) => ({ farbe: MARKER_FARBEN[i % MARKER_FARBEN.length], kriterium }))
}

const MARKIERUNG: Record<WerkzeugId, Markierung> = {
  fehler: 'strich',
  welle: 'welle',
  lob: 'strich',
  hinweis: 'strich',
  klammer: 'klammer',
  einfuegen: 'einfuegen',
  streichen: 'streichen',
  marker: 'marker'
}

/** Was ein Werkzeug am neuen Kommentar setzt (Art, Markierung, ggf. Zeichen und Farbe) */
export function kommentarAus(
  id: WerkzeugId,
  zeichen: { zeichen: string }[],
  marker?: MarkerWahl
): Pick<RandKommentar, 'art' | 'markierung' | 'zeichen' | 'farbe' | 'kriterium'> {
  const art: RandKommentar['art'] = id === 'lob' ? 'lob' : id === 'hinweis' || id === 'klammer' || id === 'marker' ? 'hinweis' : 'fehler'
  const hat = (z: string): boolean => zeichen.some((x) => x.zeichen === z)
  // Einfügen: das übliche Zeichen „^" (etwas fehlt), wenn das Fach es führt
  const z = id === 'einfuegen' && hat('^') ? '^' : undefined
  return {
    art,
    markierung: MARKIERUNG[id],
    ...(z ? { zeichen: z } : {}),
    ...(id === 'marker' && marker ? { farbe: marker.farbe, ...(marker.kriterium ? { kriterium: marker.kriterium } : {}) } : {})
  }
}

/** Werkzeug, mit dem ein Kommentar angestrichen ist (für die Auswahl im Menü der Notiz) */
export function werkzeugVon(k: Pick<RandKommentar, 'art' | 'markierung'>): WerkzeugId {
  switch (k.markierung) {
    case 'welle':
      return 'welle'
    case 'klammer':
    case 'einfuegen':
    case 'streichen':
    case 'marker':
      return k.markierung
  }
  return k.art === 'lob' ? 'lob' : k.art === 'hinweis' ? 'hinweis' : 'fehler'
}

/** Offene Vorschläge der KI am Rand (Etappe 2) */
export const offeneVorschlaege = (b: { rand?: RandKommentar[] } | undefined): RandKommentar[] => (b?.rand ?? []).filter((k) => k.vorschlag)

/** Alle Vorschläge übernehmen bzw. verwerfen (Bogen wird verändert) */
export function vorschlaegeUebernehmen(b: { rand?: RandKommentar[] }): void {
  for (const k of b.rand ?? []) delete k.vorschlag
}
export function vorschlaegeVerwerfen(b: { rand?: RandKommentar[] }): void {
  if (b.rand) b.rand = b.rand.filter((k) => !k.vorschlag)
}

/** Legende der Textmarker im Bogen: je Farbe ihr Kriterium (bzw. der Kommentar, wenn keins gewählt ist) */
export function markerLegende(rand: RandKommentar[]): { farbe: string; name: string }[] {
  const out = new Map<string, string>()
  for (const k of rand) {
    if (k.markierung !== 'marker' || !k.farbe) continue
    const name = (k.kriterium ?? '').trim() || k.text.trim().slice(0, 40)
    if (!out.has(k.farbe) && name) out.set(k.farbe, name)
  }
  return [...out.entries()].map(([farbe, name]) => ({ farbe, name }))
}
