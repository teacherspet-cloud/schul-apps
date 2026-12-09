// Gäste mit Spitzname trotz IServ (03.12.2026, server/spitzname.ts): Lehrkraft setzt beim Freigeben den Haken
// „Auch ohne Konto – mit Spitzname"; der QR-Link zeigt dann ohne Anmeldung „Mit IServ anmelden" oder Spitzname,
// danach den Rückkehrcode; mit dem Code geht es auf einem anderen Gerät weiter. Ohne Haken bleibt es bei IServ.
// Die IServ-Anbindung wird nur für den Test eingetragen und danach wieder geleert.
// Aufruf: node tests/e2e/server-spitzname-gaeste.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, resolve } from 'path'

const out = resolve(process.argv[2] ?? 'test-results/server-spitzname-gaeste')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const SPITZ = `Blitz${Date.now() % 10000}`

const ordner = join(process.env.APPDATA ?? '', 'schul-apps', 'arbeitsblaetter')
const vorlage = readdirSync(ordner)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .map((f) => join(ordner, f))
  .sort((x, y) => statSync(y).mtimeMs - statSync(x).mtimeMs)
  .map((f) => JSON.parse(readFileSync(f, 'utf8')))
  .find((w) => (w.payload?.sheets?.[0]?.blocks ?? []).some((b) => b.type === 'task'))

const edge = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await edge.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
let iservGesetzt = false

try {
  pruefe(Boolean(vorlage), `Vorlage: ${vorlage?.name}`)
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Ida Spitz' } })).json()
  zuLoeschen.push(lehrer.id)
  const lk = await edge.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, { headers: KOPF, data: { channel: 'sheets:save', args: [{ id: 'blatt-spitz', name: 'Blatt-Spitz', stats: { sheetCount: 1 }, payload: vorlage.payload }] } })
  await verwaltung.request.post(`${A}/server/verwaltung/iserv`, { headers: KOPF, data: { clientId: 'test-client', geheimnis: 'test-geheimnis' } })
  iservGesetzt = true

  // ---- Lehrkraft: Haken erscheint erst mit QR-Code, Freigabe mit Spitznamen
  const p = await lk.newPage()
  await p.goto(A)
  await p.waitForTimeout(2500)
  const sp = p.getByRole('button', { name: 'Später einrichten' })
  if (await sp.isVisible().catch(() => false)) await sp.click()
  const leiste = p.locator('.app-leiste [data-leiste-gruppe-kopf][data-offen="false"]').filter({ visible: true })
  for (let i = 0; i < 10 && (await leiste.count()); i++) await leiste.first().click()
  await p.locator('.app-leiste [aria-label="Freigegebene Blätter"]').click()
  await p.locator('[data-blatt-waehlen-knopf]').click()
  await p.locator('[data-blatt-wahl="Blatt-Spitz"]').click()
  const dlg = p.getByRole('dialog', { name: 'Arbeitsblatt für Lernende freigeben' })
  pruefe(!(await dlg.locator('[data-spitznamen-haken]').count()), 'Ohne QR-Code kein Spitznamen-Haken')
  await dlg.locator('[data-blatt-gaeste]').check()
  pruefe(await dlg.locator('[data-spitznamen-haken]').isVisible(), 'Mit QR-Code (und IServ): Haken „Auch ohne Konto – mit Spitzname"')
  await dlg.locator('[data-spitznamen-haken]').check()
  await p.screenshot({ path: join(out, '1-haken.png') })
  await dlg.locator('[data-blatt-freigeben]').click()
  let fr = null
  for (let i = 0; i < 40 && !fr; i++) {
    await p.waitForTimeout(500)
    fr = ((await (await lk.request.get(`${A}/server/blaetter`, { headers: KOPF })).json()).blaetter ?? []).find((b) => b.code) ?? null
  }
  const code = fr?.code
  pruefe(Boolean(code), `Blatt mit QR-Code freigegeben (${code})`)
  // Nach dem Freigeben: QR-Fenster (Zugang) zeigt den Haken mit dem gespeicherten Stand – dort auch nachträglich änderbar
  const zugangHaken = p.locator('[data-zugang] [data-spitznamen-haken]').filter({ visible: true }).first()
  const zugangDa = await zugangHaken.waitFor({ timeout: 8000 }).then(
    () => true,
    () => false
  )
  pruefe(zugangDa && (await zugangHaken.isChecked()), 'QR-Fenster: Spitznamen-Haken mit Stand „an"')
  if (zugangDa) await p.screenshot({ path: join(out, '1b-zugang-haken.png') })

  // ---- Gast ohne Anmeldung: Seite statt IServ-Umleitung, Spitzname, Rückkehrcode
  const g1 = await edge.newContext({ viewport: { width: 820, height: 1100 } })
  const roh = await g1.request.get(`${A}/s/w/${code}`, { maxRedirects: 0 })
  pruefe(roh.status() === 200, `QR-Link ohne Anmeldung liefert die Seite (${roh.status()}), keine Umleitung zu IServ`)
  const gp = await g1.newPage()
  await gp.goto(`${A}/s/w/${code}`)
  await gp.locator('[data-spitzname-eintritt]').waitFor({ timeout: 15000 })
  pruefe(await gp.locator('[data-iserv-anmelden]').isVisible(), 'Eintritt: Knopf „Mit IServ anmelden"')
  await gp.screenshot({ path: join(out, '2-eintritt.png') })
  await gp.locator('[data-spitzname]').fill('x')
  pruefe(await gp.locator('[data-spitzname-weiter]').isDisabled(), 'Zu kurzer Spitzname: Weiter gesperrt')
  await gp.locator('[data-spitzname]').fill(SPITZ)
  await gp.locator('[data-spitzname-weiter]').click()
  await gp.locator('[data-rueckkehr-code]').waitFor({ timeout: 15000 })
  const rueck = (await gp.locator('[data-rueckkehr-code]').innerText()).trim()
  pruefe(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(rueck), `Rückkehrcode angezeigt (${rueck})`)
  await gp.screenshot({ path: join(out, '3-rueckkehrcode.png') })
  await gp.locator('[data-rueckkehr-weiter]').click()
  await gp.waitForURL(/\/s\/b\//, { timeout: 15000 })
  pruefe(/\/s\/b\//.test(gp.url()), 'Danach auf dem Blatt')
  const sl = await (await g1.request.get(`${A}/s/api/blaetter`, { headers: KOPF })).json()
  pruefe((sl.blaetter ?? []).length === 1, 'Gast sieht das Blatt')

  // ---- Gleicher Spitzname ein zweites Mal: abgelehnt
  const g2 = await edge.newContext()
  const doppelt = await g2.request.post(`${A}/s/api/blatt/gast`, { headers: KOPF, data: { code, spitzname: SPITZ.toLowerCase() } })
  pruefe(doppelt.status() === 409, `Gleicher Spitzname abgelehnt (${doppelt.status()})`)
  const mitName = await g2.request.post(`${A}/s/api/blatt/gast`, { headers: KOPF, data: { code, name: 'Anna K.' } })
  pruefe(mitName.status() === 400, `Ohne Spitzname (nur „name"): abgelehnt (${mitName.status()})`)

  // ---- Rückkehr auf einem anderen Gerät
  const g3 = await edge.newContext({ viewport: { width: 820, height: 1100 } })
  const rp = await g3.newPage()
  await rp.goto(`${A}/s/w/${code}`)
  await rp.locator('[data-spitzname-eintritt]').waitFor({ timeout: 15000 })
  await rp.locator('[data-schon-dabei]').click()
  await rp.locator('[data-rueckkehr-eingabe]').fill('ABCD-EFGH')
  await rp.locator('[data-rueckkehr-los]').click()
  pruefe(await rp.getByText('Diesen Rückkehrcode gibt es nicht').waitFor({ timeout: 8000 }).then(() => true, () => false), 'Falscher Rückkehrcode: Meldung')
  await rp.locator('[data-rueckkehr-eingabe]').fill(rueck.toLowerCase())
  await rp.locator('[data-rueckkehr-los]').click()
  await rp.waitForURL(/\/s\/b\//, { timeout: 15000 })
  pruefe(/\/s\/b\//.test(rp.url()), 'Rückkehrcode auf anderem Gerät: wieder auf dem Blatt')
  const ich = await (await g3.request.get(`${A}/s/api/blaetter`, { headers: KOPF })).json()
  pruefe((ich.blaetter ?? []).length === 1, 'Nach Rückkehr: dasselbe Blatt')

  // ---- Aufgabe mit Feedback (/s/f): mit und ohne Haken
  const rm = { meta: { title: 'Spitz-Aufgabe' }, grundlage: { titel: 'Spitz-Aufgabe', aufgaben: 'Beschreibe das Bild.' }, abgaben: [] }
  const mit = await (await lk.request.post(`${A}/server/feedback/freigeben`, { headers: KOPF, data: { rueckmeldung: rm, gaeste: true, spitznamen: true, titel: 'Spitz-Aufgabe' } })).json()
  const ohne = await (await lk.request.post(`${A}/server/feedback/freigeben`, { headers: KOPF, data: { rueckmeldung: rm, gaeste: true, titel: 'Ohne-Spitz' } })).json()
  pruefe(Boolean(mit.code && ohne.code), `Aufgaben freigegeben (${mit.code}, ${ohne.code})`)
  const g4 = await edge.newContext()
  const fMit = await g4.request.get(`${A}/s/f/${mit.code}`, { maxRedirects: 0 })
  const fOhne = await g4.request.get(`${A}/s/f/${ohne.code}`, { maxRedirects: 0 })
  pruefe(fMit.status() === 200, `/s/f mit Haken: Seite (${fMit.status()})`)
  pruefe(fOhne.status() === 302 && /anmelden/.test(fOhne.headers().location ?? ''), `/s/f ohne Haken: weiter zur IServ-Anmeldung (${fOhne.status()})`)
  const zMit = await (await g4.request.get(`${A}/s/api/aufgabe/zugang?code=${mit.code}`)).json()
  pruefe(zMit.spitzname === true && zMit.gaeste === false, 'Zugang meldet „Spitzname erlaubt"')
  const bOhne = await g4.request.post(`${A}/s/api/aufgabe/gast`, { headers: KOPF, data: { code: ohne.code, spitzname: 'Kiwi' } })
  pruefe(bOhne.status() === 403, `Ohne Haken: Spitzname abgelehnt (${bOhne.status()})`)
  const bMit = await g4.request.post(`${A}/s/api/aufgabe/gast`, { headers: KOPF, data: { code: mit.code, spitzname: 'Kiwi' } })
  const jMit = await bMit.json()
  pruefe(bMit.status() === 200 && Boolean(jMit.rueckkehr), `Mit Haken: Beitritt mit Spitzname (${bMit.status()})`)
  const auf = await (await g4.request.get(`${A}/s/api/aufgaben`, { headers: KOPF })).json()
  pruefe(JSON.stringify(auf).includes('Spitz-Aufgabe'), 'Gast sieht die Aufgabe')
  const u1 = await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()
  pruefe((u1.nutzer ?? []).some((n) => n.name === 'Kiwi' && String(n.benutzer).startsWith('gast-s-')), 'Gastkonto trägt den Spitznamen (gast-s-…)')

  // ---- Haken nachträglich (09.12.2026): bei der Freigabe ohne Haken setzen, nur die eigene Lehrkraft
  const lesen = async (ctx, code) => ctx.request.get(`${A}/server/spitznamen?art=f&code=${code}`, { headers: KOPF })
  const l0 = await (await lesen(lk, ohne.code)).json()
  pruefe(l0.an === false, 'Bestehende Freigabe ohne Haken: Stand „aus"')
  const fremd = await verwaltung.request.post(`${A}/server/spitznamen`, { headers: KOPF, data: { art: 'f', code: ohne.code, an: true } })
  pruefe(fremd.status() === 404 || fremd.status() === 403, `Fremde Freigabe lässt sich nicht ändern (${fremd.status()})`)
  const setzen = await lk.request.post(`${A}/server/spitznamen`, { headers: KOPF, data: { art: 'f', code: ohne.code, an: true } })
  pruefe(setzen.status() === 200, `Haken nachträglich gesetzt (${setzen.status()})`)
  const fNach = await g4.request.get(`${A}/s/f/${ohne.code}`, { maxRedirects: 0 })
  pruefe(fNach.status() === 200, `/s/f danach ohne IServ erreichbar (${fNach.status()})`)
  const g5 = await edge.newContext()
  const bNach = await g5.request.post(`${A}/s/api/aufgabe/gast`, { headers: KOPF, data: { code: ohne.code, spitzname: 'Mango' } })
  pruefe(bNach.status() === 200, `Danach Beitritt mit Spitzname (${bNach.status()})`)
  // Haken im Fenster mit dem QR-Code (Zugang) – in der App der Lehrkraft
  const blattCode = code
  const lw = await (await lk.request.get(`${A}/server/spitznamen?art=w&code=${blattCode}`, { headers: KOPF })).json()
  pruefe(lw.an === true, 'Blatt-Freigabe: Stand „an" lesbar')
} catch (e) {
  pruefe(false, `Ablauf abgebrochen – ${e.message.split(String.fromCharCode(10)).slice(0, 4).join(' | ')}`)
} finally {
  if (iservGesetzt) await verwaltung.request.post(`${A}/server/verwaltung/iserv`, { headers: KOPF, data: { clientId: '' } }).catch(() => null)
  // Spitznamen-Gäste dieses Tests (gast-s-…) und das Lehrkraft-Testkonto entfernen
  const u = await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json().catch(() => ({}))
  for (const n of u.nutzer ?? []) if (String(n.benutzer ?? '').startsWith('gast-s-') && [SPITZ, 'Kiwi'].includes(n.name)) zuLoeschen.push(n.id)
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => null)
  await edge.close()
}
if (problems.length) {
  console.log(`Probleme: ${problems.join(' | ')}`)
  process.exit(1)
}
console.log('Alles in Ordnung.')
