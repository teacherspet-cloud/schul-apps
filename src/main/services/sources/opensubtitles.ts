/**
 * Untertitel über OpenSubtitles (24.12.2026, Entscheidung der Lehrkraft: eigenes kostenloses Konto, Schlüssel in den
 * Einstellungen; Gedächtnis „Filminhalt absichern 24.12.2026"). Quelle U der Szenenliste (arbeitsblatt/generation/filmSzenen.ts).
 *
 * REST-API api.opensubtitles.com/api/v1: Jede Anfrage trägt den Kopf „Api-Key" und einen eigenen User-Agent; Downloads
 * zählen gegen das Tageskontingent des Kontos (kostenlos 20 am Tag) – deshalb mit Anmeldung (Benutzer/Passwort, optional),
 * ohne Anmeldung gilt das kleinere Kontingent des Schlüssels. Gesendet wird nur der Filmtitel (keine Daten von Lernenden).
 */
import type { UntertitelTreffer } from '@shared/types'
import { getSecret } from '../storage/settings'
import { attrappeAktiv } from '../ai/attrappe'

const BASIS = 'https://api.opensubtitles.com/api/v1'
// Allgemeiner App-Name, keine persönlichen Angaben
const AGENT = 'SchulApps v0.4'

const kopf = (token?: string): Record<string, string> => {
  const schluessel = getSecret('opensubtitles')
  if (!schluessel) throw new Error('Kein OpenSubtitles-Schlüssel hinterlegt (Einstellungen → Quellen → OpenSubtitles).')
  return {
    'Api-Key': schluessel,
    'User-Agent': AGENT,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }
}

let anmeldung: { token: string; bis: number } | null = null

/** Mit Benutzer/Passwort anmelden (optional, Geheimnis „opensubtitles_konto" als „benutzer|passwort"); Token gilt 24 h */
async function token(): Promise<string | undefined> {
  if (anmeldung && anmeldung.bis > Date.now()) return anmeldung.token
  const konto = getSecret('opensubtitles_konto')
  if (!konto?.includes('|')) return undefined
  const [username, ...rest] = konto.split('|')
  const r = await fetch(`${BASIS}/login`, {
    method: 'POST',
    headers: kopf(),
    body: JSON.stringify({ username: username.trim(), password: rest.join('|') }),
    signal: AbortSignal.timeout(20_000)
  })
  if (!r.ok) throw new Error(`OpenSubtitles-Anmeldung fehlgeschlagen (${r.status}) – Benutzername und Passwort in den Einstellungen prüfen.`)
  const d = (await r.json()) as { token?: string }
  if (!d.token) return undefined
  anmeldung = { token: d.token, bis: Date.now() + 23 * 3600_000 }
  return d.token
}

interface SuchAntwort {
  data?: {
    attributes?: {
      language?: string
      release?: string
      download_count?: number
      hearing_impaired?: boolean
      machine_translated?: boolean
      ai_translated?: boolean
      feature_details?: { title?: string; movie_name?: string; year?: number }
      files?: { file_id?: number; file_name?: string }[]
    }
  }[]
}

/** Antwort der Suche → Treffer (je Untertitel die erste Datei), verlässliche zuerst */
export function trefferAus(d: SuchAntwort): UntertitelTreffer[] {
  const aus: UntertitelTreffer[] = []
  for (const x of d.data ?? []) {
    const a = x.attributes
    const f = a?.files?.[0]
    if (!a || !f?.file_id) continue
    aus.push({
      fileId: f.file_id,
      titel: a.feature_details?.movie_name || a.feature_details?.title || f.file_name || '',
      ...(a.feature_details?.year ? { jahr: a.feature_details.year } : {}),
      sprache: a.language ?? '',
      release: a.release || f.file_name || '',
      downloads: a.download_count ?? 0,
      hoergeschaedigt: Boolean(a.hearing_impaired),
      maschinell: Boolean(a.machine_translated || a.ai_translated)
    })
  }
  return aus.sort((a, b) => Number(a.maschinell) - Number(b.maschinell) || b.downloads - a.downloads)
}

/**
 * Sprachen in der gewünschten Rangfolge (25.12.2026: „de,en" in Geschichte → deutsche Treffer zuerst, auch wenn englische
 * öfter heruntergeladen wurden); innerhalb einer Sprache bleibt die Ordnung (verlässliche, dann Downloads).
 */
export function nachSprache(t: UntertitelTreffer[], sprachen: string): UntertitelTreffer[] {
  const reihe = sprachen.split(',').map((x) => x.trim().toLowerCase())
  const rang = (x: UntertitelTreffer): number => {
    const i = reihe.indexOf(x.sprache.toLowerCase().split('-')[0])
    return i < 0 ? reihe.length : i
  }
  return [...t].sort((a, b) => rang(a) - rang(b))
}

/** Nach Untertiteln zu einem Filmtitel suchen (Sprachen z. B. „de,en") */
export async function untertitelSuchen(titel: string, sprachen = 'de,en'): Promise<UntertitelTreffer[]> {
  if (attrappeAktiv()) return []
  const q = titel.trim()
  if (!q) return []
  // Jahreszahl in Klammern als eigener Filter („Die Welle (2008)")
  const jahr = /\((\d{4})\b/.exec(q)?.[1]
  const name = q.replace(/\([^)]*\)/g, '').trim()
  const p = new URLSearchParams({ query: name, languages: sprachen, type: 'movie', order_by: 'download_count' })
  if (jahr) p.set('year', jahr)
  const r = await fetch(`${BASIS}/subtitles?${p}`, { headers: kopf(await token().catch(() => undefined)), signal: AbortSignal.timeout(20_000) })
  if (!r.ok) throw new Error(`OpenSubtitles-Suche fehlgeschlagen (${r.status}).`)
  return nachSprache(trefferAus((await r.json()) as SuchAntwort), sprachen).slice(0, 20)
}

/** Untertiteldatei laden (verbraucht einen Download des Tageskontingents) – liefert den Text der SRT-Datei */
export async function untertitelLaden(fileId: number): Promise<{ name: string; text: string; rest?: number }> {
  if (attrappeAktiv()) throw new Error('In der Testumgebung abgeschaltet.')
  const t = await token()
  const r = await fetch(`${BASIS}/download`, {
    method: 'POST',
    headers: kopf(t),
    body: JSON.stringify({ file_id: Number(fileId), sub_format: 'srt' }),
    signal: AbortSignal.timeout(20_000)
  })
  const d = (await r.json().catch(() => ({}))) as { link?: string; file_name?: string; remaining?: number; message?: string }
  if (!r.ok || !d.link)
    throw new Error(
      r.status === 406 || /quota|limit/i.test(d.message ?? '')
        ? 'Das Tageskontingent von OpenSubtitles ist aufgebraucht – morgen wieder oder die Datei selbst hochladen.'
        : `OpenSubtitles: ${d.message || `Download fehlgeschlagen (${r.status})`}`
    )
  const datei = await fetch(d.link, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(30_000) })
  if (!datei.ok) throw new Error(`Untertiteldatei nicht geladen (${datei.status}).`)
  return { name: d.file_name || `untertitel-${fileId}.srt`, text: await datei.text(), ...(typeof d.remaining === 'number' ? { rest: d.remaining } : {}) }
}
