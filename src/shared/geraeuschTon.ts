/**
 * Geräusche für Hörtexte (16.12.2026, abgestimmt; NUR wenn beim Erstellen ausdrücklich eingeschaltet).
 *
 * ElevenLabs liefert Geräusche (POST /v1/sound-generation) – im Testaufruf vom 16.12.2026 als STEREO (pcm_24000: 192 000
 * Byte für 2 s). Die Sprache kommt als MP3 44,1 kHz mono 128 kbit/s. Ein Stereo-Stück einfach anzuhängen, ist riskant
 * (Wechsel des Kanalmodus mitten in der Datei – Safari auf dem iPad). Deshalb wird das Geräusch hier ins Format der
 * Sprache gebracht: Mono mischen, auf 44,1 kHz umrechnen, kurz ein- und ausblenden, mit lamejs als MP3 kodieren.
 */
import { Mp3Encoder } from '@breezystack/lamejs'

export const GERAEUSCH_RATE = 24000

export { GERAEUSCH_NAME, istGeraeuschName, geraeuschDauer, geraeuschBeschreibung } from './geraeuschZeilen'

/** Lautstärke gegenüber der Sprache (Testaufruf: Spitze 0,95 gegen etwa 0,7 bei der Sprache) */
const PEGEL = 0.6

/** Rohton (s16le, verschränkt) → MP3 44,1 kHz mono 128 kbit/s */
export function pcmZuMp3(pcm: Uint8Array, rate = GERAEUSCH_RATE, kanaele = 2): Uint8Array {
  const n = Math.floor(pcm.length / 2 / kanaele)
  const dv = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  const mono = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = 0; k < kanaele; k++) s += dv.getInt16((i * kanaele + k) * 2, true)
    mono[i] = s / kanaele
  }
  // Auf 44,1 kHz umrechnen (linear – für Geräusche ausreichend)
  const ziel = 44100
  const m = Math.floor((n * ziel) / rate)
  const out = new Int16Array(m)
  const blende = Math.min(Math.floor(ziel * 0.015), Math.floor(m / 4))
  for (let j = 0; j < m; j++) {
    const x = (j * rate) / ziel
    const i = Math.floor(x)
    const f = x - i
    let v = (mono[i] * (1 - f) + (mono[Math.min(n - 1, i + 1)] ?? 0) * f) * PEGEL
    // 15 ms ein- und ausblenden: kein Knacken an den Nähten
    if (j < blende) v *= j / blende
    else if (j > m - blende) v *= (m - j) / blende
    out[j] = Math.max(-32768, Math.min(32767, Math.round(v)))
  }
  const enc = new Mp3Encoder(1, ziel, 128)
  const teile: Uint8Array[] = []
  for (let i = 0; i < out.length; i += 1152) {
    const b = enc.encodeBuffer(out.subarray(i, i + 1152))
    if (b.length) teile.push(new Uint8Array(b))
  }
  const rest = enc.flush()
  if (rest.length) teile.push(new Uint8Array(rest))
  const ges = new Uint8Array(teile.reduce((s, t) => s + t.length, 0))
  let o = 0
  for (const t of teile) {
    ges.set(t, o)
    o += t.length
  }
  return ges
}
