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
import { gueltigeTeilKennung, korbAbgelaufen, LERNVIDEO_MAX_BYTES, LERNVIDEO_MIME_ENDUNG, teileVon, videoIdVonDatei, zuordnungenBereinigt, type Lernvideo } from '@shared/lernvideo'
import { audioPath } from '../audio/elevenlabs'

export const LERNVIDEO_ABLAGE = erzeugeAblage('lernvideos', 'Lernvideo')

/** Höchstgröße einer Videodatei (am Server lädt die Oberfläche über den eigenen Weg hoch, server/lernvideos.ts) */
export const VIDEO_MAX_BYTES = LERNVIDEO_MAX_BYTES

const MIME_ENDUNG = LERNVIDEO_MIME_ENDUNG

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
export function dateiSpeichern(id: string, daten: Uint8Array, mime: string, teil?: string): { fileName: string; bytes: number; mime: string } {
  pruefeId(id)
  // Weitere Teile (12.12.2026): <id>-t<teil>.<endung>; ohne Teil der erste wie bisher
  if (teil !== undefined && teil !== null && teil !== '' && !gueltigeTeilKennung(teil)) throw new Error('Ungültiger Teil (Lernvideo).')
  const basis = teil ? `${id}-t${teil}` : id
  const endung = MIME_ENDUNG[mime]
  if (!endung) throw new Error('Nur Videos im Format MP4, WebM oder MOV.')
  if (!(daten instanceof Uint8Array) || !daten.length) throw new Error('Die Videodatei ist leer.')
  if (daten.length > VIDEO_MAX_BYTES) throw new Error(`Das Video ist zu groß (höchstens ${Math.round(VIDEO_MAX_BYTES / 1024 / 1024)} MB). Bitte kürzer oder kleiner exportieren.`)
  // Andere Endung derselben Kennung entfernen
  for (const e of Object.values(MIME_ENDUNG)) if (e !== endung) loescheDatei(join(medienOrdner(), `${basis}.${e}`))
  const fileName = `${basis}.${endung}`
  writeAtomic(medienPfad(fileName), daten)
  return { fileName, bytes: daten.length, mime }
}

/** Höchstgröße einer vom Anbieter geladenen Datei (Sprecher-Avatar, Clip) */
export const ANBIETER_MAX_BYTES = 400 * 1024 * 1024

/** Vom Anbieter erzeugtes Video ablegen (Sprecher „<id>-s.mp4", Clip „<id>-c-<szene>.mp4") */
export function anbieterDateiSpeichern(fileName: string, daten: Uint8Array): number {
  if (!(daten instanceof Uint8Array) || !daten.length) throw new Error('Der Anbieter hat ein leeres Video geliefert.')
  if (daten.length > ANBIETER_MAX_BYTES) throw new Error('Das gelieferte Video ist zu groß.')
  writeAtomic(medienPfad(fileName), daten)
  return daten.length
}

export function medienEntfernen(fileName: string | undefined): void {
  if (!fileName) return
  try {
    loescheDatei(medienPfad(fileName))
  } catch {
    /* ungültiger Name – nichts zu löschen */
  }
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
  medienEntfernen(v?.datei?.fileName)
  for (const t of v ? teileVon(v) : []) medienEntfernen(t.fileName)
  medienEntfernen(v?.sprecher?.fileName)
  for (const s of v?.drehbuch ?? []) medienEntfernen(s.clip?.fileName)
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
      if (bekannt.has(videoIdVonDatei(f))) continue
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

/**
 * Speichern. Sprecher-Avatar und Anschauungsclips gehören dem Dienst (services/video/videoKi.ts): Was der Editor
 * schickt, übernimmt sie aus der Ablage (sonst überschriebe ein verspätetes Speichern einen gerade fertigen Avatar).
 * Clips von Folien, die es nicht mehr gibt, werden gelöscht. `vomDienst` speichert unverändert.
 */
export function lernvideoSpeichern(v: Lernvideo, vomDienst = false): Lernvideo {
  pruefeId(v.id)
  if (!vomDienst) {
    const alt = payloadVon(v.id)
    const clips = new Map((alt?.drehbuch ?? []).filter((s) => s.clip).map((s) => [s.id, s.clip!]))
    const { sprecher: _s, transkriptAuto: _t, ...rest } = v
    v = {
      ...rest,
      ...(alt?.sprecher ? { sprecher: alt.sprecher } : {}),
      // Transkript von selbst (12.12.2026): gehört dem Dienst (video/transkript.ts)
      // – eine neue Kopie behält ein fertiges, damit es nicht noch einmal Kontingent kostet
      ...(alt?.transkriptAuto ? { transkriptAuto: alt.transkriptAuto } : !alt && v.transkriptAuto?.status === 'fertig' ? { transkriptAuto: v.transkriptAuto } : {}),
      ...(v.drehbuch
        ? {
            drehbuch: v.drehbuch.map(({ clip: _c, ...sz }) => {
              const c = clips.get(sz.id)
              return c ? { ...sz, clip: c } : sz
            })
          }
        : {})
    }
    const bleibt = new Set((v.drehbuch ?? []).map((s) => s.id))
    for (const [id, c] of clips) if (!bleibt.has(id)) medienEntfernen(c.fileName)
    // Entfernte Videoteile (12.12.2026): ihre Dateien gleich mit
    if (alt) {
      const jetzt = new Set(teileVon(v).map((t) => t.fileName))
      for (const t of teileVon(alt)) if (!jetzt.has(t.fileName)) medienEntfernen(t.fileName)
    }
  }
  // Standbild nur als kleines Bild (12.12.2026)
  if (v.vorschauBild && (!/^data:image\/(webp|jpeg|png);base64,/.test(v.vorschauBild) || v.vorschauBild.length > 120_000)) v = { ...v, vorschauBild: undefined }
  // Zuordnungen bereinigt (12.12.2026): nur gültige Einträge, ohne Dopplungen
  if (v.zuordnungen) v = { ...v, zuordnungen: zuordnungenBereinigt(v.zuordnungen) }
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
