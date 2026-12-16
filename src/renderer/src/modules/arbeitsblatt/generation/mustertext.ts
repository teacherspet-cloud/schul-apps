/**
 * Mustertext nachholen (16.12.2026, Befund Film-Review-Blatt).
 *
 * Die Regeln der Schreibaufgabe verlangen einen ausformulierten Mustertext (`brief.model`, prompts/schreiben.ts) –
 * beim Review zu „Project Hail Mary" kam er trotzdem leer: Erwartungshorizont mit Beispielen, aber kein Text, an dem
 * die Lehrkraft sieht, was sie erwartet. Nach dem Erzeugen schreibt die KI ihn deshalb für jede Schreibaufgabe nach,
 * der er fehlt – ein kleiner Aufruf je Aufgabe, nur wenn nötig.
 */
import { obj, str } from '../../../shared/aiSchema'
import type { Sheet, Worksheet, WsBlock } from '../model/types'
import { describeSheet } from './describe'
import type { AiCall } from './generate'

type Aufgabe = Extract<WsBlock, { type: 'task' }>

/** Schreibaufgabe mit Vorgaben (Textsorte, Inhaltspunkte, Erwartungshorizont), aber ohne Mustertext */
export function fehltMustertext(b: WsBlock): b is Aufgabe {
  if (b.type !== 'task' || b.skill !== 'writing' || b.answer?.kind !== 'lines' || b.parts?.length) return false
  const v = b.brief
  if (!v || !(v.textType?.trim() || v.points?.length || v.expected?.length)) return false
  return !v.model?.trim() && !b.modelAnswer?.trim()
}

/** Anfrage für einen Mustertext zu einer Schreibaufgabe */
export function mustertextAnfrage(ws: Worksheet, sheet: Sheet, b: Aufgabe): Parameters<AiCall>[0] {
  const v = b.brief!
  const m = ws.meta
  const zeilen = [
    `Schreibe den Mustertext zu einer Schreibaufgabe (${m.subjectLabel}, Klasse ${m.grade}${m.cefrLevel ? `, Niveau ${m.cefrLevel}` : ''}).`,
    'Er zeigt der Lehrkraft, was eine gute Lösung leistet – die Lernenden sehen ihn nicht. Schreibe ihn so, wie eine gute Schülerin oder ein guter Schüler dieser Stufe ihn schreiben würde: in der Zielsprache, in der Textsorte, mit Überschrift und Absätzen, ohne Anmerkungen dazu.',
    v.words ? `Länge: etwa ${v.words} Wörter.` : '',
    `Aufgabe: ${b.instruction}`,
    v.situation ? `Situation: ${v.situation}` : '',
    v.audience ? `Adressaten: ${v.audience}` : '',
    v.textType ? `Textsorte: ${v.textType}` : '',
    v.purpose ? `Zweck: ${v.purpose}` : '',
    v.points?.length ? `Inhaltspunkte (alle abdecken):\n${v.points.map((p) => `- ${p}`).join('\n')}` : '',
    v.form?.length ? `Form:\n${v.form.map((p) => `- ${p}`).join('\n')}` : '',
    v.expected?.length ? `Erwartungshorizont:\n${v.expected.map((e) => `- ${e.aspect}: ${e.criterion}`).join('\n')}` : '',
    v.criteria?.length ? `Sprachliche Kriterien:\n${v.criteria.map((c) => `- ${c}`).join('\n')}` : '',
    'Nur Inhalte, die sich aus dem Material des Blatts ergeben oder allgemein bekannt sind; nichts erfinden, was dem Material widerspricht.',
    `Das Arbeitsblatt:\n${describeSheet(sheet, false)}`
  ]
  return {
    system: 'Du schreibst Mustertexte für Lehrkräfte – sprachlich korrekt, altersgerecht und genau nach den Vorgaben der Aufgabe.',
    user: zeilen.filter(Boolean).join('\n\n'),
    schemaName: 'mustertext',
    schema: obj({ model: str('der ausformulierte Mustertext; Absätze durch Leerzeilen getrennt') })
  }
}

/** Fehlende Mustertexte aller Fassungen nachholen; liefert die Zahl der ergänzten Texte. Fehler lassen das Blatt, wie es ist. */
export async function mustertexteNachholen(ws: Worksheet, ai: AiCall): Promise<number> {
  let n = 0
  for (const sheet of ws.sheets) {
    for (const b of sheet.blocks) {
      if (!fehltMustertext(b)) continue
      try {
        const d = await ai<{ model?: string }>(mustertextAnfrage(ws, sheet, b))
        const text = String(d?.model ?? '').trim()
        if (text) {
          b.brief = { ...b.brief!, model: text }
          n++
        }
      } catch {
        /* ohne Mustertext weiter – der Erwartungshorizont steht */
      }
    }
  }
  return n
}
