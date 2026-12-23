// Praxislauf Escape Room MIT ECHTER KI (17.12.2026, Freigabe der Lehrkraft: ein Lauf, exponentielles Wachstum, Jg. 10) –
// VERBRAUCHT KONTINGENT (vorher: npm run build). Läuft im WEGWERF-Profil (Kopie von settings.json, secrets.json,
// „Local State"); nichts landet in der Bibliothek der Lehrkraft. Ausgaben: blatt.json, schueler.html, loesung.html, Bilder.
// Aufruf: node tests/e2e/escape-echt.mjs <Ausgabeordner>   (Formen: ESCAPE_FORMEN=domino,trio,… – Standard Etappe 1)
//   (ohne Kontingent: ESCAPE_ATTRAPPE=<attrappe.json aus tests/escape.test.ts>)
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/escape-echt')
mkdirSync(out, { recursive: true })
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-escape-echt-'))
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
        // Fach per Umgebung (18.12.2026): ESCAPE_FACH=englisch|geschichte|chemie, sonst Mathematik
        subjectId: formen.fach,
        subjectLabel: { mathematik: 'Mathematik', englisch: 'Englisch', geschichte: 'Geschichte', chemie: 'Chemie' }[formen.fach] ?? formen.fach,
        grade: formen.klasse,
        topic: formen.thema,
        learningGoals: formen.ziele,
        priorKnowledge: '',
        // 21.12.2026: ESCAPE_ART=erarbeitung|uebung|wiederholung, ESCAPE_QUELLDATEI=<JSON-Liste der Quellen (z. B. Buchseiten)>
        sheetType: formen.art,
        boardPlan: false,
        escape: { geschichte: '', gruppe: '2–4', ...formen.escape },
        ...(formen.fach === 'englisch' ? { languageMode: 'target', cefrLevel: formen.klasse >= 9 ? 'B1' : 'A2' } : {})
      }
      delete ws.meta.board
      if (formen.quellen) ws.sources = formen.quellen
      ws.outline = null
      ws.sheets = [{ ...ws.sheets[0], blocks: [] }]
      st.setWorksheet(ws, 0)
    },
    {
      // Thema per Umgebung (18.12.2026): ESCAPE_THEMA, ESCAPE_KLASSE, ESCAPE_ZIELE – Standard exponentielles Wachstum Jg. 10
      fach: process.env.ESCAPE_FACH ?? 'mathematik',
      art: process.env.ESCAPE_ART ?? 'uebung',
      quellen: process.env.ESCAPE_QUELLDATEI ? JSON.parse(readFileSync(process.env.ESCAPE_QUELLDATEI, 'utf8')) : null,
      thema: process.env.ESCAPE_THEMA ?? 'Exponentielles Wachstum',
      klasse: Number(process.env.ESCAPE_KLASSE ?? 10),
      ziele:
        process.env.ESCAPE_ZIELE ??
        'Die Lernenden können exponentielles Wachstum und exponentielle Abnahme mit f(x) = a · b^x beschreiben, Wertetabellen erstellen und Wachstumsfaktoren bestimmen.',
      escape: {
      // Umbau 17.12.2026: Stufe, Einzelarbeit, Ausgabe und Bild per Umgebung (ESCAPE_STUFE=1–5, ESCAPE_EINZEL=1, ESCAPE_AUSGABE=suche, ESCAPE_BILD=0)
      formen: (process.env.ESCAPE_FORMEN ?? 'tabelle,fehler,sortieren,luecken').split(','),
      stufe: Number(process.env.ESCAPE_STUFE ?? 3),
      ...(process.env.ESCAPE_EINZEL ? { einzel: true } : {}),
      ...(process.env.ESCAPE_AUSGABE === 'suche' ? { ausgabe: 'suche' } : {}),
      ...(process.env.ESCAPE_BILD === '0' ? { bild: false } : {}),
      ...(process.env.ESCAPE_QUELLEN ? { quellen: process.env.ESCAPE_QUELLEN } : {})
      }
    }
  )
  await page.waitForTimeout(1200)
  const start = Date.now()
  await page.locator('[data-escape-erstellen]').click()
  console.log('Erstellen gestartet …')
  let fertig = false
  // Fortschrittsmeldungen mitschreiben (23.12.2026: um zu sehen, ob Rettungsrunde und Einzelrunde laufen)
  const gesehen = new Set()
  for (let i = 0; i < (process.env.ESCAPE_ATTRAPPE ? 20 : 300) && !fertig; i++) {
    await page.waitForTimeout(3000)
    for (const z of (await page.evaluate(() => document.body.innerText)).split('\n').filter((x) => x.includes('…') && x.length < 240))
      if (!gesehen.has(z)) {
        gesehen.add(z)
        console.log(`  [${Math.round((Date.now() - start) / 1000)} s] ${z.trim()}`)
      }
    if (await page.locator('text=/\\d+ mit Fehler/').count()) break
    fertig = await page.evaluate(() => {
      const ws = window.__selftest.worksheetJetzt()
      return Boolean(ws?.sheets?.[0]?.label === 'Escape Room' && ws.sheets[0].blocks.some((b) => b.type === 'escape' && b.rolle === 'schloss'))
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
    throw new Error(`Kein Escape Room – ${(text.match(/.*(Fehler|fehlgeschlagen|nicht).*/g) ?? []).slice(-6).join(' | ')}`)
  }
  await page.waitForTimeout(15000)
  console.log(`fertig nach ${Math.round((Date.now() - start) / 1000)} s`)
  const ws = await page.evaluate(() => window.__selftest.worksheetJetzt())
  writeFileSync(join(out, 'blatt.json'), JSON.stringify(ws, null, 2))
  writeFileSync(join(out, 'schueler.html'), await page.evaluate(() => window.__selftest.printHtmlAuswahl({})))
  writeFileSync(join(out, 'loesung.html'), await page.evaluate(() => window.__selftest.printHtmlAuswahl({ keyOnly: true })))
  // KI-Hinweise am Schloss (ESCAPE_HINWEISE=1): je Rätsel ein Fehlerbefund an die echte KI, mit den Lösungsfiltern des Servers
  if (process.env.ESCAPE_HINWEISE) {
    const hinweise = await page.evaluate(() => window.__selftest.escapeHinweisProbe())
    writeFileSync(join(out, 'hinweise.json'), JSON.stringify(hinweise, null, 2))
    console.log(`${hinweise.length} KI-Hinweise, verworfen: ${hinweise.filter((h) => h.verworfen).length}`)
  }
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
