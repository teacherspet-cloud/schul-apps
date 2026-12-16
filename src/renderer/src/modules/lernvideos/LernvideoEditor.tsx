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
  Loader,
  SegmentedControl,
  Select,
  Stack,
  SimpleGrid,
  ThemeIcon,
  Box,
  Menu,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconDots,
  IconEye,
  IconEyeOff,
  IconMicrophone,
  IconPlus,
  IconSparkles,
  IconTrash,
  IconUpload
} from '@tabler/icons-react'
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
import { DauerFeld } from '../../shared/components/DauerFeld'
import { LerngruppeWahl, type VorwissenAntwort } from '../../shared/lerngruppeVorwissen'
import { aufServer } from '../../shared/plattform'
import { useAppSettings, useExperte } from '../../shared/settingsStore'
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
import { FragenWerkstatt } from './FragenWerkstatt'
import { GruppenWahl } from './GruppenWahl'
import { medienAdresse } from './hochladen'
import { SchrittEditor, useSchritt, type Schritt } from '../../shared/components/SchrittEditor'
import { StatusPunkt } from '../../shared/components/MedienKachel'
import { NurExperte } from '../../shared/components/NurExperte'
import { standbildAusVideo } from '../../shared/standbild'

const LEERE_TABELLE: CefrTable = { version: 1, states: [] }
// Volle GER-Skala wie im Arbeitsblatt (die Tabelle der Länder nutzt Zwischenstufen wie „B1+“)
const NIVEAUS = ['A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1']
const ART_NAME: Record<Szene['art'], string> = {
  titel: 'Titel',
  regel: 'Regel',
  beispiel: 'Beispiel',
  merksatz: 'Merksatz',
  zusammenfassung: 'Zusammenfassung'
}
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
  kopieren,
  startDateien,
  fassungAnlegen
}: {
  start: Lernvideo
  onZurueck: () => void
  /** Themenvorschläge gleich öffnen (Einstieg aus Meine Klassen, Reihe …) */
  vorschlaegeOffen?: boolean
  /** Anderes Lernvideo öffnen bzw. für diese Lerngruppe kopieren („gibt es schon") */
  oeffnen?: (id: string) => void
  kopieren?: (id: string, ziel: Zielgruppe) => void
  /** Auf die Übersicht gezogene Dateien (gleich hochladen) */
  startDateien?: File[]
  /** Basis-/Plus-Fassung anlegen (Expertenmodus, Schritt „Teilen“) */
  fassungAnlegen?: (stufe: 'basis' | 'plus') => void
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
    setStimme((alt) =>
      alt && stimmen.some((x) => x.id === alt) ? alt : vorgabe && stimmen.some((x) => x.id === vorgabe) ? vorgabe : passend?.id ?? stimmen[0].id
    )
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
    setV((alt) => ({
      ...alt,
      drehbuchFrei: false,
      drehbuch: [...(alt.drehbuch ?? []), { id: neueId(), art: 'beispiel', ueberschrift: '', punkte: [], hervorheben: [], sprechtext: '' }]
    }))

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

  // ---------------------------------------------------------------- Schritte (12.12.2026, abgestimmt)
  const hatInhalt = v.art === 'erklaerfilm' ? Boolean(v.ton) && !tonVeraltet : v.art === 'datei' ? teile.length > 0 : Boolean(v.link?.url?.trim())
  const schritte: Schritt[] = [
    { id: 'plan', titel: 'Plan', fertig: Boolean(v.thema.trim() && v.ziel.fachId) },
    { id: 'video', titel: 'Video', fertig: hatInhalt },
    { id: 'fragen', titel: 'Fragen', fertig: v.fragen.length > 0 },
    { id: 'teilen', titel: 'Teilen', fertig: fuerLernendeFrei(v) && Boolean(v.url) }
  ]
  const [schritt, setSchritt] = useSchritt(schritte, startDateien?.length || v.thema.trim() ? 'video' : 'plan')
  const experte = useExperte()

  // Auf die Übersicht gezogene Dateien gleich hochladen
  const gestartet = useRef(false)
  useEffect(() => {
    if (gestartet.current || !startDateien?.length) return
    gestartet.current = true
    void dateienHochladen(startDateien)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // YouTube: Titel und Quelle beim Einfügen von selbst holen
  const ytGeholt = useRef<string | null>(v.link?.quelle ? yt ?? null : null)
  useEffect(() => {
    if (!yt || !aufServer() || ytGeholt.current === yt) return
    const t = setTimeout(() => {
      ytGeholt.current = yt
      void youtubeHolen()
    }, 600)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yt])

  // Standbild für die Kachel: aus dem ersten Teil (auch für ältere Videos ohne Bild; neu, wenn der erste Teil wechselt)
  const ersterTeil = teile[0]
  const vorherErster = useRef(ersterTeil?.fileName)
  useEffect(() => {
    const gewechselt = vorherErster.current !== ersterTeil?.fileName
    vorherErster.current = ersterTeil?.fileName
    if (v.art !== 'datei' || !ersterTeil || (v.vorschauBild && !gewechselt)) return
    let weg = false
    void (async () => {
      const direkt = medienAdresse(ersterTeil.fileName)
      let quelle: string | Blob | null = direkt ? `${direkt}?v=${ersterTeil.bytes}` : null
      if (!quelle) {
        const d = await window.api.lernvideos.dateiLesen(ersterTeil.fileName).catch(() => null)
        if (d) quelle = new Blob([d as BlobPart], { type: ersterTeil.mime })
      }
      if (!quelle || weg) return
      const bild = await standbildAusVideo(quelle)
      if (bild && !weg) setV((alt) => ({ ...alt, vorschauBild: bild }))
    })()
    return () => void (weg = true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ersterTeil?.fileName])

  // Teilen: Adresse von selbst, „Wo es erscheint“ vom Server
  const [orte, setOrte] = useState<string[] | null>(null)
  useEffect(() => {
    if (schritt !== 'teilen' || !aufServer() || v.url) return
    void adresseHolen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schritt])
  useEffect(() => {
    if (schritt !== 'teilen' || !aufServer()) return
    const t = setTimeout(
      () =>
        void holen<{ orte: string[] }>(`/server/lernvideo/orte?id=${encodeURIComponent(v.id)}`).then(
          (d) => setOrte(d.orte),
          () => setOrte(null)
        ),
      1000
    )
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schritt, v.freigabe, JSON.stringify(v.gruppen ?? []), JSON.stringify(v.zuordnungen ?? [])])

  // Folien: im Standardmodus ab 5 Folien zugeklappt (Überschrift + erste Zeile), einzeln aufklappbar
  const [folieAuf, setFolieAuf] = useState<Record<string, boolean>>({})
  const folieOffen = (s: Szene): boolean => folieAuf[s.id] ?? (experte || (v.drehbuch?.length ?? 0) <= 4)

  // Vorschlag für die Zuordnung aus dem Lehrwerk-Stand der Lerngruppe („Green Line 2, Unit 3“)
  const lwVorschlag = useMemo(() => {
    if (!v.ziel.lehrwerk) return null
    const [buch, unit] = v.ziel.lehrwerk.split(',').map((x) => x.trim())
    if (!buch || (v.zuordnungen ?? []).some((x) => x.art !== 'thema' && x.buch === buch && (!unit || x.unit === unit))) return null
    return { art: 'lehrwerk' as const, buch, ...(unit ? { unit } : {}) }
  }, [v.ziel.lehrwerk, v.zuordnungen])

  const z = v.ziel
  const freigebbar = !((v.art === 'datei' && !v.datei) || (v.art === 'link' && !v.link?.url) || (v.art === 'erklaerfilm' && !v.ton))
  const vorschauKarte = (
    <Card withBorder padding="sm">
      <Text fw={700} size="sm" mb="xs">
        Vorschau
      </Text>
      <Vorschau v={v} />
    </Card>
  )

  // ---------------------------------------------------------------- ① Plan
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
          {z.lehrwerk && (
            <Text size="sm" c="dimmed">
              Lehrwerk-Stand: {z.lehrwerk}
            </Text>
          )}
          <NurExperte geaendert={z.vorwissen?.trim() ? 'Vorwissen' : false}>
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
            <Textarea
              mt="sm"
              label="Vorwissen der Lerngruppe"
              description="Aus der Lerngruppe übernommen (ohne Namen) – änderbar; die KI knüpft daran an."
              autosize
              minRows={2}
              maxRows={8}
              value={z.vorwissen ?? ''}
              onChange={(e) => setV((alt) => ({ ...alt, ziel: { ...alt.ziel, vorwissen: e.currentTarget.value } }))}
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
            label="Was genau? (für die KI)"
            autosize
            minRows={1}
            value={v.lernziel}
            onChange={(e) => setze({ lernziel: e.currentTarget.value })}
            placeholder="Die Lernenden können …"
            data-lernvideo-lernziel
          />
          <TextInput
            label="Ich-kann-Satz (sehen die Lernenden)"
            value={v.ichKann ?? ''}
            onChange={(e) => setze({ ichKann: e.currentTarget.value })}
            placeholder="Ich kann …"
            data-lernvideo-ichkann
          />
          {v.art === 'erklaerfilm' && (
            <>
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
                </div>
              )}
              {/* „2:30" oder „2,5" (16.12.2026) */}
              <DauerFeld
                label="Länge (Minuten)"
                description={`Richtwert für Klasse ${z.jahrgang}: ${dauerText(von)} bis ${dauerText(bis)}`}
                einheit="min"
                minSek={60}
                maxSek={720}
                sekunden={v.zielSekunden}
                onSekunden={(s) => s > 0 && setze({ zielSekunden: s })}
                w={220}
                data-lernvideo-laenge
              />
              <NurExperte geaendert={v.sprachNiveau !== 'standard' && `Sprachniveau ${v.sprachNiveau}`}>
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
              </NurExperte>
            </>
          )}
        </Stack>
      </Card>

      {lwVorschlag && (
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            Vorschlag zur Zuordnung:
          </Text>
          <Button
            size="compact-sm"
            variant="light"
            leftSection={<IconPlus size={14} />}
            onClick={() => setze({ zuordnungen: [...(v.zuordnungen ?? []), lwVorschlag] })}
            data-lernvideo-zuordnung-vorschlag
          >
            {lwVorschlag.buch}
            {lwVorschlag.unit ? ` › ${lwVorschlag.unit}` : ''}
          </Button>
        </Group>
      )}
      <ZuordnungKarte ziel={v.ziel} liste={v.zuordnungen ?? []} aendern={(zuordnungen) => setze({ zuordnungen })} />
    </Stack>
  )

  // ---------------------------------------------------------------- ② Video
  const stufen = [
    { text: 'Drehbuch', ok: Boolean(v.drehbuch?.length) },
    { text: 'geprüft', ok: Boolean(v.drehbuchFrei) },
    { text: 'vertont', ok: Boolean(v.ton) && !tonVeraltet }
  ]
  const erklaerfilm = v.art === 'erklaerfilm' && (
    <Card withBorder data-lernvideo-drehbuch>
      <Group justify="space-between" mb="sm" wrap="wrap" gap="xs">
        <Group gap={6} data-lernvideo-stufen>
          {stufen.map((s, i) => (
            <Badge
              key={s.text}
              size="lg"
              color={s.ok ? 'teal' : 'gray'}
              variant={s.ok ? 'filled' : 'light'}
              leftSection={s.ok ? <IconCheck size={13} /> : `${i + 1}`}
            >
              {s.text}
            </Badge>
          ))}
        </Group>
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
          onClick={() =>
            void jetztSpeichern().then(
              () => drehbuchErstellen(v, wunsch),
              (e) => notifyError(e, 'Lernvideo nicht gespeichert')
            )
          }
          data-lernvideo-ki
        >
          {v.drehbuch?.length ? (wunsch.trim() ? 'Überarbeiten lassen' : 'Neu erstellen lassen') : 'Drehbuch erstellen lassen'}
        </Button>
      </Group>
      {!v.thema.trim() && (
        <Text size="xs" c="dimmed" mb="sm">
          Zuerst im Schritt „Plan“ ein Thema eingeben.
        </Text>
      )}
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
        {(v.drehbuch ?? []).map((s, i) => {
          const auf = folieOffen(s)
          return (
            <Card key={s.id} withBorder padding="sm" data-lernvideo-szene={i} data-offen={auf || undefined}>
              <Group gap="xs" wrap="nowrap" mb={auf ? 'xs' : 0}>
                <ActionIcon
                  variant="subtle"
                  onClick={() => setFolieAuf((a) => ({ ...a, [s.id]: !auf }))}
                  aria-label={auf ? 'Folie zuklappen' : 'Folie aufklappen'}
                  data-lernvideo-szene-auf
                >
                  {auf ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                </ActionIcon>
                <Badge variant="light">{i + 1}</Badge>
                {s.kapitel && <Badge variant="outline">Kapitel {s.kapitel}</Badge>}
                {auf ? (
                  <TextInput
                    size="xs"
                    style={{ flex: 1 }}
                    value={s.ueberschrift}
                    onChange={(e) => szeneAendern(i, { ueberschrift: e.currentTarget.value })}
                    placeholder="Überschrift"
                  />
                ) : (
                  <Text
                    size="sm"
                    style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                    lineClamp={1}
                    onClick={() => setFolieAuf((a) => ({ ...a, [s.id]: true }))}
                  >
                    <b>{s.ueberschrift || 'Ohne Überschrift'}</b>
                    <Text span size="sm" c="dimmed">
                      {' '}
                      – {s.sprechtext.split('\n')[0]}
                    </Text>
                  </Text>
                )}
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
              {auf && (
                <Grid gap="sm">
                  <Grid.Col span={{ base: 12, sm: 4 }}>
                    <Folie s={s} />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 8 }}>
                    <Stack gap={6}>
                      <Textarea
                        size="xs"
                        label="Stichpunkte (je Zeile einer)"
                        autosize
                        minRows={2}
                        value={s.punkte.join('\n')}
                        onChange={(e) => szeneAendern(i, { punkte: e.currentTarget.value.split('\n') })}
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
                      <NurExperte geaendert={false}>
                        <Group grow align="flex-end">
                          <Select
                            size="xs"
                            label="Folienart"
                            data={Object.entries(ART_NAME).map(([value, label]) => ({ value, label }))}
                            value={s.art}
                            onChange={(a) => a && szeneAendern(i, { art: a as Szene['art'] })}
                            allowDeselect={false}
                          />
                          <TextInput
                            size="xs"
                            label="Hervorheben (durch Komma getrennt)"
                            value={s.hervorheben.join(', ')}
                            onChange={(e) => szeneAendern(i, { hervorheben: e.currentTarget.value.split(',').map((x) => x.trim()) })}
                          />
                        </Group>
                        <Box mt={6}>
                          <ClipKnopf v={v} szene={s} onVideo={vomDienst} speichern={jetztSpeichern} />
                        </Box>
                      </NurExperte>
                    </Stack>
                  </Grid.Col>
                </Grid>
              )}
            </Card>
          )
        })}
        {Boolean(v.drehbuch?.length) && (
          <Group>
            <Button variant="light" leftSection={<IconPlus size={16} />} onClick={szeneNeu}>
              Folie hinzufügen
            </Button>
          </Group>
        )}
      </Stack>

      {Boolean(v.drehbuch?.length) && (
        <Stack gap="sm" mt="md">
          <Checkbox
            label="Drehbuch prüfen ✓ – fachlich richtig und passend für die Lerngruppe"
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
                Vertont wird, sobald das Drehbuch geprüft ist.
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
  )

  const notebookLm = v.herkunft === 'notebooklm' && (
    <Card withBorder data-lernvideo-notebooklm>
      <Title order={4} mb="sm">
        Video mit NotebookLM
      </Title>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
        {[
          {
            nr: 1,
            titel: 'Quellen anlegen',
            text: 'In NotebookLM ein Notizbuch anlegen und die Quellen hochladen (z. B. Arbeitsblatt oder Buchseite als PDF).'
          },
          {
            nr: 2,
            titel: 'Video erstellen',
            text: '„In NotebookLM erstellen“ kopiert den Steuertext; dort im Studio „Video-Übersicht“ › „Anpassen“ mit Strg+V einfügen.'
          },
          {
            nr: 3,
            titel: 'Video holen',
            text: 'Herunterladen – die App holt es aus dem verbundenen Download-Ordner, sonst die Datei unten hineinziehen. Vorher fachlich prüfen.'
          }
        ].map((s) => (
          <Card key={s.nr} withBorder padding="sm" bg="var(--mantine-color-default-hover)">
            <Group gap="xs" mb={4} wrap="nowrap">
              <ThemeIcon radius="xl" size={26} color="teal">
                {s.nr}
              </ThemeIcon>
              <Text fw={700} size="sm">
                {s.titel}
              </Text>
            </Group>
            <Text size="xs" c="dimmed">
              {s.text}
            </Text>
          </Card>
        ))}
      </SimpleGrid>
      <NotebookLmHelfer steuertext={notebookLmText(v)} uebernehmen={dateiWaehlen} />
      <NurExperte geaendert={false}>
        <Textarea mt="sm" label="Steuertext" readOnly autosize minRows={3} maxRows={10} value={notebookLmText(v)} data-lernvideo-steuertext />
      </NurExperte>
    </Card>
  )

  const dateiKarte = v.art === 'datei' && (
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
          Die Lernenden sehen die Teile nacheinander (der nächste startet von selbst) und können zwischen ihnen springen.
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
              <Menu position="bottom-end" withinPortal>
                <Menu.Target>
                  <ActionIcon variant="subtle" aria-label="Mehr zu diesem Teil" disabled={laedtHoch} data-lernvideo-teil-mehr>
                    <IconDots size={16} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  {teile.length > 1 && (
                    <>
                      <Menu.Item
                        leftSection={<IconArrowUp size={14} />}
                        disabled={i === 0}
                        onClick={() => teileAendern((l) => (([l[i - 1], l[i]] = [l[i], l[i - 1]]), l))}
                      >
                        Nach vorn
                      </Menu.Item>
                      <Menu.Item
                        leftSection={<IconArrowDown size={14} />}
                        disabled={i === teile.length - 1}
                        onClick={() => teileAendern((l) => (([l[i + 1], l[i]] = [l[i], l[i + 1]]), l))}
                      >
                        Nach hinten
                      </Menu.Item>
                    </>
                  )}
                  <FileButton onChange={(f) => f && void dateienHochladen([f], i)} accept="video/mp4,video/webm,video/quicktime">
                    {(p) => (
                      <Menu.Item {...p} closeMenuOnClick={false} leftSection={<IconUpload size={14} />}>
                        Andere Datei für diesen Teil
                      </Menu.Item>
                    )}
                  </FileButton>
                  <Menu.Item
                    color="red"
                    leftSection={<IconTrash size={14} />}
                    onClick={() => {
                      if (window.confirm(`Teil ${i + 1}${t.titel ? ` „${t.titel}“` : ''} entfernen? Die Videodatei wird gelöscht.`))
                        teileAendern((l) => l.filter((_, j) => j !== i))
                    }}
                    data-lernvideo-teil-entfernen
                  >
                    Teil entfernen
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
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
                : 'Video hochladen'}
            </Button>
          )}
        </FileButton>
        <Text size="xs" c="dimmed">
          {teile.length ? 'oder weitere Dateien hierher ziehen' : 'oder hierher ziehen · MP4, WebM, MOV bis 500 MB · mehrere Dateien werden Teile'}
        </Text>
      </Group>
    </Card>
  )

  const linkKarte = v.art === 'link' && (
    <Card withBorder>
      <Title order={4} mb="xs">
        {yt ? 'YouTube-Video' : 'Video-Link'}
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
            <TextInput
              label="Plattform"
              value={v.link?.plattform ?? ''}
              onChange={(e) => setze({ link: { url: v.link?.url ?? '', ...v.link, plattform: e.currentTarget.value } })}
              placeholder="z. B. Mediathek"
            />
          )}
        </Group>
        {yt ? (
          <>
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
                Titel und Quelle neu holen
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
              Lernende sehen das Video in den Schul-Apps; YouTube lädt erst nach ihrem Klick (Datenschutzhinweis).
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
  )

  const videoSchritt = (
    <Stack gap="md">
      {erklaerfilm}
      {v.art === 'erklaerfilm' && Boolean(v.drehbuch?.length) && (
        <NurExperte geaendert={v.sprecher ? 'Sprecher-Avatar' : false}>
          <SprecherKarte v={v} tonVeraltet={tonVeraltet} onVideo={vomDienst} speichern={jetztSpeichern} />
        </NurExperte>
      )}
      {notebookLm}
      {dateiKarte}
      {linkKarte}
    </Stack>
  )

  // ---------------------------------------------------------------- ④ Teilen
  const frei = fuerLernendeFrei(v)
  const teilenSchritt = (
    <Stack gap="md">
      <Card withBorder data-lernvideo-freigabe data-lernvideo-freigabe-stand={frei ? 'frei' : 'vorschau'}>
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
            data-lernvideo-freigabe-zurueck
          >
            Nur Vorschau
          </Button>
          <Button
            size="md"
            variant={frei ? 'filled' : 'default'}
            color="teal"
            leftSection={<IconEye size={18} />}
            onClick={() => setze({ freigabe: 'frei' })}
            disabled={!frei && !freigebbar}
            data-lernvideo-freigeben
          >
            Für Lernende frei
          </Button>
        </SimpleGrid>
        <Text size="sm" c="dimmed" mt="xs">
          {frei
            ? 'Lernende können das Video sehen – über Adresse/QR-Code und an den Stellen unten.'
            : freigebbar
            ? 'Nur die Lehrkraft sieht das Video (angemeldet). Lernende sehen „noch nicht freigegeben“.'
            : 'Freigeben geht, sobald es ein Video gibt (Schritt „Video“).'}
        </Text>
        {aufServer() && (
          <Box mt="sm" data-lernvideo-orte>
            <Text size="sm" fw={600}>
              {frei ? 'Hier erscheint es:' : 'Hier erscheint es nach der Freigabe:'}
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
                Nur über Adresse und QR-Code. Eine Lerngruppe zuweisen oder im Schritt „Plan“ eine Grammatikform bzw. ein Lehrplan-Thema zuordnen.
              </Text>
            )}
          </Box>
        )}
        <Box mt="sm">
          <GruppenWahl
            fachId={v.ziel.fachId}
            wert={v.gruppen ?? []}
            aendern={(gruppen) => setze({ gruppen: gruppen.length ? gruppen : undefined })}
            frei={frei}
          />
        </Box>
      </Card>

      <Card withBorder>
        <Title order={4} mb="sm">
          Adresse und QR-Code
        </Title>
        {v.url ? (
          <Group align="flex-start" gap="md">
            <Image src={qrDataUrl(v.url, 40)} w={140} h={140} alt="QR-Code" />
            <Stack gap="xs" style={{ flex: 1, minWidth: 0 }}>
              <Text size="sm" style={{ wordBreak: 'break-all' }} data-lernvideo-url>
                {v.url}
              </Text>
              <Group gap="xs">
                <CopyButton value={v.url}>
                  {({ copied, copy }) => (
                    <Button size="xs" variant="light" leftSection={<IconCopy size={14} />} onClick={copy}>
                      {copied ? 'Kopiert' : 'Adresse kopieren'}
                    </Button>
                  )}
                </CopyButton>
                <Button size="xs" variant="light" component="a" href={v.url} target="_blank" rel="noopener noreferrer">
                  Öffnen
                </Button>
              </Group>
              {stand && (
                <Text size="xs" c="dimmed">
                  {stand.abrufe} Abrufe
                </Text>
              )}
              <Text size="xs" c="dimmed">
                In Arbeitsblätter über den Baustein „Video“ (Adresse einfügen) – mit QR-Code.
              </Text>
            </Stack>
          </Group>
        ) : (
          <Stack gap="xs" align="flex-start">
            <Text size="sm" c="dimmed">
              Lernende öffnen das Video über eine Adresse bzw. einen QR-Code – ohne Anmeldung.
            </Text>
            <Button onClick={() => void adresseHolen()} disabled={!aufServer()} data-lernvideo-adresse>
              Adresse und QR-Code erzeugen
            </Button>
            {!aufServer() && (
              <Text size="xs" c="dimmed">
                Nur über den Schul-Apps-Server.
              </Text>
            )}
          </Stack>
        )}
      </Card>

      {fassungAnlegen && v.stufe === 'standard' && (
        <NurExperte geaendert={false}>
          <Card withBorder>
            <Title order={4} mb={4}>
              Fassungen für Förderung und Forderung
            </Title>
            <Text size="sm" c="dimmed" mb="sm">
              Eigenes Video mit derselben Zielgruppe; beim Erklärfilm schreibt die KI das Drehbuch neu.
            </Text>
            <Group gap="xs">
              <Button
                variant="light"
                color="teal"
                onClick={() => void jetztSpeichern().finally(() => fassungAnlegen('basis'))}
                data-lernvideo-fassung-editor="basis"
              >
                Basis-Fassung erstellen
              </Button>
              <Button
                variant="light"
                color="grape"
                onClick={() => void jetztSpeichern().finally(() => fassungAnlegen('plus'))}
                data-lernvideo-fassung-editor="plus"
              >
                Plus-Fassung erstellen
              </Button>
            </Group>
          </Card>
        </NurExperte>
      )}
    </Stack>
  )

  return (
    <SchrittEditor
      schritte={schritte}
      aktiv={schritt}
      setAktiv={setSchritt}
      titel={v.titel}
      setTitel={(titel) => setze({ titel })}
      titelPlatzhalter="Titel des Lernvideos"
      zurueck={() => void jetztSpeichern().finally(onZurueck)}
      zurueckData="data-lernvideo-zurueck"
      kopfRechts={
        <Group gap="xs">
          {v.stufe !== 'standard' && <Badge color={v.stufe === 'basis' ? 'teal' : 'grape'}>{v.stufe === 'basis' ? 'Basis-Fassung' : 'Plus-Fassung'}</Badge>}
          {v.geloescht && <Badge color="red">Im Papierkorb</Badge>}
          <StatusPunkt frei={frei} />
        </Group>
      }
      seite={schritt === 'video' || schritt === 'teilen' ? vorschauKarte : undefined}
      fertigKnopf={
        <Button onClick={() => void jetztSpeichern().finally(onZurueck)} data-lernvideo-fertig>
          Fertig – zur Übersicht
        </Button>
      }
      data-lernvideo-editor={v.id}
    >
      {schritt === 'plan' && planSchritt}
      {schritt === 'video' && videoSchritt}
      {schritt === 'fragen' && (
        <FragenWerkstatt
          v={v}
          setV={setV}
          stand={stand}
          lernendenAdresse={async () => {
            await jetztSpeichern()
            if (v.url) return v.url
            const url = await window.api.lernvideos.adresse(v.id).catch(() => null)
            if (url) setze({ url })
            return url ?? null
          }}
        />
      )}
      {schritt === 'teilen' && teilenSchritt}
    </SchrittEditor>
  )
}
