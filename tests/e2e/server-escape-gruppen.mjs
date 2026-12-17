// Escape Room live in Gruppen (Etappe 6, 17.12.2026): Freigabe mit „Gruppen arbeiten live zusammen", Gruppe gründen und
// per Code beitreten, Rollen und Teile je Person, fremde Felder nur ansehen, Öffnen erst wenn alle bereit, Hilfe-Stab,
// Notiz; Lehrkraft teilt zufällig ein.
// Vorher: Server lokal mit KI-Attrappe. Vorlage: ESCAPE_BLATT (Worksheet-JSON).
// Aufruf: node tests/e2e/server-escape-gruppen.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-escape-gruppen')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const KLASSE = `10g${Date.now() % 1000}`
const ws = JSON.parse(readFileSync(process.env.ESCAPE_BLATT ?? '', 'utf8'))
const codes = ws.sheets[0].blocks.filter((b) => b.type === 'escape' && b.rolle === 'raetsel').map((b) => b.code)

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
  const liste = await (
    await verwaltung.request.post(`${A}/server/verwaltung/klassenliste`, { headers: KOPF, data: { klasse: KLASSE, namen: 'Mia Probe\nBen Probe\nIda Probe' } })
  ).json()
  const [mia, ben, ida] = liste.angelegt
  const u0 = await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()
  for (const n of u0.nutzer ?? []) if ([mia, ben, ida].some((x) => x.benutzer === n.benutzer)) zuLoeschen.push(n.id)

  // ---------- Lehrkraft: freigeben mit „Gruppen arbeiten live zusammen"
  const lk = await browser.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, {
    headers: KOPF,
    data: { channel: 'sheets:save', args: [{ id: 'escape-gruppe', name: 'Escape-Gruppe', stats: { sheetCount: 1 }, payload: ws }] }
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
  await p.locator(`[data-bibliothek-eintrag="Escape-Gruppe"]`).dblclick()
  await p.locator('[data-blatt-freigeben-knopf]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(2500)
  await p.locator('[data-blatt-freigeben-knopf]').click()
  await p.getByRole('dialog').getByPlaceholder('wählen …').click()
  await p.getByRole('option', { name: KLASSE }).click()
  pruefe((await p.locator('[data-freigabe-escape-gruppen]').count()) === 1, 'Freigabe: Schalter „Gruppen arbeiten live zusammen"')
  await p.getByRole('dialog').getByText('Gruppen arbeiten live zusammen').click()
  await p.waitForTimeout(300)
  const an = await p.getByRole('dialog').getByLabel('Gruppen arbeiten live zusammen').isChecked()
  pruefe(an, 'Schalter eingeschaltet')
  p.on('request', (r) => {
    if (r.url().includes('/server/blaetter/freigeben'))
      console.log('       Freigabe-Anfrage: gruppen =', /"gruppen":true/.test(r.postData() ?? ''), 'escape =', /"escape":/.test(r.postData() ?? ''))
  })
  await p.locator('[data-blatt-freigeben]').click()
  await p.waitForTimeout(4000)
  const fr = (await (await lk.request.get(`${A}/server/blaetter`, { headers: KOPF })).json()).blaetter[0]
  pruefe(Boolean(fr?.id), `Freigegeben (${fr?.titel})`)

  const lernend = async (x) => {
    const c = await browser.newContext({ viewport: { width: 1024, height: 1366 }, hasTouch: true })
    await anmelden(c, x.benutzer, x.passwort)
    await c.request.post(`${A}/auth/passwort`, {
      form: { alt: x.passwort, neu: 'NeuesPasswort-99', neu2: 'NeuesPasswort-99', ziel: '/s/' },
      headers: { origin: A },
      maxRedirects: 0
    })
    const s = await c.newPage()
    s.on('pageerror', (e) => problems.push(`Fehler bei ${x.benutzer}: ${e.message}`))
    await s.goto(`${A}/s/b/${fr.id}`)
    return { c, s }
  }
  // ---------- Mia gründet, Ben tritt per Code bei
  const M = await lernend(mia)
  const b0 = await (await M.c.request.get(`${A}/s/api/blatt?id=${fr.id}`, { headers: KOPF })).json()
  pruefe(
    b0.escape?.gruppen === true && b0.escape?.inGruppe === false,
    `Schloss im Gruppenmodus, noch ohne Gruppe (${JSON.stringify(b0.escape ?? b0).slice(0, 160)})`
  )
  await M.s.locator('[data-escape-lobby]').waitFor({ timeout: 20000 })
  pruefe(true, 'Lobby: Gruppe gründen oder beitreten')
  await M.s.locator('[data-escape-gruenden]').click()
  await M.s.locator('[data-escape-gruppe]').waitFor({ timeout: 20000 })
  const gcode = await M.s.locator('[data-escape-gruppe]').getAttribute('data-escape-gruppe')
  pruefe(/^[A-Z0-9]{4}$/.test(gcode ?? ''), `Gruppe gegründet, Code ${gcode}`)
  const B = await lernend(ben)
  await B.s.locator('[data-escape-gruppencode]').fill(gcode)
  await B.s.locator('[data-escape-beitreten]').click()
  await B.s.locator('[data-escape-gruppe]').waitFor({ timeout: 20000 })
  await M.s.waitForTimeout(3500)
  pruefe((await M.s.locator('[data-escape-mitglied]').count()) === 2, 'Mia sieht beide Mitglieder (live)')
  const mitText = await M.s.locator('[data-escape-gruppe]').innerText()
  pruefe(/A\d/.test(mitText), `Teile je Person verteilt („${mitText.replace(/\s+/g, ' ').slice(0, 90)}")`)
  // Fremde Felder: mindestens ein Feld ist bei Mia gesperrt (gehört Ben)
  const gesperrt = await M.s.locator('[data-feld][disabled][title^="Bearbeitet"]').count()
  pruefe(gesperrt > 0, `Fremde Felder nur ansehen (${gesperrt} gesperrt)`)
  await M.s.screenshot({ path: join(out, '1-gruppe-mia.png') })
  // Hilfe-Stab: genau eine Person darf Tipps holen
  const tippAn = async (x) => !(await x.s.locator('[data-escape-tipp]').isDisabled())
  pruefe((await tippAn(M)) !== (await tippAn(B)), 'Hilfe-Stab: nur eine Person kann Tipps holen')
  // Notiz
  await B.s.locator('[data-escape-notiz]').fill('Bei Aufgabe 1 komme ich auf 450')
  await B.s.locator('[data-escape-notiz]').press('Enter')
  await M.s.waitForTimeout(3500)
  pruefe((await M.s.locator('[data-escape-notizen]').innerText()).includes('450'), 'Notiz von Ben erscheint bei Mia')
  // ---------- Öffnen erst, wenn alle bereit sind
  await M.s.locator('[data-escape-code]').fill(codes[0])
  await M.s.locator('[data-escape-oeffnen]').click()
  await M.s.locator('[data-escape-meldung]').waitFor({ timeout: 10000 })
  const mMeld = await M.s.locator('[data-escape-meldung]').innerText()
  pruefe(/1 von 2/.test(mMeld), `Mia bereit: „1 von 2 bereit", noch nicht offen („${mMeld}", Code ${codes[0]})`)
  await B.s.waitForTimeout(3000)
  const bWert = await B.s.locator('[data-escape-code]').inputValue()
  pruefe(bWert === codes[0], `Gemeinsamer Vorschlag erscheint bei Ben („${bWert}")`)
  await B.s.locator('[data-escape-oeffnen]').click()
  const offen = async (x) =>
    x.s
      .locator('[data-escape-schloss-app="2"]')
      .waitFor({ timeout: 20000 })
      .then(
        () => true,
        () => false
      )
  pruefe(await offen(B), 'Ben bestätigt: Rätsel 2 offen')
  pruefe(await offen(M), 'Mia wechselt automatisch mit zu Rätsel 2')
  await M.s.screenshot({ path: join(out, '2-raetsel2-mia.png') })

  // ---------- Lehrkraft: Übersicht und zufällige Einteilung
  await p.goto(`${A}/#/freigaben`).catch(() => undefined)
  const det = await (await lk.request.get(`${A}/server/blaetter/${fr.id}`, { headers: KOPF })).json()
  pruefe(
    det.escape?.gruppen?.length === 1 && det.escape.gruppen[0].stand.stufe === 2,
    `Lehrkraft sieht die Gruppe auf Rätsel ${det.escape?.gruppen?.[0]?.stand.stufe}`
  )
  pruefe(
    det.escape?.ohneGruppe?.some((x) => /Ida/.test(x.name)),
    'Ida steht unter „noch ohne Gruppe"'
  )
  await lk.request.post(`${A}/server/blaetter/${fr.id}/escape-gruppen`, { headers: KOPF, data: { aktion: 'zufall', groesse: 3, behalten: true } })
  const det2 = await (await lk.request.get(`${A}/server/blaetter/${fr.id}`, { headers: KOPF })).json()
  pruefe(
    det2.escape.gruppen.length === 2 && !det2.escape.ohneGruppe.length && det2.escape.gruppen.some((g) => g.stand.stufe === 2),
    'Zufällig eingeteilt: begonnene Gruppe bleibt, Ida bekommt eine Gruppe'
  )
  const I = await lernend(ida)
  pruefe(
    await I.s
      .locator('[data-escape-gruppe]')
      .waitFor({ timeout: 20000 })
      .then(
        () => true,
        () => false
      ),
    'Ida ist direkt in ihrer eingeteilten Gruppe (keine Lobby)'
  )
  const verlassen = await I.c.request.post(`${A}/s/api/blatt/escape/gruppe/verlassen`, { headers: KOPF, data: { id: fr.id } })
  pruefe(verlassen.status() === 409, 'Eingeteilte Gruppe lässt sich nicht selbst verlassen')
  await lk.request.post(`${A}/server/blaetter/${fr.id}/loeschen`, { headers: KOPF, data: {} })
} catch (e) {
  problems.push(`Abbruch: ${e instanceof Error ? e.message : String(e)}`)
  console.log(e)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  pruefe(true, `Konten samt Daten gelöscht (${zuLoeschen.length})`)
  await browser.close()
}
if (problems.length) {
  console.log(`\nFEHLER (${problems.length}):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('\nAlles ok.')
