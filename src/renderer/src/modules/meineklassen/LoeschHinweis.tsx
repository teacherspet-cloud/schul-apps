/**
 * „Zur Löschung vorgesehen" in „Meine Klassen" (22.12.2026, offener Punkt aus der Prüfung Schulträger 23.10.2026):
 * Lernende der eigenen Lerngruppen, die länger nicht in der IServ-Liste standen (abgegangen), sind vorgemerkt und werden
 * nach der Frist mit allen Daten gelöscht. Die Lehrkraft sieht sie hier und kann die Löschung aufschieben – etwa wenn
 * jemand nur lange krank war. Ohne Vormerkungen zeigt der Hinweis nichts.
 * `nurIds`: nur diese Personen (Reiter „Lernende" einer Klasse); sonst alle eigenen (Übersicht).
 */
import { Alert, Badge, Button, Collapse, Group, Stack, Text } from '@mantine/core'
import { IconTrashX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { holen, senden } from '../onlinetest/serverApi'
import { notifyError, notifySuccess } from '../../shared/util'

interface Vorgemerkt {
  id: string
  name: string
  klasse: string
  loeschenAb: string
  aufgeschoben: boolean
}
interface Antwort {
  vorgemerkt: Vorgemerkt[]
  einstellung: { fristTage: number; aufschubTage: number }
}

const tag = (iso: string): string => new Date(iso).toLocaleDateString('de-DE')

export function LoeschHinweis({ nurIds }: { nurIds?: string[] }): React.JSX.Element | null {
  const [d, setD] = useState<Antwort | null>(null)
  const [offen, setOffen] = useState(Boolean(nurIds))
  useEffect(() => {
    void holen<Antwort>('/server/loeschkonzept').then(setD, () => setD(null))
  }, [])
  if (!d) return null
  const ids = nurIds && new Set(nurIds)
  const liste = d.vorgemerkt.filter((v) => !ids || ids.has(v.id))
  if (!liste.length) return null
  const aufschieben = (v: Vorgemerkt): void =>
    void senden<Antwort>('/server/loeschkonzept/aufschieben', { id: v.id }).then(
      (r) => (setD({ ...d, vorgemerkt: r.vorgemerkt }), notifySuccess(`Löschung von ${v.name} um ${d.einstellung.aufschubTage} Tage aufgeschoben.`)),
      (e: unknown) => notifyError(e, 'Nicht aufgeschoben')
    )
  return (
    <Alert color="orange" variant="light" icon={<IconTrashX size={18} />} mb="md" data-loesch-hinweis={liste.length}>
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <div>
          <Text fw={600} size="sm">
            {liste.length === 1 ? '1 Person ist' : `${liste.length} Personen sind`} zur Löschung vorgesehen
          </Text>
          <Text size="xs" c="dimmed">
            Seit längerer Zeit nicht mehr in der IServ-Liste der Schule (abgegangen). Nach dem Datum werden das Konto und alle Lerndaten gelöscht. Ist jemand
            noch da (etwa lange krank), schiebe die Löschung auf.
          </Text>
        </div>
        {!nurIds && (
          <Button size="compact-sm" variant="subtle" color="orange" onClick={() => setOffen((o) => !o)} data-loesch-hinweis-auf>
            {offen ? 'Ausblenden' : 'Anzeigen'}
          </Button>
        )}
      </Group>
      <Collapse expanded={offen}>
        <Stack gap={4} mt="xs">
          {liste.map((v) => (
            <Group key={v.id} justify="space-between" wrap="nowrap" data-vorgemerkt={v.name}>
              <Group gap={6} wrap="nowrap">
                <Text size="sm" fw={600}>
                  {v.name}
                </Text>
                {v.klasse && (
                  <Text size="xs" c="dimmed">
                    {v.klasse}
                  </Text>
                )}
                {v.aufgeschoben && (
                  <Badge size="xs" variant="light" color="gray">
                    aufgeschoben
                  </Badge>
                )}
              </Group>
              <Group gap={6} wrap="nowrap">
                <Text size="xs" c="dimmed">
                  Löschung ab {tag(v.loeschenAb)}
                </Text>
                <Button size="compact-xs" variant="light" color="orange" onClick={() => aufschieben(v)} data-aufschieben={v.name}>
                  Aufschieben
                </Button>
              </Group>
            </Group>
          ))}
        </Stack>
      </Collapse>
    </Alert>
  )
}
