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
import { useEffect, useState } from 'react'
import { serverIch } from '../plattform'
import { holen, senden } from '../../modules/onlinetest/serverApi'
import { notifyError } from '../util'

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

/**
 * Haken bei einer BESTEHENDEN Freigabe (09.12.2026): erscheint unter jedem QR-Code (Zugang) – die Art steht im Link
 * (/s/w/…, /s/t/… usw.). Liest den Stand am Server und ändert ihn sofort; bei fremden Freigaben (nur ansehen) erscheint
 * er nicht.
 */
export function SpitznamenSchalter({ link, code }: { link: string; code: string }): React.JSX.Element | null {
  const art = /\/s\/(t|f|w|rq|vt|gt)\//.exec(link)?.[1]
  const iserv = Boolean(serverIch()?.iservAnmeldung)
  const [an, setAn] = useState<boolean | null>(null)
  useEffect(() => {
    if (!art || !iserv) return
    let aktiv = true
    holen<{ an: boolean }>(`/server/spitznamen?art=${art}&code=${encodeURIComponent(code)}`).then(
      (r) => aktiv && setAn(r.an),
      () => aktiv && setAn(null)
    )
    return () => {
      aktiv = false
    }
  }, [art, code, iserv])
  if (!art || an === null) return null
  return (
    <SpitznamenHaken
      qr
      wert={an}
      setze={(neu) => {
        setAn(neu)
        senden<{ an: boolean }>('/server/spitznamen', { art, code, an: neu }).then(
          (r) => setAn(r.an),
          (e: unknown) => {
            setAn(!neu)
            notifyError(e, 'Nicht geändert')
          }
        )
      }}
    />
  )
}
