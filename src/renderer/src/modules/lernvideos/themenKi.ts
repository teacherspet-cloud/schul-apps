/**
 * Themenvorschläge (10.12.2026, shared/lernvideoThemen.ts): Kontext zusammentragen und Stufe 2 – die KI verfeinert.
 *
 * Kontext: mit Lerngruppe vom Server (/server/themenkontext: Vorwissen, laufende Reihen, Materialien, Überthemen), dazu
 * aus der App selbst die Grammatik bzw. die Kapitelthemen der Lehrwerk-Unit der Lerngruppe; ohne Lerngruppe (oder ohne
 * Server) die Themen aus dem Lehrplan des Landes für Fach und Jahrgang.
 */
import type { StructuredRequest } from '@shared/types'
import { kontextText, kiVorschlaegeAus, QUELLE_TEXT, type ThemenKontext, type ThemenKontextAntwort, type ThemenVorschlag, type ThemenZweck } from '@shared/lernvideoThemen'
import { holen } from '../onlinetest/serverApi'
import { LEHRWERK_GRAMMATIK, ohneAusgabe } from '../../shared/lehrwerkGrammatik'
import { kapitelKurz, lehrwerkStand } from '../../shared/lehrwerkThemen'
import { katalogFuer, ladeLehrplan } from '../../shared/themenKatalog'
import { arr, enumOf, obj, str } from '../../shared/aiSchema'

/** Was über die Zielgruppe bekannt ist (Lernvideo: `Zielgruppe`; Hörtext: dasselbe aus dem Dialog) */
export interface ThemenZiel {
  fachId: string
  fach: string
  jahrgang: number
  schulform?: string
  schulformId?: string
  bundeslandId?: string
  bundesland?: string
  niveau?: string
  lerngruppe?: { id: string; name: string }
}

/** Band der Grammatikliste zum Lehrwerk der Lerngruppe (auch mit bzw. ohne Ausgabe-Zusatz) */
function bandVon(buch: string): string | null {
  if (LEHRWERK_GRAMMATIK[buch]) return buch
  const kurz = ohneAusgabe(buch)
  return Object.keys(LEHRWERK_GRAMMATIK).find((b) => ohneAusgabe(b) === kurz) ?? null
}

const punkteDer = (band: string, unit: string): string[] =>
  Object.values(LEHRWERK_GRAMMATIK[band]?.[unit] ?? {})
    .flat()
    .filter((p) => !p.w)
    .map((p) => p.text)

/** Grammatik und Kapitelthema der Unit der Lerngruppe und der nächsten Unit */
export function lehrwerkTeil(buch: string, unit: string): Pick<ThemenKontext, 'grammatik' | 'kapitel'> {
  const aus: Pick<ThemenKontext, 'grammatik' | 'kapitel'> = {}
  const band = bandVon(buch)
  if (band && unit) {
    const units = Object.keys(LEHRWERK_GRAMMATIK[band])
    const i = units.indexOf(unit)
    const naechsteUnit = i >= 0 ? units[i + 1] : undefined
    const aktuell = punkteDer(band, unit)
    const naechste = naechsteUnit ? punkteDer(band, naechsteUnit) : []
    if (aktuell.length || naechste.length) aus.grammatik = { aktuell, naechste, unit, ...(naechsteUnit ? { naechsteUnit } : {}) }
  }
  const st = unit ? lehrwerkStand(buch, unit) : null
  if (st?.aktuell || st?.danach.length)
    aus.kapitel = { ...(st.aktuell ? { aktuell: kapitelKurz(st.aktuell).replace(/[„“"]/g, '') } : {}), ...(st.danach[0] ? { naechste: kapitelKurz(st.danach[0].k).replace(/[„“"]/g, '') } : {}) }
  return aus
}

/** Themen des Lehrplans für Fach, Land, Schulform und Jahrgang (obere zwei Ebenen) */
async function lehrplanThemen(z: ThemenZiel): Promise<string[]> {
  return (await lehrplanThemenFuer(z)).slice(0, 8)
}

/** Alle Lehrplan-Themen (obere zwei Ebenen) für Fach, Land, Schulform und Jahrgang – auch für die Zuordnung (12.12.2026) */
export async function lehrplanThemenFuer(z: Pick<ThemenZiel, 'fachId' | 'jahrgang' | 'bundeslandId' | 'schulformId'>): Promise<string[]> {
  if (!z.bundeslandId) return []
  try {
    const lp = await ladeLehrplan(z.bundeslandId)
    return [
      ...new Set(
        katalogFuer(z.fachId, lp, z.schulformId, z.bundeslandId)
          .filter((t) => t.quelle === 'lehrplan' && (!t.jahrgaenge || t.jahrgaenge.includes(z.jahrgang)) && (t.pfad?.length ?? 0) <= 1)
          .map((t) => t.name)
      )
    ]
  } catch {
    return []
  }
}

/** Kontext zusammentragen; `vorhanden` = eigene Lernvideos (nur bei Lernvideos) */
export async function themenKontextLaden(z: ThemenZiel, vorhanden: ThemenKontext['vorhanden'] = []): Promise<ThemenKontext> {
  const k: ThemenKontext = {
    fachId: z.fachId,
    fach: z.fach,
    jahrgang: z.jahrgang,
    ...(z.schulform ? { schulform: z.schulform } : {}),
    ...(z.bundesland || z.bundeslandId ? { bundesland: z.bundesland || z.bundeslandId } : {}),
    ...(z.niveau ? { niveau: z.niveau } : {}),
    vorhanden
  }
  let server: ThemenKontextAntwort | null = null
  if (z.lerngruppe?.id) server = await holen<ThemenKontextAntwort>(`/server/themenkontext?gruppe=${encodeURIComponent(z.lerngruppe.id)}`).catch(() => null)
  if (server) {
    const v = server.vorwissen.vorwissen
    k.reihen = server.reihen
    k.fehler = [...v.hier.fehler, ...v.andere.fehler]
    k.unsicher = [...v.hier.unsicher, ...v.andere.unsicher]
    k.behandelt = [...v.hier.behandelt, ...v.andere.behandelt].slice(0, 10)
    k.materialien = server.materialien
    k.kc = server.kc
    if (server.kcAktuell) k.kcAktuell = server.kcAktuell
    const lw = server.vorwissen.lehrwerk
    if (lw?.buch) {
      k.lehrwerk = `${lw.buch}${lw.unit ? `, ${lw.unit}` : ''}`
      Object.assign(k, lehrwerkTeil(lw.buch, lw.unit))
    }
  }
  if (!k.kc?.length) k.kc = await lehrplanThemen(z)
  return k
}

const SYSTEM: Record<ThemenZweck, string> = {
  video: [
    'Du hilfst einer Lehrkraft, das Thema für ein kurzes Erklärvideo (2–5 Minuten, Folien mit Sprecherstimme) zu wählen.',
    'Wähle aus dem Kontext 3–5 Themen, die sich für ein Erklärvideo eignen: Regeln, Abläufe, Methoden, Zusammenhänge, typische Fehler.',
    'Nicht geeignet: Diskussions- und Meinungsfragen, reine Wortlisten, ganze Unterrichtsreihen.',
    'Schneide jedes Thema so eng zu, dass es in EIN kurzes Video passt (z. B. „Present perfect: since oder for?" statt „Present perfect").',
    'Was gerade im Unterricht dran ist und was der Lerngruppe schwerfällt, hat Vorrang. Schlage nichts vor, wozu es schon ein Lernvideo gibt.',
    'Lernziel: EIN überprüfbares Ziel mit Operator (nennen, erklären, anwenden, unterscheiden, begründen …), Fassung für die Lehrkraft;',
    'ichKann: dieselbe Aussage für die Lernenden („Ich kann …"). begruendung: ein Satz, warum gerade jetzt (Bezug auf den Kontext, ohne Namen).',
    'quelle: woher der Anlass kommt (reihe, fehler, unsicher, lehrwerk, naechste, material, kc). art: erklaerfilm (Regel/Ablauf mit Folien),',
    'notebooklm (wenn umfangreiche Quellen wie Texte/Kapitel zusammengefasst werden), clip (wenn Anschauung wichtiger ist als Text).',
    'Erfinde keine Inhalte des Lehrwerks, die nicht im Kontext stehen.'
  ].join('\n'),
  hoertext: [
    'Du hilfst einer Lehrkraft, das Thema für einen neuen Hörtext (Hörverstehen, 1–3 Minuten) für ein Arbeitsblatt zu wählen.',
    'Wähle aus dem Kontext 3–5 Themen mit einer konkreten Hörsituation (Dialog, Durchsage, Interview, Podcast, Nachricht …), passend zum Kapitel bzw. zur Reihe.',
    'Bekannter Wortschatz und die Grammatik der Unit sollen im Hörtext vorkommen können; nichts, was die Gruppe noch nicht kennt, als Kern.',
    'Lernziel: EIN überprüfbares Hörverstehensziel (global, selektiv oder detailliert) mit Operator; ichKann: Fassung für die Lernenden („Ich kann …").',
    'begruendung: ein Satz, warum gerade jetzt. quelle: reihe, kapitel, naechste, material oder kc. textsorte: kurze Angabe der Situation/Textsorte.',
    'Erfinde keine Inhalte des Lehrwerks, die nicht im Kontext stehen.'
  ].join('\n')
}

const SCHEMA = obj({
  vorschlaege: arr(
    obj({
      thema: str('Kurz, eng zugeschnitten'),
      lernziel: str('Fassung für die Lehrkraft, mit Operator'),
      ichKann: str('„Ich kann …" für die Lernenden'),
      begruendung: str('Ein Satz: warum gerade jetzt'),
      quelle: enumOf(Object.keys(QUELLE_TEXT)),
      art: enumOf(['erklaerfilm', 'notebooklm', 'clip']),
      textsorte: str('Nur Hörtext: Textsorte/Situation, sonst leer')
    }),
    '3 bis 5 Vorschläge, der beste zuerst'
  )
})

export function themenAnfrage(k: ThemenKontext, kandidaten: ThemenVorschlag[], zweck: ThemenZweck, wunsch = ''): StructuredRequest {
  const user = [
    'Kontext (zusammengefasst, ohne Namen):',
    kontextText(k),
    '',
    'Vorschläge der App aus diesem Kontext (Ausgangspunkt, darfst du schärfen, zusammenlegen oder verwerfen):',
    ...kandidaten.map((c) => `- [${c.quelle}] ${c.thema}${c.hinweis ? ` (${c.hinweis})` : ''}`),
    ...(wunsch.trim() ? ['', `Wunsch der Lehrkraft: ${wunsch.trim()}`] : [])
  ].join('\n')
  return { system: SYSTEM[zweck], user, schemaName: zweck === 'video' ? 'lernvideo_themen' : 'hoertext_themen', schema: SCHEMA }
}

/** Stufe 2: KI verfeinert die Kandidaten */
export async function themenVerfeinern(k: ThemenKontext, kandidaten: ThemenVorschlag[], zweck: ThemenZweck, wunsch = ''): Promise<ThemenVorschlag[]> {
  const roh = await window.api.ai.structured<Parameters<typeof kiVorschlaegeAus>[0]>(themenAnfrage(k, kandidaten, zweck, wunsch))
  const aus = kiVorschlaegeAus(roh, k, zweck)
  if (!aus.length) throw new Error('Die KI hat keine brauchbaren Vorschläge geliefert – bitte erneut versuchen.')
  return aus
}
