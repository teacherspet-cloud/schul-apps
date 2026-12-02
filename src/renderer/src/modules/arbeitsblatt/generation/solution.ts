/**
 * „Lösung im Erwartungshorizont generieren" – nachträglich, je Aufgabe, im Lösungsblatt.
 *
 * Wunsch der Lehrkraft (26.09.2026): Auf der Lösungsseite fehlte im KI-Menü ein Weg, zu
 * einer fertigen Aufgabe eine Lösung erzeugen zu lassen. Bei Rechenkästchen soll die Lösung
 * „nach Möglichkeit in den Rechenkästchen erfolgen oder die Rechenkästchen im Lösungen-
 * Bildschirm so ersetzen, dass es aussehen würde, wie es bei den Schülern aussehen müsste".
 *
 * Deshalb liefert die KI ZWEI Dinge je Aufgabe bzw. Teilaufgabe:
 *  - den ERWARTUNGSHORIZONT (`solution`): Stichpunkte, woran die Lehrkraft eine vollständige
 *    Antwort erkennt – das rote Feld „Lösung:" am Ende der Aufgabe;
 *  - die MUSTERLÖSUNG in Schülerform (`modelAnswer`): der Text, wie er auf den Linien, in den
 *    Kästchen oder auf der freien Fläche stünde. Verlangt die Aufgabe eine Zeichnung
 *    (Zeitleiste, Diagramm, Koordinatensystem, Skizze), kommt dazu eine SVG-Skizze
 *    (`modelSketch`), die über den Kästchen liegt.
 *
 * Die Aufgabe selbst bleibt unverändert – die KI bekommt sie als unveränderliche Grundlage,
 * dazu das ganze Blatt (die Materialien M1, M2 …, auf die sich Aufgaben beziehen) und die
 * Materialien der Lehrkraft. Der vorige Stand bleibt als Fassung abrufbar (`addVersion`).
 */
import { spanischeZeichenRegel } from '@shared/feedbackRegeln'
import { arr, obj, str } from '../../../shared/aiSchema'
import { plainText } from '../../../shared/richtext/parse'
import type { Answer, DiagramSolution, Konstruktion, Sheet, TaskBlock, Worksheet } from '../model/types'
import { sanitizeDiagramSolution } from '../model/diagram'
import { DIAGRAM_LOESUNG, KONSTRUKTION } from './schemas'
import { sanitizeKonstruktion } from '../model/konstruktion'
import { describeSheet } from './describe'
import type { AiCall } from './generate'
import { materialText } from './prompts'
import { geschichteLoesungsRegeln, geschichtsStufe, schreibformenIn } from '@shared/operatoren/geschichteSchreibformen'
import { gehoertZurSekII } from '../didactics/bildungsgang'
import { istModerneFremdsprache } from '../../klassenarbeit/model/nachweise'
import { sprachmittlungsRegel } from '../../../shared/sprachmittlung'

const TEIL = obj({
  solution: str('Erwartungshorizont der Teilaufgabe: knappe Stichpunkte, was eine vollständige und richtige Antwort enthält'),
  model: str('Musterlösung in Schülerform – nur bei Schreiblinien, Rechenkästchen oder freier Fläche; sonst leer'),
  sketch: str('Nur wenn die Teilaufgabe eine Zeichnung auf Kästchen oder freier Fläche verlangt, die KEINE geometrische Konstruktion ist: die Skizze als SVG; sonst leer'),
  eintraege: DIAGRAM_LOESUNG,
  konstruktion: KONSTRUKTION
})

const SCHEMA = obj({
  solution: str('Erwartungshorizont der ganzen Aufgabe: knappe Stichpunkte, woran die Lehrkraft eine vollständige Antwort erkennt'),
  model: str('Musterlösung in Schülerform – nur bei Schreiblinien, Rechenkästchen oder freier Fläche ohne Teilaufgaben; sonst leer'),
  sketch: str('Nur wenn die Aufgabe eine Zeichnung auf Kästchen oder freier Fläche verlangt, die KEINE geometrische Konstruktion ist: die Skizze als SVG; sonst leer'),
  eintraege: DIAGRAM_LOESUNG,
  konstruktion: KONSTRUKTION,
  parts: arr(TEIL, 'Je Teilaufgabe ein Eintrag in derselben Reihenfolge; ohne Teilaufgaben leer')
})

interface KiLoesung {
  solution?: string
  model?: string
  sketch?: string
  eintraege?: unknown
  konstruktion?: unknown
  parts?: { solution?: string; model?: string; sketch?: string; eintraege?: unknown; konstruktion?: unknown }[]
}

/** Antwortformen, in die eine Musterlösung in Schülerform gehört. */
export const MUSTER_FORMEN: Answer['kind'][] = ['lines', 'grid', 'space', 'diagram']

/** Antwortformen, auf denen eine Skizze liegen kann. */
const SKIZZEN_FORMEN: Answer['kind'][] = ['grid', 'space', 'diagram']

/** Was die KI über den Antwortbereich wissen muss, um die Musterlösung passend zu bauen. */
function antwortBeschreibung(a: Answer): string {
  switch (a.kind) {
    case 'lines':
      return `Schreiblinien (${a.count} Zeilen): Musterlösung als ausformulierter Text, der etwa auf diese Zeilen passt.`
    case 'grid':
      return [
        `Rechenkästchen (${a.count} Kästchenzeilen à 5 mm, Breite etwa 170 mm): Musterlösung Zeile für Zeile, wie sie in die Kästchen geschrieben würde – Rechenweg mit Zwischenschritten, Ergebnis am Ende.`,
        `Verlangt die Aufgabe eine ZEICHNUNG (Zeitleiste, Diagramm, Koordinatensystem, Skizze), dann zusätzlich „sketch" als SVG mit viewBox="0 0 170 ${Math.max(1, a.count) * 5}" (Einheiten = Millimeter, 5 = ein Kästchen), nur mit line, polyline, rect, circle, text und path, Strichstärke 0.4 bis 0.6, Schriftgröße 3 bis 4, dunkle Farben, ohne Skript und ohne externe Verweise; alle Beschriftungen vollständig innerhalb der viewBox.`
      ].join(' ')
    case 'space':
      return `Freie Fläche (${a.heightMm} mm hoch): Musterlösung als Text; bei einer Zeichnung zusätzlich „sketch" als SVG mit viewBox="0 0 170 ${Math.max(5, a.heightMm)}" (Millimeter), nur line, polyline, rect, circle, text, path.`
    case 'diagram': {
      /*
       * Zeichenfläche mit Achsen (01.12.2026): Einträge in ACHSENWERTEN, die App zeichnet sie selbst rot in die Fläche
       * (render/diagramSvg.ts) – genauer als eine SVG in Millimetern, die die KI umrechnen müsste.
       */
      const d = a.diagram
      const achsen = d
        ? d.kind === 'zeitleiste'
          ? `Zeitleiste von ${d.timeline.from} bis ${d.timeline.to} (Einheit ${d.timeline.unit})${
              d.timeline.strands.length ? `, Stränge ${d.timeline.strands.join(', ')}` : ''
            }${d.timeline.yLevels.length ? `, Stufen ${d.timeline.yLevels.join(', ')}` : ''}`
          : `x „${d.axes.xLabel}" von ${d.axes.xMin} bis ${d.axes.xMax} (Schritt ${d.axes.xStep}), y „${d.axes.yLabel}" von ${d.axes.yMin} bis ${
              d.axes.yMax
            } (Schritt ${d.axes.yStep})${d.xCategories.length ? `; Schritte ${d.xCategories.map((k, i) => `${i} = ${k}`).join(', ')}` : ''}${
              d.yLevels.length ? `; Stufen ${d.yLevels.map((k, i) => `${i} = ${k}`).join(', ')}` : ''
            }${d.axes.showNumbers ? '' : '; ohne Zahlen an den Achsen'}`
        : ''
      return [
        `Zeichenfläche mit Achsen (${d?.kind ?? 'koordinaten'}): ${achsen}.`,
        'Musterlösung ZWINGEND als „eintraege" in Achsenwerten der Fläche (nicht in Millimetern): Punkte/Orte mit Zeichen und kurzer Beschriftung, Graphen und Kurven als Stützpunkte, Säulen, Achsenwerte, die die Lernenden selbst schreiben, Zeitleisten-Ereignisse. „sketch" bleibt leer; „model" kurz: was eingetragen wird (Werte, Verlauf).'
      ].join(' ')
    }
    case 'none':
      return 'Kein eigener Antwortbereich: nur der Erwartungshorizont, „model" leer. Wird auf einer Zeichenfläche des Blatts KONSTRUIERT oder geometrisch gezeichnet, zusätzlich „konstruktion" (Musterkonstruktion in cm).'
    default:
      return `Antwortform „${a.kind}": Die Lösung steckt bereits in der Aufgabe (Kreuze, Lücken, Zuordnung …) – nur der Erwartungshorizont, „model" leer.`
  }
}

/**
 * Entschärft eine SVG-Skizze aus der KI oder aus einer gespeicherten Datei.
 *
 * Skript, Ereignis-Attribute, externe Verweise und eingebettetes HTML fliegen heraus; übrig
 * bleibt reine Zeichnung. Liefert '' wenn kein <svg> darin steckt.
 */
export function bereinigeSkizze(svg: string | undefined): string {
  if (!svg) return ''
  const m = /<svg[\s\S]*?<\/svg>/i.exec(svg)
  if (!m) return ''
  return m[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(?:iframe|object|embed|image|use)\b[^>]*\/?>/gi, '')
    .replace(/\s(?:on\w+|xlink:href|href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<svg\b/i, '<svg preserveAspectRatio="xMinYMin meet"')
}

const text = (v: unknown): string => String(v ?? '').trim()

export async function generateSolution(block: TaskBlock, sheet: Sheet, ws: Worksheet, ai: AiCall): Promise<TaskBlock> {
  const meta = ws.meta
  const mitTeilen = block.parts.length > 0
  const data = await ai<KiLoesung>({
    system: [
      `Du bist eine erfahrene Lehrkraft für das Fach ${meta.subjectLabel} und schreibst den Lösungsteil zu einer FERTIGEN Aufgabe eines Arbeitsblatts.`,
      'Die Aufgabe bleibt unverändert. Du lieferst nur den Erwartungshorizont und – wo die Lernenden frei schreiben oder rechnen – eine Musterlösung in Schülerform.',
      'Bezieht sich die Aufgabe auf Materialien (M1, M2 …), stützt sich die Lösung auf GENAU diese Materialien, so wie sie auf dem Blatt stehen.',
      'Der Erwartungshorizont steht in der Unterrichtssprache des Fachs. Die Musterlösung steht in der Sprache, in der die Lernenden antworten, und auf deren Niveau.',
      // Transfer/Beurteilung (27.11.2026): Materialbelege nur für Aussagen über das Material, Weltwissen ist zulässig
      'Verlangt die Aufgabe Vergleich, Übertragung auf andere Orte oder das eigene Umfeld, Beurteilung oder Stellungnahme, sagt der Erwartungshorizont ausdrücklich, dass dafür plausibles Allgemeinwissen und begründete Vermutungen zulässig sind; Materialbelege werden nur für Aussagen über das Material verlangt.',
      spanischeZeichenRegel(meta.subjectId)
    ]
      .filter(Boolean)
      .join('\n'),
    user: [
      `Gesamtes Arbeitsblatt (Zusammenhang, Materialien):\n${describeSheet(sheet)}`,
      [
        'Die Aufgabe, zu der die Lösung gehört:',
        `Arbeitsanweisung: ${plainText(block.instruction)}`,
        block.operator ? `Operator: ${block.operator}` : '',
        block.afb ? `Anforderungsbereich: ${block.afb}` : ''
      ]
        .filter(Boolean)
        .join('\n'),
      mitTeilen
        ? [
            'Teilaufgaben (in dieser Reihenfolge, je ein Eintrag in „parts"):',
            ...block.parts.map((p, i) => `${String.fromCharCode(97 + i)}) ${plainText(p.instruction)}\n   Antwortbereich: ${antwortBeschreibung(p.answer)}`)
          ].join('\n')
        : `Antwortbereich: ${antwortBeschreibung(block.answer)}`,
      [
        'Verbindlich:',
        '- „solution": Erwartungshorizont als knappe Stichpunkte (je Zeile ein Punkt, mit „- " beginnend), fachlich richtig und vollständig, ohne Einleitung.',
        '- „model": nur bei Schreiblinien, Rechenkästchen oder freier Fläche. Genau das, was eine gute Schülerin an dieser Stelle schreiben würde – fertig ausformuliert bzw. ausgerechnet, ohne Kommentar an die Lehrkraft. Absätze durch Leerzeile trennen.',
        '- „sketch": nur bei Zeichenaufgaben auf Kästchen oder freier Fläche, sonst leer.',
        '- „eintraege": nur bei einer Zeichenfläche mit Achsen (siehe Antwortbereich), sonst alle Listen leer.',
        // Geometrische Konstruktionen (02.12.2026): exakt in cm, die App zeichnet maßstabsgetreu – keine freie SVG
        '- „konstruktion": nur bei geometrischen Konstruktionen und maßstäblichen Zeichnungen (Dreieck aus drei Seiten, Kreis, Winkel, Senkrechte …): alle Punkte in cm (eine Seite auf der x-Achse ab (0|0)), Strecken mit Beschriftung, Zirkelbögen (Einstich, Radius in cm, durch = der markierte Schnittpunkt) bzw. ganze Kreise, Winkel. Jede Koordinate nachrechnen. Dann bleibt „sketch" leer. Sonst alle Listen leer.',
        mitTeilen
          ? '- Auf Aufgabenebene bleibt „model" leer; die Musterlösungen stehen bei den Teilaufgaben. „solution" auf Aufgabenebene nennt nur, was übergreifend gilt (darf leer sein).'
          : '- „parts" bleibt leer.',
        '- Ändere nichts an der Aufgabe.'
      ].join('\n'),
      // Geschichte, „zusammenfassen"/„beurteilen" (12.10.2026): Vorlagen der Lehrkraft für Musterlösung und Erwartungshorizont
      meta.subjectId === 'geschichte'
        ? geschichteLoesungsRegeln(schreibformenIn([plainText(block.instruction), ...block.parts.map((p) => plainText(p.instruction))].join('\n')), {
            stufe: geschichtsStufe(meta.grade, gehoertZurSekII(meta.grade, meta.schoolTypeId, meta.stateId)),
            stateId: meta.stateId,
            schulform: meta.schoolTypeId
          })
        : '',
      // Sprachmittlung (23.10.2026, Wunsch der Lehrkraft): Musterlösung im Regelfall in der Zielsprache, nicht auf Deutsch
      block.skill === 'mediation' && istModerneFremdsprache(meta.subjectId) ? sprachmittlungsRegel(meta.subjectLabel) : '',
      materialText(ws.sources)
    ]
      .filter(Boolean)
      .join('\n\n'),
    schemaName: 'task_solution',
    schema: SCHEMA
  })

  /** Zeichenfläche mit Achsen: Einträge der KI als Musterlösung der Fläche; sonst null */
  const eintraegeFuer = (a: Answer, roh: unknown): DiagramSolution | null =>
    a.kind === 'diagram' && a.diagram ? sanitizeDiagramSolution(roh, a.diagram.timeline) ?? null : null
  const mitEintraegen = (a: Answer, l: DiagramSolution | null): Answer => (l && a.diagram ? { ...a, diagram: { ...a.diagram, loesung: l } } : a)
  /** Kästchen, freie Fläche oder Aufgabe ohne eigenen Bereich: Musterkonstruktion (02.12.2026) */
  const konstruktionFuer = (a: Answer, roh: unknown): Konstruktion | undefined =>
    a.kind === 'grid' || a.kind === 'space' || a.kind === 'none' ? sanitizeKonstruktion(roh) : undefined
  const mitKonstruktion = (a: Answer, k: Konstruktion | undefined): Answer => (k ? { ...a, konstruktion: k } : a)

  const parts = block.parts.map((p, i) => {
    const t = data.parts?.[i]
    const model = MUSTER_FORMEN.includes(p.answer.kind) ? text(t?.model) : ''
    const eintraege = eintraegeFuer(p.answer, t?.eintraege)
    const konstruktion = konstruktionFuer(p.answer, t?.konstruktion)
    // Zeichenfläche mit Achsen bzw. Konstruktion: keine freie SVG, die App zeichnet selbst
    const sketch = SKIZZEN_FORMEN.includes(p.answer.kind) && !eintraege && !konstruktion ? bereinigeSkizze(t?.sketch) : ''
    return {
      ...p,
      answer: mitKonstruktion(mitEintraegen(p.answer, eintraege), konstruktion),
      solution: text(t?.solution) || p.solution,
      ...(model ? { modelAnswer: model } : {}),
      ...(sketch ? { modelSketch: sketch } : eintraege ? { modelSketch: undefined } : {})
    }
  })
  const model = !mitTeilen && MUSTER_FORMEN.includes(block.answer.kind) ? text(data.model) : ''
  const eintraege = mitTeilen ? null : eintraegeFuer(block.answer, data.eintraege)
  const konstruktion = mitTeilen ? undefined : konstruktionFuer(block.answer, data.konstruktion)
  const sketch = !mitTeilen && SKIZZEN_FORMEN.includes(block.answer.kind) && !eintraege && !konstruktion ? bereinigeSkizze(data.sketch) : ''
  const solution = text(data.solution)
  const etwas =
    solution ||
    model ||
    sketch ||
    eintraege ||
    konstruktion ||
    parts.some((p, i) => p.solution !== block.parts[i].solution || p.modelAnswer || p.modelSketch || p.answer !== block.parts[i].answer)
  if (!etwas) throw new Error('Die KI hat keine Lösung geliefert.')

  return {
    ...block,
    parts,
    answer: mitKonstruktion(mitEintraegen(block.answer, eintraege), konstruktion),
    solution: solution || block.solution,
    ...(model ? { modelAnswer: model } : {}),
    ...(sketch ? { modelSketch: sketch } : eintraege ? { modelSketch: undefined } : {})
  }
}
