/**
 * Uhren auf dem Arbeitsblatt (08.12.2026, abgestimmt mit der Lehrkraft): die KI wählt Art und Uhrzeit, die Lehrkraft stellt
 * im Bearbeiten um (Klick auf die Uhr; die Lösung rechnet die App dann neu). Leere Uhren zeigen auf dem Lösungsblatt die Zeiger bzw. Ziffern in Rot.
 */
import { Checkbox, Popover, Select, Stack, Text, TextInput } from '@mantine/core'
import { useState } from 'react'
import { istDigital, UHR_ART_NAME, UHR_ARTEN, uhrStilBereinigt, uhrSvgFuerBlatt, zeitNormiert, type UhrArt, type UhrStil } from '@shared/uhrBilder'


/**
 * Offenes Einstellungsfenster über ein Neuzeichnen hinweg: Nach jeder Änderung misst die Seitenaufteilung neu und baut
 * die Uhr neu auf – das Fenster soll dabei offen bleiben, damit die Lehrkraft mehrere Angaben nacheinander ändern kann
 */
let offenBei: string | null = null

export function UhrFeld({
  zeit,
  stil = {},
  loesung,
  bearbeitbar,
  aendern,
  className = 'ws-part-uhr',
  kennung
}: {
  zeit: string
  stil?: UhrStil
  loesung: boolean
  bearbeitbar: boolean
  aendern?: (zeit: string, stil: UhrStil) => void
  className?: string
  /** Eindeutig je Uhr auf dem Blatt (Baustein und Teilaufgabe) */
  kennung?: string
}): React.JSX.Element {
  const [offen, setOffen0] = useState(() => Boolean(kennung && offenBei === kennung))
  const setOffen = (o: boolean | ((x: boolean) => boolean)): void =>
    setOffen0((x) => {
      const neu = typeof o === 'function' ? o(x) : o
      if (kennung) offenBei = neu ? kennung : offenBei === kennung ? null : offenBei
      return neu
    })
  const bild = <span className={className} data-uhr={zeit} data-uhr-art={stil.art ?? 'analog'} dangerouslySetInnerHTML={{ __html: uhrSvgFuerBlatt(zeit, stil, loesung) }} />
  if (!bearbeitbar || !aendern) return bild
  return (
    <Popover opened={offen} onChange={setOffen} position="right-start" withArrow shadow="md" withinPortal>
      <Popover.Target>
        <span role="button" tabIndex={0} title="Uhr bearbeiten" style={{ cursor: 'pointer', display: 'inline-block' }} onClick={() => setOffen((o) => !o)} data-uhr-bearbeiten>
          {bild}
        </span>
      </Popover.Target>
      <Popover.Dropdown>
        <UhrEinstellungen zeit={zeit} stil={stil} aendern={aendern} />
      </Popover.Dropdown>
    </Popover>
  )
}

function UhrEinstellungen({ zeit, stil, aendern }: { zeit: string; stil: UhrStil; aendern: (zeit: string, stil: UhrStil) => void }): React.JSX.Element {
  const [text, setText] = useState(zeit)
  const art = stil.art ?? 'analog'
  const setze = (teil: Partial<UhrStil>): void => aendern(zeit, uhrStilBereinigt({ ...stil, ...teil }))
  return (
    <Stack gap="xs" w={250} data-uhr-einstellungen>
      <Text fw={600} size="sm">
        Uhr
      </Text>
      <TextInput
        label="Uhrzeit (h:mm)"
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
        onBlur={() => zeitNormiert(text) && aendern(zeitNormiert(text), stil)}
        onKeyDown={(e) => e.key === 'Enter' && zeitNormiert(text) && aendern(zeitNormiert(text), stil)}
        error={text && !zeitNormiert(text) ? 'z. B. 3:15 oder 15:15' : undefined}
        data-uhr-zeit
      />
      <Select
        label="Art"
        data={UHR_ARTEN.map((a) => ({ value: a, label: UHR_ART_NAME[a] }))}
        value={art}
        onChange={(v) => v && setze({ art: v as UhrArt })}
        allowDeselect={false}
        comboboxProps={{ withinPortal: false }}
        data-uhr-art-wahl
      />
      <Checkbox label={istDigital(art) ? 'Leer – Uhrzeit eintragen lassen' : 'Ohne Zeiger – Zeiger einzeichnen lassen'} checked={Boolean(stil.leer)} onChange={(e) => setze({ leer: e.currentTarget.checked })} />
      {!istDigital(art) && art !== 'bahnhof' && (
        <Checkbox label="Ohne Ziffern (nur Striche)" checked={Boolean(stil.ohneZiffern)} onChange={(e) => setze({ ohneZiffern: e.currentTarget.checked })} />
      )}
      {art === 'analog' && <Checkbox label="Minutenhilfe am Rand (past/to …)" checked={Boolean(stil.hilfe)} onChange={(e) => setze({ hilfe: e.currentTarget.checked })} />}
      {istDigital(art) && <Checkbox label="24 Stunden (15:15)" checked={Boolean(stil.h24)} onChange={(e) => setze({ h24: e.currentTarget.checked })} />}
    </Stack>
  )
}

/** Uhrenreihe A, B, C … als Material über den Teilaufgaben */
export function UhrReihe({
  uhren,
  bearbeitbar,
  aendern,
  kennung
}: {
  kennung?: string
  uhren: { zeit: string; stil: UhrStil }[]
  bearbeitbar: boolean
  aendern?: (i: number, zeit: string, stil: UhrStil) => void
}): React.JSX.Element {
  return (
    <div className="ws-uhrenreihe" data-unit data-bindet data-uhrenreihe>
      {uhren.map((u, i) => (
        <div className="ws-uhrenreihe-eintrag" key={i}>
          <span className="ws-uhrenreihe-buchstabe">{String.fromCharCode(65 + i)}</span>
          <UhrFeld
            zeit={u.zeit}
            stil={u.stil}
            loesung={false}
            bearbeitbar={bearbeitbar}
            aendern={aendern ? (z, s) => aendern(i, z, s) : undefined}
            className="ws-uhrenreihe-uhr"
            kennung={kennung ? `${kennung}-reihe-${i}` : undefined}
          />
        </div>
      ))}
    </div>
  )
}

