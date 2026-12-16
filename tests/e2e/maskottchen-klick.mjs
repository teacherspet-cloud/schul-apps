// Wache: Klick aufs Maskottchen im Deckblatt öffnet „Neu generieren" mit Änderungswunsch (vorher: node scripts/bauen.mjs).
// Aufruf: node tests/e2e/maskottchen-klick.mjs <Ausgabeordner>
//
// Wunsch der Lehrkraft (16.12.2026): „mach es so, dass man das maskottchenbild auf dem deckblatt anklicken kann, um dort
// ‚neu generieren' auszuwählen und ggfs. einen änderungswunsch für das bild mit einzufügen". Geprüft: Zeiger an der
// Figur, Fenster an der Klickstelle, Wunsch eintippen, „Neu generieren" startet einen Auftrag; Escape/Abbrechen schließt.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche, blattoptionen } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/maskottchen-klick')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-maskottchen-klick-'))
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
await app.evaluate(async ({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 1050))
await warteAufOberflaeche(page)

const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

await page.click('[aria-label="Arbeitsblatt"]')
await page.waitForTimeout(600)
await page.evaluate(() => window.__selftest.wsMaterialtext(6))
await page.waitForTimeout(2000)
await blattoptionen(page)
await page.locator('label', { hasText: 'Deckblatt' }).first().click()
await page.waitForTimeout(2000)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

const figur = page.locator('.ws-maskottchen-klick .ws-cover-fox').first()
pruefe((await figur.count()) > 0, 'Das Maskottchen im Editor ist anklickbar markiert')
pruefe((await figur.evaluate((e) => getComputedStyle(e).cursor)) === 'pointer', 'Über der Figur zeigt der Zeiger eine Hand')

await figur.click()
await page.waitForTimeout(400)
const fenster = page.locator('[data-maskottchen-fenster]')
pruefe(await fenster.isVisible(), 'Ein Klick öffnet das Fenster „Maskottchen neu generieren"')
const box = await fenster.boundingBox()
const fbox = await figur.boundingBox()
pruefe(Boolean(box && fbox && Math.abs(box.y - (fbox.y + fbox.height / 2)) < 120), 'Das Fenster steht an der Klickstelle')
await page.screenshot({ path: join(out, 'fenster.png') })

await page.keyboard.press('Escape')
await page.waitForTimeout(300)
pruefe(!(await fenster.isVisible().catch(() => false)), 'Escape schließt das Fenster ohne Auftrag')

await figur.click()
await page.waitForTimeout(400)
await page.fill('[data-maskottchen-wunsch]', 'lachend, mit Popcorn')
await page.click('[data-maskottchen-generieren]')
await page.waitForTimeout(1200)
pruefe(
  !(await page
    .locator('[data-maskottchen-fenster]')
    .isVisible()
    .catch(() => false)),
  '„Neu generieren" schließt das Fenster'
)
// Ohne Bild-KI im Test endet der Auftrag mit dieser Meldung – sie zeigt, dass er gestartet wurde
const auftrag = await page.evaluate(() => /Deckblatt-Maskottchen zeichnen|Das Bild konnte nicht erzeugt werden/.test(document.body.innerText))
pruefe(auftrag, 'Der Auftrag „Deckblatt-Maskottchen zeichnen" startet')
await page.screenshot({ path: join(out, 'auftrag.png') })

// Druck bleibt ohne Klick-Markierung
const druck = await page.evaluate(() => {
  try {
    return String(window.__selftest.printHtml())
  } catch (e) {
    return 'FEHLER ' + e
  }
})
console.log(
  '  (Druck: ' +
    druck.length +
    ' Zeichen, Figur ' +
    druck.includes('ws-cover-fox') +
    ', Klick ' +
    druck.includes('class="ws-maskottchen-klick') +
    ', Deckblatt ' +
    druck.includes('ws-cover') +
    (druck.startsWith('FEHLER') ? ', ' + druck.slice(0, 120) : '') +
    ')'
)
pruefe(druck.includes('ws-cover-fox') && !druck.includes('class="ws-maskottchen-klick'), 'Der Druck zeigt das Maskottchen ohne Klick-Markierung')

await app.close()
rmSync(userData, { recursive: true, force: true })
if (problems.length) {
  console.log(`\n${problems.length} Problem(e).`)
  process.exit(1)
}
console.log('\nKlick aufs Maskottchen funktioniert.')
