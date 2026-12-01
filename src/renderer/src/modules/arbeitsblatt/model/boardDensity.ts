import type { BoardPlan } from './types'

/** Viel Text → kleinere Schrift, damit Tafel und Ablauf auf eine A4-Seite passen. */
export function boardDensity(board: BoardPlan): 'normal' | 'compact' | 'dense' {
  // Mit Bild zählt nur der Ablauf unter der Tafel
  if (board.bild) return board.steps.reduce((n, s) => n + s.phase.length + s.impulse.length + s.expected.length + 40, 0) > 900 ? 'compact' : 'normal'
  const chars =
    board.title.length +
    board.conclusion.length +
    board.sections.reduce((n, s) => n + s.heading.length + s.points.join('').length + 20 * s.points.length + (s.sketch?.length ?? 0), 0) +
    board.steps.reduce((n, s) => n + s.phase.length + s.impulse.length + s.expected.length + 40, 0)
  return chars > 2200 ? 'dense' : chars > 1500 ? 'compact' : 'normal'
}

/** Schriftgröße der Tafelbild-Seite je Dichte (`.ws-board-page`, `.ws-board-compact`, `.ws-board-dense` in ws.css) */
export const BOARD_SCHRIFT_PT = { normal: 11, compact: 10, dense: 9 } as const
