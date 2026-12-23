// „Mit diesen Befunden nachbessern" am Escape-Rätsel MIT ECHTER KI (23.12.2026) – VERBRAUCHT KONTINGENT (ein Rätsel neu
// plus ein Probelauf). Wegwerf-Profil wie escape-echt.mjs. Lädt ein erzeugtes Blatt, öffnet die Hinweise eines Rätsels mit
// Probelauf-Befunden, prüft die Aufschrift des Knopfs, startet „Alle beheben" und wartet, bis das Rätsel ersetzt ist (neue
// Befunde) oder die App ehrlich meldet, dass es nicht besser wurde.
// Aufruf: node tests/e2e/escape-nachbessern-echt.mjs <Ordner mit blatt.json> [Kettennummer]   (ESCAPE_CODEX wie bei escape-echt.mjs)
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const ordner = resolve(process.argv[2])
const ws = JSON.parse(readFileSync(join(ordner, 'blatt.json'), 'utf8'))
const raetsel = (w) => w.sheets[0].blocks.filter((b) => b.type === 'escape' && b.rolle === 'raetsel')
const probe = (b) => (b.warnings ?? []).filter((w) => w.startsWith('[Probelauf]'))
const nr = Number(process.argv[3]) || raetsel(ws).find((b) => probe(b).length)?.kettenNr
const vorher = raetsel(ws).find((b) => b.kettenNr === nr)
if (!vorher) throw new Error('Kein Rätsel mit Probelauf-Befunden im Blatt.')

const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-escape-nachbessern-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
if (process.env.ESCAPE_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.ESCAPE_CODEX }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(st, null, 2))
}
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: '' } })
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1000))
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(500)
  await page.evaluate((w) => window.__selftest.setWorksheet(w, 2), ws)
  await page.waitForTimeout(2000)
  const n = (vorher.warnings ?? []).length
  await page.locator('.editor-block', { hasText: vorher.title }).first().hover()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: `${n} Hinweis${n === 1 ? '' : 'e'} anzeigen` }).first().click()
  await page.waitForTimeout(400)
  const knoepfe = page.locator('[data-hinweis] [data-ki-beheben]').filter({ visible: true })
  const texte = await knoepfe.allInnerTexts()
  pruefe(texte.length > 0 && texte.every((t) => t.includes('Mit diesen Befunden nachbessern')), `Knopf heißt „Mit diesen Befunden nachbessern" (${texte.length}×)`)
  const sichtbar = await page.locator('[data-hinweis]').filter({ visible: true }).allInnerTexts()
  pruefe(!sichtbar.some((t) => t.includes('[Probelauf]')), 'Hinweise ohne die Kennung [Probelauf]')
  await page.screenshot({ path: join(ordner, 'nachbessern-hinweise.png') })
  await page.locator('[data-alle-beheben]').filter({ visible: true }).first().click()
  const t0 = Date.now()
  let nachher = null
  let meldung = ''
  while (Date.now() - t0 < 20 * 60 * 1000) {
    await page.waitForTimeout(3000)
    const jetzt = await page.evaluate(() => window.__selftest.worksheetJetzt())
    const b = raetsel(jetzt).find((x) => x.kettenNr === nr)
    if (b && b.id !== vorher.id) {
      nachher = b
      break
    }
    const text = await page.evaluate(() => document.body.innerText)
    const m = /Rätsel nachbessern fehlgeschlagen[^\n]*\n?[^\n]*/.exec(text)
    if (m) {
      meldung = m[0]
      break
    }
  }
  console.log(`nach ${Math.round((Date.now() - t0) / 1000)} s`)
  if (nachher) {
    console.log('VORHER:', probe(vorher).join(' | '))
    console.log('NACHHER:', probe(nachher).join(' | ') || '(keine Befunde)')
    pruefe(probe(nachher).length < probe(vorher).length, `Weniger Probelauf-Befunde (${probe(vorher).length} → ${probe(nachher).length})`)
    pruefe(Boolean(nachher.code), `Rätsel hat einen Code (${nachher.code})`)
    writeFileSync(join(ordner, 'nachgebessert.json'), JSON.stringify(await page.evaluate(() => window.__selftest.worksheetJetzt()), null, 2))
  } else if (meldung) {
    console.log('MELDUNG:', meldung)
    pruefe(/nicht besser|kam nicht zustande/.test(meldung), 'Ehrliche Meldung, das Rätsel bleibt')
  } else pruefe(false, 'Auftrag nicht fertig geworden')
} catch (e) {
  problems.push(String(e?.stack ?? e))
} finally {
  await app.close().catch(() => {})
  rmSync(userData, { recursive: true, force: true })
}
console.log(problems.length ? `\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
