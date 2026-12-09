// Wache für HANDSCHRIFT IM PDF in der Rückmeldung (09.12.2026) – OHNE KI (vorher: npm run build).
// Aufruf: node tests/e2e/handschrift-pdf.mjs <Ausgabeordner> [weiteres.pdf]
//
// Fehlerbericht: Ein Filmreview vom iPad (gedrucktes Arbeitsblatt + Handschrift als Stift-Striche + unsichtbare
// Texterkennung von Apple) kam nur als zerstückelte Textebene an. Jetzt: Die Abgabe läuft über die Seitenbilder
// (wie ein Scan). Geprüft mit einem erzeugten PDF dieser Bauart und – falls angegeben – einem echten PDF;
// Gegenprobe: ein reines Text-PDF bleibt eine Text-Abgabe.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { basename, join, resolve } from 'path'
import { PDFDocument, StandardFonts, rgb, setTextRenderingMode, TextRenderingMode, pushGraphicsState, popGraphicsState } from 'pdf-lib'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/handschrift-pdf')
const echt = process.argv[3]
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

/** Arbeitsblatt-Seite: gedruckter Aufgabentext, Schreiblinien; mit `hand` Stift-Striche und unsichtbare Erkennung */
async function blatt(hand) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const seite = pdf.addPage([595, 842])
  const zeilen = [
    'Writing a Film Review: Belfast',
    'You are part of your school film club. Your partner school in Manchester is collecting reviews of films.',
    'Write a review of Belfast for your partner school film blog, based on M1 and your viewing notes.',
    'Present the basic information and central theme. Summarise the plot without revealing the ending.'
  ]
  zeilen.forEach((z, i) => seite.drawText(z, { x: 40, y: 790 - i * 16, size: 10, font }))
  for (let i = 0; i < 20; i++) seite.drawLine({ start: { x: 40, y: 680 - i * 28 }, end: { x: 555, y: 680 - i * 28 }, thickness: 0.5 })
  if (!hand) {
    const text = 'Belfast, directed by Kenneth Branagh and released in 2021, is a drama about a boy growing up in Northern Ireland.'
    seite.drawText(text, { x: 40, y: 686, size: 10, font })
    return pdf.save()
  }
  // Handschrift: viele kurze Bézier-Striche entlang der Linien
  for (let z = 0; z < 12; z++) {
    for (let w = 0; w < 14; w++) {
      const x = 45 + w * 36
      seite.drawSvgPath(`M 0 0 C 4 -12, 10 -12, 12 0 C 14 8, 20 8, 24 -4`, { x, y: 690 - z * 28, borderWidth: 1.2, borderColor: rgb(0.1, 0.1, 0.4) })
    }
  }
  // Unsichtbare Texterkennung darüber (Darstellung 3), in Bruchstücken
  seite.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible))
  for (const [i, wort] of ['is', 'a', 'drama', 'colour', 'and', 'the', 'absence', 'of', 'it', 'smart'].entries())
    seite.drawText(wort, { x: 45 + i * 40, y: 690, size: 12, font })
  seite.pushOperators(popGraphicsState())
  return pdf.save()
}

const userData = mkdtempSync(join(tmpdir(), 'schulapps-handschrift-'))
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1050))
const sichtbar = (l) => l.filter({ visible: true }).first()

/** Eine Datei als Abgabe hochladen und die neue Abgabe zurückgeben */
async function hochladen(name, buffer) {
  const vorher = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.length ?? 0)
  const ablage = page.locator('.mantine-Dropzone-root', { hasText: 'Abgaben hierher ziehen' }).filter({ visible: true }).first()
  await ablage.locator('input[type=file]').setInputFiles([{ name, mimeType: 'application/pdf', buffer: Buffer.from(buffer) }])
  const ende = Date.now() + 30000
  while (Date.now() < ende) {
    const knopf = page.locator('.mantine-Modal-content').getByRole('button', { name: 'Hochladen', exact: true })
    if (await knopf.count()) await knopf.click().catch(() => undefined)
    const n = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.length ?? 0)
    if (n > vorher) break
    await page.waitForTimeout(300)
  }
  await page.waitForTimeout(500)
  return page.evaluate(() => {
    const a = window.__selftest.rmJetzt()?.abgaben?.at(-1)
    return a ? { kuerzel: a.kuerzel, text: a.text, bilder: a.bilder.length } : null
  })
}

try {
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Rückmeldung"]')
  await page.getByText('Woran soll Rückmeldung gegeben werden?', { exact: true }).waitFor({ timeout: 10000 })
  await sichtbar(page.locator('[data-rm-eigene]')).click()
  await sichtbar(page.getByLabel('Titel der Aufgabe')).fill('Writing a Film Review: Belfast')
  await sichtbar(page.locator('[data-rm-aufgaben]')).fill('Write a review of Belfast for your partner school film blog.')
  await sichtbar(page.locator('[data-rm-weiter]')).click()
  await sichtbar(page.locator('[data-rm-eintippen]')).waitFor({ timeout: 10000 })

  const hand = await hochladen('review-ipad.pdf', await blatt(true))
  console.log(JSON.stringify({ ...hand, text: hand?.text?.slice(0, 60) }))
  pruefe(hand && hand.bilder === 1 && !hand.text, 'iPad-PDF (Striche + unsichtbare Erkennung): Abgabe über das Seitenbild, nicht über die Textebene')
  pruefe((await page.locator(`[data-rm-abgabe="${hand?.kuerzel}"]`).textContent())?.includes('1 Seite'), 'Die Abgabe zeigt „1 Seite"')

  const getippt = await hochladen('review-getippt.pdf', await blatt(false))
  pruefe(getippt && getippt.bilder === 0 && /Kenneth Branagh/.test(getippt.text), 'Getipptes PDF bleibt eine Text-Abgabe')

  if (echt) {
    const e = await hochladen(basename(echt), readFileSync(echt))
    pruefe(e && e.bilder > 0 && !e.text, `Echtes PDF ${basename(echt)}: ${e?.bilder ?? 0} Seitenbilder, Textebene verworfen`)
  }
  await page.screenshot({ path: join(out, 'abgaben.png') })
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
