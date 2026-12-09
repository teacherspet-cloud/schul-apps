/**
 * Programm „Rückmeldung" (Großprogramm 0.4, F3): schriftliche Rückmeldung zu Schülerarbeiten.
 *
 * Wunsch der Lehrkraft: „wie 1, aber aus Klassenarbeit / Arbeitsblatt / Vokabeltest etc.
 * heraus erstellbar, um Aufgabengrundlage zu haben, oder custom erstellbar in neuem Programm."
 *
 * Aufbau: eine GRUNDLAGE (die Aufgaben eines gespeicherten Materials oder eine frei
 * eingegebene Aufgabe), mehrere ABGABEN (Foto, Scan, PDF, Word oder getippter Text je
 * Schülerin/Schüler), zu jeder Abgabe ein BOGEN: Das gelingt schon – Nächste Schritte –
 * Kriterien mit Einschätzung in Worten.
 *
 * Seit 29.09.2026 (Wunsch der Lehrkraft) wählbar: FORMEN der Rückmeldung (schriftlich,
 * Verbesserungstipps, Bewertungstabelle, Korrekturrand, Kommentare am Scan,
 * Überarbeitungsauftrag – mehrere) und eine EINSTUFUNG (Notenpunkte, Note mit/ohne Tendenz,
 * ++ … −−, Smileys, Ampel – eine oder keine). Die KI schlägt die Einstufung nur vor; die
 * Lehrkraft bestätigt sie, erst dann geht der Bogen in den Export. Ohne Einstufung bleibt es
 * bei der Rückmeldung ohne Note (`pruefeBogen` entfernt Noten und Punkte).
 *
 * Datenschutz: Namen bleiben auf diesem Rechner. Die KI sieht nur Kürzel (S1, S2 …);
 * erkannte Namen in Transkripten werden vor der nächsten Anfrage ersetzt (shared/pseudonymisierung).
 * Ein Nachteilsausgleich geht nur als MASSNAHME an die KI, nie als Diagnose.
 */
import type { KiHerkunft, KiVermerk } from '@shared/kiKennzeichnung'
import type { Zuordnung } from '@shared/pseudonymisierung'
import type { BilingualVorgaben } from '../../arbeitsblatt/model/types'

/** Formen der Rückmeldung – mehrere wählbar */
import type { Handschrift, Stelle } from '../handschrift/lage'
export type FormArt = 'schriftlich' | 'tipps' | 'tabelle' | 'rand' | 'scan' | 'ueberarbeitung'

/** Einstufung – genau eine oder keine */
export type EinstufungsArt = 'keine' | 'notenpunkte' | 'noteTendenz' | 'note' | 'plusMinus' | 'smileys' | 'ampel'

export type EinstufungsEbene = 'gesamt' | 'kriterien' | 'beides'

export type GrundlageArt = 'arbeitsblatt' | 'klassenarbeit' | 'lernzielkontrolle' | 'grammatiktest' | 'vokabeltest' | 'frei'

export interface Grundlage {
  art: GrundlageArt
  /** Kennung des Materials in seiner Bibliothek (nicht bei „frei") */
  docId?: string
  titel: string
  /** Die Aufgaben als Text – so, wie die KI sie für die Rückmeldung braucht */
  aufgaben: string
  /** Erwartungshorizont bzw. Lösungen, falls vorhanden */
  erwartung?: string
  /**
   * Teile der Arbeit mit Gewichtung (29.09.2026, teilbewertung.ts): Schreib- und
   * Sprachmittlungsteile getrennt nach Inhalt und Sprache, Gesamtleistung nach Prozent oder Punkten.
   */
  teile?: import('../teilbewertung').BewertungsTeil[]
  verrechnung?: import('../teilbewertung').Verrechnung
  /**
   * Fremdsprachen ohne erkannte Teile: Antwortsprache, von der Lehrkraft gewählt (29.09.2026).
   * Fehlt sie, gilt die aus der Aufgabe erkannte (antwortSprache.ts).
   */
  antwortSprache?: import('../antwortSprache').AntwortSprache
  /**
   * NUR ZUR LAUFZEIT eines KI-Auftrags, nie gespeichert (23.10.2026, fundstellen.ts): das Material
   * frisch gelesen, Texte mit Zeilennummern wie auf dem Blatt der Lernenden.
   */
  fundstellen?: string
}

export type Einschaetzung = 'sicher' | 'teilweise' | 'noch nicht'

export interface BogenKriterium {
  kriterium: string
  einschaetzung: Einschaetzung
  /** Beleg aus der Abgabe (kurzes Zitat oder Stelle) */
  beleg?: string
}

/**
 * Kommentar am Korrekturrand (29.09.2026). Beim digitalen Text hängt er an einem wörtlichen
 * Zitat; beim Scan zusätzlich an einer Stelle im Bild (Seite, x/y in Prozent), die die KI
 * ungefähr setzt und die Lehrkraft per Ziehen genau einstellt.
 */
export type Markierung = 'strich' | 'welle' | 'klammer' | 'einfuegen' | 'streichen' | 'marker'

export interface RandKommentar {
  id: string
  /** Wörtliche Stelle aus der Abgabe (mit Kürzeln statt Namen, wie die KI sie kennt) */
  zitat: string
  text: string
  /** Korrekturzeichen (R, Gr, Z …) aus der Liste des Fachs – leer bei Lob und Hinweisen */
  zeichen?: string
  art: 'lob' | 'fehler' | 'hinweis'
  /** Scan: Seite (0-basiert) und Lage in Prozent der Seitenbreite/-höhe */
  seite?: number
  x?: number
  y?: number
  /**
   * Handschrift (09.12.2026): die markierten Wörter im Seitenbild – je berührter Zeile ein Kasten in Prozent. Daran
   * zeichnet der Bogen Unterstreichung, Verbesserung und die Notiz am Rand auf Höhe der Zeile (wie mit Rotstift).
   */
  stellen?: Stelle[]
  /** Verbesserung über dem Wort (nur bei Fehlern, kurz: „with", „While") */
  verbesserung?: string
  /**
   * Art der Markierung (09.12.2026, Konzept „Korrigieren wie auf Papier"): Unterstreichen, Wellenlinie, Klammer für
   * Passagen, Einfügezeichen (nach der Stelle), Durchstreichen, Textmarker. Fehlt: aus Art und Zeichen abgeleitet.
   */
  markierung?: Markierung
  /** Textmarker: Farbe und das Kriterium, für das sie steht (Legende im Bogen) */
  farbe?: string
  kriterium?: string
  /** Von der Lehrkraft verschoben oder gesetzt */
  gesetzt?: boolean
  /**
   * Vorschlag der KI, noch nicht bestätigt (09.12.2026, Etappe 2): blass in der Ansicht, fehlt im Bogen für die
   * Lernenden (PDF, Word, Druck). Übernehmen, Bearbeiten oder Verschieben bestätigt ihn. Ältere Kommentare ohne das
   * Merkmal gelten als bestätigt.
   */
  vorschlag?: true
  /** Flüchtigkeitsfehler (Etappe 3): nur das Zeichen, selbst verbessern – in der Zählung getrennt ausgewiesen */
  fluechtig?: true
  /** Wiederholungsfehler „s. o." (wird nicht erneut gewertet); false = ausdrücklich kein Wiederholungsfehler */
  wiederholung?: boolean
  /** Gilt wegen Notenschutz nur als Hinweis, fließt nicht in die Wertung ein */
  ohneWertung?: boolean
}

/** Wertung eines Kriteriums der Bewertungstabelle */
export interface TabellenWertung {
  kriteriumId: string
  /** Erreichte Punkte (bei Kriterien mit Höchstpunktzahl) */
  punkte?: number
  /** Gewählte Stufe (Index in `Bewertungstabelle.stufen`, 0 = beste) bei Kriterien ohne Punkte */
  stufe?: number
  begruendung?: string
}

/** Ein Fehlerschwerpunkt der Abgabe – Grundlage des Fehlerprofils der Lerngruppe */
export interface Fehlerschwerpunkt {
  kategorie: string
  beispiel?: string
}

/**
 * Einstufung auf der gewählten Skala (29.09.2026): Die KI schlägt vor, die Lehrkraft bestätigt.
 * `anteil` ist der Erfüllungsgrad in Prozent, aus dem die App den Wert der Skala ableitet
 * (bei einer Tabelle mit Punkten aus der Punktsumme).
 */
export interface Einstufungswert {
  anteil: number
  /** Wert auf der Skala („2−", „11", „++", „gut" …) – von der Lehrkraft änderbar */
  wert: string
  /** Von der Lehrkraft bestätigt (oder selbst gesetzt); erst dann geht der Bogen in den Export */
  bestaetigt?: boolean
  begruendung?: string
}

export interface Bogen {
  /** Was schon gelingt – konkret, mit Bezug auf die Abgabe */
  staerken: string[]
  /** Die nächsten Schritte – als Handlungen formuliert */
  schritte: string[]
  kriterien: BogenKriterium[]
  /** Ein persönlicher Satz zum Schluss */
  schluss?: string
  /** Was `pruefeBogen` entfernt hat (Noten, Punkte) – für einen Hinweis an die Lehrkraft */
  entfernt?: number
  /** Einstufung der Gesamtleistung */
  gesamt?: Einstufungswert
  /** Einstufung je Kriterium (gleiche Reihenfolge wie `kriterien`) */
  kriterienStufen?: (Einstufungswert | null)[]
  /** Kommentare am Korrekturrand bzw. am Scan */
  rand?: RandKommentar[]
  /** Wertung je Kriterium der Bewertungstabelle */
  tabelle?: TabellenWertung[]
  /** Wertung je Teil der Arbeit (Inhalt/Sprache bzw. Erfüllungsgrad) – teilbewertung.ts */
  teile?: import('../teilbewertung').TeilWertung[]
  /** Überarbeitungsauftrag zu einer Stelle */
  ueberarbeitung?: { zitat: string; auftrag: string }
  /** Digitales Arbeitsblatt: Fazit je Aufgabe (03.10.2026) */
  aufgaben?: AufgabenFazit[]
  fehler?: Fehlerschwerpunkt[]
  /** Fassung für die Eltern (Deutsch, einfache Sprache) und ihre Übersetzungen je Sprachcode */
  eltern?: string
  elternUebersetzt?: Record<string, string>
  /**
   * Abgabe in einer Zielsprachenaufgabe überwiegend auf Deutsch (29.09.2026, sprachErkennung.ts):
   * Einstufung von der App auf 0 % gesetzt – die Lehrkraft kann sie wie immer ändern.
   */
  spracheVerfehlt?: true
  /** Hinweise der App für die Lehrkraft (nicht für den Ausdruck), z. B. zur Sprache der Abgabe */
  hinweise?: string[]
  /** Freihand mit Stift (09.12.2026, Etappe 5): eigene Ebene über dem Bogen, zählt nicht in die Bewertung */
  freihand?: import('../freihand').FreihandStrich[]
}

/** Fazit zu einer Aufgabe eines digitalen Arbeitsblatts */
export interface AufgabenFazit {
  nr: number
  gelungen: string
  fehlt: string
  /** Nächster Schritt – mit Beispiel oder Satzanfang, ohne die Lösung vorwegzunehmen */
  schritt: string
}

/** Nachteilsausgleich bzw. Notenschutz einer Abgabe – Katalog in nachteilsausgleich.ts */
export interface Nachteilsausgleich {
  massnahmen: string[]
  /** Eigene Angabe der Lehrkraft (vor der Anfrage von Diagnosewörtern bereinigt) */
  eigene?: string
}

export interface Abgabe {
  id: string
  /** Kürzel, unter dem die KI die Abgabe kennt (S1, S2 …) */
  kuerzel: string
  /** Name – nur auf diesem Rechner, geht nie an die KI */
  name: string
  dateiname: string
  /** Text der Abgabe (getippt, aus Datei gelesen oder aus dem Foto übertragen) – mit Kürzeln statt Namen */
  text: string
  /** Seitenbilder (Foto, Scan) – nur solange kein Text übertragen ist */
  bilder: string[]
  /** Namen, die im Text ersetzt wurden (Kürzel → Name), bleiben lokal */
  pseudonyme?: Zuordnung[]
  /**
   * Die Seitenbilder bleiben nach dem Übertragen erhalten (29.09.2026) – für Kommentare neben
   * dem eingescannten Schülertext. `bilder` leert sich wie bisher, sobald der Text da ist.
   */
  scans?: string[]
  /**
   * Text vor dem Abtrennen von Aufgabenstellung/Material/Kopfzeilen (29.09.2026, abgabeTrennen.ts) –
   * „Rückgängig" stellt ihn wieder her. Fehlt, solange nichts abgetrennt wurde.
   */
  textOriginal?: string
  /** Was beim Abtrennen geschah: entfernte Zeilen gegenüber dem Original, Abgleich oder KI */
  trennung?: { zeilen: number; quelle: 'abgleich' | 'ki'; entfernt?: string[]; keineAntwort?: 'leer' | 'lehrerfassung' }
  /** Nachteilsausgleich für diese Abgabe (nur Maßnahmen, nie eine Diagnose) */
  ausgleich?: Nachteilsausgleich
  /**
   * Handschrift vermessen (09.12.2026): Zeilen der Abschrift mit der Lage jedes Wortes im Seitenbild – Grundlage der
   * Markierungen auf der Handschrift. Fehlt bei getippten Abgaben und älteren Scans.
   */
  handschrift?: Handschrift
  /** Familiensprache für die Elternfassung (Code aus shared/familiensprachen.ts) */
  familiensprache?: string
  bogen?: Bogen
}

/** Kriterium einer Bewertungstabelle */
export interface TabellenKriterium {
  id: string
  /** Bereich (z. B. Inhalt, Darstellung/Sprache) */
  bereich?: string
  kriterium: string
  /** Höchstpunktzahl; fehlt sie, wird über Stufen bewertet */
  punkte?: number
  /** Beschreibung je Stufe (gleiche Reihenfolge wie `Bewertungstabelle.stufen`) */
  deskriptoren?: string[]
}

export interface Bewertungstabelle {
  titel: string
  kriterien: TabellenKriterium[]
  /** Stufen für Kriterien ohne Punkte, beste zuerst (z. B. „voll erfüllt", „teilweise", „nicht") */
  stufen: string[]
  quelle: 'datei' | 'ki' | 'eigen'
  /** Entwurf der KI, noch nicht von der Lehrkraft durchgesehen */
  entwurf?: boolean
  /** Kennung in der Vorlagenablage, falls gespeichert */
  vorlageId?: string
}

export interface RueckmeldungMeta {
  /**
   * Sprache der Randkommentare (09.12.2026, Etappe 4, abgestimmt): in Englisch/Französisch/Spanisch auch in Sek I in
   * der Zielsprache (Vorgabe), je Rückmeldung auf Deutsch umstellbar. Fehlt: Zielsprache, wo es eine gibt.
   */
  kommentarSprache?: 'de' | 'ziel'
  /**
   * Digitales Arbeitsblatt der Lernenden (03.10.2026): Fazit je Aufgabe und Randkommentare mit
   * wörtlichen Zitaten – sie erscheinen als Markierungen auf dem Blatt der Lernenden.
   */
  digitalesBlatt?: boolean
  title: string
  subjectId: string
  subjectLabel: string
  grade: number
  stateId: string
  schoolTypeId: string
  schoolTypeName: string
  /** Anrede auf dem Bogen */
  anrede: 'du' | 'sie'
  /**
   * Bilingualer Sachfachunterricht (30.09.2026): Arbeitssprache und Form wie im Arbeitsblatt.
   * Wirkt auf die Sprache der Rückmeldung und die Bewertungsregel des Landes (auftrag.ts).
   */
  bilingual?: BilingualVorgaben
  /** Worauf die Lehrkraft achten will (Kriterien, Schwerpunkt) */
  schwerpunkt: string
  /** Themenbereich, von Hand gewählt in „Meine Rückmeldungen" (09.10.2026, ThemenBibliothek) – fehlt = automatisch */
  themenbereich?: string
  /** Aus hineingezogenem Material erkannte Lerngruppe (29.09.2026) – Hinweis neben den Feldern */
  erkannt?: string
  /**
   * Art der Rückmeldung (29.09.2026, Wunsch der Lehrkraft): Formen (mehrere) und eine
   * Einstufung. Fehlen die Felder (ältere Rückmeldungen), gilt die bisherige Rückmeldung ohne
   * Note: schriftlich + Tipps, keine Einstufung – siehe `formenVon` in art.ts.
   */
  formen?: FormArt[]
  einstufung?: EinstufungsArt
  /** Wo die Einstufung gilt: Gesamtleistung, je Kriterium oder beides */
  ebene?: EinstufungsEbene
  /** Elternfassung zu jedem Bogen */
  elternfassung?: boolean
  ki?: KiHerkunft
  kiVermerk?: KiVermerk
}

export interface Rueckmeldung {
  version: 1
  meta: RueckmeldungMeta
  grundlage: Grundlage
  abgaben: Abgabe[]
  /** Bewertungstabelle für alle Abgaben dieser Rückmeldung */
  tabelle?: Bewertungstabelle
  createdAt: string
  /** Für die Projektdatei (shared/testmodul/projekt.ts) */
  design?: unknown
}

export const hatInhalt = (r: Rueckmeldung | null): boolean => Boolean(r?.abgaben.some((a) => a.bogen))
/** Aufgabe steht – „Bögen & Export" ist erreichbar, auch ohne Abgaben (23.10.2026: vorbereiten, Abgaben später) */
export const bereit = (r: Rueckmeldung | null): boolean => Boolean(r?.grundlage.aufgaben.trim())
export const lohntSicherung = (r: Rueckmeldung | null): boolean => Boolean(r && (r.abgaben.length || r.grundlage.aufgaben.trim() || r.meta.title.trim()))

export const standardName = (r: Rueckmeldung): string =>
  r.meta.title.trim() || [r.meta.subjectLabel, r.grundlage.titel].filter(Boolean).join(' – ') || 'Rückmeldung'

export const naechstesKuerzel = (abgaben: Abgabe[]): string => {
  const nummern = abgaben.map((a) => Number(/^S(\d+)$/.exec(a.kuerzel)?.[1] ?? 0))
  return `S${Math.max(0, ...nummern) + 1}`
}
