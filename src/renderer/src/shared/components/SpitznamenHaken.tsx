/**
 * Haken beim Freigeben (03.12.2026, server/spitzname.ts): Mit IServ dürfen Lernende ohne Konto über den QR-Code
 * hinein – nur mit Spitzname und Rückkehrcode. Erscheint nur, wenn der QR-Code gewählt ist und IServ eingerichtet
 * ist; ohne IServ gibt es den Namensbeitritt ohnehin.
 *
 * Deutlich sichtbar (03.12.2026, Befund der Lehrkraft: Freigabe nur mit QR-Haken, der Spitznamen-Haken wurde
 * übersehen – der Link verlangte dann IServ): eigener umrandeter Kasten direkt unter dem QR-Haken, bleibt aber
 * abgewählt (Entscheidung der Lehrkraft).
 */
import { Checkbox, Paper, Text } from '@mantine/core'
import { serverIch } from '../plattform'

export function SpitznamenHaken({ qr, wert, setze }: { qr: boolean; wert: boolean; setze: (an: boolean) => void }): React.JSX.Element | null {
  if (!qr || !serverIch()?.iservAnmeldung) return null
  return (
    <Paper
      withBorder
      p="sm"
      mt={8}
      mb="sm"
      radius="md"
      style={{ borderColor: 'var(--mantine-color-blue-5)', background: 'var(--mantine-color-blue-light)' }}
      data-spitznamen-kasten
    >
      <Checkbox
        label={
          <Text fw={600} size="sm">
            Auch ohne IServ-Konto – mit Spitzname
          </Text>
        }
        description={
          wert
            ? 'Wer kein IServ-Konto nutzt, gibt einen Spitznamen ein und bekommt einen Rückkehrcode zum Aufschreiben. Die Arbeit erscheint unter diesem Spitznamen.'
            : 'Ohne diesen Haken verlangt der QR-Code eine Anmeldung mit IServ.'
        }
        checked={wert}
        onChange={(e) => setze(e.currentTarget.checked)}
        data-spitznamen-haken
      />
    </Paper>
  )
}
