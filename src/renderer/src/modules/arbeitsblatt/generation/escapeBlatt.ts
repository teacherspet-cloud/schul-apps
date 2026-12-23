/**
 * Escape Room erzeugen (17.12.2026) – eigener Weg wie das Diktat: EINE Anfrage für Geschichte und Rätselinhalte; die
 * Mappe (Kette, Codes, Lücken, Buchstaben, Hilfekarten) setzt die App selbst zusammen (didactics/escape.ts) und rechnet
 * alles nach. Was nicht stimmt, geht EINMAL mit den Befunden zurück an die KI; bleibt danach etwas offen, steht es als
 * Hinweis am Rätsel (die Lehrkraft sieht es im Editor). Niveaufassungen gibt es hier nicht – ein Escape Room für alle.
 */
import { generateAiImage, GREEN_SCREEN_PROMPT, imageGenerationAvailable } from '../../../shared/images'
import { reiheZeile } from './reiheKontext'
import { newId } from '../../vokabeltest/model/random'
import { escapeBloecke, escapeRegeln, escapeReihenfolge, escapeSchema, STANDARD_ESCAPE, type EscapeAntwort } from '../didactics/escape'
import {
  escapeLehrkraftSicht,
  escapeProbeBefunde,
  escapeSchuelerSicht,
  fachBefunde,
  fachPruefAnfrage,
  istErarbeitung,
  mitFachBefunden,
  probeAnfrage,
  auszugUmschreibAnfrage,
  befundGewicht,
  probeHinweis,
  probeMischen,
  probeUmnummern,
  type FachAntwort,
  type ProbeAntwort,
  type ProbeErgebnis,
  verfasserWortlautAnfrage,
  verfasserWortlautBefunde,
  verfasserWortTreffer,
  wortBefundeErsetzen,
  wortFamilieDrin,
  type WortlautAntwort
} from '../didactics/escapeProbe'
import { leitjahreAnfrage, leitjahreAus, leitjahreRegel, verfasserNennungen, type LeitjahreAntwort } from '../didactics/escapeGeschichte'
import { s } from '../didactics/escapeBasis'
import { stufeVon } from '../didactics/escapeQualitaet'
import { escapeFachVon, jahresAngaben, type FachRaetselAntwort } from '../didactics/escapeFach'
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import type { LearnerProfile } from '../didactics/profile'
import type { EscapeBericht, EscapeBlock, EscapeSetup, EscapeStufe, Worksheet, WsBlock } from '../model/types'
import type { AiCall } from './generate'
import { systemPrompt } from './prompts'
import { strukturenVorbereiten } from '../didactics/escapeStruktur'

type Antwort = EscapeAntwort & { teacherNote?: string }

export async function escapeBlattErzeugen(ws: Worksheet, profile: LearnerProfile, ai: AiCall, melde?: (t: string) => void, wunsch = ''): Promise<Worksheet> {
  let setup: EscapeSetup = { ...STANDARD_ESCAPE, ...ws.meta.escape }
  let formen = escapeReihenfolge(setup.formen, ws.meta)
  /*
   * Leitjahre (23.12.2026, abgestimmt „blinde KI-Liste"): eine kurze eigene Anfrage OHNE den Raum nennt die Jahre, die
   * Lernende zum Thema kennen – sie gehen als Verbot in den Auftrag, die App prüft die Codes dagegen (escape.ts).
   */
  let leitjahre: { jahr: string; ereignis: string }[] = []
  if (escapeFachVon(ws.meta.subjectId) === 'geschichte') {
    melde?.('Die KI sammelt die bekannten Jahre des Themas …')
    leitjahre = leitjahreAus(await ai<LeitjahreAntwort>(leitjahreAnfrage(ws.meta)).catch(() => null))
  }
  const auftrag = (): string =>
    [
      `Thema: „${ws.meta.topic}".`,
      ws.meta.learningGoals.trim() ? `Lernziele: ${ws.meta.learningGoals.trim()}` : '',
      ws.meta.priorKnowledge.trim() ? `Vorwissen der Lerngruppe: ${ws.meta.priorKnowledge.trim()}` : '',
      reiheZeile(ws.meta),
      escapeRegeln(ws.meta, setup, formen, ws.sources),
      leitjahreRegel(leitjahre),
      wunsch.trim() ? `Änderungswunsch der Lehrkraft (hat Vorrang): ${wunsch.trim()}` : ''
    ]
      .filter(Boolean)
      .join('\n\n')
  melde?.('Die KI entwirft Geschichte und Rätsel …')
  let d = await ai<Antwort>({ system: systemPrompt(ws.meta, profile), user: auftrag(), schemaName: 'escape_room', schema: escapeSchema(ws.meta) })
  // Strukturformeln: Stoffe außerhalb der Liste prüft RDKit vor dem (synchronen) Bauen
  await strukturenVorbereiten(d)
  const seed = Math.floor(Math.random() * 2 ** 31)
  const bauen = (x: Antwort): ReturnType<typeof escapeBloecke> => escapeBloecke(ws.meta, setup, leitjahre.length ? { ...x, leitjahre } : x, seed, ws.sources)
  let gebaut = bauen(d)
  /*
   * Schwere einer Fassung (Probe-Raum Industrialisierung 23.12.2026): Ein Rätsel ohne Code wiegt zehnfach – sonst galt eine
   * Runde, die ein kaputtes Rätsel heilte und dafür einen Hinweis (z. B. zum Steckbrief) brachte, als „nicht besser".
   */
  const schwere = (g: ReturnType<typeof escapeBloecke>): number =>
    g.probleme.length +
    10 * formen.filter((_, i) => !g.bloecke.some((b) => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === i + 1 && b.code)).length
  /** Ein Rätsel einzeln berichtigen (Einzelrunde, Rettungsrunde): die KI liefert die ganze Antwort, übernommen wird nur dieses */
  const einzeln = async (nr: number, befunde: string[], warum: string): Promise<NonNullable<Antwort['raetsel']>[number] | null> => {
    const form = formen[nr - 1]
    const x = await ai<Antwort>({
      system: systemPrompt(ws.meta, profile),
      user: [
        auftrag(),
        `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
        `${warum}\n- ${befunde.join('\n- ')}`,
        `Berichtige NUR Rätsel ${nr}: Ändere genau die genannten Stellen (eindeutig, nicht ratbar, anspruchsvoll genug für Stufe ${stufeVon(
          setup.stufe
        )}) und rechne jede geänderte Angabe nach, auch in Lösung und Bewertung. Bezüge späterer Rätsel auf dieses Rätsel bleiben gültig. Liefere die VOLLSTÄNDIGE Antwort; Geschichte und alle anderen Rätsel unverändert.`
      ].join('\n\n'),
      schemaName: 'escape_room',
      schema: escapeSchema(ws.meta)
    }).catch(() => null)
    if (!x) return null
    await strukturenVorbereiten(x)
    const r = x.raetsel?.[nr - 1]
    return r && r.form === form ? r : null
  }
  /** Nachbessern: die KI liefert die ganze Antwort neu, nur die genannten Stellen berichtigt */
  const nachbessern = async (befunde: string[], warum: string): Promise<Antwort | null> =>
    ai<Antwort>({
      system: systemPrompt(ws.meta, profile),
      user: [
        auftrag(),
        `Deine bisherige Antwort:\n${JSON.stringify(d)}`,
        `${warum}\n- ${befunde.join('\n- ')}`,
        'Liefere die VOLLSTÄNDIGE Antwort noch einmal, mit diesen Stellen berichtigt. Rätsel ohne Befund bleiben unverändert.'
      ].join('\n\n'),
      schemaName: 'escape_room',
      schema: escapeSchema(ws.meta)
    })
      .then(async (x) => (await strukturenVorbereiten(x), x))
      .catch(() => null)
  // Das Programm repariert selbst, was es kann (23.12.2026, abgestimmt): ein Auszug, der seinen Verfasser nennt, wird gezielt
  // umgeschrieben – sonst fiel das ganze Rätsel weg
  {
    const rep = await selbstReparieren(d, ai, melde)
    const repG = rep ? bauen(rep) : null
    if (rep && repG && schwere(repG) < schwere(gebaut)) {
      d = rep
      gebaut = repG
    }
  }
  if (gebaut.probleme.length) {
    melde?.('Die App hat nachgerechnet – die KI bessert einzelne Rätsel nach …')
    const zweite = await nachbessern(gebaut.probleme, 'Die App hat alles nachgerechnet und diese Probleme gefunden:')
    if (zweite) {
      const neu = bauen(zweite)
      // Nur übernehmen, wenn es wirklich besser ist
      if (schwere(neu) < schwere(gebaut)) {
        d = zweite
        gebaut = neu
      }
    }
  }
  /*
   * Schüler-Probelauf (21.12.2026, abgestimmt): eine zweite KI löst den Raum nur mit dem Schülermaterial; das Programm prüft
   * ihre Rückmeldung gegen die Stufe. Bis zu zwei Nachbesserungsrunden für die betroffenen Rätsel; übernommen wird nur, was
   * besser ist (weniger Befunde, nicht mehr Programmprobleme).
   */
  const stufe = stufeVon(setup.stufe)
  const erarbeitung = istErarbeitung(ws.meta)
  const probe = (g: typeof gebaut): Promise<ProbeErgebnis | null> => probeLauf(ws, g.bloecke, stufe, ai)
  // „Wer schrieb was?" (23.12.2026, abgestimmt „Wort gezielt ersetzen"): verräterische Wörter vor dem Probelauf ersetzen –
  // nur die betroffenen Auszüge, höchstens zwei Runden
  if (stufe >= 3)
    for (let runde = 1; runde <= 2; runde++) {
      const neu = await woerterErsetzen(d, gebaut.bloecke, stufe, ai, melde)
      if (!neu) break
      const neuG = bauen(neu)
      if (schwere(neuG) > schwere(gebaut)) break
      d = neu
      gebaut = neuG
    }
  melde?.(
    escapeFachVon(ws.meta.subjectId) === 'chemie'
      ? 'Eine Testgruppe löst den Raum probeweise, eine Fachlehrkraft (KI) prüft ihn fachlich …'
      : 'Eine Testgruppe (KI) löst den Raum probeweise …'
  )
  let ergebnis = await probe(gebaut)
  // Fachfehler (21.12.2026) wiegen schwerer als Stufenbefunde und bekommen notfalls eine dritte, eigene Runde
  const fachfehler = (e: ProbeErgebnis | null): number => (e ? [...e.befunde.values()].flat().filter((b) => b.startsWith('Fachfehler')).length : 0)
  for (let runde = 1; ergebnis && (runde <= 2 || (runde === 3 && fachfehler(ergebnis) > 0)) && (!ergebnis.ok || gebaut.probleme.length); runde++) {
    const nurFach = runde === 3
    const liste = [
      ...(nurFach ? [] : gebaut.probleme),
      ...[...ergebnis.befunde.entries()].flatMap(([nr, l]) => l.filter((b) => !nurFach || b.startsWith('Fachfehler')).map((b) => `Rätsel ${nr}: ${b}`))
    ]
    melde?.(
      nurFach
        ? `Noch ${liste.length} fachliche${liste.length === 1 ? 'r Fehler' : ' Fehler'} – die KI berichtigt sie (Runde 3) …`
        : `Der Probelauf zeigt ${liste.length} Befund${liste.length === 1 ? '' : 'e'} – die KI bessert nach (Runde ${runde} von 2) …`
    )
    const neuD = await nachbessern(
      liste,
      `Eine Testgruppe der Klasse ${
        ws.meta.grade
      } hat den Raum probeweise gelöst; die App hat ihre Rückmeldung gegen die Stufe ${stufe} geprüft. Diese Rätsel erreichen die Stufe noch nicht – berichtige GENAU diese Punkte (anspruchsvoller, eindeutig, nicht ratbar${
        erarbeitung ? ', nur mit Wissen aus Material und Buchseiten' : ''
      }). FACHFEHLER zuerst und vollständig berichtigen – rechne jede geänderte Angabe selbst nach, auch in Lösung, Herleitung, Kette und Bewertung der Aussagen:`
    )
    if (!neuD) break
    const neuG = bauen(neuD)
    if (schwere(neuG) > schwere(gebaut)) continue
    melde?.('Die Testgruppe prüft die nachgebesserte Fassung …')
    const neuE = await probe(neuG)
    const zahl = (e: ProbeErgebnis | null): number => (e ? [...e.befunde.values()].reduce((n, l) => n + l.length, 0) + 10 * fachfehler(e) : Infinity)
    if (neuE && zahl(neuE) + schwere(neuG) < zahl(ergebnis) + schwere(gebaut)) {
      d = neuD
      gebaut = neuG
      ergebnis = neuE
    }
  }
  /*
   * EINZELRUNDE JE RÄTSEL (23.12.2026, abgestimmt): Bleiben nach den großen Runden Befunde, bessert die KI jedes betroffene
   * Rätsel EINZELN nach (die übrigen bleiben unberührt – in den großen Runden verschlechterte sich oft ein anderes Rätsel, und
   * die ganze Fassung fiel durch). Übernommen wird je Rätsel nur, was im neuen Probelauf besser abschneidet.
   */
  if (ergebnis && !ergebnis.ok) {
    const vorher = ergebnis
    const offen = [...vorher.befunde.entries()]
      .filter(([, l]) => l.length)
      .map(([nr]) => nr)
      .slice(0, 4)
    if (offen.length) {
      melde?.(`Noch ${offen.length} Rätsel mit Befund – die KI bessert sie einzeln nach …`)
      const ersatz = await Promise.all(
        offen.map(async (nr) => ({
          nr,
          r: await einzeln(
            nr,
            vorher.befunde.get(nr) ?? [],
            `Eine Testgruppe der Klasse ${ws.meta.grade} hat Rätsel ${nr} (Form ${formen[nr - 1]}) probeweise gelöst; diese Befunde sind noch offen:`
          )
        }))
      )
      const geaendert = new Set(ersatz.filter((e) => e.r).map((e) => e.nr))
      const neuR = (d.raetsel ?? []).map((r, i) => ersatz.find((e) => e.nr === i + 1 && e.r)?.r ?? r)
      const neuG = geaendert.size ? bauen({ ...d, raetsel: neuR }) : null
      if (neuG && schwere(neuG) <= schwere(gebaut)) {
        melde?.('Die Testgruppe prüft alte und nachgebesserte Fassung nebeneinander …')
        // Fairer Vergleich (Probeläufe streuen, 23.12.2026: dasselbe Rätsel bekam 4, dann 7 Befunde): alte und neue Fassung
        // zur selben Zeit probeweise lösen lassen
        const [neuE, altE] = await Promise.all([probe(neuG), probe(gebaut)])
        const basis = altE ?? vorher
        const besser = new Set([...geaendert].filter((nr) => neuE && befundGewicht(neuE, nr) < befundGewicht(basis, nr)))
        if (neuE && besser.size) {
          const mix: Antwort = { ...d, raetsel: (d.raetsel ?? []).map((r, i) => (besser.has(i + 1) ? neuR[i] : r)) }
          const mixG = besser.size === geaendert.size ? neuG : bauen(mix)
          if (schwere(mixG) <= schwere(gebaut)) {
            d = mix
            gebaut = mixG
            ergebnis = probeMischen(basis, neuE, besser)
          }
        }
      }
    }
  }
  // Verräterische Wörter zum Schluss noch einmal (Probe-Raum Revolution 23.12.2026: die großen Runden brachten „Werkstatt"
  // zurück) – danach nur die Wortlaut-Prüfung erneut, ihre Befunde ersetzen die alten
  if (stufe >= 3 && ergebnis && [...ergebnis.befunde.values()].flat().some((b) => b.startsWith('Ratbar über ein Wort'))) {
    const neu = await woerterErsetzen(d, gebaut.bloecke, stufe, ai, melde)
    const neuG = neu ? bauen(neu) : null
    if (neu && neuG && schwere(neuG) <= schwere(gebaut)) {
      const sicht = escapeSchuelerSicht(neuG.bloecke).filter((r) => r.code)
      const anfrage = verfasserWortlautAnfrage(sicht)
      const wort = anfrage ? await ai<WortlautAntwort>(anfrage).catch(() => null) : null
      if (wort) {
        d = neu
        gebaut = neuG
        ergebnis = wortBefundeErsetzen(ergebnis, verfasserWortlautBefunde(wort, sicht, stufe))
      }
    }
  }
  /*
   * RETTUNGSRUNDE (23.12.2026, abgestimmt): Ein Rätsel ohne gültigen Code fällt nicht sofort weg. Erst repariert das Programm
   * selbst, was es kann; dann fordert die KI jedes dieser Rätsel EINZELN neu an, mit genau seinen Befunden – höchstens zweimal.
   * Gerettete Rätsel hat die Testgruppe nicht mehr probeweise gelöst; das steht als Hinweis im Prüfbericht.
   */
  const ohneCodeNr = (): number[] =>
    formen.map((_, i) => i + 1).filter((nr) => !gebaut.bloecke.some((b) => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === nr && b.code))
  const gerettet = new Set<number>()
  for (let versuch = 1; versuch <= 2 && ohneCodeNr().length; versuch++) {
    const ohne = ohneCodeNr()
    melde?.(`${ohne.length === 1 ? 'Ein Rätsel hat' : `${ohne.length} Rätsel haben`} keinen gültigen Code – Rettungsversuch ${versuch} von 2 …`)
    const rep = versuch === 1 ? await selbstReparieren(d, ai, melde) : null
    const basis = rep && schwere(bauen(rep)) < schwere(gebaut) ? rep : d
    const ersatz = await Promise.all(
      ohne.map(async (nr) => {
        const eigene = gebaut.probleme.filter((p) => new RegExp(`^Rätsel ${nr}\\b`).test(p))
        return {
          nr,
          r: await einzeln(
            nr,
            eigene.length ? eigene : ['Das Rätsel ergibt keinen gültigen Code.'],
            `Die App hat Rätsel ${nr} (Form ${formen[nr - 1]}) nachgerechnet; es ergibt keinen gültigen Code, weil:`
          )
        }
      })
    )
    const neuR = (basis.raetsel ?? []).map((r, i) => ersatz.find((e) => e.nr === i + 1 && e.r)?.r ?? r)
    const neuD: Antwort = { ...basis, raetsel: neuR }
    const neuG = bauen(neuD)
    if (schwere(neuG) < schwere(gebaut)) {
      const vorher = new Set(ohne)
      d = neuD
      gebaut = neuG
      for (const nr of vorher) if (!ohneCodeNr().includes(nr)) gerettet.add(nr)
    }
  }
  if (ergebnis && gerettet.size)
    ergebnis = probeHinweis(ergebnis, [...gerettet], 'Erst in der Rettungsrunde gültig geworden – nicht mehr probeweise gelöst, bitte selbst prüfen.')
  // Abgestimmt: Ein Rätsel ohne gültigen Code wird nie ausgeliefert – es fällt weg, die Kette schließt sich ohne es.
  // Mehrere Durchgänge (Probe-Raum Industrialisierung 23.12.2026): Fällt mit einem Rätsel ein Bezug weg, kann ein späteres
  // dadurch seinen Code verlieren – dann prüft die App nach dem Umbau erneut.
  const entfernt: string[] = []
  for (let durchgang = 0; durchgang < 3; durchgang++) {
    const ohneCode = escapeSchuelerSicht(gebaut.bloecke).filter((r) => !r.code)
    const fehlend = formen
      .map((_, i) => i + 1)
      .filter((nr) => !gebaut.bloecke.some((b) => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === nr && b.code))
    if (!(ohneCode.length || fehlend.length) || formen.length - fehlend.length < 2) break
    {
      const bleibt = formen.map((f, i) => ({ f, r: (d.raetsel ?? [])[i], nr: i + 1 })).filter((x) => !fehlend.includes(x.nr) && x.r)
      // Grund dazuschreiben (Probelauf Chemie 21.12.2026: das Labyrinth fiel ohne Angabe weg)
      const grund = (nr: number): string => {
        const g = gebaut.probleme.find((x) => x.startsWith(`Rätsel ${nr} `) || x.startsWith(`Rätsel ${nr},`))
        return g ? ` – ${g.replace(/^Rätsel \d+ \([^)]*\)[,:]?\s*/, '').slice(0, 220)}` : ''
      }
      entfernt.push(...fehlend.map((nr) => `Rätsel ${nr} (${formen[nr - 1]})${grund(nr)}`))
      setup = { ...setup, formen: bleibt.map((x) => x.f) }
      formen = escapeReihenfolge(setup.formen, ws.meta)
      // Bezüge auf die neuen Nummern umschreiben (Probe-Raum Jg. 8, 22.12.2026: nach dem Entfernen zeigten sie auf die alten)
      d = { ...d, raetsel: bezuegeUmnummern(bleibt.map((x) => ({ r: x.r!, nr: x.nr }))) }
      gebaut = bauen(d)
      if (ergebnis) ergebnis = probeUmnummern(ergebnis, new Map(bleibt.map((x, i) => [x.nr, i + 1])))
    }
  }
  // Bleibt danach ein Rätsel ohne Code (zu wenige zum Entfernen), bessert die KI es einmal gezielt nach
  if (schwere(gebaut) >= 10) {
    melde?.('Ein Rätsel hat nach dem Umbau keinen gültigen Code – die KI bessert es nach …')
    const neuD = await nachbessern(
      gebaut.probleme,
      'Ungültige Rätsel wurden entfernt; die übrigen sind neu nummeriert. Diese Probleme bleiben – berichtige sie, ohne auf entfernte Rätsel Bezug zu nehmen:'
    )
    const neuG = neuD ? bauen(neuD) : null
    if (neuD && neuG && schwere(neuG) < schwere(gebaut)) {
      d = neuD
      gebaut = neuG
    }
  }
  // Geschichte (18.12.2026, abgestimmt): Jahreszahlen prüft eine zweite KI-Anfrage; Abweichungen in den Prüfbericht
  if (escapeFachVon(ws.meta.subjectId) === 'geschichte') {
    melde?.('Eine zweite KI-Anfrage prüft die Jahreszahlen …')
    const jahre = await jahreszahlenPruefen(d, ws, profile, ai).catch(() => null)
    const ein = gebaut.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'einstieg')
    if (jahre && ein?.bericht) ein.bericht = { ...ein.bericht, pruefungen: [...ein.bericht.pruefungen, jahre] }
  }
  // Szenenbild zur Geschichte (abgestimmt 17.12.2026: automatisch, abschaltbar): freigestellt, damit der Text es umfließt.
  // Nur Bild-KI für die Szene – nie für mathematische Darstellungen (die zeichnet die App selbst).
  const einstieg = gebaut.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'einstieg')
  if (einstieg) {
    einstieg.roh = leitjahre.length ? { ...d, leitjahre } : d
    einstieg.seed = seed
    if (einstieg.bericht) einstieg.bericht = { ...einstieg.bericht, pruefungen: probeZeilen(einstieg.bericht.pruefungen, ergebnis, stufe, entfernt) }
  }
  // Offene Befunde des Probelaufs als Warnung am Rätsel (die Lehrkraft sieht sie im Editor)
  if (ergebnis)
    for (const b of gebaut.bloecke)
      if (b.type === 'escape' && b.rolle === 'raetsel' && ergebnis.befunde.get(b.kettenNr ?? 0)?.length)
        b.warnings = [...(b.warnings ?? []), ...ergebnis.befunde.get(b.kettenNr ?? 0)!.map((x) => `[Probelauf] ${x}`)]
  if (einstieg && setup.bild !== false && einstieg.text && (await imageGenerationAvailable())) {
    melde?.('Die Bild-KI zeichnet die Szene zur Geschichte …')
    const bild = await escapeSzene(einstieg.title, einstieg.text).catch(() => null)
    if (bild) einstieg.bild = bild
  }
  const rest = [
    gebaut.probleme.length ? `Offen nach dem Nachrechnen: ${gebaut.probleme.join(' ')}` : '',
    ergebnis && !ergebnis.ok ? 'Der Schüler-Probelauf hat noch Befunde (siehe Prüfbericht).' : '',
    entfernt.length ? `Ohne gültigen Code entfernt: ${entfernt.join(', ')}.` : ''
  ]
    .filter(Boolean)
    .join(' ')
  return {
    ...ws,
    meta: {
      ...ws.meta,
      escape: setup,
      title: ws.meta.title || gebaut.titel || `Escape Room: ${ws.meta.topic}`,
      teacherNote: `${(d.teacherNote ?? '').trim()}${rest ? ` ${rest}` : ''}`.trim() || ws.meta.teacherNote
    },
    sheets: [{ id: newId(), label: 'Escape Room', blocks: gebaut.bloecke }]
  }
}

/**
 * Schüler-Probelauf über einen gebauten Raum (21.12.2026): Testgruppe, bei Chemie eine Fachlehrkraft, ab Stufe 3 die
 * Wortlaut-Prüfung für „Wer schrieb was?". Auch für „Mit diesen Befunden nachbessern" im Editor.
 */
export async function probeLauf(ws: Worksheet, bloecke: WsBlock[], stufe: EscapeStufe, ai: AiCall): Promise<ProbeErgebnis | null> {
  const sicht = escapeSchuelerSicht(bloecke).filter((r) => r.code)
  if (!sicht.length) return null
  const bezug = bezugRaetsel(bloecke)
  const erarbeitung = istErarbeitung(ws.meta)
  // Chemie (21.12.2026): parallel prüft eine Fachlehrkraft (zweite KI) den Raum MIT Lösungen – für jedes Thema
  const chemie = escapeFachVon(ws.meta.subjectId) === 'chemie'
  // „Wer schrieb was?" (22.12.2026): eine zweite KI ordnet nur nach dem Wortlaut zu – gelingt es, verrät ein Wort zu viel
  const wortlaut = stufe >= 3 ? verfasserWortlautAnfrage(sicht) : null
  const [antwort, fach, wort] = await Promise.all([
    ai<ProbeAntwort>(probeAnfrage(ws.meta, sicht, ws.sources, bezug)).catch(() => null),
    chemie
      ? ai<FachAntwort>(
          fachPruefAnfrage(
            ws.meta,
            escapeLehrkraftSicht(bloecke).filter((r) => r.text)
          )
        ).catch(() => null)
      : Promise.resolve(null),
    wortlaut ? ai<WortlautAntwort>(wortlaut).catch(() => null) : Promise.resolve(null)
  ])
  if (!antwort) return null
  const e = mitFachBefunden(escapeProbeBefunde(antwort, sicht, stufe, erarbeitung, bezug), verfasserWortlautBefunde(wort, sicht, stufe))
  return chemie ? mitFachBefunden(e, fachBefunde(fach, escapeLehrkraftSicht(bloecke))) : e
}

/**
 * „Wer schrieb was?" – verräterische Wörter gezielt ersetzen (23.12.2026, abgestimmt): Die Wortlaut-KI nennt das Wort,
 * eine kleine Anfrage schreibt NUR diesen Auszug um; die App prüft, dass das Wort samt Wortfamilie fehlt. null, wenn
 * nichts zu ersetzen war oder nichts gelang.
 */
async function woerterErsetzen(d: Antwort, bloecke: WsBlock[], stufe: EscapeStufe, ai: AiCall, melde?: (t: string) => void): Promise<Antwort | null> {
  const sicht = escapeSchuelerSicht(bloecke).filter((r) => r.code)
  const anfrage = verfasserWortlautAnfrage(sicht)
  if (!anfrage) return null
  const treffer = verfasserWortTreffer(await ai<WortlautAntwort>(anfrage).catch(() => null), sicht, stufe)
  if (!treffer.length) return null
  melde?.(
    `${treffer.length === 1 ? 'Ein Auszug verrät' : `${treffer.length} Auszüge verraten`} den Verfasser über ein einzelnes Wort – die KI schreibt ${
      treffer.length === 1 ? 'ihn' : 'sie'
    } gezielt um …`
  )
  return auszuegeUmschreiben(d, treffer, ai)
}

/**
 * Das Programm repariert selbst (23.12.2026, abgestimmt): Auszüge, die ihren Verfasser beim Namen nennen („Als Schuhmacher
 * …"), werden gezielt umgeschrieben statt das Rätsel zu verwerfen. null, wenn nichts zu reparieren war oder nichts gelang.
 */
async function selbstReparieren(d: Antwort, ai: AiCall, melde?: (t: string) => void): Promise<Antwort | null> {
  const treffer = (d.raetsel ?? []).flatMap((r, i) =>
    s(r.form) === 'verfasser' ? verfasserNennungen(r as FachRaetselAntwort).map((n) => ({ nr: i + 1, auszug: n.auszug, wort: n.wort })) : []
  )
  if (!treffer.length) return null
  melde?.(`${treffer.length === 1 ? 'Ein Auszug nennt' : `${treffer.length} Auszüge nennen`} den eigenen Verfasser – die KI schreibt gezielt um …`)
  return auszuegeUmschreiben(d, treffer, ai)
}

/** Auszüge gezielt umschreiben, das Wort samt Wortfamilie verboten (Wortlaut-Treffer und Selbstnennungen) */
async function auszuegeUmschreiben(d: Antwort, treffer: { nr: number; auszug: number; wort: string }[], ai: AiCall): Promise<Antwort | null> {
  const raetsel = structuredClone(d.raetsel ?? []) as FachRaetselAntwort[]
  let geaendert = false
  await Promise.all(
    treffer.map(async (t) => {
      const r = raetsel[t.nr - 1]
      if (!r || s(r.form) !== 'verfasser') return
      const a = (r.auszuege ?? []).filter((x) => s(x.text) && s(x.verfasser))[t.auszug]
      if (!a || !t.wort) return
      const andere = [...(r.auszuege ?? []).map((x) => s(x.verfasser)), ...(r.ablenkerVerfasser ?? []).map(s)].filter((v) => v && v !== s(a.verfasser))
      for (let versuch = 0; versuch < 2; versuch++) {
        const neu = await ai<{ text?: string }>(
          auszugUmschreibAnfrage({ text: s(a.text), verfasser: s(a.verfasser), merkmal: s(a.merkmal), merkmal2: s(a.merkmal2), wort: t.wort, andere })
        ).catch(() => null)
        const text = s(neu?.text)
        if (text && text.split(/\s+/).length >= 12 && !wortFamilieDrin(text, t.wort)) {
          a.text = text
          geaendert = true
          return
        }
      }
    })
  )
  return geaendert ? { ...d, raetsel: raetsel as Antwort['raetsel'] } : null
}

/** Rätsel, die laut Bericht einen Wert aus einem früheren brauchen (für die Frage „bezugNoetig" im Probelauf) */
function bezugRaetsel(bloecke: WsBlock[]): number[] {
  return bloecke
    .filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel' && Boolean(b.bezuege?.length))
    .map((b) => b.kettenNr ?? 0)
    .filter(Boolean)
}

/** Prüfbericht: Probelauf statt „bitte beim Durchsehen prüfen"; entfernte Rätsel als harte Zeile */
export function probeZeilen(
  pruefungen: EscapeBericht['pruefungen'],
  ergebnis: ProbeErgebnis | null,
  stufe: EscapeStufe,
  entfernt: string[] = []
): EscapeBericht['pruefungen'] {
  const ohneStufe = ergebnis ? pruefungen.filter((p) => !(p.art === 'heuristisch' && /^Stufe \d/.test(p.name))) : pruefungen
  return [
    ...ohneStufe,
    ergebnis
      ? { name: `Schüler-Probelauf · Stufe ${stufe}`, ok: ergebnis.ok, art: 'probe' as const, text: ergebnis.text }
      : {
          name: 'Schüler-Probelauf',
          ok: false,
          art: 'probe' as const,
          text: 'Der Probelauf war nicht möglich (keine Antwort der KI). Bitte die Rätsel selbst auf Stufe und Eindeutigkeit prüfen.'
        },
    ...(entfernt.length
      ? [
          {
            name: 'Rätsel ohne gültigen Code',
            ok: false,
            art: 'hart' as const,
            text: `Entfernt, weil auch nach dem Nachbessern kein gültiger Code entstand: ${entfernt.join(', ')}.`
          }
        ]
      : [])
  ]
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
  wunsch = '',
  /** „berichtigen" (23.12.2026): Knopf „Mit diesen Befunden nachbessern" – nur die Befunde beheben, danach Probelauf */
  modus: 'neu' | 'berichtigen' = 'neu'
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
  const stufe = stufeVon(setup.stufe)
  const berichtigen = modus === 'berichtigen'
  const auftrag = [
    `Thema: „${ws.meta.topic}".`,
    escapeRegeln(ws.meta, setup, formen, ws.sources),
    leitjahreRegel(leitjahreAus({ jahre: roh.leitjahre })),
    `Deine bisherige Antwort:\n${JSON.stringify(roh)}`,
    berichtigen
      ? `Berichtige NUR Rätsel ${nr} (Form ${form}): Eine Testgruppe hat es probeweise gelöst und diese Befunde gemeldet:\n- ${wunsch
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean)
          .join(
            '\n- '
          )}\nÄndere genau diese Stellen (eindeutig, nicht ratbar, anspruchsvoll genug für Stufe ${stufe}) und rechne jede geänderte Angabe nach, auch in Lösung und Bewertung. Aufgabe und Sachkontext bleiben, soweit die Befunde es zulassen. Bezüge späterer Rätsel auf dieses Rätsel bleiben gültig.`
      : `Erzeuge NUR Rätsel ${nr} (Form ${form}) NEU – mit anderen Aufgaben, anderen Zahlen und anderem Sachkontext, passend zu Geschichte und Stufe. Beachte die Bezüge: Spätere Rätsel, die einen Wert aus Rätsel ${nr} brauchen, müssen weiter funktionieren (gleiche Größe mit demselben Wert behalten oder den Bezug im späteren Rätsel nicht verletzen).`,
    !berichtigen && wunsch.trim() ? `Wunsch der Lehrkraft für dieses Rätsel (hat Vorrang): ${wunsch.trim()}` : '',
    'Liefere die VOLLSTÄNDIGE Antwort; Geschichte und alle anderen Rätsel unverändert.'
  ]
    .filter(Boolean)
    .join('\n\n')
  const seed = einstieg.seed ?? 1
  const versuch = async (zusatz = ''): Promise<{ d: Antwort; g: ReturnType<typeof escapeBloecke> }> => {
    const neu = await ai<Antwort>({ system: systemPrompt(ws.meta, profile), user: auftrag + zusatz, schemaName: 'escape_room', schema: escapeSchema(ws.meta) })
    await strukturenVorbereiten(neu)
    const ersatz = neu.raetsel?.[nr - 1]?.form === form ? neu.raetsel[nr - 1] : neu.raetsel?.find((r) => r.form === form)
    if (!ersatz) throw new Error(`Die KI hat kein Rätsel der Form „${form}" geliefert.`)
    const d: Antwort = { ...roh, raetsel: roh.raetsel!.map((r, i) => (i === nr - 1 ? ersatz : r)) }
    return { d, g: escapeBloecke(ws.meta, setup, d, seed, ws.sources) }
  }
  let { d, g } = await versuch()
  const hier = (p: string[]): string[] => p.filter((x) => x.includes(`Rätsel ${nr}`) || /Bezug|Wiederhol|dieselbe|Stufe/.test(x))
  if (hier(g.probleme).length) {
    const zweiter = await versuch(`\n\nDie App hat beim ersten Entwurf diese Probleme gefunden:\n- ${hier(g.probleme).join('\n- ')}`).catch(() => null)
    if (zweiter && zweiter.g.probleme.length < g.probleme.length) ({ d, g } = zweiter)
  }
  const neuKopf = g.bloecke.find((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel' && b.kettenNr === nr)
  if (!neuKopf) throw new Error('Das neue Rätsel ließ sich nicht bauen.')
  /*
   * „Mit diesen Befunden nachbessern" (23.12.2026, abgestimmt): Die Testgruppe löst den Raum erneut; übernommen wird nur,
   * wenn dieses Rätsel weniger Befunde hat als vorher. Die neuen Befunde stehen danach am Rätsel.
   */
  if (berichtigen) {
    // Fairer Vergleich: alte und neue Fassung zur selben Zeit probeweise lösen lassen (Probeläufe streuen)
    const [e, alt] = await Promise.all([probeLauf(ws, g.bloecke, stufe, ai), probeLauf(ws, sheet.blocks, stufe, ai)])
    if (!e) throw new Error('Der Probelauf zur Nachbesserung kam nicht zustande – das Rätsel bleibt, wie es ist.')
    const vorher = alt
      ? befundGewicht(alt, nr)
      : (kopf.warnings ?? []).filter((w) => w.startsWith('[Probelauf]')).reduce((n, w) => n + (w.startsWith('[Probelauf] Fachfehler') ? 10 : 1), 0)
    const nachher = befundGewicht(e, nr)
    if (vorher && nachher >= vorher)
      throw new Error(
        `Die Nachbesserung war nicht besser (vorher ${vorher}, nachher ${nachher} Befund${nachher === 1 ? '' : 'e'}) – das Rätsel bleibt, wie es ist.`
      )
    neuKopf.warnings = [...(neuKopf.warnings ?? []).filter((w) => !w.startsWith('[Probelauf]')), ...(e.befunde.get(nr) ?? []).map((x) => `[Probelauf] ${x}`)]
  }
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

/**
 * Fallen Rätsel weg, rücken die übrigen auf (rein): Bezüge (bezugVon im Fach, bezug an Rechenaufgaben) zeigen danach auf
 * die neue Nummer; ein Bezug auf ein entferntes Rätsel fällt weg, samt Wert und Hinweis.
 */
export function bezuegeUmnummern<T>(liste: { r: T; nr: number }[]): T[] {
  const neu = new Map(liste.map((x, i) => [x.nr, i + 1]))
  const um = (v: unknown, hier: number): { wert: string; weg: boolean } => {
    const alt = Number(String(v ?? '').trim())
    if (!String(v ?? '').trim() || !Number.isFinite(alt)) return { wert: String(v ?? ''), weg: false }
    const n = neu.get(alt)
    return n && n < hier ? { wert: String(n), weg: false } : { wert: '', weg: true }
  }
  const tief = (o: unknown, hier: number): unknown => {
    if (Array.isArray(o)) return o.map((x) => tief(x, hier))
    if (!o || typeof o !== 'object') return o
    const aus: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) aus[k] = k === 'bezug' ? um(v, hier).wert : tief(v, hier)
    return aus
  }
  return liste.map((x, i) => {
    const r = tief(x.r, i + 1) as Record<string, unknown>
    if ('bezugVon' in r) {
      const b = um(r.bezugVon, i + 1)
      r.bezugVon = b.wert
      if (b.weg) {
        r.bezugWert = ''
        r.bezugHinweis = ''
      }
    }
    return r as T
  })
}
