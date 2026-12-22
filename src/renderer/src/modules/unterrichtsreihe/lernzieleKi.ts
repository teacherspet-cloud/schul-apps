/**
 * Lernziele einer Unterrichtsreihe und ihrer Schritte (02.10.2026, Wunsch der Lehrkraft): „anhand
 * der Kerncurricula des jeweiligen Bundeslandes vom Lehrer ausgewählt oder von der KI generiert".
 *
 * Grundlage ist der Auszug aus dem Kerncurriculum (resources/lehrplaene/<LAND>.json, amtlich
 * belegte Themen samt Quelle), den die Lehrkraft beim Oberthema wählt. Die KI formuliert daraus
 * überprüfbare Kompetenzen (mit Operator) UND die Schülerfassung „Ich kann …".
 */
import type { StructuredRequest } from '@shared/types'
import type { Lernziel, Reihe, Schritt } from '@shared/reihe'
import { kandidatenAusZeilen, kcAus, KC_FELD_TEXT, type KcKandidat } from '../../shared/lernzielPaket'
import { kcAuszugFuer } from './grundlage'

type Ki = <T>(req: StructuredRequest) => Promise<T>

/** Antwortschema; mit Kerncurriculum-Einträgen nennt jedes Ziel seinen Eintrag (21.12.2026) */
const schema = (mitKc: boolean): Record<string, unknown> => ({
  type: 'object',
  properties: {
    lernziele: {
      type: 'array',
      items: {
        type: 'object',
        properties: { ...(mitKc ? { kc: { type: 'string', description: KC_FELD_TEXT } } : {}), text: { type: 'string' }, ichKann: { type: 'string' } },
        required: [...(mitKc ? ['kc'] : []), 'text', 'ichKann'],
        additionalProperties: false
      }
    }
  },
  required: ['lernziele'],
  additionalProperties: false
})
const SCHEMA = schema(false)

/** Einträge des Kerncurriculums als nummerierte Liste mit der Verankerungsregel */
const kcListe = (kandidaten: KcKandidat[], quelle: string): string =>
  [
    `EINTRÄGE DES KERNCURRICULUMS (${quelle}) – Grundlage jedes Ziels:`,
    ...kandidaten.map((k) => `${k.id}: ${k.text}`),
    'VERANKERUNG (verbindlich): Jedes Ziel stützt sich auf GENAU EINEN dieser Einträge und nennt dessen Kennung im Feld "kc"; Inhalt und Kompetenz kommen aus diesem Eintrag.'
  ].join('\n')

const REGELN = [
  'REGELN:',
  '- "text": Kompetenz für die Lehrkraft – ein Satz mit Operator (nennen, beschreiben, erklären, vergleichen, beurteilen …), konkret auf Gegenstand und Jahrgang bezogen, überprüfbar.',
  '- "ichKann": dieselbe Kompetenz für die Lernenden – „Ich kann …", höchstens 18 Wörter, in einfacher Sprache des Jahrgangs, ohne Fachbegriffe, die erst gelernt werden sollen, ohne Prozent- oder Notenangaben.',
  '- Keine allgemeinen Formeln („Ich kann mich mit dem Thema auseinandersetzen"); jedes Ziel ein anderer Aspekt.',
  '- Nur, was das Kerncurriculum für diesen Jahrgang hergibt; nichts erfinden, was dort nicht angelegt ist.'
].join('\n')

const kopf = (r: Pick<Reihe, 'fachLabel' | 'grade' | 'stateId' | 'schoolTypeId'>): string =>
  `${r.fachLabel}, Klasse ${r.grade}, Schulform ${r.schoolTypeId}, Bundesland ${r.stateId}`

/**
 * Antwort lesen. Mit Kerncurriculum-Einträgen (21.12.2026, abgestimmt „am KC verankert"): Ziele ohne gültige Kennung
 * fallen weg; die Herkunft zeigt den Eintrag als Beleg („Kerncurriculum NI Geschichte · Eintrag").
 */
const bereinigt = (roh: unknown, hoechstens: number, quelle?: string, kandidaten: KcKandidat[] = []): Lernziel[] =>
  ((roh as { lernziele?: { text?: unknown; ichKann?: unknown; kc?: unknown }[] })?.lernziele ?? [])
    .map((l) => {
      const beleg = kcAus(l.kc, kandidaten)
      if (!beleg.ok) return null
      const herkunft = beleg.kc ? `${quelle ? `${quelle} · ` : ''}${beleg.kc.text}` : quelle
      return { text: String(l.text ?? '').trim(), ichKann: String(l.ichKann ?? '').trim(), ...(herkunft ? { quelle: herkunft } : {}) }
    })
    .filter((l): l is Lernziel => Boolean(l && l.text && l.ichKann))
    .slice(0, hoechstens)

/** Übergeordnete Lernziele der Reihe aus dem Kerncurriculum (22.12.2026: `anzahl` je Anfrage, 4 je Klick) */
export async function reihenLernziele(r: Reihe, kc: { auszug: string[]; quelle: string }, ki: Ki, vorhanden: string[] = [], anzahl = 4): Promise<Lernziel[]> {
  const kandidaten = kandidatenAusZeilen(kc.auszug)
  const d = await ki({
    system: `Du planst eine Unterrichtsreihe (${kopf(r)}) und formulierst ihre übergeordneten Lernziele aus dem Kerncurriculum.`,
    user: [
      REGELN,
      `- Genau ${anzahl} Lernziel${anzahl === 1 ? '' : 'e'}, die zusammen${vorhanden.length ? ' mit den schon gewählten' : ''} die ganze Reihe abdecken.`,
      vorhanden.length ? `SCHON GEWÄHLT (nicht wiederholen, andere Aspekte):\n${vorhanden.map((z) => `- ${z}`).join('\n')}` : '',
      `OBERTHEMA: ${r.oberthema || r.titel}`,
      r.titel ? `TITEL DER REIHE: ${r.titel}` : '',
      kandidaten.length
        ? kcListe(kandidaten, kc.quelle)
        : 'Kein Auszug vorhanden – orientiere dich am üblichen Kerncurriculum dieses Landes und Jahrgangs; zitiere keine Fundstellen.',
      r.schritte.length ? `GEPLANTE SCHRITTE: ${r.schritte.map((s) => s.titel).join('; ')}` : ''
    ]
      .filter(Boolean)
      .join('\n'),
    schemaName: 'reihe_lernziele',
    schema: schema(kandidaten.length > 0)
  })
  return bereinigt(d, anzahl, kc.quelle || undefined, kandidaten)
}

/** Lernziele eines Schritts, eingeordnet unter die Ziele der Reihe (22.12.2026: `anzahl` je Anfrage, 4 je Klick) */
export async function schrittLernziele(r: Reihe, s: Schritt, beschreibung: string, ki: Ki, vorhanden: string[] = [], anzahl = 4): Promise<Lernziel[]> {
  // Derselbe Auszug wie bei den Reihenzielen (ReiheEditor legt ihn bereit) – auch Schrittziele stützen sich darauf
  const kc = kcAuszugFuer(r)
  const kandidaten = kandidatenAusZeilen(kc?.zeilen ?? [])
  const d = await ki({
    system: `Du formulierst die Lernziele EINES Schritts einer Unterrichtsreihe (${kopf(r)}), abgeleitet aus genau diesem Schritt.`,
    user: [
      REGELN,
      `- Genau ${anzahl} Lernziel${anzahl === 1 ? '' : 'e'}; jedes ordnet sich einem Ziel der Reihe unter und nennt den konkreten Gegenstand dieses Schritts.`,
      vorhanden.length ? `SCHON GEWÄHLT (nicht wiederholen, andere Aspekte):\n${vorhanden.map((z) => `- ${z}`).join('\n')}` : '',
      `REIHE: ${r.titel} (Oberthema: ${r.oberthema})`,
      r.lernziele.length ? `ZIELE DER REIHE:\n${r.lernziele.map((l) => `- ${l.text}`).join('\n')}` : '',
      `SCHRITT: ${s.titel} (${s.inhalt.art})`,
      beschreibung ? `INHALT DES SCHRITTS:\n${beschreibung.slice(0, 6000)}` : '',
      kandidaten.length ? kcListe(kandidaten, kc!.quelle) : ''
    ]
      .filter(Boolean)
      .join('\n'),
    schemaName: 'schritt_lernziele',
    schema: schema(kandidaten.length > 0)
  })
  return bereinigt(d, anzahl, kc?.quelle || undefined, kandidaten)
}

/** Fehlende Schülerfassungen („Ich kann …") zu ausgewählten Kerncurriculum-Zielen */
export async function ichKannFormulieren(r: Reihe, ziele: Lernziel[], ki: Ki): Promise<Lernziel[]> {
  const offen = ziele.filter((z) => !z.ichKann.trim())
  if (!offen.length) return ziele
  const d = await ki({
    system: `Du formulierst Lernziele einer Unterrichtsreihe (${kopf(r)}) für die Lernenden um.`,
    user: [
      REGELN,
      '- Gib GENAU so viele Lernziele zurück wie unten stehen, in derselben Reihenfolge; "text" ist eine geschärfte Fassung der Vorlage.',
      `OBERTHEMA: ${r.oberthema || r.titel}`,
      'VORLAGEN:',
      ...offen.map((z, i) => `${i + 1}. ${z.text}`)
    ].join('\n'),
    schemaName: 'ich_kann',
    schema: SCHEMA
  })
  const neu = bereinigt(d, offen.length)
  let i = 0
  return ziele.map((z) => {
    if (z.ichKann.trim()) return z
    const n = neu[i++]
    return n ? { ...z, ichKann: n.ichKann } : z
  })
}
