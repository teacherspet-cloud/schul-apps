/**
 * „Lernvideo dazu" (10.12.2026): aus Arbeitsblatt und Unterrichtsreihe ein Lernvideo mit Fach, Jahrgang, Lerngruppe,
 * Thema und Lernziel beginnen (start.ts). Nur, wenn die App „Lernvideos" für die Person freigegeben ist.
 */
import { Button, type ButtonProps } from '@mantine/core'
import { IconMovie } from '@tabler/icons-react'
import { appFreigegeben } from '../../shared/plattform'
import { lernvideoStarten, type LernvideoVorgabe } from './start'

export function LernvideoDazuKnopf({ vorgabe, ...rest }: { vorgabe: () => LernvideoVorgabe } & ButtonProps): React.JSX.Element | null {
  if (!appFreigegeben('lernvideos')) return null
  return (
    <Button variant="light" leftSection={<IconMovie size={16} />} onClick={() => lernvideoStarten(vorgabe())} data-lernvideo-dazu {...rest}>
      Lernvideo dazu
    </Button>
  )
}

/** Erstes Lernziel aus einem Freitext (eine Zeile, ohne Aufzählungszeichen) */
export const erstesLernziel = (text: string | undefined): string =>
  (text ?? '')
    .split('\n')
    .map((z) => z.replace(/^[-•*\d.)\s]+/, '').trim())
    .find(Boolean) ?? ''
