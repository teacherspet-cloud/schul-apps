/**
 * Handschrift vermessen im Fenster (09.12.2026): Seitenbilder laden, verkleinert in Graustufen umrechnen und mit
 * lage.ts die Zeilen und Wörter der Abschrift im Bild finden. Läuft in der App und im Browser am Server gleich.
 */
import { seiteVermessen, tinteFinden, type AbschriftZeile, type Grau, type Handschrift } from './lage'

/**
 * Breite, auf die eine Seite für die Auswertung höchstens verkleinert wird. Verkleinern im Browser lässt dünne
 * Stift-Striche zerfallen (Buchstaben in Stücke, Wortgrenzen verrutschen – Befund 09.12.2026) – darum erst ab 1400 px
 * und dann mit hochwertiger Glättung.
 */
const BREITE = 1400

function ladeBild(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, fehler) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => fehler(new Error('Ein Seitenbild ließ sich nicht laden.'))
    img.src = src
  })
}

export async function grauVon(src: string): Promise<{ grau: Grau; b: number; h: number }> {
  const img = await ladeBild(src)
  const f = Math.min(1, BREITE / img.naturalWidth)
  const w = Math.max(1, Math.round(img.naturalWidth * f))
  const h = Math.max(1, Math.round(img.naturalHeight * f))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) throw new Error('Zeichnen ist in diesem Fenster nicht möglich.')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, w, h)
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, w, h)
  const rgba = g.getImageData(0, 0, w, h).data
  const px = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) px[i] = Math.round(rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114)
  return { grau: { b: w, h, px }, b: img.naturalWidth, h: img.naturalHeight }
}

/** Alle Seiten vermessen; Seiten ohne Abschriftzeilen werden übersprungen */
export async function handschriftVermessen(seiten: string[], zeilen: AbschriftZeile[]): Promise<Handschrift> {
  const out: Handschrift = { seiten: [], zeilen: [] }
  for (const [s, src] of seiten.entries()) {
    const dieSeite = zeilen.filter((z) => z.seite === s)
    const { grau, b, h } = await grauVon(src)
    out.seiten.push({ b, h })
    if (!dieSeite.length) continue
    out.zeilen.push(...seiteVermessen(tinteFinden(grau), dieSeite))
  }
  // Zeilen auf Seiten, die es nicht gibt, bleiben ohne Lage erhalten (der Text zählt trotzdem)
  for (const z of zeilen) if (z.seite >= seiten.length) out.zeilen.push({ seite: z.seite, text: z.text, woerter: [] })
  return out
}

/**
 * Nach der Abschrift: die Zeilen der Abgabe im Bild vermessen. Scheitert das (Bild lädt nicht), bleibt die Abgabe ohne
 * Lage – die Kommentare stehen dann wie bisher als nummerierte Marker an der Schätzung der KI.
 */
export async function mitHandschriftLage<A extends { scans?: string[]; handschrift?: Handschrift }>(a: A): Promise<A> {
  if (!a.scans?.length || !a.handschrift?.zeilen.length) return a
  try {
    const zeilen = a.handschrift.zeilen.map((z) => ({
      seite: z.seite,
      y: z.k ? z.k.y + z.k.h / 2 : z.y ?? 50,
      text: z.text,
      ...(z.absatz ? { absatz: true } : {})
    }))
    return { ...a, handschrift: await handschriftVermessen(a.scans, zeilen) }
  } catch {
    return a
  }
}
