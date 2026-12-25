import { randomBytes } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { setzeSchluesselFuerTests } from '../src/server/geheim'
import { datenbank, datenbankFuerTests, nutzerAnlegen, nutzerNachId, type NutzerInfo } from '../src/server/datenbank'
import { lerngruppe, lerngruppenVon, mitgliederVon } from '../src/server/onlinetest'
import { gaesteEintragen, vokabelnZuweisen, zeile } from '../src/server/vokabeln'
import { codePruefwert } from '../src/server/feldschutz'
import { testraumTrennen } from '../src/server/wartungTestraumTrennen'

/*
 * 25.12.2026: Ein Gast aus dem Testraum der Lehrkraft wurde beim Eintragen der Klassenliste in einen Kurs einer echten
 * Klasse wegen des gleichen Namens übernommen (mit Code). Zwei Teile:
 *  - Eintragen nimmt gleichnamige Gäste nur noch aus Kursen DERSELBEN Klasse;
 *  - die einmalige Trennung legt für den Testraum ein neues Konto an, das alte bleibt beim Kind der Klasse.
 */
let lk: NutzerInfo
const gruppeAnlegen = (name: string, fach: string, mitglieder: string[] = []): string => {
  lerngruppenVon(lk.id)
  const id = randomBytes(6).toString('hex')
  datenbank()
    .prepare('INSERT INTO lerngruppen (id, lehrkraft_id, name, fach, iserv_gruppe, mitglieder, erstellt) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, lk.id, name, fach, '', JSON.stringify(mitglieder), new Date().toISOString())
  return id
}
const kurs = (gid: string, titel: string): string =>
  vokabelnZuweisen({
    lehrkraftId: lk.id,
    lerngruppeId: gid,
    schueler: [],
    titel,
    sprache: 'en',
    fach: 'Englisch',
    woerter: [{ id: 'w1', term: 'dog', translation: 'Hund' }],
    gaeste: true
  })
const eintragen = (zid: string, namen: string[]): { name: string; zugang: string; nutzerId: string }[] => {
  const r = gaesteEintragen(zeile(zid)!, lk.id, namen)
  if (typeof r === 'string') throw new Error(r)
  return r
}
const gaesteIn = (zid: string): string[] =>
  (datenbank().prepare('SELECT nutzer_id FROM vok_gaeste WHERE zuweisung_id = ?').all(zid) as { nutzer_id: string }[]).map((x) => x.nutzer_id)
const codeZu = (code: string): string[] =>
  (datenbank().prepare('SELECT nutzer_id FROM vok_gaeste WHERE anmelde = ?').all(codePruefwert(code)) as { nutzer_id: string }[]).map((x) => x.nutzer_id)

beforeAll(() => {
  setzeSchluesselFuerTests(randomBytes(32))
  datenbankFuerTests()
  lk = nutzerAnlegen({ benutzer: 'k.trennen', name: 'Kai Trennen', rolle: 'lehrkraft', quelle: 'test' })
})

describe('Eintragen: gleichnamige Gäste nur aus derselben Klasse', () => {
  it('nimmt im Kurs einer anderen Klasse ein NEUES Konto – in derselben Klasse dasselbe', () => {
    const raum = gruppeAnlegen('Probe-Raum', 'Englisch')
    const raumGe = gruppeAnlegen('Probe-Raum', 'Geschichte')
    const klasse = gruppeAnlegen('5z', 'Englisch')
    const a = eintragen(kurs(raum, 'Raum 1'), ['Ola P.'])[0]
    const b = eintragen(kurs(klasse, 'Klasse 1'), ['Ola P.'])[0]
    expect(b.nutzerId).not.toBe(a.nutzerId)
    expect(b.zugang).not.toBe(a.zugang)
    // anderes Fach derselben Klasse: dasselbe Konto, derselbe Code
    const c = eintragen(kurs(raumGe, 'Raum Geschichte'), ['Ola P.'])[0]
    expect(c.nutzerId).toBe(a.nutzerId)
    expect(c.zugang).toBe(a.zugang)
  })

  it('ohne Lerngruppe nie über Kurse hinweg', () => {
    const a = eintragen(kurs('', 'Frei 1'), ['Uli Q.'])[0]
    const b = eintragen(kurs('', 'Frei 2'), ['Uli Q.'])[0]
    expect(b.nutzerId).not.toBe(a.nutzerId)
  })
})

describe('Einmalige Trennung Testraum ↔ Klasse', () => {
  it('neues Konto für alle Fächer des Testraums mit dessen Code und Stand, altes bleibt in der Klasse', () => {
    // Ausgangslage wie im Befund: EIN Gastkonto im Testraum (Englisch) und in der Klasse, mit demselben Code
    const raumEn = gruppeAnlegen('Testraum Z', 'Englisch')
    const raumGe = gruppeAnlegen('Testraum Z', 'Geschichte')
    const raumKurs = kurs(raumEn, 'Raum')
    const gast = eintragen(raumKurs, ['Rea S.'])[0]
    const alt = nutzerNachId(gast.nutzerId)!
    const klasse = gruppeAnlegen('6z', 'Englisch', [alt.benutzer])
    const klassenKurs = kurs(klasse, 'Klasse')
    const z = datenbank().prepare('SELECT wieder, code_v, anmelde FROM vok_gaeste WHERE nutzer_id = ?').get(alt.id) as Record<string, string>
    datenbank()
      .prepare('INSERT INTO vok_gaeste (zuweisung_id, nutzer_id, wieder, code_v, anmelde) VALUES (?, ?, ?, ?, ?)')
      .run(klassenKurs, alt.id, z.wieder, z.code_v, z.anmelde)
    datenbank()
      .prepare('UPDATE lerngruppen SET mitglieder = ? WHERE id = ?')
      .run(JSON.stringify([alt.benutzer]), raumEn)
    const stand = (zid: string, sid: string): void =>
      void datenbank().prepare('INSERT INTO vok_stand (zuweisung_id, schueler_id, daten, aktualisiert) VALUES (?, ?, ?, ?)').run(zid, sid, '{}', Date.now())
    stand(raumKurs, alt.id)
    stand(klassenKurs, alt.id)
    expect(codeZu(gast.zugang).sort()).toEqual([alt.id, alt.id])

    const { neuId } = testraumTrennen(datenbank(), { gastId: alt.id, gruppen: [raumEn, raumGe] })
    expect(neuId).toBeTruthy()
    const neu = nutzerNachId(neuId!)!
    expect(neu.name).toBe('Rea S.')
    expect(neu.quelle).toBe('gast')
    // Testraum: in beiden Fächern das neue Konto, das alte nicht mehr
    for (const g of [raumEn, raumGe]) {
      const m = mitgliederVon(lerngruppe(g)!).map((n) => n.id)
      expect(m).toContain(neu.id)
      expect(m).not.toContain(alt.id)
    }
    // Klasse unverändert beim alten Konto
    expect(mitgliederVon(lerngruppe(klasse)!).map((n) => n.id)).toEqual([alt.id])
    // Code: der bisherige führt nur noch in den Testraum (neues Konto), die Klasse hat einen neuen
    expect(codeZu(gast.zugang)).toEqual([neu.id])
    expect(gaesteIn(raumKurs)).toEqual([neu.id])
    expect(gaesteIn(klassenKurs)).toEqual([alt.id])
    // Lernstand: Testraum zieht mit, Klasse bleibt
    const standVon = (zid: string): string[] =>
      (datenbank().prepare('SELECT schueler_id FROM vok_stand WHERE zuweisung_id = ?').all(zid) as { schueler_id: string }[]).map((x) => x.schueler_id)
    expect(standVon(raumKurs)).toEqual([neu.id])
    expect(standVon(klassenKurs)).toEqual([alt.id])
  })

  it('ändert nichts, wenn das Konto fehlt', () => {
    expect(testraumTrennen(datenbank(), { gastId: 'gibtsnicht', gruppen: ['x'] }).neuId).toBeUndefined()
  })
})
