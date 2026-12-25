import { Paper, SegmentedControl, Select, Stack, Switch, Text, Textarea, TextInput } from '@mantine/core'
import { formatInfo, ROLLEN_FORMATE, setupVon } from '../didactics/rollenspiel'
import { isSensitiveForRolePlay } from '../didactics/rolePlay'
import RollenspielKarteEnglisch from './RollenspielKarteEnglisch'
import type { RollenFormat, RollenspielSetup, WorksheetMeta } from '../model/types'

/**
 * Einstellungen eines Rollenspiels (18.12.2026, abgestimmt): Format, Ablauf je Format, Zahl der Rollen, Anlass,
 * gewünschte Rollen, eigene Quellen, Bilder. Die Sperre (keine Rollen wie Hitler, keine Täter-/Opferrollen bei
 * Verbrechen) und die Vorprüfung gelten immer – die Karte sagt das.
 */
export default function RollenspielKarte({
  setup,
  onChange,
  thema
}: {
  setup: RollenspielSetup
  onChange: (s: RollenspielSetup) => void
  thema: Pick<WorksheetMeta, 'topic' | 'learningGoals'> & Partial<Pick<WorksheetMeta, 'subjectId' | 'grade' | 'cefrLevel'>>
}): React.JSX.Element {
  if (thema.subjectId === 'englisch' || thema.subjectId === 'deutsch')
    return <RollenspielKarteEnglisch setup={setup} onChange={onChange} fach={thema.subjectId} grade={thema.grade} cefrLevel={thema.cefrLevel} />
  const r = setupVon({ rollenspiel: setup })
  const f = formatInfo(r.format)
  const set = (p: Partial<RollenspielSetup>): void => onChange({ ...setup, ...p })
  const heikel = isSensitiveForRolePlay(`${thema.topic} ${thema.learningGoals}`)
  return (
    <Paper withBorder p="md" radius="md" data-rollenspiel-karte>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Die Lernenden führen mit vorgegebenen historischen Rollen eine Diskussion oder einen Dialog. Jede Rollenkarte hat Ziele, Grenzen, Zahlen mit Belegen
          und Argumentkarten. Nach dem Spiel legen alle die Rolle ab, vergleichen mit dem tatsächlichen Ausgang und urteilen selbst. Die App prüft Rollen,
          Belege und Jahreszahlen; eine zweite KI-Anfrage prüft Ämter, Lebensdaten und Zahlen.
        </Text>
        <div>
          <Text size="sm" fw={600} mb={4}>
            Format
          </Text>
          <SegmentedControl
            fullWidth
            data={ROLLEN_FORMATE.map((x) => ({ value: x.value, label: x.label }))}
            value={r.format}
            onChange={(v) => {
              const nf = formatInfo(v as RollenFormat)
              set({ format: nf.value, ablauf: nf.ablaeufe[0].value, anzahl: nf.rollen[2] })
            }}
            data-rollenspiel-format
          />
          <Text size="xs" c="dimmed" mt={4}>
            {f.beschreibung}
          </Text>
        </div>
        <Select
          label="Ablauf"
          data={f.ablaeufe.map((a) => ({ value: a.value, label: a.label }))}
          value={r.ablauf}
          onChange={(v) => v && set({ ablauf: v })}
          description={f.ablaeufe.find((a) => a.value === r.ablauf)?.beschreibung}
          allowDeselect={false}
          data-rollenspiel-ablauf
        />
        {f.rollen[0] !== f.rollen[1] && (
          <Select
            label={`Zahl der Rollen${f.moderation ? ' (dazu eine Moderation)' : ''}`}
            data={Array.from({ length: f.rollen[1] - f.rollen[0] + 1 }, (_, i) => String(f.rollen[0] + i))}
            value={String(r.anzahl)}
            onChange={(v) => v && set({ anzahl: Number(v) })}
            allowDeselect={false}
            data-rollenspiel-anzahl
          />
        )}
        <TextInput
          label="Entscheidungssituation (optional)"
          description="Leer lassen: Die KI schlägt eine offene Entscheidung zum Thema vor."
          placeholder="z. B. Pariser Friedenskonferenz, Mai 1919: Wie soll der Frieden mit Deutschland aussehen?"
          value={setup.anlass ?? ''}
          onChange={(e) => set({ anlass: e.currentTarget.value || undefined })}
          data-rollenspiel-anlass
        />
        <TextInput
          label="Gewünschte Rollen (optional)"
          placeholder="z. B. Clemenceau, Wilson, Lloyd George, Orlando, Brockdorff-Rantzau"
          value={setup.rollen ?? ''}
          onChange={(e) => set({ rollen: e.currentTarget.value || undefined })}
          data-rollenspiel-rollen
        />
        <Textarea
          label="Eigene Quellen (optional)"
          description="Quellentexte mit Herkunft. Fakten und Argumente der Rollen stützen sich darauf; der Wortlaut bleibt unverändert."
          autosize
          minRows={2}
          maxRows={8}
          value={setup.quellen ?? ''}
          onChange={(e) => set({ quellen: e.currentTarget.value || undefined })}
          data-rollenspiel-quellen
        />
        <Switch
          label="Porträts und Karten von Wikimedia Commons"
          description="Nur gemeinfreie oder frei lizenzierte Bilder; der Bildnachweis steht auf der Schlussseite."
          checked={setup.bilder !== false}
          onChange={(e) => set({ bilder: e.currentTarget.checked ? undefined : false })}
          data-rollenspiel-bilder
        />
        <Text size="xs" c={heikel ? 'orange' : 'dimmed'} data-rollenspiel-sperre>
          {heikel
            ? 'Heikles Thema: Es gibt keine Täter- oder Opferrollen. Die KI prüft zuerst, ob ein Rollenspiel passt, und schlägt sonst einen anderen Anlass (z. B. eine spätere Gedenkdebatte) oder eine andere Methode vor.'
            : 'Immer gesperrt: Führungsfiguren und Täter totalitärer Regime sowie Täter- und Opferrollen bei Verbrechen. Die KI prüft zuerst, ob das Thema eine offene Entscheidung mit mehreren Perspektiven bietet.'}
        </Text>
      </Stack>
    </Paper>
  )
}
