/**
 * KI-Schlagwörter für Hörtexte und Lernvideos (16.12.2026, abgestimmt mit der Lehrkraft): vier Arten – Thema/Wortfeld,
 * Sprachmittel/Grammatik, Textsorte + Sprecher, Kompetenz + Niveau. Die KI liest Skript bzw. Transkript; Sprecherzahl
 * und GER-Niveau kommen ohne KI aus den Daten. Von Hand entfernte KI-Schlagwörter bleiben entfernt, eigene bleiben stehen,
 * auch wenn die KI nach einer Skriptänderung neu verschlagwortet.
 *
 * Reine Funktionen (Hauptprozess, Server, Oberfläche, Tests).
 */
import type { StructuredRequest } from './types'

export type SchlagwortArt = 'thema' | 'sprachmittel' | 'textsorte' | 'kompetenz'

export const SCHLAGWORT_ARTEN: { art: SchlagwortArt; name: string; farbe: string }[] = [
  { art: 'thema', name: 'Thema', farbe: 'blue' },
  { art: 'sprachmittel', name: 'Sprachmittel', farbe: 'grape' },
  { art: 'textsorte', name: 'Textsorte', farbe: 'teal' },
  { art: 'kompetenz', name: 'Kompetenz & Niveau', farbe: 'orange' }
]

export interface Schlagwort {
  art: SchlagwortArt
  text: string
}

/** Gespeicherte Schlagwörter eines Mediums */
export interface MedienSchlagwoerter {
  /** „h:<Schlüssel des Hörtexts>" bzw. „v:<Lernvideo-Id>" */
  id: string
  /** Fingerabdruck der Quelle, aus der die KI-Schlagwörter stammen (anders = neu verschlagworten) */
  fp: string
  ki: Schlagwort[]
  eigene: Schlagwort[]
  /** Von Hand entfernte KI-Schlagwörter (swSchluessel) */
  entfernt: string[]
  geaendert: string
}

/** Was die KI über ein Medium erfährt */
export interface MedienQuelle {
  id: string
  /** „Hörtext" | „Erklärfilm" | „Videodatei" … */
  art: string
  titel: string
  fach: string
  jahrgang: number | null
  thema: string
  lernziel: string
  textSorte: string
  /** Skript, Sprechtext oder Transkript */
  text: string
}

const ARTEN = new Set<string>(SCHLAGWORT_ARTEN.map((a) => a.art))
const MAX_JE_ART = 3
const MAX_LAENGE = 40
/** So viel Text je Medium geht an die KI (Anfang reicht für Thema und Sprachmittel) */
const TEXT_JE_MEDIUM = 1800
/** So viele Medien teilen sich eine Anfrage */
export const SCHLAGWORT_BUENDEL = 6

export const swSchluessel = (s: Schlagwort): string => `${s.art}|${s.text.trim().toLowerCase()}`

const istObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Ein Schlagwort säubern: Art bekannt, Text kurz, ohne Anführungszeichen und Raute */
export function schlagwortBereinigt(roh: unknown): Schlagwort | null {
  if (!istObj(roh) || typeof roh.text !== 'string' || !ARTEN.has(String(roh.art))) return null
  const text = roh.text
    .replace(/[#„“"«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LAENGE)
    .trim()
  return text ? { art: roh.art as SchlagwortArt, text } : null
}

/** Ohne Doppelte (Groß/klein egal), höchstens `max` je Art */
export function ohneDoppelte(liste: Schlagwort[], max = Infinity): Schlagwort[] {
  const gesehen = new Set<string>()
  const jeArt = new Map<SchlagwortArt, number>()
  const aus: Schlagwort[] = []
  for (const s of liste) {
    const k = swSchluessel(s)
    if (gesehen.has(k) || (jeArt.get(s.art) ?? 0) >= max) continue
    gesehen.add(k)
    jeArt.set(s.art, (jeArt.get(s.art) ?? 0) + 1)
    aus.push(s)
  }
  return aus
}

const liste = (x: unknown): Schlagwort[] => (Array.isArray(x) ? x.map(schlagwortBereinigt).filter((s): s is Schlagwort => Boolean(s)) : [])

/** Für die Ablage: nur gültige Einträge, begrenzte Größe */
export function eintragBereinigt(roh: unknown): MedienSchlagwoerter | null {
  if (!istObj(roh) || typeof roh.id !== 'string' || !/^[hv]:.{1,200}$/.test(roh.id)) return null
  return {
    id: roh.id,
    fp: typeof roh.fp === 'string' ? roh.fp.slice(0, 64) : '',
    ki: ohneDoppelte(liste(roh.ki), MAX_JE_ART),
    eigene: ohneDoppelte(liste(roh.eigene)).slice(0, 30),
    entfernt: Array.isArray(roh.entfernt) ? roh.entfernt.filter((x): x is string => typeof x === 'string').slice(0, 50) : [],
    geaendert: typeof roh.geaendert === 'string' ? roh.geaendert : new Date().toISOString()
  }
}

/** Die sichtbaren Schlagwörter: KI ohne entfernte, dazu die eigenen und die aus den Daten */
export function schlagwoerterVon(m: MedienSchlagwoerter | undefined, ausDaten: Schlagwort[] = []): Schlagwort[] {
  const weg = new Set(m?.entfernt ?? [])
  return ohneDoppelte([...ausDaten, ...(m?.ki ?? []).filter((s) => !weg.has(swSchluessel(s))), ...(m?.eigene ?? [])])
}

/** Schlagwörter ohne KI: Sprecherzahl (Textsorte) und GER-Niveau (Kompetenz & Niveau) */
export function schlagwoerterAusDaten(d: { sprecher?: number; niveau?: string }): Schlagwort[] {
  const aus: Schlagwort[] = []
  if (d.sprecher && d.sprecher > 1) aus.push({ art: 'textsorte', text: `${d.sprecher} Sprecher` })
  const niveau = d.niveau?.trim().match(/^(Pre-?)?[ABC][12](\+)?$/i)?.[0]
  if (niveau) aus.push({ art: 'kompetenz', text: niveau.toUpperCase().replace('PRE', 'Pre') })
  return aus
}

/** Fingerabdruck der Quelle (FNV-1a über Thema, Lernziel, Textsorte und Text) */
export function quellenFingerabdruck(q: MedienQuelle): string {
  const s = [q.thema, q.lernziel, q.textSorte, q.text].map((x) => x.replace(/\s+/g, ' ').trim()).join('|')
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `${h.toString(36)}${s.length.toString(36)}`
}

/** Genug Inhalt, dass Schlagwörter Sinn ergeben? */
export const verschlagwortbar = (q: MedienQuelle): boolean => q.text.trim().length >= 60 || (q.thema.trim().length >= 3 && q.lernziel.trim().length >= 10)

const SYSTEM = `Du verschlagwortest Hörtexte und Lernvideos für die Materialübersicht einer Lehrkraft. Die Schlagwörter dienen als Filter: kurz, einheitlich, wiederverwendbar – keine Sätze.

Je Medium:
- thema: 1–3 Themen oder Wortfelder auf Deutsch, allgemein genug, dass mehrere Medien sie teilen („Schulalltag", „Freizeit", „Weimarer Republik", „Bruchrechnung"). Nicht den Titel wiederholen.
- sprachmittel: 0–3 Grammatik- oder Sprachmittel, die im Text erkennbar im Mittelpunkt stehen, mit der üblichen Schulbezeichnung (Englisch englisch: „simple past", „going to-future", „comparison of adjectives"; Französisch/Spanisch/Latein deutsch: „Passé composé", „Pretérito indefinido", „AcI"). Bei Sachfächern und Deutsch ohne Grammatikschwerpunkt leer lassen.
- textsorte: genau 1 Textsorte („Dialog", „Interview", „Durchsage", „Nachricht", „Erzählung", „Telefonat", „Erklärfilm", „Vortrag"). Die Sprecherzahl NICHT nennen.
- kompetenz: 1–2 Kompetenzen bzw. Hörverstehensarten („Globalverstehen", „Detailverstehen", „Selektives Verstehen", „Einführung", „Wiederholung", „Übung"). Kein GER-Niveau nennen.
Gib für jede gelieferte id genau einen Eintrag zurück.`

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['medien'],
  properties: {
    medien: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'thema', 'sprachmittel', 'textsorte', 'kompetenz'],
        properties: {
          id: { type: 'string' },
          thema: { type: 'array', items: { type: 'string' } },
          sprachmittel: { type: 'array', items: { type: 'string' } },
          textsorte: { type: 'array', items: { type: 'string' } },
          kompetenz: { type: 'array', items: { type: 'string' } }
        }
      }
    }
  }
}

/** Eine Anfrage für bis zu SCHLAGWORT_BUENDEL Medien – mit dem sparsamsten Modell */
export function schlagwortAnfrage(quellen: MedienQuelle[]): StructuredRequest {
  const user = quellen
    .map((q) =>
      [
        `### id: ${q.id}`,
        `Art: ${q.art}${q.textSorte ? ` (${q.textSorte})` : ''}`,
        `Titel: ${q.titel}`,
        `Fach: ${q.fach || 'unbekannt'}${q.jahrgang ? `, Klasse ${q.jahrgang}` : ''}`,
        q.thema && `Thema: ${q.thema}`,
        q.lernziel && `Lernziel: ${q.lernziel}`,
        q.text.trim() && `Text (Anfang):\n${q.text.trim().slice(0, TEXT_JE_MEDIUM)}`
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n\n')
  return { system: SYSTEM, user, schemaName: 'medien_schlagwoerter', schema: SCHEMA, sparsam: true }
}

/** Antwort der KI → Schlagwörter je id (nur gelieferte ids) */
export function schlagwoerterAusAntwort(roh: unknown, ids: string[]): Map<string, Schlagwort[]> {
  const aus = new Map<string, Schlagwort[]>()
  const erlaubt = new Set(ids)
  const medien = istObj(roh) && Array.isArray(roh.medien) ? roh.medien : []
  for (const m of medien) {
    if (!istObj(m) || typeof m.id !== 'string' || !erlaubt.has(m.id)) continue
    const alle: Schlagwort[] = []
    for (const { art } of SCHLAGWORT_ARTEN) {
      const werte = Array.isArray(m[art]) ? (m[art] as unknown[]) : []
      for (const text of werte) {
        const s = schlagwortBereinigt({ art, text })
        // Niveau und Sprecherzahl kommen aus den Daten
        if (s && !/^(pre-?)?[abc][12]\+?$/i.test(s.text) && !/\d+\s*sprecher/i.test(s.text)) alle.push(s)
      }
    }
    aus.set(m.id, ohneDoppelte(alle, MAX_JE_ART))
  }
  return aus
}

// ---------------------------------------------------------------- Filter der Übersicht

/** Ein Filterwert: „gruppe:wert" – innerhalb einer Gruppe ODER, zwischen Gruppen UND */
export type FilterWert = string

export const gruppeVon = (f: FilterWert): string => f.slice(0, f.indexOf(':'))

/** Passt ein Medium (mit seinen Filterwerten) zur Auswahl? */
export function passtAuswahl(werte: Set<FilterWert>, auswahl: FilterWert[]): boolean {
  const jeGruppe = new Map<string, FilterWert[]>()
  for (const f of auswahl) jeGruppe.set(gruppeVon(f), [...(jeGruppe.get(gruppeVon(f)) ?? []), f])
  for (const fs of jeGruppe.values()) if (!fs.some((f) => werte.has(f))) return false
  return true
}

/**
 * Anzahl je Filterwert, so wie sie nach einem Klick zu sehen wäre: Für die Werte einer Gruppe zählen die Medien, die zu
 * allen ANDEREN gewählten Gruppen passen (sonst stünde neben jedem zweiten Wert eine 0).
 */
export function zaehle(alle: Set<FilterWert>[], auswahl: FilterWert[]): Map<FilterWert, number> {
  const n = new Map<FilterWert, number>()
  const gruppen = new Set([...alle.flatMap((w) => [...w].map(gruppeVon))])
  for (const g of gruppen) {
    const ohne = auswahl.filter((f) => gruppeVon(f) !== g)
    for (const w of alle) {
      if (!passtAuswahl(w, ohne)) continue
      for (const f of w) if (gruppeVon(f) === g) n.set(f, (n.get(f) ?? 0) + 1)
    }
  }
  return n
}

export const swFilter = (s: Schlagwort): FilterWert => `${s.art}:${s.text.trim().toLowerCase()}`
