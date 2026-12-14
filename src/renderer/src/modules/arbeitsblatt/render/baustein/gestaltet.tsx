import { RichText } from '../../../../shared/richtext/RichText'
import { ausfuellbar, gitterTreffer, gitterWoerter, gitterZeilen, STANDARD_HOEHE, zeilenVon } from '../../model/gestaltet'
import type { GestaltetBlock, GestaltetFeld } from '../../model/types'
import type { PlacedItem } from '../paginate'
import { isEditMode, isKeyMode, useWs } from '../WsContext'
import { Feld, FortsetzungsHinweis, useSetter } from './hilfen'

/**
 * Freier Baustein „Gestaltet" (14.12.2026): Raster aus Feldern, von der App gezeichnet. Jede Rasterzeile ist eine
 * Einheit des Seitenumbruchs (data-unit) – ein langes Domino bricht zwischen zwei Kartenreihen um, nie mitten in einer.
 * Lösungen je Feld erscheinen nur im Lösungsblatt (rot wie überall).
 */
export function GestaltetView({ block, placed }: { block: GestaltetBlock; placed?: PlacedItem }): React.JSX.Element {
  const ctx = useWs()
  const schreiben = isEditMode(ctx.mode)
  const edit = ctx.mode === 'edit'
  const key = isKeyMode(ctx.mode)
  const set = useSetter(block)
  const spalten = Math.min(6, Math.max(1, block.spalten || 1))
  const zeilen = zeilenVon(block.felder, spalten)
  const von = placed?.from ?? 0
  const bis = placed?.to ?? zeilen.length
  const LINIE_MM = ctx.schreibRegel?.linieMm ?? 8.5
  const feldSetzen = (id: string, wert: (f: GestaltetFeld, v: string) => void): ((v: string) => void) | undefined =>
    set((d, v) => {
      const f = (d as GestaltetBlock).felder.find((x) => x.id === id)
      if (f) wert(f, v)
    })

  const inhalt = (f: GestaltetFeld): React.ReactNode => {
    const hoehe = f.hoeheMm ?? STANDARD_HOEHE[f.art]
    const text = (klasse?: string, platzhalter?: string): React.ReactNode =>
      f.text || schreiben ? (
        <RichText
          className={klasse}
          value={f.text}
          editable={schreiben}
          placeholder={edit ? platzhalter : undefined}
          onChange={feldSetzen(f.id, (x, v) => (x.text = v))}
        />
      ) : null
    const loesung = key && f.loesung ? <div className="ws-key-text ws-gestaltet-loesung">{f.loesung}</div> : null
    switch (f.art) {
      case 'text':
        return (
          <>
            {text(undefined, 'Text')}
            {loesung}
          </>
        )
      case 'linien': {
        const n = Math.max(1, Math.round(hoehe / LINIE_MM))
        return (
          <>
            {text('ws-gestaltet-kopf')}
            {key && f.loesung ? loesung : Array.from({ length: n }, (_, i) => <div key={i} className="ws-line" />)}
          </>
        )
      }
      case 'kaestchen':
        return (
          <>
            {text('ws-gestaltet-kopf')}
            <div className="ws-workspace-area ws-workspace-grid" style={{ height: `${hoehe}mm` }} data-feld-flaeche={key ? undefined : ''}>
              {loesung}
            </div>
          </>
        )
      case 'luecke':
        return (
          <div className="ws-gestaltet-luecke">
            {text(undefined, 'Text vor der Lücke')}
            {key && f.loesung ? <span className="ws-gap-key">{f.loesung}</span> : <span className="ws-gestaltet-strich" data-feld-luecke />}
          </div>
        )
      case 'bild':
        return f.bild?.dataUrl ? (
          <img className="ws-gestaltet-bild" src={f.bild.dataUrl} alt={f.bild.beschreibung} style={{ maxHeight: `${hoehe}mm` }} />
        ) : (
          <div className="ws-gestaltet-bild-platz" style={{ height: `${hoehe}mm` }} data-gestaltet-bild-offen>
            {edit && (
              <span>
                Bild: {f.bild?.beschreibung}
                {ctx.actions?.pickImage && (
                  <>
                    <br />
                    <button
                      type="button"
                      className="ws-gestaltet-bild-knopf"
                      onClick={() => ctx.actions?.pickImage?.(block.id, f.id)}
                      data-gestaltet-bild-waehlen
                    >
                      Bild suchen oder erzeugen …
                    </button>
                  </>
                )}
              </span>
            )}
          </div>
        )
      case 'sprechblase':
        return (
          <div className="ws-gestaltet-blase" style={{ minHeight: `${hoehe}mm` }} data-feld-flaeche={!key && ausfuellbar(f) ? '' : undefined}>
            {text(undefined, 'Sprechblase')}
            {loesung}
          </div>
        )
      case 'gitter': {
        const g = gitterZeilen(f.text)
        const treffer = key ? gitterTreffer(g, gitterWoerter(f.loesung ?? '')) : new Set<string>()
        return (
          <>
            <table className="ws-gestaltet-gitter">
              <tbody>
                {g.map((z, i) => (
                  <tr key={i}>
                    {z.map((c, j) => (
                      <td key={j} className={treffer.has(`${i},${j}`) ? 'ws-gestaltet-treffer' : undefined}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {schreiben && !key && (
              <RichText className="ws-gestaltet-gitter-quelle" value={f.text} editable onChange={feldSetzen(f.id, (x, v) => (x.text = v))} />
            )}
            {loesung}
          </>
        )
      }
      case 'leer':
        return <div style={{ height: `${hoehe}mm` }}>{loesung}</div>
    }
  }

  // Mit Feldern zum Ausfüllen zählt der Baustein wie eine Aufgabe (14.12.2026): Nummer, und das Schülerblatt wertet ihn aus
  const nummer = ctx.taskNumbers.get(block.id)
  return (
    <div
      className={`ws-block ws-gestaltet${nummer !== undefined ? ' ws-task' : ''}${block.karten ? ' ws-gestaltet-karten' : ''}${
        placed?.continued ? ' ws-continued' : ''
      }`}
      data-gestaltet
    >
      {von > 0 && <FortsetzungsHinweis bezeichnung={block.title || (nummer !== undefined ? `Aufgabe ${nummer}` : 'Fortsetzung')} />}
      {von === 0 && (block.title || edit || nummer !== undefined) && (
        <div className="ws-gestaltet-titel">
          {nummer !== undefined && <span className={`ws-task-num ws-num-${ctx.taskStyle.numberStyle}`}>{nummer}</span>}
          <Feld value={block.title} editable={schreiben} placeholder="Überschrift" onChange={set((d, v) => ((d as GestaltetBlock).title = v))} />
        </div>
      )}
      {von === 0 && (block.anweisung || edit) && (
        <div className={`ws-gestaltet-anweisung${nummer !== undefined ? ' ws-task-instruction' : ''}`}>
          {block.karten && (
            <span className="ws-gestaltet-schere" aria-hidden>
              ✂
            </span>
          )}
          <Feld value={block.anweisung} editable={schreiben} placeholder="Arbeitsanweisung" onChange={set((d, v) => ((d as GestaltetBlock).anweisung = v))} />
        </div>
      )}
      {zeilen.slice(von, bis).map((zeile, i) => (
        <div key={von + i} data-unit className="ws-gestaltet-zeile" style={{ gridTemplateColumns: `repeat(${spalten}, minmax(0, 1fr))` }}>
          {zeile.map((f) => (
            <div
              key={f.id}
              className={`ws-gestaltet-feld ws-gestaltet-${f.art} ws-gestaltet-rahmen-${
                block.karten ? 'gestrichelt' : f.rahmen ?? (f.art === 'text' ? 'ohne' : 'voll')
              }${f.betont ? ' ws-gestaltet-betont' : ''}${f.ausrichtung === 'mitte' ? ' ws-gestaltet-mitte' : ''}`}
              style={{ gridColumn: `span ${Math.min(spalten, Math.max(1, f.breite ?? 1))}` }}
              data-gestaltet-feld={f.art}
            >
              {inhalt(f)}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
