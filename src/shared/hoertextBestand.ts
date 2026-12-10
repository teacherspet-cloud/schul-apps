/**
 * Hörtext-App (10.12.2026, Wunsch der Lehrkraft; abgestimmt): alle Hörtexte aus Arbeitsblättern, Klassenarbeiten und
 * Lernzielkontrollen an EINER Stelle – anhören, Skript und Stimmen bearbeiten, neu vertonen, QR-Code, Transkript-Freigabe.
 *
 * Entscheidungen der Lehrkraft:
 *  - Jedes Material behält seine EIGENE Kopie des Hörtexts (wie bisher der Baustein `AudioBlock` im Material). Die App
 *    listet nur gemeinsam auf; eine Änderung wirkt nur in diesem Material.
 *  - „Löschen" nimmt NUR die Aufnahme (MP3) weg: Skript und Aufgaben bleiben, später neu vertonbar. Die Datei liegt
 *    30 Tage im Papierkorb (hoertexte/korb), der QR-Code spielt sie so lange weiter ab. Vorher warnt die App, in wie
 *    vielen Materialien dieselbe Aufnahme steckt (kopierte Materialien teilen die Datei).
 *
 * Diese Datei kennt weder Electron noch React: Sie findet Hörtexte in beliebigen Materialien (Arbeitsblatt: sheets[].blocks,
 * Klassenarbeit: parts[].blocks/weitereFassungen, Lernzielkontrolle: varianten[].blocks) und ändert sie.
 */

export type HoertextArt = 'arbeitsblatt' | 'klassenarbeit' | 'lernzielkontrolle'
export const HOERTEXT_ARTEN: HoertextArt[] = ['arbeitsblatt', 'klassenarbeit', 'lernzielkontrolle']
export const HOERTEXT_ART_NAME: Record<HoertextArt, string> = {
  arbeitsblatt: 'Arbeitsblatt',
  klassenarbeit: 'Klassenarbeit',
  lernzielkontrolle: 'Lernzielkontrolle'
}

/** So lange bleibt eine gelöschte Aufnahme wiederherstellbar (wie der Papierkorb des Explorers) */
export const AUFNAHME_KORB_TAGE = 30
const TAG_MS = 86_400_000

/** Aufnahme im Papierkorb – steht am Baustein, damit „Wiederherstellen" Zeitmarken und Abschnitte zurückbekommt */
export interface AufnahmeImKorb {
  fileName: string
  sekunden?: number
  zeitmarken?: number[]
  segmente?: unknown[]
  skript?: string
  /** Wann gelöscht (ISO) */
  geloescht: string
}

/** Ein Hörtext, wie die App ihn auflistet (ohne Tondaten) */
export interface HoertextEintrag {
  /** `${art}:${docId}:${blockId}` */
  schluessel: string
  art: HoertextArt
  docId: string
  docName: string
  blockId: string
  titel: string
  textSorte: string
  transkript: string
  sprecher: string[]
  durchgaenge: number
  /** Gemessene Spieldauer, sonst die geschätzte */
  sekunden: number
  fach: string
  fachId: string
  jahrgang: number | null
  niveau: string
  /** 'ki' = KI-Skript mit Sprachsynthese; 'archiv' = echte Aufnahme/fremdes Transkript */
  herkunft: 'ki' | 'archiv'
  /** Transkript aus Verlagsmaterial */
  fremd: boolean
  /** Dateiname der Aufnahme (fehlt = nicht vertont) */
  datei: string
  /** QR-Adresse (Server: …/h/<kennung>) */
  url: string
  /** Aufnahme liegt im Papierkorb */
  imKorb: { datei: string; geloescht: string; bis: string } | null
  /** Passt die Aufnahme noch zum Skript? (false = Skript nach dem Vertonen geändert) */
  aufnahmePasst: boolean
  /** In wie vielen Fassungen dieses Materials der Hörtext steht */
  fassungen: number
  /** Letzte Änderung des Materials (ISO) */
  geaendert: string
}

import { textSchluessel } from './vertonung'

type Obj = Record<string, unknown>
/** Tiefe Kopie – auch von Immer-Entwürfen (structuredClone scheitert an deren Proxys) */
const klon = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const istObj = (x: unknown): x is Obj => Boolean(x) && typeof x === 'object' && !Array.isArray(x)

/** Ist das ein Hörtext-Baustein? */
export const istHoertextBlock = (x: unknown): x is Obj & { id: string; type: 'audio' } =>
  istObj(x) && x.type === 'audio' && typeof x.id === 'string' && typeof x.transcript === 'string'

/** Alle Hörtext-Bausteine eines Materials (in Dokumentreihenfolge, auch mehrfach bei mehreren Fassungen) */
export function hoertextBloecke(payload: unknown): Obj[] {
  const out: Obj[] = []
  const lauf = (x: unknown, tiefe: number): void => {
    if (tiefe > 12 || !x || typeof x !== 'object') return
    if (Array.isArray(x)) {
      for (const y of x) lauf(y, tiefe + 1)
      return
    }
    if (istHoertextBlock(x)) {
      out.push(x)
      return
    }
    for (const [k, v] of Object.entries(x)) if (k !== 'dataUrl' && k !== 'thumb') lauf(v, tiefe + 1)
  }
  lauf(payload, 0)
  return out
}

/** Einträge eines gespeicherten Materials (`dok`: {id, name, updatedAt, payload}) */
export function hoertexteAusDokument(art: HoertextArt, dok: Obj, jetzt = Date.now()): HoertextEintrag[] {
  const payload = istObj(dok.payload) ? dok.payload : {}
  const meta = (istObj(payload.meta) ? payload.meta : {}) as Obj
  const docId = String(dok.id ?? '')
  const zaehler = new Map<string, number>()
  const erste = new Map<string, Obj>()
  for (const b of hoertextBloecke(payload)) {
    const id = String(b.id)
    zaehler.set(id, (zaehler.get(id) ?? 0) + 1)
    if (!erste.has(id)) erste.set(id, b)
  }
  const jg = Number(meta.grade ?? meta.jahrgang)
  return [...erste.values()].map((b) => {
    const audio = istObj(b.audio) ? b.audio : null
    const korb = istObj(b.aufnahmeImKorb) ? (b.aufnahmeImKorb as unknown as AufnahmeImKorb) : null
    const korbGueltig = korb && jetzt - new Date(korb.geloescht).getTime() < AUFNAHME_KORB_TAGE * TAG_MS ? korb : null
    const datei = audio && typeof audio.fileName === 'string' ? audio.fileName : ''
    const gemessen = audio && typeof audio.sekunden === 'number' ? audio.sekunden : 0
    const transkript = String(b.transcript ?? '')
    const sprecherAusSkript = [
      ...new Set(
        transkript
          .split(/\r?\n/)
          .map((z) => /^\s*([^:]{1,40}):/.exec(z)?.[1]?.trim() ?? '')
          .filter(Boolean)
      )
    ]
    const skriptBeiAufnahme = audio && typeof audio.skript === 'string' ? audio.skript : ''
    return {
      schluessel: `${art}:${docId}:${b.id}`,
      art,
      docId,
      docName: String(dok.name ?? ''),
      blockId: String(b.id),
      titel: String(b.title ?? '').trim() || 'Hörtext',
      textSorte: String(b.textType ?? ''),
      transkript,
      sprecher: sprecherAusSkript,
      durchgaenge: Number(b.plays) || 0,
      sekunden: Math.round(gemessen || Number(b.seconds) || 0),
      fach: String(meta.subjectLabel ?? meta.fach ?? ''),
      fachId: String(meta.subjectId ?? ''),
      jahrgang: Number.isFinite(jg) && jg > 0 ? jg : null,
      niveau: String(meta.cefrLevel ?? meta.niveau ?? ''),
      herkunft: b.origin === 'archiv' ? 'archiv' : 'ki',
      fremd: b.transkriptFremd === true,
      datei,
      url: typeof b.url === 'string' ? b.url : '',
      imKorb:
        !datei && korbGueltig
          ? {
              datei: korbGueltig.fileName,
              geloescht: korbGueltig.geloescht,
              bis: new Date(new Date(korbGueltig.geloescht).getTime() + AUFNAHME_KORB_TAGE * TAG_MS).toISOString()
            }
          : null,
      // Wie aufnahmeVeraltet (renderer/shared/verstehen/hoerzeit.ts): nur eigene Vertonungen mit Fingerabdruck
      aufnahmePasst: !datei || b.origin === 'archiv' || !skriptBeiAufnahme || skriptBeiAufnahme === textSchluessel(transkript),
      fassungen: zaehler.get(String(b.id)) ?? 1,
      geaendert: String(dok.updatedAt ?? dok.createdAt ?? '')
    } satisfies HoertextEintrag
  })
}

/*
 * Die folgenden Funktionen ändern das Material AN ORT UND STELLE (auch Immer-Entwürfe der offenen Programme) und
 * liefern die Zahl der geänderten Bausteine.
 */

/** Alle Bausteine mit dieser Kennung durch eine Kopie von `neu` ersetzen (jede Fassung bekommt ihre eigene Kopie) */
export function setzeHoertext(payload: unknown, neu: Obj): number {
  let n = 0
  for (const b of hoertextBloecke(payload))
    if (b.id === neu.id) {
      for (const k of Object.keys(b)) delete b[k]
      Object.assign(b, klon(neu))
      n++
    }
  return n
}

/** Einen Baustein (erste Fundstelle) über seine Kennung holen */
export function findeHoertext(payload: unknown, blockId: string): Obj | null {
  return hoertextBloecke(payload).find((b) => b.id === blockId) ?? null
}

/** „Aufnahme löschen": Ton weg, Skript und Aufgaben bleiben; die Angaben zur Aufnahme wandern an den Baustein */
export function aufnahmeEntfernen(payload: unknown, datei: string, jetzt = new Date()): number {
  let n = 0
  for (const b of hoertextBloecke(payload)) {
    if (!istObj(b.audio) || b.audio.fileName !== datei) continue
    const a = b.audio
    const korb: AufnahmeImKorb = {
      fileName: datei,
      ...(typeof a.sekunden === 'number' ? { sekunden: a.sekunden } : {}),
      ...(Array.isArray(a.zeitmarken) ? { zeitmarken: [...(a.zeitmarken as number[])] } : {}),
      ...(Array.isArray(a.segmente) ? { segmente: klon(a.segmente as unknown[]) } : {}),
      ...(typeof a.skript === 'string' ? { skript: a.skript } : {}),
      geloescht: jetzt.toISOString()
    }
    b.aufnahmeImKorb = korb
    delete b.audio
    n++
  }
  return n
}

/** „Wiederherstellen": die Aufnahme aus dem Papierkorb wieder an die Bausteine hängen */
export function aufnahmeZurueck(payload: unknown, datei: string): number {
  let n = 0
  for (const b of hoertextBloecke(payload)) {
    if (!istObj(b.aufnahmeImKorb) || b.aufnahmeImKorb.fileName !== datei || istObj(b.audio)) continue
    const { geloescht: _g, ...rest } = klon(b.aufnahmeImKorb) as unknown as AufnahmeImKorb
    b.audio = rest
    delete b.aufnahmeImKorb
    n++
  }
  return n
}

/** Kennung einer Server-Hörtextadresse (…/h/<kennung>) */
export const hoertextKennung = (url: string): string | null => /\/h\/([A-Za-z0-9_-]{16,40})$/.exec(url)?.[1] ?? null

/** Suche: jedes Wort muss in Titel, Textsorte, Material, Fach oder Skript vorkommen (Groß/klein und Umlaute egal) */
export function passtHoertext(e: HoertextEintrag, eingabe: string): boolean {
  const norm = (s: string): string =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/ß/g, 'ss')
  const heu = norm([e.titel, e.textSorte, e.docName, e.fach, e.niveau, e.jahrgang ? `${e.jahrgang}` : '', e.sprecher.join(' '), e.transkript].join(' '))
  return norm(eingabe)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => heu.includes(w))
}

/** Wie viele Materialien spielen dieselbe Aufnahme? (Kopierte Materialien teilen die Datei) */
export function nutzungenJeDatei(liste: HoertextEintrag[]): Map<string, HoertextEintrag[]> {
  const m = new Map<string, HoertextEintrag[]>()
  for (const e of liste) {
    const d = e.datei || e.imKorb?.datei
    if (!d) continue
    m.set(d, [...(m.get(d) ?? []), e])
  }
  return m
}
