/** Bereiche einer Aufgabe auf dem Blatt (02.12.2026) – aus BlattAusfuellen ausgelagert, damit testbar */

/** Lage eines Materials mit Nummer auf seiner Seite (Dokument-Pixel) */
export interface MaterialLage {
  nr: string
  seite: number
  y: number
  h: number
}

/**
 * Bereiche einer Aufgabe, deren Einträge (Kästchen, Linien, Lineal, Zirkel) zur Aufgabe zählen (02.12.2026, Befund der
 * Lehrkraft: Aufgabe 3 mit Lineal und Zirkel bearbeitet – „Bitte zuerst etwas eintragen"). Vorher zählte nur der Bereich
 * von der Aufgabe bis zur nächsten Aufgabe auf DERSELBEN Seite; die Zeichenfläche M3 stand auf der nächsten Seite.
 * Jetzt: dieser Bereich, seine Fortsetzung auf der Folgeseite (bis zur ersten Aufgabe dort) und jedes Material, auf
 * das die Anweisung verweist („M3").
 */
export function aufgabenBereiche(
  nr: number,
  aufgaben: { nr: number; seite: number; y: number; anweisung?: string }[],
  seiten: { y: number; h: number }[],
  materialien: MaterialLage[] = []
): { seite: number; von: number; bis: number }[] {
  const a = aufgaben.find((x) => x.nr === nr)
  const s0 = a ? seiten[a.seite] : undefined
  if (!a || !s0) return []
  const aus: { seite: number; von: number; bis: number }[] = []
  const naechste = aufgaben.find((x) => x.seite === a.seite && x.y > a.y)
  aus.push({ seite: a.seite, von: a.y - s0.y - 10, bis: naechste ? naechste.y - s0.y - 10 : s0.h })
  const s1 = seiten[a.seite + 1]
  if (!naechste && s1) {
    const erste = aufgaben.find((x) => x.seite === a.seite + 1)
    aus.push({ seite: a.seite + 1, von: 0, bis: erste ? erste.y - s1.y - 10 : s1.h })
  }
  const verweise = new Set([...(a.anweisung ?? '').matchAll(/\bM\s?(\d+)\b/g)].map((m) => `M${m[1]}`))
  for (const m of materialien) {
    const s = seiten[m.seite]
    if (verweise.has(m.nr) && s) aus.push({ seite: m.seite, von: m.y - s.y - 4, bis: m.y - s.y + m.h + 4 })
  }
  return aus.slice(0, 8)
}
