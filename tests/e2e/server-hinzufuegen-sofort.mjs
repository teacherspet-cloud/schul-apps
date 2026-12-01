// Wache (01.12.2026, Befund der Lehrkraft): In „Meine Klassen" Vokabeln oder Grammatik hinzugefügt – erst nach dem
// Neuladen der Seite erschien es (z. B. im Kasten „Units" bei Englisch). Hier: hinzufügen, dann OHNE Neuladen prüfen.
// Ohne KI. Aufruf: node tests/e2e/server-hinzufuegen-sofort.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-hinzufuegen-sofort')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const K = `5h${Date.now() % 1000}`
const da = (l, ms = 15000) =>
  l.waitFor({ timeout: ms }).then(
    () => true,
    () => false
  )
let wortNr = 0
const woerter = (n) => Array.from({ length: n }, () => ({ id: `t${wortNr}`, term: `testword${wortNr}`, translation: `Testwort${wortNr++}` }))

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const kurse = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
let lk
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  // Aufgabenbank: Present perfect (Dauer) – so geht „Grammatik hinzufügen" den Weg ohne KI wie auf dem Schulserver
  const bank = JSON.parse(readFileSync(resolve('tests/daten/grammatik-bank-englisch-2026-10-29.json'), 'utf8')).eintraege.find((e) => e.schluessel === 'en.verb.present_perfect/dauer')
  await verwaltung.request.post(`${A}/server/grammatik-bank/speichern`, {
    headers: KOPF,
    data: { sprache: 'en', schluessel: bank.schluessel, regel: bank.regel, aufgaben: bank.aufgaben.map(({ id: _i, ...x }) => x) }
  })
  const lehrer = await (await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Hanna Hinzu' } })).json()
  zuLoeschen.push(lehrer.id)
  const angelegt = (await (await verwaltung.request.post(`${A}/server/verwaltung/klassenliste`, { headers: KOPF, data: { klasse: K, namen: 'Ida Eins\nOle Zwei' } })).json()).angelegt
  for (const n of (await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()).nutzer)
    if (angelegt.some((a) => a.benutzer === n.benutzer)) zuLoeschen.push(n.id)
  lk = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  /*
   * Die Ursache des Befunds: Die Uhr des Rechners geht nach (gemessen 1,7 s, Windows-Zeitdienst aus). Hier deutlicher:
   * Der Browser geht 30 s nach – ein eben freigegebener Abschnitt wäre für ihn „noch nicht frei".
   */
  await lk.addInitScript(() => {
    const echt = Date.now.bind(Date)
    Date.now = () => echt() - 30000
  })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  const post = async (pfad, data) => (await lk.request.post(`${A}${pfad}`, { headers: KOPF, data })).json()
  const g = await post('/server/lerngruppen/anlegen', { name: K, fach: 'Englisch', iservGruppe: `klasse:${K}` })
  // Kurs mit Green Line 1 · Hello: Check-in
  const kurs = (
    await post('/server/vokabeln/freigeben', {
      lerngruppeId: g.id,
      titel: 'Green Line 1 - Hello: Check-in',
      sprache: 'en',
      fach: 'Englisch',
      woerter: woerter(2),
      teile: [{ titel: 'Hello · Check-in', anzahl: 2 }],
      quelle: { lehrwerk: 'green-line-1', units: [{ unit: 'Hello', abschnitte: ['Check-in'] }], unit: 'Hello', abschnitte: ['Check-in'] }
    })
  ).id
  kurse.push(kurs)

  const p = await lk.newPage()
  p.on('pageerror', (e) => console.log('  SEITENFEHLER', e.message.slice(0, 300)))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const sp = p.getByRole('button', { name: 'Später einrichten' })
  if (await sp.isVisible().catch(() => false)) await sp.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Meine Klassen"]').click()
  await p.locator('[data-klassen-liste]').waitFor({ timeout: 15000 })
  await p.locator(`[data-klasse="${K}"]`).first().click()
  const units = () => p.locator('[data-sprach-lernstand] [data-kurs-unit]').evaluateAll((e) => e.map((x) => x.getAttribute('data-kurs-unit')))
  pruefe(await da(p.locator('[data-sprach-lernstand] [data-kurs-unit]').first()), '„Units" in der Übersicht')
  const vorher = await units()
  console.log('   Units vorher:', vorher.join(', '))

  // ---------- Vokabeln hinzufügen über den Kasten „Units" (wie die Lehrkraft)
  await p.locator('[data-sprach-lernstand] [data-units-hinzufuegen]').click()
  pruefe(await da(p.locator('[data-abschnitt-wahl]')), 'Dialog „Vokabeln hinzufügen" aus dem Kasten „Units"')
  await p.waitForTimeout(800)
  await p.screenshot({ path: join(out, '1-dialog.png') })
  const abschnitte = await p.locator('[data-wahl-abschnitt]').evaluateAll((e) => e.map((x) => `${x.closest('[data-wahl-unit]')?.getAttribute('data-wahl-unit')}|${x.getAttribute('data-wahl-abschnitt')}`))
  console.log('   wählbar:', abschnitte.slice(0, 12).join(', '))
  await p.locator('[data-wahl-abschnitt]').first().click()
  await p.locator('[data-vokabel-hinzufuegen-los]').click()
  await p.locator('[data-vokabel-hinzufuegen-los]').waitFor({ state: 'detached', timeout: 20000 })
  await p.waitForTimeout(1500)
  const nachVok = await units()
  console.log('   Units nach Vokabeln:', nachVok.join(', '))
  const zeilen = await p.locator('[data-sprach-lernstand] [data-kurs-units]').innerText()
  console.log('   Kasten:', zeilen.replace(/\s+/g, ' ').slice(0, 300))
  const gewaehlt = abschnitte[0].split('|')[1]
  pruefe(zeilen.includes(gewaehlt), `„Units": hinzugefügter Abschnitt „${abschnitte[0]}" ohne Neuladen sichtbar`)
  await p.screenshot({ path: join(out, '2-nach-vokabeln.png') })

  // ---------- Grammatik hinzufügen über den Kasten „Units"
  await p.locator('[data-sprach-lernstand] [data-units-grammatik-hinzufuegen]').click()
  await p.waitForTimeout(2500)
  await p.locator('[data-klassen-kurs] [data-vokabel-grammatik]').first().click()
  pruefe(await da(p.locator('[data-grammatik-thema] [data-thema-wahl]').first(), 20000), 'Grammatik-Dialog mit Themen')
  await p.waitForTimeout(1500)
  // Erstes Thema der Liste: seine erste Teilform bekommt Aufgaben in der Bank, dann den Dialog neu öffnen
  const thema = await p.locator('[data-grammatik-thema] [data-thema]').first().getAttribute('data-thema')
  await p.locator('[data-grammatik-thema] [data-thema-wahl]').first().click()
  await p.waitForTimeout(800)
  const teil = await p.locator('[data-grammatik-thema] [data-teilform]').first().getAttribute('data-teilform')
  const schluessel = teil.includes('/') ? teil : `${thema}/${teil}`
  console.log('   Thema/Teil:', thema, schluessel)
  const bs = await verwaltung.request.post(`${A}/server/grammatik-bank/speichern`, {
    headers: KOPF,
    data: { sprache: 'en', schluessel, regel: bank.regel, aufgaben: bank.aufgaben.map(({ id: _i, ...x }) => x) }
  })
  console.log('   Bank:', bs.status(), (await bs.text()).slice(0, 120))
  await p.keyboard.press('Escape')
  await p.waitForTimeout(600)
  await p.locator('[data-klassen-kurs] [data-vokabel-grammatik]').first().click()
  await p.locator(`[data-grammatik-thema] [data-thema="${thema}"] [data-thema-wahl]`).first().waitFor({ timeout: 20000 })
  await p.waitForTimeout(1500)
  await p.locator(`[data-grammatik-thema] [data-thema="${thema}"] [data-thema-wahl]`).first().click()
  const abgleich = await p.locator('[data-grammatik-abgleich]').innerText().catch(() => '')
  console.log('   Abgleich:', abgleich.replace(/\s+/g, ' '))
  await p.screenshot({ path: join(out, '3-grammatik-dialog.png') })
  const tabVorher = await p.getByRole('tab', { name: /^Grammatik/ }).innerText()
  await p.locator('[data-grammatik-erstellen]').click()
  await p.waitForTimeout(6000)
  const tabNachher = await p.getByRole('tab', { name: /^Grammatik/ }).innerText()
  const gramZeilen = await p.locator('[data-sprach-lernstand] [data-unit-grammatik]').count()
  const kursGram = await p.locator('[data-klassen-kurs]').innerText()
  console.log('   Reiter vorher/nachher:', tabVorher, '/', tabNachher, '| Units-Grammatikzeilen:', gramZeilen)
  console.log('   Kurs-Grammatik:', kursGram.replace(/\s+/g, ' ').slice(0, 300))
  await p.screenshot({ path: join(out, '4-nach-grammatik.png'), fullPage: true })
  // Zum Vergleich: nach Neuladen
  await p.reload()
  await p.waitForTimeout(3000)
  if (!(await p.locator('[data-sprach-lernstand]').isVisible().catch(() => false))) {
    await p.locator('.app-leiste [aria-label="Meine Klassen"]').click().catch(() => undefined)
    await p.locator(`[data-klasse="${K}"]`).first().click().catch(() => undefined)
  }
  await p.locator('[data-sprach-lernstand]').waitFor({ timeout: 15000 }).catch(() => undefined)
  await p.waitForTimeout(2000)
  const gramZeilenNeu = await p.locator('[data-sprach-lernstand] [data-unit-grammatik]').count()
  const tabNeu = await p.getByRole('tab', { name: /^Grammatik/ }).innerText().catch(() => '?')
  console.log('   nach Neuladen: Reiter', tabNeu, '| Units-Grammatikzeilen:', gramZeilenNeu)
  pruefe(gramZeilen === gramZeilenNeu && tabNachher === tabNeu, `Grammatik ohne Neuladen wie nach Neuladen (${gramZeilen}/${gramZeilenNeu}, ${tabNachher}/${tabNeu})`)
  await p.screenshot({ path: join(out, '5-nach-neuladen.png'), fullPage: true })
} catch (e) {
  pruefe(false, `Ablauf abgebrochen – ${e.message.split('\n').slice(0, 6).join(' | ')}`)
  for (const [i, seite] of browser
    .contexts()
    .flatMap((c) => c.pages())
    .entries())
    await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  for (const k of kurse) if (lk) await lk.request.post(`${A}/server/vokabeln/${k}/loeschen`, { headers: KOPF, data: { klassenkurs: true } }).catch(() => undefined)
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  pruefe(true, `Kurse und Konten gelöscht (${zuLoeschen.length})`)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):`)
  for (const x of problems) console.log(` - ${x}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
