import {
  AlignmentType,
  BorderStyle,
  ISectionOptions,
  Paragraph,
  ParagraphChild,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
  PageOrientation
} from 'docx'
import { PRINT_MARGINS } from '@shared/design'
import { A4_HEIGHT, A4_WIDTH, hexColor, imageRun, MM, NO_BORDERS, run, unterLinie, ohneKopfUndFuss } from '../../../../shared/export/docxKit'
import { MathRasterizer, richTextRuns } from '../../../../shared/richtext/docx'
import type { BoardPlan, Worksheet } from '../../model/types'
import { druckAkzent } from '../../../../shared/fachfarben'
import { Child, tint } from './grundlagen'
import { BOARD_SCHRIFT_PT, boardDensity } from '../../model/boardDensity'
import { zeilenabstand } from './grundlagen'

// ---------- Tafelbild ----------

/** Gezeichnetes Tafelbild als Bild über die Satzbreite (höchstens 18 cm hoch) */
function tafelBildAbsatz(bild: NonNullable<BoardPlan['bild']>, breiteDxa: number): Paragraph {
  // 1 px (96 dpi) = 15 DXA
  const breite = breiteDxa / 15
  /*
   * Höchstens so hoch wie in der Vorschau (BoardView.tsx › BoardCanvas: hochkant 172 mm, sonst 150 mm) – und nicht
   * höher, als die Querseite Platz hat (210 mm − Ränder 30 − Kopfzeile 12 − Rahmen 12 = 156 mm). Sonst schob Word das
   * Bild auf die nächste Seite, die Seite davor trug nur die Kopfzeile.
   */
  const maxHoehe = (Math.min(bild.seitenverhaeltnis < 1 ? 172 : 150, 150) * 96) / 25.4
  const hoehe = Math.min(breite / Math.max(0.3, bild.seitenverhaeltnis), maxHoehe)
  return new Paragraph({ alignment: AlignmentType.CENTER, children: [imageRun(bild.dataUrl, hoehe * bild.seitenverhaeltnis, hoehe)] })
}

/** Das Bild im Tafelrahmen wie die Vorschau (`.ws-board`: 1,2 mm dunkler Rand, Innenabstand 5/6 mm) */
function tafelBildImRahmen(bild: NonNullable<BoardPlan['bild']>, breiteDxa: number): Table {
  const rand = { style: BorderStyle.SINGLE, size: 27, color: '3D4A45' }
  const innen = breiteDxa - Math.round(12 * MM) - 60
  return new Table({
    width: { size: breiteDxa, type: WidthType.DXA },
    columnWidths: [breiteDxa],
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: breiteDxa, type: WidthType.DXA },
            borders: { top: rand, bottom: rand, left: rand, right: rand },
            margins: { top: Math.round(5 * MM), bottom: Math.round(5 * MM), left: Math.round(6 * MM), right: Math.round(6 * MM) },
            children: [tafelBildAbsatz(bild, innen)]
          })
        ]
      })
    ]
  })
}

/** Tafelbild als eigene Seite: Tafel als Tabelle (Bereiche nebeneinander), Merksatz, Ablauf für die Lehrkraft. */
export async function boardSection(ws: Worksheet, board: BoardPlan, raster: MathRasterizer): Promise<ISectionOptions> {
  const margins = { top: 15, bottom: 15, left: PRINT_MARGINS.holePunchMm, right: 15 }
  // Querformat wie in Vorschau und PDF (`.ws-board-landscape`, 297 × 210 mm) – Word setzte die Tafel bis 01.12.2026 hoch
  const width = Math.round(A4_HEIGHT - (margins.left + margins.right) * MM)
  const accent = hexColor(druckAkzent(ws))
  // Schrift wie in der Vorschau: 11/10/9 pt nach Textmenge (model/boardDensity.ts), Ablauf 0,9em, Kopf 0,8em (ws.css)
  const size = BOARD_SCHRIFT_PT[boardDensity(board)] * 2
  const klein = Math.round(size * 0.9)
  const frame = { style: BorderStyle.SINGLE, size: 24, color: '3D4A45' }
  const line = { style: BorderStyle.SINGLE, size: 6, color: accent }
  const p = (
    text: string,
    opts: { bold?: boolean; color?: string; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}
  ): Paragraph =>
    new Paragraph({ alignment: opts.align, spacing: { after: 60 }, children: [run(text, { bold: opts.bold, color: opts.color, size: opts.size ?? size })] })

  // Formeln und Fettdruck wie in der Vorschau
  const rich = (value: string, opts: { bold?: boolean; color?: string; size?: number } = {}): Promise<ParagraphChild[]> =>
    richTextRuns(value, { size: opts.size ?? size, raster, run: { bold: opts.bold, color: opts.color } })
  const cache = new Map<string, ParagraphChild[]>()
  const texts = [
    board.title,
    board.conclusion,
    ...board.sections.flatMap((sec) => [sec.heading, ...sec.points, sec.sketch ?? '', sec.fromTasks]),
    ...board.steps.flatMap((st) => [st.phase, st.impulse, st.expected])
  ]
  for (const t of new Set(texts)) if (t) cache.set(t, await rich(t))
  const runs = (t: string): ParagraphChild[] => cache.get(t) ?? []

  const headingRuns = new Map<string, ParagraphChild[]>()
  for (const sec of board.sections) headingRuns.set(sec.heading, await rich(sec.heading, { bold: true, color: accent }))

  const count = Math.max(1, board.sections.length)
  const flow = board.layout === 'flow'
  const sectionCell = (sec: BoardPlan['sections'][number], i: number): TableCell =>
    new TableCell({
      width: { size: Math.round(width / count), type: WidthType.DXA },
      borders: { ...NO_BORDERS, left: i > 0 ? line : NO_BORDERS.left },
      margins: { top: 80, bottom: 80, left: 140, right: 140 },
      children: [
        new Paragraph({
          spacing: { after: 60 },
          children: [run(flow && i > 0 ? '→ ' : '', { bold: true, color: accent, size }), ...headingRuns.get(sec.heading)!]
        }),
        ...sec.points.map((pt) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 40 }, children: runs(pt) })),
        ...(sec.sketch
          ? [
              new Paragraph({
                spacing: { before: 40 },
                children: [run('✎ An die Tafel zeichnen: ', { italics: true, color: '555555', size: size - 3 }), ...runs(sec.sketch)]
              })
            ]
          : []),
        ...(sec.fromTasks ? [p(sec.fromTasks, { color: '777777', size: size - 5 })] : [])
      ]
    })
  // Bei „Begriff mit Aspekten“ höchstens zwei Bereiche je Zeile
  const perRow = board.layout === 'cluster' ? Math.min(2, count) : count
  const rows: TableRow[] = []
  for (let i = 0; i < board.sections.length; i += perRow) {
    const slice = board.sections.slice(i, i + perRow)
    rows.push(new TableRow({ children: slice.map((sec, j) => sectionCell(sec, j)) }))
  }

  const tableBoard = new Table({
    width: { size: width, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: { top: frame, bottom: frame, left: frame, right: frame, insideHorizontal: NO_BORDERS.top, insideVertical: NO_BORDERS.top },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            columnSpan: perRow,
            margins: { top: 160, bottom: 80, left: 140, right: 140 },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: board.title, bold: true, size: size + 8, underline: { color: accent } })]
              })
            ]
          })
        ]
      }),
      ...rows,
      ...(board.conclusion
        ? [
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: perRow,
                  margins: { top: 100, bottom: 160, left: 200, right: 200 },
                  borders: NO_BORDERS,
                  children: [
                    new Paragraph({
                      shading: { type: ShadingType.CLEAR, color: 'auto', fill: tint(accent, 0.1) },
                      border: { top: line, bottom: line, left: line, right: line },
                      children: [run('Merke: ', { bold: true, color: accent, size }), ...runs(board.conclusion)]
                    })
                  ]
                })
              ]
            })
          ]
        : [])
    ]
  })

  const children: Child[] = [
    new Paragraph({
      border: unterLinie({ style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC', space: 2 }),
      tabStops: [{ type: TabStopType.RIGHT, position: width }],
      spacing: { after: 200 },
      children: [
        run('Tafelbild · für die Lehrkraft', { size: Math.round(size * 0.8), color: '555555' }),
        run(`\t${[ws.meta.subjectLabel, ws.meta.grade ? `Klasse ${ws.meta.grade}` : '', ws.meta.title || ws.meta.topic].filter(Boolean).join(' · ')}`, {
          size: Math.round(size * 0.8),
          color: '555555'
        })
      ]
    }),
    // Gezeichnet wie in der Tafelbild-App (28.11.2026): das Bild statt der Text-Tabelle
    board.bild ? tafelBildImRahmen(board.bild, width) : tableBoard
  ]

  // Ablauf in 0,9em wie `.ws-board-steps`
  const ablaufLaeufe = new Map<string, ParagraphChild[]>()
  for (const t of new Set(board.steps.flatMap((st) => [st.impulse, st.expected, st.phase.replace(/^\s*\d+[.)]\s*/, '')])))
    if (t) ablaufLaeufe.set(t, await rich(t, { size: klein }))
  if (board.steps.length) {
    const cols = [0.3, 0.35, 0.35].map((f) => Math.round(width * f))
    const cell = (text: string, i: number, head = false, prefix = ''): TableCell =>
      new TableCell({
        width: { size: cols[i], type: WidthType.DXA },
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        shading: head ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F3F5' } : undefined,
        children: [
          new Paragraph({
            spacing: zeilenabstand({ size: klein }, 1.3),
            children: head ? [run(text, { bold: true, size: klein })] : [run(prefix, { bold: true, size: klein }), ...(ablaufLaeufe.get(text) ?? [])]
          })
        ]
      })
    children.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 300, after: 100 },
        children: [run('So entsteht das Tafelbild', { bold: true, size: Math.round(size * 1.05) })]
      }),
      new Table({
        width: { size: width, type: WidthType.DXA },
        columnWidths: cols,
        layout: TableLayoutType.FIXED,
        rows: [
          new TableRow({
            tableHeader: true,
            children: ['Schritt', 'Arbeitsauftrag / Impuls der Lehrkraft', 'Erwartete Beiträge → Tafel'].map((t, i) => cell(t, i, true))
          }),
          ...board.steps.map(
            (st, n) =>
              new TableRow({
                cantSplit: true,
                children: [cell(st.phase.replace(/^\s*\d+[.)]\s*/, ''), 0, false, `${n + 1}. `), cell(st.impulse, 1), cell(st.expected, 2)]
              })
          )
        ]
      })
    )
  }

  return {
    // Eigene, leere Kopf-/Fußzeile – sonst erbt Word die des letzten Blattes (01.12.2026)
    ...ohneKopfUndFuss(),
    properties: {
      page: {
        size: { width: A4_WIDTH, height: A4_HEIGHT, orientation: PageOrientation.LANDSCAPE },
        margin: {
          top: Math.round(margins.top * MM),
          bottom: Math.round(margins.bottom * MM),
          left: Math.round(margins.left * MM),
          right: Math.round(margins.right * MM)
        }
      }
    },
    children
  }
}
