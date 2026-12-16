// Übersicht der Hörtexte und Lernvideos (16.12.2026, abgestimmt): Filterleiste mit Anzahl (KI-Schlagwörter je Art, Fach,
// Klasse, Herkunft bzw. Art), Sammlungen oben, Kacheln mit Schlagwörtern, Hörprobe-Knopf, Standleiste und „verwendet in";
// Schlagwörter von Hand bearbeiten; schmale Ansicht mit „Filter"-Knopf. Die KI-Schlagwörter setzt der Test direkt über
// die Schnittstelle (die Auslese der KI-Antwort prüft tests/medienSchlagwoerter.test.ts).
// Aufruf: node tests/e2e/server-medien-uebersicht.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { leisteAuf } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-medien-uebersicht')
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
  // Bestand: zwei Hörtexte (einer mit Fragen und freigegeben), zwei Lernvideos (Link), Schlagwörter
  // B zuerst: Der Server setzt „geändert“ beim Speichern – A ist dann der neueste
  await api(
    'hoertexte:eigenen-speichern',
    hoertext(ids.b, 'Mon week-end', 'Französisch', 7, 'Anna: Qu’est-ce que tu as fait ce week-end ?\nTom: Je suis allé au cinéma.')
  )
  await new Promise((r) => setTimeout(r, 50))
  await api(
    'hoertexte:eigenen-speichern',
    hoertext(ids.a, 'At the station', 'Englisch', 6, 'Anna: When does the train to Oxford leave?\nTom: At ten past nine from platform two.', {
      fragen: [frage(1), frage(2)],
      freigabe: 'frei',
      geaendert: jetzt(1),
      gruppen: [{ id: 'g1', name: '6b' }]
    })
  )
  const video = (id, titel, url) => ({
    id,
    titel,
    art: 'link',
    thema: titel,
    lernziel: 'Erklären können',
    ziel: { fachId: 'englisch', fach: 'Englisch', jahrgang: 6 },
    stufe: 'standard',
    sprache: 'de',
    sprachNiveau: 'standard',
    zielSekunden: 150,
    fragen: [],
    fragenAn: false,
    freigabe: 'vorschau',
    herkunft: 'eigen',
    link: { url },
    erstellt: jetzt(20),
    geaendert: jetzt(20)
  })
  await api('lernvideos:speichern', video(ids.v1, 'Simple past erklärt', 'https://example.org/a.mp4'))
  await api('lernvideos:speichern', video(ids.v2, 'Uhrzeiten', 'https://example.org/b.mp4'))
  await api('schlagwoerter:setzen', [
    sw(`h:eigen:${ids.a}`, [
      { art: 'thema', text: 'Reisen' },
      { art: 'sprachmittel', text: 'simple present' },
      { art: 'kompetenz', text: 'Detailverstehen' }
    ]),
    sw(`h:eigen:${ids.b}`, [
      { art: 'thema', text: 'Freizeit' },
      { art: 'sprachmittel', text: 'Passé composé' }
    ]),
    sw(`v:${ids.v1}`, [
      { art: 'thema', text: 'Grammatik' },
      { art: 'sprachmittel', text: 'simple past' }
    ]),
    sw(`v:${ids.v2}`, [{ art: 'thema', text: 'Uhrzeit' }])
  ])

  const p = await ctx.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await leisteAuf(p)

  // ---------------------------------------------------------------- Hörtexte
  await p.locator('.app-leiste [aria-label="Hörtexte"]').first().click()
  const ka = p.locator(`[data-hoertext-zeile="eigen:${ids.a}"]`)
  const kb = p.locator(`[data-hoertext-zeile="eigen:${ids.b}"]`)
  await ka.waitFor({ timeout: 15000 })
  pruefe(await p.locator('[data-filter-leiste]').isVisible(), 'Filterleiste links sichtbar (PC-Breite)')
  pruefe((await ka.locator('[data-schlagwort]').count()) === 3, `Kachel zeigt drei Schlagwörter (${await ka.locator('[data-schlagwort]').count()})`)
  pruefe((await ka.locator('[data-schlagwort="thema:reisen"]').count()) === 1, 'Thema „Reisen“ auf der Kachel')
  pruefe((await p.locator('[data-filter-wert="textsorte:2 sprecher"]').count()) === 1, '„2 Sprecher“ aus den Daten in der Leiste')
  pruefe((await p.locator('[data-filter-wert="kompetenz:a2"]').count()) === 1, 'Niveau „A2“ aus den Daten in der Leiste')
  pruefe(/2 Fragen/.test(await ka.locator('[data-standleiste]').innerText()), 'Standleiste: 2 Fragen')
  pruefe((await ka.locator('[data-status-punkt="frei"]').count()) === 1, 'Standleiste: frei')
  pruefe((await kb.locator('[data-stand-ton="fehlt"]').count()) === 1, 'Standleiste: nicht vertont')
  pruefe(
    /6b/.test(
      await ka
        .locator('[data-medien-verwendet]')
        .innerText()
        .catch(() => '')
    ),
    '„verwendet in“ nennt die Lerngruppe'
  )
  await p.screenshot({ path: join(out, '1-hoertexte.png') })

  // Leiste: Thema ODER, Fach UND; Anzahl je Wert
  await p.locator('[data-filter-wert="thema:reisen"]').click()
  await p.waitForTimeout(300)
  pruefe((await ka.isVisible()) && !(await kb.isVisible()), 'Filter „Reisen“ zeigt nur den passenden Hörtext')
  pruefe((await p.locator('[data-filter-wert="thema:freizeit"]').innerText()).includes('1'), 'Anzahl neben „Freizeit“ bleibt 1 (andere Gruppe zählt nicht mit)')
  await p.locator('[data-filter-wert="thema:freizeit"]').click()
  await p.waitForTimeout(300)
  pruefe((await ka.isVisible()) && (await kb.isVisible()), 'zwei Themen: ODER')
  await p.locator('[data-filter-wert="fach:Englisch"]').click()
  await p.waitForTimeout(300)
  pruefe((await ka.isVisible()) && !(await kb.isVisible()), 'dazu Fach Englisch: UND')
  await p.screenshot({ path: join(out, '2-filter.png') })
  await p.locator('[data-filter-zuruecksetzen]:visible').click()
  await p.waitForTimeout(300)
  pruefe((await ka.isVisible()) && (await kb.isVisible()), 'zurückgesetzt')

  // Sammlungen
  await p.locator('[data-sammlung="ohneFragen"]:visible').click()
  await p.waitForTimeout(300)
  pruefe(!(await ka.isVisible()) && (await kb.isVisible()), 'Sammlung „Ohne Fragen“')
  await p.locator('[data-sammlung="frei"]:visible').click()
  await p.waitForTimeout(300)
  pruefe((await ka.isVisible()) && !(await kb.isVisible()), 'Sammlung „Freigegeben“')
  await p.locator('[data-sammlung="ohneTon"]:visible').click()
  await p.waitForTimeout(300)
  pruefe((await ka.isVisible()) && (await kb.isVisible()), 'Sammlung „Noch nicht vertont“ (beide ohne Aufnahme)')
  await p.locator('[data-sammlung="alle"]:visible').click()
  // Reihenfolge: zuletzt geändert zuerst
  const erste = await p.locator('[data-hoertext-zeile]').first().getAttribute('data-hoertext-zeile')
  pruefe(erste === `eigen:${ids.a}`, `neueste zuerst (${erste})`)

  // Klick auf ein Schlagwort der Kachel filtert
  await kb.locator('[data-schlagwort="sprachmittel:passé composé"]').click()
  await p.waitForTimeout(300)
  pruefe(!(await ka.isVisible()) && (await kb.isVisible()), 'Klick auf „Passé composé“ filtert')
  await p.locator('[data-filter-zuruecksetzen]:visible').click()

  // Schlagwörter bearbeiten
  await ka.locator('[data-hoertext-mehr]').click()
  await p.locator('[data-hoertext-schlagwoerter]').click()
  await p.locator('[data-schlagwort-fenster] [data-sw-ki="sprachmittel|simple present"] button').click()
  await p.locator('[data-sw-neu]').fill('Bahnhof')
  await p.locator('[data-sw-hinzu]').click()
  await p.screenshot({ path: join(out, '3-bearbeiten.png') })
  await p.locator('[data-sw-speichern]').click()
  await ka.locator('[data-schlagwort="thema:bahnhof"]').waitFor({ timeout: 5000 })
  pruefe((await ka.locator('[data-schlagwort="sprachmittel:simple present"]').count()) === 0, 'entferntes KI-Schlagwort weg')
  const gesp = (await api('schlagwoerter:liste'))[`h:eigen:${ids.a}`]
  pruefe(
    gesp?.eigene?.[0]?.text === 'Bahnhof' && gesp.entfernt.includes('sprachmittel|simple present') && gesp.ki.length === 3,
    'gespeichert: eigenes, entferntes, KI-Liste bleibt'
  )

  // Liste
  await p.locator('[data-ansicht-wahl] label').nth(1).click()
  await p.locator('[data-hoertext-tabelle]').waitFor({ timeout: 5000 })
  pruefe((await p.locator(`[data-hoertext-tabelle] [data-hoertext-zeile="eigen:${ids.a}"] [data-schlagwort]`).count()) >= 3, 'Liste zeigt Schlagwörter')
  await p.screenshot({ path: join(out, '4-liste.png') })
  await p.locator('[data-ansicht-wahl] label').nth(0).click()

  // Schmal (iPad hoch): Leiste hinter „Filter"
  await p.setViewportSize({ width: 820, height: 1100 })
  await p.waitForTimeout(500)
  pruefe(!(await p.locator('[data-filter-leiste]').isVisible()) && (await p.locator('[data-filter-knopf]').isVisible()), 'schmal: Knopf „Filter“ statt Leiste')
  await p.locator('[data-filter-knopf]').click()
  await p.locator('[data-filter-leiste]').waitFor({ timeout: 5000 })
  await p.locator('[data-filter-wert="thema:freizeit"]').click()
  await p.waitForTimeout(300)
  pruefe((await p.locator('[data-filter-knopf]').innerText()).includes('1'), 'Filter-Knopf zählt die Auswahl')
  await p.screenshot({ path: join(out, '5-schmal.png') })
  await p.keyboard.press('Escape')
  await p.waitForTimeout(300)
  pruefe(!(await ka.isVisible()) && (await kb.isVisible()), 'schmal: Filter wirkt')
  await p.setViewportSize({ width: 1400, height: 950 })

  // ---------------------------------------------------------------- Lernvideos
  await p.locator('.app-leiste [aria-label="Lernvideos"]').first().click()
  const v1 = p.locator(`[data-lernvideo-zeile="${ids.v1}"]`)
  const v2 = p.locator(`[data-lernvideo-zeile="${ids.v2}"]`)
  await v1.waitFor({ timeout: 15000 })
  pruefe((await v1.locator('[data-schlagwort="sprachmittel:simple past"]').count()) === 1, 'Lernvideo: Schlagwort auf der Kachel')
  pruefe((await v1.locator('[data-status-punkt="vorschau"]').count()) === 1, 'Lernvideo: Standleiste „nur Vorschau“')
  await p.locator('[data-filter-wert="thema:uhrzeit"]').click()
  await p.waitForTimeout(300)
  pruefe(!(await v1.isVisible()) && (await v2.isVisible()), 'Lernvideo: Filter „Uhrzeit“')
  await p.screenshot({ path: join(out, '6-lernvideos.png') })
  await p.locator('[data-filter-zuruecksetzen]:visible').click()
  await p.locator('[data-sammlung="ohneFragen"]:visible').click()
  await p.waitForTimeout(300)
  pruefe((await v1.isVisible()) && (await v2.isVisible()), 'Lernvideo: Sammlung „Ohne Fragen“')
  pruefe(!fehler.length, `keine Fehler auf der Seite ${fehler.join(' | ')}`)
} catch (e) {
  problems.push(String(e?.stack ?? e))
  console.log(e)
  for (const [i, seite] of ctx.pages().entries()) await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  for (const h of [ids.a, ids.b]) await api('hoertexte:eigenen-korb', h, true).catch(() => undefined)
  for (const v of [ids.v1, ids.v2]) await api('lernvideos:korb', v, true).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e)`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
