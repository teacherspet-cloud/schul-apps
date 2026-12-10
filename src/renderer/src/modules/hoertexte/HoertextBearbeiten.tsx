/**
 * Hörtext-App (10.12.2026): einen Hörtext bearbeiten – Skript, Sprecher und Stimmen, neu vertonen, eigene Hördatei,
 * Transkript für Lernende. Dafür dient derselbe Reiter wie im Arbeitsblatt und in der Klassenarbeit (AudioPanel); er
 * bekommt eine „Sicht" mit nur diesem einen Hörtext. „Übernehmen" schreibt ihn in jede Fassung des Materials zurück.
 *
 * Bewusst NICHT hier: Änderungswünsche per KI („Zauberstab") – sie passen auch die Aufgaben an und gehören deshalb ins
 * Material selbst („Im Material öffnen").
 */
import { Alert, Button, Center, Group, Loader, Modal, Text } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { findeHoertext, HOERTEXT_ART_NAME, type HoertextArt, type HoertextEintrag } from '@shared/hoertextBestand'
import { ablageZiel } from '../../shared/export/ablageZiel'
import { fehlerText, notifyError, notifySuccess } from '../../shared/util'
import type { AudioBlock, Worksheet } from '../arbeitsblatt/model/types'
import { AudioPanel } from '../arbeitsblatt/steps/AudioPanel'
import { examToWorksheet } from '../klassenarbeit/render/examWorksheet'
import type { Exam } from '../klassenarbeit/model/types'
import type { Kurztest } from '../lernzielkontrolle/model/types'
import { kurztestToWorksheet } from '../lernzielkontrolle/render/kurztestWorksheet'
import { hoertextSpeichern, istOffen, offenerStand } from './ablage'

/** Gespeicherten oder offenen Stand des Materials laden */
async function ladeMaterial(art: HoertextArt, docId: string): Promise<unknown> {
  const offen = offenerStand(art, docId)
  if (offen) return offen
  const dok =
    art === 'arbeitsblatt' ? await window.api.sheets.get(docId) : art === 'klassenarbeit' ? await window.api.exams.get(docId) : await window.api.kurztests.get(docId)
  return dok.payload
}

/** Ein Arbeitsblatt mit nur diesem Hörtext – Kopf (Fach, Sprache, Niveau) aus dem Material */
export function hoertextSicht(art: HoertextArt, payload: unknown, block: AudioBlock): Worksheet {
  const ws =
    art === 'arbeitsblatt'
      ? (payload as Worksheet)
      : art === 'klassenarbeit'
        ? examToWorksheet(payload as Exam, 0)
        : kurztestToWorksheet(payload as Kurztest, 0)
  const erstes = ws.sheets[0]
  return { ...ws, sheets: [{ ...(erstes ?? { id: 'hoertext', label: '' }), id: 'hoertext-sicht', blocks: [block] } as Worksheet['sheets'][number]] }
}

export function HoertextBearbeiten({
  eintrag,
  onClose,
  onGespeichert
}: {
  eintrag: HoertextEintrag
  onClose: () => void
  onGespeichert: () => void
}): React.JSX.Element {
  const [ws, setWs] = useState<Worksheet | null>(null)
  const [fehler, setFehler] = useState('')
  const [geaendert, setGeaendert] = useState(false)
  const [speichert, setSpeichert] = useState(false)

  useEffect(() => {
    let aktiv = true
    void (async () => {
      try {
        const payload = await ladeMaterial(eintrag.art, eintrag.docId)
        const roh = findeHoertext(payload, eintrag.blockId)
        if (!roh) throw new Error('Der Hörtext steht nicht mehr in diesem Material.')
        const block = JSON.parse(JSON.stringify(roh)) as AudioBlock
        // Zum Anhören im Reiter: den Ton aus der Datei holen (im Material steht nur der Dateiname)
        if (block.audio?.fileName && !block.audio.dataUrl) {
          const url = await window.api.audio.read(block.audio.fileName).catch(() => null)
          if (url) block.audio.dataUrl = url
        }
        if (aktiv) setWs(hoertextSicht(eintrag.art, payload, block))
      } catch (e) {
        if (aktiv) setFehler(fehlerText(e))
      }
    })()
    return () => {
      aktiv = false
    }
  }, [eintrag.art, eintrag.docId, eintrag.blockId])

  const ziel = useMemo(
    () => ablageZiel(eintrag.art, eintrag.docId, eintrag.fach, { jahrgang: eintrag.jahrgang ?? undefined, thema: eintrag.docName }),
    [eintrag]
  )

  const uebernehmen = async (): Promise<void> => {
    const block = ws?.sheets[0]?.blocks[0]
    if (!block) return
    setSpeichert(true)
    try {
      await hoertextSpeichern(eintrag.art, eintrag.docId, block as unknown as Record<string, unknown>)
      notifySuccess(
        istOffen(eintrag.art, eintrag.docId)
          ? `Im offenen Material übernommen (${HOERTEXT_ART_NAME[eintrag.art]} „${eintrag.docName}") – rückgängig mit Strg+Z.`
          : `In „${eintrag.docName}" gespeichert.`
      )
      onGespeichert()
      onClose()
    } catch (e) {
      notifyError(e, 'Der Hörtext ließ sich nicht speichern')
    } finally {
      setSpeichert(false)
    }
  }

  const schliessen = (): void => {
    if (geaendert && !window.confirm('Änderungen am Hörtext verwerfen?')) return
    onClose()
  }

  return (
    <Modal
      opened
      onClose={schliessen}
      size="xl"
      title={`Hörtext bearbeiten – ${HOERTEXT_ART_NAME[eintrag.art]} „${eintrag.docName}"`}
      closeOnClickOutside={false}
      data-hoertext-bearbeiten
    >
      {fehler ? (
        <Alert color="red">{fehler}</Alert>
      ) : !ws ? (
        <Center h={200}>
          <Loader />
        </Center>
      ) : (
        <>
          {eintrag.fassungen > 1 && (
            <Alert color="blue" variant="light" icon={<IconInfoCircle size={16} />} mb="sm" p="xs">
              <Text size="sm">Der Hörtext steht in {eintrag.fassungen} Fassungen dieses Materials – die Änderung gilt in allen.</Text>
            </Alert>
          )}
          <AudioPanel
            ws={ws}
            ablage={ziel}
            onUpdate={(fn) => {
              setWs((w) => {
                if (!w) return w
                const d = structuredClone(w)
                fn(d)
                return d
              })
              setGeaendert(true)
            }}
          />
          <Text size="xs" c="dimmed" mt="sm">
            Aufgaben zum Hörtext und KI-Änderungswünsche: im Material selbst („Im Material öffnen"). Diese Änderung gilt nur in diesem Material –
            Kopien in anderen Materialien bleiben unverändert.
          </Text>
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={schliessen}>
              {geaendert ? 'Verwerfen' : 'Schließen'}
            </Button>
            <Button onClick={() => void uebernehmen()} loading={speichert} disabled={!geaendert} data-hoertext-uebernehmen>
              Übernehmen
            </Button>
          </Group>
        </>
      )}
    </Modal>
  )
}
