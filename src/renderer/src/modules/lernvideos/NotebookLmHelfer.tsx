/**
 * NotebookLM mit möglichst wenig Handgriffen (10.12.2026, Wunsch der Lehrkraft: „am besten im Browser"):
 *  1. „In NotebookLM erstellen": Steuerungstext in die Zwischenablage, NotebookLM in neuem Tab öffnen.
 *  2. Rückweg in Edge/Chrome: Der Download-Ordner wird EINMAL verbunden (File System Access API, Griff in IndexedDB,
 *     nur Lesen). Nach Schritt 1 sieht die App dort nach neuen MP4-Dateien und lädt das fertige Video selbst hoch.
 *     Andere Browser (Firefox, Safari, iPad): Datei auf die Karte ziehen oder auswählen.
 * Ein Eintragen direkt IN die NotebookLM-Seite ginge nur mit einer Browser-Erweiterung (Webseiten dürfen nicht in fremde
 * Seiten schreiben); NotebookLM hat keine offizielle Video-Schnittstelle (Stand 12/2026).
 */
import { Alert, Button, Group, Loader, Stack, Text } from '@mantine/core'
import { IconExternalLink, IconFolder, IconPlayerStop } from '@tabler/icons-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyError, notifySuccess } from '../../shared/util'
import { griffLesen, griffSpeichern, neuesVideo, ordnerMoeglich, type OrdnerGriff } from './downloadOrdner'

/* ---------------------------------------------------------------- Oberfläche */

export function NotebookLmHelfer({ steuertext, uebernehmen }: { steuertext: string; uebernehmen: (f: File) => Promise<boolean> }): React.JSX.Element {
  const [griff, setGriff] = useState<OrdnerGriff | null>(null)
  const [wartetSeit, setWartetSeit] = useState<number | null>(null)
  const [laedt, setLaedt] = useState(false)
  const groessen = useRef(new Map<string, number>())
  const moeglich = ordnerMoeglich()

  useEffect(() => {
    if (moeglich) void griffLesen().then(setGriff)
  }, [moeglich])

  const verbinden = async (): Promise<void> => {
    try {
      const g = (await (window as unknown as { showDirectoryPicker: (o: object) => Promise<OrdnerGriff> }).showDirectoryPicker({
        id: 'schulapps-downloads',
        mode: 'read',
        startIn: 'downloads'
      })) as OrdnerGriff
      // Merken für später; klappt das nicht (z. B. privates Fenster), gilt die Verbindung nur bis zum Neuladen
      await griffSpeichern(g).catch(() => undefined)
      setGriff(g)
      notifySuccess(`Ordner „${g.name}" verbunden – neue Videos von NotebookLM übernimmt die App selbst.`)
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') notifyError(e, 'Ordner nicht verbunden')
    }
  }

  const trennen = async (): Promise<void> => {
    await griffSpeichern(null).catch(() => undefined)
    setGriff(null)
    setWartetSeit(null)
  }

  const erstellen = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(steuertext)
    } catch {
      // Ohne Zwischenablage bleibt der Text zum Markieren darunter stehen
    }
    // Leserecht für den Ordner (nach einem Neustart des Browsers fragt er einmal nach – braucht einen Klick)
    if (griff) {
      try {
        const st = (await griff.queryPermission?.({ mode: 'read' })) ?? 'granted'
        const ok = st === 'granted' || (await griff.requestPermission?.({ mode: 'read' })) === 'granted'
        if (ok) {
          groessen.current = new Map()
          setWartetSeit(Date.now())
        }
      } catch {
        // dann eben ohne Beobachten
      }
    }
    window.open('https://notebooklm.google.com/', '_blank', 'noopener')
    notifySuccess('Steuerungstext kopiert – in NotebookLM bei „Video-Übersicht" › „Anpassen" mit Strg+V einfügen.')
  }

  const abfragen = useCallback(async (): Promise<void> => {
    if (!griff || wartetSeit === null || laedt) return
    try {
      const f = await neuesVideo(griff, wartetSeit, groessen.current)
      if (!f) return
      setLaedt(true)
      const ok = await uebernehmen(f)
      if (ok) setWartetSeit(null)
      else groessen.current.delete(f.name)
    } catch (e) {
      notifyError(e, 'Download-Ordner nicht lesbar')
      setWartetSeit(null)
    } finally {
      setLaedt(false)
    }
  }, [griff, wartetSeit, laedt, uebernehmen])

  // Alle 4 s nachsehen; beim Zurückkehren in den Tab sofort (Hintergrund-Tabs werden gedrosselt)
  useEffect(() => {
    if (wartetSeit === null) return
    const t = setInterval(() => void abfragen(), 4000)
    const sichtbar = (): void => void (document.visibilityState === 'visible' && abfragen())
    document.addEventListener('visibilitychange', sichtbar)
    window.addEventListener('focus', sichtbar)
    // Höchstens 3 Stunden warten
    const ende = setTimeout(() => setWartetSeit(null), 3 * 3_600_000)
    return () => {
      clearInterval(t)
      clearTimeout(ende)
      document.removeEventListener('visibilitychange', sichtbar)
      window.removeEventListener('focus', sichtbar)
    }
  }, [wartetSeit, abfragen])

  return (
    <Stack gap="xs" mt="sm" data-lernvideo-nlm-helfer>
      <Group gap="xs">
        <Button leftSection={<IconExternalLink size={16} />} onClick={() => void erstellen()} data-lernvideo-nlm-erstellen>
          In NotebookLM erstellen
        </Button>
        {moeglich && !griff && (
          <Button variant="light" leftSection={<IconFolder size={16} />} onClick={() => void verbinden()} data-lernvideo-nlm-ordner>
            Download-Ordner verbinden (einmalig)
          </Button>
        )}
      </Group>
      {wartetSeit !== null && (
        <Alert color="blue" p="xs" data-lernvideo-nlm-wartet>
          <Group gap="xs" wrap="nowrap" justify="space-between">
            <Group gap="xs" wrap="nowrap">
              <Loader size="xs" />
              <Text size="sm">
                {laedt
                  ? 'Video gefunden – wird hochgeladen …'
                  : `Warte auf das Video aus NotebookLM im Ordner „${griff?.name}" … In NotebookLM nach dem Erstellen beim Video „⋮" › „Herunterladen" wählen.`}
              </Text>
            </Group>
            {!laedt && (
              <Button size="compact-xs" variant="subtle" leftSection={<IconPlayerStop size={12} />} onClick={() => setWartetSeit(null)}>
                Nicht mehr warten
              </Button>
            )}
          </Group>
        </Alert>
      )}
      <Text size="xs" c="dimmed">
        {moeglich
          ? griff
            ? `Download-Ordner „${griff.name}" ist verbunden: Nach „In NotebookLM erstellen" übernimmt die App das heruntergeladene Video selbst. `
            : 'Tipp: Mit dem verbundenen Download-Ordner holt die App das fertige Video selbst ab (nur Lesen, nur dieser Ordner). '
          : 'In diesem Browser das heruntergeladene Video auf die Karte „Videodatei" ziehen oder dort auswählen. In Edge und Chrome kann die App es auch selbst aus dem Download-Ordner holen. '}
        {griff && (
          <Text span size="xs" c="blue" style={{ cursor: 'pointer' }} onClick={() => void trennen()}>
            Ordner trennen
          </Text>
        )}
      </Text>
    </Stack>
  )
}
