import { ActionIcon, Alert, MultiSelect, SegmentedControl, Button, Card, Group, Popover, Select, Stack, Text, Textarea, Title, Tooltip } from '@mantine/core'
import { formatInfo, type FormatId } from '../../tafelbild/formate'
import { AUFTRAEGE_STATT_FRAGEN } from '../generation/board'
import { IconChalkboard, IconExternalLink, IconRefresh, IconSparkles, IconTrash } from '@tabler/icons-react'
import { openDocument } from '../../../shared/navigation'
import { tafelbildAktualisieren, tafelbildFuerBlatt, verknuepftesTafelbild } from '../generation/tafelbildApp'
import { useState } from 'react'
import { notifyError } from '../../../shared/util'
import type { LearnerProfile } from '../didactics/profile'
import { BOARD_LAYOUTS, generateBoard } from '../generation/board'
import type { BoardLayout, Worksheet } from '../model/types'
import { BoardPage } from '../render/BoardView'
import { aiCall, useArbeitsblatt } from '../store'
import { BOARD_FORMATS, boardFormatInfo, boardList, checkBoard } from '../didactics/boardDesign'
import type { BoardFormat } from '../didactics/boardDesign'
import type { BoardPlan } from '../model/types'
import { druckAkzent } from '../../../shared/fachfarben'

/**
 * Reiter „Tafelbild“ im Editor: erstellen, bearbeiten, mit KI überarbeiten.
 * Seit 28.11.2026 entsteht das Tafelbild wie in der Tafelbild-App (generation/tafelbildApp.ts) – Klapptafel und Heftbild
 * als gezeichnete Tafeln, das Tafelbild liegt zusätzlich in „Meine Tafelbilder" und wird dort bearbeitet. Ältere
 * Tafelbilder in Stichpunkten bleiben hier bearbeitbar.
 */

export function BoardPanel({ ws, profile }: { ws: Worksheet; profile: LearnerProfile }): React.JSX.Element {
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

  /** Erzeugt das Tafelbild für eine Fläche und legt es an ihrer Stelle ab. */
  const run = async (text: string, keepExisting: boolean, format: BoardFormat = activeFormat): Promise<void> => {
    setBusy(true)
    try {
      const base = keepExisting ? ws : { ...ws, board: null, boards: boards.filter((b) => (b.format ?? 'mitteltafel') !== format) }
      const board = await generateBoard(base, profile, aiCall, text, format)
      update((d) => {
        const list = boardList(d).filter((b) => (b.format ?? 'mitteltafel') !== format)
        d.boards = [...list, board].sort((a, b) => boardFormatInfo(a.format).ratio - boardFormatInfo(b.format).ratio)
        // Das erste Tafelbild bleibt zusätzlich im alten Feld: Export und ältere Dateien lesen es dort
        d.board = d.boards[0]
      })
      setActiveFormat(format)
    } catch (e) {
      notifyError(e, 'Tafelbild konnte nicht erstellt werden')
    } finally {
      setBusy(false)
    }
  }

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
          <Button size="xs" variant="default" loading={busy} onClick={() => void appWeg('', 'neu')}>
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

  return (
    <Stack gap="xs" align="center">
      <Group gap="xs" w="297mm" maw="100%">
        <Button size="xs" leftSection={<IconChalkboard size={14} />} loading={busy} onClick={() => void appWeg('', 'neu')} data-tafelbild-wie-app>
          Wie in der Tafelbild-App neu erstellen
        </Button>
        <Select
          size="xs"
          w={230}
          data={BOARD_LAYOUTS}
          value={active.layout}
          allowDeselect={false}
          onChange={(v) => v && update((d) => setActive(d, (b) => (b.layout = v as BoardLayout)))}
        />
        <MultiSelect
          size="xs"
          w={320}
          title="Für welche Flächen? Jede bekommt ein eigenes Tafelbild."
          placeholder="Tafelformat"
          data={BOARD_FORMATS.map((f) => ({ value: f.value, label: f.label }))}
          value={boards.map((b) => b.format ?? 'mitteltafel')}
          onChange={(v) => {
            const wanted = (v.length ? v : ['mitteltafel']) as BoardFormat[]
            // Abgewählte Flächen fallen weg; neu gewählte werden gleich erzeugt
            update((d) => {
              d.boards = boardList(d).filter((b) => wanted.includes(b.format ?? 'mitteltafel'))
              d.board = d.boards[0] ?? null
            })
            const fehlend = wanted.filter((f) => !boards.some((b) => (b.format ?? 'mitteltafel') === f))
            if (fehlend[0]) void run('', true, fehlend[0])
            else if (!wanted.includes(activeFormat)) setActiveFormat(wanted[0])
          }}
        />
        {/*
         * Bestehende Tafelbilder mit Fragen als Impulsen (vor 27.09.2026) auf einen Klick in
         * Arbeitsaufträge mit Operator umformulieren – neue Tafelbilder entstehen so von selbst.
         */}
        {active &&
          active.steps.some((st) => /^\s*(was|wer|wie|welche|welcher|welches|wo|wann|warum|wozu|woran|wofür|inwiefern)(?![a-zäöüß])/i.test(st.impulse)) && (
            <Button size="xs" variant="light" loading={busy} onClick={() => void run(AUFTRAEGE_STATT_FRAGEN, true)}>
              Impulse als Aufträge formulieren
            </Button>
          )}
        <Popover opened={reviseOpen} onChange={setReviseOpen} width={340} position="bottom-start" withArrow shadow="md" trapFocus>
          <Popover.Target>
            <Button size="xs" variant="light" leftSection={<IconSparkles size={14} />} loading={busy} onClick={() => setReviseOpen((o) => !o)}>
              Mit KI überarbeiten
            </Button>
          </Popover.Target>
          <Popover.Dropdown>
            <Stack gap="xs">
              <Textarea
                placeholder="Was soll geändert werden? z. B. „weniger Stichpunkte“, „Ursache → Wirkung darstellen“"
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
                  void run(instruction.trim(), true).then(() => setInstruction(''))
                }}
              >
                Überarbeiten
              </Button>
            </Stack>
          </Popover.Dropdown>
        </Popover>
        <Button size="xs" variant="default" loading={busy} onClick={() => run('', false)}>
          Neu erstellen
        </Button>
        <Tooltip label="Tafelbild entfernen">
          <ActionIcon
            variant="subtle"
            color="red"
            onClick={() =>
              update((d) => {
                d.boards = boardList(d).filter((b) => (b.format ?? 'mitteltafel') !== activeFormat)
                d.board = d.boards[0] ?? null
              })
            }
            aria-label="Tafelbild entfernen"
          >
            <IconTrash size={16} />
          </ActionIcon>
        </Tooltip>
        <Text size="xs" c="dimmed" style={{ flex: 1, textAlign: 'right' }}>
          Texte anklicken zum Bearbeiten · Strg+Z macht KI-Änderungen rückgängig
        </Text>
      </Group>
      {(() => {
        // Passt das Tafelbild überhaupt an eine Tafel? Die Grenzen kommen aus der Schriftgröße.
        const notes = checkBoard(active)
        if (!notes.length) return null
        return (
          <Alert color="orange" w="297mm" maw="100%" p="xs" title="Hinweise zur Tafelfläche">
            <Stack gap={2}>
              {notes.map((n, i) => (
                <Text size="xs" key={i}>
                  {n}
                </Text>
              ))}
            </Stack>
          </Alert>
        )
      })()}
      {boards.length > 1 && (
        <SegmentedControl
          size="xs"
          value={activeFormat}
          onChange={(v) => setActiveFormat(v as BoardFormat)}
          data={boards.map((b) => ({ value: b.format ?? 'mitteltafel', label: boardFormatInfo(b.format).label }))}
        />
      )}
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
}
