import { Alert, Badge, Button, CopyButton, Group, Modal, ScrollArea, Stack, Switch, Text, TextInput, Textarea, Title } from '@mantine/core'
import { IconCheck, IconCopy } from '@tabler/icons-react'
import { useMemo } from 'react'
import { serverIch } from '../../../shared/plattform'
import { useAppSettings } from '../../../shared/settingsStore'
import type { Worksheet } from '../model/types'
import { edukiPruefung, edukiSteckbrief, steckbriefText, type EdukiStufe } from '../render/eduki'

const FARBE: Record<EdukiStufe, string> = { fehler: 'red', warnung: 'orange', hinweis: 'blue' }
const WORT: Record<EdukiStufe, string> = { fehler: 'Muss behoben werden', warnung: 'Prüfen', hinweis: 'Hinweis' }

/** Nur für freigeschaltete Konten (server/eduki.ts) */
export const edukiFreigeschaltet = (): boolean => Boolean(serverIch()?.eduki)

/**
 * eduki (15.12.2026, abgestimmt): eduki-Modus am Blatt, Name für Veröffentlichungen, Prüfung vor dem Export und der
 * Steckbrief zum Hochladen. Regeln und Quellen: render/eduki.ts.
 */
export function EdukiFenster({
  ws,
  offen,
  onClose,
  update,
  zumBaustein
}: {
  ws: Worksheet
  offen: boolean
  onClose: () => void
  update: (fn: (w: Worksheet) => void) => void
  zumBaustein: (blockId: string) => void
}): React.JSX.Element {
  const settings = useAppSettings((s) => s.settings)
  const speichern = useAppSettings((s) => s.update)
  const vorschlag = serverIch()?.eduki?.vorschlag ?? ''
  const autor = settings.eduki?.autor ?? vorschlag
  const befunde = useMemo(() => (offen ? edukiPruefung(ws, autor) : []), [offen, ws, autor])
  const steckbrief = useMemo(() => edukiSteckbrief(ws), [ws])
  const an = Boolean(ws.meta.eduki)

  const setzeAutor = (name: string): void => {
    void speichern({ eduki: { autor: name } })
    if (an) update((w) => (w.meta.eduki = { autor: name }))
  }

  return (
    <Modal opened={offen} onClose={onClose} title="Für eduki vorbereiten" size="lg" scrollAreaComponent={ScrollArea.Autosize}>
      <Stack gap="md">
        <Switch
          label="eduki-Modus für dieses Blatt"
          description="Ohne Schulname und Logo; Quellenverzeichnis als letzte Seite mit Urhebervermerk und Nutzungshinweis nach den eduki-Bedingungen"
          checked={an}
          onChange={(e) => {
            const ein = e.currentTarget.checked
            update((w) => {
              if (ein) {
                w.meta.eduki = { autor }
                w.meta.quellenanhang = true
              } else delete w.meta.eduki
            })
          }}
        />
        <TextInput
          label="Name für Veröffentlichungen"
          description="Steht im Urhebervermerk (© Jahr Name) – gilt für alle Blätter"
          value={autor}
          onChange={(e) => setzeAutor(e.currentTarget.value)}
        />

        <div>
          <Title order={5} mb={6}>
            Prüfung
          </Title>
          {befunde.length === 0 ? (
            <Alert color="green" icon={<IconCheck size={16} />}>
              Nichts gefunden – Quellen, Lizenzen und Angaben sind vollständig.
            </Alert>
          ) : (
            <Stack gap={6}>
              {befunde.map((b, i) => (
                <Group key={i} gap="xs" wrap="nowrap" align="flex-start">
                  <Badge color={FARBE[b.stufe]} variant="light" style={{ flex: 'none' }}>
                    {WORT[b.stufe]}
                  </Badge>
                  <Text size="sm" style={{ flex: 1 }}>
                    {b.text}
                  </Text>
                  {b.blockId && (
                    <Button
                      size="compact-xs"
                      variant="subtle"
                      onClick={() => {
                        onClose()
                        zumBaustein(b.blockId!)
                      }}
                    >
                      Zeigen
                    </Button>
                  )}
                </Group>
              ))}
            </Stack>
          )}
          <Text size="xs" c="dimmed" mt={6}>
            Nach den AGB und Hilfeseiten von eduki: vollständiges Quellenverzeichnis, nur kommerziell nutzbare Bilder (keine CC-Lizenz mit NC), Personen nur mit
            Einwilligung, keine Schulbuchinhalte.
          </Text>
        </div>

        <div>
          <Group justify="space-between" mb={6}>
            <Title order={5}>Steckbrief zum Hochladen</Title>
            <CopyButton value={steckbriefText(steckbrief)}>
              {({ copied, copy }) => (
                <Button size="xs" variant="light" leftSection={copied ? <IconCheck size={14} /> : <IconCopy size={14} />} onClick={copy}>
                  {copied ? 'Kopiert' : 'Alles kopieren'}
                </Button>
              )}
            </CopyButton>
          </Group>
          <Stack gap={6}>
            <Feld label="Titel" wert={steckbrief.titel} />
            <Feld label="Beschreibung" wert={steckbrief.beschreibung} mehrzeilig />
            <Feld label="Schlagworte" wert={steckbrief.schlagworte.join(', ')} />
            <Group grow>
              <Feld label="Fach" wert={steckbrief.fach} />
              <Feld label="Klassenstufen (höchstens 2)" wert={steckbrief.klassenstufen} />
            </Group>
            <Group grow>
              <Feld label="Materialtyp" wert={steckbrief.materialtyp} />
              <Feld label="Schulform" wert={steckbrief.schulform} />
              <Feld label="Bundesland" wert={steckbrief.bundesland} />
            </Group>
          </Stack>
        </div>
      </Stack>
    </Modal>
  )
}

function Feld({ label, wert, mehrzeilig }: { label: string; wert: string; mehrzeilig?: boolean }): React.JSX.Element {
  const knopf = (
    <CopyButton value={wert}>
      {({ copied, copy }) => (
        <Button size="compact-xs" variant="subtle" onClick={copy} aria-label={`${label} kopieren`}>
          {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
        </Button>
      )}
    </CopyButton>
  )
  return mehrzeilig ? (
    <Textarea label={label} value={wert} readOnly autosize minRows={3} rightSection={knopf} />
  ) : (
    <TextInput label={label} value={wert} readOnly rightSection={knopf} />
  )
}
