/**
 * Rollenspiel digital freigeben (Etappe 4, 18.12.2026; shared/rollenspielDigital.ts): Rollen, Karten und Steckbriefe
 * gehen getrennt an den Server (dort bleiben sie); ins Schülerblatt kommen Marken um jede Rollenkarte und um die Karte
 * „So ist es tatsächlich ausgegangen" – der Server verdeckt damit fremde Karten, ohne Seiten oder Felder zu entfernen.
 */
import { RS_ENDE, RS_KARTE, RS_NACH, type RollenspielFreigabe } from '@shared/rollenspielDigital'
import { plainText } from '../../../shared/richtext/parse'
import { istRollenspielBlatt } from '../didactics/rollenspiel'
import type { Sheet, TaskBlock, WsBlock, Worksheet } from '../model/types'
import { taskNumbersFor } from '../render/SheetPages'

const KARTE = /^rolle(\d+)$/

/** Ist das Blatt ein Rollenspiel mit Rollenkarten? */
export const istRollenspielFreigabe = (ws: Worksheet, sheet: Sheet): boolean =>
  istRollenspielBlatt(ws.meta) && sheet.blocks.some((b) => KARTE.test(b.ref ?? ''))

/** Gemeinsam auszufüllen: Ergebnis-/Verhandlungs-/Gesprächsbogen, Beobachtungsbogen, Text- und Faktencheck */
const GEMEINSAM =
  /^\s*\*\*\s*(Ergebnisbogen|Verhandlungsbogen|Gesprächsbogen|Unser Ergebnis|Our result|Beobachtungsbogen|Observation sheet|Textcheck|Text check|Faktencheck)/i

/** Name aus dem Kartentitel: „Rollenkarte: Stanley, 14 ★★" → „Stanley" */
export function rollenNameAusTitel(titel: string): string {
  return titel
    .replace(/^[^:]*:\s*/, '')
    .replace(/[\s★☆]+$/u, '')
    .replace(/,\s*\d[^,]*$/, '')
    .replace(/\s*·.*$/, '')
    .trim()
}

const titelVon = (b: WsBlock): string => ('title' in b && typeof b.title === 'string' ? b.title : '')
const textVon = (b: WsBlock): string => ('body' in b && typeof b.body === 'string' ? plainText(b.body) : '')

/** Welche Bausteine zu welcher Rolle gehören (Karte und ein Porträt direkt davor) und welche erst nach dem Spiel kommen */
export function rollenBausteine(sheet: Sheet): { karten: Map<string, number>; nach: Set<string> } {
  const karten = new Map<string, number>()
  const nach = new Set<string>()
  const bl = sheet.blocks
  const zahl = bl.filter((b) => KARTE.test(b.ref ?? '')).length
  bl.forEach((b, i) => {
    const m = KARTE.exec(b.ref ?? '')
    const nr = m ? Number(m[1]) : b.ref === 'moderation' ? zahl + 1 : 0
    if (nr) {
      karten.set(b.id, nr)
      if (i > 0 && bl[i - 1].type === 'image') karten.set(bl[i - 1].id, nr)
    }
    if (b.ref === 'ausgang') {
      nach.add(b.id)
      for (let k = i + 1; k < bl.length && bl[k].type === 'image'; k++) nach.add(bl[k].id)
    }
  })
  return { karten, nach }
}

/** Rollen, Situation, gemeinsame Bögen und Steckbriefe für den Server */
export function rollenspielFreigabeDaten(ws: Worksheet, sheet: Sheet, ki: boolean): RollenspielFreigabe | null {
  if (!istRollenspielFreigabe(ws, sheet)) return null
  const fach = ws.meta.subjectId === 'englisch' || ws.meta.subjectId === 'deutsch' || ws.meta.subjectId === 'geschichte' ? ws.meta.subjectId : null
  if (!fach) return null
  const { karten } = rollenBausteine(sheet)
  const lekt = ws.meta.rollenspiel?.lektuere
  const figuren = lekt?.bestaetigt ? lekt.steckbrief?.figuren ?? [] : []
  const klein = (t: string): string => t.toLowerCase().trim()
  const rollen = sheet.blocks
    .filter((b) => karten.has(b.id) && b.type !== 'image')
    .sort((a, b) => karten.get(a.id)! - karten.get(b.id)!)
    .map((b) => {
      const nr = karten.get(b.id)!
      const name = b.ref === 'moderation' ? 'Moderation' : rollenNameAusTitel(titelVon(b)) || `Rolle ${nr}`
      const fig = figuren.find((x) => klein(x.name) && (klein(name).includes(klein(x.name)) || klein(x.name).includes(klein(name))))
      return { name, karte: [titelVon(b), textVon(b)].filter(Boolean).join('\n'), ...(fig ? { figur: fig.text } : {}) }
    })
  const situation = sheet.blocks.find((b) => b.ref === 'situation' || b.ref === 'ausgangslage')
  const nummern = taskNumbersFor(sheet)
  const gemeinsam = sheet.blocks
    .filter((b): b is TaskBlock => b.type === 'task' && GEMEINSAM.test(b.instruction) && nummern.has(b.id))
    .map((b) => nummern.get(b.id)!)
  return {
    fach,
    ...(fach === 'englisch' ? { en: true } : {}),
    ...(ws.meta.grade ? { jahrgang: ws.meta.grade } : {}),
    titel: ws.meta.topic ?? '',
    situation: situation ? [titelVon(situation), textVon(situation)].filter(Boolean).join('\n') : '',
    rollen: rollen.map((r, i) => ({ nr: i + 1, ...r })),
    gemeinsam,
    ki,
    ...(lekt?.werk ? { werk: lekt.werk } : {}),
    ...(lekt?.stelle ? { stelle: lekt.stelle } : {}),
    ...(lekt?.bestaetigt && lekt.steckbrief?.handlung ? { handlung: lekt.steckbrief.handlung } : {}),
    ...(sheet.blocks.some((b) => b.ref === 'ausgang') ? { ausgang: true } : {})
  }
}

/**
 * Marken ins Schülerblatt: um den INHALT jedes Bausteins einer Rollenkarte (bzw. „nach dem Spiel"), damit der Rahmen
 * und damit Seiten und Felder stehen bleiben. Ein über Seiten laufender Baustein hat mehrere Stücke – jedes bekommt sie.
 */
export function rollenspielMarkenHtml(html: string, sheet: Sheet): string {
  const { karten, nach } = rollenBausteine(sheet)
  if (!karten.size && !nach.size) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const umschliessen = (el: Element, start: string): void => {
    el.insertBefore(doc.createComment(start.slice(4, -3)), el.firstChild)
    el.appendChild(doc.createComment(RS_ENDE.slice(4, -3)))
  }
  doc.querySelectorAll<HTMLElement>('[data-fluss], [data-free-block]').forEach((el) => {
    const id = el.getAttribute('data-fluss') ?? el.getAttribute('data-free-block') ?? ''
    const nr = karten.get(id)
    if (nr) umschliessen(el, RS_KARTE(nr))
    else if (nach.has(id)) umschliessen(el, RS_NACH)
  })
  return `<!doctype html>${doc.documentElement.outerHTML}`
}
