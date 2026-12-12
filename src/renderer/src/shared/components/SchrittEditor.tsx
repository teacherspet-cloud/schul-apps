/**
 * Schritt-Editor für Lernvideos und Hörtexte (12.12.2026, abgestimmt): Kopf (AppKopf, kompakt) mit „‹ Übersicht“,
 * Titel und Schrittleiste – frei anklickbar, Haken je erledigtem Schritt; Inhalt des Schritts, auf breiten Bildschirmen
 * mit mitlaufender Seitenspalte (Vorschau); unten eine feste Fußleiste „Zurück“ / „Weiter: …“.
 *
 * Der Schritt steht in der Adresse (?schritt=…), damit Neuladen und „Zurück“ des Browsers dort landen.
 * Gespeichert wird weiterhin automatisch (Sache des Editors).
 */
import { Box, Button, Group, Stepper, Text, TextInput } from '@mantine/core'
import { IconArrowLeft, IconArrowRight, IconCheck } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { AppKopf } from './AppKopf'
import { OptionenBereich } from './NurExperte'
import './medien.css'

export interface Schritt {
  id: string
  titel: string
  /** Haken in der Leiste */
  fertig: boolean
  /** Warum (noch) nicht wählbar – leer: wählbar */
  gesperrt?: string
}

/** Aktiver Schritt, in der Adresse gemerkt */
export function useSchritt(schritte: readonly Schritt[], start?: string): [string, (id: string) => void] {
  const ausAdresse = (): string | null => {
    try {
      return new URLSearchParams(window.location.search).get('schritt')
    } catch {
      return null
    }
  }
  const gueltig = (id: string | null | undefined): id is string => Boolean(id && schritte.some((s) => s.id === id && !s.gesperrt))
  const [aktiv, setAktiv] = useState<string>(() => {
    const a = ausAdresse()
    return gueltig(a) ? a : gueltig(start) ? start : schritte[0].id
  })
  useEffect(() => {
    try {
      const u = new URL(window.location.href)
      u.searchParams.set('schritt', aktiv)
      window.history.replaceState(window.history.state, '', u)
    } catch {
      /* ohne Adresse */
    }
  }, [aktiv])
  // Beim Verlassen des Editors den Schritt aus der Adresse nehmen
  useEffect(
    () => () => {
      try {
        const u = new URL(window.location.href)
        u.searchParams.delete('schritt')
        window.history.replaceState(window.history.state, '', u)
      } catch {
        /* ohne Adresse */
      }
    },
    []
  )
  return [aktiv, setAktiv]
}

export function SchrittEditor({
  schritte,
  aktiv,
  setAktiv,
  titel,
  setTitel,
  titelPlatzhalter = 'Titel eingeben',
  zurueck,
  zurueckText = 'Übersicht',
  zurueckData,
  kopfRechts,
  seite,
  fertigKnopf,
  children,
  ...rest
}: {
  schritte: readonly Schritt[]
  aktiv: string
  setAktiv: (id: string) => void
  titel: string
  setTitel: (t: string) => void
  titelPlatzhalter?: string
  zurueck: () => void
  zurueckText?: string
  /** Kennung des Zurück-Knopfs für Tests (z. B. „data-lernvideo-zurueck“) */
  zurueckData?: `data-${string}`
  /** Plaketten/Knöpfe rechts im Kopf */
  kopfRechts?: React.ReactNode
  /** Mitlaufende Seitenspalte (ab 1200 px rechts, sonst unter dem Inhalt) */
  seite?: React.ReactNode
  /** Knopf im letzten Schritt statt „Weiter“ (z. B. „Fertig“) */
  fertigKnopf?: React.ReactNode
  children: React.ReactNode
} & Record<`data-${string}`, string | boolean>): React.JSX.Element {
  const i = Math.max(0, schritte.findIndex((s) => s.id === aktiv))
  const vor = schritte[i - 1]
  const nach = schritte[i + 1]
  const gehe = (id: string): void => {
    setAktiv(id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    document.querySelector('[data-schritt-inhalt]')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }
  return (
    <Box data-schritt-editor={aktiv} {...rest}>
      <AppKopf
        kompakt
        suche={false}
        zusaetze={
          <Button variant="subtle" size="compact-sm" leftSection={<IconArrowLeft size={16} />} onClick={zurueck} data-schritt-zurueck-uebersicht {...(zurueckData ? { [zurueckData]: true } : {})}>
            {zurueckText}
          </Button>
        }
        hauptknopf={kopfRechts}
        links={
          <Stepper
            active={i}
            onStepClick={(n) => !schritte[n]?.gesperrt && gehe(schritte[n].id)}
            size="sm"
            allowNextStepsSelect
            completedIcon={<IconCheck size={14} />}
            data-schritt-leiste
          >
            {schritte.map((s) => (
              <Stepper.Step
                key={s.id}
                label={s.titel}
                completedIcon={<IconCheck size={14} />}
                // Haken auch für spätere Schritte: Mantine zeigt „erledigt“ nur vor dem aktiven – deshalb eigenes Symbol
                icon={s.fertig ? <IconCheck size={14} /> : undefined}
                color={s.fertig ? 'teal' : undefined}
                disabled={Boolean(s.gesperrt)}
                title={s.gesperrt}
                data-schritt={s.id}
                data-schritt-fertig={s.fertig || undefined}
              />
            ))}
          </Stepper>
        }
      />
      <TextInput
        mt="sm"
        size="md"
        variant="filled"
        placeholder={titelPlatzhalter}
        value={titel}
        onChange={(e) => setTitel(e.currentTarget.value)}
        aria-label="Titel"
        styles={{ input: { fontWeight: 700 } }}
        data-schritt-titel
        {...(zurueckData ? { [zurueckData.replace('zurueck', 'titel')]: true } : {})}
      />
      <div className="schritt-raster" data-mit-seite={seite ? true : undefined} data-schritt-inhalt style={{ marginTop: 'var(--mantine-spacing-md)' }}>
        <div style={{ minWidth: 0 }}>
          {/* Standardmodus: „Alle Optionen“ gilt für diesen Schritt */}
          <OptionenBereich key={aktiv}>{children}</OptionenBereich>
        </div>
        {seite && <div className="schritt-seite">{seite}</div>}
      </div>
      <div className="schritt-fuss" data-schritt-fuss>
        <Group justify="space-between" wrap="nowrap">
          {vor ? (
            <Button variant="default" leftSection={<IconArrowLeft size={16} />} onClick={() => gehe(vor.id)} data-schritt-vor>
              Zurück
            </Button>
          ) : (
            <span />
          )}
          {nach ? (
            <Group gap="sm" wrap="nowrap">
              {nach.gesperrt && (
                <Text size="xs" c="dimmed" lineClamp={1}>
                  {nach.gesperrt}
                </Text>
              )}
              <Button rightSection={<IconArrowRight size={16} />} onClick={() => gehe(nach.id)} disabled={Boolean(nach.gesperrt)} data-schritt-weiter>
                Weiter: {nach.titel}
              </Button>
            </Group>
          ) : (
            (fertigKnopf ?? <span />)
          )}
        </Group>
      </div>
    </Box>
  )
}
