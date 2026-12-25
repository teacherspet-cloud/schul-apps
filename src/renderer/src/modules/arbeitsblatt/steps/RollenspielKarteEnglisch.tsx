import type { CefrLevel } from '@shared/types'
import { Paper, SegmentedControl, Select, Stack, Text, TextInput } from '@mantine/core'
import { DE_FORMATE, deFormat, EN_ANLAESSE, enAnlass, setupEnglisch } from '../didactics/rollenspielEnglisch'
import LektuereKarte from './LektuereKarte'
import type { RollenspielSetup } from '../model/types'

/**
 * Einstellungen des Englisch-Rollenspiels (Etappe 3, 18.12.2026, abgestimmt): Anlass, Gruppengröße, Situation und
 * Rollen optional. Die Lernenden entwickeln ihre Rollen selbst weiter (Profilbogen, Hot Seating, Wendungskarten).
 */
export default function RollenspielKarteEnglisch({
  setup,
  onChange,
  fach = 'englisch',
  grade,
  cefrLevel
}: {
  setup: RollenspielSetup
  onChange: (s: RollenspielSetup) => void
  fach?: 'englisch' | 'deutsch'
  /** Für die Szenenliste einer Verfilmung (Untertitelsprache nach Fach und GER-Niveau, 25.12.2026) */
  grade?: number
  cefrLevel?: CefrLevel
}): React.JSX.Element {
  const r = setupEnglisch({ rollenspiel: setup })
  const a = enAnlass(r.anlassArt)
  const de = fach === 'deutsch'
  const df = deFormat(r.deFormat)
  const lektuere = de || a.value === 'lektuere'
  const set = (p: Partial<RollenspielSetup>): void => onChange({ ...setup, ...p })
  return (
    <Paper withBorder p="md" radius="md" data-rollenspiel-karte>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          {de
            ? 'Szenisches Interpretieren mit Figuren aus der Lektüre: Die App recherchiert die Figuren, der Steckbrief wird vor dem Erstellen gesichtet und bestätigt. Die Lernenden schreiben eine Rollenbiografie, werden auf dem heißen Stuhl befragt und spielen. Danach trennen sie im Textcheck, was im Text steht, was erschlossen und was erfunden ist.'
            : 'Die Rollenkarten geben nur einen Kern (Name, Lage, Ziel, ein Geheimnis). Die Lernenden entwickeln ihre Rolle selbst weiter: Profilbogen (Role on the wall), Hot Seating, Wendungskarten mitten im Spiel. Redemittel gibt es in drei Stufen. Zur Rückmeldung gehören ein Beobachtungsbogen, eine Can-do-Selbsteinschätzung und ein Bewertungsraster für die Lehrkraft. Bis Klasse 6 sind die Anweisungen auf Deutsch, ab Klasse 7 auf Englisch.'}
        </Text>
        <div>
          <Text size="sm" fw={600} mb={4}>
            {de ? 'Format' : 'Anlass'}
          </Text>
          {de ? (
            <SegmentedControl
              fullWidth
              data={DE_FORMATE.map((x) => ({ value: x.value, label: x.label }))}
              value={df.value}
              onChange={(v) => set({ deFormat: v as RollenspielSetup['deFormat'] })}
              data-rollenspiel-deformat
            />
          ) : (
            <SegmentedControl
              fullWidth
              data={EN_ANLAESSE.map((x) => ({ value: x.value, label: x.label }))}
              value={a.value}
              onChange={(v) => set({ anlassArt: v as RollenspielSetup['anlassArt'] })}
              data-rollenspiel-anlassart
            />
          )}
          <Text size="xs" c="dimmed" mt={4}>
            {de ? df.beschreibung : a.beschreibung}
          </Text>
        </div>
        <Select
          label="Personen je Gruppe"
          data={['2', '3', '4', '5']}
          value={String(r.anzahl)}
          onChange={(v) => v && set({ anzahl: Number(v) })}
          allowDeselect={false}
          data-rollenspiel-anzahl
        />
        <TextInput
          label="Situation (optional)"
          description="Leer lassen: Die KI schlägt eine Situation zum Thema vor."
          placeholder={
            de
              ? 'z. B. Das Gespräch zwischen Maik und seinem Vater nach der Rückkehr'
              : 'z. B. Three friends plan a birthday party for their teacher but have only £30.'
          }
          value={setup.anlass ?? ''}
          onChange={(e) => set({ anlass: e.currentTarget.value || undefined })}
          data-rollenspiel-anlass
        />
        {lektuere ? (
          <LektuereKarte
            lektuere={setup.lektuere}
            figuren={setup.rollen ?? ''}
            fach={fach}
            grade={grade}
            cefrLevel={cefrLevel}
            onChange={(lektuere) => set({ lektuere })}
            onFiguren={(rollen) => set({ rollen: rollen || undefined })}
          />
        ) : (
          <TextInput
            label="Gewünschte Rollen (optional)"
            placeholder="z. B. a shop assistant, two customers"
            value={setup.rollen ?? ''}
            onChange={(e) => set({ rollen: e.currentTarget.value || undefined })}
            data-rollenspiel-rollen
          />
        )}
        <Text size="xs" c="dimmed" data-rollenspiel-sperre>
          Keine realen Personen in erfundenen Lagen, keine Klischees, keine bloßstellenden Rollen. Bei Themen wie Mobbing spielt niemand Opfer oder Täter, nur
          Helfende.
        </Text>
      </Stack>
    </Paper>
  )
}
