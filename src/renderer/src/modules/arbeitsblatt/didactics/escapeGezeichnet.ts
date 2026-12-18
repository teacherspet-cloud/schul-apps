/**
 * Escape Room, Etappe 2 (17.12.2026): gezeichnete Rätselformen auf Papier – Domino, Graph-Term-Situation (Trios),
 * Ausmalbild, Punktebild und verteiltes Wissen. Abgestimmt in der Sitzung (Gedächtnis „Escape Room 17.12.2026").
 *
 * Wie in Etappe 1 liefert die KI nur Inhalte (Aufgaben, Rechnungen als Ausdrücke, Terme, Situationen, Infokarten).
 * Alles, was den Code ergibt, setzt das PROGRAMM: Kettenreihenfolge und Buchstaben der Dominokarten, die Graphen (aus
 * dem Term gezeichnet) und ihre Ziffern, die Ziffern im Ausmalbild, die Punkte im Punktebild. Es rechnet jede
 * Rechnung nach; was nicht stimmt, geht als Befund einmal an die KI zurück (generation/escapeBlatt.ts).
 *
 * EIGENE ENTSCHEIDUNGEN (17.12.2026, der Lehrkraft berichtet):
 *  - Domino: [START | Aufgabe 1] → [Ergebnis 1 | Aufgabe 2] → … → [Ergebnis n | ZIEL]; Buchstaben auf den Karten mit
 *    Aufgabe, in Legereihenfolge = Lösungswort (Code ist ein Wort).
 *  - Trio: Code = Ziffern der passenden Graphen in der Reihenfolge der Terme; die Situationen ordnen die Gruppen mit zu
 *    (Aufgabe mit Lücken, im Lösungsteil geprüft). Ein Ablenker-Graph ohne Term ist erlaubt.
 *  - Ausmalbild: der Code (dreistellig, vom Programm gewählt) steht als Pixelziffern in einem Zahlenraster; Felder mit
 *    richtigen Ergebnissen werden ausgemalt, die anderen tragen typische Fehlergebnisse.
 *  - Punktebild: je Ziffer ein Feld; die Punkte tragen Ergebnisse, in Aufgabenreihenfolge verbunden entsteht die
 *    Ziffer. Nur Ziffern, die sich in EINEM Zug zeichnen lassen (1, 2, 4, 5, 6, 7, 9), dazu Ablenkerpunkte.
 *  - Verteiltes Wissen: 3–4 Infokarten (Person A–D), nur vorlesen; jede Zahl der Rechnung muss auf einer Karte stehen.
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { AUFGABEN_ARTEN } from './escapeQualitaet'
import { shuffle, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeFenster, EscapeMaterial } from '../model/types'
import type { EscapeRaetselAntwort } from './escape'
import { aufgabe, s, termWert, zahlenFehlen, zeige, type Gebaut } from './escapeBasis'
import { deZahl, ganz, rechne } from './escapeRechnen'

// ---------- KI-Auftrag ----------

const REGELN_EXP = {
  domino:
    'FORM domino: Ein Lösungswort (loesungswort, ein THEMENFERNES Alltagswort mit 5–7 Buchstaben, nur A–Z, Ä, Ö, Ü – kein Fachbegriff, nichts aus der Geschichte, damit man es nicht erraten kann) und GENAU so viele kurze Aufgaben (karten) wie das Wort Buchstaben hat. Jede Aufgabe: was auf der Karte steht (text, kurz – sie passt auf eine halbe Dominokarte, z. B. „50 · 3^2" oder „Start 50, ×3 je Stunde: nach 2 h") und die Rechnung, die ihr Ergebnis ergibt (rechnung, z. B. „50 · 3^2"). WICHTIG: Der Text enthält ALLE Zahlen, die man zum Rechnen braucht (Startwert, Faktor oder Prozentsatz, Zeit) – die Rechnung selbst sehen die Lernenden NICHT. Falsch: „Berechne den Bestand nach 2 Schritten." Richtig: „200 Zellen, +50 % je Stunde: Bestand nach 2 h" oder „50 · 3²". Alle Ergebnisse sind GANZE Zahlen und verschieden. Die App baut daraus die Dominokette (START → Aufgabe → Ergebnis der Aufgabe auf der nächsten Karte → … → ZIEL) und setzt die Buchstaben.',
  trio: 'FORM trio (Graph – Term – Situation): GENAU DREI Trios (trios). Jedes Trio: ein Funktionsterm in x (term, Schulschreibweise, z. B. „100 · 1,5^x") und eine kurze Sachsituation (situation, 1–2 Sätze), die genau zu diesem Term passt, ihn aber nicht wörtlich nennt. Dazu GENAU EIN Ablenker-Term (ablenker, ein Term, zu dem es keine Situation gibt – z. B. ein naheliegender Verwechsler). Beschriftung der Achsen (achsen.x z. B. „Zeit in Stunden", achsen.y z. B. „Bestand"). WICHTIG: Alle vier Terme sind für x von 0 bis 6 positiv und liegen in DERSELBEN Größenordnung (z. B. alle zwischen 0 und 1000), damit man ihre Graphen im selben Koordinatensystem unterscheiden kann; sie unterscheiden sich deutlich im Startwert ODER im Faktor (Wachstum/Abnahme). Höchstens ZWEI der vier Terme nehmen ab, und abnehmende Terme unterscheiden sich im Startwert um mindestens ein Drittel (abnehmende Graphen laufen sonst dicht nebeneinander am Boden). Die App zeichnet die Graphen selbst aus den Termen.',
  ausmal:
    'FORM ausmal (Ausmalbild): 6–8 kurze Rechenaufgaben (kurzaufgaben). Jede: Aufgabentext (text, kurz, mit allen Zahlen); WICHTIG: Der Text enthält ALLE Zahlen, die man zum Rechnen braucht (Startwert, Faktor oder Prozentsatz, Zeit) – die Rechnung selbst sehen die Lernenden NICHT. Falsch: „Berechne den Bestand nach 2 Schritten." Richtig: „200 Zellen, +50 % je Stunde: Bestand nach 2 h" oder „50 · 3²". Dazu die Rechnung (rechnung, z. B. „200 · 1,5^2") und eine TYPISCHE FEHLRECHNUNG zu dieser Aufgabe (fehlrechnung, z. B. „200 · 0,5^2" oder „200 · 1,5 · 2" – ein Denkfehler, der ein anderes Ergebnis ergibt). Alle richtigen Ergebnisse sind GANZE Zahlen, verschieden und höchstens fünfstellig; die Fehlergebnisse unterscheiden sich von allen richtigen Ergebnissen. Die App versteckt damit den Code in einem Zahlenbild.',
  punkte:
    'FORM punkte (Punktebild): 14–16 kurze Rechenaufgaben (kurzaufgaben), z. B. Potenzen berechnen oder Bestände nach wenigen Schritten. Jede: text (kurz, mit allen Zahlen – z. B. „3^4" oder „64 · 0,5^2"), rechnung und eine typische fehlrechnung (wie beim Ausmalbild). WICHTIG: Der Text enthält ALLE Zahlen, die man zum Rechnen braucht (Startwert, Faktor oder Prozentsatz, Zeit) – die Rechnung selbst sehen die Lernenden NICHT. Falsch: „Berechne den Bestand nach 2 Schritten." Richtig: „200 Zellen, +50 % je Stunde: Bestand nach 2 h" oder „50 · 3²". Alle richtigen Ergebnisse sind GANZE Zahlen, VERSCHIEDEN und höchstens vierstellig; die Fehlergebnisse unterscheiden sich von allen richtigen Ergebnissen. Die App verteilt die Ergebnisse als Punkte, die verbunden Ziffern ergeben.',
  verteilt:
    'FORM verteilt (verteiltes Wissen): EINE Sachaufgabe, deren Angaben auf 3 oder 4 Infokarten verteilt sind (infokarten, je 1–2 Sätze; jede Karte enthält eine Angabe, die zur Lösung nötig ist – eine Karte darf zusätzlich eine überflüssige Angabe enthalten). Dazu die Frage (frage), die man nur mit ALLEN Karten beantworten kann, und die vollständige Rechnung als EIN Ausdruck (rechnung, z. B. „250 · 1,2^3"). Das Ergebnis ist eine GANZE Zahl zwischen 10 und 9999. Jede Zahl der Rechnung steht auf einer der Karten.'
} as const

/**
 * Dieselben Regeln für jedes andere Thema (18.12.2026, Praxislauf mit zufälligen Themen): Beispiele ohne Wachstum, die
 * Inhalte kommen allein aus Thema und Klasse. Das Graph-Trio gibt es nur bei Funktionsthemen (escapeFormPasst).
 */
const REGELN_ALLG = {
  domino:
    'FORM domino: Ein Lösungswort (loesungswort, ein THEMENFERNES Alltagswort mit 5–7 Buchstaben, nur A–Z, Ä, Ö, Ü – kein Fachbegriff, nichts aus der Geschichte, damit man es nicht erraten kann) und GENAU so viele kurze Aufgaben (karten) wie das Wort Buchstaben hat. Jede Aufgabe übt das THEMA: was auf der Karte steht (text, kurz – sie passt auf eine halbe Dominokarte) und die Rechnung, die ihr Ergebnis ergibt (rechnung). WICHTIG: Der Text enthält ALLE Zahlen, die man braucht – die Rechnung selbst sehen die Lernenden NICHT, und der Text schreibt sie auch nicht hin. Alle Ergebnisse sind GANZE Zahlen und verschieden. Die App baut daraus die Dominokette (START → Aufgabe → Ergebnis der Aufgabe auf der nächsten Karte → … → ZIEL) und setzt die Buchstaben.',
  trio: 'FORM trio (Graph – Term – Situation): GENAU DREI Trios (trios). Jedes Trio: ein Funktionsterm in x, wie ihn die Klasse zum Thema kennt (term, Schulschreibweise), und eine kurze Sachsituation (situation, 1–2 Sätze), die genau zu diesem Term passt, ihn aber nicht wörtlich nennt. Dazu GENAU EIN Ablenker-Term (ablenker, ein naheliegender Verwechsler ohne Situation). Beschriftung der Achsen (achsen.x, achsen.y). WICHTIG: Alle vier Terme sind für x von 0 bis 6 positiv und liegen in DERSELBEN Größenordnung, damit man ihre Graphen im selben Koordinatensystem unterscheiden kann; sie unterscheiden sich deutlich im Wert bei x = 0 ODER in der Änderung. Die App zeichnet die Graphen selbst aus den Termen.',
  ausmal:
    'FORM ausmal (Ausmalbild): 6–8 kurze Aufgaben zum THEMA (kurzaufgaben). Jede: Aufgabentext (text, kurz, mit allen Zahlen; die Rechnung selbst steht NICHT im Text), dazu die Rechnung (rechnung) und eine TYPISCHE FEHLRECHNUNG zu dieser Aufgabe (fehlrechnung – ein Denkfehler des Themas, der ein anderes Ergebnis ergibt). Alle richtigen Ergebnisse sind GANZE Zahlen, verschieden und höchstens fünfstellig; die Fehlergebnisse unterscheiden sich von allen richtigen Ergebnissen. Die App versteckt damit den Code in einem Zahlenbild.',
  punkte:
    'FORM punkte (Punktebild): 14–16 kurze Aufgaben zum THEMA (kurzaufgaben). Jede: text (kurz, mit allen Zahlen; die Rechnung selbst steht NICHT im Text – ein reiner Rechenausdruck als Aufgabe ist erlaubt), rechnung und eine typische fehlrechnung (wie beim Ausmalbild). Alle richtigen Ergebnisse sind GANZE Zahlen, VERSCHIEDEN und höchstens vierstellig; die Fehlergebnisse unterscheiden sich von allen richtigen Ergebnissen. Die App verteilt die Ergebnisse als Punkte, die verbunden Ziffern ergeben.',
  verteilt:
    'FORM verteilt (verteiltes Wissen): EINE Sachaufgabe zum THEMA, deren Angaben auf 3 oder 4 Infokarten verteilt sind (infokarten, je 1–2 Sätze; jede Karte enthält eine Angabe, die zur Lösung nötig ist – eine Karte darf zusätzlich eine überflüssige Angabe enthalten). Dazu die Frage (frage), die man nur mit ALLEN Karten beantworten kann, und die vollständige Rechnung als EIN Ausdruck (rechnung). Das Ergebnis ist eine GANZE Zahl zwischen 10 und 9999. Jede Zahl der Rechnung steht auf einer der Karten.'
} as const

export const GEZEICHNET_REGELN = REGELN_EXP
/** Regeln je Form – Wachstumsthema mit seinen Beispielen, sonst themenneutral */
export const gezeichnetRegeln = (exp: boolean): Record<keyof typeof REGELN_EXP, string> => (exp ? REGELN_EXP : REGELN_ALLG)

export type GezeichneteForm = keyof typeof GEZEICHNET_REGELN

/** Zusätzliche Felder je Rätsel im Antwortschema (strict: immer vorhanden, für andere Formen leer) */
export const GEZEICHNET_SCHEMA_FELDER = {
  trios: arr(obj({ term: str(), situation: str() }), 'trio: genau drei Trios, sonst leer'),
  achsen: obj({ x: str('trio: Beschriftung der x-Achse, sonst leer'), y: str('trio: Beschriftung der y-Achse, sonst leer') }),
  kurzaufgaben: arr(
    obj({
      text: str(),
      rechnung: str(),
      fehlrechnung: str(),
      art: enumOf([...AUFGABEN_ARTEN]),
      bezug: str('Nummer eines FRÜHEREN Rätsels, dessen Wert die Aufgabe braucht, sonst leer')
    }),
    'ausmal/punkte/lochschablone: kurze Rechenaufgaben, sonst leer'
  ),
  infokarten: arr(str(), 'verteilt: Infokarten, sonst leer'),
  frage: str('verteilt: die Frage, sonst leer'),
  rechnung: str('verteilt: die ganze Rechnung als ein Ausdruck, sonst leer'),
  art: enumOf([...AUFGABEN_ARTEN]),
  bezug: str('verteilt: Nummer eines FRÜHEREN Rätsels, dessen Wert gebraucht wird, sonst leer')
}

export interface GezeichnetAntwort {
  trios?: { term?: string; situation?: string }[]
  achsen?: { x?: string; y?: string }
  kurzaufgaben?: { text?: string; rechnung?: string; fehlrechnung?: string; art?: string; bezug?: string }[]
  infokarten?: string[]
  frage?: string
  rechnung?: string
  art?: string
  bezug?: string
}

// ---------- Hilfen ----------

const BUCHSTABE = /^[A-ZÄÖÜ]$/
const ROEMISCH = ['I', 'II', 'III', 'IV', 'V', 'VI']
/** Ganze Ergebnisse runden (250 · 1,2^3 ergibt im Rechner 431,99999…) */
const glatt = (w: number | null): number | null => (w !== null && ganz(w) ? Math.round(w) : w)
const leer = (probleme: string[]): Gebaut => ({ bloecke: [], code: '', herleitung: '', schritte: [], probleme })

/** Eine „schöne" Schrittweite (1, 2, 2,5, 5 · 10^k) für etwa `teile` Abschnitte bis `max` */
export function schoeneTeilung(max: number, teile = 5): { step: number; top: number } {
  const roh = Math.max(max, 1e-9) / teile
  const p = 10 ** Math.floor(Math.log10(roh))
  const step = [1, 2, 2.5, 5, 10].map((f) => f * p).find((x) => x >= roh - 1e-12)!
  return { step, top: Math.ceil(max / step - 1e-9) * step }
}

/** Kurze Aufgaben auswerten: richtige Werte (müssen ganz und verschieden sein) und Fehlwerte (nicht unter den richtigen) */
function kurz(r: EscapeRaetselAntwort & GezeichnetAntwort, marke: string, mindestens: number, probleme: string[]) {
  const roh = (r.kurzaufgaben ?? []).map((k) => ({
    text: s(k.text),
    rechnung: s(k.rechnung),
    wert: glatt(rechne(s(k.rechnung))),
    fehl: glatt(rechne(s(k.fehlrechnung)))
  }))
  const gut = roh.filter((k) => k.text && k.wert !== null && ganz(k.wert) && k.wert > 0)
  const schlecht = roh.filter((k) => !gut.includes(k))
  if (schlecht.length)
    probleme.push(`${marke}: ${schlecht.length} Aufgabe(n) ohne glattes, positives Ergebnis (${schlecht.map((k) => `„${k.rechnung}"`).join(', ')}).`)
  const gesehen = new Set<number>()
  const eindeutig = gut.filter((k) => (gesehen.has(k.wert!) ? false : (gesehen.add(k.wert!), true)))
  if (eindeutig.length < gut.length) probleme.push(`${marke}: Mehrere Aufgaben haben dasselbe Ergebnis – die Ergebnisse müssen verschieden sein.`)
  if (eindeutig.length < mindestens) probleme.push(`${marke}: Zu wenige brauchbare Aufgaben (${eindeutig.length}, nötig mindestens ${mindestens}).`)
  // Zahlen im Text, Art und Bezüge prüft escapeBloecke zentral (escapeQualitaet.ts)
  const richtige = new Set(eindeutig.map((k) => k.wert!))
  const fehl = [...new Set(roh.map((k) => k.fehl).filter((f): f is number => f !== null && ganz(f) && f > 0 && !richtige.has(f)))]
  return { aufgaben: eindeutig.map((k) => ({ text: k.text, rechnung: k.rechnung, wert: k.wert! })), fehl }
}

/** Aufgabentexte ohne die Zahlen ihrer Rechnung melden (die Lernenden sehen nur den Text) – gebaut wird trotzdem */
export function ohneZahlen(marke: string, liste: { text: string; rechnung: string }[], probleme: string[]): void {
  const leer0 = liste.flatMap((k, i) => {
    const fehlt = zahlenFehlen([k.text], k.rechnung)
    return fehlt.length ? [`Nr. ${i + 1} „${k.text}" (es fehlt: ${fehlt.join(', ')})`] : []
  })
  if (leer0.length) probleme.push(`${marke}: Im Aufgabentext fehlen Zahlen der Rechnung – so ist die Aufgabe nicht lösbar: ${leer0.join('; ')}.`)
}

/** Fehlwerte auffüllen, wenn die KI zu wenige brauchbare geliefert hat (naheliegende Verwechsler, nie ein richtiger Wert) */
function fehlAuffuellen(fehl: number[], richtige: number[], mindestens: number): number[] {
  const out = [...fehl]
  const belegt = new Set([...richtige, ...fehl])
  for (const r of richtige) {
    for (const f of [r * 2, Math.round(r * 1.1), r + 10, r - 10, Math.round(r / 2)]) {
      if (out.length >= mindestens) return out
      if (f > 0 && Number.isInteger(f) && !belegt.has(f)) {
        out.push(f)
        belegt.add(f)
      }
    }
  }
  return out
}

/** Liste kurzer Aufgaben als Lückentext („1. text = ___") */
const aufgabenListe = (liste: { text: string; wert: number }[], start = 1): string =>
  liste.map((k, i) => `${i + start}. ${zeige(k.text)} = [[${deZahl(k.wert)}]]`).join('\n')

// ---------- Domino ----------

export function baueDomino(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Domino)`
  const wort = s(r.loesungswort).toUpperCase().replace(/ß/g, 'SS')
  const karten = (r.karten ?? []).map((k) => ({ text: s(k.text), rechnung: s(k.rechnung), wert: glatt(rechne(s(k.rechnung))) }))
  if (wort.length < 4 || wort.length > 8 || ![...wort].every((c) => BUCHSTABE.test(c)))
    probleme.push(`${marke}: Das Lösungswort „${wort}" ist ungeeignet (4–8 Buchstaben A–Z).`)
  if (karten.length !== wort.length) probleme.push(`${marke}: ${karten.length} Aufgaben für ${wort.length} Buchstaben.`)
  const unklar = karten.filter((k) => k.wert === null || !ganz(k.wert))
  if (unklar.length) probleme.push(`${marke}: Rechnungen ohne glattes Ergebnis: ${unklar.map((k) => `„${k.rechnung}"`).join(', ')}.`)
  if (new Set(karten.map((k) => k.wert)).size < karten.length)
    probleme.push(`${marke}: Zwei Aufgaben haben dasselbe Ergebnis – die Kette wäre nicht eindeutig.`)
  if (probleme.length) return leer(probleme)
  // Kette: Karte i trägt links das Ergebnis der Aufgabe davor (Karte 0: START), rechts Aufgabe i (letzte Karte: ZIEL)
  const kette = [
    ...karten.map((k, i) => ({ links: i === 0 ? 'START' : deZahl(karten[i - 1].wert!), rechts: k.text, buchstabe: wort[i] })),
    { links: deZahl(karten[karten.length - 1].wert!), rechts: 'ZIEL', buchstabe: '' }
  ]
  const anzeige = shuffle(
    kette.map((_, i) => i),
    rng
  )
  if (anzeige.every((x, i) => x === i)) anzeige.reverse()
  const material: EscapeMaterial = { art: 'domino', karten: anzeige.map((i) => kette[i]), kette: kette.map((_, i) => anzeige.indexOf(i)) }
  return {
    bloecke: [],
    material,
    code: wort,
    herleitung: `START → ${karten.map((k, i) => `${wort[i]} (${k.rechnung} = ${deZahl(k.wert!)})`).join(' → ')} → ZIEL`,
    schritte: [
      'Schneidet die Dominokarten aus. Beginnt mit der Karte START und rechnet die Aufgabe auf ihrer rechten Hälfte.',
      'Legt die Karte an, auf deren linker Hälfte euer Ergebnis steht, und rechnet ihre Aufgabe. So geht es weiter bis ZIEL.',
      'Lest die Buchstaben in der Reihenfolge der gelegten Karten: Sie ergeben das Lösungswort – das ist euer Code.'
    ],
    probleme
  }
}

// ---------- Graph – Term – Situation ----------

export const TRIO_XMAX = 6

/** Prüft die Graphen in einem Bereich 0 … xMax: harte Fehler (nicht auswertbar, negativ) und weiche (zu dicht, flach) */
function trioFensterProbleme(terme: string[], xMax: number, marke: string): { harte: string[]; weiche: string[]; teilung?: { top: number; step: number } } {
  const harte: string[] = []
  const weiche: string[] = []
  const xs = Array.from({ length: xMax * 4 + 1 }, (_, i) => i / 4)
  const verlaeufe = terme.map((t) => xs.map((x) => termWert(t, x)))
  verlaeufe.forEach((v, i) => {
    if (v.some((y) => y === null || !Number.isFinite(y))) harte.push(`${marke}: Der Term „${terme[i]}" lässt sich nicht auswerten.`)
    else if (v.some((y) => y! < 0)) harte.push(`${marke}: Der Term „${terme[i]}" wird negativ – nur positive Bestände.`)
  })
  if (harte.length) return { harte, weiche }
  const hoechst = Math.max(...verlaeufe.flat().map((y) => y!))
  const teilung = schoeneTeilung(hoechst, 5)
  // Unterscheidbar: je zwei Graphen weichen irgendwo um mindestens 10 % der Achsenhöhe voneinander ab
  for (let a = 0; a < terme.length; a++)
    for (let b = a + 1; b < terme.length; b++) {
      const abstand = Math.max(...xs.map((_, i) => Math.abs(verlaeufe[a][i]! - verlaeufe[b][i]!)))
      if (abstand < 0.1 * teilung.top) weiche.push(`${marke}: Die Graphen von „${terme[a]}" und „${terme[b]}" sind kaum zu unterscheiden.`)
    }
  // Kaum sichtbar: ein Graph, der im ganzen Fenster unter 8 % der Achsenhöhe bleibt
  verlaeufe.forEach((v, i) => {
    if (Math.max(...v.map((y) => y!)) < 0.08 * teilung.top)
      weiche.push(`${marke}: Der Graph von „${terme[i]}" bleibt flach am Boden – die Terme liegen nicht in derselben Größenordnung.`)
  })
  return { harte, weiche, teilung }
}

export function baueTrio(r: EscapeRaetselAntwort & GezeichnetAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Graph – Term – Situation)`
  const trios = (r.trios ?? []).map((t) => ({ term: s(t.term), situation: s(t.situation) })).filter((t) => t.term && t.situation)
  const ablenker = (r.ablenker ?? []).map(s).filter(Boolean).slice(0, 1)
  if (trios.length < 3) return leer([`${marke}: Es braucht drei Trios mit Term und Situation (geliefert: ${trios.length}).`])
  // Bereich der x-Achse (17.12.2026, Befund Praxislauf: zwei abnehmende Graphen lagen bei x bis 6 zu dicht – das ganze
  // Rätsel fiel aus): erst 6, dann andere Bereiche; passt keiner, bleibt der Ablenker-Graph weg statt des ganzen Rätsels
  const versuche = [...[6, 5, 4, 7, 8, 3].map((x) => ({ xMax: x, mitAblenker: true })), ...[6, 5, 4, 7, 8, 3].map((x) => ({ xMax: x, mitAblenker: false }))]
  let gewaehlt: { terme: string[]; xMax: number; teilung: { top: number; step: number } } | null = null
  let ersteProbleme: string[] = []
  for (const v of versuche) {
    if (!v.mitAblenker && !ablenker.length) break
    const t = [...trios.slice(0, 3).map((x) => x.term), ...(v.mitAblenker ? ablenker : [])]
    const p = trioFensterProbleme(t, v.xMax, marke)
    if (!p.harte.length && !p.weiche.length) {
      gewaehlt = { terme: t, xMax: v.xMax, teilung: p.teilung! }
      break
    }
    if (p.harte.length) return leer(p.harte)
    if (!ersteProbleme.length) ersteProbleme = p.weiche
  }
  if (!gewaehlt) return leer(ersteProbleme)
  const terme = gewaehlt.terme
  const teilung = gewaehlt.teilung
  const ziffern = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng).slice(0, terme.length)
  const graphReihe = shuffle(
    terme.map((_, i) => i),
    rng
  )
  const situReihe = shuffle([0, 1, 2], rng)
  const fenster: EscapeFenster = { xMax: gewaehlt.xMax, yMax: teilung.top, yStep: teilung.step }
  const material: EscapeMaterial = {
    art: 'trio',
    fenster,
    terme: trios.slice(0, 3).map((t, i) => ({ marke: String.fromCharCode(65 + i), term: t.term })),
    graphen: graphReihe.map((i) => ({ ziffer: String(ziffern[i]), term: terme[i] })),
    situationen: situReihe.map((i, k) => ({ marke: ROEMISCH[k], text: trios[i].situation })),
    loesung: [0, 1, 2].map((i) => ({ graph: String(ziffern[i]), situation: ROEMISCH[situReihe.indexOf(i)] })),
    xName: s(r.achsen?.x) || 'x',
    yName: s(r.achsen?.y) || 'y'
  }
  const zuordnung = material.loesung.map((l, i) => `Term ${material.terme[i].marke}: Graph [[${l.graph}]], Situation [[${l.situation}]]`).join('\n')
  const code = material.loesung.map((l) => l.graph).join('')
  return {
    bloecke: [
      aufgabe(
        `Ordnet jedem Term den passenden Graphen und die passende Situation zu.${terme.length > 3 ? ' Ein Graph bleibt übrig.' : ''}`,
        { ...emptyAnswer('gapText'), gapText: zuordnung },
        zuordnung.replace(/\[\[|\]\]/g, ''),
        'ordne zu'
      )
    ],
    material,
    code,
    herleitung:
      material.loesung.map((l, i) => `${material.terme[i].marke}: ${material.terme[i].term} → Graph ${l.graph}, Situation ${l.situation}`).join(' · ') +
      (terme.length > 3 ? ` · Ablenker-Graph: ${terme[3]}` : ablenker.length ? ` · Ablenker „${ablenker[0]}" weggelassen (zu ähnlich)` : ''),
    schritte: [
      'Ordnet jedem Term (A, B, C) seinen Graphen und seine Situation zu. Achtet auf den Wert bei x = 0 und darauf, wie sich der Wert verändert (wächst er, nimmt er ab, gleichmäßig oder immer schneller?).',
      terme.length > 3 ? 'Jeder Graph trägt eine Ziffer. Ein Graph gehört zu keinem Term.' : 'Jeder Graph trägt eine Ziffer.',
      'Die Ziffern der Graphen in der Reihenfolge der Terme A, B, C ergeben euren Code.'
    ],
    probleme
  }
}

// ---------- Ausmalbild ----------

/** Ziffern als 3 × 5 Pixel (Zeile für Zeile, oben beginnend) */
export const PIXEL_ZIFFERN: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111']
}

/** Raster eines Codes: Rand, je Ziffer 3 Spalten, eine Spalte Abstand; 7 Zeilen (5 + Rand) */
export function ausmalRaster(code: string): { spalten: number; zeilen: number; farbig: boolean[] } {
  const spalten = 1 + code.length * 4
  const zeilen = 7
  const farbig = Array.from({ length: spalten * zeilen }, () => false)
  ;[...code].forEach((z, k) => {
    PIXEL_ZIFFERN[z].forEach((reihe, y) => [...reihe].forEach((p, x) => p === '1' && (farbig[(y + 1) * spalten + 1 + k * 4 + x] = true)))
  })
  return { spalten, zeilen, farbig }
}

export function baueAusmal(r: EscapeRaetselAntwort & GezeichnetAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Ausmalbild)`
  const { aufgaben, fehl } = kurz(r, marke, 5, probleme)
  if (aufgaben.length < 5) return leer(probleme)
  const richtige = aufgaben.map((a) => a.wert)
  const fehlwerte = fehlAuffuellen(fehl, richtige, 4)
  if (fehl.length < 3) probleme.push(`${marke}: Zu wenige brauchbare Fehlrechnungen (${fehl.length}) – die App hat naheliegende Verwechsler ergänzt.`)
  // Code: dreistellig, erste Ziffer nicht 0
  const code = `${1 + Math.floor(rng() * 9)}${Math.floor(rng() * 10)}${Math.floor(rng() * 10)}`
  const { spalten, zeilen, farbig } = ausmalRaster(code)
  // Jeder richtige und jeder Fehlwert soll mindestens einmal vorkommen, der Rest zufällig
  const nFarbig = farbig.filter(Boolean).length
  const fuelle = (werte: number[], n: number): number[] => {
    const out = shuffle([...werte], rng).slice(0, n)
    while (out.length < n) out.push(werte[Math.floor(rng() * werte.length)])
    return shuffle(out, rng)
  }
  const farbWerte = fuelle(richtige, nFarbig)
  const grundWerte = fuelle(fehlwerte, farbig.length - nFarbig)
  const zellen = farbig.map((f) => ({ wert: deZahl(f ? farbWerte.pop()! : grundWerte.pop()!), farbig: f }))
  return {
    bloecke: [
      aufgabe(
        'Berechnet die Aufgaben.',
        { ...emptyAnswer('gapText'), gapText: aufgabenListe(aufgaben) },
        aufgaben.map((a, i) => `${i + 1}. ${a.rechnung} = ${deZahl(a.wert)}`).join('\n'),
        'berechne'
      )
    ],
    material: { art: 'ausmal', spalten, zeilen, zellen },
    code,
    herleitung: `Ausgemalt erscheint ${code}. Richtige Ergebnisse: ${richtige.map(deZahl).join(', ')} · Fehlergebnisse im Bild: ${fehlwerte
      .map(deZahl)
      .join(', ')}`,
    schritte: [
      'Berechnet alle Aufgaben.',
      'Malt im Zahlenbild jedes Feld aus, in dem eines eurer Ergebnisse steht. Felder mit anderen Zahlen bleiben weiß.',
      'Die ausgemalten Felder zeigen eine dreistellige Zahl – das ist euer Code.'
    ],
    probleme
  }
}

// ---------- Punktebild ----------

/** Ziffern, die sich in einem Zug zeichnen lassen: Eckpunkte im Feld (x 0–2, y 0–4, y nach unten) */
export const ZUG_ZIFFERN: Record<string, [number, number][]> = {
  '1': [
    [0, 1],
    [1, 0],
    [1, 4]
  ],
  '2': [
    [0, 0],
    [2, 0],
    [2, 2],
    [0, 2],
    [0, 4],
    [2, 4]
  ],
  '4': [
    [1.5, 4],
    [1.5, 0],
    [0, 2.5],
    [2, 2.5]
  ],
  '5': [
    [2, 0],
    [0, 0],
    [0, 2],
    [2, 2],
    [2, 4],
    [0, 4]
  ],
  '6': [
    [2, 0],
    [0, 0],
    [0, 4],
    [2, 4],
    [2, 2],
    [0, 2]
  ],
  '7': [
    [0, 0],
    [2, 0],
    [0.5, 4]
  ],
  '9': [
    [2, 2],
    [0, 2],
    [0, 0],
    [2, 0],
    [2, 4],
    [0, 4]
  ]
}

const abstandZuStrecke = (px: number, py: number, [ax, ay]: [number, number], [bx, by]: [number, number]): number => {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}

export function bauePunkte(r: EscapeRaetselAntwort & GezeichnetAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Punktebild)`
  const { aufgaben, fehl } = kurz(r, marke, 9, probleme)
  if (aufgaben.length < 9) return leer(probleme)
  // Drei Ziffern, deren Eckpunkte zusammen höchstens so viele sind wie Aufgaben (erste Ziffer nicht 1 – sieht wie Strich aus)
  const ziffern = Object.keys(ZUG_ZIFFERN)
  let wahl: string[] = []
  for (let v = 0; v < 500; v++) {
    const versuch = [0, 1, 2].map(() => ziffern[Math.floor(rng() * ziffern.length)])
    const n = versuch.reduce((a, z) => a + ZUG_ZIFFERN[z].length, 0)
    if (n <= aufgaben.length && n >= Math.min(aufgaben.length, 12)) {
      wahl = versuch
      break
    }
    if (!wahl.length && n <= aufgaben.length) wahl = versuch
  }
  if (!wahl.length) return leer([`${marke}: Zu wenige Aufgaben für drei Ziffern.`])
  const fehlwerte = fehlAuffuellen(
    fehl,
    aufgaben.map((a) => a.wert),
    6
  )
  let a = 0
  let f = 0
  const verwendet: typeof aufgaben = []
  const felder = wahl.map((z) => {
    const ecken = ZUG_ZIFFERN[z]
    const punkte = ecken.map(([x, y], i) => {
      const auf = aufgaben[a++]
      verwendet.push(auf)
      return { x, y, wert: deZahl(auf.wert), nr: i + 1 }
    })
    // Zwei Ablenkerpunkte an freien Stellen (nicht auf oder dicht an einer Strecke)
    const frei: [number, number][] = []
    for (let x = 0; x <= 2; x += 0.5)
      for (let y = 0; y <= 4; y += 0.5) {
        const nah = ecken.some((p, i) => i > 0 && abstandZuStrecke(x, y, ecken[i - 1], p) < 0.45)
        if (!nah) frei.push([x, y])
      }
    for (const [x, y] of shuffle(frei, rng).slice(0, 2)) punkte.push({ x, y, wert: deZahl(fehlwerte[f++ % fehlwerte.length]), nr: 0 })
    return { punkte }
  })
  const code = wahl.join('')
  let start = 1
  const listen = felder.map((feld, k) => {
    const n = feld.punkte.filter((p) => p.nr > 0).length
    const teil = verwendet.slice(start - 1, start - 1 + n)
    const text = `**Feld ${k + 1}:**\n${aufgabenListe(teil, start)}`
    start += n
    return text
  })
  return {
    bloecke: [
      aufgabe(
        'Berechnet die Aufgaben.',
        { ...emptyAnswer('gapText'), gapText: listen.join('\n\n') },
        verwendet.map((v, i) => `${i + 1}. ${v.rechnung} = ${deZahl(v.wert)}`).join('\n'),
        'berechne'
      )
    ],
    material: { art: 'punkte', felder },
    code,
    herleitung: `Feld 1 zeigt ${wahl[0]}, Feld 2 ${wahl[1]}, Feld 3 ${wahl[2]} · Ablenkerpunkte: ${[
      ...new Set(felder.flatMap((fe) => fe.punkte.filter((p) => !p.nr).map((p) => p.wert)))
    ].join(', ')}`,
    schritte: [
      'Berechnet die Aufgaben zu Feld 1, Feld 2 und Feld 3.',
      'Verbindet in jedem Feld die Punkte mit euren Ergebnissen der Reihe nach (erste Aufgabe des Feldes zuerst). Punkte mit anderen Zahlen bleiben übrig.',
      'Jedes Feld zeigt dann eine Ziffer. Die drei Ziffern ergeben euren Code.'
    ],
    probleme
  }
}

// ---------- Verteiltes Wissen ----------

export function baueVerteilt(r: EscapeRaetselAntwort & GezeichnetAntwort, nr: number, einzel = false): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Verteiltes Wissen)`
  const karten = (r.infokarten ?? []).map(s).filter(Boolean)
  const frage = s(r.frage)
  const rechnung = s(r.rechnung)
  const wert = glatt(rechne(rechnung))
  if (karten.length < 3 || karten.length > 4) probleme.push(`${marke}: 3 oder 4 Infokarten nötig (geliefert: ${karten.length}).`)
  if (!frage) probleme.push(`${marke}: Die Frage fehlt.`)
  if (wert === null) probleme.push(`${marke}: Die Rechnung „${rechnung}" lässt sich nicht auswerten.`)
  else if (!ganz(wert) || wert < 10 || wert > 9999) probleme.push(`${marke}: Die Rechnung ergibt ${deZahl(wert)} – nötig ist eine ganze Zahl von 10 bis 9999.`)
  // Jede Zahl der Rechnung muss auf einer Karte stehen (sonst fehlt den Gruppen eine Angabe). Ein Faktor darf als
  // Prozentsatz dastehen: 1,2 ← „um 20 % mehr", 0,85 ← „um 15 % weniger".
  const zahlWert = (t: string): number => Number(t.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'))
  const aufKarten = (karten.join(' ').match(/\d+(?:\.\d{3})*(?:,\d+)?/g) ?? []).map(zahlWert)
  const nahe = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9
  const zahlen = [...new Set(rechnung.match(/\d+(?:,\d+)?/g) ?? [])].filter((z) => !['0', '1', '2', '10', '100'].includes(z))
  const fehlend = zahlen.filter((z) => {
    const v = zahlWert(z)
    return !aufKarten.some((q) => nahe(q, v) || nahe(1 + q / 100, v) || nahe(1 - q / 100, v))
  })
  // Mit Bezug auf ein früheres Rätsel oder als Umkehraufgabe prüft escapeBloecke zentral (escapeQualitaet.ts)
  const zentral = Boolean(s(r.bezug)) || ['anfang', 'faktor', 'prozent', 'zeit'].includes(s(r.art))
  if (fehlend.length && !zentral) probleme.push(`${marke}: Die Zahl(en) ${fehlend.join(', ')} der Rechnung stehen auf keiner Karte.`)
  if (probleme.length) return leer(probleme)
  const code = String(wert)
  return {
    bloecke: [
      aufgabe(
        `**Frage:** ${zeige(frage)}`,
        { ...emptyAnswer('gapText'), gapText: 'Antwort: [[' + deZahl(wert!) + ']]' },
        `${rechnung} = ${deZahl(wert!)}`,
        'berechne'
      )
    ],
    material: { art: 'verteilt', karten: karten.map((text, i) => ({ person: String.fromCharCode(65 + i), text })), ...(einzel ? { einzel: true } : {}) },
    code,
    herleitung: `${rechnung} = ${deZahl(wert!)}`,
    schritte: [
      ...(einzel
        ? [
            'Lies alle Infokarten genau. Jede Karte enthält einen Teil der Angaben.',
            'Beantworte die Frage. Du brauchst dafür die Angaben aller Karten.',
            'Das Ergebnis (ohne Einheit) ist dein Code.'
          ]
        : [
            'Schneidet die Infokarten aus. Jede Person bekommt eine Karte und liest sie vor – zeigen ist nicht erlaubt.',
            'Beantwortet gemeinsam die Frage. Ihr braucht dafür die Angaben aller Karten.',
            'Das Ergebnis (ohne Einheit) ist euer Code.'
          ])
    ],
    probleme
  }
}
