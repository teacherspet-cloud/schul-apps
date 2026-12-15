/**
 * Die Maskottchen der Schule in der Oberfläche (26.09.2026).
 *
 * Die Materialien verweisen nur auf Kennung und Pose; die Bilder kommen aus diesem Speicher.
 * Er wird beim Start geladen (App.tsx) und nach jeder Änderung in den Einstellungen neu –
 * Druck-HTML, Word-Export und Netzclients greifen über dieselben Helfer darauf zu.
 */
import { create } from 'zustand'
import type { MaskottchenInfo } from '@shared/maskottchen'
import { cleanImageBackground } from './imageCleanup'
import { useAppSettings } from './settingsStore'

interface MaskottchenState {
  liste: MaskottchenInfo[]
  geladen: boolean
  lade: () => Promise<void>
  setze: (liste: MaskottchenInfo[]) => void
}

export const useMaskottchen = create<MaskottchenState>((set) => ({
  liste: [],
  geladen: false,
  lade: async () => {
    try {
      const liste = await window.api.maskottchen.list()
      set({ liste, geladen: true })
      void stelleFrei(liste)
    } catch {
      set({ geladen: true })
    }
  },
  setze: (liste) => set({ liste, geladen: true })
}))

let freigestellt = false

/**
 * Sicherung gegen grüne Kästen auf dem Blatt (27.09.2026): Vorlage und Posen entstehen auf
 * Neongrün und werden gleich nach dem Zeichnen freigestellt. Blieb das einmal aus – etwa
 * weil das Fenster mitten im Speichern geschlossen wurde –, holt dieser stille Durchgang es
 * beim nächsten Start nach und schreibt nur die Bilder zurück, an denen er etwas geändert hat.
 * Einmal je Sitzung; bereits freigestellte Bilder werden mit Neongrün nachgekeyt (Schatten-/Saumreste, 14.12.2026) und
 * nur zurückgeschrieben, wenn dabei sichtbar etwas verschwand.
 */
async function stelleFrei(liste: MaskottchenInfo[]): Promise<void> {
  if (freigestellt || typeof document === 'undefined' || !window.api?.maskottchen?.pose) return
  freigestellt = true
  let geaendert = false
  for (const m of liste) {
    // Mitgelieferte Figuren sind schon freigestellt – nicht ins Profil kopieren
    if (m.unveraendert) continue
    try {
      for (const [pose, bild] of Object.entries(m.posen)) {
        const sauber = await cleanImageBackground(bild, 1200, { nachkeyen: true })
        if (sauber.kind === 'none') continue
        await window.api.maskottchen.pose(m.id, pose, sauber.dataUrl)
        geaendert = true
      }
      if (m.vorlage) {
        const sauber = await cleanImageBackground(m.vorlage, 1200, { nachkeyen: true })
        if (sauber.kind !== 'none') {
          await window.api.maskottchen.save({ id: m.id, name: m.name, beschreibung: m.beschreibung, quelle: m.quelle, vorlage: sauber.dataUrl })
          geaendert = true
        }
      }
    } catch {
      // Ein Bild, das sich nicht lesen lässt, bleibt wie es ist – die Figur wird deshalb nicht angefasst
    }
  }
  if (geaendert) useMaskottchen.setState({ liste: await window.api.maskottchen.list() })
}

/**
 * „Öffnen" eines fertigen Maskottchen-Auftrags (06.10.2026): Die Auftragsleiste führte in eine leere Seite, weil der
 * Auftrag „einstellungen" als Programm nannte. Jetzt öffnet navigation.ts die Einstellungen bzw. die Verwaltung und
 * legt hier die Figur (und Pose) ab; MaskottchenSettings zeigt sie groß.
 */
export const useMaskottchenZiel = create<{ ziel: { figurId: string; poseId: string } | null; setze: (z: { figurId: string; poseId: string } | null) => void }>(
  (set) => ({ ziel: null, setze: (ziel) => set({ ziel }) })
)

/** Standardfigur: die in den Einstellungen gewählte, sonst die erste. */
export function standardMaskottchen(): MaskottchenInfo | undefined {
  const { liste } = useMaskottchen.getState()
  const id = useAppSettings.getState().settings.illustrationen?.standardId
  // Ohne Wahl: die erste eigene Figur, sonst der mitgelieferte Fuchs als Lehrer (15.12.2026)
  return liste.find((m) => m.id === id) ?? liste.find((m) => !m.mitgeliefert) ?? liste.find((m) => m.id === 'fuchs-lehrkraft') ?? liste[0]
}

export function maskottchenById(id: string | undefined): MaskottchenInfo | undefined {
  if (!id) return standardMaskottchen()
  return useMaskottchen.getState().liste.find((m) => m.id === id) ?? standardMaskottchen()
}

/**
 * Bild einer Pose – fehlt die Pose, die Vorlage (meist „winkend"). Ohne Figur nichts:
 * Ein Blatt ohne angelegtes Maskottchen zeigt keine leeren Rahmen.
 */
export function maskottchenBild(id: string | undefined, pose: string): string | undefined {
  const m = maskottchenById(id)
  if (!m) return undefined
  return m.posen[pose] || m.posen.winkend || m.vorlage || undefined
}
