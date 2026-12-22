/*
 * META-SCHLUSSSCHLOSS (22.12.2026, abgestimmt „ab Stufe 4, alle Fächer" und „nie ein Jahr als Schlusscode"):
 * Das letzte Schloss öffnet nicht das Ergebnis des letzten Rätsels allein, sondern ein Code aus je einer Ziffer früherer
 * Codes und – dahinter – diesem Ergebnis. Damit lässt sich kein Rätsel überspringen, und ein Leitjahr des Themas
 * (1789, 1949 …) ist nie selbst der Schlusscode, den eine Gruppe am Schloss einfach ausprobiert.
 */
import type { Rng } from '../../vokabeltest/model/random'
import { alsDu } from './escapeBasis'

export interface MetaTeil {
  nr: number
  /** Stelle der Ziffer im Code (ab 1) */
  stelle: number
  ziffer: string
}
export interface MetaSchloss {
  code: string
  teile: MetaTeil[]
  letzte: number
}

/** Sieht wie eine Jahreszahl aus (300–2100) – als Schlusscode verboten */
export const istJahrCode = (code: string): boolean => /^\d{3,4}$/.test(code) && Number(code) >= 300 && Number(code) <= 2100

/** Ob der Raum ein Meta-Schloss bekommt: ab Stufe 4 immer, in Geschichte auch darunter, wenn der Schlusscode ein Jahr wäre */
export function metaNoetig(stufe: number, geschichte: boolean, codes: string[]): boolean {
  const letzte = codes[codes.length - 1] ?? ''
  if (codes.length < 2 || !/^\d+$/.test(letzte)) return false
  if (!codes.slice(0, -1).some((c) => /^\d+$/.test(c))) return false
  return stufe >= 4 || (geschichte && istJahrCode(letzte))
}

/** Bildet das Schloss: höchstens drei frühere Zahlencodes (die spätesten), je eine Ziffer, die erste nie 0; zusammen höchstens 9 Ziffern */
export function baueMetaSchloss(kette: { nr: number; code: string }[], rng: Rng): MetaSchloss | null {
  const letzte = kette[kette.length - 1]
  if (!letzte || !/^\d+$/.test(letzte.code)) return null
  const frueher = kette.slice(0, -1).filter((x) => /^\d+$/.test(x.code))
  if (!frueher.length) return null
  // Höchstens 9 Ziffern am Schloss (Probe-Räume 22.12.2026: 10–11 Ziffern bei langem Schlussergebnis) – mindestens ein Teil
  const wahl = frueher.slice(-Math.max(1, Math.min(3, 9 - letzte.code.length)))
  const teile: MetaTeil[] = []
  for (const x of wahl) {
    const stellen = [...x.code].map((z, i) => ({ z, i })).filter((p) => teile.length || p.z !== '0')
    if (!stellen.length) continue
    const p = stellen[Math.floor(rng() * stellen.length)]
    teile.push({ nr: x.nr, stelle: p.i + 1, ziffer: p.z })
  }
  if (!teile.length) return null
  return { code: teile.map((t) => t.ziffer).join('') + letzte.code, teile, letzte: letzte.nr }
}

const ORD = ['ersten', 'zweiten', 'dritten', 'vierten', 'fünften', 'sechsten', 'siebten', 'achten', 'neunten', 'zehnten']
const ORD_EN = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']

/** Absatz am letzten Rätsel; `name` nennt ein Rätsel so, wie es die Lernenden sehen (Nummer oder im Suchmodus der Titel) */
export function metaText(m: MetaSchloss, name: (nr: number) => string, en: boolean, einzel: boolean): string {
  if (en)
    return `**Final lock:** Your result here does not open the lock on its own. The final code is: ${m.teile
      .map((t) => `the ${ORD_EN[t.stelle - 1] ?? `${t.stelle}th`} digit of the code of ${name(t.nr)}`)
      .join(', ')} – and after that, your result of this puzzle.`
  const text = `**Schlussschloss:** Euer Ergebnis hier allein öffnet das Schloss nicht. Der Schlusscode setzt sich zusammen aus ${m.teile
    .map((t) => `der ${ORD[t.stelle - 1] ?? `${t.stelle}.`} Ziffer des Codes von ${name(t.nr)}`)
    .join(', ')} und – dahinter – eurem Ergebnis dieses Rätsels.`
  return einzel ? alsDu(text) : text
}

/** Lehrkraft: wie sich der Schlusscode ergibt */
export const metaHerleitung = (m: MetaSchloss, ergebnis: string): string =>
  `Schlussschloss: ${m.teile.map((t) => `Rätsel ${t.nr}, ${t.stelle}. Ziffer = ${t.ziffer}`).join(' · ')} · Ergebnis Rätsel ${m.letzte} = ${ergebnis} → ${
    m.code
  }`

/** Satz der Spielregeln (statt „Der Code des letzten Rätsels öffnet das Schloss.") */
export const META_REGEL = 'Notiert jeden Code: Das Schloss am Ende öffnet nur ein Code aus Teilen eurer früheren Codes.'
export const META_REGEL_EN = 'Write down every code: the final lock only opens with a code made from parts of your earlier codes.'
