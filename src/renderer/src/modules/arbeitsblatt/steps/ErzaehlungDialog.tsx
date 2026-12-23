import { Button, Group, Modal, Stack, Text } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { STANDARD_ERZAEHLUNG } from '../didactics/erzaehlung'
import type { ErzaehlungSetup, Worksheet } from '../model/types'
import type { EinfuegeStelleWahl } from './EigenerBausteinDialog'
import ErzaehlungKarte from './ErzaehlungKarte'

/**
 * „Geschichtserzählung mit KI …" im Editor (23.12.2026): dieselben Einstellungen wie die Materialform; die Erstellung läuft
 * als Auftrag im Hintergrund (bausteinAuftrag.tsx, erzaehlungAuftrag) und steht danach an der gewählten Stelle.
 */
export function ErzaehlungDialog({
  opened,
  ws,
  stelle,
  onClose,
  onStarten
}: {
  opened: boolean
  ws: Worksheet
  stelle: EinfuegeStelleWahl | null
  onClose: () => void
  onStarten: (setup: ErzaehlungSetup, stelle: EinfuegeStelleWahl) => void
}): React.JSX.Element {
  const [setup, setSetup] = useState<ErzaehlungSetup>({ ...STANDARD_ERZAEHLUNG, ...ws.meta.erzaehlung })
  useEffect(() => {
    if (opened) setSetup({ ...STANDARD_ERZAEHLUNG, ...ws.meta.erzaehlung })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened])
  return (
    <Modal opened={opened} onClose={onClose} size="lg" title={<Text fw={600}>Geschichtserzählung mit KI</Text>} data-erzaehlung-dialog>
      <Stack gap="sm">
        <Text size="sm">
          Zum Thema „{ws.meta.topic}" (Klasse {ws.meta.grade}). Erzählung, Hörfassung und Aufgaben kommen an die gewählte Stelle; der Prüfbericht steht im
          Lösungsteil.
        </Text>
        <ErzaehlungKarte setup={setup} onChange={setSetup} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Abbrechen
          </Button>
          <Button
            leftSection={<IconSparkles size={16} />}
            disabled={!stelle}
            onClick={() => {
              if (stelle) onStarten(setup, stelle)
              onClose()
            }}
            data-erzaehlung-starten
          >
            Erzählung erstellen
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
