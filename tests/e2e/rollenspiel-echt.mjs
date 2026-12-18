// Praxislauf Rollenspiel Geschichte MIT ECHTER KI (18.12.2026, Etappe 2) – erzeugt eine Mappe über den echten Weg der App
// (Formular → „Rollenspiel erstellen" → Bilder/Quellen) und legt blatt.json, schueler.html, loesung.html ab.
// Aufruf: node tests/e2e/rollenspiel-echt.mjs <Ausgabeordner>  (Thema: ESCAPE_THEMA, ESCAPE_KLASSE, ESCAPE_ZIELE; Format: ROLLEN_*)
// Programmpfad des Abo-Wegs nur in der KOPIE (ESCAPE_CODEX=<Pfad zu codex.exe>)
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/rollenspiel-echt')
mkdirSync(out, { recursive: true })
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-rollenspiel-echt-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
// Programmpfad des Abo-Wegs nur in der KOPIE (ESCAPE_CODEX=<Pfad zu codex.exe>), z. B. aus der Codex-App
if (process.env.ESCAPE_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.ESCAPE_CODEX }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(st, null, 2))
}
const problems = []
const app = await electron.launch({
  args: ['.', `--user-data-dir=${userData}`],
  env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: process.env.ESCAPE_ATTRAPPE ?? '' }
})
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1050))
await warteAufOberflaeche(page)
try {
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(
    (formen) => {
      const st = window.__selftest
      st.wsMitTafelbild()
      const ws = structuredClone(st.wsJetzt())
      ws.meta = {
        ...ws.meta,
        title: '',
        // Fach per Umgebung (18.12.2026): ESCAPE_FACH=englisch|geschichte, sonst Mathematik
        subjectId: formen.fach,
        subjectLabel: { mathematik: 'Mathematik', englisch: 'Englisch', geschichte: 'Geschichte', deutsch: 'Deutsch' }[formen.fach] ?? formen.fach,
        grade: formen.klasse,
        topic: formen.thema,
        learningGoals: formen.ziele,
        priorKnowledge: '',
        sheetType: 'uebung',
        boardPlan: false,
        rollenspiel: formen.rollenspiel,
        ...(formen.fach === 'englisch' ? { languageMode: 'target', cefrLevel: formen.klasse >= 9 ? 'B1' : 'A2' } : {})
      }
      delete ws.meta.board
      ws.outline = null
      ws.sheets = [{ ...ws.sheets[0], blocks: [] }]
      st.setWorksheet(ws, 0)
    },
    {
      // Thema per Umgebung (18.12.2026): ESCAPE_THEMA, ESCAPE_KLASSE, ESCAPE_ZIELE – Standard exponentielles Wachstum Jg. 10
      fach: process.env.ESCAPE_FACH ?? 'geschichte',
      thema: process.env.ESCAPE_THEMA ?? 'Exponentielles Wachstum',
      klasse: Number(process.env.ESCAPE_KLASSE ?? 10),
      ziele:
        process.env.ESCAPE_ZIELE ??
        'Die Lernenden können exponentielles Wachstum und exponentielle Abnahme mit f(x) = a · b^x beschreiben, Wertetabellen erstellen und Wachstumsfaktoren bestimmen.',
      // Rollenspiel per Umgebung: ROLLEN_FORMAT, ROLLEN_ABLAUF, ROLLEN_ANZAHL, ROLLEN_ANLASS, ROLLEN_WUNSCH, ROLLEN_BILDER=0
      rollenspiel: {
        format: process.env.ROLLEN_FORMAT ?? 'konferenz',
        ...(process.env.ROLLEN_ABLAUF ? { ablauf: process.env.ROLLEN_ABLAUF } : {}),
        ...(process.env.ROLLEN_ANZAHL ? { anzahl: Number(process.env.ROLLEN_ANZAHL) } : {}),
        ...(process.env.ROLLEN_ANLASS ? { anlass: process.env.ROLLEN_ANLASS } : {}),
        ...(process.env.ROLLEN_WUNSCH ? { rollen: process.env.ROLLEN_WUNSCH } : {}),
        ...(process.env.ROLLEN_BILDER === '0' ? { bilder: false } : {}),
        ...(process.env.ROLLEN_ANLASSART ? { anlassArt: process.env.ROLLEN_ANLASSART } : {}),
        ...(process.env.ROLLEN_DEFORMAT ? { deFormat: process.env.ROLLEN_DEFORMAT } : {}),
        // Lektüre (18.12.2026): ROLLEN_WERK, ROLLEN_AUTOR, ROLLEN_STELLE, ROLLEN_AUSZUEGE – Recherche und Bestätigung über die Karte
        ...(process.env.ROLLEN_WERK
          ? {
              lektuere: {
                werk: process.env.ROLLEN_WERK,
                ...(process.env.ROLLEN_AUTOR ? { autor: process.env.ROLLEN_AUTOR } : {}),
                ...(process.env.ROLLEN_STELLE ? { stelle: process.env.ROLLEN_STELLE } : {}),
                ...(process.env.ROLLEN_AUSZUEGE ? { auszuege: process.env.ROLLEN_AUSZUEGE } : {})
              }
            }
          : {})
      }
    }
  )
  await page.waitForTimeout(1200)
  if (process.env.ROLLEN_WERK) {
    const r0 = Date.now()
    await page.locator('[data-lektuere-recherche]').click()
    await page.locator('[data-lektuere-bestaetigen]').waitFor({ timeout: 600000 })
    console.log(`Steckbrief nach ${Math.round((Date.now() - r0) / 1000)} s`)
    const sb = await page.evaluate(() => window.__selftest.worksheetJetzt().meta.rollenspiel.lektuere.steckbrief)
    writeFileSync(join(out, 'steckbrief.json'), JSON.stringify(sb, null, 2))
    await page.locator('[data-lektuere-steckbrief]').screenshot({ path: join(out, 'steckbrief.png') }).catch(() => undefined)
    // Figuren mit zu wenig Angaben entfernt der Läufer (wie eine Lehrkraft es täte) und notiert es
    for (let k = 0; k < 6 && (await page.locator('[data-duenn="1"]').count()); k++) {
      const name = await page.locator('[data-duenn="1"]').first().getAttribute('data-lektuere-figur')
      console.log(`Figur ohne genug Angaben entfernt: ${name}`)
      await page.locator(`[data-lektuere-figur="${name}"]`).locator('xpath=ancestor::div[contains(@class,"mantine-Textarea-root")]').locator('[data-lektuere-entfernen]').click()
      await page.waitForTimeout(400)
    }
    await page.locator('[data-lektuere-bestaetigen]').click()
    await page.waitForTimeout(600)
  }
  const start = Date.now()
  await page.locator('[data-rollenspiel-erstellen]').click()
  console.log('Erstellen gestartet …')
  let fertig = false
  for (let i = 0; i < (process.env.ESCAPE_ATTRAPPE ? 20 : 300) && !fertig; i++) {
    await page.waitForTimeout(3000)
    if (await page.locator('text=/\\d+ mit Fehler/').count()) break
    fertig = await page.evaluate(() => {
      const ws = window.__selftest.worksheetJetzt()
      return Boolean(ws?.sheets?.[0]?.label === 'Rollenspiel' && ws.sheets[0].blocks.length > 2)
    })
  }
  if (!fertig) {
    const knopf = page.locator('text=/mit Fehler/').first()
    if (await knopf.count()) {
      await knopf.click()
      await page.waitForTimeout(800)
    }
    await page.screenshot({ path: join(out, 'auftraege.png') })
    const text = await page.evaluate(() => document.body.innerText)
    writeFileSync(join(out, 'seitentext.txt'), text)
    throw new Error(`Kein Rollenspiel – ${(text.match(/.*(Fehler|fehlgeschlagen|nicht).*/g) ?? []).slice(-6).join(' | ')}`)
  }
  // Bilder (Wikimedia) und Quellenprüfung laufen nach – warten, bis nichts mehr nachkommt
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(5000)
    const offen = await page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks.filter((b) => b.type === 'image' && !b.image && !b.items?.length).length)
    if (!offen) break
  }
  await page.waitForTimeout(8000)
  console.log(`fertig nach ${Math.round((Date.now() - start) / 1000)} s`)
  const ws = await page.evaluate(() => window.__selftest.worksheetJetzt())
  writeFileSync(join(out, 'blatt.json'), JSON.stringify(ws, null, 2))
  writeFileSync(join(out, 'schueler.html'), await page.evaluate(() => window.__selftest.printHtmlAuswahl({})))
  writeFileSync(join(out, 'loesung.html'), await page.evaluate(() => window.__selftest.printHtmlAuswahl({ keyOnly: true })))
  await page.screenshot({ path: join(out, 'editor.png') })
} catch (e) {
  problems.push(String(e?.stack ?? e))
  await page.screenshot({ path: join(out, 'fehler.png') }).catch(() => undefined)
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`\nFEHLER (${problems.length}):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
