// Echtlauf Filminhalt absichern (24.12.2026) MIT ECHTER KI – VERBRAUCHT KONTINGENT (vorher: npx electron-vite build).
// Wegwerf-Profil (Kopie von settings.json, secrets.json, „Local State"); nichts landet in der Bibliothek der Lehrkraft.
// Szenenliste aus Netzquellen (+ optional Untertiteldatei), dann Blatt mit Beobachtungsauftrag und Filmabgleich.
// Aufruf: FILM_TITEL="Die Welle (2008)" FILM_FACH=politik FILM_KLASSE=9 FILM_THEMA="…" [FILM_SRT=<datei>] [FILM_CODEX=<codex.exe>]
//         node tests/e2e/film-echt.mjs <Ausgabeordner>
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/film-echt')
mkdirSync(out, { recursive: true })
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-film-echt-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
if (process.env.FILM_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.FILM_CODEX }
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
  const r = await page.evaluate((o) => window.__selftest.filmEcht(o), {
    titel: process.env.FILM_TITEL ?? 'Die Welle (2008, Dennis Gansel)',
    fach: process.env.FILM_FACH ?? 'politik',
    klasse: Number(process.env.FILM_KLASSE ?? 9),
    thema: process.env.FILM_THEMA ?? 'Autokratie und Gruppendruck – Filmanalyse „Die Welle"',
    ...(process.env.FILM_ABSCHNITT ? { abschnitt: process.env.FILM_ABSCHNITT } : {}),
    ...(process.env.FILM_SRT ? { untertitel: readFileSync(process.env.FILM_SRT, 'utf8') } : {})
  })
  console.log(`fertig nach ${Math.round((Date.now() - start) / 1000)} s`)
  writeFileSync(join(out, 'ergebnis.json'), JSON.stringify(r, null, 2))
  writeFileSync(join(out, 'schueler.html'), await page.evaluate(() => window.__selftest.printHtmlAuswahl?.({}) ?? ''))
  console.log(
    '\nSZENENLISTE\n' +
      r.liste.text +
      '\n\nHINWEISE\n' +
      r.liste.hinweise.join('\n') +
      '\n\nQUELLEN\n' +
      r.liste.quellen.map((q) => `${q.nr}: ${q.titel} ${q.url ?? ''}`).join('\n')
  )
  console.log(`\nAbgleich-Anfragen: ${r.abgleich.length}`)
  for (const b of r.ws.sheets.flatMap((s) => s.blocks)) for (const w of b.warnings ?? []) if (w.startsWith('[Filmabgleich]')) console.log(`  ${b.id}: ${w}`)
} catch (e) {
  console.log(String(e?.stack ?? e))
  await page.screenshot({ path: join(out, 'fehler.png') }).catch(() => undefined)
  code = 1
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
process.exit(code)
