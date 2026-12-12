/**
 * Lernvideo mit Vorgaben beginnen (10.12.2026, Einstiege aus Meine Klassen, Grammatikform, Arbeitsblatt und
 * Unterrichtsreihe): Die aufrufende App legt Fach, Jahrgang, Lerngruppe und ggf. Thema/Lernziel ab und öffnet die
 * Lernvideo-App; die legt das Video an (Vorwissen der Lerngruppe wird geladen) und öffnet die Themenvorschläge, wenn
 * noch kein Thema feststeht. Wie die Fach-Vorgaben genau einmal abgeholt.
 */
import { create } from 'zustand'
import type { LernvideoZuordnung } from '@shared/lernvideo'
import { openModule, useNavigation } from '../../shared/navigation'

export interface LernvideoVorgabe {
  fachId?: string
  jahrgang?: number
  lerngruppe?: { id: string; name: string }
  thema?: string
  lernziel?: string
  ichKann?: string
  /** „Green Line 3, Unit 2“ – wenn keine Lerngruppe den Stand liefert */
  lehrwerk?: string
  /** Zuordnung gleich mitgeben (Grammatikform, Lehrwerk, Thema; 12.12.2026) */
  zuordnungen?: LernvideoZuordnung[]
  /** Statt neu anzulegen ein vorhandenes Video öffnen (Kennung; z. B. aus dem Grammatikform-Fenster) */
  oeffnen?: string
  /** Rückweg: App und Name für „Zurück zu …" */
  von?: { modul: string; name: string }
}

interface Zustand {
  vorgabe: LernvideoVorgabe | null
  nimm: () => LernvideoVorgabe | null
}

export const useLernvideoStart = create<Zustand>((set, get) => ({
  vorgabe: null,
  nimm: () => {
    const v = get().vorgabe
    if (v) set({ vorgabe: null })
    return v
  }
}))

export function lernvideoStarten(v: LernvideoVorgabe): void {
  useLernvideoStart.setState({ vorgabe: v })
  if (v.von) useNavigation.getState().setRueckweg({ fuer: 'lernvideos', nach: v.von.modul, name: v.von.name })
  openModule('lernvideos')
}
