/**
 * Hörtext-Editor (12.12.2026, abgestimmt – Plan „Neue Oberfläche für Lernvideos und Hörtexte“).
 *
 *  - Eigener Hörtext (ohne Material): ① Plan · ② Text · ③ Stimmen & Aufnahme · ④ Fragen · ⑤ Teilen; speichert von selbst.
 *  - Hörtext aus einem Material: ② Text · ③ Stimmen & Aufnahme · ⑤ Teilen; „Übernehmen“ schreibt in jede Fassung des
 *    Materials (wie bisher das Fenster „Hörtext bearbeiten“). Aufgaben bleiben im Material.
 *
 * Skript und Aufnahme bearbeitet derselbe Reiter wie im Arbeitsblatt (AudioPanel, je Schritt ein Teil). Die Fragen
 * nutzt der Fragenkatalog der Lernvideos (Quelle: Skript mit Zeitmarken).
 */
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Center,
  CopyButton,
  Group,
  Image,
  List,
  Loader,
  Select,
  SegmentedControl,
  Switch,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title
} from '@mantine/core'
import { IconCopy, IconExternalLink, IconEye, IconEyeOff, IconFileText, IconSparkles } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { findeHoertext, HOERTEXT_ART_NAME, type HoertextArt, type HoertextEintrag } from '@shared/hoertextBestand'
import { HOERMODI, hoertextBereinigt, type EigenerHoertext, type Hoermodus } from '@shared/hoertext'
import { fuerLernendeFrei, type Lernvideo, type Zielgruppe } from '@shared/lernvideo'
import type { CefrTable } from '@shared/types'
import HaeufigSelect from '../../shared/components/HaeufigSelect'
import { NurExperte } from '../../shared/components/NurExperte'
import { DauerFeld } from '../../shared/components/DauerFeld'
import { SchrittEditor, useSchritt, type Schritt } from '../../shared/components/SchrittEditor'
import { StatusPunkt } from '../../shared/components/MedienKachel'
import { ablageZiel } from '../../shared/export/ablageZiel'
import { setzeFachVorgabe, setzeJahrgangVorgabe, setzeLerngruppeVorgabe, setzeThemaVorgabe } from '../../shared/fachVorgabe'
import { LerngruppeWahl, type VorwissenAntwort } from '../../shared/lerngruppeVorwissen'
import { dokumentOeffnenWennBereit, neuAnlegen, openModule, useNavigation } from '../../shared/navigation'
import { aufServer } from '../../shared/plattform'
import { useAppSettings } from '../../shared/settingsStore'
import { fehlerText, notifyError, notifySuccess } from '../../shared/util'
import { hoerzeit, minSek, scriptTurns } from '../../shared/verstehen/hoerzeit'
import { istGeraeuschName } from '@shared/geraeuschZeilen'
import { listeningFormatById, listeningRules, LISTENING_FORMATS } from '../arbeitsblatt/didactics/listeningFormats'
import { estimateSeconds } from '../arbeitsblatt/generation/convert'
import { skriptNachWunsch } from '../arbeitsblatt/generation/hoertextWunsch'
import { writeListeningScript, type ListeningScript } from '../arbeitsblatt/generation/listening'
import { defaultMeta } from '../arbeitsblatt/model/defaults'
import { SUBJECTS, subjectById } from '../arbeitsblatt/model/subjects'
import type { AudioBlock, HoertextVorlage, Worksheet, WorksheetMeta } from '../arbeitsblatt/model/types'
import { qrDataUrl } from '../arbeitsblatt/render/qr'
import { profileFromMeta } from '../arbeitsblatt/render/SheetPages'
import { AudioPanel } from '../arbeitsblatt/steps/AudioPanel'
import { TranskriptFreigabe } from '../arbeitsblatt/steps/TranskriptFreigabe'
import { aiCall } from '../arbeitsblatt/store'
import { examToWorksheet } from '../klassenarbeit/render/examWorksheet'
import type { Exam } from '../klassenarbeit/model/types'
import type { Kurztest } from '../lernzielkontrolle/model/types'
import { kurztestToWorksheet } from '../lernzielkontrolle/render/kurztestWorksheet'
import { FragenWerkstatt, type FragenStand } from '../lernvideos/FragenWerkstatt'
import { gerNiveauFuer } from '../lernvideos/gerNiveau'
import { GruppenWahl } from '../lernvideos/GruppenWahl'
import { zielAusLerngruppe } from '../lernvideos/LernvideoEditor'
import { ThemenVorschlaege } from '../lernvideos/ThemenVorschlaege'
import { zielsprache } from '../lernvideos/drehbuch'
import { ZuordnungKarte } from '../lernvideos/ZuordnungWahl'
import { holen } from '../onlinetest/serverApi'
import { hoertextSpeichern, istOffen, offenerStand } from './ablage'

const NIVEAUS = ['A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1']

// ---------------------------------------------------------------- Hilfen (auch für die Übersicht)

/** Neuer eigener Hörtext mit Fach, Land und Schulform aus den Einstellungen */
export function neuerEigenerHoertext(): EigenerHoertext {
  const s = useAppSettings.getState().settings
  const fachId = s.eigeneFaecher?.find((f) => zielsprache(f)) ?? s.eigeneFaecher?.[0] ?? 'englisch'
  const id = `ht${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const jetzt = new Date().toISOString()
  return {
    id,
    titel: 'Neuer Hörtext',
    thema: '',
    lernziel: '',
    ziel: {
      fachId,
      fach: subjectById(fachId).label,
      jahrgang: 7,
      bundeslandId: s.defaults?.stateId,
      bundesland: s.defaults?.stateId,
      schulformId: s.defaults?.schoolTypeId
    },
    format: 'auto',
    zielSekunden: 0,
    block: { id: `${id}-b`, type: 'audio', title: '', textType: '', transcript: '', speakers: [], plays: 2, beforeListening: '', seconds: 0 },
    fragen: [],
    fragenAn: true,
    sprache: 'de',
    freigabe: 'vorschau',
    erstellt: jetzt,
    geaendert: jetzt
  }
}

/** Kopf des Arbeitsblatts zum Hörtext – für KI-Text, Stimmen-Tempo und Aufnahme */
export function metaFuer(h: EigenerHoertext): WorksheetMeta {
  const s = useAppSettings.getState().settings
  const z = h.ziel
  return {
    ...defaultMeta(z.bundeslandId ?? s.defaults?.stateId ?? 'NI', z.schulformId ?? s.defaults?.schoolTypeId ?? 'gymnasium', z.schulform ?? 'Gymnasium'),
    title: h.titel,
    subjectId: z.fachId,
    subjectLabel: z.fach,
    grade: z.jahrgang,
    cefrLevel: (z.niveau ?? 'A2') as WorksheetMeta['cefrLevel'],
    topic: h.thema || h.titel,
    learningGoals: h.lernziel,
    priorKnowledge: z.vorwissen ?? '',
    skillFocus: 'listening',
    audioAi: true,
    audioCount: 1,
    audioFormat: h.format || 'auto',
    ...(h.block.geraeusche === true ? { audioGeraeusche: true } : {}),
    ...(h.zielSekunden ? { audioSeconds: h.zielSekunden } : {})
  }
}

const sichtVon = (meta: WorksheetMeta, block: AudioBlock): Worksheet =>
  ({ version: 1, meta, sheets: [{ id: 'hoertext-sicht', label: '', blocks: [block] }] } as unknown as Worksheet)

/** Skript mit Zeitmarken (gemessen bzw. geschätzt) – Quelle des Fragenkatalogs */
export function skriptMitZeit(block: AudioBlock): string {
  const zeit = hoerzeit(block)
  return scriptTurns(block)
    .map((z, i) => `[${minSek(zeit.marken[i] ?? 0)}] ${z.name ? `${z.name}: ` : ''}${z.text}`)
    .join('\n')
}

/** Gemessene Zeilenanfänge der Aufnahme (nur wenn sie zum Skript passt) – für Fragen am Zeilenende */
function zeilenZeitenVon(block: AudioBlock): { anfaenge: number[]; ende: number } | undefined {
  const zeit = hoerzeit(block)
  return zeit.echt && zeit.markenEcht ? { anfaenge: zeit.marken, ende: zeit.sekunden } : undefined
}

/** Passt die Aufnahme zum Skript? */
export const aufnahmeFertig = (b: AudioBlock): boolean => Boolean(b.audio?.fileName) && !hoerzeit(b).veraltet

/** Für den Fragenkatalog: der Hörtext in Gestalt eines Lernvideos (nur die Felder, die der Katalog liest) */
function alsVideo(h: EigenerHoertext): Lernvideo {
  return {
    id: h.id,
    titel: h.titel,
    art: 'datei',
    thema: h.thema,
    lernziel: h.lernziel,
    ziel: h.ziel,
    stufe: 'standard',
    sprache: h.sprache,
    sprachNiveau: 'standard',
    zielSekunden: h.zielSekunden || 60,
    fragen: h.fragen,
    fragenAn: h.fragenAn,
    ...(h.transkript ? { transkript: h.transkript } : {}),
    herkunft: 'ki',
    erstellt: h.erstellt,
    geaendert: h.geaendert
  }
}

/** Was in ein neues Arbeitsblatt übernommen wird (Kopie, ohne Tondaten) */
function vorlageVon(b: AudioBlock): HoertextVorlage {
  const audio = b.audio ? (({ dataUrl: _d, ...rest }) => rest)(b.audio) : undefined
  return JSON.parse(
    JSON.stringify({
      title: b.title,
      textType: b.textType,
      transcript: b.transcript,
      speakers: b.speakers,
      plays: b.plays,
      beforeListening: b.beforeListening,
      seconds: b.seconds,
      audio,
      url: b.url,
      voiceSettings: b.voiceSettings,
      origin: b.origin,
      geraeusche: b.geraeusche
    })
  ) as HoertextVorlage
}

/** „In Arbeitsblatt verwenden“: neues Arbeitsblatt mit Schwerpunkt Hörverstehen, die KI schreibt die Aufgaben zu diesem Skript */
export async function inArbeitsblatt(h: EigenerHoertext, block: AudioBlock): Promise<void> {
  setzeFachVorgabe('arbeitsblatt', h.ziel.fachId)
  setzeJahrgangVorgabe('arbeitsblatt', h.ziel.jahrgang)
  if (h.ziel.lerngruppe) setzeLerngruppeVorgabe('arbeitsblatt', h.ziel.lerngruppe)
  setzeThemaVorgabe('arbeitsblatt', {
    topic: h.thema.trim() || h.titel,
    ...(h.lernziel.trim() ? { learningGoals: h.lernziel.trim() } : {}),
    grade: h.ziel.jahrgang,
    skillFocus: 'listening',
    ...(h.ziel.niveau ? { cefrLevel: h.ziel.niveau } : {}),
    hoertextVorlage: vorlageVon(block)
  })
  useNavigation.getState().setRueckweg({ fuer: 'arbeitsblatt', nach: 'hoertexte', name: 'Hörtexte' })
  if (!(await neuAnlegen('arbeitsblatt'))) openModule('arbeitsblatt')
}

/** Gespeicherten oder offenen Stand eines Materials laden */
async function ladeMaterial(art: HoertextArt, docId: string): Promise<unknown> {
  const offen = offenerStand(art, docId)
  if (offen) return offen
  const dok =
    art === 'arbeitsblatt'
      ? await window.api.sheets.get(docId)
      : art === 'klassenarbeit'
      ? await window.api.exams.get(docId)
      : await window.api.kurztests.get(docId)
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

/** Ton zum Anhören holen (gespeichert ist nur der Dateiname) */
async function mitTon(b: AudioBlock): Promise<AudioBlock> {
  if (!b.audio?.fileName || b.audio.dataUrl) return b
  const url = await window.api.audio.read(b.audio.fileName).catch(() => null)
  return url ? { ...b, audio: { ...b.audio, dataUrl: url } } : b
}

// ---------------------------------------------------------------- Editor

export type HoertextQuelle = { eigen: EigenerHoertext; start?: string; vorschlaege?: boolean } | { eintrag: HoertextEintrag }

export function HoertextEditor({ quelle, onZurueck }: { quelle: HoertextQuelle; onZurueck: () => void }): React.JSX.Element {
  return 'eigen' in quelle ? (
    <EigenerEditor start={quelle.eigen} startSchritt={quelle.start} vorschlaege={quelle.vorschlaege} onZurueck={onZurueck} />
  ) : (
    <MaterialEditor eintrag={quelle.eintrag} onZurueck={onZurueck} />
  )
}

/** Text: KI schreibt bzw. überarbeitet, dazu das Skript des Reiters */
function TextSchritt({
  block,
  meta,
  setBlock,
  onSkript,
  panel
}: {
  block: AudioBlock
  meta: WorksheetMeta
  setBlock: (f: (b: AudioBlock) => AudioBlock) => void
  onSkript?: (s: ListeningScript) => void
  panel: React.ReactNode
}): React.JSX.Element {
  const [laeuft, setLaeuft] = useState(false)
  const [wunsch, setWunsch] = useState('')
  const da = block.transcript.trim().length > 0

  const uebernehmen = (s: ListeningScript): void => {
    setBlock((b) => ({
      ...b,
      title: s.title,
      textType: s.textType,
      transcript: s.transcript,
      beforeListening: s.beforeListening,
      plays: s.plays,
      seconds: estimateSeconds(s.transcript),
      speakers: s.speakers.filter((name) => !istGeraeuschName(name)).map((name, i) => b.speakers.find((x) => x.name === name) ?? { id: `${b.id}-${i}`, name, voiceId: '', voiceName: '' })
    }))
    onSkript?.(s)
  }

  const schreiben = async (): Promise<void> => {
    setLaeuft(true)
    try {
      if (da && wunsch.trim()) {
        const r = await skriptNachWunsch(block, 'ueberarbeiten', wunsch.trim(), meta, profileFromMeta(meta), aiCall)
        uebernehmen(r.skript)
        notifySuccess(r.aenderungen ? `Überarbeitet: ${r.aenderungen}` : 'Hörtext überarbeitet')
        setWunsch('')
      } else {
        uebernehmen(await writeListeningScript(meta, profileFromMeta(meta), aiCall, { provider: meta.audioProvider, model: meta.audioModel }))
        notifySuccess('Hörtext geschrieben – bitte lesen und bei Bedarf ändern.')
      }
    } catch (e) {
      notifyError(e, 'Kein Hörtext')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <Stack gap="md">
      <Card withBorder data-hoertext-ki-karte>
        {!da ? (
          <Stack gap="xs" align="flex-start">
            <Title order={4}>Hörtext schreiben lassen</Title>
            <Text size="sm" c="dimmed">
              Die KI schreibt einen Hörtext passend zu Thema, Lerngruppe, Textsorte und Länge – mit Sprecherzeilen „Name: Text“. Alternativ unten ein eigenes
              Skript eingeben oder ein Transkript einlesen.
            </Text>
            <Button size="md" leftSection={<IconSparkles size={18} />} loading={laeuft} onClick={() => void schreiben()} data-hoertext-ki>
              Hörtext schreiben lassen
            </Button>
          </Stack>
        ) : (
          <Group align="flex-end" gap="xs">
            <TextInput
              style={{ flex: 1 }}
              label="Änderungswunsch an die KI (optional)"
              placeholder="z. B. einfacher, etwas länger, mehr Zahlen und Uhrzeiten"
              value={wunsch}
              onChange={(e) => setWunsch(e.currentTarget.value)}
              data-hoertext-wunsch
            />
            <Button leftSection={<IconSparkles size={16} />} loading={laeuft} onClick={() => void schreiben()} data-hoertext-ki>
              {wunsch.trim() ? 'Überarbeiten lassen' : 'Neu schreiben lassen'}
            </Button>
          </Group>
        )}
      </Card>
      {panel}
    </Stack>
  )
}

function AdresseKarte({ block, titel }: { block: AudioBlock; titel?: string }): React.JSX.Element {
  return (
    <Card withBorder>
      <Title order={4} mb="sm">
        {titel ?? 'Adresse und QR-Code'}
      </Title>
      {block.url ? (
        <Group align="flex-start" gap="md">
          <Image src={qrDataUrl(block.url, 40)} w={140} h={140} alt="QR-Code" />
          <Stack gap="xs" style={{ flex: 1, minWidth: 0 }}>
            <Text size="sm" style={{ wordBreak: 'break-all' }} data-hoertext-url>
              {block.url}
            </Text>
            <Group gap="xs">
              <CopyButton value={block.url}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="light" leftSection={<IconCopy size={14} />} onClick={copy}>
                    {copied ? 'Kopiert' : 'Adresse kopieren'}
                  </Button>
                )}
              </CopyButton>
              <Button size="xs" variant="light" component="a" href={block.url} target="_blank" rel="noopener noreferrer">
                Öffnen
              </Button>
            </Group>
            {aufServer() && /\/h\/[A-Za-z0-9_-]{16,40}$/.test(block.url) && <TranskriptFreigabe url={block.url} skript={block.transcript} />}
          </Stack>
        </Group>
      ) : (
        <Text size="sm" c="dimmed">
          {aufServer() ? 'Die Adresse entsteht beim Vertonen (Schritt „Aufnahme“).' : 'Adressen für Lernende vergibt nur der Schul-Apps-Server.'}
        </Text>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- Eigener Hörtext

function EigenerEditor({
  start,
  startSchritt,
  vorschlaege,
  onZurueck
}: {
  start: EigenerHoertext
  startSchritt?: string
  vorschlaege?: boolean
  onZurueck: () => void
}): React.JSX.Element {
  const [h, setH] = useState<EigenerHoertext>(start)
  const settings = useAppSettings((s) => s.settings)
  const letzter = useRef(JSON.stringify(hoertextBereinigt(start)))
  const block = h.block as unknown as AudioBlock
  const setBlock = (f: (b: AudioBlock) => AudioBlock): void =>
    setH((alt) => ({ ...alt, block: f(alt.block as unknown as AudioBlock) as unknown as EigenerHoertext['block'] }))
  const setze = (p: Partial<EigenerHoertext>): void => setH((alt) => ({ ...alt, ...p }))

  // Ton zum Anhören holen
  useEffect(() => {
    void mitTon(start.block as unknown as AudioBlock).then((b) => b !== (start.block as unknown) && setBlock(() => b))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Speichern, sobald sich etwas ändert (ohne Tondaten verglichen)
  useEffect(() => {
    const json = JSON.stringify(hoertextBereinigt(h))
    if (json === letzter.current) return
    const t = setTimeout(() => {
      letzter.current = json
      void window.api.hoertexte.eigenenSpeichern(h).catch((e) => notifyError(e, 'Hörtext nicht gespeichert'))
    }, 700)
    return () => clearTimeout(t)
  }, [h])
  const jetztSpeichern = async (): Promise<void> => {
    letzter.current = JSON.stringify(hoertextBereinigt(h))
    await window.api.hoertexte.eigenenSpeichern(h).catch((e) => notifyError(e, 'Hörtext nicht gespeichert'))
  }

  // GER-Niveau aus der Tabelle (wie beim Lernvideo)
  const [cefr, setCefr] = useState<CefrTable | null>(null)
  useEffect(() => {
    void window.api.cefr.get().then(setCefr, () => setCefr(null))
  }, [])
  useEffect(() => {
    if (!cefr) return
    setH((alt) => {
      if (alt.ziel.niveau || !zielsprache(alt.ziel.fachId)) return alt
      const niveau = gerNiveauFuer(cefr, alt.ziel, settings.defaults)
      return niveau ? { ...alt, ziel: { ...alt.ziel, niveau } } : alt
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cefr])
  const zielAendern = (p: Partial<Zielgruppe>): void =>
    setH((alt) => {
      const ziel = { ...alt.ziel, ...p }
      const bezug = ['jahrgang', 'fachId', 'bundeslandId', 'schulformId', 'lerngruppe'].some((k) => k in p)
      if (bezug && !('niveau' in p) && zielsprache(ziel.fachId)) {
        const n = gerNiveauFuer(cefr, ziel, settings.defaults)
        if (n) ziel.niveau = n
      }
      if (!zielsprache(ziel.fachId)) delete ziel.niveau
      return { ...alt, ziel }
    })
  const lerngruppeWaehlen = (g: { id: string; name: string } | null, a: VorwissenAntwort | null): void => {
    if (!g || !a) return zielAendern({ lerngruppe: undefined, vorwissen: undefined, lehrwerk: undefined, bekannteWoerter: undefined })
    zielAendern(zielAusLerngruppe(g, a))
  }

  const meta = useMemo(() => metaFuer(h), [h.ziel, h.thema, h.titel, h.lernziel, h.format, h.zielSekunden]) // eslint-disable-line react-hooks/exhaustive-deps
  const sicht = sichtVon(meta, block)
  const panelUpdate = (fn: (ws: Worksheet) => void): void =>
    setBlock((b) => {
      const w = structuredClone(sichtVon(meta, b))
      fn(w)
      return w.sheets[0].blocks[0] as AudioBlock
    })
  const ablage = ablageZiel('hoertext', h.id, h.ziel.fach, { jahrgang: h.ziel.jahrgang, thema: h.thema || h.titel })

  const frei = fuerLernendeFrei(h)
  const [orte, setOrte] = useState<string[] | null>(null)
  const schritte: Schritt[] = [
    { id: 'plan', titel: 'Plan', fertig: Boolean(h.thema.trim() && h.ziel.fachId) },
    { id: 'text', titel: 'Text', fertig: Boolean(block.transcript.trim()) },
    { id: 'aufnahme', titel: 'Aufnahme', fertig: aufnahmeFertig(block) },
    { id: 'fragen', titel: 'Fragen', fertig: h.fragen.length > 0 },
    { id: 'teilen', titel: 'Teilen', fertig: frei && Boolean(block.url) }
  ]
  const [schritt, setSchritt] = useSchritt(schritte, startSchritt ?? (h.thema.trim() ? (block.transcript.trim() ? 'aufnahme' : 'text') : 'plan'))
  // Auswertung der Fragen (Antworten auf der Hörseite)
  const [fragenStand, setFragenStand] = useState<FragenStand | null>(null)
  useEffect(() => {
    if (schritt !== 'fragen' || !aufServer()) return
    void holen<FragenStand>(`/server/hoertext/stand?id=${encodeURIComponent(h.id)}`).then(setFragenStand, () => setFragenStand(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schritt])
  // „Wo es erscheint“ vom Server (nach dem Speichern)
  useEffect(() => {
    if (schritt !== 'teilen' || !aufServer()) return
    const t = setTimeout(
      () =>
        void holen<{ orte: string[] }>(`/server/hoertext/orte?id=${encodeURIComponent(h.id)}`).then(
          (d) => setOrte(d.orte),
          () => setOrte(null)
        ),
      1000
    )
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schritt, h.freigabe, JSON.stringify(h.gruppen ?? []), JSON.stringify(h.zuordnungen ?? [])])
  const z = h.ziel
  const code = zielsprache(z.fachId)
  const formate = useMemo(() => [{ value: 'auto', label: 'Passend wählen lassen' }, ...LISTENING_FORMATS.map((f) => ({ value: f.id, label: f.label }))], [])
  const empfohlen = listeningRules(meta.cefrLevel)

  const planSchritt = (
    <Stack gap="md">
      <Card withBorder>
        <Title order={4} mb="sm">
          Für wen?
        </Title>
        <Stack gap="sm">
          <LerngruppeWahl wert={z.lerngruppe ?? null} fachId={z.fachId} onWahl={lerngruppeWaehlen} />
          <Group grow align="flex-start">
            <HaeufigSelect
              art="fach"
              label="Fach"
              data={SUBJECTS.map((s) => ({ value: s.id, label: s.label }))}
              value={z.fachId}
              onChange={(id) => id && zielAendern({ fachId: id, fach: subjectById(id).label })}
              allowDeselect={false}
              searchable
              data-hoertext-fach-wahl
            />
            <Select
              label="Jahrgang"
              data={Array.from({ length: 9 }, (_, i) => i + 5).map((g) => ({ value: String(g), label: `Klasse ${g}` }))}
              value={String(z.jahrgang)}
              onChange={(g) => g && zielAendern({ jahrgang: Number(g) })}
              allowDeselect={false}
              data-hoertext-jahrgang
            />
            {code && (
              <Select
                label="GER-Niveau"
                placeholder="–"
                clearable
                data={NIVEAUS}
                value={z.niveau ?? null}
                onChange={(n) => zielAendern({ niveau: n ?? undefined })}
                data-hoertext-niveau
              />
            )}
          </Group>
          <NurExperte geaendert={z.vorwissen?.trim() ? 'Vorwissen' : false}>
            <Textarea
              label="Vorwissen der Lerngruppe"
              description="Aus der Lerngruppe übernommen (ohne Namen) – änderbar; die KI knüpft daran an."
              autosize
              minRows={2}
              maxRows={8}
              value={z.vorwissen ?? ''}
              onChange={(e) => {
                const vorwissen = e.currentTarget.value
                setH((alt) => ({ ...alt, ziel: { ...alt.ziel, vorwissen } }))
              }}
            />
          </NurExperte>
        </Stack>
      </Card>
      <Card withBorder>
        <Title order={4} mb="sm">
          Worum geht es?
        </Title>
        <Stack gap="sm">
          <Group align="flex-end" gap="xs" wrap="nowrap">
            <TextInput
              style={{ flex: 1 }}
              label="Thema"
              value={h.thema}
              onChange={(e) => setze({ thema: e.currentTarget.value })}
              placeholder="z. B. Am Bahnhof in London"
              data-hoertext-thema
            />
            <ThemenVorschlaege
              zweck="hoertext"
              ziel={z}
              startOffen={vorschlaege}
              onWahl={(t) => {
                const ts = t.textsorte?.trim().toLowerCase() ?? ''
                const f = ts
                  ? LISTENING_FORMATS.find(
                      (x) =>
                        x.label
                          .toLowerCase()
                          .split(/\s*\/\s*/)
                          .includes(ts) || x.english.toLowerCase() === ts
                    )
                  : undefined
                setze({
                  thema: t.textsorte && !f ? `${t.thema} (${t.textsorte})` : t.thema,
                  lernziel: t.lernziel,
                  ichKann: t.ichKann ?? '',
                  ...(f ? { format: f.id } : {}),
                  ...(h.titel === 'Neuer Hörtext' || !h.titel.trim() ? { titel: t.thema } : {})
                })
              }}
            />
          </Group>
          <Textarea
            label="Was genau? (für die KI)"
            autosize
            minRows={1}
            value={h.lernziel}
            onChange={(e) => setze({ lernziel: e.currentTarget.value })}
            placeholder="Die Lernenden können …"
            data-hoertext-lernziel
          />
          <TextInput
            label="Ich-kann-Satz (sehen die Lernenden)"
            value={h.ichKann ?? ''}
            onChange={(e) => setze({ ichKann: e.currentTarget.value })}
            placeholder="Ich kann …"
            data-hoertext-ichkann
          />
          <Group grow align="flex-start">
            <Select
              label="Textsorte"
              data={formate}
              value={h.format || 'auto'}
              onChange={(f) => f && setze({ format: f })}
              searchable
              allowDeselect={false}
              data-hoertext-format
              error={listeningFormatById(h.format)?.nurMitGeraeuschen && h.block.geraeusche !== true ? 'Diese Textsorte braucht eingeschaltete Geräusche (Schalter unten).' : undefined}
            />
            {/* „1:30" oder „1,5" (16.12.2026): Minuten:Sekunden statt nur halber Minuten */}
            <DauerFeld
              label="Länge (Minuten)"
              description={`Leer = nach GER-Niveau (etwa ${minSek(empfohlen.seconds?.[1] ?? 90)} min)`}
              einheit="min"
              minSek={20}
              maxSek={480}
              sekunden={h.zielSekunden || 0}
              onSekunden={(s) => setze({ zielSekunden: s })}
              data-hoertext-laenge
            />
          </Group>
          {/* Geräusche (16.12.2026): nur ausdrücklich eingeschaltet – Standard aus, kostet zusätzliches ElevenLabs-Guthaben */}
          <Switch
            checked={h.block.geraeusche === true}
            onChange={(e) => setze({ block: { ...h.block, geraeusche: e.currentTarget.checked || undefined } })}
            label="Geräusche einbauen"
            description="Die KI setzt zwei bis vier Geräusche ins Skript (z. B. Zug, Klingel); beim Vertonen erzeugt ElevenLabs sie zusätzlich – etwa 40 Credits je Sekunde Geräusch. Aus: keine Geräusche."
            data-hoertext-geraeusche
          />
          {code && (
            <div>
              <Text size="sm" fw={500}>
                Sprache der Fragen
              </Text>
              <SegmentedControl
                value={h.sprache}
                onChange={(s) => setze({ sprache: s as EigenerHoertext['sprache'] })}
                data={[
                  { value: 'de', label: 'Deutsch' },
                  { value: 'ziel', label: `Auf ${subjectById(z.fachId).label}` }
                ]}
              />
            </div>
          )}
        </Stack>
      </Card>
      <ZuordnungKarte ziel={z} liste={h.zuordnungen ?? []} aendern={(zuordnungen) => setze({ zuordnungen })} />
    </Stack>
  )

  const teilenSchritt = (
    <Stack gap="md">
      <Card withBorder data-hoertext-freigabe data-hoertext-freigabe-stand={frei ? 'frei' : 'vorschau'}>
        <Title order={4} mb="sm">
          Für Lernende
        </Title>
        <SimpleGrid cols={2} spacing="xs">
          <Button
            size="md"
            variant={frei ? 'default' : 'filled'}
            color="gray"
            leftSection={<IconEyeOff size={18} />}
            onClick={() => setze({ freigabe: 'vorschau' })}
            data-hoertext-freigabe-zurueck
          >
            Nur Vorschau
          </Button>
          <Button
            size="md"
            variant={frei ? 'filled' : 'default'}
            color="teal"
            leftSection={<IconEye size={18} />}
            disabled={!frei && !block.audio?.fileName}
            onClick={() => setze({ freigabe: 'frei' })}
            data-hoertext-freigeben
          >
            Für Lernende frei
          </Button>
        </SimpleGrid>
        <Text size="sm" c="dimmed" mt="xs">
          {frei
            ? 'Lernende können den Hörtext hören – über Adresse/QR-Code und im Fach-Ordner der zugewiesenen Lerngruppen.'
            : block.audio?.fileName
            ? 'Nur die Lehrkraft hört den Hörtext (angemeldet). Lernende sehen „noch nicht freigegeben“.'
            : 'Freigeben geht, sobald es eine Aufnahme gibt (Schritt „Aufnahme“).'}
        </Text>
        {aufServer() && (
          <Box mt="sm" data-hoertext-orte>
            <Text size="sm" fw={600}>
              {frei ? 'Hier erscheint er:' : 'Hier erscheint er nach der Freigabe:'}
            </Text>
            {orte === null ? (
              <Loader size="xs" />
            ) : orte.length ? (
              <List size="sm" spacing={2}>
                {orte.map((o) => (
                  <List.Item key={o}>{o}</List.Item>
                ))}
              </List>
            ) : (
              <Text size="sm" c="dimmed">
                Nur über Adresse und QR-Code. Eine Lerngruppe zuweisen oder im Schritt „Plan“ ein Lehrplan-Thema zuordnen.
              </Text>
            )}
          </Box>
        )}
        {h.imMaterial && !frei && (
          <Text size="xs" c="dimmed" mt="xs">
            Eine Kopie steht in einem Arbeitsblatt: Dessen QR-Code spielt den Ton schon jetzt, die Fragen erst nach der Freigabe.
          </Text>
        )}
        <Box mt="sm">
          <GruppenWahl fachId={z.fachId} wert={h.gruppen ?? []} aendern={(gruppen) => setze({ gruppen: gruppen.length ? gruppen : undefined })} frei={frei} />
        </Box>
      </Card>
      <AdresseKarte block={block} />
      <Card withBorder>
        <Title order={4} mb={4}>
          In einem Arbeitsblatt verwenden
        </Title>
        <Text size="sm" c="dimmed" mb="sm">
          Neues Arbeitsblatt mit Schwerpunkt Hörverstehen: Die KI schreibt die Aufgaben zu diesem Skript; Stimmen und Aufnahme kommen als Kopie mit.
        </Text>
        <Button
          variant="light"
          leftSection={<IconFileText size={16} />}
          disabled={!block.transcript.trim()}
          onClick={() => {
            const mit = { ...h, imMaterial: h.imMaterial ?? new Date().toISOString() }
            setH(mit)
            letzter.current = JSON.stringify(hoertextBereinigt(mit))
            void window.api.hoertexte
              .eigenenSpeichern(mit)
              .then(() => inArbeitsblatt(mit, block))
              .catch((e) => notifyError(e))
          }}
          data-hoertext-arbeitsblatt
        >
          In Arbeitsblatt verwenden
        </Button>
      </Card>
    </Stack>
  )

  return (
    <SchrittEditor
      schritte={schritte}
      aktiv={schritt}
      setAktiv={setSchritt}
      titel={h.titel}
      setTitel={(titel) => setze({ titel })}
      titelPlatzhalter="Titel des Hörtexts"
      zurueck={() => void jetztSpeichern().finally(onZurueck)}
      zurueckData="data-hoertext-zurueck"
      kopfRechts={
        <Group gap="xs">
          {h.geloescht && <Badge color="red">Im Papierkorb</Badge>}
          <StatusPunkt frei={frei} />
        </Group>
      }
      fertigKnopf={
        <Button onClick={() => void jetztSpeichern().finally(onZurueck)} data-hoertext-fertig>
          Fertig – zur Übersicht
        </Button>
      }
      data-hoertext-editor={h.id}
    >
      {schritt === 'plan' && planSchritt}
      {schritt === 'text' && (
        <TextSchritt
          block={block}
          meta={meta}
          setBlock={setBlock}
          onSkript={(s) => (h.titel === 'Neuer Hörtext' || !h.titel.trim()) && setze({ titel: s.title })}
          panel={<AudioPanel ws={sicht} onUpdate={panelUpdate} ablage={ablage} teil="text" />}
        />
      )}
      {schritt === 'aufnahme' && <AudioPanel ws={sicht} onUpdate={panelUpdate} ablage={ablage} teil="aufnahme" />}
      {schritt === 'fragen' && h.fragen.length > 0 && (
        <Group gap="sm" wrap="wrap" align="center" data-hoermodus>
          <Text size="sm" fw={600}>
            So hören die Lernenden:
          </Text>
          <SegmentedControl
            size="xs"
            value={h.hoermodus ?? 'halte'}
            onChange={(m) => setze({ hoermodus: m as Hoermodus })}
            data={HOERMODI.map((m) => ({ value: m.value, label: m.label }))}
          />
          <Text size="xs" c="dimmed">
            {HOERMODI.find((m) => m.value === (h.hoermodus ?? 'halte'))?.text}
          </Text>
        </Group>
      )}
      {schritt === 'fragen' && (
        <FragenWerkstatt
          v={alsVideo(h)}
          setV={(f) =>
            setH((alt) => {
              const n = f(alsVideo(alt))
              return { ...alt, fragen: n.fragen, fragenAn: n.fragenAn, transkript: n.transkript, sprache: n.sprache === 'ziel' ? 'ziel' : 'de' }
            })
          }
          stand={fragenStand}
          medium="hoertext"
          quelleText={skriptMitZeit(block)}
          zeilenZeiten={zeilenZeitenVon(block)}
          ton={block.audio?.dataUrl ?? null}
          textBearbeiten="Text"
          lernendenAdresse={async () => {
            await jetztSpeichern()
            return block.url ?? null
          }}
        />
      )}
      {schritt === 'teilen' && teilenSchritt}
    </SchrittEditor>
  )
}

// ---------------------------------------------------------------- Hörtext aus einem Material

function MaterialEditor({ eintrag, onZurueck }: { eintrag: HoertextEintrag; onZurueck: () => void }): React.JSX.Element {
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
        const block = await mitTon(JSON.parse(JSON.stringify(roh)) as AudioBlock)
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
  const block = ws?.sheets[0]?.blocks[0] as AudioBlock | undefined
  const panelUpdate = (fn: (w: Worksheet) => void): void => {
    setWs((w) => {
      if (!w) return w
      const d = structuredClone(w)
      fn(d)
      return d
    })
    setGeaendert(true)
  }
  const setBlock = (f: (b: AudioBlock) => AudioBlock): void =>
    panelUpdate((w) => {
      w.sheets[0].blocks[0] = f(w.sheets[0].blocks[0] as AudioBlock)
    })

  const uebernehmen = async (danach?: () => void): Promise<void> => {
    if (!block) return
    setSpeichert(true)
    try {
      await hoertextSpeichern(eintrag.art, eintrag.docId, block as unknown as Record<string, unknown>)
      notifySuccess(
        istOffen(eintrag.art, eintrag.docId)
          ? `Im offenen Material übernommen (${HOERTEXT_ART_NAME[eintrag.art]} „${eintrag.docName}“) – rückgängig mit Strg+Z.`
          : `In „${eintrag.docName}“ gespeichert.`
      )
      setGeaendert(false)
      danach?.()
    } catch (e) {
      notifyError(e, 'Der Hörtext ließ sich nicht speichern')
    } finally {
      setSpeichert(false)
    }
  }
  const zurueck = (): void => {
    if (geaendert && !window.confirm('Änderungen am Hörtext verwerfen?')) return
    onZurueck()
  }

  const schritte: Schritt[] = [
    { id: 'text', titel: 'Text', fertig: Boolean(block?.transcript.trim()) },
    { id: 'aufnahme', titel: 'Aufnahme', fertig: block ? aufnahmeFertig(block) : false },
    { id: 'teilen', titel: 'Teilen', fertig: Boolean(block?.url) }
  ]
  const [schritt, setSchritt] = useSchritt(schritte, 'text')

  return (
    <SchrittEditor
      schritte={schritte}
      aktiv={schritt}
      setAktiv={setSchritt}
      titel={block?.title ?? eintrag.titel}
      setTitel={(title) => setBlock((b) => ({ ...b, title }))}
      titelPlatzhalter="Titel des Hörtexts"
      zurueck={zurueck}
      zurueckData="data-hoertext-zurueck"
      kopfRechts={
        <Group gap="xs">
          <Badge variant="light" color="indigo" visibleFrom="sm">
            {HOERTEXT_ART_NAME[eintrag.art]} „{eintrag.docName}“
          </Badge>
          <Button size="xs" loading={speichert} disabled={!geaendert} onClick={() => void uebernehmen()} data-hoertext-uebernehmen>
            Übernehmen
          </Button>
        </Group>
      }
      fertigKnopf={
        <Button loading={speichert} onClick={() => (geaendert ? void uebernehmen(onZurueck) : onZurueck())} data-hoertext-uebernehmen-fertig>
          {geaendert ? 'Übernehmen und zur Übersicht' : 'Fertig – zur Übersicht'}
        </Button>
      }
      data-hoertext-bearbeiten
      data-hoertext-editor={eintrag.schluessel}
    >
      {fehler ? (
        <Alert color="red">{fehler}</Alert>
      ) : !ws || !block ? (
        <Center h={200}>
          <Loader />
        </Center>
      ) : (
        <>
          {eintrag.fassungen > 1 && (
            <Alert color="blue" variant="light" mb="sm" p="xs">
              <Text size="sm">Der Hörtext steht in {eintrag.fassungen} Fassungen dieses Materials – die Änderung gilt in allen.</Text>
            </Alert>
          )}
          {geaendert && (
            <Alert color="yellow" variant="light" mb="sm" p="xs" data-hoertext-ungespeichert>
              <Text size="sm">Geändert – „Übernehmen“ (oben rechts) schreibt den Hörtext ins Material.</Text>
            </Alert>
          )}
          {schritt === 'text' && (
            <TextSchritt block={block} meta={ws.meta} setBlock={setBlock} panel={<AudioPanel ws={ws} ablage={ziel} onUpdate={panelUpdate} teil="text" />} />
          )}
          {schritt === 'aufnahme' && <AudioPanel ws={ws} ablage={ziel} onUpdate={panelUpdate} teil="aufnahme" />}
          {schritt === 'teilen' && (
            <Stack gap="md">
              <AdresseKarte block={block} titel="Adresse und QR-Code (steht auf dem Blatt)" />
              <Card withBorder>
                <Text size="sm" mb="sm">
                  Aufgaben zu diesem Hörtext stehen im Material. Die Änderung hier gilt nur in diesem Material – Kopien in anderen Materialien bleiben
                  unverändert.
                </Text>
                <Button variant="light" leftSection={<IconExternalLink size={16} />} onClick={() => void dokumentOeffnenWennBereit(eintrag.art, eintrag.docId)}>
                  Im Material öffnen
                </Button>
              </Card>
            </Stack>
          )}
        </>
      )}
    </SchrittEditor>
  )
}
