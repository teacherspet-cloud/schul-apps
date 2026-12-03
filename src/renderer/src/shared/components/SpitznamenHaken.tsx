/**
 * Haken beim Freigeben (03.12.2026, server/spitzname.ts): Mit IServ dürfen Lernende ohne Konto über den QR-Code
 * hinein – nur mit Spitzname und Rückkehrcode. Erscheint nur, wenn der QR-Code gewählt ist und IServ eingerichtet
 * ist; ohne IServ gibt es den Namensbeitritt ohnehin.
 */
import { Checkbox } from '@mantine/core'
import { serverIch } from '../plattform'

export function SpitznamenHaken({ qr, wert, setze }: { qr: boolean; wert: boolean; setze: (an: boolean) => void }): React.JSX.Element | null {
  if (!qr || !serverIch()?.iservAnmeldung) return null
  return (
    <Checkbox
      ml="xl"
      mt={6}
      label="Auch ohne Konto – mit Spitzname"
      description="Wer kein IServ-Konto nutzt, gibt nur einen Spitznamen ein und bekommt einen Rückkehrcode zum Aufschreiben. Die Arbeit erscheint unter diesem Spitznamen."
      checked={wert}
      onChange={(e) => setze(e.currentTarget.checked)}
      data-spitznamen-haken
    />
  )
}
