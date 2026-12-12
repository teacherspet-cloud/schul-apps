/**
 * Transkript von selbst (12.12.2026, abgestimmt mit der Lehrkraft): Sobald ein Lernvideo einen Link bzw. eine Videodatei
 * bekommt, holt der Dienst im Hintergrund den Text für den KI-Fragenkatalog –
 *  - YouTube und Mediatheken: erst die Untertitel (wörtlich, kostenlos), ohne Untertitel sieht Gemini das Video an
 *    (sources/video.ts, `ladeVideo`);
 *  - eigene Dateien (Upload, NotebookLM): Gemini über die Datei-Schnittstelle, je Teil (sources/videoKi.ts).
 * Erklärfilme brauchen keins: Drehbuch und Zeitmarken liegen schon vor. Ergebnis in `transkriptAuto` (gehört dem Dienst;
 * Speichern aus dem Editor lässt es unverändert). Ein eingefügtes Transkript der Lehrkraft geht im Katalog vor.
 *
 * Auf dem Server läuft der Auftrag im Kontext der anfragenden Lehrkraft weiter (AsyncLocalStorage trägt sich in die
 * Promise-Kette), also mit ihrem Google-Schlüssel und in ihrem Ordner.
 */
import { teileVon, transkriptFuer, type Lernvideo, type TranskriptAuftrag } from '@shared/lernvideo'
import { attrappeAktiv } from '../ai/attrappe'
import { ladeVideo, youtubeId } from '../sources/video'
import { mediathekVon } from '../sources/mediathek'
import { dateiInhaltUeberGemini } from '../sources/videoKi'
import { dateiLesen, lernvideoHolen, lernvideoSpeichern } from '../storage/lernvideos'

/** Läuft ein Auftrag länger, gilt er als abgebrochen (z. B. Neustart des Servers) */
const HAENGT_MS = 20 * 60_000
const laufend = new Set<string>()

/** Gibt es für diesen Inhalt etwas zu holen? (Links nur YouTube und Mediatheken) */
function geeignet(v: Lernvideo): boolean {
  if (v.art === 'link') {
    const u = v.link?.url?.trim() ?? ''
    return Boolean(u && (youtubeId(u) || mediathekVon(u)))
  }
  return v.art === 'datei' && teileVon(v).length > 0
}

function setzen(id: string, a: TranskriptAuftrag): Lernvideo | null {
  // Frisch lesen und sofort schreiben (ohne await dazwischen) – Änderungen aus dem Editor gehen nicht verloren
  const v = lernvideoHolen(id)
  if (!v) return null
  // Inzwischen anderer Inhalt: altes Ergebnis nicht mehr eintragen
  if (transkriptFuer(v) !== a.fuer) return v
  return lernvideoSpeichern({ ...v, transkriptAuto: a }, true)
}

/**
 * Nach dem Speichern aufgerufen: startet den Auftrag, wenn sich der Inhalt geändert hat (oder `neu` verlangt ist) –
 * und gibt das Video mit Stand „läuft“ zurück. Sonst das Video unverändert.
 */
export function transkriptPruefen(v: Lernvideo, neu = false): Lernvideo {
  if (v.geloescht || !geeignet(v)) return v
  const fuer = transkriptFuer(v)
  const a = v.transkriptAuto
  const haengt = a?.status === 'laeuft' && Date.now() - Date.parse(a.zeit) > HAENGT_MS
  if (!neu && a && a.fuer === fuer && (a.status !== 'laeuft' || !haengt)) return v
  const schluessel = `${v.id}|${fuer}`
  if (laufend.has(schluessel)) return v
  laufend.add(schluessel)
  const start = setzen(v.id, { status: 'laeuft', fuer, zeit: new Date().toISOString() }) ?? v
  void holen(start)
    .then(
      (r) => setzen(v.id, { ...r, fuer, zeit: new Date().toISOString() }),
      (e) => setzen(v.id, { status: 'fehler', fuer, fehler: e instanceof Error ? e.message : String(e), zeit: new Date().toISOString() })
    )
    .finally(() => laufend.delete(schluessel))
  return start
}

/** „Neu holen“ aus dem Editor */
export function transkriptNeu(id: string): Lernvideo {
  const v = lernvideoHolen(id)
  if (!v) throw new Error('Lernvideo wurde nicht gefunden.')
  if (!geeignet(v)) throw new Error('Für dieses Video gibt es nichts zu holen – nur YouTube, Mediatheken und eigene Videodateien.')
  return transkriptPruefen(v, true)
}

type Ergebnis = Pick<TranskriptAuftrag, 'status' | 'quelle' | 'text' | 'fehler'>

async function holen(v: Lernvideo): Promise<Ergebnis> {
  if (attrappeAktiv() && v.art === 'link') return attrappe(v)
  if (v.art === 'link') {
    const q = await ladeVideo(v.link!.url)
    if (!q.transkript) return { status: 'fehler', fehler: q.fehler ?? 'Kein Transkript gefunden.' }
    return { status: 'fertig', quelle: q.inhaltQuelle === 'ki' ? 'ki' : q.automatisch ? 'auto-untertitel' : 'untertitel', text: q.transkript.slice(0, 120_000) }
  }
  const teile = teileVon(v)
  const stuecke: string[] = []
  for (const [i, t] of teile.entries()) {
    const daten = dateiLesen(t.fileName)
    if (!daten) return { status: 'fehler', fehler: `Die Datei von Teil ${i + 1} wurde nicht gefunden.` }
    const r = attrappeAktiv() ? { protokoll: (await attrappe(v)).text! } : await dateiInhaltUeberGemini(daten, t.mime || 'video/mp4', t.titel || v.titel)
    if ('fehler' in r) return { status: 'fehler', fehler: teile.length > 1 ? `Teil ${i + 1}: ${r.fehler}` : r.fehler }
    stuecke.push(teile.length > 1 ? `=== Teil ${i + 1}: ${t.titel} (Zeitangaben ab Beginn dieses Teils) ===\n${r.protokoll}` : r.protokoll)
  }
  return { status: 'fertig', quelle: 'ki', text: stuecke.join('\n\n').slice(0, 120_000) }
}

/** Oberflächentests: nie ins Netz, fester Text mit Zeitmarken */
async function attrappe(v: Lernvideo): Promise<Ergebnis> {
  await new Promise((ok) => setTimeout(ok, 1500))
  const text = ['[0:01] Heute geht es um das simple past.', '[0:40] Regelmäßige Verben bekommen die Endung -ed.', '[2:00] Unregelmäßige Verben lernt man auswendig.', '[3:30] Zum Schluss: Übung macht den Meister.'].join('\n')
  return v.art === 'link' ? { status: 'fertig', quelle: 'untertitel', text } : { status: 'fertig', quelle: 'ki', text }
}
