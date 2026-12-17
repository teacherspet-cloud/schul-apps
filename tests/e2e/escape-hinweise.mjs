// KI-Hinweise am Escape-Schloss MIT ECHTER KI für ein schon erzeugtes Blatt (17.12.2026) – VERBRAUCHT KONTINGENT (ein
// Aufruf je Rätsel mit Lücken). Wegwerf-Profil wie escape-echt.mjs; je Rätsel ein Befund „erste Lücke falsch", dieselbe
// Anfrage und dieselben Lösungsfilter wie der Server. Ausgabe: hinweise.json im Ordner des Blatts.
// Aufruf: node tests/e2e/escape-hinweise.mjs <Ordner mit blatt.json>   (ESCAPE_CODEX wie bei escape-echt.mjs)
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const ordner = resolve(process.argv[2])
const ws = JSON.parse(readFileSync(join(ordner, 'blatt.json'), 'utf8'))
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-escape-hinweise-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
if (process.env.ESCAPE_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.ESCAPE_CODEX }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(st, null, 2))
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: '' } })
let fehler = ''
try {
  const page = await app.firstWindow()
  await warteAufOberflaeche(page)
  const hinweise = await page.evaluate((w) => window.__selftest.escapeHinweisProbe(w), ws)
  writeFileSync(join(ordner, 'hinweise.json'), JSON.stringify(hinweise, null, 2))
  console.log(`${hinweise.length} KI-Hinweise, verworfen: ${hinweise.filter((h) => h.verworfen).length}`)
} catch (e) {
  fehler = String(e?.stack ?? e)
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
if (fehler) {
  console.log(`FEHLER: ${fehler}`)
  process.exit(1)
}
