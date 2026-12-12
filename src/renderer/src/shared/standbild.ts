/**
 * Standbild eines Videos für die Medienkachel (12.12.2026): Das Video wird im Browser geladen, an eine Stelle bei etwa
 * 10 % der Laufzeit gesprungen und das Bild auf 320 Punkte Breite verkleinert als WebP (JPEG als Rückfall) gezeichnet –
 * rund 10–25 KB. Kein Programm, kein Server nötig. Schlägt etwas fehl (Format, Zeitüberschreitung), gibt es null.
 */
export const STANDBILD_MAX_ZEICHEN = 120_000

export async function standbildAusVideo(quelle: Blob | string, anteil = 0.1, breite = 320): Promise<string | null> {
  const url = typeof quelle === 'string' ? quelle : URL.createObjectURL(quelle)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.crossOrigin = 'anonymous'
  try {
    const bereit = (ereignis: string): Promise<void> =>
      new Promise((ok, fehler) => {
        const t = setTimeout(() => fehler(new Error('Zeit')), 15_000)
        video.addEventListener(ereignis, () => (clearTimeout(t), ok()), { once: true })
        video.addEventListener('error', () => (clearTimeout(t), fehler(new Error('Video'))), { once: true })
      })
    video.src = url
    await bereit('loadedmetadata')
    const dauer = Number.isFinite(video.duration) ? video.duration : 0
    video.currentTime = Math.min(Math.max(0.5, dauer * anteil), Math.max(0, dauer - 0.2))
    await bereit('seeked')
    const w = video.videoWidth
    const h = video.videoHeight
    if (!w || !h) return null
    const c = document.createElement('canvas')
    c.width = Math.min(breite, w)
    c.height = Math.round((c.width / w) * h)
    const g = c.getContext('2d')
    if (!g) return null
    g.drawImage(video, 0, 0, c.width, c.height)
    let bild = c.toDataURL('image/webp', 0.72)
    if (!bild.startsWith('data:image/webp')) bild = c.toDataURL('image/jpeg', 0.75)
    return bild.length <= STANDBILD_MAX_ZEICHEN ? bild : null
  } catch {
    return null
  } finally {
    video.removeAttribute('src')
    video.load()
    if (typeof quelle !== 'string') URL.revokeObjectURL(url)
  }
}
