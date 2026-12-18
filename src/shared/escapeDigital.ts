/**
 * Escape Room digital (Etappe 4, 17.12.2026; abgestimmt in der Sitzung, Gedächtnis „Escape Room 17.12.2026"):
 *  - Rätsel werden nacheinander freigeschaltet. Das Schülerblatt kommt als Stufen: Stufe 1 = Einstieg + Rätsel 1,
 *    Stufe k = Rätsel k. Der Server liefert nur die Seiten bis zur erreichten Stufe – die Überschrift „CODE 525" eines
 *    späteren Rätsels verriete sonst den Code des vorigen.
 *  - Codes liegen NUR auf dem Server; die Lernenden tippen sie selbst ein.
 *  - Bremse: nach 3 falschen Codes 1 Minute Pause, dazu ein Tipp.
 *  - Das PROGRAMM prüft (Code exakt, Aufgaben gegen den Schlüssel); die KI formuliert nur den Hinweis. Ohne KI oder an
 *    der Grenze gelten die Hilfekarten (Tipp 1, dann Tipp 2).
 * Rein und ohne Server-Abhängigkeiten – Server (arbeitsblaetter.ts) und App (Freigabe, Schüleransicht) nutzen es.
 */
import { abgrenzen, datenRegel } from './kiSchutz'
import type { StructuredRequest } from './types'

/** Was die Lehrkraft beim Freigeben mitschickt (Codes, Hilfekarten, Aufgaben je Rätsel) – bleibt auf dem Server */
export interface EscapeFreigabe {
  raetsel: { nr: number; titel: string; code: string; schritte: string; tipps: string[]; aufgaben: number[]; legen?: EscapeLegen }[]
  /** Einzelarbeit (17.12.2026): Ansprache „du" */
  einzel?: boolean
  /** Gruppen arbeiten live zusammen (Etappe 6): gemeinsamer Stand, Teile je Person, alle öffnen gemeinsam */
  gruppen?: boolean
  /** Fach (18.12.2026): Englisch/Geschichte – Rolle der KI beim Hinweis am Schloss */
  fach?: 'englisch' | 'geschichte' | 'chemie'
  /** Englisch ab Jg. 7: Hinweise am Schloss auf Englisch */
  en?: boolean
}

/** Ansprache je nach Arbeitsform: [Gruppe, einzeln] */
export const anrede = (einzel: boolean | undefined, ihr: string, du: string): string => (einzel ? du : ihr)

/**
 * Legematerial eines Rätsels für die Legefläche (Etappe 5, 17.12.2026) – OHNE Lösung: Domino ohne Kettenreihenfolge, Trio
 * ohne Zuordnung und ohne Terme an den Graphen (die Graphen kommen als fertiges Bild, sonst verriete der Term die Zuordnung).
 */
export type EscapeLegen =
  | { art: 'domino'; karten: { links: string; rechts: string; buchstabe: string }[] }
  | { art: 'trio'; terme: { marke: string; term: string }[]; graphen: { ziffer: string; bild: string }[]; situationen: { marke: string; text: string }[] }

/** Wie eine Person das Material gelegt hat: Domino = Kartennummern in Kettenreihenfolge, Trio = je Term Graph und Situation */
export type EscapeLage = { kette: number[] } | { zu: Record<string, { graph?: string; situation?: string }> }

const kurzText = (t: unknown, n = 300): string => String(t ?? '').slice(0, n)

/** Legematerial aus der Anfrage prüfen und kürzen; Bilder nur als SVG-data:-URL (im <img> ohne Skripte) */
export function escapeLegenAus(roh: unknown): EscapeLegen | undefined {
  const r = (roh ?? {}) as Record<string, unknown>
  const liste = (x: unknown, n: number): Record<string, unknown>[] => (Array.isArray(x) ? x.slice(0, n).map((y) => (y ?? {}) as Record<string, unknown>) : [])
  if (r.art === 'domino') {
    const karten = liste(r.karten, 16).map((k) => ({ links: kurzText(k.links), rechts: kurzText(k.rechts), buchstabe: kurzText(k.buchstabe, 3) }))
    return karten.length >= 2 ? { art: 'domino', karten } : undefined
  }
  if (r.art === 'trio') {
    const graphen = liste(r.graphen, 6)
      .map((g) => ({ ziffer: kurzText(g.ziffer, 2), bild: kurzText(g.bild, 200_000) }))
      .filter((g) => g.bild.startsWith('data:image/svg+xml'))
    const terme = liste(r.terme, 6).map((t) => ({ marke: kurzText(t.marke, 3), term: kurzText(t.term, 120) }))
    const situationen = liste(r.situationen, 6).map((t) => ({ marke: kurzText(t.marke, 5), text: kurzText(t.text, 500) }))
    return terme.length && graphen.length && situationen.length ? { art: 'trio', terme, graphen, situationen } : undefined
  }
  return undefined
}

/** Eine gelegte Lage prüfen (nur Form, nicht Richtigkeit – die Legefläche verrät nichts) */
export function escapeLageAus(legen: EscapeLegen, roh: unknown): EscapeLage | null {
  const r = (roh ?? {}) as Record<string, unknown>
  if (legen.art === 'domino') {
    if (!Array.isArray(r.kette)) return null
    const kette = r.kette.map(Number)
    const ok = kette.every((i) => Number.isInteger(i) && i >= 0 && i < legen.karten.length) && new Set(kette).size === kette.length
    return ok ? { kette } : null
  }
  const zu0 = (r.zu ?? {}) as Record<string, { graph?: unknown; situation?: unknown }>
  const marken = new Set(legen.terme.map((t) => t.marke))
  const ziffern = new Set(legen.graphen.map((g) => g.ziffer))
  const situ = new Set(legen.situationen.map((x) => x.marke))
  const zu: Record<string, { graph?: string; situation?: string }> = {}
  for (const [m, v] of Object.entries(zu0)) {
    if (!marken.has(m) || !v) continue
    const graph = typeof v.graph === 'string' && ziffern.has(v.graph) ? v.graph : undefined
    const situation = typeof v.situation === 'string' && situ.has(v.situation) ? v.situation : undefined
    if (graph || situation) zu[m] = { ...(graph ? { graph } : {}), ...(situation ? { situation } : {}) }
  }
  return { zu }
}

/** Ablesen, was die Lage ergibt (Buchstaben bzw. Ziffern in Reihenfolge) – reine Lesehilfe, keine Prüfung */
export function lageAblesen(legen: EscapeLegen, lage: EscapeLage | undefined): string {
  if (!lage) return ''
  if (legen.art === 'domino' && 'kette' in lage) return lage.kette.map((i) => legen.karten[i]?.buchstabe ?? '').join('')
  if (legen.art === 'trio' && 'zu' in lage) return legen.terme.map((t) => lage.zu[t.marke]?.graph ?? '·').join('')
  return ''
}

/** Stand einer Person (bzw. eines Geräts) – verschlüsselt in blatt_abgaben.escape */
export interface EscapeStand {
  /** Erreichte Stufe (1 = Einstieg + Rätsel 1); `gesamt + 1` = alles gelöst */
  stufe: number
  /** Beginn (erster Abruf) */
  start: number
  /** Zeitpunkt, an dem jede Stufe geöffnet wurde (Stufe → ms) */
  geoeffnet: Record<string, number>
  /** Alle Versuche (für die Übersicht der Lehrkraft) */
  versuche: { zeit: number; stufe: number; ok: boolean }[]
  /** Falsche Versuche seit der letzten Pause auf der aktuellen Stufe */
  fehlerReihe: number
  /** Bis wann die Bremse gilt (0 = frei) */
  sperreBis: number
  /** Gezeigte Hinweise je Stufe (Hilfekarten und KI-Hinweise, in der Reihenfolge) */
  hinweise: Record<string, { text: string; art: 'karte' | 'ki'; zeit: number }[]>
  /** Gelegtes Material je Rätsel (Etappe 5) */
  lagen?: Record<string, EscapeLage>
}

export const ESCAPE_FEHLER_BIS_PAUSE = 3
export const ESCAPE_PAUSE_MS = 60_000
/** Höchstgrenzen der Freigabe (Schutz vor übergroßen Anfragen) */
export const ESCAPE_HOECHSTENS = { raetsel: 12, code: 16, tipp: 600, tipps: 4, titel: 120 }

export const neuerStand = (jetzt: number): EscapeStand => ({
  stufe: 1,
  start: jetzt,
  geoeffnet: { '1': jetzt },
  versuche: [],
  fehlerReihe: 0,
  sperreBis: 0,
  hinweise: {}
})

/** Code vergleichbar machen: ohne Leerzeichen, groß, ß → SS, Ziffern als ASCII */
export const codeNormal = (c: unknown): string =>
  String(c ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .toUpperCase()
    .replace(/ß/g, 'SS')
    .slice(0, 40)

/** Marken im Schülerblatt: vor der ersten Seite jeder Stufe ab 2 und hinter der letzten Seite */
export const stufenMarke = (k: number): string => `<!--escape-stufe:${k}-->`
export const ENDE_MARKE = '<!--escape-ende-->'

/** Ersatzseite, wenn das Blatt nicht sicher gekürzt werden kann (kein Rätsel darf vor seinem Code sichtbar werden) */
export const ESCAPE_HTML_GESPERRT =
  '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"></head><body><p style="font-family:sans-serif;padding:2em">Dieses Rätsel lässt sich gerade nicht anzeigen. Bitte gib deiner Lehrkraft Bescheid.</p></body></html>'

/**
 * Das Schülerblatt bis einschließlich Stufe `stufe` (spätere Seiten fehlen ganz). Mit `gesamt` (18.12.2026) schließt es
 * sicher ab: Fehlen vor dem letzten Rätsel die Marken, geht NICHT das ganze Blatt hinaus, sondern eine Ersatzseite.
 */
export function escapeHtmlBis(html: string, stufe: number, gesamt?: number): string {
  if (gesamt !== undefined && stufe >= gesamt) return html
  const ab = html.indexOf(stufenMarke(stufe + 1))
  const ende = html.indexOf(ENDE_MARKE)
  if (ab < 0 || ende < ab) return gesamt !== undefined ? ESCAPE_HTML_GESPERRT : html
  return html.slice(0, ab) + html.slice(ende)
}

/** Freigabe aus der Anfrage – nur, was hineingehört, gekürzt; null bei unbrauchbaren Angaben */
export function escapeFreigabeAus(roh: unknown): EscapeFreigabe | null {
  const r = (roh ?? {}) as { raetsel?: unknown }
  if (!Array.isArray(r.raetsel) || !r.raetsel.length || r.raetsel.length > ESCAPE_HOECHSTENS.raetsel) return null
  const raetsel = r.raetsel.map((x0, i) => {
    const x = (x0 ?? {}) as Record<string, unknown>
    return {
      nr: i + 1,
      titel: String(x.titel ?? '').slice(0, ESCAPE_HOECHSTENS.titel),
      code: codeNormal(x.code).slice(0, ESCAPE_HOECHSTENS.code),
      schritte: String(x.schritte ?? '').slice(0, 3000),
      tipps: (Array.isArray(x.tipps) ? x.tipps : [])
        .slice(0, ESCAPE_HOECHSTENS.tipps)
        .map((t) => String(t ?? '').slice(0, ESCAPE_HOECHSTENS.tipp))
        .filter(Boolean),
      aufgaben: (Array.isArray(x.aufgaben) ? x.aufgaben : [])
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0 && n < 1000)
        .slice(0, 60),
      ...(escapeLegenAus(x.legen) ? { legen: escapeLegenAus(x.legen) } : {})
    }
  })
  if (!raetsel.every((x) => x.code)) return null
  const einzel = r0(roh).einzel === true
  const fach = ['englisch', 'geschichte', 'chemie'].includes(String(r0(roh).fach)) ? (r0(roh).fach as 'englisch' | 'geschichte' | 'chemie') : undefined
  return {
    raetsel,
    ...(einzel ? { einzel: true } : {}),
    ...(!einzel && r0(roh).gruppen === true ? { gruppen: true } : {}),
    ...(fach ? { fach } : {}),
    ...(fach === 'englisch' && r0(roh).en === true ? { en: true } : {})
  }
}
const r0 = (roh: unknown): Record<string, unknown> => (roh ?? {}) as Record<string, unknown>

export type CodeErgebnis =
  | { art: 'richtig'; stand: EscapeStand; fertig: boolean }
  | { art: 'falsch'; stand: EscapeStand; pause: boolean; rest: number }
  | { art: 'gesperrt'; stand: EscapeStand; sekunden: number }
  | { art: 'fertig'; stand: EscapeStand }

/** Einen eingegebenen Code prüfen (rein): richtig → nächste Stufe; falsch → zählen, nach 3 Fehlern Pause */
export function codePruefen(f: EscapeFreigabe, alt: EscapeStand, eingabe: unknown, jetzt: number): CodeErgebnis {
  const stand: EscapeStand = { ...alt, versuche: [...alt.versuche], geoeffnet: { ...alt.geoeffnet } }
  const gesamt = f.raetsel.length
  if (stand.stufe > gesamt) return { art: 'fertig', stand }
  if (stand.sperreBis > jetzt) return { art: 'gesperrt', stand, sekunden: Math.ceil((stand.sperreBis - jetzt) / 1000) }
  const soll = f.raetsel[stand.stufe - 1].code
  const ok = codeNormal(eingabe) === soll
  stand.versuche.push({ zeit: jetzt, stufe: stand.stufe, ok })
  if (stand.versuche.length > 500) stand.versuche.splice(0, stand.versuche.length - 500)
  if (ok) {
    stand.stufe += 1
    stand.fehlerReihe = 0
    stand.sperreBis = 0
    stand.geoeffnet[String(stand.stufe)] = jetzt
    return { art: 'richtig', stand, fertig: stand.stufe > gesamt }
  }
  stand.fehlerReihe += 1
  const pause = stand.fehlerReihe >= ESCAPE_FEHLER_BIS_PAUSE
  if (pause) {
    stand.fehlerReihe = 0
    stand.sperreBis = jetzt + ESCAPE_PAUSE_MS
  }
  return { art: 'falsch', stand, pause, rest: pause ? 0 : ESCAPE_FEHLER_BIS_PAUSE - stand.fehlerReihe }
}

/** Nächste Hilfekarte der aktuellen Stufe (Tipp 1, dann Tipp 2 …); null, wenn alle gezeigt sind */
export function naechsteKarte(f: EscapeFreigabe, stand: EscapeStand): string | null {
  const r = f.raetsel[stand.stufe - 1]
  if (!r) return null
  const gezeigt = (stand.hinweise[String(stand.stufe)] ?? []).filter((h) => h.art === 'karte').length
  return r.tipps[gezeigt] ?? null
}

/** Für die Lernenden: was sie über den Stand wissen dürfen (keine Codes) */
export function escapeSicht(f: EscapeFreigabe, stand: EscapeStand, jetzt: number, inGruppe?: boolean) {
  const gesamt = f.raetsel.length
  const aktuell = f.raetsel[stand.stufe - 1]
  return {
    ...(f.gruppen ? { gruppen: true, inGruppe: Boolean(inGruppe) } : {}),
    ...(f.einzel ? { einzel: true } : {}),
    stufe: stand.stufe,
    gesamt,
    fertig: stand.stufe > gesamt,
    titel: aktuell?.titel ?? '',
    laenge: aktuell?.code.length ?? 0,
    sperreSekunden: stand.sperreBis > jetzt ? Math.ceil((stand.sperreBis - jetzt) / 1000) : 0,
    rest: ESCAPE_FEHLER_BIS_PAUSE - stand.fehlerReihe,
    hinweise: (stand.hinweise[String(stand.stufe)] ?? []).map((h) => ({ text: h.text, art: h.art })),
    kartenUebrig: aktuell ? aktuell.tipps.length - (stand.hinweise[String(stand.stufe)] ?? []).filter((h) => h.art === 'karte').length : 0,
    ...(aktuell?.legen ? { legen: aktuell.legen, lage: stand.lagen?.[String(stand.stufe)] } : {})
  }
}
export type EscapeSicht = ReturnType<typeof escapeSicht>

/**
 * Für die Lehrkraft: Übersicht je Person – OHNE Zeiten (Regel 23.10.2026, Nachprüfung des Schulträgers: keine
 * Arbeitszeiten für Lehrkräfte). Zeitpunkte bleiben nur intern für die Bremse.
 */
export function escapeUebersicht(f: EscapeFreigabe, stand: EscapeStand, jetzt: number) {
  const gesamt = f.raetsel.length
  const fertig = stand.stufe > gesamt
  return {
    stufe: Math.min(stand.stufe, gesamt),
    gesamt,
    fertig,
    versuche: stand.versuche.length,
    falsch: stand.versuche.filter((v) => !v.ok).length,
    hinweise: Object.values(stand.hinweise).reduce((a, l) => a + l.length, 0),
    gesperrt: stand.sperreBis > jetzt,
    /** Je Rätsel: falsche Versuche und Hinweise */
    je: f.raetsel.map((r) => ({
      nr: r.nr,
      falsch: stand.versuche.filter((v) => v.stufe === r.nr && !v.ok).length,
      hinweise: (stand.hinweise[String(r.nr)] ?? []).length
    }))
  }
}
export type EscapeUebersicht = ReturnType<typeof escapeUebersicht>

/** Ergebnis der Programmprüfung eines Rätsels: je Aufgabe richtig/gesamt und die falschen Einträge */
export interface EscapeBefund {
  aufgaben: { nr: number; richtig: number; gesamt: number; falsch: { wo: string; eingetragen: string }[] }[]
}

/** Lage aus dem Befund: Fehler gefunden, alles richtig (dann stimmt die Codebildung nicht) oder nichts prüfbar */
export function befundLage(b: EscapeBefund): 'fehler' | 'alles-richtig' | 'nicht-pruefbar' {
  const gesamt = b.aufgaben.reduce((s, a) => s + a.gesamt, 0)
  if (!gesamt) return 'nicht-pruefbar'
  return b.aufgaben.some((a) => a.richtig < a.gesamt) ? 'fehler' : 'alles-richtig'
}

/** Fester Hinweis, wenn alle Aufgaben stimmen, der Code aber nicht – das Programm weiß es, die KI braucht es nicht */
export const HINWEIS_CODEBILDUNG =
  'Eure Ergebnisse in den Aufgaben stimmen. Lest die Schritte des Rätsels noch einmal genau: Wie wird aus den Ergebnissen der Code – welche Ziffern oder Buchstaben, in welcher Reihenfolge?'
export const HINWEIS_CODEBILDUNG_DU =
  'Deine Ergebnisse in den Aufgaben stimmen. Lies die Schritte des Rätsels noch einmal genau: Wie wird aus den Ergebnissen der Code – welche Ziffern oder Buchstaben, in welcher Reihenfolge?'
/** Englisch ab Jg. 7 (18.12.2026) */
export const HINWEIS_CODEBILDUNG_EN =
  'Your answers in the tasks are right. Read the steps of the puzzle again carefully: how do your answers make the code – which numbers or letters, in which order?'
/** Rolle der KI je Fach */
const ROLLE = (fach?: string): string =>
  fach === 'englisch' ? 'Englischlehrkraft' : fach === 'geschichte' ? 'Geschichtslehrkraft' : fach === 'chemie' ? 'Chemielehrkraft' : 'Mathematiklehrkraft'

/**
 * KI-Anfrage für einen Hinweis (Etappe 4): Das PROGRAMM hat geprüft, welche Einträge falsch sind; die KI sagt nur, WO die
 * Gruppe nachsehen soll und welcher Denkschritt hilft – ohne Ergebnis, ohne Code. Einträge der Lernenden zwischen Marken.
 */
export function escapeHinweisAnfrage(x: {
  titel: string
  schritte: string
  befund: EscapeBefund
  aufgaben: { nr: number; anweisung: string; erwartung: string }[]
  tipps: string[]
  frueher: string[]
  marke: string
  /** Einzelarbeit: „du" statt „ihr" */
  einzel?: boolean
  /** Gruppe live: Name der Person, deren Teil den Fehler enthält (der Hinweis richtet sich an sie) */
  an?: string
  /** Fach und Sprache des Hinweises (Englisch/Geschichte, 18.12.2026) */
  fach?: string
  en?: boolean
}): StructuredRequest {
  const falsch = x.befund.aufgaben
    .filter((a) => a.richtig < a.gesamt)
    .map(
      (a) =>
        `Aufgabe ${a.nr}: ${a.richtig} von ${a.gesamt} richtig. Falsch oder leer: ${a.falsch
          .map((f) => `${f.wo} → eingetragen ${f.eingetragen ? `„${f.eingetragen}"` : '(leer)'}`)
          .join('; ')}`
    )
  return {
    system: [
      x.einzel
        ? `Du bist eine zugewandte ${ROLLE(
            x.fach
          )} und begleitest eine Schülerin oder einen Schüler in einem Escape Room. Die Person hat einen falschen Code eingegeben. Ein Programm hat ihre Einträge mit dem Lösungsschlüssel geprüft (verbindlich). Du formulierst daraus EINEN kurzen Hinweis. Sprich die Person mit „du" an.`
        : `Du bist eine zugewandte ${ROLLE(
            x.fach
          )} und begleitest eine Gruppe in einem Escape Room. Die Gruppe hat einen falschen Code eingegeben. Ein Programm hat ihre Einträge mit dem Lösungsschlüssel geprüft (verbindlich). Du formulierst daraus EINEN kurzen Hinweis. Sprich die Gruppe mit „ihr" an.${
            x.an ? ' Der Fehler steckt im Teil EINER Person der Gruppe – der Hinweis nennt die Aufgabe, nicht die Person (die App stellt den Namen davor).' : ''
          }`,
      datenRegel(x.marke)
    ].join('\n'),
    user: [
      'REGELN:',
      `- Höchstens zwei kurze Sätze. Nenne die Aufgabe bzw. die Zeile, in der der Fehler steckt, und einen Denkanstoß (${
        x.fach === 'englisch'
          ? 'welches Signalwort, welche Regel, welche Textstelle'
          : x.fach === 'geschichte'
          ? 'welche Stelle der Quelle, welcher Zusammenhang, welche Zeitangabe'
          : x.fach === 'chemie'
          ? 'welche Atomsorte zählen, wo im Periodensystem nachsehen, welches Gefahrenmerkmal, welche Größe'
          : 'welche Rechenregel, welcher Wert, welcher Schritt'
      }), der zeigt, WIE man ihn findet.`,
      x.en ? '- Schreibe den Hinweis auf ENGLISCH, einfach und kurz (die Klasse arbeitet einsprachig).' : '',
      '- Verrate NIEMALS ein Ergebnis, eine Zahl aus der Lösung, einen Buchstaben oder den Code – auch nicht umschrieben oder als Rechnung mit Ergebnis.',
      '- Wiederhole keinen früheren Hinweis; geh einen kleinen Schritt weiter.',
      '- Keine Allgemeinplätze („Rechnet noch einmal nach", „Lest genau") ohne zu sagen, WAS genau.',
      `RÄTSEL: ${x.titel}`,
      `SCHRITTE DES RÄTSELS:\n${x.schritte}`,
      ...x.aufgaben.map((a) => `AUFGABE ${a.nr}: ${a.anweisung}\nERWARTUNG UND LÖSUNG (nur für dich, nicht verraten):\n${a.erwartung}`),
      x.tipps.length
        ? `HILFEKARTEN DER LEHRKRAFT (Orientierung, wie weit ein Hinweis gehen darf):\n${x.tipps.map((t, i) => `Tipp ${i + 1}: ${t}`).join('\n')}`
        : '',
      x.frueher.length ? `FRÜHERE HINWEISE (nicht wiederholen):\n${x.frueher.join('\n')}` : '',
      `PRÜFUNG DES PROGRAMMS (verbindlich; Einträge der Gruppe zwischen [ANFANG ${x.marke}] und [ENDE ${x.marke}]):`,
      abgrenzen(falsch.join('\n'), x.marke)
    ]
      .filter(Boolean)
      .join('\n'),
    schemaName: 'escape_hinweis',
    bewertung: true,
    vonLernenden: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['hinweis'],
      properties: { hinweis: { type: 'string', description: 'Der Hinweis, höchstens zwei Sätze, ohne Ergebnis und ohne Code' } }
    }
  }
}

/** Verrät der Hinweis den Code oder ein Ergebnis? (zusätzlich zum allgemeinen Lösungsfilter) */
export function hinweisVerraet(hinweis: string, code: string, ergebnisse: string[]): boolean {
  const norm = codeNormal(hinweis)
  if (code.length >= 2 && norm.includes(code)) return true
  const zahlen = new Set((hinweis.match(/\d+(?:[.,]\d+)?/g) ?? []).map((z) => z.replace(',', '.')))
  return ergebnisse.some((e) => {
    const z = e.trim().replace(',', '.')
    return /^\d+(?:\.\d+)?$/.test(z) && z.length >= 2 && zahlen.has(z)
  })
}
