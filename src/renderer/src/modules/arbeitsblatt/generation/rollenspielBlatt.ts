/**
 * Rollenspiel erzeugen (18.12.2026) – eigener Weg wie Diktat und Escape Room: EINE Anfrage für Vorprüfung, Szenario,
 * Rollen und Streitfragen; Ablauf, Bögen, Auswertung und Prüfbericht setzt die App (didactics/rollenspiel.ts). Was die
 * Prüfung beanstandet (Sperre, fehlende Belege, Anachronismen), geht EINMAL zurück an die KI. Danach prüft eine zweite,
 * unabhängige KI-Anfrage Ämter, Lebensdaten, Zahlen und den Ausgang – Anlass: In der Vorlage der Lehrkraft war
 * Clemenceau „Außenminister" und Hymans „Präsident der Konferenz". Abweichungen stehen im Prüfbericht.
 */
import { newId } from '../../vokabeltest/model/random'
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { faktenAngaben, ROLLENSPIEL_SCHEMA, rollenspielBloecke, rollenspielRegeln, setupVon, type Pruefung, type RollenAntwort } from '../didactics/rollenspiel'
import { englischBloecke, englischRegeln, mitLektuere, rollenAussagen, ROLLENSPIEL_EN_SCHEMA, type EnAntwort } from '../didactics/rollenspielEnglisch'
import { treuePruefen, type TreueErgebnis } from './lektuereRecherche'
import type { LearnerProfile } from '../didactics/profile'
import type { TableBlock, Worksheet } from '../model/types'
import type { AiCall } from './generate'
import { systemPrompt } from './prompts'

export async function rollenspielBlattErzeugen(
  ws: Worksheet,
  profile: LearnerProfile,
  ai: AiCall,
  melde?: (t: string) => void,
  wunsch = ''
): Promise<Worksheet> {
  const setup = setupVon(ws.meta)
  const auftrag = [
    `Thema: „${ws.meta.topic}".`,
    ws.meta.learningGoals.trim() ? `Lernziele: ${ws.meta.learningGoals.trim()}` : '',
    ws.meta.priorKnowledge.trim() ? `Vorwissen der Lerngruppe: ${ws.meta.priorKnowledge.trim()}` : '',
    rollenspielRegeln(ws.meta, setup),
    wunsch.trim() ? `Änderungswunsch der Lehrkraft (hat Vorrang, die Sperre gilt trotzdem): ${wunsch.trim()}` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
  melde?.('Die KI prüft das Thema und entwirft Szenario und Rollen …')
  let d = await ai<RollenAntwort>({ system: systemPrompt(ws.meta, profile), user: auftrag, schemaName: 'rollenspiel', schema: ROLLENSPIEL_SCHEMA })
  let gebaut = rollenspielBloecke(ws.meta, setup, d)
  if (gebaut.probleme.length) {
    melde?.('Die App hat Rollen und Belege geprüft – die KI bessert nach …')
    const zweite = await ai<RollenAntwort>({
      system: systemPrompt(ws.meta, profile),
      user: [
        auftrag,
        `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
        `Die App hat diese Probleme gefunden:\n- ${gebaut.probleme.join('\n- ')}`,
        'Liefere die VOLLSTÄNDIGE Antwort noch einmal, mit diesen Stellen berichtigt. Gesperrte Rollen ersetzt du durch Zeitgenossen mit Handlungsspielraum, Beobachtende oder Nachgeborene. Was schon stimmt, bleibt unverändert.'
      ].join('\n\n'),
      schemaName: 'rollenspiel',
      schema: ROLLENSPIEL_SCHEMA
    }).catch(() => null)
    if (zweite) {
      const neu = rollenspielBloecke(ws.meta, setup, zweite)
      if (neu.probleme.length < gebaut.probleme.length) {
        d = zweite
        gebaut = neu
      }
    }
  }
  // Gesperrte Rollen bleiben nie stehen – auch nicht nach der Nachbesserung
  if (gebaut.probleme.some((p) => /gesperrt|nicht zulässig/.test(p))) {
    const ohne = { ...d, rollen: (d.rollen ?? []).filter((x) => !gebaut.probleme.some((p) => p.includes(`„${(x.name ?? '').trim()}"`))) }
    const neu = rollenspielBloecke(ws.meta, setup, ohne)
    neu.pruefungen.push({ name: 'Gesperrte Rollen entfernt', ok: false, text: gebaut.probleme.filter((p) => /gesperrt|nicht zulässig/.test(p)).join(' ') })
    d = ohne
    gebaut = {
      ...neu,
      bloecke: neu.bloecke.map((b) => (b.type === 'table' && b.title === 'Prüfbericht für die Lehrkraft' ? berichtZeilen(b, neu.pruefungen) : b))
    }
  }

  // Zweite Prüfung: Ämter, Lebensdaten, Zahlen, Ausgang
  if (d.vorpruefung?.geeignet !== false) {
    melde?.('Eine zweite KI-Anfrage prüft Ämter, Lebensdaten und Zahlen …')
    const probe = await faktenPruefen(d, ws, profile, ai).catch(() => null)
    const bericht = gebaut.bloecke.find((b): b is TableBlock => b.type === 'table' && b.title === 'Prüfbericht für die Lehrkraft')
    if (probe && bericht) bericht.rows.push([probe.name, probe.ok ? 'in Ordnung' : 'bitte prüfen', probe.text])
  }
  const rest = gebaut.probleme.length ? ` Offen nach der Prüfung: ${gebaut.probleme.join(' ')}` : ''
  return {
    ...ws,
    meta: {
      ...ws.meta,
      title: ws.meta.title || gebaut.titel,
      teacherNote: `${(d.teacherNote ?? '').trim()}${rest}`.trim() || ws.meta.teacherNote
    },
    sheets: [{ id: newId(), label: 'Rollenspiel', blocks: gebaut.bloecke }]
  }
}

function berichtZeilen(b: TableBlock, pruefungen: Pruefung[]): TableBlock {
  return { ...b, rows: pruefungen.map((p) => [p.name, p.ok ? 'in Ordnung' : 'bitte prüfen', p.text]) }
}

const FAKTEN_SCHEMA = obj({
  pruefungen: arr(obj({ angabe: str(), urteil: enumOf(['stimmt', 'falsch', 'unsicher']), richtig: str('bei falsch: die richtige Angabe, sonst leer') }))
})

/** Zweite, unabhängige Prüfung der Fakten (ohne die Rollentexte) */
export async function faktenPruefen(d: RollenAntwort, ws: Worksheet, profile: LearnerProfile, ai: AiCall): Promise<Pruefung | null> {
  const angaben = faktenAngaben(d)
  if (!angaben.length) return null
  const r = await ai<{ pruefungen?: { angabe?: string; urteil?: string; richtig?: string }[] }>({
    system: systemPrompt(ws.meta, profile),
    user: `Prüfe als Geschichtslehrkraft jede Angabe einzeln nach gesichertem Fachwissen – besonders Ämter zum genannten Zeitpunkt, Lebensdaten, Zahlen und Ergebnisse. Urteil: „stimmt", „falsch" (dann richtig = die richtige Angabe) oder „unsicher" (umstritten, je nach Quelle verschieden, nicht eindeutig). Angaben:\n${angaben
      .map((a, i) => `${i + 1}. ${a}`)
      .join('\n')}`,
    schemaName: 'rollenspiel_fakten',
    schema: FAKTEN_SCHEMA
  })
  const auffaellig = (r.pruefungen ?? []).filter((p) => p.urteil && p.urteil !== 'stimmt')
  return {
    name: 'Fakten zweitgeprüft',
    ok: !auffaellig.length,
    text: auffaellig.length
      ? `Bitte prüfen: ${auffaellig
          .map((p) => `${p.angabe ?? ''} – ${p.urteil === 'falsch' ? `laut zweiter Prüfung: ${p.richtig || 'anders'}` : 'unsicher'}`)
          .join('; ')}.`
      : `${angaben.length} Angaben (Ämter, Lebensdaten, Zahlen, Ausgang) in einer zweiten, unabhängigen KI-Anfrage bestätigt.`
  }
}

/**
 * Rollenspiel Englisch (Etappe 3, 18.12.2026): eine Anfrage, Mappe vom Programm, was die Prüfung beanstandet
 * (Rollenzahl, Ziele, Stufen der Redemittel, Deutsch im Spieltext) geht EINMAL zurück an die KI.
 */
export async function rollenspielEnglischErzeugen(
  ws: Worksheet,
  profile: LearnerProfile,
  ai: AiCall,
  melde?: (t: string) => void,
  wunsch = ''
): Promise<Worksheet> {
  const setup = ws.meta.rollenspiel ?? { format: 'dialog' as const }
  const auftrag = [
    ws.meta.learningGoals.trim() ? `Lernziele: ${ws.meta.learningGoals.trim()}` : '',
    ws.meta.priorKnowledge.trim() ? `Vorwissen der Lerngruppe: ${ws.meta.priorKnowledge.trim()}` : '',
    englischRegeln(ws.meta, setup),
    wunsch.trim() ? `Änderungswunsch der Lehrkraft (hat Vorrang): ${wunsch.trim()}` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
  melde?.('Die KI entwirft Situation, Rollenkerne und Redemittel …')
  let d = await ai<EnAntwort>({ system: systemPrompt(ws.meta, profile), user: auftrag, schemaName: 'rollenspiel_en', schema: ROLLENSPIEL_EN_SCHEMA })
  let gebaut = englischBloecke(ws.meta, setup, d)
  if (gebaut.probleme.length) {
    melde?.('Die App hat Rollen, Redemittel und Sprache geprüft – die KI bessert nach …')
    const zweite = await ai<EnAntwort>({
      system: systemPrompt(ws.meta, profile),
      user: [
        auftrag,
        `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
        `Die App hat diese Probleme gefunden:\n- ${gebaut.probleme.join('\n- ')}`,
        'Liefere die VOLLSTÄNDIGE Antwort noch einmal, mit diesen Stellen berichtigt. Was schon stimmt, bleibt unverändert.'
      ].join('\n\n'),
      schemaName: 'rollenspiel_en',
      schema: ROLLENSPIEL_EN_SCHEMA
    }).catch(() => null)
    if (zweite) {
      const neu = englischBloecke(ws.meta, setup, zweite)
      if (neu.probleme.length < gebaut.probleme.length) {
        d = zweite
        gebaut = neu
      }
    }
  }
  // Lektüre: zweite KI-Anfrage prüft jede Aussage gegen den bestätigten Steckbrief; Verstöße gehen EINMAL zurück
  const lekt = mitLektuere(ws.meta) ? setup.lektuere : undefined
  let treue: TreueErgebnis | null = null
  if (lekt?.steckbrief) {
    melde?.('Eine zweite KI-Anfrage prüft die Figuren gegen den Steckbrief …')
    treue = await treuePruefen(lekt, rollenAussagen(d), ai).catch(() => null)
    if (treue?.verstoesse.length) {
      melde?.('Nicht lektüregetreu – die KI bessert nach …')
      const dritte = await ai<EnAntwort>({
        system: systemPrompt(ws.meta, profile),
        user: [
          auftrag,
          `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
          `Diese Stellen sind NICHT lektüregetreu:\n- ${treue.verstoesse.join('\n- ')}`,
          'Liefere die VOLLSTÄNDIGE Antwort noch einmal; ändere diese Stellen so, dass sie dem Steckbrief entsprechen und nichts nach der Stelle voraussetzen. Was schon stimmt, bleibt.'
        ].join('\n\n'),
        schemaName: 'rollenspiel_en',
        schema: ROLLENSPIEL_EN_SCHEMA
      }).catch(() => null)
      if (dritte) {
        const neu = englischBloecke(ws.meta, setup, dritte)
        const neuTreue = await treuePruefen(lekt, rollenAussagen(dritte), ai).catch(() => null)
        if (neuTreue && neuTreue.verstoesse.length < treue.verstoesse.length && neu.probleme.length <= gebaut.probleme.length) {
          d = dritte
          gebaut = neu
          treue = neuTreue
        }
      }
    }
    const bericht = gebaut.bloecke.find((b): b is TableBlock => b.type === 'table' && b.title === 'Prüfbericht für die Lehrkraft')
    if (bericht)
      bericht.rows.push(
        treue
          ? [
              'Lektüretreue (zweite Prüfung)',
              treue.verstoesse.length ? 'bitte prüfen' : 'in Ordnung',
              `${Object.entries(treue.zaehlung)
                .map(
                  ([k, v]) =>
                    `${v} ${
                      {
                        belegt: 'belegt',
                        erschlossen: 'erschlossen',
                        erfunden_passend: 'passend erfunden',
                        widerspricht: 'widersprechen',
                        spaeter: 'greifen vor'
                      }[k] ?? k
                    }`
                )
                .join(', ')}.${treue.verstoesse.length ? ` ${treue.verstoesse.join(' ')}` : ''}`
            ]
          : ['Lektüretreue (zweite Prüfung)', 'bitte prüfen', 'Die zweite Prüfung kam nicht zustande – Rollenkarten bitte mit dem Steckbrief abgleichen.']
      )
  }
  const rest = gebaut.probleme.length ? ` Offen nach der Prüfung: ${gebaut.probleme.join(' ')}` : ''
  return {
    ...ws,
    meta: { ...ws.meta, title: ws.meta.title || gebaut.titel, teacherNote: `${(d.teacherNote ?? '').trim()}${rest}`.trim() || ws.meta.teacherNote },
    sheets: [{ id: newId(), label: 'Rollenspiel', blocks: gebaut.bloecke }]
  }
}
