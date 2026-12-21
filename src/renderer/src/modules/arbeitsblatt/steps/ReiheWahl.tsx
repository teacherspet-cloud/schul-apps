/**
 * „Gehört zur Unterrichtsreihe" im ersten Schritt des Arbeitsblatts (abgestimmt 21.12.2026, „Reihe wählbar"). Nur mit
 * dem Schul-Apps-Server (dort liegen die Reihen). Vorausgewählt: die zuletzt geänderte Reihe des Fachs, die zur
 * gewählten Lerngruppe gehört – solange die Lehrkraft nichts selbst gewählt oder abgewählt hat.
 */
import { Loader, Select, Text } from '@mantine/core'
import { useEffect, useRef, useState } from 'react'
import type { Reihe } from '@shared/reihe'
import { aufServer } from '../../../shared/plattform'
import { holen } from '../../onlinetest/serverApi'
import { notifyError } from '../../../shared/util'
import { heuteIso, reiheKontext, type ReiheBezug } from '../generation/reiheKontext'

interface ReiheKurz {
  id: string
  titel: string
  fachId: string
  oberthema?: string
  grade?: number
  lerngruppen?: string[]
  schritte: number
  geaendert: string
}

/** Passende Reihe zur Lerngruppe (zuletzt geändert zuerst) – exportiert für Tests */
export function reiheFuerGruppe(reihen: ReiheKurz[], fachId: string, gruppeId: string | undefined): ReiheKurz | null {
  if (!gruppeId) return null
  return reihen.filter((r) => r.fachId === fachId && r.lerngruppen?.includes(gruppeId)).sort((a, b) => b.geaendert.localeCompare(a.geaendert))[0] ?? null
}

export function ReiheWahl({
  wert,
  fachId,
  grade,
  gruppeId,
  onWahl
}: {
  wert?: ReiheBezug
  fachId: string
  grade: number
  gruppeId?: string
  onWahl: (r: ReiheBezug | undefined) => void
}): React.JSX.Element | null {
  const [reihen, setReihen] = useState<ReiheKurz[] | null>(null)
  const [laedt, setLaedt] = useState(false)
  // Hat die Lehrkraft selbst gewählt oder abgewählt, wählt die App nichts mehr vor
  const selbst = useRef(Boolean(wert))
  // Nach dem Laden mit dem AKTUELLEN Stand melden – sonst überschriebe die Antwort, was inzwischen geändert wurde
  const melden = useRef(onWahl)
  melden.current = onWahl
  useEffect(() => {
    if (!aufServer()) return
    holen<{ reihen: ReiheKurz[] }>('/server/reihen').then(
      (d) => setReihen(d.reihen.filter((r) => r.schritte > 0 || r.oberthema)),
      () => setReihen([])
    )
  }, [])
  const waehlen = async (id: string | null, vonHand: boolean): Promise<void> => {
    if (vonHand) selbst.current = true
    if (!id) return melden.current(undefined)
    setLaedt(true)
    try {
      const { reihe } = await holen<{ reihe: Reihe }>(`/server/reihen/${encodeURIComponent(id)}`)
      melden.current({ id, titel: reihe.titel.trim() || 'Reihe ohne Titel', kontext: reiheKontext(reihe, heuteIso()) })
    } catch (e) {
      notifyError(e, 'Unterrichtsreihe nicht geladen')
    } finally {
      setLaedt(false)
    }
  }
  // Vorauswahl zur Lerngruppe
  useEffect(() => {
    if (!reihen || selbst.current || wert) return
    const r = reiheFuerGruppe(reihen, fachId, gruppeId)
    if (r) void waehlen(r.id, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reihen, fachId, gruppeId])
  if (!aufServer() || !reihen?.length) return null
  // Reihen des Fachs zuerst, der eigene Jahrgang vor anderen
  const rang = (r: ReiheKurz): number => (r.fachId === fachId ? 2 : 0) + (r.grade === grade ? 1 : 0)
  const liste = [...reihen].sort((a, b) => rang(b) - rang(a) || b.geaendert.localeCompare(a.geaendert))
  const daten = liste.map((r) => ({ value: r.id, label: `${r.titel}${r.grade ? ` · Kl. ${r.grade}` : ''}` }))
  if (wert && !daten.some((d) => d.value === wert.id)) daten.unshift({ value: wert.id, label: wert.titel })
  return (
    <div data-reihe-wahl>
      <Select
        label="Gehört zur Unterrichtsreihe (optional)"
        description="Die KI kennt dann die Lernziele der Reihe, knüpft an das Behandelte an und nimmt Späteres nicht vorweg."
        placeholder="Keine"
        clearable
        searchable
        data={daten}
        value={wert?.id ?? null}
        onChange={(v) => void waehlen(v, true)}
        rightSection={laedt ? <Loader size={14} /> : undefined}
        comboboxProps={{ withinPortal: true }}
        data-reihe-select
      />
      {wert && !laedt && (
        <Text size="xs" c="dimmed" mt={4} data-reihe-uebernommen>
          {wert.kontext.split('\n').find((z) => z.startsWith('Diese Stunde')) ?? 'Lernziele und Ablauf der Reihe gehen an die KI.'}
        </Text>
      )}
    </div>
  )
}
