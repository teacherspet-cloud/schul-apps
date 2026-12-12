/**
 * Lernvideo gezielt Lerngruppen zuweisen (12.12.2026, abgestimmt): erscheint dann im Fach-Ordner der Lernenden – sobald
 * es für Lernende freigegeben ist. Eigene Lerngruppen, passendes Fach zuerst.
 */
import { MultiSelect, Text } from '@mantine/core'
import { useEffect, useState } from 'react'
import { fachAusName } from '@shared/faecher'
import { holen } from '../onlinetest/serverApi'
import { aufServer } from '../../shared/plattform'

interface GruppeKurz {
  id: string
  name: string
  fach: string
  ausgeblendet?: number
}

export function GruppenWahl({
  fachId,
  wert,
  aendern,
  frei
}: {
  fachId: string
  wert: { id: string; name: string }[]
  aendern: (g: { id: string; name: string }[]) => void
  frei: boolean
}): React.JSX.Element | null {
  const [gruppen, setGruppen] = useState<GruppeKurz[] | null>(null)
  useEffect(() => {
    if (!aufServer()) return
    holen<{ gruppen: GruppeKurz[] }>('/server/lerngruppen').then(
      (d) => setGruppen(d.gruppen.filter((g) => !g.ausgeblendet)),
      () => setGruppen([])
    )
  }, [])
  if (!aufServer() || !gruppen?.length) return null
  const passt = (g: GruppeKurz): boolean => fachAusName(g.fach)?.id === fachId
  const liste = [...gruppen].sort((a, b) => Number(passt(b)) - Number(passt(a)) || a.name.localeCompare(b.name, 'de', { numeric: true }))
  // Schon zugewiesene, aber nicht mehr vorhandene Gruppen bleiben sichtbar (mit ihrem Namen)
  const daten = [...liste.map((g) => ({ value: g.id, label: `${g.name}${g.fach ? ` · ${g.fach}` : ''}` })), ...wert.filter((w) => !gruppen.some((g) => g.id === w.id)).map((w) => ({ value: w.id, label: w.name }))]
  return (
    <div>
      <MultiSelect
        size="xs"
        label="Lerngruppen zuweisen"
        placeholder={wert.length ? undefined : 'Gruppe wählen'}
        data={daten}
        value={wert.map((w) => w.id)}
        onChange={(ids) =>
          aendern(ids.map((id) => wert.find((w) => w.id === id) ?? { id, name: gruppen.find((g) => g.id === id)?.name ?? id }))
        }
        searchable
        clearable
        data-lernvideo-gruppen
      />
      <Text size="xs" c="dimmed" mt={2}>
        {frei
          ? 'Erscheint im Fach-Ordner dieser Lernenden (Lern-App). Videos mit Grammatikform zeigt der Grammatik-Kurs zusätzlich von selbst.'
          : 'Sichtbar für die Gruppen, sobald du das Video freigibst.'}
      </Text>
    </div>
  )
}
