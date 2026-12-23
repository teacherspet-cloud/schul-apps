import { Checkbox, Group, Paper, SegmentedControl, Stack, Switch, Text, TextInput } from '@mantine/core'
import { ALLE_AUFGABEN, AUFGABEN_NAMEN, erzaehlSetup, LAENGEN, PERSPEKTIVEN, type ErzaehlAufgabe } from '../didactics/erzaehlung'
import type { ErzaehlungSetup } from '../model/types'

/**
 * Einstellungen einer Geschichtserzählung (23.12.2026, abgestimmt): Perspektive (Standard Ich-Figur), Länge, Figur/Ort,
 * Aufgaben danach, Hörfassung mit Erzählstimme, Figurenstimmen und Geräuschen. Kennzeichnung über dem Text, eine
 * Dekonstruktionsaufgabe und „keine wörtliche Rede realer Personen" gelten immer – die Karte sagt das.
 * Für die Materialform (Schritt Thema) und den Baustein im Editor.
 */
export default function ErzaehlungKarte({ setup, onChange }: { setup: ErzaehlungSetup; onChange: (s: ErzaehlungSetup) => void }): React.JSX.Element {
  const e = erzaehlSetup(setup)
  const set = (p: Partial<ErzaehlungSetup>): void => onChange({ ...setup, ...p })
  const p = PERSPEKTIVEN.find((x) => x.value === e.perspektive) ?? PERSPEKTIVEN[0]
  const aufgaben = setup.aufgaben ?? ALLE_AUFGABEN
  return (
    <Paper withBorder p="md" radius="md" data-erzaehlung-karte>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Eine anschauliche Erzählung mit historischem Kern und erfundenem Rahmen. Über dem Text steht immer, dass es eine Erzählung ist; reale Personen
          sprechen nie wörtlich. Danach prüfen die Lernenden, was belegt und was erfunden ist und aus wessen Sicht erzählt wird. Die App prüft Länge, Rede und
          Kennzeichnung; eine zweite KI-Anfrage prüft die belegten Angaben.
        </Text>
        <div>
          <Text size="sm" fw={600} mb={4}>
            Erzählperspektive
          </Text>
          <SegmentedControl
            fullWidth
            data={PERSPEKTIVEN.map((x) => ({ value: x.value, label: x.label }))}
            value={e.perspektive}
            onChange={(v) => set({ perspektive: v as ErzaehlungSetup['perspektive'] })}
            data-erzaehlung-perspektive
          />
          <Text size="xs" c="dimmed" mt={4}>
            {p.beschreibung}
          </Text>
        </div>
        <div>
          <Text size="sm" fw={600} mb={4}>
            Länge
          </Text>
          <SegmentedControl
            fullWidth
            data={LAENGEN.map((x) => ({ value: x.value, label: x.label }))}
            value={e.laenge}
            onChange={(v) => set({ laenge: v as ErzaehlungSetup['laenge'] })}
            data-erzaehlung-laenge
          />
        </div>
        <TextInput
          label="Figur, Ort oder Zeitpunkt (optional)"
          description="Leer lassen: Die KI wählt eine typische Figur der Zeit."
          placeholder="z. B. Weberin in Peterswaldau, Juni 1844"
          value={setup.figur ?? ''}
          onChange={(ev) => set({ figur: ev.currentTarget.value || undefined })}
          data-erzaehlung-figur
        />
        <div>
          <Text size="sm" fw={600} mb={4}>
            Aufgaben danach
          </Text>
          <Group gap="md">
            {ALLE_AUFGABEN.map((a) => (
              <Checkbox
                key={a}
                label={AUFGABEN_NAMEN[a]}
                checked={aufgaben.includes(a)}
                onChange={(ev) => set({ aufgaben: ev.currentTarget.checked ? [...aufgaben, a] : aufgaben.filter((x: ErzaehlAufgabe) => x !== a) })}
                data-erzaehlung-aufgabe={a}
              />
            ))}
          </Group>
          {!aufgaben.includes('fakt') && !aufgaben.includes('perspektive') && (
            <Text size="xs" c="orange" mt={4}>
              Ohne „Fakt oder Fiktion" kommt „Perspektive prüfen" dazu: Zu jeder Erzählung gehört eine Aufgabe zur Dekonstruktion.
            </Text>
          )}
        </div>
        <Switch
          label="Hörfassung mit QR-Code"
          description="Unter „Hörtexte“ vertonen; auf dem Blatt steht der QR-Code, im Online-Blatt ein Abspielknopf."
          checked={setup.vertonen !== false}
          onChange={(ev) => set({ vertonen: ev.currentTarget.checked ? undefined : false })}
          data-erzaehlung-vertonen
        />
        {setup.vertonen !== false && (
          <Stack gap={6} pl="md">
            <Group gap="xs">
              <Text size="sm">Erzählstimme</Text>
              <SegmentedControl
                size="xs"
                data={[
                  { value: 'auto', label: 'passend zur Figur' },
                  { value: 'w', label: 'weiblich' },
                  { value: 'm', label: 'männlich' }
                ]}
                value={setup.stimme ?? 'auto'}
                onChange={(v) => set({ stimme: v === 'auto' ? undefined : (v as 'w' | 'm') })}
                data-erzaehlung-stimme
              />
            </Group>
            <Switch
              label="Wörtliche Rede mit eigenen Stimmen"
              checked={setup.figurenstimmen !== false}
              onChange={(ev) => set({ figurenstimmen: ev.currentTarget.checked ? undefined : false })}
              data-erzaehlung-figurenstimmen
            />
            <Switch
              label="Hintergrundgeräusche"
              description="Nur in der Hörfassung, z. B. Webstühle oder Marktlärm."
              checked={setup.geraeusche === true}
              onChange={(ev) => set({ geraeusche: ev.currentTarget.checked || undefined })}
              data-erzaehlung-geraeusche
            />
          </Stack>
        )}
      </Stack>
    </Paper>
  )
}
