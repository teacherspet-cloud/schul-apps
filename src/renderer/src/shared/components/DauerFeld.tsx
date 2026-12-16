/**
 * Eingabefeld für eine Dauer (16.12.2026): nimmt „1:30", „1,5", „90 s" oder eine Zahl in der Grundeinheit an und zeigt
 * nach dem Verlassen „m:ss". Grenzen werden beim Verlassen eingehalten; Unlesbares meldet das Feld, ohne den Wert zu ändern.
 */
import { TextInput, type TextInputProps } from '@mantine/core'
import { useEffect, useState } from 'react'
import { dauerAlsText, leseDauer } from '../dauer'

export function DauerFeld({
  sekunden,
  onSekunden,
  einheit,
  minSek,
  maxSek,
  ...rest
}: Omit<TextInputProps, 'value' | 'onChange' | 'error'> & {
  /** 0 = leer */
  sekunden: number
  onSekunden: (sekunden: number) => void
  /** Bedeutung einer bloßen Zahl */
  einheit: 'min' | 'sek'
  minSek?: number
  maxSek?: number
}): React.JSX.Element {
  const [text, setText] = useState(dauerAlsText(sekunden))
  const [fehler, setFehler] = useState('')
  const [fokus, setFokus] = useState(false)
  useEffect(() => {
    if (!fokus) setText(dauerAlsText(sekunden))
  }, [sekunden, fokus])

  const uebernehmen = (t: string, endgueltig: boolean): void => {
    const s = leseDauer(t, einheit)
    if (s === null) {
      // Halbe Eingaben („1:") nicht schon beim Tippen bemängeln
      if (endgueltig) setFehler('Zum Beispiel 1:30, 1,5 oder 90 s')
      return
    }
    setFehler('')
    if (s === 0) {
      onSekunden(0)
      if (endgueltig) setText('')
      return
    }
    const begrenzt = Math.min(maxSek ?? Infinity, Math.max(minSek ?? 0, s))
    // Während des Tippens nur übernehmen, was schon in den Grenzen liegt; beim Verlassen begrenzen
    if (endgueltig || begrenzt === s) onSekunden(begrenzt)
    // Nach dem Verlassen immer in der Form „m:ss" – auch wenn sich der Wert nicht geändert hat
    if (endgueltig) setText(dauerAlsText(begrenzt))
  }

  return (
    <TextInput
      {...rest}
      value={text}
      error={fehler || undefined}
      placeholder={rest.placeholder ?? (einheit === 'min' ? 'z. B. 1:30' : 'z. B. 90 oder 1:30')}
      onFocus={() => setFokus(true)}
      onChange={(e) => {
        setText(e.currentTarget.value)
        uebernehmen(e.currentTarget.value, false)
      }}
      onBlur={() => {
        setFokus(false)
        uebernehmen(text, true)
      }}
    />
  )
}
