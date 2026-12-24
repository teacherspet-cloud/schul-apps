/**
 * Fragen-Werkstatt (12.12.2026, abgestimmt mit der Lehrkraft – ersetzt den Fragenkatalog als Liste mit Fenster):
 *
 *  - Oben das Video bzw. der Ton mit einer Zeitleiste; jede Frage „während“ ist eine Markierung darauf, Vorschläge der KI
 *    gestrichelt. Klick auf die Leiste springt dorthin, „Frage hier einfügen“ nimmt die Abspielzeit.
 *  - Reiter „Fragen“: Ablauf in zeitlicher Reihenfolge (während, dann nach dem Video), Fragen zugeklappt; Aufklappen
 *    springt im Video zur Stelle. Vorschläge der KI stehen im Ablauf mit ✓ / ✕ und „Alle übernehmen“.
 *  - Reiter „Transkript“: Absätze mit klickbaren Zeitmarken, bearbeitbar, je Absatz „Frage zu dieser Stelle“.
 *  - Reiter „Auswertung“: Antworten je Frage, schwierigste zuerst.
 *  - KI: drei Voreinstellungen (Kurz, Ausführlich, Nur danach), Feinheiten unter „Anpassen …“.
 *  - „Als Lernende ansehen“: die Abspielseite im Fenster.
 * Dieselbe Werkstatt dient der Hörtext-App (medium „hoertext“: Ton und Skript mit Zeitmarken kommen vom Editor).
 */
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Card,
  Collapse,
  Group,
  Loader,
  Modal,
  NumberInput,
  Progress,
  Radio,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import {
  IconAdjustments,
  IconBolt,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClockPlay,
  IconEye,
  IconList,
  IconMessageQuestion,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconTrash,
  IconX
} from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  autoTranskript,
  fragePhase,
  szeneZurZeit,
  teileVon,
  transkriptFuer,
  youtubeKennung,
  zeitSekunden,
  zeitText,
  type Kontrollfrage,
  type Lernvideo,
  type TranskriptAuftrag
} from '@shared/lernvideo'
import {
  katalogAnfrage,
  katalogAus,
  katalogQuelle,
  KATALOG_MAX,
  KATALOG_VORLAGEN,
  KATALOG_JE_PHASE,
  anZeilenende,
  type ZeilenZeiten,
  katalogVorlage,
  transkriptAbsaetze,
  type KatalogRoh,
  type KatalogVorlage,
  type KatalogWunsch
} from '@shared/lernvideoFragen'
import { WahlKachel } from '../../shared/components/WahlKachel'
import { aufServer } from '../../shared/plattform'
import { notifyError, notifySuccess } from '../../shared/util'
import { FRAGE_ARTEN, type FrageArt, type NeueFrageArt } from '@shared/hoerFragen'
import { felderFuerArt, felderKurz, FrageFelderEditor } from './FrageFelderEditor'
import { sprachName, zielsprache } from './drehbuch'
import { medienAdresse } from './hochladen'
import { Folie } from './Vorschau'
import { inhaltAbgleichen } from '../../shared/inhaltsAbgleich'

/** Frage samt Lösung als Text für den Inhaltsabgleich */
function frageAlsText(f: Kontrollfrage): string {
  return [
    `Frage: ${f.frage}`,
    f.optionen.length ? `Optionen: ${f.optionen.map((o, i) => `${o}${i === f.richtig ? ' (RICHTIG)' : ' (falsch)'}`).join(' | ')}` : '',
    f.aussagen?.length ? `Aussagen: ${f.aussagen.map((a) => `${a.text} (${String(a.loesung ?? '')})`).join(' | ')}` : '',
    f.eintraege?.length ? `Zuordnung: ${f.eintraege.join(' | ')} → ${(f.ziele ?? []).join(' | ')}` : '',
    f.luecken?.length ? `Lücken: ${f.luecken.map((l) => `${l.vor} [${l.antworten.join('/')}] ${l.nach}`).join(' | ')}` : '',
    f.schritte?.length ? `Richtige Reihenfolge: ${f.schritte.join(' → ')}` : '',
    f.erklaerung ? `Lösung/Erklärung: ${f.erklaerung}` : '',
    f.zeit !== undefined ? `Zeitmarke: ${zeitText(f.zeit)}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}

const neueId = (): string => Math.random().toString(36).slice(2, 10)

export interface FragenStand {
  fragen: Record<string, { antworten: number; richtig: number; konten: number }>
}

interface Steuer {
  springe: (t: number, teil?: number) => void
}

/** Wo eine Frage „während“ auf der Zeitleiste steht (Erklärfilm: Ende der Folie; ohne Ton: Folien als Einheiten) */
function frageZeit(v: Lernvideo, f: Kontrollfrage): number | null {
  if (fragePhase(v, f) === 'nach') return null
  if (v.art === 'erklaerfilm') {
    if (!v.ton) return f.nachSzene + 1
    return v.ton.zeitmarken[f.nachSzene + 1] ?? v.ton.sekunden
  }
  return f.zeit ?? 0
}

// ---------------------------------------------------------------- Abspieler

function MedienSpieler({
  v,
  ton,
  teil,
  setTeil,
  onZeit,
  onDauer,
  steuer
}: {
  v: Lernvideo
  /** Hörtext: Ton als Adresse (data:/blob:) */
  ton?: string | null
  teil: number
  setTeil: (t: number) => void
  onZeit: (t: number) => void
  onDauer: (d: number) => void
  steuer: React.MutableRefObject<Steuer | null>
}): React.JSX.Element {
  const media = useRef<HTMLMediaElement | null>(null)
  const warte = useRef<number | null>(null)
  const [quelle, setQuelle] = useState<string | null>(null)
  const [laedt, setLaedt] = useState(false)
  const [szene, setSzene] = useState(0)
  const teile = teileVon(v)
  const t0 = teile[Math.min(teil, Math.max(0, teile.length - 1))]
  const film = v.art === 'erklaerfilm'
  const d = v.drehbuch ?? []
  const yt = v.art === 'link' ? youtubeKennung(v.link?.url) : null
  const [ytAn, setYtAn] = useState(false)
  const rahmen = useRef<HTMLIFrameElement>(null)

  // Quelle laden
  useEffect(() => {
    let weg = false
    let blob: string | null = null
    setQuelle(null)
    if (ton !== undefined) {
      setQuelle(ton)
    } else if (film && v.ton) {
      setLaedt(true)
      void window.api.audio
        .read(v.ton.fileName)
        .then((x) => !weg && setQuelle(x))
        .finally(() => !weg && setLaedt(false))
    } else if (v.art === 'datei' && t0) {
      const direkt = medienAdresse(t0.fileName)
      if (direkt) setQuelle(`${direkt}?v=${t0.bytes}`)
      else {
        setLaedt(true)
        void window.api.lernvideos
          .dateiLesen(t0.fileName)
          .then((x) => {
            if (weg || !x) return
            blob = URL.createObjectURL(new Blob([x as BlobPart], { type: t0.mime }))
            setQuelle(blob)
          })
          .finally(() => !weg && setLaedt(false))
      }
    }
    return () => {
      weg = true
      if (blob) URL.revokeObjectURL(blob)
    }
  }, [ton, film, v.ton?.fileName, v.ton?.sekunden, v.art, t0?.fileName, t0?.bytes])

  // Erklärfilm ohne Ton: Folien als Zeiteinheiten
  useEffect(() => {
    if (film && !v.ton) {
      onDauer(Math.max(1, d.length))
      onZeit(szene + 0.5)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film, v.ton, d.length, szene])

  // YouTube: Zeit und Länge per postMessage (wie die Abspielseite), ohne fremdes Skript
  useEffect(() => {
    if (!yt || !ytAn) return
    const an = (e: MessageEvent): void => {
      if (e.origin !== 'https://www.youtube-nocookie.com') return
      let m: { info?: { currentTime?: number; duration?: number } } | null = null
      try {
        m = JSON.parse(String(e.data))
      } catch {
        return
      }
      if (typeof m?.info?.currentTime === 'number') onZeit(m.info.currentTime)
      if (typeof m?.info?.duration === 'number' && m.info.duration > 0) onDauer(m.info.duration)
    }
    window.addEventListener('message', an)
    return () => window.removeEventListener('message', an)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yt, ytAn])
  const ytSende = (o: unknown): void => {
    try {
      rahmen.current?.contentWindow?.postMessage(JSON.stringify(o), 'https://www.youtube-nocookie.com')
    } catch {
      /* Rahmen noch nicht bereit */
    }
  }

  steuer.current = {
    springe: (t, teilNr) => {
      if (yt) {
        if (ytAn) ytSende({ event: 'command', func: 'seekTo', args: [t, true] })
        return
      }
      if (film && !v.ton) {
        setSzene(Math.max(0, Math.min(d.length - 1, Math.floor(t))))
        return
      }
      if (teilNr !== undefined && teilNr !== teil && teile.length > 1) {
        warte.current = t
        setTeil(teilNr)
        return
      }
      if (media.current) media.current.currentTime = t
      onZeit(t)
    }
  }

  const ereignisse = {
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const t = e.currentTarget.currentTime
      onZeit(t)
      if (film && v.ton) setSzene(szeneZurZeit(v.ton.zeitmarken, t))
    },
    onSeeked: (e: React.SyntheticEvent<HTMLMediaElement>) => onZeit(e.currentTarget.currentTime),
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const el = e.currentTarget
      if (Number.isFinite(el.duration) && el.duration > 0) onDauer(el.duration)
      if (warte.current !== null) {
        el.currentTime = warte.current
        warte.current = null
      }
    }
  }

  if (laedt) return <Loader size="sm" />
  if (ton !== undefined)
    return ton ? (
      <audio ref={(el) => void (media.current = el)} src={ton} controls style={{ width: '100%' }} data-werkstatt-ton {...ereignisse} />
    ) : (
      <Text size="sm" c="dimmed">
        Noch keine Aufnahme – die Zeitleiste folgt nach dem Vertonen; Fragen lassen sich trotzdem anlegen.
      </Text>
    )
  if (film)
    return (
      <Stack gap="xs" align="center">
        <Box w="100%" maw={560}>
          <Folie s={d[szene]} />
        </Box>
        {quelle ? (
          <audio ref={(el) => void (media.current = el)} src={quelle} controls style={{ width: '100%' }} data-werkstatt-ton {...ereignisse} />
        ) : (
          <Group gap={4}>
            {d.map((s, i) => (
              <Badge key={s.id} variant={i === szene ? 'filled' : 'light'} style={{ cursor: 'pointer' }} onClick={() => setSzene(i)}>
                {i + 1}
              </Badge>
            ))}
            <Text size="xs" c="dimmed">
              Noch nicht vertont – Folien zum Durchblättern.
            </Text>
          </Group>
        )}
      </Stack>
    )
  if (v.art === 'datei')
    return (
      <Stack gap="xs">
        {teile.length > 1 && (
          <Group gap={6}>
            {teile.map((x, i) => (
              <Button key={x.id} size="compact-sm" radius="xl" variant={i === teil ? 'filled' : 'light'} onClick={() => setTeil(i)}>
                {i + 1}. {x.titel.trim() || `Teil ${i + 1}`}
              </Button>
            ))}
          </Group>
        )}
        {quelle ? (
          <video
            ref={(el) => void (media.current = el)}
            src={quelle}
            controls
            playsInline
            style={{ width: '100%', maxHeight: 420, borderRadius: 12, background: '#000' }}
            data-werkstatt-video
            {...ereignisse}
          />
        ) : (
          <Text c="dimmed">Noch keine Videodatei.</Text>
        )}
      </Stack>
    )
  if (yt) {
    if (!ytAn)
      return (
        <Card withBorder padding="md" style={{ minHeight: 150, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <Stack gap="xs" align="center" maw={420}>
            <Text fw={600}>Video von YouTube</Text>
            <Text size="sm" c="dimmed">
              Beim Laden baut das Gerät eine Verbindung zu YouTube (Google) auf – erst nach diesem Klick.
            </Text>
            <Button onClick={() => setYtAn(true)} data-werkstatt-yt-laden>
              Video laden
            </Button>
          </Stack>
        </Card>
      )
    const s = zeitSekunden(v.link?.start)
    const e = zeitSekunden(v.link?.ende)
    const src = `https://www.youtube-nocookie.com/embed/${yt}?enablejsapi=1&rel=0&playsinline=1&origin=${encodeURIComponent(location.origin)}${
      s ? `&start=${s}` : ''
    }${e ? `&end=${e}` : ''}`
    return (
      <iframe
        ref={rahmen}
        src={src}
        title="Video"
        style={{ width: '100%', aspectRatio: '16 / 9', maxHeight: 420, border: 0, borderRadius: 12 }}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => {
          ytSende({ event: 'listening', id: 1, channel: 'widget' })
          setTimeout(() => ytSende({ event: 'listening', id: 1, channel: 'widget' }), 800)
        }}
      />
    )
  }
  return (
    <Text size="sm" c="dimmed">
      Externes Video ({v.link?.url || 'ohne Adresse'}) – hier ohne Player. Zeitmarken lassen sich von Hand eintragen (m:ss).
    </Text>
  )
}

// ---------------------------------------------------------------- Zeitleiste

interface Marke {
  id: string
  t: number
  titel: string
  vorschlag?: boolean
}

function Zeitleiste({
  dauer,
  zeit,
  marken,
  folien,
  einheit,
  onSpringe,
  onMarke
}: {
  dauer: number
  zeit: number
  marken: Marke[]
  folien?: number[]
  einheit: 'zeit' | 'folie'
  onSpringe: (t: number) => void
  onMarke: (id: string) => void
}): React.JSX.Element {
  const pos = (t: number): string => `${Math.max(0, Math.min(100, (t / Math.max(dauer, 0.001)) * 100))}%`
  return (
    <Box data-zeitleiste>
      <Box
        pos="relative"
        h={30}
        style={{ cursor: 'pointer' }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          onSpringe(((e.clientX - r.left) / r.width) * dauer)
        }}
      >
        <Box pos="absolute" left={0} right={0} top={13} h={4} style={{ borderRadius: 2, background: 'var(--mantine-color-default-border)' }} />
        <Box pos="absolute" left={0} top={13} h={4} w={pos(zeit)} style={{ borderRadius: 2, background: 'var(--mantine-color-blue-6)' }} />
        {(folien ?? []).map((t, i) => (
          <Box key={i} pos="absolute" top={9} h={12} w={1} left={pos(t)} style={{ background: 'var(--mantine-color-dimmed)', opacity: 0.6 }} />
        ))}
        {marken.map((m) => (
          <Tooltip key={m.id} label={`${einheit === 'folie' ? `nach Folie ${Math.round(m.t)}` : zeitText(m.t)} · ${m.titel || 'Frage'}`} withArrow>
            <Box
              pos="absolute"
              top={7}
              left={pos(m.t)}
              w={16}
              h={16}
              onClick={(e) => {
                e.stopPropagation()
                onMarke(m.id)
              }}
              data-zeitleiste-marke={m.id}
              data-vorschlag={m.vorschlag || undefined}
              style={{
                transform: 'translateX(-50%) rotate(45deg)',
                borderRadius: 3,
                background: m.vorschlag ? 'transparent' : 'var(--mantine-color-orange-6)',
                border: m.vorschlag ? '2px dashed var(--mantine-color-orange-5)' : '2px solid var(--mantine-color-body)',
                cursor: 'pointer'
              }}
            />
          </Tooltip>
        ))}
        <Box pos="absolute" top={3} h={24} w={2} left={pos(zeit)} style={{ background: 'var(--mantine-color-blue-4)', transform: 'translateX(-1px)' }} />
      </Box>
      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {einheit === 'folie' ? 'Folie 1' : '0:00'}
        </Text>
        <Text size="xs" c="dimmed">
          {einheit === 'folie' ? `Folie ${Math.round(dauer)}` : zeitText(dauer)}
        </Text>
      </Group>
    </Box>
  )
}

// ---------------------------------------------------------------- Transkript von selbst (Lernvideo)

/**
 * Stand des automatischen Transkripts (12.12.2026): Der Editor speichert ohne die Antwort zu übernehmen – deshalb fragt die
 * Werkstatt selbst nach, solange es läuft bzw. bis der neue Inhalt angekommen ist.
 */
function useAutoTranskript(v: Lernvideo, aktiv: boolean): [TranskriptAuftrag | undefined, () => void] {
  const fuer = aktiv && v.art !== 'erklaerfilm' ? transkriptFuer(v) : ''
  const [a, setA] = useState<TranskriptAuftrag | undefined>(v.transkriptAuto)
  const [runde, setRunde] = useState(0)
  useEffect(() => {
    if (!fuer) return
    let weg = false
    let t: ReturnType<typeof setTimeout> | undefined
    let versuche = 0
    const abfragen = (): void => {
      void window.api.lernvideos.holen(v.id).then(
        (x) => {
          if (weg) return
          const n = x?.transkriptAuto
          setA(n)
          versuche++
          if (n?.status === 'laeuft' ? versuche < 400 : n?.fuer !== fuer && versuche < 5) t = setTimeout(abfragen, 4000)
        },
        () => undefined
      )
    }
    t = setTimeout(abfragen, 1500)
    return () => {
      weg = true
      clearTimeout(t)
    }
  }, [fuer, runde, v.id])
  const neuHolen = (): void => {
    void window.api.lernvideos.transkript(v.id).then(
      (x) => {
        setA(x.transkriptAuto)
        setRunde((r) => r + 1)
      },
      (e) => notifyError(e, 'Transkript nicht geholt')
    )
  }
  return [a && a.fuer === fuer ? a : undefined, neuHolen]
}

const QUELLE: Record<NonNullable<TranskriptAuftrag['quelle']>, string> = {
  skript: 'das Skript des Hörtexts mit den Zeitmarken der Aufnahme',
  untertitel: 'aus den Untertiteln',
  'auto-untertitel': 'aus automatisch erzeugten Untertiteln – können Fehler enthalten',
  ki: 'Inhaltsprotokoll von Gemini (nah am Wortlaut, mit Bildinhalt)'
}

// ---------------------------------------------------------------- Werkstatt

interface Absatz {
  teil: number
  t?: number
  text: string
  folie?: number
}

export function FragenWerkstatt({
  v,
  setV,
  stand,
  medium = 'video',
  quelleText,
  ton,
  lernendenAdresse,
  textBearbeiten,
  zeilenZeiten
}: {
  v: Lernvideo
  setV: (f: (alt: Lernvideo) => Lernvideo) => void
  stand: FragenStand | null
  medium?: 'video' | 'hoertext'
  /** Hörtext: Skript mit Zeitmarken („[m:ss] Name: Text“) */
  quelleText?: string
  /** Hörtext: Ton (data:/blob:), null = noch keine Aufnahme */
  ton?: string | null
  /** Adresse der Abspielseite (legt sie bei Bedarf an) – für „Als Lernende ansehen“ */
  lernendenAdresse?: () => Promise<string | null>
  /** Wo Skript bzw. Drehbuch bearbeitet wird (Hinweis im Reiter „Transkript“) */
  textBearbeiten?: string
  /** Hörtext: gemessene Zeilenanfänge und Dauer – Fragen halten genau am Ende der Zeile mit der Antwort */
  zeilenZeiten?: ZeilenZeiten
}): React.JSX.Element {
  const hoer = medium === 'hoertext'
  const film = v.art === 'erklaerfilm'
  const ohneTon = film && !v.ton
  const zeitArt = !film
  const nomen = hoer ? 'Hören' : 'Video'
  const [auto, neuHolen] = useAutoTranskript(v, !hoer)
  const vMitAuto: Lernvideo = useMemo(() => (auto ? { ...v, transkriptAuto: auto } : v), [v, auto])
  const steuer = useRef<Steuer | null>(null)
  const [zeit, setZeit] = useState(0)
  const [dauer, setDauer] = useState(film && v.ton ? v.ton.sekunden : 0)
  const [teil, setTeil] = useState(0)
  const [reiter, setReiter] = useState<string | null>('fragen')
  const [auf, setAuf] = useState<string | null>(null)
  const [vorschlaege, setVorschlaege] = useState<Kontrollfrage[]>([])
  const [kiAuf, setKiAuf] = useState(false)
  const [anpassen, setAnpassen] = useState(false)
  const [laeuft, setLaeuft] = useState(false)
  const sprache = zielsprache(v.ziel.fachId)
  const [wunsch, setWunsch] = useState<KatalogWunsch>({
    ...KATALOG_VORLAGEN.ausfuehrlich.wunsch,
    sprache: v.sprache === 'ziel' && sprache ? 'ziel' : 'de',
    hinweis: ''
  })
  const [entwurf, setEntwurf] = useState<string | null>(null)
  const [vorschau, setVorschau] = useState<string | null>(null)
  const setze = (p: Partial<Lernvideo>): void => setV((alt) => ({ ...alt, ...p }))
  const aendern = (id: string, p: Partial<Kontrollfrage>): void =>
    setV((alt) => ({ ...alt, fragen: alt.fragen.map((f) => (f.id === id ? { ...f, ...p } : f)) }))

  // ---------- Quelle für Transkript und KI
  const autoText = hoer ? '' : autoTranskript(vMitAuto)
  const eigenesText = (v.transkript ?? '').trim()
  const quelle = useMemo(() => katalogQuelle(hoer ? { ...v, transkript: quelleText ?? '' } : vMitAuto), [hoer, v, vMitAuto, quelleText])
  const nurNach = !quelle.folien && !quelle.mitZeit
  const absaetze: Absatz[] = useMemo(() => {
    if (film)
      return (v.drehbuch ?? []).map((s, i) => ({
        teil: 0,
        t: v.ton ? v.ton.zeitmarken[i] ?? 0 : i,
        text: `${s.ueberschrift}: ${s.sprechtext}`,
        folie: i
      }))
    return transkriptAbsaetze(hoer ? quelleText ?? '' : eigenesText || autoText)
  }, [film, v.drehbuch, v.ton, hoer, quelleText, eigenesText, autoText])

  // ---------- Fragen anlegen
  const szeneJetzt = (): number =>
    Math.max(0, Math.min((v.drehbuch?.length ?? 1) - 1, ohneTon ? Math.floor(zeit) : szeneZurZeit(v.ton?.zeitmarken ?? [0], zeit)))
  const anlegen = (p: Partial<Kontrollfrage>, phase: 'waehrend' | 'nach' = 'waehrend'): void => {
    const f: Kontrollfrage = {
      id: neueId(),
      nachSzene: film ? szeneJetzt() : 0,
      frage: '',
      optionen: phase === 'nach' ? [] : ['', '', ''],
      richtig: phase === 'nach' ? -1 : 0,
      ...(phase === 'nach' ? { phase: 'nach' as const, art: 'offen' as const } : zeitArt ? { zeit: Math.round(zeit), ...(teil ? { teil } : {}) } : {}),
      ...p
    }
    setV((alt) => ({ ...alt, fragen: [...alt.fragen, f].slice(0, KATALOG_MAX), fragenAn: true }))
    setReiter('fragen')
    setAuf(f.id)
  }
  const springeZu = (f: Kontrollfrage): void => {
    const t = frageZeit(v, f)
    if (t === null) return
    steuer.current?.springe(film ? (ohneTon ? f.nachSzene : v.ton?.zeitmarken[f.nachSzene] ?? 0) : Math.max(0, t - 3), f.teil ?? 0)
  }

  // ---------- KI
  const vorschlagen = async (w: KatalogWunsch): Promise<void> => {
    setLaeuft(true)
    try {
      const x = hoer ? { ...v, transkript: quelleText ?? '' } : vMitAuto
      const roh = await window.api.ai.structured<KatalogRoh>(katalogAnfrage(x, nurNach ? { ...w, phase: 'nach' } : w, sprache, medium))
      let aus = katalogAus(roh, x, w, zeilenZeiten)
      if (!aus.length) throw new Error('Die KI hat keine brauchbaren Fragen geliefert – bitte erneut versuchen (ggf. mit Transkript).')
      /*
       * Inhaltsabgleich (24.12.2026, abgestimmt; shared/inhaltsAbgleich.ts): eine zweite KI-Anfrage prüft jede Aussage der
       * Fragen und Lösungen gegen Transkript bzw. Drehbuch; was nicht belegt ist, widerspricht oder falsch geordnet ist,
       * fällt aus den Vorschlägen – mit Grund in der Meldung.
       */
      const grundlage = katalogQuelle(x).text
      if (grundlage.trim()) {
        const befunde = await inhaltAbgleichen(
          {
            grundlage,
            grundlageName: quelle.folien ? 'Drehbuch' : 'Transkript',
            medium: hoer ? 'einem Hörtext' : 'einem Video',
            eintraege: aus.map((f) => ({ id: f.id, art: f.art ?? 'mc', text: frageAlsText(f) }))
          },
          window.api.ai.structured as never
        ).catch(() => [])
        if (befunde.length) {
          const weg = new Set(befunde.map((b) => b.id))
          const behalten = aus.filter((f) => !weg.has(f.id))
          if (behalten.length) {
            aus = behalten
            notifyError(
              new Error(befunde.map((b) => b.text).join(' · ')),
              `${weg.size} Frage(n) passten nicht zum ${quelle.folien ? 'Drehbuch' : 'Transkript'} und wurden verworfen`
            )
          }
        }
      }
      setVorschlaege(aus)
      setKiAuf(false)
      setReiter('fragen')
    } catch (e) {
      notifyError(e, 'Keine Vorschläge')
    } finally {
      setLaeuft(false)
    }
  }
  // Anzahl, die mit den Einstellungen unter „Anpassen …“ tatsächlich angefragt wird (0 je Phase erlaubt)
  const gesamtAnzahl = (!nurNach && wunsch.phase !== 'nach' ? wunsch.waehrend : 0) + (nurNach || wunsch.phase !== 'waehrend' ? wunsch.nach : 0)
  // Länge für die Voreinstellungen: Spieler, Videodateien, Aufnahme, sonst letzte Zeitmarke des Transkripts, sonst Ziel
  const letzteMarke = absaetze.reduce((m, a) => Math.max(m, a.t ?? 0), 0)
  const laenge =
    dauer || teileVon(v).reduce((s, t) => s + (t.sekunden || 0), 0) || v.ton?.sekunden || (letzteMarke ? letzteMarke + 10 : 0) || v.zielSekunden || 0
  // Fragen, die am Anfang einer Zeile halten (Fehlerbild bis 0.4.424)
  const verschiebbar = useMemo(
    () => (hoer && zeilenZeiten ? anZeilenende(v.fragen, transkriptAbsaetze(quelleText ?? ''), zeilenZeiten).geaendert : 0),
    [hoer, zeilenZeiten, v.fragen, quelleText]
  )
  const vorlage = (k: KatalogVorlage): void => {
    const w = { ...wunsch, ...katalogVorlage(k, laenge).wunsch }
    setWunsch(w)
    void vorschlagen(w)
  }
  const annehmen = (ids: string[] | 'alle', ersetzen = false): void => {
    const neu = vorschlaege.filter((f) => ids === 'alle' || ids.includes(f.id))
    setV((alt) => ({ ...alt, fragen: [...(ersetzen ? [] : alt.fragen), ...neu].slice(0, KATALOG_MAX), fragenAn: true }))
    setVorschlaege((alt) => alt.filter((f) => !neu.includes(f)))
    if (ids === 'alle') notifySuccess(`${neu.length} ${neu.length === 1 ? 'Frage' : 'Fragen'} übernommen`)
  }

  // ---------- Ablauf
  type Eintrag = { f: Kontrollfrage; vorschlag: boolean }
  const eintraege: Eintrag[] = [...v.fragen.map((f) => ({ f, vorschlag: false })), ...vorschlaege.map((f) => ({ f, vorschlag: true }))]
  const waehrend = eintraege
    .filter((e) => fragePhase(v, e.f) === 'waehrend')
    .sort((a, b) => (a.f.teil ?? 0) - (b.f.teil ?? 0) || (frageZeit(v, a.f) ?? 0) - (frageZeit(v, b.f) ?? 0))
  const danach = eintraege.filter((e) => fragePhase(v, e.f) === 'nach')
  const nummer = new Map([...waehrend, ...danach].filter((e) => !e.vorschlag).map((e, i) => [e.f.id, i + 1]))
  const teile = teileVon(v)
  const marken: Marke[] = waehrend
    .filter((e) => (e.f.teil ?? 0) === teil)
    .map((e) => ({ id: e.f.id, t: frageZeit(v, e.f) ?? 0, titel: e.f.frage, vorschlag: e.vorschlag }))
  const folien = film && v.ton ? v.ton.zeitmarken.slice(1) : ohneTon ? (v.drehbuch ?? []).map((_, i) => i).slice(1) : undefined
  // Länge noch unbekannt (YouTube vor dem Laden, Link ohne Player): aus Transkript und Fragen geschätzt
  const geschaetzt = Math.max(0, ...absaetze.map((a) => (a.teil === teil ? a.t ?? 0 : 0)), ...marken.map((m) => m.t)) + 10
  const leiste = dauer > 0 ? dauer : geschaetzt > 10 ? geschaetzt : 0
  const mitLeiste = leiste > 0
  const kiZeigen = kiAuf || (!v.fragen.length && !vorschlaege.length)

  const ortText = (f: Kontrollfrage): string => {
    if (fragePhase(v, f) === 'nach') return 'danach'
    if (film) return `nach Folie ${f.nachSzene + 1}`
    return `${teile.length > 1 ? `T${(f.teil ?? 0) + 1} · ` : ''}${zeitText(f.zeit ?? 0)}`
  }

  const zeile = ({ f, vorschlag }: Eintrag): React.ReactNode => {
    const offen = auf === f.id && !vorschlag
    const st = stand?.fragen[f.id]
    const quote = st && st.antworten && f.art !== 'offen' ? st.richtig / st.antworten : null
    return (
      <Card
        key={f.id}
        withBorder
        padding={0}
        style={vorschlag ? { borderStyle: 'dashed', borderColor: 'var(--mantine-color-orange-5)' } : undefined}
        data-lernvideo-frage={vorschlag ? undefined : nummer.get(f.id)}
        data-katalog-vorschlag={vorschlag || undefined}
      >
        <Group gap="sm" wrap="nowrap" px="sm" py={8}>
          <UnstyledButton
            style={{ flex: 1, minWidth: 0 }}
            onClick={() => {
              if (vorschlag) return springeZu(f)
              setAuf(offen ? null : f.id)
              if (!offen) springeZu(f)
            }}
            data-frage-zeile={f.id}
          >
            <Group gap="sm" wrap="nowrap">
              <Badge variant={vorschlag ? 'outline' : 'light'} color={fragePhase(v, f) === 'nach' ? 'grape' : 'orange'} miw={72} style={{ flex: 'none' }}>
                {ortText(f)}
              </Badge>
              <Text size="sm" lineClamp={offen ? undefined : 1} style={{ flex: 1, minWidth: 0 }} c={f.frage.trim() ? undefined : 'dimmed'}>
                {vorschlag ? '' : `${nummer.get(f.id)}. `}
                {f.frage.trim() || 'Neue Frage – Text eingeben'}
              </Text>
              <Badge size="xs" variant="outline" color="gray" visibleFrom="xs" style={{ flex: 'none' }}>
                {FRAGE_ARTEN.find((a) => a.art === (f.art ?? 'mc'))?.kurz ?? 'Auswahl'}
              </Badge>
              {quote !== null && (
                <Tooltip label={`${st!.richtig} von ${st!.antworten} richtig`}>
                  <Badge size="xs" variant="light" color={quote >= 0.7 ? 'teal' : quote >= 0.4 ? 'yellow' : 'red'} style={{ flex: 'none' }}>
                    {Math.round(quote * 100)} %
                  </Badge>
                </Tooltip>
              )}
              {!vorschlag && (offen ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />)}
            </Group>
          </UnstyledButton>
          {vorschlag && (
            <Group gap={4} wrap="nowrap">
              <Tooltip label="Übernehmen">
                <ActionIcon color="teal" variant="light" onClick={() => annehmen([f.id])} aria-label="Vorschlag übernehmen" data-vorschlag-ja>
                  <IconCheck size={16} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label="Verwerfen">
                <ActionIcon
                  color="gray"
                  variant="subtle"
                  onClick={() => setVorschlaege((alt) => alt.filter((x) => x.id !== f.id))}
                  aria-label="Vorschlag verwerfen"
                  data-vorschlag-nein
                >
                  <IconX size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>
          )}
        </Group>
        {vorschlag && f.art !== 'offen' && (
          <Text size="xs" c="dimmed" px="sm" pb={8} mt={-4}>
            {felderKurz(f) || f.optionen.map((o, k) => (k === f.richtig ? `✓ ${o}` : o)).join(' · ')}
          </Text>
        )}
        {vorschlag && f.art === 'offen' && f.erklaerung && (
          <Text size="xs" c="dimmed" px="sm" pb={8} mt={-4}>
            Erwartung: {f.erklaerung}
          </Text>
        )}
        <Collapse expanded={offen}>{offen && frageBearbeiten(f)}</Collapse>
      </Card>
    )
  }

  const frageBearbeiten = (f: Kontrollfrage): React.JSX.Element => {
    const phase = fragePhase(v, f)
    const offen = f.art === 'offen'
    const neueArt = f.art === 'rf' || f.art === 'zuordnen' || f.art === 'luecke' || f.art === 'reihe'
    const st = stand?.fragen[f.id]
    return (
      <Stack gap={6} px="sm" pb="sm" pt={4} style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
        <Group gap="xs" wrap="wrap" align="flex-end">
          <SegmentedControl
            size="xs"
            value={phase}
            onChange={(p) =>
              aendern(
                f.id,
                p === 'nach'
                  ? { phase: 'nach', zeit: undefined }
                  : { phase: undefined, ...(zeitArt ? { zeit: f.zeit ?? Math.round(zeit), ...(teil ? { teil } : {}) } : { nachSzene: szeneJetzt() }) }
              )
            }
            data={[
              { value: 'waehrend', label: `Während` },
              { value: 'nach', label: 'Danach' }
            ]}
            data-frage-phase
          />
          {hoer ? (
            // Hörtexte (16.12.2026): weitere Formate
            <Select
              size="xs"
              w={200}
              value={f.art ?? 'mc'}
              data={FRAGE_ARTEN.map((a) => ({ value: a.art, label: a.name }))}
              onChange={(a) => a && aendern(f.id, felderFuerArt(a as FrageArt, f))}
              allowDeselect={false}
              aria-label="Art der Frage"
              data-frage-art
            />
          ) : (
            <SegmentedControl
              size="xs"
              value={offen ? 'offen' : 'mc'}
              onChange={(a) =>
                aendern(
                  f.id,
                  a === 'offen'
                    ? { art: 'offen', optionen: [], richtig: -1 }
                    : { art: undefined, optionen: f.optionen.length ? f.optionen : ['', '', ''], richtig: 0 }
                )
              }
              data={[
                { value: 'mc', label: 'Auswahl' },
                { value: 'offen', label: 'Offen' }
              ]}
              data-frage-art
            />
          )}
          {phase === 'waehrend' && film && (
            <Select
              size="xs"
              w={130}
              data={(v.drehbuch ?? []).map((_, k) => ({ value: String(k), label: `nach Folie ${k + 1}` }))}
              value={String(f.nachSzene)}
              onChange={(x) => x && aendern(f.id, { nachSzene: Number(x) })}
              allowDeselect={false}
              aria-label="Nach Folie"
            />
          )}
          {phase === 'waehrend' && zeitArt && (
            <>
              {teile.length > 1 && (
                <Select
                  size="xs"
                  w={110}
                  data={teile.map((_, k) => ({ value: String(k), label: `Teil ${k + 1}` }))}
                  value={String(f.teil ?? 0)}
                  onChange={(x) => x && aendern(f.id, { teil: Number(x) || undefined })}
                  allowDeselect={false}
                  aria-label="Teil"
                />
              )}
              <ZeitFeld key={`${f.id}-${f.zeit}`} wert={f.zeit} setzen={(z) => aendern(f.id, { zeit: z })} />
            </>
          )}
          {phase === 'waehrend' && mitLeiste && (
            <Button
              size="compact-xs"
              variant="subtle"
              leftSection={<IconClockPlay size={14} />}
              onClick={() => aendern(f.id, zeitArt ? { zeit: Math.round(zeit), teil: teil || undefined } : { nachSzene: szeneJetzt() })}
              data-frage-jetzt
            >
              {zeitArt ? `auf ${zeitText(zeit)} setzen` : `nach Folie ${szeneJetzt() + 1}`}
            </Button>
          )}
          <ActionIcon
            ml="auto"
            variant="subtle"
            color="red"
            onClick={() => {
              setAuf(null)
              setze({ fragen: v.fragen.filter((x) => x.id !== f.id) })
            }}
            aria-label="Frage entfernen"
          >
            <IconTrash size={16} />
          </ActionIcon>
        </Group>
        <Textarea
          size="xs"
          autosize
          minRows={1}
          label={offen ? 'Aufgabe' : neueArt ? 'Arbeitsanweisung' : 'Frage'}
          value={f.frage}
          onChange={(e) => aendern(f.id, { frage: e.currentTarget.value })}
          data-frage-text
        />
        {neueArt && <FrageFelderEditor f={f} aendern={(p) => aendern(f.id, p)} />}
        {!offen && !neueArt && (
          <Radio.Group value={String(f.richtig)} onChange={(x) => aendern(f.id, { richtig: Number(x) })} label="Antworten (Punkt = richtig)">
            <Stack gap={4} mt={4}>
              {f.optionen.map((o, k) => (
                <Group key={k} gap="xs" wrap="nowrap">
                  <Radio value={String(k)} aria-label="richtige Antwort" />
                  <TextInput
                    size="xs"
                    style={{ flex: 1 }}
                    value={o}
                    onChange={(e) => aendern(f.id, { optionen: f.optionen.map((x, j) => (j === k ? e.currentTarget.value : x)) })}
                    placeholder={`Antwort ${k + 1}`}
                  />
                  {f.optionen.length > 2 && (
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="gray"
                      aria-label="Antwort entfernen"
                      onClick={() =>
                        aendern(f.id, {
                          optionen: f.optionen.filter((_, j) => j !== k),
                          richtig: f.richtig === k ? 0 : f.richtig > k ? f.richtig - 1 : f.richtig
                        })
                      }
                    >
                      <IconX size={14} />
                    </ActionIcon>
                  )}
                </Group>
              ))}
              {f.optionen.length < 5 && (
                <Button
                  size="compact-xs"
                  variant="subtle"
                  leftSection={<IconPlus size={12} />}
                  w="fit-content"
                  onClick={() => aendern(f.id, { optionen: [...f.optionen, ''] })}
                >
                  Antwort
                </Button>
              )}
            </Stack>
          </Radio.Group>
        )}
        <TextInput
          size="xs"
          label={offen ? 'Erwartung (sehen die Lernenden nach ihrer Antwort)' : 'Erklärung nach der Antwort'}
          value={f.erklaerung ?? ''}
          onChange={(e) => aendern(f.id, { erklaerung: e.currentTarget.value })}
        />
        {st && (
          <Text size="xs" c="dimmed">
            {offen ? `${st.antworten}-mal bearbeitet` : `${st.antworten} Antworten, davon ${st.richtig} richtig`}
            {st.konten ? ` · ${st.konten} Lernende mit Konto` : ''}
          </Text>
        )}
      </Stack>
    )
  }

  // ---------- KI-Karte
  const quelleBeschreibung = hoer
    ? 'Quelle: das Skript mit den Zeitmarken der Aufnahme.'
    : film
    ? `Quelle: das Drehbuch (${v.drehbuch?.length ?? 0} Folien).`
    : quelle.text
    ? quelle.mitZeit
      ? `Quelle: ${eigenesText ? 'das eingefügte Transkript' : 'das Transkript'} mit Zeitangaben.`
      : 'Quelle: Transkript ohne Zeitangaben – nur Aufgaben nach dem Video.'
    : 'Noch kein Transkript – die KI kennt nur Titel, Thema und Lernziel (nur Aufgaben danach). Im Reiter „Transkript“ einfügen.'
  const kiKarte = (
    <Card withBorder padding="md" data-katalog-ki>
      {laeuft ? (
        <Group gap="sm" justify="center" py="md">
          <Loader size="sm" />
          <Text size="sm">Die KI schlägt Fragen vor …</Text>
        </Group>
      ) : (
        <Stack gap="sm">
          <Group justify="space-between" wrap="nowrap" align="flex-start">
            <div>
              <Group gap={6}>
                <IconSparkles size={18} />
                <Text fw={700}>Fragen von der KI vorschlagen lassen</Text>
              </Group>
              <Text size="xs" c={quelle.text || film || hoer ? 'dimmed' : 'orange'} data-katalog-quelle>
                {quelleBeschreibung}
              </Text>
            </div>
            {(v.fragen.length > 0 || vorschlaege.length > 0) && (
              <ActionIcon variant="subtle" color="gray" onClick={() => setKiAuf(false)} aria-label="Schließen">
                <IconX size={16} />
              </ActionIcon>
            )}
          </Group>
          <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="xs">
            {(Object.keys(KATALOG_VORLAGEN) as KatalogVorlage[]).map((k) => {
              const gesperrt = nurNach && k !== 'nach'
              return (
                <Tooltip key={k} label={`Ohne Zeitangaben im Transkript geht nur „Nur danach“.`} disabled={!gesperrt}>
                  <div style={{ opacity: gesperrt ? 0.45 : 1, pointerEvents: gesperrt ? 'none' : undefined }}>
                    <WahlKachel
                      icon={k === 'kurz' ? <IconBolt size={20} /> : k === 'ausfuehrlich' ? <IconList size={20} /> : <IconMessageQuestion size={20} />}
                      titel={katalogVorlage(k, laenge).titel}
                      text={katalogVorlage(k, laenge).text.replace('dem Ende', `dem ${nomen}`)}
                      onClick={() => vorlage(k)}
                      data-katalog-vorlage={k}
                    />
                  </div>
                </Tooltip>
              )
            })}
          </SimpleGrid>
          <Button
            variant="subtle"
            size="compact-sm"
            w="fit-content"
            leftSection={<IconAdjustments size={14} />}
            onClick={() => setAnpassen((a) => !a)}
            data-katalog-anpassen
          >
            Anpassen …
          </Button>
          <Collapse expanded={anpassen}>
            <Stack gap="xs">
              <Group grow align="flex-end">
                <Select
                  label="Wann"
                  data={[
                    { value: 'beides', label: `Während und danach` },
                    { value: 'waehrend', label: `Nur während` },
                    { value: 'nach', label: `Nur danach` }
                  ]}
                  value={nurNach ? 'nach' : wunsch.phase}
                  disabled={nurNach}
                  onChange={(p) => p && setWunsch({ ...wunsch, phase: p as KatalogWunsch['phase'] })}
                  allowDeselect={false}
                  data-katalog-phase
                />
                <Select
                  label="Art"
                  data={[
                    { value: 'gemischt', label: hoer ? 'Gemischt (Formate passend zum Text)' : 'Gemischt (während Auswahl, danach offen)' },
                    { value: 'mc', label: 'Nur Auswahlfragen' },
                    { value: 'offen', label: 'Nur offene Aufgaben' }
                  ]}
                  value={wunsch.typ}
                  onChange={(t) => t && setWunsch({ ...wunsch, typ: t as KatalogWunsch['typ'] })}
                  allowDeselect={false}
                  data-katalog-typ
                />
              </Group>
              {hoer && wunsch.typ === 'gemischt' && (
                <Checkbox.Group
                  label="Weitere Formate, die die KI mischen darf"
                  value={wunsch.formate ?? ['rf', 'zuordnen', 'luecke', 'reihe']}
                  onChange={(x) => setWunsch({ ...wunsch, formate: x as NeueFrageArt[] })}
                  data-katalog-formate
                >
                  <Group gap="md" mt={4}>
                    {FRAGE_ARTEN.filter((a) => a.art !== 'mc' && a.art !== 'offen').map((a) => (
                      <Checkbox key={a.art} value={a.art} label={a.name} size="xs" />
                    ))}
                  </Group>
                </Checkbox.Group>
              )}
              <Group grow align="flex-end">
                {!nurNach && wunsch.phase !== 'nach' && (
                  <NumberInput
                    label="Fragen während"
                    min={0}
                    max={KATALOG_JE_PHASE}
                    value={wunsch.waehrend}
                    onChange={(n) => setWunsch({ ...wunsch, waehrend: Number(n) || 0 })}
                  />
                )}
                {wunsch.phase !== 'waehrend' && (
                  <NumberInput
                    label="Aufgaben danach"
                    min={0}
                    max={KATALOG_JE_PHASE}
                    value={wunsch.nach}
                    onChange={(n) => setWunsch({ ...wunsch, nach: Number(n) || 0 })}
                  />
                )}
                {sprache && (
                  <Select
                    label="Sprache der Fragen"
                    data={[
                      { value: 'de', label: 'Deutsch' },
                      { value: 'ziel', label: sprachName(sprache) }
                    ]}
                    value={wunsch.sprache}
                    onChange={(s) => s && setWunsch({ ...wunsch, sprache: s as 'de' | 'ziel' })}
                    allowDeselect={false}
                  />
                )}
              </Group>
              <TextInput
                label="Hinweis an die KI (optional)"
                placeholder="z. B. Schwerpunkt auf den Signalwörtern; eine Aufgabe zum Weiterschreiben"
                value={wunsch.hinweis}
                onChange={(e) => setWunsch({ ...wunsch, hinweis: e.currentTarget.value })}
              />
              <Group justify="flex-end">
                {gesamtAnzahl === 0 && (
                  <Text size="sm" c="dimmed">
                    Mindestens eine Frage oder Aufgabe wählen.
                  </Text>
                )}
                <Button leftSection={<IconSparkles size={16} />} onClick={() => void vorschlagen(wunsch)} disabled={gesamtAnzahl === 0} data-katalog-erstellen>
                  Fragen vorschlagen
                </Button>
              </Group>
            </Stack>
          </Collapse>
        </Stack>
      )}
    </Card>
  )

  // ---------- Reiter „Fragen“
  const fragenReiter = (
    <Stack gap="sm">
      {kiZeigen && kiKarte}
      {vorschlaege.length > 0 && (
        <Alert color="orange" variant="light" p="xs" data-katalog-vorschlaege={vorschlaege.length}>
          <Group justify="space-between" gap="xs">
            <Text size="sm">
              {vorschlaege.length === 1 ? 'Ein Vorschlag' : `${vorschlaege.length} Vorschläge`} der KI (gestrichelt) – einzeln mit ✓ / ✕ oder alle auf einmal.
            </Text>
            <Group gap={6}>
              <Button size="compact-sm" variant="subtle" color="gray" onClick={() => setVorschlaege([])} data-katalog-verwerfen>
                Alle verwerfen
              </Button>
              {v.fragen.length > 0 && (
                <Button size="compact-sm" variant="light" color="orange" onClick={() => annehmen('alle', true)} data-katalog-ersetzen>
                  Bisherige ersetzen
                </Button>
              )}
              <Button size="compact-sm" color="teal" leftSection={<IconCheck size={14} />} onClick={() => annehmen('alle')} data-katalog-uebernehmen>
                Alle übernehmen ({vorschlaege.length})
              </Button>
            </Group>
          </Group>
        </Alert>
      )}
      {(waehrend.length > 0 || danach.length > 0) && (
        <>
          <Group gap="xs" justify="space-between" wrap="nowrap">
            <Text size="xs" fw={700} c="dimmed" tt="uppercase">
              Während {hoer ? 'des Hörens' : 'des Videos'} {film ? '(nach der Folie)' : '(der Ton hält an)'}
            </Text>
            {hoer && zeilenZeiten && verschiebbar > 0 && (
              <Tooltip
                multiline
                w={300}
                label="Bis Version 0.4.424 setzte die KI Fragen oft auf den Anfang der Zeile mit der Antwort – der Ton hielt an, bevor die Antwort zu hören war. Dieser Knopf setzt solche Fragen ans Ende der Zeile."
              >
                <Button
                  size="compact-xs"
                  variant="light"
                  data-an-zeilenende
                  onClick={() => {
                    const r = anZeilenende(v.fragen, transkriptAbsaetze(quelleText ?? ''), zeilenZeiten)
                    setV((alt) => ({ ...alt, fragen: r.fragen }))
                    notifySuccess(`${r.geaendert} ${r.geaendert === 1 ? 'Frage' : 'Fragen'} ans Zeilenende gesetzt`)
                  }}
                >
                  {verschiebbar} {verschiebbar === 1 ? 'Frage' : 'Fragen'} ans Zeilenende
                </Button>
              </Tooltip>
            )}
          </Group>
          {waehrend.length ? (
            waehrend.map(zeile)
          ) : (
            <Text size="sm" c="dimmed">
              Keine – „Frage hier einfügen“ legt eine an der aktuellen Stelle an.
            </Text>
          )}
          <Text size="xs" fw={700} c="dimmed" tt="uppercase" mt="xs">
            Nach {hoer ? 'dem Hören' : 'dem Video'}
          </Text>
          {danach.length ? (
            danach.map(zeile)
          ) : (
            <Text size="sm" c="dimmed">
              Keine.
            </Text>
          )}
        </>
      )}
    </Stack>
  )

  // ---------- Reiter „Transkript“
  const aktuell = absaetze.reduce((b, a, i) => (a.teil === teil && a.t !== undefined && a.t <= zeit + 0.01 ? i : b), -1)
  const bearbeitbar = !hoer && !film
  const transkriptReiter = (
    <Stack gap="sm">
      {!hoer && !film && auto && (
        <Group gap="xs" wrap="nowrap" data-lernvideo-transkript-stand={auto.status}>
          {auto.status === 'laeuft' && <Loader size={14} />}
          <Text size="xs" c={auto.status === 'fehler' ? 'red' : 'dimmed'} style={{ flex: 1 }}>
            {auto.status === 'laeuft'
              ? v.art === 'link'
                ? 'Transkript wird geholt (Untertitel, sonst sieht Gemini das Video an) …'
                : 'Gemini sieht das Video an und schreibt das Transkript – das kann einige Minuten dauern …'
              : auto.status === 'fertig'
              ? `Automatisches Transkript: ${QUELLE[auto.quelle ?? 'untertitel']}.${eigenesText ? ' Zurzeit gilt das eingefügte.' : ''}`
              : `Kein automatisches Transkript: ${auto.fehler ?? 'unbekannter Fehler'}.`}
          </Text>
          {auto.status !== 'laeuft' && (
            <Button size="compact-xs" variant="subtle" leftSection={<IconRefresh size={12} />} onClick={neuHolen} data-lernvideo-transkript-neu>
              {auto.status === 'fehler' ? 'Erneut versuchen' : 'Neu holen'}
            </Button>
          )}
        </Group>
      )}
      {(hoer || film) && (
        <Text size="xs" c="dimmed">
          {hoer ? 'Das Skript des Hörtexts mit den Zeitmarken der Aufnahme' : 'Der Sprechtext je Folie'} – bearbeiten im Schritt „
          {textBearbeiten ?? (hoer ? 'Text' : 'Video')}“.
        </Text>
      )}
      {entwurf !== null ? (
        <Stack gap="xs">
          <Textarea
            autosize
            minRows={6}
            maxRows={20}
            value={entwurf}
            onChange={(e) => setEntwurf(e.currentTarget.value)}
            description={
              v.art === 'link'
                ? 'YouTube: unter dem Video „…mehr“ › „Transkript anzeigen“, alles markieren, kopieren und hier einfügen. Zeitangaben vorn (z. B. „1:05 …“) machen Fragen während des Videos möglich.'
                : 'Je Zeile eine Zeitangabe vorn (z. B. „1:05 …“) – dann sind Fragen während des Videos möglich.'
            }
            data-katalog-transkript
          />
          <Group justify="flex-end" gap="xs">
            <Button variant="default" size="xs" onClick={() => setEntwurf(null)}>
              Abbrechen
            </Button>
            <Button
              size="xs"
              onClick={() => {
                const t = entwurf.trim()
                setze({ transkript: t && t !== autoText.trim() ? t : undefined })
                setEntwurf(null)
              }}
              data-transkript-speichern
            >
              Übernehmen
            </Button>
          </Group>
        </Stack>
      ) : (
        <>
          {bearbeitbar && (
            <Group gap="xs">
              <Button
                size="compact-sm"
                variant="light"
                leftSection={<IconPencil size={14} />}
                onClick={() => setEntwurf(eigenesText || autoText)}
                data-transkript-bearbeiten
              >
                {eigenesText || autoText ? 'Bearbeiten' : 'Transkript einfügen'}
              </Button>
              {eigenesText && autoText && (
                <Button size="compact-sm" variant="subtle" onClick={() => setze({ transkript: undefined })}>
                  Automatisches verwenden
                </Button>
              )}
            </Group>
          )}
          {absaetze.length ? (
            <Stack gap={2} data-transkript-absaetze>
              {absaetze.map((a, i) => {
                const hier = i === aktuell
                return (
                  <Group
                    key={i}
                    gap="xs"
                    wrap="nowrap"
                    align="flex-start"
                    px={6}
                    py={4}
                    style={{ borderRadius: 8, background: hier ? 'var(--mantine-color-blue-light)' : undefined }}
                    data-transkript-absatz={i}
                  >
                    {a.t !== undefined ? (
                      <Button
                        size="compact-xs"
                        variant="light"
                        miw={56}
                        onClick={() => steuer.current?.springe(a.t!, a.teil)}
                        data-transkript-zeit
                        style={{ flex: 'none' }}
                      >
                        {a.folie !== undefined && !v.ton ? `Folie ${a.folie + 1}` : `${teile.length > 1 ? `T${a.teil + 1} ` : ''}${zeitText(a.t)}`}
                      </Button>
                    ) : (
                      <Box w={56} style={{ flex: 'none' }} />
                    )}
                    <Text size="sm" style={{ flex: 1 }}>
                      {a.text}
                    </Text>
                    {(a.t !== undefined || a.folie !== undefined) && (
                      <Tooltip label="Frage zu dieser Stelle">
                        <ActionIcon
                          variant="subtle"
                          size="sm"
                          aria-label="Frage zu dieser Stelle"
                          onClick={() => {
                            if (a.folie !== undefined) return anlegen({ nachSzene: a.folie })
                            const naechste = absaetze[i + 1]
                            const ende = naechste && naechste.teil === a.teil && naechste.t !== undefined ? naechste.t : (a.t ?? 0) + 5
                            anlegen({ zeit: Math.round(ende), ...(a.teil ? { teil: a.teil } : {}) })
                          }}
                          data-transkript-frage
                        >
                          <IconPlus size={14} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Group>
                )
              })}
            </Stack>
          ) : (
            <Text size="sm" c="dimmed">
              {hoer ? 'Noch kein Skript.' : film ? 'Noch kein Drehbuch.' : 'Noch kein Transkript.'}
            </Text>
          )}
        </>
      )}
    </Stack>
  )

  // ---------- Reiter „Auswertung“
  const auswertung = v.fragen
    .map((f) => ({ f, st: stand?.fragen[f.id] }))
    .filter((x) => x.st && x.st.antworten)
    .sort((a, b) => {
      const q = (x: typeof a): number => (x.f.art === 'offen' ? 2 : x.st!.richtig / x.st!.antworten)
      return q(a) - q(b)
    })
  const auswertungReiter = auswertung.length ? (
    <Stack gap="xs" data-werkstatt-auswertung>
      <Text size="xs" c="dimmed">
        Schwierigste Fragen zuerst. Antworten ohne Anmeldung zählen mit (ohne Namen).
      </Text>
      {auswertung.map(({ f, st }) => {
        const q = f.art === 'offen' ? null : st!.richtig / st!.antworten
        return (
          <Card key={f.id} withBorder padding="xs">
            <Group justify="space-between" gap="xs" wrap="nowrap">
              <Text size="sm" lineClamp={1} style={{ flex: 1 }}>
                {nummer.get(f.id)}. {f.frage}
              </Text>
              <Text size="xs" c="dimmed" style={{ flex: 'none' }}>
                {q === null ? `${st!.antworten}-mal bearbeitet` : `${st!.richtig} von ${st!.antworten} richtig`}
              </Text>
            </Group>
            {q !== null && <Progress mt={6} size="sm" value={q * 100} color={q >= 0.7 ? 'teal' : q >= 0.4 ? 'yellow' : 'red'} />}
          </Card>
        )
      })}
    </Stack>
  ) : (
    <Text size="sm" c="dimmed">
      Noch keine Antworten. Sobald Lernende die Fragen beantworten, steht hier je Frage, wie viele richtig lagen.
    </Text>
  )

  return (
    <Card withBorder data-lernvideo-fragen>
      <Group justify="space-between" mb="sm" gap="xs">
        <Group gap="sm">
          <Title order={4}>Fragen und Aufgaben</Title>
          <Switch
            size="xs"
            label="für Lernende an"
            checked={v.fragenAn}
            onChange={(e) => setze({ fragenAn: e.currentTarget.checked })}
            data-lernvideo-fragen-schalter
          />
        </Group>
        {lernendenAdresse && aufServer() && (
          <Button
            size="xs"
            variant="light"
            leftSection={<IconEye size={14} />}
            onClick={() =>
              void lernendenAdresse().then((u) => {
                if (!u) return
                try {
                  const x = new URL(u, location.href)
                  setVorschau(x.origin === location.origin ? x.pathname : u)
                } catch {
                  setVorschau(u)
                }
              })
            }
            data-lernende-vorschau
          >
            Als Lernende ansehen
          </Button>
        )}
      </Group>

      <Stack gap="xs" mb="sm">
        <MedienSpieler v={v} ton={hoer ? ton ?? null : undefined} teil={teil} setTeil={setTeil} onZeit={setZeit} onDauer={setDauer} steuer={steuer} />
        {mitLeiste && (
          <Zeitleiste
            dauer={leiste}
            zeit={zeit}
            marken={marken}
            folien={folien}
            einheit={ohneTon ? 'folie' : 'zeit'}
            onSpringe={(t) => steuer.current?.springe(t, teil)}
            onMarke={(id) => {
              const f = v.fragen.find((x) => x.id === id)
              setReiter('fragen')
              if (f) {
                setAuf(id)
                springeZu(f)
              }
            }}
          />
        )}
        <Group gap="xs">
          <Button size="xs" leftSection={<IconPlus size={14} />} disabled={v.fragen.length >= KATALOG_MAX} onClick={() => anlegen({})} data-frage-hier>
            {film ? `Frage nach Folie ${szeneJetzt() + 1}` : mitLeiste ? `Frage hier einfügen (${zeitText(zeit)})` : 'Frage während'}
          </Button>
          <Button
            size="xs"
            variant="light"
            leftSection={<IconPlus size={14} />}
            disabled={v.fragen.length >= KATALOG_MAX}
            onClick={() => anlegen({}, 'nach')}
            data-frage-danach
          >
            Aufgabe danach
          </Button>
          {!kiZeigen && (
            <Button size="xs" variant="light" color="violet" leftSection={<IconSparkles size={14} />} onClick={() => setKiAuf(true)} data-lernvideo-katalog>
              Fragen vorschlagen
            </Button>
          )}
        </Group>
      </Stack>

      <Tabs value={reiter} onChange={setReiter} keepMounted={false}>
        <Tabs.List mb="sm">
          <Tabs.Tab value="fragen" data-reiter="fragen">
            Fragen {v.fragen.length ? `(${v.fragen.length})` : ''}
          </Tabs.Tab>
          <Tabs.Tab
            value="transkript"
            data-reiter="transkript"
            rightSection={
              !hoer && !film && auto?.status === 'laeuft' ? (
                <Loader size={12} />
              ) : hoer || film || eigenesText || autoText ? (
                <IconCheck size={14} color="var(--mantine-color-teal-6)" />
              ) : null
            }
          >
            {hoer ? 'Skript' : film ? 'Sprechtext' : 'Transkript'}
          </Tabs.Tab>
          {(!hoer || stand) && (
            <Tabs.Tab value="auswertung" data-reiter="auswertung">
              Auswertung
            </Tabs.Tab>
          )}
        </Tabs.List>
        <Tabs.Panel value="fragen">{fragenReiter}</Tabs.Panel>
        <Tabs.Panel value="transkript">{transkriptReiter}</Tabs.Panel>
        <Tabs.Panel value="auswertung">{auswertungReiter}</Tabs.Panel>
      </Tabs>

      <Modal opened={Boolean(vorschau)} onClose={() => setVorschau(null)} title="So sehen es die Lernenden" size="xl" data-lernende-vorschau-fenster>
        {vorschau && (
          <Stack gap="xs">
            <Text size="xs" c="dimmed">
              Vor der Freigabe nur für die Lehrkraft sichtbar (angemeldet). Antworten hier zählen in der Auswertung mit.
            </Text>
            <iframe
              src={vorschau}
              title="Abspielseite"
              style={{ width: '100%', height: 'min(74vh, 720px)', border: 0, borderRadius: 12 }}
              allow="autoplay; fullscreen"
            />
          </Stack>
        )}
      </Modal>
    </Card>
  )
}

function ZeitFeld({ wert, setzen }: { wert: number | undefined; setzen: (s: number) => void }): React.JSX.Element {
  const [text, setText] = useState(wert !== undefined ? zeitText(wert) : '')
  const ok = zeitSekunden(text) !== undefined
  return (
    <TextInput
      size="xs"
      w={110}
      placeholder="m:ss"
      value={text}
      error={text && !ok ? 'm:ss' : undefined}
      onChange={(e) => setText(e.currentTarget.value)}
      onBlur={() => {
        const s = zeitSekunden(text)
        if (s !== undefined) setzen(s)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        const s = zeitSekunden(text)
        if (s !== undefined) setzen(s)
      }}
      aria-label="Zeitmarke"
      leftSection={<Text size="xs">bei</Text>}
      data-frage-zeit
    />
  )
}
