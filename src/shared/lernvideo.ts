/**
 * Lernvideos (Etappe 2, 10.12.2026; abgestimmt mit der Lehrkraft): eigene App „Lernvideos" – Erklärfilme aus Folien und
 * Stimme (KI-Drehbuch, Freigabe durch die Lehrkraft, Vertonung über ElevenLabs), Videos aus NotebookLM (halbautomatisch),
 * eigene Dateien und Links. Einbettbar in Arbeitsblätter (Video-Baustein mit QR-Code), abspielbar für Lernende über
 * /v/<kennung> (ohne Anmeldung, wie Hörtexte).
 *
 * Anpassung an die Lerngruppe (Entscheidungen vom 10.12.2026):
 *  - Sprache der Erklärung automatisch nach Jahrgang: Unterstufe auf Deutsch mit Beispielen in der Zielsprache, ab
 *    Klasse 9 bzw. GER B1 in der Zielsprache – je Video umstellbar. In der Zielsprache nur bekannter Wortschatz.
 *  - EIN Video je Lerngruppe; Basis- bzw. Plus-Fassung auf Knopfdruck (eigenes Video, einzeln freigebbar).
 *  - Kontrollfragen optional je Video (das Video hält an; Antworten angemeldeter Lernender sieht die Lehrkraft).
 *  - Länge nach Richtwerten je Jahrgang (Kl. 5–6: 2–3 min, 7–8: 3–4, 9–10: 4–5, Oberstufe: 5–8); Längeres in Kapiteln.
 *  - Löschen: Warnung, 30 Tage Papierkorb; die Adresse spielt so lange weiter.
 *
 * Diese Datei kennt weder Electron noch React.
 */

export type VideoArt = 'erklaerfilm' | 'datei' | 'link'
export type VideoStufe = 'standard' | 'basis' | 'plus'
/** 'de' = Erklärung auf Deutsch (Beispiele in der Zielsprache), 'ziel' = in der Zielsprache */
export type ErklaerSprache = 'de' | 'ziel'
export type SprachNiveau = 'einfach' | 'standard' | 'fach'

export const LERNVIDEO_KORB_TAGE = 30

/**
 * Höchstgröße einer hochgeladenen Videodatei (10.12.2026): 500 MB. Am Server über einen eigenen Weg, der die Datei
 * beim Empfang auf die Platte schreibt (POST /server/lernvideo/upload) – der allgemeine Kanal trüge nur ~45 MB.
 */
export const LERNVIDEO_MAX_BYTES = 500 * 1024 * 1024
export const LERNVIDEO_MIME_ENDUNG: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }
const TAG_MS = 86_400_000

/** Eine Folie des Erklärfilms */
export interface Szene {
  id: string
  art: 'titel' | 'regel' | 'beispiel' | 'merksatz' | 'zusammenfassung'
  ueberschrift: string
  /** Stichpunkte auf der Folie (kurz – der gesprochene Text steht NICHT wörtlich auf der Folie) */
  punkte: string[]
  /** Wörter/Wortteile, die auf der Folie farbig hervorgehoben werden */
  hervorheben: string[]
  /** Was die Stimme zu dieser Folie sagt */
  sprechtext: string
  /** Kapitel (bei längeren Filmen), ab 1 */
  kapitel?: number
  /** Anschauungsclip zur Folie (Etappe 3: Gemini Omni, stumm, wenige Sekunden) – läuft in der Folie in Schleife */
  clip?: { fileName: string; sekunden: number; prompt: string; erstellt: string }
}

/**
 * Sprecher-Avatar (Etappe 3, 10.12.2026): HeyGen bewegt einen Avatar lippensynchron zur vorhandenen, von der Lehrkraft
 * geprüften Vertonung (ElevenLabs). Die Abspielseite zeigt die Folien groß und den Avatar davor in der Ecke – im Takt
 * derselben Zeitmarken, Kontrollfragen und Kapitel bleiben. Wird neu vertont, ist der Avatar veraltet.
 */
export interface SprecherAuftrag {
  anbieter: 'heygen'
  avatarId: string
  avatarName: string
  vorschauBild?: string
  /** Kennung des Auftrags beim Anbieter */
  auftragId?: string
  status: 'laeuft' | 'fertig' | 'fehler'
  fehler?: string
  gestartet: string
  /** Für welche Vertonung (Länge in Sekunden) – weicht sie ab, ist der Avatar veraltet */
  tonSekunden: number
  /** Geschätzte Kosten beim Start (Euro) */
  euro: number
  fileName?: string
  bytes?: number
}

export interface Kontrollfrage {
  id: string
  /** Nach welcher Szene (Index) das Video anhält */
  nachSzene: number
  frage: string
  optionen: string[]
  /** Index der richtigen Option */
  richtig: number
  /** Kurze Rückmeldung, warum */
  erklaerung?: string
}

export interface Zielgruppe {
  fachId: string
  fach: string
  jahrgang: number
  /** Namen für die KI, Kennungen für die Auswahlfelder */
  schulform?: string
  schulformId?: string
  bundesland?: string
  bundeslandId?: string
  /** GER-Niveau bei Sprachen */
  niveau?: string
  /** Lerngruppe (nur Kennung und Name – keine Personendaten) */
  lerngruppe?: { id: string; name: string }
  /** Vorwissen der Lerngruppe (zusammengefasst, ohne Namen) */
  vorwissen?: string
  /** Lehrwerk-Stand, z. B. „Green Line 2, Unit 3" */
  lehrwerk?: string
  /** Bekannte Wörter (Auszug) – in der Zielsprache nur diese plus wenige neue */
  bekannteWoerter?: string[]
}

export interface Lernvideo {
  id: string
  titel: string
  art: VideoArt
  thema: string
  lernziel: string
  /** Lernziel für die Lernenden („Ich kann …“, 10.12.2026 aus den Themenvorschlägen) – steht auf der Abspielseite */
  ichKann?: string
  ziel: Zielgruppe
  stufe: VideoStufe
  /** Basis/Plus: von welchem Video abgeleitet */
  grundVideo?: string
  sprache: ErklaerSprache
  sprachNiveau: SprachNiveau
  /** Ziellänge in Sekunden (aus den Richtwerten, änderbar) */
  zielSekunden: number
  /** Erklärfilm */
  drehbuch?: Szene[]
  /** Drehbuch von der Lehrkraft freigegeben (erst dann wird vertont) */
  drehbuchFrei?: boolean
  /** Vertonung des Erklärfilms: eine Datei, Beginn jeder Szene in Sekunden */
  ton?: { fileName: string; sekunden: number; zeitmarken: number[]; skript: string; stimme: string }
  /** Sprecher-Avatar zur Vertonung (Etappe 3) */
  sprecher?: SprecherAuftrag
  /**
   * Eigene Datei oder NotebookLM-Video (MP4/WebM). Seit 12.12.2026 (mehrere Dateien je Thema): der ERSTE Teil, mit der
   * Gesamtdauer aller Teile – so bleiben Liste, Vorschau und ältere Stände unverändert lesbar.
   */
  datei?: { fileName: string; bytes: number; mime: string; sekunden?: number }
  /** Alle Videodateien in ihrer Reihenfolge (12.12.2026); fehlt = nur `datei` (siehe `teileVon`) */
  teile?: VideoTeil[]
  /** Netzvideo */
  link?: { url: string; start?: string; ende?: string; plattform?: string }
  fragen: Kontrollfrage[]
  fragenAn: boolean
  /** Herkunft für die Kennzeichnung: 'ki' = Drehbuch/Stimme von KI, 'notebooklm', 'eigen' */
  herkunft: 'ki' | 'notebooklm' | 'eigen'
  /** Adresse für Lernende (/v/<kennung>) – vom Server vergeben */
  url?: string
  /** Im Papierkorb seit (ISO) */
  geloescht?: string
  erstellt: string
  geaendert: string
}

// ---------------------------------------------------------------- Anpassung an die Lerngruppe

/** Richtwerte der Länge je Jahrgang (Sekunden): [von, bis] */
export function laengeRichtwert(jahrgang: number): [number, number] {
  if (jahrgang <= 6) return [120, 180]
  if (jahrgang <= 8) return [180, 240]
  if (jahrgang <= 10) return [240, 300]
  return [300, 480]
}

/** Vorgeschlagene Ziellänge (Mitte des Richtwerts, auf 15 s gerundet) */
export const zielLaenge = (jahrgang: number): number => {
  const [a, b] = laengeRichtwert(jahrgang)
  return Math.round((a + b) / 2 / 15) * 15
}

/** Ab dieser Länge in Kapitel teilen (Sekunden) */
export const KAPITEL_AB = 300

const NIVEAU_RANG: Record<string, number> = { 'Pre-A1': 0, A1: 1, 'A1+': 1.5, A2: 2, 'A2+': 2.5, B1: 3, 'B1+': 3.5, B2: 4, C1: 5, C2: 6 }
const niveauRang = (n: string | undefined): number => (n ? NIVEAU_RANG[n.trim()] ?? NIVEAU_RANG[n.trim().slice(0, 2)] ?? -1 : -1)

/** Sprache der Erklärung: Fremdsprachen ab Klasse 9 bzw. B1 in der Zielsprache, sonst Deutsch; andere Fächer Deutsch */
export function sprachVorschlag(z: Pick<Zielgruppe, 'jahrgang' | 'niveau'>, hatZielsprache: boolean): ErklaerSprache {
  if (!hatZielsprache) return 'de'
  return z.jahrgang >= 9 || niveauRang(z.niveau) >= NIVEAU_RANG.B1 ? 'ziel' : 'de'
}

/** Sprachniveau der Erklärung: Unterstufe einfach, Oberstufe Fachsprache */
export function sprachNiveauVorschlag(jahrgang: number): SprachNiveau {
  if (jahrgang <= 6) return 'einfach'
  if (jahrgang >= 11) return 'fach'
  return 'standard'
}

/** Sprechtempo (Wörter je Minute) für die Längenplanung: jünger und in der Zielsprache langsamer */
export function sprechtempo(jahrgang: number, sprache: ErklaerSprache, niveau?: string): number {
  if (sprache === 'ziel') {
    const r = niveauRang(niveau)
    return r >= 0 && r < 3 ? 105 : r >= 4 ? 140 : 120
  }
  return jahrgang <= 6 ? 125 : jahrgang <= 10 ? 140 : 150
}

/** Wörter Sprechtext, die zur Ziellänge passen */
export const sprechWoerterFuer = (sekunden: number, wpm: number): number => Math.round((sekunden / 60) * wpm)

/** Neue Wörter in der Zielsprache höchstens (Rest bekannter Wortschatz) */
export const NEUE_WOERTER_MAX = 5

/** Alle Vorschläge für ein neues Video aus der Zielgruppe */
export function vorschlaegeFuer(z: Zielgruppe, hatZielsprache: boolean): Pick<Lernvideo, 'sprache' | 'sprachNiveau' | 'zielSekunden'> {
  return { sprache: sprachVorschlag(z, hatZielsprache), sprachNiveau: sprachNiveauVorschlag(z.jahrgang), zielSekunden: zielLaenge(z.jahrgang) }
}

// ---------------------------------------------------------------- Drehbuch

const woerter = (s: string): number => s.split(/\s+/).filter(Boolean).length

/** Sprechtext aller Szenen */
export const drehbuchSkript = (d: Szene[]): string =>
  d
    .map((s) => s.sprechtext.trim())
    .filter(Boolean)
    .join('\n')

/** Geschätzte Länge des Drehbuchs (Sekunden) – mit kurzer Pause je Folie */
export function drehbuchSekunden(d: Szene[], wpm: number): number {
  return Math.round(d.reduce((sum, s) => sum + (woerter(s.sprechtext) / Math.max(60, wpm)) * 60 + 0.8, 0))
}

export interface DrehbuchBefund {
  art: 'zu-lang' | 'zu-kurz' | 'folie-voll' | 'ablesen' | 'leer' | 'kein-merksatz'
  text: string
  szene?: number
}

/**
 * Prüfregeln (Mayer, Multimedia-Lernen): kurze Folien (Signalisieren statt Textwände), kein wörtliches Ablesen
 * (Redundanz), ein Merksatz am Ende, Länge im Richtwert (±25 %).
 */
export function pruefeDrehbuch(d: Szene[], zielSekunden: number, wpm: number): DrehbuchBefund[] {
  const out: DrehbuchBefund[] = []
  if (!d.length) return [{ art: 'leer', text: 'Das Drehbuch hat keine Folien.' }]
  const sek = drehbuchSekunden(d, wpm)
  if (sek > zielSekunden * 1.25) out.push({ art: 'zu-lang', text: `Etwa ${dauerText(sek)} statt ${dauerText(zielSekunden)} – kürzen oder in Kapitel teilen.` })
  if (sek < zielSekunden * 0.5) out.push({ art: 'zu-kurz', text: `Nur etwa ${dauerText(sek)} – für ${dauerText(zielSekunden)} fehlt Inhalt.` })
  d.forEach((s, i) => {
    if (!s.sprechtext.trim()) out.push({ art: 'leer', text: `Folie ${i + 1} hat keinen Sprechtext.`, szene: i })
    const folie = woerter([s.ueberschrift, ...s.punkte].join(' '))
    if (folie > 40) out.push({ art: 'folie-voll', text: `Folie ${i + 1} ist zu voll (${folie} Wörter) – höchstens etwa 40.`, szene: i })
    const sprech = s.sprechtext.toLowerCase().replace(/\s+/g, ' ')
    const abgelesen = s.punkte.filter((p) => p.trim().length > 25 && sprech.includes(p.toLowerCase().replace(/\s+/g, ' ').trim()))
    if (abgelesen.length >= 2) out.push({ art: 'ablesen', text: `Folie ${i + 1}: Die Stimme liest die Stichpunkte wörtlich vor – lieber erklären.`, szene: i })
  })
  if (!d.some((s) => s.art === 'merksatz' || s.art === 'zusammenfassung'))
    out.push({ art: 'kein-merksatz', text: 'Es fehlt ein Merksatz bzw. eine Zusammenfassung am Ende.' })
  return out
}

export const dauerText = (s: number): string => {
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return m ? `${m}:${String(r).padStart(2, '0')} min` : `${r} s`
}

/** Welche Szene läuft zur Zeit t (Sekunden)? (zeitmarken = Beginn jeder Szene) */
export function szeneZurZeit(zeitmarken: number[], t: number): number {
  let i = 0
  for (let k = 0; k < zeitmarken.length; k++) if (t >= zeitmarken[k]) i = k
  return i
}

/** Kapitel zuweisen: ab KAPITEL_AB etwa alle 2–3 Minuten an einer Folie vom Typ „titel" oder „regel" */
export function kapitelSetzen(d: Szene[], wpm: number): Szene[] {
  if (drehbuchSekunden(d, wpm) < KAPITEL_AB) return d.map(({ kapitel: _k, ...s }) => s)
  let kapitel = 1
  let laufend = 0
  return d.map((s, i) => {
    const dauer = (woerter(s.sprechtext) / Math.max(60, wpm)) * 60 + 0.8
    if (i > 0 && laufend >= 150 && (s.art === 'regel' || s.art === 'titel')) {
      kapitel++
      laufend = 0
    }
    laufend += dauer
    return { ...s, kapitel }
  })
}

// ---------------------------------------------------------------- Papierkorb

export const imKorb = (v: Pick<Lernvideo, 'geloescht'>): boolean => Boolean(v.geloescht)
export const korbBis = (geloescht: string): string => new Date(new Date(geloescht).getTime() + LERNVIDEO_KORB_TAGE * TAG_MS).toISOString()
export const korbAbgelaufen = (geloescht: string, jetzt = Date.now()): boolean => jetzt - new Date(geloescht).getTime() > LERNVIDEO_KORB_TAGE * TAG_MS

// ---------------------------------------------------------------- Kontrollfragen

/** Bereinigt KI-Fragen: 2–4 Optionen, gültiger Index, Szene im Drehbuch, höchstens 3 Fragen */
export function fragenBereinigen(roh: Partial<Kontrollfrage>[], szenen: number, neueId: () => string): Kontrollfrage[] {
  return roh
    .map((f) => {
      const optionen = (Array.isArray(f.optionen) ? f.optionen : [])
        .map((o) => String(o).trim())
        .filter(Boolean)
        .slice(0, 4)
      const richtig = Number(f.richtig)
      return {
        id: f.id || neueId(),
        nachSzene: Math.min(Math.max(0, Math.round(Number(f.nachSzene) || 0)), Math.max(0, szenen - 1)),
        frage: String(f.frage ?? '').trim(),
        optionen,
        richtig: Number.isInteger(richtig) && richtig >= 0 && richtig < optionen.length ? richtig : -1,
        ...(f.erklaerung ? { erklaerung: String(f.erklaerung).trim() } : {})
      }
    })
    .filter((f) => f.frage && f.optionen.length >= 2 && f.richtig >= 0)
    .sort((a, b) => a.nachSzene - b.nachSzene)
    .slice(0, 3)
}

// ---------------------------------------------------------------- Öffentliche Fassung (Abspielseite)

/** Was die Abspielseite /v/<kennung> braucht – nichts über die Lerngruppe */
export interface LernvideoOeffentlich {
  titel: string
  art: VideoArt
  drehbuch?: (Pick<Szene, 'art' | 'ueberschrift' | 'punkte' | 'hervorheben' | 'kapitel'> & { clip?: true })[]
  /** Sprecher-Avatar vorhanden (/v/<kennung>/sprecher) */
  sprecher?: true
  zeitmarken?: number[]
  sekunden?: number
  hatTon: boolean
  hatDatei: boolean
  mime?: string
  link?: { url: string }
  fragen: Omit<Kontrollfrage, 'richtig' | 'erklaerung'>[]
  /** Untertitel/Transkript: der Sprechtext je Szene */
  transkript?: string[]
  kiHinweis: string
  sprache: string
  /** „Nach dem Video kannst du …“ */
  ichKann?: string
  /** Mehrere Videodateien: Titel (und Dauer) je Teil; abgespielt über /v/<kennung>/video/<nr> */
  teile?: { titel: string; sekunden?: number }[]
}

/**
 * Mehrere Videodateien zu einem Thema (12.12.2026, Wunsch der Lehrkraft): Teile in fester Reihenfolge, je mit kurzem
 * Titel. Die Lernenden sehen sie nacheinander (der nächste startet von selbst) und können springen; die Kontrollfragen
 * kommen nach dem letzten Teil. Dateinamen: erster Teil wie bisher <id>.<endung>, weitere <id>-t<teil>.<endung>.
 */
export interface VideoTeil {
  id: string
  titel: string
  fileName: string
  bytes: number
  mime: string
  sekunden?: number
}

export const VIDEO_TEILE_MAX = 12

/** Die Teile eines Videos – ältere Stände mit nur `datei` als ein Teil */
export function teileVon(v: Pick<Lernvideo, 'teile' | 'datei'>): VideoTeil[] {
  if (v.teile?.length) return v.teile
  return v.datei ? [{ id: 'eins', titel: '', ...v.datei }] : []
}

/** Teile setzen: `datei` = erster Teil mit der Gesamtdauer (nur, wenn alle Teile eine Dauer haben) */
export function mitTeilen(teile: VideoTeil[]): Pick<Lernvideo, 'teile' | 'datei'> {
  if (!teile.length) return { teile: undefined, datei: undefined }
  const [a] = teile
  const summe = teile.every((t) => t.sekunden) ? teile.reduce((s, t) => s + (t.sekunden ?? 0), 0) : a.sekunden
  return { teile, datei: { fileName: a.fileName, bytes: a.bytes, mime: a.mime, ...(summe ? { sekunden: summe } : {}) } }
}

/** Kennung eines weiteren Teils (Dateiname <id>-t<kennung>) */
export const teilKennung = (): string => Math.random().toString(36).slice(2, 8)
export const gueltigeTeilKennung = (t: unknown): t is string => typeof t === 'string' && /^[a-z0-9]{1,12}$/.test(t)

export function oeffentlicheFassung(v: Lernvideo, sprachCode: string): LernvideoOeffentlich {
  const film = v.art === 'erklaerfilm' && v.drehbuch?.length
  return {
    titel: v.titel,
    art: v.art,
    ...(v.ichKann?.trim() ? { ichKann: v.ichKann.trim() } : {}),
    ...(film
      ? {
          drehbuch: v.drehbuch!.map((s) => ({
            art: s.art,
            ueberschrift: s.ueberschrift,
            punkte: s.punkte,
            hervorheben: s.hervorheben,
            ...(s.kapitel ? { kapitel: s.kapitel } : {}),
            ...(s.clip ? { clip: true as const } : {})
          })),
          ...(sprecherBereit(v) ? { sprecher: true as const } : {}),
          transkript: v.drehbuch!.map((s) => s.sprechtext)
        }
      : {}),
    ...(v.ton ? { zeitmarken: v.ton.zeitmarken, sekunden: v.ton.sekunden } : v.datei?.sekunden ? { sekunden: v.datei.sekunden } : {}),
    hatTon: Boolean(v.ton),
    hatDatei: Boolean(v.datei),
    ...(teileVon(v).length > 1 ? { teile: teileVon(v).map((t, i) => ({ titel: t.titel.trim() || `Teil ${i + 1}`, ...(t.sekunden ? { sekunden: t.sekunden } : {}) })) } : {}),
    ...(v.datei ? { mime: v.datei.mime } : {}),
    ...(v.link ? { link: { url: v.link.url } } : {}),
    fragen: v.fragenAn ? v.fragen.map(({ richtig: _r, erklaerung: _e, ...f }) => f) : [],
    kiHinweis:
      v.herkunft === 'notebooklm'
        ? 'Mit KI erstellt (NotebookLM) und von der Lehrkraft geprüft.'
        : v.herkunft === 'ki'
        ? `Drehbuch und Stimme${sprecherBereit(v) ? ', Sprecher-Avatar' : ''}${
            v.drehbuch?.some((s) => s.clip) ? ', Anschauungsclips' : ''
          } mit KI erstellt und von der Lehrkraft geprüft.`
        : '',
    sprache: v.sprache === 'ziel' ? sprachCode : 'de'
  }
}

/** Auswertung einer Antwort (Server): richtig? und die Erklärung */
export function antwortPruefen(v: Pick<Lernvideo, 'fragen'>, frageId: string, wahl: number): { richtig: boolean; loesung: number; erklaerung?: string } | null {
  const f = v.fragen.find((x) => x.id === frageId)
  if (!f) return null
  return { richtig: wahl === f.richtig, loesung: f.richtig, ...(f.erklaerung ? { erklaerung: f.erklaerung } : {}) }
}

// ---------------------------------------------------------------- Etappe 3: Sprecher-Avatar und Anschauungsclips

/** Ist der Sprecher-Avatar fertig und passt er zur aktuellen Vertonung? */
export function sprecherBereit(v: Pick<Lernvideo, 'sprecher' | 'ton'>): boolean {
  const s = v.sprecher
  return Boolean(s && s.status === 'fertig' && s.fileName && v.ton && Math.abs(s.tonSekunden - v.ton.sekunden) < 0.5)
}

/** Avatar zu einer älteren Vertonung (nach dem Neu-Vertonen) */
export function sprecherVeraltet(v: Pick<Lernvideo, 'sprecher' | 'ton'>): boolean {
  const s = v.sprecher
  return Boolean(s && s.status === 'fertig' && (!v.ton || Math.abs(s.tonSekunden - v.ton.sekunden) >= 0.5))
}

/**
 * FAUSTREGEL der Kosten (Stand 12/2026, Euro, eher großzügig; die Anbieter rechnen in US-Dollar bzw. Guthaben):
 *  - HeyGen Avatar IV über die Schnittstelle: etwa 2,30–4,80 $ je Minute → 0,06 € je Sekunde.
 *  - Gemini Omni 1.2 Flash, 720p: etwa 0,07 $ je Sekunde → 0,07 € je Sekunde.
 * Die Schätzung steht vor jedem Auftrag zur Bestätigung; über den Schlüssel der Schule zählt sie zum Monatsbudget.
 */
export const VIDEO_EURO_JE_SEKUNDE: Record<'heygen' | 'gemini', number> = { heygen: 0.06, gemini: 0.07 }

export const videoKosten = (anbieter: 'heygen' | 'gemini', sekunden: number): number =>
  Math.round(Math.max(0, sekunden) * VIDEO_EURO_JE_SEKUNDE[anbieter] * 100) / 100

export const euroText = (e: number): string => `${e.toFixed(2).replace('.', ',')} €`

/** Länge eines Anschauungsclips (Sekunden; Gemini Omni: 3–15) */
export const CLIP_SEKUNDEN = [4, 6, 8] as const
export const clipSekunden = (s: unknown): number => {
  const n = Math.round(Number(s))
  return Number.isFinite(n) ? Math.min(15, Math.max(3, n)) : 6
}

/** Vorschlag für die Bildbeschreibung eines Clips aus der Folie: ohne Text im Bild, ohne Sprache */
export function clipVorschlag(s: Pick<Szene, 'ueberschrift' | 'punkte'>, thema: string): string {
  const inhalt = [s.ueberschrift, ...s.punkte]
    .map((t) => t.trim())
    .filter(Boolean)
    .join('; ')
  return `Short calm educational b-roll clip for a school lesson about "${thema}", illustrating: ${inhalt}. Realistic, friendly, age-appropriate. No text, no captions, no letters, no logos, no speech.`
}

/** Dateiname eines Clips (Medienordner) – gehört zum Video <id> */
export const clipDateiName = (videoId: string, szeneId: string): string => `${videoId}-c-${szeneId.replace(/[^A-Za-z0-9]/g, '').slice(0, 12)}.mp4`

/** Zu welchem Video gehört eine Datei im Medienordner? (Sprecher „<id>-s.mp4", Clips „<id>-c-<szene>.mp4") */
export const videoIdVonDatei = (fileName: string): string => fileName.replace(/\.[a-z0-9]+$/i, '').replace(/-(s|c-[A-Za-z0-9]+|t[a-z0-9]+)$/, '')
