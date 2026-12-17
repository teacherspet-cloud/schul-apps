/**
 * Escape Room digital freigeben (Etappe 4, 17.12.2026): Codes, Hilfekarten und Aufgaben je Rätsel gehen getrennt an den
 * Server (dort bleiben sie), das Schülerblatt bekommt Stufen-Marken – der Server schickt nur die Seiten bis zum erreichten
 * Rätsel (shared/escapeDigital.ts). Die Hilfekarten-Seite fällt weg: Tipps gibt es am Schloss, Rätsel für Rätsel.
 */
import { ENDE_MARKE, stufenMarke, type EscapeFreigabe, type EscapeLegen } from '@shared/escapeDigital'
import { plainText } from '../../../shared/richtext/parse'
import { escapeKette } from '../didactics/escape'
import { zeige } from '../didactics/escapeBasis'
import type { EscapeMaterial, Sheet } from '../model/types'
import { escapeDataUrl, graphZeichnung } from '../render/escapeSvg'
import { taskNumbersFor } from '../render/SheetPages'

/** Ist das Blatt ein Escape Room mit mindestens einem Rätsel? */
export const istEscapeBlatt = (sheet: Sheet): boolean => sheet.blocks.some((b) => b.type === 'escape' && b.rolle === 'raetsel')

/** Codes, Schritte, Hilfekarten und Aufgabennummern je Rätsel (Reihenfolge des Blatts) */
export function escapeFreigabeDaten(sheet: Sheet): EscapeFreigabe | null {
  const { glieder } = escapeKette(sheet.blocks)
  if (!glieder.length || glieder.some((g) => !g.code)) return null
  const nummern = taskNumbersFor(sheet)
  const raetsel: EscapeFreigabe['raetsel'] = glieder.map((g) => ({ nr: g.nr, titel: g.titel, code: g.code, schritte: '', tipps: [], aufgaben: [] }))
  let aktuell = -1
  for (const b of sheet.blocks) {
    if (b.type === 'escape' && b.rolle === 'raetsel') {
      aktuell = glieder.findIndex((g) => g.raetselId === b.id)
      if (aktuell >= 0) raetsel[aktuell].schritte = plainText(b.text)
      continue
    }
    if (aktuell < 0) continue
    if (b.type === 'escape' && b.rolle === 'material' && b.material) {
      const legen = legeMaterial(b.material)
      if (legen) raetsel[aktuell] = { ...raetsel[aktuell], legen }
    }
    if (b.type === 'task' && nummern.has(b.id)) raetsel[aktuell].aufgaben.push(nummern.get(b.id)!)
    if (b.type === 'scaffold' && b.variant === 'hilfekarten') raetsel[aktuell].tipps.push(...b.items.map((x) => plainText(x).trim()).filter(Boolean))
  }
  return { raetsel }
}

const anzeige = (t: string): string => plainText(zeige(t)).trim()

/** Legematerial ohne Lösung (Etappe 5): Domino ohne Kette, Trio mit fertigen Graphenbildern statt Termen */
export function legeMaterial(m: EscapeMaterial): EscapeLegen | undefined {
  if (m.art === 'domino')
    return { art: 'domino', karten: m.karten.map((k) => ({ links: anzeige(k.links), rechts: anzeige(k.rechts), buchstabe: k.buchstabe })) }
  if (m.art === 'trio')
    return {
      art: 'trio',
      terme: m.terme.map((t) => ({ marke: t.marke, term: anzeige(t.term) })),
      graphen: m.graphen.map((g) => ({ ziffer: g.ziffer, bild: escapeDataUrl(graphZeichnung(g.term, m.fenster, g.ziffer, { x: m.xName, y: m.yName })) })),
      situationen: m.situationen.map((x) => ({ marke: x.marke, text: anzeige(x.text) }))
    }
  return undefined
}

/**
 * Stufen-Marken ins Schülerblatt: vor der ersten Seite jedes Rätsels ab Nr. 2 und hinter der letzten Rätselseite. Die
 * Seite mit den Hilfekarten entfällt (die Tipps vergibt der Server). Seiten sind Geschwister im <body>.
 */
export function escapeStufenHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('.ws-helpcards-page').forEach((e) => (e.closest('.ws-page') ?? e).remove())
  const seiten = [...doc.querySelectorAll<HTMLElement>('.ws-page')]
  let letzte: HTMLElement | null = null
  const gesetzt = new Set<number>()
  for (const s of seiten) {
    if (s.querySelector('.ws-credits-page')) continue
    const nr = Math.min(...[...s.querySelectorAll('[data-escape-nr]')].map((e) => Number(e.getAttribute('data-escape-nr'))).filter((n) => n > 1), Infinity)
    if (Number.isFinite(nr) && !gesetzt.has(nr)) {
      gesetzt.add(nr)
      s.before(doc.createComment(stufenMarke(nr).slice(4, -3)))
    }
    letzte = s
  }
  if (!letzte) return html
  letzte.after(doc.createComment(ENDE_MARKE.slice(4, -3)))
  return `<!doctype html>${doc.documentElement.outerHTML}`
}
