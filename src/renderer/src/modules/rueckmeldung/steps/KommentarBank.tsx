import { ActionIcon, Badge, Button, Group, Popover, ScrollArea, Stack, Text, TextInput, Tooltip, UnstyledButton } from '@mantine/core'
import { IconBooks, IconShare, IconSparkles, IconStar, IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import { notifyError, notifySuccess } from '../../../shared/util'
import { zeichenGruppe } from '../../../shared/korrekturzeichen'
import { useAppSettings } from '../../../shared/settingsStore'
import { fachKommentarTeilen, fachVorgabenSpeichern, useFachVorgaben } from '../../../shared/fachvorgaben'
import { aufServer } from '../../../shared/plattform'
import { werkzeugVon } from '../markieren'
import { bankText, eintraegeBereinigt, eintragAus, grundbank, passendeEintraege, randSprache, SPRACH_NAME, type BankEintrag } from '../kommentarbank'
import type { RandKommentar } from '../model/types'
import { useBlatt } from './blattTeile'

/** Alle Einträge für ein Fach: eigene, Fachgruppe, Grundbank */
export function useBank(subjectId: string): { liste: BankEintrag[]; eigene: BankEintrag[] } {
  const gruppe = zeichenGruppe(subjectId)
  const roh = useAppSettings((s) => s.settings.kommentarbank)
  const fach = useFachVorgaben((s) => s.vorgaben[subjectId]?.kommentare)
  const eigene = eintraegeBereinigt(roh, 'eigen').filter((e) => e.gruppe === gruppe)
  const geteilt = eintraegeBereinigt(fach, 'fach')
  return { liste: [...eigene, ...geteilt, ...grundbank(gruppe)], eigene }
}

/** Hinweis an die KI für einen Kommentarvorschlag: Art der Stelle, Sprache, passende Bausteine */
export function kiHinweisFuer(k: RandKommentar, bausteine: BankEintrag[], sprache: ReturnType<typeof randSprache>): string {
  const art = k.art === 'lob' ? 'Lob (was gelungen ist und warum)' : k.art === 'hinweis' ? 'Hinweis oder Frage' : 'Fehler mit Verbesserung und nächstem Schritt'
  return [
    `Schreibe den Randkommentar zur markierten Stelle „${k.zitat}" neu: ${art}, kurz (höchstens 2 Sätze), konkret zu genau dieser Stelle.`,
    sprache !== 'de' ? `Sprache des Kommentars: ${SPRACH_NAME[sprache]}.` : '',
    bausteine.length
      ? `Passende Bausteine aus der Kommentarbank (an die Stelle anpassen, nicht wörtlich übernehmen): ${bausteine
          .slice(0, 4)
          .map((b) => `„${bankText(b, sprache, k.verbesserung)}"`)
          .join('; ')}`
      : '',
    'Art, Zeichen und Stelle bleiben, wie die Lehrkraft sie markiert hat.'
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Kommentarbank an einer Randnotiz (09.12.2026, Etappe 4): passende Einträge (gleiches Werkzeug/Zeichen/Art zuerst),
 * Suche, ein Klick setzt den Text (in der Sprache der Randkommentare); „KI-Vorschlag" schreibt einen Kommentar zur
 * Stelle mit den Bausteinen als Anregung; „In meine Bank" und „Mit der Fachgruppe teilen" für den aktuellen Text.
 */
export default function KommentarBank({ k, setzeText }: { k: RandKommentar; setzeText: (t: string, eintrag: BankEintrag) => void }): React.JSX.Element {
  const c = useBlatt()
  const [offen, setOffen] = useState(false)
  const [suche, setSuche] = useState('')
  const { liste } = useBank(c.r.meta.subjectId)
  const sprache = randSprache(c.r.meta)
  const darf = useFachVorgaben((s) => s.darf.includes(c.r.meta.subjectId))
  const vorgaben = useFachVorgaben((s) => s.vorgaben[c.r.meta.subjectId])
  const settings = useAppSettings((s) => s.settings)
  const update = useAppSettings((s) => s.update)
  const treffer = passendeEintraege(liste, { art: k.art, zeichen: k.zeichen, werkzeug: werkzeugVon(k) }, suche, 15)
  const gruppe = zeichenGruppe(c.r.meta.subjectId)
  const text = c.roh(k.text).trim()

  const inMeineBank = async (): Promise<void> => {
    const neu = eintragAus({ ...k, text }, gruppe, 'eigen')
    const alt = eintraegeBereinigt(settings.kommentarbank, 'eigen')
    if (alt.some((e) => e.text.toLowerCase() === text.toLowerCase())) return notifySuccess('Steht schon in der eigenen Bank.')
    await update({ kommentarbank: [...alt, neu] })
    notifySuccess('In die eigene Kommentarbank übernommen.')
  }
  const eigenLoeschen = async (id: string): Promise<void> => {
    await update({ kommentarbank: eintraegeBereinigt(settings.kommentarbank, 'eigen').filter((e) => e.id !== id) })
  }
  const teilen = async (): Promise<void> => {
    try {
      await fachKommentarTeilen(c.r.meta.subjectId, eintragAus({ ...k, text }, gruppe, 'fach'))
      notifySuccess('Mit der Fachgruppe geteilt.')
    } catch (e) {
      notifyError(e, 'Teilen nicht möglich')
    }
  }
  const fachLoeschen = async (id: string): Promise<void> => {
    try {
      await fachVorgabenSpeichern(c.r.meta.subjectId, { ...(vorgaben ?? {}), kommentare: (vorgaben?.kommentare ?? []).filter((e) => e.id !== id) })
    } catch (e) {
      notifyError(e, 'Löschen nicht möglich')
    }
  }

  return (
    <Popover opened={offen} onChange={setOffen} position="bottom-end" width={380} withinPortal shadow="md" trapFocus={false}>
      <Popover.Target>
        <Tooltip label="Kommentarbank">
          <ActionIcon size="sm" variant="subtle" onClick={() => setOffen((o) => !o)} aria-label="Kommentarbank" data-rm-bank>
            <IconBooks size={14} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown p="xs" data-rm-bank-fenster onMouseDown={(e) => e.stopPropagation()}>
        <Stack gap={6}>
          <Group justify="space-between" gap={4}>
            <Text size="sm" fw={600}>
              Kommentarbank
            </Text>
            {sprache !== 'de' && (
              <Badge size="xs" variant="light">
                {SPRACH_NAME[sprache]}
              </Badge>
            )}
          </Group>
          <TextInput size="xs" placeholder="Suchen …" value={suche} onChange={(e) => setSuche(e.currentTarget.value)} data-rm-bank-suche />
          <ScrollArea.Autosize mah={260}>
            <Stack gap={2}>
              {treffer.map((e) => (
                <Group key={e.id} gap={4} wrap="nowrap" align="flex-start">
                  <UnstyledButton
                    className="rm-bank-eintrag"
                    onClick={() => {
                      setzeText(bankText(e, sprache, k.verbesserung), e)
                      setOffen(false)
                    }}
                    data-rm-bank-eintrag={e.id}
                  >
                    <Text size="xs">
                      {e.zeichen && <b>{e.zeichen} </b>}
                      {bankText(e, sprache, k.verbesserung || '…')}
                    </Text>
                    <Text size="10px" c="dimmed">
                      {e.quelle === 'eigen' ? 'eigener' : e.quelle === 'fach' ? `Fachgruppe${e.von ? ` · ${e.von}` : ''}` : 'Grundbank'} ·{' '}
                      {e.ebene === 'prozess' ? 'Vorgehen' : e.ebene === 'selbst' ? 'Selbstkontrolle' : 'Aufgabe'}
                    </Text>
                  </UnstyledButton>
                  {(e.quelle === 'eigen' || (e.quelle === 'fach' && darf)) && (
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      color="gray"
                      aria-label="Aus der Bank löschen"
                      onClick={() => (e.quelle === 'eigen' ? eigenLoeschen(e.id) : fachLoeschen(e.id))}
                    >
                      <IconTrash size={12} />
                    </ActionIcon>
                  )}
                </Group>
              ))}
              {!treffer.length && (
                <Text size="xs" c="dimmed">
                  Nichts gefunden.
                </Text>
              )}
            </Stack>
          </ScrollArea.Autosize>
          <Group gap={4}>
            <Button
              size="compact-xs"
              variant="light"
              leftSection={<IconSparkles size={12} />}
              onClick={() => {
                c.stab({ art: 'rand', id: k.id }, 'hinweis', kiHinweisFuer(k, treffer, sprache))
                setOffen(false)
              }}
              data-rm-bank-ki
            >
              KI-Vorschlag
            </Button>
            <Button size="compact-xs" variant="subtle" leftSection={<IconStar size={12} />} disabled={!text} onClick={inMeineBank} data-rm-bank-speichern>
              In meine Bank
            </Button>
            {aufServer() && (
              <Button size="compact-xs" variant="subtle" leftSection={<IconShare size={12} />} disabled={!text} onClick={teilen} data-rm-bank-teilen>
                Mit Fachgruppe teilen
              </Button>
            )}
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}
