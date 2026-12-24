// Filminhalt absichern (24.12.2026, abgestimmt): Szenenliste zum Film – Untertiteldatei laden, Liste erstellen (Attrappe
// „film_szenen" mit einer Szene ohne Quelle), Hinweise, Bestätigen; ohne Bestätigung bleibt das Erstellen gesperrt.
// Vorher: lokaler Testserver (Gedächtnis „lokaler-testserver"), Attrappe mit Antwort „film_szenen".
// Aufruf: node tests/e2e/server-filmszenen.mjs <Ausgabeordner> <srt-datei> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-filmszenen')
const srt = resolve(process.argv[3])
const A = process.argv[4] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[5] ?? 't.kornahrens', passwort: process.argv[6] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const sperrgrund = async (p) => {
  const el = p.locator('[data-testid="sperrgrund"]:visible')
  return (await el.count()) ? (await el.first().innerText()).trim() : ''
}

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (
    await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Lea Testlehrerin' } })
  ).json()
  zuLoeschen.push(lehrer.id)
  const lk = await browser.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  const p = await lk.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(String(e)))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Arbeitsblatt"]').click()
  await p.waitForSelector('text=Thema & Lerngruppe', { timeout: 30000 })
  await p.getByRole('textbox', { name: 'Thema', exact: true }).fill('Nachkriegszeit im Film')
  const kopf = p.locator('.weitere-optionen-kopf:visible').first()
  if ((await kopf.getAttribute('aria-expanded')) === 'false') await kopf.click()
  await p.getByText('Beobachtungsauftrag zu einem Film oder Video').click()
  await p.getByRole('textbox', { name: 'Titel des Films oder Videos' }).fill('Das Wunder von Bern')
  await p.waitForTimeout(400)
  const karte = p.locator('[data-film-szenen]')
  await karte.waitFor({ timeout: 10000 })
  pruefe((await sperrgrund(p)).includes('Szenenliste'), `Ohne Szenenliste gesperrt („${await sperrgrund(p)}")`)
  pruefe((await p.locator('[data-filmdatei]').count()) === 0, 'Im Browser kein Knopf „Filmdatei auswerten" (nur am PC)')

  // Untertiteldatei
  const [wahl] = await Promise.all([p.waitForEvent('filechooser'), p.locator('[data-untertitel-laden]').click()])
  await wahl.setFiles(srt)
  await p.locator('[data-untertitel-name]').waitFor({ timeout: 5000 })
  pruefe(/film\.srt · 3 Abschnitte/i.test(await p.locator('[data-untertitel-name]').innerText()), 'Untertitel eingelesen: 3 Abschnitte')

  await p.locator('[data-szenen-erstellen]').click()
  await p.locator('[data-szenen-text]').waitFor({ timeout: 60000 })
  const liste = await p.locator('[data-szenen-text]').inputValue()
  console.log(liste)
  pruefe(/^1\. \[0:01\] Bahnhof – Matthias: Matthias wartet auf den Zug\. \(U\)/.test(liste), 'Szene 1 mit Zeit, Ort, Figur und Quelle')
  pruefe(!/Erfundene Szene/.test(liste), 'Szene ohne vorhandene Quelle verworfen')
  pruefe(/4\. \[2:00\] Stadion/.test(liste), 'Nummerierung nach dem Verwerfen lückenlos')
  pruefe(/\[Quellen widersprechen sich – prüfen\]/.test(liste), 'Widerspruch an der Szene markiert')
  const hinweise = await karte.innerText()
  pruefe(/1 Szene\(n\) ohne nachprüfbare Quelle verworfen/.test(hinweise), 'Hinweis: verworfene Szene')
  pruefe(/Quellen widersprechen sich: Testwiderspruch/.test(hinweise), 'Hinweis: Widerspruch der Quellen')
  pruefe((await sperrgrund(p)).includes('Szenenliste'), 'Vor dem Bestätigen weiter gesperrt')
  await p.screenshot({ path: join(out, '1-liste.png'), fullPage: true })

  await p.locator('[data-szenen-bestaetigen]').click()
  await p.waitForTimeout(300)
  pruefe(/bestätigt/i.test(await karte.innerText()), 'Bestätigt-Marke sichtbar')
  pruefe(!(await sperrgrund(p)).includes('Szenenliste'), `Nach dem Bestätigen frei („${await sperrgrund(p)}")`)

  // Ändern hebt die Bestätigung auf; Titel ändern macht die Liste veraltet
  await p.locator('[data-szenen-text]').fill(`${liste}\n5. Abpfiff (U)`)
  await p.waitForTimeout(300)
  pruefe((await sperrgrund(p)).includes('Szenenliste'), 'Nach einer Änderung erneut bestätigen')
  await p.locator('[data-szenen-bestaetigen]').click()
  await p.getByRole('textbox', { name: 'Titel des Films oder Videos' }).fill('Das Wunder von Bern (2003)')
  await p.waitForTimeout(300)
  pruefe(/bitte die Szenenliste neu erstellen/.test(await karte.innerText()), 'Neuer Titel: Liste veraltet')
  pruefe((await sperrgrund(p)).includes('Szenenliste'), 'Veraltete Liste sperrt')
  pruefe(fehler.length === 0, `Keine Skriptfehler (${fehler.slice(0, 2).join(' | ')})`)
  await p.screenshot({ path: join(out, '2-ende.png'), fullPage: true })
} catch (e) {
  problems.push(String(e))
  console.log(e)
  for (const [i, seite] of browser
    .contexts()
    .flatMap((c) => c.pages())
    .entries())
    await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
console.log(problems.length ? `\nFEHLER (${problems.length}):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
