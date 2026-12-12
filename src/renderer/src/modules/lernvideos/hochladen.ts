/**
 * Videodatei hochladen (10.12.2026, Wunsch der Lehrkraft: NotebookLM-Videos sind oft größer als 45 MB):
 *  - Am Server über den eigenen Weg POST /server/lernvideo/upload – die Datei geht als Rohdaten, der Server schreibt sie
 *    beim Empfang auf die Platte (bis 500 MB), mit Fortschritt.
 *  - Am PC (Exe) über den Kanal lernvideos:datei – dort gibt es keine Grenze des Übertragungswegs.
 * Vorschau am Server: die Datei direkt vom Server abspielen (Bereichsanfragen) statt sie ganz in den Speicher zu laden.
 */
import { LERNVIDEO_MAX_BYTES } from '@shared/lernvideo'
import { aufServer } from '../../shared/plattform'

export interface Hochgeladen {
  fileName: string
  bytes: number
  mime: string
}

export const mimeVon = (f: File): string => f.type || (f.name.toLowerCase().endsWith('.webm') ? 'video/webm' : f.name.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4')

/** `teil`: Kennung eines weiteren Teils (12.12.2026); ohne = erster Teil */
export function videoHochladen(id: string, f: File, fortschritt?: (anteil: number) => void, teil?: string): Promise<Hochgeladen> {
  const mime = mimeVon(f)
  if (f.size > LERNVIDEO_MAX_BYTES)
    return Promise.reject(new Error(`Das Video ist zu groß (höchstens ${Math.round(LERNVIDEO_MAX_BYTES / 1024 / 1024)} MB). Bitte kürzer oder kleiner exportieren.`))
  if (!aufServer()) return f.arrayBuffer().then((b) => window.api.lernvideos.datei(id, new Uint8Array(b), mime, teil))
  return new Promise((ok, fehler) => {
    const x = new XMLHttpRequest()
    x.open('POST', `/server/lernvideo/upload?id=${encodeURIComponent(id)}&mime=${encodeURIComponent(mime)}${teil ? `&teil=${encodeURIComponent(teil)}` : ''}`)
    x.setRequestHeader('x-schulapps-token', 'server')
    x.setRequestHeader('content-type', 'application/octet-stream')
    x.upload.onprogress = (e) => e.lengthComputable && fortschritt?.(e.loaded / e.total)
    x.onload = () => {
      let d: { fehler?: string } & Partial<Hochgeladen> = {}
      try {
        d = JSON.parse(x.responseText || '{}')
      } catch {
        // unten
      }
      if (x.status === 200 && d.fileName) ok({ fileName: d.fileName, bytes: Number(d.bytes), mime: String(d.mime) })
      else fehler(new Error(d.fehler || `Hochladen fehlgeschlagen (${x.status}).`))
    }
    x.onerror = () => fehler(new Error('Hochladen fehlgeschlagen – bitte die Verbindung prüfen.'))
    x.onabort = () => fehler(new Error('Hochladen abgebrochen.'))
    x.send(f)
  })
}

/** Adresse einer eigenen Videodatei für die Vorschau – am Server direkt, sonst null (dann als Blob laden) */
export const medienAdresse = (fileName: string): string | null => (aufServer() ? `/server/lernvideo/medien/${encodeURIComponent(fileName)}` : null)
