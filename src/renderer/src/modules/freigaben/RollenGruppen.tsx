/**
 * Rollenspiel digital – Übersicht der Lehrkraft (Etappe 4, 18.12.2026): Gruppen mit Rollen, zufällig einteilen (Rollen
 * der Reihe nach), Personen umsetzen, Rollen vergeben, Gruppen auflösen, „So ist es tatsächlich ausgegangen"
 * freischalten und den KI-Übungspartner an- oder ausschalten – auch das Sprechen mit der KI samt Minuten (18.12.2026).
 * Lädt alle 15 s nach.
 */
import { useEffect, useState } from 'react'
import { Badge, Button, Group, Menu, Paper, Select, Stack, Switch, Text } from '@mantine/core'
import { IconArrowsShuffle, IconMasksTheater } from '@tabler/icons-react'
import { holen, senden } from '../onlinetest/serverApi'
import { notifyError } from '../../shared/util'

export interface RollenGruppenLk {
  rollen: { nr: number; name: string }[]
  ki: boolean
  ausgang?: boolean
  ausgangFrei?: boolean
  /** Sprechen mit der KI (18.12.2026): nur mit eingerichteter Gesprächs-KI; Minuten je Gespräch und je Person und Blatt */
  sprechen?: { verfuegbar: boolean; an: boolean; gespraech: number; blatt: number }
  gruppen: {
    id: string
    name: string
    code: string
    von: 'lehrkraft' | 'lernende'
    mitglieder: { id: string; name: string; da: boolean; rolle: number | null }[]
  }[]
  ohneGruppe: { id: string; name: string }[]
}

export function RollenGruppen({ id, daten: anfang }: { id: string; daten: RollenGruppenLk }): React.JSX.Element {
  const [daten, setDaten] = useState(anfang)
  const [groesse, setGroesse] = useState(String(Math.max(2, Math.min(8, anfang.rollen.length))))
  const [laeuft, setLaeuft] = useState(false)
  const neu = (): void =>
    void holen<{ rollenspiel?: RollenGruppenLk }>(`/server/blaetter/${id}`).then(
      (x) => x.rollenspiel && setDaten(x.rollenspiel),
      () => undefined
    )
  useEffect(() => {
    const t = setInterval(neu, 15_000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const aktion = async (k: Record<string, unknown>): Promise<void> => {
    setLaeuft(true)
    try {
      await senden(`/server/blaetter/${id}/rollen-gruppen`, k)
      neu()
    } catch (e) {
      notifyError(e)
    } finally {
      setLaeuft(false)
    }
  }
  const rollenName = (nr: number | null): string =>
    nr === null ? 'ohne Rolle' : nr === 0 ? 'beobachtet' : daten.rollen.find((r) => r.nr === nr)?.name ?? `Rolle ${nr}`
  const ziele = (ausser?: string): { id: string; label: string }[] => [
    ...daten.gruppen.filter((g) => g.id !== ausser).map((g) => ({ id: g.id, label: g.name })),
    { id: 'neu', label: 'Neue Gruppe' },
    ...(ausser ? [{ id: '', label: 'Aus der Gruppe nehmen' }] : [])
  ]
  const Person = ({ p, gruppe }: { p: { id: string; name: string; da?: boolean; rolle?: number | null }; gruppe?: string }): React.JSX.Element => (
    <Menu>
      <Menu.Target>
        <Badge component="button" variant="outline" color={p.da === false ? 'gray' : 'grape'} style={{ cursor: 'pointer' }} data-rollen-person-lk={p.id}>
          {p.name}
          {gruppe ? ` · ${rollenName(p.rolle ?? null)}` : ''}
        </Badge>
      </Menu.Target>
      <Menu.Dropdown>
        {gruppe && (
          <>
            <Menu.Label>Rolle</Menu.Label>
            {[...daten.rollen, { nr: 0, name: 'Beobachten' }].map((r) => (
              <Menu.Item key={r.nr} onClick={() => void aktion({ aktion: 'rolle', nutzer: p.id, nr: r.nr })}>
                {r.name}
              </Menu.Item>
            ))}
            <Menu.Divider />
          </>
        )}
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
    <Paper withBorder p="sm" radius="md" mb="md" data-rollen-gruppen-lk>
      <Stack gap="xs">
        <Group justify="space-between" align="end">
          <Group gap="xs">
            <IconMasksTheater size={18} />
            <Text fw={700}>Gruppen im Rollenspiel</Text>
          </Group>
          <Group gap="xs" align="end">
            <Select
              size="xs"
              w={110}
              label="Gruppengröße"
              data={['2', '3', '4', '5', '6', '7', '8']}
              value={groesse}
              onChange={(v) => v && setGroesse(v)}
              allowDeselect={false}
            />
            <Button
              size="xs"
              leftSection={<IconArrowsShuffle size={14} />}
              loading={laeuft}
              onClick={() => {
                if (!daten.gruppen.length || window.confirm('Alle bisherigen Gruppen werden durch eine neue, zufällige Einteilung ersetzt. Fortfahren?'))
                  void aktion({ aktion: 'zufall', groesse: Number(groesse) })
              }}
              data-rollen-zufall
            >
              Zufällig einteilen
            </Button>
          </Group>
        </Group>
        <Group gap="lg">
          <Switch
            size="sm"
            label="KI-Übungspartner"
            checked={daten.ki}
            onChange={(e) => void aktion({ aktion: 'ki', an: e.currentTarget.checked })}
            data-rollen-ki-lk
          />
          {daten.ki && daten.sprechen?.verfuegbar && (
            <Group gap="xs" data-rollen-sprechen-lk>
              <Switch
                size="sm"
                label="Sprechen mit der KI"
                checked={daten.sprechen.an}
                onChange={(e) => void aktion({ aktion: 'sprechen', an: e.currentTarget.checked })}
                data-rollen-sprechen-an
              />
              {daten.sprechen.an && (
                <>
                  <Select
                    size="xs"
                    w={130}
                    aria-label="Minuten je Gespräch"
                    data={['2', '3', '5', '8', '10'].map((v) => ({ value: v, label: `${v} Min./Gespräch` }))}
                    value={String(daten.sprechen.gespraech)}
                    onChange={(v) => v && void aktion({ aktion: 'sprechen', an: true, minuten: Number(v) })}
                    allowDeselect={false}
                  />
                  <Select
                    size="xs"
                    w={150}
                    aria-label="Minuten je Person"
                    data={['5', '10', '15', '20', '30', '45', '60'].map((v) => ({ value: v, label: `${v} Min./Person` }))}
                    value={String(daten.sprechen.blatt)}
                    onChange={(v) => v && void aktion({ aktion: 'sprechen', an: true, minutenBlatt: Number(v) })}
                    allowDeselect={false}
                    data-rollen-sprechen-blatt
                  />
                </>
              )}
            </Group>
          )}
          {daten.ausgang && (
            <Switch
              size="sm"
              label="„So ist es tatsächlich ausgegangen“ freigeschaltet"
              checked={Boolean(daten.ausgangFrei)}
              onChange={(e) => void aktion({ aktion: 'ausgang', an: e.currentTarget.checked })}
              data-rollen-ausgang-lk
            />
          )}
        </Group>
        <Text size="xs" c="dimmed">
          Rollen: {daten.rollen.map((r) => r.name).join(' · ')}. Beim zufälligen Einteilen gehen die Rollen der Reihe nach an die Mitglieder, weitere Personen
          beobachten. Ein Klick auf eine Person vergibt eine Rolle oder setzt sie um.
        </Text>
        {!daten.gruppen.length && (
          <Text size="sm" c="dimmed">
            Noch keine Gruppen. Die Lernenden gründen selbst eine Gruppe und geben den Code weiter – oder die Einteilung erfolgt hier zufällig.
          </Text>
        )}
        {daten.gruppen.map((g) => (
          <Group key={g.id} gap={6} wrap="wrap" data-rollen-gruppe-lk={g.code}>
            <Text size="sm" fw={600} w={170}>
              {g.name}{' '}
              <Text span size="xs" c="dimmed">
                · {g.code} · {g.von === 'lehrkraft' ? 'eingeteilt' : 'selbst gebildet'}
              </Text>
            </Text>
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
