/**
 * Schüler-Probelauf (21.12.2026, abgestimmt mit der Lehrkraft nach zwei Praxisrückmeldungen: Mathe-Raum „insgesamt etwas zu
 * einfach", Lösungswörter erratbar; Geschichts-Raum mit Vorwissen außerhalb des Schulbuchs, obwohl „Erarbeitung" gewählt war).
 *
 * Die Stufe stand bisher nur im KI-Auftrag; ob die Rätsel sie erreichen, hieß im Prüfbericht „bitte beim Durchsehen prüfen".
 * Jetzt löst eine zweite KI den fertigen Raum wie eine Gruppe der Klasse – NUR mit dem, was die Lernenden sehen (Blatt ohne
 * Lösungen, Codes und Hilfekarten; dazu die Buchseiten, wenn welche hinterlegt sind). Sie meldet je Rätsel ihren Code, die
 * nötigen Denkschritte, Abkürzungen zum Raten, Mehrdeutigkeiten, fehlendes Vorwissen und offensichtliche Ablenker. Das PROGRAMM
 * wertet das gegen feste Regeln der Stufe aus (escapeProbeBefunde) – die KI urteilt nicht selbst über „Stufe erreicht".
 *
 * Abgestimmt: bis zu zwei Nachbesserungsrunden nur für die betroffenen Rätsel (generation/escapeBlatt.ts); was danach offen
 * bleibt, steht rot im Prüfbericht und als Warnung am Rätsel.
 */
import { strukturText } from '@shared/chemie/struktur'
import { projektionText } from '@shared/chemie/projektionen'
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import type { EscapeBlock, EscapeStufe, SourceMaterial, TaskBlock, WorksheetMeta, WsBlock } from '../model/types'
import { formelKlartext, s } from './escapeBasis'

/** Ein Rätsel, wie es die Lernenden vor sich haben */
export interface ProbeRaetsel {
  nr: number
  titel: string
  form: string
  code: string
  /** Alles Sichtbare als Text, ohne Lösungen */
  sicht: string
}

const ohneFett = (t: string): string => s(t).replace(/\*\*/g, '')
const ohneLuecken = (t: string): string => s(t).replace(/\[\[[^\]]*\]\]/g, '_____')

/** Antwortbereich einer Aufgabe ohne Lösung */
function antwortSicht(a: TaskBlock['answer']): string[] {
  switch (a.kind) {
    case 'ordering': {
      const folge = a.displayOrder?.length === a.items.length ? a.displayOrder : a.items.map((_, i) => i)
      return ['Karten (in dieser Reihenfolge ausgeteilt):', ...folge.map((i) => `- ${ohneFett(a.items[i] ?? '')}`)]
    }
    case 'gapText':
      return a.gapText ? [ohneLuecken(a.gapText)] : []
    case 'tableFill':
      return [`| ${a.headers.join(' | ')} |`, ...a.rows.map((r) => `| ${r.map((z) => z || '____').join(' | ')} |`)]
    case 'matching':
      return [`Links: ${a.left.join(' · ')}`, `Rechts: ${a.right.join(' · ')}`]
    case 'multipleChoice':
      return a.options.map((o) => `( ) ${o}`)
    case 'trueFalse':
      return a.statements.map((x) => `- ${typeof x === 'string' ? x : s((x as { text?: string }).text)}`)
    default:
      return []
  }
}

/** Gezeichnetes Material ohne Lösung (Kettenfolge, Löcher, Zuordnungen und Farben fehlen) */
function materialSicht(b: EscapeBlock): string[] {
  const m = b.material
  if (!m) return []
  switch (m.art) {
    case 'domino':
      return [
        'Dominokarten [links | rechts] (Ziffer der Karte in Klammern):',
        ...m.karten.map((k) => `- [${k.links} | ${k.rechts}]${k.buchstabe ? ` (${k.buchstabe})` : ''}`)
      ]
    case 'labyrinth': {
      const t = m.tueren ?? { wahr: 'wahr', falsch: 'falsch' }
      const felder = [...m.stationen, ...(m.taeusch ?? [])].sort((a, b) => s(a.feld).localeCompare(s(b.feld)))
      return [
        m.ausgaenge?.length
          ? `Labyrinth: Start im Feld ${m.stationen[0]?.feld ?? '?'}. Ausgänge: ${m.ausgaenge.map((a) => a.feld).join(', ')} – jeder mit der Prüfzahl ${
              m.pruefzahl
            }; nur einer ist echt.`
          : `Labyrinth: Start im Feld ${m.stationen[0]?.feld ?? '?'}, Ziel ist das Feld ${m.ziel ?? '?'}.`,
        ...felder.map(
          (st) =>
            `- Feld ${st.feld}: „${st.aussage}" – Tür „${t.wahr}" (Zeichen ${st.wahr}) → Feld ${st.zielWahr}; Tür „${t.falsch}" (Zeichen ${st.falsch}) → Feld ${st.zielFalsch}`
        ),
        ...(m.sackgassen ?? []).map((x) => `- Feld ${x.feld}: Sackgasse – zurück zu Feld ${x.zurueck}`)
      ]
    }
    case 'verteilt':
      return ['Infokarten (jede Person hat eine):', ...m.karten.map((k) => `- Person ${k.person}: ${k.text}`)]
    case 'trio':
      return [
        `Terme: ${m.terme.map((x) => `${x.marke}: ${x.term}`).join(' · ')}`,
        `Graphen (gezeichnet, hier als Term beschrieben): ${m.graphen.map((g) => `Graph ${g.ziffer}: Verlauf von ${g.term}`).join(' · ')}`,
        `Situationen: ${m.situationen.map((x) => `${x.marke}: ${x.text}`).join(' · ')}`
      ]
    case 'kreuzzahl':
      // Gitter beschreiben (22.12.2026): vorher fehlten Lage und Markierung – die Testgruppe meldete „Gitter fehlt"
      return [
        `Kreuzzahlgitter (${m.zeilen} Zeilen × ${m.spalten} Spalten; nur die genannten Kästchen gibt es):`,
        ...m.eintraege.map((e) => {
          const start = m.zellen.find((z) => z.nr === e.nr)
          const laenge = m.zellen.filter((z) =>
            start ? (e.richtung === 'waagerecht' ? z.r === start.r && z.c >= start.c : z.c === start.c && z.r >= start.r) : false
          )
          const n = start
            ? laenge
                .sort((a, b) => a.r - b.r || a.c - b.c)
                .reduce((acc, z, i) => (e.richtung === 'waagerecht' ? (z.c === start.c + i ? acc + 1 : acc) : z.r === start.r + i ? acc + 1 : acc), 0)
            : 0
          return `- ${e.nr} ${e.richtung} (beginnt in Zeile ${(start?.r ?? 0) + 1}, Spalte ${(start?.c ?? 0) + 1}, ${n} Kästchen): ${e.text}`
        }),
        `Grau markierte Kästchen (von oben nach unten, in einer Zeile von links nach rechts = Code): ${m.zellen
          .filter((z) => z.markiert)
          .sort((a, b) => a.r - b.r || a.c - b.c)
          .map((z) => `Zeile ${z.r + 1}, Spalte ${z.c + 1}`)
          .join('; ')}`
      ]
    case 'lochschablone':
      return [
        `Zahlenfeld (${m.groesse} × ${m.groesse}, zeilenweise): ${m.zahlen.join(', ')}`,
        `Codefeld (gleiche Lage, zeilenweise): ${m.buchstaben.join(', ')}`
      ]
    case 'ausmal':
      return [`Zahlenbild (${m.zeilen} × ${m.spalten}, zeilenweise): ${m.zellen.map((z) => z.wert).join(', ')}`]
    case 'punkte':
      return m.felder.map((f, i) => `Punktefeld ${i + 1}: ${f.punkte.map((p) => p.wert).join(', ')}`)
    case 'piktogramme':
      return [`Piktogramme: ${m.tafeln.map((x) => `Nr. ${x.nr} = ${x.ghs}`).join(' · ')}`]
    case 'strukturen':
      // Die Probe-KI sieht keine Bilder: je Formel Atome, Bindungen und freie Elektronenpaare, wie gezeichnet
      return [
        `${
          m.darstellung === 'valenz' ? 'Valenzstrichformeln' : m.darstellung === 'skelett' ? 'Skelettformeln' : 'Fischer- und Haworth-Formeln'
        } (je Formel: Atome mit Nummer, Bindungen, freie Elektronenpaare wie gezeichnet):`,
        ...m.karten.map(
          (k) =>
            `Nr. ${k.nr}${k.name ? ` (${k.name})` : ''}: ${
              k.bild ? projektionText(k.bild.id, k.bild.art) : strukturText(k.geo, m.darstellung === 'valenz' ? 'valenz' : 'skelett')
            }`
        )
      ]
    default:
      return []
  }
}

/**
 * Das Blatt, wie es die Lernenden sehen – je Rätsel in Kettenreihenfolge. Hilfekarten, Schlösser, Ablenkerseiten,
 * Lehrkraftteil und Lösungen fehlen.
 */
export function escapeSchuelerSicht(bloecke: WsBlock[]): ProbeRaetsel[] {
  const aus: ProbeRaetsel[] = []
  let aktuell: (ProbeRaetsel & { zeilen: string[] }) | null = null
  const fertig = (): void => {
    if (aktuell) aus.push({ nr: aktuell.nr, titel: aktuell.titel, form: aktuell.form, code: aktuell.code, sicht: aktuell.zeilen.filter(Boolean).join('\n') })
    aktuell = null
  }
  for (const b of bloecke) {
    if (b.type === 'escape' && b.rolle === 'raetsel') {
      fertig()
      aktuell = {
        nr: b.kettenNr ?? aus.length + 1,
        titel: b.title,
        form: b.form ?? '',
        code: s(b.code).replace(/\s+/g, '').toUpperCase(),
        sicht: '',
        zeilen: [ohneFett(b.text), ...(b.kasten?.length ? [`Kasten: ${b.kasten.join(' · ')}`] : [])]
      }
      continue
    }
    if (!aktuell) continue
    const a = aktuell as ProbeRaetsel & { zeilen: string[] }
    if (b.type === 'escape') {
      if (b.rolle === 'schloss' || b.rolle === 'ablenker' || b.rolle === 'einstieg') {
        if (b.rolle !== 'schloss') fertig()
        continue
      }
      if (b.rolle === 'material') a.zeilen.push(...materialSicht(b))
    } else if (b.type === 'task') {
      if (b.nurLoesung) continue
      a.zeilen.push(`Aufgabe: ${ohneFett(b.instruction)}`, ...antwortSicht(b.answer))
      // Geheimschrift (23.12.2026, Probelauf Reformation Jg. 7): Sprachmodelle verrechnen sich beim buchstabenweisen
      // Verschieben – der Geheimtext stimmte, die Testgruppe meldete „Buchstabensalat". Das Entschlüsseln rechnet die App
      // nach; die Testgruppe bekommt den Klartext (ohne Urteil) und prüft nur, ob wahr/falsch eindeutig ist.
      if (a.form === 'chiffre') {
        const klar = [...s(b.solution).matchAll(/^(\d+)\. (.+?) – (?:wahr|falsch) ⟨\d⟩$/gm)].map((m) => `${m[1]}. ${m[2]}`)
        // Probe-Raum Revolution 23.12.2026: „Das Entschlüsseln lässt sich überspringen, weil die Aussagen darunter stehen" –
        // der Klartext steht NUR in der Sicht der Testgruppe; ausdrücklich so kennzeichnen
        if (klar.length)
          a.zeilen.push(
            `NUR FÜR EUCH ALS TESTGRUPPE – NICHT AUF DEM SCHÜLERBLATT: die entschlüsselten Aussagen (die App hat das Entschlüsseln nachgerechnet). Die Lernenden müssen jede Aussage selbst entschlüsseln; das zählt als Denkschritte und ist keine Abkürzung. Prüft hier nur den Inhalt:\n${klar.join(
              '\n'
            )}`
          )
      }
    } else if (b.type === 'text') {
      a.zeilen.push(`${b.title ? `${b.title}: ` : ''}${s(b.body)}${b.source ? ` (${b.source})` : ''}`)
    } else if (b.type === 'image') {
      const x = b as { title?: string; imageDescription?: string }
      a.zeilen.push(`Bild: ${s(x.title)} – ${s(x.imageDescription)}`)
    }
  }
  fertig()
  return aus.sort((x, y) => x.nr - y.nr)
}

/** Buchseiten der Lehrkraft (Schulbuch-Scans mit Abschnitten) – als Liste mit Kennung, für Auftrag und Probelauf */
export function buchAbschnitte(sources: SourceMaterial[] | undefined): { kennung: string; zeile: string }[] {
  return (sources ?? [])
    .filter((q) => q.useAsBasis && q.schulbuch?.abschnitte?.length)
    .flatMap((q) =>
      q.schulbuch!.abschnitte.map((a) => ({
        kennung: s(a.kennung),
        zeile: `[${s(a.kennung)}] ${s(a.art)} „${s(a.titel)}" (S. ${s(a.seite)}): ${s(a.text).replace(/\s+/g, ' ').slice(0, 1600)}`
      }))
    )
    .filter((x) => x.kennung)
}

/** Übriges Material der Lehrkraft als Text (ohne Buchseiten, gekürzt) */
export function weiteresMaterial(sources: SourceMaterial[] | undefined): string[] {
  return (sources ?? [])
    .filter((q) => q.useAsBasis && !q.schulbuch?.abschnitte?.length && s(q.text))
    .map((q, i) => `--- Material ${i + 1}: ${q.fileName} ---\n${s(q.text).slice(0, 6000)}`)
}

export const istErarbeitung = (meta: Pick<WorksheetMeta, 'sheetType'>): boolean => meta.sheetType === 'erarbeitung'

/**
 * Abschnitt des KI-Auftrags (Erzeugung): Buchseiten und Material der Lehrkraft; bei „Erarbeitung (neues Thema)" die Regel
 * „nur Blatt und Buchseiten" mit Fundstellen (abgestimmt 21.12.2026). Vorher kam das Material im Escape Room gar nicht an.
 */
export function escapeMaterialAuftrag(meta: WorksheetMeta, sources: SourceMaterial[] | undefined, mitFundstellen: boolean): string {
  const buch = buchAbschnitte(sources)
  const weiter = weiteresMaterial(sources)
  const teile: string[] = []
  if (buch.length)
    teile.push(
      [
        'BUCHSEITEN DER LERNENDEN (jede Gruppe hat ihr Buch dabei; die Seiten werden NICHT abgedruckt – Rätsel dürfen auf sie verweisen, z. B. „Lest VT3 auf S. 50"):',
        ...buch.map((b) => b.zeile)
      ].join('\n')
    )
  if (weiter.length) teile.push(['MATERIAL DER LEHRKRAFT (Grundlage der Rätsel; nicht wörtlich abschreiben):', ...weiter].join('\n\n'))
  if (istErarbeitung(meta))
    teile.push(
      [
        'NEUES THEMA (Erarbeitung – verbindlich): Die Klasse hat dieses Thema NOCH NICHT behandelt. Alles, was man zum Lösen braucht, steht im Material des Raums (Quellen, Texte, Infokarten, infotext) oder auf den Buchseiten oben. Setze KEIN weiteres Fachwissen voraus – keine Ereignisse, Jahreszahlen, Personen, Begriffe oder Verfahren, die dort nicht vorkommen. Auch richtige Zeilen und richtige Aussagen müssen sich dort nachprüfen lassen.',
        buch.length ? 'Halte dich inhaltlich an die Buchseiten; was darüber hinausgeht, bringt das Rätsel selbst als infotext mit.' : '',
        mitFundstellen
          ? `fundstellen: Bei Zeitstrahl (je Ereignis), Fehlersuche im Text (je Zeile) und Domino (je Paar) nennt die Liste in derselben Reihenfolge, wo man es nachprüft: ${
              buch.length
                ? `die Kennung der Buchseite (${buch
                    .map((b) => b.kennung)
                    .slice(0, 12)
                    .join(', ')}) oder `
                : ''
            }„Material" (steht im infotext dieses Rätsels). infotext: kurzer Sachtext (60–150 Wörter) mit allem, was nicht auf den Buchseiten steht – sonst leer.`
          : '',
        'vorkenntnisse nennt dann nur Fertigkeiten (z. B. „Texte genau lesen, Jahreszahlen ordnen"), kein Fachwissen.'
      ]
        .filter(Boolean)
        .join(' ')
    )
  return teile.join('\n\n')
}

/** Fundstellen prüfen (Erarbeitung): je Eintrag eine bekannte Buchkennung oder „Material" mit vorhandenem infotext */
export function fundstellenProbleme(marke: string, eintraege: string[], fundstellen: string[] | undefined, kennungen: string[], infotext: string): string[] {
  if (!eintraege.length) return []
  const f = (fundstellen ?? []).map(s)
  if (f.length < eintraege.length)
    return [`${marke}: Bei „Erarbeitung" braucht jeder Eintrag eine Fundstelle (geliefert: ${f.length} für ${eintraege.length}).`]
  const norm = (x: string): string => x.toUpperCase().replace(/[\s.]/g, '')
  const bekannt = kennungen.map(norm).filter(Boolean)
  const probleme: string[] = []
  eintraege.forEach((e, i) => {
    const wo = f[i]
    if (/^material/i.test(wo)) {
      if (!s(infotext)) probleme.push(`${marke}: „${e.slice(0, 60)}" verweist auf „Material", aber das Rätsel hat keinen infotext.`)
      return
    }
    if (!bekannt.some((k) => norm(wo).startsWith(k) || norm(wo).includes(k)))
      probleme.push(`${marke}: Die Fundstelle „${wo}" zu „${e.slice(0, 60)}" gibt es nicht – nur Buchkennungen oder „Material".`)
  })
  return probleme
}

// ---------- Probelauf: Anfrage und Auswertung ----------

export const PROBE_SCHEMA = obj({
  raetsel: arr(
    obj({
      nr: str('Nummer des Rätsels'),
      code: str('euer Code (nur die Zeichen, ohne Leerzeichen); „?" wenn ihr ihn nicht herausbekommt'),
      schritte: arr(str(), 'die einzelnen Denkschritte, die ihr wirklich gebraucht habt, je kurz'),
      schritteJeZiffer: str('wie viele verknüpfte Denkschritte typischerweise für EINE Ziffer nötig waren (Zahl)'),
      raten: str('wie man den Code ohne echtes Lösen über den INHALT abkürzen könnte – bloßes Durchprobieren aller Kombinationen zählt nicht; sonst leer'),
      mehrdeutig: arr(
        obj({
          stelle: str('die Stelle mit Zitat und den beiden Lesarten'),
          andererCode: enumOf(['ja', 'nein'])
        }),
        'Stellen, die man verschieden verstehen kann – sonst leer. andererCode = „ja", wenn die andere Lesart zu einem ANDEREN Code führt'
      ),
      vorwissen: arr(str(), 'nötiges Wissen, das weder im Material noch auf den Buchseiten steht – sonst leer'),
      offensichtlich: arr(str(), 'Fehler oder Ablenker, die man ohne Nachdenken erkennt – sonst leer'),
      fachfehler: arr(str(), 'FACHLICH falsche Angaben (Wert, Formel, Gleichung, Aussage, Begriff), jeweils mit Zitat und richtiger Angabe – sonst leer'),
      bezugNoetig: enumOf(['ja', 'nein'])
    })
  )
})

export interface ProbeAntwort {
  raetsel?: {
    nr?: string
    code?: string
    schritte?: string[]
    schritteJeZiffer?: string
    raten?: string
    mehrdeutig?: (string | { stelle?: string; andererCode?: string })[]
    vorwissen?: string[]
    offensichtlich?: string[]
    fachfehler?: string[]
    bezugNoetig?: string
  }[]
}

export function probeAnfrage(
  meta: WorksheetMeta,
  sicht: ProbeRaetsel[],
  sources: SourceMaterial[] | undefined,
  bezugRaetsel: number[]
): { system: string; user: string; schemaName: string; schema: typeof PROBE_SCHEMA } {
  const buch = buchAbschnitte(sources)
  const neu = istErarbeitung(meta)
  const system = [
    `Du bist eine Gruppe von Lernenden der Klasse ${meta.grade}${meta.schoolTypeName ? ` (${meta.schoolTypeName})` : ''} im Fach ${
      meta.subjectLabel
    } und spielst einen Escape Room auf Papier.`,
    neu
      ? `Das Thema „${meta.topic}" ist für euch NEU: Ihr wisst dazu nur, was im Material steht${buch.length ? ' und was auf euren Buchseiten steht' : ''}.`
      : `Ihr kennt den Stoff bis Klasse ${meta.grade}, nicht mehr.`,
    'Löst jedes Rätsel ehrlich und sorgfältig NUR mit dem, was unten steht. Erfindet nichts dazu und benutzt kein Wissen, das ihr als Klasse nicht hättet – meldet es stattdessen unter „vorwissen".',
    'Ihr bewertet zugleich als kritische Testgruppe: Wo kann man abkürzen oder raten, wo ist etwas mehrdeutig, wo ist ein Fehler oder Ablenker so offensichtlich, dass man nicht nachdenken muss?',
    // Rauschen (23.12.2026, abgestimmt): „64 mögliche Codes ausprobieren" stand bei fast jedem Rätsel – Fehlversuche sieht die Lehrkraft
    'Abschnitte mit „NUR FÜR EUCH ALS TESTGRUPPE" stehen nicht auf dem Schülerblatt: Sie sind keine Abkürzung und kein Grund für „raten"; zählt die Arbeit, die sie euch abnehmen, bei den Denkschritten mit.',
    'Bloßes Durchprobieren aller Kombinationen am Schloss (z. B. „64 mögliche Codes") ist KEIN Raten im Sinne dieser Prüfung – die Lehrkraft sieht Fehlversuche. Meldet unter „raten" nur Abkürzungen über den Inhalt (ein Wort verrät die Lösung, nur ein Weg sieht plausibel aus, ein Fehler springt ins Auge, ein Wert steht schon woanders).',
    'Rechnet jede Angabe nach, die ihr benutzt: Ist ein Wert, eine Formel, eine Gleichung oder eine Aussage fachlich FALSCH (auch auf Karten, die zum Weg gehören sollen), meldet es unter „fachfehler" mit Zitat und richtiger Angabe – auch wenn ihr trotzdem zu einem Code kommt.',
    // Probe-Räume Geschichte 22.12.2026: Fehlerzeilen, Anachronismen und falsche Aussagen kamen als „Fachfehler" zurück
    'ABSICHTLICHE FEHLER SIND KEINE FACHFEHLER: Was das Rätsel euch finden lässt – Fehlerzeilen im Text, Anachronismen, Aussagen, die ihr als falsch bzw. widerlegt erkennen sollt, die weniger glaubwürdige von zwei widersprüchlichen Karten, Ablenker im Kasten –, ist die Aufgabe, kein Fehler des Rätsels. Meldet unter „fachfehler" nur Angaben, auf die sich der Lösungsweg verlassen muss und die trotzdem falsch sind, oder Aussagen, die als richtig gelten sollen, aber falsch sind.'
  ].join(' ')
  const user = [
    buch.length ? `EURE BUCHSEITEN:\n${buch.map((b) => b.zeile).join('\n')}` : '',
    ...sicht.map((r) => `=== RÄTSEL ${r.nr}: ${r.titel} ===\n${r.sicht}`),
    'Gebt für JEDES Rätsel an: nr, code (was ihr herausbekommt), schritte, schritteJeZiffer, raten, mehrdeutig, vorwissen, offensichtlich und bezugNoetig. Bei jeder mehrdeutigen Stelle sagt ihr mit andererCode, ob die andere Lesart zu einem ANDEREN Code führen würde.',
    bezugRaetsel.length
      ? `bezugNoetig: Bei den Rätseln ${bezugRaetsel.join(
          ', '
        )} soll man ein Ergebnis eines FRÜHEREN Rätsels brauchen – „ja", wenn es ohne dieses Ergebnis wirklich nicht geht, sonst „nein". Bei allen anderen „nein".`
      : 'bezugNoetig: immer „nein".'
  ]
    .filter(Boolean)
    .join('\n\n')
  return { system, user, schemaName: 'escape_probelauf', schema: PROBE_SCHEMA }
}

/** Mindestzahl verknüpfter Denkschritte je Ziffer (abgestimmt: ≥ 2 ab Stufe 3, ≥ 3 auf Stufe 5) */
/*
 * Denkschritte je Ziffer. Stufe 5 seit 22.12.2026 zwei statt drei (abgestimmt „Schwelle senken"): drei verknüpfte Schritte
 * je Ziffer wirkten in den Probe-Räumen konstruiert. Die Schwierigkeit von Stufe 5 tragen jetzt die Verkettung der Rätsel
 * (jedes nutzt ein Ergebnis eines früheren), zweistufige Formen und das Meta-Schlussschloss.
 */
export const MIN_SCHRITTE: Record<EscapeStufe, number> = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 2 }

const zahl = (x: unknown): number => {
  const m = /\d+(?:[.,]\d+)?/.exec(s(x))
  return m ? Number(m[0].replace(',', '.')) : NaN
}
const codeNorm = (x: string): string =>
  s(x)
    .replace(/[\s.,;:–-]+/g, '')
    .toUpperCase()

export interface ProbeErgebnis {
  /** Befunde je Rätsel (Nummer der Kette) – leer = Rätsel hat die Stufe im Probelauf erreicht */
  befunde: Map<number, string[]>
  /** Nur zur Information (z. B. Vorwissen, wenn keine Erarbeitung) */
  hinweise: Map<number, string[]>
  /** Kurzfassung für den Prüfbericht */
  text: string
  ok: boolean
  /** Geprüfte Rätsel (Nummern der Kette) */
  nrs?: number[]
}

/** Kurzfassung je Rätsel: Befunde oder „Stufe erreicht", Hinweise in Klammern */
export function probeText(nrs: number[], befunde: Map<number, string[]>, hinweise: Map<number, string[]>): string {
  return nrs
    .map((nr) => {
      const b = befunde.get(nr) ?? []
      const h = hinweise.get(nr) ?? []
      return `Rätsel ${nr}: ${b.length ? b.join(' ') : 'Stufe erreicht.'}${h.length ? ` (Hinweis: ${h.join(' ')})` : ''}`
    })
    .join(' · ')
}

/*
 * EINZELRUNDE (23.12.2026, abgestimmt): Nach dem Nachbessern einzelner Rätsel gilt für jedes Rätsel der bessere Stand –
 * für die übernommenen Rätsel die neuen Befunde, für die übrigen die alten.
 */
export function probeMischen(alt: ProbeErgebnis, neu: ProbeErgebnis, neuFuer: Set<number>): ProbeErgebnis {
  const befunde = new Map(alt.befunde)
  const hinweise = new Map(alt.hinweise)
  for (const nr of neuFuer) {
    befunde.set(nr, neu.befunde.get(nr) ?? [])
    hinweise.set(nr, neu.hinweise.get(nr) ?? [])
  }
  const nrs = [...new Set([...(alt.nrs ?? []), ...(neu.nrs ?? []), ...befunde.keys(), ...hinweise.keys()])].sort((a, b) => a - b)
  return { befunde, hinweise, nrs, ok: [...befunde.values()].every((l) => !l.length), text: probeText(nrs, befunde, hinweise) }
}

/** Wortlaut-Befunde („Ratbar über ein Wort") durch eine neue Prüfung ersetzen – nach dem gezielten Umschreiben */
export function wortBefundeErsetzen(e: ProbeErgebnis, neu: Map<number, string[]>): ProbeErgebnis {
  const befunde = new Map([...e.befunde].map(([nr, l]) => [nr, l.filter((b) => !b.startsWith('Ratbar über ein Wort'))] as const))
  for (const [nr, l] of neu) befunde.set(nr, [...(befunde.get(nr) ?? []), ...l])
  const nrs = e.nrs ?? [...befunde.keys()].sort((a, b) => a - b)
  return { ...e, befunde, nrs, ok: [...befunde.values()].every((l) => !l.length), text: probeText(nrs, befunde, e.hinweise) }
}

/**
 * Nach dem Entfernen ungültiger Rätsel rücken die übrigen auf (Probe-Raum Industrialisierung 23.12.2026: die Befunde der
 * Urteils-Aufgabe hingen danach am Infokarten-Rätsel) – Befunde und Hinweise ziehen mit, entfernte fallen weg.
 */
export function probeUmnummern(e: ProbeErgebnis, neu: Map<number, number>): ProbeErgebnis {
  const um = (m: Map<number, string[]>): Map<number, string[]> => new Map([...m].filter(([nr]) => neu.has(nr)).map(([nr, l]) => [neu.get(nr)!, l] as const))
  const befunde = um(e.befunde)
  const hinweise = um(e.hinweise)
  const nrs = [...new Set((e.nrs ?? [...e.befunde.keys()]).filter((nr) => neu.has(nr)).map((nr) => neu.get(nr)!))].sort((a, b) => a - b)
  return { befunde, hinweise, nrs, ok: [...befunde.values()].every((l) => !l.length), text: probeText(nrs, befunde, hinweise) }
}

/** Einen Hinweis an Rätsel hängen (z. B. „erst in der Rettungsrunde gültig geworden") */
export function probeHinweis(e: ProbeErgebnis, nrs: number[], text: string): ProbeErgebnis {
  const hinweise = new Map(e.hinweise)
  for (const nr of nrs) hinweise.set(nr, [...(hinweise.get(nr) ?? []), text])
  const alle = [...new Set([...(e.nrs ?? []), ...nrs])].sort((a, b) => a - b)
  return { ...e, hinweise, nrs: alle, text: probeText(alle, e.befunde, hinweise) }
}

/** Befunde eines Rätsels, Fachfehler zählen zehnfach */
export const befundGewicht = (e: ProbeErgebnis | null, nr: number): number =>
  e ? (e.befunde.get(nr) ?? []).reduce((n, b) => n + (b.startsWith('Fachfehler') ? 10 : 1), 0) : Infinity

/*
 * RAUSCHFILTER (23.12.2026, abgestimmt): Sätze, die nur mit dem Durchprobieren aller Kombinationen argumentieren („Da jede
 * Stelle nur drei Möglichkeiten hat, könnte man den Code durch Ausprobieren erraten"), zählen nicht als Befund. Ein Satz mit
 * einem inhaltlichen Grund („Zeile 2 fällt zudem sofort auf") bleibt.
 */
const KOMBINATORIK =
  /\b\d+\s*(?:mögliche[nr]?\s*)?(?:Kombinationen|Codes?|Reihenfolgen|Möglichkeiten|Zeilenkombinationen|Varianten)\b|\b(?:durch|aus)?probieren\b|Ausprobieren|Durchprobieren|nur (?:zwei|drei|vier) (?:Möglichkeiten|Optionen)|Kombinationen/i
const INHALT = /sofort|auffällig|fällt .*auf|verrät|verraten|Schlüsselwort|ohne (?:Fach)?wissen|steht (?:schon|bereits)|offensichtlich|erkennbar|Signalw/i
export function ohneKombinatorik(t: string): string {
  return t
    .split(/(?<=[.;!?])\s+/)
    .map((x) => x.trim())
    .filter((x) => x && !(KOMBINATORIK.test(x) && !INHALT.test(x)))
    .join(' ')
    .trim()
}

/** Probelauf gegen die Regeln der Stufe auswerten (rein, ohne KI) */
export function escapeProbeBefunde(
  probe: ProbeAntwort,
  sicht: ProbeRaetsel[],
  stufe: EscapeStufe,
  erarbeitung: boolean,
  bezugRaetsel: number[]
): ProbeErgebnis {
  const befunde = new Map<number, string[]>()
  const hinweise = new Map<number, string[]>()
  const dazu = (m: Map<number, string[]>, nr: number, t: string): void => void m.set(nr, [...(m.get(nr) ?? []), t])
  const liste = probe.raetsel ?? []
  for (const r of sicht) {
    const p = liste.find((x) => zahl(x.nr) === r.nr) ?? liste[sicht.indexOf(r)]
    if (!p) {
      dazu(hinweise, r.nr, 'Im Probelauf nicht bearbeitet.')
      continue
    }
    const pc = codeNorm(s(p.code))
    // Meta-Schloss (22.12.2026): Nennt die Testgruppe nur das Ergebnis des letzten Rätsels (ohne die Ziffern davor), ist das
    // Rätsel gelöst – den Schlusscode setzt die App selbst zusammen und prüft ihn
    const nurInnen = /(Schlussschloss|Final lock):/.test(r.sicht) && pc.length >= 2 && pc.length < codeNorm(r.code).length && codeNorm(r.code).endsWith(pc)
    if (!pc || pc.includes('?')) dazu(befunde, r.nr, 'Die Testgruppe kam zu keinem Code – Aufgabe unklar oder nicht lösbar.')
    else if (pc !== codeNorm(r.code) && !nurInnen)
      dazu(befunde, r.nr, `Die Testgruppe kam auf „${s(p.code)}" statt „${r.code}" – prüfen, ob die Aufgabe eindeutig und fehlerfrei ist.`)
    const je = zahl(p.schritteJeZiffer)
    if (Number.isFinite(je) && je < MIN_SCHRITTE[stufe])
      dazu(
        befunde,
        r.nr,
        `Zu wenig Denkleistung: etwa ${je} Schritt${je === 1 ? '' : 'e'} je Ziffer – Stufe ${stufe} verlangt mindestens ${
          MIN_SCHRITTE[stufe]
        } verknüpfte Schritte.`
      )
    const raten = ohneKombinatorik(s(p.raten))
    if (raten) dazu(befunde, r.nr, `Ratbar: ${raten}`)
    /*
     * MEHRDEUTIG NUR MIT FOLGEN (23.12.2026, abgestimmt): Eine Stelle, deren andere Lesart zum selben Code führt
     * („‚volle Jahre' verlangt eigentlich Tagesdaten – das Jahr bleibt 1797"), ist ein Hinweis, kein Befund.
     */
    for (const m of p.mehrdeutig ?? []) {
      const text = typeof m === 'string' ? s(m) : s(m?.stelle)
      if (!text) continue
      if (typeof m !== 'string' && s(m?.andererCode) === 'nein') dazu(hinweise, r.nr, `Mehrdeutig, aber ohne Folgen für den Code: ${text}`)
      else dazu(befunde, r.nr, `Mehrdeutig: ${text}`)
    }
    for (const v of (p.vorwissen ?? []).map(s).filter(Boolean))
      dazu(erarbeitung ? befunde : hinweise, r.nr, `${erarbeitung ? 'Vorwissen außerhalb von Blatt und Buch' : 'Setzt Vorwissen voraus'}: ${v}`)
    for (const o of (p.offensichtlich ?? []).map(s).filter(Boolean)) dazu(stufe >= 3 ? befunde : hinweise, r.nr, `Zu offensichtlich: ${o}`)
    // Fachliche Fehler (21.12.2026): immer ein Befund – auf jeder Stufe, in jedem Fach
    for (const f of (p.fachfehler ?? []).map(s).filter(Boolean)) dazu(befunde, r.nr, `Fachfehler: ${f}`)
    if (bezugRaetsel.includes(r.nr) && s(p.bezugNoetig) !== 'ja')
      dazu(befunde, r.nr, 'Der Bezug auf ein früheres Rätsel wird nicht gebraucht – das Ergebnis von dort muss zum Lösen nötig sein.')
  }
  const ok = [...befunde.values()].every((l) => !l.length)
  const nrs = sicht.map((r) => r.nr)
  return { befunde, hinweise, ok, nrs, text: probeText(nrs, befunde, hinweise) }
}

/**
 * Anspruch der Stufe im KI-Auftrag (abgestimmt 21.12.2026, alle vier Hebel): weniger Anleitung (setzt die App selbst um),
 * mehr Denkschritte je Ziffer, starke Ablenker statt offensichtlicher Fehler, Rätsel verknüpfen – auch außerhalb der
 * Mathematik. Der Probelauf prüft genau diese Punkte nach.
 */
export function anspruchRegeln(stufe: EscapeStufe, fach: boolean): string {
  if (stufe <= 2)
    return 'ANSPRUCH: zugänglich, aber nicht ratbar – jede Ziffer verlangt eine echte Überlegung, keine Aufgabe lässt zwei Lesarten zu. Eine Testgruppe löst den Raum danach probeweise.'
  return [
    `ANSPRUCH DER STUFE ${stufe} (eine Testgruppe löst den Raum danach probeweise und meldet, was zu leicht ist):`,
    `- DENKSCHRITTE: Jede Ziffer des Codes verlangt mindestens ${MIN_SCHRITTE[stufe]} verknüpfte Denkschritte (z. B. eine Angabe im Material finden, mit einer zweiten verknüpfen und daraus schließen bzw. rechnen) – nie eine Ziffer, die man direkt abliest oder auf einen Blick sieht.`,
    fach
      ? '- ABLENKER: Falsche Aussagen, Fehler und übrige Karten sind TYPISCHE Fehlvorstellungen und sehen plausibel aus (eine verwechselte Jahreszahl eines nahen Ereignisses, vertauschte Ursache und Folge, eine falsche Zuständigkeit, eine Aussage, die nur halb stimmt). VERBOTEN sind Fehler, die man ohne Fachwissen sofort sieht (z. B. „soziale Medien" vor 1990, absurde Zahlen, Anachronismen aus dem Alltag). Auch die richtigen Zeilen und Aussagen müssen eine Prüfung verlangen.'
      : '- ABLENKER: Fehlrechnungen, falsche Aussagen und übrige Begriffe sind TYPISCHE Denkfehler des Themas und sehen plausibel aus; keine offensichtlich falschen Zahlen.',
    '- NICHT RATBAR: Kein Code, den man ohne Lösen findet – etwa weil die Reihenfolge allgemein bekannt ist, nur ein Weg plausibel aussieht oder ein Fehler ins Auge springt.',
    '- EINDEUTIG: Jede Aufgabe lässt genau eine Lesart zu (Bezugsgrößen wie „je Stunde" oder „insgesamt" ausdrücklich nennen); Schwierigkeit entsteht durch Denken, nie durch unklare Sätze.',
    stufe >= 4
      ? '- ANLEITUNG: Die App gibt auf dieser Stufe nur noch an, wie der Code gebildet wird – Einleitungen und Aufgaben dürfen den Lösungsweg nicht vorsagen.'
      : ''
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * Wie viele Rätsel auf ein früheres Bezug nehmen müssen (Fächer außer Mathematik; Mathematik: escapeQualitaet).
 * Stufe 5 seit 22.12.2026 „Rätsel verketten": in größeren Räumen mehr Glieder (5 Rätsel → 3 Bezüge), höchstens 3.
 */
export const fachBezugMin = (stufe: EscapeStufe, anzahl = 0): number => (stufe >= 5 ? Math.min(3, Math.max(2, anzahl - 2)) : stufe >= 3 ? 1 : 0)

// ---------- Fachprüfung Chemie (21.12.2026) ----------

/**
 * Lehrkraftsicht eines Rätsels: alles Sichtbare plus Lösung, Herleitung und Lösungen der Aufgaben – für die Fachprüfung,
 * die (anders als die Testgruppe) auch die Lösungen prüfen soll.
 */
export function escapeLehrkraftSicht(bloecke: WsBlock[]): { nr: number; titel: string; text: string }[] {
  const sicht = escapeSchuelerSicht(bloecke)
  const raetsel = bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel')
  return sicht.map((r) => {
    const b = raetsel.find((x) => (x.kettenNr ?? 0) === r.nr)
    const start = b ? bloecke.indexOf(b) : -1
    const ende =
      start < 0
        ? -1
        : bloecke.findIndex((x, i) => i > start && x.type === 'escape' && (x.rolle === 'raetsel' || x.rolle === 'einstieg' || x.rolle === 'ablenker'))
    const teil = start < 0 ? [] : bloecke.slice(start, ende < 0 ? undefined : ende)
    const loesungen = teil.filter((x): x is TaskBlock => x.type === 'task' && Boolean(s(x.solution))).map((x) => s(x.solution))
    const mat = teil.find((x): x is EscapeBlock => x.type === 'escape' && x.rolle === 'material')?.material
    const richtig =
      mat?.art === 'labyrinth'
        ? `Richtige Bewertung der Stationen: ${mat.stationen.map((st) => `„${st.aussage}" = ${st.richtig}`).join('; ')}${
            mat.taeusch?.length ? `; Täuschfelder: ${mat.taeusch.map((st) => `„${st.aussage}" = ${st.richtig}`).join('; ')}` : ''
          }`
        : mat?.art === 'domino'
        ? `Kette (richtig verbunden): ${mat.kette.map((k) => `[${mat.karten[k]?.links} | ${mat.karten[k]?.rechts}]`).join(' → ')}`
        : ''
    return {
      nr: r.nr,
      titel: r.titel,
      text: [r.sicht, `LÖSUNG: Code ${r.code}${b?.herleitung ? ` – ${s(b.herleitung)}` : ''}`, ...loesungen.map((l) => `Lösung: ${l}`), richtig]
        .filter(Boolean)
        .join('\n')
    }
  })
}

export const FACH_SCHEMA = obj({
  befunde: arr(
    obj({
      nr: str('Nummer des Rätsels'),
      stelle: str('wörtliches Zitat der fehlerhaften Stelle'),
      fehler: str('was fachlich falsch ist'),
      korrektur: str('die richtige Angabe, bei Rechnungen mit Rechenweg')
    })
  )
})

export interface FachAntwort {
  befunde?: { nr?: string; stelle?: string; fehler?: string; korrektur?: string }[]
}

/** Anfrage: eine Fachlehrkraft Chemie prüft den ganzen Raum samt Lösungen auf fachliche Richtigkeit – für jedes Thema */
export function fachPruefAnfrage(
  meta: WorksheetMeta,
  sicht: { nr: number; titel: string; text: string }[]
): {
  system: string
  user: string
  schemaName: string
  schema: typeof FACH_SCHEMA
} {
  return {
    system: [
      `Du bist erfahrene Fachlehrkraft für ${meta.subjectLabel} (Klasse ${meta.grade}) und prüfst ein Rätselmaterial VOR dem Einsatz auf fachliche Richtigkeit.`,
      'Prüfe JEDE Angabe selbst nach: Zahlenwerte und Rechnungen (rechne sie vollständig durch, mit allen Zwischenschritten, z. B. erst Neutralisation, dann pH), Formeln, Reaktionsgleichungen (Ausgleich, Ladungen, Aggregatzustände, Produkte), Fachbegriffe, Aussagen über Stoffe, Teilchen, Reaktionen und Sicherheit, Zuordnungen und die angegebenen Lösungen.',
      'Prüfe auch, ob als FALSCH gekennzeichnete Aussagen wirklich falsch und als RICHTIG gekennzeichnete wirklich richtig sind.',
      'Der Code ist eine von der App vergebene Ziffernfolge (Kartenziffern, Nummern, Koeffizienten) und KEIN Fachwert – beanstande ihn nicht und auch nicht, dass eine Lösung „nur" aus dem Code besteht.',
      'Melde nur echte fachliche Fehler, die du mit Rechnung oder gesichertem Fachwissen belegen kannst (keine Stilfragen, keine didaktischen Wünsche); stelle = WÖRTLICHES Zitat aus dem Rätsel. Gibt es keine Fehler, liefere eine leere Liste.'
    ].join(' '),
    user: [`Thema: ${meta.topic}`, ...sicht.map((r) => `=== RÄTSEL ${r.nr}: ${r.titel} ===\n${r.text}`)].join('\n\n'),
    schemaName: 'escape_fachpruefung',
    schema: FACH_SCHEMA
  }
}

/** Befunde der Fachprüfung je Rätsel (rein); das Zitat entscheidet, zu welchem Rätsel ein Befund gehört */
export function fachBefunde(d: FachAntwort | null, sicht: { nr: number; text?: string }[]): Map<number, string[]> {
  const aus = new Map<number, string[]>()
  const norm = (t: string): string =>
    formelKlartext(t)
      .toLowerCase()
      .replace(/[„“”"«»‚‘’']/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  for (const b of d?.befunde ?? []) {
    const stelle = norm(s(b.stelle))
    // Scheinbefund zum Code (Probelauf 21.12.2026: „LÖSUNG: Code … unvollständig")
    if (/^lösung: code\b/.test(stelle) || !s(b.fehler)) continue
    const nr = zahl(b.nr)
    const gefunden = stelle.length >= 6 ? sicht.find((r) => r.text && norm(r.text).includes(stelle.slice(0, 60))) : undefined
    const ziel = gefunden?.nr ?? sicht.find((r) => r.nr === nr)?.nr ?? sicht[0]?.nr
    if (!ziel) continue
    aus.set(ziel, [...(aus.get(ziel) ?? []), `Fachfehler (Fachprüfung): „${s(b.stelle)}" – ${s(b.fehler)} Richtig: ${s(b.korrektur)}`])
  }
  return aus
}

/** Fachprüfung in das Ergebnis des Probelaufs einrechnen */
export function mitFachBefunden(e: ProbeErgebnis, fach: Map<number, string[]>): ProbeErgebnis {
  if (!fach.size) return e
  const befunde = new Map(e.befunde)
  for (const [nr, l] of fach) befunde.set(nr, [...(befunde.get(nr) ?? []), ...l])
  const zeilen = [...fach.entries()].map(([nr, l]) => `Rätsel ${nr}: ${l.join(' ')}`)
  return { ...e, befunde, ok: false, text: `${e.text} · ${zeilen.join(' · ')}` }
}

/*
 * WORTLAUT-PRÜFUNG „WER SCHRIEB WAS?" (22.12.2026, abgestimmt): Eine zweite KI ordnet die Auszüge zu, ohne nachzudenken –
 * nur nach auffälligen Einzelwörtern. Trifft sie so den richtigen Verfasser, verrät ein Wort die Zuordnung: Befund für die
 * Nachbesserung (der Auszug wird neu angefordert). Gilt ab Stufe 3; auf Stufe 1–2 sind Schlüsselwörter angemessen.
 */
const WORTLAUT_SCHEMA = obj({
  zuordnungen: arr(
    obj({
      nr: str('Nummer des Rätsels'),
      auszug: str('Nummer des Auszugs'),
      ziffer: str('Ziffer des Verfassers aus dem Kasten, oder leer, wenn kein einzelnes Wort ihn verrät'),
      wort: str('das verräterische Wort, wörtlich')
    })
  )
})
export interface WortlautAntwort {
  zuordnungen?: { nr?: string; auszug?: string; ziffer?: string; wort?: string }[]
}

/** Anfrage nur für Rätsel der Form „verfasser"; null, wenn es keins gibt */
export function verfasserWortlautAnfrage(sicht: ProbeRaetsel[]): { system: string; user: string; schemaName: string; schema: typeof WORTLAUT_SCHEMA } | null {
  const raetsel = sicht.filter((r) => r.form === 'verfasser')
  if (!raetsel.length) return null
  return {
    system: [
      'Du bist eine Schülerin, die NICHT nachdenkt und keine Quellenkritik betreibt. Du ordnest Quellenauszüge ihren Verfassern zu – AUSSCHLIESSLICH über ein einzelnes auffälliges Wort, das auf einen Verfasser im Kasten zeigt (Beruf, Ort, Gegenstand, Fachwort).',
      'Gibt es in einem Auszug kein solches Wort, oder passt das Wort auf mehrere Verfasser im Kasten, lass ziffer leer. Rate nie über Haltung, Interessen oder Stil.',
      'Liefere für JEDEN Auszug eine Zeile; wort = das Wort wörtlich aus dem Auszug.'
    ].join(' '),
    user: raetsel.map((r) => `=== RÄTSEL ${r.nr}: ${r.titel} ===\n${r.sicht}`).join('\n\n'),
    schemaName: 'escape_wortlaut',
    schema: WORTLAUT_SCHEMA
  }
}

/** Auszüge, die die Wortlaut-KI ohne Nachdenken richtig zuordnet (Code-Ziffer an derselben Stelle) */
export function verfasserWortTreffer(d: WortlautAntwort | null, sicht: ProbeRaetsel[], stufe: EscapeStufe): { nr: number; auszug: number; wort: string }[] {
  const aus: { nr: number; auszug: number; wort: string }[] = []
  if (!d || stufe < 3) return aus
  for (const r of sicht.filter((x) => x.form === 'verfasser'))
    for (const z of d.zuordnungen ?? []) {
      if (zahl(z.nr) !== r.nr) continue
      const i = zahl(z.auszug) - 1
      const ziffer = s(z.ziffer).replace(/\D/g, '')
      if (!ziffer || !Number.isInteger(i) || i < 0 || r.code[i] !== ziffer || aus.some((x) => x.nr === r.nr && x.auszug === i)) continue
      aus.push({ nr: r.nr, auszug: i, wort: s(z.wort) })
    }
  return aus
}

/** Befunde: Auszüge, die die Wortlaut-KI ohne Nachdenken richtig zuordnet */
export function verfasserWortlautBefunde(d: WortlautAntwort | null, sicht: ProbeRaetsel[], stufe: EscapeStufe): Map<number, string[]> {
  const aus = new Map<number, string[]>()
  for (const t of verfasserWortTreffer(d, sicht, stufe))
    aus.set(t.nr, [
      ...(aus.get(t.nr) ?? []),
      `Ratbar über ein Wort: Auszug ${t.auszug + 1} lässt sich allein am Wort „${
        t.wort
      }" zuordnen – Auszug umschreiben, sodass erst Haltung und Interessen entscheiden.`
    ])
  return aus
}

/*
 * WORT GEZIELT ERSETZEN (23.12.2026, abgestimmt): Statt den ganzen Raum neu anzufordern, schreibt eine kleine Anfrage nur
 * den verräterischen Auszug um – das Wort und seine Wortfamilie sind verboten. Die App prüft, dass der Stamm fehlt.
 */
const UMSCHREIB_SCHEMA = obj({ text: str('der umgeschriebene Auszug, 20–60 Wörter') })
export function auszugUmschreibAnfrage(a: { text: string; verfasser: string; merkmal?: string; merkmal2?: string; wort: string; andere: string[] }): {
  system: string
  user: string
  schemaName: string
  schema: typeof UMSCHREIB_SCHEMA
} {
  return {
    system:
      'Du schreibst nachempfundene Quellenauszüge für ein Geschichtsrätsel „Wer schrieb was?". Der Verfasser soll NUR aus Perspektive, Interessen, Haltung und Wissen erschließbar sein – nie über ein einzelnes verräterisches Wort.',
    user: [
      `Auszug: „${a.text}"`,
      `Verfasser: ${a.verfasser}${a.merkmal ? `; erkennbar an: ${a.merkmal}` : ''}${a.merkmal2 ? `; entscheidend: ${a.merkmal2}` : ''}.`,
      `Andere Verfasser im Kasten (der Auszug darf zu keinem besser passen): ${a.andere.join('; ')}.`,
      `Das Wort „${a.wort}" verrät den Verfasser auf einen Blick. Schreibe den Auszug um: Das Wort und JEDES Wort seiner Wortfamilie sind verboten, ebenso andere Wörter, die allein auf diesen Verfasser zeigen (Beruf, Werkzeug, Ort, Fachwort). Inhalt, Haltung und Länge bleiben ähnlich.`
    ].join('\n'),
    schemaName: 'escape_auszug',
    schema: UMSCHREIB_SCHEMA
  }
}

/** Stamm eines Wortes (bis 5 Buchstaben, klein) */
const wortStamm = (w: string): string =>
  w
    .toLowerCase()
    .replace(/[^\p{L}]/gu, '')
    .slice(0, 5)

/** Enthält der Text das Wort oder ein Wort derselben Familie (gleicher Stamm)? */
export function wortFamilieDrin(text: string, wort: string): boolean {
  const st = wortStamm(wort)
  if (st.length < 3) return false
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .some((w) => (st.length < 5 ? w === wort.toLowerCase() : w.startsWith(st) || (w.length >= 8 && w.includes(st))))
}
