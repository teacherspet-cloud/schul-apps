import { Paragraph, ParagraphChild, Table, TextRun, LineRuleType, BorderStyle } from 'docx'
import { hexColor, ImageSizer } from '../../../../shared/export/docxKit'
import { MathRasterizer } from '../../../../shared/richtext/docx'
import type { Worksheet, WsBlock } from '../../model/types'
import { PageInfo } from '../../render/PageFrame'
import type { Stars } from '../../didactics/differentiation'
import type { DeckblattBilder } from '../../render/deckblattBilder'
import type { WordSeitenAuswahl } from '../wordSeiten'

export interface WorksheetDocxDeps {
  logo: string | null
  schoolName: string
  sizer: ImageSizer
  raster: MathRasterizer
  /** Farbstreifen mit senkrechtem Text als PNG (für die Seitenleiste) */
  sidebar: (text: string, color: string, widthMm: number, heightMm: number) => Promise<string>
  /** Selbst gestaltete Piktogramme (Kennung → PNG-data:-URL); leer = mitgelieferte Symbole */
  pictograms?: Record<string, string>
  /**
   * Das Deckblatt als Bilder (Paket 11, render/deckblattBilder.tsx). Fehlt es, hat das
   * Word-Dokument kein Deckblatt – so wie vor Paket 11.
   */
  deckblatt?: DeckblattBilder
}

export interface WorksheetDocxOptions {
  sheetIds: string[]
  includeKey: boolean
  keyOnly?: boolean
  /** Tafelbild-Seite für die Lehrkraft anhängen */
  includeBoard?: boolean
  /** Diktate (30.11.2026): Vorlesetext und Hinweise vor den Schülerseiten (nur Ausgaben für die Lehrkraft) */
  includeDiktat?: boolean
  /** Nur die Inhalte dieser Seiten (Seitenauswahl, export/wordSeiten.ts) */
  seiten?: WordSeitenAuswahl
}

export type Child = Paragraph | Table
export const EMU_MM = 36000
/** Auflösung, mit der Gitternetze und QR-Codes für Word gerastert werden (ca. 200 dpi) */
export const PX_PER_MM = 8
/** Bildmaße in Word rechnen in Bildpunkten zu 96 dpi */
export const PX_MM = 96 / 25.4

/** Aufhellen einer Farbe für Hintergründe (Mischung mit Weiß). */
export function tint(hex: string, amount: number): string {
  const h = hexColor(hex)
  const mix = (i: number): string =>
    Math.round(parseInt(h.slice(i, i + 2), 16) * amount + 255 * (1 - amount))
      .toString(16)
      .padStart(2, '0')
  return `${mix(0)}${mix(2)}${mix(4)}`.toUpperCase()
}

export interface Ctx {
  ws: Worksheet
  info: PageInfo
  deps: WorksheetDocxDeps
  size: number
  accent: string
  font: string
  contentWidth: number
  key: boolean
  /** Niveaustufe dieses Blattes */
  sheetStars?: Stars
  /** Deutsche Entsprechungen im Hilfsblatt? Entschieden in `didactics/phraseRules.ts` */
  phraseGerman: boolean
  /**
   * Materialnummern M1, M2 … wie am Bildschirm (render/SheetPages.tsx). Bis zum 27.09.2026
   * fehlten sie in Word ganz: Eine Aufgabe „mithilfe von M2" hatte dort kein M2.
   */
  materialNumbers: Map<string, string>
  /** Echte Word-Fußnoten des ganzen Dokuments (Blattoptionen „Fußnoten", 01.10.2026) */
  fussnoten?: WordFussnoten
  /** Textmarke am Ende dieses Blattes – für „Seite x / Gesamt" in der Fußzeile (01.12.2026) */
  seitenMarke?: string
  /** Alle Bausteine des Blattes (Hörtext-Fundstellen in der Angabenzeile, wie in der Vorschau) */
  blattBausteine?: WsBlock[]
}

/**
 * Sammelstelle der Word-Fußnoten (01.10.2026). Word zählt Fußnoten durch das ganze Dokument;
 * die App beginnt je Material bei ¹. Deshalb trägt jede Fußnote ein EIGENES Zeichen
 * (`w:customMarkFollows`) – `marken` hält es je Fußnote fest, `fussnotenZeichen` (aufbau.ts)
 * setzt es nach dem Packen in document.xml und footnotes.xml ein.
 */
export interface WordFussnoten {
  naechste: number
  eintraege: Record<number, { children: Paragraph[] }>
  marken: Map<number, string>
}

/** „M2 " vor Titel oder Bildunterschrift – dieselbe Nummer wie am Bildschirm */
export const materialNo = (ctx: Ctx, blockId: string): ParagraphChild[] => {
  const n = ctx.materialNumbers.get(blockId)
  /*
   * Gerahmt wie in der Vorschau (`.ws-material-no`: dünner Rahmen, 0,85em, nicht fett – 01.12.2026). Geschützte
   * Leerzeichen innen geben dem Rahmen Luft; der Abstand zum Titel steht außerhalb.
   */
  return n
    ? [
        new TextRun({
          text: `\u00A0${n}\u00A0`,
          size: Math.round(ctx.size * 0.85),
          border: { style: BorderStyle.SINGLE, size: 6, color: 'auto', space: 0 }
        }),
        new TextRun({ text: '\u00A0 ', size: ctx.size })
      ]
    : []
}

/**
 * Zeilenabstand wie im Stylesheet (01.12.2026): CSS `line-height: f` heißt „Zeile = f × Schriftgröße". In Word ist das
 * „mindestens f × Schriftgröße" (twips = pt × 20) – unabhängig von der Schriftart, anders als Words „mehrfach", das auf
 * der eigenen Zeilenhöhe der Schrift aufsetzt. Mindestens statt genau, damit Formeln und Bilder in der Zeile Platz haben.
 */
export function zeilenabstand(ctx: Pick<Ctx, 'size'>, faktor: number): { line: number; lineRule: typeof LineRuleType.AT_LEAST } {
  return { line: Math.round(faktor * (ctx.size / 2) * 20), lineRule: LineRuleType.AT_LEAST }
}
