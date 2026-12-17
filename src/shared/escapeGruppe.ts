/**
 * Escape Room – Gruppen live (Etappe 6, 17.12.2026; abgestimmt, Gedächtnis „Escape Room 17.12.2026"):
 *  - Gemeinsamer Stand je Gruppe (Rätselstufe, Versuche, Bremse, Hinweise, gelegtes Material).
 *  - Konfliktfrei durch BESITZ: Jede Aufgabe des aktuellen Rätsels gehört genau einer anwesenden Person – nur sie trägt
 *    dort ein; die anderen sehen ihre Einträge live, schreibgeschützt („Zeigen statt Schieben"), und können Notizen geben.
 *  - Ab 4 Anwesenden ist eine Person Prüfer*in (kein eigener Teil, sieht alles, gibt Notizen); die Rolle wechselt je Rätsel.
 *    Bei 2 Personen hat eine zwei Teile.
 *  - Schloss: Ein gemeinsamer Codevorschlag; geprüft wird erst, wenn ALLE Anwesenden „Öffnen" getippt haben.
 *  - Hilfe-Stab: Nur wer ihn hält, holt einen Tipp; weitergeben jederzeit, bei Abwesenheit des Halters darf ihn jede*r nehmen.
 *  - Ausfall: Wer 2 Minuten nichts von sich hören lässt, gilt als abwesend – seine Teile gehen an die Anwesenden, der
 *    Stand bleibt (die Einträge liegen beim Server und werden übernommen). Nachzügler bekommen beim nächsten Abruf Teile.
 * Rein und ohne Server-Abhängigkeiten.
 */
import { codeNormal, neuerStand, type EscapeStand } from './escapeDigital'

export const ESCAPE_WEG_MS = 120_000
export const ESCAPE_GRUPPE_HOECHSTENS = 6
export const ESCAPE_NOTIZ_LAENGE = 200

export interface EscapeGruppe {
  id: string
  /** „Gruppe 1" … */
  name: string
  /** Beitrittscode (4 Zeichen, nur innerhalb der Freigabe eindeutig) */
  code: string
  /** Nutzer-IDs in der Reihenfolge des Beitritts */
  mitglieder: string[]
  /** Eingeteilt von der Lehrkraft oder selbst gebildet */
  von: 'lehrkraft' | 'lernende'
  stand: EscapeStand
  /** Gemeinsamer Codevorschlag am Schloss */
  vorschlag: string
  /** Wer „Öffnen" für genau diesen Vorschlag getippt hat */
  bereit: string[]
  /** Halter*in des Hilfe-Stabs */
  stab: string
  /** Notizen je Rätsel und Aufgabe: Schlüssel „stufe:aufgabe" */
  notizen: Record<string, { von: string; text: string }[]>
}

export const neueGruppe = (id: string, name: string, code: string, mitglieder: string[], von: EscapeGruppe['von'], jetzt: number): EscapeGruppe => ({
  id,
  name,
  code,
  mitglieder: [...new Set(mitglieder)].slice(0, ESCAPE_GRUPPE_HOECHSTENS),
  von,
  stand: neuerStand(jetzt),
  vorschlag: '',
  bereit: [],
  stab: mitglieder[0] ?? '',
  notizen: {}
})

/** Gespeicherte Gruppe lesen (fehlertolerant) */
export function gruppeAus(roh: unknown): EscapeGruppe | null {
  const g = (roh ?? {}) as Partial<EscapeGruppe>
  if (typeof g.id !== 'string' || !Array.isArray(g.mitglieder) || !g.stand || !Number.isInteger(g.stand.stufe)) return null
  return {
    id: g.id,
    name: String(g.name ?? ''),
    code: String(g.code ?? ''),
    mitglieder: g.mitglieder.map(String),
    von: g.von === 'lehrkraft' ? 'lehrkraft' : 'lernende',
    stand: g.stand,
    vorschlag: String(g.vorschlag ?? ''),
    bereit: Array.isArray(g.bereit) ? g.bereit.map(String) : [],
    stab: String(g.stab ?? ''),
    notizen: g.notizen && typeof g.notizen === 'object' ? g.notizen : {}
  }
}

/** Anwesend: in den letzten 2 Minuten gemeldet. Ist niemand anwesend, zählen alle (z. B. für die Ansicht der Lehrkraft). */
export function anwesende(g: EscapeGruppe, zuletzt: (id: string) => number, jetzt: number): string[] {
  const da = g.mitglieder.filter((id) => jetzt - zuletzt(id) < ESCAPE_WEG_MS)
  return da.length ? da : g.mitglieder
}

export interface Verteilung {
  /** Aufgabe → Person */
  besitz: Record<number, string>
  /** Prüfer*in dieses Rätsels (ab 4 Anwesenden) */
  pruefer?: string
}

/**
 * Teile verteilen: Prüfer*in ab 4 Anwesenden (nur wenn dann noch jede Aufgabe eine eigene Person hat oder die Aufgaben
 * ohnehin weniger sind), wechselt je Rätsel; die Aufgaben gehen reihum an die übrigen, je Rätsel um eins versetzt.
 */
export function verteilen(da: string[], aufgaben: number[], stufe: number): Verteilung {
  if (!da.length) return { besitz: {} }
  const n = da.length
  const versatz = Math.max(0, stufe - 1)
  const pruefer = n >= 4 ? da[versatz % n] : undefined
  const arbeitende = pruefer ? da.filter((x) => x !== pruefer) : da
  const besitz: Record<number, string> = {}
  aufgaben.forEach((nr, i) => (besitz[nr] = arbeitende[(i + versatz) % arbeitende.length]))
  return { besitz, ...(pruefer ? { pruefer } : {}) }
}

/** Den Codevorschlag ändern: ein neuer Vorschlag setzt die Zustimmungen zurück */
export function vorschlagSetzen(g: EscapeGruppe, code: unknown): EscapeGruppe {
  const neu = String(code ?? '').slice(0, 40)
  if (codeNormal(neu) === codeNormal(g.vorschlag)) return { ...g, vorschlag: neu }
  return { ...g, vorschlag: neu, bereit: [] }
}

/** „Öffnen" tippen: zählt für den aktuellen Vorschlag; true, wenn jetzt alle Anwesenden bereit sind */
export function bereitMelden(g: EscapeGruppe, wer: string, code: unknown, da: string[]): { gruppe: EscapeGruppe; alle: boolean } {
  const gleich = codeNormal(code) === codeNormal(g.vorschlag)
  const basis = gleich ? g : { ...g, vorschlag: String(code ?? '').slice(0, 40), bereit: [] }
  const bereit = basis.bereit.includes(wer) ? basis.bereit : [...basis.bereit, wer]
  const gruppe = { ...basis, bereit }
  return { gruppe, alle: Boolean(codeNormal(gruppe.vorschlag)) && da.every((id) => bereit.includes(id)) }
}

/** Hilfe-Stab: Halter*in gibt weiter; ist der Halter abwesend (oder nicht mehr in der Gruppe), darf jede*r ihn nehmen */
export function stabGeben(g: EscapeGruppe, wer: string, an: string, da: string[]): EscapeGruppe | null {
  if (!g.mitglieder.includes(an) || !g.mitglieder.includes(wer)) return null
  const halterDa = da.includes(g.stab) && g.mitglieder.includes(g.stab)
  if (g.stab !== wer && halterDa) return null
  return { ...g, stab: an }
}

/** Wer den Stab tatsächlich hat (abwesende Halter geben ihn an die erste anwesende Person ab) */
export const stabHalter = (g: EscapeGruppe, da: string[]): string => (da.includes(g.stab) ? g.stab : da[0] ?? g.stab)

/** Notiz zu einer Aufgabe des aktuellen Rätsels (höchstens 30 je Aufgabe) */
export function notizDazu(g: EscapeGruppe, wer: string, nr: number, text: unknown): EscapeGruppe | null {
  const t = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ESCAPE_NOTIZ_LAENGE)
  if (!t || !Number.isInteger(nr) || nr <= 0) return null
  const k = `${g.stand.stufe}:${nr}`
  return { ...g, notizen: { ...g.notizen, [k]: [...(g.notizen[k] ?? []), { von: wer, text: t }].slice(-30) } }
}

/**
 * Einträge der Gruppe für die Aufgaben des aktuellen Rätsels: je Feld der Wert der Person, der die Aufgabe gehört; hat sie
 * (noch) nichts eingetragen – etwa nach einer Übergabe –, der zuletzt bekannte Wert eines anderen Mitglieds.
 * `antwortenVon`: Antworten je Person (Feld-ID → Wert); `feldAufgabe`: Feld-ID → Aufgabe (aus den Feldern der App).
 */
export function gruppenWerte(
  v: Verteilung,
  mitglieder: string[],
  antwortenVon: (id: string) => Record<string, string>,
  feldAufgabe: Record<string, number>
): Record<string, { wert: string; von: string }> {
  const aus: Record<string, { wert: string; von: string }> = {}
  const alle = Object.fromEntries(mitglieder.map((m) => [m, antwortenVon(m)]))
  for (const [fid, nr] of Object.entries(feldAufgabe)) {
    const besitzer = v.besitz[nr]
    if (!besitzer) continue
    const eigen = alle[besitzer]?.[fid]
    if (eigen) aus[fid] = { wert: eigen, von: besitzer }
    else {
      const anderer = mitglieder.find((m) => m !== besitzer && alle[m]?.[fid])
      if (anderer) aus[fid] = { wert: alle[anderer][fid], von: anderer }
    }
  }
  return aus
}

/** Zufällig einteilen: Gruppen der Größe `groesse` (Rest verteilt, keine Gruppe kleiner als 2, wenn vermeidbar) */
export function zufallsGruppen(ids: string[], groesse: number, zufall: () => number = Math.random): string[][] {
  const g = Math.max(2, Math.min(ESCAPE_GRUPPE_HOECHSTENS, Math.round(groesse) || 3))
  const gemischt = [...ids]
  for (let i = gemischt.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1))
    ;[gemischt[i], gemischt[j]] = [gemischt[j], gemischt[i]]
  }
  const anzahl = Math.max(1, Math.round(gemischt.length / g))
  const gruppen: string[][] = Array.from({ length: anzahl }, () => [])
  gemischt.forEach((id, i) => gruppen[i % anzahl].push(id))
  return gruppen.filter((x) => x.length)
}
