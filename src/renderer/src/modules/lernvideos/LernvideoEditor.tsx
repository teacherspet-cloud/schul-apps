/**
 * Ein Lernvideo bearbeiten (Etappe 2, 10.12.2026): Zielgruppe (mit Lerngruppe und deren Vorwissen), Anpassung (Sprache,
 * Sprachniveau, Länge – vorgeschlagen aus Jahrgang/Fach/GER, änderbar), Inhalt je Art (Erklärfilm: KI-Drehbuch prüfen,
 * freigeben, vertonen; NotebookLM: Steuerungstext + Datei; eigene Datei; Link), Kontrollfragen, Freigabe für Lernende.
 */
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  CopyButton,
  FileButton,
  Grid,
  Group,
  Image,
  List,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import { IconArrowDown, IconArrowLeft, IconArrowUp, IconCopy, IconMicrophone, IconPlus, IconSparkles, IconTrash, IconUpload } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  dauerText,
  fuerLernendeFrei,
  youtubeKennung,
  zeitSekunden,
  laengeRichtwert,
  mitTeilen,
  pruefeDrehbuch,
  teileVon,
  teilKennung,
  VIDEO_TEILE_MAX,
  vorschlaegeFuer,
  type Lernvideo,
  type Szene,
  type VideoTeil,
  type Zielgruppe
} from '@shared/lernvideo'
import { fachVon } from '@shared/faecher'
import type { CefrTable, TtsVoice } from '@shared/types'
import { TTS_DEFAULTS } from '@shared/voiceSettings'
import HaeufigSelect from '../../shared/components/HaeufigSelect'
import SchulortFelder from '../../shared/components/SchulortFelder'
import { LerngruppeWahl, type VorwissenAntwort } from '../../shared/lerngruppeVorwissen'
import { aufServer } from '../../shared/plattform'
import { useAppSettings } from '../../shared/settingsStore'
import { notifyError, notifySuccess } from '../../shared/util'
import { SUBJECTS, subjectById } from '../arbeitsblatt/model/subjects'
import { qrDataUrl } from '../arbeitsblatt/render/qr'
import { holen } from '../onlinetest/serverApi'
import { geschaetzteSekunden, notebookLmText, sprachName, wpmFuer, zielsprache } from './drehbuch'
import { drehbuchErstellen, LERNVIDEO_GEAENDERT } from './auftrag'
import { Folie, Vorschau } from './Vorschau'
import { ClipKnopf, dienstFelder, SprecherKarte } from './VideoKi'
import { videoHochladen } from './hochladen'
import { NotebookLmHelfer } from './NotebookLmHelfer'
import { ThemenVorschlaege } from './ThemenVorschlaege'
import { gerNiveauFuer } from './gerNiveau'
import { titelAusDatei, videoDauer } from './teile'
import { ZuordnungKarte } from './ZuordnungWahl'
import { FragenKatalog } from './FragenKatalog'
import { GruppenWahl } from './GruppenWahl'

const LEERE_TABELLE: CefrTable = { version: 1, states: [] }
// Volle GER-Skala wie im Arbeitsblatt (die Tabelle der Länder nutzt Zwischenstufen wie „B1+“)
const NIVEAUS = ['A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1']
const ART_NAME: Record<Szene['art'], string> = { titel: 'Titel', regel: 'Regel', beispiel: 'Beispiel', merksatz: 'Merksatz', zusammenfassung: 'Zusammenfassung' }
const neueId = (): string => Math.random().toString(36).slice(2, 10)

interface Stand {
  abrufe: number
  fragen: Record<string, { antworten: number; richtig: number; konten: number }>
}

/** Zielgruppe aus der Lerngruppe und ihrem Vorwissen (auch für den Einstieg aus anderen Apps, start.ts) */
export function zielAusLerngruppe(g: { id: string; name: string }, a: VorwissenAntwort): Partial<Zielgruppe> {
  const fach = SUBJECTS.find((s) => s.label === a.gruppe.fach || fachVon(s.id)?.label === a.gruppe.fach)
  return {
    lerngruppe: { id: g.id, name: g.name },
    ...(a.jahrgang ? { jahrgang: a.jahrgang } : {}),
    ...(fach ? { fachId: fach.id, fach: fach.label } : {}),
    vorwissen: a.text || undefined,
    lehrwerk: a.lehrwerk ? `${a.lehrwerk.buch}${a.lehrwerk.unit ? `, ${a.lehrwerk.unit}` : ''}` : undefined,
    bekannteWoerter: a.woerter.length ? a.woerter : undefined
  }
}

export function LernvideoEditor({
  start,
  onZurueck,
  vorschlaegeOffen = false,
  oeffnen,
  kopieren
}: {
  start: Lernvideo
  onZurueck: () => void
  /** Themenvorschläge gleich öffnen (Einstieg aus Meine Klassen, Reihe …) */
  vorschlaegeOffen?: boolean
  /** Anderes Lernvideo öffnen bzw. für diese Lerngruppe kopieren („gibt es schon") */
  oeffnen?: (id: string) => void
  kopieren?: (id: string, ziel: Zielgruppe) => void
}): React.JSX.Element {
  const [v, setV] = useState<Lernvideo>(start)
  const [wunsch, setWunsch] = useState('')
  const [stimmen, setStimmen] = useState<TtsVoice[]>([])
  const [stimme, setStimme] = useState<string | null>(null)
  const [vertont, setVertont] = useState(false)
  const [laedtHoch, setLaedtHoch] = useState(false)
  const [anteil, setAnteil] = useState<number | null>(null)
  const [stand, setStand] = useState<Stand | null>(null)
  const settings = useAppSettings((s) => s.settings)
  const letzter = useRef(JSON.stringify(start))

  // Speichern, sobald sich etwas ändert (kurz verzögert)
  useEffect(() => {
    const json = JSON.stringify(v)
    if (json === letzter.current) return
    const t = setTimeout(() => {
      letzter.current = json
      void window.api.lernvideos.speichern(v).catch((e) => notifyError(e, 'Lernvideo nicht gespeichert'))
    }, 700)
    return () => clearTimeout(t)
  }, [v])

  // KI-Drehbuch kommt über die Auftragsleiste zurück
  useEffect(() => {
    const neu = (e: Event): void => {
      const id = (e as CustomEvent<string>).detail
      if (id !== v.id) return
      // Nur das Ergebnis der KI übernehmen – Eingaben seit dem Start des Auftrags bleiben erhalten
      void window.api.lernvideos.holen(id).then((x) => {
        if (!x) return
        setV((alt) => ({ ...alt, titel: x.titel, drehbuch: x.drehbuch, fragen: x.fragen, drehbuchFrei: x.drehbuchFrei, herkunft: x.herkunft }))
      })
    }
    window.addEventListener(LERNVIDEO_GEAENDERT, neu)
    return () => window.removeEventListener(LERNVIDEO_GEAENDERT, neu)
  }, [v.id])

  useEffect(() => {
    if (v.art !== 'erklaerfilm') return
    void window.api.audio.voices().then(
      (l) => setStimmen(l.filter((x) => x.usable !== false)),
      () => setStimmen([])
    )
  }, [v.art])

  useEffect(() => {
    if (!aufServer()) return
    void holen<Record<string, Stand>>('/server/lernvideo/stand').then(
      (s) => setStand(s[v.id] ?? null),
      () => setStand(null)
    )
  }, [v.id])

  const code = zielsprache(v.ziel.fachId)
  const tonSprache = v.sprache === 'ziel' && code ? code : 'de'
  useEffect(() => {
    if (!stimmen.length) return
    const vorgabe = settings.audio.voices[tonSprache]
    const passend = stimmen.find((x) => x.language?.startsWith(tonSprache))
    setStimme((alt) => (alt && stimmen.some((x) => x.id === alt) ? alt : vorgabe && stimmen.some((x) => x.id === vorgabe) ? vorgabe : (passend?.id ?? stimmen[0].id)))
  }, [stimmen, tonSprache, settings.audio.voices])

  const setze = (p: Partial<Lernvideo>): void => setV((alt) => ({ ...alt, ...p }))
  /** Ergebnis der Video-KI (Sprecher, Clips) übernehmen – der Rest bleibt, wie er im Editor steht */
  const vomDienst = (x: Lernvideo): void => setV((alt) => dienstFelder(alt, x))
  /** Sofort speichern (vor einem KI-Auftrag und beim Verlassen) */
  const jetztSpeichern = async (): Promise<void> => {
    letzter.current = JSON.stringify(v)
    await window.api.lernvideos.speichern(v)
  }
  // GER-Tabelle (wie im Arbeitsblatt); ein Video ohne Niveau bekommt beim Öffnen das passende
  const [cefr, setCefr] = useState<CefrTable | null>(null)
  useEffect(() => {
    void window.api.cefr.get().then(setCefr, () => setCefr(null))
  }, [])
  useEffect(() => {
    if (!cefr) return
    setV((alt) => {
      if (alt.ziel.niveau || !zielsprache(alt.ziel.fachId)) return alt
      const niveau = gerNiveauFuer(cefr, alt.ziel, settings.defaults)
      if (!niveau) return alt
      const ziel = { ...alt.ziel, niveau }
      // Noch unberührt (ohne Drehbuch und Ton): Sprache und Länge folgen dem Niveau; sonst nur das Niveau eintragen
      return alt.drehbuch?.length || alt.ton ? { ...alt, ziel } : { ...alt, ziel, ...vorschlaegeFuer(ziel, true) }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cefr])
  /**
   * Zielgruppe ändern; Vorschläge (Sprache, Niveau, Länge) ziehen nach. Ändern sich Jahrgang, Fach, Land, Schulform oder
   * Lerngruppe, folgt auch das GER-Niveau (10.12.2026) – von Hand gewählt bleibt es, bis sich eines davon ändert.
   */
  const zielAendern = (p: Partial<Zielgruppe>): void =>
    setV((alt) => {
      const ziel = { ...alt.ziel, ...p }
      const bezug = ['jahrgang', 'fachId', 'bundeslandId', 'schulformId', 'lerngruppe'].some((k) => k in p)
      if (bezug && !('niveau' in p) && zielsprache(ziel.fachId)) {
        const n = gerNiveauFuer(cefr, ziel, settings.defaults)
        if (n) ziel.niveau = n
      }
      if (!zielsprache(ziel.fachId)) delete ziel.niveau
      return { ...alt, ziel, ...vorschlaegeFuer(ziel, Boolean(zielsprache(ziel.fachId))) }
    })

  const lerngruppeWaehlen = (g: { id: string; name: string } | null, a: VorwissenAntwort | null): void => {
    if (!g || !a) return zielAendern({ lerngruppe: undefined, vorwissen: undefined, lehrwerk: undefined, bekannteWoerter: undefined })
    zielAendern(zielAusLerngruppe(g, a))
  }

  const wpm = wpmFuer(v)
  const befunde = useMemo(() => (v.drehbuch ? pruefeDrehbuch(v.drehbuch, v.zielSekunden, wpm) : []), [v.drehbuch, v.zielSekunden, wpm])
  const [von, bis] = laengeRichtwert(v.ziel.jahrgang)
  const tonVeraltet = Boolean(v.ton && v.drehbuch && v.ton.skript !== v.drehbuch.map((s) => s.sprechtext.trim()).join('\n'))

  const szeneAendern = (i: number, p: Partial<Szene>): void =>
    setV((alt) => ({ ...alt, drehbuchFrei: false, drehbuch: (alt.drehbuch ?? []).map((s, k) => (k === i ? { ...s, ...p } : s)) }))
  const szeneSchieben = (i: number, um: number): void =>
    setV((alt) => {
      const d = [...(alt.drehbuch ?? [])]
      const j = i + um
      if (j < 0 || j >= d.length) return alt
      ;[d[i], d[j]] = [d[j], d[i]]
      return { ...alt, drehbuch: d, drehbuchFrei: false }
    })
  const szeneWeg = (i: number): void =>
    setV((alt) => ({
      ...alt,
      drehbuchFrei: false,
      drehbuch: (alt.drehbuch ?? []).filter((_, k) => k !== i),
      fragen: alt.fragen.filter((f) => f.nachSzene !== i).map((f) => (f.nachSzene > i ? { ...f, nachSzene: f.nachSzene - 1 } : f))
    }))
  const szeneNeu = (): void =>
    setV((alt) => ({ ...alt, drehbuchFrei: false, drehbuch: [...(alt.drehbuch ?? []), { id: neueId(), art: 'beispiel', ueberschrift: '', punkte: [], hervorheben: [], sprechtext: '' }] }))


  const vertonen = async (): Promise<void> => {
    if (!v.drehbuch?.length || !stimme) return
    setVertont(true)
    try {
      const r = await window.api.audio.speak({
        id: `lv-${v.id}`,
        turns: v.drehbuch.map((s) => ({ voiceId: stimme, text: s.sprechtext.trim() })),
        languageCode: tonSprache,
        settings: { ...TTS_DEFAULTS, speed: v.ziel.jahrgang <= 6 || (v.sprache === 'ziel' && wpm < 115) ? 0.9 : 1 },
        skript: v.drehbuch.map((s) => s.sprechtext.trim()).join('\n')
      })
      const zeitmarken = r.zeitmarken?.length === v.drehbuch.length ? r.zeitmarken : v.drehbuch.map((_, i) => ((r.sekunden ?? 0) * i) / v.drehbuch!.length)
      setze({
        ton: { fileName: r.fileName, sekunden: r.sekunden ?? 0, zeitmarken, skript: v.drehbuch.map((s) => s.sprechtext.trim()).join('\n'), stimme },
        herkunft: 'ki'
      })
      notifySuccess(`Vertont: ${dauerText(r.sekunden ?? 0)}`)
    } catch (e) {
      notifyError(e, 'Vertonen nicht möglich')
    } finally {
      setVertont(false)
    }
  }

  const [ziehen, setZiehen] = useState(false)
  /** Video übernehmen (Dateiauswahl, Ziehen, Download-Ordner) – true, wenn es geklappt hat */
  /**
   * Videodateien hochladen (seit 12.12.2026 mehrere je Thema, als Teile). Jede Datei wird ein neuer Teil am Ende; mit
   * `ersetzen` tauscht sie die Datei eines Teils (Titel und Platz bleiben). Der erste Teil eines Videos ohne Dateien heißt
   * wie bisher <id>.<endung>, alle weiteren <id>-t<kennung>.<endung>.
   */
  const [hochNr, setHochNr] = useState<{ nr: number; von: number } | null>(null)
  const dateienHochladen = async (dateien: File[], ersetzen?: number): Promise<boolean> => {
    const videos = dateien.filter((f) => /\.(mp4|webm|mov)$/i.test(f.name) || f.type.startsWith('video/'))
    if (!videos.length) {
      if (dateien.length) notifyError(new Error('Bitte ein Video (MP4, WebM oder MOV) wählen.'), 'Video nicht übernommen')
      return false
    }
    const frei = VIDEO_TEILE_MAX - teileVon(v).length + (ersetzen !== undefined ? 1 : 0)
    if (videos.length > frei) {
      notifyError(new Error(`Höchstens ${VIDEO_TEILE_MAX} Teile je Lernvideo.`), 'Video nicht übernommen')
      return false
    }
    setLaedtHoch(true)
    let ok = 0
    try {
      // Das Dokument vorher speichern, damit die Datei nicht als verwaist gilt
      await jetztSpeichern()
      let erster = !teileVon(v).length && ersetzen === undefined
      for (const [i, f] of videos.entries()) {
        setHochNr(videos.length > 1 ? { nr: i + 1, von: videos.length } : null)
        setAnteil(0)
        const kennung = erster ? undefined : teilKennung()
        try {
          const d = await videoHochladen(v.id, f, setAnteil, kennung)
          const sekunden = await videoDauer(f)
          const neu: VideoTeil = { id: kennung ?? 'eins', titel: titelAusDatei(f.name), ...d, ...(sekunden ? { sekunden } : {}) }
          setV((alt) => {
            const liste = [...teileVon(alt)]
            if (ersetzen !== undefined && liste[ersetzen]) liste[ersetzen] = { ...neu, titel: liste[ersetzen].titel }
            else liste.push(neu)
            return { ...alt, ...mitTeilen(liste) }
          })
          erster = false
          ok++
        } catch (e) {
          notifyError(e, `Video nicht übernommen: ${f.name}`)
        }
      }
      if (ok) notifySuccess(ok === 1 ? `Video übernommen: ${videos.find(Boolean)!.name}` : `${ok} Videos übernommen`)
      return ok > 0
    } finally {
      setLaedtHoch(false)
      setAnteil(null)
      setHochNr(null)
    }
  }
  /** Eine Datei (NotebookLM-Download): als weiterer Teil */
  const dateiWaehlen = (f: File | null): Promise<boolean> => (f ? dateienHochladen([f]) : Promise.resolve(false))
  const teile = teileVon(v)
  const teileAendern = (f: (liste: VideoTeil[]) => VideoTeil[]): void => setV((alt) => ({ ...alt, ...mitTeilen(f([...teileVon(alt)])) }))

  // YouTube: Titel und Kanal über den Server (oEmbed, nur die Video-Kennung geht an YouTube)
  const yt = youtubeKennung(v.link?.url)
  const [ytLaedt, setYtLaedt] = useState(false)
  const youtubeHolen = async (): Promise<void> => {
    if (!v.link?.url) return
    setYtLaedt(true)
    try {
      const a = await holen<{ titel: string; kanal: string; quelle: string }>(`/server/lernvideo/youtube?url=${encodeURIComponent(v.link.url)}`)
      setV((alt) => ({
        ...alt,
        ...(a.titel && (!alt.titel.trim() || alt.titel === 'Neues Lernvideo') ? { titel: a.titel } : {}),
        link: { url: alt.link?.url ?? '', ...alt.link, quelle: a.quelle, plattform: 'YouTube' }
      }))
      notifySuccess(a.kanal ? `Quelle: ${a.kanal}` : 'Angaben übernommen')
    } catch (e) {
      notifyError(e, 'Keine Angaben von YouTube')
    } finally {
      setYtLaedt(false)
    }
  }

  const adresseHolen = async (): Promise<void> => {
    try {
      const url = await window.api.lernvideos.adresse(v.id)
      if (!url) return notifyError(new Error('Adressen für Lernende vergibt nur der Schul-Apps-Server.'), 'Keine Adresse')
      setze({ url })
    } catch (e) {
      notifyError(e, 'Keine Adresse')
    }
  }

  const z = v.ziel
  return (
    <Stack gap="md" data-lernvideo-editor={v.id}>
      <Group justify="space-between">
        <Button variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => void jetztSpeichern().finally(onZurueck)} data-lernvideo-zurueck>
          Zur Übersicht
        </Button>
        <Group gap="xs">
          {v.stufe !== 'standard' && <Badge color={v.stufe === 'basis' ? 'teal' : 'grape'}>{v.stufe === 'basis' ? 'Basis-Fassung' : 'Plus-Fassung'}</Badge>}
          {v.geloescht && <Badge color="red">Im Papierkorb</Badge>}
        </Group>
      </Group>
      <TextInput label="Titel" value={v.titel} onChange={(e) => setze({ titel: e.currentTarget.value })} data-lernvideo-titel />

      <Grid gap="md">
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Card withBorder>
            <Title order={4} mb="sm">
              Zielgruppe
            </Title>
            <Stack gap="sm">
              <LerngruppeWahl wert={z.lerngruppe ?? null} fachId={z.fachId} onWahl={lerngruppeWaehlen} />
              <SchulortFelder
                table={LEERE_TABELLE}
                stateId={z.bundeslandId ?? settings.defaults?.stateId ?? 'NI'}
                schoolTypeId={z.schulformId ?? settings.defaults?.schoolTypeId ?? 'gymnasium'}
                schoolTypeName={z.schulform ?? ''}
                searchable
                onChange={(p) =>
                  zielAendern({
                    ...(p.stateId ? { bundeslandId: p.stateId, bundesland: p.stateId } : {}),
                    ...(p.schoolTypeId ? { schulformId: p.schoolTypeId } : {}),
                    ...(p.schoolTypeName ? { schulform: p.schoolTypeName } : {})
                  })
                }
              />
              <Group grow align="flex-start">
                <HaeufigSelect
                  art="fach"
                  label="Fach"
                  data={SUBJECTS.map((s) => ({ value: s.id, label: s.label }))}
                  value={z.fachId}
                  onChange={(id) => id && zielAendern({ fachId: id, fach: subjectById(id).label })}
                  allowDeselect={false}
                  searchable
                  data-lernvideo-fach
                />
                <Select
                  label="Jahrgang"
                  data={Array.from({ length: 9 }, (_, i) => i + 5).map((g) => ({ value: String(g), label: `Klasse ${g}` }))}
                  value={String(z.jahrgang)}
                  onChange={(g) => g && zielAendern({ jahrgang: Number(g) })}
                  allowDeselect={false}
                  data-lernvideo-jahrgang
                />
                {code && (
                  <Select
                    label="GER-Niveau"
                    placeholder="–"
                    clearable
                    data={NIVEAUS}
                    value={z.niveau ?? null}
                    onChange={(n) => zielAendern({ niveau: n ?? undefined })}
                    data-lernvideo-niveau
                  />
                )}
              </Group>
              {z.lehrwerk && <Text size="sm">Lehrwerk-Stand: {z.lehrwerk}</Text>}
              <Textarea
                label="Vorwissen der Lerngruppe"
                description="Aus der Lerngruppe übernommen (ohne Namen) – änderbar; die KI knüpft daran an."
                autosize
                minRows={2}
                maxRows={8}
                value={z.vorwissen ?? ''}
                onChange={(e) => setV((alt) => ({ ...alt, ziel: { ...alt.ziel, vorwissen: e.currentTarget.value } }))}
              />
            </Stack>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Card withBorder>
            <Title order={4} mb="sm">
              Anpassung
            </Title>
            <Stack gap="sm">
              <Group align="flex-end" gap="xs" wrap="nowrap">
                <TextInput
                  style={{ flex: 1 }}
                  label="Thema"
                  value={v.thema}
                  onChange={(e) => setze({ thema: e.currentTarget.value })}
                  placeholder="z. B. simple past – regelmäßige Verben"
                  data-lernvideo-thema
                />
                <ThemenVorschlaege
                  zweck="video"
                  ziel={z}
                  eigeneId={v.id}
                  startOffen={vorschlaegeOffen}
                  oeffnen={oeffnen ? (id) => void jetztSpeichern().finally(() => oeffnen(id)) : undefined}
                  kopieren={kopieren ? (id) => void jetztSpeichern().finally(() => kopieren(id, v.ziel)) : undefined}
                  onWahl={(t) =>
                    setze({
                      thema: t.thema,
                      lernziel: t.lernziel,
                      ichKann: t.ichKann ?? '',
                      ...(v.titel === 'Neues Lernvideo' || !v.titel.trim() ? { titel: t.thema } : {})
                    })
                  }
                />
              </Group>
              <Textarea
                label="Lernziel"
                autosize
                minRows={1}
                value={v.lernziel}
                onChange={(e) => setze({ lernziel: e.currentTarget.value })}
                placeholder="Die Lernenden können …"
                data-lernvideo-lernziel
              />
              <TextInput
                label="Ziel für die Lernenden"
                description="Steht auf der Abspielseite."
                value={v.ichKann ?? ''}
                onChange={(e) => setze({ ichKann: e.currentTarget.value })}
                placeholder="Ich kann …"
                data-lernvideo-ichkann
              />
              {code && (
                <div>
                  <Text size="sm" fw={500}>
                    Sprache der Erklärung
                  </Text>
                  <SegmentedControl
                    value={v.sprache}
                    onChange={(s) => setze({ sprache: s as Lernvideo['sprache'] })}
                    data={[
                      { value: 'de', label: `Deutsch, Beispiele auf ${sprachName(code)}` },
                      { value: 'ziel', label: `Ganz auf ${sprachName(code)}` }
                    ]}
                    data-lernvideo-sprache
                  />
                  <Text size="xs" c="dimmed">
                    Vorschlag: bis Klasse 8 (unter B1) auf Deutsch, danach in der Zielsprache – nur bekannter Wortschatz.
                  </Text>
                </div>
              )}
              <div>
                <Text size="sm" fw={500}>
                  Sprachniveau
                </Text>
                <SegmentedControl
                  value={v.sprachNiveau}
                  onChange={(s) => setze({ sprachNiveau: s as Lernvideo['sprachNiveau'] })}
                  data={[
                    { value: 'einfach', label: 'Einfach' },
                    { value: 'standard', label: 'Standard' },
                    { value: 'fach', label: 'Fachsprache' }
                  ]}
                />
              </div>
              <NumberInput
                label="Länge (Minuten)"
                description={`Richtwert für Klasse ${z.jahrgang}: ${dauerText(von)} bis ${dauerText(bis)}; längere Filme werden in Kapitel geteilt.`}
                min={1}
                max={12}
                step={0.5}
                decimalScale={1}
                value={v.zielSekunden / 60}
                onChange={(m) => typeof m === 'number' && setze({ zielSekunden: Math.round(m * 60) })}
                data-lernvideo-laenge
              />
              <Switch
                label="Kontrollfragen – das Video hält an, die Lernenden antworten"
                checked={v.fragenAn}
                onChange={(e) => setze({ fragenAn: e.currentTarget.checked })}
                data-lernvideo-fragen-an
              />
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>

      <ZuordnungKarte ziel={v.ziel} liste={v.zuordnungen ?? []} aendern={(zuordnungen) => setze({ zuordnungen })} />

      {v.art === 'erklaerfilm' && (
        <Card withBorder data-lernvideo-drehbuch>
          <Group justify="space-between" mb="sm">
            <Title order={4}>Drehbuch</Title>
            {v.drehbuch?.length ? (
              <Text size="sm" c="dimmed">
                {v.drehbuch.length} Folien · etwa {dauerText(geschaetzteSekunden(v))} (Ziel {dauerText(v.zielSekunden)})
              </Text>
            ) : null}
          </Group>
          <Group align="flex-end" mb="sm">
            <TextInput
              style={{ flex: 1 }}
              label={v.drehbuch?.length ? 'Änderungswunsch (optional)' : 'Hinweise für die KI (optional)'}
              placeholder={v.drehbuch?.length ? 'z. B. ein Beispiel mehr zu Signalwörtern' : 'z. B. Beispiele rund um Sport'}
              value={wunsch}
              onChange={(e) => setWunsch(e.currentTarget.value)}
            />
            <Button
              leftSection={<IconSparkles size={16} />}
              disabled={!v.thema.trim()}
              onClick={() => void jetztSpeichern().then(() => drehbuchErstellen(v, wunsch), (e) => notifyError(e, 'Lernvideo nicht gespeichert'))}
              data-lernvideo-ki
            >
              {v.drehbuch?.length ? (wunsch.trim() ? 'Überarbeiten lassen' : 'Neu erstellen lassen') : 'Drehbuch erstellen lassen'}
            </Button>
          </Group>
          {befunde.length > 0 && (
            <Alert color="yellow" mb="sm" title="Prüfung des Drehbuchs" data-lernvideo-befunde>
              <List size="sm">
                {befunde.map((b, i) => (
                  <List.Item key={i}>{b.text}</List.Item>
                ))}
              </List>
            </Alert>
          )}
          <Stack gap="sm">
            {(v.drehbuch ?? []).map((s, i) => (
              <Card key={s.id} withBorder padding="sm" data-lernvideo-szene={i}>
                <Grid gap="sm">
                  <Grid.Col span={{ base: 12, md: 4 }}>
                    <Folie s={s} />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, md: 8 }}>
                    <Stack gap={6}>
                      <Group gap="xs" wrap="nowrap">
                        <Badge variant="light">{i + 1}</Badge>
                        {s.kapitel && <Badge variant="outline">Kapitel {s.kapitel}</Badge>}
                        <Select
                          size="xs"
                          w={150}
                          data={Object.entries(ART_NAME).map(([value, label]) => ({ value, label }))}
                          value={s.art}
                          onChange={(a) => a && szeneAendern(i, { art: a as Szene['art'] })}
                          allowDeselect={false}
                        />
                        <TextInput size="xs" style={{ flex: 1 }} value={s.ueberschrift} onChange={(e) => szeneAendern(i, { ueberschrift: e.currentTarget.value })} placeholder="Überschrift" />
                        <Tooltip label="Nach oben">
                          <ActionIcon variant="subtle" disabled={i === 0} onClick={() => szeneSchieben(i, -1)} aria-label="Nach oben">
                            <IconArrowUp size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Nach unten">
                          <ActionIcon variant="subtle" disabled={i === (v.drehbuch?.length ?? 0) - 1} onClick={() => szeneSchieben(i, 1)} aria-label="Nach unten">
                            <IconArrowDown size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Folie entfernen">
                          <ActionIcon variant="subtle" color="red" onClick={() => szeneWeg(i)} aria-label="Folie entfernen">
                            <IconTrash size={16} />
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                      <Textarea
                        size="xs"
                        label="Stichpunkte (je Zeile einer)"
                        autosize
                        minRows={2}
                        value={s.punkte.join('\n')}
                        onChange={(e) => szeneAendern(i, { punkte: e.currentTarget.value.split('\n') })}
                      />
                      <TextInput
                        size="xs"
                        label="Hervorheben (durch Komma getrennt)"
                        value={s.hervorheben.join(', ')}
                        onChange={(e) => szeneAendern(i, { hervorheben: e.currentTarget.value.split(',').map((x) => x.trim()) })}
                      />
                      <Textarea
                        size="xs"
                        label="Sprechtext"
                        autosize
                        minRows={2}
                        value={s.sprechtext}
                        onChange={(e) => szeneAendern(i, { sprechtext: e.currentTarget.value })}
                        data-lernvideo-sprechtext={i}
                      />
                      <ClipKnopf v={v} szene={s} onVideo={vomDienst} speichern={jetztSpeichern} />
                    </Stack>
                  </Grid.Col>
                </Grid>
              </Card>
            ))}
            <Group>
              <Button variant="light" leftSection={<IconPlus size={16} />} onClick={szeneNeu}>
                Folie hinzufügen
              </Button>
            </Group>
          </Stack>

          {Boolean(v.drehbuch?.length) && (
            <Stack gap="sm" mt="md">
              <Checkbox
                label="Drehbuch geprüft – fachlich richtig und passend für die Lerngruppe"
                checked={Boolean(v.drehbuchFrei)}
                onChange={(e) => setze({ drehbuchFrei: e.currentTarget.checked })}
                data-lernvideo-frei
              />
              <Group align="flex-end">
                <Select
                  label={`Stimme (${tonSprache === 'de' ? 'Deutsch' : sprachName(tonSprache)})`}
                  data={stimmen.map((x) => ({ value: x.id, label: `${x.name}${x.language ? ` · ${x.language}` : ''}` }))}
                  value={stimme}
                  onChange={setStimme}
                  searchable
                  w={320}
                  data-lernvideo-stimme
                />
                <Button
                  leftSection={<IconMicrophone size={16} />}
                  loading={vertont}
                  disabled={!v.drehbuchFrei || !stimme || befunde.some((b) => b.art === 'leer')}
                  onClick={() => void vertonen()}
                  data-lernvideo-vertonen
                >
                  {v.ton ? 'Neu vertonen' : 'Vertonen'}
                </Button>
                {!v.drehbuchFrei && (
                  <Text size="xs" c="dimmed">
                    Vertont wird erst nach der Prüfung des Drehbuchs.
                  </Text>
                )}
              </Group>
              {tonVeraltet && (
                <Alert color="orange" data-lernvideo-ton-veraltet>
                  Der Sprechtext wurde nach dem Vertonen geändert – bitte neu vertonen, sonst passen Folien und Stimme nicht zusammen.
                </Alert>
              )}
            </Stack>
          )}
        </Card>
      )}

      {v.art === 'erklaerfilm' && Boolean(v.drehbuch?.length) && <SprecherKarte v={v} tonVeraltet={tonVeraltet} onVideo={vomDienst} speichern={jetztSpeichern} />}

      {v.herkunft === 'notebooklm' && (
        <Card withBorder data-lernvideo-notebooklm>
          <Title order={4} mb="xs">
            Video mit NotebookLM
          </Title>
          <List type="ordered" size="sm" spacing={6}>
            <List.Item>In NotebookLM ein Notizbuch anlegen und die Quellen hochladen (z. B. Arbeitsblatt, Lehrbuchseite als PDF).</List.Item>
            <List.Item>
              „In NotebookLM erstellen" kopiert den Steuerungstext und öffnet NotebookLM. Dort im Studio „Video-Übersicht" › „Anpassen" wählen und mit Strg+V
              einfügen – er enthält Zielgruppe, Länge, Sprache und Niveau.
            </List.Item>
            <List.Item>
              Das fertige Video in NotebookLM herunterladen – die App übernimmt es (Edge/Chrome mit verbundenem Download-Ordner) oder du ziehst es auf die Karte
              „Videodatei". Vorher ansehen und fachlich prüfen.
            </List.Item>
          </List>
          <Textarea mt="sm" readOnly autosize minRows={4} maxRows={12} value={notebookLmText(v)} data-lernvideo-steuertext />
          <Group mt="xs">
            <CopyButton value={notebookLmText(v)}>
              {({ copied, copy }) => (
                <Button variant="light" leftSection={<IconCopy size={16} />} onClick={copy}>
                  {copied ? 'Kopiert' : 'Steuerungstext kopieren'}
                </Button>
              )}
            </CopyButton>
          </Group>
          <NotebookLmHelfer steuertext={notebookLmText(v)} uebernehmen={dateiWaehlen} />
        </Card>
      )}

      {v.art === 'datei' && (
        <Card
          withBorder
          data-lernvideo-ablage
          style={ziehen ? { outline: '2px dashed var(--mantine-color-blue-5)', outlineOffset: 2 } : undefined}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('Files')) return
            e.preventDefault()
            setZiehen(true)
          }}
          onDragLeave={() => setZiehen(false)}
          onDrop={(e) => {
            e.preventDefault()
            setZiehen(false)
            const fs = Array.from(e.dataTransfer.files ?? [])
            if (fs.length && !laedtHoch) void dateienHochladen(fs)
          }}
        >
          <Title order={4} mb="xs">
            {teile.length > 1 ? `Videodateien (${teile.length} Teile)` : 'Videodatei'}
          </Title>
          {teile.length > 1 && (
            <Text size="xs" c="dimmed" mb="xs">
              Die Lernenden sehen die Teile nacheinander (der nächste startet von selbst) und können zwischen ihnen springen. Die
              Kontrollfragen kommen nach dem letzten Teil.
            </Text>
          )}
          {teile.length > 0 && (
            <Stack gap={6} mb="sm" data-lernvideo-teile>
              {teile.map((t, i) => (
                <Group key={t.id + t.fileName} gap="xs" wrap="nowrap" data-lernvideo-teil={i}>
                  <Badge variant="light" w={60}>
                    Teil {i + 1}
                  </Badge>
                  {teile.length > 1 ? (
                    <TextInput
                      style={{ flex: 1 }}
                      size="xs"
                      placeholder={`Titel für Teil ${i + 1}, z. B. „Regel“ oder „Übung“`}
                      value={t.titel}
                      maxLength={80}
                      onChange={(e) => {
                        const titel = e.currentTarget.value
                        teileAendern((l) => l.map((x, j) => (j === i ? { ...x, titel } : x)))
                      }}
                      data-lernvideo-teil-titel
                    />
                  ) : (
                    <Text size="sm" style={{ flex: 1 }}>
                      {t.titel || 'Video'}
                    </Text>
                  )}
                  <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                    {Math.round(t.bytes / 1024 / 102.4) / 10} MB{t.sekunden ? ` · ${dauerText(t.sekunden)}` : ''}
                  </Text>
                  {teile.length > 1 && (
                    <>
                      <ActionIcon variant="subtle" disabled={i === 0} aria-label="Nach vorn" onClick={() => teileAendern((l) => ([l[i - 1], l[i]] = [l[i], l[i - 1]], l))}>
                        <IconArrowUp size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        disabled={i === teile.length - 1}
                        aria-label="Nach hinten"
                        onClick={() => teileAendern((l) => ([l[i + 1], l[i]] = [l[i], l[i + 1]], l))}
                      >
                        <IconArrowDown size={16} />
                      </ActionIcon>
                    </>
                  )}
                  <FileButton onChange={(f) => f && void dateienHochladen([f], i)} accept="video/mp4,video/webm,video/quicktime">
                    {(p) => (
                      <Tooltip label="Andere Datei für diesen Teil">
                        <ActionIcon {...p} variant="subtle" disabled={laedtHoch} aria-label="Andere Datei für diesen Teil">
                          <IconUpload size={16} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </FileButton>
                  <Tooltip label="Teil entfernen (die Datei wird gelöscht)">
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      disabled={laedtHoch}
                      aria-label="Teil entfernen"
                      onClick={() => {
                        if (window.confirm(`Teil ${i + 1}${t.titel ? ` „${t.titel}“` : ''} entfernen? Die Videodatei wird gelöscht.`)) teileAendern((l) => l.filter((_, j) => j !== i))
                      }}
                      data-lernvideo-teil-entfernen
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Tooltip>
                </Group>
              ))}
            </Stack>
          )}
          <Group>
            <FileButton multiple onChange={(fs) => fs.length && void dateienHochladen(fs)} accept="video/mp4,video/webm,video/quicktime">
              {(p) => (
                <Button
                  {...p}
                  variant={teile.length ? 'light' : 'filled'}
                  loading={laedtHoch && anteil === null}
                  disabled={laedtHoch || teile.length >= VIDEO_TEILE_MAX}
                  leftSection={teile.length ? <IconPlus size={16} /> : <IconUpload size={16} />}
                  data-lernvideo-hochladen
                >
                  {laedtHoch && anteil !== null
                    ? `Lädt hoch${hochNr ? ` (${hochNr.nr}/${hochNr.von})` : ''} … ${Math.round(anteil * 100)} %`
                    : teile.length
                      ? 'Weiteren Teil hinzufügen'
                      : 'Video hochladen (MP4/WebM/MOV, bis 500 MB je Datei)'}
                </Button>
              )}
            </FileButton>
            <Text size="xs" c="dimmed">
              {teile.length ? 'oder weitere Dateien hierher ziehen – mehrere auf einmal gehen auch' : 'oder die Datei(en) hierher ziehen – mehrere Dateien werden Teile eines Videos'}
            </Text>
          </Group>
        </Card>
      )}

      {v.art === 'link' && (
        <Card withBorder>
          <Title order={4} mb="xs">
            {yt ? 'YouTube-Video' : 'Link'}
          </Title>
          <Stack gap="xs">
            <Group grow align="flex-end">
              <TextInput
                label="Adresse"
                value={v.link?.url ?? ''}
                onChange={(e) => setze({ link: { ...v.link, url: e.currentTarget.value.trim() } })}
                placeholder="https://www.youtube.com/watch?v=… oder andere Adresse"
                data-lernvideo-link
              />
              {!yt && (
                <TextInput label="Plattform" value={v.link?.plattform ?? ''} onChange={(e) => setze({ link: { url: v.link?.url ?? '', ...v.link, plattform: e.currentTarget.value } })} placeholder="z. B. Mediathek" />
              )}
            </Group>
            {yt ? (
              <>
                {/* YouTube (12.12.2026, abgestimmt): Zwei-Klick-Player auf der Abspielseite, Start/Ende, Quelle per oEmbed */}
                <Group grow align="flex-end">
                  <TextInput
                    label="Start (m:ss)"
                    placeholder="0:00"
                    value={v.link?.start ?? ''}
                    error={v.link?.start && zeitSekunden(v.link.start) === undefined ? 'z. B. 1:30' : undefined}
                    onChange={(e) => setze({ link: { url: v.link?.url ?? '', ...v.link, start: e.currentTarget.value.trim() } })}
                    data-lernvideo-link-start
                  />
                  <TextInput
                    label="Ende (m:ss)"
                    placeholder="bis zum Schluss"
                    value={v.link?.ende ?? ''}
                    error={v.link?.ende && zeitSekunden(v.link.ende) === undefined ? 'z. B. 4:10' : undefined}
                    onChange={(e) => setze({ link: { url: v.link?.url ?? '', ...v.link, ende: e.currentTarget.value.trim() } })}
                    data-lernvideo-link-ende
                  />
                  <Button variant="light" onClick={() => void youtubeHolen()} loading={ytLaedt} disabled={!aufServer()} data-lernvideo-yt-holen>
                    Titel und Quelle holen
                  </Button>
                </Group>
                <TextInput
                  label="Quelle (steht unter dem Video)"
                  placeholder="Kanal „…“ · youtube.com/watch?v=…"
                  value={v.link?.quelle ?? ''}
                  onChange={(e) => setze({ link: { url: v.link?.url ?? '', ...v.link, quelle: e.currentTarget.value } })}
                  data-lernvideo-link-quelle
                />
                <Text size="xs" c="dimmed">
                  Die Lernenden sehen das Video in den Schul-Apps (youtube-nocookie). YouTube lädt erst nach ihrem Klick mit Datenschutzhinweis; Fragen an
                  Zeitmarken halten das Video an.
                </Text>
              </>
            ) : (
              v.link?.url && (
                <Text size="xs" c="dimmed">
                  Kein YouTube-Video: Die Abspielseite öffnet die Adresse in einem neuen Tab; Fragen kommen danach.
                </Text>
              )
            )}
          </Stack>
        </Card>
      )}

      <FragenKatalog v={v} setV={setV} stand={stand} />

      <Grid gap="md">
        <Grid.Col span={{ base: 12, md: 7 }}>
          <Card withBorder>
            <Title order={4} mb="sm">
              Vorschau
            </Title>
            <Vorschau v={v} />
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 5 }}>
          <Card withBorder data-lernvideo-freigabe>
            <Group justify="space-between" mb="sm">
              <Title order={4}>Für Lernende</Title>
              <Badge color={fuerLernendeFrei(v) ? 'green' : 'gray'} variant="light" data-lernvideo-freigabe-stand={fuerLernendeFrei(v) ? 'frei' : 'vorschau'}>
                {fuerLernendeFrei(v) ? 'Freigegeben' : 'Nur Vorschau'}
              </Badge>
            </Group>
            {/* Freigabe je Video (12.12.2026, abgestimmt): erst selbst ansehen, dann freigeben */}
            {fuerLernendeFrei(v) ? (
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                mb="xs"
                onClick={() => setze({ freigabe: 'vorschau' })}
                data-lernvideo-freigabe-zurueck
              >
                Freigabe zurücknehmen
              </Button>
            ) : (
              <Alert color="gray" mb="xs" p="xs">
                <Text size="xs" mb={6}>
                  Bis zur Freigabe siehst nur du das Video – auch über die Adresse („Öffnen“, angemeldet). Lernende sehen „noch nicht freigegeben“.
                </Text>
                <Button
                  size="xs"
                  onClick={() => setze({ freigabe: 'frei' })}
                  disabled={(v.art === 'datei' && !v.datei) || (v.art === 'link' && !v.link?.url) || (v.art === 'erklaerfilm' && !v.ton)}
                  data-lernvideo-freigeben
                >
                  Für Lernende freigeben
                </Button>
              </Alert>
            )}
            <GruppenWahl
              fachId={v.ziel.fachId}
              wert={v.gruppen ?? []}
              aendern={(gruppen) => setze({ gruppen: gruppen.length ? gruppen : undefined })}
              frei={fuerLernendeFrei(v)}
            />
            {v.url ? (
              <Stack gap="xs" align="flex-start" mt="xs">
                <Image src={qrDataUrl(v.url, 40)} w={140} h={140} alt="QR-Code" />
                <Text size="sm" style={{ wordBreak: 'break-all' }} data-lernvideo-url>
                  {v.url}
                </Text>
                <Group gap="xs">
                  <CopyButton value={v.url}>
                    {({ copied, copy }) => (
                      <Button size="xs" variant="light" onClick={copy}>
                        {copied ? 'Kopiert' : 'Adresse kopieren'}
                      </Button>
                    )}
                  </CopyButton>
                  <Button size="xs" variant="light" component="a" href={v.url} target="_blank" rel="noopener noreferrer">
                    Öffnen
                  </Button>
                </Group>
                {stand && <Text size="xs" c="dimmed">{stand.abrufe} Abrufe</Text>}
                <Text size="xs" c="dimmed">
                  {fuerLernendeFrei(v) ? 'Ohne Anmeldung abspielbar; ' : 'Nach der Freigabe ohne Anmeldung abspielbar; '}in Arbeitsblätter über den Baustein „Video" (Adresse einfügen) mit QR-Code.
                </Text>
              </Stack>
            ) : (
              <Stack gap="xs" align="flex-start">
                <Text size="sm" c="dimmed">
                  Die Lernenden öffnen das Video über eine Adresse bzw. einen QR-Code – ohne Anmeldung.
                </Text>
                <Button onClick={() => void adresseHolen()} disabled={!aufServer()} data-lernvideo-adresse>
                  Adresse und QR-Code erzeugen
                </Button>
                {!aufServer() && <Text size="xs" c="dimmed">Nur über den Schul-Apps-Server.</Text>}
              </Stack>
            )}
          </Card>
        </Grid.Col>
      </Grid>
    </Stack>
  )
}

