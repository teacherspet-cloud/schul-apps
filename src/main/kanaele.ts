/**
 * Alle Aufrufe der Oberfläche – für den PC (Electron) und für die iPad-App (Capacitor).
 *
 * Bis 29.09.2026 stand diese Sammlung in main/index.ts und kannte Electron direkt. Für die
 * eigenständige iPad-App läuft derselbe Code im WKWebView, ohne Node und ohne Electron. Was je
 * Gerät verschieden ist – Dialoge, Ordner, Drucken, der Netzzugang, die Sicherungen –, kommt
 * deshalb über die `Umgebung`. Alles andere (Ablagen, KI, Bilder, Quellen, PDF-Nachbearbeitung)
 * ist hier genau einmal beschrieben. So kann keine der beiden Apps einen Aufruf kennen, den die
 * andere nicht hat (Prüfung: tests/mobilKanaele.test.ts).
 *
 * Electron-Fassung der Umgebung: main/umgebung.ts. iPad-Fassung: mobil/umgebung.ts.
 */
import {
  bildLoeschen,
  bildSetzen,
  altbildZuordnen,
  mehrdeutigListe,
  sinnBezeichnung,
  sinnGeprueft,
  wortGeklaert,
  sinnWortart,
  varianteVerschieben,
  sinneZuordnen,
  sinnFestlegen,
  sinneZusammenfuehren,
  sinnStand,
  medienDatei,
  medienFuer,
  ohneBildMerken,
  stimmeSetzen,
  stimmenLesen,
  tonFreigeben,
  tonLoeschen,
  tonReservieren,
  tonSetzen,
  tonPruefungSetzen,
  fassungSetzen
} from './services/storage/medienbank'
import type { TonPruefung } from '@shared/tonPruefung'
import type { SatzFassung } from '@shared/satzFassung'
import { istStufe, type Bildstufe, type Stimmlage, type TonArt } from '@shared/medienbank'
import { mitBildRegeln } from '@shared/bildRegeln'
import { alsAnfrage, sinnBereinigt, type MedienAnfrage } from '@shared/medienBedeutung'
import { istAdmin, nurAdmin } from './services/rolle'
import { ABLAGEN, type DokumentEingabe } from './services/storage/dokumente'
import { inDenKorb, korbEndgueltig, korbLeeren, korbListe, korbWiederherstellen } from './services/storage/papierkorb'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { smilesListePruefen } from './services/chemie/rdkit'
import { basename, join } from 'path'
import {
  AI_PROVIDERS,
  AiProviderId,
  AiStatus,
  AppSettings,
  DeepPartial,
  economyActive,
  FileFilter,
  ModelKind,
  Materialanfrage,
  OnlineImageSource,
  SavedTestInput,
  SavedExamInput,
  SavedWorksheetInput,
  SavedVocabList,
  SecretName,
  SetupEvent,
  StructuredRequest,
  Textbook,
  TtsRequest,
  SavedGrammarTestInput,
  SavedKurztestInput,
  PcKiTest,
  AblageZiel
} from '@shared/types'
import type { PrinterInfo, PrintOptions } from '@shared/apiShape'
import { createCliProvider, sparModellCodex, subscriptionModels, subscriptionStatus } from './services/ai/cli'
import { generateSvgImage } from './services/ai/svg'
import { bildWege, mitErsatz, weg } from './services/ai/bildErsatz'
import { KiPlaetze } from './services/ai/kiPlaetze'
import { erlaubteWahl, platzSchluesselJetzt, platzZahlen, schulBudgetJetzt } from './services/ai/schulGrenzen'
import { attrappeAktiv, attrappeBild, attrappeBildErzeugen, attrappeBildsuche, attrappeQuelleLaden, attrappeQuellensuche } from './services/ai/attrappe'
import { istAbbruch } from '@shared/abbruch'
import { pdfMitSeiten } from '@shared/seitenPdf'
import { freierDateiname } from '@shared/dateiname'
import { vorhandenFehler, type BeiVorhanden } from '@shared/vorhanden'
import { cancelLogin, installCli, reopenLoginPage, startLogin, submitLoginCode } from './services/ai/setup'
import { createProvider, createTextProvider, getModelList, hatApiZugang, healModelSelection, kompatibelModell, refreshProvider } from './services/ai/models'
import { istKompatibel } from '@shared/kiAnbieter'
import { mitPdfMetadaten } from './services/export/pdfMetadaten'
import { htmlToPdfWithExtras, MEASURE_SCRIPT, type Gemessen, type Messen } from './services/export/fillablePdf'
import { fetchAsDataUrl, getOpenMojiSvg, searchOnline, searchOpenMoji } from './services/images/images'
import { checkMediaSource, checkQuote } from './services/images/sources'
import { ladeOriginalquelle, sucheOriginalquellen } from './services/sources/materialSuche'
import { ablehnungAufheben, leseAblehnungen, quelleAblehnen } from './services/storage/quellenAblehnungen'
import { youtubeBild } from './services/video/ytBild'
import { transkriptNeu, transkriptPruefen } from './services/video/transkript'
import { ladeVideo } from './services/sources/video'
import { filmdateiUeberGemini } from './services/sources/videoKi'
import { untertitelLaden, untertitelSuchen } from './services/sources/opensubtitles'
import { deleteMaskottchen, deletePose, listMaskottchen, saveMaskottchen, savePose } from './services/storage/maskottchen'
import {
  audioPath,
  bibliothekSuchen,
  bibliothekUebernehmen,
  elevenlabsKontingent,
  listVoices,
  previewVoice,
  readAudio,
  speak
} from './services/audio/elevenlabs'
import { importiereAudio } from './services/audio/importAudio'
import { deleteTextbook, getTextbook, listTextbooks, saveTextbooks } from './services/storage/textbooks'
import { listeLehrwerkGrammatik, loescheLehrwerkGrammatik, speichereLehrwerkGrammatik } from './services/storage/lehrwerkGrammatik'
import type { LehrwerkGrammatikEintrag } from '../renderer/src/shared/lehrwerkGrammatik'
import { deleteVerbList, getVerbList, listVerbLists, saveVerbList } from './services/storage/verbListen'
import type { VerbListe } from '@shared/verben'
import { deleteExam, getExam, listExams, saveExam } from './services/storage/exams'
import { deleteWorksheet, setWorksheetThumb, getWorksheet, listWorksheets, saveWorksheet } from './services/storage/worksheets'
import { docxToHtml } from './services/ocr/docx'
import type { DesignTemplate } from '@shared/design'
import { getLogo, getUnterschrift, removeLogo, removeUnterschrift, setLogo, setUnterschrift } from './services/storage/branding'
import { getPictograms, removeAllPictograms, removePictogram, setPictogram } from './services/storage/pictograms'
import { deleteGrammarTest, getGrammarTest, listGrammarTests, saveGrammarTest } from './services/storage/grammarTests'
import { deleteKurztest, getKurztest, listKurztests, saveKurztest } from './services/storage/kurztests'
import { deleteDesign, listDesigns, saveDesign, setDefaultDesign } from './services/storage/designs'
import { getCefrTable } from './services/storage/cefr'
import { deleteTest, getTest, listTests, saveTest } from './services/storage/vocabTests'
import { datenordnerKennung, deleteVocabList, getSecret, getSettings, listVocabLists, saveVocabList, setSecret, setSettings } from './services/storage/settings'
import {
  leseThemen,
  themenAutomatik,
  themenBereichLoeschen,
  themenBereichVerschieben,
  themenBereichSetzen,
  themenReihenfolge,
  themenUebernehmen,
  themenVerknuepfen,
  themenZuordnen
} from './services/storage/themen'
import { leseLehrplan } from './services/storage/lehrplan'
import type { SuchOptionen } from '@shared/schulsuche'
import { schulenSuchen, schulLogo, schulQuellen } from './services/storage/schulen'
import type { BereichsUebernahme, Themenbereich, Zuordnung } from '@shared/themen'
import { bestand, pruefeSicherung, sicherung, werkszustand, wiederherstellen } from './services/storage/wartung'
import { ruhendZustand } from './services/storage/ruhend'
import { raeumeHoertexteAuf, verwaisteHoertexte } from './services/storage/hoertexteAufraeumen'
import { aufnahmeAusKorb, aufnahmeInKorb, hoertextListe, hoertextSetzen } from './services/storage/hoertextBestand'
import { vorlageLoeschen, vorlagenListe, vorlageSpeichern } from './services/storage/bausteinVorlagen'
import { schlagwoerterListe, schlagwoerterSetzen } from './services/storage/medienSchlagwoerter'
import { eigeneHoertexte, eigenenHoertextKorb, eigenenHoertextSpeichern, eigenerHoertext } from './services/storage/eigeneHoertexte'
import type { EigenerHoertext } from '@shared/hoertext'
import { dateiLesen, dateiSpeichern, lernvideoHolen, lernvideoKorb, lernvideoListe, lernvideoSpeichern } from './services/storage/lernvideos'
import type { Lernvideo } from '@shared/lernvideo'
import { clipEntfernen, clipErzeugen, heygenAvatare, sprecherEntfernen, sprecherStand, sprecherStarten, type AvatarEintrag } from './services/video/videoKi'
import { erstellePaket, leseGeoeffnetesPaketEin, oeffnePaket } from './services/paket/wege'
import { leseZertifikat, signierePdf } from './services/export/pdfSignatur'
import type { PaketArt } from './services/paket/paket'
import { leseProtokoll, protokolliere } from './services/protokoll'
import { mitWiederholung } from './services/ai/wiederholung'
import { merkeLimit, merkeVerbrauch, verbrauchsDaten } from './services/ai/verbrauch'
import { artVonSchema, istLimit } from '@shared/kiArten'
import type { LanStatus } from './services/lanServer'
import type { WindowsFreigabe, WindowsFreigabeStatus } from './services/netz/windowsFreigabe'
import type { SicherungsEintrag } from './services/storage/autoSicherung'
import { iservAblegen, iservEintraege, iservLaden, iservOrdner, iservStatus, iservTrennen, iservVerbinden, type IservGeraet } from './services/iserv/iserv'

/** Registriert einen Aufruf; Fehler kommen als lesbare Meldung in der Oberfläche an (Sache der Umgebung). */
export type Handle = <A extends unknown[], R>(channel: string, fn: (...args: A) => R | Promise<R>) => void

/** Daten einer auszugebenden Datei – als Funktion erst NACH dem Dialog gebaut (teure PDFs) */
export type AusgabeDaten = Uint8Array | string | (() => Promise<Uint8Array | string>)

/**
 * PDF erzeugen und drucken. Am PC ein unsichtbares Electron-Fenster (services/export/pdf.ts),
 * auf dem iPad das native Plugin PdfDruck (WKWebView + UIPrintInteractionController).
 */
export interface Druckmaschine {
  /** Reines PDF (A4, Hintergründe, CSS-Seitengröße) */
  pdf(html: string): Promise<Uint8Array>
  /** PDF und – im selben Durchgang – das Ergebnis des Messskripts (fillablePdf.MEASURE_SCRIPT) */
  messenUndPdf(html: string, skript: string): Promise<{ pdf: Uint8Array; messung: unknown }>
  /** Ohne Optionen: Druckdialog des Geräts; mit Optionen (nur PC): direkt drucken */
  drucken(html: string, optionen?: PrintOptions): Promise<void>
  /** Drucker zur Auswahl in der Druckvorschau (iPad: leer – dort wählt AirPrint) */
  drucker(): Promise<PrinterInfo[]>
}

/** Was je Gerät verschieden ist */
export interface Umgebung {
  /** Ein Ereignis zu EINER Anfrage (Fortschritt, Warteplatz) dorthin, wo sie herkam */
  sende(kanal: string, wert: unknown): void
  /** Ein Ereignis, das alle angeht (z. B. geänderte KI-Modelle) */
  rundruf(kanal: string, wert: unknown): void
  /** Ein Ereignis nur an die eigene Oberfläche (Einrichtung des Abo-Zugangs) */
  anOberflaeche(kanal: string, wert: unknown): void
  /** Das Schließen des Fensters (PC); auf dem iPad ohne Wirkung */
  fenster: { gesichert(): void; rueckfrage(): void; bleiben(): void }
  /**
   * Eine Datei ausgeben: am PC mit Speichern-Dialog, auf dem iPad nach Dokumente/Ausgaben und
   * über das Teilen-Menü – oder, mit `ziel` (30.09.2026), geordnet nach Dokumente/Schulmaterial/
   * <Fach>/<Themenbereich> ohne Teilen-Menü. Liefert den Pfad oder null (abgebrochen).
   */
  dateiAusgeben(name: string, filters: FileFilter[], daten: AusgabeDaten, ziel?: AblageZiel): Promise<string | null>
  /** Eine Datei wählen; liefert einen lesbaren Pfad (iPad: Kopie unter /tmp) oder null */
  dateiWaehlen(filters: FileFilter[], titel?: string): Promise<string | null>
  /** Ordner für mehrere Dateien; iPad: ein neuer Ordner unter Dokumente/Ausgaben */
  ordnerWaehlen(titel?: string): Promise<string | null>
  /** Den Ordner zeigen (PC: Explorer) bzw. seine Dateien teilen (iPad) */
  ordnerZeigen(ordner: string): Promise<void>
  /** Eine Datei im Ordner zeigen (PC; bei mehreren die erste) bzw. teilen (iPad; mehrere gemeinsam) */
  imOrdnerZeigen(pfad: string | string[]): Promise<void>
  /** Datei, mit der die App gestartet wurde (Doppelklick auf .vokabeltest), sonst null */
  startDatei(): string | null
  /** Beim Start übergebenes Schulpaket (einmal abholbar), sonst null */
  startPaket(): string | null
  druck: Druckmaschine
  /** Zertifikat (.pfx/.p12) zum Signieren wählen; liefert den Pfad oder null */
  zertifikatWaehlen(): Promise<string | null>
  /** Automatische Sicherung – am PC unter userData/sicherungen, auf dem iPad unter Dokumente/Sicherungen */
  sicherungen: {
    liste(): SicherungsEintrag[] | Promise<SicherungsEintrag[]>
    laden(name: string): Uint8Array | Promise<Uint8Array>
    jetzt(): SicherungsEintrag | Promise<SicherungsEintrag>
    /** Ordner für eine Kopie wählen (PC); iPad: null */
    ordnerWaehlen(): Promise<string | null>
  }
  /** Zugang aus dem lokalen Netz – nur am PC */
  lan: { status(): LanStatus; start(): Promise<LanStatus>; stop(): LanStatus } | null
  /** Windows-Firewall-Freigabe des Netzzugangs (eine UAC-Abfrage) – nur am Windows-PC; iPad: null */
  windowsFreigabe: WindowsFreigabe | null
  /** KI über die App am PC („Abo über den PC") – nur in der iPad-App (mobil/pcKi.ts) */
  pcKi: { testen(adresse: string, pin: string): Promise<PcKiTest> } | null
  /** IServ per WebDAV (01.10.2026): Abrufer des Geräts und Ort des Passworts (iPad: Schlüsselbund) */
  iserv: IservGeraet
}

/** Meldung, wenn eine Funktion nur am PC existiert */
export const NUR_AM_PC = 'Diese Funktion gibt es nur in der App am PC.'

type PdfExtras = {
  fillable?: boolean
  audio?: { id: string; fileName: string; title: string; base64: string }[]
  /** Digital signieren mit dem Zertifikat aus den Einstellungen (Elternbriefe, 29.09.2026) */
  signatur?: { passwort: string; grund?: string; name?: string }
  /** Nur diese Seiten (1-basiert), geschnitten VOR Metadaten und Signatur (shared/seitenPdf.ts) */
  seiten?: number[]
}

export function registriereKanaele(handle: Handle, u: Umgebung): void {
  /** Höchstens drei KI-Anfragen zugleich; wer wartet, erfährt es (Auftragsleiste der Oberfläche) */
  // Server (22.10.2026, KI-Sicherheitsprüfung H7): mehr Plätze für die ganze Schule, gerecht je Lehrkraft, eigene Spur für Lernende
  const plaetze = platzZahlen()
  const kiPlaetze = new KiPlaetze(plaetze.max, (id, zustand, info) => u.sende('ai:platz', { id, zustand, ...info }), {
    wer: platzSchluesselJetzt,
    proSchluessel: plaetze.proSchluessel
  })

  /** Modelllisten im Hintergrund aktualisieren und die Oberfläche über Modellwechsel informieren. */
  const updateModelsInBackground = async (): Promise<void> => {
    try {
      const notes = await healModelSelection()
      if (notes.length) u.rundruf('models:updated', notes)
    } catch {
      // Ohne Internet bleibt die zuletzt bekannte Liste aktiv
    }
  }

  /*
   * Der Zugang aus dem lokalen Netz – nur am PC. Auf dem iPad gibt es die Aufrufe trotzdem,
   * mit einer klaren Meldung: Die Oberfläche blendet den Reiter dort ohnehin aus.
   */
  const lan = u.lan
  handle('lan:status', () => (lan ? lan.status() : { laeuft: false, wunschPort: 0, adresse: '', port: 0, angemeldet: 0, gesperrt: false }))
  handle('lan:start', () => {
    if (!lan) throw new Error(NUR_AM_PC)
    return lan.start()
  })
  handle('lan:stop', () => {
    if (!lan) throw new Error(NUR_AM_PC)
    return lan.stop()
  })
  /*
   * Windows-Firewall-Freigabe (30.09.2026, ausdrückliche Zustimmung der Lehrkraft): nur lokal
   * über die Brücke – im Netzzugang gesperrt wie alles unter „lan:" (tests/lanFreigaben.test.ts).
   */
  const nurWindows = 'Die Windows-Freigabe gibt es nur in der App am Windows-PC.'
  handle('lan:freigabe-status', (): Promise<WindowsFreigabeStatus> | WindowsFreigabeStatus =>
    u.windowsFreigabe
      ? u.windowsFreigabe.status()
      : { zustand: 'nichtWindows', port: 0, exe: '', portRegel: false, programmRegel: false, blockierregeln: 0, meldung: nurWindows }
  )
  handle('lan:freigabe-einrichten', () => {
    if (!u.windowsFreigabe) throw new Error(nurWindows)
    return u.windowsFreigabe.einrichten()
  })
  // Umgekehrt nur auf dem iPad: die Verbindung zur App am PC prüfen
  handle('pcki:testen', (adresse: string, pin: string) => {
    if (!u.pcKi) throw new Error('Die KI über den PC gibt es nur in der iPad-App – am PC läuft die KI direkt.')
    return u.pcKi.testen(adresse, pin)
  })

  // Die Oberfläche hat vor dem Schließen alles gesichert (siehe main/index.ts, createWindow)
  handle('fenster:gesichert', () => u.fenster.gesichert())
  handle('fenster:rueckfrage', () => u.fenster.rueckfrage())
  handle('fenster:bleiben', () => u.fenster.bleiben())
  handle('settings:get', () => getSettings())
  handle('settings:set', (patch: DeepPartial<AppSettings>) => setSettings(patch))
  handle('secrets:set', (name: SecretName, value: string) => {
    setSecret(name, value)
    if (value && AI_PROVIDERS.some((p) => p.id === name)) void updateModelsInBackground()
  })
  handle('secrets:has', (name: SecretName) => Boolean(getSecret(name)))

  /*
   * Wartung: sichern und auf den Werkszustand zurücksetzen.
   *
   * Diese Aufrufe stehen bewusst NICHT in der Erlaubnisliste des Netzzugangs
   * (services/lanServer.ts): Vom Tablet aus soll niemand die Ablage des Rechners leeren
   * können, auch nicht versehentlich.
   */
  handle('wartung:bestand', () => bestand())
  handle('wartung:sicherung', () => sicherung())
  // Klartext nur ausdrücklich, mit Warnung in der Oberfläche (23.10.2026, Nachprüfung des Schulträgers)
  handle('wartung:sicherungKlartext', () => sicherung({ klartext: true }))
  handle('wartung:verschluesselung', () => ruhendZustand())
  handle('wartung:zuruecksetzen', () => werkszustand())
  handle('wartung:pruefen', (daten: Uint8Array) => pruefeSicherung(daten))
  handle('wartung:wiederherstellen', (daten: Uint8Array) => wiederherstellen(daten))
  // Automatische Sicherung und Protokoll (27.09.2026)
  handle('wartung:sicherungen', () => u.sicherungen.liste())
  handle('wartung:sicherungLaden', (name: string) => u.sicherungen.laden(name))
  handle('wartung:sichereJetzt', () => u.sicherungen.jetzt())
  handle('wartung:hoertexte', () => verwaisteHoertexte())
  handle('wartung:hoertexteAufraeumen', () => raeumeHoertexteAuf())
  handle('wartung:sicherungsOrdner', () => u.sicherungen.ordnerWaehlen())
  handle('protokoll:melden', (text: string) => protokolliere('fehler', 'oberflaeche', String(text ?? '').slice(0, 2000)))
  handle('protokoll:speichern', () =>
    u.dateiAusgeben(`Schul-Apps Protokoll ${new Date().toISOString().slice(0, 10)}.log`, [{ name: 'Protokoll', extensions: ['log'] }], leseProtokoll())
  )

  handle('ai:status', () => aiStatus())
  // Strukturformeln (22.12.2026): KI-Stoffe außerhalb der Molekülliste mit RDKit prüfen – hier, nicht in der Oberfläche (CSP)
  handle('chemie:smiles-pruefen', (liste: unknown) => smilesListePruefen(liste))
  const PING: StructuredRequest = {
    system: 'Antworte nur mit dem verlangten JSON.',
    user: 'Gib ok=true zurück.',
    schemaName: 'verbindungstest',
    schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false }
  }
  handle('ai:test', async (provider: AiProviderId) => {
    // OpenAI-kompatible (09.10.2026): Nicht jeder Endpunkt listet Modelle (Azure-Bereitstellungen, manche Hoster) – dann zählt nur die Probeanfrage
    const models = istKompatibel(provider) ? await refreshProvider(provider).catch(() => [] as unknown[]) : await refreshProvider(provider)
    await updateModelsInBackground()
    // Die Modellliste funktioniert auch ohne Guthaben – deshalb eine winzige echte Anfrage mit dem gewählten Modell
    const { ai } = getSettings()
    // Zeitgrenze (27.10.2026, Befund: bei Gemini 3.6/3.7 drehte der Knopf endlos): 60 s, dann ein klarer Hinweis
    try {
      await createProvider(provider).structured(
        PING,
        istKompatibel(provider) ? kompatibelModell(provider, ai) : ai.textModels[provider],
        undefined,
        AbortSignal.timeout(60_000)
      )
    } catch (e) {
      if ((e as { name?: string })?.name === 'TimeoutError' || /timeout|abort/i.test(e instanceof Error ? e.message : String(e)))
        throw new Error(
          'Keine Antwort innerhalb von 60 Sekunden – dieses Modell antwortet derzeit nicht. Ein anderes Modell wählen (z. B. das empfohlene) oder später erneut testen.'
        )
      throw e
    }
    return models.length
  })
  handle('ai:subscription-status', (provider: AiProviderId) => subscriptionStatus(provider))
  handle('ai:subscription-models', (provider: AiProviderId) => subscriptionModels(provider))
  /** Testbild über das Abo (unabhängig von der gewählten Bild-KI) */
  handle('ai:subscription-image-test', (provider: AiProviderId) => {
    const { ai } = getSettings()
    if (!ai.subscriptionAccepted[provider]) throw new Error('Bitte zuerst den Hinweis zu den Nutzungsbedingungen bestätigen.')
    return createCliProvider(provider).generateImage!(
      'A simple black-and-white line drawing in pictogram style showing: an apple. Thick clean outlines, plain white background, no text.',
      ai.subscriptionModels[provider]
    )
  })
  // Einrichtung ohne Terminal: Programm laden und Anmeldung im Browser starten; Fortschritt per Ereignis
  const emitSetup = (event: SetupEvent): void => u.anOberflaeche('ai:setup-event', event)
  handle('ai:install', async (provider: AiProviderId) => {
    await installCli(provider, emitSetup)
  })
  handle('ai:login-start', (provider: AiProviderId) => startLogin(provider, emitSetup, async () => (await subscriptionStatus(provider)).loggedIn === true))
  handle('ai:login-code', (provider: AiProviderId, code: string) => submitLoginCode(provider, code))
  handle('ai:login-cancel', (provider: AiProviderId) => cancelLogin(provider))
  handle('ai:login-open', (url: string) => reopenLoginPage(url))
  /** Echte Mini-Anfrage über das Abo; liefert die Dauer in Sekunden. */
  handle('ai:subscription-test', async (provider: AiProviderId) => {
    const started = Date.now()
    const { provider: cli, model } = createTextProvider(provider)
    const res = await cli.structured<{ ok: boolean }>(PING, model)
    if (res?.ok !== true) throw new Error('Unerwartete Antwort der KI.')
    return Math.round((Date.now() - started) / 100) / 10
  })
  handle('ai:models', (provider: AiProviderId, kind: ModelKind, refresh: boolean) => getModelList(provider, kind, refresh))
  /*
   * KI-Anfragen laufen über die gemeinsame Begrenzung (höchstens drei zugleich, siehe
   * services/ai/kiPlaetze.ts). Wer warten muss, wird der Oberfläche gemeldet; mit der
   * Kennung der Anfrage lässt sie sich über `ai:cancel` abbrechen.
   */
  handle('ai:structured', (req: StructuredRequest) => {
    // Ein Auftrag darf ein anderes (stärkeres) Modell verlangen als das eingestellte
    const { provider, model } = createTextProvider(req.provider ?? getSettings().ai.textProvider)
    const id = req.progressId
    // Fortschritt melden, aber höchstens fünfmal je Sekunde – sonst überflutet es die Oberfläche
    let last = 0
    let letzterText = 0
    const onChunk = id
      ? (chars: number, text?: string): void => {
          const now = Date.now()
          // Live-Vorschau: der bisherige Text, höchstens einmal je Sekunde (er wächst auf viele KB)
          const mitText = Boolean(req.teilText && text && now - letzterText >= 1000)
          if (now - last < 200 && !mitText) return
          last = now
          if (mitText) letzterText = now
          u.sende('ai:progress', mitText ? { id, chars, text } : { id, chars })
        }
      : undefined
    const anbieter = req.provider ?? getSettings().ai.textProvider
    // Sparsam (12.10.2026): kleine Aufgaben über das Abo mit dem sparsamsten Codex-Modell
    const gewuenscht =
      req.model || (req.sparsam && anbieter === 'openai' && getSettings().ai.access.openai === 'subscription' ? sparModellCodex() ?? model : model)
    // Schlüssel der Schule (22.10.2026, KI-Sicherheitsprüfung M1): nur die vom Admin freigegebenen Modelle – sonst das Vorgabemodell
    const modell = erlaubteWahl({ anbieter, modell: gewuenscht }).modell
    // Auftragsart für den Verbrauch je Programm (09.10.2026)
    const auftragsArt = artVonSchema(req.schemaName)
    merkeVerbrauch(anbieter, modell, { anfragen: 1 }, auftragsArt)
    // Einmal wiederholen bei kaputter, abgeschnittener oder leerer Antwort und Serverfehlern (27.09.2026)
    // Anfragen von Lernenden in eigener Spur mit Wartefrist (22.10.2026)
    return kiPlaetze
      .platz(
        id,
        (signal) =>
          mitWiederholung(
            req,
            (r) => provider.structured(r, modell, onChunk, signal),
            ({ art, meldung }) => {
              if (signal.aborted) return
              protokolliere('warnung', 'ki', `${req.schemaName ?? 'Anfrage'}: Wiederholung (${art}) – ${meldung}`)
              merkeVerbrauch(anbieter, modell, { anfragen: 1, wiederholungen: 1 }, auftragsArt)
            },
            { signal }
          ),
        'text',
        Boolean(req.vonLernenden)
      )
      .catch((e: unknown) => {
        // Erreichte Limits für den Verbrauch merken (09.10.2026) – Abbrüche nicht
        const meldung = e instanceof Error ? e.message : String(e)
        if (!istAbbruch(e) && istLimit(meldung)) merkeLimit(anbieter, meldung, auftragsArt)
        throw e
      })
  })
  handle('ai:cancel', (id: string) => {
    kiPlaetze.abbrechen(id)
  })
  /*
   * Websuche nach Fundstellen fuer Originalmaterial.
   *
   * Nicht jeder Anbieter kann das. Fehlt die Faehigkeit oder scheitert die Suche, bleibt es
   * bei den Archiven, die die App selbst durchsucht – dann gibt es weniger Auswahl, aber
   * keinen Fehler. Eine leere Liste ist hier eine Antwort, kein Defekt. Ein ABBRUCH dagegen
   * wird weitergereicht: Der Auftrag, zu dem die Suche gehört, soll enden.
   */
  handle('ai:websuche', async (auftrag: string, id?: string) => {
    const { provider, model } = createTextProvider(getSettings().ai.textProvider)
    if (!provider.websuche) return []
    try {
      return await kiPlaetze.platz(id, (signal) => provider.websuche!(auftrag, model, signal), 'websuche')
    } catch (e) {
      if (istAbbruch(e)) throw e
      return []
    }
  })
  handle('ai:image', (prompt: string, id?: string, referenz?: string) => {
    const anbieter = getSettings().ai.imageProvider
    merkeVerbrauch(anbieter, '', { bilder: 1 }, 'bild')
    return kiPlaetze
      .platz(id, (signal) => generateImage(prompt, signal, typeof referenz === 'string' && referenz.startsWith('data:image/') ? referenz : undefined), 'bild')
      .catch((e: unknown) => {
        const meldung = e instanceof Error ? e.message : String(e)
        if (!istAbbruch(e) && istLimit(meldung)) merkeLimit(anbieter, meldung, 'bild')
        throw e
      })
  })
  // Server (22.10.2026): dazu der Stand des Monatsbudgets über den Schlüssel der Schule (Warnung ab 80 %)
  handle('verbrauch:get', () => {
    const schulBudget = schulBudgetJetzt()
    return schulBudget ? { ...verbrauchsDaten(), schulBudget } : verbrauchsDaten()
  })
  // ElevenLabs-Kontingent (Zeichen) für den Ring im Verbrauch (09.10.2026) – null ohne Schlüssel oder Auskunft
  handle('verbrauch:kontingent', () => elevenlabsKontingent())

  handle('cefr:get', () => getCefrTable())

  handle('branding:get-logo', () => getLogo())
  handle('branding:set-logo', (dataUrl: string) => setLogo(dataUrl))
  handle('branding:remove-logo', () => removeLogo())
  // Unterschrift (29.09.2026) – im Netzzugang gesperrt (nicht in ERLAUBTE_KANAELE)
  handle('branding:get-unterschrift', () => getUnterschrift())
  handle('branding:set-unterschrift', (dataUrl: string) => setUnterschrift(dataUrl))
  handle('branding:remove-unterschrift', () => removeUnterschrift())
  handle('briefkopf:zertifikat', () => u.zertifikatWaehlen())

  handle('pictograms:get', () => getPictograms())
  handle('pictograms:set', (id: string, dataUrl: string) => setPictogram(id, dataUrl))
  handle('pictograms:remove', (id: string) => removePictogram(id))
  handle('pictograms:reset', () => removeAllPictograms())

  handle('designs:list', () => listDesigns())
  handle('designs:save', (design: DesignTemplate) => saveDesign(design))
  handle('designs:delete', (id: string) => deleteDesign(id))
  handle('designs:set-default', (id: string) => setDefaultDesign(id))

  handle('tests:list', () => listTests())
  handle('tests:get', (id: string) => getTest(id))
  handle('tests:save', (input: SavedTestInput) => saveTest(input))
  handle('tests:delete', (id: string) => (inDenKorb('vokabeltest', id), deleteTest(id)))
  handle('exams:list', () => listExams())
  handle('exams:get', (id: string) => getExam(id))
  handle('exams:save', (input: SavedExamInput) => saveExam(input))
  handle('exams:delete', (id: string) => (inDenKorb('klassenarbeit', id), deleteExam(id)))
  // Neue Programme (Großprogramm 0.4): Rückmeldung und Elternbrief – gemeinsame Ablage (storage/dokumente.ts)
  handle('rueckmeldungen:list', () => ABLAGEN.rueckmeldungen.list())
  handle('rueckmeldungen:get', (id: string) => ABLAGEN.rueckmeldungen.get(id))
  handle('rueckmeldungen:save', (input: DokumentEingabe) => ABLAGEN.rueckmeldungen.save(input))
  handle('rueckmeldungen:delete', (id: string) => ABLAGEN.rueckmeldungen.delete(id))
  handle('elternbriefe:list', () => ABLAGEN.elternbriefe.list())
  handle('elternbriefe:get', (id: string) => ABLAGEN.elternbriefe.get(id))
  handle('elternbriefe:save', (input: DokumentEingabe) => ABLAGEN.elternbriefe.save(input))
  handle('elternbriefe:delete', (id: string) => (inDenKorb('elternbrief', id), ABLAGEN.elternbriefe.delete(id)))
  handle('tafelbilder:list', () => ABLAGEN.tafelbilder.list())
  handle('tafelbilder:get', (id: string) => ABLAGEN.tafelbilder.get(id))
  handle('tafelbilder:save', (input: DokumentEingabe) => ABLAGEN.tafelbilder.save(input))
  handle('tafelbilder:delete', (id: string) => (inDenKorb('tafelbild', id), ABLAGEN.tafelbilder.delete(id)))
  handle('bewertungstabellen:list', () => ABLAGEN.bewertungstabellen.list())
  handle('bewertungstabellen:get', (id: string) => ABLAGEN.bewertungstabellen.get(id))
  handle('bewertungstabellen:save', (input: DokumentEingabe) => ABLAGEN.bewertungstabellen.save(input))
  handle('bewertungstabellen:delete', (id: string) => ABLAGEN.bewertungstabellen.delete(id))
  handle('nachteilsausgleiche:list', () => ABLAGEN.nachteilsausgleiche.list())
  handle('nachteilsausgleiche:get', (id: string) => ABLAGEN.nachteilsausgleiche.get(id))
  handle('nachteilsausgleiche:save', (input: DokumentEingabe) => ABLAGEN.nachteilsausgleiche.save(input))
  handle('nachteilsausgleiche:delete', (id: string) => ABLAGEN.nachteilsausgleiche.delete(id))

  handle('grammarTests:list', () => listGrammarTests())
  handle('grammarTests:get', (id: string) => getGrammarTest(id))
  handle('grammarTests:save', (input: SavedGrammarTestInput) => saveGrammarTest(input))
  handle('grammarTests:delete', (id: string) => (inDenKorb('grammatiktest', id), deleteGrammarTest(id)))
  handle('kurztests:list', () => listKurztests())
  handle('kurztests:get', (id: string) => getKurztest(id))
  handle('kurztests:save', (input: SavedKurztestInput) => saveKurztest(input))
  handle('kurztests:delete', (id: string) => (inDenKorb('lernzielkontrolle', id), deleteKurztest(id)))
  handle('sheets:list', () => listWorksheets())
  handle('sheets:get', (id: string) => getWorksheet(id))
  handle('sheets:save', (input: SavedWorksheetInput) => saveWorksheet(input))
  handle('sheets:delete', (id: string) => (inDenKorb('arbeitsblatt', id), deleteWorksheet(id)))
  // Papierkorb (09.12.2026, Explorer Etappe 4): 30 Tage wiederherstellbar; Rückmeldungen nicht (Löschkonzept)
  handle('papierkorb:list', () => korbListe())
  // Hörtext-App (10.12.2026): alle Hörtexte auflisten; Aufnahme in den Papierkorb (30 Tage) und zurück
  handle('hoertexte:liste', () => hoertextListe())
  // Meine Bausteine (14.12.2026, „Eigener Baustein mit KI …" Etappe 3; storage/bausteinVorlagen.ts)
  handle('bausteine:liste', () => vorlagenListe())
  // KI-Schlagwörter für Hörtexte und Lernvideos (16.12.2026)
  handle('schlagwoerter:liste', () => schlagwoerterListe())
  handle('schlagwoerter:setzen', (eintraege: unknown) => schlagwoerterSetzen(eintraege))
  handle('bausteine:speichern', (v: unknown) => vorlageSpeichern(v))
  handle('bausteine:loeschen', (id: string) => vorlageLoeschen(String(id)))
  // Eigene Hörtexte (12.12.2026): ohne Material, mit Fragen und Freigabe
  handle('hoertexte:eigene', () => eigeneHoertexte())
  handle('hoertexte:eigener', (id: string) => eigenerHoertext(String(id)))
  handle('hoertexte:eigenen-speichern', (h: EigenerHoertext) => eigenenHoertextSpeichern(h))
  handle('hoertexte:eigenen-korb', (id: string, hinein: boolean) => eigenenHoertextKorb(String(id), hinein !== false))
  handle('hoertexte:setzen', (art: string, docId: string, block: Record<string, unknown>) => hoertextSetzen(String(art), String(docId), block))
  handle('hoertexte:aufnahme-in-korb', (datei: string, offen: string[]) => aufnahmeInKorb(String(datei), Array.isArray(offen) ? offen.map(String) : []))
  // Lernvideo-App (Etappe 2, 10.12.2026; storage/lernvideos.ts)
  handle('lernvideos:liste', () => lernvideoListe())
  handle('lernvideos:holen', (id: string) => lernvideoHolen(String(id)))
  // Transkript von selbst (12.12.2026): neuer Link bzw. neue Datei → im Hintergrund holen
  handle('lernvideos:speichern', (v: Lernvideo) => transkriptPruefen(lernvideoSpeichern(v)))
  handle('lernvideos:transkript', (id: string) => transkriptNeu(String(id)))
  handle('lernvideos:yt-bild', (id: string) => youtubeBild(String(id)))
  handle('lernvideos:korb', (id: string, hinein: boolean) => lernvideoKorb(String(id), hinein !== false))
  handle('lernvideos:datei', (id: string, daten: Uint8Array, mime: string, teil?: string) =>
    dateiSpeichern(String(id), daten, String(mime), teil ? String(teil) : undefined)
  )
  handle('lernvideos:datei-lesen', (fileName: string) => dateiLesen(String(fileName)))
  // Adresse für Lernende (/v/<kennung>): nur der Server vergibt sie (server/lernvideos.ts) – am PC ohne Server keine
  handle('lernvideos:adresse', () => null)
  // Etappe 3 (10.12.2026; services/video/videoKi.ts): Sprecher-Avatar (HeyGen) und Anschauungsclips (Gemini Omni)
  handle('lernvideos:avatare', () => heygenAvatare())
  handle('lernvideos:sprecher-starten', (id: string, avatar: AvatarEintrag) => sprecherStarten(String(id), avatar))
  handle('lernvideos:sprecher-stand', (id: string) => sprecherStand(String(id)))
  handle('lernvideos:sprecher-entfernen', (id: string) => sprecherEntfernen(String(id)))
  handle('lernvideos:clip', (id: string, szeneId: string, prompt: string, sekunden: number) =>
    clipErzeugen(String(id), String(szeneId), String(prompt ?? ''), Number(sekunden))
  )
  handle('lernvideos:clip-entfernen', (id: string, szeneId: string) => clipEntfernen(String(id), String(szeneId)))
  handle('hoertexte:aufnahme-aus-korb', (datei: string, offen: string[]) => aufnahmeAusKorb(String(datei), Array.isArray(offen) ? offen.map(String) : []))
  handle('papierkorb:wiederherstellen', (id: string) => korbWiederherstellen(String(id)))
  handle('papierkorb:loeschen', (id: string) => korbEndgueltig(String(id)))
  handle('papierkorb:leeren', () => korbLeeren())
  handle('sheets:thumb', (id: string, thumb: string) => setWorksheetThumb(id, thumb))
  handle('textbooks:list', () => listTextbooks())
  handle('textbooks:get', (id: string) => getTextbook(id))
  handle('textbooks:save', (books: Textbook[]) => saveTextbooks(books))
  handle('textbooks:delete', (id: string) => deleteTextbook(id))
  // Grammatikformen je Lehrwerk-Band (12.10.2026) – am Server gemeinsam, ändern nur Admin/Fachobleute (prüft der Dienst)
  handle('lehrwerkGrammatik:list', () => listeLehrwerkGrammatik())
  handle('lehrwerkGrammatik:save', (eintrag: LehrwerkGrammatikEintrag) => speichereLehrwerkGrammatik(eintrag))
  handle('lehrwerkGrammatik:delete', (id: string) => loescheLehrwerkGrammatik(String(id)))
  // Unregelmäßige Verben je Lehrwerk-Band (30.09.2026) – Ablage im geschützten Ordner der Lehrwerke
  handle('verbLists:list', () => listVerbLists())
  handle('verbLists:get', (id: string) => getVerbList(id))
  handle('verbLists:save', (liste: VerbListe) => saveVerbList(liste))
  handle('verbLists:delete', (id: string) => deleteVerbList(id))
  /*
   * Themenbereiche (Paket 10b): Bereiche je Fach und die Zuordnung der Materialien. Löschen
   * heißt wie bei den Materialien `…:delete` und ist damit über das Netz gesperrt.
   */
  handle('themen:list', () => leseThemen())
  // Lehrplan-Themen je Land für die Hierarchie der Themenbereiche (Paket 12); null = Datei fehlt
  handle('lehrplan:themen', (stateId: string) => leseLehrplan(stateId))
  // Schulsuche beim Schulnamen (Paket 13): gesucht wird hier, die Oberfläche bekommt nur die Treffer
  handle('schulen:suche', (text: string, opt: SuchOptionen) => schulenSuchen(text, opt))
  handle('schulen:logo', (id: string) => schulLogo(id))
  handle('schulen:quellen', () => schulQuellen())
  handle('themen:bereich', (b: Pick<Themenbereich, 'id' | 'fachId' | 'name'> & Partial<Themenbereich>) => themenBereichSetzen(b))
  handle('themen:delete', (id: string) => themenBereichLoeschen(id))
  handle('themen:verschieben', (id: string, elternId: string | null) => themenBereichVerschieben(id, elternId))
  handle('themen:zuordnen', (eintraege: Record<string, Zuordnung | null>) => themenZuordnen(eintraege))
  // Verknüpfungen (09.12.2026, Explorer Etappe 4)
  handle('themen:verknuepfen', (bereichId: string, schluessel: string[], an: boolean) =>
    themenVerknuepfen(String(bereichId), Array.isArray(schluessel) ? schluessel.map(String) : [], an === true)
  )
  handle('themen:uebernehmen', (vorschlaege: BereichsUebernahme[], automatik: string[]) => themenUebernehmen(vorschlaege, automatik))
  handle('themen:reihenfolge', (schluessel: string, liste: string[]) => themenReihenfolge(schluessel, liste))
  handle('themen:automatik', (fachId: string, an: boolean) => themenAutomatik(fachId, an))
  handle('library:list', () => listVocabLists())
  handle('library:save', (list: SavedVocabList) => saveVocabList(list))
  handle('library:delete', (id: string) => deleteVocabList(id))

  handle('images:openmoji-search', (q: string) => searchOpenMoji(q))
  handle('images:openmoji-svg', (hex: string) => getOpenMojiSvg(hex))
  // In den Oberflächentests mit Attrappe (nie im Betrieb) kommen die Treffer ohne Netz aus der Attrappe
  // Bildart (Pixabay image_type) für Cliparts der Medienbank, 06.10.2026
  handle(
    'images:online-search',
    (q: string, source: OnlineImageSource, o?: { bildart?: string }) => attrappeBildsuche() ?? searchOnline(q, source, getSecret('pixabay'), o?.bildart)
  )
  handle('images:fetch', (url: string) => (attrappeAktiv() && url.startsWith('data:image/') ? url : fetchAsDataUrl(url)))
  handle('sources:check-quote', (url: string, quote: string) => checkQuote(url, quote))
  // Ton-/Filmquellen: erreichbar, und handelt die Seite von dem, was die KI behauptet?
  handle('sources:check-media', (url: string, expect: string[]) => checkMediaSource(url, expect))
  /*
   * Die App sucht und laedt SELBST. Nur was sie gelesen hat, darf als Originaltext aufs
   * Blatt – eine Fundstelle aus dem Gedaechtnis des Sprachmodells kann erfunden sein.
   */
  // In den Oberflächentests mit Attrappe (nie im Betrieb) kommen Treffer und Wortlaut ohne Netz aus der Attrappe
  handle('sources:suche', (anfrage: Materialanfrage) => attrappeQuellensuche(anfrage) ?? sucheOriginalquellen(anfrage))
  handle('sources:laden', (url: string) => attrappeQuelleLaden(url) ?? ladeOriginalquelle(url))
  /*
   * Abgelehnte Quellen (01.10.2026): EINE Liste für alle Programme und Geräte. Aussortierte
   * Funde wurden vorher nirgends gespeichert und kamen bei der nächsten Suche wieder.
   */
  handle('sources:ablehnungen', () => leseAblehnungen())
  handle('sources:ablehnen', (eingaben: Parameters<typeof quelleAblehnen>[0]) => quelleAblehnen(eingaben))
  handle('sources:ablehnung-aufheben', (auswahl: { url?: string; thema?: string }) => ablehnungAufheben(auswahl))
  // Video als Material: Titel, Beschreibung, Transkript aus den Untertiteln (26.09.2026)
  handle('sources:video', (url: string) => ladeVideo(url))
  // Untertitel über OpenSubtitles (24.12.2026, eigenes Konto der Lehrkraft)
  handle('sources:untertitel-suche', (titel: string, sprachen?: string) => untertitelSuchen(String(titel ?? ''), sprachen ? String(sprachen) : undefined))
  handle('sources:untertitel-laden', (fileId: number) => untertitelLaden(Number(fileId)))
  // Filminhalt absichern (24.12.2026): Filmdatei am PC wählen, Gemini schreibt ein Sequenzprotokoll (Datei danach gelöscht)
  handle('sources:filmdatei', async () => {
    const pfad = await u.dateiWaehlen([{ name: 'Film', extensions: ['mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'mpg', 'mpeg', 'wmv'] }], 'Filmdatei wählen')
    if (!pfad) return null
    const endung = pfad.split('.').pop()?.toLowerCase() ?? 'mp4'
    const mime = ({ mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/webm', avi: 'video/x-msvideo', mpg: 'video/mpeg', mpeg: 'video/mpeg', wmv: 'video/x-ms-wmv' } as Record<string, string>)[endung] ?? 'video/mp4'
    const r = await filmdateiUeberGemini(pfad, mime, basename(pfad)).catch((e) => ({ fehler: e instanceof Error ? e.message : String(e) }))
    return { name: basename(pfad), ...r }
  })
  // Maskottchen für Illustrationen (26.09.2026)
  handle('maskottchen:list', () => listMaskottchen())
  handle('maskottchen:save', (eingabe: { id: string; name: string; beschreibung: string; quelle: 'ki' | 'upload'; vorlage?: string; schule?: boolean }) =>
    saveMaskottchen(eingabe)
  )
  handle('maskottchen:pose', (id: string, pose: string, dataUrl: string) => savePose(id, pose, dataUrl))
  handle('maskottchen:delete-pose', (id: string, pose: string) => deletePose(id, pose))
  handle('maskottchen:delete', (id: string) => deleteMaskottchen(id))

  /*
   * Medienbank der Vokabeln (05.10.2026, storage/medienbank.ts): Beispielbild, Aussprache von Wort und
   * Beispielsatz – einmal je Sprache und Wort. Ändern am Server nur Admins (rolle.ts).
   */
  // Wörter oder Anfragen mit Bedeutung und Wortart (21.10.2026, shared/medienBedeutung.ts)
  handle('medien:eintraege', (sprache: string, woerter: unknown[], stufe?: Bildstufe) =>
    medienFuer(
      sprache,
      Array.isArray(woerter) ? (woerter.map((w) => (typeof w === 'string' ? w : alsAnfrage(w))).filter(Boolean) as (string | MedienAnfrage)[]) : [],
      {
        mitBildern: true,
        stufe: istStufe(stufe) ? stufe : 's2'
      }
    )
  )
  handle('medien:datei', (datei: string) => medienDatei(String(datei)))
  handle('medien:stimmen', () => stimmenLesen())
  // Weibliche und männliche Standardstimme je Sprache (07.10.2026)
  handle(
    'medien:stimme-setzen',
    (sprache: string, stimme: string, lage?: Stimmlage) => (nurAdmin('Die Standardstimmen'), stimmeSetzen(sprache, stimme, lage === 'm' ? 'm' : 'w'))
  )
  handle(
    'medien:bild-setzen',
    (sprache: string, wort: string, b: Parameters<typeof bildSetzen>[2], stufe?: Bildstufe, sinn?: unknown) => (
      nurAdmin('Die Beispielbilder'), bildSetzen(sprache, wort, b, istStufe(stufe) ? stufe : 's2', sinnBereinigt(sinn))
    )
  )
  handle(
    'medien:bild-loeschen',
    (sprache: string, wort: string, stufe?: Bildstufe, sinn?: unknown) => (
      nurAdmin('Die Beispielbilder'), bildLoeschen(sprache, wort, istStufe(stufe) ? stufe : 's2', sinnBereinigt(sinn))
    )
  )
  handle('medien:ohne-bild', (sprache: string, wort: string, stufe: Bildstufe, sinn?: unknown) => {
    nurAdmin('Die Beispielbilder')
    if (istStufe(stufe)) ohneBildMerken(sprache, wort, stufe, sinnBereinigt(sinn))
  })
  /*
   * Bedeutungen der Bilder (21.10.2026, shared/medienBedeutung.ts): zuordnen (erster Schritt des Medienauftrags),
   * Ergebnis der KI festhalten, Synonyme zusammenführen und alte Bilder zuordnen (Admin-Knopf „Mehrdeutige Wörter klären").
   */
  handle(
    'medien:sinne-zuordnen',
    (sprache: string, anfragen: unknown[]) => (
      nurAdmin('Die Beispielbilder'),
      sinneZuordnen(
        String(sprache),
        (Array.isArray(anfragen) ? anfragen : []).map(alsAnfrage).filter((a): a is MedienAnfrage => Boolean(a))
      )
    )
  )
  handle(
    'medien:sinn-festlegen',
    (sprache: string, wort: string, wortart: string, deutsch: string, ziel: string) => (
      nurAdmin('Die Beispielbilder'),
      sinnFestlegen(String(sprache), String(wort), wortart === 'verb' ? 'verb' : 'andere', String(deutsch ?? '').slice(0, 300), String(ziel ?? 'neu'))
    )
  )
  handle('medien:sinn-stand', () => sinnStand())
  handle(
    'medien:sinne-zusammenfuehren',
    (schluessel: string, gruppen: string[][]) => (
      nurAdmin('Die Beispielbilder'),
      sinneZusammenfuehren(
        String(schluessel),
        (Array.isArray(gruppen) ? gruppen : []).map((g) => (Array.isArray(g) ? g.map(String) : []))
      )
    )
  )
  handle(
    'medien:altbild-zuordnen',
    (schluessel: string, datei: string, id: string | null) => (
      nurAdmin('Die Beispielbilder'), altbildZuordnen(String(schluessel), String(datei), id ? String(id) : null)
    )
  )
  // App „Mehrdeutig" (21.10.2026): Wörter aller Bücher klären – lesen und ändern nur Admins
  handle(
    'medien:mehrdeutig-liste',
    (o: Parameters<typeof mehrdeutigListe>[0]) => (nurAdmin('Die Bedeutungen'), mehrdeutigListe(o && typeof o === 'object' ? o : {}))
  )
  handle('medien:wort-geklaert', (schluessel: string, an: boolean) => (nurAdmin('Die Bedeutungen'), wortGeklaert(String(schluessel), an !== false)))
  handle(
    'medien:sinn-geprueft',
    (schluessel: string, id: string, an: boolean) => (nurAdmin('Die Beispielbilder'), sinnGeprueft(String(schluessel), String(id), an !== false))
  )
  handle(
    'medien:sinn-wortart',
    (schluessel: string, id: string, wortart: string) => (
      nurAdmin('Die Beispielbilder'), sinnWortart(String(schluessel), String(id), wortart === 'verb' ? 'verb' : 'andere')
    )
  )
  handle(
    'medien:sinn-bezeichnung',
    (schluessel: string, id: string, deutsch: string) => (
      nurAdmin('Die Beispielbilder'), sinnBezeichnung(String(schluessel), String(id), String(deutsch ?? ''))
    )
  )
  handle(
    'medien:variante-verschieben',
    (schluessel: string, uebersetzung: string, ziel: string, wortart?: string) => (
      nurAdmin('Die Beispielbilder'),
      varianteVerschieben(String(schluessel), String(uebersetzung ?? ''), String(ziel ?? 'neu'), wortart === 'verb' ? 'verb' : 'andere')
    )
  )
  handle(
    'medien:ton-setzen',
    (sprache: string, wort: string, art: TonArt, t: Parameters<typeof tonSetzen>[3], lage?: Stimmlage) => (
      nurAdmin('Die Aussprache'), tonSetzen(sprache, wort, art, t, lage === 'm' ? 'm' : 'w')
    )
  )
  handle(
    'medien:ton-loeschen',
    (sprache: string, wort: string, art: TonArt, satz?: string, lage?: Stimmlage) => (
      nurAdmin('Die Aussprache'), tonLoeschen(sprache, wort, art, satz, lage === 'm' ? 'm' : 'w')
    )
  )
  // Erzeugungssperre (10.10.2026): dieselbe Aufnahme nie zweimal zugleich erzeugen – am Server für alle Lehrkräfte
  handle('medien:ton-reservieren', (kennung: string) => (nurAdmin('Die Aussprache'), tonReservieren(String(kennung))))
  handle('medien:ton-freigeben', (kennung: string) => (nurAdmin('Die Aussprache'), tonFreigeben(String(kennung))))
  // Prüfung per Messung speichern (12.10.2026, shared/tonPruefung.ts) – Nachprüfung vorhandener Aufnahmen
  handle(
    'medien:ton-pruefung',
    (sprache: string, wort: string, art: TonArt, lage: Stimmlage, satz: string | undefined, datei: string, p: TonPruefung) => (
      nurAdmin('Die Aussprache'),
      tonPruefungSetzen(
        String(sprache),
        String(wort),
        art === 'satz' ? 'satz' : 'wort',
        lage === 'm' ? 'm' : 'w',
        satz ? String(satz) : undefined,
        String(datei),
        p
      )
    )
  )
  // Geschlechtsbezogene Beispielsätze (12.10.2026, shared/satzFassung.ts)
  handle(
    'medien:fassung-setzen',
    (sprache: string, wort: string, original: string, f: Partial<SatzFassung> | null) => (
      nurAdmin('Die Beispielsätze'), fassungSetzen(String(sprache), String(wort), String(original), f && typeof f === 'object' ? f : null)
    )
  )
  handle('medien:admin', () => istAdmin())

  handle('audio:voices', () => listVoices())
  handle('audio:speak', (req: TtsRequest) => speak(req))
  handle('audio:preview', (voiceId: string) => previewVoice(voiceId))
  // ElevenLabs-Bibliothek nach Sprache und Geschlecht durchsuchen, Stimme ins Konto übernehmen (07.10.2026)
  handle('audio:bibliothek', (sprache: string, geschlecht: 'female' | 'male') => bibliothekSuchen(String(sprache), geschlecht === 'male' ? 'male' : 'female'))
  handle('audio:bibliothek-uebernehmen', (owner: string, voiceId: string, name: string) => bibliothekUebernehmen(String(owner), String(voiceId), String(name)))
  handle('audio:read', (fileName: string) => readAudio(fileName))
  // Original-Hördatei (MP3) der Lehrkraft übernehmen, etwa von der Verlags-CD (29.09.2026)
  handle('audio:import', (id: string, daten: Uint8Array) => importiereAudio(id, daten))
  handle('audio:show', (fileName: string) => u.imOrdnerZeigen(audioPath(fileName)))

  handle('files:docx-html', (data: Uint8Array) => docxToHtml(data))
  /** Ausgeben – aufs Gerät oder, mit Ziel „IServ" (01.10.2026), per WebDAV in den Ordner von Fach und Themenbereich */
  const ausgeben = async (name: string, filters: FileFilter[], daten: AusgabeDaten, ziel?: AblageZiel): Promise<string | null> => {
    if (ziel?.ort !== 'iserv') return u.dateiAusgeben(name, filters, daten, ziel)
    return iservAblegen(u.iserv, name, typeof daten === 'function' ? await daten() : daten, ziel)
  }
  handle('files:save', (defaultName: string, filters: FileFilter[], data: Uint8Array | string, ziel?: AblageZiel) => ausgeben(defaultName, filters, data, ziel))
  handle('iserv:status', () => iservStatus(u.iserv))
  handle('iserv:verbinden', (eingabe: { schule: string; benutzer: string; passwort?: string }) => iservVerbinden(u.iserv, eingabe))
  handle('iserv:ordner', (pfad: string) => iservOrdner(u.iserv, pfad))
  handle('iserv:trennen', () => iservTrennen(u.iserv))
  // Dateien aus den IServ-Ordnern öffnen (02.10.2026) – PC und iPad
  handle('iserv:eintraege', (pfad: string) => iservEintraege(u.iserv, pfad))
  handle('iserv:laden', (pfad: string) => iservLaden(u.iserv, pfad))
  handle('files:open', async (filters: FileFilter[]) => {
    const path = await u.dateiWaehlen(filters)
    if (!path) return null
    return { name: basename(path), data: new Uint8Array(readFileSync(path)) }
  })
  handle('files:launch-file', () => {
    const path = u.startDatei()
    if (!path) return null
    return { name: basename(path), data: new Uint8Array(readFileSync(path)) }
  })
  handle('files:show', (path: string | string[]) => u.imOrdnerZeigen(path))
  // Schulpaket (Großprogramm 0.4, F8): Material als Datei weitergeben und einlesen
  handle('paket:erstellen', (titel: string, auswahl: { art: PaketArt; id: string }[]) => {
    const daten = erstellePaket(String(titel ?? '').trim() || 'Schulpaket', auswahl)
    const name = (String(titel ?? '').trim() || 'Schulpaket').replace(/[\\/:*?"<>|]/g, '-')
    return u.dateiAusgeben(`${name}.schulpaket`, [{ name: 'Schulpaket', extensions: ['schulpaket'] }], daten)
  })
  handle('paket:oeffnen', async () => {
    const pfad = await u.dateiWaehlen([{ name: 'Schulpaket', extensions: ['schulpaket', 'zip'] }])
    return pfad ? oeffnePaket(pfad) : null
  })
  handle('paket:einlesen', () => leseGeoeffnetesPaketEin())
  // Per Doppelklick bzw. „Öffnen mit" übergebenes Paket – die Startseite fragt einmal danach
  handle('paket:startdatei', () => {
    const pfad = u.startPaket()
    return pfad ? oeffnePaket(pfad) : null
  })

  /*
   * Mehrere Dateien in EINEN Ordner (Anlass 25.09.2026): Beim Arbeitsblatt entstanden Blatt,
   * Lösungen, Tafelbild und Hörtexte – mit je einem Speichern-Dialog, bis zu fünf
   * hintereinander. Jetzt wird einmal ein Ordner gewählt und alles dort abgelegt. Ohne den
   * Dialog von Windows fehlt dessen Rückfrage „Ersetzen?" – die App fragt deshalb selbst
   * (05.10.2026, shared/vorhanden.ts): überschreiben oder als „Name (2)" (shared/dateiname.ts).
   *
   * Nicht in der Freigabe des Netzzugangs: Ein Ordner auf DIESEM Rechner hat für ein Tablet
   * keinen Sinn, dort wird weiter heruntergeladen (renderer/shared/netzZugang.ts).
   */
  handle('files:choose-folder', (title?: string) => u.ordnerWaehlen(title))
  // Gibt es den Namen schon (05.10.2026): ohne Entscheidung fragt die Oberfläche (shared/vorhanden.ts)
  const inOrdnerSchreiben = (ordner: string, name: string, daten: Buffer | string, beiVorhanden?: BeiVorhanden): string => {
    const gewuenscht = basename(name)
    if (existsSync(join(ordner, gewuenscht)) && !beiVorhanden) throw vorhandenFehler(gewuenscht)
    const ziel = join(ordner, beiVorhanden === 'ersetzen' ? gewuenscht : freierDateiname(gewuenscht, (n) => existsSync(join(ordner, n))))
    writeFileSync(ziel, daten)
    return ziel
  }
  handle('files:save-in-folder', (ordner: string, name: string, data: Uint8Array | string, beiVorhanden?: BeiVorhanden) =>
    inOrdnerSchreiben(ordner, name, typeof data === 'string' ? data : Buffer.from(data), beiVorhanden)
  )
  handle('files:open-folder', (ordner: string) => u.ordnerZeigen(ordner))

  /** Messen und Drucken über die Druckmaschine der Umgebung (für Formularfelder und Hörtexte) */
  const messen: Messen = async (html) => {
    const { pdf, messung } = await u.druck.messenUndPdf(html, MEASURE_SCRIPT)
    const m = (messung ?? {}) as Partial<Gemessen>
    return {
      pdf: Buffer.from(pdf),
      felder: m.felder ?? [],
      audios: m.audios ?? [],
      seite: m.seite ?? { widthPx: 0, heightPx: 0 }
    }
  }

  const pdfBytes = async (html: string, opts?: PdfExtras): Promise<Buffer> => {
    const audio = (opts?.audio ?? []).map((a) => ({ id: a.id, fileName: a.fileName, title: a.title, bytes: Buffer.from(a.base64, 'base64') }))
    // Nur den teuren Weg gehen, wenn auch etwas hinzukommt
    const ganz = opts?.fillable || audio.length ? await htmlToPdfWithExtras(html, { fillable: opts?.fillable, audio }, messen) : await u.druck.pdf(html)
    // Seitenauswahl bei Dokumenten ohne Seitenzahlen – mit Seitenzahlen wählt die Oberfläche schon im HTML aus
    const roh = opts?.seiten?.length ? await pdfMitSeiten(new Uint8Array(ganz), opts.seiten) : ganz
    // Erzeuger und KI-Kennzeichnung ins Info-Verzeichnis (Großprogramm 0.4)
    const mitMeta = await mitPdfMetadaten(new Uint8Array(roh), html)
    if (!opts?.signatur) return Buffer.from(mitMeta)
    // Signieren zuletzt – jede spätere Änderung würde die Signatur ungültig machen
    const { briefkopf } = getSettings()
    return Buffer.from(
      await signierePdf(mitMeta, leseZertifikat(briefkopf?.zertifikat), opts.signatur.passwort, {
        grund: opts.signatur.grund,
        name: opts.signatur.name,
        ort: briefkopf?.ort
      })
    )
  }

  /**
   * PDF speichern. `fillable` erzeugt statt des reinen Abbilds ein Formular: Auf den
   * Schreiblinien lässt sich tippen, Kästchen lassen sich ankreuzen.
   */
  handle('export:pdf', (html: string, defaultName: string, opts?: PdfExtras, ziel?: AblageZiel) =>
    ausgeben(defaultName, [{ name: 'PDF', extensions: ['pdf'] }], () => pdfBytes(html, opts), ziel)
  )
  /** Dasselbe PDF ohne Dialog in einen schon gewählten Ordner (siehe `files:choose-folder`) */
  handle('export:pdf-in-folder', async (ordner: string, html: string, name: string, opts?: PdfExtras, beiVorhanden?: BeiVorhanden) => {
    // Vor dem Umrechnen prüfen – sonst wird das PDF für eine Rückfrage umsonst gebaut
    if (!beiVorhanden && existsSync(join(ordner, basename(name)))) throw vorhandenFehler(basename(name))
    return inOrdnerSchreiben(ordner, name, await pdfBytes(html, opts), beiVorhanden ?? 'neu')
  })
  handle('export:print', (html: string, options?: PrintOptions) => u.druck.drucken(html, options))
  /** Druckvorschau: PDF-Daten zum Anzeigen der Seiten */
  handle('export:preview', async (html: string) => new Uint8Array(await u.druck.pdf(html)))
  /** Dieselben Daten als Formular – für die Prüfung und für eine Vorschau ohne Speichern */
  handle('export:fillable-preview', async (html: string, audio?: { id: string; fileName: string; title: string; base64: string }[]) => {
    const dateien = (audio ?? []).map((a) => ({ id: a.id, fileName: a.fileName, title: a.title, bytes: Buffer.from(a.base64, 'base64') }))
    return new Uint8Array(await htmlToPdfWithExtras(html, { fillable: true, audio: dateien }, messen))
  })
  handle('export:printers', () => u.druck.drucker())

  // Beim Start und danach alle 12 Stunden die Modelllisten abgleichen – das Anstoßen ist Sache der Umgebung
  aktualisiereModelle = updateModelsInBackground
}

/** Nach `registriereKanaele` verfügbar: Modelllisten im Hintergrund abgleichen */
export let aktualisiereModelle: () => Promise<void> = async () => undefined

function aiStatus(): AiStatus {
  const { ai } = getSettings()
  const img = ai.imageProvider
  const imageAccess = img === 'none' ? 'api' : ai.imageAccess[img]
  const imageModel =
    img === 'none'
      ? ''
      : img === 'anthropic'
      ? imageAccess === 'subscription'
        ? ai.subscriptionModels.anthropic
        : ai.textModels.anthropic
      : imageAccess === 'subscription'
      ? ''
      : ai.imageModels[img]
  return {
    textProvider: ai.textProvider,
    textModel: ai.access[ai.textProvider] === 'subscription' ? ai.subscriptionModels[ai.textProvider] : ai.textModels[ai.textProvider],
    textAccess: ai.access[ai.textProvider],
    // Mit der Attrappe der Oberflächentests (nie im Betrieb) gilt die KI als eingerichtet
    hasTextKey: attrappeAktiv() || (ai.access[ai.textProvider] === 'subscription' ? ai.subscriptionAccepted[ai.textProvider] : hatApiZugang(ai.textProvider)),
    imageProvider: ai.imageProvider,
    imageModel,
    imageAccess,
    hasImageKey: attrappeBild() ? true : img !== 'none' && (imageAccess === 'subscription' ? ai.subscriptionAccepted[img] : Boolean(getSecret(img))),
    economy: economyActive(ai),
    // Hörtexte über ElevenLabs oder – seit Großprogramm 0.4 (F6) – über einen OpenAI-API-Schlüssel
    hasTts: Boolean(getSecret('elevenlabs') || getSecret('openai')),
    textOptions: textOptions(ai)
  }
}

/**
 * Anbieter, über die Text erzeugt werden kann. Programme, die für einen einzelnen Auftrag
 * ein stärkeres Modell anbieten (Hörtexte), zeigen daraus ihre Auswahl.
 */
function textOptions(ai: AppSettings['ai']): AiStatus['textOptions'] {
  return AI_PROVIDERS.filter((p) => (ai.access[p.id] === 'subscription' ? ai.subscriptionAccepted[p.id] : hatApiZugang(p.id))).map((p) => {
    const model = istKompatibel(p.id) ? kompatibelModell(p.id, ai) : ai.access[p.id] === 'subscription' ? ai.subscriptionModels[p.id] : ai.textModels[p.id]
    return { provider: p.id, model, label: `${p.label}${model ? ` · ${model}` : ''}` }
  })
}

/**
 * Bild erzeugen – über API-Schlüssel oder Abo; Claude zeichnet in beiden Fällen eine Vektorgrafik.
 * Scheitert der eingestellte Weg (Abo ohne Bilder, Kontingent erschöpft …), übernimmt der nächste
 * eingerichtete (bildErsatz.ts, 03.10.2026).
 */
async function generateImage(auftrag: string, signal?: AbortSignal, referenz?: string): Promise<string> {
  // Oberflächentests mit Attrappe: hinterlegtes Bild statt Bild-KI (nie im Betrieb)
  if (attrappeBild()) return attrappeBildErzeugen(auftrag)
  // Blickrichtung (21.10.2026): Bücher, Blätter, Bildschirme zeigen zur Person, nicht zur Kamera – für jeden Bildauftrag
  const prompt = mitBildRegeln(auftrag)
  const { ai } = getSettings()
  if (ai.imageProvider === 'none') throw new Error('Es ist keine KI für Bilder ausgewählt (Einstellungen).')
  const img = ai.imageProvider
  if (ai.imageAccess[img] === 'subscription' && !ai.subscriptionAccepted[img]) {
    throw new Error('Der Abo-Zugang für Bilder ist noch nicht freigegeben. Bitte in den Einstellungen den Hinweis bestätigen.')
  }
  const wege = bildWege(ai, (p) => Boolean(getSecret(p)))
  const {
    bild,
    weg: genutzt,
    fehler
  } = await mitErsatz(
    wege,
    datenordnerKennung(),
    (w) => {
      if (w.zugang === 'abo') return createCliProvider(w.provider).generateImage!(prompt, ai.subscriptionModels[w.provider], signal, referenz)
      if (w.provider === 'anthropic')
        return generateSvgImage(createProvider('anthropic'), erlaubteWahl({ anbieter: 'anthropic', modell: ai.textModels.anthropic }).modell, prompt, signal)
      const provider = createProvider(w.provider)
      if (!provider.generateImage) throw new Error('Dieser Anbieter kann keine Bilder erzeugen.')
      // Über den Schlüssel der Schule nur freigegebene Bildmodelle (22.10.2026, KI-Sicherheitsprüfung)
      const bildModell = erlaubteWahl({ anbieter: w.provider, modell: ai.imageModels[w.provider as 'openai' | 'google'], art: 'bild' }).modell
      return provider.generateImage(prompt, bildModell, signal, referenz)
    },
    istAbbruch
  )
  if (fehler.length) {
    protokolliere(
      'warnung',
      'bild',
      `Bild über Ersatzweg ${weg(genutzt)} erzeugt – ${fehler
        .map((f) => `${weg(f.weg)}: ${f.text}`)
        .join(' | ')
        .slice(0, 400)}`
    )
    merkeVerbrauch(genutzt.provider, '', { bilder: 1 }, 'bild')
  }
  return bild
}
