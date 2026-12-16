// Hörtext-App, eigener Hörtext (12.12.2026): Neu über die Kachel → Plan → Text (KI-Attrappe) → Aufnahme (TTS-Attrappe)
// → Fragen (Katalog-Attrappe, Quelle Skript) → Teilen (Freigabe) → Übersicht mit Kachel und Statuspunkt → Papierkorb.
// Danach (Etappe 4): /h/ zeigt Fragen erst nach der Freigabe.
// Server lokal mit KI-Attrappe (listening_script, lernvideo_fragenkatalog, tts).
// Aufruf: node tests/e2e/server-hoertext-editor.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { leisteAuf } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-hoertext-editor')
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
const fremd = await browser.newContext({ viewport: { width: 820, height: 1180 } })
const api = async (channel, ...args) => {
  const r = await ctx.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
  const j = JSON.parse((await r.text()).trim())
  if (!j.ok) throw new Error(`${channel}: ${j.error ?? j.fehler ?? JSON.stringify(j)}`)
  return j.value
}
let id = null
try {
  await ctx.request.post(`${A}/auth/lokal`, {
    form: { benutzer: admin.benutzer, passwort: admin.passwort, ziel: '/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  const p = await ctx.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  const schritt = async (s) => {
    await p.locator(`[data-schritt="${s}"]`).click()
    await p.locator(`[data-schritt-editor="${s}"]`).waitFor({ timeout: 10000 })
  }

  await leisteAuf(p)
  await p.locator('.app-leiste [aria-label="Hörtexte"]').first().click()
  await p.locator('[data-hoertext-neu]').click()
  await p.locator('[data-hoertext-neu-fenster] [data-hoertext-neu-art]').first().waitFor({ timeout: 10000 })
  pruefe((await p.locator('[data-hoertext-neu-fenster] [data-hoertext-neu-art]').count()) === 3, 'Neu: drei Kacheln (KI, MP3, Vorschläge)')
  await p.screenshot({ path: join(out, '1-neu.png') })
  await p.locator('[data-hoertext-neu-fenster] [data-hoertext-neu-art="ki"]').click()

  // ① Plan
  await p.locator('[data-schritt-editor="plan"]').waitFor({ timeout: 15000 })
  id = await p.locator('[data-hoertext-editor]').getAttribute('data-hoertext-editor')
  pruefe(/^ht/.test(id ?? ''), `Hörtext angelegt (${id})`)
  pruefe((await p.locator('[data-schritt]').count()) === 5, 'fünf Schritte')
  await p.locator('[data-hoertext-thema]').fill('At the station')
  await p.locator('[data-hoertext-lernziel]').fill('Die Lernenden entnehmen einem Gespräch Abfahrtszeit und Preis.')
  pruefe((await p.locator('[data-schritt="plan"][data-schritt-fertig]').count()) === 1, 'Plan hat den Haken')
  await p.screenshot({ path: join(out, '2-plan.png') })

  // ② Text
  await schritt('text')
  await p.locator('[data-hoertext-ki]').click()
  await p.waitForFunction(() => /Oxford/.test(document.querySelector('textarea[data-hoertext-skript]')?.value ?? ''), null, { timeout: 20000 })
  pruefe((await p.locator('[data-hoertext-titel], [data-lernvideo-titel]').first().inputValue()) === 'At the station', 'Titel aus dem KI-Text')
  await p.screenshot({ path: join(out, '3-text.png') })
  // Änderungswunsch
  await p.locator('[data-hoertext-wunsch]').fill('einfacher')
  await p.locator('[data-hoertext-ki]').click()
  await p.waitForFunction(() => /Twelve pounds\./.test(document.querySelector('textarea[data-hoertext-skript]')?.value ?? ''), null, { timeout: 20000 })
  pruefe(true, 'Änderungswunsch übernommen')

  // ③ Aufnahme
  await schritt('aufnahme')
  await p.getByRole('button', { name: 'Vertonen', exact: true }).click()
  await p.locator('[data-schritt="aufnahme"][data-schritt-fertig]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(1200)
  const h1 = await api('hoertexte:eigener', id)
  pruefe(Boolean(h1.block.audio?.fileName) && !h1.block.audio.dataUrl, `Aufnahme gespeichert, ohne Tondaten im Eintrag (${h1.block.audio?.fileName})`)
  pruefe(/\/h\/[A-Za-z0-9_-]{16,40}$/.test(h1.block.url ?? ''), `Adresse beim Vertonen (${h1.block.url})`)
  await p.screenshot({ path: join(out, '4-aufnahme.png') })

  // ④ Fragen (Quelle: Skript mit Zeitmarken)
  await schritt('fragen')
  pruefe(
    !(await p
      .locator('[data-lernvideo-transkript-stand]')
      .isVisible()
      .catch(() => false)),
    'kein Transkript-Stand beim Hörtext (Quelle ist das Skript)'
  )
  // Fragen-Werkstatt (12.12.2026): Ton mit Zeitleiste, Reiter Skript, KI-Voreinstellungen, Vorschläge im Ablauf
  pruefe(await p.locator('[data-werkstatt-ton]').isVisible(), 'Werkstatt: Ton zum Anhören')
  pruefe(
    await p
      .locator('[data-zeitleiste]')
      .isVisible()
      .catch(() => false),
    'Werkstatt: Zeitleiste'
  )
  await p.locator('[data-reiter="transkript"]').click()
  const skript = await p.locator('[data-transkript-absaetze]').innerText()
  pruefe(/0:00/.test(skript) && /Anna:/.test(skript), `Reiter „Skript“: Absätze mit Zeitmarken (${skript.slice(0, 40).replace(/\n/g, ' ')})`)
  // Frage zu einer Stelle des Skripts – dann wieder entfernen
  await p.locator('[data-transkript-frage]').nth(1).click()
  await p.locator('[data-frage-text]').fill('Wann fährt der Zug?')
  await p.waitForTimeout(1200)
  const hz = await api('hoertexte:eigener', id)
  pruefe(
    hz.fragen.length === 1 && typeof hz.fragen[0].zeit === 'number' && hz.fragen[0].zeit > 0,
    `„Frage zu dieser Stelle“ mit Zeitmarke (${hz.fragen[0]?.zeit})`
  )
  pruefe((await p.locator('[data-zeitleiste-marke]').count()) === 1, 'Markierung auf der Zeitleiste')
  await p.locator('[aria-label="Frage entfernen"]').click()
  await p.locator('[data-katalog-vorlage="ausfuehrlich"]').click()
  await p.locator('[data-katalog-vorschlag]').first().waitFor({ timeout: 20000 })
  pruefe((await p.locator('[data-zeitleiste-marke][data-vorschlag]').count()) === 1, 'Vorschlag gestrichelt auf der Zeitleiste')
  await p.screenshot({ path: join(out, '5a-vorschlaege.png') })
  await p.locator('[data-katalog-uebernehmen]').click()
  await p.waitForTimeout(1500)
  const h2 = await api('hoertexte:eigener', id)
  pruefe(h2.fragen.length === 2, `zwei Fragen gespeichert (${h2.fragen.length})`)
  await p.locator('[data-frage-zeile]').first().click()
  await p.locator('[data-frage-text]').waitFor({ timeout: 5000 })
  await p.screenshot({ path: join(out, '5-fragen.png') })

  // ⑤ Teilen
  await schritt('teilen')
  pruefe((await p.locator('[data-hoertext-freigabe-stand="vorschau"]').count()) === 1, 'zuerst nur Vorschau')
  const url = (await p.locator('[data-hoertext-url]').innerText()).trim()
  const vorher = await fremd.request.get(url)
  pruefe(vorher.status() === 403, `/h/ vor der Freigabe gesperrt (${vorher.status()})`)
  await p.locator('[data-hoertext-freigeben]').click()
  await p.waitForTimeout(1500)
  pruefe((await api('hoertexte:eigener', id)).freigabe === 'frei', 'freigegeben')
  await p.screenshot({ path: join(out, '6-teilen.png') })

  // Hörseite mit Fragen (Etappe 4)
  const daten = await (await fremd.request.get(`${url}/daten.json`)).json()
  pruefe(daten.fragen?.length === 2 && !JSON.stringify(daten).includes('richtig'), `daten.json: zwei Fragen ohne Lösung (${daten.fragen?.length})`)
  const ant = await (await fremd.request.post(`${url}/antwort`, { data: { frage: daten.fragen[0].id, wahl: 0 } })).json()
  pruefe(typeof ant.richtig === 'boolean' && typeof ant.loesung === 'number', `Antwort geprüft (${JSON.stringify(ant).slice(0, 60)})`)
  const s = await fremd.newPage()
  const sf = []
  s.on('pageerror', (e) => sf.push(e.message))
  s.on('console', (m) => m.type() === 'error' && sf.push(m.text()))
  await s.goto(url)
  await s.locator('#fragen .knopf').waitFor({ timeout: 10000 })
  pruefe(/Aufgaben nach dem Hören/.test(await s.locator('#fragen').innerText()), 'Hörseite: Knopf „Aufgaben nach dem Hören“')
  pruefe(/kurze Frage/.test(await s.locator('#fragen').innerText()), 'Hörseite: Hinweis auf Fragen beim Hören')
  pruefe((await s.locator('#marken span').count()) === 1, 'Hörseite: Zeitleiste mit einer Markierung')
  await s.locator('#fragen .knopf').click()
  await s.locator('#frage textarea').waitFor({ timeout: 5000 })
  await s.locator('#frage textarea').fill('Gestern bin ich zum Bahnhof gegangen.')
  await s.locator('#frage .weiter').first().click()
  await s.locator('#frage .rueck').waitFor({ timeout: 5000 })
  pruefe(/Erwartung/.test(await s.locator('#frage .rueck').innerText()), 'offene Aufgabe zeigt die Erwartung')
  pruefe(/von 2/i.test(await s.locator('#frage .karte .fortschritt').innerText()), 'Fragenkarte mit Fortschritt „… von 2“')
  await s.screenshot({ path: join(out, '7-hoerseite.png') })
  pruefe(!sf.length, `Hörseite ohne Skriptfehler ${sf.join(' | ')}`)
  await s.close()
  const st = await (await ctx.request.get(`${A}/server/hoertext/stand?id=${id}`)).json()
  pruefe(Object.values(st.fragen ?? {}).reduce((n, x) => n + x.antworten, 0) >= 2, `Auswertung zählt die Antworten (${JSON.stringify(st).slice(0, 80)})`)
  // Zurück auf Vorschau: wieder gesperrt
  await p.locator('[data-hoertext-freigabe-zurueck]').click()
  await p.waitForTimeout(1500)
  pruefe((await fremd.request.get(`${url}/ton.mp3`)).status() === 403, 'Ton nach „Nur Vorschau“ wieder gesperrt')
  pruefe((await ctx.request.get(url)).status() === 200, 'Lehrkraft hört die Vorschau (angemeldet)')
  await p.locator('[data-hoertext-freigeben]').click()
  await p.waitForTimeout(1500)

  // Übersicht (16.12.2026): Schlagwörter, Sammlungen, Filterleiste, Hörprobe, Standleiste
  await api('schlagwoerter:setzen', [
    {
      id: `h:eigen:${id}`,
      fp: 'test',
      ki: [
        { art: 'thema', text: 'Bahnhof' },
        { art: 'sprachmittel', text: 'simple past' }
      ],
      eigene: [],
      entfernt: [],
      geaendert: new Date().toISOString()
    }
  ])
  await p.locator('[data-hoertext-fertig]').click()
  const kachel = p.locator(`[data-hoertext-zeile="eigen:${id}"]`)
  await kachel.waitFor({ timeout: 15000 })
  pruefe((await kachel.locator('[data-status-punkt="frei"]').count()) === 1, 'Kachel zeigt „frei“')
  pruefe(await kachel.getByText('2 Fragen').isVisible(), 'Kachel zeigt „2 Fragen“')
  pruefe((await kachel.locator('[data-stand-ton="ok"]').count()) === 1, 'Standleiste: vertont')
  pruefe((await kachel.locator('[data-hoerprobe]').count()) === 1, 'Kachel mit Hörprobe')
  await kachel.locator('[data-schlagwort="thema:bahnhof"]').waitFor({ timeout: 5000 })
  pruefe(true, 'Kachel zeigt KI-Schlagwort „Bahnhof“')
  pruefe((await kachel.locator('[data-schlagwort="textsorte:2 sprecher"]').count()) === 1, 'Schlagwort „2 Sprecher“ aus den Daten')
  pruefe((await p.locator('[data-filter-leiste] [data-filter-wert="thema:bahnhof"]').count()) === 1, 'Filterleiste führt „Bahnhof“')
  // Sammlungen
  await p.locator('[data-sammlung="ohneFragen"]').click()
  await p.waitForTimeout(300)
  pruefe((await kachel.count()) === 0, 'Sammlung „Ohne Fragen“ blendet ihn aus (2 Fragen)')
  await p.locator('[data-sammlung="frei"]').click()
  await kachel.waitFor({ timeout: 5000 })
  pruefe(true, 'Sammlung „Freigegeben“ zeigt ihn')
  await p.locator('[data-sammlung="alle"]').click()
  // Klick aufs Schlagwort filtert; ein zweites Thema ohne Treffer leert die Liste nicht (ODER), ein Fach schon (UND)
  await kachel.locator('[data-schlagwort="thema:bahnhof"]').click()
  await p.waitForTimeout(300)
  pruefe((await p.locator('[data-filter-wert="thema:bahnhof"][data-aktiv]').count()) === 1 && (await kachel.isVisible()), 'Schlagwort-Klick setzt den Filter')
  await p.screenshot({ path: join(out, '8-uebersicht.png') })
  await p.locator('[data-filter-zuruecksetzen]').click()
  await p.waitForTimeout(300)
  pruefe((await p.locator('[data-filter-wert][data-aktiv]').count()) === 0, 'Filter zurückgesetzt')
  // Schlagwörter bearbeiten: eigenes hinzufügen, KI-Schlagwort entfernen
  await kachel.locator('[data-hoertext-mehr]').click()
  await p.locator('[data-hoertext-schlagwoerter]').click()
  await p.locator('[data-schlagwort-fenster] [data-sw-ki="sprachmittel|simple past"] button').click()
  await p.locator('[data-sw-neu]').fill('Reise')
  await p.locator('[data-sw-hinzu]').click()
  await p.locator('[data-sw-speichern]').click()
  await kachel.locator('[data-schlagwort="thema:reise"]').waitFor({ timeout: 5000 })
  pruefe((await kachel.locator('[data-schlagwort="sprachmittel:simple past"]').count()) === 0, 'entferntes KI-Schlagwort verschwindet')
  const gespeichert = (await api('schlagwoerter:liste'))[`h:eigen:${id}`]
  pruefe(
    gespeichert?.eigene?.[0]?.text === 'Reise' && gespeichert.entfernt.includes('sprachmittel|simple past'),
    'eigenes und entferntes Schlagwort gespeichert'
  )
  // Papierkorb
  await kachel.locator('[data-hoertext-mehr]').click()
  await p.locator('[data-hoertext-loeschen]').click()
  await p.locator('[data-hoertext-loeschen-bestaetigen]').click()
  await p.waitForTimeout(1500)
  pruefe(Boolean((await api('hoertexte:eigener', id)).geloescht), 'im Papierkorb')
  pruefe((await kachel.count()) === 0, 'aus der Übersicht verschwunden')
  pruefe(!fehler.length, `keine Fehler auf der Seite ${fehler.join(' | ')}`)
} catch (e) {
  problems.push(String(e?.stack ?? e))
  console.log(e)
  for (const [i, seite] of ctx.pages().entries()) await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  if (id) await api('hoertexte:eigenen-korb', id, true).catch(() => undefined)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e)`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
