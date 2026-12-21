/**
 * Kopie eines eigenen Hörtexts in ein Material (12.12.2026 „In Arbeitsblatt verwenden“, 21.12.2026 auch als Baustein im
 * Arbeitsblatt-Editor): Skript, Stimmen, Aufnahme (ohne Tondaten, die Datei bleibt in der Ablage der Hörtext-App) und
 * QR-Adresse. Die Kennung des Bausteins bleibt, damit Aufgaben, die auf ihn verweisen, gültig bleiben.
 */
import type { AudioBlock, HoertextVorlage } from '../arbeitsblatt/model/types'

/** Was übernommen wird (Kopie, ohne Tondaten) */
export function vorlageVon(b: AudioBlock): HoertextVorlage {
  const audio = b.audio ? (({ dataUrl: _d, ...rest }) => rest)(b.audio) : undefined
  return JSON.parse(
    JSON.stringify({
      title: b.title,
      textType: b.textType,
      transcript: b.transcript,
      speakers: b.speakers,
      plays: b.plays,
      beforeListening: b.beforeListening,
      seconds: b.seconds,
      audio,
      url: b.url,
      voiceSettings: b.voiceSettings,
      origin: b.origin,
      geraeusche: b.geraeusche
    })
  ) as HoertextVorlage
}

/** Vorlage in einen vorhandenen Hörtext-Baustein übernehmen (Sprecher-Kennungen je Baustein neu, Vorentlastung bleibt, wenn die Vorlage keine hat) */
export function aufBaustein(b: AudioBlock, v: HoertextVorlage): AudioBlock {
  const kopie = JSON.parse(JSON.stringify(v)) as HoertextVorlage
  return {
    ...b,
    ...kopie,
    speakers: kopie.speakers.map((sp, k) => ({ ...sp, id: `${b.id}-${k}` })),
    ...(kopie.beforeListening.trim() ? {} : { beforeListening: b.beforeListening })
  }
}
