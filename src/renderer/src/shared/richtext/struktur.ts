/**
 * Strukturformeln im Text (22.12.2026, Baustein „Strukturformel"): eine eigene Zeile aus einer oder mehreren Marken
 *   [[struktur:Ethanol]]  [[struktur:Ethansäure|skelett]]  [[struktur:Propan-2-ol|name]]
 * zeichnet die geprüften Schulmoleküle (shared/chemie/molekuele.ts) nebeneinander. Zusätze: „valenz" (Vorgabe, wenn
 * vorhanden) oder „skelett"; „name" schreibt den Namen darunter (sonst ohne – die Lernenden sollen ihn oft bestimmen).
 */
import { molekuelZuName } from '../../../../shared/chemie/molekuele'
import { geometrieVon } from '../../../../shared/chemie/molekuelGeometrie'
import { strukturSvg, type StrukturArt, type StrukturBild } from '../../../../shared/chemie/struktur'

export interface StrukturMarke {
  name: string
  art?: StrukturArt
  mitName: boolean
}

const MARKE = /\[\[struktur:([^\]|]+)((?:\|[^\]|]*)*)\]\]/g
export const STRUKTUR_ZEILE = /^\s*(?:\[\[struktur:[^\]]+\]\]\s*)+$/

export function strukturMarkenLesen(zeile: string): StrukturMarke[] {
  return [...zeile.matchAll(MARKE)].map(([, name, rest]) => {
    const zusatz = rest
      .split('|')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
    const art = zusatz.find((z) => z === 'valenz' || z === 'skelett') as StrukturArt | undefined
    return { name: name.trim(), ...(art ? { art } : {}), mitName: zusatz.includes('name') }
  })
}

/** Zeichnung zu einer Marke; null = Stoff nicht in der Liste */
export function strukturZeichnung(m: StrukturMarke, maxBreiteMm = 70): (StrukturBild & { name: string }) | null {
  const mol = molekuelZuName(m.name)
  const geo = mol && geometrieVon(mol.id)
  if (!mol || !geo) return null
  const art: StrukturArt = m.art === 'skelett' || !geo.v ? 'skelett' : 'valenz'
  // Der gewählte Name bleibt (Milchsäure statt 2-Hydroxypropansäure) – in der Schreibweise der Liste
  const gewaehlt = [mol.name, ...(mol.auch ?? [])].find((n) => n.toLowerCase() === m.name.trim().toLowerCase())
  return { ...strukturSvg(art === 'valenz' ? geo.v! : geo.s, { art, maxBreiteMm, maxHoeheMm: 55 }), name: gewaehlt ?? mol.name }
}

export const strukturDataUrl = (svg: string): string => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
