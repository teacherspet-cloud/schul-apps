import { Menu, Tooltip, UnstyledButton } from '@mantine/core'
import { WERKZEUGE, type MarkerWahl, type WerkzeugId } from '../markieren'

/**
 * Leiste nach dem Markieren (09.12.2026): Wie wird die Stelle angestrichen? Gleich für getippten Text (Auswahl) und
 * Handschrift (über die Wörter gezogen). Textmarker öffnen die Farben je Kriterium.
 */
export default function MarkierWerkzeug({
  x,
  y,
  marker,
  waehle,
  titel = 'Markieren:'
}: {
  x: number
  y: number
  marker: MarkerWahl[]
  waehle: (id: WerkzeugId, marker?: MarkerWahl) => void
  titel?: string
}): React.JSX.Element {
  return (
    <div
      className="rm-auswahl rm-werkzeuge"
      style={{ left: x, top: y }}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      data-rm-auswahl
    >
      <span style={{ marginRight: 2 }}>{titel}</span>
      {WERKZEUGE.map((w) =>
        w.id === 'marker' ? (
          <Menu key={w.id} position="bottom" withinPortal shadow="md">
            <Menu.Target>
              <UnstyledButton className={`rm-wz rm-wz-${w.id}`} aria-label={w.hilfe} data-rm-werkzeug={w.id}>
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
            <UnstyledButton className={`rm-wz rm-wz-${w.id}`} onClick={() => waehle(w.id)} aria-label={w.hilfe} data-rm-werkzeug={w.id}>
              <span className="rm-wz-sym">{w.symbol}</span>
              <span>{w.label}</span>
            </UnstyledButton>
          </Tooltip>
        )
      )}
    </div>
  )
}
