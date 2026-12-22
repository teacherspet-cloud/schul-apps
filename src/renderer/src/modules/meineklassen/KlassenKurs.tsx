/**
 * Reiter „Vokabeln" und „Grammatik" in „Meine Klassen" (09.10.2026, abgestimmt mit der Lehrkraft): dieselbe Kursseite
 * wie in Sprachenlernen (lernen/kurs/KursSeite.tsx), eingebettet – ohne Wechsel in eine andere App. Gezeigt wird der Kurs
 * der Klasse; hat die Lerngruppe mehrere Kurse, wählt eine kleine Leiste darüber den Kurs.
 */
import { Button, Group, SegmentedControl, Stack, Text } from '@mantine/core'
import { IconPlus, IconSettings } from '@tabler/icons-react'
import { useState } from 'react'
import type { AbschnittStatistik } from '@shared/kursAbschnitte'
import { KursSeite } from '../lernen/kurs/KursSeite'
import { TestPlanenKnopf } from '../lernen/kurs/TestPlanen'
import { KlassenspielKnopf } from '../lernen/klassenspiel/KlassenspielLehrkraft'
import { WeitererKurs } from './WeitererKurs'

interface KursKurz {
  id: string
  titel: string
  kursName?: string
  status: 'offen' | 'beendet'
  abschnitte?: AbschnittStatistik[]
  lernendeNamen?: string[]
}

export function KlassenKurs({
  kurse,
  klassenKurs,
  bereich,
  rechts,
  aktionen,
  geaendert,
  weiter
}: {
  kurse: KursKurz[]
  klassenKurs?: string | null
  bereich: 'vokabeln' | 'grammatik'
  /** Rechts in der Kopfzeile (Lehrwerk-Stand) */
  rechts?: React.ReactNode
  /** Knöpfe je Kurs (z. B. „Ablegen ▾") */
  aktionen?: (kurs: KursKurz) => React.ReactNode
  geaendert: () => void
  /** „+ Weiterer Kurs" (22.12.2026): Lerngruppe und Fach für das Anlegen – nur im Reiter Vokabeln */
  weiter?: { gruppeId: string; fach: string }
}): React.JSX.Element {
  const sortiert = [...kurse].sort((a, b) => (a.id === klassenKurs ? -1 : b.id === klassenKurs ? 1 : a.status === b.status ? 0 : a.status === 'offen' ? -1 : 1))
  const [wahl, setWahl] = useState<string | null>(null)
  const [einstellungen, setEinstellungen] = useState(false)
  const [neu, setNeu] = useState(false)
  const kurs = sortiert.find((k) => k.id === wahl) ?? sortiert[0]
  const weiterKnopf = weiter && (
    <Button size="compact-sm" variant="subtle" leftSection={<IconPlus size={14} />} onClick={() => setNeu(true)} data-weiterer-kurs-knopf>
      Weiterer Kurs
    </Button>
  )
  const weiterFenster = neu && weiter && (
    <WeitererKurs gruppeId={weiter.gruppeId} fach={weiter.fach} schliessen={(id) => (setNeu(false), id && (setWahl(id), geaendert()))} />
  )
  if (!kurs)
    return (
      <Stack gap="xs">
        <Group justify="flex-end">
          {weiterKnopf}
          {rechts}
        </Group>
        <Text c="dimmed" size="sm" data-keine-kurse>
          Noch kein Kurs in dieser Lerngruppe.
        </Text>
        {weiterFenster}
      </Stack>
    )
  return (
    <Stack gap="xs" data-klassen-kurs={kurs.id} data-kurs={kurs.titel} data-kurs-name={kurs.kursName ?? kurs.titel}>
      <Group justify="space-between" gap="xs">
        {sortiert.length > 1 ? (
          <SegmentedControl
            size="xs"
            value={kurs.id}
            onChange={setWahl}
            data={sortiert.map((k) => ({ value: k.id, label: `${k.kursName ?? k.titel}${k.status === 'offen' ? '' : ' (beendet)'}` }))}
            data-klassen-kurs-wahl
          />
        ) : (
          <Text fw={600} size="sm" data-klassen-kurs-titel>
            {kurs.kursName ?? kurs.titel}
          </Text>
        )}
        <Group gap="xs">
          {/* Weiterer Kurs (22.12.2026): Klassenspiel und Test für diesen Kurs – die Knöpfe oben gelten dem Kurs der Klasse */}
          {sortiert.length > 1 && kurs.id !== klassenKurs && kurs.status === 'offen' && (
            <>
              <KlassenspielKnopf key={`ks-${kurs.id}`} kursId={kurs.id} />
              <TestPlanenKnopf key={`tp-${kurs.id}`} kursId={kurs.id} klasse={kurs.kursName ?? kurs.titel} geaendert={geaendert} />
            </>
          )}
          <Button size="compact-sm" variant="subtle" color="gray" leftSection={<IconSettings size={14} />} onClick={() => setEinstellungen(true)} data-kurs-einstellungen-knopf>
            Kurseinstellungen
          </Button>
          {weiterKnopf}
          {aktionen?.(kurs)}
          {rechts}
        </Group>
      </Group>
      <KursSeite
        key={`${kurs.id}-${bereich}`}
        kursId={kurs.id}
        eingebettet
        nurReiter={bereich}
        abschnitte={kurs.abschnitte ? { abschnitte: kurs.abschnitte, namen: kurs.lernendeNamen ?? [] } : undefined}
        geaendert={geaendert}
        einstellungenOffen={einstellungen}
        einstellungenSchliessen={() => setEinstellungen(false)}
      />
      {weiterFenster}
    </Stack>
  )
}
