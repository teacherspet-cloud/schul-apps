/**
 * FILMINHALT ABSICHERN (24.12.2026, abgestimmt mit der Lehrkraft; Gedächtnis „Filminhalt absichern 24.12.2026")
 *
 * Befund: Ohne Inhaltsangabe schrieb die KI Aufgaben zu einem Spielfilm aus dem Gedächtnis – Szenen, Figuren und
 * Reihenfolge stimmten dann nicht immer. Jetzt:
 *  1. QUELLEN: Untertitel (hochgeladene SRT/VTT-Datei oder die geladenen YouTube-/Mediathek-Untertitel), die Inhaltsangabe
 *     der Lehrkraft und Fundstellen aus dem Netz (Wikipedia-Abschnitt „Handlung", Filmhefte von bpb/kinofenster mit
 *     Sequenzprotokoll, filmportal.de). Die KI nennt nur Adressen; den Text lädt die App selbst – eine erfundene Adresse
 *     liefert nichts und fällt heraus.
 *  2. SZENENLISTE: Die KI baut daraus eine nummerierte Liste in Filmreihenfolge (Zeit, Ort, Figuren, Geschehen) – jede
 *     Szene mit Quelle; Szenen ohne vorhandene Quelle verwirft das Programm. Widersprüche zwischen Quellen werden markiert.
 *     Gibt es gar keine Quelle, schreibt die KI die Liste aus ihrem Wissen, deutlich als „ungeprüft" markiert.
 *  3. BESTÄTIGEN: Die Lehrkraft sieht die Liste durch, ändert sie und bestätigt sie – erst dann entsteht das Blatt, und die
 *     KI stützt Aufgaben und Lösungen ausschließlich darauf.
 *  4. ABGLEICH: Nach dem Erstellen zerlegt eine getrennte KI-Anfrage Aufgaben und Lösungen in einzelne Aussagen über den
 *     Film und prüft jede gegen die Szenenliste (Inhalt UND Reihenfolge). Unbelegtes wird einmal nachgebessert, der Rest
 *     steht als Hinweis „[Filmabgleich]" am Baustein.
 */
import { arr, enumOf, num, obj, str } from '../../../shared/aiSchema'
import type { GeladeneQuelle, Quellentreffer } from '@shared/types'
import type { FilmSzenenliste, Sheet, VideoSetup, WorksheetMeta, WsBlock } from '../model/types'
import type { AiCall } from './generate'
import { abgleichAuswerten, inhaltAbgleichen, type AbgleichAntwort } from '../../../shared/inhaltsAbgleich'

const s = (x: unknown): string => (typeof x === 'string' ? x.trim() : '')

export interface FilmDienste {
  netzsuche: (auftrag: string) => Promise<Quellentreffer[]>
  laden: (url: string) => Promise<GeladeneQuelle>
  ai: AiCall
}

// ---------------------------------------------------------------- Untertitel

const zeitmarke = (sek: number): string => {
  const h = Math.floor(sek / 3600)
  const m = Math.floor((sek % 3600) / 60)
  const x = Math.floor(sek % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`
}
const sekunden = (t: string): number => {
  const teile = t.trim().replace(',', '.').split(':').map(Number)
  return teile.some((x) => !Number.isFinite(x)) ? NaN : teile.reduce((a, x) => a * 60 + x, 0)
}

/**
 * SRT- oder WebVTT-Datei → „[m:ss] Text"-Zeilen, gebündelt zu Abschnitten von rund 20 Sekunden (wie die YouTube-Untertitel,
 * sources/untertitel.ts). Formatierungen (<i>, {\an8}), Sprecher-Tags und Wiederholungen fallen weg.
 */
export function untertitelLesen(roh: string, buendel = 20): string {
  const bloecke = roh
    .replace(/\r/g, '')
    .replace(/^\uFEFF/, '')
    .split(/\n\s*\n/)
  const zeilen: { start: number; text: string }[] = []
  for (const b of bloecke) {
    const z = b.split('\n')
    const i = z.findIndex((x) => /-->/.test(x))
    if (i < 0) continue
    const start = sekunden(z[i].split('-->')[0].trim().split(/\s/)[0])
    if (!Number.isFinite(start)) continue
    const text = z
      .slice(i + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\{\\[^}]*\}/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (text && zeilen[zeilen.length - 1]?.text !== text) zeilen.push({ start, text })
  }
  const aus: { start: number; text: string }[] = []
  for (const z of zeilen) {
    const letzte = aus[aus.length - 1]
    if (letzte && z.start - letzte.start < buendel) letzte.text += ` ${z.text}`
    else aus.push({ ...z })
  }
  return aus.map((z) => `[${zeitmarke(z.start)}] ${z.text}`).join('\n')
}

// ---------------------------------------------------------------- Stand

const zeitmarkenText = (t: string): boolean => /^\[\d{1,2}:\d{2}(?::\d{2})?\]/m.test(t)

/** Kennung der Angaben, für die die Liste gebaut wurde */
export const szenenFuer = (v: Pick<VideoSetup, 'title' | 'section' | 'summary' | 'untertitel' | 'filmprotokoll'>): string =>
  [
    v.title,
    v.section,
    v.untertitel?.name ?? '',
    String(v.untertitel?.text.length ?? 0),
    String(v.filmprotokoll?.text.length ?? 0),
    String(v.summary.trim().length)
  ]
    .map((x) => x.trim().toLowerCase())
    .join('|')

export const szenenAktuell = (v: VideoSetup | undefined): boolean => Boolean(v?.szenenliste && v.szenenliste.fuer === szenenFuer(v))

/** Ist die Szenenliste bestätigt und passt sie noch zu den Angaben? (Voraussetzung zum Erstellen) */
export const szenenBereit = (v: VideoSetup | undefined): boolean => Boolean(v && v.szenenBestaetigt && szenenAktuell(v))

// ---------------------------------------------------------------- Netzquellen

/** Aus einer Fundstelle der Teil mit der Handlung bzw. dem Sequenzprotokoll (höchstens `max` Zeichen) */
export function handlungsTeil(text: string, max = 14000): string {
  // Erste Fundstelle des Stichworts, hinter der zusammenhängender Text folgt (Überschrift, kein Menüeintrag);
  // ein Sequenzprotokoll geht einer Inhaltsangabe vor
  const stelle = (muster: RegExp): number => {
    for (const m of text.matchAll(muster)) {
      const danach = text.slice(m.index!, m.index! + 600)
      if ((danach.match(/[.!?]/g) ?? []).length >= 3) return m.index!
    }
    return -1
  }
  // Überschriften stehen auf eigener Zeile – ein Menüeintrag „Handlung Kritik Besetzung" nicht
  const erste = (...muster: RegExp[]): number => muster.map(stelle).find((i) => i >= 0) ?? -1
  const ab = Math.max(
    0,
    erste(
      /^\s*Sequenzprotokoll\b.*$/gm,
      /\bSequenzprotokoll\b/g,
      /^\s*(Handlung|Inhaltsangabe|Inhalt|Plot|Synopsis)\s*(\[[^\]]*\])?\s*$/gm,
      /\b(Handlung|Inhaltsangabe|Inhalt|Plot|Synopsis)\b/g
    )
  )
  // Sequenzprotokolle (viele Zeitmarken) ganz: Echtlauf „Die Welle" 24.12.2026 – nach 14 000 Zeichen fehlten ab 1:10 die Zeiten
  const zeitmarken = (text.match(/\b\d{1,2}:\d{2}\b/g) ?? []).length
  const grenze = zeitmarken >= 15 || /Sequenzprotokoll/i.test(text) ? Math.max(max, 40000) : max
  return text.slice(ab, ab + grenze).trim()
}

// ---------------------------------------------------------------- Szenenliste

const SZENEN_SCHEMA = obj({
  szenen: arr(
    obj({
      zeit: str('Zeitmarke m:ss bzw. h:mm:ss, wenn eine Quelle sie liefert (Untertitel, Sequenzprotokoll) – sonst leer'),
      ort: str('Ort der Szene, kurz'),
      figuren: str('beteiligte Figuren, kommagetrennt'),
      geschehen: str('was in der Szene passiert – sachlich, 1–2 Sätze, keine Deutung'),
      quellen: arr(str(), 'Kürzel der Quellen, die die Szene belegen (U, L, Q1 … bzw. W ohne Quelle)'),
      status: enumOf(['belegt', 'widerspruch', 'erschlossen'])
    })
  ),
  vorher: str('Wird nur ein Abschnitt gezeigt: was davor geschieht, in 1–2 Sätzen – sonst leer'),
  widersprueche: arr(str(), 'Stellen, an denen sich Quellen widersprechen (welche Quellen, worin)'),
  luecken: arr(str(), 'Teile des Films, zu denen die Quellen nichts oder nur wenig sagen'),
  dauer: num('Laufzeit in Minuten, falls eine Quelle sie nennt, sonst 0')
})

interface SzenenAntwort {
  szenen?: { zeit?: string; ort?: string; figuren?: string; geschehen?: string; quellen?: string[]; status?: string }[]
  vorher?: string
  widersprueche?: string[]
  luecken?: string[]
}

type Quelle = FilmSzenenliste['quellen'][number] & { text: string }

/** Szenenliste aus der KI-Antwort: Szenen ohne vorhandene Quelle fallen heraus, Zeitmarken müssen aufsteigen */
export function szenenlisteBauen(d: SzenenAntwort, quellen: Quelle[], v: VideoSetup, ungeprueft: boolean): FilmSzenenliste {
  const nrn = new Set(quellen.map((q) => q.nr.toUpperCase()))
  if (ungeprueft) nrn.add('W')
  const hinweise: string[] = []
  const alle = (d.szenen ?? []).filter((x) => s(x.geschehen))
  const gut = alle.map((x) => ({ ...x, quellen: (x.quellen ?? []).map((q) => s(q).toUpperCase()).filter((q) => nrn.has(q)) })).filter((x) => x.quellen.length)
  if (alle.length > gut.length) hinweise.push(`${alle.length - gut.length} Szene(n) ohne nachprüfbare Quelle verworfen.`)
  let vorher = -1
  const zeilen = gut.map((x, i) => {
    const zeit = s(x.zeit)
    const sek = zeit ? sekunden(zeit) : NaN
    if (Number.isFinite(sek)) {
      if (sek < vorher) hinweise.push(`Szene ${i + 1}: Die Zeitmarke ${zeit} liegt vor der vorigen – Reihenfolge prüfen.`)
      vorher = sek
    }
    const zusatz = x.status === 'widerspruch' ? ' [Quellen widersprechen sich – prüfen]' : x.status === 'erschlossen' ? ' [erschlossen]' : ''
    return `${i + 1}. ${zeit ? `[${zeit}] ` : ''}${s(x.ort) ? `${s(x.ort)} – ` : ''}${s(x.figuren) ? `${s(x.figuren)}: ` : ''}${s(
      x.geschehen
    )} (${x.quellen.join(', ')})${zusatz}`
  })
  if (gut.length < 4) hinweise.push('Weniger als vier belegte Szenen – Quellen ergänzen (z. B. Untertiteldatei) oder die Liste selbst ergänzen.')
  for (const w of d.widersprueche ?? []) if (s(w)) hinweise.push(`Quellen widersprechen sich: ${s(w)}`)
  for (const l of d.luecken ?? []) if (s(l)) hinweise.push(`Lücke: ${s(l)}`)
  if (ungeprueft) hinweise.unshift('UNGEPRÜFT: Keine Quelle gefunden – die Liste stammt aus dem Wissen der KI. Bitte am Film prüfen und korrigieren.')
  const text = [s(d.vorher) ? `Vorher: ${s(d.vorher)}` : '', ...zeilen].filter(Boolean).join('\n')
  return {
    text,
    quellen: quellen.map(({ text: _t, ...q }) => q),
    hinweise,
    ...(ungeprueft ? { ungeprueft: true } : {}),
    fuer: szenenFuer(v)
  }
}

/** Quellen sammeln und die Szenenliste bauen (ohne Bestätigung) */
export async function filmSzenenRecherchieren(
  v: VideoSetup,
  meta: Pick<WorksheetMeta, 'subjectLabel' | 'topic' | 'grade'>,
  dienste: FilmDienste,
  melde: (t: string) => void = () => undefined
): Promise<FilmSzenenliste> {
  const titel = v.title.trim()
  if (!titel) throw new Error('Bitte zuerst den Titel des Films angeben.')
  const quellen: Quelle[] = []
  // Untertitel: hochgeladene Datei vor den geladenen YouTube-/Mediathek-Untertiteln
  const untertitel = v.untertitel?.text.trim() || (zeitmarkenText(v.summary) ? v.summary.trim() : '')
  if (untertitel)
    quellen.push({
      nr: 'U',
      titel: v.untertitel?.name ? `Untertitel (${v.untertitel.name})` : 'Untertitel/Transkript des Videos',
      art: 'untertitel',
      text: untertitel.slice(0, 140_000)
    })
  if (v.filmprotokoll?.text.trim())
    quellen.push({
      nr: 'F',
      titel: `Sequenzprotokoll aus der Filmdatei (${v.filmprotokoll.name}, Gemini)`,
      art: 'datei',
      text: v.filmprotokoll.text.slice(0, 120_000)
    })
  const eigene = v.summary.trim() && !zeitmarkenText(v.summary) ? v.summary.trim() : ''
  if (eigene) quellen.push({ nr: 'L', titel: 'Inhaltsangabe der Lehrkraft', art: 'lehrkraft', text: eigene.slice(0, 20000) })
  // Netz: Wikipedia, Filmhefte, filmportal – nur bei Filmen mit Titel (bei reinen Untertiteln eines Lernvideos genügt U)
  if (v.kind !== 'lernvideo' || !untertitel) {
    melde('Suche nach Inhaltsangaben und Filmheften …')
    const treffer = await dienste
      .netzsuche(
        [
          `Film „${titel}"${v.platform.trim() ? ` (${v.platform.trim()})` : ''}.`,
          'Suche Seiten, die die Handlung ausführlich und in der Reihenfolge des Films beschreiben: (1) den Wikipedia-Artikel zum Film (Abschnitt „Handlung" bzw. „Plot"), (2) ein Filmheft der Bundeszentrale für politische Bildung (bpb.de) oder von kinofenster.de/VISION KINO, möglichst mit Sequenzprotokoll, (3) filmportal.de oder ausführliches Lehrermaterial.',
          'Keine Shop-, Streaming- oder Kinoprogrammseiten. Mindestens drei verschiedene Seiten.'
        ].join('\n')
      )
      .catch(() => [] as Quellentreffer[])
    melde(`Lade ${Math.min(5, treffer.length)} Fundstellen …`)
    const geladen = await Promise.all(treffer.slice(0, 5).map((t) => dienste.laden(t.url).catch(() => null)))
    geladen.forEach((g, i) => {
      if (g && !g.fehler && g.text && g.wortzahl >= 150)
        quellen.push({
          nr: `Q${quellen.filter((q) => q.art === 'netz').length + 1}`,
          titel: g.titel || treffer[i].titel,
          url: g.url || treffer[i].url,
          art: 'netz',
          text: handlungsTeil(g.text)
        })
    })
  }
  const ungeprueft = quellen.length === 0
  melde(ungeprueft ? 'Keine Quelle gefunden – die KI schreibt eine vorläufige Szenenliste …' : `Die KI baut die Szenenliste aus ${quellen.length} Quelle(n) …`)
  const d = await dienste.ai<SzenenAntwort>({
    system:
      'Du erstellst für eine Lehrkraft eine Szenenliste zu einem Film. Sie ist die einzige Grundlage für Aufgaben und Lösungen – jede Angabe muss stimmen. Erfinde nichts.',
    user: [
      `Film: „${titel}"${v.minutes ? `, Laufzeit ${v.minutes} Minuten` : ''}${
        v.section.trim() ? `; im Unterricht gezeigt wird der Abschnitt ${v.section.trim()}` : ''
      }.`,
      `Fach ${meta.subjectLabel}, Klasse ${meta.grade}, Thema: ${meta.topic}.`,
      ungeprueft
        ? 'Es liegt KEINE Quelle vor. Schreibe die Szenenliste aus deinem Wissen über genau diesen Film; Quelle jeder Szene ist „W". Lass weg, was du nicht sicher weißt, und markiere Unsicheres mit status „erschlossen". Erfinde keine Zeitmarken.'
        : [
            'REGELN:',
            '- Nur was in den Quellen steht. Jede Szene nennt die Kürzel ihrer Quellen. Nichts aus eigenem Wissen ergänzen.',
            '- Reihenfolge = Reihenfolge im Film, wie er gezeigt wird (Rückblenden dort, wo sie im Film stehen).',
            '- Zeitmarken nur aus den Untertiteln (U), dem Sequenzprotokoll der Filmdatei (F) oder einem Sequenzprotokoll eines Filmhefts; sonst leer lassen.',
            '- Das Sequenzprotokoll F hat eine KI aus dem Film selbst erstellt: Es belegt die Reihenfolge; Namen und Deutungen daraus nur, wenn eine zweite Quelle sie stützt, sonst status „erschlossen".',
            '- Untertitel zeigen nur, was gesprochen wird: Ordne Gesprochenes den Szenen zu, die die Inhaltsangaben beschreiben; was nur aus den Untertiteln erschlossen ist, bekommt status „erschlossen".',
            '- Widersprechen sich Quellen (Reihenfolge, wer was tut, Ausgang), nimm status „widerspruch" und beschreibe es unter widersprueche.',
            v.section.trim()
              ? `- Liste nur die Szenen des gezeigten Abschnitts ${v.section.trim()} auf; was davor geschieht, steht knapp unter vorher.`
              : '- Ganzer Film: 12–40 Szenen, je nach Länge; Lernvideo/Kurzfilm entsprechend weniger.',
            '',
            'QUELLEN:',
            ...quellen.map((q) => `[${q.nr}] ${q.titel}${q.url ? ` (${q.url})` : ''}:\n${q.text}`)
          ].join('\n')
    ].join('\n\n'),
    schemaName: 'film_szenen',
    schema: SZENEN_SCHEMA
  })
  return szenenlisteBauen(d, quellen, v, ungeprueft)
}

// ---------------------------------------------------------------- Regel für die Aufgaben

/** Auftrag an die KI beim Erstellen: die bestätigte Szenenliste ist die einzige Grundlage */
export function szenenRegel(v: VideoSetup | undefined): string {
  if (!v || !szenenBereit(v)) return ''
  const l = v.szenenliste!
  return [
    `- SZENENLISTE DES FILMS (von der Lehrkraft geprüft und bestätigt – EINZIGE Grundlage für alles, was Aufgaben, Lösungen, Merkkästen und der Video-Baustein über den Inhalt sagen; nichts aus deinem Vorwissen, keine Szene, Figur oder Einzelheit, die hier nicht steht):`,
    l.text,
    '- Halte die Reihenfolge der Szenen ein: Aufgaben während des Sehens folgen dem Film; „zuerst/danach/am Ende" muss zur Liste passen.',
    '- Jede Lösung zu einer Aufgabe über den Film nennt die Szene(n) in Klammern, z. B. „(Szene 7)".',
    l.ungeprueft ? '- Die Liste stammt nicht aus Quellen; frage deshalb nicht nach Einzelheiten, die nur in einer Szene vorkommen.' : ''
  ]
    .filter(Boolean)
    .join('\n')
}

// ---------------------------------------------------------------- Abgleich nach dem Erstellen

/** Was die KI über einen Baustein zu sehen bekommt (Text, Aufgabe, Lösung – ohne Gestaltung) */
function bausteinText(b: WsBlock): string {
  const x = b as unknown as Record<string, unknown>
  const felder = ['title', 'instruction', 'body', 'answer', 'parts', 'solution', 'videoTeacherNote', 'items', 'statements']
  const teile = felder.filter((f) => x[f] !== undefined && x[f] !== '').map((f) => `${f}: ${typeof x[f] === 'string' ? x[f] : JSON.stringify(x[f])}`)
  return teile.join('\n').slice(0, 6000)
}

export interface FilmBefund {
  blockId: string
  text: string
}

/** Befunde je Baustein aus der Antwort des Prüfers */
export const abgleichBefunde = (d: AbgleichAntwort, bloecke: WsBlock[]): FilmBefund[] =>
  abgleichAuswerten(
    d,
    bloecke.map((b) => ({ id: b.id, art: b.type, text: '' }))
  ).map((x) => ({ blockId: x.id, text: x.text }))

/** Aussagen der Bausteine gegen die Szenenliste prüfen (getrennte Anfrage, shared/inhaltsAbgleich.ts) */
export async function filmAbgleich(sheet: Sheet, meta: WorksheetMeta, ai: AiCall, nur?: Set<string>): Promise<FilmBefund[]> {
  const v = meta.video
  if (!v || !szenenBereit(v)) return []
  const bloecke = sheet.blocks.filter((b) => (!nur || nur.has(b.id)) && ['task', 'video', 'infoBox', 'text', 'scaffold'].includes(b.type))
  const befunde = await inhaltAbgleichen(
    {
      grundlage: v.szenenliste!.text,
      zitate: v.untertitel?.text.trim() || (zeitmarkenText(v.summary) ? v.summary.trim() : ''),
      eintraege: bloecke.map((b) => ({ id: b.id, art: b.type, text: bausteinText(b) }))
    },
    ai as never
  )
  return befunde.map((x) => ({ blockId: x.id, text: x.text }))
}
