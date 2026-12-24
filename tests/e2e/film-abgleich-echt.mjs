// Nur der Filmabgleich mit echter KI über ein gespeichertes Blatt (ergebnis.json aus film-echt.mjs) – VERBRAUCHT KONTINGENT.
// Aufruf: [FILM_CODEX=<codex.exe>] node tests/e2e/film-abgleich-echt.mjs <ergebnis.json>
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const r = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-film-abgleich-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
if (process.env.FILM_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.FILM_CODEX }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(st, null, 2))
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: '' } })
const page = await app.firstWindow()
try {
  await warteAufOberflaeche(page)
  const e = await page.evaluate((w) => window.__selftest.filmAbgleichProbe(w), r.ws)
  for (const x of e.roh.flatMap((d) => d.aussagen ?? []))
    console.log(`${x.urteil === 'belegt' ? '  ok' : '  !!'} [${x.eintrag}] ${x.aussage}${x.korrektur ? ` → ${x.korrektur}` : ''}`)
  console.log(`\nBefunde: ${e.befunde.length}`)
  for (const b of e.befunde) console.log(`- ${b.blockId}: ${b.text}`)
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
