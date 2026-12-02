// Lineal, Zirkel, Rückgängig/Wiederherstellen auf dem freigegebenen Blatt (02.12.2026, Wunsch der Lehrkraft):
// Leiste (Rückgängig/Wiederherstellen ganz links, Lineal und Zirkel rechts neben den Formen), Strecke mit Live-Maß,
// Zirkel aufziehen und drehen, Schnittpunkt zweier Bögen als Fangpunkt (SSS), Maß genau eintippen, Strg+Z/Strg+Y.
// Vorher: Server lokal (siehe Gedächtnis „lokaler-testserver"), IServ NICHT eingerichtet.
// Vorlage: das jüngste echte Arbeitsblatt mit Schreiblinien aus dem lokalen Profil (nur gelesen).
// Aufruf: node tests/e2e/server-blatt-geometrie.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-blatt-geometrie')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const KLASSE = `7g${Date.now() % 1000}`
const PX_JE_CM = 96 / 2.54

const ordner = join(process.env.APPDATA ?? '', 'schul-apps', 'arbeitsblaetter')
const vorlage = readdirSync(ordner)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .map((f) => join(ordner, f))
  .sort((x, y) => statSync(y).mtimeMs - statSync(x).mtimeMs)
  .map((f) => JSON.parse(readFileSync(f, 'utf8')))
  .find((w) => JSON.stringify(w).includes('"kind":"lines"'))

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
try {
  pruefe(Boolean(vorlage), `Vorlage: ${vorlage?.name}`)
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (
    await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Lea Testlehrerin' } })
  ).json()
  zuLoeschen.push(lehrer.id)
  const liste = await (
    await verwaltung.request.post(`${A}/server/verwaltung/klassenliste`, { headers: KOPF, data: { klasse: KLASSE, namen: 'Mia Probe' } })
  ).json()
  const mia = liste.angelegt[0]
  const u0 = await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()
  for (const n of u0.nutzer ?? []) if (n.benutzer === mia.benutzer) zuLoeschen.push(n.id)

  // ---------- Lehrkraft: Blatt ablegen und freigeben
  const lk = await browser.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, {
    headers: KOPF,
    data: { channel: 'sheets:save', args: [{ id: 'blatt-geo', name: 'Geometrie-Probe', stats: { sheetCount: 1 }, payload: vorlage.payload }] }
  })
  await lk.request.post(`${A}/server/lerngruppen/anlegen`, { headers: KOPF, data: { name: KLASSE, fach: 'Mathematik', iservGruppe: `klasse:${KLASSE}` } })
  const p = await lk.newPage()
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Arbeitsblatt"]').click()
  await p
    .getByRole('button', { name: /Meine Arbeitsblätter/ })
    .first()
    .click({ timeout: 4000 })
    .catch(() => undefined)
  await p.mouse.move(800, 700)
  await p.waitForTimeout(500)
  await p.locator('[data-bibliothek-eintrag="Geometrie-Probe"]').click()
  await p.locator('[data-blatt-freigeben-knopf]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(2500)
  await p.locator('[data-blatt-freigeben-knopf]').click()
  await p.getByRole('dialog').getByPlaceholder('wählen …').click()
  await p.getByRole('option', { name: KLASSE }).click()
  await p.locator('[data-blatt-freigeben]').click()
  let fr = null
  for (let i = 0; i < 40 && !fr; i++) {
    await p.waitForTimeout(500)
    fr = (await (await lk.request.get(`${A}/server/blaetter`, { headers: KOPF })).json()).blaetter?.[0] ?? null
  }
  pruefe(Boolean(fr?.id), `Freigegeben (${fr?.titel})`)

  // ---------- Mia am Rechner
  const sm = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  await anmelden(sm, mia.benutzer, mia.passwort)
  await sm.request.post(`${A}/auth/passwort`, {
    form: { alt: mia.passwort, neu: 'NeuesPasswort-99', neu2: 'NeuesPasswort-99', ziel: '/s/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  const s = await sm.newPage()
  await s.goto(`${A}/s/`)
  await s.locator('[data-kachel="blaetter"]').click()
  await s.locator('[data-blatt-oeffnen]').first().click()
  await s.locator('[data-feld]').first().waitFor({ timeout: 20000 })
  await s.waitForTimeout(800)

  // Leiste: Rückgängig/Wiederherstellen ganz links, Lineal und Zirkel rechts neben den Formen
  const lage = await s.evaluate(() => {
    const x = (sel) => document.querySelector(`[data-werkzeuge] ${sel}`)?.getBoundingClientRect().left ?? -1
    return {
      zurueck: x('[data-rueckgaengig]'),
      vor: x('[data-wiederherstellen]'),
      tippen: x('[data-werkzeug="tastatur"]'),
      form: x('[data-werkzeug="form"]'),
      lineal: x('[data-werkzeug="lineal"]'),
      zirkel: x('[data-werkzeug="zirkel"]')
    }
  })
  pruefe(lage.zurueck >= 0 && lage.zurueck < lage.vor && lage.vor < lage.tippen, `Rückgängig und Wiederherstellen ganz links (${JSON.stringify(lage)})`)
  pruefe(lage.form < lage.lineal && lage.lineal < lage.zirkel, 'Lineal und Zirkel rechts neben den Formen')

  const massstab = async () => Number(await s.locator('[data-blatt-massstab]').first().getAttribute('data-blatt-massstab'))
  const k = await massstab()
  const f0 = await s
    .locator('[data-geometrie="0"]')
    .boundingBox()
    .catch(() => null)
  // Die Ebene gibt es erst mit aktivem Werkzeug – Lage der Seite über die Objektebene
  const seite = f0 ?? (await s.locator('[data-objekte="0"]').boundingBox())
  const Ax = seite.x + 160 * k
  const Ay = seite.y + 330 * k
  const cm = (n) => n * PX_JE_CM * k
  const objekteHolen = async () => {
    await s.waitForTimeout(2600)
    return JSON.parse((await (await sm.request.get(`${A}/s/api/blatt?id=${fr.id}`, { headers: KOPF })).json()).antworten.objekte ?? '[]')
  }

  // ---------- Lineal: Grundseite c = 4 cm
  await s.locator('[data-werkzeug="lineal"]').click()
  await s.mouse.move(Ax, Ay)
  await s.mouse.down()
  await s.mouse.move(Ax + cm(2), Ay + 1, { steps: 5 })
  await s.mouse.move(Ax + cm(4.02), Ay + 1.5, { steps: 5 })
  const blase = await s
    .locator('[data-mess-blase]')
    .first()
    .getAttribute('data-mess-blase')
    .catch(() => '')
  pruefe(/^4,0 cm · 0°$/.test(blase ?? ''), `Live-Maß beim Ziehen: „${blase}" (Millimeter und Grad eingerastet)`)
  pruefe(await s.locator('[data-lineal]').isVisible(), 'Lineal mit Skala liegt beim Ziehen unter der Strecke')
  await s.screenshot({ path: join(out, '1-lineal.png') })
  await s.mouse.up()
  pruefe((await s.locator('[data-objekt-geometrie="strecke"]').count()) === 1, 'Strecke steht auf dem Blatt')

  // ---------- Zirkel um A mit r = 5 cm, dann Bogen nach oben drehen
  await s.locator('[data-werkzeug="zirkel"]').click()
  pruefe(await s.locator('[data-zirkel-radius]').isVisible(), 'Radius-Feld erscheint in der Leiste')
  const zirkel = async (mx, my, r, von, bis) => {
    await s.mouse.move(mx, my)
    await s.mouse.down()
    await s.mouse.move(mx + r * 0.5, my - 4, { steps: 4 })
    await s.mouse.move(mx + r * Math.cos(-0.4), my + r * Math.sin(-0.4), { steps: 6 })
    const b = await s
      .locator('[data-mess-blase]')
      .first()
      .getAttribute('data-mess-blase')
      .catch(() => '')
    await s.mouse.up()
    // Am Bogen entlang ziehen
    const pt = (w) => [mx + r * Math.cos((w * Math.PI) / 180), my + r * Math.sin((w * Math.PI) / 180)]
    await s.mouse.move(...pt(von))
    await s.mouse.down()
    for (let w = von; von < bis ? w <= bis : w >= bis; w += von < bis ? 5 : -5) await s.mouse.move(...pt(w))
    await s.mouse.up()
    return b
  }
  const r5 = await zirkel(Ax, Ay, cm(5.01), -45, -100)
  pruefe(/^r = 5,0 cm$/.test(r5 ?? ''), `Zirkel aufgezogen: „${r5}"`)
  pruefe(await s.locator('[data-zirkel]').isVisible(), 'Zirkel bleibt gestellt stehen (Nadel, Mine, Griff)')
  // Zweiter Zirkel um B (Einstich rastet am Streckenende ein), r = 6 cm
  const r6 = await zirkel(Ax + cm(4), Ay, cm(6.01), -150, -105)
  pruefe(/^r = 6,0 cm$/.test(r6 ?? ''), `Zweiter Zirkel um B: „${r6}"`)
  await s.screenshot({ path: join(out, '2-zirkel.png') })
  pruefe((await s.locator('[data-objekt-geometrie="bogen"]').count()) === 2, 'Zwei Zirkelbögen gezeichnet')
  // 02.12.2026, Befund der Lehrkraft („mit dem Zirkel kann man keinen Kreis einzeichnen"): im Kreis herumziehen – nicht
  // genau auf der gestrichelten Linie – zeichnet; vorher setzte das still einen neuen Einstich
  pruefe(await s.locator('[data-zirkel-hinweis]').isVisible(), 'Gestellter Zirkel sagt sichtbar, wie man zeichnet')
  {
    const Bx = Ax + cm(4)
    const innen = (w) => [Bx + cm(2.4) * Math.cos((w * Math.PI) / 180), Ay + cm(2.4) * Math.sin((w * Math.PI) / 180)]
    const boegenVorher = (await objekteHolen()).filter((o) => o.t === 'bogen').length
    await s.mouse.move(...innen(20))
    await s.mouse.down()
    // Nur ein Teil des Kreises (Wunsch der Lehrkraft: kein Vollkreis nötig) – 60° herum
    for (let w = 20; w <= 80; w += 5) await s.mouse.move(...innen(w))
    await s.mouse.up()
    const kreise = await objekteHolen()
    const boegen = kreise.filter((o) => o.t === 'bogen')
    const neu = boegen.at(-1)
    pruefe(
      boegen.length === boegenVorher + 1 && neu && Math.abs(Math.abs(neu.a2) - 60) < 6 && Math.abs(neu.r / PX_JE_CM - 6) < 0.02,
      `Teilbogen durch Herumziehen im Kreis (${boegenVorher} → ${boegen.length}, ${neu ? `${Math.round(Math.abs(neu.a2))}°, r ${(neu.r / PX_JE_CM).toFixed(2)} cm` : '–'})`
    )
    await s.locator('[data-rueckgaengig]').click()
    await s.waitForTimeout(400)
  }

  // ---------- Seiten b und a: Lineal rastet am Schnittpunkt der Bögen ein
  const cx = (16 + 25 - 36) / 8
  const C = { x: Ax + cm(cx) + 5, y: Ay - cm(Math.sqrt(25 - cx * cx)) + 4 }
  await s.locator('[data-werkzeug="lineal"]').click()
  for (const [x, y] of [
    [Ax, Ay],
    [Ax + cm(4), Ay]
  ]) {
    await s.mouse.move(x + 3, y + 2)
    await s.mouse.down()
    await s.mouse.move(C.x, C.y, { steps: 8 })
    await s.mouse.up()
  }
  const obj = await objekteHolen()
  const strecken = obj.filter((o) => o.t === 'strecke').map((o) => Math.hypot(o.x2 - o.x, o.y2 - o.y) / PX_JE_CM)
  pruefe(
    strecken.length === 3 && Math.abs(strecken[0] - 4) < 0.01 && Math.abs(strecken[1] - 5) < 0.02 && Math.abs(strecken[2] - 6) < 0.02,
    `Dreieck aus 4 / 5 / 6 cm über den Schnittpunkt der Bögen (${strecken.map((x) => x.toFixed(2)).join(' / ')})`
  )
  await s.screenshot({ path: join(out, '3-dreieck.png') })

  // ---------- Maß genau eintippen (Rechtsklick auf die Grundseite)
  await s.mouse.click(Ax + cm(2), Ay, { button: 'right' })
  const eingabe = s.locator('[data-mass-eingabe]')
  pruefe(await eingabe.isVisible().catch(() => false), 'Menü der Strecke mit Längenfeld')
  await eingabe.fill('4,5')
  await s.keyboard.press('Escape')
  const nach = (await objekteHolen()).filter((o) => o.t === 'strecke')[0]
  pruefe(Math.abs(Math.hypot(nach.x2 - nach.x, nach.y2 - nach.y) / PX_JE_CM - 4.5) < 0.01, 'Länge auf 4,5 cm eingetippt')

  // ---------- Rückgängig/Wiederherstellen
  const zaehle = () => s.locator('[data-objekt-geometrie]').count()
  const vorher = await zaehle()
  await s.locator('[data-rueckgaengig]').click()
  await s.locator('[data-rueckgaengig]').click()
  const zwei = await zaehle()
  await s.locator('[data-wiederherstellen]').click()
  const eins = await zaehle()
  await s.mouse.click(seite.x + 30 * k, seite.y + 30 * k)
  await s.keyboard.press('Control+z')
  const strgZ = await zaehle()
  await s.keyboard.press('Control+y')
  const strgY = await zaehle()
  pruefe(
    zwei === vorher - 1 && eins === vorher && strgZ === vorher - 1 && strgY === vorher,
    `Rückgängig/Wiederherstellen per Knopf und Strg+Z/Y (${vorher} → ${zwei} → ${eins} → ${strgZ} → ${strgY})`
  )
  // Stift-Strich zurücknehmen
  await s.locator('[data-werkzeug="stift"]').click()
  await s.mouse.move(Ax, Ay + 80)
  await s.mouse.down()
  await s.mouse.move(Ax + 120, Ay + 110, { steps: 6 })
  await s.mouse.up()
  await s.waitForTimeout(300)
  const tinteDa = () =>
    s.evaluate(() => {
      const c = document.querySelector('canvas[data-tinte="0"]')
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      for (let i = 3; i < d.length; i += 4) if (d[i]) return true
      return false
    })
  const mit = await tinteDa()
  await s.locator('[data-rueckgaengig]').click()
  await s.waitForTimeout(400)
  const ohne = await tinteDa()
  await s.locator('[data-wiederherstellen]').click()
  await s.waitForTimeout(600)
  pruefe(mit && !ohne && (await tinteDa()), 'Stift-Strich: rückgängig und wiederhergestellt')
  await s.screenshot({ path: join(out, '4-ende.png') })
} catch (e) {
  pruefe(false, `Ablauf abgebrochen – ${e.message.split('\n').slice(0, 6).join(' | ')}`)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):`)
  for (const x of problems) console.log(` - ${x}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
