// Lauf mit ECHTER KI für die Handschrift-Rückmeldung (22.12.2026, abgestimmt: ein Lauf am echten iPad-PDF).
// Aufruf (vorher: npm run build): node tests/e2e/handschrift-echt.mjs <Ausgabeordner> <echtes.pdf> [Titel] [Aufgabe]
//   HS_CODEX=<Pfad zu codex.exe> – Abo-Weg nur in der Kopie der Einstellungen
// Die KI liest die Seitenbilder (Abschrift mit Zeilenhöhe) und schreibt den Bogen. Das Skript prüft, ob die Markierungen
// an Wörtern der Handschrift sitzen, und legt Fotos jeder Seite und abgabe.json zum Ansehen ab. Das PDF nie einchecken.
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { basename, join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/handschrift-echt')
const pdf = process.argv[3]
const titel = process.argv[4] ?? 'Quellenarbeit'
const aufgabe = process.argv[5] ?? 'Bearbeite die Aufgaben auf dem Arbeitsblatt.'
if (!pdf || !existsSync(pdf)) {
  console.log('Aufruf: node tests/e2e/handschrift-echt.mjs <out> <echtes.pdf>')
  process.exit(2)
}
mkdirSync(out, { recursive: true })
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-hs-echt-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
if (process.env.HS_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.HS_CODEX }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(st, null, 2))
}
const problems = []
const pruefe = (ok, text) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`)
  if (!ok) problems.push(text)
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: '' } })
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1100))
const sichtbar = (l) => l.filter({ visible: true }).first()
const start = Date.now()
try {
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Rückmeldung"]')
  await page.getByText('Woran soll Rückmeldung gegeben werden?', { exact: true }).waitFor({ timeout: 10000 })
  await sichtbar(page.locator('[data-rm-eigene]')).click()
  await sichtbar(page.getByLabel('Titel der Aufgabe')).fill(titel)
  await sichtbar(page.locator('[data-rm-aufgaben]')).fill(aufgabe)
  const k = sichtbar(page.locator('[data-rm-art-aendern]'))
  if ((await k.getAttribute('aria-expanded')) !== 'true') await k.click()
  const rand = sichtbar(page.locator('[data-form="rand"]'))
  if (!(await rand.isChecked())) await rand.check()
  await sichtbar(page.locator('[data-rm-weiter]')).click()
  await sichtbar(page.locator('[data-rm-eintippen]')).waitFor({ timeout: 10000 })
  const ablage = page.locator('.mantine-Dropzone-root', { hasText: 'Abgaben hierher ziehen' }).filter({ visible: true }).first()
  await ablage.locator('input[type=file]').setInputFiles([{ name: basename(pdf), buffer: readFileSync(pdf), mimeType: 'application/pdf' }])
  for (let i = 0; i < 100; i++) {
    const knopf = page.locator('.mantine-Modal-content').getByRole('button', { name: 'Hochladen', exact: true })
    if (await knopf.count()) await knopf.click().catch(() => undefined)
    if (await page.evaluate(() => (window.__selftest.rmJetzt()?.abgaben?.length ?? 0) > 0)) break
    await page.waitForTimeout(300)
  }
  const vorher = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0])
  pruefe(vorher && vorher.bilder.length > 0 && !vorher.text, `Handschrift-PDF als Seitenbilder (${vorher?.bilder.length})`)
  await sichtbar(page.locator('[data-rm-schreiben]')).click()
  let a = null
  // echte KI: Abschrift + Bogen dauern einige Minuten
  for (let i = 0; i < 1200; i++) {
    a = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0] ?? null)
    if (a?.bogen || a?.fehler) break
    await page.waitForTimeout(1000)
  }
  console.log(`KI fertig nach ${Math.round((Date.now() - start) / 1000)} s`)
  pruefe(Boolean(a?.bogen), `Der Bogen ist entstanden${a?.fehler ? ` (Fehler: ${a.fehler})` : ''}`)
  writeFileSync(join(out, 'abgabe.json'), JSON.stringify({ handschrift: a?.handschrift, bogen: a?.bogen }, null, 1))
  const zeilen = a?.handschrift?.zeilen ?? []
  const gefunden = zeilen.filter((z) => z.k).length
  pruefe(zeilen.length > 0 && gefunden >= Math.ceil(zeilen.length * 0.8), `Zeilen der Abschrift im Bild gefunden (${gefunden} von ${zeilen.length})`)
  const liste = a?.bogen?.rand ?? []
  const anWort = liste.filter((r) => r.stellen?.length)
  for (const r of liste) console.log(`  ${r.stellen?.length ? '•' : '○'} [${r.art}] „${r.zitat}" → ${r.text}${r.verbesserung ? ` (${r.verbesserung})` : ''}`)
  pruefe(liste.length > 0 && anWort.length >= Math.ceil(liste.length * 0.7), `Markierungen an Wörtern der Handschrift (${anWort.length} von ${liste.length})`)
  // Stellen innerhalb der Seite und mit vernünftiger Größe
  const schief = anWort.flatMap((r) => r.stellen).filter((s) => !(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100 && s.w > 0 && s.w < 80))
  pruefe(!schief.length, `Alle Stellen liegen auf der Seite (${schief.length} außerhalb)`)
  // Bogen ansehen und jede Seite fotografieren
  const zeile = page.locator('[data-rm-zeile="S1"]').filter({ visible: true }).first()
  await zeile.waitFor({ timeout: 15000 })
  if ((await zeile.getAttribute('data-rm-offen')) !== 'ja') await zeile.locator('[data-rm-aufklappen]').click()
  await zeile.locator('[data-rm-blatt]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(800)
  const seiten = await zeile.locator('[data-rm-scan]').count()
  pruefe(seiten >= 1, `Im Bogen steht die Handschrift (${seiten} Seiten)`)
  for (let s = 0; s < seiten; s++) {
    const el = zeile.locator('[data-rm-scan]').nth(s)
    await el.scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    await el.screenshot({ path: join(out, `seite-${s + 1}.png`) })
  }
} catch (e) {
  pruefe(false, `Abbruch – ${String(e.message).split('\n')[0]}`)
  await page.screenshot({ path: join(out, 'abbruch.png') }).catch(() => null)
} finally {
  await app.close().catch(() => null)
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`${problems.length} Problem(e):\n - ${problems.join('\n - ')}`)
  process.exit(1)
}
console.log('Alles in Ordnung.')
