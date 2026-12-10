/**
 * Hausaufgabe am Tafelbild (10.12.2026, Wunsch der Lehrkraft): Bisher stand dort oft eine der zentralen Aufgaben der
 * Stunde bzw. des Arbeitsblatts. Eine Hausaufgabe gehört nur an die Tafel, wenn sie zur Stundenplanung passt und den
 * Inhalt der Stunde ÜBT, VERTIEFT oder ERWEITERT – sonst bleibt das Feld leer.
 *
 * Die Regel steht im Auftrag an die KI (regeln.ts, SYSTEM_GRUNDSAETZE). Diese Prüfung fängt zusätzlich den häufigsten
 * Fehler ab: Die „Hausaufgabe" wiederholt wörtlich oder fast wörtlich den Arbeitsauftrag der Stunde (Impuls, ein Schritt
 * des Verlaufs) oder eine Aufgabe aus dem Material.
 */
import type { TbInhalt } from './model'

const FUELLWOERTER = new Set(
  'der die das den dem des ein eine einen einem einer und oder zu zum zur im in an auf aus mit von für fuer bei als wie was wer ob dass sich du ihr sie ist sind wird werden deine deinen deiner eure euren seite heft text material aufgabe aufgaben hausaufgabe the a an and or to of in on for with your you'.split(
    ' '
  )
)

/** Inhaltswörter (klein, ohne Akzente, ab 3 Buchstaben, ohne Füllwörter) */
export function inhaltsWoerter(s: string): string[] {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !FUELLWOERTER.has(w))
}

/** Anteil der Inhaltswörter von `a`, die auch in `b` stehen (0–1) */
export function ueberdeckung(a: string, b: string): number {
  const wa = [...new Set(inhaltsWoerter(a))]
  if (!wa.length) return 0
  const wb = new Set(inhaltsWoerter(b))
  return wa.filter((w) => wb.has(w)).length / wa.length
}

/** Ab diesem Anteil gilt die Hausaufgabe als Wiederholung einer Aufgabe der Stunde */
export const WIEDERHOLUNG_AB = 0.7

/** Zeilen/Sätze, die als Aufgabe der Stunde in Frage kommen */
function aufgabenDerStunde(inhalt: TbInhalt, material: string[]): string[] {
  const zeilen = [inhalt.impuls, ...inhalt.schritte.map((s) => s.impuls), ...material]
    .flatMap((t) => (t ?? '').split(/\r?\n|(?<=[.!?])\s+/))
    .map((z) => z.trim())
    .filter((z) => {
      // Lange Absätze (Lesetexte des Materials) sind keine Aufgaben – sie teilen nur das Thema
      const n = inhaltsWoerter(z).length
      return n >= 2 && n <= 40
    })
  return zeilen
}

/**
 * Leert die Hausaufgabe, wenn sie nur eine Aufgabe der Stunde wiederholt. Liefert den (ggf. geänderten) Inhalt und ob
 * etwas entfernt wurde.
 */
export function ohneWiederholteHausaufgabe(inhalt: TbInhalt, material: string[] = []): { inhalt: TbInhalt; entfernt: boolean } {
  const ha = inhalt.hausaufgabe?.trim() ?? ''
  if (!ha || inhaltsWoerter(ha).length < 2) return { inhalt, entfernt: false }
  const doppelt = aufgabenDerStunde(inhalt, material).some((z) => ueberdeckung(ha, z) >= WIEDERHOLUNG_AB)
  return doppelt ? { inhalt: { ...inhalt, hausaufgabe: '' }, entfernt: true } : { inhalt, entfernt: false }
}
