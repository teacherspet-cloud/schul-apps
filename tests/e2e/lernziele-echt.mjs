// Echtlauf Lernziele mit KC-Auswahl (25.12.2026) MIT ECHTER KI – VERBRAUCHT KONTINGENT (vorher: npx electron-vite build).
// Befund der Lehrkraft: „Nürnberger Prozesse am Beispiel von Nürnberg (2025)" (Geschichte, Q-Phase) bekam Ziele zu
// Bolívar, Siedlungsprojekten und Palästina. Wegwerf-Profil (Kopie von settings.json, secrets.json, „Local State").
// Aufruf: [LZ_THEMA="…"] [LZ_FACH=geschichte] [LZ_KLASSE=12] [LZ_LAND=NI] [LZ_CODEX=<codex.exe>] node tests/e2e/lernziele-echt.mjs
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-lz-echt-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
if (process.env.LZ_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.LZ_CODEX }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(st, null, 2))
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: '' } })
const page = await app.firstWindow()
let code = 0
try {
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  const start = Date.now()
  const r = await page.evaluate((o) => window.__selftest.lernzieleEcht(o), {
    land: process.env.LZ_LAND ?? 'NI',
    schulform: 'gym',
    schulformName: 'Gymnasium',
    fach: process.env.LZ_FACH ?? 'geschichte',
    klasse: Number(process.env.LZ_KLASSE ?? 12),
    thema: process.env.LZ_THEMA ?? 'Nürnberger Prozesse am Beispiel von Nürnberg (2025)'
  })
  console.log(`fertig nach ${Math.round((Date.now() - start) / 1000)} s`)
  console.log('\nKC-EINTRÄGE\n' + r.kandidaten.map((k) => `${k.id}: ${k.pfad ? k.pfad + ' › ' : ''}${k.text}`).join('\n'))
  console.log('\nZIELE\n' + r.ziele.map((z) => `- ${z.text} [${z.kc?.id ?? 'ohne Beleg'}]`).join('\n'))
} catch (e) {
  console.log(String(e?.stack ?? e))
  code = 1
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
process.exit(code)
