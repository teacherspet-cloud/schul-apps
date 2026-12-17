/**
 * Escape Room / Breakout auf Papier (17.12.2026, Wunsch einer Mathematiklehrkraft; abgestimmt in der Sitzung, siehe
 * Gedächtnis „Escape Room 17.12.2026").
 *
 * BELEGT – Aufbau der Verlagsbände (Auer „Escape Rooms für den Mathematikunterricht 5–10", Persen „Escape Rooms und
 *  Breakouts Mathematik", Cornelsen „Arbeitsblätter Escape"; nur die METHODE wird übernommen, keine Inhalte):
 *  - Lehrkraftteil (Klasse, Dauer, Festigung/Wiederholung, Vorkenntnisse, Gruppengröße 2–4, Lösungen und Codes),
 *  - Einstiegsgeschichte (eingeschlossen, Zahlenschloss), dann eine Kette von Rätseln: Jedes Rätsel ergibt einen Code,
 *    das nächste Blatt trägt diesen Code als Überschrift und wird erst gegen den richtigen Code ausgegeben,
 *  - falsch gerechnet = keine sinnvolle Ziffer (Selbstkontrolle), Ablenker = typische Fehler, der letzte Code öffnet das Schloss.
 * ABGESTIMMT (17.12.2026): glatte Aufgaben statt Rundungsregeln; das PROGRAMM rechnet alle Codes nach (nicht die KI);
 *  je Rätsel Zahl ODER Wort, der Abschlusscode ist eine Zahl; gestufte Hilfekarten (Tipp 1 Denkanstoß, Tipp 2 fast die
 *  Lösung); Geschichte von der KI passend zum Thema.
 * FAUSTREGEL – etwa 10–15 Minuten je Rätsel (Verlagsbände: 4–5 Rätsel in 1–2 Stunden).
 *
 * Rätselformen der Etappe 1: Lückentext mit Zahlen, Fehlersuche, Wertetabelle, Sortierrätsel; Etappe 2 (gezeichnet,
 * escapeGezeichnet.ts): Domino, Graph – Term – Situation, Ausmalbild, Punktebild, verteiltes Wissen. Die KI liefert nur Inhalte
 * (Sätze, Rechnungen als Ausdrücke, Terme); Nummern, Buchstaben, Lücken und Codes setzt die App (escapeBlattAus).
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { createRng, newId, shuffle, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeBlock, EscapeForm, EscapeSetup, ScaffoldBlock, WorksheetMeta, WsBlock } from '../model/types'
import { aufgabe, s, termWert, zeige, type Gebaut } from './escapeBasis'
import {
  baueAusmal,
  baueDomino,
  bauePunkte,
  baueTrio,
  baueVerteilt,
  ohneZahlen,
  GEZEICHNET_REGELN,
  GEZEICHNET_SCHEMA_FELDER,
  type GezeichnetAntwort
} from './escapeGezeichnet'
import { deZahl, ganz, rechne, stimmt } from './escapeRechnen'

export { termWert }

export const ESCAPE_FORMEN: { value: EscapeForm; label: string; beschreibung: string; code: 'zahl' | 'wort' }[] = [
  {
    value: 'tabelle',
    label: 'Wertetabelle',
    beschreibung: 'Drei Tabellen zu einem Term ergänzen; in jeder fehlt genau ein x-Wert – das ist eine Ziffer.',
    code: 'zahl'
  },
  {
    value: 'fehler',
    label: 'Fehlersuche',
    beschreibung: 'Drei vorgerechnete Lösungen mit je einem Fehler; die Nummer der falschen Zeile ist eine Ziffer.',
    code: 'zahl'
  },
  {
    value: 'sortieren',
    label: 'Sortierrätsel',
    beschreibung: 'Karten nach ihrem Wert ordnen; die Buchstaben in dieser Reihenfolge ergeben ein Lösungswort.',
    code: 'wort'
  },
  {
    value: 'luecken',
    label: 'Lückentext mit Zahlen',
    beschreibung: 'Fachbegriffe in Merksätze einsetzen; die Zahlen hinter den Begriffen ergeben eine Rechnung und den Code.',
    code: 'zahl'
  },
  {
    value: 'domino',
    label: 'Domino',
    beschreibung: 'Dominokarten [Ergebnis | Aufgabe] zu einer Kette legen; die Buchstaben in Legereihenfolge ergeben ein Lösungswort.',
    code: 'wort'
  },
  {
    value: 'trio',
    label: 'Graph – Term – Situation',
    beschreibung: 'Zu jedem Term den Graphen und die Situation finden; die Ziffern der Graphen ergeben den Code.',
    code: 'zahl'
  },
  {
    value: 'ausmal',
    label: 'Ausmalbild',
    beschreibung: 'Aufgaben rechnen, Felder mit den Ergebnissen ausmalen – die ausgemalten Felder zeigen den Code.',
    code: 'zahl'
  },
  {
    value: 'punkte',
    label: 'Punktebild',
    beschreibung: 'Punkte mit den Ergebnissen der Reihe nach verbinden – jedes Feld zeigt eine Ziffer.',
    code: 'zahl'
  },
  {
    value: 'verteilt',
    label: 'Verteiltes Wissen',
    beschreibung: 'Jede Person hat eine Infokarte und liest sie vor; nur alle Angaben zusammen lösen die Aufgabe.',
    code: 'zahl'
  }
]

export const STANDARD_ESCAPE: EscapeSetup = { formen: ['tabelle', 'fehler', 'sortieren', 'luecken'], geschichte: '', gruppe: '2–4' }

/** Escape Room in Etappe 1 nur in Mathematik (die Formen rechnen) */
export const escapeMoeglich = (subjectId: string): boolean => subjectId === 'mathematik'
export const istEscapeBlatt = (meta: Pick<WorksheetMeta, 'escape' | 'subjectId'>): boolean => Boolean(meta.escape) && escapeMoeglich(meta.subjectId)

const formInfo = (f: EscapeForm) => ESCAPE_FORMEN.find((x) => x.value === f)!

/** Reihenfolge der Rätsel: wie gewählt, aber das letzte ergibt eine Zahl (Abschlusscode fürs Zahlenschloss) */
export function escapeReihenfolge(formen: EscapeForm[]): EscapeForm[] {
  const gueltig = [...new Set(formen.filter((f) => ESCAPE_FORMEN.some((x) => x.value === f)))]
  const liste = gueltig.length ? gueltig : STANDARD_ESCAPE.formen
  if (!liste.some((f) => formInfo(f).code === 'zahl')) return [...liste, 'tabelle']
  const letzteZahl = [...liste].reverse().find((f) => formInfo(f).code === 'zahl')!
  return formInfo(liste[liste.length - 1]).code === 'zahl' ? liste : [...liste.filter((f) => f !== letzteZahl), letzteZahl]
}

/** Richtwert für die Dauer (Faustregel 10–15 Minuten je Rätsel) */
export const escapeDauer = (n: number): string => `${n * 10}–${n * 15} Minuten (Richtwert)`

// ---------- KI-Auftrag ----------

const FORM_REGELN: Record<EscapeForm, string> = {
  ...GEZEICHNET_REGELN,
  tabelle:
    'FORM tabelle: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Sachsituation zur Geschichte und zum Thema (situation), ein Funktionsterm in der Variablen x in Schulschreibweise (term, z. B. „200 · 1,5^x" oder „6400 · 0,5^x" oder „3x + 2"), die Beschriftung der x-Spalte (xName, z. B. „Zeit x in Stunden") und der y-Spalte (yName, z. B. „Anzahl der Bakterien"), dazu 7–8 x-Werte (xWerte, ganze Zahlen von 0 bis 9, aufsteigend). WICHTIG: Für ALLE x-Werte muss der Term eine GANZE Zahl ergeben (glatte Werte – z. B. Startwert durch passende Zweierpotenzen teilbar). Die Situation nennt den Startwert und die Art der Veränderung so, dass man den Term erkennen kann, verrät aber den Term nicht wörtlich. Die drei Terme sind verschieden.',
  fehler:
    'FORM fehler: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Aufgabe (aufgabe) und ihre vorgerechnete Lösung in 3–7 Zeilen (zeilen). Jede Zeile hat den Text, wie er auf dem Blatt steht (text, Rechnungen in Schulschreibweise OHNE LaTeX, z. B. „N(3) = 200 · 1,5³ = 675"), und – wenn die Zeile rechnet – die Rechnung allein (rechnung, z. B. „200 · 1,5^3") und das in der Zeile angegebene Ergebnis (ergebnis, z. B. „675"); sonst beide leer. GENAU EINE Zeile enthält einen typischen Fehler (fehlerZeile = ihre Nummer ab 1, höchstens 9): ein Rechenfehler ODER ein typischer Denkfehler (z. B. falscher Wachstumsfaktor 0,05 statt 1,05, lineares statt exponentielles Wachstum, falscher Exponent). Alle ANDEREN Zeilen sind fachlich und rechnerisch richtig, auch die Folgezeilen rechnen mit dem fehlerhaften Wert konsequent weiter. Die Fehlerzeilen der drei Teile sollen verschieden sein. erklaerung = kurze Erklärung des Fehlers mit Berichtigung (für die Lehrkraft).',
  sortieren:
    'FORM sortieren: Ein Lösungswort (loesungswort, ein Fachbegriff des Themas mit 5–7 Buchstaben, nur A–Z, Ä, Ö, Ü, keine Wiederholung derselben Karte) und GENAU so viele Karten (karten) wie das Wort Buchstaben hat. Jede Karte: was auf der Karte steht (text, z. B. ein Term, eine Situation oder ein Bestand nach einer Zeit – mit ALLEN Zahlen, die man zum Rechnen braucht; die Rechnung sehen die Lernenden nicht) und die Rechnung, die ihren Wert ergibt (rechnung, z. B. „500 · 1,2^2"). Alle Werte sind verschieden und nicht zu nah beieinander; die Reihenfolge der Karten in der Antwort ist egal – die App ordnet sie und setzt die Buchstaben.',
  luecken:
    'FORM luecken: 5–7 Merksätze zum Thema (saetze), in jedem GENAU EINE Lücke [[Fachbegriff]] (z. B. „Bei exponentiellem Wachstum wird der Bestand in gleichen Zeitschritten mit demselben [[Wachstumsfaktor]] multipliziert."). Jeder Fachbegriff kommt nur einmal vor. EINDEUTIG: In jede Lücke passt fachlich NUR ihr Begriff – kein anderer Lösungsbegriff und kein Ablenker (z. B. nicht „liegt der [[Zerfallsfaktor]] zwischen 0 und 1", wenn auch „Wachstumsfaktor" im Kasten steht und dort passen würde). Dazu 2–3 Ablenker (ablenker): Fachbegriffe, die naheliegend, aber in KEINER Lücke richtig sind. Die App vergibt die Zahlen zu den Begriffen selbst.'
}

export function escapeRegeln(meta: WorksheetMeta, setup: EscapeSetup, formen: EscapeForm[]): string {
  return [
    'Erstelle einen ESCAPE ROOM (Breakout) für Gruppenarbeit: Die Gruppe ist in einer Geschichte eingeschlossen und kommt nur frei, wenn sie alle Rätsel löst. Jedes Rätsel ergibt einen Code; die App setzt daraus die Rätselkette, die Codes, Nummern und Lücken selbst zusammen. Du lieferst nur die Inhalte.',
    `Klasse ${meta.grade}${meta.schoolTypeName ? `, ${meta.schoolTypeName}` : ''}. Der Escape Room dient der ${
      meta.sheetType === 'erarbeitung' ? 'Anwendung' : meta.sheetType === 'wiederholung' ? 'Wiederholung' : 'Festigung'
    } – nur Inhalte, die die Lernenden schon kennen.`,
    `Rahmenhandlung (geschichte): ${
      setup.geschichte.trim()
        ? `Wunsch der Lehrkraft: ${setup.geschichte.trim()}.`
        : 'Wähle eine Situation, die zum Thema passt (z. B. ein Labor, in dem sich etwas ausbreitet).'
    } 120–200 Wörter, spannend, aber nicht gruselig; die Gruppe ist eingeschlossen, ein Zahlenschloss sichert den Ausweg; endet mit der Aufforderung, die Rätsel zu lösen. Sprich die Gruppe mit „ihr" an.`,
    `Liefere GENAU ${formen.length} Rätsel in dieser Reihenfolge: ${formen
      .map((f, i) => `${i + 1}. ${f}`)
      .join(
        ', '
      )}. Jedes Rätsel: form, titel (kurz, zur Geschichte passend), einleitung (1–2 Sätze, die das Rätsel in die Geschichte einbinden), tipp1 (Denkanstoß, ohne Lösung), tipp2 (ein Schritt weiter, aber nicht die Lösung). Felder, die eine Form nicht braucht, bleiben leer ("" bzw. []).`,
    ...formen.filter((f, i) => formen.indexOf(f) === i).map((f) => FORM_REGELN[f]),
    'Zahlen mit Dezimalkomma; Potenzen als „^" oder hochgestellt. Alles fachlich richtig – die App rechnet jede Rechnung nach und verwirft Rätsel, die nicht stimmen.',
    'vorkenntnisse: Was die Lernenden können müssen (eine Zeile, OHNE LaTeX, Terme in Schulschreibweise wie „f(x) = a · b^x"). teacherNote: kurzer didaktischer Hinweis für die Lehrkraft – OHNE Zeitangabe (die Dauer setzt die App) und ohne Lösungen (die Codeübersicht erstellt die App).'
  ].join('\n\n')
}

const ZEILE = obj({ text: str(), rechnung: str('Nur die Rechnung, sonst leer'), ergebnis: str('Angegebenes Ergebnis, sonst leer') })
const TEIL = obj({
  situation: str('tabelle: Sachsituation, sonst leer'),
  term: str('tabelle: Term in x, sonst leer'),
  xName: str('tabelle: Beschriftung der x-Spalte, sonst leer'),
  yName: str('tabelle: Beschriftung der y-Spalte, sonst leer'),
  xWerte: arr(str('ganze Zahl 0–9'), 'tabelle: 6–8 x-Werte, sonst leer'),
  aufgabe: str('fehler: Aufgabe, sonst leer'),
  zeilen: arr(ZEILE, 'fehler: Zeilen der vorgerechneten Lösung, sonst leer'),
  fehlerZeile: str('fehler: Nummer der falschen Zeile (ab 1), sonst leer'),
  erklaerung: str('fehler: Erklärung des Fehlers, sonst leer')
})

export const ESCAPE_SCHEMA = obj({
  titel: str('Titel des Escape Rooms'),
  geschichte: obj({ titel: str(), text: str('Einstiegsgeschichte') }),
  vorkenntnisse: str(),
  raetsel: arr(
    obj({
      form: enumOf(ESCAPE_FORMEN.map((f) => f.value)),
      titel: str(),
      einleitung: str(),
      tipp1: str(),
      tipp2: str(),
      teile: arr(TEIL, 'tabelle/fehler: genau drei Teile, sonst leer'),
      loesungswort: str('sortieren: Lösungswort, sonst leer'),
      karten: arr(obj({ text: str(), rechnung: str() }), 'sortieren: Karten, sonst leer'),
      saetze: arr(str('Satz mit genau einer [[Lücke]]'), 'luecken: Merksätze, sonst leer'),
      ablenker: arr(str(), 'luecken: Ablenker-Begriffe · trio: ein Ablenker-Term · sonst leer'),
      ...GEZEICHNET_SCHEMA_FELDER
    })
  ),
  teacherNote: str()
})

export interface EscapeTeil {
  situation?: string
  term?: string
  xName?: string
  yName?: string
  xWerte?: (string | number)[]
  aufgabe?: string
  zeilen?: { text?: string; rechnung?: string; ergebnis?: string }[]
  fehlerZeile?: string | number
  erklaerung?: string
}
export interface EscapeRaetselAntwort extends GezeichnetAntwort {
  form?: string
  titel?: string
  einleitung?: string
  tipp1?: string
  tipp2?: string
  teile?: EscapeTeil[]
  loesungswort?: string
  karten?: { text?: string; rechnung?: string }[]
  saetze?: string[]
  ablenker?: string[]
}
export interface EscapeAntwort {
  titel?: string
  geschichte?: { titel?: string; text?: string }
  vorkenntnisse?: string
  raetsel?: EscapeRaetselAntwort[]
  teacherNote?: string
}

// ---------- Aufbau (rein, ohne KI) ----------

function baueTabelle(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const bloecke: WsBlock[] = []
  const ziffern: number[] = []
  const herleitung: string[] = []
  ;(r.teile ?? []).slice(0, 3).forEach((t, k) => {
    const xs = [...new Set((t.xWerte ?? []).map((x) => Number(String(x).replace(',', '.'))).filter((x) => Number.isInteger(x) && x >= 0 && x <= 9))].sort(
      (a, b) => a - b
    )
    const ys = xs.map((x) => termWert(s(t.term), x))
    const marke = `Rätsel ${nr}, Tabelle ${k + 1}`
    if (xs.length < 6) return void probleme.push(`${marke}: zu wenige x-Werte (mindestens 6 ganze Zahlen von 0 bis 9).`)
    if (ys.some((y) => y === null)) return void probleme.push(`${marke}: Der Term „${s(t.term)}" lässt sich nicht auswerten.`)
    if (ys.some((y) => !ganz(y!)))
      return void probleme.push(`${marke}: Der Term „${s(t.term)}" ergibt keine glatten Werte (${ys.map((y) => deZahl(y!)).join('; ')}).`)
    if (new Set(ys).size < ys.length) return void probleme.push(`${marke}: Zwei x-Werte haben denselben y-Wert – die fehlende Zeit wäre nicht eindeutig.`)
    // Die ersten beiden Zeilen bleiben vollständig (daran erkennt man die Regel); eine spätere Zeile verliert ihr x.
    // Befund Praxislauf 17.12.2026: Stand die Zeile ohne x an ihrem Platz (0, 1, 2, _, 4), las man die Ziffer an der
    // Lücke ab, ohne zu rechnen. Darum steht sie jetzt UNTEN, und eine weitere Zeile fehlt ganz – so kommen mindestens
    // zwei x-Werte infrage, und nur das Rechnen entscheidet.
    const kandidaten = xs.map((_, i) => i).filter((i) => i >= 2)
    const xLuecke = kandidaten[Math.floor(rng() * kandidaten.length)]
    const restKand = kandidaten.filter((i) => i !== xLuecke)
    const weg = restKand[Math.floor(rng() * restKand.length)]
    const bleiben = restKand.filter((i) => i !== weg)
    const yLuecken = shuffle(bleiben, rng).slice(0, Math.min(2, bleiben.length - 1))
    const reihe = [...xs.map((_, i) => i).filter((i) => i !== xLuecke && i !== weg), xLuecke]
    const rows = reihe.map((i) => [i === xLuecke ? '' : String(xs[i]), yLuecken.includes(i) ? '' : deZahl(ys[i]!)])
    const solutionRows = reihe.map((i) => [String(xs[i]), deZahl(ys[i]!)])
    const answer = { ...emptyAnswer('tableFill'), headers: [s(t.xName) || 'x', s(t.yName) || 'y'], rows, solutionRows }
    bloecke.push(aufgabe(`**Tabelle ${k + 1}:** ${s(t.situation)}`, answer, `Term: ${s(t.term)}. Fehlender x-Wert: ${xs[xLuecke]}.`, 'ergänze'))
    ziffern.push(xs[xLuecke])
    herleitung.push(`Tabelle ${k + 1}: ${s(t.term)} = ${deZahl(ys[xLuecke]!)} bei x = ${xs[xLuecke]}`)
  })
  if (ziffern.length < 3) probleme.push(`Rätsel ${nr}: Es braucht drei gültige Tabellen (gültig: ${ziffern.length}).`)
  return {
    bloecke,
    code: ziffern.join(''),
    herleitung: herleitung.join(' · '),
    schritte: [
      'Ergänzt die drei Tabellen. Überlegt zuerst, wie sich die Werte von Zeile zu Zeile verändern.',
      'In der letzten Zeile jeder Tabelle fehlt der x-Wert. Findet durch Rechnen heraus, zu welchem x der Wert gehört – diese Zahl ist eine Ziffer des Codes.',
      'Tabelle 1 ergibt die erste Ziffer, Tabelle 2 die zweite, Tabelle 3 die dritte.'
    ],
    probleme
  }
}

function baueFehler(r: EscapeRaetselAntwort, nr: number): Gebaut {
  const probleme: string[] = []
  const bloecke: WsBlock[] = []
  const ziffern: number[] = []
  const herleitung: string[] = []
  ;(r.teile ?? []).slice(0, 3).forEach((t, k) => {
    const zeilen = (t.zeilen ?? []).filter((z) => s(z.text))
    const f = Number(s(t.fehlerZeile))
    const marke = `Rätsel ${nr}, Lösung ${k + 1}`
    if (zeilen.length < 3 || zeilen.length > 9) return void probleme.push(`${marke}: 3 bis 9 Zeilen nötig (geliefert: ${zeilen.length}).`)
    if (!Number.isInteger(f) || f < 1 || f > zeilen.length) return void probleme.push(`${marke}: Die Fehlerzeile „${s(t.fehlerZeile)}" gibt es nicht.`)
    // Alle Zeilen außer der Fehlerzeile müssen nachrechenbar stimmen
    const falsch = zeilen.map((z, i) => ({ z, i })).filter(({ z, i }) => i + 1 !== f && s(z.rechnung) && s(z.ergebnis) && !stimmt(s(z.rechnung), s(z.ergebnis)))
    if (falsch.length)
      return void probleme.push(
        `${marke}: Zeile ${falsch.map(({ i }) => i + 1).join(', ')} rechnet falsch, ist aber nicht als Fehlerzeile angegeben (${falsch
          .map(({ z }) => `${s(z.rechnung)} ≠ ${s(z.ergebnis)}`)
          .join('; ')}).`
      )
    const text = `**Lösung ${k + 1}:** ${s(t.aufgabe)}\n\n${zeilen.map((z, i) => `**Zeile ${i + 1}:** ${zeige(z.text)}`).join('\n\n')}`
    const answer = { ...emptyAnswer('gapText'), gapText: `Der Fehler steckt in Zeile [[${f}]].` }
    bloecke.push(aufgabe(text, answer, `Fehler in Zeile ${f}: ${s(t.erklaerung)}`, 'finde'))
    ziffern.push(f)
    herleitung.push(`Lösung ${k + 1}: Zeile ${f} – ${s(t.erklaerung)}`)
  })
  if (ziffern.length < 3) probleme.push(`Rätsel ${nr}: Es braucht drei gültige vorgerechnete Lösungen (gültig: ${ziffern.length}).`)
  return {
    bloecke,
    code: ziffern.join(''),
    herleitung: herleitung.join(' · '),
    schritte: [
      'Prüft die drei vorgerechneten Lösungen Zeile für Zeile. In jeder steckt genau ein Fehler – die Zeilen danach rechnen mit dem falschen Wert weiter.',
      'Die Nummer der Zeile, in der der Fehler ENTSTEHT, ist eine Ziffer des Codes.',
      'Lösung 1 ergibt die erste Ziffer, Lösung 2 die zweite, Lösung 3 die dritte.'
    ],
    probleme
  }
}

const BUCHSTABE = /^[A-ZÄÖÜ]$/

function baueSortieren(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const wort = s(r.loesungswort).toUpperCase().replace(/ß/g, 'SS')
  const karten = (r.karten ?? []).map((k) => ({ text: s(k.text), rechnung: s(k.rechnung), wert: rechne(s(k.rechnung)) }))
  const marke = `Rätsel ${nr} (Sortieren)`
  if (wort.length < 4 || wort.length > 8 || ![...wort].every((c) => BUCHSTABE.test(c)))
    probleme.push(`${marke}: Das Lösungswort „${wort}" ist ungeeignet (4–8 Buchstaben A–Z).`)
  if (karten.length !== wort.length) probleme.push(`${marke}: ${karten.length} Karten für ${wort.length} Buchstaben.`)
  const unklar = karten.filter((k) => k.wert === null)
  if (unklar.length) probleme.push(`${marke}: Rechnungen nicht auswertbar: ${unklar.map((k) => `„${k.rechnung}"`).join(', ')}.`)
  const sortiert = [...karten].filter((k) => k.wert !== null).sort((a, b) => a.wert! - b.wert!)
  for (let i = 1; i < sortiert.length; i++)
    if (Math.abs(sortiert[i].wert! - sortiert[i - 1].wert!) < 1e-9) probleme.push(`${marke}: Zwei Karten haben denselben Wert (${deZahl(sortiert[i].wert!)}).`)
  if (probleme.length) return { bloecke: [], code: '', herleitung: '', schritte: [], probleme }
  ohneZahlen(marke, karten, probleme)
  const items = sortiert.map((k, i) => `**${wort[i]}**  ${zeige(k.text)}`)
  const anzeige = shuffle(
    items.map((_, i) => i),
    rng
  )
  // Nicht zufällig schon richtig geordnet
  if (anzeige.every((x, i) => x === i)) anzeige.reverse()
  const answer = { ...emptyAnswer('ordering'), items, displayOrder: anzeige }
  return {
    bloecke: [
      aufgabe(
        'Berechnet den Wert jeder Karte und ordnet die Karten vom kleinsten zum größten Wert. Tragt die Reihenfolge (1, 2, 3 …) in die Kästchen ein.',
        answer,
        sortiert.map((k, i) => `${i + 1}. ${wort[i]}: ${k.rechnung} = ${deZahl(k.wert!)}`).join('\n'),
        'ordne'
      )
    ],
    code: wort,
    herleitung: sortiert.map((k, i) => `${wort[i]} = ${deZahl(k.wert!)}`).join(' < '),
    schritte: [
      'Berechnet für jede Karte ihren Wert.',
      'Ordnet die Karten vom kleinsten zum größten Wert.',
      'Lest die Buchstaben in dieser Reihenfolge: Sie ergeben das Lösungswort – das ist euer Code.'
    ],
    probleme
  }
}

function baueLuecken(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Lückentext)`
  const saetze = (r.saetze ?? []).map(s).filter((x) => (x.match(/\[\[[^\]]+\]\]/g) ?? []).length === 1)
  const woerter = saetze.map((x) => /\[\[([^\]]+)\]\]/.exec(x)![1].trim())
  if (saetze.length < 4) probleme.push(`${marke}: Zu wenige Merksätze mit genau einer Lücke (${saetze.length}, nötig 4–7).`)
  if (new Set(woerter.map((w) => w.toLowerCase())).size < woerter.length) probleme.push(`${marke}: Ein Fachbegriff steht in mehreren Lücken.`)
  const ablenker = [...new Set((r.ablenker ?? []).map(s).filter((a) => a && !woerter.some((w) => w.toLowerCase() === a.toLowerCase())))].slice(0, 3)
  if (probleme.length) return { bloecke: [], code: '', herleitung: '', schritte: [], probleme }
  // Zahlen je Begriff: verschieden, die Summe der richtigen ist dreistellig
  const alle = [...woerter, ...ablenker]
  const obergrenze = Math.max(30, Math.min(180, Math.floor(900 / woerter.length)))
  let zahlen: number[] = []
  for (let versuch = 0; versuch < 200; versuch++) {
    const menge = new Set<number>()
    while (menge.size < alle.length) menge.add(11 + Math.floor(rng() * (obergrenze - 10)))
    zahlen = [...menge]
    const summe = zahlen.slice(0, woerter.length).reduce((a, b) => a + b, 0)
    if (summe >= 100 && summe <= 999) break
  }
  const richtige = zahlen.slice(0, woerter.length)
  const summe = richtige.reduce((a, b) => a + b, 0)
  const kasten = alle.map((w, i) => `${w} ⟨${zahlen[i]}⟩`).sort((a, b) => a.localeCompare(b, 'de'))
  const lueckentext = saetze.map((x, i) => `${i + 1}. ${x}`).join('\n')
  const rechnung = `Rechnung: ${richtige.map((z) => `[[${z}]]`).join(' + ')} = [[${summe}]]`
  return {
    bloecke: [
      aufgabe(
        `Setzt die Fachbegriffe aus dem Wortkasten in die Lücken ein.${
          ablenker.length ? ` ${ablenker.length === 1 ? 'Ein Begriff bleibt' : `${['', '', 'Zwei', 'Drei'][ablenker.length]} Begriffe bleiben`} übrig.` : ''
        }`,
        { ...emptyAnswer('gapText'), gapText: lueckentext },
        woerter.join(', '),
        'ergänze'
      ),
      aufgabe(
        'Tragt die Zahlen, die hinter den eingesetzten Begriffen stehen, in der Reihenfolge der Sätze in die Rechnung ein und rechnet aus.',
        { ...emptyAnswer('gapText'), gapText: rechnung },
        `${richtige.join(' + ')} = ${summe}`,
        'berechne'
      )
    ],
    code: String(summe),
    herleitung: `${woerter.map((w, i) => `${w} (${richtige[i]})`).join(' + ')} = ${summe}`,
    kasten,
    schritte: [
      'Setzt die Fachbegriffe aus dem Wortkasten in die Merksätze ein.',
      'Hinter jedem Begriff steht eine Zahl. Tragt die Zahlen in der Reihenfolge der Sätze in die Rechnung ein.',
      'Das Ergebnis der Rechnung ist euer Code.'
    ],
    probleme
  }
}

/**
 * Die Antwort der KI → Bausteine der Mappe. Rein und prüfbar: `probleme` nennt alles, was das Programm nicht
 * bestätigen konnte (ungültige Rätsel fehlen dann bzw. sind unvollständig) – der Erzeuger fragt damit einmal nach.
 */
export function escapeBloecke(
  meta: WorksheetMeta,
  setup: EscapeSetup,
  d: EscapeAntwort,
  seed?: number
): { bloecke: WsBlock[]; probleme: string[]; titel: string } {
  const rng = createRng(seed ?? Math.floor(Math.random() * 2 ** 31))
  const formen = escapeReihenfolge(setup.formen)
  const probleme: string[] = []
  const raetsel = d.raetsel ?? []
  const einstieg: EscapeBlock = {
    id: newId(),
    type: 'escape',
    rolle: 'einstieg',
    title: s(d.geschichte?.titel) || 'Einstieg',
    text: s(d.geschichte?.text),
    steckbrief: {
      dauer: escapeDauer(formen.length),
      gruppe: setup.gruppe || '2–4',
      vorkenntnisse: s(d.vorkenntnisse),
      ziel: meta.sheetType === 'wiederholung' ? 'Wiederholung' : meta.sheetType === 'erarbeitung' ? 'Anwendung' : 'Festigung'
    }
  }
  if (!einstieg.text) probleme.push('Die Einstiegsgeschichte fehlt.')
  const bloecke: WsBlock[] = [einstieg]
  formen.forEach((form, i) => {
    const nr = i + 1
    // Das Rätsel dieser Form (die KI soll die Reihenfolge einhalten; sonst das erste unbenutzte dieser Form)
    const r = raetsel[i]?.form === form ? raetsel[i] : raetsel.find((x, k) => x.form === form && k >= i)
    if (!r) return void probleme.push(`Rätsel ${nr} (${formInfo(form).label}) fehlt in der Antwort.`)
    const bauer: Record<EscapeForm, () => Gebaut> = {
      tabelle: () => baueTabelle(r, nr, rng),
      fehler: () => baueFehler(r, nr),
      sortieren: () => baueSortieren(r, nr, rng),
      luecken: () => baueLuecken(r, nr, rng),
      domino: () => baueDomino(r, nr, rng),
      trio: () => baueTrio(r, nr, rng),
      ausmal: () => baueAusmal(r, nr, rng),
      punkte: () => bauePunkte(r, nr, rng),
      verteilt: () => baueVerteilt(r, nr)
    }
    const g = bauer[form]()
    probleme.push(...g.probleme)
    const kopf: EscapeBlock = {
      id: newId(),
      type: 'escape',
      rolle: 'raetsel',
      title: s(r.titel) || formInfo(form).label,
      // Absätze (Leerzeile) – ein einfacher Zeilenwechsel liefe im Text zu einem Absatz zusammen
      text: [s(r.einleitung), ...g.schritte.map((x, k) => `**Schritt ${k + 1}:** ${x}`)].filter(Boolean).join('\n\n'),
      form,
      code: g.code,
      herleitung: g.herleitung,
      ...(g.kasten ? { kasten: g.kasten } : {}),
      pageBreakBefore: true,
      ...(g.probleme.length ? { warnings: g.probleme.map((p) => `[Escape] ${p}`) } : {})
    }
    const hilfen: ScaffoldBlock = {
      id: newId(),
      type: 'scaffold',
      variant: 'hilfekarten',
      title: `Rätsel ${nr}: ${kopf.title}`,
      items: [s(r.tipp1), s(r.tipp2)].filter(Boolean)
    }
    const schloss: EscapeBlock = { id: newId(), type: 'escape', rolle: 'schloss', title: '', text: '' }
    const material: EscapeBlock[] = g.material
      ? [{ id: newId(), type: 'escape', rolle: 'material', title: kopf.title, text: '', form, material: g.material }]
      : []
    bloecke.push(kopf, ...material, ...g.bloecke, ...(hilfen.items.length ? [hilfen] : []), schloss)
  })
  return { bloecke, probleme, titel: s(d.titel) }
}

// ---------- Kette (für Darstellung, Lösungsteil und Word) ----------

export interface EscapeGlied {
  /** Nummer des Rätsels ab 1 */
  nr: number
  /** Kennung des Rätsel-Kopfs */
  raetselId: string
  titel: string
  form?: EscapeForm
  code: string
  herleitung: string
  /** Code, der dieses Rätsel öffnet (Code des vorigen); fehlt beim Starträtsel */
  oeffnetMit?: string
  /** Letztes Rätsel: sein Code ist der Abschlusscode */
  letztes: boolean
}

/** Die Kette eines Blattes: je Baustein (Rätsel-Kopf UND Schloss) sein Glied; dazu alle Glieder der Reihe nach */
export function escapeKette(bloecke: WsBlock[]): { je: Map<string, EscapeGlied>; glieder: EscapeGlied[] } {
  const je = new Map<string, EscapeGlied>()
  const glieder: EscapeGlied[] = []
  let aktuell: EscapeGlied | null = null
  for (const b of bloecke) {
    if (b.type !== 'escape') continue
    if (b.rolle === 'raetsel') {
      aktuell = {
        nr: glieder.length + 1,
        raetselId: b.id,
        titel: b.title,
        form: b.form,
        code: s(b.code).replace(/\s+/g, '').toUpperCase(),
        herleitung: s(b.herleitung),
        oeffnetMit: glieder.length ? glieder[glieder.length - 1].code : undefined,
        letztes: false
      }
      glieder.push(aktuell)
      je.set(b.id, aktuell)
    } else if (b.rolle === 'schloss' && aktuell) je.set(b.id, aktuell)
  }
  if (glieder.length) glieder[glieder.length - 1].letztes = true
  return { je, glieder }
}

/** Feste Hinweise zum Ablauf für die Lehrkraft (Lösungsteil) */
export const ESCAPE_ABLAUF = [
  'Vorbereitung: Einstieg und jedes Rätsel getrennt ausdrucken (jedes Rätsel beginnt auf einer neuen Seite). Die Blätter eines Rätsels in einen Umschlag stecken und den Umschlag mit dem Code beschriften, der ihn öffnet (siehe Übersicht). Hilfekarten ausschneiden und je Rätsel bereitlegen.',
  'Start: Die Gruppen lesen den Einstieg und bekommen das Starträtsel.',
  'Code prüfen: Eine Gruppe nennt ihren Code. Stimmt er, bekommt sie den Umschlag mit diesem Code. Stimmt er nicht, nur „leider falsch" sagen – falsch gerechnet ergibt keine sinnvolle Ziffer, die Gruppe sucht selbst.',
  'Hilfekarten: Auf Nachfrage zuerst Tipp 1 (Denkanstoß), erst danach Tipp 2.',
  'Abschluss: Der Code des letzten Rätsels öffnet das Zahlenschloss (oder wird der Lehrkraft genannt). Danach kurz besprechen, welche Fehler die Ablenker zeigen.'
]
