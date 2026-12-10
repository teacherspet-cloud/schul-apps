/**
 * Datenmodell für Klassenarbeiten.
 *
 * Eine Klassenarbeit besteht aus mehreren Teilen (z. B. Leseverstehen, Sprachmittlung, Schreiben
 * bzw. Quellenanalyse und Urteilsaufgabe). Jeder Teil hat ein Aufgabenformat aus dem Katalog,
 * eine Punktzahl und eine Zeitplanung; die Aufgaben selbst sind dieselben Bausteine wie im
 * Arbeitsblatt, damit Darstellung, Seitenumbruch und Export wiederverwendet werden können.
 */
import type { DesignTemplate } from '@shared/design'
import type { AiProviderId, CefrLevel } from '@shared/types'
import type { AfbMix } from '../../arbeitsblatt/didactics/ageBands'
import type { CourseLevel } from '../../arbeitsblatt/didactics/schoolProfiles'
import type { BilingualVorgaben, WsBlock } from '../../arbeitsblatt/model/types'
import type { KnownVocab } from '../../../shared/knownVocab'
import type { StoffQuelle } from '../../../shared/files/stoffQuelle'

/** Fächer, die das Modul zunächst abdeckt */
// Seit Phase G (Großprogramm 0.4) in model/faecher.ts – hier weitergereicht
import { eigeneTeilnoteLabel, istAlteSprache, type ExamSubjectId } from './faecher'
export type { ExamSubjectId }

/**
 * Welcher Note ein Teil zugerechnet wird.
 * In Niedersachsen erhält der Schreibteil eine eigenständige Note; die übrigen geprüften
 * Kompetenzen ergeben zusammen die zweite Note.
 */
export type GradeGroup = 'writing' | 'other'

/**
 * Ausführlichkeit des Erwartungshorizonts:
 * kurz = Stichpunkte der erwarteten Inhalte,
 * ausfuehrlich = vollständig ausformulierte Musterlösung,
 * raster = Stichpunkte plus Bewertungsraster mit Punkten je Kriterium,
 * ausfuehrlichRaster = ausformulierte Musterlösung plus Bewertungsraster
 *          (bei Schreiben und Sprachmittlung getrennt nach Inhalt und Sprache).
 *
 * Die vierte Stufe kam am 26.09.2026 auf Wunsch der Lehrkraft hinzu; „raster" war bis dahin
 * Musterlösung UND Raster und ist jetzt die knappe Form mit Raster, damit sich die vier Stufen
 * unterscheiden.
 */
export type AnswerKeyDetail = 'kurz' | 'ausfuehrlich' | 'raster' | 'ausfuehrlichRaster'

export const ANSWER_KEY_DETAILS: { value: AnswerKeyDetail; label: string; description: string }[] = [
  { value: 'kurz', label: 'Knapp', description: 'Stichpunkte der erwarteten Inhalte je Aufgabe.' },
  { value: 'ausfuehrlich', label: 'Ausformuliert', description: 'Vollständige Musterlösung, wie sie eine gute Arbeit enthielte.' },
  {
    value: 'raster',
    label: 'Knapp mit Bewertungsraster',
    description: 'Stichpunkte der erwarteten Inhalte und Raster mit Punkten je Kriterium – bei Schreiben und Sprachmittlung getrennt nach Inhalt und Sprache.'
  },
  {
    value: 'ausfuehrlichRaster',
    label: 'Ausformuliert und Bewertungsraster',
    description: 'Vollständige Musterlösung und Raster mit Punkten je Kriterium – bei Schreiben und Sprachmittlung getrennt nach Inhalt und Sprache.'
  }
]

/** Geplanter Teil einer Arbeit (ein Aufgabenformat aus dem Katalog) */
export interface ExamPart {
  id: string
  /** Kennung aus dem Formatkatalog (formats.ts) */
  formatId: string
  /** Überschrift auf der Arbeit, z. B. „Part 1: Reading comprehension“ */
  label: string
  /** Kompetenzbereich, der geprüft wird */
  competence: string
  /** Anteil an der ganzen Arbeit in Prozent */
  weight: number
  /** aus dem Anteil errechnete Punktzahl */
  points: number
  minutes: number
  /** Note, zu der dieser Teil zählt */
  gradeGroup: GradeGroup
  /**
   * Produktive Teile (Schreiben, Sprachmittlung) werden in Inhalt und Sprache geteilt:
   * üblich sind 40 % Inhalt und 60 % Sprache. Leer bei rezeptiven Teilen.
   */
  contentShare?: number
  /** Verteilung der Anforderungsbereiche in diesem Teil */
  afbMix: AfbMix
  /** Hör-/Leseverstehen: gewählte Aufgabenformate (ids aus comprehensionFormats.ts) */
  formats?: string[]
  /**
   * Hör-/Leseverstehen: Zahl der abgefragten Items (0 oder fehlend = nach Niveau).
   *
   * Bei rezeptiven Teilen zählt ein Item einen Punkt – deshalb bestimmt diese Zahl zugleich
   * die Punktzahl des Teils. Das ist Prüfungspraxis: Ein Item ist die kleinste bewertete
   * Einheit, und Teilpunkte auf ein Ankreuzitter zu verteilen ergibt keinen Sinn.
   */
  items?: number
  /**
   * Nähere Vorgaben der Lehrkraft für diesen Teil, frei formuliert –
   * z. B. „Der Text handelt von einem Schüleraustausch" oder „Aufgabe zum past perfect".
   */
  notes?: string
  /**
   * Operatoren aus der Liste des Landes (KC), mit denen die Aufgaben dieses Teils gestellt werden –
   * verbindlich, je Operator mindestens eine Aufgabe (10.11.2026, Wunsch der Lehrkraft). Leer = KI wählt.
   */
  operatoren?: string[]
  /** Produktive Teile: Textsorte, in der die Lernenden schreiben ('' = die KI wählt passend) */
  studentTextType?: string
  /** Fremdsprachen, Schreibteil: ausdrücklich mitgeprüfte Grammatik (29.09.2026, didactics/schreibGrammatik.ts) */
  grammatik?: import('../didactics/schreibGrammatik').SchreibGrammatik
  /** Sprechprüfung (01.10.2026, generation/sprechpruefung.ts): Gruppengröße, Kartensätze, Zeiten, Material */
  sprechen?: import('../../../shared/sprechen/laender').SprechSetup
  /** Sprechprüfung: die erzeugten Karten und Inhalte des Prüferbogens – daraus entstehen die Bausteine */
  sprechDaten?: import('../generation/sprechpruefung').SprechDaten
  /** Rechtschreibteil als Diktat (26.11.2026, arbeitsblatt/didactics/diktat.ts) – fehlt = kein Diktat */
  diktat?: import('../../arbeitsblatt/model/types').DiktatSetup
  /** Material und Aufgaben des Teils – bei mehreren Fassungen die der Fassung A */
  blocks: WsBlock[]
  /**
   * Bausteine der weiteren Fassungen: [0] = Fassung B, [1] = Fassung C.
   *
   * Fassung A bleibt bewusst in `blocks`. So bleibt jede bis 25.09.2026 gespeicherte Arbeit
   * (eine Fassung) unverändert gültig, und alles, was nur eine Fassung kennt – Hörtexte,
   * Glossar, Bibliotheksübersicht –, arbeitet weiter mit `blocks`. Aufbau, Punkte, Zeit und
   * Anteile des Teils gelten für ALLE Fassungen gleich; nur Material und Aufgaben sind je
   * Fassung verschieden (siehe model/fassungen.ts).
   *
   * Übernommenes Material (derselbe Hörtext, dieselbe Quelle) steht in jeder Fassung mit
   * DERSELBEN id – eine Änderung daran gilt in allen Fassungen.
   */
  weitereFassungen?: WsBlock[][]
}

/** Eine der Arbeit zugeordnete Vokabelliste */
export interface ExamVocab {
  /** id der gespeicherten Liste */
  id: string
  name: string
  /** Wort, Übersetzung, Wortart und der Beispielsatz des Lehrwerks */
  words: { term: string; translation: string; pos?: string; example?: string }[]
  /** Wortschatz früherer Units und Bände – so weit darf die Arbeit sprachlich gehen */
  known?: KnownVocab
}

export interface ExamMeta {
  /** KI-Kennzeichnung (Großprogramm 0.4): welche KI mitgewirkt hat – gesetzt beim Ablegen eines KI-Ergebnisses */
  ki?: import('@shared/kiKennzeichnung').KiHerkunft
  /** Sichtbarer KI-Vermerk: nur im Lösungsteil, überall oder aus (fehlt = Einstellung der App) */
  kiVermerk?: import('@shared/kiKennzeichnung').KiVermerk
  /**
   * „Farbe der Vorlage verwenden" (Paket 10a): true = die Akzentfarbe der Designvorlage statt
   * der Fachfarbe aus den Einstellungen. Fehlt = Fachfarbe.
   */
  vorlagenfarbe?: boolean
  /** Überthema im Kopf (Paket 11, shared/ueberthema.ts): eigener Eintrag; leer = der Themenbereich */
  ueberthema?: string
  /** true = kein Überthema auf diesem Material */
  ueberthemaAus?: boolean
  title: string
  subjectId: ExamSubjectId
  subjectLabel: string
  topic: string
  /** Inhalte der Unterrichtseinheit, auf die sich die Arbeit bezieht */
  content: string
  /** Bilingualer Sachfachunterricht (nur Geschichte) – siehe arbeitsblatt/didactics/bilingual.ts */
  bilingual?: BilingualVorgaben
  stateId: string
  schoolTypeId: string
  schoolTypeName: string
  grade: number
  courseLevel: CourseLevel
  /** nur Fremdsprachen */
  cefrLevel: CefrLevel
  /** Französisch/Spanisch: 2. oder 3. Fremdsprache (GER-Vorschlag); fehlt = 2, Englisch immer 1 */
  languageOrder?: number
  /** Grammatikthema, falls die Arbeit einen Grammatikteil enthält */
  grammarTopic: string
  /**
   * Fremdsprachen: zugeordnete Vokabeln, die in der Arbeit vorkommen dürfen.
   * Sie stammen aus den in der App gespeicherten Vokabellisten.
   */
  vocab: ExamVocab[]
  /** Bearbeitungszeit in Minuten */
  minutes: number
  /** Gesamtpunktzahl */
  points: number
  /**
   * Gewichtung der Anforderungsbereiche, von der Lehrkraft gesetzt (10.11.2026). Fehlt sie, gilt der
   * Vorschlag des Lerngruppen-Profils (Oberstufe 30 / 40 / 30). Geht als Vorgabe in jeden Teil-Auftrag.
   */
  afbMix?: AfbMix
  /** Erlaubte Hilfsmittel (z. B. „einsprachiges Wörterbuch“) */
  aids: string
  /**
   * Bezeichnung des Leistungsnachweises (29.09.2026: „automatisch nach Land/Fach, änderbar") –
   * fehlt sie, gilt der Vorschlag für Land, Schulform, Fach und Jahrgang (model/nachweise.ts).
   */
  nachweis?: string
  /** Bayern, Gymnasium: Ausbildungsrichtung der Klasse (29.09.2026) – macht den Vorschlag Schulaufgabe/Kurzarbeit eindeutig */
  ausbildungsrichtung?: import('./nachweise').ByZweig
  /** Latein, Griechisch: Wortzahl und Grenze der Fehlerquote für die Übersetzung (model/fehlerquote.ts) */
  uebersetzung?: import('./fehlerquote').Fehlerquote
  /** Mathematik: Teil A ohne Hilfsmittel, eigene Abgabe (Voreinstellung an) */
  hilfsmittelfreierTeil?: boolean
  /** Informatik: Bearbeitung am Rechner statt auf Papier */
  amRechner?: boolean
  /** Naturwissenschaften: Versuch mit Protokoll (arbeitsblatt/model/protokoll.ts) */
  versuch?: import('../../arbeitsblatt/model/protokoll').VersuchSetup
  /**
   * Fremdsprachen: Formulierungshilfen zur Schreibaufgabe auf dem Arbeitsblatt der Arbeit.
   *
   * Standardmäßig AUS. In keiner der eingesehenen amtlichen Abschlussprüfungen (Bayern,
   * Nordrhein-Westfalen, Mecklenburg-Vorpommern) bekommen die Prüflinge Formulierungshilfen.
   * Bayern nimmt aus der Angabe übernommene Wendungen sogar ausdrücklich von der Bewertung
   * der Bandbreite aus („lifting"), Nordrhein-Westfalen verlangt beim Operator *describe*
   * „keine wörtliche Übernahme aus dem Text". Ein Gerüst auf dem Prüfungsblatt mindert also
   * die bewertbare Eigenleistung – deshalb ist es hier eine bewusste Entscheidung der
   * Lehrkraft und keine Voreinstellung.
   */
  writingScaffold?: boolean
  /**
   * Hilfen für Lernende bei Schreib- und Sprachmittlungsaufgaben (01.10.2026): Rahmenzeile
   * „Adressat · Textsorte · Zweck" und inhaltliche Teilpunkte auf dem Schülerblatt.
   *
   * Standardmäßig AUS (Befund der Lehrkraft: „Bei Aufgabenstellungen in Klassenarbeiten werden
   * für die Schüler Hilfestellungen zusätzlich zur Aufgabe gegeben"). In den amtlichen Formaten
   * (NI, NRW, IQB) enthält die Aufgabe Situation, Adressat und Auftrag im Fließtext; Teilpunkte
   * und Zweck stehen im Erwartungshorizont.
   */
  lernhilfen?: boolean
  /**
   * Nennt die Arbeit den Lernenden eine Wortzahl?
   *
   * Standardmäßig AUS. In Niedersachsen dürfen in den Fremdsprachen bei Schreib- und
   * Sprachmittlungsaufgaben in Klassenarbeiten überhaupt keine Wortzahlen vorgegeben werden
   * (Angabe der Lehrkraft, 23.09.2026) – dort ist der Schalter gesperrt, siehe
   * `wortzahlErlaubt` in model/examRules.ts.
   *
   * Unabhängig davon wird der Umfang geplant: Er bestimmt Schreibraum und Erwartungshorizont.
   */
  wordLimit?: boolean
  /**
   * Hörverstehen: Die KI schreibt den Hörtext mit; vertont wird er auf Knopfdruck im
   * Reiter „Hörtexte". Nur sinnvoll, wenn eine Stimme (ElevenLabs) eingerichtet ist.
   */
  audioAi?: boolean
  /** Hörtextsorte aus LISTENING_FORMATS („auto" = die KI wählt eine passende) */
  audioFormat?: string
  /** Zahl der Hörtexte im Hörverstehensteil; die Aufgaben stehen nach Hörtext gruppiert */
  audioCount?: number
  /** Gewünschte Spieldauer je Hörtext in Sekunden (0 oder fehlend = nach GER-Niveau) */
  audioSeconds?: number
  /** Stärkere KI nur für den Hörtext: Anbieter und Modell ('' = wie eingestellt) */
  audioProvider?: AiProviderId
  audioModel?: string
  /**
   * Zahl der Fassungen: 1 = eine, 2 = A/B, 3 = A/B/C (gegen Abschreiben).
   *
   * Bis 25.09.2026 war das Feld wirkungslos – es stand im Formular, erzeugt wurde trotzdem
   * nur eine Fassung. Wie sie entstehen, steht in model/fassungen.ts.
   */
  variants: number
  /**
   * Hineingezogene Unterlagen aus dem Unterricht (Tafelbilder, Buchseiten, Arbeitsblätter).
   * Dieselbe Form wie in der Lernzielkontrolle; sie gehen in jede Anfrage der Erzeugung mit.
   */
  materialQuellen?: StoffQuelle[]
  /**
   * Material FÜR die Arbeit (27.09.2026): Dateien oder Webseiten, die in der Arbeit selbst
   * verwendet werden – bei Lese-, Quellen- und Mediationsteilen als Lesetext, sonst als
   * inhaltliche Grundlage. Anders als `materialQuellen`, die nur zeigen, was behandelt wurde.
   */
  arbeitsmaterial?: StoffQuelle[]
  /** Kopfkasten mit Zeit, Hilfsmitteln und Bewertung auf der Arbeit abdrucken */
  infoBox: boolean
  /**
   * Von Hand geänderter Wortlaut des Kopfkastens (27.09.2026): Der Kopf wird sonst aus Zeit,
   * Hilfsmitteln und Bewertung berechnet; eine Änderung im Blatt landet hier. Leer = berechnet.
   */
  kopfText?: string
  /** Korrektur- und Notizrand wie beim Arbeitsblatt (27.09.2026) – Schalter in den Blattoptionen */
  correctionMargin?: boolean
  notesMargin?: boolean
  /** Wortanzahl unter Materialtexten in der Fremdsprache (10.12.2026, shared/kopfSprache.ts `wortzahlSprache`) */
  wortzahlFremd?: boolean
  /**
   * Fußnoten oder Endnoten (01.10.2026, Blattoptionen – nur angeboten, wenn ein Material
   * Anmerkungen hat): `fussnoten` = unten auf der Seite des markierten Worts, sonst gesammelt
   * am Ende des Materials (didactics/anmerkungen.ts).
   */
  anmerkungen?: 'fussnoten' | 'endnoten'
  /**
   * Operatorenliste als Anlage (27.09.2026, didactics/operatorenliste.ts): die in den Aufgaben
   * verwendeten Operatoren mit der amtlichen Definition des Landes. Fehlt der Wert, entscheidet
   * die Stufe: Sek II ja, Sek I nein.
   */
  operatorenliste?: boolean
  /**
   * Von Hand gewählte Lage der Operatorenliste (01.10.2026): Kennung des Bausteins, HINTER dem
   * sie steht – die Lehrkraft zieht den Kasten im Blatt nach oben oder unten, die übrigen
   * Bausteine rücken nach. Fehlt der Wert oder gibt es den Baustein (in dieser Fassung) nicht,
   * gilt die vorgesehene Stelle (`operatorenStelle`).
   */
  operatorenNach?: string
  /**
   * Interkultureller Schwerpunkt (02.10.2026) – in der Klassenarbeit nur INTEGRATIV (Entscheidung der
   * Lehrkraft): die interkulturelle Dimension steckt in den Aufgaben der Teile, bewertet im Inhalt.
   */
  interkulturell?: import('../../arbeitsblatt/didactics/interkulturalitaet').InterkulturSetup
  /** Blattoptionen wie beim Arbeitsblatt (27.09.2026): Schulangaben, KI-Test */
  showSchool?: boolean
  aiCanary?: boolean
  aiCanaryWords?: string
  /**
   * Notenschlüssel AUCH auf dem Schülermaterial abdrucken.
   *
   * Standardmäßig aus: Im Erwartungshorizont steht er immer, auf der Arbeit selbst nur, wenn
   * die Lehrkraft es ausdrücklich möchte. Die Arbeit hat bewusst kein Deckblatt – sie beginnt
   * sofort mit dem Kopf und der ersten Aufgabe.
   */
  gradeScale: boolean
  /**
   * Eigene Prozentschwellen für die Noten 1 bis 6.
   * Leer = die Voreinstellung (1 ab 91 %, 2 ab 78 %, 3 ab 64 %, 4 ab 50 %, 5 ab 25 %, 6 ab 0 %).
   */
  gradeScaleThresholds?: number[]
  /** Schreibteil bekommt eine eigenständige Note (Vorgabe in Niedersachsen) */
  separateWritingGrade: boolean
  /** Erwartungshorizont als eigene Seite für die Lehrkraft */
  answerKey: boolean
  /** Wie ausführlich der Erwartungshorizont ausfällt */
  answerKeyDetail: AnswerKeyDetail
  teacherNote: string
}

export interface Exam {
  version: 1
  meta: ExamMeta
  design: DesignTemplate
  parts: ExamPart[]
  createdAt: string
}

/** Punktsumme aller Teile */
export const examPoints = (exam: Exam): number => exam.parts.reduce((n, p) => n + p.points, 0)

/** Geplante Zeit aller Teile */
export const examMinutes = (exam: Exam): number => exam.parts.reduce((n, p) => n + p.minutes, 0)

/** Summe der Anteile in Prozent */
export const examWeight = (exam: Exam): number => exam.parts.reduce((n, p) => n + p.weight, 0)

/** Punkte aus dem Anteil an der Gesamtpunktzahl */
export const pointsFromWeight = (weight: number, total: number): number => Math.round((total * weight) / 100)

/**
 * Verteilt eine Gesamtzahl (Punkte, Minuten) nach den Anteilen auf die Teile, so dass die
 * Summe GENAU stimmt. Einzeln gerundet käme sonst je nach Anteilen ein Punkt zu viel oder
 * zu wenig heraus.
 */
export function distribute(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum || !weights.length) return weights.map(() => 0)
  let done = 0
  let acc = 0
  return weights.map((w, i) => {
    acc += w
    const upTo = i === weights.length - 1 ? total : Math.round((total * acc) / sum)
    const value = upTo - done
    done = upTo
    return value
  })
}

/**
 * Die beiden Noten einer Englischarbeit: der Schreibteil für sich und die übrigen
 * Kompetenzen zusammen. Produktive Teile werden zusätzlich in Inhalt und Sprache geteilt.
 */
export function examGrades(exam: Exam): { group: GradeGroup; label: string; weight: number; points: number; content?: number; language?: number }[] {
  const groups: GradeGroup[] = ['other', 'writing']
  return groups
    .map((group) => {
      const parts = exam.parts.filter((p) => p.gradeGroup === group)
      if (!parts.length) return null
      const weight = parts.reduce((n, p) => n + p.weight, 0)
      const points = parts.reduce((n, p) => n + p.points, 0)
      const productive = parts.filter((p) => typeof p.contentShare === 'number')
      // Punkte nur, wenn der Teil überhaupt über Punkte bewertet wird
      const content = productive.length && points > 0 ? Math.round(productive.reduce((n, p) => n + (p.points * (p.contentShare ?? 40)) / 100, 0)) : undefined
      return {
        group,
        label: group === 'writing' ? eigeneTeilnoteLabel(exam.meta.subjectId) : istAlteSprache(exam.meta.subjectId) ? 'Begleitaufgaben' : 'Weitere Kompetenzen',
        weight,
        points,
        content,
        language: content === undefined ? undefined : points - content
      }
    })
    .filter((g): g is NonNullable<typeof g> => Boolean(g))
}
