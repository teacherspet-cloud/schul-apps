import type { ImageBlock, ImageRole } from '../../model/types'
import { isEditMode, useWs } from '../WsContext'
import { Feld, useSetter } from './hilfen'

/** „M3 Die Schultaschen" → „Die Schultaschen" (die Nummer setzt die App selbst davor) */
export const stripMaterialNo = (title: string): string => String(title ?? '').replace(/^\s*[MQB]\s?\d+\s*[:.–-]?\s*/, '')

/** Bildreihe: Einzelbilder nebeneinander mit Unterschriften, Bildnachweise gesammelt darunter. */
/**
 * Spalten einer Bildreihe.
 *
 * Material-Bilder (Karten, Quellen, Diagramme) werden ausgewertet – sie brauchen Fläche und
 * stehen deshalb höchstens zu zweit nebeneinander. Piktogramme zum Beschriften dürfen eng
 * stehen.
 */
export function galleryColumns(count: number, role: ImageRole = 'illustration'): number {
  if (role === 'material') return Math.min(count, 2)
  return count <= 4 ? count : count <= 6 ? 3 : 4
}

/**
 * Spalten auf einer Querseite (15.12.2026, Befund „Camera shots": vier Material-Bilder standen dort wie im Hochformat zu
 * zweit – zwei Reihen à 82 mm passten nicht auf die 210 mm hohe Seite, die untere Reihe samt Unterschriften war
 * abgeschnitten). Die Querseite ist 270 mm breit: bis zu vier Material-Bilder in einer Reihe, mehr auf zwei Reihen.
 */
export function galleryColumnsQuer(count: number, role: ImageRole = 'illustration'): number {
  if (role === 'material') return count <= 4 ? count : Math.min(4, Math.ceil(count / 2))
  return count <= 6 ? count : Math.min(6, Math.ceil(count / 2))
}

export function GalleryView({ block }: { block: ImageBlock }): React.JSX.Element | null {
  const { mode, actions } = useWs()
  const edit = mode === 'edit'
  // Texte auch in der Lösungsansicht bearbeitbar (30.09.2026) – Anzeige und Platzhalter folgen weiter `edit`
  const schreiben = isEditMode(mode)
  const set = useSetter(block)
  /*
   * Einzelbilder ohne Bild (08.10.2026): Auf dem Schülerblatt kein Kasten mit dem Suchauftrag mehr – nur die
   * gefundenen Bilder (Nummern bleiben, damit „Bild 3" in der Aufgabe stimmt). Ohne jedes Bild fehlt die Reihe ganz.
   * Im Editor „Bild fehlt" im Rahmen; ein Klick darauf öffnet die Bildwahl.
   */
  const alle = block.items ?? []
  const items = schreiben ? alle : alle.filter((it) => it.image)
  if (!items.length) return null
  return (
    <figure className={`ws-block ws-image ws-gallery ws-gallery-${block.role}`}>
      <div
        className="ws-gallery-grid"
        data-reihen={Math.ceil(alle.length / galleryColumns(alle.length, block.role))}
        data-reihen-quer={Math.ceil(alle.length / galleryColumnsQuer(alle.length, block.role))}
        style={
          {
            '--ws-spalten': galleryColumns(alle.length, block.role),
            '--ws-spalten-quer': galleryColumnsQuer(alle.length, block.role)
          } as React.CSSProperties
        }
      >
        {items.map((it) => {
          const k = alle.indexOf(it)
          return (
          <div className="ws-gallery-item" key={it.id}>
            <div
              className={`ws-gallery-frame ${edit ? 'ws-gallery-pick' : ''}`}
              onClick={edit ? () => actions?.pickImage?.(block.id, it.id) : undefined}
              title={edit ? 'Bild wählen' : undefined}
            >
              {it.image ? (
                <img src={it.image.dataUrl} alt={it.description} />
              ) : (
                <div className="ws-image-placeholder ws-bild-fehlt-rahmen" title={edit ? 'Bild suchen' : undefined}>
                  <strong>Bild fehlt</strong> {it.description}
                </div>
              )}
              {alle.length > 1 && <span className="ws-gallery-number">{k + 1}</span>}
            </div>
            {(it.caption || edit) && (
              <div className="ws-gallery-caption">
                <Feld
                  value={it.caption}
                  editable={schreiben}
                  placeholder="Unterschrift"
                  onChange={set((d, v) => {
                    const item = (d as ImageBlock).items?.[k]
                    if (item) item.caption = v
                  })}
                />
              </div>
            )}
          </div>
          )
        })}
      </div>
      {(block.caption || edit) && (
        <figcaption>
          <Feld value={block.caption} editable={schreiben} onChange={set((d, v) => ((d as ImageBlock).caption = v))} placeholder="Bildunterschrift" />
        </figcaption>
      )}
    </figure>
  )
}
