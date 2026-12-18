/**
 * Schloss eines digitalen Escape Rooms (Etappe 4, 17.12.2026): Code eingeben → der Server prüft; richtig öffnet das nächste
 * Rätsel (das Blatt lädt neu), falsch zählt – nach 3 Fehlern 1 Minute Pause mit Tipp. „Tipp" fragt den Server: das Programm
 * prüft die Einträge, die KI formuliert nur den Hinweis, sonst kommen die Hilfekarten.
 */
import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Group, Menu, Paper, Stack, Text, TextInput, Tooltip } from '@mantine/core'
import { IconBulb, IconCheck, IconLock, IconLockOpen, IconUsers, IconWand } from '@tabler/icons-react'
import type { EscapeSicht } from '@shared/escapeDigital'
import { senden } from './serverApi'
import { EscapeLegeflaeche } from './EscapeLegeflaeche'

/** Live-Stand der eigenen Gruppe (Server: escLive in server/arbeitsblaetter.ts) */
export interface EscapeLiveSicht {
  name: string
  code: string
  ich: number
  mitglieder: { i: number; name: string; da: boolean; pruefer: boolean; teile: number[]; bereit: boolean; stab: boolean }[]
  vorschlag: string
  bereit: number
  anwesend: number
  reihenfolge: number[]
  besitz: Record<string, number>
  werte: Record<string, { wert: string; von: number }>
  notizen: { nr: number; von: string; text: string }[]
}
type GruppenAntwort = { gruppe: EscapeLiveSicht | null; escape: EscapeSicht }

export function EscapeSchloss(p: {
  id: string
  sicht: EscapeSicht
  /** Gruppen (Etappe 6): Felder des Blatts (Feld → Aufgabe), damit der Server die Werte der Teile zuordnen kann */
  felder?: () => unknown[]
  /** Gruppen: Live-Stand an das Blatt (fremde Teile nur ansehen) */
  live?: (g: EscapeLiveSicht | null) => void
  /** Speichert den Stand und liefert Einträge und Felder für den Hinweis */
  vorbereiten: () => Promise<{ antworten: Record<string, string>; felder: unknown[] }>
  /** Nach dem richtigen Code: Blatt mit dem nächsten Rätsel laden */
  geoeffnet: () => void
  nurAnsehen?: boolean
  /** Code gemeinsam mit dem Codefeld im Blatt (18.12.2026); ohne die Angabe hält die Leiste ihn selbst */
  code?: string
  setCode?: (c: string) => void
  /** Das Codefeld im Blatt prüft über diese Leiste */
  pruefenRef?: React.MutableRefObject<(() => void) | null>
  /** Meldungen (richtig/falsch/Pause) auch am Codefeld im Blatt zeigen */
  meldungAn?: (m: { farbe: string; text: string } | null) => void
}): React.JSX.Element {
  const [sicht, setSicht] = useState(p.sicht)
  const [codeIntern, setCodeIntern] = useState('')
  const code = p.code ?? codeIntern
  const setCode = p.setCode ?? setCodeIntern
  const [laeuft, setLaeuft] = useState<'code' | 'tipp' | null>(null)
  const [meldung, setMeldung] = useState<{ farbe: string; text: string } | null>(null)
  const [rest, setRest] = useState(p.sicht.sperreSekunden)
  const gruppenModus = Boolean(sicht.gruppen) && !p.nurAnsehen
  const [gruppe, setGruppe] = useState<EscapeLiveSicht | null>(null)
  const [beitritt, setBeitritt] = useState('')
  const [notiz, setNotiz] = useState('')
  const stufeRef = useRef(p.sicht.stufe)
  // Refs statt Zustand: die Abfrageschleife (alle 2,5 s) sieht sonst den Stand ihres ersten Durchlaufs
  const inGruppeRef = useRef(Boolean(p.sicht.inGruppe))
  const tippen = useRef(false)
  const props = useRef(p)
  props.current = p
  const nimm = (r: GruppenAntwort): void => {
    setGruppe(r.gruppe)
    props.current.live?.(r.gruppe)
    setSicht(r.escape)
    // Andere haben das Rätsel geöffnet: Blatt neu laden (einmal je Stufe)
    if (r.escape.stufe !== stufeRef.current) {
      stufeRef.current = r.escape.stufe
      props.current.geoeffnet()
      return
    }
    // Gerade einer Gruppe beigetreten: Blatt mit dem Stand der Gruppe laden
    if (r.gruppe && !inGruppeRef.current) {
      inGruppeRef.current = true
      props.current.geoeffnet()
      return
    }
    if (!r.gruppe) inGruppeRef.current = false
    if (!tippen.current && r.gruppe) setCode(r.gruppe.vorschlag)
  }
  const gruppeSenden = async (pfad: string, mehr: Record<string, unknown> = {}): Promise<void> => {
    try {
      nimm(await senden<GruppenAntwort>(`/s/api/blatt/escape/${pfad}`, { id: p.id, felder: p.felder?.() ?? [], ...mehr }))
    } catch (e) {
      setMeldung({ farbe: 'orange', text: e instanceof Error ? e.message : String(e) })
    }
  }
  // Live: alle 2,5 s den Stand der Gruppe holen (Anwesenheit, Teile, Werte, gemeinsamer Vorschlag)
  useEffect(() => {
    if (!gruppenModus) return
    let aus = false
    const hole = async (): Promise<void> => {
      if (document.hidden) return
      await p.vorbereiten().catch(() => undefined)
      const r = await senden<GruppenAntwort>('/s/api/blatt/escape/gruppe', { id: p.id, felder: p.felder?.() ?? [] }).catch(() => null)
      if (r && !aus) nimm(r)
    }
    void hole()
    const t = window.setInterval(() => void hole(), 2500)
    return () => {
      aus = true
      window.clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gruppenModus, p.id])
  useEffect(() => setRest(sicht.sperreSekunden), [sicht])
  useEffect(() => {
    if (rest <= 0) return
    const t = window.setTimeout(() => setRest((r) => r - 1), 1000)
    return () => window.clearTimeout(t)
  }, [rest])

  const pruefen = async (): Promise<void> => {
    if (!code.trim()) return
    setLaeuft('code')
    setMeldung(null)
    try {
      await p.vorbereiten()
      if (gruppenModus) await senden<GruppenAntwort>('/s/api/blatt/escape/vorschlag', { id: p.id, code, felder: p.felder?.() ?? [] }).then(nimm)
      const r = await senden<{ ergebnis: string; pause?: boolean; escape: EscapeSicht; bereit?: number; anwesend?: number }>('/s/api/blatt/escape/code', {
        id: p.id,
        code
      })
      setSicht(r.escape)
      if (r.ergebnis === 'warten') {
        setMeldung({
          farbe: 'blue',
          text: `Bereit gemeldet – ${r.bereit ?? 1} von ${r.anwesend ?? 1} sind bereit. Es öffnet, wenn alle denselben Code bestätigen.`
        })
        return
      }
      if (r.ergebnis === 'richtig') {
        setMeldung({ farbe: 'green', text: r.escape.fertig ? 'Geschafft – das letzte Schloss ist offen!' : 'Richtig! Das nächste Rätsel öffnet sich …' })
        setCode('')
        stufeRef.current = r.escape.stufe
        window.setTimeout(() => props.current.geoeffnet(), 900)
      } else if (r.ergebnis === 'falsch')
        setMeldung({
          farbe: 'orange',
          text: r.pause
            ? 'Leider falsch. Ihr habt eine Minute Pause – nutzt sie: Unten steht ein Tipp.'
            : `Leider falsch. Noch ${r.escape.rest} ${r.escape.rest === 1 ? 'Versuch' : 'Versuche'} bis zur Pause.`
        })
      else if (r.ergebnis === 'gesperrt') setMeldung({ farbe: 'orange', text: 'Noch Pause – gleich könnt ihr es wieder versuchen.' })
    } catch (e) {
      setMeldung({ farbe: 'red', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setLaeuft(null)
    }
  }

  // Codefeld im Blatt: prüft mit dem aktuellen Stand dieser Leiste
  if (p.pruefenRef) p.pruefenRef.current = () => void pruefen()
  useEffect(() => props.current.meldungAn?.(meldung), [meldung])

  const tipp = async (): Promise<void> => {
    setLaeuft('tipp')
    setMeldung(null)
    try {
      const { antworten, felder } = await p.vorbereiten()
      const r = await senden<{ escape: EscapeSicht }>('/s/api/blatt/escape/tipp', { id: p.id, antworten, felder })
      setSicht(r.escape)
      if (gruppenModus) await gruppeSenden('gruppe')
    } catch (e) {
      setMeldung({ farbe: 'orange', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setLaeuft(null)
    }
  }

  if (sicht.fertig)
    return (
      <Paper withBorder p="md" radius="md" bg="green.0" data-escape-schloss-app="fertig">
        <Group gap="xs">
          <IconLockOpen size={22} />
          <Text fw={700}>
            Alle {sicht.gesamt} Rätsel gelöst – {sicht.einzel ? 'du bist' : 'ihr seid'} entkommen!
          </Text>
        </Group>
      </Paper>
    )

  if (gruppenModus && !sicht.inGruppe)
    return (
      <Paper withBorder p="md" radius="md" data-escape-lobby>
        <Stack gap="xs">
          <Group gap="xs">
            <IconUsers size={20} />
            <Text fw={700}>Escape Room in Gruppen</Text>
          </Group>
          <Text size="sm" c="dimmed">
            Ihr löst die Rätsel gemeinsam, jede Person auf dem eigenen Gerät. Gründe eine Gruppe und gib den Code weiter – oder tritt mit einem Code bei.
          </Text>
          <Group gap="xs" align="end">
            <Button onClick={() => void gruppeSenden('gruppe/gruenden')} leftSection={<IconUsers size={16} />} data-escape-gruenden>
              Gruppe gründen
            </Button>
            <TextInput
              label="Gruppencode"
              placeholder="z. B. K7QM"
              value={beitritt}
              onChange={(e) => setBeitritt(e.currentTarget.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && beitritt.trim() && void gruppeSenden('gruppe/beitreten', { code: beitritt })}
              autoComplete="off"
              styles={{ input: { width: '9ch', letterSpacing: 3, fontWeight: 700 } }}
              data-escape-gruppencode
            />
            <Button variant="light" disabled={!beitritt.trim()} onClick={() => void gruppeSenden('gruppe/beitreten', { code: beitritt })} data-escape-beitreten>
              Beitreten
            </Button>
          </Group>
          {meldung && (
            <Text size="sm" c={meldung.farbe} fw={600} data-escape-meldung>
              {meldung.text}
            </Text>
          )}
        </Stack>
      </Paper>
    )
  const ichHabeStab = !gruppe || Boolean(gruppe.mitglieder[gruppe.ich]?.stab)
  const stabHalter = gruppe?.mitglieder.find((m) => m.stab)
  return (
    <Paper withBorder p="md" radius="md" data-escape-schloss-app={sicht.stufe} style={{ position: 'sticky', top: 8, zIndex: 30 }}>
      <Stack gap="xs">
        <Group gap="xs" wrap="nowrap">
          <IconLock size={20} />
          <Text fw={700}>
            Rätsel {sicht.stufe} von {sicht.gesamt}
            {sicht.titel ? `: ${sicht.titel}` : ''}
          </Text>
        </Group>
        {gruppe && (
          <Group gap={6} data-escape-gruppe={gruppe.code}>
            <Badge variant="light" leftSection={<IconUsers size={12} />}>
              {gruppe.name} · Code {gruppe.code}
            </Badge>
            {gruppe.mitglieder.map((m) => (
              <Tooltip
                key={m.i}
                label={[
                  m.da ? 'da' : 'gerade nicht da',
                  m.teile.length ? `Aufgabe ${m.teile.join(', ')}` : m.pruefer ? 'prüft die anderen' : 'keine eigene Aufgabe',
                  m.stab ? 'hat den Hilfe-Stab' : ''
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                <Badge
                  variant={m.i === gruppe.ich ? 'filled' : 'outline'}
                  color={m.da ? (m.bereit ? 'green' : 'blue') : 'gray'}
                  leftSection={m.bereit ? <IconCheck size={11} /> : m.stab ? <IconWand size={11} /> : undefined}
                  data-escape-mitglied={m.i}
                >
                  {m.name}
                  {m.pruefer ? ' · Prüfer*in' : m.teile.length ? ` · A${m.teile.join(',')}` : ''}
                </Badge>
              </Tooltip>
            ))}
            {gruppe.vorschlag && (
              <Text size="xs" c="dimmed" data-escape-bereit>
                {gruppe.bereit} von {gruppe.anwesend} bereit
              </Text>
            )}
          </Group>
        )}
        {!p.nurAnsehen && (
          <Group gap="xs" align="end">
            <TextInput
              label="Euer Code"
              placeholder={'•'.repeat(Math.max(3, sicht.laenge))}
              value={code}
              onChange={(e) => setCode(e.currentTarget.value.toUpperCase())}
              onFocus={() => (tippen.current = true)}
              onBlur={() => {
                tippen.current = false
                if (gruppenModus && gruppe && code !== gruppe.vorschlag) void gruppeSenden('vorschlag', { code })
              }}
              onKeyDown={(e) => e.key === 'Enter' && void pruefen()}
              disabled={rest > 0}
              autoComplete="off"
              autoCapitalize="characters"
              styles={{ input: { fontSize: 20, letterSpacing: 4, fontWeight: 700, width: `${Math.max(6, sicht.laenge + 3)}ch` } }}
              data-escape-code
            />
            <Button
              onClick={() => void pruefen()}
              loading={laeuft === 'code'}
              disabled={rest > 0 || !code.trim()}
              leftSection={<IconLockOpen size={16} />}
              data-escape-oeffnen
            >
              {rest > 0 ? `Pause ${rest} s` : gruppe ? 'Bereit – öffnen' : 'Öffnen'}
            </Button>
            <Tooltip
              label={ichHabeStab ? 'Einen Tipp holen' : `Den Hilfe-Stab hat ${stabHalter?.name ?? 'jemand anderes'} – fragt dort nach`}
              disabled={ichHabeStab}
            >
              <Button
                variant="light"
                color="yellow"
                onClick={() => void tipp()}
                loading={laeuft === 'tipp'}
                disabled={!ichHabeStab}
                leftSection={<IconBulb size={16} />}
                data-escape-tipp
              >
                Tipp
              </Button>
            </Tooltip>
            {gruppe && ichHabeStab && gruppe.mitglieder.length > 1 && (
              <Menu>
                <Menu.Target>
                  <Button variant="subtle" size="compact-sm" leftSection={<IconWand size={14} />} data-escape-stab>
                    Stab weitergeben
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  {gruppe.mitglieder
                    .filter((m) => m.i !== gruppe.ich)
                    .map((m) => (
                      <Menu.Item key={m.i} onClick={() => void gruppeSenden('stab', { an: m.i })} disabled={!m.da}>
                        {m.name}
                      </Menu.Item>
                    ))}
                </Menu.Dropdown>
              </Menu>
            )}
            {sicht.legen && <EscapeLegeflaeche key={sicht.stufe} id={p.id} nr={sicht.stufe} legen={sicht.legen} lage={sicht.lage} />}
          </Group>
        )}
        {meldung && (
          <Text size="sm" c={meldung.farbe} fw={600} data-escape-meldung>
            {meldung.text}
          </Text>
        )}
        {gruppe && (
          <Stack gap={4} data-escape-notizen>
            {gruppe.notizen.map((n, i) => (
              <Text key={i} size="xs">
                <b>{n.von}</b>
                {n.nr ? ` (Aufgabe ${n.nr})` : ''}: {n.text}
              </Text>
            ))}
            {!p.nurAnsehen && (
              <TextInput
                size="xs"
                placeholder="Notiz für die Gruppe, z. B. Bei Aufgabe 3 komme ich auf 450"
                value={notiz}
                maxLength={200}
                onChange={(e) => setNotiz(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || !notiz.trim()) return
                  const nr = Number(/aufgabe\s*(\d+)/i.exec(notiz)?.[1] ?? gruppe.mitglieder[gruppe.ich]?.teile[0] ?? 0)
                  void gruppeSenden('notiz', { nr, text: notiz.trim() }).then(() => setNotiz(''))
                }}
                data-escape-notiz
              />
            )}
          </Stack>
        )}
        {sicht.hinweise.map((h, i) => (
          <Alert key={i} color="yellow" variant="light" p="xs" icon={<IconBulb size={16} />} data-escape-hinweis={h.art}>
            <Text size="sm">
              <b>Tipp {i + 1}:</b> {h.text}
            </Text>
          </Alert>
        ))}
      </Stack>
    </Paper>
  )
}
