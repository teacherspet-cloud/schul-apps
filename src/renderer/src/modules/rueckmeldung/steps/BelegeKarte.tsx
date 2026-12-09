import { Badge, Button, Collapse, Group, Paper, Stack, Table, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconChevronRight, IconScale } from '@tabler/icons-react'
import { useState } from 'react'
import { bewertungNeuVorschlagen } from '../auftrag'
import { zaehlText, zaehlung } from '../belege'
import { offeneVorschlaege } from '../markieren'
import type { Abgabe, Rueckmeldung } from '../model/types'

/**
 * Belege und Zählung je Kriterium (09.12.2026, Etappe 3) – nur für die Lehrkraft, nicht im Bogen: welche markierten
 * Stellen zu welchem Kriterium gehören, die Fehler je Zeichen (Flüchtigkeit getrennt, „s. o." nicht doppelt), Umfang,
 * Fehler je 100 Wörter (nur als Information, nicht wo das Land es ausschließt) und die Regel des Landes. Daraus lässt
 * sich die Bewertung von der KI neu vorschlagen; bestätigt wird wie immer von der Lehrkraft.
 */
export default function BelegeKarte({ r, a, docId }: { r: Rueckmeldung; a: Abgabe; docId: string }): React.JSX.Element | null {
  const [offen, setOffen] = useState(false)
  const z = zaehlung(r, a)
  const markiert = z.kriterien.some((k) => k.belege.length) || z.ohneKriterium.length > 0
  if (!z.kriterien.length && !markiert) return null
  const vorschlaege = offeneVorschlaege(a.bogen).length
  return (
    <Paper withBorder p="xs" radius="md" data-rm-belege>
      <Group justify="space-between" wrap="nowrap">
        <UnstyledButton onClick={() => setOffen((o) => !o)} aria-expanded={offen} data-rm-belege-auf>
          <Group gap={6} wrap="nowrap">
            {offen ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
            <Text size="sm" fw={600}>
              Belege & Zählung
            </Text>
            <Text size="xs" c="dimmed">
              {z.woerter} Wörter · {z.sprachfehler} Sprachfehler gewertet{z.je100 != null ? ` (${z.je100} je 100 Wörter)` : ''}
            </Text>
            {vorschlaege > 0 && (
              <Tooltip label="Vorschläge der KI zählen erst, wenn sie übernommen sind">
                <Badge size="xs" color="orange" variant="light">
                  {vorschlaege} offen
                </Badge>
              </Tooltip>
            )}
          </Group>
        </UnstyledButton>
        {z.kriterien.length > 0 && (
          <Tooltip label="Die KI schlägt Punkte bzw. Stufen neu vor – mit diesen Belegen und der Zählung als Grundlage. Bestätigt wird wie immer von Hand.">
            <Button
              size="compact-xs"
              variant="light"
              leftSection={<IconScale size={12} />}
              onClick={() => bewertungNeuVorschlagen(r, docId, a.id)}
              data-rm-bewertung-neu
            >
              Bewertung aus den Belegen vorschlagen
            </Button>
          </Tooltip>
        )}
      </Group>
      <Collapse expanded={offen}>
        <Stack gap={6} mt="xs">
          {z.kriterien.length > 0 && (
            <Table withRowBorders verticalSpacing={4} fz="xs" data-rm-belege-tabelle>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Kriterium</Table.Th>
                  <Table.Th>Zählung</Table.Th>
                  <Table.Th>Belege</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {z.kriterien.map((k) => (
                  <Table.Tr key={k.name} data-rm-beleg-kriterium={k.name}>
                    <Table.Td fw={600}>{k.name}</Table.Td>
                    <Table.Td data-rm-zaehlung>{zaehlText(k) || '–'}</Table.Td>
                    <Table.Td>
                      {k.belege.length ? (
                        <Text size="xs" lineClamp={3}>
                          {k.belege
                            .map(
                              (b) =>
                                `„${b.zitat.length > 40 ? `${b.zitat.slice(0, 40)} …` : b.zitat}"${b.zeichen ? ` ${b.zeichen}` : b.art === 'lob' ? ' ✓' : ''}`
                            )
                            .join(' · ')}
                        </Text>
                      ) : (
                        <Text size="xs" c="dimmed">
                          keine
                        </Text>
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
          {z.ohneKriterium.length > 0 && (
            <Text size="xs" c="dimmed" data-rm-ohne-kriterium>
              {z.ohneKriterium.length} Markierung{z.ohneKriterium.length === 1 ? '' : 'en'} ohne Kriterium – im Menü der Randnotiz zuordnen.
            </Text>
          )}
          {z.regel && (
            <Text size="xs" c="dimmed">
              Regel des Landes: {z.regel}
            </Text>
          )}
          {z.je100 == null && z.regel && (
            <Text size="xs" c="dimmed">
              Keine Fehlerquote – das Land schließt einen Fehlerquotienten aus.
            </Text>
          )}
        </Stack>
      </Collapse>
    </Paper>
  )
}
