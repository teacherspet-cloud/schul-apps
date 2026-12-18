/**
 * Ablenkerseiten im Suchmodus (18.12.2026): Liegen alle Rätselseiten gemischt aus, könnte eine Gruppe die Codes auf den
 * Seitenköpfen einfach ablesen und Rätsel überspringen. Darum liegen zu jedem Code, der eine Seite öffnet, Seiten mit
 * einem TYPISCHEN FEHLCODE dabei (Reihenfolge vertauscht, Sortierrichtung umgedreht, eine Stelle verrechnet). Wer dort
 * landet, liest „Sackgasse" und einen Hinweis auf genau diesen Fehler.
 *
 * Der Ablenker trägt denselben Titel wie die echte nächste Seite – am Titel lässt sich die richtige Seite nicht erkennen.
 * Digital fällt er weg (dort prüft das Schloss den Code).
 */
import type { Rng } from '../../vokabeltest/model/random'
import type { EscapeForm } from '../model/types'
import { alsDu } from './escapeBasis'

export type AblenkerArt = 'reihenfolge' | 'richtung' | 'ziffer'

export interface AblenkerCode {
  code: string
  art: AblenkerArt
}

const istZahl = (c: string): boolean => /^\d+$/.test(c)

/** Zwei benachbarte, verschiedene Zeichen tauschen (zufällige Stelle) */
function tausche(code: string, rng: Rng): string | null {
  const stellen = [...code].map((_, i) => i).filter((i) => i + 1 < code.length && code[i] !== code[i + 1])
  if (!stellen.length) return null
  const i = stellen[Math.floor(rng() * stellen.length)]
  return code.slice(0, i) + code[i + 1] + code[i] + code.slice(i + 2)
}

/** Eine Ziffer um ±1 bis ±3 verändern (eine verrechnete Teilaufgabe) */
function verrechne(code: string, rng: Rng): string {
  const i = Math.floor(rng() * code.length)
  const alt = Number(code[i])
  const kandidaten = [1, 2, 3, -1, -2, -3].map((d) => alt + d).filter((z) => z >= 0 && z <= 9 && !(i === 0 && z === 0))
  const z = kandidaten[Math.floor(rng() * kandidaten.length)] ?? (alt + 1) % 10
  return code.slice(0, i) + z + code.slice(i + 1)
}

/**
 * Ein typischer Fehlcode zu `code` (Code des Rätsels der Form `form`), der keiner der `belegt`en Codes ist.
 * Sortieren/Domino: rückwärts gelesen; Lückentext: zwei Begriffe vertauscht; Wortcodes: zwei Buchstaben vertauscht;
 * sonst abwechselnd vertauscht oder eine Stelle verrechnet.
 */
export function ablenkerCode(code: string, form: EscapeForm | undefined, rng: Rng, belegt: Set<string>): AblenkerCode | null {
  const c = code.toUpperCase()
  if (c.length < 2) return null
  const frei = (k: string | null): k is string => Boolean(k) && !belegt.has(k!) && k !== c && !(istZahl(k!) && k!.startsWith('0'))
  const versuche: AblenkerCode[] = []
  if (form === 'sortieren' || form === 'domino' || form === 'zuordnung' || form === 'zeitstrahl')
    versuche.push({ code: [...c].reverse().join(''), art: 'richtung' })
  for (let v = 0; v < 12; v++) {
    const ziffer = istZahl(c) && form !== 'luecken' && (rng() < 0.5 || v >= 6)
    const k = ziffer ? verrechne(c, rng) : tausche(c, rng)
    if (k) versuche.push({ code: k, art: ziffer ? 'ziffer' : 'reihenfolge' })
  }
  return versuche.find((x) => frei(x.code)) ?? null
}

/** Hinweis auf der Ablenkerseite (für Gruppen; Einzelarbeit per alsDu) */
export function ablenkerHinweis(a: AblenkerCode, wort: boolean, einzel: boolean, ohneRechnen = false): string {
  const zeichen = wort ? 'Buchstaben' : 'Ziffern'
  const kern =
    a.art === 'richtung'
      ? 'Euer Code ist genau umgedreht. Lest noch einmal, in welche Richtung sortiert oder gelegt wird – und von wo ihr den Code ablest.'
      : a.art === 'reihenfolge'
      ? `Die ${zeichen} stimmen, aber nicht ihre Reihenfolge. Lest noch einmal genau, in welcher Reihenfolge der Code gebildet wird.`
      : ohneRechnen
      ? 'Fast! Eine Stelle eures Codes stimmt nicht. Prüft noch einmal genau den Schritt, der diese Stelle liefert – die Tür, die Zeile oder die Angabe.'
      : 'Fast! Eine Stelle eures Codes stimmt nicht. Prüft eure Rechnungen noch einmal Schritt für Schritt – vor allem die Rechnung, die diese Stelle liefert.'
  const text = `**Sackgasse!** Dieser Weg führt nicht weiter. ${kern} Geht zurück zu der Seite, deren Code ihr gerade gebildet habt.`
  return einzel ? alsDu(text) : text
}

/** Für die Lehrkraft: woher der Fehlcode kommt */
export function ablenkerHerleitung(a: AblenkerCode, statt: string, ohneRechnen = false): string {
  const warum =
    a.art === 'richtung'
      ? 'Richtung umgedreht'
      : a.art === 'reihenfolge'
      ? 'Reihenfolge vertauscht'
      : ohneRechnen
      ? 'eine Stelle falsch'
      : 'eine Stelle verrechnet'
  return `Ablenkerseite: Sackgasse statt CODE ${statt} (${warum})`
}
