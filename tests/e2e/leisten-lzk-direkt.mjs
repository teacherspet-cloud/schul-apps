// Wache (01.12.2026, Befund der Lehrkraft, LZK „Gewitter im Wald"): Wer die Lernzielkontrolle DIREKT öffnet (ohne vorher
// im Arbeitsblatt-Editor gewesen zu sein), sah jede Bausteinleiste ungestylt und dauerhaft mitten im Blatt – das
// Stylesheet der Leisten hing nur am Arbeitsblatt-/Vokabeltest-Editor. Ohne KI, im WEGWERF-Profil (vorher: npm run build).
// Aufruf: node tests/e2e/leisten-lzk-direkt.mjs <Ausgabeordner>
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/leisten-lzk-direkt')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-leisten-'))
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 1050))
await warteAufOberflaeche(page)

try {
  // Direkt in die Lernzielkontrolle – kein anderer Editor vorher
  await page.click('[aria-label="Lernzielkontrolle"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.lzkSheet('NI', 8))
  await page.waitForTimeout(2500)
  const leisten = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.ws-editor-pages .editor-block-toolbar')).map((l) => {
      const s = getComputedStyle(l)
      return { position: s.position, sichtbar: s.visibility !== 'hidden' }
    })
  )
  pruefe(leisten.length > 0, `Bausteinleisten vorhanden (${leisten.length})`)
  pruefe(
    leisten.every((l) => l.position === 'absolute'),
    'Leisten schweben neben dem Baustein (nicht im Blatt)'
  )
  pruefe(leisten.every((l) => !l.sichtbar), 'ohne Überfahren ist keine Leiste zu sehen')
  await page.screenshot({ path: join(out, 'lzk.png') })
} catch (e) {
  problems.push(String(e?.stack ?? e))
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`\nFEHLER (${problems.length}):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
