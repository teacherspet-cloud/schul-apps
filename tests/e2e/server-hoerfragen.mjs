// Weitere Frageformate + Hörmodus in der Fragen-Werkstatt (16.12.2026). Grundgerüst wie server-medien-uebersicht.mjs.
// Übersicht der Hörtexte und Lernvideos (16.12.2026, abgestimmt): Filterleiste mit Anzahl (KI-Schlagwörter je Art, Fach,
// Klasse, Herkunft bzw. Art), Sammlungen oben, Kacheln mit Schlagwörtern, Hörprobe-Knopf, Standleiste und „verwendet in";
// Schlagwörter von Hand bearbeiten; schmale Ansicht mit „Filter"-Knopf. Die KI-Schlagwörter setzt der Test direkt über
// die Schnittstelle (die Auslese der KI-Antwort prüft tests/medienSchlagwoerter.test.ts).
// Aufruf: node tests/e2e/server-medien-uebersicht.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { leisteAuf } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-hoerfragen')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }

const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } })
const api = async (channel, ...args) => {
  const r = await ctx.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
  const j = JSON.parse((await r.text()).trim())
  if (!j.ok) throw new Error(`${channel}: ${j.error ?? j.fehler ?? JSON.stringify(j)}`)
  return j.value
}
const N = Date.now().toString(36)
const jetzt = (minus = 0) => new Date(Date.now() - minus * 60000).toISOString()
const hoertext = (id, titel, fach, jahrgang, transcript, extra = {}) => ({
  id,
  titel,
  thema: titel,
  lernziel: 'Die Lernenden entnehmen einem Gespräch Einzelheiten.',
  ziel: { fachId: fach.toLowerCase(), fach, jahrgang, niveau: 'A2' },
  format: 'auto',
  zielSekunden: 0,
  block: {
    id: `${id}-b`,
    type: 'audio',
    title: titel,
    textType: 'Dialog',
    transcript,
    speakers: [
      { id: `${id}-1`, name: 'Anna', voiceId: '', voiceName: '' },
      { id: `${id}-2`, name: 'Tom', voiceId: '', voiceName: '' }
    ],
    plays: 2,
    beforeListening: '',
    seconds: 0
  },
  fragen: [],
  fragenAn: true,
  sprache: 'ziel',
  freigabe: 'vorschau',
  erstellt: jetzt(30),
  geaendert: jetzt(30),
  ...extra
})
const frage = (i) => ({ id: `f${i}`, nachSzene: 0, frage: `Frage ${i}?`, optionen: ['a', 'b'], richtig: 0 })
const ids = { a: `htA${N}`, b: `htB${N}`, v1: `lvA${N}`, v2: `lvB${N}` }
const sw = (id, ki) => ({ id, fp: 'test', ki, eigene: [], entfernt: [], geaendert: jetzt() })

try {
  await ctx.request.post(`${A}/auth/lokal`, {
    form: { benutzer: admin.benutzer, passwort: admin.passwort, ziel: '/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  const rfFrage = {
    id: 'rf1',
    nachSzene: 0,
    frage: 'True or false?',
    optionen: [],
    richtig: -1,
    art: 'rf',
    aussagen: [
      { text: 'The train leaves at ten.', loesung: 'r' },
      { text: 'Tom is late.', loesung: 'f' }
    ],
    phase: 'nach'
  }
  await api(
    'hoertexte:eigenen-speichern',
    hoertext(ids.a, 'At the station', 'Englisch', 6, 'Anna: When does the train to Oxford leave?\nTom: At ten past nine from platform two.', {
      fragen: [rfFrage]
    })
  )
  const p = await ctx.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await leisteAuf(p)
  await p.locator('.app-leiste [aria-label="Hörtexte"]').first().click()
  const ka = p.locator(`[data-hoertext-zeile="eigen:${ids.a}"]`)
  await ka.waitFor({ timeout: 15000 })
  await ka.click()
  // Geräusche (16.12.2026): Schalter im Plan, Standard aus; die Textsorte „Szene mit Geräuschen" mahnt ohne Schalter
  await p.locator('[data-schritt="plan"]').waitFor({ timeout: 15000 })
  await p.locator('[data-schritt="plan"]').click()
  const schalter = p.locator('input[data-hoertext-geraeusche]')
  await schalter.waitFor({ state: 'attached', timeout: 10000 })
  pruefe(!(await schalter.isChecked()), 'Geräusche standardmäßig aus')
  await p.locator('[data-hoertext-format]').click()
  await p.getByRole('option', { name: 'Szene mit Geräuschen' }).click()
  pruefe(await p.getByText('Diese Textsorte braucht eingeschaltete Geräusche').isVisible(), 'Hinweis ohne Schalter')
  await schalter.check({ force: true })
  pruefe(!(await p.getByText('Diese Textsorte braucht eingeschaltete Geräusche').isVisible()), 'Hinweis weg mit Schalter')
  await p.screenshot({ path: join(out, '0-geraeusche.png') })
  await p.locator('[data-schritt="fragen"]').click()
  await p.locator('[data-schritt-editor="fragen"]').waitFor({ timeout: 10000 })
  // Hörmodus
  pruefe(await p.locator('[data-hoermodus]').isVisible(), 'Hörmodus-Wahl sichtbar')
  await p.locator('[data-hoermodus]').getByText('Wie in der Prüfung').click()
  // vorhandene R/F-Frage öffnen
  await p.locator('[data-frage-zeile="rf1"]').click()
  await p.locator('[data-felder="rf"] input[placeholder="Aussage 2"]').waitFor({ timeout: 10000 })
  pruefe((await p.locator('[data-felder="rf"]').count()) === 1, 'R/F-Felder im Editor')
  pruefe((await p.locator('[data-felder="rf"] input[placeholder^="Aussage"]').count()) === 2, 'zwei Aussagen')
  await p.locator('[data-felder="rf"]').getByText('Aussage', { exact: true }).click()
  await p.locator('[data-felder="rf"] input[placeholder="Aussage 3"]').fill('It is raining.')
  await p.screenshot({ path: join(out, '1-rf.png') })
  // neue Frage danach → Art Reihenfolge
  await p.locator('[data-frage-danach]').click()
  await p.locator('[data-frage-art]').last().click()
  await p.getByRole('option', { name: 'Reihenfolge ordnen' }).click()
  pruefe((await p.locator('[data-felder="reihe"] input').count()) === 4, 'Reihenfolge: vier Schritte')
  const schrittFeld = p.locator('[data-felder="reihe"] input')
  for (const [i, t] of ['Anna asks', 'Tom answers', 'They walk', 'Train leaves'].entries()) await schrittFeld.nth(i).fill(t)
  await p.locator('[data-felder="reihe"] [aria-label="nach unten"]').first().click()
  await p.screenshot({ path: join(out, '2-reihe.png') })
  // Anpassen: Formate wählbar
  const vorschlagen = p.locator('[data-lernvideo-katalog]')
  if (await vorschlagen.isVisible().catch(() => false)) await vorschlagen.click()
  const anpassen = p.getByRole('button', { name: /Anpassen/ })
  if (await anpassen.isVisible().catch(() => false)) await anpassen.click()
  await p.locator('[data-katalog-formate]').waitFor({ timeout: 10000 }).catch(() => undefined)
  pruefe(
    await p
      .locator('[data-katalog-formate]')
      .isVisible()
      .catch(() => false),
    'Anpassen: weitere Formate wählbar'
  )
  await p.screenshot({ path: join(out, '3-anpassen.png') })
  // Speichern abwarten
  await p.waitForTimeout(2500)
  const h = (await api('hoertexte:eigene')).find((x) => x.id === ids.a)
  const r = h?.fragen?.find((f) => f.id === 'rf1')
  const reihe = h?.fragen?.find((f) => f.art === 'reihe')
  pruefe(r?.aussagen?.length === 3 && r.aussagen[2].text === 'It is raining.', `R/F gespeichert (${r?.aussagen?.length})`)
  pruefe(
    JSON.stringify(reihe?.schritte) === JSON.stringify(['Tom answers', 'Anna asks', 'They walk', 'Train leaves']),
    `Reihenfolge gespeichert ${JSON.stringify(reihe?.schritte)}`
  )
  pruefe(h?.block?.geraeusche === true && h?.format === 'sound-scene', `Geräusche gespeichert (${h?.block?.geraeusche}, ${h?.format})`)
  pruefe(h?.hoermodus === 'pruefung', `Hörmodus gespeichert (${h?.hoermodus})`)
  pruefe(!fehler.length, `keine Fehler auf der Seite ${fehler.join(' | ')}`)
} catch (e) {
  problems.push(String(e?.stack ?? e))
  console.log(e)
  for (const [i, seite] of ctx.pages().entries()) await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  await api('hoertexte:eigenen-korb', ids.a, true).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e)`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
