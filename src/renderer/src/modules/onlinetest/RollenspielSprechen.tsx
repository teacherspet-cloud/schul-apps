/**
 * Rollenspiel: mit der KI SPRECHEN (18.12.2026, abgestimmt): Echtzeit-Sprache über die Gesprächs-KI der Lehrkraft
 * (server/sprechen.ts › fremdeSitzungStarten). Die KI spielt die gewählte Rolle; eigene Minutengrenzen je Gespräch und je
 * Person und Blatt. Danach: Mitschrift zum Nachlesen und 2–3 kurze Tipps ohne Wertung – nur im Browser, nichts gespeichert.
 * Wie im Sprechtraining stößt der Browser keine Antwort selbst an („los" → der Server beginnt über den Kontrollkanal).
 */
import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Group, Loader, Paper, Stack, Text, TextInput } from '@mantine/core'
import { IconMicrophone, IconPlayerStop } from '@tabler/icons-react'
import type { RollenspielSicht, RsBeitrag } from '@shared/rollenspielDigital'
import { KrisenHilfe } from '../../shared/KrisenHilfe'
import { holen, senden } from './serverApi'

type Zustand = 'bereit' | 'verbinde' | 'laeuft' | 'werte' | 'fertig' | 'fehler'
interface Start {
  sitzung: string
  sdp?: string
  attrappe?: boolean
  minuten: number
}
interface Ende {
  grund: 'fertig' | 'zu_kurz' | 'themenfremd' | 'unangemessen' | 'krise'
  mitschrift?: RsBeitrag[]
  tipps?: { staerke: string; tipps: string[] }
  hilfe?: string
}

export function RollenspielSprechen({ id, sicht, partner, name }: { id: string; sicht: RollenspielSicht; partner: number; name: string }): React.JSX.Element {
  const [zustand, setZustand] = useState<Zustand>('bereit')
  const [fehler, setFehler] = useState('')
  const [start, setStart] = useState<Start | null>(null)
  const [verlauf, setVerlauf] = useState<RsBeitrag[]>([])
  const [ende, setEnde] = useState<Ende | null>(null)
  const [eingabe, setEingabe] = useState('')
  const [sekunden, setSekunden] = useState(0)
  const pc = useRef<RTCPeerConnection | null>(null)
  const strom = useRef<MediaStream | null>(null)
  const ton = useRef<HTMLAudioElement | null>(null)
  const uhr = useRef<ReturnType<typeof setInterval> | null>(null)
  const startRef = useRef<Start | null>(null)
  const beendet = useRef(false)

  const aufraeumen = (): void => {
    if (uhr.current) clearInterval(uhr.current)
    uhr.current = null
    strom.current?.getTracks().forEach((t) => t.stop())
    pc.current?.close()
    pc.current = null
  }
  // Beim Verlassen (Rolle gewechselt, Fenster zu): Verbindung trennen; der Server beendet und bucht die Zeit selbst
  useEffect(() => {
    return () => aufraeumen()
  }, [])

  const beenden = async (): Promise<void> => {
    const s = startRef.current
    if (!s || beendet.current) return
    beendet.current = true
    setZustand('werte')
    aufraeumen()
    try {
      const r = await senden<Ende>('/s/api/blatt/rollenspiel/sprechen/ende', { id, sitzung: s.sitzung, partner }, 90_000)
      setEnde(r)
      setZustand('fertig')
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
      setZustand('fehler')
    }
  }

  const los = async (): Promise<void> => {
    setZustand('verbinde')
    setFehler('')
    setVerlauf([])
    setEnde(null)
    setSekunden(0)
    beendet.current = false
    try {
      const verbindung = new RTCPeerConnection()
      pc.current = verbindung
      let ms: MediaStream | null = null
      try {
        ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      } catch {
        ms = null
      }
      strom.current = ms
      if (ms) ms.getTracks().forEach((t) => verbindung.addTrack(t, ms))
      else verbindung.addTransceiver('audio', { direction: 'recvonly' })
      const kanal = verbindung.createDataChannel('oai-events')
      verbindung.ontrack = (e) => {
        if (!ton.current) {
          ton.current = new Audio()
          ton.current.autoplay = true
          ton.current.setAttribute('playsinline', '')
        }
        ton.current.srcObject = e.streams[0]
      }
      kanal.onmessage = (ev) => {
        let e: { type?: string; transcript?: string; name?: string }
        try {
          e = JSON.parse(String(ev.data))
        } catch {
          return
        }
        if (e.type === 'conversation.item.input_audio_transcription.completed' && e.transcript) setVerlauf((v) => [...v, { wer: 'kind', text: e.transcript! }])
        if ((e.type === 'response.output_audio_transcript.done' || e.type === 'response.audio_transcript.done') && e.transcript)
          setVerlauf((v) => [...v, { wer: 'ki', text: e.transcript! }])
        if (e.type === 'response.function_call_arguments.done' && e.name === 'uebung_beenden') setTimeout(() => void beenden(), 4500)
      }
      let sitzungsId = ''
      let kanalOffen = false
      const bereit = (): void => {
        if (sitzungsId && kanalOffen) void senden('/s/api/sprechen/los', { sitzung: sitzungsId }).catch(() => undefined)
      }
      kanal.onopen = () => {
        kanalOffen = true
        bereit()
      }
      const angebot = await verbindung.createOffer()
      await verbindung.setLocalDescription(angebot)
      const r = await senden<Start>('/s/api/blatt/rollenspiel/sprechen/start', { id, partner, sdp: angebot.sdp }, 60_000)
      sitzungsId = r.sitzung
      startRef.current = r
      setStart(r)
      bereit()
      if (r.attrappe) {
        verbindung.close()
        pc.current = null
        setVerlauf([{ wer: 'ki', text: sicht.en ? `Hello! I am ${name}. What do you want?` : `Hallo, ich bin ${name}. Was willst du?` }])
      } else await verbindung.setRemoteDescription({ type: 'answer', sdp: r.sdp ?? '' })
      setZustand('laeuft')
      const beginn = Date.now()
      uhr.current = setInterval(() => {
        const s = Math.round((Date.now() - beginn) / 1000)
        setSekunden(s)
        // Vom Server beendet (Zeit, Missbrauch, Krise)?
        if (s % 3 === 0)
          void holen<{ beendet: boolean }>(`/s/api/sprechen/status?sitzung=${r.sitzung}`).then(
            (x) => {
              if (x.beendet) void beenden()
            },
            () => undefined
          )
      }, 1000)
    } catch (e) {
      aufraeumen()
      setFehler(e instanceof Error ? e.message : String(e))
      setZustand('fehler')
    }
  }

  // Testmodus (Attrappe am Server): tippen statt sprechen
  const tippen = async (): Promise<void> => {
    const s = startRef.current
    const t = eingabe.trim()
    if (!s || !t) return
    setEingabe('')
    setVerlauf((v) => [...v, { wer: 'kind', text: t }])
    const r = await senden<{ antwort: string; beendet: boolean }>('/s/api/sprechen/attrappe', { sitzung: s.sitzung, text: t })
    if (r.antwort) setVerlauf((v) => [...v, { wer: 'ki', text: r.antwort }])
    if (r.beendet) void beenden()
  }

  const rest = sicht.sprechen?.rest ?? 0
  const minuten = start?.minuten ?? 0
  const mitschrift = (l: RsBeitrag[]): React.JSX.Element => (
    <Stack gap={4} mah={260} style={{ overflowY: 'auto' }} data-rollenspiel-mitschrift>
      {l.map((b, i) => (
        <Text key={i} size="sm" lang={sicht.en ? 'en' : 'de'}>
          <b>{b.wer === 'ki' ? name : 'Du'}:</b> {b.text}
        </Text>
      ))}
    </Stack>
  )
  return (
    <Stack gap={6} data-rollenspiel-sprechen={zustand}>
      {zustand === 'bereit' && (
        <>
          <Text size="xs" c="dimmed" data-rollenspiel-sprechen-datenschutz>
            Dein Gesprächspartner ist eine KI, kein Mensch. Was du sagst, geht während des Gesprächs live an den KI-Dienst OpenAI in den USA, damit die KI
            antworten kann; der Text wird dabei automatisch auf unangemessene Inhalte geprüft. Nach dem Gespräch macht eine KI aus der Mitschrift ein paar Tipps
            für dich – danach wird alles gelöscht, gespeichert wird nur deine Sprechzeit. Klingt etwas so, als ginge es dir nicht gut, siehst du Hilfsangebote
            und deine Lehrkraft bekommt einen vertraulichen Hinweis (ohne deine Worte). Sag keine Namen, Adressen oder Geheimnisse.
          </Text>
          <Group gap="xs">
            <Button
              size="sm"
              radius="xl"
              leftSection={<IconMicrophone size={16} />}
              onClick={() => void los()}
              disabled={rest < 1}
              data-rollenspiel-sprechen-start
            >
              Gespräch mit {name} starten
            </Button>
            <Text size="xs" c={rest < 1 ? 'orange' : 'dimmed'}>
              {rest < 1
                ? 'Deine Sprechzeit für dieses Blatt ist aufgebraucht.'
                : `Noch ${rest} Min. für dieses Blatt · höchstens ${Math.min(
                    rest,
                    sicht.sprechen?.gespraech ?? rest
                  )} Min. je Gespräch · am besten mit Kopfhörern`}
            </Text>
          </Group>
        </>
      )}
      {zustand === 'verbinde' && (
        <Group gap="xs">
          <Loader size="sm" />
          <Text size="sm">Verbinde …</Text>
        </Group>
      )}
      {zustand === 'fehler' && (
        <Group gap="xs">
          <Alert color="orange" p="xs" style={{ flex: 1 }}>
            {fehler}
          </Alert>
          <Button size="xs" variant="subtle" onClick={() => setZustand('bereit')}>
            Zurück
          </Button>
        </Group>
      )}
      {zustand === 'laeuft' && start && (
        <>
          <Group justify="space-between">
            <Badge variant="light" leftSection={<IconMicrophone size={12} />}>
              {start.attrappe ? 'Testmodus' : 'Du bist dran, wenn die KI fertig ist'}
            </Badge>
            <Text size="sm" c={sekunden > minuten * 60 ? 'orange' : 'dimmed'} data-rollenspiel-sprechen-uhr>
              {Math.floor(sekunden / 60)}:{String(sekunden % 60).padStart(2, '0')} / {minuten}:00
            </Text>
          </Group>
          {mitschrift(verlauf.slice(-8))}
          {start.attrappe && (
            <Group gap="xs">
              <TextInput
                size="xs"
                style={{ flex: 1 }}
                value={eingabe}
                onChange={(e) => setEingabe(e.currentTarget.value)}
                placeholder="Antwort (Testmodus)"
                onKeyDown={(e) => e.key === 'Enter' && void tippen()}
                data-rollenspiel-sprechen-eingabe
              />
              <Button size="xs" onClick={() => void tippen()} data-rollenspiel-sprechen-senden>
                Senden
              </Button>
            </Group>
          )}
          <Button
            size="xs"
            color="red"
            variant="light"
            leftSection={<IconPlayerStop size={14} />}
            onClick={() => void beenden()}
            w="fit-content"
            data-rollenspiel-sprechen-beenden
          >
            Gespräch beenden
          </Button>
        </>
      )}
      {zustand === 'werte' && (
        <Group gap="xs">
          <Loader size="sm" />
          <Text size="sm">Tipps werden vorbereitet …</Text>
        </Group>
      )}
      {zustand === 'fertig' && ende && (
        <>
          {ende.grund === 'krise' ? (
            <div data-rollenspiel-sprechen-krise>
              <KrisenHilfe text={ende.hilfe || undefined} />
            </div>
          ) : (
            <>
              {ende.grund === 'fertig' && ende.tipps && (
                <Paper withBorder p="xs" radius="md" data-rollenspiel-sprechen-tipps>
                  {ende.tipps.staerke && (
                    <Text size="sm" mb={4}>
                      👍 {ende.tipps.staerke}
                    </Text>
                  )}
                  {ende.tipps.tipps.map((t, i) => (
                    <Text key={i} size="sm" c="teal">
                      💡 {t}
                    </Text>
                  ))}
                </Paper>
              )}
              {ende.grund !== 'fertig' && (
                <Alert color={ende.grund === 'zu_kurz' ? 'blue' : 'orange'} p="xs" data-rollenspiel-sprechen-grund={ende.grund}>
                  {ende.grund === 'zu_kurz'
                    ? 'Das Gespräch war zu kurz für Tipps. Versuch es gleich noch einmal!'
                    : ende.grund === 'themenfremd'
                    ? 'Das Gespräch wurde beendet, weil es nicht mehr um das Rollenspiel ging.'
                    : 'Das Gespräch wurde beendet. Bitte sprich respektvoll – auch im Rollenspiel.'}
                </Alert>
              )}
              {(ende.mitschrift?.length ?? 0) > 0 && (
                <>
                  <Text size="xs" fw={700} c="dimmed">
                    Mitschrift (nur hier, nicht gespeichert; automatisch erkannt – kann Hörfehler enthalten)
                  </Text>
                  {mitschrift(ende.mitschrift ?? [])}
                </>
              )}
            </>
          )}
          <Button size="xs" variant="light" onClick={() => setZustand('bereit')} w="fit-content" data-rollenspiel-sprechen-nochmal>
            Noch ein Gespräch
          </Button>
        </>
      )}
    </Stack>
  )
}
