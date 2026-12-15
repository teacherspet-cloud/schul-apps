/**
 * Hintergründe aus Bildern entfernen.
 *
 * - Schachbrettmuster: Viele Cliparts speichern die „Transparenz“ als graues Karomuster ins Bild.
 *   Es wird von den Rändern her weggenommen (Flutfüllung), damit gleichfarbige Flächen im Motiv bleiben.
 * - Chromakey (Neongrün): Abstand zur Schlüsselfarbe in der Cb-Cr-Ebene (YCbCr, ohne Helligkeit) – so stören
 *   Schatten und ungleichmäßiges Grün nicht. Weicher Übergang an den Kanten, danach Spill-Entfernung,
 *   damit kein grüner Saum bleibt (Vorgehen wie in gängigen Chromakey-Bibliotheken).
 */

export interface PixelData {
  data: Uint8ClampedArray
  width: number
  height: number
}

/** Standard-Greenscreen („chroma key green“), den auch KI-Bilder erzeugen sollen */
export const KEY_GREEN = '#00b140'

export interface ChromaOptions {
  /** Abstand in der Cb-Cr-Ebene, ab dem ein Pixel als Vordergrund gilt */
  threshold: number
  /** Breite des weichen Übergangs */
  feather: number
  /** Stärke der Spill-Entfernung (0–1) */
  despill: number
}

// Enges Abstandsfenster (14.12.2026): Schatten und Schein erfasst der Farbton-Test, Laubgrün (Abstand ~36) bleibt stehen
export const CHROMA_DEFAULTS: ChromaOptions = { threshold: 26, feather: 10, despill: 0.9 }

export type BackgroundKind = 'none' | 'checkerboard' | 'chroma'

export interface BackgroundInfo {
  kind: BackgroundKind
  /** Chromakey: Schlüsselfarbe als [Cb, Cr] */
  key?: [number, number]
  /** Schachbrett: die beiden Grautöne */
  tones?: [number, number]
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1], 16) : 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** YCbCr nach BT.601 – für den Farbabstand zählen nur Cb und Cr. */
export function toCbCr(r: number, g: number, b: number): [number, number] {
  return [128 - 0.168736 * r - 0.331264 * g + 0.5 * b, 128 + 0.5 * r - 0.418688 * g - 0.081312 * b]
}

const chromaDistance = (r: number, g: number, b: number, key: [number, number]): number => {
  const [cb, cr] = toCbCr(r, g, b)
  return Math.hypot(cb - key[0], cr - key[1])
}

const saturation = (r: number, g: number, b: number): number => Math.max(r, g, b) - Math.min(r, g, b)

/** Pixelnummern des Randes (Ring von etwa 3 % der kürzeren Seite) */
function borderIndices(d: PixelData): number[] {
  const ring = Math.max(2, Math.round(Math.min(d.width, d.height) * 0.03))
  const out: number[] = []
  for (let y = 0; y < d.height; y++) {
    const edgeRow = y < ring || y >= d.height - ring
    for (let x = 0; x < d.width; x++) {
      if (edgeRow || x < ring || x >= d.width - ring) out.push((y * d.width + x) * 4)
    }
  }
  return out
}

/**
 * Welcher Hintergrund liegt vor? Geprüft wird nur der Rand, weil dort der Hintergrund liegt.
 */
export function detectBackground(d: PixelData): BackgroundInfo {
  const idx = borderIndices(d)
  if (!idx.length) return { kind: 'none' }
  const px = (i: number): [number, number, number] => [d.data[i], d.data[i + 1], d.data[i + 2]]

  // 1) Farbiger Hintergrund (Greenscreen o. Ä.): kräftig gesättigt und über den Rand hinweg einheitlich
  let sumCb = 0
  let sumCr = 0
  let colored = 0
  for (const i of idx) {
    const [r, g, b] = px(i)
    if (saturation(r, g, b) > 60) {
      const [cb, cr] = toCbCr(r, g, b)
      sumCb += cb
      sumCr += cr
      colored++
    }
  }
  if (colored / idx.length > 0.6) {
    const key: [number, number] = [sumCb / colored, sumCr / colored]
    const close = idx.filter((i) => chromaDistance(...px(i), key) < 30).length
    // Nur echte Greenscreens: deutlich bunt und im Grünbereich (Cb und Cr unter Neutral).
    // Blaue oder rote Flächen bleiben stehen, damit Fotos mit Himmel oder roter Wand nicht zerstört werden.
    const green = key[0] < 118 && key[1] < 118 && Math.hypot(key[0] - 128, key[1] - 128) > 30
    if (close / idx.length > 0.6 && green) return { kind: 'chroma', key }
  }

  // 1b) Figur reicht bis an den Bildrand (14.12.2026): Es genügt, wenn gut ein Drittel des Randes einheitliches Greenscreen-Grün ist
  const gruen = idx.filter((i) => {
    const [r, g, b] = px(i)
    if (saturation(r, g, b) <= 60) return false
    const [cb, cr] = toCbCr(r, g, b)
    return cb < 118 && cr < 118 && Math.hypot(cb - 128, cr - 128) > 30
  })
  if (gruen.length / idx.length > 0.35) {
    let cb = 0
    let cr = 0
    for (const i of gruen) {
      const [a, b2] = toCbCr(...px(i))
      cb += a
      cr += b2
    }
    const key: [number, number] = [cb / gruen.length, cr / gruen.length]
    if (gruen.filter((i) => chromaDistance(...px(i), key) < 30).length / gruen.length > 0.8) return { kind: 'chroma', key }
  }

  // 2) Schachbrettmuster: zwei helle, neutrale Töne, die sich regelmäßig abwechseln
  const counts = new Map<number, number>()
  let neutral = 0
  for (const i of idx) {
    const [r, g, b] = px(i)
    if (saturation(r, g, b) <= 14 && r >= 180) {
      const bucket = Math.round(r / 4) * 4
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1)
      neutral++
    }
  }
  if (neutral / idx.length > 0.85) {
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2)
    if (top.length === 2 && Math.abs(top[0][0] - top[1][0]) >= 8 && top[1][1] / neutral > 0.2) {
      return { kind: 'checkerboard', tones: [top[0][0], top[1][0]] }
    }
  }
  return { kind: 'none' }
}

/** Setzt zusammenhängende Hintergrundflächen ab dem Rand durchsichtig. */
export function removeFlood(d: PixelData, matches: (r: number, g: number, b: number, p: number) => boolean): number {
  const { width, height, data } = d
  const seen = new Uint8Array(width * height)
  const stack: number[] = []
  const push = (x: number, y: number): void => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const p = y * width + x
    if (seen[p]) return
    seen[p] = 1
    const i = p * 4
    if (!matches(data[i], data[i + 1], data[i + 2], p)) return
    data[i + 3] = 0
    stack.push(p)
  }
  for (let x = 0; x < width; x++) {
    push(x, 0)
    push(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    push(0, y)
    push(width - 1, y)
  }
  let removed = 0
  while (stack.length) {
    const p = stack.pop()!
    removed++
    const x = p % width
    const y = (p - x) / width
    push(x - 1, y)
    push(x + 1, y)
    push(x, y - 1)
    push(x, y + 1)
  }
  return removed
}

/** Zählt Treffer je Fenster über Summenbilder – damit bleibt die Musterprüfung auch bei großen Bildern schnell. */
function windowCounts(width: number, height: number, mask: Uint8Array, radius: number): (p: number) => number {
  const sums = new Int32Array((width + 1) * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += mask[y * width + x]
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row
    }
  }
  return (p: number) => {
    const x = p % width
    const y = (p - x) / width
    const x0 = Math.max(0, x - radius)
    const y0 = Math.max(0, y - radius)
    const x1 = Math.min(width, x + radius + 1)
    const y1 = Math.min(height, y + radius + 1)
    return sums[y1 * (width + 1) + x1] - sums[y0 * (width + 1) + x1] - sums[y1 * (width + 1) + x0] + sums[y0 * (width + 1) + x0]
  }
}

/**
 * Entfernt das Karomuster vom Rand her. Weggenommen wird nur, wo beide Karotöne dicht beieinander vorkommen –
 * eine einfarbig graue Fläche im Motiv bleibt dadurch erhalten.
 */
export function removeCheckerboard(d: PixelData, tones: [number, number], radius = 16): number {
  const near = (v: number, tone: number): boolean => Math.abs(v - tone) <= 10
  const isTone = (i: number, tone: number): boolean =>
    saturation(d.data[i], d.data[i + 1], d.data[i + 2]) <= 16 && near(d.data[i], tone) && near(d.data[i + 1], tone) && near(d.data[i + 2], tone)
  const maskA = new Uint8Array(d.width * d.height)
  const maskB = new Uint8Array(d.width * d.height)
  for (let p = 0; p < maskA.length; p++) {
    maskA[p] = isTone(p * 4, tones[0]) ? 1 : 0
    maskB[p] = isTone(p * 4, tones[1]) ? 1 : 0
  }
  const countA = windowCounts(d.width, d.height, maskA, radius)
  const countB = windowCounts(d.width, d.height, maskB, radius)
  return removeFlood(d, (_r, _g, _b, p) => (maskA[p] === 1 || maskB[p] === 1) && countA(p) > 4 && countB(p) > 4)
}

/**
 * Chromakey in zwei Durchgängen.
 *
 * 1. Deckkraft: Abstand zur Schlüsselfarbe in der Cb-Cr-Ebene (weicher Übergang) – und zusätzlich (14.12.2026, Befund
 *    „Neongrün nicht konsequent herausgekeyt") jeder Pixel mit dem FARBTON der Schlüsselfarbe: dunkle grüne Schatten und
 *    hellgrüner Schein liegen in der Cb-Cr-Ebene auf derselben Linie wie das Neongrün, nur näher an bzw. weiter vom Grau.
 *    Laubgrün oder reines Grün haben einen anderen Farbton (rund 20° daneben) und bleiben; sehr dunkle Umrisse haben fast
 *    keine Farbe und bleiben ebenfalls.
 * 2. Spill: An halbdurchsichtigen Pixeln und am Rand des Motivs (bis 2 Pixel neben freigestellten) wird der grüne
 *    Überschuss ganz entfernt (Grün höchstens so stark wie Rot oder Blau); im Inneren des Motivs bleibt Grün unberührt.
 *    Fast unsichtbare Reste (Deckkraft unter 16) werden ganz durchsichtig.
 */
export function chromaKey(d: PixelData, key: [number, number], opts: ChromaOptions = CHROMA_DEFAULTS): number {
  const { threshold, feather, despill } = opts
  const low = Math.max(0, threshold - feather)
  const high = threshold + feather
  const kx = key[0] - 128
  const ky = key[1] - 128
  const kLaenge = Math.hypot(kx, ky) || 1
  const ux = kx / kLaenge
  const uy = ky / kLaenge
  const { width, height } = d
  const n = width * height
  // 0 = Motiv unberührt, 1 = (teilweise) freigestellt
  const gekeyt = new Uint8Array(n)
  let keyed = 0
  for (let p = 0; p < n; p++) {
    const i = p * 4
    const r = d.data[i]
    const g = d.data[i + 1]
    const b = d.data[i + 2]
    const [cb, cr] = toCbCr(r, g, b)
    const dist = Math.hypot(cb - key[0], cr - key[1])
    let staerke = dist <= low ? 1 : dist < high ? (high - dist) / (high - low) : 0
    // Farbton der Schlüsselfarbe, egal wie hell oder dunkel
    const vx = cb - 128
    const vy = cr - 128
    const entlang = vx * ux + vy * uy
    if (entlang > 0 && staerke < 1) {
      const winkel = (Math.atan2(Math.abs(vx * uy - vy * ux), entlang) * 180) / Math.PI
      const ton = winkel <= 10 ? 1 : winkel < 16 ? (16 - winkel) / 6 : 0
      const anteil = entlang / kLaenge
      const farbe = anteil >= 0.35 ? 1 : anteil > 0.2 ? (anteil - 0.2) / 0.15 : 0
      staerke = Math.max(staerke, ton * farbe)
    }
    if (staerke > 0) {
      const vorher = d.data[i + 3]
      const a = Math.round(vorher * (1 - staerke))
      d.data[i + 3] = a < 16 ? 0 : a
      gekeyt[p] = 1
      // gezählt wird nur, was sichtbar anders wird (Nachkeyen: schon freigestellte Bilder melden 0)
      if (d.data[i + 3] !== vorher) keyed++
    }
  }
  // Spill: halbdurchsichtige Pixel und der Motivrand neben freigestellten Pixeln
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const i = p * 4
      if (d.data[i + 3] === 0) continue
      const r = d.data[i]
      const g = d.data[i + 1]
      const b = d.data[i + 2]
      if (g <= Math.max(r, b)) continue
      let rand = gekeyt[p] === 1
      for (let dy = -2; dy <= 2 && !rand; dy++)
        for (let dx = -2; dx <= 2 && !rand; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < width && yy < height && gekeyt[yy * width + xx] === 1) rand = true
        }
      if (!rand) continue
      const mix = (r + b) / 2
      d.data[i + 1] = Math.min(Math.max(r, b), Math.round(g - (g - mix) * despill))
    }
  return keyed
}

/**
 * Entfernt den erkannten Hintergrund. Liefert, was gemacht wurde.
 *
 * `nachkeyen` (14.12.2026): Für Bilder, die sicher auf KEY_GREEN entstanden sind (Maskottchen). Ist der Rand schon
 * durchsichtig – das Bild wurde früher freigestellt, mit Resten von Schatten oder Saum –, wird mit KEY_GREEN noch einmal
 * gekeyt; „chroma" nur, wenn dabei sichtbar etwas verschwand (mindestens 0,05 % der Pixel).
 */
export function cleanBackground(d: PixelData, options: Partial<ChromaOptions> & { nachkeyen?: boolean } = {}): BackgroundKind {
  const info = detectBackground(d)
  if (info.kind === 'none' && options.nachkeyen && randDurchsichtig(d)) {
    const n = chromaKey(d, toCbCr(...hexToRgb(KEY_GREEN)), { ...CHROMA_DEFAULTS, ...options })
    return n > d.width * d.height * 0.0005 ? 'chroma' : 'none'
  }
  if (info.kind === 'checkerboard' && info.tones) {
    removeCheckerboard(d, info.tones)
    return 'checkerboard'
  }
  if (info.kind === 'chroma' && info.key) {
    chromaKey(d, info.key, { ...CHROMA_DEFAULTS, ...options })
    return 'chroma'
  }
  /*
   * Grünschirm ohne grünen Rand (15.12.2026, Befund „neongrüner Hintergrund in eigenen Bausteinen"): Die Bild-KI setzt das
   * Motiv auf Neongrün, legt aber gelegentlich einen weißen Rand, eine Vignette oder eine Szene bis an den Bildrand darum –
   * dann erkennt der Rand-Test nichts. Ist ein nennenswerter Teil des Bildes leuchtendes Neongrün (Laubgrün zählt nicht),
   * wird es trotzdem herausgenommen.
   */
  if (info.kind === 'none' && neongruenImBild(d).anteil >= 0.03 && neongruenKeyen(d)) return 'chroma'
  return 'none'
}

/**
 * Neongrün im Bild (14.12.2026, Knopf „Neongrün entfernen" an Bausteinen): sichtbare Pixel, die kräftig im Farbton des
 * Greenscreen-Grüns liegen (±25° um KEY_GREEN in der Cb-Cr-Ebene, mindestens 60 % seiner Farbstärke, Grün ab 150). Liefert ihren
 * Anteil an allen Pixeln und ihre mittlere Farbe als Schlüssel – so trifft das Entfernen auch ein etwas anderes Neongrün.
 */
export function neongruenImBild(d: PixelData): { anteil: number; key: [number, number] | null } {
  const [kb, kr] = toCbCr(...hexToRgb(KEY_GREEN))
  const kx = kb - 128
  const ky = kr - 128
  const kl = Math.hypot(kx, ky)
  let n = 0
  let sb = 0
  let sr = 0
  const pixel = d.width * d.height
  for (let i = 0; i < d.data.length; i += 4) {
    // Neongrün leuchtet: kräftiges Grün ab 150 (Laubgrün ~139 und dunkler bleibt außen vor)
    if (d.data[i + 3] < 128 || d.data[i + 1] < 150) continue
    const [cb, cr] = toCbCr(d.data[i], d.data[i + 1], d.data[i + 2])
    const vx = cb - 128
    const vy = cr - 128
    const entlang = (vx * kx + vy * ky) / kl
    if (entlang < 0.6 * kl) continue
    const winkel = (Math.atan2(Math.abs(vx * ky - vy * kx) / kl, entlang) * 180) / Math.PI
    if (winkel > 25) continue
    n++
    sb += cb
    sr += cr
  }
  return { anteil: pixel ? n / pixel : 0, key: n ? [sb / n, sr / n] : null }
}

/** Neongrün entfernen, auch wenn der Rand nicht grün ist (Knopf an Bausteinen). Liefert, ob sich etwas änderte. */
export function neongruenKeyen(d: PixelData): boolean {
  const { anteil, key } = neongruenImBild(d)
  if (!key || anteil < 0.002) return false
  return chromaKey(d, key) > 0
}

function randDurchsichtig(d: PixelData): boolean {
  const idx = borderIndices(d)
  return idx.length > 0 && idx.filter((i) => d.data[i + 3] < 16).length / idx.length > 0.5
}

/** Bild laden, Hintergrund entfernen, als PNG zurückgeben (Browser). */
export async function cleanImageBackground(
  dataUrl: string,
  maxSize = 1200,
  optionen: { nachkeyen?: boolean } = {}
): Promise<{ dataUrl: string; kind: BackgroundKind }> {
  const { loadImage } = await import('./util')
  try {
    const img = await loadImage(dataUrl)
    const w = img.naturalWidth || 0
    const h = img.naturalHeight || 0
    if (!w || !h) return { dataUrl, kind: 'none' }
    const scale = Math.min(1, maxSize / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const kind = cleanBackground(pixels, optionen)
    if (kind === 'none') return { dataUrl, kind }
    ctx.putImageData(pixels, 0, 0)
    return { dataUrl: canvas.toDataURL('image/png'), kind }
  } catch {
    return { dataUrl, kind: 'none' }
  }
}
