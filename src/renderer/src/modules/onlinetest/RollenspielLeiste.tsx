/**
 * Rollenspiel digital (Etappe 4, 18.12.2026; shared/rollenspielDigital.ts): Gruppe per Code bilden, Rolle wählen – dann
 * erscheint die eigene Rollenkarte im Blatt (fremde bleiben verdeckt). Die gemeinsamen Bögen füllt die Gruppe live aus
 * (je Feld schreibt eine Person). Auf Wunsch spielt die KI eine andere Rolle als schriftlicher Übungspartner.
 */
import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Group, Paper, SegmentedControl, Select, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { IconMasksTheater, IconMessageChatbot, IconRefresh, IconSend, IconUsers } from '@tabler/icons-react'
import type { RollenspielSicht, RsBeitrag } from '@shared/rollenspielDigital'
import { senden } from './serverApi'
import { RollenspielSprechen } from './RollenspielSprechen'

type Antwort = { rollenspiel: RollenspielSicht }

export function RollenspielLeiste(p: {
  id: string
  sicht: RollenspielSicht
  /** Felder des Blatts (Feld → Aufgabe), damit der Server die gemeinsamen Bögen zuordnen kann */
  felder: () => unknown[]
  /** Eigene Einträge speichern (vor jedem Abruf) */
  vorbereiten: () => Promise<void>
  /** Einträge anderer in den gemeinsamen Bögen an das Blatt */
  werte: (w: Record<string, { wert: string; name: string }> | null) => void
  /** Rolle oder Freischaltung geändert: Blatt neu laden (die eigene Karte bzw. die Karte nach dem Spiel kommt dazu) */
  neuLaden: () => void
}): React.JSX.Element {
  const [sicht, setSicht] = useState(p.sicht)
  const [beitritt, setBeitritt] = useState('')
  const [meldung, setMeldung] = useState('')
  const props = useRef(p)
  props.current = p
  const geladen = useRef({ meine: p.sicht.meine, frei: Boolean(p.sicht.ausgangFrei) })
  const nimm = (r: Antwort): void => {
    const s = r.rollenspiel
    setSicht(s)
    props.current.werte(s.gruppe?.werte ?? null)
    // Die Karte im Blatt hängt an der Rolle (und an der Freischaltung „nach dem Spiel")
    if (s.meine !== geladen.current.meine || Boolean(s.ausgangFrei) !== geladen.current.frei) {
      geladen.current = { meine: s.meine, frei: Boolean(s.ausgangFrei) }
      props.current.neuLaden()
    }
  }
  const schicken = async (pfad: string, mehr: Record<string, unknown> = {}): Promise<void> => {
    setMeldung('')
    try {
      nimm(await senden<Antwort>(`/s/api/blatt/rollenspiel/${pfad}`, { id: p.id, felder: props.current.felder(), ...mehr }))
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : String(e))
    }
  }
  // Live: alle 3 s Gruppe, Rollen und Einträge der anderen holen (auch die Einteilung durch die Lehrkraft)
  useEffect(() => {
    let aus = false
    const hole = async (): Promise<void> => {
      if (document.hidden) return
      await props.current.vorbereiten().catch(() => undefined)
      const r = await senden<Antwort>('/s/api/blatt/rollenspiel/gruppe', { id: p.id, felder: props.current.felder() }).catch(() => null)
      if (r && !aus) nimm(r)
    }
    void hole()
    const t = window.setInterval(() => void hole(), 3000)
    return () => {
      aus = true
      window.clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id])

  const g = sicht.gruppe
  const name = (nr: number | null | undefined): string =>
    nr === null || nr === undefined ? 'noch ohne Rolle' : nr === 0 ? 'beobachtet' : sicht.rollen.find((r) => r.nr === nr)?.name ?? `Rolle ${nr}`
  const rollenWahl = g
    ? [
        ...sicht.rollen.filter((r) => g.frei.includes(r.nr) || r.nr === sicht.meine).map((r) => ({ value: String(r.nr), label: r.name })),
        { value: '0', label: 'Beobachten (keine Rolle)' }
      ]
    : []
  return (
    <Paper withBorder p="sm" radius="md" data-rollenspiel-leiste>
      <Stack gap="xs">
        <Group gap="xs">
          <IconMasksTheater size={18} />
          <Text fw={700}>Rollenspiel</Text>
          {g && (
            <Badge variant="light" leftSection={<IconUsers size={12} />} data-rollenspiel-gruppe={g.code}>
              {g.name} · Code {g.code}
            </Badge>
          )}
        </Group>
        {!g && (
          <>
            <Text size="sm">
              Bildet eure Gruppe: Eine Person gründet sie und nennt den Code, die anderen treten bei. Allein geht es auch – dann übst du mit der KI.
            </Text>
            <Group gap="xs" align="end">
              <Button size="xs" onClick={() => void schicken('gruenden')} leftSection={<IconUsers size={14} />} data-rollenspiel-gruenden>
                Gruppe gründen
              </Button>
              <TextInput
                size="xs"
                w={120}
                placeholder="Code"
                value={beitritt}
                onChange={(e) => setBeitritt(e.currentTarget.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && beitritt.trim() && void schicken('beitreten', { code: beitritt })}
                data-rollenspiel-code
              />
              <Button
                size="xs"
                variant="light"
                disabled={!beitritt.trim()}
                onClick={() => void schicken('beitreten', { code: beitritt })}
                data-rollenspiel-beitreten
              >
                Beitreten
              </Button>
            </Group>
          </>
        )}
        {g && (
          <>
            <Group gap={6} wrap="wrap">
              {g.mitglieder.map((m, i) => (
                <Badge key={i} variant={m.ich ? 'filled' : 'outline'} color={m.da ? 'blue' : 'gray'} data-rollenspiel-person>
                  {m.name}: {name(m.rolle)}
                </Badge>
              ))}
            </Group>
            <Group gap="xs" align="end">
              <Select
                size="xs"
                w={260}
                label="Deine Rolle"
                placeholder="Rolle wählen"
                data={rollenWahl}
                value={sicht.meine === null ? null : String(sicht.meine)}
                onChange={(v) => v !== null && void schicken('rolle', { nr: Number(v) })}
                allowDeselect={false}
                data-rollenspiel-rolle
              />
              {g.von === 'lernende' && (
                <Button size="xs" variant="subtle" color="gray" onClick={() => void schicken('verlassen')}>
                  Gruppe verlassen
                </Button>
              )}
            </Group>
            {sicht.meine === null && (
              <Alert color="blue" p="xs">
                Wähle deine Rolle – dann erscheint deine Rollenkarte im Blatt. Die Karten der anderen bleiben verdeckt.
              </Alert>
            )}
            {sicht.gemeinsam.length > 0 && (
              <Text size="xs" c="dimmed" data-rollenspiel-gemeinsam={sicht.gemeinsam.join(',')}>
                {sicht.gemeinsam.length === 1 ? `Aufgabe ${sicht.gemeinsam[0]} füllt` : `Die Aufgaben ${sicht.gemeinsam.join(', ')} füllt`} ihr gemeinsam aus:
                Wer zuerst in ein Feld schreibt, schreibt dort weiter – die anderen sehen es sofort.
              </Text>
            )}
          </>
        )}
        {sicht.ausgang && !sicht.ausgangFrei && (
          <Text size="xs" c="dimmed">
            Die Karte „So ist es tatsächlich ausgegangen“ schaltet deine Lehrkraft nach dem Spiel frei.
          </Text>
        )}
        {meldung && (
          <Alert color="orange" p="xs">
            {meldung}
          </Alert>
        )}
        {sicht.ki && <KiPartner id={p.id} sicht={sicht} />}
      </Stack>
    </Paper>
  )
}

/** KI-Übungspartner: die KI spielt eine andere Rolle, schriftlich */
function KiPartner({ id, sicht }: { id: string; sicht: RollenspielSicht }): React.JSX.Element {
  const [offen, setOffen] = useState(false)
  const partnerWahl = sicht.rollen.filter((r) => r.nr !== sicht.meine)
  const [partner, setPartner] = useState<number | null>(partnerWahl[0]?.nr ?? null)
  const [verlauf, setVerlauf] = useState<RsBeitrag[]>([])
  const [text, setText] = useState('')
  const [tipp, setTipp] = useState('')
  const [hilfe, setHilfe] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  // Schreiben oder Sprechen (18.12.2026) – Sprechen nur mit eingerichteter Gesprächs-KI
  const [art, setArt] = useState<'schreiben' | 'sprechen'>('schreiben')
  const sprechen = Boolean(sicht.sprechen) && art === 'sprechen'
  const ende = useRef<HTMLDivElement>(null)
  // Gespräch mit dieser Rolle wieder aufnehmen (liegt nur im Speicher des Servers)
  useEffect(() => {
    if (!offen || partner === null) return
    setTipp('')
    void senden<{ verlauf: RsBeitrag[] }>('/s/api/blatt/rollenspiel/ki/verlauf', { id, partner }).then(
      (r) => setVerlauf(r.verlauf),
      () => setVerlauf([])
    )
  }, [offen, partner, id])
  // Block statt Ausdruck: neuere Browser geben bei scrollIntoView ein Versprechen zurück – React hielte es für die Aufräumfunktion
  useEffect(() => {
    ende.current?.scrollIntoView({ block: 'nearest' })
  }, [verlauf])
  const name = sicht.rollen.find((r) => r.nr === partner)?.name ?? 'KI'
  const schicken = async (): Promise<void> => {
    const t = text.trim()
    if (!t || partner === null) return
    setLaeuft(true)
    setFehler('')
    setTipp('')
    try {
      const r = await senden<{ verlauf: RsBeitrag[]; tipp?: string; hilfe?: string }>('/s/api/blatt/rollenspiel/ki', { id, partner, text: t }, 90_000)
      setVerlauf(r.verlauf)
      setTipp(r.tipp ?? '')
      setHilfe(r.hilfe ?? '')
      if (!r.hilfe) setText('')
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft(false)
    }
  }
  if (!offen)
    return (
      <Group>
        <Button
          size="xs"
          variant="light"
          leftSection={<IconMessageChatbot size={14} />}
          onClick={() => setOffen(true)}
          disabled={!partnerWahl.length}
          data-rollenspiel-ki-oeffnen
        >
          Mit der KI üben
        </Button>
        <Text size="xs" c="dimmed">
          Die KI spielt eine andere Rolle – zum Ausprobieren vor dem Spiel{sicht.sprechen ? ', schriftlich oder gesprochen' : ''}.
        </Text>
      </Group>
    )
  return (
    <Paper withBorder p="xs" radius="md" data-rollenspiel-ki>
      <Stack gap={6}>
        <Group gap="xs" align="end">
          <Select
            size="xs"
            w={240}
            label="Die KI spielt"
            data={partnerWahl.map((r) => ({ value: String(r.nr), label: r.name }))}
            value={partner === null ? null : String(partner)}
            onChange={(v) => v !== null && setPartner(Number(v))}
            allowDeselect={false}
            data-rollenspiel-ki-partner
          />
          {sicht.sprechen && (
            <SegmentedControl
              size="xs"
              data={[
                { value: 'schreiben', label: 'Schreiben' },
                { value: 'sprechen', label: 'Sprechen' }
              ]}
              value={art}
              onChange={(v) => setArt(v as 'schreiben' | 'sprechen')}
              data-rollenspiel-ki-art
            />
          )}
          {!sprechen && (
            <Button
              size="xs"
              variant="subtle"
              leftSection={<IconRefresh size={14} />}
              onClick={() => void senden('/s/api/blatt/rollenspiel/ki/neu', { id, partner }).then(() => setVerlauf([]))}
            >
              Neues Gespräch
            </Button>
          )}
          <Button size="xs" variant="subtle" color="gray" onClick={() => setOffen(false)}>
            Schließen
          </Button>
        </Group>
        {sprechen && partner !== null && <RollenspielSprechen key={partner} id={id} sicht={sicht} partner={partner} name={name} />}
        {!sprechen && (
          <>
            <Text size="xs" c="dimmed">
              Die KI spielt nur eine Rolle und kann sich irren. Schreib nichts Persönliches. Das Gespräch wird nicht gespeichert.
            </Text>
            <Stack gap={4} mah={320} style={{ overflowY: 'auto' }}>
              {verlauf.map((b, i) => (
                <Group key={i} justify={b.wer === 'kind' ? 'flex-end' : 'flex-start'}>
                  <Paper
                    p={6}
                    px={10}
                    radius="md"
                    maw="85%"
                    bg={b.wer === 'kind' ? 'var(--mantine-color-blue-light)' : undefined}
                    withBorder={b.wer === 'ki'}
                    data-rollenspiel-beitrag={b.wer}
                  >
                    {b.wer === 'ki' && (
                      <Text size="xs" fw={700} c="dimmed">
                        {name}
                      </Text>
                    )}
                    <Text size="sm" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                      {b.text}
                    </Text>
                  </Paper>
                </Group>
              ))}
              <div ref={ende} />
            </Stack>
            {tipp && (
              <Text size="xs" c="teal" data-rollenspiel-tipp>
                💡 {tipp}
              </Text>
            )}
            {hilfe && (
              <Alert color="red" p="xs" data-rollenspiel-hilfe>
                {hilfe}
              </Alert>
            )}
            {fehler && (
              <Alert color="orange" p="xs">
                {fehler}
              </Alert>
            )}
            <Group gap="xs" align="end" wrap="nowrap">
              <Textarea
                style={{ flex: 1 }}
                size="sm"
                autosize
                minRows={1}
                maxRows={4}
                maxLength={400}
                placeholder={sicht.en ? `Say something to ${name} …` : `Schreib ${name} etwas …`}
                value={text}
                onChange={(e) => setText(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void schicken()
                  }
                }}
                data-rollenspiel-ki-text
              />
              <Button
                size="sm"
                loading={laeuft}
                disabled={!text.trim()}
                onClick={() => void schicken()}
                leftSection={<IconSend size={14} />}
                data-rollenspiel-ki-senden
              >
                Senden
              </Button>
            </Group>
          </>
        )}
      </Stack>
    </Paper>
  )
}
