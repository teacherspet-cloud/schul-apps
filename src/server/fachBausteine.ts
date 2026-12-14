/**
 * Bausteine der Fachschaft (14.12.2026, „Eigener Baustein mit KI …" Etappe 3, abgestimmt): Lehrkräfte teilen Vorlagen aus
 * „Meine Bausteine" – sofort sichtbar für alle Lehrkräfte (gefiltert nach Fach in der Oberfläche), mit Namen. Entfernen dürfen
 * Besitzer, Admins und die Fachobleute des Fachs; empfehlen dürfen Admins und Fachobleute (wie die Kommentarbank).
 *
 *   GET  /server/fach-bausteine?fach=mathematik   → { bausteine: FachBaustein[], darf: boolean }   (ohne fach: alle)
 *   POST /server/fach-bausteine/teilen {vorlage}   → { id }   Fach der Vorlage ist Pflicht
 *   POST /server/fach-bausteine/entfernen {id}
 *   POST /server/fach-bausteine/empfehlen {id, an}
 */
import { randomBytes } from 'node:crypto'
import { fachVon } from '@shared/faecher'
import { vorlageBereinigt, type FachBaustein } from '@shared/bausteinVorlagen'
import { datenbank, protokolliereServer } from './datenbank'
import { fachobmannFaecher } from './fachobleute'
import { json, type Anfrage } from './http'

/** Inhalt (daten) und Name (von) liegen verschlüsselt – zentral über feldschutz.ts SENSIBEL `fach_bausteine` */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS fach_bausteine (
  id TEXT PRIMARY KEY,
  fach TEXT NOT NULL,
  besitzer_id TEXT NOT NULL,
  von TEXT NOT NULL DEFAULT '',
  daten TEXT NOT NULL,
  empfohlen INTEGER NOT NULL DEFAULT 0,
  geteilt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS fach_bausteine_fach ON fach_bausteine(fach);`

/** Höchstens so viele geteilte Bausteine je Fach */
export const FACH_MAX = 300

let bereit = false
const db = () => {
  const d = datenbank()
  if (!bereit) {
    d.exec(SCHEMA)
    bereit = true
  }
  return d
}

const darfPflegen = (rolle: string, nutzerId: string, fach: string): boolean => rolle === 'admin' || fachobmannFaecher(nutzerId).includes(fach)

export function fachBausteine(fach: string | null, ichId: string): FachBaustein[] {
  const zeilen = (
    fach
      ? db().prepare('SELECT * FROM fach_bausteine WHERE fach = ? ORDER BY empfohlen DESC, geteilt DESC').all(fach)
      : db().prepare('SELECT * FROM fach_bausteine ORDER BY empfohlen DESC, geteilt DESC').all()
  ) as Record<string, unknown>[]
  const out: FachBaustein[] = []
  for (const z of zeilen) {
    let roh: unknown
    try {
      roh = JSON.parse(String(z.daten))
    } catch {
      continue
    }
    const v = vorlageBereinigt({ ...(roh as object), id: z.id }, String(z.geteilt))
    if (v) out.push({ ...v, fach: String(z.fach), von: String(z.von), eigene: z.besitzer_id === ichId, empfohlen: Boolean(z.empfohlen) })
  }
  return out
}

export function fachBausteineRoute(): (k: Anfrage) => Promise<boolean> {
  return async (k) => {
    const { url, req, res, sitzung } = k
    if (!url.pathname.startsWith('/server/fach-bausteine')) return false
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    const ich = sitzung.nutzer
    if (ich.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
    if (url.pathname === '/server/fach-bausteine' && req.method === 'GET') {
      const fach = url.searchParams.get('fach')
      if (fach && !fachVon(fach)) return json(res, 400, { fehler: 'Unbekanntes Fach.' }), true
      return json(res, 200, { bausteine: fachBausteine(fach, ich.id), darf: fach ? darfPflegen(ich.rolle, ich.id, fach) : ich.rolle === 'admin' }), true
    }
    if (req.method !== 'POST') return json(res, 405, { fehler: 'Nicht erlaubt.' }), true
    if (typeof req.headers['x-schulapps-token'] !== 'string') return json(res, 403, { fehler: 'Nur aus der App.' }), true
    const k0 = ((await k.koerper()) ?? {}) as Record<string, unknown>

    if (url.pathname === '/server/fach-bausteine/teilen') {
      const id = randomBytes(9).toString('base64url')
      const v = vorlageBereinigt({ ...((k0.vorlage ?? {}) as object), id })
      if (!v) return json(res, 400, { fehler: 'Der Baustein ist leer oder zu groß.' }), true
      if (!v.fach || !fachVon(v.fach)) return json(res, 400, { fehler: 'Für die Fachschaft wird ein Fach gebraucht.' }), true
      const anzahl = (db().prepare('SELECT COUNT(*) AS n FROM fach_bausteine WHERE fach = ?').get(v.fach) as { n: number }).n
      if (anzahl >= FACH_MAX) return json(res, 409, { fehler: 'Die Fachschaft hat schon sehr viele Bausteine – bitte zuerst aufräumen.' }), true
      db()
        .prepare('INSERT INTO fach_bausteine (id, fach, besitzer_id, von, daten, empfohlen, geteilt) VALUES (?, ?, ?, ?, ?, 0, ?)')
        .run(id, v.fach, ich.id, ich.name || ich.benutzer, JSON.stringify(v), new Date().toISOString())
      protokolliereServer('verwaltung', `Baustein „${v.titel}" mit der Fachschaft ${fachVon(v.fach)?.label ?? v.fach} geteilt`, ich.id)
      return json(res, 200, { id }), true
    }

    const id = String(k0.id ?? '')
    const z = db().prepare('SELECT fach, besitzer_id FROM fach_bausteine WHERE id = ?').get(id) as { fach: string; besitzer_id: string } | undefined
    if (!z) return json(res, 404, { fehler: 'Baustein nicht gefunden.' }), true
    if (url.pathname === '/server/fach-bausteine/entfernen') {
      if (z.besitzer_id !== ich.id && !darfPflegen(ich.rolle, ich.id, z.fach))
        return json(res, 403, { fehler: 'Nur eigene Bausteine – oder als Fachobfrau/-mann.' }), true
      db().prepare('DELETE FROM fach_bausteine WHERE id = ?').run(id)
      protokolliereServer('verwaltung', `Geteilten Baustein aus der Fachschaft ${fachVon(z.fach)?.label ?? z.fach} entfernt`, ich.id)
      return json(res, 200, { ok: true }), true
    }
    if (url.pathname === '/server/fach-bausteine/empfehlen') {
      if (!darfPflegen(ich.rolle, ich.id, z.fach)) return json(res, 403, { fehler: 'Nur Admins und die Fachobleute des Fachs.' }), true
      db()
        .prepare('UPDATE fach_bausteine SET empfohlen = ? WHERE id = ?')
        .run(k0.an === false ? 0 : 1, id)
      return json(res, 200, { ok: true }), true
    }
    return json(res, 404, { fehler: 'Unbekannt.' }), true
  }
}
