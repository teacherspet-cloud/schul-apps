/**
 * Dauern eintippen wie gesprochen (16.12.2026, Befund der Lehrkraft: „bei Hörtexte kann ich bei der Länge nicht 1:30
 * als Minutenzahl angeben"). Verstanden werden „1:30" (Minuten:Sekunden), „1,5" bzw. „1.5", „90 s", „90 sek",
 * „2 min", „1 min 30 s" und eine bloße Zahl in der Grundeinheit des Feldes (Minuten oder Sekunden).
 */

/** Text → Sekunden; leer → 0; nicht lesbar → null */
export function leseDauer(text: string, einheit: 'min' | 'sek'): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!t) return 0
  // Minuten:Sekunden („1:30", „0:45", „1:5" = 1:05)
  const mmss = t.match(/^(\d{1,3}):(\d{1,2})$/)
  if (mmss) {
    const s = Number(mmss[2])
    return s < 60 ? Number(mmss[1]) * 60 + s : null
  }
  // „1 min 30 s", „1 min 30", „1min30s"
  const gemischt = t.match(/^(\d+(?:[.,]\d+)?) ?m(?:in(?:uten?)?)?\.? ?(\d+) ?(?:s(?:ek(?:unden?)?|ec)?\.?)?$/)
  if (gemischt) return Math.round(Number(gemischt[1].replace(',', '.')) * 60) + Number(gemischt[2])
  const zahl = t.match(/^(\d+(?:[.,]\d+)?) ?(s|sek|sek\.|sekunden?|sec|m|min|min\.|minuten?)?$/)
  if (!zahl) return null
  const n = Number(zahl[1].replace(',', '.'))
  const e = zahl[2] ? (zahl[2].startsWith('s') ? 'sek' : 'min') : einheit
  return Math.round(e === 'min' ? n * 60 : n)
}

/** Sekunden → „1:30" (immer Minuten:Sekunden); 0 → leer */
export function dauerAlsText(sekunden: number): string {
  if (!sekunden || sekunden <= 0) return ''
  const m = Math.floor(sekunden / 60)
  const s = Math.round(sekunden % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
