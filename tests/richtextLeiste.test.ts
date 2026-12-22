import JSZip from 'jszip'
import { Document, Packer } from 'docx'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { emphasisAbschnitte, leseAngaben, parseRichText, plainText, schreibeLaeufe } from '../src/renderer/src/shared/richtext/parse'
import { FARBE_AUTOMATISCH, htmlZuMarkup, markupZuHtml, type Knoten } from '../src/renderer/src/shared/richtext/bearbeiten'
import { RichTextView } from '../src/renderer/src/shared/richtext/RichText'
import { richTextToParagraphs } from '../src/renderer/src/shared/richtext/docx'
import { formatiereAbsatz } from '../src/renderer/src/modules/arbeitsblatt/didactics/textauswahl'

/* Textleiste beim Bearbeiten (15.12.2026): erweitertes Textformat, Umwandlung HTML ↔ Format, Anzeige und Word */

/** Kleiner HTML-Leser für die Rückrichtung (nur, was markupZuHtml und execCommand erzeugen) */
function lies(html: string): Knoten {
  const wurzel: Knoten & { childNodes: Knoten[] } = { nodeType: 1, nodeName: 'DIV', nodeValue: null, childNodes: [] }
  const stapel: (Knoten & { childNodes: Knoten[] })[] = [wurzel]
  const entities = (s: string): string =>
    s
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
  const re = /<\/?([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const oben = stapel[stapel.length - 1]
    if (m[4] !== undefined) {
      oben.childNodes.push({ nodeType: 3, nodeName: '#text', nodeValue: entities(m[4]), childNodes: [] })
      continue
    }
    if (m[0].startsWith('</')) {
      stapel.pop()
      continue
    }
    const attrs: Record<string, string> = {}
    for (const a of m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs[a[1].toLowerCase()] = entities(a[2] ?? '')
    const el: Knoten & { childNodes: Knoten[] } = {
      nodeType: 1,
      nodeName: m[1].toUpperCase(),
      nodeValue: null,
      childNodes: [],
      getAttribute: (n) => attrs[n] ?? null
    }
    oben.childNodes.push(el)
    if (!m[3] && m[1].toLowerCase() !== 'br') stapel.push(el)
  }
  return wurzel
}
const zurueck = (markup: string): string => htmlZuMarkup(lies(markupZuHtml(markup)))

describe('Erweitertes Textformat', () => {
  it('tiefgestellt, Angaben und verschachtelte Abschnitte', () => {
    const a = emphasisAbschnitte('H_{2}O und [[f=#c62828;g=1.5|rot **groß**]] Ende')
    expect(a.find((x) => x.sub)).toMatchObject({ sub: true })
    expect(a.find((x) => x.bold)).toMatchObject({ bold: true, farbe: '#c62828', groesse: 1.5 })
    expect(a.find((x) => x.farbe && !x.bold)).toMatchObject({ farbe: '#c62828' })
    expect(plainText('H_{2}O und [[f=#c62828|rot]]')).toBe('H2O und rot')
  })
  it('liest nur sichere Angaben', () => {
    expect(leseAngaben('f=red;h=#FFF59D;g=9;s=<script>')).toEqual({ hinter: '#fff59d' })
    expect(leseAngaben('g=1.2;s=Verdana')).toEqual({ groesse: 1.2, schrift: 'Verdana' })
  })
  it('Ausrichtung als Vorsatz des Absatzes', () => {
    expect(parseRichText('::m:: Mitte\n\nlinks\n\n::b:: Block')).toMatchObject([{ align: 'center' }, { t: 'para' }, { align: 'justify' }])
    expect(parseRichText('links')[0]).not.toHaveProperty('align')
    expect(plainText('::r:: rechts')).toBe('rechts')
  })
  it('fett und kursiv ineinander', () => {
    const a = emphasisAbschnitte('**fett *beides***')
    expect(a.map((x) => [x.bold, !!x.italic])).toEqual([
      [true, false],
      [true, true]
    ])
  })
  it('alte Texte bleiben, wie sie waren', () => {
    expect(emphasisAbschnitte('5 * 3 und *kursiv*').filter((x) => x.italic)).toHaveLength(1)
    expect(plainText('**fett** und *kursiv* mit $x^2$')).toBe('fett und kursiv mit x^2')
  })
  it('Läufe schreiben: Leerraum außen, Gleiches zusammen', () => {
    expect(
      schreibeLaeufe([
        { text: 'a ', f: { bold: true } },
        { text: 'b', f: { bold: true } },
        { text: ' c', f: {} }
      ])
    ).toBe('**a b** c')
    expect(schreibeLaeufe([{ text: 'x', f: { farbe: '#1565c0', sub: true, mark: true, hinter: '#a5d6a7' } }])).toBe('[[f=#1565c0;h=#a5d6a7|==_{x}==]]')
  })
  it('Textauswahl-Menü behält hochgestellte Ziffern und Farben', () => {
    expect(formatiereAbsatz('Text^{1} [[f=#c62828|rot]]', 0, 4, 'fett')).toBe('**Text**^{1} [[f=#c62828|rot]]')
  })
})

describe('Bearbeitungsfeld: Format → HTML → Format', () => {
  for (const fall of [
    'Einfacher Text',
    '**fett** und *kursiv* und ++unterstrichen++ und ==markiert==',
    'H_{2}O und x^{2}',
    'Formel $\\frac{a}{b}$ im Text',
    '[[f=#c62828|rot]] und [[g=1.5;s=Verdana|groß]] und [[h=#a5d6a7|==grün markiert==]]',
    '::m:: zentriert\n\n::b:: Blocksatz',
    '- eins\n- zwei\n\nText danach\n\n1. erstens\n2. zweitens',
    'Zeile eins\nZeile zwei',
    '$$x^2 + y^2 = r^2$$'
  ]) {
    it(fall.replace(/\n/g, ' ⏎ ').slice(0, 60), () => {
      expect(zurueck(fall)).toBe(fall)
    })
  }

  it('was der Browser beim Formatieren erzeugt', () => {
    const html =
      '<div>A<span style="font-weight: bold;">b</span><span style="color: rgb(198, 40, 40);">c</span>' +
      '<span style="background-color: rgb(165, 214, 167);">d</span><span style="font-family: Verdana;">e</span>' +
      '<span style="font-size: 1.5em;" data-g="1.5">f</span><sub>g</sub></div><div style="text-align: center;">Mitte</div>' +
      '<ul><li>Punkt</li></ul><div><br></div>'
    expect(htmlZuMarkup(lies(html))).toBe('A**b**[[f=#c62828|c]][[h=#a5d6a7|==d==]][[s=Verdana|e]][[g=1.5|f]]_{g}\n\n::m:: Mitte\n\n- Punkt')
  })
  it('Zurücknehmen: normal, Automatisch, kein Marker', () => {
    const html = `<div><strong>fe<span style="font-weight: normal;">tt</span></strong><span style="color: ${FARBE_AUTOMATISCH};">x</span><mark class="rt-mark">m<span style="background-color: transparent;">n</span></mark></div>`
    expect(htmlZuMarkup(lies(html))).toBe('**fe**tt x==m==n'.replace(' x', 'x'))
  })
  it('erste Zeile ohne Absatz-Element (so legt Chrome ein leeres Feld an)', () => {
    expect(htmlZuMarkup(lies('erste<div>zweite</div>'))).toBe('erste\n\nzweite')
  })
})

describe('Anzeige und Word', () => {
  it('Anzeige setzt Farbe, Größe, Schrift, Marker, tiefgestellt und Ausrichtung', () => {
    const html = renderToStaticMarkup(createElement(RichTextView, { value: '::m:: [[f=#c62828;g=1.5;s=Verdana|rot]] [[h=#a5d6a7|==grün==]] H_{2}O' }))
    expect(html).toContain('text-align:center')
    expect(html).toContain('color:#c62828')
    expect(html).toContain('font-size:1.5em')
    expect(html).toContain('Verdana')
    expect(html).toContain('background:#a5d6a7')
    expect(html).toContain('<sub>2</sub>')
  })
  it('Word übernimmt alles', async () => {
    const absaetze = await richTextToParagraphs('::r:: [[f=#c62828;g=2;s=Verdana|rot]] [[h=#a5d6a7|==grün==]] H_{2}O', {
      size: 22,
      raster: async () => 'data:image/png;base64,iVBORw0KGgo='
    })
    const doc = new Document({ sections: [{ children: absaetze }] })
    const xml = await (await JSZip.loadAsync(await Packer.toBuffer(doc))).file('word/document.xml')!.async('string')
    expect(xml).toContain('<w:jc w:val="right"/>')
    expect(xml).toContain('w:val="C62828"')
    expect(xml).toContain('<w:sz w:val="44"/>')
    expect(xml).toContain('w:ascii="Verdana"')
    expect(xml).toMatch(/w:fill="A5D6A7"/i)
    expect(xml).toContain('<w:vertAlign w:val="subscript"/>')
  })
})

describe('Strukturformeln im Text (22.12.2026)', () => {
  const quelle = 'Benenne die Stoffe.\n\n[[struktur:Ethanol]] [[struktur:Essigsäure|skelett|name]]\n\nWeiter im Text.'
  it('eigene Zeile wird zum Strukturblock, Zusätze gelesen', () => {
    const b = parseRichText(quelle)
    expect(b.map((x) => x.t)).toEqual(['para', 'struktur', 'para'])
    const s = b[1] as Extract<(typeof b)[number], { t: 'struktur' }>
    expect(s.marken).toEqual([
      { name: 'Ethanol', mitName: false },
      { name: 'Essigsäure', art: 'skelett', mitName: true }
    ])
    expect(plainText(quelle)).toContain('[Strukturformel: Ethanol] [Strukturformel: Essigsäure]')
    // mitten im Satz bleibt die Marke Text (keine Verwechslung mit Lücken oder Abschnitten)
    expect(parseRichText('Das ist [[struktur:Ethanol]] hier.').map((x) => x.t)).toEqual(['para'])
  })
  it('Bearbeitungsfeld: hin und zurück unverändert', () => {
    expect(zurueck(quelle)).toBe(quelle)
  })
  it('Anzeige zeichnet die Formeln, unbekannte Stoffe als Hinweis', () => {
    const html = renderToStaticMarkup(createElement(RichTextView, { value: `${quelle}\n\n[[struktur:Phantasol]]` }))
    expect((html.match(/<img[^>]+data:image\/svg\+xml/g) ?? []).length).toBe(2)
    expect(html).toContain('>Essigsäure<')
    expect(html).toContain('Strukturformel „Phantasol“ nicht in der Molekülliste')
  })
  it('Word: Formeln als Bilder', async () => {
    const absaetze = await richTextToParagraphs(quelle, { size: 22, raster: async () => 'data:image/png;base64,iVBORw0KGgo=' })
    const doc = new Document({ sections: [{ children: absaetze }] })
    const zip = await JSZip.loadAsync(await Packer.toBuffer(doc))
    const xml = await zip.file('word/document.xml')!.async('string')
    expect((xml.match(/<w:drawing>/g) ?? []).length).toBe(2)
    expect(xml).toContain(' Essigsäure<')
  })
})

describe('Strukturformel: gewählter Name', () => {
  it('zeigt den Trivialnamen, wenn die Lehrkraft ihn gewählt hat', async () => {
    const { strukturZeichnung } = await import('../src/renderer/src/shared/richtext/struktur')
    expect(strukturZeichnung({ name: 'milchsäure', mitName: true })?.name).toBe('Milchsäure')
    expect(strukturZeichnung({ name: 'Ethanol', mitName: true })?.name).toBe('Ethanol')
  })
})

describe('Strukturformel: Fischer, Haworth, Sessel, Kreis (22.12.2026)', () => {
  it('liest die Zusätze und zeichnet nur, was es für den Stoff gibt', async () => {
    const { strukturMarkenLesen, strukturZeichnung } = await import('../src/renderer/src/shared/richtext/struktur')
    const [a, b, c] = strukturMarkenLesen('[[struktur:Glucose (Kettenform)|fischer]] [[struktur:Benzol|skelett|kreis]] [[struktur:Ethanol|haworth|name]]')
    expect(a.art).toBe('fischer')
    expect(b.kreis).toBe(true)
    expect(strukturZeichnung(a)!.svg).toContain('CHO')
    expect(strukturZeichnung(b)!.svg).toContain('<circle')
    // Ethanol hat keine Haworth-Form: Valenzstrichformel statt Fehler
    expect(strukturZeichnung(c)!.svg).toContain('<svg')
    // Zuckerring ohne Zusatz: Haworth
    expect(strukturZeichnung({ name: 'β-Glucose', mitName: false })!.svg).toContain('CH')
  })
})
