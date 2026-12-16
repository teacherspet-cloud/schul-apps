/**
 * Übersicht für Hörtexte und Lernvideos (16.12.2026, abgestimmt mit der Lehrkraft): links eine Filterleiste mit Anzahl
 * (Schlagwörter je Art, Fach, Klasse, Herkunft …; innerhalb einer Gruppe ODER, zwischen Gruppen UND), rechts das Raster;
 * oben Sammlungen („Zuletzt bearbeitet", „Noch nicht vertont", „Ohne Fragen", „Freigegeben"). Auf schmalen Bildschirmen
 * steckt die Leiste hinter dem Knopf „Filter". Dazu Schlagwort-Chips, Standleiste, Hörprobe und das Fenster zum
 * Bearbeiten der Schlagwörter.
 */
import { ActionIcon, Badge, Button, Chip, Drawer, Group, Loader, Modal, Select, Stack, Text, TextInput, Tooltip } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import {
  IconAdjustmentsHorizontal,
  IconMicrophone,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconPlus,
  IconQuestionMark,
  IconSparkles,
  IconX
} from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { SCHLAGWORT_ARTEN, swFilter, swSchluessel, type FilterWert, type MedienSchlagwoerter, type Schlagwort, type SchlagwortArt } from '@shared/schlagwoerter'
import { notifyError } from '../util'
import { StatusPunkt } from './MedienKachel'
import './medien.css'

export interface FilterGruppe {
  /** Vorsilbe der Filterwerte („thema", „fach" …) */
  id: string
  titel: string
  werte: { wert: FilterWert; text: string; farbe?: string }[]
}

const SICHTBAR = 8

/** Eine Gruppe der Leiste: die häufigsten Werte, Rest hinter „alle zeigen" */
function LeistenGruppe({
  g,
  anzahl,
  auswahl,
  umschalten
}: {
  g: FilterGruppe
  anzahl: Map<FilterWert, number>
  auswahl: FilterWert[]
  umschalten: (f: FilterWert) => void
}): React.JSX.Element | null {
  const [alle, setAlle] = useState(false)
  const werte = [...g.werte].sort(
    (a, b) =>
      Number(auswahl.includes(b.wert)) - Number(auswahl.includes(a.wert)) ||
      (anzahl.get(b.wert) ?? 0) - (anzahl.get(a.wert) ?? 0) ||
      a.text.localeCompare(b.text, 'de', { numeric: true })
  )
  if (!werte.length) return null
  const zeigen = alle ? werte : werte.slice(0, SICHTBAR)
  return (
    <div data-filter-gruppe={g.id}>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed" mb={4} px={8}>
        {g.titel}
      </Text>
      {zeigen.map((w) => {
        const n = anzahl.get(w.wert) ?? 0
        const aktiv = auswahl.includes(w.wert)
        return (
          <button
            key={w.wert}
            type="button"
            className="medien-leiste-wert"
            data-aktiv={aktiv || undefined}
            data-leer={(!n && !aktiv) || undefined}
            onClick={() => umschalten(w.wert)}
            data-filter-wert={w.wert}
          >
            {w.farbe && <span className="medien-leiste-punkt" style={{ background: `var(--mantine-color-${w.farbe}-5)` }} aria-hidden />}
            <span className="medien-leiste-text" title={w.text}>
              {w.text}
            </span>
            <Text span size="xs" c="dimmed">
              {n}
            </Text>
          </button>
        )
      })}
      {werte.length > SICHTBAR && (
        <Button variant="subtle" size="compact-xs" ml={4} onClick={() => setAlle(!alle)}>
          {alle ? 'weniger zeigen' : `alle ${werte.length} zeigen`}
        </Button>
      )}
    </div>
  )
}

/** Hinweis unten in der Leiste: Schlagwörter entstehen gerade / KI ruht */
export function SchlagwortHinweis({ offen, pause }: { offen: number; pause: boolean }): React.JSX.Element | null {
  if (offen > 0)
    return (
      <Group gap={6} px={8} wrap="nowrap" data-schlagwoerter-laufen={offen}>
        <Loader size={12} />
        <Text size="xs" c="dimmed">
          KI ergänzt Schlagwörter ({offen} offen)
        </Text>
      </Group>
    )
  if (pause)
    return (
      <Text size="xs" c="dimmed" px={8}>
        Schlagwörter: Die KI ist gerade nicht erreichbar – später geht es von selbst weiter.
      </Text>
    )
  return null
}

export function FilterLeiste({
  gruppen,
  anzahl,
  auswahl,
  setAuswahl,
  fuss
}: {
  gruppen: FilterGruppe[]
  anzahl: Map<FilterWert, number>
  auswahl: FilterWert[]
  setAuswahl: (a: FilterWert[]) => void
  fuss?: React.ReactNode
}): React.JSX.Element {
  const umschalten = (f: FilterWert): void => setAuswahl(auswahl.includes(f) ? auswahl.filter((x) => x !== f) : [...auswahl, f])
  return (
    <Stack gap="md" data-filter-leiste>
      {auswahl.length > 0 && (
        <Button variant="light" size="compact-sm" leftSection={<IconX size={14} />} onClick={() => setAuswahl([])} data-filter-zuruecksetzen>
          Filter zurücksetzen ({auswahl.length})
        </Button>
      )}
      {gruppen.map((g) => (
        <LeistenGruppe key={g.id} g={g} anzahl={anzahl} auswahl={auswahl} umschalten={umschalten} />
      ))}
      {fuss}
    </Stack>
  )
}

/** Leiste links (PC, großes iPad quer) bzw. hinter „Filter" (Telefon, iPad hoch) */
export function MedienLayout({ leiste, aktiv, children }: { leiste: React.ReactNode; aktiv: number; children: React.ReactNode }): React.JSX.Element {
  const breit = useMediaQuery('(min-width: 62em)', true)
  const [offen, setOffen] = useState(false)
  return (
    <div className="medien-uebersicht" data-mit-leiste={breit || undefined}>
      {breit ? (
        <aside className="medien-leiste">{leiste}</aside>
      ) : (
        <>
          <Group>
            <Button variant="default" size="xs" leftSection={<IconAdjustmentsHorizontal size={14} />} onClick={() => setOffen(true)} data-filter-knopf>
              Filter{aktiv ? ` (${aktiv})` : ''}
            </Button>
          </Group>
          <Drawer opened={offen} onClose={() => setOffen(false)} title="Filter" size="xs">
            {leiste}
          </Drawer>
        </>
      )}
      <div>{children}</div>
    </div>
  )
}

export interface Sammlung<S extends string> {
  wert: S
  text: string
  anzahl?: number
  tipp?: string
}

/** Sammlungen oben: eine aktiv, „Alle" setzt zurück */
export function SammlungsWahl<S extends string>({ wert, setWert, optionen }: { wert: S; setWert: (s: S) => void; optionen: Sammlung<S>[] }): React.JSX.Element {
  return (
    <Chip.Group value={wert} onChange={(v) => setWert(v as S)}>
      <Group gap={6} wrap="nowrap" style={{ overflowX: 'auto', scrollbarWidth: 'none' }} data-sammlungen>
        {optionen.map((o) => {
          const chip = (
            <Chip key={o.wert} value={o.wert} size="sm" variant="light" style={{ flexShrink: 0 }} wrapperProps={{ 'data-sammlung': o.wert }}>
              {o.text}
              {o.anzahl !== undefined ? ` (${o.anzahl})` : ''}
            </Chip>
          )
          return o.tipp ? (
            <Tooltip key={o.wert} label={o.tipp} withArrow openDelay={400}>
              <span>{chip}</span>
            </Tooltip>
          ) : (
            chip
          )
        })}
      </Group>
    </Chip.Group>
  )
}

const FARBE = Object.fromEntries(SCHLAGWORT_ARTEN.map((a) => [a.art, a.farbe])) as Record<SchlagwortArt, string>

/** Schlagwörter einer Kachel: höchstens `max`, Klick filtert danach */
export function SchlagwortChips({
  liste,
  max = 3,
  aktiv,
  onKlick
}: {
  liste: Schlagwort[]
  max?: number
  aktiv?: FilterWert[]
  onKlick?: (f: FilterWert) => void
}): React.JSX.Element | null {
  if (!liste.length) return null
  // Thema und Sprachmittel zuerst – sie unterscheiden die Medien am meisten
  const reihe: SchlagwortArt[] = ['thema', 'sprachmittel', 'textsorte', 'kompetenz']
  const sortiert = [...liste].sort((a, b) => reihe.indexOf(a.art) - reihe.indexOf(b.art))
  const rest = sortiert.length - max
  return (
    <Group gap={4} wrap="wrap" data-schlagwoerter>
      {sortiert.slice(0, max).map((s) => {
        const f = swFilter(s)
        return (
          <Badge
            key={swSchluessel(s)}
            size="xs"
            radius="sm"
            variant={aktiv?.includes(f) ? 'filled' : 'light'}
            color={FARBE[s.art]}
            tt="none"
            className={onKlick ? 'medien-sw' : undefined}
            onClick={
              onKlick
                ? (e) => {
                    e.stopPropagation()
                    onKlick(f)
                  }
                : undefined
            }
            data-schlagwort={f}
          >
            {s.text}
          </Badge>
        )
      })}
      {rest > 0 && (
        <Tooltip
          label={sortiert
            .slice(max)
            .map((s) => s.text)
            .join(' · ')}
          withArrow
        >
          <Text size="xs" c="dimmed">
            +{rest}
          </Text>
        </Tooltip>
      )}
    </Group>
  )
}

/**
 * Standleiste einer Kachel: Ton (vertont / Skript geändert / noch nicht), Fragen und Freigabe. `null` = gilt hier nicht
 * (z. B. Fragen bei Hörtexten in Arbeitsblättern – dort stehen die Aufgaben auf dem Blatt).
 */
export function Standleiste({
  ton,
  tonText,
  tonIcon,
  fragen,
  frei
}: {
  ton: 'ok' | 'veraltet' | 'fehlt' | null
  tonText?: string
  /** Statt des Mikrofons (z. B. Film bei Videodateien und Links) */
  tonIcon?: React.ReactNode
  fragen: number | null
  frei: boolean | null
}): React.JSX.Element {
  return (
    <div className="standleiste" data-standleiste>
      {ton && (
        <span className="standleiste-teil" data-ok={ton === 'ok' || undefined} data-warnung={ton === 'veraltet' || undefined} data-stand-ton={ton}>
          {tonIcon ?? <IconMicrophone size={12} />}
          {tonText ?? (ton === 'ok' ? 'vertont' : ton === 'veraltet' ? 'Skript geändert' : 'nicht vertont')}
        </span>
      )}
      {fragen !== null && (
        <span className="standleiste-teil" data-ok={fragen > 0 || undefined} data-stand-fragen={fragen}>
          <IconQuestionMark size={12} />
          {fragen === 0 ? 'ohne Fragen' : fragen === 1 ? '1 Frage' : `${fragen} Fragen`}
        </span>
      )}
      {frei !== null && <StatusPunkt frei={frei} />}
    </div>
  )
}

/** Eine Hörprobe zur Zeit – über alle Kacheln einer Übersicht */
export function useHoerprobe(): { spielt: string; umschalten: (schluessel: string, datei: string) => Promise<void>; stopp: () => void } {
  const [spielt, setSpielt] = useState('')
  const ton = useRef<HTMLAudioElement | null>(null)
  const stopp = (): void => {
    ton.current?.pause()
    ton.current = null
    setSpielt('')
  }
  useEffect(() => () => void ton.current?.pause(), [])
  const umschalten = async (schluessel: string, datei: string): Promise<void> => {
    if (spielt === schluessel) return stopp()
    stopp()
    try {
      const url = await window.api.audio.read(datei)
      if (!url) throw new Error('Die Aufnahme liegt nicht auf diesem Gerät.')
      const a = new Audio(url)
      a.onended = () => setSpielt('')
      ton.current = a
      setSpielt(schluessel)
      await a.play()
    } catch (err) {
      setSpielt('')
      notifyError(err, 'Abspielen nicht möglich')
    }
  }
  return { spielt, umschalten, stopp }
}

/** Runder Knopf im Bild: anhören / anhalten */
export function ProbeKnopf({ spielt, onKlick }: { spielt: boolean; onKlick: () => void }): React.JSX.Element {
  return (
    <Tooltip label={spielt ? 'Anhalten' : 'Hörprobe'} withArrow>
      <ActionIcon
        radius="xl"
        size="lg"
        variant="filled"
        color={spielt ? 'red' : 'dark'}
        style={{ opacity: 0.9 }}
        onClick={onKlick}
        aria-label={spielt ? 'Anhalten' : 'Hörprobe'}
        data-hoerprobe={spielt ? 'spielt' : 'aus'}
      >
        {spielt ? <IconPlayerStopFilled size={16} /> : <IconPlayerPlayFilled size={16} />}
      </ActionIcon>
    </Tooltip>
  )
}

/** Schlagwörter eines Mediums bearbeiten: KI-Schlagwörter entfernen (bleiben entfernt), eigene hinzufügen */
export function SchlagwortFenster({
  titel,
  eintrag,
  ausDaten,
  onSpeichern,
  onSchliessen
}: {
  titel: string | null
  eintrag: MedienSchlagwoerter | undefined
  /** Schlagwörter aus den Daten (Sprecher, Niveau) – nur Anzeige */
  ausDaten: Schlagwort[]
  onSpeichern: (neu: Pick<MedienSchlagwoerter, 'eigene' | 'entfernt'>) => Promise<void>
  onSchliessen: () => void
}): React.JSX.Element {
  const [eigene, setEigene] = useState<Schlagwort[]>([])
  const [entfernt, setEntfernt] = useState<string[]>([])
  const [text, setText] = useState('')
  const [art, setArt] = useState<SchlagwortArt>('thema')
  const [speichert, setSpeichert] = useState(false)
  useEffect(() => {
    setEigene(eintrag?.eigene ?? [])
    setEntfernt(eintrag?.entfernt ?? [])
    setText('')
  }, [eintrag, titel])

  const hinzu = (): void => {
    const t = text.trim().slice(0, 40)
    if (!t) return
    setEigene([...eigene.filter((s) => swSchluessel(s) !== swSchluessel({ art, text: t })), { art, text: t }])
    setEntfernt(entfernt.filter((k) => k !== swSchluessel({ art, text: t })))
    setText('')
  }
  const ki = eintrag?.ki ?? []

  return (
    <Modal opened={titel !== null} onClose={onSchliessen} title={`Schlagwörter – ${titel ?? ''}`} size="lg" data-schlagwort-fenster>
      <Stack gap="md">
        {SCHLAGWORT_ARTEN.map(({ art: a, name, farbe }) => {
          const daten = ausDaten.filter((s) => s.art === a)
          const vonKi = ki.filter((s) => s.art === a)
          const von = eigene.filter((s) => s.art === a)
          if (!daten.length && !vonKi.length && !von.length) return null
          return (
            <div key={a}>
              <Text size="sm" fw={600} mb={4}>
                {name}
              </Text>
              <Group gap={6}>
                {daten.map((s) => (
                  <Tooltip key={swSchluessel(s)} label="Aus den Angaben des Mediums" withArrow>
                    <Badge color={farbe} variant="outline" tt="none">
                      {s.text}
                    </Badge>
                  </Tooltip>
                ))}
                {vonKi.map((s) => {
                  const k = swSchluessel(s)
                  const weg = entfernt.includes(k)
                  return (
                    <Badge
                      key={k}
                      color={weg ? 'gray' : farbe}
                      variant="light"
                      tt="none"
                      leftSection={<IconSparkles size={11} />}
                      rightSection={
                        <ActionIcon
                          size="xs"
                          variant="transparent"
                          color={weg ? 'gray' : farbe}
                          onClick={() => setEntfernt(weg ? entfernt.filter((x) => x !== k) : [...entfernt, k])}
                          aria-label={weg ? 'Wieder aufnehmen' : 'Entfernen'}
                        >
                          {weg ? <IconPlus size={11} /> : <IconX size={11} />}
                        </ActionIcon>
                      }
                      style={weg ? { textDecoration: 'line-through' } : undefined}
                      data-sw-ki={k}
                    >
                      {s.text}
                    </Badge>
                  )
                })}
                {von.map((s) => (
                  <Badge
                    key={swSchluessel(s)}
                    color={farbe}
                    variant="filled"
                    tt="none"
                    rightSection={
                      <ActionIcon size="xs" variant="transparent" c="white" onClick={() => setEigene(eigene.filter((x) => x !== s))} aria-label="Entfernen">
                        <IconX size={11} />
                      </ActionIcon>
                    }
                  >
                    {s.text}
                  </Badge>
                ))}
              </Group>
            </div>
          )
        })}
        {!ki.length && !eigene.length && !ausDaten.length && (
          <Text size="sm" c="dimmed">
            Noch keine Schlagwörter – die KI ergänzt sie beim Öffnen der Übersicht, oder hier eigene eintragen.
          </Text>
        )}
        <Group align="flex-end" gap="xs">
          <Select
            label="Art"
            data={SCHLAGWORT_ARTEN.map((a) => ({ value: a.art, label: a.name }))}
            value={art}
            onChange={(v) => v && setArt(v as SchlagwortArt)}
            allowDeselect={false}
            w={190}
          />
          <TextInput
            label="Eigenes Schlagwort"
            placeholder="z. B. Schulalltag"
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && hinzu()}
            style={{ flex: 1 }}
            data-sw-neu
          />
          <Button variant="light" onClick={hinzu} leftSection={<IconPlus size={14} />} data-sw-hinzu>
            Hinzufügen
          </Button>
        </Group>
        <Text size="xs" c="dimmed">
          Entfernte KI-Schlagwörter bleiben entfernt, auch wenn die KI nach einer Skriptänderung neu verschlagwortet. Eigene bleiben immer stehen.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onSchliessen}>
            Abbrechen
          </Button>
          <Button
            loading={speichert}
            onClick={() => {
              setSpeichert(true)
              void onSpeichern({ eigene, entfernt })
                .then(onSchliessen, (e: unknown) => notifyError(e, 'Schlagwörter nicht gespeichert'))
                .finally(() => setSpeichert(false))
            }}
            data-sw-speichern
          >
            Speichern
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
