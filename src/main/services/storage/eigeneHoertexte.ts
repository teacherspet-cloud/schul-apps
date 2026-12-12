/**
 * Ablage der eigenen Hörtexte (Hörtext-App, 12.12.2026; shared/hoertext.ts) – gebaut wie die Lernvideos:
 * Dokumente in <userData>/hoertext-app (erzeugeAblage), Aufnahme im Ordner `hoertexte` (audio:speak bzw. eigene MP3),
 * 30 Tage Papierkorb; danach räumt `aufraeumen` Dokument und Aufnahme weg.
 */
import { loescheDatei } from './atomar'
import { erzeugeAblage } from './dokumente'
import { korbAbgelaufen, zuordnungenBereinigt } from '@shared/lernvideo'
import { HOERTEXT_ID, hoertextBereinigt, type EigenerHoertext } from '@shared/hoertext'
import { audioPath } from '../audio/elevenlabs'

export const HOERTEXT_ABLAGE = erzeugeAblage('hoertext-app', 'Hörtext')

const pruefeId = (id: string): string => {
  if (typeof id !== 'string' || !HOERTEXT_ID.test(id)) throw new Error('Ungültige Kennung (Hörtext).')
  return id
}

const payloadVon = (id: string): EigenerHoertext | null => {
  try {
    return HOERTEXT_ABLAGE.get(id).payload as EigenerHoertext
  } catch {
    return null
  }
}

function endgueltigEntfernen(id: string): void {
  const h = payloadVon(id)
  // Steht eine Kopie in einem Material, spielt sie dieselbe Aufnahme – dann bleibt sie (hoertexteAufraeumen räumt Verwaistes)
  const datei = h?.imMaterial ? undefined : h?.block.audio?.fileName
  if (datei) {
    try {
      loescheDatei(audioPath(datei))
    } catch {
      /* ungültiger Name – nichts zu löschen */
    }
  }
  HOERTEXT_ABLAGE.delete(id)
}

export function aufraeumen(jetzt = Date.now()): number {
  let n = 0
  for (const m of HOERTEXT_ABLAGE.list()) {
    const h = payloadVon(m.id)
    if (h?.geloescht && korbAbgelaufen(h.geloescht, jetzt)) {
      endgueltigEntfernen(m.id)
      n++
    }
  }
  return n
}

export function eigeneHoertexte(): EigenerHoertext[] {
  aufraeumen()
  return HOERTEXT_ABLAGE.list()
    .map((m) => payloadVon(m.id))
    .filter((h): h is EigenerHoertext => Boolean(h))
    .sort((a, b) => b.geaendert.localeCompare(a.geaendert))
}

export const eigenerHoertext = (id: string): EigenerHoertext | null => payloadVon(pruefeId(id))

export function eigenenHoertextSpeichern(h: EigenerHoertext): EigenerHoertext {
  pruefeId(h.id)
  if (!h.block || h.block.type !== 'audio') throw new Error('Der Hörtext ist unvollständig.')
  let neu = hoertextBereinigt(h)
  if (neu.zuordnungen) neu = { ...neu, zuordnungen: zuordnungenBereinigt(neu.zuordnungen) }
  neu = { ...neu, geaendert: new Date().toISOString() }
  HOERTEXT_ABLAGE.save({ id: neu.id, name: neu.titel, stats: {}, payload: neu })
  return neu
}

export function eigenenHoertextKorb(id: string, hinein: boolean): EigenerHoertext {
  const h = payloadVon(pruefeId(id))
  if (!h) throw new Error('Hörtext wurde nicht gefunden.')
  const { geloescht: _g, ...rest } = h
  return eigenenHoertextSpeichern(hinein ? { ...rest, geloescht: new Date().toISOString() } : rest)
}
