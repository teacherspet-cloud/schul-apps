/**
 * Schloss eines digitalen Escape Rooms (Etappe 4, 17.12.2026): Code eingeben → der Server prüft; richtig öffnet das nächste
 * Rätsel (das Blatt lädt neu), falsch zählt – nach 3 Fehlern 1 Minute Pause mit Tipp. „Tipp" fragt den Server: das Programm
 * prüft die Einträge, die KI formuliert nur den Hinweis, sonst kommen die Hilfekarten.
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Group, Paper, Stack, Text, TextInput } from '@mantine/core'
import { IconBulb, IconLock, IconLockOpen } from '@tabler/icons-react'
import type { EscapeSicht } from '@shared/escapeDigital'
import { senden } from './serverApi'
import { EscapeLegeflaeche } from './EscapeLegeflaeche'

export function EscapeSchloss(p: {
  id: string
  sicht: EscapeSicht
  /** Speichert den Stand und liefert Einträge und Felder für den Hinweis */
  vorbereiten: () => Promise<{ antworten: Record<string, string>; felder: unknown[] }>
  /** Nach dem richtigen Code: Blatt mit dem nächsten Rätsel laden */
  geoeffnet: () => void
  nurAnsehen?: boolean
}): React.JSX.Element {
  const [sicht, setSicht] = useState(p.sicht)
  const [code, setCode] = useState('')
  const [laeuft, setLaeuft] = useState<'code' | 'tipp' | null>(null)
  const [meldung, setMeldung] = useState<{ farbe: string; text: string } | null>(null)
  const [rest, setRest] = useState(p.sicht.sperreSekunden)
  useEffect(() => setRest(sicht.sperreSekunden), [sicht])
  useEffect(() => {
    if (rest <= 0) return
    const t = window.setTimeout(() => setRest((r) => r - 1), 1000)
    return () => window.clearTimeout(t)
  }, [rest])

  const pruefen = async (): Promise<void> => {
    if (!code.trim()) return
    setLaeuft('code')
    setMeldung(null)
    try {
      await p.vorbereiten()
      const r = await senden<{ ergebnis: string; pause?: boolean; escape: EscapeSicht }>('/s/api/blatt/escape/code', { id: p.id, code })
      setSicht(r.escape)
      if (r.ergebnis === 'richtig') {
        setMeldung({ farbe: 'green', text: r.escape.fertig ? 'Geschafft – das letzte Schloss ist offen!' : 'Richtig! Das nächste Rätsel öffnet sich …' })
        setCode('')
        window.setTimeout(p.geoeffnet, 900)
      } else if (r.ergebnis === 'falsch')
        setMeldung({
          farbe: 'orange',
          text: r.pause
            ? 'Leider falsch. Ihr habt eine Minute Pause – nutzt sie: Unten steht ein Tipp.'
            : `Leider falsch. Noch ${r.escape.rest} ${r.escape.rest === 1 ? 'Versuch' : 'Versuche'} bis zur Pause.`
        })
      else if (r.ergebnis === 'gesperrt') setMeldung({ farbe: 'orange', text: 'Noch Pause – gleich könnt ihr es wieder versuchen.' })
    } catch (e) {
      setMeldung({ farbe: 'red', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setLaeuft(null)
    }
  }

  const tipp = async (): Promise<void> => {
    setLaeuft('tipp')
    setMeldung(null)
    try {
      const { antworten, felder } = await p.vorbereiten()
      const r = await senden<{ escape: EscapeSicht }>('/s/api/blatt/escape/tipp', { id: p.id, antworten, felder })
      setSicht(r.escape)
    } catch (e) {
      setMeldung({ farbe: 'orange', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setLaeuft(null)
    }
  }

  if (sicht.fertig)
    return (
      <Paper withBorder p="md" radius="md" bg="green.0" data-escape-schloss-app="fertig">
        <Group gap="xs">
          <IconLockOpen size={22} />
          <Text fw={700}>Alle {sicht.gesamt} Rätsel gelöst – ihr seid entkommen!</Text>
        </Group>
      </Paper>
    )
  return (
    <Paper withBorder p="md" radius="md" data-escape-schloss-app={sicht.stufe} style={{ position: 'sticky', top: 8, zIndex: 30 }}>
      <Stack gap="xs">
        <Group gap="xs" wrap="nowrap">
          <IconLock size={20} />
          <Text fw={700}>
            Rätsel {sicht.stufe} von {sicht.gesamt}
            {sicht.titel ? `: ${sicht.titel}` : ''}
          </Text>
        </Group>
        {!p.nurAnsehen && (
          <Group gap="xs" align="end">
            <TextInput
              label="Euer Code"
              placeholder={'•'.repeat(Math.max(3, sicht.laenge))}
              value={code}
              onChange={(e) => setCode(e.currentTarget.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && void pruefen()}
              disabled={rest > 0}
              autoComplete="off"
              autoCapitalize="characters"
              styles={{ input: { fontSize: 20, letterSpacing: 4, fontWeight: 700, width: `${Math.max(6, sicht.laenge + 3)}ch` } }}
              data-escape-code
            />
            <Button
              onClick={() => void pruefen()}
              loading={laeuft === 'code'}
              disabled={rest > 0 || !code.trim()}
              leftSection={<IconLockOpen size={16} />}
              data-escape-oeffnen
            >
              {rest > 0 ? `Pause ${rest} s` : 'Öffnen'}
            </Button>
            <Button
              variant="light"
              color="yellow"
              onClick={() => void tipp()}
              loading={laeuft === 'tipp'}
              leftSection={<IconBulb size={16} />}
              data-escape-tipp
            >
              Tipp
            </Button>
            {sicht.legen && <EscapeLegeflaeche key={sicht.stufe} id={p.id} nr={sicht.stufe} legen={sicht.legen} lage={sicht.lage} />}
          </Group>
        )}
        {meldung && (
          <Text size="sm" c={meldung.farbe} fw={600} data-escape-meldung>
            {meldung.text}
          </Text>
        )}
        {sicht.hinweise.map((h, i) => (
          <Alert key={i} color="yellow" variant="light" p="xs" icon={<IconBulb size={16} />} data-escape-hinweis={h.art}>
            <Text size="sm">
              <b>Tipp {i + 1}:</b> {h.text}
            </Text>
          </Alert>
        ))}
      </Stack>
    </Paper>
  )
}
