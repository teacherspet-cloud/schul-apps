// Wache NEUVERTONEN IN DER KOPIE (22.12.2026) – mit Sprachsynthese-Attrappe, ohne Netz (vorher: npm run build).
// Aufruf: node tests/e2e/aufnahme-kopie.mjs <Ausgabeordner>
//
// Befund: Die Aufnahme hieß `<Baustein>.mp3`, „Kopie anlegen" behält die Kennungen der Bausteine – wer die Kopie neu
// vertonte, überschrieb die Aufnahme des Originals (und dessen QR-Adresse spielte die neue Fassung). Geprüft wird:
//  1. Original vertonen → Datei A im Hörtext-Ordner
//  2. Als Kopie öffnen (neue Dokumentkennung) und dort neu vertonen → eigene Datei B, A bleibt Byte für Byte gleich
// (Dass neu vertonen im selben Material dieselbe Datei trifft, prüft tests/aufnahmeName.test.ts.)
import { _electron as electron } from 'playwright-core'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { createHash } from 'crypto'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/aufnahme-kopie')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-aufnahmekopie-'))
const attrappe = join(userData, 'ki-attrappe.json')
writeFileSync(attrappe, JSON.stringify({ verzoegerungMs: 200, tts: { zeichenJeSekunde: 15 }, antworten: {} }))

const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const hash = (datei) => (existsSync(datei) ? createHash('sha1').update(readFileSync(datei)).digest('hex') : '')

const app = await electron.launch({
  args: ['.', `--user-data-dir=${userData}`],
  env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: attrappe },
  ...(process.env.SCHULAPPS_ELECTRON ? { executablePath: process.env.SCHULAPPS_ELECTRON } : {})
})
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1000))
  await warteAufOberflaeche(page)
  const ordner = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'hoertexte')
  const datei = () => page.evaluate(() => window.__selftest.worksheetJetzt()?.sheets[0].blocks.find((b) => b.type === 'audio')?.audio?.fileName ?? '')
  const vertonen = async (vorher) => {
    await page
      .getByRole('button', { name: /^(Vertonen|Neu vertonen|Geänderte Stellen neu vertonen)$/ })
      .first()
      .click()
    const ende = Date.now() + 30000
    while (Date.now() < ende) {
      const f = await datei()
      if (f && f !== vorher) return f
      await page.waitForTimeout(300)
    }
    return await datei()
  }

  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(500)
  await page.evaluate(() => window.__selftest.audioSheet())
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    const w = structuredClone(window.__selftest.worksheetJetzt())
    for (const b of w.sheets[0].blocks) if (b.type === 'audio') delete b.audio
    window.__selftest.setWorksheet(w)
  })
  await page.waitForTimeout(1200)
  const hoertexte = async () => {
    await page.locator('[aria-label="Ansicht"]').getByText('Hörtexte', { exact: true }).first().click()
    await page.waitForTimeout(900)
  }
  await hoertexte()

  // 1. Original
  const a = await vertonen('')
  pruefe(/^[A-Za-z0-9_-]+\.mp3$/.test(a) && existsSync(join(ordner, a)), `Original vertont: ${a || '–'}`)
  const hashA = hash(join(ordner, a))

  // 2. Kopie
  const kopie = await page.evaluate(() => window.__selftest.alsKopieOeffnen())
  await page.waitForTimeout(1200)
  pruefe(Boolean(kopie), `Als Kopie geöffnet (${kopie})`)
  pruefe((await datei()) === a, 'Die Kopie spielt zunächst dieselbe Aufnahme')
  // Text der Kopie ändern, damit „neu vertonen" wirklich anders klingt
  await page.evaluate(() => {
    const w = structuredClone(window.__selftest.worksheetJetzt())
    const h = w.sheets[0].blocks.find((b) => b.type === 'audio')
    h.transcript = `${h.transcript}\n${h.transcript.split('\n')[0]} Again, please.`
    window.__selftest.setWorksheet(w)
  })
  await page.waitForTimeout(800)
  await hoertexte()
  const b = await vertonen(a)
  pruefe(Boolean(b) && b !== a && existsSync(join(ordner, b)), `Kopie bekommt eine eigene Datei: ${b || '–'}`)
  pruefe(hash(join(ordner, a)) === hashA, 'Aufnahme des Originals bleibt Byte für Byte unverändert')
  await page.screenshot({ path: join(out, 'kopie.png') })
} catch (e) {
  problems.push(`Abbruch: ${e instanceof Error ? e.message : String(e)}`)
} finally {
  await app.close()
  try {
    rmSync(userData, { recursive: true, force: true })
  } catch {
    /* Windows hält Dateien manchmal noch kurz */
  }
}
console.log(problems.length ? `\nProbleme:\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
