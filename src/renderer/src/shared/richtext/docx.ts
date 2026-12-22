import { AlignmentType, IParagraphOptions, Paragraph, ParagraphChild, ShadingType, TextRun } from 'docx'
import type { Ausrichtung } from './parse'
import { imageRun, RunOptions } from '../export/docxKit'
import { texToSvg } from './math'
import { strukturZeichnung, type StrukturMarke } from './struktur'
import { Inline, parseRichText } from './parse'

/** Wandelt eine SVG-Formel in ein PNG (data:-URL) um; in Tests durch eine Attrappe ersetzbar. */
export type MathRasterizer = (svg: string, widthPx: number, heightPx: number) => Promise<string>

export interface RichDocxOptions {
  /** Schriftgröße in halben Punkten (Word) */
  size: number
  raster: MathRasterizer
  run?: RunOptions
  paragraph?: Partial<IParagraphOptions>
  /**
   * Hochgestelltes ersetzen (01.10.2026): Liefert der Haken einen Lauf, steht dieser statt des
   * hochgestellten Texts – so werden die Ziffern der Materialtexte im Modus „Fußnoten" zu echten
   * Word-Fußnotenzeichen (export/docx/bausteine.ts). `undefined` = gewöhnlich hochgestellt.
   */
  hochgestellt?: (text: string) => ParagraphChild | undefined
}

const WORD_AUSRICHTUNG: Record<Ausrichtung, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED
}

/** Pixel pro ex bei einer Schriftgröße (ca. 0,45 em). */
const exPx = (halfPoints: number): number => (halfPoints / 2) * (96 / 72) * 0.45

async function inlineRuns(inlines: Inline[], opts: RichDocxOptions): Promise<ParagraphChild[]> {
  const out: ParagraphChild[] = []
  for (const i of inlines) {
    if (i.t === 'text') {
      const ersatz = i.sup ? opts.hochgestellt?.(i.text) : undefined
      if (ersatz) {
        out.push(ersatz)
        continue
      }
      out.push(
        new TextRun({
          text: i.text,
          bold: i.bold || opts.run?.bold,
          italics: i.italic || opts.run?.italics,
          // Textauswahl-Menü (01.10.2026): unterstrichen, gelb markiert, hochgestellte Fußnotenziffern
          ...(i.underline ? { underline: {} } : {}),
          // Markerfarbe (15.12.2026): eigene Farbe als Schattierung, sonst das übliche Gelb
          ...(i.hinter
            ? { shading: { type: ShadingType.CLEAR, fill: i.hinter.slice(1).toUpperCase(), color: 'auto' } }
            : i.mark
            ? { highlight: 'yellow' as const }
            : {}),
          ...(i.sup ? { superScript: true } : i.sub ? { subScript: true } : {}),
          color: i.farbe ? i.farbe.slice(1).toUpperCase() : opts.run?.color,
          size: i.groesse ? Math.round(opts.size * i.groesse) : opts.size,
          font: i.schrift ?? opts.run?.font
        })
      )
    } else {
      out.push(await mathImage(i.tex, false, opts))
    }
  }
  return out
}

async function mathImage(tex: string, display: boolean, opts: RichDocxOptions): Promise<ParagraphChild> {
  const m = texToSvg(tex, display)
  const ex = exPx(opts.size)
  const w = Math.max(4, m.widthEx * ex)
  const h = Math.max(4, m.heightEx * ex)
  // Dreifache Auflösung für scharfen Druck
  const png = await opts.raster(m.svg, w * 3, h * 3)
  return imageRun(png, w, h)
}

/** Strukturformeln als Bilder nebeneinander (Name dahinter, wenn gewünscht) */
async function strukturRuns(marken: StrukturMarke[], opts: RichDocxOptions, maxMm: number): Promise<ParagraphChild[]> {
  const out: ParagraphChild[] = []
  const pxMm = 96 / 25.4
  for (const [i, m] of marken.entries()) {
    if (i > 0) out.push(new TextRun({ text: '      ', size: opts.size }))
    const z = strukturZeichnung(m, maxMm)
    if (!z) {
      out.push(new TextRun({ text: `[Strukturformel „${m.name}" nicht in der Molekülliste]`, size: opts.size, color: 'C62828' }))
      continue
    }
    const png = await opts.raster(z.svg, z.widthMm * pxMm * 3, z.heightMm * pxMm * 3)
    out.push(imageRun(png, z.widthMm * pxMm, z.heightMm * pxMm))
    if (m.mitName) out.push(new TextRun({ text: ` ${z.name}`, size: opts.size }))
  }
  return out
}

/** Formatierten Text in Word-Absätze umsetzen (Formeln als Bilder). */
export async function richTextToParagraphs(source: string, opts: RichDocxOptions): Promise<Paragraph[]> {
  const out: Paragraph[] = []
  for (const b of parseRichText(source)) {
    if (b.t === 'para') {
      out.push(
        new Paragraph({
          spacing: { after: 80 },
          ...opts.paragraph,
          ...(b.align ? { alignment: WORD_AUSRICHTUNG[b.align] } : {}),
          children: await inlineRuns(b.inlines, opts)
        })
      )
    } else if (b.t === 'math') {
      out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 100 }, children: [await mathImage(b.tex, true, opts)] }))
    } else if (b.t === 'struktur') {
      out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 100 }, children: await strukturRuns(b.marken, opts, 70) }))
    } else {
      for (let k = 0; k < b.items.length; k++) {
        out.push(
          new Paragraph({
            ...opts.paragraph,
            spacing: { after: 40 },
            indent: { left: 420, hanging: 280 },
            children: [new TextRun({ text: b.ordered ? `${(b.start ?? 1) + k}.\t` : '•\t', size: opts.size }), ...(await inlineRuns(b.items[k], opts))]
          })
        )
      }
    }
  }
  return out
}

/** Nur die Textläufe einer Zeile (für Zellen oder Überschriften, die schon einen Absatz haben). */
export async function richTextRuns(source: string, opts: RichDocxOptions): Promise<ParagraphChild[]> {
  const out: ParagraphChild[] = []
  const blocks = parseRichText(source)
  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k]
    if (k > 0) out.push(new TextRun({ text: ' ', size: opts.size, break: 1 }))
    if (b.t === 'para') out.push(...(await inlineRuns(b.inlines, opts)))
    else if (b.t === 'math') out.push(await mathImage(b.tex, true, opts))
    else if (b.t === 'struktur') out.push(...(await strukturRuns(b.marken, opts, 40)))
    else for (const it of b.items) out.push(new TextRun({ text: '• ', size: opts.size }), ...(await inlineRuns(it, opts)))
  }
  return out
}

/** Browser-Implementierung: SVG über ein Canvas rastern. */
export const browserMathRasterizer: MathRasterizer = async (svg, widthPx, heightPx) => {
  const withSize = svg.replace(/width="[^"]+"/, `width="${widthPx}px"`).replace(/height="[^"]+"/, `height="${heightPx}px"`)
  const url = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(withSize)))}`
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = () => reject(new Error('Formel konnte nicht gerastert werden.'))
    i.src = url
  })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(widthPx)
  canvas.height = Math.ceil(heightPx)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}
