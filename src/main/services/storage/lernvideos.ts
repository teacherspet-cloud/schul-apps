/**
 * Ablage der Lernvideos (Etappe 2, 10.12.2026; shared/lernvideo.ts).
 *
 *  - Video-Beschreibungen (Drehbuch, Fragen, Zielgruppe) als Dokumente in <userData>/lernvideos (erzeugeAblage).
 *  - Eigene Dateien und NotebookLM-Videos (MP4/WebM) in <userData>/lernvideo-medien/<id>.<endung>; am Server ohne
 *    Verschlüsselung (Video wird gestreamt, enthält keine Namen – shims/fs.ts).
 *  - Die Stimme des Erklärfilms entsteht über audio:speak mit der Kennung „lv-<id>" und liegt bei den Hörtexten.
 *  - Löschen (abgestimmt): Warnung, 30 Tage Papierkorb – das Video bleibt so lange abspielbar; danach räumt
 *    `aufraeumen` Dokument, Datei und Ton weg.
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, resolve, sep } from 'path'
import { loescheDatei, writeAtomic } from './atomar'
import { erzeugeAblage } from './dokumente'
import { korbAbgelaufen, type Lernvideo } from '@shared/lernvideo'
import { audioPath } from '../audio/elevenlabs'

export const LERNVIDEO_ABLAGE = erzeugeAblage('lernvideos', 'Lernvideo')

/** Höchstgröße einer Videodatei (der Weg zum Server trägt 64 MB Base64) */
export const VIDEO_MAX_BYTES = 45 * 1024 * 1024

const MIME_ENDUNG: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }

export function medienOrdner(): string {
  const d = join(app.getPath('userData'), 'lernvideo-medien')
  if (!existsSync(d)) mkdirSync(d, { recursive: true })
  return d
}

const pruefeId = (id: string): string => {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{4,64}$/.test(id)) throw new Error('Ungültige Kennung (Lernvideo).')
  return id
}

/** Pfad einer Videodatei – nur schlichte Namen im Medienordner */
export function medienPfad(fileName: string): string {
  if (typeof fileName !== 'string' || !/^[A-Za-z0-9_-]{4,64}\.(mp4|webm|mov)$/.test(fileName)) throw new Error('Ungültiger Dateiname (Lernvideo).')
  const dir = medienOrdner()
  const p = resolve(dir, fileName)
  if (!p.startsWith(dir + sep)) throw new Error('Ungültiger Dateiname (Lernvideo).')
  return p
}

/** Videodatei der Lehrkraft übernehmen (eigene Aufnahme, NotebookLM-Download) */
export function dateiSpeichern(id: string, daten: Uint8Array, mime: string): { fileName: string; bytes: number; mime: string } {
  pruefeId(id)
  const endung = MIME_ENDUNG[mime]
  if (!endung) throw new Error('Nur Videos im Format MP4, WebM oder MOV.')
  if (!(daten instanceof Uint8Array) || !daten.length) throw new Error('Die Videodatei ist leer.')
  if (daten.length > VIDEO_MAX_BYTES) throw new Error(`Das Video ist zu groß (höchstens ${Math.round(VIDEO_MAX_BYTES / 1024 / 1024)} MB). Bitte kürzer oder kleiner exportieren.`)
  // Andere Endung derselben Kennung entfernen
  for (const e of Object.values(MIME_ENDUNG)) if (e !== endung) loescheDatei(join(medienOrdner(), `${id}.${e}`))
  const fileName = `${id}.${endung}`
  writeAtomic(medienPfad(fileName), daten)
  return { fileName, bytes: daten.length, mime }
}

/** Datei als data:-URL für die Vorschau in der App (nur kleine Dateien sinnvoll) */
export function dateiLesen(fileName: string): Uint8Array | null {
  const p = medienPfad(fileName)
  if (!existsSync(p)) return null
  return new Uint8Array(readFileSync(p))
}

const payloadVon = (id: string): Lernvideo | null => {
  try {
    return LERNVIDEO_ABLAGE.get(id).payload as Lernvideo
  } catch {
    return null
  }
}

/** Alles zu einem Video endgültig entfernen: Dokument, Videodatei, Stimme */
function endgueltigEntfernen(id: string): void {
  const v = payloadVon(id)
  if (v?.datei?.fileName) {
    try {
      loescheDatei(medienPfad(v.datei.fileName))
    } catch {
      /* ungültiger Name – nichts zu löschen */
    }
  }
  if (v?.ton?.fileName) {
    try {
      loescheDatei(audioPath(v.ton.fileName))
    } catch {
      /* ebenso */
    }
  }
  LERNVIDEO_ABLAGE.delete(id)
}

/** Papierkorb leeren: alles, was länger als 30 Tage dort liegt; verwaiste Videodateien ebenso */
export function aufraeumen(jetzt = Date.now()): number {
  let n = 0
  const bekannt = new Set<string>()
  for (const m of LERNVIDEO_ABLAGE.list()) {
    bekannt.add(m.id)
    const v = payloadVon(m.id)
    if (v?.geloescht && korbAbgelaufen(v.geloescht, jetzt)) {
      endgueltigEntfernen(m.id)
      bekannt.delete(m.id)
      n++
    }
  }
  try {
    for (const f of readdirSync(medienOrdner())) {
      const id = f.replace(/\.[a-z0-9]+$/, '')
      // Verwaist und älter als ein Tag (eine gerade hochgeladene Datei gehört evtl. zu einem noch ungespeicherten Video)
      if (!bekannt.has(id) && jetzt - statSync(join(medienOrdner(), f)).mtimeMs > 86_400_000) loescheDatei(join(medienOrdner(), f))
    }
  } catch {
    /* Ordner fehlt – nichts zu tun */
  }
  return n
}

/** Liste mit den Video-Angaben (ohne Drehbuch-Sprechtexte zu kürzen – die Liste ist klein) */
export function lernvideoListe(): Lernvideo[] {
  aufraeumen()
  return LERNVIDEO_ABLAGE.list()
    .map((m) => payloadVon(m.id))
    .filter((v): v is Lernvideo => Boolean(v))
    .sort((a, b) => b.geaendert.localeCompare(a.geaendert))
}

export function lernvideoSpeichern(v: Lernvideo): Lernvideo {
  pruefeId(v.id)
  const neu: Lernvideo = { ...v, geaendert: new Date().toISOString() }
  LERNVIDEO_ABLAGE.save({ id: v.id, name: v.titel, stats: {}, payload: neu })
  return neu
}

/** In den Papierkorb (bzw. zurück) */
export function lernvideoKorb(id: string, hinein: boolean): Lernvideo {
  const v = payloadVon(pruefeId(id))
  if (!v) throw new Error('Lernvideo wurde nicht gefunden.')
  const { geloescht: _g, ...rest } = v
  return lernvideoSpeichern(hinein ? { ...rest, geloescht: new Date().toISOString() } : rest)
}

export const lernvideoHolen = (id: string): Lernvideo | null => payloadVon(pruefeId(id))
