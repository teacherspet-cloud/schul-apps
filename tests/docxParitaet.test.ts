/**
 * Word ↔ Vorschau/PDF: dieselbe Formatierung (01.12.2026, Abgleich am Gradnetz-Blatt).
 *
 * Der Word-Export setzt das Blatt selbst nach – jede Regel der Vorschau, die dort fehlt, ist ein stiller Unterschied.
 * Gefunden und behoben: Seitenzählung je Abschnitt („Seite 7 / 1"), Schreiblinien unsichtbar (Word gruppiert gleiche
 * Rahmen), Zeilenabstand 1,5 statt Blattwert, Materialtext als Ganzes auf die nächste Seite geschoben, Lückentext-Zeilen
 * zusammengelaufen, Wortzahl fehlte, Zeilennummern groß/schwarz am Rand, Datum unter statt im Kopf, Wortspeicher mit
 * Silbentrennung, Hilfekarten als Liste, Tafelbild hoch statt quer, Kopf/Fuß der Tafelseiten geerbt.
 *
 * Dieser Test hält jede dieser Regeln fest – am erzeugten Word-XML und am Stylesheet.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import JSZip from 'jszip'
import type { TaskBlock, TextBlock, Worksheet, ScaffoldBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { buildWorksheetDocx } from '../src/renderer/src/modules/arbeitsblatt/export/docx'
import { SATZ, ZEILENNUMMER_EINZUG_MM, ZEILENNUMMER_SCHRIFT, ZEILENNUMMER_SPALTE_MM } from '../src/renderer/src/modules/arbeitsblatt/render/satzmasse'
import { BOARD_SCHRIFT_PT } from '../src/renderer/src/modules/arbeitsblatt/model/boardDensity'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const deps = { logo: PNG, schoolName: 'Gymnasium', sizer: async () => ({ width: 10, height: 10 }), raster: async () => PNG, sidebar: async () => PNG }

/** Beispielblatt mit allem, was der Abgleich betraf */
function probeBlatt(): Worksheet {
  const ws = structuredClone(JSON.parse(readFileSync('tests/fixtures/beispiel.arbeitsblatt', 'utf8')).worksheet) as Worksheet
  const bloecke = ws.sheets[0].blocks
  const text = bloecke.find((b): b is TextBlock => b.type === 'text')!
  text.lineNumbers = true
  text.body = 'Erster Absatz mit einem Satz.\n\nZweiter Absatz, eingerückt wie in der Vorschau.'
  // Zweiter Text ohne Zeilennummern
  bloecke.splice(bloecke.indexOf(text) + 1, 0, { ...structuredClone(text), id: 'ohne-nummern', lineNumbers: false, title: 'Ohne Nummern' })
  const luecken = bloecke.find((b): b is TaskBlock => b.type === 'task' && b.answer.kind === 'gapText')!
  luecken.answer.gapText = 'Ort 1: 52° N, 10° O\nBreite: [[39° N]]\nLänge: [[9° W]]'
  const linien = bloecke.find((b): b is TaskBlock => b.type === 'task' && b.answer.kind === 'lines')!
  linien.answer.count = 4
  const geruest = bloecke.filter((b): b is ScaffoldBlock => b.type === 'scaffold')
  geruest[0].variant = 'wortspeicher'
  geruest[0].items = ['Halbkugel – eine Hälfte der Erde', 'Nullmeridian – Längenhalbkreis mit 0°', 'eindeutig – es gibt nur eine Lösung']
  geruest[1].variant = 'hilfekarten'
  geruest[1].items = ['Karte 1', 'Karte 2', 'Karte 3']
  ws.design.header.fields = { name: false, class: false, date: true }
  ;(ws as Worksheet & { board?: unknown }).board = {
    title: 'Tafel',
    layout: 'columns',
    sections: [],
    conclusion: '',
    steps: [{ phase: '1. Einstieg', impulse: 'Impuls', expected: 'Beitrag' }],
    bild: { dataUrl: PNG, tafelbildId: 't', format: 'klapptafel', seitenverhaeltnis: 4 }
  }
  return ws
}

async function xml(ws: Worksheet): Promise<{ doc: string; styles: string; fuss: string[]; kopf: string[]; rels: string }> {
  const zip = await JSZip.loadAsync(await buildWorksheetDocx(ws, { sheetIds: ws.sheets.map((s) => s.id), includeKey: true, includeBoard: true }, deps as never))
  const lese = async (n: string): Promise<string> => zip.file(n)!.async('string')
  const namen = Object.keys(zip.files)
  return {
    doc: await lese('word/document.xml'),
    styles: await lese('word/styles.xml'),
    fuss: await Promise.all(namen.filter((n) => /^word\/footer\d+\.xml$/.test(n)).map(lese)),
    kopf: await Promise.all(namen.filter((n) => /^word\/header\d+\.xml$/.test(n)).map(lese)),
    rels: await lese('word/_rels/document.xml.rels')
  }
}

const absaetze = (doc: string): string[] => doc.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []
const text = (p: string): string => [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')
const abschnitte = (doc: string): string[] => doc.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/g) ?? []

describe('Word wie Vorschau: Seiten und Abschnitte', () => {
  it('nur der erste Abschnitt eines Blattes beginnt bei Seite 1; die Gesamtzahl kommt von der Textmarke am Blattende', async () => {
    const { doc, fuss } = await xml(probeBlatt())
    const sp = abschnitte(doc)
    // Blatt (Schülerfassung) + Lösungsteil beginnen je bei 1 – die Zeilennummern-Abschnitte dazwischen nicht
    expect(sp.length).toBeGreaterThan(3)
    expect(sp.filter((x) => /<w:pgNumType w:start="1"/.test(x))).toHaveLength(2)
    const verweise = fuss.flatMap((f) => [...f.matchAll(/PAGEREF (\S+)/g)].map((m) => m[1]))
    expect(verweise.length).toBeGreaterThan(0)
    for (const marke of new Set(verweise)) expect(doc).toContain(`w:name="${marke}"`)
    expect(fuss.join('')).not.toMatch(/SECTIONPAGES/)
  })

  it('Sonderabschnitte (Tafelbild) haben eigene, leere Kopf- und Fußzeilen und stehen quer', async () => {
    const { doc } = await xml(probeBlatt())
    const tafel = abschnitte(doc).at(-1)!
    expect(tafel).toMatch(/w:orient="landscape"/)
    expect(tafel).toMatch(/<w:headerReference/)
    expect(tafel).toMatch(/<w:footerReference/)
  })
})

describe('Word wie Vorschau: Satz', () => {
  it('Grundzeilenabstand = Zeilenabstand des Blattes, als „mindestens" (Schrift × Faktor)', async () => {
    const ws = probeBlatt()
    const { styles } = await xml(ws)
    const m = /<w:docDefaults>[\s\S]*?<w:spacing [^>]*w:line="(\d+)"[^>]*w:lineRule="atLeast"/.exec(styles)
    expect(m).not.toBeNull()
  })

  it('Materialtext hält nicht am nächsten Baustein fest; nummerierte Absätze ab dem zweiten mit Erstzeileneinzug', async () => {
    const { doc } = await xml(probeBlatt())
    const ps = absaetze(doc)
    const erster = ps.find((p) => text(p).startsWith('Erster Absatz'))!
    const zweiter = ps.find((p) => text(p).startsWith('Zweiter Absatz'))!
    expect(erster).not.toMatch(/<w:keepNext/)
    expect(zweiter).not.toMatch(/<w:keepNext/)
    expect(zweiter).toMatch(/w:firstLine="\d+"/)
    expect(zweiter).toMatch(/w:lineRule="atLeast"/)
  })

  it('Zeilennummern: Abschnitt eingerückt, Nummern 2 mm davor, Format klein und grau', async () => {
    const { doc, styles } = await xml(probeBlatt())
    const mitNummern = abschnitte(doc).filter((x) => /<w:lnNumType/.test(x))
    expect(mitNummern.length).toBeGreaterThan(0)
    const MM = 56.7
    expect(mitNummern[0]).toMatch(new RegExp(`w:distance="${Math.round((ZEILENNUMMER_EINZUG_MM - ZEILENNUMMER_SPALTE_MM) * MM)}"`))
    expect(styles).toMatch(/w:styleId="LineNumber"[\s\S]*?<w:color w:val="666666"/)
  })

  it('Wortzahl steht unter dem Material', async () => {
    const { doc } = await xml(probeBlatt())
    expect(absaetze(doc).some((p) => /^\(\d+ Wörter\)$/.test(text(p)))).toBe(true)
  })

  it('Lückentext: jede Zeile einer Ausfüll-Liste ein eigener Absatz, Zwischenüberschrift fett', async () => {
    const { doc } = await xml(probeBlatt())
    const ps = absaetze(doc).map(text)
    expect(ps.some((t) => t.startsWith('Breite:') && !t.includes('Länge:'))).toBe(true)
    expect(ps.some((t) => t.startsWith('Länge:'))).toBe(true)
    const titel = absaetze(doc).find((p) => text(p) === 'Ort 1: 52° N, 10° O')!
    expect(titel).toMatch(/<w:b\/>/)
  })

  it('jede Absatzlinie hat auch die Linie ZWISCHEN Absätzen (sonst zeichnet Word nur die unterste)', async () => {
    const { doc } = await xml(probeBlatt())
    const mitUnten = absaetze(doc).filter((p) => /<w:pBdr>[\s\S]*?<w:bottom /.test(p))
    expect(mitUnten.length).toBeGreaterThan(3)
    for (const p of mitUnten) expect(p).toMatch(/<w:between /)
  })

  it('Kopf: ein alleinstehendes Datum steht im Titelkasten', async () => {
    const { kopf } = await xml(probeBlatt())
    const erste = kopf.find((k) => k.includes('Datum'))!
    // Fach-Zeile und Datum in derselben (inneren) Tabelle
    expect(erste).toMatch(/<w:tbl>(?:(?!<\/w:tbl>)[\s\S])*Datum/)
  })

  it('Wortspeicher ohne Silbentrennung, Hilfekarten als Raster zu zwei Spalten', async () => {
    const { doc, styles } = await xml(probeBlatt())
    expect(styles).toMatch(/w:styleId="Wortspeicher"[\s\S]*?<w:suppressAutoHyphens\/>/)
    expect(doc).toMatch(/<w:pStyle w:val="Wortspeicher"\/>/)
    // Die innerste Tabelle um „Hilfe 1": ihr Raster steht direkt davor
    const i = doc.indexOf('>Hilfe 1<')
    const raster = doc.slice(doc.lastIndexOf('<w:tblGrid>', i), doc.indexOf('</w:tblGrid>', doc.lastIndexOf('<w:tblGrid>', i)))
    expect((raster.match(/<w:gridCol /g) ?? []).length).toBe(2)
    expect(doc.slice(i, i + 4000)).toMatch(/>Hilfe 2</)
  })
})

describe('Stylesheet und gemeinsame Maße stimmen überein', () => {
  const css = readFileSync('src/renderer/src/modules/arbeitsblatt/render/ws.css', 'utf8')
  const regel = (selektor: string): string => {
    // Am Zeilenanfang – sonst träfe „.ws-wortzahl {" auch „.ws-notizrand .ws-wortzahl {"
    const i = css.indexOf(`\n${selektor} {`)
    expect(i, `Regel „${selektor}" fehlt in ws.css`).toBeGreaterThanOrEqual(0)
    return css.slice(i, css.indexOf('}', i))
  }
  it('Zeilenabstände, Einzüge, Schriftgrößen', () => {
    expect(regel('.ws-text-numbered .ws-text-body')).toContain(`line-height: ${SATZ.zeileNummerierterText};`)
    expect(regel('.ws-text-numbered .ws-text-body')).toContain(`padding-left: ${ZEILENNUMMER_EINZUG_MM}mm;`)
    expect(regel('.ws-gaptext')).toContain(`line-height: ${SATZ.zeileLueckentext};`)
    expect(regel('.ws-text-numbered .ws-paragraph + .ws-paragraph .rt-p:first-child')).toContain(`text-indent: ${SATZ.einzugFolgeabsatzEm}em;`)
    expect(regel('.ws-wortzahl')).toContain(`font-size: ${SATZ.wortzahlSchrift}em;`)
    expect(regel('.ws-line-numbers')).toContain(`width: ${ZEILENNUMMER_SPALTE_MM}mm;`)
    expect(regel('.ws-line-numbers small')).toContain(`font-size: ${ZEILENNUMMER_SCHRIFT}em;`)
    expect(regel('.ws-board-page')).toContain(`font-size: ${BOARD_SCHRIFT_PT.normal}pt;`)
    expect(regel('.ws-board-page.ws-board-compact')).toContain(`font-size: ${BOARD_SCHRIFT_PT.compact}pt;`)
    expect(regel('.ws-board-page.ws-board-dense')).toContain(`font-size: ${BOARD_SCHRIFT_PT.dense}pt;`)
  })
})

describe('Quelltext: Absatzlinien nur über unterLinie()', () => {
  it('kein bloßes `border: { bottom: … }` an Absätzen', () => {
    const treffer: string[] = []
    const gehe = (ordner: string): void => {
      for (const n of readdirSync(ordner)) {
        const p = join(ordner, n)
        if (statSync(p).isDirectory()) gehe(p)
        else if (/\.tsx?$/.test(n)) {
          const s = readFileSync(p, 'utf8')
          if (/\bborder:\s*\{\s*bottom:/.test(s)) treffer.push(p)
        }
      }
    }
    gehe('src/renderer/src')
    expect(treffer, 'Absatzlinien mit unterLinie() aus shared/export/docxKit setzen').toEqual([])
  })
})
