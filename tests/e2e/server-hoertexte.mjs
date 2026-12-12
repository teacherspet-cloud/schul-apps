// Hörtext-App (10.12.2026): Liste aller Hörtexte, Suche, Bearbeiten (nur dieses Material), Aufnahme in den Papierkorb
// (Warnung bei mehreren Materialien, QR-Code spielt weiter) und Wiederherstellen.
// Server lokal mit TTS-Attrappe ({"tts":{...}} in SCHULAPPS_KI_ATTRAPPE).
// Aufruf: node tests/e2e/server-hoertexte.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-hoertexte')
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
const SKRIPT = 'Anna: Hello Tom, where is the station?\nTom: It is next to the old bakery.'

const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } })
const api = async (channel, ...args) => {
  const r = await ctx.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
  const j = JSON.parse((await r.text()).trim())
  if (!j.ok) throw new Error(`${channel}: ${j.error ?? j.fehler ?? JSON.stringify(j)}`)
  return j.value
}
const blatt = (id, name, block) => ({
  id,
  name,
  stats: { sheetCount: 1 },
  payload: {
    version: 1,
    meta: { title: name, subjectId: 'englisch', subjectLabel: 'Englisch', grade: 7, cefrLevel: 'A2', topic: 'Town' },
    design: {},
    sheets: [{ id: 's1', label: '', blocks: [block, { id: `t-${id}`, type: 'task', audioId: block.id, title: 'Listen and answer', items: [] }] }]
  }
})
const ids = [`hoer-a-${N}`, `hoer-b-${N}`]
try {
  await ctx.request.post(`${A}/auth/lokal`, {
    form: { benutzer: admin.benutzer, passwort: admin.passwort, ziel: '/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  // Vertonen (Attrappe) – liefert Datei und Server-Adresse für den QR-Code
  const ton = await api('audio:speak', {
    id: `hb${N}`,
    turns: [
      { voiceId: 'a', text: 'Hello Tom' },
      { voiceId: 'b', text: 'Next to the bakery.' }
    ],
    languageCode: 'en',
    skript: SKRIPT
  })
  pruefe(Boolean(ton.fileName && ton.freigabe), `vertont: ${ton.fileName} ${ton.freigabe ?? ''}`)
  const block = {
    id: `hb${N}`,
    type: 'audio',
    title: `Am Bahnhof ${N}`,
    textType: 'Dialogue',
    transcript: SKRIPT,
    speakers: [],
    plays: 2,
    beforeListening: '',
    seconds: 20,
    audio: { fileName: ton.fileName, sekunden: ton.sekunden, zeitmarken: ton.zeitmarken, segmente: ton.segmente },
    url: ton.freigabe
  }
  // Original und Kopie teilen dieselbe Aufnahme (wie nach „Kopieren")
  await api('sheets:save', blatt(ids[0], `Hörblatt ${N}`, block))
  await api('sheets:save', blatt(ids[1], `Hörblatt ${N} Kopie`, block))

  const p = await ctx.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Hörtexte"]').first().click()
  await p.locator('[data-hoertexte] [data-hoertext-zeile]').first().waitFor({ timeout: 20000 })
  // Neue Oberfläche (12.12.2026): Kacheln als Vorgabe, Liste umschaltbar
  await p
    .locator('[data-ansicht-wahl] label')
    .filter({ has: p.locator('[aria-label="Liste"]') })
    .click()
  await p.locator('[data-hoertext-tabelle]').waitFor({ timeout: 20000 })
  const zeile = (id) => p.locator(`[data-hoertext-zeile="arbeitsblatt:${id}:hb${N}"]`)
  pruefe(await zeile(ids[0]).isVisible(), 'Hörtext des Blatts steht in der Liste')
  pruefe(await zeile(ids[1]).isVisible(), 'Kopie steht ebenfalls in der Liste')
  pruefe(await zeile(ids[0]).getByText('in 2 Materialien').isVisible(), 'Hinweis „in 2 Materialien" (geteilte Aufnahme)')
  // Suche im Skript, Umlaute/Groß-klein egal
  await p.locator('input[data-hoertext-suche]').fill(`BAKERY bahnhof ${N}`)
  await p.waitForTimeout(300)
  pruefe((await p.locator('[data-hoertext-zeile]').count()) === 2, 'Suche findet über Skript und Titel genau die beiden')
  await p.screenshot({ path: join(out, '1-liste.png') })

  // ---------- Bearbeiten (Schritt-Editor seit 12.12.2026): Skript ändern, nur dieses Material
  await zeile(ids[0]).click()
  const dlg = p.locator('[data-hoertext-bearbeiten]').last()
  const feld = p.locator('[data-hoertext-skript] textarea, textarea[data-hoertext-skript]').first()
  await feld.waitFor({ timeout: 15000 })
  pruefe((await p.locator('[data-schritt]').count()) === 3, 'Material-Hörtext: drei Schritte (Text, Aufnahme, Teilen)')
  await feld.fill(`${SKRIPT}\nAnna: Thank you!`)
  await feld.blur()
  await p.waitForTimeout(300)
  await p.screenshot({ path: join(out, '2-bearbeiten.png') })
  await p.locator('[data-hoertext-uebernehmen]').click()
  await p.waitForTimeout(1500)
  await p.locator('[data-hoertext-zurueck]').click()
  const a = await api('sheets:get', ids[0])
  const b = await api('sheets:get', ids[1])
  const ta = a.payload.sheets[0].blocks[0].transcript
  const tb = b.payload.sheets[0].blocks[0].transcript
  pruefe(ta.includes('Thank you'), 'Geändertes Skript im Blatt gespeichert')
  pruefe(!tb.includes('Thank you'), 'Kopie bleibt unverändert (Kopie je Material)')
  pruefe(a.payload.sheets[0].blocks[1].type === 'task', 'Aufgaben des Blatts unverändert')
  pruefe(!(await dlg.isVisible().catch(() => false)), 'Editor geschlossen, zurück in der Übersicht')
  await p.locator('[data-hoertext-tabelle]').waitFor({ timeout: 15000 })
  // Status „Skript geändert" (Aufnahme passt nicht mehr) – nur, wenn die Aufnahme einen Fingerabdruck hat
  await p.locator('input[data-hoertext-suche]').fill('')

  // ---------- Aufnahme löschen: Warnung, Papierkorb, QR spielt weiter
  await zeile(ids[1]).locator('[data-hoertext-mehr]').click()
  await p.locator('[data-hoertext-loeschen]').click()
  const warn = p.locator('[data-hoertext-mehrfach]')
  pruefe(await warn.isVisible().catch(() => false), 'Warnung: Aufnahme in mehreren Materialien')
  await p.screenshot({ path: join(out, '3-loeschen.png') })
  await p.locator('[data-hoertext-loeschen-bestaetigen]').click()
  await p.waitForTimeout(2000)
  const a2 = await api('sheets:get', ids[0])
  const b2 = await api('sheets:get', ids[1])
  for (const [name, d] of [
    ['Blatt', a2],
    ['Kopie', b2]
  ]) {
    const h = d.payload.sheets[0].blocks[0]
    pruefe(!h.audio && h.aufnahmeImKorb?.fileName === ton.fileName && h.transcript, `${name}: Aufnahme im Papierkorb, Skript bleibt`)
  }
  pruefe(await zeile(ids[0]).getByText('Papierkorb').isVisible(), 'Stand „Papierkorb" in der Liste')
  const qr = await ctx.request.get(`${ton.freigabe}/ton.mp3`)
  pruefe(qr.status() === 200, `QR-Code spielt die Aufnahme weiter (${qr.status()})`)
  await p.screenshot({ path: join(out, '4-papierkorb.png') })

  // ---------- Wiederherstellen
  await zeile(ids[0]).locator('[data-hoertext-mehr]').click()
  await p.locator('[data-hoertext-wiederherstellen]').click()
  await p.waitForTimeout(2000)
  const a3 = await api('sheets:get', ids[0])
  const b3 = await api('sheets:get', ids[1])
  pruefe(a3.payload.sheets[0].blocks[0].audio?.fileName === ton.fileName, 'Blatt: Aufnahme wieder da')
  pruefe(Array.isArray(b3.payload.sheets[0].blocks[0].audio?.zeitmarken), 'Kopie: Aufnahme samt Zeitmarken wieder da')
  pruefe(await zeile(ids[1]).getByText('Vertont').isVisible(), 'Stand wieder „Vertont"')
  pruefe(!fehler.length, `keine Fehler auf der Seite ${fehler.join(' | ')}`)
  await p.screenshot({ path: join(out, '5-zurueck.png') })
} catch (e) {
  problems.push(String(e?.stack ?? e))
  console.log(e)
} finally {
  for (const id of ids) await api('sheets:delete', id).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e)`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
