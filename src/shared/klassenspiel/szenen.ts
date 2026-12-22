/**
 * Bildszenen der Klassenspiele am Beamer (Spiele-Grafik, abgestimmt 18.11.2026): Jeder Baustein, der eine Szene kennt,
 * bekommt Ort/Welt und die eigenen Figuren der Kinder (je Team, Koop: alle) – nie Namen. Die Welt wählt der Zufall des
 * Spiels (Saat), so sieht dieselbe Runde auf jedem Beamer gleich aus und das nächste Spiel anders.
 *
 * Bilder: assets/klassenspiele/boss – szene-ex-<welt>-1/-2, ex-<welt>-lager/-fahne/-gipfel/-sturm, szene-bahn-<ort>,
 * szene-seil-<ort>, szene-karte-<ort>, szene-turnier-halle, szene-wette-buehne, req-*, fahne-<farbe>.
 */
import type { BBlock, KBasis, SzeneInfo } from './kern'

export const EX_WELTEN = ['gebirge', 'vulkan', 'dschungel', 'raumstation'] as const
export const BAHN_ORTE = ['stadion', 'wald', 'wueste'] as const
export const SEIL_ORTE = ['wiese', 'strand', 'eis'] as const
export const KARTEN_ORTE = ['insel', 'archipel', 'frostinsel'] as const

/** Ort aus der Saat; `salz` trennt die Arten, damit Welt, Bahn und Karte nicht im Gleichschritt wechseln */
export const ortAus = <T extends string>(l: readonly T[], saat: number, salz = 0): T => l[((saat >>> 0) + salz) % l.length]

/** Figuren in der Reihenfolge des Beitretens (wie im Boss-Kampf) */
function figurenAller(z: KBasis): string[] {
  return Object.values(z.personen)
    .sort((a, b) => a.beitritt - b.beitritt || a.id.localeCompare(b.id))
    .flatMap((p) => (z.figuren?.[p.id]?.figur ? [z.figuren[p.id].figur] : []))
}

const figurenTeams = (z: KBasis): string[][] => z.teams.map((t) => t.mitglieder.flatMap((id) => (z.figuren?.[id]?.figur ? [z.figuren[id].figur] : [])))

export function szenenSchmuck(z: KBasis, bloecke: BBlock[]): BBlock[] {
  const basis = (ort: string, figuren: string[][]): SzeneInfo => ({ ort, figuren, ende: z.ende, sieg: z.sieg })
  return bloecke.map((b): BBlock => {
    switch (b.typ) {
      case 'berg':
        return { ...b, szene: basis(`ex-${ortAus(EX_WELTEN, z.saat)}`, [figurenAller(z)]) }
      case 'bahnen':
        return { ...b, szene: basis(b.seil ? `seil-${ortAus(SEIL_ORTE, z.saat, 1)}` : `bahn-${ortAus(BAHN_ORTE, z.saat, 2)}`, figurenTeams(z)) }
      case 'karte':
        return { ...b, szene: basis(`karte-${ortAus(KARTEN_ORTE, z.saat, 3)}`, figurenTeams(z)) }
      case 'tische':
        return { ...b, szene: basis('turnier-halle', []) }
      case 'treffsicherheit':
        return { ...b, szene: basis('wette-buehne', [figurenAller(z)]) }
      case 'rekord':
        return { ...b, szene: basis('rekord', [figurenAller(z)]) }
      default:
        return b
    }
  })
}
