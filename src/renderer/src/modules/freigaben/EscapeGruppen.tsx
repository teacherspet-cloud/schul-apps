/**
 * Escape Room in Gruppen – Einteilung durch die Lehrkraft (Etappe 6, 17.12.2026): zufällig nach Größe einteilen
 * (begonnene Gruppen auf Wunsch behalten), einzelne Personen umsetzen, Gruppen auflösen. Lernende können sich auch
 * selbst per Gruppencode zusammenfinden – von der Lehrkraft eingeteilte Gruppen verlassen sie nicht selbst.
 */
import { useState } from 'react'
import { Badge, Button, Checkbox, Group, Menu, Paper, Select, Stack, Text } from '@mantine/core'
import { IconArrowsShuffle, IconUsers } from '@tabler/icons-react'
import type { EscapeUebersicht } from '@shared/escapeDigital'
import { senden } from '../onlinetest/serverApi'
import { notifyError } from '../../shared/util'

export interface EscapeGruppenLk {
  gruppen: {
    id: string
    name: string
    code: string
    von: 'lehrkraft' | 'lernende'
    mitglieder: { id: string; name: string; da: boolean }[]
    stand: EscapeUebersicht
  }[]
  ohneGruppe: { id: string; name: string }[]
}

export function EscapeGruppen({ id, daten, neu }: { id: string; daten: EscapeGruppenLk; neu: () => void }): React.JSX.Element {
  const [groesse, setGroesse] = useState('3')
  const [behalten, setBehalten] = useState(true)
  const [laeuft, setLaeuft] = useState(false)
  const aktion = async (k: Record<string, unknown>): Promise<void> => {
    setLaeuft(true)
    try {
      await senden(`/server/blaetter/${id}/escape-gruppen`, k)
      neu()
    } catch (e) {
      notifyError(e)
    } finally {
      setLaeuft(false)
    }
  }
  const ziele = (ausser?: string): { id: string; label: string }[] => [
    ...daten.gruppen.filter((g) => g.id !== ausser).map((g) => ({ id: g.id, label: g.name })),
    { id: 'neu', label: 'Neue Gruppe' },
    ...(ausser ? [{ id: '', label: 'Aus der Gruppe nehmen' }] : [])
  ]
  const Person = ({ p, gruppe }: { p: { id: string; name: string; da?: boolean }; gruppe?: string }): React.JSX.Element => (
    <Menu>
      <Menu.Target>
        <Badge component="button" variant="outline" color={p.da === false ? 'gray' : 'blue'} style={{ cursor: 'pointer' }} data-escape-person-lk={p.id}>
          {p.name}
        </Badge>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Umsetzen</Menu.Label>
        {ziele(gruppe).map((z) => (
          <Menu.Item key={z.id || 'raus'} onClick={() => void aktion({ aktion: 'setzen', nutzer: p.id, gruppe: z.id })}>
            {z.label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  )
  return (
    <Paper withBorder p="sm" radius="md" mb="md" data-escape-gruppen-lk>
      <Stack gap="xs">
        <Group justify="space-between" align="end">
          <Group gap="xs">
            <IconUsers size={18} />
            <Text fw={700}>Gruppen im Escape Room</Text>
          </Group>
          <Group gap="xs" align="end">
            <Select
              size="xs"
              w={110}
              label="Gruppengröße"
              data={['2', '3', '4', '5']}
              value={groesse}
              onChange={(v) => v && setGroesse(v)}
              allowDeselect={false}
            />
            <Checkbox size="xs" label="Begonnene Gruppen behalten" checked={behalten} onChange={(e) => setBehalten(e.currentTarget.checked)} />
            <Button
              size="xs"
              leftSection={<IconArrowsShuffle size={14} />}
              loading={laeuft}
              onClick={() => void aktion({ aktion: 'zufall', groesse: Number(groesse), behalten })}
              data-escape-zufall
            >
              Zufällig einteilen
            </Button>
          </Group>
        </Group>
        {!daten.gruppen.length && (
          <Text size="sm" c="dimmed">
            Noch keine Gruppen. Die Lernenden gründen selbst eine Gruppe und geben den Code weiter – oder du teilst zufällig ein.
          </Text>
        )}
        {daten.gruppen.map((g) => (
          <Group key={g.id} gap={6} wrap="wrap" data-escape-gruppe-lk={g.code}>
            <Text size="sm" fw={600} w={170}>
              {g.name}{' '}
              <Text span size="xs" c="dimmed">
                · {g.code} · {g.von === 'lehrkraft' ? 'eingeteilt' : 'selbst gebildet'}
              </Text>
            </Text>
            <Badge size="sm" variant="light" color={g.stand.fertig ? 'green' : 'blue'}>
              {g.stand.fertig ? 'fertig' : `Rätsel ${g.stand.stufe}`}
            </Badge>
            {g.mitglieder.map((m) => (
              <Person key={m.id} p={m} gruppe={g.id} />
            ))}
            <Button size="compact-xs" variant="subtle" color="red" onClick={() => void aktion({ aktion: 'aufloesen', gruppe: g.id })}>
              Auflösen
            </Button>
          </Group>
        ))}
        {daten.ohneGruppe.length > 0 && (
          <Group gap={6}>
            <Text size="sm" c="dimmed" w={170}>
              Noch ohne Gruppe:
            </Text>
            {daten.ohneGruppe.map((p) => (
              <Person key={p.id} p={p} />
            ))}
          </Group>
        )}
      </Stack>
    </Paper>
  )
}
