/**
 * KI-Fragenkatalog zu einem Lernvideo (12.12.2026, Wunsch der Lehrkraft): while-viewing (an Zeitmarken bzw. nach einer
 * Folie – das Video hält an) und after-viewing (nach dem Video), als Auswahlfragen oder offene Aufgaben – auch für
 * schon vorhandene Videos.
 *
 * Quelle: beim Erklärfilm das Drehbuch mit den Zeitmarken der Vertonung; bei Datei und YouTube ein von der Lehrkraft
 * eingefügtes Transkript (YouTube: „Transkript anzeigen“, mit Zeitangaben). Ohne Zeitangaben gibt es nur Aufgaben nach
 * dem Video – die KI rät keine Zeitmarken.
 *
 * Faustregeln (keine Studienbelege, didaktische Praxis): während des Ansehens kurze Verständnisfragen zu Stellen, die
 * gerade zu sehen/hören waren (höchstens etwa eine pro Minute, damit das Video nicht zerfällt); danach Anwendung,
 * Transfer und Reflexion, gern offen. Antwortoptionen gleich lang und plausibel, keine „alle/keine der genannten“.
 */
import { felderAusKi, type NeueFrageArt } from './hoerFragen'
import { autoTranskript, teileVon, transkriptAusschnitt, zeitSekunden, zeitText, type Kontrollfrage, type Lernvideo } from './lernvideo'

export type KatalogPhase = 'waehrend' | 'nach' | 'beides'
export type KatalogTyp = 'mc' | 'offen' | 'gemischt'

export interface KatalogWunsch {
  phase: KatalogPhase
  typ: KatalogTyp
  /** Zahl während bzw. danach (wird begrenzt) */
  waehrend: number
  nach: number
  /** Sprache der Fragen: Deutsch oder die Zielsprache des Fachs */
  sprache: 'de' | 'ziel'
  /** Freitext der Lehrkraft */
  hinweis?: string
  /** Hörtext (16.12.2026): erlaubte weitere Formate bei „gemischt“ (fehlt = alle) */
  formate?: NeueFrageArt[]
}

export const KATALOG_MAX = 20

/** Gibt es im Text Zeitangaben (m:ss)? */
export const hatZeitangaben = (text: string | undefined): boolean => /(^|[\s[(])\d{1,2}:\d{2}(:\d{2})?(?=[\s\])]|$)/m.test(text ?? '')

/** Quelltext für die KI und ob Zeitmarken möglich sind */
export function katalogQuelle(
  v: Pick<Lernvideo, 'art' | 'drehbuch' | 'ton' | 'transkript' | 'teile' | 'datei'> & Partial<Pick<Lernvideo, 'link' | 'transkriptAuto'>>
): { text: string; mitZeit: boolean; folien: boolean } {
  if (v.art === 'erklaerfilm' && v.drehbuch?.length) {
    const z = v.ton?.zeitmarken ?? []
    const text = v.drehbuch
      .map((s, i) => `Folie ${i + 1}${z[i] !== undefined ? ` [${zeitText(z[i])}]` : ''}: ${s.ueberschrift}\n${s.sprechtext}`)
      .join('\n\n')
      .slice(0, 24000)
    return { text, mitZeit: false, folien: true }
  }
  // Eingefügtes Transkript vor dem automatischen (12.12.2026); bei YouTube nur der Ausschnitt zwischen Start und Ende
  const roh = (v.transkript ?? '').trim() || autoTranskript(v)
  const t = (v.art === 'link' && v.link ? transkriptAusschnitt(roh, zeitSekunden(v.link.start), zeitSekunden(v.link.ende)) : roh).trim().slice(0, 40000)
  return { text: t, mitZeit: hatZeitangaben(t), folien: false }
}

const SYSTEM = [
  'Du erstellst für eine Lehrkraft einen Fragenkatalog zu einem Lernvideo (while-viewing und after-viewing).',
  'Halte dich streng an den Inhalt der Quelle (Drehbuch bzw. Transkript); erfinde nichts, was dort nicht steht.',
  'while-viewing (phase "waehrend"): kurze Verständnisfragen zu einer Stelle, die gerade zu sehen/hören war. Beim Erklärfilm gib die Folie an,',
  'nach der gefragt wird (folie, ab 1). Bei Transkripten mit nummerierten Zeilen (Z1, Z2 …) gib in zeile die Nummer der LETZTEN Zeile an,',
  'die man gehört haben muss, um die Frage zu beantworten – die App hält erst am ENDE dieser Zeile an (die Zeitangabe einer Zeile ist ihr',
  'Anfang). zeit dann leer lassen. Fragen über das Video bzw. den Hörtext verteilen, nicht alle am Anfang.',
  'after-viewing (phase "nach"): Anwendung, Transfer, Vergleich, Stellungnahme oder Zusammenfassung – gern als offene Aufgabe.',
  'Auswahlfragen (art "mc"): 3 oder 4 Optionen, genau eine richtig (richtig = Index ab 0), Ablenker plausibel und ähnlich lang, keine',
  '„alle/keine der genannten“. erklaerung: ein Satz, warum die Lösung stimmt. Offene Aufgaben (art "offen"): optionen leer, richtig -1,',
  'erklaerung = knapper Erwartungshorizont (was eine gute Antwort enthält). Sprache und Niveau wie angegeben; die Lernenden werden geduzt.'
].join('\n')

const SCHEMA = {
  type: 'object',
  properties: {
    fragen: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          phase: { type: 'string', enum: ['waehrend', 'nach'] },
          art: { type: 'string', enum: ['mc', 'offen'] },
          frage: { type: 'string' },
          optionen: { type: 'array', items: { type: 'string' } },
          richtig: { type: 'integer' },
          erklaerung: { type: 'string' },
          folie: { type: 'integer', description: 'Nur Erklärfilm, while-viewing: nach welcher Folie (ab 1), sonst 0' },
          zeile: { type: 'integer', description: 'Nur Transkript, while-viewing: Nummer der letzten Zeile mit der Antwort (Z…), sonst 0' },
          zeit: { type: 'string', description: 'Nur, wenn das Transkript keine Zeilennummern hat: Zeitmarke m:ss, sonst leer' },
          teil: { type: 'integer', description: 'Nur bei mehreren Videoteilen: Teil ab 1, sonst 0' }
        },
        required: ['phase', 'art', 'frage', 'optionen', 'richtig', 'erklaerung', 'folie', 'zeile', 'zeit', 'teil'],
        additionalProperties: false
      }
    }
  },
  required: ['fragen'],
  additionalProperties: false
} as const

/** Hörtext (16.12.2026): Schema mit den weiteren Formaten – alle Felder sind Pflicht (strenges Schema), ungenutzte bleiben leer */
const SCHEMA_HOER = (() => {
  const item = SCHEMA.properties.fragen.items
  return {
    ...SCHEMA,
    properties: {
      fragen: {
        type: 'array',
        items: {
          ...item,
          properties: {
            ...item.properties,
            art: { type: 'string', enum: ['mc', 'offen', 'rf', 'zuordnen', 'luecke', 'reihe'] },
            aussagen: {
              type: 'array',
              description: 'Nur rf: Aussagen mit loesung r (richtig), f (falsch), n (nicht gesagt; nur wenn mitNicht)',
              items: {
                type: 'object',
                properties: { text: { type: 'string' }, loesung: { type: 'string', enum: ['r', 'f', 'n'] } },
                required: ['text', 'loesung'],
                additionalProperties: false
              }
            },
            mitNicht: { type: 'boolean', description: 'Nur rf: dritte Möglichkeit „nicht gesagt“' },
            ziele: { type: 'array', items: { type: 'string' }, description: 'Nur zuordnen: Ziele, z. B. die Sprechenden' },
            eintraege: {
              type: 'array',
              description: 'Nur zuordnen: Aussagen mit ziel = Nummer des Ziels ab 1 (0 = passt zu keinem, höchstens eine)',
              items: {
                type: 'object',
                properties: { text: { type: 'string' }, ziel: { type: 'integer' } },
                required: ['text', 'ziel'],
                additionalProperties: false
              }
            },
            luecken: {
              type: 'array',
              description: 'Nur luecke: Notizzeilen mit Text vor/nach der Lücke und erlaubten Antworten (1–3 Wörter)',
              items: {
                type: 'object',
                properties: { vor: { type: 'string' }, nach: { type: 'string' }, antworten: { type: 'array', items: { type: 'string' } } },
                required: ['vor', 'nach', 'antworten'],
                additionalProperties: false
              }
            },
            schritte: { type: 'array', items: { type: 'string' }, description: 'Nur reihe: Ereignisse/Schritte in der RICHTIGEN Reihenfolge' }
          },
          required: [...item.required, 'aussagen', 'mitNicht', 'ziele', 'eintraege', 'luecken', 'schritte']
        }
      }
    }
  }
})()

const FORMAT_REGELN: Record<NeueFrageArt, string> = {
  rf: 'rf (Richtig/Falsch): 3–6 Aussagen zu Hauptaussagen und Einzelheiten, etwa gleich viele richtige und falsche; mitNicht nur ab B1 und nur, wenn eine Aussage wirklich weder bestätigt noch widerlegt wird. Falsche Aussagen sind plausibel, nicht absurd.',
  zuordnen:
    'zuordnen: bei mehreren Sprechenden oder Beiträgen – ziele = die Sprechenden (Namen wie im Skript), 3–6 Aussagen in eigenen Worten (nicht wörtlich), höchstens eine passt zu keinem (ziel 0).',
  luecke:
    'luecke (Notizen ergänzen): selektives Hören – Zahlen, Uhrzeiten, Namen, Orte, Preise; 3–6 Zeilen wie ein Notizzettel, Antwort 1–3 Wörter WÖRTLICH aus dem Hörtext, Varianten (z. B. „10“, „ten“) als weitere antworten.',
  reihe: 'reihe: bei Erzählung, Anleitung, Wegbeschreibung oder Ablauf – 4–6 kurze Ereignisse in der gehörten Reihenfolge (die App mischt sie).'
}

export interface KatalogRoh {
  fragen?: {
    phase?: unknown
    art?: unknown
    frage?: unknown
    optionen?: unknown
    richtig?: unknown
    erklaerung?: unknown
    folie?: unknown
    zeile?: unknown
    zeit?: unknown
    aussagen?: unknown
    mitNicht?: unknown
    ziele?: unknown
    eintraege?: unknown
    luecken?: unknown
    schritte?: unknown
    teil?: unknown
  }[]
}

const SPRACHE: Record<string, string> = {
  en: 'Englisch',
  fr: 'Französisch',
  es: 'Spanisch',
  la: 'Latein',
  it: 'Italienisch',
  ru: 'Russisch',
  nl: 'Niederländisch'
}

/** Anfrage an die KI (Schema wie window.api.ai.structured es erwartet) */
export function katalogAnfrage(
  v: Pick<Lernvideo, 'art' | 'titel' | 'thema' | 'lernziel' | 'ziel' | 'drehbuch' | 'ton' | 'transkript' | 'teile' | 'datei' | 'fragen'>,
  w: KatalogWunsch,
  zielsprache: string | null,
  /** Hörtext-App (12.12.2026): derselbe Katalog zu einem Hörtext (while-/after-listening) */
  medium: 'video' | 'hoertext' = 'video'
): { system: string; user: string; schemaName: string; schema: Record<string, unknown> } {
  const q = katalogQuelle(v)
  const phase: KatalogPhase = !q.mitZeit && !q.folien ? 'nach' : w.phase
  // 0 ist erlaubt (12.12.2026): z. B. nur Fragen während, keine Aufgaben danach
  const anz = (n: number): number => Math.max(0, Math.min(KATALOG_JE_PHASE, Math.round(n) || 0))
  const teile = teileVon(v)
  const sprache = w.sprache === 'ziel' && zielsprache ? SPRACHE[zielsprache] ?? zielsprache : 'Deutsch'
  // Weitere Formate nur bei Hörtexten und „gemischt“ (16.12.2026)
  const formate: NeueFrageArt[] = medium === 'hoertext' && w.typ === 'gemischt' ? w.formate ?? ['rf', 'zuordnen', 'luecke', 'reihe'] : []
  const user = [
    `${medium === 'hoertext' ? 'Hörtext' : 'Video'}: ${v.titel}${v.thema && v.thema !== v.titel ? ` – Thema: ${v.thema}` : ''}`,
    v.lernziel ? `Lernziel: ${v.lernziel}` : '',
    `Zielgruppe: ${v.ziel.fach}, Klasse ${v.ziel.jahrgang}${v.ziel.niveau ? `, GER ${v.ziel.niveau}` : ''}`,
    `Sprache der Fragen: ${sprache}`,
    phase === 'nach'
      ? 'while-viewing: keine (keine Zeitangaben in der Quelle)'
      : anz(w.waehrend)
      ? `while-viewing: ${anz(w.waehrend)} Fragen`
      : 'while-viewing: keine',
    phase !== 'waehrend' && anz(w.nach) ? `after-viewing: ${anz(w.nach)} Aufgaben` : 'after-viewing: keine',
    `Art: ${
      w.typ === 'mc'
        ? 'nur Auswahlfragen'
        : w.typ === 'offen'
        ? 'nur offene Aufgaben'
        : medium === 'hoertext' && formate.length
        ? `gemischt – während des Hörens passend zum Text abwechselnd mc und ${formate.join(', ')}; danach überwiegend offene Aufgaben`
        : 'while-viewing überwiegend Auswahlfragen, after-viewing überwiegend offene Aufgaben'
    }`,
    teile.length > 1
      ? `Das Video hat ${teile.length} Teile (${teile
          .map((t, i) => `${i + 1}: ${t.titel || `Teil ${i + 1}`}`)
          .join('; ')}); Zeitmarken gelten je Teil, gib teil an.`
      : '',
    v.fragen.length ? `Schon vorhanden (nicht wiederholen):\n${v.fragen.map((f) => `- ${f.frage}`).join('\n')}` : '',
    w.hinweis?.trim() ? `Wunsch der Lehrkraft: ${w.hinweis.trim()}` : '',
    '',
    q.folien ? 'Drehbuch (Folien mit Sprechtext):' : q.mitZeit ? 'Transkript (Zeilen Z…, Zeitangabe = Anfang der Zeile):' : 'Transkript:',
    (q.mitZeit && !q.folien ? nummeriert(q.text) : q.text) || '(keine Quelle – nur aus Thema und Lernziel; dann nur after-viewing)'
  ]
    .filter((x) => x !== '')
    .join('\n')
  const system =
    medium === 'hoertext'
      ? `${SYSTEM}
Hier ist die Quelle ein HÖRTEXT (Skript mit Zeitmarken der Aufnahme): while-viewing bedeutet während des Hörens (die Aufnahme hält an), after-viewing nach dem Hören. Frage nur nach Gehörtem, nicht nach Bildern.${
          formate.length
            ? `
Weitere Formate (art), passend zur Textsorte und zum Niveau gemischt – nicht jedes muss vorkommen, keins erzwingen, wenn der Text nicht passt. Eine Aufgabe dieser Formate zählt als EINE Frage; frage = kurze Arbeitsanweisung; zeile = letzte Zeile, in der die Antworten ALLER Einträge gesagt wurden; optionen leer, richtig -1. Ungenutzte Felder leer lassen (leere Listen, mitNicht false).
${formate.map((a) => `- ${FORMAT_REGELN[a]}`).join('\n')}`
            : ''
        }`
      : SYSTEM
  return {
    system,
    user,
    schemaName: 'lernvideo_fragenkatalog',
    schema: (formate.length ? SCHEMA_HOER : SCHEMA) as unknown as Record<string, unknown>
  }
}

const neueId = (): string => Math.random().toString(36).slice(2, 10)

/** Transkript mit Zeilennummern Z1, Z2 … (Teil-Überschriften bleiben ohne Nummer) – dieselbe Zerlegung wie `transkriptAbsaetze` */
function nummeriert(text: string): string {
  let teil = -1
  return transkriptAbsaetze(text)
    .map((a, i) => {
      const kopf = a.teil !== teil && a.teil > 0 ? `Teil ${a.teil + 1}\n` : ''
      teil = a.teil
      return `${kopf}Z${i + 1}${a.t !== undefined ? ` [${zeitText(a.t)}]` : ''} ${a.text}`
    })
    .join('\n')
}

/**
 * Bestehende Fragen, die genau am ANFANG einer Zeile halten (Fehlerbild bis 0.4.424), ans Ende dieser Zeile setzen.
 * Nur Während-Fragen mit gemessenen Zeilenanfängen; Spielraum 0,6 s. Gibt die neue Liste und die Zahl der Änderungen.
 */
export function anZeilenende(fragen: Kontrollfrage[], absaetze: TranskriptAbsatz[], genau: ZeilenZeiten): { fragen: Kontrollfrage[]; geaendert: number } {
  if (absaetze.length !== genau.anfaenge.length) return { fragen, geaendert: 0 }
  let geaendert = 0
  const neu = fragen.map((f) => {
    if (f.phase === 'nach' || typeof f.zeit !== 'number') return f
    const k = genau.anfaenge.findIndex((t, i) => i > 0 && Math.abs(t - (f.zeit as number)) <= 0.6)
    if (k < 0) return f
    const ende = zeilenEnde(absaetze, k, genau)
    if (ende === undefined || ende <= f.zeit) return f
    geaendert++
    return { ...f, zeit: ende }
  })
  return { fragen: neu, geaendert }
}

/** Genaue Zeilenanfänge (Hörtext: aus der Aufnahme gemessen) und Gesamtdauer – sonst gelten die gerundeten Angaben im Transkript */
export interface ZeilenZeiten {
  anfaenge: number[]
  ende?: number
}

/**
 * Haltepunkt am ENDE einer Transkriptzeile (16.12.2026, Befund „A shared world of difference": Die KI setzte jede Frage auf
 * den ANFANG der Zeile mit der Antwort – der Ton hielt an, bevor die Antwort zu hören war). Ende = Anfang der nächsten Zeile
 * desselben Teils, bei der letzten Zeile das Ende der Aufnahme bzw. eine Schätzung nach Wörtern. Ohne gemessene Zeiten
 * (gerundet auf Sekunden) eine halbe Sekunde später, lieber spät als mitten im Satz.
 */
export function zeilenEnde(absaetze: TranskriptAbsatz[], i: number, genau?: ZeilenZeiten, dauer?: number): number | undefined {
  const a = absaetze[i]
  if (!a || a.t === undefined) return undefined
  const start = (k: number): number | undefined => (genau && absaetze.length === genau.anfaenge.length ? genau.anfaenge[k] : absaetze[k]?.t)
  const naechste = absaetze.findIndex((b, k) => k > i && b.teil === a.teil && b.t !== undefined)
  const gemessen = Boolean(genau && absaetze.length === genau.anfaenge.length)
  const rund = (x: number): number => Math.round(x * 10) / 10
  if (naechste >= 0) {
    const t = start(naechste)
    if (t !== undefined) return rund(gemessen ? Math.max(0, t - 0.05) : t + 0.5)
  }
  const ende = genau?.ende ?? dauer
  if (ende) return rund(Math.max(0, ende - 0.2))
  const woerter = a.text.split(/\s+/).filter(Boolean).length
  return rund((start(i) ?? a.t) + (woerter * 60) / 150 + 1)
}

/**
 * Antwort der KI prüfen und in Kontrollfragen umwandeln. Verworfen wird, was nicht passt: leere Fragen, Auswahl ohne
 * 2–6 Optionen oder ohne gültige Lösung, Zeitmarken außerhalb des Videos, while-viewing ohne Stelle.
 */
export function katalogAus(
  roh: KatalogRoh | null | undefined,
  v: Pick<Lernvideo, 'art' | 'drehbuch' | 'ton' | 'transkript' | 'teile' | 'datei' | 'link'>,
  w: Pick<KatalogWunsch, 'typ'>,
  genau?: ZeilenZeiten
): Kontrollfrage[] {
  const q = katalogQuelle(v)
  const absaetze = q.mitZeit && !q.folien ? transkriptAbsaetze(q.text) : []
  const n = v.drehbuch?.length ?? 0
  const teile = teileVon(v)
  const linkEnde = zeitSekunden(v.link?.ende)
  const aus: Kontrollfrage[] = []
  const s = (x: unknown, max = 400): string => (typeof x === 'string' ? x.trim().slice(0, max) : '')
  for (const f of roh?.fragen ?? []) {
    const frage = s(f.frage, 500)
    if (!frage) continue
    const neu = ['rf', 'zuordnen', 'luecke', 'reihe'].includes(String(f.art)) ? (String(f.art) as NeueFrageArt) : null
    const felder = neu && w.typ === 'gemischt' ? felderAusKi(neu, f as Record<string, unknown>) : null
    if (neu && !felder) continue
    let art: 'mc' | 'offen' = f.art === 'offen' ? 'offen' : 'mc'
    if (w.typ === 'mc' && art === 'offen') continue
    if (w.typ === 'offen') art = 'offen'
    const optionen =
      art === 'mc' && Array.isArray(f.optionen)
        ? (f.optionen as unknown[])
            .map((o) => s(o, 200))
            .filter(Boolean)
            .slice(0, 6)
        : []
    const richtig = Number(f.richtig)
    if (!felder && art === 'mc' && (optionen.length < 2 || !Number.isInteger(richtig) || richtig < 0 || richtig >= optionen.length)) continue
    const erklaerung = s(f.erklaerung, 600)
    const basis: Kontrollfrage = felder
      ? {
          id: neueId(),
          nachSzene: Math.max(0, n - 1),
          frage,
          optionen: [],
          richtig: -1,
          ...(erklaerung ? { erklaerung } : {}),
          art: neu as NeueFrageArt,
          ...felder
        }
      : {
          id: neueId(),
          nachSzene: Math.max(0, n - 1),
          frage,
          optionen,
          richtig: art === 'mc' ? richtig : -1,
          ...(erklaerung ? { erklaerung } : {}),
          ...(art === 'offen' ? { art: 'offen' as const } : {})
        }
    if (f.phase !== 'waehrend') {
      aus.push({ ...basis, phase: 'nach' })
      continue
    }
    if (q.folien) {
      const folie = Number(f.folie)
      if (!Number.isInteger(folie) || folie < 1 || folie > n) continue
      aus.push({ ...basis, nachSzene: folie - 1 })
      continue
    }
    if (!q.mitZeit) continue
    // Bevorzugt die Zeile (Haltepunkt an ihrem Ende), sonst die genannte Zeitmarke
    const zi = Number(f.zeile)
    const az = Number.isInteger(zi) && zi >= 1 && zi <= absaetze.length ? absaetze[zi - 1] : undefined
    if (az) {
      const azTeil = teile.length > 1 ? Math.min(teile.length - 1, az.teil) : 0
      const azDauer = teile.length > 1 ? teile[azTeil]?.sekunden : v.art === 'link' ? linkEnde : v.datei?.sekunden
      const ende = zeilenEnde(absaetze, zi - 1, genau, azDauer)
      if (ende !== undefined) {
        aus.push({ ...basis, zeit: azDauer ? Math.min(ende, azDauer) : ende, ...(azTeil ? { teil: azTeil } : {}) })
        continue
      }
    }
    const zeit = zeitSekunden(s(f.zeit, 12))
    if (zeit === undefined) continue
    const teil = teile.length > 1 ? Math.max(0, Math.min(teile.length - 1, (Number(f.teil) || 1) - 1)) : 0
    const dauer = teile.length > 1 ? teile[teil]?.sekunden : v.art === 'link' ? linkEnde : v.datei?.sekunden
    if (dauer && zeit > dauer) continue
    aus.push({ ...basis, zeit, ...(teil ? { teil } : {}) })
  }
  // Während-Fragen in Videoreihenfolge, danach die After-viewing-Aufgaben
  const rang = (f: Kontrollfrage): number => (f.phase === 'nach' ? 1e9 : (f.teil ?? 0) * 1e6 + (f.zeit ?? f.nachSzene))
  return aus.sort((a, b) => rang(a) - rang(b)).slice(0, KATALOG_MAX)
}

// ---------------------------------------------------------------- Fragen-Werkstatt (12.12.2026, abgestimmt)

/** Ein Absatz des Transkripts: Teil (mehrere Videodateien, ab 0), Zeitmarke (Sekunden, falls angegeben) und Text */
export interface TranskriptAbsatz {
  teil: number
  t?: number
  text: string
}

const ZEIT_VORN = /^\s*[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*[-–:]?\s*(.*)$/
const TEIL_KOPF = /^\s*===\s*Teil\s+(\d+)/i

/**
 * Transkript für die Anzeige: je Zeile mit Zeitangabe vorn ein Absatz („[1:05] …“, „1:05 …“, „(1:05) …“); Zeilen ohne
 * Zeitangabe hängen am vorigen Absatz. „=== Teil n … ===“ (mehrere Videodateien) setzt den Teil.
 */
export function transkriptAbsaetze(text: string): TranskriptAbsatz[] {
  const aus: TranskriptAbsatz[] = []
  let teil = 0
  for (const roh of text.split(/\r?\n/)) {
    const zeile = roh.trim()
    if (!zeile) continue
    const k = TEIL_KOPF.exec(zeile)
    if (k) {
      teil = Math.max(0, Number(k[1]) - 1)
      continue
    }
    const m = ZEIT_VORN.exec(zeile)
    const t = m ? zeitSekunden(m[1]) : undefined
    if (m && t !== undefined) aus.push({ teil, t, text: m[2].trim() })
    else if (aus.length && aus[aus.length - 1].teil === teil) aus[aus.length - 1].text += `${aus[aus.length - 1].text ? ' ' : ''}${zeile}`
    else aus.push({ teil, text: zeile })
  }
  return aus.filter((a) => a.text || a.t !== undefined)
}

/** Voreinstellungen des KI-Katalogs (Kacheln) */
export type KatalogVorlage = 'kurz' | 'ausfuehrlich' | 'nach'
export const KATALOG_VORLAGEN: Record<KatalogVorlage, { titel: string; text: string; wunsch: Pick<KatalogWunsch, 'phase' | 'typ' | 'waehrend' | 'nach'> }> = {
  kurz: { titel: 'Kurz', text: '2 Fragen während, 1 Aufgabe danach', wunsch: { phase: 'beides', typ: 'gemischt', waehrend: 2, nach: 1 } },
  ausfuehrlich: { titel: 'Ausführlich', text: '4 Fragen während, 2 Aufgaben danach', wunsch: { phase: 'beides', typ: 'gemischt', waehrend: 4, nach: 2 } },
  nach: { titel: 'Nur danach', text: '3 offene Aufgaben nach dem Ende', wunsch: { phase: 'nach', typ: 'offen', waehrend: 1, nach: 3 } }
}

/** Höchstzahl je Phase, die angefragt werden kann */
export const KATALOG_JE_PHASE = 15

/**
 * Voreinstellung passend zur Länge (16.12.2026, Rückmeldung der Lehrkraft: „unabhängig von der Länge zu wenige Fragen").
 * Richtwert wie bei den Hörverstehensaufgaben (listeningRules: B1 6–10 Aufgaben auf 1,5–3 Minuten): Ausführlich eine
 * Frage je rund 20 Sekunden, Kurz je rund 45 Sekunden, Nur danach eine Aufgabe je rund 30 Sekunden. Ohne bekannte Länge
 * bleiben die festen Werte als Untergrenze.
 */
export function katalogVorlage(
  k: KatalogVorlage,
  sekunden: number
): { titel: string; text: string; wunsch: Pick<KatalogWunsch, 'phase' | 'typ' | 'waehrend' | 'nach'> } {
  const basis = KATALOG_VORLAGEN[k]
  if (!(sekunden > 0)) return basis
  const je = (sek: number, min: number, max: number): number => Math.max(min, Math.min(max, Math.round(sekunden / sek)))
  const fr = (n: number): string => `${n} ${n === 1 ? 'Frage' : 'Fragen'}`
  const af = (n: number): string => `${n} ${n === 1 ? 'Aufgabe' : 'Aufgaben'}`
  if (k === 'kurz') {
    const w = je(45, 2, 6)
    const n = sekunden > 240 ? 2 : 1
    return { titel: basis.titel, text: `${fr(w)} während, ${af(n)} danach`, wunsch: { ...basis.wunsch, waehrend: w, nach: n } }
  }
  if (k === 'ausfuehrlich') {
    const w = je(20, 4, 12)
    const n = je(90, 2, 4)
    return { titel: basis.titel, text: `${fr(w)} während, ${af(n)} danach`, wunsch: { ...basis.wunsch, waehrend: w, nach: n } }
  }
  const n = je(30, 3, 8)
  return { titel: basis.titel, text: `${n} offene Aufgaben nach dem Ende`, wunsch: { ...basis.wunsch, nach: n } }
}
