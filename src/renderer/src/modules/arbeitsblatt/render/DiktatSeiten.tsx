/**
 * Diktat für die Lehrkraft (30.11.2026, abgestimmt mit der Lehrkraft): Diktate waren „zu unübersichtlich" – der
 * Vorlesetext stand mitten im Lösungsteil, klein, zwischen Ablauf und Notenschlüssel. Jetzt vor den Schülerseiten:
 *  - Seite 1 VORLESETEXT: nur Titel und Text – groß, weiter Zeilenabstand, Blocksatz OHNE Silbentrennung (Flattersatz
 *    wählbar), Diktierpausen als „ / ", Zielwörter fett (seit 30.11.2026 abends, vorher nicht); deutlicher Abstand zu allem anderen.
 *  - Seite 2 HINWEISE: Form, Wortzahl, Ablauf, Fehlerzählung, Notenvorschlag, ggf. Zwillingstext.
 * Für Arbeitsblatt, Lernzielkontrolle und Klassenarbeit (alle drucken über buildWorksheetHtml/buildWorksheetDocx).
 * Klasse `ws-teacher-page`: Lernende bekommen diese Seiten nie (loesungFuerLernende entfernt sie).
 */
import { notenvorschlag } from '@shared/diktat'
import { RichText } from '../../../shared/richtext/RichText'
import { Feld } from './baustein/hilfen'
import { diktatInfoTeile, diktatInhalt, fetteZielwoerter, vorleseAbsaetze, vorleseAnzeige, vorleseStuecke } from '../didactics/diktat'
import type { DiktatBlock, Sheet, WorksheetMeta, WsBlock } from '../model/types'

/**
 * Ein Diktat, das auf dem Schülerblatt NICHTS zeigt (klassisches Diktat, Lückendiktat ohne Streifen, „nur Vorleseseite")
 * – 01.12.2026, Befund LZK „Gewitter im Wald": Im Editor stand dafür ein leerer Rahmen mit Werkzeugleiste mitten im
 * Blatt. Die Editoren setzen solche Diktate ohne Rahmen (nur die Randmarke); bearbeitet und entfernt wird auf der
 * Vorleseseite (DiktatEditorSeiten).
 */
export const diktatNurVorlesen = (b: WsBlock): boolean => b.type === 'diktat' && diktatInhalt(b, false, notenvorschlag).length === 0

/** Diktate eines Blattes – derselbe Text in mehreren Blättern (Fassungen) nur einmal */
export function diktateDerBlaetter(sheets: Sheet[]): DiktatBlock[] {
  const gesehen = new Set<string>()
  const aus: DiktatBlock[] = []
  for (const s of sheets)
    for (const b of s.blocks)
      if (b.type === 'diktat' && b.text.trim() && !gesehen.has(b.text.trim())) {
        gesehen.add(b.text.trim())
        aus.push(b)
      }
  return aus
}

function Kopf({ meta, was }: { meta: WorksheetMeta; was: string }): React.JSX.Element {
  return (
    <div className="ws-diktat-seite-kopf">
      <span>{was} · für die Lehrkraft</span>
      <span>{[meta.subjectLabel, meta.grade ? `Klasse ${meta.grade}` : ''].filter(Boolean).join(' · ')}</span>
    </div>
  )
}

/** Seite 1: der Vorlesetext */
export function VorleseSeite({ block, meta, fontFamily }: { block: DiktatBlock; meta: WorksheetMeta; fontFamily: string }): React.JSX.Element {
  return (
    <div className="ws-page ws-teacher-page ws-diktat-seite" style={{ fontFamily }} data-diktat-vorlesen data-keine-trennung>
      <Kopf meta={meta} was="Vorlesetext" />
      <h1 className="ws-diktat-seite-titel">{block.title || 'Diktat'}</h1>
      <div className={`ws-vorlesetext ${block.flattersatz ? 'ws-vorlesetext-flatter' : ''}`} data-keine-trennung>
        {vorleseStuecke(block.text, fetteZielwoerter(block)).map((a, i) => (
          <p key={i}>{a.map((s, k) => (s.fett ? <strong key={k}>{s.text}</strong> : <span key={k}>{s.text}</span>))}</p>
        ))}
      </div>
      {(block.text.includes('/') || fetteZielwoerter(block).length > 0) && (
        <div className="ws-diktat-seite-fuss">{[...(block.text.includes('/') ? ['/ = Diktierpause'] : []), ...(fetteZielwoerter(block).length ? ['fett = Zielwörter'] : [])].join(' · ')}</div>
      )}
    </div>
  )
}

/**
 * Im Editor (30.11.2026, Befund der Lehrkraft): Das Lehrkraftblatt stand als Baustein im Schülerblatt – größer, als die
 * Seitenaufteilung (gemessen in der Schülerfassung) annahm, und lief unten über den bedruckbaren Bereich. Jetzt zeigt
 * der Editor wie der Druck Vorlesetext und Hinweise als eigene Seiten vor dem Schülerblatt; Titel, Text und Satzart
 * werden hier bearbeitet (der Text roh: „/" = Diktierpause).
 */
export function DiktatEditorSeiten({
  bloecke,
  meta,
  fontFamily,
  aendern,
  entfernen
}: {
  bloecke: DiktatBlock[]
  meta: WorksheetMeta
  fontFamily: string
  aendern: (id: string, fn: (b: DiktatBlock) => void) => void
  /** Den Diktat-Baustein aus dem Blatt nehmen – nötig, weil ein Diktat ohne Schülerteil im Blatt keinen Rahmen hat */
  entfernen?: (id: string) => void
}): React.JSX.Element | null {
  if (!bloecke.length) return null
  return (
    <div className="ws-diktat-editor-seiten">
      {bloecke.map((b) => (
        <div key={b.id} data-diktat-editor={b.id}>
          <div className="ws-page ws-teacher-page ws-diktat-seite" style={{ fontFamily }} data-diktat-vorlesen data-keine-trennung>
            <Kopf meta={meta} was="Vorlesetext" />
            <h1 className="ws-diktat-seite-titel">
              <Feld value={b.title} editable placeholder="Diktat" onChange={(v) => aendern(b.id, (d) => (d.title = v))} />
            </h1>
            <div className={`ws-vorlesetext ${b.flattersatz ? 'ws-vorlesetext-flatter' : ''}`} data-keine-trennung>
              <RichText value={b.text} anzeige={vorleseAnzeige(b.text, fetteZielwoerter(b))} editable onChange={(v) => aendern(b.id, (d) => (d.text = v))} />
            </div>
            <div className="ws-diktat-seite-fuss ws-diktat-editor-fuss">
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(b.flattersatz)}
                  onChange={(e) => {
                    const an = e.currentTarget.checked
                    aendern(b.id, (d) => (d.flattersatz = an || undefined))
                  }}
                  data-diktat-flattersatz
                />{' '}
                Flattersatz (sonst Blocksatz ohne Silbentrennung)
              </label>
              {b.zielwoerter.length > 0 && (
                <label>
                  <input
                    type="checkbox"
                    checked={b.zielwoerterFett !== false}
                    onChange={(e) => {
                      const an = e.currentTarget.checked
                      aendern(b.id, (d) => (d.zielwoerterFett = an ? undefined : false))
                    }}
                    data-diktat-zielfett
                  />{' '}
                  Zielwörter fett
                </label>
              )}
              {entfernen && (
                <button type="button" className="ws-diktat-entfernen" data-diktat-entfernen onClick={() => entfernen(b.id)} title="Den Diktat-Baustein aus dem Blatt nehmen (Rückgängig mit Strg+Z)">
                  Diktat entfernen
                </button>
              )}
              <span>„/" im Text = Diktierpause{b.zielwoerter.length ? ` · ${b.zielwoerterFett === false ? 'Zielwörter' : 'fett = Zielwörter'} (${b.zielwoerter.join(', ')})` : ''}</span>
            </div>
          </div>
          <DiktatInfoSeite block={b} meta={meta} fontFamily={fontFamily} />
        </div>
      ))}
    </div>
  )
}

/** Seite 2: Hinweise für die Lehrkraft */
export function DiktatInfoSeite({ block, meta, fontFamily }: { block: DiktatBlock; meta: WorksheetMeta; fontFamily: string }): React.JSX.Element {
  return (
    <div className="ws-page ws-teacher-page ws-diktat-seite ws-diktat-info" style={{ fontFamily }} data-diktat-info>
      <Kopf meta={meta} was="Diktat: Ablauf und Bewertung" />
      <h2 className="ws-diktat-seite-titel ws-diktat-info-titel">{block.title || 'Diktat'}</h2>
      {diktatInfoTeile(block, notenvorschlag).map((t, i) => {
        if (t.art === 'hinweis')
          return (
            <p key={i} className="ws-diktat-info-hinweis">
              {t.text}
            </p>
          )
        if (t.art === 'text')
          return (
            <section key={i}>
              <h3>{t.titel}</h3>
              {vorleseAbsaetze(t.text).map((a, k) => (
                <p key={k}>{a}</p>
              ))}
            </section>
          )
        if (t.art === 'liste')
          return (
            <section key={i}>
              <h3>{t.titel}</h3>
              <ol>
                {t.punkte.map((p, k) => (
                  <li key={k}>{p}</li>
                ))}
              </ol>
            </section>
          )
        return null
      })}
    </div>
  )
}
