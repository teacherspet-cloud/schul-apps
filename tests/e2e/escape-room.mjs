// Wache (17.12.2026, Escape Room Etappe 1): Auswahl „Form des Materials" in Schritt 1 (Mathematik), Einstellkarte und
// Knopf „Escape Room erstellen"; im Editor beginnt jedes Rätsel auf einer neuen Seite, Überschriften „STARTRÄTSEL" /
// „CODE …" folgen der Kette, nichts ragt über den Rand; der Lösungsteil hat Hinweise und Codeübersicht.
// Ohne KI, im WEGWERF-Profil (vorher: npm run build). Die Bausteine kommen aus tests/escape.test.ts (ESCAPE_VORSCHAU=<ordner>).
// Aufruf: node tests/e2e/escape-room.mjs <Ausgabeordner> <bloecke.json> [bloecke2.json – Etappe 2, gezeichnet] [bloecke3.json – Suchmodus mit Ablenkerseiten]
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/escape-room')
const bloecke = JSON.parse(readFileSync(resolve(process.argv[3]), 'utf8'))
const bloecke2 = process.argv[4] ? JSON.parse(readFileSync(resolve(process.argv[4]), 'utf8')) : null
const bloecke3 = process.argv[5] ? JSON.parse(readFileSync(resolve(process.argv[5]), 'utf8')) : null
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-escape-'))
const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
page.on('pageerror', (e) => problems.push(`Fehler im Fenster: ${e.message}`))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 1050))
await warteAufOberflaeche(page)

try {
  await page.click('[aria-label="Arbeitsblatt"]')
  await page.waitForTimeout(600)
  // Schritt 1 mit Mathematik
  await page.evaluate(() => {
    const st = window.__selftest
    st.wsMitTafelbild()
    const ws = structuredClone(st.wsJetzt())
    ws.meta = { ...ws.meta, subjectId: 'mathematik', subjectLabel: 'Mathematik', grade: 10, topic: 'Exponentielles Wachstum', escape: undefined }
    st.setWorksheet(ws, 0)
  })
  await page.waitForTimeout(1200)
  pruefe((await page.locator('[data-escape-schalter]').count()) === 1, 'Schritt 1: Auswahl „Form des Materials" sichtbar (Mathematik)')
  pruefe((await page.locator('[data-escape-karte]').count()) === 0, 'ohne Wahl keine Escape-Einstellungen')
  await page.locator('[data-escape-schalter] label', { hasText: 'Escape Room' }).click()
  await page.waitForTimeout(600)
  pruefe((await page.locator('[data-escape-karte]').count()) === 1, 'Escape Room gewählt: Einstellkarte erscheint')
  pruefe((await page.locator('[data-escape-form]').count()) === 12, 'zwölf Rätselformen zur Wahl (zwei Reihen, mit Labyrinth, Kreuzzahl, Lochschablone)')
  // Umbau 17.12.2026: Schwierigkeit (5 Stufen), Ausgabe, Bild; Zeit und Aufgabenzahl ergeben sich aus den Rätseln
  pruefe((await page.locator('[data-escape-stufe] label').count()) === 5, 'fünf Schwierigkeitsstufen')
  pruefe(
    (await page.locator('[data-escape-ausgabe]').count()) === 1 && (await page.locator('[data-escape-bild]').count()) === 1,
    'Ausgabe (Umschläge/Suchmodus) und Bild-Schalter'
  )
  pruefe((await page.getByText('Bearbeitungszeit (Min.)').count()) === 0, 'kein Feld „Bearbeitungszeit" beim Escape Room')
  await page.locator('[data-escape-arbeitsform] label', { hasText: 'Einzelarbeit' }).click()
  await page.waitForTimeout(300)
  pruefe((await page.getByText('Gruppengröße').count()) === 0, 'Einzelarbeit: keine Gruppengröße')
  await page.locator('[data-escape-arbeitsform] label', { hasText: 'Gruppen' }).click()
  pruefe(
    (await page.locator('[data-escape-erstellen]').count()) === 1 && (await page.locator('[data-direkt-erstellen]').count()) === 0,
    'Knopf „Escape Room erstellen" statt Gliederung/Arbeitsblatt'
  )
  const reihe = await page.locator('[data-escape-reihe]').textContent()
  pruefe(/4\. Lückentext/.test(reihe ?? ''), `Reihenfolge endet mit einem Zahlenrätsel (${reihe})`)
  // Nur „Sortierrätsel" gewählt: seit 21.12.2026 ergibt jedes Rätsel einen Zahlencode – kein Abschlussrätsel kommt dazu
  for (const f of ['tabelle', 'fehler', 'luecken']) await page.locator(`[data-escape-form="${f}"] + label`).click()
  await page.waitForTimeout(300)
  pruefe(
    !/2\. Wertetabelle/.test((await page.locator('[data-escape-reihe]').textContent()) ?? ''),
    'nur Sortierrätsel: kein zusätzliches Zahlenrätsel (alle Codes sind Zahlen)'
  )
  await page.locator('[data-escape-karte]').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(out, 'schritt1.png') })
  const gemerkt = await page.evaluate(() => window.__selftest.wsJetzt().meta.escape)
  pruefe(Array.isArray(gemerkt?.formen) && gemerkt.formen.join() === 'sortieren', `Einstellung im Blatt gespeichert (${JSON.stringify(gemerkt)})`)
  // Zurück auf „Arbeitsblatt"
  await page.locator('[data-escape-schalter] label', { hasText: 'Arbeitsblatt' }).click()
  await page.waitForTimeout(400)
  pruefe(
    (await page.locator('[data-escape-karte]').count()) === 0 && (await page.evaluate(() => window.__selftest.wsJetzt().meta.escape)) === undefined,
    'zurück auf „Arbeitsblatt" entfernt die Einstellung'
  )

  // Editor mit der Mappe
  await page.evaluate((bl) => {
    const st = window.__selftest
    const ws = structuredClone(st.wsJetzt())
    ws.meta = { ...ws.meta, escape: { formen: ['tabelle', 'fehler', 'sortieren', 'luecken'], geschichte: '', gruppe: '2–4' }, boardPlan: false }
    delete ws.meta.board
    ws.sheets = [{ ...ws.sheets[0], blocks: bl }]
    st.setWorksheet(ws, 2)
  }, bloecke)
  await page.waitForTimeout(3000)
  const befund = await page.evaluate(() => {
    const seiten = Array.from(document.querySelectorAll('.ws-editor-pages .ws-page'))
    const seiteVon = (el) => seiten.indexOf(el.closest('.ws-page'))
    const koepfe = Array.from(document.querySelectorAll('.ws-editor-pages [data-escape="raetsel"]')).filter((e) => !e.classList.contains('ws-continued'))
    const schloesser = Array.from(document.querySelectorAll('.ws-editor-pages [data-escape-schloss]'))
    const ueber = Array.from(document.querySelectorAll('.ws-editor-pages .ws-escape')).map((d) => {
      const s = d.closest('.ws-page')
      const r = s.getBoundingClientRect()
      return Math.round(d.getBoundingClientRect().bottom - (r.bottom - parseFloat(getComputedStyle(s).paddingBottom)))
    })
    return {
      seiten: seiten.length,
      kopfSeiten: koepfe.map(seiteVon),
      schlossSeiten: schloesser.map(seiteVon),
      marken: koepfe.map((k) => k.querySelector('.ws-escape-marke')?.textContent?.trim()),
      ueber
    }
  })
  console.log(JSON.stringify(befund))
  pruefe(befund.kopfSeiten.length === 4, `vier Rätsel im Editor (${befund.kopfSeiten.length})`)
  pruefe(
    befund.kopfSeiten.every((s, i) => i === 0 || s > befund.schlossSeiten[i - 1]),
    `jedes Rätsel beginnt nach dem Schloss des vorigen auf einer neuen Seite (Köpfe ${befund.kopfSeiten}, Schlösser ${befund.schlossSeiten})`
  )
  pruefe(
    befund.marken[0] === 'STARTRÄTSEL' && befund.marken.slice(1).every((m) => /^CODE \S+$/.test(m ?? '')),
    `Überschriften der Kette (${befund.marken.join(' | ')})`
  )
  pruefe(
    befund.ueber.every((u) => u <= 1),
    `nichts ragt über den Rand (${befund.ueber.join(', ')})`
  )
  pruefe((await page.locator('text=/statt \\d+ Seiten?/').count()) === 0, 'kein Seitenzahl-Hinweis „… statt … Seiten" (neue Seite je Rätsel ist gewollt)')
  await page.screenshot({ path: join(out, 'editor.png') })
  await page.locator('.ws-editor-pages [data-escape="raetsel"]').nth(1).scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(out, 'editor-raetsel2.png') })
  const loesung = await page.evaluate(() => window.__selftest.printHtmlAuswahl({ keyOnly: true }))
  const blatt = await page.evaluate(() => window.__selftest.printHtmlAuswahl({}))
  pruefe(/Hinweise für die Lehrkraft/.test(loesung) && /Umschlag-Aufschrift/.test(loesung), 'Lösungsteil: Hinweise und Codeübersicht')
  pruefe(!/Hinweise für die Lehrkraft/.test(blatt) && /Tipp- und Hilfekarten/.test(blatt), 'Schülerblatt: ohne Lehrkraftteil, mit Hilfekarten')
  if (bloecke2) {
    // Etappe 2: gezeichnetes Material im Editor – Karten, Graphen, Bilder; nichts ragt über den Rand
    await page.evaluate((bl) => {
      const st = window.__selftest
      const ws = structuredClone(st.wsJetzt())
      ws.meta = { ...ws.meta, escape: { formen: ['domino', 'trio', 'ausmal', 'punkte', 'verteilt'], geschichte: '', gruppe: '3–4' } }
      ws.sheets = [{ ...ws.sheets[0], blocks: bl }]
      st.setWorksheet(ws, 2)
    }, bloecke2)
    await page.waitForTimeout(3500)
    const b2 = await page.evaluate(() => {
      const seiten = Array.from(document.querySelectorAll('.ws-editor-pages .ws-page'))
      const ueber = Array.from(document.querySelectorAll('.ws-editor-pages .ws-escape-reihe, .ws-editor-pages .ws-escape-ausmal')).map((d) => {
        const s = d.closest('.ws-page')
        const r = s.getBoundingClientRect()
        return Math.round(d.getBoundingClientRect().bottom - (r.bottom - parseFloat(getComputedStyle(s).paddingBottom)))
      })
      const bilder = Array.from(document.querySelectorAll('.ws-editor-pages img.ws-escape-bild'))
      return {
        seiten: seiten.length,
        domino: document.querySelectorAll('.ws-editor-pages [data-escape-domino]').length,
        info: document.querySelectorAll('.ws-editor-pages [data-escape-info]').length,
        bilder: bilder.length,
        geladen: bilder.every((b) => b.complete && b.naturalWidth > 0),
        ueber
      }
    })
    console.log(JSON.stringify(b2))
    pruefe(b2.domino === 7 && b2.info === 4, `Dominokarten und Infokarten im Editor (${b2.domino}, ${b2.info})`)
    pruefe(b2.bilder === 4 + 1 + 3 && b2.geladen, `Graphen, Ausmalbild und Punktefelder als Bilder geladen (${b2.bilder})`)
    pruefe(
      b2.ueber.every((u) => u <= 1),
      `kein Material ragt über den Rand (${b2.ueber.join(', ')})`
    )
    for (const [i, name] of [
      [0, 'domino'],
      [1, 'trio']
    ]) {
      await page.locator('.ws-editor-pages [data-escape="material"]').nth(i).scrollIntoViewIfNeeded()
      await page.screenshot({ path: join(out, `etappe2-${name}.png`) })
    }
  }
  if (bloecke3) {
    // Suchmodus (18.12.2026): Ablenkerseiten je auf eigener Seite, Kopf wie ein Rätsel, nichts ragt über den Rand
    await page.evaluate((bl) => {
      const st = window.__selftest
      const ws = structuredClone(st.wsJetzt())
      ws.meta = { ...ws.meta, escape: { formen: ['tabelle', 'labyrinth', 'lochschablone', 'kreuzzahl'], geschichte: '', gruppe: '2–4', ausgabe: 'suche' } }
      ws.sheets = [{ ...ws.sheets[0], blocks: bl }]
      st.setWorksheet(ws, 2)
    }, bloecke3)
    await page.waitForTimeout(3500)
    const b3 = await page.evaluate(() => {
      const seiten = Array.from(document.querySelectorAll('.ws-editor-pages .ws-page'))
      const seiteVon = (el) => seiten.indexOf(el.closest('.ws-page'))
      const koepfe = Array.from(document.querySelectorAll('.ws-editor-pages [data-escape="raetsel"], .ws-editor-pages [data-escape="ablenker"]')).filter(
        (e) => !e.classList.contains('ws-continued')
      )
      const ueber = Array.from(document.querySelectorAll('.ws-editor-pages .ws-escape')).map((d) => {
        const s = d.closest('.ws-page')
        const r = s.getBoundingClientRect()
        return Math.round(d.getBoundingClientRect().bottom - (r.bottom - parseFloat(getComputedStyle(s).paddingBottom)))
      })
      return {
        ablenker: document.querySelectorAll('.ws-editor-pages [data-escape="ablenker"]').length,
        kopfSeiten: koepfe.map(seiteVon),
        marken: koepfe.map((k) => k.querySelector('.ws-escape-marke')?.textContent?.trim()),
        ueber
      }
    })
    console.log(JSON.stringify(b3))
    pruefe(b3.ablenker === 3, `drei Ablenkerseiten im Editor (${b3.ablenker})`)
    pruefe(new Set(b3.kopfSeiten).size === b3.kopfSeiten.length, `jede Rätsel- und Ablenkerseite beginnt auf einer eigenen Seite (${b3.kopfSeiten})`)
    pruefe(b3.marken[0] === 'START' && b3.marken.slice(1).every((m) => /^CODE \S+$/.test(m ?? '')), `Köpfe: START, dann nur CODE … (${b3.marken.join(' | ')})`)
    pruefe(
      b3.ueber.every((u) => u <= 1),
      `nichts ragt über den Rand (${b3.ueber.join(', ')})`
    )
    await page.locator('.ws-editor-pages [data-escape="ablenker"]').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(out, 'suche-ablenker.png') })
  }
} catch (e) {
  problems.push(String(e?.stack ?? e))
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
if (problems.length) {
  console.log(`\nFEHLER (${problems.length}):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
