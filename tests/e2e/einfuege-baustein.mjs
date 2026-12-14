// Wache für den Einfüge-Baustein (14.12.2026) – mit KI-ATTRAPPE (vorher: npx electron-vite build).
// Aufruf: node tests/e2e/einfuege-baustein.mjs <Ausgabeordner> [ipad]
//
// ① ⋯ → „Darunter einfügen" → „Leerer Baustein zum Einfügen …" → Word-HTML einfügen (Überschrift, fett/kursiv/unterstrichen,
//   hochgestellt, Word-Liste, Tabelle mit verbundenen Zellen, Bild) → Vorschau → „Optimieren" (Attrappe) → Original → Einfügen
// ② Strg+V auf dem Blatt ohne Textfeld → Fenster mit Vorschau → Einfügen unter dem angeklickten Baustein
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/einfuege-baustein')
const ipad = process.argv[3] === 'ipad'
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-einfuegen-'))

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal{margin:0}</style></head><body lang=DE>
<div class=WordSection1>
<h2>Die Hauptstädte Europas</h2>
<p class=MsoNormal>Paris ist <b>sehr wichtig</b> und <i>schön</i>, die <u>Seine</u> fließt hindurch.<sup>1</sup><o:p></o:p></p>
<p class=MsoListParagraphCxSpFirst style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>·<span>&nbsp;&nbsp;</span></span><![endif]>Eiffelturm</p>
<p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>·<span>&nbsp;&nbsp;</span></span><![endif]>Louvre</p>
<table class=MsoTableGrid border=1>
<tr><td colspan=2><p><b>Länder</b></p></td><td><b>Fluss</b></td></tr>
<tr><td rowspan=2>West</td><td>Frankreich</td><td>Seine</td></tr>
<tr><td>Spanien</td><td>Tajo</td></tr>
</table>
<p class=MsoNormal><img width=320 src="${PNG}" alt="Karte von Europa"></p>
<p class=MsoNormal>H<sub>2</sub>O kostet 5 $.</p>
</div></body></html>`

const leer = { kind: 'lines', count: 3, heightMm: 0, gapText: '', options: [], correct: [], pairs: [], items: [], rows: [], statements: [], labels: [] }
const attrappe = join(userData, 'ki-attrappe.json')
const protokoll = join(userData, 'ki-protokoll.jsonl')
writeFileSync(
  attrappe,
  JSON.stringify({
    verzoegerungMs: 400,
    protokoll,
    antworten: {
      eingefuegt_optimieren: {
        hinweis: 'Aufgabe aus dem Text gemacht.',
        bausteine: [
          {
            type: 'text',
            title: 'Die Hauptstädte Europas',
            body: 'Paris ist **sehr wichtig**.',
            variant: '',
            instruction: '',
            answer: leer,
            parts: [],
            headers: [],
            rows: []
          },
          {
            type: 'image',
            description: 'B1',
            caption: 'Europa',
            body: '',
            title: '',
            variant: '',
            instruction: '',
            answer: leer,
            parts: [],
            headers: [],
            rows: []
          },
          {
            type: 'task',
            title: '',
            body: '',
            variant: '',
            instruction: '**Nenne** zwei Sehenswürdigkeiten in Paris.',
            operator: 'Nenne',
            answer: leer,
            parts: [],
            solution: 'Eiffelturm, Louvre',
            headers: [],
            rows: []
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
    ws.sheets[0].blocks.push({ id: 'm1', type: 'infoBox', variant: 'merke', title: 'Merke', body: 'Merke A: Hauptstädte.' })
    ws.sheets[0].blocks.push({ id: 'm2', type: 'infoBox', variant: 'tipp', title: 'Tipp', body: 'Tipp B: Atlas nutzen.' })
    window.__selftest.setWorksheet(ws)
  })
  await page.waitForTimeout(2000)
  const typen = () => page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks.map((b) => `${b.id}:${b.type}`))
  const start = await typen()

  // ① über das Menü
  const rahmen = page.locator('.ws-editor-pages .editor-block', { hasText: 'Merke A' }).last()
  await rahmen.scrollIntoViewIfNeeded()
  await rahmen.hover()
  await page.waitForTimeout(300)
  await rahmen.locator('[aria-label="Weitere Aktionen"]').first().click()
  await page.getByRole('menuitem', { name: 'Darunter einfügen' }).click()
  await page.waitForTimeout(400)
  const eintrag = page.locator('[data-menue-leer]').last()
  pruefe(await eintrag.isVisible(), 'Menü: „Leerer Baustein zum Einfügen …"')
  await eintrag.click()
  await page.locator('[data-einfuege-flaeche]').waitFor({ timeout: 5000 })
  await page.screenshot({ path: join(out, '1-leer.png') })
  await page.evaluate((html) => {
    const dt = new DataTransfer()
    dt.setData('text/html', html)
    dt.setData('text/plain', 'Die Hauptstädte Europas')
    document.querySelector('[data-einfuege-flaeche]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, WORD)
  await page.locator('[data-einfuege-vorschau]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(1200)
  const zaehlung = await page.locator('[data-einfuege-zaehlung]').innerText()
  pruefe(/text/i.test(zaehlung) && /tabelle/i.test(zaehlung) && /abbildung/i.test(zaehlung), `Zählung: ${zaehlung.replace(/\n/g, ' · ')}`)
  const v = page.locator('[data-einfuege-vorschau]')
  const vText = ((await v.textContent()) ?? '').replace(/­/g, '')
  pruefe(/Die Hauptstädte Europas/.test(vText) && /Eiffelturm/.test(vText) && /H₂O kostet 5 \$/.test(vText), 'Vorschau: Überschrift, Liste, H₂O und $ als Text')
  pruefe((await v.locator('strong, b').filter({ hasText: 'sehr wichtig' }).count()) >= 1, 'Vorschau: fett bleibt fett')
  pruefe(
    (await v.locator('th[colspan="2"]').count()) >= 1 && (await v.locator('td[rowspan="2"]').count()) >= 1,
    'Vorschau: verbundene Zellen (Kopf 2 Spalten, „West" 2 Zeilen)'
  )
  pruefe((await v.locator('img').count()) >= 1, 'Vorschau: Bild übernommen')
  await page.screenshot({ path: join(out, '2-vorschau.png') })

  // Vorschau nur mit den Bausteinen (14.12.2026): kein Kopf des Blattes, eigener Zoom
  pruefe(
    (await v.locator('.ws-header').evaluateAll((els) => els.filter((e) => e.getClientRects().length > 0).length)) === 0,
    'Vorschau ohne Kopf des Arbeitsblatts'
  )
  const blattZoom = () =>
    page.evaluate(() => [...document.querySelectorAll('[data-blatt-zoom]')].find((e) => !e.closest('[data-live-vorschau]'))?.getAttribute('data-blatt-zoom'))
  const fensterZoom = () => v.locator('[data-blatt-zoom]').first().getAttribute('data-blatt-zoom')
  const blattVorher = await blattZoom()
  const fensterVorher = await fensterZoom()
  const groesser = v.locator('[aria-label="Vergrößern"]').first()
  pruefe((await groesser.count()) === 1, 'Vorschau hat eigene Zoom-Knöpfe')
  await groesser.click().catch(() => undefined)
  await page.waitForTimeout(500)
  const blattNachher = await blattZoom()
  const fensterNachher = await fensterZoom()
  pruefe(
    fensterNachher !== fensterVorher && blattNachher === blattVorher,
    `+ im Fenster zoomt nur die Vorschau (Fenster ${fensterVorher} → ${fensterNachher}, Blatt ${blattVorher} → ${blattNachher})`
  )
  const knopf = await page.locator('[data-einfuege-uebernehmen]').boundingBox()
  const hoehe = await page.evaluate(() => window.innerHeight)
  pruefe(Boolean(knopf) && knopf.y + knopf.height <= hoehe, '„Einfügen“ ist ohne Rollen zu sehen')
  await page.locator('[data-einfuege-uebernehmen]').click()
  await page.waitForTimeout(1500)
  const nach = await page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks)
  const im = nach.findIndex((b) => b.id === 'm1')
  const neu = nach.slice(
    im + 1,
    nach.findIndex((b) => b.id === 'm2')
  )
  pruefe(neu.map((b) => b.type).join() === 'text,table,image,text', `Unter dem Merkkasten eingefügt (${neu.map((b) => b.type).join(', ')})`)
  const t0 = neu[0]
  pruefe(
    t0?.title === 'Die Hauptstädte Europas' &&
      /\*\*sehr wichtig\*\*/.test(t0.body) &&
      /\*schön\*/.test(t0.body) &&
      /\+\+Seine\+\+/.test(t0.body) &&
      /\^\{1\}/.test(t0.body) &&
      /- Eiffelturm\n- Louvre/.test(t0.body),
    `Textformat: ${JSON.stringify(t0?.body).slice(0, 160)}`
  )
  const tab = neu[1]
  pruefe(
    tab?.headers?.join('|') === 'Länder||Fluss' && tab.verbunden?.length === 2 && tab.rows[1][0] === '',
    `Tabelle: Kopf ${JSON.stringify(tab?.headers)} · Verbünde ${JSON.stringify(tab?.verbunden)}`
  )
  pruefe(
    neu[2]?.image?.dataUrl?.startsWith('data:image/png') && neu[2].description === 'Karte von Europa' && neu[2].widthPercent === 50,
    `Bild mit Beschreibung und Breite ${neu[2]?.widthPercent} %`
  )
  await page.screenshot({ path: join(out, '4-blatt.png') })

  // ② Strg+V auf dem Blatt: Tipp-Kasten anklicken (kein Textfeld), dann einfügen
  const tipp = page.locator('.ws-editor-pages .editor-block', { hasText: 'Tipp B' }).last()
  await tipp.scrollIntoViewIfNeeded()
  const box = await tipp.boundingBox()
  await page.mouse.click(box.x + 4, box.y + 4)
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
  await page.evaluate(() => {
    const dt = new DataTransfer()
    dt.setData('text/plain', 'Aus dem PDF\nkopierter Text\n\n• erster Punkt\n• zweiter Punkt')
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  await page.locator('[data-einfuege-vorschau]').waitFor({ timeout: 8000 })
  pruefe(
    /erster Punkt/.test(((await page.locator('[data-einfuege-vorschau]').textContent()) ?? '').replace(/­/g, '')),
    'Strg+V auf dem Blatt öffnet das Fenster mit Vorschau'
  )
  await page.screenshot({ path: join(out, '5-strg-v.png') })
  await page.locator('[data-einfuege-uebernehmen]').click()
  await page.waitForTimeout(1200)
  const zuletzt = await page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks)
  const it = zuletzt.findIndex((b) => b.id === 'm2')
  pruefe(zuletzt[it + 1]?.type === 'text' && /- erster Punkt/.test(zuletzt[it + 1].body), 'Strg+V: unter dem angeklickten Baustein eingefügt')

  // Strg+V im Textfeld bleibt normales Einfügen
  const vorher = (await typen()).length
  await page.evaluate(() => {
    const ta = document.createElement('textarea')
    document.body.appendChild(ta)
    ta.focus()
    const dt = new DataTransfer()
    dt.setData('text/plain', 'x')
    ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    ta.remove()
  })
  await page.waitForTimeout(800)
  pruefe(
    !(await page
      .locator('[data-einfuege-flaeche], [data-einfuege-vorschau]')
      .first()
      .isVisible()
      .catch(() => false)) && (await typen()).length === vorher,
    'Strg+V in einem Textfeld öffnet kein Fenster'
  )
  pruefe((await typen()).length === start.length + 5, 'Blatt hat genau die eingefügten Bausteine mehr')

  // ③ Mit KI optimieren: läuft im Hintergrund, das Ergebnis kommt direkt aufs Blatt
  const vorOpt = (await typen()).length
  await page.mouse.click(box.x + 4, box.y + 4)
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
  await page.evaluate((html) => {
    const dt = new DataTransfer()
    dt.setData('text/html', html)
    dt.setData('text/plain', 'Die Hauptstädte Europas')
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, WORD)
  await page.locator('[data-einfuege-vorschau]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(1000)
  await page.locator('[data-einfuege-ziel="aufgaben"] input, input[data-einfuege-ziel="aufgaben"]').first().check()
  await page.locator('[data-einfuege-ki]').click()
  await page.waitForTimeout(500)
  pruefe(
    !(await page
      .locator('[data-einfuege-vorschau]')
      .isVisible()
      .catch(() => false)),
    'Optimieren: Fenster schließt, Auftrag läuft im Hintergrund'
  )
  await page.waitForFunction((n) => window.__selftest.worksheetJetzt().sheets[0].blocks.length > n, vorOpt, { timeout: 20000 }).catch(() => undefined)
  const optimiert = await page.evaluate(() => window.__selftest.worksheetJetzt().sheets[0].blocks)
  pruefe(
    optimiert.length > vorOpt && optimiert.some((b) => b.type === 'task'),
    `Optimiertes Material steht auf dem Blatt (${optimiert.map((b) => b.type).join(', ')})`
  )
  const anfrage = readFileSync(protokoll, 'utf8')
  pruefe(/AUFGABEN ERKENNEN/.test(anfrage) && /Bild \[B1\]/.test(anfrage), 'KI-Auftrag mit Ziel und Bildkennung')
  const bild = optimiert.find((b) =>
    b.type === 'image' && b.description === 'B1' ? false : b.type === 'image' && optimiert.indexOf(b) > optimiert.findIndex((x) => x.id === 'm2')
  )
  pruefe(Boolean(bild?.image?.dataUrl), 'Bild bleibt beim Optimieren erhalten')
  pruefe(
    await page
      .locator('[data-ki-rueckgaengig]')
      .last()
      .isVisible()
      .catch(() => false),
    'Hinweis mit „Rückgängig" erscheint'
  )
  await page.screenshot({ path: join(out, '6-optimiert.png') })
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

console.log(problems.length ? `\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
