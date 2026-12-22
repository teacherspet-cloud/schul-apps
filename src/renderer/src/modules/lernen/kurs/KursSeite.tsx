/**
 * Die Kursseite (09.10.2026, abgestimmt mit der Lehrkraft: „Kopf + Reiter") – EINE Seite für Sprachenlernen und
 * „Meine Klassen":
 *
 *  - Kopf: Kursname (Klasse + Sprache), „x % sicher", „aktiv diese Woche n/m", nächster Test, Handlungsbedarf (Klick →
 *    Überblick). Eingebettet in „Meine Klassen" entfällt der Kopf – dort zeigt die Fachansicht Klasse, Fach und Zahlen.
 *  - Reiter: Überblick · Vokabeln · Grammatik · Lernende · Einstellungen (⚙).
 *      Überblick: Lernstand als Säulen je Stufe, Units mit Balken (neueste offen), Handlungsbedarf des Kurses, Demnächst.
 *      Vokabeln: Abschnitte (Übersicht wie in „Meine Klassen"), hinzufügen/entfernen/wiederherstellen, Problemwörter.
 *      Grammatik: die Grammatik-Tabelle (KursGrammatik) mit „+ Aufgaben" / „Bearbeiten".
 *      Lernende: Tabelle, Details, Codes und Codezettel, Lernende eintragen.
 *      Einstellungen: Lernzeitraum, Testtermin, Wörter pro Tag, Spiele; Feineinstellungen im Expertenmodus.
 *  - Standardmodus: ohne Lehrwerk-Pfade, Fehlerquoten und Zählfeinheiten; der Expertenmodus zeigt alles.
 *  - Eingebettet (`nurReiter`): nur der Inhalt dieses Reiters – plus die Lernenden-Tabelle des Bereichs (Vokabeln bzw.
 *    Grammatik), damit „Meine Klassen" ohne Wechsel in Sprachenlernen auskommt.
 */
import { istSprechSprache, SprechenReiter } from '../../sprechen/SprechenReiter'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Collapse,
  Group,
  Loader,
  Menu,
  Modal,
  NumberInput,
  Progress,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Tabs,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconBook2,
  IconBooks,
  IconCalendarEvent,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconDots,
  IconEye,
  IconEyeOff,
  IconLayoutDashboard,
  IconPlus,
  IconPrinter,
  IconQrcode,
  IconSchool,
  IconSettings,
  IconTrash,
  IconUserPlus,
  IconUsers,
  IconX, IconMicrophone } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { abschnittStelle, nachBaenden, type AbschnittStatistik } from '@shared/kursAbschnitte'
import { BandGruppe, useBaendeOffen } from '../../../shared/components/BandCover'
import { empfehlung } from '@shared/grammatikBereiche'
import { useRueckweg } from '../../../shared/navigation'
import { useExperte } from '../../../shared/settingsStore'
import { notifyError, notifySuccess } from '../../../shared/util'
import { AlleOptionen, NurExperte, OptionenBereich } from '../../../shared/components/NurExperte'
import { KennzahlenKopf, type Kennzahl } from '../../../shared/components/KennzahlenKopf'
import { GeplantMarke } from '../../../shared/components/FreigabePlanen'
import { holen, senden } from '../../onlinetest/serverApi'
import { Zugang } from '../../onlinetest/OnlinetestModule'
import { Freigeben as GrammatikFreigeben, useEntwuerfe } from '../GrammatikTraining'
import { LernendeEintragen, ZettelDruck, type Zettel } from '../LernendeEintragen'
import { KlasseZuordnen } from '../KlasseZuordnen'
import { AlsSchuelerAnsehen } from '../../meineklassen/SchuelerVorschau'
import { GRAMMATIK_GEAENDERT, KursGrammatik, useKursGrammatikStand } from './KursGrammatik'
import { bandGleich, unitsMitGrammatik, type GrammatikStandKurz, type UnitZeile } from './kursAnsicht'
import { LEHRWERK_GRAMMATIK } from '../../../shared/lehrwerkGrammatik'
import { KastenKopf, useGemerkt } from './Kasten'
import { useAufZu } from '../../../shared/sitzung'
import { AbschnitteWoerter, type AbschnittFrage } from './AbschnitteWoerter'
import { grammatikVorgabe, Hinzufuegen } from './KursHinzufuegen'
import { LernendeTabelle, regelnVon } from './KursLernende'
import { LernstandSymbol, StufenDiagramm } from './LernstandVerlauf'
import KalenderHinweis from '../../../shared/components/KalenderHinweis'
import { TESTPLAN_GEAENDERT, TestPlanenKnopf } from './TestPlanen'
import { KlassenspielKnopf } from '../klassenspiel/KlassenspielLehrkraft'
import { alsFeld, ausFeld, type KursReiter, type Lernende, type Lernstanddaten } from './kursDaten'
import { entwurfHinweis, geplanteAbschnitte, HINWEIS_FARBE, kursHinweise, kursKennzahlen, type KursBedarf, type KursHinweis } from './kursHinweise'
import { zumHinweis } from './kursFokus'
import { serverJetzt } from '../../../shared/serverZeit'

const prozent = (x: number | null | undefined): string => (x == null ? '–' : `${Math.round(x * 100)} %`)
const kurzTag = (ms: number): string => new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })

/** Eintrag des Handlungsbedarfs einer Klasse, wie ihn GET /server/klassen/<id> liefert (ohne Merkmal) */
type KlassenEintrag = Omit<KursBedarf, 'merkmal'>

interface KlassenDetail {
  statistik: { abschnitte: AbschnittStatistik[]; namen: string[] } | null
  /** null = lädt noch; 'fehler' = Lerngruppe nicht erreichbar (dann rechnet die Kursseite selbst) */
  bedarf: { sichtbar: KlassenEintrag[]; ausgeblendet: KlassenEintrag[] } | null | 'fehler'
}

/**
 * Lerngruppe des Kurses aus „Meine Klassen" (GET /server/klassen/<id>): Abschnitts-Übersicht und – seit 09.10.2026 –
 * der Handlungsbedarf dieses Kurses, genau wie „Meine Klassen" ihn zeigt (eine Quelle, Ausgeblendetes inklusive).
 */
function useKlassenDetail(kursId: string, lerngruppeId: string | undefined, noetig: boolean, stand: number): KlassenDetail {
  const [geladen, setGeladen] = useState<KlassenDetail>({ statistik: null, bedarf: null })
  useEffect(() => {
    if (!noetig || !lerngruppeId) return
    let aus = false
    void holen<{
      vokabeln: { id: string; abschnitte?: AbschnittStatistik[]; lernendeNamen?: string[] }[]
      bedarf: Partial<KlassenEintrag>[]
      bedarfAusgeblendet?: Partial<KlassenEintrag>[]
    }>(`/server/klassen/${encodeURIComponent(lerngruppeId)}`)
      .then((r) => {
        if (aus) return
        const v = r.vokabeln.find((x) => x.id === kursId)
        const meine = (l: Partial<KlassenEintrag>[] | undefined): KlassenEintrag[] => (l ?? []).filter((b): b is KlassenEintrag => b.kurs === kursId)
        setGeladen({
          statistik: v?.abschnitte ? { abschnitte: v.abschnitte, namen: v.lernendeNamen ?? [] } : null,
          bedarf: { sichtbar: meine(r.bedarf), ausgeblendet: meine(r.bedarfAusgeblendet) }
        })
      })
      .catch(() => {
        if (!aus) setGeladen({ statistik: null, bedarf: 'fehler' })
      })
    return () => {
      aus = true
    }
  }, [kursId, lerngruppeId, noetig, stand])
  return geladen
}

/** Ein Eintrag der Liste: Hinweis (eigene Rechnung, Entwürfe) oder Eintrag der Klasse (mit Ausblenden) */
interface HinweisZeile {
  text: string
  art: KursHinweis['art']
  reiter: KursReiter
  ids?: string[]
  /** Nur Einträge der Klasse lassen sich ausblenden */
  schluessel?: string
}

/** Kurs-Hinweis bzw. Eintrag der Klasse → Zeile der Liste */
const alsZeile = (h: KursHinweis | KlassenEintrag): HinweisZeile =>
  'hinweis' in h
    ? { text: h.text, art: h.hinweis, reiter: h.reiter, ids: h.ids, schluessel: h.schluessel }
    : { text: h.text, art: h.art, reiter: h.reiter, ids: h.ids }

/** Hinweise des Kurses als Liste – Klick führt in den passenden Reiter (Grammatik → „Grammatik") */
function HinweisListe({
  hinweise,
  gehe,
  ausblenden,
  ausgeblendet = [],
  laedt = false
}: {
  hinweise: HinweisZeile[]
  gehe: (h: HinweisZeile) => void
  ausblenden?: (h: HinweisZeile, wieder: boolean) => void
  ausgeblendet?: HinweisZeile[]
  laedt?: boolean
}): React.JSX.Element {
  // „Ausgeblendet (n)": in „Meine Klassen" dauerhaft je Klasse gemerkt (10.10.2026), sonst wie bisher ungemerkt
  const [zeigeAus, setZeigeAus] = useAufZu('kurs-bedarf-ausgeblendet', false)
  const zeile = (h: HinweisZeile, aus: boolean): React.JSX.Element => (
    <Group key={h.schluessel ?? h.art} gap={6} wrap="nowrap" align="center" data-kurs-bedarf-zeile={h.schluessel ?? h.art}>
      {ausblenden && h.schluessel && (
        <Tooltip label={aus ? 'Wieder einblenden' : 'Ausblenden – kommt wieder, sobald sich etwas ändert (auch in „Meine Klassen“)'} withinPortal>
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            onClick={() => ausblenden(h, aus)}
            aria-label={aus ? 'Wieder einblenden' : 'Ausblenden'}
            data-kurs-bedarf-ausblenden={aus ? undefined : true}
            data-kurs-bedarf-einblenden={aus ? true : undefined}
          >
            {aus ? <IconEye size={16} /> : <IconEyeOff size={16} />}
          </ActionIcon>
        </Tooltip>
      )}
      <UnstyledButton
        onClick={() => gehe(h)}
        className="klassen-bedarf"
        data-kurs-hinweis={h.art}
        data-ziel-reiter={h.reiter}
        style={{ flex: 1, opacity: aus ? 0.7 : 1 }}
      >
        <Group gap="xs" wrap="nowrap">
          <ThemeIcon size="sm" variant="light" color={HINWEIS_FARBE[h.art]}>
            <IconAlertTriangle size={14} />
          </ThemeIcon>
          <Text size="sm" style={{ flex: 1 }}>
            {h.text}
          </Text>
          <IconChevronRight size={14} />
        </Group>
      </UnstyledButton>
    </Group>
  )
  return (
    <Stack gap={4}>
      {laedt ? (
        <Loader size="xs" />
      ) : !hinweise.length ? (
        <Text size="sm" c="dimmed" data-kurs-bedarf-leer>
          {ausgeblendet.length ? 'Nichts weiter – der übrige Handlungsbedarf ist ausgeblendet.' : 'Nichts Dringendes – alle üben, kein Test steht kurz bevor.'}
        </Text>
      ) : (
        hinweise.map((h) => zeile(h, false))
      )}
      {ausgeblendet.length > 0 && (
        <div data-kurs-bedarf-ausgeblendet={ausgeblendet.length}>
          <UnstyledButton onClick={() => setZeigeAus((o) => !o)} aria-expanded={zeigeAus} data-kurs-bedarf-ausgeblendet-knopf>
            <Group gap={4}>
              {zeigeAus ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
              <Text size="xs" c="dimmed">
                Ausgeblendet ({ausgeblendet.length})
              </Text>
            </Group>
          </UnstyledButton>
          <Collapse expanded={zeigeAus}>
            <Stack gap={4} mt={4}>
              {ausgeblendet.map((h) => zeile(h, true))}
            </Stack>
          </Collapse>
        </div>
      )}
    </Stack>
  )
}

/**
 * Units kompakt: je Band (neuester oben, mit Cover – 09.10.2026), darin die Units absteigend wie im Buch (10.10.2026:
 * Unit 3 über Unit 2, im Unit „Story" über „Check-in"); die oberste Unit des neuesten Bands offen (Abschnitte mit
 * Balken), die anderen zugeklappt mit „% sicher". Auch in „Meine Klassen" (Lernstand der Klasse).
 * Seit 17.10.2026 (abgestimmt mit der Lehrkraft) mit der Grammatik des Kurses: in der Unit-Zeile ein zweiter Balken
 * „Grammatik", aufgeklappt je Station hinter den Vokabel-Abschnitten die Grammatik mit eigenem Balken; Units nur mit
 * Grammatik erscheinen ebenfalls (kursAnsicht.ts `unitsMitGrammatik`).
 */
/** Nach „Entfernen" im Kasten „Units" (25.10.2026): Kursseite und „Meine Klassen" laden neu */
export const KURS_GEAENDERT = 'schulapps:kurs-geaendert'

export function UnitsKompakt({
  abschnitte,
  grammatik = KEINE_GRAMMATIK,
  schluessel: kursSchluessel = ''
}: {
  abschnitte: AbschnittStatistik[]
  grammatik?: GrammatikStandKurz[]
  schluessel?: string
}): React.JSX.Element {
  const baende = useMemo(
    () => unitsMitGrammatik(nachBaenden(abschnitte.filter((a) => a.zeit <= serverJetzt())), grammatik, unitFolgeImKatalog),
    [abschnitte, grammatik]
  )
  // Auf/Zu je Unit (abweichend von der Vorgabe); in „Meine Klassen" dauerhaft je Kurs gemerkt (10.10.2026)
  const [unitAuf, setUnitAuf] = useAufZu<Record<string, boolean>>(`units-auf-${kursSchluessel}`, {})
  // Mehrere Bände (10.10.2026): je Band aufklappbar, der neueste offen
  const bandAuf = useBaendeOffen(`units-${kursSchluessel}`, baende.map((b) => b.buch))
  /*
   * Entfernen direkt im Kasten (25.10.2026, Wunsch der Lehrkraft: „Vokabeln und Grammatik wieder entfernen" – in Kursen
   * und Klassen): sanft wie in den Reitern „Vokabeln" und „Grammatik", der Lernstand bleibt und kommt beim Zurückholen wieder.
   */
  const [frage, setFrage] = useState<{ art: 'vok'; index: number; titel: string } | { art: 'gram'; id: string; titel: string } | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const entfernen = async (): Promise<void> => {
    if (!frage || !kursSchluessel) return
    setLaeuft(true)
    try {
      if (frage.art === 'vok') await senden(`/server/vokabeln/${kursSchluessel}/abschnitt-entfernen`, { index: frage.index, titel: frage.titel })
      else await senden(`/server/grammatik/${frage.id}/entfernen`, {})
      notifySuccess(`„${frage.titel}“ entfernt – der Lernstand bleibt gespeichert.`)
      setFrage(null)
      window.dispatchEvent(new Event(GRAMMATIK_GEAENDERT))
      window.dispatchEvent(new Event(KURS_GEAENDERT))
    } catch (e) {
      notifyError(e, 'Nicht entfernt')
    } finally {
      setLaeuft(false)
    }
  }
  if (!baende.length)
    return (
      <Text size="sm" c="dimmed">
        Noch kein Abschnitt freigeschaltet.
      </Text>
    )
  const balken = (s: number, a: number, n: number, breite?: number): React.JSX.Element => (
    <Tooltip label={`sicher ${prozent(s)} · im Aufbau ${prozent(a)} · neu ${prozent(n)}`}>
      <Progress.Root size="md" radius="xl" w={breite} style={{ flex: breite ? undefined : 1, gap: 2, minWidth: 32 }}>
        <Progress.Section value={s * 100} color="teal" />
        <Progress.Section value={a * 100} color="yellow" />
        <Progress.Section value={n * 100} color="gray.4" />
      </Progress.Root>
    </Tooltip>
  )
  // Grammatik: sicher / bearbeitet (noch nicht sicher) / noch offen – Durchschnitt aller Lernenden
  const gramBalken = (sicher: number, bearbeitet: number): React.JSX.Element => (
    <Tooltip label={`Grammatik: sicher ${prozent(sicher)} · bearbeitet ${prozent(bearbeitet)} · noch offen ${prozent(1 - bearbeitet)}`}>
      <Progress.Root size="md" radius="xl" style={{ flex: 1, gap: 2, minWidth: 32 }}>
        <Progress.Section value={sicher * 100} color="teal" />
        <Progress.Section value={Math.max(0, bearbeitet - sicher) * 100} color="grape.4" />
        <Progress.Section value={Math.max(0, 1 - bearbeitet) * 100} color="gray.4" />
      </Progress.Root>
    </Tooltip>
  )
  const schluessel = (buch: string, unit: string): string => `${buch}|${unit}`
  const erste = schluessel(baende[0].buch, baende[0].units[0]?.unit ?? '')
  const mittel = (zeilen: AbschnittStatistik[], k: 'sicher' | 'aufbau' | 'neu'): number => {
    const woerter = zeilen.reduce((s, z) => s + z.woerter, 0) || 1
    return zeilen.reduce((s, z) => s + z[k] * z.woerter, 0) / woerter
  }
  const gramMittel = (l: GrammatikStandKurz[], k: 'sicher' | 'bearbeitet'): number => {
    const aufgaben = l.reduce((s, g) => s + g.aufgaben, 0) || 1
    return l.reduce((s, g) => s + g[k] * g.aufgaben, 0) / aufgaben
  }
  const mitGrammatik = baende.some((b) => b.units.some((u) => u.gram.length))
  const prozentText = (x: number): React.JSX.Element => (
    <Text size="xs" c="dimmed" w={{ base: 40, sm: 70 }} ta="right" style={{ flexShrink: 0 }}>
      {prozent(x)}
      <Text span size="xs" visibleFrom="sm">
        {' '}
        sicher
      </Text>
    </Text>
  )
  const art = (t: string): React.JSX.Element => (
    <Text size="xs" c="dimmed" w={58} style={{ flexShrink: 0 }}>
      {t}
    </Text>
  )
  return (
    <Stack gap={8} data-kurs-units>
      {baende.map((b) => {
        const alleVok = b.units.flatMap((u) => u.vok)
        return (
          <BandGruppe
            key={b.buch || 'ohne'}
            buch={b.buch}
            ohneBand={alleVok.length ? 'Weitere Vokabeln' : 'Weitere Grammatik'}
            zusatz={`${b.units.length} ${b.units.length === 1 ? 'Unit' : 'Units'}${alleVok.length ? ` · ${prozent(mittel(alleVok, 'sicher'))} sicher` : ''}`}
            {...(baende.length > 1 ? { offen: bandAuf.offen(b.buch), umschalten: () => bandAuf.umschalten(b.buch) } : {})}
          >
            {/* Abstände (10.10.2026): Abschnitte 4 px, zwischen Units 10 px – die Units heben sich ab */}
            <Stack gap={10}>
              {b.units.map((g) => {
                const k = schluessel(b.buch, g.unit)
                const auf = unitAuf[k] ?? k === erste
                const name = g.unit || (g.vok.length ? 'Weitere Vokabeln' : 'Weitere Grammatik')
                return (
                  <div key={k} data-kurs-unit={name} data-offen={auf || undefined}>
                    <UnstyledButton
                      w="100%"
                      aria-expanded={auf}
                      onClick={() => setUnitAuf((m) => ({ ...m, [k]: !(m[k] ?? k === erste) }))}
                    >
                      <Group gap={6} wrap="nowrap" align="flex-start">
                        {/* Pfeil und Name auf einer Höhe mit der ersten Balkenzeile (17.10.2026: „Unit 1" stand tiefer als der Pfeil) */}
                        <Group gap={6} wrap="nowrap" align="center" h={ZEILE} style={{ flexShrink: 0 }}>
                          {auf ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
                          {/* Telefon (10.10.2026): schmalere Spalten, damit Balken und Prozent nicht abgeschnitten werden */}
                          <Text size="sm" fw={600} lh={1} w={{ base: 84, sm: 120 }} truncate>
                            {name}
                          </Text>
                        </Group>
                        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
                          {g.vok.length > 0 && (
                            <Group gap={6} wrap="nowrap" h={ZEILE} data-unit-vokabeln>
                              {mitGrammatik && art('Vokabeln')}
                              {balken(mittel(g.vok, 'sicher'), mittel(g.vok, 'aufbau'), mittel(g.vok, 'neu'))}
                              {prozentText(mittel(g.vok, 'sicher'))}
                            </Group>
                          )}
                          {g.gram.length > 0 && (
                            <Group gap={6} wrap="nowrap" h={ZEILE} data-unit-grammatik>
                              {art('Grammatik')}
                              {gramBalken(gramMittel(g.gram, 'sicher'), gramMittel(g.gram, 'bearbeitet'))}
                              {prozentText(gramMittel(g.gram, 'sicher'))}
                            </Group>
                          )}
                        </Stack>
                      </Group>
                    </UnstyledButton>
                    {auf && (
                      <Stack gap={4} mt={4} pl={22}>
                        {abschnittsGruppen(g.zeilen).map((a, ai) => {
                          // Abschnitte mit Grammatik auf- und zuklappbar (17.10.2026, Wunsch der Lehrkraft), zu Beginn zu
                          const ak = `a:${k}|${a.vok ? `v${a.vok.index}` : `g${ai}`}`
                          const aAuf = Boolean(unitAuf[ak])
                          const mitGram = a.gram.length > 0
                          const umschalten = (): void => setUnitAuf((m) => ({ ...m, [ak]: !m[ak] }))
                          const name = a.vok?.name ?? (a.gram[0]?.station || 'Grammatik')
                          const vok = a.vok
                          const menue = kursSchluessel && (vok || a.gram.length > 0) && (
                            <Menu position="bottom-end" withinPortal>
                              <Menu.Target>
                                <ActionIcon size="xs" variant="subtle" color="gray" aria-label={`${name}: Aktionen`} data-unit-abschnitt-aktionen={name}>
                                  <IconDots size={13} />
                                </ActionIcon>
                              </Menu.Target>
                              <Menu.Dropdown>
                                {vok && (
                                  <Menu.Item leftSection={<IconX size={14} />} onClick={() => setFrage({ art: 'vok', index: vok.index, titel: vok.name })} data-unit-vokabeln-entfernen>
                                    Vokabeln „{vok.name}“ entfernen
                                  </Menu.Item>
                                )}
                                {a.gram.map((x) => (
                                  <Menu.Item
                                    key={x.id}
                                    leftSection={<IconX size={14} />}
                                    onClick={() => setFrage({ art: 'gram', id: x.id, titel: x.titel })}
                                    data-unit-grammatik-entfernen={x.titel}
                                  >
                                    Grammatik „{x.titel}“ entfernen
                                  </Menu.Item>
                                ))}
                              </Menu.Dropdown>
                            </Menu>
                          )
                          return (
                            <div key={ak} data-unit-abschnitt={name} data-offen={(mitGram && aAuf) || undefined}>
                              <Group gap={2} wrap="nowrap" align="center">
                              <UnstyledButton style={{ flex: 1, minWidth: 0, cursor: mitGram ? 'pointer' : 'default' }} onClick={mitGram ? umschalten : undefined} aria-expanded={mitGram ? aAuf : undefined}>
                                <Group gap={6} wrap="nowrap">
                                  <Group gap={2} wrap="nowrap" w={{ base: 80, sm: 98 }} style={{ flexShrink: 0, minWidth: 0 }}>
                                    {mitGram &&
                                      (aAuf ? (
                                        <IconChevronDown size={12} color="var(--mantine-color-grape-6)" style={{ flexShrink: 0 }} />
                                      ) : (
                                        <IconChevronRight size={12} color="var(--mantine-color-grape-6)" style={{ flexShrink: 0 }} />
                                      ))}
                                    <Text size="xs" truncate>
                                      {name}
                                    </Text>
                                  </Group>
                                  {a.vok ? balken(a.vok.sicher, a.vok.aufbau, a.vok.neu) : gramBalken(gramMittel(a.gram, 'sicher'), gramMittel(a.gram, 'bearbeitet'))}
                                  <Text size="xs" c="dimmed" w={{ base: 40, sm: 70 }} ta="right" style={{ flexShrink: 0 }}>
                                    {prozent(a.vok ? a.vok.sicher : gramMittel(a.gram, 'sicher'))}
                                  </Text>
                                </Group>
                              </UnstyledButton>
                              {menue}
                              </Group>
                              {mitGram && aAuf && (
                                <Stack gap={4} mt={4} pl={14}>
                                  {a.gram.map((x) => (
                                    <Group key={`g${x.id}`} gap={6} wrap="nowrap" data-unit-grammatik-zeile={x.titel}>
                                      <Tooltip label={`Grammatik${x.station ? ` · ${x.station}` : ''}: ${x.titel}`}>
                                        <Group gap={4} wrap="nowrap" w={{ base: 66, sm: 84 }} style={{ flexShrink: 0, minWidth: 0 }}>
                                          <IconBook2 size={12} color="var(--mantine-color-grape-6)" style={{ flexShrink: 0 }} />
                                          <Text size="xs" truncate>
                                            {x.titel}
                                          </Text>
                                        </Group>
                                      </Tooltip>
                                      {gramBalken(x.sicher, x.bearbeitet)}
                                      <Text size="xs" c="dimmed" w={{ base: 40, sm: 70 }} ta="right" style={{ flexShrink: 0 }}>
                                        {prozent(x.sicher)}
                                      </Text>
                                    </Group>
                                  ))}
                                </Stack>
                              )}
                            </div>
                          )
                        })}
                      </Stack>
                    )}
                  </div>
                )
              })}
            </Stack>
          </BandGruppe>
        )
      })}
      <Modal opened={Boolean(frage)} onClose={() => setFrage(null)} title={frage?.art === 'vok' ? 'Vokabeln entfernen?' : 'Grammatik entfernen?'} data-unit-entfernen-frage>
        {frage && (
          <Stack gap="sm">
            <Text size="sm">
              „{frage.titel}“ wird aus dem Kurs genommen. Der Lernstand bleibt gespeichert und gilt wieder, sobald es zurückgeholt wird (Reiter{' '}
              {frage.art === 'vok' ? '„Vokabeln“' : '„Grammatik“'}, Abschnitt „Entfernt“).
            </Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setFrage(null)}>
                Abbrechen
              </Button>
              <Button color="red" loading={laeuft} onClick={() => void entfernen()} data-unit-entfernen-bestaetigen>
                Entfernen
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
      <Group gap="md" mt={2}>
        {[
          ['teal', 'sicher'],
          ['yellow', 'im Aufbau'],
          ['gray.4', 'neu'],
          ...(mitGrammatik ? [['grape.4', 'Grammatik bearbeitet']] : [])
        ].map(([f, t]) => (
          <Group key={t} gap={4} wrap="nowrap">
            <div style={{ width: 10, height: 10, borderRadius: 3, background: `var(--mantine-color-${f.replace('.', '-')}${f.includes('.') ? '' : '-6'})` }} />
            <Text size="xs" c="dimmed">
              {t}
            </Text>
          </Group>
        ))}
      </Group>
    </Stack>
  )
}

const KEINE_GRAMMATIK: GrammatikStandKurz[] = []
/** Höhe einer Zeile im Unit-Kopf (Name bzw. Balken) – gleich hoch, damit alles auf einer Linie steht */
const ZEILE = 20

/**
 * Abschnitte einer Unit mit ihrer Grammatik (17.10.2026): jede Grammatik hängt am Vokabel-Abschnitt davor
 * (`unitsMitGrammatik` setzt sie hinter den Abschnitt derselben Station); ohne passenden Abschnitt bildet Grammatik
 * derselben Station einen eigenen Abschnitt.
 */
function abschnittsGruppen(zeilen: UnitZeile<AbschnittStatistik>[]): { vok?: AbschnittStatistik; gram: GrammatikStandKurz[] }[] {
  const aus: { vok?: AbschnittStatistik; gram: GrammatikStandKurz[] }[] = []
  const stelle = (s?: string): number | null => (s ? abschnittStelle(s) : null)
  for (const z of zeilen) {
    if (z.art === 'vok') {
      aus.push({ vok: z.z, gram: [] })
      continue
    }
    const letzte = aus.at(-1)
    const s = stelle(z.g.station)
    const passt = letzte && s !== null && (letzte.vok ? stelle(letzte.vok.name) === s : stelle(letzte.gram[0]?.station) === s)
    if (passt) letzte.gram.push(z.g)
    else aus.push({ gram: [z.g] })
  }
  return aus
}

/** Units eines Bandes in Buchreihenfolge (Grammatik-Katalog) – Units nur mit Grammatik kommen an ihre Stelle */
const unitFolgeImKatalog = (buch: string): string[] =>
  Object.keys(LEHRWERK_GRAMMATIK[Object.keys(LEHRWERK_GRAMMATIK).find((k) => bandGleich(k, buch)) ?? ''] ?? {})

/** Kurzzeile der Abschnitte im zugeklappten Kopf (09.10.2026): Umfang, Stand, neuester Abschnitt */
export function abschnitteKurz(abschnitte: AbschnittStatistik[]): string {
  const frei = abschnitte.filter((a) => a.zeit <= serverJetzt())
  const woerter = frei.reduce((s, a) => s + a.woerter, 0)
  const sicher = woerter ? frei.reduce((s, a) => s + a.sicher * a.woerter, 0) / woerter : 0
  const neuester = [...frei].sort((a, b) => b.zeit - a.zeit)[0]
  const baende = new Set(frei.map((a) => a.buch ?? '').filter(Boolean))
  return [
    `${frei.length} ${frei.length === 1 ? 'Abschnitt' : 'Abschnitte'}${baende.size > 1 ? ` aus ${baende.size} Bänden` : ''}`,
    `${woerter} Wörter`,
    `${prozent(sicher)} sicher`,
    neuester ? `zuletzt: ${[neuester.buch, neuester.unit, neuester.name].filter(Boolean).join(' · ')}` : ''
  ]
    .filter(Boolean)
    .join(' · ')
}

export interface KursSeiteProps {
  kursId: string
  /** In „Meine Klassen": ohne eigenen Kopf, ohne Zurück */
  eingebettet?: boolean
  /** Eingebettet: nur dieser Bereich (ohne Reiterleiste) */
  nurReiter?: 'vokabeln' | 'grammatik'
  onZurueck?: () => void
  startReiter?: KursReiter
  grammatikOffen?: string | null
  setGrammatikOffen?: (id: string | null) => void
  /** Abschnitts-Statistik, falls schon geladen („Meine Klassen") */
  abschnitte?: { abschnitte: AbschnittStatistik[]; namen: string[] }
  /** Nach Änderungen (z. B. „Meine Klassen" neu laden) */
  geaendert?: () => void
  /** Eingebettet: Fenster „Kurseinstellungen" (der Knopf steht in der Kopfzeile des Einbettenden) */
  einstellungenOffen?: boolean
  einstellungenSchliessen?: () => void
}

/** Wunsch „Vokabeln hinzufügen" für einen Kurs (10.10.2026) – auch an eine Kursseite, die erst noch geladen wird */
const vokabelnHinzuOffen: { kurs: string | null } = { kurs: null }
export function vokabelnHinzufuegen(kursId: string): void {
  vokabelnHinzuOffen.kurs = kursId
  window.dispatchEvent(new CustomEvent('schulapps:vokabeln-hinzu', { detail: kursId }))
}

/** Wunsch „Grammatik hinzufügen" für einen Kurs (17.10.2026) – wie `vokabelnHinzufuegen`, z. B. aus „Meine Klassen" */
const grammatikHinzuOffen: { kurs: string | null } = { kurs: null }
export function grammatikHinzufuegen(kursId: string): void {
  grammatikHinzuOffen.kurs = kursId
  window.dispatchEvent(new CustomEvent('schulapps:grammatik-hinzu', { detail: kursId }))
}

export function KursSeite({
  kursId: id,
  eingebettet = false,
  nurReiter,
  onZurueck = () => undefined,
  startReiter,
  grammatikOffen: grammatikOffenAussen,
  setGrammatikOffen: setGrammatikOffenAussen,
  abschnitte: abschnitteVorgabe,
  geaendert,
  einstellungenOffen = false,
  einstellungenSchliessen = () => undefined
}: KursSeiteProps): React.JSX.Element {
  const experte = useExperte()
  const rueck = useRueckweg('sprachenlernen', onZurueck, 'Alle Kurse')
  const [reiter, setReiter] = useState<KursReiter>(nurReiter ?? startReiter ?? (grammatikOffenAussen ? 'grammatik' : 'ueberblick'))
  const [grammatikOffenInnen, setGrammatikOffenInnen] = useState<string | null>(null)
  const grammatikOffen = setGrammatikOffenAussen ? grammatikOffenAussen ?? null : grammatikOffenInnen
  const setGrammatikOffen = setGrammatikOffenAussen ?? setGrammatikOffenInnen
  const [grammatikStand, setGrammatikStand] = useState(0)
  const [stand, setStand] = useState(0)
  const [d, setD] = useState<Lernstanddaten | null>(null)
  const [qr, setQr] = useState(false)
  const [loeschen, setLoeschen] = useState(false)
  const [entfernen, setEntfernen] = useState<Lernende | null>(null)
  const [gast, setGast] = useState<Lernende | null>(null)
  // „+ Vokabeln hinzufügen" am Kasten „Units" (10.10.2026): öffnet gleich den Dialog – auch, wenn der Wunsch kam, bevor
  // diese Kursseite (z. B. eingebettet in „Meine Klassen") geladen war
  const [hinzu, setHinzu] = useState(() => vokabelnHinzuOffen.kurs === id && (vokabelnHinzuOffen.kurs = null, true))
  useEffect(() => {
    const auf = (e: Event): void => {
      if ((e as CustomEvent<string>).detail !== id) return
      vokabelnHinzuOffen.kurs = null
      setHinzu(true)
    }
    window.addEventListener('schulapps:vokabeln-hinzu', auf)
    return () => window.removeEventListener('schulapps:vokabeln-hinzu', auf)
  }, [id])
  const [eintragen, setEintragen] = useState(false)
  const [klasse, setKlasse] = useState(false)
  // Reiter „Sprechen" (19.10.2026 KI-Training; 24.10.2026 Partnerarbeit ohne KI): immer bei en/fr/es
  const sprechDa = istSprechSprache(d?.sprache)
  // „+ Grammatik hinzufügen" am Kasten „Units" (17.10.2026): wie bei den Vokabeln auch aus „Meine Klassen" heraus
  const [grammatik, setGrammatik] = useState(() => grammatikHinzuOffen.kurs === id && (grammatikHinzuOffen.kurs = null, true))
  useEffect(() => {
    const auf = (e: Event): void => {
      if ((e as CustomEvent<string>).detail !== id) return
      grammatikHinzuOffen.kurs = null
      setGrammatik(true)
    }
    window.addEventListener('schulapps:grammatik-hinzu', auf)
    return () => window.removeEventListener('schulapps:grammatik-hinzu', auf)
  }, [id])
  const grammatikStandKurs = useKursGrammatikStand(id, grammatikStand)
  const [zettelDruck, setZettelDruck] = useState<Zettel[] | null>(null)
  const laden = useCallback(
    () =>
      void holen<Lernstanddaten>(`/server/vokabeln/${id}`).then(
        (x) => (setD(x), setStand((n) => n + 1)),
        (e: unknown) => notifyError(e)
      ),
    [id]
  )
  useEffect(laden, [laden])
  // Abschnitt oder Grammatik im Kasten „Units" entfernt (25.10.2026): Kurs neu laden
  useEffect(() => {
    const auf = (): void => (laden(), geaendert?.())
    window.addEventListener(KURS_GEAENDERT, auf)
    // „Test planen" gespeichert (02.11.2026) – auch aus „Meine Klassen" über der eingebetteten Kursseite
    window.addEventListener(TESTPLAN_GEAENDERT, auf)
    return () => {
      window.removeEventListener(KURS_GEAENDERT, auf)
      window.removeEventListener(TESTPLAN_GEAENDERT, auf)
    }
  }, [laden]) // eslint-disable-line react-hooks/exhaustive-deps
  const neuLaden = (): void => (laden(), geaendert?.())
  const [bedarfStand, setBedarfStand] = useState(0)
  const vorgabe = abschnitteVorgabe ?? (d?.abschnitte ? { abschnitte: d.abschnitte, namen: d.lernendeNamen ?? [] } : undefined)
  // Lerngruppe laden: für die Abschnitts-Übersicht (falls nicht mitgegeben) und den Handlungsbedarf im Überblick
  const klassenDetail = useKlassenDetail(id, d?.lerngruppeId || undefined, !vorgabe || !(eingebettet && nurReiter), stand + bedarfStand)
  const statistik = vorgabe ?? klassenDetail.statistik
  const entwuerfe = useEntwuerfe().filter((e) => e.empfaenger.vokId === id).length
  if (!d)
    return (
      <Center h={160}>
        <Loader size="sm" />
      </Center>
    )
  const aendern = (was: string, daten: Record<string, unknown>): void =>
    void senden(`/server/vokabeln/${id}/${was}`, daten).then(neuLaden, (e: unknown) => notifyError(e))
  const lernende = [...d.lernende].sort((a, b) => a.name.localeCompare(b.name, 'de'))
  const mitWoertern = d.woerter.length > 0
  const zettel = lernende.filter((l) => l.gast && l.zugang && l.zugang.length === 8).map((l) => ({ name: l.name, zugang: l.zugang! }))
  const abschnitt = async (f: AbschnittFrage): Promise<void> => {
    try {
      await senden(`/server/vokabeln/${id}/${f.was === 'loeschen' ? 'abschnitt-loeschen' : 'abschnitt-entfernen'}`, {
        titel: f.titel,
        ...(typeof f.entfernt === 'number' ? { entfernt: f.entfernt } : { index: f.index })
      })
      notifySuccess(f.was === 'loeschen' ? `„${f.titel}“ endgültig gelöscht.` : `„${f.titel}“ entfernt – der Lernstand bleibt gespeichert.`)
      neuLaden()
    } catch (e) {
      notifyError(e)
    }
  }
  const foerder = lernende.filter((l) => empfehlung(regelnVon(l)).art === 'foerder').map((l) => ({ id: l.id, name: l.name }))
  const eingabe = { ...d, woerter: d.woerter.length, lernende, entwuerfe, foerder }
  const z = kursKennzahlen(eingabe)
  /*
   * Handlungsbedarf (09.10.2026, eine Quelle): Kurse einer Lerngruppe zeigen die Einträge, die auch „Meine Klassen" zeigt
   * (Server, shared/kursHinweise.ts; Ausgeblendetes bleibt ausgeblendet) plus die Entwürfe dieses Geräts. Spontane
   * Gruppen (ohne Lerngruppe) oder eine nicht erreichbare Lerngruppe rechnen hier selbst.
   */
  const klassenBedarf = d.lerngruppeId && klassenDetail.bedarf !== 'fehler' ? klassenDetail.bedarf : undefined
  const entwurf = entwurfHinweis(entwuerfe)
  const hinweise: HinweisZeile[] =
    klassenBedarf === undefined
      ? kursHinweise(eingabe).map(alsZeile)
      : [...(entwurf ? [alsZeile(entwurf)] : []), ...(klassenBedarf?.sichtbar ?? []).map(alsZeile)]
  const ausgeblendeteHinweise = (klassenBedarf ? klassenBedarf.ausgeblendet : []).map(alsZeile)
  const zumZiel = (h: HinweisZeile): void => {
    setReiter(h.reiter)
    zumHinweis({ kurs: id, hinweis: h.art, reiter: h.reiter, ids: h.ids })
  }
  const ausblenden = (h: HinweisZeile, wieder: boolean): void => {
    if (!d.lerngruppeId || !h.schluessel) return
    void senden(`/server/klassen/${encodeURIComponent(d.lerngruppeId)}/${wieder ? 'bedarf-einblenden' : 'bedarf-ausblenden'}`, { schluessel: h.schluessel }).then(
      () => setBedarfStand((n) => n + 1),
      (e: unknown) => notifyError(e)
    )
  }
  const geplant = geplanteAbschnitte(d.teile)
  const titel = d.ueberschrift || d.titel

  // ---------------------------------------------------------------- Kopf
  const zahlen: Kennzahl[] = [
    ...(mitWoertern
      ? [{ id: 'sicher', label: 'Wörter sicher', wert: prozent(z.sicher), farbe: 'teal', tooltip: 'Anteil der Wörter, die zweimal im Abstand von mindestens einer Woche frei richtig geschrieben wurden – über alle Lernenden' }]
      : []),
    { id: 'aktiv', label: 'aktiv diese Woche', wert: `${z.aktiv}/${z.lernende}`, klick: () => setReiter('lernende') },
    {
      id: 'test',
      label: 'nächster Test',
      wert: z.test ? kurzTag(z.test) : '–',
      zusatz: z.tageBisTest != null ? (z.tageBisTest === 0 ? 'heute' : `in ${z.tageBisTest} Tag${z.tageBisTest === 1 ? '' : 'en'}`) : undefined,
      klick: () => setReiter('einstellungen')
    },
    {
      id: 'bedarf',
      label: 'Handlungsbedarf',
      wert: hinweise.length,
      farbe: hinweise.length ? 'orange' : undefined,
      symbol: hinweise.length ? <IconAlertTriangle size={16} color="var(--mantine-color-orange-6)" /> : undefined,
      klick: () => setReiter('ueberblick')
    }
  ]

  // ---------------------------------------------------------------- Inhalte der Reiter
  const ueberblick = (
    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md" data-kurs-ueberblick>
      <Stack gap="md">
        <Card withBorder radius="md" padding="md" data-kurs-bedarf>
          <Group gap={6} mb="xs">
            <IconAlertTriangle size={18} color="var(--mantine-color-orange-6)" />
            <Text fw={700}>Handlungsbedarf</Text>
          </Group>
          <HinweisListe
            hinweise={hinweise}
            gehe={zumZiel}
            ausblenden={klassenBedarf ? ausblenden : undefined}
            ausgeblendet={ausgeblendeteHinweise}
            laedt={klassenBedarf === null}
          />
        </Card>
        {/* Karteikasten und Units auch ohne Inhalt (19.10.2026, Wunsch der Lehrkraft) – dann mit Platzhalter */}
        <Card withBorder radius="md" padding="md" data-kurs-lernstand>
          <Group justify="space-between" mb="xs">
            <Text fw={700}>Lernstand im Karteikasten</Text>
            <Text size="xs" c="dimmed">
              Anteil der Wörter je Stufe, alle Lernenden
            </Text>
          </Group>
          {mitWoertern ? (
            <StufenDiagramm u={d.gesamt} />
          ) : (
            <Text size="sm" c="dimmed" data-lernstand-leer>
              Noch keine Wörter im Kurs – „Vokabeln hinzufügen" unter „Units".
            </Text>
          )}
        </Card>
      </Stack>
      <Stack gap="md">
        <Card withBorder radius="md" padding="md">
          <Group justify="space-between" mb="xs" gap="xs">
            <Text fw={700}>Units</Text>
            {/* Drei Knöpfe (17.10.2026): dürfen umbrechen statt abgeschnitten zu werden */}
            <Group gap={4} justify="flex-end">
              <Button size="compact-xs" variant="light" leftSection={<IconPlus size={12} />} onClick={() => setHinzu(true)} data-units-hinzufuegen>
                Vokabeln hinzufügen
              </Button>
              <Button
                size="compact-xs"
                variant="light"
                color="grape"
                leftSection={<IconPlus size={12} />}
                onClick={() => setGrammatik(true)}
                data-units-grammatik-hinzufuegen
              >
                Grammatik hinzufügen
              </Button>
              <Button size="compact-xs" variant="subtle" onClick={() => setReiter('vokabeln')}>
                Alle Abschnitte
              </Button>
            </Group>
          </Group>
          {statistik || !mitWoertern ? (
            <UnitsKompakt abschnitte={statistik?.abschnitte ?? []} grammatik={grammatikStandKurs} schluessel={id} />
          ) : (
            <Stack gap={2}>
              {(d.teile ?? []).filter((t) => t.zeit <= serverJetzt()).slice(-6).reverse().map((t, i) => (
                <Text key={i} size="sm">
                  {t.titel}{' '}
                  <Text span size="xs" c="dimmed">
                    · {t.anzahl} Wörter
                  </Text>
                </Text>
              ))}
            </Stack>
          )}
        </Card>
        <Card withBorder radius="md" padding="md" data-kurs-demnaechst>
          <Group gap={6} mb="xs">
            <IconClock size={18} />
            <Text fw={700}>Demnächst</Text>
          </Group>
          {geplant.length ? (
            <Stack gap={4}>
              {geplant.slice(0, 5).map((t, i) => (
                <Group key={i} justify="space-between" wrap="nowrap" gap="xs">
                  <Text size="sm" truncate>
                    {t.titel}
                  </Text>
                  <GeplantMarke ab={t.zeit} />
                </Group>
              ))}
            </Stack>
          ) : (
            <Text size="sm" c="dimmed">
              Keine geplanten Freischaltungen{z.test ? ` · Test am ${kurzTag(z.test)}` : ''}.
            </Text>
          )}
        </Card>
      </Stack>
    </SimpleGrid>
  )

  const vokabeln = (
    <Stack gap="md" data-vokabel-kasten>
      <Group justify="space-between" gap="xs">
        <Text c="dimmed" size="sm" data-vokabel-kurzinfo>
          {mitWoertern ? `${d.woerter.length} Wörter in ${(d.teile ?? []).length || 1} ${(d.teile ?? []).length === 1 ? 'Abschnitt' : 'Abschnitten'}` : 'Noch keine Vokabeln'}
          {experte && d.quelle?.lehrwerk ? ` · Lehrwerk: ${d.quelle.lehrwerk}${d.quelle.unit ? ` · ${d.quelle.unit}` : ''}` : ''}
        </Text>
        <Button variant="light" size="xs" leftSection={<IconPlus size={14} />} onClick={() => setHinzu(true)} data-vokabel-hinzufuegen>
          Vokabeln hinzufügen
        </Button>
      </Group>
      {!mitWoertern && (
        <Text size="sm" c="dimmed" data-vokabel-ohne>
          Dieser Kurs hat bisher nur Grammatik. Mit „Vokabeln hinzufügen“ kommen Wörter dazu – dann gibt es Tagesziel, Spiele und Lernzeitraum.
        </Text>
      )}
      {/* Ein Kasten „Abschnitte & Wörter" (10.10.2026) statt „Abschnitte und Stand der Lernenden" + Wortliste */}
      {(mitWoertern || (d.entfernt ?? []).length > 0) && (
        <AbschnitteWoerter
          d={d}
          kursId={id}
          statistik={statistik ?? undefined}
          eingebettet={eingebettet}
          ausfuehren={abschnitt}
          geaendert={neuLaden}
          kurzzeile={statistik?.abschnitte.length ? abschnitteKurz(statistik.abschnitte) : undefined}
        />
      )}
      {mitWoertern && <ProblemWoerter d={d} aendern={aendern} />}
      {eingebettet && lernende.length > 0 && mitWoertern && (
        <LernendeTabelle lernende={lernende} gastZeigen={setGast} entfernen={setEntfernen} kurs={kursInfo(d, id)} nurAnsicht="liste" immerOffen />
      )}
    </Stack>
  )

  const grammatikInhalt = (
    <Stack gap="md">
      <KursGrammatik
        vokId={id}
        fach={d.fach}
        hinzufuegen={() => setGrammatik(true)}
        geoeffnet={grammatikOffen}
        oeffnen={setGrammatikOffen}
        stand={grammatikStand}
        immerOffen
        eingebettet={eingebettet}
        // Gliederung wie die Vokabeln (10.10.2026): Band › Unit › Station, Einordnung nach den freigegebenen Abschnitten
        abschnitte={
          statistik?.abschnitte ??
          (d.teile ?? []).map((t) => ({ buch: t.buch, unit: t.unit ?? '', name: t.titel, zeit: t.zeit, unitRang: t.unitRang, abschnittRang: t.abschnittRang }))
        }
      />
      {/* Grammatik je Lernende/r auch in Sprachenlernen (09.10.2026): Ziel der Grammatik-Hinweise im Handlungsbedarf */}
      {lernende.length > 0 && (
        <LernendeTabelle lernende={lernende} gastZeigen={setGast} entfernen={setEntfernen} kurs={kursInfo(d, id)} nurAnsicht="grammatik" immerOffen />
      )}
    </Stack>
  )

  const lernendeInhalt = (
    <Stack gap="md">
      {/* Lerngruppe aus IServ (12.10.2026, Wunsch der Lehrkraft): Lernende kommen von dort – kein Eintragen, Zuordnen,
          keine Zettel und kein QR-Code. Wer schon einen Code hat, meldet sich damit weiter an (nur die Knöpfe fehlen). */}
      {d.iservGruppe ? (
        <Text size="sm" c="dimmed" data-lernende-knoepfe data-lernende-iserv={d.iservGruppe}>
          Lernende kommen aus IServ (Gruppe {d.iservGruppe}).
        </Text>
      ) : (
        <Group gap="xs" data-lernende-knoepfe>
          <Button variant="light" leftSection={<IconUserPlus size={16} />} onClick={() => setEintragen(true)} data-lernende-eintragen>
            Lernende eintragen
          </Button>
          {lernende.length > 0 && (
            <Button variant="default" leftSection={<IconSchool size={16} />} onClick={() => setKlasse(true)} data-klasse-zuordnen-knopf>
              Lernende einer Klasse zuordnen…
            </Button>
          )}
          {zettel.length > 0 && (
            <Button variant="default" leftSection={<IconPrinter size={16} />} onClick={() => setZettelDruck(zettel)} data-zettel-alle>
              Zettel für alle ({zettel.length})
            </Button>
          )}
          {d.code && d.link && (
            <Button variant="default" leftSection={<IconQrcode size={16} />} onClick={() => setQr(true)}>
              QR-Code zum Mitlernen
            </Button>
          )}
        </Group>
      )}
      {lernende.length > 0 ? (
        <LernendeTabelle lernende={lernende} gastZeigen={setGast} entfernen={setEntfernen} kurs={kursInfo(d, id)} immerOffen />
      ) : (
        <Alert>
          {d.iservGruppe
            ? 'Noch niemand aus der IServ-Gruppe hat hier geübt.'
            : d.code
            ? 'Noch niemand dabei – den QR-Code zeigen oder den Code nennen.'
            : 'Noch niemand in der Lerngruppe.'}
        </Alert>
      )}
      {(d.ruhend ?? []).length > 0 && (
        // Wiederholer/Klassenwechsel (10.10.2026): Die Einzel-Freigabe ruht – der Lernstand bleibt, wieder aufnehmen geht hier
        <Alert color="gray" title="Ruht nach Klassenwechsel" data-kurs-ruhend>
          <Text size="sm" mb={6}>
            In der neuen Klasse gelten deren Freigaben. Der Lernstand bleibt erhalten und zählt, sobald die Klasse dieselben Wörter freigibt.
          </Text>
          <Stack gap={4}>
            {(d.ruhend ?? []).map((r) => (
              <Group key={r.id} gap="xs">
                <Text size="sm">{r.name}</Text>
                <Button size="compact-xs" variant="light" onClick={() => aendern('ruhend-aufheben', { schueler: r.id })} data-ruhend-aufheben={r.id}>
                  Wieder aufnehmen
                </Button>
              </Group>
            ))}
          </Stack>
        </Alert>
      )}
    </Stack>
  )

  const einstellungen = (
    <Einstellungen
      d={d}
      id={id}
      aendern={aendern}
      beenden={() => aendern('status', { status: d.status === 'offen' ? 'beendet' : 'offen' })}
      loeschen={() => setLoeschen(true)}
      eingebettet={eingebettet}
    />
  )

  const fenster = (
    <>
      {grammatik && (
        <GrammatikFreigeben
          vorgabe={grammatikVorgabe(id, d.titel, d.sprache ?? '', d.quelle, Boolean(d.klassenKurs))}
          schliessen={() => (setGrammatik(false), setGrammatikStand((n) => n + 1), window.dispatchEvent(new Event(GRAMMATIK_GEAENDERT)), geaendert?.())}
        />
      )}
      {zettelDruck && <ZettelDruck titel={titel} zettel={zettelDruck} adresse={d.adresse || window.location.origin} schliessen={() => setZettelDruck(null)} />}
      {eintragen && (
        <LernendeEintragen
          id={id}
          titel={titel}
          adresse={d.adresse || window.location.origin}
          schonDa={lernende.map((l) => l.name)}
          schliessen={() => (setEintragen(false), neuLaden())}
        />
      )}
      {hinzu && <Hinzufuegen id={id} schliessen={() => (setHinzu(false), neuLaden())} />}
      {klasse && <KlasseZuordnen id={id} schliessen={(g) => (setKlasse(false), g && neuLaden())} />}
      <Modal opened={Boolean(gast)} onClose={() => setGast(null)} title={gast ? `Zugang für ${gast.name}` : ''}>
        {gast && (
          <Stack gap="sm" data-gast-zugang>
            <Text size="sm">
              {gast.zugang?.length === 8
                ? `${gast.name} meldet sich auf der Lernseite unter „Mit Code öffnen“ direkt mit dem persönlichen Code an.`
                : `So kommt ${gast.name} an einem anderen Tag oder Gerät wieder hinein: Code des Trainings eingeben, „Schon dabei?“ wählen, dann Name und persönlicher Code.`}
            </Text>
            <SimpleGrid cols={2}>
              <div>
                <Text size="xs" c="dimmed">
                  Code des Trainings
                </Text>
                <Title order={3} ff="monospace">
                  {d.code ?? '–'}
                </Title>
              </div>
              <div>
                <Text size="xs" c="dimmed">
                  Persönlicher Code
                </Text>
                <Title order={3} ff="monospace" data-gast-code>
                  {gast.zugang || '–'}
                </Title>
              </div>
            </SimpleGrid>
            {!gast.zugang && (
              <Text size="xs" c="dimmed">
                Der Code wurde vor der Anzeige-Funktion vergeben und ist nicht lesbar gespeichert – ein neuer Code ersetzt ihn.
              </Text>
            )}
            <Group justify="flex-end">
              <Button
                variant="default"
                data-gast-code-neu
                onClick={() =>
                  void senden<{ zugang: string }>(`/server/vokabeln/${id}/gast-code`, { id: gast.id }).then(
                    (r) => (setGast({ ...gast, zugang: r.zugang }), laden()),
                    (e: unknown) => notifyError(e)
                  )
                }
              >
                Neuen Code erzeugen
              </Button>
              {gast.zugang?.length === 8 && (
                <Button leftSection={<IconPrinter size={16} />} onClick={() => setZettelDruck([{ name: gast.name, zugang: gast.zugang! }])}>
                  Zettel drucken
                </Button>
              )}
            </Group>
          </Stack>
        )}
      </Modal>
      {qr && d.code && d.link && (
        <Modal opened onClose={() => setQr(false)} title={d.titel} size="lg">
          <Zugang code={d.code} link={d.link} />
          <Text size="sm" c="dimmed" mt="sm">
            Gäste geben Vorname und Anfangsbuchstabe ein und bekommen einen persönlichen Code zum Weiterlernen an anderen Tagen und Geräten.
          </Text>
        </Modal>
      )}
      <Modal opened={loeschen} onClose={() => setLoeschen(false)} title="Kurs löschen?">
        <Text size="sm" mb="md">
          Der Kurs wird samt Lernstand aller Lernenden und der Gastzugänge endgültig gelöscht. Die Vokabelliste selbst bleibt erhalten.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setLoeschen(false)}>
            Abbrechen
          </Button>
          <Button
            color="red"
            onClick={() => void senden(`/server/vokabeln/${id}/loeschen`, {}).then(() => (setLoeschen(false), geaendert?.(), onZurueck()), (e: unknown) => notifyError(e))}
            data-vokabel-loeschen
          >
            Endgültig löschen
          </Button>
        </Group>
      </Modal>
      <Modal opened={Boolean(entfernen)} onClose={() => setEntfernen(null)} title="Aus dieser Freigabe entfernen?">
        {entfernen && (
          <Stack gap="sm">
            <Text size="sm">
              „{entfernen.name}“ verliert sofort den Zugang zu diesen Vokabeln; der Lernstand dazu wird gelöscht.
              {entfernen.gast ? ' Das Gastkonto wird ganz gelöscht.' : ' Das IServ-Konto selbst bleibt bestehen.'}
            </Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setEntfernen(null)}>
                Abbrechen
              </Button>
              <Button color="red" data-gast-entfernen-bestaetigen onClick={() => (aendern('gast-entfernen', { id: entfernen.id }), setEntfernen(null))}>
                Entfernen
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </>
  )

  // ---------------------------------------------------------------- Eingebettet: nur ein Bereich
  if (eingebettet && nurReiter)
    return (
      <Stack gap="md" data-lernstand data-kurs-seite={id} data-eingebettet>
        {d.status !== 'offen' && (
          <Badge color="gray" w="fit-content">
            abgeschlossen
          </Badge>
        )}
        {/* Zugang per QR-Code auch in „Meine Klassen“ (22.12.2026, aus Sprachenlernen übernommen) – nicht bei IServ-Gruppen */}
        {nurReiter === 'vokabeln' && !d.iservGruppe && (
          <Group gap="sm" data-kurs-qr-leiste={d.code ? 'an' : 'aus'}>
            <Switch
              label="Auch per QR-Code / Code zugänglich"
              checked={Boolean(d.code)}
              onChange={(e) => aendern('qr', { an: e.currentTarget.checked })}
              data-kurs-qr-schalter
            />
            {d.code && d.link && (
              <Button size="compact-sm" variant="light" leftSection={<IconQrcode size={14} />} onClick={() => setQr(true)} data-kurs-qr-zeigen>
                QR-Code zeigen
              </Button>
            )}
          </Group>
        )}
        {nurReiter === 'vokabeln' ? vokabeln : grammatikInhalt}
        <Modal opened={einstellungenOffen} onClose={einstellungenSchliessen} title={`Kurseinstellungen – ${titel}`} size="lg">
          {einstellungen}
        </Modal>
        {fenster}
      </Stack>
    )

  return (
    <Stack gap="md" data-lernstand data-kurs-seite={id}>
      {!eingebettet && (
        <Button
          variant="subtle"
          leftSection={<IconArrowLeft size={16} />}
          onClick={rueck.los}
          w="fit-content"
          data-zurueck={rueck.aus ? 'meineklassen' : undefined}
        >
          {rueck.name}
        </Button>
      )}
      <KennzahlenKopf
        data-kurs-kopf
        links={!eingebettet ? <LernstandSymbol faecher={d.gesamt.faecher} art="verlauf" fach={d.fach} groesse={48} /> : undefined}
        titel={
          !eingebettet ? (
            <Group gap="xs">
              <Title order={3} data-kurs-titel>
                {titel}
              </Title>
              {d.status !== 'offen' && <Badge color="gray">abgeschlossen</Badge>}
            </Group>
          ) : undefined
        }
        untertitel={!eingebettet ? [d.lerngruppe, d.fach].filter(Boolean).join(' · ') : undefined}
        rechts={
          !eingebettet ? (
            <Group gap="xs">
              {/* „Als Schüler ansehen" (09.10.2026, wie in „Meine Klassen"): Fenster gleich auf diesem Kurs */}
              <AlsSchuelerAnsehen kursId={id} gruppe={d.lerngruppeId || undefined} klasse={d.lerngruppeId && d.lerngruppe ? d.lerngruppe : titel} />
              {/* „Test planen" (02.11.2026): ersetzt „Zeitraum und Test" der Kurseinstellungen */}
              <TestPlanenKnopf kursId={id} termin={d.testTermin} klasse={titel} />
              {/* Klassenspiel (02.11.2026): Lehrkraft hostet ein Spiel für die ganze Klasse */}
              <KlassenspielKnopf kursId={id} />
              {d.code && d.link && !d.iservGruppe && (
                <Button variant="light" leftSection={<IconQrcode size={16} />} onClick={() => setQr(true)} data-vokabel-qr-zeigen>
                  QR-Code
                </Button>
              )}
            </Group>
          ) : undefined
        }
        zahlen={zahlen}
      />
      <Tabs value={reiter} onChange={(v) => v && setReiter(v as KursReiter)} keepMounted={false} data-kurs-reiterleiste>
        <Tabs.List>
          <Tabs.Tab value="ueberblick" leftSection={<IconLayoutDashboard size={16} />} data-kurs-reiter="ueberblick">
            Überblick
          </Tabs.Tab>
          <Tabs.Tab value="vokabeln" leftSection={<IconBooks size={16} />} data-kurs-reiter="vokabeln">
            Vokabeln
          </Tabs.Tab>
          <Tabs.Tab
            value="grammatik"
            leftSection={<IconBook2 size={16} />}
            rightSection={
              entwuerfe ? (
                <Tooltip label="Entwürfe zum Prüfen">
                  <Badge size="xs" color="yellow" circle>
                    {entwuerfe}
                  </Badge>
                </Tooltip>
              ) : undefined
            }
            data-kurs-reiter="grammatik"
          >
            Grammatik
          </Tabs.Tab>
          {sprechDa && (
            <Tabs.Tab value="sprechen" leftSection={<IconMicrophone size={16} />} data-kurs-reiter="sprechen">
              Sprechen
            </Tabs.Tab>
          )}
          <Tabs.Tab value="lernende" leftSection={<IconUsers size={16} />} data-kurs-reiter="lernende">
            Lernende ({lernende.length})
          </Tabs.Tab>
          <Tabs.Tab value="einstellungen" leftSection={<IconSettings size={16} />} data-kurs-reiter="einstellungen" ml="auto">
            Einstellungen
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="ueberblick" pt="md">
          {ueberblick}
        </Tabs.Panel>
        <Tabs.Panel value="vokabeln" pt="md">
          {vokabeln}
        </Tabs.Panel>
        <Tabs.Panel value="grammatik" pt="md">
          {grammatikInhalt}
        </Tabs.Panel>
        {sprechDa && (
          <Tabs.Panel value="sprechen" pt="md">
            <SprechenReiter vokId={id} />
          </Tabs.Panel>
        )}
        <Tabs.Panel value="lernende" pt="md">
          {lernendeInhalt}
        </Tabs.Panel>
        <Tabs.Panel value="einstellungen" pt="md">
          {einstellungen}
        </Tabs.Panel>
      </Tabs>
      {fenster}
    </Stack>
  )
}

const kursInfo = (d: Lernstanddaten, id: string): Parameters<typeof LernendeTabelle>[0]['kurs'] => ({
  id,
  fach: d.fach,
  sprache: d.sprache ?? '',
  lerngruppe: d.lerngruppe,
  woerter: d.woerter,
  quelle: d.quelle,
  lerngruppeId: d.lerngruppeId
})

/** Problemwörter der Lerngruppe (zugeklappt); Fehlerquote und typische Falschantworten nur im Expertenmodus */
function ProblemWoerter({ d, aendern }: { d: Lernstanddaten; aendern: (was: string, daten: Record<string, unknown>) => void }): React.JSX.Element {
  const experte = useExperte()
  const [offen, setOffen] = useGemerkt('vok-problemwoerter-offen', false)
  return (
    <Card withBorder radius="md" padding="sm">
      <KastenKopf
        titel={`Problemwörter der Lerngruppe${d.problem.length ? ` (${d.problem.length})` : ''}`}
        offen={offen}
        umschalten={() => setOffen(!offen)}
        data-problemwoerter-kopf
      />
      {offen && (
        <div style={{ marginTop: 8 }}>
          {d.problem.length === 0 ? (
            <Text size="sm" c="dimmed">
              Noch keine – sie erscheinen, sobald genug geübt ist.
            </Text>
          ) : (
            <Table striped data-karten>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Wort</Table.Th>
                  {experte && <Table.Th>Fehlerquote</Table.Th>}
                  {experte && <Table.Th>Typische Falschantworten</Table.Th>}
                  <Table.Th style={{ width: 40 }} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {d.problem.map((p) => (
                  <Table.Tr key={p.id} data-problemwort={p.id}>
                    <Table.Td>
                      <b>{p.term}</b> – {p.translation}
                    </Table.Td>
                    {experte && <Table.Td>{Math.round(p.quote * 100)} %</Table.Td>}
                    {experte && <Table.Td>{p.typisch.join(' · ') || '–'}</Table.Td>}
                    <Table.Td>
                      <Tooltip label="Aus der Liste nehmen – kommt wieder, wenn neue Fehler dazukommen">
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          onClick={() => aendern('problem-aus', { id: p.id })}
                          aria-label={`${p.term} aus der Liste nehmen`}
                          data-problem-aus={p.id}
                        >
                          <IconX size={16} />
                        </ActionIcon>
                      </Tooltip>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </div>
      )}
    </Card>
  )
}

/** Reiter „Einstellungen": Wichtiges offen, Feineinstellungen im Expertenmodus bzw. unter „Alle Optionen" */
function Einstellungen({
  d,
  id,
  aendern,
  beenden,
  loeschen,
  eingebettet
}: {
  d: Lernstanddaten
  id: string
  aendern: (was: string, daten: Record<string, unknown>) => void
  beenden: () => void
  loeschen: () => void
  eingebettet: boolean
}): React.JSX.Element {
  // null = nicht in Bearbeitung; '' = Feld gerade leer (02.11.2026: Rücktaste setzte sonst den alten Wert zurück)
  const [ziel, setZiel] = useState<number | string | null>(null)
  const [ueberschrift, setUeberschrift] = useState(d.ueberschrift ?? '')
  const [symbol, setSymbol] = useState<string | null>(null)
  const experte = useExperte()
  useEffect(() => {
    if (eingebettet) return
    let aus = false
    void holen<{ zuweisungen: { id: string; symbol?: string }[] }>('/server/vokabeln')
      .then((r) => !aus && setSymbol(r.zuweisungen.find((x) => x.id === id)?.symbol ?? 'verlauf'))
      .catch(() => undefined)
    return () => {
      aus = true
    }
  }, [id, eingebettet, experte])
  const mitWoertern = d.woerter.length > 0
  return (
    <OptionenBereich>
      <Stack gap="lg" maw={760} data-kurs-einstellungen>
        {/* „Zeitraum und Test" entfällt (02.11.2026, Wunsch der Lehrkraft): Testtermin und Inhalt im Fenster „Test planen"
             (Knopf neben „Als Schüler ansehen"); hier bleibt nur das Ende des Lernzeitraums. Feste Klasse (09.10.2026): kein
             Enddatum – ein schon gesetztes lässt sich noch löschen */}
        {(!d.klassenKurs || d.bis) && (
          <Card withBorder radius="md" padding="md" data-kurs-lernzeitraum>
            <div style={{ width: 260 }}>
              <TextInput
                type="date"
                label="Lernzeitraum bis"
                description={d.klassenKurs ? 'Kurs der Klasse: Datum löschen, dann läuft er weiter.' : 'Danach ist der Kurs abgeschlossen.'}
                leftSection={<IconCalendarEvent size={14} />}
                value={alsFeld(d.bis)}
                onChange={(e) => aendern('zeitraum', { bis: ausFeld(e.currentTarget.value, '23:59:00') })}
                data-vokabel-bis-aendern
              />
              <KalenderHinweis wert={alsFeld(d.bis)} richtung="vor" verschieben={(t) => aendern('zeitraum', { bis: ausFeld(t, '23:59:00') })} />
            </div>
          </Card>
        )}
        {mitWoertern && (
          <Card withBorder radius="md" padding="md" data-vokabel-tag>
            <Text fw={700} mb="sm">
              Üben und Spiele
            </Text>
            <Stack gap="md">
              <NumberInput
                label="Neue Vokabeln pro Tag"
                description="vor den Spielen; geübt wird in 10er-Schritten"
                min={1}
                max={200}
                w={230}
                value={ziel === null ? d.tagesziel ?? 10 : ziel}
                onChange={setZiel}
                onBlur={() => {
                  // Leer gelassen: der bisherige Wert bleibt; sonst auf 1–200 begrenzt speichern
                  const n = ziel === null || ziel === '' ? NaN : Math.round(Number(ziel))
                  if (Number.isFinite(n)) {
                    const neu = Math.max(1, Math.min(200, n))
                    if (neu !== d.tagesziel) aendern('tagesziel', { tagesziel: neu })
                  }
                  setZiel(null)
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                data-vokabel-tagesziel
              />
              <Switch
                label="Spiele heute schon freischalten"
                description="gilt nur für heute – Vokabel- und Grammatikspiele, ohne erst die Tagesübung zu machen"
                checked={Boolean(d.spieleFrei)}
                onChange={(e) => aendern('spiele', { frei: e.currentTarget.checked })}
                data-vokabel-spiele-frei
              />
              <Switch
                label="Zusammen spielen erlauben"
                description="Kooperativ- und Versus-Spiele mit Einladungscode – z. B. vor einem Test abschalten"
                checked={d.zusammen !== false}
                onChange={(e) => aendern('zusammen', { an: e.currentTarget.checked })}
                data-vokabel-zusammen
              />
              <NurExperte geaendert={d.verbspiele ? `Verbspiele ${d.verbspiele === 'an' ? 'an' : 'aus'}` : false}>
                <Select
                  label="Unregelmäßige Verben (Spiele und Stammformen)"
                  description="Automatisch: erst wenn die Vergangenheit laut Lehrwerk-Stand oder freigegebener Grammatik dran war"
                  data={[
                    { value: '', label: 'automatisch' },
                    { value: 'an', label: 'jetzt freischalten' },
                    { value: 'aus', label: 'ausblenden' }
                  ]}
                  value={d.verbspiele ?? ''}
                  onChange={(w) => aendern('verbspiele', { wert: w ?? '' })}
                  allowDeselect={false}
                  maw={420}
                  data-vokabel-verbspiele
                />
              </NurExperte>
            </Stack>
          </Card>
        )}
        {/* Erinnerungen zum Üben (10.10.2026): Vorgabe angeboten (auch in älteren Kursen), die Lehrkraft kann abschalten; Lernende erlauben sie auf ihrem Gerät */}
        <Card withBorder radius="md" padding="md" data-kurs-erinnerungen>
          <Text fw={700} mb="sm">
            Erinnerungen
          </Text>
          <Switch
            label="Erinnerungen zum Üben anbieten"
            description="Vorgabe: an. Lernende werden einmal gefragt, ob ihr Handy oder Tablet kurze Hinweise zum Üben zeigen darf – höchstens einen am Tag, nie während der Schulzeit, ohne Namen in der Nachricht. Sie können sie jederzeit selbst ausschalten."
            checked={d.erinnerungen !== false}
            onChange={(e) => aendern('erinnerungen', { an: e.currentTarget.checked })}
            data-kurs-erinnerungen-an
          />
          {d.erinnerungen !== false && (
            <Text size="sm" c="dimmed" mt="xs" data-kurs-erinnerungen-aktiv={d.erinnerungenAktiv ?? 0}>
              {d.erinnerungenAktiv === 1 ? '1 Lernende/r hat' : `${d.erinnerungenAktiv ?? 0} Lernende haben`} Erinnerungen eingeschaltet.
            </Text>
          )}
          {/* Zugang (28.10.2026, Wunsch der Lehrkraft): auf iPad/iPhone kommen Erinnerungen nur in der Web-App vom Home-Bildschirm an */}
          {d.erinnerungen !== false && (
            <Text
              size="sm"
              c="dimmed"
              mt={4}
              data-kurs-zugang-homescreen={d.zugang?.homescreen ?? 0}
              data-kurs-zugang-webview={d.zugang?.webview ?? 0}
            >
              Vom Home-Bildschirm (Web-App) geöffnet: {d.zugang?.homescreen ?? 0}
              {(d.zugang?.webview ?? 0) > 0 ? ` · in einer Web-Ansicht einer anderen App: ${d.zugang?.webview}` : ''} (letzte 30 Tage). Auf iPad und iPhone kommen
              Erinnerungen nur dort an, wo die App vom Home-Bildschirm geöffnet wird.
            </Text>
          )}
        </Card>
        <NurExperte>
          <Card withBorder radius="md" padding="md" data-kurs-darstellung>
            <Text fw={700} mb="sm">
              Darstellung
            </Text>
            <Stack gap="md">
              <TextInput
                label="Überschrift (sehen die Lernenden)"
                description="Leer lassen für den Standard „Jahr - Lerngruppe - Fach“"
                value={ueberschrift}
                onChange={(e) => setUeberschrift(e.currentTarget.value)}
                onBlur={() => ueberschrift !== (d.ueberschrift ?? '') && aendern('ueberschrift', { text: ueberschrift })}
                maw={420}
                data-kurs-ueberschrift
              />
              {symbol && (
                <div>
                  <Text size="sm" fw={500} mb={4}>
                    Symbol in der Kursliste
                  </Text>
                  <SegmentedControl
                    value={symbol}
                    onChange={(v) => (setSymbol(v), aendern('symbol', { art: v }))}
                    data={[
                      { value: 'verlauf', label: 'Lernstand-Ring' },
                      { value: 'farbe', label: 'Fachfarbe' }
                    ]}
                    data-kurs-symbol
                  />
                </div>
              )}
            </Stack>
          </Card>
        </NurExperte>
        {/*
          Beenden/Löschen nur für spontane Gruppen (09.10.2026, abgestimmt): Der Kurs einer festen Klasse läuft über die
          Schuljahre; ein (früher) beendeter lässt sich wieder öffnen.
        */}
        {(!d.klassenKurs || d.status !== 'offen') && (
          <Card withBorder radius="md" padding="md" data-kurs-verwalten>
            <Text fw={700} mb="sm">
              Kurs
            </Text>
            <Group gap="xs">
              <Button variant="default" onClick={beenden} data-vokabel-status>
                {d.status === 'offen' ? 'Kurs beenden' : 'Wieder öffnen'}
              </Button>
              {!d.klassenKurs && (
                <Button variant="subtle" color="red" leftSection={<IconTrash size={16} />} onClick={loeschen} data-kurs-loeschen>
                  Kurs löschen …
                </Button>
              )}
            </Group>
          </Card>
        )}
        <AlleOptionen />
      </Stack>
    </OptionenBereich>
  )
}
