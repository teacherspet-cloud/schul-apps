/**
 * Escape Room erzeugen (17.12.2026) – eigener Weg wie das Diktat: EINE Anfrage für Geschichte und Rätselinhalte; die
 * Mappe (Kette, Codes, Lücken, Buchstaben, Hilfekarten) setzt die App selbst zusammen (didactics/escape.ts) und rechnet
 * alles nach. Was nicht stimmt, geht EINMAL mit den Befunden zurück an die KI; bleibt danach etwas offen, steht es als
 * Hinweis am Rätsel (die Lehrkraft sieht es im Editor). Niveaufassungen gibt es hier nicht – ein Escape Room für alle.
 */
import { generateAiImage, GREEN_SCREEN_PROMPT, imageGenerationAvailable } from '../../../shared/images'
import { newId } from '../../vokabeltest/model/random'
import { escapeBloecke, escapeRegeln, escapeReihenfolge, escapeSchema, STANDARD_ESCAPE, type EscapeAntwort } from '../didactics/escape'
import { escapeFachVon, jahresAngaben, type FachRaetselAntwort } from '../didactics/escapeFach'
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import type { LearnerProfile } from '../didactics/profile'
import type { EscapeBlock, Worksheet, WsBlock } from '../model/types'
import type { AiCall } from './generate'
import { systemPrompt } from './prompts'

type Antwort = EscapeAntwort & { teacherNote?: string }

export async function escapeBlattErzeugen(ws: Worksheet, profile: LearnerProfile, ai: AiCall, melde?: (t: string) => void, wunsch = ''): Promise<Worksheet> {
  const setup = { ...STANDARD_ESCAPE, ...ws.meta.escape }
  const formen = escapeReihenfolge(setup.formen, ws.meta)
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
  let d = await ai<Antwort>({ system: systemPrompt(ws.meta, profile), user: auftrag, schemaName: 'escape_room', schema: escapeSchema(ws.meta) })
  const seed = Math.floor(Math.random() * 2 ** 31)
  let gebaut = escapeBloecke(ws.meta, setup, d, seed)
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
      schema: escapeSchema(ws.meta)
    }).catch(() => null)
    if (zweite) {
      const neu = escapeBloecke(ws.meta, setup, zweite, seed)
      // Nur übernehmen, wenn es wirklich besser ist
      if (neu.probleme.length < gebaut.probleme.length) {
        d = zweite
        gebaut = neu
      }
    }
  }
  // Geschichte (18.12.2026, abgestimmt): Jahreszahlen prüft eine zweite KI-Anfrage; Abweichungen in den Prüfbericht
  if (escapeFachVon(ws.meta.subjectId) === 'geschichte') {
    melde?.('Eine zweite KI-Anfrage prüft die Jahreszahlen …')
    const probe = await jahreszahlenPruefen(d, ws, profile, ai).catch(() => null)
    const ein = gebaut.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'einstieg')
    if (probe && ein?.bericht) ein.bericht = { ...ein.bericht, pruefungen: [...ein.bericht.pruefungen, probe] }
  }
  // Szenenbild zur Geschichte (abgestimmt 17.12.2026: automatisch, abschaltbar): freigestellt, damit der Text es umfließt.
  // Nur Bild-KI für die Szene – nie für mathematische Darstellungen (die zeichnet die App selbst).
  const einstieg = gebaut.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'einstieg')
  if (einstieg) {
    einstieg.roh = d
    einstieg.seed = seed
  }
  if (einstieg && setup.bild !== false && einstieg.text && (await imageGenerationAvailable())) {
    melde?.('Die Bild-KI zeichnet die Szene zur Geschichte …')
    const bild = await escapeSzene(einstieg.title, einstieg.text).catch(() => null)
    if (bild) einstieg.bild = bild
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

const JAHRE_SCHEMA = obj({
  pruefungen: arr(obj({ text: str(), jahr: str(), urteil: enumOf(['stimmt', 'falsch', 'unsicher']), richtig: str('richtige Jahreszahl, sonst leer') }))
})

/** Zweite Prüfung der Jahreszahlen (Geschichte): jede Angabe einzeln, ohne die Rätsel zu kennen */
async function jahreszahlenPruefen(
  d: EscapeAntwort,
  ws: Worksheet,
  profile: LearnerProfile,
  ai: AiCall
): Promise<{ name: string; ok: boolean; art: 'heuristisch'; text: string } | null> {
  const angaben = (d.raetsel ?? []).flatMap((r) => jahresAngaben(r as FachRaetselAntwort))
  if (!angaben.length) return null
  const r = await ai<{ pruefungen?: { text?: string; jahr?: string; urteil?: string; richtig?: string }[] }>({
    system: systemPrompt(ws.meta, profile),
    user: `Prüfe als Geschichtslehrkraft jede Jahreszahl einzeln nach gesichertem Schulbuchwissen. Urteil: „stimmt", „falsch" (dann richtig = die richtige Jahreszahl) oder „unsicher" (umstritten, je nach Zählung verschieden oder nicht eindeutig). Angaben:\n${angaben
      .map((a, i) => `${i + 1}. ${a.text} – ${a.jahr}`)
      .join('\n')}`,
    schemaName: 'escape_jahre',
    schema: JAHRE_SCHEMA
  })
  const auffaellig = (r.pruefungen ?? []).filter((p) => p.urteil && p.urteil !== 'stimmt')
  return {
    name: 'Jahreszahlen zweitgeprüft',
    ok: !auffaellig.length,
    art: 'heuristisch',
    text: auffaellig.length
      ? `Bitte prüfen: ${auffaellig
          .map((p) => `„${p.text ?? ''}" (${p.jahr ?? ''}) – ${p.urteil === 'falsch' ? `laut zweiter Prüfung ${p.richtig || 'anders'}` : 'unsicher'}`)
          .join('; ')}.`
      : `${angaben.length} Jahreszahlen in einer zweiten, unabhängigen KI-Anfrage bestätigt.`
  }
}

/** Szene zur Einstiegsgeschichte: ein Motiv ohne Schrift, Zahlen und Formeln, freigestellt (transparenter Grund) */
export function escapeSzenenPrompt(titel: string, text: string): string {
  const kern = text
    .replace(/\$[^$]*\$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 600)
  return `A friendly, slightly mysterious illustration for a school escape-room story titled "${titel}". Scene: ${kern}. Clean modern comic style with soft colours, one compact scene (a vignette, not a full rectangle), suitable for 14–16 year olds, not scary. Absolutely no text, no letters, no numbers, no formulas, no diagrams, no codes, no screens showing digits. ${GREEN_SCREEN_PROMPT}`
}

async function escapeSzene(titel: string, text: string): Promise<string> {
  return (await generateAiImage(escapeSzenenPrompt(titel, text), 768)).dataUrl
}

/** Die Bausteine eines Rätsels: vom Kopf bis einschließlich Schloss */
function raetselBereich(bloecke: WsBlock[], kopfId: string): [number, number] {
  const a = bloecke.findIndex((b) => b.id === kopfId)
  if (a < 0) return [-1, -1]
  let e = a + 1
  while (e < bloecke.length && !(bloecke[e].type === 'escape' && (bloecke[e] as EscapeBlock).rolle === 'raetsel')) {
    if (bloecke[e].type === 'escape' && (bloecke[e] as EscapeBlock).rolle === 'schloss') return [a, e + 1]
    e++
  }
  return [a, e]
}

/**
 * „Rätsel neu erzeugen" (Umbau 17.12.2026): Die KI liefert NUR dieses Rätsel neu, passend zu Geschichte und Stufe; die
 * App setzt es in die gespeicherte Antwort ein und prüft die GANZE Kette erneut (Bezüge späterer Rätsel auf dieses,
 * Wiederholungen, Stufenregeln). Ersetzt werden nur die Bausteine dieses Rätsels und der Bericht im Einstieg – was die
 * Lehrkraft an anderen Rätseln geändert hat, bleibt.
 */
export async function escapeRaetselNeu(
  ws: Worksheet,
  sheetId: string,
  kopfId: string,
  profile: LearnerProfile,
  ai: AiCall,
  wunsch = ''
): Promise<{ bloecke: WsBlock[]; probleme: string[] }> {
  const sheet = ws.sheets.find((x) => x.id === sheetId)
  if (!sheet) throw new Error('Blatt nicht gefunden.')
  const einstieg = sheet.blocks.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'einstieg')
  const kopf = sheet.blocks.find((b): b is EscapeBlock => b.id === kopfId && b.type === 'escape' && b.rolle === 'raetsel')
  if (!einstieg || !kopf) throw new Error('Rätsel nicht gefunden.')
  const roh = einstieg.roh as Antwort | undefined
  if (!roh?.raetsel?.length) throw new Error('Dieser Escape Room stammt aus einer älteren Fassung – bitte einmal ganz neu erzeugen.')
  const setup = { ...STANDARD_ESCAPE, ...ws.meta.escape }
  const formen = escapeReihenfolge(setup.formen, ws.meta)
  const reihe = sheet.blocks.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel')
  const nr = kopf.kettenNr ?? reihe.indexOf(kopf) + 1
  const form = formen[nr - 1]
  const auftrag = [
    `Thema: „${ws.meta.topic}".`,
    escapeRegeln(ws.meta, setup, formen),
    `Deine bisherige Antwort:\n${JSON.stringify(roh)}`,
    `Erzeuge NUR Rätsel ${nr} (Form ${form}) NEU – mit anderen Aufgaben, anderen Zahlen und anderem Sachkontext, passend zu Geschichte und Stufe. Beachte die Bezüge: Spätere Rätsel, die einen Wert aus Rätsel ${nr} brauchen, müssen weiter funktionieren (gleiche Größe mit demselben Wert behalten oder den Bezug im späteren Rätsel nicht verletzen).`,
    wunsch.trim() ? `Wunsch der Lehrkraft für dieses Rätsel (hat Vorrang): ${wunsch.trim()}` : '',
    'Liefere die VOLLSTÄNDIGE Antwort; Geschichte und alle anderen Rätsel unverändert.'
  ]
    .filter(Boolean)
    .join('\n\n')
  const seed = einstieg.seed ?? 1
  const versuch = async (zusatz = ''): Promise<{ d: Antwort; g: ReturnType<typeof escapeBloecke> }> => {
    const neu = await ai<Antwort>({ system: systemPrompt(ws.meta, profile), user: auftrag + zusatz, schemaName: 'escape_room', schema: escapeSchema(ws.meta) })
    const ersatz = neu.raetsel?.[nr - 1]?.form === form ? neu.raetsel[nr - 1] : neu.raetsel?.find((r) => r.form === form)
    if (!ersatz) throw new Error(`Die KI hat kein Rätsel der Form „${form}" geliefert.`)
    const d: Antwort = { ...roh, raetsel: roh.raetsel!.map((r, i) => (i === nr - 1 ? ersatz : r)) }
    return { d, g: escapeBloecke(ws.meta, setup, d, seed) }
  }
  let { d, g } = await versuch()
  const hier = (p: string[]): string[] => p.filter((x) => x.includes(`Rätsel ${nr}`) || /Bezug|Wiederhol|dieselbe|Stufe/.test(x))
  if (hier(g.probleme).length) {
    const zweiter = await versuch(`\n\nDie App hat beim ersten Entwurf diese Probleme gefunden:\n- ${hier(g.probleme).join('\n- ')}`).catch(() => null)
    if (zweiter && zweiter.g.probleme.length < g.probleme.length) ({ d, g } = zweiter)
  }
  const neuKopf = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === nr)
  if (!neuKopf) throw new Error('Das neue Rätsel ließ sich nicht bauen.')
  const [na, ne] = raetselBereich(g.bloecke, neuKopf.id)
  const [a, e] = raetselBereich(sheet.blocks, kopf.id)
  const neuEinstieg = g.bloecke[0] as EscapeBlock
  // Ablenkerseiten (Suchmodus) ziehen nach: Fehlcode zum neuen Code, Titel der neuen Seite
  const alt = (kopf.code ?? '').toUpperCase()
  const neuCode = (neuKopf.code ?? '').toUpperCase()
  const neuAblenker = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'ablenker' && b.statt === neuCode)
  const echteCodes = new Set(g.bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel').map((b) => (b.code ?? '').toUpperCase()))
  const bloecke = [...sheet.blocks.slice(0, a), ...g.bloecke.slice(na, ne), ...sheet.blocks.slice(e)]
    .map((b): WsBlock => {
      if (b.id === einstieg.id) return { ...einstieg, roh: d, bericht: neuEinstieg.bericht }
      if (b.type !== 'escape' || b.rolle !== 'ablenker') return b
      let x: EscapeBlock = b.title === kopf.title ? { ...b, title: neuKopf.title } : b
      if (alt && x.statt === alt && alt !== neuCode)
        x = neuAblenker
          ? { ...x, code: neuAblenker.code, statt: neuAblenker.statt, text: neuAblenker.text, herleitung: neuAblenker.herleitung }
          : { ...x, code: '' }
      return x
    })
    // ohne Ersatz oder mit einem Code, der jetzt ein echter ist: Ablenkerseite fällt weg
    .filter((b) => !(b.type === 'escape' && b.rolle === 'ablenker' && (!b.code || echteCodes.has(b.code.toUpperCase()))))
  return { bloecke, probleme: g.probleme }
}
