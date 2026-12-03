// Wache für die Materialübersicht als EXPLORER (03.12.2026, Etappe 1) – OHNE KI (vorher: npm run build).
// Aufruf: node tests/e2e/explorer.mjs <Ausgabeordner>
//
// Geprüft in der Arbeitsblatt-Bibliothek: Baum links mit den Fächern, Adresszeile, Ordner anlegen (Werkzeugleiste),
// Doppelklick öffnet Ordner, Rücktaste eine Ebene hoch, Ausschneiden (Strg+X) + Einfügen (Strg+V) verschiebt,
// Kopieren + Einfügen legt eine Kopie im Zielordner an, F2 benennt um, Rechtsklick-Menü, Mehrfachauswahl mit
// Strg-Klick, Ansicht Details/Symbole (gemerkt), Ziehen auf einen Ordner im Baum, Entf löscht nach Rückfrage.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/explorer')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-explorer-'))
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows()[0]
  if (win) (win.setSize(1500, 1000), win.center())
})

const sichtbar = (loc) => loc.filter({ visible: true })
const shot = (name) => page.screenshot({ path: join(out, `explorer-${name}.png`) })
const eintrag = (name) => sichtbar(page.locator(`[data-explorer-name="${name}"]`))
const inhalt = () => sichtbar(page.locator('[data-explorer-inhalt]')).first()
const flaeche = () => sichtbar(page.locator('.explorer-flaeche')).first()
const adresse = async () => (await sichtbar(page.locator('[data-explorer-adresse]')).first().getAttribute('data-explorer-adresse')) ?? ''
const blatt = (id, name, subjectId, subjectLabel, grade) => ({
  id,
  name,
  stats: { subjectId, subjectLabel, topic: name, grade, schoolTypeName: 'Gymnasium', sheetCount: 1, hasBoard: false },
  payload: {}
})
async function bibliothek() {
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(400)
  const knopf = sichtbar(page.getByRole('button', { name: 'Meine Arbeitsblätter', exact: true }))
  if (await knopf.count()) await knopf.click()
  await sichtbar(page.locator('[data-explorer]')).first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(600)
}
const zaehleBlaetter = (name) => page.evaluate(async (n) => (await window.api.sheets.list()).filter((s) => s.name === n).length, name)

try {
  await warteAufOberflaeche(page)
  await page.evaluate(async () => {
    await window.api.themen.automatik('mathematik', false)
    await window.api.themen.automatik('biologie', false)
  })
  await page.evaluate(
    async (liste) => {
      for (const b of liste) await window.api.sheets.save(b)
    },
    [
      blatt('mat00001', 'Dreiecke konstruieren', 'mathematik', 'Mathematik', 7),
      blatt('mat00002', 'Winkelsummen', 'mathematik', 'Mathematik', 7),
      blatt('mat00003', 'Prozentrechnung', 'mathematik', 'Mathematik', 7),
      blatt('bio00001', 'Die Zelle', 'biologie', 'Biologie', 6)
    ]
  )
  await page.reload()
  await warteAufOberflaeche(page)
  await bibliothek()

  // ---------- Grundansicht
  console.log('\nGrundansicht')
  pruefe((await sichtbar(page.locator('[data-explorer-baum]')).count()) === 1, 'Ordnerbaum links')
  pruefe((await adresse()) === 'Alle Fächer', `Adresszeile „${await adresse()}“`)
  pruefe((await eintrag('Mathematik').count()) === 1 && (await eintrag('Biologie').count()) === 1, 'Fächer als Ordner im Inhalt')
  await eintrag('Mathematik').first().dblclick()
  await page.waitForTimeout(400)
  pruefe((await adresse()) === 'Alle Fächer › Mathematik', 'Doppelklick öffnet das Fach')
  pruefe((await eintrag('Dreiecke konstruieren').count()) === 1, 'Blätter des Fachs sichtbar')

  // ---------- Ordner anlegen
  console.log('\nOrdner')
  await sichtbar(page.locator('[data-explorer-neuer-ordner]')).first().click()
  await page.keyboard.type('Geometrie')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(600)
  pruefe((await eintrag('Geometrie').count()) === 1, 'Neuer Ordner „Geometrie" im Inhalt')
  pruefe((await sichtbar(page.locator('[data-baum-ordner="Geometrie"]')).count()) === 1, 'Neuer Ordner auch im Baum')
  await shot('1-fach')

  // ---------- Ausschneiden + Einfügen (Tasten)
  console.log('\nAusschneiden / Einfügen')
  await eintrag('Dreiecke konstruieren').first().click()
  await eintrag('Winkelsummen').first().click({ modifiers: ['Control'] })
  pruefe((await sichtbar(page.locator('[data-ausgewaehlt="true"]')).count()) === 2, 'Strg-Klick: zwei ausgewählt')
  await page.keyboard.press('Control+x')
  await page.waitForTimeout(200)
  pruefe((await sichtbar(page.locator('[data-ausgeschnitten="true"]')).count()) === 2, 'Ausgeschnittene erscheinen blass')
  await eintrag('Geometrie').first().dblclick()
  await page.waitForTimeout(400)
  pruefe((await adresse()) === 'Alle Fächer › Mathematik › Geometrie', 'Im Ordner Geometrie')
  await flaeche().focus()
  await page.keyboard.press('Control+v')
  await page.waitForTimeout(800)
  pruefe((await eintrag('Dreiecke konstruieren').count()) === 1 && (await eintrag('Winkelsummen').count()) === 1, 'Strg+V: beide liegen jetzt in Geometrie')

  // ---------- Rücktaste, Kopieren + Einfügen
  console.log('\nKopieren')
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(400)
  pruefe((await adresse()) === 'Alle Fächer › Mathematik', 'Rücktaste: eine Ebene höher')
  pruefe((await eintrag('Dreiecke konstruieren').count()) === 0, 'Verschobenes steht nicht mehr oben')
  await eintrag('Prozentrechnung').first().click()
  await page.keyboard.press('Control+c')
  await eintrag('Geometrie').first().click({ button: 'right' })
  await sichtbar(page.locator('[data-explorer-menue]')).first().waitFor({ timeout: 5000 })
  await shot('2-kontextmenue')
  await sichtbar(page.getByRole('menuitem', { name: 'In diesen Ordner einfügen' })).click()
  await page.waitForTimeout(1200)
  pruefe((await zaehleBlaetter('Prozentrechnung (Kopie)')) === 1, 'Kopieren + Einfügen legt eine Kopie an')
  pruefe((await eintrag('Prozentrechnung').count()) === 1, 'Original bleibt im Fach')
  await eintrag('Geometrie').first().dblclick()
  await page.waitForTimeout(500)
  pruefe((await eintrag('Prozentrechnung (Kopie)').count()) === 1, 'Kopie liegt im Zielordner')

  // ---------- F2 umbenennen
  console.log('\nUmbenennen')
  await eintrag('Prozentrechnung (Kopie)').first().click()
  await page.keyboard.press('F2')
  const feld = sichtbar(page.locator('[data-explorer-umbenennen]')).first()
  await feld.fill('Prozente – Übung')
  await feld.press('Enter')
  await page.waitForTimeout(800)
  pruefe((await zaehleBlaetter('Prozente – Übung')) === 1, 'F2: umbenannt')

  // ---------- Ansicht
  console.log('\nAnsicht')
  const vorher = await sichtbar(page.locator('[data-explorer-inhalt]')).first().getAttribute('data-ansicht')
  await sichtbar(page.locator('[data-explorer-ansicht]')).first().locator('label').nth(vorher === 'symbole' ? 0 : 1).click()
  await page.waitForTimeout(300)
  const nachher = await inhalt().getAttribute('data-ansicht')
  pruefe(vorher !== nachher, `Ansicht umgeschaltet (${vorher} → ${nachher})`)
  await shot(`3-${nachher}`)
  await page.reload()
  await warteAufOberflaeche(page)
  await bibliothek()
  pruefe((await inhalt().getAttribute('data-ansicht')) === nachher, 'Ansicht gemerkt')
  if (nachher !== 'details') await sichtbar(page.locator('[data-explorer-ansicht]')).first().locator('label').nth(0).click()

  // ---------- Ziehen auf einen Ordner im Baum
  console.log('\nZiehen')
  // Der zuletzt geöffnete Ordner ist gemerkt (Geometrie) – über den Baum ins Fach
  pruefe((await adresse()) === 'Alle Fächer › Mathematik › Geometrie', `Zuletzt geöffneter Ordner gemerkt (${await adresse()})`)
  await sichtbar(page.locator('[data-baum-fach="mathematik"] .explorer-baum-name')).first().click()
  await page.waitForTimeout(400)
  await sichtbar(page.locator('[data-baum-fach="mathematik"] [aria-label="Aufklappen"]')).first().click().catch(() => null)
  await page.waitForTimeout(300)
  await eintrag('Prozentrechnung').first().dragTo(sichtbar(page.locator('[data-baum-ordner="Geometrie"]')).first())
  await page.waitForTimeout(800)
  pruefe((await eintrag('Prozentrechnung').count()) === 0, 'Gezogen auf den Ordner im Baum: verschoben')

  // ---------- Entf löscht nach Rückfrage
  console.log('\nLöschen')
  await eintrag('Geometrie').first().dblclick()
  await page.waitForTimeout(400)
  await eintrag('Prozente – Übung').first().click()
  await page.keyboard.press('Delete')
  await sichtbar(page.locator('[data-explorer-loeschen]')).first().waitFor({ timeout: 5000 })
  await sichtbar(page.locator('[data-explorer-loeschen-ja]')).first().click()
  await page.waitForTimeout(800)
  pruefe((await zaehleBlaetter('Prozente – Übung')) === 0, 'Entf + Rückfrage: gelöscht')
  await shot('4-ordner')

  const echt = errors.filter((e) => !/favicon|ResizeObserver/.test(e))
  pruefe(echt.length === 0, `Keine Fehler in der Konsole${echt.length ? `: ${echt.slice(0, 3).join(' | ')}` : ''}`)
} catch (e) {
  pruefe(false, `Ablauf abgebrochen – ${e.message.split(String.fromCharCode(10)).slice(0, 4).join(' | ')}`)
  await shot('abbruch').catch(() => null)
} finally {
  await app.close().catch(() => null)
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`Probleme: ${problems.join(' | ')}`)
  process.exit(1)
}
console.log('Alles in Ordnung.')
