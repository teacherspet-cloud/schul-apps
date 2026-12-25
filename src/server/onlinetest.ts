/**
 * Onlinetest und Lerngruppen auf dem Server (02.10.2026).
 *
 * Wunsch der Lehrkraft:
 *  - „Onlinetest" am Vokabeltest; eigene App mit Lerngruppen und Historie (Datum, Ergebnisse,
 *    Notenverteilung, Durchschnitt, Durchschnitt je Schülerin/Schüler)
 *  - Zugang der Lernenden über QR-Code oder Link, Anmeldung über IServ
 *  - einfache Antworten sofort auswerten, komplexere per KI auf Korrektheit/Plausibilität; keine halben Punkte
 *  - Zeitlimit durch die Lehrkraft; wer die Seite verlässt, gibt automatisch ab (gegen Nachschlagen)
 *  - Hinweis, dass die Lehrkraft die Abgaben trotzdem prüfen muss (steht in der App)
 *
 * Zweite Runde (02.10.2026 abends, abgestimmt):
 *  - Die Lehrkraft startet den Test für alle gemeinsam; vorher sehen die Lernenden einen
 *    Wartebildschirm (Status „wartend"). Wer später kommt, bekommt die volle Zeit.
 *  - Solange IServ nicht freigeschaltet ist, treten Lernende mit „Vorname + Anfangsbuchstabe"
 *    bei (Gastkonto nur für diesen Test, Quelle „gast").
 *  - Nach jeder Abgabe wertet die KI automatisch aus (Zugang der Lehrkraft) und prüft auch die
 *    automatisch falschen Wort-Antworten auf Sinn im Zusammenhang; kleine Fehler und vertretbare
 *    Abweichungen entscheidet die Lehrkraft (bis dahin 0 Punkte).
 *  - Das Ergebnis sehen die Lernenden, sobald alle abgegeben haben oder die Lehrkraft es
 *    freigibt – als „vorläufig", solange noch etwas offen ist; mit den Lösungen.
 *    Seit 22.10.2026 (KI-Sicherheitsprüfung): erst nach Freigabe oder Testende; KI-Urteile über freie Antworten bleiben
 *    vorläufig, bis die Lehrkraft sie bestätigt; je Kind eine KI-Anfrage (Bewertung und Handschrift).
 *  - Optional die Figur des Tests (Maskottchen) auf Wartebildschirm, im Kopf und beim Ergebnis.
 *
 * Die Lösungen bleiben auf dem Server: Die Lernenden bekommen nur die Schülerfassung
 * (renderer/modules/onlinetest/kern.ts), Lösungen erst mit dem Ergebnis. Die Uhr läuft auf dem
 * Server – ein verstelltes Gerät ändert nichts. Abgeben geht auch per sendBeacon (beim Verlassen
 * der Seite): Statt der Kopfzeile schützt dort das Geheimnis der Teilnahme (nur dieses Gerät kennt es).
 */
import { istWoerterbuch, woerterbuecherAus, type WoerterbuchId } from '../shared/woerterbuecher'
import { nachschlagen } from './woerterbuch'
import { randomBytes } from 'node:crypto'
import { tagesBeginn } from './ohneUhrzeit'
import { codeErgebnis } from './codeBremse'
import type { TestDocument } from '../renderer/src/modules/vokabeltest/model/types'
import {
  bewerte,
  ergebnisVorlaeufig,
  felderVon,
  kiBestaetigen,
  kiUnbestaetigt,
  kontextVon,
  offeneEinheiten,
  onlineFassung,
  summe,
  vergleiche,
  zuEntscheiden,
  type Antworten,
  type Bewertung,
  type OnlineFassung
} from '../renderer/src/modules/onlinetest/kern'
import { kiAnfrage, urteileAus, type KiFall, type KiUrteil } from '../renderer/src/modules/onlinetest/kiBewertung'
import { erkennungenAus, erkennungsAnfrage, handschriftGrenze, type Erkennung } from '../renderer/src/modules/onlinetest/handschrift'
import { injektionsVerdacht, LERNENDEN_FEHLER } from '@shared/kiSchutz'
import { kiGrenzeMeldung } from '@shared/kiGrenzen'
import { gradeForPoints, thresholdsForSubject } from '../renderer/src/shared/gradeScale'
import { FAECHER, fachSchreibweise } from '@shared/faecher'
import { klasseAusGruppen } from '@shared/iservKurse'
import { getSettings } from '../main/services/storage/settings'
import { alleNutzer, datenbank, fehlerKurz, nutzerAnlegen, OHNE_VORSCHAU, nutzerNachId, protokolliereServer, sitzungAnlegen, SITZUNG_MS, type NutzerInfo } from './datenbank'
import { imNutzer, type Nutzer } from './kontext'
import { alsNutzer, json, leseKoerper, setzeSitzungsCookie, type Anfrage, type Aufruf } from './http'
import { GAST_BREMSE_MELDUNG, gastBremse } from './bremse'
import { iservBereit } from './anmeldung'
import { spitznameBeitritt, spitznamenAn, spitznamenPruefer, spitznamenZugriff } from './spitzname'
import { inIservGruppe, klasseDerLerngruppe } from './klassenliste'
import { mitNamensliste, registerVergessen } from './namensschutz'
import { PULS_MS } from '../main/services/lanServer'
import { terminBereinigt, terminSichtbar, type OnlineTermin } from '@shared/onlinetestTermin'
import { tagVon } from '@shared/schulkalender'
import { akzeptierteListe, alternativeEntfernen, beimUrteil, listeSortiert, schonAkzeptierteMarkieren } from './akzeptierteAlternativen'
import { spurEintragen, spurLoeschen, spurVon } from './bewertungSpur'
import { alleVerknuepfungen, verknuepfungVon } from './kontoVerknuepfung'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS lerngruppen (
  id TEXT PRIMARY KEY,
  lehrkraft_id TEXT NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  fach TEXT NOT NULL DEFAULT '',
  iserv_gruppe TEXT NOT NULL DEFAULT '',
  mitglieder TEXT NOT NULL DEFAULT '[]',
  erstellt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS onlinetests (
  id TEXT PRIMARY KEY,
  lehrkraft_id TEXT NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  lerngruppe_id TEXT REFERENCES lerngruppen(id) ON DELETE SET NULL,
  titel TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  fassungen TEXT NOT NULL,
  einstellungen TEXT NOT NULL,
  status TEXT NOT NULL,
  erstellt TEXT NOT NULL,
  beendet TEXT
);
CREATE TABLE IF NOT EXISTS lerngruppen_bestaetigt (
  lerngruppe_id TEXT NOT NULL REFERENCES lerngruppen(id) ON DELETE CASCADE,
  nutzer_id TEXT NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  PRIMARY KEY (lerngruppe_id, nutzer_id)
);
CREATE TABLE IF NOT EXISTS teilnahmen (
  id TEXT PRIMARY KEY,
  test_id TEXT NOT NULL REFERENCES onlinetests(id) ON DELETE CASCADE,
  schueler_id TEXT NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  variante INTEGER NOT NULL,
  geheim TEXT NOT NULL,
  beginn INTEGER NOT NULL,
  ende INTEGER NOT NULL,
  abgabe INTEGER,
  grund TEXT,
  antworten TEXT NOT NULL DEFAULT '{}',
  bewertung TEXT NOT NULL DEFAULT '{}',
  verlassen INTEGER NOT NULL DEFAULT 0,
  UNIQUE (test_id, schueler_id)
);
CREATE TABLE IF NOT EXISTS onlinetest_tinte (
  teilnahme_id TEXT NOT NULL REFERENCES teilnahmen(id) ON DELETE CASCADE,
  feld TEXT NOT NULL,
  segment TEXT NOT NULL,
  png BLOB NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  unsicher INTEGER NOT NULL DEFAULT 0,
  erstellt INTEGER NOT NULL,
  PRIMARY KEY (teilnahme_id, feld, segment)
);
-- Erkennungen je Teilnahme und Feld (22.10.2026, KI-Sicherheitsprüfung): gezählt werden Aufrufe, nicht Schriftbilder
CREATE TABLE IF NOT EXISTS onlinetest_erkennungen (
  teilnahme_id TEXT NOT NULL REFERENCES teilnahmen(id) ON DELETE CASCADE,
  feld TEXT NOT NULL,
  anzahl INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (teilnahme_id, feld)
);
CREATE TABLE IF NOT EXISTS onlinetest_figuren (
  test_id TEXT NOT NULL REFERENCES onlinetests(id) ON DELETE CASCADE,
  pose TEXT NOT NULL,
  png BLOB NOT NULL,
  PRIMARY KEY (test_id, pose)
);
`

let bereit = false
const db = () => {
  const d = datenbank()
  if (!bereit) {
    d.exec(SCHEMA)
    // Aufsicht (06.10.2026): Vorfälle je Teilnahme (Seite verlassen, Fenster daneben, Übersetzen …), verschlüsselt
    const sp = new Set((d.prepare('PRAGMA table_info(teilnahmen)').all() as { name: string }[]).map((x) => x.name))
    if (!sp.has('vorfaelle')) d.exec("ALTER TABLE teilnahmen ADD COLUMN vorfaelle TEXT NOT NULL DEFAULT '[]'")
    // Fach in „Meine Klassen" abgewählt, aber mit freigegebenem Material (08.10.2026): ausgeblendet statt gelöscht
    const lg = new Set((d.prepare('PRAGMA table_info(lerngruppen)').all() as { name: string }[]).map((x) => x.name))
    if (!lg.has('ausgeblendet')) d.exec('ALTER TABLE lerngruppen ADD COLUMN ausgeblendet INTEGER NOT NULL DEFAULT 0')
    bereit = true
  }
  return d
}
export const onlinetestZuruecksetzen = (): void => {
  bereit = false
  kiLaeufe.clear()
  letzteErkennung.clear()
}

const neueId = (): string => randomBytes(10).toString('hex')
const json_ = <T>(s: string, rueck: T): T => {
  try {
    return JSON.parse(s) as T
  } catch {
    return rueck
  }
}

// ---------------------------------------------------------------- Lerngruppen

export interface Lerngruppe {
  id: string
  lehrkraft_id: string
  name: string
  fach: string
  iserv_gruppe: string
  mitglieder: string[]
  erstellt: string
  /** In „Meine Klassen" abgewählt (08.10.2026) – Material bleibt für die Lernenden, „+ Fach hinzufügen" holt es zurück */
  ausgeblendet?: number
}

const alsGruppe = (z: Record<string, unknown>): Lerngruppe => ({
  ...(z as unknown as Lerngruppe),
  // Fach in der Schreibweise des Katalogs („englisch" → „Englisch", 08.10.2026; gespeichert wird es ebenso, wartung.ts)
  fach: fachSchreibweise(String(z.fach ?? '')),
  mitglieder: json_(String(z.mitglieder ?? '[]'), [] as string[])
})

/**
 * Haken für Änderungen an Lerngruppen (08.10.2026): vokabeln.ts trägt hier `klassenKurseSichern` ein (umgekehrt
 * importiert vokabeln.ts dieses Modul) – neue Klassen mit Fremdsprache bekommen gleich ihren Kurs in „Sprachenlernen".
 */
export const lerngruppenHaken: { geaendert?: (lehrkraftId: string) => void } = {}

export function lerngruppenVon(lehrkraftId: string): Lerngruppe[] {
  // Namen sind verschlüsselt (08.10.2026) – nach dem Entschlüsseln sortieren
  return (db().prepare('SELECT * FROM lerngruppen WHERE lehrkraft_id = ?').all(lehrkraftId) as Record<string, unknown>[])
    .map(alsGruppe)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** Alle Lerngruppen der Schule (13.10.2026, Vorwissen aus Kursen anderer Lehrkräfte – vorwissen.ts) */
export function alleLerngruppen(): Lerngruppe[] {
  return (db().prepare('SELECT * FROM lerngruppen').all() as Record<string, unknown>[]).map(alsGruppe)
}

export function lerngruppe(id: string): Lerngruppe | null {
  const z = db().prepare('SELECT * FROM lerngruppen WHERE id = ?').get(id) as Record<string, unknown> | undefined
  return z ? alsGruppe(z) : null
}

/**
 * IServ-Gruppe einer Lerngruppe (12.10.2026, Kursseite: Lernende kommen dann aus IServ – keine Knöpfe zum Eintragen,
 * keine Zettel und QR-Codes). Klassenlisten („klasse:…") und Vorschaukonten zählen nicht; ohne Lerngruppe ''.
 */
export function iservGruppeVon(lerngruppeId: string | null | undefined): string {
  if (!lerngruppeId) return ''
  const g = (lerngruppe(lerngruppeId)?.iserv_gruppe ?? '').trim()
  return g && !g.startsWith('klasse:') && !g.startsWith('vorschau:') ? g : ''
}

/** Gehört die Schülerin/der Schüler zur Lerngruppe? (IServ-Gruppe oder von Hand eingetragen) */
export function gehoertZu(g: Lerngruppe, n: Pick<NutzerInfo, 'benutzer' | 'gruppen'>): boolean {
  if (g.mitglieder.includes(n.benutzer)) return true
  // Vorschaukonto („Als Schüler ansehen", vorschau.ts): gehört zu allen Lerngruppen gleichen Namens seiner Lehrkraft
  const vorschau = vorschauGruppe(g.lehrkraft_id, g.name)
  if (n.gruppen.some((x) => x.id === vorschau)) return true
  const klasse = klasseDerLerngruppe(g)
  const zugeordnet = n.gruppen.find((x) => x.id.startsWith('klasse:'))?.id
  // IServ-Gruppe über Kennung oder Namen (20.10.2026, klassenliste.ts). Eine Klassenzuordnung der Verwaltung überschreibt
  // die IServ-Klasse (Entscheidung der Lehrkraft 20.10.2026): von Hand der 5b zugeordnet → nicht mehr in Klassen-Lerngruppen
  // der 5a aus IServ. IServ-Kurse bleiben.
  if (inIservGruppe(g.iserv_gruppe, n.gruppen) && !(klasse && zugeordnet && zugeordnet !== klasse)) return true
  // Klassenzuordnung aus der Verwaltung („klasse:5b") gilt für jede Lerngruppe dieser Klasse (20.10.2026)
  return Boolean(klasse) && zugeordnet === klasse
}

/** Gruppenkennung des Vorschaukontos einer Klasse (Lerngruppen gleichen Namens, wie klassenSchluessel in klassen.ts) */
export const vorschauGruppe = (lehrkraftId: string, klassenName: string): string =>
  `vorschau:${lehrkraftId}:${klassenName.trim().toLowerCase().replace(/\s+/g, ' ')}`

/**
 * Alle Schülerkonten der Schule (03.10.2026): Einzelne Lernende lassen sich auch ohne eigene
 * Lerngruppe wählen (gemeldet: „M. Mustermann" war nicht zu finden, weil er in keiner Lerngruppe
 * der Lehrkraft stand). Gäste nicht, gesperrte Konten nicht.
 */
export function alleLernenden(): NutzerInfo[] {
  /*
   * Gastkonten, die mit einem IServ-Konto verbunden sind (10.12.2026, Befund der Lehrkraft: ein Schüler, der sich über
   * IServ angemeldet hatte, fehlte in der Suche „einzelne Lernende"): Wer sich über IServ anmeldet und dabei mit seinem
   * früheren Code-/QR-Gastkonto verbunden wird, bleibt technisch „gast" – ist aber ein echtes Schülerkonto.
   */
  const verbunden = new Set(alleVerknuepfungen().map((v) => v.nutzerId))
  return alleNutzer().filter((n) => n.rolle === 'schueler' && (n.quelle !== 'gast' || verbunden.has(n.id)) && !n.gesperrt)
}

/** IServ-Benutzername eines verbundenen Gastkontos (z. B. „j.mustermann") – als zusätzlicher Suchbegriff */
export function iservNameVon(nutzerId: string): string {
  return verknuepfungVon(nutzerId)?.benutzer ?? ''
}

/**
 * Klasse eines Schülerkontos (aus der Klassenliste bzw. IServ), sonst leer. Seit 10.10.2026 die aus den IServ-Gruppen
 * erkannte Klasse („Klasse 7b" → „7b", shared/iservKurse.ts) vor der ersten Gruppe – die kann ein Kurs sein („FR 7 Kon").
 */
export const klasseVon = (n: Pick<NutzerInfo, 'gruppen'>): string =>
  n.gruppen.find((g) => g.id.startsWith('klasse:'))?.name ?? (klasseAusGruppen(n.gruppen) || n.gruppen[0]?.name) ?? ''

/**
 * Mitglieder einer Lerngruppe. Gäste mit persönlichem Anmeldecode (Vokabeltraining „Lernende eintragen") zählen seit
 * 08.10.2026 mit, wenn die Lehrkraft sie ausdrücklich eingetragen hat („Lernende einer Klasse zuordnen", vokabeln.ts) –
 * QR-Gäste ohne Eintrag bleiben bei ihrer einen Freigabe.
 */
export function mitgliederVon(g: Lerngruppe): NutzerInfo[] {
  return alleNutzer().filter((n) => n.rolle === 'schueler' && (n.quelle === 'gast' ? g.mitglieder.includes(n.benutzer) : gehoertZu(g, n)))
}

/**
 * Darf ein Gast eine Freigabe dieser Lerngruppe sehen? (08.10.2026) Nur wenn die Lehrkraft ihn in die Lerngruppe
 * eingetragen hat. Für alle anderen (Konten, Gäste ohne Eintrag, keine Lerngruppe) false – die Prüfungen der
 * Freigaben (vokIstFuer, blattIstFuer …) lassen Gäste nur in diesem Fall weiter.
 */
export function gastInLerngruppe(lerngruppeId: string | null | undefined, n: Pick<NutzerInfo, 'benutzer' | 'quelle'>): boolean {
  if (n.quelle !== 'gast' || !lerngruppeId) return false
  const g = lerngruppe(lerngruppeId)
  return Boolean(g && g.mitglieder.includes(n.benutzer))
}

/** Neue Mitglieder ohne Doppelte anhängen (Reihenfolge der alten bleibt); liefert, wer neu dazukam */
export function mitgliederErgaenzen(alt: string[], neu: string[]): { mitglieder: string[]; dazu: string[] } {
  const da = new Set(alt)
  const dazu: string[] = []
  for (const b of neu.map((x) => x.trim().toLowerCase()).filter(Boolean))
    if (!da.has(b)) {
      da.add(b)
      dazu.push(b)
    }
  return { mitglieder: [...alt, ...dazu], dazu }
}

/**
 * Mitglieder einer Lerngruppe ergänzen (ohne Doppelte); liefert, wer neu dazukam. Nur über geprüfte Wege aufgerufen
 * (IServ-Kurs-Abgleich, Lernende eines Trainings mit Code) – sie gelten deshalb als bestätigt (23.10.2026, s. unten).
 */
/**
 * Die anderen Fächer derselben Klasse (25.12.2026, Befund der Lehrkraft: eingetragene bzw. zugeordnete Lernende landeten
 * nur im gerade offenen Fach). Lerngruppen gleichen Namens derselben Lehrkraft sind die Fächer einer Klasse (klassen.ts
 * `klassenSchluessel`); IServ-Gruppen bringen ihre Lernenden selbst mit und bleiben außen vor.
 */
export function faecherDerKlasse(g: Pick<Lerngruppe, 'id' | 'name'>, lehrkraftId: string): Lerngruppe[] {
  const schluessel = (n: string): string => n.trim().toLowerCase().replace(/\s+/g, ' ')
  const iserv = (x: Lerngruppe): boolean => Boolean(x.iserv_gruppe) && !x.iserv_gruppe.startsWith('klasse:') && !x.iserv_gruppe.startsWith('vorschau:')
  return lerngruppenVon(lehrkraftId).filter((x) => x.id !== g.id && schluessel(x.name) === schluessel(g.name) && !iserv(x))
}

export function lerngruppeErgaenzen(g: Lerngruppe, benutzer: string[]): string[] {
  const { mitglieder, dazu } = mitgliederErgaenzen(g.mitglieder, benutzer)
  if (dazu.length) db().prepare('UPDATE lerngruppen SET mitglieder = ? WHERE id = ?').run(JSON.stringify(mitglieder), g.id)
  // Kontokennung statt Benutzername – kein Name in der Tabelle
  const wer = new Set(benutzer.map((x) => x.trim().toLowerCase()).filter(Boolean))
  const best = db().prepare('INSERT OR IGNORE INTO lerngruppen_bestaetigt (lerngruppe_id, nutzer_id) VALUES (?, ?)')
  for (const n of alleNutzer()) if (wer.has(n.benutzer)) best.run(g.id, n.id)
  return dazu
}

/**
 * Geprüfte Mitglieder (23.10.2026, Entscheidung der Lehrkraft nach der Prüfung „jeder sieht nur Eigenes“): Für das
 * Vorwissen der Lerngruppe – Lernstände aus den Kursen anderer Lehrkräfte – zählen nur Kinder, die nachweislich dazugehören:
 * - IServ-Gruppe der Lerngruppe, in der auch die Lehrkraft selbst ist (der Name der Gruppe ist frei eintragbar),
 * - Klassenzuordnung der Verwaltung („klasse:5b") zur Klasse der Lerngruppe,
 * - über einen Code beigetreten (Gastkonten) bzw. über einen geprüften Weg aufgenommen (lerngruppen_bestaetigt).
 * Von Hand eingetippte Benutzernamen bleiben Mitglieder, zählen hier aber nicht.
 */
export function gepruefteMitglieder(g: Lerngruppe): NutzerInfo[] {
  const lehrkraft = nutzerNachId(g.lehrkraft_id)
  const iservGeprueft = Boolean(g.iserv_gruppe) && !g.iserv_gruppe.startsWith('klasse:') && !g.iserv_gruppe.startsWith('vorschau:') && inIservGruppe(g.iserv_gruppe, lehrkraft?.gruppen ?? [])
  const klasse = klasseDerLerngruppe(g)
  const bestaetigt = new Set(
    (db().prepare('SELECT nutzer_id FROM lerngruppen_bestaetigt WHERE lerngruppe_id = ?').all(g.id) as { nutzer_id: string }[]).map((z) => z.nutzer_id)
  )
  return mitgliederVon(g).filter((n) => {
    if (n.quelle === 'vorschau') return false
    if (n.quelle === 'gast') return g.mitglieder.includes(n.benutzer)
    if (bestaetigt.has(n.id)) return true
    const zugeordnet = n.gruppen.find((x) => x.id.startsWith('klasse:'))?.id
    if (klasse && zugeordnet === klasse) return true
    return iservGeprueft && inIservGruppe(g.iserv_gruppe, n.gruppen)
  })
}

/** Eingetragene Gäste (Benutzer „gast-…") bleiben, wenn die Mitgliederliste neu gesetzt wird – sie stehen in keiner Eingabe */
export const gaesteBehalten = (alt: string[], neu: string[]): string[] => mitgliederErgaenzen(neu, alt.filter((b) => b.startsWith('gast-'))).mitglieder

/** Dieselben Einträge? (Zugänge vorher/nachher vergleichen) */
export const gleicheMengen = <T>(a: Set<T>, b: Set<T>): boolean => a.size === b.size && [...a].every((x) => b.has(x))

// ---------------------------------------------------------------- Tests

export type TestStatus = 'wartend' | 'offen' | 'beendet'

export interface Einstellungen {
  zeitMin: number
  /** abwechselnd = A, B, A, B … in der Reihenfolge des Beitretens */
  zuteilung: 'abwechselnd' | 'zufall' | number
  fach: string
  zielsprache: string
  niveau: string
  schwellen: number[]
  /** Hinweis der Lehrkraft an die Lernenden (optional) */
  hinweis?: string
  /** Testart für die Liste der Lehrkraft (bisher nur „Vokabeltest") */
  art?: string
  /** Thema/Unit des Tests – macht gleichnamige Tests unterscheidbar */
  thema?: string
  /** Zeitpunkt, zu dem die Lehrkraft den Test gestartet hat */
  gestartet?: number
  /** Ergebnisse für die Lernenden freigegeben (sonst erst, wenn alle abgegeben haben) */
  ergebnisFrei?: boolean
  /** In der Liste der Lehrkraft ausgeblendet (06.10.2026) – nur beendete Tests */
  ausgeblendet?: boolean
  /** Figur (Maskottchen) auf Wartebildschirm, im Kopf und beim Ergebnis */
  figur?: boolean
  /** Handschrift erlaubt (Schreibfläche mit Erkennung, renderer/modules/onlinetest/handschrift.ts) */
  handschrift?: boolean
  /**
   * Beitritt mit Namen erlaubt (Etappe 3, 02.10.2026)? false = nur mit Schülerkonto – dann stehen alle
   * Ergebnisse auch in „Meine Ergebnisse". Fehlt bei älteren Tests: erlaubt (wie bisher).
   */
  gaeste?: boolean
  /** Gäste mit Spitzname auch mit IServ (03.12.2026, spitzname.ts) – eigener Haken der Lehrkraft */
  spitznamen?: boolean
  /** Gehört zu einer Unterrichtsreihe (eigenes Tempo, startet beim Beitreten; nicht in der Liste „Offene Tests") */
  reihe?: boolean
  /** Kopf und Einstellungen des Vokabeltests – für die Abgabe als Blatt (renderer/modules/onlinetest/blattAnsicht.tsx) */
  blatt?: Pick<TestDocument, 'header' | 'settings' | 'fontSize'>
  /**
   * Termin (Tag „JJJJ-MM-TT", 10.10.2026, shared/onlinetestTermin.ts): angekündigt für die Lernenden, gestartet wird
   * weiter von der Lehrkraft. `terminVerborgen` = „Für Lernende ausblenden" (die Lehrkraft sieht ihn immer).
   */
  termin?: string
  terminVerborgen?: boolean
  /** Freigeschaltete Wörterbücher (27.11.2026) – im Test nur exakte Suche ohne „Meinten Sie" */
  woerterbuecher?: WoerterbuchId[]
}

interface TestZeile {
  id: string
  lehrkraft_id: string
  lerngruppe_id: string | null
  titel: string
  code: string
  fassungen: string
  einstellungen: string
  status: TestStatus
  erstellt: string
  beendet: string | null
}

interface Test extends Omit<TestZeile, 'fassungen' | 'einstellungen'> {
  /** `original`: die Variante des Vokabeltests (Abgabe als Blatt); fehlt bei Tests vor dem 02.10.2026 abends */
  /** `blatt` (02.11.2026): Druckfassung ohne Lösungen für „Als Blatt ansehen" der Lernenden; fehlt bei älteren Tests */
  fassungen: { label: string; fassung: OnlineFassung; original?: TestDocument['variants'][number]; blatt?: string }[]
  einstellungen: Einstellungen
}

const alsTest = (z: TestZeile): Test => ({ ...z, fassungen: json_(z.fassungen, []), einstellungen: json_(z.einstellungen, {} as Einstellungen) })

function testNachCode(code: string): Test | null {
  const z = db().prepare('SELECT * FROM onlinetests WHERE code = ?').get(code.toUpperCase()) as TestZeile | undefined
  return z ? alsTest(z) : null
}

function testNachId(id: string): Test | null {
  const z = db().prepare('SELECT * FROM onlinetests WHERE id = ?').get(id) as TestZeile | undefined
  return z ? alsTest(z) : null
}

const einstellungenSetzen = (test: Test, patch: Partial<Einstellungen>): void => {
  test.einstellungen = { ...test.einstellungen, ...patch }
  db().prepare('UPDATE onlinetests SET einstellungen = ? WHERE id = ?').run(JSON.stringify(test.einstellungen), test.id)
}

const CODE_ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function neuerCode(): string {
  for (;;) {
    const c = Array.from(randomBytes(6), (b) => CODE_ZEICHEN[b % CODE_ZEICHEN.length]).join('')
    if (!db().prepare('SELECT 1 FROM onlinetests WHERE code = ?').get(c)) return c
  }
}

/** Fach zur Zielsprache des Vokabeltests (für den Notenschlüssel je Fach) */
const fachZuSprache = (sprache: string): string => FAECHER.find((f) => f.sprache === sprache)?.id ?? 'englisch'

/** PNG aus einer data:-Adresse (Figur), höchstens 3 MB */
function pngAus(dataUrl: unknown): Buffer | null {
  if (typeof dataUrl !== 'string' || !/^data:image\/png;base64,/i.test(dataUrl)) return null
  const b = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
  return b.length > 0 && b.length <= 3 * 1024 * 1024 ? b : null
}

/**
 * Onlinefassung aus Grammatiktest/Lernzielkontrolle (05.10.2026): von der Oberfläche der Lehrkraft gebaut
 * (renderer/modules/onlinetest/kernBlatt.ts). Form und Längen prüfen; Material-HTML ohne Skripte und
 * Ereignis-Attribute (es steht später abgeschottet im Rahmen ohne Skripte – doppelt hält besser).
 */
export function bereinigeFassung(roh: unknown): OnlineFassung {
  const f = (roh ?? {}) as Partial<OnlineFassung>
  const html = (x: unknown): string =>
    String(x ?? '')
      .slice(0, 400_000)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '')
  const aufgaben = (Array.isArray(f.aufgaben) ? f.aufgaben : []).slice(0, 80).map((a) => ({ ...a, ...(a.html ? { html: html(a.html) } : {}) }))
  const einheiten = (Array.isArray(f.einheiten) ? f.einheiten : []).slice(0, 800).map((e) => ({
    id: String(e.id),
    aufgabe: String(e.aufgabe),
    felder: (e.felder ?? []).map(String).slice(0, 60),
    punkte: Math.max(1, Math.min(100, Math.round(Number(e.punkte) || 1))),
    // Eigene Lösung je Einheit (Teilpunkte „Sätze übersetzen") bleibt erhalten
    ...(e.loesung ? { loesung: String(e.loesung).slice(0, 160) } : {})
  }))
  const loesungen = Object.fromEntries(Object.entries(f.loesungen ?? {}).slice(0, 4000)) as OnlineFassung['loesungen']
  if (JSON.stringify(aufgaben).length > 6_000_000) throw new Error('Der Test ist zu groß für einen Onlinetest.')
  return {
    aufgaben,
    einheiten,
    loesungen,
    punkte: einheiten.reduce((s, e) => s + e.punkte, 0),
    ...(f.stil
      ? {
          stil: String(f.stil)
            .slice(0, 600_000)
            .replace(/<\/?style[^>]*>/gi, '')
        }
      : {})
  }
}

/**
 * Druckfassung für „Als Blatt ansehen" (02.11.2026): nur Text bis 6 MB, ohne Skripte und Ereignis-Attribute – sie steht
 * bei den Lernenden zusätzlich in einem Rahmen ohne Skriptrechte.
 */
export function blattBereinigt(roh: unknown): string | null {
  if (typeof roh !== 'string' || !roh.trim() || roh.length > 6_000_000) return null
  return roh
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<(iframe|object|embed)[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
}

export function testErstellen(
  lehrkraft: NutzerInfo,
  e: {
    titel: string
    /** Vokabeltest – ODER `blatt`: Grammatiktest/Lernzielkontrolle als fertige Onlinefassungen (05.10.2026) */
    test?: TestDocument
    blatt?: { art: string; fach: string; fassungen: { label: string; fassung: OnlineFassung }[] }
    lerngruppeId?: string
    zeitMin?: number
    zuteilung?: Einstellungen['zuteilung']
    hinweis?: string
    thema?: string
    figur?: { winkend?: unknown; jubelnd?: unknown }
    handschrift?: boolean
    gaeste?: boolean
    spitznamen?: boolean
    /** Termin „JJJJ-MM-TT" (10.10.2026) und „Für Lernende ausblenden" */
    termin?: string | null
    terminVerborgen?: boolean
    /** Druckfassungen ohne Lösungen je Fassung (02.11.2026) */
    blaetter?: unknown
    woerterbuecher?: unknown
  }
): Test {
  if (!e.test?.variants?.length && !e.blatt?.fassungen?.length) throw new Error('Der Test hat keine Variante.')
  if (e.lerngruppeId) {
    const g = lerngruppe(e.lerngruppeId)
    if (!g || g.lehrkraft_id !== lehrkraft.id) throw new Error('Unbekannte Lerngruppe.')
  }
  const fach = e.test ? fachZuSprache(e.test.settings.targetLanguage) : String(e.blatt!.fach || 'Allgemein').slice(0, 60)
  // Notenschlüssel der Lehrkraft (Einstellungen › Material) – in ihrem Kontext gelesen
  const schwellen = imNutzer(alsNutzer(lehrkraft), () => thresholdsForSubject(getSettings().gradeScale, fach))
  const figuren = Object.entries(e.figur ?? {})
    .map(([pose, url]) => [pose, pngAus(url)] as const)
    .filter((x): x is readonly [string, Buffer] => (x[0] === 'winkend' || x[0] === 'jubelnd') && Boolean(x[1]))
  const einstellungen: Einstellungen = {
    zeitMin: Math.max(1, Math.min(240, Math.round(e.zeitMin ?? 20))),
    zuteilung: e.zuteilung ?? 'zufall',
    fach,
    zielsprache: e.test?.settings.targetLanguage ?? '',
    niveau: e.test?.settings.level ?? '',
    schwellen,
    art: e.test ? 'Vokabeltest' : ['Grammatiktest', 'Lernzielkontrolle'].includes(e.blatt!.art) ? e.blatt!.art : 'Test',
    ...(e.thema ? { thema: e.thema.slice(0, 120) } : {}),
    ...(e.hinweis ? { hinweis: e.hinweis.slice(0, 500) } : {}),
    ...(figuren.length ? { figur: true } : {}),
    handschrift: e.handschrift !== false,
    gaeste: e.gaeste !== false,
    ...(e.spitznamen ? { spitznamen: true } : {}),
    ...(woerterbuecherAus(e.woerterbuecher).length ? { woerterbuecher: woerterbuecherAus(e.woerterbuecher) } : {}),
    ...(terminBereinigt(e.termin) ? { termin: terminBereinigt(e.termin)!, ...(e.terminVerborgen ? { terminVerborgen: true } : {}) } : {}),
    ...(e.test ? { blatt: { header: { ...e.test.header, illustrationen: { an: false } }, settings: e.test.settings, fontSize: e.test.fontSize } } : {})
  }
  const fassungen0 = e.test
    ? e.test.variants.map((v) => ({ label: v.label, fassung: onlineFassung(v), original: v }))
    : e
        .blatt!.fassungen.slice(0, 4)
        .map((f, i) => ({ label: String(f.label || String.fromCharCode(65 + i)).slice(0, 20), fassung: bereinigeFassung(f.fassung) }))
  const blaetter = Array.isArray(e.blaetter) ? e.blaetter : []
  const fassungen = fassungen0.map((f, i) => {
    const b = blattBereinigt(blaetter[i])
    return b ? { ...f, blatt: b } : f
  })
  const id = neueId()
  const code = neuerCode()
  db()
    .prepare(
      'INSERT INTO onlinetests (id, lehrkraft_id, lerngruppe_id, titel, code, fassungen, einstellungen, status, erstellt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      id,
      lehrkraft.id,
      e.lerngruppeId ?? null,
      e.titel.trim().slice(0, 160) || e.test?.header.title || 'Onlinetest',
      code,
      JSON.stringify(fassungen),
      JSON.stringify(einstellungen),
      'wartend',
      new Date().toISOString()
    )
  for (const [pose, png] of figuren) db().prepare('INSERT INTO onlinetest_figuren (test_id, pose, png) VALUES (?, ?, ?)').run(id, pose, png)
  protokolliereServer('onlinetest', `Onlinetest erstellt (${fassungen.length} Fassung(en))`, lehrkraft.id)
  return testNachId(id)!
}

// ---------------------------------------------------------------- Angekündigte Tests (Termin, 10.10.2026)

/** Angekündigter Onlinetest: nur Kennung, Titel, Tag, Art, Thema, Fach und Lerngruppe – nichts vom Inhalt */
export interface Angekuendigt extends OnlineTermin {
  id: string
  titel: string
  thema: string
  verborgen: boolean
}

const alsAngekuendigt = (t: Test): Angekuendigt => ({
  id: t.id,
  titel: t.titel,
  termin: t.einstellungen.termin!,
  art: t.einstellungen.art ?? 'Vokabeltest',
  thema: t.einstellungen.thema ?? '',
  fach: t.einstellungen.fach ?? '',
  zielsprache: t.einstellungen.zielsprache ?? '',
  lerngruppeId: t.lerngruppe_id,
  verborgen: Boolean(t.einstellungen.terminVerborgen)
})

/** Noch nicht gestartete Tests mit Termin heute oder später (alle Lehrkräfte) */
function wartendeMitTermin(jetzt: number): Test[] {
  const heute = tagVon(jetzt)
  return (db().prepare("SELECT * FROM onlinetests WHERE status = 'wartend'").all() as unknown as TestZeile[])
    .map(alsTest)
    .filter((t) => !t.einstellungen.reihe && terminBereinigt(t.einstellungen.termin) && t.einstellungen.termin! >= heute)
}

/** Für diese Person sichtbar angekündigte Tests (Lerngruppen, in denen sie ist) – Sprachrunde, Erinnerungen */
export function angekuendigteTests(n: Pick<NutzerInfo, 'benutzer' | 'gruppen' | 'quelle'>, jetzt = Date.now()): Angekuendigt[] {
  return wartendeMitTermin(jetzt)
    .filter((t) => terminSichtbar(t.einstellungen) && t.lerngruppe_id)
    .filter((t) => {
      if (n.quelle === 'gast') return gastInLerngruppe(t.lerngruppe_id, n)
      const g = lerngruppe(t.lerngruppe_id!)
      return Boolean(g && gehoertZu(g, n))
    })
    .map(alsAngekuendigt)
    .sort((a, b) => a.termin.localeCompare(b.termin))
}

/** Tests mit Termin einer Lerngruppe (Lehrkraft, „Meine Klassen") – auch die für Lernende ausgeblendeten */
export function angekuendigteDerGruppe(gruppeId: string, jetzt = Date.now()): Angekuendigt[] {
  return wartendeMitTermin(jetzt)
    .filter((t) => t.lerngruppe_id === gruppeId)
    .map(alsAngekuendigt)
    .sort((a, b) => a.termin.localeCompare(b.termin))
}

const figurPosen = (testId: string): string[] =>
  (db().prepare('SELECT pose FROM onlinetest_figuren WHERE test_id = ?').all(testId) as { pose: string }[]).map((x) => x.pose)

// ---------------------------------------------------------------- Teilnahmen

interface TeilnahmeZeile {
  id: string
  test_id: string
  schueler_id: string
  variante: number
  geheim: string
  /** 0 = wartet auf den Start durch die Lehrkraft */
  beginn: number
  ende: number
  abgabe: number | null
  grund: string | null
  antworten: string
  bewertung: string
  verlassen: number
  vorfaelle?: string
}

/**
 * Aufsicht im Onlinetest (06.10.2026, abgestimmt mit der Lehrkraft): Verlassen der Seite gibt NICHT mehr ab
 * (ausgeschaltetes iPad galt sonst als Abgabe), sondern wird wie alles andere protokolliert – mit Uhrzeit und Dauer.
 */
// „markieren" entfernt (23.10.2026, Nachprüfung des Schulträgers): die Seite meldet es nie (aufsicht.ts sperrt das Markieren nur)
export const VORFALL_ARTEN = ['verlassen', 'fokus', 'geteilt', 'vollbild', 'uebersetzt', 'kopieren', 'einfuegen'] as const
export type VorfallArt = (typeof VORFALL_ARTEN)[number]
export interface Vorfall {
  art: VorfallArt
  /** Beginn (Serverzeit, ms) */
  zeit: number
  /** Dauer in Sekunden (wenn bekannt) */
  dauer?: number
  /** Kurzer Zusatz (z. B. erkannte Sprache), höchstens 60 Zeichen */
  info?: string
  /** Verdichtet (23.10.2026, `aufsichtVerdichten`): so viele Vorfälle dieser Art, ohne Uhrzeit (`zeit` = 0) */
  anzahl?: number
}
const MAX_VORFAELLE = 300

function vorfallAus(roh: unknown, jetzt: number): Vorfall | null {
  if (!roh || typeof roh !== 'object') return null
  const r = roh as Record<string, unknown>
  const art = String(r.art ?? '') as VorfallArt
  if (!VORFALL_ARTEN.includes(art)) return null
  const vorSek = Math.max(0, Math.min(6 * 3600, Number(r.vorSek) || 0))
  const dauer = Number(r.dauer)
  return {
    art,
    zeit: jetzt - Math.round(vorSek * 1000),
    ...(Number.isFinite(dauer) && dauer > 0 ? { dauer: Math.min(6 * 3600, Math.round(dauer)) } : {}),
    ...(r.info ? { info: String(r.info).slice(0, 60) } : {})
  }
}

function vorfaelleVon(t: TeilnahmeZeile): Vorfall[] {
  return json_(t.vorfaelle ?? '[]', [] as Vorfall[])
}

/*
 * Aufbewahrung der Aufsichtsvermerke (23.10.2026, Nachprüfung des Schulträgers): 30 Tage nach dem Ende des Tests
 * (bzw. nach der Abgabe, wenn die Ergebnisse eines weiterlaufenden Tests – Reihe, eigenes Tempo – schon frei sind)
 * bleiben nur Zahlen je Art (samt Gesamtdauer), keine Uhrzeiten und Zusätze mehr. Nachtlauf: loeschkonzept.ts.
 */
export const AUFSICHT_TAGE = 30

/** Vorfälle einer Teilnahme zu einer Zeile je Art verdichten (schon Verdichtetes zählt mit) */
export function vorfaelleVerdichten(liste: Vorfall[]): Vorfall[] {
  const je = new Map<VorfallArt, { anzahl: number; dauer: number }>()
  for (const v of liste) {
    const e = je.get(v.art) ?? { anzahl: 0, dauer: 0 }
    e.anzahl += v.anzahl ?? 1
    e.dauer += v.dauer ?? 0
    je.set(v.art, e)
  }
  return [...je].map(([art, e]) => ({ art, zeit: 0, anzahl: e.anzahl, ...(e.dauer ? { dauer: e.dauer } : {}) }))
}

/** Nachtlauf: Aufsichtsvermerke älter als die Frist verdichten; Rückgabe = Zahl der verdichteten Teilnahmen */
export function aufsichtVerdichten(jetzt = Date.now()): number {
  const grenzeMs = jetzt - AUFSICHT_TAGE * 24 * 3600 * 1000
  const tests = db().prepare('SELECT id, status, beendet, einstellungen FROM onlinetests').all() as {
    id: string
    status: string
    beendet: string | null
    einstellungen: string
  }[]
  const schreib = db().prepare('UPDATE teilnahmen SET vorfaelle = ? WHERE id = ?')
  let n = 0
  for (const t of tests) {
    const beendet = t.status === 'beendet' && (Date.parse(t.beendet ?? '') || 0) > 0 && Date.parse(t.beendet!) < grenzeMs
    const frei = Boolean(json_(t.einstellungen, {} as Einstellungen).ergebnisFrei)
    if (!beendet && !frei) continue
    for (const z of teilnahmenVon(t.id, true)) {
      if (!beendet && !(z.abgabe && z.abgabe < grenzeMs)) continue
      const liste = vorfaelleVon(z)
      if (!liste.some((v) => !v.anzahl || v.zeit || v.info)) continue
      schreib.run(JSON.stringify(vorfaelleVerdichten(liste)), z.id)
      n++
    }
  }
  return n
}

const NACHFRIST_MS = 30_000

function teilnahme(id: string): TeilnahmeZeile | null {
  return (db().prepare('SELECT * FROM teilnahmen WHERE id = ?').get(id) as TeilnahmeZeile | undefined) ?? null
}

/** Teilnahmen eines Tests – ohne die der Vorschaukonten (zählen nie in Listen, Noten, Abschreibliste); `mitVorschau` für Zeit und KI */
function teilnahmenVon(testId: string, mitVorschau = false): TeilnahmeZeile[] {
  return db()
    .prepare(`SELECT * FROM teilnahmen WHERE test_id = ?${mitVorschau ? '' : ` AND schueler_id ${OHNE_VORSCHAU}`} ORDER BY rowid`)
    .all(testId) as unknown as TeilnahmeZeile[]
}

/** Endgültig abgeben: Antworten festschreiben, sofort bewerten, was eindeutig ist – den Rest danach die KI */
function abschliessen(t: TeilnahmeZeile, test: Test, antworten: Antworten, grund: string): void {
  if (t.abgabe) return
  const fassung = test.fassungen[t.variante]?.fassung
  if (!fassung) return
  const bewertung = schonAkzeptierteMarkieren(test.lehrkraft_id, vokabelSprache(test), fassung, antworten, bewerte(fassung, antworten, json_(t.bewertung, {} as Bewertung)))
  db()
    .prepare('UPDATE teilnahmen SET abgabe = ?, grund = ?, antworten = ?, bewertung = ?, verlassen = ? WHERE id = ? AND abgabe IS NULL')
    .run(Date.now(), grund, JSON.stringify(antworten), JSON.stringify(bewertung), t.verlassen, t.id)
  kiPlanen(test.id)
}

/** Sprache eines Vokabeltests für die bereits akzeptierten Alternativen (10.10.2026) – leer bei anderen Testarten */
const vokabelSprache = (test: Test): string => ((test.einstellungen.art ?? 'Vokabeltest') === 'Vokabeltest' ? test.einstellungen.zielsprache || '' : '')

/** Antworten nur für bekannte Felder, als kurze Texte */
function bereinigeAntworten(f: OnlineFassung, roh: unknown): Antworten {
  const felder = new Set(f.einheiten.flatMap((e) => e.felder).concat(f.aufgaben.flatMap((a) => a.eintraege.flatMap((x) => x.felder.map((y) => y.id)))))
  const out: Antworten = {}
  if (!roh || typeof roh !== 'object') return out
  for (const [k, v] of Object.entries(roh as Record<string, unknown>)) if (felder.has(k) && typeof v === 'string') out[k] = v.slice(0, 4000)
  return out
}

/** Neue Teilnahme: Fassung nach Zuteilung; vor dem Start wartet sie (beginn 0), danach volle Zeit ab jetzt */
function teilnahmeAnlegen(test: Test, schuelerId: string): TeilnahmeZeile {
  const n = (db().prepare('SELECT COUNT(*) AS n FROM teilnahmen WHERE test_id = ?').get(test.id) as { n: number }).n
  const z = test.einstellungen.zuteilung
  const variante =
    typeof z === 'number'
      ? Math.min(test.fassungen.length - 1, Math.max(0, z))
      : z === 'zufall'
        ? randomBytes(1)[0] % test.fassungen.length
        : n % test.fassungen.length
  const id = neueId()
  const jetzt = test.status === 'offen' ? Date.now() : 0
  db()
    .prepare('INSERT INTO teilnahmen (id, test_id, schueler_id, variante, geheim, beginn, ende) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, test.id, schuelerId, variante, randomBytes(18).toString('base64url'), jetzt, jetzt ? jetzt + test.einstellungen.zeitMin * 60_000 : 0)
  return teilnahme(id)!
}

function abgelaufeneAbschliessen(test: Test): void {
  for (const t of teilnahmenVon(test.id, true))
    if (!t.abgabe && t.beginn > 0 && Date.now() > t.ende + NACHFRIST_MS) abschliessen(t, test, json_(t.antworten, {}), 'zeit')
}

/**
 * Ergebnisse (mit Lösungen) sichtbar: von der Lehrkraft freigegeben oder der Test ist beendet (22.10.2026,
 * KI-Sicherheitsprüfung). Früher reichte „alle, die begonnen haben, haben abgegeben" – wer noch nicht begonnen hatte,
 * konnte die Lösungen dann von anderen bekommen und noch mitschreiben.
 */
export function ergebnisFreiNach(test: Pick<Test, 'status' | 'einstellungen'>): boolean {
  return Boolean(test.einstellungen.ergebnisFrei) || test.status === 'beendet'
}
const ergebnisFrei = (test: Test): boolean => ergebnisFreiNach(test)

// ---------------------------------------------------------------- Auswertung

const noteFuer = (test: Test, punkte: number, max: number): number => gradeForPoints(punkte, max, test.einstellungen.schwellen).grade

/** Für die Historie: Gäste über ihren Namen, sonst über den Benutzernamen */
const schluesselVon = (n: NutzerInfo | undefined): string => (n?.quelle === 'gast' ? `gast:${n.name.toLowerCase()}` : (n?.benutzer ?? ''))

/** Übersicht einer Teilnahme für die Lehrkraft */
function ueberblick(test: Test, t: TeilnahmeZeile, namen: Map<string, NutzerInfo>) {
  const b = json_(t.bewertung, {} as Bewertung)
  const max = test.fassungen[t.variante]?.fassung.punkte ?? 0
  const punkte = summe(b)
  const n = namen.get(t.schueler_id)
  return {
    id: t.id,
    name: n?.name ?? '',
    benutzer: n?.quelle === 'gast' ? '' : (n?.benutzer ?? ''),
    schluessel: schluesselVon(n),
    gast: n?.quelle === 'gast',
    variante: test.fassungen[t.variante]?.label ?? '',
    /*
     * Keine Bearbeitungsdauer je Person (23.10.2026, Nachprüfung des Schulträgers, LfD-Eckpunkte): Beginn, Ende und
     * Abgabe nur auf den Tag genau (0 = wartet, null = nicht abgegeben bleiben erhalten). Start und Ende des Tests als
     * Ganzes (beaufsichtigte Prüfung) stehen weiter in den Einstellungen; die Aufsichtsvermerke behalten ihre Uhrzeit.
     */
    beginn: tagesBeginn(t.beginn),
    ende: tagesBeginn(t.ende),
    abgabe: t.abgabe ? tagesBeginn(t.abgabe) : null,
    grund: t.grund,
    verlassen: Boolean(t.verlassen),
    vorfaelle: vorfaelleVon(t),
    punkte,
    max,
    offen: offeneEinheiten(b),
    zuEntscheiden: zuEntscheiden(b),
    // Vorläufig bis Bestätigung (22.10.2026): unbestätigte KI-Urteile und Antworten mit Anweisungen an die KI
    kiUnbestaetigt: kiUnbestaetigt(b),
    kiVerdacht: Object.values(b).filter((x) => x.kiVerdacht).length,
    note: t.abgabe ? noteFuer(test, punkte, max) : null
  }
}

type Fall = KiFall & { teilnahme: string; einheit: string; feld: string; art: 'ki' | 'wort' }

const PAKET_MAX = 40

/**
 * Pakete für die KI (22.10.2026, KI-Sicherheitsprüfung, „je Kind eine Anfrage"): nie Antworten verschiedener
 * Teilnahmen in einem Paket; höchstens 40 Antworten, die Felder einer Einheit bleiben zusammen (sonst fehlt beim
 * Einarbeiten ein Urteil). Kennungen je Paket neu ab A1.
 */
export function kiPakete<T extends KiFall & { teilnahme: string; einheit: string }>(faelle: T[], max = PAKET_MAX): T[][] {
  const jeKind = new Map<string, Map<string, T[]>>()
  for (const f of faelle) {
    const k = jeKind.get(f.teilnahme) ?? new Map<string, T[]>()
    jeKind.set(f.teilnahme, k)
    k.set(f.einheit, [...(k.get(f.einheit) ?? []), f])
  }
  const pakete: T[][] = []
  for (const einheiten of jeKind.values()) {
    let paket: T[] = []
    for (const fs of einheiten.values()) {
      if (paket.length && paket.length + fs.length > max) {
        pakete.push(paket)
        paket = []
      }
      paket.push(...fs)
    }
    if (paket.length) pakete.push(paket)
  }
  return pakete.map((p) => p.map((f, i) => ({ ...f, id: `A${i + 1}` })))
}

/**
 * KI-Auswertung – im Namen der LEHRKRAFT (ihr Schlüssel bzw. Abo), über den Namensschutz des
 * Servers. Seit 22.10.2026 eine Anfrage je Kind (Teilnahme) und Fassung, alle seine Aufgaben gesammelt. Geprüft werden
 *  - offene Antworten (Status „ki"): richtig / falsch / Lehrkraft entscheidet
 *  - automatisch falsche Wort-Antworten (einmal): kleiner Fehler oder im Zusammenhang sinnvoll? →
 *    Lehrkraft entscheidet, sonst bleibt es falsch
 * Urteile der Lehrkraft werden nie überschrieben.
 */
async function kiAuswerten(
  test: Test,
  lehrkraft: NutzerInfo,
  aufruf: Aufruf,
  /** Nach Abgaben der Lernenden (Budget/Schlange); false, wenn die Lehrkraft „Jetzt auswerten" drückt (22.10.2026) */
  vonLernenden = true
): Promise<{ anfragen: number; bewertet: number }> {
  const alle = teilnahmenVon(test.id, true).filter((t) => t.abgabe)
  const teilnehmerNamen = alle.map((t) => nutzerNachId(t.schueler_id)?.name ?? '').filter(Boolean)
  let anfragen = 0
  let bewertet = 0
  for (let v = 0; v < test.fassungen.length; v++) {
    const { fassung } = test.fassungen[v]
    const teil = alle.filter((t) => t.variante === v)
    const faelleDerFassung: Fall[] = []
    for (const aufgabe of fassung.aufgaben) {
      const einheiten = fassung.einheiten.filter((e) => e.aufgabe === aufgabe.id)
      const faelle: Fall[] = []
      /** Automatisch falsche Einheiten ohne prüfbares Wort: nur als geprüft vermerken */
      const ohneFall = new Map<string, string[]>()
      let nr = 0
      for (const t of teil) {
        const b = json_(t.bewertung, {} as Bewertung)
        const antworten = json_(t.antworten, {} as Antworten)
        for (const e of einheiten) {
          const be = b[e.id]
          if (!be || be.quelle === 'lehrkraft') continue
          if (be.status === 'ki') {
            for (const feld of e.felder) {
              // Teilpunkte (27.10.2026): eigene Lösung je Einheit, sonst die des Feldes
              const l = fassung.loesungen[e.loesung ?? feld]
              if (!l || (l.art !== 'ki' && l.art !== 'menge')) continue
              faelle.push({
                id: `A${++nr}`,
                frage: l.frage,
                erwartung: l.art === 'ki' ? l.erwartung : `eines dieser Wörter oder ein anderes passendes: ${l.werte.join(', ')}`,
                antwort: antworten[feld] ?? '',
                teilnahme: t.id,
                einheit: e.id,
                feld,
                art: 'ki'
              })
            }
          } else if (be.status === 'falsch' && be.quelle === 'auto' && !be.kiGeprueft) {
            // Nur Einheiten, bei denen ausschließlich Wörter abweichen (eine falsche Auswahl bleibt falsch)
            const falscheWoerter: string[] = []
            let andererFehler = false
            for (const feld of e.felder) {
              const l = fassung.loesungen[e.loesung ?? feld]
              if (!l) continue
              const a = antworten[feld] ?? ''
              if (l.art === 'genau') {
                const vgl = vergleiche(a, l.werte, l.artikelFrei)
                if (vgl === 'leer') andererFehler = true
                else if (vgl !== 'richtig') falscheWoerter.push(feld)
              } else if (l.art === 'auswahl' && a !== l.wert) andererFehler = true
            }
            if (andererFehler || !falscheWoerter.length) {
              ohneFall.set(t.id, [...(ohneFall.get(t.id) ?? []), e.id])
              continue
            }
            for (const feld of falscheWoerter) {
              const l = fassung.loesungen[feld] as { art: 'genau'; werte: string[] }
              faelle.push({
                id: `A${++nr}`,
                frage: kontextVon(fassung, feld),
                erwartung: l.werte.join(' / '),
                antwort: antworten[feld] ?? '',
                wortloesung: true,
                teilnahme: t.id,
                einheit: e.id,
                feld,
                art: 'wort'
              })
            }
          }
        }
      }
      // Nichts zu fragen – nur vermerken, damit es nicht jedes Mal neu durchsucht wird
      for (const [tid, eids] of ohneFall) {
        const t = teilnahme(tid)
        if (!t) continue
        const b = json_(t.bewertung, {} as Bewertung)
        for (const eid of eids) if (b[eid] && b[eid].quelle === 'auto') b[eid] = { ...b[eid], kiGeprueft: true }
        db().prepare('UPDATE teilnahmen SET bewertung = ? WHERE id = ?').run(JSON.stringify(b), tid)
      }
      faelleDerFassung.push(...faelle)
    }
    // Je Kind ein Paket (höchstens 40 Antworten, 22.10.2026)
    for (const paket of kiPakete(faelleDerFassung)) {
      /*
       * Namen der Teilnehmenden (auch Gäste mit nur einem Vornamen) werden vor der KI ersetzt (08.10.2026) – auch einzeln
       * und auch, wenn sie zugleich Wörter sind; ob in einer Antwort die Person oder das Wort gemeint ist („rose" als
       * Vokabel), entscheidet der Server lokal (personOderWort.ts) mit Frage und Erwartung als Material.
       */
      const material = paket.map((f) => `${f.frage}\n${f.erwartung}`).join('\n')
      const antwort = await mitNamensliste({ namen: teilnehmerNamen, sprache: test.einstellungen.zielsprache || test.einstellungen.fach, material }, () =>
        imNutzer(alsNutzer(lehrkraft), () =>
          aufruf('ai:structured', [
            {
              ...kiAnfrage(
                test.einstellungen.zielsprache,
                test.einstellungen.niveau,
                paket,
                test.einstellungen.art === 'Vokabeltest' || !test.einstellungen.art ? undefined : { art: test.einstellungen.art, fach: test.einstellungen.fach }
              ),
              vonLernenden
            }
          ])
        )
      )
      anfragen++
      bewertet += einarbeiten(fassung, paket, urteileAus(antwort, paket))
    }
  }
  protokolliereServer('onlinetest', `KI-Auswertung: ${anfragen} Anfrage(n), ${bewertet} Antworten bewertet`, lehrkraft.id)
  return { anfragen, bewertet }
}

/**
 * KI-Prüfung in der Vorschau (02.11.2026, Wunsch der Lehrkraft): Die Lehrkraft macht einen Test vor dem Anlegen selbst
 * und lässt ihre Antworten prüfen – dieselben Fälle und dieselbe Anfrage wie nach einer echten Abgabe (`kiAuswerten`),
 * im Namen der Lehrkraft, aber ohne Teilnahme, ohne Speichern, ohne Verlauf. Höchstens ein Paket (40 Antworten).
 */
export function vorschauFaelle(fassung: OnlineFassung, antworten: Antworten, b: Bewertung): Fall[] {
  const faelle: Fall[] = []
  let nr = 0
  for (const e of fassung.einheiten) {
    const be = b[e.id]
    if (!be) continue
    if (be.status === 'ki') {
      for (const feld of e.felder) {
        const l = fassung.loesungen[e.loesung ?? feld]
        if (!l || (l.art !== 'ki' && l.art !== 'menge')) continue
        faelle.push({
          id: `A${++nr}`,
          frage: l.frage,
          erwartung: l.art === 'ki' ? l.erwartung : `eines dieser Wörter oder ein anderes passendes: ${l.werte.join(', ')}`,
          antwort: antworten[feld] ?? '',
          teilnahme: 'vorschau',
          einheit: e.id,
          feld,
          art: 'ki'
        })
      }
    } else if (be.status === 'falsch') {
      const falsche: string[] = []
      let anderer = false
      for (const feld of e.felder) {
        const l = fassung.loesungen[e.loesung ?? feld]
        if (!l) continue
        const a = antworten[feld] ?? ''
        if (l.art === 'genau') {
          const vgl = vergleiche(a, l.werte, l.artikelFrei)
          if (vgl === 'leer') anderer = true
          else if (vgl !== 'richtig') falsche.push(feld)
        } else if (l.art === 'auswahl' && a !== l.wert) anderer = true
      }
      if (anderer) continue
      for (const feld of falsche) {
        const l = fassung.loesungen[feld] as { art: 'genau'; werte: string[] }
        faelle.push({
          id: `A${++nr}`,
          frage: kontextVon(fassung, feld),
          erwartung: l.werte.join(' / '),
          antwort: antworten[feld] ?? '',
          wortloesung: true,
          teilnahme: 'vorschau',
          einheit: e.id,
          feld,
          art: 'wort'
        })
      }
    }
  }
  return faelle.slice(0, PAKET_MAX)
}

/** Urteile in eine Bewertung übernehmen – dieselben Regeln wie `einarbeiten`, nur im Speicher */
export function vorschauEinarbeiten(fassung: OnlineFassung, b: Bewertung, faelle: Fall[], urteile: Map<string, KiUrteil>): Bewertung {
  const aus: Bewertung = { ...b }
  const jeEinheit = new Map<string, Fall[]>()
  for (const f of faelle) jeEinheit.set(f.einheit, [...(jeEinheit.get(f.einheit) ?? []), f])
  for (const [eid, efs] of jeEinheit) {
    const us = efs.map((f) => urteile.get(f.id))
    if (us.some((u) => !u)) continue
    const e = fassung.einheiten.find((x) => x.id === eid)
    if (!e) continue
    const hinweis = us
      .map((u) => u!.begruendung)
      .filter(Boolean)
      .join(' ')
    const pruefen = us.some((u) => u!.urteil === 'kleinerFehler') ? 'kleinerFehler' : 'sinnvoll'
    const abw = us.find((u) => u!.urteil === 'kleinerFehler' || u!.urteil === 'vertretbar')
    const fehler = { ...(abw?.fehlerGruppe ? { fehlerGruppe: abw.fehlerGruppe } : {}), ...(abw?.fehlerArt ? { fehlerArt: abw.fehlerArt } : {}) }
    if (efs[0].art === 'wort')
      aus[eid] = us.some((u) => u!.urteil === 'falsch')
        ? { ...aus[eid], kiGeprueft: true, ...(hinweis ? { hinweis: [aus[eid]?.hinweis, `KI: ${hinweis}`].filter(Boolean).join('; ') } : {}) }
        : { status: 'falsch', punkte: 0, quelle: 'ki', pruefen, kiGeprueft: true, hinweis, ...fehler }
    else if (us.every((u) => u!.urteil === 'richtig')) aus[eid] = { status: 'richtig', punkte: e.punkte, quelle: 'ki', hinweis, unbestaetigt: true }
    else if (us.some((u) => u!.urteil === 'falsch')) aus[eid] = { status: 'falsch', punkte: 0, quelle: 'ki', hinweis, unbestaetigt: true }
    else aus[eid] = { status: 'falsch', punkte: 0, quelle: 'ki', pruefen, hinweis, ...fehler }
  }
  return aus
}

/** Ein Urteil, wie es in den Verlauf der Bewertung kommt (23.10.2026): ohne Antworttext, nur Ergebnis und Begründung */
function spurUrteil(x: Bewertung[string]): { status: string; punkte: number; pruefen?: string; hinweis?: string; knapp?: true; frage?: true } {
  return {
    status: x.status,
    punkte: x.punkte,
    ...(x.pruefen ? { pruefen: x.pruefen } : {}),
    ...(x.hinweis ? { hinweis: x.hinweis.slice(0, 300) } : {}),
    ...(x.knapp ? { knapp: true as const } : {}),
    ...(x.frage ? { frage: true as const } : {})
  }
}

/** Urteile je Teilnahme und Einheit einarbeiten – frisch gelesen, Urteile der Lehrkraft bleiben */
function einarbeiten(fassung: OnlineFassung, paket: Fall[], urteile: Map<string, KiUrteil>): number {
  let bewertet = 0
  const jeTeilnahme = new Map<string, Fall[]>()
  for (const f of paket) jeTeilnahme.set(f.teilnahme, [...(jeTeilnahme.get(f.teilnahme) ?? []), f])
  for (const [tid, fs] of jeTeilnahme) {
    const t = teilnahme(tid)
    if (!t) continue
    const b = json_(t.bewertung, {} as Bewertung)
    const vorschlaege: Record<string, ReturnType<typeof spurUrteil>> = {}
    const jeEinheit = new Map<string, Fall[]>()
    for (const f of fs) jeEinheit.set(f.einheit, [...(jeEinheit.get(f.einheit) ?? []), f])
    for (const [eid, efs] of jeEinheit) {
      if (b[eid]?.quelle === 'lehrkraft') continue
      const us = efs.map((f) => urteile.get(f.id))
      if (us.some((u) => !u)) continue
      const e = fassung.einheiten.find((x) => x.id === eid)!
      const hinweis = us
        .map((u) => u!.begruendung)
        .filter(Boolean)
        .join(' ')
      const pruefen = us.some((u) => u!.urteil === 'kleinerFehler') ? 'kleinerFehler' : 'sinnvoll'
      // Fehlerart zum Bündeln (06.10.2026): die der ersten abweichenden Antwort
      const abw = us.find((u) => u!.urteil === 'kleinerFehler' || u!.urteil === 'vertretbar')
      const fehler = { ...(abw?.fehlerGruppe ? { fehlerGruppe: abw.fehlerGruppe } : {}), ...(abw?.fehlerArt ? { fehlerArt: abw.fehlerArt } : {}) }
      // Anweisungen an die KI in der Antwort? Nur Hinweis für die Lehrkraft (22.10.2026, KI-Sicherheitsprüfung)
      const verdacht = efs.some((f) => injektionsVerdacht(f.antwort)) ? { kiVerdacht: true } : {}
      if (efs[0].art === 'wort') {
        // Bleibt falsch – außer die Lehrkraft akzeptiert
        b[eid] = us.some((u) => u!.urteil === 'falsch')
          ? { ...b[eid], kiGeprueft: true, ...verdacht, ...(hinweis ? { hinweis: [b[eid]?.hinweis, `KI: ${hinweis}`].filter(Boolean).join('; ') } : {}) }
          : { status: 'falsch', punkte: 0, quelle: 'ki', pruefen, kiGeprueft: true, hinweis, ...fehler, ...verdacht }
      }
      // Freie Antworten: das Urteil der KI ist vorläufig, bis die Lehrkraft es bestätigt (22.10.2026)
      else if (us.every((u) => u!.urteil === 'richtig')) b[eid] = { status: 'richtig', punkte: e.punkte, quelle: 'ki', hinweis, unbestaetigt: true, ...verdacht }
      else if (us.some((u) => u!.urteil === 'falsch')) b[eid] = { status: 'falsch', punkte: 0, quelle: 'ki', hinweis, unbestaetigt: true, ...verdacht }
      else b[eid] = { status: 'falsch', punkte: 0, quelle: 'ki', pruefen, hinweis, ...fehler, ...verdacht }
      if (b[eid].quelle === 'ki') vorschlaege[eid] = spurUrteil(b[eid])
      bewertet++
    }
    db().prepare('UPDATE teilnahmen SET bewertung = ? WHERE id = ?').run(JSON.stringify(b), tid)
    // Verlauf der Bewertung (23.10.2026, Prüfung des Schulträgers): was die KI vorgeschlagen hat, je Teilnahme ein Eintrag
    if (Object.keys(vorschlaege).length)
      spurEintragen({
        art: 'onlinetest',
        bezugId: t.test_id,
        schuelerId: t.schueler_id,
        lehrkraftId: testNachId(t.test_id)?.lehrkraft_id ?? '',
        quelle: 'ki',
        kiVorschlag: { einheiten: vorschlaege }
      })
  }
  return bewertet
}

// ---------- Automatisch nach jeder Abgabe (gebündelt: 4 s Ruhe, je Test nacheinander)

const kiLaeufe = new Map<string, { laeuft: boolean; erneut: boolean; zeitgeber?: ReturnType<typeof setTimeout>; fehler?: string }>()
let kiAufruf: Aufruf | null = null

function kiPlanen(testId: string): void {
  if (!kiAufruf) return
  const s = kiLaeufe.get(testId) ?? { laeuft: false, erneut: false }
  kiLaeufe.set(testId, s)
  if (s.laeuft) {
    s.erneut = true
    return
  }
  if (s.zeitgeber) clearTimeout(s.zeitgeber)
  s.zeitgeber = setTimeout(() => void kiLauf(testId), 4000)
}

async function kiLauf(testId: string): Promise<void> {
  const s = kiLaeufe.get(testId)
  const test = testNachId(testId)
  const lehrkraft = test ? nutzerNachId(test.lehrkraft_id) : null
  if (!s || !test || !lehrkraft || !kiAufruf) return
  s.laeuft = true
  s.zeitgeber = undefined
  try {
    await kiAuswerten(test, lehrkraft, kiAufruf)
    s.fehler = undefined
  } catch (e) {
    s.fehler = e instanceof Error ? e.message : String(e)
    protokolliereServer('onlinetest', `KI-Auswertung fehlgeschlagen: ${fehlerKurz(e)}`, lehrkraft.id)
  } finally {
    s.laeuft = false
    if (s.erneut) {
      s.erneut = false
      kiPlanen(testId)
    }
  }
}

const kiStand = (testId: string): { laeuft: boolean; fehler: string | null } => {
  const s = kiLaeufe.get(testId)
  return { laeuft: Boolean(s && (s.laeuft || s.zeitgeber)), fehler: s?.fehler ?? null }
}

// ---------------------------------------------------------------- Handschrift

/**
 * Erkennung im Namen der Lehrkraft, die den Test angelegt und gestartet hat – mit IHREM KI-Zugang,
 * auch über ihr Abo (Wunsch der Lehrkraft, 02.10.2026). Gebündelt: Was aus EINER Teilnahme innerhalb von
 * 1,2 s ankommt, geht als eine Anfrage mit mehreren Bildern hinaus (höchstens 8 je Anfrage). Seit 22.10.2026
 * (KI-Sicherheitsprüfung) nie Schriftproben verschiedener Kinder in einer Anfrage.
 */
const BUENDEL_MS = 1200
const BUENDEL_MAX = 8
const warteschlangen = new Map<
  string,
  { proben: { png: string; kontext: string; ok: (e: Erkennung) => void; fehler: (e: unknown) => void }[]; zeit: ReturnType<typeof setTimeout> | null }
>()
/** Letzte Erkennung je Teilnahme und Feld (Bremse: höchstens eine je Sekunde, 22.10.2026) */
const letzteErkennung = new Map<string, number>()

function handschriftErkennen(test: Test, teilnahmeId: string, png: string, kontext: string): Promise<Erkennung> {
  return new Promise((ok, fehler) => {
    const w = warteschlangen.get(teilnahmeId) ?? { proben: [], zeit: null }
    warteschlangen.set(teilnahmeId, w)
    w.proben.push({ png, kontext, ok, fehler })
    if (w.proben.length >= BUENDEL_MAX) {
      if (w.zeit) clearTimeout(w.zeit)
      w.zeit = null
      void buendelSenden(test, teilnahmeId)
    } else if (!w.zeit) w.zeit = setTimeout(() => void buendelSenden(test, teilnahmeId), BUENDEL_MS)
  })
}

async function buendelSenden(test: Test, teilnahmeId: string): Promise<void> {
  const w = warteschlangen.get(teilnahmeId)
  if (!w) return
  w.zeit = null
  const proben = w.proben.splice(0, BUENDEL_MAX)
  if (w.proben.length && !w.zeit) w.zeit = setTimeout(() => void buendelSenden(test, teilnahmeId), 50)
  else if (!w.proben.length && !w.zeit) warteschlangen.delete(teilnahmeId)
  if (!proben.length) return
  try {
    const lehrkraft = nutzerNachId(test.lehrkraft_id)
    if (!lehrkraft || !kiAufruf) throw new Error('Keine Erkennung möglich.')
    const aufruf = kiAufruf
    const antwort = await imNutzer(alsNutzer(lehrkraft), () => aufruf('ai:structured', [erkennungsAnfrage(proben, test.einstellungen.zielsprache)]))
    const ergebnisse = erkennungenAus(antwort, proben.length)
    proben.forEach((p, i) => p.ok(ergebnisse[i]))
  } catch (e) {
    for (const p of proben) p.fehler(e)
  }
}

// ---------------------------------------------------------------- Gäste (ohne IServ)

/** „anna k", „Anna K." → „Anna K."; bis zu drei Buchstaben des Nachnamens (zwei Annas) */
export function gastName(roh: unknown): string | null {
  const s = String(roh ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
  const m = /^(\p{L}[\p{L}'-]{0,29}(?: \p{L}[\p{L}'-]{0,29})?) (\p{L}{1,3})\.?$/u.exec(s)
  if (!m) return null
  const gross = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1)
  return `${m[1].split(' ').map(gross).join(' ')} ${gross(m[2].toLowerCase())}.`
}

const MAX_GAESTE = 80

// ---------------------------------------------------------------- Routen: Lernende

async function koerperRoh(k: Anfrage): Promise<Record<string, unknown>> {
  // sendBeacon schickt text/plain – darum selbst lesen
  const t = await leseKoerper(k.req, 2 * 1024 * 1024)
  return t ? (JSON.parse(t) as Record<string, unknown>) : {}
}

/** Was die Lernenden nach der Freigabe sehen: eigene Antworten, Bewertung, Lösungen */
function ergebnisFuer(test: Test, t: TeilnahmeZeile) {
  const f = test.fassungen[t.variante].fassung
  const b = json_(t.bewertung, {} as Bewertung)
  const punkte = summe(b)
  const ki = kiStand(test.id)
  /*
   * Menschliche Aufsicht (23.10.2026, Prüfung des Schulträgers, Entscheidung der Lehrkraft): Solange ein KI-Urteil
   * unbestätigt ist oder sonst etwas offen/zu entscheiden ist, sehen die Lernenden KEINE Punkte, KEINE Note und kein
   * Richtig/Falsch – nur „Dein Ergebnis wird noch von deiner Lehrkraft geprüft." (vorher: vorläufige Note, 22.10.2026)
   */
  if (ergebnisVorlaeufig(b, ki.laeuft)) return { vorlaeufig: true as const, inPruefung: true as const }
  return {
    punkte,
    max: f.punkte,
    note: noteFuer(test, punkte, f.punkte),
    vorlaeufig: false as const,
    aufgaben: f.aufgaben,
    einheiten: f.einheiten,
    loesungen: f.loesungen,
    antworten: json_(t.antworten, {}),
    // Für die Lernenden ohne Begründungen der KI (die richten sich an die Lehrkraft)
    bewertung: Object.fromEntries(
      Object.entries(b).map(([k, x]) => [
        k,
        {
          status: x.status,
          punkte: x.punkte,
          ...(x.pruefen && x.quelle !== 'lehrkraft' ? { pruefen: x.pruefen } : {})
        }
      ])
    )
  }
}

export function schuelerRoute(aufruf?: Aufruf): (k: Anfrage) => Promise<boolean> {
  if (aufruf) kiAufruf = aufruf
  spitznamenZugriff('t', {
    lesen: (c, lk) => {
      const t = testNachCode(c)
      return t && t.lehrkraft_id === lk ? Boolean(t.einstellungen.spitznamen) : null
    },
    setzen: (c, lk, an) => {
      const t = testNachCode(c)
      if (!t || t.lehrkraft_id !== lk) return false
      einstellungenSetzen(t, { spitznamen: an })
      return true
    }
  })
  spitznamenPruefer('t', (c) => {
    const t = testNachCode(c)
    return Boolean(t && t.status !== 'beendet' && spitznamenAn(t.einstellungen.spitznamen))
  })
  return async (k) => {
    const { url, req, res, sitzung } = k
    if (!url.pathname.startsWith('/s/api/')) return false
    const was = url.pathname.slice('/s/api/'.length)
    const mitKopf = typeof req.headers['x-schulapps-token'] === 'string'

    // ---------- Beitritt mit Namen (ohne IServ): Gastkonto nur für diesen Test
    if (req.method === 'POST' && was === 'gast') {
      if (!mitKopf) return (json(res, 403, { fehler: 'Nur aus der App.' }), true)
      const k0 = await koerperRoh(k)
      const test = testNachCode(String(k0.code ?? ''))
      if (!test) return (json(res, 404, { fehler: 'Diesen Code kennen wir nicht – bitte genau prüfen.' }), true)
      if (test.status === 'beendet') return (json(res, 409, { fehler: 'Dieser Test ist beendet.' }), true)
      // Mit IServ nur per Spitzname und nur, wenn die Lehrkraft es zugelassen hat (03.12.2026, spitzname.ts)
      if (iservBereit()) {
        if (!spitznamenAn(test.einstellungen.spitznamen)) return (json(res, 403, { fehler: 'Bitte mit IServ anmelden.' }), true)
        const ts0 = teilnahmenVon(test.id)
        if (sitzung?.nutzer.quelle === 'gast' && ts0.some((t) => t.schueler_id === sitzung.nutzer.id))
          return (json(res, 200, { ok: true, name: sitzung.nutzer.name }), true)
        const namen0 = new Map(alleNutzer().map((n) => [n.id, n.name]))
        return spitznameBeitritt(k, k0.spitzname, {
          belegt: ts0.map((t) => namen0.get(t.schueler_id) ?? ''),
          max: MAX_GAESTE,
          bereich: 'onlinetest',
          eintragen: (gid) => void teilnahmeAnlegen(test, gid)
        })
      }
      if (test.einstellungen.gaeste === false)
        return (json(res, 403, { fehler: 'Diesen Test schreibst du mit deinem Schülerkonto – bitte anmelden.', anmelden: true }), true)
      const name = gastName(k0.name)
      if (!name) return (json(res, 400, { fehler: 'Bitte Vorname und Anfangsbuchstaben des Nachnamens eingeben, z. B. „Anna K.“' }), true)
      const ts = teilnahmenVon(test.id)
      const namen = new Map(alleNutzer().map((n) => [n.id, n]))
      // Schon in diesem Test (dasselbe Gerät, z. B. nach einem Neuladen)? Dann einfach weiter
      if (sitzung?.nutzer.quelle === 'gast' && ts.some((t) => t.schueler_id === sitzung.nutzer.id))
        return (json(res, 200, { ok: true, name: sitzung.nutzer.name }), true)
      if (ts.some((t) => namen.get(t.schueler_id)?.name.toLowerCase() === name.toLowerCase()))
        return (
          json(res, 409, {
            fehler: `„${name}“ schreibt diesen Test schon. Bitte einen zweiten Buchstaben des Nachnamens dazunehmen, z. B. „Anna Ko.“ statt „Anna K.“`
          }),
          true
        )
      if (ts.length >= MAX_GAESTE) return (json(res, 429, { fehler: 'Der Test ist voll.' }), true)
      if (!gastBremse(k.ip)) return (json(res, 429, { fehler: GAST_BREMSE_MELDUNG }), true) // 22.10.2026, KI-Sicherheitsprüfung M5
      const gast = nutzerAnlegen({ benutzer: `gast-${neueId().slice(0, 12)}`, name, rolle: 'schueler', quelle: 'gast' })
      registerVergessen()
      teilnahmeAnlegen(test, gast.id)
      const neu = sitzungAnlegen(gast.id, 'schueler')
      setzeSitzungsCookie(res, neu.cookie, SITZUNG_MS.schueler, Boolean((req.socket as { encrypted?: boolean }).encrypted))
      protokolliereServer('onlinetest', 'Beitritt mit Namen (ohne IServ)', gast.id)
      return (json(res, 200, { ok: true, name }), true)
    }

    // Vor dem Beitritt: Darf man mit Namen hinein oder nur mit Konto? (ohne Anmeldung abfragbar)
    if (req.method === 'GET' && was === 'zugang') {
      const test = testNachCode(String(url.searchParams.get('code') ?? ''))
      // Unbekannte Codes zählen für die Bremse je Adresse (23.10.2026, Prüfung des Schulträgers, codeBremse.ts)
      codeErgebnis(k.ip, String(url.searchParams.get('code') ?? ''), Boolean(test))
      // bekannt (09.10.2026): Unbekannter Code → die Seite meldet das, statt nach dem Namen zu fragen
      return (
        json(res, 200, {
          gaeste: !test || test.einstellungen.gaeste !== false,
          bekannt: Boolean(test),
          // Mit IServ: Gäste nur per Spitzname, wenn zugelassen (03.12.2026)
          iserv: iservBereit(),
          spitzname: Boolean(test && test.status !== 'beendet' && spitznamenAn(test.einstellungen.spitznamen))
        }),
        true
      )
    }

    if (!sitzung) return (json(res, 401, { fehler: 'Nicht angemeldet.' }), true)
    const ich = sitzung.nutzer
    const gast = ich.quelle === 'gast'

    if (req.method === 'GET' && was === 'ich') return (json(res, 200, { name: ich.name, benutzer: gast ? '' : ich.benutzer, rolle: ich.rolle, gast }), true)
    if (req.method === 'GET' && was === 'tests') {
      const meine = new Map(
        (db().prepare('SELECT test_id, abgabe FROM teilnahmen WHERE schueler_id = ?').all(ich.id) as { test_id: string; abgabe: number | null }[]).map((x) => [
          x.test_id,
          x.abgabe
        ])
      )
      // Offene Tests der eigenen Lerngruppen (Gäste: nur der eigene Test – und seit 08.10.2026 die Tests der Lerngruppen,
      // in die die Lehrkraft sie eingetragen hat)
      const tests = (db().prepare("SELECT * FROM onlinetests WHERE status != 'beendet'").all() as unknown as TestZeile[]).map(alsTest).filter((t) => {
        if (gast) return meine.has(t.id) || (!t.einstellungen.reihe && gastInLerngruppe(t.lerngruppe_id, ich))
        if (t.einstellungen.reihe) return false
        // Termin für Lernende ausgeblendet (10.10.2026): bis zum Start nicht in der Liste – mit Code geht es trotzdem
        if (t.status === 'wartend' && t.einstellungen.termin && t.einstellungen.terminVerborgen && !meine.has(t.id)) return false
        const g = t.lerngruppe_id ? lerngruppe(t.lerngruppe_id) : null
        return g && gehoertZu(g, ich)
      })
      return (
        json(res, 200, {
          tests: tests.map((t) => ({
            code: t.code,
            titel: t.titel,
            zeitMin: t.einstellungen.zeitMin,
            // Fach für den Fachordner im Regal (08.10.2026)
            fach: t.einstellungen.fach ?? '',
            // Freigabedatum für „Mein Lernraum" auf der Startseite (08.10.2026)
            erstellt: t.erstellt,
            abgegeben: Boolean(meine.get(t.id)),
            wartend: t.status === 'wartend',
            // Angekündigt (10.10.2026): nur Tag, Testart und Thema – nichts vom Inhalt; nur wenn nicht ausgeblendet
            ...(t.status === 'wartend' && terminSichtbar(t.einstellungen)
              ? { termin: t.einstellungen.termin, art: t.einstellungen.art ?? 'Vokabeltest', thema: t.einstellungen.thema ?? '' }
              : {})
          }))
        }),
        true
      )
    }
    if (req.method === 'GET' && was === 'ergebnisse') {
      // Frühere Ergebnisse (Schüler-Startseite, 02.10.2026) – nur mit Konto; Gäste gehören nur zu einem Test
      if (gast) return (json(res, 200, { ergebnisse: [] }), true)
      const zeilen = db()
        .prepare('SELECT * FROM teilnahmen WHERE schueler_id = ? AND abgabe IS NOT NULL ORDER BY abgabe DESC')
        .all(ich.id) as unknown as TeilnahmeZeile[]
      const ergebnisse = zeilen.flatMap((t) => {
        const test = testNachId(t.test_id)
        if (!test) return []
        const frei = ergebnisFrei(test)
        const e = frei ? ergebnisFuer(test, t) : null
        return [
          {
            id: t.id,
            code: test.code,
            titel: test.titel,
            datum: t.abgabe,
            frei,
            // In Prüfung (23.10.2026): keine Punkte und keine Note, bis die Lehrkraft alles bestätigt hat
            ...(e ? (e.vorlaeufig ? { vorlaeufig: true, inPruefung: true } : { punkte: e.punkte, max: e.max, note: e.note, vorlaeufig: false }) : {}),
            figur: test.einstellungen.figur ? figurPosen(test.id) : []
          }
        ]
      })
      return (json(res, 200, { ergebnisse }), true)
    }
    if (req.method === 'GET' && was.startsWith('figur/')) {
      // Figur des Tests (Maskottchen) – nur für Angemeldete, lange zwischenspeicherbar
      const [, code, pose] = was.split('/')
      const test = testNachCode(String(code ?? ''))
      const z = test
        ? (db()
            .prepare('SELECT png FROM onlinetest_figuren WHERE test_id = ? AND pose = ?')
            .get(test.id, String(pose ?? '')) as { png: Uint8Array } | undefined)
        : undefined
      if (!z) return (json(res, 404, { fehler: 'Keine Figur.' }), true)
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, max-age=86400' })
      return (res.end(Buffer.from(z.png)), true)
    }
    if (req.method === 'GET' && was === 'ergebnis') {
      const t = teilnahme(url.searchParams.get('id') ?? '')
      if (!t || t.schueler_id !== ich.id) return (json(res, 404, { fehler: 'Unbekannte Teilnahme.' }), true)
      const test = testNachId(t.test_id)!
      if (!t.abgabe) return (json(res, 200, { frei: false, abgegeben: false }), true)
      if (!ergebnisFrei(test)) {
        const ts = teilnahmenVon(test.id)
        return (json(res, 200, { frei: false, abgegeben: true, fertig: ts.filter((x) => x.abgabe).length, alle: ts.length }), true)
      }
      return (json(res, 200, { frei: true, abgegeben: true, ...ergebnisFuer(test, t) }), true)
    }
    // Wörterbuch im Test (27.11.2026): nur freigeschaltete, nur während der Test läuft, ohne ähnliche Wörter
    if (req.method === 'GET' && was === 'woerterbuch') {
      const t = teilnahme(String(url.searchParams.get('id') ?? ''))
      if (!t || t.schueler_id !== ich.id || t.geheim !== String(url.searchParams.get('geheim') ?? '')) return (json(res, 404, { fehler: 'Unbekannte Teilnahme.' }), true)
      const test = testNachId(t.test_id)!
      const wb = url.searchParams.get('wb')
      if (!istWoerterbuch(wb) || !test.einstellungen.woerterbuecher?.includes(wb)) return (json(res, 403, { fehler: 'Dieses Wörterbuch ist im Test nicht erlaubt.' }), true)
      if (t.abgabe || t.beginn === 0 || Date.now() > t.ende + NACHFRIST_MS) return (json(res, 409, { fehler: 'Der Test läuft nicht.' }), true)
      try {
        return (json(res, 200, nachschlagen(wb, String(url.searchParams.get('q') ?? ''), true)), true)
      } catch {
        return (json(res, 503, { fehler: 'Das Wörterbuch ist auf dem Server noch nicht eingerichtet.' }), true)
      }
    }

    if (req.method !== 'POST') return (json(res, 405, { fehler: 'Nicht erlaubt.' }), true)

    if (was === 'beitreten') {
      if (!mitKopf) return (json(res, 403, { fehler: 'Nur aus der App.' }), true)
      const k0 = await koerperRoh(k)
      const test = testNachCode(String(k0.code ?? ''))
      if (!test) return (json(res, 404, { fehler: 'Diesen Code kennen wir nicht – bitte genau prüfen.' }), true)
      if (test.lerngruppe_id && !gast) {
        const g = lerngruppe(test.lerngruppe_id)
        if (g && !gehoertZu(g, ich) && ich.rolle === 'schueler') return (json(res, 403, { fehler: 'Dieser Test ist für eine andere Lerngruppe.' }), true)
      }
      // Vorschaukonto (vorschau.ts): nur Tests der eigenen Klasse – nie fremde per Code
      if (ich.quelle === 'vorschau') {
        const g = test.lerngruppe_id ? lerngruppe(test.lerngruppe_id) : null
        if (!g || !gehoertZu(g, ich)) return (json(res, 403, { fehler: 'In der Vorschau nur Tests dieser Klasse.' }), true)
      }
      abgelaufeneAbschliessen(test)
      let t = db().prepare('SELECT * FROM teilnahmen WHERE test_id = ? AND schueler_id = ?').get(test.id, ich.id) as TeilnahmeZeile | undefined
      if (!t) {
        if (test.status === 'beendet') return (json(res, 409, { fehler: 'Dieser Test ist beendet.' }), true)
        // Gast eines anderen Tests: die Seite fragt neu nach dem Namen (SchuelerBereich, 03.10.2026) – außer er ist in die
        // Lerngruppe des Tests eingetragen (08.10.2026)
        if (gast && !gastInLerngruppe(test.lerngruppe_id, ich)) return (json(res, 403, { fehler: 'Dieser Name gehört zu einem anderen Test.' }), true)
        t = teilnahmeAnlegen(test, ich.id)
      } else if (!t.abgabe && t.beginn === 0 && test.status === 'offen') {
        // Gestartet, während dieses Gerät gewartet hat (Sicherheitsnetz zu „starten")
        const jetzt = Date.now()
        db()
          .prepare('UPDATE teilnahmen SET beginn = ?, ende = ? WHERE id = ? AND beginn = 0')
          .run(jetzt, jetzt + test.einstellungen.zeitMin * 60_000, t.id)
        t = teilnahme(t.id)!
      }
      const fassung = test.fassungen[t.variante].fassung
      const blattFassung = test.fassungen[t.variante].blatt
      const wartet = !t.abgabe && t.beginn === 0
      return (
        json(res, 200, {
          id: t.id,
          geheim: t.abgabe ? undefined : t.geheim,
          titel: test.titel,
          name: ich.name,
          hinweis: test.einstellungen.hinweis ?? '',
          variante: test.fassungen[t.variante].label,
          zeitMin: test.einstellungen.zeitMin,
          wartet,
          ende: t.ende,
          jetzt: Date.now(),
          abgegeben: Boolean(t.abgabe),
          figur: test.einstellungen.figur ? figurPosen(test.id) : [],
          handschrift: Boolean(test.einstellungen.handschrift),
          ...(test.einstellungen.woerterbuecher?.length && !t.abgabe && !wartet ? { woerterbuecher: test.einstellungen.woerterbuecher } : {}),
          // NUR die Schülerfassung – die Lösungen bleiben hier (bis zum Ergebnis)
          aufgaben: t.abgabe || wartet ? [] : fassung.aufgaben,
          ...(fassung.stil && !(t.abgabe || wartet) ? { stil: fassung.stil } : {}),
          // Als Blatt ansehen (02.11.2026): Druckfassung ohne Lösungen, erst wenn der Test läuft
          ...(blattFassung && !(t.abgabe || wartet) ? { blatt: blattFassung } : {}),
          antworten: t.abgabe || wartet ? {} : json_(t.antworten, {})
        }),
        true
      )
    }

    if (was === 'handschrift') {
      // Handschrift erkennen, sobald die Lernenden kurz absetzen – Tinte bleibt als Beleg gespeichert
      if (!mitKopf) return (json(res, 403, { fehler: 'Nur aus der App.' }), true)
      const k0 = await koerperRoh(k)
      const t = teilnahme(String(k0.id ?? ''))
      if (!t || t.schueler_id !== ich.id || t.geheim !== String(k0.geheim ?? '')) return (json(res, 404, { fehler: 'Unbekannte Teilnahme.' }), true)
      const test = testNachId(t.test_id)!
      if (!test.einstellungen.handschrift) return (json(res, 403, { fehler: 'Handschrift ist in diesem Test nicht vorgesehen.' }), true)
      if (t.abgabe || t.beginn === 0 || Date.now() > t.ende + NACHFRIST_MS) return (json(res, 409, { fehler: 'Der Test läuft nicht.' }), true)
      const fassung = test.fassungen[t.variante].fassung
      const feld = String(k0.feld ?? '')
      const segment = String(k0.segment ?? '')
        .replace(/[^a-z0-9-]/gi, '')
        .slice(0, 40)
      const f = felderVon(fassung).get(feld)
      if (!f || (f.feld.art !== 'text' && f.feld.art !== 'langtext') || !segment) return (json(res, 400, { fehler: 'Unbekanntes Feld.' }), true)
      const png = pngAus(k0.png)
      if (!png || png.length > 600 * 1024) return (json(res, 400, { fehler: 'Das Schriftbild fehlt oder ist zu groß.' }), true)
      /*
       * Gezählt werden Aufrufe je Teilnahme und Feld, nicht gespeicherte Schriftbilder – INSERT OR REPLACE mit demselben
       * Segment hätte sonst endlos neue Erkennungen erlaubt (22.10.2026, KI-Sicherheitsprüfung). Dazu eine Bremse je Feld.
       */
      const zaehler = db()
        .prepare('SELECT COALESCE(SUM(anzahl), 0) AS gesamt, COALESCE(SUM(CASE WHEN feld = ? THEN anzahl END), 0) AS feld FROM onlinetest_erkennungen WHERE teilnahme_id = ?')
        .get(feld, t.id) as { gesamt: number; feld: number }
      const schluessel = `${t.id}|${feld}`
      const jetzt = Date.now()
      const grenze = handschriftGrenze({ feld: zaehler.feld, teilnahme: zaehler.gesamt, lang: f.feld.art === 'langtext', letzte: letzteErkennung.get(schluessel), jetzt })
      if (grenze) return (json(res, grenze.status, { fehler: grenze.fehler }), true)
      letzteErkennung.set(schluessel, jetzt)
      db()
        .prepare('INSERT INTO onlinetest_erkennungen (teilnahme_id, feld, anzahl) VALUES (?, ?, 1) ON CONFLICT (teilnahme_id, feld) DO UPDATE SET anzahl = anzahl + 1')
        .run(t.id, feld)
      try {
        const e = await handschriftErkennen(test, t.id, `data:image/png;base64,${png.toString('base64')}`, kontextVon(fassung, feld))
        db()
          .prepare('INSERT OR REPLACE INTO onlinetest_tinte (teilnahme_id, feld, segment, png, text, unsicher, erstellt) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(t.id, feld, segment, png, e.text, e.unsicher ? 1 : 0, Date.now())
        return (json(res, 200, e), true)
      } catch (e) {
        // Tinte trotzdem aufbewahren – die Lehrkraft kann sie lesen
        db()
          .prepare('INSERT OR REPLACE INTO onlinetest_tinte (teilnahme_id, feld, segment, png, text, unsicher, erstellt) VALUES (?, ?, ?, ?, ?, 1, ?)')
          .run(t.id, feld, segment, png, '', Date.now())
        // Lernende sehen eine feste Meldung, Details nur im Protokoll – ohne Antworttext (22.10.2026, KI-Sicherheitsprüfung)
        protokolliereServer('onlinetest', `Handschrift-Erkennung fehlgeschlagen: ${fehlerKurz(e)}`, test.lehrkraft_id)
        return (json(res, 503, { fehler: kiGrenzeMeldung(e) ?? LERNENDEN_FEHLER }), true)
      }
    }

    /*
     * Vorfall melden (Aufsicht, 06.10.2026). Auch per sendBeacon (Seite wird gerade unsichtbar) – geschützt durch das
     * Geheimnis der Teilnahme. `verlassen` alter Seiten (vor 0.4.63 noch im Browser) landet ebenfalls hier: Verlassen
     * gibt nicht mehr ab.
     */
    if (was === 'vorfall') {
      const k0 = await koerperRoh(k)
      const t = teilnahme(String(k0.id ?? ''))
      if (!t || t.schueler_id !== ich.id || t.geheim !== String(k0.geheim ?? '')) return (json(res, 404, { fehler: 'Unbekannte Teilnahme.' }), true)
      if (t.abgabe || t.beginn === 0) return (json(res, 200, { ok: true }), true)
      const jetzt = Date.now()
      const roh = (Array.isArray(k0.vorfaelle) ? k0.vorfaelle : [k0]) as Record<string, unknown>[]
      const liste = vorfaelleVon(t)
      let gueltig = 0
      for (const r of roh) {
        const v = vorfallAus(r, jetzt)
        if (!v) continue
        gueltig++
        // Ende eines Zeitraums: den offenen Vorfall derselben Art abschließen (sonst neu, rückdatiert um die Dauer)
        const offen = r.ende ? [...liste].reverse().find((x) => x.art === v.art && x.dauer === undefined) : undefined
        if (offen) offen.dauer = v.dauer ?? Math.max(1, Math.round((jetzt - offen.zeit) / 1000))
        else liste.push(r.ende && v.dauer ? { ...v, zeit: jetzt - v.dauer * 1000 } : v)
      }
      if (!gueltig) return (json(res, 400, { fehler: 'Unbekannter Vorfall.' }), true)
      liste.splice(0, Math.max(0, liste.length - MAX_VORFAELLE))
      db()
        .prepare('UPDATE teilnahmen SET vorfaelle = ?, verlassen = ? WHERE id = ? AND abgabe IS NULL')
        .run(JSON.stringify(liste), liste.some((x) => x.art !== 'einfuegen') ? 1 : 0, t.id)
      return (json(res, 200, { ok: true }), true)
    }

    if (was === 'verlassen') {
      // Alte Seiten: Verlassen nur noch protokollieren, nicht mehr abgeben
      const k0 = await koerperRoh(k)
      const t = teilnahme(String(k0.id ?? ''))
      if (!t || t.schueler_id !== ich.id || t.geheim !== String(k0.geheim ?? '')) return (json(res, 404, { fehler: 'Unbekannte Teilnahme.' }), true)
      if (!t.abgabe && t.beginn > 0) {
        const liste = [...vorfaelleVon(t), { art: 'verlassen' as const, zeit: Date.now() }].slice(-MAX_VORFAELLE)
        db().prepare('UPDATE teilnahmen SET vorfaelle = ?, verlassen = ? WHERE id = ? AND abgabe IS NULL').run(JSON.stringify(liste), 1, t.id)
      }
      return (json(res, 200, { ok: true }), true)
    }

    if (was === 'speichern' || was === 'abgeben') {
      // Abgeben geht auch per sendBeacon (keine Kopfzeile) – geschützt durch das Geheimnis der Teilnahme
      if (was === 'speichern' && !mitKopf) return (json(res, 403, { fehler: 'Nur aus der App.' }), true)
      const k0 = await koerperRoh(k)
      const t = teilnahme(String(k0.id ?? ''))
      if (!t || t.schueler_id !== ich.id || t.geheim !== String(k0.geheim ?? '')) return (json(res, 404, { fehler: 'Unbekannte Teilnahme.' }), true)
      const test = testNachId(t.test_id)!
      if (t.abgabe) return (json(res, 200, { abgegeben: true }), true)
      if (t.beginn === 0) return (json(res, 409, { fehler: 'Der Test ist noch nicht gestartet.' }), true)
      const antworten = bereinigeAntworten(test.fassungen[t.variante].fassung, k0.antworten)
      const zuSpaet = Date.now() > t.ende + NACHFRIST_MS
      if (was === 'speichern' && !zuSpaet) {
        db().prepare('UPDATE teilnahmen SET antworten = ? WHERE id = ? AND abgabe IS NULL').run(JSON.stringify(antworten), t.id)
        return (json(res, 200, { ok: true, ende: t.ende, jetzt: Date.now() }), true)
      }
      // Nach Ablauf zählen die zuletzt (rechtzeitig) gespeicherten Antworten
      const gueltig = zuSpaet ? json_(t.antworten, {}) : antworten
      const grund = zuSpaet ? 'zeit' : String(k0.grund ?? 'selbst') === 'zeit' ? 'zeit' : 'selbst'
      abschliessen(t, test, gueltig, grund)
      return (json(res, 200, { abgegeben: true }), true)
    }
    return (json(res, 404, { fehler: 'Unbekannt.' }), true)
  }
}

// ---------------------------------------------------------------- Routen: Lehrkraft

export function lehrkraftRoute(aufruf: Aufruf, adresse: string): (k: Anfrage) => Promise<boolean> {
  kiAufruf = aufruf
  return async (k) => {
    const { url, req, res, sitzung } = k
    const istTest = url.pathname.startsWith('/server/onlinetest')
    const istGruppe = url.pathname.startsWith('/server/lerngruppen')
    if (!istTest && !istGruppe) return false
    if (!sitzung) return (json(res, 401, { fehler: 'Nicht angemeldet.' }), true)
    const ich = sitzung.nutzer
    if (ich.rolle === 'schueler') return (json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true)
    const mitKopf = typeof req.headers['x-schulapps-token'] === 'string'
    if (req.method === 'POST' && !mitKopf) return (json(res, 403, { fehler: 'Nur aus der App.' }), true)
    const teile = url.pathname.split('/').filter(Boolean).slice(2)
    const link = (code: string): string => `${adresse.replace(/\/$/, '')}/s/t/${code}`

    // ---------- Lerngruppen
    if (istGruppe) {
      if (req.method === 'GET' && teile.length === 0) {
        const gruppen = lerngruppenVon(ich.id).map((g) => ({ ...g, anzahl: mitgliederVon(g).length }))
        // Klassen der Schülerkonten aus der Verwaltung („klasse:10b") stehen zur Auswahl wie IServ-Gruppen
        const klassen = new Map<string, { id: string; name: string }>()
        for (const n of alleNutzer())
          if (n.rolle === 'schueler') for (const g of n.gruppen) if (g.id.startsWith('klasse:')) klassen.set(g.id, { id: g.id, name: `Klasse ${g.name}` })
        return (
          json(res, 200, {
            gruppen,
            iservGruppen: [
              ...(nutzerNachId(ich.id)?.gruppen ?? []),
              ...[...klassen.values()].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))
            ]
          }),
          true
        )
      }
      if (req.method === 'GET' && teile.length === 1) {
        const g = lerngruppe(teile[0])
        if (!g || g.lehrkraft_id !== ich.id) return (json(res, 404, { fehler: 'Unbekannt.' }), true)
        return (json(res, 200, historie(g)), true)
      }
      if (req.method === 'POST' && teile[0] === 'anlegen') {
        const k0 = (await k.koerper()) as Record<string, unknown>
        const name = String(k0.name ?? '')
          .trim()
          .slice(0, 80)
        if (!name) return (json(res, 400, { fehler: 'Bitte einen Namen angeben.' }), true)
        const id = neueId()
        const mitglieder = Array.isArray(k0.mitglieder)
          ? (k0.mitglieder as unknown[]).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[a-z0-9._-]{2,64}$/.test(x))
          : []
        db()
          .prepare('INSERT INTO lerngruppen (id, lehrkraft_id, name, fach, iserv_gruppe, mitglieder, erstellt) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(
            id,
            ich.id,
            name,
            fachSchreibweise(String(k0.fach ?? '')).slice(0, 40),
            String(k0.iservGruppe ?? '').slice(0, 120),
            JSON.stringify(mitglieder),
            new Date().toISOString()
          )
        lerngruppenHaken.geaendert?.(ich.id)
        return (json(res, 200, { id }), true)
      }
      if (req.method === 'POST' && teile[0] === 'aendern') {
        const k0 = (await k.koerper()) as Record<string, unknown>
        const g = lerngruppe(String(k0.id ?? ''))
        if (!g || g.lehrkraft_id !== ich.id) return (json(res, 404, { fehler: 'Unbekannt.' }), true)
        const mitglieder = Array.isArray(k0.mitglieder)
          ? gaesteBehalten(
              g.mitglieder,
              (k0.mitglieder as unknown[]).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[a-z0-9._-]{2,64}$/.test(x))
            )
          : g.mitglieder
        db()
          .prepare('UPDATE lerngruppen SET name = ?, fach = ?, iserv_gruppe = ?, mitglieder = ? WHERE id = ?')
          .run(
            String(k0.name ?? g.name).slice(0, 80),
            fachSchreibweise(String(k0.fach ?? g.fach)).slice(0, 40),
            String(k0.iservGruppe ?? g.iserv_gruppe).slice(0, 120),
            JSON.stringify(mitglieder),
            g.id
          )
        lerngruppenHaken.geaendert?.(ich.id)
        return (json(res, 200, { ok: true }), true)
      }
      if (req.method === 'POST' && teile[0] === 'loeschen') {
        const k0 = (await k.koerper()) as Record<string, unknown>
        db()
          .prepare('DELETE FROM lerngruppen WHERE id = ? AND lehrkraft_id = ?')
          .run(String(k0.id ?? ''), ich.id)
        return (json(res, 200, { ok: true }), true)
      }
      return (json(res, 404, { fehler: 'Unbekannt.' }), true)
    }

    // ---------- Tests
    if (req.method === 'GET' && teile.length === 0) {
      const tests = (db().prepare('SELECT * FROM onlinetests WHERE lehrkraft_id = ? ORDER BY erstellt DESC').all(ich.id) as unknown as TestZeile[]).map(alsTest)
      return (
        json(res, 200, {
          tests: tests.map((t) => {
            abgelaufeneAbschliessen(t)
            const ts = teilnahmenVon(t.id)
            const bs = ts.map((x) => json_(x.bewertung, {} as Bewertung))
            return {
              id: t.id,
              titel: t.titel,
              art: t.einstellungen.art ?? 'Vokabeltest',
              thema: t.einstellungen.thema ?? '',
              zielsprache: t.einstellungen.zielsprache,
              code: t.code,
              link: link(t.code),
              status: t.status,
              erstellt: t.erstellt,
              lerngruppe: t.lerngruppe_id ? (lerngruppe(t.lerngruppe_id)?.name ?? '') : '',
              teilnehmer: ts.length,
              abgegeben: ts.filter((x) => x.abgabe).length,
              offen: bs.reduce((s, b) => s + offeneEinheiten(b), 0),
              zuEntscheiden: bs.reduce((s, b) => s + zuEntscheiden(b), 0),
              beendet: t.beendet ?? null,
              ausgeblendet: Boolean(t.einstellungen.ausgeblendet),
              // Termin (10.10.2026): die Lehrkraft sieht ihn immer, auch wenn er für Lernende ausgeblendet ist
              termin: t.einstellungen.termin ?? null,
              terminVerborgen: Boolean(t.einstellungen.terminVerborgen)
            }
          })
        }),
        true
      )
    }
    /*
     * Alte Tests ausblenden (06.10.2026): beendete Tests, die älter als N Monate sind (Ende bzw. Erstellung). Laufende und
     * wartende Tests bleiben immer sichtbar.
     */
    if (req.method === 'POST' && teile[0] === 'ausblenden-aelter') {
      const k0 = (await k.koerper()) as Record<string, unknown>
      const monate = [1, 3, 6, 12].includes(Number(k0.monate)) ? Number(k0.monate) : 0
      if (!monate) return (json(res, 400, { fehler: 'Bitte 1, 3, 6 oder 12 Monate wählen.' }), true)
      const grenze = new Date()
      grenze.setMonth(grenze.getMonth() - monate)
      let n = 0
      for (const t of (db().prepare("SELECT * FROM onlinetests WHERE lehrkraft_id = ? AND status = 'beendet'").all(ich.id) as unknown as TestZeile[]).map(
        alsTest
      )) {
        if (t.einstellungen.ausgeblendet) continue
        if (new Date(t.beendet ?? t.erstellt).getTime() >= grenze.getTime()) continue
        einstellungenSetzen(t, { ausgeblendet: true })
        n++
      }
      return (json(res, 200, { ausgeblendet: n }), true)
    }
    // KI-Prüfung der Vorschau (02.11.2026): Fassung samt Lösungen kommt von der Lehrkraft selbst – nichts wird gespeichert
    if (req.method === 'POST' && teile[0] === 'vorschau-ki') {
      const k0 = (await k.koerper()) as Record<string, unknown>
      try {
        const fassung = bereinigeFassung(k0.fassung)
        const antworten: Antworten = {}
        for (const [f, w] of Object.entries((k0.antworten ?? {}) as Record<string, unknown>)) if (typeof w === 'string') antworten[f.slice(0, 120)] = w.slice(0, 4000)
        const b = bewerte(fassung, antworten)
        const faelle = vorschauFaelle(fassung, antworten, b)
        if (!faelle.length) return (json(res, 200, { bewertung: b, gefragt: 0 }), true)
        const art = typeof k0.art === 'string' ? k0.art : 'Vokabeltest'
        const antwort = await imNutzer(alsNutzer(ich), () =>
          aufruf('ai:structured', [
            {
              ...kiAnfrage(
                String(k0.sprache ?? ''),
                String(k0.niveau ?? ''),
                faelle,
                art === 'Vokabeltest' ? undefined : { art, fach: String(k0.fach ?? '') }
              ),
              vonLernenden: false
            }
          ])
        )
        return (json(res, 200, { bewertung: vorschauEinarbeiten(fassung, b, faelle, urteileAus(antwort, faelle)), gefragt: faelle.length }), true)
      } catch (e) {
        return (json(res, 400, { fehler: e instanceof Error ? e.message : String(e) }), true)
      }
    }
    if (req.method === 'POST' && teile[0] === 'erstellen') {
      const k0 = (await k.koerper()) as Record<string, unknown>
      try {
        const t = testErstellen(ich, {
          titel: String(k0.titel ?? ''),
          ...(k0.blatt && typeof k0.blatt === 'object'
            ? { blatt: k0.blatt as { art: string; fach: string; fassungen: { label: string; fassung: OnlineFassung }[] } }
            : { test: k0.test as TestDocument }),
          lerngruppeId: typeof k0.lerngruppeId === 'string' && k0.lerngruppeId ? k0.lerngruppeId : undefined,
          zeitMin: Number(k0.zeitMin) || 20,
          zuteilung: k0.zuteilung === 'zufall' ? 'zufall' : typeof k0.zuteilung === 'number' ? k0.zuteilung : 'abwechselnd',
          hinweis: typeof k0.hinweis === 'string' ? k0.hinweis : undefined,
          thema: typeof k0.thema === 'string' ? k0.thema : undefined,
          figur: k0.figur && typeof k0.figur === 'object' ? (k0.figur as { winkend?: unknown; jubelnd?: unknown }) : undefined,
          handschrift: k0.handschrift !== false,
          gaeste: k0.gaeste !== false,
          spitznamen: k0.spitznamen === true,
          termin: typeof k0.termin === 'string' ? k0.termin : null,
          terminVerborgen: k0.terminVerborgen === true,
          blaetter: k0.blaetter
        })
        return (json(res, 200, { id: t.id, code: t.code, link: link(t.code) }), true)
      } catch (e) {
        return (json(res, 400, { fehler: e instanceof Error ? e.message : String(e) }), true)
      }
    }
    /*
     * Bereits akzeptierte Alternativen der Lehrkraft (10.10.2026): ansehen und entfernen – je Sprache, nur die eigenen.
     * GET ?sprache=en → { liste }, POST entfernen { sprache, wort, text }
     */
    if (teile[0] === 'alternativen') {
      const sprache = String((req.method === 'GET' ? url.searchParams.get('sprache') : '') ?? '')
      if (req.method === 'GET' && teile.length === 1) return (json(res, 200, { liste: listeSortiert(akzeptierteListe(ich.id, sprache)) }), true)
      if (req.method === 'POST' && teile[1] === 'entfernen') {
        const k0 = (await k.koerper()) as Record<string, unknown>
        const liste = alternativeEntfernen(ich.id, String(k0.sprache ?? ''), String(k0.wort ?? ''), String(k0.text ?? ''))
        return (json(res, 200, { liste: listeSortiert(liste) }), true)
      }
      return (json(res, 404, { fehler: 'Unbekannt.' }), true)
    }
    const test = teile[0] ? testNachId(teile[0]) : null
    if (!test || test.lehrkraft_id !== ich.id) return (json(res, 404, { fehler: 'Unbekannter Test.' }), true)
    abgelaufeneAbschliessen(test)
    const namen = new Map(alleNutzer().map((n) => [n.id, n]))

    if (req.method === 'GET' && teile.length === 1) {
      const ts = teilnahmenVon(test.id)
      const mitglieder = test.lerngruppe_id ? mitgliederVon(lerngruppe(test.lerngruppe_id)!) : []
      return (
        json(res, 200, {
          id: test.id,
          titel: test.titel,
          code: test.code,
          link: link(test.code),
          status: test.status,
          einstellungen: test.einstellungen,
          erstellt: test.erstellt,
          lerngruppe: test.lerngruppe_id ? lerngruppe(test.lerngruppe_id) : null,
          ohneIserv: !iservBereit(),
          ki: kiStand(test.id),
          ergebnisSichtbar: ergebnisFrei(test),
          // Wer aus der Lerngruppe noch nicht begonnen hat
          fehlend: mitglieder.filter((m) => !ts.some((t) => t.schueler_id === m.id)).map((m) => ({ name: m.name, benutzer: m.benutzer })),
          fassungen: test.fassungen.map((f) => ({
            label: f.label,
            punkte: f.fassung.punkte,
            aufgaben: f.fassung.aufgaben,
            einheiten: f.fassung.einheiten,
            loesungen: f.fassung.loesungen,
            original: f.original ?? null
          })),
          teilnahmen: ts.map((t) => ({
            ...ueberblick(test, t, namen),
            antworten: json_(t.antworten, {}),
            bewertung: json_(t.bewertung, {}),
            varianteNr: t.variante
          }))
        }),
        true
      )
    }
    // „Verlauf der Bewertung" einer Teilnahme (23.10.2026, Prüfung des Schulträgers): KI-Vorschläge und Entscheidungen
    if (req.method === 'GET' && teile[1] === 'spur') {
      const t = teilnahme(String(url.searchParams.get('teilnahme') ?? ''))
      if (!t || t.test_id !== test.id) return (json(res, 404, { fehler: 'Unbekannt.' }), true)
      const eintraege = spurVon({ lehrkraftId: ich.id, art: 'onlinetest', bezugId: test.id, schuelerId: t.schueler_id }).map(
        ({ schuelerId: _s, lehrkraftId: _l, bezugId: _b, ...rest }) => rest
      )
      return (json(res, 200, { eintraege }), true)
    }
    if (req.method !== 'POST') return (json(res, 405, { fehler: 'Nicht erlaubt.' }), true)
    const k0 = (await k.koerper()) as Record<string, unknown>
    if (teile[1] === 'status') {
      if (k0.status === 'starten') {
        // Gemeinsamer Start: alle Wartenden bekommen jetzt ihre Zeit
        if (test.status !== 'wartend') return (json(res, 409, { fehler: 'Der Test läuft schon.' }), true)
        const jetzt = Date.now()
        db().prepare("UPDATE onlinetests SET status = 'offen' WHERE id = ?").run(test.id)
        db()
          .prepare('UPDATE teilnahmen SET beginn = ?, ende = ? WHERE test_id = ? AND beginn = 0 AND abgabe IS NULL')
          .run(jetzt, jetzt + test.einstellungen.zeitMin * 60_000, test.id)
        einstellungenSetzen(test, { gestartet: jetzt })
        protokolliereServer('onlinetest', 'Onlinetest gestartet', ich.id)
        return (json(res, 200, { ok: true }), true)
      }
      if (k0.status === 'gaeste' || k0.status === 'nurKonto') {
        einstellungenSetzen(test, { gaeste: k0.status === 'gaeste' })
        return (json(res, 200, { ok: true }), true)
      }
      if (k0.status === 'freigeben' || k0.status === 'zurueckhalten') {
        einstellungenSetzen(test, { ergebnisFrei: k0.status === 'freigeben' })
        return (json(res, 200, { ok: true }), true)
      }
      // Ausblenden (06.10.2026): nur beendete Tests; Einblenden immer
      if (k0.status === 'ausblenden' || k0.status === 'einblenden') {
        if (k0.status === 'ausblenden' && test.status !== 'beendet') return (json(res, 409, { fehler: 'Nur beendete Tests lassen sich ausblenden.' }), true)
        einstellungenSetzen(test, { ausgeblendet: k0.status === 'ausblenden' })
        return (json(res, 200, { ok: true }), true)
      }
      const status: TestStatus = k0.status === 'beendet' ? 'beendet' : test.einstellungen.gestartet ? 'offen' : 'wartend'
      db()
        .prepare('UPDATE onlinetests SET status = ?, beendet = ? WHERE id = ?')
        .run(status, status === 'beendet' ? new Date().toISOString() : null, test.id)
      if (status === 'beendet') {
        for (const t of teilnahmenVon(test.id, true)) {
          if (t.abgabe) continue
          // Nie gestartet: Die Wartenden haben nichts geschrieben – ihre Teilnahme entfällt
          if (t.beginn === 0) db().prepare('DELETE FROM teilnahmen WHERE id = ?').run(t.id)
          // Laufende geben mit dem zuletzt gespeicherten Stand ab
          else abschliessen(t, test, json_(t.antworten, {}), 'lehrkraft')
        }
      }
      return (json(res, 200, { ok: true }), true)
    }
    if (teile[1] === 'abschliessen') {
      const t = teilnahme(String(k0.teilnahme ?? ''))
      if (!t || t.test_id !== test.id) return (json(res, 404, { fehler: 'Unbekannt.' }), true)
      if (t.beginn === 0) return (json(res, 409, { fehler: 'Der Test ist für diese Person noch nicht gestartet.' }), true)
      abschliessen(t, test, json_(t.antworten, {}), 'lehrkraft')
      return (json(res, 200, { ok: true }), true)
    }
    if (teile[1] === 'tinte') {
      const t = teilnahme(String(k0.teilnahme ?? ''))
      if (!t || t.test_id !== test.id) return (json(res, 404, { fehler: 'Unbekannt.' }), true)
      const zeilen = db()
        .prepare('SELECT feld, segment, png, text, unsicher, erstellt FROM onlinetest_tinte WHERE teilnahme_id = ? ORDER BY erstellt')
        .all(t.id) as {
        feld: string
        segment: string
        png: Uint8Array
        text: string
        unsicher: number
        erstellt: number
      }[]
      return (
        json(res, 200, {
          tinte: zeilen.map((z) => ({
            feld: z.feld,
            segment: z.segment,
            text: z.text,
            unsicher: Boolean(z.unsicher),
            bild: `data:image/png;base64,${Buffer.from(z.png).toString('base64')}`
          }))
        }),
        true
      )
    }
    if (teile[1] === 'entfernen') {
      // Eine Teilnahme entfernen (z. B. vertippter Name im Wartebildschirm)
      const t = teilnahme(String(k0.teilnahme ?? ''))
      if (!t || t.test_id !== test.id) return (json(res, 404, { fehler: 'Unbekannt.' }), true)
      db().prepare('DELETE FROM teilnahmen WHERE id = ?').run(t.id)
      spurLoeschen('onlinetest', test.id, t.schueler_id)
      return (json(res, 200, { ok: true }), true)
    }
    if (teile[1] === 'korrektur') {
      const t = teilnahme(String(k0.teilnahme ?? ''))
      if (!t || t.test_id !== test.id) return (json(res, 404, { fehler: 'Unbekannt.' }), true)
      const e = test.fassungen[t.variante].fassung.einheiten.find((x) => x.id === k0.einheit)
      if (!e) return (json(res, 404, { fehler: 'Unbekannte Aufgabe.' }), true)
      const b = json_(t.bewertung, {} as Bewertung)
      // Ganze Punkte zwischen 0 und dem Höchstwert der Einheit (Freitext); sonst richtig/falsch.
      // Korrekturzeichen aus der Blattansicht (03.10.2026): ✓, (✓) knapp richtig, ✗, ? zu allgemein
      const zeichen = ['richtig', 'knapp', 'falsch', 'frage'].includes(String(k0.zeichen)) ? String(k0.zeichen) : null
      const punkte =
        typeof k0.punkte === 'number'
          ? Math.max(0, Math.min(e.punkte, Math.round(k0.punkte)))
          : zeichen
            ? zeichen === 'richtig' || zeichen === 'knapp'
              ? e.punkte
              : 0
            : k0.richtig
              ? e.punkte
              : 0
      const alt = b[e.id]
      b[e.id] = {
        status: punkte > 0 ? 'richtig' : 'falsch',
        punkte,
        quelle: 'lehrkraft',
        ...(zeichen === 'knapp' ? { knapp: true } : {}),
        ...(zeichen === 'frage' ? { frage: true } : {}),
        ...(alt?.pruefen ? { pruefen: alt.pruefen } : {}),
        ...(alt?.fehlerGruppe ? { fehlerGruppe: alt.fehlerGruppe } : {}),
        ...(alt?.fehlerArt ? { fehlerArt: alt.fehlerArt } : {}),
        ...(alt?.schonAkzeptiert ? { schonAkzeptiert: alt.schonAkzeptiert } : {}),
        ...(alt?.alsAlternativeGemerkt ? { alsAlternativeGemerkt: true } : {}),
        ...(alt?.kiVerdacht ? { kiVerdacht: true } : {}),
        ...(typeof k0.hinweis === 'string' && k0.hinweis ? { hinweis: k0.hinweis.slice(0, 300) } : alt?.hinweis ? { hinweis: alt.hinweis } : {})
      }
      // Bereits akzeptierte Alternativen (10.10.2026): laut Lösung falsche Wort-Antwort akzeptiert → merken (ohne Person)
      b[e.id] = beimUrteil(ich.id, vokabelSprache(test), test.fassungen[t.variante].fassung, e, json_(t.antworten, {} as Antworten), alt, b[e.id])
      db().prepare('UPDATE teilnahmen SET bewertung = ? WHERE id = ?').run(JSON.stringify(b), t.id)
      // Verlauf der Bewertung (23.10.2026): Urteil der KI übernommen oder geändert – oder ohne KI selbst entschieden
      const vonKi = alt?.quelle === 'ki'
      const gleich = vonKi && alt.status === b[e.id].status && alt.punkte === b[e.id].punkte
      spurEintragen({
        art: 'onlinetest',
        bezugId: test.id,
        schuelerId: t.schueler_id,
        lehrkraftId: ich.id,
        quelle: vonKi ? (gleich ? 'bestaetigt' : 'geaendert') : 'lehrkraft',
        ...(vonKi ? { kiVorschlag: { einheiten: { [e.id]: spurUrteil(alt) } } } : {}),
        entscheidung: { einheiten: { [e.id]: spurUrteil(b[e.id]) } }
      })
      return (json(res, 200, { ok: true }), true)
    }
    /*
     * „Alle KI-Urteile bestätigen" (22.10.2026, KI-Sicherheitsprüfung, „vorläufig bis Bestätigung"): Urteile der KI über
     * freie Antworten bleiben, wie sie sind, gelten für die Lernenden aber erst danach als endgültig. Einzelne Urteile
     * ändert die Lehrkraft wie bisher über die Korrektur.
     */
    if (teile[1] === 'ki-bestaetigen') {
      let bestaetigt = 0
      for (const t of teilnahmenVon(test.id, true)) {
        const vorher = json_(t.bewertung, {} as Bewertung)
        const r = kiBestaetigen(vorher)
        if (!r.bestaetigt) continue
        bestaetigt += r.bestaetigt
        db().prepare('UPDATE teilnahmen SET bewertung = ? WHERE id = ?').run(JSON.stringify(r.bewertung), t.id)
        // Verlauf der Bewertung (23.10.2026): je Teilnahme, welche KI-Urteile unverändert bestätigt wurden
        const einheiten = Object.fromEntries(
          Object.entries(vorher)
            .filter(([, x]) => x.quelle === 'ki' && x.unbestaetigt)
            .map(([k, x]) => [k, spurUrteil(x)])
        )
        spurEintragen({
          art: 'onlinetest',
          bezugId: test.id,
          schuelerId: t.schueler_id,
          lehrkraftId: ich.id,
          quelle: 'bestaetigt',
          kiVorschlag: { einheiten },
          entscheidung: { einheiten, alle: true }
        })
      }
      if (bestaetigt) protokolliereServer('onlinetest', `KI-Urteile bestätigt: ${bestaetigt}`, ich.id)
      return (json(res, 200, { ok: true, bestaetigt }), true)
    }
    if (teile[1] === 'auswerten') {
      // Von Hand anstoßen (z. B. nach einem Fehler) – lange Anfrage: Lebenszeichen wie bei /api
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      const puls = setInterval(() => res.write(' '), PULS_MS)
      res.on('close', () => clearInterval(puls))
      const s = kiLaeufe.get(test.id) ?? { laeuft: false, erneut: false }
      kiLaeufe.set(test.id, s)
      try {
        if (s.laeuft) throw new Error('Die KI wertet gerade schon aus – gleich noch einmal neu laden.')
        if (s.zeitgeber) clearTimeout(s.zeitgeber)
        s.zeitgeber = undefined
        s.laeuft = true
        const lehrkraft = nutzerNachId(ich.id)!
        const r = await kiAuswerten(test, lehrkraft, aufruf, false)
        s.fehler = undefined
        res.end(JSON.stringify({ ok: true, ...r }))
      } catch (e) {
        s.fehler = e instanceof Error ? e.message : String(e)
        res.end(JSON.stringify({ ok: false, fehler: s.fehler }))
      } finally {
        s.laeuft = false
        clearInterval(puls)
      }
      return true
    }
    if (teile[1] === 'umbenennen') {
      const titel = String(k0.titel ?? '')
        .trim()
        .slice(0, 160)
      if (!titel) return (json(res, 400, { fehler: 'Bitte einen Namen angeben.' }), true)
      db().prepare('UPDATE onlinetests SET titel = ? WHERE id = ?').run(titel, test.id)
      return (json(res, 200, { ok: true }), true)
    }
    if (teile[1] === 'loeschen') {
      db().prepare('DELETE FROM onlinetests WHERE id = ?').run(test.id)
      spurLoeschen('onlinetest', test.id)
      kiLaeufe.delete(test.id)
      protokolliereServer('onlinetest', 'Onlinetest gelöscht', ich.id)
      return (json(res, 200, { ok: true }), true)
    }
    return (json(res, 404, { fehler: 'Unbekannt.' }), true)
  }
}

/** Historie einer Lerngruppe: je Test Datum, Ergebnisse, Notenverteilung, Durchschnitt; je Schüler Durchschnitt */
export function historie(g: Lerngruppe) {
  const namen = new Map(alleNutzer().map((n) => [n.id, n]))
  const tests = (db().prepare('SELECT * FROM onlinetests WHERE lerngruppe_id = ? ORDER BY erstellt').all(g.id) as unknown as TestZeile[]).map(alsTest)
  // ids (09.10.2026): alle Konten der Person – „Meine Klassen" ordnet über die Kennung zu, der Name ist nur Rückfall
  const jeSchueler = new Map<string, { name: string; benutzer: string; ids: Set<string>; noten: number[]; prozente: number[] }>()
  const liste = tests.map((t) => {
    abgelaufeneAbschliessen(t)
    const ts = teilnahmenVon(t.id).filter((x) => x.abgabe)
    const ergebnisse = ts.map((x) => ueberblick(t, x, namen))
    const verteilung = [1, 2, 3, 4, 5, 6].map((n) => ergebnisse.filter((e) => e.note === n).length)
    for (const [i, e] of ergebnisse.entries()) {
      if (e.note == null) continue
      // Gäste (ohne IServ) über ihren Namen in der Lerngruppe
      const s = jeSchueler.get(e.schluessel) ?? { name: e.name, benutzer: e.benutzer, ids: new Set<string>(), noten: [], prozente: [] }
      s.ids.add(ts[i].schueler_id)
      s.noten.push(e.note)
      s.prozente.push(e.max ? (e.punkte / e.max) * 100 : 0)
      jeSchueler.set(e.schluessel, s)
    }
    const noten = ergebnisse.map((e) => e.note).filter((n): n is number => n != null)
    return {
      id: t.id,
      titel: t.titel,
      datum: t.erstellt,
      status: t.status,
      teilnehmer: ergebnisse.length,
      offen: ergebnisse.reduce((s, e) => s + e.offen + e.zuEntscheiden, 0),
      durchschnitt: noten.length ? Math.round((noten.reduce((a, b) => a + b, 0) / noten.length) * 100) / 100 : null,
      verteilung,
      ergebnisse: ergebnisse.map((e) => ({ name: e.name, benutzer: e.benutzer, punkte: e.punkte, max: e.max, note: e.note, verlassen: e.verlassen }))
    }
  })
  return {
    gruppe: { ...g, mitglieder: g.mitglieder },
    mitglieder: mitgliederVon(g).map((m) => ({ name: m.name, benutzer: m.benutzer })),
    tests: liste,
    schueler: [...jeSchueler.values()]
      .map((s) => ({
        name: s.name,
        benutzer: s.benutzer,
        ids: [...s.ids],
        tests: s.noten.length,
        durchschnitt: Math.round((s.noten.reduce((a, b) => a + b, 0) / s.noten.length) * 100) / 100,
        prozent: Math.round(s.prozente.reduce((a, b) => a + b, 0) / s.prozente.length)
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  }
}

/**
 * „Meine Klassen", Runde 2 (06.10.2026): Details je Test einer Lerngruppe – Art und Thema, Versionen, Punkte,
 * Notenschlüssel (Schwellen), Zeit, wer nicht teilgenommen hat, Fehlerschwerpunkte (Fehlerart der KI-Bündelung) und
 * die beste bzw. schwächste Aufgabe (Anteil richtig, ab 3 Bewertungen).
 */
export function testDetailsDerGruppe(g: Lerngruppe): Record<
  string,
  {
    art: string
    thema: string
    versionen: string[]
    punkte: number
    schwellen: number[]
    zeitMin: number
    fehlende: string[]
    schwerpunkte: string[]
    beste: { titel: string; quote: number } | null
    schwaechste: { titel: string; quote: number } | null
    /** Vokabeltest mit Original der Varianten – dann geht „Als Word speichern" */
    mitOriginal: boolean
  }
> {
  const mitglieder = mitgliederVon(g)
  const tests = (db().prepare('SELECT * FROM onlinetests WHERE lerngruppe_id = ? ORDER BY erstellt').all(g.id) as unknown as TestZeile[]).map(alsTest)
  const aus: ReturnType<typeof testDetailsDerGruppe> = {}
  for (const test of tests) {
    const ts = teilnahmenVon(test.id).filter((x) => x.abgabe)
    const jeAufgabe = new Map<string, { titel: string; richtig: number; gesamt: number }>()
    const jeArt = new Map<string, number>()
    for (const x of ts) {
      const f = test.fassungen[x.variante]?.fassung
      if (!f) continue
      const b = json_(x.bewertung, {} as Bewertung)
      for (const e of f.einheiten) {
        const be = b[e.id]
        if (!be) continue
        const a = f.aufgaben.find((y) => y.id === e.aufgabe)
        const k = a?.titel || e.aufgabe
        const z = jeAufgabe.get(k) ?? { titel: [a?.titel, a?.anweisung].filter(Boolean).join(': ').slice(0, 120), richtig: 0, gesamt: 0 }
        z.gesamt++
        if (be.status === 'richtig') z.richtig++
        else if (be.fehlerArt || be.fehlerGruppe)
          jeArt.set(be.fehlerArt || String(be.fehlerGruppe), (jeArt.get(be.fehlerArt || String(be.fehlerGruppe)) ?? 0) + 1)
        jeAufgabe.set(k, z)
      }
    }
    const bewertet = [...jeAufgabe.values()].filter((z) => z.gesamt >= 3).map((z) => ({ titel: z.titel, quote: z.richtig / z.gesamt }))
    bewertet.sort((a, b) => b.quote - a.quote)
    const e = test.einstellungen
    aus[test.id] = {
      art: e.art ?? '',
      thema: e.thema ?? '',
      versionen: test.fassungen.map((f) => f.label),
      punkte: Math.max(0, ...test.fassungen.map((f) => f.fassung.punkte ?? 0)),
      schwellen: Array.isArray(e.schwellen) ? e.schwellen : [],
      zeitMin: e.zeitMin ?? 0,
      fehlende: test.status === 'wartend' ? [] : mitglieder.filter((m) => !ts.some((t) => t.schueler_id === m.id)).map((m) => m.name || m.benutzer),
      schwerpunkte: [...jeArt]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([art, n]) => `${art} (${n}×)`),
      beste: bewertet.length >= 2 ? bewertet[0] : null,
      schwaechste: bewertet.length >= 2 ? bewertet[bewertet.length - 1] : null,
      mitOriginal: Boolean(e.blatt && test.fassungen.length && test.fassungen.every((f) => f.original))
    }
  }
  return aus
}

/**
 * „Meine Klassen", Runde 2 (06.10.2026): einer Klasse ein Fach hinzufügen. Hat die Lerngruppe noch kein Fach, bekommt sie
 * es; sonst entsteht eine Lerngruppe gleichen Namens mit denselben Lernenden (IServ-Gruppe, Mitglieder) und diesem Fach.
 * Liefert die Kennung der Lerngruppe für das Fach (vorhandene bei Dopplung).
 */
export function fachHinzufuegen(lehrkraftId: string, gruppeId: string, fach: string): string {
  const g = lerngruppe(gruppeId)
  if (!g || g.lehrkraft_id !== lehrkraftId) throw new Error('Diese Lerngruppe gibt es nicht.')
  const f = fachSchreibweise(fach.trim()).slice(0, 40)
  if (!f) throw new Error('Bitte ein Fach wählen.')
  const name = g.name.trim().toLowerCase()
  const gleich = lerngruppenVon(lehrkraftId).find((x) => x.name.trim().toLowerCase() === name && x.fach.trim().toLowerCase() === f.toLowerCase())
  if (gleich) {
    if (gleich.ausgeblendet) {
      db().prepare('UPDATE lerngruppen SET ausgeblendet = 0 WHERE id = ?').run(gleich.id)
      lerngruppenHaken.geaendert?.(lehrkraftId)
    }
    return gleich.id
  }
  if (!g.fach.trim()) {
    db().prepare('UPDATE lerngruppen SET fach = ? WHERE id = ?').run(f, g.id)
    lerngruppenHaken.geaendert?.(lehrkraftId)
    return g.id
  }
  const id = neueId()
  db()
    .prepare('INSERT INTO lerngruppen (id, lehrkraft_id, name, fach, iserv_gruppe, mitglieder, erstellt) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, lehrkraftId, g.name, f, g.iserv_gruppe, JSON.stringify(g.mitglieder), new Date().toISOString())
  // Neues Fach (z. B. Englisch) → Kurs in „Sprachenlernen" (08.10.2026)
  lerngruppenHaken.geaendert?.(lehrkraftId)
  return id
}

/**
 * Fach in einer Klasse abwählen („Meine Klassen", Rechtsklick, 08.10.2026). Mit freigegebenem Material nur ausblenden –
 * die Lernenden behalten es. Ohne Material: weitere Fächer der Klasse → diese Lerngruppe löschen, sonst bleibt die Klasse
 * ohne Fach stehen.
 */
export function fachAbwaehlen(lehrkraftId: string, gruppeId: string, mitMaterial: boolean): 'ausgeblendet' | 'entfernt' {
  const g = lerngruppe(gruppeId)
  if (!g || g.lehrkraft_id !== lehrkraftId) throw new Error('Diese Lerngruppe gibt es nicht.')
  if (mitMaterial) db().prepare('UPDATE lerngruppen SET ausgeblendet = 1 WHERE id = ?').run(g.id)
  else {
    const name = g.name.trim().toLowerCase()
    const weitere = lerngruppenVon(lehrkraftId).some((x) => x.id !== g.id && x.name.trim().toLowerCase() === name)
    if (weitere) db().prepare('DELETE FROM lerngruppen WHERE id = ? AND lehrkraft_id = ?').run(g.id, lehrkraftId)
    else db().prepare("UPDATE lerngruppen SET fach = '', ausgeblendet = 0 WHERE id = ?").run(g.id)
  }
  lerngruppenHaken.geaendert?.(lehrkraftId)
  return mitMaterial ? 'ausgeblendet' : 'entfernt'
}

export type { Nutzer }

// ---------------------------------------------------------------- Unterrichtsreihe (Etappe 6)

/** Test für eine Reihe: eigenes Tempo – sofort offen, Ergebnis gleich nach der Abgabe */
export function reihenTestAnlegen(
  lehrkraftId: string,
  /** Vokabeltest (`test`) oder – seit 06.10.2026 – Lernzielkontrolle/Grammatiktest als Onlinefassungen (`blatt`) */
  e: { titel: string; test?: TestDocument; blatt?: Parameters<typeof testErstellen>[1]['blatt']; thema?: string; lerngruppeId?: string; zeitMin: number }
): string {
  const lehrkraft = nutzerNachId(lehrkraftId)
  if (!lehrkraft) throw new Error('Unbekannte Lehrkraft.')
  const t = testErstellen(lehrkraft, {
    titel: e.titel,
    ...(e.blatt ? { blatt: e.blatt, ...(e.thema ? { thema: e.thema } : {}) } : { test: e.test }),
    lerngruppeId: e.lerngruppeId,
    zeitMin: e.zeitMin,
    gaeste: false,
    handschrift: true
  })
  db().prepare("UPDATE onlinetests SET status = 'offen' WHERE id = ?").run(t.id)
  einstellungenSetzen(t, { gestartet: Date.now(), ergebnisFrei: true, reihe: true })
  return t.id
}

export const reihenTestCode = (testId: string): string | null => testNachId(testId)?.code ?? null

/** Stand einer Person in einem Test: abgegeben? Prozent (sobald frei) */
export function onlinetestStand(testId: string, schuelerId: string): { eingereicht: number; runden: number; prozent?: number; vorlaeufig?: boolean } | null {
  const test = testNachId(testId)
  if (!test) return null
  const t = db().prepare('SELECT * FROM teilnahmen WHERE test_id = ? AND schueler_id = ?').get(test.id, schuelerId) as unknown as TeilnahmeZeile | undefined
  if (!t?.abgabe) return { eingereicht: 0, runden: 1 }
  const max = test.fassungen[t.variante]?.fassung.punkte ?? 0
  const b = json_(t.bewertung, {} as Bewertung)
  const punkte = summe(b)
  /*
   * Unbestätigte KI-Urteile oder offene Entscheidungen (23.10.2026, Prüfung des Schulträgers): keine Prozent, solange die
   * Lehrkraft nicht alles bestätigt hat – der Schritt der Reihe bleibt „eingereicht, wartet auf die Lehrkraft"
   */
  if (ergebnisVorlaeufig(b, kiStand(test.id).laeuft)) return { eingereicht: 1, runden: 1, vorlaeufig: true }
  return { eingereicht: 1, runden: 1, ...(max ? { prozent: Math.round((punkte / max) * 100) } : {}) }
}

/**
 * „Meine Klassen" (06.10.2026): Fehlerschwerpunkte des letzten beendeten Onlinetests einer Lerngruppe – Grundlage für den
 * Vorschlag „Übungsblatt zu den Fehlern". Gezählt werden falsche und zu entscheidende Antworten: nach Aufgabe und nach
 * Fehlerart (KI, kiBewertung.ts). Ohne Namen.
 */
export function fehlerSchwerpunkte(
  g: Lerngruppe
): { testId: string; titel: string; thema: string; art: string; zielsprache: string; datum: string; schwerpunkte: string[]; quote: number } | null {
  const t = db().prepare("SELECT * FROM onlinetests WHERE lerngruppe_id = ? AND status = 'beendet' ORDER BY beendet DESC LIMIT 1").get(g.id) as
    TestZeile | undefined
  if (!t) return null
  const test = alsTest(t)
  const ts = teilnahmenVon(test.id).filter((x) => x.abgabe)
  if (!ts.length) return null
  const jeAufgabe = new Map<string, { titel: string; falsch: number; gesamt: number }>()
  const jeArt = new Map<string, number>()
  let falsch = 0
  let gesamt = 0
  for (const x of ts) {
    const f = test.fassungen[x.variante]?.fassung
    if (!f) continue
    const b = json_(x.bewertung, {} as Bewertung)
    for (const e of f.einheiten) {
      const be = b[e.id]
      if (!be) continue
      gesamt++
      const a = f.aufgaben.find((y) => y.id === e.aufgabe)
      const k = a?.titel || e.aufgabe
      const z = jeAufgabe.get(k) ?? { titel: [a?.titel, a?.anweisung].filter(Boolean).join(': ').slice(0, 120), falsch: 0, gesamt: 0 }
      z.gesamt++
      const daneben = be.status === 'falsch' || Boolean(be.pruefen && be.quelle !== 'lehrkraft')
      if (daneben) {
        z.falsch++
        falsch++
        if (be.fehlerArt || be.fehlerGruppe) jeArt.set(be.fehlerArt || String(be.fehlerGruppe), (jeArt.get(be.fehlerArt || String(be.fehlerGruppe)) ?? 0) + 1)
      }
      jeAufgabe.set(k, z)
    }
  }
  const schwerpunkte = [
    ...[...jeArt]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([art, n]) => `${art} (${n}×)`),
    ...[...jeAufgabe.values()]
      .filter((z) => z.gesamt >= 3 && z.falsch / z.gesamt >= 0.3)
      .sort((a, b) => b.falsch / b.gesamt - a.falsch / a.gesamt)
      .slice(0, 4)
      .map((z) => `${z.titel} – ${Math.round((z.falsch / z.gesamt) * 100)} % falsch`)
  ]
  return {
    testId: test.id,
    titel: test.titel,
    thema: test.einstellungen.thema ?? '',
    art: test.einstellungen.art ?? 'Vokabeltest',
    zielsprache: test.einstellungen.zielsprache,
    datum: test.beendet ?? test.erstellt,
    schwerpunkte,
    quote: gesamt ? falsch / gesamt : 0
  }
}
