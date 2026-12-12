/**
 * Zuordnung eines Lernvideos (12.12.2026, abgestimmt mit der Lehrkraft): Lehrplan-Überthema, Lehrwerk (mit Unit und
 * Abschnitt) und Grammatikform – mehrere je Video. Die Grammatikformen kommen aus der Grammatikliste des Bands
 * (LEHRWERK_GRAMMATIK, auch mit den Bearbeitungen der Fachobleute) und tragen die Katalogkennungen, damit das Video in
 * jedem Band erscheint, der dieselbe Form enthält.
 */
import { Badge, Button, Card, Checkbox, Group, Modal, ScrollArea, SegmentedControl, Select, Stack, Text, TextInput, Title } from '@mantine/core'
import { IconBook2, IconHierarchy2, IconPlus, IconTag, IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { zuordnungSchluessel, zuordnungText, ZUORDNUNGEN_MAX, type LernvideoZuordnung, type Zielgruppe } from '@shared/lernvideo'
import { grammatikBandVon } from '@shared/zeitformSperre'
import type { TextbookMeta } from '@shared/types'
import { LEHRWERK_GRAMMATIK, type LehrwerkGrammatikPunkt } from '../../shared/lehrwerkGrammatik'
import { zielsprache } from './drehbuch'
import { lehrplanThemenFuer } from './themenKi'

type Reiter = 'form' | 'lehrwerk' | 'thema'

const SYMBOL: Record<LernvideoZuordnung['art'], React.ReactNode> = {
  form: <IconHierarchy2 size={12} />,
  lehrwerk: <IconBook2 size={12} />,
  thema: <IconTag size={12} />
}
const FARBE: Record<LernvideoZuordnung['art'], string> = { form: 'grape', lehrwerk: 'blue', thema: 'teal' }

/** Zuordnungen als Plaketten (Liste, Editor) */
export function ZuordnungPlaketten({ liste, entfernen }: { liste: LernvideoZuordnung[]; entfernen?: (i: number) => void }): React.JSX.Element | null {
  if (!liste.length) return null
  return (
    <Group gap={6}>
      {liste.map((z, i) => (
        <Badge
          key={zuordnungSchluessel(z)}
          variant="light"
          color={FARBE[z.art]}
          leftSection={SYMBOL[z.art]}
          rightSection={
            entfernen ? (
              <IconX size={12} style={{ cursor: 'pointer' }} aria-label={`Zuordnung „${zuordnungText(z)}“ entfernen`} onClick={() => entfernen(i)} data-zuordnung-entfernen />
            ) : undefined
          }
          style={{ textTransform: 'none' }}
          title={z.art === 'form' && z.buch ? `${z.buch}${z.unit ? ` › ${z.unit}` : ''}${z.abschnitt ? ` › ${z.abschnitt}` : ''}` : undefined}
          data-zuordnung={z.art}
        >
          {zuordnungText(z)}
        </Badge>
      ))}
    </Group>
  )
}

/** „Green Line 2, Unit 3“ (Lehrwerk-Stand der Lerngruppe) → Band und Unit */
function standAus(text: string | undefined, buecher: TextbookMeta[]): { buch?: string; unit?: string } {
  if (!text) return {}
  const [b, u] = text.split(',').map((x) => x.trim())
  const buch = buecher.find((x) => x.name === b)?.name ?? buecher.find((x) => b && x.name.startsWith(b))?.name
  return { ...(buch ? { buch } : {}), ...(u ? { unit: u } : {}) }
}

export function ZuordnungKarte({
  ziel,
  liste,
  aendern
}: {
  ziel: Zielgruppe
  liste: LernvideoZuordnung[]
  aendern: (neu: LernvideoZuordnung[]) => void
}): React.JSX.Element {
  const [offen, setOffen] = useState(false)
  const dazu = (neu: LernvideoZuordnung[]): void => {
    const schon = new Set(liste.map(zuordnungSchluessel))
    aendern([...liste, ...neu.filter((z) => !schon.has(zuordnungSchluessel(z)))].slice(0, ZUORDNUNGEN_MAX))
  }
  return (
    <Card withBorder data-lernvideo-zuordnung>
      <Group justify="space-between" mb="xs">
        <Title order={4}>Zuordnung</Title>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setOffen(true)} disabled={liste.length >= ZUORDNUNGEN_MAX} data-zuordnung-neu>
          Zuordnen
        </Button>
      </Group>
      {liste.length ? (
        <ZuordnungPlaketten liste={liste} entfernen={(i) => aendern(liste.filter((_, j) => j !== i))} />
      ) : (
        <Text size="sm" c="dimmed">
          Noch keine Zuordnung. Ordne das Video einem Thema des Lehrplans, einem Lehrwerk-Abschnitt oder einer Grammatikform zu – dann erscheint es dort, wo
          die Form bzw. das Thema vorkommt, und lässt sich in der Liste danach filtern.
        </Text>
      )}
      {offen && <ZuordnungFenster ziel={ziel} schon={liste} uebernehmen={(z) => (dazu(z), setOffen(false))} schliessen={() => setOffen(false)} />}
    </Card>
  )
}

function ZuordnungFenster({
  ziel,
  schon,
  uebernehmen,
  schliessen
}: {
  ziel: Zielgruppe
  schon: LernvideoZuordnung[]
  uebernehmen: (z: LernvideoZuordnung[]) => void
  schliessen: () => void
}): React.JSX.Element {
  const sprache = zielsprache(ziel.fachId)
  const [reiter, setReiter] = useState<Reiter>(sprache ? 'form' : 'thema')
  const [buecher, setBuecher] = useState<TextbookMeta[]>([])
  const [buch, setBuch] = useState<string | null>(null)
  const [unit, setUnit] = useState<string | null>(null)
  const [abschnitt, setAbschnitt] = useState<string | null>(null)
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(new Set())
  const [themen, setThemen] = useState<string[] | null>(null)
  const [eigenes, setEigenes] = useState('')
  const schonSchluessel = useMemo(() => new Set(schon.map(zuordnungSchluessel)), [schon])

  useEffect(() => {
    void window.api.textbooks
      .list()
      .then((l) => {
        const passend = sprache ? l.filter((b) => b.language === sprache) : l
        const liste = passend.length ? passend : l
        setBuecher(liste)
        // Vorschlag: Lehrwerk-Stand der Lerngruppe
        const st = standAus(ziel.lehrwerk, liste)
        if (st.buch) setBuch(st.buch)
        if (st.unit) setUnit(st.unit)
      })
      .catch(() => setBuecher([]))
    void lehrplanThemenFuer(ziel).then(setThemen, () => setThemen([]))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const band = buch ? (grammatikBandVon(buch) ?? (LEHRWERK_GRAMMATIK[buch] ? buch : undefined)) : undefined
  const meta = buecher.find((b) => b.name === buch)
  const units = band ? Object.keys(LEHRWERK_GRAMMATIK[band]) : (meta?.units.map((u) => u.name) ?? [])
  const abschnitte = unit
    ? band
      ? Object.keys(LEHRWERK_GRAMMATIK[band]?.[unit] ?? {}).filter(Boolean)
      : (meta?.units.find((u) => u.name === unit)?.sections.map((s) => s.name) ?? [])
    : []

  // Grammatikpunkte: gewählte Unit (und Abschnitt), sonst der ganze Band
  const punkte = useMemo(() => {
    if (!band) return [] as { p: LehrwerkGrammatikPunkt; unit: string; abschnitt: string; schluessel: string }[]
    const aus: { p: LehrwerkGrammatikPunkt; unit: string; abschnitt: string; schluessel: string }[] = []
    for (const [u, st] of Object.entries(LEHRWERK_GRAMMATIK[band] ?? {})) {
      if (unit && u !== unit) continue
      for (const [a, ps] of Object.entries(st)) {
        if (abschnitt && a !== abschnitt) continue
        ps.forEach((p, i) => aus.push({ p, unit: u, abschnitt: a, schluessel: `${u}|${a}|${i}` }))
      }
    }
    return aus
  }, [band, unit, abschnitt])

  const formVon = (x: (typeof punkte)[number]): LernvideoZuordnung => ({
    art: 'form',
    text: x.p.text,
    kennungen: x.p.t,
    ...(buch ? { buch } : {}),
    unit: x.unit,
    ...(x.abschnitt ? { abschnitt: x.abschnitt } : {})
  })

  const umschalten = (k: string): void =>
    setGewaehlt((alt) => {
      const n = new Set(alt)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })

  const lehrwerkWahl = (
    <Group grow align="flex-end">
      <Select
        label="Lehrwerk"
        placeholder={buecher.length ? 'Band wählen' : 'Keine Lehrwerke vorhanden'}
        data={buecher.map((b) => b.name)}
        value={buch}
        onChange={(b) => (setBuch(b), setUnit(null), setAbschnitt(null), setGewaehlt(new Set()))}
        searchable
        data-zuordnung-buch
      />
      <Select
        label="Unit / Kapitel"
        placeholder="alle"
        clearable
        data={units}
        value={unit}
        disabled={!buch}
        onChange={(u) => (setUnit(u), setAbschnitt(null), setGewaehlt(new Set()))}
        data-zuordnung-unit
      />
      <Select
        label="Abschnitt"
        placeholder="alle"
        clearable
        data={abschnitte}
        value={abschnitt}
        disabled={!abschnitte.length}
        onChange={(a) => (setAbschnitt(a), setGewaehlt(new Set()))}
        data-zuordnung-abschnitt
      />
    </Group>
  )

  return (
    <Modal opened onClose={schliessen} title="Lernvideo zuordnen" size="lg" data-zuordnung-fenster>
      <Stack gap="sm">
        <SegmentedControl
          fullWidth
          value={reiter}
          onChange={(r) => setReiter(r as Reiter)}
          data={[
            { value: 'form', label: 'Grammatikform' },
            { value: 'lehrwerk', label: 'Lehrwerk-Abschnitt' },
            { value: 'thema', label: 'Thema (Lehrplan)' }
          ]}
          data-zuordnung-reiter
        />

        {reiter === 'form' && (
          <>
            {lehrwerkWahl}
            {buch && !band && <Text size="sm" c="dimmed">Zu diesem Band ist keine Grammatikliste hinterlegt (App „Grammatikformen“).</Text>}
            {band && (
              <ScrollArea.Autosize mah={320} type="auto">
                <Stack gap={4} data-zuordnung-formen>
                  {punkte.map((x) => {
                    const z = formVon(x)
                    const da = schonSchluessel.has(zuordnungSchluessel(z))
                    return (
                      <Checkbox
                        key={x.schluessel}
                        checked={da || gewaehlt.has(x.schluessel)}
                        disabled={da}
                        onChange={() => umschalten(x.schluessel)}
                        label={
                          <Group gap={6} wrap="nowrap">
                            <Text size="sm">{x.p.text}</Text>
                            {!unit && (
                              <Text size="xs" c="dimmed">
                                {x.unit}
                                {x.abschnitt ? ` › ${x.abschnitt}` : ''}
                              </Text>
                            )}
                            {x.p.w && (
                              <Badge size="xs" variant="outline">
                                Wiederholung
                              </Badge>
                            )}
                            {da && (
                              <Badge size="xs" color="gray">
                                schon zugeordnet
                              </Badge>
                            )}
                          </Group>
                        }
                        data-zuordnung-form={x.p.text}
                      />
                    )
                  })}
                  {!punkte.length && (
                    <Text size="sm" c="dimmed">
                      Hier steht keine Grammatik.
                    </Text>
                  )}
                </Stack>
              </ScrollArea.Autosize>
            )}
            <Group justify="flex-end">
              <Button
                disabled={!gewaehlt.size}
                onClick={() => uebernehmen(punkte.filter((x) => gewaehlt.has(x.schluessel)).map(formVon))}
                data-zuordnung-uebernehmen
              >
                {gewaehlt.size > 1 ? `${gewaehlt.size} Formen zuordnen` : 'Form zuordnen'}
              </Button>
            </Group>
          </>
        )}

        {reiter === 'lehrwerk' && (
          <>
            {lehrwerkWahl}
            <Text size="xs" c="dimmed">
              Ohne Unit gilt das Video für den ganzen Band, ohne Abschnitt für die ganze Unit.
            </Text>
            <Group justify="flex-end">
              <Button
                disabled={!buch}
                onClick={() => uebernehmen([{ art: 'lehrwerk', buch: buch!, ...(unit ? { unit } : {}), ...(abschnitt ? { abschnitt } : {}) }])}
                data-zuordnung-uebernehmen
              >
                Zuordnen
              </Button>
            </Group>
          </>
        )}

        {reiter === 'thema' && (
          <>
            <Text size="sm" c="dimmed">
              Themen des Lehrplans für {ziel.fach}, Klasse {ziel.jahrgang}
              {ziel.bundeslandId ? '' : ' (kein Bundesland gewählt – bitte unter „Zielgruppe“ eintragen)'}:
            </Text>
            {themen === null ? (
              <Text size="sm">Lädt …</Text>
            ) : (
              <ScrollArea.Autosize mah={280} type="auto">
                <Stack gap={4} data-zuordnung-themen>
                  {themen.map((t) => {
                    const z: LernvideoZuordnung = { art: 'thema', name: t, fachId: ziel.fachId, jahrgang: ziel.jahrgang }
                    const da = schonSchluessel.has(zuordnungSchluessel(z))
                    return (
                      <Checkbox key={t} checked={da || gewaehlt.has(t)} disabled={da} onChange={() => umschalten(t)} label={t} data-zuordnung-thema={t} />
                    )
                  })}
                  {!themen.length && (
                    <Text size="sm" c="dimmed">
                      Für diese Angaben sind keine Lehrplan-Themen hinterlegt.
                    </Text>
                  )}
                </Stack>
              </ScrollArea.Autosize>
            )}
            <TextInput
              label="Oder eigenes Thema"
              placeholder="z. B. Thema aus dem schulinternen Curriculum"
              value={eigenes}
              onChange={(e) => setEigenes(e.currentTarget.value)}
              maxLength={120}
              data-zuordnung-eigenes
            />
            <Group justify="flex-end">
              <Button
                disabled={!gewaehlt.size && !eigenes.trim()}
                onClick={() =>
                  uebernehmen(
                    [...(themen ?? []).filter((t) => gewaehlt.has(t)), ...(eigenes.trim() ? [eigenes.trim()] : [])].map((name) => ({
                      art: 'thema' as const,
                      name,
                      fachId: ziel.fachId,
                      jahrgang: ziel.jahrgang
                    }))
                  )
                }
                data-zuordnung-uebernehmen
              >
                Zuordnen
              </Button>
            </Group>
          </>
        )}
      </Stack>
    </Modal>
  )
}
