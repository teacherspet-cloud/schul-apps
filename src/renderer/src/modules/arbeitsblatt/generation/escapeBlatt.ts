/**
 * Escape Room erzeugen (17.12.2026) – eigener Weg wie das Diktat: EINE Anfrage für Geschichte und Rätselinhalte; die
 * Mappe (Kette, Codes, Lücken, Buchstaben, Hilfekarten) setzt die App selbst zusammen (didactics/escape.ts) und rechnet
 * alles nach. Was nicht stimmt, geht EINMAL mit den Befunden zurück an die KI; bleibt danach etwas offen, steht es als
 * Hinweis am Rätsel (die Lehrkraft sieht es im Editor). Niveaufassungen gibt es hier nicht – ein Escape Room für alle.
 */
import { newId } from '../../vokabeltest/model/random'
import { ESCAPE_SCHEMA, escapeBloecke, escapeRegeln, escapeReihenfolge, STANDARD_ESCAPE, type EscapeAntwort } from '../didactics/escape'
import type { LearnerProfile } from '../didactics/profile'
import type { Worksheet } from '../model/types'
import type { AiCall } from './generate'
import { systemPrompt } from './prompts'

type Antwort = EscapeAntwort & { teacherNote?: string }

export async function escapeBlattErzeugen(ws: Worksheet, profile: LearnerProfile, ai: AiCall, melde?: (t: string) => void, wunsch = ''): Promise<Worksheet> {
  const setup = { ...STANDARD_ESCAPE, ...ws.meta.escape }
  const formen = escapeReihenfolge(setup.formen)
  const auftrag = [
    `Thema: „${ws.meta.topic}".`,
    ws.meta.learningGoals.trim() ? `Lernziele: ${ws.meta.learningGoals.trim()}` : '',
    ws.meta.priorKnowledge.trim() ? `Vorwissen der Lerngruppe: ${ws.meta.priorKnowledge.trim()}` : '',
    escapeRegeln(ws.meta, setup, formen),
    wunsch.trim() ? `Änderungswunsch der Lehrkraft (hat Vorrang): ${wunsch.trim()}` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
  melde?.('Die KI entwirft Geschichte und Rätsel …')
  let d = await ai<Antwort>({ system: systemPrompt(ws.meta, profile), user: auftrag, schemaName: 'escape_room', schema: ESCAPE_SCHEMA })
  let gebaut = escapeBloecke(ws.meta, setup, d)
  if (gebaut.probleme.length) {
    melde?.('Die App hat nachgerechnet – die KI bessert einzelne Rätsel nach …')
    const zweite = await ai<Antwort>({
      system: systemPrompt(ws.meta, profile),
      user: [
        auftrag,
        `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
        `Die App hat alles nachgerechnet und diese Probleme gefunden:\n- ${gebaut.probleme.join('\n- ')}`,
        'Liefere die VOLLSTÄNDIGE Antwort noch einmal, mit diesen Stellen berichtigt. Was schon stimmt, bleibt unverändert.'
      ].join('\n\n'),
      schemaName: 'escape_room',
      schema: ESCAPE_SCHEMA
    }).catch(() => null)
    if (zweite) {
      const neu = escapeBloecke(ws.meta, setup, zweite)
      // Nur übernehmen, wenn es wirklich besser ist
      if (neu.probleme.length < gebaut.probleme.length) {
        d = zweite
        gebaut = neu
      }
    }
  }
  const rest = gebaut.probleme.length ? ` Offen nach dem Nachrechnen: ${gebaut.probleme.join(' ')}` : ''
  return {
    ...ws,
    meta: {
      ...ws.meta,
      title: ws.meta.title || gebaut.titel || `Escape Room: ${ws.meta.topic}`,
      teacherNote: `${(d.teacherNote ?? '').trim()}${rest}`.trim() || ws.meta.teacherNote
    },
    sheets: [{ id: newId(), label: 'Escape Room', blocks: gebaut.bloecke }]
  }
}
