// „Meine Klassen" übernimmt die Reste aus Sprachenlernen (22.12.2026, abgestimmt):
//  1. Lernende › „Lernende eintragen": Namen → Konten „Vorname N." mit Code und Zettel, Mitglied der Lerngruppe.
//  2. Vokabeln › Schalter „Auch per QR-Code" → Kurscode, „QR-Code zeigen"; wieder aus → kein Code.
//  3. Vokabeln › „+ Weiterer Kurs" (eigener Name, leer) → zweiter Kurs neben dem der Klasse, Kurswahl darüber.
//  4. Übersicht › Karte „Einzelne Lernende": „Neuer Kurs" ohne Lerngruppe (nur einzeln/QR), Kurs ohne Gruppe in der Liste.
// Ohne KI. Aufruf: node tests/e2e/server-meineklassen-kurse.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'

const out = resolve(process.argv[2] ?? 'test-results/server-meineklassen-kurse')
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
const K = `6${String.fromCharCode(97 + (N % 26))}${String.fromCharCode(97 + (Math.floor(N / 26) % 26))}`
const da = (l, ms = 15000) =>
  l.waitFor({ timeout: ms }).then(
    () => true,
    () => false
  )

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (
    await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Kim Kurse' } })
  ).json()
  zuLoeschen.push(lehrer.id)
  const lk = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  const api = {
    get: async (pfad) => (await lk.request.get(`${A}${pfad}`, { headers: KOPF })).json(),
    post: async (pfad, data) => (await lk.request.post(`${A}${pfad}`, { headers: KOPF, data })).json()
  }
  const g = await api.post('/server/lerngruppen/anlegen', { name: K, fach: 'Englisch', iservGruppe: `klasse:${K}` })
  // Kurs der Klasse entsteht beim Laden der Kursliste (klassenKurseSichern)
  await api.get('/server/vokabeln')

  const p = await lk.newPage()
  await p.goto(A)
  await p.waitForTimeout(2500)
  const sp = p.getByRole('button', { name: 'Später einrichten' })
  if (await sp.isVisible().catch(() => false)) await sp.click()
  await p.locator('.app-leiste [aria-label="Meine Klassen"]').click()
  await p.locator('[data-klassen-liste]').waitFor({ timeout: 10000 })

  // ---------- 4. Karte „Einzelne Lernende"
  pruefe(await da(p.locator('[data-einzelkurse]')), 'Übersicht: Karte „Einzelne Lernende"')
  await p.locator('[data-einzelkurs-neu]').click()
  const arten = await p.locator('[data-vokabel-art] label').allInnerTexts()
  pruefe(!arten.some((t) => /Lerngruppe/.test(t)) && arten.some((t) => /Einzelne/.test(t)), `„Neuer Kurs" ohne Lerngruppe (${arten.join(' / ')})`)
  await p.keyboard.press('Escape')
  const einzel = await api.post('/server/vokabeln/freigeben', {
    titel: 'Nachhilfe Probe',
    sprache: 'en',
    fach: 'Englisch',
    woerter: [{ id: 'w1', term: 'tree', translation: 'Baum' }],
    gaeste: true
  })
  await p.goto(A)
  await p.locator('.app-leiste [aria-label="Meine Klassen"]').click()
  pruefe(await da(p.locator(`[data-einzelkurs="${einzel.id}"]`)), 'Kurs ohne Lerngruppe steht in der Karte')
  await p.locator(`[data-einzelkurs="${einzel.id}"]`).click()
  pruefe(await da(p.locator('[data-einzelkurs-fenster] [data-kurs-seite]')), 'Klick öffnet die Kursseite')
  await p.screenshot({ path: join(out, '1-einzelkurs.png') })
  await p.keyboard.press('Escape')

  // ---------- 1. Lernende eintragen
  await p.locator(`[data-klasse="${K}"]`).first().click()
  await p.getByRole('tab', { name: /^Lernende/ }).click()
  pruefe(await da(p.locator('[data-klasse-eintragen]')), 'Lernende › „Lernende eintragen"')
  await p.locator('[data-klasse-eintragen]').click()
  await p.locator('.mantine-Modal-content textarea').first().fill('Anna Probe\nBen Test')
  await p
    .locator('.mantine-Modal-content button', { hasText: /eintragen/i })
    .last()
    .click()
  await p.waitForTimeout(1500)
  await p.screenshot({ path: join(out, '2-eingetragen.png') })
  const d1 = await api.get(`/server/klassen/${g.id}`)
  const namen = (d1.lernende ?? []).map((l) => l.name)
  pruefe(namen.includes('Anna P.') && namen.includes('Ben T.'), `Beide sind Mitglied der Lerngruppe (${namen.join(', ')})`)
  const gaeste = (await api.get(`/server/klassen/${g.id}/gaeste`)).gaeste ?? []
  pruefe(gaeste.length === 2 && gaeste.every((x) => x.zugang.length === 8), `Beide haben einen persönlichen Code (${gaeste.length})`)
  await p.keyboard.press('Escape')

  // ---------- 2. QR-Schalter am Kurs der Klasse
  await p.getByRole('tab', { name: /^Vokabeln/ }).click()
  pruefe(await da(p.locator('[data-kurs-qr-leiste="aus"]')), 'Vokabeln: Schalter „Auch per QR-Code" (aus)')
  await p.locator('[data-kurs-qr-schalter]').click({ force: true })
  pruefe(await da(p.locator('[data-kurs-qr-zeigen]')), 'Eingeschaltet: „QR-Code zeigen"')
  const kursId = d1.klassenKurs
  const k1 = await api.get(`/server/vokabeln/${kursId}`)
  pruefe(/^[A-Z0-9]{6}$/.test(k1.code ?? ''), `Kurs hat einen Code (${k1.code})`)
  await p.locator('[data-kurs-qr-zeigen]').click()
  await p.waitForTimeout(600)
  await p.screenshot({ path: join(out, '3-qr.png') })
  await p.keyboard.press('Escape')
  await p.locator('[data-kurs-qr-schalter]').click({ force: true })
  await p.waitForTimeout(1200)
  pruefe(!(await api.get(`/server/vokabeln/${kursId}`)).code, 'Ausgeschaltet: kein Code mehr')

  // ---------- 3. Weiterer Kurs
  await p.locator('[data-weiterer-kurs-knopf]').first().click()
  await p.locator('[data-weiterer-kurs-name]').fill('Lektüre-Wortschatz')
  await p.locator('[data-weiterer-kurs-woerter]').click({ force: true })
  await p.locator('[data-weiterer-kurs-anlegen]').click()
  pruefe(await da(p.locator('[data-klassen-kurs-wahl]')), 'Kurswahl über dem Kurs (zwei Kurse)')
  const wahl = await p.locator('[data-klassen-kurs-wahl] label').allInnerTexts()
  pruefe(
    wahl.some((t) => /Lektüre-Wortschatz/.test(t)),
    `Zweiter Kurs mit eigenem Namen (${wahl.join(' / ')})`
  )
  pruefe(await da(p.locator('[data-klassen-kurs] [data-klassenspiel-knopf]')), 'Zweiter Kurs: eigenes Klassenspiel')
  await p.screenshot({ path: join(out, '4-weiterer-kurs.png') })
  const d2 = await api.get(`/server/klassen/${g.id}`)
  pruefe((d2.vokabeln ?? []).length === 2 && d2.klassenKurs === kursId, `Klasse hat zwei Kurse, der Klassenkurs bleibt (${(d2.vokabeln ?? []).length})`)
  for (const v of d2.vokabeln ?? []) await api.post(`/server/vokabeln/${v.id}/loeschen`, { klassenkurs: true })
  await api.post(`/server/vokabeln/${einzel.id}/loeschen`, {})
  for (const x of gaeste) zuLoeschen.push(x.id)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):`)
  for (const x of problems) console.log(` - ${x}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
