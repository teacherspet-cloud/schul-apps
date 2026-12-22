// Escape Room digital (Etappe 4, 17.12.2026): Freigabe mit Stufen, Schloss am Schülerblatt, Bremse, Tipps, Übersicht der Lehrkraft.
// Vorher: Server lokal mit KI-Attrappe („escape_hinweis"). Vorlage: ein erzeugter Escape Room als Worksheet-JSON
// (ESCAPE_BLATT, z. B. aus tests/e2e/escape-echt.mjs → blatt.json).
// Aufruf: node tests/e2e/server-escape.mjs <Ausgabeordner> [adresse] [admin] [passwort]
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { expertenmodus } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/server-escape')
const A = process.argv[3] ?? 'http://localhost:18443'
const admin = { benutzer: process.argv[4] ?? 't.kornahrens', passwort: process.argv[5] ?? 'test-notzugang-123' }
mkdirSync(out, { recursive: true })
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const KOPF = { 'x-schulapps-token': 'server' }
const KLASSE = `${process.env.ESCAPE_JAHRGANG ?? 10}e${Date.now() % 1000}`
const ws = JSON.parse(readFileSync(process.env.ESCAPE_BLATT ?? '', 'utf8'))
// Suchmodus: Blattreihenfolge ist gemischt – die Kette folgt kettenNr
const codes = ws.sheets[0].blocks
  .filter((b) => b.type === 'escape' && b.rolle === 'raetsel')
  .map((b, i) => ({ code: b.code, nr: b.kettenNr ?? i + 1 }))
  .sort((a, b) => a.nr - b.nr)
  .map((x) => x.code)
const ablenker = ws.sheets[0].blocks.filter((b) => b.type === 'escape' && b.rolle === 'ablenker').map((b) => b.code)
// Titel der Rätsel in Kettenreihenfolge (Quelltext-Prüfung: spätere Rätsel dürfen nirgends in der Antwort stehen)
const titel = ws.sheets[0].blocks
  .filter((b) => b.type === 'escape' && b.rolle === 'raetsel')
  .map((b, i) => ({ t: b.title, nr: b.kettenNr ?? i + 1 }))
  .sort((a, b) => a.nr - b.nr)
  .map((x) => x.t)
/**
 * Quelltext-Prüfung (18.12.2026, Wunsch der Lehrkraft: „nicht im Quellcode nachschauen"): die GESAMTE Antwort des Servers
 * auf Stufe k – nicht nur die sichtbare Seite – enthält keinen Code ab Rätsel k (Wortcodes als Wort, Zahlencodes als
 * „CODE …"), keinen Titel eines späteren Rätsels, kein Lösungsblatt und keinen Lehrkraftteil.
 */
const quelltextLeck = (roh, stufe) => {
  const funde = []
  // Stilangaben (Kommentare wie „Vorschau im Fenster") sind kein Inhalt
  roh = roh.replace(/<style[\s\S]*?<\/style>/g, '')
  const gross = roh.toUpperCase()
  codes.forEach((c, i) => {
    if (i + 1 < stufe) return
    if (/[A-ZÄÖÜ]/.test(c) && new RegExp(`(^|[^A-ZÄÖÜ])${c}([^A-ZÄÖÜ]|$)`).test(gross)) funde.push(`Wortcode ${c}`)
    if (gross.includes(`CODE ${c}`)) funde.push(`Kopf mit Code ${c}`)
  })
  titel.forEach((t, i) => {
    if (i + 1 > stufe && t && roh.includes(t)) funde.push(`Titel „${t}"`)
  })
  if (/"loesung"/.test(roh)) funde.push('Lösungsblatt')
  if (/data-escape-lehrkraft|Hinweise für die Lehrkraft|Codeübersicht/.test(roh)) funde.push('Lehrkraftteil')
  return funde
}

const browser = await chromium.launch({ channel: 'msedge' })
const zuLoeschen = []
const verwaltung = await browser.newContext()
const anmelden = (ctx, b, p) => ctx.request.post(`${A}/auth/lokal`, { form: { benutzer: b, passwort: p, ziel: '/' }, headers: { origin: A }, maxRedirects: 0 })
try {
  pruefe(codes.length >= 3 && codes.every(Boolean), `Vorlage: ${codes.length} Rätsel (${codes.join(' → ')})`)
  await anmelden(verwaltung, admin.benutzer, admin.passwort)
  const lehrer = await (
    await verwaltung.request.post(`${A}/server/verwaltung/testkonto`, { headers: KOPF, data: { rolle: 'lehrkraft', name: 'Lea Testlehrerin' } })
  ).json()
  zuLoeschen.push(lehrer.id)
  const liste = await (
    await verwaltung.request.post(`${A}/server/verwaltung/klassenliste`, { headers: KOPF, data: { klasse: KLASSE, namen: 'Mia Probe' } })
  ).json()
  const mia = liste.angelegt[0]
  const u0 = await (await verwaltung.request.get(`${A}/server/verwaltung/uebersicht`, { headers: KOPF })).json()
  for (const n of u0.nutzer ?? []) if (n.benutzer === mia.benutzer) zuLoeschen.push(n.id)

  // ---------- Lehrkraft: Escape Room ablegen und über die Oberfläche freigeben
  const lk = await browser.newContext({ viewport: { width: 1400, height: 950 } })
  await anmelden(lk, lehrer.benutzer, lehrer.passwort)
  await lk.request.post(`${A}/api`, {
    headers: KOPF,
    data: { channel: 'sheets:save', args: [{ id: 'escape-probe', name: 'Escape-Probe', stats: { sheetCount: 1 }, payload: ws }] }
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
  await p.locator(`[data-bibliothek-eintrag="Escape-Probe"]`).dblclick()
  await p.locator('[data-blatt-freigeben-knopf]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(2500)
  await p.locator('[data-blatt-freigeben-knopf]').click()
  await p.getByRole('dialog').getByPlaceholder('wählen …').click()
  await p.getByRole('option', { name: KLASSE }).click()
  await p.locator('[data-blatt-freigeben]').click()
  await p.waitForTimeout(4000)
  const fr = (await (await lk.request.get(`${A}/server/blaetter`, { headers: KOPF })).json()).blaetter[0]
  pruefe(Boolean(fr?.id), `Freigegeben (${fr?.titel})`)

  // ---------- Mia: nur das erste Rätsel kommt an, keine Codes, keine Hilfekarten
  const sm = await browser.newContext({ viewport: { width: 1024, height: 1366 }, hasTouch: true })
  await anmelden(sm, mia.benutzer, mia.passwort)
  await sm.request.post(`${A}/auth/passwort`, {
    form: { alt: mia.passwort, neu: 'NeuesPasswort-99', neu2: 'NeuesPasswort-99', ziel: '/s/' },
    headers: { origin: A },
    maxRedirects: 0
  })
  const holeRoh = async () => (await sm.request.get(`${A}/s/api/blatt?id=${fr.id}`, { headers: KOPF })).text()
  const holeBlatt = async () => JSON.parse(await holeRoh())
  const b1 = await holeBlatt()
  const roh1 = await holeRoh()
  writeFileSync(join(out, 'stufe1.json'), roh1)
  const leck1 = quelltextLeck(roh1, 1)
  pruefe(!leck1.length, `Quelltext auf Stufe 1 ohne spätere Codes, Titel, Lösung, Lehrkraftteil${leck1.length ? `: ${leck1.join(', ')}` : ''}`)
  const seiten = (h) => (h.match(/class="ws-page[ "]/g) ?? []).length
  pruefe(b1.escape?.stufe === 1 && b1.escape?.gesamt === codes.length, `Stand: Rätsel ${b1.escape?.stufe} von ${b1.escape?.gesamt}`)
  pruefe(!codes.some((c) => b1.html.includes(`CODE ${c}`)), 'Schülerblatt verrät keinen Code (keine späteren Rätselköpfe)')
  pruefe(!/Tipp- und Hilfekarten/.test(b1.html), 'Hilfekarten-Seite fehlt im Schülerblatt')
  if (ablenker.length)
    pruefe(
      !/data-escape-ablenker/.test(b1.html) && !ablenker.some((c) => b1.html.includes(`CODE ${c}`)),
      `Digital ohne Ablenkerseiten (${ablenker.length} im Blatt, das Schloss prüft)`
    )
  pruefe(!JSON.stringify(b1.escape).includes(codes[0]), 'Schloss-Angaben enthalten den Code nicht')
  console.log(`       Seiten in Stufe 1: ${seiten(b1.html)}`)

  const s = await sm.newPage()
  await s.goto(`${A}/s/b/${fr.id}`)
  await s.locator('[data-escape-schloss-app="1"]').waitFor({ timeout: 20000 })
  await s.locator('[data-escape-code]').fill('999')
  await s.locator('[data-escape-oeffnen]').click()
  await s.locator('[data-escape-meldung]').waitFor({ timeout: 10000 })
  pruefe(/Leider falsch/.test(await s.locator('[data-escape-meldung]').innerText()), 'Falscher Code: „Leider falsch", noch 2 Versuche')
  await s.screenshot({ path: join(out, '1-schloss-falsch.png') })
  // Wertetabelle als erstes Rätsel (18.12.2026): leere Zellen tragen ihre Stelle im Schlüssel – das Programm prüft sie,
  // also kommt ein KI-Hinweis (vorher nur Hilfekarten, weil Tabellen nicht prüfbar waren)
  const raetselFolge = ws.sheets[0].blocks
    .filter((b) => b.type === 'escape' && b.rolle === 'raetsel')
    .map((b, i) => ({ form: b.form, nr: b.kettenNr ?? i + 1 }))
    .sort((a, b) => a.nr - b.nr)
  if (raetselFolge[0]?.form === 'tabelle') {
    const tippAnfrage = s.waitForRequest((r) => r.url().includes('/escape/tipp'), { timeout: 20000 }).catch(() => null)
    await s.locator('[data-escape-tipp]').click()
    await s.locator('[data-escape-hinweis]').first().waitFor({ timeout: 20000 })
    const anfrage = await tippAnfrage
    const felder = JSON.parse(anfrage?.postData() ?? '{}').felder ?? []
    const zellen = felder.filter((f) => /\.zelle\.\d+\.\d+$/.test(f.bezug ?? ''))
    pruefe(zellen.length > 0, `Wertetabelle: ${zellen.length} Zellen mit Stelle im Schlüssel gemessen`)
    const art1 = await s.locator('[data-escape-hinweis]').first().getAttribute('data-escape-hinweis')
    pruefe(art1 === 'ki', `Wertetabelle: Programm prüft die Zellen, Hinweis von der KI statt Hilfekarte (${art1})`)
  }
  // ---------- Etappe 5: Legefläche – Domino per Antippen und Ziehen, herausnehmen, Lage bleibt gespeichert
  const mats = ws.sheets[0].blocks.filter((b) => b.type === 'escape' && b.rolle === 'material').map((b) => b.material)
  const dom = raetselFolge[0]?.form === 'domino' ? mats.find((m) => m.art === 'domino') : undefined
  if (dom) {
    await s.locator('[data-escape-legen]').click()
    await s.locator('[data-escape-vorrat]').waitFor({ timeout: 10000 })
    const ziehe = async (von, nach) => {
      const a = await s.locator(von).boundingBox()
      const b = await s.locator(nach).boundingBox()
      await s.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
      await s.mouse.down()
      await s.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 + 20, { steps: 4 })
      await s.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 })
      await s.mouse.up()
    }
    for (const [k, i] of dom.kette.entries()) {
      if (k === 1) await ziehe(`[data-escape-karte="${i}"]`, '[data-escape-kante="ende"]')
      else {
        await s.locator(`[data-escape-karte="${i}"]`).click()
        await s.locator('[data-escape-kante="ende"]').click()
      }
    }
    const abgelesen = async () => (await s.locator('[data-escape-abgelesen]').innerText()).replace(/\s+/g, '')
    pruefe((await abgelesen()) === codes[0], `Domino gelegt (Antippen + Ziehen): Buchstaben „${await abgelesen()}"`)
    await s.screenshot({ path: join(out, '1b-domino-gelegt.png') })
    const letzte = dom.kette.at(-1)
    await s.locator(`[data-escape-gelegt="${letzte}"]`).click()
    pruefe((await s.locator(`[data-escape-karte="${letzte}"]`).count()) === 1, 'Gelegte Karte antippen nimmt sie wieder heraus')
    // Vorne anlegen (freie Kante am Anfang) – rastet dort ein
    await ziehe(`[data-escape-karte="${letzte}"]`, '[data-escape-kante="anfang"]')
    pruefe((await s.locator('[data-escape-gelegt]').first().getAttribute('data-escape-gelegt')) === String(letzte), 'Karte rastet auch am Anfang der Kette ein')
    await ziehe(`[data-escape-gelegt="${letzte}"]`, '[data-escape-kante="ende"]')
    pruefe((await abgelesen()) === codes[0], 'Wieder ans Ende gezogen – Kette wie vorher')
    await s.getByRole('button', { name: 'Fertig – zum Schloss' }).click()
    await s.waitForTimeout(1200)
    await s.reload()
    await s.locator('[data-escape-schloss-app="1"]').waitFor({ timeout: 20000 })
    await s.locator('[data-escape-legen]').click()
    pruefe((await abgelesen()) === codes[0], 'Nach dem Neuladen liegt die Kette noch')
    await s.getByRole('button', { name: 'Fertig – zum Schloss' }).click()
  }
  // Code im Feld „Code dieses Rätsels" auf dem Blatt eintippen (18.12.2026) – Enter prüft wie die Schlossleiste
  const feld = s.locator('[data-escape-codefeld="1"] [data-escape-codeeingabe]')
  const feldDa = await feld.waitFor({ timeout: 10000 }).then(
    () => true,
    () => false
  )
  pruefe(feldDa, 'Eingabefeld liegt auf „Code dieses Rätsels" im Blatt')
  if (feldDa) {
    await feld.scrollIntoViewIfNeeded()
    await feld.click()
    // Der falsche Versuch von oben steht noch im gemeinsamen Feld
    await feld.fill('')
    await feld.pressSequentially(codes[0].toLowerCase())
    const farbe = await feld.evaluate((el) => getComputedStyle(el).color)
    pruefe(farbe !== 'rgb(255, 255, 255)', `Eingetippter Code ist lesbar (Schrift ${farbe})`)
    pruefe((await s.locator('[data-escape-code]').inputValue()) === codes[0], 'Blattfeld und Schlossleiste zeigen denselben Code')
    await s.screenshot({ path: join(out, '1b-codefeld.png') })
    await feld.press('Enter')
  } else {
    await s.locator('[data-escape-code]').fill(codes[0].toLowerCase())
    await s.locator('[data-escape-oeffnen]').click()
  }
  const offen2 = await s
    .locator('[data-escape-schloss-app="2"]')
    .waitFor({ timeout: 20000 })
    .then(
      () => true,
      () => false
    )
  pruefe(offen2, 'Richtiger Code (klein geschrieben) öffnet Rätsel 2, das Blatt lädt neu')
  const b2 = await holeBlatt()
  pruefe(
    b2.html.includes(`CODE ${codes[0]}`) && !b2.html.includes(`CODE ${codes[1]}`) && seiten(b2.html) > seiten(b1.html),
    'Blatt hat jetzt die Seiten von Rätsel 2, nicht mehr'
  )
  const leck2 = quelltextLeck(await holeRoh(), 2)
  pruefe(!leck2.length, `Quelltext auf Stufe 2 ohne spätere Codes, Titel, Lösung, Lehrkraftteil${leck2.length ? `: ${leck2.join(', ')}` : ''}`)
  const feld2 = await s
    .locator('[data-escape-codefeld="2"]')
    .waitFor({ timeout: 15000 })
    .then(
      () => true,
      () => false
    )
  pruefe(feld2 && (await s.locator('[data-escape-codefeld="1"]').count()) === 0, 'Eingabefeld wandert zum Rätsel 2')
  // Nach dem Öffnen rollt die Seite von selbst zum neuen Rätsel (Wunsch der Lehrkraft 22.12.2026)
  await s.waitForTimeout(1500)
  const lage2 = await s.evaluate(() => {
    // Das Blatt steht im iframe: Lage im Fenster = Lage des iframes + Lage darin × Zoom
    for (const f of document.querySelectorAll('iframe')) {
      const el = f.contentDocument?.querySelector('[data-escape-nr="2"]')
      if (!el) continue
      const rf = f.getBoundingClientRect()
      const zoom = f.offsetWidth ? rf.width / f.offsetWidth : 1
      return { oben: Math.round(rf.top + el.getBoundingClientRect().top * zoom), hoehe: window.innerHeight }
    }
    return null
  })
  pruefe(
    !!lage2 && lage2.oben >= -5 && lage2.oben < lage2.hoehe * 0.6,
    `Seite rollt zum Rätsel 2 (Oberkante ${lage2?.oben ?? '–'} px von ${lage2?.hoehe ?? '–'})`
  )
  // Einreichen vor dem letzten Schloss: das Lösungsblatt (alle Codes!) darf nicht mitkommen
  const abgabe = await sm.request.post(`${A}/s/api/blatt/abgeben`, { headers: KOPF, data: { id: fr.id, antworten: {}, felder: [] }, timeout: 120000 })
  const nachAbgabe = await holeRoh()
  pruefe(
    !/"loesung"/.test(nachAbgabe) && !quelltextLeck(nachAbgabe, 2).length,
    `Nach dem Einreichen (Status ${abgabe.status()}, genutzt ${JSON.parse(nachAbgabe).genutzt}) kein Lösungsblatt, keine späteren Codes`
  )
  await s.waitForTimeout(1500)
  await s.screenshot({ path: join(out, '2-raetsel2.png') })
  // Trio: Graph zu Term A ziehen, Situation antippen und Feld antippen
  const trio = mats[1]?.art === 'trio' ? mats[1] : null
  if (trio) {
    await s.locator('[data-escape-legen]').click()
    const g = trio.loesung[0].graph
    const a = await s.locator(`[data-escape-teil="g:${g}"]`).boundingBox()
    const b = await s.locator('[data-escape-feld="A|graph"]').boundingBox()
    await s.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await s.mouse.down()
    await s.mouse.move(a.x + 40, a.y + 40, { steps: 4 })
    await s.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 })
    await s.mouse.up()
    await s.locator(`[data-escape-teil="s:${trio.loesung[0].situation}"]`).click()
    await s.locator('[data-escape-feld="A|situation"]').click()
    const fA = s.locator('[data-escape-feld="A|graph"] [data-escape-teil]')
    pruefe((await fA.getAttribute('data-escape-teil')) === `g:${g}`, 'Trio: Graph eingerastet')
    pruefe(
      (await s.locator('[data-escape-feld="A|situation"] [data-escape-teil]').getAttribute('data-escape-teil')) === `s:${trio.loesung[0].situation}`,
      'Trio: Situation per Antippen zugeordnet'
    )
    pruefe((await s.locator('[data-escape-abgelesen]').innerText()).startsWith(g), 'Trio: Ziffer abgelesen')
    await s.screenshot({ path: join(out, '2b-trio.png') })
    await s.getByRole('button', { name: 'Fertig – zum Schloss' }).click()
  }

  // Tipp: das Programm prüft (leere/falsche Einträge), die KI formuliert (Attrappe) – oder eine Hilfekarte
  await s.locator('[data-escape-tipp]').click()
  await s.locator('[data-escape-hinweis]').first().waitFor({ timeout: 20000 })
  const art = await s.locator('[data-escape-hinweis]').first().getAttribute('data-escape-hinweis')
  pruefe(art === 'ki' || art === 'karte', `Tipp erscheint (${art})`)
  const tippText = await s.locator('[data-escape-hinweis]').first().innerText()
  // Nur Codes, die die Gruppe noch nicht hat („FAKTOR" ist gelöst – das Wort „Faktor" darf im Tipp stehen)
  pruefe(!codes.slice(1).some((c) => tippText.replace(/\s+/g, '').toUpperCase().includes(c)), `Tipp verrät keinen offenen Code: „${tippText.slice(0, 90)}"`)

  // Bremse: 3 falsche Codes → Pause, Hilfekarte dazu; auch der richtige Code zählt in der Pause nicht
  let r
  for (let i = 0; i < 3; i++) r = await (await sm.request.post(`${A}/s/api/blatt/escape/code`, { headers: KOPF, data: { id: fr.id, code: 'XYZ' } })).json()
  pruefe(r.pause === true && r.escape.sperreSekunden > 50, `Nach 3 Fehlern Pause (${r.escape.sperreSekunden} s)`)
  pruefe(
    r.escape.hinweise.some((h) => h.art === 'karte'),
    'Zur Pause kommt eine Hilfekarte'
  )
  const gesperrt = await (await sm.request.post(`${A}/s/api/blatt/escape/code`, { headers: KOPF, data: { id: fr.id, code: codes[1] } })).json()
  pruefe(gesperrt.ergebnis === 'gesperrt' && gesperrt.escape.stufe === 2, 'In der Pause zählt auch der richtige Code nicht')
  await s.reload()
  await s.locator('[data-escape-schloss-app="2"]').waitFor({ timeout: 20000 })
  pruefe(/Pause/.test(await s.locator('[data-escape-oeffnen]').innerText()), 'Knopf zeigt die Pause (Countdown)')
  await s.screenshot({ path: join(out, '3-pause.png') })

  // ---------- Lehrkraft: Stand am Schloss, ohne Zeiten
  const detail = await (await lk.request.get(`${A}/server/blaetter/${fr.id}`, { headers: KOPF })).json()
  const e = detail.abgaben.find((a) => a.name === 'Mia Probe')?.escape
  pruefe(
    e?.stufe === 2 && e.falsch === 4 && e.hinweise >= 2 && e.gesperrt,
    `Lehrkraft sieht Rätsel ${e?.stufe}, ${e?.falsch}× falsch, ${e?.hinweise} Tipps, Pause`
  )
  pruefe(!JSON.stringify(e ?? {}).match(/minute|zeit/i), 'Übersicht ohne Zeitangaben')
  await p.goto(`${A}/`)
  await p.waitForTimeout(1500)
  await p.locator('.app-leiste [aria-label="Freigegebene Blätter"]').click()
  await p.locator('[data-freigabe-oeffnen]').first().click()
  await p.locator('[data-freigabe-detail]').waitFor({ timeout: 15000 })
  const badge = await p
    .locator('[data-escape-stand="2"]')
    .waitFor({ timeout: 10000 })
    .then(
      () => true,
      () => false
    )
  pruefe(badge, 'Badge „Rätsel 2/…" in „Freigegebene Blätter"')
  await p.screenshot({ path: join(out, '4-lehrkraft.png') })
  await lk.request.post(`${A}/server/blaetter/${fr.id}/loeschen`, { headers: KOPF, data: {} })
} catch (e) {
  pruefe(false, `Ablauf abgebrochen – ${e.message.split('\n').slice(0, 8).join(' | ')}`)
  for (const [i, seite] of browser
    .contexts()
    .flatMap((c) => c.pages())
    .entries())
    await seite.screenshot({ path: join(out, `fehler-${i}.png`) }).catch(() => undefined)
} finally {
  for (const id of zuLoeschen) await verwaltung.request.post(`${A}/server/verwaltung/nutzer-loeschen`, { headers: KOPF, data: { id } }).catch(() => undefined)
  pruefe(true, `Konten samt Daten gelöscht (${zuLoeschen.length})`)
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):`)
  for (const x of problems) console.log(` - ${x}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
