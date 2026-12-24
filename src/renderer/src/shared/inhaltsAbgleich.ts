/**
 * Inhaltsabgleich (24.12.2026, abgestimmt; Gedächtnis „Filminhalt absichern 24.12.2026"): Eine getrennte KI-Anfrage zerlegt
 * Aufgaben und Lösungen in einzelne Aussagen über einen Film (bzw. ein Video) und prüft jede gegen eine verbindliche Grundlage
 * – die bestätigte Szenenliste oder das Transkript. Der Prüfer schreibt nichts neu, er urteilt nur; das Nachbessern macht die
 * jeweilige App (Arbeitsblatt: Baustein neu erzeugen; Lernvideo: Frage verwerfen).
 *
 * Gemeinsam genutzt von arbeitsblatt/generation/filmSzenen.ts (Arbeitsblatt, Klassenarbeit, Test – alle über generateWorksheet),
 * lernvideos/FragenWerkstatt.tsx und dem Tafelbild.
 */
import { arr, enumOf, num, obj, str } from './aiSchema'

type Ai = <T>(req: { system: string; user: string; schemaName: string; schema: Record<string, unknown> }) => Promise<T>

const SCHEMA = obj({
  aussagen: arr(
    obj({
      eintrag: num('Nummer des Eintrags aus der Liste'),
      aussage: str('eine einzelne Aussage über den Inhalt (Ereignis, Figur, Zitat, Zahl, Reihenfolge) aus Aufgabe, Lösung oder Text'),
      urteil: enumOf(['belegt', 'nicht_belegt', 'widerspricht', 'reihenfolge']),
      stelle: str('passende Szene bzw. Zeitmarke der Grundlage, sonst leer'),
      korrektur: str('bei nicht belegt/widerspricht/reihenfolge: was laut Grundlage stimmt – sonst leer')
    })
  )
})

export interface AbgleichAntwort {
  aussagen?: { eintrag?: number; aussage?: string; urteil?: string; stelle?: string; korrektur?: string }[]
}

export interface AbgleichEintrag {
  id: string
  /** Art für den Prüfer (Aufgabe, Frage, Video-Baustein …) */
  art: string
  text: string
}

export interface InhaltsBefund {
  id: string
  text: string
}

const s = (x: unknown): string => (typeof x === 'string' ? x.trim() : '')

/** Befunde je Eintrag (nur nicht belegte, widersprechende und falsch geordnete Aussagen) */
export function abgleichAuswerten(d: AbgleichAntwort, eintraege: AbgleichEintrag[], grundlage = 'Szenenliste'): InhaltsBefund[] {
  const aus: InhaltsBefund[] = []
  for (const a of d.aussagen ?? []) {
    const e = eintraege[(a.eintrag ?? 0) - 1]
    if (!e || !s(a.aussage) || a.urteil === 'belegt' || !a.urteil) continue
    const art =
      a.urteil === 'widerspricht' ? `widerspricht der ${grundlage}` : a.urteil === 'reihenfolge' ? 'falsche Reihenfolge' : `steht nicht in der ${grundlage}`
    const stelle = s(a.stelle) ? ` (${/^\d+([,–-]\s*\d+)*$/.test(s(a.stelle)) ? 'Szene ' : ''}${s(a.stelle)})` : ''
    aus.push({ id: e.id, text: `„${s(a.aussage)}" ${art}${s(a.korrektur) ? ` – laut ${grundlage}: ${s(a.korrektur)}` : ''}${stelle}` })
  }
  return aus
}

/** Aussagen der Einträge gegen die Grundlage prüfen */
export async function inhaltAbgleichen(
  o: {
    /** z. B. „SZENENLISTE (verbindlich)" mit Text */
    grundlage: string
    grundlageName?: string
    /** Untertitel für wörtliche Zitate (optional) */
    zitate?: string
    medium?: string
    eintraege: AbgleichEintrag[]
  },
  ai: Ai
): Promise<InhaltsBefund[]> {
  if (!o.eintraege.length || !o.grundlage.trim()) return []
  const name = o.grundlageName ?? 'Szenenliste'
  const d = await ai<AbgleichAntwort>({
    system: `Du prüfst Material zu ${
      o.medium ?? 'einem Film'
    } streng gegen die verbindliche ${name}. Du schreibst nichts neu, du prüfst nur. Du prüfst NUR Aussagen darüber, was im ${
      o.medium?.replace(/^einem /, '') ?? 'Film'
    } vorkommt. Allgemeine Arbeitsaufträge ohne Inhaltsaussage („Achte auf die Musik") und allgemeines Fachwissen (Definitionen, Begriffe, Zusammenhänge, die nicht behaupten, dass etwas im ${
      o.medium?.replace(/^einem /, '') ?? 'Film'
    } geschieht) sind keine Aussagen – nimm sie gar nicht erst auf.`,
    user: [
      `${name.toUpperCase()} (verbindlich):\n${o.grundlage}`,
      o.zitate?.trim() ? `UNTERTITEL/TRANSKRIPT (für wörtliche Zitate):\n${o.zitate.slice(0, 60000)}` : '',
      'Zerlege jeden Eintrag in einzelne Aussagen über das, was im Material vorkommt (wer, was, wo, wann, in welcher Reihenfolge, Zahlen, Zitate) – auch in Lösungen, als richtig geltenden Ankreuzmöglichkeiten und Lückentexten. Prüfe jede:',
      `- belegt: steht so in der ${name};`,
      `- nicht_belegt: kommt in der ${name} nicht vor;`,
      `- widerspricht: die ${name} sagt etwas anderes;`,
      '- reihenfolge: die Ereignisse stimmen, aber die Reihenfolge (zuerst/danach, Abfolge einer Ordnungsaufgabe, Reihenfolge der Fragen während des Sehens) nicht.',
      'Definitionen und Fachbegriffe („Autokratie bedeutet …") prüfst du nicht; wohl aber, ob ihre Anwendung auf den Inhalt stimmt („Im Kurs bestimmt nur Wenger …").',
      'Falsche Ankreuzmöglichkeiten (Ablenker) sollen nicht belegt sein – sie sind KEIN Befund, solange die Lösung sie als falsch führt. Deutungen und Meinungsfragen sind kein Befund, solange sie keine falschen Tatsachen voraussetzen.',
      '',
      'EINTRÄGE:',
      ...o.eintraege.map((e, i) => `[${i + 1}] (${e.art})\n${e.text.slice(0, 6000)}`)
    ]
      .filter(Boolean)
      .join('\n'),
    schemaName: 'inhalt_abgleich',
    schema: SCHEMA
  })
  return abgleichAuswerten(d, o.eintraege, name)
}
