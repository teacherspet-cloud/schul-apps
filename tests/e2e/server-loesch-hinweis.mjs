// „Zur Löschung vorgesehen" in „Meine Klassen" (22.12.2026): Die Lehrkraft sieht vorgemerkte Lernende ihrer Lerngruppen in
// der Übersicht (aufklappbar) und im Reiter „Lernende" der Klasse und kann die Löschung aufschieben.
// Die Vormerkung entsteht sonst nur über den IServ-Abgleich – der Test trägt sie direkt in die Datenbank des LOKALEN
// Testservers ein (node:sqlite), daher: nur gegen einen lokalen Testserver mit bekanntem Datenordner laufen lassen.
// Aufruf: node tests/e2e/server-loesch-hinweis.mjs <Ausgabeordner> <Datenordner des Testservers> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { DatabaseSync } from 'node:sqlite'

const out = resolve(process.argv[2] ?? 'test-results/server-loesch-hinweis')
const DATEN = process.argv[3]
if (!DATEN) throw new Error('Datenordner des lokalen Testservers angeben')
const A = process.argv[4] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[5] ?? 't.kornahrens', passwort: process.argv[6] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const N = Date.now() % 676
const K = `7${String.fromCharCode(97 + (N % 26))}${String.fromCharCode(97 + Math.floor(N / 26))}`
const da = (l, ms = 15000) =>
  l.waitFor({ timeout: ms }).then(
    () => true,
    () => false
  )

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
const db = new DatabaseSync(join(DATEN, 'schulapps.db'))
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (
    await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Lea Löschen' } })
  ).json()
  zuLoeschen.push(lehrer.id)
  const liste = await (
    await verwaltung.request.post(`${A}/server/verwaltung/klassenliste`, { headers: KOPF, data: { klasse: K, namen: 'Mia Weg\nBen Da' } })
  ).json()
  const ids = {}
  for (const n of (await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()).nutzer)
    if (liste.angelegt.some((a) => a.benutzer === n.benutzer)) zuLoeschen.push(n.id), (ids[n.name.split(' ')[0]] = n.id)
  const lk = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  const g = await (
    await lk.request.post(`${A}/server/lerngruppen/anlegen`, { headers: KOPF, data: { name: K, fach: 'Englisch', iservGruppe: `klasse:${K}` } })
  ).json()
  // Mia ist seit 130 Tagen weg → vorgemerkt vor 5 Tagen (Frist 30 Tage)
  db.prepare('INSERT OR REPLACE INTO loesch_vormerkung (nutzer_id, markiert) VALUES (?, ?)').run(ids.Mia, Date.now() - 5 * 86400000)
  const api = await (await lk.request.get(`${A}/server/loeschkonzept`, { headers: KOPF })).json()
  pruefe(api.vorgemerkt?.length === 1 && api.vorgemerkt[0].id === ids.Mia, `Schnittstelle: nur Mia vorgemerkt (${api.vorgemerkt?.length})`)

  const p = await lk.newPage()
  await p.goto(A)
  await p.waitForTimeout(2500)
  const sp = p.getByRole('button', { name: 'Später einrichten' })
  if (await sp.isVisible().catch(() => false)) await sp.click()
  await p.locator('.app-leiste [aria-label="Meine Klassen"]').click()
  pruefe(await da(p.locator('[data-klassen-liste] [data-loesch-hinweis="1"]')), 'Übersicht: Hinweis „1 Person ist zur Löschung vorgesehen"')
  await p.locator('[data-loesch-hinweis-auf]').click()
  pruefe(await da(p.locator('[data-vorgemerkt^="Mia"]')), 'Aufgeklappt: Mia mit Datum')
  await p.screenshot({ path: join(out, '1-uebersicht.png') })

  await p.locator(`[data-klasse="${K}"]`).first().click()
  await p.getByRole('tab', { name: /^Lernende/ }).click()
  pruefe(await da(p.locator('[data-loesch-hinweis="1"] [data-vorgemerkt^="Mia"]')), 'Reiter „Lernende": Mia gleich sichtbar')
  await p.locator('[data-aufschieben^="Mia"]').click()
  pruefe(await da(p.locator('[data-vorgemerkt^="Mia"]', { hasText: 'aufgeschoben' })), 'Nach „Aufschieben": Marke „aufgeschoben"')
  await p.screenshot({ path: join(out, '2-klasse.png') })
  const r = db.prepare('SELECT aufschub_bis FROM loesch_vormerkung WHERE nutzer_id = ?').get(ids.Mia)
  pruefe(Number(r?.aufschub_bis) > Date.now() + 20 * 86400000, 'Aufschub in der Datenbank gesetzt')
  void g
} finally {
  for (const id of zuLoeschen) {
    db.prepare('DELETE FROM loesch_vormerkung WHERE nutzer_id = ?').run(id)
    await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  }
  db.close()
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):`)
  for (const x of problems) console.log(` - ${x}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
