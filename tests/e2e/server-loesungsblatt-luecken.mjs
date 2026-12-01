// Lösungsblatt: Lückenwörter AUF der Linie, „a)" neben der ersten Zeile, keine doppelte Lösung (01.12.2026, Befund
// Gradnetz-Blatt Aufgabe 1b: Wörter standen links neben der Linie auf dem Wort davor – geerbter hängender Einzug).
// Vorher: Server lokal (siehe lokaler Testserver), ohne KI.
// Aufruf: node tests/e2e/server-loesungsblatt-luecken.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-loesungsblatt-luecken')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
// Vorlage aus dem lokalen Profil (nur gelesen): irgendein Blatt mit mindestens einer Aufgabe
const ordner = join(process.env.APPDATA ?? '', 'schul-apps', 'arbeitsblaetter')
const vorlage = readdirSync(ordner)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .map((f) => join(ordner, f))
  .sort((x, y) => statSync(y).mtimeMs - statSync(x).mtimeMs)
  .map((f) => JSON.parse(readFileSync(f, 'utf8')))
  .find((w) => (w.payload?.sheets?.[0]?.blocks ?? []).some((b) => b.type === 'task'))
const payload = structuredClone(vorlage.payload)
payload.sheets = payload.sheets.slice(0, 1)
const erste = payload.sheets[0].blocks.find((b) => b.type === 'task')
const leer = { ...erste.answer, kind: 'none', gapText: '' }
erste.instruction = '**Beschrifte** das Schema mit Fachbegriffen. Gehe in zwei Schritten vor.'
erste.answer = leer
erste.solution = 'a) Nordpol oben, Südpol unten, ausführlicher als bei der Teilaufgabe. b) Westen nach Osten; Nordpol zum Südpol; kleiner.'
erste.parts = [
  {
    id: 'pa',
    instruction:
      '**Beschrifte** die sechs leeren Linien. Beginne mit den beiden Polen. Danach folgen Äquator und Nullmeridian, zum Schluss Breitenkreis und Längenhalbkreis.',
    answer: { ...leer, kind: 'lines', count: 2 },
    solution: 'Nordpol oben, Südpol unten.'
  },
  {
    id: 'pb',
    instruction: '**Beschreibe**, wie die Linien verlaufen. Fülle die Lücken.',
    answer: {
      ...leer,
      kind: 'gapText',
      gapText:
        'Die Breitenkreise laufen von [[Westen]] nach [[Osten]]. Die Längenhalbkreise laufen vom [[Nordpol]] zum [[Südpol]]. Zu den Polen hin werden die Breitenkreise [[kleiner]].'
    },
    solution: 'Westen – Osten (auch umgekehrt richtig); Nordpol – Südpol (auch umgekehrt richtig); kleiner.'
  }
]

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
try {
  pruefe(Boolean(vorlage), `Vorlage: ${vorlage?.name}`)
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (
    await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Lea Probe' } })
  ).json()
  zuLoeschen.push(lehrer.id)
  const lk = await browser.newContext({ viewport: { width: 1400, height: 2300 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, {
    headers: KOPF,
    data: { channel: 'sheets:save', args: [{ id: 'probe-loesungsluecken', name: 'Probe-Lösungslücken', stats: { sheetCount: 1 }, payload }] }
  })
  const p = await lk.newPage()
  p.on('pageerror', (e) => console.log('SEITENFEHLER', e.message.slice(0, 300)))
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
  await p.locator('[data-bibliothek-eintrag="Probe-Lösungslücken"]').click()
  await p.locator('.ws-page:visible').first().waitFor({ timeout: 30000 })
  await p.getByText('Lösungen', { exact: true }).first().click()
  await p.waitForTimeout(2500)

  // 1. Jedes Lösungswort liegt innerhalb seiner Lücke (der Linie)
  const luecken = await p.evaluate(() =>
    [...document.querySelectorAll('.ws-page .ws-gap-key')]
      .filter((g) => g.getBoundingClientRect().width > 0 && !g.closest('[data-measure], [aria-hidden]'))
      .map((g) => {
        const r = g.getBoundingClientRect()
        const t = document.createRange()
        t.selectNodeContents(g)
        const tr = t.getBoundingClientRect()
        return { wort: g.textContent, links: Math.round(tr.left - r.left), rechts: Math.round(r.right - tr.right) }
      })
  )
  pruefe(luecken.length >= 5, `Lücken im Lösungsblatt gefunden (${luecken.length})`)
  const daneben = luecken.filter((l) => l.links < -1 || l.rechts < -1)
  pruefe(!daneben.length, `Alle Lösungswörter auf ihrer Linie${daneben.length ? ` – daneben: ${JSON.stringify(daneben)}` : ''}`)

  // 2. „a)" steht auf der Höhe der ersten Zeile seiner Anweisung, nicht allein darüber
  const buchstaben = await p.evaluate(() =>
    [...document.querySelectorAll('.ws-page .ws-part-kopf')]
      .filter((k) => k.getBoundingClientRect().width > 0 && !k.closest('[data-measure], [aria-hidden]'))
      .map((k) => {
        const b = k.querySelector('.ws-part-letter').getBoundingClientRect()
        const text = k.querySelector('.rt').getBoundingClientRect()
        return {
          buchstabe: k.querySelector('.ws-part-letter').textContent,
          abstand: Math.round(Math.abs(b.top - text.top)),
          links: Math.round(text.left - b.right)
        }
      })
  )
  pruefe(buchstaben.length === 2, `Zwei Teilaufgaben-Köpfe (${buchstaben.length})`)
  pruefe(
    buchstaben.every((b) => b.abstand <= 4 && b.links > 0),
    `Buchstabe neben der ersten Zeile (${JSON.stringify(buchstaben)})`
  )

  // 3. Keine doppelte Lösung: kein Block „Lösung: a) … b) …", in b) nur die Zusatzhinweise
  const loesungen = await p.evaluate(() =>
    [...document.querySelectorAll('.ws-page .ws-solution')]
      .filter((s) => s.getBoundingClientRect().width > 0 && !s.closest('[data-measure], [aria-hidden]'))
      // Ohne weiche Trennstriche, sonst findet „includes" die Wörter nicht
      .map((s) => s.textContent.replace(/\u00ad/g, '').trim())
      .filter(Boolean)
  )
  // Nur die Probe-Aufgabe: Die übrigen Aufgaben der Vorlage dürfen eine Gesamtlösung haben
  const probe = loesungen.filter((s) => s.includes('Nordpol') || s.includes('Westen'))
  pruefe(!probe.some((s) => s.startsWith('Lösung:')), `Kein Block „Lösung:" am Ende der Probe-Aufgabe (${JSON.stringify(probe)})`)
  pruefe(
    probe.some((s) => !s.startsWith('Lösung:') && s.includes('ausführlicher als bei der Teilaufgabe')),
    'Ausführlichere Fassung steht bei a)'
  )
  pruefe(
    probe.some((s) => s.includes('auch umgekehrt richtig')) && !probe.some((s) => /kleiner\.?$/.test(s)),
    'Bei b) nur die Zusatzhinweise, nicht die Lückenwörter'
  )
  await p.locator('.ws-part-kopf').first().scrollIntoViewIfNeeded()
  await p.screenshot({ path: join(out, '1-loesungsblatt.png') })
} catch (e) {
  problems.push(String(e))
  console.log('FEHLER', e)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
console.log(problems.length ? `\nProbleme:\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
