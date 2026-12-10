/**
 * Fenster „Thema und Lernziel vorschlagen" (10.12.2026, abgestimmt; shared/lernvideoThemen.ts, themenKi.ts):
 * Stufe 1 sofort aus den Daten der Lerngruppe (ohne KI), Stufe 2 „Mit KI verfeinern" nur auf Knopfdruck. Für Lernvideos
 * und neue Hörtexte. Gibt es zum Thema schon ein eigenes Lernvideo: Hinweis mit „Öffnen" und „Für diese Gruppe kopieren".
 */
import { Alert, Badge, Button, Card, Group, Loader, Modal, Stack, Text, TextInput, Title } from '@mantine/core'
import { IconBulb, IconCopy, IconExternalLink, IconSparkles } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { kandidatenAus, QUELLE_FARBE, QUELLE_TEXT, type ThemenKontext, type ThemenVorschlag, type ThemenZweck } from '@shared/lernvideoThemen'
import { notifyError } from '../../shared/util'
import { themenKontextLaden, themenVerfeinern, type ThemenZiel } from './themenKi'

const ART_TEXT = { erklaerfilm: 'Erklärfilm', notebooklm: 'NotebookLM', clip: 'mit Anschauungsclip' } as const

function VorschlagKarte({
  v,
  zweck,
  onWahl,
  oeffnen,
  kopieren
}: {
  v: ThemenVorschlag
  zweck: ThemenZweck
  onWahl: (v: ThemenVorschlag) => void
  oeffnen?: (id: string) => void
  kopieren?: (id: string) => void
}): React.JSX.Element {
  return (
    <Card withBorder padding="sm" data-themen-vorschlag={v.quelle}>
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
          <Group gap={6}>
            <Badge size="sm" variant="light" color={QUELLE_FARBE[v.quelle]}>
              {QUELLE_TEXT[v.quelle]}
            </Badge>
            {v.hinweis && (
              <Text size="xs" c="dimmed">
                {v.hinweis}
              </Text>
            )}
            {v.art && (
              <Badge size="sm" variant="outline" color="gray">
                {ART_TEXT[v.art]}
              </Badge>
            )}
            {v.textsorte && (
              <Badge size="sm" variant="outline" color="gray">
                {v.textsorte}
              </Badge>
            )}
          </Group>
          <Text fw={600} data-themen-thema>
            {v.thema}
          </Text>
          <Text size="sm">{v.lernziel}</Text>
          {v.ichKann && (
            <Text size="xs" c="dimmed" fs="italic">
              Für die Lernenden: {v.ichKann}
            </Text>
          )}
          {v.begruendung && (
            <Text size="xs" c="dimmed">
              Warum jetzt: {v.begruendung}
            </Text>
          )}
          {v.vorhanden && zweck === 'video' && (
            <Alert color="yellow" p={6} mt={4} data-themen-vorhanden>
              <Group gap="xs" justify="space-between" wrap="nowrap">
                <Text size="xs">Gibt es schon: „{v.vorhanden.titel}"</Text>
                <Group gap={4} wrap="nowrap">
                  {oeffnen && (
                    <Button size="compact-xs" variant="subtle" leftSection={<IconExternalLink size={12} />} onClick={() => oeffnen(v.vorhanden!.id)}>
                      Öffnen
                    </Button>
                  )}
                  {kopieren && (
                    <Button size="compact-xs" variant="subtle" leftSection={<IconCopy size={12} />} onClick={() => kopieren(v.vorhanden!.id)} data-themen-kopieren>
                      Für diese Gruppe kopieren
                    </Button>
                  )}
                </Group>
              </Group>
            </Alert>
          )}
        </Stack>
        <Button size="xs" onClick={() => onWahl(v)} data-themen-uebernehmen>
          Übernehmen
        </Button>
      </Group>
    </Card>
  )
}

export function ThemenVorschlaege({
  zweck,
  ziel,
  eigeneId,
  onWahl,
  oeffnen,
  kopieren,
  startOffen = false,
  knopf = true
}: {
  zweck: ThemenZweck
  ziel: ThemenZiel
  /** Das gerade bearbeitete Lernvideo (zählt nicht als „gibt es schon") */
  eigeneId?: string
  onWahl: (v: ThemenVorschlag) => void
  oeffnen?: (id: string) => void
  kopieren?: (id: string) => void
  /** Gleich geöffnet (Einstieg aus Meine Klassen, Reihe …) */
  startOffen?: boolean
  /** Ohne eigenen Knopf (nur das Fenster, gesteuert über startOffen) */
  knopf?: boolean
}): React.JSX.Element {
  const [offen, setOffen] = useState(startOffen)
  const [kontext, setKontext] = useState<ThemenKontext | null>(null)
  const [laedt, setLaedt] = useState(false)
  const [ki, setKi] = useState<ThemenVorschlag[] | null>(null)
  const [kiLaeuft, setKiLaeuft] = useState(false)
  const [wunsch, setWunsch] = useState('')
  const schluessel = `${ziel.fachId}|${ziel.jahrgang}|${ziel.lerngruppe?.id ?? ''}|${ziel.bundeslandId ?? ''}|${ziel.schulformId ?? ''}`

  useEffect(() => {
    if (!offen) return
    let aktiv = true
    setLaedt(true)
    setKi(null)
    void (async () => {
      const vorhanden =
        zweck === 'video'
          ? ((await window.api.lernvideos.liste().catch(() => [])) ?? []).filter((x) => !x.geloescht && x.id !== eigeneId && (x.thema || x.titel)).map((x) => ({ id: x.id, titel: x.titel, thema: x.thema }))
          : []
      const k = await themenKontextLaden(ziel, vorhanden)
      if (aktiv) setKontext(k)
    })()
      .catch((e: unknown) => notifyError(e, 'Vorschläge nicht geladen'))
      .finally(() => aktiv && setLaedt(false))
    return () => {
      aktiv = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offen, schluessel])

  const kandidaten = kontext ? kandidatenAus(kontext, zweck) : []

  const verfeinern = async (): Promise<void> => {
    if (!kontext) return
    setKiLaeuft(true)
    try {
      setKi(await themenVerfeinern(kontext, kandidaten, zweck, wunsch))
    } catch (e) {
      notifyError(e, 'KI-Vorschläge nicht erstellt')
    } finally {
      setKiLaeuft(false)
    }
  }

  const waehlen = (v: ThemenVorschlag): void => {
    onWahl(v)
    setOffen(false)
  }

  return (
    <>
      {knopf && (
        <Button size="xs" variant="light" leftSection={<IconBulb size={14} />} onClick={() => setOffen(true)} data-themen-vorschlaege>
          Vorschläge
        </Button>
      )}
      <Modal opened={offen} onClose={() => setOffen(false)} size="xl" title={<Title order={4}>Thema und Lernziel vorschlagen</Title>} data-themen-fenster>
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            {ziel.fach}, Klasse {ziel.jahrgang}
            {ziel.lerngruppe ? ` · Lerngruppe ${ziel.lerngruppe.name}` : ' · ohne Lerngruppe (dann nur Lehrplan) – mit Lerngruppe kommen Reihe, Vorwissen und Lehrwerk dazu'}
          </Text>
          {laedt && (
            <Group gap="xs">
              <Loader size="xs" />
              <Text size="sm">Daten der Lerngruppe werden zusammengetragen …</Text>
            </Group>
          )}
          {ki && (
            <Stack gap="xs" data-themen-ki-liste>
              <Text fw={600} size="sm">
                Von der KI verfeinert
              </Text>
              {ki.map((v) => (
                <VorschlagKarte key={v.id} v={v} zweck={zweck} onWahl={waehlen} oeffnen={oeffnen} kopieren={kopieren} />
              ))}
            </Stack>
          )}
          {!laedt && kontext && (
            <Stack gap="xs" data-themen-liste>
              <Text fw={600} size="sm">
                {ki ? 'Aus euren Daten' : 'Vorschläge aus euren Daten'}
              </Text>
              {kandidaten.length ? (
                kandidaten.map((v) => <VorschlagKarte key={v.id} v={v} zweck={zweck} onWahl={waehlen} oeffnen={oeffnen} kopieren={kopieren} />)
              ) : (
                <Text size="sm" c="dimmed">
                  Keine Anhaltspunkte gefunden. Mit einer Lerngruppe (Reihe, Vorwissen, Lehrwerk-Stand) werden die Vorschläge genauer – oder die KI schlägt aus Fach
                  und Jahrgang vor.
                </Text>
              )}
            </Stack>
          )}
          {!laedt && kontext && (
            <Group align="flex-end" mt="xs">
              <TextInput
                style={{ flex: 1 }}
                label="Wunsch an die KI (optional)"
                placeholder={zweck === 'video' ? 'z. B. eher Wiederholung vor dem Test' : 'z. B. ein Dialog am Bahnhof'}
                value={wunsch}
                onChange={(e) => setWunsch(e.currentTarget.value)}
              />
              <Button leftSection={<IconSparkles size={16} />} loading={kiLaeuft} onClick={() => void verfeinern()} data-themen-ki>
                Mit KI verfeinern
              </Button>
            </Group>
          )}
        </Stack>
      </Modal>
    </>
  )
}
