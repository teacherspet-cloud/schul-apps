import { Menu, Tooltip, UnstyledButton } from '@mantine/core'
import { useEffect, useRef } from 'react'
import { WERKZEUGE, type MarkerWahl, type WerkzeugId } from '../markieren'

/** Tastenkürzel (Etappe 4): 1–8 Werkzeuge, Korrekturzeichen tippen (R, Gr, Z …) = Fehler mit Zeichen, Enter = Fehler, Esc = schließen */
export function tastenAuswertung(puffer: string, zeichen: string[]): { fertig: string | null; warten: boolean } {
  if (!puffer) return { fertig: null, warten: false }
  const genau = zeichen.find((z) => z === puffer) ?? zeichen.find((z) => z.toLowerCase() === puffer.toLowerCase()) ?? null
  const laenger = zeichen.some((z) => z.length > puffer.length && z.toLowerCase().startsWith(puffer.toLowerCase()))
  return { fertig: laenger ? null : genau, warten: laenger }
}

/**
 * Leiste nach dem Markieren (09.12.2026): Wie wird die Stelle angestrichen? Gleich für getippten Text (Auswahl) und
 * Handschrift (über die Wörter gezogen). Textmarker öffnen die Farben je Kriterium.
 */
export default function MarkierWerkzeug({
  x,
  y,
  marker,
  waehle,
  titel = 'Markieren:',
  zeichen = [],
  schliessen
}: {
  x: number
  y: number
  marker: MarkerWahl[]
  waehle: (id: WerkzeugId, marker?: MarkerWahl, zeichen?: string) => void
  titel?: string
  /** Korrekturzeichen des Fachs – direkt tippbar */
  zeichen?: string[]
  schliessen?: () => void
}): React.JSX.Element {
  const puffer = useRef('')
  const uhr = useRef<number | undefined>(undefined)
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      const ziel = e.target as HTMLElement | null
      if (ziel?.closest?.('input, textarea, [contenteditable="true"]') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') {
        schliessen?.()
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        waehle('fehler')
        return
      }
      if (/^[1-8]$/.test(e.key) && !puffer.current) {
        e.preventDefault()
        const w = WERKZEUGE[Number(e.key) - 1]
        if (w) waehle(w.id, w.id === 'marker' ? marker[0] : undefined)
        return
      }
      if (e.key.length !== 1 || !zeichen.length) return
      e.preventDefault()
      puffer.current += e.key
      window.clearTimeout(uhr.current)
      const { fertig, warten } = tastenAuswertung(puffer.current, zeichen)
      const nehmen = (z: string | null): void => {
        puffer.current = ''
        if (z) waehle('fehler', undefined, z)
      }
      if (fertig) return nehmen(fertig)
      if (warten) {
        uhr.current = window.setTimeout(
          () =>
            nehmen(
              tastenAuswertung(
                puffer.current,
                zeichen.filter((z) => z.length === puffer.current.length)
              ).fertig
            ),
          700
        )
        return
      }
      puffer.current = ''
    }
    window.addEventListener('keydown', taste)
    return () => {
      window.removeEventListener('keydown', taste)
      window.clearTimeout(uhr.current)
    }
  }, [waehle, marker, zeichen, schliessen])
  return (
    <div
      className="rm-auswahl rm-werkzeuge"
      style={{ left: x, top: y }}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      data-rm-auswahl
    >
      <Tooltip label="Tasten: 1–8 Werkzeug · Korrekturzeichen tippen (R, Gr, Z …) · Enter = Fehler · Esc = schließen" withinPortal openDelay={300}>
        <span style={{ marginRight: 2, cursor: 'help' }}>{titel}</span>
      </Tooltip>
      {WERKZEUGE.map((w, i) =>
        w.id === 'marker' ? (
          <Menu key={w.id} position="bottom" withinPortal shadow="md">
            <Menu.Target>
              <UnstyledButton className={`rm-wz rm-wz-${w.id}`} aria-label={w.hilfe} data-rm-werkzeug={w.id} title={`Taste ${i + 1}`}>
                <span className="rm-wz-sym">{w.symbol}</span>
                <span>{w.label}</span>
              </UnstyledButton>
            </Menu.Target>
            {/* Klick ins Farbmenü darf die Auswahl im Text nicht aufheben */}
            <Menu.Dropdown onMouseDown={(e) => e.preventDefault()}>
              <Menu.Label>{marker.some((m) => m.kriterium) ? 'Kriterium' : 'Farbe'}</Menu.Label>
              {marker.map((m, i) => (
                <Menu.Item
                  key={m.farbe}
                  leftSection={<span className="rm-farbfeld" style={{ background: m.farbe }} />}
                  onClick={() => waehle('marker', m)}
                  data-rm-marker-farbe={i}
                >
                  {m.kriterium || `Farbe ${i + 1}`}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        ) : (
          <Tooltip key={w.id} label={w.hilfe} withinPortal openDelay={400}>
            <UnstyledButton
              className={`rm-wz rm-wz-${w.id}`}
              onClick={() => waehle(w.id)}
              aria-label={w.hilfe}
              data-rm-werkzeug={w.id}
              title={`Taste ${i + 1}`}
            >
              <span className="rm-wz-sym">{w.symbol}</span>
              <span>{w.label}</span>
            </UnstyledButton>
          </Tooltip>
        )
      )}
    </div>
  )
}
