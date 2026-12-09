import { Container, ScrollArea, Stack, Text, Title } from '@mantine/core'
import { Explorer } from '../shared/components/explorer/Explorer'
import { useNavigation } from '../shared/navigation'
import type { Material } from './materialien'
import { useTelefon } from '../shared/touch/touchModus'
import MaterialienMobil from '../shared/components/MaterialienMobil'

/** Die übergreifende Seite hat keine „eigenen" Materialien – alle kommen als Karte ihres Programms */
const KEINE: Material[] = []

/**
 * „Themenbereiche" – alle Materialarten eines Fachs als Einheit (Paket 10b).
 *
 * Erreichbar von der Startseite (Abschnitt „Themenbereiche", Suchtreffer) und aus dem ⋯ am
 * Fach in jeder Bibliothek. In einem Bereich liegen Arbeitsblatt, Lernzielkontrolle,
 * Grammatiktest, Klassenarbeit und Vokabeltest nebeneinander; ein Klick öffnet im richtigen
 * Programm, „Neu in diesem Bereich" legt in einem wählbaren Programm an.
 *
 * Seit 09.12.2026 (Explorer Etappe 2) derselbe Explorer wie in den Programmen, über alle Materialarten.
 */
export default function Themenuebersicht(): React.JSX.Element {
  const ziel = useNavigation((s) => s.themenZiel)
  // Am Telefon eine eigene, einfachere Ansicht (10.10.2026, Option 1) – PC und iPad behalten den Baum
  const telefon = useTelefon()
  if (telefon) return <MaterialienMobil />
  return (
    <ScrollArea h="100%">
      <Container size="xl" py="lg">
        <Stack gap={4} mb="md">
          <Title order={2}>Themenbereiche</Title>
          <Text c="dimmed" size="sm">
            Alle Materialarten je Fach und Themenbereich – ein Klick öffnet im passenden Programm.
          </Text>
        </Stack>
        <Explorer moduleId={null} eigene={KEINE} ziel={ziel ?? undefined} />
      </Container>
    </ScrollArea>
  )
}
