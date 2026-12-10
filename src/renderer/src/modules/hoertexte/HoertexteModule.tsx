/**
 * Hörtexte (10.12.2026, Wunsch der Lehrkraft; abgestimmt): alle Hörverstehenstexte aus Arbeitsblättern,
 * Klassenarbeiten und Lernzielkontrollen an einer Stelle – anhören, bearbeiten und neu vertonen, QR-Code, Abrufe,
 * ins Material springen, Aufnahme löschen (30 Tage Papierkorb) und wiederherstellen.
 *
 * Regeln (shared/hoertextBestand.ts): Jedes Material hat seine eigene Kopie; „Löschen" nimmt nur die Aufnahme weg –
 * Skript und Aufgaben bleiben, der QR-Code spielt die Aufnahme 30 Tage weiter.
 */
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Center,
  Container,
  Group,
  Image,
  List,
  Loader,
  Menu,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import {
  IconDots,
  IconExternalLink,
  IconPencil,
  IconPlayerPlay,
  IconPlayerStop,
  IconQrcode,
  IconRestore,
  IconSearch,
  IconTrash
} from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  HOERTEXT_ART_NAME,
  hoertextKennung,
  nutzungenJeDatei,
  passtHoertext,
  type HoertextArt,
  type HoertextEintrag
} from '@shared/hoertextBestand'
import { AppKopf } from '../../shared/components/AppKopf'
import { dokumentOeffnenWennBereit } from '../../shared/navigation'
import { aufServer } from '../../shared/plattform'
import { notifyError, notifySuccess } from '../../shared/util'
import { qrDataUrl } from '../arbeitsblatt/render/qr'
import { holen } from '../onlinetest/serverApi'
import { aufnahmeLoeschen, aufnahmeWiederherstellen } from './ablage'
import { HoertextBearbeiten } from './HoertextBearbeiten'
import { NeuerHoertextKnopf } from './NeuerHoertext'

const ART_FARBE: Record<HoertextArt, string> = { arbeitsblatt: 'indigo', klassenarbeit: 'grape', lernzielkontrolle: 'blue' }

type Status = 'alle' | 'vertont' | 'ohne' | 'veraltet' | 'korb'

const dauer = (s: number): string => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '–')
const datum = (iso: string): string => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '')

function statusVon(e: HoertextEintrag): Exclude<Status, 'alle'> {
  if (e.imKorb) return 'korb'
  if (!e.datei) return 'ohne'
  return e.aufnahmePasst ? 'vertont' : 'veraltet'
}

function StatusBadge({ e }: { e: HoertextEintrag }): React.JSX.Element {
  const s = statusVon(e)
  if (s === 'korb')
    return (
      <Tooltip label={`Gelöscht am ${datum(e.imKorb!.geloescht)} – wiederherstellbar bis ${datum(e.imKorb!.bis)}`}>
        <Badge color="red" variant="light">
          Papierkorb
        </Badge>
      </Tooltip>
    )
  if (s === 'ohne')
    return (
      <Badge color="gray" variant="light">
        Nicht vertont
      </Badge>
    )
  if (s === 'veraltet')
    return (
      <Tooltip label="Das Skript wurde nach dem Vertonen geändert – die Aufnahme passt nicht mehr.">
        <Badge color="orange" variant="light">
          Skript geändert
        </Badge>
      </Tooltip>
    )
  return (
    <Badge color="teal" variant="light">
      Vertont
    </Badge>
  )
}

export default function HoertexteModule({ active }: { active: boolean }): React.JSX.Element {
  const [liste, setListe] = useState<HoertextEintrag[] | null>(null)
  const [abrufe, setAbrufe] = useState<Record<string, number>>({})
  const [suche, setSuche] = useState('')
  const [art, setArt] = useState<'alle' | HoertextArt>('alle')
  const [fach, setFach] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('alle')
  const [spielt, setSpielt] = useState('')
  const [bearbeiten, setBearbeiten] = useState<HoertextEintrag | null>(null)
  const [qr, setQr] = useState<HoertextEintrag | null>(null)
  const [loeschen, setLoeschen] = useState<HoertextEintrag | null>(null)
  const [arbeitet, setArbeitet] = useState(false)
  const ton = useRef<HTMLAudioElement | null>(null)

  const laden = useCallback(async (): Promise<void> => {
    try {
      setListe(await window.api.hoertexte.liste())
    } catch (e) {
      notifyError(e, 'Die Hörtexte ließen sich nicht laden')
      setListe([])
    }
    if (aufServer()) setAbrufe(await holen<Record<string, number>>('/server/hoertext/abrufe').catch(() => ({})))
  }, [])

  useEffect(() => {
    if (active) void laden()
    else stopp()
  }, [active, laden])
  useEffect(() => () => stopp(), [])

  function stopp(): void {
    ton.current?.pause()
    ton.current = null
    setSpielt('')
  }

  const abspielen = async (e: HoertextEintrag): Promise<void> => {
    if (spielt === e.schluessel) return stopp()
    stopp()
    try {
      const url = await window.api.audio.read(e.datei)
      if (!url) throw new Error('Die Aufnahme liegt nicht auf diesem Gerät.')
      const a = new Audio(url)
      a.onended = () => setSpielt('')
      ton.current = a
      setSpielt(e.schluessel)
      await a.play()
    } catch (err) {
      setSpielt('')
      notifyError(err, 'Abspielen nicht möglich')
    }
  }

  const nutzungen = useMemo(() => nutzungenJeDatei(liste ?? []), [liste])
  const faecher = useMemo(() => [...new Set((liste ?? []).map((e) => e.fach).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')), [liste])
  const sichtbar = useMemo(
    () =>
      (liste ?? []).filter(
        (e) =>
          (art === 'alle' || e.art === art) &&
          (!fach || e.fach === fach) &&
          (status === 'alle' || statusVon(e) === status) &&
          (!suche.trim() || passtHoertext(e, suche))
      ),
    [liste, art, fach, status, suche]
  )

  const loeschenAusfuehren = async (): Promise<void> => {
    if (!loeschen?.datei) return
    setArbeitet(true)
    stopp()
    try {
      const n = await aufnahmeLoeschen(loeschen.datei)
      notifySuccess(`Aufnahme im Papierkorb (${n === 1 ? 'ein Material' : `${n} Materialien`}) – 30 Tage wiederherstellbar.`)
      setLoeschen(null)
      await laden()
    } catch (e) {
      notifyError(e, 'Die Aufnahme ließ sich nicht löschen')
    } finally {
      setArbeitet(false)
    }
  }

  const wiederherstellen = async (e: HoertextEintrag): Promise<void> => {
    if (!e.imKorb) return
    try {
      const ok = await aufnahmeWiederherstellen(e.imKorb.datei)
      if (ok) notifySuccess('Aufnahme wiederhergestellt.')
      else notifyError(new Error('Die Aufnahme ist nicht mehr im Papierkorb (endgültig gelöscht).'))
      await laden()
    } catch (err) {
      notifyError(err, 'Wiederherstellen nicht möglich')
    }
  }

  const loeschenNutzung = loeschen?.datei ? (nutzungen.get(loeschen.datei) ?? [loeschen]) : []

  return (
    <Container size="xl" py="lg" data-hoertexte>
      <AppKopf
        suche={false}
        beschreibung="Alle Hörtexte aus Arbeitsblättern, Klassenarbeiten und Lernzielkontrollen: anhören, Skript und Stimmen bearbeiten, neu vertonen, QR-Code und Transkript für Lernende."
        links={
          <SegmentedControl
            value={art}
            onChange={(v) => setArt(v as typeof art)}
            data={[
              { value: 'alle', label: 'Alle' },
              { value: 'arbeitsblatt', label: 'Arbeitsblätter' },
              { value: 'klassenarbeit', label: 'Klassenarbeiten' },
              { value: 'lernzielkontrolle', label: 'Lernzielkontrollen' }
            ]}
          />
        }
        rechts={
          <>
            <NeuerHoertextKnopf />
            <Select
              placeholder="Alle Fächer"
              data={faecher}
              value={fach}
              onChange={setFach}
              clearable
              w={170}
              data-hoertext-fach
              comboboxProps={{ withinPortal: true }}
            />
            <Select
              value={status}
              onChange={(v) => setStatus((v as Status) ?? 'alle')}
              data={[
                { value: 'alle', label: 'Jeder Stand' },
                { value: 'vertont', label: 'Vertont' },
                { value: 'ohne', label: 'Nicht vertont' },
                { value: 'veraltet', label: 'Skript geändert' },
                { value: 'korb', label: 'Papierkorb' }
              ]}
              w={160}
              data-hoertext-status
            />
            <TextInput
              leftSection={<IconSearch size={14} />}
              placeholder="Titel, Skript, Material …"
              value={suche}
              onChange={(e) => setSuche(e.currentTarget.value)}
              w={240}
              data-hoertext-suche
            />
          </>
        }
      />

      {!liste ? (
        <Center h="50vh">
          <Loader />
        </Center>
      ) : !liste.length ? (
        <Alert color="gray" mt="md">
          Noch keine Hörtexte. Sie entstehen in Arbeitsblättern, Klassenarbeiten und Lernzielkontrollen mit dem Schwerpunkt Hörverstehen – und
          erscheinen dann hier.
        </Alert>
      ) : (
        <>
          <Text size="sm" c="dimmed" mt="sm" mb="xs" data-hoertext-anzahl={sichtbar.length}>
            {sichtbar.length === liste.length ? `${liste.length} Hörtexte` : `${sichtbar.length} von ${liste.length} Hörtexten`}
          </Text>
          <Table striped highlightOnHover verticalSpacing="xs" data-hoertext-tabelle>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={44} />
                <Table.Th>Hörtext</Table.Th>
                <Table.Th>Material</Table.Th>
                <Table.Th>Fach</Table.Th>
                <Table.Th>Dauer</Table.Th>
                <Table.Th>Stand</Table.Th>
                {aufServer() && <Table.Th>Abrufe</Table.Th>}
                <Table.Th w={90} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sichtbar.map((e) => {
                const kennung = hoertextKennung(e.url)
                const geteilt = e.datei ? (nutzungen.get(e.datei)?.length ?? 1) : 1
                return (
                  <Table.Tr key={e.schluessel} data-hoertext-zeile={e.schluessel}>
                    <Table.Td>
                      <ActionIcon
                        variant={spielt === e.schluessel ? 'filled' : 'light'}
                        radius="xl"
                        disabled={!e.datei}
                        onClick={() => void abspielen(e)}
                        aria-label={spielt === e.schluessel ? 'Anhalten' : 'Abspielen'}
                        data-hoertext-abspielen
                      >
                        {spielt === e.schluessel ? <IconPlayerStop size={16} /> : <IconPlayerPlay size={16} />}
                      </ActionIcon>
                    </Table.Td>
                    <Table.Td>
                      <Text fw={600} size="sm">
                        {e.titel}
                      </Text>
                      <Group gap={6}>
                        {e.textSorte && (
                          <Text size="xs" c="dimmed">
                            {e.textSorte}
                          </Text>
                        )}
                        {e.sprecher.length > 0 && (
                          <Text size="xs" c="dimmed">
                            · {e.sprecher.length === 1 ? e.sprecher[0] : `${e.sprecher.length} Sprecher`}
                          </Text>
                        )}
                        {e.herkunft === 'archiv' ? (
                          <Badge size="xs" variant="outline" color="gray">
                            {e.fremd ? 'Verlagstranskript' : 'Original'}
                          </Badge>
                        ) : (
                          <Badge size="xs" variant="outline" color="violet">
                            KI
                          </Badge>
                        )}
                        {geteilt > 1 && (
                          <Tooltip label="Kopierte Materialien spielen dieselbe Aufnahme">
                            <Badge size="xs" variant="outline" color="orange">
                              in {geteilt} Materialien
                            </Badge>
                          </Tooltip>
                        )}
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      <Badge size="xs" color={ART_FARBE[e.art]} variant="light" mb={2}>
                        {HOERTEXT_ART_NAME[e.art]}
                      </Badge>
                      <Text size="sm" lineClamp={1}>
                        {e.docName}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{e.fach || '–'}</Text>
                      <Text size="xs" c="dimmed">
                        {[e.jahrgang ? `Kl. ${e.jahrgang}` : '', e.niveau].filter(Boolean).join(' · ')}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{dauer(e.sekunden)}</Text>
                      {e.durchgaenge > 0 && (
                        <Text size="xs" c="dimmed">
                          {e.durchgaenge}× hören
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <StatusBadge e={e} />
                    </Table.Td>
                    {aufServer() && (
                      <Table.Td>
                        <Text size="sm">{kennung ? (abrufe[kennung] ?? 0) : '–'}</Text>
                      </Table.Td>
                    )}
                    <Table.Td>
                      <Group gap={4} wrap="nowrap">
                        <Tooltip label="Bearbeiten">
                          <ActionIcon variant="subtle" onClick={() => (stopp(), setBearbeiten(e))} data-hoertext-bearbeiten-knopf>
                            <IconPencil size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Menu position="bottom-end" withinPortal>
                          <Menu.Target>
                            <ActionIcon variant="subtle" aria-label="Weitere Aktionen" data-hoertext-mehr>
                              <IconDots size={16} />
                            </ActionIcon>
                          </Menu.Target>
                          <Menu.Dropdown>
                            <Menu.Item leftSection={<IconExternalLink size={14} />} onClick={() => void dokumentOeffnenWennBereit(e.art, e.docId)}>
                              Im Material öffnen
                            </Menu.Item>
                            <Menu.Item leftSection={<IconQrcode size={14} />} disabled={!e.url} onClick={() => setQr(e)}>
                              QR-Code zeigen
                            </Menu.Item>
                            {e.imKorb ? (
                              <Menu.Item leftSection={<IconRestore size={14} />} onClick={() => void wiederherstellen(e)} data-hoertext-wiederherstellen>
                                Aufnahme wiederherstellen
                              </Menu.Item>
                            ) : (
                              <Menu.Item
                                color="red"
                                leftSection={<IconTrash size={14} />}
                                disabled={!e.datei}
                                onClick={() => setLoeschen(e)}
                                data-hoertext-loeschen
                              >
                                Aufnahme löschen …
                              </Menu.Item>
                            )}
                          </Menu.Dropdown>
                        </Menu>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        </>
      )}

      {bearbeiten && <HoertextBearbeiten eintrag={bearbeiten} onClose={() => setBearbeiten(null)} onGespeichert={() => void laden()} />}

      <Modal opened={Boolean(qr)} onClose={() => setQr(null)} title={qr ? `QR-Code – ${qr.titel}` : ''} size="sm">
        {qr && (
          <Stack align="center">
            <Image src={qrDataUrl(qr.url, 50)} w={220} h={220} alt="QR-Code des Hörtexts" />
            <Text size="xs" c="dimmed" ta="center" style={{ wordBreak: 'break-all' }}>
              {qr.url}
            </Text>
          </Stack>
        )}
      </Modal>

      <Modal opened={Boolean(loeschen)} onClose={() => setLoeschen(null)} title="Aufnahme löschen?" data-hoertext-loeschen-dialog>
        {loeschen && (
          <Stack gap="sm">
            <Text size="sm">
              Die Aufnahme „{loeschen.titel}" kommt in den Papierkorb und ist <b>30 Tage</b> wiederherstellbar. Skript und Aufgaben bleiben im Material
              – der Hörtext lässt sich später neu vertonen.
            </Text>
            {loeschenNutzung.length > 1 && (
              <Alert color="orange" variant="light" p="xs" data-hoertext-mehrfach={loeschenNutzung.length}>
                <Text size="sm" fw={600}>
                  Diese Aufnahme wird in {loeschenNutzung.length} Materialien verwendet:
                </Text>
                <List size="sm">
                  {loeschenNutzung.map((n) => (
                    <List.Item key={n.schluessel}>
                      {HOERTEXT_ART_NAME[n.art]} „{n.docName}"
                    </List.Item>
                  ))}
                </List>
                <Text size="sm">Sie fehlt danach in allen.</Text>
              </Alert>
            )}
            {loeschen.url && (
              <Text size="sm" c="dimmed">
                Gedruckte QR-Codes spielen die Aufnahme noch 30 Tage ab, danach zeigen sie „nicht mehr verfügbar".
              </Text>
            )}
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setLoeschen(null)}>
                Abbrechen
              </Button>
              <Button color="red" loading={arbeitet} onClick={() => void loeschenAusfuehren()} data-hoertext-loeschen-bestaetigen>
                In den Papierkorb
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Container>
  )
}
