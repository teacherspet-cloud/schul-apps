// Wache: Tafelbild zum ARBEITSBLATT entsteht wie in der Tafelbild-App (28.11.2026) – mit KI-ATTRAPPE (vorher: npm run build).
// Aufruf: node tests/e2e/tafelbild-arbeitsblatt.mjs <Ausgabeordner>
//
// Befund der Lehrkraft: Tafelbilder beim Arbeitsblatt schlechter als in der Tafelbild-App. Jetzt: gleiche Pipeline,
// gezeichnete Tafeln (Klapptafel + Heftbild) als Bild, Ablauf mit erwarteten Beiträgen, Tafelbild in „Meine Tafelbilder",
// Druckfassung mit Bild. Alles im WEGWERF-Profil.
import { _electron as electron } from 'playwright-core'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/tafelbild-arbeitsblatt')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-tb-blatt-'))
const protokoll = join(userData, 'ki-protokoll.jsonl')
const attrappe = join(userData, 'ki-attrappe.json')
const lage = { x: -1, y: -1, w: -1, h: -1 }
const k = (id, titel, punkte, o = {}) => ({ id, titel, punkte, rolle: 'aspekt', farbe: 'grund', symbol: '', zeit: '', niveau: 1, schritt: 2, lueckenWoerter: [], lage, ausAufgaben: '', ...o })
writeFileSync(
  attrappe,
  JSON.stringify({
    verzoegerungMs: 100,
    protokoll,
    antworten: {
      tafelbild_inhalt: {
        titel: 'How do words work in action?',
        struktur: 'netz',
        strukturGrund: 'Ein Begriff mit Aspekten',
        impuls: 'Explain the words from task 1.',
        knoten: [
          k('k1', 'Vocabulary', [], { rolle: 'zentrum', farbe: 'gelb', schritt: 1, ausAufgaben: 'A1' }),
          k('k2', 'Meaning', ['context', 'collocations'], { farbe: 'blau', ausAufgaben: 'A1, A2' }),
          k('k3', 'Use', ['own sentences'], { farbe: 'rot', schritt: 3, ausAufgaben: 'A2' })
        ],
        beziehungen: [
          { von: 'k1', nach: 'k2', beschriftung: 'needs', art: 'pfeil' },
          { von: 'k1', nach: 'k3', beschriftung: '', art: 'pfeil' }
        ],
        aspekte: [],
        merksatz: { titel: 'Remember!', text: 'Words live in context.', lueckenWoerter: [] },
        hausaufgabe: '',
        zeichnungen: [],
        farbLegende: [{ farbe: 'gelb', bedeutung: 'key term' }],
        schritte: [
          { nr: 1, phase: 'Einstieg', impuls: 'Nennt die neuen Wörter.', erwartet: 'Wörter aus A1' },
          { nr: 2, phase: 'Sicherung', impuls: 'Erklärt ihre Bedeutung.', erwartet: 'Bedeutung im Kontext' }
        ]
      }
    }
  })
)

const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const anfragen = () =>
  existsSync(protokoll)
    ? readFileSync(protokoll, 'utf-8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((z) => JSON.parse(z))
    : []

const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: attrappe } })
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 1050))
await warteAufOberflaeche(page)

try {
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.wsMitTafelbild())
  await page.waitForTimeout(2000)
  // Reiter „Tafelbild"
  await page.locator('label').filter({ hasText: /^Tafelbild/ }).first().click()
  await page.waitForTimeout(800)
  /*
   * Befund 01.12.2026 (Erdkunde „Gradnetz"): alte Stichpunkt-Tafelbilder sahen auf JEDER Fläche aus wie die Klapptafel.
   * Beim Öffnen werden sie jetzt ohne KI wie in der Tafelbild-App gesetzt – alle vier Formate, verknüpft.
   */
  const gesetzt = page.locator('[data-board-bild] img')
  await gesetzt.first().waitFor({ timeout: 30000 }).catch(() => undefined)
  pruefe((await gesetzt.count()) === 1, 'Altes Stichpunkt-Tafelbild von selbst wie in der App gesetzt (Bild statt Textfelder)')
  pruefe(!anfragen().length, `Dafür keine KI-Anfrage (${anfragen().length})`)
  const ws0 = await page.evaluate(() => window.__selftest.wsJetzt())
  const f0 = (ws0.boards ?? []).map((b) => b.bild?.format)
  pruefe(['klapptafel', 'whiteboard', 'flipchart', 'heft'].every((f) => f0.includes(f)), `Alle vier Formate aus dem alten Tafelbild (${f0.join(', ')})`)
  const heft0 = (ws0.boards ?? []).find((b) => b.bild?.format === 'heft')
  pruefe(Boolean(heft0 && heft0.bild.seitenverhaeltnis < 1), 'Heft hochkant gesetzt, nicht wie die Klapptafel')
  pruefe(Boolean(ws0.boards?.[0]?.bild?.tafelbildId), 'Mit einem Tafelbild in „Meine Tafelbilder" verknüpft')
  const g0 = ws0.boards?.[0]?.bild?.tafelbildId ? await page.evaluate(async (x) => (await window.api.tafelbilder.get(x)).payload, ws0.boards[0].bild.tafelbildId).catch(() => null) : null
  pruefe((g0?.inhalt?.knoten ?? []).some((k) => k.titel === 'Check four criteria'), 'Inhalt des alten Tafelbilds übernommen')
  await page.screenshot({ path: join(out, '0-alt-gesetzt.png') })
  const knopf = page.locator('[data-tafelbild-neu]').first()
  pruefe(await knopf.isVisible().catch(() => false), 'Knopf „Neu erstellen" (Pipeline der App)')
  await knopf.click()
  await page.waitForFunction(() => window.__selftest.wsJetzt().boards?.[0]?.steps?.[0]?.expected === 'Wörter aus A1', null, { timeout: 60000 }).catch(() => undefined)
  const bild = page.locator('[data-board-bild] img')
  await bild.first().waitFor({ timeout: 60000 }).catch(() => undefined)
  pruefe((await bild.count()) === 1, 'Gezeichnete Tafel als Bild statt Textspalten')
  const breite = await bild.first().evaluate((e) => e.naturalWidth).catch(() => 0)
  pruefe(breite >= 1000, `Bild in guter Auflösung (${breite} px)`)
  pruefe(anfragen().some((z) => z.schemaName === 'tafelbild_inhalt'), 'Anfrage über die Pipeline der Tafelbild-App (tafelbild_inhalt)')
  const ws = await page.evaluate(() => window.__selftest.wsJetzt())
  const formate = (ws.boards ?? []).map((b) => b.bild?.format)
  pruefe(['klapptafel', 'whiteboard', 'flipchart', 'heft'].every((f) => formate.includes(f)), `Alle vier Formate (${formate.join(', ')})`)
  const id = ws.boards?.[0]?.bild?.tafelbildId
  pruefe(Boolean(id), 'Verknüpft mit einem Tafelbild')
  const erwartet = ws.boards?.[0]?.steps?.[0]?.expected ?? ''
  pruefe(erwartet === 'Wörter aus A1', `Ablauf mit erwarteten Beiträgen („${erwartet}")`)
  const herkunft = (ws.boards?.[0]?.sections ?? []).map((s) => s.fromTasks).filter(Boolean)
  pruefe(herkunft.includes('A1, A2'), `Herkunft je Kasten („aus Aufgabe …": ${herkunft.join(' | ')})`)
  // In „Meine Tafelbilder"
  const gespeichert = id ? await page.evaluate(async (x) => (await window.api.tafelbilder.get(x)).payload, id).catch(() => null) : null
  pruefe(Boolean(gespeichert?.tafeln?.length === 4 && gespeichert?.inhalt?.knoten?.length === 3), 'Tafelbild liegt in „Meine Tafelbilder" (4 Formate, 3 Kästen)')
  pruefe((await page.locator('table.ws-board-steps').count()) >= 1, 'Ablauftabelle unter der Tafel')
  await page.screenshot({ path: join(out, '1-tafelbild-wie-app.png') })
  // Formate umschalten
  const seg = page.locator('[data-tafelbild-formate]')
  if (await seg.isVisible().catch(() => false)) {
    await seg.getByText(/Heft/).first().click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(out, '2-heftbild.png') })
  }
  // Druckfassung enthält das Bild
  const html = await page.evaluate(() => window.__selftest.printHtmlMitTafelbild())
  pruefe(/data-board-bild[\s\S]*?<img/.test(html), 'Druckfassung zeigt die gezeichnete Tafel')
} catch (e) {
  problems.push(`Abbruch: ${e instanceof Error ? e.message : String(e)}`)
}

await app.close()
rmSync(userData, { recursive: true, force: true })
if (problems.length) {
  console.log('\nProbleme:')
  for (const p of problems) console.log(`- ${p}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
