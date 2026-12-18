import { plainText } from '../../../shared/richtext/parse'
import { beschreibeGestaltet } from '../model/gestaltet'
import { dauerAngabe, hoerzeit } from '../../../shared/verstehen/hoerzeit'
import type { Answer, Sheet, WsBlock } from '../model/types'
import { ohneFussnotenMarken } from '../didactics/anmerkungen'
import { konstruktionText } from '../model/konstruktion'

function describeAnswer(a: Answer): string {
  switch (a.kind) {
    case 'gapText':
      return `Lückentext: ${a.gapText}`
    case 'matching':
      // Mit den Buchstaben wie auf dem Blatt (03.11.2026, Befund 9c: ohne sie zählte die KI selbst ab und verwechselte
      // die Absatzbuchstaben A–E mit den Überschriften a–f)
      return `Zuordnen (eingetragen wird der Buchstabe rechts): ${a.left
        .map((l, i) => `${l} → ${a.pairs[i] >= 0 ? `${String.fromCharCode(97 + a.pairs[i])}) ` : ''}${a.right[a.pairs[i]] ?? '?'}`)
        .join('; ')} (rechts insgesamt: ${a.right.map((r, i) => `${String.fromCharCode(97 + i)}) ${r}`).join(', ')})`
    case 'multipleChoice':
      return `Multiple Choice: ${a.options.map((o, i) => (a.correct.includes(i) ? `[richtig] ${o}` : o)).join(' | ')}`
    case 'trueFalse':
      return `Richtig/falsch: ${a.statements.map((s) => `${s.text} (${s.isTrue ? 'richtig' : 'falsch'})`).join('; ')}`
    case 'ordering':
      return `Ordnen (richtige Reihenfolge): ${a.items.join(' → ')}`
    case 'tableFill':
      return `Tabelle ausfüllen: ${a.headers.join(' | ')}`
    case 'labels':
      return `Beschriften: ${a.labels.join(', ')}`
    default:
      // Musterkonstruktion (02.12.2026): Maße für Prüfung und Rückmeldung an Lernende
      return `Antwortbereich: ${a.kind}${a.count ? ` (${a.count})` : ''}${a.konstruktion ? `; Musterkonstruktion: ${konstruktionText(a.konstruktion)}` : ''}`
  }
}

/** Textfassung eines Bausteins für die KI-Prüfung und die gezielte Neu-Erzeugung. */
/**
 * `wortzahl = false` (23.10.2026, Befund der Lehrkraft): Die Wortzahl der Vorgaben dient sonst nur der
 * Planung und steht nicht auf dem Blatt – die Rückmeldung soll keine Wortvorgabe sehen, die die
 * Lernenden nicht bekommen haben.
 */
export function describeBlockMit(b: WsBlock, wortzahl: boolean): string {
  const stars = b.stars ? ` ${'★'.repeat(b.stars)}` : ''
  switch (b.type) {
    case 'learningGoals':
      return `Lernziele: ${b.goals.join('; ')}`
    case 'infoBox':
      return `Kasten (${b.variant}) „${b.title}“: ${plainText(b.body)}`
    case 'text':
      return `Text „${b.title}“: ${b.intro ? `[Einleitung: ${plainText(b.intro)}] ` : ''}${plainText(ohneFussnotenMarken(b.body))}${b.glossary.length ? ` | Worterklärungen: ${b.glossary.map((g) => g.term).join(', ')}` : ''}`
    case 'phrases':
      return `Nützliche Ausdrücke „${b.title}“: ${b.groups.map((g) => `${g.label}: ${g.items.map((it) => it.text).join(', ')}`).join(' | ')}`
    case 'image':
      if (b.items?.length)
        return `Bildreihe „${b.caption}“: ${b.items.map((it, k) => `${k + 1}) ${it.description}${it.caption ? ` [${it.caption}]` : ''}`).join('; ')}`
      return `Bild: ${b.description}${b.image ? ' (vorhanden)' : ' (fehlt noch)'}`
    case 'task':
      return [
        `Aufgabe${stars} [AFB ${b.afb ?? '?'}, ${b.operator || 'kein Operator'}, ${b.socialForm}, ${b.minutes} Min.${b.skill ? `, ${b.skill}` : ''}]: ${plainText(b.instruction)}`,
        b.brief
          ? `  Vorgaben: ${[b.brief.situation, b.brief.audience, b.brief.textType, b.brief.purpose, wortzahl && b.brief.words ? `${b.brief.words} Wörter` : ''].filter(Boolean).join(' | ')}`
          : '',
        b.parts.length
          ? b.parts
              .map((p, i) => `  ${String.fromCharCode(97 + i)}) ${plainText(p.instruction)} – ${describeAnswer(p.answer)} – Lösung: ${plainText(p.solution)}`)
              .join('\n')
          : `  ${describeAnswer(b.answer)}`,
        `  Lösung: ${plainText(b.solution)}`
      ]
        .filter(Boolean)
        .join('\n')
    case 'illustration':
      return `Illustration (Maskottchen, ${b.pose})${b.bubble ? ` mit Sprechblase: ${b.bubble}` : ''}`
    case 'scaffold':
      return `Hilfe (${b.variant}) „${b.title}“: ${b.items.join(' | ')}`
    case 'table':
      return `Tabelle „${b.title}“: ${b.headers.join(' | ')} / ${b.rows.map((r) => r.join(' | ')).join(' / ')}`
    case 'workspace':
      return `Arbeitsfläche (${b.kind}, ${b.heightMm} mm)`
    case 'grid': {
      const a = b.axes
      const axes =
        b.kind === 'koordinaten'
          ? `, x ${a.xMin}…${a.xMax} (${a.xLabel}), y ${a.yMin}…${a.yMax} (${a.yLabel})`
          : b.kind === 'klima'
            ? ', zwölf Monate, Temperatur und Niederschlag'
            : ''
      return `Gitternetz (${b.kind}${axes})${b.title ? ` „${b.title}“` : ''}${b.figur ? `; vorgegebene Figur: ${konstruktionText(b.figur)}` : ''}${b.konstruktion ? `; Musterkonstruktion darauf: ${konstruktionText(b.konstruktion)}` : ''}`
    }
    case 'audio':
      return [
        `Hörtext „${b.title}“ (${b.textType}, ${b.plays}× hören, ${dauerAngabe(hoerzeit(b))})`,
        b.beforeListening ? `  Vor dem Hören: ${plainText(b.beforeListening)}` : '',
        `  Skript: ${plainText(b.transcript)}`
      ]
        .filter(Boolean)
        .join('\n')
    case 'video':
      return [
        `Film/Video „${b.title}“: ${b.sourceTitle || 'ohne Titel'} (${b.kind}${b.minutes ? `, ${b.minutes} min` : ''}${b.section ? `, Abschnitt ${b.section}` : ''}, ${b.plays}× zeigen)`,
        b.summary ? `  Worum es geht: ${plainText(b.summary)}` : '',
        b.beforeViewing ? `  Vor dem Sehen: ${plainText(b.beforeViewing)}` : '',
        b.url ? `  Adresse: ${b.url}` : ''
      ]
        .filter(Boolean)
        .join('\n')
    case 'selfCheck':
      return `Selbsteinschätzung: ${b.statements.join('; ')}`
    case 'divider':
      return `Abschnitt: ${b.title}`
    case 'gestaltet':
      return beschreibeGestaltet(b)
    case 'escape':
      // Escape Room (17.12.2026): Einstieg, Rätsel-Kopf mit Code, Schloss
      return b.rolle === 'einstieg'
        ? `Escape Room – Einstiegsgeschichte „${b.title}": ${b.text}`
        : b.rolle === 'raetsel'
          ? `Escape-Room-Rätsel „${b.title}" (${b.form ?? 'frei'}), Code ${b.code || '–'}: ${b.text}${b.kasten?.length ? ` | Wortkasten: ${b.kasten.join(', ')}` : ''}`
          : b.rolle === 'ablenker'
            ? `Escape-Room-Ablenkerseite „${b.title}" mit Fehlcode ${b.code || '–'} (Sackgasse): ${b.text}`
            : b.rolle === 'material'
            ? `Escape-Room-Material (${b.material?.art ?? b.form ?? 'frei'}) zum Rätsel „${b.title}" – von der App gezeichnet`
            : 'Escape Room – Schloss: Codefelder für den Code des Rätsels'
    case 'diktat':
      return `Diktat „${b.title}" (${b.form}${b.phaenomene.length ? `, Schwerpunkt ${b.phaenomene.join(', ')}` : ''}): ${b.text.replace(/\s*\/\s*/g, ' ')}${b.zielwoerter.length ? ` | Zielwörter: ${b.zielwoerter.join(', ')}` : ''}`
    case 'protocol':
      return [
        `${b.title} (Protokoll, zum Ausfüllen) – Abschnitte: ${b.abschnitte.map((a) => a.titel).join(', ')}`,
        ...b.abschnitte.filter((a) => a.vorgabe).map((a) => `${a.titel} (vorgegeben): ${a.vorgabe}`),
        b.chemikalien?.length ? `Chemikalien: ${b.chemikalien.map((c) => c.name).join(', ')}` : '',
        b.abschnitte.some((a) => a.muster) ? `Erwartung: ${b.abschnitte.filter((a) => a.muster).map((a) => `${a.titel}: ${a.muster}`).join(' | ')}` : ''
      ]
        .filter(Boolean)
        .join('\n')
  }
}

/** Ein Baustein als Text für die KI – mit der Wortzahl der Vorgaben (Planung) */
export const describeBlock = (b: WsBlock): string => describeBlockMit(b, true)

export function describeSheet(sheet: Sheet, wortzahl = true): string {
  return sheet.blocks.map((b, i) => `(${i + 1}) ${describeBlockMit(b, wortzahl)}`).join('\n\n')
}
