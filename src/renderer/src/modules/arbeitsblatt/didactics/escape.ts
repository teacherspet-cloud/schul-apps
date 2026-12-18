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
import { alsDu, aufgabe, s, sichtbareZahlen, termWert, zahlenFehlen, zeige, type Gebaut } from './escapeBasis'
import { ablenkerCode, ablenkerHerleitung, ablenkerHinweis } from './escapeAblenker'
import { baueKreuzzahl, baueLabyrinth, baueLochschablone, NEU_REGELN, NEU_SCHEMA_FELDER, type NeuAntwort } from './escapeNeu'
import {
  artAus,
  artPasst,
  AUFGABEN_ARTEN,
  bezugPlan,
  bezugPruefen,
  ESCAPE_STUFEN,
  escapeMinuten,
  geschichteProbleme,
  istExpThema,
  KOMPETENZEN,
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
    beschreibung: 'Felder mit den Ergebnissen ausschneiden und auf das Buchstabenfeld legen – die Löcher zeigen das Lösungswort.',
    code: 'wort'
  }
]

export const STANDARD_ESCAPE: EscapeSetup = { formen: ['tabelle', 'fehler', 'sortieren', 'luecken'], geschichte: '', gruppe: '2–4', stufe: 3, bild: true }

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

/** Geschätzte Dauer aus Rätselformen und Stufe (escapeQualitaet.ts) – dazu 5 Minuten Einstieg und 5–10 Minuten Besprechung */
export const escapeDauer = (formen: EscapeForm[], stufe: unknown = 3): string => {
  const m = escapeMinuten(formen, stufeVon(stufe))
  return `${m.von}–${m.bis} Minuten Rätselzeit, dazu Einstieg und Besprechung (Schätzung)`
}

// ---------- KI-Auftrag ----------

const FORM_REGELN: Record<EscapeForm, string> = {
  ...GEZEICHNET_REGELN,
  ...NEU_REGELN,
  tabelle:
    'FORM tabelle: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Sachsituation zur Geschichte und zum Thema (situation), ein Funktionsterm in der Variablen x in Schulschreibweise (term, z. B. „200 · 1,5^x" oder „6400 · 0,5^x" oder „3x + 2"), die Beschriftung der x-Spalte (xName, z. B. „Zeit x in Stunden") und der y-Spalte (yName, z. B. „Anzahl der Bakterien"), dazu 7–8 x-Werte (xWerte, ganze Zahlen von 0 bis 9, aufsteigend). WICHTIG: Für ALLE x-Werte muss der Term eine GANZE Zahl ergeben (glatte Werte – z. B. Startwert durch passende Zweierpotenzen teilbar). Die Situation nennt den Startwert und die Art der Veränderung so, dass man den Term erkennen kann, verrät aber den Term nicht wörtlich (ab Stufe 3 nennt sie den FAKTOR NICHT – er wird aus den Tabellenwerten bestimmt). Die drei Terme sind verschieden und stammen aus verschiedenen Sachkontexten.',
  fehler:
    'FORM fehler: Liefere GENAU DREI Teile (teile). Jeder Teil: eine kurze Aufgabe (aufgabe) und ihre vorgerechnete Lösung in 3–7 Zeilen (zeilen). Jede Zeile hat den Text, wie er auf dem Blatt steht (text, Rechnungen in Schulschreibweise OHNE LaTeX, z. B. „N(3) = 200 · 1,5³ = 675"), und – wenn die Zeile rechnet – die Rechnung allein (rechnung, z. B. „200 · 1,5^3") und das in der Zeile angegebene Ergebnis (ergebnis, z. B. „675"); sonst beide leer. GENAU EINE Zeile enthält einen typischen Fehler (fehlerZeile = ihre Nummer ab 1, höchstens 9): ein Rechenfehler ODER ein typischer Denkfehler (z. B. falscher Wachstumsfaktor 0,05 statt 1,05, lineares statt exponentielles Wachstum, falscher Exponent). Alle ANDEREN Zeilen sind fachlich und rechnerisch richtig, auch die Folgezeilen rechnen mit dem fehlerhaften Wert konsequent weiter. Die Fehlerzeilen der drei Teile sollen verschieden sein. erklaerung = kurze Erklärung des Fehlers mit Berichtigung (für die Lehrkraft). korrektur = die RICHTIGE Rechnung für das Endergebnis der Aufgabe als ein Ausdruck (z. B. „120 · 1,5^3"); ihr Ergebnis ist eine GANZE Zahl und weicht vom falschen Endergebnis ab.',
  sortieren:
    'FORM sortieren: Ein Lösungswort (loesungswort, ein THEMENFERNES Alltagswort mit 5–7 Buchstaben, nur A–Z, Ä, Ö, Ü – kein Fachbegriff, nichts aus der Geschichte, damit man es nicht erraten kann) und GENAU so viele Karten (karten) wie das Wort Buchstaben hat. Alle Karten fragen nach DERSELBEN Größe in derselben Einheit (z. B. alle „Anzahl der Zellen" oder alle „Zeit in Stunden"), damit das Sortieren Sinn ergibt. Jede Karte: was auf der Karte steht (text – mit ALLEN Zahlen, die man braucht; die Rechnung sehen die Lernenden nicht), die Rechnung, die ihren Wert ergibt (rechnung), und ihre art. Alle Werte sind verschieden und nicht zu nah beieinander; die App ordnet sie und setzt die Buchstaben.',
  luecken:
    'FORM luecken: 5–7 Merksätze zum Thema (saetze), in jedem GENAU EINE Lücke [[Fachbegriff]] (z. B. „Bei exponentiellem Wachstum wird der Bestand in gleichen Zeitschritten mit demselben [[Wachstumsfaktor]] multipliziert."). Jeder Fachbegriff kommt nur einmal vor. EINDEUTIG: In jede Lücke passt fachlich NUR ihr Begriff – kein anderer Lösungsbegriff und kein Ablenker (z. B. nicht „liegt der [[Zerfallsfaktor]] zwischen 0 und 1", wenn auch „Wachstumsfaktor" im Kasten steht und dort passen würde). Dazu 2–3 Ablenker (ablenker): Fachbegriffe, die naheliegend, aber in KEINER Lücke richtig sind – grammatisch passend (gleiches Geschlecht und gleiche Wortform wie die Lückenwörter, damit die Form nichts verrät) und nur ECHTE Fachbegriffe. Höchstens 9 Begriffe insgesamt. Die App vergibt die Ziffern zu den Begriffen selbst; jede Lücke liefert eine Stelle des Codes.'
}

export function escapeRegeln(meta: WorksheetMeta, setup: EscapeSetup, formen: EscapeForm[]): string {
  const stufe = stufeVon(setup.stufe)
  const st = ESCAPE_STUFEN.find((x) => x.wert === stufe)!
  const exp = istExpThema(`${meta.topic} ${meta.learningGoals ?? ''}`)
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
      meta.sheetType === 'erarbeitung' ? 'Anwendung' : meta.sheetType === 'wiederholung' ? 'Wiederholung' : 'Festigung'
    }.`,
    `SCHWIERIGKEIT – ${st.prompt} Schwierigkeit entsteht durch die DENKLEISTUNG (Umkehraufgaben, Darstellungswechsel, Modelle vergleichen, Fehler erklären, Werte aus früheren Rätseln verknüpfen), NIE durch große Zahlen, lange Rechnungen, viele gleiche Aufgaben oder unklare Anweisungen. Sprache klar und altersgerecht.`,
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
            : 'wert, vergleich oder sonstiges.'
        } Die App PRÜFT die Art aus den sichtbaren Zahlen: Bei anfang/faktor/prozent/zeit müssen der Text (oder der Bezug) die übrigen Größen nennen, und rechnung ist ein Ausdruck, der das GESUCHTE ergibt – ohne Logarithmus${
          setup.logarithmus
            ? ' (Logarithmen sind bekannt, aber die rechnung soll trotzdem ohne log auskommen, z. B. bei Zeitpunkten einfach die Zahl)'
            : '; Zeitpunkte müssen sich durch Probieren oder eine kleine Tabelle finden lassen (glatte Zahlen), die rechnung ist dann einfach die Zahl'
        }. Beispiel zeit: text „80 Kolonien, Verdopplung je Stunde: Nach wie vielen Stunden sind es 2560?", rechnung „5". Beispiel anfang: text „Nach 3 Tagen sind es 1350 Sporen, Faktor 1,5 je Tag. Wie viele waren es zu Beginn?", rechnung „1350 / 1,5^3". Ganze Anzahlen bleiben ganz (keine 12,5 Zellen).`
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
        ? `Mindestens ${
            stufe >= 5 ? 'ZWEI Rechenaufgaben brauchen' : 'EINE Rechenaufgabe braucht'
          } einen Wert aus einem FRÜHEREN Rätsel (z. B. den Wachstumsfaktor oder Startwert einer Tabelle aus Rätsel 1, das richtige Ergebnis einer berichtigten Rechnung, ein Kartenergebnis)${
            stufe >= 5 ? ' – einer davon im LETZTEN oder VORLETZTEN Rätsel (eines mit Rechenaufgaben, nicht Wertetabelle/Graph-Trio)' : ''
          }. ${(() => {
            const plan = bezugPlan(formen, stufe)
            return plan.length
              ? `PFLICHTPLAN BEZÜGE (die App prüft nach): ${plan
                  .map((p) => `In Rätsel ${p.nach} (${formen[p.nach - 1]}) braucht eine Aufgabe ${p.was} aus Rätsel ${p.von} (${formen[p.von - 1]})`)
                  .join('; ')}.`
              : ''
          })()} Trage dann bei der Aufgabe bezug = Nummer des früheren Rätsels ein; der Text nennt die Zahl NICHT, sondern sagt, welcher Wert gemeint ist (z. B. „Nehmt den Wachstumsfaktor der zweiten Tabelle aus dem Labor-Rätsel."). Die App prüft, dass die Zahl wirklich aus jenem Rätsel stammt. Die Werte sollen in der Geschichte eine Rolle haben (z. B. Kalibrierfaktor, verlorener Startwert).`
        : 'Auf dieser Stufe nicht nötig (bezug leer).'
    }`,
    `RAHMENHANDLUNG (geschichte): ${
      setup.geschichte.trim()
        ? `Wunsch der Lehrkraft: ${setup.geschichte.trim()}.`
        : 'Wähle eine Situation, die zum Thema passt; die Mathematik muss in ihr einen Sinn haben (z. B. ein Labor, in dem sich etwas ausbreitet).'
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
    }), einleitung (1–2 Sätze als Übergang in der Geschichte: warum wird dieses Ergebnis gebraucht?), kompetenzen, afb und DREI gestufte Hilfen: tipp1 (strategisch: worauf achten, welche Angaben sind wichtig), tipp2 (konkreter mathematischer Hinweis zu DIESEM Rätsel, z. B. „Teilt einen Wert durch den Wert einen Zeitschritt davor"), tipp3 (ein Teil des Lösungswegs vorgerechnet, aber nicht der Code). Keine Allgemeinplätze wie „Rechnet sorgfältig". Felder, die eine Form nicht braucht, bleiben leer ("" bzw. []).`,
    'KEINE WIEDERHOLUNGEN: Keine Aufgabe, kein Sachkontext und keine Zahlenkombination doppelt – auch nicht in verschiedenen Rätseln. Nicht überwiegend dieselbe Rechenform mit anderen Zahlen. Die App erkennt Wiederholungen und verwirft sie.',
    ...formen.filter((f, i) => formen.indexOf(f) === i).map((f) => FORM_REGELN[f]),
    'Zahlen mit Dezimalkomma; Potenzen als „^" oder hochgestellt. Sachlogik: passende Einheiten, plausible Größen, eindeutige Zeitschritte („je Stunde"), Prozent richtig als Faktor. Alles fachlich richtig – die App rechnet jede Rechnung nach und verwirft Rätsel, die nicht stimmen.',
    'vorkenntnisse: Was die Lernenden können müssen (eine Zeile, OHNE LaTeX, Terme in Schulschreibweise wie „f(x) = a · b^x"). teacherNote: kurzer didaktischer Hinweis für die Lehrkraft – typische Fehler, worauf beim Besprechen achten; OHNE Zeitangabe (die Dauer setzt die App) und ohne Lösungen (die Codeübersicht erstellt die App).'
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
      loesungswort: str('sortieren/domino/lochschablone: themenfernes Lösungswort, sonst leer'),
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
  return {
    bloecke,
    code: ziffern.join(''),
    herleitung: herleitung.join(' · '),
    schritte: [
      stufe >= 3
        ? 'Bestimmt zu jeder Tabelle zuerst aus zwei passenden Zeilen den Faktor PRO ZEITSCHRITT (x um 1 größer) und stellt den Term auf. Achtung: Nicht jeder x-Wert kommt vor.'
        : 'Ergänzt die drei Tabellen. Überlegt zuerst, mit welchem Faktor sich der Wert PRO ZEITSCHRITT (x um 1 größer) ändert – nicht jeder x-Wert kommt in der Tabelle vor.',
      'In der letzten Zeile jeder Tabelle fehlt der x-Wert. Findet durch Rechnen heraus, zu welchem x der Wert gehört – diese Zahl ist eine Ziffer des Codes.',
      'Tabelle 1 ergibt die erste Ziffer, Tabelle 2 die zweite, Tabelle 3 die dritte.'
    ],
    probleme
  }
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
    const text = `**Lösung ${k + 1}:** ${s(t.aufgabe)}\n\n${zeilen.map((z, i) => `**Zeile ${i + 1}:** ${zeige(z.text)}`).join('\n\n')}`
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
      'Ordnet die Karten nach dem berechneten Wert, vom kleinsten zum größten.',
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
  seed?: number
): { bloecke: WsBlock[]; probleme: string[]; titel: string } {
  const rng = createRng(seed ?? Math.floor(Math.random() * 2 ** 31))
  const formen = escapeReihenfolge(setup.formen)
  const stufe = stufeVon(setup.stufe)
  const exp = istExpThema(`${meta.topic} ${meta.learningGoals ?? ''}`)
  const suche = setup.ausgabe === 'suche'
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
    steckbrief: {
      dauer: escapeDauer(formen, stufe),
      gruppe: setup.einzel ? 'Einzelarbeit' : setup.gruppe || '2–4',
      vorkenntnisse: s(d.vorkenntnisse),
      ziel: `${
        meta.sheetType === 'wiederholung' ? 'Wiederholung' : meta.sheetType === 'erarbeitung' ? 'Anwendung' : 'Festigung'
      } · Stufe ${stufe} (${stufenName(stufe)})`
    }
  }
  if (!einstieg.text) probleme.push('Die Einstiegsgeschichte fehlt.')
  else {
    probleme.push(...geschichteProbleme(einstieg.text, formen.length))
    // Die Spielregeln schreibt die App – sie stimmen damit immer mit der Mechanik überein (18.12.2026)
    einstieg.text = `${einstieg.text}\n\n${escapeSpielregeln(formen.length, suche, suche && setup.ablenker !== false, Boolean(setup.einzel))}`
  }
  // Erst alle Rätsel bauen, dann übergreifend prüfen (Bezüge brauchen die Werte früherer Rätsel)
  const gebaut: { nr: number; form: EscapeForm; r: EscapeRaetselAntwort; g: Gebaut; items: RechenItem[]; liefert: number[] }[] = []
  formen.forEach((form, i) => {
    const nr = i + 1
    // Das Rätsel dieser Form (die KI soll die Reihenfolge einhalten; sonst das erste unbenutzte dieser Form)
    const r = raetsel[i]?.form === form ? raetsel[i] : raetsel.find((x, k) => x.form === form && k >= i)
    if (!r) return void probleme.push(`Rätsel ${nr} (${formInfo(form).label}) fehlt in der Antwort.`)
    const bauer: Record<EscapeForm, () => Gebaut> = {
      tabelle: () => baueTabelle(r, nr, rng, stufe),
      fehler: () => baueFehler(r, nr, stufe),
      sortieren: () => baueSortieren(r, nr, rng),
      luecken: () => baueLuecken(r, nr, rng),
      domino: () => baueDomino(r, nr, rng),
      trio: () => baueTrio(r, nr, rng),
      ausmal: () => baueAusmal(r, nr, rng),
      punkte: () => bauePunkte(r, nr, rng),
      verteilt: () => baueVerteilt(r, nr, Boolean(setup.einzel)),
      labyrinth: () => baueLabyrinth(r, nr, rng),
      kreuzzahl: () => baueKreuzzahl(r, nr, rng),
      lochschablone: () => baueLochschablone(r, nr, rng)
    }
    const g0 = bauer[form]()
    // Einzelarbeit: feste Anweisungen der App mit „du" (die Texte der KI kommen schon so)
    const g: Gebaut = setup.einzel
      ? { ...g0, schritte: g0.schritte.map(alsDu), bloecke: g0.bloecke.map((b) => (b.type === 'task' ? { ...b, instruction: alsDu(b.instruction) } : b)) }
      : g0
    probleme.push(...g.probleme)
    const items = rechenItems(form, r, nr, (g0 as Gebaut & { genutzt?: number[] }).genutzt)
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
      const umkehr = exp && UMKEHR.includes(it.art)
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
    {
      name: 'Wiederholungen',
      ok: !wiederholungen(alleItems, stufe).length,
      art: 'hart' as const,
      text: wiederholungen(alleItems, stufe).join(' ') || `${alleItems.length} Rechenaufgaben, keine doppelt.`
    }
  ]
  if (new Set(codes).size < codes.length) probleme.push('Zwei Rätsel ergeben denselben Code – die Kette wäre mehrdeutig.')
  const pruefung = stufenPruefung(stufe, formen, alleItems, bezuege, zusatz, exp)
  probleme.push(...pruefung.probleme)
  einstieg.bericht = pruefung.bericht
  // ---- Bausteine: Suchmodus mischt die Rätsel (das Starträtsel bleibt vorn), die Kette steht in kettenNr
  const gruppen: WsBlock[][] = []
  const reihe = suche && gebaut.length > 2 ? [gebaut[0], ...shuffle(gebaut.slice(1), rng)] : gebaut
  for (const x of reihe) {
    const { nr, form, r, g } = x
    const titel = s(r.titel) || formInfo(form).label
    const bezuegeHier = x.items.filter((it) => it.bezug && it.bezug < nr && it.bezugWerte)
    const kopf: EscapeBlock = {
      id: newId(),
      type: 'escape',
      rolle: 'raetsel',
      title: titel,
      // Absätze (Leerzeile) – ein einfacher Zeilenwechsel liefe im Text zu einem Absatz zusammen
      text: [s(r.einleitung), ...g.schritte.map((t, k) => `**Schritt ${k + 1}:** ${t}`)].filter(Boolean).join('\n\n'),
      form,
      code: g.code,
      herleitung: g.herleitung,
      kettenNr: nr,
      ...(r.kompetenzen?.length ? { kompetenzen: r.kompetenzen.filter((k) => k in KOMPETENZEN) } : {}),
      ...(['I', 'II', 'III'].includes(s(r.afb)) ? { afb: s(r.afb) as 'I' | 'II' | 'III' } : {}),
      ...(bezuegeHier.length ? { bezuege: bezuegeHier.map((it) => ({ von: it.bezug, wert: (it.bezugWerte ?? []).map(deZahl).join(', ') })) } : {}),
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
      : ''
    const hilfen: ScaffoldBlock = {
      id: newId(),
      type: 'scaffold',
      variant: 'hilfekarten',
      title: suche ? titel : `Rätsel ${nr}: ${titel}`,
      items: [s(r.tipp1), s(r.tipp2), s(r.tipp3), setup.einzel ? alsDu(bezugKarte) : bezugKarte].filter(Boolean)
    }
    const schloss: EscapeBlock = { id: newId(), type: 'escape', rolle: 'schloss', title: '', text: '' }
    const material: EscapeBlock[] = g.material ? [{ id: newId(), type: 'escape', rolle: 'material', title: titel, text: '', form, material: g.material }] : []
    gruppen.push([kopf, ...material, ...g.bloecke, ...(hilfen.items.length ? [hilfen] : []), schloss])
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
        text: ablenkerHinweis(a, /[A-Z]/i.test(quelle.g.code), Boolean(setup.einzel)),
        code: a.code,
        statt: quelle.g.code.toUpperCase(),
        herleitung: ablenkerHerleitung(a, quelle.g.code.toUpperCase()),
        pageBreakBefore: true
      }
      gruppen.splice(1 + Math.floor(rng() * gruppen.length), 0, [seite])
    }
  }
  const bloecke: WsBlock[] = [einstieg, ...gruppen.flat()]
  return { bloecke, probleme, titel: s(d.titel) }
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
    return [a, b].filter((x): x is number => x !== null && Number.isFinite(x))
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
  // Suchmodus: die Rätsel stehen gemischt; die Kette folgt kettenNr (fehlt sie, gilt die Reihenfolge im Blatt)
  const reihe = bloecke.filter((b): b is EscapeBlock => b.type === 'escape' && b.rolle === 'raetsel')
  const sortiert = reihe.map((b, i) => ({ b, platz: b.kettenNr ?? i + 1, i })).sort((x, y) => x.platz - y.platz || x.i - y.i)
  const glieder: EscapeGlied[] = []
  for (const { b } of sortiert) {
    const g: EscapeGlied = {
      ...(einzel ? { einzel: true } : {}),
      ...(suche ? { suche: true } : {}),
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
