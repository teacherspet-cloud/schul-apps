// BILDREIHE AUF QUER- UND HOCHSEITEN (15.12.2026, Befund „Camera shots") – vorher: node scripts/bauen.mjs
// Aufruf: node tests/e2e/galerie-quer.mjs <Ausgabeordner>
//
// Vier Material-Bilder (3:4, 16:9, 1:1, 16:9) mit Unterschriften standen auf einer Querseite zu zweit in zwei Reihen à
// 82 mm – die untere Reihe samt Unterschriften lag unter dem Seitenrand und war abgeschnitten. Geprüft: Querseite eine
// Reihe, alle Bilder und Unterschriften innerhalb der Seite; Hochformat mit sechs Material-Bildern ebenso.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { warteAufOberflaeche } from './warten.mjs'

const out = resolve(process.argv[2] ?? 'test-results/galerie-quer')
mkdirSync(out, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'schulapps-galerie-quer-'))
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_SELFTEST: '1' } })
const page = await app.firstWindow()
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)))
await app.evaluate(async ({ BrowserWindow }) => {
  BrowserWindow.getAllWindows()[0]?.setSize(1600, 1100)
})
await warteAufOberflaeche(page)

const problems = []
const pruefe = (ok, text) => {
  if (!ok) problems.push(text)
  console.log(`${ok ? '  ok  ' : '  !!  '} ${text}`)
}

await page.click('[aria-label="Arbeitsblatt"]')
await page.waitForTimeout(600)
await page.evaluate(() => window.__selftest.wsMaterialtext(1))
await page.waitForTimeout(2000)

/** Bildreihe mit `n` Material-Bildern auf eine Seite im Format `format` setzen (als erster Baustein) */
const setze = (n, format) =>
  page.evaluate(
    ({ n, format }) => {
      const masse = [
        [768, 1024],
        [1024, 576],
        [500, 512],
        [1024, 576]
      ]
      const bild = (i) => {
        const [w, h] = masse[i % masse.length]
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const g = c.getContext('2d')
        g.fillStyle = `hsl(${i * 60}, 60%, 60%)`
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#000'
        g.font = `${Math.round(h / 4)}px sans-serif`
        g.fillText(String(i + 1), w / 3, h / 1.6)
        return c.toDataURL('image/png')
      }
      const ws = window.__selftest.worksheetJetzt()
      const titel = ['Close-up', 'Medium shot', 'Long shot', 'Extreme long shot', 'Over the shoulder', 'Bird’s eye view']
      ws.sheets[0].blocks = ws.sheets[0].blocks.filter((b) => b.id !== 'reihe')
      ws.sheets[0].blocks.unshift({
        id: 'reihe',
        ref: 'camera-shots',
        type: 'image',
        description: '',
        caption: 'Camera shots',
        widthPercent: 100,
        role: 'material',
        side: 'none',
        items: Array.from({ length: n }, (_, i) => ({
          id: `b${i}`,
          caption: titel[i % titel.length],
          description: '',
          image: { dataUrl: bild(i), source: 'upload', credit: '' }
        })),
        seitenFormat: format,
        seitenFormatFest: true
      })
      // Der folgende Baustein bleibt hoch – die Querseite enthält nur die Bildreihe
      if (ws.sheets[0].blocks[1]) Object.assign(ws.sheets[0].blocks[1], { seitenFormat: 'hoch', seitenFormatFest: true })
      window.__selftest.setWorksheet(structuredClone(ws))
    },
    { n, format }
  )

/** Lage der Bildreihe zu ihrer Seite */
const lage = () =>
  page.evaluate(() => {
    const reihe = document.querySelector('.ws-editor-pages [data-fluss="reihe"] .ws-gallery')
    if (!reihe) return null
    const seite = reihe.closest('.ws-page')
    const body = reihe.closest('.ws-body') ?? seite
    const unten = Math.max(...[...reihe.querySelectorAll('img, .ws-gallery-caption, figcaption')].map((e) => e.getBoundingClientRect().bottom))
    const reihen = new Set([...reihe.querySelectorAll('.ws-gallery-item')].map((e) => Math.round(e.getBoundingClientRect().top)))
    const bilder = [...reihe.querySelectorAll('img')].map((e) => Math.round(e.getBoundingClientRect().height))
    return {
      quer: seite.classList.contains('ws-page-quer'),
      reihen: reihen.size,
      unten: Math.round(unten),
      seiteUnten: Math.round(Math.min(seite.getBoundingClientRect().bottom, body.getBoundingClientRect().bottom)),
      bilder,
      unterschriften: reihe.querySelectorAll('.ws-gallery-caption').length
    }
  })

for (const [n, format, maxReihen] of [
  [4, 'quer', 1],
  [6, 'quer', 2],
  [4, 'hoch', 2],
  [6, 'hoch', 3]
]) {
  await setze(n, format)
  await page.waitForTimeout(2500)
  const l = await lage()
  console.log(`${n} ${format}`, JSON.stringify(l))
  await page.locator('.ws-editor-pages [data-fluss="reihe"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(out, `${n}-${format}.png`) })
  pruefe(Boolean(l) && l.quer === (format === 'quer'), `${n} Bilder: Seite ${format}`)
  pruefe(Boolean(l) && l.reihen <= maxReihen, `${n} Bilder ${format}: höchstens ${maxReihen} Reihe(n) (${l?.reihen})`)
  pruefe(Boolean(l) && l.unterschriften === n, `${n} Bilder ${format}: alle Unterschriften da (${l?.unterschriften})`)
  pruefe(Boolean(l) && l.unten <= l.seiteUnten, `${n} Bilder ${format}: nichts unter dem Satzspiegel (${l?.unten} ≤ ${l?.seiteUnten})`)
  pruefe(Boolean(l) && l.bilder.every((h) => h > 60), `${n} Bilder ${format}: Bilder gut sichtbar (${l?.bilder.join('/')} px)`)
}

await app.close()
rmSync(userData, { recursive: true, force: true })
if (problems.length) {
  console.log(`\n${problems.length} Problem(e):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('\nAlles in Ordnung.')
