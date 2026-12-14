/**
 * Ablage „Meine Bausteine" (14.12.2026, shared/bausteinVorlagen.ts): Vorlagen je Lehrkraft in <userData>/baustein-vorlagen
 * (erzeugeAblage). Ohne Personenbezug (Material der Lehrkraft); Löschen sofort (mit Rückfrage in der Oberfläche).
 */
import { erzeugeAblage } from './dokumente'
import { VORLAGE_ID, vorlageBereinigt, type BausteinVorlage } from '@shared/bausteinVorlagen'

export const VORLAGEN_ABLAGE = erzeugeAblage('baustein-vorlagen', 'Baustein-Vorlage')

export function vorlagenListe(): BausteinVorlage[] {
  return VORLAGEN_ABLAGE.list()
    .map((m) => {
      try {
        return VORLAGEN_ABLAGE.get(m.id).payload as BausteinVorlage
      } catch {
        return null
      }
    })
    .filter((v): v is BausteinVorlage => Boolean(v))
    .sort((a, b) => b.geaendert.localeCompare(a.geaendert))
}

export function vorlageSpeichern(roh: unknown): BausteinVorlage {
  const v = vorlageBereinigt(roh)
  if (!v) throw new Error('Die Vorlage ist leer oder zu groß.')
  VORLAGEN_ABLAGE.save({ id: v.id, name: v.titel, payload: v, stats: { fach: v.fach ?? '' } })
  return v
}

export function vorlageLoeschen(id: string): boolean {
  if (!VORLAGE_ID.test(String(id))) throw new Error('Ungültige Kennung (Baustein-Vorlage).')
  VORLAGEN_ABLAGE.delete(String(id))
  return true
}
