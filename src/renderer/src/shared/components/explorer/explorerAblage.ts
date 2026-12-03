/**
 * Zwischenablage und gemerkte Wahl des Explorers (03.12.2026, Etappe 1 der Ordner-Übersicht).
 *
 * Ausschneiden/Kopieren gilt über alle Programme hinweg (wie im Windows-Explorer: in einem Fenster ausschneiden, im
 * anderen einfügen). Ausgeschnittene Materialien und Ordner werden beim Einfügen verschoben, kopierte Materialien als
 * Kopie im Zielordner angelegt. Ordner lassen sich nur ausschneiden.
 */
import { create } from 'zustand'
import type { BibliotheksApi, BibliotheksEintrag } from '../Bibliothek'
import { sichereAlles } from '../../autosave'
import { kopieName } from '../../bibliothek'
import { uid } from '../../util'
import { zuordnungKopieren } from '../../themenbereiche'
import { materialSchluessel } from '@shared/themen'

export interface ExplorerAblage {
  modus: 'aus' | 'kopie' | null
  /** Material-Schlüssel „modul:id" */
  materialien: string[]
  /** Ordner (Themenbereich-Kennungen) – nur ausschneiden */
  ordner: string[]
  setze: (modus: 'aus' | 'kopie', materialien: string[], ordner: string[]) => void
  leeren: () => void
}

export const useExplorerAblage = create<ExplorerAblage>((set) => ({
  modus: null,
  materialien: [],
  ordner: [],
  setze: (modus, materialien, ordner) => set({ modus, materialien, ordner }),
  leeren: () => set({ modus: null, materialien: [], ordner: [] })
}))

/** Ablage je Programm (dieselben Aufrufe wie die Bibliotheken) – für Kopien von Material anderer Programme */
function apiVon(moduleId: string): BibliotheksApi<BibliotheksEintrag> | null {
  const a = window.api as unknown as Record<string, BibliotheksApi<BibliotheksEintrag> | undefined>
  const name = (
    {
      arbeitsblatt: 'sheets',
      vokabeltest: 'tests',
      lernzielkontrolle: 'kurztests',
      grammatiktest: 'grammarTests',
      klassenarbeit: 'exams',
      tafelbild: 'tafelbilder'
    } as Record<string, string>
  )[moduleId]
  const api = name ? a[name] : undefined
  return api && typeof api.get === 'function' && typeof api.save === 'function' ? api : null
}

/** Kopie eines Materials anlegen (gleicher Themenbereich wie das Original); liefert den neuen Schlüssel */
export async function materialKopieren(moduleId: string, id: string): Promise<string | null> {
  const api = apiVon(moduleId)
  if (!api) return null
  await sichereAlles()
  const { id: _id, name, createdAt: _c, updatedAt: _u, payload, thumb, ...stats } = await api.get(id)
  const meta = await api.save({ id: uid(), name: kopieName(name), stats, payload, ...(thumb ? { thumb } : {}) })
  await zuordnungKopieren(moduleId, id, meta.id)
  return materialSchluessel(moduleId, meta.id)
}

// ---------- Gemerkte Ansicht je Programm (je Rechner) ----------

export type ExplorerAnsicht = 'details' | 'symbole'

export function ansichtLesen(moduleId: string | null, vorgabe: ExplorerAnsicht): ExplorerAnsicht {
  try {
    const v = localStorage.getItem(`schul-apps-explorer-ansicht-${moduleId ?? 'alle'}`)
    return v === 'details' || v === 'symbole' ? v : vorgabe
  } catch {
    return vorgabe
  }
}
export function ansichtMerken(moduleId: string | null, a: ExplorerAnsicht): void {
  try {
    localStorage.setItem(`schul-apps-explorer-ansicht-${moduleId ?? 'alle'}`, a)
  } catch {
    // ohne lokalen Speicher gilt die Wahl nur bis zum Neuladen
  }
}
