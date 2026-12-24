/**
 * Gemini „sieht" ein öffentliches YouTube-Video (02.10.2026, Entscheidung der Lehrkraft: einer der
 * Wege für Hör-/Sehverstehen, wenn ein Video keine Untertitel hat).
 *
 * Belegt (ai.google.dev/gemini-api/docs/video-understanding, Stand 10/2026): Die Gemini-API nimmt
 * eine YouTube-Adresse direkt als Eingabe, verarbeitet Bild (1 Bild/s) UND Ton und nennt Stellen
 * als MM:SS; nur öffentliche Videos; im kostenlosen Rahmen höchstens 8 Stunden Video je Tag.
 *
 * Das Ergebnis ist ein INHALTSPROTOKOLL, kein wörtliches Transkript: Die KI gibt das Gesprochene
 * sinngemäß und das Gezeigte knapp wieder. So wird es auch weitergegeben, damit die Aufgaben nicht
 * nach Wortlaut fragen, den es so vielleicht nicht gibt.
 */
import { createPartFromUri, GoogleGenAI } from '@google/genai'
import { getSecret, getSettings } from '../storage/settings'
import { merkeVerbrauch } from '../ai/verbrauch'
import { attrappeAktiv } from '../ai/attrappe'

const AUFTRAG = [
  'Erstelle ein Inhaltsprotokoll dieses Videos für eine Lehrkraft, die daraus Aufgaben zum Hör-/Sehverstehen macht.',
  'Gliedere es in Abschnitte von etwa 20–40 Sekunden. Jede Zeile beginnt mit der Zeitmarke im Format [m:ss].',
  'Gib je Abschnitt (1) das Gesagte möglichst nah am Wortlaut in der Sprache des Videos wieder, mit Sprecher, wenn erkennbar, und (2) in eckigen Klammern knapp, was zu sehen ist (Ort, Personen, Einblendungen, Grafiken, Zahlen).',
  'Erfinde nichts: Was unklar ist, kennzeichne mit (unverständlich). Keine Bewertung, keine Zusammenfassung am Ende.'
].join('\n')

/** Inhaltsprotokoll mit Zeitmarken – oder ein Grund, warum es keines gibt */
export async function videoInhaltUeberGemini(url: string): Promise<{ protokoll: string } | { fehler: string }> {
  // In den Oberflächentests nie ins Netz
  if (attrappeAktiv()) return { fehler: 'In der Testumgebung abgeschaltet.' }
  const schluessel = getSecret('google')
  if (!schluessel) return { fehler: 'Kein Google-Schlüssel hinterlegt (Einstellungen → KI).' }
  const eingestellt = getSettings().ai.textModels.google
  // Ein Gemini-Modell mit Videoverständnis; die eingestellte Wahl, sonst ein schnelles
  const model = eingestellt && /gemini/i.test(eingestellt) ? eingestellt : 'gemini-3.8-flash'
  const client = new GoogleGenAI({ apiKey: schluessel })
  const antwort = await client.models.generateContent({
    model,
    contents: [{ role: 'user', parts: [{ fileData: { fileUri: url, mimeType: 'video/*' } }, { text: AUFTRAG }] }],
    config: { abortSignal: AbortSignal.timeout(240_000) }
  })
  merkeVerbrauch('google', model, { eingabe: antwort.usageMetadata?.promptTokenCount ?? 0, ausgabe: antwort.usageMetadata?.candidatesTokenCount ?? 0 })
  const protokoll = (antwort.text ?? '').trim()
  return protokoll ? { protokoll } : { fehler: 'Gemini hat zum Video nichts geliefert.' }
}

const SEQUENZEN = [
  'Erstelle ein Sequenzprotokoll dieses Films für eine Lehrkraft. Es ist die Grundlage für Aufgaben – jede Angabe muss stimmen.',
  'Eine Zeile je Szene/Sequenz in der Reihenfolge des Films, beginnend mit der Zeitmarke [m:ss] bzw. [h:mm:ss].',
  'Je Zeile: Ort – beteiligte Figuren (Namen, sobald sie im Film genannt werden): was geschieht, sachlich in 1–2 Sätzen; wichtige Sätze wörtlich in Anführungszeichen.',
  'Erfinde nichts: Namen, die im Film nicht fallen, beschreibst du („ein älterer Mann"); Unklares kennzeichnest du mit (unklar). Keine Deutung, keine Zusammenfassung am Ende.'
].join('\n')

/**
 * Filmdatei für die Szenenliste (24.12.2026, abgestimmt; arbeitsblatt/generation/filmSzenen.ts): die Datei vom PC zu Google
 * hochladen (über den Pfad – Spielfilme sind zu groß für die Oberfläche), Sequenzprotokoll mit Zeitmarken, danach die Datei
 * bei Google sofort löschen.
 */
export async function filmdateiUeberGemini(pfad: string, mime: string, name: string): Promise<{ protokoll: string } | { fehler: string }> {
  if (attrappeAktiv()) return { fehler: 'In der Testumgebung abgeschaltet.' }
  const schluessel = getSecret('google')
  if (!schluessel) return { fehler: 'Kein Google-Schlüssel hinterlegt (Einstellungen → KI).' }
  const eingestellt = getSettings().ai.textModels.google
  const model = eingestellt && /gemini/i.test(eingestellt) ? eingestellt : 'gemini-3.8-flash'
  const client = new GoogleGenAI({ apiKey: schluessel })
  const datei = await client.files.upload({ file: pfad, config: { mimeType: mime, displayName: name.slice(0, 100) } })
  try {
    let f = datei
    const bis = Date.now() + 20 * 60_000
    while (f.state === 'PROCESSING' && Date.now() < bis) {
      await new Promise((ok) => setTimeout(ok, 5000))
      f = await client.files.get({ name: f.name! })
    }
    if (f.state !== 'ACTIVE' || !f.uri) return { fehler: f.state === 'PROCESSING' ? 'Google hat den Film nicht rechtzeitig verarbeitet.' : 'Google konnte den Film nicht verarbeiten.' }
    const antwort = await client.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [createPartFromUri(f.uri, f.mimeType ?? mime), { text: SEQUENZEN }] }],
      config: { abortSignal: AbortSignal.timeout(600_000) }
    })
    merkeVerbrauch('google', model, { eingabe: antwort.usageMetadata?.promptTokenCount ?? 0, ausgabe: antwort.usageMetadata?.candidatesTokenCount ?? 0 })
    const protokoll = (antwort.text ?? '').trim()
    return protokoll ? { protokoll } : { fehler: 'Gemini hat zum Film nichts geliefert.' }
  } finally {
    if (datei.name) await client.files.delete({ name: datei.name }).catch(() => undefined)
  }
}

/**
 * Eigene Videodatei (Upload, NotebookLM) über die Datei-Schnittstelle von Gemini (12.12.2026, Entscheidung der Lehrkraft
 * für das Transkript des Fragenkatalogs): hochladen, warten bis verarbeitet, Inhaltsprotokoll mit Zeitmarken, danach die
 * Datei bei Google gleich wieder löschen (sonst bliebe sie dort 48 Stunden).
 */
export async function dateiInhaltUeberGemini(daten: Uint8Array, mime: string, name: string): Promise<{ protokoll: string } | { fehler: string }> {
  if (attrappeAktiv()) return { fehler: 'In der Testumgebung abgeschaltet.' }
  const schluessel = getSecret('google')
  if (!schluessel) return { fehler: 'Kein Google-Schlüssel hinterlegt (Einstellungen → KI).' }
  const eingestellt = getSettings().ai.textModels.google
  const model = eingestellt && /gemini/i.test(eingestellt) ? eingestellt : 'gemini-3.8-flash'
  const client = new GoogleGenAI({ apiKey: schluessel })
  const datei = await client.files.upload({ file: new Blob([new Uint8Array(daten)], { type: mime }), config: { mimeType: mime, displayName: name.slice(0, 100) } })
  try {
    let f = datei
    const bis = Date.now() + 10 * 60_000
    while (f.state === 'PROCESSING' && Date.now() < bis) {
      await new Promise((ok) => setTimeout(ok, 4000))
      f = await client.files.get({ name: f.name! })
    }
    if (f.state !== 'ACTIVE' || !f.uri) return { fehler: f.state === 'PROCESSING' ? 'Google hat das Video nicht rechtzeitig verarbeitet.' : 'Google konnte das Video nicht verarbeiten.' }
    const antwort = await client.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [createPartFromUri(f.uri, f.mimeType ?? mime), { text: AUFTRAG }] }],
      config: { abortSignal: AbortSignal.timeout(300_000) }
    })
    merkeVerbrauch('google', model, { eingabe: antwort.usageMetadata?.promptTokenCount ?? 0, ausgabe: antwort.usageMetadata?.candidatesTokenCount ?? 0 })
    const protokoll = (antwort.text ?? '').trim()
    return protokoll ? { protokoll } : { fehler: 'Gemini hat zum Video nichts geliefert.' }
  } finally {
    if (datei.name) await client.files.delete({ name: datei.name }).catch(() => undefined)
  }
}
