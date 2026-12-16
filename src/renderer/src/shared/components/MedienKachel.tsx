/**
 * Medienkacheln für Lernvideos und Hörtexte (12.12.2026, abgestimmt): Bild (16:9) mit ▶ beim Darüberfahren und
 * Dauer-Plakette, Titel (zwei Zeilen), Unterzeile (Fach · Klasse), Statuspunkt ○ Vorschau / ● frei und Plaketten;
 * ⋯-Menü oben rechts. Ein Klick öffnet. Dazu das Raster, der Umschalter Kacheln/Liste (je App gemerkt) und die
 * Bild-Bausteine (Mini-Folie eines Erklärfilms, Wellenform eines Hörtexts, Platzhalter).
 */
import { Group, SegmentedControl, SimpleGrid, Text, Tooltip } from '@mantine/core'
import { IconLayoutGrid, IconLink, IconList, IconPlayerPlayFilled } from '@tabler/icons-react'
import { useState } from 'react'
import { dauerText } from '@shared/lernvideo'
import './medien.css'

export function MedienKachel({
  titel,
  unter,
  bild,
  sekunden,
  frei,
  plaketten,
  art,
  menue,
  geloescht,
  onOeffnen,
  schlagwoerter,
  verwendet,
  probe,
  vorschauVideo,
  ...rest
}: {
  titel: string
  unter?: string
  bild: React.ReactNode
  sekunden?: number
  /** true = für Lernende frei, false = nur Vorschau, undefined = ohne Punkt */
  frei?: boolean
  plaketten?: React.ReactNode
  /** Kleine Plakette oben links im Bild (z. B. „YouTube“) */
  art?: React.ReactNode
  /** ⋯-Menü (eigene Klicks laufen nicht zur Kachel durch) */
  menue?: React.ReactNode
  geloescht?: boolean
  onOeffnen: () => void
  /** Übersicht 16.12.2026: Schlagwort-Chips unter dem Titel */
  schlagwoerter?: React.ReactNode
  /** „verwendet in …" (Material, Lerngruppen) */
  verwendet?: string
  /** Hörprobe: runder Knopf unten links im Bild (eigene Klicks laufen nicht zur Kachel durch) */
  probe?: React.ReactNode
  /** Stumme Vorschau beim Darüberfahren (Adresse eines Videos) */
  vorschauVideo?: string
} & Record<`data-${string}`, string | boolean>): React.JSX.Element {
  const [vorschau, setVorschau] = useState(false)
  return (
    <div
      className="medienkachel"
      role="button"
      tabIndex={0}
      onClick={onOeffnen}
      onMouseEnter={() => vorschauVideo && setVorschau(true)}
      onMouseLeave={() => setVorschau(false)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOeffnen()
        }
      }}
      data-geloescht={geloescht || undefined}
      {...rest}
    >
      <div className="medienkachel-bild">
        {bild}
        {vorschau && vorschauVideo && <video className="medienkachel-video" src={vorschauVideo} muted autoPlay loop playsInline preload="metadata" aria-hidden />}
        <div className="medienkachel-spielen" aria-hidden>
          <span>
            <IconPlayerPlayFilled size={20} />
          </span>
        </div>
        {sekunden ? <span className="medienkachel-dauer">{dauerText(sekunden)}</span> : null}
        {art && <div className="medienkachel-art">{art}</div>}
        {probe && (
          <div className="medienkachel-probe" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            {probe}
          </div>
        )}
      </div>
      <div className="medienkachel-text">
        <Text fw={700} size="sm" lineClamp={2} title={titel}>
          {titel || 'Ohne Titel'}
        </Text>
        {unter && (
          <Text size="xs" c="dimmed" lineClamp={1}>
            {unter}
          </Text>
        )}
        {schlagwoerter}
        {verwendet && (
          <Group gap={4} wrap="nowrap" c="dimmed" data-medien-verwendet>
            <IconLink size={12} style={{ flex: 'none' }} />
            <Text size="xs" c="dimmed" lineClamp={1} title={verwendet}>
              {verwendet}
            </Text>
          </Group>
        )}
        <Group gap={6} mt="auto" wrap="wrap">
          {frei !== undefined && <StatusPunkt frei={frei} />}
          {plaketten}
        </Group>
      </div>
      {menue && (
        <div className="medienkachel-menue" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          {menue}
        </div>
      )}
    </div>
  )
}

/** ○ Nur Vorschau / ● Für Lernende frei */
export function StatusPunkt({ frei, mitText = true }: { frei: boolean; mitText?: boolean }): React.JSX.Element {
  const text = frei ? 'für Lernende frei' : 'nur Vorschau'
  return (
    <Tooltip label={frei ? 'Lernende können es sehen' : 'Nur für die Lehrkraft sichtbar – im Schritt „Teilen“ freigeben'} withArrow>
      <Group gap={4} wrap="nowrap" data-status-punkt={frei ? 'frei' : 'vorschau'}>
        <span className="status-punkt" data-frei={frei || undefined} aria-hidden />
        {mitText && (
          <Text size="xs" c={frei ? 'teal' : 'dimmed'}>
            {text}
          </Text>
        )}
      </Group>
    </Tooltip>
  )
}

/** Raster: Telefon 1, iPad 2–3, PC 4 Spalten */
export function MedienRaster({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 4 }} spacing="md" data-medien-raster>
      {children}
    </SimpleGrid>
  )
}

export type Ansicht = 'kacheln' | 'liste'

/** Kacheln oder Liste, je App gemerkt */
export function useAnsicht(app: string): [Ansicht, (a: Ansicht) => void] {
  const schluessel = `schulapps-ansicht-${app}`
  const [a, setA] = useState<Ansicht>(() => {
    try {
      return localStorage.getItem(schluessel) === 'liste' ? 'liste' : 'kacheln'
    } catch {
      return 'kacheln'
    }
  })
  return [
    a,
    (n) => {
      setA(n)
      try {
        localStorage.setItem(schluessel, n)
      } catch {
        /* privat */
      }
    }
  ]
}

export function AnsichtWahl({ wert, aendern }: { wert: Ansicht; aendern: (a: Ansicht) => void }): React.JSX.Element {
  return (
    <SegmentedControl
      size="xs"
      value={wert}
      onChange={(v) => aendern(v as Ansicht)}
      data={[
        { value: 'kacheln', label: <IconLayoutGrid size={16} aria-label="Kacheln" /> },
        { value: 'liste', label: <IconList size={16} aria-label="Liste" /> }
      ]}
      data-ansicht-wahl
    />
  )
}

/** Erste Folie eines Erklärfilms als Bild (ohne Grafikdatei) */
export function MiniFolie({ ueberschrift, punkte }: { ueberschrift: string; punkte: string[] }): React.JSX.Element {
  return (
    <div className="mini-folie" aria-hidden>
      <h4>{ueberschrift}</h4>
      <ul>
        {punkte.slice(0, 3).map((p, i) => (
          <li key={i}>{p.length > 70 ? `${p.slice(0, 68)}…` : p}</li>
        ))}
      </ul>
    </div>
  )
}

/** Platzhalter: Farbverlauf mit Symbol */
export function BildPlatzhalter({ icon, farbe = 'gray' }: { icon: React.ReactNode; farbe?: string }): React.JSX.Element {
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
        background: `linear-gradient(135deg, var(--mantine-color-${farbe}-5), var(--mantine-color-${farbe}-8))`
      }}
    >
      {icon}
    </div>
  )
}

/**
 * Wellenform eines Hörtexts (Hörtext-Kachel): gleichmäßige Balken, deren Höhe aus einer Kennung abgeleitet wird – so
 * sieht jeder Hörtext etwas anders aus; Abschnitte (Sprecherwechsel) als Lücken aus den Zeitmarken.
 */
export function WellenBild({ kennung, farbe, zeitmarken, sekunden }: { kennung: string; farbe: string; zeitmarken?: number[]; sekunden?: number }): React.JSX.Element {
  const n = 48
  let h = 2166136261
  for (const c of kennung) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const luecken = new Set((zeitmarken ?? []).slice(1).map((t) => (sekunden ? Math.round((t / sekunden) * n) : -1)))
  const balken = Array.from({ length: n }, (_, i) => {
    h = Math.imul(h ^ (i + 1), 2654435761) >>> 0
    return 0.25 + ((h % 1000) / 1000) * 0.7
  })
  return (
    <svg viewBox={`0 0 ${n * 4} 60`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: `linear-gradient(135deg, ${farbe}, ${farbe}cc)` }} aria-hidden>
      {balken.map((b, i) =>
        luecken.has(i) ? null : <rect key={i} x={i * 4 + 1} y={30 - b * 22} width={2.2} height={b * 44} rx={1} fill="rgba(255,255,255,.85)" />
      )}
    </svg>
  )
}
