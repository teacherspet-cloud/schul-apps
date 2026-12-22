/**
 * Lernziele des Arbeitsblatts als Paket (abgestimmt 18.12.2026, gebaut 21.12.2026).
 *
 * Bisher kam auf Knopfdruck EINE Kompetenz, die nur Thema und Vorwissen kannte. Jetzt: 2–4 Ziele auf einmal, jedes
 * einzeln übernehmbar, dazu „Noch ein Ziel". Alles, was zum Blatt feststeht, steuert Auswahl, Tiefe und Operator – Art
 * des Blatts, Umfang, Differenzierung, Sozialform, Lerngruppe (Vorwissen, Schwächen), Material, Grammatik/Wortschatz,
 * AFB-Mischung. Die Kompetenz selbst kommt aus einem Eintrag der Lehrplandatei des Landes (shared/lernzielPaket.ts);
 * ohne gültigen Beleg fällt ein Ziel weg – Bedingung der Lehrkraft: „KC-/vorgabenentsprechend".
 */
import type { StructuredRequest } from '@shared/types'
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { KC_FELD_TEXT, kcAbschnitt, lernzielOperatoren, operatorListe, paketAus, type KcKandidat, type PaketVorschlag } from '../../../shared/lernzielPaket'
import type { LearnerProfile } from '../didactics/profile'
import { stateInfo } from '../didactics/states'
import type { SourceMaterial, WorksheetMeta } from '../model/types'
import { competenceAreas } from './competences'
import { bereinigeLernziele } from './lernziele'
import { reiheZeile } from './reiheKontext'
import { SHEET_TYPES } from './prompts/grundregeln'

const SOZIAL: Record<string, string> = { EA: 'Einzelarbeit', PA: 'Partnerarbeit', GA: 'Gruppenarbeit', Plenum: 'Plenum', Rollenspiel: 'Rollenspiel' }

/** Angaben zum Blatt als Zeilen für die Anfrage (nur, was gesetzt ist) */
export function blattAngaben(meta: WorksheetMeta, sources: SourceMaterial[] = []): string[] {
  const art = SHEET_TYPES.find((t) => t.value === meta.sheetType)?.label ?? meta.sheetType
  const umfang = [
    meta.pages ? `${meta.pages}${meta.pagesBis && meta.pagesBis > meta.pages ? `–${meta.pagesBis}` : ''} Seite(n)` : '',
    meta.taskCount ? `${meta.taskCount}${meta.taskCountBis && meta.taskCountBis > meta.taskCount ? `–${meta.taskCountBis}` : ''} Aufgaben` : '',
    meta.minutes ? `etwa ${meta.minutes} Minuten` : ''
  ].filter(Boolean)
  const niveaus = meta.differentiation?.levels ?? 1
  const material = sources
    .filter((q) => q.useAsBasis && (q.text ?? '').trim())
    .slice(0, 4)
    .map((q, i) => `[M${i + 1}] ${q.fileName}: ${q.text.replace(/\s+/g, ' ').slice(0, 1500)}`)
  return [
    `Art des Blatts: ${art}${meta.sheetType === 'erarbeitung' ? ' (neues Thema – Ziele der ersten Begegnung, nicht der Anwendung)' : ''}.`,
    umfang.length ? `Umfang: ${umfang.join(', ')} – die Ziele müssen in diesem Umfang erreichbar sein.` : '',
    niveaus > 1 ? `Differenzierung: ${niveaus} Niveaus – mindestens ein Ziel, das alle erreichen (AFB I/II), und eines für die Stärkeren (AFB III).` : '',
    meta.socialForms?.length
      ? `Sozialform: ${meta.socialForms.map((x) => SOZIAL[x] ?? x).join(', ')} – passt der Operator dazu (z. B. „diskutieren" nur mit Partner/Gruppe)?`
      : '',
    meta.ueberthema ? `Lehrplan-Thema (Überthema): ${meta.ueberthema}` : '',
    reiheZeile(meta),
    meta.grammarTopics?.length || meta.grammarTopic ? `Grammatik: ${(meta.grammarTopics?.length ? meta.grammarTopics : [meta.grammarTopic]).join(', ')}` : '',
    meta.vocabWords?.trim() ? `Wortschatz: ${meta.vocabWords.trim().slice(0, 300)}` : '',
    meta.priorKnowledge.trim()
      ? `Vorwissen und Schwächen der Lerngruppe (Zeilen mit „Unsicher:", „Häufiger Fehler:", „Fehlvorstellung:" sind die Schwerpunkte):\n${meta.priorKnowledge.trim()}`
      : '',
    material.length ? `MATERIAL (die Ziele passen zu dem, was es hergibt):\n${material.join('\n')}` : ''
  ].filter(Boolean)
}

const schema = (mitKc: boolean): ReturnType<typeof obj> =>
  obj({
    vorschlaege: arr(
      obj({
        ...(mitKc ? { kc: str(KC_FELD_TEXT) } : {}),
        text: str('Lernziel OHNE „Die Schülerinnen und Schüler": Gegenstand, Bedingung und Operator am Ende im Infinitiv'),
        operator: str('der Operator aus der Liste, genau so geschrieben'),
        afb: enumOf(['I', 'II', 'III']),
        bereich: str('Kompetenzbereich des Fachs')
      })
    )
  })

/** Anfrage: `anzahl` Ziele (22.12.2026: 4 je Klick, „Noch ein Ziel" = 1, Nachforderung = die fehlenden), verankert an den Lehrplan-Einträgen */
export function lernzielPaketAnfrage(
  meta: WorksheetMeta,
  profile: LearnerProfile,
  p: { sources?: SourceMaterial[]; vorhanden: string[]; kandidaten: KcKandidat[]; anzahl: number }
): StructuredRequest {
  const land = stateInfo(meta.stateId)
  const { operatoren, quelle } = lernzielOperatoren(meta)
  const mix = profile.afbMix
  const system = [
    `Du bist Fachdidaktikerin für ${meta.subjectLabel} und formulierst die Lernziele EINES Arbeitsblatts.`,
    `Lerngruppe: ${meta.schoolTypeName} in ${land.name}, Klasse ${meta.grade}.`,
    ...kcAbschnitt(p.kandidaten, `${profile.curriculumName} (${land.name})`),
    `Kompetenzbereiche des Fachs: ${competenceAreas(meta.subjectId).join(', ')}.`,
    `OPERATOREN (Liste des Landes${quelle ? `: ${quelle}` : ''}) – nur diese verwenden: ${operatorListe(operatoren)}.`,
    '',
    'REGELN:',
    p.anzahl === 1
      ? '- Genau EIN weiteres Ziel, das das vorhandene Paket sinnvoll ergänzt (anderer Aspekt oder anderer Anforderungsbereich).'
      : `- Genau ${p.anzahl} Ziele, jedes ein anderer Aspekt, zusammen${
          p.vorhanden.length ? ' mit den schon gewählten' : ''
        } ein stimmiges Paket für genau dieses Blatt; Anforderungsbereiche etwa ${mix.I} % AFB I, ${mix.II} % AFB II, ${mix.III} % AFB III.`,
    '- Jedes Ziel beobachtbar und am Blatt prüfbar: ein Operator, ein konkreter Gegenstand, wo sinnvoll die Bedingung („anhand …", „mithilfe …"). Nicht „verstehen", „kennen", „sich bewusst werden".',
    '- Genau eine Kompetenz je Ziel, keine Aufzählung mit „und/oder", höchstens 22 Wörter, altersgemäß.',
    '- Die Angaben zum Blatt bestimmen nur, welche Einträge, wie tief und mit welchem Operator – sie erfinden keine Inhalte außerhalb der Einträge.',
    '- Die Einleitung „Die Schülerinnen und Schüler …" NICHT schreiben; der Operator steht am Ende im Infinitiv.'
  ].join('\n')
  const user = [
    `Thema des Arbeitsblatts: ${meta.topic || '(noch offen)'}`,
    ...blattAngaben(meta, p.sources),
    p.vorhanden.length ? `Schon gewählt (nicht wiederholen):\n${p.vorhanden.map((z) => `- ${z}`).join('\n')}` : ''
  ]
    .filter(Boolean)
    .join('\n')
  return { system, user, schemaName: 'arbeitsblatt_lernziele', schema: schema(p.kandidaten.length > 0) }
}

/** Antwort lesen: Operator der Landesliste, Beleg aus den Kandidaten, höchstens `anzahl` Ziele */
export function lernzielPaketAus(d: unknown, meta: WorksheetMeta, kandidaten: KcKandidat[], anzahl: number): PaketVorschlag[] {
  const { operatoren } = lernzielOperatoren(meta)
  return paketAus((d as { vorschlaege?: unknown })?.vorschlaege, operatoren, kandidaten, bereinigeLernziele).slice(0, anzahl)
}
