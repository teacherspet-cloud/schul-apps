// Themenvorschläge für Lernvideos und Hörtexte (10.12.2026; shared/lernvideoThemen.ts, server/themenkontext.ts):
//  1. /server/themenkontext: Vorwissen + Lehrwerk-Stand der eigenen Lerngruppe; fremde/unbekannte Gruppe → 404.
//  2. Meine Klassen › „Lernvideo erstellen": Video mit Lerngruppe, Vorschlagsfenster gleich offen, Vorschläge ohne KI,
//     „Mit KI verfeinern" (Attrappe lernvideo_themen), „Übernehmen" setzt Thema, Lernziel und „Ich kann".
//  3. Hörtexte › „Neuer Hörtext": Vorschläge mit KI (Attrappe hoertext_themen) → Arbeitsblatt mit Thema und
//     Schwerpunkt Hörverstehen.
// Mit dem Admin-Konto (neue Apps sind zunächst nur für Admins freigegeben).
// Aufruf: node tests/e2e/server-themenvorschlaege.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-themenvorschlaege')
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
const KV = `7t${N}`
const da = (l, ms = 15000) =>
  l.waitFor({ timeout: ms }).then(
    () => true,
    () => false
  )

const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width: 1450, height: 1000 } })
const zuLoeschen = []
let gruppe = null
let kurs = null
let videoId = null
let hoertextId = null
const api = async (channel, ...args) => {
  const r = await ctx.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
  const j = JSON.parse((await r.text()).trim())
  if (!j.ok) throw new Error(`${channel}: ${j.error ?? JSON.stringify(j)}`)
  return j.value
}
const post = async (pfad, data) => (await ctx.request.post(`${A}${pfad}`, { headers: KOPF, data })).json()
try {
  await ctx.request.post(`${A}/auth/lokal`, {
    form: { benutzer: admin.benutzer, passwort: admin.passwort, ziel: '/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  const lernende = (await post('/server/verwaltung/klassenliste', { klasse: KV, namen: 'Tia Thema\nTom Thema\nTara Thema' })).angelegt
  for (const n of (await (await ctx.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()).nutzer)
    if (lernende.some((a) => a.benutzer === n.benutzer)) zuLoeschen.push(n.id)
  gruppe = await post('/server/lerngruppen/anlegen', { name: KV, fach: 'Englisch', iservGruppe: `klasse:${KV}` })
  kurs = (
    await post('/server/vokabeln/freigeben', {
      lerngruppeId: gruppe.id,
      titel: 'Green Line 3 - Unit 2: Station 1',
      sprache: 'en',
      fach: 'Englisch',
      woerter: [{ id: 'w1', term: 'castle', translation: 'Burg' }],
      quelle: { lehrwerk: 'green-line-3', unit: 'Unit 2', abschnitte: ['Station 1'] }
    })
  ).id
  pruefe(Boolean(gruppe?.id && kurs), `Lerngruppe ${KV} mit Lehrwerk-Stand angelegt`)

  // 1. Kontext vom Server
  const k = await (await ctx.request.get(`${A}/server/themenkontext?gruppe=${gruppe.id}`, { headers: KOPF })).json()
  pruefe(Boolean(k.vorwissen && Array.isArray(k.reihen) && Array.isArray(k.kc)), 'Themenkontext: Vorwissen, Reihen, Kerncurriculum')
  pruefe(Boolean(k.vorwissen?.lehrwerk?.unit), `Themenkontext: Lehrwerk-Stand (${JSON.stringify(k.vorwissen?.lehrwerk)})`)
  const unbekannt = await ctx.request.get(`${A}/server/themenkontext?gruppe=gibtsnicht`, { headers: KOPF })
  pruefe(unbekannt.status() === 404, `unbekannte Lerngruppe → 404 (${unbekannt.status()})`)
  const fremd = await browser.newContext()
  const ohne = await fremd.request.get(`${A}/server/themenkontext?gruppe=${gruppe.id}`)
  pruefe(ohne.status() === 401, `ohne Anmeldung → 401 (${ohne.status()})`)
  await fremd.close()

  // 2. Meine Klassen › Lernvideo erstellen
  const p = await ctx.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message.slice(0, 200)))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const sp = p.getByRole('button', { name: 'Später einrichten' })
  if (await sp.isVisible().catch(() => false)) await sp.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Meine Klassen"]').click()
  await p.locator('[data-klassen-liste], [data-klasse-neu]').first().waitFor({ timeout: 15000 })
  const alle = p.getByRole('button', { name: 'Alle Klassen' })
  if (await alle.isVisible().catch(() => false)) await alle.click()
  await p.locator(`[data-klasse="${KV}"]`).click()
  await p.locator('[data-lernvideo-erstellen]').click()
  pruefe(await da(p.getByRole('dialog', { name: 'Thema und Lernziel vorschlagen' }), 30000), 'Lernvideo: Vorschlagsfenster gleich offen')
  pruefe(await da(p.locator('[data-themen-liste]'), 20000), 'Vorschläge aus den Daten der Lerngruppe')
  const n1 = await p.locator('[data-themen-liste] [data-themen-vorschlag]').count()
  const lehrwerk = await p.locator('[data-themen-liste] [data-themen-vorschlag="lehrwerk"]').count()
  pruefe(n1 > 0 && lehrwerk > 0, `Vorschläge ohne KI: ${n1}, davon aus dem Lehrwerk ${lehrwerk}`)
  pruefe((await p.locator('[data-themen-fenster]').innerText()).includes(KV), 'Fenster nennt die Lerngruppe')
  await p.screenshot({ path: join(out, '1-vorschlaege.png') })
  await p.locator('[data-themen-ki]').click()
  pruefe(await da(p.locator('[data-themen-ki-liste]'), 30000), 'Mit KI verfeinert')
  await p.screenshot({ path: join(out, '2-ki.png') })
  await p.locator('[data-themen-ki-liste] [data-themen-uebernehmen]').first().click()
  await p.waitForTimeout(400)
  pruefe((await p.locator('[data-lernvideo-thema]').inputValue()) === 'Present perfect: since oder for?', 'Übernehmen setzt das Thema')
  pruefe((await p.locator('[data-lernvideo-ichkann]').inputValue()) === 'Ich kann since und for richtig verwenden.', 'Übernehmen setzt „Ich kann"')
  videoId = await p.locator('[data-lernvideo-editor]').getAttribute('data-lernvideo-editor')
  // GER-Niveau folgt Jahrgang bzw. Lerngruppe (10.12.2026)
  const n7 = await p.locator('[data-lernvideo-niveau]').inputValue()
  pruefe(/^[ABC][12]\+?$/.test(n7), `GER-Niveau aus der Lerngruppe (Klasse 7: ${n7})`)
  await p.locator('[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 11' }).click()
  await p.waitForTimeout(300)
  const n11 = await p.locator('[data-lernvideo-niveau]').inputValue()
  pruefe(/^[ABC][12]\+?$/.test(n11) && n11 > n7, `GER-Niveau folgt dem Jahrgang (Klasse 11: ${n11})`)
  await p.locator('[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 7' }).click()
  await p.waitForTimeout(300)
  await p.locator('[data-lernvideo-zurueck]').click()
  await p.waitForTimeout(1000)
  const v = await api('lernvideos:holen', videoId)
  pruefe(
    v?.ziel?.lerngruppe?.id === gruppe.id && /since/.test(v.lernziel) && v.titel === 'Present perfect: since oder for?',
    'Lernvideo mit Lerngruppe, Lernziel und Titel gespeichert'
  )

  // 3. Hörtexte › Neuer Hörtext › Themenvorschläge (eigener Hörtext, 12.12.2026)
  await p.locator('.app-leiste [aria-label="Hörtexte"]').click()
  await p.locator('[data-hoertext-neu]').click()
  await p.locator('[data-hoertext-neu-fenster] [data-themen-vorschlaege]').click()
  await p.locator('[data-themen-ki]').waitFor({ timeout: 20000 })
  await p.locator('[data-themen-ki]').click()
  await p.locator('[data-themen-ki-liste] [data-themen-uebernehmen]').first().click()
  await p.waitForTimeout(300)
  const ht = await p.locator('[data-hoertext-thema]').inputValue()
  pruefe(ht === 'Lost at the station', `Hörtext: Thema übernommen (${ht})`)
  pruefe(/Durchsage/.test(await p.locator('[data-hoertext-format]').inputValue()), 'Hörtext: Textsorte „Durchsage“ gewählt')
  pruefe(/Durchsage/.test(await p.locator('[data-hoertext-lernziel]').inputValue()), 'Hörtext: Lernziel übernommen')
  // Länge als „1:30" oder „1,5" (16.12.2026, Befund der Lehrkraft)
  const laenge = p.locator('input[data-hoertext-laenge]')
  await laenge.fill('1:30')
  await laenge.blur()
  await p.waitForTimeout(200)
  pruefe((await laenge.inputValue()) === '1:30', `Hörtext: Länge „1:30" bleibt stehen (${await laenge.inputValue()})`)
  await laenge.fill('2,5')
  await laenge.blur()
  await p.waitForTimeout(200)
  pruefe((await laenge.inputValue()) === '2:30', `Hörtext: „2,5" wird zu „2:30" (${await laenge.inputValue()})`)
  await p.screenshot({ path: join(out, '3-hoertext.png') })
  await p.locator('[data-schritt="text"]').click()
  await p.locator('[data-hoertext-ki]').click()
  await p.waitForFunction(() => /Oxford/.test(document.querySelector('textarea[data-hoertext-skript]')?.value ?? ''), null, { timeout: 20000 })
  await p.locator('[data-schritt="teilen"]').click()
  await p.locator('[data-hoertext-arbeitsblatt]').click()
  const ok = await p
    .waitForFunction(() => [...document.querySelectorAll('input, textarea')].some((e) => e.value === 'Lost at the station'), null, { timeout: 20000 })
    .then(
      () => true,
      () => false
    )
  pruefe(ok, 'Arbeitsblatt mit dem Thema des Hörtexts geöffnet')
  await p.screenshot({ path: join(out, '4-arbeitsblatt.png') })
  const eigene = await api('hoertexte:eigene')
  hoertextId = eigene.find((h) => h.thema === 'Lost at the station')?.id
  pruefe(Boolean(hoertextId), 'eigener Hörtext gespeichert')
  pruefe(fehler.length === 0, `keine Fehler auf der Seite ${fehler.join(' | ')}`)
} catch (e) {
  pruefe(false, `Ablauf abgebrochen – ${e.message.split('\n').slice(0, 6).join(' | ')}`)
  for (const [i, seite] of ctx.pages().entries()) await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  if (videoId) await api('lernvideos:korb', videoId, true).catch(() => undefined)
  if (hoertextId) await api('hoertexte:eigenen-korb', hoertextId, true).catch(() => undefined)
  if (kurs) await ctx.request.post(`${A}/server/vokabeln/${kurs}/loeschen`, { headers: KOPF, data: { klassenkurs: true } }).catch(() => undefined)
  if (gruppe?.id) await post('/server/lerngruppen/loeschen', { id: gruppe.id }).catch(() => undefined)
  for (const id of zuLoeschen) await post('/server/verwaltung/nutzer-loeschen', { id }).catch(() => undefined)
  await browser.close()
}
console.log(problems.length ? `\n${problems.length} Problem(e)` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
