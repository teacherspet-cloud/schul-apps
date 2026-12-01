// Gemeinsame Bausteine für den Word-Export aller Programme.
import {
  Bookmark,
  BorderStyle,
  Footer,
  Header,
  ImageRun,
  LineRuleType,
  Paragraph,
  Run,
  TextRun,
  XmlAttributeComponent,
  XmlComponent,
  type IBorderOptions
} from 'docx'

/** Word misst in Twips (1/20 pt): 1 cm = 567 Twips. */
export const CM = 567
export const MM = CM / 10
export const A4_WIDTH = 11906
export const A4_HEIGHT = 16838
export const RED = 'C62828'

export const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const
export const THIN = { style: BorderStyle.SINGLE, size: 6, color: '000000' } as const
export const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE }
export const ALL_BORDERS = { top: THIN, bottom: THIN, left: THIN, right: THIN }

export interface RunOptions {
  bold?: boolean
  italics?: boolean
  color?: string
  size?: number
  font?: string
  /** Großbuchstaben nur in der Darstellung (Fach über dem Überthema, Paket 11) */
  allCaps?: boolean
}

export const run = (text: string, opts: RunOptions = {}): TextRun => new TextRun({ text, ...opts })

/**
 * Linie UNTER einem Absatz – immer zusammen mit der Linie ZWISCHEN Absätzen (01.12.2026).
 *
 * Word fasst aufeinanderfolgende Absätze mit gleichen Rahmen zu EINER Gruppe zusammen und zeichnet den unteren Rahmen
 * nur unter dem letzten Absatz der Gruppe. Sechs Schreiblinien hintereinander ergaben so eine leere Fläche mit einer
 * einzigen Linie am Ende (Befund Gradnetz-Blatt: Aufgabe 3c/6c/8c in Word ohne Linien). Mit `between` zeichnet Word
 * die Linie unter jedem Absatz der Gruppe; bei einem einzelnen Absatz ändert es nichts. Darum gibt es Absatzlinien
 * nur über diese Funktion (tests/docxParitaet.test.ts verbietet den bloßen unteren Absatzrahmen im Quelltext).
 */
export function unterLinie(linie: IBorderOptions): { bottom: IBorderOptions; between: IBorderOptions } {
  return { bottom: linie, between: linie }
}

/** `w:fldChar` – Anfang, Trenner oder Ende eines Word-Feldes */
class FeldZeichenAttr extends XmlAttributeComponent<{ typ: string }> {
  protected readonly xmlKeys = { typ: 'w:fldCharType' }
}
class FeldZeichen extends XmlComponent {
  constructor(typ: 'begin' | 'separate' | 'end') {
    super('w:fldChar')
    this.root.push(new FeldZeichenAttr({ typ }))
  }
}
class FeldAnweisungAttr extends XmlAttributeComponent<{ space: string }> {
  protected readonly xmlKeys = { space: 'xml:space' }
}
class FeldAnweisung extends XmlComponent {
  constructor(text: string) {
    super('w:instrText')
    this.root.push(new FeldAnweisungAttr({ space: 'preserve' }))
    this.root.push(text)
  }
}

/** Gültiger Name einer Word-Textmarke: Buchstabe am Anfang, nur Buchstaben/Ziffern/_, höchstens 40 Zeichen */
export const textmarkenName = (roh: string): string => `m_${roh.replace(/[^A-Za-z0-9_]/g, '_')}`.slice(0, 40)

/**
 * Seitenzahl, auf der eine Textmarke steht – als Word-Feld `PAGEREF` in EINEM formatierten Lauf (01.12.2026).
 *
 * Für „Seite x / Gesamt" eines Blattes, das aus mehreren Word-Abschnitten besteht (Texte mit Zeilennummern,
 * Querformat, Schlussseiten): `NUMPAGES` zählt das ganze Dokument (alle Fassungen samt Lösungen), `SECTIONPAGES` nur
 * den jeweiligen Abschnitt – beides falsch. Am Blattende steht deshalb eine Textmarke (`textmarkeAmEnde`), und die
 * Fußzeile nennt deren Seite. `PageReference` der Bibliothek kennt keine Schriftgröße/Farbe, darum die Feldzeichen hier.
 */
export function seitenVerweis(marke: string, opts: { size?: number; color?: string } = {}): Run {
  return new Run({
    ...opts,
    children: [new FeldZeichen('begin'), new FeldAnweisung(` PAGEREF ${marke} \\h `), new FeldZeichen('separate'), '1', new FeldZeichen('end')]
  })
}

/** Unsichtbarer, 1 pt hoher Absatz mit Textmarke – am Ende eines Blattes für `seitenVerweis` */
export function textmarkeAmEnde(marke: string): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT },
    children: [new Bookmark({ id: marke, children: [new TextRun({ text: '', size: 2 })] })]
  })
}

/**
 * Leere Kopf- und Fußzeile für einen Abschnitt (01.12.2026). Ein Word-Abschnitt OHNE eigene Kopf-/Fußzeile übernimmt
 * die des vorigen – die Tafelbild-Seiten hinter den Blättern trugen so „Seite 9 / 8 … 14 / 8" und den Blattkopf,
 * obwohl Vorschau und PDF dort keine haben. Jeder Sonderabschnitt (Tafelbild, Deckblatt, Diktat) setzt diese.
 */
export function ohneKopfUndFuss(): { headers: { default: Header; first: Header }; footers: { default: Footer; first: Footer } } {
  const kopf = (): Header => new Header({ children: [new Paragraph('')] })
  const fuss = (): Footer => new Footer({ children: [new Paragraph('')] })
  return { headers: { default: kopf(), first: kopf() }, footers: { default: fuss(), first: fuss() } }
}

/** Leere Schreiblinien. */
export function writingLines(count: number, indentLeft = 420, spacingBefore = 200, linieMm?: number): Paragraph[] {
  /*
   * `linieMm` (02.10.2026): Linienabstand nach Jahrgang wie im Blatt (Arbeitsblatt: --ws-linie) –
   * jede Linie genau so hoch. Ohne Angabe bleibt der bisherige Abstand (Vokabeltest u. a.).
   */
  const spacing = linieMm ? { before: 0, after: 0, line: Math.round(linieMm * MM), lineRule: LineRuleType.EXACT } : { before: spacingBefore }
  return Array.from(
    { length: count },
    () =>
      new Paragraph({
        children: [run(' ')],
        indent: { left: indentLeft },
        spacing,
        border: unterLinie({ style: BorderStyle.SINGLE, size: 4, color: '555555', space: 1 })
      })
  )
}

export function dataUrlBytes(dataUrl: string): { data: Uint8Array; type: 'png' | 'jpg' | 'gif' | 'bmp' } {
  const [meta, b64] = dataUrl.split(',')
  const bin = atob(b64)
  const data = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i)
  const type = meta.includes('jpeg') || meta.includes('jpg') ? 'jpg' : meta.includes('gif') ? 'gif' : meta.includes('bmp') ? 'bmp' : 'png'
  return { data, type }
}

/** Bild als Word-Element in fester Größe (Pixel bei 96 dpi). */
export function imageRun(dataUrl: string, width: number, height: number): ImageRun {
  const { data, type } = dataUrlBytes(dataUrl)
  const transformation = { width: Math.round(width), height: Math.round(height) }
  return type === 'png' ? new ImageRun({ type: 'png', data, transformation }) : new ImageRun({ type, data, transformation })
}

export type ImageSizer = (dataUrl: string) => Promise<{ width: number; height: number }>

export function hexColor(css: string): string {
  return css.replace('#', '').toUpperCase().padEnd(6, '0').slice(0, 6)
}
