// Wache für „Eigener Baustein mit KI …" Etappe 4 (14.12.2026) – mit KI-ATTRAPPE (vorher: npx electron-vite build).
// Aufruf: node tests/e2e/baustein-pruefung.mjs <Ausgabeordner> [ipad]
//
//  1. Klassenarbeit: ⋯ › Darunter einfügen bietet KI-Baustein, Einfüge-Baustein und „Aus meinen Bausteinen"; der KI-Auftrag
//     trägt die Prüfungsregeln, Hilfen fallen weg, die Aufgabe behält Punkte; Punktesumme steigt.
//  2. Strg+V auf dem Blatt der Klassenarbeit öffnet den Einfüge-Baustein.
//  3. Arbeitsblatt: gestalteter Baustein mit Feldern trägt eine Aufgabennummer, die folgende Aufgabe zählt weiter;
//     Lücke und Sprechblase sind fürs Schülerblatt als Felder markiert.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/baustein-pruefung')
const ipad = process.argv[3] === 'ipad'
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-bausteinpruefung-'))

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
const kaAufgabe = {
  outlineIndex: 1,
  type: 'task',
  instruction: '**Tick** the correct answer.',
  operator: 'tick',
  afb: 'I',
  solution: 'a)',
  points: 3,
  answer: { kind: 'multipleChoice', options: ['a', 'b', 'c'], correct: [0] }
}
const teil = { blocks: [{ outlineIndex: 0, type: 'text', title: 'Text', body: 'Airport story for the test.', lineNumbers: true }, kaAufgabe] }
const attrappe = join(userData, 'ki-attrappe.json')
const protokoll = join(userData, 'ki-protokoll.jsonl')
writeFileSync(
  attrappe,
  JSON.stringify({
    verzoegerungMs: 300,
    protokoll,
    antworten: {
      exam_part: { folge: [teil] },
      eigener_baustein: {
        folge: [
          {
            rueckfragen: [],
            hinweis: '',
            bausteine: [
              roh({ type: 'scaffold', title: 'Tipp', body: 'Use the past form.' }),
              roh({
                instruction: '**Complete** the sentences in the simple past.',
                points: 4,
                afb: 'II',
                solution: 'went, saw',
                answer: { ...leer, kind: 'lines', count: 2 }
              })
            ],
            frei: KEIN_FREI
          }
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
  const blattText = async () => ohneTrenn(await page.locator('.ws-editor-pages').first().innerText())

  // ---------- 1. Klassenarbeit
  await page.click('[aria-label="Klassenarbeiten"]')
  await page.waitForSelector('text=Rahmen der Arbeit')
  await page.getByPlaceholder('z. B. Going abroad').fill('Wache Bausteine')
  await page.getByRole('button', { name: 'Vorschlag erzeugen' }).click()
  await page.getByRole('button', { name: 'Weiter zu den Aufgaben' }).click()
  await page.getByRole('button', { name: 'Arbeit erzeugen' }).first().click()
  await page.locator('.ws-editor-pages .ws-page').first().waitFor({ timeout: 30000 })
  await page.waitForTimeout(1000)
  const punkteVorher = await page.evaluate(() =>
    window.__selftest
      .examJetzt()
      .parts.flatMap((p) => p.blocks)
      .filter((b) => b.type === 'task')
      .reduce((s, b) => s + (b.points || 0), 0)
  )

  const menue = async () => {
    const rahmen = page.locator('.ws-editor-pages .editor-block', { hasText: 'Airport story' }).first()
    await rahmen.scrollIntoViewIfNeeded()
    await rahmen.hover()
    await page.waitForTimeout(300)
    await rahmen.locator('[aria-label="Weitere Aktionen"]').first().click()
    await page.getByRole('menuitem', { name: 'Darunter einfügen' }).click()
    await page.waitForTimeout(400)
  }
  await menue()
  pruefe(
    (await page.locator('[data-menue-eigener]').count()) > 0 &&
      (await page.locator('[data-menue-leer]').count()) > 0 &&
      (await page.locator('[data-menue-vorlagen]').count()) > 0,
    'Klassenarbeit: KI-Baustein, Einfüge-Baustein und Meine Bausteine im Menü'
  )
  await page.locator('[data-menue-eigener]').last().click()
  await page.locator('[data-eigen-wunsch]').fill('Lückensätze im simple past')
  await page.locator('[data-eigen-los]').click()
  // Hintergrund-Auftrag: Ergebnis kommt direkt in die Arbeit
  await page
    .waitForFunction(() => window.__selftest.examJetzt().parts.some((p) => p.blocks.some((b) => b.type === 'task' && /Complete/.test(b.instruction))), null, {
      timeout: 20000
    })
    .catch(() => undefined)
  await page.waitForTimeout(800)
  const anfrage = readFileSync(protokoll, 'utf8')
    .trim()
    .split('\n')
    .map((z) => JSON.parse(z))
    .filter((z) => /Lückensätze/.test(z.user))
    .pop()
  pruefe(Boolean(anfrage) && /PRÜFUNG \(Klassenarbeit\)/.test(anfrage.user) && /KEINE Tipps/.test(anfrage.user), 'KI-Auftrag trägt die Prüfungsregeln')
  const nachher = await blattText()
  pruefe(/Complete/.test(nachher) && !/Use the past form/.test(nachher), 'Aufgabe eingefügt, Tipp weggelassen')
  const punkte = await page.evaluate(() => {
    const e = window.__selftest.examJetzt()
    const bloecke = e.parts.flatMap((p) => p.blocks)
    const neu = bloecke.find((b) => b.type === 'task' && /Complete/.test(b.instruction))
    return { neu: neu?.points, afb: neu?.afb, summe: bloecke.filter((b) => b.type === 'task').reduce((s, b) => s + (b.points || 0), 0) }
  })
  pruefe(punkte.neu === 4 && punkte.afb === 'II', `Eingefügte Aufgabe behält Punkte und AFB (${JSON.stringify(punkte)})`)
  pruefe(punkte.summe === punkteVorher + 4, `Punktesumme der Arbeit zählt die neue Aufgabe mit (${punkteVorher} → ${punkte.summe})`)
  await page.screenshot({ path: join(out, '2-ka-eingefuegt.png') })

  // ---------- 2. Strg+V
  await page.locator('.ws-editor-pages .editor-block', { hasText: 'Airport story' }).first().dispatchEvent('pointerdown')
  await page.evaluate(() => {
    const d = new DataTransfer()
    d.setData('text/html', '<h2>Aus Word</h2><p>Ein <b>fetter</b> Satz.</p>')
    d.setData('text/plain', 'Aus Word\nEin fetter Satz.')
    ;(document.activeElement instanceof HTMLElement ? document.activeElement : document.body).blur?.()
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
  })
  const dlg = page.locator('[data-einfuege-baustein]')
  await dlg
    .first()
    .waitFor({ timeout: 8000 })
    .catch(() => undefined)
  pruefe(
    (await page.locator('[data-einfuege-vorschau]').count()) > 0 &&
      /Aus Word/.test(ohneTrenn(await page.locator('[data-einfuege-vorschau]').first().textContent())),
    'Strg+V in der Klassenarbeit öffnet den Einfüge-Baustein mit dem Inhalt'
  )
  await page.locator('.mantine-Modal-close').last().click()
  await page.waitForTimeout(500)

  // ---------- 3. Arbeitsblatt: Nummer für gestaltete Bausteine mit Feldern
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__selftest.wsMaterialtext(3))
  await page.waitForTimeout(1500)
  await page.evaluate(() => {
    const ws = structuredClone(window.__selftest.worksheetJetzt())
    const blocks = ws.sheets[0].blocks.filter((b) => b.type !== 'task')
    blocks.push(
      {
        id: 'g1',
        type: 'gestaltet',
        title: 'Comic',
        anweisung: 'Fill in the bubbles.',
        spalten: 2,
        felder: [
          { id: 'f1', art: 'sprechblase', text: '', loesung: 'I went to the zoo.' },
          { id: 'f2', art: 'luecke', text: 'Tom', loesung: 'saw' }
        ]
      },
      {
        id: 'g2',
        type: 'gestaltet',
        title: 'Domino',
        anweisung: 'Cut out.',
        spalten: 2,
        karten: true,
        felder: [
          { id: 'k1', art: 'text', text: '1/2' },
          { id: 'k2', art: 'text', text: '0,5' }
        ]
      },
      {
        id: 't9',
        type: 'task',
        instruction: '**Write** a story.',
        answer: { kind: 'lines', count: 3 },
        parts: [],
        solution: '',
        points: 0,
        afb: 'II',
        socialForm: 'EA'
      }
    )
    ws.sheets[0].blocks = blocks
    window.__selftest.setWorksheet(ws)
  })
  await page.waitForTimeout(2000)
  const nummern = await page.evaluate(() => {
    const seite = document.querySelector('.ws-editor-pages')
    const comic = seite.querySelector('.ws-gestaltet.ws-task .ws-task-num')?.textContent?.trim()
    const domino = [...seite.querySelectorAll('.ws-gestaltet')].find((g) => /Domino/.test(g.textContent.split(String.fromCharCode(173)).join('')))
    const aufgabe = [...seite.querySelectorAll('.ws-task')]
      .find((t) => /Write/.test(t.textContent))
      ?.querySelector('.ws-task-num')
      ?.textContent?.trim()
    return {
      comic,
      dominoTask: domino?.classList.contains('ws-task'),
      aufgabe,
      luecke: seite.querySelectorAll('[data-feld-luecke]').length,
      blase: seite.querySelectorAll('[data-feld-flaeche]').length
    }
  })
  pruefe(nummern.comic === '1' && nummern.aufgabe === '2', `Comic mit Feldern ist Aufgabe 1, die folgende Aufgabe 2 (${JSON.stringify(nummern)})`)
  pruefe(nummern.dominoTask === false, 'Domino ohne Felder bleibt ohne Nummer')
  pruefe(nummern.luecke === 1 && nummern.blase === 1, 'Lücke und leere Sprechblase sind als Felder markiert')
  await page.screenshot({ path: join(out, '3-nummer.png') })
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

console.log(problems.length ? `\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
