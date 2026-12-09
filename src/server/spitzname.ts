/**
 * Gäste mit Spitzname trotz IServ (03.12.2026, Wunsch der Lehrkraft; Entscheidungen abgestimmt):
 *  - Gilt für alle Code-Links (Aufgabe /s/f, Arbeitsblatt /s/w, Onlinetest /s/t, Reihe /s/rq, Vokabeln /s/vt,
 *    Grammatik /s/gt) – aber nur, wenn die Lehrkraft bei der Freigabe den eigenen Haken „Auch ohne Konto
 *    (Spitzname)" setzt. Ohne IServ bleibt alles wie bisher (Vorname + Anfangsbuchstabe).
 *  - Eintrittsseite mit zwei Wegen: „Mit IServ anmelden" oder „Ohne Konto – Spitzname".
 *  - Rückkehr: Das Gerät bleibt angemeldet (Sitzung); dazu ein persönlicher Rückkehrcode zum Aufschreiben
 *    (8 Zeichen ohne Verwechsler), mit dem der Gast auf einem anderen Gerät weitermacht.
 *
 * Spitznamen-Gäste tragen den Benutzernamen `gast-s-…` – so erkennt die Konto-Verknüpfung (kontoVerknuepfung.ts)
 * sie und ordnet sie nie über den Namen einem IServ-Konto zu.
 */
import { randomBytes } from 'node:crypto'
import { datenbank, nutzerAnlegen, nutzerNachId, protokolliereServer, sitzungAnlegen, SITZUNG_MS, type NutzerInfo } from './datenbank'
import { codePruefwert } from './feldschutz'
import { json, setzeSitzungsCookie, type Anfrage } from './http'
import { GAST_BREMSE_MELDUNG, gastBremse } from './bremse'
import { registerVergessen } from './namensschutz'
import { iservBereit } from './anmeldung'

let bereit = false
function db(): ReturnType<typeof datenbank> {
  const d = datenbank()
  if (!bereit) {
    d.exec(`CREATE TABLE IF NOT EXISTS gast_rueckkehr (
      nutzer_id TEXT PRIMARY KEY REFERENCES nutzer(id) ON DELETE CASCADE,
      pruef TEXT NOT NULL UNIQUE,
      erstellt INTEGER NOT NULL
    )`)
    bereit = true
  }
  return d
}

/** Spitzname: 2–20 Zeichen, Buchstaben/Ziffern/Leerzeichen/-/_/., mindestens ein Buchstabe */
export function spitzname(roh: unknown): string | null {
  const s = String(roh ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
  if (s.length < 2 || s.length > 20) return null
  if (!/^[\p{L}\p{N} ._-]+$/u.test(s) || !/\p{L}/u.test(s)) return null
  return s
}
export const SPITZNAME_FEHLER = 'Bitte einen Spitznamen mit 2 bis 20 Zeichen eingeben (Buchstaben, Ziffern, Leerzeichen, - und _).'

export const istSpitznameGast = (n: Pick<NutzerInfo, 'benutzer' | 'quelle'>): boolean => n.quelle === 'gast' && n.benutzer.startsWith('gast-s-')

/** Darf diese Freigabe Spitznamen-Gäste aufnehmen? Nur mit IServ – ohne IServ gilt der Namensbeitritt wie bisher. */
export const spitznamenAn = (haken: unknown): boolean => iservBereit() && Boolean(haken)

/** Rückkehrcode: 8 Zeichen ohne Verwechsler, angezeigt als „ABCD-EFGH" */
const ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const rueckkehrAnzeige = (c: string): string => `${c.slice(0, 4)}-${c.slice(4)}`
function neuerRueckkehrcode(nutzerId: string): string {
  for (;;) {
    const c = Array.from(randomBytes(8), (b) => ZEICHEN[b % ZEICHEN.length]).join('')
    const p = codePruefwert(c)
    if (db().prepare('SELECT 1 FROM gast_rueckkehr WHERE pruef = ?').get(p)) continue
    db().prepare('INSERT OR REPLACE INTO gast_rueckkehr (nutzer_id, pruef, erstellt) VALUES (?, ?, ?)').run(nutzerId, p, Date.now())
    return c
  }
}

/**
 * Spitznamen-Gast anlegen und anmelden. `belegt`: Namen der Gäste dieser Freigabe (für „gibt es schon"),
 * `eintragen`: Gast in die Freigabe aufnehmen. Antwortet selbst; Rückgabe true = beantwortet.
 */
export function spitznameBeitritt(
  k: Anfrage,
  roh: unknown,
  o: { belegt: string[]; max: number; eintragen: (gastId: string) => void; bereich: string; antwort?: Record<string, unknown>; dauerMs?: number }
): true {
  const { req, res } = k
  const name = spitzname(roh)
  if (!name) return (json(res, 400, { fehler: SPITZNAME_FEHLER, spitzname: true }), true)
  if (o.belegt.some((b) => b.toLowerCase() === name.toLowerCase()))
    return (json(res, 409, { fehler: `Den Spitznamen „${name}“ gibt es hier schon. Bitte einen anderen wählen.` }), true)
  if (o.belegt.length >= o.max) return (json(res, 429, { fehler: 'Hier sind schon zu viele Gäste angemeldet.' }), true)
  if (!gastBremse(k.ip)) return (json(res, 429, { fehler: GAST_BREMSE_MELDUNG }), true)
  const gast = nutzerAnlegen({ benutzer: `gast-s-${randomBytes(6).toString('hex')}`, name, rolle: 'schueler', quelle: 'gast' })
  registerVergessen()
  o.eintragen(gast.id)
  const code = neuerRueckkehrcode(gast.id)
  const dauer = o.dauerMs ?? SITZUNG_MS.schueler
  const neu = sitzungAnlegen(gast.id, 'schueler', dauer)
  setzeSitzungsCookie(res, neu.cookie, dauer, Boolean((req.socket as { encrypted?: boolean }).encrypted))
  protokolliereServer(o.bereich, 'Beitritt mit Spitzname (ohne Konto)', gast.id)
  return (json(res, 200, { ok: true, name, rueckkehr: rueckkehrAnzeige(code), ...(o.antwort ?? {}) }), true)
}

/** Rückkehrcode eines Spitznamen-Gasts (für die Anzeige „Dein Rückkehrcode") – nur neu vergeben möglich, gespeichert ist nur der Prüfwert */
export function rueckkehrNeu(nutzerId: string): string {
  return rueckkehrAnzeige(neuerRueckkehrcode(nutzerId))
}

/**
 * Prüfer je Code-Art: Erlaubt dieser Code Spitznamen-Gäste? http.ts liefert damit die Eintrittsseite auch ohne
 * Anmeldung aus, wenn IServ eingerichtet ist (sonst ginge es sofort zur IServ-Anmeldung).
 */
const pruefer = new Map<string, (code: string) => boolean>()
export function spitznamenPruefer(art: 't' | 'f' | 'w' | 'rq' | 'vt' | 'gt', f: (code: string) => boolean): void {
  pruefer.set(art, f)
}
export function codeMitSpitzname(pfad: string): boolean {
  const m = /^\/s\/(t|f|w|rq|vt|gt)\/([A-Za-z0-9]{4,12})\/?$/.exec(pfad)
  if (!m) return false
  try {
    return Boolean(pruefer.get(m[1])?.(m[2].toUpperCase()))
  } catch {
    return false
  }
}

/** POST /s/api/rueckkehr {code} – meldet den Spitznamen-Gast auf diesem Gerät wieder an */
/**
 * Haken nachträglich (09.12.2026, offener Punkt aus 0.4.371): Jede Freigabe-Art meldet, wie sich der Haken einer
 * Freigabe (per Code) lesen und setzen lässt – nur für die Lehrkraft, der sie gehört. Die Oberfläche zeigt ihn bei jedem
 * QR-Code einer bestehenden Freigabe (Zugang in OnlinetestModule.tsx).
 */
type SpitznamenArt = 't' | 'f' | 'w' | 'rq' | 'vt' | 'gt'
interface SpitznamenZugriff {
  /** Haken der Freigabe; null = gibt es nicht bzw. gehört einer anderen Lehrkraft */
  lesen: (code: string, lehrkraftId: string) => boolean | null
  setzen: (code: string, lehrkraftId: string, an: boolean) => boolean
}
const zugriffe = new Map<string, SpitznamenZugriff>()
export function spitznamenZugriff(art: SpitznamenArt, z: SpitznamenZugriff): void {
  zugriffe.set(art, z)
}
/** Für Tabellen mit Spalten code, lehrkraft_id, spitznamen (alle außer Onlinetest) */
export function spitznamenSpalte(tabelle: string): SpitznamenZugriff {
  return {
    lesen: (code, lk) => {
      const z = datenbank().prepare(`SELECT spitznamen FROM ${tabelle} WHERE code = ? AND code != '' AND lehrkraft_id = ?`).get(code, lk) as
        | { spitznamen: number }
        | undefined
      return z ? Boolean(z.spitznamen) : null
    },
    setzen: (code, lk, an) =>
      Number(datenbank().prepare(`UPDATE ${tabelle} SET spitznamen = ? WHERE code = ? AND code != '' AND lehrkraft_id = ?`).run(an ? 1 : 0, code, lk).changes) > 0
  }
}

/** GET /server/spitznamen?art=w&code=ABCD → { an }; POST {art, code, an} → { an } */
export async function spitznamenRoute(k: Anfrage): Promise<boolean> {
  const { url, req, res, sitzung } = k
  if (url.pathname !== '/server/spitznamen') return false
  if (!sitzung || sitzung.nutzer.rolle === 'schueler') return (json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true)
  const lk = sitzung.nutzer.id
  if (req.method === 'GET') {
    const z = zugriffe.get(url.searchParams.get('art') ?? '')
    const an = z?.lesen(String(url.searchParams.get('code') ?? '').toUpperCase(), lk)
    return (json(res, an == null ? 404 : 200, an == null ? { fehler: 'Freigabe nicht gefunden.' } : { an, iserv: iservBereit() }), true)
  }
  if (req.method !== 'POST') return (json(res, 405, { fehler: 'Nicht erlaubt.' }), true)
  if (typeof req.headers['x-schulapps-token'] !== 'string') return (json(res, 403, { fehler: 'Nur aus der App.' }), true)
  const k0 = ((await k.koerper()) ?? {}) as Record<string, unknown>
  const z = zugriffe.get(String(k0.art ?? ''))
  const code = String(k0.code ?? '').toUpperCase()
  if (!z || !/^[A-Z0-9]{4,12}$/.test(code) || !z.setzen(code, lk, k0.an === true)) return (json(res, 404, { fehler: 'Freigabe nicht gefunden.' }), true)
  protokolliereServer('gaeste', `Spitznamen-Gäste ${k0.an === true ? 'erlaubt' : 'nicht mehr erlaubt'} (/s/${String(k0.art)})`, lk)
  return (json(res, 200, { an: k0.an === true }), true)
}

export async function rueckkehrRoute(k: Anfrage): Promise<boolean> {
  const { url, req, res } = k
  if (req.method !== 'POST' || url.pathname !== '/s/api/rueckkehr') return false
  if (typeof req.headers['x-schulapps-token'] !== 'string') return (json(res, 403, { fehler: 'Nur aus der App.' }), true)
  const k0 = (await k.koerper()) as Record<string, unknown>
  const roh = String(k0.code ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  const z =
    roh.length === 8 ? (db().prepare('SELECT nutzer_id FROM gast_rueckkehr WHERE pruef = ?').get(codePruefwert(roh)) as { nutzer_id: string } | undefined) : undefined
  const n = z ? nutzerNachId(z.nutzer_id) : null
  if (!n || n.gesperrt || !istSpitznameGast(n)) return (json(res, 404, { fehler: 'Diesen Rückkehrcode gibt es nicht. Bitte genau prüfen.' }), true)
  const neu = sitzungAnlegen(n.id, 'schueler')
  setzeSitzungsCookie(res, neu.cookie, SITZUNG_MS.schueler, Boolean((req.socket as { encrypted?: boolean }).encrypted))
  protokolliereServer('gaeste', 'Rückkehr mit persönlichem Code', n.id)
  return (json(res, 200, { ok: true, name: n.name }), true)
}
