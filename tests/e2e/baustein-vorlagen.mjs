// Wache für „Meine Bausteine" (14.12.2026, Etappe 3) – mit KI-ATTRAPPE (vorher: npx electron-vite build).
// Aufruf: node tests/e2e/baustein-vorlagen.mjs <Ausgabeordner> [ipad]
//
// KI-Fenster → Vorschau → „Als Vorlage speichern" → ⋯ › Darunter › „Aus meinen Bausteinen …" → Vorschau → „So einfügen"
// (neue Kennungen) → noch einmal „Für dieses Blatt neu erzeugen" (KI mit Vorlage) → Einfügen → Vorlage löschen.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/baustein-vorlagen')
const ipad = process.argv[3] === 'ipad'
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-vorlagen-'))

const leer = { kind: 'lines', count: 1, heightMm: 0, gapText: '', options: [], correct: [], pairs: [], items: [], rows: [], statements: [], labels: [] }
const roh = (patch) => ({
  outlineIndex: 0,
  type: 'task',
  stars: 0,
  title: '',
  body: '',
  variant: '',
  instruction: '',
  operator: '',
  afb: 'I',
  afbReason: '',
  socialForm: 'EA',
  minutes: 5,
  points: 0,
  solution: '',
  answer: leer,
  parts: [],
  headers: [],
  rows: [],
  ...patch
})
const KEIN_FREI = { position: -1, title: '', anweisung: '', spalten: 1, karten: false, felder: [] }
const MERKE = (t) => roh({ type: 'infoBox', variant: 'merke', title: `Merke: ${t}`, body: 'Teile den Zähler durch den Nenner.' })
const attrappe = join(userData, 'ki-attrappe.json')
const protokoll = join(userData, 'ki-protokoll.jsonl')
writeFileSync(
  attrappe,
  JSON.stringify({
    verzoegerungMs: 400,
    protokoll,
    antworten: {
      eigener_baustein: {
        folge: [
          { rueckfragen: [], hinweis: '', bausteine: [MERKE('Erste Fassung')], frei: KEIN_FREI },
          { rueckfragen: [], hinweis: 'An das Blatt angepasst.', bausteine: [MERKE('Neu erzeugt')], frei: KEIN_FREI }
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
const ohneTrenn = (s) => (s ?? '').replace(/­/g, '')

const app = await electron.launch({
  args: ['.', `--user-data-dir=${userData}`],
  env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: attrappe }
})
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
  await app.evaluate(({ BrowserWindow }, gr) => BrowserWindow.getAllWindows()[0]?.setSize(gr[0], gr[1]), ipad ? [820, 1180] : [1500, 1000])
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.wsMaterialtext(3))
  await page.waitForTimeout(1500)
  await page.evaluate(() => {
    const ws = structuredClone(window.__selftest.worksheetJetzt())
    ws.sheets[0].blocks.push({ id: 'm1', type: 'infoBox', variant: 'merke', title: 'Merke', body: 'Merke A: Anker.' })
    window.__selftest.setWorksheet(ws)
  })
  await page.waitForTimeout(2000)
  const bloecke = () => page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks)
  const menue = async (eintrag) => {
    const rahmen = page.locator('.ws-editor-pages .editor-block', { hasText: 'Merke A' }).last()
    await rahmen.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await rahmen.hover()
    await page.waitForTimeout(300)
    await rahmen
      .locator('[aria-label="Weitere Aktionen"]')
      .first()
      .evaluate((el) => el.click())
    await page.getByRole('menuitem', { name: 'Darunter einfügen' }).click()
    await page.waitForTimeout(400)
    await page.locator(eintrag).last().click()
  }

  // ① KI-Fenster → Vorlage speichern
  await menue('[data-menue-eigener]')
  await page.locator('[data-eigen-wunsch]').fill('Merkkasten zum Umrechnen von Brüchen')
  await page.locator('[data-eigen-los]').click()
  // Läuft im Hintergrund; danach über das ⋯-Menü des neuen Bausteins als Vorlage speichern
  await page.waitForFunction(() => window.__selftest.worksheetJetzt().sheets[0].blocks.some((b) => /Erste Fassung/.test(b.title ?? '')), null, {
    timeout: 20000
  })
  await page.waitForTimeout(800)
  const neuer = page.locator('.ws-editor-pages .editor-block', { hasText: 'Erste Fassung' }).last()
  await neuer.scrollIntoViewIfNeeded()
  await neuer.hover()
  await page.waitForTimeout(300)
  await neuer.locator('[aria-label="Weitere Aktionen"]').first().click()
  await page.locator('[data-menue-vorlage-speichern]').last().click()
  await page.locator('[data-vorlage-titel]').fill('Bruch-Merkkasten')
  pruefe((await page.locator('[data-vorlage-teilen]').count()) === 0, 'Am PC ohne Server: kein Teilen mit der Fachschaft')
  await page.screenshot({ path: join(out, '1-speichern.png') })
  await page.locator('[data-vorlage-ok]').click()
  await page.waitForTimeout(800)
  const gespeichert = await page.evaluate(() => window.api.bausteine.liste())
  pruefe(
    gespeichert.length === 1 &&
      gespeichert[0].titel === 'Bruch-Merkkasten' &&
      gespeichert[0].wunsch.includes('Brüchen') &&
      gespeichert[0].bausteine.length === 1,
    'Vorlage mit Inhalt und Wunsch gespeichert'
  )
  const vorher = (await bloecke()).length

  // ② Aus meinen Bausteinen → So einfügen
  await menue('[data-menue-vorlagen]')
  await page.locator('[data-vorlage-eintrag]').first().waitFor({ timeout: 5000 })
  await page.locator('[data-vorlage-eintrag]').first().click()
  await page.waitForTimeout(800)
  pruefe(/Erste Fassung/.test(ohneTrenn(await page.locator('[data-vorlagen-vorschau]').textContent())), 'Auswahl zeigt die Vorlage wie gedruckt')
  await page.screenshot({ path: join(out, '2-auswahl.png') })
  await page.locator('[data-vorlage-einfuegen]').click()
  await page.waitForTimeout(1200)
  let b = await bloecke()
  const i = b.findIndex((x) => x.id === 'm1')
  pruefe(
    b.length === vorher + 1 && /Erste Fassung/.test(b[i + 1]?.title ?? '') && b[i + 1].id !== gespeichert[0].bausteine[0].id,
    `„So einfügen": unter dem Baustein, mit neuer Kennung, ohne KI (${b.length}/${vorher + 1}: ${b
      .map((x) => x.id + ':' + (x.title ?? ''))
      .join(' | ')} – Vorlage ${gespeichert[0].bausteine[0].id})`
  )
  const anfragenVorher = readFileSync(protokoll, 'utf8').trim().split('\n').length

  // ③ Für dieses Blatt neu erzeugen
  await menue('[data-menue-vorlagen]')
  await page.locator('[data-vorlage-eintrag]').first().click()
  await page.waitForTimeout(500)
  await page.locator('[data-vorlage-neu]').click()
  await page
    .waitForFunction(() => window.__selftest.worksheetJetzt().sheets[0].blocks.some((b) => /Neu erzeugt/.test(b.title ?? '')), null, { timeout: 20000 })
    .catch(() => undefined)
  const letzte = JSON.parse(readFileSync(protokoll, 'utf8').trim().split('\n').pop())
  pruefe(
    readFileSync(protokoll, 'utf8').trim().split('\n').length === anfragenVorher + 1 &&
      /Bisheriger Vorschlag/.test(letzte.user) &&
      /Vorlage für dieses Blatt neu erzeugen/.test(letzte.user) &&
      /Brüchen/.test(letzte.user),
    '„Neu erzeugen": eine KI-Anfrage mit Wunsch und Vorlage, ohne Rückfragen'
  )
  await page.screenshot({ path: join(out, '3-neu.png') })
  b = await bloecke()
  pruefe(
    b.some((x) => /Neu erzeugt/.test(x.title ?? '')),
    'Neu erzeugte Fassung eingefügt'
  )

  // ④ Löschen
  page.once('dialog', (d) => d.accept())
  await menue('[data-menue-vorlagen]')
  await page.locator('[data-vorlage-eintrag]').first().click()
  await page.locator('[data-vorlage-loeschen]').click()
  await page.waitForTimeout(800)
  pruefe((await page.evaluate(() => window.api.bausteine.liste())).length === 0, 'Vorlage gelöscht')
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

console.log(problems.length ? `\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
