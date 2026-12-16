/**
 * Hörtexte vertonen über ElevenLabs.
 *
 * Die vorhandenen KI-Zugänge (Codex, Claude Code, Antigravity) schreiben nur Text;
 * gesprochene Sprache liefert keiner von ihnen. Deshalb erzeugt die App die Audiodateien
 * über die Text-to-Speech-Schnittstelle von ElevenLabs:
 * POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id} mit dem Kopf „xi-api-key“.
 * Standardmodell ist eleven_multilingual_v2, das Englisch, Französisch, Spanisch und
 * Italienisch in Schulqualität spricht.
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync } from 'fs'
import { writeAtomic } from '../storage/atomar'
import { merkeLimit, merkeVerbrauch } from '../ai/verbrauch'
import { join, resolve, sep } from 'path'
import type { BibliotheksStimme, TtsRequest, TtsResult, TtsSettings, TtsVoice } from '@shared/types'
import { clampTtsSettings, dialogBloecke, ohneTags, textStuecke } from '@shared/voiceSettings'
import { getSecret } from '../storage/settings'
import { abrufe } from '../images/politeFetch'
import { istOpenAiStimme, OPENAI_TTS_MODEL, openAiStimmen, sprichOpenAi, sprichOpenAiTeile } from './openaiTts'
import { vertoneHoertext, zeitenAusAusrichtung, zeitenAusDialog, type Synthese, type SyntheseTeil, type Vorlage } from '@shared/vertonung'
import { geraeuschBeschreibung, geraeuschDauer, pcmZuMp3 } from '@shared/geraeuschTon'
import { attrappeStimmen, attrappeSynthese } from '../ai/attrappe'
import { ausspracheRegeln, fingerabdruck, mitPausenMarken, plsLexikon, sprechText, type AusspracheRegel } from '@shared/sprechtext'

// Basis ohne Fassungsnummer: Die Stimmenliste braucht v2 (nur dort gibt es `sharing`),
// alles andere v1. Jeder Pfad nennt seine Fassung deshalb selbst.
const API = 'https://api.elevenlabs.io'
export const TTS_MODEL = 'eleven_multilingual_v2'
/**
 * Modell für Gespräche mit mehreren Sprechern.
 *
 * eleven_v3 ist laut ElevenLabs im „research preview". Für Hörtexte der Schule ist das
 * vertretbar – sie werden vorab erzeugt, angehört und notfalls neu erzeugt, nicht live
 * ausgespielt. Wichtig ist dafür die Stabilität: Bei sehr niedrigen Werten neigt das
 * Modell dazu, Wörter zu erfinden, und ein erfundenes Wort verdirbt jede Verstehensfrage.
 */
export const DIALOG_MODEL = 'eleven_v3'

/** Pause zwischen zwei Sprecherzeilen, damit ein Dialog nicht gehetzt klingt. */
const TURN_BREAK = '<break time="0.7s" />'

/**
 * Der häufigste Fehler beim Einrichten: Auf der Schlüsselseite von ElevenLabs steht gut
 * sichtbar die KENNUNG des Schlüssels (64 Hexzeichen). Der Schlüssel selbst beginnt mit
 * „sk_" und wird nur EINMAL gezeigt – beim Anlegen oder Erneuern. Wer die Kennung kopiert,
 * bekommt sonst erst nach dem ersten Vertonungsversuch eine kryptische Meldung.
 */
export function keyProblem(k: string): string | null {
  const v = k.trim()
  if (!v) return null
  if (/^[0-9a-f]{32,}$/i.test(v)) {
    return 'Das ist die Kennung des Schlüssels, nicht der Schlüssel selbst. Der Schlüssel beginnt mit „sk_" und wird bei ElevenLabs nur einmal angezeigt – beim Anlegen oder Erneuern. Dort einen neuen Schlüssel anlegen und den angezeigten Wert kopieren.'
  }
  if (!v.startsWith('sk_')) return 'Ein ElevenLabs-Schlüssel beginnt mit „sk_". Bitte prüfen, ob der ganze Wert kopiert wurde.'
  return null
}

function key(): string {
  const k = getSecret('elevenlabs')
  if (!k) throw new Error('Es ist kein ElevenLabs-Schlüssel hinterlegt. Er wird in den Einstellungen unter „Hörtexte“ eingetragen.')
  const problem = keyProblem(k)
  if (problem) throw new Error(problem)
  return k
}

/** Die Meldung von ElevenLabs lesbar machen – sie steckt verschachtelt im JSON. */
function apiMessage(body: string): string {
  try {
    const d = JSON.parse(body) as { detail?: { message?: string } | string }
    if (typeof d.detail === 'string') return d.detail
    return d.detail?.message ?? ''
  } catch {
    return ''
  }
}

function audioDir(): string {
  const dir = join(app.getPath('userData'), 'hoertexte')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * Kontingent des ElevenLabs-Kontos (09.10.2026, Einstellungen › KI-Zugang › Verbrauch): verbrauchte und erlaubte
 * Zeichen im laufenden Abrechnungszeitraum (GET /v1/user/subscription – kostet nichts). null ohne Schlüssel, in der
 * Attrappe der Oberflächentests oder wenn der Schlüssel die Auskunft nicht darf.
 */
export async function elevenlabsKontingent(): Promise<{ verbraucht: number; grenze: number; erneuert: string | null; tarif: string } | null> {
  if (attrappeStimmen() || attrappeSynthese()) return null
  const k = getSecret('elevenlabs')
  if (!k || keyProblem(k)) return null
  try {
    const res = await requestRoh('/v1/user/subscription')
    if (!res.ok) return null
    const j = (await res.json()) as { character_count?: number; character_limit?: number; next_character_count_reset_unix?: number; tier?: string }
    if (typeof j.character_count !== 'number' || typeof j.character_limit !== 'number' || j.character_limit <= 0) return null
    return {
      verbraucht: j.character_count,
      grenze: j.character_limit,
      erneuert: j.next_character_count_reset_unix ? new Date(j.next_character_count_reset_unix * 1000).toISOString() : null,
      tarif: String(j.tier ?? '')
    }
  } catch {
    return null
  }
}

/** Anfrage ohne Fehlerprüfung – für Endpunkte mit Rückfall (Zeitmarken, 01.10.2026) */
function requestRoh(path: string, init: RequestInit = {}): Promise<Response> {
  return abrufe(`${API}${path}`, {
    ...init,
    headers: { 'xi-api-key': key(), 'content-type': 'application/json', ...(init.headers ?? {}) }
  })
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  return pruefeAntwort(await requestRoh(path, init))
}

async function pruefeAntwort(res: Response): Promise<Response> {
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    const message = apiMessage(body)
    // Eigene Meldung vor die von ElevenLabs stellen, aber deren Wortlaut mitgeben:
    // Sie benennt den Fehler oft genauer, als eine allgemeine Meldung es könnte.
    if (res.status === 401) throw new Error(`ElevenLabs lehnt den Schlüssel ab. Bitte in den Einstellungen prüfen.${message ? ` (${message})` : ''}`)
    if (res.status === 429) {
      /*
       * Wartezeit mitgeben (06.10.2026): Medienaufträge der Vokabellisten warten bei einer Begrenzung und machen
       * danach weiter (renderer/shared/medien/medienWarten.ts liest „erneut versuchen in N s"). Ohne Angabe des
       * Dienstes wartet der Auftrag schrittweise länger.
       */
      const nach = Number(res.headers.get('retry-after'))
      const warte = Number.isFinite(nach) && nach > 0 ? ` – erneut versuchen in ${Math.ceil(nach)} s` : ''
      // Für den Verbrauch in den Einstellungen (09.10.2026)
      merkeLimit('elevenlabs', `429 ${message}`, 'hoertext')
      throw new Error(`Das ElevenLabs-Kontingent ist erschöpft oder es laufen zu viele Anfragen gleichzeitig (429)${warte}.${message ? ` (${message})` : ''}`)
    }
    throw new Error(message || `ElevenLabs meldet einen Fehler (${res.status}). ${body.slice(0, 200)}`)
  }
  return res
}

/** Alle Seiten von /v2/voices einsammeln. */
async function alleSeiten(): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = []
  let token = ''
  for (let seite = 0; seite < 10; seite++) {
    const res = await request(`/v2/voices?page_size=100${token ? `&next_page_token=${encodeURIComponent(token)}` : ''}`)
    const data = (await res.json()) as { voices?: Record<string, unknown>[]; has_more?: boolean; next_page_token?: string }
    out.push(...(data.voices ?? []))
    if (!data.has_more || !data.next_page_token) break
    token = data.next_page_token
  }
  return out
}

/** Tarif des Kontos („free", „starter", „creator" …) – bestimmt, welche Stimmen nutzbar sind. */
async function accountTier(): Promise<string> {
  try {
    const res = await request('/v1/user/subscription')
    const data = (await res.json()) as { tier?: string }
    return (data.tier ?? '').toLowerCase()
  } catch {
    // Ohne Auskunft lieber nichts verbergen, als eine nutzbare Stimme zu unterschlagen
    return ''
  }
}

/** Die Felder einer Stimme, aus denen sich die Nutzbarkeit ergibt. */
export type StimmenRohdaten = {
  is_owner?: boolean
  available_for_tiers?: string[]
  sharing?: { free_users_allowed?: boolean; status?: string } | null
}

/**
 * Darf das Konto diese Stimme benutzen?
 *
 * Eigene Funktion, weil hier die Entscheidung fällt, die die Lehrkraft zu sehen bekommt –
 * und weil sie sich nur so ohne Konto prüfen lässt.
 *
 * `sharing` ist gesetzt, sobald eine Stimme geteilt WIRD oder WURDE (bei übernommenen
 * Stimmen steht dort `status: 'copied'`). Zusammen mit `is_owner: false` heißt das: Sie
 * stammt aus der Bibliothek eines fremden Kontos.
 *
 * WICHTIG – am echten Konto gemessen: `sharing.free_users_allowed: true` bedeutet NICHT,
 * dass ein kostenloses Konto die Stimme vertonen darf. Die Stimme „Ana-Rita3" trägt genau
 * dieses Feld und scheitert trotzdem mit HTTP 402 `paid_plan_required`:
 * „Free users cannot use library voices via the API." Das Feld sagt nur, ob freie Konten
 * die Stimme in ihre Liste ÜBERNEHMEN dürfen – nicht, ob sie damit sprechen dürfen.
 * Im kostenlosen Tarif ist deshalb JEDE Bibliotheksstimme gesperrt, ohne Ausnahme.
 */
export function stimmenNutzbarkeit(v: StimmenRohdaten, tier: string): { ausBibliothek: boolean; usable: boolean; unusableReason: string } {
  const ausBibliothek = Boolean(v.sharing) && !v.is_owner
  if (!ausBibliothek) return { ausBibliothek, usable: true, unusableReason: '' }
  // „free", aber auch Schreibweisen wie „free_v2" – die Regel darf nicht an einem Wort hängen
  if (tier.startsWith('free')) {
    return { ausBibliothek, usable: false, unusableReason: 'Im kostenlosen Tarif sind Stimmen aus der Bibliothek über die Schnittstelle gesperrt.' }
  }
  if (v.available_for_tiers?.length && !(tier && v.available_for_tiers.includes(tier))) {
    return { ausBibliothek, usable: false, unusableReason: `Diese Stimme setzt einen anderen Tarif voraus (${v.available_for_tiers.join(', ')}).` }
  }
  return { ausBibliothek, usable: true, unusableReason: '' }
}

/**
 * Verfügbare Stimmen des Kontos.
 *
 * Wichtig ist nicht nur, WELCHE Stimmen das Konto sieht, sondern welche es auch BENUTZEN
 * darf. Die Stimmenbibliothek ist im kostenlosen Tarif gesperrt; ElevenLabs sagt das aber
 * erst beim Vertonen: „Free users cannot use library voices via the API." Die Lehrkraft
 * hätte die Stimme also gewählt, den Hörtext geschrieben – und erst am Ende erfahren, dass
 * es nicht geht. Deshalb wird die Nutzbarkeit hier schon beim Laden bestimmt.
 */
export async function listVoices(): Promise<TtsVoice[]> {
  /*
   * Seit Großprogramm 0.4 (F6) stehen auch die Stimmen von OpenAI in der Liste – wenn ein
   * OpenAI-API-Schlüssel hinterlegt ist. Scheitert ElevenLabs (kein oder falscher Schlüssel),
   * bleiben die OpenAI-Stimmen nutzbar; ohne beide gilt die Meldung von ElevenLabs.
   */
  // Oberflächentests mit Attrappe (nie im Betrieb): zwei Stimmen ohne Netz
  const probe = attrappeStimmen()
  if (probe) return probe
  const openai = getSecret('openai') ? openAiStimmen() : []
  if (!getSecret('elevenlabs') && openai.length) return openai
  try {
    return [...(await elevenLabsStimmen()), ...openai]
  } catch (e) {
    if (openai.length) return openai
    throw e
  }
}

async function elevenLabsStimmen(): Promise<TtsVoice[]> {
  /*
   * ABSICHTLICH /v2/voices, nicht /v1/voices.
   *
   * Nur die zweite Fassung liefert `sharing`, `is_owner` und `available_for_tiers` – und
   * ohne diese Felder lässt sich nicht erkennen, ob eine Stimme aus der Bibliothek stammt.
   * Mit /v1 blieb die Prüfung wirkungslos: Es sah aus, als sei nichts gesperrt, und die
   * Bibliotheksstimmen standen weiter in der Liste, bis das Vertonen daran scheiterte.
   *
   * v2 blättert; 100 Stimmen je Seite, höchstens zehn Seiten – das deckt jedes Schulkonto ab
   * und verhindert zugleich eine Endlosschleife, falls der Seitenzeiger einmal stehen bleibt.
   */
  const [seiten, tier] = await Promise.all([alleSeiten(), accountTier()])
  const data = { voices: seiten } as {
    voices?: {
      voice_id: string
      name: string
      labels?: Record<string, string>
      description?: string
      preview_url?: string
      category?: string
      is_owner?: boolean
      available_for_tiers?: string[]
      sharing?: { free_users_allowed?: boolean; status?: string } | null
      verified_languages?: { language?: string }[]
    }[]
  }
  const voices = (data.voices ?? []).map((v) => {
    const { ausBibliothek, usable, unusableReason } = stimmenNutzbarkeit(v, tier)
    // Geprüfte Sprachen (07.10.2026): sonst sahen mitgelieferte Stimmen wie rein englische aus
    const languages = [
      ...new Set(
        (v.verified_languages ?? [])
          .map(
            (l) =>
              String(l.language ?? '')
                .toLowerCase()
                .split(/[-_]/)[0]
          )
          .filter(Boolean)
      )
    ]
    return {
      ...(languages.length ? { languages } : {}),
      ...(languages.length > 1 || v.category === 'premade' ? { multilingual: true } : {}),
      id: v.voice_id,
      name: v.name,
      language: v.labels?.language ?? v.labels?.accent ?? '',
      gender: v.labels?.gender ?? '',
      description: v.description ?? '',
      usable,
      ...(unusableReason ? { unusableReason } : {}),
      ...(v.is_owner ? { isOwner: true } : {}),
      ...(ausBibliothek ? { fromLibrary: true } : {}),
      ...(v.preview_url ? { previewUrl: v.preview_url } : {}),
      ...(v.category ? { category: v.category } : {})
    }
  })
  for (const v of voices) if (v.previewUrl) previewUrls.set(v.id, v.previewUrl)
  return voices
}

/** Adressen der Hörproben, gemerkt aus dem letzten Abruf der Stimmenliste. */
const previewUrls = new Map<string, string>()

/**
 * Stimmen der ElevenLabs-Bibliothek zu Sprache und Geschlecht (07.10.2026, Wunsch der Lehrkraft: „nur englische
 * Stimmen in der Liste"). Die eigene Liste des Kontos enthält nur mitgelieferte und übernommene Stimmen; native
 * Sprecherinnen und Sprecher anderer Sprachen stehen in der Bibliothek. Nutzen lassen sie sich über die Schnittstelle
 * erst nach der Übernahme ins Konto – und nur mit bezahltem Tarif.
 */
export async function bibliothekSuchen(sprache: string, geschlecht: 'female' | 'male'): Promise<{ stimmen: BibliotheksStimme[]; gesperrt: string }> {
  const tier = await accountTier()
  if (tier.startsWith('free'))
    return { stimmen: [], gesperrt: 'Im kostenlosen ElevenLabs-Tarif lassen sich Stimmen aus der Bibliothek nicht über die Schnittstelle nutzen.' }
  const sp = String(sprache ?? '')
    .toLowerCase()
    .split(/[-_]/)[0]
    .slice(0, 8)
  const res = await request(
    `/v1/shared-voices?page_size=40&language=${encodeURIComponent(sp)}&gender=${geschlecht === 'male' ? 'male' : 'female'}&sort=usage_character_count_1y`
  )
  const data = (await res.json()) as {
    voices?: {
      voice_id: string
      public_owner_id: string
      name: string
      gender?: string
      accent?: string
      language?: string
      description?: string
      preview_url?: string
    }[]
  }
  const stimmen = (data.voices ?? []).map((v) => ({
    voiceId: v.voice_id,
    publicOwnerId: v.public_owner_id,
    name: v.name,
    gender: v.gender ?? '',
    accent: v.accent ?? '',
    language: v.language ?? sp,
    description: String(v.description ?? '').slice(0, 300),
    ...(v.preview_url ? { previewUrl: v.preview_url } : {})
  }))
  for (const v of stimmen) if (v.previewUrl) previewUrls.set(v.voiceId, v.previewUrl)
  return { stimmen, gesperrt: '' }
}

/** Eine Bibliotheksstimme ins Konto übernehmen – danach steht sie in der Stimmenliste und spricht über die Schnittstelle */
export async function bibliothekUebernehmen(publicOwnerId: string, voiceId: string, name: string): Promise<string> {
  const id = (s: string): string => {
    if (!/^[A-Za-z0-9]{6,64}$/.test(String(s ?? ''))) throw new Error('Ungültige Kennung der Stimme.')
    return s
  }
  const res = await request(`/v1/voices/add/${id(publicOwnerId)}/${id(voiceId)}`, {
    method: 'POST',
    body: JSON.stringify({ new_name: String(name ?? '').slice(0, 80) || 'Stimme' })
  })
  const data = (await res.json()) as { voice_id?: string }
  return data.voice_id ?? voiceId
}

/**
 * Hörprobe einer Stimme als data:-Adresse.
 *
 * ElevenLabs liefert zu jeder Stimme eine fertige Beispielaufnahme mit. Sie abzuspielen
 * kostet KEIN Kontingent – anders als eine eigene Probesynthese. Gerade im kostenlosen
 * Tarif ist das der Unterschied zwischen „vorher reinhören" und „Kontingent verbraten".
 *
 * Geholt wird sie im Hauptprozess, nicht im Fenster: Dessen Sicherheitsrichtlinie erlaubt
 * nur eigene Quellen, eine fremde Adresse im Audio-Element würde sie blockieren.
 */
export async function previewVoice(voiceId: string): Promise<string> {
  // OpenAI hat keine fertigen Hörproben: eine kurze Probe (rund 75 Zeichen) wird erzeugt
  if (istOpenAiStimme(voiceId)) {
    const teile = await sprichOpenAi(
      { id: 'probe', turns: [{ voiceId, text: 'Hallo! So klingt diese Stimme in einem Hörtext. Hello, this is how I sound.' }] },
      getSecret('openai') ?? ''
    )
    merkeVerbrauch('openai', OPENAI_TTS_MODEL, { ttsZeichen: 75 })
    return `data:audio/mpeg;base64,${Buffer.concat(teile).toString('base64')}`
  }
  if (!previewUrls.has(voiceId)) await listVoices()
  const url = previewUrls.get(voiceId)
  if (!url) throw new Error('Zu dieser Stimme gibt es keine Hörprobe.')
  const res = await abrufe(url)
  if (!res.ok) throw new Error(`Die Hörprobe konnte nicht geladen werden (${res.status}).`)
  const buf = Buffer.from(await res.arrayBuffer())
  return `data:audio/mpeg;base64,${buf.toString('base64')}`
}

/** Verweis auf ein Aussprache-Wörterbuch von ElevenLabs (höchstens drei je Auftrag) */
type WoerterbuchVerweis = { pronunciation_dictionary_id: string; version_id: string }
const mitWoerterbuch = (w: WoerterbuchVerweis | null): { pronunciation_dictionary_locators?: WoerterbuchVerweis[] } =>
  w ? { pronunciation_dictionary_locators: [w] } : {}

const woerterbuchDatei = (): string => join(app.getPath('userData'), 'aussprache-woerterbuecher.json')

/**
 * Aussprache-Wörterbuch für Abkürzungen (09.10.2026, shared/sprechtext.ts): Die Initialwörter eines Hörtexts („YA",
 * „BBC") gehen als PLS-Lexikon mit Alias-Regeln („YA" → „Y. A.") an ElevenLabs. Angelegt wird es nur, wenn die Lehrkraft
 * vertont – und nur einmal je Regelsatz: Kennung und Fassung merkt sich die App (Schlüssel = Fingerabdruck des
 * Lexikons). Alias-Regeln versteht jedes Modell. Klappt das Anlegen nicht, kommt null zurück und der Text wird
 * stattdessen vorbereitet (buchstabiert).
 */
export async function woerterbuchFuer(regeln: AusspracheRegel[], sprache: string): Promise<WoerterbuchVerweis | null> {
  if (!regeln.length) return null
  const pls = plsLexikon(regeln, sprache)
  const schluessel = fingerabdruck(pls)
  let gemerkt: Record<string, WoerterbuchVerweis> = {}
  try {
    if (existsSync(woerterbuchDatei())) gemerkt = JSON.parse(readFileSync(woerterbuchDatei(), 'utf8')) as Record<string, WoerterbuchVerweis>
  } catch {
    gemerkt = {}
  }
  if (gemerkt[schluessel]?.pronunciation_dictionary_id) return gemerkt[schluessel]
  const form = new FormData()
  form.append('name', `Schul-Apps Abkürzungen ${sprache} ${schluessel}`)
  form.append('description', 'Aussprache von Abkürzungen (Schul-Apps, automatisch angelegt)')
  form.append('file', new Blob([pls], { type: 'application/pls+xml' }), `abkuerzungen-${schluessel}.pls`)
  // Ohne „content-type": den Rand des Formulars setzt fetch selbst
  const res = await pruefeAntwort(await abrufe(`${API}/v1/pronunciation-dictionaries/add-from-file`, { method: 'POST', headers: { 'xi-api-key': key() }, body: form }))
  const d = (await res.json()) as { id?: string; version_id?: string }
  if (!d.id || !d.version_id) return null
  const verweis = { pronunciation_dictionary_id: d.id, version_id: d.version_id }
  try {
    writeAtomic(woerterbuchDatei(), JSON.stringify({ ...gemerkt, [schluessel]: verweis }, null, 1))
  } catch {
    // Nicht gemerkt: beim nächsten Mal wird es neu angelegt
  }
  return verweis
}

/** Die Klangregler in die Schreibweise der Schnittstelle bringen. */
function settingsBody(s?: TtsSettings): Record<string, number | boolean> {
  const v = clampTtsSettings(s)
  return { stability: v.stability, similarity_boost: v.similarity, style: v.style, use_speaker_boost: v.speakerBoost, speed: v.speed }
}

/**
 * Ein Stück Text eines einzelnen Sprechers vertonen.
 *
 * `previous_text`, `next_text` und `previous_request_ids` sind das Mittel gegen den Bruch
 * an der Schnittstelle zweier Aufträge: Das Modell kennt damit den Zusammenhang und setzt
 * die Sprechmelodie fort, statt jedes Stück bei null zu beginnen. Höchstens drei Kennungen
 * nimmt ElevenLabs entgegen.
 */
async function ttsStueck(
  voiceId: string,
  text: string,
  settings: TtsSettings | undefined,
  kontext: { previous_text?: string; next_text?: string; previous_request_ids?: string[] },
  woerterbuch: WoerterbuchVerweis | null = null
): Promise<{ buf: Buffer; id: string }> {
  const res = await request(`/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    body: JSON.stringify({
      text,
      model_id: TTS_MODEL,
      // eleven_multilingual_v2 erkennt die Sprache selbst; language_code wird dort nicht unterstützt
      voice_settings: settingsBody(settings),
      ...kontext,
      ...mitWoerterbuch(woerterbuch)
    })
  })
  return { buf: Buffer.from(await res.arrayBuffer()), id: res.headers.get('request-id') ?? '' }
}

/** Reserve zum Limit von 10 000 Zeichen bei eleven_multilingual_v2. */
const SOLO_MAX_ZEICHEN = 9000

/** Antwort der Endpunkte „…/with-timestamps": Ton als Base64 und Zeitmarken. */
interface MitZeitmarken {
  audio_base64?: string
  alignment?: { characters?: unknown; character_start_times_seconds?: unknown; character_end_times_seconds?: unknown }
  voice_segments?: unknown
}

/**
 * Anfrage an einen Endpunkt mit Zeitmarken (01.10.2026). Kennt das Konto ihn nicht (404/405),
 * kommt null zurück und der gewohnte Endpunkt ohne Marken springt ein – dann verteilt die App
 * die Zeitmarken nach Zeichen.
 */
async function mitZeitmarken(path: string, body: string): Promise<{ daten: MitZeitmarken; id: string } | null> {
  const res = await requestRoh(path, { method: 'POST', body })
  if (res.status === 404 || res.status === 405) return null
  await pruefeAntwort(res)
  const daten = (await res.json()) as MitZeitmarken
  if (!daten.audio_base64) throw new Error('ElevenLabs hat keinen Ton geliefert.')
  return { daten, id: res.headers.get('request-id') ?? '' }
}

/**
 * Ein einzelner Sprecher: der GANZE Text in einem Auftrag.
 *
 * Vorher bekam jede Zeile eine eigene Anfrage – dadurch fehlte der sprachliche
 * Zusammenhang und die Sätze standen unverbunden nebeneinander. Bei nur einer Stimme gibt
 * es dafür keinen Grund: 10 000 Zeichen passen in einen Auftrag, das reicht für jeden
 * Hörtext der Schule. Nur wenn es doch länger wird, entstehen Stücke – und die werden
 * aneinandergebunden.
 *
 * Seit 01.10.2026 über `…/with-timestamps`: Die Zeichen-Ausrichtung liefert den Beginn jeder
 * Sprecherzeile. Werden nur einzelne Zeilen neu vertont, gehen die Nachbarzeilen als
 * `previous_text`/`next_text` mit – so setzt die Sprechmelodie an der Naht fort.
 *
 * Audio-Tags fliegen hier raus: eleven_multilingual_v2 versteht sie nicht und würde sie
 * vorlesen.
 */
function soloSynthese(req: TtsRequest, woerterbuch: WoerterbuchVerweis | null = null): Synthese {
  return {
    modell: TTS_MODEL,
    async vertone(zeilen, kontext) {
      const voiceId = zeilen[0].voiceId
      const texte = zeilen.map((z) => ohneTags(z.text).trim())
      const text = texte.filter(Boolean).join(` ${TURN_BREAK} `)
      // Unhörbarer Zusammenhang der Aussprache einzelner Wörter (12.10.2026, TtsRequest.kontext) – Nachbarzeilen gehen vor
      const davor = kontext.davor ?? req.kontext?.davor
      const danach = kontext.danach ?? req.kontext?.danach
      const rand = {
        ...(davor && ohneTags(davor).trim() ? { previous_text: ohneTags(davor).trim().slice(0, 600) } : {}),
        ...(danach && ohneTags(danach).trim() ? { next_text: ohneTags(danach).trim().slice(0, 600) } : {})
      }
      const stuecke = textStuecke(text, SOLO_MAX_ZEICHEN)
      if (stuecke.length === 1) {
        const r = await mitZeitmarken(
          `/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
          // eleven_multilingual_v2 erkennt die Sprache selbst; language_code wird dort nicht unterstützt
          JSON.stringify({ text, model_id: TTS_MODEL, voice_settings: settingsBody(req.settings), ...rand, ...mitWoerterbuch(woerterbuch) })
        )
        if (r)
          return [{ mp3: Buffer.from(r.daten.audio_base64 ?? '', 'base64'), zeilen: zeilen.length, zeiten: zeitenAusAusrichtung(r.daten.alignment, texte) }]
      }
      const parts: Buffer[] = []
      const ids: string[] = []
      for (let i = 0; i < stuecke.length; i++) {
        const { buf, id } = await ttsStueck(voiceId, stuecke[i], req.settings, {
          ...(i > 0 ? { previous_text: stuecke[i - 1], previous_request_ids: ids.slice(-3) } : rand.previous_text ? { previous_text: rand.previous_text } : {}),
          ...(i + 1 < stuecke.length ? { next_text: stuecke[i + 1] } : rand.next_text ? { next_text: rand.next_text } : {})
        }, woerterbuch)
        parts.push(buf)
        if (id) ids.push(id)
      }
      return [{ mp3: Buffer.concat(parts), zeilen: zeilen.length }]
    }
  }
}

/**
 * Mehrere Sprecher: der ganze Dialog in EINEM Auftrag über die Dialog-Schnittstelle.
 *
 * Das ist der eigentliche Unterschied. Zeile für Zeile einzeln erzeugt, kennt das Modell
 * den Gesprächspartner nicht – es fehlen Anschluss, Betonung und die kleinen Reaktionen,
 * die ein Gespräch ausmachen. `/v1/text-to-dialogue` bekommt alle Zeilen mit ihren Stimmen
 * auf einmal und erzeugt daraus ein zusammenhängendes Gespräch.
 *
 * Nur eleven_v3 kann das. Dessen Grenzen sind am Konto geprüft: rund 2000 Zeichen je
 * Auftrag, und `previous_request_ids`/`previous_text` werden ausdrücklich abgelehnt. Lange
 * Dialoge zerfallen deshalb in möglichst wenige, möglichst große Blöcke.
 *
 * Seit 01.10.2026 über `…/with-timestamps`: `voice_segments` nennt Beginn und Ende jeder
 * Zeile – daraus entstehen die Zeitmarken und die Schnittstellen für spätere Teil-Vertonungen.
 */
function dialogSynthese(req: TtsRequest, woerterbuch: WoerterbuchVerweis | null = null): Synthese {
  return {
    modell: DIALOG_MODEL,
    async vertone(zeilen) {
      const teile: SyntheseTeil[] = []
      for (const block of dialogBloecke(zeilen.map((t) => ({ voiceId: t.voiceId, text: t.text.trim() })))) {
        const body = JSON.stringify({
          model_id: DIALOG_MODEL,
          inputs: block.map((z) => ({ text: z.text, voice_id: z.voiceId })),
          settings: settingsBody(req.settings),
          ...(req.languageCode ? { language_code: req.languageCode } : {}),
          ...mitWoerterbuch(woerterbuch)
        })
        const r = await mitZeitmarken('/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128', body)
        if (r) {
          teile.push({
            mp3: Buffer.from(r.daten.audio_base64 ?? '', 'base64'),
            zeilen: block.length,
            zeiten: zeitenAusDialog(r.daten.voice_segments, block.length)
          })
          continue
        }
        const res = await request('/v1/text-to-dialogue?output_format=mp3_44100_128', { method: 'POST', body })
        teile.push({ mp3: Buffer.from(await res.arrayBuffer()), zeilen: block.length })
      }
      return teile
    }
  }
}

/** OpenAI-Stimmen: je Stimmblock ein Stück, ohne Zeitmarken (die Schnittstelle liefert keine). */
function openAiSynthese(req: TtsRequest): Synthese {
  return {
    modell: OPENAI_TTS_MODEL,
    async vertone(zeilen) {
      const teile = await sprichOpenAiTeile({ ...req, turns: zeilen }, getSecret('openai') ?? '')
      return teile.map((t) => ({ mp3: Buffer.concat(t.mp3), zeilen: t.zeilen }))
    }
  }
}

/**
 * Die bisherige Aufnahme als Vorlage für eine Teil-Vertonung – oder der Grund, warum es keine gibt.
 */
function ladeVorlage(vorher: TtsRequest['vorher']): { vorlage: Vorlage | null; fehlt?: string } {
  if (!vorher) return { vorlage: null }
  if (!vorher.segmente?.length) return { vorlage: null, fehlt: 'Die bisherige Aufnahme stammt aus einer älteren Fassung ohne gemerkte Abschnitte.' }
  try {
    const datei = pruefeAudioName(vorher.fileName)
    if (!existsSync(datei)) return { vorlage: null, fehlt: 'Die bisherige Aufnahme liegt nicht auf diesem Rechner.' }
    return { vorlage: { mp3: new Uint8Array(readFileSync(datei)), segmente: vorher.segmente } }
  } catch {
    return { vorlage: null, fehlt: 'Die bisherige Aufnahme ließ sich nicht lesen.' }
  }
}

/**
 * Ein Geräusch erzeugen (16.12.2026, abgestimmt): POST /v1/sound-generation als Rohton (pcm_24000 – im Testaufruf
 * STEREO), dann ins Format der Sprache umgewandelt (shared/geraeuschTon.ts). Kosten laut ElevenLabs: 40 Credits je
 * Sekunde. Wird nur aufgerufen, wenn der Hörtext Geräusche ausdrücklich eingeschaltet hat (`speak`).
 */
async function geraeuschErzeugen(text: string): Promise<Uint8Array> {
  const res = await request('/v1/sound-generation?output_format=pcm_24000', {
    method: 'POST',
    body: JSON.stringify({ text: geraeuschBeschreibung(text) || 'ambient room tone', duration_seconds: geraeuschDauer(text), prompt_influence: 0.5 })
  })
  const pcm = new Uint8Array(await res.arrayBuffer())
  if (pcm.length < 4800) throw new Error('ElevenLabs hat kein Geräusch geliefert.')
  return pcmZuMp3(pcm)
}

/**
 * Vertont einen Hörtext als EINE Datei.
 *
 * Der Weg richtet sich nach der Zahl der Stimmen: ein Sprecher über das bewährte
 * eleven_multilingual_v2, ein Gespräch über die Dialog-Schnittstelle. Die Stücke werden
 * gemessen, an Rahmengrenzen geschnitten und hintereinandergehängt (`shared/vertonung.ts`).
 * Liegt eine frühere Aufnahme mit Segmenten vor, werden nur geänderte Zeilen neu vertont.
 */
export async function speak(req: TtsRequest): Promise<TtsResult> {
  // Geräusche (16.12.2026): nur bei ausdrücklich eingeschalteten Geräuschen – sonst werden Geräusch-Zeilen weggelassen
  const mitGeraeusch = req.geraeusche === true
  const roh = req.turns.filter((t) => t.text.trim() && (!t.geraeusch || mitGeraeusch))
  if (!roh.some((t) => !t.geraeusch)) throw new Error('Der Hörtext enthält keinen Text zum Vertonen.')
  const stimmen = new Set(roh.filter((t) => !t.geraeusch).map((t) => t.voiceId))
  const dialog = stimmen.size > 1
  // OpenAI-Stimme gewählt (Großprogramm 0.4, F6): der ganze Hörtext über OpenAI
  const ueberOpenAi = roh.some((t) => istOpenAiStimme(t.voiceId))
  // Oberflächentests (nie im Betrieb): Stille mit bekannter Länge statt eines Dienstes
  const attrappe = attrappeSynthese()
  /*
   * Abkürzungen (09.10.2026, shared/sprechtext.ts): Initialwörter über ein Aussprache-Wörterbuch (nur ElevenLabs), sonst
   * buchstabiert in den Text; Kürzel mit Punkt und Platzhalter („e.g.", „sb") immer ausgeschrieben.
   */
  const sprache = req.languageCode || 'en'
  const regeln = attrappe || ueberOpenAi ? [] : ausspracheRegeln(roh.filter((t) => !t.geraeusch).map((t) => t.text), sprache)
  const woerterbuch = regeln.length ? await woerterbuchFuer(regeln, sprache).catch(() => null) : null
  const vorbereitet = roh.map((t) => (t.geraeusch ? t : { ...t, text: sprechText(t.text, sprache, Boolean(woerterbuch)) }))
  /*
   * Pausen (09.10.2026, „was / were" → „was … were"): eleven_multilingual_v2 versteht `<break time="0.4s" />` – nur bei
   * kurzen Einzeltexten (Aussprache der Medienbank), damit die Zeitmarken langer Hörtexte stimmen. eleven_v3 (Dialog)
   * kennt keine Pausenmarke, OpenAI auch nicht: dort bleiben die Auslassungspunkte, die beide als Pause sprechen.
   */
  const kurzSolo = !attrappe && !ueberOpenAi && !dialog && vorbereitet.length === 1 && vorbereitet[0].text.length <= 300 && !req.vorher
  const turns = kurzSolo ? [{ ...vorbereitet[0], text: mitPausenMarken(vorbereitet[0].text) }] : vorbereitet
  const synth = attrappe ?? (ueberOpenAi ? openAiSynthese(req) : dialog ? dialogSynthese(req, woerterbuch) : soloSynthese(req, woerterbuch))
  const { vorlage, fehlt } = ladeVorlage(req.vorher)
  const geraeuschSynth = !mitGeraeusch
    ? undefined
    : attrappe
      ? async (text: string): Promise<Uint8Array> => (await attrappe.vertone([{ voiceId: 'geraeusch', text }], {}))[0].mp3
      : geraeuschErzeugen
  const erg = await vertoneHoertext(turns, { settings: req.settings, sprache: req.languageCode }, synth, vorlage, fehlt, geraeuschSynth)
  if (!attrappe) merkeVerbrauch(ueberOpenAi ? 'openai' : 'elevenlabs', synth.modell, { ttsZeichen: erg.zeichen }, 'hoertext')
  const mp3 = Buffer.from(erg.mp3.buffer, erg.mp3.byteOffset, erg.mp3.byteLength)
  const fileName = `${req.id}.mp3`
  writeAtomic(join(audioDir(), fileName), mp3)
  return {
    fileName,
    dataUrl: `data:audio/mpeg;base64,${mp3.toString('base64')}`,
    bytes: mp3.length,
    mode: dialog ? 'dialog' : 'solo',
    model: synth.modell,
    requests: erg.auftraege,
    sekunden: erg.sekunden,
    zeitmarken: erg.zeitmarken,
    segmente: erg.segmente,
    weg: erg.weg,
    neu: erg.neu,
    zeilen: erg.zeilen,
    ...(erg.grund ? { grund: erg.grund } : {})
  }
}

/**
 * Nur ein schlichter Dateiname aus dem Hörtext-Ordner (27.09.2026, Sicherheitsbefund): Über den
 * Tablet-Zugang ist `audio:read` freigegeben – ohne diese Prüfung ließ sich mit „..\" jede Datei
 * des Rechners als Base64 auslesen.
 */
export function pruefeAudioName(fileName: string): string {
  if (typeof fileName !== 'string' || !/^[A-Za-z0-9_-]{1,80}\.mp3$/.test(fileName)) throw new Error('Ungültiger Dateiname für einen Hörtext.')
  const dir = audioDir()
  const file = resolve(dir, fileName)
  if (!file.startsWith(dir + sep)) throw new Error('Ungültiger Dateiname für einen Hörtext.')
  return file
}

/** Gespeicherte Datei erneut laden (z. B. beim Öffnen eines Arbeitsblatts). */
export function readAudio(fileName: string): string | null {
  const file = pruefeAudioName(fileName)
  if (!existsSync(file)) return null
  return `data:audio/mpeg;base64,${readFileSync(file).toString('base64')}`
}

/** Pfad des Ordners mit den Hörtexten (für „Im Ordner zeigen“). */
export function audioPath(fileName: string): string {
  return pruefeAudioName(fileName)
}
