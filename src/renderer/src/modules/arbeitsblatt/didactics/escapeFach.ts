/**
 * Escape Room für Englisch und Geschichte (18.12.2026, per Multiple Choice abgestimmt, siehe Gedächtnis
 * „Escape/Rollenspiel EN+GE 18.12.2026").
 *
 * In Mathematik rechnet das Programm jeden Code aus der Rechnung nach. Hier gibt es nichts zu rechnen – der Code entsteht
 * aus Lösungsbuchstaben bzw. Ziffern, die das PROGRAMM den richtigen Lösungen zuordnet (Wortkasten, Domino, Zeitstrahl,
 * Labyrinth), aus Zeilennummern (Fehlersuche) oder in Geschichte aus Jahreszahlen (verteilte Quellen). Die KI liefert
 * nur die Inhalte; Nummern, Buchstaben, Türen und Codes setzt die App, und sie prüft, was sich prüfen lässt:
 *  - Belege im Labyrinth stehen wörtlich im Text (sonst ist die Aussage nicht am Text entscheidbar),
 *  - der fehlerhafte Ausdruck steht wirklich in der angegebenen Zeile, die Berichtigung unterscheidet sich,
 *  - Jahreszahlen sind verschieden und stehen nicht im Ereignistext, Domino-Antworten sind eindeutig,
 *  - KI-Quellen sind als „nachempfunden" gekennzeichnet, echte haben eine Herkunft.
 * Jahreszahlen prüft zusätzlich eine zweite KI-Anfrage (generation/escapeBlatt.ts); Abweichungen stehen im Prüfbericht.
 *
 * Sprache Englisch (abgestimmt): Jg. 5/6 Inhalte Englisch, Spielregeln/Schritte/Hilfekarten Deutsch; ab Jg. 7 alles
 * Englisch. Der Lehrkraftteil bleibt Deutsch.
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { shuffle, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeBericht, EscapeForm, EscapeMaterial, EscapeSetup, EscapeStufe, SourceMaterial, TextBlock, WorksheetMeta } from '../model/types'
import { anspruchRegeln, escapeMaterialAuftrag, fachBezugMin, istErarbeitung } from './escapeProbe'
import { formStufenRegeln } from './escapeStufenFormen'
import { aufgabe, formelKlartext, ohneZeilenNummer, s, zifferncode, type Gebaut } from './escapeBasis'
import { ausgangRegel, labyrinthVerdrahten } from './escapeNeu'
import { rechne } from './escapeRechnen'
import { schwierigkeitMitSchwerpunkt } from './escapeQualitaet'
import { CHEMIE_FORM_REGELN, CHEMIE_RECHNER, CHEMIE_REGEL, CHEMIE_SCHEMA_FELDER, type ChemieRaetselAntwort } from './escapeChemie'
import { STRUKTUR_FORM_REGELN, STRUKTUR_SCHEMA_FELDER, type StrukturRaetselAntwort } from './escapeStruktur'
import { newId } from '../../vokabeltest/model/random'
import { GESCHICHTE_SCHEMA_FELDER, geschichteFormRegeln, geschichteJahresAngaben, fehlerzeilenMuster, signalwortVerrat, zahlenImText } from './escapeGeschichte'

export type EscapeFach = 'englisch' | 'geschichte' | 'chemie'

export const escapeFachVon = (subjectId: string | undefined): EscapeFach | null =>
  subjectId === 'englisch' || subjectId === 'geschichte' || subjectId === 'chemie' ? subjectId : null

export const FACH_NAME: Record<EscapeFach, string> = { englisch: 'Englisch', geschichte: 'Geschichte', chemie: 'Chemie' }

/** Formen je Fach (abgestimmt: je vier) */
export const FACH_FORMEN: Record<EscapeFach, EscapeForm[]> = {
  englisch: ['grammatik', 'zuordnung', 'textfehler', 'textlabyrinth'],
  // 22.12.2026: fünf Formen der Quellenarbeit dazu (escapeGeschichte.ts)
  geschichte: ['zeitstrahl', 'textlabyrinth', 'textfehler', 'verteilt', 'datieren', 'anachronismus', 'verfasser', 'urteil', 'chiffre'],
  // Chemie (18.12.2026): vier eigene Formen + die passenden aus Englisch/Geschichte
  chemie: [
    'element',
    'gleichung',
    'molmasse',
    'ghs',
    'strukturname',
    'strukturfehler',
    'zuordnung',
    'textfehler',
    'textlabyrinth',
    'kreuzzahl',
    'lochschablone',
    'verteilt'
  ]
}

export const STANDARD_FACH: Record<EscapeFach, EscapeForm[]> = {
  englisch: ['zuordnung', 'grammatik', 'textlabyrinth', 'textfehler'],
  geschichte: ['zeitstrahl', 'textlabyrinth', 'verteilt', 'textfehler'],
  chemie: ['ghs', 'element', 'zuordnung', 'gleichung']
}

/** Beschreibung je Fach (die Mathe-Formen stehen in escape.ts) */
export const FACH_FORM_INFO: Record<EscapeFach, Partial<Record<EscapeForm, { label: string; beschreibung: string }>>> = {
  englisch: {
    grammatik: {
      label: 'Grammatik-Lücken',
      beschreibung: 'Sätze mit je einer Lücke, Formen im Wortkasten mit Ziffern; die Ziffern der richtigen Formen ergeben den Code.'
    },
    zuordnung: {
      label: 'Domino',
      beschreibung: 'Wort ↔ Erklärung oder Satzanfang ↔ Satzende als Dominokette; die Ziffern in Legereihenfolge ergeben den Code.'
    },
    textfehler: { label: 'Fehlersuche im Text', beschreibung: 'Kurztext (Brief, Blog) mit drei Fehlern; die Zeilennummern der Fehler ergeben den Code.' },
    textlabyrinth: {
      label: 'Leseverstehen-Labyrinth',
      beschreibung: 'Lesetext und Aussagen (true/false) als Türen; der richtige Weg sammelt die Ziffern des Codes.'
    }
  },
  geschichte: {
    zeitstrahl: { label: 'Zeitstrahl', beschreibung: 'Ereignisse chronologisch ordnen; die Ziffern in der richtigen Reihenfolge ergeben den Code.' },
    textlabyrinth: {
      label: 'Quellen-Labyrinth',
      beschreibung: 'Quelle und Aussagen „belegt/nicht belegt" als Türen; nur sauber belegte Entscheidungen führen weiter.'
    },
    textfehler: {
      label: 'Fehler im Darstellungstext',
      beschreibung: 'Verfassertext mit drei sachlichen Fehlern oder Anachronismen; die Zeilennummern ergeben den Code.'
    },
    verteilt: {
      label: 'Verteilte Quellen',
      beschreibung: 'Jede Person hat eine andere Quelle oder Perspektive; die Jahreszahl als Antwort ergibt sich nur durch Austausch.'
    },
    datieren: {
      label: 'Quelle datieren',
      beschreibung:
        'Was kennt die Quelle schon, was noch nicht? Mit der Zeittafel grenzen die Gruppen ein, wann sie entstand; frühestes und spätestes Jahr ergeben den Code.'
    },
    anachronismus: {
      label: 'Anachronismus finden',
      beschreibung: 'Ein angeblich zeitgenössischer Bericht verrät sich durch Dinge, die es damals noch nicht gab; die Zeilennummern ergeben den Code.'
    },
    verfasser: {
      label: 'Wer schrieb was?',
      beschreibung: 'Quellenauszüge ihren Verfassern zuordnen – nur über Standort und Perspektive; die Ziffern der Verfasser ergeben den Code.'
    },
    urteil: {
      label: 'Sach- oder Werturteil',
      beschreibung: 'Aussagen als Sachaussage, Sachurteil oder Werturteil einordnen (besonders ab Stufe 4); die Ziffern ergeben den Code.'
    },
    chiffre: {
      label: 'Geheimschrift (Caesar)',
      beschreibung: 'Aussagen mit dem Caesar-Verfahren verschlüsselt; der Schlüssel ist eine Fachfrage oder ein früheres Ergebnis. Wahr/falsch ergibt den Code.'
    }
  },
  chemie: {
    element: { label: 'Element-Steckbriefe', beschreibung: '„Wer bin ich?" – Elemente im Periodensystem finden; die Ordnungszahlen ergeben den Code.' },
    gleichung: {
      label: 'Gleichungen ausgleichen',
      beschreibung: 'Reaktionsgleichungen ausgleichen; die Zahlen vor den eingerahmten Stoffen ergeben den Code.'
    },
    molmasse: { label: 'Molare Masse', beschreibung: 'Molare Masse, Stoffmenge oder Masse berechnen (ab Stöchiometrie); die Ergebnisse ergeben den Code.' },
    ghs: { label: 'Gefahrenpiktogramme', beschreibung: 'Gefahren den neun GHS-Piktogrammen zuordnen; die Nummern der Piktogramme ergeben den Code.' },
    strukturname: {
      label: 'Strukturformeln zuordnen',
      beschreibung: 'Stoffnamen den nummerierten Strukturformeln zuordnen (ab „schwer" Skelettformeln und Isomere); die Nummern ergeben den Code.'
    },
    strukturfehler: {
      label: 'Fehler in Strukturformeln',
      beschreibung: 'Sechs Valenzstrichformeln, drei mit Fehler (Bindigkeit, Elektronenpaare); die Nummern der falschen ergeben den Code.'
    },
    zuordnung: {
      label: 'Domino',
      beschreibung: 'Nachweis ↔ Beobachtung, Stoff ↔ Formel, Begriff ↔ Erklärung als Dominokette; die Ziffern in Legereihenfolge ergeben den Code.'
    },
    textfehler: {
      label: 'Fehler im Versuchsprotokoll',
      beschreibung: 'Protokoll oder Sachtext mit drei fachlichen Fehlern; die Zeilennummern ergeben den Code.'
    },
    textlabyrinth: { label: 'Labyrinth am Sachtext', beschreibung: 'Aussagen am Sachtext prüfen (wahr/falsch); die Türen ergeben den Code.' },
    kreuzzahl: {
      label: 'Kreuzzahlrätsel',
      beschreibung: 'Teilchenmassen, Ordnungszahlen, Atomanzahlen ins Gitter; die Kreuzungen kontrollieren, markierte Felder ergeben den Code.'
    },
    lochschablone: {
      label: 'Lochschablone',
      beschreibung: 'Chemie-Ergebnisse ausschneiden und aufs Codefeld legen – typische Denkfehler führen auf falsche Felder.'
    },
    verteilt: {
      label: 'Verteiltes Wissen',
      beschreibung: 'Jede Person hat eine Infokarte (Messwert, Formel, Steckbrief); nur zusammen ergibt sich die Antwort.'
    }
  }
}

/** Fünf Stufen je Fach (abgestimmt: fachspezifisch) */
export const FACH_STUFEN: Record<EscapeFach, { wert: EscapeStufe; name: string; prompt: string }[]> = {
  geschichte: [
    { wert: 1, name: 'Wissen', prompt: 'STUFE 1 – WISSEN: Fakten, Begriffe, Personen und Daten wiedergeben (AFB I); kurze, klare Texte.' },
    { wert: 2, name: 'Einordnen', prompt: 'STUFE 2 – EINORDNEN: Ereignisse zeitlich und räumlich einordnen, Ursache und Folge zuordnen (AFB I–II).' },
    {
      wert: 3,
      name: 'Quellenarbeit',
      prompt: 'STUFE 3 – QUELLENARBEIT: Aussagen an Quellen prüfen, Quellengattung und Standort beachten, belegen statt vermuten (AFB II).'
    },
    {
      wert: 4,
      name: 'Zusammenhänge',
      prompt:
        'STUFE 4 – ZUSAMMENHÄNGE: Perspektiven vergleichen, Entwicklungen und Wechselwirkungen erklären, Informationen aus mehreren Materialien verknüpfen (AFB II–III).'
    },
    {
      wert: 5,
      name: 'Urteil',
      prompt: 'STUFE 5 – URTEIL: Sach- und Werturteile unterscheiden, Deutungen an Belegen prüfen, Anachronismen und Einseitigkeit erkennen (AFB III).'
    }
  ],
  chemie: [
    { wert: 1, name: 'Fachwissen', prompt: 'STUFE 1 – FACHWISSEN: Fachbegriffe, Stoffe, Symbole und Sicherheitsregeln wiedergeben und zuordnen (AFB I).' },
    {
      wert: 2,
      name: 'Stoff- und Teilchenebene',
      prompt:
        'STUFE 2 – STOFF- UND TEILCHENEBENE: Beobachtungen (Stoffebene) mit dem Teilchenmodell bzw. Atombau deuten und beide Ebenen auseinanderhalten (AFB I–II).'
    },
    {
      wert: 3,
      name: 'Formelsprache',
      prompt: 'STUFE 3 – FORMELSPRACHE: Formeln und Reaktionsgleichungen lesen, aufstellen und ausgleichen, das Periodensystem als Werkzeug nutzen (AFB II).'
    },
    {
      wert: 4,
      name: 'Rechnen und Erkenntnisgewinnung',
      prompt:
        'STUFE 4 – RECHNEN UND ERKENNTNISGEWINNUNG: mit Größen rechnen (molare Masse, Stoffmenge), Versuche planen und auswerten, Beobachtung und Deutung trennen (AFB II–III).'
    },
    {
      wert: 5,
      name: 'Bewerten',
      prompt: 'STUFE 5 – BEWERTEN: Alltag, Sicherheit und Umwelt chemisch begründet beurteilen, Fehlvorstellungen erkennen und widerlegen (AFB III).'
    }
  ],
  englisch: [
    { wert: 1, name: 'Wortschatz', prompt: 'STUFE 1 – WORTSCHATZ: bekannte Wörter und Wendungen erkennen und zuordnen; sehr kurze Sätze.' },
    { wert: 2, name: 'Grammatik anwenden', prompt: 'STUFE 2 – GRAMMATIK ANWENDEN: bekannte Strukturen in klaren Kontexten bilden; Signalwörter helfen.' },
    {
      wert: 3,
      name: 'Leseverstehen',
      prompt: 'STUFE 3 – LESEVERSTEHEN: Informationen aus einem kurzen Text entnehmen, auch zwischen den Zeilen; Aussagen am Text prüfen.'
    },
    {
      wert: 4,
      name: 'Textarbeit',
      prompt: 'STUFE 4 – TEXTARBEIT: Fehler im Zusammenhang erkennen und berichtigen, Wortschatz und Grammatik im Text verknüpfen.'
    },
    {
      wert: 5,
      name: 'Transfer',
      prompt: 'STUFE 5 – TRANSFER: Strukturen in neuen Situationen anwenden, Bedeutung aus dem Kontext erschließen, Register und Wirkung beachten.'
    }
  ]
}

export const fachStufenName = (fach: EscapeFach, stufe: number): string => FACH_STUFEN[fach].find((x) => x.wert === stufe)?.name ?? ''

/** Englisch ab Jahrgang 7: auch Spielregeln, Schritte und Hilfekarten auf Englisch (abgestimmt „nach Jahrgang") */
export const allesEnglisch = (meta: Pick<WorksheetMeta, 'subjectId' | 'grade'>): boolean => meta.subjectId === 'englisch' && Number(meta.grade) >= 7

// ---------- KI-Auftrag ----------

function formRegelnFach(fach: EscapeFach, stufe: EscapeStufe = 3): Partial<Record<EscapeForm, string>> {
  if (fach === 'chemie')
    return { ...CHEMIE_FORM_REGELN, strukturname: STRUKTUR_FORM_REGELN.strukturname(), strukturfehler: STRUKTUR_FORM_REGELN.strukturfehler() }
  const sprache = fach === 'englisch' ? 'auf Englisch' : 'auf Deutsch'
  return {
    grammatik:
      'FORM grammatik: 5–7 englische Sätze (saetze) zur Geschichte, in jedem GENAU EINE Lücke [[Form]] mit der richtigen Wortform (z. B. „Yesterday we [[went]] to the museum." oder „She [[has lived]] here since 2019."). Jeder Satz hat ein Signalwort oder einen Kontext, der GENAU EINE Form erzwingt. Jede Lösungsform nur einmal. Dazu 2–3 Ablenker (ablenker): falsche Formen DERSELBEN Verben bzw. Wörter (z. B. „goed", „have lived", „was living"), die in KEINE Lücke passen. Höchstens 10 Formen insgesamt. Nur Grammatik, die die Klasse schon kennt (Lernziele/Unit beachten). Die App vergibt die Ziffern im Kasten selbst.',
    zuordnung: `FORM zuordnung: 5–7 Paare (paare); loesungswort bleibt leer – die App vergibt je Karte eine Ziffer. Jedes Paar: frage (ein englisches Wort, eine Erklärung, ein Satzanfang oder eine Frage) und antwort (das passende Gegenstück: Wort zur Erklärung, Satzende, Antwort). Jede antwort passt zu GENAU EINER frage, alle antworten sind verschieden, und keine frage enthält ihre eigene antwort. Die App baut daraus die Dominokette.`,
    textfehler:
      fach === 'englisch'
        ? 'FORM textfehler: Ein kurzer englischer Text (Brief, E-Mail, Blogeintrag) zur Geschichte in 6–9 Zeilen (textzeilen, je Zeile ein Satz oder Satzteil). GENAU DREI Zeilen enthalten je GENAU EINEN Fehler aus Grammatik oder Wortschatz, den die Klasse kennt (fehlerliste: zeile = Nummer ab 1, falsch = der fehlerhafte Ausdruck WÖRTLICH wie in der Zeile, richtig = die Berichtigung, erklaerung = kurz auf Deutsch für die Lehrkraft). Die drei Fehlerzeilen sind verschieden; alle anderen Zeilen sind fehlerfrei.'
        : `FORM textfehler: Ein kurzer Darstellungstext (Verfassertext eines Schulbuchs) zum Thema in 6–9 Zeilen (textzeilen, je Zeile ein Satz). ${
            stufe >= 4 ? 'DREI ODER VIER' : 'GENAU DREI'
          } Zeilen${
            fach === 'geschichte' && stufe >= 3 ? ' (verteilt, ohne Muster wie 2-4-6 oder nur gerade Zeilen)' : ''
          } enthalten je GENAU EINEN sachlichen Fehler: falsches Datum, falsche Person, falscher Ort, falsche Ursache/Folge oder ein ANACHRONISMUS (etwas, das es damals noch nicht gab). fehlerliste: zeile = Nummer ab 1, falsch = der fehlerhafte Ausdruck WÖRTLICH wie in der Zeile, richtig = die Berichtigung, erklaerung = kurze Begründung für die Lehrkraft. Die Fehlerzeilen sind verschieden; alle anderen Zeilen sind sachlich richtig und gesichertes Schulbuchwissen.`,
    textlabyrinth:
      fach === 'englisch'
        ? 'FORM textlabyrinth: Ein englischer Lesetext (quelle.text, 120–220 Wörter, passend zur Klasse; quelle.art = „lesetext") und GENAU 5 Aussagen (aussagen) auf Englisch. Jede Aussage: text, wahr („wahr" = true, „falsch" = false) und beleg = der Ausschnitt des Lesetexts, an dem man es entscheidet, WÖRTLICH aus dem Text kopiert (5–15 Wörter). Mindestens zwei wahre und zwei falsche Aussagen; falsche Aussagen widersprechen dem Text klar (kein „not given"). Dazu GENAU 4 weitere Aussagen auf Englisch (taeuschAussagen: text, wahr) zum selben Text für die Täuschfelder, ebenso am Text entscheidbar. Die App baut daraus das Labyrinth.'
        : 'FORM textlabyrinth: Eine Quelle (quelle) zum Thema: text (120–220 Wörter), art („echt" = Auszug aus einer bekannten, belegten historischen Quelle – dann herkunft mit Verfasser, Jahr, Gattung und Fundstelle; „nachempfunden" = für dieses Material verfasst, an Quellen angelehnt – dann herkunft = wem sie nachempfunden ist, z. B. „Brief eines Bauern, um 1525"). Erfinde NIE Zitate realer Personen als echt. Dazu GENAU 5 Aussagen (aussagen): text, wahr („wahr" = durch die Quelle belegt, „falsch" = durch die Quelle widerlegt) und beleg = die Stelle der Quelle, WÖRTLICH kopiert (5–15 Wörter). Mindestens zwei belegte und zwei widerlegte Aussagen; keine Aussage, die nur mit Vorwissen entscheidbar ist. Dazu GENAU 4 weitere Aussagen (taeuschAussagen: text, wahr) zur selben Quelle für die Täuschfelder, ebenso an der Quelle entscheidbar.',
    zeitstrahl: `FORM zeitstrahl: 5–7 Ereignisse (ereignisse); loesungswort bleibt leer – die App vergibt je Ereignis eine Ziffer. Jedes Ereignis: text (kurz, ohne Jahreszahl und ohne Datum – die Lernenden sollen ordnen, nicht ablesen) und jahr (die gesicherte Jahreszahl, v. Chr. als negative Zahl). Alle Jahre verschieden, möglichst mindestens zwei Jahre auseinander; nur gesichertes Schulbuchwissen. Die App ordnet und setzt die Ziffern.`,
    verteilt:
      fach === 'geschichte' && stufe >= 3
        ? `FORM verteilt: 3–4 Infokarten (infokarten) ${sprache}: Jede Karte ist ein kurzer Quellenauszug oder eine Perspektive (mit Angabe, von wem – nachempfundene Quellen mit „(nachempfunden)" kennzeichnen). Gesucht ist die JAHRESZAHL eines Ereignisses (frage: „In welchem Jahr …?"), die auf KEINER Karte steht. Sie ergibt sich nur in ZWEI verknüpften Schritten über VERSCHIEDENE Karten: Karte A nennt ein Ereignis mit Jahr, Karte B ein Folgeereignis „x Jahre später", Karte C das gesuchte Ereignis „y Jahre danach" (rechnung z. B. „1878 + 5 + 8"). Jede Zahl der rechnung steht auf einer ANDEREN Karte, jede Karte wird gebraucht. VERBOTEN: Uhrzeiten, Temperaturen, Seitenzahlen, Prüfzahlen, Artikelnummern. Das gesuchte Jahr ist KEIN Leitdatum des Themas (nicht 1789 bei der Französischen Revolution, nicht 1949 bei der Gründung der beiden deutschen Staaten) und steht nirgends sonst im Raum – sonst probiert man es am Schloss einfach aus.${
            stufe >= 4
              ? ' WIDERSPRÜCHLICHE KARTEN (Pflicht): Eine weitere Karte nennt für einen der Schritte eine ANDERE Zahl aus einer weniger glaubwürdigen Quelle (späte Erinnerung, Gerücht, Propaganda, Werbeschrift) und sagt, von wem sie stammt – ohne ihre Schwäche zu benennen (nicht „späte Erinnerung" oder „Gerücht" als Etikett, sondern Angaben zu Verfasser, Zeitpunkt und Absicht, aus denen man es erschließt). widerspruchKarte = ihre Nummer (ab 1), widerspruchRechnung = die Rechnung, die man mit ihr bekäme (anderes Jahr), widerspruchGrund = warum die andere Angabe glaubwürdiger ist (für die Lehrkraft).'
              : ''
          } Alle Angaben müssen historisch stimmen.`
        : `FORM verteilt: 3–4 Infokarten (infokarten) ${sprache}: Jede Karte ist ein kurzer Quellenauszug oder eine Perspektive (mit Angabe, von wem – nachempfundene Quellen mit „(nachempfunden)" kennzeichnen). Gesucht ist die JAHRESZAHL eines Ereignisses (frage: „In welchem Jahr …?"), die auf KEINER Karte steht, sondern sich nur durch Verknüpfen der Karten ergibt – historisches Denken, kein Rechenrätsel: Eine Karte nennt ein Ereignis mit Jahreszahl, eine andere sagt, dass das gesuchte Ereignis daraus folgte und wie viele Jahre später (oder früher) es geschah, die übrigen grenzen ein, welches Ereignis gemeint ist (Personen, Orte, Ursachen, Folgen). rechnung: genau EINE Jahreszahl plus oder minus eine Anzahl Jahre (z. B. „1923 + 1"). VERBOTEN: Summen von Zeitabständen, mehrere Rechenschritte, künstliche „Prüfzahlen", Uhrzeiten, Artikelnummern oder Mengen als Rechenzahlen.${
            fach === 'geschichte'
              ? ' Das gesuchte Jahr ist kein Leitdatum des Themas und steht nirgends sonst im Raum – sonst probiert man es am Schloss einfach aus.'
              : ''
          } Alle Angaben müssen historisch stimmen.`,
    ...(fach === 'geschichte' ? geschichteFormRegeln(stufe) : {})
  }
}

/**
 * Zeitstrahl ab Stufe 4 (abgestimmt 21.12.2026, „Formen anspruchsvoller"): Die Karten nennen nicht mehr nur das
 * Ereignis, sondern eine Spur zum Jahr – eine Fundstelle oder einen Bezug auf ein anderes Ereignis. Ordnen heißt dann:
 * Jahr erschließen (nachlesen oder rechnen), mit den anderen verknüpfen, einordnen – statt aus dem Gedächtnis.
 */
const ZEITSTRAHL_SPUR =
  'ZEITSTRAHL AB STUFE 4: Die Jahre werden erschlossen, nicht gewusst (Probe-Räume 22.12.2026: Ketten ohne festes Jahr ließen sich nur mit Vorwissen ordnen). GENAU EIN Ereignis (bei 7–8 Ereignissen höchstens zwei) ist der ANKER: anker = „ja", spur leer – die App druckt sein Jahr auf die Karte (bei Erarbeitung darf die spur stattdessen die Fundstelle nennen, z. B. „Das Jahr steht in VT3."). Jedes andere Ereignis: anker = „nein", spurVon = die Nummer (ab 1, in deiner Liste) des Ereignisses, auf das sich seine spur bezieht, und spur = Abstand in Jahren mit Richtung, z. B. „fünf Jahre nach dem Sozialistengesetz", „im Jahr vor der Ruhrbesetzung". Der Abstand stimmt genau (die App rechnet nach), keine spur nennt eine Jahreszahl, und über die Spuren hängt JEDES Ereignis am Anker – keine getrennten Ketten, keine Bezüge auf Ereignisse außerhalb der Liste (wie „nach dem Ende des Zweiten Weltkriegs").'

export function fachRegeln(meta: WorksheetMeta, setup: EscapeSetup, formen: EscapeForm[], fach: EscapeFach, sources?: SourceMaterial[]): string {
  const stufe = (setup.stufe ?? 3) as EscapeStufe
  const st = FACH_STUFEN[fach].find((x) => x.wert === stufe) ?? FACH_STUFEN[fach][2]
  const du = Boolean(setup.einzel)
  const en = allesEnglisch(meta)
  const suche = setup.ausgabe === 'suche'
  const regeln = formRegelnFach(fach, stufe)
  const anrede = du ? '„du"' : '„ihr"'
  return [
    `Erstelle einen ESCAPE ROOM (Breakout) für das Fach ${FACH_NAME[fach]}${du ? ' für EINZELARBEIT' : ' für Gruppenarbeit'}: ${
      du ? 'Eine Person ist' : 'Die Gruppe ist'
    } in einer Geschichte eingeschlossen und kommt nur frei, wenn ${
      du ? 'sie' : 'sie'
    } alle Rätsel löst. Die App setzt Rätselkette, Codes, Ziffern und Türen selbst zusammen; du lieferst nur die Inhalte.`,
    `Klasse ${meta.grade}${meta.schoolTypeName ? `, ${meta.schoolTypeName}` : ''}${
      fach === 'englisch' && meta.cefrLevel ? `, Niveau ${meta.cefrLevel}` : ''
    }. ${
      istErarbeitung(meta) ? 'Das Thema ist NEU für die Klasse (siehe unten).' : 'Nur Stoff, den die Klasse schon kennt.'
    } THEMA: Alle Rätsel behandeln das Thema „${meta.topic}".`,
    `SCHWIERIGKEIT – ${st.prompt} Schwierigkeit entsteht durch die Denkleistung, nie durch unklare Anweisungen oder lange Texte.`,
    anspruchRegeln(stufe, true),
    stufe >= 4 && formen.includes('zeitstrahl') ? ZEITSTRAHL_SPUR : '',
    formStufenRegeln(stufe, formen, fach),
    // Probe-Räume 22.12.2026: „sämtliche", „ausschließlich", „alle" standen nur in den Fehlern
    fach !== 'englisch' && stufe >= 3 && formen.some((f) => f === 'textfehler' || f === 'textlabyrinth')
      ? 'SIGNALWÖRTER: Absolute Wörter (alle, nur, sämtliche, ausschließlich, nie, immer) stehen nicht nur in den Fehlern bzw. falschen Aussagen – verwende sie auch in richtigen oder gar nicht, sonst verraten sich die Fehler ohne Fachwissen.'
      : '',
    escapeMaterialAuftrag(meta, sources, true),
    stufe >= 5 && fach === 'geschichte' && formen.includes('verteilt')
      ? 'INFOKARTEN AUF STUFE 5: Jeder Abstand in der rechnung ist mindestens 2 Jahre (kein „+ 1") – ein Mini-Schritt ist keine Denkleistung.'
      : '',
    fachBezugMin(stufe, formen.length)
      ? `BEZÜGE ZWISCHEN RÄTSELN (Pflicht auf dieser Stufe, die App prüft nach): Mindestens ${fachBezugMin(stufe, formen.length)} Rätsel ${
          fachBezugMin(stufe, formen.length) > 1 ? 'brauchen' : 'braucht'
        } ein ERGEBNIS eines FRÜHEREN Rätsels, ohne das es sich nicht lösen lässt${
          stufe >= 5
            ? ' – eines davon ist das letzte oder vorletzte Rätsel. Auf Stufe 5 hängt JEDES Rätsel ab dem zweiten an einem früheren: Wo du keinen inhaltlichen Bezug lieferst, verknüpft die App die Codes selbst (Ziffer eines früheren Codes dazuzählen) – inhaltliche Bezüge sind besser'
            : ''
        } (z. B. eine Jahreszahl, die man im Zeitstrahl über die Spuren erschließt, als Ausgangspunkt der Infokarten, eine Person oder ein Begriff aus dem Domino, die eine Aussage im Labyrinth entscheidet, eine Ziffer als Schlüssel der Geheimschrift). Der Wert muss etwas sein, das die Lernenden dort wirklich HERAUSBEKOMMEN (nicht eine Jahreszahl, die nur in der Lösung steht), er steht in keinem anderen Rätsel offen, und das spätere Rätsel braucht ihn wirklich (bei Infokarten: er steht in der rechnung). Dann: bezugVon = Nummer des früheren Rätsels, bezugWert = genau dieser Wert, wie er dort als Lösung herauskommt, bezugHinweis = ein Satz für die Lernenden, WELCHER Wert gemeint ist – ohne ihn zu nennen (z. B. „Nehmt das Jahr des frühesten Ereignisses aus der Chronologie."). Der Wert steht im späteren Rätsel NICHT noch einmal. Sonst bleiben die drei Felder leer.`
      : '',
    fach === 'englisch'
      ? `SPRACHE: Rätselinhalte (Sätze, Texte, Aussagen, Paare) auf Englisch. ${
          en
            ? 'Auch titel, einleitung, die Geschichte und tipp1–tipp3 auf ENGLISCH (einfach formuliert, Niveau der Klasse).'
            : 'titel, einleitung, die Geschichte und tipp1–tipp3 auf DEUTSCH (Klasse 5/6).'
        } Sprich ${du ? 'die Person' : 'die Gruppe'} mit ${en ? (du ? '„you"' : '„you"') : anrede} an.`
      : fach === 'chemie'
      ? `SPRACHE: Deutsch, ${anrede}-Ansprache. ${CHEMIE_REGEL}`
      : `SPRACHE: Deutsch, ${anrede}-Ansprache. GESCHICHTSDIDAKTIK: Nur gesichertes Wissen; erfinde keine Fakten, Zahlen oder Zitate. Quellen, die du selbst verfasst, sind „nachempfunden" und so gekennzeichnet. Keine verharmlosende oder spielerische Darstellung von Verbrechen, Krieg oder Verfolgung; die Rahmenhandlung spielt in der Gegenwart (z. B. Museum, Archiv, Ausstellung), nicht als Zeitreise in Gewaltsituationen.`,
    fach === 'geschichte' && s(setup.quellen)
      ? `QUELLEN DER LEHRKRAFT (haben Vorrang – baue Labyrinth, Fehlersuche und Infokarten möglichst daraus; Wortlaut nicht verändern, art „echt" mit der angegebenen Herkunft):\n${s(
          setup.quellen
        ).slice(0, 6000)}`
      : '',
    `RAHMENHANDLUNG (geschichte): ${
      setup.geschichte.trim() ? `Wunsch der Lehrkraft: ${setup.geschichte.trim()}.` : 'Wähle eine Situation, die zum Thema passt.'
    } 100–180 Wörter, spannend, aber nicht gruselig; ein Schloss sichert den Ausweg. Erzähle NUR die Handlung; die Spielregeln (Zahl der Rätsel, Codes) fügt die App an – erwähne sie NICHT. Kein Countdown, keine Bildschirme mit Codeteilen.`,
    `Liefere GENAU ${formen.length} Rätsel in dieser Reihenfolge: ${formen
      .map((f, i) => `${i + 1}. ${f}`)
      .join(', ')}. Das erste ist ein zugänglicher Einstieg, danach steigen die Anforderungen. Jedes Rätsel: form, titel (kurz${
      suche ? ', OHNE Nummer' : ''
    }), einleitung (1–2 Sätze Übergang in der Geschichte), afb und DREI gestufte Hilfen: tipp1 (worauf achten), tipp2 (konkreter Hinweis zu DIESEM Rätsel), tipp3 (ein Teil der Lösung, aber nicht der Code). Felder, die eine Form nicht braucht, bleiben leer.`,
    'KEINE WIEDERHOLUNGEN: Kein Satz, keine Aussage und kein Ereignis doppelt, auch nicht über Rätsel hinweg.',
    // Praxislauf Chemie 18.12.2026: „Auf der Rückseite jeder Karte befindet sich ein Teil des nächsten Hinweises"
    'KEINE ERFUNDENE MECHANIK: titel und einleitung erzählen nur die Handlung. Keine Rückseiten, Teilcodes, Fächer, Schubladen oder Hinweise, die es im Material nicht gibt – wie man den Code findet, schreibt die App.',
    ...formen.filter((f, i) => formen.indexOf(f) === i).map((f) => regeln[f] ?? ''),
    fach === 'chemie' && formen.some((f) => f === 'kreuzzahl' || f === 'lochschablone' || f === 'verteilt') ? CHEMIE_RECHNER : '',
    'vorkenntnisse: Was die Lernenden können müssen (eine Zeile, Deutsch). teacherNote: kurzer didaktischer Hinweis für die Lehrkraft (Deutsch), ohne Zeitangabe und ohne Lösungen.'
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Felder eines Rätsels (Englisch/Geschichte); Chemie bekommt zusätzlich CHEMIE_SCHEMA_FELDER */
const RAETSEL_FELDER = {
  form: enumOf([
    'grammatik',
    'zuordnung',
    'textfehler',
    'textlabyrinth',
    'zeitstrahl',
    'verteilt',
    'datieren',
    'anachronismus',
    'verfasser',
    'urteil',
    'chiffre'
  ]),
  titel: str(),
  einleitung: str(),
  tipp1: str(),
  tipp2: str(),
  tipp3: str(),
  afb: enumOf(['I', 'II', 'III']),
  loesungswort: str('immer leer lassen (Codes sind Zahlen; die App vergibt die Ziffern)'),
  saetze: arr(str('Satz mit genau einer [[Lücke]]'), 'grammatik: Sätze, sonst leer'),
  ablenker: arr(str(), 'grammatik: falsche Formen, sonst leer'),
  paare: arr(
    obj({
      frage: str(),
      antwort: str(),
      rechnung: str('nur Chemie: Rechnung zu einem berechneten Wert in der antwort, sonst leer'),
      wert: str('nur Chemie: dieser Wert, genau wie in der antwort, sonst leer')
    }),
    'zuordnung: Paare, sonst leer'
  ),
  ablenkerKarten: arr(
    obj({ links: str('plausible, aber falsche Antwort auf eine der Fragen'), rechts: str('weitere Frage, deren Antwort auf keiner Karte steht') }),
    'zuordnung ab Stufe 5: 2–3 Ablenkerkarten, sonst leer'
  ),
  textzeilen: arr(str(), 'textfehler: Zeilen des Textes, sonst leer'),
  fehlerliste: arr(
    obj({
      zeile: str('Nummer ab 1'),
      falsch: str('fehlerhafter Ausdruck wörtlich'),
      richtig: str(),
      erklaerung: str(),
      seit: str('nur anachronismus: Jahr, ab dem es das gab, sonst leer')
    }),
    'textfehler/anachronismus: die Fehler, sonst leer'
  ),
  quelle: obj({ text: str('textlabyrinth: Lese- bzw. Quellentext, sonst leer'), art: enumOf(['lesetext', 'echt', 'nachempfunden', '']), herkunft: str() }),
  aussagen: arr(
    obj({
      text: str(),
      wahr: enumOf(['wahr', 'falsch']),
      beleg: str('wörtlicher Ausschnitt des Textes'),
      rechnung: str('nur Chemie: Rechnung zu einem berechneten Wert in der Aussage, sonst leer'),
      behauptet: str('nur Chemie: dieser Wert, genau wie in der Aussage, sonst leer'),
      beleg2: str('ab Stufe 4 bei falschen Aussagen: zweite, andere Textstelle wörtlich, sonst leer')
    }),
    'textlabyrinth: genau 5, sonst leer'
  ),
  taeuschAussagen: arr(
    obj({ text: str(), wahr: enumOf(['wahr', 'falsch']) }),
    'textlabyrinth: genau 4 weitere Aussagen zum Text für die Täuschfelder, sonst leer'
  ),
  ereignisse: arr(
    obj({
      text: str('ohne Jahreszahl'),
      jahr: str('Jahreszahl, v. Chr. negativ'),
      spur: str('ab Stufe 4: Abstand und Richtung zu einem anderen Ereignis (oder Fundstelle), ohne Jahreszahl; beim Anker leer'),
      spurVon: str('ab Stufe 4: Nummer (ab 1) des Ereignisses, auf das sich die spur bezieht; beim Anker leer'),
      anker: enumOf(['ja', 'nein'])
    }),
    'zeitstrahl: Ereignisse, sonst leer'
  ),
  infokarten: arr(str(), 'verteilt: 3–4 Karten, sonst leer'),
  frage: str('verteilt: Frage, sonst leer'),
  rechnung: str('verteilt: Rechnung mit den Zahlen der Karten, sonst leer'),
  widerspruchKarte: str('verteilt Geschichte ab Stufe 4: Nummer (ab 1) der weniger glaubwürdigen Karte, sonst leer'),
  widerspruchRechnung: str('verteilt Geschichte ab Stufe 4: Rechnung mit ihrer Angabe (anderes Jahr), sonst leer'),
  widerspruchGrund: str('verteilt Geschichte ab Stufe 4: warum die andere Angabe glaubwürdiger ist, sonst leer'),
  ...GESCHICHTE_SCHEMA_FELDER,
  // 21.12.2026: Erarbeitung (Fundstellen, Infotext) und Bezüge auf frühere Rätsel auch außerhalb der Mathematik
  fundstellen: arr(str('Kennung der Buchseite (z. B. VT3) oder „Material"'), 'nur bei Erarbeitung: je Ereignis/Zeile/Paar die Fundstelle, sonst leer'),
  infotext: str('nur bei Erarbeitung: kurzer Sachtext mit allem, was nicht auf den Buchseiten steht, sonst leer'),
  bezugVon: str('Nummer eines FRÜHEREN Rätsels, dessen Ergebnis man hier braucht, sonst leer'),
  bezugWert: str('dieses Ergebnis, wie es dort herauskommt, sonst leer'),
  bezugHinweis: str('Satz für die Lernenden, welcher Wert gemeint ist – ohne ihn zu nennen, sonst leer')
}

const fachSchema = (felder: Record<string, unknown>) =>
  obj({
    titel: str('Titel des Escape Rooms'),
    geschichte: obj({ titel: str(), text: str('Einstiegsgeschichte') }),
    vorkenntnisse: str(),
    raetsel: arr(obj(felder as typeof RAETSEL_FELDER)),
    teacherNote: str()
  })

export const FACH_ESCAPE_SCHEMA = fachSchema(RAETSEL_FELDER)
/** Chemie (18.12.2026): eigene Formen und Felder – Englisch/Geschichte bleiben schlank */
export const CHEMIE_ESCAPE_SCHEMA = fachSchema({
  ...RAETSEL_FELDER,
  form: enumOf([
    'zuordnung',
    'textfehler',
    'textlabyrinth',
    'gleichung',
    'element',
    'molmasse',
    'ghs',
    'strukturname',
    'strukturfehler',
    'kreuzzahl',
    'lochschablone',
    'verteilt'
  ]),
  ...CHEMIE_SCHEMA_FELDER,
  ...STRUKTUR_SCHEMA_FELDER
})

export interface FachRaetselAntwort extends ChemieRaetselAntwort, StrukturRaetselAntwort {
  form?: string
  titel?: string
  einleitung?: string
  tipp1?: string
  tipp2?: string
  tipp3?: string
  afb?: string
  loesungswort?: string
  saetze?: string[]
  ablenker?: string[]
  paare?: { frage?: string; antwort?: string; rechnung?: string; wert?: string }[]
  textzeilen?: string[]
  fehlerliste?: { zeile?: string; falsch?: string; richtig?: string; erklaerung?: string; seit?: string }[]
  quelle?: { text?: string; art?: string; herkunft?: string }
  aussagen?: { text?: string; wahr?: string; beleg?: string; rechnung?: string; behauptet?: string; beleg2?: string }[]
  ablenkerKarten?: { links?: string; rechts?: string }[]
  taeuschAussagen?: { text?: string; wahr?: string }[]
  ereignisse?: { text?: string; jahr?: string; spur?: string; spurVon?: string; anker?: string }[]
  infokarten?: string[]
  frage?: string
  rechnung?: string
  widerspruchKarte?: string
  widerspruchRechnung?: string
  widerspruchGrund?: string
  zeittafel?: { ereignis?: string; jahr?: string; rolle?: string; beleg?: string }[]
  datum?: string
  auszuege?: { text?: string; verfasser?: string; merkmal?: string; merkmal2?: string; zweitkandidat?: string; steckbrief?: string }[]
  ersatzAblenker?: string[]
  ablenkerVerfasser?: string[]
  ablenkerSteckbriefe?: string[]
  urteile?: { text?: string; art?: string; begruendung?: string }[]
  geheimAussagen?: { text?: string; wahr?: string }[]
  schluesselFrage?: string
  schluessel?: string
  /** Geheimschrift ab Stufe 3 (23.12.2026): Schlüsselwort statt Zahl (Vigenère) */
  schluesselwort?: string
  fundstellen?: string[]
  infotext?: string
  bezugVon?: string
  bezugWert?: string
  bezugHinweis?: string
}

// ---------- Aufbau (rein, ohne KI) ----------

const leer = (probleme: string[]): Gebaut => ({ bloecke: [], code: '', herleitung: '', schritte: [], probleme })
/** Vergleichbar machen: Kleinbuchstaben, typografische Zeichen vereinheitlicht, Leerraum zusammengefasst */
export const textNormal = (t: string): string =>
  formelKlartext(t)
    .toLowerCase()
    .replace(/[„“”"«»‚‘’']/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

/** Feste Texte der App je Sprache (Englisch ab Jg. 7) */
const T = (en: boolean) =>
  en
    ? {
        grammatik: {
          a: 'Fill in the gaps with the forms from the box.',
          rest: (n: number) => (n === 1 ? ' One form is left over.' : n > 1 ? ` ${n} forms are left over.` : ''),
          code: 'Write down the numbers of the forms you used, in the order of the sentences (sentence 1 first).',
          schritte: [
            'Fill in the gaps with the forms from the box. Look for signal words.',
            'Every form in the box has a number.',
            'The numbers in the order of the sentences (sentence 1 first) are your code.'
          ]
        },
        zuordnung: [
          'Cut out the domino cards. Start with the card START and read the right half.',
          'Find the card whose left half matches it and put it next to the first one. Go on until you reach FINISH.',
          'Read the digits in the order of your cards – including the digit on the START card; the FINISH card has none. Cards that fit nowhere are not part of the chain.'
        ],
        start: 'START',
        ziel: 'FINISH',
        textfehler: {
          a: 'Read the text. Three lines contain one mistake each. Write down the numbers of these lines (smallest first) and correct the mistakes.',
          aOffen: 'Read the text carefully. Find the lines with mistakes, write down their numbers (smallest first) and correct the mistakes.',
          schritte: [
            'Read the text line by line. Exactly three lines contain a mistake.',
            'Write down the line numbers of the mistakes and correct them.',
            'The three line numbers, from the smallest to the largest, are your code.'
          ],
          schrittOffen: 'The numbers of the lines with mistakes, from the smallest to the largest, are your code.',
          schritt1Offen: 'Read the text line by line and check every line.',
          zeile: 'Line',
          luecke: 'Mistakes in lines',
          berichtigung: 'Correction'
        },
        labyrinth: {
          a: (f: string, w: string, x: string) =>
            `Start in field ${f}. Is the statement ${w} or ${x}? Go through the matching door to the field written on it. Write down the sign of every door you go through.`,
          schritte: (f: string) => [
            `Read the text. Then start in field ${f} and decide: is the statement true or false? Check it in the text.`,
            'Go through the matching door to the field written on it and write down the sign of the door.',
            'At an EXIT: add up your signs and compare with the check number. If it matches, your signs in order are the code.'
          ],
          tuer: 'Door',
          wahr: 'true',
          falsch: 'false'
        }
      }
    : {
        grammatik: {
          a: 'Setzt die Formen aus dem Wortkasten in die Lücken ein.',
          rest: (n: number) => (n === 1 ? ' Eine Form bleibt übrig.' : n > 1 ? ` ${['', '', 'Zwei', 'Drei'][n] ?? n} Formen bleiben übrig.` : ''),
          code: 'Tragt die Ziffern hinter den eingesetzten Formen in der Reihenfolge der Sätze ein (Satz 1 zuerst).',
          schritte: [
            'Setzt die Formen aus dem Wortkasten in die Sätze ein. Achtet auf Signalwörter.',
            'Hinter jeder Form steht eine Ziffer.',
            'Die Ziffern in der Reihenfolge der Sätze (Satz 1 zuerst) ergeben euren Code.'
          ]
        },
        zuordnung: [
          'Schneidet die Dominokarten aus. Beginnt mit der Karte START und lest ihre rechte Hälfte.',
          'Legt die Karte an, deren linke Hälfte dazu passt, und lest deren rechte Hälfte. So geht es weiter bis ZIEL.',
          'Lest die Ziffern in der Reihenfolge der gelegten Karten – auch die Ziffer der START-Karte; die ZIEL-Karte hat keine. Karten, die nirgends passen, gehören nicht in die Kette.'
        ],
        start: 'START',
        ziel: 'ZIEL',
        textfehler: {
          a: 'Lest den Text. In drei Zeilen steckt je ein Fehler. Notiert die Nummern dieser Zeilen (kleinste zuerst) und berichtigt die Fehler.',
          aOffen: 'Prüft den Text Zeile für Zeile. Findet die fehlerhaften Zeilen, notiert ihre Nummern (kleinste zuerst) und berichtigt die Fehler.',
          schritte: [
            'Lest den Text Zeile für Zeile. In genau drei Zeilen steckt ein Fehler.',
            'Notiert die Nummern der Fehlerzeilen und berichtigt die Fehler.',
            'Die drei Zeilennummern, von der kleinsten zur größten, ergeben euren Code.'
          ],
          schrittOffen: 'Die Nummern der Fehlerzeilen, von der kleinsten zur größten, ergeben euren Code.',
          schritt1Offen: 'Lest den Text Zeile für Zeile und prüft jede Aussage.',
          zeile: 'Zeile',
          luecke: 'Fehler in den Zeilen',
          berichtigung: 'Berichtigung'
        },
        labyrinth: {
          a: (f: string, w: string, x: string) =>
            `Startet im Feld ${f}. Prüft dort die Aussage am Text: ${w} oder ${x}? Geht durch die passende Tür und weiter zu dem Feld, das an der Tür steht. Notiert das Zeichen jeder Tür, durch die ihr geht.`,
          schritte: (f: string) => [
            `Lest den Text. Startet dann im Feld ${f} und entscheidet: Stimmt die Aussage? Prüft sie am Text – nicht am Vorwissen.`,
            'Geht durch die passende Tür zum Feld, das dort steht, und notiert das Zeichen der Tür.',
            'Am AUSGANG: Zählt die Zeichen eurer Türen zusammen und vergleicht die Summe mit der Prüfzahl. Stimmt sie, sind die Zeichen der Reihe nach euer Code.'
          ],
          tuer: 'Tür',
          wahr: 'wahr',
          falsch: 'falsch'
        }
      }

/** Grammatik-Lücken mit Wortkasten: jede Form trägt eine EIGENE Ziffer, die Ziffern der Lösungen in Satzreihenfolge = Code */
export function baueGrammatik(r: FachRaetselAntwort, nr: number, rng: Rng, en: boolean): Gebaut {
  const t = T(en).grammatik
  const marke = `Rätsel ${nr} (Grammatik-Lücken)`
  const saetze = (r.saetze ?? []).map(s).filter((x) => (x.match(/\[\[[^\]]+\]\]/g) ?? []).length === 1)
  const formen = saetze.map((x) => /\[\[([^\]]+)\]\]/.exec(x)![1].trim())
  const probleme: string[] = []
  if (saetze.length < 4) probleme.push(`${marke}: Zu wenige Sätze mit genau einer Lücke (${saetze.length}, nötig 4–7).`)
  if (new Set(formen.map((w) => w.toLowerCase())).size < formen.length)
    probleme.push(`${marke}: Eine Form steht in mehreren Lücken – der Code wäre mehrdeutig.`)
  const ablenker = [...new Set((r.ablenker ?? []).map(s).filter((a) => a && !formen.some((w) => w.toLowerCase() === a.toLowerCase())))].slice(0, 3)
  const alle = [...formen, ...ablenker]
  if (alle.length > 10) probleme.push(`${marke}: Höchstens 10 Formen insgesamt (geliefert: ${alle.length}).`)
  if (probleme.length) return leer(probleme)
  let ziffern: number[] = []
  for (let v = 0; v < 50; v++) {
    ziffern = shuffle(
      Array.from({ length: 10 }, (_, i) => i),
      rng
    ).slice(0, alle.length)
    if (ziffern[0] !== 0) break
  }
  const richtige = ziffern.slice(0, formen.length)
  const code = richtige.join('')
  const kasten = alle.map((w, i) => `${w} ⟨${ziffern[i]}⟩`).sort((a, b) => a.localeCompare(b, 'en'))
  return {
    bloecke: [
      aufgabe(
        t.a + t.rest(ablenker.length),
        { ...emptyAnswer('gapText'), gapText: saetze.map((x, i) => `${i + 1}. ${x}`).join('\n') },
        formen.join(', '),
        'ergänze'
      ),
      aufgabe(t.code, { ...emptyAnswer('gapText'), gapText: `Code: ${richtige.map((z) => `[[${z}]]`).join(' ')}` }, `Code: ${code}`, 'ergänze')
    ],
    code,
    herleitung: formen.map((w, i) => `Satz ${i + 1}: ${w} ⟨${richtige[i]}⟩`).join(' · '),
    kasten,
    schritte: t.schritte,
    probleme
  }
}

/** Domino ohne Rechnung: Karte i = [Antwort der Karte davor | Frage i]; die Ziffern in Legereihenfolge = Code */
export function baueZuordnung(r: FachRaetselAntwort, nr: number, rng: Rng, en: boolean): Gebaut {
  const t = T(en)
  const marke = `Rätsel ${nr} (Domino)`
  const paare = (r.paare ?? []).map((p) => ({ frage: s(p.frage), antwort: s(p.antwort) })).filter((p) => p.frage && p.antwort)
  const probleme: string[] = []
  if (paare.length < 4 || paare.length > 8) probleme.push(`${marke}: 4 bis 8 Paare nötig (geliefert: ${paare.length}).`)
  if (new Set(paare.map((p) => textNormal(p.antwort))).size < paare.length)
    probleme.push(`${marke}: Zwei Antworten sind gleich – die Kette wäre nicht eindeutig.`)
  const verraten = paare.filter((p) => textNormal(p.antwort).length > 2 && textNormal(p.frage).includes(textNormal(p.antwort)))
  if (verraten.length) probleme.push(`${marke}: Die Frage enthält schon ihre Antwort („${verraten[0].frage}").`)
  if (probleme.length) return leer(probleme)
  // Zahlencode statt Lösungswort (21.12.2026)
  const wort = zifferncode(paare.length, rng)
  const kette = [
    ...paare.map((p, i) => ({ links: i === 0 ? t.start : paare[i - 1].antwort, rechts: p.frage, buchstabe: wort[i] })),
    { links: paare[paare.length - 1].antwort, rechts: t.ziel, buchstabe: '' }
  ]
  const anzeige = shuffle(
    kette.map((_, i) => i),
    rng
  )
  if (anzeige.every((x, i) => x === i)) anzeige.reverse()
  // Ablenkerkarten (Stufe 5, 21.12.2026): links eine typische falsche Antwort, rechts eine Frage ohne Anschluss –
  // wer falsch zuordnet, landet in einer Sackgasse. Sie stehen in den Karten, aber nicht in der Kette.
  const antworten = new Set(paare.map((p) => textNormal(p.antwort)))
  const fragen = new Set(paare.map((p) => textNormal(p.frage)))
  const ablenker = (r.ablenkerKarten ?? [])
    .map((k) => ({ links: s(k.links), rechts: s(k.rechts) }))
    .filter((k) => k.links && k.rechts && !antworten.has(textNormal(k.links)) && !fragen.has(textNormal(k.rechts)))
    .slice(0, 3)
    .map((k) => ({ ...k, buchstabe: String(Math.floor(rng() * 10)) }))
  const karten = [...anzeige.map((i) => kette[i])]
  for (const k of ablenker) karten.splice(Math.floor(rng() * (karten.length + 1)), 0, k)
  const material: EscapeMaterial = { art: 'domino', karten, kette: kette.map((k) => karten.indexOf(k)) }
  return {
    bloecke: [],
    material,
    code: wort.join(''),
    herleitung: `${t.start} → ${paare.map((p, i) => `${wort[i]} (${p.frage} → ${p.antwort})`).join(' → ')} → ${t.ziel}`,
    schritte: t.zuordnung,
    probleme
  }
}

/** Fehlersuche im Text: drei Fehlerzeilen, Code = Zeilennummern aufsteigend */
export function baueTextfehler(r: FachRaetselAntwort, nr: number, en: boolean, fach: EscapeFach, stufe: EscapeStufe = 3): Gebaut {
  const t = T(en).textfehler
  const marke = `Rätsel ${nr} (${
    fach === 'englisch' ? 'Fehlersuche im Text' : fach === 'chemie' ? 'Fehler im Versuchsprotokoll' : 'Fehler im Darstellungstext'
  })`
  const zeilen = (r.textzeilen ?? []).map(ohneZeilenNummer).filter(Boolean)
  const fehler = (r.fehlerliste ?? []).map((f) => ({ zeile: Number(s(f.zeile)), falsch: s(f.falsch), richtig: s(f.richtig), erklaerung: s(f.erklaerung) }))
  const probleme: string[] = []
  if (zeilen.length < 6 || zeilen.length > 9) probleme.push(`${marke}: 6 bis 9 Zeilen nötig (geliefert: ${zeilen.length}).`)
  // Ab Stufe 4 (weniger Vorgaben, 22.12.2026): drei oder vier Fehler – die Anzahl verrät weder Text noch Lückenfeld
  const offen = stufe >= 4
  if (offen ? fehler.length < 3 || fehler.length > 4 : fehler.length !== 3)
    probleme.push(`${marke}: ${offen ? 'Drei oder vier' : 'Genau drei'} Fehler nötig (geliefert: ${fehler.length}).`)
  if (new Set(fehler.map((f) => f.zeile)).size < fehler.length) probleme.push(`${marke}: Zwei Fehler stehen in derselben Zeile.`)
  fehler.forEach((f, i) => {
    if (!Number.isInteger(f.zeile) || f.zeile < 1 || f.zeile > zeilen.length)
      return void probleme.push(`${marke}: Fehler ${i + 1} nennt die Zeile „${f.zeile}", die es nicht gibt.`)
    if (!f.falsch || !textNormal(zeilen[f.zeile - 1]).includes(textNormal(f.falsch)))
      probleme.push(`${marke}: Der Fehler „${f.falsch}" steht nicht wörtlich in Zeile ${f.zeile} („${zeilen[f.zeile - 1]}").`)
    if (!f.richtig || textNormal(f.richtig) === textNormal(f.falsch)) probleme.push(`${marke}: Die Berichtigung zu „${f.falsch}" fehlt oder ist dieselbe.`)
  })
  if (!probleme.length && fach !== 'englisch' && stufe >= 3) {
    const fz = new Set(fehler.map((f) => f.zeile))
    const verrat = signalwortVerrat(
      zeilen.filter((_, i) => !fz.has(i + 1)),
      zeilen.filter((_, i) => fz.has(i + 1)),
      marke
    )
    if (verrat) probleme.push(verrat)
    const muster = fehlerzeilenMuster(
      fehler.map((f) => f.zeile),
      marke
    )
    if (muster) probleme.push(muster)
  }
  if (probleme.length) return leer(probleme)
  const sortiert = [...fehler].sort((a, b) => a.zeile - b.zeile)
  const code = sortiert.map((f) => f.zeile).join('')
  const text = zeilen.map((z, i) => `**${t.zeile} ${i + 1}:** ${z}`).join('\n\n')
  return {
    bloecke: [
      aufgabe(
        // Ab Stufe 4 (weniger Anleitung, 21.12.2026): kein „in drei Zeilen" – wie viele Fehler es sind, verrät nur die Länge des Codes
        `${offen ? t.aOffen : t.a}\n\n${text}`,
        {
          ...emptyAnswer('gapText'),
          gapText: offen
            ? `${t.luecke}: [[${sortiert.map((f) => f.zeile).join(', ')}]]\n${t.berichtigung}: [[${sortiert.map((f) => f.richtig).join('; ')}]]`
            : `${t.luecke}: ${sortiert.map((f) => `[[${f.zeile}]]`).join(' ')}\n${sortiert
                .map((f, i) => `${t.berichtigung} ${i + 1}: [[${f.richtig}]]`)
                .join('\n')}`
        },
        sortiert.map((f) => `${t.zeile} ${f.zeile}: ${f.falsch} → ${f.richtig} (${f.erklaerung})`).join('\n'),
        'finde'
      )
    ],
    code,
    herleitung: sortiert.map((f) => `Zeile ${f.zeile}: „${f.falsch}" → „${f.richtig}" – ${f.erklaerung}`).join(' · '),
    // Ab Stufe 4 steht nur der letzte Schritt im Rätselkopf – er nannte „Die drei Zeilennummern" (Probe-Raum Jg. 9)
    schritte: offen ? [t.schritt1Offen, t.schritte[1], t.schrittOffen] : t.schritte,
    probleme
  }
}

/** Kennzeichnung der Quelle (abgestimmt: KI-Quellen nur „nachempfunden", echte mit Herkunft) */
export function quellenZeile(q: FachRaetselAntwort['quelle'], fach: EscapeFach): { zeile: string; problem?: string } {
  const art = s(q?.art)
  const herkunft = s(q?.herkunft)
  if (fach !== 'geschichte') return { zeile: '' }
  if (art === 'echt') return herkunft ? { zeile: `Quelle: ${herkunft}` } : { zeile: '', problem: 'Die Quelle ist als echt angegeben, aber ohne Herkunft.' }
  // „Nachempfunden …" der KI nicht doppeln (Praxislauf 18.12.2026)
  const h = herkunft
    .replace(/^nachempfunden(?:e[nrs]?)?\s*/i, '')
    .replace(/\.$/, '')
    .trim()
  return { zeile: `Nachempfundene Quelle${h ? ` (${h})` : ''} – für dieses Material verfasst, kein historisches Dokument.` }
}

/** Labyrinth am Text: Aussagen wahr/falsch bzw. belegt/widerlegt, Beleg wörtlich im Text; Türen tragen die Ziffern */
export function baueTextlabyrinth(r: FachRaetselAntwort, nr: number, rng: Rng, en: boolean, fach: EscapeFach, stufe: EscapeStufe = 3): Gebaut {
  const t = T(en).labyrinth
  const marke = `Rätsel ${nr} (${fach === 'englisch' ? 'Leseverstehen-Labyrinth' : fach === 'chemie' ? 'Labyrinth am Sachtext' : 'Quellen-Labyrinth'})`
  const text = s(r.quelle?.text)
  const aussagen = (r.aussagen ?? []).map((a) => ({ text: s(a.text), wahr: s(a.wahr) === 'wahr', beleg: s(a.beleg) }))
  const probleme: string[] = []
  const woerter = text.split(/\s+/).filter(Boolean).length
  if (woerter < 60) probleme.push(`${marke}: Der Text ist zu kurz (${woerter} Wörter, nötig etwa 120–220).`)
  if (aussagen.length < 4 || aussagen.length > 6) probleme.push(`${marke}: 4–6 Aussagen nötig (geliefert: ${aussagen.length}).`)
  aussagen.forEach((a, i) => {
    if (!a.text) probleme.push(`${marke}, Station ${i + 1}: Die Aussage fehlt.`)
    // Entscheidbar am Text: der Beleg steht wörtlich darin (abgestimmt: belegen statt vermuten)
    else if (
      !a.beleg ||
      !textNormal(text).includes(
        textNormal(a.beleg)
          .replace(/^\.\.\.|\.\.\.$/g, '')
          .trim()
      )
    )
      probleme.push(`${marke}, Station ${i + 1}: Der Beleg zu „${a.text}" steht nicht wörtlich im Text.`)
  })
  const wahre = aussagen.filter((a) => a.wahr).length
  if (wahre < 2 || aussagen.length - wahre < 2)
    probleme.push(`${marke}: Mindestens zwei ${fach === 'geschichte' ? 'belegte und zwei widerlegte' : 'wahre und zwei falsche'} Aussagen nötig.`)
  const kopf = quellenZeile(r.quelle, fach)
  if (kopf.problem) probleme.push(`${marke}: ${kopf.problem}`)
  if (!probleme.length && fach !== 'englisch' && stufe >= 3) {
    const verrat = signalwortVerrat(
      aussagen.filter((a) => a.wahr).map((a) => a.text),
      aussagen.filter((a) => !a.wahr).map((a) => a.text),
      marke
    )
    if (verrat) probleme.push(verrat)
  }
  if (probleme.length) return leer(probleme)
  const wahrWort = fach === 'geschichte' ? 'belegt' : t.wahr
  const falschWort = fach === 'geschichte' ? 'widerlegt' : t.falsch
  const taeusch = (r.taeuschAussagen ?? [])
    .map((a) => ({ aussage: s(a.text), richtig: (s(a.wahr) === 'wahr' ? 'wahr' : 'falsch') as 'wahr' | 'falsch' }))
    .filter((a) => a.aussage)
  if (taeusch.length < 2)
    return leer([`${marke}: Mindestens zwei weitere Aussagen für die Täuschfelder nötig (taeuschAussagen, geliefert: ${taeusch.length}).`])
  // 21.12.2026: Täuschfelder und mehrere Ausgänge mit Prüfzahl statt beschrifteter Sackgassen (Probelauf: Weg war ablesbar)
  const v = labyrinthVerdrahten(
    aussagen.map((a) => ({ aussage: a.text, richtig: a.wahr ? 'wahr' : 'falsch' })),
    taeusch,
    rng
  )
  if (!v) return leer([`${marke}: Das Labyrinth ließ sich nicht eindeutig bauen – bitte andere Aussagen.`])
  const stationen = v.stationen
  const code = v.code
  const feldSt = stationen.map((x) => x.feld)
  const mitFeldern = stationen
  const material: EscapeMaterial = {
    art: 'labyrinth',
    stationen,
    taeusch: v.taeusch,
    ausgaenge: v.ausgaenge,
    pruefzahl: v.pruefzahl,
    tueren: { wahr: wahrWort, falsch: falschWort },
    ...(en ? { en: true } : {})
  }
  const lesetext: TextBlock = {
    id: newId(),
    type: 'text',
    title: fach === 'geschichte' ? 'Quelle' : en ? 'Text' : 'Lesetext',
    body: text,
    lineNumbers: true,
    source: kopf.zeile,
    glossary: [],
    ...(fach === 'englisch' ? { language: 'target' as const } : {})
  }
  const belege = aussagen.map((a, i) => `${i + 1}. ${a.wahr ? wahrWort : falschWort}: „${a.beleg}"`).join('\n')
  return {
    bloecke: [
      lesetext,
      aufgabe(
        `${t.a(feldSt[0], `„${wahrWort}"`, `„${falschWort}"`)}\n\n${ausgangRegel(v.pruefzahl, en)}`,
        {
          ...emptyAnswer('gapText'),
          gapText: stationen.map((st, i) => `${i + 1}. ${t.tuer}: [[${st.richtig === 'wahr' ? st.wahr : st.falsch}]]`).join('   ')
        },
        belege,
        'prüfe'
      )
    ],
    material,
    code: code.join(''),
    herleitung: `${mitFeldern.map((st, i) => `Feld ${st.feld}: ${st.richtig === 'wahr' ? wahrWort : falschWort} → ${code[i]}`).join(' · ')} · Prüfzahl ${
      v.pruefzahl
    }`,
    schritte: t.schritte(feldSt[0]),
    probleme
  }
}

/** Jahreszahl aus der Antwort („1525", „-44", „44 v. Chr.") */
export function jahrAus(t: string): number | null {
  const m = /(-?\d{1,4})\s*(v\.?\s*Chr\.?)?/.exec(t)
  if (!m) return null
  const j = Number(m[1])
  return m[2] && j > 0 ? -j : j
}

/** Zeitstrahl: Ereignisse chronologisch ordnen, Ziffern in dieser Reihenfolge = Code */
export function baueZeitstrahl(r: FachRaetselAntwort, nr: number, rng: Rng, stufe: EscapeStufe = 2): Gebaut {
  const marke = `Rätsel ${nr} (Zeitstrahl)`
  const ereignisse = (r.ereignisse ?? []).map((e) => ({ text: s(e.text), jahr: jahrAus(s(e.jahr)), spur: s(e.spur) }))
  const probleme: string[] = []
  if (ereignisse.length < 4 || ereignisse.length > 8) probleme.push(`${marke}: 4 bis 8 Ereignisse nötig (geliefert: ${ereignisse.length}).`)
  const ohne = ereignisse.filter((e) => e.jahr === null || !e.text)
  if (ohne.length) probleme.push(`${marke}: Ereignisse ohne gültige Jahreszahl oder Text.`)
  const jahre = ereignisse.map((e) => e.jahr)
  if (new Set(jahre).size < jahre.length) probleme.push(`${marke}: Zwei Ereignisse haben dasselbe Jahr – die Reihenfolge wäre nicht eindeutig.`)
  const verraten = ereignisse.filter((e) => e.jahr !== null && new RegExp(`(^|\\D)${Math.abs(e.jahr)}(\\D|$)`).test(e.text))
  if (verraten.length) probleme.push(`${marke}: Der Ereignistext nennt seine Jahreszahl („${verraten[0].text}") – dann gibt es nichts zu ordnen.`)
  if (probleme.length) return leer(probleme)
  const sortiert = [...ereignisse].sort((a, b) => a.jahr! - b.jahr!)
  // Ab Stufe 3 (starke Ablenker, 21.12.2026): weit auseinanderliegende bekannte Ereignisse ordnet man ohne Nachdenken
  if (stufe >= 3 && !sortiert.some((e, i) => i > 0 && e.jahr! - sortiert[i - 1].jahr! <= 3))
    return leer([`${marke}: Ab Stufe 3 liegen mindestens zwei Ereignisse höchstens drei Jahre auseinander – sonst ist die Reihenfolge zu leicht zu erraten.`])
  // Ab Stufe 4: Spur zum Jahr auf jeder Karte. Seit 22.12.2026 mit ANKER (ein Jahr steht offen auf der Karte) und
  // geprüfter Kette: jede Spur nennt den richtigen Abstand zu einem Ereignis der Liste, alle hängen am Anker
  // (Probe-Raum Jg. 9: zwei getrennte Ketten ohne festes Jahr – „Erschließt das Jahr" war ohne Vorwissen unmöglich).
  const mitSpur = stufe >= 4
  const jahrText = (j: number): string => (j < 0 ? `${-j} v. Chr.` : String(j))
  const anker = new Set<(typeof ereignisse)[number]>()
  if (mitSpur) {
    const roh = r.ereignisse ?? []
    const fundstelle = (t: string): boolean => /steht in|nachles|fundstelle|(?<![\p{L}])(VT|M|Q|D)\s?\d/iu.test(t)
    ereignisse.forEach((e, i) => {
      if (s(roh[i]?.anker) === 'ja' || (!s(roh[i]?.spurVon) && fundstelle(e.spur))) anker.add(e)
    })
    if (!anker.size)
      return leer([`${marke}: Ab Stufe 4 braucht die Kette einen Anker – ein Ereignis, dessen Jahr auf der Karte steht (anker „ja") oder nachzulesen ist.`])
    if (anker.size > Math.max(1, Math.floor(ereignisse.length / 3)))
      return leer([`${marke}: Zu viele Anker (${anker.size}) – dann muss man kaum noch etwas erschließen.`])
    const ohneSpur = ereignisse.filter((e) => !anker.has(e) && !e.spur)
    if (ohneSpur.length) return leer([`${marke}: Ab Stufe 4 braucht jedes Ereignis eine Spur zum Jahr (fehlt bei „${ohneSpur[0].text}").`])
    const jahrInSpur = ereignisse.find((e) => ereignisse.some((x) => new RegExp(`(^|\\D)${Math.abs(x.jahr!)}(\\D|$)`).test(e.spur)))
    if (jahrInSpur) return leer([`${marke}: Die Spur „${jahrInSpur.spur}" nennt eine Jahreszahl – sie soll zum Jahr hinführen, nicht es verraten.`])
    const von = ereignisse.map((_, i) => Number(s(roh[i]?.spurVon).replace(/\D/g, '')) - 1)
    for (const [i, e] of ereignisse.entries()) {
      if (anker.has(e)) continue
      const v = von[i]
      if (!(v >= 0 && v < ereignisse.length) || v === i)
        return leer([`${marke}: Die Spur „${e.spur}" zeigt auf kein anderes Ereignis der Liste (spurVon „${s(roh[i]?.spurVon)}").`])
      const abstand = Math.abs(e.jahr! - ereignisse[v].jahr!)
      const nennt =
        zahlenImText(e.spur).includes(abstand) || (abstand === 1 && /folgejahr|vorjahr|folgenden jahr|jahr (danach|darauf|davor|zuvor|nach|vor)/i.test(e.spur))
      if (!nennt)
        return leer([
          `${marke}: Die Spur „${e.spur}" passt nicht – zwischen „${e.text}" (${jahrText(e.jahr!)}) und „${ereignisse[v].text}" (${jahrText(
            ereignisse[v].jahr!
          )}) liegen ${abstand} Jahre.`
        ])
      const spaeter = e.jahr! > ereignisse[v].jahr!
      const richtung = spaeter
        ? /(?<![\p{L}])(nach|später|danach|darauf|folgt|folgte|folgend\p{L}*)(?![\p{L}])/iu
        : /(?<![\p{L}])(vor|früher|davor|zuvor|vorher)(?![\p{L}])/iu
      if (!richtung.test(e.spur))
        return leer([`${marke}: Die Spur „${e.spur}" nennt die falsche Richtung – das Ereignis liegt ${spaeter ? 'danach' : 'davor'}.`])
    }
    const erreicht = new Set(ereignisse.map((e, i) => (anker.has(e) ? i : -1)).filter((i) => i >= 0))
    for (let runde = 0; runde < ereignisse.length; runde++) ereignisse.forEach((_, i) => erreicht.has(von[i]) && erreicht.add(i))
    if (erreicht.size < ereignisse.length)
      return leer([
        `${marke}: Nicht alle Ereignisse hängen über ihre Spuren am Anker (${ereignisse
          .filter((_, i) => !erreicht.has(i))
          .map((e) => `„${e.text}"`)
          .join(', ')}) – ohne Vorwissen ließe sich ihr Jahr nicht erschließen.`
      ])
  }
  // Zahlencode statt Lösungswort (21.12.2026); verschiedene Ziffern, damit kein Vertauschen unbemerkt bleibt (22.12.2026)
  const wort = zifferncode(sortiert.length, rng, true)
  const items = sortiert.map(
    (e, i) =>
      `**${wort[i]}**  ${e.text}${
        !mitSpur ? '' : anker.has(e) ? (e.spur ? ` – *Spur:* ${e.spur}` : ` – *Jahr:* ${jahrText(e.jahr!)}`) : ` – *Spur:* ${e.spur}`
      }`
  )
  const anzeige = shuffle(
    items.map((_, i) => i),
    rng
  )
  if (anzeige.every((x, i) => x === i)) anzeige.reverse()
  return {
    bloecke: [
      aufgabe(
        mitSpur
          ? 'Erschließt zu jedem Ereignis das Jahr – folgt dazu seiner Spur (nachlesen oder rechnen). Ordnet die Ereignisse dann zeitlich, das früheste zuerst, und tragt die Reihenfolge (1, 2, 3 …) in die Kästchen ein.'
          : 'Ordnet die Ereignisse zeitlich – das früheste zuerst. Tragt die Reihenfolge (1, 2, 3 …) in die Kästchen ein.',
        { ...emptyAnswer('ordering'), items, displayOrder: anzeige },
        sortiert.map((e, i) => `${i + 1}. ${wort[i]}: ${e.text} (${jahrText(e.jahr!)})`).join('\n'),
        'ordne'
      )
    ],
    code: wort.join(''),
    herleitung: sortiert.map((e, i) => `${wort[i]} = ${jahrText(e.jahr!)}`).join(' < '),
    // Die Jahre bekommt man nur über die Spuren heraus – ohne Spuren zählt allein der Code (Bezugsprüfung 22.12.2026)
    ergebnisse: mitSpur ? [wort.join(''), ...sortiert.map((e) => jahrText(e.jahr!))] : [wort.join('')],
    schritte: [
      'Lest alle Ereigniskarten. Überlegt, was ihr über die Zeit wisst: Was musste vorher geschehen, was folgte daraus?',
      'Ordnet die Ereignisse vom frühesten zum spätesten.',
      'Lest die Ziffern in dieser Reihenfolge: Sie ergeben euren Code.'
    ],
    probleme
  }
}

/** Jahreszahlen eines Rätsels (für die zweite KI-Prüfung) */
export function jahresAngaben(r: FachRaetselAntwort): { text: string; jahr: string }[] {
  const neu = geschichteJahresAngaben(r)
  if (neu.length) return neu
  if (s(r.form) === 'zeitstrahl') return (r.ereignisse ?? []).map((e) => ({ text: s(e.text), jahr: s(e.jahr) }))
  // Verteilte Quellen: die gesuchte Jahreszahl (Antwort auf die Frage) wird mitgeprüft
  if (s(r.form) === 'verteilt' && s(r.frage) && s(r.rechnung)) {
    const wert = rechne(s(r.rechnung))
    if (wert !== null && Number.isInteger(wert)) return [{ text: `${s(r.frage)} (Infokarten: ${(r.infokarten ?? []).map(s).join(' | ')})`, jahr: String(wert) }]
  }
  return []
}

/**
 * Verteilte Quellen in Geschichte (Praxislauf 18.12.2026: die KI baute „Archivprüfzahlen" aus Artikelnummern und
 * Summen von Zeitabständen): Antwort ist eine Jahreszahl, die auf keiner Karte steht, aus höchstens einem Rechenschritt.
 */
export function verteiltGeschichte(g: Gebaut, r: FachRaetselAntwort, nr: number, stufe: EscapeStufe = 2, bezugWerte: number[] = []): Gebaut {
  const marke = `Rätsel ${nr} (Verteilte Quellen)`
  const rechnung = s(r.rechnung)
  const wert = rechne(rechnung)
  const probleme = [...g.probleme]
  const karten = (r.infokarten ?? []).map(s).filter(Boolean)
  const schritte = (rechnung.replace(/^\s*-/, '').match(/[+\-−–·*:/]/g) ?? []).length
  // Ab Stufe 3 zwei verknüpfte Schritte über verschiedene Karten (Probe-Räume 22.12.2026: „1922 + 1" war in Sekunden gelöst)
  const zwei = stufe >= 3
  if (schritte > (zwei ? 2 : 1))
    probleme.push(
      `${marke}: Die Rechnung „${rechnung}" hat ${schritte} Rechenschritte – gesucht ist eine Jahreszahl aus einer Angabe plus/minus ${
        zwei ? 'zwei Abständen' : 'Jahre'
      }.`
    )
  if (zwei && schritte < 2)
    probleme.push(
      `${marke}: Ab Stufe 3 hat die Rechnung zwei Schritte (Jahr ± Abstand ± Abstand, jede Zahl von einer anderen Karte) – „${rechnung}" hat ${schritte}.`
    )
  // Stufe 5 (23.12.2026, abgestimmt): keine Mini-Schritte – „1791 + 1 + 1" war im Probelauf ein Schritt je Ziffer
  const abstaende = (rechnung.match(/\d+/g) ?? []).map(Number).slice(1)
  if (stufe >= 5 && abstaende.some((z) => z < 2))
    probleme.push(
      `${marke}: Auf Stufe 5 ist jeder Abstand der Rechnung mindestens 2 Jahre – „${rechnung}" hat einen Mini-Schritt (± 1), den man ohne Nachdenken rechnet.`
    )
  const trivia = karten.findIndex((k) => /\d{1,2}([.:]\d{2})?\s*Uhr\b|°|\bGrad\b|\bSeite\s*\d|\bNr\.\s*\d|\bZimmer\s*\d/i.test(k))
  if (trivia >= 0)
    probleme.push(
      `${marke}: Karte ${String.fromCharCode(
        65 + trivia
      )} trägt eine Angabe ohne historischen Bezug (Uhrzeit, Temperatur, Seite …) – solche Ablenker erkennt man sofort. Ablenker sind Jahre oder Angaben zu verwandten Ereignissen.`
    )
  const wid = Number(s(r.widerspruchKarte).replace(/\D/g, '')) - 1
  const rechenZahlen = (t: string): number[] => (t.match(/\d+/g) ?? []).map(Number)
  if (zwei && karten.length) {
    const zahlen = rechenZahlen(rechnung).filter((z) => !bezugWerte.includes(z))
    const genutzt = new Set(zahlen.map((z) => karten.findIndex((k, i) => i !== wid && zahlenImText(k).includes(z))).filter((i) => i >= 0))
    if (zahlen.length >= 2 && genutzt.size < 2)
      probleme.push(`${marke}: Die Zahlen der Rechnung stehen alle auf einer Karte – ab Stufe 3 braucht man dafür mindestens zwei Karten.`)
    const ungenutzt = karten.map((_, i) => i).filter((i) => !genutzt.has(i) && i !== wid)
    if (ungenutzt.length > 1)
      probleme.push(
        `${marke}: Die Karten ${ungenutzt
          .map((i) => String.fromCharCode(65 + i))
          .join(', ')} tragen nichts zur Antwort bei – jede Karte soll gebraucht werden (höchstens eine grenzt nur das Ereignis ein).`
      )
  }
  // Widersprüchliche Karten (abgestimmt 22.12.2026, ab Stufe 4): Welche Angabe gilt, entscheidet der Quellenwert
  let widerspruch: { karte: number; jahr: number } | null = null
  if (stufe >= 4) {
    const wr = s(r.widerspruchRechnung)
    const ww = rechne(wr)
    if (!(wid >= 0 && wid < karten.length))
      probleme.push(`${marke}: Ab Stufe 4 widersprechen sich zwei Karten – widerspruchKarte (Nummer der weniger glaubwürdigen Karte) fehlt.`)
    else if (ww === null || !Number.isInteger(ww) || ww === wert || ww < 300 || ww > 2100)
      probleme.push(`${marke}: Die widersprüchliche Karte muss zu einem ANDEREN Jahr führen (widerspruchRechnung „${wr}").`)
    else {
      const neu = rechenZahlen(wr).filter((z) => !rechenZahlen(rechnung).includes(z))
      if (!neu.some((z) => zahlenImText(karten[wid]).includes(z)))
        probleme.push(`${marke}: Karte ${String.fromCharCode(65 + wid)} nennt die abweichende Angabe aus „${wr}" nicht.`)
      else widerspruch = { karte: wid, jahr: ww }
    }
  }
  if (wert !== null && (wert < 300 || wert > 2100))
    probleme.push(`${marke}: Das Ergebnis ${wert} ist keine Jahreszahl – gesucht ist das Jahr eines Ereignisses.`)
  if (!/(in )?welche[mns]? jahr|\bwann\b|(in )?(which|what) year|\bwhen\b/i.test(s(r.frage)))
    probleme.push(`${marke}: Die Frage fragt nicht nach einem Jahr („In welchem Jahr …?").`)
  if (wert !== null && (r.infokarten ?? []).some((k) => new RegExp(`(^|\\D)${wert}(\\D|$)`).test(s(k))))
    probleme.push(`${marke}: Die gesuchte Jahreszahl ${wert} steht schon auf einer Karte – sie soll sich erst aus den Karten ergeben.`)
  if (!widerspruch) return { ...g, probleme }
  const buchstabe = String.fromCharCode(65 + widerspruch.karte)
  const bloecke = g.bloecke.map((b) =>
    b.type === 'task' && b.answer.kind === 'gapText'
      ? {
          ...b,
          instruction: `${b.instruction}\n\n**Achtung:** Zwei Karten widersprechen sich. Entscheidet, welcher Angabe ihr eher traut – wer berichtet, wie nah am Geschehen, mit welcher Absicht?`,
          answer: { ...b.answer, gapText: `${b.answer.gapText}\nWeniger glaubwürdig ist Karte [[${buchstabe}]], weil [[${s(r.widerspruchGrund) || '…'}]]` },
          solution: `${b.solution}\nKarte ${buchstabe} ist weniger glaubwürdig: ${s(r.widerspruchGrund)} (mit ihr käme ${widerspruch.jahr} heraus).`
        }
      : b
  )
  return { ...g, bloecke, herleitung: `${g.herleitung} · Karte ${buchstabe} weniger glaubwürdig (führte zu ${widerspruch.jahr})`, probleme }
}

/** Prüfbericht für Englisch/Geschichte (ohne Rechenregeln der Mathematik) */
export function fachBericht(
  fach: EscapeFach,
  stufe: EscapeStufe,
  zusatz: EscapeBericht['pruefungen'],
  quellen: { kennzeichnung: boolean; text: string }
): EscapeBericht {
  return {
    stufe,
    kompetenzen: [],
    anteilWert: 0,
    abhaengigkeiten: [],
    pruefungen: [
      ...zusatz,
      ...(fach === 'geschichte' ? [{ name: 'Quellen gekennzeichnet', ok: quellen.kennzeichnung, art: 'hart' as const, text: quellen.text }] : []),
      {
        name: `Schwierigkeit ${stufe} von 5: ${schwierigkeitMitSchwerpunkt(stufe, fachStufenName(fach, stufe))}`,
        ok: true,
        art: 'heuristisch' as const,
        text: `${FACH_STUFEN[fach].find((x) => x.wert === stufe)?.prompt ?? ''} Ob die Rätsel diese Denkleistung verlangen, bitte beim Durchsehen prüfen.`
      }
    ]
  }
}
