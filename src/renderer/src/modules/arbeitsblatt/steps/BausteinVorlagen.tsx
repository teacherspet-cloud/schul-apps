import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  Popover,
  ScrollArea,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconBookmark, IconRefresh, IconSearch, IconShare, IconStar, IconStarFilled, IconTrash } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { fachVon } from '@shared/faecher'
import { vorlagenFiltern, type BausteinVorlage, type FachBaustein, type VorlagenProgramm } from '@shared/bausteinVorlagen'
import { notifyError, notifySuccess } from '../../../shared/util'
import { imNetz } from '../../../shared/netzZugang'
import { holen, senden } from '../../onlinetest/serverApi'
import { BLOCK_LABELS, dupliziereBaustein } from '../model/factory'
import type { Worksheet, WsBlock } from '../model/types'
import { BlattVorschau } from '../render/BlattVorschau'
import type { EinfuegeStelleWahl } from './EigenerBausteinDialog'

/**
 * „Meine Bausteine" und „Fachschaft" (14.12.2026, „Eigener Baustein mit KI …" Etappe 3; shared/bausteinVorlagen.ts).
 * Speichern aus dem KI-Fenster und dem Einfüge-Baustein; Verwenden über „⋯ › Darüber/Darunter einfügen › Aus meinen Bausteinen …":
 * „So einfügen" (fertiger Inhalt, kostenlos) oder „Für dieses Blatt neu erzeugen" (KI nach demselben Wunsch).
 */
const neueId = (): string => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/** Kopie mit frischen Kennungen – auch die Felder gestalteter Bausteine und Einzelbilder */
export function alsKopie(bausteine: unknown[]): WsBlock[] {
  return (bausteine as WsBlock[]).map((b) => {
    const k = dupliziereBaustein(b)
    if (k.type === 'gestaltet') k.felder = k.felder.map((f) => ({ ...f, id: neueId() }))
    if (k.type === 'image' && k.items) k.items = k.items.map((it) => ({ ...it, id: neueId() }))
    return k
  })
}

interface VorlageAngaben {
  bausteine: WsBlock[]
  wunsch: string
  ws: Worksheet
  programm?: VorlagenProgramm
}

const vorschlagVon = (bausteine: WsBlock[], wunsch: string): string => {
  const b = bausteine.find((x) => 'title' in x && typeof x.title === 'string' && x.title.trim()) as { title?: string } | undefined
  return (b?.title || wunsch || BLOCK_LABELS[bausteine[0]?.type] || 'Baustein').replace(/\*/g, '').slice(0, 80)
}

/** Name, Fachschaft, Speichern – gemeinsam für den Knopf (Einfüge-Fenster) und das Fenster am Baustein */
function VorlageFormular({ bausteine, wunsch, ws, programm = 'arbeitsblatt', onFertig }: VorlageAngaben & { onFertig: () => void }): React.JSX.Element {
  const [titel, setTitel] = useState(() => vorschlagVon(bausteine, wunsch))
  const [teilen, setTeilen] = useState(false)
  const [laeuft, setLaeuft] = useState(false)
  const fach = fachVon(ws.meta.subjectId) ? ws.meta.subjectId : undefined
  const speichern = async (): Promise<void> => {
    setLaeuft(true)
    try {
      const jetzt = new Date().toISOString()
      const v: BausteinVorlage = {
        id: neueId(),
        titel: titel.trim() || vorschlagVon(bausteine, wunsch),
        wunsch,
        bausteine,
        fach,
        jahrgang: ws.meta.grade,
        programm,
        erstellt: jetzt,
        geaendert: jetzt
      }
      await window.api.bausteine.speichern(v)
      if (teilen && fach) await senden('/server/fach-bausteine/teilen', { vorlage: v })
      notifySuccess(teilen && fach ? 'In „Meine Bausteine" gespeichert und mit der Fachschaft geteilt.' : 'In „Meine Bausteine" gespeichert.')
      onFertig()
    } catch (e) {
      notifyError(e, 'Nicht gespeichert')
    } finally {
      setLaeuft(false)
    }
  }
  return (
    <Stack gap="xs">
      <TextInput size="xs" label="Name der Vorlage" value={titel} onChange={(e) => setTitel(e.currentTarget.value)} data-vorlage-titel />
      {imNetz() && fach && (
        <Checkbox
          size="xs"
          label={`Auch mit der Fachschaft ${fachVon(fach)?.label ?? ''} teilen (mit Namen)`}
          checked={teilen}
          onChange={(e) => setTeilen(e.currentTarget.checked)}
          data-vorlage-teilen
        />
      )}
      <Text size="xs" c="dimmed">
        {wunsch
          ? `${bausteine.length} Baustein${bausteine.length === 1 ? '' : 'e'} samt Wunsch – später „So einfügen“ oder für ein anderes Blatt neu erzeugen.`
          : `${bausteine.length} Baustein${bausteine.length === 1 ? '' : 'e'} – später „So einfügen“.`}
      </Text>
      <Button size="xs" loading={laeuft} onClick={() => void speichern()} data-vorlage-ok>
        Speichern
      </Button>
    </Stack>
  )
}

export function VorlageSpeichernKnopf(p: VorlageAngaben): React.JSX.Element {
  const [offen, setOffen] = useState(false)
  return (
    <Popover opened={offen} onChange={setOffen} position="top" withArrow shadow="md" withinPortal={false}>
      <Popover.Target>
        <Button variant="subtle" leftSection={<IconBookmark size={16} />} onClick={() => setOffen((o) => !o)} data-vorlage-speichern>
          Als Vorlage speichern
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <div style={{ width: 300 }}>{offen && <VorlageFormular {...p} onFertig={() => setOffen(false)} />}</div>
      </Popover.Dropdown>
    </Popover>
  )
}

/** „Als Vorlage speichern …" im ⋯-Menü eines Bausteins (14.12.2026): mit allen Bausteinen, die zusammen entstanden sind */
export function VorlageSpeichernFenster({ angaben, onClose }: { angaben: VorlageAngaben | null; onClose: () => void }): React.JSX.Element {
  return (
    <Modal opened={Boolean(angaben)} onClose={onClose} size="sm" title={<Text fw={600}>Als Vorlage speichern</Text>} data-vorlage-fenster>
      {angaben && <VorlageFormular {...angaben} onFertig={onClose} />}
    </Modal>
  )
}

type Quelle = 'meine' | 'fach'

export function BausteinVorlagenDialog({
  opened,
  ws,
  stelle,
  onClose,
  onEinfuegen,
  onNeuErzeugen
}: {
  opened: boolean
  ws: Worksheet
  stelle: EinfuegeStelleWahl | null
  onClose: () => void
  onEinfuegen: (bloecke: WsBlock[], stelle: EinfuegeStelleWahl) => void
  /** „Für dieses Blatt neu erzeugen": öffnet das KI-Fenster mit Wunsch und Vorlage */
  onNeuErzeugen?: (vorlage: BausteinVorlage, stelle: EinfuegeStelleWahl) => void
}): React.JSX.Element {
  const [quelle, setQuelle] = useState<Quelle>('meine')
  const [meine, setMeine] = useState<BausteinVorlage[]>([])
  const [fach, setFach] = useState<FachBaustein[]>([])
  const [darf, setDarf] = useState(false)
  const [suche, setSuche] = useState('')
  const [nurFach, setNurFach] = useState(true)
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  const [laedt, setLaedt] = useState(false)
  const eigenesFach = fachVon(ws.meta.subjectId) ? ws.meta.subjectId : ''

  const laden = async (): Promise<void> => {
    setLaedt(true)
    try {
      setMeine(await window.api.bausteine.liste())
      if (imNetz() && eigenesFach) {
        const r = await holen<{ bausteine: FachBaustein[]; darf: boolean }>(`/server/fach-bausteine?fach=${encodeURIComponent(eigenesFach)}`)
        setFach(r.bausteine)
        setDarf(r.darf)
      }
    } catch (e) {
      notifyError(e, 'Bausteine nicht geladen')
    } finally {
      setLaedt(false)
    }
  }
  useEffect(() => {
    if (!opened) return
    setSuche('')
    setGewaehlt(null)
    void laden()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened])

  const liste: (BausteinVorlage | FachBaustein)[] = useMemo(
    () => vorlagenFiltern<BausteinVorlage | FachBaustein>(quelle === 'meine' ? meine : fach, suche, nurFach && quelle === 'meine' ? eigenesFach : undefined),
    [quelle, meine, fach, suche, nurFach, eigenesFach]
  )
  const auswahl = liste.find((v) => v.id === gewaehlt) ?? null
  const vorschau = useMemo(() => (auswahl ? { ...ws, sheets: [{ ...ws.sheets[0], blocks: auswahl.bausteine as WsBlock[] }] } : null), [auswahl, ws])

  const loeschen = async (v: BausteinVorlage | FachBaustein): Promise<void> => {
    if (!window.confirm(`„${v.titel}" ${quelle === 'fach' ? 'aus der Fachschaft entfernen' : 'löschen'}?`)) return
    try {
      if (quelle === 'meine') await window.api.bausteine.loeschen(v.id)
      else await senden('/server/fach-bausteine/entfernen', { id: v.id })
      setGewaehlt(null)
      await laden()
    } catch (e) {
      notifyError(e, 'Nicht entfernt')
    }
  }
  const teilen = async (v: BausteinVorlage): Promise<void> => {
    try {
      await senden('/server/fach-bausteine/teilen', { vorlage: { ...v, fach: v.fach || eigenesFach } })
      notifySuccess('Mit der Fachschaft geteilt.')
      await laden()
    } catch (e) {
      notifyError(e, 'Nicht geteilt')
    }
  }
  const uebernehmen = async (v: FachBaustein): Promise<void> => {
    try {
      const jetzt = new Date().toISOString()
      await window.api.bausteine.speichern({ ...v, id: neueId(), erstellt: jetzt, geaendert: jetzt })
      notifySuccess('In „Meine Bausteine" übernommen.')
      setMeine(await window.api.bausteine.liste())
    } catch (e) {
      notifyError(e, 'Nicht übernommen')
    }
  }
  const empfehlen = async (v: FachBaustein): Promise<void> => {
    try {
      await senden('/server/fach-bausteine/empfehlen', { id: v.id, an: !v.empfohlen })
      await laden()
    } catch (e) {
      notifyError(e, 'Nicht geändert')
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} size="xl" title={<Text fw={600}>Aus meinen Bausteinen einfügen</Text>} data-vorlagen-fenster>
      <Stack gap="sm">
        <Group justify="space-between" wrap="wrap" gap="xs">
          {imNetz() && eigenesFach ? (
            <SegmentedControl
              size="xs"
              value={quelle}
              onChange={(q) => (setQuelle(q as Quelle), setGewaehlt(null))}
              data={[
                { value: 'meine', label: `Meine (${meine.length})` },
                { value: 'fach', label: `Fachschaft ${fachVon(eigenesFach)?.label ?? ''} (${fach.length})` }
              ]}
              data-vorlagen-quelle
            />
          ) : (
            <Text size="sm" fw={600}>
              Meine Bausteine ({meine.length})
            </Text>
          )}
          <Group gap="xs">
            {quelle === 'meine' && eigenesFach && (
              <Switch size="xs" label={`nur ${fachVon(eigenesFach)?.label}`} checked={nurFach} onChange={(e) => setNurFach(e.currentTarget.checked)} />
            )}
            <TextInput
              size="xs"
              w={200}
              leftSection={<IconSearch size={14} />}
              placeholder="Suchen …"
              value={suche}
              onChange={(e) => setSuche(e.currentTarget.value)}
              data-vorlagen-suche
            />
          </Group>
        </Group>
        <Group align="flex-start" gap="sm" wrap="nowrap">
          <ScrollArea.Autosize mah="52vh" type="auto" style={{ flex: '0 0 42%' }}>
            <Stack gap={6} data-vorlagen-liste>
              {!liste.length && (
                <Text size="sm" c="dimmed" p="sm">
                  {laedt
                    ? 'Lädt …'
                    : quelle === 'meine'
                    ? 'Noch keine Vorlagen. Im Fenster „Eigener Baustein mit KI …" oder „Leerer Baustein zum Einfügen …" über „Als Vorlage speichern" anlegen.'
                    : 'Die Fachschaft hat noch keine Bausteine geteilt.'}
                </Text>
              )}
              {liste.map((v) => {
                const fb = quelle === 'fach' ? (v as FachBaustein) : null
                return (
                  <div
                    key={v.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setGewaehlt(v.id)}
                    onKeyDown={(e) => e.key === 'Enter' && setGewaehlt(v.id)}
                    data-vorlage-eintrag={v.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      cursor: 'pointer',
                      border: `1px solid ${gewaehlt === v.id ? 'var(--mantine-primary-color-filled)' : 'var(--mantine-color-default-border)'}`
                    }}
                  >
                    <Group justify="space-between" wrap="nowrap" gap={4}>
                      <Text size="sm" fw={600} lineClamp={1}>
                        {fb?.empfohlen && <IconStarFilled size={12} style={{ marginRight: 4, color: 'var(--mantine-color-yellow-6)' }} />}
                        {v.titel}
                      </Text>
                      {v.jahrgang && (
                        <Badge size="xs" variant="light">
                          Jg. {v.jahrgang}
                        </Badge>
                      )}
                    </Group>
                    {v.wunsch && (
                      <Text size="xs" c="dimmed" lineClamp={2}>
                        {v.wunsch}
                      </Text>
                    )}
                    <Text size="xs" c="dimmed">
                      {v.bausteine.length} Baustein{v.bausteine.length === 1 ? '' : 'e'}
                      {fb ? ` · von ${fb.von}` : v.fach && fachVon(v.fach) ? ` · ${fachVon(v.fach)?.label}` : ''}
                    </Text>
                  </div>
                )
              })}
            </Stack>
          </ScrollArea.Autosize>
          <Stack gap="xs" style={{ flex: 1, minWidth: 0 }}>
            {auswahl && vorschau ? (
              <>
                <ScrollArea.Autosize mah="40vh" type="auto" data-vorlagen-vorschau>
                  <BlattVorschau ws={vorschau} markiert={[]} nr={0} nurBausteine />
                </ScrollArea.Autosize>
                <Group justify="space-between" gap="xs">
                  <Group gap={4}>
                    {quelle === 'meine' && imNetz() && (auswahl.fach || eigenesFach) && (
                      <Tooltip label="Mit der Fachschaft teilen">
                        <ActionIcon variant="light" onClick={() => void teilen(auswahl)} data-vorlage-fach-teilen>
                          <IconShare size={16} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {quelle === 'fach' && (
                      <Button size="compact-sm" variant="subtle" onClick={() => void uebernehmen(auswahl as FachBaustein)} data-vorlage-uebernehmen>
                        In Meine Bausteine
                      </Button>
                    )}
                    {quelle === 'fach' && darf && (
                      <Tooltip label={(auswahl as FachBaustein).empfohlen ? 'Empfehlung zurücknehmen' : 'Für die Fachschaft empfehlen'}>
                        <ActionIcon variant="light" color="yellow" onClick={() => void empfehlen(auswahl as FachBaustein)} data-vorlage-empfehlen>
                          {(auswahl as FachBaustein).empfohlen ? <IconStarFilled size={16} /> : <IconStar size={16} />}
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {(quelle === 'meine' || darf || (auswahl as FachBaustein).eigene) && (
                      <Tooltip label={quelle === 'meine' ? 'Löschen' : 'Aus der Fachschaft entfernen'}>
                        <ActionIcon variant="light" color="red" onClick={() => void loeschen(auswahl)} data-vorlage-loeschen>
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Group>
                  <Group gap="xs">
                    {auswahl.wunsch && onNeuErzeugen && (
                      <Button
                        variant="light"
                        leftSection={<IconRefresh size={16} />}
                        onClick={() => stelle && (onNeuErzeugen(auswahl, stelle), onClose())}
                        data-vorlage-neu
                      >
                        Für dieses Blatt neu erzeugen
                      </Button>
                    )}
                    <Button
                      onClick={() => {
                        if (stelle) onEinfuegen(alsKopie(auswahl.bausteine), stelle)
                        onClose()
                      }}
                      data-vorlage-einfuegen
                    >
                      So einfügen
                    </Button>
                  </Group>
                </Group>
                {auswahl.wunsch && onNeuErzeugen && (
                  <Text size="xs" c="dimmed">
                    „So einfügen“ ist kostenlos. „Neu erzeugen“ baut mit der KI nach demselben Wunsch, passend zu Thema und Jahrgang dieses Blattes.
                  </Text>
                )}
              </>
            ) : (
              <Text size="sm" c="dimmed" p="md">
                Links eine Vorlage wählen – hier erscheint sie wie gedruckt.
              </Text>
            )}
          </Stack>
        </Group>
      </Stack>
    </Modal>
  )
}
