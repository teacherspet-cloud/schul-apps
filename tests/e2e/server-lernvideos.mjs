// Lernvideo-App (Etappe 2, 10.12.2026): Erklärfilm anlegen (Vorschläge aus dem Jahrgang), KI-Drehbuch, Prüfung und
// Freigabe, Vertonen, Adresse für Lernende, Abspielseite mit Kontrollfrage (Lösung prüft der Server), Stand,
// Basis-Fassung, Papierkorb (Adresse spielt weiter) und Wiederherstellen.
// Server lokal mit KI-/TTS-Attrappe: {"tts":{...},"antworten":{"lernvideo_drehbuch":{...}}} in SCHULAPPS_KI_ATTRAPPE.
// Aufruf: node tests/e2e/server-lernvideos.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-lernvideos')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const N = Date.now() % 100000

const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } })
const api = async (channel, ...args) => {
  const r = await ctx.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
  const j = JSON.parse((await r.text()).trim())
  if (!j.ok) throw new Error(`${channel}: ${j.error ?? j.fehler ?? JSON.stringify(j)}`)
  return j.value
}
try {
  await ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: admin.benutzer, passwort: admin.passwort, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
  const p = await ctx.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Lernvideos"]').first().click()
  await p.locator('[data-lernvideo-neu]').waitFor({ timeout: 20000 })
  await p.locator('[data-lernvideo-neu]').click()
  await p.locator('[data-lernvideo-neu-art="erklaerfilm"]').click()
  const ed = p.locator('[data-lernvideo-editor]')
  await ed.waitFor({ timeout: 10000 })
  const id = await ed.getAttribute('data-lernvideo-editor')

  // Zielgruppe: Englisch, Klasse 6 → Deutsch mit englischen Beispielen, 2:30 min
  await p.locator('input[data-lernvideo-fach]').click()
  await p.getByRole('option', { name: 'Englisch', exact: true }).first().click()
  await p.locator('input[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 6', exact: true }).click()
  await p.waitForTimeout(300)
  pruefe((await p.locator('input[data-lernvideo-laenge]').inputValue()) === '2.5', `Länge nach Richtwert Kl. 6: ${await p.locator('input[data-lernvideo-laenge]').inputValue()}`)
  const sprache = await p.locator('[data-lernvideo-sprache] input:checked').getAttribute('value')
  pruefe(sprache === 'de', `Sprache der Erklärung Kl. 6: ${sprache}`)
  await p.locator('input[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 10', exact: true }).click()
  await p.waitForTimeout(300)
  pruefe((await p.locator('[data-lernvideo-sprache] input:checked').getAttribute('value')) === 'ziel', 'Kl. 10: in der Zielsprache')
  pruefe((await p.locator('input[data-lernvideo-laenge]').inputValue()) === '4.5', 'Kl. 10: 4:30 min')
  await p.locator('input[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 6', exact: true }).click()
  await p.locator('input[data-lernvideo-thema]').fill(`simple past ${N}`)

  // KI-Drehbuch (Attrappe) über die Auftragsleiste
  await p.locator('[data-lernvideo-ki]').click()
  await p.locator('[data-lernvideo-szene="0"]').waitFor({ timeout: 30000 })
  const szenen = await p.locator('[data-lernvideo-szene]').count()
  pruefe(szenen === 4, `Drehbuch mit ${szenen} Folien`)
  pruefe((await p.locator('[data-lernvideo-frage]').count()) === 1, 'eine Kontrollfrage übernommen')
  pruefe(await p.locator('[data-lernvideo-vertonen]').isDisabled(), 'Vertonen erst nach der Prüfung')
  await p.screenshot({ path: join(out, '1-drehbuch.png'), fullPage: true })
  await p.locator('[data-lernvideo-frei]').check()
  await p.locator('[data-lernvideo-vertonen]').click()
  await p.locator('[data-lernvideo-vorschau] audio').waitFor({ timeout: 30000 })
  pruefe(true, 'vertont – Vorschau mit Ton')
  // Sprechtext ändern → Hinweis „neu vertonen"
  const st = p.locator('textarea[data-lernvideo-sprechtext="3"]')
  await st.fill((await st.inputValue()) + ' Super!')
  pruefe(await p.locator('[data-lernvideo-ton-veraltet]').isVisible(), 'Hinweis: Sprechtext nach dem Vertonen geändert')
  await p.locator('[data-lernvideo-frei]').check()
  await p.locator('[data-lernvideo-vertonen]').click()
  await p.locator('[data-lernvideo-ton-veraltet]').waitFor({ state: 'detached', timeout: 30000 })

  // Adresse für Lernende
  await p.locator('[data-lernvideo-adresse]').click()
  await p.locator('[data-lernvideo-url]').waitFor({ timeout: 10000 })
  const url = (await p.locator('[data-lernvideo-url]').innerText()).trim()
  pruefe(/\/v\/[A-Za-z0-9_-]{16,}$/.test(url), `Adresse: ${url}`)
  await p.waitForTimeout(1200) // Speichern abwarten
  await p.screenshot({ path: join(out, '2-editor.png'), fullPage: true })

  // Abspielseite ohne Anmeldung (eigener Kontext)
  const fremd = await browser.newContext({ viewport: { width: 1100, height: 800 } })
  const s = await fremd.newPage()
  const sFehler = []
  s.on('pageerror', (e) => sFehler.push(e.message))
  const daten = await (await fremd.request.get(`${url}/daten.json`)).text()
  pruefe(!daten.includes('"richtig"') && !daten.includes('Lerngruppe') && daten.includes('zeitmarken'), 'daten.json ohne Lösung und Zielgruppe')
  await s.goto(url)
  await s.locator('#folie h2').waitFor({ timeout: 10000 })
  pruefe((await s.locator('#folie h2').innerText()).includes('Simple past'), 'Abspielseite zeigt die erste Folie')
  // Hinter die erste Folie springen → Frage erscheint (Video hält an)
  const bereit = await s.evaluate(() => new Promise((ok) => {
    const a = document.getElementById('ton')
    const los = () => { a.currentTime = 0.1; a.dispatchEvent(new Event('timeupdate')); setTimeout(() => { a.currentTime = 6; a.dispatchEvent(new Event('timeupdate')); ok(a.readyState) }, 300) }
    if (a.readyState >= 1) los()
    else { a.addEventListener('loadedmetadata', los, { once: true }); a.load(); setTimeout(() => ok(-1), 8000) }
  }))
  pruefe(bereit >= 1, `Ton der Abspielseite geladen (readyState ${bereit})`)
  await s.locator('#frage:not([hidden])').waitFor({ timeout: 10000 })
  pruefe((await s.locator('.frage-text').innerText()).includes('Endung'), 'Kontrollfrage erscheint nach der Folie')
  await s.screenshot({ path: join(out, '3-frage.png') })
  await s.getByRole('button', { name: '-ed' }).click()
  await s.locator('.rueck').waitFor({ timeout: 10000 })
  pruefe((await s.locator('.rueck').innerText()).startsWith('Richtig'), 'Antwort vom Server geprüft: richtig')
  pruefe(sFehler.length === 0, `Abspielseite ohne Skriptfehler ${sFehler.join(' | ')}`)
  const stand = await (await ctx.request.get(`${A}/server/lernvideo/stand`)).json()
  const fr = Object.values(stand[id]?.fragen ?? {})[0]
  pruefe(fr?.antworten === 1 && fr?.richtig === 1, `Stand für die Lehrkraft: ${JSON.stringify(fr)}`)

  // Übersicht, Basis-Fassung
  await p.locator('[data-lernvideo-zurueck]').click()
  await p.locator(`[data-lernvideo-zeile="${id}"]`).waitFor({ timeout: 10000 })
  pruefe((await p.locator(`[data-lernvideo-zeile="${id}"]`).innerText()).toLowerCase().includes('vertont'), 'Liste: Stand „Vertont"')
  await p.locator(`[data-lernvideo-zeile="${id}"] [data-lernvideo-mehr]`).click()
  await p.locator('[data-lernvideo-fassung="basis"]').click()
  await p.locator('[data-lernvideo-editor]').waitFor({ timeout: 10000 })
  pruefe(await p.getByText('Basis-Fassung', { exact: true }).isVisible(), 'Basis-Fassung geöffnet')
  await p.locator('[data-lernvideo-szene="0"]').waitFor({ timeout: 30000 })
  pruefe(true, 'Basis-Fassung: Drehbuch von der KI neu geschrieben')
  pruefe((await p.locator('input[data-lernvideo-thema]').inputValue()) === `simple past ${N}`, 'Basis-Fassung: Thema übernommen')
  pruefe((await p.locator('input[data-lernvideo-jahrgang]').inputValue()) === 'Klasse 6', 'Basis-Fassung: Jahrgang übernommen')
  await p.screenshot({ path: join(out, '3b-basis.png'), fullPage: true })
  pruefe((await p.locator('[data-lernvideo-url]').count()) === 0, 'Basis-Fassung hat eine eigene (noch keine) Adresse')
  await p.waitForTimeout(1000)
  await p.locator('[data-lernvideo-zurueck]').click()

  // Löschen: Warnung wegen Adresse, Papierkorb, Adresse spielt weiter, Wiederherstellen
  await p.locator(`[data-lernvideo-zeile="${id}"] [data-lernvideo-mehr]`).click()
  await p.locator('[data-lernvideo-loeschen]').click()
  pruefe(await p.locator('[data-lernvideo-loeschen-warnung]').isVisible(), 'Warnung: Adresse für Lernende')
  await p.locator('[data-lernvideo-loeschen-bestaetigen]').click()
  await p.locator(`[data-lernvideo-zeile="${id}"]`).waitFor({ state: 'detached', timeout: 10000 })
  pruefe((await fremd.request.get(`${url}/daten.json`)).status() === 200, 'im Papierkorb: Adresse spielt weiter')
  await p.locator('[data-lernvideo-filter]').getByText('Papierkorb').click()
  await p.locator(`[data-lernvideo-zeile="${id}"] [data-lernvideo-wiederherstellen]`).click()
  await p.waitForTimeout(800)
  await p.locator('[data-lernvideo-filter]').getByText('Alle').click()
  pruefe(await p.locator(`[data-lernvideo-zeile="${id}"]`).isVisible(), 'wiederhergestellt')
  await p.screenshot({ path: join(out, '4-liste.png') })
  const v = await api('lernvideos:holen', id)
  pruefe(!v.geloescht && v.ton && v.url === url, 'Video samt Ton und Adresse zurück')
  pruefe(fehler.length === 0, `keine Fehler auf der Seite ${fehler.join(' | ')}`)
  await fremd.close()
} catch (e) {
  console.error(e)
  problems.push(String(e))
} finally {
  await browser.close()
}
console.log(problems.length ? `\n${problems.length} Problem(e)` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
