/**
 * Lernziele des Tafelbilds vorschlagen (Wunsch der Lehrkraft, 30.09.2026): „Vor der Erstellung kann
 * man die Lernziele des Tafelbilds nicht wie bei Arbeitsblättern z. B. von einer KI generieren lassen."
 *
 * Dieselbe Grundlage wie „Kompetenz vorschlagen" im Arbeitsblatt – nicht kopiert, sondern genutzt:
 * Kompetenzbereiche des Fachs (competences.ts), Lehrplanart des Landes und AFB-Mischung aus dem
 * Lerngruppen-Profil (profile.ts), Bereinigung und Anhängen der Zeilen (lernziele.ts,
 * competences.ts), die Operatoren aus der Liste des Landes (shared/operatoren). Anders als im
 * Arbeitsblatt kommen MEHRERE Vorschläge auf einmal: Die Lehrkraft wählt per Klick, welche gelten.
 *
 * Die gewählten Ziele stehen im Feld `meta.lernziel` (eins je Zeile). Sie steuern die Erzeugung
 * (prompt.ts: Merksatz und Sicherung sichern genau diese Ziele) und die Prüfung (lernzielBefunde).
 */
import type { StructuredRequest } from '@shared/types'
import { arr, enumOf, obj, str } from '../../shared/aiSchema'
import { buildLearnerProfile } from '../arbeitsblatt/didactics/profile'
import { stateInfo } from '../arbeitsblatt/didactics/states'
import { appendCompetence, competenceAreas } from '../arbeitsblatt/generation/competences'
import { bereinigeLernziele } from '../arbeitsblatt/generation/lernziele'
import type { TafelbildMeta, TbInhalt } from './model'
import { KC_FELD_TEXT, kcAbschnitt, lernzielOperatoren, operatorListe, paketAus, type KcKandidat, type LernzielOperator, type PaketVorschlag } from '../../shared/lernzielPaket'

/** Vorschlag mit Lehrplan-Beleg (21.12.2026: gemeinsam mit Arbeitsblatt und Unterrichtsreihe, shared/lernzielPaket.ts) */
export type LernzielVorschlag = PaketVorschlag
export type { LernzielOperator }
export { lernzielOperatoren }

/** Lerngruppen-Profil wie im Arbeitsblatt: Lehrplanart des Landes und AFB-Mischung */
export function lernzielProfil(m: TafelbildMeta): { lehrplan: string; afb: { I: number; II: number; III: number } } {
  const p = buildLearnerProfile({
    stateId: m.stateId,
    schoolTypeId: m.schoolTypeId,
    schoolTypeName: m.schoolTypeName,
    grade: m.grade,
    courseLevel: 'mixed',
    subjectId: m.subjectId,
    subjectLabel: m.subjectLabel,
    languageMode: m.regler.sprache === 'einfach' ? 'simple' : 'standard'
  })
  return { lehrplan: p.curriculumName, afb: p.afbMix }
}

const schema = (mitKc: boolean): ReturnType<typeof obj> =>
  obj({
  vorschlaege: arr(
    obj({
      ...(mitKc ? { kc: str(KC_FELD_TEXT) } : {}),
      text: str('Lernziel OHNE „Die Schülerinnen und Schüler": Gegenstand, Bedingung und Operator am Ende im Infinitiv, z. B. „die Ursachen der Hyperinflation 1923 anhand des Tafelbilds erläutern"'),
      operator: str('der Operator aus der Liste, genau so geschrieben'),
      afb: enumOf(['I', 'II', 'III']),
      bereich: str('Kompetenzbereich des Fachs')
    })
  )
  })

/** Anfrage: `anzahl` Lernziele zum Tafelbild (22.12.2026: 4 je Klick, gleich ins Feld) – operatorisiert, gemischt über die Anforderungsbereiche */
export function lernzielAnfrage(
  m: TafelbildMeta,
  material: { name: string; text: string }[],
  vorhanden: string[] = [],
  kandidaten: KcKandidat[] = [],
  anzahl = 4
): StructuredRequest {
  const { operatoren, quelle } = lernzielOperatoren(m)
  const profil = lernzielProfil(m)
  const land = stateInfo(m.stateId)
  const liste = operatorListe(operatoren)
  const system = [
    `Du bist Fachdidaktikerin für ${m.subjectLabel} und formulierst die Lernziele einer Stunde, deren Ergebnis ein TAFELBILD sichert.`,
    `Lerngruppe: ${m.schoolTypeName} in ${land.name}, Klasse ${m.grade}.`,
    // 21.12.2026: am Lehrplan verankert – jedes Ziel nennt einen Eintrag der Landesdatei (ohne Datei: KMK-Rückfall)
    ...kcAbschnitt(kandidaten, `${profil.lehrplan} (${land.name})`),
    `Kompetenzbereiche des Fachs: ${competenceAreas(m.subjectId).join(', ')}.`,
    `OPERATOREN (Liste des Landes${quelle ? `: ${quelle}` : ''}) – nur diese verwenden: ${liste}.`,
    '',
    'REGELN:',
    anzahl === 1 ? '- Genau EIN weiteres Ziel, das die schon gewählten sinnvoll ergänzt.' : `- Genau ${anzahl} Ziele, jedes ein anderer Aspekt; zusammen decken sie das Thema der Stunde ab.`,
    `- Anforderungsbereiche gemischt wie in dieser Lerngruppe üblich: etwa ${profil.afb.I} % AFB I, ${profil.afb.II} % AFB II, ${profil.afb.III} % AFB III${anzahl >= 3 ? ' – mindestens ein Ziel je Bereich' : ''}.`,
    '- Jedes Ziel beobachtbar und am Tafelbild prüfbar: ein Operator, ein konkreter Gegenstand des Themas, wo sinnvoll die Bedingung („anhand …", „mithilfe …"). Nicht „verstehen", „kennen", „sich bewusst werden".',
    '- Genau eine Kompetenz je Ziel, keine Aufzählung mit „und/oder", höchstens 22 Wörter, altersgemäß.',
    '- Die Einleitung „Die Schülerinnen und Schüler …" NICHT schreiben; der Operator steht am Ende im Infinitiv.'
  ].join('\n')
  const user = [
    `Thema: ${m.thema.trim() || '(noch offen – aus dem Material ableiten)'}`,
    m.wuensche.trim() ? `Wünsche der Lehrkraft: ${m.wuensche.trim()}` : '',
    vorhanden.length ? `Schon gewählt (nicht wiederholen, andere Ziele vorschlagen):\n${vorhanden.map((z) => `- ${z}`).join('\n')}` : '',
    material.length ? `MATERIAL (die Ziele passen zu dem, was dieses Material hergibt):\n${material.map((x, i) => `[M${i + 1}] ${x.name}\n${x.text.slice(0, 3000)}`).join('\n')}` : ''
  ]
    .filter(Boolean)
    .join('\n')
  return { system, user, schemaName: 'tafelbild_lernziele', schema: schema(kandidaten.length > 0) }
}

const normal = (s: string): string => s.toLocaleLowerCase('de').replace(/\s+/g, ' ').trim()

/**
 * Antwort lesen: bereinigt wie im Arbeitsblatt (keine Dubletten, keine Kompetenzformeln), der Operator muss aus der
 * Landesliste stammen (bestimmt den AFB); mit Lehrplan-Einträgen fällt ein Ziel ohne gültigen Beleg weg.
 */
export function lernzieleAus(d: unknown, operatoren: LernzielOperator[], kandidaten: KcKandidat[] = [], hoechstens = 8): LernzielVorschlag[] {
  return paketAus((d as { vorschlaege?: unknown })?.vorschlaege, operatoren, kandidaten, bereinigeLernziele).slice(0, hoechstens)
}

/** Lernziele im Feld (eins je Zeile) */
export const lernzielZeilen = (feld: string): string[] =>
  feld
    .split('\n')
    .map((z) => z.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean)

/** Vorschlag übernehmen: als eigene Zeile anhängen (wie „Kompetenz vorschlagen" im Arbeitsblatt) */
export const lernzielUebernehmen = (feld: string, v: Pick<LernzielVorschlag, 'text'>): string => appendCompetence(feld, v.text)

/** Vorschlag wieder entfernen */
export const lernzielEntfernen = (feld: string, v: Pick<LernzielVorschlag, 'text'>): string =>
  lernzielZeilen(feld)
    .filter((z) => normal(z) !== normal(v.text))
    .join('\n')

export const lernzielGewaehlt = (feld: string, v: Pick<LernzielVorschlag, 'text'>): boolean => lernzielZeilen(feld).some((z) => normal(z) === normal(v.text))

// ---------- Prüfung: sichert das Tafelbild die Lernziele? ----------

/** Füllwörter und Operatoren, die über den Gegenstand eines Ziels nichts sagen */
const FUELL = new Set(
  'anhand mithilfe hilfe einer eines einem einen eine der die das den dem des und oder sowie ihre ihren ihrer seine seiner sich auf aus bei mit nach von vor zur zum über unter zwischen durch für gegen ohne wie was warum welche welcher welches wesentliche wesentlichen verschiedene verschiedenen mehrere zentrale zentralen tafelbild tafelbilds schülerinnen schüler können'.split(
    ' '
  )
)

/** Inhaltswörter eines Lernziels (ohne Operator, Füllwörter; Wortstamm grob über die ersten 6 Zeichen) */
export function zielWoerter(ziel: string, operatoren: string[] = []): string[] {
  const ops = new Set(operatoren.map(normal))
  return [
    ...new Set(
      normal(ziel)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 4 && !FUELL.has(w) && !ops.has(w) && !/^(nenn|beschreib|erklär|erläuter|vergleich|beurteil|bewert|analysier|darstell|stell|erörter|begründ|ordn|zuordn|benenn|skizzier|interpretier|überprüf|entwickl|gestalt|diskutier)/.test(w))
        .map((w) => w.slice(0, 6))
    )
  ]
}

/**
 * Befunde zur Sicherung (Qualitätsprüfung): Jedes gewählte Lernziel muss sich im Tafelbild
 * wiederfinden (mindestens ein Inhaltswort), und der Merksatz muss zu einem Lernziel passen.
 */
export function lernzielBefunde(inhalt: Pick<TbInhalt, 'titel' | 'knoten' | 'merksatz'> | null | undefined, lernziel: string): string[] {
  const ziele = lernzielZeilen(lernziel)
  if (!inhalt || !ziele.length) return []
  const tafel = normal([inhalt.titel, ...inhalt.knoten.flatMap((k) => [k.titel, ...k.punkte]), inhalt.merksatz?.text ?? ''].join(' '))
  const merksatz = normal(inhalt.merksatz?.text ?? '')
  const kommtVor = (w: string, text: string): boolean => text.split(/[^\p{L}\p{N}]+/u).some((x) => x.startsWith(w))
  const aus: string[] = []
  for (const z of ziele) {
    const w = zielWoerter(z)
    if (w.length && !w.some((x) => kommtVor(x, tafel))) aus.push(`Das Lernziel „${z.slice(0, 60)}${z.length > 60 ? ' …' : ''}" wird im Tafelbild nicht gesichert.`)
  }
  if (merksatz && !ziele.some((z) => zielWoerter(z).some((x) => kommtVor(x, merksatz))))
    aus.push('Der Merksatz passt zu keinem der Lernziele – er sollte das Ergebnis zum Lernziel festhalten.')
  return aus
}
