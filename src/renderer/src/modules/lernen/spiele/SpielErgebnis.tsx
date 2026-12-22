/**
 * Gemeinsamer Ergebnisbildschirm der Schülerspiele (Spiele-Grafik, 22.12.2026, Plan vom 18.11.2026): die eigene Figur
 * jubelt, ein bis drei Sterne, Konfetti bei Rekord oder fehlerfreier Runde. Eine Figur im Konto für alle Spiele – dieselbe
 * wie in den Klassenspielen; ohne gewählte Figur gibt es den Knopf „Figur wählen". Gäste (QR-Code) sehen nur einen Pokal.
 */
import { Button, Group, Modal, Stack, Text, ThemeIcon, Title, UnstyledButton } from '@mantine/core'
import { IconStarFilled, IconTrophy } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { abrufen, senden } from '../../onlinetest/serverApi'
import { figurBild } from '../klassenspiel/bossBilder'
import { notifyError } from '../../../shared/util'

interface FigurStand {
  figur: string | null
  figuren: string[]
}
let zwischen: FigurStand | null = null

/** Eigene Figur aus dem Konto (einmal je Sitzung gelesen) */
export function useEigeneFigur(): [FigurStand | null, (f: string) => void] {
  const [d, setD] = useState<FigurStand | null>(zwischen)
  useEffect(() => {
    if (zwischen) return
    let aus = false
    void abrufen('/s/api/figur', { headers: { 'x-schulapps-token': 'server' }, cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<FigurStand>) : null))
      .then((x) => !aus && x && ((zwischen = x), setD(x)))
      .catch(() => undefined)
    return () => {
      aus = true
    }
  }, [])
  const waehlen = (f: string): void =>
    void senden<{ figur: string }>('/s/api/figur', { figur: f }).then(
      (r) => {
        zwischen = { figuren: d?.figuren ?? [], figur: r.figur }
        setD(zwischen)
      },
      (e: unknown) => notifyError(e, 'Figur nicht gespeichert')
    )
  return [d, waehlen]
}

/** Sterne: fehlerfrei 3, wenige Fehler 2, sonst 1 */
export const sterneFuer = (fehler: number, gesamt?: number): 1 | 2 | 3 => (fehler === 0 ? 3 : fehler <= Math.max(2, Math.round((gesamt ?? 10) * 0.2)) ? 2 : 1)

const CSS = `
@keyframes se-huepfen { 0%, 100% { transform: translateY(0) } 40% { transform: translateY(-14px) } 60% { transform: translateY(-14px) rotate(-3deg) } }
@keyframes se-stern { 0% { transform: scale(0) rotate(-40deg); opacity: 0 } 70% { transform: scale(1.25) rotate(8deg); opacity: 1 } 100% { transform: scale(1) rotate(0) } }
@keyframes se-konfetti { 0% { transform: translateY(-20px) rotate(0); opacity: 1 } 100% { transform: translateY(380px) rotate(540deg); opacity: 0 } }
.se-figur { animation: se-huepfen 1.1s ease-in-out infinite; filter: drop-shadow(0 6px 8px #0004) }
.se-stern { animation: se-stern .5s ease-out both }
.se-konfetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none }
.se-konfetti i { position: absolute; top: 0; width: 8px; height: 14px; border-radius: 2px; animation: se-konfetti 2.4s ease-in forwards }
@media (prefers-reduced-motion: reduce) { .se-figur, .se-stern, .se-konfetti i { animation: none } .se-konfetti { display: none } }
`
const FARBEN = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#ec4899']

export function SpielErgebnis({
  titel,
  zeile,
  sterne,
  feiern,
  children
}: {
  titel: string
  zeile: React.ReactNode
  sterne: 1 | 2 | 3
  /** Konfetti (Rekord oder fehlerfrei) */
  feiern: boolean
  children?: React.ReactNode
}): React.JSX.Element {
  const [f, waehlen] = useEigeneFigur()
  const [wahl, setWahl] = useState(false)
  const bild = f?.figur ? figurBild(f.figur, 'jubeln') : undefined
  return (
    <Stack align="center" className="vt-rein" pos="relative" data-spiel-ergebnis data-sterne={sterne}>
      <style>{CSS}</style>
      {feiern && (
        <div className="se-konfetti" aria-hidden>
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, background: FARBEN[i % FARBEN.length], animationDelay: `${(i % 7) * 0.12}s` }} />
          ))}
        </div>
      )}
      {bild ? (
        <img src={bild} alt="" aria-hidden className="se-figur" style={{ height: 150, objectFit: 'contain' }} data-ergebnis-figur={f!.figur} />
      ) : (
        <ThemeIcon size={72} radius="xl" color={feiern ? 'yellow' : 'teal'} variant={feiern ? 'filled' : 'light'}>
          <IconTrophy size={40} />
        </ThemeIcon>
      )}
      <Group gap={6} aria-label={`${sterne} von 3 Sternen`} role="img">
        {[1, 2, 3].map((n) => (
          <IconStarFilled
            key={n}
            size={34}
            className="se-stern"
            style={{ color: n <= sterne ? '#f5b400' : 'var(--mantine-color-default-border)', animationDelay: `${0.15 + n * 0.18}s` }}
          />
        ))}
      </Group>
      <Title order={3}>{titel}</Title>
      <Text size="lg" ta="center">
        {zeile}
      </Text>
      {children}
      {f && !f.figur && f.figuren.length > 0 && (
        <Button variant="subtle" size="compact-sm" onClick={() => setWahl(true)} data-figur-waehlen>
          Eigene Figur wählen
        </Button>
      )}
      {wahl && f && <FigurWahlFenster f={f} waehlen={waehlen} schliessen={() => setWahl(false)} />}
    </Stack>
  )
}

function FigurWahlFenster({ f, waehlen, schliessen }: { f: FigurStand; waehlen: (id: string) => void; schliessen: () => void }): React.JSX.Element {
  return (
    <Modal opened onClose={schliessen} title="Deine Figur für alle Spiele" size="lg">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 8 }}>
        {f.figuren.map((id) => (
          <UnstyledButton
            key={id}
            onClick={() => (waehlen(id), schliessen())}
            aria-label={id}
            aria-pressed={f.figur === id}
            data-figur-wahl={id}
            style={{
              borderRadius: 12,
              padding: 6,
              background: 'linear-gradient(#1e2650, #141a33)',
              outline: f.figur === id ? '4px solid var(--mantine-color-yellow-5)' : undefined,
              display: 'flex',
              justifyContent: 'center'
            }}
          >
            <img src={figurBild(id)} alt="" aria-hidden style={{ height: 96, width: '100%', objectFit: 'contain' }} />
          </UnstyledButton>
        ))}
      </div>
    </Modal>
  )
}

/** „Deine Spielfigur" im eigenen Bereich (Medaillen-Seite) – nur mit Schülerkonto */
export function FigurKarte(): React.JSX.Element | null {
  const [f, waehlen] = useEigeneFigur()
  const [wahl, setWahl] = useState(false)
  if (!f || !f.figuren.length) return null
  return (
    <Group gap="sm" wrap="nowrap" data-figur-karte={f.figur ?? ''}>
      {f.figur ? (
        <img src={figurBild(f.figur)} alt="" aria-hidden style={{ height: 64, objectFit: 'contain' }} />
      ) : (
        <ThemeIcon size={48} radius="xl" variant="light">
          <IconTrophy size={26} />
        </ThemeIcon>
      )}
      <div style={{ minWidth: 0 }}>
        <Text size="sm" fw={600}>
          Deine Spielfigur
        </Text>
        <Text size="xs" c="dimmed">
          Sie spielt in allen Spielen und Klassenspielen mit.
        </Text>
      </div>
      <Button variant="light" size="compact-sm" onClick={() => setWahl(true)} data-figur-aendern>
        {f.figur ? 'Ändern' : 'Wählen'}
      </Button>
      {wahl && <FigurWahlFenster f={f} waehlen={waehlen} schliessen={() => setWahl(false)} />}
    </Group>
  )
}
