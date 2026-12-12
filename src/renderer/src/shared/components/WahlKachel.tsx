/**
 * Wahlkachel (12.12.2026 aus der Rückmeldung hierher geholt): klein = Symbol links, Titel und Satz rechts (Rückmeldung:
 * „Anderes Material“, „Hochladen“ …); groß = Farbfläche mit Symbol oben, darunter Titel, Satz und ein Hinweis
 * (Neu-Kacheln in Lernvideos und Hörtexten).
 */
import { Badge, Group, Text, ThemeIcon, UnstyledButton } from '@mantine/core'
import './medien.css'

export function WahlKachel({
  icon,
  titel,
  text,
  onClick,
  aktiv,
  gross,
  farbe,
  hinweis,
  ...rest
}: {
  icon: React.ReactNode
  titel: string
  text: string
  onClick: () => void
  aktiv?: boolean
  /** Große Kachel mit Farbfläche */
  gross?: boolean
  /** Farbe der Fläche (groß), z. B. „grape“ oder ein CSS-Verlauf */
  farbe?: string
  /** Kleine Plakette unter dem Text, z. B. „kostenlos“ */
  hinweis?: string
} & Record<`data-${string}`, string | boolean>): React.JSX.Element {
  if (gross) {
    const hintergrund = farbe?.includes('gradient') || farbe?.startsWith('#') ? farbe : `var(--mantine-color-${farbe ?? 'blue'}-6)`
    return (
      <UnstyledButton className="wahlkachel" data-gross onClick={onClick} data-aktiv={aktiv || undefined} aria-pressed={aktiv} {...rest}>
        <div className="wahlkachel-flaeche" style={{ background: hintergrund }} aria-hidden>
          {icon}
        </div>
        <div className="wahlkachel-text">
          <Text fw={700}>{titel}</Text>
          <Text size="sm" c="dimmed" mt={2}>
            {text}
          </Text>
          {hinweis && (
            <Badge size="sm" variant="light" color="gray" mt={8}>
              {hinweis}
            </Badge>
          )}
        </div>
      </UnstyledButton>
    )
  }
  return (
    <UnstyledButton className="wahlkachel" onClick={onClick} data-aktiv={aktiv || undefined} aria-pressed={aktiv} {...rest}>
      <Group wrap="nowrap" gap="sm" align="flex-start">
        <ThemeIcon size={40} variant="light" radius="md">
          {icon}
        </ThemeIcon>
        <div style={{ minWidth: 0 }}>
          <Text fw={600}>{titel}</Text>
          <Text size="xs" c="dimmed">
            {text}
          </Text>
        </div>
      </Group>
    </UnstyledButton>
  )
}
