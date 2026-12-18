import { createContext, useContext } from 'react'
import type { WsBlock } from '../model/types'
import type { Stars } from '../didactics/differentiation'
import type { Anrede } from '../../../shared/anrede'
import type { KopfSprache } from '../../../shared/kopfSprache'
import type { LerngruppeText } from '../didactics/textauswahl'

/** edit = Schülerblatt bearbeiten, keyEdit = Lösungen bearbeiten, print/key = Druckansichten */
export type WsMode = 'edit' | 'print' | 'key' | 'keyEdit' | 'measure'

export interface WsActions {
  /** Bild wählen; bei Bildreihen für ein Einzelbild */
  pickImage?: (blockId: string, itemId?: string) => void
}

export interface WsContextValue {
  mode: WsMode
  update?: (blockId: string, fn: (draft: WsBlock) => void) => void
  actions?: WsActions
  /** Aufgabennummern je Baustein-ID */
  taskNumbers: Map<string, number>
  /** Escape Room (17.12.2026, didactics/escape.ts): Glied der Rätselkette je Rätsel-Kopf und Schloss, dazu alle Glieder */
  escapeKette?: Map<string, import('../didactics/escape').EscapeGlied>
  escapeGlieder?: import('../didactics/escape').EscapeGlied[]
  /** Suchmodus: Ablenkerseiten (für die Codeübersicht im Lösungsteil) */
  escapeAblenker?: import('../didactics/escape').EscapeAblenkerSeite[]
  /** Hilfen (Tipps, Satzanfänge, Wortspeicher, Hilfekarten) → Nummer ihrer Aufgabe (06.10.2026, didactics/aufgabenVerweise.ts) */
  hilfeFuer?: Map<string, number>
  /** Materialnummern (M1, M2 …) je Baustein-ID – von der App vergeben */
  materialNumbers?: Map<string, string>
  /** Blatt enthält ★-markierte Aufgaben (gemeinsames Blatt) */
  showStars: boolean
  /** Niveaustufe DIESES Blattes bei getrennten Blättern – steuert u. a. die Übersetzungen */
  sheetStars?: Stars
  /** Korrekturrand neben den Schreiblinien */
  correctionMargin?: boolean
  /** Klausur der Oberstufe: Formhinweise und Notizentabellen der Schreibaufgaben nicht zeigen */
  ohneSchreibhilfen?: boolean
  /** Ohne Hilfen für Lernende (Klassenarbeit, 01.10.2026): Rahmenzeile und Teilpunkte nur im Erwartungshorizont */
  ohneLernhilfen?: boolean
  /** Notizrand neben den Materialtexten */
  notesMargin?: boolean
  /**
   * Anmerkungen der Materialtexte als Fußnoten unten auf der Seite (SheetPages setzt sie) oder als
   * Endnoten am Ende des Materials (Vorgabe) – 01.10.2026, didactics/anmerkungen.ts
   */
  anmerkungsArt?: 'fussnoten' | 'endnoten'
  /**
   * Stehen im Hilfsblatt deutsche Entsprechungen neben den Wendungen?
   *
   * Entschieden wird das einmal in `contextFor` aus Niveau und ★-Stufe (siehe
   * `didactics/phraseRules.ts`); die Darstellung bekommt nur noch das Ergebnis.
   */
  phraseGerman?: boolean
  /** Aufgaben, bei denen eine neue Phase der Filmbeobachtung beginnt */
  phaseStarts?: Set<string>
  /** Zeitmarken auch auf dem Schülerblatt zeigen (Vorgabe: nein) */
  showTimecodes?: boolean
  /** Längere Texte im Blocksatz setzen */
  justify?: boolean
  /** Breite der Textspalte in mm (für Gitternetze, die auf dem Papier stimmen müssen) */
  contentWidthMm?: number
  /**
   * Schreibraum der Lerngruppe (02.10.2026, didactics/schreibraum.ts): Linienabstand und Regeln für
   * Ausfüllzellen nach Jahrgang und Förderbedarf. Fehlt = Klasse 7 bzw. 8,5-mm-Linien.
   */
  schreibRegel?: import('../didactics/schreibraum').SchreibRegel
  /** Operatoren fett, Symbole für Sozialformen, Nummernstil, Piktogramme an den Anweisungen */
  taskStyle: { numberStyle: 'circle' | 'square' | 'plain'; showSocialFormIcons: boolean; pictograms?: boolean }
  /**
   * Sprache der festen Beschriftungen in den Aufgaben (z. B. richtig/falsch).
   * In den Fremdsprachen steht die Aufgabe in der Zielsprache – die Kästchen also auch.
   */
  answerLanguage?: string
  /** Fach des Blattes – entscheidet u. a. über die Regeln für Hörtexte */
  subjectId?: string
  /** Sprache der Arbeitsanweisungen (didactics/anrede.ts `anweisungsSprache`) – Köpfe der Selbsteinschätzung */
  anweisungsSprache?: string
  /** Sprache der festen Beschriftungen (Klassenarbeit in der Fremdsprache: en/fr/es) */
  labelLanguage?: KopfSprache
  /** Sprache der Wortanzahl unter Materialtexten (10.12.2026, shared/kopfSprache.ts `wortzahlSprache`) */
  wortzahlSprache?: KopfSprache
  /** Anrede der Lernenden in den festen Texten der App: Sek I du, Sek II Sie (Paket 8b) */
  anrede?: Anrede
  /** Die Hörtexte liegen als Dateianlage im PDF – nur dann der Hinweis am Baustein */
  audioAttached?: boolean
  /**
   * Nennt das Blatt den Lernenden die erwartete Wortzahl?
   *
   * Die Einstellung gilt fuer das ganze Blatt (Schritt 1) und muss auch fuer die Vorgaben
   * einer Schreibaufgabe gelten – sonst steht die Wortzahl doch wieder da, nur an anderer
   * Stelle als in der Arbeitsanweisung.
   */
  wordLimit?: boolean
  /** Textauswahl-Menü der Materialtexte (01.10.2026): Lerngruppe für die KI-Aufträge – ohne Personendaten */
  lerngruppeText?: LerngruppeText
  /** Ablauf des Hörteils (Einlesezeit, Pausen) – für Bearbeitungszeit und Zeitmarken im Lehrkraft-Teil (01.10.2026) */
  hoerablauf?: import('../didactics/hoerablauf').Hoerablauf
  /** Alle Bausteine des Blattes (Wortspeicher finden, Materialzahl) */
  blattBausteine?: WsBlock[]
  /** Einen neuen Baustein hinter einem anderen einfügen (Textauswahl: Aufgabe, Wortspeicher) – ein Rückgängig-Schritt */
  einfuegenNach?: (ankerId: string, block: WsBlock) => void
}

export const WsContext = createContext<WsContextValue>({
  mode: 'print',
  taskNumbers: new Map(),
  showStars: false,
  taskStyle: { numberStyle: 'circle', showSocialFormIcons: true }
})

export const useWs = (): WsContextValue => useContext(WsContext)

export const isKeyMode = (mode: WsMode): boolean => mode === 'key' || mode === 'keyEdit'
export const isEditMode = (mode: WsMode): boolean => mode === 'edit' || mode === 'keyEdit'
