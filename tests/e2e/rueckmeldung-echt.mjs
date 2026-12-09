// Praxislauf MIT ECHTER KI für „Korrigieren wie auf Papier" (09.12.2026, Etappen 1–5) – nur mit Zustimmung der Lehrkraft
// (Kontingent). Wegwerf-Profil mit KOPIE von settings.json, secrets.json und „Local State" (wie praxis-04-echt.mjs).
// Aufruf (vorher: npx electron-vite build): node tests/e2e/rueckmeldung-echt.mjs <Ausgabeordner> <handschrift.pdf>
//
// Prüft, was die Attrappe nicht prüfen kann: zeilenweise Abschrift der Handschrift, Markierungsarten und Kriterien der
// KI, Kommentare in der Zielsprache, Vorschläge statt fertiger Markierungen, Bewertung aus den Belegen. Ergebnisse in
// ergebnisse.json und Bildschirmfotos – selbst lesen, nicht nur ok/!! zählen.
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { basename, join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/rueckmeldung-echt')
const pdf = process.argv[3]
if (!pdf || !existsSync(pdf)) {
  console.log('Aufruf: node tests/e2e/rueckmeldung-echt.mjs <Ausgabeordner> <handschrift.pdf>')
  process.exit(2)
}
mkdirSync(out, { recursive: true })
const echt = join(process.env.APPDATA, 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-rm-echt-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
// Anbieter wählbar (RM_ECHT_ANBIETER=google|anthropic|openai) – nur in der Kopie; auf dem PC fehlt z. B. die Codex CLI
if (process.env.RM_ECHT_ANBIETER) {
  const s = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf-8'))
  s.ai.textProvider = process.env.RM_ECHT_ANBIETER
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(s))
  console.log(`   Anbieter: ${s.ai.textProvider} (${s.ai.textModels?.[s.ai.textProvider]})`)
}

const problems = []
const ergebnisse = {}
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1', SCHULAPPS_KI_ATTRAPPE: '' } })
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1100))
const sichtbar = (l) => l.filter({ visible: true }).first()
const rm = () => page.evaluate(() => window.__selftest.rmJetzt())
const warte = async (fn, arg, ms = 900000) => {
  if (typeof arg === 'number') [arg, ms] = [undefined, arg]
  const ende = Date.now() + ms
  while (Date.now() < ende) {
    const v = await page.evaluate(fn, arg)
    if (v) return v
    await page.waitForTimeout(2000)
  }
  return null
}
/** Fehler eines Hintergrund-Auftrags: Liste der Aufträge öffnen, Text und Bild festhalten */
const auftragsFehler = async (name) => {
  await sichtbar(page.locator('[data-auftraege]')).click()
  await page.waitForTimeout(800)
  await page.screenshot({ path: join(out, `${name}-fehler.png`) })
  const text = await page.evaluate(
    () => document.body.innerText.match(/[^\n]*(Fehler|fehlgeschlagen|nicht erstellt|Kontingent|Quota|429|503)[^\n]*(\n[^\n]*){0,3}/gi)?.join(' | ') ?? ''
  )
  ergebnisse[`${name}Fehler`] = text
  console.log(`   Fehler (${name}): ${text.slice(0, 600)}`)
  await page.keyboard.press('Escape')
}
const sichern = () => writeFileSync(join(out, 'ergebnisse.json'), JSON.stringify(ergebnisse, null, 2))

try {
  await warteAufOberflaeche(page)
  await page.click('[aria-label="Rückmeldung"]')
  await page.getByText('Woran soll Rückmeldung gegeben werden?', { exact: true }).waitFor({ timeout: 10000 })
  await sichtbar(page.locator('[data-rm-eigene]')).click()
  await sichtbar(page.getByLabel('Titel der Aufgabe')).fill('Writing a Film Review: Belfast')
  await sichtbar(page.locator('[data-rm-aufgaben]')).fill(
    'Englisch, Klasse 9. Write a film review of Belfast (Kenneth Branagh) for the film blog of your partner school. Summarise the plot briefly, describe at least two filmic devices and their effect, and give a clear recommendation. About 250 words.'
  )
  // Fach und Jahrgang einstellen (bei einer eingetippten Aufgabe erkennt die App sie nicht)
  await sichtbar(page.locator('[data-rm-fach-aendern]')).click()
  await page.waitForTimeout(400)
  const fachFeld = sichtbar(page.getByLabel('Fach', { exact: true }))
  await fachFeld.click()
  await fachFeld.fill('Englisch').catch(() => undefined)
  await sichtbar(page.getByRole('option', { name: 'Englisch', exact: true })).click()
  await sichtbar(page.getByLabel('Jahrgang', { exact: true })).click()
  await sichtbar(page.getByRole('option', { name: /^(Klasse )?9$/ })).click()
  await page.waitForTimeout(300)
  const k = sichtbar(page.locator('[data-rm-art-aendern]'))
  if ((await k.getAttribute('aria-expanded')) !== 'true') await k.click()
  for (const f of ['rand', 'tabelle']) {
    const box = sichtbar(page.locator(`[data-form="${f}"]`))
    if ((await box.getAttribute('data-checked')) === null && !(await box.isChecked().catch(() => false))) await box.click()
  }
  await page.waitForTimeout(500)
  // Bewertungstabelle von der KI entwerfen lassen
  const tabKi = sichtbar(page.locator('[data-rm-tabelle-ki]'))
  if (await tabKi.count()) {
    await tabKi.click()
    const tab = await warte(
      () =>
        window.__selftest.rmJetzt()?.tabelle?.kriterien?.length
          ? window.__selftest.rmJetzt().tabelle
          : document.querySelector('[data-auftraege]')?.textContent?.includes('Fehler')
            ? 'fehler'
            : null,
      300000
    ).then(async (x) => {
      if (x !== 'fehler') return x
      // Fehler des Auftrags festhalten
      await sichtbar(page.locator('[data-auftraege]')).click()
      await page.waitForTimeout(800)
      await page.screenshot({ path: join(out, 'tabelle-fehler.png') })
      ergebnisse.tabelleFehler = await page.locator('.mantine-Popover-dropdown, .mantine-Drawer-content, .mantine-Modal-content').filter({ visible: true }).first().innerText().catch(() => '')
      await page.keyboard.press('Escape')
      return null
    })
    ergebnisse.tabelle = tab?.kriterien?.map((x) => ({ bereich: x.bereich, kriterium: x.kriterium, punkte: x.punkte }))
    pruefe(Boolean(tab), `Bewertungstabelle der KI (${tab?.kriterien?.length ?? 0} Kriterien)`)
  } else pruefe(false, 'Knopf „Tabelle mit KI" nicht gefunden')
  sichern()
  await sichtbar(page.locator('[data-rm-weiter]')).click()
  await sichtbar(page.locator('[data-rm-eintippen]')).waitFor({ timeout: 10000 })

  const ablage = page.locator('.mantine-Dropzone-root', { hasText: 'Abgaben hierher ziehen' }).filter({ visible: true }).first()
  await ablage.locator('input[type=file]').setInputFiles([{ name: basename(pdf), buffer: readFileSync(pdf), mimeType: 'application/pdf' }])
  for (let i = 0; i < 100; i++) {
    const knopf = page.locator('.mantine-Modal-content').getByRole('button', { name: 'Hochladen', exact: true })
    if (await knopf.count()) await knopf.click().catch(() => undefined)
    if (await page.evaluate(() => (window.__selftest.rmJetzt()?.abgaben?.length ?? 0) > 0)) break
    await page.waitForTimeout(300)
  }
  const meta = (await rm())?.meta
  ergebnisse.meta = { fach: meta?.subjectId, jahrgang: meta?.grade, formen: meta?.formen, kommentarSprache: meta?.kommentarSprache }
  pruefe(meta?.subjectId === 'englisch', `Fach erkannt: ${meta?.subjectId} (Klasse ${meta?.grade})`)

  const start = Date.now()
  await sichtbar(page.locator('[data-rm-schreiben]')).click()
  const fehlerVorher = await page.evaluate(() => document.querySelector('[data-auftraege]')?.textContent ?? '')
  let a = await warte((vorher) => {
    const x = window.__selftest.rmJetzt()?.abgaben?.[0]
    if (x?.bogen) return x
    const jetzt = document.querySelector('[data-auftraege]')?.textContent ?? ''
    return jetzt !== vorher && /Fehler/.test(jetzt) && (jetzt.match(/(\d+) mit Fehler/)?.[1] ?? '0') !== (vorher.match(/(\d+) mit Fehler/)?.[1] ?? '0') ? 'fehler' : null
  }, fehlerVorher)
  if (a === 'fehler') {
    await auftragsFehler('bogen')
    a = null
  }
  console.log(`   (Bogen nach ${Math.round((Date.now() - start) / 1000)} s)`)
  pruefe(Boolean(a?.bogen), 'Der Bogen ist entstanden')
  if (!a?.bogen) throw new Error('kein Bogen')
  const zeilen = a.handschrift?.zeilen ?? []
  const rand = a.bogen.rand ?? []
  ergebnisse.abschrift = zeilen.map((z) => ({ seite: z.seite, y: z.y, gefunden: Boolean(z.k), woerter: z.woerter?.length ?? 0, text: z.text }))
  ergebnisse.rand = rand.map((r) => ({
    zitat: r.zitat,
    text: r.text,
    art: r.art,
    zeichen: r.zeichen,
    verbesserung: r.verbesserung,
    markierung: r.markierung,
    kriterium: r.kriterium,
    vorschlag: r.vorschlag,
    seite: r.seite,
    stellen: r.stellen?.length ?? 0
  }))
  ergebnisse.bogen = { staerken: a.bogen.staerken, schritte: a.bogen.schritte, kriterien: a.bogen.kriterien, schluss: a.bogen.schluss, einstufung: a.bogen.einstufung }
  sichern()

  pruefe(zeilen.length >= 10, `Zeilenweise Abschrift (${zeilen.length} Zeilen)`)
  const gefunden = zeilen.filter((z) => z.k).length
  pruefe(gefunden >= zeilen.length * 0.8, `Zeilen im Bild gefunden: ${gefunden} von ${zeilen.length}`)
  pruefe(!zeilen.some((z) => /Writing a Film Review|partner school film blog/i.test(z.text)), 'Gedruckte Aufgabe nicht in der Abschrift')
  // Namen (Befund 09.12.2026): Regisseur und Filmfiguren bleiben stehen; nie das Kürzel einer anderen Abgabe
  ergebnisse.pseudonyme = a.pseudonyme
  pruefe(!(a.pseudonyme ?? []).some((z) => /Branagh|Buddy|Kenneth/i.test(z.name)), `Personen des Films nicht als Namen ersetzt (${JSON.stringify(a.pseudonyme ?? [])})`)
  pruefe(!zeilen.some((z) => /\bS(?!1\b)\d+\b/.test(z.text)), 'Kein Kürzel einer anderen Abgabe in der Abschrift')
  const mitStelle = rand.filter((r) => r.stellen?.length)
  pruefe(rand.length >= 5, `Randkommentare: ${rand.length}`)
  pruefe(mitStelle.length >= rand.length * 0.7, `An der Handschrift verortet: ${mitStelle.length} von ${rand.length}`)
  pruefe(rand.every((r) => r.vorschlag), 'Alle Markierungen der KI sind Vorschläge')
  const arten = [...new Set(rand.map((r) => r.markierung ?? '(Standard)'))]
  pruefe(true, `Markierungsarten der KI: ${arten.join(', ')}`)
  const mitKriterium = rand.filter((r) => r.kriterium).length
  pruefe(!ergebnisse.tabelle || mitKriterium >= rand.length * 0.5, `Kommentare mit Kriterium: ${mitKriterium} von ${rand.length}`)
  // Zielsprache: Randkommentare englisch (Sek I, Vorgabe) – grob: keine typisch deutschen Wörter
  const deutsch = rand.filter((r) => /\b(und|nicht|der|die|das|ist|bitte|hier|Wort|Satz)\b/.test(r.text ?? ''))
  pruefe(deutsch.length <= 1, `Randkommentare in der Zielsprache (deutsch wirken: ${deutsch.map((r) => `„${r.text}"`).join(', ') || 'keine'})`)

  // Ansehen: Bogen aufklappen, Seiten fotografieren
  const zeile = page.locator('[data-rm-zeile]').filter({ visible: true }).first()
  if ((await zeile.getAttribute('data-rm-offen')) !== 'ja') await zeile.locator('[data-rm-aufklappen]').click()
  await zeile.locator('[data-rm-blatt]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(1500)
  const seiten = await zeile.locator('[data-rm-scan]').count()
  for (let s = 0; s < seiten; s++) {
    const el = zeile.locator('[data-rm-scan]').nth(s)
    await el.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)
    await el.screenshot({ path: join(out, `seite-${s + 1}.png`) })
  }

  // Etappe 3: Bewertung aus den Belegen vorschlagen
  const karte = zeile.locator('[data-rm-belege]')
  if (await karte.count()) {
    await karte.scrollIntoViewIfNeeded()
    await karte.locator('[data-rm-belege-auf]').click()
    await page.waitForTimeout(400)
    await karte.screenshot({ path: join(out, 'belege.png') })
    ergebnisse.belege = await karte.innerText()
    const vorher = JSON.stringify((await rm())?.abgaben?.[0]?.bogen?.tabelle ?? (await rm())?.abgaben?.[0]?.bogen?.kriterienStufen ?? null)
    await karte.locator('[data-rm-bewertung-neu]').click()
    const nachher = await warte(() => {
      const b = window.__selftest.rmJetzt()?.abgaben?.[0]?.bogen
      return b && !document.querySelector('[data-rm-stab-laeuft], [data-rm-bewertung-laeuft]') ? b : null
    }, 300000)
    await page.waitForTimeout(8000)
    const b2 = (await rm())?.abgaben?.[0]?.bogen
    ergebnisse.bewertungNeu = { tabelle: b2?.tabelle, einstufung: b2?.einstufung, kriterien: b2?.kriterien, randAnzahl: b2?.rand?.length }
    pruefe(Boolean(nachher) && (b2?.rand?.length ?? 0) === rand.length, 'Bewertung aus den Belegen: Randkommentare bleiben erhalten')
    void vorher
  } else pruefe(false, 'Karte „Belege" fehlt')
  sichern()
  await page.screenshot({ path: join(out, 'gesamt.png') })
} catch (e) {
  pruefe(false, `Abbruch – ${String(e.message).split('\n')[0]}`)
  await page.screenshot({ path: join(out, 'abbruch.png') }).catch(() => null)
} finally {
  sichern()
  await app.close().catch(() => null)
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`${problems.length} Problem(e):\n - ${problems.join('\n - ')}`)
  process.exit(1)
}
console.log('Alles in Ordnung.')
