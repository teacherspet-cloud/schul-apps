import { Alert, Anchor, Badge, Button, Group, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { IconCheck, IconSearch } from '@tabler/icons-react'
import { useState } from 'react'
import type { LektuereSetup } from '../model/types'
import { browserMaterialDienste } from '../generation/originalSources'
import { angabenZahl, figurenRecherchieren, rechercheFuer, steckbriefAktuell } from '../generation/lektuereRecherche'
import type { AiCall } from '../generation/generate'

/**
 * Lektüre für ein Rollenspiel (18.12.2026, abgestimmt): Werk, Stand der Handlung, gewünschte Figuren, eigene Textstellen;
 * „Figuren recherchieren" sucht im Netz, lädt die Fundstellen und baut einen Steckbrief mit Belegen. Die Lehrkraft
 * sichtet, ändert und bestätigt ihn – erst dann lässt sich das Rollenspiel erstellen.
 */
export default function LektuereKarte({
  lektuere,
  figuren,
  fach,
  onChange,
  onFiguren
}: {
  lektuere: LektuereSetup | undefined
  figuren: string
  fach: 'englisch' | 'deutsch'
  onChange: (l: LektuereSetup) => void
  onFiguren: (f: string) => void
}): React.JSX.Element {
  const l: LektuereSetup = lektuere ?? { werk: '' }
  const [laeuft, setLaeuft] = useState('')
  const [fehler, setFehler] = useState('')
  const set = (p: Partial<LektuereSetup>): void => onChange({ ...l, ...p })
  const sb = l.steckbrief
  const aktuell = steckbriefAktuell(l, figuren)
  const recherchieren = async (): Promise<void> => {
    setFehler('')
    setLaeuft('Recherche startet …')
    try {
      const d = browserMaterialDienste()
      const neu = await figurenRecherchieren(
        l,
        figuren,
        fach,
        { netzsuche: d.netzsuche ?? (async () => []), laden: d.laden, ai: window.api.ai.structured as AiCall },
        setLaeuft
      )
      onChange({ ...l, steckbrief: neu, bestaetigt: false })
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft('')
    }
  }
  return (
    <Stack gap="xs" data-lektuere-karte>
      <Text size="sm" fw={600}>
        Lektüre
      </Text>
      <Group grow align="flex-start">
        <TextInput
          label="Werk"
          placeholder={fach === 'deutsch' ? 'z. B. Tschick' : 'z. B. Holes'}
          value={l.werk}
          onChange={(e) => set({ werk: e.currentTarget.value })}
          data-lektuere-werk
        />
        <TextInput
          label="Autor/Autorin"
          placeholder={fach === 'deutsch' ? 'z. B. Wolfgang Herrndorf' : 'z. B. Louis Sachar'}
          value={l.autor ?? ''}
          onChange={(e) => set({ autor: e.currentTarget.value || undefined })}
          data-lektuere-autor
        />
      </Group>
      <Group grow align="flex-start">
        <TextInput
          label="Figuren"
          placeholder="z. B. Maik, Tschick, Isa"
          value={figuren}
          onChange={(e) => onFiguren(e.currentTarget.value)}
          data-lektuere-figuren
        />
        <TextInput
          label="Stand der Handlung (bis)"
          description="Die Figuren wissen nur, was bis hierhin geschieht. Leer = ganzes Buch."
          placeholder="z. B. Ende Kapitel 17"
          value={l.stelle ?? ''}
          onChange={(e) => set({ stelle: e.currentTarget.value || undefined })}
          data-lektuere-stelle
        />
      </Group>
      <Textarea
        label="Eigene Textstellen (optional, haben Vorrang)"
        description="Stellen aus der eigenen Ausgabe mit Seitenangabe, z. B. „S. 34: …“ – nur für die Recherche, nicht abgedruckt."
        autosize
        minRows={2}
        maxRows={8}
        value={l.auszuege ?? ''}
        onChange={(e) => set({ auszuege: e.currentTarget.value || undefined })}
        data-lektuere-auszuege
      />
      <Group>
        <Button
          leftSection={<IconSearch size={16} />}
          variant={aktuell ? 'default' : 'filled'}
          loading={Boolean(laeuft)}
          disabled={!l.werk.trim()}
          onClick={() => void recherchieren()}
          data-lektuere-recherche
        >
          {sb ? 'Neu recherchieren' : 'Figuren recherchieren'}
        </Button>
        {laeuft && (
          <Text size="xs" c="dimmed">
            {laeuft}
          </Text>
        )}
      </Group>
      {fehler && (
        <Alert color="red" variant="light">
          {fehler}
        </Alert>
      )}
      {sb && !aktuell && (
        <Alert color="orange" variant="light">
          Werk, Figuren oder Stand haben sich geändert – bitte neu recherchieren.
        </Alert>
      )}
      {sb && aktuell && (
        <Stack gap="xs" data-lektuere-steckbrief>
          <Group justify="space-between">
            <Text size="sm" fw={600}>
              Figurensteckbrief – bitte prüfen und bei Bedarf ändern
            </Text>
            {l.bestaetigt ? (
              <Badge color="green" leftSection={<IconCheck size={12} />}>
                bestätigt
              </Badge>
            ) : null}
          </Group>
          <Text size="xs" c="dimmed">
            Jede Angabe nennt ihre Quelle (L = eigene Textstellen, Q1 … = Fundstellen unten). [erschlossen] = gefolgert, nicht ausdrücklich im Text. Was unter
            „Erst später" steht, kommt im Rollenspiel nicht vor.
          </Text>
          {sb.hinweise.map((h) => (
            <Text key={h} size="xs" c="orange">
              {h}
            </Text>
          ))}
          {sb.figuren.map((f, i) => (
            <Textarea
              key={f.name + i}
              data-lektuere-figur={f.name}
              data-duenn={angabenZahl(f.text) < 2 ? '1' : undefined}
              label={
                <Group gap="xs" component="span">
                  <span>{f.name}</span>
                  <Anchor
                    component="button"
                    type="button"
                    size="xs"
                    c="red"
                    data-lektuere-entfernen
                    onClick={() => {
                      // Figur aus Steckbrief und Figurenliste nehmen; der Steckbrief bleibt gültig (fuer neu berechnet)
                      const rest = sb.figuren.filter((_, k) => k !== i)
                      const kurz = f.name.split(/[\s(„"]/)[0].toLowerCase()
                      const neueFiguren = figuren
                        .split(/[,;]/)
                        .map((x) => x.trim())
                        .filter((x) => x && !x.toLowerCase().startsWith(kurz) && !f.name.toLowerCase().startsWith(x.toLowerCase()))
                        .join(', ')
                      onFiguren(neueFiguren)
                      onChange({ ...l, steckbrief: { ...sb, figuren: rest, fuer: rechercheFuer(l, neueFiguren) }, bestaetigt: false })
                    }}
                  >
                    entfernen
                  </Anchor>
                </Group>
              }
              description={f.hinweis}
              autosize
              minRows={3}
              maxRows={14}
              value={f.text}
              onChange={(e) => {
                const figuren2 = sb.figuren.map((x, k) => (k === i ? { ...x, text: e.currentTarget.value } : x))
                set({ steckbrief: { ...sb, figuren: figuren2 }, bestaetigt: false })
              }}
              styles={f.hinweis ? { description: { color: 'var(--mantine-color-orange-7)' } } : undefined}
            />
          ))}
          <Textarea
            label="Handlung bis zur Stelle"
            autosize
            minRows={2}
            maxRows={8}
            value={sb.handlung}
            onChange={(e) => set({ steckbrief: { ...sb, handlung: e.currentTarget.value }, bestaetigt: false })}
          />
          <Stack gap={2}>
            {sb.quellen.map((q) => (
              <Text key={q.nr} size="xs">
                {q.nr}:{' '}
                {q.url ? (
                  <Anchor href={q.url} target="_blank" size="xs">
                    {q.titel}
                  </Anchor>
                ) : (
                  q.titel
                )}
              </Text>
            ))}
          </Stack>
          {!l.bestaetigt && (
            <>
              {sb.figuren.some((f) => angabenZahl(f.text) < 2) && (
                <Text size="xs" c="orange">
                  Zu{' '}
                  {sb.figuren
                    .filter((f) => angabenZahl(f.text) < 2)
                    .map((f) => f.name)
                    .join(', ')}{' '}
                  gibt es weniger als zwei Angaben (Zeilen mit „•“). Angaben oder Textstellen ergänzen – oder die Figur entfernen.
                </Text>
              )}
              <Button
                color="green"
                leftSection={<IconCheck size={16} />}
                disabled={!sb.figuren.length || sb.figuren.some((f) => angabenZahl(f.text) < 2)}
                onClick={() => set({ bestaetigt: true })}
                data-lektuere-bestaetigen
              >
                Steckbrief bestätigen
              </Button>
            </>
          )}
        </Stack>
      )}
    </Stack>
  )
}
