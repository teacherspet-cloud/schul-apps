// Wache für den freien Baustein „Gestaltet" (14.12.2026, Etappe 2) – mit KI-ATTRAPPE (vorher: npx electron-vite build).
// Aufruf: node tests/e2e/gestaltet-baustein.mjs <Ausgabeordner> [ipad]
//
// Ablauf: „Eigener Baustein mit KI …" → Wunsch Domino + Comic + Wortgitter → Vorschau mit Karten, Gitter, Bildplatz →
// Bildwahl öffnet sich → Einfügen → auf dem Blatt: Raster, Bildknopf, Lösungsansicht markiert das Gitter.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/gestaltet-baustein')
const ipad = process.argv[3] === 'ipad'
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-gestaltet-'))

const feld = (patch) => ({ art: 'text', text: '', loesung: '', breite: 1, hoeheMm: 0, rahmen: '', ausrichtung: '', betont: false, bild: '', ...patch })
const FREI = {
  position: 0,
  title: 'Tier-Domino',
  anweisung: '**Schneide** die Karten aus und **lege** sie in die richtige Reihenfolge.',
  spalten: 4,
  karten: true,
  felder: [
    feld({ text: 'START', betont: true, ausrichtung: 'mitte', loesung: 'START – dog – cat – ZIEL' }),
    feld({ text: 'Hund' }),
    feld({ text: 'dog' }),
    feld({ text: 'Katze' }),
    feld({ text: 'cat' }),
    feld({ text: 'Maus' }),
    feld({ text: 'mouse' }),
    feld({ text: 'ZIEL', betont: true, ausrichtung: 'mitte' }),
    feld({ art: 'bild', bild: 'ein Hund, der einen Ball fängt', hoeheMm: 35, breite: 2 }),
    feld({ art: 'sprechblase', text: '', breite: 2, hoeheMm: 20 }),
    feld({ art: 'gitter', loesung: 'Dog, Cat, Mouse, Horse', breite: 4 })
  ]
}
const attrappe = join(userData, 'ki-attrappe.json')
writeFileSync(
  attrappe,
  JSON.stringify({
    verzoegerungMs: 500,
    antworten: { eigener_baustein: { rueckfragen: [], hinweis: 'Domino, Comicbild und Wortgitter als gestalteter Baustein.', bausteine: [], frei: FREI } }
  })
)

const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

const app = await electron.launch({
  args: ['.', `--user-data-dir=${userData}`],
  env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: attrappe }
})
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
  await app.evaluate(({ BrowserWindow }, gr) => BrowserWindow.getAllWindows()[0]?.setSize(gr[0], gr[1]), ipad ? [820, 1180] : [1500, 1000])
  await warteAufOberflaeche(page)

  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.wsMaterialtext(3))
  await page.waitForTimeout(1500)
  await page.evaluate(() => {
    const ws = structuredClone(window.__selftest.worksheetJetzt())
    ws.sheets[0].blocks.push({ id: 'm1', type: 'infoBox', variant: 'merke', title: 'Merke', body: 'Merke A: Tiere auf Englisch.' })
    window.__selftest.setWorksheet(ws)
  })
  await page.waitForTimeout(2000)

  const rahmen = page.locator('.ws-editor-pages .editor-block', { hasText: 'Merke A' }).last()
  await rahmen.scrollIntoViewIfNeeded()
  await rahmen.hover()
  await page.waitForTimeout(300)
  await rahmen.locator('[aria-label="Weitere Aktionen"]').first().click()
  await page.getByRole('menuitem', { name: 'Darunter einfügen' }).click()
  await page.waitForTimeout(400)
  const handMenue = await page.locator('[role="menuitem"]').allInnerTexts()
  pruefe(!handMenue.some((t) => /Gestalteter Baustein/.test(t)), 'Der freie Baustein steht nicht als leere Art im Menü')
  await page.locator('[data-menue-eigener]').last().click()
  await page.locator('[data-eigen-wunsch]').fill('Tier-Domino zum Ausschneiden, dazu ein Comicbild mit Sprechblase und ein Wortgitter')
  await page.locator('[data-eigen-los]').click()

  await page.locator('[data-eigen-vorschau]').waitFor({ timeout: 15000 })
  await page.waitForTimeout(800)
  const v = page.locator('[data-eigen-vorschau]')
  pruefe((await v.locator('.ws-gestaltet-karten').count()) >= 1, 'Vorschau: Karten zum Ausschneiden')
  pruefe((await v.locator('.ws-gestaltet-gitter td').count()) >= 64, 'Vorschau: Wortgitter von der App gebaut (mind. 8 × 8)')
  pruefe((await v.locator('[data-gestaltet-bild-offen]').count()) >= 1, 'Vorschau: Bildplatz offen')
  pruefe((await v.locator('.ws-gestaltet-blase').count()) >= 1, 'Vorschau: Sprechblase')
  pruefe((await page.locator('[data-eigen-bilder]').innerText()).includes('0 von 1'), 'Bilderliste: 0 von 1 gesetzt')
  await page.screenshot({ path: join(out, '1-vorschau.png') })
  await page.locator('[data-eigen-bild-waehlen]').click()
  await page.waitForTimeout(800)
  const tabs = await page.getByRole('tab').allInnerTexts()
  pruefe(tabs.some((t) => /Online|Suche/i.test(t)) && tabs.some((t) => /KI/.test(t)), `Bildwahl bietet Suche und KI-Bild (${tabs.join(', ')})`)
  await page.screenshot({ path: join(out, '2-bildwahl.png') })
  await page.locator('.mantine-Modal-close').last().click()
  await page.waitForTimeout(500)

  const knopf = await page.locator('[data-eigen-einfuegen]').boundingBox()
  const hoehe = await page.evaluate(() => window.innerHeight)
  pruefe(Boolean(knopf) && knopf.y + knopf.height <= hoehe, '„Einfügen“ ist ohne Rollen zu sehen')
  await page.locator('[data-eigen-einfuegen]').click()
  await page.waitForTimeout(1500)

  const typen = await page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks.map((b) => b.type))
  pruefe(typen[typen.length - 1] === 'gestaltet', `Eingefügt unter dem Merkkasten (${typen.join(', ')})`)
  const blatt = page.locator('.ws-editor-pages')
  pruefe((await blatt.locator('.ws-gestaltet-karten').count()) >= 1, 'Blatt zeigt das Raster')
  const bildKnopf = blatt.locator('[data-gestaltet-bild-waehlen]').first()
  await bildKnopf.scrollIntoViewIfNeeded()
  pruefe(await bildKnopf.isVisible(), 'Blatt: Bildplatz mit Knopf „Bild suchen oder erzeugen …“')
  await page.screenshot({ path: join(out, '3-blatt.png') })
  await bildKnopf.click()
  await page.waitForTimeout(800)
  pruefe((await page.getByRole('tab').count()) >= 3, 'Knopf auf dem Blatt öffnet die Bildwahl')
  await page.locator('.mantine-Modal-close').last().click()
  await page.waitForTimeout(400)

  // Bild setzen (wie nach der Wahl) → Platz verschwindet
  await page.evaluate(() => {
    const ws = structuredClone(window.__selftest.worksheetJetzt())
    const g = ws.sheets[0].blocks.find((b) => b.type === 'gestaltet')
    const f = g.felder.find((x) => x.art === 'bild')
    f.bild.dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    window.__selftest.setWorksheet(ws)
  })
  await page.waitForTimeout(1200)
  pruefe(
    (await blatt.locator('[data-gestaltet-bild-offen]').count()) === 0 && (await blatt.locator('img.ws-gestaltet-bild').count()) >= 1,
    'Gesetztes Bild erscheint'
  )

  // Lösungsansicht
  const loesung = page.locator('label[for$="-key"]').first()
  if (await loesung.count()) {
    await loesung.click()
    await page.waitForTimeout(1500)
    pruefe((await page.locator('.ws-gestaltet-treffer').count()) >= 10, 'Lösungsansicht markiert die Wörter im Gitter')
    await page.screenshot({ path: join(out, '4-loesung.png') })
  } else pruefe(false, 'Umschalter zur Lösungsansicht gefunden')
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

console.log(problems.length ? `\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
