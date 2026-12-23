import { ActionIcon, Menu, Tooltip } from '@mantine/core'
import { IconBook2, IconBookmark, IconClipboard, IconPlus, IconRowInsertBottom, IconRowInsertTop, IconSparkles } from '@tabler/icons-react'
import { EINFUEGBARE_LABELS } from '../model/factory'
import type { WsBlockType } from '../model/types'

/**
 * Untermenü „Darüber einfügen“ / „Darunter einfügen“ im „⋯“-Menü eines Bausteins (Paket 6).
 *
 * Im Editor liegt zwischen den Bausteinen keine Lücke, die sich überfahren ließe: Die Seiten
 * sind fertig umbrochen, und ein eingeschobener „+“-Streifen veränderte den Umbruch, den die
 * Lehrkraft gerade prüft. Deshalb sitzt das Einfügen am Baustein selbst.
 */
export function EinfuegenUntermenue({
  titel,
  onWaehlen,
  onVerben,
  onEigener,
  onLeer,
  onVorlagen,
  onErzaehlung
}: {
  titel: 'Darüber einfügen' | 'Darunter einfügen'
  onWaehlen: (typ: WsBlockType) => void
  /** Sprachen mit Verbliste (30.09.2026): Aufgaben zu unregelmäßigen Verben an dieser Stelle */
  onVerben?: () => void
  /** „Eigener Baustein mit KI …" (14.12.2026): die Lehrkraft beschreibt frei, was sie braucht */
  onEigener?: () => void
  /** Einfüge-Baustein (14.12.2026): leerer Baustein, in den Material kopiert wird */
  onLeer?: () => void
  /** Meine Bausteine (14.12.2026, Etappe 3): gespeicherte Vorlagen und die der Fachschaft */
  onVorlagen?: () => void
  /** Geschichtserzählung (23.12.2026): nur Geschichte/Politik im Arbeitsblatt */
  onErzaehlung?: () => void
}): React.JSX.Element {
  return (
    <Menu.Sub position="left-start">
      <Menu.Sub.Target>
        <Menu.Sub.Item leftSection={titel === 'Darüber einfügen' ? <IconRowInsertTop size={14} /> : <IconRowInsertBottom size={14} />}>{titel}</Menu.Sub.Item>
      </Menu.Sub.Target>
      <Menu.Sub.Dropdown>
        {onEigener && (
          <Menu.Item leftSection={<IconSparkles size={14} />} onClick={onEigener} data-menue-eigener>
            Eigener Baustein mit KI …
          </Menu.Item>
        )}
        {onErzaehlung && (
          <Menu.Item leftSection={<IconBook2 size={14} />} onClick={onErzaehlung} data-menue-erzaehlung>
            Geschichtserzählung mit KI …
          </Menu.Item>
        )}
        {onLeer && (
          <Menu.Item leftSection={<IconClipboard size={14} />} onClick={onLeer} data-menue-leer>
            Leerer Baustein zum Einfügen …
          </Menu.Item>
        )}
        {onVorlagen && (
          <Menu.Item leftSection={<IconBookmark size={14} />} onClick={onVorlagen} data-menue-vorlagen>
            Aus meinen Bausteinen …
          </Menu.Item>
        )}
        {(onEigener || onLeer || onVorlagen) && <Menu.Divider />}
        {Object.entries(EINFUEGBARE_LABELS).map(([typ, label]) => (
          <Menu.Item key={typ} onClick={() => onWaehlen(typ as WsBlockType)}>
            {label}
          </Menu.Item>
        ))}
        {onVerben && (
          <>
            <Menu.Divider />
            <Menu.Item onClick={onVerben} data-menue-verben>
              Unregelmäßige Verben …
            </Menu.Item>
          </>
        )}
      </Menu.Sub.Dropdown>
    </Menu.Sub>
  )
}

/**
 * Einfügestelle ZWISCHEN zwei Gliederungspunkten (Paket 6): ein „+“, das beim Überfahren der
 * Lücke erscheint – am Tablet (ohne Maus) steht es dauernd da (app.css, `.einfuege-stelle`).
 * In der Gliederung geht das, anders als im Editor: Dort gibt es keinen Seitenumbruch, den ein
 * zusätzlicher Streifen verschieben könnte.
 */
export function EinfuegeStelle({ position, onWaehlen }: { position: number; onWaehlen: (typ: WsBlockType) => void }): React.JSX.Element {
  return (
    <div className="einfuege-stelle">
      <Menu shadow="md" position="bottom">
        <Menu.Target>
          <Tooltip label="Baustein hier einfügen">
            <ActionIcon size="sm" radius="xl" variant="light" aria-label={`Baustein an Stelle ${position + 1} einfügen`}>
              <IconPlus size={14} />
            </ActionIcon>
          </Tooltip>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>Baustein an dieser Stelle einfügen</Menu.Label>
          {Object.entries(EINFUEGBARE_LABELS).map(([typ, label]) => (
            <Menu.Item key={typ} onClick={() => onWaehlen(typ as WsBlockType)}>
              {label}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
    </div>
  )
}
