/**
 * Fragen und Aufgaben zu einem Lernvideo (12.12.2026): while-viewing (nach einer Folie bzw. an einer Zeitmarke – das
 * Video hält an) und after-viewing (nach dem Video), als Auswahlfrage oder offene Aufgabe. Die KI erstellt auf
 * Knopfdruck einen Katalog – auch für schon vorhandene Videos (shared/lernvideoFragen.ts); die Lehrkraft wählt aus und
 * bearbeitet.
 */
import { ActionIcon, Alert, Badge, Button, Card, Checkbox, Group, Loader, Modal, NumberInput, Radio, SegmentedControl, Select, Stack, Switch, Text, Textarea, TextInput, Title } from '@mantine/core'
import { IconPlus, IconRefresh, IconSparkles, IconTrash } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { fragePhase, teileVon, transkriptFuer, zeitSekunden, zeitText, type Kontrollfrage, type Lernvideo, type TranskriptAuftrag } from '@shared/lernvideo'
import { hatZeitangaben, katalogAnfrage, katalogAus, katalogQuelle, KATALOG_MAX, type KatalogRoh, type KatalogWunsch } from '@shared/lernvideoFragen'
import { notifyError, notifySuccess } from '../../shared/util'
import { sprachName, zielsprache } from './drehbuch'

const neueId = (): string => Math.random().toString(36).slice(2, 10)

export interface FragenStand {
  fragen: Record<string, { antworten: number; richtig: number; konten: number }>
}

export function FragenKatalog({
  v,
  setV,
  stand,
  medium = 'video',
  quelleText
}: {
  v: Lernvideo
  setV: (f: (alt: Lernvideo) => Lernvideo) => void
  stand: FragenStand | null
  /** Hörtext-App (12.12.2026): dieselben Fragen zu einem Hörtext – Quelle ist das Skript mit Zeitmarken (`quelleText`) */
  medium?: 'video' | 'hoertext'
  quelleText?: string
}): React.JSX.Element {
  const [kiOffen, setKiOffen] = useState(false)
  const [autoVideo, neuHolen] = useAutoTranskript(v)
  const hoer = medium === 'hoertext'
  const auto: TranskriptAuftrag | undefined = hoer
    ? quelleText?.trim()
      ? { status: 'fertig', fuer: '', quelle: 'skript', text: quelleText, zeit: '' }
      : undefined
    : autoVideo
  const setze = (p: Partial<Lernvideo>): void => setV((alt) => ({ ...alt, ...p }))
  const aendern = (i: number, p: Partial<Kontrollfrage>): void => setV((alt) => ({ ...alt, fragen: alt.fragen.map((f, k) => (k === i ? { ...f, ...p } : f)) }))
  const teile = teileVon(v)
  const zeitArt = v.art !== 'erklaerfilm'
  const neu = (phase: 'waehrend' | 'nach'): Kontrollfrage => ({
    id: neueId(),
    nachSzene: Math.max(0, (v.drehbuch?.length ?? 1) - 1),
    frage: '',
    optionen: ['', '', ''],
    richtig: 0,
    ...(phase === 'nach' ? { phase: 'nach' as const } : zeitArt ? { zeit: 0 } : {})
  })

  return (
    <Card withBorder data-lernvideo-fragen>
      <Group justify="space-between" mb="sm">
        <Group gap="sm">
          <Title order={4}>Fragen und Aufgaben</Title>
          <Switch size="xs" label="für Lernende an" checked={v.fragenAn} onChange={(e) => setze({ fragenAn: e.currentTarget.checked })} data-lernvideo-fragen-schalter />
        </Group>
        <Group gap="xs">
          <Button size="xs" leftSection={<IconSparkles size={14} />} onClick={() => setKiOffen(true)} data-lernvideo-katalog>
            Fragenkatalog mit KI
          </Button>
          <Button
            variant="light"
            size="xs"
            leftSection={<IconPlus size={14} />}
            disabled={v.fragen.length >= KATALOG_MAX}
            onClick={() => setze({ fragen: [...v.fragen, neu('waehrend')], fragenAn: true })}
          >
            Frage
          </Button>
        </Group>
      </Group>
      {!hoer && <TranskriptZeile a={auto} art={v.art} neuHolen={neuHolen} />}
      {!v.fragen.length && (
        <Text size="sm" c="dimmed">
          {hoer
            ? 'Noch keine Fragen. „Fragenkatalog mit KI“ schlägt Fragen während des Hörens (die Aufnahme hält an) und Aufgaben danach vor – aus dem Skript mit seinen Zeitmarken.'
            : 'Noch keine Fragen. „Fragenkatalog mit KI“ schlägt Fragen während des Videos (das Video hält an) und Aufgaben danach vor – aus dem Drehbuch bzw. einem eingefügten Transkript.'}
        </Text>
      )}
      <Stack gap="sm">
        {v.fragen.map((f, i) => {
          const phase = fragePhase(v, f)
          const offen = f.art === 'offen'
          const st = stand?.fragen[f.id]
          return (
            <Card key={f.id} withBorder padding="sm" data-lernvideo-frage={i}>
              <Stack gap={6}>
                <Group gap="xs" wrap="wrap" align="flex-end">
                  <SegmentedControl
                    size="xs"
                    value={phase}
                    onChange={(p) =>
                      aendern(i, p === 'nach' ? { phase: 'nach', zeit: undefined } : { phase: undefined, ...(zeitArt ? { zeit: f.zeit ?? 0 } : {}) })
                    }
                    data={[
                      { value: 'waehrend', label: 'Während' },
                      { value: 'nach', label: 'Danach' }
                    ]}
                    data-frage-phase
                  />
                  <SegmentedControl
                    size="xs"
                    value={offen ? 'offen' : 'mc'}
                    onChange={(a) =>
                      aendern(i, a === 'offen' ? { art: 'offen', optionen: [], richtig: -1 } : { art: undefined, optionen: f.optionen.length ? f.optionen : ['', '', ''], richtig: 0 })
                    }
                    data={[
                      { value: 'mc', label: 'Auswahl' },
                      { value: 'offen', label: 'Offen' }
                    ]}
                    data-frage-art
                  />
                  {phase === 'waehrend' && !zeitArt && (
                    <Select
                      size="xs"
                      w={130}
                      data={(v.drehbuch ?? []).map((_, k) => ({ value: String(k), label: `nach Folie ${k + 1}` }))}
                      value={String(f.nachSzene)}
                      onChange={(x) => x && aendern(i, { nachSzene: Number(x) })}
                      allowDeselect={false}
                      aria-label="Nach Folie"
                    />
                  )}
                  {phase === 'waehrend' && zeitArt && (
                    <>
                      {teile.length > 1 && (
                        <Select
                          size="xs"
                          w={130}
                          data={teile.map((_, k) => ({ value: String(k), label: `Teil ${k + 1}` }))}
                          value={String(f.teil ?? 0)}
                          onChange={(x) => x && aendern(i, { teil: Number(x) || undefined })}
                          allowDeselect={false}
                          aria-label="Teil"
                        />
                      )}
                      <ZeitFeld wert={f.zeit} setzen={(zeit) => aendern(i, { zeit })} />
                    </>
                  )}
                  <ActionIcon ml="auto" variant="subtle" color="red" onClick={() => setze({ fragen: v.fragen.filter((_, k) => k !== i) })} aria-label="Frage entfernen">
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
                <Textarea size="xs" autosize minRows={1} label={offen ? `Aufgabe ${i + 1}` : `Frage ${i + 1}`} value={f.frage} onChange={(e) => aendern(i, { frage: e.currentTarget.value })} />
                {!offen && (
                  <Radio.Group value={String(f.richtig)} onChange={(x) => aendern(i, { richtig: Number(x) })}>
                    <Stack gap={4}>
                      {f.optionen.map((o, k) => (
                        <Group key={k} gap="xs" wrap="nowrap">
                          <Radio value={String(k)} aria-label="richtige Antwort" />
                          <TextInput
                            size="xs"
                            style={{ flex: 1 }}
                            value={o}
                            onChange={(e) => aendern(i, { optionen: f.optionen.map((x, j) => (j === k ? e.currentTarget.value : x)) })}
                            placeholder={`Antwort ${k + 1}`}
                          />
                        </Group>
                      ))}
                    </Stack>
                  </Radio.Group>
                )}
                <TextInput
                  size="xs"
                  label={offen ? 'Erwartung (sehen die Lernenden nach ihrer Antwort)' : 'Erklärung nach der Antwort'}
                  value={f.erklaerung ?? ''}
                  onChange={(e) => aendern(i, { erklaerung: e.currentTarget.value })}
                />
                {st && (
                  <Text size="xs" c="dimmed">
                    {offen ? `${st.antworten}-mal bearbeitet` : `${st.antworten} Antworten, davon ${st.richtig} richtig`}
                    {st.konten ? ` · ${st.konten} Lernende mit Konto` : ''}
                  </Text>
                )}
              </Stack>
            </Card>
          )
        })}
      </Stack>
      {kiOffen && <KatalogFenster v={v} auto={auto} medium={medium} setV={setV} schliessen={() => setKiOffen(false)} />}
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
      onChange={(e) => {
        const t = e.currentTarget.value
        setText(t)
        const s = zeitSekunden(t)
        if (s !== undefined) setzen(s)
      }}
      aria-label="Zeitmarke"
      leftSection={<Text size="xs">bei</Text>}
      data-frage-zeit
    />
  )
}

/**
 * Stand des automatischen Transkripts (12.12.2026): Der Editor speichert ohne die Antwort zu übernehmen – deshalb fragt die
 * Karte selbst nach, solange es läuft bzw. bis der neue Inhalt angekommen ist.
 */
function useAutoTranskript(v: Lernvideo): [TranskriptAuftrag | undefined, () => void] {
  const fuer = v.art === 'erklaerfilm' ? '' : transkriptFuer(v)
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
          // Läuft noch – oder der Auftrag zum neuen Inhalt ist noch nicht eingetragen (Speichern verzögert)
          if (n?.status === 'laeuft' ? versuche < 400 : n?.fuer !== fuer && versuche < 5) t = setTimeout(abfragen, 4000)
        },
        () => undefined
      )
    }
    // Nach dem verzögerten Speichern (700 ms) nachsehen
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

function TranskriptZeile({ a, art, neuHolen }: { a?: TranskriptAuftrag; art: Lernvideo['art']; neuHolen: () => void }): React.JSX.Element | null {
  if (!a) return null
  return (
    <Group gap="xs" mb="xs" wrap="nowrap" data-lernvideo-transkript-stand={a.status}>
      {a.status === 'laeuft' && <Loader size={14} />}
      <Text size="xs" c={a.status === 'fehler' ? 'red' : 'dimmed'} style={{ flex: 1 }}>
        {a.status === 'laeuft'
          ? art === 'link'
            ? 'Transkript wird geholt (Untertitel, sonst sieht Gemini das Video an) …'
            : 'Gemini sieht das Video an und schreibt das Transkript – das kann einige Minuten dauern …'
          : a.status === 'fertig'
            ? `Transkript bereit: ${QUELLE[a.quelle ?? 'untertitel']}. Der Fragenkatalog nutzt es von selbst.`
            : `Kein Transkript: ${a.fehler ?? 'unbekannter Fehler'} – im Fragenkatalog lässt es sich auch von Hand einfügen.`}
      </Text>
      {a.status !== 'laeuft' && (
        <Button size="compact-xs" variant="subtle" leftSection={<IconRefresh size={12} />} onClick={neuHolen} data-lernvideo-transkript-neu>
          {a.status === 'fehler' ? 'Erneut versuchen' : 'Neu holen'}
        </Button>
      )}
    </Group>
  )
}

function KatalogFenster({
  v,
  auto,
  medium,
  setV,
  schliessen
}: {
  v: Lernvideo
  medium: 'video' | 'hoertext'
  auto?: TranskriptAuftrag
  setV: (f: (alt: Lernvideo) => Lernvideo) => void
  schliessen: () => void
}): React.JSX.Element {
  // Automatisch geholtes Transkript (12.12.2026): vorbelegt, wenn die Lehrkraft keins eingefügt hat
  const autoText = auto?.status === 'fertig' ? (auto.text ?? '') : ''
  const sprache = zielsprache(v.ziel.fachId)
  const [w, setW] = useState<KatalogWunsch>({
    phase: 'beides',
    typ: 'gemischt',
    waehrend: v.art === 'erklaerfilm' ? Math.min(4, Math.max(1, (v.drehbuch?.length ?? 4) - 1)) : 4,
    nach: 2,
    sprache: v.sprache === 'ziel' && sprache ? 'ziel' : 'de',
    hinweis: ''
  })
  const [transkript, setTranskript] = useState(v.transkript?.trim() ? v.transkript : autoText)
  const [laeuft, setLaeuft] = useState(false)
  const [vorschlaege, setVorschlaege] = useState<Kontrollfrage[] | null>(null)
  const [wahl, setWahl] = useState<Set<string>>(new Set())
  const mitTranskript = v.art !== 'erklaerfilm' || !v.drehbuch?.length
  const quelle = katalogQuelle({ ...v, transkript })
  const nurNach = !quelle.folien && !quelle.mitZeit

  const erstellen = async (): Promise<void> => {
    setLaeuft(true)
    try {
      const x = { ...v, transkript }
      const roh = await window.api.ai.structured<KatalogRoh>(katalogAnfrage(x, nurNach ? { ...w, phase: 'nach' } : w, sprache, medium))
      const aus = katalogAus(roh, x, w)
      if (!aus.length) throw new Error('Die KI hat keine brauchbaren Fragen geliefert – bitte erneut versuchen (ggf. mit Transkript).')
      setVorschlaege(aus)
      setWahl(new Set(aus.map((f) => f.id)))
    } catch (e) {
      notifyError(e, 'Kein Fragenkatalog')
    } finally {
      setLaeuft(false)
    }
  }

  const uebernehmen = (ersetzen: boolean): void => {
    const neu = (vorschlaege ?? []).filter((f) => wahl.has(f.id))
    setV((alt) => {
      const liste = [...(ersetzen ? [] : alt.fragen), ...neu].slice(0, KATALOG_MAX)
      // Nur ein eigenes (bearbeitetes) Transkript speichern – das automatische bleibt beim Dienst und folgt dem Inhalt
      const eigenes = transkript.trim() && transkript.trim() !== autoText.trim() ? transkript.trim() : undefined
      return { ...alt, fragen: liste, fragenAn: true, ...(mitTranskript ? { transkript: eigenes } : {}) }
    })
    notifySuccess(`${neu.length} ${neu.length === 1 ? 'Frage' : 'Fragen'} übernommen`)
    schliessen()
  }

  return (
    <Modal opened onClose={schliessen} title="Fragenkatalog mit KI" size="xl" data-katalog-fenster>
      {!vorschlaege ? (
        <Stack gap="sm">
          {mitTranskript && (
            <Textarea
              label={medium === 'hoertext' ? 'Skript des Hörtexts (mit Zeitangaben)' : 'Transkript des Videos (mit Zeitangaben)'}
              description={
                autoText && transkript === autoText
                  ? `Automatisch geholt: ${QUELLE[auto?.quelle ?? 'untertitel']}. Änderungen sind möglich.`
                  : auto?.status === 'laeuft'
                    ? 'Das Transkript wird gerade geholt – kurz warten oder selbst einfügen.'
                    : v.art === 'link'
                  ? 'YouTube: unter dem Video „…mehr“ › „Transkript anzeigen“, alles markieren, kopieren und hier einfügen. Mit Zeitangaben gibt es auch Fragen während des Videos.'
                  : 'Text des Videos mit Zeitangaben (z. B. „1:05 …“). Ohne Zeitangaben schlägt die KI nur Aufgaben nach dem Video vor.'
              }
              autosize
              minRows={5}
              maxRows={12}
              value={transkript}
              onChange={(e) => setTranskript(e.currentTarget.value)}
              data-katalog-transkript
            />
          )}
          {mitTranskript && transkript.trim() && !hatZeitangaben(transkript) && (
            <Alert color="yellow" p="xs">
              <Text size="xs">Im Transkript stehen keine Zeitangaben – die KI schlägt deshalb nur Aufgaben nach dem Video vor.</Text>
            </Alert>
          )}
          {mitTranskript && !transkript.trim() && (
            <Alert color="gray" p="xs">
              <Text size="xs">Ohne Transkript kennt die KI nur Titel, Thema und Lernziel – dann nur allgemeine Aufgaben nach dem Video.</Text>
            </Alert>
          )}
          <Group grow align="flex-end">
            <Select
              label="Wann"
              data={[
                { value: 'beides', label: 'Während und danach' },
                { value: 'waehrend', label: 'Nur während (while-viewing)' },
                { value: 'nach', label: 'Nur danach (after-viewing)' }
              ]}
              value={nurNach ? 'nach' : w.phase}
              disabled={nurNach}
              onChange={(p) => p && setW({ ...w, phase: p as KatalogWunsch['phase'] })}
              allowDeselect={false}
              data-katalog-phase
            />
            <Select
              label="Art"
              data={[
                { value: 'gemischt', label: 'Gemischt (während Auswahl, danach offen)' },
                { value: 'mc', label: 'Nur Auswahlfragen' },
                { value: 'offen', label: 'Nur offene Aufgaben' }
              ]}
              value={w.typ}
              onChange={(t) => t && setW({ ...w, typ: t as KatalogWunsch['typ'] })}
              allowDeselect={false}
              data-katalog-typ
            />
          </Group>
          <Group grow align="flex-end">
            {!nurNach && w.phase !== 'nach' && (
              <NumberInput label="Fragen während" min={1} max={10} value={w.waehrend} onChange={(n) => setW({ ...w, waehrend: Number(n) || 1 })} />
            )}
            {w.phase !== 'waehrend' && <NumberInput label="Aufgaben danach" min={1} max={10} value={w.nach} onChange={(n) => setW({ ...w, nach: Number(n) || 1 })} />}
            {sprache && (
              <Select
                label="Sprache der Fragen"
                data={[
                  { value: 'de', label: 'Deutsch' },
                  { value: 'ziel', label: sprachName(sprache) }
                ]}
                value={w.sprache}
                onChange={(s) => s && setW({ ...w, sprache: s as 'de' | 'ziel' })}
                allowDeselect={false}
              />
            )}
          </Group>
          <TextInput
            label="Hinweis an die KI (optional)"
            placeholder="z. B. Schwerpunkt auf den Signalwörtern; eine Aufgabe zum Weiterschreiben"
            value={w.hinweis}
            onChange={(e) => setW({ ...w, hinweis: e.currentTarget.value })}
          />
          <Group justify="flex-end">
            <Button leftSection={<IconSparkles size={16} />} loading={laeuft} onClick={() => void erstellen()} data-katalog-erstellen>
              Fragen vorschlagen
            </Button>
          </Group>
        </Stack>
      ) : (
        <Stack gap="xs">
          <Text size="sm" c="dimmed">
            Auswählen, was übernommen werden soll – danach lässt sich alles bearbeiten.
          </Text>
          {vorschlaege.map((f) => (
            <Card key={f.id} withBorder padding="xs" data-katalog-vorschlag>
              <Checkbox
                checked={wahl.has(f.id)}
                onChange={() =>
                  setWahl((alt) => {
                    const n = new Set(alt)
                    if (n.has(f.id)) n.delete(f.id)
                    else n.add(f.id)
                    return n
                  })
                }
                label={
                  <Stack gap={2}>
                    <Group gap={6}>
                      <Badge size="xs" variant="light" color={fragePhase(v, f) === 'nach' ? 'grape' : 'blue'}>
                        {fragePhase(v, f) === 'nach'
                          ? 'danach'
                          : typeof f.zeit === 'number'
                            ? `bei ${f.teil ? `Teil ${f.teil + 1}, ` : ''}${zeitText(f.zeit)}`
                            : `nach Folie ${f.nachSzene + 1}`}
                      </Badge>
                      <Badge size="xs" variant="outline">
                        {f.art === 'offen' ? 'offen' : 'Auswahl'}
                      </Badge>
                    </Group>
                    <Text size="sm">{f.frage}</Text>
                    {f.art !== 'offen' && (
                      <Text size="xs" c="dimmed">
                        {f.optionen.map((o, k) => (k === f.richtig ? `✓ ${o}` : o)).join(' · ')}
                      </Text>
                    )}
                    {f.art === 'offen' && f.erklaerung && (
                      <Text size="xs" c="dimmed">
                        Erwartung: {f.erklaerung}
                      </Text>
                    )}
                  </Stack>
                }
              />
            </Card>
          ))}
          <Group justify="space-between" mt="xs">
            <Button variant="subtle" onClick={() => setVorschlaege(null)}>
              Zurück
            </Button>
            <Group gap="xs">
              {v.fragen.length > 0 && (
                <Button variant="light" color="orange" disabled={!wahl.size} onClick={() => uebernehmen(true)} data-katalog-ersetzen>
                  Bisherige ersetzen
                </Button>
              )}
              <Button disabled={!wahl.size} onClick={() => uebernehmen(false)} data-katalog-uebernehmen>
                {v.fragen.length ? 'Dazunehmen' : 'Übernehmen'} ({wahl.size})
              </Button>
            </Group>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}
