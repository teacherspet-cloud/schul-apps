/**
 * Ablage der KI-Schlagwörter für Hörtexte und Lernvideos (16.12.2026, shared/schlagwoerter.ts): ein Dokument je Lehrkraft
 * in <userData>/medien-schlagwoerter. Ohne Personenbezug (Material der Lehrkraft). Schreiben führt zusammen – die
 * Übersicht schickt nur die geänderten Einträge.
 */
import { erzeugeAblage } from './dokumente'
import { eintragBereinigt, type MedienSchlagwoerter } from '@shared/schlagwoerter'

export const SCHLAGWORT_ABLAGE = erzeugeAblage('medien-schlagwoerter', 'Schlagwörter')
const ID = 'alle-schlagwoerter'
/** Obergrenze, damit die Datei nicht ohne Ende wächst */
const MAX_EINTRAEGE = 3000

function alle(): Record<string, MedienSchlagwoerter> {
  try {
    const p = SCHLAGWORT_ABLAGE.get(ID).payload as { eintraege?: Record<string, unknown> }
    const aus: Record<string, MedienSchlagwoerter> = {}
    for (const roh of Object.values(p?.eintraege ?? {})) {
      const e = eintragBereinigt(roh)
      if (e) aus[e.id] = e
    }
    return aus
  } catch {
    return {}
  }
}

export function schlagwoerterListe(): Record<string, MedienSchlagwoerter> {
  return alle()
}

export function schlagwoerterSetzen(roh: unknown): Record<string, MedienSchlagwoerter> {
  const neu = (Array.isArray(roh) ? roh : []).map(eintragBereinigt).filter((e): e is MedienSchlagwoerter => Boolean(e))
  const stand = alle()
  for (const e of neu) stand[e.id] = e
  const eintraege = Object.fromEntries(
    Object.values(stand)
      .sort((a, b) => b.geaendert.localeCompare(a.geaendert))
      .slice(0, MAX_EINTRAEGE)
      .map((e) => [e.id, e])
  )
  SCHLAGWORT_ABLAGE.save({ id: ID, name: 'Schlagwörter', payload: { eintraege }, stats: {} })
  return eintraege
}
