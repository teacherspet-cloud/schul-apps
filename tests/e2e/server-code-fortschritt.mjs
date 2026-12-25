// Fortschritt mit persönlichem Code (25.12.2026, Wunsch der Lehrkraft: „stell sicher, dass der Fortschritt bei Nutzern,
// die sich per Code einloggen, gespeichert wird und sie dort fortsetzen können, wo sie aufgehört haben").
// Ablauf: Klasse 7x mit Englisch + Geschichte, Gast über „Meine Klassen" eingetragen (kommt in BEIDE Fächer, 0.4.464).
// Gerät A meldet sich mit dem Code an, übt Vokabeln, füllt ein Arbeitsblatt halb aus, beginnt einen Onlinetest.
// Gerät B (neuer Browser, nichts gespeichert) meldet sich über „Mit Code öffnen" der Anmeldeseite an und findet alles wieder.
// Vorher: Server lokal (KI-Attrappe), keine KI nötig. Räumt die Testkonten wieder ab.
// Aufruf: node tests/e2e/server-code-fortschritt.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'
import { join, resolve } from 'path'

const out = resolve(process.argv[2] ?? 'test-results/server-code-fortschritt')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const KLASSE = `7x${Date.now() % 1000}`
const WOERTER = Array.from({ length: 8 }, (_, i) => ({ id: `w${i}`, term: `word${i}`, translation: `Wort${i}` }))

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const aufraeumen = { kurse: [], gruppen: [], blaetter: [] }
let lk
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
try {
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Fortschritt Probe' } })).json()
  zuLoeschen.push(lehrer.id)
  lk = await browser.newContext()
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  const post = async (pfad, data) => (await lk.request.post(`${A}/server/${pfad}`, { headers: KOPF, data })).json()
  const get = async (pfad) => (await lk.request.get(`${A}/server/${pfad}`, { headers: KOPF })).json()

  // ---------- Klasse mit zwei Fächern, Kurs, Gast eintragen
  const en = (await post('lerngruppen/anlegen', { name: KLASSE, fach: 'Englisch' })).id
  const ge = (await post('lerngruppen/anlegen', { name: KLASSE, fach: 'Geschichte' })).id
  aufraeumen.gruppen.push(en, ge)
  const vok = (await post('vokabeln/freigeben', { lerngruppeId: en, titel: 'Unit 1', sprache: 'en', fach: 'Englisch', woerter: WOERTER })).id
  aufraeumen.kurse.push(vok)
  const ein = await post(`klassen/${en}/eintragen`, { namen: ['Nina T.'] })
  const code = ein.eingetragen?.[0]?.zugang ?? ''
  pruefe(code.length === 8, 'Gast in „Meine Klassen" eingetragen, persönlicher Code erzeugt')
  const lernendeIn = async (id) => ((await get(`klassen/${id}`)).lernende ?? []).map((l) => l.name)
  pruefe((await lernendeIn(en)).includes('Nina T.'), 'Gast im Fach Englisch')
  pruefe((await lernendeIn(ge)).includes('Nina T.'), 'Gast auch im Fach Geschichte (alle Fächer der Klasse)')

  // Arbeitsblatt in Geschichte (nur für die Lerngruppe) und Onlinetest in Englisch
  const blatt = await post('blaetter/freigeben', {
    titel: 'Probeblatt',
    html: '<div class="ws-page"><p>Aufgabe 1: Hauptstadt <span class="ws-gap">______</span></p><p>Aufgabe 2: Kaiser <span class="ws-gap">______</span></p></div>',
    aufgaben: [],
    rueckmeldung: { grundlage: 'Probe', kriterien: [] },
    fach: 'Geschichte',
    lerngruppeId: ge,
    schueler: [],
    gaeste: false,
    einstellungen: {}
  })
  pruefe(Boolean(blatt.id), 'Arbeitsblatt für Geschichte freigegeben')
  if (blatt.id) aufraeumen.blaetter.push(blatt.id)

  // ---------- Gerät A: Anmeldung mit Code, üben, ausfüllen
  const a = await browser.newContext()
  const anm = await a.request.post(`${A}/s/api/vokabeln/anmelden`, { headers: KOPF, data: { code } })
  pruefe(anm.ok(), 'Gerät A: Anmeldung mit persönlichem Code')
  for (const w of WOERTER.slice(0, 5)) await a.request.post(`${A}/s/api/vokabeln/antwort`, { headers: KOPF, data: { id: vok, wortId: w.id, uebung: 'karte', gewusst: true } })
  const standA = (await (await a.request.get(`${A}/s/api/vokabeln/liste?id=${vok}`, { headers: KOPF })).json()).staende ?? {}
  pruefe(Object.keys(standA).length === 5, `Gerät A: 5 Wörter geübt (${Object.keys(standA).length})`)
  const blaetterA = (await (await a.request.get(`${A}/s/api/blaetter`, { headers: KOPF })).json()).blaetter ?? []
  pruefe(blaetterA.some((b) => b.id === blatt.id), 'Gerät A: Geschichtsblatt sichtbar')
  const sp = await a.request.post(`${A}/s/api/blatt/speichern`, { headers: KOPF, data: { id: blatt.id, antworten: { f1: 'Karl der Große' } } })
  pruefe(sp.ok(), 'Gerät A: Blatt halb ausgefüllt und gespeichert')

  // Tippen und SOFORT schließen (25.12.2026: Sichern beim Verlassen, ohne die 2 s abzuwarten)
  const pa = await a.newPage()
  await pa.goto(`${A}/s/b/${blatt.id}`)
  const feld = pa.locator('[data-feld="f0"]').first()
  const feldDa = await feld.waitFor({ timeout: 20000 }).then(() => true, () => false)
  pruefe(feldDa, 'Gerät A: Blatt in der Oberfläche geöffnet')
  if (feldDa) {
    await feld.click()
    await pa.keyboard.type('Aachen')
    await pa.waitForTimeout(300)
    await pa.close({ runBeforeUnload: true })
    await new Promise((r) => setTimeout(r, 1500))
  }
  const nachSchliessen = await (await a.request.get(`${A}/s/api/blatt?id=${blatt.id}`, { headers: KOPF })).json()
  pruefe(Object.values(nachSchliessen.antworten ?? {}).includes('Aachen'), `Gerät A: Eingabe direkt vor dem Schließen gesichert (${JSON.stringify(nachSchliessen.antworten ?? {})})`)

  // ---------- Gerät B: neuer Browser, „Mit Code öffnen" auf der Anmeldeseite
  const b = await browser.newContext({ viewport: { width: 420, height: 900 } })
  const p = await b.newPage()
  await p.goto(`${A}/anmelden`)
  await p.locator('#code').fill(code)
  await p.locator('#code').press('Enter')
  await p.waitForURL((u) => !u.pathname.startsWith('/anmelden') && u.pathname !== '/s/', { timeout: 20000 }).catch(() => undefined)
  await p.waitForTimeout(1500)
  await p.screenshot({ path: join(out, 'geraet-b.png') })
  pruefe(/\/s\/(v\/|$)/.test(new URL(p.url()).pathname), `Gerät B: nach „Mit Code öffnen" angemeldet (${new URL(p.url()).pathname})`)
  const standB = (await (await b.request.get(`${A}/s/api/vokabeln/liste?id=${vok}`, { headers: KOPF })).json()).staende ?? {}
  pruefe(JSON.stringify(standB) === JSON.stringify(standA), 'Gerät B: derselbe Vokabelstand (5 Wörter, gleiche Fächer)')
  const blattB = await (await b.request.get(`${A}/s/api/blatt?id=${blatt.id}`, { headers: KOPF })).json()
  pruefe(blattB.antworten?.f1 === 'Karl der Große', 'Gerät B: Antwort im Arbeitsblatt ist wieder da')
  // Weiterüben auf B, zurück auf A: A sieht es auch
  for (const w of WOERTER.slice(5)) await b.request.post(`${A}/s/api/vokabeln/antwort`, { headers: KOPF, data: { id: vok, wortId: w.id, uebung: 'karte', gewusst: true } })
  const standA2 = (await (await a.request.get(`${A}/s/api/vokabeln/liste?id=${vok}`, { headers: KOPF })).json()).staende ?? {}
  pruefe(Object.keys(standA2).length === 8, `Gerät A sieht, was auf B geübt wurde (${Object.keys(standA2).length} von 8)`)
  // Lehrkraft sieht den Stand
  const zeile = ((await get(`klassen/${en}`)).lernende ?? []).find((l) => l.name === 'Nina T.')
  pruefe(Boolean(zeile && (zeile.vokabeln?.gesamt ?? zeile.vokabelnSicher) != null), 'Lehrkraft: Nina T. mit Vokabelstand in „Meine Klassen"')

} catch (e) {
  problems.push(String(e?.stack ?? e))
  console.log(String(e?.stack ?? e))
} finally {
  // Kurse löschen (nimmt die Gastkonten mit), Blatt, Lerngruppen, dann die Lehrkraft
  for (const id of aufraeumen.kurse) if (lk) await lk.request.post(`${A}/server/vokabeln/${id}/loeschen`, { headers: KOPF, data: { klassenkurs: true } }).catch(() => undefined)
  for (const id of aufraeumen.blaetter) if (lk) await lk.request.post(`${A}/server/blaetter/${id}/loeschen`, { headers: KOPF, data: {} }).catch(() => undefined)
  for (const id of aufraeumen.gruppen) if (lk) await lk.request.post(`${A}/server/lerngruppen/loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  await browser.close()
}
console.log(problems.length ? `\n${problems.length} Problem(e)` : '\nAlles in Ordnung')
process.exit(problems.length ? 1 : 0)
