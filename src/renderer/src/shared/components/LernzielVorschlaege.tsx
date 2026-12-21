import { Badge, Group, Text, UnstyledButton } from '@mantine/core'
import { IconCheck, IconPlus } from '@tabler/icons-react'
import './LernzielVorschlaege.css'
import { AFB_ROEMISCH, kcBeleg, type PaketVorschlag } from '../lernzielPaket'

const AFB_FARBE = ['', 'teal', 'blue', 'grape']

/**
 * Vorschlagsliste für Lernziele (Arbeitsblatt, Tafelbild – 21.12.2026): je Vorschlag ein Knopf zum Übernehmen bzw.
 * wieder Herausnehmen, AFB als Abzeichen und darunter der Lehrplan-Eintrag, auf den sich das Ziel stützt.
 */
export function LernzielVorschlaege(props: {
  liste: PaketVorschlag[]
  gewaehlt: (v: PaketVorschlag) => boolean
  umschalten: (v: PaketVorschlag) => void
}): React.JSX.Element {
  return (
    <>
      {props.liste.map((v) => {
        const an = props.gewaehlt(v)
        return (
          <UnstyledButton
            key={v.text}
            className="tb-lernziel-vorschlag"
            data-gewaehlt={an || undefined}
            aria-pressed={an}
            onClick={() => props.umschalten(v)}
            data-tb-lernziel-vorschlag
            data-lernziel-vorschlag
          >
            <Group gap={8} wrap="nowrap" align="flex-start">
              {an ? <IconCheck size={16} style={{ flex: 'none', marginTop: 2 }} /> : <IconPlus size={16} style={{ flex: 'none', marginTop: 2 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm">{v.text}</Text>
                {v.kc && (
                  <Text size="xs" c="dimmed" data-lernziel-beleg title="Lehrplan-Eintrag, auf den sich das Ziel stützt">
                    Lehrplan: {kcBeleg(v.kc)}
                  </Text>
                )}
              </div>
              <Badge size="xs" variant="light" color={AFB_FARBE[v.afb]} style={{ flex: 'none' }} title={v.operator ? `Operator: ${v.operator}` : undefined}>
                AFB {AFB_ROEMISCH[v.afb]}
              </Badge>
            </Group>
          </UnstyledButton>
        )
      })}
    </>
  )
}
