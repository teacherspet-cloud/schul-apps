/**
 * „+ Weiterer Kurs" in „Meine Klassen" › Vokabeln (22.12.2026, abgestimmt): Eine Lerngruppe kann im selben Fach mehrere
 * Vokabelkurse haben (z. B. Lehrbuch + Lektüre-Wortschatz). Eigener Name (Überschrift des Kurses), Wörter gleich aus dem
 * Lehrwerk oder einer Liste – oder erst leer und später füllen. Der Server legt ausdrücklich einen zweiten Kurs an
 * (`weiterer: true`, füllt also nicht den leeren Klassenkurs). Lernende sehen die Kurse getrennt.
 */
import { Button, Group, Modal, Stack, Switch, Text, TextInput } from '@mantine/core'
import { useState } from 'react'
import { fachAusName } from '@shared/faecher'
import { senden } from '../onlinetest/serverApi'
import { mitBildern, VokabelQuelle, type VokabelAuswahl } from '../lernen/VokabelQuelle'
import { verbenDerListe } from '../lernen/kurs/KursHinzufuegen'
import { notifyError, notifySuccess } from '../../shared/util'

/** Sprache des Fachs der Lerngruppe (wie der Server in sprachfaecherDerGruppe; Deutsch → „de") */
export function spracheDesFachs(fach: string): { fach: string; sprache: string } | null {
  for (const teil of [fach, ...fach.split(/\s*[,;]\s*/)]) {
    const f = teil.trim() ? fachAusName(teil) : undefined
    if (!f) continue
    const sprache = f.id === 'deutsch' ? 'de' : f.sprache ?? f.uebersetzungssprache
    if (sprache && (f.id === 'deutsch' || f.art === 'fremdsprache' || f.art === 'alte-sprache')) return { fach: f.label, sprache }
  }
  return null
}

export function WeitererKurs({ gruppeId, fach, schliessen }: { gruppeId: string; fach: string; schliessen: (neu?: string) => void }): React.JSX.Element {
  const [name, setName] = useState('')
  const [mitWoertern, setMitWoertern] = useState(true)
  const [auswahl, setAuswahl] = useState<VokabelAuswahl | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const leer = spracheDesFachs(fach)
  const bereit = name.trim().length > 1 && (mitWoertern ? Boolean(auswahl) : Boolean(leer))
  const los = async (): Promise<void> => {
    setLaeuft(true)
    try {
      const kursName = name.trim()
      const basis = { titel: kursName, kursName, weiterer: true, lerngruppeId: gruppeId, schueler: [] }
      let id: string
      if (mitWoertern && auswahl) {
        const mit = await mitBildern(auswahl)
        const verben = await verbenDerListe(mit)
        ;({ id } = await senden<{ id: string }>('/server/vokabeln/freigeben', {
          ...basis,
          sprache: mit.sprache,
          fach: mit.fach,
          woerter: mit.woerter,
          ...(auswahl.quelle ? { quelle: auswahl.quelle } : {}),
          ...(auswahl.teile ? { teile: auswahl.teile } : {}),
          ...(verben ? { verben } : {})
        }))
      } else {
        ;({ id } = await senden<{ id: string }>('/server/vokabeln/freigeben', {
          ...basis,
          sprache: leer!.sprache,
          fach: leer!.fach,
          woerter: [],
          nurGrammatik: true
        }))
      }
      notifySuccess(`Kurs „${kursName}“ angelegt.`)
      schliessen(id)
    } catch (e) {
      notifyError(e, 'Kurs nicht angelegt')
    } finally {
      setLaeuft(false)
    }
  }
  return (
    <Modal opened onClose={() => schliessen()} title="Weiterer Kurs für diese Lerngruppe" size="lg">
      <Stack data-weiterer-kurs>
        <Text size="sm" c="dimmed">
          Ein zweiter Vokabelkurs neben dem Kurs der Klasse – zum Beispiel für eine Lektüre. Die Lernenden sehen beide Kurse getrennt; Klassenspiele und Tests
          wählen den Kurs, der oben ausgewählt ist.
        </Text>
        <TextInput
          label="Name des Kurses"
          placeholder="z. B. Lektüre-Wortschatz „Holes“"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          maxLength={120}
          data-weiterer-kurs-name
          data-autofocus
        />
        <Switch
          label="Gleich Wörter auswählen (sonst leer anlegen und später füllen)"
          checked={mitWoertern}
          onChange={(e) => setMitWoertern(e.currentTarget.checked)}
          data-weiterer-kurs-woerter
        />
        {mitWoertern && <VokabelQuelle wahl={setAuswahl} />}
        {mitWoertern && auswahl && (
          <Text size="sm" c="dimmed">
            {auswahl.woerter.length} Wörter ausgewählt.
          </Text>
        )}
        {!mitWoertern && !leer && (
          <Text size="sm" c="orange">
            Für das Fach „{fach}“ ist keine Sprache bekannt – bitte gleich Wörter auswählen.
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={() => schliessen()}>
            Abbrechen
          </Button>
          <Button onClick={() => void los()} loading={laeuft} disabled={!bereit} data-weiterer-kurs-anlegen>
            Kurs anlegen
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
