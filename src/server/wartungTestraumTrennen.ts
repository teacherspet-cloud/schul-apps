/**
 * Gastkonto eines Testraums von einem gleichnamigen Kind einer echten Klasse trennen (25.12.2026, Wunsch der Lehrkraft:
 * „erstell für den Testraum einen neuen Account mit demselben Namen. Dieser soll das übernehmen, was im Testraum gemacht
 * wurde. Das Kind aus der Klasse ist unabhängig vom Testraum!").
 *
 * Befund: Die Lehrkraft hatte im Testraum einen Gast angelegt. Beim Eintragen der Klassenliste in einen Kurs der echten
 * Klasse nahm die App wegen des gleichen Namens DIESES Gastkonto (gaesteEintragen, bis 0.4.464 über alle Kurse der
 * Lehrkraft), mit demselben Code; später wurde es über den Namen mit dem IServ-Konto des Kindes verbunden (bis 0.4.462).
 * Seitdem arbeitete das Kind aus der Klasse in diesem Konto – Lernstände, Abgaben und Medaillen sind seine.
 *
 * Die Trennung: Das alte Konto bleibt beim Kind der Klasse (IServ-Verbindung, Klasse, alles Erarbeitete dort). Für den
 * Testraum entsteht ein NEUES Gastkonto mit demselben Namen; es übernimmt die Mitgliedschaft in allen Fächern des
 * Testraums, den Code der Testraum-Kurse (der bisherige Code gilt also im Testraum weiter) und alles, was zu Kursen,
 * Grammatiktrainings und Blättern des Testraums gehört. Die Kurse der Klasse bekommen für das alte Konto einen neuen
 * Code, damit der alte Code nur noch in den Testraum führt.
 *
 * Ausgewählt wird über die Kennungen (keine Namen im Programm). Fehlt etwas, bleibt alles, wie es ist.
 */
import type { DatabaseSync } from 'node:sqlite'
import { randomBytes } from 'node:crypto'
import { neueNutzerId, protokolliereServer } from './datenbank'
import { codePruefwert } from './feldschutz'

export interface Trennung {
  /** Das bisher gemeinsame Gastkonto (bleibt beim Kind der Klasse) */
  gastId: string
  /** Lerngruppen (Fächer) des Testraums */
  gruppen: string[]
}

/** Der Fall vom 25.12.2026 (Kennungen aus der Datenbank, nur lesend ermittelt) */
export const TESTRAUM: Trennung = { gastId: 'b23bffb0d5194a6b8d10', gruppen: ['b664ff15fdb1eae224f6', '40d8e8cec77982783c1d'] }

const ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const tabelleDa = (d: DatabaseSync, t: string): boolean => Boolean(d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t))
const liste = (roh: unknown): string[] => {
  try {
    const x = JSON.parse(String(roh || '[]')) as unknown
    return Array.isArray(x) ? x.map(String) : []
  } catch {
    return []
  }
}
function neuerCode(d: DatabaseSync): string {
  for (;;) {
    const c = Array.from(randomBytes(8), (b) => ZEICHEN[b % ZEICHEN.length]).join('')
    if (!d.prepare('SELECT 1 FROM vok_gaeste WHERE anmelde = ?').get(codePruefwert(c))) return c
  }
}

/** Trennen; Ergebnis: Satz fürs Protokoll (ohne Namen) und die neue Kennung */
export function testraumTrennen(d: DatabaseSync, t: Trennung = TESTRAUM): { satz: string; neuId?: string } {
  if (!tabelleDa(d, 'nutzer') || !tabelleDa(d, 'lerngruppen')) return { satz: 'keine Daten – nichts geändert' }
  const alt = d.prepare('SELECT * FROM nutzer WHERE id = ?').get(t.gastId) as { id: string; benutzer: string; name: string; quelle: string } | undefined
  if (!alt || alt.quelle !== 'gast') return { satz: 'Gastkonto nicht gefunden – nichts geändert' }
  const gruppen = t.gruppen
    .map((id) => d.prepare('SELECT id, mitglieder FROM lerngruppen WHERE id = ?').get(id) as { id: string; mitglieder: string } | undefined)
    .filter((g): g is { id: string; mitglieder: string } => Boolean(g))
  if (!gruppen.length) return { satz: 'Testraum nicht gefunden – nichts geändert' }
  const ids = new Set(gruppen.map((g) => g.id))

  // Neues Gastkonto mit demselben Namen (wie nutzerAnlegen, über den geschützten Zugang)
  const neuId = neueNutzerId()
  const benutzer = `gast-${randomBytes(6).toString('hex')}`
  d.prepare(
    'INSERT INTO nutzer (id, benutzer, benutzer_v, name, rolle, quelle, passwort_hash, gruppen, erstellt, passwort_wechseln) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(neuId, benutzer, benutzer, alt.name, 'schueler', 'gast', null, '[]', new Date().toISOString(), 0)

  // Alle Fächer des Testraums: das neue Konto statt des alten
  const altKlein = String(alt.benutzer ?? '').toLowerCase()
  for (const g of gruppen) {
    const m = liste(g.mitglieder).filter((b) => b.toLowerCase() !== altKlein)
    d.prepare('UPDATE lerngruppen SET mitglieder = ? WHERE id = ?').run(JSON.stringify([...m, benutzer]), g.id)
  }
  const zaehler: string[] = []
  const umziehen = (sql: string, ...args: (string | number)[]): number => Number(d.prepare(sql).run(...args).changes ?? 0)
  if (tabelleDa(d, 'lerngruppen_bestaetigt'))
    for (const g of gruppen) umziehen('UPDATE OR IGNORE lerngruppen_bestaetigt SET nutzer_id = ? WHERE nutzer_id = ? AND lerngruppe_id = ?', neuId, alt.id, g.id)

  // Kurse und Grammatiktrainings des Testraums: Code und Lernstand ziehen mit
  for (const [gaeste, kurse, stand] of [
    ['vok_gaeste', 'vok_zuweisungen', 'vok_stand'],
    ['gram_gaeste', 'gram_zuweisungen', 'gram_stand']
  ] as const) {
    if (!tabelleDa(d, gaeste) || !tabelleDa(d, kurse)) continue
    const hier = (d.prepare(`SELECT id, lerngruppe_id FROM ${kurse}`).all() as { id: string; lerngruppe_id: string }[]).filter((k) => ids.has(k.lerngruppe_id))
    let n = 0
    for (const k of hier) {
      n += umziehen(`UPDATE ${gaeste} SET nutzer_id = ? WHERE nutzer_id = ? AND zuweisung_id = ?`, neuId, alt.id, k.id)
      if (tabelleDa(d, stand)) umziehen(`UPDATE OR IGNORE ${stand} SET schueler_id = ? WHERE schueler_id = ? AND zuweisung_id = ?`, neuId, alt.id, k.id)
    }
    zaehler.push(`${n} ${gaeste === 'vok_gaeste' ? 'Vokabelkurse' : 'Grammatiktrainings'}`)
  }
  // Blätter des Testraums
  if (tabelleDa(d, 'blatt_abgaben') && tabelleDa(d, 'blatt_freigaben')) {
    let n = 0
    for (const f of (d.prepare('SELECT id, lerngruppe_id FROM blatt_freigaben').all() as { id: string; lerngruppe_id: string }[]).filter((f) => ids.has(f.lerngruppe_id)))
      n += umziehen('UPDATE OR IGNORE blatt_abgaben SET schueler_id = ? WHERE schueler_id = ? AND freigabe_id = ?', neuId, alt.id, f.id)
    zaehler.push(`${n} Blätter`)
  }
  // Kurse außerhalb des Testraums: neuer Code für das alte Konto, der bisherige führt nur noch in den Testraum
  if (tabelleDa(d, 'vok_gaeste') && d.prepare("SELECT 1 FROM vok_gaeste WHERE nutzer_id = ? AND anmelde != ''").get(alt.id)) {
    const c = neuerCode(d)
    d.prepare("UPDATE vok_gaeste SET wieder = ?, code_v = ?, anmelde = ? WHERE nutzer_id = ? AND anmelde != ''").run(codePruefwert(c), c, codePruefwert(c), alt.id)
  }
  const satz = `Testraum getrennt: neues Gastkonto in ${gruppen.length} Fächern, ${zaehler.join(', ')} übernommen`
  protokolliereServer('wartung', satz, neuId)
  return { satz, neuId }
}

/** Eintrag für die Liste der einmaligen Aufgaben (wartung.ts) */
export const TESTRAUM_TRENNEN: [string, (d: DatabaseSync) => string] = ['testraum-gast-trennen-2026-12-25', (d) => testraumTrennen(d).satz]
