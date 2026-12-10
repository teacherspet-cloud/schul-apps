/**
 * Video-KI für die Lernvideo-App (Etappe 3, 10.12.2026; abgestimmt mit der Lehrkraft, shared/lernvideo.ts).
 *
 * Nur, was für Erklärvideos in der Schule sinnvoll ist:
 *  - HeyGen (Sprecher-Avatar): Ein Avatar spricht LIPPENSYNCHRON die vorhandene, von der Lehrkraft geprüfte Vertonung
 *    (ElevenLabs) – kein neuer Text, keine zweite Stimme, dieselben Zeitmarken. Die Abspielseite legt den Avatar vor die
 *    Folien (Ecke); Kontrollfragen und Kapitel bleiben. Schnittstelle v3 (v1/v2 seit 31.10.2026 abgeschaltet):
 *    POST /v3/assets (Ton hochladen), POST /v3/videos {type: "avatar", audio_asset_id}, GET /v3/videos/<id>.
 *  - Gemini Omni 1.2 Flash (Anschauungsclips): wenige Sekunden stummes Anschauungsmaterial zu einer Folie, über den
 *    Google-Schlüssel (POST /v1beta/interactions). Veo 3.1 ist seit 22.10.2026 abgeschaltet.
 * Nicht eingebaut (Entscheidung 10.12.2026): Synthesia (Schnittstelle nur mit Abo, Avatar-/Stimmkennungen nur von Hand)
 * und ElevenLabs-Avatare (keine Schnittstelle) – fertige Videos von dort gehen weiter über „Eigene Datei".
 *
 * Kosten: Die Oberfläche zeigt vor jedem Auftrag die Schätzung (VIDEO_EURO_JE_SEKUNDE); über Schlüssel der Schule bucht
 * der Server sie aufs Monatsbudget der Lehrkraft und lehnt ab, wenn es nicht mehr reicht (server/kiNutzung.ts).
 */
import { existsSync, readFileSync } from 'fs'
import { getSecret } from '../storage/settings'
import { anbieterDateiSpeichern, lernvideoHolen, lernvideoSpeichern, medienEntfernen } from '../storage/lernvideos'
import { audioPath } from '../audio/elevenlabs'
import { attrappeVideo } from '../ai/attrappe'
import { clipDateiName, clipSekunden, videoKosten, type Lernvideo, type SprecherAuftrag } from '@shared/lernvideo'

const HEYGEN = 'https://api.heygen.com'
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta'
export const OMNI_MODELL = 'gemini-omni-1.2-flash'

export interface AvatarEintrag {
  id: string
  name: string
  geschlecht?: string
  vorschauBild?: string
}

/** Fehlermeldung eines Anbieters lesbar machen (ohne Schlüssel) */
async function anbieterFehler(anbieter: string, r: Response): Promise<Error> {
  let text = ''
  try {
    text = (await r.text()).slice(0, 400)
  } catch {
    // ohne Text
  }
  let meldung = text
  try {
    const j = JSON.parse(text) as { error?: { message?: string } | string; message?: string }
    meldung = (typeof j.error === 'string' ? j.error : j.error?.message) || j.message || text
  } catch {
    // Klartext
  }
  if (r.status === 401 || r.status === 403) return new Error(`${anbieter}: Der Schlüssel wurde abgelehnt (${r.status}). Bitte in den Einstellungen prüfen.`)
  if (r.status === 402) return new Error(`${anbieter}: Das Guthaben reicht nicht (${meldung || 402}).`)
  if (r.status === 429) return new Error(`${anbieter}: Zu viele Aufträge – bitte später noch einmal (${meldung || 429}).`)
  return new Error(`${anbieter}: ${meldung || 'Fehler'} (${r.status})`)
}

function schluessel(name: 'heygen' | 'google', anbieter: string): string {
  const k = getSecret(name)
  if (!k) throw new Error(`${anbieter}: Kein Schlüssel hinterlegt (Einstellungen › Lernvideos).`)
  return k
}

const mitId = (id: string): Lernvideo => {
  const v = lernvideoHolen(id)
  if (!v) throw new Error('Lernvideo wurde nicht gefunden.')
  return v
}

// ---------------------------------------------------------------- HeyGen: Avatare

let avatarSpeicher: { zeit: number; liste: AvatarEintrag[] } | null = null

/** Fertige Avatare von HeyGen (öffentlich, „studio_avatar") – eine Stunde gemerkt */
export async function heygenAvatare(): Promise<AvatarEintrag[]> {
  if (attrappeVideo('liste', 'avatare'))
    return [
      { id: 'probe-avatar-1', name: 'Probe-Avatar Anna', geschlecht: 'female' },
      { id: 'probe-avatar-2', name: 'Probe-Avatar Ben', geschlecht: 'male' }
    ]
  if (avatarSpeicher && Date.now() - avatarSpeicher.zeit < 3_600_000) return avatarSpeicher.liste
  const k = schluessel('heygen', 'HeyGen')
  const liste: AvatarEintrag[] = []
  let token = ''
  for (let seite = 0; seite < 4; seite++) {
    const q = new URLSearchParams({ ownership: 'public', avatar_type: 'studio_avatar', limit: '50', ...(token ? { token } : {}) })
    const r = await fetch(`${HEYGEN}/v3/avatars/looks?${q}`, { headers: { 'x-api-key': k, accept: 'application/json' }, signal: AbortSignal.timeout(30_000) })
    if (!r.ok) throw await anbieterFehler('HeyGen', r)
    const j = (await r.json()) as {
      data?: { id?: string; name?: string; gender?: string; preview_image_url?: string; status?: string }[]
      has_more?: boolean
      next_token?: string | null
    }
    for (const a of j.data ?? [])
      if (a.id)
        liste.push({
          id: a.id,
          name: a.name || a.id,
          ...(a.gender ? { geschlecht: a.gender } : {}),
          ...(a.preview_image_url ? { vorschauBild: a.preview_image_url } : {})
        })
    if (!j.has_more || !j.next_token) break
    token = j.next_token
  }
  avatarSpeicher = { zeit: Date.now(), liste }
  return liste
}

// ---------------------------------------------------------------- HeyGen: Sprecher-Avatar

/** Läufe der Attrappe je Auftrag (Statusabfragen bis „fertig") */
const attrappenLaeufe = new Map<string, number>()

/** Geschätzte Kosten eines Sprecher-Avatars für dieses Video (Euro) und die zugrunde liegenden Sekunden */
export function sprecherSchaetzung(v: Pick<Lernvideo, 'ton'>): { sekunden: number; euro: number } {
  const sekunden = Math.ceil(v.ton?.sekunden ?? 0)
  return { sekunden, euro: videoKosten('heygen', sekunden) }
}

/**
 * Auftrag starten: die Vertonung hochladen, den Avatar dazu sprechen lassen. Liefert das gespeicherte Video und die
 * Sekunden (für die Buchung am Server).
 */
export async function sprecherStarten(id: string, avatar: AvatarEintrag): Promise<{ video: Lernvideo; sekunden: number }> {
  const v = mitId(id)
  if (v.art !== 'erklaerfilm' || !v.ton) throw new Error('Zuerst das Drehbuch freigeben und vertonen – der Avatar spricht genau diese Aufnahme.')
  if (v.sprecher?.status === 'laeuft') throw new Error('Für dieses Video läuft schon ein Avatar-Auftrag.')
  if (!avatar?.id || typeof avatar.id !== 'string' || avatar.id.length > 120) throw new Error('Bitte einen Avatar wählen.')
  const { sekunden, euro } = sprecherSchaetzung(v)
  const basis: SprecherAuftrag = {
    anbieter: 'heygen',
    avatarId: avatar.id,
    avatarName: String(avatar.name || avatar.id).slice(0, 120),
    ...(avatar.vorschauBild && /^https:\/\//.test(avatar.vorschauBild) ? { vorschauBild: avatar.vorschauBild.slice(0, 600) } : {}),
    status: 'laeuft',
    gestartet: new Date().toISOString(),
    tonSekunden: v.ton.sekunden,
    euro
  }
  const attrappe = attrappeVideo('heygen', `${avatar.id} ${v.ton.fileName}`)
  let auftragId: string
  if (attrappe) {
    auftragId = `attrappe-${Date.now()}`
    attrappenLaeufe.set(auftragId, 0)
  } else {
    const k = schluessel('heygen', 'HeyGen')
    const pfad = audioPath(v.ton.fileName)
    if (!existsSync(pfad)) throw new Error('Die Vertonung wurde nicht gefunden – bitte neu vertonen.')
    // 1) Ton hochladen (multipart, Feld „file")
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(readFileSync(pfad))], { type: 'audio/mpeg' }), v.ton.fileName)
    const up = await fetch(`${HEYGEN}/v3/assets`, { method: 'POST', headers: { 'x-api-key': k }, body: form, signal: AbortSignal.timeout(120_000) })
    if (!up.ok) throw await anbieterFehler('HeyGen', up)
    const asset = ((await up.json()) as { data?: { asset_id?: string } }).data?.asset_id
    if (!asset) throw new Error('HeyGen: Der Ton wurde nicht angenommen.')
    // 2) Avatar-Video zum Ton: quadratisch (die Abspielseite zeigt es in der Ecke), helle Fläche wie die Folien
    const r = await fetch(`${HEYGEN}/v3/videos`, {
      method: 'POST',
      headers: { 'x-api-key': k, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        type: 'avatar',
        title: `Lernvideo: ${v.titel}`.slice(0, 200),
        avatar_id: avatar.id,
        audio_asset_id: asset,
        aspect_ratio: '1:1',
        resolution: '720p',
        background: { type: 'color', color: '#fdfcf7' }
      }),
      signal: AbortSignal.timeout(60_000)
    })
    if (!r.ok) throw await anbieterFehler('HeyGen', r)
    const j = (await r.json()) as { data?: { video_id?: string; id?: string } }
    auftragId = j.data?.video_id || j.data?.id || ''
    if (!auftragId) throw new Error('HeyGen: Der Auftrag wurde nicht angenommen.')
  }
  // Alte Avatar-Datei erst ersetzen, wenn die neue da ist (sprecherStand)
  const alt = v.sprecher?.fileName
  const video = lernvideoSpeichern({ ...v, sprecher: { ...basis, auftragId, ...(alt ? { fileName: alt } : {}) } }, true)
  return { video, sekunden }
}

/** Stand eines laufenden Avatar-Auftrags abfragen; ist er fertig, das Video laden und ablegen */
export async function sprecherStand(id: string): Promise<Lernvideo> {
  const v = mitId(id)
  const s = v.sprecher
  if (!s || s.status !== 'laeuft' || !s.auftragId) return v
  const fertig = async (daten: Uint8Array): Promise<Lernvideo> => {
    const fileName = `${v.id}-s.mp4`
    const bytes = anbieterDateiSpeichern(fileName, daten)
    const { fehler: _f, ...rest } = s
    return lernvideoSpeichern({ ...mitId(id), sprecher: { ...rest, status: 'fertig', fileName, bytes } }, true)
  }
  const gescheitert = (fehler: string): Lernvideo =>
    lernvideoSpeichern({ ...mitId(id), sprecher: { ...s, status: 'fehler', fehler: fehler.slice(0, 300) } }, true)
  if (s.auftragId.startsWith('attrappe-')) {
    const a = attrappeVideo('heygen-stand', s.auftragId)
    const n = (attrappenLaeufe.get(s.auftragId) ?? 0) + 1
    attrappenLaeufe.set(s.auftragId, n)
    if (!a) return gescheitert('Attrappe nicht mehr aktiv.')
    return n >= a.laeufe ? fertig(a.daten) : v
  }
  const k = schluessel('heygen', 'HeyGen')
  const r = await fetch(`${HEYGEN}/v3/videos/${encodeURIComponent(s.auftragId)}`, {
    headers: { 'x-api-key': k, accept: 'application/json' },
    signal: AbortSignal.timeout(30_000)
  })
  if (r.status === 404) return gescheitert('HeyGen kennt den Auftrag nicht mehr.')
  if (!r.ok) throw await anbieterFehler('HeyGen', r)
  const d = ((await r.json()) as { data?: { status?: string; video_url?: string | null; failure_message?: string; failure_code?: string } }).data ?? {}
  if (d.status === 'failed') return gescheitert(d.failure_message || d.failure_code || 'HeyGen konnte das Video nicht erzeugen.')
  if (d.status !== 'completed' || !d.video_url) {
    // Nach 2 Stunden aufgeben
    if (Date.now() - new Date(s.gestartet).getTime() > 2 * 3_600_000) return gescheitert('HeyGen hat nach zwei Stunden nicht geliefert.')
    return v
  }
  const dl = await fetch(d.video_url, { signal: AbortSignal.timeout(300_000) })
  if (!dl.ok) throw new Error(`HeyGen: Das fertige Video ließ sich nicht laden (${dl.status}).`)
  return fertig(new Uint8Array(await dl.arrayBuffer()))
}

/** Sprecher-Avatar entfernen (die Folien laufen dann wieder nur mit Stimme) */
export function sprecherEntfernen(id: string): Lernvideo {
  const v = mitId(id)
  medienEntfernen(v.sprecher?.fileName)
  const { sprecher: _s, ...rest } = v
  return lernvideoSpeichern(rest, true)
}

// ---------------------------------------------------------------- Gemini Omni: Anschauungsclip

/** Erstes Video in der Antwort suchen (Inline-Base64 oder Datei-Adresse) – tolerant gegen Formänderungen */
export function videoAusAntwort(j: unknown): { daten?: string; uri?: string } | null {
  const offen: unknown[] = [j]
  let tiefe = 0
  while (offen.length && tiefe++ < 5000) {
    const x = offen.shift()
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const mime = String(o.mime_type ?? o.mimeType ?? '')
    const istVideo = o.type === 'video' || mime.startsWith('video/')
    if (istVideo && typeof o.data === 'string' && o.data.length > 100) return { daten: o.data }
    if (istVideo && typeof o.uri === 'string') return { uri: o.uri }
    for (const w of Object.values(o)) if (w && typeof w === 'object') offen.push(w)
  }
  return null
}

/** Clip zu einer Folie erzeugen (ersetzt einen vorhandenen). Liefert das Video und die Sekunden (Buchung). */
export async function clipErzeugen(id: string, szeneId: string, prompt: string, sekundenWunsch: number): Promise<{ video: Lernvideo; sekunden: number }> {
  const v = mitId(id)
  const szene = v.drehbuch?.find((s) => s.id === szeneId)
  if (!szene) throw new Error('Die Folie wurde nicht gefunden.')
  const text = String(prompt ?? '')
    .trim()
    .slice(0, 2000)
  if (text.length < 10) throw new Error('Bitte beschreiben, was der Clip zeigen soll.')
  const sekunden = clipSekunden(sekundenWunsch)
  let daten: Uint8Array
  const attrappe = attrappeVideo('gemini', text)
  if (attrappe) daten = attrappe.daten
  else {
    const k = schluessel('google', 'Gemini Omni')
    const r = await fetch(`${GOOGLE}/interactions`, {
      method: 'POST',
      headers: { 'x-goog-api-key': k, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: OMNI_MODELL,
        input: text,
        response_format: { type: 'video', aspect_ratio: '16:9', resolution: '720p', duration: `${sekunden}s` }
      }),
      signal: AbortSignal.timeout(600_000)
    })
    if (!r.ok) throw await anbieterFehler('Gemini Omni', r)
    const fund = videoAusAntwort(await r.json())
    if (!fund) throw new Error('Gemini Omni hat kein Video geliefert (evtl. vom Inhaltsfilter abgelehnt) – bitte die Beschreibung ändern.')
    if (fund.daten) daten = new Uint8Array(Buffer.from(fund.daten, 'base64'))
    else {
      const uri = fund.uri!
      if (!/^https:\/\/generativelanguage\.googleapis\.com\//.test(uri)) throw new Error('Gemini Omni: unerwartete Adresse des Videos.')
      const dl = await fetch(uri.includes(':download') || uri.includes('alt=media') ? uri : `${uri}:download?alt=media`, {
        headers: { 'x-goog-api-key': k },
        signal: AbortSignal.timeout(300_000)
      })
      if (!dl.ok) throw await anbieterFehler('Gemini Omni', dl)
      daten = new Uint8Array(await dl.arrayBuffer())
    }
  }
  const fileName = clipDateiName(v.id, szene.id)
  anbieterDateiSpeichern(fileName, daten)
  const frisch = mitId(id)
  const video = lernvideoSpeichern(
    {
      ...frisch,
      drehbuch: (frisch.drehbuch ?? []).map((s) =>
        s.id === szeneId ? { ...s, clip: { fileName, sekunden, prompt: text, erstellt: new Date().toISOString() } } : s
      )
    },
    true
  )
  return { video, sekunden }
}

export function clipEntfernen(id: string, szeneId: string): Lernvideo {
  const v = mitId(id)
  const s = v.drehbuch?.find((x) => x.id === szeneId)
  medienEntfernen(s?.clip?.fileName)
  return lernvideoSpeichern({ ...v, drehbuch: (v.drehbuch ?? []).map(({ clip, ...x }) => (x.id === szeneId ? x : clip ? { ...x, clip } : x)) }, true)
}
