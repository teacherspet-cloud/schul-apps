// Wache für „Eigener Baustein mit KI …" (14.12.2026, Etappe 1) – mit KI-ATTRAPPE, ohne echte KI (vorher: npm run build).
// Aufruf: node tests/e2e/eigener-baustein.mjs <Ausgabeordner> [ipad]
//
// Ablauf: ⋯-Menü → „Darunter einfügen" → „Eigener Baustein mit KI …" → Wunsch → Rückfragen → Vorschau → Nachbessern →
// Einfügen (an der richtigen Stelle) → Strg+Z nimmt es zurück.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/eigener-baustein')
const ipad = process.argv[3] === 'ipad'
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-eigener-'))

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
const teil = (instruction, solution) => ({ instruction, answer: leer, solution })
const MERKE = roh({ type: 'infoBox', variant: 'merke', title: 'Merke: Bruch als Dezimalzahl', body: 'Teile den Zähler durch den Nenner: 3/4 = 3 : 4 = 0,75.' })
const AUFGABE = (n) =>
  roh({
    instruction: `**Schreibe** die Brüche als Dezimalzahl (${n} Karten).`,
    operator: 'Schreibe',
    parts: [teil('1/2 =', '0,5'), teil('1/4 =', '0,25'), teil('3/4 =', '0,75')],
    solution: '0,5; 0,25; 0,75'
  })

// Seit Etappe 2 gehört „frei“ zum Schema – ohne das Feld fordert die App neu an
const KEIN_FREI = { position: -1, title: '', anweisung: '', spalten: 1, karten: false, felder: [] }
const attrappe = join(userData, 'ki-attrappe.json')
const protokoll = join(userData, 'ki-protokoll.jsonl')
writeFileSync(
  attrappe,
  JSON.stringify({
    verzoegerungMs: 600,
    protokoll,
    antworten: {
      eigener_baustein: {
        folge: [
          { rueckfragen: [{ frage: 'Wie viele Karten?', optionen: ['8', '12', '16'] }], hinweis: '', bausteine: [], frei: KEIN_FREI },
          { rueckfragen: [], hinweis: 'Domino als Zuordnungsaufgabe angenähert.', bausteine: [MERKE, AUFGABE(12)], frei: KEIN_FREI },
          { rueckfragen: [], hinweis: '', bausteine: [MERKE, AUFGABE(8)], frei: KEIN_FREI }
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
const anfragen = () => {
  try {
    return readFileSync(protokoll, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((z) => JSON.parse(z))
      .filter((a) => a.schemaName === 'eigener_baustein')
  } catch {
    return []
  }
}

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
    const blocks = ws.sheets[0].blocks
    blocks.push({ id: 'm1', type: 'infoBox', variant: 'merke', title: 'Merke', body: 'Merke A: Die Verfassung trat 1919 in Kraft.' })
    blocks.push({
      id: 'a1',
      type: 'task',
      instruction: 'Fasse den Bericht zusammen.',
      operator: 'Fasse zusammen',
      afbReason: '',
      socialForm: 'EA',
      answer: { kind: 'lines', count: 4 },
      parts: [],
      solution: '',
      points: 0,
      minutes: 10
    })
    window.__selftest.setWorksheet(ws)
  })
  await page.waitForTimeout(2000)
  const reihenfolge = () => page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks.map((b) => `${b.id}:${b.type}`))
  const start = await reihenfolge()

  // ⋯-Menü am Merkkasten → Darunter einfügen → Eigener Baustein mit KI …
  const rahmen = page.locator('.ws-editor-pages .editor-block', { hasText: 'Merke A' }).last()
  await rahmen.scrollIntoViewIfNeeded()
  await rahmen.hover()
  await page.waitForTimeout(300)
  await rahmen.locator('[aria-label="Weitere Aktionen"]').first().click()
  await page.getByRole('menuitem', { name: 'Darunter einfügen' }).click()
  await page.waitForTimeout(400)
  const eintrag = page.locator('[data-menue-eigener]').last()
  pruefe(await eintrag.isVisible(), 'Menü: „Eigener Baustein mit KI …" steht im Untermenü')
  await page.screenshot({ path: join(out, '1-menue.png') })
  await eintrag.click()

  const fenster = page.locator('[data-eigener-baustein]').last()
  await page.locator('[data-eigen-wunsch]').waitFor({ timeout: 5000 })
  pruefe((await page.locator('[data-eigen-beispiel]').count()) >= 4, 'Wunsch: Beispiel-Chips')
  await page.locator('[data-eigen-beispiel]').first().click()
  pruefe((await page.locator('[data-eigen-wunsch]').inputValue()).length > 5, 'Beispiel-Chip füllt den Wunsch')
  await page.locator('[data-eigen-wunsch]').fill('Domino zum Ausschneiden: Bruch ↔ Dezimalzahl')
  await page.screenshot({ path: join(out, '2-wunsch.png') })
  await page.locator('[data-eigen-los]').click()
  await page.waitForTimeout(500)
  // Hintergrund: Fenster zu, Auftrag in der Leiste, Blatt bleibt bedienbar
  pruefe(!(await fenster.isVisible().catch(() => false)), 'Fenster schließt sofort nach „Im Hintergrund erstellen"')
  const leiste = ((await page.locator('body').innerText()) ?? '').replace(/\u00ad/g, '')
  pruefe(/[0-9] läuft|Eigener Baustein/i.test(leiste), 'Auftrag erscheint in der Auftragsleiste')
  const rahmen2 = page.locator('.ws-editor-pages .editor-block', { hasText: 'Merke A' }).last()
  await rahmen2.hover()
  pruefe(await rahmen2.isVisible(), 'Blatt bleibt während des Auftrags bedienbar')

  // Rückfrage der KI als eigenes Fenster
  await page.locator('[data-eigen-frage="0"]').waitFor({ timeout: 15000 })
  pruefe(/Wie viele Karten/.test(await page.locator('[data-eigen-frage="0"]').innerText()), 'Rückfrage der KI erscheint mit Antwort-Chips')
  await page.screenshot({ path: join(out, '3-rueckfrage.png') })
  await page.locator('[data-eigen-option="12"]').click()
  await page.locator('[data-eigen-antworten]').click()

  // Ergebnis kommt direkt aufs Blatt
  const im = start.indexOf('m1:infoBox')
  await page
    .waitForFunction((n) => window.__selftest.worksheetJetzt().sheets[0].blocks.length === n, start.length + 2, { timeout: 20000 })
    .catch(() => undefined)
  const jetzt = await reihenfolge()
  pruefe(
    jetzt.length === start.length + 2 && jetzt[im + 1].endsWith(':infoBox') && jetzt[im + 2].endsWith(':task') && jetzt[im + 3] === 'a1:task',
    `Die zwei Bausteine stehen direkt unter dem Merkkasten (${jetzt.join(' | ')})`
  )
  const text = ((await page.locator('.ws-editor-pages').first().textContent()) ?? '').replace(/\u00ad/g, '')
  pruefe(/Bruch als Dezimalzahl/.test(text) && /12 Karten/.test(text), 'Inhalt nach der Antwort steht auf dem Blatt')
  const a = anfragen()
  pruefe(a.length === 2 && /Wie viele Karten\? → 12/.test(a[1].user) && /Domino/.test(a[1].user), 'Zweite Anfrage enthält Wunsch und Antwort')
  pruefe(/Davor steht: .*Merke A/.test(a[0].user), 'Die KI kennt die Stelle (Baustein davor)')
  await page.screenshot({ path: join(out, '4-eingefuegt.png') })

  // Rückgängig / Wiederherstellen im Hinweis
  const zurueck = page.locator('[data-ki-rueckgaengig]').last()
  await zurueck.waitFor({ timeout: 5000 }).catch(() => undefined)
  pruefe(await zurueck.isVisible().catch(() => false), 'Hinweis mit „Rückgängig" erscheint')
  await zurueck.click().catch(() => undefined)
  await page.waitForTimeout(1200)
  pruefe((await reihenfolge()).join() === start.join(), '„Rückgängig" nimmt den Baustein heraus')
  await page.screenshot({ path: join(out, '5-rueckgaengig.png') })
  await page
    .locator('[data-ki-wiederherstellen]')
    .last()
    .click()
    .catch(() => undefined)
  await page.waitForTimeout(1200)
  pruefe((await reihenfolge()).join() === jetzt.join(), '„Wiederherstellen" setzt ihn an dieselbe Stelle zurück')
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

console.log(problems.length ? `\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
