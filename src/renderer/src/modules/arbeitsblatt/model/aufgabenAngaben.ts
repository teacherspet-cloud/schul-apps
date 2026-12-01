/**
 * Angabenzeile der Lehrkraft unter einer Aufgabe im Lösungsteil – EINE Zusammenstellung für Vorschau/PDF
 * (render/baustein/aufgabe.tsx) und Word (export/docx/aufgaben.ts), 01.12.2026. Word nannte bis dahin nur AFB und
 * Operator; Stufe, Hörtext-Fundstellen, Items, Punkte und Minuten fehlten.
 */
import { stufenZeile } from '../../../shared/verstehen/anzeige'
import { fundstellen, hoertextZu, hoerzeit } from '../../../shared/verstehen/hoerzeit'
import { taskItems } from './items'
import type { TaskBlock, WsBlock } from './types'

export function aufgabenAngaben(block: TaskBlock, blattBausteine?: WsBlock[]): string {
  const stufe = stufenZeile(block)
  // Hörverstehen (01.10.2026): wo im Hörtext die Antworten stehen – „a) ab 0:45" aus der Aufnahme, sonst geschätzt
  const hoertext = blattBausteine ? hoertextZu(block, blattBausteine) : undefined
  const fund = hoertext ? fundstellen(block, hoertext, hoerzeit(hoertext)) : []
  return [
    block.afb ? `AFB ${block.afb}` : '',
    stufe,
    fund.length ? `Hörtext: ${fund.join(' · ')}` : '',
    block.operator ? `Operator: ${block.operator}` : '',
    /* Zahl der einzeln bewerteten Einheiten – sonst muss die Lehrkraft beim Korrigieren nachzählen, ob die Punkte zur
       Aufgabe passen. Erst ab zwei: Bei einer offenen Aufgabe wäre „1 Item" nur Rauschen. */
    taskItems(block) > 1 ? `${taskItems(block)} Items` : '',
    block.points ? `${block.points} Punkte` : '',
    block.minutes ? `ca. ${block.minutes} Min.` : ''
  ]
    .filter(Boolean)
    .join(' · ')
}
