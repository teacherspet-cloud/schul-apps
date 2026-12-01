// Wache (30.11.2026, Befund der Lehrkraft): Das Lehrkraftblatt eines Diktats lief im Editor unten über den bedruckbaren
// Bereich (Baustein war nicht teilbar), und die Überschrift versprach „/ = Pause, fett = Zielwörter", obwohl der Text
// keine Pausen hatte und der Editor den Rohtext ohne Fettung zeigt. Ohne KI, im WEGWERF-Profil (vorher: npm run build).
// Aufruf: node tests/e2e/diktat-editor.mjs <Ausgabeordner>
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/diktat-editor')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-diktat-editor-'))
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
  await page.evaluate(() => {
    const st = window.__selftest
    st.wsMitTafelbild()
    const ws = structuredClone(st.wsJetzt())
    ws.meta.boardPlan = false
    delete ws.meta.board
    const satz = 'Am Nachmittag zog über dem Wald ein schweres Gewitter auf, und die Kinder liefen schnell zur alten Hütte am Bach.'
    const text = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => satz).join(' ')).join('\n\n')
    ws.sheets[0].blocks.push({
      id: 'diktat-1',
      type: 'diktat',
      title: 'Diktat: Gewitter im Wald',
      form: 'klassisch',
      text,
      phaenomene: ['Groß- und Kleinschreibung'],
      zielwoerter: ['Nachmittag', 'Gewitter', 'Hütte'],
      kommasDiktiert: false,
      zaehlart: 'isb',
      sechsAbProzent: 10
    })
    st.setWorksheet(ws)
  })
  await page.waitForTimeout(2500)

  const befund = await page.evaluate(() => {
    const ed = document.querySelector('[data-diktat-editor]')
    const vorlese = ed?.querySelector('[data-diktat-vorlesen]')
    const info = ed?.querySelector('[data-diktat-info]')
    // Das Schülerblatt im Editor: kein Diktat-Kasten, der über den bedruckbaren Bereich ragt
    const ueber = Array.from(document.querySelectorAll('.ws-editor-pages .ws-page:not(.ws-diktat-seite) .ws-diktat')).map((d) => {
      const s = d.closest('.ws-page')
      const r = s.getBoundingClientRect()
      return Math.round(d.getBoundingClientRect().bottom - (r.bottom - parseFloat(getComputedStyle(s).paddingBottom)))
    })
    const blattText = Array.from(document.querySelectorAll('.ws-editor-pages .ws-page:not(.ws-diktat-seite)')).map((s) => s.textContent).join(' ')
    const ersteSeite = document.querySelector('.ws-editor-pages .ws-page')
    return {
      vorher: Boolean(ed) && ersteSeite === vorlese,
      vorleseText: (vorlese?.textContent ?? '').replace(/­/g, ''),
      infoText: (info?.textContent ?? '').replace(/­/g, ''),
      ueber,
      marke: Boolean(document.querySelector('[data-diktat-marke]')),
      lehrkraftImBlatt: /Notenvorschlag|Fehlerzählung|Ablauf beim Vorlesen/.test(blattText)
    }
  })
  console.log(JSON.stringify({ ...befund, vorleseText: befund.vorleseText.slice(0, 80), infoText: befund.infoText.slice(0, 80) }))
  pruefe(befund.vorher, 'Vorleseseite steht im Editor vor dem Schülerblatt')
  pruefe(/Gewitter im Wald/.test(befund.vorleseText) && /schweres Gewitter/.test(befund.vorleseText), 'Vorleseseite mit Titel und Text')
  // Der Text hat keine „/" – also keine Pausen-Legende; Zielwörter gibt es, die stehen fett (Legende dazu richtig)
  pruefe(!/\/ = (Pause|Diktierpause)/.test(befund.vorleseText + befund.infoText), 'keine Legende für Pausen, die es nicht gibt')
  pruefe(/Notenvorschlag/.test(befund.infoText) && /Zielwörter/.test(befund.infoText) && /Nachmittag, Gewitter, Hütte/.test(befund.infoText), 'Hinweisseite mit Zielwörtern und Notenvorschlag')
  pruefe(!befund.lehrkraftImBlatt, 'kein Lehrkraftblatt mehr mitten im Schülerblatt')
  pruefe(befund.ueber.every((u) => u <= 1), `nichts ragt über den bedruckbaren Bereich (${befund.ueber.join(', ') || 'kein Kasten'})`)
  pruefe(befund.marke, 'Marke „Diktat" am Rand des Schülerblatts')

  // Flattersatz umschalten wirkt auf die Vorleseseite
  await page.locator('[data-diktat-editor] [data-diktat-flattersatz]').check()
  await page.waitForTimeout(500)
  pruefe(await page.locator('[data-diktat-editor] .ws-vorlesetext-flatter').count() === 1, 'Flattersatz lässt sich im Editor wählen')
  // Zielwörter fett – Standard, abschaltbar
  pruefe(await page.locator('[data-diktat-editor] [data-diktat-vorlesen] strong', { hasText: 'Gewitter' }).count() > 0, 'Zielwörter auf der Vorleseseite fett')
  await page.locator('[data-diktat-editor] [data-diktat-zielfett]').uncheck()
  await page.waitForTimeout(500)
  pruefe(await page.locator('[data-diktat-editor] [data-diktat-vorlesen] .ws-vorlesetext strong').count() === 0, 'Fettdruck der Zielwörter abschaltbar')
  // Kein leerer Rahmen im Blatt (01.12.2026, Befund LZK „Gewitter im Wald"): klassisches Diktat zeigt Lernenden nichts
  const rahmen = await page.evaluate(() => Array.from(document.querySelectorAll('.ws-editor-pages .editor-block')).filter((r) => r.querySelector('[data-diktat-marke]')).length)
  pruefe(rahmen === 0, `kein leerer Bausteinrahmen für das Diktat im Blatt (${rahmen})`)
  pruefe(await page.locator('[data-diktat-marke]').count() === 1, 'Randmarke „Diktat" bleibt')
  await page.locator('[data-diktat-editor]').first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(out, 'diktat-editor.png'), fullPage: true })
  // Entfernen über die Vorleseseite
  await page.locator('[data-diktat-entfernen]').click()
  await page.waitForTimeout(800)
  pruefe((await page.locator('[data-diktat-editor]').count()) === 0 && (await page.locator('[data-diktat-marke]').count()) === 0, 'Diktat lässt sich auf der Vorleseseite entfernen')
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
