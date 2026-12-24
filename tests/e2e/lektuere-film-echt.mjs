// Rollenspiel zur Verfilmung MIT ECHTER KI (24.12.2026): Steckbrief aus einer gespeicherten Szenenliste (ergebnis.json aus
// film-echt.mjs) – VERBRAUCHT KONTINGENT. Aufruf: [FILM_CODEX=…] node tests/e2e/lektuere-film-echt.mjs <ergebnis.json> "<Figuren>" "[bis Szene N]"
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const r = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-lektuere-film-'))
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
  const sb = await page.evaluate((o) => window.__selftest.lektuereFilmEcht(o), {
    liste: r.liste,
    titel: r.ws.meta.video.title,
    figuren: process.argv[3] ?? '',
    ...(process.argv[4] ? { stelle: process.argv[4] } : {})
  })
  for (const f of sb.figuren) console.log(`### ${f.name}${f.hinweis ? ` (${f.hinweis})` : ''}\n${f.text}\n`)
  console.log(`HANDLUNG: ${sb.handlung}\nHINWEISE: ${sb.hinweise.join(' | ')}`)
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
