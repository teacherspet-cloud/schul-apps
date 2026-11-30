import { RichText } from '../../../../shared/richtext/RichText'
import { notenvorschlag } from '@shared/diktat'
import type { DiktatBlock } from '../../model/types'
import { diktatInhalt } from '../../didactics/diktat'
import { isKeyMode, useWs } from '../WsContext'
import { tonAktuell } from '../../diktatVertonung'
import type { PlacedItem } from '../paginate'
import { FortsetzungsHinweis } from './hilfen'

/**
 * Diktat (26.11.2026) – auf dem Schülerblatt nur, was die Form braucht (Laufzettel, Dosenstreifen,
 * Partnertexte, Wendesätze), beim klassischen Diktat und Lückendiktat gar nichts: Dort steht nur die
 * Niederschrift-Aufgabe. Im Lösungsteil und im Editor das Lehrkraftblatt (didactics/diktat.ts › diktatInhalt).
 * Jeder Teil ist eine Einheit für den Seitenumbruch – seit 30.11.2026 wird der Baustein auch an diesen Einheiten
 * geteilt (SheetPages TEILBAR), z. B. lange Partnertexte.
 */
export function DiktatView({ block, placed }: { block: DiktatBlock; placed?: PlacedItem }): React.JSX.Element | null {
  const { mode } = useWs()
  const edit = mode === 'edit'
  const lehrkraft = isKeyMode(mode)
  /*
   * Im Editor (30.11.2026): dieselbe Fassung wie im Druck – die Seitenaufteilung misst sie so. Das Lehrkraftblatt
   * (Text, Ablauf, Fehlerzählung, Noten) steht als eigene Seiten vor dem Blatt (DiktatSeiten.tsx › DiktatEditorSeiten);
   * hier nur eine Marke im Seitenrand, die keinen Platz braucht und dorthin führt.
   */
  const teile = diktatInhalt(block, false, notenvorschlag)
  const marke = edit ? (
    <div className="ws-diktat-marke-anker">
      <button
        type="button"
        className="ws-diktat-marke"
        data-diktat-marke
        title="Vorlesetext und Hinweise stehen vor Seite 1 – dort bearbeiten"
        onClick={() => document.querySelector(`[data-diktat-editor="${CSS.escape(block.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      >
        ✎ Diktat
      </button>
    </div>
  ) : null
  /*
   * Vorlesestimme (26.11.2026): Auf dem Schülerblatt nur ein unsichtbarer Anker mit Adresse und Zeitmarken – kein Text.
   * Die digitale Ansicht (onlinetest/DiktatAbspieler.tsx) liest ihn und zeigt den Abspieler.
   */
  const ton =
    !lehrkraft && tonAktuell(block) ? (
      <span hidden className="ws-diktat-ton" data-diktat-ton={block.ton!.url} data-zeitmarken={block.ton!.zeitmarken.join(',')} data-sekunden={block.ton!.sekunden ?? ''} />
    ) : null
  /*
   * Lösungsteil (30.11.2026): Vorlesetext und Hinweise stehen jetzt als eigene Seiten VOR den Schülerseiten
   * (DiktatSeiten.tsx) – hier nur ein Verweis statt eines zweiten, unübersichtlichen Kastens.
   */
  if (lehrkraft)
    return (
      <div className="ws-block ws-diktat-verweis" data-diktat-verweis data-unit>
        {block.title || 'Diktat'}: Vorlesetext, Ablauf und Notenvorschlag stehen auf den ersten Seiten dieser Ausgabe.
      </div>
    )
  if (!teile.length)
    return ton || marke ? (
      <>
        {ton}
        {marke}
      </>
    ) : null
  // Die Einheiten in der Reihenfolge der Messung; ein Stück zeigt nur seine (placed.from … placed.to)
  const einheiten: React.JSX.Element[] = teile.map((t, i) => {
    if (t.art === 'hinweis')
      return (
        <div key={i} className="ws-diktat-hinweis" data-unit>
          {t.text}
        </div>
      )
    if (t.art === 'text')
      return (
        <div key={i} className="ws-diktat-text" data-unit>
          {t.titel && <div className="ws-diktat-teiltitel">{t.titel}</div>}
          <RichText value={t.text} editable={false} />
        </div>
      )
    if (t.art === 'liste')
      return (
        <div key={i} className="ws-diktat-liste" data-unit>
          <div className="ws-diktat-teiltitel">{t.titel}</div>
          <ol>
            {t.punkte.map((p, k) => (
              <li key={k}>{p}</li>
            ))}
          </ol>
        </div>
      )
    return (
      <div key={i} className="ws-diktat-streifen" data-unit>
        <div className="ws-diktat-teiltitel">✂ {t.titel}</div>
        {t.streifen.map((s, k) => (
          <div key={k} className="ws-diktat-streifen-eins">
            <span className="ws-diktat-nr">{k + 1}</span> {s}
          </div>
        ))}
      </div>
    )
  })
  const von = placed?.from ?? 0
  const bis = placed?.to ?? einheiten.length
  return (
    <div className={`ws-block ws-diktat ${placed?.continued ? 'ws-continued' : ''}`} data-diktat={block.form}>
      {von === 0 ? (
        <>
          {ton}
          {marke}
        </>
      ) : (
        <FortsetzungsHinweis bezeichnung={block.title || 'Diktat'} />
      )}
      {einheiten.slice(von, bis)}
    </div>
  )
}
