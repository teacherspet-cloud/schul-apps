/**
 * Karte „Einzelne Lernende" in der Klassenübersicht (22.12.2026, abgestimmt – aus Sprachenlernen übernommen): Kurse ohne
 * Lerngruppe – für einzelne Lernende oder nur per QR-Code. Ein Klick öffnet die Kursseite im großen Fenster, „Neuer Kurs"
 * legt einen solchen Kurs an (Kurse für eine Lerngruppe entstehen an der Klasse).
 */
import { Badge, Button, Card, Group, Modal, Stack, Text, UnstyledButton } from '@mantine/core'
import { IconPlus, IconQrcode, IconUser } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { holen } from '../onlinetest/serverApi'
import { Freigeben } from '../lernen/VokabelTraining'
import { KursSeite } from '../lernen/kurs/KursSeite'

interface KursOhneGruppe {
  id: string
  titel: string
  ueberschrift?: string
  lerngruppe: string
  ohneGruppe?: boolean
  woerter: number
  lernende: number
  status: string
  code?: string
}

export function EinzelKurse(): React.JSX.Element | null {
  const [kurse, setKurse] = useState<KursOhneGruppe[] | null>(null)
  const [offen, setOffen] = useState<string | null>(null)
  const [neu, setNeu] = useState(false)
  const laden = useCallback(() => {
    void holen<{ zuweisungen: KursOhneGruppe[] }>('/server/vokabeln').then(
      (r) => setKurse((r.zuweisungen ?? []).filter((z) => z.ohneGruppe)),
      () => setKurse([])
    )
  }, [])
  useEffect(laden, [laden])
  if (!kurse) return null
  const laufend = [...kurse].sort((a, b) => (a.status === b.status ? 0 : a.status === 'offen' ? -1 : 1))
  return (
    <Card withBorder radius="md" padding="md" mt="md" data-einzelkurse={kurse.length}>
      <Group justify="space-between" mb={kurse.length ? 'xs' : 0}>
        <div>
          <Text fw={700}>Einzelne Lernende</Text>
          <Text size="xs" c="dimmed">
            Vokabelkurse ohne Lerngruppe – für einzelne Lernende oder nur per QR-Code.
          </Text>
        </div>
        <Button size="compact-sm" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setNeu(true)} data-einzelkurs-neu>
          Neuer Kurs
        </Button>
      </Group>
      {laufend.length > 0 && (
        <Stack gap={4}>
          {laufend.map((k) => (
            <UnstyledButton
              key={k.id}
              onClick={() => setOffen(k.id)}
              data-einzelkurs={k.id}
              style={{ borderRadius: 8, padding: '6px 8px', background: 'var(--mantine-color-default-hover)', opacity: k.status === 'offen' ? 1 : 0.6 }}
            >
              <Group justify="space-between" wrap="nowrap">
                <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                  {k.code && !k.lerngruppe.startsWith('Einzel') ? <IconQrcode size={16} /> : <IconUser size={16} />}
                  <Text size="sm" fw={600} truncate>
                    {k.ueberschrift || k.titel}
                  </Text>
                </Group>
                <Group gap={6} wrap="nowrap">
                  <Text size="xs" c="dimmed">
                    {k.woerter} Wörter · {k.lernende} Lernende
                  </Text>
                  {k.status !== 'offen' && (
                    <Badge size="xs" color="gray">
                      beendet
                    </Badge>
                  )}
                </Group>
              </Group>
            </UnstyledButton>
          ))}
        </Stack>
      )}
      {offen && (
        <Modal opened onClose={() => (setOffen(null), laden())} fullScreen title="Kurs für einzelne Lernende" data-einzelkurs-fenster>
          <KursSeite kursId={offen} onZurueck={() => (setOffen(null), laden())} geaendert={laden} />
        </Modal>
      )}
      {neu && <Freigeben ohneGruppe schliessen={() => (setNeu(false), laden())} />}
    </Card>
  )
}
