/**
 * „Neuer Hörtext" (10.12.2026, abgestimmt): Lerngruppe bzw. Fach und Jahrgang wählen, Thema und Lernziel vorschlagen
 * lassen (lernvideos/ThemenVorschlaege, Zweck „hoertext") – dann entsteht ein Arbeitsblatt mit Schwerpunkt
 * Hörverstehen zu diesem Thema (Vorgaben über shared/fachVorgabe.ts, wie „Arbeitsblatt erstellen" in Meine Klassen).
 * Hörtexte gehören immer zu einem Material (je Material eine Kopie) – deshalb kein loser Hörtext.
 */
import { Button, Group, Modal, Select, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { SUBJECTS, subjectById } from '../arbeitsblatt/model/subjects'
import { setzeFachVorgabe, setzeJahrgangVorgabe, setzeLerngruppeVorgabe, setzeThemaVorgabe } from '../../shared/fachVorgabe'
import { LerngruppeWahl } from '../../shared/lerngruppeVorwissen'
import { neuAnlegen, openModule, useNavigation } from '../../shared/navigation'
import { useAppSettings } from '../../shared/settingsStore'
import { fachVon } from '@shared/faecher'
import { notifyError } from '../../shared/util'
import { ThemenVorschlaege } from '../lernvideos/ThemenVorschlaege'

export function NeuerHoertextKnopf(): React.JSX.Element {
  const settings = useAppSettings((s) => s.settings)
  const [offen, setOffen] = useState(false)
  const [fachId, setFachId] = useState(settings.eigeneFaecher?.find((f) => fachVon(f)?.sprache) ?? settings.eigeneFaecher?.[0] ?? 'englisch')
  const [jahrgang, setJahrgang] = useState(7)
  const [gruppe, setGruppe] = useState<{ id: string; name: string } | null>(null)
  const [thema, setThema] = useState('')
  const [lernziel, setLernziel] = useState('')

  const anlegen = async (): Promise<void> => {
    setzeFachVorgabe('arbeitsblatt', fachId)
    setzeJahrgangVorgabe('arbeitsblatt', jahrgang)
    if (gruppe) setzeLerngruppeVorgabe('arbeitsblatt', gruppe)
    setzeThemaVorgabe('arbeitsblatt', { topic: thema.trim(), ...(lernziel.trim() ? { learningGoals: lernziel.trim() } : {}), grade: jahrgang, skillFocus: 'listening' })
    useNavigation.getState().setRueckweg({ fuer: 'arbeitsblatt', nach: 'hoertexte', name: 'Hörtexte' })
    setOffen(false)
    try {
      if (!(await neuAnlegen('arbeitsblatt'))) openModule('arbeitsblatt')
    } catch (e) {
      notifyError(e)
    }
  }

  return (
    <>
      <Button leftSection={<IconPlus size={16} />} onClick={() => setOffen(true)} data-hoertext-neu>
        Neuer Hörtext
      </Button>
      <Modal opened={offen} onClose={() => setOffen(false)} title="Neuer Hörtext" size="lg" data-hoertext-neu-fenster>
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            Ein Hörtext entsteht immer in einem Material. Hier wählst du Thema und Lernziel – danach öffnet sich ein neues Arbeitsblatt mit dem Schwerpunkt
            Hörverstehen, das den Hörtext samt Aufgaben erstellt.
          </Text>
          <LerngruppeWahl
            wert={gruppe}
            fachId={fachId}
            onWahl={(g, a) => {
              setGruppe(g ? { id: g.id, name: g.name } : null)
              if (a?.jahrgang) setJahrgang(a.jahrgang)
              const f = a ? SUBJECTS.find((s) => s.label === a.gruppe.fach || fachVon(s.id)?.label === a.gruppe.fach) : null
              if (f) setFachId(f.id)
            }}
          />
          <Group grow>
            <Select
              label="Fach"
              data={SUBJECTS.map((s) => ({ value: s.id, label: s.label }))}
              value={fachId}
              onChange={(v) => v && setFachId(v)}
              allowDeselect={false}
              searchable
              comboboxProps={{ withinPortal: true }}
            />
            <Select
              label="Jahrgang"
              data={Array.from({ length: 9 }, (_, i) => i + 5).map((g) => ({ value: String(g), label: `Klasse ${g}` }))}
              value={String(jahrgang)}
              onChange={(v) => v && setJahrgang(Number(v))}
              allowDeselect={false}
              comboboxProps={{ withinPortal: true }}
            />
          </Group>
          <Group align="flex-end" gap="xs" wrap="nowrap">
            <TextInput style={{ flex: 1 }} label="Thema" value={thema} onChange={(e) => setThema(e.currentTarget.value)} placeholder="z. B. Am Bahnhof in London" data-hoertext-thema />
            <ThemenVorschlaege
              zweck="hoertext"
              ziel={{
                fachId,
                fach: subjectById(fachId).label,
                jahrgang,
                ...(settings.defaults?.stateId ? { bundeslandId: settings.defaults.stateId } : {}),
                ...(settings.defaults?.schoolTypeId ? { schulformId: settings.defaults.schoolTypeId } : {}),
                ...(gruppe ? { lerngruppe: gruppe } : {})
              }}
              onWahl={(t) => {
                setThema(t.textsorte ? `${t.thema} (${t.textsorte})` : t.thema)
                setLernziel(t.lernziel)
              }}
            />
          </Group>
          <Textarea label="Lernziel" autosize minRows={2} value={lernziel} onChange={(e) => setLernziel(e.currentTarget.value)} placeholder="Die Lernenden können …" data-hoertext-lernziel />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setOffen(false)}>
              Abbrechen
            </Button>
            <Button disabled={!thema.trim()} onClick={() => void anlegen()} data-hoertext-anlegen>
              Arbeitsblatt mit Hörtext anlegen
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
