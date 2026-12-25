import { Alert, Anchor, Badge, Button, FileButton, Group, Stack, Text, Textarea } from '@mantine/core'
import { IconCheck, IconFileUpload, IconListNumbers, IconMovie, IconSearch, IconX } from '@tabler/icons-react'
import { amPc } from '../../../shared/plattform'
import { useEffect, useState } from 'react'
import type { UntertitelTreffer } from '@shared/types'
import { sprachName, untertitelSuchSprachen } from '../didactics/untertitelSprache'
import type { VideoSetup, WorksheetMeta } from '../model/types'
import { browserMaterialDienste } from '../generation/originalSources'
import { filmSzenenRecherchieren, szenenAktuell, untertitelLesen } from '../generation/filmSzenen'
import type { AiCall } from '../generation/generate'

/**
 * Szenenliste zum Film (24.12.2026, abgestimmt; generation/filmSzenen.ts): Untertiteldatei einlesen, Szenenliste aus
 * Untertiteln, Inhaltsangabe und Netzquellen bauen lassen, prüfen, ändern, bestätigen – erst dann lässt sich das Blatt
 * erstellen, und die KI stützt Aufgaben und Lösungen nur darauf.
 */
export default function FilmSzenenKarte({
  v,
  meta,
  set
}: {
  v: VideoSetup
  meta: Pick<WorksheetMeta, 'subjectLabel' | 'topic' | 'grade'> & Partial<Pick<WorksheetMeta, 'subjectId' | 'cefrLevel'>>
  set: (p: Partial<VideoSetup>) => void
}): React.JSX.Element {
  const [laeuft, setLaeuft] = useState('')
  const [fehler, setFehler] = useState('')
  const l = v.szenenliste
  const aktuell = szenenAktuell(v)
  const erstellen = async (): Promise<void> => {
    setFehler('')
    setLaeuft('Suche startet …')
    try {
      const d = browserMaterialDienste()
      const neu = await filmSzenenRecherchieren(
        v,
        meta,
        { netzsuche: d.netzsuche ?? (async () => []), laden: d.laden, ai: window.api.ai.structured as AiCall },
        setLaeuft
      )
      set({ szenenliste: neu, szenenBestaetigt: false })
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft('')
    }
  }
  const dateiLesen = async (f: File | null): Promise<void> => {
    if (!f) return
    const text = untertitelLesen(await f.text())
    if (!text) return setFehler('In der Datei stehen keine Untertitel mit Zeitangaben (SRT oder WebVTT).')
    setFehler('')
    set({ untertitel: { name: f.name, text } })
  }
  const [filmLaeuft, setFilmLaeuft] = useState(false)
  // OpenSubtitles (24.12.2026): nur mit hinterlegtem Schlüssel
  const [osDa, setOsDa] = useState(false)
  const [osTreffer, setOsTreffer] = useState<UntertitelTreffer[] | null>(null)
  // Sprache nach Fach und GER-Niveau (25.12.2026, didactics/untertitelSprache.ts); Ersatz-Treffer sind markiert
  const suchSprachen = untertitelSuchSprachen(meta.subjectId ?? '', meta.cefrLevel, v.subtitles)
  const [osErsatz, setOsErsatz] = useState(false)
  const [osLaeuft, setOsLaeuft] = useState<number | 'suche' | null>(null)
  useEffect(() => {
    void window.api.secrets
      .has('opensubtitles')
      .then(setOsDa)
      .catch(() => setOsDa(false))
  }, [])
  const osSuchen = async (): Promise<void> => {
    setFehler('')
    setOsLaeuft('suche')
    try {
      let t = await window.api.sources.untertitelSuche(v.title, suchSprachen.reihe.join(','))
      let ersatz = false
      if (!t.length && suchSprachen.ersatz.length) {
        t = await window.api.sources.untertitelSuche(v.title, suchSprachen.ersatz.join(','))
        ersatz = t.length > 0
      }
      setOsTreffer(t)
      setOsErsatz(ersatz)
      if (!t.length)
        setFehler(
          `OpenSubtitles kennt zu diesem Titel keine Untertitel (${[...suchSprachen.reihe, ...suchSprachen.ersatz]
            .map(sprachName)
            .join(', ')}). Titel mit Jahr probieren, z. B. „Die Welle (2008)“.`
        )
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setOsLaeuft(null)
    }
  }
  const osLaden = async (t: UntertitelTreffer): Promise<void> => {
    setFehler('')
    setOsLaeuft(t.fileId)
    try {
      const d = await window.api.sources.untertitelLaden(t.fileId)
      const text = untertitelLesen(d.text)
      if (!text) return setFehler('Die geladene Datei enthält keine lesbaren Untertitel – bitte einen anderen Treffer wählen.')
      set({ untertitel: { name: `${d.name} (OpenSubtitles, ${sprachName(t.sprache)}${osErsatz ? ', Ersatz' : ''})`, text } })
      setOsTreffer(null)
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setOsLaeuft(null)
    }
  }
  const filmAuswerten = async (): Promise<void> => {
    setFehler('')
    setFilmLaeuft(true)
    try {
      const r = await window.api.sources.filmdatei()
      if (!r) return
      if ('fehler' in r) return setFehler(`Filmdatei: ${r.fehler}`)
      set({ filmprotokoll: { name: r.name, text: r.protokoll } })
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setFilmLaeuft(false)
    }
  }
  return (
    <Stack gap="xs" p="sm" style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 8 }} data-film-szenen>
      <Group justify="space-between">
        <Text size="sm" fw={600}>
          Szenenliste – Grundlage aller Aufgaben zum Film
        </Text>
        {v.szenenBestaetigt && aktuell ? (
          <Badge color="green" leftSection={<IconCheck size={12} />}>
            bestätigt
          </Badge>
        ) : null}
      </Group>
      <Text size="xs" c="dimmed">
        Damit die KI nichts erfindet, entsteht zuerst eine Szenenliste in Filmreihenfolge – aus Untertiteln, der eigenen Inhaltsangabe und Inhaltsangaben aus
        dem Netz (Wikipedia, Filmhefte von bpb/kinofenster). Nach dem Bestätigen stützen sich Aufgaben und Lösungen nur darauf, und eine zweite Prüfung gleicht
        jede Aussage damit ab.
      </Text>
      <Group gap="xs">
        <FileButton onChange={(f) => void dateiLesen(f)} accept=".srt,.vtt,text/vtt,application/x-subrip">
          {(props) => (
            <Button {...props} size="xs" variant="light" leftSection={<IconFileUpload size={14} />} data-untertitel-laden>
              Untertiteldatei (SRT/VTT)
            </Button>
          )}
        </FileButton>
        {v.untertitel && (
          <Badge
            variant="light"
            rightSection={<IconX size={12} style={{ cursor: 'pointer' }} onClick={() => set({ untertitel: undefined })} aria-label="Untertitel entfernen" />}
            data-untertitel-name
          >
            {v.untertitel.name} · {v.untertitel.text.split('\n').length} Abschnitte
          </Badge>
        )}
        {osDa && (
          <Button
            title={`Gesucht wird ${suchSprachen.reihe.map(sprachName).join(', dann ')}${
              suchSprachen.ersatz.length ? ` (Ersatz: ${suchSprachen.ersatz.map(sprachName).join(', ')})` : ''
            } – nach Fach und Sprachniveau`}
            size="xs"
            variant="light"
            leftSection={<IconSearch size={14} />}
            loading={osLaeuft === 'suche'}
            disabled={!v.title.trim()}
            onClick={() => void osSuchen()}
            data-untertitel-suche
          >
            Untertitel suchen ({suchSprachen.reihe.map(sprachName).join('/')})
          </Button>
        )}
        {amPc() && (
          <Button
            size="xs"
            variant="light"
            leftSection={<IconMovie size={14} />}
            loading={filmLaeuft}
            onClick={() => void filmAuswerten()}
            title="Gemini sieht den Film und schreibt ein Sequenzprotokoll; die Datei wird danach bei Google gelöscht. Braucht einen Google-Schlüssel und dauert einige Minuten."
            data-filmdatei
          >
            Filmdatei auswerten
          </Button>
        )}
        {v.filmprotokoll && (
          <Badge
            variant="light"
            color="grape"
            rightSection={<IconX size={12} style={{ cursor: 'pointer' }} onClick={() => set({ filmprotokoll: undefined })} aria-label="Protokoll entfernen" />}
          >
            Protokoll: {v.filmprotokoll.name}
          </Badge>
        )}
        <Button
          size="xs"
          leftSection={<IconListNumbers size={14} />}
          variant={l && aktuell ? 'default' : 'filled'}
          loading={Boolean(laeuft)}
          disabled={!v.title.trim()}
          onClick={() => void erstellen()}
          data-szenen-erstellen
        >
          {l ? 'Szenenliste neu erstellen' : 'Szenenliste erstellen'}
        </Button>
        {laeuft && (
          <Text size="xs" c="dimmed">
            {laeuft}
          </Text>
        )}
      </Group>
      {osTreffer && osTreffer.length > 0 && (
        <Stack gap={4} data-untertitel-treffer>
          <Text size="xs" c="dimmed">
            {osErsatz ? (
              <Text span c="orange" fw={600} size="xs" data-untertitel-ersatz>
                Keine Untertitel auf {suchSprachen.reihe.map(sprachName).join('/')} gefunden – Ersatz: {suchSprachen.ersatz.map(sprachName).join('/')}.{' '}
              </Text>
            ) : null}
            Treffer – zur Fassung passend wählen (Laufzeit/Release wie die gezeigte DVD). Jede geladene Datei zählt gegen das Tageskontingent.
          </Text>
          {osTreffer.slice(0, 8).map((t) => (
            <Group key={t.fileId} gap="xs" wrap="nowrap">
              <Button size="compact-xs" variant="default" loading={osLaeuft === t.fileId} onClick={() => void osLaden(t)}>
                Übernehmen
              </Button>
              <Text size="xs" lineClamp={1}>
                {t.sprache.toUpperCase()} · {t.titel}
                {t.jahr ? ` (${t.jahr})` : ''} · {t.release} · {t.downloads} Downloads{t.hoergeschaedigt ? ' · mit Geräuschen' : ''}
                {t.maschinell ? ' · maschinell übersetzt' : ''}
              </Text>
            </Group>
          ))}
        </Stack>
      )}
      {fehler && (
        <Alert color="red" variant="light">
          {fehler}
        </Alert>
      )}
      {l && !aktuell && (
        <Alert color="orange" variant="light">
          Titel, Abschnitt, Untertitel oder Inhaltsangabe haben sich geändert – bitte die Szenenliste neu erstellen.
        </Alert>
      )}
      {l && aktuell && (
        <Stack gap={6} data-szenenliste>
          {l.hinweise.map((h) => (
            <Text key={h} size="xs" c={h.startsWith('UNGEPRÜFT') ? 'red' : 'orange'} fw={h.startsWith('UNGEPRÜFT') ? 700 : 400}>
              {h}
            </Text>
          ))}
          <Textarea
            label="Szenen in Filmreihenfolge – bitte prüfen und bei Bedarf ändern"
            description="Eine Zeile je Szene. In Klammern die Quellen (U = Untertitel, F = Filmdatei, L = eigene Inhaltsangabe, Q1 … = Fundstellen unten, W = Wissen der KI, ungeprüft)."
            autosize
            minRows={6}
            maxRows={24}
            value={l.text}
            onChange={(e) => set({ szenenliste: { ...l, text: e.currentTarget.value }, szenenBestaetigt: false })}
            data-szenen-text
          />
          {l.quellen.length > 0 && (
            <Stack gap={2}>
              {l.quellen.map((q) => (
                <Text key={q.nr} size="xs">
                  {q.nr}:{' '}
                  {q.url ? (
                    <Anchor href={q.url} target="_blank" size="xs">
                      {q.titel}
                    </Anchor>
                  ) : (
                    q.titel
                  )}
                </Text>
              ))}
            </Stack>
          )}
          <Group>
            <Button
              size="xs"
              color="green"
              leftSection={<IconCheck size={14} />}
              disabled={Boolean(v.szenenBestaetigt) || !l.text.trim()}
              onClick={() => set({ szenenBestaetigt: true })}
              data-szenen-bestaetigen
            >
              {v.szenenBestaetigt ? 'Bestätigt' : l.ungeprueft ? 'Am Film geprüft – bestätigen' : 'Szenenliste bestätigen'}
            </Button>
          </Group>
        </Stack>
      )}
    </Stack>
  )
}
