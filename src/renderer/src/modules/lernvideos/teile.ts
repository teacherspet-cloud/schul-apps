/** Hilfen für mehrere Videodateien je Lernvideo (12.12.2026) */

/** Vorschlag für den Titel eines Teils aus dem Dateinamen: ohne Endung, Trennzeichen als Leerzeichen, NotebookLM-Kürzel weg */
export function titelAusDatei(name: string): string {
  const t = name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  // Reine Zahlen-/Kennungsnamen (z. B. „IMG_2034“, „video“) taugen nicht als Titel
  return /^(img|vid|video|mov|clip|dsc|pxl)?\s*[\d\s-]*$/i.test(t) ? '' : t.slice(0, 80)
}

/** Dauer einer Videodatei (Sekunden) aus den Metadaten – undefined, wenn der Browser sie nicht liest */
export function videoDauer(f: File): Promise<number | undefined> {
  return new Promise((ok) => {
    const el = document.createElement('video')
    const url = URL.createObjectURL(f)
    const fertig = (s: number | undefined): void => {
      URL.revokeObjectURL(url)
      ok(s)
    }
    el.preload = 'metadata'
    el.onloadedmetadata = () => fertig(Number.isFinite(el.duration) ? Math.round(el.duration) : undefined)
    el.onerror = () => fertig(undefined)
    el.src = url
  })
}
