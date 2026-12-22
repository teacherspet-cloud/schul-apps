/**
 * Escape Room – Qualität (Umbau 17.12.2026 nach dem Prüfauftrag der Lehrkraft; Entscheidungen im Gedächtnis „Escape Room
 * 17.12.2026"): Die KI liefert weiter die Mathematik, das PROGRAMM prüft streng und deterministisch:
 *  - Schwierigkeit in fünf Stufen (Grundlagen … Problemlösen) mit Regeln für Aufgabenarten, Umkehraufgaben und Bezüge,
 *  - die ART jeder Rechenaufgabe (Funktionswert, Anfangswert, Faktor, Prozentsatz, Zeitpunkt) wird aus den SICHTBAREN
 *    Zahlen nachgeprüft – eine als „Zeitpunkt" ausgegebene Aufgabe muss sich aus Startwert, Faktor und Endwert lösen lassen,
 *  - Wiederholungen (gleicher Text, gleiche Zahlen, gleichförmige Rechnungen),
 *  - Wortcodes, die man aus dem Thema erraten könnte,
 *  - Geschichte gegen die tatsächliche Mechanik (kein „Teil des Codes erscheint", keine Zeitmessung, stimmige Anzahl),
 *  - Bezüge zwischen Rätseln (nur rückwärts, der Wert stammt wirklich aus dem früheren Rätsel),
 *  - Bericht für die Lehrkraft: was hart geprüft ist und was nur eingeschätzt.
 * Rein, ohne KI.
 */
import type { EscapeBericht, EscapeForm, EscapeStufe } from '../model/types'
import { sichtbareZahlen } from './escapeBasis'

/**
 * Je Stufe zwei Auftragstexte: `prompt` für exponentielles Wachstum (Referenzthema, Arten aus den Zahlen nachprüfbar),
 * `promptAllg` für jedes andere Thema (18.12.2026: Praxislauf mit zufälligen Themen – Stufe 4/5 unterschied sich dort
 * kaum von Stufe 2, und die Texte verlangten Wachstumsbegriffe).
 */
export const ESCAPE_STUFEN: { wert: EscapeStufe; name: string; beschreibung: string; prompt: string; promptAllg: string }[] = [
  {
    wert: 1,
    name: 'Grundlagen',
    beschreibung: 'Bekannte Verfahren direkt anwenden, einfache Zahlen, Lösungsweg vorgegeben, Mechanik sofort erkennbar.',
    prompt: 'STUFE 1 – GRUNDLAGEN: direkte Anwendung bekannter Verfahren, einfache Zahlen, der Lösungsweg ist vorgegeben. Funktionswerte dürfen überwiegen.',
    promptAllg:
      'STUFE 1 – GRUNDLAGEN: direkte Anwendung bekannter Verfahren, einfache Zahlen, der Lösungsweg ist vorgegeben. Direkte Aufgaben dürfen überwiegen.'
  },
  {
    wert: 2,
    name: 'Anwendung',
    beschreibung: 'Verfahren selbst wählen, einfache Sachkontexte, einzelne Umkehraufgaben.',
    prompt:
      'STUFE 2 – ANWENDUNG: Die Lernenden wählen bekannte Verfahren selbst, einfache Sachkontexte, mindestens EINE Umkehraufgabe (Anfangswert, Faktor, Prozentsatz oder Zeitpunkt bestimmen). Höchstens 70 % reine Funktionswerte.',
    promptAllg:
      'STUFE 2 – ANWENDUNG: Die Lernenden wählen bekannte Verfahren selbst, einfache Sachkontexte, mindestens EINE Umkehraufgabe (eine Ausgangsgröße ist gesucht statt des Ergebnisses). Höchstens 70 % direkte Aufgaben.'
  },
  {
    wert: 3,
    name: 'Vernetzung',
    beschreibung: 'Mehrschrittig, Wechsel Term/Tabelle/Graph, unbekannte Parameter bestimmen, ein Rätsel braucht einen Wert aus einem früheren.',
    prompt:
      'STUFE 3 – VERNETZUNG: mehrschrittige Wege, Wechsel zwischen Term, Tabelle, Graph und Situation, unbekannte Parameter bestimmen, Informationen kombinieren. Höchstens 40 % reine Funktionswerte, mindestens ZWEI Umkehraufgaben verschiedener Art, mindestens EIN Bezug auf ein früheres Rätsel.',
    promptAllg:
      'STUFE 3 – VERNETZUNG: mehrschrittige Wege, Wechsel zwischen Darstellungen (Text, Rechnung, Tabelle, Skizze), unbekannte Größen bestimmen, Informationen kombinieren. Höchstens 40 % direkte Aufgaben, mindestens ZWEI Umkehraufgaben, mindestens EIN Bezug auf ein früheres Rätsel.'
  },
  {
    wert: 4,
    name: 'Transfer',
    beschreibung: 'Unbekanntere Sachkontexte, Modelle vergleichen, Fehler analysieren und berichtigen.',
    prompt:
      'STUFE 4 – TRANSFER: unbekanntere Sachkontexte, eigene Lösungsstrategien, Modelle vergleichen (linear/exponentiell, zwei Wachstumsprozesse), Fehler analysieren. Höchstens 30 % reine Funktionswerte, mindestens DREI Umkehraufgaben, mindestens EIN Bezug auf ein früheres Rätsel.',
    promptAllg:
      'STUFE 4 – TRANSFER: unbekanntere Sachkontexte, eigene Lösungsstrategien, Lösungswege oder Angebote vergleichen, Fehler analysieren, mehrschrittige Aufgaben. Höchstens 30 % direkte Aufgaben, mindestens DREI Umkehraufgaben, mindestens EIN Bezug auf ein früheres Rätsel.'
  },
  {
    wert: 5,
    name: 'Problemlösen',
    beschreibung: 'Komplexe, eindeutig lösbare Probleme, Modellbildung, mehrere Bezüge, anspruchsvolles Abschlussrätsel.',
    prompt:
      'STUFE 5 – PROBLEMLÖSEN: komplexe, aber eindeutig lösbare Probleme, eigene Modellbildung, Kombination mehrerer Kompetenzen, Lösungsansätze beurteilen. Höchstens 25 % reine Funktionswerte, mindestens DREI Umkehraufgaben, mindestens ZWEI Bezüge auf frühere Rätsel – das LETZTE Rätsel nutzt einen Wert aus einem früheren.',
    promptAllg:
      'STUFE 5 – PROBLEMLÖSEN: komplexe, aber eindeutig lösbare Probleme, eigene Lösungsstrategie, mehrere Schritte und Größen verknüpfen, Lösungsansätze beurteilen – keine Routineaufgaben in Reihe. Höchstens 25 % direkte Aufgaben, mindestens DREI Umkehraufgaben, mindestens ZWEI Bezüge auf frühere Rätsel – das LETZTE Rätsel nutzt einen Wert aus einem früheren.'
  }
]

const REGELN: Record<EscapeStufe, { maxWert: number; minUmkehr: number; minBezug: number; minKomp: number; bezugLetztes: boolean }> = {
  1: { maxWert: 1, minUmkehr: 0, minBezug: 0, minKomp: 2, bezugLetztes: false },
  2: { maxWert: 0.7, minUmkehr: 1, minBezug: 0, minKomp: 3, bezugLetztes: false },
  3: { maxWert: 0.4, minUmkehr: 2, minBezug: 1, minKomp: 4, bezugLetztes: false },
  4: { maxWert: 0.3, minUmkehr: 3, minBezug: 1, minKomp: 4, bezugLetztes: false },
  5: { maxWert: 0.25, minUmkehr: 3, minBezug: 2, minKomp: 5, bezugLetztes: true }
}
export const stufeVon = (x: unknown): EscapeStufe => ([1, 2, 3, 4, 5].includes(Number(x)) ? (Number(x) as EscapeStufe) : 3)
export const stufenName = (x: unknown): string => ESCAPE_STUFEN.find((s) => s.wert === stufeVon(x))!.name
/**
 * Schwierigkeit in Alltagssprache (22.12.2026, Befund der Lehrkraft: die Stufennamen „Anwendung", „Formelsprache" …
 * klangen nicht nach leicht oder schwer und waren je Fach verschieden). Der Fachname bleibt als Schwerpunkt dahinter.
 */
export const SCHWIERIGKEIT: Record<EscapeStufe, string> = { 1: 'sehr leicht', 2: 'leicht', 3: 'mittel', 4: 'schwer', 5: 'sehr schwer' }
export const schwierigkeitName = (x: unknown): string => SCHWIERIGKEIT[stufeVon(x)]
/** „mittel (Schwerpunkt Formelsprache)" */
export const schwierigkeitMitSchwerpunkt = (x: unknown, schwerpunkt: string): string =>
  `${schwierigkeitName(x)}${schwerpunkt ? ` (Schwerpunkt ${schwerpunkt})` : ''}`

/** Kompetenzmodell (Referenzthema exponentielles Wachstum; für andere Themen nur grob genutzt) */
export const KOMPETENZEN: Record<string, string> = {
  K01: 'Grundverständnis (linear/exponentiell, Zu-/Abnahme)',
  K02: 'Wachstumsfaktoren und Prozentsätze',
  K03: 'Funktionswerte und Wertetabellen',
  K04: 'Funktionsgleichungen aufstellen',
  K05: 'Umkehrprobleme (Anfangswert, Faktor, Zeitpunkt)',
  K06: 'Darstellungswechsel (Term, Tabelle, Graph, Situation)',
  K07: 'Vergleich und Fehleranalyse',
  K08: 'Modellierung und Transfer'
}

/** Arten einer Rechenaufgabe – was ist GESUCHT? */
export const AUFGABEN_ARTEN = ['wert', 'anfang', 'faktor', 'prozent', 'zeit', 'umkehr', 'vergleich', 'sonstiges'] as const
export type AufgabenArt = (typeof AUFGABEN_ARTEN)[number]
/** Umkehrarten des Wachstumsthemas – aus den sichtbaren Zahlen nachprüfbar (artPasst) */
export const EXP_UMKEHR: AufgabenArt[] = ['anfang', 'faktor', 'prozent', 'zeit']
/** Alle Umkehrarten; „umkehr" = allgemeine Umkehraufgabe jedes Themas (18.12.2026), nur gezählt, nicht aus Zahlen geprüft */
export const UMKEHR: AufgabenArt[] = [...EXP_UMKEHR, 'umkehr']
const ART_KOMPETENZ: Record<AufgabenArt, string> = {
  wert: 'K03',
  anfang: 'K05',
  faktor: 'K02',
  prozent: 'K02',
  zeit: 'K05',
  umkehr: 'K05',
  vergleich: 'K07',
  sonstiges: 'K08'
}
/** Kompetenzen, die eine Rätselform von sich aus prüft */
const FORM_KOMPETENZ: Partial<Record<EscapeForm, string[]>> = {
  tabelle: ['K03'],
  fehler: ['K07'],
  trio: ['K06', 'K04'],
  luecken: ['K01'],
  labyrinth: ['K01']
}

/** Eine Rechenaufgabe eines Rätsels, wie das Programm sie prüft */
export interface RechenItem {
  nr: number
  marke: string
  text: string
  rechnung: string
  wert: number
  art: AufgabenArt
  /** Nummer des früheren Rätsels, dessen Wert die Aufgabe braucht (0 = keins) */
  bezug: number
  /** Zahlen, die die Aufgabe aus dem früheren Rätsel nimmt (vom Programm ermittelt) */
  bezugWerte?: number[]
}

/**
 * Pflichtplan für Umkehraufgaben (18.12.2026): Eine bloße Gesamtzahl im Auftrag erfüllte die KI oft nur mit EINER Art
 * (Praxislauf Stufe 3: viermal „anfang"). Darum bekommt jedes Rätsel mit Rechenaufgaben konkrete Arten zugewiesen –
 * eine mehr als verlangt (Puffer, falls die Prüfung eine Aufgabe verwirft), mindestens zwei verschiedene ab Stufe 3.
 * Das Starträtsel bleibt möglichst frei (zugänglicher Einstieg); verteiltes Wissen hat nur eine Frage.
 */
export function umkehrPlan(formen: EscapeForm[], stufe: EscapeStufe, expThema: boolean): Map<number, AufgabenArt[]> {
  const plan = new Map<number, AufgabenArt[]>()
  const soll = REGELN[stufe].minUmkehr
  if (!soll) return plan
  const rechnend = formen
    .map((f, i) => ({ f, nr: i + 1 }))
    .filter((x) => ['sortieren', 'domino', 'ausmal', 'punkte', 'verteilt', 'kreuzzahl', 'lochschablone'].includes(x.f))
  if (!rechnend.length) return plan
  // Anderes Thema: allgemeine Umkehraufgaben (die Arten des Wachstumsthemas gibt es dort nicht)
  const arten: AufgabenArt[] = expThema ? ['faktor', 'anfang', 'zeit', 'prozent'] : ['umkehr']
  const platz = (x: { f: EscapeForm }): number => (x.f === 'verteilt' ? 1 : 2)
  let k = 0
  // erst die späteren Rätsel (reihum, dann ein zweites Mal), das Starträtsel nur, wenn es sonst nicht reicht
  for (const gruppe of [rechnend.filter((x) => x.nr > 1), rechnend.filter((x) => x.nr === 1)])
    for (let runde = 0; runde < 2; runde++)
      for (const x of gruppe) {
        if (k >= soll + 1) return plan
        const liste = plan.get(x.nr) ?? []
        if (liste.length >= platz(x) || liste.length > runde) continue
        plan.set(x.nr, [...liste, arten[k % arten.length]])
        k++
      }
  return plan
}

/**
 * Pflichtplan für Bezüge (18.12.2026): Die bloße Forderung „mindestens ein Bezug" ließ die KI im Praxislauf D aus.
 * Darum nennt der Auftrag konkret, welches Rätsel welchen Wert aus welchem früheren Rätsel braucht. Ziel: Rätsel mit
 * Rechenaufgaben (das späteste zuerst – Stufe 5 verlangt einen am Ende), Quelle: bevorzugt Wertetabelle, Fehlersuche
 * oder Graph-Trio (liefern Faktoren/Startwerte/berichtigte Ergebnisse), sonst das Rätsel davor.
 */
export function bezugPlan(formen: EscapeForm[], stufe: EscapeStufe): { nach: number; von: number; was: string }[] {
  const soll = REGELN[stufe].minBezug
  if (!soll) return []
  const ziele = formen
    .map((f, i) => ({ f, nr: i + 1 }))
    .filter((x) => x.nr > 1 && ['sortieren', 'domino', 'ausmal', 'punkte', 'verteilt', 'kreuzzahl', 'lochschablone'].includes(x.f))
    .reverse()
  const was = (f: EscapeForm): string =>
    f === 'tabelle'
      ? 'den Startwert (bei x = 0) oder die Änderung pro Schritt (Faktor bzw. Zuwachs) einer der Tabellen'
      : f === 'fehler'
      ? 'das richtige (berichtigte) Ergebnis einer Rechnung'
      : f === 'trio'
      ? 'den Anfangswert oder die Änderung pro Schritt (Faktor bzw. Steigung) eines der Terme'
      : 'das Ergebnis einer seiner Aufgaben'
  const plan: { nach: number; von: number; was: string }[] = []
  for (const z of ziele) {
    if (plan.length >= soll) break
    const quellen = formen.map((f, i) => ({ f, nr: i + 1 })).filter((q) => q.nr < z.nr && !plan.some((p) => p.von === q.nr))
    const q = quellen.filter((x) => ['tabelle', 'fehler', 'trio'].includes(x.f)).pop() ?? quellen.filter((x) => x.f !== 'luecken' && x.f !== 'labyrinth').pop()
    if (q) plan.push({ nach: z.nr, von: q.nr, was: was(q.f) })
  }
  return plan
}

export const artAus = (x: unknown): AufgabenArt => (AUFGABEN_ARTEN.includes(x as AufgabenArt) ? (x as AufgabenArt) : 'wert')

/** Ist das Thema exponentielles Wachstum (dort gilt das volle Kompetenzmodell)? */
export const istExpThema = (thema: string): boolean => /exponent|wachstum|zerfall|abnahme|halbwert|verdopp|zins/i.test(thema)

/**
 * Hat das Thema Funktionen bzw. Zuordnungen mit Graphen? Nur dann passt das Graph-Term-Situation-Rätsel (Praxislauf
 * 18.12.2026: Bei „Schriftlich multiplizieren" Klasse 5 erfand die KI dafür Exponentialterme).
 */
export const istFunktionsThema = (thema: string): boolean =>
  istExpThema(thema) ||
  /funktion|zuordnung|proportional|linear|quadratisch|parabel|graph|steigung|achsenabschnitt|wertetabelle|potenzfunktion|sinuskurve|modellier/i.test(thema)

const nahe = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-6)

/**
 * Passt die angegebene Art zu den sichtbaren Zahlen? Gesucht ist `wert`; bekannt sind die Zahlen im Text (und aus dem
 * Bezug). Zeitpunkt: a · b^t = e mit sichtbarem a, b (auch als Prozentsatz/Wort) und e; Anfangswert: x · b^n = e;
 * Faktor: a · x^n = e; Prozentsatz: a · (1 ± x/100)^n = e. Funktionswerte, Vergleiche und Sonstiges prüft das
 * Nachrechnen der Rechnung (hier: true).
 */
export function artPasst(art: AufgabenArt, texte: string[], wert: number, zusaetzlich: number[] = []): boolean {
  if (!EXP_UMKEHR.includes(art)) return true
  const v = [...new Set([...sichtbareZahlen(texte), ...zusaetzlich])].filter((x) => Number.isFinite(x) && x > 0)
  const faktoren = [...new Set([...v, ...v.filter((p) => p < 100).flatMap((p) => [1 + p / 100, 1 - p / 100])])].filter((b) => b > 0 && b !== 1)
  const hochzahlen = v.filter((n) => Number.isInteger(n) && n >= 1 && n <= 40)
  const paare = (f: (a: number, e: number) => boolean): boolean => v.some((a) => v.some((e) => a !== e && f(a, e)))
  if (art === 'zeit') return Number.isInteger(wert) && wert >= 1 && wert <= 40 && paare((a, e) => faktoren.some((b) => nahe(a * b ** wert, e)))
  if (art === 'anfang') return v.some((e) => faktoren.some((b) => hochzahlen.some((n) => nahe(wert * b ** n, e) && !v.some((x) => nahe(x, wert)))))
  // Faktor: aus zwei Beständen ODER direkt aus einem genannten Prozentsatz („nimmt um 15 % ab" → 0,85)
  if (art === 'faktor')
    return (
      wert > 0 &&
      (v.some((p) => p < 100 && (nahe(1 + p / 100, wert) || nahe(1 - p / 100, wert))) || paare((a, e) => hochzahlen.some((n) => nahe(a * wert ** n, e))))
    )
  // Prozentsatz: aus einem genannten Faktor („Faktor 1,25" → 25 %) oder aus zwei Beständen
  if (wert > 0 && wert < 100 && v.some((b) => b > 0 && b < 3 && !Number.isInteger(b) && nahe(Math.abs(b - 1) * 100, wert))) return true
  return wert > 0 && wert < 100 && paare((a, e) => hochzahlen.some((n) => nahe(a * (1 + wert / 100) ** n, e) || nahe(a * (1 - wert / 100) ** n, e)))
}

const norm = (t: string): string =>
  t
    .toLowerCase()
    .replace(/\*\*|[„“"'.,:;!?()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
/** Gerüst einer Rechnung: Zahlen werden zu # („200 · 1,5^2" → „#·#^#") */
export const rechenGeruest = (r: string): string =>
  r
    .replace(/\s+/g, '')
    .replace(/\d+(?:[.,]\d+)?/g, '#')
    .replace(/[×*]/g, '·')

/** Wiederholungen: gleicher Text, gleiche Zahlen mit gleichem Ergebnis, oder (ab Stufe 2) überwiegend dieselbe Rechenform */
export function wiederholungen(items: RechenItem[], stufe: EscapeStufe): string[] {
  const aus: string[] = []
  const texte = new Map<string, RechenItem>()
  const zahlen = new Map<string, RechenItem>()
  for (const it of items) {
    const t = norm(it.text)
    const z = `${[...(it.rechnung.match(/\d+(?:[.,]\d+)?/g) ?? [])].sort().join('|')}=${it.wert}`
    const gleicherText = texte.get(t)
    if (gleicherText) aus.push(`Dieselbe Aufgabe steht zweimal: „${it.text}" (${gleicherText.marke} und ${it.marke}).`)
    else if (zahlen.get(z) && it.rechnung) aus.push(`${zahlen.get(z)!.marke} und ${it.marke} sind dieselbe Rechnung mit anderen Worten („${it.text}").`)
    texte.set(t, it)
    if (it.rechnung) zahlen.set(z, it)
  }
  if (stufe >= 2 && items.length >= 6) {
    const zaehl = new Map<string, number>()
    for (const it of items.filter((x) => x.art === 'wert' && x.rechnung))
      zaehl.set(rechenGeruest(it.rechnung), (zaehl.get(rechenGeruest(it.rechnung)) ?? 0) + 1)
    const [geruest, n] = [...zaehl.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
    if (n / items.length > 0.5)
      aus.push(`Zu gleichförmig: ${n} von ${items.length} Rechenaufgaben haben dieselbe Form (${geruest.replace(/#/g, '…')}). Aufgabenarten mischen.`)
  }
  return aus
}

/** Fachwörter, die als Lösungswort zu leicht zu erraten wären (Mathematik allgemein und Spiel) */
const FACHWOERTER = [
  'FAKTOR',
  'BASIS',
  'EXPONENT',
  'POTENZ',
  'WACHSTUM',
  'ZERFALL',
  'TERM',
  'FUNKTION',
  'GRAPH',
  'PROZENT',
  'ZINS',
  'KAPITAL',
  'BESTAND',
  'LOGARITHMUS',
  'HALBWERT',
  'DOPPEL',
  'MODELL',
  'TABELLE',
  'WERT',
  'ZAHL',
  'SUMME',
  'PRODUKT',
  'BRUCH',
  'NENNER',
  'ZAEHLER',
  'ZÄHLER',
  'QUOTIENT',
  'DIFFERENZ',
  'GLEICHUNG',
  'VARIABLE',
  'ACHSE',
  'KURVE',
  'STEIGUNG',
  'PARABEL',
  'WURZEL',
  'QUADRAT',
  'KREIS',
  'WINKEL',
  'DREIECK',
  'MATHE',
  'RECHNEN',
  'LOESUNG',
  'LÖSUNG',
  'ALGEBRA',
  'GEOMETRIE',
  'RATE',
  'ZUNAHME',
  'ABNAHME',
  'LINEAR',
  'EXPONENTIELL',
  'CODE',
  'SCHLOSS',
  'RAETSEL',
  'RÄTSEL',
  'ESCAPE',
  'FORMEL',
  'MESSUNG',
  'DATEN',
  'LABOR',
  'ZELLE',
  'BAKTERIEN',
  'ALGEN',
  'VIRUS',
  'SIGNAL',
  'AUSGANG',
  'TRESOR',
  'ALARM'
]
/** Ein Lösungswort, das man aus Thema, Geschichte oder Fachsprache erraten könnte? */
export function wortZuNah(wort: string, kontext: string[]): string | null {
  const w = wort.toUpperCase().replace(/ß/g, 'SS')
  const fach = FACHWOERTER.find((f) => (f.length >= 4 && (w.includes(f) || f.includes(w))) || f === w)
  if (fach) return `„${wort}" ist ein Fach- oder Spielbegriff (${fach}) und lässt sich erraten – ein themenfernes Alltagswort wählen.`
  const k = kontext.join(' ').toUpperCase().replace(/ß/g, 'SS')
  if (w.length >= 4 && k.includes(w))
    return `„${wort}" steht schon in den Texten des Escape Rooms und lässt sich erraten – ein themenfernes Alltagswort wählen.`
  return null
}

const ZAHLWORT: Record<string, number> = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 }
/** Geschichte gegen die tatsächliche Mechanik prüfen */
export function geschichteProbleme(text: string, anzahl: number): string[] {
  const aus: string[] = []
  if (/teil des codes|codeteil|code-?st(ü|ue)ck|ziffer(n)? des (ausgangs|abschluss)?codes erscheint|erscheint (ein|der) (teil|code)/i.test(text))
    aus.push(
      'Die Geschichte sagt, Teile des Codes erschienen nach jedem Rätsel – tatsächlich öffnet jeder Code das nächste Rätsel. Mechanik richtig beschreiben.'
    )
  if (
    /zeit(messung)? läuft|countdown|stoppuhr|uhr tickt|minuten bleiben|nur noch \d+ minuten|zeitlimit|bevor die zeit (abläuft|um ist)|in (\d+|zehn|zwanzig|dreißig|sechzig) minuten (muss|müsst|musst|schließt|explodiert|ist)/i.test(
      text
    )
  )
    aus.push('Die Geschichte nennt eine Zeitmessung oder einen Countdown, den es nicht gibt.')
  const m = /(\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)\s+(umschläge|rätsel|aufgaben|schlösser)/i.exec(text)
  if (m) {
    const n = Number(m[1]) || ZAHLWORT[m[1].toLowerCase()]
    if (n && n !== anzahl) aus.push(`Die Geschichte spricht von ${m[1]} ${m[2]}, es sind aber ${anzahl} Rätsel.`)
  }
  return aus
}

/**
 * Bezüge prüfen: Eine Aufgabe mit Bezug auf Rätsel k braucht eine Zahl, die NICHT in ihrem Text steht, aber zu den
 * Werten von Rätsel k gehört. Liefert die genutzten Werte bzw. einen Befund.
 */
export function bezugPruefen(it: RechenItem, fehlend: number[], liefert: Map<number, number[]>): { werte: number[]; problem?: string } {
  if (!it.bezug) return { werte: [] }
  if (it.bezug >= it.nr) return { werte: [], problem: `${it.marke}: Der Bezug zeigt auf Rätsel ${it.bezug}, das noch nicht gelöst ist (nur frühere Rätsel).` }
  const quelle = liefert.get(it.bezug) ?? []
  if (!fehlend.length) return { werte: [], problem: `${it.marke}: Bezug auf Rätsel ${it.bezug} ohne Nutzen – alle Zahlen stehen schon im Text.` }
  const nicht = fehlend.filter((z) => !quelle.some((q) => nahe(q, z)))
  if (nicht.length) return { werte: [], problem: `${it.marke}: ${nicht.join(', ')} kommt weder im Text noch in Rätsel ${it.bezug} vor.` }
  return { werte: fehlend }
}

const prozent = (x: number): string => `${Math.round(x * 100)} %`

/** Stufenregeln prüfen und den Bericht für die Lehrkraft bauen */
export function stufenPruefung(
  stufe: EscapeStufe,
  formen: EscapeForm[],
  items: RechenItem[],
  bezuege: { von: number; nach: number; wert: string }[],
  zusatz: { name: string; ok: boolean; art: 'hart' | 'heuristisch'; text: string }[],
  expThema: boolean
): { probleme: string[]; bericht: EscapeBericht } {
  const r = REGELN[stufe]
  const probleme: string[] = []
  const pruefungen: EscapeBericht['pruefungen'] = []
  const n = items.length
  const anteilWert = n ? items.filter((i) => i.art === 'wert').length / n : 0
  const umkehr = items.filter((i) => UMKEHR.includes(i.art))
  const umkehrArten = new Set(umkehr.map((i) => i.art))
  const rechenFormen = formen.filter((f) => !['luecken', 'fehler', 'trio', 'tabelle', 'labyrinth'].includes(f))
  const regel = (name: string, ok: boolean, text: string, hart = true, alsProblem = true): void => {
    pruefungen.push({ name, ok, art: hart ? 'hart' : 'heuristisch', text })
    if (!ok && alsProblem) probleme.push(text)
  }
  // Für jedes Thema (18.12.2026); beim Wachstumsthema sind die Arten aus den Zahlen nachgeprüft, sonst nur angegeben
  const wertName = expThema ? 'reine Funktionswerte' : 'direkte Aufgaben'
  if (n) {
    regel(
      expThema ? 'Anteil reiner Funktionswerte' : 'Anteil direkter Aufgaben',
      anteilWert <= r.maxWert + 1e-9,
      anteilWert <= r.maxWert + 1e-9
        ? `${prozent(anteilWert)} der Rechenaufgaben sind ${wertName} (erlaubt bis ${prozent(r.maxWert)}).`
        : `Zu viele ${wertName}: ${prozent(anteilWert)} (Stufe ${stufe} erlaubt höchstens ${prozent(r.maxWert)}). ${
            expThema
              ? 'Ersetze Aufgaben durch Umkehraufgaben (Anfangswert, Faktor, Prozentsatz, Zeitpunkt bestimmen).'
              : 'Ersetze Aufgaben durch Umkehraufgaben (art „umkehr": eine Ausgangsgröße ist gesucht) oder Vergleiche.'
          }`,
      expThema,
      rechenFormen.length > 0
    )
    const zuWenig = umkehr.length < r.minUmkehr || (expThema && stufe >= 3 && umkehrArten.size < 2 && umkehr.length > 0)
    regel(
      'Umkehraufgaben',
      !zuWenig,
      !zuWenig
        ? `${umkehr.length} Umkehraufgaben (${[...umkehrArten].join(', ') || '–'}).`
        : `Stufe ${stufe} braucht mindestens ${r.minUmkehr} Umkehraufgaben${expThema && stufe >= 3 ? ' von mindestens zwei Arten' : ''} (gefunden: ${
            umkehr.length
          }${umkehrArten.size ? `: ${[...umkehrArten].join(', ')}` : ''}).`,
      expThema,
      rechenFormen.length > 0
    )
  }
  const mitBezugMoeglich = rechenFormen.length > 0 && formen.length >= 2
  // Stufe 5: ein Bezug am Ende der Kette – im letzten ODER vorletzten Rätsel (nicht jede Form kann einen Bezug tragen)
  const amEnde = !r.bezugLetztes || bezuege.some((b) => b.nach >= formen.length - 1)
  const bezugOk = bezuege.length >= r.minBezug && amEnde
  if (r.minBezug)
    regel(
      'Bezüge zwischen Rätseln',
      bezugOk,
      bezugOk
        ? `${bezuege.length} Bezug/Bezüge: ${bezuege.map((b) => `Rätsel ${b.nach} nutzt ${b.wert} aus Rätsel ${b.von}`).join('; ')}.`
        : `Stufe ${stufe} braucht mindestens ${r.minBezug} Bezug/Bezüge auf frühere Rätsel${
            r.bezugLetztes ? ', einer davon im letzten oder vorletzten Rätsel' : ''
          } (gefunden: ${bezuege.length}${
            bezuege.length >= r.minBezug && !amEnde ? ', aber keiner in den letzten beiden Rätseln' : ''
          }). Eine Rechenaufgabe soll einen Wert aus einem früheren Rätsel brauchen (Feld bezug).`,
      true,
      mitBezugMoeglich
    )
  else
    pruefungen.push({
      name: 'Bezüge zwischen Rätseln',
      ok: true,
      art: 'hart',
      text: bezuege.length ? `${bezuege.length} Bezug/Bezüge.` : 'Auf dieser Stufe nicht verlangt.'
    })
  // Kompetenzen: aus Formen und Aufgabenarten (nicht aus den Angaben der KI)
  // Das Kompetenzmodell gehört zum Wachstumsthema – bei anderen Themen bleibt die Liste leer
  const kompetenzen = expThema
    ? [...new Set([...formen.flatMap((f) => FORM_KOMPETENZ[f] ?? []), ...items.map((i) => ART_KOMPETENZ[i.art]), ...(bezuege.length ? ['K08'] : [])])].sort()
    : []
  const kompOk = !expThema || kompetenzen.length >= Math.min(r.minKomp, formen.length + 1)
  pruefungen.push({
    name: 'Kompetenzvielfalt',
    ok: kompOk,
    art: 'heuristisch',
    text: expThema
      ? `${kompetenzen.length} Kompetenzbereiche: ${kompetenzen.join(', ')}${
          kompOk ? '' : ` – für Stufe ${stufe} wären ${r.minKomp} gut; andere Rätselformen wählen.`
        }`
      : `Kein Kompetenzmodell für dieses Thema; Aufgabenarten: ${
          [...new Set(items.map((i) => i.art))].map((a) => `${a} ${items.filter((i) => i.art === a).length}`).join(', ') || '–'
        }.`
  })
  const formenVielfalt = new Set(formen).size
  pruefungen.push({
    name: 'Vielfalt der Rätselformen',
    ok: formenVielfalt >= Math.min(4, formen.length),
    art: 'heuristisch',
    text: `${formenVielfalt} verschiedene Rätselformen${
      formen.some((f) => ['domino', 'trio', 'ausmal', 'punkte', 'labyrinth', 'kreuzzahl', 'lochschablone'].includes(f))
        ? ', davon mit Bild/Legen'
        : ', keine mit Bild oder zum Legen'
    }.`
  })
  pruefungen.push(...zusatz)
  return { probleme, bericht: { stufe, kompetenzen, anteilWert, abhaengigkeiten: bezuege, pruefungen } }
}

/** Minuten je Rätselform (Richtwert) – mit der Stufe gewichtet */
const FORM_MINUTEN: Record<EscapeForm, number> = {
  tabelle: 10,
  fehler: 10,
  sortieren: 8,
  luecken: 6,
  domino: 12,
  trio: 10,
  ausmal: 12,
  punkte: 12,
  verteilt: 8,
  labyrinth: 9,
  kreuzzahl: 12,
  lochschablone: 11,
  // Englisch/Geschichte (18.12.2026): Lesetexte brauchen Zeit
  grammatik: 7,
  zuordnung: 10,
  textfehler: 9,
  textlabyrinth: 12,
  zeitstrahl: 8,
  // Geschichte, Quellenarbeit (22.12.2026)
  datieren: 12,
  anachronismus: 9,
  verfasser: 10,
  urteil: 9,
  chiffre: 11,
  // Chemie (18.12.2026): mit Periodensystem nachschlagen bzw. rechnen
  gleichung: 10,
  element: 8,
  molmasse: 10,
  ghs: 6,
  strukturname: 8,
  strukturfehler: 8
}
const STUFEN_FAKTOR: Record<EscapeStufe, number> = { 1: 0.8, 2: 0.9, 3: 1, 4: 1.15, 5: 1.3 }
/** Geschätzte Bearbeitungszeit (ohne Einstieg und Besprechung) */
export function escapeMinuten(formen: EscapeForm[], stufe: EscapeStufe): { von: number; bis: number } {
  const basis = formen.reduce((s, f) => s + FORM_MINUTEN[f], 0) * STUFEN_FAKTOR[stufe]
  const runde = (x: number): number => Math.max(5, Math.round(x / 5) * 5)
  return { von: runde(basis * 0.85), bis: runde(basis * 1.2) }
}
