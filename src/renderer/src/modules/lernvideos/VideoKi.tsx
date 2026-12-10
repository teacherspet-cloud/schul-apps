/**
 * Video-KI im Lernvideo-Editor (Etappe 3, 10.12.2026; services/video/videoKi.ts):
 *  - Sprecher-Avatar (HeyGen): spricht lippensynchron die geprüfte Vertonung, erscheint auf der Abspielseite vor den
 *    Folien in der Ecke. Kostenpflichtig – die Schätzung steht auf dem Knopf, der den Auftrag startet.
 *  - Anschauungsclip (Gemini Omni): wenige Sekunden stummes Anschauungsmaterial zu einer Folie.
 * Über den Schlüssel der Schule prüft der Server das Monatsbudget der Lehrkraft (server/kiNutzung.ts).
 */
import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Image,
  Loader,
  Modal,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  Title,
  UnstyledButton
} from '@mantine/core'
import { IconMovie, IconTrash, IconUserCircle } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { CLIP_SEKUNDEN, clipVorschlag, dauerText, euroText, sprecherBereit, sprecherVeraltet, videoKosten, type Lernvideo, type Szene } from '@shared/lernvideo'
import { notifyError, notifySuccess } from '../../shared/util'

type Avatar = { id: string; name: string; geschlecht?: string; vorschauBild?: string }

/** Schlüssel vorhanden (eigener oder von der Schule freigegeben)? */
function useSchluessel(name: 'heygen' | 'google'): boolean | null {
  const [da, setDa] = useState<boolean | null>(null)
  useEffect(() => {
    void window.api.secrets.has(name).then(setDa, () => setDa(false))
  }, [name])
  return da
}

/** Übernimmt die Felder, die dem Dienst gehören (Sprecher, Clips), in den Stand des Editors */
export function dienstFelder(alt: Lernvideo, x: Lernvideo): Lernvideo {
  const clips = new Map((x.drehbuch ?? []).map((s) => [s.id, s.clip]))
  const { sprecher: _s, ...rest } = alt
  return {
    ...rest,
    ...(x.sprecher ? { sprecher: x.sprecher } : {}),
    ...(alt.drehbuch
      ? {
          drehbuch: alt.drehbuch.map(({ clip: _c, ...s }) => {
            const c = clips.get(s.id)
            return c ? { ...s, clip: c } : s
          })
        }
      : {})
  }
}

export function SprecherKarte({
  v,
  tonVeraltet,
  onVideo,
  speichern
}: {
  v: Lernvideo
  tonVeraltet: boolean
  onVideo: (x: Lernvideo) => void
  /** Stand des Editors sofort speichern (der Dienst liest das gespeicherte Video) */
  speichern: () => Promise<void>
}): React.JSX.Element {
  const schluessel = useSchluessel('heygen')
  const [wahlOffen, setWahlOffen] = useState(false)
  const [avatare, setAvatare] = useState<Avatar[] | null>(null)
  const [laedt, setLaedt] = useState(false)
  const [gewaehlt, setGewaehlt] = useState<Avatar | null>(null)
  const [startet, setStartet] = useState(false)
  const s = v.sprecher
  const sekunden = Math.ceil(v.ton?.sekunden ?? 0)
  const euro = videoKosten('heygen', sekunden)
  const onVideoRef = useRef(onVideo)
  onVideoRef.current = onVideo

  // Laufenden Auftrag abfragen: sofort, dann alle 20 s
  const laeuft = s?.status === 'laeuft'
  useEffect(() => {
    if (!laeuft) return
    let weg = false
    const abfragen = (): void => {
      void window.api.lernvideos.sprecherStand(v.id).then(
        (x) => {
          if (weg) return
          onVideoRef.current(x)
          if (x.sprecher?.status === 'fertig') notifySuccess('Der Sprecher-Avatar ist fertig.')
        },
        (e) => !weg && notifyError(e, 'Stand des Avatars nicht abrufbar')
      )
    }
    abfragen()
    const t = setInterval(abfragen, 20_000)
    return () => {
      weg = true
      clearInterval(t)
    }
  }, [laeuft, v.id])

  const avatareLaden = async (): Promise<void> => {
    setWahlOffen(true)
    if (avatare) return
    setLaedt(true)
    try {
      setAvatare(await window.api.lernvideos.avatare())
    } catch (e) {
      notifyError(e, 'Avatare nicht abrufbar')
      setWahlOffen(false)
    } finally {
      setLaedt(false)
    }
  }

  const starten = async (): Promise<void> => {
    if (!gewaehlt) return
    setStartet(true)
    try {
      await speichern()
      const r = await window.api.lernvideos.sprecherStarten(
        v.id,
        { id: gewaehlt.id, name: gewaehlt.name, ...(gewaehlt.vorschauBild ? { vorschauBild: gewaehlt.vorschauBild } : {}) },
        euro
      )
      onVideo(r.video)
      setWahlOffen(false)
      notifySuccess('Auftrag an HeyGen übergeben – das dauert meist einige Minuten.')
    } catch (e) {
      notifyError(e, 'Avatar nicht gestartet')
    } finally {
      setStartet(false)
    }
  }

  const entfernen = async (): Promise<void> => {
    try {
      onVideo(await window.api.lernvideos.sprecherEntfernen(v.id))
    } catch (e) {
      notifyError(e, 'Avatar nicht entfernt')
    }
  }

  const bereit = sprecherBereit(v)
  const veraltet = sprecherVeraltet(v)
  return (
    <Card withBorder data-lernvideo-sprecher={s?.status ?? 'kein'}>
      <Group justify="space-between" mb="xs">
        <Title order={4}>Sprecher-Avatar (optional)</Title>
        {bereit && <Badge color="teal">fertig</Badge>}
      </Group>
      <Text size="sm" c="dimmed" mb="sm">
        Ein Avatar von HeyGen spricht genau deine geprüfte Vertonung – lippensynchron, ohne neuen Text. Auf der Seite für Lernende steht er vor den Folien in
        der Ecke und lässt sich dort ausblenden; Kontrollfragen und Kapitel bleiben. Nur fertige Avatare des Anbieters, keine echten Personen.
      </Text>
      {schluessel === false && (
        <Alert color="gray" mb="sm">
          Dafür braucht es einen HeyGen-Schlüssel – eigener unter Einstellungen › Lernvideos, oder von der Schule freigegeben.
        </Alert>
      )}
      {!v.ton ? (
        <Text size="sm">Zuerst das Drehbuch freigeben und vertonen.</Text>
      ) : tonVeraltet ? (
        <Text size="sm">Erst neu vertonen – der Avatar spricht die aktuelle Aufnahme.</Text>
      ) : (
        <Stack gap="xs">
          {laeuft && (
            <Group gap="xs" data-lernvideo-sprecher-laeuft>
              <Loader size="xs" />
              <Text size="sm">HeyGen erzeugt den Avatar „{s!.avatarName}“ … (meist einige Minuten; du kannst weiterarbeiten oder die App schließen)</Text>
            </Group>
          )}
          {s?.status === 'fehler' && (
            <Alert color="red" title="Der Avatar ist nicht entstanden">
              {s.fehler}
            </Alert>
          )}
          {veraltet && (
            <Alert color="orange" data-lernvideo-sprecher-veraltet>
              Die Vertonung wurde erneuert – der Avatar passt nicht mehr dazu und wird nicht gezeigt. Bitte neu erzeugen.
            </Alert>
          )}
          {bereit && s && (
            <Group gap="sm">
              {s.vorschauBild && <Image src={s.vorschauBild} w={56} h={56} radius="md" alt="" aria-hidden />}
              <Text size="sm">
                {s.avatarName} · {dauerText(s.tonSekunden)}
              </Text>
            </Group>
          )}
          <Group gap="xs">
            {!laeuft && (
              <Button
                variant="light"
                leftSection={<IconUserCircle size={16} />}
                onClick={() => void avatareLaden()}
                disabled={schluessel === false}
                data-lernvideo-avatar-waehlen
              >
                {s && s.status !== 'fehler' ? 'Anderen Avatar / neu erzeugen' : 'Avatar wählen'}
              </Button>
            )}
            {s && !laeuft && (
              <Button variant="subtle" color="red" leftSection={<IconTrash size={16} />} onClick={() => void entfernen()} data-lernvideo-sprecher-entfernen>
                Avatar entfernen
              </Button>
            )}
          </Group>
        </Stack>
      )}
      <Modal opened={wahlOffen} onClose={() => setWahlOffen(false)} title="Sprecher-Avatar wählen" size="xl">
        {laedt || !avatare ? (
          <Loader />
        ) : (
          <Stack>
            {!avatare.length && <Text>HeyGen hat keine Avatare geliefert.</Text>}
            <SimpleGrid cols={{ base: 3, sm: 5 }} spacing="xs" style={{ maxHeight: 420, overflowY: 'auto' }}>
              {avatare.map((a) => (
                <UnstyledButton
                  key={a.id}
                  onClick={() => setGewaehlt(a)}
                  data-lernvideo-avatar={a.id}
                  style={{ border: `2px solid ${gewaehlt?.id === a.id ? 'var(--mantine-color-blue-6)' : 'transparent'}`, borderRadius: 10, padding: 4 }}
                >
                  {a.vorschauBild ? <Image src={a.vorschauBild} radius="md" alt="" aria-hidden h={96} fit="cover" /> : <IconUserCircle size={64} />}
                  <Text size="xs" ta="center" lineClamp={2}>
                    {a.name}
                  </Text>
                </UnstyledButton>
              ))}
            </SimpleGrid>
            <Text size="sm" c="dimmed">
              Länge {dauerText(sekunden)} · geschätzte Kosten {euroText(euro)} (Faustregel; abgerechnet wird beim Anbieter bzw. über das KI-Budget der Schule).
            </Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setWahlOffen(false)}>
                Abbrechen
              </Button>
              <Button disabled={!gewaehlt} loading={startet} onClick={() => void starten()} data-lernvideo-avatar-starten>
                Kostenpflichtig erzeugen – ca. {euroText(euro)}
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Card>
  )
}

/** Knopf + Dialog „Anschauungsclip" an einer Folie */
export function ClipKnopf({
  v,
  szene,
  onVideo,
  speichern
}: {
  v: Lernvideo
  szene: Szene
  onVideo: (x: Lernvideo) => void
  speichern: () => Promise<void>
}): React.JSX.Element {
  const schluessel = useSchluessel('google')
  const [offen, setOffen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [sek, setSek] = useState<number>(6)
  const [laeuft, setLaeuft] = useState(false)
  const euro = videoKosten('gemini', sek)

  const oeffnen = (): void => {
    setPrompt(szene.clip?.prompt || clipVorschlag(szene, v.thema || v.titel))
    setSek(szene.clip?.sekunden ?? 6)
    setOffen(true)
  }
  const erzeugen = async (): Promise<void> => {
    setLaeuft(true)
    try {
      await speichern()
      const r = await window.api.lernvideos.clip(v.id, szene.id, prompt, sek)
      onVideo(r.video)
      setOffen(false)
      notifySuccess('Anschauungsclip erzeugt')
    } catch (e) {
      notifyError(e, 'Clip nicht erzeugt')
    } finally {
      setLaeuft(false)
    }
  }
  const entfernen = async (): Promise<void> => {
    try {
      onVideo(await window.api.lernvideos.clipEntfernen(v.id, szene.id))
    } catch (e) {
      notifyError(e, 'Clip nicht entfernt')
    }
  }

  return (
    <>
      <Group gap={4}>
        <Button
          size="compact-xs"
          variant={szene.clip ? 'light' : 'subtle'}
          leftSection={<IconMovie size={14} />}
          onClick={oeffnen}
          data-lernvideo-clip-knopf={szene.id}
        >
          {szene.clip ? `Clip (${szene.clip.sekunden} s)` : 'Anschauungsclip'}
        </Button>
        {szene.clip && (
          <Button size="compact-xs" variant="subtle" color="red" onClick={() => void entfernen()} data-lernvideo-clip-weg={szene.id}>
            entfernen
          </Button>
        )}
      </Group>
      <Modal opened={offen} onClose={() => !laeuft && setOffen(false)} title="Anschauungsclip zur Folie" size="lg">
        <Stack>
          <Text size="sm" c="dimmed">
            Gemini Omni erzeugt wenige Sekunden stummes Anschauungsmaterial, das in der Folie neben den Stichpunkten in Schleife läuft. Sinnvoll für
            Anschauliches (Ort, Vorgang, Experiment) – nicht für Regeln oder Texte. Bitte das Ergebnis prüfen: Die KI kann Falsches zeigen.
          </Text>
          {schluessel === false && <Alert color="gray">Dafür braucht es einen Google-Schlüssel (Gemini) – eigener oder von der Schule freigegeben.</Alert>}
          <Textarea
            label="Was soll zu sehen sein? (am besten auf Englisch)"
            autosize
            minRows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.currentTarget.value)}
            data-lernvideo-clip-prompt
          />
          <Group gap="xs">
            <Text size="sm">Länge</Text>
            <SegmentedControl
              size="xs"
              value={String(sek)}
              onChange={(x) => setSek(Number(x))}
              data={CLIP_SEKUNDEN.map((s) => ({ value: String(s), label: `${s} s` }))}
            />
          </Group>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setOffen(false)} disabled={laeuft}>
              Abbrechen
            </Button>
            <Button loading={laeuft} disabled={schluessel === false || prompt.trim().length < 10} onClick={() => void erzeugen()} data-lernvideo-clip-erzeugen>
              Kostenpflichtig erzeugen – ca. {euroText(euro)}
            </Button>
          </Group>
          {laeuft && (
            <Text size="xs" c="dimmed">
              Das dauert bis zu zwei Minuten …
            </Text>
          )}
        </Stack>
      </Modal>
    </>
  )
}
