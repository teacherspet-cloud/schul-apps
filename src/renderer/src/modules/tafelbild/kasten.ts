/**
 * Maße eines Text-Elements (Kasten, Text, Merksatz) – dieselbe Rechnung für Layout, Zeichnung und
 * Prüfung, damit nie etwas anderes gezeichnet wird, als das Layout eingeplant hat.
 */
import { formatInfo, ZEILENHOEHE, type FormatId, type Schriftart } from './formate'
import type { TbElement } from './model'
import { umbrechen } from './textsatz'

export interface KastenInhalt {
  titel?: string
  text: string
  /** Symbol oder Bild oben links im Kasten */
  mitIcon?: boolean
  typ: TbElement['typ']
}

export interface KastenSatz {
  pad: number
  titelGroesse: number
  titelZeilen: string[]
  textZeilen: string[]
  icon: number
  /** Nötige Höhe in Einheiten */
  hoehe: number
}

/** Innenabstand und Titelgröße aus dem Schriftgrad */
export const innenabstand = (typ: TbElement['typ'], g: number): number => (typ === 'text' ? g * 0.15 : g * 0.45)
/** Fett gesetzter Text ist so viel breiter als die Schätzung (svg.ts `zeilen`) */
export const FETT = 1.06
export const titelFaktor = (typ: TbElement['typ']): number => (typ === 'text' ? 1 : 1.12)

/** Setzt Überschrift und Text eines Kastens in die Breite `w` bei Schriftgrad `g` (Einheiten) */
export function kastenSatz(k: KastenInhalt, w: number, g: number, schrift: Schriftart): KastenSatz {
  const pad = innenabstand(k.typ, g)
  const gt = g * titelFaktor(k.typ)
  const icon = k.mitIcon ? g * 1.9 : 0
  const innen = Math.max(g, w - 2 * pad)
  /*
   * Überschriften zeichnet svg.ts fett – rund 6 % breiter als die Schätzung (15.12.2026, Befund Whiteboard „What makes a
   * good film review?": die erste Titelzeile reichte bis an den Rahmen). Gesetzt wird daher in der entsprechend schmaleren Breite.
   */
  const titelZeilen = k.titel?.trim() ? umbrechen(k.titel.trim(), (innen - (icon ? icon + pad * 0.6 : 0)) / FETT, gt, schrift) : []
  const textZeilen = k.text.trim() ? umbrechen(k.text.trim(), innen, g, schrift) : []
  const kopf = Math.max(titelZeilen.length * gt * ZEILENHOEHE, icon)
  const luft = titelZeilen.length && textZeilen.length ? g * 0.25 : 0
  const hoehe = 2 * pad + kopf + luft + textZeilen.length * g * ZEILENHOEHE
  return { pad, titelGroesse: gt, titelZeilen, textZeilen, icon, hoehe }
}

export const kastenInhalt = (e: TbElement): KastenInhalt => ({
  titel: e.titel,
  text: e.text,
  mitIcon: Boolean(e.typ === 'kasten' && (e.symbol || e.bild)),
  typ: e.typ
})

/**
 * Nach einer Textänderung: Schrift so wählen, dass der Text in den Kasten passt (nicht unter die
 * Notfallschrift); reicht das nicht, wächst der Kasten nach unten.
 */
export function passeEin(e: TbElement, format: FormatId, schrift: Schriftart): TbElement {
  if (e.typ !== 'kasten' && e.typ !== 'text' && e.typ !== 'merksatz') return e
  const f = formatInfo(format)
  const W = f.breite
  const H = f.hoehe
  const start = Math.max(e.schrift ?? f.schrift.text, f.schrift.notfall)
  let g = Math.min(start, f.schrift.text * (e.typ === 'text' && !e.titel ? 1.4 : 1))
  let s = kastenSatz(kastenInhalt(e), e.w * W, g * H, schrift)
  // Kleiner bis zur Notfallschrift; reicht das nicht, wächst der Kasten (höchstens bis zum Rand)
  while (s.hoehe > e.h * H && g > f.schrift.notfall) {
    g = Math.max(f.schrift.notfall, g * 0.94)
    s = kastenSatz(kastenInhalt(e), e.w * W, g * H, schrift)
  }
  return { ...e, schrift: g, h: Math.min(Math.max(e.h, s.hoehe / H), Math.max(e.h, 1 - e.y)) }
}

/**
 * Passt der Inhalt nicht mehr in den gespeicherten Kasten? (02.12.2026, Befund Flipchart „Dreiecke sicher konstruieren":
 * Das nachträglich gesetzte Blitz-Symbol nahm der Überschrift Breite, sie brach um, der letzte Stichpunkt stand unter dem
 * Rahmen.) Jede Änderung am Inhalt ohne `passeEin` – Heilung beim Öffnen, ältere Programme, Übernahmen – fängt das ab.
 */
export function passtNicht(e: TbElement, format: FormatId, schrift: Schriftart): boolean {
  if ((e.typ !== 'kasten' && e.typ !== 'text' && e.typ !== 'merksatz') || !e.h) return false
  const f = formatInfo(format)
  const g = (e.schrift ?? f.schrift.text) * f.hoehe
  return kastenSatz(kastenInhalt(e), e.w * f.breite, g, schrift).hoehe > e.h * f.hoehe + 0.5
}

/**
 * Inhalt in den VORHANDENEN Kasten bringen, ohne das Layout zu stören (02.12.2026): nur die Schrift dieses Kastens
 * verkleinern – nie vergrößern (anders als `passeEin`, das bis zur Notfallschrift des Formats anhebt und den Kasten dann
 * wachsen lässt; auf einer schon eng gesetzten Flipchart wuchs er so in den Kasten darunter). Erst wenn auch die halbe
 * Schrift nicht reicht, wächst der Kasten nach unten (bis zum Rand der Fläche).
 */
export function einpassen(e: TbElement, format: FormatId, schrift: Schriftart): TbElement {
  if (!passtNicht(e, format, schrift)) return e
  const f = formatInfo(format)
  const start = e.schrift ?? f.schrift.text
  let g = start
  let s = kastenSatz(kastenInhalt(e), e.w * f.breite, g * f.hoehe, schrift)
  while (s.hoehe > e.h * f.hoehe && g > start * 0.5) {
    g *= 0.95
    s = kastenSatz(kastenInhalt(e), e.w * f.breite, g * f.hoehe, schrift)
  }
  return { ...e, schrift: g, h: Math.min(Math.max(e.h, s.hoehe / f.hoehe), Math.max(e.h, 1 - e.y)) }
}

/**
 * Muss in diesem Element ein Wort getrennt werden (15.12.2026, Befund Klapptafel/Flipchart „How can I review Project Hail
 * Mary?")? Die gesetzten Zeilen ergeben dann andere Wörter als der Text. Gespeicherte Tafeln mit getrennten Wörtern setzt
 * das Blatt beim Neuzeichnen neu (tafelbildApp.ts › tafelbildAktualisieren).
 */
export function trenntWort(e: TbElement, format: FormatId, schrift: Schriftart): boolean {
  if ((e.typ !== 'kasten' && e.typ !== 'text' && e.typ !== 'merksatz') || !e.w) return false
  const f = formatInfo(format)
  const s = kastenSatz(kastenInhalt(e), e.w * f.breite, (e.schrift ?? f.schrift.text) * f.hoehe, schrift)
  const woerter = (t: string): string => t.split(/\s+/).filter(Boolean).join(' ')
  return woerter(s.titelZeilen.join(' ')) !== woerter(e.titel?.trim() ?? '') || woerter(s.textZeilen.join(' ')) !== woerter(e.text)
}
