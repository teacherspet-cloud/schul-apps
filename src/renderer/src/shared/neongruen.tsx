import { ActionIcon, Tooltip } from '@mantine/core'
import { IconColorSwatchOff } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { neongruenImBild, neongruenKeyen, type PixelData } from './imageCleanup'
import { notifyError } from './util'

/**
 * Knopf „Neongrün entfernen" an Bausteinen (14.12.2026, Wunsch der Lehrkraft): Enthält ein Bild im Baustein Neongrün
 * (Greenscreen-Reste von KI-Bildern, die beim Erzeugen nicht freigestellt wurden), steht in der Werkzeugleiste ein Knopf,
 * der es per Chromakey entfernt – auch wenn der Bildrand nicht grün ist. Ein Rückgängig-Schritt.
 *
 * Bilder werden allgemein gesucht: jede Zeichenkette `dataUrl` mit einem Rasterbild irgendwo im Baustein (Bildbaustein,
 * Galerie, gestaltete Felder …).
 */

const istRasterbild = (v: unknown): v is string => typeof v === 'string' && /^data:image\/(png|jpe?g|webp|gif|bmp)/i.test(v)

export function bilderImBaustein(wert: unknown, aus: string[] = []): string[] {
  if (Array.isArray(wert)) for (const x of wert) bilderImBaustein(x, aus)
  else if (wert && typeof wert === 'object')
    for (const [k, v] of Object.entries(wert)) {
      if (k === 'dataUrl' && istRasterbild(v)) aus.push(v)
      else if (typeof v === 'object') bilderImBaustein(v, aus)
    }
  return aus
}

/** Ersetzt die Bilder im (Entwurfs-)Baustein an Ort und Stelle */
export function ersetzeBilder(wert: unknown, neu: Map<string, string>): void {
  if (Array.isArray(wert)) for (const x of wert) ersetzeBilder(x, neu)
  else if (wert && typeof wert === 'object')
    for (const [k, v] of Object.entries(wert as Record<string, unknown>)) {
      if (k === 'dataUrl' && typeof v === 'string' && neu.has(v)) (wert as Record<string, unknown>)[k] = neu.get(v)
      else if (typeof v === 'object') ersetzeBilder(v, neu)
    }
}

const MAX = 1200

async function pixelLesen(dataUrl: string): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; d: ImageData } | null> {
  const { loadImage } = await import('./util')
  const img = await loadImage(dataUrl)
  const w = img.naturalWidth || 0
  const h = img.naturalHeight || 0
  if (!w || !h) return null
  const scale = Math.min(1, MAX / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return { canvas, ctx, d: ctx.getImageData(0, 0, canvas.width, canvas.height) }
}

// Prüfung je Bild nur einmal (Bilder können groß sein; die Werkzeugleiste zeichnet oft neu)
const befund = new Map<string, Promise<boolean>>()

export function enthaeltNeongruen(dataUrl: string): Promise<boolean> {
  let p = befund.get(dataUrl)
  if (!p) {
    p = pixelLesen(dataUrl)
      .then((x) => Boolean(x) && neongruenImBild(x!.d as PixelData).anteil >= 0.002)
      .catch(() => false)
    befund.set(dataUrl, p)
  }
  return p
}

/** Neongrün entfernen; liefert das neue Bild (PNG) oder null, wenn sich nichts änderte */
export async function neongruenEntfernen(dataUrl: string): Promise<string | null> {
  const x = await pixelLesen(dataUrl)
  if (!x || !neongruenKeyen(x.d as PixelData)) return null
  x.ctx.putImageData(x.d, 0, 0)
  const neu = x.canvas.toDataURL('image/png')
  befund.set(neu, Promise.resolve(false))
  return neu
}

/** Bilder des Bausteins mit Neongrün (leer = Knopf nicht zeigen) */
export function useNeongruenBilder(block: unknown): string[] {
  const bilder = bilderImBaustein(block)
  const schluessel = bilder.map((b) => `${b.length}:${b.slice(-48)}`).join('|')
  const [treffer, setTreffer] = useState<string[]>([])
  useEffect(() => {
    let aus = false
    if (!bilder.length) {
      setTreffer([])
      return
    }
    void Promise.all(bilder.map((b) => enthaeltNeongruen(b))).then((ja) => !aus && setTreffer(bilder.filter((_, i) => ja[i])))
    return () => {
      aus = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel])
  return treffer
}

/**
 * Knopf für die Werkzeugleiste eines Bausteins. `ersetzen` bekommt die Zuordnung alt → neu und ändert den Baustein als
 * EINEN Schritt (Strg+Z nimmt es zurück).
 */
export function NeongruenKnopf({ block, ersetzen }: { block: unknown; ersetzen: (neu: Map<string, string>) => void }): React.JSX.Element | null {
  const treffer = useNeongruenBilder(block)
  const [laeuft, setLaeuft] = useState(false)
  if (!treffer.length) return null
  const los = async (): Promise<void> => {
    setLaeuft(true)
    try {
      const neu = new Map<string, string>()
      for (const alt of treffer) {
        const bild = await neongruenEntfernen(alt)
        if (bild) neu.set(alt, bild)
      }
      if (neu.size) ersetzen(neu)
    } catch (e) {
      notifyError(e, 'Neongrün nicht entfernt')
    } finally {
      setLaeuft(false)
    }
  }
  return (
    <Tooltip label="Neongrün aus dem Bild entfernen (Chromakey)" position="right">
      <ActionIcon size="sm" variant="filled" color="green" loading={laeuft} aria-label="Neongrün entfernen" onClick={() => void los()} data-neongruen-entfernen>
        <IconColorSwatchOff size={14} />
      </ActionIcon>
    </Tooltip>
  )
}
