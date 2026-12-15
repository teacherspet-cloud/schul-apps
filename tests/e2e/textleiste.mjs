/**
 * Textleiste beim Bearbeiten (15.12.2026) – im echten Programm:
 * Klick in ein Textfeld des Blatts → formatiertes Feld mit Leiste; Wort markieren, fett, rot, größer;
 * Formel einfügen; Verlassen speichert im Textformat; erneut öffnen zeigt die Formatierung; Druck-HTML trägt sie.
 *
 * Aufruf: node tests/e2e/textleiste.mjs [Ausgabeordner]   (vorher: node scripts/bauen.mjs)
 */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/textleiste')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-textleiste-'))
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1050))
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.wsMaterialtext(4))
  await page.waitForTimeout(2500)
  await page.waitForSelector('.ws-editor-pages .rt-editable', { timeout: 20000 })

  // Ein Textfeld mit längerem Text (Material oder Aufgabe)
  // Fließtext (Überschriften sind schon fett – dort schaltet „Fett" aus)
  const feld = page.locator('.ws-editor-pages .ws-paragraph .rt-editable').first()
  await feld.scrollIntoViewIfNeeded()
  const vorher = (await feld.innerText()).trim()
  const box = await feld.boundingBox()
  await page.mouse.click(box.x + 8, box.y + 6)
  await page.waitForSelector('[data-rt-editor]', { timeout: 5000 })
  const leiste = page.locator('.rt-leiste')
  pruefe(await leiste.isVisible(), 'Leiste erscheint beim Klick ins Feld')
  const lage = await page.evaluate(() => {
    const l = document.querySelector('.rt-leiste').getBoundingClientRect()
    const f = document.querySelector('[data-rt-editor]').getBoundingClientRect()
    return { leisteUnten: l.bottom, feldOben: f.top, leisteOben: l.top, feldUnten: f.bottom }
  })
  pruefe(lage.leisteUnten <= lage.feldOben + 1 || lage.leisteOben >= lage.feldUnten - 1, 'Leiste verdeckt das Feld nicht')
  const editorText = (await page.locator('[data-rt-editor]').innerText()).trim()
  pruefe(!/\*\*|\$/.test(editorText), 'Feld zeigt formatierten Text, keine Marken')
  await page.screenshot({ path: join(out, '1-leiste.png') })

  // Erstes Wort markieren
  const wort = await page.evaluate(() => {
    const ed = document.querySelector('[data-rt-editor]')
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const m = /\p{L}{4,}/u.exec(n.nodeValue)
      if (m) {
        const r = document.createRange()
        r.setStart(n, m.index)
        r.setEnd(n, m.index + m[0].length)
        const s = getSelection()
        s.removeAllRanges()
        s.addRange(r)
        return m[0]
      }
    }
    return null
  })
  pruefe(Boolean(wort), `Wort markiert: ${wort}`)
  await page.getByRole('button', { name: 'Fett (Strg+B)' }).click()
  await page.getByRole('button', { name: 'Textfarbe' }).click()
  await page.getByRole('button', { name: '#c62828' }).click()
  await page.locator('.rt-leiste select[aria-label="Schriftgröße"]').selectOption('1.5')
  pruefe(
    await page.locator('[data-rt-editor]').evaluate((e) => getSelection().rangeCount > 0 && e.contains(getSelection().anchorNode)),
    'Markierung bleibt nach Größe im Feld'
  )
  pruefe((await page.getByRole('button', { name: 'Fett (Strg+B)' }).getAttribute('aria-pressed')) === 'true', 'Fett-Knopf zeigt den Zustand')

  // Formel am Ende einfügen
  await page.evaluate(() => {
    const ed = document.querySelector('[data-rt-editor]')
    const r = document.createRange()
    r.selectNodeContents(ed)
    r.collapse(false)
    getSelection().removeAllRanges()
    getSelection().addRange(r)
  })
  await page.getByRole('button', { name: 'Formel einfügen (LaTeX)' }).click()
  await page.getByLabel('Formel (LaTeX)').fill('x^2')
  await page.getByLabel('Formel (LaTeX)').press('Enter')
  pruefe((await page.locator('[data-rt-editor] .rt-ed-formel[data-tex="x^2"]').count()) === 1, 'Formel steht als Kasten im Feld')
  await page.screenshot({ path: join(out, '2-formatiert.png') })

  // Verlassen: Klick neben das Blatt
  await page.mouse.click(5, 600)
  await page.waitForTimeout(400)
  pruefe((await page.locator('[data-rt-editor]').count()) === 0, 'Feld schließt beim Verlassen')
  pruefe((await page.locator('.rt-leiste').count()) === 0, 'Leiste verschwindet')
  const json = await page.evaluate(() => JSON.stringify(window.__selftest.worksheetJetzt()))
  pruefe(json.includes(`[[f=#c62828;g=1.5|**${wort}**]]`), 'gespeichert im Textformat: Farbe, Größe, fett')
  if (!json.includes(`[[f=#c62828;g=1.5|**${wort}**]]`)) console.log('    gespeichert:', new RegExp(`.{0,60}${wort}.{0,80}`).exec(json)?.[0])
  pruefe(json.includes('$x^2$'), 'Formel im Textformat gespeichert')
  const nachher = (await feld.innerText()).trim()
  pruefe(nachher.startsWith(vorher.slice(0, 20)) || nachher.includes(wort), 'Text sonst unverändert')

  const druck = await page.evaluate(() => window.__selftest.printHtml())
  pruefe(/color:\s*#c62828/.test(druck) && /font-size:\s*1\.5em/.test(druck), 'Druck trägt Farbe und Größe')

  // Escape verwirft
  const b2 = await feld.boundingBox()
  await page.mouse.click(b2.x + 8, b2.y + 6)
  await page.waitForSelector('[data-rt-editor]')
  await page.keyboard.type('XYZ')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const json2 = await page.evaluate(() => JSON.stringify(window.__selftest.worksheetJetzt()))
  pruefe(!json2.includes('XYZ'), 'Escape verwirft die Eingabe')

  // Unverändert öffnen und schließen ändert nichts
  const b3 = await feld.boundingBox()
  await page.mouse.click(b3.x + 8, b3.y + 6)
  await page.waitForSelector('[data-rt-editor]')
  await page.mouse.click(5, 600)
  await page.waitForTimeout(300)
  pruefe((await page.evaluate(() => JSON.stringify(window.__selftest.worksheetJetzt()))) === json2, 'Öffnen ohne Änderung lässt den Text, wie er ist')
} catch (e) {
  problems.push(String(e?.stack ?? e))
} finally {
  await app.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
