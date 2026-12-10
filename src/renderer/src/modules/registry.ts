import { lazy, type ComponentType } from 'react'
const MeineKlassenModule = lazy(() => import('./meineklassen/MeineKlassenModule'))
const SprachenlernenModule = lazy(() => import('./lernen/VokabelTraining').then((m) => ({ default: m.SprachenlernenModule })))
const LaufendeReihenModule = lazy(() => import('./unterrichtsreihe/LaufendeReihenModule'))
const FreigegebeneBlaetterModule = lazy(() => import('./freigaben/FreigegebeneBlaetterModule'))
import { programmSymbol, type ProgrammIcon } from '../shared/components/ProgrammSymbol'
const ArbeitsblattModule = lazy(() => import('./arbeitsblatt/ArbeitsblattModule'))
const GrammatiktestModule = lazy(() => import('./grammatiktest/GrammatiktestModule'))
const KlassenarbeitModule = lazy(() => import('./klassenarbeit/KlassenarbeitModule'))
const LernzielkontrolleModule = lazy(() => import('./lernzielkontrolle/LernzielkontrolleModule'))
const VokabellisteModule = lazy(() => import('./vokabelliste/VokabellisteModule'))
const VokabeltestModule = lazy(() => import('./vokabeltest/VokabeltestModule'))
const RueckmeldungModule = lazy(() => import('./rueckmeldung/RueckmeldungModule'))
const ElternbriefModule = lazy(() => import('./elternbrief/ElternbriefModule'))
const TafelbildModule = lazy(() => import('./tafelbild/TafelbildModule'))
const OnlinetestModule = lazy(() => import('./onlinetest/OnlinetestModule'))
const UnterrichtsreiheModule = lazy(() => import('./unterrichtsreihe/UnterrichtsreiheModule'))
const VerwaltungModule = lazy(() => import('./verwaltung/VerwaltungModule'))
const GrammatikformenModule = lazy(() => import('./grammatikformen/GrammatikformenModule'))
const SprechpruefungenModule = lazy(() => import('./sprechpruefungen/SprechpruefungenModule'))
const HoertexteModule = lazy(() => import('./hoertexte/HoertexteModule'))
const LernvideosModule = lazy(() => import('./lernvideos/LernvideosModule'))
import { siehtLehrwerkApps } from '../shared/fachobleute'
import { aufServer, serverIch } from '../shared/plattform'
import { PROGRAMM_FAECHER, SPRACH_FAECHER, type ProgrammFaecher } from '../shared/programmSichtbarkeit'

/**
 * Jedes Programm der Schul-Apps ist ein Modul.
 * Neues Programm: Ordner unter modules/ anlegen und hier eintragen –
 * es erscheint dann automatisch als Kachel auf der Startseite und in der Leiste.
 *
 * Die Reihenfolge ist zugleich die der Tastenkürzel Strg+1 … Strg+9 – gezählt werden nur die
 * sichtbaren Programme. Seit Paket 12 (Wunsch der Lehrkraft, 26.09.2026) gilt überall:
 * Arbeitsblätter, Vokabeltest, Grammatiktest, Lernzielkontrollen, Klassenarbeiten,
 * Rückmeldung, Tafelbilder (seit 30.09.2026), Elternbriefe, Vokabellisten – die meistgenutzten zuerst, die Listen als Werkzeug der
 * Vokabeltests zuletzt (seit 29.09.2026 auch hinter den Elternbriefen, Wunsch der Lehrkraft).
 * Dieselbe Folge steht in shared/programmSichtbarkeit.ts (`PROGRAMM_REIHENFOLGE`).
 *
 * Die Kacheltexte sagen, WANN man welches Programm nimmt – vor allem bei Lernzielkontrolle,
 * Grammatiktest und Klassenarbeit, die sich auf den ersten Blick ähneln (Rückmeldung der
 * Lehrkraft, 25.09.2026). Deshalb haben LZK und Klassenarbeit auch nicht mehr dieselbe Farbe.
 */
export interface SchulModule {
  id: string
  name: string
  description: string
  /** Vektorsymbol (Aufträge; Rückfall für Leiste und Zuletzt bearbeitet, solange kein Bild da ist) – Fläche in der Programmfarbe */
  icon: ProgrammIcon
  color: string
  /** Große Illustration für die Startseiten-Kachel; fehlt sie, zeigt die Kachel das Vektorsymbol */
  illustration?: string
  /**
   * Dieselbe Illustration klein (96 px) für die Leiste und „Zuletzt bearbeitet" (Paket 10a,
   * Entscheidung der Lehrkraft: dort die Bilder statt der Vektorsymbole). Fehlt sie, gilt das
   * Vektorsymbol.
   */
  leistenbild?: string
  /**
   * Für welche Fächer das Programm gedacht ist (Paket 12). Passt keines der eigenen Fächer
   * (Einstellungen › Schule), wird es ausgeblendet – siehe shared/programmSichtbarkeit.ts.
   */
  faecher: ProgrammFaecher
  /** active: das Programm ist gerade geöffnet (Module bleiben im Hintergrund erhalten) */
  component: ComponentType<{ active: boolean }>
}

/*
 * Illustrationen der Startseite: liegen als assets/programme/<id>.webp (oder .png) bereit und
 * werden hier automatisch gefunden. Erzeugt werden sie mit scripts/programmbilder.mjs aus den
 * großen Vorlagen; solange ein Bild fehlt, bleibt es beim Vektorsymbol.
 */
const bilder = import.meta.glob<string>('../assets/programme/*.{webp,png}', { eager: true, import: 'default' })
const illustration = (id: string): string | undefined => bilder[`../assets/programme/${id}.webp`] ?? bilder[`../assets/programme/${id}.png`]
// Die kleine Fassung, sonst die große (der Browser verkleinert sie dann selbst)
const leistenbild = (id: string): string | undefined => bilder[`../assets/programme/${id}-96.webp`] ?? illustration(id)

/**
 * Vokabellisten nur für Admins und Fachobleute (12.10.2026, Wunsch der Lehrkraft; am PC ohne Server die eine Lehrkraft):
 * Gemeinsame Lehrwerke pflegen sie für die Schule. Ausgefiltert statt bedingt eingetragen, damit die Reihenfolge der Leiste
 * an EINER Stelle steht (tests/programmSichtbarkeit.test.ts liest sie aus dieser Liste).
 */
// Nachtrag 12.10.2026: Vokabellisten bleiben für alle Sprachlehrkräfte sichtbar (sonst verlören sie ihre eigenen Listen);
// gemeinsame Lehrwerke bearbeiten nur Admins und Fachobleute (BookEditor). Fachobleute sehen sie zusätzlich immer.
const NUR_LEHRWERK_PFLEGE: string[] = []

export const modules: SchulModule[] = [
  {
    id: 'arbeitsblatt',
    name: 'Arbeitsblatt',
    description: 'Didaktisch aufbereitete Arbeitsblätter zu jedem Thema – passend zu Jahrgang, Schulform und Bundesland, mit eigenem Design.',
    icon: programmSymbol('arbeitsblatt', 'indigo'),
    color: 'indigo',
    illustration: illustration('arbeitsblatt'),
    leistenbild: leistenbild('arbeitsblatt'),
    faecher: PROGRAMM_FAECHER.arbeitsblatt,
    component: ArbeitsblattModule
  },
  {
    id: 'vokabeltest',
    name: 'Vokabeltest',
    description: 'Vokabeltests mit Aufgaben im Satzzusammenhang – aus eigenen Listen, Schulbuchvokabeln, Fotos, PDF- oder Word-Dateien.',
    icon: programmSymbol('vokabeltest', 'teal'),
    color: 'teal',
    illustration: illustration('vokabeltest'),
    leistenbild: leistenbild('vokabeltest'),
    faecher: PROGRAMM_FAECHER.vokabeltest,
    component: VokabeltestModule
  },
  {
    id: 'grammatiktest',
    name: 'Grammatiktest',
    description: 'Test zu einer Grammatikform zur Diagnose – das Fehlerprofil zeigt, woran als Nächstes zu arbeiten ist. Benotet oder ohne Note.',
    icon: programmSymbol('grammatiktest', 'orange'),
    color: 'orange',
    illustration: illustration('grammatiktest'),
    leistenbild: leistenbild('grammatiktest'),
    faecher: PROGRAMM_FAECHER.grammatiktest,
    component: GrammatiktestModule
  },
  {
    id: 'lernzielkontrolle',
    name: 'Lernzielkontrolle',
    description: 'Kurze schriftliche Überprüfung in jedem Fach – im Format des Bundeslandes (Bezeichnung, Zeitgrenze, Operatoren). Nur Aufgaben und Material.',
    icon: programmSymbol('lernzielkontrolle', 'blue'),
    color: 'blue',
    illustration: illustration('lernzielkontrolle'),
    leistenbild: leistenbild('lernzielkontrolle'),
    faecher: PROGRAMM_FAECHER.lernzielkontrolle,
    component: LernzielkontrolleModule
  },
  /*
   * Nur mit dem Schul-Apps-Server (02.10.2026): Onlinetest (Lerngruppen, Live-Stand, Auswertung),
   * direkt unter der Lernzielkontrolle (Wunsch der Lehrkraft). In der Exe ohne Server und auf dem iPad gibt es ihn nicht.
   */
  ...(aufServer()
    ? [
        {
          id: 'onlinetest',
          name: 'Onlinetest',
          // Für alle Fächer (10.10.2026): Lernzielkontrollen, Grammatik- und Vokabeltests – Vokabel-Teile nur bei Sprachen
          description: 'Tests am iPad der Lernenden: Lernzielkontrollen, Grammatik- und Vokabeltests per Code oder QR-Code, Zeitlimit, Live-Stand, Auswertung mit KI – dazu Lerngruppen mit Notenverlauf.',
          icon: programmSymbol('onlinetest', 'teal'),
          color: 'teal',
          illustration: illustration('onlinetest'),
          leistenbild: leistenbild('onlinetest'),
          // Nur mit dem Schul-Apps-Server – deshalb nicht in PROGRAMM_FAECHER (feste Folge der Programme überall). Seit
          // 10.10.2026 für alle Fächer (vorher nur Sprachen – Lernzielkontrollen gibt es in jedem Fach)
          faecher: 'alle' as const,
          component: OnlinetestModule
        },
        // Laufende Reihen und freigegebene Blätter (03.10.2026): Überblick über den laufenden Unterricht
        {
          id: 'laufendereihen',
          name: 'Laufende Reihen',
          description: 'Aktive Unterrichtsreihen der eigenen Lerngruppen: Fortschritt, Handlungsbedarf, Haltepunkte – mit Korrektur-Eingang.',
          icon: programmSymbol('laufendereihen', 'violet'),
          color: 'violet',
          illustration: illustration('laufendereihen'),
          leistenbild: leistenbild('laufendereihen'),
          faecher: 'alle' as const,
          component: LaufendeReihenModule
        },
        {
          id: 'freigaben',
          name: 'Freigegebene Blätter',
          description:
            'Alle für Lernende freigegebenen Arbeitsblätter: wer begonnen und eingereicht hat, jedes ausgefüllte Blatt mit Feedback ansehen und sichern.',
          icon: programmSymbol('freigaben', 'blue'),
          color: 'blue',
          illustration: illustration('freigaben'),
          leistenbild: leistenbild('freigaben'),
          faecher: 'alle' as const,
          component: FreigegebeneBlaetterModule
        },
        // Sprachenlernen (08.10.2026, abgestimmt): Vokabeltraining und Grammatiktraining in einer App – je Gruppe ein Kurs
        {
          id: 'sprachenlernen',
          name: 'Sprachenlernen',
          description:
            'Vokabeln und Grammatik je Gruppe als Kurs üben lassen – Karteikasten, Spiele, Regelkarten; mit Lernstand, Stärken und Schwächen und Förder-/Forderaufgaben je Kind.',
          icon: programmSymbol('sprachenlernen', 'orange'),
          color: 'orange',
          illustration: illustration('sprachenlernen') ?? illustration('vokabeltraining'),
          leistenbild: leistenbild('sprachenlernen') ?? leistenbild('vokabeltraining'),
          faecher: SPRACH_FAECHER,
          component: SprachenlernenModule
        },
        // Unterrichtsreihe (Etappe 6, 02.10.2026): Lernpfad für Lernende mit Freischalten – alle Fächer
        {
          id: 'unterrichtsreihe',
          name: 'Unterrichtsreihe',
          description:
            'Lernpfade für Lernende: Schritte freischalten, Lernziele aus dem Kerncurriculum, eigenes Tempo mit Haltepunkten, Übersicht mit Handlungsbedarf.',
          icon: programmSymbol('unterrichtsreihe', 'indigo'),
          color: 'indigo',
          illustration: illustration('unterrichtsreihe'),
          leistenbild: leistenbild('unterrichtsreihe'),
          faecher: 'alle' as const,
          component: UnterrichtsreiheModule
        },
        // „Meine Klassen" (06.10.2026): Lernstand, Tests und Handlungsbedarf je Lerngruppe – Gruppe Verwaltung
        {
          id: 'meineklassen',
          name: 'Meine Klassen',
          description: 'Lernstand, Tests und Handlungsbedarf je Klasse und Fach – mit passendem Material auf einen Klick.',
          icon: programmSymbol('verwaltung', 'cyan'),
          color: 'cyan',
          illustration: illustration('meineklassen'),
          leistenbild: leistenbild('meineklassen'),
          faecher: 'alle' as const,
          component: MeineKlassenModule
        }
      ]
    : []),
  {
    id: 'klassenarbeit',
    name: 'Klassenarbeiten',
    description:
      'Große schriftliche Arbeit in Englisch, Französisch, Spanisch, Deutsch, Geschichte, Politik oder Erdkunde – mit Material, Punkteverteilung, Erwartungshorizont und A/B-Fassungen, auch aus eigenen Unterlagen (PDF, Word, Foto).',
    icon: programmSymbol('klassenarbeit', 'grape'),
    color: 'grape',
    illustration: illustration('klassenarbeit'),
    leistenbild: leistenbild('klassenarbeit'),
    faecher: PROGRAMM_FAECHER.klassenarbeit,
    component: KlassenarbeitModule
  },
  {
    id: 'rueckmeldung',
    name: 'Rückmeldung',
    description:
      'Rückmeldung zu Schülerarbeiten – schriftlich, mit Tipps, Bewertungstabelle, Korrekturrand oder Kommentaren am Scan; ohne Note oder mit Einstufung, Nachteilsausgleich je Abgabe. Namen bleiben auf dem Rechner.',
    icon: programmSymbol('rueckmeldung', 'green'),
    color: 'green',
    illustration: illustration('rueckmeldung'),
    leistenbild: leistenbild('rueckmeldung'),
    faecher: PROGRAMM_FAECHER.rueckmeldung,
    component: RueckmeldungModule
  },
  {
    id: 'tafelbild',
    name: 'Tafelbilder',
    description:
      'Übersichtliche Tafelbilder für Klapptafel, Whiteboard, Flipchart und Heft – mit oder ohne eigenes Material, frei bearbeitbar, als Lückenfassung, schrittweise präsentiert, als PDF, PNG oder PowerPoint.',
    icon: programmSymbol('tafelbild', 'lime'),
    color: 'lime',
    illustration: illustration('tafelbild'),
    leistenbild: leistenbild('tafelbild'),
    faecher: PROGRAMM_FAECHER.tafelbild,
    component: TafelbildModule
  },
  // Hörtexte (10.12.2026, Wunsch der Lehrkraft): alle Hörverstehenstexte der Materialien an einer Stelle
  {
    id: 'hoertexte',
    name: 'Hörtexte',
    description:
      'Alle Hörtexte aus Arbeitsblättern, Klassenarbeiten und Lernzielkontrollen: anhören, Skript und Stimmen bearbeiten, neu vertonen, QR-Code, Transkript für Lernende, Aufnahmen löschen und wiederherstellen.',
    icon: programmSymbol('hoertexte', 'pink'),
    color: 'pink',
    illustration: illustration('hoertexte'),
    leistenbild: leistenbild('hoertexte'),
    faecher: PROGRAMM_FAECHER.hoertexte,
    component: HoertexteModule
  },
  // Lernvideos (Etappe 2, 10.12.2026): Erklärfilme passend zur Lerngruppe, NotebookLM-Videos, eigene Dateien und Links
  {
    id: 'lernvideos',
    name: 'Lernvideos',
    description:
      'Erklärfilme passend zu Lerngruppe, Jahrgang und Fach: KI-Drehbuch prüfen, vertonen lassen, mit Kontrollfragen und QR-Code für die Lernenden. Dazu Videos aus NotebookLM, eigene Dateien und Links.',
    icon: programmSymbol('lernvideos', 'red'),
    color: 'red',
    illustration: illustration('lernvideos'),
    leistenbild: leistenbild('lernvideos'),
    faecher: PROGRAMM_FAECHER.lernvideos,
    component: LernvideosModule
  },
  {
    id: 'elternbrief',
    name: 'Elternbriefe',
    description: 'Elternbriefe aus Anlass und Stichpunkten – verständlich formuliert, mit Rücklaufzettel und übersetzt in die Familiensprachen der Eltern.',
    icon: programmSymbol('elternbrief', 'yellow'),
    color: 'yellow',
    illustration: illustration('elternbrief'),
    leistenbild: leistenbild('elternbrief'),
    faecher: PROGRAMM_FAECHER.elternbrief,
    component: ElternbriefModule
  },
  {
    id: 'vokabelliste',
    name: 'Vokabellisten',
    description: 'Schulbuchvokabeln und eigene Listen anlegen und pflegen – Grundlage für Vokabeltests und Klassenarbeiten.',
    icon: programmSymbol('vokabelliste', 'cyan'),
    color: 'cyan',
    illustration: illustration('vokabelliste'),
    leistenbild: leistenbild('vokabelliste'),
    faecher: PROGRAMM_FAECHER.vokabelliste,
    component: VokabellisteModule
  },
  /*
   * Grammatikformen (12.10.2026, Wunsch der Lehrkraft): Lehrwerke mit Units/Abschnitten und je Abschnitt die
   * zugeordneten Grammatikformen – pflegen Admins und Fachobleute (am PC die eine Lehrkraft), siehe shared/fachobleute.ts.
   */
  ...(siehtLehrwerkApps()
    ? [
        {
          id: 'grammatikformen',
          name: 'Grammatikformen',
          description:
            'Grammatik je Lehrwerk, Unit und Abschnitt pflegen – von Hand oder mit KI-Vorschlägen aus Schulbuchseiten; Grundlage für Grammatikauswahl, Kurse und Vorwissen.',
          icon: programmSymbol('grammatiktraining', 'cyan'),
          color: 'cyan',
          illustration: illustration('grammatikformen') ?? illustration('grammatiktraining'),
          leistenbild: leistenbild('grammatikformen') ?? leistenbild('grammatiktraining'),
          faecher: SPRACH_FAECHER,
          component: GrammatikformenModule
        }
      ]
    : []),
  /*
   * Sprechprüfungen (19.10.2026, Wunsch der Lehrkraft): Material je Jahrgang für Sprechprüfung und Sprechtraining –
   * nur mit dem Schul-Apps-Server (schulweiter Pool) und nur für Englisch, Französisch, Spanisch.
   */
  ...(aufServer()
    ? [
        {
          id: 'sprechpruefungen',
          name: 'Sprechprüfungen',
          description: 'Interview-Sets, Bildkarten und Dialogkarten je Jahrgang – für das Sprechtraining der Lernenden und druckbare Prüfungssets.',
          icon: programmSymbol('rueckmeldung', 'grape'),
          color: 'grape',
          illustration: illustration('sprechpruefungen'),
          leistenbild: leistenbild('sprechpruefungen'),
          faecher: ['englisch', 'franzoesisch', 'spanisch'] as const,
          component: SprechpruefungenModule
        }
      ]
    : []),
  /*
   * Schule & Daten – nur für Admins auf dem Server (09.10.2026, Entscheidung des Admins): Nutzer, KI-Zugänge, IServ,
   * Maskottchen, Server. Das Menü „Daten und Material" (bis dahin für Lehrkräfte die ganze App) entfällt: Freigaben der
   * Fachschaft stehen in der Bibliothek jeder App, Themenbereiche und Sicherung unter Einstellungen › Material.
   */
  ...(aufServer() && serverIch()?.rolle === 'admin'
    ? [
        {
          id: 'verwaltung',
          // Umbenannt (09.10.2026, Wunsch der Lehrkraft): deutlicher, was hier verwaltet wird
          name: 'Schule & Daten',
          description: 'Nutzer, KI-Schlüssel, IServ-Anbindung, Maskottchen der Schule und Server.',
          icon: programmSymbol('verwaltung', 'gray'),
          color: 'gray',
          illustration: illustration('verwaltung'),
          leistenbild: leistenbild('verwaltung'),
          faecher: 'alle' as const,
          component: VerwaltungModule
        }
      ]
    : [])
].filter((m) => !NUR_LEHRWERK_PFLEGE.includes(m.id) || siehtLehrwerkApps())

/**
 * Gruppen der Seitenleiste (03.10.2026, Entscheidung der Lehrkraft): vier Übermenüs; ein Klick
 * klappt die Apps der Gruppe auf. Apps, die es gerade nicht gibt (Exe ohne Server, kein Admin),
 * fallen weg; eine leere Gruppe erscheint nicht.
 */
/** Bild eines Obermenüs (KI-Bild „gruppe-<id>“, 03.10.2026); ohne Bild zeigt die Leiste das Vektorsymbol */
export const gruppenBild = (id: string): string | undefined => leistenbild(`gruppe-${id}`)

export interface ModulGruppe {
  id: string
  name: string
  apps: string[]
}
/** Ganz oben in der Leiste, ohne Gruppe (09.10.2026, Wunsch der Lehrkraft): „Meine Klassen" über „Unterricht" */
export const LEISTE_OBEN = ['meineklassen']
export const MODUL_GRUPPEN: ModulGruppe[] = [
  { id: 'unterricht', name: 'Unterricht', apps: ['laufendereihen', 'freigaben', 'rueckmeldung', 'onlinetest', 'sprachenlernen'] },
  { id: 'planung', name: 'Planung', apps: ['arbeitsblatt', 'unterrichtsreihe', 'tafelbild', 'hoertexte', 'lernvideos'] },
  { id: 'pruefung', name: 'Tests', apps: ['vokabeltest', 'grammatiktest', 'lernzielkontrolle', 'klassenarbeit'] },
  { id: 'verwaltung', name: 'Organisation', apps: ['elternbrief', 'vokabelliste', 'grammatikformen', 'sprechpruefungen', 'verwaltung'] }
]
