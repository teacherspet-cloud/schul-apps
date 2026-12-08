// Wache für UHREN auf dem Arbeitsblatt (08.12.2026) – OHNE KI (vorher: npm run build).
// Aufruf: node tests/e2e/uhren.mjs <Ausgabeordner>
//
// Eine Uhrzeit-Aufgabe mit Uhrenreihe A/B (Digitaluhr, Wecker) und Teilaufgaben mit Zifferblatt (Minutenhilfe),
// leerer Uhr (Zeiger einzeichnen), leerer Digitaluhr, Armbanduhr und Bahnhofsuhr. Geprüft: alle Uhren gezeichnet,
// leere ohne Zeiger, Lösungsansicht mit roten Zeigern, Klick auf eine Uhr öffnet die Einstellungen, Art umstellen
// zeichnet neu und rechnet die Lösung neu.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/uhren')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-uhren-'))
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
const fehler = []
page.on('pageerror', (e) => fehler.push(String(e).slice(0, 300)))
await app.evaluate(async ({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 1100))
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

try {
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.wsMaterialtext(1))
  await page.waitForTimeout(2000)
  await page.evaluate(() => {
    const ws = window.__selftest.worksheetJetzt()
    const linie = { kind: 'lines', count: 1, heightMm: 0, gapText: '', left: [], right: [], pairs: [], options: [], correct: [], statements: [], items: [], displayOrder: [], headers: [], rows: [], solutionRows: [], labels: [] }
    const keine = { ...linie, kind: 'none', count: 0 }
    const teil = (id, instruction, uhr, uhrStil, answer = linie) => ({ id, instruction, answer, solution: '', uhr, ...(uhrStil ? { uhrStil } : {}) })
    const vorbild = ws.sheets[0].blocks[0]
    ws.sheets[0].blocks.push({
      id: 'uhren',
      type: 'task',
      instruction: "What's the time? Write it down or draw it.",
      operator: 'Write',
      afbReason: '',
      socialForm: 'EA',
      answer: keine,
      solution: '',
      points: 0,
      minutes: 0,
      uhren: [
        { zeit: '7:40', stil: { art: 'digital' } },
        { zeit: '6:30', stil: { art: 'wecker' } }
      ],
      parts: [
        teil('p1', "What's the time?", '3:15', { hilfe: true }),
        teil('p2', 'Draw the hands: twenty to eight.', '7:40', { leer: true }, keine),
        teil('p3', 'Fill in: half past six in the evening.', '18:30', { art: 'digital', leer: true, h24: true }, keine),
        teil('p4', "What's the time?", '10:10', { art: 'armband' }),
        teil('p5', "What's the time?", '9:20', { art: 'bahnhof' })
      ],
      ...(vorbild?.stars ? { stars: vorbild.stars } : {})
    })
    window.__selftest.setWorksheet(structuredClone(ws))
  })
  await page.waitForTimeout(2500)

  const blatt = await page.evaluate(() => {
    const p = document.querySelector('.ws-editor-pages')
    return {
      teile: [...p.querySelectorAll('.ws-part-uhr')].map((u) => ({ art: u.getAttribute('data-uhr-art'), zeiger: u.querySelectorAll('line[stroke-width="8"], line[stroke-width="7.04"], line[stroke-width="10"]').length, svg: u.querySelectorAll('svg').length })),
      reihe: p.querySelectorAll('[data-uhrenreihe] svg').length,
      buchstaben: [...p.querySelectorAll('.ws-uhrenreihe-buchstabe')].map((b) => b.textContent).join(''),
      rot: p.querySelectorAll('.ws-part-uhr [stroke="#c92a2a"]').length
    }
  })
  console.log(JSON.stringify(blatt))
  pruefe(blatt.teile.length === 5 && blatt.teile.every((t) => t.svg === 1), `Fünf Uhren an den Teilaufgaben (${blatt.teile.length})`)
  pruefe(blatt.teile.map((t) => t.art).join(',') === 'analog,analog,digital,armband,bahnhof', `Arten: ${blatt.teile.map((t) => t.art).join(',')}`)
  pruefe(blatt.reihe === 2 && blatt.buchstaben === 'AB', `Uhrenreihe A, B (${blatt.reihe} Uhren, „${blatt.buchstaben}")`)
  pruefe(blatt.rot === 0, 'Schülerblatt ohne rote Zeiger')
  await page.locator('.ws-editor-pages .editor-block:has(.ws-part-uhr)').first().screenshot({ path: join(out, 'uhren-schueler.png') })

  // Klick auf die erste Uhr: Einstellungen, Art auf Wecker
  await page.locator('.ws-editor-pages [data-uhr-bearbeiten]:has(.ws-part-uhr)').first().click()
  await page.waitForTimeout(400)
  const einst = page.locator('[data-uhr-einstellungen]').first()
  pruefe(await einst.isVisible(), 'Klick auf die Uhr öffnet die Einstellungen')
  await einst.locator('[data-uhr-art-wahl]').click()
  await page.getByRole('option', { name: 'Wecker' }).click()
  await page.waitForTimeout(600)
  const zeitFeld = einst.locator('[data-uhr-zeit]')
  await zeitFeld.fill('4:45')
  await zeitFeld.press('Enter')
  await page.waitForTimeout(800)
  const nachher = await page.evaluate(() => {
    const ws = window.__selftest.worksheetJetzt()
    const t = ws.sheets[0].blocks.find((b) => b.id === 'uhren')
    return { uhr: t.parts[0].uhr, art: t.parts[0].uhrStil?.art, loesung: t.parts[0].solution, bild: document.querySelector('.ws-editor-pages .ws-part-uhr')?.getAttribute('data-uhr-art') }
  })
  console.log(JSON.stringify(nachher))
  pruefe(nachher.art === 'wecker' && nachher.bild === 'wecker', 'Art umgestellt und neu gezeichnet')
  pruefe(nachher.uhr === '4:45' && /quarter to five/.test(nachher.loesung), `Uhrzeit geändert, Lösung neu (${nachher.loesung})`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  // Lösungsansicht: leere Uhren mit roten Zeigern bzw. Ziffern
  await page.locator('.app-toolbar label:has-text("Lösungen")').first().click()
  await page.waitForTimeout(1500)
  const rot = await page.evaluate(() => document.querySelectorAll('.ws-editor-pages .ws-part-uhr [stroke="#c92a2a"]').length)
  pruefe(rot > 0, `Lösungsblatt: leere Uhren ausgefüllt in Rot (${rot} Striche)`)
  await page.locator('.ws-editor-pages .editor-block:has(.ws-part-uhr)').first().screenshot({ path: join(out, 'uhren-loesung.png') })
  pruefe(fehler.length === 0, `Keine Fehler in der Seite${fehler.length ? `: ${fehler.join(' | ')}` : ''}`)
} catch (e) {
  pruefe(false, `Abbruch – ${String(e.message).split('\n')[0]}`)
  await page.screenshot({ path: join(out, 'abbruch.png') }).catch(() => null)
} finally {
  await app.close().catch(() => null)
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`${problems.length} Problem(e):\n - ${problems.join('\n - ')}`)
  process.exit(1)
}
console.log('Alles in Ordnung.')
