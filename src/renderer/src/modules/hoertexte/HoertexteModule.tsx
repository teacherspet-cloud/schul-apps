/**
 * Hörtexte (10.12.2026; neue Oberfläche 12.12.2026, abgestimmt): eigene Hörtexte (ohne Material, mit Fragen und Freigabe)
 * und alle Hörtexte aus Arbeitsblättern, Klassenarbeiten und Lernzielkontrollen an einer Stelle – als Kacheln oder Liste.
 * Bearbeitet wird im Schritt-Editor (HoertextEditor.tsx).
 *
 * Regeln (shared/hoertextBestand.ts): Jedes Material hat seine eigene Kopie; „Aufnahme löschen" nimmt dort nur die
 * Aufnahme weg – Skript und Aufgaben bleiben, der QR-Code spielt sie 30 Tage weiter. Eigene Hörtexte kommen als Ganzes
 * 30 Tage in den Papierkorb.
 */
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Center,
  Chip,
  Container,
  Group,
  Image,
  List,
  Loader,
  Menu,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import {
  IconBulb,
  IconDots,
  IconExternalLink,
  IconMicrophone,
  IconPencil,
  IconPlayerPlay,
  IconPlayerStop,
  IconPlus,
  IconQrcode,
  IconRestore,
  IconSearch,
  IconSparkles,
  IconTrash
} from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { HOERTEXT_ART_NAME, hoertextKennung, nutzungenJeDatei, passtHoertext, type HoertextArt, type HoertextEintrag } from '@shared/hoertextBestand'
import type { EigenerHoertext } from '@shared/hoertext'
import { fuerLernendeFrei, korbBis, LERNVIDEO_KORB_TAGE } from '@shared/lernvideo'
import { AppKopf } from '../../shared/components/AppKopf'
import { AnsichtWahl, MedienKachel, MedienRaster, StatusPunkt, useAnsicht, WellenBild } from '../../shared/components/MedienKachel'
import { WahlKachel } from '../../shared/components/WahlKachel'
import { dokumentOeffnenWennBereit } from '../../shared/navigation'
import { aufServer } from '../../shared/plattform'
import { notifyError, notifySuccess } from '../../shared/util'
import { hoerzeit } from '../../shared/verstehen/hoerzeit'
import type { AudioBlock } from '../arbeitsblatt/model/types'
import { qrDataUrl } from '../arbeitsblatt/render/qr'
import { speakerNames } from '../arbeitsblatt/steps/AudioPanel'
import { holen } from '../onlinetest/serverApi'
import { aufnahmeLoeschen, aufnahmeWiederherstellen } from './ablage'
import { HoertextEditor, neuerEigenerHoertext, type HoertextQuelle } from './HoertextEditor'

type Art = 'alle' | 'eigen' | HoertextArt
const ART_FARBE: Record<HoertextArt, string> = { arbeitsblatt: 'indigo', klassenarbeit: 'grape', lernzielkontrolle: 'blue' }
const FILTER: { wert: Art; text: string }[] = [
  { wert: 'alle', text: 'Alle' },
  { wert: 'eigen', text: 'Eigene' },
  { wert: 'arbeitsblatt', text: 'Arbeitsblätter' },
  { wert: 'klassenarbeit', text: 'Klassenarbeiten' },
  { wert: 'lernzielkontrolle', text: 'LZK' }
]

type Status = 'alle' | 'vertont' | 'ohne' | 'veraltet' | 'korb'

/** Ein Eintrag der Übersicht: Hörtext aus einem Material oder eigener Hörtext (dann mit `eigen`) */
interface Zeile {
  e: HoertextEintrag
  eigen?: EigenerHoertext
}

const dauer = (s: number): string => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '–')
const datum = (iso: string): string => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '')

/** Eigener Hörtext in der Form eines Listeneintrags (Suche, Stand, Abspielen) */
function eintragVon(h: EigenerHoertext): HoertextEintrag {
  const b = h.block as unknown as AudioBlock
  const zeit = hoerzeit(b)
  return {
    schluessel: `eigen:${h.id}`,
    art: 'arbeitsblatt',
    docId: h.id,
    docName: '',
    blockId: b.id,
    titel: h.titel,
    textSorte: b.textType,
    transkript: b.transcript,
    sprecher: speakerNames(b),
    durchgaenge: b.plays,
    sekunden: b.transcript.trim() || b.audio ? zeit.sekunden : 0,
    fach: h.ziel.fach,
    fachId: h.ziel.fachId,
    jahrgang: h.ziel.jahrgang,
    niveau: h.ziel.niveau ?? '',
    herkunft: b.origin === 'archiv' ? 'archiv' : 'ki',
    fremd: false,
    datei: b.audio?.fileName ?? '',
    url: b.url ?? '',
    imKorb: h.geloescht ? { datei: '', geloescht: h.geloescht, bis: korbBis(h.geloescht) } : null,
    aufnahmePasst: !zeit.veraltet,
    fassungen: 1,
    geaendert: h.geaendert
  }
}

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
        <Badge size="xs" color="red" variant="light">
          Papierkorb
        </Badge>
      </Tooltip>
    )
  if (s === 'ohne')
    return (
      <Badge size="xs" color="gray" variant="light">
        Nicht vertont
      </Badge>
    )
  if (s === 'veraltet')
    return (
      <Tooltip label="Das Skript wurde nach dem Vertonen geändert – die Aufnahme passt nicht mehr.">
        <Badge size="xs" color="orange" variant="light">
          Skript geändert
        </Badge>
      </Tooltip>
    )
  return (
    <Badge size="xs" color="teal" variant="light">
      Vertont
    </Badge>
  )
}

export default function HoertexteModule({ active }: { active: boolean }): React.JSX.Element {
  const [liste, setListe] = useState<Zeile[] | null>(null)
  const [abrufe, setAbrufe] = useState<Record<string, number>>({})
  const [suche, setSuche] = useState('')
  const [art, setArt] = useState<Art>('alle')
  const [fach, setFach] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('alle')
  const [spielt, setSpielt] = useState('')
  const [offen, setOffen] = useState<HoertextQuelle | null>(null)
  const [neuOffen, setNeuOffen] = useState(false)
  const [qr, setQr] = useState<HoertextEintrag | null>(null)
  const [loeschen, setLoeschen] = useState<Zeile | null>(null)
  const [arbeitet, setArbeitet] = useState(false)
  const [ansicht, setAnsicht] = useAnsicht('hoertexte')
  const ton = useRef<HTMLAudioElement | null>(null)

  const laden = useCallback(async (): Promise<void> => {
    try {
      const [material, eigene] = await Promise.all([window.api.hoertexte.liste(), window.api.hoertexte.eigene().catch(() => [] as EigenerHoertext[])])
      setListe([...eigene.map((h) => ({ e: eintragVon(h), eigen: h })), ...material.map((e) => ({ e }))])
    } catch (e) {
      notifyError(e, 'Die Hörtexte ließen sich nicht laden')
      setListe([])
    }
    if (aufServer()) setAbrufe(await holen<Record<string, number>>('/server/hoertext/abrufe').catch(() => ({})))
  }, [])

  useEffect(() => {
    if (active && !offen) void laden()
    else stopp()
  }, [active, offen, laden])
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

  const materialEintraege = useMemo(() => (liste ?? []).filter((z) => !z.eigen).map((z) => z.e), [liste])
  const nutzungen = useMemo(() => nutzungenJeDatei(materialEintraege), [materialEintraege])
  const faecher = useMemo(() => [...new Set((liste ?? []).map((z) => z.e.fach).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')), [liste])
  const sichtbar = useMemo(
    () =>
      (liste ?? []).filter(
        ({ e, eigen }) =>
          (art === 'alle' || (art === 'eigen' ? Boolean(eigen) : !eigen && e.art === art)) &&
          (!fach || e.fach === fach) &&
          (status === 'korb' ? statusVon(e) === 'korb' : !(eigen && eigen.geloescht) && (status === 'alle' || statusVon(e) === status)) &&
          (!suche.trim() || passtHoertext(e, suche))
      ),
    [liste, art, fach, status, suche]
  )

  // ---------------------------------------------------------------- Anlegen
  const neu = async (wie: 'ki' | 'mp3' | 'vorschlaege'): Promise<void> => {
    setNeuOffen(false)
    const h = neuerEigenerHoertext()
    if (wie === 'mp3') h.titel = 'Eigene Aufnahme'
    try {
      await window.api.hoertexte.eigenenSpeichern(h)
      setOffen({ eigen: h, start: wie === 'mp3' ? 'aufnahme' : 'plan', vorschlaege: wie === 'vorschlaege' })
    } catch (e) {
      notifyError(e, 'Hörtext nicht angelegt')
    }
  }
  /** Ein gerade angelegter, noch leerer Hörtext bleibt nicht in der Übersicht stehen */
  const zurueck = async (): Promise<void> => {
    const q = offen
    setOffen(null)
    if (!q || !('eigen' in q)) return
    const jetzt = await window.api.hoertexte.eigener(q.eigen.id).catch(() => null)
    const b = jetzt?.block
    if (jetzt && !jetzt.thema.trim() && !b?.transcript.trim() && !b?.audio?.fileName && ['Neuer Hörtext', 'Eigene Aufnahme'].includes(jetzt.titel))
      await window.api.hoertexte.eigenenKorb(jetzt.id, true).catch(() => undefined)
  }

  // ---------------------------------------------------------------- Löschen
  const loeschenAusfuehren = async (): Promise<void> => {
    if (!loeschen) return
    setArbeitet(true)
    stopp()
    try {
      if (loeschen.eigen) {
        await window.api.hoertexte.eigenenKorb(loeschen.eigen.id, true)
        notifySuccess(`In den Papierkorb gelegt – ${LERNVIDEO_KORB_TAGE} Tage wiederherstellbar.`)
      } else {
        const n = await aufnahmeLoeschen(loeschen.e.datei)
        notifySuccess(`Aufnahme im Papierkorb (${n === 1 ? 'ein Material' : `${n} Materialien`}) – 30 Tage wiederherstellbar.`)
      }
      setLoeschen(null)
      await laden()
    } catch (e) {
      notifyError(e, 'Nicht gelöscht')
    } finally {
      setArbeitet(false)
    }
  }

  const wiederherstellen = async ({ e, eigen }: Zeile): Promise<void> => {
    if (!e.imKorb) return
    try {
      if (eigen) {
        await window.api.hoertexte.eigenenKorb(eigen.id, false)
        notifySuccess('Wiederhergestellt.')
      } else {
        const ok = await aufnahmeWiederherstellen(e.imKorb.datei)
        if (ok) notifySuccess('Aufnahme wiederhergestellt.')
        else notifyError(new Error('Die Aufnahme ist nicht mehr im Papierkorb (endgültig gelöscht).'))
      }
      await laden()
    } catch (err) {
      notifyError(err, 'Wiederherstellen nicht möglich')
    }
  }

  const oeffnen = ({ e, eigen }: Zeile): void => {
    stopp()
    if (eigen) {
      if (!eigen.geloescht) setOffen({ eigen })
    } else setOffen({ eintrag: e })
  }

  if (offen) return <HoertextEditor quelle={offen} onZurueck={() => void zurueck()} />

  const loeschenNutzung = loeschen && !loeschen.eigen && loeschen.e.datei ? nutzungen.get(loeschen.e.datei) ?? [loeschen.e] : []

  const mehrMenue = (z: Zeile): React.ReactNode => {
    const { e, eigen } = z
    return (
      <Menu position="bottom-end" withinPortal>
        <Menu.Target>
          <ActionIcon variant="filled" color="dark" radius="xl" size="md" style={{ opacity: 0.85 }} aria-label="Weitere Aktionen" data-hoertext-mehr>
            <IconDots size={16} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          {!e.imKorb && (
            <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => oeffnen(z)} data-hoertext-bearbeiten-knopf>
              Öffnen
            </Menu.Item>
          )}
          <Menu.Item
            leftSection={spielt === e.schluessel ? <IconPlayerStop size={14} /> : <IconPlayerPlay size={14} />}
            disabled={!e.datei}
            onClick={() => void abspielen(e)}
            data-hoertext-abspielen
          >
            {spielt === e.schluessel ? 'Anhalten' : 'Anhören'}
          </Menu.Item>
          {!eigen && (
            <Menu.Item leftSection={<IconExternalLink size={14} />} onClick={() => void dokumentOeffnenWennBereit(e.art, e.docId)}>
              Im Material öffnen
            </Menu.Item>
          )}
          <Menu.Item leftSection={<IconQrcode size={14} />} disabled={!e.url} onClick={() => setQr(e)}>
            QR-Code zeigen
          </Menu.Item>
          <Menu.Divider />
          {e.imKorb ? (
            <Menu.Item leftSection={<IconRestore size={14} />} onClick={() => void wiederherstellen(z)} data-hoertext-wiederherstellen>
              {eigen ? 'Wiederherstellen' : 'Aufnahme wiederherstellen'}
            </Menu.Item>
          ) : (
            <Menu.Item color="red" leftSection={<IconTrash size={14} />} disabled={!eigen && !e.datei} onClick={() => setLoeschen(z)} data-hoertext-loeschen>
              {eigen ? 'Löschen …' : 'Aufnahme löschen …'}
            </Menu.Item>
          )}
        </Menu.Dropdown>
      </Menu>
    )
  }

  const plaketten = ({ e, eigen }: Zeile): React.ReactNode => {
    const kennung = hoertextKennung(e.url)
    return (
      <>
        <StatusBadge e={e} />
        {eigen && eigen.fragen.length > 0 && (
          <Badge size="xs" variant="light" color="orange">
            {eigen.fragen.length === 1 ? '1 Frage' : `${eigen.fragen.length} Fragen`}
          </Badge>
        )}
        {e.sprecher.length > 1 && (
          <Text size="xs" c="dimmed">
            {e.sprecher.length} Sprecher
          </Text>
        )}
        {aufServer() && kennung && (abrufe[kennung] ?? 0) > 0 && (
          <Text size="xs" c="dimmed">
            {abrufe[kennung]} Abrufe
          </Text>
        )}
      </>
    )
  }

  // Leer: nichts außer Gelöschtem – dann gleich die Wahl zum Anlegen (Papierkorb bleibt über „Jeder Stand“ erreichbar)
  const leer = liste !== null && status !== 'korb' && !suche.trim() && liste.every((z) => z.eigen?.geloescht)
  return (
    <Container size="xl" py="md" data-hoertexte>
      <AppKopf
        suche={false}
        beschreibung="Eigene Hörtexte und alle Hörtexte aus Arbeitsblättern, Klassenarbeiten und Lernzielkontrollen: schreiben lassen, vertonen, Fragen dazu, QR-Code und Freigabe für Lernende."
        links={
          <Chip.Group value={art} onChange={(a) => setArt(a as Art)}>
            <Group gap={6} wrap="nowrap" style={{ overflowX: 'auto', maxWidth: '100%', scrollbarWidth: 'none' }} data-hoertext-filter>
              {FILTER.map((f) => (
                <Chip key={f.wert} value={f.wert} size="sm" variant="light" style={{ flexShrink: 0 }}>
                  {f.text}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        }
        rechts={
          <Group gap="xs" wrap="nowrap">
            {faecher.length > 1 && (
              <Select
                placeholder="Alle Fächer"
                data={faecher}
                value={fach}
                onChange={setFach}
                clearable
                w={150}
                data-hoertext-fach
                comboboxProps={{ withinPortal: true }}
              />
            )}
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
              w={150}
              data-hoertext-status
            />
            <TextInput
              leftSection={<IconSearch size={14} />}
              placeholder="Suchen"
              value={suche}
              onChange={(e) => setSuche(e.currentTarget.value)}
              w={160}
              data-hoertext-suche
            />
            <AnsichtWahl wert={ansicht} aendern={setAnsicht} />
          </Group>
        }
        hauptknopf={
          <Button leftSection={<IconPlus size={16} />} onClick={() => setNeuOffen(true)} data-hoertext-neu>
            Neuer Hörtext
          </Button>
        }
      />

      {!liste ? (
        <Center h="50vh">
          <Loader />
        </Center>
      ) : leer ? (
        <Stack mt="lg" gap="sm" data-hoertext-leer>
          <Text fw={700} size="lg">
            Den ersten Hörtext anlegen
          </Text>
          <NeuWahl waehlen={(w) => void neu(w)} />
          <Text size="sm" c="dimmed">
            Hörtexte aus Arbeitsblättern, Klassenarbeiten und Lernzielkontrollen erscheinen hier von selbst.
          </Text>
        </Stack>
      ) : !sichtbar.length ? (
        <Alert color="gray" mt="md">
          {status === 'korb' ? 'Der Papierkorb ist leer.' : 'Keine Hörtexte zu dieser Auswahl.'}
        </Alert>
      ) : ansicht === 'kacheln' ? (
        <Box mt="md">
          <Text size="sm" c="dimmed" mb="xs" data-hoertext-anzahl={sichtbar.length}>
            {sichtbar.length === liste.length ? `${liste.length} Hörtexte` : `${sichtbar.length} von ${liste.length} Hörtexten`}
          </Text>
          <MedienRaster>
            {sichtbar.map((z) => {
              const { e, eigen } = z
              const b = eigen?.block as unknown as AudioBlock | undefined
              return (
                <MedienKachel
                  key={e.schluessel}
                  titel={e.titel}
                  unter={[e.fach, e.jahrgang ? `Kl. ${e.jahrgang}` : '', eigen ? '' : e.docName].filter(Boolean).join(' · ')}
                  bild={
                    <WellenBild
                      kennung={e.schluessel}
                      farbe={eigen ? 'pink' : ART_FARBE[e.art]}
                      zeitmarken={b?.audio?.zeitmarken}
                      sekunden={e.sekunden || undefined}
                    />
                  }
                  art={
                    <Badge size="xs" variant="filled" color="dark" style={{ opacity: 0.8 }}>
                      {eigen ? 'Eigener Hörtext' : HOERTEXT_ART_NAME[e.art]}
                    </Badge>
                  }
                  sekunden={e.sekunden || undefined}
                  frei={eigen && !eigen.geloescht ? fuerLernendeFrei(eigen) : undefined}
                  plaketten={plaketten(z)}
                  menue={mehrMenue(z)}
                  geloescht={Boolean(e.imKorb && eigen)}
                  onOeffnen={() => oeffnen(z)}
                  data-hoertext-zeile={e.schluessel}
                />
              )
            })}
          </MedienRaster>
        </Box>
      ) : (
        <Table striped highlightOnHover verticalSpacing="xs" mt="md" data-hoertext-tabelle>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Hörtext</Table.Th>
              <Table.Th>Material</Table.Th>
              <Table.Th>Fach</Table.Th>
              <Table.Th>Dauer</Table.Th>
              <Table.Th>Stand</Table.Th>
              <Table.Th w={60} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {sichtbar.map((z) => {
              const { e, eigen } = z
              const geteilt = !eigen && e.datei ? nutzungen.get(e.datei)?.length ?? 1 : 1
              return (
                <Table.Tr key={e.schluessel} data-hoertext-zeile={e.schluessel} style={{ cursor: 'pointer' }} onClick={() => oeffnen(z)}>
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
                    {eigen ? (
                      <Badge size="xs" color="pink" variant="light">
                        Eigener Hörtext
                      </Badge>
                    ) : (
                      <>
                        <Badge size="xs" color={ART_FARBE[e.art]} variant="light" mb={2}>
                          {HOERTEXT_ART_NAME[e.art]}
                        </Badge>
                        <Text size="sm" lineClamp={1}>
                          {e.docName}
                        </Text>
                      </>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{e.fach || '–'}</Text>
                    <Text size="xs" c="dimmed">
                      {[e.jahrgang ? `Kl. ${e.jahrgang}` : '', e.niveau].filter(Boolean).join(' · ')}
                    </Text>
                  </Table.Td>
                  <Table.Td>{dauer(e.sekunden)}</Table.Td>
                  <Table.Td>
                    <Group gap={6}>
                      {eigen && !eigen.geloescht && <StatusPunkt frei={fuerLernendeFrei(eigen)} />}
                      {plaketten(z)}
                    </Group>
                  </Table.Td>
                  <Table.Td onClick={(ev) => ev.stopPropagation()}>{mehrMenue(z)}</Table.Td>
                </Table.Tr>
              )
            })}
          </Table.Tbody>
        </Table>
      )}

      <Modal opened={neuOffen} onClose={() => setNeuOffen(false)} title="Neuer Hörtext" size="lg" data-hoertext-neu-fenster>
        <NeuWahl waehlen={(w) => void neu(w)} />
      </Modal>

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

      <Modal
        opened={Boolean(loeschen)}
        onClose={() => setLoeschen(null)}
        title={loeschen?.eigen ? 'Hörtext löschen?' : 'Aufnahme löschen?'}
        data-hoertext-loeschen-dialog
      >
        {loeschen && (
          <Stack gap="sm">
            {loeschen.eigen ? (
              <Text size="sm">
                „{loeschen.e.titel}" kommt in den Papierkorb und lässt sich <b>{LERNVIDEO_KORB_TAGE} Tage</b> wiederherstellen. Kopien in Arbeitsblättern
                bleiben erhalten.
              </Text>
            ) : (
              <Text size="sm">
                Die Aufnahme „{loeschen.e.titel}" kommt in den Papierkorb und ist <b>30 Tage</b> wiederherstellbar. Skript und Aufgaben bleiben im Material –
                der Hörtext lässt sich später neu vertonen.
              </Text>
            )}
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
            {loeschen.e.url && (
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

/** Wahl beim Anlegen (12.12.2026, abgestimmt): KI-Text, eigene Aufnahme, Themenvorschläge */
function NeuWahl({ waehlen }: { waehlen: (w: 'ki' | 'mp3' | 'vorschlaege') => void }): React.JSX.Element {
  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
        <WahlKachel
          gross
          farbe="linear-gradient(135deg, var(--mantine-color-pink-5), var(--mantine-color-grape-7))"
          icon={<IconSparkles size={36} />}
          titel="Hörtext mit KI schreiben"
          text="Passend zu Thema, Lerngruppe, Textsorte und Länge – danach mit Stimmen vertonen."
          hinweis="KI-Kontingent"
          onClick={() => waehlen('ki')}
          data-hoertext-neu-art="ki"
        />
        <WahlKachel
          gross
          farbe="linear-gradient(135deg, var(--mantine-color-teal-5), var(--mantine-color-cyan-7))"
          icon={<IconMicrophone size={36} />}
          titel="Eigene Aufnahme (MP3)"
          text="Eine vorhandene Hördatei einbinden, das Transkript dazu einlesen oder eintippen."
          hinweis="kostenlos"
          onClick={() => waehlen('mp3')}
          data-hoertext-neu-art="mp3"
        />
      </SimpleGrid>
      <WahlKachel
        icon={<IconBulb size={22} />}
        titel="Themenvorschläge für meine Klassen"
        text="Passend zu Reihe, Lehrwerk und Kerncurriculum – danach ein Hörtext dazu."
        onClick={() => waehlen('vorschlaege')}
        data-hoertext-neu-art="vorschlaege"
        data-themen-vorschlaege
      />
    </Stack>
  )
}
