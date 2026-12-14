import { AlignmentType, BorderStyle, HeightRule, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, VerticalAlign, WidthType } from 'docx'
import { imageRun, MM, RED, run, writingLines } from '../../../../shared/export/docxKit'
import { imageSizeFromDataUrl } from '../../../../shared/imageSize'
import { linieMmFuerMeta } from '../../didactics/schreibraum'
import { gitterTreffer, gitterWoerter, gitterZeilen, STANDARD_HOEHE, zeilenVon } from '../../model/gestaltet'
import type { GestaltetBlock, GestaltetFeld } from '../../model/types'
import { Child, Ctx, tint } from './grundlagen'
import { rich, richRun } from './kopf'

/**
 * Freier Baustein „Gestaltet" in Word (14.12.2026) – dieselben Zeilen und Felder wie auf dem Blatt (render/baustein/
 * gestaltet.tsx) als Tabelle; Karten mit gestrichelten Schneidelinien, Lösungen rot nur im Lösungsblatt.
 */
export async function gestaltetDocx(ctx: Ctx, block: GestaltetBlock, nummer?: number): Promise<Child[]> {
  const key = ctx.key
  const spalten = Math.min(6, Math.max(1, block.spalten || 1))
  const spalteDxa = Math.floor(ctx.contentWidth / spalten)
  const linieMm = linieMmFuerMeta(ctx.ws.meta)
  const strich = (gestrichelt: boolean, ohne: boolean) => {
    const l = ohne
      ? { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
      : { style: gestrichelt ? BorderStyle.DASHED : BorderStyle.SINGLE, size: 6, color: '555555' }
    return { top: l, bottom: l, left: l, right: l }
  }
  const loesung = async (f: GestaltetFeld): Promise<Paragraph[]> =>
    key && f.loesung ? [new Paragraph({ children: await richRun(ctx, f.loesung, { color: RED, bold: true, size: ctx.size - 1 }) })] : []

  const inhalt = async (f: GestaltetFeld, breiteMm: number): Promise<Child[]> => {
    const hoehe = f.hoeheMm ?? STANDARD_HOEHE[f.art]
    const text = f.text ? await rich(ctx, f.text) : []
    switch (f.art) {
      case 'text':
      case 'sprechblase':
        return [...text, ...(await loesung(f))]
      case 'linien':
        return [...text, ...(key && f.loesung ? await loesung(f) : writingLines(Math.max(1, Math.round(hoehe / linieMm)), 0, 0, linieMm))]
      case 'kaestchen':
      case 'leer':
        return [...text, ...(await loesung(f))]
      case 'luecke':
        return [
          new Paragraph({
            children: [
              ...(f.text ? await richRun(ctx, f.text) : []),
              run(' '),
              ...(key && f.loesung ? await richRun(ctx, f.loesung, { color: RED, bold: true }) : [run('_______________')])
            ]
          })
        ]
      case 'bild': {
        if (!f.bild?.dataUrl) return [new Paragraph('')]
        const dim = imageSizeFromDataUrl(f.bild.dataUrl) ?? { width: 400, height: 300 }
        const pxMm = 96 / 25.4
        const s = Math.min(((breiteMm - 4) * pxMm) / dim.width, (hoehe * pxMm) / dim.height)
        return [new Paragraph({ alignment: AlignmentType.CENTER, children: [imageRun(f.bild.dataUrl, dim.width * s, dim.height * s)] })]
      }
      case 'gitter': {
        const g = gitterZeilen(f.text)
        if (!g.length) return [new Paragraph('')]
        const treffer = key ? gitterTreffer(g, gitterWoerter(f.loesung ?? '')) : new Set<string>()
        const zelle = Math.round(7 * MM)
        const rand = { style: BorderStyle.SINGLE, size: 4, color: '999999' }
        return [
          new Table({
            alignment: AlignmentType.CENTER,
            layout: TableLayoutType.FIXED,
            columnWidths: g[0].map(() => zelle),
            rows: g.map(
              (z, i) =>
                new TableRow({
                  height: { value: zelle, rule: HeightRule.EXACT },
                  children: z.map(
                    (c, j) =>
                      new TableCell({
                        width: { size: zelle, type: WidthType.DXA },
                        ...(treffer.has(`${i},${j}`) ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FDE2E2' } } : {}),
                        verticalAlign: VerticalAlign.CENTER,
                        borders: { top: rand, bottom: rand, left: rand, right: rand },
                        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [run(c || ' ', { bold: true, font: 'Courier New' })] })]
                      })
                  )
                })
            )
          }),
          ...(await loesung(f))
        ]
      }
    }
  }

  const out: Child[] = []
  if (block.title || nummer !== undefined)
    out.push(
      new Paragraph({
        keepNext: true,
        spacing: { after: 60 },
        children: [
          ...(nummer !== undefined ? [run(`${nummer}  `, { bold: true })] : []),
          ...(block.title ? await richRun(ctx, block.title, { bold: true }) : [])
        ]
      })
    )
  if (block.anweisung)
    out.push(
      new Paragraph({
        keepNext: true,
        spacing: { after: 100 },
        children: [...(block.karten ? [run('✂  ', { color: '666666' })] : []), ...(await richRun(ctx, block.anweisung))]
      })
    )
  const zeilen = zeilenVon(block.felder, spalten)
  const rows: TableRow[] = []
  for (const zeile of zeilen) {
    const hoeheMm = Math.max(0, ...zeile.map((f) => (['kaestchen', 'leer', 'bild', 'sprechblase'].includes(f.art) ? f.hoeheMm ?? STANDARD_HOEHE[f.art] : 0)))
    const zellen: TableCell[] = []
    let belegt = 0
    for (const f of zeile) {
      const span = Math.min(spalten - belegt, Math.max(1, f.breite ?? 1))
      belegt += span
      const ohne = !block.karten && (f.rahmen ?? (f.art === 'text' ? 'ohne' : 'voll')) === 'ohne'
      const gestrichelt = Boolean(block.karten) || f.rahmen === 'gestrichelt'
      const kinder = await inhalt(f, (span * spalteDxa) / MM)
      zellen.push(
        new TableCell({
          columnSpan: span,
          width: { size: span * spalteDxa, type: WidthType.DXA },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          borders: strich(gestrichelt, ohne),
          ...(f.betont ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: tint(ctx.accent, 0.12) } } : {}),
          children: kinder.length ? kinder : [new Paragraph('')]
        })
      )
    }
    // Restspalten einer kurzen Zeile leer und ohne Rahmen
    for (; belegt < spalten; belegt++)
      zellen.push(new TableCell({ width: { size: spalteDxa, type: WidthType.DXA }, borders: strich(false, true), children: [new Paragraph('')] }))
    rows.push(
      new TableRow({ cantSplit: true, ...(hoeheMm ? { height: { value: Math.round(hoeheMm * MM), rule: HeightRule.ATLEAST } } : {}), children: zellen })
    )
  }
  if (rows.length)
    out.push(
      new Table({
        width: { size: spalteDxa * spalten, type: WidthType.DXA },
        columnWidths: Array(spalten).fill(spalteDxa),
        layout: TableLayoutType.FIXED,
        rows
      }),
      new Paragraph({ spacing: { after: 120 }, children: [] })
    )
  return out
}
