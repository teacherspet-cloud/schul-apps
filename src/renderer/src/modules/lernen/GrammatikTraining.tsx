/**
 * App „Grammatiktraining" (06.10.2026, abgestimmt mit der Lehrkraft) – Grundgerüst wie „Vokabeltraining".
 *
 *  - Freigeben: Fach (Fremdsprachen der Lehrkraft), Jahrgang, Thema aus dem Lehrplan-Katalog (oder eigenes), dazu
 *    Lerngruppe / Einzelne / QR-Code. Der Aufgabenpool entsteht im Hintergrund mit dem eigenen KI-Zugang
 *    (lernen/grammatikErzeugen.ts) und steht danach hier als Entwurf: kurz ansehen, einzelne Aufgaben streichen,
 *    freigeben. Freigegeben wird nie ungesehen.
 *  - Lernstand je Person (sicher / heute fällig / aktiv in den letzten 7 Tagen), Problemaufgaben, Regelkarten.
 */
import { fachDerSprache } from '@shared/fachobleute'
import { AlleOptionen, NurExperte, OptionenBereich } from '../../shared/components/NurExperte'
import { useDokumentOeffner, useRueckweg } from '../../shared/navigation'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Checkbox,
  Container,
  Group,
  Loader,
  Modal,
  MultiSelect,
  Progress,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Textarea,
  Title,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import { IconArrowLeft, IconPlus, IconQrcode, IconSparkles, IconTrash, IconX } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { type GrammatikPaket } from '@shared/grammatiktrainer'
import { AppKopf, useProgrammFarbe } from '../../shared/components/AppKopf'
import { ListenSuche } from '../../shared/components/AppSuche'
import { starteAuftrag } from '../../shared/auftraege'
import { useAppSettings } from '../../shared/settingsStore'
import HaeufigSelect from '../../shared/components/HaeufigSelect'
import KalenderHinweis from '../../shared/components/KalenderHinweis'
import { notifyError, notifySuccess } from '../../shared/util'
import { GRAMMAR_TOPICS, hasGrammar, teilformenAuftrag, teilformenFuer } from '../arbeitsblatt/didactics/grammar'
import { AUFGABEN_JE_FELD, kernZahl, regelIdVon, UEBUNGEN, type BankZahlen, type Stufe } from '@shared/grammatikBank'
import { BANK_EREIGNIS, bankSpeichern, bankZahlenLaden } from '../grammatikformen/bank'
import { teilbereicheVon, teilHinweise, kennungLabel } from '../grammatikformen/grammatikformen'
import { erzeugeBankAufgaben } from './grammatikBankErzeugen'
import GrammatikAuswahl from '../arbeitsblatt/steps/GrammatikAuswahl'
import { SUBJECTS } from '../arbeitsblatt/model/subjects'
import { Zugang } from '../onlinetest/OnlinetestModule'
import { holen, senden } from '../onlinetest/serverApi'
import { useAlleLernenden } from './LernendeWahl'
import { VerbFreigabe } from './VerbFreigabe'
import { istVerbSprache, type VerbEintrag } from '@shared/verben'
import { formSpalten, verbAufgaben, verbKarten } from '@shared/verbTraining'
import { VokabelQuelle, type VokabelAuswahl } from './VokabelQuelle'
import { AufgabenEditor } from './kurs/AufgabenEditor'
import { grundwortschatzBis } from '@shared/lateinGrundwortschatz'
import { erzeugeGrammatikPaket, lateinLernjahr, erzeugungsHinweis } from './grammatikErzeugen'
import { bekanntNachStand } from '@shared/zeitformSperre'
import { ausFeld, useLerngruppen } from './VokabelTraining'
import { kursGrammatikDocId } from './kurs/auftragsZiel'
import { grammatikUnits, naechsteGrammatik, normName, vorwahlBuch, type VorwahlDaten } from '@shared/lehrwerkVorwahl'
import { grammatikKapitel, lehrwerkeMitGrammatik, unitEintraege } from '../arbeitsblatt/didactics/grammatikAuswahl'
import { abgleichText, freigabeAbgleich, schonImKurs, type BestehendeGrammatik } from './kurs/freigabeAbgleich'
import FreigabePlanen, { planGeaendert, planKnopf, planKoerper, planMeldung, planStart, type PlanWahl } from '../../shared/components/FreigabePlanen'
import { gruppenAuswahl } from '../../shared/lerngruppenWahl'
import ZahlFeld from '../../shared/components/ZahlFeld'
import { SpitznamenHaken } from '../../shared/components/SpitznamenHaken'

interface Zuweisung {
  id: string
  titel: string
  fach: string
  thema: string
  lerngruppe: string
  aufgaben: number
  lernende: number
  sicherSchnitt: number
  status: string
  erstellt: string
  code?: string
  link?: string
}

/** Fertig erzeugt, noch nicht freigegeben – auf diesem Gerät gemerkt */
export interface Entwurf {
  schluessel: string
  titel: string
  fach: string
  sprache: string
  thema: string
  empfaenger: {
    lerngruppeId: string
    schueler: string[]
    gaeste: boolean
    /** Gäste mit Spitzname trotz IServ (03.12.2026) */
    spitznamen?: boolean
    bis: number | null
    gruppe: string
    vokId?: string
    /** „Planen …" schon beim Anlegen gewählt (09.10.2026) – die Sichtung übernimmt es */
    plan?: PlanWahl
    /** Extra (Förder/Forder, 08.10.2026): für wen (Nutzer-Kennungen) und wer dieselbe Schwäche/Stärke hat */
    art?: 'foerder' | 'forder'
    fuer?: { id: string; name: string }[]
    gleiche?: { id: string; name: string }[]
  }
  /** Angaben der Freigabe (Themen, Teilformen, Klasse, Lehrwerk – 08.10.2026) */
  info?: { themen: string[]; teilformen: string[]; jahrgang?: number; lehrwerk?: { buch?: string; unit?: string }; fuerRegeln?: string[] }
  paket: GrammatikPaket
  /**
   * Aufgabenbank (13.10.2026): Formen ohne hinterlegte Aufgaben – die KI hat sie je Teilbereich erzeugt; beim Freigeben
   * werden sie an der Form hinterlegt und dem Kurs aus der Bank zugewiesen. Je Regelkarte steht der Teilbereich in `kennung`.
   */
  bank?: { formen: { thema: string; titel: string; teile: string[] }[] }
}

const ENTWUERFE = 'grammatik-entwuerfe'
const EREIGNIS = 'grammatik-entwuerfe'
export const ladeEntwuerfe = (): Entwurf[] => {
  try {
    return JSON.parse(localStorage.getItem(ENTWUERFE) ?? '[]') as Entwurf[]
  } catch {
    return []
  }
}
export const speichereEntwuerfe = (l: Entwurf[]): void => {
  try {
    localStorage.setItem(ENTWUERFE, JSON.stringify(l))
  } catch {
    // ohne Speicher bleibt der Entwurf nur bis zum Neuladen
  }
  window.dispatchEvent(new Event(EREIGNIS))
}
export function useEntwuerfe(): Entwurf[] {
  const [l, setL] = useState(ladeEntwuerfe)
  useEffect(() => {
    const neu = (): void => setL(ladeEntwuerfe())
    window.addEventListener(EREIGNIS, neu)
    return () => window.removeEventListener(EREIGNIS, neu)
  }, [])
  return l
}

/**
 * Sprachfächer mit Grammatik-Katalog (auch Latein, Griechisch, Deutsch, DaZ): alle, die eigenen der Lehrkraft zuerst.
 * Seit 07.10.2026 bleiben die übrigen wählbar (Fachfeld: im Standardmodus nur die eigenen, weitere per Eintippen);
 * verglichen wird über die Kennung – vorher über den Namen, und „DaZ" galt so nie als eigenes Fach.
 */
const SPRACHE_OHNE_FS: Record<string, string> = { latein: 'la', griechisch: 'grc', deutsch: 'de', daz: 'de' }
function useSprachFaecher(): { id: string; label: string; sprache: string }[] {
  const eigene = useAppSettings((s) => s.settings.eigeneFaecher)
  return useMemo(() => {
    const alle = SUBJECTS.filter((s) => hasGrammar(s.id)).map((s) => ({
      id: s.id,
      label: s.label,
      sprache: s.foreignLanguage ?? SPRACHE_OHNE_FS[s.id] ?? 'de'
    }))
    const meine = new Set(eigene ?? [])
    return [...alle.filter((s) => meine.has(s.id)), ...alle.filter((s) => !meine.has(s.id))]
  }, [eigene])
}

export function GrammatiktrainingModule({ active }: { active: boolean }): React.JSX.Element | null {
  const [liste, setListe] = useState<Zuweisung[] | null>(null)
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  const [neu, setNeu] = useState(false)
  // openDocument('grammatiktraining', id) – z. B. aus „Meine Klassen" (06.10.2026)
  useDokumentOeffner('grammatiktraining', async (id) => setGewaehlt(id))
  const [suche, setSuche] = useState('')
  const [ansehen, setAnsehen] = useState<Entwurf | null>(null)
  const [qr, setQr] = useState<Zuweisung | null>(null)
  const entwuerfe = useEntwuerfe()
  const farbe = useProgrammFarbe()
  const laden = useCallback(() => {
    void holen<{ zuweisungen: Zuweisung[] }>('/server/grammatik').then(
      // Aus dem Kurs entfernte Grammatik (08.10.2026) nur auf der Kursseite unter „Entfernt"
      (d) => setListe(d.zuweisungen.filter((z) => z.status !== 'entfernt')),
      () => setListe([])
    )
  }, [])
  useEffect(() => {
    if (active) laden()
  }, [active, laden])
  if (!active) return null
  const q = suche.trim().toLowerCase()
  const sichtbar = (liste ?? []).filter((z) => !q || `${z.titel} ${z.fach} ${z.lerngruppe} ${z.thema}`.toLowerCase().includes(q))
  return (
    <Container size="xl" py="lg" data-grammatiktraining>
      <AppKopf
        beschreibung="Grammatikthemen zum Üben freigeben – mit Regelkarten und Aufgaben im Karteikasten der Lern-App, dazu Spiele. Hier steht der Lernstand."
        hauptknopf={
          <Button leftSection={<IconPlus size={16} />} radius="md" color={farbe} onClick={() => setNeu(true)} data-grammatik-freigeben>
            Grammatik freigeben
          </Button>
        }
        suche={<ListenSuche wert={suche} setzen={setSuche} platzhalter="Thema, Fach, Lerngruppe …" />}
      />
      {neu && <Freigeben schliessen={() => setNeu(false)} />}
      {ansehen && (
        <EntwurfAnsehen
          e={ansehen}
          schliessen={() => setAnsehen(null)}
          fertig={() => {
            setAnsehen(null)
            laden()
          }}
        />
      )}
      {qr?.code && qr.link && (
        <Modal opened onClose={() => setQr(null)} title={qr.titel} size="lg">
          <Zugang code={qr.code} link={qr.link} />
        </Modal>
      )}
      {gewaehlt ? (
        <Lernstand id={gewaehlt} zurueck={() => (setGewaehlt(null), laden())} />
      ) : (
        <Stack>
          {entwuerfe.length > 0 && (
            <SimpleGrid cols={{ base: 1, md: 2 }}>
              {entwuerfe.map((e) => (
                <Card key={e.schluessel} withBorder radius="md" style={{ borderColor: 'var(--mantine-color-teal-6)' }} data-grammatik-entwurf>
                  <Badge color="teal" mb={6}>
                    fertig – noch nicht freigegeben
                  </Badge>
                  <Text fw={700}>{e.titel}</Text>
                  <Text size="sm" c="dimmed" mb="sm">
                    {e.paket.regeln.length} Regelkarten · {e.paket.aufgaben.length} Aufgaben · für {e.empfaenger.gruppe}
                  </Text>
                  <Group gap="xs">
                    <Button size="xs" onClick={() => setAnsehen(e)} data-entwurf-ansehen>
                      Ansehen und freigeben
                    </Button>
                    <Button
                      size="xs"
                      variant="subtle"
                      color="red"
                      onClick={() => speichereEntwuerfe(ladeEntwuerfe().filter((x) => x.schluessel !== e.schluessel))}
                    >
                      Verwerfen
                    </Button>
                  </Group>
                </Card>
              ))}
            </SimpleGrid>
          )}
          {!liste ? (
            <Center h="30vh">
              <Loader />
            </Center>
          ) : liste.length === 0 && !entwuerfe.length ? (
            <Alert title="Noch kein Grammatiktraining">
              Mit „Grammatik freigeben“ ein Thema wählen – die KI erstellt Regelkarten und rund 40 Aufgaben, die vor dem Freigeben angesehen werden.
            </Alert>
          ) : (
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
              {sichtbar.map((z) => (
                <Card key={z.id} withBorder radius="md" padding="md" data-grammatik-zuweisung={z.titel}>
                  <UnstyledButton onClick={() => setGewaehlt(z.id)} style={{ display: 'block', width: '100%' }}>
                    <Group justify="space-between" wrap="nowrap">
                      <Text fw={700}>{z.titel}</Text>
                      {z.status !== 'offen' && <Badge color="gray">beendet</Badge>}
                    </Group>
                    <Text size="sm" c="dimmed">
                      {z.fach} · {z.lerngruppe} · {z.aufgaben} Aufgaben · {z.lernende} Lernende
                    </Text>
                    <Progress mt={8} value={z.sicherSchnitt * 100} radius="xl" color="grape" />
                    <Text size="xs" c="dimmed" mt={4}>
                      im Schnitt {Math.round(z.sicherSchnitt * 100)} % sicher
                    </Text>
                  </UnstyledButton>
                  {z.code && (
                    <Button mt="xs" size="xs" variant="light" leftSection={<IconQrcode size={14} />} onClick={() => setQr(z)}>
                      QR-Code
                    </Button>
                  )}
                </Card>
              ))}
            </SimpleGrid>
          )}
        </Stack>
      )}
    </Container>
  )
}

/** Vorbelegung aus einem Vokabeltraining (08.10.2026): Empfänger = dessen Lernende, Fach und Unit wie dort */
export interface GrammatikVorgabe {
  vokId: string
  titel: string
  sprache?: string
  lehrwerk?: { buch?: string; unit?: string }
  /** Kurs einer festen Klasse (09.10.2026): kein „Übungszeitraum bis" */
  klassenKurs?: boolean
}

export function Freigeben({ schliessen, vorgabe }: { schliessen: () => void; vorgabe?: GrammatikVorgabe }): React.JSX.Element {
  const faecher = useSprachFaecher()
  const { settings } = useAppSettings()
  // Fach des Kurses: zuerst das Fach der Sprache (de → Deutsch, nicht DaZ; 13.10.2026), sonst das erste mit dieser Sprache
  const [fachId, setFachId] = useState<string | null>(
    (vorgabe?.sprache && (faecher.find((f) => f.id === fachDerSprache(vorgabe.sprache!))?.id ?? faecher.find((f) => f.sprache === vorgabe.sprache)?.id)) ||
      (faecher[0]?.id ?? null)
  )
  const [jahrgang, setJahrgang] = useState<number>(6)
  const [themenIds, setThemenIds] = useState<string[]>([])
  const [eigenes, setEigenes] = useState('')
  const [wunsch, setWunsch] = useState('')
  /*
   * Wortschatz der Aufgaben (07.10.2026, abgestimmt für Latein, gilt für alle Sprachen): frei (zur Klasse passend),
   * mitgelieferter Grundwortschatz (Latein) oder aus Lehrwerk bzw. eigener Vokabelliste.
   */
  const [wortArt, setWortArt] = useState<'frei' | 'grund' | 'liste'>('frei')
  const [wortListe, setWortListe] = useState<VokabelAuswahl | null>(null)
  const [art, setArt] = useState<'gruppe' | 'einzeln' | 'code' | 'vok'>(vorgabe ? 'vok' : 'gruppe')
  // Lernende eines Vokabeltrainings – fest verbunden (08.10.2026)
  const [vokId, setVokId] = useState<string | null>(vorgabe?.vokId ?? null)
  const [vokListe, setVokListe] = useState<{ id: string; titel: string; lerngruppe: string }[]>(
    vorgabe ? [{ id: vorgabe.vokId, titel: vorgabe.titel, lerngruppe: '' }] : []
  )
  useEffect(() => {
    if (art !== 'vok' || vokListe.length > 1) return
    void holen<{ zuweisungen: { id: string; titel: string; lerngruppe: string; status: string }[] }>('/server/vokabeln').then(
      (r) => setVokListe(r.zuweisungen.filter((z) => z.status === 'offen')),
      () => undefined
    )
  }, [art]) // eslint-disable-line react-hooks/exhaustive-deps
  // Unregelmäßige Verben statt Grammatikthema (07.10.2026) – ohne KI aus der Verbliste
  const [modus, setModus] = useState<'thema' | 'verben'>('thema')
  const [verbWahl, setVerbWahl] = useState<{ verben: VerbEintrag[]; titel: string }>({ verben: [], titel: '' })
  const [gruppe, setGruppe] = useState<string | null>(null)
  const [einzelne, setEinzelne] = useState<string[]>([])
  const [qr, setQr] = useState(false)
  const [spitznamen, setSpitznamen] = useState(false)
  const [bis, setBis] = useState('')
  // „Planen …" (09.10.2026, wie bei Vokabeln): gilt beim Freigeben nach der Sichtung
  const [plan, setPlan] = useState<PlanWahl>(planStart)
  const { gruppen } = useLerngruppen()
  const alleLernenden = useAlleLernenden()
  const fach = faecher.find((f) => f.id === fachId)
  /*
   * Themenauswahl wie im Arbeitsblatt (GrammatikAuswahl, abgestimmt 06.10.2026). Seit 07.10.2026 mehrere Themen
   * (Wunsch der Lehrkraft); mit Band und Unit schlägt die App die Grammatik der Unit gleich vor.
   */
  const [eigenesAn, setEigenesAn] = useState(false)
  const gewaehlteThemen = eigenesAn ? [] : themenIds.map((id) => GRAMMAR_TOPICS.find((t) => t.id === id && t.subject === fachId)).filter((t) => t !== undefined)
  const thema = eigenesAn ? eigenes.trim() : gewaehlteThemen.map((t) => t.label).join(' · ')
  // Teilformen des Themas (Recherche 06.10.2026): keine gewählt = alle, die zur Klasse passen
  const [teilWahl, setTeilWahl] = useState<string[]>([])
  /*
   * Im Kurs (08.10.2026, Wunsch der Lehrkraft): Speichern erstellt nur für neu Angehaktes Aufgaben, früher Entferntes
   * kommt zurück. Schon freigegebene Grammatik steht seit 09.10.2026 nicht mehr zur Wahl (Grammatik-Tabelle des Kurses:
   * „+ Aufgaben", Entfernen) – der Dialog entfernt nichts mehr.
   */
  const [bestehend, setBestehend] = useState<BestehendeGrammatik[] | null>(vorgabe ? null : [])
  useEffect(() => {
    if (!vorgabe) return
    void holen<{ zuweisungen: { id: string; vokId?: string; art?: string; status: string; themen?: string[] }[] }>('/server/grammatik').then(
      (r) => {
        const liste: BestehendeGrammatik[] = [
          ...r.zuweisungen
            .filter((g) => g.vokId === vorgabe.vokId && !g.art)
            .map((g) => ({
              id: g.id,
              themen: g.themen ?? [],
              status: (g.status === 'entfernt' ? 'entfernt' : g.status === 'offen' ? 'offen' : 'beendet') as BestehendeGrammatik['status']
            })),
          ...ladeEntwuerfe()
            .filter((e) => e.empfaenger.vokId === vorgabe.vokId && !e.empfaenger.art)
            .map((e) => ({ id: e.schluessel, themen: e.info?.themen ?? [], status: 'entwurf' as const }))
        ]
        setBestehend(liste)
        // Schon Freigegebenes ist nicht mehr wählbar – falls die Lehrkraft schneller war als die Liste
        const aktiv = new Set(schonImKurs(liste))
        setThemenIds((t) => t.filter((id) => !aktiv.has(id)))
      },
      (e: unknown) => (notifyError(e), setBestehend([]))
    )
  }, [vorgabe?.vokId]) // eslint-disable-line react-hooks/exhaustive-deps
  /*
   * Lehrwerk vorwählen (09.10.2026, Wunsch der Lehrkraft): Band der Klasse und die Units bis zu ihrem Stand
   * (shared/lehrwerkVorwahl.ts). undefined = lädt noch; null = nichts Passendes (dann wie bisher die Vorgabe des Kurses).
   */
  const [kursLehrwerk, setKursLehrwerk] = useState<{ buch?: string; unit?: string; units?: string[] } | null | undefined>(vorgabe ? undefined : null)
  // Band/Unit, aus denen die Lehrkraft die Themen gewählt hat (GrammatikAuswahl, 25.10.2026)
  const [lehrwerkWahl, setLehrwerkWahl] = useState<{ buch: string; unit?: string } | undefined>(undefined)
  /*
   * Schon für Kurs bzw. Klasse freigegebene Grammatik (10.10.2026, Wunsch der Lehrkraft): standardmäßig ausgeblendet –
   * nur, was für die GANZE Gruppe gilt; Einzel-Freigaben bleiben sichtbar mit Hinweis. Dazu der Vorschlag „als Nächstes"
   * in der Reihenfolge des Lehrwerks.
   */
  const [klassenFrei, setKlassenFrei] = useState<{ frei: string[]; hinweise: Record<string, string>; vorschlag?: string }>({ frei: [], hinweise: {} })
  useEffect(() => {
    if (!vorgabe) return
    let aktiv = true
    void (async () => {
      try {
        const [d, buecher] = await Promise.all([
          holen<VorwahlDaten>(`/server/klassen/vorwahl?kurs=${encodeURIComponent(vorgabe.vokId)}`),
          window.api.textbooks.list()
        ])
        const fachKennung = fachDerSprache(d.sprache || 'en')
        const buch = vorwahlBuch(d, buecher, { land: settings.defaults?.stateId, schulform: settings.defaults?.schoolTypeId })
        const band = buch
          ? lehrwerkeMitGrammatik(fachKennung)
              .filter((b) => normName(buch.id).startsWith(normName(b)) || normName(buch.name) === normName(b))
              .sort((a, b) => b.length - a.length)[0]
          : undefined
        const kapitel = band ? grammatikKapitel(band) : []
        const frei = [...new Set([...(d.grammatikFrei ?? [])])]
        const naechste = band && kapitel.length ? naechsteGrammatik(unitEintraege(fachKennung, band, kapitel[kapitel.length - 1], 'bis'), frei) : null
        const naechsteUnit = naechste ? kapitel.find((k) => naechste.kapitel === k || naechste.kapitel.startsWith(`${k} · `)) : undefined
        if (aktiv)
          setKlassenFrei({
            frei,
            hinweise: Object.fromEntries(
              (d.grammatikEinzeln ?? []).map((e) => [e.id, `für ${e.lernende} ${e.lernende === 1 ? 'Lernende/n' : 'Lernende'} schon freigegeben`])
            ),
            ...(naechste ? { vorschlag: naechste.id } : {})
          })
        if (aktiv) setKursLehrwerk(band ? { buch: band, units: naechsteUnit ? [naechsteUnit] : grammatikUnits(kapitel, band, d) } : null)
        // Klasse des Kurses vorbelegen (09.10.2026): die Zeitform-Sperre richtet sich ohne Lehrwerk-Stand nach ihr
        if (aktiv && d.jahrgang && d.jahrgang >= 1 && d.jahrgang <= 13) setJahrgang(d.jahrgang)
      } catch {
        if (aktiv) setKursLehrwerk(null)
      }
    })()
    return () => {
      aktiv = false
    }
  }, [vorgabe?.vokId]) // eslint-disable-line react-hooks/exhaustive-deps
  // Aufgabenbank (13.10.2026): Was schon hinterlegt ist, wird ohne KI zugewiesen
  const [bankZahlen, setBankZahlen] = useState<BankZahlen | null>(null)
  // Stufen des Kurses (13.10.2026): nach Schulform bzw. wie im Kurs gewählt – die KI schreibt nur für diese
  const [kursStufen, setKursStufen] = useState<Stufe[]>(['m'])
  useEffect(() => {
    if (!vorgabe || !fach?.sprache) return
    bankZahlenLaden(fach.sprache).then(
      (r) => setBankZahlen(r.zahlen),
      () => setBankZahlen({})
    )
    holen<{ stufen: Stufe[] }>(`/server/grammatik/kurs-stufen?vokId=${encodeURIComponent(vorgabe.vokId)}`).then(
      (r) => r.stufen?.length && setKursStufen(r.stufen),
      () => undefined
    )
  }, [vorgabe?.vokId, fach?.sprache]) // eslint-disable-line react-hooks/exhaustive-deps
  const lehrwerkVorwahl = kursLehrwerk ?? vorgabe?.lehrwerk
  /*
   * Lehrwerk der Zuweisung (25.10.2026, Befund der Lehrkraft in der 10b: aus dem Buch gewählte Grammatik stand nicht
   * unter dem Buch): zuerst die Leiste der Auswahl, sonst die Vorwahl des Kurses mit seiner höchsten Unit, sonst die
   * Angabe des Kurses. Gilt für Bank-Zuweisung, KI-Entwurf und Verben gleichermaßen.
   */
  const lehrwerkInfo: { buch: string; unit?: string } | undefined = lehrwerkWahl?.buch
    ? lehrwerkWahl
    : lehrwerkVorwahl?.buch
    ? {
        buch: lehrwerkVorwahl.buch,
        ...(kursLehrwerk?.units?.at(-1) ?? lehrwerkVorwahl.unit ? { unit: kursLehrwerk?.units?.at(-1) ?? lehrwerkVorwahl.unit } : {})
      }
    : vorgabe?.lehrwerk?.buch
    ? { buch: vorgabe.lehrwerk.buch, ...(vorgabe.lehrwerk.unit ? { unit: vorgabe.lehrwerk.unit } : {}) }
    : undefined
  const abgleich = vorgabe && !eigenesAn ? freigabeAbgleich(themenIds, bestehend ?? []) : null
  const query = { subjectId: fachId ?? '', grade: jahrgang, schoolTypeId: settings.defaults?.schoolTypeId, stateId: settings.defaults?.stateId }
  const gruppenName =
    art === 'gruppe'
      ? gruppen.find((g) => g.id === gruppe)?.name ?? ''
      : art === 'einzeln'
      ? `${einzelne.length} Lernende`
      : art === 'vok'
      ? `wie Vokabeltraining „${vokListe.find((v) => v.id === vokId)?.titel ?? ''}“`
      : 'QR-Code'
  const verbSprache = fach && istVerbSprache(fach.sprache) ? fach.sprache : null
  const mitVerben = modus === 'verben' && verbSprache
  /*
   * Feste Klasse (09.10.2026, abgestimmt): Lerngruppe oder Kurs einer Klasse – kein „Übungszeitraum bis" (der Kurs läuft
   * mit der Klasse weiter); spontane Gruppen (QR-Code, einzelne Lernende) behalten das Enddatum.
   */
  const festeKlasse =
    art === 'gruppe' ||
    (art === 'vok' &&
      (vorgabe?.vokId === vokId && vorgabe?.klassenKurs !== undefined ? vorgabe.klassenKurs : Boolean(vokListe.find((v) => v.id === vokId)?.lerngruppe)))
  const empfaengerDa = art === 'gruppe' ? Boolean(gruppe) : art === 'einzeln' ? einzelne.length > 0 : art === 'vok' ? Boolean(vokId) : true
  const kursAbgleich = abgleich && !mitVerben ? abgleich : null
  const aenderungen = kursAbgleich ? kursAbgleich.erzeugen.length + kursAbgleich.wiederherstellen.length : 0
  const bereit = Boolean(fach && (mitVerben ? verbWahl.verben.length >= 4 : kursAbgleich ? bestehend && aenderungen > 0 : thema) && empfaengerDa)
  const vokIdKurs = vorgabe?.vokId ?? (art === 'vok' && vokId ? vokId : undefined)
  /** Teilbereiche einer Form im Kurs: gewählte Teilformen, sonst die zur Klasse passenden, sonst alle (13.10.2026) */
  const teileDerForm = (themaId: string): string[] => {
    const gewaehlt = teilWahl.filter((k) => k.startsWith(`${themaId}/`))
    if (gewaehlt.length) return gewaehlt
    const t = GRAMMAR_TOPICS.find((x) => x.id === themaId)
    const passend = t
      ? teilformenFuer(t, query)
          .filter((x) => x.status !== 'spaeter')
          .map((x) => `${themaId}/${x.teil.id}`)
      : []
    return passend.length ? passend : teilbereicheVon([themaId])
  }
  const erstellen = (): void => {
    if (!fach || !bereit) return
    const empfaenger = {
      lerngruppeId: art === 'gruppe' ? gruppe! : '',
      schueler: art === 'einzeln' ? einzelne : [],
      gaeste: art === 'code' || qr,
      spitznamen: (art === 'code' || qr) && spitznamen,
      bis: festeKlasse ? null : ausFeld(bis, '23:59:00'),
      gruppe: gruppenName,
      ...(art === 'vok' && vokId ? { vokId } : {}),
      ...(plan.modus === 'planen' ? { plan } : {})
    }
    if (mitVerben) {
      // Ohne KI: je Verb eine Karte, dazu die Karten der Verbspiele – als Entwurf zum Ansehen wie bei Themen
      const karten = verbKarten(verbWahl.verben, verbSprache)
      const spalten = formSpalten(verbSprache)
      const paket: GrammatikPaket = {
        thema: verbWahl.titel,
        regeln: [
          {
            id: 'verben',
            titel: 'Unregelmäßige Verben',
            erklaerung: `Unregelmäßige Verben bilden ihre Formen nicht nach der Regel – sie werden gelernt: ${spalten.map((s) => s.label).join(' – ')}.`,
            beispiele: karten.slice(0, 3).map((k) =>
              spalten
                .map((s) => k.formen[s.id])
                .filter(Boolean)
                .join(' – ')
            )
          }
        ],
        aufgaben: verbAufgaben(karten, verbSprache),
        verben: karten,
        verbSprache
      }
      speichereEntwuerfe([
        ...ladeEntwuerfe(),
        {
          schluessel: `${Date.now()}`,
          titel: verbWahl.titel,
          fach: fach.label,
          sprache: fach.sprache,
          thema: verbWahl.titel,
          empfaenger,
          info: { themen: ['verben'], teilformen: [], jahrgang },
          paket
        }
      ])
      notifySuccess(`${karten.length} Verben stehen als Entwurf bereit – ansehen und freigeben.`)
      return schliessen()
    }
    // Kurs: früher Entferntes zurückholen – neue Aufgaben nur für neu Angehaktes
    let neueThemen = gewaehlteThemen
    // Eigenes Thema: keine Katalog-Themen mitschicken (im Kurs stehen dort die schon freigegebenen)
    let neueIds = eigenesAn ? [] : themenIds
    let neueTeile = eigenesAn ? [] : teilWahl
    if (kursAbgleich) {
      const aktionen = kursAbgleich.wiederherstellen.map((id) => senden(`/server/grammatik/${id}/wiederherstellen`, {}))
      if (aktionen.length)
        void Promise.all(aktionen).then(
          () => {
            notifySuccess(`${aktionen.length} wieder im Kurs – der Lernstand gilt weiter.`)
            window.dispatchEvent(new Event('kurs-grammatik-geaendert'))
          },
          (e: unknown) => notifyError(e, 'Nicht alles gespeichert')
        )
      neueIds = kursAbgleich.erzeugen
      neueThemen = gewaehlteThemen.filter((t) => neueIds.includes(t.id))
      neueTeile = teilWahl.filter((k) => neueIds.some((id) => k.startsWith(`${id}/`)))
      if (!neueIds.length) return schliessen()
    }
    const titel = kursAbgleich ? neueThemen.map((t) => t.label).join(' · ') : `${thema}`
    const info = { themen: neueIds, teilformen: neueTeile, jahrgang, ...(lehrwerkInfo ? { lehrwerk: lehrwerkInfo } : {}) }
    /*
     * Aufgabenbank (13.10.2026, abgestimmt): Im Kurs bekommt jede Form ihre hinterlegten Aufgaben – sofort freigeschaltet,
     * ohne KI. Formen ohne hinterlegte Aufgaben: die KI erzeugt sie je Teilbereich (Durchsicht, dann an der Form gespeichert).
     */
    if (kursAbgleich && vokIdKurs) {
      const formen = neueThemen.map((t) => ({ thema: t.id, titel: t.label, teile: teileDerForm(t.id) }))
      const mitBank = formen.filter((f) => f.teile.some((k) => kernZahl(bankZahlen?.[k]) > 0))
      const ohneBank = formen.filter((f) => !mitBank.includes(f))
      if (mitBank.length)
        void senden<{ ids: string[]; mixe: number }>('/server/grammatik/aus-bank', {
          vokId: vokIdKurs,
          formen: mitBank,
          info: { jahrgang, ...(info.lehrwerk ? { lehrwerk: info.lehrwerk } : {}) }
        }).then(
          (r) => {
            notifySuccess(
              `${r.ids.length === 1 ? `„${mitBank[0].titel}“ ist` : `${r.ids.length} Grammatikformen sind`} mit den hinterlegten Aufgaben freigeschaltet${
                r.mixe ? ` – dazu ${r.mixe} gemischte Übungen` : ''
              }.`
            )
            window.dispatchEvent(new Event('kurs-grammatik-geaendert'))
          },
          (e: unknown) => notifyError(e, 'Nicht freigeschaltet')
        )
      if (!ohneBank.length) return schliessen()
      const bankTitel = ohneBank.map((f) => f.titel).join(' · ')
      void starteAuftrag({
        moduleId: 'sprachenlernen',
        docId: kursGrammatikDocId(vokIdKurs),
        titel: bankTitel,
        art: 'Grammatikaufgaben',
        eingabe: { formen: ohneBank, fach: fach.label, sprache: fach.sprache, jahrgang, stufen: kursStufen },
        sperrt: false,
        fehlerTitel: 'Aufgaben konnten nicht erstellt werden',
        arbeit: async (e, k) => {
          const regeln: GrammatikPaket['regeln'] = []
          const aufgaben: GrammatikPaket['aufgaben'] = []
          const teile = e.formen.flatMap((f) => f.teile)
          // Je Teilbereich und Stufe des Kurses eine Anfrage; die Regelkarte entsteht mit der ersten
          const schritte = teile.flatMap((teil) => e.stufen.map((st) => ({ teil, st })))
          const regelVon = new Map<string, GrammatikPaket['regeln'][number]>()
          for (const [i, { teil, st }] of schritte.entries()) {
            const vorher = regelVon.get(teil)
            const r = await erzeugeBankAufgaben(
              {
                niveau: st,
                ...(vorher ? { regel: { titel: vorher.titel, erklaerung: vorher.erklaerung, beispiele: vorher.beispiele } } : {}),
                schluessel: teil,
                titel: kennungLabel(teil),
                fach: e.fach,
                sprache: e.sprache,
                jahrgang: e.jahrgang,
                land: settings.defaults?.stateId || undefined,
                schulform: settings.defaults?.schoolTypeId || undefined,
                uebungen: UEBUNGEN,
                anzahl: AUFGABEN_JE_FELD,
                themenIds: [teil.split('/')[0]],
                hinweise: teilHinweise(teil),
                ...(lehrwerkInfo ? { lehrwerk: lehrwerkInfo } : {}),
                vorhanden: []
              },
              k.ai,
              (t) => k.melde(`${i + 1} von ${schritte.length}: ${t}`)
            )
            const id = regelIdVon(teil)
            if (!vorher) {
              const regel = { id, ...r.regel, erklaerung: r.regel.erklaerung || r.regel.titel, kennung: teil }
              regelVon.set(teil, regel)
              regeln.push(regel)
            }
            aufgaben.push(...r.aufgaben.map((a) => ({ ...a, regelId: id })))
          }
          return { thema: bankTitel, regeln, aufgaben } as GrammatikPaket
        },
        ablegen: async (paket) => {
          speichereEntwuerfe([
            ...ladeEntwuerfe(),
            {
              schluessel: `${Date.now()}`,
              titel: bankTitel,
              fach: fach.label,
              sprache: fach.sprache,
              thema: bankTitel,
              empfaenger,
              info: { ...info, themen: ohneBank.map((f) => f.thema) },
              paket,
              bank: { formen: ohneBank }
            }
          ])
          notifySuccess(`Aufgaben zu „${bankTitel}" sind fertig – beim Kurs ansehen und freigeben.`)
        },
        abschluss: (p) => `${p.aufgaben.length} Aufgaben fertig – ansehen und freigeben`
      })
      notifySuccess(
        `Für ${
          ohneBank.length === 1 ? `„${ohneBank[0].titel}“` : `${ohneBank.length} Formen`
        } sind noch keine Aufgaben hinterlegt – die KI erstellt sie im Hintergrund.`
      )
      return schliessen()
    }
    void starteAuftrag({
      moduleId: 'sprachenlernen',
      // „Öffnen" im Auftrag führt zum Kurs und seiner Grammatik (kurs/auftragsZiel.ts)
      docId: kursGrammatikDocId(vorgabe?.vokId ?? (art === 'vok' && vokId ? vokId : undefined)),
      titel,
      art: 'Grammatiktraining',
      eingabe: {
        thema: titel,
        fach: fach.label,
        sprache: fach.sprache,
        jahrgang,
        wunsch: wunsch.trim() || undefined,
        ...(wortArt === 'grund' && fach.sprache === 'la'
          ? { woerter: grundwortschatzBis(lateinLernjahr(jahrgang)), wortQuelle: `Grundwortschatz Latein bis ${lateinLernjahr(jahrgang)}. Lernjahr` }
          : {}),
        ...(wortArt === 'liste' && wortListe?.woerter.length
          ? { woerter: wortListe.woerter.map((v) => `${v.term} – ${v.translation}`).slice(0, 300), wortQuelle: wortListe.titel }
          : {}),
        teilformen: neueThemen.length ? teilformenAuftrag(neueThemen, query, neueTeile) || undefined : undefined,
        /*
         * Bekannte Grammatik (09.10.2026, Befund „There was/were" in Klasse 5): Lehrwerk-Stand des Kurses (sonst der
         * Jahrgang) und die im Kurs schon freigegebenen Themen – unbekannte Zeitformen sperrt grammatikErzeugen.ts.
         */
        bekannt: [...bekanntNachStand(lehrwerkInfo, jahrgang), ...(bestehend ?? []).filter((b) => b.status !== 'entfernt').flatMap((b) => b.themen)],
        themenIds: neueIds,
        // Maßstab für das Niveau (09.10.2026): Land und Schulform aus den Einstellungen, Klasse oben
        land: settings.defaults?.stateId || undefined,
        schulform: settings.defaults?.schoolTypeId || undefined
      },
      sperrt: false,
      fehlerTitel: 'Aufgabenpool konnte nicht erstellt werden',
      arbeit: async (e, k) => erzeugeGrammatikPaket(e, k.ai, (t) => k.melde(t)),
      ablegen: async (paket) => {
        speichereEntwuerfe([
          ...ladeEntwuerfe(),
          { schluessel: `${Date.now()}`, titel, fach: fach.label, sprache: fach.sprache, thema: titel, empfaenger, info, paket }
        ])
        notifySuccess(`Aufgabenpool „${titel}" ist fertig – in „Sprachenlernen" beim Kurs ansehen und freigeben.`)
      },
      abschluss: (p) => `${p.aufgaben.length} Aufgaben fertig${erzeugungsHinweis(p)} – ansehen und freigeben`
    })
    notifySuccess('Die KI erstellt den Aufgabenpool im Hintergrund – er erscheint hier zum Ansehen und Freigeben.')
    schliessen()
  }
  return (
    <Modal opened onClose={schliessen} title="Grammatik zum Üben freigeben" size="xl">
      <OptionenBereich>
        <Stack>
          <Group grow align="flex-end">
            <HaeufigSelect
              art="fach"
              label="Fach"
              allowDeselect={false}
              data={faecher.map((f) => ({ value: f.id, label: f.label }))}
              value={fachId}
              onChange={(v) => v !== fachId && (setFachId(v), setThemenIds([]), setTeilWahl([]))}
              data-grammatik-fach
            />
            <ZahlFeld label="Klasse" min={1} max={13} value={jahrgang} onChange={(v) => setJahrgang(Number(v) || 6)} data-grammatik-jahrgang />
          </Group>
          {verbSprache && (
            <SegmentedControl
              value={modus}
              onChange={(v) => setModus(v as typeof modus)}
              data={[
                { value: 'thema', label: 'Grammatikthema' },
                { value: 'verben', label: 'Unregelmäßige Verben' }
              ]}
              data-grammatik-modus
            />
          )}
          {mitVerben && (
            <VerbFreigabe
              key={verbSprache}
              sprache={verbSprache}
              lernjahr={verbSprache === 'la' ? lateinLernjahr(jahrgang) : Math.max(1, jahrgang - 4)}
              wahl={(verben, titel) => setVerbWahl({ verben, titel })}
            />
          )}
          {fachId && !eigenesAn && !mitVerben && vorgabe && (kursLehrwerk === undefined || !bestehend) && <Loader size="sm" />}
          {fachId && !eigenesAn && !mitVerben && !(vorgabe && (kursLehrwerk === undefined || !bestehend)) && (
            <div data-grammatik-thema>
              <GrammatikAuswahl
                key={`${fachId}-${lehrwerkVorwahl?.buch ?? ''}`}
                unitSofort={!vorgabe}
                kurs={Boolean(vorgabe)}
                ausblenden={vorgabe ? [...new Set([...schonImKurs(bestehend ?? []), ...klassenFrei.frei])] : undefined}
                vorschlag={vorgabe ? klassenFrei.vorschlag : undefined}
                hinweise={vorgabe ? klassenFrei.hinweise : undefined}
                lehrwerk={lehrwerkVorwahl}
                query={query}
                wahl={{ themen: themenIds, teilformen: teilWahl }}
                onChange={(w) => (setThemenIds(w.themen), setTeilWahl(w.teilformen), setLehrwerkWahl(w.lehrwerk))}
                beschreibung={
                  vorgabe
                    ? 'Schon freigegebene Grammatik steht nicht mehr zur Wahl – sie steht in der Grammatik-Tabelle des Kurses (dort „+ Aufgaben"). Neu Angehaktes bekommt Aufgaben von der KI; früher Entferntes kommt mit seinem Lernstand zurück.'
                    : 'Ein oder mehrere Themen wählen – mit Band und Unit schlägt die App die Grammatik der Unit vor. Ohne Teilform-Auswahl übt die KI alle, die zur Klasse passen.'
                }
              />
            </div>
          )}
          <NurExperte geaendert={eigenesAn && 'eigenes Thema'}>
            <Switch
              label="Eigenes Thema statt Katalog"
              checked={eigenesAn}
              onChange={(e) => setEigenesAn(e.currentTarget.checked)}
              data-grammatik-eigenes-schalter
            />
          </NurExperte>
          {eigenesAn && (
            <TextInput
              label="Eigenes Thema"
              value={eigenes}
              onChange={(e) => setEigenes(e.currentTarget.value)}
              placeholder="z. B. Present perfect vs. simple past"
              data-grammatik-eigenes
            />
          )}
          <Stack gap={6} data-grammatik-wortschatz>
            <Text size="sm" fw={500}>
              Wortschatz der Aufgaben
            </Text>
            <SegmentedControl
              value={wortArt}
              onChange={(v) => setWortArt(v as typeof wortArt)}
              data={[
                { value: 'frei', label: 'Zur Klasse passend' },
                ...(fach?.sprache === 'la' ? [{ value: 'grund', label: 'Grundwortschatz' }] : []),
                { value: 'liste', label: 'Lehrwerk / Vokabelliste' }
              ]}
            />
            {wortArt === 'grund' && fach?.sprache === 'la' && (
              <Text size="xs" c="dimmed">
                Mitgelieferte Lernwörter bis zum {lateinLernjahr(jahrgang)}. Lernjahr ({grundwortschatzBis(lateinLernjahr(jahrgang)).length} Wörter).
              </Text>
            )}
            {wortArt === 'liste' && <VokabelQuelle wahl={setWortListe} />}
          </Stack>
          <Textarea
            label="Besonders üben (optional)"
            autosize
            minRows={2}
            value={wunsch}
            onChange={(e) => setWunsch(e.currentTarget.value)}
            placeholder="z. B. Verneinung und Fragen, unregelmäßige Verben aus Unit 3"
          />
          {/* Im Kurs (Sprachenlernen, 08.10.2026) gilt die Grammatik für dessen Lernende – keine Empfängerwahl */}
          {vorgabe ? (
            <Text size="sm" c="dimmed" data-grammatik-fuer-kurs>
              Für die Lernenden des Kurses „{vorgabe.titel}“ – auch für alle, die später dazukommen.
            </Text>
          ) : (
            <>
              <SegmentedControl
                value={art}
                onChange={(v) => (setArt(v as typeof art), setEinzelne([]))}
                data={[
                  { value: 'gruppe', label: 'Lerngruppe' },
                  { value: 'einzeln', label: 'Einzelne Lernende' },
                  { value: 'vok', label: 'Wie Vokabeltraining' },
                  { value: 'code', label: 'Nur per QR-Code' }
                ]}
                data-grammatik-empfaenger
              />
              {art === 'vok' ? (
                <Select
                  label="Vokabeltraining"
                  description="Gilt fest für dessen Lernende – auch für alle, die später dort eingetragen werden oder beitreten."
                  data={vokListe.map((v) => ({ value: v.id, label: v.lerngruppe ? `${v.titel} (${v.lerngruppe})` : v.titel }))}
                  value={vokId}
                  onChange={setVokId}
                  placeholder="wählen …"
                  data-grammatik-vok
                />
              ) : art === 'gruppe' ? (
                <Select label="Lerngruppe" data={gruppenAuswahl(gruppen)} value={gruppe} onChange={setGruppe} placeholder="wählen …" data-grammatik-gruppe />
              ) : art === 'einzeln' ? (
                <MultiSelect
                  label="Lernende"
                  data={alleLernenden.daten}
                  value={einzelne}
                  onChange={setEinzelne}
                  searchable
                  clearable
                  placeholder="Namen suchen …"
                />
              ) : (
                <Text size="sm" c="dimmed">
                  Wer den QR-Code scannt, übt mit – mit Konto direkt, sonst mit Vorname und Anfangsbuchstabe.
                </Text>
              )}
              <NurExperte geaendert={art !== 'code' && qr && 'zusätzlich per QR-Code'}>
                {art !== 'code' && <Switch label="Zusätzlich per QR-Code / Code zugänglich" checked={qr} onChange={(e) => setQr(e.currentTarget.checked)} />}
              </NurExperte>
              <SpitznamenHaken qr={art === 'code' || qr} wert={spitznamen} setze={setSpitznamen} />
            </>
          )}
          {!festeKlasse && (
            <div>
              <TextInput type="date" label="Übungszeitraum bis (optional)" value={bis} onChange={(e) => setBis(e.currentTarget.value)} data-grammatik-bis />
              <KalenderHinweis wert={bis} richtung="vor" verschieben={setBis} />
            </div>
          )}
          {!mitVerben && (
            <Text size="xs" c="dimmed" mb={-6}>
              Die KI erstellt die Aufgaben gleich; „Planen …“ legt fest, ab wann die Lernenden sie nach der Sichtung sehen.
            </Text>
          )}
          <FreigabePlanen wert={plan} aendern={setPlan} />
          <AlleOptionen />
          <Alert variant="light" icon={<IconSparkles size={16} />}>
            Die KI erstellt mit dem eigenen KI-Zugang Regelkarten und rund 40 Aufgaben und prüft sie. Das dauert ein bis zwei Minuten im Hintergrund; danach
            wird der Pool hier angesehen und erst dann freigegeben.
          </Alert>
          <Group justify="flex-end" className="dialog-fuss">
            {kursAbgleich && (
              <Text size="sm" c="dimmed" data-grammatik-abgleich>
                {!bestehend ? 'Lade die Grammatik des Kurses …' : aenderungen ? abgleichText(kursAbgleich) : 'Noch nichts gewählt'}
              </Text>
            )}
            <Button
              leftSection={kursAbgleich && !kursAbgleich.erzeugen.length ? undefined : <IconSparkles size={16} />}
              disabled={!bereit}
              onClick={erstellen}
              data-grammatik-erstellen
            >
              {kursAbgleich ? (kursAbgleich.erzeugen.length ? 'Hinzufügen und Aufgaben erstellen' : 'Hinzufügen') : 'Aufgaben erstellen'}
            </Button>
          </Group>
        </Stack>
      </OptionenBereich>
    </Modal>
  )
}

/**
 * Entwurf prüfen und freigeben (Sichtung). Seit 08.10.2026 mit dem AufgabenEditor (ändern statt nur streichen) und für
 * Extra-Aufgaben (Förder/Forder) mit „Auch freischalten für …" (gleiche Schwäche bzw. Stärke).
 */
export function EntwurfAnsehen({ e, schliessen, fertig }: { e: Entwurf; schliessen: () => void; fertig: () => void }): React.JSX.Element {
  const [paket, setPaket] = useState(e.paket)
  const [auchFuer, setAuchFuer] = useState<string[]>([])
  const [laeuft, setLaeuft] = useState(false)
  // „Planen …" (09.10.2026): die Aufgaben sind fertig, die Lernenden sehen sie erst ab dem Zeitpunkt
  const [plan, setPlan] = useState<PlanWahl>(() => e.empfaenger.plan ?? planStart())
  const extra = e.empfaenger.art
  const minimum = extra ? 4 : 8
  // Bearbeitungen am Entwurf gleich merken (auch ohne Freigeben)
  const aendern = (p: GrammatikPaket): void => {
    setPaket(p)
    speichereEntwuerfe(ladeEntwuerfe().map((x) => (x.schluessel === e.schluessel ? { ...x, paket: p } : x)))
  }
  const fuer = [...(e.empfaenger.fuer ?? []), ...(e.empfaenger.gleiche ?? []).filter((g) => auchFuer.includes(g.id))]
  const freigeben = async (): Promise<void> => {
    setLaeuft(true)
    if (e.bank && e.empfaenger.vokId) {
      try {
        // Aufgabenbank (13.10.2026): je Teilbereich an der Form hinterlegen, dann dem Kurs aus der Bank zuweisen
        for (const r of paket.regeln) {
          if (!r.kennung) continue
          const aufgaben = paket.aufgaben.filter((a) => a.regelId === r.id && a.uebung)
          if (aufgaben.length)
            await bankSpeichern(
              e.sprache,
              r.kennung,
              { titel: r.titel, erklaerung: r.erklaerung, beispiele: r.beispiele },
              aufgaben as Parameters<typeof bankSpeichern>[3]
            )
        }
        const z = await senden<{ ids: string[]; mixe: number }>('/server/grammatik/aus-bank', {
          vokId: e.empfaenger.vokId,
          formen: e.bank.formen,
          info: { jahrgang: e.info?.jahrgang, ...(e.info?.lehrwerk ? { lehrwerk: e.info.lehrwerk } : {}) }
        })
        speichereEntwuerfe(ladeEntwuerfe().filter((x) => x.schluessel !== e.schluessel))
        window.dispatchEvent(new Event(BANK_EREIGNIS))
        notifySuccess(
          `„${e.titel}“ ist freigeschaltet und an der Form hinterlegt – weitere Kurse bekommen dieselben Aufgaben${
            z.mixe ? ` (dazu ${z.mixe} gemischte Übungen)` : ''
          }.`
        )
        fertig()
      } catch (er) {
        notifyError(er, 'Nicht freigegeben')
      } finally {
        setLaeuft(false)
      }
      return
    }
    try {
      const r = await senden<{ ids?: string[] }>('/server/grammatik/freigeben', {
        titel: e.titel,
        fach: e.fach,
        sprache: e.sprache,
        thema: e.thema,
        paket,
        lerngruppeId: e.empfaenger.lerngruppeId,
        schueler: e.empfaenger.schueler,
        gaeste: e.empfaenger.gaeste,
        spitznamen: e.empfaenger.spitznamen === true,
        bis: e.empfaenger.bis,
        ...(e.empfaenger.vokId ? { vokId: e.empfaenger.vokId } : {}),
        ...(extra ? { art: extra, fuer: fuer.map((f) => f.id) } : {}),
        ...(e.info ? { info: e.info } : {}),
        ...planKoerper(plan)
      })
      speichereEntwuerfe(ladeEntwuerfe().filter((x) => x.schluessel !== e.schluessel))
      planGeaendert()
      notifySuccess(
        planMeldung(plan, `„${e.titel}“`) ||
          (extra
            ? `Freigeschaltet für ${fuer.map((f) => f.name).join(', ')}.`
            : (r?.ids?.length ?? 1) > 1
            ? `„${e.titel}" ist freigegeben – als ${r!.ids!.length} Trainings, eines je Thema. Die Lernenden finden sie in ihrer Lern-App.`
            : `„${e.titel}" ist freigegeben – die Lernenden finden es in ihrer Lern-App.`)
      )
      fertig()
    } catch (er) {
      notifyError(er, 'Nicht freigegeben')
    } finally {
      setLaeuft(false)
    }
  }
  const verwerfen = (): void => {
    speichereEntwuerfe(ladeEntwuerfe().filter((x) => x.schluessel !== e.schluessel))
    fertig()
  }
  return (
    <Modal
      opened
      onClose={schliessen}
      title={extra ? `${e.titel} – prüfen und freischalten` : `${e.titel} – ansehen und freigeben`}
      size="xl"
      fullScreen={window.matchMedia?.('(max-width: 700px)').matches}
    >
      <Stack data-entwurf-fenster>
        <Text size="sm" c="dimmed">
          {extra
            ? `${extra === 'foerder' ? 'Förderaufgaben' : 'Forderaufgaben'} für ${(e.empfaenger.fuer ?? [])
                .map((f) => f.name)
                .join(', ')} – erscheinen dort als „Extra für dich“. Bitte prüfen; Unpassendes ändern oder streichen.`
            : `Für ${e.empfaenger.gruppe}. Aufgaben prüfen, ändern oder streichen; freigegeben wird, was hier steht.`}
        </Text>
        <AufgabenEditor paket={paket} aendern={aendern} />
        {extra && (e.empfaenger.gleiche?.length ?? 0) > 0 && (
          <Card withBorder padding="sm" data-auch-fuer>
            <Text size="sm" fw={600} mb={6}>
              Auch freischalten für ({extra === 'foerder' ? 'gleiche Schwäche' : 'gleiche Stärke'}):
            </Text>
            <Group gap="md">
              {e.empfaenger.gleiche!.map((g) => (
                <Checkbox
                  key={g.id}
                  label={g.name}
                  checked={auchFuer.includes(g.id)}
                  onChange={(ev) => setAuchFuer(ev.currentTarget.checked ? [...auchFuer, g.id] : auchFuer.filter((x) => x !== g.id))}
                  data-auch-fuer-person={g.name}
                />
              ))}
            </Group>
          </Card>
        )}
        {e.bank ? (
          <Text size="xs" c="dimmed">
            Beim Freigeben werden die Aufgaben an der Grammatikform hinterlegt (App „Grammatikformen“) und sind gleich für die Lernenden freigeschaltet.
          </Text>
        ) : (
          <FreigabePlanen wert={plan} aendern={setPlan} />
        )}
        <Group justify="space-between" className="dialog-fuss">
          <Button variant="subtle" color="red" onClick={verwerfen} data-entwurf-verwerfen>
            Verwerfen
          </Button>
          <Group>
            <Button variant="default" onClick={schliessen}>
              Später
            </Button>
            <Button loading={laeuft} disabled={paket.aufgaben.length < minimum} onClick={() => void freigeben()} data-entwurf-freigeben>
              {plan.modus === 'planen'
                ? `${planKnopf(plan, '')} (${paket.aufgaben.length} Aufgaben)`
                : extra
                ? `Für ${fuer.length === 1 ? fuer[0].name : `${fuer.length} Lernende`} freischalten`
                : `Freigeben (${paket.aufgaben.length} Aufgaben)`}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  )
}

interface Lernstanddaten {
  id: string
  titel: string
  fach: string
  thema: string
  status: string
  lerngruppe: string
  code?: string
  link?: string
  /** IServ-Gruppe der Lerngruppe (12.10.2026): Lernende kommen aus IServ – kein QR-Code */
  iservGruppe?: string
  paket: GrammatikPaket
  lernende: { id: string; name: string; gast: boolean; uebersicht: { gesamt: number; sicher: number; faellig: number; imAufbau: number }; tage7: number }[]
  problem: { id: string; art: string; satz: string; loesung: string; versuche: number; falsch: number; quote: number; typisch: string[] }[]
}

export function Lernstand({ id, zurueck, imFenster }: { id: string; zurueck: () => void; imFenster?: boolean }): React.JSX.Element {
  const rueck = useRueckweg('grammatiktraining', zurueck, 'Alle Grammatiktrainings')
  const [d, setD] = useState<Lernstanddaten | null>(null)
  const [loeschen, setLoeschen] = useState(false)
  const laden = useCallback(() => void holen<Lernstanddaten>(`/server/grammatik/${id}`).then(setD, (e: unknown) => notifyError(e)), [id])
  useEffect(laden, [laden])
  if (!d)
    return (
      <Center h="30vh">
        <Loader />
      </Center>
    )
  return (
    <Stack data-grammatik-lernstand>
      <Group justify={imFenster ? 'flex-end' : 'space-between'}>
        {!imFenster && (
          <Button variant="subtle" leftSection={<IconArrowLeft size={16} />} px={4} onClick={rueck.los} data-zurueck={rueck.aus ? 'meineklassen' : undefined}>
            {rueck.name}
          </Button>
        )}
        <Group gap="xs">
          <Button
            size="xs"
            variant="light"
            onClick={() => void senden(`/server/grammatik/${id}/status`, { status: d.status === 'offen' ? 'beendet' : 'offen' }).then(laden)}
          >
            {d.status === 'offen' ? 'Beenden' : 'Wieder öffnen'}
          </Button>
          <Button size="xs" variant="subtle" color="red" leftSection={<IconTrash size={14} />} onClick={() => setLoeschen(true)}>
            Löschen
          </Button>
        </Group>
      </Group>
      {!imFenster && <Title order={3}>{d.titel}</Title>}
      <Text c="dimmed">
        {d.fach} · {d.lerngruppe} · {d.paket.aufgaben.length} Aufgaben, {d.paket.regeln.length} Regelkarten
      </Text>
      {d.code && d.link && !d.iservGruppe && <Zugang code={d.code} link={d.link} />}
      {d.iservGruppe && (
        <Text size="sm" c="dimmed" data-lernende-iserv={d.iservGruppe}>
          Lernende kommen aus IServ (Gruppe {d.iservGruppe}).
        </Text>
      )}
      <Table striped data-karten>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Name</Table.Th>
            <Table.Th>sicher</Table.Th>
            <Table.Th>im Aufbau</Table.Th>
            <Table.Th>heute fällig</Table.Th>
            <Table.Th>Übungstage (7)</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {d.lernende.map((l) => (
            <Table.Tr key={l.id}>
              <Table.Td fw={600}>
                {l.name}
                {l.gast && (
                  <Badge ml={6} size="xs" variant="light">
                    Gast
                  </Badge>
                )}
              </Table.Td>
              <Table.Td>
                <Group gap={6} wrap="nowrap">
                  <Progress w={80} value={l.uebersicht.gesamt ? (l.uebersicht.sicher / l.uebersicht.gesamt) * 100 : 0} color="grape" size="sm" />
                  <Text size="xs">
                    {l.uebersicht.sicher} / {l.uebersicht.gesamt}
                  </Text>
                </Group>
              </Table.Td>
              <Table.Td>{l.uebersicht.imAufbau}</Table.Td>
              <Table.Td>{l.uebersicht.faellig}</Table.Td>
              <Table.Td>{l.tage7}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {d.problem.length > 0 && (
        <Card withBorder radius="md">
          <Text fw={700} mb={6}>
            Am häufigsten falsch
          </Text>
          <Stack gap={4}>
            {d.problem.map((p) => (
              <Group key={p.id} gap="xs" wrap="nowrap" justify="space-between" data-problem-aufgabe={p.id}>
                <Text size="sm">
                  <Badge size="xs" variant="light" mr={6}>
                    {Math.round(p.quote * 100)} %
                  </Badge>
                  {p.satz}{' '}
                  <Text span c="teal">
                    → {p.loesung}
                  </Text>
                  {p.typisch.length > 0 && (
                    <Text span c="dimmed">
                      {' '}
                      · oft: {p.typisch.join(', ')}
                    </Text>
                  )}
                </Text>
                {/* Aus der Liste nehmen (08.10.2026): kommt wieder, wenn die Aufgabe neue Fehler bekommt */}
                <Tooltip label="Aus der Liste nehmen – kommt wieder, wenn neue Fehler dazukommen">
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => void senden(`/server/grammatik/${id}/problem-aus`, { id: p.id }).then(laden, (e: unknown) => notifyError(e))}
                    aria-label="Aus der Liste nehmen"
                    data-problem-aus={p.id}
                  >
                    <IconX size={16} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            ))}
          </Stack>
        </Card>
      )}
      {loeschen && (
        <Modal opened onClose={() => setLoeschen(false)} title="Grammatiktraining löschen?" size="sm">
          <Text size="sm" mb="md">
            Der Lernstand aller Lernenden geht dabei verloren.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setLoeschen(false)}>
              Behalten
            </Button>
            <Button color="red" onClick={() => void senden(`/server/grammatik/${id}/loeschen`, {}).then(zurueck)}>
              Löschen
            </Button>
          </Group>
        </Modal>
      )}
    </Stack>
  )
}
