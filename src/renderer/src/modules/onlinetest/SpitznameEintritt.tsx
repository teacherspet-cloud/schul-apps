/**
 * Eintritt per QR-Code mit IServ, wenn die Lehrkraft Gäste mit Spitzname zugelassen hat (03.12.2026, Server:
 * src/server/spitzname.ts). Zwei Wege: „Mit IServ anmelden" oder „Ohne Konto – Spitzname". Danach zeigt die Seite
 * den persönlichen Rückkehrcode zum Aufschreiben; „Schon dabei?" meldet mit diesem Code auf einem anderen Gerät an.
 * Gilt für alle Code-Links (Aufgabe, Arbeitsblatt, Onlinetest, Reihe, Vokabel- und Grammatiktraining).
 */
import { Alert, Button, Card, Center, Code, Divider, Group, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'
import { senden } from './serverApi'

/** Gleiche Regel wie der Server (spitzname.ts): 2–20 Zeichen, Buchstaben/Ziffern/Leerzeichen/-/_/., ein Buchstabe */
export const spitznameOk = (s: string): boolean => {
  const t = s.normalize('NFC').replace(/\s+/g, ' ').trim()
  return t.length >= 2 && t.length <= 20 && /^[\p{L}\p{N} ._-]+$/u.test(t) && /\p{L}/u.test(t)
}

export function SpitznameEintritt({
  art,
  titel,
  code,
  seite,
  gast,
  weiter
}: {
  /** „Arbeitsblatt", „Onlinetest" … */
  art: string
  titel?: string
  code: string
  /** Pfad dieser Seite – Ziel nach der IServ-Anmeldung */
  seite: string
  /** POST-Weg für den Beitritt (Körper: {code, spitzname}) */
  gast: string
  /** Nach dem Beitritt (Antwort des Servers) bzw. nach der Rückkehr (null) */
  weiter: (antwort: Record<string, unknown> | null) => void
}): React.JSX.Element {
  const [modus, setModus] = useState<'neu' | 'zurueck'>('neu')
  const [name, setName] = useState('')
  const [rueck, setRueck] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const [fertig, setFertig] = useState<Record<string, unknown> | null>(null)

  const beitreten = async (): Promise<void> => {
    setLaeuft(true)
    setFehler('')
    try {
      setFertig(await senden<Record<string, unknown>>(gast, { code, spitzname: name }))
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft(false)
    }
  }
  const zurueck = async (): Promise<void> => {
    setLaeuft(true)
    setFehler('')
    try {
      await senden('/s/api/rueckkehr', { code: rueck })
      weiter(null)
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft(false)
    }
  }

  if (fertig)
    return (
      <Card withBorder padding="lg" data-rueckkehr-anzeige>
        <Title order={3} mb="xs">
          Dein Rückkehrcode
        </Title>
        <Text mb="md">
          Schreib ihn dir auf. Auf diesem Gerät geht es später von selbst weiter. Auf einem anderen Gerät scannst du denselben QR-Code und wählst „Schon dabei?“.
        </Text>
        <Center mb="md">
          <Code fz={32} px="lg" py="sm" style={{ letterSpacing: 4 }} data-rueckkehr-code>
            {String(fertig.rueckkehr ?? '')}
          </Code>
        </Center>
        <Button fullWidth size="lg" onClick={() => weiter(fertig)} data-rueckkehr-weiter>
          Aufgeschrieben – weiter
        </Button>
      </Card>
    )

  const rueckOk = rueck.replace(/[^A-Za-z0-9]/g, '').length === 8
  return (
    <Card withBorder padding="lg" data-spitzname-eintritt>
      <Text c="dimmed" size="sm">
        {art}
      </Text>
      {titel && (
        <Title order={3} mb="md">
          {titel}
        </Title>
      )}
      <Button
        fullWidth
        size="md"
        variant="light"
        onClick={() => window.location.assign(`/anmelden?ziel=${encodeURIComponent(seite)}`)}
        data-iserv-anmelden
      >
        Mit IServ anmelden
      </Button>
      <Divider my="md" label="oder ohne Konto" labelPosition="center" />
      {modus === 'neu' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (spitznameOk(name) && !laeuft) void beitreten()
          }}
        >
          <TextInput
            label="Dein Spitzname"
            description="Ein Name, unter dem deine Lehrkraft deine Arbeit sieht – dein echter Name ist nicht nötig (2 bis 20 Zeichen)."
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            size="md"
            maxLength={20}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            data-spitzname
          />
          {fehler && (
            <Alert color="red" mt="sm">
              {fehler}
            </Alert>
          )}
          <Button type="submit" mt="md" fullWidth size="md" disabled={!spitznameOk(name)} loading={laeuft} data-spitzname-weiter>
            Ohne Konto weiter
          </Button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (rueckOk && !laeuft) void zurueck()
          }}
        >
          <TextInput
            label="Dein Rückkehrcode"
            description="Der Code, den du beim ersten Mal aufgeschrieben hast, z. B. „ABCD-EFGH“."
            value={rueck}
            onChange={(e) => setRueck(e.currentTarget.value.toUpperCase())}
            size="md"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            data-rueckkehr-eingabe
          />
          {fehler && (
            <Alert color="red" mt="sm">
              {fehler}
            </Alert>
          )}
          <Button type="submit" mt="md" fullWidth size="md" disabled={!rueckOk} loading={laeuft} data-rueckkehr-los>
            Weitermachen
          </Button>
        </form>
      )}
      <Group justify="center" mt="sm">
        <Button variant="subtle" size="sm" onClick={() => (setModus(modus === 'neu' ? 'zurueck' : 'neu'), setFehler(''))} data-schon-dabei>
          {modus === 'neu' ? 'Schon dabei? Mit Rückkehrcode weitermachen' : 'Zum ersten Mal hier'}
        </Button>
      </Group>
    </Card>
  )
}
