// Praxislauf Geschichtserzählung MIT ECHTER KI (23.12.2026) – VERBRAUCHT KONTINGENT (vorher: node scripts/bauen.mjs).
// Wegwerf-Profil wie escape-echt.mjs; nichts landet in der Bibliothek der Lehrkraft. Ausgaben: blatt.json, schueler.html,
// loesung.html, editor.png. Aufruf: node tests/e2e/erzaehlung-echt.mjs <Ausgabeordner>
//   Umgebung: ERZ_THEMA, ERZ_KLASSE, ERZ_PERSPEKTIVE=ich|aussen|mehrere, ERZ_LAENGE=kurz|mittel|lang, ERZ_FIGUR, ERZ_GERAEUSCHE=1,
//   ERZ_CODEX=<Pfad zu codex.exe>; ohne Kontingent: ERZ_ATTRAPPE=<attrappe.json>
//   ERZ_BAUSTEIN=1: statt der Materialform der Baustein im Editor (⋯ › Darunter einfügen › Geschichtserzählung mit KI …)
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/erzaehlung-echt')
mkdirSync(out, { recursive: true })
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-erzaehlung-echt-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
if (process.env.ERZ_CODEX) {
  const st = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  st.ai.cliPaths = { ...st.ai.cliPaths, openai: process.env.ERZ_CODEX }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(st, null, 2))
}
const problems = []
const app = await electron.launch({
  args: ['.', `--user-data-dir=${userData}`],
  env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: process.env.ERZ_ATTRAPPE ?? '' }
})
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1050))
await warteAufOberflaeche(page)
try {
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(
    (e) => {
      const st = window.__selftest
      st.wsMitTafelbild()
      const ws = structuredClone(st.wsJetzt())
      ws.meta = {
        ...ws.meta,
        title: '',
        subjectId: 'geschichte',
        subjectLabel: 'Geschichte',
        grade: e.klasse,
        topic: e.thema,
        learningGoals: e.ziele,
        priorKnowledge: '',
        sheetType: 'erarbeitung',
        boardPlan: false,
        erzaehlung: e.setup
      }
      delete ws.meta.board
      delete ws.meta.escape
      delete ws.meta.rollenspiel
      ws.outline = null
      ws.sheets = [{ ...ws.sheets[0], blocks: [] }]
      st.setWorksheet(ws, 0)
    },
    {
      thema: process.env.ERZ_THEMA ?? 'Der Weberaufstand 1844',
      klasse: Number(process.env.ERZ_KLASSE ?? 8),
      ziele:
        process.env.ERZ_ZIELE ??
        'Die Lernenden können Ursachen des Weberaufstands erklären und zwischen belegten und erfundenen Teilen einer Erzählung unterscheiden.',
      setup: {
        perspektive: process.env.ERZ_PERSPEKTIVE ?? 'ich',
        laenge: process.env.ERZ_LAENGE ?? 'kurz',
        ...(process.env.ERZ_FIGUR ? { figur: process.env.ERZ_FIGUR } : {}),
        ...(process.env.ERZ_GERAEUSCHE ? { geraeusche: true } : {})
      }
    }
  )
  await page.waitForTimeout(1200)
  const baustein = Boolean(process.env.ERZ_BAUSTEIN)
  if (!baustein && !(await page.locator('[data-erzaehlung-karte]').count())) problems.push('Einstellungskarte der Erzählung fehlt im Schritt Thema')
  const start = Date.now()
  if (baustein) {
    // Blatt mit einem Merkkasten in den Editor, dann über das ⋯-Menü
    await page.evaluate(() => {
      const ws = structuredClone(window.__selftest.worksheetJetzt())
      const setup = ws.meta.erzaehlung
      delete ws.meta.erzaehlung
      ws.meta.title = 'Probe'
      ws.outline = { title: 'Probe', learningGoals: [], minutes: 45, teacherNote: '', items: [] }
      ws.sheets = [
        { ...ws.sheets[0], label: 'Blatt', blocks: [{ id: 'm1', type: 'infoBox', variant: 'merke', title: 'Merke', body: 'Merke A: Rom war eine Großstadt.' }] }
      ]
      window.__erzSetup = setup
      window.__selftest.setWorksheet(ws, 2)
    })
    await page.waitForTimeout(2500)
    const rahmen = page.locator('.ws-editor-pages .editor-block', { hasText: 'Merke A' }).last()
    await rahmen.scrollIntoViewIfNeeded()
    await rahmen.hover()
    await page.waitForTimeout(300)
    await rahmen.locator('[aria-label="Weitere Aktionen"]').first().click()
    await page.getByRole('menuitem', { name: 'Darunter einfügen' }).click()
    await page.waitForTimeout(400)
    const eintrag = page.locator('[data-menue-erzaehlung]').last()
    if (!(await eintrag.isVisible())) throw new Error('Menüpunkt „Geschichtserzählung mit KI …" fehlt')
    await eintrag.click()
    await page.locator('[data-erzaehlung-starten]').waitFor({ timeout: 5000 })
    const p = process.env.ERZ_PERSPEKTIVE ?? 'ich'
    await page.locator('[data-erzaehlung-perspektive] label').nth(['ich', 'aussen', 'mehrere'].indexOf(p)).click()
    await page.screenshot({ path: join(out, 'dialog.png') })
    await page.locator('[data-erzaehlung-starten]').click()
  } else await page.locator('[data-erzaehlung-erstellen]').click()
  console.log('Erstellen gestartet …')
  let fertig = false
  for (let i = 0; i < (process.env.ERZ_ATTRAPPE ? 20 : 200) && !fertig; i++) {
    await page.waitForTimeout(3000)
    if (await page.locator('text=/\\d+ mit Fehler/').count()) break
    fertig = await page.evaluate(() => {
      const ws = window.__selftest.worksheetJetzt()
      const bl = ws?.sheets?.[0]?.blocks ?? []
      return Boolean(
        (ws?.sheets?.[0]?.label === 'Geschichtserzählung' || bl.some((b) => b.type === 'audio' && b.vertontText)) && bl.some((b) => b.type === 'task')
      )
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
    throw new Error(`Keine Erzählung – ${(text.match(/.*(Fehler|fehlgeschlagen|nicht).*/g) ?? []).slice(-6).join(' | ')}`)
  }
  await page.waitForTimeout(4000)
  console.log(`fertig nach ${Math.round((Date.now() - start) / 1000)} s`)
  const ws = await page.evaluate(() => window.__selftest.worksheetJetzt())
  writeFileSync(join(out, 'blatt.json'), JSON.stringify(ws, null, 2))
  const schueler = await page.evaluate(() => window.__selftest.printHtmlAuswahl({}))
  writeFileSync(join(out, 'schueler.html'), schueler)
  writeFileSync(join(out, 'loesung.html'), await page.evaluate(() => window.__selftest.printHtmlAuswahl({ keyOnly: true })))
  // Auf dem Schülerblatt: Kennzeichnung über dem Text, Prüfbericht NICHT, Hörtext ohne zweites Transkript
  // nur der sichtbare Teil: in den Stilangaben stehen dieselben Wörter als Kommentar
  const koerper = schueler.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
  if (!/Erzählung|erfunden/i.test(koerper)) problems.push('Kennzeichnung als Erzählung fehlt auf dem Schülerblatt')
  if (koerper.includes('Prüfbericht')) problems.push('Prüfbericht steht auf dem Schülerblatt')
  if (koerper.includes('Text der Aufnahme')) problems.push('Hörfassung zeigt den Text ein zweites Mal')
  // Online-Blatt (23.12.2026): mit Server-Freigabe trägt der Hörtext einen Anker für den Abspieler (nie den Text)
  const mitAnker = await page.evaluate(() => {
    const ws = structuredClone(window.__selftest.worksheetJetzt())
    const a = ws.sheets[0].blocks.find((b) => b.type === 'audio')
    if (!a) return 'kein Hörtext'
    a.url = 'https://schule.example/h/AbCdEfGhIjKlMnOpQr12'
    window.__selftest.setWorksheet(ws)
    return ''
  })
  if (mitAnker) problems.push(mitAnker)
  await page.waitForTimeout(1500)
  const mitQr = await page.evaluate(() => window.__selftest.printHtmlAuswahl({}))
  if (!mitQr.includes('data-hoer-ton="https://schule.example/h/AbCdEfGhIjKlMnOpQr12"')) problems.push('Anker für den Online-Abspieler fehlt')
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
