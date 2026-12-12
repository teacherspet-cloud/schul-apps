/**
 * Vorschaubild eines YouTube-Videos für die Medienkachel (12.12.2026, abgestimmt): Die App (bzw. der Server) holt das
 * Bild einmal bei i.ytimg.com und legt es im Medienordner ab – der Browser der Lehrkraft baut so keine Verbindung zu
 * Google auf. In den Oberflächentests (KI-Attrappe) nie ins Netz.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { attrappeAktiv } from '../ai/attrappe'
import { medienOrdner } from '../storage/lernvideos'

export async function youtubeBild(id: string): Promise<string | null> {
  if (!/^[\w-]{11}$/.test(String(id))) return null
  const pfad = join(medienOrdner(), `yt-${id}.jpg`)
  if (existsSync(pfad)) return `data:image/jpeg;base64,${readFileSync(pfad).toString('base64')}`
  if (attrappeAktiv()) return null
  try {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, { signal: AbortSignal.timeout(10_000) })
    if (!r.ok) return null
    const daten = Buffer.from(await r.arrayBuffer())
    if (daten.length < 500 || daten.length > 200_000) return null
    writeFileSync(pfad, daten)
    return `data:image/jpeg;base64,${daten.toString('base64')}`
  } catch {
    return null
  }
}
