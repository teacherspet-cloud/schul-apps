/**
 * Diktat für die Lehrkraft (30.11.2026, abgestimmt mit der Lehrkraft): Diktate waren „zu unübersichtlich" – der
 * Vorlesetext stand mitten im Lösungsteil, klein, zwischen Ablauf und Notenschlüssel. Jetzt vor den Schülerseiten:
 *  - Seite 1 VORLESETEXT: nur Titel und Text – groß, weiter Zeilenabstand, Blocksatz OHNE Silbentrennung (Flattersatz
 *    wählbar), Diktierpausen als „ / ", Zielwörter NICHT fett; deutlicher Abstand zu allem anderen.
 *  - Seite 2 HINWEISE: Form, Wortzahl, Ablauf, Fehlerzählung, Notenvorschlag, ggf. Zwillingstext.
 * Für Arbeitsblatt, Lernzielkontrolle und Klassenarbeit (alle drucken über buildWorksheetHtml/buildWorksheetDocx).
 * Klasse `ws-teacher-page`: Lernende bekommen diese Seiten nie (loesungFuerLernende entfernt sie).
 */
import { notenvorschlag } from '@shared/diktat'
import { diktatInfoTeile, vorleseAbsaetze } from '../didactics/diktat'
import type { DiktatBlock, Sheet, WorksheetMeta } from '../model/types'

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
        {vorleseAbsaetze(block.text).map((a, i) => (
          <p key={i}>{a}</p>
        ))}
      </div>
      {block.text.includes('/') && <div className="ws-diktat-seite-fuss">/ = Diktierpause</div>}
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
