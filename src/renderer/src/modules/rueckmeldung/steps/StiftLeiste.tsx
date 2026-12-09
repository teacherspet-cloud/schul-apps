import { ActionIcon, Button, Group, Tooltip } from '@mantine/core'
import { IconArrowBackUp, IconEraser, IconPencil } from '@tabler/icons-react'
import { FREIHAND_FARBE, type FreihandFarbe } from '../freihand'
import type { StiftWahl } from './FreihandEbene'

const FARBEN: { f: FreihandFarbe; label: string }[] = [
  { f: 'rot', label: 'Rot' },
  { f: 'gruen', label: 'Grün' },
  { f: 'blau', label: 'Blau' }
]

/**
 * Stift-Leiste im Kopf eines Bogens (09.12.2026, Etappe 5): Freihand an/aus, Farbe, dünn/dick, Radierer, Rückgängig.
 * Freihand ist eine eigene Ebene – im Bogen, PDF und Word (dort auf Handschrift-Seiten) sichtbar, zählt nicht in die
 * Bewertung.
 */
export default function StiftLeiste({
  an,
  setze,
  striche,
  rueckgaengig
}: {
  an: StiftWahl | null
  setze: (w: StiftWahl | null) => void
  striche: number
  rueckgaengig: () => void
}): React.JSX.Element {
  if (!an)
    return (
      <Tooltip label="Freihand mit Stift, Maus oder Finger – eigene Ebene über dem Bogen. Sichtbar im Bogen und im PDF, in Word auf Handschrift-Seiten (getippter Text wird dort neu umbrochen). Zählt nicht in die Bewertung.">
        <Button
          size="xs"
          variant="default"
          leftSection={<IconPencil size={14} />}
          onClick={() => setze({ farbe: 'rot', breite: 0.6, radieren: false })}
          data-rm-stift
        >
          Stift
        </Button>
      </Tooltip>
    )
  return (
    <Group gap={4} wrap="nowrap" data-rm-stift-leiste>
      <Button size="xs" variant="filled" leftSection={<IconPencil size={14} />} onClick={() => setze(null)} data-rm-stift>
        Stift aus
      </Button>
      {FARBEN.map(({ f, label }) => (
        <Tooltip key={f} label={label}>
          <ActionIcon
            size="sm"
            radius="xl"
            variant={!an.radieren && an.farbe === f ? 'filled' : 'subtle'}
            color={f === 'rot' ? 'red' : f === 'gruen' ? 'green' : 'blue'}
            onClick={() => setze({ ...an, farbe: f, radieren: false })}
            aria-label={`Farbe ${label}`}
            data-rm-stift-farbe={f}
          >
            <span style={{ width: 10, height: 10, borderRadius: 5, background: FREIHAND_FARBE[f], display: 'inline-block', border: '1px solid #fff' }} />
          </ActionIcon>
        </Tooltip>
      ))}
      <Tooltip label={an.breite > 0.8 ? 'Dünn' : 'Dick'}>
        <ActionIcon
          size="sm"
          variant="subtle"
          onClick={() => setze({ ...an, breite: an.breite > 0.8 ? 0.6 : 1.2 })}
          aria-label="Strichstärke"
          data-rm-stift-breite
        >
          <span style={{ width: 14, height: an.breite > 0.8 ? 4 : 2, background: 'currentColor', display: 'inline-block', borderRadius: 2 }} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Radierer – über Striche fahren">
        <ActionIcon
          size="sm"
          variant={an.radieren ? 'filled' : 'subtle'}
          onClick={() => setze({ ...an, radieren: !an.radieren })}
          aria-label="Radierer"
          data-rm-radierer
        >
          <IconEraser size={14} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Letzten Strich zurücknehmen">
        <ActionIcon size="sm" variant="subtle" disabled={!striche} onClick={rueckgaengig} aria-label="Rückgängig" data-rm-stift-zurueck>
          <IconArrowBackUp size={14} />
        </ActionIcon>
      </Tooltip>
    </Group>
  )
}
