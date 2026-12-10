// Explorer Etappe 3 (09.12.2026): die FACHSCHAFT als eigener Zweig unten im Baum – nur lesen; „In meine Materialien
// kopieren" bzw. Ziehen in einen eigenen Ordner legt eine eigene, benannte Kopie an („Titel – Kopie Name").
// Server lokal, ohne KI. Aufruf: node tests/e2e/server-explorer-fachschaft.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-explorer-fachschaft')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const da = (l, ms = 10000) =>
  l.waitFor({ timeout: ms }).then(
    () => true,
    () => false
  )
const N = Date.now() % 10000
const blatt = (id, name) => ({
  id,
  name,
  stats: { subjectId: 'englisch', subjectLabel: 'Englisch', topic: name, grade: 7, schoolTypeName: 'Gymnasium', sheetCount: 1, hasBoard: false },
  payload: { version: 1, meta: { title: name, topic: name, subjectId: 'englisch', subjectLabel: 'Englisch', grade: 7 }, design: {}, outline: null, sheets: [], sources: [] }
})

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
const verwaltung = await browser.newContext()
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const konto = async (name) => {
    const k = await (await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name } })).json()
    zuLoeschen.push(k.id)
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } })
    await anmelden(ctx, k.benutzer, k.passwort)
    const api = async (channel, ...args) => {
      const r = await (await ctx.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })).json()
      if (!r.ok) throw new Error(`${channel}: ${r.error}`)
      return r.value
    }
    await api('settings:set', { eigeneFaecher: ['englisch'] })
    return { ...k, ctx, api, name }
  }
  const lea = await konto(`Lea Explorer ${N}`)
  const ben = await konto(`Ben Explorer ${N}`)
  const TITEL = `Weather words ${N}`
  await lea.api('sheets:save', blatt(`fx-a-${N}`, TITEL))
  const fr = await (await lea.ctx.request.post(`${A}/server/fachschaft/freigeben`, { headers: KOPF, data: { art: 'arbeitsblatt', id: `fx-a-${N}` } })).json()
  pruefe(fr.ok, `Lea gibt „${TITEL}" für die Fachschaft frei`)
  // Ben: eigenes Blatt in einem eigenen Ordner
  await ben.api('sheets:save', blatt(`fx-b-${N}`, `Bens Blatt ${N}`))
  await ben.api('themen:automatik', 'englisch', false)
  await ben.api('themen:bereich', { id: `fx-ord-${N}`, fachId: 'englisch', name: 'Unit 3' })
  await ben.api('themen:zuordnen', { [`arbeitsblatt:fx-b-${N}`]: { bereichId: `fx-ord-${N}`, von: 'hand', am: new Date().toISOString() } })

  const p = await ben.ctx.newPage()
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

  // ---------- Zweig „Fachschaft" › Englisch
  const zweig = p.locator('[data-baum-sonder="fachschaft"]').filter({ visible: true }).first()
  pruefe(await da(zweig), 'Zweig „Fachschaft" unten im Baum')
  await zweig.locator('.explorer-baum-name').click()
  await p.waitForTimeout(500)
  const fach = p.locator('[data-explorer-name="Englisch"]').filter({ visible: true }).first()
  pruefe(await da(fach), 'Darunter das Fach')
  await fach.dblclick()
  await p.waitForTimeout(500)
  const fremd = p.locator(`[data-explorer-name="${TITEL}"]`).filter({ visible: true }).first()
  pruefe(await da(fremd), 'Leas Blatt steht im Fachschafts-Ordner')
  const adr = (await p.locator('[data-explorer-adresse]').filter({ visible: true }).first().getAttribute('data-explorer-adresse')) ?? ''
  pruefe(adr.endsWith('Fachschaft › Englisch'), `Adresse „${adr}"`)
  await p.screenshot({ path: join(out, '1-fachschaft.png'), fullPage: true })

  // ---------- Kontextmenü: Öffnen und kopieren – kein Löschen, kein Umbenennen
  await fremd.click({ button: 'right' })
  const menue = p.locator('[data-explorer-menue]').filter({ visible: true }).first()
  await menue.waitFor({ timeout: 5000 })
  const punkte = await menue.locator('[role="menuitem"]').allInnerTexts()
  pruefe(punkte.length === 2 && punkte.some((x) => /kopieren/.test(x)), `Menü: Öffnen und kopieren (${punkte.join(' | ')})`)
  await menue.locator('[data-explorer-fs-kopie]').click()
  await p.waitForTimeout(1500)
  const benListe = await ben.api('sheets:list')
  const kopie = benListe.find((b) => b.name === `${TITEL} – Kopie ${ben.name}`)
  pruefe(Boolean(kopie), `Eigene Kopie „${TITEL} – Kopie ${ben.name}" in Bens Ablage`)
  const leaListe = await lea.api('sheets:list')
  pruefe(leaListe.filter((b) => b.id === `fx-a-${N}` && b.name === TITEL).length === 1, 'Leas Original bleibt unverändert')

  // ---------- Ziehen in einen eigenen Ordner = eigene Kopie dort
  const ziel = p.locator('[data-baum-ordner="Unit 3"]').filter({ visible: true }).first()
  if (!(await ziel.count())) {
    await p.locator('[data-baum-fach="englisch"] [aria-label="Aufklappen"]').filter({ visible: true }).first().click().catch(() => undefined)
    await p.waitForTimeout(300)
  }
  await fremd.dragTo(p.locator('[data-baum-ordner="Unit 3"]').filter({ visible: true }).first())
  await p.waitForTimeout(2000)
  const nachZug = (await ben.api('sheets:list')).filter((b) => b.name === `${TITEL} – Kopie ${ben.name}`)
  const zuordnungen = (await ben.api('themen:list')).zuordnungen
  pruefe(
    nachZug.length === 2 && nachZug.some((b) => zuordnungen[`arbeitsblatt:${b.id}`]?.bereichId === `fx-ord-${N}`),
    `Ziehen in „Unit 3": zweite Kopie liegt dort (${nachZug.length} Kopien)`
  )
  await p.screenshot({ path: join(out, '2-gezogen.png'), fullPage: true })

  // ---------- Etappe 4 am Server: Papierkorb je Lehrkraft, Verknüpfung
  await ben.api('sheets:delete', `fx-b-${N}`)
  const korbBen = await ben.api('papierkorb:list')
  pruefe(korbBen.some((k) => k.docId === `fx-b-${N}`), 'Server: Gelöschtes liegt in Bens Papierkorb')
  pruefe(!(await lea.api('papierkorb:list')).some((k) => k.docId === `fx-b-${N}`), 'Server: Leas Papierkorb ist getrennt')
  await ben.api('papierkorb:wiederherstellen', korbBen.find((k) => k.docId === `fx-b-${N}`).id)
  const wieder = await ben.api('sheets:list')
  pruefe(wieder.some((b) => b.id === `fx-b-${N}`), 'Server: wiederhergestellt')
  pruefe((await ben.api('themen:list')).zuordnungen[`arbeitsblatt:fx-b-${N}`]?.bereichId === `fx-ord-${N}`, 'Server: wieder in „Unit 3"')
  // Öffnen aus der Fachschaft legt eine stille Arbeitskopie an – deren Aufräumen kommt nicht in den Papierkorb
  for (let i = 0; i < 2; i++) await ben.ctx.request.post(`${A}/server/fachschaft/oeffnen`, { headers: KOPF, data: { freigabe: (await (await ben.ctx.request.get(`${A}/server/fachschaft`, { headers: KOPF })).json()).eintraege.find((x) => x.titel === TITEL)?.id } })
  pruefe(!(await ben.api('papierkorb:list')).some((k) => k.name === TITEL), 'Server: ersetzte Arbeitskopie nicht im Papierkorb')
  const v = await ben.api('themen:verknuepfen', `fx-ord-${N}`, [`arbeitsblatt:${kopie.id}`], true)
  pruefe((v.verknuepfungen?.[`fx-ord-${N}`] ?? []).includes(`arbeitsblatt:${kopie.id}`), 'Server: Verknüpfung gespeichert')
} catch (e) {
  problems.push(String(e?.stack ?? e))
  console.log(e)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e)`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
