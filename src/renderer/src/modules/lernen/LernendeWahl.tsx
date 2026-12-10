/**
 * Für wen? Lerngruppe oder einzelne Lernende aus allen eigenen Lerngruppen (03.10.2026) – für
 * Freigaben an die Lern-App (Tafelbilder, Vokabeln). Liefert { lerngruppeId, schueler }.
 */
import { MultiSelect, SegmentedControl, Select, Stack } from '@mantine/core'
import { useEffect, useState } from 'react'
import { holen } from '../onlinetest/serverApi'
import { gruppenAuswahl } from '../../shared/lerngruppenWahl'
import { klasseAusEingabe, sucheLernende, type LernendeEintrag } from '@shared/lernendeSuche'

export interface LernendeAuswahl {
  lerngruppeId: string
  schueler: string[]
}

/**
 * Alle Schülerkonten der Schule für „Einzelne Lernende" (03.10.2026): nach Klasse gruppiert, Klassen
 * mit Lernenden aus eigenen Lerngruppen zuerst. Vorher nur Mitglieder eigener Lerngruppen – wer in
 * keiner stand (z. B. ein neu angelegtes Konto), war nicht zu finden.
 */
export function useAlleLernenden(): { daten: { group: string; items: { value: string; label: string }[] }[]; anzahl: number; geladen: boolean } {
  const [liste, setListe] = useState<{ benutzer: string; name: string; klasse: string; eigen: boolean }[] | null>(null)
  useEffect(() => {
    void holen<{ lernende: { benutzer: string; name: string; klasse: string; eigen: boolean }[] }>('/server/feedback/alle-lernenden').then(
      (d) => setListe(d.lernende),
      () => setListe([])
    )
  }, [])
  const klassen = new Map<string, { eigen: boolean; items: { value: string; label: string }[] }>()
  for (const n of liste ?? []) {
    const k = n.klasse || 'ohne Klasse'
    const e = klassen.get(k) ?? { eigen: false, items: [] }
    e.eigen ||= n.eigen
    e.items.push({ value: n.benutzer, label: n.name })
    klassen.set(k, e)
  }
  const daten = [...klassen.entries()]
    .sort(([a, x], [b, y]) => Number(y.eigen) - Number(x.eigen) || a.localeCompare(b, 'de', { numeric: true }))
    .map(([k, e]) => ({ group: e.eigen ? `${k} (eigene Lerngruppe)` : k, items: e.items.sort((a, b) => a.label.localeCompare(b.label, 'de')) }))
  return { daten, anzahl: liste?.length ?? 0, geladen: liste !== null }
}

export function LernendeWahl({ wahl }: { wahl: (a: LernendeAuswahl | null) => void }): React.JSX.Element {
  const [art, setArt] = useState<'gruppe' | 'einzeln'>('gruppe')
  const [gruppen, setGruppen] = useState<{ id: string; name: string; fach?: string }[]>([])
  const [gruppe, setGruppe] = useState<string | null>(null)
  const [einzelne, setEinzelne] = useState<string[]>([])
  useEffect(() => {
    void holen<{ gruppen: { id: string; name: string; fach?: string }[] }>('/server/lerngruppen').then(
      (d) => setGruppen(d.gruppen),
      () => setGruppen([])
    )
  }, [])
  useEffect(() => {
    if (art === 'gruppe') wahl(gruppe ? { lerngruppeId: gruppe, schueler: [] } : null)
    else wahl(einzelne.length ? { lerngruppeId: '', schueler: einzelne } : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, gruppe, einzelne])
  return (
    <Stack gap="xs">
      <SegmentedControl
        value={art}
        onChange={(v) => (setArt(v as 'gruppe' | 'einzeln'), setEinzelne([]))}
        data={[
          { value: 'gruppe', label: 'Lerngruppe' },
          { value: 'einzeln', label: 'Einzelne Lernende' }
        ]}
      />
      {art === 'gruppe' ? (
        <Select label="Lerngruppe" data={gruppenAuswahl(gruppen)} value={gruppe} onChange={setGruppe} placeholder="wählen …" data-lernende-gruppe />
      ) : (
        <EinzelneLernendeSuche label="Lernende" value={einzelne} onChange={setEinzelne} attribut="data-lernende-einzeln" />
      )}
    </Stack>
  )
}

/**
 * Einzelne Lernende über alle Schülerkonten suchen und mehrere wählen (10.12.2026, Wunsch der Lehrkraft: Arbeitsblatt
 * für einzelne Lernende statt eine ganze Lerngruppe). Suche: Vor-/Nachname in beliebiger Reihenfolge, Umlaute und
 * Akzente egal, Klasse als Suchwort („7b lea"); nennt die Eingabe genau eine Klasse, steht oben „Alle aus 7b hinzufügen".
 * Eigene Lerngruppen zuerst (shared/lernendeSuche.ts).
 */
export function EinzelneLernendeSuche({
  value,
  onChange,
  label = 'oder einzelne Lernende',
  beschreibung,
  attribut,
  style
}: {
  value: string[]
  onChange: (benutzer: string[]) => void
  label?: string
  beschreibung?: string
  /** Zusätzliches data-Attribut am Eingabefeld (für Tests), z. B. „data-zuweisen-einzelne" */
  attribut?: string
  style?: React.CSSProperties
}): React.JSX.Element {
  const [liste, setListe] = useState<LernendeEintrag[] | null>(null)
  const [suche, setSuche] = useState('')
  useEffect(() => {
    void holen<{ lernende: LernendeEintrag[] }>('/server/feedback/alle-lernenden').then(
      (d) => setListe(d.lernende),
      () => setListe([])
    )
  }, [])
  const alle = liste ?? []
  const nachBenutzer = new Map(alle.map((l) => [l.benutzer, l]))
  const beschriftung = (l: LernendeEintrag): string => (l.klasse ? `${l.name} (${l.klasse})` : l.name)
  const klasse = suche.trim() ? klasseAusEingabe(alle, suche) : null
  // Erst nach dem ersten Buchstaben (10.12.2026, Wunsch der Lehrkraft): ohne Eingabe keine Namensliste
  const treffer = suche.trim() ? sucheLernende(alle, suche) : []
  // Gewählte bleiben in den Daten (sonst verschwindet ihr Kärtchen), Treffer dahinter
  const daten = [
    ...(klasse ? [{ value: `klasse:${klasse.klasse}`, label: `Alle aus ${klasse.klasse} hinzufügen (${klasse.lernende.length})` }] : []),
    ...value.flatMap((b) => (nachBenutzer.get(b) ? [{ value: b, label: beschriftung(nachBenutzer.get(b)!) }] : [])),
    ...treffer.filter((l) => !value.includes(l.benutzer)).map((l) => ({ value: l.benutzer, label: beschriftung(l) }))
  ]
  return (
    <MultiSelect
      style={style}
      label={value.length ? `${label} (${value.length})` : label}
      data={daten}
      value={value}
      onChange={(neu) => {
        const k = neu.find((v) => v.startsWith('klasse:'))
        if (k) {
          const kl = k.slice(7)
          onChange([...new Set([...neu.filter((v) => !v.startsWith('klasse:')), ...alle.filter((l) => l.klasse === kl).map((l) => l.benutzer)])])
          setSuche('')
          return
        }
        onChange(neu)
      }}
      searchable
      searchValue={suche}
      onSearchChange={setSuche}
      // Die Auswahl ist schon gefiltert (sucheLernende) – Mantine soll nicht noch einmal filtern
      filter={({ options }) => options}
      clearable
      hidePickedOptions
      maxDropdownHeight={280}
      description={beschreibung}
      placeholder={value.length ? '' : liste === null ? 'lädt …' : liste.length ? 'Name oder Klasse eintippen …' : 'Noch keine Schülerkonten angelegt'}
      nothingFoundMessage={liste === null ? 'lädt …' : suche.trim() ? 'Niemand gefunden' : 'Name oder Klasse eintippen …'}
      {...(attribut ? { [attribut]: true } : {})}
      data-einzelne-suche
      wrapperProps={{ 'data-einzelne-suche-feld': true }}
    />
  )
}
