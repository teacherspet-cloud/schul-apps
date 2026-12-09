// Wache für MARKIERUNGEN AUF DER HANDSCHRIFT in der Rückmeldung (09.12.2026) – mit KI-ATTRAPPE (vorher: npm run build).
// Aufruf: node tests/e2e/handschrift-markieren.mjs <Ausgabeordner> [echtes.pdf zeilen.json]
//
// Abgestimmt mit der Lehrkraft: Bei handschriftlichen Abgaben steht im Bogen die Handschrift (nicht die Abschrift),
// markiert wie mit Rotstift – Unterstreichung an den Wörtern, Verbesserung darüber, Zeichen und Kommentar am Rand auf
// Höhe der Zeile, ohne Nummern. Die Lehrkraft verschiebt Markierungen und setzt neue per Klick aufs Wort.
// Ohne Angabe: ein erzeugtes iPad-PDF (Stift-Striche auf Schreiblinien). Mit echtem PDF: die Abschrift kommt aus
// zeilen.json (wie sie die KI liefern würde) – Bildschirmfotos zum Ansehen.
import { _electron as electron } from 'playwright-core'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { basename, join, resolve } from 'path'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/handschrift-markieren')
const echt = process.argv[3]
const zeilenDatei = process.argv[4]
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

// Erzeugtes iPad-Blatt: 10 Zeilen à 8 „Wörter" (Bézier-Striche) auf Schreiblinien
const WOERTER = [
  ['The', 'family', 'has', 'to', 'deal', 'wit', 'fear', 'and'],
  ['difficult', 'decisions', 'about', 'their', 'future.', 'Whil', 'Buddy', 'tries'],
  ['to', 'understand', 'what', 'is', 'happening,', 'his', 'family', 'decides'],
  ['One', 'of', 'th', 'most', 'remarkable', 'aspects', 'of', 'the'],
  ['film', 'is', 'the', 'black-and-white', 'cinematography.', 'This', 'creates', 'a'],
  ['nostalgic', 'atmosphere', 'and', 'makes', 'the', 'story', 'feel', 'mor'],
  ['like', 'a', 'memory', 'from', 'th', 'past.', 'There', 'are'],
  ['close-ups', 'used,', 'which', 'also', 'helps', 'the', 'audience', 'to'],
  ['understand', 'emotions.', 'The', 'violence', 'outsid', 'also', 'makes', 'th'],
  ['social', 'tensions', 'clear.', 'I', 'recommend', 'the', 'film', 'warmly.']
]
async function ipadBlatt() {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const seite = pdf.addPage([595, 842])
  seite.drawText('Writing a Film Review: Belfast', { x: 40, y: 790, size: 14, font })
  seite.drawText('Write a review of Belfast for your partner school film blog.', { x: 40, y: 770, size: 10, font })
  for (let i = 0; i < 14; i++)
    seite.drawLine({ start: { x: 40, y: 700 - i * 34 }, end: { x: 555, y: 700 - i * 34 }, thickness: 0.6, color: rgb(0.6, 0.6, 0.6) })
  const lagen = []
  WOERTER.forEach((ws, z) => {
    const grund = 700 - (z + 1) * 34 + 6
    let x = 48
    ws.forEach((w) => {
      const breite = 9 * Math.max(2, w.length) * 0.75
      // ein Wort: Kette aus Bögen, so breit wie seine Buchstaben
      let d = 'M 0 0'
      for (let b = 0; b < breite; b += 6) d += ` C ${b + 1} -14, ${b + 4} -14, ${b + 5} 0`
      seite.drawSvgPath(d, { x, y: grund, borderWidth: 1.3, borderColor: rgb(0.08, 0.08, 0.3) })
      lagen.push({ z, w, x, breite })
      x += breite + 14
    })
  })
  return { bytes: await pdf.save(), lagen }
}

const erzeugt = await ipadBlatt()
// Abschrift wie von der KI: je Zeile Seite, Höhe der Mitte (in Prozent, etwas geschätzt) und Text
const zeilen = zeilenDatei
  ? JSON.parse(readFileSync(zeilenDatei, 'utf-8'))
  : WOERTER.map((ws, z) => ({
      seite: 0,
      y: Math.round(((842 - (700 - (z + 1) * 34 + 12)) / 842) * 100) + (z % 2 ? 1 : 0),
      text: ws.join(' '),
      absatz: z === 0 || z === 3
    }))
const rand = [
  { zitat: 'wit', text: 'R: Schreibweise', verbesserung: 'with', zeichen: 'R', art: 'fehler', seite: 0, x: 40, y: 20 },
  { zitat: 'Whil', text: 'R', verbesserung: 'While', zeichen: 'R', art: 'fehler', seite: zeilenDatei ? 1 : 0, x: 40, y: 22 },
  {
    zitat: 'black-and-white cinematography',
    text: 'Treffend beobachtet – genau das prägt die Stimmung.',
    verbesserung: '',
    zeichen: '',
    art: 'lob',
    seite: zeilenDatei ? 1 : 0,
    x: 40,
    y: 30
  },
  { zitat: 'mor', text: 'R', verbesserung: 'more', zeichen: 'R', art: 'fehler', seite: zeilenDatei ? 1 : 0, x: 50, y: 35 },
  { zitat: 'outsid', text: 'R', verbesserung: 'outside', zeichen: 'R', art: 'fehler', seite: zeilenDatei ? 1 : 0, x: 20, y: 60 },
  { zitat: 'gibt es nicht im Text', text: 'Hinweis ohne Stelle', verbesserung: '', zeichen: '', art: 'hinweis', seite: 0, x: 70, y: 50 }
]
const userData = mkdtempSync(join(tmpdir(), 'schulapps-hs-markieren-'))
const protokoll = join(userData, 'ki-protokoll.jsonl')
const attrappe = join(userData, 'ki-attrappe.json')
writeFileSync(
  attrappe,
  JSON.stringify({
    verzoegerungMs: 150,
    protokoll,
    antworten: {
      rueckmeldung_transkript: { zeilen, unleserlich: '', erkannteNamen: [] },
      rueckmeldung_bogen: {
        staerken: ['S1 fasst die Handlung knapp zusammen.'],
        schritte: ['Achte auf die Endungen der Wörter.'],
        kriterien: [{ kriterium: 'Filmische Mittel', einschaetzung: 'sicher', beleg: 'black-and-white cinematography' }],
        schluss: 'Gute Grundlage!',
        rand,
        fehler: [{ kategorie: 'Rechtschreibung', beispiel: 'wit' }]
      },
      rueckmeldung_teile: { teile: [] },
      // Zauberstab/KI-Vorschlag einer Randnotiz (Etappe 4)
      rueckmeldung_stelle: { rand: { zitat: 'has', text: 'KI-Vorschlag: Zeitform prüfen', art: 'fehler', zeichen: 'R' } }
    }
  })
)
const app = await electron.launch({
  args: ['.', `--user-data-dir=${userData}`],
  env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: attrappe }
})
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1100))
const sichtbar = (l) => l.filter({ visible: true }).first()
const anfragen = () =>
  existsSync(protokoll)
    ? readFileSync(protokoll, 'utf-8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((z) => JSON.parse(z))
    : []

try {
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Rückmeldung"]')
  await page.getByText('Woran soll Rückmeldung gegeben werden?', { exact: true }).waitFor({ timeout: 10000 })
  await sichtbar(page.locator('[data-rm-eigene]')).click()
  await sichtbar(page.getByLabel('Titel der Aufgabe')).fill('Writing a Film Review: Belfast')
  await sichtbar(page.locator('[data-rm-aufgaben]')).fill('Write a review of Belfast for your partner school film blog.')
  const k = sichtbar(page.locator('[data-rm-art-aendern]'))
  if ((await k.getAttribute('aria-expanded')) !== 'true') await k.click()
  const rand = sichtbar(page.locator('[data-form="rand"]'))
  if (!(await rand.isChecked())) await rand.check()
  await sichtbar(page.locator('[data-rm-weiter]')).click()
  await sichtbar(page.locator('[data-rm-eintippen]')).waitFor({ timeout: 10000 })

  const datei = echt ? { name: basename(echt), buffer: readFileSync(echt) } : { name: 'review-ipad.pdf', buffer: Buffer.from(erzeugt.bytes) }
  const ablage = page.locator('.mantine-Dropzone-root', { hasText: 'Abgaben hierher ziehen' }).filter({ visible: true }).first()
  await ablage.locator('input[type=file]').setInputFiles([{ ...datei, mimeType: 'application/pdf' }])
  for (let i = 0; i < 60; i++) {
    const knopf = page.locator('.mantine-Modal-content').getByRole('button', { name: 'Hochladen', exact: true })
    if (await knopf.count()) await knopf.click().catch(() => undefined)
    if (await page.evaluate(() => (window.__selftest.rmJetzt()?.abgaben?.length ?? 0) > 0)) break
    await page.waitForTimeout(300)
  }
  const vorher = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0])
  pruefe(vorher && vorher.bilder.length > 0 && !vorher.text, `Handschrift-PDF als Seitenbilder (${vorher?.bilder.length})`)

  await sichtbar(page.locator('[data-rm-schreiben]')).click()
  let a = null
  for (let i = 0; i < 100; i++) {
    a = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0] ?? null)
    if (a?.bogen) break
    await page.waitForTimeout(300)
  }
  pruefe(Boolean(a?.bogen), 'Der Bogen ist entstanden')
  if (process.env.HS_DEBUG) writeFileSync(join(out, 'abgabe.json'), JSON.stringify({ handschrift: a?.handschrift, rand: a?.bogen?.rand }, null, 1))
  if (process.env.HS_DEBUG) (a?.scans ?? []).forEach((d, i) => writeFileSync(join(out, `scan-${i}.jpg`), Buffer.from(d.split(',')[1], 'base64')))
  const tr = anfragen().find((z) => z.schemaName === 'rueckmeldung_transkript')
  pruefe(
    tr && /ZEILENWEISE/.test(tr.user) && /NUR, was die Person selbst geschrieben hat/.test(tr.user),
    'Die Abschrift wird zeilenweise erbeten, ohne Gedrucktes'
  )
  pruefe(
    a?.handschrift?.zeilen?.filter((z) => z.k).length >= zeilen.length - 1,
    `Zeilen im Bild gefunden (${a?.handschrift?.zeilen?.filter((z) => z.k).length} von ${zeilen.length})`
  )
  const mitStelle = (a?.bogen?.rand ?? []).filter((r) => r.stellen?.length)
  pruefe(mitStelle.length === 5, `Fünf Kommentare an Wörtern der Handschrift (${mitStelle.length}), einer ohne Stelle`)
  if (!echt) {
    // Liegt „wit" wirklich über dem gezeichneten Wort? (Prozent der Seite ↔ PDF-Punkte)
    const soll = erzeugt.lagen.find((l) => l.w === 'wit')
    const ist = a.bogen.rand.find((r) => r.zitat === 'wit')?.stellen?.[0]
    const x = ((ist?.x ?? 0) / 100) * 595
    pruefe(
      ist && Math.abs(x - soll.x) < 6 && Math.abs((ist.w / 100) * 595 - soll.breite) < 10,
      `„wit" an der richtigen Stelle (x ${x.toFixed(0)} statt ${soll.x.toFixed(0)})`
    )
  }

  // Bogen ansehen
  const zeile = page.locator('[data-rm-zeile="S1"]').filter({ visible: true }).first()
  await zeile.waitFor({ timeout: 15000 })
  if ((await zeile.getAttribute('data-rm-offen')) !== 'ja') await zeile.locator('[data-rm-aufklappen]').click()
  await zeile.locator('[data-rm-blatt]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(800)
  const blatt = await zeile.evaluate((el) => ({
    scans: el.querySelectorAll('[data-rm-scan]').length,
    striche: el.querySelectorAll('.bl-hs-stelle').length,
    // Verbesserung über dem Wort (weite Zeilen) oder am Rand neben dem Zeichen (enge Zeilen)
    verb: [...el.querySelectorAll('.bl-hs-verb, .bl-hs-vr')].map((v) => v.textContent.replace(/\s*–\s*$/, '').trim()),
    haken: el.querySelectorAll('.bl-hs-haken').length,
    marker: el.querySelectorAll('.bl-marker').length,
    nummern: el.querySelectorAll('.bl-hs-rand .bl-nr').length,
    abschrift: (el.textContent ?? '').includes('Whil Buddy tries'),
    notizen: [...el.querySelectorAll('.bl-hs-rand .bl-notiz')].map((n) => n.getBoundingClientRect().top)
  }))
  console.log(JSON.stringify(blatt))
  pruefe(blatt.scans >= 1 && !blatt.abschrift, 'Im Bogen steht die Handschrift, nicht die Abschrift')
  pruefe(
    blatt.striche >= 5 && blatt.verb.includes('with') && blatt.verb.includes('While') && blatt.haken === 1,
    `Unterstreichungen, Verbesserungen (${blatt.verb.join(', ')}) und Haken`
  )
  pruefe(blatt.marker === 1 && blatt.nummern === 1, 'Nur der Kommentar ohne Stelle trägt eine Nummer')
  // Etappe 2 (09.12.2026): Markierungen der KI sind Vorschläge – blass, einzeln verwerfen, im Kopf gezählt
  pruefe(a.bogen.rand.every((r) => r.vorschlag), 'Alle Markierungen der KI sind Vorschläge')
  pruefe((await zeile.locator('[data-rm-vorschlaege]').getAttribute('data-rm-vorschlaege')) === String(a.bogen.rand.length), 'Der Kopf zählt die offenen Vorschläge')
  pruefe((await zeile.locator('.bl-hs-stelle.vorschlag').count()) >= 5, 'Vorschläge erscheinen blass auf der Handschrift')
  const ohneStelleId = a.bogen.rand.find((r) => !r.stellen?.length)?.id
  const nein = zeile.locator(`[data-rm-vorschlag="${ohneStelleId}"] [data-rm-vorschlag-nein]`)
  // Die Knöpfe erscheinen beim Überfahren der Notiz (verdecken sonst ihren Anfang)
  await zeile.locator(`[data-rm-vorschlag="${ohneStelleId}"]`).scrollIntoViewIfNeeded()
  await zeile.locator(`[data-rm-vorschlag="${ohneStelleId}"]`).hover()
  pruefe(await nein.isVisible(), 'Beim Überfahren erscheinen die Knöpfe des Vorschlags')
  await nein.click()
  await page.waitForTimeout(300)
  const nachNein = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand ?? [])
  pruefe(nachNein.length === a.bogen.rand.length - 1 && !nachNein.some((r) => r.id === ohneStelleId), 'Ein Vorschlag verworfen')
  const witVorschlag = nachNein.find((r) => r.zitat === 'wit')
  const ja = zeile.locator(`[data-rm-vorschlag="${witVorschlag.id}"] [data-rm-vorschlag-ja]`)
  await zeile.locator(`[data-rm-vorschlag="${witVorschlag.id}"]`).scrollIntoViewIfNeeded()
  await zeile.locator(`[data-rm-vorschlag="${witVorschlag.id}"]`).hover()
  await ja.click()
  await page.waitForTimeout(300)
  const nachJa = await page.evaluate((i) => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand?.find((r) => r.id === i), witVorschlag.id)
  pruefe(nachJa && !nachJa.vorschlag, 'Ein Vorschlag übernommen')
  // Jede Seite ins Bild holen und fotografieren (außerhalb des Fensters bleibt das Foto leer)
  const seitenZahl = await zeile.locator('[data-rm-scan]').count()
  for (let s = 0; s < seitenZahl; s++) {
    const el = zeile.locator('[data-rm-scan]').nth(s)
    await el.scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    await el.screenshot({ path: join(out, `seite-${s + 1}.png`) })
  }
  // Randnotiz auf Höhe ihrer Zeile: Notiz zu „wit" etwa auf Höhe der Unterstreichung
  const witId = a.bogen.rand.find((r) => r.zitat === 'wit')?.id
  const hoehe = await zeile.evaluate((el, i) => {
    const s = el.querySelector(`[data-hs-stelle="${i}"]`)?.getBoundingClientRect()
    const n = el.querySelector(`.bl-hs-rand [data-notiz="${i}"]`)?.getBoundingClientRect()
    return s && n ? { s: s.top, n: n.top } : null
  }, witId)
  pruefe(hoehe && Math.abs(hoehe.s - hoehe.n) < 30, `Randnotiz auf Höhe der Zeile (${hoehe ? Math.round(hoehe.n - hoehe.s) : '?'} px Abstand)`)

  // Verschieben: Unterstreichung „mor" anfassen und 30 px nach rechts ziehen
  const id = a.bogen.rand.find((r) => r.zitat === 'mor')?.id
  const griff = zeile.locator(`[data-hs-stelle="${id}"]`).first()
  await griff.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  const box = await griff.boundingBox()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 15, box.y + box.height / 2, { steps: 4 })
    await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 4 })
    await page.mouse.up()
  }
  await page.waitForTimeout(500)
  const nachher = await page.evaluate((i) => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand?.find((r) => r.id === i), id)
  const alt = a.bogen.rand.find((r) => r.id === id)
  pruefe(
    nachher?.gesetzt && nachher.stellen[0].x > alt.stellen[0].x + 1 && Math.abs(nachher.stellen[0].y - alt.stellen[0].y) < 1,
    `Markierung waagerecht verschoben (x ${alt?.stellen?.[0]?.x} → ${nachher?.stellen?.[0]?.x}, y ${alt?.stellen?.[0]?.y} → ${nachher?.stellen?.[0]?.y})`
  )

  // Markieren (Etappe 1, 09.12.2026): Klick aufs Wort → Leiste → Fehler; Ziehen über zwei Zeilen → Klammer;
  // ein weiteres Wort → Textmarker in der Farbe des ersten Kriteriums
  const mitWorten = a.handschrift.zeilen.filter((z) => z.woerter.length > 3)
  const z1 = mitWorten[0]
  const z2 = a.handschrift.zeilen[a.handschrift.zeilen.indexOf(z1) + 1]
  const wortSeite = z1.seite
  const bildEl = zeile.locator(`[data-scan-seite="${wortSeite}"]`)
  await bildEl.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  const bild = await bildEl.boundingBox()
  const punkt = (w) => [bild.x + ((w.k.x + w.k.w / 2) / 100) * bild.width, bild.y + ((w.k.y + w.k.h / 2) / 100) * bild.height]
  const anzahl = async () => page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand?.length ?? 0)
  const letzte = async () => page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand?.at(-1))
  const werkzeug = (id) => page.locator(`[data-rm-auswahl] [data-rm-werkzeug="${id}"]`).first()

  const wort = z1.woerter[2]
  const vor1 = await anzahl()
  await page.mouse.click(...punkt(wort))
  await werkzeug('fehler').waitFor({ timeout: 5000 })
  pruefe(true, 'Klick aufs Wort öffnet die Leiste')
  await werkzeug('fehler').click()
  await page.waitForTimeout(400)
  const neu = await letzte()
  pruefe((await anzahl()) === vor1 + 1 && neu?.stellen?.[0] && Math.abs(neu.stellen[0].x - wort.k.x) < 0.5 && neu.zitat === wort.t, `Wort „${wort.t}" als Fehler markiert`)

  // Über zwei Zeilen ziehen: vom 2. Wort der ersten bis zum 2. Wort der zweiten Zeile
  const [sx, sy] = punkt(z1.woerter[1])
  const [ex, ey] = punkt(z2.woerter[1])
  await page.mouse.move(sx, sy)
  await page.mouse.down()
  await page.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 5 })
  await page.mouse.move(ex, ey, { steps: 5 })
  const vorschau = await zeile.locator('.rm-hs-auswahl').count()
  await page.mouse.up()
  pruefe(vorschau === 2, `Beim Ziehen über zwei Zeilen zwei Auswahlkästen (${vorschau})`)
  await werkzeug('klammer').waitFor({ timeout: 5000 })
  await werkzeug('klammer').click()
  await page.waitForTimeout(400)
  const kl = await letzte()
  const sollZitat = [...z1.woerter.slice(1).map((w) => w.t), ...z2.woerter.slice(0, 2).map((w) => w.t)].join(' ')
  pruefe(kl?.markierung === 'klammer' && kl.stellen?.length === 2 && kl.zitat === sollZitat, `Passage über zwei Zeilen mit Klammer („${kl?.zitat}")`)
  pruefe((await zeile.locator(`[data-scan-seite="${wortSeite}"] .bl-hs-klammer`).count()) >= 1, 'Die Klammer steht neben der Passage')

  // Textmarker
  await page.mouse.click(...punkt(z2.woerter[3] ?? z2.woerter.at(-1)))
  await werkzeug('marker').click()
  await page.locator('[data-rm-marker-farbe="0"]').first().click()
  await page.waitForTimeout(400)
  const ma = await letzte()
  pruefe(ma?.markierung === 'marker' && ma.farbe && ma.kriterium === 'Filmische Mittel', `Textmarker mit Kriterium „${ma?.kriterium}"`)
  pruefe((await zeile.locator('[data-rm-markerlegende]').count()) === 1, 'Legende der Textmarker im Bogen')
  await bildEl.screenshot({ path: join(out, 'bearbeitet.png') })

  // Entf (09.12.2026): Markierung anfassen wählt die Notiz, Entf löscht sie, Strg+Z holt sie zurück; Entf in einer
  // eben angelegten, leeren Notiz löscht sie ebenfalls
  const vorEntf = await anzahl()
  const marke = zeile.locator(`[data-rm-wahl="${ma.id}"]`).first()
  await marke.click()
  pruefe((await zeile.locator(`[data-notiz="${ma.id}"].rm-gewaehlt`).count()) === 1, 'Anfassen der Markierung wählt die Notiz')
  await page.keyboard.press('Delete')
  await page.waitForTimeout(300)
  pruefe((await anzahl()) === vorEntf - 1, 'Entf löscht die gewählte Notiz')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(400)
  pruefe((await anzahl()) === vorEntf, 'Strg+Z holt sie zurück')
  await page.mouse.click(...punkt(z1.woerter[0]))
  await werkzeug('fehler').click()
  await page.waitForTimeout(400)
  pruefe((await anzahl()) === vorEntf + 1, 'Neue leere Notiz angelegt')
  await page.keyboard.press('Delete')
  await page.waitForTimeout(300)
  pruefe((await anzahl()) === vorEntf, 'Entf in der leeren Notiz löscht sie')

  // Etappe 4 (09.12.2026): Tastenkürzel, KI-Vorschlag, Kommentarbank, „In meine Bank"
  const w4 = z2.woerter.at(-1)
  await bildEl.scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  const bild4 = await bildEl.boundingBox()
  await page.mouse.click(bild4.x + ((w4.k.x + w4.k.w / 2) / 100) * bild4.width, bild4.y + ((w4.k.y + w4.k.h / 2) / 100) * bild4.height)
  await werkzeug('fehler').waitFor({ timeout: 5000 })
  await page.keyboard.press('R')
  await page.waitForTimeout(400)
  const perTaste = await letzte()
  pruefe(perTaste?.zeichen === 'R' && perTaste.zitat === w4.t && !perTaste.text, `Taste „R": Fehler mit Zeichen R an „${w4.t}"`)
  const schnell = zeile.locator(`[data-notiz="${perTaste.id}"] [data-rm-bank-schnell-eintrag]`)
  pruefe((await schnell.count()) >= 1, `Leere Notiz zeigt Vorschläge aus der Kommentarbank (${await schnell.count()})`)
  await zeile.locator(`[data-notiz="${perTaste.id}"] [data-rm-bank-schnell-ki]`).click()
  let kiText = ''
  for (let i = 0; i < 40 && !kiText; i++) {
    await page.waitForTimeout(250)
    kiText = (await page.evaluate((i) => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand?.find((r) => r.id === i)?.text ?? '', perTaste.id)) || ''
  }
  const stelleAnfrage = anfragen().filter((z) => z.schemaName === 'rueckmeldung_stelle').pop()
  pruefe(/KI-Vorschlag/.test(kiText) && /Kommentarbank/.test(stelleAnfrage?.user ?? ''), `KI-Vorschlag mit Bausteinen der Bank („${kiText}")`)
  // Bank-Fenster: Eintrag wählen, dann in die eigene Bank übernehmen
  const notiz4 = zeile.locator(`[data-notiz="${perTaste.id}"]`)
  await notiz4.hover()
  await notiz4.locator('[data-rm-bank]').click()
  const fenster = page.locator('[data-rm-bank-fenster]').filter({ visible: true })
  await fenster.waitFor({ timeout: 5000 })
  const ersterEintrag = fenster.locator('[data-rm-bank-eintrag]').first()
  const eintragText = (await ersterEintrag.locator('p, div').first().textContent())?.trim()
  await ersterEintrag.click()
  await page.waitForTimeout(300)
  const nachBank = await page.evaluate((i) => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand?.find((r) => r.id === i)?.text ?? '', perTaste.id)
  pruefe(nachBank && nachBank !== kiText, `Eintrag aus der Bank übernommen („${nachBank}")`)
  await notiz4.hover()
  await notiz4.locator('[data-rm-bank]').click()
  await fenster.locator('[data-rm-bank-speichern]').click()
  await page.waitForTimeout(500)
  const bank = await page.evaluate(() => window.api.settings.get().then((s) => s.kommentarbank ?? []))
  pruefe(bank.some((e) => e.text === nachBank), 'In die eigene Kommentarbank übernommen')
  await page.keyboard.press('Escape')
  void eintragText

  // Etappe 3 (09.12.2026): Belege & Zählung – Kriterium zuordnen, Flüchtigkeit, Bewertung aus den Belegen vorschlagen
  const karte = zeile.locator('[data-rm-belege]')
  await karte.scrollIntoViewIfNeeded()
  await karte.locator('[data-rm-belege-auf]').click()
  await page.waitForTimeout(300)
  const markerZeile = karte.locator('[data-rm-beleg-kriterium="Filmische Mittel"]')
  pruefe((await markerZeile.textContent())?.includes('„'), 'Der Textmarker steht als Beleg beim Kriterium')
  const witNotiz = (await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand ?? [])).find((r) => r.zitat === 'wit')?.id
  const griffWit = zeile.locator(`[data-notiz="${witNotiz}"] .rm-klick`).first()
  await griffWit.scrollIntoViewIfNeeded()
  await griffWit.click()
  await page.locator('[data-rm-fluechtig]').click()
  await page.waitForTimeout(200)
  await griffWit.click()
  await page.locator('[data-rm-kriterium-wahl="Filmische Mittel"]').click()
  await page.waitForTimeout(300)
  const zaehl = await markerZeile.locator('[data-rm-zaehlung]').textContent()
  pruefe(/1 R/.test(zaehl) && /Flüchtigkeit/.test(zaehl), `Zählung beim Kriterium: „${zaehl}"`)
  const vorAnfragen = anfragen().length
  await karte.locator('[data-rm-bewertung-neu]').click()
  for (let i = 0; i < 40 && anfragen().length === vorAnfragen; i++) await page.waitForTimeout(250)
  const neuAnfrage = anfragen().slice(vorAnfragen).find((z) => z.schemaName === 'rueckmeldung_bogen')
  pruefe(neuAnfrage && /FESTSTELLUNGEN DER LEHRKRAFT/.test(neuAnfrage.user) && /Filmische Mittel: 1 R/.test(neuAnfrage.user), 'Bewertung aus den Belegen: die KI bekommt Zählung und Belege')
  await page.waitForTimeout(1500)
  const nachNeu = await page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.rand ?? [])
  pruefe(nachNeu.some((r) => r.id === witNotiz && r.fluechtig), 'Randnotizen und Markierungen bleiben beim Neuvorschlag erhalten')

  // Etappe 5 (09.12.2026): Freihand mit Stift – zeichnen, radieren, zurücknehmen; Ebene im PDF
  const freihand = async () => page.evaluate(() => window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen?.freihand ?? [])
  await zeile.locator('[data-rm-stift]').first().click()
  await zeile.locator('[data-rm-stift-farbe="blau"]').click()
  const ebene = zeile.locator('[data-rm-freihand="scan-0"]')
  await ebene.scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  const eb = await ebene.boundingBox()
  const zug = async (x0, y0, x1, y1) => {
    await page.mouse.move(eb.x + x0, eb.y + y0)
    await page.mouse.down()
    for (let i = 1; i <= 8; i++) await page.mouse.move(eb.x + x0 + ((x1 - x0) * i) / 8, eb.y + y0 + ((y1 - y0) * i) / 8 + (i % 2 ? 3 : -3))
    await page.mouse.up()
    await page.waitForTimeout(200)
  }
  await zug(120, 220, 260, 230)
  await zug(140, 300, 300, 300)
  let fh = await freihand()
  pruefe(fh.length === 2 && fh.every((x) => x.basis === 'scan-0' && x.farbe === 'blau' && x.punkte.length >= 4), `Zwei Striche auf der Handschrift-Seite (${fh.length})`)
  pruefe((await ebene.locator('path[data-rm-strich]').count()) === 2, 'Die Striche sind zu sehen')
  await zeile.locator('[data-rm-stift-zurueck]').click()
  await page.waitForTimeout(200)
  fh = await freihand()
  pruefe(fh.length === 1, 'Rückgängig nimmt den letzten Strich zurück')
  await zeile.locator('[data-rm-radierer]').click()
  await zug(150, 222, 200, 226)
  fh = await freihand()
  pruefe(fh.length === 0, 'Der Radierer löscht den Strich')
  await zeile.locator('[data-rm-radierer]').click()
  await zug(150, 400, 320, 410)
  await zeile.locator('[data-rm-stift]').first().click()
  pruefe((await freihand()).length === 1, 'Ein Strich bleibt für den Ausdruck')
  pruefe((await zeile.locator('[data-rm-freihand]').first().evaluate((el) => getComputedStyle(el).pointerEvents)) === 'none', 'Stift aus: die Ebene fängt keine Klicks mehr ab')

  // PDF und Word: die Markierungen gehen mit (PDF als Ebene über dem Bild, Word ins Bild gezeichnet)
  for (const [art, knopf] of [
    ['pdf', '[data-rm-pdf]'],
    ['docx', '[data-rm-word]']
  ]) {
    const pfad = join(out, `bogen.${art}`)
    rmSync(pfad, { force: true })
    await app.evaluate(({ dialog }, p) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: p })
    }, pfad)
    await zeile.locator(knopf).click()
    // Offene Vorschläge: das Fenster vor dem Export nennt sie – alle übernehmen, dann fortfahren
    const hinweis = page.locator('[data-rm-sperre-vorschlaege]').filter({ visible: true })
    if (await hinweis.waitFor({ timeout: 3000 }).then(() => true, () => false)) {
      pruefe(true, 'Vor dem Export: Hinweis auf offene Vorschläge')
      await page.locator('[data-rm-sperre-vorschlaege-ja]').click()
      await page.waitForTimeout(200)
      await page.locator('[data-rm-sperre-weiter]').click()
    }
    const bis = Date.now() + 30000
    while (Date.now() < bis && !existsSync(pfad)) await page.waitForTimeout(300)
    await page.waitForTimeout(800)
    pruefe(
      existsSync(pfad) && readFileSync(pfad).length > 50000,
      `${art.toUpperCase()} gespeichert (${existsSync(pfad) ? Math.round(readFileSync(pfad).length / 1024) : 0} KB)`
    )
  }
} catch (e) {
  pruefe(false, `Abbruch – ${String(e.message).split('\n')[0]}`)
  if (process.env.HS_DEBUG) console.log(String(e.message))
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
