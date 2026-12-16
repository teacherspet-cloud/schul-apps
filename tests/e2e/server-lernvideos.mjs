// Lernvideo-App (Etappe 2, 10.12.2026): Erklärfilm anlegen (Vorschläge aus dem Jahrgang), KI-Drehbuch, Prüfung und
// Freigabe, Vertonen, Adresse für Lernende, Abspielseite mit Kontrollfrage (Lösung prüft der Server), Stand,
// Basis-Fassung, Papierkorb (Adresse spielt weiter) und Wiederherstellen.
// Etappe 3: Sprecher-Avatar (HeyGen) und Anschauungsclip (Gemini Omni) über die Attrappe {"video":{"laeufe":1}}:
// Kostenschätzung auf dem Knopf, Statusabfrage bis fertig, Abspielseite mit Avatar in der Ecke und Clip in der Folie.
// Eigener Upload-Weg (10.12.2026): 60-MB-Datei (über der alten 45-MB-Grenze) über die Oberfläche, Vorschau direkt vom
// Server, Bereichsanfragen, Ablehnungen (ohne App-Kopfzeile, falsches Format, fremde Kennung).
// NotebookLM-Rückweg (10.12.2026): „In NotebookLM erstellen“ kopiert + öffnet, der verbundene Download-Ordner (hier
// nachgebildet) liefert das fertige Video, die App lädt es selbst hoch; Ziehen einer Datei auf die Karte „Videodatei“.
// Server lokal mit KI-/TTS-Attrappe: {"tts":{...},"antworten":{"lernvideo_drehbuch":{...}}} in SCHULAPPS_KI_ATTRAPPE.
// Aufruf: node tests/e2e/server-lernvideos.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync, rmSync } from 'fs'
import { randomBytes } from 'crypto'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-lernvideos')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const N = Date.now() % 100000

const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } })
const api = async (channel, ...args) => {
  const r = await ctx.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
  const j = JSON.parse((await r.text()).trim())
  if (!j.ok) throw new Error(`${channel}: ${j.error ?? j.fehler ?? JSON.stringify(j)}`)
  return j.value
}
let googleDa = true
try {
  await ctx.request.post(`${A}/auth/lokal`, {
    form: { benutzer: admin.benutzer, passwort: admin.passwort, ziel: '/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  // Etappe 3: Schlüssel nur als Platzhalter (die Attrappe ruft keinen Anbieter); am Ende wieder entfernt
  await api('secrets:set', 'heygen', 'attrappe')
  googleDa = await api('secrets:has', 'google')
  if (!googleDa) await api('secrets:set', 'google', 'attrappe')
  const p = await ctx.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message))
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Lernvideos"]').first().click()
  await p.locator('[data-lernvideo-neu]').waitFor({ timeout: 20000 })
  await p.locator('[data-lernvideo-neu]').click()
  pruefe((await p.locator('[data-lernvideo-neu-fenster] [data-lernvideo-neu-art]').count()) === 4, 'Neu: vier große Kacheln')
  await p.screenshot({ path: join(out, '0-neu.png') })
  await p.locator('[data-lernvideo-neu-fenster] [data-lernvideo-neu-art="erklaerfilm"]').click()
  // Editor in Schritten (12.12.2026): Plan · Video · Fragen · Teilen
  const schritt = async (sid) => {
    await p.locator(`[data-schritt="${sid}"]`).click()
    await p.locator(`[data-schritt-editor="${sid}"]`).waitFor({ timeout: 5000 })
  }
  const ed = p.locator('[data-lernvideo-editor]')
  await ed.waitFor({ timeout: 10000 })
  const id = await ed.getAttribute('data-lernvideo-editor')

  // Zielgruppe: Englisch, Klasse 6 → Deutsch mit englischen Beispielen, 2:30 min
  await p.locator('input[data-lernvideo-fach]').click()
  await p.getByRole('option', { name: 'Englisch', exact: true }).first().click()
  await p.locator('input[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 6', exact: true }).click()
  await p.waitForTimeout(300)
  pruefe(
    (await p.locator('input[data-lernvideo-laenge]').inputValue()) === '2:30',
    `Länge nach Richtwert Kl. 6: ${await p.locator('input[data-lernvideo-laenge]').inputValue()}`
  )
  const sprache = await p.locator('[data-lernvideo-sprache] input:checked').getAttribute('value')
  pruefe(sprache === 'de', `Sprache der Erklärung Kl. 6: ${sprache}`)
  await p.locator('input[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 10', exact: true }).click()
  await p.waitForTimeout(300)
  pruefe((await p.locator('[data-lernvideo-sprache] input:checked').getAttribute('value')) === 'ziel', 'Kl. 10: in der Zielsprache')
  pruefe((await p.locator('input[data-lernvideo-laenge]').inputValue()) === '4:30', 'Kl. 10: 4:30 min')
  await p.locator('input[data-lernvideo-jahrgang]').click()
  await p.getByRole('option', { name: 'Klasse 6', exact: true }).click()
  await p.locator('input[data-lernvideo-thema]').fill(`simple past ${N}`)
  await p.waitForTimeout(300)
  pruefe((await p.locator('[data-schritt="plan"]').getAttribute('data-schritt-fertig')) !== null, 'Haken an „Plan“ nach Thema und Fach')
  await p.screenshot({ path: join(out, '0b-plan.png'), fullPage: true })
  await p.locator('[data-schritt-weiter]').click()
  await p.locator('[data-schritt-editor="video"]').waitFor({ timeout: 5000 })

  // KI-Drehbuch (Attrappe) über die Auftragsleiste
  await p.locator('[data-lernvideo-ki]').click()
  await p.locator('[data-lernvideo-szene="0"]').waitFor({ timeout: 30000 })
  const szenen = await p.locator('[data-lernvideo-szene]').count()
  pruefe(szenen === 4, `Drehbuch mit ${szenen} Folien`)
  pruefe(await p.locator('[data-lernvideo-vertonen]').isDisabled(), 'Vertonen erst nach der Prüfung')
  await p.screenshot({ path: join(out, '1-drehbuch.png'), fullPage: true })
  await p.locator('[data-lernvideo-frei]').check()
  await p.locator('[data-lernvideo-vertonen]').click()
  await p.locator('[data-lernvideo-vorschau] audio').waitFor({ timeout: 30000 })
  pruefe(true, 'vertont – Vorschau mit Ton')
  // Sprechtext ändern → Hinweis „neu vertonen"
  const st = p.locator('textarea[data-lernvideo-sprechtext="3"]')
  await st.fill((await st.inputValue()) + ' Super!')
  pruefe(await p.locator('[data-lernvideo-ton-veraltet]').isVisible(), 'Hinweis: Sprechtext nach dem Vertonen geändert')
  await p.locator('[data-lernvideo-frei]').check()
  await p.locator('[data-lernvideo-vertonen]').click()
  await p.locator('[data-lernvideo-ton-veraltet]').waitFor({ state: 'detached', timeout: 30000 })
  pruefe((await p.locator('[data-schritt="video"]').getAttribute('data-schritt-fertig')) !== null, 'Haken an „Video“ nach dem Vertonen')
  await schritt('fragen')
  pruefe((await p.locator('[data-lernvideo-frage]').count()) === 1, 'eine Kontrollfrage übernommen')
  pruefe((await p.locator('[data-zeitleiste-marke]').count()) === 1, 'Erklärfilm: Frage als Markierung am Folienende')
  await p.screenshot({ path: join(out, '2c-fragen.png') })
  await schritt('video')

  // Etappe 3
  await p.locator('[data-lernvideo-avatar-waehlen]').click()
  await p.locator('[data-lernvideo-avatar="probe-avatar-1"]').click()
  const avKnopf = p.locator('[data-lernvideo-avatar-starten]')
  const avText = await avKnopf.innerText()
  pruefe(/Kostenpflichtig erzeugen – ca\. \d+,\d\d €/.test(avText), `Kostenschätzung auf dem Knopf: ${avText}`)
  await avKnopf.click()
  await p.locator('[data-lernvideo-sprecher="fertig"]').waitFor({ timeout: 40000 })
  pruefe(true, 'Sprecher-Avatar fertig (Statusabfrage)')
  await p.locator('[data-lernvideo-sprecher-video]').waitFor({ timeout: 15000 })
  pruefe(true, 'Vorschau zeigt den Avatar vor der Folie')
  await p.locator('[data-lernvideo-clip-knopf]').nth(1).click()
  pruefe((await p.locator('textarea[data-lernvideo-clip-prompt]').inputValue()).includes('No text'), 'Clip: Vorschlag aus der Folie')
  pruefe(/ca\. \d+,\d\d €/.test(await p.locator('[data-lernvideo-clip-erzeugen]').innerText()), 'Clip: Kostenschätzung auf dem Knopf')
  await p.locator('[data-lernvideo-clip-erzeugen]').click()
  await p.locator('[data-lernvideo-clip-weg]').first().waitFor({ timeout: 30000 })
  pruefe((await p.locator('[data-lernvideo-clip-knopf]').nth(1).innerText()).includes('Clip (6 s)'), 'Clip an Folie 2')
  // Ein verspätetes Speichern des Editors darf Avatar und Clip nicht überschreiben
  await p.locator('input[data-lernvideo-titel]').fill(`Simple past ${N}`)
  await p.waitForTimeout(1500)
  const gespeichert = await api('lernvideos:holen', id)
  pruefe(gespeichert?.sprecher?.status === 'fertig' && gespeichert?.drehbuch?.[1]?.clip?.sekunden === 6, 'Avatar und Clip bleiben nach dem Speichern erhalten')
  await p.screenshot({ path: join(out, '1b-avatar-clip.png'), fullPage: true })

  // Adresse für Lernende: entsteht beim Öffnen des Schritts „Teilen“ von selbst
  await schritt('teilen')
  await p.locator('[data-lernvideo-url]').waitFor({ timeout: 10000 })
  const url = (await p.locator('[data-lernvideo-url]').innerText()).trim()
  pruefe(/\/v\/[A-Za-z0-9_-]{16,}$/.test(url), `Adresse: ${url}`)
  await p.waitForTimeout(1200) // Speichern abwarten
  await p.screenshot({ path: join(out, '2-editor.png'), fullPage: true })

  // Abspielseite ohne Anmeldung (eigener Kontext)
  const fremd = await browser.newContext({ viewport: { width: 1100, height: 800 } })
  // Freigabe je Video (12.12.2026): vorher nur die Lehrkraft selbst
  pruefe((await fremd.request.get(url)).status() === 403, 'vor der Freigabe: Lernende sehen „noch nicht freigegeben“ (403)')
  pruefe((await fremd.request.get(`${url}/daten.json`)).status() === 403, 'vor der Freigabe: daten.json gesperrt')
  pruefe((await ctx.request.get(url)).status() === 200, 'vor der Freigabe: die Lehrkraft (angemeldet) sieht die Abspielseite')
  pruefe((await p.locator('[data-lernvideo-freigabe-stand]').getAttribute('data-lernvideo-freigabe-stand')) === 'vorschau', 'Editor: „Nur Vorschau“')
  await p.locator('[data-lernvideo-freigeben]').click()
  await p.waitForTimeout(1500)
  pruefe((await api('lernvideos:holen', id)).freigabe === 'frei', 'freigegeben und gespeichert')
  pruefe((await p.locator('[data-schritt="teilen"]').getAttribute('data-schritt-fertig')) !== null, 'Haken an „Teilen“')
  await p.locator('[data-lernvideo-orte] li, [data-lernvideo-orte] p').first().waitFor({ timeout: 8000 })
  pruefe(
    (await p.locator('[data-lernvideo-orte]').innerText()).includes('Adresse und QR-Code'),
    `Wo es erscheint: ${(await p.locator('[data-lernvideo-orte]').innerText()).replace(/\s+/g, ' ')}`
  )
  await p.screenshot({ path: join(out, '2b-teilen.png'), fullPage: true })
  const s = await fremd.newPage()
  const sFehler = []
  s.on('pageerror', (e) => sFehler.push(e.message))
  const daten = await (await fremd.request.get(`${url}/daten.json`)).text()
  pruefe(!daten.includes('"richtig"') && !daten.includes('Lerngruppe') && daten.includes('zeitmarken'), 'daten.json ohne Lösung und Zielgruppe')
  pruefe(
    daten.includes('"sprecher":true') && daten.includes('"clip":true') && !daten.includes('-s.mp4') && !daten.includes('No text'),
    'daten.json: Avatar und Clip als Merkmal, ohne Dateinamen und Prompt'
  )
  const spr = await fremd.request.get(`${url}/sprecher`, { headers: { range: 'bytes=0-' } })
  pruefe(spr.status() === 206 && spr.headers()['content-type'] === 'video/mp4', `Avatar wird gestreamt (${spr.status()})`)
  const clipAntwort = await fremd.request.get(`${url}/clip/1`)
  const clip0 = await fremd.request.get(`${url}/clip/0`)
  pruefe(clipAntwort.status() === 200 && clip0.status() === 410, `Clip nur an Folie 2 (${clipAntwort.status()}/${clip0.status()})`)
  await s.goto(url)
  await s.locator('#folie h2').waitFor({ timeout: 10000 })
  pruefe((await s.locator('#folie h2').innerText()).includes('Simple past'), 'Abspielseite zeigt die erste Folie')
  pruefe(await s.locator('#sprecher').isVisible(), 'Abspielseite: Avatar in der Ecke')
  pruefe(await s.locator('#sprecherwahl').isVisible(), 'Abspielseite: Avatar ausblendbar')
  // Hinter die erste Folie springen → Frage erscheint (Video hält an)
  const bereit = await s.evaluate(
    () =>
      new Promise((ok) => {
        const a = document.getElementById('ton')
        const los = () => {
          a.currentTime = 0.1
          a.dispatchEvent(new Event('timeupdate'))
          setTimeout(() => {
            a.currentTime = 6
            a.dispatchEvent(new Event('timeupdate'))
            ok(a.readyState)
          }, 300)
        }
        if (a.readyState >= 1) los()
        else {
          a.addEventListener('loadedmetadata', los, { once: true })
          a.load()
          setTimeout(() => ok(-1), 8000)
        }
      })
  )
  pruefe(bereit >= 1, `Ton der Abspielseite geladen (readyState ${bereit})`)
  await s.locator('#frage:not([hidden])').waitFor({ timeout: 10000 })
  pruefe((await s.locator('.frage-text').innerText()).includes('Endung'), 'Kontrollfrage erscheint nach der Folie')
  await s.screenshot({ path: join(out, '3-frage.png') })
  await s.getByRole('button', { name: '-ed' }).click()
  await s.locator('.rueck').waitFor({ timeout: 10000 })
  pruefe((await s.locator('.rueck').innerText()).startsWith('Richtig'), 'Antwort vom Server geprüft: richtig')
  pruefe(sFehler.length === 0, `Abspielseite ohne Skriptfehler ${sFehler.join(' | ')}`)
  const stand = await (await ctx.request.get(`${A}/server/lernvideo/stand`)).json()
  const fr = Object.values(stand[id]?.fragen ?? {})[0]
  pruefe(fr?.antworten === 1 && fr?.richtig === 1, `Stand für die Lehrkraft: ${JSON.stringify(fr)}`)

  // Übersicht, Basis-Fassung
  await p.locator('[data-lernvideo-zurueck]').click()
  await p.locator(`[data-lernvideo-zeile="${id}"]`).waitFor({ timeout: 10000 })
  pruefe((await p.locator(`[data-lernvideo-zeile="${id}"]`).innerText()).toLowerCase().includes('mit avatar'), 'Liste: Stand „Mit Avatar"')
  await p.locator(`[data-lernvideo-zeile="${id}"] [data-lernvideo-mehr]`).click()
  await p.locator('[data-lernvideo-fassung="basis"]').click()
  await p.locator('[data-lernvideo-editor]').waitFor({ timeout: 10000 })
  pruefe(await p.getByText('Basis-Fassung', { exact: true }).isVisible(), 'Basis-Fassung geöffnet')
  await p.locator('[data-lernvideo-szene="0"]').waitFor({ timeout: 30000 })
  pruefe(true, 'Basis-Fassung: Drehbuch von der KI neu geschrieben')
  await schritt('plan')
  pruefe((await p.locator('input[data-lernvideo-thema]').inputValue()) === `simple past ${N}`, 'Basis-Fassung: Thema übernommen')
  pruefe((await p.locator('input[data-lernvideo-jahrgang]').inputValue()) === 'Klasse 6', 'Basis-Fassung: Jahrgang übernommen')
  await p.screenshot({ path: join(out, '3b-basis.png'), fullPage: true })
  pruefe((await p.locator('[data-lernvideo-url]').count()) === 0, 'Basis-Fassung hat eine eigene (noch keine) Adresse')
  await p.waitForTimeout(1000)
  await p.locator('[data-lernvideo-zurueck]').click()

  // Löschen: Warnung wegen Adresse, Papierkorb, Adresse spielt weiter, Wiederherstellen
  await p.locator(`[data-lernvideo-zeile="${id}"] [data-lernvideo-mehr]`).click()
  await p.locator('[data-lernvideo-loeschen]').click()
  pruefe(await p.locator('[data-lernvideo-loeschen-warnung]').isVisible(), 'Warnung: Adresse für Lernende')
  await p.locator('[data-lernvideo-loeschen-bestaetigen]').click()
  await p.locator(`[data-lernvideo-zeile="${id}"]`).waitFor({ state: 'detached', timeout: 10000 })
  pruefe((await fremd.request.get(`${url}/daten.json`)).status() === 200, 'im Papierkorb: Adresse spielt weiter')
  await p.locator('[data-lernvideo-korb]').click()
  await p.locator(`[data-lernvideo-zeile="${id}"] [data-lernvideo-wiederherstellen]`).click()
  await p.waitForTimeout(800)
  await p.locator('[data-lernvideo-korb]').click()
  pruefe(await p.locator(`[data-lernvideo-zeile="${id}"]`).isVisible(), 'wiederhergestellt')
  await p.screenshot({ path: join(out, '4-liste.png') })
  const v = await api('lernvideos:holen', id)
  pruefe(!v.geloescht && v.ton && v.url === url, 'Video samt Ton und Adresse zurück')

  // Eigener Upload-Weg: eigene Datei mit 60 MB (über der alten Grenze von 45 MB)
  const gross = join(out, 'gross.mp4')
  writeFileSync(gross, randomBytes(60 * 1024 * 1024))
  await p.locator('[data-lernvideo-neu]').click()
  await p.locator('[data-lernvideo-neu-fenster] [data-lernvideo-neu-art="datei"]').click()
  await p.locator('[data-lernvideo-editor]').waitFor({ timeout: 10000 })
  const did = await p.locator('[data-lernvideo-editor]').getAttribute('data-lernvideo-editor')
  await schritt('video')
  pruefe((await p.locator('[data-lernvideo-ablage]').innerText()).includes('500 MB'), 'Ablage nennt 500 MB')
  const wahl = p.waitForEvent('filechooser')
  await p.locator('[data-lernvideo-hochladen]').click()
  await (await wahl).setFiles(gross)
  await p.getByText('Video übernommen').waitFor({ timeout: 120000 })
  await p.waitForTimeout(1200)
  const dv = await api('lernvideos:holen', did)
  pruefe(dv?.datei?.bytes === 60 * 1024 * 1024 && dv.datei.fileName === `${did}.mp4`, `60 MB hochgeladen und gespeichert (${dv?.datei?.bytes})`)
  const vsrc = await p.locator('[data-lernvideo-video]').getAttribute('src')
  pruefe(String(vsrc).startsWith('/server/lernvideo/medien/'), `Vorschau spielt direkt vom Server (${vsrc})`)
  const teil = await ctx.request.get(`${A}/server/lernvideo/medien/${did}.mp4`, { headers: { range: 'bytes=0-99' } })
  pruefe(teil.status() === 206 && (await teil.body()).length === 100, `Vorschau mit Bereichsanfrage (${teil.status()})`)
  const ohneKopf = await ctx.request.post(`${A}/server/lernvideo/upload?id=${did}&mime=video/mp4`, { data: Buffer.from('x') })
  pruefe(ohneKopf.status() === 403, `Upload ohne App-Kopfzeile abgelehnt (${ohneKopf.status()})`)
  const falsch = await ctx.request.post(`${A}/server/lernvideo/upload?id=${did}&mime=image/png`, { headers: KOPF, data: Buffer.from('x') })
  pruefe(falsch.status() === 415, `falsches Format abgelehnt (${falsch.status()})`)
  const boese = await ctx.request.post(`${A}/server/lernvideo/upload?id=..%2F..%2Fx&mime=video/mp4`, { headers: KOPF, data: Buffer.from('x') })
  pruefe(boese.status() === 400, `ungültige Kennung abgelehnt (${boese.status()})`)
  const fremdAbruf = await fremd.request.get(`${A}/server/lernvideo/medien/${did}.mp4`)
  pruefe(fremdAbruf.status() === 401, `Vorschau-Datei nur angemeldet (${fremdAbruf.status()})`)
  await api('lernvideos:korb', did, true)
  rmSync(gross, { force: true })

  // NotebookLM: Download-Ordner nachbilden (File System Access API), neuer Tab wird nur gezählt
  await p.evaluate(() => {
    const w = window
    w.__geoeffnet = []
    w.open = (u) => (w.__geoeffnet.push(String(u)), null)
    w.__ordnerDateien = []
    w.showDirectoryPicker = async () => ({
      name: 'Downloads',
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      values: async function* () {
        for (const f of w.__ordnerDateien) yield { kind: 'file', name: f.name, getFile: async () => f }
      }
    })
  })
  await p.locator('[data-lernvideo-zurueck]').click()
  await p.locator('[data-lernvideo-neu]').click()
  await p.locator('[data-lernvideo-neu-fenster] [data-lernvideo-neu-art="notebooklm"]').click()
  await p.locator('[data-lernvideo-editor]').waitFor({ timeout: 10000 })
  const nid = await p.locator('[data-lernvideo-editor]').getAttribute('data-lernvideo-editor')
  await schritt('video')
  await p.locator('[data-lernvideo-nlm-ordner]').click()
  await p.getByText('Ordner „Downloads" verbunden').first().waitFor({ timeout: 5000 })
  await p.locator('[data-lernvideo-nlm-erstellen]').click()
  await p.locator('[data-lernvideo-nlm-wartet]').waitFor({ timeout: 5000 })
  pruefe(
    (await p.evaluate(() => window.__geoeffnet)).some((u) => u.includes('notebooklm.google.com')),
    'NotebookLM in neuem Tab geöffnet'
  )
  await p.screenshot({ path: join(out, '5-notebooklm-wartet.png') })
  await p.evaluate(() => {
    window.__ordnerDateien.push(new File([new Uint8Array(3000)], 'alt.mp4', { type: 'video/mp4', lastModified: Date.now() - 3_600_000 }))
    window.__ordnerDateien.push(new File([new Uint8Array(2 * 1024 * 1024)], 'Lernvideo NotebookLM.mp4', { type: 'video/mp4' }))
  })
  await p.getByText('Video übernommen: Lernvideo NotebookLM.mp4').waitFor({ timeout: 30000 })
  await p.waitForTimeout(1200)
  pruefe(!(await p.locator('[data-lernvideo-nlm-wartet]').isVisible()), 'Warten beendet nach Übernahme')
  const nv = await api('lernvideos:holen', nid)
  pruefe(nv?.datei?.bytes === 2 * 1024 * 1024 && nv.herkunft === 'notebooklm', `Video aus dem Download-Ordner hochgeladen (${nv?.datei?.bytes})`)
  // Ziehen auf die Karte „Videodatei“
  await p.evaluate(() => {
    const dt = new DataTransfer()
    dt.items.add(new File([new Uint8Array(1024 * 1024)], 'gezogen.webm', { type: 'video/webm' }))
    const ziel = document.querySelector('[data-lernvideo-ablage]')
    ziel.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
    ziel.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
  })
  await p.getByText('Video übernommen: gezogen.webm').waitFor({ timeout: 30000 })
  await p.waitForTimeout(1200)
  // Mehrere Dateien je Thema (12.12.2026): die gezogene Datei wird Teil 2, der erste bleibt
  const gv = await api('lernvideos:holen', nid)
  pruefe(
    gv?.teile?.length === 2 &&
      gv.teile[0].fileName === `${nid}.mp4` &&
      /^[A-Za-z0-9_-]+-t[a-z0-9]+\.webm$/.test(gv.teile[1].fileName) &&
      gv.datei.fileName === `${nid}.mp4`,
    `gezogene Datei als Teil 2 (${gv?.teile?.map((t) => t.fileName).join(', ')})`
  )
  pruefe(gv.teile[1].titel === 'gezogen', `Titel aus dem Dateinamen (${gv.teile[1].titel})`)
  // Zwei weitere auf einmal über den Knopf
  const d3 = join(out, 'regel.mp4')
  const d4 = join(out, 'uebung.mp4')
  writeFileSync(d3, randomBytes(300 * 1024))
  writeFileSync(d4, randomBytes(200 * 1024))
  pruefe((await p.locator('[data-lernvideo-hochladen]').innerText()).includes('Weiteren Teil'), 'Knopf „Weiteren Teil hinzufügen“')
  const wahl2 = p.waitForEvent('filechooser')
  await p.locator('[data-lernvideo-hochladen]').click()
  await (await wahl2).setFiles([d3, d4])
  await p.getByText('2 Videos übernommen').waitFor({ timeout: 60000 })
  await p.waitForTimeout(1200)
  pruefe((await p.locator('[data-lernvideo-teil]').count()) === 4, 'vier Teile in der Liste')
  pruefe((await p.locator('[data-lernvideo-vorschau-teile] button').count()) === 4, 'Vorschau mit vier Teil-Knöpfen')
  await p.locator('[data-lernvideo-teil="0"] [data-lernvideo-teil-titel]').fill('Einstieg')
  // Teil 2 (gezogen) entfernen – die Datei verschwindet am Server
  const weg = (await api('lernvideos:holen', nid)).teile[1].fileName
  p.once('dialog', (d) => d.accept())
  await p.locator('[data-lernvideo-teil="1"] [data-lernvideo-teil-mehr]').click()
  await p.locator('[data-lernvideo-teil-entfernen]').click()
  await p.waitForTimeout(1500)
  const mv = await api('lernvideos:holen', nid)
  pruefe(
    mv.teile.length === 3 && mv.teile.map((t) => t.titel).join('|') === 'Einstieg|regel|uebung',
    `Teile nach dem Entfernen (${mv.teile.map((t) => t.titel).join('|')})`
  )
  const wegAbruf = await ctx.request.get(`${A}/server/lernvideo/medien/${weg}`)
  pruefe(wegAbruf.status() === 404, `Datei des entfernten Teils gelöscht (${wegAbruf.status()})`)
  // Transkript von selbst (12.12.2026): eigene Dateien → Gemini (Attrappe), ein Abschnitt je Teil
  await schritt('fragen')
  await p
    .locator('[data-lernvideo-transkript-stand="fertig"]')
    .waitFor({ timeout: 20000 })
    .catch(() => undefined)
  const mt = (await api('lernvideos:holen', nid)).transkriptAuto
  pruefe(
    mt?.status === 'fertig' && mt.quelle === 'ki' && (mt.text.match(/=== Teil/g) ?? []).length === 3,
    `Transkript der Dateien von selbst (${mt?.status}, ${mt?.quelle})`
  )
  // Abspielseite: Teile als Knöpfe, Teil 3 einzeln abrufbar
  await schritt('teilen')
  await p.locator('[data-lernvideo-url]').waitFor({ timeout: 10000 })
  const nurl = (await p.locator('[data-lernvideo-url]').innerText()).trim()
  await p.locator('[data-lernvideo-freigeben]').click()
  await p.waitForTimeout(1500)
  const nd = await (await fremd.request.get(`${nurl}/daten.json`)).json()
  pruefe(
    nd.teile?.length === 3 && nd.teile[2].titel === 'uebung' && !JSON.stringify(nd).includes('.mp4'),
    `daten.json nennt die Teile ohne Dateinamen (${nd.teile?.length})`
  )
  const t3 = await fremd.request.get(`${nurl}/video/2`, { headers: { range: 'bytes=0-9' } })
  pruefe(t3.status() === 206 && (await t3.body()).length === 10, `Teil 3 gestreamt (${t3.status()})`)
  pruefe((await fremd.request.get(`${nurl}/video/7`)).status() === 410, 'fehlender Teil: 410')
  const s2 = await fremd.newPage()
  await s2.goto(nurl)
  await s2.locator('#teile button').first().waitFor({ timeout: 10000 })
  pruefe(
    (await s2.locator('#teile button').allInnerTexts()).join('|') === '1. Einstieg|2. regel|3. uebung',
    `Abspielseite zeigt die Teile (${(await s2.locator('#teile button').allInnerTexts()).join('|')})`
  )
  await s2.locator('#teile button').nth(1).click()
  pruefe(String(await s2.locator('#video').getAttribute('src')).endsWith('/video/1'), 'Knopf wechselt den Teil')
  pruefe(!(await s2.locator('#folie').isVisible()), 'keine leere Folie über dem Video')
  await s2.screenshot({ path: join(out, '7-teile-abspielseite.png') })
  await s2.close()
  rmSync(d3, { force: true })
  rmSync(d4, { force: true })
  await p.screenshot({ path: join(out, '6-notebooklm-fertig.png') })
  await api('lernvideos:korb', nid, true)
  pruefe(fehler.length === 0, `keine Fehler auf der Seite ${fehler.join(' | ')}`)
  await fremd.close()
} catch (e) {
  console.error(e)
  problems.push(String(e))
} finally {
  await api('secrets:set', 'heygen', '').catch(() => undefined)
  if (!googleDa) await api('secrets:set', 'google', '').catch(() => undefined)
  await browser.close()
}
console.log(problems.length ? `\n${problems.length} Problem(e)` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
