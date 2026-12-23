/**
 * Hörfassungen im Online-Blatt (23.12.2026, Geschichtserzählung, abgestimmt „auch im Online-Blatt abspielbar"): Das Blatt
 * trägt je Hörtext mit Server-Freigabe einen unsichtbaren Anker (render/baustein/blockview.tsx, Fall „audio") – nur die
 * Adresse der Hörseite /h/<kennung>. Der Abspieler spielt /h/<kennung>/ton.mp3 vom selben Server.
 */
import { Paper, Stack, Text } from '@mantine/core'

export interface HoerTon {
  pfad: string
  titel: string
}

/** Anker aus dem Blatt-HTML lesen (Pfad ohne Rechner, damit es auch unter einer anderen Adresse des Servers läuft) */
export function hoerToeneAus(html: string): HoerTon[] {
  if (!html.includes('data-hoer-ton')) return []
  const ent = (x: string): string =>
    x
      .replace(/&quot;/g, '"')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
  const gesehen = new Set<string>()
  const toene: HoerTon[] = []
  for (const tag of html.match(/<span[^>]*data-hoer-ton="[^"]*"[^>]*>/g) ?? []) {
    const m = /\/h\/([A-Za-z0-9_-]{16,40})"/.exec(/data-hoer-ton="[^"]*"/.exec(tag)?.[0] ?? '')
    if (!m || gesehen.has(m[1])) continue
    gesehen.add(m[1])
    toene.push({ pfad: `/h/${m[1]}/ton.mp3`, titel: ent(/data-hoer-titel="([^"]*)"/.exec(tag)?.[1] ?? '') || 'Hörfassung' })
  }
  return toene
}

export default function HoerAbspieler({ toene }: { toene: HoerTon[] }): React.JSX.Element {
  return (
    <Paper withBorder p="xs" radius="md" data-hoer-abspieler>
      <Stack gap={6}>
        {toene.slice(0, 4).map((t) => (
          <div key={t.pfad}>
            <Text size="xs" fw={600} mb={2}>
              🔊 {t.titel}
            </Text>
            <audio controls preload="none" src={t.pfad} style={{ width: 280, maxWidth: '100%', height: 36 }} />
          </div>
        ))}
      </Stack>
    </Paper>
  )
}
