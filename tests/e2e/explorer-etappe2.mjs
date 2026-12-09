// Wache für den EXPLORER, Etappe 2 (09.12.2026) – OHNE KI (vorher: npm run build).
// Aufruf: node tests/e2e/explorer-etappe2.mjs <Ausgabeordner>
//
// Abgestimmt 03.12.2026: EIN Ordnerbaum für alle Programme. Etappe 2 bringt Tafelbild und Rückmeldung in den Explorer
// (vorher eigene Themen-Bibliothek), die Rückmeldungen in die gemeinsame Materialliste und die Seite „Themenbereiche"
// als Explorer über alle Arten. Übernommen werden der von Hand gewählte Bereich aus dem Dokument (meta.themenbereich)
// und die Absprache 23.10.2026: eine Rückmeldung zu einem Material steht bei diesem Material, verschoben zieht es mit.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/explorer-etappe2')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-explorer2-'))
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1000))
const sichtbar = (l) => l.filter({ visible: true })
const eintrag = (name) => sichtbar(page.locator(`[data-explorer-name="${name}"]`))
const adresse = async () => (await sichtbar(page.locator('[data-explorer-adresse]')).first().getAttribute('data-explorer-adresse')) ?? ''
const shot = (n) => page.screenshot({ path: join(out, `${n}.png`) })
const zuordnung = (k) => page.evaluate(async (x) => (await window.api.themen.list()).zuordnungen[x] ?? null, k)
async function bibliothek(programm, knopfName) {
  await page.click(`[aria-label="${programm}"]`)
  await page.waitForTimeout(500)
  const knopf = sichtbar(page.getByRole('button', { name: knopfName, exact: true }))
  if (await knopf.count()) await knopf.first().click()
  await sichtbar(page.locator('[data-explorer]')).first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(800)
}
async function hinein(...namen) {
  for (const n of namen) {
    // Ein einzelnes Fach öffnet der Explorer gleich
    if ((await adresse()).split(' › ').includes(n)) continue
    await eintrag(n).first().dblclick()
    await page.waitForTimeout(400)
  }
}

try {
  await warteAufOberflaeche(page)
  const am = new Date().toISOString()
  await page.evaluate(async (am) => {
    await window.api.themen.automatik('biologie', false)
    await window.api.themen.bereich({ id: 'b-oeko', fachId: 'biologie', name: 'Ökologie' })
    await window.api.themen.bereich({ id: 'b-evo', fachId: 'biologie', name: 'Evolution' })
    await window.api.sheets.save({
      id: 'bio00001',
      name: 'Nahrungsketten',
      stats: { subjectId: 'biologie', subjectLabel: 'Biologie', topic: 'Nahrungsketten', grade: 6, schoolTypeName: 'Gymnasium', sheetCount: 1, hasBoard: false },
      payload: {}
    })
    await window.api.sheets.save({
      id: 'bio00002',
      name: 'Darwins Finken',
      stats: { subjectId: 'biologie', subjectLabel: 'Biologie', topic: 'Evolution', grade: 6, schoolTypeName: 'Gymnasium', sheetCount: 1, hasBoard: false },
      payload: {}
    })
    await window.api.themen.zuordnen({
      'arbeitsblatt:bio00001': { bereichId: 'b-oeko', von: 'hand', am },
      'arbeitsblatt:bio00002': { bereichId: 'b-evo', von: 'hand', am }
    })
    // Rückmeldung zum Blatt (ohne eigene Zuordnung) und eine ohne Material
    await window.api.rueckmeldungen.save({
      id: 'rm000001',
      name: 'Rückmeldung Nahrungsketten',
      stats: { subjectId: 'biologie', subjectLabel: 'Biologie', grade: 6, thema: 'Nahrungsketten', quelleArt: 'arbeitsblatt', quelleId: 'bio00001', abgaben: 2, fertig: 1 },
      payload: { meta: { subjectId: 'biologie' }, grundlage: { art: 'arbeitsblatt', docId: 'bio00001', titel: 'Nahrungsketten' }, abgaben: [] }
    })
    // Tafelbild mit altem, im Dokument gespeichertem Bereich
    await window.api.tafelbilder.save({
      id: 'tb000001',
      name: 'Die Zelle an der Tafel',
      stats: { subjectId: 'biologie', subjectLabel: 'Biologie', grade: 6, thema: 'Zelle', themenbereich: 'Zellbiologie', hatTafel: true },
      payload: { meta: { subjectId: 'biologie', themenbereich: 'Zellbiologie' } }
    })
  }, am)
  await page.reload()
  await warteAufOberflaeche(page)

  // ---------- Rückmeldung im Explorer
  console.log('\nRückmeldung')
  await bibliothek('Rückmeldung', 'Meine Rückmeldungen')
  pruefe((await sichtbar(page.locator('[data-explorer="rueckmeldung"]')).count()) === 1, 'Meine Rückmeldungen ist ein Explorer')
  pruefe((await sichtbar(page.locator('[data-explorer-baum]')).count()) === 1, 'Ordnerbaum links')
  await page.waitForTimeout(800)
  const zRm = await zuordnung('rueckmeldung:rm000001')
  pruefe(zRm?.bereichId === 'b-oeko', `Rückmeldung steht beim Blatt in „Ökologie" (${JSON.stringify(zRm)})`)
  await hinein('Biologie', 'Ökologie')
  pruefe((await adresse()).endsWith('Biologie › Ökologie'), `Adresse „${await adresse()}"`)
  pruefe((await eintrag('Rückmeldung Nahrungsketten').count()) === 1, 'Die Rückmeldung liegt im Ordner')
  await shot('1-rueckmeldung')
  // Verschieben: Ausschneiden, in „Evolution" einfügen – das Blatt zieht mit
  await eintrag('Rückmeldung Nahrungsketten').first().click()
  await page.keyboard.press('Control+x')
  // „Evolution" hat noch keine Rückmeldung – sichtbar mit „alle Materialien"
  await sichtbar(page.locator('.mantine-SegmentedControl-label', { hasText: 'alle Materialien' })).first().click()
  await page.waitForTimeout(300)
  await sichtbar(page.locator('.explorer-flaeche')).first().focus()
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(400)
  await hinein('Evolution')
  await sichtbar(page.locator('.explorer-flaeche')).first().focus()
  await page.keyboard.press('Control+v')
  await page.waitForTimeout(1000)
  const zRm2 = await zuordnung('rueckmeldung:rm000001')
  const zBl2 = await zuordnung('arbeitsblatt:bio00001')
  pruefe(zRm2?.bereichId === 'b-evo', 'Rückmeldung nach „Evolution" verschoben')
  pruefe(zBl2?.bereichId === 'b-evo', `Das Blatt zieht mit (${zBl2?.bereichId})`)

  // ---------- Tafelbild im Explorer
  console.log('\nTafelbild')
  await bibliothek('Tafelbilder', 'Meine Tafelbilder')
  pruefe((await sichtbar(page.locator('[data-explorer="tafelbild"]')).count()) === 1, 'Meine Tafelbilder ist ein Explorer')
  await page.waitForTimeout(1000)
  const zTb = await zuordnung('tafelbild:tb000001')
  const bereiche = await page.evaluate(async () => (await window.api.themen.list()).bereiche.map((b) => [b.id, b.name]))
  const zell = bereiche.find(([, n]) => n === 'Zellbiologie')
  pruefe(Boolean(zell) && zTb?.bereichId === zell[0] && zTb?.von === 'hand', 'Alter Bereich aus dem Dokument übernommen („Zellbiologie", von Hand)')
  await hinein('Biologie', 'Zellbiologie')
  pruefe((await eintrag('Die Zelle an der Tafel').count()) === 1, 'Tafelbild liegt im Ordner „Zellbiologie"')
  await shot('2-tafelbild')

  // ---------- Themenübersicht: Explorer über alle Arten
  console.log('\nThemenübersicht')
  await page.evaluate(() => window.__selftest?.oeffneModul?.('themen'))
  if (!(await sichtbar(page.locator('[data-explorer="alle"]')).count())) {
    await page.click('[aria-label="Einstellungen"]').catch(() => undefined)
    await page.waitForTimeout(500)
    await sichtbar(page.locator('[data-einstellungen-themen]')).first().getByRole('button', { name: 'Öffnen' }).click()
  }
  await sichtbar(page.locator('[data-explorer="alle"]')).first().waitFor({ timeout: 10000 })
  pruefe(true, 'Themenbereiche-Seite ist ein Explorer über alle Arten')
  await page.waitForTimeout(800)
  if ((await adresse()) !== 'Alle Fächer') {
    const hoch = sichtbar(page.locator('[data-explorer-adresse] button, [data-explorer-hoch]')).first()
    if (await hoch.count()) await hoch.click()
  }
  await hinein('Biologie', 'Evolution')
  pruefe(
    (await eintrag('Rückmeldung Nahrungsketten').count()) === 1 && (await eintrag('Nahrungsketten').count()) === 1,
    'Blatt und Rückmeldung nebeneinander in „Evolution"'
  )
  await shot('3-themenuebersicht')

  // ---------- Elternbriefe: eigener Zweig, Schuljahr › Klasse
  console.log('\nElternbriefe')
  await page.evaluate(async () => {
    await window.api.elternbriefe.save({ id: 'eb000001', name: 'Wandertag 5a', stats: { subjectLabel: 'Klasse 5a', thema: 'Wandertag' }, payload: {} })
    await window.api.elternbriefe.save({ id: 'eb000002', name: 'Elternabend', stats: { subjectLabel: 'Elternbriefe', thema: 'Elternabend' }, payload: {} })
  })
  await page.evaluate(() => window.__selftest?.oeffneModul?.('home'))
  await page.waitForTimeout(500)
  await page.evaluate(() => window.__selftest?.oeffneModul?.('themen'))
  await sichtbar(page.locator('[data-explorer="alle"]')).first().waitFor({ timeout: 10000 })
  await page.waitForTimeout(1200)
  await sichtbar(page.locator('[data-explorer-adresse] .explorer-adresse-teil')).first().click()
  await page.waitForTimeout(500)
  pruefe((await eintrag('Elternbriefe').count()) === 1, 'Unter den Fächern: Ordner „Elternbriefe"')
  pruefe((await sichtbar(page.locator('[data-baum-sonder="eltern"]')).count()) === 1, 'Elternbriefe auch im Baum')
  await hinein('Elternbriefe')
  const jahr = (await sichtbar(page.locator('[data-explorer-art="sonder"]')).first().getAttribute('data-explorer-name')) ?? ''
  pruefe(/^Schuljahr 20\d\d\/\d\d$/.test(jahr), `Darunter das Schuljahr („${jahr}")`)
  await hinein(jahr)
  pruefe((await eintrag('Klasse 5a').count()) === 1 && (await eintrag('Ohne Klasse').count()) === 1, 'Darunter die Klassen (5a, ohne Klasse)')
  await hinein('Klasse 5a')
  pruefe((await adresse()) === `Alle Fächer › Elternbriefe › ${jahr} › Klasse 5a`, `Adresse „${await adresse()}"`)
  pruefe((await eintrag('Wandertag 5a').count()) === 1, 'Der Brief liegt in seiner Klasse')
  await shot('4-elternbriefe')
  // Sonderordner lassen sich nicht ausschneiden oder löschen – das Menü bietet nur „Öffnen"
  await eintrag('Wandertag 5a').first().click({ button: 'right' })
  const menue = sichtbar(page.locator('[data-explorer-menue]')).first()
  await menue.waitFor({ timeout: 5000 })
  const punkte = await menue.locator('[role="menuitem"]').allInnerTexts()
  pruefe(punkte.length === 1 && /Öffnen/.test(punkte[0]), `Menü am Brief: nur Öffnen (${punkte.join(' | ')})`)
  await page.keyboard.press('Escape')
  await sichtbar(page.locator('.explorer-flaeche')).first().focus()
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(300)
  pruefe((await adresse()) === `Alle Fächer › Elternbriefe › ${jahr}`, 'Rücktaste: eine Ebene höher')
  await hinein('Klasse 5a')
  await eintrag('Wandertag 5a').first().dblclick()
  await page.waitForTimeout(1500)
  pruefe((await sichtbar(page.locator('[data-explorer="alle"]')).count()) === 0, 'Doppelklick öffnet den Brief im Programm Elternbrief')
} catch (e) {
  pruefe(false, `Abbruch – ${String(e.message).split('\n')[0]}`)
  await shot('abbruch').catch(() => null)
} finally {
  await app.close().catch(() => null)
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`${problems.length} Problem(e):\n - ${problems.join('\n - ')}`)
  process.exit(1)
}
console.log('Alles in Ordnung.')
