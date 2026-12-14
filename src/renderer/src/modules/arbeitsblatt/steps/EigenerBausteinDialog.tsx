import { Badge, Button, Group, Modal, Stack, Text, Textarea } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import type { Worksheet } from '../model/types'

/**
 * „Eigener Baustein mit KI …" (Wunsch der Lehrkraft, 14.12.2026): Wunsch eingeben (mit Beispiel-Chips), dann läuft die
 * Erstellung als Auftrag im Hintergrund (bausteinAuftrag.tsx, Wunsch der Lehrkraft am selben Abend). Rückfragen der KI
 * kommen als kleines Fenster, der fertige Baustein steht direkt an der gewählten Stelle (Strg+Z nimmt ihn zurück).
 */
export interface EinfuegeStelleWahl {
  nebenId: string
  versatz: 0 | 1
}

const ALLGEMEIN = [
  'Zuordnung mit Linien',
  'Fehlertext zum Verbessern',
  'Stationskarte',
  'Kreuzworträtsel',
  'Ich-kann-Checkliste',
  'Übersicht als Lernlandkarte'
]
const JE_FACH: [RegExp, string[]][] = [
  [/mathe/i, ['Domino Bruch ↔ Dezimalzahl', 'Rechenpyramide', 'Zahlenmauer', 'Kopfrechen-Blitz mit 10 Aufgaben']],
  [
    /englisch|franz|spanisch|latein|italien|russisch|niederl/i,
    ['Dialog mit Lücken', 'Wortschatz-Domino', 'Bildbeschreibung mit Satzanfängen', 'Rollenkarten für ein Gespräch']
  ],
  [/deutsch/i, ['Wortarten-Sortierkasten', 'Schreibplan mit Satzanfängen', 'Comic mit leeren Sprechblasen']],
  [/bio|chemie|physik|nawi|sachunterricht/i, ['Beschriftung einer Abbildung', 'Versuchsskizze mit Fragen', 'Steckbrief']],
  [
    /geschichte|politik|erdkunde|geo|gesellschaft|religion|ethik|wirtschaft/i,
    ['Zeitstrahl zum Ergänzen', 'Pro-und-Contra-Tabelle', 'Quellenarbeit in drei Schritten']
  ]
]

export function EigenerBausteinDialog({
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
  /** Startet den Auftrag im Hintergrund (bausteinAuftrag.tsx) – das Fenster schließt sofort */
  onStarten: (wunsch: string, stelle: EinfuegeStelleWahl) => void
}): React.JSX.Element {
  const [wunsch, setWunsch] = useState('')
  // Jedes Öffnen beginnt leer
  useEffect(() => {
    if (opened) setWunsch('')
  }, [opened])
  const beispiele = useMemo(() => [...(JE_FACH.find(([re]) => re.test(ws.meta.subjectId))?.[1] ?? []), ...ALLGEMEIN].slice(0, 9), [ws.meta.subjectId])
  const los = (): void => {
    if (!stelle || wunsch.trim().length < 3) return
    onStarten(wunsch.trim(), stelle)
    onClose()
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="lg"
      title={
        <Group gap="xs">
          <IconSparkles size={18} />
          <Text fw={600}>Eigener Baustein mit KI</Text>
          <Badge variant="light" size="sm">
            {stelle?.versatz === 0 ? 'darüber' : 'darunter'}
          </Badge>
        </Group>
      }
      data-eigener-baustein
    >
      <Stack>
        <Textarea
          label="Was soll an dieser Stelle stehen?"
          description="So genau wie möglich: Art, Umfang, Besonderheiten. Thema, Klasse und die Bausteine ringsum kennt die KI schon."
          placeholder="z. B. Domino mit 12 Karten zum Ausschneiden: Bruch ↔ Dezimalzahl, mit Lösungsreihenfolge"
          autosize
          minRows={3}
          maxRows={8}
          value={wunsch}
          onChange={(e) => setWunsch(e.currentTarget.value)}
          data-autofocus
          data-eigen-wunsch
        />
        <Group gap={6}>
          {beispiele.map((b) => (
            <Button
              key={b}
              size="compact-xs"
              radius="xl"
              variant="light"
              onClick={() => setWunsch((w) => (w.trim() ? `${w.trim()}; ${b}` : b))}
              data-eigen-beispiel={b}
            >
              {b}
            </Button>
          ))}
        </Group>
        <Text size="xs" c="dimmed">
          Läuft im Hintergrund (Auftragsleiste unten rechts) – das Blatt bleibt bedienbar, der Baustein erscheint an dieser Stelle. Keine Namen von Lernenden
          eintragen.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Abbrechen
          </Button>
          <Button leftSection={<IconSparkles size={16} />} disabled={wunsch.trim().length < 3} onClick={los} data-eigen-los>
            Im Hintergrund erstellen
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
