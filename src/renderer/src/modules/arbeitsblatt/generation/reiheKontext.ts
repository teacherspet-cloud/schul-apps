/**
 * Arbeitsblatt in einer Unterrichtsreihe (abgestimmt 21.12.2026, „Reihe wählbar"): Im ersten Schritt lässt sich eine
 * Reihe der Lehrkraft wählen – vorausgewählt die der gewählten Lerngruppe. Die KI bekommt dann die Lernziele der Reihe,
 * was bisher behandelt wurde und was danach kommt (nicht vorwegnehmen).
 *
 * Gespeichert wird ein Abbild als Text (`meta.reihe.kontext`), damit Erzeugen am PC, am Server und im Hintergrund
 * dasselbe sieht und ein später geänderter Plan ein fertiges Blatt nicht verschiebt. Die Stelle des Blatts in der Reihe
 * ergibt sich aus den Terminen der Stunden (Schulkalender); ohne Termine gehen alle Schritte in ihrer Reihenfolge mit.
 */
import type { Reihe, Schritt } from '@shared/reihe'
import { stundenDaten } from '../../unterrichtsreihe/stundenAnsicht'
import type { WorksheetMeta } from '../model/types'

/** Verweis auf die Reihe im Blatt */
export interface ReiheBezug {
  id: string
  titel: string
  /** Abbild für die KI (reiheKontext) */
  kontext: string
}

const ZIELE_MAX = 6
const SCHRITTE_MAX = 8

const titelVon = (s: Schritt): string => s.titel.trim()
const liste = (xs: string[], max = SCHRITTE_MAX): string =>
  (xs.length > max ? [`… (${xs.length - max} frühere)`, ...xs.slice(-max)] : xs).map((x) => `- ${x}`).join('\n')

/** „JJJJ-MM-TT" des heutigen Tages (Ortszeit) */
export const heuteIso = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Abbild der Reihe für die KI; `heute` als JJJJ-MM-TT */
export function reiheKontext(r: Reihe, heute: string): string {
  const kopf = `Reihe „${r.titel.trim()}"${r.oberthema?.trim() ? ` (Oberthema: ${r.oberthema.trim()})` : ''}`
  const ziele = r.lernziele
    .map((l) => l.text.trim())
    .filter(Boolean)
    .slice(0, ZIELE_MAX)
  const zeilen = [kopf, ziele.length ? `Lernziele der Reihe:\n${ziele.map((z) => `- ${z}`).join('\n')}` : '']
  const schritte = r.schritte.filter((s) => titelVon(s))
  const daten = stundenDaten(r)
  // Stelle des Blatts: die erste Stunde ab heute; Schritte davor gelten als behandelt
  const jetzt = daten.findIndex((d) => d !== null && d >= heute)
  const mitTerminen = daten.some(Boolean) && schritte.some((s) => s.stunde !== undefined)
  if (mitTerminen && jetzt !== 0) {
    const stelle = jetzt < 0 ? daten.length : jetzt
    const davor = schritte.filter((s) => (s.stunde ?? 0) < stelle).map(titelVon)
    const diese = schritte.filter((s) => s.stunde === stelle)
    const danach = schritte.filter((s) => (s.stunde ?? 0) > stelle).map(titelVon)
    const stundenZiel = r.verlauf?.[String(stelle)]?.ziel?.trim()
    zeilen.push(
      davor.length ? `Bisher in der Reihe behandelt (daran anknüpfen, als bekannt voraussetzen):\n${liste(davor)}` : '',
      stelle < daten.length
        ? `Diese Stunde (${stelle + 1}. von ${daten.length}${daten[stelle] ? `, ${daten[stelle]}` : ''}):${
            stundenZiel ? ` Stundenziel „${stundenZiel}".` : ''
          }${diese.length ? ` Geplant: ${diese.map(titelVon).join('; ')}` : ''}`
        : 'Die geplanten Stunden der Reihe sind vorbei – das Blatt sichert oder vertieft.',
      danach.length ? `Danach geplant (NICHT vorwegnehmen):\n${liste(danach.slice(0, SCHRITTE_MAX), SCHRITTE_MAX)}` : ''
    )
  } else if (schritte.length) {
    zeilen.push(
      `${
        mitTerminen ? 'Die Reihe beginnt erst – ' : ''
      }Schritte der Reihe in ihrer Reihenfolge (die Stelle dieses Blatts ergibt sich aus seinem Thema; was davor steht, ist bekannt, was danach kommt, nicht vorwegnehmen):\n${schritte
        .slice(0, 14)
        .map((s, i) => `${i + 1}. ${titelVon(s)}`)
        .join('\n')}`
    )
  }
  return zeilen.filter(Boolean).join('\n')
}

/** Angabe für die Anfragen der Blatt-Erzeugung (leer ohne Reihe) */
export function reiheZeile(meta: Pick<WorksheetMeta, 'reihe'>): string {
  const k = meta.reihe?.kontext?.trim()
  return k
    ? `UNTERRICHTSREIHE – das Blatt gehört in diese Reihe: an das Behandelte anknüpfen, zu den Lernzielen der Reihe beitragen, Späteres nicht vorwegnehmen.\n${k}`
    : ''
}
