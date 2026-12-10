// Arbeitsblatt für EINZELNE Lernende freigeben, ohne Lerngruppe (10.12.2026, Wunsch der Lehrkraft): rechts neben
// „Lerngruppe" eine Suche über alle Schülerkonten (Name in beliebiger Reihenfolge, Umlaute egal, Klasse als Suchwort,
// „Alle aus <Klasse> hinzufügen") mit Mehrfachauswahl. Nur die Gewählten sehen das Blatt.
// Server lokal, ohne KI. Aufruf: node tests/e2e/server-blatt-einzelne.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-blatt-einzelne')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const N = Date.now() % 1000
const KLASSE = `8z${N}`
const ANDERE = `8y${N}`
const QUELLE = join(process.env.APPDATA, 'schul-apps', 'arbeitsblaetter')
const vorlage = readdirSync(QUELLE)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .map((f) => ({ f, s: statSync(join(QUELLE, f)).size }))
  .filter((x) => x.s > 20000 && x.s < 3_000_000)
  .map((x) => JSON.parse(readFileSync(join(QUELLE, x.f), 'utf8')))
  .find((d) => d.payload?.sheets?.[0]?.blocks?.some((b) => b.type === 'task'))

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
const blaetterVon = async (konto) => {
  const ctx = await browser.newContext()
  await anmelden(ctx, konto.benutzer, konto.passwort)
  // Erstanmeldung: neues Passwort verlangt (wie in server-blatt.mjs)
  await ctx.request.post(`${A}/auth/passwort`, {
    form: { alt: konto.passwort, neu: 'NeuesPasswort-99', neu2: 'NeuesPasswort-99', ziel: '/s/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  konto.passwort = 'NeuesPasswort-99'
  const r = await (await ctx.request.get(`${A}/s/api/blaetter`, { headers: KOPF })).json()
  await ctx.close()
  return (r.blaetter ?? []).map((b) => b.titel)
}
try {
  pruefe(Boolean(vorlage), `Vorlage: ${vorlage?.name}`)
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Eva Einzeln' } })).json()
  zuLoeschen.push(lehrer.id)
  const k1 = await (await verwaltung.request.post(`${A}/server/verwaltung/klassenliste`, { headers: KOPF, data: { klasse: KLASSE, namen: 'Jürgen Öztürk\nLina Probe' } })).json()
  const k2 = await (await verwaltung.request.post(`${A}/server/verwaltung/klassenliste`, { headers: KOPF, data: { klasse: ANDERE, namen: 'Tom Anders\nUlla Anders' } })).json()
  const [juergen, lina] = k1.angelegt
  const [tom, ulla] = k2.angelegt
  const u0 = await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()
  const benutzer = new Set([juergen, lina, tom, ulla].map((x) => x.benutzer))
  for (const n of u0.nutzer ?? []) if (benutzer.has(n.benutzer)) zuLoeschen.push(n.id)

  const lk = await browser.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, { headers: KOPF, data: { channel: 'sheets:save', args: [{ id: `einz-${N}`, name: `Einzelblatt ${N}`, stats: { sheetCount: 1 }, payload: vorlage.payload }] } })
  const p = await lk.newPage()
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Arbeitsblatt"]').click()
  await p
    .getByRole('button', { name: /Meine Arbeitsblätter/ })
    .first()
    .click({ timeout: 4000 })
    .catch(() => undefined)
  await p.mouse.move(800, 700)
  await p.waitForTimeout(500)
  await p.locator(`[data-bibliothek-eintrag="Einzelblatt ${N}"]`).dblclick()
  await p.locator('[data-blatt-freigeben-knopf]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(2500)
  await p.locator('[data-blatt-freigeben-knopf]').click()

  // ---------- Suche: Umlaut-tolerant, dann „Alle aus <Klasse>", dann jemanden wieder entfernen
  const suche = p.getByRole('dialog').locator('input[data-einzelne-suche]').first()
  pruefe(await suche.isVisible(), 'Rechts neben „Lerngruppe": Suche „oder einzelne Lernende"')
  await suche.click()
  await p.waitForTimeout(400)
  // Ohne Eingabe keine Namensliste (10.12.2026) – erst nach dem ersten Buchstaben
  pruefe((await p.getByRole('option').count()) === 0, 'ohne Eingabe: keine Lernenden angezeigt')
  await suche.fill('ozturk jur')
  const opt = p.getByRole('option', { name: new RegExp(`Jürgen Öztürk \\(${KLASSE}\\)`) })
  pruefe(await opt.isVisible().catch(() => false) || (await opt.waitFor({ timeout: 5000 }).then(() => true, () => false)), '„ozturk jur" findet Jürgen Öztürk (Umlaute egal, Reihenfolge egal)')
  await opt.click()
  await suche.fill(ANDERE)
  const alle = p.getByRole('option', { name: new RegExp(`Alle aus ${ANDERE} hinzufügen \\(2\\)`) })
  pruefe(await alle.waitFor({ timeout: 5000 }).then(() => true, () => false), `Klasse als Suchwort: „Alle aus ${ANDERE} hinzufügen (2)"`)
  await alle.click()
  await p.waitForTimeout(300)
  const pills = await p.getByRole('dialog').locator('[data-einzelne-suche-feld] .mantine-Pill-label').allInnerTexts()
  pruefe(pills.length === 3, `Drei ausgewählt (${pills.join(', ')})`)
  // Ulla wieder entfernen
  await p.getByRole('dialog').locator('[data-einzelne-suche-feld] .mantine-Pill-root', { hasText: 'Ulla Anders' }).locator('button').click()
  await p.waitForTimeout(200)
  await p.screenshot({ path: join(out, '1-auswahl.png') })
  pruefe(await p.locator('[data-blatt-freigeben]').isEnabled(), 'Freigeben ohne Lerngruppe möglich')
  await p.locator('[data-blatt-freigeben]').click()
  await p.waitForTimeout(3000)
  const fr = (await (await lk.request.get(`${A}/server/blaetter`, { headers: KOPF })).json()).blaetter[0]
  pruefe(fr && !fr.lerngruppe && fr.schueler === 2, `Freigabe ohne Lerngruppe für 2 Einzelne (${fr?.lerngruppe ?? ''}/${fr?.schueler})`)
  await p.screenshot({ path: join(out, '2-freigegeben.png') })

  // ---------- Wer sieht das Blatt?
  const titel = fr?.titel
  pruefe((await blaetterVon(juergen)).includes(titel), 'Jürgen sieht das Blatt')
  pruefe((await blaetterVon(tom)).includes(titel), 'Tom sieht das Blatt')
  pruefe(!(await blaetterVon(ulla)).includes(titel), 'Ulla (wieder entfernt) sieht es nicht')
  pruefe(!(await blaetterVon(lina)).includes(titel), 'Lina (gleiche Klasse wie Jürgen) sieht es nicht')
} catch (e) {
  problems.push(String(e?.stack ?? e))
  console.log(e)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e)`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
