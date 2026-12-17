import { Chip, Group, Paper, Select, Stack, Text, TextInput } from '@mantine/core'
import { ESCAPE_FORMEN, escapeDauer, escapeReihenfolge } from '../didactics/escape'
import type { EscapeForm, EscapeSetup } from '../model/types'

/**
 * Einstellungen eines Escape Rooms (17.12.2026, abgestimmt): Rätselformen (Mehrfachauswahl; die App ordnet so, dass das
 * letzte Rätsel eine Zahl ergibt – der Abschlusscode), Wunsch zur Geschichte, Gruppengröße. Codes und Kette setzt die App.
 */
/** Zwei Reihen (Etappe 2, 17.12.2026): Rätsel zum Rechnen und Schreiben, Rätsel mit Karten und Bildern (zum Ausschneiden) */
const GRUPPEN: { titel: string; formen: EscapeForm[] }[] = [
  { titel: 'Rechnen & Schreiben', formen: ['tabelle', 'fehler', 'sortieren', 'luecken'] },
  { titel: 'Legen & Zeichnen', formen: ['domino', 'trio', 'ausmal', 'punkte', 'verteilt'] }
]

export default function EscapeKarte({ setup, onChange }: { setup: EscapeSetup; onChange: (s: EscapeSetup) => void }): React.JSX.Element {
  const set = (p: Partial<EscapeSetup>): void => onChange({ ...setup, ...p })
  const reihe = escapeReihenfolge(setup.formen)
  const label = (f: EscapeForm): string => ESCAPE_FORMEN.find((x) => x.value === f)?.label ?? f
  const nurWort = setup.formen.length > 0 && setup.formen.every((f) => ESCAPE_FORMEN.find((x) => x.value === f)?.code === 'wort')
  return (
    <Paper withBorder p="md" radius="md" data-escape-karte>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Eine Rätselkette für Gruppen: Jedes Rätsel ergibt einen Code, das nächste Blatt trägt diesen Code als Überschrift und wird erst gegen den richtigen
          Code ausgegeben. Die App rechnet alle Codes nach und legt die Hinweise für die Lehrkraft, die Codeübersicht und gestufte Hilfekarten an.
        </Text>
        <div>
          <Text size="sm" fw={600}>
            Rätselformen (mehrere möglich)
          </Text>
          <Text size="xs" c="dimmed" mb={6}>
            Je Form ein Rätsel. Das letzte Rätsel ergibt immer eine Zahl – den Abschlusscode für das Zahlenschloss.
          </Text>
          <Chip.Group multiple value={setup.formen} onChange={(v) => set({ formen: ESCAPE_FORMEN.map((f) => f.value).filter((f) => v.includes(f)) })}>
            {GRUPPEN.map((g) => (
              <div key={g.titel} style={{ marginBottom: 6 }}>
                <Text size="xs" c="dimmed" mb={3}>
                  {g.titel}
                </Text>
                <Group gap={6}>
                  {ESCAPE_FORMEN.filter((f) => g.formen.includes(f.value)).map((f) => (
                    <Chip key={f.value} value={f.value} size="xs" title={f.beschreibung} data-escape-form={f.value}>
                      {f.label}
                      {f.code === 'wort' ? ' (Wort)' : ''}
                    </Chip>
                  ))}
                </Group>
              </div>
            ))}
          </Chip.Group>
          <Text size="xs" c={nurWort ? 'orange' : 'dimmed'} mt={6} data-escape-reihe>
            {nurWort ? 'Ein Rätsel mit Zahlencode kommt dazu (Abschlusscode). ' : ''}
            Reihenfolge: {reihe.map((f, i) => `${i + 1}. ${label(f)}`).join(' → ')} · Dauer: {escapeDauer(reihe.length)}
          </Text>
          {reihe.length > 5 && (
            <Text size="xs" c="orange" data-escape-lang>
              Mehr als fünf Rätsel: eher für eine Doppelstunde oder zwei Stunden planen.
            </Text>
          )}
        </div>
        <Group grow align="start">
          <TextInput
            label="Geschichte (optional)"
            description="Leer lassen: Die KI wählt eine Rahmenhandlung passend zum Thema."
            placeholder="z. B. eingeschlossen im Labor, ein Virus breitet sich aus"
            value={setup.geschichte}
            onChange={(e) => set({ geschichte: e.currentTarget.value })}
            data-escape-geschichte
          />
          <Select
            label="Gruppengröße"
            data={['2–3', '2–4', '3–4', '3–5']}
            value={setup.gruppe}
            onChange={(v) => v && set({ gruppe: v })}
            allowDeselect={false}
          />
        </Group>
      </Stack>
    </Paper>
  )
}
