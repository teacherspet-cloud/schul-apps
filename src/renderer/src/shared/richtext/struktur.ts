/**
 * Strukturformeln im Text (22.12.2026, Baustein „Strukturformel"): eine eigene Zeile aus einer oder mehreren Marken
 *   [[struktur:Ethanol]]  [[struktur:Ethansäure|skelett]]  [[struktur:Propan-2-ol|name]]
 * zeichnet die geprüften Schulmoleküle (shared/chemie/molekuele.ts) nebeneinander. Zusätze: „valenz" (Vorgabe, wenn
 * vorhanden) oder „skelett"; „name" schreibt den Namen darunter (sonst ohne – die Lernenden sollen ihn oft bestimmen).
 * Seit 22.12.2026 auch „fischer", „haworth", „sessel" (nur Stoffe mit geprüfter Vorlage, sonst Valenzstrichformel)
 * und „kreis" (Aromatenring mit Kreis statt Doppelbindungen).
 */
import { molekuelZuName } from '../../../../shared/chemie/molekuele'
import { dlVon, nameMitDL, stoffSvg, type DarstellungsArt } from '../../../../shared/chemie/projektionen'
import type { StrukturBild } from '../../../../shared/chemie/struktur'

export const DARSTELLUNGEN: DarstellungsArt[] = ['valenz', 'skelett', 'fischer', 'haworth', 'sessel']

export interface StrukturMarke {
  name: string
  art?: DarstellungsArt
  mitName: boolean
  kreis?: boolean
}

const MARKE = /\[\[struktur:([^\]|]+)((?:\|[^\]|]*)*)\]\]/g
export const STRUKTUR_ZEILE = /^\s*(?:\[\[struktur:[^\]]+\]\]\s*)+$/

export function strukturMarkenLesen(zeile: string): StrukturMarke[] {
  return [...zeile.matchAll(MARKE)].map(([, name, rest]) => {
    const zusatz = rest
      .split('|')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
    const art = zusatz.find((z) => (DARSTELLUNGEN as string[]).includes(z)) as DarstellungsArt | undefined
    return { name: name.trim(), ...(art ? { art } : {}), mitName: zusatz.includes('name'), ...(zusatz.includes('kreis') ? { kreis: true } : {}) }
  })
}

/** Zeichnung zu einer Marke; null = Stoff nicht in der Liste */
export function strukturZeichnung(m: StrukturMarke, maxBreiteMm = 70): (StrukturBild & { name: string }) | null {
  const mol = molekuelZuName(m.name)
  const bild = mol && stoffSvg(mol.id, m.art ?? 'valenz', { maxBreiteMm, maxHoeheMm: 55, kreis: m.kreis })
  if (!mol || !bild) return null
  // Der gewählte Name bleibt (Milchsäure statt 2-Hydroxypropansäure) – in der Schreibweise der Liste
  const gewaehlt = [mol.name, ...(mol.auch ?? [])].find((n) => n.toLowerCase() === m.name.trim().toLowerCase())
  // Zucker und Aminosäuren mit D-/L- im Namen (22.12.2026): α-D-Glucose, L-Serin – auf Schüler- und Lösungsblatt gleich
  return { svg: bild.svg, widthMm: bild.widthMm, heightMm: bild.heightMm, name: nameMitDL(gewaehlt ?? mol.name, dlVon(mol.id)) }
}

export const strukturDataUrl = (svg: string): string => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
