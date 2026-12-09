/**
 * Onlinetest – die App der Lehrkraft (02.10.2026, nur mit dem Schul-Apps-Server).
 *
 *  - Tests: Liste mit Sortieren/Filtern je Spalte; Code, Link und QR-Code für die Lernenden;
 *    gemeinsamer Start; Live-Stand (wer wartet, schreibt, abgegeben, die Seite verlassen hat);
 *    die KI wertet nach jeder Abgabe selbst aus; Durchsicht jeder Antwort zum Überstimmen,
 *    „Zu entscheiden" für kleine Fehler und vertretbare Abweichungen; Ergebnisse freigeben;
 *    Export (PDF, Excel, Word, Drucken, TeacherTool).
 *  - Lerngruppen: Historie mit Datum, Ergebnissen, Notenverteilung, Durchschnittsnote und Durchschnitt je
 *    Schülerin/Schüler. Angelegt werden sie seit 10.10.2026 nur in „Meine Klassen“.
 *
 * Wichtig (Wunsch der Lehrkraft): Die Auswertung ist ein VORSCHLAG – die Abgaben bitte trotzdem prüfen.
 * Der Bildschirm wird oft an die Tafel gespiegelt: Die Namensliste ist deshalb zugeklappt und
 * die Namen lassen sich ausblenden.
 */
import type { SavedGrammarTestStats, SavedKurztestStats, SavedTestStats } from '@shared/types'
import { ListenSuche } from '../../shared/components/AppSuche'
import { eigeneFensterMoeglich, inEigenemFenster } from '../../shared/eigenesFenster'
import { buendeln, type Fall } from './entscheidungBuendeln'
import { AkzeptierteAlternativenKnopf } from './AkzeptierteAlternativen'
import { BewertungsVerlauf } from '../../shared/components/BewertungsVerlauf'
import { akzeptierteVergessen } from './akzeptiertSpeicher'
import { useAppSettings } from '../../shared/settingsStore'
import { useSichtbareProgramme } from '../../shell/programme'
import { terminKurz } from '@shared/onlinetestTermin'
import { thresholdsForSubject } from '../../shared/gradeScale'
import type { Kurztest } from '../lernzielkontrolle/model/types'
import { kurztestToWorksheetAlle } from '../lernzielkontrolle/render/kurztestWorksheet'
import type { GrammarTest } from '../grammatiktest/model/types'
import { testToWorksheet } from '../grammatiktest/render/testWorksheet'
import { fassungenAusBlatt } from './blattOnline'
import { Erstellen, type BlattQuelleOnline } from './OnlinetestKnopf'
import { AppKopf } from '../../shared/components/AppKopf'
import { fachSchreibweise } from '@shared/faecher'
import { openModule, useDokumentOeffner, useRueckweg } from '../../shared/navigation'
import type { TestDocument } from '../vokabeltest/model/types'
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Collapse,
  Container,
  Group,
  Loader,
  Menu,
  Modal,
  Popover,
  ScrollArea,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Tabs,
  Text,
  TextInput,
  Title,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconArchive,
  IconArrowDown,
  IconArrowUp,
  IconArrowsSort,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconFileText,
  IconFilter,
  IconPencil,
  IconPlayerPlay,
  IconPlayerStop,
  IconPrinter,
  IconSearch,
  IconSparkles,
  IconTrash,
  IconUsersGroup,
  IconX
} from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { qrSvg } from '../arbeitsblatt/render/qr'
import { SpitznamenSchalter } from '../../shared/components/SpitznamenHaken'
import { antwortAlsText, felderVon, loesungAlsText, type Antworten, type Bewertung, type Einheit, type Loesung, type OnlineAufgabe } from './kern'
import { auffaellig, VorfallAbzeichen, vorfallKurz, type Vorfall } from './VorfallAnzeige'
import { holen, senden } from './serverApi'
import { notifyError, notifySuccess } from '../../shared/util'
import { pdfVorschauAusHtml } from '../../shared/export/PdfVorschau'
import { AbgabeBlatt, abgabenHtml, type BlattKopf } from './blattAnsicht'
import type { Variant } from '../vokabeltest/model/types'
import { ergebnisDocx, ergebnisHtml, ergebnisXlsx, notenSpalte, teachertoolCsv, type ErgebnisDaten, type NotenFormat } from './ergebnisExport'
import ZahlFeld from '../../shared/components/ZahlFeld'

interface TestListe {
  id: string
  titel: string
  art: string
  thema: string
  zielsprache: string
  code: string
  link: string
  status: 'wartend' | 'offen' | 'beendet'
  erstellt: string
  lerngruppe: string
  teilnehmer: number
  abgegeben: number
  offen: number
  zuEntscheiden: number
  beendet?: string | null
  ausgeblendet?: boolean
  /** Termin „JJJJ-MM-TT" (10.10.2026); die Lehrkraft sieht ihn immer */
  termin?: string | null
  terminVerborgen?: boolean
}

interface Teilnahme {
  id: string
  name: string
  benutzer: string
  gast: boolean
  variante: string
  varianteNr: number
  beginn: number
  ende: number
  abgabe: number | null
  grund: string | null
  verlassen: boolean
  vorfaelle?: Vorfall[]
  punkte: number
  max: number
  offen: number
  zuEntscheiden: number
  /** KI-Urteile, die die Lehrkraft noch nicht bestätigt hat; Antworten mit Anweisungen an die KI (22.10.2026) */
  kiUnbestaetigt?: number
  kiVerdacht?: number
  note: number | null
  antworten: Antworten
  bewertung: Bewertung
}

interface TestDetail {
  id: string
  titel: string
  code: string
  link: string
  status: 'wartend' | 'offen' | 'beendet'
  erstellt: string
  einstellungen: {
    zeitMin: number
    schwellen: number[]
    thema?: string
    gestartet?: number
    ergebnisFrei?: boolean
    art?: string
    blatt?: BlattKopf
    gaeste?: boolean
    zielsprache?: string
  }
  lerngruppe: { name: string } | null
  ohneIserv: boolean
  ki: { laeuft: boolean; fehler: string | null }
  ergebnisSichtbar: boolean
  fehlend: { name: string; benutzer: string }[]
  fassungen: { label: string; punkte: number; aufgaben: OnlineAufgabe[]; einheiten: Einheit[]; loesungen: Record<string, Loesung>; original?: Variant | null }[]
  teilnahmen: Teilnahme[]
}

export const PRUEF_HINWEIS =
  'Die Auswertung ist ein Vorschlag – bitte die Abgaben trotzdem prüfen, besonders die von der KI bewerteten und markierten Antworten.'

const datum = (s: string | number): string => new Date(s).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
const STATUS_TEXT: Record<TestListe['status'], string> = { wartend: 'wartet auf Start', offen: 'läuft', beendet: 'beendet' }
const STATUS_FARBE: Record<TestListe['status'], string> = { wartend: 'yellow', offen: 'green', beendet: 'gray' }

/** Allgemeine Titel („Vocabulary Test") machen Tests ununterscheidbar – dann zählt das Thema */
const ALLGEMEIN = /^(vocabulary test|vokabeltest|vokabeltest englisch|test|onlinetest|vocab test|contrôle de vocabulaire|prueba de vocabulario)$/i
export const anzeigeName = (t: { titel: string; thema?: string }): string => (ALLGEMEIN.test(t.titel.trim()) && t.thema ? t.thema : t.titel)

export default function OnlinetestModule({ active }: { active: boolean }): React.JSX.Element | null {
  const [reiter, setReiter] = useState<string | null>('tests')
  // Von außen geöffnet (nach dem Erstellen): Detailansicht dieses Tests
  const [ziel, setZiel] = useState<string | null>(null)
  const [neu, setNeu] = useState(false)
  // Nach „Alte Tests ausblenden" die Listen neu laden
  const [stand, setStand] = useState(0)
  const [suche, setSuche] = useState('')
  const alteAusblenden = async (monate: number): Promise<void> => {
    try {
      const r = await senden<{ ausgeblendet: number }>('/server/onlinetest/ausblenden-aelter', { monate })
      notifySuccess(
        r.ausgeblendet
          ? `${r.ausgeblendet} beendete${r.ausgeblendet === 1 ? 'r Test' : ' Tests'} ausgeblendet – zu finden unter „Ausgeblendete Tests".`
          : `Keine beendeten Tests, die älter als ${monate === 1 ? 'einen Monat' : `${monate} Monate`} sind.`
      )
      setStand((n) => n + 1)
    } catch (e) {
      notifyError(e)
    }
  }
  useDokumentOeffner('onlinetest', async (id) => {
    setReiter('tests')
    setZiel(id)
  })
  if (!active) return null
  return (
    <Container size="xl" py="md">
      {neu && <NeuerOnlinetest schliessen={() => setNeu(false)} />}
      <Tabs value={reiter} onChange={setReiter}>
        {/* Gemeinsamer Kopf (Phase 6a): Reiter in der zweiten Zeile */}
        <AppKopf
          neu={{ label: 'Neuer Onlinetest', onClick: () => setNeu(true), kennung: 'onlinetest' }}
          suche={<ListenSuche wert={suche} setzen={setSuche} platzhalter="Test, Code, Lerngruppe …" />}
          links={
            <Tabs.List style={{ borderBottom: 0 }}>
              <Tabs.Tab value="tests">Tests</Tabs.Tab>
              <Tabs.Tab value="gruppen" leftSection={<IconUsersGroup size={16} />}>
                Lerngruppen
              </Tabs.Tab>
              <Tabs.Tab value="ausgeblendet" leftSection={<IconEyeOff size={16} />} data-reiter-ausgeblendet>
                Ausgeblendete Tests
              </Tabs.Tab>
            </Tabs.List>
          }
          rechts={
            reiter === 'tests' ? (
              <Menu position="bottom-end" withinPortal>
                <Menu.Target>
                  <Button size="xs" variant="light" leftSection={<IconArchive size={14} />} rightSection={<IconChevronDown size={12} />} data-alte-ausblenden>
                    Alte Tests ausblenden
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>Beendete Tests ausblenden, älter als …</Menu.Label>
                  {[1, 3, 6, 12].map((m) => (
                    <Menu.Item key={m} onClick={() => void alteAusblenden(m)} data-aelter-als={m}>
                      {m === 1 ? '1 Monat' : `${m} Monate`}
                    </Menu.Item>
                  ))}
                </Menu.Dropdown>
              </Menu>
            ) : undefined
          }
        />
        <Tabs.Panel value="tests">
          <Tests key={`t${stand}`} ziel={ziel} zielErledigt={() => setZiel(null)} suche={suche} />
        </Tabs.Panel>
        <Tabs.Panel value="ausgeblendet">
          {reiter === 'ausgeblendet' && <Tests key={`a${stand}`} ziel={null} zielErledigt={() => undefined} ausgeblendete suche={suche} />}
        </Tabs.Panel>
        <Tabs.Panel value="gruppen">
          <Lerngruppen />
        </Tabs.Panel>
      </Tabs>
    </Container>
  )
}

// ---------------------------------------------------------------- Testliste: sortieren und filtern je Spalte

type Spalte = 'name' | 'lerngruppe' | 'art' | 'datum' | 'abgaben' | 'status'
type Filter = Partial<Record<Spalte, string>>
const FILTER_TEXT: Record<Spalte, string> = { name: 'Test', lerngruppe: 'Klasse', art: 'Testart', datum: 'ab', abgaben: 'Abgaben', status: 'Status' }

const wertFuer = (t: TestListe, s: Spalte): string | number =>
  s === 'name'
    ? anzeigeName(t).toLowerCase()
    : s === 'lerngruppe'
      ? t.lerngruppe.toLowerCase()
      : s === 'art'
        ? t.art
        : s === 'datum'
          ? t.erstellt
          : s === 'abgaben'
            ? t.abgegeben
            : t.status

function SpaltenKopf({
  label,
  spalte,
  sort,
  setSort,
  filter,
  setFilter,
  auswahl
}: {
  label: string
  spalte: Spalte
  sort: { spalte: Spalte; ab: boolean }
  setSort: (s: { spalte: Spalte; ab: boolean }) => void
  filter: Filter
  setFilter: (f: Filter) => void
  /** Feste Werte (Klasse, Testart, Status) statt freiem Text */
  auswahl?: { value: string; label: string }[]
}): React.JSX.Element {
  const aktiv = sort.spalte === spalte
  const gefiltert = Boolean(filter[spalte])
  return (
    <Table.Th>
      <Group gap={2} wrap="nowrap">
        <Text fw={700} size="sm">
          {label}
        </Text>
        <Tooltip label={aktiv ? (sort.ab ? 'absteigend – umkehren' : 'aufsteigend – umkehren') : 'sortieren'}>
          <ActionIcon
            size="sm"
            variant={aktiv ? 'light' : 'subtle'}
            color={aktiv ? undefined : 'gray'}
            onClick={() => setSort({ spalte, ab: aktiv ? !sort.ab : spalte === 'datum' })}
            aria-label={`nach ${label} sortieren`}
          >
            {aktiv ? sort.ab ? <IconArrowDown size={14} /> : <IconArrowUp size={14} /> : <IconArrowsSort size={14} />}
          </ActionIcon>
        </Tooltip>
        <Popover position="bottom-start" shadow="md" withArrow>
          <Popover.Target>
            <ActionIcon
              size="sm"
              variant={gefiltert ? 'filled' : 'subtle'}
              color={gefiltert ? undefined : 'gray'}
              aria-label={`nach ${label} filtern`}
              data-filter={spalte}
            >
              <IconFilter size={13} />
            </ActionIcon>
          </Popover.Target>
          <Popover.Dropdown>
            {auswahl ? (
              <Select
                label={`${label} filtern`}
                data={auswahl}
                value={filter[spalte] ?? null}
                onChange={(v) => setFilter({ ...filter, [spalte]: v ?? undefined })}
                clearable
                placeholder="alle"
                comboboxProps={{ withinPortal: false }}
                w={220}
              />
            ) : spalte === 'datum' ? (
              <TextInput
                label="Datum ab"
                type="date"
                value={filter.datum ?? ''}
                onChange={(e) => setFilter({ ...filter, datum: e.currentTarget.value || undefined })}
                w={220}
              />
            ) : (
              <TextInput
                label={`${label} enthält`}
                value={filter[spalte] ?? ''}
                onChange={(e) => setFilter({ ...filter, [spalte]: e.currentTarget.value || undefined })}
                w={220}
                autoFocus
              />
            )}
          </Popover.Dropdown>
        </Popover>
      </Group>
    </Table.Th>
  )
}

function Tests({
  ziel,
  zielErledigt,
  ausgeblendete = false,
  suche = ''
}: {
  ziel: string | null
  zielErledigt: () => void
  /** Suchfeld im Kopf (06.10.2026) */
  suche?: string
  /** Reiter „Ausgeblendete Tests" (06.10.2026): nur die ausgeblendeten, sonst nur die sichtbaren */
  ausgeblendete?: boolean
}): React.JSX.Element {
  const [liste, setListe] = useState<TestListe[] | null>(null)
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  useEffect(() => {
    if (!ziel) return
    setGewaehlt(ziel)
    zielErledigt()
  }, [ziel, zielErledigt])
  const [sort, setSort] = useState<{ spalte: Spalte; ab: boolean }>({ spalte: 'datum', ab: true })
  const [filter, setFilter] = useState<Filter>({})
  const laden = useCallback(() => {
    void holen<{ tests: TestListe[] }>('/server/onlinetest')
      .then((d) => setListe(d.tests))
      .catch((e: unknown) => notifyError(e))
  }, [])
  useEffect(laden, [laden])
  const sichtbar = useMemo(() => {
    if (!liste) return []
    const f = liste.filter(
      (t) =>
        Boolean(t.ausgeblendet) === ausgeblendete &&
        (!suche.trim() || `${t.titel} ${t.thema} ${t.code} ${t.lerngruppe} ${t.art}`.toLowerCase().includes(suche.trim().toLowerCase())) &&
        (!filter.name || `${t.titel} ${t.thema} ${t.code}`.toLowerCase().includes(filter.name.toLowerCase())) &&
        (!filter.lerngruppe || t.lerngruppe === filter.lerngruppe) &&
        (!filter.art || t.art === filter.art) &&
        (!filter.status || t.status === filter.status) &&
        (!filter.datum || t.erstellt.slice(0, 10) >= filter.datum) &&
        (!filter.abgaben || (filter.abgaben === 'offen' ? t.offen + t.zuEntscheiden > 0 : t.offen + t.zuEntscheiden === 0))
    )
    return f.sort((a, b) => {
      const x = wertFuer(a, sort.spalte)
      const y = wertFuer(b, sort.spalte)
      const v = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'de')
      return sort.ab ? -v : v
    })
  }, [liste, sort, filter, ausgeblendete, suche])
  const ausblenden = (t: TestListe, aus: boolean): void =>
    void senden(`/server/onlinetest/${t.id}/status`, { status: aus ? 'ausblenden' : 'einblenden' }).then(laden, (e: unknown) => notifyError(e))
  if (gewaehlt) return <TestAnsicht id={gewaehlt} zurueck={() => (setGewaehlt(null), laden())} />
  const werte = (s: Spalte, f: (t: TestListe) => string): { value: string; label: string }[] =>
    [...new Set((liste ?? []).map(f).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'de'))
      .map((v) => ({ value: v, label: s === 'status' ? STATUS_TEXT[v as TestListe['status']] : v }))
  const kopf = { sort, setSort, filter, setFilter }
  return (
    <Stack>
      {!liste && <Loader />}
      {liste?.length === 0 && <Text c="dimmed">Noch keine Onlinetests.</Text>}
      {ausgeblendete && liste && liste.length > 0 && !liste.some((t) => t.ausgeblendet) && (
        <Text c="dimmed">Keine ausgeblendeten Tests. Beendete Tests lassen sich in der Liste mit dem Augensymbol ausblenden.</Text>
      )}
      {Object.values(filter).some(Boolean) && (
        <Group gap="xs" data-aktive-filter>
          <Text size="sm" c="dimmed">
            Gefiltert:
          </Text>
          {(Object.entries(filter) as [Spalte, string | undefined][])
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <Badge
                key={k}
                variant="light"
                rightSection={
                  <ActionIcon size="xs" variant="transparent" onClick={() => setFilter({ ...filter, [k]: undefined })} aria-label="Filter entfernen">
                    <IconX size={10} />
                  </ActionIcon>
                }
              >
                {FILTER_TEXT[k]}:{' '}
                {k === 'status' ? STATUS_TEXT[v as TestListe['status']] : k === 'abgaben' ? (v === 'offen' ? 'noch zu prüfen' : 'alles geprüft') : v}
              </Badge>
            ))}
          <Button variant="subtle" size="xs" onClick={() => setFilter({})}>
            Filter zurücksetzen
          </Button>
        </Group>
      )}
      {liste && liste.length > 0 && (
        <Table striped highlightOnHover data-testliste data-karten>
          <Table.Thead>
            <Table.Tr>
              <SpaltenKopf label="Test" spalte="name" {...kopf} />
              <SpaltenKopf label="Klasse" spalte="lerngruppe" auswahl={werte('lerngruppe', (t) => t.lerngruppe)} {...kopf} />
              <SpaltenKopf label="Testart" spalte="art" auswahl={werte('art', (t) => t.art)} {...kopf} />
              <SpaltenKopf label="Datum" spalte="datum" {...kopf} />
              <SpaltenKopf
                label="Abgaben"
                spalte="abgaben"
                auswahl={[
                  { value: 'offen', label: 'noch zu prüfen' },
                  { value: 'fertig', label: 'alles geprüft' }
                ]}
                {...kopf}
              />
              <SpaltenKopf label="Status" spalte="status" auswahl={werte('status', (t) => t.status)} {...kopf} />
              <Table.Th w={80} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {sichtbar.map((t) => (
              <Table.Tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => setGewaehlt(t.id)}>
                <Table.Td>
                  <Text fw={600}>{anzeigeName(t)}</Text>
                  <Text size="xs" c="dimmed">
                    {[anzeigeName(t) !== t.titel ? t.titel : t.thema, `Code ${t.code}`].filter(Boolean).join(' · ')}
                  </Text>
                </Table.Td>
                <Table.Td>{t.lerngruppe || '–'}</Table.Td>
                <Table.Td>{t.art}</Table.Td>
                <Table.Td>
                  {datum(t.erstellt)}
                  {t.termin && (
                    <Text size="xs" c={t.status === 'wartend' ? 'teal.7' : 'dimmed'} data-test-termin={t.termin}>
                      Termin {terminKurz(t.termin)}
                      {t.terminVerborgen ? ' · für Lernende ausgeblendet' : ''}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  {t.abgegeben}/{t.teilnehmer}
                  {t.offen + t.zuEntscheiden > 0 && (
                    <Badge ml="xs" color="orange" size="sm">
                      {t.offen + t.zuEntscheiden} zu prüfen
                    </Badge>
                  )}
                </Table.Td>
                <Table.Td>
                  <Badge color={STATUS_FARBE[t.status]}>{STATUS_TEXT[t.status]}</Badge>
                </Table.Td>
                {/* Eigenes Fenster und Ausblenden (06.10.2026) – ohne die Zeile zu öffnen */}
                <Table.Td onClick={(e) => e.stopPropagation()}>
                  <Group gap={2} wrap="nowrap" justify="flex-end">
                    {t.status === 'beendet' && (
                      <Tooltip label={t.ausgeblendet ? 'Wieder einblenden' : 'Ausblenden'}>
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          onClick={() => ausblenden(t, !t.ausgeblendet)}
                          aria-label={t.ausgeblendet ? 'Wieder einblenden' : 'Ausblenden'}
                          data-test-ausblenden={t.ausgeblendet ? 'ein' : 'aus'}
                        >
                          {t.ausgeblendet ? <IconEye size={16} /> : <IconEyeOff size={16} />}
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {eigeneFensterMoeglich() && (
                      <Tooltip label="In eigenem Fenster öffnen">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          onClick={() => inEigenemFenster('onlinetest', t.id)}
                          aria-label="In eigenem Fenster öffnen"
                          data-test-fenster
                        >
                          <IconExternalLink size={16} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      {liste && liste.length > 0 && sichtbar.length === 0 && <Text c="dimmed">Kein Test passt zum Filter.</Text>}
    </Stack>
  )
}

function QrCode({ wert, mm = 40 }: { wert: string; mm?: number }): React.JSX.Element {
  // content-box: Der weiße Rand kommt ZU den 40 mm dazu – mit border-box ragte der Code rechts über den Hintergrund (02.10.2026)
  return (
    <div
      style={{ boxSizing: 'content-box', width: `${mm}mm`, height: `${mm}mm`, background: '#fff', padding: 6, lineHeight: 0, flexShrink: 0 }}
      dangerouslySetInnerHTML={{ __html: qrSvg(wert, mm) }}
      data-qr
    />
  )
}

export function Zugang({ code, link }: { code: string; link: string }): React.JSX.Element {
  return (
    <div data-zugang>
    <Group align="center" gap="lg">
      <QrCode wert={link} />
      <Stack gap={4}>
        <Text size="sm" c="dimmed">
          Code für die Lernenden
        </Text>
        <Text fw={800} size="2rem" ff="monospace" lts={4}>
          {code}
        </Text>
        <Group gap={4}>
          <Text size="sm">{link}</Text>
          <ActionIcon
            variant="subtle"
            onClick={() => void navigator.clipboard?.writeText(link).then(() => notifySuccess('Link kopiert.'))}
            aria-label="Link kopieren"
          >
            <IconCopy size={16} />
          </ActionIcon>
        </Group>
      </Stack>
    </Group>
    {/* Spitznamen-Gäste auch nachträglich erlauben (09.12.2026) */}
    <SpitznamenSchalter link={link} code={code} />
    </div>
  )
}

/** Namen ausblenden (Tafel) – je Gerät gemerkt */
function useNamenVerdeckt(): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => {
    try {
      return localStorage.getItem('onlinetest-namen-verdeckt') === '1'
    } catch {
      return false
    }
  })
  return [
    v,
    (neu) => {
      setV(neu)
      try {
        localStorage.setItem('onlinetest-namen-verdeckt', neu ? '1' : '0')
      } catch {
        // nur eine Annehmlichkeit
      }
    }
  ]
}

function ergebnisDaten(d: TestDetail): ErgebnisDaten {
  return {
    titel: anzeigeName({ titel: d.titel, thema: d.einstellungen.thema }),
    lerngruppe: d.lerngruppe?.name ?? '',
    datum: new Date(d.erstellt).toLocaleDateString('de-DE'),
    schwellen: d.einstellungen.schwellen,
    zeilen: d.teilnahmen
      .filter((t) => t.beginn > 0)
      .map((t) => ({
        name: t.name,
        fassung: t.variante,
        punkte: t.punkte,
        max: t.max,
        note: t.note,
        abgabe: t.abgabe,
        verlassen: t.verlassen,
        aufsicht: vorfallKurz(t.vorfaelle),
        offen: t.offen + t.zuEntscheiden
      }))
  }
}

const dateiName = (d: TestDetail): string =>
  `Ergebnisse ${anzeigeName({ titel: d.titel, thema: d.einstellungen.thema })}${d.lerngruppe ? ` ${d.lerngruppe.name}` : ''}`.replace(/[\\/:*?"<>|]/g, '-')

/** Abgabe als Blatt: geht nur mit Kopf und Originalfassung (Tests ab 02.10.2026 abends) */
const blattMoeglich = (d: TestDetail, t: Teilnahme): boolean => Boolean(d.einstellungen.blatt && d.fassungen[t.varianteNr]?.original && t.beginn > 0)
const abgabeVon = (d: TestDetail, t: Teilnahme, name: string) => ({
  variante: d.fassungen[t.varianteNr].original!,
  antworten: t.antworten,
  bewertung: t.bewertung,
  abgabe: {
    name,
    datum: new Date(t.abgabe ?? t.beginn).toLocaleDateString('de-DE'),
    punkte: t.punkte,
    max: t.max,
    note: t.note,
    // Je Aufgabe: erreicht und möglich (Aufgabe = Block des Vokabeltests)
    jeAufgabe: Object.fromEntries(
      d.fassungen[t.varianteNr].aufgaben.map((a) => [
        a.id,
        {
          erreicht: d.fassungen[t.varianteNr].einheiten.filter((e) => e.aufgabe === a.id).reduce((s, e) => s + (t.bewertung[e.id]?.punkte ?? 0), 0),
          max: a.punkte
        }
      ])
    )
  }
})

function Export({ d }: { d: TestDetail }): React.JSX.Element {
  const [format, setFormat] = useState<NotenFormat>('ganz')
  const daten = ergebnisDaten(d)
  const speichern = async (endung: string, filter: string, inhalt: Uint8Array | string): Promise<void> => {
    try {
      const pfad = await window.api.files.save(`${dateiName(d)}.${endung}`, [{ name: filter, extensions: [endung] }], inhalt)
      if (pfad) notifySuccess('Gespeichert.')
    } catch (e) {
      notifyError(e, 'Nicht gespeichert')
    }
  }
  const leer = daten.zeilen.length === 0
  return (
    <Group gap="xs">
      <Select
        size="xs"
        w={180}
        data={[
          { value: 'ganz', label: 'Noten ganz (2)' },
          { value: 'tendenz', label: 'Noten mit Tendenz (2-)' },
          { value: 'punkte', label: 'Punkte statt Noten' }
        ]}
        value={format}
        onChange={(v) => v && setFormat(v as NotenFormat)}
        allowDeselect={false}
        aria-label="Notenformat"
      />
      <Menu shadow="md" position="bottom-end">
        <Menu.Target>
          <Button size="xs" variant="light" leftSection={<IconDownload size={14} />} disabled={leer} data-export>
            Ergebnisse ausgeben
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item
            leftSection={<IconPrinter size={14} />}
            onClick={() => void window.api.exporter.print(ergebnisHtml(daten, format)).catch((e: unknown) => notifyError(e))}
          >
            Drucken
          </Menu.Item>
          {/* Dasselbe PDF ansehen, ohne zu speichern (10.10.2026); seit 12.10.2026 vor „PDF" */}
          <Menu.Item
            onClick={() =>
              void pdfVorschauAusHtml(ergebnisHtml(daten, format), `${dateiName(d)}.pdf`, () => window.api.exporter.pdf(ergebnisHtml(daten, format), `${dateiName(d)}.pdf`))
            }
            data-pdf-vorschau-knopf
          >
            PDF-Vorschau
          </Menu.Item>
          <Menu.Item onClick={() => void window.api.exporter.pdf(ergebnisHtml(daten, format), `${dateiName(d)}.pdf`).catch((e: unknown) => notifyError(e))}>
            PDF
          </Menu.Item>
          <Menu.Item onClick={() => void speichern('xlsx', 'Excel', ergebnisXlsx(daten, format))}>Excel (.xlsx)</Menu.Item>
          <Menu.Item onClick={() => void ergebnisDocx(daten, format).then((b) => speichern('docx', 'Word', b))}>Word (.docx)</Menu.Item>
          {d.einstellungen.blatt && d.teilnahmen.some((t) => blattMoeglich(d, t)) && (
            <>
              <Menu.Divider />
              <Menu.Label>Abgaben als Blatt (DIN A4)</Menu.Label>
              <Menu.Item
                leftSection={<IconPrinter size={14} />}
                onClick={() =>
                  void window.api.exporter
                    .print(
                      abgabenHtml(
                        d.einstellungen.blatt!,
                        d.teilnahmen.filter((t) => blattMoeglich(d, t)).map((t) => abgabeVon(d, t, t.name))
                      )
                    )
                    .catch((e: unknown) => notifyError(e))
                }
              >
                Alle drucken
              </Menu.Item>
              <Menu.Item
                onClick={() =>
                  void window.api.exporter
                    .pdf(
                      abgabenHtml(
                        d.einstellungen.blatt!,
                        d.teilnahmen.filter((t) => blattMoeglich(d, t)).map((t) => abgabeVon(d, t, t.name))
                      ),
                      `${dateiName(d)} Abgaben.pdf`
                    )
                    .catch((e: unknown) => notifyError(e))
                }
                data-alle-blaetter
              >
                Alle als PDF
              </Menu.Item>
            </>
          )}
          <Menu.Divider />
          <Menu.Label>TeacherTool</Menu.Label>
          <Menu.Item onClick={() => void window.api.exporter.print(ergebnisHtml(daten, format, true)).catch((e: unknown) => notifyError(e))}>
            Abschreibliste drucken
          </Menu.Item>
          <Menu.Item
            onClick={() =>
              void window.api.exporter.pdf(ergebnisHtml(daten, format, true), `${dateiName(d)} Abschreibliste.pdf`).catch((e: unknown) => notifyError(e))
            }
          >
            Abschreibliste als PDF
          </Menu.Item>
          <Menu.Item
            onClick={() =>
              void navigator.clipboard?.writeText(notenSpalte(daten, format)).then(() => notifySuccess('Notenspalte kopiert (Reihenfolge: Nachname, Vorname).'))
            }
          >
            Notenspalte kopieren
          </Menu.Item>
          <Menu.Item onClick={() => void speichern('csv', 'CSV', teachertoolCsv(daten))}>CSV für neuen Kurs (Vorname, Name, Klasse)</Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </Group>
  )
}

function TestAnsicht({ id, zurueck }: { id: string; zurueck: () => void }): React.JSX.Element {
  // Aus „Meine Klassen" geöffnet: der Knopf führt dorthin zurück (06.10.2026)
  const rueck = useRueckweg('onlinetest', zurueck, 'Alle Tests')
  const [d, setD] = useState<TestDetail | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [durchsicht, setDurchsicht] = useState<string | null>(null)
  const [entscheiden, setEntscheiden] = useState(false)
  const [listeOffen, setListeOffen] = useState(false)
  const [verdeckt, setVerdeckt] = useNamenVerdeckt()
  const [umbenennen, setUmbenennen] = useState<string | null>(null)
  // Beenden/Freigeben mit ungeprüften KI-Urteilen (23.10.2026, Prüfung des Schulträgers): Warnung mit Anzahl
  const [warnung, setWarnung] = useState<'beendet' | 'freigeben' | null>(null)
  const laden = useCallback(() => {
    // Entscheidungen ändern die bereits akzeptierten Alternativen (10.10.2026): Lösungsblätter holen sie danach neu
    akzeptierteVergessen()
    void holen<TestDetail>(`/server/onlinetest/${id}`)
      .then(setD)
      .catch((e: unknown) => notifyError(e))
  }, [id])
  useEffect(laden, [laden])
  // Live-Stand: solange der Test läuft oder wartet, und solange die KI noch auswertet
  useEffect(() => {
    if (!d || (d.status === 'beendet' && !d.ki.laeuft)) return
    const i = setInterval(laden, d.status === 'wartend' ? 3000 : 5000)
    return () => clearInterval(i)
  }, [d, laden])
  if (!d) return <Loader />
  const wartend = d.teilnahmen.filter((t) => t.beginn === 0)
  const schreibend = d.teilnahmen.filter((t) => t.beginn > 0 && !t.abgabe)
  const abgegeben = d.teilnahmen.filter((t) => t.abgabe)
  const offen = d.teilnahmen.reduce((s, t) => s + t.offen, 0)
  const zuEntscheiden = d.teilnahmen.reduce((s, t) => s + t.zuEntscheiden, 0)
  // Vorläufig bis Bestätigung (22.10.2026, KI-Sicherheitsprüfung)
  const kiUnbestaetigt = d.teilnahmen.reduce((s, t) => s + (t.kiUnbestaetigt ?? 0), 0)
  const kiVerdacht = d.teilnahmen.reduce((s, t) => s + (t.kiVerdacht ?? 0), 0)
  const nameVon = (t: Teilnahme, i: number): string => (verdeckt ? `Person ${i + 1}` : t.name)
  const statusSenden = async (s: 'starten' | 'beendet' | 'offen' | 'freigeben' | 'zurueckhalten' | 'gaeste' | 'nurKonto'): Promise<void> => {
    await senden(`/server/onlinetest/${id}/status`, { status: s }).catch((e: unknown) => notifyError(e))
    laden()
  }
  const status = async (s: 'starten' | 'beendet' | 'offen' | 'freigeben' | 'zurueckhalten' | 'gaeste' | 'nurKonto'): Promise<void> => {
    /*
     * Menschliche Aufsicht (23.10.2026, Prüfung des Schulträgers): Die Lernenden sehen Punkte und Note erst, wenn alle
     * KI-Urteile bestätigt und alle Entscheidungen getroffen sind. Beenden/Freigeben mit Offenem → erst die Warnung.
     */
    if ((s === 'beendet' || s === 'freigeben') && kiUnbestaetigt + zuEntscheiden + offen > 0) return setWarnung(s)
    if (s === 'beendet' && !window.confirm('Test beenden? Wer noch schreibt, gibt mit dem zuletzt gesicherten Stand ab.')) return
    await statusSenden(s)
  }
  const auswerten = async (): Promise<void> => {
    setLaeuft(true)
    try {
      const r = await senden<{ ok: boolean; anfragen: number; bewertet: number; fehler?: string }>(`/server/onlinetest/${id}/auswerten`)
      if (r.ok === false) throw new Error(r.fehler)
      notifySuccess(`${r.bewertet} Antworten von der KI bewertet (${r.anfragen} Anfrage${r.anfragen === 1 ? '' : 'n'}).`)
    } catch (e) {
      notifyError(e, 'Auswertung fehlgeschlagen')
    } finally {
      setLaeuft(false)
      laden()
    }
  }
  const kiBestaetigen = async (): Promise<boolean> => {
    try {
      const r = await senden<{ bestaetigt: number }>(`/server/onlinetest/${id}/ki-bestaetigen`)
      notifySuccess(`${r.bestaetigt} KI-Urteil${r.bestaetigt === 1 ? '' : 'e'} bestätigt – für die Lernenden nicht mehr vorläufig.`)
      return true
    } catch (e) {
      notifyError(e)
      return false
    } finally {
      laden()
    }
  }
  /** „KI-Urteile jetzt prüfen": erst die zu entscheidenden Antworten, sonst die Durchsicht der ersten Person mit KI-Urteilen */
  const kiPruefen = (): void => {
    setWarnung(null)
    if (zuEntscheiden > 0) return setEntscheiden(true)
    const t = d.teilnahmen.find((x) => (x.kiUnbestaetigt ?? 0) > 0) ?? d.teilnahmen.find((x) => x.offen > 0)
    if (t) setDurchsicht(t.id)
  }
  const loeschen = async (): Promise<void> => {
    if (!window.confirm(`Den Onlinetest „${d.titel}" mit allen Abgaben löschen?`)) return
    await senden(`/server/onlinetest/${id}/loeschen`).catch((e: unknown) => notifyError(e))
    zurueck()
  }
  const titel = anzeigeName({ titel: d.titel, thema: d.einstellungen.thema })
  return (
    <Stack>
      <Group justify="space-between">
        <Button variant="subtle" onClick={rueck.los} data-zurueck={rueck.aus ? 'meineklassen' : undefined}>
          ← {rueck.name}
        </Button>
        <Group gap="xs">
          {d.status === 'wartend' && (
            <Button color="green" leftSection={<IconPlayerPlay size={16} />} onClick={() => void status('starten')} data-test-starten>
              Test für alle starten
            </Button>
          )}
          {d.status === 'offen' && (
            <Button color="red" variant="light" leftSection={<IconPlayerStop size={16} />} onClick={() => void status('beendet')}>
              Test beenden
            </Button>
          )}
          {d.status === 'beendet' && (
            <Button variant="light" leftSection={<IconPlayerPlay size={16} />} onClick={() => void status('offen')}>
              Wieder öffnen
            </Button>
          )}
          <Tooltip label="Test löschen">
            <ActionIcon color="red" variant="subtle" onClick={() => void loeschen()} aria-label="Test löschen">
              <IconTrash size={18} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
      <Card withBorder>
        <Group gap="xs" wrap="nowrap">
          <Title order={3}>{titel}</Title>
          <Tooltip label="Umbenennen">
            <ActionIcon variant="subtle" color="gray" onClick={() => setUmbenennen(d.titel)} aria-label="Umbenennen">
              <IconPencil size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Text c="dimmed" mb="sm">
          {[d.lerngruppe?.name, `${d.einstellungen.zeitMin} Minuten`, ...d.fassungen.map((f) => `Fassung ${f.label}: ${f.punkte} P.`)]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {d.status !== 'beendet' && <Zugang code={d.code} link={d.link} />}
        {d.status === 'wartend' && (
          <Alert mt="sm" color="yellow" variant="light">
            {d.ohneIserv
              ? 'Die Lernenden scannen den QR-Code und geben Vorname + Anfangsbuchstabe ein. '
              : 'Die Lernenden scannen den QR-Code und melden sich mit IServ an. '}
            Sie sehen einen Wartebildschirm, bis der Test gestartet wird. Bereit: {wartend.length}
          </Alert>
        )}
      </Card>
      <SimpleGrid cols={{ base: 2, sm: 4 }}>
        {[
          ['warten', wartend.length, 'yellow'],
          ['schreiben', schreibend.length, 'blue'],
          ['abgegeben', abgegeben.length, 'green'],
          ['mit Auffälligkeiten', d.teilnahmen.filter((t) => auffaellig(t.vorfaelle).length > 0 || (t.verlassen && !t.vorfaelle?.length)).length, 'red']
        ].map(([k, n, c]) => (
          <Card key={k} withBorder padding="sm">
            <Text size="xl" fw={800} c={`${c}.7`}>
              {n}
            </Text>
            <Text size="sm" c="dimmed">
              {k}
            </Text>
          </Card>
        ))}
      </SimpleGrid>
      <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
        {PRUEF_HINWEIS}
      </Alert>
      <Card withBorder>
        <Stack gap="xs">
          <Group justify="space-between">
            <Group gap="xs">
              {d.ki.laeuft || laeuft ? (
                <>
                  <Loader size={16} />
                  <Text size="sm">Die KI wertet die Abgaben aus …</Text>
                </>
              ) : d.ki.fehler ? (
                <Text size="sm" c="red">
                  KI-Auswertung fehlgeschlagen: {d.ki.fehler}
                </Text>
              ) : (
                <Text size="sm" c="dimmed">
                  Die KI wertet jede Abgabe automatisch aus (eigener KI-Zugang, ohne Namen).
                </Text>
              )}
            </Group>
            {(offen > 0 || d.ki.fehler) && (
              <Button size="xs" variant="light" leftSection={<IconSparkles size={14} />} disabled={laeuft || d.ki.laeuft} onClick={() => void auswerten()}>
                Jetzt auswerten ({offen})
              </Button>
            )}
          </Group>
          <Group justify="space-between">
            <Group gap="xs">
              {zuEntscheiden > 0 ? (
                <Button size="xs" color="orange" onClick={() => setEntscheiden(true)} data-zu-entscheiden>
                  {zuEntscheiden} Antwort{zuEntscheiden === 1 ? '' : 'en'} zu entscheiden
                </Button>
              ) : (
                <Text size="sm" c="dimmed">
                  Nichts zu entscheiden.
                </Text>
              )}
              {kiUnbestaetigt > 0 && (
                <Tooltip label="Bis zur Bestätigung sehen die Lernenden weder Punkte noch Note, nur den Hinweis „wird noch geprüft“. Einzelne Urteile lassen sich in der Durchsicht ändern.">
                  <Button
                    size="xs"
                    color="violet"
                    variant="light"
                    leftSection={<IconCheck size={14} />}
                    disabled={laeuft || d.ki.laeuft}
                    onClick={() => void kiBestaetigen()}
                    data-ki-bestaetigen
                  >
                    Alle KI-Urteile bestätigen ({kiUnbestaetigt})
                  </Button>
                </Tooltip>
              )}
              {kiVerdacht > 0 && (
                <Badge color="red" variant="light" leftSection={<IconAlertTriangle size={12} />} data-ki-verdacht>
                  {kiVerdacht} Antwort{kiVerdacht === 1 ? '' : 'en'} mit Anweisungen an die KI – bitte prüfen
                </Badge>
              )}
              {(d.einstellungen.art ?? 'Vokabeltest') === 'Vokabeltest' && <AkzeptierteAlternativenKnopf sprache={d.einstellungen.zielsprache ?? ''} />}
              {d.ohneIserv && d.status !== 'beendet' && (
                <Tooltip label="Nur mit Konto: Ergebnisse stehen bei den Lernenden unter „Meine Ergebnisse“. Gäste geben nur ihren Namen ein.">
                  <Switch
                    size="sm"
                    label="auch Gäste (mit Namen)"
                    checked={d.einstellungen.gaeste !== false}
                    onChange={(e) => void status(e.currentTarget.checked ? 'gaeste' : 'nurKonto')}
                    data-gaeste-schalter
                  />
                </Tooltip>
              )}
            </Group>
            <Group gap="xs">
              <Text size="sm" c="dimmed">
                {d.ergebnisSichtbar
                  ? kiUnbestaetigt + zuEntscheiden + offen > 0
                    ? 'Freigegeben – Punkte und Note erst nach Bestätigung aller KI-Urteile'
                    : 'Ergebnisse für die Lernenden sichtbar'
                  : 'Ergebnisse und Lösungen erscheinen nach dem Beenden oder Freigeben des Tests'}
              </Text>
              <Button
                size="xs"
                variant="light"
                onClick={() => void status(d.einstellungen.ergebnisFrei ? 'zurueckhalten' : 'freigeben')}
                data-ergebnis-freigeben
              >
                {d.einstellungen.ergebnisFrei ? 'Freigabe zurücknehmen' : 'Ergebnisse jetzt freigeben'}
              </Button>
            </Group>
          </Group>
        </Stack>
      </Card>
      <Group justify="space-between">
        <Button
          variant="subtle"
          leftSection={listeOffen ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
          onClick={() => setListeOffen(!listeOffen)}
          data-namensliste-knopf
        >
          Teilnehmende ({d.teilnahmen.length})
        </Button>
        <Group gap="xs">
          <Tooltip label={verdeckt ? 'Namen zeigen' : 'Namen ausblenden (z. B. an der Tafel)'}>
            <ActionIcon variant="light" onClick={() => setVerdeckt(!verdeckt)} aria-label={verdeckt ? 'Namen zeigen' : 'Namen ausblenden'} data-namen-verdecken>
              {verdeckt ? <IconEye size={16} /> : <IconEyeOff size={16} />}
            </ActionIcon>
          </Tooltip>
          <Export d={d} />
        </Group>
      </Group>
      <Collapse expanded={listeOffen}>
        <Table striped highlightOnHover data-namensliste data-karten>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Name</Table.Th>
              <Table.Th>Fassung</Table.Th>
              <Table.Th>Stand</Table.Th>
              <Table.Th>Punkte</Table.Th>
              <Table.Th>Note</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {d.teilnahmen.map((t, i) => (
              <Table.Tr key={t.id} style={{ cursor: t.beginn ? 'pointer' : undefined }} onClick={() => t.beginn && setDurchsicht(t.id)}>
                <Table.Td>
                  {nameVon(t, i)}
                  {!verdeckt && t.benutzer && (
                    <Text size="xs" c="dimmed">
                      {t.benutzer}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>{t.variante}</Table.Td>
                <Table.Td>
                  {t.beginn === 0 ? (
                    <Badge color="yellow">wartet</Badge>
                  ) : !t.abgabe ? (
                    <Badge color="blue">schreibt</Badge>
                  ) : t.grund === 'verlassen' ? (
                    <Tooltip label="Hat die Seite verlassen – automatisch abgegeben">
                      {/* Ohne Uhrzeit (23.10.2026, Nachprüfung des Schulträgers): der Zeitpunkt steht im Aufsichtsvermerk */}
                      <Badge color="red">verlassen</Badge>
                    </Tooltip>
                  ) : (
                    <Badge color={t.grund === 'zeit' ? 'orange' : 'green'}>
                      {t.grund === 'zeit' ? 'Zeit abgelaufen' : t.grund === 'lehrkraft' ? 'beendet' : 'abgegeben'}
                    </Badge>
                  )}
                  <VorfallAbzeichen vorfaelle={t.vorfaelle} />
                </Table.Td>
                <Table.Td>
                  {t.abgabe ? `${t.punkte}/${t.max}` : '–'}
                  {t.offen + t.zuEntscheiden > 0 && (
                    <Badge ml="xs" size="sm" color="orange">
                      {t.offen + t.zuEntscheiden} zu prüfen
                    </Badge>
                  )}
                </Table.Td>
                <Table.Td>{t.note ?? '–'}</Table.Td>
                <Table.Td>
                  {t.beginn === 0 && (
                    <Tooltip label="Entfernen (z. B. vertippter Name)">
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="red"
                        onClick={(e) => {
                          e.stopPropagation()
                          void senden(`/server/onlinetest/${id}/entfernen`, { teilnahme: t.id }).then(laden, (er: unknown) => notifyError(er))
                        }}
                        aria-label="Entfernen"
                      >
                        <IconX size={14} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        {d.fehlend.length > 0 && !verdeckt && (
          <Text size="sm" c="dimmed" mt="xs">
            Noch nicht beigetreten: {d.fehlend.map((f) => f.name || f.benutzer).join(', ')}
          </Text>
        )}
      </Collapse>
      {durchsicht && (
        <Durchsicht
          test={d}
          t={d.teilnahmen.find((x) => x.id === durchsicht)!}
          name={nameVon(
            d.teilnahmen.find((x) => x.id === durchsicht)!,
            d.teilnahmen.findIndex((x) => x.id === durchsicht)
          )}
          schliessen={() => setDurchsicht(null)}
          geaendert={laden}
        />
      )}
      {entscheiden && <Entscheidungen test={d} verdeckt={verdeckt} schliessen={() => setEntscheiden(false)} geaendert={laden} />}
      {warnung && (
        <Modal opened onClose={() => setWarnung(null)} title={warnung === 'beendet' ? 'Test beenden?' : 'Ergebnisse freigeben?'} data-ki-warnung>
          <Stack>
            <Alert color="orange" variant="light" icon={<IconAlertTriangle size={16} />}>
              <Stack gap={4}>
                {kiUnbestaetigt > 0 && (
                  <Text size="sm" fw={600} data-warnung-ki-anzahl={kiUnbestaetigt}>
                    {kiUnbestaetigt} KI-Urteil{kiUnbestaetigt === 1 ? '' : 'e'} noch nicht bestätigt
                  </Text>
                )}
                {zuEntscheiden > 0 && (
                  <Text size="sm" fw={600}>
                    {zuEntscheiden} Antwort{zuEntscheiden === 1 ? '' : 'en'} noch zu entscheiden
                  </Text>
                )}
                {offen > 0 && (
                  <Text size="sm" fw={600}>
                    {offen} Antwort{offen === 1 ? '' : 'en'} noch nicht bewertet
                  </Text>
                )}
                <Text size="sm">
                  Die Lernenden sehen Punkte, Note und Richtig/Falsch erst, wenn alle KI-Urteile bestätigt und alle Entscheidungen getroffen sind – bis
                  dahin nur den Hinweis, dass das Ergebnis noch geprüft wird.
                </Text>
                {warnung === 'beendet' && (
                  <Text size="sm" c="dimmed">
                    Wer noch schreibt, gibt mit dem zuletzt gesicherten Stand ab.
                  </Text>
                )}
              </Stack>
            </Alert>
            <Group justify="flex-end" gap="xs">
              <Button variant="subtle" color="gray" onClick={() => setWarnung(null)}>
                Abbrechen
              </Button>
              <Button
                variant="light"
                onClick={() => {
                  const w = warnung
                  setWarnung(null)
                  void statusSenden(w)
                }}
                data-warnung-trotzdem
              >
                {warnung === 'beendet' ? 'Trotzdem beenden' : 'Trotzdem freigeben'}
              </Button>
              <Button variant="light" color="orange" onClick={kiPruefen} data-warnung-pruefen>
                KI-Urteile jetzt prüfen
              </Button>
              {kiUnbestaetigt > 0 && (
                <Button
                  color="violet"
                  leftSection={<IconCheck size={14} />}
                  disabled={laeuft || d.ki.laeuft}
                  onClick={() => {
                    const w = warnung
                    setWarnung(null)
                    void kiBestaetigen().then((ok) => (ok ? statusSenden(w) : undefined))
                  }}
                  data-warnung-bestaetigen
                >
                  {warnung === 'beendet' ? 'Alle bestätigen und beenden' : 'Alle bestätigen und freigeben'}
                </Button>
              )}
            </Group>
          </Stack>
        </Modal>
      )}
      {umbenennen != null && (
        <Modal opened onClose={() => setUmbenennen(null)} title="Test umbenennen">
          <Stack>
            <TextInput value={umbenennen} onChange={(e) => setUmbenennen(e.currentTarget.value)} data-autofocus />
            <Button
              disabled={!umbenennen.trim()}
              onClick={() =>
                void senden(`/server/onlinetest/${id}/umbenennen`, { titel: umbenennen }).then(
                  () => (setUmbenennen(null), laden()),
                  (e: unknown) => notifyError(e)
                )
              }
            >
              Speichern
            </Button>
          </Stack>
        </Modal>
      )}
    </Stack>
  )
}

const PRUEF_TEXT = { kleinerFehler: 'kleiner Fehler – trotzdem Punkt?', sinnvoll: 'andere, sinnvolle Antwort – akzeptieren?' }

/** Eine Bewertungseinheit: Antworten mit Lösung, Hinweis der KI und die Entscheidung der Lehrkraft */
/** Handschrift einer Teilnahme: je Feld die Schriftbilder mit dem erkannten Text */
type Tinte = Record<string, { bild: string; text: string; unsicher: boolean }[]>

function EinheitZeile({
  test,
  t,
  e,
  urteil,
  tinte
}: {
  test: TestDetail
  t: Teilnahme
  e: Einheit
  urteil: (einheit: string, richtig: boolean, punkte?: number) => void
  tinte?: Tinte
}): React.JSX.Element {
  const f = test.fassungen[t.varianteNr]
  const felder = useMemo(() => felderVon(f), [f])
  const b = t.bewertung[e.id]
  const offen = b?.pruefen && b.quelle !== 'lehrkraft'
  const farbe = offen ? 'orange' : b?.status === 'richtig' ? 'green' : b?.status === 'falsch' ? 'red' : 'orange'
  return (
    <Group align="start" wrap="nowrap" gap="sm" data-einheit={e.id}>
      <Stack gap={2} align="center">
        <Badge color={farbe} w={96} variant={b?.quelle === 'lehrkraft' ? 'filled' : 'light'}>
          {b ? (b.status === 'ki' ? 'KI offen' : b.status === 'lehrkraft' ? 'prüfen' : offen ? 'entscheiden' : `${b.punkte}/${e.punkte}`) : '–'}
        </Badge>
        {/* Vorläufig bis Bestätigung (22.10.2026): von der KI bewertet, noch nicht bestätigt */}
        {b?.quelle === 'ki' && b.unbestaetigt && (
          <Tooltip label="Von der KI bewertet – für die Lernenden vorläufig bis zur Bestätigung oder Änderung.">
            <Badge color="violet" variant="outline" size="xs" w={96} data-ki-unbestaetigt>
              KI · unbestätigt
            </Badge>
          </Tooltip>
        )}
      </Stack>
      <Stack gap={0} style={{ flex: 1 }}>
        {b?.kiVerdacht && (
          <Text size="xs" c="red.8" fw={600} data-ki-verdacht-antwort>
            Enthält Anweisungen an die KI – bitte prüfen.
          </Text>
        )}
        {e.felder.map((id) => {
          const x = felder.get(id)
          return (
            <Text key={id} size="sm">
              {x?.feld.beschriftung ? `${x.feld.beschriftung}: ` : ''}
              <b>{antwortAlsText(t.antworten[id], x?.feld.optionen) || '—'}</b>
              <Text span size="xs" c="dimmed">
                {'  '}Lösung: {loesungAlsText(f.loesungen[id], x?.feld.optionen) || '(frei – Lehrkraft)'}
              </Text>
            </Text>
          )
        })}
        {e.felder.flatMap((id) => tinte?.[id] ?? []).length > 0 && (
          <Group gap={6} mt={4} data-tinte>
            {e.felder
              .flatMap((id) => tinte?.[id] ?? [])
              .map((x, i) => (
                <Tooltip key={i} label={`erkannt als: ${x.text || '—'}${x.unsicher ? ' (unsicher)' : ''}`}>
                  <img
                    src={x.bild}
                    alt={`Handschrift: ${x.text}`}
                    style={{ height: 34, background: '#fff', border: `1px solid ${x.unsicher ? '#f08c00' : '#ced4da'}`, borderRadius: 4 }}
                  />
                </Tooltip>
              ))}
            <Text size="xs" c="dimmed">
              Handschrift
            </Text>
          </Group>
        )}
        {b?.pruefen && (
          <Text size="xs" c="orange.8" fw={600}>
            {PRUEF_TEXT[b.pruefen]}
            {b.quelle === 'lehrkraft' ? (b.status === 'richtig' ? ' – akzeptiert' : ' – nicht akzeptiert') : ''}
          </Text>
        )}
        {/* Schon einmal als richtig akzeptiert (10.10.2026): ein Klick akzeptiert erneut – entschieden wird trotzdem hier */}
        {offen && b?.schonAkzeptiert ? (
          <Group gap={6} mt={2}>
            <Button size="compact-xs" color="green" variant="light" leftSection={<IconCheck size={12} />} onClick={() => urteil(e.id, true)} data-wieder-akzeptieren>
              Wieder akzeptieren
            </Button>
          </Group>
        ) : null}
        {b?.hinweis && (
          <Text size="xs" c={b.quelle === 'ki' ? 'violet' : 'dimmed'}>
            {b.quelle === 'ki' && !b.hinweis.startsWith('KI') ? 'KI: ' : ''}
            {b.hinweis}
          </Text>
        )}
      </Stack>
      {e.punkte > 1 && f.loesungen[e.loesung ?? e.felder[0]]?.art === 'lehrkraft' ? (
        <ZahlFeld
          size="xs"
          w={80}
          min={0}
          max={e.punkte}
          step={1}
          defaultValue={b?.punkte ?? 0}
          onBlur={(ev) => urteil(e.id, true, Number(ev.currentTarget.value))}
        />
      ) : (
        <Group gap={2} wrap="nowrap">
          <Tooltip label={offen ? 'Akzeptieren (ganzer Punkt)' : 'richtig'}>
            <ActionIcon color="green" variant={b?.status === 'richtig' ? 'filled' : 'light'} onClick={() => urteil(e.id, true)} aria-label="richtig">
              <IconCheck size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label={offen ? 'Nicht akzeptieren' : 'falsch'}>
            <ActionIcon color="red" variant={b?.status === 'falsch' && !offen ? 'filled' : 'light'} onClick={() => urteil(e.id, false)} aria-label="falsch">
              <IconX size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      )}
    </Group>
  )
}

function Durchsicht({
  test,
  t,
  name,
  schliessen,
  geaendert
}: {
  test: TestDetail
  t: Teilnahme
  name: string
  schliessen: () => void
  geaendert: () => void
}): React.JSX.Element {
  const f = test.fassungen[t.varianteNr]
  // Einheiten als „Aufgabe.Nummer" für den Verlauf der Bewertung
  const einheitNamen = new Map(
    f.aufgaben.flatMap((a, ai) => f.einheiten.filter((e) => e.aufgabe === a.id).map((e, ei) => [e.id, `${ai + 1}.${ei + 1}`] as const))
  )
  const [blatt, setBlatt] = useState(false)
  const [tinte, setTinte] = useState<Tinte>({})
  useEffect(() => {
    void senden<{ tinte: { feld: string; bild: string; text: string; unsicher: boolean }[] }>(`/server/onlinetest/${test.id}/tinte`, { teilnahme: t.id })
      .then((r) => {
        const m: Tinte = {}
        for (const x of r.tinte) (m[x.feld] ??= []).push(x)
        setTinte(m)
      })
      .catch(() => undefined)
  }, [test.id, t.id])
  if (blatt && blattMoeglich(test, t)) {
    const a = abgabeVon(test, t, name)
    return (
      <Modal opened onClose={schliessen} title={`${name} · als Blatt`} size="auto" data-blatt-modal>
        <Group mb="sm" gap="xs">
          <Button variant="subtle" onClick={() => setBlatt(false)}>
            ← Zur Durchsicht
          </Button>
          <Button
            variant="light"
            leftSection={<IconPrinter size={14} />}
            onClick={() => void window.api.exporter.print(abgabenHtml(test.einstellungen.blatt!, [a])).catch((e: unknown) => notifyError(e))}
          >
            Drucken
          </Button>
          <Button
            variant="light"
            onClick={() =>
              void window.api.exporter.pdf(abgabenHtml(test.einstellungen.blatt!, [a]), `${dateiName(test)} ${name}.pdf`).catch((e: unknown) => notifyError(e))
            }
          >
            PDF
          </Button>
        </Group>
        <div style={{ overflowX: 'auto' }}>
          <Text size="xs" c="dimmed" mb={4}>
            Ein Klick auf ein Zeichen ändert die Bewertung: ✓ richtig · (✓) knapp richtig · ✗ falsch · ? zu allgemein.
          </Text>
          <AbgabeBlatt
            kopf={test.einstellungen.blatt!}
            {...a}
            aendern={(einheit, zeichen) =>
              void senden(`/server/onlinetest/${test.id}/korrektur`, { teilnahme: t.id, einheit, zeichen }).then(geaendert, (e: unknown) => notifyError(e))
            }
          />
        </div>
      </Modal>
    )
  }
  const urteil = (einheit: string, richtig: boolean, punkte?: number): void =>
    void senden(`/server/onlinetest/${test.id}/korrektur`, { teilnahme: t.id, einheit, richtig, ...(punkte != null ? { punkte } : {}) }).then(
      geaendert,
      (e: unknown) => notifyError(e)
    )
  return (
    <Modal opened onClose={schliessen} title={`${name} · Fassung ${t.variante} · ${t.punkte}/${t.max} Punkte`} size="xl">
      <Stack>
        {!t.abgabe && (
          <Button
            variant="light"
            color="orange"
            onClick={() => void senden(`/server/onlinetest/${test.id}/abschliessen`, { teilnahme: t.id }).then(geaendert, (e: unknown) => notifyError(e))}
          >
            Für diese Person jetzt abgeben
          </Button>
        )}
        <Group justify="space-between">
          <Text size="xs" c="dimmed">
            Jede Antwort lässt sich nachträglich umentscheiden – auch nach dem Ende des Tests: ✓ gibt den ganzen Punkt, ✗ nimmt ihn.
          </Text>
          {/* Verlauf der Bewertung (23.10.2026, Prüfung des Schulträgers): KI-Vorschläge und Entscheidungen dieser Person */}
          <BewertungsVerlauf pfad={`/server/onlinetest/${test.id}/spur?teilnahme=${encodeURIComponent(t.id)}`} einheitName={(eid) => einheitNamen.get(eid) ?? eid} />
          <Tooltip
            label={
              blattMoeglich(test, t) ? 'Der ganze Test als DIN-A4-Blatt mit den Eingaben' : 'Nur für Onlinetests, die ab dem 02.10.2026 abends angelegt wurden'
            }
          >
            <Button size="xs" variant="light" disabled={!blattMoeglich(test, t)} onClick={() => setBlatt(true)} data-als-blatt>
              Als Blatt ansehen
            </Button>
          </Tooltip>
        </Group>
        {f.aufgaben.map((a, ai) => (
          <Card key={a.id} withBorder padding="sm">
            <Text fw={700} mb={4}>
              {ai + 1}. {a.titel}
            </Text>
            <Stack gap={6}>
              {f.einheiten
                .filter((e) => e.aufgabe === a.id)
                .map((e) => (
                  <EinheitZeile key={e.id} test={test} t={t} e={e} urteil={urteil} tinte={tinte} />
                ))}
            </Stack>
          </Card>
        ))}
      </Stack>
    </Modal>
  )
}

/** Alle von der KI markierten Antworten aller Lernenden auf einen Blick */
function Entscheidungen({
  test,
  verdeckt,
  schliessen,
  geaendert
}: {
  test: TestDetail
  verdeckt: boolean
  schliessen: () => void
  geaendert: () => void
}): React.JSX.Element {
  const [alle, setAlle] = useState(false)
  // Gebündelt nach Fehlerart (06.10.2026, Standard) oder wie bisher der Reihe nach
  const [ansicht, setAnsicht] = useState<'fehler' | 'personen'>('fehler')
  const [laeuft, setLaeuft] = useState<string | null>(null)
  const [offen, setOffen] = useState<Set<string>>(new Set())
  // „Im Test ansehen": Abgabe als Blatt, die Stelle hervorgehoben (06.10.2026)
  const [imBlatt, setImBlatt] = useState<{ teilnahme: string; einheit: string } | null>(null)
  const faelle: Fall<{ t: Teilnahme; e: Einheit; name: string }>[] = test.teilnahmen.flatMap((t, i) => {
    const f = test.fassungen[t.varianteNr]
    const felder = felderVon(f)
    return f.einheiten
      .filter((e) => {
        const b = t.bewertung[e.id]
        return b?.pruefen && (alle || b.quelle !== 'lehrkraft')
      })
      .map((e) => {
        const b = t.bewertung[e.id]!
        return {
          schluessel: `${t.id}|${e.id}`,
          antwort: e.felder.map((id) => antwortAlsText(t.antworten[id], felder.get(id)?.feld.optionen)).join(' … '),
          loesung: e.felder.map((id) => loesungAlsText(f.loesungen[id], felder.get(id)?.feld.optionen)).join(' … '),
          fehlerGruppe: b.fehlerGruppe,
          fehlerArt: b.fehlerArt,
          pruefen: b.pruefen,
          daten: { t, e, name: verdeckt ? `Person ${i + 1}` : t.name }
        }
      })
  })
  const gruppen = useMemo(() => buendeln(faelle), [JSON.stringify(faelle.map((x) => [x.schluessel, x.antwort, x.fehlerArt]))]) // eslint-disable-line react-hooks/exhaustive-deps
  const urteil = (t: Teilnahme, einheit: string, richtig: boolean): Promise<unknown> =>
    senden(`/server/onlinetest/${test.id}/korrektur`, { teilnahme: t.id, einheit, richtig })
  /** Viele auf einmal – nacheinander (dieselbe Teilnahme darf nicht gleichzeitig geschrieben werden) */
  const alleUrteilen = async (kennung: string, liste: typeof faelle, richtig: boolean): Promise<void> => {
    setLaeuft(kennung)
    try {
      for (const f of liste) await urteil(f.daten.t, f.daten.e.id, richtig)
      notifySuccess(`${liste.length} Antwort${liste.length === 1 ? '' : 'en'} ${richtig ? 'akzeptiert' : 'nicht akzeptiert'}.`)
    } catch (er) {
      notifyError(er)
    } finally {
      setLaeuft(null)
      geaendert()
    }
  }
  const knoepfe = (kennung: string, liste: typeof faelle, klein = false): React.JSX.Element => (
    <Group gap={4} wrap="nowrap">
      <Button
        size={klein ? 'compact-xs' : 'xs'}
        color="green"
        variant="light"
        leftSection={<IconCheck size={14} />}
        loading={laeuft === `${kennung}:ja`}
        disabled={Boolean(laeuft)}
        onClick={() => void alleUrteilen(`${kennung}:ja`, liste, true)}
        data-alle-akzeptieren={kennung}
      >
        {liste.length > 1 ? `alle ${liste.length} akzeptieren` : 'akzeptieren'}
      </Button>
      <Button
        size={klein ? 'compact-xs' : 'xs'}
        color="red"
        variant="light"
        leftSection={<IconX size={14} />}
        loading={laeuft === `${kennung}:nein`}
        disabled={Boolean(laeuft)}
        onClick={() => void alleUrteilen(`${kennung}:nein`, liste, false)}
        data-alle-ablehnen={kennung}
      >
        {liste.length > 1 ? 'alle nicht' : 'nicht'}
      </Button>
    </Group>
  )
  const zeile = (f: (typeof faelle)[number], mitName = true): React.JSX.Element => (
    <Card key={f.schluessel} withBorder padding="xs">
      <Group justify="space-between" wrap="nowrap" mb={mitName ? 4 : 0}>
        {mitName ? (
          <Text size="xs" c="dimmed">
            {f.daten.name} · {test.fassungen[f.daten.t.varianteNr].aufgaben.find((a) => a.id === f.daten.e.aufgabe)?.titel}
          </Text>
        ) : (
          <span />
        )}
        {blattMoeglich(test, f.daten.t) && (
          <Tooltip label="Im Test ansehen">
            <ActionIcon
              size="sm"
              variant="subtle"
              onClick={() => setImBlatt({ teilnahme: f.daten.t.id, einheit: f.daten.e.id })}
              aria-label="Im Test ansehen"
              data-im-test-ansehen
            >
              <IconFileText size={16} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>
      <EinheitZeile
        test={test}
        t={f.daten.t}
        e={f.daten.e}
        urteil={(einheit, richtig) => void urteil(f.daten.t, einheit, richtig).then(geaendert, (er: unknown) => notifyError(er))}
      />
    </Card>
  )
  const umschalten = (k: string): void =>
    setOffen((o) => {
      const n = new Set(o)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })
  const blattT = imBlatt ? test.teilnahmen.find((x) => x.id === imBlatt.teilnahme) : undefined
  if (imBlatt && blattT) {
    const nr = test.teilnahmen.indexOf(blattT)
    const name = verdeckt ? `Person ${nr + 1}` : blattT.name
    const entschieden = blattT.bewertung[imBlatt.einheit]?.quelle === 'lehrkraft'
    return (
      <Modal opened onClose={schliessen} title={`${name} · im Test`} size="auto" data-blatt-fokus>
        <Group mb="sm" gap="xs" justify="space-between">
          <Button variant="subtle" onClick={() => setImBlatt(null)} data-zurueck-entscheiden>
            ← Zurück zu „Zu entscheiden"
          </Button>
          <Text size="sm" c="dimmed">
            {entschieden ? 'Entschieden – das Zeichen steht im Blatt.' : 'Die markierte Stelle: ✓ gibt den Punkt, ✗ nicht.'}
          </Text>
        </Group>
        <div style={{ overflowX: 'auto' }}>
          <AbgabeBlatt
            kopf={test.einstellungen.blatt!}
            {...abgabeVon(test, blattT, name)}
            fokus={imBlatt.einheit}
            entscheiden={(richtig) =>
              void urteil(blattT, imBlatt.einheit, richtig).then(
                () => {
                  geaendert()
                  // Zurück zur Liste – die nächste Entscheidung wartet
                  setImBlatt(null)
                },
                (er: unknown) => notifyError(er)
              )
            }
          />
        </div>
      </Modal>
    )
  }
  return (
    <Modal opened onClose={schliessen} title="Zu entscheiden" size="xl">
      <Stack>
        <Text size="sm" c="dimmed">
          Kleine Fehler und von der Lösung abweichende, sinnvolle Antworten – bis zur Entscheidung 0 Punkte. Gebündelt nach der Art des Fehlers: gleiche Fehler
          lassen sich gemeinsam entscheiden.
        </Text>
        <Group justify="space-between">
          <SegmentedControl
            size="xs"
            value={ansicht}
            onChange={(v) => setAnsicht(v as 'fehler' | 'personen')}
            data={[
              { value: 'fehler', label: 'Nach Fehlerart' },
              { value: 'personen', label: 'Der Reihe nach' }
            ]}
            data-entscheiden-ansicht
          />
          <Switch size="xs" label="auch schon entschiedene" checked={alle} onChange={(e) => setAlle(e.currentTarget.checked)} />
        </Group>
        {faelle.length === 0 && <Text c="dimmed">Alles entschieden.</Text>}
        {ansicht === 'personen'
          ? faelle.map((f) => zeile(f))
          : gruppen.map((g) => (
              <Card key={g.gruppe} withBorder padding="sm" radius="md" data-fehlergruppe={g.gruppe}>
                <Group justify="space-between" mb="xs" wrap="nowrap">
                  <Group gap={6}>
                    <Title order={5}>{g.name}</Title>
                    <Badge variant="light">{g.anzahl}</Badge>
                  </Group>
                  {knoepfe(
                    `g:${g.gruppe}`,
                    g.arten.flatMap((a) => a.buendel.flatMap((b) => b.faelle))
                  )}
                </Group>
                <Stack gap="xs">
                  {g.arten.map((a) => (
                    <Stack key={a.art} gap={6} pl="sm" style={{ borderLeft: '3px solid var(--mantine-color-orange-4)' }} data-fehlerart={a.art}>
                      <Group justify="space-between" wrap="nowrap">
                        <Text size="sm" fw={600}>
                          {a.art}{' '}
                          <Text span size="xs" c="dimmed">
                            ({a.anzahl})
                          </Text>
                        </Text>
                        {a.buendel.length > 1 &&
                          knoepfe(
                            `a:${g.gruppe}:${a.art}`,
                            a.buendel.flatMap((b) => b.faelle),
                            true
                          )}
                      </Group>
                      {a.buendel.map((b) => {
                        const k = `b:${g.gruppe}:${a.art}:${b.titel}`
                        if (b.faelle.length === 1) return zeile(b.faelle[0])
                        return (
                          <Card key={k} withBorder padding="xs" bg="var(--mantine-color-orange-light)" data-gleicher-fehler={b.faelle.length}>
                            <Group justify="space-between" wrap="nowrap" align="start">
                              <div style={{ minWidth: 0 }}>
                                <Text size="sm" fw={600}>
                                  {b.titel} · {b.faelle.length}×
                                </Text>
                                <Text size="xs" c="dimmed" lineClamp={2}>
                                  {b.faelle.map((f) => f.daten.name).join(', ')}
                                </Text>
                                <Button
                                  variant="subtle"
                                  size="compact-xs"
                                  px={0}
                                  onClick={() => umschalten(k)}
                                  leftSection={offen.has(k) ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
                                >
                                  {offen.has(k) ? 'einzeln ausblenden' : 'einzeln ansehen'}
                                </Button>
                              </div>
                              {knoepfe(k, b.faelle, true)}
                            </Group>
                            <Collapse expanded={offen.has(k)}>
                              <Stack gap={6} mt="xs">
                                {b.faelle.map((f) => zeile(f))}
                              </Stack>
                            </Collapse>
                          </Card>
                        )
                      })}
                    </Stack>
                  ))}
                </Stack>
              </Card>
            ))}
      </Stack>
    </Modal>
  )
}

// ---------------------------------------------------------------- Lerngruppen

interface Gruppe {
  id: string
  name: string
  fach: string
  iserv_gruppe: string
  mitglieder: string[]
  anzahl: number
}

interface Historie {
  gruppe: Gruppe
  mitglieder: { name: string; benutzer: string }[]
  tests: { id: string; titel: string; datum: string; teilnehmer: number; offen: number; durchschnitt: number | null; verteilung: number[] }[]
  schueler: { name: string; benutzer: string; tests: number; durchschnitt: number; prozent: number }[]
}

/**
 * Lerngruppen (10.10.2026, Entscheidung der Lehrkraft): angelegt wird nur noch in „Meine Klassen“ (dort „+ Lerngruppe
 * anlegen“ und „Aus IServ übernehmen“, meineklassen/LerngruppeAnlegen.tsx). Hier bleiben Liste und Historie.
 */
function Lerngruppen(): React.JSX.Element {
  const [d, setD] = useState<{ gruppen: Gruppe[] } | null>(null)
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  const laden = useCallback(() => {
    void holen<NonNullable<typeof d>>('/server/lerngruppen')
      .then(setD)
      .catch((e: unknown) => notifyError(e))
  }, [])
  useEffect(laden, [laden])
  if (gewaehlt) return <GruppenHistorie id={gewaehlt} zurueck={() => (setGewaehlt(null), laden())} />
  return (
    <Stack>
      {!d && <Loader />}
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }}>
        {d?.gruppen.map((g) => (
          <Card key={g.id} withBorder style={{ cursor: 'pointer' }} onClick={() => setGewaehlt(g.id)}>
            <Text fw={700}>{g.name}</Text>
            <Text size="sm" c="dimmed">
              {[fachSchreibweise(g.fach), g.iserv_gruppe ? `IServ: ${g.iserv_gruppe}` : '', `${g.anzahl} Schüler/innen angemeldet`].filter(Boolean).join(' · ')}
            </Text>
          </Card>
        ))}
      </SimpleGrid>
      <Text size="sm" c="dimmed" data-lerngruppen-hinweis>
        {d?.gruppen.length === 0 ? 'Noch keine Lerngruppe. ' : ''}Lerngruppen entstehen in der App „Meine Klassen“ (aus IServ oder von Hand).{' '}
        <Anchor component="button" type="button" size="sm" onClick={() => openModule('meineklassen')} data-zu-meine-klassen>
          Zu „Meine Klassen“
        </Anchor>
      </Text>
    </Stack>
  )
}

function Verteilung({ werte }: { werte: number[] }): React.JSX.Element {
  const max = Math.max(1, ...werte)
  return (
    <Group gap={3} align="end" h={36} aria-label={`Notenverteilung ${werte.join(', ')}`}>
      {werte.map((n, i) => (
        <Tooltip key={i} label={`Note ${i + 1}: ${n}`}>
          <Stack gap={0} align="center">
            <div
              style={{
                width: 14,
                height: Math.max(2, (n / max) * 26),
                background: 'var(--mantine-primary-color-filled)',
                borderRadius: 2,
                opacity: n ? 1 : 0.25
              }}
            />
            <Text size="9px">{i + 1}</Text>
          </Stack>
        </Tooltip>
      ))}
    </Group>
  )
}

function GruppenHistorie({ id, zurueck }: { id: string; zurueck: () => void }): React.JSX.Element {
  const [h, setH] = useState<Historie | null>(null)
  useEffect(() => {
    void holen<Historie>(`/server/lerngruppen/${id}`)
      .then(setH)
      .catch((e: unknown) => notifyError(e))
  }, [id])
  if (!h) return <Loader />
  const loeschen = async (): Promise<void> => {
    if (!window.confirm(`Lerngruppe „${h.gruppe.name}" löschen? Die Onlinetests bleiben erhalten.`)) return
    await senden('/server/lerngruppen/loeschen', { id }).catch((e: unknown) => notifyError(e))
    zurueck()
  }
  return (
    <Stack>
      <Group justify="space-between">
        <Button variant="subtle" onClick={zurueck}>
          ← Alle Lerngruppen
        </Button>
        <ActionIcon color="red" variant="subtle" onClick={() => void loeschen()} aria-label="Lerngruppe löschen">
          <IconTrash size={18} />
        </ActionIcon>
      </Group>
      <Title order={3}>{h.gruppe.name}</Title>
      {/* Ohne Namensliste oben (10.10.2026, Entscheidung der Lehrkraft): die Namen stehen je Zeile in den Tabellen darunter */}
      <Text size="sm" c="dimmed">
        {h.mitglieder.length} {h.mitglieder.length === 1 ? 'Schülerin bzw. Schüler' : 'Schülerinnen und Schüler'} angemeldet
      </Text>
      <Title order={4}>Tests</Title>
      {h.tests.length === 0 ? (
        <Text c="dimmed">Noch keine Onlinetests in dieser Lerngruppe.</Text>
      ) : (
        <Table striped data-karten>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Datum</Table.Th>
              <Table.Th>Test</Table.Th>
              <Table.Th>Teilnehmer</Table.Th>
              <Table.Th>Ø Note</Table.Th>
              <Table.Th>Verteilung</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {h.tests.map((t) => (
              <Table.Tr key={t.id}>
                <Table.Td>{new Date(t.datum).toLocaleDateString('de-DE')}</Table.Td>
                <Table.Td>
                  {t.titel}
                  {t.offen > 0 && (
                    <Badge ml="xs" size="sm" color="orange">
                      {t.offen} offen
                    </Badge>
                  )}
                </Table.Td>
                <Table.Td>{t.teilnehmer}</Table.Td>
                <Table.Td>{t.durchschnitt?.toFixed(2).replace('.', ',') ?? '–'}</Table.Td>
                <Table.Td>
                  <Verteilung werte={t.verteilung} />
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      <Title order={4}>Schülerinnen und Schüler</Title>
      <Table striped data-karten>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Name</Table.Th>
            <Table.Th>Tests</Table.Th>
            <Table.Th>Ø Note</Table.Th>
            <Table.Th>Ø Prozent</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {h.schueler.map((s, i) => (
            <Table.Tr key={`${s.benutzer}-${s.name}-${i}`}>
              <Table.Td>{s.name}</Table.Td>
              <Table.Td>{s.tests}</Table.Td>
              <Table.Td>{s.durchschnitt.toFixed(2).replace('.', ',')}</Table.Td>
              <Table.Td>{s.prozent} %</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  )
}

/**
 * „Neuer Onlinetest" oben rechts (03.10.2026, Wunsch der Lehrkraft): einen gespeicherten Vokabeltest
 * wählen, dann derselbe Dialog wie im Vokabeltest – ohne Umweg über dessen Editor.
 */
/**
 * „Neuer Onlinetest" (05.10.2026 erweitert): Vokabeltest, Grammatiktest oder Lernzielkontrolle aus den
 * eigenen gespeicherten Dokumenten – dieselbe Durchführung wie über den Knopf im jeweiligen Editor.
 */
type NeuArt = 'vokabeltest' | 'grammatiktest' | 'lernzielkontrolle'
const NEU_ARTEN: { value: NeuArt; label: string; app: string; welche: string }[] = [
  { value: 'vokabeltest', label: 'Vokabeltest', app: 'Vokabeltest', welche: 'Welcher' },
  { value: 'grammatiktest', label: 'Grammatiktest', app: 'Grammatiktest', welche: 'Welcher' },
  { value: 'lernzielkontrolle', label: 'Lernzielkontrolle', app: 'Lernzielkontrolle', welche: 'Welche' }
]

/** Gespeicherte Vokabeltests, Grammatiktests und Lernzielkontrollen mit ihren Kennzahlen (06.10.2026) */
type VorlageMeta = { id: string; name: string; updatedAt?: string } & Partial<SavedTestStats & SavedGrammarTestStats & SavedKurztestStats>

const kurzDatum = (iso?: string): string => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '')

/**
 * Übersichtliche Auswahl (06.10.2026, Wunsch der Lehrkraft: statt einer langen Liste „ein paar Infos zum Test" – optionale
 * Vokabeln, Fassungen, Punkte auf wie vielen Vokabeln …): Suche, Fach-Filter und Karten mit den Kennzahlen.
 */
function VorlagenWahl({ art, liste, waehlen }: { art: NeuArt; liste: VorlageMeta[]; waehlen: (id: string) => void }): React.JSX.Element {
  const [suche, setSuche] = useState('')
  const [fach, setFach] = useState('alle')
  const faecher = [...new Set(liste.map((t) => t.subjectLabel).filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, 'de'))
  const q = suche.trim().toLowerCase()
  const sichtbar = liste.filter(
    (t) =>
      (fach === 'alle' || t.subjectLabel === fach) &&
      (!q || [t.name, t.subjectLabel, t.topics, t.thema, t.bezeichnung].filter(Boolean).join(' ').toLowerCase().includes(q))
  )
  const chip = (text: string, farbe = 'gray', titel?: string): React.JSX.Element => (
    <Badge key={text} size="sm" variant="light" color={farbe} title={titel} style={{ textTransform: 'none' }}>
      {text}
    </Badge>
  )
  const fassungen = (n?: number): string | null => (n && n > 1 ? `Fassungen ${'ABCDEF'.slice(0, n).split('').join(', ')}` : n === 1 ? 'eine Fassung' : null)
  const infos = (t: VorlageMeta): React.JSX.Element[] => {
    const aus: (React.JSX.Element | null)[] = []
    if (art === 'vokabeltest') {
      aus.push(
        t.hasTest === false ? chip('noch kein Test erstellt', 'red') : null,
        t.includedCount != null ? chip(`${t.totalPoints ?? 0} P. auf ${t.includedCount} von ${t.vocabCount ?? t.includedCount} Vokabeln`, 'blue') : null,
        fassungen(t.variantCount) ? chip(fassungen(t.variantCount)!) : null,
        t.taskCount ? chip(`${t.taskCount} Aufgabe${t.taskCount === 1 ? '' : 'n'}`) : null,
        t.optionalCount
          ? t.optionalIncluded
            ? chip(`${t.optionalIncluded} optionale mitgeprüft`, 'orange', 'Grau bzw. im Kasten gedruckte Vokabeln werden mit abgefragt')
            : chip('ohne optionale Vokabeln', 'teal', `${t.optionalCount} optionale Vokabeln werden nicht abgefragt`)
          : null,
        t.grade ? chip(`Klasse ${t.grade}`) : null
      )
    } else if (art === 'grammatiktest') {
      aus.push(
        t.topics ? chip(t.topics.length > 60 ? `${t.topics.slice(0, 58)} …` : t.topics, 'blue', t.topics) : null,
        t.taskCount != null ? chip(`${t.taskCount} Aufgabe${t.taskCount === 1 ? '' : 'n'} · ${t.points ?? 0} P.`) : null,
        t.minutes ? chip(`${t.minutes} Min.`) : null,
        fassungen(t.varianten) ? chip(fassungen(t.varianten)!) : null,
        t.graded === false ? chip('unbenotet', 'teal') : null,
        t.grade ? chip(`Klasse ${t.grade}`) : null
      )
    } else {
      aus.push(
        t.bezeichnung ? chip(t.bezeichnung, 'blue') : null,
        t.thema ? chip(t.thema.length > 50 ? `${t.thema.slice(0, 48)} …` : t.thema, 'gray', t.thema) : null,
        t.taskCount != null ? chip(`${t.taskCount} Aufgabe${t.taskCount === 1 ? '' : 'n'} · ${t.points ?? 0} P.`) : null,
        t.minutes ? chip(`${t.minutes} Min.`) : null,
        fassungen(t.varianten) ? chip(fassungen(t.varianten)!) : null,
        t.grade ? chip(`Klasse ${t.grade}`) : null
      )
    }
    return aus.filter((x): x is React.JSX.Element => Boolean(x))
  }
  return (
    <Stack gap="xs">
      <Group gap="xs" wrap="nowrap">
        <TextInput
          style={{ flex: 1 }}
          leftSection={<IconSearch size={14} />}
          placeholder="Name, Thema, Fach …"
          value={suche}
          onChange={(e) => setSuche(e.currentTarget.value)}
          data-vorlage-suche
        />
        {faecher.length > 1 && (
          <Select
            w={170}
            data={[{ value: 'alle', label: 'Alle Fächer' }, ...faecher.map((f) => ({ value: f, label: f }))]}
            value={fach}
            onChange={(v) => setFach(v ?? 'alle')}
            allowDeselect={false}
          />
        )}
      </Group>
      <ScrollArea.Autosize mah="55vh" type="auto">
        <Stack gap={6} pr={6} data-onlinetest-wahl>
          {sichtbar.length === 0 && (
            <Text c="dimmed" size="sm">
              Nichts gefunden.
            </Text>
          )}
          {sichtbar.map((t) => (
            <UnstyledButton
              key={t.id}
              onClick={() => waehlen(t.id)}
              disabled={art === 'vokabeltest' && t.hasTest === false}
              className="vorlage-karte"
              data-vorlage={t.id}
            >
              <Group justify="space-between" wrap="nowrap" gap="xs" mb={4}>
                <Text fw={600} size="sm" truncate>
                  {t.name}
                </Text>
                <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                  {[t.subjectLabel, kurzDatum(t.updatedAt)].filter(Boolean).join(' · ')}
                </Text>
              </Group>
              <Group gap={4}>{infos(t)}</Group>
            </UnstyledButton>
          ))}
        </Stack>
      </ScrollArea.Autosize>
    </Stack>
  )
}

function NeuerOnlinetest({ schliessen }: { schliessen: () => void }): React.JSX.Element {
  /*
   * Onlinetest für alle Fächer (10.10.2026, Entscheidung der Lehrkraft): Nur die Arten, deren App zu den eigenen Fächern
   * passt – eine Geschichtslehrkraft sieht Lernzielkontrollen, keine Vokabel- oder Grammatiktests (dieselbe Regel wie die
   * Leiste, shared/programmSichtbarkeit.ts). Ist keine der Apps sichtbar, bleiben alle Arten wählbar.
   */
  const sichtbar = useSichtbareProgramme()
  const arten = NEU_ARTEN.filter((a) => sichtbar.some((m) => m.id === a.value))
  const wahl = arten.length ? arten : NEU_ARTEN
  const [art, setArt] = useState<NeuArt>(wahl[0].value)
  const [liste, setListe] = useState<VorlageMeta[] | null>(null)
  const [doc, setDoc] = useState<TestDocument | null>(null)
  const [blatt, setBlatt] = useState<BlattQuelleOnline | null>(null)
  const [listName, setListName] = useState('')
  const { logoDataUrl, settings } = useAppSettings()
  useEffect(() => {
    setListe(null)
    const laden = art === 'vokabeltest' ? window.api.tests.list() : art === 'grammatiktest' ? window.api.grammarTests.list() : window.api.kurztests.list()
    void laden.then(
      (l: VorlageMeta[]) => setListe([...l].sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))),
      () => setListe([])
    )
  }, [art])
  if (doc) return <Erstellen doc={doc} listName={listName} schliessen={schliessen} />
  if (blatt) return <Erstellen blatt={blatt} schliessen={schliessen} />
  const name = NEU_ARTEN.find((a) => a.value === art)!
  const waehlen = async (id: string): Promise<void> => {
    if (art === 'vokabeltest') {
      const t = await window.api.tests.get(id)
      // Gespeicherte Vokabeltests: { vocab, settings, doc } – ältere/Test-Dateien: das Dokument selbst
      const p = t.payload as { doc?: TestDocument | null } & Partial<TestDocument>
      const d = p.doc ?? (p.variants ? (p as TestDocument) : null)
      if (!d) throw new Error('Dieser Vokabeltest ist noch nicht erstellt (nur eine Vokabelliste).')
      setListName(t.name)
      setDoc(d)
      return
    }
    if (art === 'grammatiktest') {
      const t = (await window.api.grammarTests.get(id)).payload as GrammarTest
      const ws = testToWorksheet(t)
      if (!ws.sheets.some((s) => s.blocks.some((b) => b.type === 'task'))) throw new Error('Dieser Grammatiktest hat noch keine Aufgaben.')
      setBlatt({
        art: 'Grammatiktest',
        fach: t.meta.subjectLabel,
        titel: t.meta.title || 'Grammatiktest',
        thema: t.meta.title || '',
        varianten: ws.sheets.map((s, i) => s.label || String.fromCharCode(65 + i)),
        fassungen: () => fassungenAusBlatt(ws, logoDataUrl ?? null, settings.schoolName)
      })
      return
    }
    const t = (await window.api.kurztests.get(id)).payload as Kurztest
    const ws = kurztestToWorksheetAlle(t, thresholdsForSubject(settings.gradeScale, t.meta.subjectId))
    if (!ws.sheets.some((s) => s.blocks.some((b) => b.type === 'task'))) throw new Error('Diese Lernzielkontrolle hat noch keine Aufgaben.')
    setBlatt({
      art: 'Lernzielkontrolle',
      fach: t.meta.subjectLabel,
      titel: t.meta.title || t.meta.thema || 'Lernzielkontrolle',
      thema: t.meta.thema || '',
      varianten: ws.sheets.map((s, i) => s.label || String.fromCharCode(65 + i)),
      fassungen: () => fassungenAusBlatt(ws, logoDataUrl ?? null, settings.schoolName)
    })
  }
  return (
    <Modal opened onClose={schliessen} title="Neuer Onlinetest" size="lg">
      <Stack>
        {wahl.length > 1 && (
          <SegmentedControl
            value={art}
            onChange={(v) => setArt(v as NeuArt)}
            data={wahl.map(({ value, label }) => ({ value, label }))}
            data-onlinetest-art
          />
        )}
        <Text size="sm" c="dimmed">
          {name.welche} {name.label} soll online geschrieben werden? Neue entstehen in der App „{name.app}“.
        </Text>
        {!liste && <Loader size="sm" />}
        {liste?.length === 0 && <Text c="dimmed">Noch nichts gespeichert.</Text>}
        {liste && liste.length > 0 && (
          <VorlagenWahl key={art} art={art} liste={liste} waehlen={(id) => void waehlen(id).catch((e: unknown) => notifyError(e))} />
        )}
      </Stack>
    </Modal>
  )
}
