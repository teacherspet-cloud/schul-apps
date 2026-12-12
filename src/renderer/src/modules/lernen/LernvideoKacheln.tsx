/**
 * Lernvideos für Lernende (12.12.2026): im Grammatik-Kurs (Videos zu den Formen) und im Fach-Ordner (der Lerngruppe
 * zugewiesen oder einem Lehrplan-Thema zugeordnet). Ein Klick öffnet die Abspielseite (/v/<kennung>) im Fenster – mit
 * Fragen, Zwei-Klick-Hinweis bei YouTube usw.; „In neuem Tab“ für kleine Bildschirme.
 */
import { Anchor, Badge, Card, Group, Modal, SimpleGrid, Stack, Text } from '@mantine/core'
import { IconHeadphones, IconPlayerPlay } from '@tabler/icons-react'
import { useState } from 'react'
import { dauerText, type VideoFuerLernende } from '@shared/lernvideo'

export function LernvideoKacheln({ videos, titel = 'Erklärvideos' }: { videos: VideoFuerLernende[]; titel?: string }): React.JSX.Element | null {
  const [offen, setOffen] = useState<VideoFuerLernende | null>(null)
  if (!videos.length) return null
  return (
    <Stack gap="xs" data-lernende-videos>
      <Text fw={700}>{titel}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {videos.map((v) => (
          <Card
            key={v.adresse}
            withBorder
            padding="sm"
            style={{ cursor: 'pointer' }}
            onClick={() => setOffen(v)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOffen(v))}
            data-lernende-video={v.adresse}
          >
            <Group gap="sm" wrap="nowrap" align="flex-start">
              {v.art === 'hoertext' ? (
                <IconHeadphones size={22} style={{ flex: 'none', marginTop: 2 }} />
              ) : (
                <IconPlayerPlay size={22} style={{ flex: 'none', marginTop: 2 }} />
              )}
              <Stack gap={2} style={{ minWidth: 0 }}>
                <Text fw={600} lineClamp={2}>
                  {v.titel}
                </Text>
                {v.ichKann && (
                  <Text size="xs" c="dimmed" lineClamp={2}>
                    {v.ichKann}
                  </Text>
                )}
                <Group gap={4}>
                  {v.sekunden ? (
                    <Badge size="xs" variant="light">
                      {dauerText(v.sekunden)}
                    </Badge>
                  ) : null}
                  {v.art === 'hoertext' && (
                    <Badge size="xs" variant="outline" color="pink">
                      Hörtext
                    </Badge>
                  )}
                  {v.art === 'link' && (
                    <Badge size="xs" variant="outline">
                      extern
                    </Badge>
                  )}
                </Group>
              </Stack>
            </Group>
          </Card>
        ))}
      </SimpleGrid>
      <Modal opened={Boolean(offen)} onClose={() => setOffen(null)} title={offen?.titel} size="xl" data-lernende-video-fenster>
        {offen && (
          <Stack gap="xs">
            <iframe
              src={offen.adresse}
              title={offen.titel}
              style={{ width: '100%', height: 'min(78vh, 760px)', border: 0, borderRadius: 12 }}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
            <Anchor href={offen.adresse} target="_blank" rel="noopener" size="sm">
              In neuem Tab öffnen
            </Anchor>
          </Stack>
        )}
      </Modal>
    </Stack>
  )
}
