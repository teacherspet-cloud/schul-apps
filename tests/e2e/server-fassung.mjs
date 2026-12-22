// Leiste „Neue Fassung – neu laden" (22.12.2026) – OHNE KI.
// Aufruf: node tests/e2e/server-fassung.mjs <Ausgabeordner> [adresse] [admin] [passwort]
//
// Wunsch der Lehrkraft: Offene Tabs der Web-App bleiben nach dem Aufspielen auf dem alten Stand. Geprüft wird:
//  1. GET /fassung nennt die Fassung des Servers (ohne Anmeldung, nicht zwischengespeichert)
//  2. Lehrkraft-Oberfläche: solange die Fassung gleich bleibt, keine Leiste
//  3. Meldet der Server eine andere Fassung (Tab wird wieder sichtbar), erscheint oben die Leiste mit „Neu laden" –
//     die Seite lädt NICHT von selbst neu; × schließt die Leiste
//  4. Schülerbereich (/s/): dieselbe Leiste
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'

const out = resolve(process.argv[2] ?? 'test-results/server-fassung')
const adresse = process.argv[3] ?? 'http://localhost:18443'
const benutzer = process.argv[4] ?? 't.kornahrens'
const passwort = process.argv[5] ?? 'test-notzugang-123'
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const version = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', '..', 'package.json'), 'utf8')).version
const browser = await chromium.launch({ channel: 'msedge' })
try {
  // 1. Route
  const roh = await browser.newContext()
  const r = await roh.request.get(`${adresse}/fassung`)
  const j = await r.json().catch(() => ({}))
  pruefe(r.ok() && j.fassung === version, `GET /fassung ohne Anmeldung: ${j.fassung ?? '–'} (package.json ${version})`)
  pruefe(/no-store/.test(r.headers()['cache-control'] ?? ''), 'Antwort wird nicht zwischengespeichert')

  // 2./3. Lehrkraft
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 860 } })
  await kontext.request.post(`${adresse}/auth/lokal`, { form: { benutzer, passwort, ziel: '/' }, headers: { origin: adresse }, maxRedirects: 0 })
  const page = await kontext.newPage()
  let falsch = ''
  await page.route('**/fassung', (route) => (falsch ? route.fulfill({ json: { fassung: falsch } }) : route.continue()))
  await page.goto(adresse)
  await page.waitForTimeout(4000)
  pruefe((await page.locator('[data-neue-fassung]').count()) === 0, 'Gleiche Fassung: keine Leiste')
  let geladen = 0
  page.on('load', () => geladen++)
  falsch = '9.9.9'
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const da = await page
    .locator('[data-neue-fassung]')
    .waitFor({ timeout: 8000 })
    .then(
      () => true,
      () => false
    )
  pruefe(da, 'Andere Fassung: Leiste „Neue Fassung" erscheint, sobald der Tab wieder sichtbar ist')
  pruefe(await page.locator('[data-neue-fassung-laden]').isVisible(), 'Knopf „Neu laden" in der Leiste')
  await page.screenshot({ path: join(out, '1-leiste.png') })
  await page.waitForTimeout(1500)
  pruefe(geladen === 0, 'Die Seite lädt nicht von selbst neu')
  await page.getByRole('button', { name: 'Hinweis schließen' }).click()
  pruefe((await page.locator('[data-neue-fassung]').count()) === 0, '× schließt die Leiste')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForTimeout(1500)
  pruefe((await page.locator('[data-neue-fassung]').count()) === 0, 'Dieselbe neue Fassung drängt sich nach dem Schließen nicht erneut auf')

  // 4. Schülerbereich
  const schueler = await browser.newContext({ viewport: { width: 1024, height: 768 } })
  const s = await schueler.newPage()
  let sFalsch = ''
  await s.route('**/fassung', (route) => (sFalsch ? route.fulfill({ json: { fassung: sFalsch } }) : route.continue()))
  await s.goto(`${adresse}/s/`)
  await s.waitForTimeout(3000)
  sFalsch = '9.9.9'
  await s.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const sDa = await s
    .locator('[data-neue-fassung]')
    .waitFor({ timeout: 8000 })
    .then(
      () => true,
      () => false
    )
  pruefe(sDa, 'Schülerbereich: Leiste erscheint ebenso')
  await s.screenshot({ path: join(out, '2-schueler.png') })
} catch (e) {
  pruefe(false, `Ablauf abgebrochen – ${e.message.split('\n')[0]}`)
} finally {
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):`)
  for (const p of problems) console.log(` - ${p}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
