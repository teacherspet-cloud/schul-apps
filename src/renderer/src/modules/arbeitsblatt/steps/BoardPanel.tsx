import { ActionIcon, Alert, SegmentedControl, Button, Card, Group, Popover, Stack, Text, Textarea, Title, Tooltip } from '@mantine/core'
import { formatInfo, type FormatId } from '../../tafelbild/formate'
import { IconChalkboard, IconExternalLink, IconRefresh, IconSparkles, IconTrash } from '@tabler/icons-react'
import { openDocument } from '../../../shared/navigation'
import { istStichpunktTafelbild, tafelBildVeraltet, tafelbildAktualisieren, tafelbildAusStichpunkten, tafelbildFuerBlatt, verknuepftesTafelbild } from '../generation/tafelbildApp'
import { symbolAusText } from '../../tafelbild/symbole'
import { useEffect, useRef, useState } from 'react'
import { notifyError } from '../../../shared/util'
import type { LearnerProfile } from '../didactics/profile'
import type { Worksheet } from '../model/types'
import { BoardPage } from '../render/BoardView'
import { aiCall, useArbeitsblatt } from '../store'
import { boardFormatInfo, boardList } from '../didactics/boardDesign'
import type { BoardFormat } from '../didactics/boardDesign'
import type { BoardPlan } from '../model/types'
import { druckAkzent } from '../../../shared/fachfarben'

/**
 * Reiter „Tafelbild“ im Editor: erstellen, bearbeiten, mit KI überarbeiten.
 * Seit 28.11.2026 entsteht das Tafelbild wie in der Tafelbild-App (generation/tafelbildApp.ts) – Klapptafel und Heftbild
 * als gezeichnete Tafeln, das Tafelbild liegt zusätzlich in „Meine Tafelbilder" und wird dort bearbeitet. Ältere
 * Stichpunkt-Tafelbilder werden beim Öffnen ohne KI wie in der App gesetzt (01.12.2026).
 */

export function BoardPanel({ ws }: { ws: Worksheet; profile?: LearnerProfile }): React.JSX.Element {
  const update = useArbeitsblatt((s) => s.update)
  const [busy, setBusy] = useState(false)
  const [wish, setWish] = useState('')
  const [reviseOpen, setReviseOpen] = useState(false)
  const [instruction, setInstruction] = useState('')
  const [stand, setStand] = useState('')

  /** Ändert das gerade gezeigte Tafelbild im Entwurf. */
  const setActive = (draft: Worksheet, fn: (b: BoardPlan) => void): void => {
    const list = boardList(draft)
    const target = list.find((b) => (b.format ?? 'mitteltafel') === activeFormat) ?? list[0]
    if (target) fn(target)
  }

  /** Wie in der Tafelbild-App: neu erstellen oder (mit Wunsch) überarbeiten – ersetzt alle Formate */
  const appWeg = async (text: string, art: 'neu' | 'ueberarbeiten'): Promise<void> => {
    setBusy(true)
    setStand('Die KI entwirft das Tafelbild …')
    try {
      const vorhanden = verknuepftesTafelbild(boardList(ws))
      const r = await tafelbildFuerBlatt(ws, { ai: aiCall, bild: (p) => window.api.ai.image(p), melde: setStand }, { wunsch: text, art, ...(vorhanden ? { vorhanden } : {}) })
      update((d) => {
        d.boards = r.boards
        d.board = r.boards[0] ?? null
      })
      setActiveFormat((r.boards[0]?.format ?? 'mitteltafel') as BoardFormat)
    } catch (e) {
      notifyError(e, 'Tafelbild konnte nicht erstellt werden')
    } finally {
      setBusy(false)
      setStand('')
    }
  }
  /** Nach dem Bearbeiten in der Tafelbild-App die Bilder neu holen */
  const aktualisieren = async (id: string): Promise<void> => {
    setBusy(true)
    try {
      const neu = await tafelbildAktualisieren(id)
      update((d) => {
        // Hier bearbeiteter Ablauf bleibt, wenn die App keinen eigenen liefert
        d.boards = neu.map((b) => {
          const alt = boardList(d).find((x) => x.bild?.format === b.bild?.format)
          return alt && !b.steps.length ? { ...b, steps: alt.steps } : b
        })
        d.board = d.boards[0] ?? null
      })
    } catch (e) {
      notifyError(e, 'Tafelbild konnte nicht aktualisiert werden')
    } finally {
      setBusy(false)
    }
  }

  /** Welches der Tafelbilder gerade gezeigt wird */
  const [activeFormat, setActiveFormat] = useState<BoardFormat>('mitteltafel')
  const boards = boardList(ws)
  const active = boards.find((b) => (b.format ?? 'mitteltafel') === activeFormat) ?? boards[0]

  /** Altes Stichpunkt-Tafelbild ohne KI wie in der Tafelbild-App setzen (generation/tafelbildApp.ts) */
  const umsetzen = async (): Promise<void> => {
    setBusy(true)
    setStand('Wird wie in der Tafelbild-App gesetzt …')
    try {
      const r = await tafelbildAusStichpunkten(ws, boards)
      update((d) => {
        d.boards = r.boards
        d.board = r.boards[0] ?? null
      })
      setActiveFormat((r.boards[0]?.format ?? 'mitteltafel') as BoardFormat)
    } catch (e) {
      notifyError(e, 'Tafelbild konnte nicht umgesetzt werden')
    } finally {
      setBusy(false)
      setStand('')
    }
  }
  const umgesetzt = useRef('')
  const alt = boards.length > 0 && boards.every(istStichpunktTafelbild)
  useEffect(() => {
    // Einmal je Blatt von selbst; schlägt es fehl, bleibt der Knopf
    const schluessel = ws.createdAt ?? ws.meta.title
    if (!alt || busy || umgesetzt.current === schluessel) return
    umgesetzt.current = schluessel
    void umsetzen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alt])

  /*
   * Symbolname als Wort im Tafeltext (02.12.2026, „blitz 2+3<6: unmöglich"): Das Tafelbild der App heilt beim Öffnen
   * (tafelbild/model.ts › normalisiere), auf dem Blatt aber liegt ein fertig gezeichnetes Bild – Neuladen änderte
   * nichts. Deshalb einmal je Blatt von selbst aus dem verknüpften Tafelbild neu zeichnen, ohne KI.
   */
  const geheilt = useRef('')
  const verknuepftesBild = verknuepftesTafelbild(boards)
  // Dazu jedes Bild aus einem älteren Zeichenstand (02.12.2026: Bild aus 0.4.360 mit Text unter dem Kastenrand blieb
  // nach dem Fix in 0.4.361 stehen, weil kein Symbolwort mehr darin stand)
  const mitSymbolwort =
    Boolean(verknuepftesBild) && boards.some((b) => tafelBildVeraltet(b) || b.sections.some((s) => s.points.some((p) => symbolAusText(p).symbol)))
  useEffect(() => {
    const schluessel = `${ws.createdAt ?? ws.meta.title}:${verknuepftesBild}`
    if (!mitSymbolwort || !verknuepftesBild || busy || geheilt.current === schluessel) return
    geheilt.current = schluessel
    void aktualisieren(verknuepftesBild)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mitSymbolwort, verknuepftesBild])

  if (!boards.length) {
    return (
      <Card withBorder w="210mm" maw="100%" p="lg">
        <Stack gap="sm">
          <Group gap="xs">
            <IconChalkboard size={22} />
            <Title order={4}>Tafelbild zur Ergebnissicherung</Title>
          </Group>
          <Text size="sm" c="dimmed">
            Die KI vergleicht die Aufgaben {ws.sheets.length > 1 ? 'aller Niveaustufen ' : ''}und entwirft – wie in der Tafelbild-App – ein Tafelbild für
            Klapptafel und Heft, das im Unterrichtsgespräch aus den Ergebnissen entsteht, mit Impulsen und erwarteten Schülerbeiträgen. Es ist Material für die
            Lehrkraft, erscheint nicht auf den Arbeitsblättern und liegt zusätzlich in „Meine Tafelbilder“.
          </Text>
          <Textarea
            label="Wünsche (optional)"
            placeholder="z. B. als Gegenüberstellung Vorteile/Nachteile, mit Leitfrage als Überschrift"
            autosize
            minRows={2}
            value={wish}
            onChange={(e) => setWish(e.currentTarget.value)}
          />
          <Group justify="flex-end">
            {stand && (
              <Text size="xs" c="dimmed" style={{ flex: 1 }}>
                {stand}
              </Text>
            )}
            <Button leftSection={<IconSparkles size={16} />} loading={busy} onClick={() => void appWeg(wish.trim(), 'neu')} data-tafelbild-erstellen>
              Tafelbild mit KI erstellen
            </Button>
          </Group>
        </Stack>
      </Card>
    )
  }

  // Gezeichnet wie in der Tafelbild-App: Bearbeiten dort, hier Überarbeiten, Neu erstellen, Bilder aktualisieren
  const verknuepft = active?.bild?.tafelbildId
  if (verknuepft)
    return (
      <Stack gap="xs" align="center">
        <Group gap="xs" w="297mm" maw="100%">
          {boards.length > 1 && (
            <SegmentedControl
              size="xs"
              value={activeFormat}
              onChange={(v) => setActiveFormat(v as BoardFormat)}
              // Gezeichnete Tafeln: Bezeichnung der Tafelbild-App (Flipchart, Heft hochkant …), nicht die alten Flächen
              data={boards.map((b) => ({ value: b.format ?? 'mitteltafel', label: b.bild ? formatInfo(b.bild.format as FormatId).kurz : boardFormatInfo(b.format).label }))}
              data-tafelbild-formate
            />
          )}
          <Button size="xs" leftSection={<IconExternalLink size={14} />} onClick={() => void openDocument('tafelbild', verknuepft)} data-tafelbild-app>
            In der Tafelbild-App bearbeiten
          </Button>
          <Tooltip label="Nach Änderungen in der Tafelbild-App die Bilder hier neu holen">
            <Button size="xs" variant="light" leftSection={<IconRefresh size={14} />} loading={busy} onClick={() => void aktualisieren(verknuepft)}>
              Bilder aktualisieren
            </Button>
          </Tooltip>
          <Popover opened={reviseOpen} onChange={setReviseOpen} width={340} position="bottom-start" withArrow shadow="md" trapFocus>
            <Popover.Target>
              <Button size="xs" variant="light" leftSection={<IconSparkles size={14} />} loading={busy} onClick={() => setReviseOpen((o) => !o)}>
                Mit KI überarbeiten
              </Button>
            </Popover.Target>
            <Popover.Dropdown>
              <Stack gap="xs">
                <Textarea
                  placeholder="Was soll geändert werden? z. B. „als Zeitleiste“, „weniger Text“, „Ursache → Wirkung mit Pfeilen“"
                  autosize
                  minRows={2}
                  value={instruction}
                  onChange={(e) => setInstruction(e.currentTarget.value)}
                  data-autofocus
                />
                <Button
                  size="xs"
                  disabled={!instruction.trim()}
                  onClick={() => {
                    setReviseOpen(false)
                    void appWeg(instruction.trim(), 'ueberarbeiten').then(() => setInstruction(''))
                  }}
                >
                  Überarbeiten
                </Button>
              </Stack>
            </Popover.Dropdown>
          </Popover>
          <Button size="xs" variant="default" loading={busy} onClick={() => void appWeg('', 'neu')} data-tafelbild-neu>
            Neu erstellen
          </Button>
          <Tooltip label="Tafelbild vom Arbeitsblatt entfernen (in „Meine Tafelbilder“ bleibt es)">
            <ActionIcon
              variant="subtle"
              color="red"
              onClick={() =>
                update((d) => {
                  d.boards = []
                  d.board = null
                })
              }
              aria-label="Tafelbild entfernen"
            >
              <IconTrash size={16} />
            </ActionIcon>
          </Tooltip>
          <Text size="xs" c="dimmed" style={{ flex: 1, textAlign: 'right' }}>
            {stand || 'Ablauf unten anklicken zum Bearbeiten'}
          </Text>
        </Group>
        <div className="ws-editor-pages">
          <BoardPage
            board={active}
            meta={ws.meta}
            accent={druckAkzent(ws)}
            fontFamily={ws.design.page.fontFamily}
            onChange={(fn) => update((d) => setActive(d, fn))}
          />
        </div>
      </Stack>
    )

  /*
   * Stichpunkt-Tafelbild aus dem alten Weg (01.12.2026, Befund Erdkunde „Gradnetz": alle Flächen sahen aus wie die
   * Klapptafel). Es wird beim Öffnen ohne KI wie in der Tafelbild-App gesetzt; die alten Erzeugungsknöpfe (Neu erstellen,
   * Format-Auswahl, Überarbeiten) gibt es nicht mehr – sie erzeugten wieder die drei Felder der Klapptafel.
   */
  return (
    <Stack gap="xs" align="center">
      <Alert color="blue" w="297mm" maw="100%" p="xs" title="Tafelbild im alten Format" data-tafelbild-alt>
        <Stack gap={6}>
          <Text size="xs">
            Dieses Tafelbild stammt aus einer älteren Fassung und steht nur als Stichpunkte in den Feldern der Klapptafel. Es wird gerade wie in der
            Tafelbild-App gesetzt – für Klapptafel, Whiteboard, Flipchart und Heft.
          </Text>
          <Group gap="xs">
            <Button size="xs" leftSection={<IconChalkboard size={14} />} loading={busy} onClick={() => void umsetzen()} data-tafelbild-umsetzen>
              Wie in der Tafelbild-App setzen (ohne KI)
            </Button>
            <Button size="xs" variant="light" leftSection={<IconSparkles size={14} />} loading={busy} onClick={() => void appWeg('', 'neu')} data-tafelbild-wie-app>
              Mit KI neu erstellen
            </Button>
            {stand && (
              <Text size="xs" c="dimmed">
                {stand}
              </Text>
            )}
          </Group>
        </Stack>
      </Alert>
      <div className="ws-editor-pages">
        <BoardPage board={active} meta={ws.meta} accent={druckAkzent(ws)} fontFamily={ws.design.page.fontFamily} />
      </div>
    </Stack>
  )
}
