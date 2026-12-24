// Lesefassung des Schülerblatts (24.12.2026, abgestimmt): statt der Liste das ganze Blatt als lesbare Spalte – Material,
// Lücken im Satz, Sprungleiste, Material an der Aufgabe aufklappen, Zeichenaufgabe als Ausschnitt mit Sprung ins Blatt.
// Vorher: lokaler Testserver (siehe Gedächtnis „lokaler-testserver"). Vorlage: „Julikrise 1914" aus dem lokalen Profil
// (nur gelesen), dazu ein Lückentext-Baustein.
// Aufruf: node tests/e2e/server-lesefassung.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-lesefassung')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const KLASSE = `9l${Date.now() % 1000}`

const ordner = join(process.env.APPDATA ?? '', 'schul-apps', 'arbeitsblaetter')
const vorlage = readdirSync(ordner)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .map((f) => JSON.parse(readFileSync(join(ordner, f), 'utf8')))
  .find((w) => /Julikrise/.test(w.name ?? ''))
if (!vorlage) throw new Error('Vorlage „Julikrise" fehlt im lokalen Profil')
const payload = structuredClone(vorlage.payload)
const bloecke = payload.sheets[0].blocks
// Lückentext direkt nach der Tabelle M{ereignisse}
const nachTabelle = bloecke.findIndex((b) => b.ref === 'ereignisse') + 1
bloecke.splice(nachTabelle, 0, {
  id: 'lf-luecken',
  type: 'task',
  instruction: '**Ergänze** mit M{ereignisse}.',
  operator: 'ergänzen',
  afb: 'I',
  socialForm: 'EA',
  minutes: 5,
  points: 0,
  answer: { kind: 'gapText', gapText: 'Am 28. Juni 1914 wurde der Thronfolger [[Franz Ferdinand]] in [[Sarajevo]] ermordet.' },
  parts: [],
  solution: 'Franz Ferdinand, Sarajevo'
})

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (
    await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Lea Testlehrerin' } })
  ).json()
  zuLoeschen.push(lehrer.id)

  // ---------- Lehrkraft: ablegen und für Gäste freigeben
  const lk = await browser.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, {
    headers: KOPF,
    data: { channel: 'sheets:save', args: [{ id: 'blatt-lesefassung', name: 'Lesefassung-Probe', stats: { sheetCount: 1 }, payload }] }
  })
  await lk.request.post(`${A}/server/lerngruppen/anlegen`, { headers: KOPF, data: { name: KLASSE, fach: 'Geschichte', iservGruppe: `klasse:${KLASSE}` } })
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
  await p.locator(`[data-bibliothek-eintrag="Lesefassung-Probe"]`).dblclick()
  await p.locator('[data-blatt-freigeben-knopf]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(2500)
  await p.locator('[data-blatt-freigeben-knopf]').click()
  await p.getByRole('dialog').getByPlaceholder('wählen …').click()
  await p.getByRole('option', { name: KLASSE }).click()
  await p.locator('[data-blatt-gaeste]').check()
  await p.locator('[data-blatt-freigeben]').click()
  await p.getByText('Code für die Lernenden').waitFor({ timeout: 20000 })
  const fr = (await (await lk.request.get(`${A}/server/blaetter`, { headers: KOPF })).json()).blaetter[0]
  pruefe(Boolean(fr?.link), 'Freigegeben')

  // ---------- Gast am Telefon
  const g = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const gp = await g.newPage()
  const fehler = []
  gp.on('pageerror', (e) => fehler.push(String(e)))
  await gp.goto(fr.link)
  await gp.locator('[data-gastname]').fill('Lina S.')
  await gp.getByRole('button', { name: 'Weiter' }).click()
  await gp.waitForURL(/\/s\/b\//, { timeout: 15000 })
  await gp.locator('[data-lesefassung]').waitFor({ timeout: 25000 })
  await gp.waitForTimeout(1200)
  pruefe(true, 'Telefon startet in der Lesefassung')
  await gp.screenshot({ path: join(out, '1-lesefassung-oben.png') })

  // Bausteine mitschreiben (Höhe, Anfang des Texts, unsichtbare Teile)
  const liste = await gp.locator('[data-lf-baustein], [data-lf-ausschnitt]').evaluateAll((els) =>
    els.map((e) => {
      const r = e.shadowRoot
      const versteckt = r ? [...r.querySelectorAll('*')].filter((x) => getComputedStyle(x).visibility === 'hidden').length : 0
      const kette = r
        ? ['.lf-seite', '.lf-inhalt', '.lf-body', '.lf-body > *'].map((s) => {
            const x = r.querySelector(s)
            if (!x) return `${s}:–`
            const c = getComputedStyle(x)
            return `${s}:${Math.round(x.getBoundingClientRect().height)}/${c.height}/${c.minHeight}/${c.position}/${c.display}`
          })
        : []
      return { kette, h: Math.round(e.getBoundingClientRect().height), text: (r?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), versteckt }
    })
  )
  writeFileSync(join(out, 'bausteine.json'), JSON.stringify(liste, null, 1))
  const leer = liste.filter((x) => x.h > 120 && x.versteckt > 3)
  pruefe(leer.length === 0, `Keine verborgenen Bausteine (${leer.map((x) => x.text.slice(0, 30)).join(' | ')})`)
  // Material steht in der Lesefassung (Text des Telegramms, Tabelle)
  const inhalt = await gp.locator('[data-lf-baustein]').evaluateAll((els) => els.map((e) => e.shadowRoot?.textContent ?? '').join(' '))
  pruefe(/Telegramm/.test(inhalt), 'Material M1 (Telegramm) steht in der Lesefassung')
  pruefe(/Stationen der Julikrise/.test(inhalt), 'Tabelle „Stationen der Julikrise" steht in der Lesefassung')
  const breit = await gp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)
  pruefe(breit, 'Kein seitliches Rollen der Seite')

  // Lücken mitten im Satz
  const luecken = gp.locator('[data-lesefassung] input.lf-luecke')
  pruefe((await luecken.count()) === 2, `Zwei Lücken als Eingabefelder (${await luecken.count()})`)
  const imSatz = await luecken.first().evaluate((el) => (el.closest('.ws-gaptext, p, li, td')?.textContent ?? '').includes('ermordet'))
  pruefe(imSatz, 'Die Lücke steht im Satz („… ermordet.")')
  await luecken.first().fill('Franz Ferdinand')
  await luecken.nth(1).fill('Sarajevo')
  await gp.waitForTimeout(400)

  // Sprungleiste: Stand der Lückenaufgabe
  const leiste = gp.locator('[data-sprungleiste]')
  pruefe(await leiste.isVisible(), 'Sprungleiste sichtbar')
  const nrLuecke = await luecken.first().evaluate((el) => {
    const host = el.getRootNode().host
    const ziel = host.closest('[data-lf-ziel]')
    return ziel?.getAttribute('data-lf-ziel') ?? ''
  })
  const nr = Number(nrLuecke.replace(/^a/, ''))
  pruefe(nr > 0, `Lückenaufgabe ist Aufgabe ${nr}`)
  pruefe((await leiste.locator(`[data-sprung-aufgabe="${nr}"]`).getAttribute('data-stand')) === 'fertig', 'Sprungleiste: Lückenaufgabe „fertig"')
  // Schreiblinien als Textfeld
  const textfeld = gp.locator('[data-lesefassung] textarea.lf-text').first()
  pruefe((await textfeld.count()) > 0, 'Schreiblinien als Textfeld')
  await textfeld.fill('Der Botschafter berichtet, dass Deutschland Österreich-Ungarn Rückendeckung zusagt.')
  await gp.waitForTimeout(300)
  pruefe((await leiste.locator('[data-sprung-aufgabe="1"]').getAttribute('data-stand')) !== 'offen', 'Sprungleiste: Aufgabe 1 nicht mehr offen')

  // Sprung zu einer Aufgabe
  const letzte = '4'
  await leiste.locator(`[data-sprung-aufgabe="${letzte}"]`).click()
  await gp.waitForTimeout(900)
  const lage = await gp.locator(`[data-lf-ziel="a${letzte}"]`).evaluate((e) => e.getBoundingClientRect().top)
  pruefe(lage > -5 && lage < 160, `Sprung zu Aufgabe ${letzte} (oben bei ${Math.round(lage)} px)`)

  // Material an der Aufgabe aufklappen
  const matKnopf = gp.locator('[data-material-auf]').first()
  pruefe((await matKnopf.count()) > 0, 'Aufgabe hat einen Knopf „M… ansehen"')
  if (await matKnopf.count()) {
    await matKnopf.scrollIntoViewIfNeeded()
    await matKnopf.click()
    await gp.waitForTimeout(500)
    const kopie = gp.locator('[data-material-kopie]').first()
    pruefe(await kopie.isVisible(), 'Material klappt an der Aufgabe auf')
    await gp.screenshot({ path: join(out, '2-material-aufgeklappt.png') })
    await matKnopf.click()
  }

  // Zeichenaufgabe: Ausschnitt + Sprung ins Blatt + zurück
  const ausschnitt = gp.locator('[data-lf-ausschnitt]').first()
  pruefe((await ausschnitt.count()) > 0, 'Zeichenaufgabe erscheint als Ausschnitt')
  if (await ausschnitt.count()) {
    await ausschnitt.scrollIntoViewIfNeeded()
    const h = await ausschnitt.evaluate((e) => e.getBoundingClientRect().height)
    pruefe(h > 60, `Ausschnitt hat Höhe (${Math.round(h)} px)`)
    await gp.screenshot({ path: join(out, '3-ausschnitt.png') })
    await gp.locator('[data-zum-blatt]').first().click()
    await gp.locator('[data-zurueck-zur-lesefassung]').waitFor({ timeout: 8000 })
    pruefe(true, 'Ins Blatt gesprungen, Knopf „Zurück zur Lesefassung" da')
    await gp.screenshot({ path: join(out, '4-blatt.png') })
    // Was in der Lesefassung steht, steht auch im Blatt
    const imBlatt = await gp.locator('[data-feld]').evaluateAll((els) => els.map((e) => e.value ?? e.textContent ?? '').join(' '))
    pruefe(/Franz Ferdinand/.test(imBlatt), 'Eingabe aus der Lesefassung steht im Blatt')
    await gp.locator('[data-zurueck-zur-lesefassung]').click()
    await gp.locator('[data-lesefassung]').waitFor({ timeout: 8000 })
    await gp.waitForTimeout(600)
    pruefe((await gp.locator('[data-lesefassung] input.lf-luecke').first().inputValue()) === 'Franz Ferdinand', 'Zurück in der Lesefassung, Eingabe noch da')
  }

  // Wahl wird gemerkt
  await gp.reload()
  await gp.locator('[data-lesefassung]').waitFor({ timeout: 25000 })
  await gp.waitForTimeout(1200)
  pruefe((await gp.locator('[data-lesefassung] input.lf-luecke').first().inputValue()) === 'Franz Ferdinand', 'Nach dem Neuladen: Eingabe gespeichert')
  pruefe(fehler.length === 0, `Keine Skriptfehler (${fehler.slice(0, 2).join(' | ')})`)
  await gp.screenshot({ path: join(out, '5-ende.png'), fullPage: true })
} catch (e) {
  problems.push(String(e))
  console.log(e)
  for (const [i, seite] of browser
    .contexts()
    .flatMap((c) => c.pages())
    .entries())
    await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  const u = await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json().catch(() => ({ nutzer: [] }))
  for (const n of u.nutzer ?? []) if (n.quelle === 'gast' && n.name === 'Lina S.') zuLoeschen.push(n.id)
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
console.log(problems.length ? `\nFEHLER (${problems.length}):\n- ${problems.join('\n- ')}` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
