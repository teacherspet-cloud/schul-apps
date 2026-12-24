import type { InterkulturSetup } from '../didactics/interkulturalitaet'
import type { StrukturGeo } from '@shared/chemie/struktur'
import type { UhrStil } from '@shared/uhrBilder'
import type { ProtokollInhalt, VersuchSetup } from './protokoll'
import type { DesignTemplate, KopfStil } from '@shared/design'
import type { AiProviderId, CefrLevel, TtsSettings } from '@shared/types'
import type { SourceCitation } from '../../../shared/citation'
import type { KopfSprache } from '../../../shared/kopfSprache'
import type { BoardField, BoardFormat } from '../didactics/boardDesign'
import type { ImageFunction } from '../didactics/imageDesign'
import type { Afb, AfbMix } from '../didactics/ageBands'
import type { Stars } from '../didactics/differentiation'
import type { Stufe } from '../didactics/schwierigkeit'
import type { LanguageMode } from '../didactics/language'
import type { CourseLevel } from '../didactics/schoolProfiles'
import type { KnownVocab } from '../../../shared/knownVocab'
import type { SubtitleMode, VideoKind, ViewingDuring, ViewingPhase } from '../didactics/videoTasks'
import type { SourceHeader } from '../didactics/sourceHeader'
import type { ZuhoerenMode } from '../didactics/zuhoeren'
import type { Narration } from '../didactics/narration'
import type { SchaltplanSpec } from '../render/schaltplanSvg'
import type { DeckblattKarte, DeckblattKopf, DeckblattLayout, DeckblattMaskottchen, DeckblattRolle, DeckblattTier } from '../render/deckblatt'

export type { Afb, Stars }

export type SocialForm = 'EA' | 'PA' | 'GA' | 'Plenum' | 'Rollenspiel'

export interface ImageRef {
  dataUrl: string
  source: 'openmoji' | 'own' | 'openverse' | 'pixabay' | 'wikimedia' | 'clipart' | 'ai' | 'material'
  /** Fertig formulierter Nachweis (ältere Blätter haben nur diesen) */
  credit?: string
  /** Einzelangaben der Quelle – daraus entsteht der Nachweis im eingestellten Zitierstil */
  citation?: SourceCitation
  /**
   * Auftrag, aus dem ein KI-Bild entstanden ist.
   * Wird mitgespeichert, damit die Lehrkraft offenlegen kann, wie das Bild zustande kam,
   * und damit sich ein missratenes Bild gezielt neu erzeugen lässt.
   */
  aiPrompt?: string
  /**
   * Kennung desselben Motivs über Programme hinweg.
   *
   * Taucht ein Bild auf dem Arbeitsblatt UND in der zugehörigen Abfrage auf, wirkt es als
   * Abrufhilfe – selbst ein rein schmückendes Bild kehrt seine Wirkung dann ins Positive
   * (Schneider, Nebel, Beege & Rey 2020, vier Experimente). Die Kennung erlaubt der
   * Klassenarbeit, das Bild eines Arbeitsblatts zum selben Thema wiederzuverwenden.
   */
  reuseId?: string
}

/**
 * Beschriftung, die direkt an einem Element im Bild sitzt.
 *
 * Der stärkste belegte Hebel der Bildgestaltung auf Papier: Beschriftung am Element statt
 * eines Textabsatzes darunter brachte d = 0,80 im Transfer, gegenüber einer Legende darunter
 * noch d = 0,35 (Johnson & Mayer 2012). Die Gegenform – Ziffern im Bild, deren Bedeutung in
 * einer Liste darunter steht – war für Studierende das am schwersten verständliche Format
 * (Kottmeyer, Van Meter & Cameron 2020).
 *
 * Das Schild ist deckend hinterlegt und über eine Linie mit dem Bildpunkt verbunden: Text
 * unmittelbar auf einem Bild ist schlecht lesbar (DBSV, leserlich.info).
 */
export interface ImageLabel {
  id: string
  /** Was an dieser Stelle steht */
  text: string
  /** Bildpunkt, auf den die Linie zeigt – in Prozent der Bildbreite bzw. -höhe */
  x: number
  y: number
  /** Seite, auf der das Schild neben dem Bildpunkt sitzt */
  side?: 'left' | 'right'
  /** true = auf dem Schülerblatt eine leere Linie, im Lösungsteil der Text */
  blank?: boolean
  /**
   * Rechtwinkliger Leitweg vom Punkt bis in einen freien Streifen (Prozent), erster Eintrag =
   * der Punkt selbst. Von der App berechnet (gezeichnete Schaltpläne), nie von der KI geschätzt.
   * Wird der Punkt verschoben, gilt der Weg nicht mehr und die Linie läuft wieder waagerecht.
   */
  route?: { x: number; y: number }[]
  /**
   * Beschriftung steht IM Bild direkt am Bauteil (gezeichnete Schaltpläne, seit 30.09.2026 2. Fassung):
   * Das Schild sitzt über, unter, links bzw. rechts vom Punkt – ohne Linie und ohne Randspalte.
   * Der Platz dafür ist in der Zeichnung reserviert.
   */
  inline?: 'oben' | 'unten' | 'links' | 'rechts'
  /**
   * Von Hand gesetzte Lage des Schildes (Prozent des Bildes, 30.09.2026): In der Randspalte zählt
   * nur `y` (Schildmitte), am Bauteil (`inline`) ist es der Punkt, an dem das Schild ansetzt.
   * Gesetzt, wird es von keiner automatischen Setzung mehr verschoben.
   */
  schild?: { x: number; y: number }
  /** Automatische Lage des Punktes vor dem ersten Verschieben – für „Automatische Lage" */
  ursprung?: { x: number; y: number }
}

/** Hoch- oder Querformat einer Seite (06.10.2026) */
export type SeitenFormat = 'hoch' | 'quer'

interface BaseBlock {
  id: string
  /**
   * „Eigener Baustein mit KI …" (14.12.2026): Wunsch und Gruppe der Bausteine, die zusammen entstanden sind – für
   * „Als Vorlage speichern …" am Baustein (die Vorlage nimmt alle Bausteine der Gruppe und den Wunsch mit).
   */
  kiWunsch?: { gruppe: string; wunsch: string }
  /**
   * Feste Materialnummer (05.10.2026, Unterrichtsreihe): Blendet ein Schritt Materialien aus, behalten
   * die übrigen ihre Nummer aus dem Original – Aufgabentexte verweisen auf sie.
   */
  festeNummer?: string
  /**
   * Kennung eines MATERIALS für Verweise (27.09.2026): Die KI wählt sie selbst („zeitleiste",
   * „karte", der eingesetzte Ausgangstext heißt „quelle"); fehlt sie, gilt die Kennung des
   * Bausteins. GESPEICHERT wird in Aufgaben „M{zeitleiste}"; die Nummer (M1, M2 …) vergibt die
   * App beim DARSTELLEN nach der aktuellen Reihenfolge (render/SheetPages.tsx `zurAnzeige`,
   * didactics/integrity.ts). Verschiebt die Lehrkraft ein Material, wandern die Nummern in den
   * Aufgaben mit; tippt sie „M3", wird beim Speichern die Kennung daraus.
   *
   * Anlass: Auf dem Blatt „Julikrise 1914" verwies Aufgabe 2 auf „die Rede M2" und Aufgabe 1
   * auf „die Zeitleiste M1" – auf dem Blatt war die Rede M1 und die Zeitleiste M3. Die KI
   * hatte nach ihrer eigenen Zählung nummeriert, die App setzte den Ausgangstext an eine
   * andere Stelle und zählte den Einstiegstext mit. Mit Kennungen kann sich keine Zählung
   * mehr verschieben.
   */
  ref?: string
  /**
   * Nur im Lösungsteil (27.09.2026): Erwartungshorizont, Musterlösung, Bewertungshinweise –
   * Bausteine für die Lehrkraft, die auf dem Schülerblatt nichts verloren haben. Sie fehlen in
   * Anzeige, Druck und Word des Schülerblatts und zählen nicht als Material; im Editor stehen
   * sie mit Vermerk (didactics/loesungsteil.ts). Von der KI-Umwandlung gesetzt, von Hand umschaltbar.
   */
  nurLoesung?: boolean
  /**
   * Dieser Baustein beginnt auf einer NEUEN Seite.
   *
   * Gesetzt bei Uebungsklausuren fuer den ersten Materialbaustein: Die Aufgabenstellungen
   * stehen dann vorn auf einer eigenen Seite, das Material auf den folgenden.
   */
  pageBreakBefore?: boolean
  /**
   * SEITENFORMAT ab diesem Baustein (06.10.2026, abgestimmt mit der Lehrkraft): Von hier bis zum nächsten Baustein
   * mit eigenem Format stehen die Seiten hoch bzw. quer; was überläuft, bleibt im Format. Der Wechsel beginnt eine
   * neue Seite. Verankert am Inhalt, nicht an der Seitennummer – beim Verschieben wandert das Format mit.
   */
  seitenFormat?: SeitenFormat
  /** Format von der Lehrkraft gewählt – die automatische Prüfung (seitenformat.ts) lässt es stehen */
  seitenFormatFest?: boolean
  /** Niveau bei „ein Blatt mit ★-Aufgaben" (leer = für alle) */
  stars?: Stars
  /** Hinweise aus Prüfungen, nur im Editor sichtbar */
  warnings?: string[]
  /** Frühere und spätere Entwürfe dieses Bausteins (KI-Überarbeitungen); nur dieser Baustein wechselt */
  versions?: Omit<WsBlock, 'versions' | 'versionIndex'>[]
  /** Angezeigter Entwurf (Index in versions) */
  versionIndex?: number
  /**
   * FREI auf der Seite platziert – der Baustein wurde mit der Hand dorthin gezogen.
   *
   * Er verlässt damit den automatischen Satz: Er schiebt nichts mehr weiter, wandert bei
   * einem Seitenumbruch nicht mit und kann anderen Inhalt überdecken. Genau das ist der
   * Sinn („frei"), aber es ist auch der Preis – deshalb gilt es immer nur für den EINEN
   * gezogenen Baustein. Alles übrige bricht weiter von selbst um, und die Prüfungen
   * (Zeilenlänge, Aufgaben je Seite, Anforderungsbereiche) bleiben in Kraft.
   *
   * `page` ist die Seitennummer ab 1, `x`/`y`/`width` sind Prozent der Inhaltsfläche –
   * so bleibt die Lage erhalten, wenn sich Schriftgröße oder Seitenränder ändern.
   */
  free?: { page: number; x: number; y: number; width: number }
  /**
   * Angeheftetes Maskottchen (26.09.2026): Pose, wahlweise Sprechblase und Seite. Die Figur
   * sitzt an der Ecke des Bausteins und nimmt keinen Platz im Satz ein; Bilder kommen aus dem
   * Maskottchen-Speicher (Kennung, sonst die Standardfigur).
   */
  illustration?: { maskottchenId?: string; pose: string; bubble?: string; side?: 'left' | 'right' }
}

/** Eigener Baustein „Illustration" – frei platzierbar, mit Breite und Sprechblase (26.09.2026). */
export interface IllustrationBlock extends BaseBlock {
  type: 'illustration'
  maskottchenId?: string
  pose: string
  bubble: string
  widthPercent: number
  /** Auf welcher Seite die Figur steht (die Sprechblase auf der anderen) */
  side?: 'left' | 'right'
}

export interface LearningGoalsBlock extends BaseBlock {
  type: 'learningGoals'
  title: string
  goals: string[]
}

export type InfoVariant = 'merke' | 'definition' | 'beispiel' | 'wissen' | 'regel'

export interface InfoBoxBlock extends BaseBlock {
  type: 'infoBox'
  variant: InfoVariant
  title: string
  body: string
  /**
   * Zwei Spalten (01.10.2026, Operatorenliste der Klausur): aufeinanderfolgende Listenpunkte
   * („- …") stehen paarweise nebeneinander, jedes Paar ist eine Umbruchstelle; Absätze ohne
   * Listenpunkt (Quelle) über die ganze Breite.
   */
  spalten?: 2
  /**
   * Deutlich abgesetzt von den Bausteinen davor und danach (01.10.2026, Operatorenliste der
   * Klausur): Sie stand sonst so dicht an den Aufgaben, als gehöre sie zu einer davon.
   */
  abgesetzt?: boolean
}

export interface TextBlock extends BaseBlock {
  type: 'text'
  title: string
  /** Absätze durch Leerzeile getrennt; Textformat mit Formeln */
  body: string
  lineNumbers: boolean
  source: string
  glossary: { term: string; explanation: string }[]
  /**
   * Fremdsprachen: Sprache des Textes. 'de' kennzeichnet den deutschen Ausgangstext
   * einer Sprachmittlungsaufgabe, sonst steht der Text in der Zielsprache.
   */
  language?: 'de' | 'target'
  /**
   * Geschichte/Politik: Materialkopf einer QUELLE (Verfasser, Datum, Textsorte, Fundstelle).
   *
   * Die EPA Geschichte verlangt diese Angaben ausdrücklich – ohne sie lässt sich die
   * Standortgebundenheit nicht beurteilen, und genau darum geht es bei der Quellenanalyse.
   * Eine Darstellung (Sach- oder Verfassertext) hat keinen Materialkopf.
   */
  sourceHeader?: SourceHeader
  /**
   * Geschichte/Politik: Der Text ist eine ERZAEHLUNG (erzaehlende Darstellung), keine Quelle.
   *
   * Traegt die Erzaehlperspektive und ob die erzaehlende Figur erfunden ist. Daran haengt
   * der Hinweis ueber dem Text - eine Ich-Erzaehlung suggeriert Authentizitaet, und wer sie
   * fuer eine Quelle haelt, lernt beim Analysieren das Falsche.
   */
  narration?: Narration
  /**
   * Einleitungssatz über dem Text (01.10.2026), kursiv zwischen „M1 Titel" und dem Wortlaut:
   * Verfasser mit Funktion, Entstehungszeit, Anlass und Medium, Thema – in der Sprache des
   * Materials, mit Doppelpunkt am Ende („Am 10.03.2025 erklärt die LMU-Anglistin Claudia Olk im
   * Magazin EINSICHTEN, warum Shakespeare aktuell bleibt:"). Nicht Teil des Zitats.
   */
  intro?: string
  /** Fundstellen der für die Einleitung recherchierten Angaben – nur für die Lehrkraft */
  introFundstellen?: { angabe: string; url: string }[]
  /** Zuschnitt aus einem längeren Original (Internetadresse) – Grundlage für „kürzer/länger/anderer Ausschnitt" */
  zuschnitt?: TextZuschnitt
  /**
   * Fußnoten aus dem Textauswahl-Menü (01.10.2026). Im Text steht die Marke `[^kennung]`; die
   * Ziffer vergibt die App je Material in der Reihenfolge im Text – gemeinsam mit den Worthilfen
   * (didactics/anmerkungen.ts). Eine Fußnote, deren Marke fehlt, erscheint nicht.
   */
  fussnoten?: Fussnote[]
  /**
   * Die andere Fassung des Textes (Textauswahl „Einfacher formulieren"): Beim ersten Vereinfachen
   * wird das Original hier abgelegt; der Umschalter am Material tauscht beide Fassungen.
   */
  andereFassung?: { art: 'original' | 'vereinfacht'; body: string; source: string }
}

/** Eine Fußnote zu einer Stelle im Materialtext */
export interface Fussnote {
  id: string
  /** Stichwort vor der Erklärung (Grundform, z. B. „to preserve") */
  wort: string
  /** Erklärung (z. B. „to keep sth. as it is") */
  text: string
  /** Sprache der Erklärung (de oder die Zielsprache) */
  sprache?: string
  /** Kleine Erklärgrafik (KI-Bild, gekennzeichnet) */
  bild?: ImageRef
}

/**
 * Wie ein Materialtext aus einem längeren Original entstand (01.10.2026).
 *
 * Gespeichert, damit der Zauberstab („kürzer", „länger", „anderer Ausschnitt") den Ausschnitt
 * aus dem ORIGINAL neu wählt, statt den Text umzuschreiben – das Original darf nur gekürzt
 * werden (§ 62 UrhG, generation/kuerzung.ts).
 */
export interface TextZuschnitt {
  /** der bereinigte Volltext des Originals (Seitenbeiwerk entfernt) */
  original: string
  url: string
  /** Zielbereich in Wörtern und woher er stammt */
  zielMin: number
  zielMax: number
  zielGrund: string
  /** Thema bzw. Leitgedanke, an dem der Ausschnitt ausgerichtet ist (roter Faden) */
  thema: string
  leitgedanke?: string
  /** Teil bzw. Aufgabe, für die der Text gebraucht wird (z. B. „Sprachmittlung") */
  teil?: string
  /** Sprache des Textes (zweibuchstabig) */
  sprache: string
  /** Zielsprache der Lernenden – für Worthilfen */
  zielsprache?: string
  fach?: string
  jahrgang?: number
  /** Quellenangabe ohne Kürzungshinweis – der Hinweis wird je Ausschnitt neu gesetzt */
  quellenangabe: string
}

/** Einzelbild einer Bildreihe (z. B. vier Tiere, Instrumente, Vulkantypen) */
export interface ImageItem {
  id: string
  caption: string
  description: string
  search?: string
  image?: ImageRef
}

/**
 * Rolle eines Bildes:
 * material = Arbeitsmaterial, mit dem gearbeitet wird (Schema, Karte, Quelle, Diagramm)
 * illustration = Verständnisbild neben dem Text
 * motivation = kleines Bild am Einstieg
 */
export type ImageRole = 'material' | 'illustration' | 'motivation'

export interface ImageBlock extends BaseBlock {
  type: 'image'
  role?: ImageRole
  /**
   * Was das Bild für das Lernen leistet (ordnend, abbildend, schmückend).
   * Anders als `role`, die über Platz und Größe entscheidet: Nur zur Funktion gibt es
   * gemessene Effektstärken. Siehe didactics/imageDesign.ts.
   */
  fn?: ImageFunction
  image?: ImageRef
  /** Beschriftungen, die direkt an Elementen im Bild sitzen */
  labels?: ImageLabel[]
  /**
   * Von der App gezeichneter Schaltplan (render/schaltplanSvg.ts): die Daten, aus denen Bild und
   * Beschriftungsanker entstanden sind – damit lässt sich prüfen, ob jeder Punkt an einem Bauteil sitzt.
   */
  schaltplan?: SchaltplanSpec
  /** Bildbeschreibung (Alternativtext und Suchgrundlage) */
  description: string
  caption: string
  widthPercent: number
  /** Suchwörter für Wikimedia Commons / Cliparts */
  search?: string
  /** Originalquelle (historisches Bild, Kunstwerk): nur das genannte Werk selbst, nie ein KI-Bild */
  original?: boolean
  /** Bildreihe: mehrere Einzelbilder nebeneinander (ersetzt dann das Einzelbild) */
  items?: ImageItem[]
  /** Das Bild wurde automatisch gewählt/erzeugt – im Editor als Hinweis sichtbar */
  autoPicked?: boolean
  /**
   * Seitliche Anordnung: Dieser Baustein steht links bzw. rechts, der FOLGENDE Baustein
   * (Aufgabe, Text, Merkkasten) fließt daneben. Reicht dessen Inhalt tiefer als das Bild
   * bzw. die Tabelle, läuft er darunter in voller Blattbreite weiter – so bleibt rechts
   * kein Streifen ungenutzt und die Schreiblinien bleiben gut beschreibbar.
   *
   * 'none' = ausdrücklich untereinander. Fehlt der Wert, entscheidet bei Bildern die Rolle.
   */
  side?: 'left' | 'right' | 'none'
}

export type AnswerKind =
  | 'lines'
  | 'grid'
  | 'space'
  | 'none'
  | 'gapText'
  | 'matching'
  | 'multipleChoice'
  | 'trueFalse'
  | 'ordering'
  | 'tableFill'
  | 'labels'
  | 'diagram'

/**
 * Diagramm-Antwortform (26.09.2026): eine Zeichenfläche mit Achsen als Antwortbereich einer
 * Aufgabe – Koordinatensystem, Millimeterpapier, Klimadiagramm, Schrägbild (x/y/z),
 * Spannungskurve (Kategorien auf der x-Achse) und Zeitleiste. Die KI leitet Achsen, Bereich
 * und Schrittweite aus der Aufgabe ab; die Lehrkraft ändert sie im Baustein.
 */
export type DiagramKind = 'koordinaten' | 'mm' | 'klima' | 'schraegbild' | 'spannung' | 'zeitleiste'

export type TimelineUnit = 'day' | 'month' | 'year'

export interface TimelineEvent {
  /** Datum: „1914-07-28", „1914-07" oder „1914" (v. Chr. negativ: „-500") */
  date: string
  text: string
  /** Strang (0-basiert) bei mehreren Strängen */
  strand?: number
  /** Stufe der y-Achse (0 = unterste), wenn Stufen vorgegeben sind */
  level?: number
  /** Nur beim Zeichnen: Eintrag der Musterlösung (rot) */
  loesung?: boolean
}

/** Abschnitt einer Zeitleiste mit eigener Skala – zwischen den Abschnitten ein Bruchzeichen */
export interface TimelineSection {
  from: string
  to: string
  unit: TimelineUnit
  step: number
}

export interface TimelineSpec {
  unit: TimelineUnit
  from: string
  to: string
  /** Marke alle `step` Einheiten */
  step: number
  /** Abschnitte mit eigener Skala (lange Zeiträume); leer = eine durchgehende Skala */
  sections: TimelineSection[]
  /** Beschriftung der y-Achse (z. B. „Eskalation"); leer = keine y-Achse */
  yLabel: string
  /** Stufen der y-Achse von unten nach oben (z. B. Drohung, Ultimatum, Mobilmachung, Krieg) */
  yLevels: string[]
  /** Parallele Stränge an derselben Zeitachse (z. B. „Österreich-Ungarn", „Deutsches Reich") */
  strands: string[]
  /** Vorgegebene Ereignisse (stehen auf dem Schülerblatt); leer = Lernende tragen selbst ein */
  events: TimelineEvent[]
}

export interface DiagramSpec {
  kind: DiagramKind
  heightMm: number
  /** Achsen für koordinaten/mm/klima/spannung/schraegbild (x = x₂ rechts, y = x₃ oben) */
  axes: GridAxes
  /** Schrägbild: die Tiefenachse (x₁, nach vorn) */
  z: { label: string; min: number; max: number; step: number }
  /** Spannungskurve: Beschriftungen der x-Achse (Handlungsschritte, Kapitel …) */
  xCategories: string[]
  /** Spannungskurve: Stufen der y-Achse von unten nach oben; leer = Zahlen nach `axes` */
  yLevels: string[]
  timeline: TimelineSpec
  /**
   * MUSTERLÖSUNG der Zeichenfläche (01.12.2026, Befund Gradnetz-Blatt „Titanic": im Lösungsblatt stand nur Text,
   * Kreuz, Kreis und Achsenwerte fehlten in der Fläche). Die KI liefert beim Erzeugen, WAS eingetragen wird – in
   * Achsenwerten, nicht in Millimetern –, und die App zeichnet es selbst rot in dieselbe Fläche (diagramSvg.ts).
   * Nur im Lösungsblatt sichtbar; fehlt es, bleibt die Fläche leer wie bisher.
   */
  loesung?: DiagramSolution
}

/** Markierung eines eingetragenen Punkts */
export type DiagramZeichen = 'punkt' | 'kreuz' | 'kreis'

/** Ein Punkt in Achsenwerten (spannung: x/y = Nummer von Schritt/Stufe ab 0; schraegbild: z = Tiefe x₁) */
export interface DiagramPunkt {
  x: number
  y: number
  z?: number
}

export interface DiagramSolution {
  /** Eingetragene Punkte (Wertepaare, Orte, Messwerte) mit Zeichen und kurzer Beschriftung */
  punkte: (DiagramPunkt & { zeichen: DiagramZeichen; text: string })[]
  /** Graphen, Kurven, Verbindungen, Kanten (Schrägbild) – Punkte in Achsenwerten, `glatt` = gekrümmte Kurve */
  linien: { punkte: DiagramPunkt[]; text: string; glatt: boolean }[]
  /** Säulen: Klimadiagramm-Niederschlag (x = Monat 1–12, y = mm) oder Säulen über x (y = Höhe) */
  saeulen: { x: number; y: number }[]
  /** Achsenwerte, die die Lernenden selbst an die Achsen schreiben (bei Flächen ohne vorgegebene Zahlen) */
  achsenWerte: { achse: 'x' | 'y'; wert: number; text: string }[]
  /** Zeitleiste: Ereignisse, die die Lernenden eintragen */
  ereignisse: TimelineEvent[]
}

/**
 * MUSTERKONSTRUKTION (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren": zu „Zeichne ein Dreieck mit a = 6 cm …"
 * stand im Lösungsblatt nur Text, die Zeichenfläche blieb leer). Geometrie in ZENTIMETERN, y nach oben; die App
 * zeichnet sie maßstabsgetreu (1 cm = 10 mm auf dem Blatt, nur wenn sie nicht passt verkleinert) rot in die Fläche
 * (render/konstruktionSvg.ts). Die KI liefert nur Punkte und Beziehungen – Längen und Bögen rechnet die App.
 */
export interface Konstruktion {
  /** Benannte Punkte (A, B, C, M …) in cm */
  punkte: { name: string; x: number; y: number }[]
  /** Strecken zwischen zwei Punkten; `text` z. B. „c = 4 cm" (leer = keine Beschriftung) */
  strecken: { von: string; bis: string; text: string }[]
  /**
   * Kreise und Zirkelbögen um einen Punkt; Radius in cm. `durch` = Name eines Punkts: nur ein Bogen um diesen Punkt
   * herum (wie beim Konstruieren); leer = ganzer Kreis.
   */
  kreise: { mitte: string; radius: number; durch: string; text: string }[]
  /** Winkel am Scheitel zwischen zwei Schenkeln (Punktnamen); `text` z. B. „α = 50°" */
  winkel: { scheitel: string; von: string; bis: string; text: string }[]
}

export interface Answer {
  kind: AnswerKind
  /** lines/labels: Anzahl; grid: Kästchenzeilen */
  count: number
  /** space: Höhe in mm */
  heightMm: number
  /** gapText: Text mit [[Lösung]]-Markierungen */
  gapText: string
  /** matching */
  left: string[]
  right: string[]
  /** matching: Index in right je Eintrag in left */
  pairs: number[]
  /** multipleChoice */
  options: string[]
  correct: number[]
  /** trueFalse */
  /** trueFalse; `stufe` = Schwierigkeitsstufe dieser Aussage (29.09.2026, nur für die Lehrkraft) */
  statements: { text: string; isTrue: boolean; stufe?: 1 | 2 | 3 | 4 | 5 }[]
  /** ordering: Elemente in richtiger Reihenfolge; displayOrder = Anzeige-Reihenfolge (Indizes) */
  items: string[]
  displayOrder: number[]
  /** tableFill: Kopfzeile, Vorgaben (leere Zelle = ausfüllen) und Lösungen */
  headers: string[]
  rows: string[][]
  solutionRows: string[][]
  /**
   * tableFill (auch trueFalse/matching: nur von Hand gezogen): Maße von Hand oder aus der KI-Prüfung (02.10.2026, render/tabelleMasse.ts) –
   * Spaltenbreiten in Prozent (Summe 100), Mindesthöhe je Zeile und der Kopfzeile in mm,
   * Mindesthöhe aller Ausfüllzellen in mm. Fehlt ein Wert, gilt die Regel nach Jahrgang und
   * erwarteter Lösung (didactics/schreibraum.ts); von Hand Gezogenes geht immer vor.
   */
  colWidths?: number[]
  /**
   * Die Spaltenbreiten hat die Lehrkraft GEZOGEN (01.12.2026). Nur dann gehen sie der Regel vor – Breiten ohne diese
   * Marke stammen aus der KI-Prüfrunde (bis 0.4.345) und gaben oft einem Wort 90 mm und einem Satz 27 mm.
   */
  colWidthsVonHand?: boolean
  rowHeightsMm?: number[]
  headerHeightMm?: number
  cellHeightMm?: number
  /** labels: Lösungen der Beschriftungen */
  labels: string[]
  /** diagram: die Zeichenfläche mit Achsen (26.09.2026) */
  diagram?: DiagramSpec
  /** grid/space: Musterkonstruktion für das Lösungsblatt (02.12.2026) */
  konstruktion?: Konstruktion
}

export interface TaskPart {
  id: string
  instruction: string
  answer: Answer
  solution: string
  /** Musterlösung in Schülerform – siehe `TaskBlock.modelAnswer` */
  modelAnswer?: string
  /** Skizze zur Musterlösung als SVG – siehe `TaskBlock.modelSketch` */
  modelSketch?: string
  /** Verstehen: Schwierigkeitsstufe dieses Items – siehe `TaskBlock.stufe` */
  stufe?: 1 | 2 | 3 | 4 | 5
  /** Begründung der Stufe (Textstelle, Synonym …) – nur für die Lehrkraft */
  stufeGrund?: string
  /** Uhrzeit (08.12.2026, shared/uhrzeit.ts): gezeichnete Uhr vor der Teilaufgabe, „3:15" (bei 24 Stunden „15:15") */
  uhr?: string
  /** Art der Uhr, leer zum Ausfüllen, ohne Ziffern, Minutenhilfe, 24 Stunden (shared/uhrBilder.ts) – fehlt = Zifferblatt */
  uhrStil?: UhrStil
}

/**
 * Kompetenzbereich einer Fremdsprachenaufgabe (KMK-Bildungsstandards):
 * mediation = Sprachmittlung, writing = Schreiben, listening = Hör-/Hörsehverstehen,
 * reading = Leseverstehen, grammar = Verfügung über sprachliche Mittel (Grammatik).
 * Für alle anderen Fächer bleibt das Feld leer.
 */
// speaking = Sprechen: zusammenhängendes Sprechen, interaction = Sprechen: an Gesprächen teilnehmen (01.10.2026)
export type LanguageSkill = 'mediation' | 'writing' | 'listening' | 'reading' | 'grammar' | 'vocabulary' | 'speaking' | 'interaction'

/**
 * Eine Spalte der Notizentabelle einer Schreibaufgabe.
 *
 * Die amtlichen Abschlussprüfungen (Bayern, NRW, Mecklenburg-Vorpommern) geben die
 * Inhaltspunkte als schlichte Spiegelstrichliste vor – eine zweispaltige Notizentabelle
 * mit offenen Impulsen („Positives: …") ist in keiner der eingesehenen Prüfungsaufgaben
 * belegt. Sie ist aber dieselbe Sache in einer zweiten Gliederungsebene und wird von
 * Lehrkräften so verwendet. Deshalb kann eine Aufgabe BEIDES: `points` allein ergibt die
 * Spiegelstrichliste des Prüfungsformats, `notes` die Tabelle.
 */
export interface BriefNotes {
  /** Spaltenüberschrift, z. B. „The Conference" */
  title: string
  /** Stichpunkte, die übernommen werden können */
  items: string[]
  /** Offene Impulse, die die Lernenden selbst füllen, z. B. „Positives: …" */
  prompts: string[]
}

/**
 * Eine Zeile des Erwartungshorizonts.
 *
 * Aufgebaut wie die amtlichen Erwartungshorizonte in NRW und Bayern, die unabhängig
 * voneinander zur selben Architektur kommen: ein ÜBERGEORDNETES Kriterium mit eigener
 * Höchstpunktzahl, darunter Beispiellösungen, die ausdrücklich NICHT verbindlich sind.
 * Wörtlich (QUA-LiS NRW zur ZP10): „Die unter den Spiegelstrichen aufgeführten Lösungen
 * sind beispielhaft und antizipieren, wie diese Anforderungen im Sinne des übergeordneten
 * Kriteriums erfüllt werden können."
 */
export interface BriefExpectation {
  /** Der Inhaltspunkt bzw. Operator, auf den sich die Zeile bezieht */
  aspect: string
  /** Das übergeordnete Kriterium – verbindlich */
  criterion: string
  /** Beispiellösungen – ausdrücklich nicht verbindlich */
  examples: string[]
  points: number
}

/** Vorgaben, die eine Schreib- oder Sprachmittlungsaufgabe situieren (Adressat, Textsorte, Zweck). */
export interface TaskBrief {
  /** Situation: Wer bist du, was ist passiert? */
  situation: string
  /** Adressat: An wen richtet sich der Text? */
  audience: string
  /** Textsorte: E-Mail, Blogbeitrag, Artikel, Rede … */
  textType: string
  /** Zweck: informieren, überzeugen, beraten, berichten … */
  purpose: string
  /**
   * Die Rahmenzeile „Adressat · Textsorte · Zweck" nicht auf dem Blatt zeigen (27.09.2026).
   * In der Oberstufe nimmt sie der Aufgabe die Entscheidung ab, was der Text leisten muss.
   */
  frameHidden?: boolean
  /** erwarteter Umfang in Wörtern (0 = keine Vorgabe) */
  words: number
  /** Punkte, die der Text abdecken muss (Gliederungsvorgabe der Aufgabe) */
  points: string[]
  /** Notizentabelle als Alternative zur Spiegelstrichliste; leer = keine Tabelle */
  notes?: BriefNotes[]
  /** Formvorgaben, z. B. „Überschrift und Zwischenüberschriften verwenden" */
  form?: string[]
  /** Bewertungskriterien für den Erwartungshorizont */
  criteria: string[]
  /** Erwartete Inhalte je Aspekt – nur für die Lehrkraft */
  expected?: BriefExpectation[]
  /**
   * Ausformulierter Mustertext auf dem Zielniveau – nur für die Lehrkraft.
   *
   * Entscheidung der Lehrkraft (23.09.2026): Der Erwartungshorizont soll neben den
   * erwarteten Inhalten auch zeigen, wie ein erwartungsgemäßer Text tatsächlich klingt.
   */
  model?: string
}

export interface TaskBlock extends BaseBlock {
  type: 'task'
  /** Niederschrift eines Diktats (26.11.2026): Kennung des Diktat-Bausteins – Grundlage der Prüfung beim Eintippen */
  diktat?: string
  /** Freiwillig in einem Reihen-Schritt (05.10.2026): sichtbar, mit Feedback, zählt nicht für den Erfolg */
  freiwillig?: boolean
  instruction: string
  operator: string
  afb?: Afb
  afbReason: string
  socialForm: SocialForm
  answer: Answer
  parts: TaskPart[]
  /**
   * Fragenreihe zum Ankreuzen (render/mcGrid.ts): von Hand gezogene Spaltenbreiten (Prozent) und
   * Mindesthöhen je Gitterzeile (mm) – 02.10.2026, render/tabelleZiehen.ts. Fehlt = wie bisher.
   */
  mcGitter?: { colWidths?: number[]; rowHeightsMm?: number[] }
  solution: string
  points: number
  minutes: number
  /** Fremdsprachen: Kompetenzbereich der Aufgabe */
  skill?: LanguageSkill
  /** Fremdsprachen: Situierung für Sprachmittlung und Schreiben */
  brief?: TaskBrief
  /**
   * Gelöstes Beispiel, das der Aufgabe als Punkt „0" vorangestellt wird.
   *
   * Belegt als Konstruktionsprinzip: ÖSZ (2024), „Leitfaden zur Erstellung von
   * Schularbeiten": „Bei jeder Aufgabenstellung sollte zu Beginn ein gelöstes Beispiel (0)
   * vorgegeben sein"; ebenso in den Modellsätzen des Goethe-Instituts und in den
   * Cambridge-Formaten (Item 0 mit eingetragener Lösung).
   *
   * Optional und einzeln entfernbar – die Lehrkraft entscheidet je Aufgabe. Es ist ein
   * eigenes Feld und keine Teilaufgabe, damit es die Nummerierung der echten Items nicht
   * verschiebt und beim Zählen der Punkte nicht mitläuft.
   */
  example?: TaskPart
  /**
   * MUSTERLÖSUNG in Schülerform – nur für die Lehrkraft, nur im Lösungsblatt.
   *
   * Wunsch der Lehrkraft (26.09.2026): Im Lösungsblatt soll dort, wo die Lernenden schreiben
   * (Schreiblinien, Rechenkästchen, freie Fläche), eine Lösung so stehen, „wie es bei den
   * Schülern aussehen müsste" – zusätzlich zum stichpunktartigen Erwartungshorizont in
   * `solution`. Erzeugt auf Knopfdruck im KI-Menü der Lösungsansicht („Lösung im
   * Erwartungshorizont generieren"), nachträglich und je Aufgabe.
   */
  modelAnswer?: string
  /**
   * Skizze zur Musterlösung als SVG (Zeitleiste, Diagramm, Zeichnung) – nur dort, wo die
   * Aufgabe eine Zeichnung verlangt. Wird in den Rechenkästchen bzw. auf der freien Fläche
   * gezeigt; Word-Export gibt stattdessen den Text der Musterlösung aus.
   */
  modelSketch?: string
  /**
   * Uhrenreihe als MATERIAL (08.12.2026, „analog ↔ digital zuordnen"): Uhren mit Buchstaben A, B, C … über den
   * Teilaufgaben, gezeichnet von der App (shared/uhrBilder.ts)
   */
  uhren?: { zeit: string; stil: UhrStil }[]
  /** Hörverstehen: id des Hörtext-Bausteins, zu dem die Aufgabe gehört */
  audioId?: string
  /** Filmbeobachtung: id des Video-Bausteins, zu dem die Aufgabe gehört */
  videoId?: string
  /** Filmbeobachtung: Phase, in der die Aufgabe bearbeitet wird */
  viewingPhase?: ViewingPhase
  /**
   * Filmbeobachtung: Beobachtergruppe („A“, „B“ …) bei arbeitsteiliger Beobachtung.
   * Leer = für alle. Aus diesen Angaben entstehen die Gruppenfassungen des Blattes.
   */
  observerGroup?: string
  /** Filmbeobachtung: Zeitmarke der gemeinten Stelle, z. B. „03:20“ */
  timecode?: string
  /**
   * Grammatiktest: geprüfte Form und die Stolperstelle, auf die die Aufgabe zielt.
   * Daraus entsteht im Lösungsteil das Fehlerprofil – nicht nur „wie viele Punkte",
   * sondern „welcher Fehler".
   */
  grammar?: { topicId: string; error: string }
  /**
   * Verstehen (Hören, Lesen, Hör-Seh-Verstehen): Schwierigkeitsstufe 1–5 des Items bzw. aller
   * Teilaufgaben ohne eigene Stufe (shared/verstehen/stufen.ts, Entscheidung der Lehrkraft
   * 29.09.2026). Nur für die Lehrkraft sichtbar – nie auf dem Schülerblatt. Optional: ältere
   * Blätter haben keine Stufe.
   */
  stufe?: 1 | 2 | 3 | 4 | 5
  /** Begründung der Stufe – nur für die Lehrkraft */
  stufeGrund?: string
  /**
   * Blindprobe der Ankreuzfragen (01.10.2026, shared/verstehen/blindprobe.ts): Signatur der Fragen
   * und Optionen beim letzten Durchlauf. Weicht sie ab (neu erzeugt, von Hand geändert), gilt die
   * Aufgabe wieder als ungeprüft.
   */
  mcBlindprobe?: string
}

/** Sprecherin oder Sprecher eines Hörtextes (Stimme von ElevenLabs). */
export interface AudioSpeaker {
  id: string
  /** Name im Skript, z. B. „Interviewer“ */
  name: string
  /** Stimm-Kennung bei ElevenLabs */
  voiceId: string
  voiceName: string
  /** Gewünschtes Geschlecht der Stimme (Geschichtserzählung, 23.12.2026) – die App wählt danach eine passende */
  geschlecht?: 'w' | 'm'
}

/**
 * Hörtext für Hörverstehensaufgaben. Das Skript steht nur auf der Lehrerseite,
 * das Schülerblatt nennt Textsorte, Sprecher, Anzahl der Durchgänge und optional einen QR-Code.
 */
/** Was aus einem fertigen Hörtext in ein neues Arbeitsblatt übernommen wird (12.12.2026) */
export type HoertextVorlage = Pick<
  AudioBlock,
  'title' | 'textType' | 'transcript' | 'speakers' | 'plays' | 'beforeListening' | 'seconds' | 'audio' | 'url' | 'voiceSettings' | 'origin' | 'geraeusche'
>

export interface AudioBlock extends BaseBlock {
  type: 'audio'
  title: string
  /** Textsorte: Interview, Nachrichtenmeldung, Durchsage, Gespräch, Vortrag … */
  textType: string
  /** Skript mit Sprecherzeilen „Name: Text“ */
  transcript: string
  speakers: AudioSpeaker[]
  /** Wie oft der Text abgespielt wird (KMK: in der Regel zweimal) */
  plays: number
  /**
   * Geräusche (16.12.2026, abgestimmt): nur wenn beim Erstellen ausdrücklich eingeschaltet. Dann darf das Skript Zeilen
   * „Geräusch: …“ enthalten, die beim Vertonen als Geräusch (ElevenLabs) eingefügt werden; sonst nie.
   */
  geraeusche?: boolean
  /** Hinweis vor dem Hören (pre-listening): worauf zu achten ist */
  beforeListening: string
  /** geschätzte Spieldauer in Sekunden */
  seconds: number
  /**
   * Eigene Klangregler der Lehrkraft. Fehlt die Angabe, berechnet die App Tempo und
   * Ausdruck aus dem GER-Niveau (`shared/voiceSettings.ts`).
   */
  voiceSettings?: TtsSettings
  /** erzeugte Audiodatei */
  audio?: {
    dataUrl?: string
    fileName?: string
    /** Gemessene Spieldauer in Sekunden (01.10.2026, `shared/verstehen/hoerzeit.ts`) */
    sekunden?: number
    /** Beginn jeder Sprecherzeile in Sekunden – Grundlage für „ab 1:45" */
    zeitmarken?: number[]
    /** Abschnitte der Datei: Unveränderte Zeilen werden beim Neuvertonen übernommen (`shared/vertonung.ts`) */
    segmente?: import('@shared/vertonung').TtsSegment[]
    /** Fingerabdruck des vertonten Skripts – weicht er ab, passt die Aufnahme nicht mehr */
    skript?: string
  }
  /** Adresse für den QR-Code auf dem Blatt (z. B. Cloud-Ordner); leer = kein QR-Code */
  url?: string
  /**
   * Woher die Aufnahme stammt.
   *
   * 'ki' = Skript von der KI, vertont über die Sprachsynthese. Solche Aufnahmen werden auf
   * dem Schülerblatt gekennzeichnet (KMK-Handlungsempfehlung KI 2024: „Absprachen zur
   * Verwendung und Kennzeichnung KI-generierter Produkte").
   * 'archiv' = echte Aufnahme aus einem Archiv, nur verlinkt. Sie DARF nicht als
   * KI-erzeugt gekennzeichnet werden – das wäre schlicht falsch.
   *
   * Fehlt die Angabe, gilt 'ki': Alle bisher erzeugten Hörtexte stammen von der KI.
   */
  origin?: 'ki' | 'archiv'
  /**
   * Das Transkript stammt aus fremdem Material (Verlag, Lehrerband) – 29.09.2026. Bleibt auch
   * nach „Neu vertonen" stehen (dort wird `origin` zurückgesetzt); daran hängt der
   * Rechtshinweis vor „Weitere Fragen ergänzen".
   */
  transkriptFremd?: boolean
  /**
   * Geschichtserzählung (23.12.2026): Die Aufnahme vertont den Textbaustein mit dieser Kennung. Dann steht der Text
   * schon auf dem Blatt – das Transkript erscheint nur im Lösungsteil, auf dem Blatt nur Titel und QR-Code.
   */
  vertontText?: string
}

/**
 * Film, Lernvideo oder Netzvideo, zu dem beobachtet wird.
 *
 * Auf dem Schülerblatt stehen Titel, Art, Laufzeit und – wenn eine Adresse vorliegt – ein
 * QR-Code samt Klartextlink. Zeitmarken und Rechtehinweise stehen nur auf der Lehrerseite,
 * es sei denn, die Lehrkraft schaltet sie ausdrücklich frei: Zeitmarken hängen an einer
 * bestimmten Fassung und veralten, sobald das Video neu hochgeladen oder anders geschnitten
 * wird.
 */
export interface VideoBlock extends BaseBlock {
  type: 'video'
  /** Überschrift des Bausteins auf dem Blatt */
  title: string
  kind: VideoKind
  /** Titel des Films oder Videos, unter dem es zu finden ist */
  sourceTitle: string
  /** Adresse; leer = kein QR-Code */
  url: string
  /** Plattform oder Herkunft (YouTube, Mediathek, Medienzentrum, DVD) */
  platform: string
  /** Gesamtlaufzeit in Minuten (0 = unbekannt) */
  minutes: number
  /** Gezeigter Abschnitt als Zeitmarken, z. B. „12:40–18:10“ (leer = ganzes Video) */
  section: string
  /** Worum es geht – kurz, für das Schülerblatt */
  summary: string
  /** Hinweis vor dem Sehen: worauf zu achten ist */
  beforeViewing: string
  /** Wie oft gezeigt wird */
  plays: number
  /** Untertitel (Fremdsprachen) */
  subtitles?: SubtitleMode
  /** Nur Lehrerseite: Zeitmarken, Regiehinweise, Stolperstellen */
  teacherNote: string
  /**
   * Suchbegriffe für das Archiv, wenn die KI keine Fundstelle nennen konnte.
   *
   * Entscheidung der Lehrkraft (22.09.2026): Lieber ein sichtbarer Baustein mit Suchhilfe
   * als gar nichts. Eine Lücke, die man sieht, schließt man mit einem Handgriff; eine, die
   * nur in den Notizen steht, fällt durch.
   */
  searchTerms?: string[]
}

export type ScaffoldVariant = 'tipp' | 'satzanfaenge' | 'wortspeicher' | 'hilfekarten'

export interface ScaffoldBlock extends BaseBlock {
  type: 'scaffold'
  variant: ScaffoldVariant
  title: string
  items: string[]
}

/**
 * Hilfsblatt mit nützlichen Ausdrücken und Wortschatz (Fremdsprachen).
 *
 * Gruppiert nach SPRACHHANDLUNG, nicht alphabetisch: Wer eine Meinung äußern soll, sucht unter
 * „eine Meinung äußern" – nicht unter „I". Zu jedem Eintrag darf die deutsche Entsprechung
 * stehen; bei Wendungen ist sie oft hilfreicher als eine wörtliche Übersetzung.
 */
export interface PhrasesBlock extends BaseBlock {
  type: 'phrases'
  title: string
  /** Kurzer Hinweis, wie das Blatt zu benutzen ist */
  hint: string
  /**
   * `art: 'vokabeln'` (02.10.2026, generation/hoerVokabular.ts): Verstehenswortschatz zu einem
   * Hörtext/Video – `german` trägt dann die Erklärung (deutsch oder einsprachig nach Niveau) und
   * steht immer da; `kontext` ist der Satz aus dem Text, in dem das Wort vorkommt.
   */
  groups: { label: string; art?: 'vokabeln'; items: { text: string; german: string; kontext?: string }[] }[]
}

export interface TableBlock extends BaseBlock {
  type: 'table'
  title: string
  headers: string[]
  rows: string[][]
  /**
   * Seitliche Anordnung: Dieser Baustein steht links bzw. rechts, der FOLGENDE Baustein
   * (Aufgabe, Text, Merkkasten) fließt daneben. Reicht dessen Inhalt tiefer als das Bild
   * bzw. die Tabelle, läuft er darunter in voller Blattbreite weiter – so bleibt rechts
   * kein Streifen ungenutzt und die Schreiblinien bleiben gut beschreibbar.
   *
   * 'none' = ausdrücklich untereinander. Fehlt der Wert, entscheidet bei Bildern die Rolle.
   */
  side?: 'left' | 'right' | 'none'
  /** Seite von Hand gewählt (03.11.2026) – gilt dann auch für große Tabellen (didactics/tabelleDaneben.ts) */
  seiteVonHand?: boolean
  /**
   * Von Hand gezogene Maße (27.09.2026, render/tabelleMasse.ts): Spaltenbreiten in Prozent
   * der Tabellenbreite (Summe 100), Mindesthöhen der Zeilen in mm (0 = nach Inhalt), Höhe der
   * Kopfzeile in mm und die Breite der ganzen Tabelle in Prozent der Textspalte. Fehlen sie,
   * teilt sich die Tabelle wie bisher selbst auf.
   */
  colWidths?: number[]
  rowHeightsMm?: number[]
  headerHeightMm?: number
  widthPercent?: number
  /**
   * Verbundene Zellen (14.12.2026, Einfüge-Baustein): aus Word/Webseiten übernommen. `r` = Zeile im Tabellenkörper,
   * -1 = Kopfzeile (dort nur waagerecht). Die überdeckten Zellen bleiben in `rows` leer stehen.
   */
  verbunden?: { r: number; c: number; zeilen: number; spalten: number }[]
}

export interface WorkspaceBlock extends BaseBlock {
  type: 'workspace'
  kind: 'lines' | 'grid' | 'blank'
  heightMm: number
  label: string
}

/**
 * Gitternetz mit festen Abständen: vorgegebene Zeichenfläche für Graphen, Skizzen,
 * Messreihen und Klimadiagramme. Die Maße sind echte Millimeter, damit die Schüler
 * auf dem gedruckten Blatt mit dem Lineal arbeiten können.
 */
export type GridKind = 'karo' | 'mm' | 'koordinaten' | 'klima'

export interface GridAxes {
  xLabel: string
  yLabel: string
  /** zweite y-Achse rechts (Klimadiagramm: Niederschlag) */
  y2Label: string
  xMin: number
  xMax: number
  xStep: number
  yMin: number
  yMax: number
  yStep: number
  y2Min: number
  y2Max: number
  y2Step: number
  /** Zahlen an den Achsen beschriften */
  showNumbers: boolean
  /** x-Achse mit den Monatsanfangsbuchstaben statt mit Zahlen (Klimadiagramm) */
  months: boolean
}

export interface GridBlock extends BaseBlock {
  type: 'grid'
  kind: GridKind
  title: string
  /** Hinweis unter dem Gitternetz, z. B. „1 Kästchen = 2 Jahre“ */
  caption: string
  heightMm: number
  /** Kästchenweite in mm (Karo 5, Millimeterpapier 1) */
  cellMm: number
  axes: GridAxes
  /**
   * Fertig gezeichnete Zeichenfläche als MATERIAL (27.09.2026): eine Zeitleiste mit
   * Ereignissen, Stufen und Strängen, die die App selbst zeichnet – maßhaltig und mit Schrift in
   * Druckgröße, statt eines KI-Bildes mit erfundener Mini-Schrift. Ist sie gesetzt, zeigt der
   * Baustein diese Zeichnung statt des Gitternetzes (generation/zeitleiste.ts).
   */
  diagram?: DiagramSpec
  /** Zeichenfläche, auf der konstruiert wird: Musterkonstruktion für das Lösungsblatt (02.12.2026) */
  konstruktion?: Konstruktion
  /**
   * Vorgegebene Figur als MATERIAL (02.12.2026, Befund „Dreiecke sicher konstruieren": die KI plante eine „fehlerhafte
   * Konstruktion" zum Beurteilen, konnte sie aber nirgends zeichnen – der Verweis lief ins Leere). Steht auf dem
   * Schülerblatt, dunkel und maßstabsgetreu (render/konstruktionSvg.ts).
   */
  figur?: Konstruktion
}

export interface SelfCheckBlock extends BaseBlock {
  type: 'selfCheck'
  title: string
  statements: string[]
  format: 'smileys' | 'ampel' | 'kompetenzraster'
  /** Von Hand gezogene Maße (02.10.2026, render/tabelleZiehen.ts): Spalten in Prozent, Zeilen je Aussage und Kopfzeile in mm */
  colWidths?: number[]
  rowHeightsMm?: number[]
  headerHeightMm?: number
}

export interface DividerBlock extends BaseBlock {
  type: 'divider'
  title: string
}

/**
 * „Gestaltet" – der freie Baustein (14.12.2026, Etappe 2 von „Eigener Baustein mit KI …"): ein Raster aus Feldern für
 * Wünsche, die keine der festen Arten abdeckt (Domino, Wortgitter, Comic, Laufzettel, Bildkarten …). Abgestimmt: Die KI
 * beschreibt nur die Felder, die App zeichnet sie selbst – Druck, PDF, Word und iPad sehen gleich aus, jedes Feld ist von
 * Hand bearbeitbar, Lösungen stehen je Feld. Bilder setzt die KI nur als Platzhalter mit Beschreibung; erst die Lehrkraft
 * sucht oder erzeugt sie.
 */
export type GestaltetFeldArt = 'text' | 'linien' | 'kaestchen' | 'luecke' | 'bild' | 'sprechblase' | 'gitter' | 'leer'
export interface GestaltetFeld {
  id: string
  art: GestaltetFeldArt
  /** Text des Feldes (Formatierung wie überall); bei „gitter" eine Zeile je Rasterzeile, Buchstaben ohne Trenner */
  text: string
  /** Lösung dieses Feldes – nur auf dem Lösungsblatt (Lücke, Linien, Kästchen, Wortgitter: gesuchte Wörter) */
  loesung?: string
  /** Wie viele Spalten das Feld überspannt (1 = eine) */
  breite?: number
  /** Mindesthöhe in mm (Linien/Kästchen/Bild: Höhe der Fläche) */
  hoeheMm?: number
  rahmen?: 'voll' | 'gestrichelt' | 'ohne'
  ausrichtung?: 'links' | 'mitte'
  /** Hintergrund leicht getönt (Kopf einer Karte, Überschriftsfeld) */
  betont?: boolean
  /** Bild: Beschreibung für Suche bzw. Bild-KI; das Bild selbst erst nach Bestätigung durch die Lehrkraft */
  bild?: { beschreibung: string; dataUrl?: string; fileName?: string; credit?: string }
}
export interface GestaltetBlock extends BaseBlock {
  type: 'gestaltet'
  /** Überschrift über dem Raster (darf leer sein) */
  title: string
  /** Arbeitsanweisung über dem Raster (z. B. „Schneide die Karten aus und lege die Kette.") */
  anweisung: string
  /** Spaltenzahl des Rasters (1–6) */
  spalten: number
  /** Gleich große Karten mit gestrichelten Schneidelinien (Domino, Bildkarten, Rollenkarten) */
  karten?: boolean
  felder: GestaltetFeld[]
}

/** Versuchsprotokoll und verwandte Protokolle (29.09.2026) – Inhalt in model/protokoll.ts */
export interface ProtocolBlock extends BaseBlock, ProtokollInhalt {
  type: 'protocol'
}

/**
 * Diktat (Deutsch, 26.11.2026) – Didaktik und Regeln in didactics/diktat.ts.
 * Der Baustein trägt den Diktattext; was davon auf dem SCHÜLERblatt steht, hängt von der Form ab
 * (klassisch: nichts – nur die Niederschrift-Aufgabe; Laufdiktat: Streifen; Lückendiktat: die
 * Aufgabe mit Lücken). Im Lösungsteil steht das Lehrkraftblatt: Text mit Diktierpausen,
 * Zielwörter, Wortzahl, Ablauf und Fehlerschlüssel.
 */
export type DiktatForm = 'klassisch' | 'lueckendiktat' | 'laufdiktat' | 'partnerdiktat' | 'dosendiktat' | 'wendediktat' | 'mehrstufen' | 'pruefung'

export interface DiktatBlock extends BaseBlock {
  type: 'diktat'
  title: string
  form: DiktatForm
  /** Diktattext; „/" trennt die Sinnabschnitte (Diktierpausen), Leerzeilen trennen Absätze */
  text: string
  /** Rechtschreibphänomene, z. B. „s/ss/ß" */
  phaenomene: string[]
  /** Zielwörter des Phänomens – auf dem Lehrkraftblatt hervorgehoben, beim Lückendiktat die Lücken */
  zielwoerter: string[]
  /** Kommas werden mitdiktiert (sonst zählen Kommafehler nicht) */
  kommasDiktiert: boolean
  zaehlart: 'isb' | 'streng' | 'woerter'
  /** Note 6 ab diesem Fehleranteil in Prozent (Vorschlag) */
  sechsAbProzent: number
  /** Zwillingstext für das Mehrstufendiktat (ein bis zwei Wochen später) */
  zwilling?: string
  /**
   * Vorlesestimme (26.11.2026): beim Freigeben einmal vertont, je Sinnabschnitt eine Zeile. `url` = Abspielseite der
   * Hörtext-Freigabe (MP3 unter `${url}/ton.mp3`), `zeitmarken` = Beginn je Abschnitt, `fingerabdruck` = Text und
   * Kommaregel beim Vertonen (ändert sich etwas, wird neu vertont).
   */
  ton?: { url: string; zeitmarken: number[]; sekunden?: number; fingerabdruck: string }
  /** Vorleseseite im Flattersatz statt Blocksatz (30.11.2026, Vorgabe: Blocksatz ohne Silbentrennung) */
  flattersatz?: boolean
  /** Zielwörter auf der Vorleseseite fett (30.11.2026, schaltbar; fehlt = fett, false = normal) */
  zielwoerterFett?: boolean
  /** Der Text steht NUR auf der Vorleseseite – auf dem Schülerblatt nichts (auch kein Laufzettel/Partnertext), 30.11.2026 */
  nurVorleseseite?: boolean
}

export type WsBlock =
  | LearningGoalsBlock
  | InfoBoxBlock
  | TextBlock
  | ImageBlock
  | TaskBlock
  | ScaffoldBlock
  | PhrasesBlock
  | TableBlock
  | WorkspaceBlock
  | GridBlock
  | AudioBlock
  | VideoBlock
  | SelfCheckBlock
  | DividerBlock
  | IllustrationBlock
  | ProtocolBlock
  | DiktatBlock
  | GestaltetBlock
  | EscapeBlock

export type WsBlockType = WsBlock['type']

/**
 * Escape Room (17.12.2026, Wunsch einer Mathematiklehrkraft; Methode nach den Breakout-Bänden der Verlage, eigene Umsetzung –
 * didactics/escape.ts). Eine Mappe: Einstiegsgeschichte, dann je Rätsel eine neue Seite mit Schloss-Kopf („CODE 230" =
 * der Code des vorigen Rätsels öffnet dieses Blatt), den Aufgaben (gewöhnliche Aufgaben-Bausteine) und dem Schloss am
 * Ende, in das die Gruppe den Code dieses Rätsels einträgt. Codes rechnet das PROGRAMM aus (didactics/escape.ts).
 *  - `einstieg`: Geschichte; im Lösungsteil davor die Hinweise für die Lehrkraft (Steckbrief, Ablauf, Codeübersicht)
 *  - `raetsel`: Kopf eines Rätsels (neue Seite) mit Schritten und ggf. Wortkasten; trägt Code und Herleitung
 *  - `schloss`: Codefelder am Ende des Rätsels (Kästchen je Zeichen); Code kommt aus dem Rätsel davor
 */
export type EscapeRolle = 'einstieg' | 'raetsel' | 'schloss' | 'material' | 'ablenker'
/** Rätselformen: Etappe 1 (luecken … sortieren), Etappe 2 gezeichnet (domino … verteilt) – abgestimmt 17.12.2026 */
export type EscapeForm =
  | 'luecken'
  | 'fehler'
  | 'tabelle'
  | 'sortieren'
  | 'domino'
  | 'trio'
  | 'ausmal'
  | 'punkte'
  | 'verteilt'
  | 'labyrinth'
  | 'kreuzzahl'
  | 'lochschablone'
  // Englisch/Geschichte (18.12.2026, didactics/escapeFach.ts): Codes aus Lösungsbuchstaben, Zeilen und Jahreszahlen
  | 'grammatik'
  | 'zuordnung'
  | 'textfehler'
  | 'textlabyrinth'
  | 'zeitstrahl'
  // Geschichte, Quellenarbeit (22.12.2026, didactics/escapeGeschichte.ts): Datieren, Anachronismen, Verfasser, Urteile, Chiffre
  | 'datieren'
  | 'anachronismus'
  | 'verfasser'
  | 'urteil'
  | 'chiffre'
  // Chemie (18.12.2026, didactics/escapeChemie.ts): vom Programm nachgeprüft (Atombilanz, Elementtabelle, Atommassen)
  | 'gleichung'
  | 'element'
  | 'molmasse'
  | 'ghs'
  // Strukturformeln (22.12.2026, didactics/escapeStruktur.ts): Liste geprüfter Moleküle bzw. RDKit-geprüfte SMILES
  | 'strukturname'
  | 'strukturfehler'

/** Schwierigkeit (Umbau 17.12.2026, fünf Stufen abgestimmt): 1 Grundlagen · 2 Anwendung · 3 Vernetzung · 4 Transfer · 5 Problemlösen */
export type EscapeStufe = 1 | 2 | 3 | 4 | 5

/** Ergebnis der Qualitätsprüfung (Lehrkraftteil): je Prüfung bestanden/Hinweis, hart (Programm) oder heuristisch */
export interface EscapeBericht {
  stufe: EscapeStufe
  kompetenzen: string[]
  /** Anteil reiner Funktionswert-Aufgaben an allen Rechenaufgaben (0–1) */
  anteilWert: number
  abhaengigkeiten: { von: number; nach: number; wert: string }[]
  /** art „probe": Schüler-Probelauf durch eine zweite KI, vom Programm gegen die Stufenregeln ausgewertet (21.12.2026) */
  pruefungen: { name: string; ok: boolean; art: 'hart' | 'heuristisch' | 'probe'; text: string }[]
}

/** Ein Wert im Koordinatenfenster eines Graphen (Graph-Term-Situation) */
export interface EscapeFenster {
  xMax: number
  yMax: number
  yStep: number
}

/**
 * Gezeichnetes Material eines Rätsels (Etappe 2, 17.12.2026) – die App baut es aus der KI-Antwort und rechnet es nach:
 *  - domino: Karten [links | rechts] mit Buchstabe; in Kettenreihenfolge ergeben die Buchstaben das Lösungswort
 *  - trio: Terme (A, B, C …), Graphen (gezeichnet aus dem Term, mit Ziffer) und Situationen (I, II, III …)
 *  - ausmal: Zahlenfelder; die Felder mit richtigen Ergebnissen bilden die Ziffern des Codes
 *  - punkte: je Ziffer ein Feld mit beschrifteten Punkten; in Aufgabenreihenfolge verbunden ergibt sich die Ziffer
 *  - verteilt: Infokarten je Person (nur vorlesen, nicht zeigen)
 */
export type EscapeMaterial =
  | { art: 'domino'; karten: { links: string; rechts: string; buchstabe: string }[]; kette: number[] }
  /** Chemie: die neun GHS-Piktogramme mit den Nummern dieses Rätsels (shared/chemie/ghs.ts) */
  | { art: 'piktogramme'; tafeln: { ghs: string; nr: string }[] }
  /** Chemie: nummerierte Strukturformeln (Zeichnung shared/chemie/struktur.ts); `rot` = Fehleratome (nur im Lösungsteil rot) */
  | {
      art: 'strukturen'
      /** projektion: Fischer/Haworth je Karte (bild), 22.12.2026 */
      darstellung: 'valenz' | 'skelett' | 'projektion'
      karten: { nr: string; geo: StrukturGeo; name?: string; rot?: number[]; bild?: { id: string; art: 'fischer' | 'haworth' | 'sessel' } }[]
    }
  | {
      art: 'trio'
      fenster: EscapeFenster
      terme: { marke: string; term: string }[]
      graphen: { ziffer: string; term: string }[]
      situationen: { marke: string; text: string }[]
      /** je Term (Reihenfolge der Terme): Ziffer des Graphen und Marke der Situation */
      loesung: { graph: string; situation: string }[]
      xName: string
      yName: string
    }
  | { art: 'ausmal'; spalten: number; zeilen: number; zellen: { wert: string; farbig: boolean }[] }
  | {
      art: 'punkte'
      /** je Ziffer ein Feld; Punkte in Feldkoordinaten (0–2 breit, 0–4 hoch, y nach unten); `nr` = Platz in der Reihenfolge (0 = Ablenker) */
      felder: { punkte: { x: number; y: number; wert: string; nr: number }[] }[]
    }
  | { art: 'verteilt'; karten: { person: string; text: string }[]; einzel?: boolean }
  | {
      art: 'labyrinth'
      /**
       * Stationen der Reihe nach; je Station eine Aussage und zwei Türen (wahr/falsch) mit Zeichen; `richtig` = Tür zur
       * nächsten Station. Auf dem Blatt stehen die Felder gemischt unter Buchstaben (`feld`); jede Tür nennt nur das Feld,
       * zu dem sie führt (`zielWahr`/`zielFalsch`) – ob dort die nächste Station oder eine Sackgasse wartet, sieht man erst dort.
       */
      stationen: { aussage: string; wahr: string; falsch: string; richtig: 'wahr' | 'falsch'; feld?: string; zielWahr?: string; zielFalsch?: string }[]
      /** Sackgassen-Felder (Buchstabe, Station, zu der man zurück muss) und das Zielfeld – nur noch in Räumen vor 0.4.441 */
      sackgassen?: { feld: string; zurueck: string }[]
      /**
       * Täuschfelder (21.12.2026, Probelauf: beschriftete Sackgassen verrieten den Weg): sehen aus wie Stationen, liegen
       * hinter jeder falschen Tür und führen weiter – zurück auf den Weg (eine Station übersprungen) oder zu einem
       * falschen Ausgang. `richtig` = Tür, die zur Wahrheit der Aussage passt (nur für die Lösung).
       */
      taeusch?: { aussage: string; wahr: string; falsch: string; richtig: 'wahr' | 'falsch'; feld: string; zielWahr: string; zielFalsch: string }[]
      /**
       * Alle Ausgänge (echter + falsche), gleich beschriftet mit derselben Prüfzahl (Quersumme der Türzeichen auf dem
       * richtigen Weg). Das Programm stellt sicher, dass nur der richtige Weg an einem Ausgang auf diese Quersumme kommt.
       */
      ausgaenge?: { feld: string; echt: boolean }[]
      pruefzahl?: number
      ziel?: string
      /** Beschriftung der Türen (Geschichte „belegt/widerlegt", Englisch „true/false"); fehlt = wahr/falsch */
      tueren?: { wahr: string; falsch: string }
      /** Feste Texte auf Englisch (Englisch ab Jg. 7) */
      en?: boolean
    }
  | {
      art: 'kreuzzahl'
      zeilen: number
      spalten: number
      /** Zellen mit Ziffer (Lösung), Nummer am Anfang eines Eintrags, markiert = gehört zum Code */
      zellen: { r: number; c: number; ziffer: string; nr?: number; markiert?: boolean }[]
      eintraege: { nr: number; richtung: 'waagerecht' | 'senkrecht'; text: string }[]
    }
  | {
      art: 'lochschablone'
      groesse: number
      /** Zahlenfeld (Zeilen × Spalten = groesse²) und Buchstabenfeld gleicher Lage; `loch` = richtige Ergebnisse */
      zahlen: string[]
      buchstaben: string[]
      loch: boolean[]
    }

export interface EscapeBlock extends BaseBlock {
  type: 'escape'
  rolle: EscapeRolle
  title: string
  /** einstieg: die Geschichte · raetsel: die Schritte (je Zeile ein Schritt) */
  text: string
  /** raetsel: Form des Rätsels */
  form?: EscapeForm
  /** raetsel: Code, den dieses Rätsel ergibt (Zahl oder Wort, ohne Leerzeichen) */
  code?: string
  /** raetsel: Wie sich der Code ergibt – nur für die Lehrkraft */
  herleitung?: string
  /** raetsel: Wortkasten (Lückentext mit Zahlen: „Wachstumsfaktor ⟨12⟩"), auf dem Schülerblatt unter den Schritten */
  kasten?: string[]
  /** einstieg: Steckbrief für die Lehrkraft */
  steckbrief?: { dauer: string; gruppe: string; vorkenntnisse: string; ziel: string }
  /** material: gezeichnetes Material des Rätsels (Etappe 2) */
  material?: EscapeMaterial
  /** einstieg: Einzelarbeit (Ansprache „du", Ablauf für Einzelne) */
  einzel?: boolean
  /** einstieg: feste Texte für die Lernenden auf Englisch (Englisch ab Jg. 7, 18.12.2026) */
  en?: boolean
  /** einstieg: Szenenbild zur Geschichte (Bild-KI, data:-URL oder Medienpfad); der Text umfließt es */
  bild?: string
  /** einstieg: Ergebnis der Qualitätsprüfung (Lehrkraftteil) */
  bericht?: EscapeBericht
  /** einstieg: Suchmodus – alle Rätselseiten gemischt, ohne Nummern, gekennzeichnet nur durch den Zugangscode */
  suche?: boolean
  /** raetsel: Platz in der Codekette (ab 1) – im Suchmodus stehen die Rätsel gemischt */
  kettenNr?: number
  /** raetsel: geprüfte Kompetenzen (K01–K08) und Anforderungsbereich */
  kompetenzen?: string[]
  afb?: 'I' | 'II' | 'III'
  /** raetsel: Bezüge auf frühere Rätsel (Nummer in der Kette und genutzter Wert) */
  bezuege?: { von: number; wert: string }[]
  /** ablenker (Suchmodus, 18.12.2026): Seite mit einem typischen Fehlcode – `code` = der Code, den die Seite trägt,
   *  `statt` = der richtige Code, `text` = der Hinweis auf den Fehler, `herleitung` = woher der Fehlcode kommt */
  statt?: string
  /** einstieg: Antwort der KI und Saat – für „Rätsel neu erzeugen" (die Prüfung über die ganze Kette läuft erneut) */
  roh?: unknown
  seed?: number
}

/** Einstellungen eines Escape Rooms (Schritt 1) */
/** Format eines Rollenspiels (abgestimmt 18.12.2026) */
export type RollenFormat = 'konferenz' | 'dialog' | 'fishbowl' | 'talkshow'

/**
 * Rollenspiel als eigene Materialform (18.12.2026, abgestimmt): Geschichte mit vorgegebenen historischen Rollen
 * (Format, Ablauf je Format wählbar), Englisch folgt. Rollen, Szenario und Streitfragen liefert die KI, Ablauf und
 * Prüfungen das Programm (didactics/rollenspiel.ts).
 */
/**
 * Geschichtserzählung (23.12.2026, abgestimmt): Perspektive wählbar (Standard: erfundene Ich-Figur der Zeit), vier
 * Aufgabenarten, Vertonung mit Erzählstimme + Figurenstimmen, Geräusche nur per Schalter.
 */
export interface ErzaehlungSetup {
  /** ich = erfundene Ich-Figur · aussen = Erzähler von außen · mehrere = dasselbe Geschehen aus zwei Sichten */
  perspektive?: 'ich' | 'aussen' | 'mehrere'
  /** kurz ≈ 350 Wörter (3 Min.), mittel ≈ 600 (5 Min.), lang ≈ 900 (8 Min.) */
  laenge?: 'kurz' | 'mittel' | 'lang'
  /** Aufgaben nach der Erzählung; fehlt = alle vier */
  aufgaben?: ('fakt' | 'perspektive' | 'inhalt' | 'schreiben')[]
  /** Figur oder Ort/Zeitpunkt (optional), z. B. „Weberin in Peterswaldau, Juni 1844" */
  figur?: string
  /** Hörfassung mit QR-Code (Standard: an) */
  vertonen?: boolean
  /** Erzählstimme: w/m; fehlt = passend zur erzählenden Figur */
  stimme?: 'w' | 'm'
  /** Wörtliche Rede mit eigenen Figurenstimmen (Standard: an) */
  figurenstimmen?: boolean
  /** Hintergrundgeräusche (Standard: aus) */
  geraeusche?: boolean
}

export interface RollenspielSetup {
  format: RollenFormat
  /** Ablauf passend zum Format (didactics/rollenspiel.ts ROLLEN_FORMATE); fehlt = der erste des Formats */
  ablauf?: string
  /** Zahl der Spielrollen (ohne Moderation) */
  anzahl?: number
  /** Entscheidungssituation, die gespielt wird (optional) – sonst schlägt die KI eine vor */
  anlass?: string
  /** Gewünschte Rollen (optional), z. B. „Clemenceau, Wilson, Lloyd George, Brockdorff-Rantzau" */
  rollen?: string
  /** Eigene Quellen der Lehrkraft (Wortlaut bleibt unverändert) */
  quellen?: string
  /** Porträts und Karten von Wikimedia Commons (gemeinfrei/CC, mit Bildnachweis) – Standard an */
  bilder?: boolean
  /** Englisch (Etappe 3): Anlass Alltag | Konflikt | Lektüre/Unit | Simulation (didactics/rollenspielEnglisch.ts) */
  anlassArt?: 'alltag' | 'konflikt' | 'lektuere' | 'simulation'
  /** Deutsch (szenisch zur Lektüre, 18.12.2026): Rollengespräch zu einer Leerstelle | Figurengericht | Talkshow */
  deFormat?: 'leerstelle' | 'gericht' | 'talkshow'
  /** Lektüre-Figuren mit Recherche (18.12.2026, abgestimmt): Werk, Handlungsstand, Auszüge, bestätigter Steckbrief */
  lektuere?: LektuereSetup
}

/** Lektüre als Grundlage eines Rollenspiels (generation/lektuereRecherche.ts) */
export interface LektuereSetup {
  werk: string
  autor?: string
  /** Bis zu welcher Stelle die Figuren die Handlung kennen (Kapitel/Szene/Seite); leer = ganze Lektüre */
  stelle?: string
  /** Eingefügte Textstellen der Lehrkraft aus ihrer Ausgabe (haben Vorrang vor Netzquellen) */
  auszuege?: string
  steckbrief?: LektuereSteckbrief
  /** Die Lehrkraft hat den Steckbrief gesichtet und bestätigt – erst dann entsteht das Rollenspiel */
  bestaetigt?: boolean
  /**
   * Verfilmung als Werk (24.12.2026, abgestimmt): Steckbrief und Handlungsstand kommen aus der bestätigten Szenenliste
   * (filmSzenen.ts) statt aus Netzquellen zum Buch; `stelle` nennt dann die Szene („bis Szene 14").
   */
  film?: VideoSetup
}

export interface LektuereSteckbrief {
  figuren: { name: string; text: string; hinweis?: string }[]
  /** Handlung bis zur Stelle (Zusammenfassung) */
  handlung: string
  quellen: { nr: string; titel: string; url?: string }[]
  /** Hinweise der Recherche (Widersprüche zwischen Quellen, fehlende Belege) */
  hinweise: string[]
  /** Werk|Autor|Stelle|Figuren, für die recherchiert wurde – ändert sich etwas, ist der Steckbrief veraltet */
  fuer: string
}

export interface EscapeSetup {
  /** Gewählte Rätselformen in dieser Reihenfolge (mindestens eine mit Zahlencode – der Abschlusscode ist eine Zahl) */
  formen: EscapeForm[]
  /** Wunsch zur Rahmenhandlung (frei; leer = die KI wählt passend zum Thema) */
  geschichte: string
  /** Gruppengröße, z. B. „2–4" */
  gruppe: string
  /** Einzelarbeit statt Gruppen (17.12.2026): Ansprache „du", verteiltes Wissen ohne Vorlesen, Ablauf für Einzelne */
  einzel?: boolean
  /** Schwierigkeit 1–5 (Standard 3 Vernetzung) */
  stufe?: EscapeStufe
  /** Ausgabe auf Papier: Umschläge (Standard) oder Suchmodus (alle Seiten gemischt) */
  ausgabe?: 'umschlag' | 'suche'
  /** Suchmodus: Ablenkerseiten mit typischen Fehlcodes (Standard an) */
  ablenker?: boolean
  /** Szenenbild zur Geschichte (Standard an) */
  bild?: boolean
  /** Logarithmen als Vorkenntnis freigegeben (sonst müssen Zeitpunkte durch Probieren/Tabellen lösbar sein) */
  logarithmus?: boolean
  /** Geschichte: eigene Quellentexte der Lehrkraft (haben Vorrang vor nachempfundenen Quellen der KI) */
  quellen?: string
}

/** Einstellungen eines Diktatblatts (Schritt 1) – Vor- und Nachbereitung nur, wenn die Lehrkraft sie wählt */
export interface DiktatSetup {
  form: DiktatForm
  /** Rechtschreibschwerpunkte (Mehrfachauswahl, Schlüssel aus DIKTAT_SCHWERPUNKTE; 26.11.2026) */
  schwerpunkte: string[]
  /** Eigener Schwerpunkt in Worten (frei) */
  eigenerSchwerpunkt?: string
  /** Wortzahl (0 = nach Klassenstufe) */
  woerter: number
  kommasDiktiert: boolean
  zaehlart: 'isb' | 'streng' | 'woerter'
  sechsAbProzent: number
  /** Gewählte Zusatzaufgaben (Schlüssel aus DIKTAT_ZUSATZ) */
  zusatz: string[]
}

export interface Sheet {
  id: string
  /** Niveaustufe bei getrennten Blättern */
  stars?: Stars
  label: string
  /**
   * Beobachtergruppe bei arbeitsteiliger Filmbeobachtung („A“, „B“ …).
   * Alle Gruppenfassungen haben dasselbe Layout und dasselbe Lernziel – unterschiedlich ist
   * nur der Beobachtungsauftrag. Das ist ausdrücklich so gefordert: Niemand soll am Blatt
   * ablesen können, dass er etwas anderes bekommen hat.
   */
  observerGroup?: string
  /**
   * Eigene Kopfzeile dieses Blattes – ersetzt `design.header.customText`. Für Dokumente mit
   * mehreren Fassungen (LZK „alle Fassungen"): Die Kopfzeile gehört sonst zum ganzen Dokument,
   * und auf jedem Blatt stand „Gruppe A" (Paket 6, 25.09.2026).
   */
  kopfzeile?: string
  blocks: WsBlock[]
  /**
   * Was die KI zur Seitenzahl sagt (Paket 7): geplante Zahl der Aufgaben- und Materialseiten,
   * bei Abweichung von der Vorgabe der Grund und Vorschläge. Die App prüft die tatsächliche
   * Seitenzahl selbst (didactics/seiten.ts) – auch wenn die KI eine Abweichung verschweigt.
   */
  seitenPlan?: SeitenPlan
}

/** Ein Vorschlag, die Seitenzahl dem Lernziel dienlich zu verringern oder zu erhöhen */
export interface SeitenVorschlag {
  richtung: 'weniger' | 'mehr'
  /**
   * Was zu tun ist – bestimmt, ob die App es mit einem Klick umsetzen kann:
   * hilfenAufKarten (lokal), materialKuerzen/zusammenlegen (Baustein überarbeiten),
   * vertiefung/sicherung/transfer (Aufgabe anfügen und von der KI schreiben lassen), sonstiges (nur Text),
   * schreibraumKnapper/bilderKleiner (lokal, 30.09.2026: Schreibraum bzw. Bilder um eine Stufe verringern).
   */
  art: 'hilfenAufKarten' | 'zusammenlegen' | 'materialKuerzen' | 'vertiefung' | 'sicherung' | 'transfer' | 'schreibraumKnapper' | 'bilderKleiner' | 'sonstiges'
  text: string
  /** Betroffener Baustein (Kennung) – bei Kürzen und Zusammenlegen */
  blockId?: string
  /** Aus den Faustregeln der App statt von der KI */
  lokal?: boolean
}

export interface SeitenPlan {
  /** Von der KI geplante Aufgaben- und Materialseiten (0 = keine Angabe) */
  geplant: number
  /** Grund einer Abweichung von der Vorgabe (leer = keine genannt) */
  grund: string
  vorschlaege: SeitenVorschlag[]
}

export type SheetType = 'erarbeitung' | 'uebung' | 'wiederholung' | 'lesetext' | 'hausaufgabe' | 'lernkontrolle'

export interface WorksheetMeta {
  /** KI-Kennzeichnung (Großprogramm 0.4): welche KI mitgewirkt hat – gesetzt beim Ablegen eines KI-Ergebnisses */
  ki?: import('@shared/kiKennzeichnung').KiHerkunft
  /** Sichtbarer KI-Vermerk: nur im Lösungsteil, überall oder aus (fehlt = Einstellung der App) */
  kiVermerk?: import('@shared/kiKennzeichnung').KiVermerk
  title: string
  subjectId: string
  subjectLabel: string
  topic: string
  learningGoals: string
  priorKnowledge: string
  /** Für Lerngruppe (13.10.2026): Vorwissen, Jahrgang und Wortschatz kamen aus ihr; `text` = übernommener Vorwissenstext */
  lerngruppe?: import('@shared/vorwissenLerngruppe').LerngruppeBezug
  /** Unterrichtsreihe, in die das Blatt gehört (21.12.2026): Abbild für die KI (generation/reiheKontext.ts) */
  reihe?: import('../generation/reiheKontext').ReiheBezug
  stateId: string
  schoolTypeId: string
  schoolTypeName: string
  grade: number
  courseLevel: CourseLevel
  languageMode: LanguageMode
  /** Bei Fremdsprachen: 1., 2. oder 3. Fremdsprache (für den GER-Vorschlag) */
  languageOrder: number
  cefrLevel: CefrLevel
  instructionsInGerman: boolean
  /**
   * Anrede der Lernenden, wenn sie NICHT aus Jahrgang und Schulform folgt (Paket 8b).
   * Nur die Lernzielkontrolle setzt sie – dort wählt die Lehrkraft die Stufe selbst.
   * Fehlt die Angabe, gilt `anredeFuerMeta` (didactics/anrede.ts).
   */
  anrede?: 'du' | 'sie'
  /**
   * Deutsch, Schwerpunkt Zuhoeren: welche Bauform.
   *
   * 'muendlich' ist die in den Bildungsstandards belegte Form (Zuhoeren - Mitschrift -
   * Zusammenfassung - Vortrag), 'schriftlich' die aus der Fremdsprachendidaktik uebertragene.
   * Fehlt die Angabe, gilt die belegte.
   */
  listeningMode?: ZuhoerenMode
  /** Angaben zur Schule (Name, Logo) auf diesem Blatt abdrucken (Vorgabe aus den Einstellungen) */
  showSchool?: boolean
  /** Form des Rollenspiels aus ROLE_PLAY_TYPES (leer = die KI wählt eine passende) */
  rolePlayType?: string
  /** Unsichtbarer KI-Test auf dem Schülerblatt (siehe shared/aiCanary.ts) */
  aiCanary?: boolean
  /**
   * Die Wörter des KI-Tests, wie die Lehrkraft sie eingegeben hat (durch Komma getrennt).
   *
   * Leer bedeutet: der Vorschlag des Programms. Die Lehrkraft wird beim Einschalten gefragt,
   * weil sie hinterher in den Abgaben danach sucht – und weil nur sie weiß, welches Wort im
   * eigenen Unterricht gerade ohnehin vorkommt.
   */
  aiCanaryWords?: string
  /**
   * „Farbe der Vorlage verwenden" (Paket 10a): true = die Akzentfarbe der Designvorlage statt
   * der Fachfarbe aus den Einstellungen. Fehlt = Fachfarbe.
   */
  vorlagenfarbe?: boolean
  /** Deckblatt als Seite 0 vor die Arbeitsblätter stellen */
  coverPage?: boolean
  /** Farbgebung des Deckblatts (id aus COVER_DESIGNS) – unabhängig vom Blattdesign */
  coverDesign?: string
  /** Sehr kurze Beschreibung für das Deckblatt */
  coverText?: string
  /** Erzeugtes Maskottchen als data:-URL; leer = mitgelieferte Zeichnung */
  coverImage?: string
  /**
   * Deckblatt, Paket 11 (Aufbau siehe render/deckblatt.ts): Start-Layout der Seitenvorschauen,
   * Kopf-Layout, Maskottchen, gewählte Seiten und die frei gezogene Anordnung.
   */
  coverLayout?: DeckblattLayout
  coverHead?: DeckblattKopf
  coverMascot?: DeckblattMaskottchen
  /** Tier bei `coverMascot: 'tier'` */
  coverAnimal?: DeckblattTier
  /** Von der KI gezeichnetes Tier (data:-URL); leer = mitgelieferte Zeichnung */
  coverAnimalImage?: string
  /** Eigenes Bild bei `coverMascot: 'bild'` (data:-URL) */
  coverOwnImage?: string
  /** Rahmen der Seitenvorschauen; fehlt = Polaroid bei der Pinnwand, sonst schlicht */
  coverFrame?: 'schlicht' | 'polaroid'
  /** Gewählte Seiten (Schlüssel aus `deckblattKandidaten`); fehlt = automatisch */
  coverPages?: string[]
  /** Von Hand angepasste Lage je Seite; fehlt = aus dem Start-Layout berechnet */
  coverArrangement?: DeckblattKarte[]
  /** Zeitangabe („45 Minuten") auf dem Deckblatt; fehlt = an (15.12.2026) */
  coverZeit?: boolean
  /**
   * Maskottchen nach Vorlage (15.12.2026): Rolle der Figur (fehlt = passend zum Material), die eigene Figur bei
   * `coverMascot: 'figur'`, und was zuletzt gezeichnet wurde (Rolle und Szene – für „Neu zeichnen" und Quellen).
   */
  coverRolle?: DeckblattRolle
  coverFigurId?: string
  coverGezeichnet?: { figurId: string; szene: string }
  /** Themenbild des Deckblatts „Themenbild" (Bild-KI, data:-URL); fehlt = gezeichneter Grund in der Fachfarbe */
  coverThemaBild?: string
  /** Gestaltung des Kopfes nur für dieses Blatt; fehlt = wie die Designvorlage (15.12.2026) */
  kopfStil?: KopfStil
  /**
   * Fach und Jahrgang in Kopf und Deckblatt abschalten (15.12.2026, Wunsch der Lehrkraft) – wie `ueberthemaAus`.
   * Fehlt = anzeigen.
   */
  fachAus?: boolean
  klasseAus?: boolean
  /**
   * Überthema im Kopf (Paket 11, shared/ueberthema.ts): von Hand eingetragen, abgeschaltet und
   * – nur zum Anzeigen – der Name des Themenbereichs.
   */
  ueberthema?: string
  ueberthemaAus?: boolean
  themenbereich?: string
  /** Fremdsprachen: Kompetenzschwerpunkt des Blattes ('mixed' = gemischt) */
  // 'interkulturell' (02.10.2026): eigener Schwerpunkt nur des Arbeitsblatts (didactics/interkulturalitaet.ts)
  skillFocus?: LanguageSkill | 'mixed' | 'interkulturell' | 'diktat'
  /**
   * Interkultureller Zusatzschwerpunkt (02.10.2026): setzt auf jeden Schwerpunkt auf; in der
   * Klassenarbeit der einzige Weg (integrativ). Siehe didactics/interkulturalitaet.ts.
   */
  interkulturell?: InterkulturSetup
  /** Schwerpunkt Sprechen: gewählte Teile des Blattes (didactics/sprechen.ts); fehlt = alle vier */
  sprechTeile?: import('../didactics/sprechen').SprechTeil[]
  /**
   * Hörverstehen: Die KI schreibt den Hörtext mit; vertont wird er auf Knopfdruck im
   * Reiter „Hörtexte". Nur sinnvoll, wenn eine Stimme (ElevenLabs) eingerichtet ist.
   */
  audioAi?: boolean
  /**
   * Fertiger Hörtext aus der Hörtext-App (12.12.2026, „In Arbeitsblatt verwenden“): Die KI schreibt keinen neuen Text,
   * die Aufgaben entstehen zu diesem Skript; Stimmen, Aufnahme und QR-Adresse kommen als Kopie in den Baustein. Nach dem
   * Erstellen entfernt.
   */
  hoertextVorlage?: HoertextVorlage
  /** Hörtextsorte aus LISTENING_FORMATS („auto" = die KI wählt eine passende) */
  audioFormat?: string
  /** Hörtext-App (16.12.2026): Geräusche ausdrücklich eingeschaltet – nur dann bekommt die KI die Regel für Geräusch-Zeilen */
  audioGeraeusche?: boolean
  /** Zahl der Hörtexte auf dem Blatt; die Aufgaben stehen nach Hörtext gruppiert */
  audioCount?: number
  /** Gewünschte Spieldauer je Hörtext in Sekunden (0 oder fehlend = nach GER-Niveau) */
  audioSeconds?: number
  /** Stärkere KI nur für den Hörtext: Anbieter und Modell ('' = wie eingestellt) */
  audioProvider?: AiProviderId
  audioModel?: string
  /**
   * Schwerpunkt Vokabeln: Wie die Wortschatzarbeit auf dem Blatt angelegt ist.
   * Ersetzt bei diesem Schwerpunkt die Frage nach Materialquellen.
   */
  vocabWork?: VocabWorkMode
  /** Zielwörter, die das Blatt aufbaut (leer = die KI wählt sie zum Thema) */
  vocabWords?: string
  /** Wortschatz früherer Units und Bände: So weit darf das Blatt sprachlich gehen. */
  knownVocab?: KnownVocab
  /**
   * Eigene Obergrenze für die Zahl der Zielwörter (0/fehlt = Empfehlung nach Jahrgang).
   * Wer bewusst mehr Wörter auf ein Blatt nimmt, trägt hier die gewünschte Zahl ein.
   */
  vocabMaxWords?: number
  /** Fremdsprachen: Den Lernenden eine Wortzahl vorgeben (Standard: aus) */
  wordLimit?: boolean
  /** Fremdsprachen: Umfang des Ausgangstextes in Wörtern (0 = automatisch nach GER-Niveau) */
  materialWords?: number
  /** Fremdsprachen: Textsorte, in der die Lernenden schreiben ('' = die KI wählt passend zur Situation) */
  studentTextType?: string
  /**
   * Schreibaufgabe: Inhaltspunkte zusaetzlich als Notizentabelle.
   *
   * Die amtlichen Abschlusspruefungen geben die Inhaltspunkte als Spiegelstrichliste vor;
   * eine zweispaltige Notizentabelle mit offenen Impulsen ist dort in keiner eingesehenen
   * Aufgabe belegt, im Unterricht aber verbreitet. Weil beides vertretbar ist, entscheidet
   * die Lehrkraft - und nicht die KI nach Gefuehl.
   */
  writingNotes?: boolean
  /**
   * Erwarteter Umfang des SCHÜLERTEXTES in Wörtern (0 = automatisch nach GER-Niveau).
   *
   * Der automatische Wert richtet sich allein nach dem Niveau: B1 ergibt 140 Wörter. Eine
   * Abschlussaufgabe der Klasse 10 verlangt aber eher 250–300. Der Wert steuert die Zahl der
   * Schreiblinien und den Erwartungshorizont – auf dem Blatt steht er nur, wenn `wordLimit`
   * eingeschaltet ist.
   */
  studentWords?: number
  /** Grammatik-Schwerpunkt: das behandelte Thema (frei eingetippt; ältere Blätter) */
  grammarTopic?: string
  /** Gewählte Grammatikthemen (Kennungen aus grammarTopics.ts) */
  grammarTopics?: string[]
  /** Gewählte Teilformen „thema/teilform" (Recherche 06.10.2026); leer = alle, die zur Lerngruppe passen */
  grammarTeilformen?: string[]
  /**
   * Unregelmäßige Verben (30.09.2026): Aufgaben aus der Verbliste des Lehrwerks bzw. der
   * Standardliste, die die App nach dem Ausformulieren anhängt (shared/verben). Fehlt = keine.
   */
  verbAufgabe?: import('../../../shared/verben/formate').VerbAufgabe
  /**
   * Spät beginnende Fremdsprache (Beginn in der Oberstufe).
   * Das Lernjahr ergibt sich sonst aus `languageOrder`; nur dieser Fall lässt sich damit
   * nicht ausdrücken, weil die Progression eine ganz eigene ist.
   */
  lateStartLanguage?: boolean
  /**
   * DaZ: erreichte Erwerbsstufe (0–6).
   * Sperrt Themen, die mehr als eine Stufe darüber liegen – solche Strukturen lassen sich
   * nicht verarbeiten, egal wie gut das Arbeitsblatt ist.
   */
  acquisitionStage?: number
  /** Hör- und Leseverstehen: gewählte Aufgabenformate (ids aus comprehensionFormats.ts) */
  comprehensionFormats?: string[]
  /**
   * NUR die gewählten Formate zum vorgegebenen Hör-/Sehtext bzw. Lesetext (02.10.2026, Wunsch der
   * Lehrkraft): keine Vorentlastung, keine weiterführende Aufgabe, nur die Verstehensaufgaben.
   */
  nurGewaehlteFormate?: boolean
  /**
   * Klassenarbeit (18.11.2026, Vorgabe der Lehrkraft): je Hör-/Lesetext GENAU EIN Aufgabenformat – jedes weitere
   * Format bekommt einen eigenen, neuen Text. Auf Arbeitsblättern bleibt es bei mehreren Formaten je Text.
   */
  einFormatJeText?: boolean
  /**
   * Fremdsprachen: Hilfsblatt mit nützlichen Ausdrücken und Wortschatz für die Lernenden.
   * 'aus' = keines · 'blatt' = eigenes Blatt am Ende · 'inline' = auf dem Aufgabenblatt.
   *
   * Ein eigenes Blatt lässt sich austeilen und liegen lassen, während die Aufgaben wechseln;
   * auf dem Aufgabenblatt spart es Papier und steht direkt bei der Aufgabe.
   */
  phraseSheet?: 'aus' | 'blatt' | 'inline'
  /**
   * Notenschlüssel für den Lösungsteil.
   *
   * Nur für Teile, die über PUNKTE bewertet werden. Teile mit eigener Teilnote – etwa die
   * Schreibkompetenz im Fach Englisch, die nach Inhalt und Sprache beurteilt wird – bekommen
   * keinen, weil ein Punkteschlüssel dort nichts aussagt.
   */
  gradeScale?: {
    thresholds?: number[]
    groups: { label: string; points: number }[]
    /**
     * Sekundarstufe II: Notenpunkte 0–15 statt Noten 1–6 (26.09.2026, `shared/notenpunkte.ts`).
     * `schwellen` = 16 Prozentwerte für 15 … 0 Punkte, `hinweis` = Rechtsgrundlage im Land.
     */
    punkte?: { schwellen: number[]; hinweis: string }
  }
  /**
   * Ein schmückendes Bild zulassen (Standard: ja, aber unter Bedingungen).
   * Die Bedingungen stehen in didactics/imageDesign.ts – abgeschaltet heißt: Jedes Bild auf
   * dem Blatt trägt Information, die eine Aufgabe braucht.
   */
  decorImage?: boolean
  /**
   * Piktogramme an Arbeitsanweisungen und Sozialformen (Standard: aus).
   * Bewusst nicht automatisch nach Jahrgang: Eine belegte Altersgrenze, ab der Symbole
   * überflüssig werden, gibt es nicht – das beurteilt die Lehrkraft für ihre Lerngruppe.
   */
  pictograms?: boolean
  /** Beobachtungsauftrag zu einem Film, Lernvideo oder Netzvideo (fehlt = keiner) */
  video?: VideoSetup
  /** Versuch mit Protokoll (29.09.2026, model/protokoll.ts) – fehlt = keiner */
  versuch?: VersuchSetup
  /** Diktat (Deutsch, 26.11.2026, didactics/diktat.ts) – fehlt = kein Diktatblatt */
  diktat?: DiktatSetup
  /** Escape Room (17.12.2026, didactics/escape.ts) – gesetzt = das Blatt entsteht als Rätselkette mit Codes */
  escape?: EscapeSetup
  /** Rollenspiel (18.12.2026, didactics/rollenspiel.ts) – gesetzt = das Material entsteht als Rollenspiel mit Rollenkarten */
  rollenspiel?: RollenspielSetup
  /** Geschichtserzählung (23.12.2026, didactics/erzaehlung.ts) – gesetzt = das Material entsteht als Geschichtserzählung mit Aufgaben */
  erzaehlung?: ErzaehlungSetup
  sheetType: SheetType
  /**
   * Vorgegebene Seitenzahl als Richtwert bzw. Untergrenze einer Spanne – 0 = automatisch, die
   * KI legt sie selbst fest (Paket 7, didactics/seiten.ts). Ältere Blätter haben hier noch ihre
   * Zahl und behalten damit ihre Vorgabe.
   */
  pages: number
  /** Obergrenze einer Seitenspanne („2–3 Seiten"); fehlt oder ≤ `pages` = genaue Zahl */
  pagesBis?: number
  /**
   * Gewünschte Zahl der Aufgaben auf dem Blatt (0 oder fehlend = Richtwert nach Jahrgang).
   *
   * Zwei verschiedene Größen, deshalb zwei Felder: `taskCount` zählt AUFGABENBLÖCKE,
   * `itemCount` die Fragen INNERHALB einer Verstehensaufgabe. „Sechs Aufgaben" heißt bei
   * einem Grammatikblatt etwas anderes als bei einem Hörverstehensblatt.
   */
  taskCount?: number
  /** Obergrenze einer Spanne „5–10 Aufgaben" (18.11.2026); fehlt oder ≤ `taskCount` = genaue Zahl */
  taskCountBis?: number
  /** Hör-/Leseverstehen: Zahl der Fragen JE Text (0 oder fehlend = Richtwert nach Niveau) */
  itemCount?: number
  /** Obergrenze einer Spanne „5–10 Fragen" (18.11.2026); fehlt oder ≤ `itemCount` = genaue Zahl */
  itemCountBis?: number
  minutes: number
  socialForms: SocialForm[]
  differentiation: {
    levels: 1 | 2 | 3
    mode: 'separate' | 'combined'
    /** Ein Niveau: Schwierigkeit des Blattes (fehlt = jahrgangsgemäß, „mittel/mittel") */
    schwierigkeit?: Stufe
    /** Getrennte Fassungen: Schwierigkeit je ★ (fehlt = ★ grundlegend, ★★ mittel, ★★★ anspruchsvoll) */
    stufen?: Partial<Record<Stars, Stufe>>
  }
  answerKey: boolean
  sheetNumber: string
  /** auto = Internet (KI-geprüft), sonst KI-Bild; web = nur Internet; ai = nur KI-Bilder; placeholder = selbst wählen */
  /**
   * Korrekturrand neben den Schreiblinien.
   *
   * Die Linien enden dann vor dem rechten Rand, und eine senkrechte Linie trennt den
   * Streifen ab, in den die Lehrkraft beim Korrigieren schreibt. Gewünscht am 24.09.2026 –
   * einstellbar am fertigen Blatt, weil sich erst dort zeigt, ob der Platz gebraucht wird.
   */
  correctionMargin?: boolean
  /**
   * Klausur der Oberstufe (27.09.2026): Formhinweise („Anrede und Grußformel verwenden") und
   * Notizentabellen der Schreibaufgaben werden nicht gezeigt – Textsortenkompetenz ist Teil der
   * Leistung. Gesetzt von der Klassenarbeit (generateExam.ts, worksheetMetaFor).
   */
  ohneSchreibhilfen?: boolean
  /**
   * Hilfen für Lernende bei Schreib- und Sprachmittlungsaufgaben (01.10.2026): die Rahmenzeile
   * „Adressat · Textsorte · Zweck", die inhaltlichen Teilpunkte, Notizentabelle und Formhinweise.
   *
   * Fehlt der Wert, bleibt es beim bisherigen Verhalten (Arbeitsblatt: Hilfen sichtbar). `false`
   * blendet sie auf dem Schülerblatt aus – sie stehen dann im Erwartungshorizont. Die
   * Klassenarbeit setzt `false`, solange die Lehrkraft sie nicht ausdrücklich einschaltet:
   * In den amtlichen Aufgabenformaten (NI, NRW, IQB) stehen Situation, Adressat und Auftrag im
   * Fließtext der Aufgabe, ohne Kasten und ohne Unterpunkte.
   */
  lernhilfen?: boolean
  /**
   * Notizrand neben den Materialtexten.
   *
   * Wunsch der Lehrkraft (24.09.2026): „fuege oben ausserdem eine option (wie beim
   * korrekturrand) hinzu, mit der man neben den materialien (texten) einen geeigneten rand
   * fuer notizen hinzufuegen kann."
   *
   * Beim Arbeiten mit einer Quelle wird am Rand mitgeschrieben – Gliederung, Stichworte,
   * Fragen. Ohne Platz dafuer landet das zwischen den Zeilen und ist spaeter unlesbar.
   */
  notesMargin?: boolean
  /**
   * Fußnoten oder Endnoten (01.10.2026, Blattoptionen – nur angeboten, wenn ein Material
   * Anmerkungen hat): `fussnoten` = unten auf der Seite des markierten Worts, sonst gesammelt
   * am Ende des Materials (didactics/anmerkungen.ts).
   */
  anmerkungen?: 'fussnoten' | 'endnoten'
  /** Quellenanhang „Quellen und Urheberrecht" als letzte Seite (05.10.2026, render/quellenAnhang.ts) */
  quellenanhang?: boolean
  /**
   * Seitenzahl nur für das Schülermaterial (16.12.2026): Hilfekarten und Bildnachweise/Quellenverzeichnis zählen nicht
   * mit und tragen ihren Namen statt „Seite x / y" (Vorschau, PDF, Word). Fehlt = an; `false` = alle Seiten zählen.
   */
  seitenzahlNurMaterial?: boolean
  /**
   * eduki-Modus (15.12.2026, nur freigeschaltete Konten – render/eduki.ts): ohne Schulname und Logo, Quellenverzeichnis
   * mit Urhebervermerk `autor` und Nutzungshinweis nach den eduki-Bedingungen statt „nicht kommerziell".
   */
  eduki?: { autor: string }
  /**
   * Illustrationen (Maskottchen) auf diesem Blatt (26.09.2026): `an` ausdrücklich gewählt,
   * sonst nach dem Jahrgang (Einstellung „bis Klasse"); `maskottchenId` = Figur, sonst Standard.
   */
  illustrationen?: { an?: boolean; maskottchenId?: string }
  imageSource: WorksheetImageSource
  /**
   * Wie viele Bilder das Blatt tragen soll.
   *
   * Der Prompt rät von Bildern eher ab („ein Blatt ohne Bild ist besser als eines mit einem
   * überflüssigen") – das ist didaktisch richtig, führte aber dazu, dass oft GAR KEIN Bild
   * vorgeschlagen wurde, obwohl die Lehrkraft eines wollte. Die Suche und die KI-Erzeugung
   * liefen dann ins Leere: Es gab schlicht keinen Bedarf zu füllen.
   *
   * 'auto' = wie bisher, die KI entscheidet. 'min1' = mindestens ein lernwirksames Bild je
   * Seite. 'keine' = kein Bild.
   */
  imageAmount?: 'auto' | 'min1' | 'keine'
  /** Niveau-Sternchen (★/★★/★★★) auf den Blättern anzeigen (fehlt = ja) */
  showLevelMarks?: boolean
  /**
   * Sprache der festen Beschriftungen auf dem Blatt (Name, Klasse, Datum, Kopfzeile).
   * Fehlt = Deutsch. Englischarbeiten setzen hier 'en', damit auch PDF und Word
   * durchgehend englisch beschriftet sind.
   */
  labelLanguage?: KopfSprache
  /** Wortanzahl unter Materialtexten in der Fremdsprache (true) bzw. auf Deutsch (false); fehlt = wie labelLanguage (10.12.2026) */
  wortzahlFremd?: boolean
  /**
   * Wort hinter dem Titel im Lösungsteil („– Lösungen"). Fehlt = „Lösungen". Die
   * Klassenarbeit setzt „Erwartungshorizont" – das ist dort der Fachbegriff, auch in
   * Englischarbeiten, denn der Lösungsteil ist für die Lehrkraft (Paket 6, 25.09.2026).
   */
  loesungsBegriff?: string
  /** Originalquellen (Text- und Bildquellen aus frei zugänglichen Archiven); fehlt = automatisch */
  originalSources?: OriginalSourcesMode
  /**
   * Abiturbezogene Uebungsaufgabe bzw. Uebungsklausur (Jahrgang 12/13).
   *
   * Wunsch der Lehrkraft (24.09.2026): Bei der Auswahl des 12./13. Jahrgangs soll sich der
   * Schritt „Thema & Lerngruppe" per Knopfdruck so umstellen lassen, dass sich an
   * Abituraufgaben angelehnte Uebungsaufgaben und Uebungsklausuren entwerfen lassen.
   *
   * Die Typen stehen hier als einfache Zeichenketten und nicht als Verweis auf
   * `didactics/abitur.ts`: Sonst entstuende ein Ringschluss zwischen Modell und Didaktik.
   */
  abitur?: AbiturVorgaben
  /**
   * Bilingualer Sachfachunterricht: Das Sachfach wird in einer Fremdsprache unterrichtet.
   *
   * Fehlt = einsprachig deutsch. Siehe `didactics/bilingual.ts`; die Form steht dabei, weil
   * mehrere Länder die Bewertung davon abhängig machen.
   */
  bilingual?: BilingualVorgaben
  /**
   * Tipp- und Hilfekarten zu den anspruchsvollen Aufgaben anlegen (fehlt = ja).
   * Sie stehen auf einer eigenen Schlussseite, nicht zwischen den Aufgaben.
   */
  helpCards?: boolean
  /** Tafelbild zur Sicherung gleich mit erstellen */
  boardPlan?: boolean
  /** Überschriebene Profilwerte */
  overrides: {
    afbMix?: AfbMix
    fontPt?: number
    scaffolding?: 'hoch' | 'mittel' | 'gering'
  }
  /** Hinweis der KI an die Lehrkraft (z. B. Thema passt schlecht zum Jahrgang) */
  teacherNote: string
}

/**
 * Angaben zum Film oder Video, die die Lehrkraft vor der Erstellung macht.
 *
 * Die KI kann das Video nicht ansehen. Sie schreibt die Aufgaben aus ihrem Wissen über den
 * genannten Titel – und liegt dabei umso sicherer, je bekannter der Film ist. Bei einem
 * beliebigen Netzvideo weiß sie nichts; deshalb gibt es `summary`, und deshalb steht auf der
 * Lehrerseite immer der Hinweis, die Lösungen am Video zu prüfen.
 */
export interface VideoSetup {
  /** Titel des Films oder Videos, unter dem es zu finden ist */
  title: string
  /** Adresse; nur daraus entsteht ein QR-Code */
  url: string
  kind: VideoKind
  /** Plattform oder Herkunft (YouTube, Mediathek, Medienzentrum, DVD) */
  platform: string
  /** Gesamtlaufzeit in Minuten (0 = unbekannt) */
  minutes: number
  /** Gezeigter Abschnitt als Zeitmarken, z. B. „12:40–18:10“ */
  section: string
  /** Eigene Inhaltsangabe oder ein Transkript – macht die Aufgaben belastbar */
  summary: string
  /** Was während des Sehens verlangt wird ('auto' = nach Videoart) */
  during: ViewingDuring
  /** Zeitmarken auch auf dem Schülerblatt (Vorgabe: aus – sie veralten mit der Fassung) */
  timecodesOnSheet?: boolean
  /** Zahl der Beobachtergruppen bei arbeitsteiliger Beobachtung (0 oder 1 = keine) */
  groups: number
  /** Fremdsprachen: Untertitel */
  subtitles?: SubtitleMode
  /**
   * Filminhalt absichern (24.12.2026, abgestimmt): eingelesene Untertiteldatei (SRT/VTT) als „[m:ss] Text",
   * die Szenenliste aus den Quellen und ob die Lehrkraft sie bestätigt hat – erst dann entsteht das Blatt.
   */
  untertitel?: { name: string; text: string }
  /** Sequenzprotokoll, das Gemini aus der Filmdatei geschrieben hat */
  filmprotokoll?: { name: string; text: string }
  szenenliste?: FilmSzenenliste
  szenenBestaetigt?: boolean
}

/** Szenenliste eines Films: Grundlage aller Aufgaben und Lösungen zum Film (filmSzenen.ts) */
export interface FilmSzenenliste {
  /** Eine Zeile je Szene in Filmreihenfolge: „3. [12:40] Ort – Figuren: Geschehen (U, Q1)" – die Lehrkraft kann sie ändern */
  text: string
  quellen: { nr: string; titel: string; url?: string; art: 'untertitel' | 'lehrkraft' | 'netz' | 'datei' | 'wissen' }[]
  /** Widersprüche zwischen Quellen, Lücken, verworfene Angaben */
  hinweise: string[]
  /** Nur aus dem Wissen der KI (keine Quelle gefunden) */
  ungeprueft?: boolean
  /** Titel|Abschnitt|Quellenstand, für den die Liste gebaut wurde – ändert sich etwas, ist sie veraltet */
  fuer: string
}

export type OriginalSourcesMode = 'auto' | 'on' | 'off'

/**
 * Anlage der Wortschatzarbeit (Schwerpunkt „Vokabeln").
 * Die Stufen folgen dem fachdidaktischen Dreischritt Semantisierung – Festigung – Anwendung.
 */
export type VocabWorkMode = 'introduce' | 'practise' | 'apply' | 'revise' | 'check'

export type WorksheetImageSource = 'auto' | 'web' | 'ai' | 'placeholder'

export interface SourceMaterial {
  id: string
  fileName: string
  kind: 'pdf' | 'docx' | 'image' | 'text' | 'web' | 'video'
  /** Internetadresse, wenn das Material von dort stammt (Webseite oder Video) */
  url?: string
  text: string
  format: 'plain' | 'html'
  pageImages: string[]
  pageCount: number
  pagesRead: number[]
  useAsBasis: boolean
  embedImage: boolean
  /**
   * Als Schulbuchseiten erkannt (Phase 6b, 05.10.2026): `text` enthält dann nur, was verwiesen bzw.
   * übernommen wird; Seitenbilder gehen weder an die KI noch aufs Blatt.
   */
  schulbuch?: import('../../../shared/schulbuch/schulbuch').Schulbuch
}

export interface OutlineItem {
  id: string
  type: WsBlockType
  purpose: string
  afb?: Afb
  operator: string
  socialForm: SocialForm
  stars?: Stars
  answerKind: AnswerKind
}

export interface Outline {
  title: string
  learningGoals: string[]
  minutes: number
  teacherNote: string
  /**
   * Unterrichtseinheit, die die KI beim Planen nennt (27.09.2026) – Wortlaut eines vorhandenen
   * Themenbereichs, wenn einer passt. Wird zum Überthema des Blattes und ordnet es dem
   * Themenbereich zu (shared/themenVorschlag.ts).
   */
  ueberthema?: string
  /**
   * Digitale Bearbeitung (08.10.2026): Aufgaben nacheinander freischalten – von der KI vorgeschlagen, wenn die
   * Aufgaben am selben Material aufeinander aufbauen (nennen → erklären → beurteilen), nicht bei Stationen oder
   * Wahlaufgaben. Die Unterrichtsreihe übernimmt beides in den Schritt (`inhalt.schrittweise`), die Lehrkraft ändert es.
   */
  schrittweise?: boolean
  schrittweiseGrund?: string
  items: OutlineItem[]
}

export interface Worksheet {
  version: 1
  meta: WorksheetMeta
  design: DesignTemplate
  outline: Outline | null
  sheets: Sheet[]
  sources: SourceMaterial[]
  createdAt: string
  /** Optionales Tafelbild für die Lehrkraft (ältere Blätter haben nur dieses) */
  board?: BoardPlan | null
  /**
   * Je gewähltem Tafelformat ein eigenes Tafelbild.
   * Eine Mitteltafel und ein 16:9-Display fassen Unterschiedliches – ein Bild für beide
   * wäre für eines von beiden falsch geplant.
   */
  boards?: BoardPlan[]
  /** Stundenverlauf für die Lehrkraft (Großprogramm 0.4, F4) – erscheint nie auf den Blättern */
  stundenverlauf?: import('../../../shared/stundenverlauf/stundenverlauf').Stundenverlauf
  /**
   * Im Netz gefundener Originaltext, der als Ausgangsmaterial dient.
   *
   * Er wird beim Planen beschafft und von der App SELBST als Baustein eingesetzt – die KI
   * bekommt ihn nur zu lesen. Sie dürfte ihn nicht abschreiben: Ein Sprachmodell, das einen
   * Text „wiedergibt", ändert dabei Kleinigkeiten, und auf dem Blatt stünde das dann mit
   * Quellenangabe da wie ein Zitat.
   */
  originalMaterial?: OriginalMaterialAblage
}

/** Das beschaffte Originalmaterial, wie es in der Datei gespeichert wird. */
export interface AbiturVorgaben {
  an: boolean
  /** grundlegendes oder erhoehtes Anforderungsniveau */
  niveau: 'gA' | 'eA'
  /** Kennung einer Aufgabenart aus dem Fachprofil */
  aufgabenart: string
  /** Fremdsprachen: welcher Pruefungsteil geuebt wird */
  pruefungsteil?: string
  /**
   * Uebungsklausur statt einzelner Uebungsaufgabe.
   *
   * Der Unterschied ist nicht der Umfang, sondern die Vollstaendigkeit: Eine Uebungsklausur
   * bildet die Pruefungssituation nach – mit Auswahlmoeglichkeit, Zeitangabe, Hilfsmitteln
   * und Erwartungshorizont mit Bewertungsraster.
   */
  klausur: boolean
}

/**
 * Die drei Formen, die die KMK unterscheidet („Konzepte für den bilingualen Unterricht",
 * Beschluss vom 17.10.2013, Kap. 1.5):
 *
 * - `zug`: bilingualer Zug, Zweig oder Bildungsgang – durchgehend, meist mehrere Sachfächer
 * - `sachfach`: durchgängiger bilingualer Sachfachunterricht, „über mindestens ein Schuljahr"
 * - `modul`: bilinguale Module, „kürzere bilinguale Sequenzen"
 *
 * Die Form steht hier, weil sie die Bewertung ändert: In Thüringen steht sie bei Modulen
 * ausdrücklich „nicht im Vordergrund", und „für den Schüler darf aufgrund von Sprachproblemen
 * kein Nachteil bei der Leistungsbewertung entstehen".
 */
export type BilingualForm = 'zug' | 'sachfach' | 'modul'

export interface BilingualVorgaben {
  an: boolean
  /** Sprachcode der Arbeitssprache, z. B. „en" */
  sprache: string
  /** Anzeigename der Arbeitssprache, z. B. „Englisch" */
  spracheLabel: string
  form: BilingualForm
  /**
   * Nur in Prüfungen (Klassenarbeit): In welcher Sprache die Aufgaben stehen. Entscheidung der
   * Lehrkraft (25.09.2026): wählbar, Standard Arbeitssprache – reine Fremdsprache unterschätzt
   * die Sachleistung (Canz u. a. 2021), Mischformate sind amtlich gedeckt (Rheinland-Pfalz).
   */
  pruefsprache?: Pruefsprache
  /**
   * Das Blatt ist Teil einer Prüfung. Dann liegt das Glossar der Arbeit EINMAL als Hilfsmittel
   * bei, statt in jedem Teil als Baustein zu entstehen. Setzt die Klassenarbeit selbst.
   */
  pruefung?: boolean
}

export type Pruefsprache = 'ziel' | 'gemischt' | 'deutsch'

export interface OriginalMaterialAblage {
  titel: string
  urheber?: string
  url: string
  /** der gekürzte Wortlaut */
  text: string
  /** vollständige Quellenangabe (§ 63 UrhG) */
  quellenangabe: string
  /** sichtbarer Änderungshinweis (§ 62 Abs. 5 UrhG), ggf. leer */
  hinweis: string
  /** Kürzungsprotokoll für den Lehrkraftteil */
  protokoll: string[]
  /** einordnende Sätze der Lehrkraft – NICHT Teil des Zitats */
  vorbemerkung?: string
  /** false, wenn die Prüfung einen Eingriff am Wortlaut gefunden hat */
  wortlautGeprueft: boolean
  /** Einleitungssatz über dem Text (siehe `TextBlock.intro`) */
  einleitung?: string
  einleitungFundstellen?: { angabe: string; url: string }[]
  /** Zuschnitt aus dem Original – für den Zauberstab */
  zuschnitt?: TextZuschnitt
  /** Worthilfen, geprüft: Jeder Begriff steht im Text */
  worthilfen?: { term: string; explanation: string }[]
}

export type BoardLayout = 'columns' | 'flow' | 'cluster'

export interface BoardSection {
  heading: string
  points: string[]
  /** Feld der Tafel: links Aufgabe, Mitte Erarbeitung, rechts Merksatz */
  field?: BoardField
  /** Wird dieser Bereich ins Heft übertragen? Nur der Kern gehört hinein. */
  toNotebook?: boolean
  /** Aus welchen Aufgaben die Inhalte stammen, z. B. „Aufgabe 1, 2b“ */
  fromTasks: string
  /** Skizze, die die Lehrkraft dazuzeichnet (z. B. Kräftepfeile, Zahlenstrahl, Kartenskizze) */
  sketch?: string
}

export interface BoardStep {
  /** z. B. „Ergebnisse von Aufgabe 1 vergleichen“ */
  phase: string
  /** Impuls oder Frage der Lehrkraft */
  impulse: string
  /** Erwartete Schülerbeiträge, die an die Tafel kommen */
  expected: string
}

/** Tafelbild zur Ergebnissicherung – wird im Unterrichtsgespräch aus dem Vergleich der Aufgaben entwickelt. */
export interface BoardPlan {
  title: string
  /** Vergleich nebeneinander, Ablauf/Ursache-Wirkung oder zentraler Begriff mit Aspekten */
  layout: BoardLayout
  /** Fläche, für die dieses Tafelbild gezeichnet ist – eine Tafel ist breiter als hoch */
  format?: BoardFormat
  /** Strukturform aus BOARD_STRUCTURES */
  structure?: string
  /** Warum diese Strukturform zum Inhalt passt */
  structureReason?: string
  sections: BoardSection[]
  /** Merksatz / zentrales Ergebnis */
  conclusion: string
  steps: BoardStep[]
  /**
   * Tafelbild aus der Pipeline der Tafelbild-App (28.11.2026): gezeichnete Tafel als Bild, dazu der Verweis auf das
   * Dokument in „Meine Tafelbilder" (dort bearbeiten). Fehlt es: älteres Text-Tafelbild (Bereiche mit Stichpunkten).
   */
  bild?: {
    dataUrl: string
    tafelbildId: string
    format: string
    seitenverhaeltnis: number
    /** Zeichenstand (TAFEL_BILD_STAND); älter → beim Öffnen ohne KI neu gezeichnet. Fehlt = vor 0.4.362 */
    stand?: number
  }
}
