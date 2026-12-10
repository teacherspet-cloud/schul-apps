// Wache für den EXPLORER, Etappe 4 (09./10.12.2026) – OHNE KI (vorher: npm run build).
// Aufruf: node tests/e2e/explorer-etappe4.mjs <Ausgabeordner>
//
// Abgestimmt 03.12.2026: Papierkorb (30 Tage) und Verknüpfungen.
//  - Verknüpfung: Strg+C, im Zielordner „Als Verknüpfung einfügen" – das Material bleibt in seinem Ordner und erscheint
//    zusätzlich (Pfeil); „Original anzeigen" springt hin; Entf entfernt nur die Verknüpfung.
//  - Papierkorb: Löschen fragt mit Hinweis auf den Papierkorb; das Material steht dann im Zweig „Papierkorb";
//    Doppelklick stellt es samt Ordner wieder her; „Endgültig löschen" mit Rückfrage.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/explorer-etappe4')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-explorer4-'))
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
const flaeche = () => sichtbar(page.locator('.explorer-flaeche')).first()
const themen = () => page.evaluate(async () => await window.api.themen.list())
const blaetter = () => page.evaluate(async () => (await window.api.sheets.list()).map((b) => b.name))
async function hinein(...namen) {
  for (const n of namen) {
    if ((await adresse()).split(' › ').includes(n)) continue
    await eintrag(n).first().dblclick()
    await page.waitForTimeout(400)
  }
}
async function nachOben() {
  await sichtbar(page.locator('[data-explorer-adresse] .explorer-adresse-teil')).first().click()
  await page.waitForTimeout(300)
}
const blatt = (id, name) => ({
  id,
  name,
  stats: { subjectId: 'biologie', subjectLabel: 'Biologie', topic: name, grade: 6, schoolTypeName: 'Gymnasium', sheetCount: 1, hasBoard: false },
  payload: {}
})

try {
  await warteAufOberflaeche(page)
  const am = new Date().toISOString()
  await page.evaluate(
    async ({ am, a, b }) => {
      await window.api.themen.automatik('biologie', false)
      await window.api.themen.bereich({ id: 'b-oeko', fachId: 'biologie', name: 'Ökologie' })
      await window.api.themen.bereich({ id: 'b-evo', fachId: 'biologie', name: 'Evolution' })
      await window.api.sheets.save(a)
      await window.api.sheets.save(b)
      await window.api.themen.zuordnen({
        'arbeitsblatt:bio00001': { bereichId: 'b-oeko', von: 'hand', am },
        'arbeitsblatt:bio00002': { bereichId: 'b-evo', von: 'hand', am }
      })
    },
    { am, a: blatt('bio00001', 'Nahrungsnetz Wald'), b: blatt('bio00002', 'Darwins Finken') }
  )
  await page.reload()
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(500)
  const knopf = sichtbar(page.getByRole('button', { name: 'Meine Arbeitsblätter', exact: true }))
  if (await knopf.count()) await knopf.first().click()
  await sichtbar(page.locator('[data-explorer]')).first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(800)

  // ---------- Verknüpfung
  console.log('\nVerknüpfung')
  await hinein('Biologie', 'Ökologie')
  await eintrag('Nahrungsnetz Wald').first().click()
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(300)
  await hinein('Evolution')
  await flaeche().click({ button: 'right', position: { x: 300, y: 260 } })
  const menue = sichtbar(page.locator('[data-explorer-menue]')).first()
  await menue.waitFor({ timeout: 5000 })
  await menue.locator('[data-explorer-verknuepfung-einfuegen]').click()
  await page.waitForTimeout(700)
  const t1 = await themen()
  pruefe(JSON.stringify(t1.verknuepfungen?.['b-evo']) === '["arbeitsblatt:bio00001"]', 'Verknüpfung in „Evolution" gespeichert')
  pruefe(t1.zuordnungen['arbeitsblatt:bio00001']?.bereichId === 'b-oeko', 'Das Material bleibt in „Ökologie"')
  const link = eintrag('Nahrungsnetz Wald').first()
  pruefe((await link.count()) === 1 && (await link.locator('[data-explorer-link]').count()) === 1, 'In „Evolution" erscheint es mit Verknüpfungs-Pfeil')
  await shot('1-verknuepfung')
  // Original anzeigen
  await link.click({ button: 'right' })
  await sichtbar(page.locator('[data-explorer-original]')).first().click()
  await page.waitForTimeout(500)
  pruefe((await adresse()).endsWith('Biologie › Ökologie'), `„Original anzeigen" springt nach „Ökologie" (${await adresse()})`)
  // Entf an der Verknüpfung: nur die Verknüpfung weg
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(300)
  await hinein('Evolution')
  await eintrag('Nahrungsnetz Wald').first().click()
  await page.keyboard.press('Delete')
  await page.waitForTimeout(700)
  pruefe((await eintrag('Nahrungsnetz Wald').count()) === 0, 'Entf entfernt die Verknüpfung')
  pruefe((await blaetter()).includes('Nahrungsnetz Wald'), 'Das Material selbst bleibt')

  // ---------- Papierkorb
  console.log('\nPapierkorb')
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(300)
  await hinein('Ökologie')
  await eintrag('Nahrungsnetz Wald').first().click()
  await page.keyboard.press('Delete')
  const frage = sichtbar(page.locator('[data-explorer-loeschen]')).first()
  await frage.waitFor({ timeout: 5000 })
  pruefe(/Papierkorb/.test(await frage.innerText()), 'Rückfrage nennt den Papierkorb')
  await sichtbar(page.locator('[data-explorer-loeschen-ja]')).first().click()
  await page.waitForTimeout(1000)
  pruefe(!(await blaetter()).includes('Nahrungsnetz Wald'), 'Blatt aus der Ablage gelöscht')
  const korb = await page.evaluate(async () => await window.api.papierkorb.list())
  pruefe(korb.length === 1 && korb[0].name === 'Nahrungsnetz Wald', 'Es liegt im Papierkorb')
  await nachOben()
  pruefe((await sichtbar(page.locator('[data-baum-sonder="papierkorb"]')).count()) === 1, 'Zweig „Papierkorb" im Baum')
  await hinein('Papierkorb')
  const geloescht = eintrag('Nahrungsnetz Wald').first()
  pruefe((await geloescht.count()) === 1, 'Im Papierkorb sichtbar')
  pruefe(/endgültig weg ab/.test((await geloescht.getAttribute('title')) ?? ''), 'Hinweis „endgültig weg ab …"')
  await shot('2-papierkorb')
  await geloescht.dblclick()
  await page.waitForTimeout(1200)
  pruefe((await blaetter()).includes('Nahrungsnetz Wald'), 'Doppelklick stellt es wieder her')
  const t2 = await themen()
  pruefe(t2.zuordnungen['arbeitsblatt:bio00001']?.bereichId === 'b-oeko', 'Wieder in seinem Ordner „Ökologie"')
  pruefe((await page.evaluate(async () => await window.api.papierkorb.list())).length === 0, 'Papierkorb leer')
  // Endgültig löschen
  await page.evaluate(async () => await window.api.sheets.delete('bio00002'))
  await page.reload()
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(500)
  if (await knopf.count()) await knopf.first().click()
  await sichtbar(page.locator('[data-explorer]')).first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(800)
  await nachOben()
  await hinein('Papierkorb')
  await eintrag('Darwins Finken').first().click({ button: 'right' })
  await sichtbar(page.locator('[data-explorer-endgueltig]')).first().click()
  await sichtbar(page.locator('[data-explorer-endgueltig-ja]')).first().click()
  await page.waitForTimeout(800)
  pruefe((await page.evaluate(async () => await window.api.papierkorb.list())).length === 0, 'Endgültig gelöscht (mit Rückfrage)')
  pruefe(!(await blaetter()).includes('Darwins Finken'), '… und nicht wiederhergestellt')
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
