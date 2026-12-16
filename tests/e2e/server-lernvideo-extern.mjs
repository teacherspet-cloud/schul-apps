// Lernvideos – Zuordnung, Freigabe, YouTube, Fragenkatalog, Weg zu den Lernenden (12.12.2026, abgestimmt mit der Lehrkraft).
//  - Freigabe je Video: vorher 403 für Lernende, die Lehrkraft (angemeldet) sieht die Seite.
//  - YouTube: Zwei-Klick (kein Rahmen vor dem Klick), danach youtube-nocookie mit Start/Ende; CSP erlaubt nur diesen Rahmen,
//    Referrer „strict-origin-when-cross-origin“ (sonst Fehler 153). Netzwerk zu YouTube wird im Test abgefangen.
//  - Fragenkatalog mit KI (Attrappe „lernvideo_fragenkatalog“): Zeitmarke + offene Aufgabe danach; offene Antwort → Erwartung.
//  - Zuordnung im Editor (Thema eigenes), Filter in der Liste; Lerngruppe zuweisen; /s/api/lernvideos für das Kind.
// Vorher: Server lokal mit KI-Attrappe. Aufruf: node tests/e2e/server-lernvideo-extern.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-lernvideo-extern')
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
const anmelden = (c, b, p) => c.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
const verwaltung = await browser.newContext()
const zuLoeschen = []
let lk
let vorher
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  // App „Lernvideos“ für alle freigeben ist nicht nötig: die Testlehrkraft nutzt nur Kanäle und Abspielseite; die Oberfläche prüft der Admin
  const neu = async (rolle, name) => {
    const k = await (await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle, name } })).json()
    zuLoeschen.push(k.id)
    return k
  }
  const lehrer = await neu('lehrkraft', 'Vera Video')
  const kind = await neu('schueler', 'Mia Muster')
  // App „Lernvideos“ für die Testlehrkraft: eigene Gruppe, danach Freigaben zurück
  vorher = (await (await verwaltung.request.get(`${A}/server/app-freigaben`, { headers: KOPF })).json()).gruppen
  await verwaltung.request.post(`${A}/server/app-freigaben`, {
    headers: KOPF,
    data: { gruppen: [...vorher, { id: 'lvtest', name: 'Lernvideo-Test', apps: ['lernvideos'], mitglieder: [lehrer.id] }] }
  })
  lk = await browser.newContext()
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  const api = async (channel, ...args) => {
    const r = await lk.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
    const j = JSON.parse((await r.text()).trim())
    if (!j.ok) throw new Error(`${channel}: ${j.error ?? j.fehler ?? JSON.stringify(j)}`)
    return j.value
  }
  const g = await (
    await lk.request.post(`${A}/server/lerngruppen/anlegen`, { headers: KOPF, data: { name: '7z', fach: 'Englisch', mitglieder: [kind.benutzer] } })
  ).json()
  pruefe(Boolean(g.id), 'Lerngruppe 7z mit einem Kind')

  const jetzt = new Date().toISOString()
  const basis = {
    art: 'link',
    lernziel: 'Simple past bilden',
    ziel: { fachId: 'englisch', fach: 'Englisch', jahrgang: 7 },
    stufe: 'standard',
    sprache: 'de',
    sprachNiveau: 'einfach',
    zielSekunden: 180,
    fragenAn: true,
    herkunft: 'eigen',
    freigabe: 'vorschau',
    erstellt: jetzt,
    geaendert: jetzt
  }
  // Video 1: YouTube, der Lerngruppe zugewiesen, Frage an Zeitmarke + offene Aufgabe danach
  const v1 = {
    ...basis,
    id: 'lvextern01',
    titel: 'Simple past auf YouTube',
    thema: 'Simple past',
    link: { url: 'https://www.youtube.com/watch?v=aVrK66h-wGI', start: '0:30', ende: '3:00', quelle: 'Kanal „Test“ · youtube.com/watch?v=aVrK66h-wGI' },
    gruppen: [{ id: g.id, name: '7z' }],
    zuordnungen: [{ art: 'form', text: 'Simple past', kennungen: ['en.verb.past_simple'], buch: 'Green Line 2', unit: 'Unit 1' }],
    fragen: [
      { id: 'f1', nachSzene: 0, frage: 'Welche Endung?', optionen: ['-ed', '-ing'], richtig: 0, zeit: 40 },
      {
        id: 'f2',
        nachSzene: 0,
        frage: 'Schreibe drei Sätze.',
        optionen: [],
        richtig: -1,
        art: 'offen',
        phase: 'nach',
        erklaerung: 'Drei Sätze im simple past.'
      }
    ]
  }
  // Video 2: nur über das Lehrplan-Thema (gleiches Fach, Jahrgang 7)
  const v2 = {
    ...basis,
    id: 'lvextern02',
    titel: 'Daily life',
    thema: 'Daily life',
    link: { url: 'https://example.org/video' },
    zuordnungen: [{ art: 'thema', name: 'Daily life', fachId: 'englisch', jahrgang: 7 }],
    fragen: []
  }
  // Video 3: anderes Thema in Jahrgang 9 – darf nicht erscheinen
  const v3 = {
    ...basis,
    id: 'lvextern03',
    titel: 'Klasse 9',
    thema: 'x',
    link: { url: 'https://example.org/v9' },
    freigabe: 'frei',
    zuordnungen: [{ art: 'thema', name: 'Daily life', fachId: 'englisch', jahrgang: 9 }],
    fragen: []
  }
  for (const v of [v1, v2, v3]) await api('lernvideos:speichern', v)
  const url1 = await api('lernvideos:adresse', v1.id)
  pruefe(/\/v\/[A-Za-z0-9_-]{16,}$/.test(String(url1)), `Adresse vergeben (${url1})`)

  const kc = await browser.newContext({ viewport: { width: 1100, height: 850 } })
  await anmelden(kc, kind.benutzer, kind.passwort)
  const listeKind = async () => (await (await kc.request.get(`${A}/s/api/lernvideos?fach=Englisch`)).json()).videos ?? []
  pruefe((await listeKind()).length === 0, 'vor der Freigabe: keine Videos für das Kind')
  pruefe((await kc.request.get(url1)).status() === 403, 'vor der Freigabe: Abspielseite für das Kind gesperrt (403)')
  pruefe((await lk.request.get(url1)).status() === 200, 'vor der Freigabe: Lehrkraft sieht die Seite')

  for (const v of [v1, v2]) await api('lernvideos:speichern', { ...v, freigabe: 'frei' })
  const l = await listeKind()
  pruefe(
    l.length === 2 && l[0].titel === v1.titel && l[0].zugewiesen && l[1].titel === 'Daily life' && !l[1].zugewiesen,
    `nach der Freigabe: zugewiesenes Video zuerst, Thema-Video dazu, Jahrgang 9 nicht (${l.map((x) => x.titel).join(', ')})`
  )
  pruefe(!JSON.stringify(l).includes('richtig') && !JSON.stringify(l).includes('lvextern'), 'Liste ohne Lösungen und interne Kennungen')

  // Abspielseite: Kopfzeilen und Daten
  const seite = await kc.request.get(url1)
  const csp = seite.headers()['content-security-policy'] ?? ''
  pruefe(csp.includes('frame-src https://www.youtube-nocookie.com') && !/script-src[^;]*youtube/.test(csp), 'CSP: nur der YouTube-Rahmen, kein fremdes Skript')
  pruefe(seite.headers()['referrer-policy'] === 'strict-origin-when-cross-origin', 'Referrer für YouTube (gegen Fehler 153)')
  const d = await (await kc.request.get(`${url1}/daten.json`)).json()
  pruefe(
    d.link?.youtube === 'aVrK66h-wGI' && d.link.start === 30 && d.link.ende === 180 && d.link.quelle.includes('Test'),
    'daten.json: YouTube-Kennung, Start/Ende, Quelle'
  )
  pruefe(
    d.fragen.length === 2 && d.fragen[0].zeit === 40 && d.fragen[1].optionen.length === 0 && !JSON.stringify(d).includes('Drei Sätze'),
    'daten.json: Zeitmarke, offene Aufgabe ohne Erwartung'
  )
  const offen = await (await kc.request.post(`${url1}/antwort`, { data: { frage: 'f2', wahl: -1 } })).json()
  pruefe(offen.erklaerung === 'Drei Sätze im simple past.', 'offene Aufgabe: Erwartung nach der Antwort')

  // Zwei-Klick im Browser (YouTube abgefangen)
  const s = await kc.newPage()
  const yt = []
  await s.route(/youtube/, (r) => (yt.push(r.request().url()), r.abort()))
  const sFehler = []
  s.on('pageerror', (e) => sFehler.push(e.message))
  await s.goto(url1)
  await s
    .locator('#yt-laden')
    .waitFor({ timeout: 10000 })
    .catch(async (e) => {
      console.log(sFehler, (await s.locator('body').innerHTML()).slice(0, 3000))
      throw e
    })
  pruefe((await s.locator('iframe').count()) === 0 && yt.length === 0, 'vor dem Klick: kein YouTube-Rahmen, keine Verbindung')
  pruefe((await s.locator('#quelle').innerText()).includes('Kanal „Test“'), 'Quelle unter dem Video')
  await s.screenshot({ path: join(out, '1-zustimmung.png') })
  await s.locator('#yt-laden').click()
  await s.locator('#folie iframe').waitFor({ timeout: 5000 })
  const src = await s.locator('#folie iframe').getAttribute('src')
  pruefe(
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/aVrK66h-wGI\?enablejsapi=1.*&start=30&end=180/.test(String(src)),
    `nach dem Klick: youtube-nocookie mit Start/Ende (${src})`
  )
  pruefe(await s.locator('#nachher button').isVisible(), 'Knopf „Aufgaben nach dem Video“')
  await s.locator('#nachher button').click()
  await s.locator('#frage textarea').waitFor({ timeout: 5000 })
  await s.locator('#frage textarea').fill('I played. I went. I saw.')
  await s.locator('#frage .weiter').first().click()
  await s.getByText('Erwartung: Drei Sätze').waitFor({ timeout: 5000 })
  pruefe(true, 'Abspielseite: offene Aufgabe mit Erwartung')
  await s.screenshot({ path: join(out, '2-offene-aufgabe.png') })
  pruefe(sFehler.length === 0, `keine Fehler auf der Abspielseite ${sFehler.join(' | ')}`)
  await s.close()

  // Editor (Admin-Oberfläche, eigener Bestand): Zuordnung, Katalog, Filter, Gruppen
  const ad = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  await anmelden(ad, admin.benutzer, admin.passwort)
  const p = await ad.newPage()
  const fehler = []
  p.on('pageerror', (e) => fehler.push(e.message))
  const adApi = async (channel, ...args) => {
    const r = await ad.request.post(`${A}/api`, { headers: KOPF, data: { channel, args } })
    return JSON.parse((await r.text()).trim()).value
  }
  await p.goto(A)
  await p.waitForTimeout(2500)
  const spaeter = p.getByRole('button', { name: 'Später einrichten' })
  if (await spaeter.isVisible().catch(() => false)) await spaeter.click()
  await expertenmodus(p)
  await p.locator('.app-leiste [aria-label="Lernvideos"]').first().click()
  await p.locator('[data-lernvideo-neu]').waitFor({ timeout: 30000 })
  await p.locator('[data-lernvideo-neu]').click()
  await p.locator('[data-lernvideo-neu-fenster] [data-lernvideo-neu-art="link"]').click()
  await p.locator('[data-lernvideo-editor]').waitFor({ timeout: 10000 })
  const eid = await p.locator('[data-lernvideo-editor]').getAttribute('data-lernvideo-editor')
  // Editor in Schritten (12.12.2026): Plan · Video · Fragen · Teilen
  const schritt = async (sid) => {
    await p.locator(`[data-schritt="${sid}"]`).click()
    await p.locator(`[data-schritt-editor="${sid}"]`).waitFor({ timeout: 5000 })
  }
  await schritt('video')
  await p.locator('[data-lernvideo-link]').fill('https://youtu.be/aVrK66h-wGI')
  await p.locator('[data-lernvideo-link-start]').waitFor({ timeout: 5000 })
  pruefe(true, 'YouTube erkannt: Start/Ende-Felder')
  // Titel und Quelle kommen beim Einfügen von selbst (12.12.2026)
  await p.getByText('Quelle: Testkanal').first().waitFor({ timeout: 10000 })
  pruefe((await p.locator('[data-lernvideo-link-quelle]').inputValue()).includes('Testkanal'), 'Titel und Quelle über oEmbed (Attrappe)')
  // Zuordnung: eigenes Thema (Schritt „Plan“)
  await schritt('plan')
  await p.locator('[data-zuordnung-neu]').click()
  await p.locator('[data-zuordnung-reiter]').first().waitFor({ timeout: 5000 })
  await p.locator('[data-zuordnung-reiter]').getByText('Thema (Lehrplan)').click()
  await p.locator('[data-zuordnung-eigenes]').fill('Mein Testthema')
  await p.locator('[data-zuordnung-uebernehmen]').click()
  await p.locator('[data-zuordnung="thema"]').waitFor({ timeout: 5000 })
  pruefe(true, 'Zuordnung „Thema“ übernommen')
  await schritt('fragen')
  // Transkript von selbst (12.12.2026): nach dem Einfügen des YouTube-Links (Attrappe: Untertitel)
  await p.locator('[data-reiter="transkript"]').click()
  const stand = p.locator('[data-lernvideo-transkript-stand="fertig"]')
  const transkriptDa = await stand.waitFor({ timeout: 20000 }).then(
    () => true,
    () => false
  )
  pruefe(transkriptDa && (await stand.innerText()).includes('Untertiteln'), 'Transkript von selbst geholt (aus den Untertiteln)')
  // Reiter „Transkript“: Absätze mit Zeitmarken; KI über die Voreinstellung
  const abs = await p.locator('[data-transkript-absaetze]').innerText()
  pruefe(abs.includes('Regelmäßige Verben') && abs.includes('0:40'), 'Transkript als Absätze mit Zeitmarken')
  await p.locator('[data-reiter="fragen"]').click()
  await p.locator('[data-katalog-vorlage="ausfuehrlich"]').click()
  await p.locator('[data-katalog-vorschlag]').first().waitFor({ timeout: 30000 })
  pruefe((await p.locator('[data-katalog-vorschlag]').count()) === 2, 'Katalog: zwei Vorschläge (während + danach)')
  await p.screenshot({ path: join(out, '3-katalog.png') })
  await p.locator('[data-katalog-uebernehmen]').click()
  await p.waitForTimeout(1500)
  const ev = await adApi('lernvideos:holen', eid)
  pruefe(
    ev?.fragen?.length === 2 &&
      ev.fragen[0].zeit === 2 &&
      ev.fragen[1].art === 'offen' &&
      ev.fragen[1].phase === 'nach' &&
      !ev.transkript &&
      ev.transkriptAuto?.quelle === 'untertitel' &&
      ev.fragenAn,
    `Katalog übernommen: Zeitmarke, offene Aufgabe danach; automatisches Transkript bleibt beim Dienst (${ev?.fragen
      ?.map((f) => f.zeit ?? f.phase)
      .join(', ')})`
  )
  // Speichern aus dem Editor überschreibt das automatische Transkript nicht
  await adApi('lernvideos:speichern', { ...ev, transkriptAuto: undefined, titel: ev.titel + ' ' })
  pruefe((await adApi('lernvideos:holen', eid))?.transkriptAuto?.status === 'fertig', 'Speichern lässt das automatische Transkript stehen')
  pruefe(ev?.zuordnungen?.[0]?.name === 'Mein Testthema' && ev.freigabe === 'vorschau', 'Zuordnung gespeichert, neues Video „nur Vorschau“')
  await p.screenshot({ path: join(out, '4-editor.png'), fullPage: true })
  // Liste: Filter nach Zuordnung
  await p.locator('[data-lernvideo-zurueck]').click()
  // Filterleiste (16.12.2026): Zuordnung als Gruppe „Zugeordnetes Thema“
  await p.locator('[data-filter-leiste] [data-filter-gruppe="zuth"]').getByText('Mein Testthema').click()
  await p.waitForTimeout(300)
  const zeilen = await p.locator('[data-lernvideo-zeile]').count()
  pruefe(zeilen === 1 && (await p.locator(`[data-lernvideo-zeile="${eid}"]`).isVisible()), `Filter „Mein Testthema“ zeigt nur dieses Video (${zeilen})`)
  pruefe(await p.locator(`[data-lernvideo-zeile="${eid}"] [data-status-punkt="vorschau"]`).isVisible(), 'Kachel: Statuspunkt „Vorschau“')
  await p.screenshot({ path: join(out, '5-liste-filter.png') })
  await adApi('lernvideos:korb', eid, true)
  pruefe(fehler.length === 0, `keine Fehler in der App ${fehler.join(' | ')}`)
  for (const v of [v1, v2, v3]) await api('lernvideos:korb', v.id, true).catch(() => undefined)
} catch (e) {
  console.error(e)
  problems.push(String(e))
} finally {
  if (vorher) await verwaltung.request.post(`${A}/server/app-freigaben`, { headers: KOPF, data: { gruppen: vorher } }).catch(() => undefined)
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
console.log(problems.length ? `\n${problems.length} Problem(e)` : '\nAlles in Ordnung.')
process.exit(problems.length ? 1 : 0)
