/**
 * Geschichtserzählung erzeugen (23.12.2026) – eigener Weg wie Rollenspiel und Escape Room: EINE Anfrage für Erzählung,
 * Kennzeichnung und Aufgaben-Angaben; Text, Hörfassung, Aufgaben und Prüfbericht setzt die App (didactics/erzaehlung.ts).
 * Was die Prüfung beanstandet (Länge, reale Personen in wörtlicher Rede, Kennzeichnung nicht wörtlich …), geht EINMAL
 * zurück an die KI. Danach prüft eine zweite, unabhängige KI-Anfrage die als belegt gekennzeichneten Angaben.
 * Gilt für die Materialform (ganzes Blatt) und den Baustein „Geschichtserzählung mit KI …" im Editor.
 */
import { newId } from '../../vokabeltest/model/random'
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import {
  erzaehlBericht,
  erzaehlFakten,
  ERZAEHLUNG_SCHEMA,
  erzaehlungBloecke,
  erzaehlungRegeln,
  erzaehlZeitangaben,
  type ErzaehlAntwort,
  type ErzaehlPruefung
} from '../didactics/erzaehlung'
import type { LearnerProfile } from '../didactics/profile'
import type { ErzaehlungSetup, Worksheet, WsBlock } from '../model/types'
import type { AiCall } from './generate'
import { systemPrompt } from './prompts'
import { materialText } from './prompts/quellen'

export interface ErzaehlErgebnis {
  bloecke: WsBlock[]
  titel: string
  teacherNote: string
  probleme: string[]
}

export async function erzaehlungErzeugen(
  ws: Worksheet,
  profile: LearnerProfile,
  ai: AiCall,
  setup: ErzaehlungSetup,
  melde?: (t: string) => void,
  wunsch = ''
): Promise<ErzaehlErgebnis> {
  const auftrag = [
    `Thema: „${ws.meta.topic}".`,
    ws.meta.learningGoals.trim() ? `Lernziele: ${ws.meta.learningGoals.trim()}` : '',
    ws.meta.priorKnowledge.trim() ? `Vorwissen der Lerngruppe: ${ws.meta.priorKnowledge.trim()}` : '',
    erzaehlungRegeln(ws.meta, setup),
    wunsch.trim() ? `Wunsch der Lehrkraft (hat Vorrang, die Regeln zu Kern und Kennzeichnung gelten trotzdem): ${wunsch.trim()}` : '',
    ws.sources?.length ? `Material der Lehrkraft (die Erzählung stützt sich darauf, ohne wörtlich zu zitieren):\n${materialText(ws.sources)}` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
  const anfrage = (user: string): Promise<ErzaehlAntwort> =>
    ai<ErzaehlAntwort>({ system: systemPrompt(ws.meta, profile), user, schemaName: 'geschichtserzaehlung', schema: ERZAEHLUNG_SCHEMA })
  melde?.('Die KI schreibt die Geschichtserzählung …')
  let d = await anfrage(auftrag)
  let gebaut = erzaehlungBloecke(ws.meta, setup, d)
  if (gebaut.probleme.length) {
    melde?.('Die App hat Kern, Kennzeichnung und Rede geprüft – die KI bessert nach …')
    const zweite = await anfrage(
      [
        auftrag,
        `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
        `Die App hat diese Probleme gefunden:\n- ${gebaut.probleme.join('\n- ')}`,
        'Liefere die VOLLSTÄNDIGE Antwort noch einmal, mit diesen Stellen berichtigt. Was schon stimmt, bleibt unverändert.'
      ].join('\n\n')
    ).catch(() => null)
    if (zweite) {
      const neu = erzaehlungBloecke(ws.meta, setup, zweite)
      if (neu.probleme.length < gebaut.probleme.length) {
        d = zweite
        gebaut = neu
      }
    }
  }
  if (!gebaut.text.trim()) throw new Error('Die KI hat keine Erzählung geliefert – bitte noch einmal versuchen.')
  melde?.('Eine zweite KI-Anfrage prüft Daten, Zahlen und belegte Angaben …')
  let fakten = await faktenPruefen(d, gebaut.text, ws, profile, ai).catch(() => null)
  // Praxislauf 23.12.2026: Sachfehler der Zweitprüfung gehen EINMAL zurück an die KI, danach noch einmal geprüft
  if (fakten?.falsch.length) {
    melde?.('Die zweite Prüfung hat Sachfehler gefunden – die KI berichtigt sie …')
    const berichtigt = await anfrage(
      [
        auftrag,
        `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
        `Eine unabhängige Faktenprüfung hat diese Sachfehler gefunden:\n- ${fakten.falsch.join('\n- ')}`,
        'Liefere die VOLLSTÄNDIGE Antwort noch einmal und berichtige diese Stellen überall (Erzähltext, Kennzeichnung, Musterantworten, Nachwort). Was schon stimmt, bleibt unverändert.'
      ].join('\n\n')
    ).catch(() => null)
    const neu = berichtigt ? erzaehlungBloecke(ws.meta, setup, berichtigt) : null
    if (berichtigt && neu && neu.text.trim() && neu.probleme.length <= gebaut.probleme.length) {
      const vorher = fakten.falsch
      d = berichtigt
      gebaut = neu
      fakten = await faktenPruefen(d, gebaut.text, ws, profile, ai).catch(() => null)
      if (fakten) fakten.pruefung.text = `Berichtigt nach der Zweitprüfung: ${vorher.join('; ')}. Danach: ${fakten.pruefung.text}`
    }
  }
  const pruefungen: ErzaehlPruefung[] = [...gebaut.pruefungen]
  if (gebaut.probleme.length) pruefungen.push({ name: 'Offen nach der Prüfung', ok: false, text: gebaut.probleme.join(' ') })
  if (fakten) pruefungen.push(fakten.pruefung)
  return {
    bloecke: [...gebaut.bloecke, erzaehlBericht(pruefungen)],
    titel: gebaut.titel,
    teacherNote: [(d.teacherNote ?? '').trim(), gebaut.probleme.length ? `Offen nach der Prüfung: ${gebaut.probleme.join(' ')}` : ''].filter(Boolean).join(' '),
    probleme: gebaut.probleme
  }
}

/** Materialform: das ganze Blatt ist die Geschichtserzählung mit Aufgaben */
export async function erzaehlungBlattErzeugen(ws: Worksheet, profile: LearnerProfile, ai: AiCall, melde?: (t: string) => void): Promise<Worksheet> {
  const e = await erzaehlungErzeugen(ws, profile, ai, ws.meta.erzaehlung ?? {}, melde)
  return {
    ...ws,
    meta: { ...ws.meta, title: ws.meta.title || e.titel, teacherNote: e.teacherNote || ws.meta.teacherNote },
    sheets: [{ id: newId(), label: 'Geschichtserzählung', blocks: e.bloecke }]
  }
}

const FAKTEN_SCHEMA = obj({
  pruefungen: arr(obj({ angabe: str(), urteil: enumOf(['stimmt', 'falsch', 'unsicher']), richtig: str('bei falsch: die richtige Angabe, sonst leer') }))
})

/** Zweite, unabhängige Prüfung: belegt gekennzeichnete Stellen und alle Sätze mit Daten, Zahlen und Uhrzeiten */
async function faktenPruefen(
  d: ErzaehlAntwort,
  text: string,
  ws: Worksheet,
  profile: LearnerProfile,
  ai: AiCall
): Promise<{ pruefung: ErzaehlPruefung; falsch: string[] } | null> {
  const angaben = [...erzaehlFakten(d), ...erzaehlZeitangaben(text, d).map((x) => `${s(d.zeitOrt) ? `${s(d.zeitOrt)} – ` : ''}${x}`)]
  if (!angaben.length) return null
  const r = await ai<{ pruefungen?: { angabe?: string; urteil?: string; richtig?: string }[] }>({
    system: systemPrompt(ws.meta, profile),
    user: `Prüfe als Geschichtslehrkraft jede Angabe einzeln nach gesichertem Fachwissen – Zeitpunkt (Tag, Uhrzeit), Ort, Ereignis, Lebensumstände, Zahlen. Die Angaben stammen aus einer Geschichtserzählung mit erfundenen Figuren: Prüfe nur das Historische darin, nicht die Figuren, ihre Gefühle und ihren persönlichen Tagesablauf. Die Sätze stehen in der Reihenfolge der Erzählung – „falsch" ist auch eine Zeitangabe, die einer früheren widerspricht. Urteil: „stimmt", „falsch" (dann richtig = die richtige Angabe) oder „unsicher" (umstritten oder nicht eindeutig). Angaben:\n${angaben
      .map((a, i) => `${i + 1}. ${a}`)
      .join('\n')}`,
    schemaName: 'erzaehlung_fakten',
    schema: FAKTEN_SCHEMA
  })
  const auffaellig = (r.pruefungen ?? []).filter((p) => p.urteil && p.urteil !== 'stimmt')
  const falsch = auffaellig.filter((p) => p.urteil === 'falsch').map((p) => `${s(p.angabe)} – richtig: ${s(p.richtig) || 'anders'}`)
  return {
    falsch,
    pruefung: {
      name: 'Daten und belegte Angaben zweitgeprüft',
      ok: !auffaellig.length,
      text: auffaellig.length
        ? `Bitte prüfen: ${auffaellig
            .map((p) => `${s(p.angabe)} – ${p.urteil === 'falsch' ? `laut zweiter Prüfung: ${s(p.richtig) || 'anders'}` : 'unsicher'}`)
            .join('; ')}.`
        : `${angaben.length} Angaben in einer zweiten, unabhängigen KI-Anfrage bestätigt.`
    }
  }
}

const s = (x: unknown): string => (typeof x === 'string' ? x.trim() : '')
