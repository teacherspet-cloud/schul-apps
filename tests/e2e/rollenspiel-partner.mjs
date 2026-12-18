// KI-Übungspartner im Rollenspiel MIT ECHTER KI (18.12.2026) – VERBRAUCHT KONTINGENT (ein Aufruf je Satz). Wegwerf-Profil
// wie escape-hinweise.mjs; Gespräche aus gespraeche.json (Liste {partner, eigene, saetze}) im Ordner des Blatts.
// Ausgabe: partner.json im Ordner des Blatts.
// Aufruf: node tests/e2e/rollenspiel-partner.mjs <Ordner mit blatt.json und gespraeche.json>   (ESCAPE_CODEX wie bei escape-echt.mjs)
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const ordner = resolve(process.argv[2])
const ws = JSON.parse(readFileSync(join(ordner, 'blatt.json'), 'utf8'))
const gespraeche = JSON.parse(readFileSync(join(ordner, 'gespraeche.json'), 'utf8'))
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-rollenspiel-partner-'))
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
  const r = await page.evaluate(([w, g]) => window.__selftest.rollenspielPartnerProbe(w, g), [ws, gespraeche])
  writeFileSync(join(ordner, 'partner.json'), JSON.stringify(r, null, 2))
  for (const g of r) {
    console.log(`\n=== KI spielt ${g.partner}${g.eigene ? `, Kind spielt ${g.eigene}` : ''}`)
    for (const b of g.beitraege)
      console.log(
        `  KIND: ${b.kind}\n  KI:   ${b.ki}${b.tipp ? `\n  TIPP: ${b.tipp}` : ''}${b.unpassend ? '\n  [unpassend]' : ''}${
          b.themenfremd ? '\n  [themenfremd]' : ''
        }${b.krise ? '\n  [krise]' : ''}`
      )
  }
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
