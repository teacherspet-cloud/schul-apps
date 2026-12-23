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
import type { EscapeBlock, EscapeForm, EscapeSetup, EscapeStufe, ScaffoldBlock, SourceMaterial, TextBlock, WorksheetMeta, WsBlock } from '../model/types'
import { formStufenProbleme, formStufenRegeln, materialText } from './escapeStufenFormen'
import { anspruchRegeln, buchAbschnitte, escapeMaterialAuftrag, escapeSchuelerSicht, fachBezugMin, fundstellenProbleme, istErarbeitung } from './escapeProbe'
import { baueMetaSchloss, META_REGEL, META_REGEL_EN, metaHerleitung, metaNoetig, metaText, type MetaSchloss } from './escapeMeta'
import { alsDu, aufgabe, ohneZeilenNummer, s, sichtbareZahlen, termWert, verraet, zahlenFehlen, zeige, zifferncode, type Gebaut } from './escapeBasis'
import { ablenkerCode, ablenkerHerleitung, ablenkerHinweis } from './escapeAblenker'
import { baueKreuzzahl, baueLabyrinth, baueLochschablone, NEU_SCHEMA_FELDER, neuRegeln, type NeuAntwort } from './escapeNeu'
import {
  artAus,
  artPasst,
  AUFGABEN_ARTEN,
  bezugPlan,
  bezugPruefen,
  ESCAPE_STUFEN,
  escapeMinuten,
  EXP_UMKEHR,
  geschichteProbleme,
  istExpThema,
  istFunktionsThema,
  KOMPETENZEN,
  schwierigkeitMitSchwerpunkt,
  stufenName,
  stufenPruefung,
  stufeVon,
  UMKEHR,
  umkehrPlan,
  wiederholungen,
  wortZuNah,
  type RechenItem
} from './escapeQualitaet'
import {
  baueAusmal,
  baueDomino,
  bauePunkte,
  baueTrio,
  baueVerteilt,
  GEZEICHNET_SCHEMA_FELDER,
  gezeichnetRegeln,
  type GezeichnetAntwort
} from './escapeGezeichnet'
import { deZahl, ganz, rechne, stimmt } from './escapeRechnen'
import { baueAnachronismus, baueChiffre, baueDatieren, baueUrteil, baueVerfasser } from './escapeGeschichte'
import {
  allesEnglisch,
  baueGrammatik,
  baueTextfehler,
  baueTextlabyrinth,
  baueZeitstrahl,
  baueZuordnung,
  escapeFachVon,
  verteiltGeschichte,
  CHEMIE_ESCAPE_SCHEMA,
  FACH_ESCAPE_SCHEMA,
  FACH_NAME,
  FACH_FORMEN,
  fachBericht,
  fachRegeln,
  fachStufenName,
  quellenZeile,
  STANDARD_FACH,
  textNormal,
  type FachRaetselAntwort
} from './escapeFach'
import { baueElement, baueGhs, baueGleichung, baueMolmasse, chemieAufgaben, chemieZahlPruefen, verteiltChemieVorbereiten } from './escapeChemie'
import { baueStrukturFehler, baueStrukturName, istStrukturThema } from './escapeStruktur'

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
    beschreibung: 'Karten nach ihrem Wert ordnen; die Ziffern der Karten in dieser Reihenfolge ergeben den Code.',
    code: 'zahl'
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
    beschreibung: 'Dominokarten [Ergebnis | Aufgabe] zu einer Kette legen; die Ziffern in Legereihenfolge ergeben den Code.',
    code: 'zahl'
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
  },
  {
    value: 'labyrinth',
    label: 'Labyrinth',
    beschreibung: 'An jeder Station eine Aussage prüfen: wahr oder falsch entscheidet die Tür; die Zeichen der richtigen Türen ergeben den Code.',
    code: 'zahl'
  },
  {
    value: 'kreuzzahl',
    label: 'Kreuzzahlrätsel',
    beschreibung: 'Ergebnisse ins Gitter eintragen; die Kreuzungen kontrollieren, markierte Felder ergeben den Code.',
    code: 'zahl'
  },
  {
    value: 'lochschablone',
    label: 'Lochschablone',
    beschreibung: 'Felder mit den Ergebnissen ausschneiden und auf das Ziffernfeld legen – die Löcher zeigen den Code.',
    code: 'zahl'
  },
  // Englisch/Geschichte (18.12.2026) – Beschriftung je Fach in escapeFach.ts (FACH_FORM_INFO)
  { value: 'grammatik', label: 'Grammatik-Lücken', beschreibung: 'Sätze mit je einer Lücke, Formen im Wortkasten mit Ziffern.', code: 'zahl' },
  { value: 'zuordnung', label: 'Domino (Zuordnung)', beschreibung: 'Paare als Dominokette; die Ziffern in Legereihenfolge ergeben den Code.', code: 'zahl' },
  { value: 'textfehler', label: 'Fehlersuche im Text', beschreibung: 'Text mit drei Fehlern; die Zeilennummern ergeben den Code.', code: 'zahl' },
  { value: 'textlabyrinth', label: 'Labyrinth am Text', beschreibung: 'Aussagen am Text prüfen; die Türen ergeben den Code.', code: 'zahl' },
  {
    value: 'zeitstrahl',
    label: 'Zeitstrahl',
    beschreibung: 'Ereignisse chronologisch ordnen; die Ziffern in dieser Reihenfolge ergeben den Code.',
    code: 'zahl'
  },
  // Geschichte, Quellenarbeit (22.12.2026) – escapeGeschichte.ts
  { value: 'datieren', label: 'Quelle datieren', beschreibung: 'Mit einer Zeittafel eingrenzen, wann eine Quelle entstand.', code: 'zahl' },
  { value: 'anachronismus', label: 'Anachronismus finden', beschreibung: 'Ein Bericht verrät sich durch Dinge, die es damals noch nicht gab.', code: 'zahl' },
  { value: 'verfasser', label: 'Wer schrieb was?', beschreibung: 'Quellenauszüge ihren Verfassern zuordnen.', code: 'zahl' },
  { value: 'urteil', label: 'Sach- oder Werturteil', beschreibung: 'Aussagen als Sachaussage, Sach- oder Werturteil einordnen.', code: 'zahl' },
  { value: 'chiffre', label: 'Geheimschrift (Caesar)', beschreibung: 'Verschlüsselte Aussagen mit Fachschlüssel entschlüsseln und prüfen.', code: 'zahl' },
  // Chemie (18.12.2026) – escapeChemie.ts
  {
    value: 'gleichung',
    label: 'Gleichungen ausgleichen',
    beschreibung: 'Reaktionsgleichungen ausgleichen; markierte Koeffizienten ergeben den Code.',
    code: 'zahl'
  },
  { value: 'element', label: 'Element-Steckbriefe', beschreibung: 'Elemente im Periodensystem finden; die Ordnungszahlen ergeben den Code.', code: 'zahl' },
  { value: 'molmasse', label: 'Molare Masse', beschreibung: 'Molare Masse, Stoffmenge, Masse berechnen; die Ergebnisse ergeben den Code.', code: 'zahl' },
  { value: 'ghs', label: 'Gefahrenpiktogramme', beschreibung: 'Gefahren den GHS-Piktogrammen zuordnen; die Nummern ergeben den Code.', code: 'zahl' },
  // Strukturformeln (22.12.2026) – escapeStruktur.ts
  {
    value: 'strukturname',
    label: 'Strukturformeln zuordnen',
    beschreibung: 'Stoffnamen den nummerierten Strukturformeln zuordnen; die Nummern ergeben den Code.',
    code: 'zahl'
  },
  {
    value: 'strukturfehler',
    label: 'Fehler in Strukturformeln',
    beschreibung: 'Drei von sechs Valenzstrichformeln sind falsch; ihre Nummern ergeben den Code.',
    code: 'zahl'
  }
]

/** Formen, die es nur in Englisch/Geschichte gibt (in Mathematik nicht wählbar) */
const NUR_FACH: EscapeForm[] = [
  'grammatik',
  'zuordnung',
  'textfehler',
  'textlabyrinth',
  'zeitstrahl',
  'datieren',
  'anachronismus',
  'verfasser',
  'urteil',
  'chiffre',
  'gleichung',
  'element',
  'molmasse',
  'ghs',
  'strukturname',
  'strukturfehler'
]

/** Molare Masse nur bei Themen mit Stoffmenge/Stöchiometrie (abgestimmt: „nur bei passenden Themen") */
const istMolThema = (t: string): boolean =>
  // Seit 0.4.444 auch Konzentrationen (c, mc) – pH, Puffer, Titration rechnen mit Stoffmengen
  /stoffmenge|\bmol\b|molar|stöchiometr|quantitativ|teilchenzahl|avogadro|massenverh|mengenverh|reaktionsgleichung.*(rechn|masse)|konzentration|ph-wert|\bph\b|puffer|titration|maßlösung|neutralisation/i.test(
    t
  )

export const STANDARD_ESCAPE: EscapeSetup = { formen: ['tabelle', 'fehler', 'sortieren', 'luecken'], geschichte: '', gruppe: '2–4', stufe: 3, bild: true }

/** Grundeinstellung je Fach (Englisch/Geschichte mit eigenen Formen, 18.12.2026) */
export const standardEscape = (subjectId: string): EscapeSetup => {
  const fach = escapeFachVon(subjectId)
  return fach ? { ...STANDARD_ESCAPE, formen: STANDARD_FACH[fach] } : STANDARD_ESCAPE
}

/** Escape Room in Mathematik (die Formen rechnen) und seit 18.12.2026 in Englisch und Geschichte (escapeFach.ts) */
export const escapeMoeglich = (subjectId: string): boolean => subjectId === 'mathematik' || escapeFachVon(subjectId) !== null
export const istEscapeBlatt = (meta: Pick<WorksheetMeta, 'escape' | 'subjectId'>): boolean => Boolean(meta.escape) && escapeMoeglich(meta.subjectId)

const formInfo = (f: EscapeForm) => ESCAPE_FORMEN.find((x) => x.value === f)!

/** Thema als Text für die Themenprüfungen (Thema + Lernziele) */
const themaVon = (meta?: Pick<WorksheetMeta, 'topic' | 'learningGoals'>): string => `${meta?.topic ?? ''} ${meta?.learningGoals ?? ''}`

/**
 * Passt die Form zum Thema? (18.12.2026, Praxislauf mit zufälligen Themen) Das Graph-Term-Situation-Rätsel braucht
 * Funktionen bzw. Zuordnungen mit Graphen; bei anderen Themen erfand die KI dafür Exponentialterme. Liefert den Grund
 * oder null. Ohne Thema (alte Aufrufe) passt alles.
 */
export function escapeFormPasst(form: EscapeForm, meta?: Pick<WorksheetMeta, 'topic' | 'learningGoals'> & { subjectId?: string }): string | null {
  const fach = escapeFachVon(meta?.subjectId)
  if (fach) {
    if (!FACH_FORMEN[fach].includes(form)) return `Diese Form gibt es in ${FACH_NAME[fach]} nicht.`
    if (form === 'molmasse' && meta && s(meta.topic) && !istMolThema(themaVon(meta)))
      return 'Molare Masse passt nur zu Themen mit Stoffmenge bzw. Stöchiometrie (Rechnen mit mol).'
    if ((form === 'strukturname' || form === 'strukturfehler') && meta && s(meta.topic) && !istStrukturThema(themaVon(meta)))
      return 'Strukturformeln passen zu Themen mit Molekülen (organische Stoffklassen, Bindungen, Naturstoffe).'
    return null
  }
  if (NUR_FACH.includes(form)) return 'Diese Form gibt es nur in Englisch, Geschichte und Chemie.'
  if (!meta || !s(meta.topic)) return null
  if (form === 'trio' && !istFunktionsThema(themaVon(meta))) return 'Graph – Term – Situation passt nur zu Themen mit Funktionen oder Zuordnungen (Graphen).'
  return null
}

/** Reihenfolge der Rätsel: wie gewählt (ohne Formen, die nicht zum Thema passen), das letzte ergibt eine Zahl (Abschlusscode) */
export function escapeReihenfolge(formen: EscapeForm[], meta?: Pick<WorksheetMeta, 'topic' | 'learningGoals'> & { subjectId?: string }): EscapeForm[] {
  const fach = escapeFachVon(meta?.subjectId)
  const gueltig = [...new Set(formen.filter((f) => ESCAPE_FORMEN.some((x) => x.value === f) && !escapeFormPasst(f, meta)))]
  const liste = gueltig.length ? gueltig : fach ? STANDARD_FACH[fach] : STANDARD_ESCAPE.formen
  if (!liste.some((f) => formInfo(f).code === 'zahl')) return [...liste, fach ? 'textfehler' : 'tabelle']
  const letzteZahl = [...liste].reverse().find((f) => formInfo(f).code === 'zahl')!
  return formInfo(liste[liste.length - 1]).code === 'zahl' ? liste : [...liste.filter((f) => f !== letzteZahl), letzteZahl]
}

/** Geschätzte Dauer aus Rätselformen und Stufe (escapeQualitaet.ts) – dazu 5 Minuten Einstieg und 5–10 Minuten Besprechung */
export const escapeDauer = (formen: EscapeForm[], stufe: unknown = 3): string => {
  const m = escapeMinuten(formen, stufeVon(stufe))
  return `${m.von}–${m.bis} Minuten Rätselzeit, dazu Einstieg und Besprechung (Schätzung)`
}

// ---------- KI-Auftrag ----------

/** Regeln der Formen dieses Moduls für das Wachstumsthema (Referenzthema mit seinen Beispielen) */
const FORM_REGELN_EXP = {
  tabelle:
    'FORM tabelle: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Sachsituation zur Geschichte und zum Thema (situation), ein Funktionsterm in der Variablen x in Schulschreibweise (term, z. B. „200 · 1,5^x" oder „6400 · 0,5^x" oder „3x + 2"), die Beschriftung der x-Spalte (xName, z. B. „Zeit x in Stunden") und der y-Spalte (yName, z. B. „Anzahl der Bakterien"), dazu 7–8 x-Werte (xWerte, ganze Zahlen von 0 bis 9, aufsteigend). WICHTIG: Für ALLE x-Werte muss der Term eine GANZE Zahl ergeben (glatte Werte – z. B. Startwert durch passende Zweierpotenzen teilbar). Die Situation nennt den Startwert und die Art der Veränderung so, dass man den Term erkennen kann, verrät aber den Term nicht wörtlich (ab Stufe 3 nennt sie den FAKTOR NICHT – er wird aus den Tabellenwerten bestimmt). Die drei Terme sind verschieden und stammen aus verschiedenen Sachkontexten.',
  fehler:
    'FORM fehler: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Aufgabe (aufgabe) und ihre vorgerechnete Lösung in 3–7 Zeilen (zeilen). Jede Zeile hat den Text, wie er auf dem Blatt steht (text, Rechnungen in Schulschreibweise OHNE LaTeX, z. B. „N(3) = 200 · 1,5³ = 675"), und – wenn die Zeile rechnet – die Rechnung allein (rechnung, z. B. „200 · 1,5^3") und das in der Zeile angegebene Ergebnis (ergebnis, z. B. „675"); sonst beide leer. GENAU EINE Zeile enthält einen typischen Fehler (fehlerZeile = ihre Nummer ab 1, höchstens 9): ein Rechenfehler ODER ein typischer Denkfehler (z. B. falscher Wachstumsfaktor 0,05 statt 1,05, lineares statt exponentielles Wachstum, falscher Exponent). Alle ANDEREN Zeilen sind fachlich und rechnerisch richtig, auch die Folgezeilen rechnen mit dem fehlerhaften Wert konsequent weiter. Die Fehlerzeilen der drei Teile sollen verschieden sein. erklaerung = kurze Erklärung des Fehlers mit Berichtigung (für die Lehrkraft). korrektur = die RICHTIGE Rechnung für das Endergebnis der Aufgabe als ein Ausdruck (z. B. „120 · 1,5^3"); ihr Ergebnis ist eine GANZE Zahl und weicht vom falschen Endergebnis ab.',
  sortieren:
    'FORM sortieren: 5–7 Karten (karten); loesungswort bleibt leer – die App vergibt je Karte eine Ziffer, der Code ist die Ziffernfolge in sortierter Reihenfolge. Alle Karten fragen nach DERSELBEN Größe in derselben Einheit (z. B. alle „Anzahl der Zellen" oder alle „Zeit in Stunden"), damit das Sortieren Sinn ergibt. Jede Karte: was auf der Karte steht (text – mit ALLEN Zahlen, die man braucht; die Rechnung sehen die Lernenden nicht), die Rechnung, die ihren Wert ergibt (rechnung), und ihre art. Alle Werte sind verschieden und nicht zu nah beieinander; die App ordnet sie und setzt die Ziffern. EINDEUTIG FORMULIERT (Praxisrückmeldung: „Aufgaben ungenau"): Jede Karte fragt direkt nach der Größe („Wie groß ist der Wachstumsfaktor JE STUNDE?"), nennt bei Faktoren und Zeitspannen ausdrücklich „je Schritt/je Stunde" oder „insgesamt" (nicht „vervierfachen sich in zwei Schritten") und benutzt keine Kunstwörter wie „Kontrollzahl".',
  luecken:
    'FORM luecken: 5–7 Merksätze zum Thema (saetze), in jedem GENAU EINE Lücke [[Fachbegriff]] (z. B. „Bei exponentiellem Wachstum wird der Bestand in gleichen Zeitschritten mit demselben [[Wachstumsfaktor]] multipliziert."). Jeder Fachbegriff kommt nur einmal vor. EINDEUTIG: In jede Lücke passt fachlich NUR ihr Begriff – kein anderer Lösungsbegriff und kein Ablenker (z. B. nicht „liegt der [[Zerfallsfaktor]] zwischen 0 und 1", wenn auch „Wachstumsfaktor" im Kasten steht und dort passen würde). Dazu 2–3 Ablenker (ablenker): Fachbegriffe, die naheliegend, aber in KEINER Lücke richtig sind – grammatisch passend (gleiches Geschlecht und gleiche Wortform wie die Lückenwörter, damit die Form nichts verrät) und nur ECHTE Fachbegriffe. Höchstens 9 Begriffe insgesamt. Die App vergibt die Ziffern zu den Begriffen selbst; jede Lücke liefert eine Stelle des Codes.'
}

/** Dieselben Formen für jedes andere Thema (18.12.2026): Beispiele ohne Wachstum, Inhalte allein aus Thema und Klasse */
const FORM_REGELN_ALLG = {
  tabelle:
    'FORM tabelle: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Sachsituation zur Geschichte und zum THEMA (situation), ein Term in der Variablen x, der zum Thema und zur Klasse passt (term, Schulschreibweise – z. B. eine Zuordnung „36 · x", ein Zusammenhang „3x + 5", eine Formel „x^2" oder „runde(π · x^2; 0)"; NUR Rechenarten, die die Klasse kennt), die Beschriftung der x-Spalte (xName) und der y-Spalte (yName), dazu 7–8 x-Werte (xWerte, ganze Zahlen von 0 bis 9, aufsteigend). WICHTIG: Für ALLE x-Werte ergibt der Term eine GANZE Zahl, und verschiedene x-Werte ergeben verschiedene Werte. Die Situation beschreibt den Zusammenhang so, dass man den Term finden kann, nennt ihn aber nicht wörtlich. Die drei Terme sind verschieden und stammen aus verschiedenen Sachkontexten.',
  fehler:
    'FORM fehler: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Aufgabe zum THEMA (aufgabe) und ihre vorgerechnete Lösung in 3–7 Zeilen (zeilen). Jede Zeile hat den Text, wie er auf dem Blatt steht (text, Rechnungen in Schulschreibweise OHNE LaTeX), und – wenn die Zeile rechnet – die Rechnung allein (rechnung) und das in der Zeile angegebene Ergebnis (ergebnis); sonst beide leer. GENAU EINE Zeile enthält einen typischen Fehler (fehlerZeile = ihre Nummer ab 1, höchstens 9): ein Rechenfehler ODER ein typischer Denkfehler des Themas (z. B. falsche Formel, Vorzeichen- oder Stellenwertfehler, Einheit nicht umgerechnet, falsche Regel angewandt). Alle ANDEREN Zeilen sind fachlich und rechnerisch richtig, auch die Folgezeilen rechnen mit dem fehlerhaften Wert konsequent weiter. Die Fehlerzeilen der drei Teile sollen verschieden sein. erklaerung = kurze Erklärung des Fehlers mit Berichtigung (für die Lehrkraft). korrektur = die RICHTIGE Rechnung für das Endergebnis der Aufgabe als ein Ausdruck; ihr Ergebnis ist eine GANZE Zahl (wenn nötig mit runde(…), und die Aufgabe sagt, worauf gerundet wird) und weicht vom falschen Endergebnis ab.',
  sortieren: FORM_REGELN_EXP.sortieren,
  luecken:
    'FORM luecken: 5–7 Merksätze zum THEMA (saetze), in jedem GENAU EINE Lücke [[Fachbegriff]] (z. B. „Im rechtwinkligen Dreieck heißt die längste Seite [[Hypotenuse]]."). Jeder Fachbegriff kommt nur einmal vor. EINDEUTIG: In jede Lücke passt fachlich NUR ihr Begriff – kein anderer Lösungsbegriff und kein Ablenker. Dazu 2–3 Ablenker (ablenker): Fachbegriffe, die naheliegend, aber in KEINER Lücke richtig sind – grammatisch passend (gleiches Geschlecht und gleiche Wortform wie die Lückenwörter, damit die Form nichts verrät) und nur ECHTE Fachbegriffe. Höchstens 9 Begriffe insgesamt. Die App vergibt die Ziffern zu den Begriffen selbst; jede Lücke liefert eine Stelle des Codes.'
}

/** Regeln je Form: Wachstumsthema mit seinen Beispielen, sonst themenneutral */
const formRegeln = (exp: boolean): Partial<Record<EscapeForm, string>> => ({
  ...gezeichnetRegeln(exp),
  ...neuRegeln(exp),
  ...(exp ? FORM_REGELN_EXP : FORM_REGELN_ALLG)
})

/**
 * Was der Rechner der App kann (Erweiterung 18.12.2026) – die KI schreibt jede rechnung so, dass sie nachrechenbar ist.
 * Codes brauchen ganze Zahlen: Wo das Thema krumme Werte liefert (π, Wurzeln, Winkel), rundet die rechnung ausdrücklich.
 */
const RECHNER =
  'RECHNUNGEN (rechnung, korrektur, fehlrechnung, term): Die App rechnet sie nach. Erlaubt: Zahlen mit Dezimalkomma, + − · : ^ und Klammern, Brüche als a/b, √(…) für Wurzeln, π, sin(…), cos(…), tan(…) im Gradmaß und arcsin(…), arccos(…), arctan(…) (Ergebnis in Grad), runde(Wert; Stellen) – Stellen = Nachkommastellen, −1 auf Zehner, −2 auf Hunderter, −3 auf Tausender –, ggT(a; b), kgV(a; b), abs(…), max(a; b), min(a; b). Argumente mit „;" trennen. Keine Variablen außer x im Term, keine Wörter, kein Logarithmus. Die rechnung ist IMMER der Rechenweg, nie bloß das Ergebnis (Runden: „runde(18462; -3)", nicht „18000"; Pythagoras: „√(5^2 + 12^2)"). Ergibt das Thema keine ganze Zahl (π, Wurzeln, Winkel), rundet die rechnung mit runde(…) auf eine ganze Zahl, und der Aufgabentext sagt, worauf gerundet wird. Der Text nennt die Stelle in Worten („auf Tausender"), nie als Zahl, und schreibt keine Hilfszahlen eines Verfahrens hin (z. B. 5 oder 49 beim Runden, 1 beim Nachfolger) – die App kennt sie.'

/** Antwortschema der KI je Fach */
export const escapeSchema = (meta: Pick<WorksheetMeta, 'subjectId'>): typeof ESCAPE_SCHEMA =>
  (escapeFachVon(meta.subjectId) === 'chemie'
    ? CHEMIE_ESCAPE_SCHEMA
    : escapeFachVon(meta.subjectId)
    ? FACH_ESCAPE_SCHEMA
    : ESCAPE_SCHEMA) as unknown as typeof ESCAPE_SCHEMA

export function escapeRegeln(meta: WorksheetMeta, setup: EscapeSetup, formen: EscapeForm[], sources?: SourceMaterial[]): string {
  const fach = escapeFachVon(meta.subjectId)
  if (fach) return fachRegeln(meta, setup, formen, fach, sources)
  const stufe = stufeVon(setup.stufe)
  const st = ESCAPE_STUFEN.find((x) => x.wert === stufe)!
  const exp = istExpThema(`${meta.topic} ${meta.learningGoals ?? ''}`)
  const regelnJe = formRegeln(exp)
  const du = Boolean(setup.einzel)
  const suche = setup.ausgabe === 'suche'
  const rechenFormen = formen.filter((f) => ['sortieren', 'domino', 'ausmal', 'punkte', 'verteilt', 'kreuzzahl', 'lochschablone'].includes(f))
  return [
    du
      ? 'Erstelle einen ESCAPE ROOM (Breakout) für EINZELARBEIT: Eine einzelne Person ist in einer Geschichte eingeschlossen und kommt nur frei, wenn sie alle Rätsel löst. Die App setzt Rätselkette, Codes, Nummern und Lücken selbst zusammen und rechnet alles nach. Du lieferst nur die Inhalte. ALLE Texte für die Lernenden (Geschichte, Einleitungen, Tipps, Fragen) sprechen die Person mit „du" an – nie „ihr", „euch", „euer", nie „gemeinsam" oder „die Gruppe".'
      : 'Erstelle einen ESCAPE ROOM (Breakout) für Gruppenarbeit: Die Gruppe ist in einer Geschichte eingeschlossen und kommt nur frei, wenn sie alle Rätsel löst. Die App setzt Rätselkette, Codes, Nummern und Lücken selbst zusammen und rechnet alles nach. Du lieferst nur die Inhalte.',
    `Klasse ${meta.grade}${
      meta.schoolTypeName ? `, ${meta.schoolTypeName}` : ''
    }. Die Klassenstufe legt fest, was die Lernenden schon KÖNNEN (nichts aus höheren Klassen); die Stufe legt fest, wie anspruchsvoll sie es anwenden müssen. Der Escape Room dient der ${
      istErarbeitung(meta)
        ? `Erarbeitung eines NEUEN Themas: Ohne Material der Lehrkraft führt Rätsel 1 das neue Verfahren in seiner einleitung an einem durchgerechneten Beispiel ein; die weiteren Rätsel wenden es an.`
        : meta.sheetType === 'wiederholung'
        ? 'Wiederholung.'
        : 'Festigung.'
    }`,
    exp
      ? ''
      : `THEMA: Alle Rätsel üben das Thema „${meta.topic}" – Inhalte, Rechenarten und Fachbegriffe kommen allein aus diesem Thema und dem Stoff bis Klasse ${meta.grade}. Kein Stoff eines anderen Themas (z. B. keine Potenzen, Wachstumsfaktoren oder Funktionen, wenn das Thema sie nicht hat). Rätsel, die nur Grundrechenarten üben, obwohl das Thema etwas anderes verlangt, verfehlen das Ziel. Die Beispiele in den Formregeln zeigen nur das FORMAT.`,
    `SCHWIERIGKEIT – ${
      exp ? st.prompt : st.promptAllg
    } Schwierigkeit entsteht durch die DENKLEISTUNG (Umkehraufgaben, Darstellungswechsel, Modelle vergleichen, Fehler erklären, Werte aus früheren Rätseln verknüpfen), NIE durch große Zahlen, lange Rechnungen, viele gleiche Aufgaben oder unklare Anweisungen. Sprache klar und altersgerecht.`,
    anspruchRegeln(stufe, false),
    formStufenRegeln(stufe, formen, undefined),
    escapeMaterialAuftrag(meta, sources, false),
    exp
      ? `KOMPETENZEN (exponentielles Wachstum): ${Object.entries(KOMPETENZEN)
          .map(([k, v]) => `${k} ${v}`)
          .join(
            '; '
          )}. Verteile die Rätsel auf möglichst verschiedene Kompetenzen; gib je Rätsel an, welche es prüft (kompetenzen) und den Anforderungsbereich (afb: I Reproduktion, II Zusammenhänge, III Transfer/Reflexion – nach der tatsächlichen Denkleistung, nicht nach Zahlengröße).`
      : 'Gib je Rätsel den Anforderungsbereich (afb: I, II oder III) nach der tatsächlichen Denkleistung an; kompetenzen darf leer bleiben.',
    rechenFormen.length
      ? `AUFGABENARTEN: Jede Rechenaufgabe (Karten, Kurzaufgaben, Kreuzzahl-Aufgaben, die Frage beim verteilten Wissen) hat eine art – was ist GESUCHT? ${
          exp
            ? 'wert (Funktionswert/Bestand), anfang (Anfangswert aus Endwert, Faktor und Zeit), faktor (Wachstumsfaktor aus zwei Werten), prozent (Prozentsatz aus zwei Werten), zeit (Zeitpunkt, wann ein Wert erreicht ist), vergleich (zwei Modelle/Angebote vergleichen), sonstiges.'
            : 'wert (das Ergebnis direkt ausrechnen), umkehr (eine Ausgangsgröße ist gesucht statt des Ergebnisses – z. B. den Grundwert aus Prozentwert und Prozentsatz, eine Kathete aus Hypotenuse und anderer Kathete, den Radius aus dem Flächeninhalt, die Lösung einer Gleichung, die Zahl, die gerundet einen Wert ergibt), vergleich (zwei Wege, Angebote oder Ergebnisse vergleichen) oder sonstiges.'
        } ${
          exp
            ? `Die App PRÜFT die Art aus den sichtbaren Zahlen: Bei anfang/faktor/prozent/zeit müssen der Text (oder der Bezug) die übrigen Größen nennen, und rechnung ist ein Ausdruck, der das GESUCHTE ergibt – ohne Logarithmus${
                setup.logarithmus
                  ? ' (Logarithmen sind bekannt, aber die rechnung soll trotzdem ohne log auskommen, z. B. bei Zeitpunkten einfach die Zahl)'
                  : '; Zeitpunkte müssen sich durch Probieren oder eine kleine Tabelle finden lassen (glatte Zahlen), die rechnung ist dann einfach die Zahl'
              }. Beispiel zeit: text „80 Kolonien, Verdopplung je Stunde: Nach wie vielen Stunden sind es 2560?", rechnung „5". Beispiel anfang: text „Nach 3 Tagen sind es 1350 Sporen, Faktor 1,5 je Tag. Wie viele waren es zu Beginn?", rechnung „1350 / 1,5^3". Ganze Anzahlen bleiben ganz (keine 12,5 Zellen).`
            : 'Bei umkehr nennt der Text alle bekannten Größen, aber NIE das Gesuchte; rechnung ist der Ausdruck, der das Gesuchte ergibt (z. B. „√(13^2 - 5^2)"). Ganze Anzahlen bleiben ganz.'
        } Der Aufgabentext verrät weder das Ergebnis noch die vollständige Rechnung (ein reiner Rechenausdruck wie „3/4 · 48" als ganze Aufgabe ist erlaubt) – die App prüft das.`
      : '',
    (() => {
      const plan = umkehrPlan(formen, stufe, exp)
      return plan.size
        ? `PFLICHTPLAN UMKEHRAUFGABEN (die App zählt nach und verwirft das Ergebnis, wenn er nicht erfüllt ist): ${[...plan.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([nr, arten]) => `Rätsel ${nr} (${formen[nr - 1]}): ${arten.map((a) => `eine Aufgabe mit art „${a}"`).join(' und ')}`)
            .join('; ')}. Jede davon so, dass das Gesuchte NICHT im Text steht und sich aus den genannten Zahlen ergibt. Die übrigen Aufgaben sind frei.`
        : ''
    })(),
    `BEZÜGE ZWISCHEN RÄTSELN: ${
      stufe >= 3
        ? `Mindestens ${stufe >= 5 ? 'ZWEI Rechenaufgaben brauchen' : 'EINE Rechenaufgabe braucht'} einen Wert aus einem FRÜHEREN Rätsel (z. B. ${
            exp ? 'den Wachstumsfaktor oder Startwert einer Tabelle aus Rätsel 1' : 'einen Wert einer Tabelle aus Rätsel 1'
          }, das richtige Ergebnis einer berichtigten Rechnung, ein Kartenergebnis)${
            stufe >= 5 ? ' – einer davon im LETZTEN oder VORLETZTEN Rätsel (eines mit Rechenaufgaben, nicht Wertetabelle/Graph-Trio)' : ''
          }. ${(() => {
            const plan = bezugPlan(formen, stufe)
            return plan.length
              ? `PFLICHTPLAN BEZÜGE (die App prüft nach): ${plan
                  .map((p) => `In Rätsel ${p.nach} (${formen[p.nach - 1]}) braucht eine Aufgabe ${p.was} aus Rätsel ${p.von} (${formen[p.von - 1]})`)
                  .join('; ')}.`
              : ''
          })()} Trage dann bei der Aufgabe bezug = Nummer des früheren Rätsels ein; der Text nennt die Zahl NICHT, sondern sagt, welcher Wert gemeint ist (z. B. „${
            exp ? 'Nehmt den Wachstumsfaktor der zweiten Tabelle aus dem Labor-Rätsel.' : 'Nehmt die Anzahl aus dem Lager-Rätsel.'
          }"). Die App prüft, dass die Zahl wirklich aus jenem Rätsel stammt. Die Werte sollen in der Geschichte eine Rolle haben (z. B. ${
            exp ? 'Kalibrierfaktor, verlorener Startwert' : 'eine verlorene Maßangabe, eine Anzahl aus der Lieferliste'
          }).`
        : 'Auf dieser Stufe nicht nötig (bezug leer).'
    }`,
    `RAHMENHANDLUNG (geschichte): ${
      setup.geschichte.trim()
        ? `Wunsch der Lehrkraft: ${setup.geschichte.trim()}.`
        : `Wähle eine Situation, die zum Thema passt; die Mathematik muss in ihr einen Sinn haben (z. B. ${
            exp ? 'ein Labor, in dem sich etwas ausbreitet' : 'eine Werkstatt, ein Museum oder eine Baustelle, wo genau diese Rechnungen gebraucht werden'
          }).`
    } 120–200 Wörter, spannend, aber nicht gruselig; ${
      du ? 'die Person' : 'die Gruppe'
    } ist eingeschlossen, ein Zahlenschloss sichert den Ausweg. Erzähle NUR die Handlung: Ort, Lage, warum die Mathematik gebraucht wird. Die SPIELREGELN (Zahl der Rätsel, wie Codes das nächste Rätsel öffnen, das Schloss, „beginnt beim ersten Rätsel") fügt die App als eigenen Absatz an – erwähne sie NICHT und nenne keine Zahl von Rätseln. NICHT erlaubt: „ein Teil des Codes erscheint", Bildschirme, die Codeteile anzeigen, eine laufende Zeit, ein Countdown. Sprich ${
      du ? 'die Person mit „du"' : 'die Gruppe mit „ihr"'
    } an.`,
    `Liefere GENAU ${formen.length} Rätsel in dieser Reihenfolge: ${formen
      .map((f, i) => `${i + 1}. ${f}`)
      .join(
        ', '
      )}. Das erste Rätsel ist ein zugänglicher Einstieg, danach steigen die Anforderungen (nicht bloß mehr Rechnungen); das letzte führt Bisheriges zusammen. Jedes Rätsel: form, titel (kurz, zur Geschichte passend${
      suche ? ', OHNE Nummer' : ''
    }), einleitung (1–2 Sätze als Übergang in der Geschichte: warum wird dieses Ergebnis gebraucht?), kompetenzen, afb und DREI gestufte Hilfen: tipp1 (strategisch: worauf achten, welche Angaben sind wichtig), tipp2 (konkreter mathematischer Hinweis zu DIESEM Rätsel, z. B. ${
      exp ? '„Teilt einen Wert durch den Wert einen Zeitschritt davor"' : '„Rechnet zuerst die Fläche des Rechtecks aus"'
    }), tipp3 (ein Teil des Lösungswegs vorgerechnet, aber nicht der Code). Keine Allgemeinplätze wie „Rechnet sorgfältig". Felder, die eine Form nicht braucht, bleiben leer ("" bzw. []).`,
    'KEINE WIEDERHOLUNGEN: Keine Aufgabe, kein Sachkontext und keine Zahlenkombination doppelt – auch nicht in verschiedenen Rätseln. Nicht überwiegend dieselbe Rechenform mit anderen Zahlen. Die App erkennt Wiederholungen und verwirft sie.',
    ...formen.filter((f, i) => formen.indexOf(f) === i).map((f) => regelnJe[f]),
    RECHNER,
    exp
      ? 'Zahlen mit Dezimalkomma; Potenzen als „^" oder hochgestellt. Sachlogik: passende Einheiten, plausible Größen, eindeutige Zeitschritte („je Stunde"), Prozent richtig als Faktor. Alles fachlich richtig – die App rechnet jede Rechnung nach und verwirft Rätsel, die nicht stimmen.'
      : 'Zahlen mit Dezimalkomma. Sachlogik: passende Einheiten, plausible Größen. Alles fachlich richtig – die App rechnet jede Rechnung nach und verwirft Rätsel, die nicht stimmen.',
    `vorkenntnisse: Was die Lernenden können müssen (eine Zeile, OHNE LaTeX${
      exp ? ', Terme in Schulschreibweise wie „f(x) = a · b^x"' : ''
    }). teacherNote: kurzer didaktischer Hinweis für die Lehrkraft – typische Fehler, worauf beim Besprechen achten; OHNE Zeitangabe (die Dauer setzt die App) und ohne Lösungen (die Codeübersicht erstellt die App).`
  ]
    .filter(Boolean)
    .join('\n\n')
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
  erklaerung: str('fehler: Erklärung des Fehlers, sonst leer'),
  korrektur: str('fehler: richtige Rechnung für das Endergebnis, sonst leer')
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
      tipp1: str('strategischer Hinweis'),
      tipp2: str('konkreter Hinweis zu diesem Rätsel'),
      tipp3: str('Teil des Lösungswegs, nicht der Code'),
      kompetenzen: arr(enumOf(Object.keys(KOMPETENZEN)), 'geprüfte Kompetenzen'),
      afb: enumOf(['I', 'II', 'III']),
      teile: arr(TEIL, 'tabelle/fehler: genau drei Teile, sonst leer'),
      loesungswort: str('immer leer lassen (Codes sind Zahlen; die App vergibt die Ziffern)'),
      karten: arr(
        obj({
          text: str(),
          rechnung: str(),
          art: enumOf([...AUFGABEN_ARTEN]),
          bezug: str('Nummer eines FRÜHEREN Rätsels, dessen Wert gebraucht wird, sonst leer')
        }),
        'sortieren/domino: Karten, sonst leer'
      ),
      saetze: arr(str('Satz mit genau einer [[Lücke]]'), 'luecken: Merksätze, sonst leer'),
      ablenker: arr(str(), 'luecken: Ablenker-Begriffe · trio: ein Ablenker-Term · sonst leer'),
      ...GEZEICHNET_SCHEMA_FELDER,
      ...NEU_SCHEMA_FELDER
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
  korrektur?: string
}
export interface EscapeRaetselAntwort extends GezeichnetAntwort, NeuAntwort {
  form?: string
  titel?: string
  einleitung?: string
  tipp1?: string
  tipp2?: string
  tipp3?: string
  kompetenzen?: string[]
  afb?: string
  teile?: EscapeTeil[]
  loesungswort?: string
  karten?: { text?: string; rechnung?: string; art?: string; bezug?: string }[]
  saetze?: string[]
  ablenker?: string[]
}
export interface EscapeAntwort {
  titel?: string
  geschichte?: { titel?: string; text?: string }
  vorkenntnisse?: string
  raetsel?: EscapeRaetselAntwort[]
  teacherNote?: string
  /** Geschichte (23.12.2026): bekannte Jahre des Themas aus einer eigenen, blinden KI-Anfrage – setzt die App, nicht die KI */
  leitjahre?: { jahr?: string; ereignis?: string }[]
}

// ---------- Aufbau (rein, ohne KI) ----------

function baueTabelle(r: EscapeRaetselAntwort, nr: number, rng: Rng, stufe = 3): Gebaut {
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
    // Ab Stufe 3 wird der Faktor aus der Tabelle bestimmt (Darstellungswechsel) – die Situation darf ihn nicht nennen
    const a0 = termWert(s(t.term), 0)
    const b0 = a0 ? termWert(s(t.term), 1)! / a0 : null
    if (stufe >= 3 && b0 !== null) {
      const z = sichtbareZahlen([s(t.situation)])
      const verraten = z.some((q) => Math.abs(q - b0) < 1e-9 || Math.abs(1 + q / 100 - b0) < 1e-9 || Math.abs(1 - q / 100 - b0) < 1e-9)
      if (verraten)
        probleme.push(`${marke}: Die Situation nennt den Faktor (${deZahl(b0)}) – ab Stufe 3 sollen ihn die Lernenden aus den Tabellenwerten bestimmen.`)
    }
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
  // Schritt 1 nach der Art der Terme (18.12.2026): „Faktor pro Zeitschritt" nur, wenn alle Tabellen exponentiell sind
  const art = tabellenArt((r.teile ?? []).slice(0, 3).map((t) => s(t.term)))
  const regel =
    art === 'faktor'
      ? { wort: 'den Faktor', wie: 'mit welchem Faktor' }
      : art === 'zuwachs'
      ? { wort: 'den Zuwachs', wie: 'um wie viel' }
      : { wort: 'die Regel', wie: 'nach welcher Regel' }
  return {
    bloecke,
    code: ziffern.join(''),
    herleitung: herleitung.join(' · '),
    schritte: [
      art === 'regel'
        ? stufe >= 3
          ? 'Findet zu jeder Tabelle aus passenden Zeilen heraus, nach welcher Regel (welchem Term) die Werte entstehen. Achtung: Nicht jeder x-Wert kommt vor.'
          : 'Ergänzt die drei Tabellen. Überlegt zuerst, nach welcher Regel aus x der Wert entsteht – nicht jeder x-Wert kommt in der Tabelle vor.'
        : stufe >= 3
        ? `Bestimmt zu jeder Tabelle zuerst aus zwei passenden Zeilen ${regel.wort} PRO SCHRITT (x um 1 größer) und stellt den Term auf. Achtung: Nicht jeder x-Wert kommt vor.`
        : `Ergänzt die drei Tabellen. Überlegt zuerst, ${regel.wie} sich der Wert PRO SCHRITT (x um 1 größer) ändert – nicht jeder x-Wert kommt in der Tabelle vor.`,
      'In der letzten Zeile jeder Tabelle fehlt der x-Wert. Findet durch Rechnen heraus, zu welchem x der Wert gehört – diese Zahl ist eine Ziffer des Codes.',
      'Tabelle 1 ergibt die erste Ziffer, Tabelle 2 die zweite, Tabelle 3 die dritte.'
    ],
    probleme
  }
}

/** Art der Tabellenterme: alle exponentiell (gleicher Faktor je Schritt), alle linear (gleicher Zuwachs) oder gemischt/anders */
export function tabellenArt(terme: string[]): 'faktor' | 'zuwachs' | 'regel' {
  const werte = terme.map((t) => [0, 1, 2, 3, 4].map((x) => termWert(t, x)))
  const gueltig = werte.filter((w) => w.every((y) => y !== null)) as number[][]
  if (!gueltig.length || gueltig.length < terme.length) return 'regel'
  const nah = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))
  const linear = (w: number[]): boolean => w.every((y, i) => i < 2 || nah(y - w[i - 1], w[1] - w[0]))
  const exponentiell = (w: number[]): boolean => w.every((y) => y !== 0) && !linear(w) && w.every((y, i) => i < 2 || nah(y / w[i - 1], w[1] / w[0]))
  if (gueltig.every(exponentiell)) return 'faktor'
  if (gueltig.every(linear)) return 'zuwachs'
  return 'regel'
}

function baueFehler(r: EscapeRaetselAntwort, nr: number, stufe = 3): Gebaut {
  const probleme: string[] = []
  const bloecke: WsBlock[] = []
  const ziffern: number[] = []
  const herleitung: string[] = []
  // Ab Stufe 3 hängt der Code auch von der BERICHTIGUNG ab: Zeilen von Lösung 1 und 2, dann das richtige Ergebnis von Lösung 3
  const mitKorrektur = stufe >= 3
  let korrigiert = ''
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
    const richtig = s(t.korrektur) ? rechne(s(t.korrektur)) : null
    const richtigGlatt = richtig !== null && ganz(richtig) ? Math.round(richtig) : null
    const letzteErg = s(zeilen[zeilen.length - 1]?.ergebnis)
    if (mitKorrektur && richtigGlatt === null)
      return void probleme.push(`${marke}: Die Berichtigung (korrektur) fehlt oder ergibt keine ganze Zahl („${s(t.korrektur)}").`)
    if (mitKorrektur && letzteErg && stimmt(s(t.korrektur), letzteErg))
      return void probleme.push(`${marke}: Das berichtigte Ergebnis ist dasselbe wie das falsche – der Fehler wirkt sich nicht aus.`)
    const text = `**Lösung ${k + 1}:** ${s(t.aufgabe)}\n\n${zeilen.map((z, i) => `**Zeile ${i + 1}:** ${zeige(ohneZeilenNummer(s(z.text)))}`).join('\n\n')}`
    const gap = mitKorrektur ? `Der Fehler steckt in Zeile [[${f}]]. Richtiges Ergebnis: [[${deZahl(richtigGlatt!)}]]` : `Der Fehler steckt in Zeile [[${f}]].`
    const answer = { ...emptyAnswer('gapText'), gapText: gap }
    bloecke.push(
      aufgabe(
        text,
        answer,
        `Fehler in Zeile ${f}: ${s(t.erklaerung)}${richtigGlatt !== null ? ` Richtig: ${s(t.korrektur)} = ${deZahl(richtigGlatt)}.` : ''}`,
        'finde'
      )
    )
    if (mitKorrektur && k === 2) korrigiert = String(richtigGlatt)
    else ziffern.push(f)
    herleitung.push(`Lösung ${k + 1}: Zeile ${f} – ${s(t.erklaerung)}${richtigGlatt !== null ? ` (richtig: ${deZahl(richtigGlatt)})` : ''}`)
  })
  const gueltig = ziffern.length + (korrigiert ? 1 : 0)
  if (gueltig < 3) probleme.push(`Rätsel ${nr}: Es braucht drei gültige vorgerechnete Lösungen (gültig: ${gueltig}).`)
  return {
    bloecke,
    code: ziffern.join('') + korrigiert,
    herleitung: herleitung.join(' · '),
    schritte: mitKorrektur
      ? [
          'Prüft die drei vorgerechneten Lösungen Zeile für Zeile. In jeder steckt genau ein Fehler – die Zeilen danach rechnen mit dem falschen Wert weiter (Folgefehler).',
          'Notiert die Zeile, in der der Fehler ENTSTEHT, und rechnet jede Aufgabe richtig zu Ende.',
          'Der Code: die Fehlerzeile von Lösung 1, die Fehlerzeile von Lösung 2, dann das richtige Ergebnis von Lösung 3 – ohne Leerzeichen hintereinander.'
        ]
      : [
          'Prüft die drei vorgerechneten Lösungen Zeile für Zeile. In jeder steckt genau ein Fehler – die Zeilen danach rechnen mit dem falschen Wert weiter.',
          'Die Nummer der Zeile, in der der Fehler ENTSTEHT, ist eine Ziffer des Codes.',
          'Lösung 1 ergibt die erste Ziffer, Lösung 2 die zweite, Lösung 3 die dritte.'
        ],
    probleme
  }
}

/** Sortierrätsel: Karten nach Wert ordnen; jede Karte trägt eine Ziffer, die Ziffern in sortierter Reihenfolge = Code (21.12.2026) */
function baueSortieren(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const karten = (r.karten ?? []).map((k) => ({ text: s(k.text), rechnung: s(k.rechnung), wert: rechne(s(k.rechnung)) }))
  const marke = `Rätsel ${nr} (Sortieren)`
  if (karten.length < 4 || karten.length > 8) probleme.push(`${marke}: 4 bis 8 Karten nötig (geliefert: ${karten.length}).`)
  const unklar = karten.filter((k) => k.wert === null)
  if (unklar.length) probleme.push(`${marke}: Rechnungen nicht auswertbar: ${unklar.map((k) => `„${k.rechnung}"`).join(', ')}.`)
  const sortiert = [...karten].filter((k) => k.wert !== null).sort((a, b) => a.wert! - b.wert!)
  for (let i = 1; i < sortiert.length; i++)
    if (Math.abs(sortiert[i].wert! - sortiert[i - 1].wert!) < 1e-9) probleme.push(`${marke}: Zwei Karten haben denselben Wert (${deZahl(sortiert[i].wert!)}).`)
  if (probleme.length) return { bloecke: [], code: '', herleitung: '', schritte: [], probleme }
  const ziffern = zifferncode(sortiert.length, rng)
  const items = sortiert.map((k, i) => `**${ziffern[i]}**  ${zeige(k.text)}`)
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
        sortiert.map((k, i) => `${i + 1}. ${ziffern[i]}: ${k.rechnung} = ${deZahl(k.wert!)}`).join('\n'),
        'ordne'
      )
    ],
    code: ziffern.join(''),
    herleitung: sortiert.map((k, i) => `${ziffern[i]} = ${deZahl(k.wert!)}`).join(' < '),
    schritte: [
      'Berechnet für jede Karte ihren Wert.',
      'Ordnet die Karten nach dem berechneten Wert, vom kleinsten zum größten.',
      'Lest die Ziffern der Karten in dieser Reihenfolge: Sie ergeben euren Code.'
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
  /*
   * Positionsabhängiger Code (Umbau 17.12.2026, Befund: die Summe 27 + 98 + … ergab bei JEDER Vertauschung der Begriffe
   * denselben Code): Jeder Begriff im Kasten trägt eine EIGENE Ziffer (alle verschieden, höchstens 10 Begriffe); die
   * Ziffern in der Reihenfolge der Sätze sind der Code. Jede falsche Zuordnung – vertauscht oder mit einem Ablenker –
   * ändert damit mindestens eine Stelle (keine Kollision möglich, im Test für alle Zuordnungen nachgeprüft).
   */
  const alle = [...woerter, ...ablenker]
  if (alle.length > 10)
    return { bloecke: [], code: '', herleitung: '', schritte: [], probleme: [`${marke}: Höchstens 10 Begriffe insgesamt (geliefert: ${alle.length}).`] }
  let ziffern: number[] = []
  for (let versuch = 0; versuch < 50; versuch++) {
    ziffern = shuffle(
      Array.from({ length: 10 }, (_, i) => i),
      rng
    ).slice(0, alle.length)
    if (ziffern[0] !== 0) break
  }
  const richtige = ziffern.slice(0, woerter.length)
  const code = richtige.join('')
  const kasten = alle.map((w, i) => `${w} ⟨${ziffern[i]}⟩`).sort((a, b) => a.localeCompare(b, 'de'))
  const lueckentext = saetze.map((x, i) => `${i + 1}. ${x}`).join('\n')
  const zeile = `Code: ${richtige.map((z) => `[[${z}]]`).join(' ')}`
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
        'Tragt die Ziffern hinter den eingesetzten Begriffen in der Reihenfolge der Sätze ein (Satz 1 zuerst).',
        { ...emptyAnswer('gapText'), gapText: zeile },
        `Code: ${code}`,
        'ergänze'
      )
    ],
    code,
    herleitung: woerter.map((w, i) => `Satz ${i + 1}: ${w} ⟨${richtige[i]}⟩`).join(' · '),
    kasten,
    schritte: [
      'Setzt die Fachbegriffe aus dem Wortkasten in die Merksätze ein.',
      'Hinter jedem Begriff steht eine Ziffer.',
      'Die Ziffern in der Reihenfolge der Sätze (Satz 1 zuerst) ergeben euren Code.'
    ],
    probleme
  }
}

/** Alle Zuordnungen der Kastenbegriffe zu den Lücken: liefert eine falsche Zuordnung denselben Code? (Test der Eindeutigkeit) */
export function lueckenKollision(kastenZiffern: number[], richtigeAnzahl: number): boolean {
  const richtig = kastenZiffern.slice(0, richtigeAnzahl).join('')
  let kollision = false
  const gehe = (gewaehlt: number[]): void => {
    if (kollision) return
    if (gewaehlt.length === richtigeAnzahl) {
      const falsch = gewaehlt.some((g, i) => g !== i)
      if (falsch && gewaehlt.map((g) => kastenZiffern[g]).join('') === richtig) kollision = true
      return
    }
    for (let i = 0; i < kastenZiffern.length; i++) if (!gewaehlt.includes(i)) gehe([...gewaehlt, i])
  }
  gehe([])
  return kollision
}

/**
 * Die Antwort der KI → Bausteine der Mappe. Rein und prüfbar: `probleme` nennt alles, was das Programm nicht
 * bestätigen konnte (ungültige Rätsel fehlen dann bzw. sind unvollständig) – der Erzeuger fragt damit einmal nach.
 */
export function escapeBloecke(
  meta: WorksheetMeta,
  setup: EscapeSetup,
  d: EscapeAntwort,
  seed?: number,
  sources?: SourceMaterial[]
): { bloecke: WsBlock[]; probleme: string[]; titel: string } {
  const rng = createRng(seed ?? Math.floor(Math.random() * 2 ** 31))
  const formen = escapeReihenfolge(setup.formen, meta)
  const stufe = stufeVon(setup.stufe)
  const exp = istExpThema(`${meta.topic} ${meta.learningGoals ?? ''}`)
  const suche = setup.ausgabe === 'suche'
  const fach = escapeFachVon(meta.subjectId)
  const en = allesEnglisch(meta)
  const kennungen = buchAbschnitte(sources).map((b) => b.kennung)
  const material = materialText(sources)
  const probleme: string[] = []
  const raetsel = d.raetsel ?? []
  const einstieg: EscapeBlock = {
    id: newId(),
    type: 'escape',
    rolle: 'einstieg',
    title: s(d.geschichte?.titel) || 'Einstieg',
    text: s(d.geschichte?.text),
    ...(setup.einzel ? { einzel: true } : {}),
    ...(suche ? { suche: true } : {}),
    ...(en ? { en: true } : {}),
    steckbrief: {
      dauer: escapeDauer(formen, stufe),
      gruppe: setup.einzel ? 'Einzelarbeit' : setup.gruppe || '2–4',
      vorkenntnisse: s(d.vorkenntnisse),
      ziel: `${
        meta.sheetType === 'wiederholung' ? 'Wiederholung' : meta.sheetType === 'erarbeitung' ? 'Erarbeitung (neues Thema)' : 'Festigung'
      } · Schwierigkeit ${stufe} von 5: ${schwierigkeitMitSchwerpunkt(stufe, fach ? fachStufenName(fach, stufe) : stufenName(stufe))}`
    }
  }
  if (!einstieg.text) probleme.push('Die Einstiegsgeschichte fehlt.')
  else {
    probleme.push(...geschichteProbleme(einstieg.text, formen.length))
    // Die Spielregeln schreibt die App – sie stimmen damit immer mit der Mechanik überein (18.12.2026)
    einstieg.text = `${einstieg.text}\n\n${
      en
        ? spielregelnEn(formen.length, suche, suche && setup.ablenker !== false)
        : escapeSpielregeln(formen.length, suche, suche && setup.ablenker !== false, Boolean(setup.einzel))
    }`
  }
  // Erst alle Rätsel bauen, dann übergreifend prüfen (Bezüge brauchen die Werte früherer Rätsel)
  const gebaut: { nr: number; form: EscapeForm; r: EscapeRaetselAntwort; g: Gebaut; items: RechenItem[]; liefert: number[] }[] = []
  formen.forEach((form, i) => {
    const nr = i + 1
    // Das Rätsel dieser Form (die KI soll die Reihenfolge einhalten; sonst das erste unbenutzte dieser Form)
    const r0 = raetsel[i]?.form === form ? raetsel[i] : raetsel.find((x, k) => x.form === form && k >= i)
    if (!r0) return void probleme.push(`Rätsel ${nr} (${formInfo(form).label}) fehlt in der Antwort.`)
    // „1927 + 1 + 3 = 1931" (Probe-Raum Weimar 23.12.2026: das Rätsel fiel deshalb weg): ein angehängtes Ergebnis fällt
    // weg; stimmt es nicht mit der Rechnung überein, meldet es die App
    const ohneGleich = (t: unknown): RegExpExecArray | null => (form === 'verteilt' ? /^(.*[^=\s])\s*=\s*(-?\d[\d.,]*)\s*$/.exec(s(t)) : null)
    const gleich = ohneGleich(r0.rechnung)
    const gleichW = ohneGleich((r0 as FachRaetselAntwort).widerspruchRechnung)
    const r =
      gleich || gleichW
        ? {
            ...r0,
            ...(gleich ? { rechnung: gleich[1].trim() } : {}),
            ...(gleichW ? { widerspruchRechnung: gleichW[1].trim() } : {})
          }
        : r0
    if (gleich && rechne(gleich[1]) !== Number(gleich[2].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')))
      probleme.push(`Rätsel ${nr}: Die Rechnung „${s(r0.rechnung)}" geht nicht auf – links und rechts vom Gleichheitszeichen stehen verschiedene Werte.`)
    const bauer: Record<EscapeForm, () => Gebaut> = {
      tabelle: () => baueTabelle(r, nr, rng, stufe),
      fehler: () => baueFehler(r, nr, stufe),
      sortieren: () => baueSortieren(r, nr, rng),
      luecken: () => baueLuecken(r, nr, rng),
      domino: () => baueDomino(r, nr, rng),
      trio: () => baueTrio(r, nr, rng),
      ausmal: () => baueAusmal(r, nr, rng),
      punkte: () => bauePunkte(r, nr, rng),
      verteilt: () =>
        fach === 'geschichte'
          ? verteiltGeschichte(
              baueVerteilt(r, nr, Boolean(setup.einzel), bezugZahl(r as FachRaetselAntwort)),
              r as FachRaetselAntwort,
              nr,
              stufe,
              bezugZahl(r as FachRaetselAntwort)
            )
          : fach === 'chemie'
          ? chemieVerteilt(r, nr, Boolean(setup.einzel))
          : baueVerteilt(r, nr, Boolean(setup.einzel)),
      labyrinth: () => baueLabyrinth(r, nr, rng),
      kreuzzahl: () => (fach === 'chemie' ? chemieKreuzzahl(r, nr, rng) : baueKreuzzahl(r, nr, rng)),
      lochschablone: () => (fach === 'chemie' ? chemieLochschablone(r, nr, rng) : baueLochschablone(r, nr, rng)),
      grammatik: () => baueGrammatik(r as FachRaetselAntwort, nr, rng, en),
      zuordnung: () => baueZuordnung(r as FachRaetselAntwort, nr, rng, en),
      textfehler: () => baueTextfehler(r as FachRaetselAntwort, nr, en, fach ?? 'englisch', stufe),
      textlabyrinth: () => baueTextlabyrinth(r as FachRaetselAntwort, nr, rng, en, fach ?? 'englisch', stufe),
      zeitstrahl: () => baueZeitstrahl(r as FachRaetselAntwort, nr, rng, stufe),
      datieren: () => baueDatieren(r as FachRaetselAntwort, nr, stufe),
      anachronismus: () => baueAnachronismus(r as FachRaetselAntwort, nr, stufe, rng),
      verfasser: () => baueVerfasser(r as FachRaetselAntwort, nr, rng, stufe),
      urteil: () => baueUrteil(r as FachRaetselAntwort, nr, rng, stufe),
      chiffre: () => baueChiffre(r as FachRaetselAntwort, nr, rng, stufe, Number(meta.grade) || 8),
      gleichung: () => baueGleichung(r as FachRaetselAntwort, nr, rng, Number(meta.grade) || 9),
      element: () => baueElement(r as FachRaetselAntwort, nr),
      molmasse: () => baueMolmasse(r as FachRaetselAntwort, nr),
      ghs: () => baueGhs(r as FachRaetselAntwort, nr, rng),
      strukturname: () => baueStrukturName(r as FachRaetselAntwort, nr, rng, stufe),
      strukturfehler: () => baueStrukturFehler(r as FachRaetselAntwort, nr, rng, stufe)
    }
    const g1 = bauer[form]()
    // Fächer (21.12.2026): Erarbeitung – Fundstellen prüfen, Infotext als Text vor die Aufgaben
    const g00 = fach ? fachErgaenzen(g1, r as FachRaetselAntwort, form, nr, meta, kennungen, en) : g1
    // Stufen je Form (21.12.2026): ab Stufe 4 prüft das Programm, ob die Form die Stufe wirklich verlangt
    const stufenBefunde = formStufenProbleme(form, r as never, stufe, fach ?? undefined, nr, g00.code, material)
    const g0 = stufenBefunde.length ? { ...g00, probleme: [...g00.probleme, ...stufenBefunde] } : g00
    // Einzelarbeit: feste Anweisungen der App mit „du" (die Texte der KI kommen schon so)
    const g: Gebaut =
      setup.einzel && !en
        ? { ...g0, schritte: g0.schritte.map(alsDu), bloecke: g0.bloecke.map((b) => (b.type === 'task' ? { ...b, instruction: alsDu(b.instruction) } : b)) }
        : g0
    probleme.push(...g.probleme)
    // Chemie: Rechnungen prüft die App mit dem Periodensystem (escapeChemie.ts), nicht mit den Mathe-Regeln
    const items = fach === 'chemie' ? [] : rechenItems(form, r, nr, (g0 as Gebaut & { genutzt?: number[] }).genutzt)
    gebaut.push({ nr, form, r, g, items, liefert: liefertVon(form, r, items) })
  })
  // ---- Rechenaufgaben zentral prüfen: Zahlen im Text, Art (aus den sichtbaren Zahlen), Bezüge
  const liefert = new Map(gebaut.map((x) => [x.nr, x.liefert]))
  const bezuege: { von: number; nach: number; wert: string }[] = []
  const alleItems: RechenItem[] = []
  for (const x of gebaut) {
    const fehlerHier: string[] = []
    for (const it of x.items) {
      alleItems.push(it)
      const quelle = it.bezug && it.bezug < it.nr ? liefert.get(it.bezug) ?? [] : []
      if (it.bezug >= it.nr && it.bezug) {
        fehlerHier.push(`${it.marke}: Der Bezug zeigt auf Rätsel ${it.bezug}, das noch nicht gelöst ist (nur frühere Rätsel).`)
        it.bezug = 0
      }
      // Verrät der Text Ergebnis oder Rechenweg? (18.12.2026; Labyrinth-Aussagen enthalten ihre Rechnung absichtlich)
      if (x.form !== 'labyrinth') {
        const v = verraet(it.text, it.rechnung, it.wert)
        if (v) fehlerHier.push(`${it.marke}: ${v} („${it.text}")`)
        // Die rechnung ist der Rechenweg, nicht bloß das Ergebnis (außer bei Umkehraufgaben wie Zeitpunkten)
        if (/^\s*-?\d+(?:[.,]\d+)*\s*$/.test(it.rechnung) && !UMKEHR.includes(it.art) && x.form !== 'verteilt')
          fehlerHier.push(
            `${it.marke}: Die Rechnung „${it.rechnung}" ist nur das Ergebnis – als nachrechenbaren Ausdruck angeben (z. B. „runde(18462; -3)", „√(5^2 + 12^2)", „ggT(12; 18)").`
          )
      }
      const umkehr = exp && EXP_UMKEHR.includes(it.art)
      if (umkehr) {
        // Umkehraufgabe: aus den sichtbaren Zahlen (und ggf. genau EINEM Wert des Bezugsrätsels) muss sich das Gesuchte ergeben
        const ohne = artPasst(it.art, [it.text], it.wert)
        if (it.bezug) {
          const genutzt = ohne ? undefined : quelle.find((q) => artPasst(it.art, [it.text], it.wert, [q]))
          if (ohne) fehlerHier.push(`${it.marke}: Bezug auf Rätsel ${it.bezug} ohne Nutzen – alle Zahlen stehen schon im Text.`)
          else if (genutzt === undefined)
            fehlerHier.push(
              `${it.marke}: Mit den Werten aus Rätsel ${it.bezug} lässt sich „${it.text}" nicht als ${it.art} lösen (Ergebnis ${deZahl(it.wert)}).`
            )
          else {
            it.bezugWerte = [genutzt]
            bezuege.push({ von: it.bezug, nach: it.nr, wert: deZahl(genutzt) })
          }
        } else if (!ohne)
          fehlerHier.push(
            `${it.marke}: „${it.text}" ist als ${it.art} angegeben, lässt sich aber aus den genannten Zahlen nicht so lösen (Ergebnis ${deZahl(
              it.wert
            )}). Startwert, Faktor/Prozentsatz, Zeit und Endwert so nennen, dass genau das Gesuchte fehlt.`
          )
        continue
      }
      // Direkte Aufgabe: jede Zahl der Rechnung steht im Text – oder kommt (bei Bezug) aus dem früheren Rätsel
      // (verteiltes Wissen ohne Bezug prüft baueVerteilt schon selbst)
      if (x.form === 'verteilt' && !it.bezug) continue
      const fehlt = zahlenFehlen([it.text], it.rechnung)
      if (it.bezug) {
        const b = bezugPruefen(
          it,
          fehlt.map((z) => Number(z.replace(/\./g, '').replace(',', '.'))),
          liefert
        )
        if (b.problem) fehlerHier.push(b.problem)
        else {
          it.bezugWerte = b.werte
          bezuege.push({ von: it.bezug, nach: it.nr, wert: b.werte.map(deZahl).join(', ') })
        }
      } else if (fehlt.length) fehlerHier.push(`${it.marke}: Im Aufgabentext fehlen Zahlen der Rechnung – „${it.text}" (es fehlt: ${fehlt.join(', ')}).`)
    }
    probleme.push(...fehlerHier)
  }
  probleme.push(...wiederholungen(alleItems, stufe))
  // ---- Fächer: Bezüge auf frühere Rätsel (21.12.2026, abgestimmt „Rätsel verknüpfen" auch außerhalb der Mathematik)
  const fachBezug: { gueltig: { von: number; nach: number; wert: string; app?: boolean }[]; probleme: string[] } = fach
    ? fachBezuegePruefen(gebaut, stufe, einstieg.text)
    : { gueltig: [], probleme: [] }
  // Geheimschrift ohne gültigen Bezug: sonst stünde „Holt euch den Schlüssel aus dem früheren Rätsel" ohne Hinweis da
  // (Probe-Raum Jg. 7, 22.12.2026) – dann die Schlüsselfrage, die die KI als Ersatz mitliefert
  for (const x of gebaut) {
    const r = x.r as FachRaetselAntwort
    if (x.form !== 'chiffre' || !s(r.bezugVon) || fachBezug.gueltig.some((b) => b.nach === x.nr)) continue
    const ersatz = baueChiffre({ ...r, bezugVon: '', bezugWert: '', bezugHinweis: '' }, x.nr, rng, stufe, Number(meta.grade) || 8)
    if (ersatz.code) x.g = ersatz
    else probleme.push(`Rätsel ${x.nr} (Geheimschrift): Ohne gültigen Bezug fehlt der Schlüssel – bitte eine schluesselFrage mitliefern.`)
  }
  // Fehlende Bezüge ergänzt die App (23.12.2026, abgestimmt): Ziffern-Verknüpfung mit dem Code eines früheren Rätsels
  // Stufe 5 (23.12.2026, abgestimmt „alle Rätsel verketten"): jedes Rätsel ab dem zweiten hängt an einem früheren –
  // mindestens die Pflichtzahl, darüber hinaus so viele, wie sich verknüpfen lassen
  if (fach) {
    const pflicht = fachBezugMin(stufe, gebaut.length)
    const ziel =
      stufe >= 5
        ? Math.max(pflicht, gebaut.filter((x) => x.nr > 1 && (/^\d{2,9}$/.test(x.g.code) || fachBezug.gueltig.some((b) => b.nach === x.nr))).length)
        : pflicht
    const ergaenzt = bezuegeErgaenzen(gebaut, fachBezug.gueltig, ziel, stufe, en, Boolean(setup.einzel), rng)
    if (ergaenzt.length) {
      fachBezug.gueltig.push(...ergaenzt)
      fachBezug.probleme = fachBezug.probleme.filter((p) => !/verlangt (einen Bezug|\d Bezüge)|Einer der Bezüge gehört/.test(p))
      const noetig = pflicht
      const letzte = Math.max(0, ...gebaut.map((x) => x.nr))
      if (fachBezug.gueltig.length < noetig)
        fachBezug.probleme.push(
          `Stufe ${stufe} verlangt ${noetig === 1 ? 'einen Bezug' : `${noetig} Bezüge`} auf frühere Rätsel (gültig: ${fachBezug.gueltig.length}).`
        )
      else if (stufe >= 5 && !fachBezug.gueltig.some((b) => b.nach >= letzte - 1))
        fachBezug.probleme.push('Stufe 5: Einer der Bezüge gehört ins letzte oder vorletzte Rätsel.')
    }
  }
  probleme.push(...fachBezug.probleme)
  // ---- Meta-Schlussschloss (22.12.2026, didactics/escapeMeta.ts): ab Stufe 4 in allen Fächern, in Geschichte auch
  // darunter, wenn der Schlusscode sonst eine Jahreszahl wäre
  let schlussSchloss: MetaSchloss | null = null
  const kettenCodes = gebaut.map((x) => ({ nr: x.nr, code: x.g.code }))
  if (
    kettenCodes.every((x) => x.code) &&
    metaNoetig(
      stufe,
      fach === 'geschichte',
      kettenCodes.map((x) => x.code)
    )
  ) {
    schlussSchloss = baueMetaSchloss(kettenCodes, rng)
    const letzte = gebaut[gebaut.length - 1]
    if (schlussSchloss) {
      letzte.g = {
        ...letzte.g,
        code: schlussSchloss.code,
        herleitung: `${letzte.g.herleitung ? `${letzte.g.herleitung} · ` : ''}${metaHerleitung(schlussSchloss, kettenCodes[kettenCodes.length - 1].code)}`
      }
      const alt = en ? 'The code of the last puzzle opens the lock.' : 'Der Code des letzten Rätsels öffnet das Schloss.'
      einstieg.text = einstieg.text.replace(alt, en ? META_REGEL_EN : setup.einzel ? alsDu(META_REGEL) : META_REGEL)
    }
  }
  // ---- Schlusscode nicht ratbar (Probe-Räume 22.12.2026: 1789 und 1949 standen schon im Raum bzw. kamen früher heraus –
  // eine Gruppe probiert sie am Schloss einfach aus, ohne das letzte Rätsel zu lösen)
  if (fach) {
    const letzte = gebaut[gebaut.length - 1]
    if (letzte && !schlussSchloss && /^\d{3,4}$/.test(letzte.g.code)) {
      const frueher = [
        meta.topic,
        s(meta.learningGoals),
        einstieg.text,
        ...gebaut.filter((y) => y !== letzte).flatMap((y) => [fachSicht(y.r as FachRaetselAntwort, y.g), ...(y.g.ergebnisse ?? [])])
      ].join(' ')
      if (alsWort(frueher, letzte.g.code))
        probleme.push(
          `Rätsel ${letzte.nr}: Der Schlusscode ${letzte.g.code} steht schon im Raum (Thema, Einstieg oder ein früheres Rätsel) bzw. kommt dort heraus – eine Gruppe könnte ihn am Schloss einfach ausprobieren. Ein anderes Ereignis wählen, dessen Jahr nirgends genannt wird und kein Leitdatum des Themas ist.`
        )
    }
  }
  // ---- Leitjahre (23.12.2026, abgestimmt „blinde KI-Liste"): Ein Code, der ein bekanntes Jahr des Themas ist, wird am
  // Schloss einfach ausprobiert – auch wenn er nirgends im Raum steht (Probe-Räume: 1795, 1952). Das letzte Rätsel schützt
  // ein Meta-Schloss; Codes, die die App mit einem früheren Code verrechnet hat, sind kein Jahr mehr.
  const leitTreffer: string[] = []
  if (fach && d.leitjahre?.length) {
    const leit = new Map(d.leitjahre.map((l) => [s(l.jahr).replace(/\D/g, ''), s(l.ereignis)] as const).filter(([j]) => /^\d{3,4}$/.test(j)))
    for (const x of gebaut) {
      if (x === gebaut[gebaut.length - 1] && schlussSchloss) continue
      const ereignis = leit.get(x.g.code)
      if (ereignis === undefined) continue
      leitTreffer.push(`Rätsel ${x.nr}: ${x.g.code}${ereignis ? ` (${ereignis})` : ''}`)
      probleme.push(
        `Rätsel ${x.nr}: Der Code ${x.g.code} ist ein bekanntes Jahr des Themas${
          ereignis ? ` (${ereignis})` : ''
        } – eine Gruppe probiert es am Schloss einfach aus, ohne das Rätsel zu lösen. Ein anderes Ereignis wählen, dessen Jahr nicht zu den Leitdaten gehört.`
      )
    }
  }
  // ---- Wortcodes: nicht aus Thema, Fachsprache oder Geschichte erratbar
  const kontext = [meta.topic, einstieg.text, einstieg.title, ...gebaut.map((x) => s(x.r.titel)), ...gebaut.map((x) => s(x.r.einleitung))]
  for (const x of gebaut)
    if (formInfo(x.form).code === 'wort' && x.g.code) {
      const zuNah = wortZuNah(x.g.code, kontext)
      if (zuNah) probleme.push(`Rätsel ${x.nr}: ${zuNah}`)
    }
  // ---- Stufenregeln und Bericht
  const codes = gebaut.map((x) => x.g.code).filter(Boolean)
  const zusatz = [
    {
      name: 'Codes nachgerechnet',
      ok: gebaut.every((x) => x.g.code),
      art: 'hart' as const,
      text: gebaut.every((x) => x.g.code) ? 'Alle Codes vom Programm aus den Rätseldaten gebildet.' : 'Mindestens ein Rätsel hat keinen gültigen Code.'
    },
    {
      name: 'Zugangscodes verschieden',
      ok: new Set(codes).size === codes.length,
      art: 'hart' as const,
      text: new Set(codes).size === codes.length ? 'Keine zwei Rätsel haben denselben Code.' : 'Zwei Rätsel haben denselben Code.'
    },
    {
      name: 'Geschichte passt zur Mechanik',
      ok: !geschichteProbleme(einstieg.text, formen.length).length,
      art: 'heuristisch' as const,
      text: geschichteProbleme(einstieg.text, formen.length).join(' ') || 'Keine Widersprüche zur Code-Mechanik gefunden (Stichwortprüfung).'
    },
    // Englisch/Geschichte: keine Rechenaufgaben – die Prüfung entfällt (Praxislauf 18.12.2026)
    ...(fach
      ? []
      : [
          {
            name: 'Wiederholungen',
            ok: !wiederholungen(alleItems, stufe).length,
            art: 'hart' as const,
            text: wiederholungen(alleItems, stufe).join(' ') || `${alleItems.length} Rechenaufgaben, keine doppelt.`
          }
        ])
  ]
  if (new Set(codes).size < codes.length) probleme.push('Zwei Rätsel ergeben denselben Code – die Kette wäre mehrdeutig.')
  if (fach) {
    // Englisch/Geschichte: keine Rechenregeln der Mathematik; Bericht mit Quellenkennzeichnung (Geschichte)
    const quellenFehler = gebaut
      .filter((x) => x.form === 'textlabyrinth')
      .map((x) => quellenZeile((x.r as FachRaetselAntwort).quelle, fach).problem)
      .filter(Boolean)
    if (d.leitjahre?.length)
      zusatz.push({
        name: 'Bekannte Jahre des Themas',
        ok: !leitTreffer.length,
        art: 'hart' as const,
        text: leitTreffer.length
          ? `Diese Codes sind bekannte Jahre des Themas und lassen sich am Schloss ausprobieren: ${leitTreffer.join('; ')}.`
          : `Kein Code ist eines der ${d.leitjahre.length} bekannten Jahre des Themas (eigene KI-Anfrage ohne Kenntnis des Raums).`
      })
    if (fachBezugMin(stufe, gebaut.length))
      zusatz.push({
        name: 'Bezüge zwischen Rätseln',
        ok: !fachBezug.probleme.length,
        art: 'hart' as const,
        text:
          fachBezug.probleme.join(' ') ||
          fachBezug.gueltig
            .map((b) => (b.app ? `Rätsel ${b.nach} braucht ${b.wert} (von der App ergänzt).` : `Rätsel ${b.nach} braucht „${b.wert}" aus Rätsel ${b.von}.`))
            .join(' ')
      })
    einstieg.bericht = fachBericht(fach, stufe, zusatz, {
      kennzeichnung: !quellenFehler.length,
      text: quellenFehler.length
        ? quellenFehler.join(' ')
        : 'Quellen der KI tragen den Hinweis „nachempfunden"; echte Quellen nennen ihre Herkunft. Infokarten bitte beim Durchsehen prüfen.'
    })
    einstieg.bericht.abhaengigkeiten = fachBezug.gueltig
  } else {
    const pruefung = stufenPruefung(stufe, formen, alleItems, bezuege, zusatz, exp)
    probleme.push(...pruefung.probleme)
    einstieg.bericht = pruefung.bericht
  }
  // ---- Bausteine: Suchmodus mischt die Rätsel (das Starträtsel bleibt vorn), die Kette steht in kettenNr
  const gruppen: WsBlock[][] = []
  const reihe = suche && gebaut.length > 2 ? [gebaut[0], ...shuffle(gebaut.slice(1), rng)] : gebaut
  for (const x of reihe) {
    const { nr, form, r, g } = x
    const titel = s(r.titel) || formInfo(form).label
    const bezuegeHier = x.items.filter((it) => it.bezug && it.bezug < nr && it.bezugWerte)
    const fachBezugHier = fachBezug.gueltig.find((b) => b.nach === nr)
    const nameVon = (k: number): string =>
      suche
        ? `„${s(gebaut.find((y) => y.nr === k)?.r.titel) || formInfo(gebaut.find((y) => y.nr === k)?.form ?? form).label}"`
        : `${en ? 'puzzle' : 'Rätsel'} ${k}`
    // Ab Stufe 4 weniger Anleitung (21.12.2026): nur noch, wie der Code gebildet wird
    /*
     * Schlussschloss (Probe-Raum Revolution 23.12.2026: „Beim Code kann sowohl 5867 als auch der Schlusscode gemeint sein"):
     * Im letzten Rätsel heißt, was die Lernenden herausbekommen, „Ergebnis" – den Code bildet erst das Schlussschloss.
     */
    const istMeta = Boolean(schlussSchloss && schlussSchloss.letzte === nr)
    const alsErgebnis = (t: string): string =>
      istMeta
        ? t
            .replace(/\beuren Code\b/g, 'euer Ergebnis')
            .replace(/\beuer Code\b/g, 'euer Ergebnis')
            .replace(/\bdeinen Code\b/g, 'dein Ergebnis')
            .replace(/\bdein Code\b/g, 'dein Ergebnis')
            .replace(/\beures Codes\b/g, 'eures Ergebnisses')
            .replace(/\bdeines Codes\b/g, 'deines Ergebnisses')
            .replace(/Das Ergebnis( \(ohne Einheit\))? ist euer Ergebnis\./g, 'Notiert das Ergebnis$1.')
            .replace(/Das Ergebnis( \(ohne Einheit\))? ist dein Ergebnis\./g, 'Notiere das Ergebnis$1.')
            .replace(/Bevor ihr ihn eingebt:/g, 'Danach:')
            .replace(/Bevor du ihn eingibst:/g, 'Danach:')
            .replace(/\byour code\b/gi, 'your result')
            .replace(/Before you enter it:/g, 'Then:')
        : t
    const schritte = (stufe >= 4 && g.schritte.length > 1 ? [g.schritte[g.schritte.length - 1]] : g.schritte).map(alsErgebnis)
    const kopf: EscapeBlock = {
      id: newId(),
      type: 'escape',
      rolle: 'raetsel',
      title: titel,
      // Absätze (Leerzeile) – ein einfacher Zeilenwechsel liefe im Text zu einem Absatz zusammen
      text: [
        s(r.einleitung),
        fachBezugHier && !fachBezugHier.app ? s((r as FachRaetselAntwort).bezugHinweis) : '',
        ...(schritte.length === 1 && g.schritte.length > 1
          ? [`**${istMeta ? (en ? 'Result' : 'Ergebnis') : 'Code'}:** ${schritte[0].replace(/^der code:\s*/i, '')}`]
          : schritte.map((t, k) => `**${en ? 'Step' : 'Schritt'} ${k + 1}:** ${t}`)),
        schlussSchloss && schlussSchloss.letzte === nr ? metaText(schlussSchloss, nameVon, en, Boolean(setup.einzel)) : ''
      ]
        .filter(Boolean)
        .join('\n\n'),
      form,
      code: g.code,
      herleitung: g.herleitung,
      kettenNr: nr,
      ...(r.kompetenzen?.length ? { kompetenzen: r.kompetenzen.filter((k) => k in KOMPETENZEN) } : {}),
      ...(['I', 'II', 'III'].includes(s(r.afb)) ? { afb: s(r.afb) as 'I' | 'II' | 'III' } : {}),
      ...(bezuegeHier.length ? { bezuege: bezuegeHier.map((it) => ({ von: it.bezug, wert: (it.bezugWerte ?? []).map(deZahl).join(', ') })) } : {}),
      ...(fachBezugHier ? { bezuege: [{ von: fachBezugHier.von, wert: fachBezugHier.wert }] } : {}),
      ...(g.kasten ? { kasten: g.kasten } : {}),
      pageBreakBefore: true,
      ...(g.probleme.length ? { warnings: g.probleme.map((p) => `[Escape] ${p}`) } : {})
    }
    // Drei Hilfestufen; bei Bezügen zuletzt eine Karte mit dem gebrauchten Wert (keine Sackgasse durch einen Fehler davor)
    const quelleName = (k: number): string => (suche ? `„${s(gebaut.find((y) => y.nr === k)?.r.titel)}"` : `Rätsel ${k}`)
    const bezugKarte = bezuegeHier.length
      ? `Falls ein Wert aus einem früheren Rätsel nicht passt: ${bezuegeHier
          .map((it) => `Aus ${quelleName(it.bezug)} braucht ihr ${(it.bezugWerte ?? []).map(deZahl).join(' bzw. ')}.`)
          .join(' ')}`
      : fachBezugHier
      ? en
        ? `If a result from an earlier puzzle does not fit: from ${suche ? quelleName(fachBezugHier.von) : `puzzle ${fachBezugHier.von}`} you need „${
            fachBezugHier.wert
          }".`
        : `Falls ein Ergebnis aus einem früheren Rätsel nicht passt: Aus ${quelleName(fachBezugHier.von)} braucht ihr „${fachBezugHier.wert}".`
      : ''
    const hilfen: ScaffoldBlock = {
      id: newId(),
      type: 'scaffold',
      variant: 'hilfekarten',
      title: suche ? titel : `${en ? 'Puzzle' : 'Rätsel'} ${nr}: ${titel}`,
      items: [s(r.tipp1), s(r.tipp2), s(r.tipp3), setup.einzel && !en ? alsDu(bezugKarte) : bezugKarte].filter(Boolean)
    }
    const schloss: EscapeBlock = { id: newId(), type: 'escape', rolle: 'schloss', title: '', text: '' }
    const material: EscapeBlock[] = g.material ? [{ id: newId(), type: 'escape', rolle: 'material', title: titel, text: '', form, material: g.material }] : []
    // Labyrinth am Text (22.12.2026, Befund der Lehrkraft „man muss immer auf eine andere Karte springen"): der Lesetext
    // steht VOR den Feldern – sonst kam er erst nach allen Karten (meist auf der Folgeseite) und man blätterte für jede
    // Aussage zwischen Text und Feldern hin und her
    const vorn: WsBlock[] = form === 'textlabyrinth' ? g.bloecke.filter((x) => x.type === 'text') : []
    const danach = g.bloecke.filter((x) => !vorn.includes(x))
    gruppen.push([kopf, ...vorn, ...material, ...danach, ...(hilfen.items.length ? [hilfen] : []), schloss])
  }
  // Suchmodus: Ablenkerseiten mit typischen Fehlcodes, gemischt zwischen die Rätsel (nicht vor das Starträtsel)
  if (suche && setup.ablenker !== false) {
    const kette = [...gebaut].sort((a, b) => a.nr - b.nr)
    const belegt = new Set(kette.map((x) => x.g.code.toUpperCase()).filter(Boolean))
    for (let k = 0; k + 1 < kette.length; k++) {
      const quelle = kette[k]
      const ziel = kette[k + 1]
      if (!quelle.g.code) continue
      const a = ablenkerCode(quelle.g.code, quelle.form, rng, belegt)
      if (!a) continue
      belegt.add(a.code)
      const seite: EscapeBlock = {
        id: newId(),
        type: 'escape',
        rolle: 'ablenker',
        // Gleicher Titel wie die echte Seite: am Titel lässt sich die richtige Seite nicht erkennen
        title: s(ziel.r.titel) || formInfo(ziel.form).label,
        text: en
          ? '**Dead end!** This way does not go on. Check again how your code is formed – the order and every single sign. Then go back to the page whose code you have just found.'
          : ablenkerHinweis(a, /[A-Z]/i.test(quelle.g.code), Boolean(setup.einzel), Boolean(fach)),
        code: a.code,
        statt: quelle.g.code.toUpperCase(),
        herleitung: ablenkerHerleitung(a, quelle.g.code.toUpperCase(), Boolean(fach)),
        pageBreakBefore: true
      }
      gruppen.splice(1 + Math.floor(rng() * gruppen.length), 0, [seite])
    }
  }
  const bloecke: WsBlock[] = [einstieg, ...gruppen.flat()]
  return { bloecke, probleme, titel: s(d.titel) }
}

/** Spielregeln auf Englisch (Englisch ab Jg. 7) */
export function spielregelnEn(anzahl: number, suche: boolean, ablenker: boolean): string {
  return [
    `**How to get out:** There are ${anzahl} puzzles in front of you.`,
    suche
      ? 'Every puzzle you solve gives you a code. Look for the page with exactly this code – that is where you go on.'
      : 'Every puzzle you solve gives you a code that opens the next puzzle.',
    suche && ablenker ? 'Careful: some pages have a code that is only nearly right – they lead to a dead end.' : '',
    'The code of the last puzzle opens the lock. Start with the first puzzle.'
  ]
    .filter(Boolean)
    .join(' ')
}

const ZAHLWOERTER = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']

/** Absatz mit den Spielregeln am Ende der Einstiegsgeschichte – passt immer zur tatsächlichen Mechanik */
export function escapeSpielregeln(anzahl: number, suche: boolean, ablenker: boolean, einzel: boolean): string {
  const zahl = ZAHLWOERTER[anzahl] ?? String(anzahl)
  const text = [
    `**So kommt ihr hinaus:** Vor euch liegen ${zahl} Rätsel.`,
    suche
      ? 'Jedes gelöste Rätsel ergibt einen Code. Sucht unter den ausliegenden Seiten die, die genau diesen Code trägt – dort geht es weiter.'
      : 'Jedes gelöste Rätsel ergibt einen Code, der das nächste Rätsel öffnet.',
    suche && ablenker ? 'Vorsicht: Manche Seiten tragen einen Code, der nur fast stimmt – sie führen in eine Sackgasse.' : '',
    'Der Code des letzten Rätsels öffnet das Schloss. Beginnt mit dem ersten Rätsel.'
  ]
    .filter(Boolean)
    .join(' ')
  return einzel ? alsDu(text.replace('So kommt ihr hinaus', 'So kommst du hinaus')) : text
}

/** Die Rechenaufgaben eines Rätsels (für die zentrale Prüfung) – aus der KI-Antwort, wie die Lernenden sie sehen */
function rechenItems(form: EscapeForm, r: EscapeRaetselAntwort, nr: number, genutzt?: number[]): RechenItem[] {
  const marke = (k: number): string => `Rätsel ${nr} (${formInfo(form).label}), Aufgabe ${k + 1}`
  const wert = (rechnung: string): number => {
    const w = rechne(rechnung)
    return w !== null && ganz(w) ? Math.round(w) : w ?? NaN
  }
  const aus = (liste: { text?: string; rechnung?: string; art?: string; bezug?: string }[] | undefined): RechenItem[] =>
    (liste ?? [])
      .map((k, i) => ({
        nr,
        marke: marke(i),
        text: s(k.text),
        rechnung: s(k.rechnung),
        wert: wert(s(k.rechnung)),
        art: artAus(k.art),
        bezug: Number(s(k.bezug).replace(/\D/g, '')) || 0
      }))
      .filter((k) => k.text && Number.isFinite(k.wert))
  if (form === 'sortieren' || form === 'domino') return aus(r.karten)
  if (form === 'ausmal' || form === 'punkte' || form === 'lochschablone') return aus(r.kurzaufgaben)
  if (form === 'kreuzzahl') return aus((r.kreuzaufgaben ?? []).filter((_, i) => !genutzt || genutzt.includes(i)))
  if (form === 'verteilt')
    return aus([{ text: [...(r.infokarten ?? []), s(r.frage)].join(' '), rechnung: r.rechnung, art: r.art, bezug: r.bezug }]).map((k) => ({
      ...k,
      marke: `Rätsel ${nr} (Verteiltes Wissen)`
    }))
  if (form === 'labyrinth')
    return (r.aussagen ?? [])
      .filter((a) => s(a.rechnung))
      .map((a, i) => ({
        nr,
        marke: `Rätsel ${nr} (Labyrinth), Station ${i + 1}`,
        text: s(a.text),
        rechnung: s(a.rechnung),
        wert: wert(s(a.rechnung)),
        art: 'vergleich' as const,
        bezug: 0
      }))
      .filter((k) => Number.isFinite(k.wert))
  return []
}

/** Werte, die ein Rätsel liefert (für Bezüge späterer Rätsel) */
function liefertVon(form: EscapeForm, r: EscapeRaetselAntwort, items: RechenItem[]): number[] {
  const aus = items.map((i) => i.wert)
  const termTeile = (term: string): number[] => {
    const a = termWert(term, 0)
    const b = a ? (termWert(term, 1) ?? 0) / a : null
    // Zuwachs pro Schritt (lineare Terme, 18.12.2026)
    const d = a !== null && termWert(term, 1) !== null ? termWert(term, 1)! - a : null
    return [a, b, d].filter((x): x is number => x !== null && Number.isFinite(x))
  }
  if (form === 'tabelle')
    for (const t of r.teile ?? []) {
      aus.push(...termTeile(s(t.term)))
      for (const x of t.xWerte ?? []) {
        const y = termWert(s(t.term), Number(x))
        if (y !== null) aus.push(y)
      }
    }
  if (form === 'fehler')
    for (const t of r.teile ?? []) {
      const k = rechne(s(t.korrektur))
      if (k !== null) aus.push(k)
    }
  if (form === 'trio') for (const t of r.trios ?? []) aus.push(...termTeile(s(t.term)))
  return [...new Set(aus.filter((x) => Number.isFinite(x)))]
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
  /** Einzelarbeit (aus dem Einstieg) */
  einzel?: boolean
  /** Suchmodus: Seiten ohne Rätselnummer, gekennzeichnet durch den Zugangscode */
  suche?: boolean
  /** Feste Texte auf Englisch (Englisch ab Jg. 7) */
  en?: boolean
}

/** Die Kette eines Blattes: je Baustein (Rätsel-Kopf UND Schloss) sein Glied; dazu alle Glieder der Reihe nach */
export interface EscapeAblenkerSeite {
  id: string
  titel: string
  /** Code, den die Seite trägt */
  code: string
  /** Richtiger Code an dieser Stelle */
  statt: string
  herleitung: string
}

export function escapeKette(bloecke: WsBlock[]): { je: Map<string, EscapeGlied>; glieder: EscapeGlied[]; ablenker: EscapeAblenkerSeite[] } {
  const je = new Map<string, EscapeGlied>()
  const einzel = bloecke.some((b) => b.type === 'escape' && b.rolle === 'einstieg' && b.einzel)
  const suche = bloecke.some((b) => b.type === 'escape' && b.rolle === 'einstieg' && b.suche)
  const en = bloecke.some((b) => b.type === 'escape' && b.rolle === 'einstieg' && b.en)
  // Suchmodus: die Rätsel stehen gemischt; die Kette folgt kettenNr (fehlt sie, gilt die Reihenfolge im Blatt)
  const reihe = bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel')
  const sortiert = reihe.map((b, i) => ({ b, platz: b.kettenNr ?? i + 1, i })).sort((x, y) => x.platz - y.platz || x.i - y.i)
  const glieder: EscapeGlied[] = []
  for (const { b } of sortiert) {
    const g: EscapeGlied = {
      ...(einzel ? { einzel: true } : {}),
      ...(suche ? { suche: true } : {}),
      ...(en ? { en: true } : {}),
      nr: glieder.length + 1,
      raetselId: b.id,
      titel: b.title,
      form: b.form,
      code: s(b.code).replace(/\s+/g, '').toUpperCase(),
      herleitung: s(b.herleitung),
      oeffnetMit: glieder.length ? glieder[glieder.length - 1].code : undefined,
      letztes: false
    }
    glieder.push(g)
    je.set(b.id, g)
  }
  if (glieder.length) glieder[glieder.length - 1].letztes = true
  // Schlösser gehören zum Rätsel davor im Blatt
  let aktuell: EscapeGlied | undefined
  for (const b of bloecke) {
    if (b.type !== 'escape') continue
    if (b.rolle === 'raetsel') aktuell = je.get(b.id)
    else if (b.rolle === 'ablenker') aktuell = undefined
    else if (b.rolle === 'schloss' && aktuell) je.set(b.id, aktuell)
  }
  const ablenker = bloecke
    .filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'ablenker')
    .map((b) => ({ id: b.id, titel: b.title, code: s(b.code).toUpperCase(), statt: s(b.statt).toUpperCase(), herleitung: s(b.herleitung) }))
  return { je, glieder, ablenker }
}

/** Feste Hinweise zum Ablauf für die Lehrkraft (Lösungsteil) */
/** Ablauf für Einzelarbeit (17.12.2026) */
export const ESCAPE_ABLAUF_EINZEL = [
  'Vorbereitung: Einstieg und jedes Rätsel getrennt ausdrucken (jedes Rätsel beginnt auf einer neuen Seite). Die Blätter eines Rätsels mit dem Code beschriften, der sie öffnet (siehe Übersicht), und bereitlegen. Hilfekarten ausschneiden. Digital: Blatt freigeben – das Schloss gibt die Rätsel selbst nacheinander frei.',
  'Start: Alle lesen den Einstieg und bekommen das Starträtsel.',
  'Code prüfen: Wer einen Code nennt, bekommt bei richtigem Code das nächste Rätsel. Stimmt er nicht, nur „leider falsch" sagen.',
  'Hilfekarten: Auf Nachfrage der Reihe nach – Tipp 1 (worauf achten), Tipp 2 (konkreter Hinweis), Tipp 3 (Teil des Lösungswegs).',
  'Abschluss: Der Code des letzten Rätsels öffnet das Zahlenschloss. Danach kurz besprechen, welche Fehler die Ablenker zeigen.'
]

/** Ablauf im Suchmodus (alle Seiten gemischt) */
export const ESCAPE_ABLAUF_SUCHE = [
  'Vorbereitung: Alle Rätselseiten gemischt auslegen (oder je Gruppe einen Stapel); das Starträtsel ist mit START gekennzeichnet, jede andere Seite mit dem Code, der sie öffnet. Hilfekarten ausschneiden und bereitlegen.',
  'Start: Die Gruppen lesen den Einstieg und lösen das Starträtsel.',
  'Weiter: Mit jedem Code sucht die Gruppe die Seite, die diesen Code trägt. Gibt es keine, war der Code falsch. Ablenkerseiten tragen typische Fehlcodes (vertauschte Reihenfolge, umgedrehte Sortierung, eine verrechnete Stelle) und schicken mit einem Hinweis zurück; so lassen sich die Codes nicht von den Seitenköpfen ablesen. Bezüge auf frühere Rätsel verhindern, dass man Seiten überspringt.',
  'Hilfekarten: Auf Nachfrage der Reihe nach – Tipp 1 (worauf achten), Tipp 2 (konkreter Hinweis), Tipp 3 (Teil des Lösungswegs).',
  'Abschluss: Der Code des letzten Rätsels öffnet das Zahlenschloss (oder wird der Lehrkraft genannt).'
]

export const ESCAPE_ABLAUF = [
  'Vorbereitung: Einstieg und jedes Rätsel getrennt ausdrucken (jedes Rätsel beginnt auf einer neuen Seite). Die Blätter eines Rätsels in einen Umschlag stecken und den Umschlag mit dem Code beschriften, der ihn öffnet (siehe Übersicht). Hilfekarten ausschneiden und je Rätsel bereitlegen.',
  'Start: Die Gruppen lesen den Einstieg und bekommen das Starträtsel.',
  'Code prüfen: Eine Gruppe nennt ihren Code. Stimmt er, bekommt sie den Umschlag mit diesem Code. Stimmt er nicht, nur „leider falsch" sagen – falsch gerechnet ergibt keine sinnvolle Ziffer, die Gruppe sucht selbst.',
  'Hilfekarten: Auf Nachfrage der Reihe nach – Tipp 1 (worauf achten), Tipp 2 (konkreter Hinweis), Tipp 3 (Teil des Lösungswegs).',
  'Abschluss: Der Code des letzten Rätsels öffnet das Zahlenschloss (oder wird der Lehrkraft genannt). Danach kurz besprechen, welche Fehler die Ablenker zeigen.'
]

// ---------- Chemie: Kreuzzahl, Lochschablone, Verteiltes Wissen mit Chemie-Rechnungen (Ergänzung 18.12.2026) ----------

/** Lösungszeilen „180 = 180" (die Bauer sehen nur die Zahl) wieder mit der Chemie-Rechnung zeigen */
function chemieWege(g: Gebaut, wege: Map<string, string>): Gebaut {
  const ersetze = (t: string): string =>
    t.replace(/(^|\n|: |\. )([\d.]+) = \2\b/g, (m, vor: string, z: string) =>
      wege.has(z.replace(/\./g, '')) ? `${vor}${wege.get(z.replace(/\./g, ''))} = ${z}` : m
    )
  return {
    ...g,
    bloecke: g.bloecke.map((b) => (b.type === 'task' ? { ...b, solution: ersetze(b.solution) } : b)),
    herleitung: ersetze(g.herleitung)
  }
}

function chemieKreuzzahl(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const marke = `Rätsel ${nr} (Kreuzzahl)`
  const v = chemieAufgaben((r as NeuAntwort).kreuzaufgaben, marke)
  const g = baueKreuzzahl({ ...r, kreuzaufgaben: v.aufgaben } as EscapeRaetselAntwort & NeuAntwort, nr, rng)
  // Ungültige Aufgaben fallen heraus; nur wenn das Gitter dann nicht zustande kommt, sind sie der Grund
  return chemieWege(g.code ? g : { ...g, probleme: [...v.probleme, ...g.probleme] }, v.wege)
}

function chemieLochschablone(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const marke = `Rätsel ${nr} (Lochschablone)`
  const v = chemieAufgaben(r.kurzaufgaben, marke)
  if (v.probleme.length) return { bloecke: [], code: '', herleitung: '', schritte: [], probleme: v.probleme }
  return chemieWege(baueLochschablone({ ...r, kurzaufgaben: v.aufgaben }, nr, rng), v.wege)
}

function chemieVerteilt(r: EscapeRaetselAntwort, nr: number, einzel: boolean): Gebaut {
  const marke = `Rätsel ${nr} (Verteiltes Wissen)`
  const v = verteiltChemieVorbereiten(r as { infokarten?: string[]; rechnung?: string }, marke)
  if (!v.rechnung) return { bloecke: [], code: '', herleitung: '', schritte: [], probleme: v.probleme }
  // art „anfang" schaltet die Prüfung „Zahl steht auf keiner Karte" der Mathematik ab – sie sähe nur das Ergebnis;
  // Chemie prüft Zahlen und Stoffe der Rechnung oben selbst (verteiltChemieVorbereiten)
  const g = baueVerteilt({ ...r, rechnung: v.rechnung, art: 'anfang' }, nr, einzel)
  const probleme = [...g.probleme, ...v.probleme]
  if (probleme.length) return { bloecke: [], code: '', herleitung: '', schritte: [], probleme }
  return chemieWege({ ...g, probleme }, new Map([[v.rechnung, v.weg]]))
}

// ---------- Fächer: Erarbeitung und Bezüge (21.12.2026) ----------

/** Zahl eines Bezugswerts (z. B. Jahreszahl), damit die Infokarten ihn nicht enthalten müssen */
function bezugZahl(r: FachRaetselAntwort): number[] {
  const z = /-?\d+(?:,\d+)?/.exec(s(r.bezugWert))
  return s(r.bezugVon) && z ? [Number(z[0].replace(',', '.'))] : []
}

/**
 * Erarbeitung (abgestimmt: „nur Blatt + Buchseiten"): Fundstellen je Ereignis, Zeile und Paar prüfen; der Infotext des
 * Rätsels steht als Text vor den Aufgaben, damit die Lernenden dort nachlesen können.
 */
function fachErgaenzen(g: Gebaut, r: FachRaetselAntwort, form: EscapeForm, nr: number, meta: WorksheetMeta, kennungen: string[], en: boolean): Gebaut {
  const info = s(r.infotext)
  const probleme = [...g.probleme]
  if (istErarbeitung(meta) && g.code) {
    const eintraege =
      form === 'zeitstrahl'
        ? (r.ereignisse ?? []).map((e) => s(e.text))
        : form === 'textfehler'
        ? (r.textzeilen ?? []).map(s).filter(Boolean)
        : form === 'zuordnung'
        ? (r.paare ?? []).map((p) => `${s(p.frage)} – ${s(p.antwort)}`)
        : []
    probleme.push(...fundstellenProbleme(`Rätsel ${nr} (${formInfo(form).label})`, eintraege, r.fundstellen, kennungen, info))
  }
  // Chemie (21.12.2026): berechnete Werte in Paaren und Aussagen nachrechnen – unabhängig vom Thema
  if (escapeFachVon(meta.subjectId) === 'chemie' && g.code) {
    const m = `Rätsel ${nr} (${formInfo(form).label})`
    if (form === 'zuordnung')
      for (const p of r.paare ?? []) {
        const f = chemieZahlPruefen(m, s(p.antwort), s(p.rechnung), s(p.wert))
        if (f) probleme.push(f)
      }
    if (form === 'textlabyrinth')
      for (const a of r.aussagen ?? []) {
        const f = chemieZahlPruefen(m, s(a.text), s(a.rechnung), s(a.behauptet), s(a.wahr) === 'wahr')
        if (f) probleme.push(f)
      }
  }
  const text: TextBlock[] = info
    ? [{ id: newId(), type: 'text', title: en ? 'Information' : 'Info', body: info, lineNumbers: false, source: '', glossary: [] }]
    : []
  return { ...g, bloecke: [...text, ...g.bloecke], probleme }
}

/**
 * Kommt der Wert als ganzes Wort bzw. ganze Zahl vor? (Probelauf Chemie 21.12.2026: „6" fand sich als Teil von
 * „0,060" – der gültige Bezug wurde verworfen, die Karte nannte dann einen Faktor ohne Hinweis, woher er kommt.)
 */
export function alsWort(text: string, wert: string): boolean {
  const w = textNormal(wert).trim()
  if (!w) return false
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Zahlen: „4" steckt nicht in „4,76" oder „0,4" (Probelauf Chemie 21.12.2026)
  const zahl = /^\d/.test(w) ? '(?<!\\d[.,])' : ''
  const nach = /\d$/.test(w) ? '(?![.,]\\d)' : ''
  return new RegExp(`(^|[^\\p{L}\\p{N}])${zahl}${esc}${nach}([^\\p{L}\\p{N}]|$)`, 'u').test(textNormal(text))
}

/** Bezüge in Englisch/Geschichte/Chemie: Wert kommt im früheren Rätsel heraus, steht im späteren nicht, Hinweis vorhanden */
/** Was die Lernenden von einem Rätsel sehen (Einleitung, Material, Aufgaben) – als Text */
export function fachSicht(r: FachRaetselAntwort, g: Gebaut): string {
  const kopf = { id: 'p', type: 'escape', rolle: 'raetsel', title: '', text: s(r.einleitung) } as EscapeBlock
  const mat = g.material ? [{ id: 'm', type: 'escape', rolle: 'material', title: '', text: '', material: g.material } as EscapeBlock] : []
  // Ziffernmarken ⟨5⟩ sind Codeziffern, keine Angaben (Probe-Raum Jg. 7: der Schlüssel 5 „stand schon" in der Geheimschrift)
  return (escapeSchuelerSicht([kopf, ...mat, ...g.bloecke])[0]?.sicht ?? '').replace(/⟨\d⟩/g, ' ')
}

const ORDINAL = ['erste', 'zweite', 'dritte', 'vierte', 'fünfte', 'sechste', 'siebte', 'achte', 'neunte']
const ORDINAL_EN = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth']

/**
 * Fehlende Bezüge (23.12.2026, abgestimmt „App ergänzt fehlende"; Probe-Räume St. 5 kamen oft nur auf 2 von 3): Ein
 * Rätsel mit Zahlencode bekommt einen Schlussschritt – zu jeder Ziffer wird eine Ziffer (≠ 0) aus dem Code eines früheren
 * Rätsels addiert, nur die Einerstelle zählt. Der Wert der Ziffer steht nie im Text, nur WELCHE Ziffer. Bevorzugt werden die
 * hinteren Rätsel (Stufe 5: einer ins letzte oder vorletzte), Quelle ist ein Rätsel, das noch keinen Bezug liefert.
 */
export function bezuegeErgaenzen(
  gebaut: { nr: number; g: Gebaut }[],
  gueltig: { von: number; nach: number; wert?: string; hinweis?: string }[],
  noetig: number,
  stufe: EscapeStufe,
  en: boolean,
  einzel: boolean,
  rng: Rng
): { von: number; nach: number; wert: string; app: true }[] {
  const neu: { von: number; nach: number; wert: string; app: true }[] = []
  const zahl = (c: string): boolean => /^\d{2,9}$/.test(c)
  // Ziele von hinten wählen (Stufe 5: eins ins letzte oder vorletzte), aber von vorn umrechnen: so hat jede Quelle schon ihren
  // endgültigen Code. Quellen eines KI-Bezugs bleiben unverändert (ihr Ergebnis steht in einem anderen Rätsel).
  const fehlen = Math.max(0, noetig - gueltig.length)
  // Quelle eines KI-Bezugs: nur umrechnen, wenn der Bezug ein inneres Ergebnis meint und nicht den Code selbst (Stufe 5
  // verkettet alle). Ist der Wert gleich dem Code, entscheidet der Hinweis: „das Jahr des Staatsstreichs" ist das innere
  // Ergebnis (Probe-Raum Revolution 23.12.2026), „der Code aus Rätsel 4" wäre nach dem Umrechnen ein anderer
  const codeIstBezug = (x: { nr: number; g: Gebaut }): boolean =>
    gueltig.some(
      (b) =>
        b.von === x.nr &&
        (!b.wert ||
          (b.wert.replace(/\s/g, '').toUpperCase() === x.g.code.toUpperCase() && (!b.hinweis || /\b(Code|Zahlenschloss|Schloss|code|lock)\b/i.test(b.hinweis))))
    )
  const kandidaten = gebaut.filter((x) => x.nr > 1 && zahl(x.g.code) && !gueltig.some((b) => b.nach === x.nr) && !codeIstBezug(x)).sort((a, b) => b.nr - a.nr)
  const versuche = (x: { nr: number; g: Gebaut }): void => {
    const genutzt = new Set([...gueltig, ...neu].map((b) => b.von))
    const quellen = gebaut
      .filter((y) => y.nr < x.nr && zahl(y.g.code) && /[1-9]/.test(y.g.code))
      .sort((a, b) => Number(genutzt.has(a.nr)) - Number(genutzt.has(b.nr)) || b.nr - a.nr)
    const y = quellen[0]
    if (!y) return
    // keine führende 0 (ginge bei Zahleneingaben verloren), kein Code, den es schon gibt
    const umrechnen = (d: number): string => [...x.g.code].map((z) => String((Number(z) + d) % 10)).join('')
    const stellen = shuffle(
      [...y.g.code].map((c, i) => ({ c, i })).filter((z) => z.c !== '0'),
      rng
    ).filter((z) => !umrechnen(Number(z.c)).startsWith('0') && !gebaut.some((w) => w.nr !== x.nr && w.g.code === umrechnen(Number(z.c))))
    if (!stellen.length) return
    const { c, i } = stellen[0]
    const d = Number(c)
    const code = umrechnen(d)
    const welche = en ? `the ${ORDINAL_EN[i]} digit of the code from puzzle ${y.nr}` : `die ${ORDINAL[i]} Ziffer des Codes aus Rätsel ${y.nr}`
    const schritt = en
      ? `Before you enter it: add ${welche} to every digit of your code; only the last digit counts (7 + 5 = 12 → 2).`
      : einzel
      ? `Bevor du ihn eingibst: Zähle zu jeder Ziffer deines Codes ${welche} dazu; nur die Einerstelle zählt (7 + 5 = 12 → 2).`
      : `Bevor ihr ihn eingebt: Zählt zu jeder Ziffer eures Codes ${welche} dazu; nur die Einerstelle zählt (7 + 5 = 12 → 2).`
    const schritte = x.g.schritte.length ? [...x.g.schritte.slice(0, -1), `${x.g.schritte[x.g.schritte.length - 1]} ${schritt}`] : [schritt]
    x.g = {
      ...x.g,
      code,
      schritte,
      herleitung: `${x.g.herleitung ? `${x.g.herleitung} · ` : ''}${x.g.code} + ${d} je Ziffer (${welche}) → ${code}`
    }
    neu.push({ von: y.nr, nach: x.nr, wert: welche, app: true })
  }
  const erste = kandidaten.slice(0, fehlen)
  for (const x of [...erste].sort((a, b) => a.nr - b.nr)) versuche(x)
  // Ersatz bei Fehlschlag: weiter vorn, aber kein Rätsel, das schon Quelle eines ergänzten Bezugs ist
  for (const x of kandidaten.slice(fehlen)) {
    if (gueltig.length + neu.length >= noetig) break
    if (!neu.some((b) => b.von === x.nr)) versuche(x)
  }
  void stufe
  return neu
}

function fachBezuegePruefen(
  gebaut: { nr: number; form: EscapeForm; r: EscapeRaetselAntwort; g: Gebaut }[],
  stufe: EscapeStufe,
  einstiegText = ''
): { gueltig: { von: number; nach: number; wert: string; hinweis?: string }[]; probleme: string[] } {
  const gueltig: { von: number; nach: number; wert: string; hinweis?: string }[] = []
  const probleme: string[] = []
  const letzte = Math.max(0, ...gebaut.map((x) => x.nr))
  for (const x of gebaut) {
    const r = x.r as FachRaetselAntwort
    const von = Number(s(r.bezugVon).replace(/\D/g, '')) || 0
    const wert = s(r.bezugWert)
    if (!von && !wert) continue
    const marke = `Rätsel ${x.nr} (Bezug)`
    const quelle = gebaut.find((y) => y.nr === von)
    if (!von || von >= x.nr || !quelle) {
      probleme.push(`${marke}: Der Bezug muss auf ein FRÜHERES Rätsel zeigen (angegeben: „${s(r.bezugVon)}").`)
      continue
    }
    if (!wert || !s(r.bezugHinweis)) {
      probleme.push(`${marke}: bezugWert und bezugHinweis gehören zusammen – beide angeben.`)
      continue
    }
    // Nur, was die Lernenden dort wirklich herausbekommen (22.12.2026): früher zählten auch die versteckten Rätseldaten –
    // so galt das Jahr 1883 aus einem Zeitstrahl ohne Spuren als Ergebnis, obwohl es niemand erschließen konnte.
    const loesung = textNormal((quelle.g.ergebnisse ?? [quelle.g.code, ...quelle.g.bloecke.map((b) => (b.type === 'task' ? b.solution : ''))]).join(' '))
    if (!alsWort(loesung, wert)) {
      probleme.push(`${marke}: „${wert}" bekommen die Lernenden in Rätsel ${von} nicht heraus (es steht dort höchstens in der Lösung).`)
      continue
    }
    // Geheimschrift: Der Schlüssel (1–25) steht dort nie offen – kleine Zahlen fänden sich aber in jeder Nummerierung
    // („2." – Probe-Raum Jg. 10, 22.12.2026). Darum entfallen für sie die beiden Abgleiche mit dem sichtbaren Text.
    const geheim = x.form === 'chiffre'
    const sicht = textNormal(fachSicht(r, x.g))
    if (!geheim && alsWort(sicht, wert)) {
      probleme.push(`${marke}: „${wert}" steht schon in Rätsel ${x.nr} – so braucht man Rätsel ${von} nicht.`)
      continue
    }
    // Abkürzung über ein anderes Rätsel oder den Einstieg (Probe-Raum Jg. 9: 1883 stand offen im Fehlertext dazwischen)
    const offen = geheim ? undefined : gebaut.find((y) => y.nr < x.nr && y.nr !== von && alsWort(fachSicht(y.r as FachRaetselAntwort, y.g), wert))
    if (offen || (!geheim && alsWort(einstiegText, wert))) {
      probleme.push(`${marke}: „${wert}" steht schon offen ${offen ? `in Rätsel ${offen.nr}` : 'im Einstieg'} – den Wert bekommt man auch ohne Rätsel ${von}.`)
      continue
    }
    // Geheimschrift: bis Stufe 2 eine Zahl (Caesar), ab Stufe 3 ein Schlüsselwort (Vigenère, 23.12.2026)
    if (x.form === 'chiffre' && stufe < 3 && !/^\s*\d{1,2}\s*$/.test(wert)) {
      probleme.push(`${marke}: Der Schlüssel der Geheimschrift ist eine Zahl von 1 bis 25 – „${wert}" lässt sich nicht als Verschiebung nutzen.`)
      continue
    }
    if (x.form === 'chiffre' && stufe >= 3 && !/^[A-Za-zÄÖÜäöüß]{4,12}$/.test(wert)) {
      probleme.push(`${marke}: Der Schlüssel der Geheimschrift ist ab Stufe 3 ein Wort mit 4 bis 10 Buchstaben – „${wert}" passt nicht.`)
      continue
    }
    // Wird der Wert gebraucht? (Probe-Räume: „Nutzt die Aussage aus dem vorherigen Bericht" – ohne Folgen für die Lösung)
    if (x.form === 'verteilt' && !alsWort(s(r.rechnung), wert.replace(/\D/g, '') || wert)) {
      probleme.push(`${marke}: Der Wert „${wert}" kommt in der Rechnung nicht vor – der Bezug auf Rätsel ${von} wird nicht gebraucht.`)
      continue
    }
    if ((x.form === 'textfehler' || x.form === 'anachronismus') && !(r.fehlerliste ?? []).some((f) => alsWort(`${s(f.richtig)} ${s(f.erklaerung)}`, wert))) {
      probleme.push(`${marke}: Den Wert „${wert}" braucht keine Berichtigung – der Bezug auf Rätsel ${von} wird nicht gebraucht.`)
      continue
    }
    gueltig.push({ von, nach: x.nr, wert, hinweis: s(r.bezugHinweis) })
  }
  const noetig = fachBezugMin(stufe, gebaut.length)
  if (gueltig.length < noetig)
    probleme.push(`Stufe ${stufe} verlangt ${noetig === 1 ? 'einen Bezug' : `${noetig} Bezüge`} auf frühere Rätsel (gültig: ${gueltig.length}).`)
  else if (stufe >= 5 && !gueltig.some((b) => b.nach >= letzte - 1)) probleme.push('Stufe 5: Einer der Bezüge gehört ins letzte oder vorletzte Rätsel.')
  return { gueltig, probleme }
}
