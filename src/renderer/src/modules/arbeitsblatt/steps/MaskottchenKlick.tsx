/**
 * Klick aufs Maskottchen im Deckblatt (16.12.2026, Wunsch der Lehrkraft): ein kleines Fenster an der Klickstelle mit
 * „Neu generieren" und einem freiwilligen Änderungswunsch („mit Popcorn statt Notizblock"). Die Werkzeugleiste über
 * dem Deckblatt bietet dasselbe ohne Wunsch. Nur im Editor – das Deckblatt selbst (Druck, PDF) bleibt unberührt.
 */
import { Button, Group, Paper, Portal, Stack, Text, Textarea } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Maskottchenarten, die die KI zeichnet (nicht: eigenes Bild, keins) */
export const ZEICHENBARE_MASKOTTCHEN = ['fuchs', 'tier', 'figur']

export function MaskottchenKlick({
  aktiv,
  bisher,
  onGenerieren,
  children
}: {
  /** Nur wenn das Deckblatt ein gezeichnetes Maskottchen zeigt */
  aktiv: boolean
  /** Bisherige Szene (Hinweis im Fenster) */
  bisher?: string
  onGenerieren: (wunsch: string) => void
  children: ReactNode
}): React.JSX.Element {
  const [offen, setOffen] = useState<{ x: number; y: number } | null>(null)
  const [wunsch, setWunsch] = useState('')
  const fenster = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!offen) return
    const weg = (e: MouseEvent): void => {
      if (fenster.current && !fenster.current.contains(e.target as Node)) setOffen(null)
    }
    const taste = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOffen(null)
    }
    document.addEventListener('mousedown', weg)
    document.addEventListener('keydown', taste)
    return () => {
      document.removeEventListener('mousedown', weg)
      document.removeEventListener('keydown', taste)
    }
  }, [offen])

  const los = (): void => {
    onGenerieren(wunsch.trim())
    setOffen(null)
    setWunsch('')
  }

  // Im Fenster bleiben: 320 px breit, rund 230 px hoch
  const lage = offen
    ? { left: Math.max(8, Math.min(offen.x, window.innerWidth - 330)), top: Math.max(8, Math.min(offen.y + 8, window.innerHeight - 240)) }
    : null

  return (
    <div
      className={aktiv ? 'ws-maskottchen-klick' : undefined}
      onClick={(e) => {
        if (!aktiv || !(e.target as HTMLElement).closest('.ws-cover-fox')) return
        e.stopPropagation()
        setOffen({ x: e.clientX, y: e.clientY })
      }}
    >
      {children}
      {offen && lage && (
        <Portal>
          <Paper ref={fenster} shadow="md" withBorder p="sm" w={320} style={{ position: 'fixed', zIndex: 400, ...lage }} data-maskottchen-fenster>
            <Stack gap="xs">
              <Text fw={600} size="sm">
                Maskottchen neu generieren
              </Text>
              {bisher && (
                <Text size="xs" c="dimmed" lineClamp={3}>
                  Bisher: {bisher}
                </Text>
              )}
              <Textarea
                size="xs"
                label="Änderungswunsch (freiwillig)"
                placeholder="z. B. lachend, mit Popcorn statt Notizblock"
                autosize
                minRows={2}
                maxRows={5}
                autoFocus
                value={wunsch}
                onChange={(e) => setWunsch(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    los()
                  }
                }}
                data-maskottchen-wunsch
              />
              <Group justify="flex-end" gap="xs">
                <Button size="xs" variant="default" onClick={() => setOffen(null)}>
                  Abbrechen
                </Button>
                <Button size="xs" leftSection={<IconSparkles size={14} />} onClick={los} data-maskottchen-generieren>
                  Neu generieren
                </Button>
              </Group>
              <Text size="xs" c="dimmed">
                Läuft im Hintergrund und nutzt Kontingent der Bild-KI.
              </Text>
            </Stack>
          </Paper>
        </Portal>
      )}
    </div>
  )
}
