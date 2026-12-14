/**
 * „Meine Bausteine" (14.12.2026, „Eigener Baustein mit KI …" Etappe 3, abgestimmt): Vorlagen aus dem KI-Fenster oder dem
 * Einfüge-Baustein. Gespeichert werden Inhalt UND Wunsch – beim Verwenden „So einfügen" (fertiger Inhalt, kostenlos) oder
 * „Für dieses Blatt neu erzeugen" (KI nach demselben Wunsch, passend zu Thema und Jahrgang).
 * Teilen mit der Fachschaft: sofort sichtbar für alle Lehrkräfte des Fachs, Fachobleute entfernen oder empfehlen
 * (server/fachBausteine.ts). Ohne Server und Oberfläche prüfbar (tests/bausteinVorlagen.test.ts).
 */
export type VorlagenProgramm = 'arbeitsblatt' | 'klassenarbeit' | 'lernzielkontrolle' | 'grammatiktest'
export const VORLAGEN_PROGRAMME: VorlagenProgramm[] = ['arbeitsblatt', 'klassenarbeit', 'lernzielkontrolle', 'grammatiktest']

export interface BausteinVorlage {
  id: string
  titel: string
  /** Wunsch an die KI (leer bei eingefügtem Material ohne Wunsch) */
  wunsch: string
  /** Bausteine des Arbeitsblatt-Modells (WsBlock[]) */
  bausteine: unknown[]
  /** Fach-Kennung (wie WorksheetMeta.subjectId) */
  fach?: string
  jahrgang?: number
  programm?: VorlagenProgramm
  erstellt: string
  geaendert: string
}

/** Ein geteilter Baustein der Fachschaft, wie ihn der Server liefert */
export interface FachBaustein extends BausteinVorlage {
  von: string
  eigene: boolean
  empfohlen: boolean
}

export const VORLAGE_ID = /^[A-Za-z0-9_-]{6,64}$/
/** Obergrenze je Vorlage (mit eingebetteten Bildern) */
export const VORLAGE_MAX_BYTES = 6 * 1024 * 1024
export const VORLAGE_MAX_BAUSTEINE = 40

const text = (x: unknown, n: number): string =>
  String(x ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n)

/** Vorlage prüfen und bereinigen; null bei Unbrauchbarem (keine Bausteine, zu groß, falsche Kennung) */
export function vorlageBereinigt(roh: unknown, jetzt = new Date().toISOString()): BausteinVorlage | null {
  const r = (roh ?? {}) as Record<string, unknown>
  const id = String(r.id ?? '')
  if (!VORLAGE_ID.test(id)) return null
  const bausteine = (Array.isArray(r.bausteine) ? r.bausteine : [])
    .filter((b) => b && typeof b === 'object' && typeof (b as { type?: unknown }).type === 'string')
    .slice(0, VORLAGE_MAX_BAUSTEINE)
  if (!bausteine.length) return null
  if (JSON.stringify(bausteine).length > VORLAGE_MAX_BYTES) return null
  const jahrgang = Number(r.jahrgang)
  const programm = VORLAGEN_PROGRAMME.includes(r.programm as VorlagenProgramm) ? (r.programm as VorlagenProgramm) : undefined
  return {
    id,
    titel: text(r.titel, 120) || 'Baustein',
    wunsch: String(r.wunsch ?? '')
      .trim()
      .slice(0, 2000),
    bausteine,
    ...(text(r.fach, 40) ? { fach: text(r.fach, 40) } : {}),
    ...(Number.isInteger(jahrgang) && jahrgang >= 1 && jahrgang <= 13 ? { jahrgang } : {}),
    ...(programm ? { programm } : {}),
    erstellt: text(r.erstellt, 40) || jetzt,
    geaendert: jetzt
  }
}

/** Suchtext einer Vorlage (Titel, Wunsch, Texte der Bausteine) */
export function vorlageSuchtext(v: BausteinVorlage): string {
  const teile: string[] = [v.titel, v.wunsch]
  for (const b of v.bausteine as Record<string, unknown>[])
    for (const k of ['title', 'body', 'instruction', 'anweisung']) if (typeof b[k] === 'string') teile.push(b[k] as string)
  return teile.join(' ').toLowerCase()
}

/** Filter: Suchwort (alle Wörter), Fach (leer = alle) */
export function vorlagenFiltern<T extends BausteinVorlage>(liste: T[], suche: string, fach?: string): T[] {
  const woerter = suche.toLowerCase().split(/\s+/).filter(Boolean)
  return liste.filter((v) => (!fach || !v.fach || v.fach === fach) && woerter.every((w) => vorlageSuchtext(v).includes(w)))
}
