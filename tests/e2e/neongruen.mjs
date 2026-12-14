// Knopf „Neongrün entfernen" an Bausteinen mit Bildern (14.12.2026)
// Aufruf: node tests/e2e/neongruen.mjs <ausgabeordner> [ipad]
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/neongruen')
const ipad = process.argv[3] === 'ipad'
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-neongruen-'))

const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
  await app.evaluate(({ BrowserWindow }, gr) => BrowserWindow.getAllWindows()[0]?.setSize(gr[0], gr[1]), ipad ? [820, 1180] : [1500, 1000])
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.wsMaterialtext(1))
  await page.waitForTimeout(1500)
  // Bild: weißer Rand, Figur in Hautfarbe, Neongrün-Fleck in der Mitte; zweites Bild ohne Grün
  await page.evaluate(() => {
    const bild = (gruen) => {
      const c = document.createElement('canvas')
      c.width = 200
      c.height = 160
      const x = c.getContext('2d')
      x.fillStyle = '#ffffff'
      x.fillRect(0, 0, 200, 160)
      x.fillStyle = '#ebbea0'
      x.fillRect(40, 30, 120, 100)
      if (gruen) {
        x.fillStyle = '#00b140'
        x.fillRect(80, 60, 40, 40)
      }
      return c.toDataURL('image/png')
    }
    const ws = structuredClone(window.__selftest.worksheetJetzt())
    ws.sheets[0].blocks.push({ id: 'g1', type: 'image', description: 'Figur mit Greenscreen-Rest', image: { dataUrl: bild(true) }, widthPercent: 40 })
    ws.sheets[0].blocks.push({ id: 'g2', type: 'image', description: 'Figur ohne Grün', image: { dataUrl: bild(false) }, widthPercent: 40 })
    window.__selftest.setWorksheet(ws)
  })
  await page.waitForTimeout(2500)
  const alle = page.locator('[data-neongruen-entfernen]')
  pruefe((await alle.count()) === 1, `Knopf erscheint genau einmal – nur am Bild mit Neongrün (${await alle.count()})`)
  const vorher = await page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks.find((b) => b.id === 'g1').image.dataUrl)
  const rahmen = page
    .locator('.ws-editor-pages .editor-block')
    .filter({ has: page.locator('[data-neongruen-entfernen]') })
    .first()
  await rahmen.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await rahmen.hover()
  await page.screenshot({ path: join(out, '1-knopf.png') })
  await alle.first().evaluate((el) => el.click())
  await page
    .waitForFunction((alt) => window.__selftest.worksheetJetzt().sheets[0].blocks.find((b) => b.id === 'g1').image.dataUrl !== alt, vorher, { timeout: 10000 })
    .catch(() => undefined)
  const pixel = await page.evaluate(async () => {
    const url = window.__selftest.worksheetJetzt().sheets[0].blocks.find((b) => b.id === 'g1').image.dataUrl
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    const x = c.getContext('2d')
    x.drawImage(img, 0, 0)
    const p = (a, b) => [...x.getImageData(a, b, 1, 1).data]
    return { mitte: p(100, 80), figur: p(50, 40), rand: p(5, 5) }
  })
  pruefe(pixel.mitte[3] === 0, `Neongrün ist durchsichtig (${pixel.mitte})`)
  pruefe(pixel.figur[3] === 255 && pixel.figur[0] > 200, `Figur bleibt (${pixel.figur})`)
  pruefe(pixel.rand.join() === '255,255,255,255', `Weißer Rand bleibt (${pixel.rand})`)
  await page.waitForTimeout(800)
  pruefe((await alle.count()) === 0, 'Knopf verschwindet danach')
  await page.screenshot({ path: join(out, '2-entfernt.png') })
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(800)
  const zurueck = await page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks.find((b) => b.id === 'g1').image.dataUrl)
  pruefe(zurueck === vorher, 'Strg+Z holt das ursprüngliche Bild zurück')
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

console.log(problems.length ? `\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
