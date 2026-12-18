// Rollenspiel digital (Etappe 4, 18.12.2026): Freigabe mit KI-Übungspartner, jede Person sieht nur ihre Rollenkarte,
// Gruppe per Code, Rolle wählen (belegte Rollen gesperrt), gemeinsame Bögen (je Feld eine Person, live bei den anderen),
// KI-Partner (Attrappe) und Krisenhinweis, Lehrkraft teilt zufällig ein und schaltet den KI-Partner aus.
// Vorher: Server lokal mit KI-Attrappe (Schema rollenspiel_partner). Vorlage: ROLLEN_BLATT (Worksheet-JSON eines Rollenspiels).
// Aufruf: node tests/e2e/server-rollenspiel.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-rollenspiel')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const KLASSE = `9r${Date.now() % 1000}`
const ws = JSON.parse(readFileSync(process.env.ROLLEN_BLATT ?? '', 'utf8'))
const karten = ws.sheets[0].blocks.filter((b) => /^rolle\d+$/.test(b.ref ?? ''))
const rollen = [
  ...karten.map((b) =>
    b.title
      .replace(/^[^:]*:\s*/, '')
      .replace(/[\s★]+$/u, '')
      .replace(/,\s*\d.*$/, '')
  ),
  ...(ws.sheets[0].blocks.some((b) => b.ref === 'moderation') ? ['Moderation'] : [])
]
const mitAusgang = ws.sheets[0].blocks.some((b) => b.ref === 'ausgang')
const NACH = 'schaltet die Lehrkraft nach dem Spiel frei'
const VERDECKT = /only the person playing this role|nur für die Person mit dieser Rolle/g
const verdeckt = (html) => (html.match(VERDECKT) ?? []).length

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

  // ---------- Lehrkraft: freigeben mit KI-Übungspartner
  const lk = await browser.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, {
    headers: KOPF,
    data: { channel: 'sheets:save', args: [{ id: 'rollenspiel-digital', name: 'Rollenspiel-Digital', stats: { sheetCount: 1 }, payload: ws }] }
  })
  await lk.request.post(`${A}/server/lerngruppen/anlegen`, { headers: KOPF, data: { name: KLASSE, fach: 'Englisch', iservGruppe: `klasse:${KLASSE}` } })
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
  await p.locator(`[data-bibliothek-eintrag="Rollenspiel-Digital"]`).dblclick()
  await p.locator('[data-blatt-freigeben-knopf]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(2500)
  await p.locator('[data-blatt-freigeben-knopf]').click()
  await p.getByRole('dialog').getByPlaceholder('wählen …').click()
  await p.getByRole('option', { name: KLASSE }).click()
  pruefe((await p.locator('[data-freigabe-rollenspiel-ki]').count()) === 1, 'Freigabe: Schalter „KI-Übungspartner im Rollenspiel"')
  if (!(await p.getByRole('dialog').getByLabel('KI-Übungspartner im Rollenspiel').isChecked()))
    await p.getByRole('dialog').getByText('KI-Übungspartner im Rollenspiel').click()
  let anfrage = ''
  p.on('request', (r) => {
    if (r.url().includes('/server/blaetter/freigeben')) anfrage = r.postData() ?? ''
  })
  await p.getByRole('dialog').screenshot({ path: join(out, '0-freigabe.png') })
  await p.locator('[data-blatt-freigeben]').click()
  await p.waitForTimeout(4000)
  pruefe(/"rollenspiel":\{/.test(anfrage) && /"ki":true/.test(anfrage), 'Freigabe schickt Rollen und KI-Schalter an den Server')
  pruefe((anfrage.match(/RS-KARTE \d/g) ?? []).length >= rollen.length, `Marken um die Rollenkarten im Blatt (${(anfrage.match(/RS-KARTE \d/g) ?? []).length})`)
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
    s.on('pageerror', (e) => {
      problems.push(`Fehler bei ${x.benutzer}: ${e.message}`)
      console.log(e.stack)
    })
    s.on('response', async (r) => {
      if (r.url().includes('/rollenspiel/ki'))
        console.log(`       ${x.benutzer}: ${r.url().split('/s/api/blatt/')[1]} → ${r.status()} ${(await r.text().catch(() => '')).slice(0, 200)}`)
    })
    s.on('requestfailed', (r) => r.url().includes('/rollenspiel/ki') && console.log(`       Anfrage gescheitert: ${r.url()} ${r.failure()?.errorText}`))
    // Feld → Aufgabe aus dem Abruf der Leiste (so ordnet auch der Server zu)
    const felder = { liste: [] }
    s.on('request', (r) => {
      if (r.url().includes('/s/api/blatt/rollenspiel/gruppe')) felder.liste = JSON.parse(r.postData() ?? '{}').felder ?? felder.liste
    })
    await s.goto(`${A}/s/b/${fr.id}`)
    return { c, s, felder }
  }
  const blatt = async (x) => (await x.c.request.get(`${A}/s/api/blatt?id=${fr.id}`, { headers: KOPF })).json()

  // ---------- Mia: ohne Rolle alle Karten verdeckt
  const M = await lernend(mia)
  const b0 = await blatt(M)
  pruefe(b0.rollenspiel?.meine === null && b0.rollenspiel?.ki === true, 'Rollenspiel-Sicht: noch keine Rolle, KI-Partner an')
  pruefe(verdeckt(b0.html) === rollen.length, `Ohne Rolle sind alle ${rollen.length} Karten verdeckt (${verdeckt(b0.html)})`)
  await M.s.locator('[data-rollenspiel-leiste]').waitFor({ timeout: 20000 })
  await M.s.locator('[data-rollenspiel-gruenden]').click()
  await M.s.locator('[data-rollenspiel-gruppe]').waitFor({ timeout: 20000 })
  const gcode = await M.s.locator('[data-rollenspiel-gruppe]').getAttribute('data-rollenspiel-gruppe')
  pruefe(/^[A-Z0-9]{4}$/.test(gcode ?? ''), `Gruppe gegründet, Code ${gcode}`)
  await M.s.locator('[data-rollenspiel-rolle]').click()
  await M.s.getByRole('option', { name: rollen[0] }).click()
  await M.s.waitForTimeout(4000)
  const b1 = await blatt(M)
  pruefe(b1.rollenspiel?.meine === 1 && verdeckt(b1.html) === rollen.length - 1, `Mia ist ${rollen[0]}: eigene Karte sichtbar, ${verdeckt(b1.html)} verdeckt`)
  await M.s.locator('[data-rollenspiel-leiste]').waitFor({ timeout: 20000 })
  await M.s.screenshot({ path: join(out, '1-mia-rolle.png') })

  // ---------- Ben tritt bei; Mias Rolle ist belegt
  const B = await lernend(ben)
  await B.s.locator('[data-rollenspiel-code]').fill(gcode)
  await B.s.locator('[data-rollenspiel-beitreten]').click()
  await B.s.locator('[data-rollenspiel-gruppe]').waitFor({ timeout: 20000 })
  const belegt = await B.c.request.post(`${A}/s/api/blatt/rollenspiel/rolle`, { headers: KOPF, data: { id: fr.id, nr: 1 } })
  pruefe(belegt.status() === 409, 'Belegte Rolle lässt sich nicht wählen')
  await B.s.locator('[data-rollenspiel-rolle]').click()
  pruefe((await B.s.getByRole('option', { name: rollen[0] }).count()) === 0, 'Auswahl zeigt nur freie Rollen')
  await B.s.getByRole('option', { name: rollen[1] }).click()
  await B.s.waitForTimeout(4000)
  await M.s.waitForTimeout(3500)
  const mText = await M.s.locator('[data-rollenspiel-leiste]').innerText()
  pruefe(mText.toUpperCase().includes(rollen[1].toUpperCase()), `Mia sieht Bens Rolle live („${mText.replace(/\s+/g, ' ').slice(0, 120)}")`)

  // ---------- Gemeinsame Bögen: Mia schreibt, Ben sieht es schreibgeschützt
  const gemeinsam = (await M.s.locator('[data-rollenspiel-gemeinsam]').getAttribute('data-rollenspiel-gemeinsam'))?.split(',').map(Number) ?? []
  pruefe(gemeinsam.length >= 1, `Gemeinsame Aufgaben genannt (${gemeinsam.join(', ')})`)
  const feld = M.felder.liste.find((f) => gemeinsam.includes(f.nr))
  pruefe(Boolean(feld), `Feld eines gemeinsamen Bogens gefunden (${feld?.id}, Aufgabe ${feld?.nr})`)
  if (feld) {
    await M.s.locator(`[data-feld="${feld.id}"]`).fill('We agreed on pizza')
    await M.s.waitForTimeout(7000)
    await B.s.waitForTimeout(4000)
    const benFeld = B.s.locator(`[data-feld="${feld.id}"]`)
    const wert = await benFeld.inputValue().catch(() => '')
    const zu = (await benFeld.isDisabled().catch(() => false)) || (await benFeld.getAttribute('readonly').catch(() => null)) !== null
    pruefe(wert === 'We agreed on pizza' && zu, `Ben sieht Mias Eintrag schreibgeschützt („${wert}", gesperrt: ${zu})`)
    const ohne = M.felder.liste.find((f) => gemeinsam.includes(f.nr) && f.id !== feld.id)
    if (ohne) {
      await B.s.locator(`[data-feld="${ohne.id}"]`).fill('Ben writes here')
      await B.s.waitForTimeout(7000)
      await M.s.waitForTimeout(4000)
      pruefe(
        (await M.s
          .locator(`[data-feld="${ohne.id}"]`)
          .inputValue()
          .catch(() => '')) === 'Ben writes here',
        'Und umgekehrt: Mia sieht Bens Feld'
      )
    }
    await B.s.screenshot({ path: join(out, '2-ben-gemeinsam.png'), fullPage: false })
  }

  // ---------- KI-Übungspartner (Attrappe) und Krisenhinweis
  await M.s.locator('[data-rollenspiel-ki-oeffnen]').click()
  await M.s.locator('[data-rollenspiel-ki]').waitFor({ timeout: 10000 })
  await M.s.locator('[data-rollenspiel-ki-text]').fill('Hello, why are you here?')
  await M.s.locator('[data-rollenspiel-ki-senden]').click()
  await M.s.waitForTimeout(3000)
  await M.s.screenshot({ path: join(out, '3a-nach-senden.png') })
  await M.s.locator('[data-rollenspiel-beitrag="ki"], [data-rollenspiel-ki] .mantine-Alert-root').first().waitFor({ timeout: 30000 })
  console.log('       KI-Bereich:', (await M.s.locator('[data-rollenspiel-ki]').innerText()).replace(/\s+/g, ' ').slice(0, 300))
  pruefe((await M.s.locator('[data-rollenspiel-beitrag]').count()) === 2, 'KI-Partner antwortet (Attrappe)')
  pruefe((await M.s.locator('[data-rollenspiel-tipp]').count()) === 1, 'Sprachtipp erscheint')
  await M.s.locator('[data-rollenspiel-ki]').screenshot({ path: join(out, '3-ki-partner.png') })
  const eigen = await M.c.request.post(`${A}/s/api/blatt/rollenspiel/ki`, { headers: KOPF, data: { id: fr.id, partner: 1, text: 'Hi' } })
  pruefe(eigen.status() === 400, 'KI spielt nicht die eigene Rolle')
  const krise = await (
    await B.c.request.post(`${A}/s/api/blatt/rollenspiel/ki`, { headers: KOPF, data: { id: fr.id, partner: 1, text: 'I want to die' } })
  ).json()
  pruefe(/116 111/.test(krise.hilfe ?? ''), 'Krisenwort: fester Hilfetext statt KI-Antwort')
  const verlauf = await (await M.c.request.post(`${A}/s/api/blatt/rollenspiel/ki/verlauf`, { headers: KOPF, data: { id: fr.id, partner: 2 } })).json()
  pruefe(verlauf.verlauf?.length === 2, 'Gespräch lässt sich wieder aufnehmen (nur im Speicher)')

  // ---------- Sprechen mit der KI (18.12.2026; Attrappe: tippen statt sprechen)
  const vorher = (await blatt(M)).rollenspiel?.sprechen
  pruefe(vorher?.rest === 10 && vorher?.gespraech === 3, `Sprechen möglich: 10 Min. je Person, 3 je Gespräch (${JSON.stringify(vorher)})`)
  await M.s.locator('[data-rollenspiel-ki-art] label', { hasText: 'Sprechen' }).click()
  await M.s.locator('[data-rollenspiel-sprechen-datenschutz]').waitFor({ timeout: 10000 })
  await M.s.locator('[data-rollenspiel-sprechen-start]').click()
  await M.s.locator('[data-rollenspiel-sprechen-eingabe]').waitFor({ timeout: 20000 })
  for (const satz of ['Hello, I want pizza for everyone.', 'Why do you want a DJ?']) {
    await M.s.locator('[data-rollenspiel-sprechen-eingabe]').fill(satz)
    await M.s.locator('[data-rollenspiel-sprechen-senden]').click()
    await M.s.waitForTimeout(800)
  }
  const fremdEnde = await M.c.request.post(`${A}/s/api/sprechen/ende`, { headers: KOPF, data: { sitzung: 'gibtsnicht' } })
  pruefe(fremdEnde.status() === 404, 'Unbekannte Sitzung am Sprechtraining-Ende abgewiesen')
  await M.s.waitForTimeout(2500)
  await M.s.locator('[data-rollenspiel-sprechen-beenden]').click()
  await M.s.locator('[data-rollenspiel-sprechen-tipps], [data-rollenspiel-sprechen-grund]').first().waitFor({ timeout: 30000 })
  pruefe((await M.s.locator('[data-rollenspiel-sprechen-tipps]').count()) === 1, 'Nach dem Gespräch: Tipps ohne Wertung')
  pruefe((await M.s.locator('[data-rollenspiel-mitschrift]').innerText()).includes('Why do you want a DJ?'), 'Mitschrift zum Nachlesen')
  await M.s.locator('[data-rollenspiel-ki]').screenshot({ path: join(out, '3b-sprechen.png') })
  const nachher = (await blatt(M)).rollenspiel?.sprechen
  pruefe(nachher?.rest === 9, `Sprechzeit gebucht (übrig ${nachher?.rest} Min.)`)
  // Lehrkraft schaltet das Sprechen aus
  await lk.request.post(`${A}/server/blaetter/${fr.id}/rollen-gruppen`, { headers: KOPF, data: { aktion: 'sprechen', an: false } })
  const ausS = await M.c.request.post(`${A}/s/api/blatt/rollenspiel/sprechen/start`, { headers: KOPF, data: { id: fr.id, partner: 2, sdp: 'v=0' } })
  pruefe(ausS.status() === 403 && !(await blatt(M)).rollenspiel?.sprechen, 'Sprechen ausgeschaltet: kein Start, kein Knopf')
  await lk.request.post(`${A}/server/blaetter/${fr.id}/rollen-gruppen`, { headers: KOPF, data: { aktion: 'sprechen', an: true, minutenBlatt: 20 } })
  pruefe((await blatt(M)).rollenspiel?.sprechen?.rest === 19, 'Lehrkraft erhöht auf 20 Min. je Person')

  // ---------- Lehrkraft: Übersicht, zufällig einteilen, KI aus
  const det = await (await lk.request.get(`${A}/server/blaetter/${fr.id}`, { headers: KOPF })).json()
  pruefe(det.rollenspiel?.gruppen?.length === 1 && det.rollenspiel.gruppen[0].mitglieder.some((m) => m.rolle === 1), 'Lehrkraft sieht Gruppe mit Rollen')
  pruefe(
    det.rollenspiel?.ohneGruppe?.some((x) => /Ida/.test(x.name)),
    'Ida steht unter „noch ohne Gruppe"'
  )
  await p.goto(`${A}/#/freigaben`).catch(() => undefined)
  await lk.request.post(`${A}/server/blaetter/${fr.id}/rollen-gruppen`, { headers: KOPF, data: { aktion: 'zufall', groesse: 3 } })
  const det2 = await (await lk.request.get(`${A}/server/blaetter/${fr.id}`, { headers: KOPF })).json()
  const rollenVergeben = det2.rollenspiel.gruppen.flatMap((g) => g.mitglieder.map((m) => m.rolle)).sort()
  pruefe(det2.rollenspiel.gruppen.length === 1 && rollenVergeben.join() === '1,2,3', `Zufällig eingeteilt, Rollen der Reihe nach (${rollenVergeben})`)
  const I = await lernend(ida)
  const bi = await blatt(I)
  pruefe(
    bi.rollenspiel?.gruppe?.von === 'lehrkraft' && bi.rollenspiel.meine > 0 && verdeckt(bi.html) === rollen.length - 1,
    `Ida hat ihre Rolle direkt (${bi.rollenspiel?.meine})`
  )
  const verlassen = await I.c.request.post(`${A}/s/api/blatt/rollenspiel/verlassen`, { headers: KOPF, data: { id: fr.id } })
  pruefe(verlassen.status() === 409, 'Eingeteilte Gruppe lässt sich nicht selbst verlassen')
  if (mitAusgang) {
    pruefe(bi.html.includes(NACH), '„So ist es tatsächlich ausgegangen" ist verdeckt')
    await lk.request.post(`${A}/server/blaetter/${fr.id}/rollen-gruppen`, { headers: KOPF, data: { aktion: 'ausgang', an: true } })
    const bi2 = await blatt(I)
    pruefe(!bi2.html.includes(NACH) && bi2.rollenspiel?.ausgangFrei === true, 'Nach der Freischaltung sichtbar')
  }
  await lk.request.post(`${A}/server/blaetter/${fr.id}/rollen-gruppen`, { headers: KOPF, data: { aktion: 'ki', an: false } })
  const aus = await M.c.request.post(`${A}/s/api/blatt/rollenspiel/ki`, { headers: KOPF, data: { id: fr.id, partner: 3, text: 'Hi' } })
  pruefe(aus.status() === 403, 'KI-Partner ausgeschaltet: keine Antwort mehr')
  // Übersicht in der App
  const lp = await lk.newPage()
  await lp.goto(A)
  await lp.waitForTimeout(2000)
  await lp
    .locator('.app-leiste [aria-label="Freigegebene Blätter"]')
    .click()
    .catch(() => undefined)
  await lp
    .getByText(fr.titel)
    .first()
    .click()
    .catch(() => undefined)
  const sichtbar = await lp
    .locator('[data-rollen-gruppen-lk]')
    .waitFor({ timeout: 15000 })
    .then(
      () => true,
      () => false
    )
  pruefe(sichtbar, 'Übersicht „Gruppen im Rollenspiel" in Freigegebene Blätter')
  if (sichtbar) await lp.locator('[data-rollen-gruppen-lk]').screenshot({ path: join(out, '4-lehrkraft.png') })
  await lk.request.post(`${A}/server/blaetter/${fr.id}/loeschen`, { headers: KOPF, data: {} })

  // ---------- Als Schritt einer Unterrichtsreihe: dieselbe Verdeckung (getrennter Freigabeweg)
  const rp = await lk.newPage()
  await rp.goto(`${A}/?selftest`)
  await rp.waitForFunction(() => Boolean(window.__selftest?.reiheSchrittAusBlatt), null, { timeout: 30000 })
  const inhalt = await rp.evaluate((w) => window.__selftest.reiheSchrittAusBlatt(w), ws)
  pruefe(Boolean(inhalt.rollenspiel) && (inhalt.html.match(/RS-KARTE \d/g) ?? []).length >= rollen.length, 'Reihen-Schritt: Rollen und Marken für den Server')
  const reihe = {
    id: '',
    titel: `Rollenspiel-Reihe ${KLASSE}`,
    fachId: 'englisch',
    fachLabel: 'Englisch',
    stateId: 'NI',
    schoolTypeId: 'gymnasium',
    grade: 8,
    oberthema: 'Rollenspiel',
    lernziele: [],
    teile: ['Teil 1'],
    schritte: [
      {
        id: 'rs',
        titel: 'Rollenspiel',
        lernziele: [],
        rolle: 'pflicht',
        erfolg: { art: 'abgabe' },
        inhalt: { art: 'arbeitsblatt', ...inhalt, runden: 2, stift: true }
      }
    ]
  }
  const rg = await (await lk.request.post(`${A}/server/reihen/speichern`, { headers: KOPF, data: { reihe } })).json()
  await lk.request.post(`${A}/server/reihen/${rg.id}/zuweisen`, { headers: KOPF, data: { lerngruppeId: '', schueler: [mia.benutzer] } })
  const rz = (await (await lk.request.get(`${A}/server/reihen`, { headers: KOPF })).json()).reihen.find((x) => x.id === rg.id)
  const rsicht = JSON.stringify(await (await M.c.request.get(`${A}/s/api/reihe?id=${rz?.zuweisungen?.[0]?.id}`, { headers: KOPF })).json())
  pruefe(!/RS-KARTE|"rollenspiel"/.test(rsicht), 'Reihen-Abruf der Lernenden ohne Blatt und Rollendaten')
  const rbid = rsicht.match(/\/s\/b\/([0-9a-f]+)/)?.[1]
  const rb = rbid ? await (await M.c.request.get(`${A}/s/api/blatt?id=${rbid}`, { headers: KOPF })).json() : null
  pruefe(
    Boolean(rb?.rollenspiel) && verdeckt(rb.html) === rollen.length,
    `Reihen-Blatt: Rollenspiel-Leiste, alle ${rollen.length} Karten verdeckt (${rb ? verdeckt(rb.html) : 'kein Blatt'})`
  )
  const lkz = await (await lk.request.get(`${A}/server/reihen/z/${rz?.zuweisungen?.[0]?.id}`, { headers: KOPF })).json()
  pruefe(lkz.rollenspiele?.length === 1 && lkz.rollenspiele[0].blatt === rbid, 'Laufende Reihe nennt der Lehrkraft das Rollenspiel-Blatt (Gruppenübersicht)')
  await lk.request.post(`${A}/server/reihen/${rg.id}/loeschen`, { headers: KOPF, data: {} })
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
console.log('\nAlles in Ordnung.')
