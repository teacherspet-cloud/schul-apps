/**
 * Die FORM der Programmschnittstelle – gemeinsam für den PC und für den Zugriff aus dem Netz.
 *
 * Am PC reicht der Preload die Aufrufe über die Electron-Brücke weiter, im Browser laufen
 * dieselben Aufrufe über HTTP. Beide bauen ihre Schnittstelle aus DIESER Datei: Ein neuer
 * Aufruf existiert damit automatisch in beiden Welten. Zwei getrennte Fassungen wären
 * genau die Art Fehler, die still bleibt – am PC funktioniert alles, im Browser fehlt eine
 * Kleinigkeit, und es sieht nach einem Fehler der Oberfläche aus.
 *
 * WELCHE Aufrufe aus dem Netz überhaupt erlaubt sind, steht NICHT hier, sondern im Server
 * (main/services/lanServer.ts). Diese Datei beschreibt nur, was es gibt.
 */
import type { SmilesErgebnis } from './chemie/smiles'
import type { Bildstufe, MedienBild, MedienKandidat, MedienSicht, MedienTon, Stimmen, Stimmlage, TonArt } from './medienbank'
import type { MedienAnfrage, MehrdeutigFilter, MehrdeutigZeile, SinnAngabe, SinnStandEintrag, SinnZuordnung, Wortart } from './medienBedeutung'
import type { TonPruefung } from './tonPruefung'
import type { SatzFassung } from './satzFassung'
import { vorhandenName, type BeiVorhanden, type VorhandenWahlFn } from './vorhanden'

/** Eintrag im Papierkorb (gleiche Felder wie KorbEintrag in main/services/storage/papierkorb.ts) */
export interface PapierkorbEintrag {
  id: string
  art: string
  docId: string
  name: string
  geloescht: string
  bis: string
}
import type { MaskottchenInfo } from './maskottchen'
import type { LehrplanDatei } from './lehrplan'
import type { VerbListe, VerbListeMeta } from './verben'
import type { LehrwerkGrammatikEintrag } from '../renderer/src/shared/lehrwerkGrammatik'
import type { SchulQuelle, SchulTreffer, SuchOptionen } from './schulsuche'
import type { DesignTemplate } from '@shared/design'
import type { BereichsUebernahme, ThemenDaten, Themenbereich, Zuordnung } from '@shared/themen'
import type { AblehnungsDaten, AblehnungsEingabe } from '@shared/quellenAblehnung'
import type { LanStatus } from '../main/services/lanServer'
import type { WindowsFreigabeErgebnis, WindowsFreigabeStatus } from '../main/services/netz/windowsFreigabe'
import type { Netzfund } from '../main/services/ai/provider'
import type { IservStatus } from '../main/services/iserv/iserv'
import type { DavEintrag } from './iserv'
import type {
  AiProviderId,
  AiProgress,
  AiStatus,
  AppSettings,
  CefrTable,
  DeepPartial,
  ModelKind,
  ModelListResult,
  ModelOption,
  SetupEvent,
  SubscriptionStatus,
  FileFilter,
  GeladeneQuelle,
  VideoQuelle,
  UntertitelTreffer,
  Materialanfrage,
  OnlineImageHit,
  OnlineImageSource,
  OpenedFile,
  OpenMojiHit,
  Quellentreffer,
  SavedExam,
  SavedExamInput,
  SavedExamMeta,
  SavedTest,
  SavedTestInput,
  SavedTestMeta,
  SavedWorksheet,
  SavedWorksheetInput,
  SavedWorksheetMeta,
  SavedVocabList,
  MediaCheck,
  QuoteCheck,
  SecretName,
  StructuredRequest,
  Textbook,
  TextbookMeta,
  TtsRequest,
  TtsResult,
  TtsVoice,
  BibliotheksStimme,
  SavedGrammarTest,
  SavedGrammarTestInput,
  SavedKurztest,
  SavedKurztestInput,
  SavedKurztestMeta,
  SavedGrammarTestMeta,
  PcKiTest,
  AblageZiel
} from '@shared/types'

export interface PrinterInfo {
  name: string
  displayName: string
  isDefault: boolean
}

export interface PrintOptions {
  deviceName: string
  copies: number
  duplex: 'simplex' | 'longEdge' | 'shortEdge'
  color: boolean
  /** Seitenbereiche, 1-basiert und einschließlich */
  pages?: { from: number; to: number }[]
}

/** Ruft einen Kanal des Hauptprozesses auf. */
export type Call = <T>(channel: string, ...args: unknown[]) => Promise<T>

/** Was sich nicht über einen Kanal erledigen lässt und je Umgebung verschieden ist. */
export interface ApiExtras {
  /** Pfad einer per Dateiauswahl übergebenen Datei – im Browser gibt es ihn nicht. */
  pathOf: (file: File) => string
  /**
   * Meldungen, die das Programm von sich aus schickt (Fortschritt einer KI-Anfrage,
   * Einrichtungsschritte, neu geladene Modelllisten). Liefert die Abmeldung zurück.
   *
   * Am PC ist das die Electron-Brücke, im Browser ein offener Ereignisstrom.
   */
  subscribe: (channel: string, cb: (value: unknown) => void) => () => void
}

/** Eintrag einer Bibliothek der neuen Programme (Rückmeldung, Elternbrief) */
export type PaketArt = 'arbeitsblatt' | 'vokabeltest' | 'klassenarbeit' | 'lernzielkontrolle' | 'grammatiktest' | 'rueckmeldung' | 'elternbrief' | 'tafelbild'

export interface PaketVorschau {
  titel: string
  erstellt: string
  eintraege: { art: PaketArt; name: string }[]
  hoertexte: number
  designs: number
  maskottchen: number
}

export interface SavedDokumentMeta {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  subjectLabel?: string
  grade?: number
  thema?: string
  [feld: string]: unknown
}

/**
 * Rückfragen der Oberfläche vor dem Speichern und Öffnen (02.10.2026): Am PC ist window.api über
 * die Electron-Brücke unveränderlich – die Oberfläche kann files.save & Co. nicht umhüllen. Sie
 * meldet deshalb hier zwei Funktionen an (shared/export/ausgabeOrt.tsx, eingabeOrt.tsx):
 *  - ortWahl: vor files.save/exporter.pdf den Ort wählen (Gerät, IServ …); null = abgebrochen
 *  - dateiWahl: vor files.open die Quelle wählen; undefined = wie bisher vom Gerät, null = abgebrochen
 */
export type OrtWahlFn = (ziel: AblageZiel | undefined) => Promise<AblageZiel | undefined | null>
export type DateiWahlFn = (filters: FileFilter[]) => Promise<OpenedFile | null | undefined>
/** HTML vor Druck/PDF/Vorschau aufbereiten (Silbentrennung, 02.10.2026: renderer/shared/silbentrennung.ts) */
export type HtmlVorbereitenFn = (html: string) => Promise<string>

export function buildApi(call: Call, extras: ApiExtras) {
  let ortWahl: OrtWahlFn | null = null
  let vorhandenWahl: VorhandenWahlFn | null = null
  /**
   * Gibt es den Namen am Ziel schon (05.10.2026, shared/vorhanden.ts): fragen und mit der Antwort
   * erneut speichern. Ohne angemeldete Rückfrage oder mit schon getroffener Wahl bleibt der Fehler.
   */
  const mitRueckfrage = async (z: AblageZiel | undefined, speichern: (z: AblageZiel | undefined) => Promise<string | null>): Promise<string | null> => {
    try {
      return await speichern(z)
    } catch (e) {
      const name = vorhandenName(e)
      if (!name || !vorhandenWahl || !z || z.beiVorhanden) throw e
      const wahl = await vorhandenWahl(name, z.ort === 'iserv' ? 'IServ' : 'am Speicherort')
      if (!wahl) return null
      return speichern({ ...z, beiVorhanden: wahl })
    }
  }
  let dateiWahl: DateiWahlFn | null = null
  let htmlVorbereiten: HtmlVorbereitenFn | null = null
  const vorbereitet = async (html: string): Promise<string> => (htmlVorbereiten ? htmlVorbereiten(html).catch(() => html) : html)
  /** Bibliothek eines neuen Programms (Großprogramm 0.4) – main/services/storage/dokumente.ts */
  const dokumentAblage = (kanal: 'rueckmeldungen' | 'elternbriefe' | 'tafelbilder' | 'bewertungstabellen' | 'nachteilsausgleiche') => ({
    list: () => call<SavedDokumentMeta[]>(`${kanal}:list`),
    get: (id: string) => call<SavedDokumentMeta & { payload: unknown }>(`${kanal}:get`, id),
    save: (input: { id: string; name: string; stats: Record<string, unknown>; payload: unknown }) => call<SavedDokumentMeta>(`${kanal}:save`, input),
    delete: (id: string) => call<SavedDokumentMeta[]>(`${kanal}:delete`, id)
  })
  return {
    /**
     * Zugriff aus dem lokalen Netz. Nur am Rechner selbst bedienbar – im Browser ist der
     * Aufruf gesperrt, sonst koennte ein Geraet den Zugang fuer andere oeffnen.
     */
    lan: {
      status: () => call<LanStatus>('lan:status'),
      start: () => call<LanStatus>('lan:start'),
      stop: () => call<LanStatus>('lan:stop'),
      /** Windows-Firewall: Status lesen (ohne Adminrechte) bzw. mit EINER UAC-Abfrage einrichten */
      freigabeStatus: () => call<WindowsFreigabeStatus>('lan:freigabe-status'),
      freigabeEinrichten: () => call<WindowsFreigabeErgebnis>('lan:freigabe-einrichten')
    },
    /**
     * Nur iPad-App: KI über die App am PC („Abo über den PC", mobil/pcKi.ts). Meldet sich mit
     * der PIN am Netzzugang des PCs an und liest dessen KI-Zugang. Am PC: Meldung „nur iPad".
     */
    pcKi: {
      testen: (adresse: string, pin: string) => call<PcKiTest>('pcki:testen', adresse, pin)
    },
    /**
     * IServ per WebDAV (01.10.2026, main/services/iserv): verbinden (testet und merkt; das Passwort
     * geht in den Schlüsselbund bzw. verschlüsselt in secrets.json), Ordner zeigen, trennen.
     * Gespeichert wird über files.save/exporter.pdf mit `ziel.ort = 'iserv'`.
     */
    iserv: {
      status: () => call<IservStatus>('iserv:status'),
      verbinden: (eingabe: { schule: string; benutzer: string; passwort?: string }) =>
        call<{ basis: string; ordner: DavEintrag[] }>('iserv:verbinden', eingabe),
      ordner: (pfad: string) => call<DavEintrag[]>('iserv:ordner', pfad),
      trennen: () => call<void>('iserv:trennen'),
      /** Ordner UND Dateien eines Ordners (02.10.2026) */
      eintraege: (pfad: string) => call<DavEintrag[]>('iserv:eintraege', pfad),
      /** Eine Datei von IServ laden */
      laden: (pfad: string) => call<OpenedFile>('iserv:laden', pfad)
    },
    /** Rückfragen vor Speichern/Öffnen anmelden (siehe OrtWahlFn) – einmal beim Start der Oberfläche */
    vermittlung: {
      ortWahl: (fn: OrtWahlFn | null) => {
        ortWahl = fn
      },
      dateiWahl: (fn: DateiWahlFn | null) => {
        dateiWahl = fn
      },
      htmlVorbereiten: (fn: HtmlVorbereitenFn | null) => {
        htmlVorbereiten = fn
      },
      /** Rückfrage „Gibt es schon – ersetzen oder neue Version?" (05.10.2026, shared/vorhanden.ts) */
      vorhandenWahl: (fn: VorhandenWahlFn | null) => {
        vorhandenWahl = fn
      },
      /** Die angemeldeten Rückfragen – für die Browser-Fassung, die files.save/open selbst ersetzt (netzZugang.ts) */
      aktuell: () => ({ ortWahl, dateiWahl, vorhandenWahl })
    },
    settings: {
      get: () => call<AppSettings>('settings:get'),
      set: (patch: DeepPartial<AppSettings>) => call<AppSettings>('settings:set', patch)
    },
    secrets: {
      set: (name: SecretName, value: string) => call<void>('secrets:set', name, value),
      has: (name: SecretName) => call<boolean>('secrets:has', name)
    },
    /*
     * Sichern und Zurücksetzen. Im Netzzugang gesperrt (siehe services/lanServer.ts): Vom
     * Tablet aus soll niemand die Ablage des Rechners leeren können.
     */
    wartung: {
      bestand: () => call<{ ordner: string; eintraege: number }[]>('wartung:bestand'),
      sicherung: () => call<{ name: string; daten: Uint8Array }>('wartung:sicherung'),
      /** Unverschlüsselte Sicherung – nur auf ausdrücklichen Wunsch mit Warnung (23.10.2026) */
      sicherungKlartext: () => call<{ name: string; daten: Uint8Array }>('wartung:sicherungKlartext'),
      /** Stand der Verschlüsselung ruhender Daten (PC: storage/ruhend.ts; iPad: mobil/vfs/ruhendIos.ts) */
      verschluesselung: () => call<{ zustand: 'aus' | 'an' | 'gesperrt'; grund?: string }>('wartung:verschluesselung'),
      zuruecksetzen: () => call<{ geloescht: string[] }>('wartung:zuruecksetzen'),
      pruefen: (daten: Uint8Array) => call<{ erstellt: string; ordner: { ordner: string; eintraege: number }[]; dateien: string[] }>('wartung:pruefen', daten),
      wiederherstellen: (daten: Uint8Array) => call<{ wiederhergestellt: string[] }>('wartung:wiederherstellen', daten),
      sicherungen: () => call<{ name: string; groesse: number; erstellt: string }[]>('wartung:sicherungen'),
      sicherungLaden: (name: string) => call<Uint8Array>('wartung:sicherungLaden', name),
      sichereJetzt: () => call<{ name: string; groesse: number; erstellt: string }>('wartung:sichereJetzt'),
      sicherungsOrdner: () => call<string | null>('wartung:sicherungsOrdner'),
      hoertexte: () => call<{ dateien: string[]; bytes: number }>('wartung:hoertexte'),
      hoertexteAufraeumen: () => call<{ dateien: string[]; bytes: number }>('wartung:hoertexteAufraeumen')
    },
    verbrauch: {
      /** Monate, Tage und Limits (09.10.2026, shared/verbrauch.ts) */
      get: () => call<import('./verbrauch').VerbrauchsDaten>('verbrauch:get'),
      /** ElevenLabs-Kontingent in Zeichen; null ohne Schlüssel oder Auskunft */
      kontingent: () => call<{ verbraucht: number; grenze: number; erneuert: string | null; tarif: string } | null>('verbrauch:kontingent')
    },
    /** Briefkopf (29.09.2026): Zertifikat für die digitale Signatur wählen – im Netzzugang gesperrt */
    briefkopf: {
      zertifikatWaehlen: () => call<string | null>('briefkopf:zertifikat')
    },
    /** Schulpaket (F8): Material als Datei weitergeben – im Netzzugang gesperrt */
    paket: {
      erstellen: (titel: string, auswahl: { art: PaketArt; id: string }[]) => call<string | null>('paket:erstellen', titel, auswahl),
      oeffnen: () => call<PaketVorschau | null>('paket:oeffnen'),
      einlesen: () => call<{ art: PaketArt; id: string; name: string }[]>('paket:einlesen'),
      /** Beim Start per „Öffnen mit" übergebenes Paket (einmal) */
      startdatei: () => call<PaketVorschau | null>('paket:startdatei'),
      /** Paket, das geöffnet wurde, während die App schon lief */
      onVonAussen: (cb: (v: PaketVorschau | { fehler: string }) => void) => extras.subscribe('paket:vonAussen', cb as (value: unknown) => void)
    },
    protokoll: {
      melden: (text: string) => call<void>('protokoll:melden', text),
      speichern: () => call<string | null>('protokoll:speichern')
    },
    /**
     * Das Fenster soll schließen: Vorher sichert die Oberfläche alles Anstehende und meldet
     * sich mit `gesichert()` zurück. Im Browser gibt es kein solches Ereignis.
     */
    fenster: {
      onSchliessen: (cb: () => void) => extras.subscribe('fenster:schliessen', () => cb()),
      gesichert: () => call<void>('fenster:gesichert'),
      /** Es laufen noch Aufträge und die Oberfläche fragt nach: Das Schließen wartet auf die Antwort */
      rueckfrage: () => call<void>('fenster:rueckfrage'),
      /** Die Lehrkraft will weiterarbeiten: Das Fenster bleibt offen */
      bleiben: () => call<void>('fenster:bleiben')
    },
    /** Strukturformeln (22.12.2026): Stoffe außerhalb der Molekülliste mit RDKit prüfen – null = keine Prüfung möglich */
    chemie: {
      smilesPruefen: (liste: { smiles: string; formel: string }[]) => call<SmilesErgebnis[] | null>('chemie:smiles-pruefen', liste)
    },
    ai: {
      status: () => call<AiStatus>('ai:status'),
      /** Prüft den Schlüssel, lädt die Modellliste neu; liefert die Anzahl gefundener Modelle */
      test: (provider: AiProviderId) => call<number>('ai:test', provider),
      subscriptionStatus: (provider: AiProviderId) => call<SubscriptionStatus>('ai:subscription-status', provider),
      subscriptionModels: (provider: AiProviderId) => call<ModelOption[]>('ai:subscription-models', provider),
      /** Liefert die Dauer der Test-Anfrage in Sekunden */
      subscriptionTest: (provider: AiProviderId) => call<number>('ai:subscription-test', provider),
      /** Erzeugt ein Testbild über das Abo (data:-URL) */
      subscriptionImageTest: (provider: AiProviderId) => call<string>('ai:subscription-image-test', provider),
      /** Lädt das Programm des Anbieters herunter (Fortschritt über onSetupEvent) */
      install: (provider: AiProviderId) => call<void>('ai:install', provider),
      loginStart: (provider: AiProviderId) => call<void>('ai:login-start', provider),
      loginCode: (provider: AiProviderId, code: string) => call<void>('ai:login-code', provider, code),
      loginCancel: (provider: AiProviderId) => call<void>('ai:login-cancel', provider),
      openLoginPage: (url: string) => call<void>('ai:login-open', url),
      /** Meldet, wie weit die Antwort einer laufenden Anfrage gediehen ist */
      onProgress: (cb: (progress: AiProgress) => void) => extras.subscribe('ai:progress', cb as (value: unknown) => void),
      onSetupEvent: (cb: (event: SetupEvent) => void) => extras.subscribe('ai:setup-event', cb as (value: unknown) => void),
      models: (provider: AiProviderId, kind: ModelKind, refresh = false) => call<ModelListResult>('ai:models', provider, kind, refresh),
      onModelsUpdated: (cb: (notes: string[]) => void) => extras.subscribe('models:updated', cb as (value: unknown) => void),
      structured: <T>(req: StructuredRequest) => {
        // Der Rückruf für den Teiltext lebt nur in der Oberfläche (shared/auftraege.ts) – er ließe sich nicht übertragen
        const { onTeilText: _rueckruf, ...anfrage } = req
        return call<T>('ai:structured', anfrage)
      },
      /** Sucht im offenen Netz nach Fundstellen; leere Liste, wenn der Anbieter das nicht kann */
      websuche: (auftrag: string, anfrageId?: string) => call<Netzfund[]>('ai:websuche', auftrag, anfrageId),
      // Referenzbild (15.12.2026): Vorlage einer Figur als data:-Adresse – dieselbe Figur in neuer Szene
      image: (prompt: string, anfrageId?: string, referenz?: string) => call<string>('ai:image', prompt, anfrageId, ...(referenz ? [referenz] : [])),
      /**
       * Bricht eine laufende oder wartende Anfrage ab (Kennung = `progressId` bzw. `anfrageId`).
       * Die Anfrage endet dann mit der Abbruchmeldung aus @shared/abbruch – kein Fehler.
       */
      cancel: (anfrageId: string) => call<void>('ai:cancel', anfrageId),
      /**
       * Meldet, ob eine Anfrage auf einen freien Platz wartet (höchstens drei laufen zugleich).
       * Beim Warten steht dabei, wie viele Plätze abgebrochene Anfragen noch halten (davon Bilder).
       */
      onPlatz: (cb: (platz: { id: string; zustand: 'wartend' | 'laufend'; abgebrochen?: number; abgebrocheneBilder?: number; platz?: number }) => void) =>
        extras.subscribe('ai:platz', cb as (value: unknown) => void),
      /**
       * Nur über das Netz (iPad-App „Abo über den PC", Browser, 30.09.2026): Die Verbindung zum PC
       * ist während einer Anfrage abgerissen bzw. wieder da; `wiederholt` = die App war im
       * Hintergrund, die Anfrage wird nach der Rückkehr erneut gestellt (API-Modus auf dem iPad).
       */
      onVerbindung: (cb: (v: { id: string; zustand: 'unterbrochen' | 'verbunden' | 'wiederholt' }) => void) =>
        extras.subscribe('ai:verbindung', cb as (value: unknown) => void)
    },
    cefr: {
      get: () => call<CefrTable>('cefr:get')
    },
    designs: {
      list: () => call<DesignTemplate[]>('designs:list'),
      save: (design: DesignTemplate) => call<DesignTemplate[]>('designs:save', design),
      delete: (id: string) => call<DesignTemplate[]>('designs:delete', id),
      setDefault: (id: string) => call<DesignTemplate[]>('designs:set-default', id)
    },
    branding: {
      getLogo: () => call<string | null>('branding:get-logo'),
      setLogo: (pngDataUrl: string) => call<void>('branding:set-logo', pngDataUrl),
      removeLogo: () => call<void>('branding:remove-logo'),
      getUnterschrift: () => call<string | null>('branding:get-unterschrift'),
      setUnterschrift: (pngDataUrl: string) => call<void>('branding:set-unterschrift', pngDataUrl),
      removeUnterschrift: () => call<void>('branding:remove-unterschrift')
    },
    /** Selbst gestaltete Piktogramme; gelten für alle Programme */
    pictograms: {
      get: () => call<Record<string, string>>('pictograms:get'),
      set: (id: string, pngDataUrl: string) => call<void>('pictograms:set', id, pngDataUrl),
      remove: (id: string) => call<void>('pictograms:remove', id),
      reset: () => call<void>('pictograms:reset')
    },
    /** In der App gespeicherte Vokabeltests */
    tests: {
      list: () => call<SavedTestMeta[]>('tests:list'),
      get: (id: string) => call<SavedTest>('tests:get', id),
      save: (input: SavedTestInput) => call<SavedTestMeta>('tests:save', input),
      delete: (id: string) => call<SavedTestMeta[]>('tests:delete', id)
    },
    /** In der App gespeicherte Klassenarbeiten */
    /** Neue Programme (Großprogramm 0.4) – gemeinsame Ablage im Hauptprozess */
    rueckmeldungen: dokumentAblage('rueckmeldungen'),
    elternbriefe: dokumentAblage('elternbriefe'),
    /** Tafelbilder (30.09.2026) */
    tafelbilder: dokumentAblage('tafelbilder'),
    /** Rückmeldung (29.09.2026): Vorlagen für Bewertungstabellen, gemerkte Nachteilsausgleiche (nur auf diesem Rechner) */
    bewertungstabellen: dokumentAblage('bewertungstabellen'),
    nachteilsausgleiche: dokumentAblage('nachteilsausgleiche'),
    /** Papierkorb (09.12.2026, Explorer Etappe 4): gelöschtes Material 30 Tage wiederherstellbar (main/services/storage/papierkorb.ts) */
    /** Hörtext-App (10.12.2026, shared/hoertextBestand.ts): alle Hörtexte; Aufnahme in den Papierkorb und zurück */
    // Meine Bausteine (14.12.2026, shared/bausteinVorlagen.ts)
    bausteine: {
      liste: () => call<import('./bausteinVorlagen').BausteinVorlage[]>('bausteine:liste'),
      speichern: (v: import('./bausteinVorlagen').BausteinVorlage) => call<import('./bausteinVorlagen').BausteinVorlage>('bausteine:speichern', v),
      loeschen: (id: string) => call<boolean>('bausteine:loeschen', id)
    },
    // KI-Schlagwörter für Hörtexte und Lernvideos (16.12.2026, shared/schlagwoerter.ts)
    schlagwoerter: {
      liste: () => call<Record<string, import('./schlagwoerter').MedienSchlagwoerter>>('schlagwoerter:liste'),
      setzen: (eintraege: import('./schlagwoerter').MedienSchlagwoerter[]) =>
        call<Record<string, import('./schlagwoerter').MedienSchlagwoerter>>('schlagwoerter:setzen', eintraege)
    },
    hoertexte: {
      liste: () => call<import('./hoertextBestand').HoertextEintrag[]>('hoertexte:liste'),
      /** Eigene Hörtexte ohne Material (12.12.2026, shared/hoertext.ts) */
      eigene: () => call<import('./hoertext').EigenerHoertext[]>('hoertexte:eigene'),
      eigener: (id: string) => call<import('./hoertext').EigenerHoertext | null>('hoertexte:eigener', id),
      eigenenSpeichern: (h: import('./hoertext').EigenerHoertext) => call<import('./hoertext').EigenerHoertext>('hoertexte:eigenen-speichern', h),
      eigenenKorb: (id: string, hinein: boolean) => call<import('./hoertext').EigenerHoertext>('hoertexte:eigenen-korb', id, hinein),
      /** Bearbeiteten Hörtext in ein (nicht offenes) Material schreiben */
      setzen: (art: string, docId: string, block: unknown) => call<number>('hoertexte:setzen', art, docId, block),
      /** `offen`: „art:docId" der offenen Materialien – die ändert die Oberfläche selbst */
      aufnahmeInKorb: (datei: string, offen: string[]) =>
        call<{ datei: string; bis: string; materialien: string[] }>('hoertexte:aufnahme-in-korb', datei, offen),
      aufnahmeAusKorb: (datei: string, offen: string[]) => call<{ ok: boolean; materialien: string[] }>('hoertexte:aufnahme-aus-korb', datei, offen)
    },
    // Lernvideo-App (Etappe 2, 10.12.2026)
    lernvideos: {
      liste: () => call<import('./lernvideo').Lernvideo[]>('lernvideos:liste'),
      holen: (id: string) => call<import('./lernvideo').Lernvideo | null>('lernvideos:holen', id),
      speichern: (v: import('./lernvideo').Lernvideo) => call<import('./lernvideo').Lernvideo>('lernvideos:speichern', v),
      /** Transkript neu holen (12.12.2026) */
      transkript: (id: string) => call<import('./lernvideo').Lernvideo>('lernvideos:transkript', id),
      /** Vorschaubild eines YouTube-Videos über die App (12.12.2026) */
      ytBild: (id: string) => call<string | null>('lernvideos:yt-bild', id),
      /** In den Papierkorb (hinein = true) oder zurück */
      korb: (id: string, hinein: boolean) => call<import('./lernvideo').Lernvideo>('lernvideos:korb', id, hinein),
      datei: (id: string, daten: Uint8Array, mime: string, teil?: string) =>
        call<{ fileName: string; bytes: number; mime: string }>('lernvideos:datei', id, daten, mime, teil),
      dateiLesen: (fileName: string) => call<Uint8Array | null>('lernvideos:datei-lesen', fileName),
      /** Adresse für Lernende (nur am Server, sonst null) */
      adresse: (id: string) => call<string | null>('lernvideos:adresse', id),
      // Etappe 3 (10.12.2026): Sprecher-Avatar (HeyGen) und Anschauungsclips (Gemini Omni)
      avatare: () => call<{ id: string; name: string; geschlecht?: string; vorschauBild?: string }[]>('lernvideos:avatare'),
      /** `schaetzungEuro`: die bestätigte Schätzung – der Server prüft damit das Monatsbudget (Schulschlüssel) */
      sprecherStarten: (id: string, avatar: { id: string; name: string; vorschauBild?: string }, schaetzungEuro: number) =>
        call<{ video: import('./lernvideo').Lernvideo; sekunden: number }>('lernvideos:sprecher-starten', id, avatar, schaetzungEuro),
      sprecherStand: (id: string) => call<import('./lernvideo').Lernvideo>('lernvideos:sprecher-stand', id),
      sprecherEntfernen: (id: string) => call<import('./lernvideo').Lernvideo>('lernvideos:sprecher-entfernen', id),
      clip: (id: string, szeneId: string, prompt: string, sekunden: number) =>
        call<{ video: import('./lernvideo').Lernvideo; sekunden: number }>('lernvideos:clip', id, szeneId, prompt, sekunden),
      clipEntfernen: (id: string, szeneId: string) => call<import('./lernvideo').Lernvideo>('lernvideos:clip-entfernen', id, szeneId)
    },
    papierkorb: {
      list: () => call<PapierkorbEintrag[]>('papierkorb:list'),
      wiederherstellen: (id: string) => call<{ art: string; id: string; name: string }>('papierkorb:wiederherstellen', id),
      loeschen: (id: string) => call<PapierkorbEintrag[]>('papierkorb:loeschen', id),
      leeren: () => call<PapierkorbEintrag[]>('papierkorb:leeren')
    },
    exams: {
      list: () => call<SavedExamMeta[]>('exams:list'),
      get: (id: string) => call<SavedExam>('exams:get', id),
      save: (input: SavedExamInput) => call<SavedExamMeta>('exams:save', input),
      delete: (id: string) => call<SavedExamMeta[]>('exams:delete', id)
    },
    /** In der App gespeicherte Grammatiktests */
    kurztests: {
      list: () => call<SavedKurztestMeta[]>('kurztests:list'),
      get: (id: string) => call<SavedKurztest>('kurztests:get', id),
      save: (input: SavedKurztestInput) => call<SavedKurztestMeta>('kurztests:save', input),
      delete: (id: string) => call<SavedKurztestMeta[]>('kurztests:delete', id)
    },
    grammarTests: {
      list: () => call<SavedGrammarTestMeta[]>('grammarTests:list'),
      get: (id: string) => call<SavedGrammarTest>('grammarTests:get', id),
      save: (input: SavedGrammarTestInput) => call<SavedGrammarTestMeta>('grammarTests:save', input),
      delete: (id: string) => call<SavedGrammarTestMeta[]>('grammarTests:delete', id)
    },
    sheets: {
      list: () => call<SavedWorksheetMeta[]>('sheets:list'),
      get: (id: string) => call<SavedWorksheet>('sheets:get', id),
      save: (input: SavedWorksheetInput) => call<SavedWorksheetMeta>('sheets:save', input),
      /** Nur das Vorschaubild nachtragen (Datum bleibt) */
      thumb: (id: string, thumb: string) => call<SavedWorksheetMeta | null>('sheets:thumb', id, thumb),
      delete: (id: string) => call<SavedWorksheetMeta[]>('sheets:delete', id)
    },
    textbooks: {
      list: () => call<TextbookMeta[]>('textbooks:list'),
      get: (id: string) => call<Textbook>('textbooks:get', id),
      save: (books: Textbook[]) => call<TextbookMeta[]>('textbooks:save', books),
      delete: (id: string) => call<TextbookMeta[]>('textbooks:delete', id)
    },
    /**
     * Grammatikformen je Lehrwerk-Band (12.10.2026, App „Grammatikformen"): Bearbeitungen, die die eingebaute Liste
     * (renderer/src/shared/lehrwerkGrammatik.ts) überlagern – am Server gemeinsam, ändern nur Admin/Fachobleute
     */
    lehrwerkGrammatik: {
      list: () => call<LehrwerkGrammatikEintrag[]>('lehrwerkGrammatik:list'),
      save: (eintrag: LehrwerkGrammatikEintrag) => call<LehrwerkGrammatikEintrag[]>('lehrwerkGrammatik:save', eintrag),
      delete: (lehrwerkId: string) => call<LehrwerkGrammatikEintrag[]>('lehrwerkGrammatik:delete', lehrwerkId)
    },
    /** Listen unregelmäßiger Verben je Lehrwerk-Band (30.09.2026, shared/verben.ts) */
    verbLists: {
      list: () => call<VerbListeMeta[]>('verbLists:list'),
      get: (id: string) => call<VerbListe>('verbLists:get', id),
      save: (liste: VerbListe) => call<VerbListeMeta[]>('verbLists:save', liste),
      delete: (id: string) => call<VerbListeMeta[]>('verbLists:delete', id)
    },
    /**
     * Themenbereiche je Fach und die Zuordnung der Materialien (Paket 10b, src/shared/themen.ts).
     * Jeder Aufruf liefert den ganzen neuen Stand zurück.
     */
    themen: {
      list: () => call<ThemenDaten>('themen:list'),
      /** Anlegen oder umbenennen */
      bereich: (b: Pick<Themenbereich, 'id' | 'fachId' | 'name'> & Partial<Themenbereich>) => call<ThemenDaten>('themen:bereich', b),
      /** Löschen samt Unterbereichen – die Materialien rücken in den Oberbereich bzw. nach „Ohne Themenbereich" */
      delete: (id: string) => call<ThemenDaten>('themen:delete', id),
      /** Unter einen anderen Bereich hängen oder nach oben (null) – Paket 12 */
      verschieben: (id: string, elternId: string | null) => call<ThemenDaten>('themen:verschieben', id, elternId),
      /** Zuordnungen setzen; null entfernt den Eintrag */
      zuordnen: (eintraege: Record<string, Zuordnung | null>) => call<ThemenDaten>('themen:zuordnen', eintraege),
      /** Verknüpfungen (09.12.2026): Material zusätzlich in einem Ordner zeigen (an) bzw. die Verknüpfung entfernen */
      verknuepfen: (bereichId: string, schluessel: string[], an: boolean) => call<ThemenDaten>('themen:verknuepfen', bereichId, schluessel, an),
      /** Vorschläge der Automatik übernehmen und für diese Fächer die Automatik einschalten */
      uebernehmen: (vorschlaege: BereichsUebernahme[], automatik: string[]) => call<ThemenDaten>('themen:uebernehmen', vorschlaege, automatik),
      reihenfolge: (schluessel: string, liste: string[]) => call<ThemenDaten>('themen:reihenfolge', schluessel, liste),
      automatik: (fachId: string, an: boolean) => call<ThemenDaten>('themen:automatik', fachId, an)
    },
    /** Lehrplan-Themen eines Landes (resources/lehrplaene/<LAND>.json, Paket 12/14); null = keine Datei */
    lehrplan: {
      themen: (stateId: string) => call<LehrplanDatei | null>('lehrplan:themen', stateId)
    },
    /** Schulverzeichnis (resources/schulen, Paket 13) – Suche, Vorgabe-Logo, Quellenvermerk */
    schulen: {
      suche: (text: string, opt: SuchOptionen) => call<SchulTreffer[]>('schulen:suche', text, opt),
      logo: (id: string) => call<string | null>('schulen:logo', id),
      quellen: () => call<{ stand: string; anzahl: number; quellen: SchulQuelle[] }>('schulen:quellen')
    },
    library: {
      list: () => call<SavedVocabList[]>('library:list'),
      save: (list: SavedVocabList) => call<SavedVocabList[]>('library:save', list),
      delete: (id: string) => call<SavedVocabList[]>('library:delete', id)
    },
    images: {
      searchOpenMoji: (q: string) => call<OpenMojiHit[]>('images:openmoji-search', q),
      openMojiSvg: (hex: string) => call<string>('images:openmoji-svg', hex),
      searchOnline: (q: string, source: OnlineImageSource, optionen?: { bildart?: 'photo' | 'illustration' | 'vector' }) =>
        call<OnlineImageHit[]>('images:online-search', q, source, optionen),
      fetch: (url: string) => call<string>('images:fetch', url)
    },
    sources: {
      /** Prüft, ob der Wortlaut einer Textquelle unter der angegebenen Adresse steht */
      checkQuote: (url: string, quote: string) => call<QuoteCheck>('sources:check-quote', url, quote),
      checkMedia: (url: string, expect: string[]) => call<MediaCheck>('sources:check-media', url, expect),
      /** Sucht Originalmaterial in den freien Archiven (Wikisource, Projekt Gutenberg) */
      suche: (anfrage: Materialanfrage) => call<Quellentreffer[]>('sources:suche', anfrage),
      /** Laedt den Wortlaut einer Quelle – auch fuer Fundstellen, die die KI selbst gefunden hat */
      laden: (url: string) => call<GeladeneQuelle>('sources:laden', url),
      /** Abgelehnte Quellen – eine Liste für alle Programme (01.10.2026) */
      ablehnungen: () => call<AblehnungsDaten>('sources:ablehnungen'),
      /** „Für dieses Thema ausblenden" (umfang: 'thema', mit thema) oder „Nie wieder vorschlagen" (umfang: 'global') */
      ablehnen: (eingaben: (AblehnungsEingabe & { thema?: string })[] | (AblehnungsEingabe & { thema?: string })) =>
        call<AblehnungsDaten>('sources:ablehnen', eingaben),
      /** Ablehnung aufheben: eine Seite (url) oder alle Ausblendungen eines Themas (thema) */
      ablehnungAufheben: (auswahl: { url?: string; thema?: string }) => call<AblehnungsDaten>('sources:ablehnung-aufheben', auswahl),
      /** Titel, Beschreibung und Transkript eines YouTube-Videos – Material aus einer Adresse (26.09.2026) */
      video: (url: string) => call<VideoQuelle>('sources:video', url),
      /** Filmdatei am PC wählen und von Gemini ein Sequenzprotokoll schreiben lassen (24.12.2026); null = abgebrochen */
      untertitelSuche: (titel: string, sprachen?: string) => call<UntertitelTreffer[]>('sources:untertitel-suche', titel, sprachen),
      untertitelLaden: (fileId: number) => call<{ name: string; text: string; rest?: number }>('sources:untertitel-laden', fileId),
      filmdatei: () => call<({ name: string } & ({ protokoll: string } | { fehler: string })) | null>('sources:filmdatei')
    },
    /** Maskottchen für Illustrationen (26.09.2026) – Ablage im Profil unter maskottchen/ */
    maskottchen: {
      list: () => call<MaskottchenInfo[]>('maskottchen:list'),
      save: (eingabe: { id: string; name: string; beschreibung: string; quelle: 'ki' | 'upload'; vorlage?: string; schule?: boolean }) =>
        call<MaskottchenInfo>('maskottchen:save', eingabe),
      pose: (id: string, pose: string, dataUrl: string) => call<MaskottchenInfo>('maskottchen:pose', id, pose, dataUrl),
      deletePose: (id: string, pose: string) => call<MaskottchenInfo | null>('maskottchen:delete-pose', id, pose),
      delete: (id: string) => call<MaskottchenInfo[]>('maskottchen:delete', id)
    },
    /** Hörtexte vertonen (ElevenLabs) */
    /** Medienbank der Vokabeln (05.10.2026, shared/medienbank.ts) – ändern am Server nur Admins */
    medien: {
      /** `stufe`: Bildstufe der Lernenden (07.10.2026) – fehlt das Bild dieser Stufe, kommt das der nächstliegenden */
      /** Wörter oder Anfragen mit Bedeutung und Wortart (21.10.2026) – Bilder dann in `bilder`, lesen über `bildVon` */
      eintraege: (sprache: string, woerter: (string | MedienAnfrage)[], stufe?: Bildstufe) =>
        call<Record<string, MedienSicht>>('medien:eintraege', sprache, woerter, stufe),
      /** Datei als data-URL (Ton, Bild in voller Größe); null, wenn es sie nicht mehr gibt */
      datei: (datei: string) => call<string | null>('medien:datei', datei),
      /** Standardstimmen je Sprache: weibliche und männliche Fassung (07.10.2026) */
      stimmen: () => call<Record<string, Stimmen>>('medien:stimmen'),
      stimmeSetzen: (sprache: string, stimme: string, lage: Stimmlage = 'w') => call<Record<string, Stimmen>>('medien:stimme-setzen', sprache, stimme, lage),
      bildSetzen: (
        sprache: string,
        wort: string,
        b: { dataUrl: string; herkunft: 'suche' | 'ki'; nachweis: string; kandidaten?: MedienKandidat[]; kiAbgelehnt?: boolean },
        stufe: Bildstufe = 's2',
        /** Bedeutung (21.10.2026): das Bild gehört dann zu ihr statt zum Wort */
        sinn?: SinnAngabe
      ) => call<MedienBild>('medien:bild-setzen', sprache, wort, b, stufe, sinn),
      bildLoeschen: (sprache: string, wort: string, stufe: Bildstufe = 's2', sinn?: SinnAngabe) =>
        call<void>('medien:bild-loeschen', sprache, wort, stufe, sinn),
      /** Die KI sieht für diese Stufe kein eindeutiges Bild (abstraktes Wort) – merken */
      ohneBild: (sprache: string, wort: string, stufe: Bildstufe, sinn?: SinnAngabe) => call<void>('medien:ohne-bild', sprache, wort, stufe, sinn),
      /** Bedeutungen zuordnen (21.10.2026): je Anfrage die Bedeutung – oder die Kandidaten für die KI */
      sinneZuordnen: (sprache: string, anfragen: MedienAnfrage[]) => call<SinnZuordnung[]>('medien:sinne-zuordnen', sprache, anfragen),
      /** Ergebnis der KI: zu Bedeutung `ziel` oder 'neu' */
      sinnFestlegen: (sprache: string, wort: string, wortart: Wortart, deutsch: string, ziel: string) =>
        call<{ id: string; deutsch: string }>('medien:sinn-festlegen', sprache, wort, wortart, deutsch, ziel),
      /** Was auf die Klärung wartet (Synonyme, alte Bilder mehrdeutiger Wörter) */
      sinnStand: () => call<{ klaeren: number; offen: number; liste: SinnStandEintrag[] }>('medien:sinn-stand'),
      sinneZusammenfuehren: (schluessel: string, gruppen: string[][]) => call<number>('medien:sinne-zusammenfuehren', schluessel, gruppen),
      altbildZuordnen: (schluessel: string, datei: string, id: string | null) => call<boolean>('medien:altbild-zuordnen', schluessel, datei, id),
      /** App „Mehrdeutig" (21.10.2026): Wörter aller Bücher mit Fundstellen und Bedeutungen, seitenweise */
      mehrdeutigListe: (o: { filter?: MehrdeutigFilter; suche?: string; sprache?: string; stufe?: Bildstufe; seite?: number; jeSeite?: number }) =>
        call<{ zeilen: MehrdeutigZeile[]; gesamt: number; sprachen: string[]; klaerung: number }>('medien:mehrdeutig-liste', o),
      /** „Bild passt": Bedeutung und Bild geprüft (`an` = false nimmt es zurück) */
      sinnGeprueft: (schluessel: string, id: string, an = true) => call<void>('medien:sinn-geprueft', schluessel, id, an),
      /** „Wort geklärt": von Hand abgehakt, fällt aus dem Klärungsbedarf (`an` = false nimmt es zurück) */
      wortGeklaert: (schluessel: string, an = true) => call<void>('medien:wort-geklaert', schluessel, an),
      sinnWortart: (schluessel: string, id: string, wortart: Wortart) => call<void>('medien:sinn-wortart', schluessel, id, wortart),
      sinnBezeichnung: (schluessel: string, id: string, deutsch: string) => call<void>('medien:sinn-bezeichnung', schluessel, id, deutsch),
      /** Eine Übersetzung einer anderen Bedeutung zuordnen bzw. einer neuen ('neu', dann mit Wortart); liefert deren Kennung */
      varianteVerschieben: (schluessel: string, uebersetzung: string, ziel: string, wortart?: Wortart) =>
        call<string>('medien:variante-verschieben', schluessel, uebersetzung, ziel, wortart),
      tonSetzen: (
        sprache: string,
        wort: string,
        art: TonArt,
        t: { dataUrl: string; stimme: string; text: string; gesprochen?: string; pruefung?: TonPruefung; behalteVorher?: boolean; grund?: string },
        lage: Stimmlage = 'w'
      ) => call<MedienTon>('medien:ton-setzen', sprache, wort, art, t, lage),
      /** Prüfung per Messung an einer vorhandenen Aufnahme speichern (12.10.2026); true = gespeichert */
      tonPruefung: (sprache: string, wort: string, art: TonArt, lage: Stimmlage, satz: string | undefined, datei: string, p: TonPruefung) =>
        call<boolean>('medien:ton-pruefung', sprache, wort, art, lage, satz, datei, p),
      /** Fassung eines geschlechtsbezogenen Beispielsatzes (12.10.2026); null = vergessen */
      fassungSetzen: (sprache: string, wort: string, original: string, f: Partial<SatzFassung> | null) =>
        call<SatzFassung | null>('medien:fassung-setzen', sprache, wort, original, f),
      tonLoeschen: (sprache: string, wort: string, art: TonArt, satz?: string, lage: Stimmlage = 'w') =>
        call<void>('medien:ton-loeschen', sprache, wort, art, satz, lage),
      /** Erzeugungssperre (10.10.2026, `tonKennung`): true = frei, false = ein anderer erzeugte eben – erst nachsehen */
      tonReservieren: (kennung: string) => call<boolean>('medien:ton-reservieren', kennung),
      tonFreigeben: (kennung: string) => call<void>('medien:ton-freigeben', kennung),
      /** Darf diese Person die Medienbank (und gemeinsame Lehrwerke) bearbeiten? */
      admin: () => call<boolean>('medien:admin')
    },
    audio: {
      voices: () => call<TtsVoice[]>('audio:voices'),
      speak: (req: TtsRequest) => call<TtsResult>('audio:speak', req),
      /** Hörprobe einer Stimme als data:-Adresse – kostet kein Kontingent */
      preview: (voiceId: string) => call<string>('audio:preview', voiceId),
      /** Stimmen der ElevenLabs-Bibliothek zu Sprache und Geschlecht (07.10.2026); `gesperrt` = Grund, warum nicht nutzbar */
      bibliothek: (sprache: string, geschlecht: 'female' | 'male') =>
        call<{ stimmen: BibliotheksStimme[]; gesperrt: string }>('audio:bibliothek', sprache, geschlecht),
      /** Bibliotheksstimme ins ElevenLabs-Konto übernehmen; liefert die Kennung im Konto */
      bibliothekUebernehmen: (owner: string, voiceId: string, name: string) => call<string>('audio:bibliothek-uebernehmen', owner, voiceId, name),
      /** Gespeicherte Datei erneut laden; null, wenn sie nicht mehr da ist */
      read: (fileName: string) => call<string | null>('audio:read', fileName),
      /** Eigene MP3 (z. B. Original-Hördatei des Verlags) als Aufnahme des Bausteins `id` ablegen (29.09.2026) */
      import: (id: string, daten: Uint8Array) => call<{ fileName: string; dataUrl: string; bytes: number; freigabe?: string }>('audio:import', id, daten),
      showInFolder: (fileName: string) => call<void>('audio:show', fileName)
    },
    files: {
      docxToHtml: (data: Uint8Array) => call<string>('files:docx-html', data),
      /** `ziel`: wohin die Datei gehört – die iPad-App legt danach unter Schulmaterial ab, der PC ignoriert es */
      save: async (defaultName: string, filters: FileFilter[], data: Uint8Array | string, ziel?: AblageZiel) => {
        const z = ortWahl ? await ortWahl(ziel) : ziel
        if (z === null) return null
        return mitRueckfrage(z, (zz) => call<string | null>('files:save', defaultName, filters, data, zz))
      },
      open: async (filters: FileFilter[]) => {
        const gewaehlt = dateiWahl ? await dateiWahl(filters) : undefined
        if (gewaehlt !== undefined) return gewaehlt
        return call<OpenedFile | null>('files:open', filters)
      },
      launchFile: () => call<OpenedFile | null>('files:launch-file'),
      /** Mehrere Pfade: auf dem iPad gemeinsam teilen; am PC zeigt der Explorer den ersten */
      showInFolder: (path: string | string[]) => call<void>('files:show', path),
      /** Ordner wählen, in den mehrere Dateien auf einmal gehen; null bei Abbruch */
      chooseFolder: (title?: string) => call<string | null>('files:choose-folder', title),
      /**
       * Datei in den gewählten Ordner legen; liefert den Pfad. Gibt es den Namen schon: ohne `beiVorhanden`
       * Fehler „VORHANDEN:" (shared/vorhanden.ts), sonst ersetzen bzw. „… (2)".
       */
      saveInFolder: (folder: string, name: string, data: Uint8Array | string, beiVorhanden?: BeiVorhanden) =>
        call<string>('files:save-in-folder', folder, name, data, beiVorhanden),
      openFolder: (folder: string) => call<void>('files:open-folder', folder),
      pathOf: (file: File) => extras.pathOf(file)
    },
    exporter: {
      pdf: async (
        html: string,
        defaultName: string,
        opts?: {
          fillable?: boolean
          audio?: { id: string; fileName: string; title: string; base64: string }[]
          signatur?: { passwort: string; grund?: string; name?: string }
          /** Nur diese Seiten (1-basiert) – für Dokumente ohne Seitenzahlen (shared/seitenPdf.ts) */
          seiten?: number[]
        },
        /** Wohin die Datei gehört (iPad: Schulmaterial; der PC ignoriert es) */
        ziel?: AblageZiel
      ) => {
        const z = ortWahl ? await ortWahl(ziel) : ziel
        if (z === null) return null
        const fertig = await vorbereitet(html)
        return mitRueckfrage(z, (zz) => call<string | null>('export:pdf', fertig, defaultName, opts, zz))
      },
      /** Wie `pdf`, aber ohne Dialog in einen schon gewählten Ordner (siehe files.chooseFolder) */
      pdfInFolder: (
        folder: string,
        html: string,
        name: string,
        opts?: { fillable?: boolean; audio?: { id: string; fileName: string; title: string; base64: string }[]; seiten?: number[] },
        beiVorhanden?: BeiVorhanden
      ) => vorbereitet(html).then((h) => call<string>('export:pdf-in-folder', folder, h, name, opts, beiVorhanden)),
      fillablePreview: (html: string, audio?: { id: string; fileName: string; title: string; base64: string }[]) =>
        vorbereitet(html).then((h) => call<Uint8Array>('export:fillable-preview', h, audio)),
      /** Ohne Optionen: Druckdialog von Windows; mit Optionen: direkt drucken (aus der Druckvorschau) */
      print: (html: string, options?: PrintOptions) => vorbereitet(html).then((h) => call<void>('export:print', h, options)),
      preview: (html: string) => vorbereitet(html).then((h) => call<Uint8Array>('export:preview', h)),
      printers: () => call<PrinterInfo[]>('export:printers')
    }
  }
}

export type SchulAppsApi = ReturnType<typeof buildApi>
