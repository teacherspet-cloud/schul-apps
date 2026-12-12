/**
 * Lernvideos an der Stelle zeigen (12.12.2026, abgestimmt): im Fenster einer Grammatikform die eigenen Lernvideos, die
 * dieser Form zugeordnet sind (über die Katalogkennungen – auch aus anderen Bänden). Klick öffnet das Video.
 */
import { Badge, Group, Stack, Text, UnstyledButton } from '@mantine/core'
import { IconMovie } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { fuerLernendeFrei, passtZurForm, type Lernvideo } from '@shared/lernvideo'
import { lernvideoStarten } from './start'

export function LernvideosZurForm({ punkt, vorher }: { punkt: { text: string; t: string[] }; vorher?: () => void }): React.JSX.Element | null {
  return (
    <LernvideoListe
      titel="Lernvideos zu dieser Form"
      schluessel={`${punkt.text}|${punkt.t.join(',')}`}
      passt={(v) => passtZurForm(v, punkt.t, punkt.text)}
      von={{ modul: 'grammatikformen', name: 'Grammatikformen' }}
      vorher={vorher}
      data="data-form-lernvideos"
    />
  )
}

/** Im Kopf einer Unterrichtsreihe: Lernvideos zum Oberthema (Zuordnung „Thema“, gleiches Fach) */
export function LernvideosZumThema({ fachId, thema, vorher }: { fachId: string; thema: string; vorher?: () => void }): React.JSX.Element | null {
  const t = thema.trim().toLowerCase()
  if (!t) return null
  return (
    <LernvideoListe
      titel="Lernvideos zu diesem Thema"
      schluessel={`${fachId}|${t}`}
      passt={(v) => (v.zuordnungen ?? []).some((z) => z.art === 'thema' && z.fachId === fachId && z.name.trim().toLowerCase() === t)}
      von={{ modul: 'unterrichtsreihe', name: 'Unterrichtsreihe' }}
      vorher={vorher}
      data="data-thema-lernvideos"
    />
  )
}

function LernvideoListe({
  titel,
  schluessel,
  passt,
  von,
  vorher,
  data
}: {
  titel: string
  schluessel: string
  passt: (v: Lernvideo) => boolean
  von: { modul: string; name: string }
  vorher?: () => void
  data: string
}): React.JSX.Element | null {
  const [liste, setListe] = useState<Lernvideo[] | null>(null)
  useEffect(() => {
    let weg = false
    void window.api.lernvideos
      .liste()
      .then((l) => !weg && setListe(l.filter((v) => !v.geloescht && passt(v))))
      .catch(() => !weg && setListe([]))
    return () => void (weg = true)
  }, [schluessel]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!liste?.length) return null
  return (
    <Stack gap={4} {...{ [data]: true }}>
      <Text size="sm" fw={600}>
        {titel}
      </Text>
      {liste.map((v) => (
        <UnstyledButton
          key={v.id}
          onClick={() => {
            vorher?.()
            lernvideoStarten({ oeffnen: v.id, von })
          }}
          data-form-lernvideo={v.id}
        >
          <Group gap={6} wrap="nowrap">
            <IconMovie size={14} />
            <Text size="sm" td="underline">
              {v.titel}
            </Text>
            <Badge size="xs" variant="light" color={fuerLernendeFrei(v) ? 'green' : 'gray'}>
              {fuerLernendeFrei(v) ? 'für Lernende frei' : 'Vorschau'}
            </Badge>
          </Group>
        </UnstyledButton>
      ))}
    </Stack>
  )
}
