/** Geräusch-Zeilen im Skript (16.12.2026) – ohne Encoder, damit die Oberfläche sie nutzen kann (shared/geraeuschTon.ts). */

/** Zeilen „Geräusch: …“ im Skript (Name vor dem Doppelpunkt) */
export const GERAEUSCH_NAME = 'Geräusch'
export const istGeraeuschName = (name: string | undefined): boolean => /^(geräusch|geraeusch|sound|sfx)$/i.test((name ?? '').trim())

/** Dauer aus „(3 s)“ am Ende der Beschreibung, sonst 3 s; 1–6 s */
export function geraeuschDauer(text: string): number {
  const m = /\((\d+(?:[.,]\d+)?)\s*(?:s|sek|sec|seconds?)\)\s*$/i.exec(text)
  const s = m ? Number(m[1].replace(',', '.')) : 3
  return Math.max(1, Math.min(6, Number.isFinite(s) ? s : 3))
}

/** Beschreibung ohne Dauerangabe – geht an ElevenLabs */
export const geraeuschBeschreibung = (text: string): string =>
  text
    .replace(/\(\s*\d+(?:[.,]\d+)?\s*(?:s|sek|sec|seconds?)\s*\)\s*$/i, '')
    .trim()
    .slice(0, 200)
