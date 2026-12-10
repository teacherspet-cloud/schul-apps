/**
 * GER-Niveau aus Jahrgang, Land, Schulform und Fach (10.12.2026, Befund der Lehrkraft: beim Wählen von Jahrgang bzw.
 * Lerngruppe blieb das Niveau leer). Dieselbe Tabelle wie im Arbeitsblatt (shared/cefr.ts › suggestLevel): Englisch als
 * erste, alle anderen Sprachen als zweite Fremdsprache – gibt es diese Folge in der Schulform nicht, die erste.
 */
import type { CefrTable } from '@shared/types'
import { suggestLevel } from '../../shared/cefr'

export function gerNiveauFuer(
  table: CefrTable | null,
  z: { fachId: string; jahrgang: number; bundeslandId?: string; schulformId?: string },
  standard: { stateId?: string; schoolTypeId?: string } = {}
): string | undefined {
  if (!table) return undefined
  const land = z.bundeslandId || standard.stateId || 'NI'
  const form = z.schulformId || standard.schoolTypeId || 'gymnasium'
  const folge = z.fachId === 'englisch' ? 1 : 2
  return (suggestLevel(table, land, form, folge, z.jahrgang) ?? (folge !== 1 ? suggestLevel(table, land, form, 1, z.jahrgang) : null))?.level
}
