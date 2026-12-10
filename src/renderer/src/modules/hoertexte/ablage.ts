/**
 * Hörtext-App (10.12.2026): Änderungen am Material ablegen – ist das Material gerade in seinem Programm offen, ändert
 * sich der Stand DORT (als Rückgängig-Schritt, die Sicherung läuft sofort); sonst schreibt der Hauptprozess die Datei.
 * So überschreibt die Sicherung eines offenen Editors keine Änderung aus der Hörtext-App.
 */
import { aufnahmeEntfernen, aufnahmeZurueck, hoertextBloecke, setzeHoertext, type HoertextArt } from '@shared/hoertextBestand'
import { sichereAlles } from '../../shared/autosave'
import { useArbeitsblatt } from '../arbeitsblatt/store'
import { useKlassenarbeit } from '../klassenarbeit/store'
import { useLernzielkontrolle } from '../lernzielkontrolle/store'
import type { Worksheet } from '../arbeitsblatt/model/types'
import type { Exam } from '../klassenarbeit/model/types'
import type { Kurztest } from '../lernzielkontrolle/model/types'

type Payload = Worksheet | Exam | Kurztest

/** Das offene Dokument eines Programms (null = nichts offen) */
function offenesDokument(art: HoertextArt): { docId: string; dok: Payload | null } {
  if (art === 'arbeitsblatt') {
    const s = useArbeitsblatt.getState()
    return { docId: s.docId, dok: s.worksheet }
  }
  if (art === 'klassenarbeit') {
    const s = useKlassenarbeit.getState()
    return { docId: s.docId, dok: s.exam }
  }
  const s = useLernzielkontrolle.getState()
  return { docId: s.docId, dok: s.test }
}

export function istOffen(art: HoertextArt, docId: string): boolean {
  const o = offenesDokument(art)
  return Boolean(o.dok) && o.docId === docId
}

/** Kennungen „art:docId" der gerade offenen Materialien */
export function offeneMaterialien(): string[] {
  return (['arbeitsblatt', 'klassenarbeit', 'lernzielkontrolle'] as HoertextArt[]).flatMap((art) => {
    const o = offenesDokument(art)
    return o.dok && o.docId ? [`${art}:${o.docId}`] : []
  })
}

/** Den Stand des offenen Dokuments holen (für den Bearbeiten-Dialog) */
export function offenerStand(art: HoertextArt, docId: string): Payload | null {
  const o = offenesDokument(art)
  return o.dok && o.docId === docId ? structuredClone(o.dok) : null
}

/** Im offenen Dokument ändern – nur, wenn es dort wirklich etwas zu ändern gibt (sonst kein leerer Rückgängig-Schritt) */
function imOffenen(art: HoertextArt, betrifft: (d: Payload) => boolean, fn: (d: Payload) => void): boolean {
  const o = offenesDokument(art)
  if (!o.dok || !betrifft(o.dok)) return false
  const gruppe = 'hoertext-app'
  if (art === 'arbeitsblatt') useArbeitsblatt.getState().update((d) => fn(d), gruppe)
  else if (art === 'klassenarbeit') useKlassenarbeit.getState().update((d) => fn(d), gruppe)
  else useLernzielkontrolle.getState().update((d) => fn(d), gruppe)
  return true
}

/** Bearbeiteten Hörtext ablegen – in jede Fassung des Materials, in der er steht */
export async function hoertextSpeichern(art: HoertextArt, docId: string, block: Record<string, unknown>): Promise<void> {
  if (istOffen(art, docId)) {
    imOffenen(
      art,
      (d) => hoertextBloecke(d).some((b) => b.id === block.id),
      (d) => setzeHoertext(d, block)
    )
    await sichereAlles()
    return
  }
  await window.api.hoertexte.setzen(art, docId, block)
}

/** Aufnahme in den Papierkorb – in allen Materialien, die sie abspielen; liefert die Zahl der Materialien */
export async function aufnahmeLoeschen(datei: string): Promise<number> {
  const offen = offeneMaterialien()
  const r = await window.api.hoertexte.aufnahmeInKorb(datei, offen)
  let n = r.materialien.length
  for (const k of offen) {
    const art = k.split(':')[0] as HoertextArt
    if (
      imOffenen(
        art,
        (d) => hoertextBloecke(d).some((b) => (b.audio as { fileName?: string } | undefined)?.fileName === datei),
        (d) => aufnahmeEntfernen(d, datei)
      )
    )
      n++
  }
  await sichereAlles()
  return n
}

/** Aufnahme aus dem Papierkorb zurückholen; false, wenn sie schon endgültig gelöscht ist */
export async function aufnahmeWiederherstellen(datei: string): Promise<boolean> {
  const offen = offeneMaterialien()
  const r = await window.api.hoertexte.aufnahmeAusKorb(datei, offen)
  if (!r.ok) return false
  for (const k of offen) {
    const art = k.split(':')[0] as HoertextArt
    imOffenen(
      art,
      (d) => hoertextBloecke(d).some((b) => (b.aufnahmeImKorb as { fileName?: string } | undefined)?.fileName === datei),
      (d) => aufnahmeZurueck(d, datei)
    )
  }
  await sichereAlles()
  return true
}
