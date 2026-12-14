import { Alert, Badge, Button, Group, Modal, ScrollArea, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { IconAlertTriangle, IconArrowBackUp, IconRefresh, IconSparkles } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import ImagePicker from '../../../shared/components/ImagePicker'
import { VorlageSpeichernKnopf } from './BausteinVorlagen'
import type { VorlagenProgramm } from '@shared/bausteinVorlagen'
import { notifyError } from '../../../shared/util'
import type { LearnerProfile } from '../didactics/profile'
import { browserWorksheetImageDeps } from '../generation/browserImages'
import { eigenerBaustein, type EigeneRueckfrage, type EigenerBausteinErgebnis } from '../generation/generate'
import { browserSourceServices, completeOriginalSources } from '../generation/originalSources'
import { completeWorksheetImages } from '../generation/worksheetImages'
import { BLOCK_LABELS } from '../model/factory'
import type { Sheet, Worksheet, WsBlock } from '../model/types'
import { BlattVorschau } from '../render/BlattVorschau'

/**
 * „Eigener Baustein mit KI …" (Wunsch der Lehrkraft, 14.12.2026, Etappe 1): ein Fenster in drei Stufen.
 * ① Wunsch (mit Beispiel-Chips) → ② höchstens zwei Rückfragen der KI, nur wenn nötig → ③ Vorschau wie gedruckt mit
 * „Nachbessern". Erst „Einfügen" setzt die Bausteine aufs Blatt; „Abbrechen" verwirft den Vorschlag.
 */
export interface EinfuegeStelleWahl {
  nebenId: string
  versatz: 0 | 1
}

const ALLGEMEIN = [
  'Zuordnung mit Linien',
  'Fehlertext zum Verbessern',
  'Stationskarte',
  'Kreuzworträtsel',
  'Ich-kann-Checkliste',
  'Übersicht als Lernlandkarte'
]
const JE_FACH: [RegExp, string[]][] = [
  [/mathe/i, ['Domino Bruch ↔ Dezimalzahl', 'Rechenpyramide', 'Zahlenmauer', 'Kopfrechen-Blitz mit 10 Aufgaben']],
  [
    /englisch|franz|spanisch|latein|italien|russisch|niederl/i,
    ['Dialog mit Lücken', 'Wortschatz-Domino', 'Bildbeschreibung mit Satzanfängen', 'Rollenkarten für ein Gespräch']
  ],
  [/deutsch/i, ['Wortarten-Sortierkasten', 'Schreibplan mit Satzanfängen', 'Comic mit leeren Sprechblasen']],
  [/bio|chemie|physik|nawi|sachunterricht/i, ['Beschriftung einer Abbildung', 'Versuchsskizze mit Fragen', 'Steckbrief']],
  [
    /geschichte|politik|erdkunde|geo|gesellschaft|religion|ethik|wirtschaft/i,
    ['Zeitstrahl zum Ergänzen', 'Pro-und-Contra-Tabelle', 'Quellenarbeit in drei Schritten']
  ]
]
const NACHBESSERN = ['einfacher', 'schwerer', 'kürzer', 'mehr Items', 'mehr Platz zum Schreiben', 'mit Beispiel']

export function EigenerBausteinDialog({
  opened,
  ws,
  sheet,
  stelle,
  profile,
  start,
  programm = 'arbeitsblatt',
  onClose,
  onEinfuegen
}: {
  opened: boolean
  /** Etappe 4: Klassenarbeit, Lernzielkontrolle, Grammatiktest mit Prüfungsregeln */
  programm?: VorlagenProgramm
  /** „Für dieses Blatt neu erzeugen" aus „Meine Bausteine" (Etappe 3): Wunsch und Vorlage, gleich loslegen */
  start?: { wunsch: string; vorlage: WsBlock[] } | null
  ws: Worksheet
  sheet: Sheet
  stelle: EinfuegeStelleWahl | null
  profile: LearnerProfile
  onClose: () => void
  onEinfuegen: (bloecke: WsBlock[], stelle: EinfuegeStelleWahl) => void
}): React.JSX.Element {
  const [wunsch, setWunsch] = useState('')
  const [fragen, setFragen] = useState<EigeneRueckfrage[]>([])
  const [antworten, setAntworten] = useState<Record<number, string>>({})
  const [ergebnis, setErgebnis] = useState<EigenerBausteinErgebnis | null>(null)
  const [aenderung, setAenderung] = useState('')
  const [laeuft, setLaeuft] = useState(false)

  // Jedes Öffnen beginnt leer
  useEffect(() => {
    if (!opened) return
    setWunsch('')
    setFragen([])
    setAntworten({})
    setErgebnis(null)
    setAenderung('')
    if (start) {
      setWunsch(start.wunsch)
      void holen({
        wunsch: start.wunsch,
        vorher: start.vorlage,
        aenderung:
          'Diese Vorlage für dieses Blatt neu erzeugen: Art, Aufbau und Umfang beibehalten, Inhalte an Thema, Jahrgang und Niveau dieses Blattes anpassen.'
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened])

  const beispiele = useMemo(() => [...(JE_FACH.find(([re]) => re.test(ws.meta.subjectId))?.[1] ?? []), ...ALLGEMEIN].slice(0, 9), [ws.meta.subjectId])
  const stufe: 'wunsch' | 'fragen' | 'vorschau' = ergebnis?.bausteine.length ? 'vorschau' : fragen.length ? 'fragen' : 'wunsch'

  const holen = async (extra: { wunsch?: string; antworten?: { frage: string; antwort: string }[]; vorher?: WsBlock[]; aenderung?: string }): Promise<void> => {
    if (!stelle) return
    setLaeuft(true)
    try {
      const e = await eigenerBaustein(ws, sheet, { ...stelle, ...extra, wunsch: extra.wunsch ?? wunsch, programm }, profile, window.api.ai.structured)
      if (e.rueckfragen.length) {
        setFragen(e.rueckfragen)
        setAntworten({})
        return
      }
      // Wie „Baustein füllen": Originalquellen und Bilder gleich vervollständigen, damit die Vorschau stimmt
      await completeOriginalSources(e.bausteine, browserSourceServices()).catch(() => undefined)
      if (e.bausteine.some((b) => b.type === 'image'))
        await completeWorksheetImages(
          e.bausteine,
          { ...ws.meta, imageSource: ws.meta.imageSource === 'placeholder' ? 'auto' : ws.meta.imageSource },
          await browserWorksheetImageDeps()
        ).catch(() => undefined)
      setErgebnis(e)
      setAenderung('')
    } catch (e) {
      notifyError(e, 'Kein Vorschlag')
    } finally {
      setLaeuft(false)
    }
  }

  const vorschauBlatt = useMemo<Worksheet | null>(
    () => (ergebnis?.bausteine.length ? { ...ws, sheets: [{ ...sheet, blocks: ergebnis.bausteine }] } : null),
    [ergebnis, ws, sheet]
  )
  // Bildfelder des freien Bausteins (Etappe 2): Die KI beschreibt nur; suchen oder erzeugen erst auf Klick
  const [bildWahl, setBildWahl] = useState<{ blockId: string; feldId: string } | null>(null)
  const bildFelder = (ergebnis?.bausteine ?? []).flatMap((b) =>
    b.type === 'gestaltet' ? b.felder.filter((f) => f.art === 'bild').map((f) => ({ blockId: b.id, feld: f })) : []
  )
  const gewaehltesFeld = bildFelder.find((x) => x.blockId === bildWahl?.blockId && x.feld.id === bildWahl?.feldId)?.feld
  const bildSetzen = (img: { dataUrl: string; credit?: string }): void =>
    setErgebnis((e) =>
      e && bildWahl
        ? {
            ...e,
            bausteine: e.bausteine.map((b) =>
              b.type === 'gestaltet' && b.id === bildWahl.blockId
                ? {
                    ...b,
                    felder: b.felder.map((f) =>
                      f.id === bildWahl.feldId
                        ? { ...f, bild: { beschreibung: f.bild?.beschreibung ?? '', dataUrl: img.dataUrl, ...(img.credit ? { credit: img.credit } : {}) } }
                        : f
                    )
                  }
                : b
            )
          }
        : e
    )
  const warnungen = (ergebnis?.bausteine ?? []).flatMap((b) =>
    (b.warnings ?? []).filter((w) => w.startsWith('[Prüfung]')).map((w) => w.replace('[Prüfung] ', ''))
  )

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={stufe === 'vorschau' ? 'xl' : 'lg'}
      title={
        <Group gap="xs">
          <IconSparkles size={18} />
          <Text fw={600}>Eigener Baustein mit KI</Text>
          <Badge variant="light" size="sm">
            {stelle?.versatz === 0 ? 'darüber' : 'darunter'}
          </Badge>
        </Group>
      }
      data-eigener-baustein
      data-eigen-stufe={stufe}
    >
      {stufe === 'wunsch' && (
        <Stack>
          <Textarea
            label="Was soll an dieser Stelle stehen?"
            description="So genau wie möglich: Art, Umfang, Besonderheiten. Thema, Klasse und die Bausteine ringsum kennt die KI schon."
            placeholder="z. B. Domino mit 12 Karten zum Ausschneiden: Bruch ↔ Dezimalzahl, mit Lösungsreihenfolge"
            autosize
            minRows={3}
            maxRows={8}
            value={wunsch}
            onChange={(e) => setWunsch(e.currentTarget.value)}
            data-autofocus
            data-eigen-wunsch
          />
          <Group gap={6}>
            {beispiele.map((b) => (
              <Button
                key={b}
                size="compact-xs"
                radius="xl"
                variant="light"
                onClick={() => setWunsch((w) => (w.trim() ? `${w.trim()}; ${b}` : b))}
                data-eigen-beispiel={b}
              >
                {b}
              </Button>
            ))}
          </Group>
          <Text size="xs" c="dimmed">
            Keine Namen von Lernenden eintragen.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Abbrechen
            </Button>
            <Button leftSection={<IconSparkles size={16} />} loading={laeuft} disabled={wunsch.trim().length < 3} onClick={() => void holen({})} data-eigen-los>
              Vorschlag erstellen
            </Button>
          </Group>
        </Stack>
      )}

      {stufe === 'fragen' && (
        <Stack>
          <Text size="sm" c="dimmed">
            Vorher kurz geklärt:
          </Text>
          {fragen.map((f, n) => (
            <Stack key={n} gap={6} data-eigen-frage={n}>
              <Text fw={600} size="sm">
                {f.frage}
              </Text>
              <Group gap={6}>
                {f.optionen.map((o) => (
                  <Button
                    key={o}
                    size="compact-sm"
                    radius="xl"
                    variant={antworten[n] === o ? 'filled' : 'light'}
                    onClick={() => setAntworten((a) => ({ ...a, [n]: o }))}
                    data-eigen-option={o}
                  >
                    {o}
                  </Button>
                ))}
              </Group>
              <TextInput
                size="xs"
                placeholder="oder eigene Antwort"
                value={f.optionen.includes(antworten[n] ?? '') ? '' : antworten[n] ?? ''}
                onChange={(e) => setAntworten((a) => ({ ...a, [n]: e.currentTarget.value }))}
              />
            </Stack>
          ))}
          <Group justify="space-between">
            <Button variant="subtle" leftSection={<IconArrowBackUp size={16} />} onClick={() => setFragen([])}>
              Wunsch ändern
            </Button>
            <Button
              leftSection={<IconSparkles size={16} />}
              loading={laeuft}
              onClick={() =>
                void holen({
                  antworten: fragen.map((f, n) => ({ frage: f.frage, antwort: antworten[n]?.trim() || 'egal – sinnvoll entscheiden' }))
                })
              }
              data-eigen-antworten
            >
              Vorschlag erstellen
            </Button>
          </Group>
        </Stack>
      )}

      {stufe === 'vorschau' && ergebnis && vorschauBlatt && (
        <Stack>
          <Group gap={6}>
            {ergebnis.bausteine.map((b) => (
              <Badge key={b.id} variant="light">
                {BLOCK_LABELS[b.type]}
              </Badge>
            ))}
          </Group>
          {ergebnis.hinweis && (
            <Alert variant="light" p="xs" data-eigen-hinweis>
              <Text size="sm">{ergebnis.hinweis}</Text>
            </Alert>
          )}
          {warnungen.length > 0 && (
            <Alert variant="light" color="orange" p="xs" icon={<IconAlertTriangle size={16} />} data-eigen-warnung>
              {warnungen.map((w) => (
                <Text key={w} size="sm">
                  {w}
                </Text>
              ))}
            </Alert>
          )}
          {bildFelder.length > 0 && (
            <Stack gap={4} data-eigen-bilder>
              <Text size="sm" fw={600}>
                Bilder ({bildFelder.filter((x) => x.feld.bild?.dataUrl).length} von {bildFelder.length})
              </Text>
              {bildFelder.map(({ blockId, feld }) => (
                <Group key={feld.id} gap="xs" wrap="nowrap" justify="space-between">
                  <Text size="sm" c={feld.bild?.dataUrl ? undefined : 'dimmed'} lineClamp={1}>
                    {feld.bild?.dataUrl ? '✓ ' : ''}
                    {feld.bild?.beschreibung}
                  </Text>
                  <Button size="compact-xs" variant="light" onClick={() => setBildWahl({ blockId, feldId: feld.id })} data-eigen-bild-waehlen>
                    {feld.bild?.dataUrl ? 'Anderes Bild …' : 'Bild suchen oder erzeugen …'}
                  </Button>
                </Group>
              ))}
              <Text size="xs" c="dimmed">
                Online-Suche ist kostenlos, ein KI-Bild kostet Bildkontingent. Offene Bilder lassen sich auch später auf dem Blatt wählen.
              </Text>
            </Stack>
          )}
          <ScrollArea.Autosize mah="38vh" type="auto" data-eigen-vorschau>
            <BlattVorschau ws={vorschauBlatt} markiert={[]} nr={0} />
          </ScrollArea.Autosize>
          <Textarea
            label="Was soll anders werden?"
            placeholder="z. B. nur 8 Karten, dafür größere Schrift"
            autosize
            minRows={1}
            maxRows={4}
            value={aenderung}
            onChange={(e) => setAenderung(e.currentTarget.value)}
            data-eigen-aenderung
          />
          <Group gap={6}>
            {NACHBESSERN.map((n) => (
              <Button key={n} size="compact-xs" radius="xl" variant="light" onClick={() => setAenderung((a) => (a.trim() ? `${a.trim()}, ${n}` : n))}>
                {n}
              </Button>
            ))}
          </Group>
          <Group justify="space-between">
            <Group gap="xs">
              <Button variant="subtle" leftSection={<IconArrowBackUp size={16} />} onClick={() => (setErgebnis(null), setFragen([]))}>
                Neu beginnen
              </Button>
              <Button
                variant="light"
                leftSection={<IconRefresh size={16} />}
                loading={laeuft}
                disabled={!aenderung.trim()}
                onClick={() => void holen({ vorher: ergebnis.bausteine, aenderung })}
                data-eigen-nachbessern
              >
                Nachbessern
              </Button>
            </Group>
            <Group gap="xs">
              <VorlageSpeichernKnopf bausteine={ergebnis.bausteine} wunsch={wunsch} ws={ws} programm={programm} />
              <Button variant="default" onClick={onClose}>
                Abbrechen
              </Button>
              <Button
                disabled={laeuft}
                onClick={() => {
                  if (stelle) onEinfuegen(ergebnis.bausteine, stelle)
                  onClose()
                }}
                data-eigen-einfuegen
              >
                Einfügen
              </Button>
            </Group>
          </Group>
        </Stack>
      )}
      {gewaehltesFeld && (
        <ImagePicker
          opened
          keywords={[gewaehltesFeld.bild?.beschreibung ?? '', ws.meta.topic].filter(Boolean)}
          onClose={() => setBildWahl(null)}
          onPick={(img) => {
            bildSetzen(img)
            setBildWahl(null)
          }}
        />
      )}
    </Modal>
  )
}
