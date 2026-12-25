/**
 * Schülerbereich des Servers (02.10.2026): Onlinetest am iPad, Telefon oder PC.
 *
 *  /s/            Startseite mit Kacheln (mit Konto); Gäste: Code eingeben/scannen
 *  /s/tests       offene Tests der eigenen Lerngruppen, Code eingeben
 *  /s/ergebnisse  frühere Ergebnisse (nur mit Konto), /s/e/<ID> eines davon
 *  /s/aufgaben    Aufgaben mit Feedback (offene und abgeschlossene)
 *  /s/blaetter    freigegebene Arbeitsblätter, /s/b/<ID> eines ausfüllen (BlattAusfuellen.tsx)
 *  /s/w/<CODE>    Arbeitsblatt per QR-Code: Name eingeben (Gäste) bzw. mit Konto dazu → /s/b/<ID>
 *  /s/t/<CODE>    ein Test: (Name) → Warten auf den Start → Aufgaben → Abgabe → Ergebnis
 *  /s/vt/<CODE>   Vokabeltraining per QR-Code (VokabelBeitritt.tsx) → /s/v/<ID>, auch für Gäste über Wochen
 *  /s/gt/<CODE>   Grammatiktraining per QR-Code (06.10.2026) → /s/g/<ID> (GrammatikTrainer.tsx)
 *  /s/sp/<CODE>   Zusammen spielen (08.10.2026): Lobby und Spiel einer Mehrspieler-Runde (lernen/mehrspieler)
 *  /s/f/<CODE>    Aufgabe mit Feedback per QR-Code: Name eingeben (Gäste) bzw. mit Konto dazu → /s/a/<ID>
 *  /s/reihen, /s/r/<ZID>[/<SID>]  Unterrichtsreihen (ReiheAnsicht.tsx)
 *  /s/a/<ID>      eine Aufgabe mit Feedback: schreiben → Feedback → überarbeiten (src/server/schuelerfeedback.ts)
 *
 * Regeln (Wunsch der Lehrkraft): Zeitlimit; wer die Seite verlässt (anderer Tab, andere App,
 * Startbildschirm), gibt SOFORT endgültig ab – Nachschlagen in Übersetzungs-Apps soll nicht
 * gehen. Die Uhr läuft auf dem Server. Zwischenstände werden laufend gesichert.
 * Eingabefelder ohne Autokorrektur und Rechtschreibprüfung – die würden sonst mitschreiben.
 *
 * Zweite Runde (02.10.2026 abends): Ohne IServ geben die Lernenden „Vorname + Anfangsbuchstabe"
 * ein; die Lehrkraft startet den Test für alle gemeinsam (bis dahin Wartebildschirm); nach der
 * Abgabe erscheint das Ergebnis, sobald alle abgegeben haben oder die Lehrkraft es freigibt.
 * Seit 22.10.2026 (KI-Sicherheitsprüfung): Ergebnis und Lösungen erst, wenn die Lehrkraft den Test beendet oder freigibt;
 * Urteile der KI bleiben „vorläufig", bis die Lehrkraft sie bestätigt.
 */
import { WoerterbuchFenster, WoerterbuchKnopf } from './WoerterbuchFenster'
import type { WoerterbuchId } from '@shared/woerterbuecher'
import { geraetAbmelden } from './erinnerungenGeraet'
import { ErinnerungenFrage } from './ErinnerungenFrage'
import { RekordKnopf } from './Rekorde'
import { usePfad } from './schuelerNavigation'
import { useAuffrischen } from '../../shared/auffrischen'
import { useAufsicht, useZeitraum, vorfallSender } from './aufsicht'
import { FortschrittsBalken } from '../../shared/components/FortschrittsBalken'
import { BildNachweis, BildNachweisListe } from '../../shared/components/BildNachweis'
import { testBildNachweise } from './testBildNachweise'
import { fachFarbeAus } from '../../shared/fachfarben'
import VokabelBeitritt from '../lernen/VokabelBeitritt'
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Center,
  Container,
  Group,
  Image,
  Loader,
  NativeSelect,
  Paper,
  Progress,
  Radio,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  ThemeIcon,
  UnstyledButton,
  Title
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconClock,
  IconHome,
  IconHourglass,
  IconLogout,
  IconPlayerPlay,
  IconSettings,
  IconX,
  IconUsers
} from '@tabler/icons-react'
import bildOnlinetest from '../../assets/programme/onlinetest.webp'
import bildRueckmeldung from '../../assets/programme/rueckmeldung.webp'
import bildArbeitsblatt from '../../assets/programme/arbeitsblatt.webp'
import bildErgebnisse from '../../assets/programme/ergebnisse.webp'
import bildReihe from '../../assets/programme/unterrichtsreihe.webp'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { HandFeld, TastaturFeld } from './HandFeld'
import { CodeScanner } from './CodeScanner'
import { CODE_UNBEKANNT, CodeUnbekannt } from './CodeUnbekannt'
import { SpitznameEintritt } from './SpitznameEintritt'
import type { Erkennung } from './handschrift'
import {
  antwortAlsText,
  loesungAlsText,
  type Antworten,
  type Bewertung,
  type Einheit,
  type Feld,
  type Loesung,
  type OnlineAufgabe,
  type OnlineEintrag
} from './kern'
import BlattAusfuellen from './BlattAusfuellen'
import { ReihenListe, ReiheWeg } from './ReiheAnsicht'
import LernRaum from '../lernen/LernRaum'
import Regal from '../lernen/regal/Regal'
import { FreischaltungHinweis } from '../lernen/regal/planHinweise'
import Ordner from '../lernen/regal/Ordner'
import { useSprachstand } from '../lernen/regal/Sprachstand'
import { ModusKnopf, SchuelerEinstellungen } from './SchuelerEinstellungen'
import { useDarstellung } from './schuelerDarstellung'
import Willkommen from './Willkommen'
import SchuelerTabs, { useSchuelerTelefon } from './SchuelerTabs'
import { fensterLage, vollbild } from './fensterWaechter'
import VokabelTrainer from '../lernen/VokabelTrainer'
import { FokusRahmen } from '../lernen/fokus/FokusRahmen'
import GrammatikTrainer from '../lernen/GrammatikTrainer'
import TestVorbereitung from '../lernen/TestVorbereitung'
import MehrspielerSeite from '../lernen/mehrspieler/MehrspielerSeite'
import { KlassenspielSeite } from '../lernen/klassenspiel/KlassenspielSeite'
import { PartnerarbeitSeite } from '../partnerarbeit/PartnerarbeitSeite'
import type { MeinePartnerarbeit } from '@shared/partnerarbeit/typen'
import { beimVerlassen, holen, senden, sendenBeimVerlassen } from './serverApi'
import { Begruessung, Lernstand, MeinLernraum, TippKarte, type NeuesMaterial } from './SchuelerStart'
import { TitelFormDialog, type TitelKurz } from './MedaillenTitel'
import type { LernstandAntwort } from '@shared/lernstand'
import { ankuendigungFaellig, ankuendigungText, testStatusText } from '@shared/onlinetestTermin'
import { tagVon } from '@shared/schulkalender'
import { fachAusName } from '@shared/faecher'
import { kriseVerdacht } from '@shared/krise'
import { KrisenHilfe } from '../../shared/KrisenHilfe'
import { KiMarke } from './KiMarke'
import { DatenschutzFuss, DatenschutzKurz } from './DatenschutzKurz'

interface Beitritt {
  id: string
  geheim?: string
  titel: string
  name: string
  hinweis: string
  variante: string
  zeitMin: number
  wartet: boolean
  ende: number
  jetzt: number
  abgegeben: boolean
  /** Posen der Figur, die der Test zeigt (winkend, jubelnd) */
  figur: string[]
  /** Handschrift erlaubt (Schreibfläche mit Erkennung) */
  handschrift?: boolean
  /** Freigeschaltete Wörterbücher (27.11.2026) – nur exakte Suche */
  woerterbuecher?: WoerterbuchId[]
  aufgaben: OnlineAufgabe[]
  /** Stilregeln für Material-Karten (Grammatiktest, Lernzielkontrolle) */
  stil?: string
  /** Druckfassung des Tests OHNE Lösungen (02.11.2026) – Umschalter „Als Blatt“; fehlt bei älteren Tests */
  blatt?: string
  antworten: Antworten
}

interface Ergebnis {
  frei: boolean
  abgegeben: boolean
  fertig?: number
  alle?: number
  punkte?: number
  max?: number
  note?: number
  vorlaeufig?: boolean
  /** Noch in Prüfung (23.10.2026, Prüfung des Schulträgers): ohne Punkte, Note und Richtig/Falsch */
  inPruefung?: boolean
  aufgaben?: OnlineAufgabe[]
  einheiten?: Einheit[]
  loesungen?: Record<string, Loesung>
  antworten?: Antworten
  bewertung?: Record<string, Bewertung[string]>
}

/**
 * Beim Abmelden alles Personenbezogene dieses Kontos aus dem Gerät nehmen (08.10.2026, geteilte iPads): gesicherte
 * Testantworten, freigeschaltete Vokabelwege, gemerkte Zustände (schulapps-…, sa-…) und die Darstellung (enthält z. B.
 * Leseschrift – sie kommt für Konten nach der Anmeldung vom Server zurück). Die Gerätekennung bleibt.
 */
function personenbezogenesVergessen(): void {
  try {
    for (const k of Object.keys(localStorage)) {
      if (k === 'schulapps-netz-geraet' || k === 'onlinetest-namen-verdeckt') continue
      if (/^(onlinetest-|vokabelweg-frei-|schulapps-|sa-|schul-apps-blattzoom)/.test(k)) localStorage.removeItem(k)
    }
  } catch {
    /* Speicher gesperrt – nichts zu tun */
  }
}

async function abmelden(ziel = '/anmelden?ziel=/s/'): Promise<void> {
  // Erinnerungen dieses Geräts abmelden (10.10.2026): auf geteilten iPads bekäme sonst das nächste Kind sie
  await geraetAbmelden()
  await fetch('/auth/abmelden', { method: 'POST', headers: { 'x-schulapps-token': 'server' } }).catch(() => undefined)
  // Zwischengespeicherte Daten dieses Kontos (Regal, gewählter Kurs) nicht für das nächste Kind stehen lassen (08.10.2026)
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('sa-')) sessionStorage.removeItem(k)
  } catch {
    /* egal */
  }
  personenbezogenesVergessen()
  window.location.assign(ziel)
}

export default function SchuelerBereich(): React.JSX.Element {
  // Seitenwechsel ohne Neuladen (09.10.2026, schuelerNavigation.ts): Ordner aufschlagen/zuklappen ohne leere Seite
  const pfad = usePfad()
  const code = /^\/s\/t\/([A-Za-z0-9]{4,12})/.exec(pfad)?.[1]
  const aufgabe = /^\/s\/a\/([a-f0-9]{8,32})/.exec(pfad)?.[1]
  const fbCode = /^\/s\/f\/([A-Za-z0-9]{4,12})/.exec(pfad)?.[1]
  const blattCode = /^\/s\/w\/([A-Za-z0-9]{4,12})/.exec(pfad)?.[1]
  // Unterrichtsreihe per QR-Code (05.10.2026)
  const reiheCode = /^\/s\/rq\/([A-Za-z0-9]{4,12})/.exec(pfad)?.[1]
  const blatt = /^\/s\/b\/([a-f0-9]{8,32})/.exec(pfad)?.[1]
  const vokabeln = /^\/s\/v\/([a-f0-9]{8,32})/.exec(pfad)?.[1]
  const vokCode = /^\/s\/vt\/([A-Za-z0-9]{4,12})/.exec(pfad)?.[1]
  const grammatik = /^\/s\/g\/([a-f0-9]{8,32})/.exec(pfad)?.[1]
  const gramCode = /^\/s\/gt\/([A-Za-z0-9]{4,12})/.exec(pfad)?.[1]
  // Für den Test üben (28.10.2026): Kurs-Kennung bzw. „online:<id>"
  const fuerTest = /^\/s\/fuer-test\/([A-Za-z0-9:%_-]{4,80})\/?$/.exec(pfad)?.[1]
  // Zusammen spielen (08.10.2026): Einladungscode aus sechs Ziffern
  const spielCode = /^\/s\/sp\/(\d{6})\/?$/.exec(pfad)?.[1]
  // Klassenspiel der Lehrkraft (02.11.2026): sechs Ziffern wie die Spielrunden
  const klassenCode = /^\/s\/ks\/(\d{6})\/?$/.exec(pfad)?.[1]
  // Partnerarbeit Sprechen im Unterricht (24.10.2026)
  const paId = /^\/s\/pa\/(p[a-f0-9]{16})\/?$/.exec(pfad)?.[1]
  // Vokabelweg (03.10.2026) einer Lehrwerksreihe – seit 09.10.2026 der Fortschrittspfad (geübt wird im Kurs)
  const vokWeg = /^\/s\/vw\/([^/]+)/.exec(pfad)?.[1]
  const lernFach = /^\/s\/lernen(?:\/([^/]+))?\/?$/.exec(pfad)
  // Fachordner im Regal (08.10.2026)
  const ordnerFach = /^\/s\/ordner\/([^/]+)\/?$/.exec(pfad)?.[1]
  const reiheM = /^\/s\/r\/([a-f0-9]{8,32})(?:\/([a-z0-9]{2,20}))?/.exec(pfad)
  // Aus einer Unterrichtsreihe geöffnet (Arbeitsblatt, Aufgabe, Test): Rückweg zur Reihe
  const ausReihe = new URLSearchParams(window.location.search).get('reihe')
  const rueckblick = /^\/s\/e\/([A-Za-z0-9_-]{6,64})/.exec(pfad)?.[1]
  const bereich = /^\/s\/(tests|ergebnisse|aufgaben|blaetter|reihen|einstellungen)\/?$/.exec(pfad)?.[1]
  const ich = window.__schulappsServer
  // Gäste (Beitritt mit Namen) haben kein Konto zum Abmelden – sie gehören nur zu diesem Test
  const gast = !ich?.angemeldet || ich.quelle === 'gast'
  /*
   * Untere Leiste auf dem Telefon (07.10.2026, SchuelerTabs.tsx) – nicht im laufenden Onlinetest, beim Üben, beim
   * Ausfüllen eines Blattes, beim Beitreten per Code und nicht für Gäste: dort zählt der Fokus.
   */
  const telefon = useSchuelerTelefon()
  // Regal oder bisherige Liste (08.10.2026, Wahl der Lernenden in den Einstellungen)
  const regalAn = useDarstellung((s) => s.d.materialien) !== 'liste'
  const fokus = Boolean(
    code || fbCode || blattCode || reiheCode || vokCode || gramCode || grammatik || blatt || vokWeg || vokabeln || spielCode || klassenCode || paId
  )
  const mitTabs = telefon && !gast && !fokus
  // Kopfzeile: Startseite erkennen; Gäste sehen, wo sie sind (vorher „Schul-Apps · Vokabeltraining")
  const aufStart = pfad === '/s/' || pfad === '/s'
  const kopfTitel = gast
    ? aufgabe || fbCode
      ? 'Rückmeldung'
      : blatt || blattCode
      ? 'Arbeitsblatt'
      : vokabeln || vokCode
      ? 'Vokabeltraining'
      : grammatik || gramCode
      ? 'Grammatiktraining'
      : spielCode
      ? 'Zusammen spielen'
      : klassenCode
      ? 'Klassenspiel'
      : paId
      ? 'Partnerarbeit'
      : code
      ? 'Onlinetest'
      : ''
    : ''
  const inhalt = code ? (
    <TestAblauf code={code.toUpperCase()} />
  ) : fbCode ? (
    <Beitritt code={fbCode.toUpperCase()} art="aufgabe" />
  ) : blattCode ? (
    <Beitritt code={blattCode.toUpperCase()} art="blatt" />
  ) : reiheCode ? (
    <Beitritt code={reiheCode.toUpperCase()} art="reihe" />
  ) : vokCode ? (
    <VokabelBeitritt code={vokCode.toUpperCase()} />
  ) : gramCode ? (
    <VokabelBeitritt code={gramCode.toUpperCase()} art="grammatik" />
  ) : spielCode && ich?.angemeldet ? (
    <MehrspielerSeite code={spielCode} />
  ) : klassenCode && ich?.angemeldet ? (
    <KlassenspielSeite code={klassenCode} />
  ) : paId && ich?.angemeldet ? (
    <PartnerarbeitSeite id={paId} />
  ) : fuerTest && !gast ? (
    <TestVorbereitung id={decodeURIComponent(fuerTest)} />
  ) : grammatik ? (
    <GrammatikTrainer id={grammatik} />
  ) : blatt ? (
    <BlattAusfuellen id={blatt} />
  ) : vokWeg && !gast ? (
    <VokabelwegUmleitung wegKey={decodeURIComponent(vokWeg)} />
  ) : vokabeln ? (
    <VokabelTrainer id={vokabeln} />
  ) : ordnerFach && ich?.angemeldet ? (
    <Ordner fach={decodeURIComponent(ordnerFach)} />
  ) : lernFach && !gast && regalAn ? (
    lernFach[1] ? (
      <Ordner fach={decodeURIComponent(lernFach[1])} />
    ) : (
      <Regal titel="Mein Lernraum" />
    )
  ) : lernFach && !gast ? (
    <LernRaum fach={lernFach[1] ? decodeURIComponent(lernFach[1]) : undefined} />
  ) : reiheM && !gast ? (
    <ReiheWeg zid={reiheM[1]} schritt={reiheM[2]} />
  ) : bereich === 'einstellungen' && (!gast || ich?.angemeldet) ? (
    <SchuelerEinstellungen />
  ) : bereich === 'reihen' && !gast ? (
    <ReihenListe />
  ) : aufgabe ? (
    <FeedbackAufgabe id={aufgabe} />
  ) : rueckblick && !gast ? (
    <ErgebnisRueckblick id={rueckblick} />
  ) : gast && ich?.angemeldet && !bereich ? (
    // Gast mit Sitzung (QR-Code): eigene Übersicht statt der Test-Code-Seite (03.10.2026); seit 08.10.2026 als Regal
    regalAn ? (
      <Regal
        titel="Meine Materialien"
        unten={
          <>
            <Uebersicht ohneZurueck />
            <GastAbmelden />
          </>
        }
      />
    ) : (
      <GastStart />
    )
  ) : gast || bereich === 'tests' ? (
    <Uebersicht />
  ) : bereich === 'ergebnisse' ? (
    <ErgebnisListe />
  ) : bereich === 'aufgaben' ? (
    <AufgabenSeite />
  ) : bereich === 'blaetter' ? (
    <BlaetterSeite />
  ) : (
    <Startseite />
  )
  return (
    // Arbeitsblätter breiter (06.10.2026): Querseiten passen so ohne starkes Verkleinern; am Tablet ohnehin volle Breite
    <Container size={blatt || reiheM ? 'lg' : 'sm'} py="md" px="md" style={{ minHeight: '100vh' }}>
      {/*
       * Kopfzeile (08.10.2026, Befund der Lehrkraft: zurück zur Startseite ging nur über den Schriftzug „Schul-Apps" oben
       * links – das fand niemand): ein deutlicher Knopf „Start" mit Haus, daneben der Seitentitel. Auf der Startseite
       * selbst steht nur der Name; im laufenden Onlinetest gibt es keinen Knopf (dort zählt jedes Verlassen).
       * Auf dem Telefon Symbole statt Wörter, damit alles in eine Zeile passt.
       */}
      <Group justify="space-between" mb="md" wrap="nowrap" gap="xs" data-schueler-kopf>
        <Group gap={8} wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
          {aufStart ? (
            <Text fw={700} size="lg">
              Schul-Apps
            </Text>
          ) : (
            !code && (
              <Button
                component="a"
                href="/s/"
                variant="light"
                radius="xl"
                size="compact-md"
                leftSection={<IconHome size={18} />}
                style={{ flex: 'none' }}
                data-start-knopf
              >
                Start
              </Button>
            )
          )}
          {kopfTitel && (
            <Text fw={700} truncate data-kopf-titel>
              {kopfTitel}
            </Text>
          )}
        </Group>
        <Group gap={4} wrap="nowrap" style={mitTabs ? { display: 'none' } : { flex: 'none' }}>
          <ModusKnopf />
          {/* Meine Rekorde (08.10.2026): links von „Einstellungen" */}
          {(!gast || ich?.angemeldet) && <RekordKnopf nurSymbol={telefon} />}
          {(!gast || ich?.angemeldet) &&
            (telefon ? (
              <ActionIcon variant="subtle" size="lg" component="a" href="/s/einstellungen" aria-label="Einstellungen" data-einstellungen-knopf>
                <IconSettings size={18} />
              </ActionIcon>
            ) : (
              <Button variant="subtle" size="xs" component="a" href="/s/einstellungen" leftSection={<IconSettings size={14} />} data-einstellungen-knopf>
                Einstellungen
              </Button>
            ))}
          {!gast &&
            (telefon ? (
              <ActionIcon variant="subtle" size="lg" onClick={() => void abmelden()} aria-label="Abmelden">
                <IconLogout size={18} />
              </ActionIcon>
            ) : (
              <Button variant="subtle" size="xs" leftSection={<IconLogout size={14} />} onClick={() => void abmelden()}>
                Abmelden
              </Button>
            ))}
        </Group>
      </Group>
      {/* Blätter der Reihe haben den Rückweg selbst (BlattAusfuellen, 08.10.2026) */}
      {ausReihe && !blatt && /^[a-f0-9]{8,32}$/.test(ausReihe) && (
        <Button variant="light" component="a" href={`/s/r/${ausReihe}`} mb="sm" leftSection={<IconArrowLeft size={16} />} data-zur-reihe>
          Zur Unterrichtsreihe
        </Button>
      )}
      <div data-vorlese-bereich key={pfad}>
        {inhalt}
      </div>
      {/* Datenschutz und Impressum (22.10.2026, Prüfung des Schulträgers) – nicht im laufenden Onlinetest */}
      {!code && <DatenschutzFuss />}
      {mitTabs && (
        <>
          {/* Platz für die Leiste unten */}
          <div style={{ height: 'calc(76px + env(safe-area-inset-bottom, 0px))' }} aria-hidden />
          <SchuelerTabs abmelden={() => void abmelden()} />
        </>
      )}
      {/* Willkommens-Assistent (09.10.2026): einmal je Konto, sonst über die Einstellungen */}
      <Willkommen pfad={pfad} />
      {/* Datenschutz kurz erklärt (22.10.2026): einmal je Konto/Gast und nach jeder Textänderung, keine Einwilligung */}
      <DatenschutzKurz pfad={pfad} />
    </Container>
  )
}

/** Als App vom Home-Bildschirm geöffnet? (Safari: navigator.standalone, sonst display-mode) */
export const alsWebApp = (): boolean =>
  (typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true) ||
  (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches === true)
const aufAppleMobil = (): boolean =>
  typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

/** Zurück zur Startseite (nur mit Konto – Gäste haben keine) */
function ZurStartseite(): React.JSX.Element | null {
  const ich = window.__schulappsServer
  if (!ich?.angemeldet || ich.quelle === 'gast') return null
  return (
    <Button variant="subtle" component="a" href="/s/" w="fit-content" leftSection={<IconArrowLeft size={16} />} px={4}>
      Startseite
    </Button>
  )
}

interface FruehereErgebnis {
  id: string
  code: string
  titel: string
  datum: number
  frei: boolean
  punkte?: number
  max?: number
  note?: number
  vorlaeufig?: boolean
  figur: string[]
}

/** Eine Kachel der Startseite: farbiger Verlauf, App-Bild, Titel, Zähler, ggf. Fortschritt */
function Kachel(props: {
  href: string
  bild?: string
  symbol?: React.ReactNode
  farbe?: string
  titel: string
  text: string
  zahl?: number
  daten: string
  fortschritt?: number
}): React.JSX.Element {
  const f = props.farbe ?? 'blue'
  return (
    <a
      href={props.href}
      className="sa-kachel"
      data-kachel={props.daten}
      // Farben als Variablen – im Dunkelmodus setzt app.css eine dunkle Fassung ein (03.10.2026)
      style={
        {
          '--k0': `var(--mantine-color-${f}-0)`,
          '--k1': `var(--mantine-color-${f}-1)`,
          '--k2': `var(--mantine-color-${f}-2)`,
          '--k9': `var(--mantine-color-${f}-9)`
        } as React.CSSProperties
      }
    >
      <div className="sa-blase" style={{ background: `var(--mantine-color-${f}-5)` }} />
      <Group wrap="nowrap" gap="md" align="center" style={{ position: 'relative' }}>
        {props.bild ? <Image src={props.bild} alt="" aria-hidden="true" w={64} h={64} fit="contain" /> : props.symbol}
        <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
          <Group gap="xs" wrap="nowrap">
            <Text fw={800} size="lg" c={`var(--mantine-color-${f}-text)`} truncate>
              {props.titel}
            </Text>
            {Boolean(props.zahl) && (
              <Badge color="red" variant="filled" circle size="lg">
                {props.zahl}
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed" lineClamp={2}>
            {props.text}
          </Text>
          {props.fortschritt !== undefined && <Progress value={props.fortschritt * 100} color={f} size="sm" radius="xl" mt={4} />}
        </Stack>
      </Group>
    </a>
  )
}

/**
 * Startseite der Lernenden mit Konto (Etappe 2; neu gestaltet 03.10.2026 – Wunsch der Lehrkraft:
 * „attraktiver als eine bloße Auflistung"). Oben ein Kopf mit Begrüßung nach Tageszeit und
 * schwebenden Formen, darunter „Als Nächstes" (die wichtigste offene Sache mit großem Knopf) und
 * farbige Kacheln mit den App-Bildern und Zählern. Keine Vergleiche mit anderen.
 */
/**
 * Die Seite „Mein Vokabelweg" gibt es nicht mehr (10.10.2026, Option A): alte Links (/s/vw/<reihe>) führen in den
 * Fachordner › Vocabulary der Sprache der Reihe (Schlüssel „reihe|ausgabe|sprache").
 */
const FACH_DER_SPRACHE: Record<string, string> = { en: 'Englisch', fr: 'Französisch', es: 'Spanisch', it: 'Italienisch', la: 'Latein', ru: 'Russisch' }
function VokabelwegUmleitung({ wegKey }: { wegKey: string }): React.JSX.Element {
  useEffect(() => {
    const sprache = wegKey.split('|').pop() ?? ''
    const fach = FACH_DER_SPRACHE[sprache]
    window.location.replace(fach ? `/s/ordner/${encodeURIComponent(fach)}?r=vok` : '/s/lernen')
  }, [wegKey])
  return <Loader />
}

function Startseite(): React.JSX.Element {
  const ich = window.__schulappsServer
  const [tests, setTests] = useState<
    | { code: string; titel: string; abgegeben: boolean; wartend: boolean; fach?: string; erstellt?: string; termin?: string; art?: string; thema?: string }[]
    | null
  >(null)
  const [ergebnisse, setErgebnisse] = useState<FruehereErgebnis[] | null>(null)
  const [aufgaben, setAufgaben] = useState<AufgabeMitFeedback[] | null>(null)
  const [blaetter, setBlaetter] = useState<BlattKurz[] | null>(null)
  const [reihen, setReihen] = useState<{ id: string; titel: string; fortschritt: number; fertig: boolean }[] | null>(null)
  const [vok, setVok] = useState<
    | {
        id: string
        titel: string
        fach?: string
        erstellt?: string
        alt?: boolean
        uebersicht: { faellig: number; sicher: number; gesamt: number; heuteOffen?: number }
      }[]
    | null
  >(null)
  const [gram, setGram] = useState<{ id: string; titel: string; fach?: string; erstellt?: string }[] | null>(null)
  // Partnerarbeit Sprechen (24.10.2026): nur, solange eine läuft
  const [partner, setPartner] = useState<MeinePartnerarbeit[]>([])
  // Klassenspiel der Lehrkraft (02.11.2026): nur, solange eins offen ist – vor allem anderen
  const [klassenspiele, setKlassenspiele] = useState<{ code: string; titel: string; spiel: string; fach: string }[]>([])
  // Lernstand, Begrüßung und Lerntipp (06.10.2026, SchuelerStart.tsx / server/lernstand.ts)
  const [stand, setStand] = useState<LernstandAntwort | null>(null)
  const [standFehlt, setStandFehlt] = useState(false)
  const standLaden = useCallback(
    () =>
      void holen<LernstandAntwort>('/s/api/lernstand').then(
        (d) => (setStand(d), setStandFehlt(false)),
        () => setStandFehlt(true)
      ),
    []
  )
  useEffect(() => standLaden(), [standLaden])
  // Titel und Profilbild für die Begrüßung (10.10.2026, Medaillen und Titel); beim ersten Titel die Form erfragen
  const [titel, setTitel] = useState<TitelKurz | null>(null)
  const [formFrage, setFormFrage] = useState(false)
  useEffect(() => {
    if (ich?.rolle !== 'schueler') return
    void holen<TitelKurz>('/s/api/auszeichnungen/titel').then(
      (t) => (setTitel(t), t.formOffen && !window.__schulappsServer?.vorschau && setFormFrage(true)),
      () => undefined
    )
  }, [ich?.rolle])
  // Neue Freigaben ohne Neuladen (08.10.2026): beim Zurückkehren und jede Minute frisch
  const alleLaden = useCallback(() => {
    void holen<{ listen: NonNullable<typeof vok> }>('/s/api/vokabeln').then(
      (d) => setVok(d.listen ?? []),
      () => setVok([])
    )
    void holen<{ listen: NonNullable<typeof gram> }>('/s/api/grammatik').then(
      (d) => setGram(d.listen ?? []),
      () => setGram([])
    )
    void holen<{ tests: NonNullable<typeof tests> }>('/s/api/tests').then(
      (d) => setTests(d.tests ?? []),
      () => setTests([])
    )
    void holen<{ ergebnisse: FruehereErgebnis[] }>('/s/api/ergebnisse').then(
      (d) => setErgebnisse(d.ergebnisse ?? []),
      () => setErgebnisse([])
    )
    void holen<{ aufgaben: AufgabeMitFeedback[] }>('/s/api/aufgaben').then(
      (d) => setAufgaben(d.aufgaben ?? []),
      () => setAufgaben([])
    )
    void holen<{ blaetter: BlattKurz[] }>('/s/api/blaetter').then(
      (d) => setBlaetter(d.blaetter ?? []),
      () => setBlaetter([])
    )
    void holen<{ reihen: NonNullable<typeof reihen> }>('/s/api/reihen').then(
      (d) => setReihen(d.reihen ?? []),
      () => setReihen([])
    )
    void holen<{ partnerarbeiten: MeinePartnerarbeit[] }>('/s/api/partnerarbeit').then(
      (d) => setPartner(d.partnerarbeiten ?? []),
      () => setPartner([])
    )
    void holen<{ klassenspiele: { code: string; titel: string; spiel: string; fach: string }[] }>('/s/api/klassenspiel/offen').then(
      (d) => setKlassenspiele(d.klassenspiele ?? []),
      () => setKlassenspiele([])
    )
  }, [])
  useEffect(alleLaden, [alleLaden])
  useAuffrischen(() => (alleLaden(), standLaden()))
  // Klassenspiel (02.11.2026): Die Lehrkraft startet es im Unterricht – die Startseite schaut alle 10 s nach, damit das
  // Banner „Mitspielen" ohne Neuladen erscheint
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void holen<{ klassenspiele: { code: string; titel: string; spiel: string; fach: string }[] }>('/s/api/klassenspiel/offen').then(
        (d) => setKlassenspiele(d.klassenspiele ?? []),
        () => undefined
      )
    }, 10_000)
    return () => clearInterval(t)
  }, [])
  // Vokabeln je Sprache (10.10.2026, Option A): aktueller Band und die EINE Runde – gleiche Zahl wie im Ordner und im Tipp
  const konto = ich?.rolle === 'schueler' && ich.quelle !== 'gast'
  const { sprachen } = useSprachstand(undefined, konto)
  const sprachRunde = (sprachen ?? []).find((x) => !x.nurKurse && x.heute.anzahl > 0)
  const offeneTests = tests?.filter((t) => !t.abgegeben) ?? []
  /*
   * Angekündigte Tests (Termin, 10.10.2026): noch nicht gestartet und für einen späteren Tag angekündigt – sie stehen
   * nicht als „startet gleich" vorne, sondern ab 7 Tagen vorher als Übungsanstoß unter „Als Nächstes".
   */
  const heuteTag = tagVon(Date.now())
  const istAngekuendigt = (t: { wartend: boolean; termin?: string }): boolean => Boolean(t.wartend && t.termin && t.termin > heuteTag)
  const jetztTests = offeneTests.filter((t) => !istAngekuendigt(t))
  const angekuendigt = offeneTests.filter((t) => istAngekuendigt(t) && ankuendigungFaellig(t.termin!)).sort((a, b) => a.termin!.localeCompare(b.termin!))
  const offeneAufgaben = aufgaben?.filter((a) => a.offen !== false && a.genutzt < a.runden) ?? []
  const offeneBlaetter = blaetter?.filter((b) => b.offen && b.genutzt < b.runden) ?? []
  const offeneReihen = reihen?.filter((r) => !r.fertig) ?? []
  // Kurse nur aus früheren Schuljahren (`alt`) melden nichts (10.10.2026)
  const faelligeVok = vok?.filter((v) => !v.alt && (v.uebersicht.heuteOffen ?? v.uebersicht.faellig) > 0) ?? []
  // Kurse, die schon in einer Sprachrunde stecken, nicht noch einmal einzeln anbieten (Konten); eigene Listen ohne
  // Lehrwerk (nurKurse) dagegen schon – so gibt es immer einen Weg zum Üben (10.10.2026, Sprachkarte entfallen)
  const inSprachrunde = new Set((sprachen ?? []).filter((x) => !x.nurKurse).flatMap((x) => x.kurse.map((k) => k.id)))
  const kursRunde = faelligeVok.find((v) => !konto || !inSprachrunde.has(v.id))
  /*
   * „Mein Lernraum" (08.10.2026, Befund der Lehrkraft): statt der wachsenden Themenbereiche die fünf neuesten
   * Materialien jeder Art, jedes direkt zu öffnen. Erst wenn alle Listen da sind – sonst springt die Reihenfolge.
   */
  const neueste = useMemo((): NeuesMaterial[] | null => {
    if (!vok || !gram || !tests || !blaetter || !aufgaben) return null
    const zeit = (iso?: string): number => (iso ? Date.parse(iso) || 0 : 0)
    return [
      ...vok.map((v): NeuesMaterial => ({ art: 'vokabeln', titel: v.titel, fach: v.fach, href: `/s/v/${v.id}`, erstellt: zeit(v.erstellt) })),
      ...gram.map((g): NeuesMaterial => ({ art: 'grammatik', titel: g.titel, fach: g.fach, href: `/s/g/${g.id}`, erstellt: zeit(g.erstellt) })),
      ...blaetter.map((b): NeuesMaterial => ({ art: 'blatt', titel: b.titel, fach: b.fach, href: `/s/b/${b.id}`, erstellt: zeit(b.erstellt) })),
      ...tests.map((t): NeuesMaterial => ({ art: 'test', titel: t.titel, fach: t.fach, href: `/s/t/${t.code}`, erstellt: zeit(t.erstellt) })),
      ...aufgaben.map((a): NeuesMaterial => ({ art: 'aufgabe', titel: a.titel, fach: a.fach, href: `/s/a/${a.id}`, erstellt: zeit(a.erstellt) }))
    ]
      .sort((a, b) => b.erstellt - a.erstellt)
      .slice(0, 5)
  }, [vok, gram, tests, blaetter, aufgaben])
  const vorname = (ich?.name ?? '').split(/\s+/)[0]
  // Das Wichtigste zuerst: ein laufender Test, dann die Reihe, dann Blätter und Aufgaben
  // Wohin „Jetzt üben" bei einem angekündigten Test führt: Vokabeln → Runde der Sprache, Grammatik → Fachordner
  const uebenZiel = (t: { fach?: string; art?: string }): { href: string; knopf: string } => {
    const fach = t.fach ? fachAusName(t.fach)?.label ?? t.fach : ''
    const gleich = (x?: string): boolean => Boolean(x && fach && (fachAusName(x)?.label ?? x) === fach)
    if (t.art === 'Vokabeltest') {
      const runde = (sprachen ?? []).find((x) => !x.nurKurse && gleich(x.fach))
      if (runde)
        return {
          href: `/s/ordner/${encodeURIComponent(runde.fach)}?r=vok&uebung=${useDarstellung.getState().d.nurSchreiben ? 'schreiben' : 'runde'}`,
          knopf: 'Jetzt üben'
        }
      const kurs = faelligeVok.find((v) => gleich(v.fach)) ?? vok?.find((v) => !v.alt && gleich(v.fach))
      if (kurs) return { href: `/s/v/${kurs.id}`, knopf: 'Jetzt üben' }
    }
    if (fach && (t.art === 'Vokabeltest' || t.art === 'Grammatiktest')) return { href: `/s/ordner/${encodeURIComponent(fach)}`, knopf: 'Jetzt üben' }
    return { href: '/s/tests', knopf: 'Ansehen' }
  }
  const naechstes: { titel: string; text: string; href: string; knopf: string; farbe: string; fach?: string } | null = klassenspiele[0]
    ? {
        // Klassenspiel läuft gerade im Unterricht (02.11.2026) – vor allem anderen
        fach: klassenspiele[0].fach || undefined,
        titel: `Klassenspiel: ${klassenspiele[0].spiel}`,
        text: 'Deine Lehrkraft hat ein Spiel für die ganze Klasse gestartet.',
        href: `/s/ks/${klassenspiele[0].code}`,
        knopf: 'Mitspielen',
        farbe: 'grape'
      }
    : partner[0]
    ? {
        // Partnerarbeit läuft gerade im Unterricht (24.10.2026) – vor allem anderen
        fach: partner[0].fach,
        titel: `Partnerarbeit ${partner[0].fach}`,
        text: partner[0].modus === 'code' ? 'Sprechen zu zweit – hol dir den Code deines Partners.' : 'Sprechen zu zweit – deine Lehrkraft teilt gleich ein.',
        href: `/s/pa/${partner[0].id}`,
        knopf: 'Beitreten',
        farbe: 'orange'
      }
    : jetztTests[0]
    ? {
        fach: jetztTests[0].fach,
        titel: jetztTests[0].titel,
        text: jetztTests[0].wartend ? 'Dein Test startet gleich.' : 'Ein Test ist für dich offen.',
        href: `/s/t/${jetztTests[0].code}`,
        knopf: 'Zum Test',
        farbe: 'teal'
      }
    : angekuendigt[0]
    ? {
        fach: angekuendigt[0].fach,
        titel: angekuendigt[0].titel,
        text: ankuendigungText({ art: angekuendigt[0].art, termin: angekuendigt[0].termin!, thema: angekuendigt[0].thema }),
        ...uebenZiel(angekuendigt[0]),
        farbe: 'teal'
      }
    : offeneReihen[0]
    ? {
        titel: offeneReihen[0].titel,
        text: `Unterrichtsreihe – ${Math.round(offeneReihen[0].fortschritt * 100)} % geschafft. Weiter geht's!`,
        href: `/s/r/${offeneReihen[0].id}`,
        knopf: 'Weitermachen',
        farbe: 'indigo'
      }
    : sprachRunde
    ? {
        fach: sprachRunde.fach,
        titel: sprachRunde.aktuell ? `${sprachRunde.fach} · ${sprachRunde.aktuell.name}` : sprachRunde.fach,
        text: `${sprachRunde.heute.anzahl} ${sprachRunde.heute.anzahl === 1 ? 'Wort' : 'Wörter'} für heute – ein paar Minuten genügen.`,
        href: `/s/ordner/${encodeURIComponent(sprachRunde.fach)}?r=vok&uebung=${useDarstellung.getState().d.nurSchreiben ? 'schreiben' : 'runde'}`,
        knopf: 'Vokabeln üben',
        farbe: 'grape'
      }
    : kursRunde
    ? {
        fach: kursRunde.fach,
        titel: kursRunde.titel,
        text: `${kursRunde.uebersicht.heuteOffen ?? kursRunde.uebersicht.faellig} Wörter für heute – ein paar Minuten genügen.`,
        href: `/s/v/${kursRunde.id}`,
        knopf: 'Vokabeln üben',
        farbe: 'grape'
      }
    : offeneBlaetter[0]
    ? {
        fach: offeneBlaetter[0].fach,
        titel: offeneBlaetter[0].titel,
        text: offeneBlaetter[0].begonnen ? 'Dein Arbeitsblatt ist angefangen.' : 'Ein neues Arbeitsblatt wartet auf dich.',
        href: `/s/b/${offeneBlaetter[0].id}`,
        knopf: offeneBlaetter[0].begonnen ? 'Weiter ausfüllen' : 'Öffnen',
        farbe: 'blue'
      }
    : offeneAufgaben[0]
    ? {
        fach: offeneAufgaben[0].fach,
        titel: offeneAufgaben[0].titel,
        text: 'Eine Aufgabe mit Feedback ist offen.',
        href: `/s/a/${offeneAufgaben[0].id}`,
        knopf: 'Öffnen',
        farbe: 'green'
      }
    : null
  return (
    <Stack data-startseite gap="lg">
      <style>{STARTSEITE_CSS}</style>
      {ich?.rolle && ich.rolle !== 'schueler' && (
        <Alert color="blue" variant="light" data-lehrkraft-hinweis>
          Du bist als Lehrkraft angemeldet und siehst gerade den Schülerbereich.{' '}
          <Anchor href="/" fw={600}>
            Zur Lehrkraft-Ansicht
          </Anchor>
        </Alert>
      )}
      <TitelFormDialog offen={formFrage} beispiel={titel?.beispiel ?? null} fertig={(k) => (setFormFrage(false), k && setTitel({ ...titel, ...k }))} />
      <Begruessung
        vorname={vorname}
        titel={titel?.anzeige?.text ?? null}
        avatar={titel?.avatar ?? null}
        stand={stand}
        naechstes={naechstes ? { text: naechstes.knopf, href: naechstes.href } : null}
        // EIN Knopf je Runde (10.10.2026): „Als Nächstes" hat ihn, die Begrüßung dann keinen
        ohneKnopf={Boolean(naechstes)}
        // Maskottchen (10.10.2026): Figur der Lehrkraft des Fachs von „Als Nächstes", sonst des Hauptfachs
        figurFach={naechstes?.fach || sprachen?.[0]?.fach || vok?.find((v) => !v.alt)?.fach || null}
        figurAnfragen={konto}
      />
      {/* Erinnerungen zum Üben (10.10.2026, Vorgabe an): einmal freundlich nach der Erlaubnis des Geräts fragen */}
      <ErinnerungenFrage />

      {/* „Als Nächstes" breit, daneben kompakt der Tipp (10.10.2026); am Telefon untereinander, „Als Nächstes" zuerst.
          Die Sprachkarten darunter sind entfallen – die Runde steht unter „Als Nächstes". */}
      {(naechstes || stand?.tipp) && (
        <div className={`sa-start-paar${naechstes && stand?.tipp ? ' zwei' : ''}`} data-start-paar>
          {naechstes && (
            <Paper className="sa-naechstes" withBorder radius="xl" data-naechstes style={{ borderColor: `var(--mantine-color-${naechstes.farbe}-3)` }}>
              <div className="sa-naechstes-reihe">
                <Group gap="md" wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
                  <ThemeIcon size={52} radius="xl" color={naechstes.farbe} className="sa-puls">
                    <IconPlayerPlay size={26} />
                  </ThemeIcon>
                  <div style={{ minWidth: 0 }}>
                    <Text size="xs" tt="uppercase" fw={700} c={`${naechstes.farbe}.7`}>
                      Als Nächstes
                    </Text>
                    <Text fw={700} size="lg" lineClamp={2}>
                      {naechstes.titel}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {naechstes.text}
                    </Text>
                  </div>
                </Group>
                <Button
                  component="a"
                  href={naechstes.href}
                  color={naechstes.farbe}
                  radius="xl"
                  size="md"
                  rightSection={<IconArrowRight size={16} />}
                  className="sa-naechstes-knopf"
                  data-naechstes-knopf
                >
                  {naechstes.knopf}
                </Button>
              </div>
            </Paper>
          )}
          {stand && <TippKarte stand={stand} gelesen={() => void senden('/s/api/lernstand/gelesen', {}).then(standLaden, () => undefined)} />}
        </div>
      )}

      {stand ? <Lernstand stand={stand} neueste={neueste} /> : standFehlt && <MeinLernraum neueste={neueste} />}

      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
        <Kachel
          href="/s/tests"
          bild={bildOnlinetest}
          farbe="teal"
          titel="Onlinetest"
          daten="tests"
          zahl={jetztTests.length}
          text={
            tests === null
              ? '…'
              : jetztTests.length
              ? `${jetztTests.length} offene${jetztTests.length === 1 ? 'r' : ''} Test${jetztTests.length === 1 ? '' : 's'}`
              : offeneTests.length
              ? `${offeneTests.length} Test${offeneTests.length === 1 ? '' : 's'} angekündigt`
              : 'Code eingeben oder QR-Code scannen'
          }
        />
        {partner.map((p) => (
          <Kachel
            key={p.id}
            href={`/s/pa/${p.id}`}
            symbol={<IconUsers size={56} stroke={1.4} />}
            farbe="orange"
            titel={`Partnerarbeit ${p.fach}`}
            daten="partnerarbeit"
            zahl={1}
            text={p.gruppengroesse === 3 ? 'Sprechen zu dritt – jetzt beitreten' : 'Sprechen zu zweit – jetzt beitreten'}
          />
        ))}
        {Boolean(reihen?.length) && (
          <Kachel
            href="/s/reihen"
            bild={bildReihe}
            farbe="indigo"
            titel="Unterrichtsreihen"
            daten="reihen"
            zahl={offeneReihen.length}
            text={`${reihen!.length} Reihe${reihen!.length === 1 ? '' : 'n'} – Schritt für Schritt`}
            fortschritt={offeneReihen[0]?.fortschritt}
          />
        )}
        <Kachel
          href="/s/blaetter"
          bild={bildArbeitsblatt}
          farbe="blue"
          titel="Arbeitsblätter"
          daten="blaetter"
          zahl={offeneBlaetter.length}
          fortschritt={(() => {
            // Anteil der (mindestens teilweise) erledigten Aufgaben in den offenen Blättern
            const mit = offeneBlaetter.filter((b) => b.stand?.aufgaben)
            const alle = mit.reduce((s, b) => s + (b.stand?.aufgaben ?? 0), 0)
            return alle ? mit.reduce((s, b) => s + (b.stand?.gruen ?? 0) + (b.stand?.gelb ?? 0), 0) / alle : undefined
          })()}
          text={
            blaetter === null
              ? '…'
              : blaetter.length
              ? `${offeneBlaetter.length} offen · ${blaetter.length - offeneBlaetter.length} erledigt`
              : 'Noch keine Arbeitsblätter'
          }
        />
        <Kachel
          href="/s/aufgaben"
          bild={bildRueckmeldung}
          farbe="green"
          titel="Rückmeldung"
          daten="aufgaben"
          zahl={offeneAufgaben.length}
          text={
            aufgaben === null
              ? '…'
              : aufgaben.length
              ? `${offeneAufgaben.length} offen · ${aufgaben.length - offeneAufgaben.length} erledigt`
              : 'Noch keine Aufgaben mit Feedback'
          }
        />
        <Kachel
          href="/s/ergebnisse"
          bild={bildErgebnisse}
          farbe="orange"
          titel="Meine Ergebnisse"
          daten="ergebnisse"
          text={
            ergebnisse === null
              ? '…'
              : ergebnisse.length
              ? `${ergebnisse.length} Test${ergebnisse.length === 1 ? '' : 's'} – zuletzt ${ergebnisse[0].titel}`
              : 'Noch keine Ergebnisse'
          }
        />
      </SimpleGrid>
    </Stack>
  )
}

const STARTSEITE_CSS = `
@keyframes sa-pulsieren { 0%,100% { box-shadow: 0 0 0 0 rgba(76,110,245,0.35) } 50% { box-shadow: 0 0 0 10px rgba(76,110,245,0) } }
/* Einmal pulsieren (Animation unter 2 s, 06.10.2026) */
.sa-puls { animation: sa-pulsieren 1.6s ease-out 1; }
html.sa-ruhig .sa-puls { animation: none; }
.sa-naechstes { background: var(--mantine-color-body); }
/* „Als Nächstes" + Tipp nebeneinander (10.10.2026): links breit, rechts der Tipp kompakt; schmal untereinander */
.sa-start-paar { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: stretch; }
@media (min-width: 701px) { .sa-start-paar.zwei { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
/* Gleichmäßig zu den übrigen Kästen der Seite (10.10.2026): gleiche Breite, Höhe, Rundung und Innenabstand */
.sa-start-paar > .sa-naechstes, .sa-start-paar > .sl-tipp { height: 100%; border-radius: 22px; padding: 18px; }
/* Als Nächstes (10.10.2026, Befund: am Telefon stand nur „Voka…"): Knopf neben dem Text, wenn Platz ist, sonst darunter in voller Breite – nie abgeschnitten */
.sa-naechstes-reihe { display: flex; flex-direction: column; align-items: stretch; gap: 12px; }
/* Knopf immer UNTER dem Text (10.10.2026, Befund der Lehrkraft am Tablet: rechts daneben sah es seltsam aus) */
.sa-naechstes-knopf { flex: none; align-self: flex-start; margin-left: 68px; }
.sa-naechstes-knopf .mantine-Button-label { overflow: visible; white-space: nowrap; }
@media (max-width: 560px) { .sa-naechstes-knopf { width: 100%; margin-left: 0; align-self: stretch; } }
.sa-kachel { position: relative; overflow: hidden; display: block; text-decoration: none; color: inherit; border-radius: 22px; padding: 18px;
  transition: transform .18s ease, box-shadow .18s ease; min-height: 128px;
  background: linear-gradient(140deg, var(--k0) 0%, var(--k1) 100%); border: 1px solid var(--k2); }
[data-mantine-color-scheme='dark'] .sa-kachel {
  background: linear-gradient(140deg, var(--mantine-color-dark-6) 0%, color-mix(in srgb, var(--k9) 45%, var(--mantine-color-dark-6)) 100%);
  border-color: color-mix(in srgb, var(--k9) 60%, var(--mantine-color-dark-4)); }
[data-mantine-color-scheme='dark'] .sa-kachel:hover { box-shadow: 0 12px 26px rgba(0,0,0,0.45); }
.sa-kachel:hover, .sa-kachel:focus-visible { transform: translateY(-3px); box-shadow: 0 12px 26px rgba(0,0,0,0.12); }
.sa-kachel img { transition: transform .25s ease; }
.sa-kachel:hover img { transform: rotate(-6deg) scale(1.06); }
.sa-blase { position: absolute; right: -30px; bottom: -40px; width: 140px; height: 140px; border-radius: 50%; opacity: 0.18; }
@media (prefers-reduced-motion: reduce) { .sa-puls { animation: none } .sa-kachel, .sa-kachel img { transition: none } }
`

const datumText = (ms: number): string => new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })

/** Frühere Ergebnisse (nur mit Konto) */
function ErgebnisListe(): React.JSX.Element {
  const [liste, setListe] = useState<FruehereErgebnis[] | null>(null)
  useEffect(() => {
    void holen<{ ergebnisse: FruehereErgebnis[] }>('/s/api/ergebnisse').then(
      (d) => setListe(d.ergebnisse ?? []),
      () => setListe([])
    )
  }, [])
  return (
    <Stack data-ergebnisliste>
      <ZurStartseite />
      <Title order={3}>Meine Ergebnisse</Title>
      {!liste && <Loader />}
      {liste?.length === 0 && <Text c="dimmed">Sobald du einen Onlinetest abgegeben hast, steht er hier.</Text>}
      {liste?.map((e) => (
        <Card key={e.id} withBorder padding="md" component="a" href={`/s/e/${e.id}`} style={{ textDecoration: 'none', color: 'inherit' }} data-ergebnis-eintrag>
          <Group justify="space-between" wrap="nowrap">
            <div>
              <Text fw={600}>{e.titel}</Text>
              <Text size="sm" c="dimmed">
                {datumText(e.datum)}
              </Text>
            </div>
            {e.frei && e.vorlaeufig ? (
              <Badge variant="light" color="yellow" data-ergebnis-in-pruefung>
                wird noch geprüft
              </Badge>
            ) : e.frei ? (
              <Stack gap={0} align="end">
                <Badge size="lg" variant="light">
                  Note {e.note}
                </Badge>
                <Text size="xs" c="dimmed">
                  {e.punkte} / {e.max} P.
                </Text>
              </Stack>
            ) : (
              <Badge variant="light" color="gray">
                noch nicht freigegeben
              </Badge>
            )}
          </Group>
        </Card>
      ))}
    </Stack>
  )
}

/** Ein früheres Ergebnis ansehen */
function ErgebnisRueckblick({ id }: { id: string }): React.JSX.Element {
  const [e, setE] = useState<FruehereErgebnis | null | undefined>(undefined)
  useEffect(() => {
    void holen<{ ergebnisse: FruehereErgebnis[] }>('/s/api/ergebnisse').then(
      (d) => setE(d.ergebnisse?.find((x) => x.id === id) ?? null),
      () => setE(null)
    )
  }, [id])
  if (e === undefined) return <Loader />
  if (e === null) return <Alert color="orange">Dieses Ergebnis gibt es nicht.</Alert>
  return (
    <Stack>
      <Button variant="subtle" component="a" href="/s/ergebnisse" w="fit-content" leftSection={<IconArrowLeft size={16} />} px={4}>
        Meine Ergebnisse
      </Button>
      <ErgebnisAnsicht code={e.code} t={{ id: e.id, figur: e.figur }} grund="" rueckblick={{ titel: e.titel, datum: e.datum }} />
    </Stack>
  )
}

/** Aufgaben mit Feedback als eigene Seite */
function AufgabenSeite(): React.JSX.Element {
  return (
    <Stack>
      <ZurStartseite />
      <Title order={3}>Rückmeldung</Title>
      <AufgabenListe leer="Gerade ist keine Aufgabe mit Feedback für dich freigegeben." />
    </Stack>
  )
}

interface BlattKurz {
  id: string
  titel: string
  offen: boolean
  feedback: boolean
  runden: number
  genutzt: number
  begonnen: boolean
  fach?: string
  /** Freigabe (ISO) – für „Mein Lernraum" auf der Startseite */
  erstellt?: string
  /** Ampeln der Aufgaben (mit Feedback je Aufgabe, 05.10.2026) */
  stand?: { gruen: number; gelb: number; aufgaben: number }
}

/** Balken der eigenen Aufgaben: treffend (grün), teilweise (gelb), noch offen (rot) */
function AufgabenBalken({ stand }: { stand: NonNullable<BlattKurz['stand']> }): React.JSX.Element | null {
  if (!stand.aufgaben) return null
  return (
    <FortschrittsBalken
      gesamt={stand.aufgaben}
      hoehe={14}
      teile={[
        { wert: stand.gruen, farbe: 'green', wort: 'treffend' },
        { wert: stand.gelb, farbe: 'yellow', wort: 'teilweise' },
        { wert: Math.max(0, stand.aufgaben - stand.gruen - stand.gelb), farbe: 'red', wort: 'noch offen' }
      ]}
    />
  )
}

/** Freigegebene Arbeitsblätter (Etappe 5) */
function BlaetterSeite(): React.JSX.Element {
  const [liste, setListe] = useState<BlattKurz[] | null>(null)
  useEffect(() => {
    void holen<{ blaetter: BlattKurz[] }>('/s/api/blaetter').then(
      (d) => setListe(d.blaetter ?? []),
      () => setListe([])
    )
  }, [])
  return (
    <Stack data-blaetter>
      <ZurStartseite />
      <Title order={3}>Arbeitsblätter</Title>
      {!liste && <Loader />}
      {liste?.length === 0 && <Text c="dimmed">Gerade ist kein Arbeitsblatt für dich freigegeben.</Text>}
      {liste?.map((b) => (
        <Card key={b.id} withBorder padding="md">
          <Group justify="space-between" wrap="nowrap">
            <div>
              <Text fw={600}>{b.titel}</Text>
              <Text size="sm" c="dimmed">
                {!b.offen ? 'abgeschlossen' : b.genutzt ? `${b.genutzt}× eingereicht` : b.begonnen ? 'angefangen' : 'neu'}
                {b.feedback ? ' · mit Feedback' : ''}
              </Text>
              {b.stand && (
                <div style={{ maxWidth: 320, marginTop: 4 }}>
                  <AufgabenBalken stand={b.stand} />
                </div>
              )}
            </div>
            <Button component="a" href={`/s/b/${b.id}`} variant={!b.offen || b.genutzt >= b.runden ? 'light' : 'filled'} data-blatt-oeffnen>
              {!b.offen || b.genutzt >= b.runden ? 'Ansehen' : b.begonnen ? 'Weiter' : 'Öffnen'}
            </Button>
          </Group>
        </Card>
      ))}
    </Stack>
  )
}

/** Ein Code kann zu einem Test oder zu einer Aufgabe mit Feedback gehören (Etappe 4) */
/**
 * Stand einer Grammatik auf der Startkarte (08.10.2026, abgestimmt): „Noch 23 von 40 Übungen nicht bearbeitet",
 * darunter „heute dran: 10 · 12 sicher"; alles bearbeitet: „✓ Alle Übungen bearbeitet – heute noch 4 Wiederholungen".
 */
/**
 * Stand einer Grammatik im Lernraum und Regal. Etappen (20.10.2026, abgestimmt – shared/grammatikEtappen.ts): statt
 * „Noch 190 von 196 Übungen" die aktuelle Etappe („Etappe Bilden · noch 5 von 8") und wie viele Etappen geschafft sind.
 */
export function GrammatikStand({
  u
}: {
  u: {
    gesamt: number
    sicher: number
    heuteOffen?: number
    unbearbeitet?: number
    etappen?: { geschafft: number; gesamt: number; aktuell: { name: string; offen: number; gesamt: number } | null; offen: number }
  }
}): React.JSX.Element {
  const offen = u.unbearbeitet ?? 0
  const heute = u.heuteOffen ?? 0
  const e = u.etappen
  const alleGeschafft = Boolean(e && e.gesamt && e.geschafft >= e.gesamt)
  return (
    <>
      <Text size="sm" fw={600} c={offen ? 'orange' : heute ? 'grape' : 'teal'} data-grammatik-offen={offen}>
        {e?.aktuell && e.aktuell.offen
          ? `Etappe ${e.aktuell.name} · noch ${e.aktuell.offen} von ${e.aktuell.gesamt}`
          : offen && !e
          ? `Noch ${offen} von ${u.gesamt} Übungen nicht bearbeitet`
          : heute
          ? `✓ ${alleGeschafft ? 'Alle Etappen geschafft' : 'Etappe geschafft'} – heute noch ${heute} ${heute === 1 ? 'Wiederholung' : 'Wiederholungen'}`
          : alleGeschafft
          ? '✓ Alle Etappen geschafft'
          : '✓ Für heute geschafft'}
      </Text>
      <Text size="sm" c="dimmed">
        {[offen && heute ? `heute dran: ${heute}` : '', e?.gesamt ? `${e.geschafft} von ${e.gesamt} Etappen` : '', `${u.sicher} sicher`]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </>
  )
}

/**
 * Einen eingegebenen oder gescannten Code öffnen. Antwort false: Den Code kennt der Server nicht (09.10.2026) – dann
 * meldet die Code-Seite das, statt (wie vorher) auf die Test-Seite mit „Wie heißt du?" zu springen.
 */
async function oeffneCode(roh: string): Promise<boolean> {
  const code = roh.trim().toUpperCase()
  const geh = (ziel: string): boolean => (window.location.assign(ziel), true)
  // Einladungscode einer Spielrunde (sechs Ziffern, 08.10.2026)
  if (/^\d{6}$/.test(code)) {
    const spiel = await holen<{ code: string }>(`/s/api/spiel/zugang?code=${code}`).catch(() => null)
    if (spiel?.code) return geh(`/s/sp/${spiel.code}`)
    // Klassenspiel der Lehrkraft (02.11.2026)
    const klasse = await holen<{ code: string }>(`/s/api/klassenspiel/zugang?code=${code}`).catch(() => null)
    if (klasse?.code) return geh(`/s/ks/${klasse.code}`)
  }
  // Persönlicher Anmeldecode vom Zettel der Lehrkraft (8 Zeichen, 08.10.2026): meldet an und öffnet die Vokabeln
  if (code.length === 8) {
    const a = await senden<{ id: string; anzahl: number }>('/s/api/vokabeln/anmelden', { code }).catch(() => null)
    if (a) return geh(a.id ? `/s/v/${a.id}` : '/s/')
  }
  const aufgabe = await holen<{ id: string }>(`/s/api/aufgabe/zugang?code=${encodeURIComponent(code)}`).catch(() => null)
  if (aufgabe?.id) return geh(`/s/f/${code}`)
  const blatt = await holen<{ id: string }>(`/s/api/blatt/zugang?code=${encodeURIComponent(code)}`).catch(() => null)
  if (blatt?.id) return geh(`/s/w/${code}`)
  const reihe = await holen<{ id: string }>(`/s/api/reihe/zugang?code=${encodeURIComponent(code)}`).catch(() => null)
  if (reihe?.id) return geh(`/s/rq/${code}`)
  const vok = await holen<{ id: string }>(`/s/api/vokabeln/zugang?code=${encodeURIComponent(code)}`).catch(() => null)
  if (vok?.id) return geh(`/s/vt/${code}`)
  const gram = await holen<{ id: string }>(`/s/api/grammatik/zugang?code=${encodeURIComponent(code)}`).catch(() => null)
  if (gram?.id) return geh(`/s/gt/${code}`)
  // Zuletzt der Onlinetest – nur, wenn es ihn gibt (ohne Antwort, z. B. Netz weg: trotzdem hin, die Seite meldet sich)
  const test = await holen<{ bekannt?: boolean }>(`/s/api/zugang?code=${encodeURIComponent(code)}`).catch(() => null)
  if (test?.bekannt === false) return false
  return geh(`/s/t/${code}`)
}

const BEITRITT = {
  aufgabe: {
    zugang: '/s/api/aufgabe/zugang',
    gast: '/s/api/aufgabe/gast',
    ziel: (id: string) => `/s/a/${id}`,
    seite: (c: string) => `/s/f/${c}`,
    art: 'Aufgabe mit Feedback'
  },
  blatt: {
    zugang: '/s/api/blatt/zugang',
    gast: '/s/api/blatt/gast',
    ziel: (id: string) => `/s/b/${id}`,
    seite: (c: string) => `/s/w/${c}`,
    art: 'Arbeitsblatt'
  },
  reihe: {
    zugang: '/s/api/reihe/zugang',
    gast: '/s/api/reihe/gast',
    ziel: (id: string) => `/s/r/${id}`,
    seite: (c: string) => `/s/rq/${c}`,
    art: 'Unterrichtsreihe'
  }
}

/** Aufgabe mit Feedback bzw. Arbeitsblatt per QR-Code/Code: Gäste geben ihren Namen ein, Lernende mit Konto kommen gleich hinein */
function Beitritt({ code, art }: { code: string; art: keyof typeof BEITRITT }): React.JSX.Element {
  const w = BEITRITT[art]
  const [info, setInfo] = useState<{ id: string; titel: string; gaeste: boolean; dabei: boolean; spitzname?: boolean } | null | undefined>(undefined)
  // Geplante Freischaltung (09.10.2026): beitreten ja, dann den Zeitpunkt nennen
  const geplant = useRef<{ ab: number; titel: string } | null>(null)
  const [wartet, setWartet] = useState<{ ab: number; titel: string } | null>(null)
  const hinein = useCallback(
    (id: string): void => {
      if (geplant.current && geplant.current.ab > Date.now()) return setWartet(geplant.current)
      window.location.assign(w.ziel(id))
    },
    [w]
  )
  const [name, setName] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const ich = window.__schulappsServer
  // Direkt hinein nur mit Schülerkonto. Eine angemeldete Lehrkraft (z. B. am Handy, 03.10.2026) bekam
  // sonst nur die Meldung „Bitte Vorname … eingeben" – ohne Feld. Sie sieht jetzt das Namensfeld.
  const mitKonto = Boolean(ich?.angemeldet && ich.quelle !== 'gast' && ich.rolle === 'schueler')
  const lehrkraft = Boolean(ich?.angemeldet && (ich.rolle === 'lehrkraft' || ich.rolle === 'admin'))
  const beitreten = useCallback(
    async (mitName?: string): Promise<void> => {
      setLaeuft(true)
      setFehler('')
      try {
        const r = await senden<{ id: string }>(w.gast, { code, ...(mitName ? { name: mitName } : {}) })
        hinein(r.id)
        setLaeuft(false)
      } catch (e) {
        setFehler(e instanceof Error ? e.message : String(e))
        setLaeuft(false)
      }
    },
    [code, w, hinein]
  )
  useEffect(() => {
    void holen<{ id: string; titel: string; gaeste: boolean; dabei: boolean; geplantAb?: number; spitzname?: boolean }>(
      `${w.zugang}?code=${encodeURIComponent(code)}`
    ).then(
      (d) => {
        geplant.current = d.geplantAb ? { ab: d.geplantAb, titel: d.titel } : null
        if (d.dabei) return hinein(d.id)
        if (mitKonto) return void beitreten()
        // Mit IServ und zugelassenen Spitznamen (03.12.2026): Wahl IServ oder Spitzname statt sofort zur Anmeldung
        if (!d.gaeste && !d.spitzname) return window.location.assign(`/anmelden?ziel=${encodeURIComponent(w.seite(code))}`)
        setInfo(d)
      },
      () => setInfo(null)
    )
  }, [code, mitKonto, beitreten, w, hinein])
  if (wartet) return <FreischaltungHinweis ab={wartet.ab} titel={wartet.titel} art={w.art} />
  if (info === null) return <CodeUnbekannt />
  if (!info)
    return fehler ? (
      <Alert color="red">{fehler}</Alert>
    ) : (
      <Center py="xl">
        <Loader />
      </Center>
    )
  if (!info.gaeste && info.spitzname)
    return (
      <SpitznameEintritt
        art={w.art}
        titel={info.titel}
        code={code}
        seite={w.seite(code)}
        gast={w.gast}
        weiter={(a) => (a && typeof a.id === 'string' ? hinein(a.id) : window.location.reload())}
      />
    )
  const gueltig = /^\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*)? \p{L}{1,3}\.?$/u.test(name.trim().replace(/\s+/g, ' '))
  return (
    <Card withBorder padding="lg" data-feedback-beitritt>
      <Text c="dimmed" size="sm">
        {w.art}
      </Text>
      <Title order={3} mb="md">
        {info.titel}
      </Title>
      {lehrkraft && (
        <Alert color="blue" mb="md" data-lehrkraft-hinweis>
          Mit einem Lehrkraft-Konto angemeldet. Die Abgaben stehen in der App „
          {art === 'blatt' ? 'Freigegebene Blätter' : art === 'reihe' ? 'Laufende Unterrichtsreihen' : 'Rückmeldung'}". Zum Ausprobieren wie ein Gast einen
          Namen eingeben – das Gerät ist danach als Gast angemeldet, die Anmeldung als Lehrkraft endet hier.
        </Alert>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (gueltig && !laeuft) void beitreten(name)
        }}
      >
        <TextInput
          label="Wie heißt du?"
          description="Vorname und Anfangsbuchstabe des Nachnamens, z. B. „Anna K.“"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          size="md"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-gastname
        />
        {fehler && (
          <Alert color="red" mt="sm">
            {fehler}
          </Alert>
        )}
        <Button type="submit" mt="md" fullWidth size="md" disabled={!gueltig} loading={laeuft}>
          Weiter
        </Button>
      </form>
    </Card>
  )
}

/**
 * Startseite für Gäste (per QR-Code dabei, ohne Konto), 03.10.2026: Befund der Lehrkraft – nach dem
 * Zurück aus dem Vokabeltraining landete man in der Test-Code-Seite statt bei den eigenen Materialien.
 * Zeigt Vokabeltrainings und Arbeitsblätter dieses Gastzugangs, dazu „Mit Code öffnen" und Abmelden.
 */
function GastStart(): React.JSX.Element {
  const [vok, setVok] = useState<
    | {
        id: string
        titel: string
        fach: string
        uebersicht: {
          gesamt: number
          neu: number
          sicher: number
          faellig: number
          heuteGeuebt?: number
          heuteOffen?: number
          unbearbeitet?: number
          etappen?: { geschafft: number; gesamt: number; aktuell: { name: string; offen: number; gesamt: number } | null; offen: number }
        }
        g?: boolean
      }[]
    | null
  >(null)
  const [blaetter, setBlaetter] = useState<BlattKurz[] | null>(null)
  const gastLaden = useCallback(() => {
    // Grammatiktraining (06.10.2026) in derselben Liste – Kennzeichen g
    void Promise.all([
      holen<{ listen: NonNullable<typeof vok> }>('/s/api/vokabeln').then(
        (d) => d.listen ?? [],
        () => []
      ),
      holen<{ listen: NonNullable<typeof vok> }>('/s/api/grammatik').then(
        (d) => (d.listen ?? []).map((x) => ({ ...x, g: true })),
        () => []
      )
    ]).then(([v, g]) => setVok([...v, ...g]))
    void holen<{ blaetter: BlattKurz[] }>('/s/api/blaetter').then(
      (d) => setBlaetter(d.blaetter ?? []),
      () => setBlaetter([])
    )
  }, [])
  useEffect(gastLaden, [gastLaden])
  // Neue Freigaben ohne Neuladen (08.10.2026)
  useAuffrischen(gastLaden)
  const name = window.__schulappsServer?.name
  const leer = vok?.length === 0 && blaetter?.length === 0
  return (
    <Stack data-gast-start>
      <div>
        <Title order={3}>Meine Materialien</Title>
        {name && (
          <Text c="dimmed" size="sm">
            Angemeldet als {name}
          </Text>
        )}
      </div>
      {(!vok || !blaetter) && <Loader />}
      {vok?.map((v) => (
        <Card
          key={`${v.g ? 'g' : 'v'}${v.id}`}
          withBorder
          padding="md"
          radius="lg"
          component="a"
          href={`${v.g ? '/s/g/' : '/s/v/'}${v.id}`}
          style={{ textDecoration: 'none', borderLeft: `4px solid ${fachFarbeAus(v.fach, undefined) ?? '#ea580c'}` }}
          data-gast-vokabeln={v.g ? 'grammatik' : ''}
        >
          <Group justify="space-between" wrap="nowrap">
            <div>
              <Text size="xs" c="dimmed">
                {v.g ? 'Grammatiktraining' : 'Vokabeltraining'} · {v.fach}
              </Text>
              <Text fw={700}>{v.titel}</Text>
              {/* Grammatik (08.10.2026, abgestimmt): offene Übungen statt „Wörter" */}
              {v.g && v.uebersicht.unbearbeitet !== undefined && <GrammatikStand u={v.uebersicht} />}
              {/* Motivierender Stand statt nur „0 von 127 sicher" (08.10.2026): heute noch etwas zu tun? */}
              {!v.g && v.uebersicht.heuteOffen !== undefined && (
                <Text size="sm" fw={600} c={v.uebersicht.heuteOffen ? 'orange' : 'teal'} data-heute-offen={v.uebersicht.heuteOffen}>
                  {v.uebersicht.heuteOffen
                    ? `Heute noch ${v.uebersicht.heuteOffen} ${v.uebersicht.heuteOffen === 1 ? 'Wort' : 'Wörter'} üben${
                        v.g ? '' : ' – dann sind die Spiele frei'
                      }`
                    : '✓ Für heute geschafft'}
                </Text>
              )}
              {!v.g && (
                <Text size="sm" c="dimmed">
                  {[
                    v.uebersicht.heuteGeuebt ? `heute geübt: ${v.uebersicht.heuteGeuebt}` : '',
                    `${v.uebersicht.gesamt - v.uebersicht.neu} von ${v.uebersicht.gesamt} kennengelernt`,
                    `${v.uebersicht.sicher} sicher`
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              )}
            </div>
            <Button color={fachFarbeAus(v.fach, undefined) ?? 'orange'} radius="xl" component="span" style={{ flex: 'none' }}>
              Üben
            </Button>
          </Group>
        </Card>
      ))}
      {blaetter?.map((b) => (
        <Card
          key={b.id}
          withBorder
          padding="md"
          radius="lg"
          component="a"
          href={`/s/b/${b.id}`}
          style={{ textDecoration: 'none', borderLeft: '4px solid #228be6' }}
          data-gast-blatt
        >
          <Group justify="space-between" wrap="nowrap">
            <div>
              <Text size="xs" c="dimmed">
                Arbeitsblatt
              </Text>
              <Text fw={700}>{b.titel}</Text>
            </div>
            <Button variant="light" radius="xl" component="span">
              {!b.offen || b.genutzt >= b.runden ? 'Ansehen' : b.begonnen ? 'Weiter' : 'Öffnen'}
            </Button>
          </Group>
        </Card>
      ))}
      {leer && <Text c="dimmed">Hier erscheint, was über einen Code geöffnet wurde.</Text>}
      <Uebersicht ohneZurueck />
      <GastAbmelden />
    </Stack>
  )
}

function GastAbmelden(): React.JSX.Element {
  return (
    <Card withBorder padding="md" radius="lg">
      <Text size="sm" mb="xs">
        Auf einem fremden oder geteilten Gerät: abmelden. Beim Vokabeltraining geht es danach mit Name und persönlichem Code weiter.
      </Text>
      <Button variant="default" leftSection={<IconLogout size={14} />} onClick={() => void abmelden('/s/')} data-gast-abmelden>
        Abmelden
      </Button>
    </Card>
  )
}

function Uebersicht({ ohneZurueck = false }: { ohneZurueck?: boolean } = {}): React.JSX.Element {
  const [tests, setTests] = useState<{ code: string; titel: string; zeitMin: number; abgegeben: boolean; wartend: boolean; termin?: string }[] | null>(null)
  const [code, setCode] = useState('')
  const [scannen, setScannen] = useState(false)
  // Ohne Anmeldung (Beitritt mit Namen): nur Code eingeben oder scannen
  const angemeldet = Boolean(window.__schulappsServer?.angemeldet)
  // Schon angemeldet (z. B. per Code vom Zettel): ein kleiner Knopf statt des großen Feldes (08.10.2026)
  const [codeOffen, setCodeOffen] = useState(!angemeldet)
  // Unbekannter Code (09.10.2026): Meldung am Feld statt Namensabfrage auf der Test-Seite
  const [unbekannt, setUnbekannt] = useState(false)
  const [sucht, setSucht] = useState(false)
  const oeffnen = useCallback(async (c: string): Promise<void> => {
    if (c.length < 4) return
    setSucht(true)
    setUnbekannt(false)
    const ok = await oeffneCode(c)
    if (ok) return
    setSucht(false)
    setCode(c.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    setCodeOffen(true)
    setUnbekannt(true)
  }, [])
  // Code von der Startseite (Anmeldeseite „Mit Code öffnen", ohne Skript: /s/?code=…) gleich öffnen
  useEffect(() => {
    const such = new URLSearchParams(window.location.search)
    const c = (such.get('code') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (c.length >= 4) {
      window.history.replaceState(null, '', window.location.pathname)
      void oeffneCode(c).then((ok) => {
        if (ok) return
        // Von der Anmeldeseite: die Meldung dort am Codefeld zeigen (09.10.2026)
        if (such.get('von') === 'anmelden') return window.location.replace(`/anmelden?unbekannt=1&code=${encodeURIComponent(c)}`)
        setCode(c)
        setCodeOffen(true)
        setUnbekannt(true)
      })
    }
  }, [])
  useEffect(() => {
    if (!angemeldet) return setTests([])
    void holen<{ tests: typeof tests }>('/s/api/tests')
      .then((d) => setTests(d.tests ?? []))
      .catch(() => setTests([]))
  }, [angemeldet])
  return (
    <Stack>
      {!ohneZurueck && <ZurStartseite />}
      {!codeOffen ? (
        <Group gap="xs">
          <Button variant="light" size="sm" radius="xl" onClick={() => setCodeOffen(true)} data-weiterer-code>
            Weiteren Code eingeben
          </Button>
          <Button variant="subtle" size="sm" radius="xl" onClick={() => setScannen(true)} data-code-scannen>
            QR-Code scannen
          </Button>
          {scannen && <CodeScanner schliessen={() => setScannen(false)} gefunden={(c) => void oeffnen(c)} />}
        </Group>
      ) : (
        <Card withBorder padding="lg">
          <Title order={4} mb="xs">
            Mit Code öffnen
          </Title>
          {/* Formular: Enter bestätigt (09.10.2026) */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!sucht) void oeffnen(code)
            }}
          >
            <Group align="end">
              <TextInput
                style={{ flex: 1 }}
                label="Code (steht an der Tafel oder du hast ihn von deiner Lehrkraft erhalten)"
                description="für Test, Arbeitsblatt oder Vokabeln"
                value={code}
                onChange={(e) => {
                  setCode(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  setUnbekannt(false)
                }}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                size="md"
                error={unbekannt ? CODE_UNBEKANNT : undefined}
                data-code-feld
              />
              <Button type="submit" size="md" disabled={code.length < 4} loading={sucht} data-code-oeffnen>
                Öffnen
              </Button>
            </Group>
          </form>
          {unbekannt && (
            <Text size="sm" c="dimmed" mt={6} data-code-unbekannt>
              Stimmt der Code, ist die Freigabe vielleicht schon beendet – dann bei der Lehrkraft nachfragen.
            </Text>
          )}
          <Button mt="sm" variant="light" fullWidth size="md" onClick={() => setScannen(true)} data-code-scannen>
            QR-Code scannen
          </Button>
          {scannen && <CodeScanner schliessen={() => setScannen(false)} gefunden={(c) => void oeffnen(c)} />}
        </Card>
      )}
      {aufAppleMobil() && !alsWebApp() && (
        <Alert variant="light" color="blue" data-home-tipp>
          Tipp: Über „Teilen“ › „Zum Home-Bildschirm“ wird der Onlinetest zur App. Dort dann „QR-Code scannen“ nutzen – die Kamera-App öffnet sonst immer
          Safari.
        </Alert>
      )}
      {angemeldet && !ohneZurueck && <Title order={4}>Offene Tests</Title>}
      {!tests && <Loader />}
      {angemeldet && !ohneZurueck && tests?.length === 0 && <Text c="dimmed">Gerade ist kein Test für dich freigegeben.</Text>}
      {tests?.map((t) => (
        <Card key={t.code} withBorder padding="md">
          <Group justify="space-between">
            <div>
              <Text fw={600}>{t.titel}</Text>
              <Text size="sm" c="dimmed" data-test-status={testStatusText(t) ? 'angekuendigt' : undefined}>
                {testStatusText(t) ?? `${t.zeitMin} Minuten${t.wartend ? ' · startet gleich' : ''}`}
              </Text>
            </div>
            {t.abgegeben ? (
              <Button component="a" variant="light" color="green" href={`/s/t/${t.code}`}>
                Ergebnis
              </Button>
            ) : (
              <Button component="a" href={`/s/t/${t.code}`}>
                Öffnen
              </Button>
            )}
          </Group>
        </Card>
      ))}
    </Stack>
  )
}

/** Figur des Tests (Maskottchen), falls die Lehrkraft sie eingeschaltet hat */
function Figur({ code, posen, pose, h }: { code: string; posen: string[]; pose: 'winkend' | 'jubelnd'; h: number }): React.JSX.Element | null {
  if (!posen.includes(pose)) return null
  return <Image src={`/s/api/figur/${code}/${pose}`} alt="" aria-hidden="true" h={h} w="auto" fit="contain" data-figur={pose} />
}

/** Ohne IServ: Vorname + Anfangsbuchstabe des Nachnamens */
function NameEingeben({ code, fertig }: { code: string; fertig: () => void }): React.JSX.Element {
  const [name, setName] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const gueltig = /^\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*)? \p{L}{1,3}\.?$/u.test(name.trim().replace(/\s+/g, ' '))
  // Test nur mit Schülerkonto (Etappe 3): gleich zur Anmeldung, zurück zu diesem Test
  const zurAnmeldung = (): void => window.location.assign(`/anmelden?ziel=${encodeURIComponent(`/s/t/${code}`)}`)
  // Unbekannter Code (09.10.2026): nicht nach dem Namen fragen, sondern das melden
  const [unbekannt, setUnbekannt] = useState(false)
  // Mit IServ und zugelassenen Spitznamen (03.12.2026, SpitznameEintritt)
  const [spitzname, setSpitzname] = useState(false)
  useEffect(() => {
    void holen<{ gaeste: boolean; bekannt?: boolean; iserv?: boolean; spitzname?: boolean }>(`/s/api/zugang?code=${encodeURIComponent(code)}`)
      .then((d) => {
        if (d.bekannt === false) return setUnbekannt(true)
        if (d.iserv && d.spitzname) return setSpitzname(true)
        if (d.gaeste === false || d.iserv) zurAnmeldung()
      })
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])
  const weiter = async (): Promise<void> => {
    setLaeuft(true)
    setFehler('')
    try {
      await senden('/s/api/gast', { code, name })
      fertig()
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft(false)
    }
  }
  if (unbekannt) return <CodeUnbekannt />
  if (spitzname)
    return (
      <SpitznameEintritt art="Onlinetest" code={code} seite={`/s/t/${code}`} gast="/s/api/gast" weiter={(a) => (a ? fertig() : window.location.reload())} />
    )
  return (
    <Card withBorder padding="lg">
      <Title order={3} mb={4}>
        Wie heißt du?
      </Title>
      <Text c="dimmed" mb="md">
        Vorname und Anfangsbuchstabe des Nachnamens, z. B. „Anna K.“
      </Text>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (gueltig && !laeuft) void weiter()
        }}
      >
        <TextInput
          size="lg"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          placeholder="Anna K."
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-gastname
        />
        {fehler && (
          <Alert color="red" mt="sm">
            {fehler}
          </Alert>
        )}
        <Button type="submit" size="lg" fullWidth mt="md" disabled={!gueltig} loading={laeuft}>
          Weiter
        </Button>
      </form>
    </Card>
  )
}

/** Handschrift im laufenden Test: welche Felder mit dem Stift, und die Erkennung je Feld */
interface HandKontext {
  an: boolean
  stift: (feld: string) => boolean
  umschalten: (feld: string, stift: boolean) => void
  erkenne: (feld: string) => (segment: string, png: string) => Promise<Erkennung>
}
const Handschrift = createContext<HandKontext>({
  an: false,
  stift: () => false,
  umschalten: () => undefined,
  erkenne: () => () => Promise.reject(new Error('aus'))
})

type Phase = 'name' | 'laden' | 'warten' | 'regeln' | 'laeuft' | 'abgegeben' | 'fehler'

function TestAblauf({ code }: { code: string }): React.JSX.Element {
  const angemeldet = Boolean(window.__schulappsServer?.angemeldet)
  const [phase, setPhase] = useState<Phase>(angemeldet ? 'laden' : 'name')
  const [t, setT] = useState<Beitritt | null>(null)
  const [woerterbuchAuf, setWoerterbuchAuf] = useState(false)
  const [fehler, setFehler] = useState('')
  const [antworten, setAntworten] = useState<Antworten>({})
  const [rest, setRest] = useState(0)
  const [grund, setGrund] = useState('')
  const versatz = useRef(0)
  const stand = useRef<Antworten>({})
  const laeuft = useRef(false)
  // Handschrift: Standard für alle Felder (Kopfleiste) und Ausnahmen je Feld
  const [stiftStandard, setStiftStandard] = useState(false)
  const [ausnahmen, setAusnahmen] = useState<Record<string, boolean>>({})
  // Als Blatt ansehen (02.11.2026)
  const [alsBlatt, setAlsBlatt] = useState(false)
  const hand = useMemo<HandKontext>(
    () => ({
      an: Boolean(t?.handschrift),
      stift: (feld) => ausnahmen[feld] ?? stiftStandard,
      umschalten: (feld, stift) => setAusnahmen((a) => ({ ...a, [feld]: stift })),
      erkenne: (feld) => (segment, png) => senden<Erkennung>('/s/api/handschrift', { id: t?.id, geheim: t?.geheim, feld, segment, png })
    }),
    [t, ausnahmen, stiftStandard]
  )

  const beitreten = useCallback(() => {
    void senden<Beitritt>('/s/api/beitreten', { code })
      .then((d) => {
        setT(d)
        versatz.current = d.jetzt - Date.now()
        if (d.abgegeben) {
          // Abgegeben: die Sicherung der Antworten im Browser wird nicht mehr gebraucht (08.10.2026)
          try {
            localStorage.removeItem(`onlinetest-${d.id}`)
          } catch {
            /* egal */
          }
          return setPhase('abgegeben')
        }
        if (d.wartet) return setPhase('warten')
        // Nach einem Neuladen: Antworten vom Server, sonst aus dem Browser (falls neuer)
        let lokal: Antworten = {}
        try {
          lokal = JSON.parse(localStorage.getItem(`onlinetest-${d.id}`) ?? '{}') as Antworten
        } catch {
          lokal = {}
        }
        stand.current = { ...lokal, ...(d.antworten ?? {}) }
        setAntworten(stand.current)
        // Schon begonnen (Neuladen) → direkt weiter, sonst einmal die Regeln
        setPhase((p) => (p === 'warten' || Object.keys(stand.current).length ? 'laeuft' : 'regeln'))
      })
      .catch((e: unknown) => {
        const text = e instanceof Error ? e.message : String(e)
        // Als Gast schon in einem anderen Test (03.10.2026): für diesen Test neu mit Namen beitreten
        if (window.__schulappsServer?.quelle === 'gast' && /anderen Test/.test(text)) return setPhase('name')
        setFehler(text)
        setPhase('fehler')
      })
  }, [code])
  useEffect(() => {
    if (phase === 'laden') beitreten()
  }, [phase, beitreten])
  // Warten auf den Start durch die Lehrkraft
  useEffect(() => {
    if (phase !== 'warten') return
    const i = setInterval(beitreten, 3000)
    return () => clearInterval(i)
  }, [phase, beitreten])
  useEffect(() => {
    if (phase === 'laeuft') laeuft.current = true
  }, [phase])

  /** Endgültig abgeben (selbst oder Zeit um) – Verlassen der Seite gibt seit 06.10.2026 nicht mehr ab (aufsicht.ts) */
  const abgeben = useCallback(
    async (warum: 'selbst' | 'zeit'): Promise<void> => {
      if (!t?.geheim || !laeuft.current) return
      laeuft.current = false
      const koerper = JSON.stringify({ id: t.id, geheim: t.geheim, antworten: stand.current, grund: warum })
      await fetch('/s/api/abgeben', { method: 'POST', body: koerper, keepalive: true }).catch(() => undefined)
      try {
        localStorage.removeItem(`onlinetest-${t.id}`)
      } catch {
        // Sicherung im Browser ist nur ein Netz unter dem Netz
      }
      setGrund(warum)
      setPhase('abgegeben')
    },
    [t]
  )

  // Uhr (Serverzeit)
  useEffect(() => {
    if (phase !== 'laeuft' || !t) return
    const tick = (): void => {
      const r = Math.max(0, Math.round((t.ende - (Date.now() + versatz.current)) / 1000))
      setRest(r)
      if (r <= 0) void abgeben('zeit')
    }
    tick()
    const i = setInterval(tick, 1000)
    return () => clearInterval(i)
  }, [phase, t, abgeben])

  /*
   * Aufsicht (aufsicht.ts, 06.10.2026): Verlassen, Fokuswechsel, Fenster daneben, Vollbild aus, Übersetzen,
   * Kopieren/Einfügen werden protokolliert – nichts davon gibt mehr ab (ausgeschaltetes iPad!).
   */
  const melden = useMemo(() => (t?.geheim ? vorfallSender(t.id, t.geheim) : null), [t])
  const eigenerDialog = useRef(false)
  useAufsicht(phase === 'laeuft', melden, eigenerDialog)

  /*
   * Kein zweites Fenster daneben (fensterWaechter.ts, 03.10.2026): Vor dem Start mit Warnung. Im Test verdeckt eine
   * Sperre den Test, solange etwas daneben Platz hat bzw. am PC das Vollbild fehlt (Pflicht seit 06.10.2026).
   */
  const [fenster, setFenster] = useState(fensterLage)
  useEffect(() => {
    const neu = (): void => setFenster(fensterLage())
    window.addEventListener('resize', neu)
    window.addEventListener('orientationchange', neu)
    document.addEventListener('fullscreenchange', neu)
    document.addEventListener('webkitfullscreenchange', neu)
    const i = setInterval(neu, 1000)
    return () => {
      window.removeEventListener('resize', neu)
      window.removeEventListener('orientationchange', neu)
      document.removeEventListener('fullscreenchange', neu)
      document.removeEventListener('webkitfullscreenchange', neu)
      clearInterval(i)
    }
  }, [])
  const ohneVollbild = fenster.amPc && !fenster.vollbild
  const sperre = phase === 'laeuft' && (ohneVollbild || fenster.geteilt)
  useZeitraum(phase === 'laeuft', fenster.amPc ? ohneVollbild || fenster.geteilt : false, 'vollbild', melden)
  useZeitraum(phase === 'laeuft', fenster.amPc ? false : fenster.geteilt, 'geteilt', melden)

  // Zwischenstand: 2 s nach der letzten Eingabe an den Server
  useEffect(() => {
    if (phase !== 'laeuft' || !t?.geheim) return
    const z = setTimeout(() => {
      void senden('/s/api/speichern', { id: t.id, geheim: t.geheim, antworten: stand.current }).catch(() => undefined)
    }, 2000)
    return () => clearTimeout(z)
  }, [antworten, phase, t])
  // Beim Verlassen/Verbergen sofort sichern (25.12.2026): Weiterschreiben auf einem anderen Gerät ohne Lücke
  useEffect(() => {
    if (phase !== 'laeuft' || !t?.geheim) return
    return beimVerlassen(() => sendenBeimVerlassen('/s/api/speichern', { id: t.id, geheim: t.geheim, antworten: stand.current }))
  }, [phase, t])

  const setze = (feld: string, wert: string): void => {
    stand.current = { ...stand.current, [feld]: wert }
    setAntworten(stand.current)
    try {
      if (t) localStorage.setItem(`onlinetest-${t.id}`, JSON.stringify(stand.current))
    } catch {
      // ohne Browserspeicher geht es auch
    }
  }

  if (phase === 'name') return <NameEingeben code={code} fertig={() => setPhase('laden')} />
  if (phase === 'laden') return <Loader />
  if (phase === 'fehler')
    return (
      <Alert color="red" icon={<IconAlertTriangle />}>
        {fehler}
        <Button mt="sm" variant="light" component="a" href="/s/">
          Zur Übersicht
        </Button>
      </Alert>
    )
  if (!t) return <Loader />
  if (phase === 'abgegeben') return <ErgebnisAnsicht code={code} t={t} grund={grund} />

  const regeln = (
    <Alert color="orange" icon={<IconAlertTriangle />} title="Bitte lesen" mb="md">
      <Stack gap={4}>
        <Text size="sm">Bleib auf dieser Seite, bis du abgegeben hast.</Text>
        <Text size="sm" fw={700}>
          Deine Lehrkraft sieht mit Uhrzeit und Dauer, wenn du die Seite verlässt (anderer Tab, andere App, Startbildschirm), ein anderes Fenster benutzt, die
          Seite übersetzen lässt oder Text kopierst oder einfügst.
        </Text>
        <Text size="sm" fw={700}>
          {fenster.amPc
            ? 'Der Test läuft im Vollbild. Verlässt du das Vollbild, wird der Test verdeckt, bis du es wieder einschaltest.'
            : 'Neben dem Test darf keine andere App zu sehen sein (keine geteilte Ansicht, kein Fenster darüber).'}
        </Text>
        <Text size="sm">Du hast {t.zeitMin} Minuten. Deine Eingaben werden laufend gesichert.</Text>
      </Stack>
    </Alert>
  )
  const fensterWarnung = fenster.geteilt && (
    <Alert color="red" variant="filled" icon={<IconAlertTriangle />} title="Neben dem Test ist noch Platz für ein anderes Fenster" mb="md" data-fenster-warnung>
      <Stack gap={6}>
        <Text size="sm">
          {fenster.amPc
            ? 'Dein Browserfenster füllt nicht den ganzen Bildschirm. Bitte maximiere es oder schalte auf Vollbild – sonst kannst du den Test nicht beginnen.'
            : 'Die Seite teilt sich den Bildschirm mit einer anderen App (geteilte Ansicht). Bitte schließe die andere App, sodass nur der Test zu sehen ist.'}
        </Text>
        {fenster.amPc && (
          <Button variant="white" color="red" w="fit-content" onClick={() => void vollbild()} data-vollbild>
            Vollbild einschalten
          </Button>
        )}
      </Stack>
    </Alert>
  )
  if (phase === 'warten')
    return (
      <Card withBorder padding="lg" data-wartebildschirm>
        <Stack align="center" gap="xs" mb="md">
          <Figur code={code} posen={t.figur} pose="winkend" h={160} />
          <IconHourglass size={36} color="var(--mantine-color-blue-6)" />
          <Title order={3} ta="center">
            Gleich geht es los, {t.name}!
          </Title>
          <Text c="dimmed" ta="center">
            {t.titel} – deine Lehrkraft startet den Test gleich für alle. Diese Seite bitte offen lassen.
          </Text>
          <Loader type="dots" />
        </Stack>
        {t.hinweis && (
          <Alert mb="md" variant="light">
            {t.hinweis}
          </Alert>
        )}
        {fensterWarnung}
        {regeln}
      </Card>
    )
  if (phase === 'regeln')
    return (
      <Card withBorder padding="lg">
        <Group justify="space-between" align="start" wrap="nowrap">
          <div>
            <Title order={3}>{t.titel}</Title>
            <Text c="dimmed" mb="md">
              Fassung {t.variante} · {t.zeitMin} Minuten
            </Text>
          </div>
          <Figur code={code} posen={t.figur} pose="winkend" h={90} />
        </Group>
        {t.hinweis && (
          <Alert mb="md" variant="light">
            {t.hinweis}
          </Alert>
        )}
        {fensterWarnung}
        {regeln}
        <Button
          size="lg"
          fullWidth
          disabled={!fenster.amPc && fenster.geteilt}
          onClick={() => {
            // Am PC startet der Test im Vollbild (Pflicht, 06.10.2026) – der Klick ist die nötige Nutzergeste
            if (fenster.amPc) void vollbild()
            setPhase('laeuft')
          }}
          data-test-beginnen
        >
          Test beginnen
        </Button>
      </Card>
    )

  const minuten = Math.floor(rest / 60)
  const sekunden = rest % 60
  return (
    <Stack gap="md" pb={120} translate="no" data-onlinetest-blatt>
      {/* Aufgabentext nicht markierbar (kein „Übersetzen"/„Nachschlagen" im Auswahlmenü) – Eingabefelder schon */}
      <style>{`[data-onlinetest-blatt]{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}[data-onlinetest-blatt] :is(input,textarea,[contenteditable="true"]){-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}`}</style>
      {sperre && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 400,
            background: 'var(--mantine-color-red-9)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24
          }}
          data-fenster-sperre
        >
          <Stack align="center" gap="sm" maw={460} ta="center">
            <IconAlertTriangle size={48} />
            <Title order={2}>{fenster.amPc ? 'Bitte das Vollbild einschalten' : 'Bitte nur den Test zeigen'}</Title>
            <Text>
              {fenster.amPc
                ? 'Der Test läuft nur im Vollbild weiter. Deine Antworten bleiben erhalten.'
                : 'Der Test teilt sich den Bildschirm mit einer anderen App. Schließe die andere App, dann geht es weiter.'}{' '}
              Deine Lehrkraft sieht, wie lange der Test verdeckt war.
            </Text>
            {fenster.amPc && (
              <Button variant="white" color="red" size="lg" onClick={() => void vollbild()} data-vollbild>
                Vollbild einschalten
              </Button>
            )}
          </Stack>
        </div>
      )}
      <Paper withBorder p="sm" radius="md" style={{ position: 'sticky', top: 0, zIndex: 10, background: 'var(--mantine-color-body)' }}>
        <Group justify="space-between" wrap="nowrap">
          <Figur code={code} posen={t.figur} pose="winkend" h={40} />
          <Text fw={600} truncate style={{ flex: 1 }}>
            {t.titel}
          </Text>
          {t.woerterbuecher?.length ? <WoerterbuchKnopf offen={woerterbuchAuf} umschalten={() => setWoerterbuchAuf((x) => !x)} /> : null}
          <Badge size="lg" color={rest < 60 ? 'red' : rest < 300 ? 'orange' : 'blue'} leftSection={<IconClock size={14} />}>
            {minuten}:{String(sekunden).padStart(2, '0')}
          </Badge>
        </Group>
        {woerterbuchAuf && t.woerterbuecher?.length ? (
          <WoerterbuchFenster
            erlaubt={t.woerterbuecher}
            pfad={(wb, q) =>
              `/s/api/woerterbuch?id=${encodeURIComponent(t.id)}&geheim=${encodeURIComponent(t.geheim ?? '')}&wb=${wb}&q=${encodeURIComponent(q)}`
            }
            schliessen={() => setWoerterbuchAuf(false)}
          />
        ) : null}
        {t.handschrift && (
          <SegmentedControl
            mt={6}
            size="xs"
            fullWidth
            value={stiftStandard ? 'stift' : 'tastatur'}
            onChange={(v) => {
              setStiftStandard(v === 'stift')
              setAusnahmen({})
            }}
            data={[
              { value: 'tastatur', label: '⌨ Tastatur' },
              { value: 'stift', label: '✎ Stift / Finger' }
            ]}
            data-schreibart
          />
        )}
      </Paper>
      {/* Ansicht als Blatt (02.11.2026, Wunsch der Lehrkraft): die Druckfassung ohne Lösungen zum Ansehen */}
      {t.blatt && (
        <SegmentedControl
          size="sm"
          value={alsBlatt ? 'blatt' : 'aufgaben'}
          onChange={(v) => setAlsBlatt(v === 'blatt')}
          data={[
            { value: 'aufgaben', label: 'Aufgaben bearbeiten' },
            { value: 'blatt', label: 'Als Blatt ansehen' }
          ]}
          data-ansicht-blatt-wahl
        />
      )}
      {t.blatt && alsBlatt && <BlattKarte html={t.blatt} />}
      <Handschrift.Provider value={hand}>
        {!(t.blatt && alsBlatt) &&
          t.aufgaben.map((a, i) =>
            a.art === 'material' ? (
              <MaterialKarte key={a.id} html={a.html ?? ''} stil={t.stil ?? ''} nachweise={a.bildnachweise} />
            ) : (
              <AufgabeKarte
                key={a.id}
                nr={t.aufgaben.slice(0, i + 1).filter((x) => x.art !== 'material').length}
                aufgabe={a}
                antworten={antworten}
                setze={setze}
              />
            )
          )}
      </Handschrift.Provider>
      {/* Bildnachweise des Tests (23.10.2026): kleiner Link am Fuß, klappt eine kurze Liste auf */}
      <BildNachweisListe eintraege={testBildNachweise(t.aufgaben)} />
      <Button
        size="lg"
        color="green"
        onClick={() => {
          // Die eigene Rückfrage nimmt der Seite kurz den Fokus – das ist kein Vorfall
          eigenerDialog.current = true
          const ja = window.confirm('Test jetzt endgültig abgeben?')
          setTimeout(() => (eigenerDialog.current = false), 500)
          if (ja) void abgeben('selbst')
        }}
      >
        Abgeben
      </Button>
    </Stack>
  )
}

/** Nach der Abgabe: warten, bis das Ergebnis frei ist – dann Punkte, Note und jede Aufgabe mit Lösung */
function ErgebnisAnsicht({
  code,
  t,
  grund,
  rueckblick
}: {
  code: string
  t: Pick<Beitritt, 'id' | 'figur'>
  grund: string
  /** Früheres Ergebnis aus der Liste: Titel und Datum statt „Abgegeben" */
  rueckblick?: { titel: string; datum: number }
}): React.JSX.Element {
  const [e, setE] = useState<Ergebnis | null>(null)
  const laden = useCallback(() => {
    void holen<Ergebnis>(`/s/api/ergebnis?id=${encodeURIComponent(t.id)}`)
      .then(setE)
      .catch(() => undefined)
  }, [t.id])
  useEffect(laden, [laden])
  // Bis das Ergebnis endgültig ist, regelmäßig nachsehen
  useEffect(() => {
    if (e?.frei && !e.vorlaeufig) return
    const i = setInterval(laden, 5000)
    return () => clearInterval(i)
  }, [e?.frei, e?.vorlaeufig, laden])
  const kopf = (
    <Card withBorder padding="xl">
      <Center>
        <Stack align="center" gap="xs">
          {e?.frei ? <Figur code={code} posen={t.figur} pose="jubelnd" h={150} /> : <IconCheck size={48} color="var(--mantine-color-green-6)" />}
          <Title order={3}>{rueckblick ? rueckblick.titel : 'Abgegeben'}</Title>
          <Text ta="center" c="dimmed">
            {rueckblick
              ? `Abgegeben am ${datumText(rueckblick.datum)}`
              : grund === 'verlassen'
              ? 'Du hast die Seite verlassen (anderer Tab, anderes Fenster oder andere App) – dein Test wurde deshalb automatisch abgegeben.'
              : grund === 'zeit'
              ? 'Die Zeit ist abgelaufen – dein Test wurde abgegeben.'
              : 'Dein Test ist bei deiner Lehrkraft angekommen.'}
          </Text>
          {/* Menschliche Aufsicht (23.10.2026): Punkte und Note erst, wenn die Lehrkraft alles bestätigt hat */}
          {e?.frei && e.vorlaeufig && (
            <Alert color="yellow" variant="light" data-ergebnis-vorlaeufig data-ergebnis-in-pruefung>
              Dein Ergebnis wird noch von deiner Lehrkraft geprüft.
            </Alert>
          )}
          {e && !e.frei && (
            <Text ta="center" size="sm" c="dimmed" data-ergebnis-wartet>
              Dein Ergebnis erscheint hier, sobald deine Lehrkraft den Test beendet oder das Ergebnis freigibt
              {e.alle ? ` (abgegeben: ${e.fertig} von ${e.alle})` : ''}.
            </Text>
          )}
        </Stack>
      </Center>
    </Card>
  )
  if (!e?.frei || e.vorlaeufig || !e.aufgaben || !e.bewertung || !e.einheiten) return kopf
  const bewertung = e.bewertung
  const einheiten = e.einheiten
  return (
    <Stack data-ergebnis>
      {kopf}
      <Card withBorder padding="lg">
        <Group justify="space-between">
          <div>
            <Text c="dimmed" size="sm">
              Dein Ergebnis
            </Text>
            <Title order={2}>
              {e.punkte} / {e.max} Punkte
            </Title>
          </div>
          <Badge size="xl" variant="light">
            Note {e.note}
          </Badge>
        </Group>
      </Card>
      {e.aufgaben.map((a, i) => (
        <Card key={a.id} withBorder padding="md">
          <Group justify="space-between" mb={6}>
            <Text fw={700}>
              {i + 1}. {a.titel}
            </Text>
            <Badge variant="light">
              {einheiten.filter((x) => x.aufgabe === a.id).reduce((s, x) => s + (bewertung[x.id]?.punkte ?? 0), 0)} / {a.punkte} P.
            </Badge>
          </Group>
          <Stack gap={6}>
            {a.eintraege.map((eintrag) => {
              // Teilpunkte (27.10.2026): Einheiten „<feld>:satz" gehören zum selben Eintrag – richtig nur, wenn alle Teile richtig sind
              const teile = [bewertung[eintrag.einheit], ...einheiten.filter((x) => x.id.startsWith(`${eintrag.einheit}:`)).map((x) => bewertung[x.id])]
              const richtig = teile.every((x) => x?.status === 'richtig')
              const offen = teile.some((x) => !x || x.status === 'ki' || x.status === 'lehrkraft' || Boolean(x.pruefen))
              return (
                <Paper key={eintrag.einheit} withBorder p="xs" radius="sm">
                  <Group gap="xs" align="start" wrap="nowrap">
                    {offen ? (
                      <IconHourglass size={18} color="var(--mantine-color-yellow-7)" />
                    ) : richtig ? (
                      <IconCheck size={18} color="var(--mantine-color-green-7)" />
                    ) : (
                      <IconX size={18} color="var(--mantine-color-red-7)" />
                    )}
                    <Stack gap={0} style={{ flex: 1 }}>
                      {(eintrag.text || eintrag.vor || eintrag.saetze?.length) && (
                        <Text size="sm" c="dimmed">
                          {eintrag.text ??
                            (eintrag.saetze?.length
                              ? eintrag.saetze.map((s) => `${s.vor} ___ ${s.mitte !== undefined ? `${s.mitte} ___ ` : ''}${s.nach}`).join(' / ')
                              : `${(eintrag.vor ?? '').slice(-80)} ___ ${eintrag.nach ?? ''}`)}
                        </Text>
                      )}
                      {eintrag.felder.map((f) => (
                        <Text key={f.id} size="sm">
                          {f.beschriftung ? `${f.beschriftung}: ` : ''}
                          <b>{antwortAlsText(e.antworten?.[f.id], f.optionen) || '—'}</b>
                          {!richtig && e.loesungen?.[f.id] && (
                            <Text span size="sm" c="green.8">
                              {'  '}→ {loesungAlsText(e.loesungen[f.id], f.optionen)}
                            </Text>
                          )}
                        </Text>
                      ))}
                    </Stack>
                  </Group>
                </Paper>
              )
            })}
          </Stack>
        </Card>
      ))}
    </Stack>
  )
}

const KEINE_HILFE = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false } as const

function FeldEingabe({ feld, wert, setze }: { feld: Feld; wert: string; setze: (f: string, w: string) => void }): React.JSX.Element {
  const hand = useContext(Handschrift)
  if (hand.an && (feld.art === 'text' || feld.art === 'langtext')) {
    if (hand.stift(feld.id))
      return (
        <HandFeld
          feld={feld.id}
          wert={wert}
          setze={setze}
          erkenne={hand.erkenne(feld.id)}
          lang={feld.art === 'langtext'}
          beschriftung={feld.beschriftung}
          zurTastatur={() => hand.umschalten(feld.id, false)}
        />
      )
    return (
      <TastaturFeld
        wert={wert}
        onChange={(w) => setze(feld.id, w)}
        lang={feld.art === 'langtext'}
        beschriftung={feld.beschriftung}
        placeholder={feld.anfang ? `${feld.anfang}…` : feld.laenge ? `${feld.laenge} Buchstaben` : ''}
        zumStift={() => hand.umschalten(feld.id, true)}
      />
    )
  }
  if (feld.art === 'streichen') {
    // Wörter antippen = durchstreichen, nochmals = zurück (02.11.2026); Wert: Stellen aufsteigend („4,5")
    const an = new Set(wert ? wert.split(',') : [])
    return (
      <div data-streichen={feld.id}>
        {feld.beschriftung && (
          <Text size="xs" c="dimmed" mb={2}>
            {feld.beschriftung}
          </Text>
        )}
        <div style={{ lineHeight: 2.2 }}>
          {(feld.optionen ?? []).map((o) => {
            const weg = an.has(o.wert)
            return (
              <span key={o.wert}>
                <UnstyledButton
                  onClick={() => {
                    const neu = new Set(an)
                    if (weg) neu.delete(o.wert)
                    else neu.add(o.wert)
                    setze(
                      feld.id,
                      [...neu]
                        .map(Number)
                        .sort((x, y) => x - y)
                        .join(',')
                    )
                  }}
                  aria-pressed={weg}
                  data-wort={o.wert}
                  style={{
                    padding: '1px 3px',
                    borderRadius: 4,
                    fontSize: 'var(--mantine-font-size-md)',
                    textDecoration: weg ? 'line-through' : undefined,
                    textDecorationThickness: weg ? 2 : undefined,
                    textDecorationColor: weg ? 'var(--mantine-color-red-6)' : undefined,
                    background: weg ? 'var(--mantine-color-red-light)' : undefined
                  }}
                >
                  {o.text}
                </UnstyledButton>{' '}
              </span>
            )
          })}
        </div>
      </div>
    )
  }
  if (feld.art === 'gitter') {
    // Wortgitter (14.12.2026): Buchstaben antippen = markieren, nochmals = zurück; Wert „r,c;r,c"
    const an = new Set(wert ? wert.split(';') : [])
    return (
      <div data-gitter={feld.id} style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', margin: '4px 0' }}>
          <tbody>
            {(feld.raster ?? []).map((zeile, r) => (
              <tr key={r}>
                {[...zeile].map((b, c) => {
                  const k = `${r},${c}`
                  const markiert = an.has(k)
                  return (
                    <td key={c} style={{ padding: 1 }}>
                      <UnstyledButton
                        onClick={() => {
                          const neu = new Set(an)
                          if (markiert) neu.delete(k)
                          else neu.add(k)
                          setze(feld.id, [...neu].join(';'))
                        }}
                        aria-pressed={markiert}
                        aria-label={`${b}, Zeile ${r + 1}, Spalte ${c + 1}`}
                        data-zelle={k}
                        style={{
                          width: 32,
                          height: 32,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 600,
                          fontFamily: 'monospace',
                          fontSize: 17,
                          borderRadius: 6,
                          border: '1px solid var(--mantine-color-default-border)',
                          background: markiert ? 'var(--mantine-color-yellow-3)' : undefined,
                          color: markiert ? '#000' : undefined
                        }}
                      >
                        {b}
                      </UnstyledButton>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  if (feld.art === 'langtext')
    return <Textarea autosize minRows={3} value={wert} onChange={(e) => setze(feld.id, e.currentTarget.value)} label={feld.beschriftung} {...KEINE_HILFE} />
  if (feld.art === 'wahr')
    return (
      <SegmentedControl
        value={wert}
        onChange={(v) => setze(feld.id, v)}
        data={(feld.optionen ?? []).map((o) => ({ value: o.wert, label: o.text }))}
        fullWidth
      />
    )
  if (feld.art === 'auswahl') {
    const optionen = feld.optionen ?? []
    if (optionen.length <= 4 && optionen.every((o) => o.text.length < 40))
      return (
        <Radio.Group value={wert} onChange={(v) => setze(feld.id, v)} label={feld.beschriftung}>
          <Group mt={4} gap="md">
            {optionen.map((o) => (
              <Radio key={o.wert} value={o.wert} label={o.text} size="md" />
            ))}
          </Group>
        </Radio.Group>
      )
    return (
      <NativeSelect
        value={wert}
        onChange={(e) => setze(feld.id, e.currentTarget.value)}
        data={[{ value: '', label: '– wählen –' }, ...optionen.map((o) => ({ value: o.wert, label: o.text }))]}
        label={feld.beschriftung}
        size="md"
      />
    )
  }
  return (
    <TextInput
      value={wert}
      onChange={(e) => setze(feld.id, e.currentTarget.value)}
      label={feld.beschriftung}
      placeholder={feld.anfang ? `${feld.anfang}…` : feld.laenge ? `${feld.laenge} Buchstaben` : ''}
      size="md"
      {...KEINE_HILFE}
    />
  )
}

function EintragZeile({ e, antworten, setze }: { e: OnlineEintrag; antworten: Antworten; setze: (f: string, w: string) => void }): React.JSX.Element {
  const felder = (
    <Stack gap={6} style={{ flex: 1, minWidth: 160 }}>
      {e.felder.map((f) => (
        <FeldEingabe key={f.id} feld={f} wert={antworten[f.id] ?? ''} setze={setze} />
      ))}
    </Stack>
  )
  return (
    <Paper withBorder p="sm" radius="md">
      <Stack gap={6}>
        {e.bild && (
          // Bildnachweis als kleines ⓘ neben dem Bild (23.10.2026) – schon ohne Lösungswort (kern.ts)
          <Group gap={2} align="flex-end" wrap="nowrap">
            <Image src={e.bild} alt="Bild zur Aufgabe" h={120} w="auto" fit="contain" />
            <BildNachweis kompakt ecke={false} text={e.bildNachweis} />
          </Group>
        )}
        {e.saetze?.map((s, i) => (
          <Text key={i} style={{ whiteSpace: 'pre-line' }}>
            {s.vor} <b>{s.mitte !== undefined ? '(1) _____' : '_____'}</b>{' '}
            {s.mitte !== undefined && (
              <>
                {s.mitte} <b>(2) _____</b>{' '}
              </>
            )}
            {s.nach}
          </Text>
        ))}
        {(e.vor || e.nach) && (
          <Text style={{ whiteSpace: 'pre-line' }}>
            {e.vor} <b>_____</b> {e.nach}
          </Text>
        )}
        {e.text && (
          <Text fw={500} style={{ whiteSpace: 'pre-line' }}>
            {e.text}
          </Text>
        )}
        {e.woerter && !e.felder.some((f) => f.art === 'auswahl') && <Text c="dimmed">{e.woerter.map((w) => w || '…').join(' · ')}</Text>}
        {e.hinweis && (
          <Text size="sm" c="dimmed">
            ({e.hinweis})
          </Text>
        )}
        {felder}
      </Stack>
    </Paper>
  )
}

/** Sprecher am Zeilenanfang eines Dialogs („Mia:", „Mr Brown:") */
const SPRECHER = /(?:^|\s)((?:Mr\.?|Mrs\.?|Ms\.?|Dr\.?)?\s?[A-ZÄÖÜ][\p{L}'-]{0,18}):\s/gu

/**
 * Lückentext als zusammenhängender Text (03.10.2026, gemeldet: Dialoge zerfielen in Kästen – Text,
 * darunter das Feld, dann der nächste Satzanfang). Die Felder stehen jetzt in der Zeile; bei einem
 * Dialog beginnt jede Sprecherin und jeder Sprecher eine neue Zeile, der Name fett.
 */
function FliessText({ aufgabe, antworten, setze }: { aufgabe: OnlineAufgabe; antworten: Antworten; setze: (f: string, w: string) => void }): React.JSX.Element {
  const stuecke: ({ text: string } | { feld: Feld })[] = []
  for (const e of aufgabe.eintraege) {
    if (e.vor) stuecke.push({ text: e.vor })
    for (const f of e.felder) stuecke.push({ feld: f })
  }
  if (aufgabe.vorlage) stuecke.push({ text: aufgabe.vorlage })
  const ganz = stuecke.map((x) => ('text' in x ? x.text : ' _ ')).join('')
  const dialog = [...ganz.matchAll(SPRECHER)].length >= 2
  const textTeil = (t: string, k: number): React.ReactNode => {
    if (!dialog) return <span key={k}>{t}</span>
    // Vor jedem Sprecher eine neue Zeile; den Namen fett
    const teile: React.ReactNode[] = []
    let rest = t
    let n = 0
    const muster = new RegExp(SPRECHER.source, 'u')
    for (let m = muster.exec(rest); m; m = muster.exec(rest)) {
      const start = m.index + (m[0].length - m[0].trimStart().length)
      teile.push(<span key={`${k}-${n++}`}>{rest.slice(0, start)}</span>)
      if (start > 0 || k > 0) teile.push(<br key={`${k}-${n++}`} />)
      teile.push(<b key={`${k}-${n++}`}>{m[1]}:</b>, ' ')
      rest = rest.slice(m.index + m[0].length)
    }
    teile.push(<span key={`${k}-${n++}`}>{rest}</span>)
    return teile
  }
  return (
    <Paper withBorder p="md" radius="md" data-fliesstext={dialog ? 'dialog' : 'text'}>
      {/* Absätze wie auf dem Blatt (02.11.2026, Befund der Lehrkraft: Überschrift und Absätze flossen zusammen); im Dialog
           setzt der Sprecherwechsel die Zeilen */}
      <div style={{ lineHeight: 2.4, whiteSpace: dialog ? undefined : 'pre-wrap' }}>
        {stuecke.map((x, k) =>
          'text' in x ? (
            textTeil(x.text, k)
          ) : (
            <span key={k} style={{ display: 'inline-block', width: '11em', maxWidth: '100%', verticalAlign: 'middle', margin: '0 4px' }}>
              <FeldEingabe feld={x.feld} wert={antworten[x.feld.id] ?? ''} setze={setze} />
            </span>
          )
        )}
      </div>
    </Paper>
  )
}

/**
 * Material eines Grammatiktests/einer Lernzielkontrolle (05.10.2026): wie auf dem Papierblatt gezeichnet, in
 * einem abgeschotteten Rahmen ohne Skripte; die Höhe richtet sich nach dem Inhalt.
 */
/**
 * Der Test als Blatt (02.11.2026): die Druckfassung ohne Lösungen in einem abgeschotteten Rahmen (keine Skripte), nur zum
 * Ansehen; Markieren gesperrt wie im übrigen Test.
 */
export function BlattKarte({ html }: { html: string }): React.JSX.Element {
  const rahmen = useRef<HTMLIFrameElement>(null)
  const [hoehe, setHoehe] = useState(600)
  const messen = (): void => {
    const d = rahmen.current?.contentDocument
    if (d) setHoehe(Math.min(20000, d.documentElement.scrollHeight + 8))
  }
  const sperre = '<style>html,body{background:#fff;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>'
  const doc = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${sperre}</head>`) : `${sperre}${html}`
  return (
    <Card withBorder padding={4} radius="md" data-blatt-karte>
      <Text size="xs" c="dimmed" px={6} pt={2}>
        Nur zum Ansehen – eingetragen wird unter „Aufgaben bearbeiten“.
      </Text>
      <div style={{ overflowX: 'auto' }}>
        <iframe
          ref={rahmen}
          title="Test als Blatt"
          sandbox="allow-same-origin"
          srcDoc={doc}
          onLoad={() => {
            messen()
            setTimeout(messen, 400)
          }}
          style={{ width: '100%', minWidth: 640, height: hoehe, border: 0, display: 'block' }}
        />
      </div>
    </Card>
  )
}

export function MaterialKarte({ html, stil, nachweise }: { html: string; stil: string; nachweise?: string[] }): React.JSX.Element {
  const rahmen = useRef<HTMLIFrameElement>(null)
  const [hoehe, setHoehe] = useState(200)
  const messen = (): void => {
    const d = rahmen.current?.contentDocument
    if (d) setHoehe(Math.min(4000, d.documentElement.scrollHeight + 4))
  }
  return (
    <Card withBorder padding={4} radius="md" data-material-karte>
      <iframe
        ref={rahmen}
        title="Material"
        sandbox="allow-same-origin"
        srcDoc={`<!doctype html><html lang="de" translate="no"><head><meta charset="utf-8"><meta name="google" content="notranslate"><style>${stil}\nhtml,body{margin:0;background:#fff;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.ws-online-material{box-shadow:none!important;margin:0!important}</style></head><body>${html}</body></html>`}
        onLoad={() => {
          messen()
          setTimeout(messen, 300)
        }}
        style={{ width: '100%', height: hoehe, border: 0, display: 'block' }}
      />
      {/* Bildnachweise des Materials (23.10.2026): je Bild ein kleines ⓘ rechts unter dem Material */}
      {nachweise?.length ? (
        <Group gap={0} justify="flex-end" data-material-nachweise>
          {nachweise.map((n, i) => (
            <BildNachweis key={i} kompakt ecke={false} text={n} />
          ))}
        </Group>
      ) : null}
    </Card>
  )
}

export function AufgabeKarte({
  nr,
  aufgabe,
  antworten,
  setze
}: {
  nr: number
  aufgabe: OnlineAufgabe
  antworten: Antworten
  setze: (f: string, w: string) => void
}): React.JSX.Element {
  const rechts = useMemo(() => (aufgabe.art === 'match' ? aufgabe.rechts : null), [aufgabe])
  return (
    <Card withBorder padding="md" radius="md">
      <Group justify="space-between" mb={4}>
        <Text fw={700}>{/^Aufgabe \d+$/.test(aufgabe.titel) ? aufgabe.titel : `${nr}. ${aufgabe.titel}`}</Text>
        <Badge variant="light">{aufgabe.punkte} P.</Badge>
      </Group>
      <Text mb="xs" style={{ whiteSpace: 'pre-line' }}>
        {aufgabe.anweisung}
      </Text>
      {aufgabe.hilfe && (
        <Text size="sm" c="dimmed" mb="xs">
          ⓘ {aufgabe.hilfe}
        </Text>
      )}
      {aufgabe.thema && (
        <Text fw={600} mb="xs">
          Thema: {aufgabe.thema}
        </Text>
      )}
      {aufgabe.wortkasten && (
        <Paper withBorder p="xs" mb="sm" bg="var(--mantine-color-gray-light)">
          <Text size="sm">{aufgabe.wortkasten.join(' · ')}</Text>
        </Paper>
      )}
      {rechts && (
        <Paper withBorder p="xs" mb="sm">
          {rechts.map((r) => (
            <Text key={r.wert} size="sm">
              {r.text}
            </Text>
          ))}
        </Paper>
      )}
      {aufgabe.vorlage && aufgabe.art === 'freeText' && (
        <Text mb="sm" style={{ whiteSpace: 'pre-line' }}>
          {aufgabe.vorlage}
        </Text>
      )}
      {aufgabe.art === 'gapText' ? (
        <FliessText aufgabe={aufgabe} antworten={antworten} setze={setze} />
      ) : (
        <Stack gap="sm">
          {aufgabe.eintraege.map((e) => (
            <EintragZeile key={e.einheit} e={e} antworten={antworten} setze={setze} />
          ))}
        </Stack>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- Aufgaben mit Feedback

export interface FeedbackBogen {
  staerken: string[]
  schritte: string[]
  kriterien: { kriterium: string; einschaetzung: string; beleg?: string }[]
  schluss?: string
  ueberarbeitung?: { zitat: string; auftrag: string }
  /** Digitales Arbeitsblatt: Fazit je Aufgabe und Randkommentare (03.10.2026) */
  aufgaben?: { nr: number; gelungen: string; fehlt: string; schritt: string }[]
  rand?: { id: string; zitat: string; text: string; art: 'lob' | 'fehler' | 'hinweis'; zeichen?: string }[]
}

interface AufgabeMitFeedback {
  id: string
  titel: string
  aufgabe: string
  runden: number
  genutzt: number
  bis: number | null
  /** `krise` (22.10.2026): fester Hilfetext; `laeuft`: Bogen entsteht gerade (Runde reserviert) */
  fassungen: { nr: number; text: string; zeit: string; bogen?: FeedbackBogen; fehler?: string; krise?: boolean; laeuft?: boolean }[]
  /** false: abgeschlossen (nur noch nachlesen) */
  offen?: boolean
  fach?: string
  /** Freigabe (ISO) – für „Mein Lernraum" auf der Startseite */
  erstellt?: string
}

function AufgabenListe({ leer }: { leer: string }): React.JSX.Element | null {
  const [liste, setListe] = useState<AufgabeMitFeedback[] | null>(null)
  useEffect(() => {
    void holen<{ aufgaben: AufgabeMitFeedback[] }>('/s/api/aufgaben').then(
      (d) => setListe(d.aufgaben),
      () => setListe([])
    )
  }, [])
  if (!liste) return <Loader />
  if (!liste.length) return <Text c="dimmed">{leer}</Text>
  return (
    <>
      {liste.map((a) => (
        <Card key={a.id} withBorder padding="md">
          <Group justify="space-between">
            <div>
              <Text fw={600}>{a.titel}</Text>
              <Text size="sm" c="dimmed">
                {a.genutzt} von {a.runden} Feedback-Runden genutzt
                {a.offen === false ? ' · abgeschlossen' : a.bis ? ` · bis ${new Date(a.bis).toLocaleDateString('de-DE')}` : ''}
              </Text>
            </div>
            <Button component="a" href={`/s/a/${a.id}`} variant={a.offen === false ? 'light' : 'filled'}>
              {a.offen === false ? 'Ansehen' : 'Öffnen'}
            </Button>
          </Group>
        </Card>
      ))}
    </>
  )
}

const EINSCHAETZUNG: Record<string, string> = { sicher: 'sicher', teilweise: 'teilweise', 'noch nicht': 'noch nicht' }

export function BogenAnsicht({ b }: { b: FeedbackBogen }): React.JSX.Element {
  return (
    <Stack gap="xs">
      {/* Kennzeichnung (22.10.2026, Art. 50 KI-VO): gilt für Rückmeldebogen, Blatt und Reihe */}
      <div>
        <KiMarke />
      </div>
      {b.staerken.length > 0 && (
        <div>
          <Text fw={700} c="green">
            Das gelingt dir schon
          </Text>
          {b.staerken.map((x, i) => (
            <Text key={i} size="sm">
              • {x}
            </Text>
          ))}
        </div>
      )}
      {b.aufgaben && b.aufgaben.length > 0 && (
        <Stack gap={6} data-aufgaben-fazit>
          <Text fw={700}>Aufgabe für Aufgabe</Text>
          {b.aufgaben.map((a) => (
            <Paper key={a.nr} withBorder p="xs" radius="sm">
              <Text size="sm" fw={700} mb={2}>
                Aufgabe {a.nr}
              </Text>
              {a.gelungen && (
                <Text size="sm">
                  <Text span c="green" fw={600}>
                    ✓ Gelungen:
                  </Text>{' '}
                  {a.gelungen}
                </Text>
              )}
              {a.fehlt && (
                <Text size="sm">
                  <Text span c="orange" fw={600}>
                    ○ Noch offen:
                  </Text>{' '}
                  {a.fehlt}
                </Text>
              )}
              {a.schritt && (
                <Text size="sm">
                  <Text span c="blue" fw={600}>
                    → Nächster Schritt:
                  </Text>{' '}
                  {a.schritt}
                </Text>
              )}
            </Paper>
          ))}
        </Stack>
      )}
      {b.rand && b.rand.length > 0 && (
        <Text size="xs" c="dimmed">
          Die markierten Stellen und Randkommentare stehen direkt auf deinem Blatt.
        </Text>
      )}
      {b.schritte.length > 0 && (
        <div>
          <Text fw={700} c="blue">
            Deine nächsten Schritte
          </Text>
          {b.schritte.map((x, i) => (
            <Text key={i} size="sm">
              {i + 1}. {x}
            </Text>
          ))}
        </div>
      )}
      {b.kriterien.length > 0 && (
        <div>
          <Text fw={700}>Kriterien</Text>
          {b.kriterien.map((k, i) => (
            <Text key={i} size="sm">
              <b>{k.kriterium}:</b> {EINSCHAETZUNG[k.einschaetzung] ?? k.einschaetzung}
              {k.beleg ? ` – „${k.beleg}“` : ''}
            </Text>
          ))}
        </div>
      )}
      {b.ueberarbeitung && (
        <Alert variant="light" title="Überarbeite diese Stelle">
          „{b.ueberarbeitung.zitat}“ – {b.ueberarbeitung.auftrag}
        </Alert>
      )}
      {b.schluss && (
        <Text size="sm" fs="italic">
          {b.schluss}
        </Text>
      )}
    </Stack>
  )
}

function FeedbackAufgabe({ id }: { id: string }): React.JSX.Element {
  const [a, setA] = useState<AufgabeMitFeedback | null | undefined>(undefined)
  const [text, setText] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState('')
  // Krisenhinweis (22.10.2026): fester Hilfetext – vom Server (KI-Feld/Wortliste) oder schon hier aus der Wortliste
  const [hilfe, setHilfe] = useState(false)
  const laden = useCallback(() => {
    void holen<{ aufgaben: AufgabeMitFeedback[] }>('/s/api/aufgaben?mit=reihe').then(
      (d) => {
        const x = d.aufgaben.find((y) => y.id === id) ?? null
        setA(x)
        if (x?.fassungen.length) setText((t) => t || x.fassungen[x.fassungen.length - 1].text)
      },
      () => setA(null)
    )
  }, [id])
  useEffect(laden, [laden])
  if (a === undefined) return <Loader />
  if (a === null)
    return (
      <Alert color="orange">
        Diese Aufgabe ist nicht (mehr) freigegeben.
        <Button mt="sm" variant="light" component="a" href="/s/">
          Zur Übersicht
        </Button>
      </Alert>
    )
  const rest = a.runden - a.genutzt
  const letzte = [...a.fassungen].reverse().find((f) => f.bogen)
  const einreichen = async (): Promise<void> => {
    setLaeuft(true)
    setFehler('')
    if (kriseVerdacht(text)) setHilfe(true)
    try {
      const r = await senden<{ ok: boolean; fehler?: string; krise?: boolean }>('/s/api/aufgabe/einreichen', { id, text })
      if (r.krise) setHilfe(true)
      if (!r.ok && r.fehler) setFehler(r.fehler)
      laden()
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft(false)
    }
  }
  return (
    // Vollbild beim Lernen (09.10.2026): solange die Aufgabe offen ist; schließt nicht von selbst (Feedback lesen)
    <FokusRahmen
      name="feedbackaufgabe"
      aktiv={a.offen !== false}
      // Der Text wird erst mit „Feedback anfordern" gespeichert – Esc soll ihn nicht versehentlich verwerfen
      escNurAnsicht
      onEnde={() => window.location.assign(window.__schulappsServer?.quelle !== 'gast' ? '/s/aufgaben' : '/s/')}
    >
      <Stack>
        {window.__schulappsServer?.quelle !== 'gast' && (
          <Button variant="subtle" component="a" href="/s/aufgaben" w="fit-content" leftSection={<IconArrowLeft size={16} />} px={4}>
            Rückmeldung
          </Button>
        )}
        <Card withBorder padding="lg">
          <Title order={3}>{a.titel}</Title>
          <Text mt="xs" style={{ whiteSpace: 'pre-wrap' }}>
            {a.aufgabe}
          </Text>
        </Card>
        {(hilfe || a.fassungen.at(-1)?.krise) && <KrisenHilfe />}
        {letzte?.bogen && (
          <Card withBorder padding="lg">
            <Title order={4} mb="xs">
              Feedback zu Fassung {letzte.nr}
            </Title>
            <BogenAnsicht b={letzte.bogen} />
          </Card>
        )}
        {a.offen === false ? (
          <Card withBorder padding="lg" data-abgeschlossen>
            <Title order={4} mb="xs">
              Deine letzte Fassung
            </Title>
            <Text style={{ whiteSpace: 'pre-wrap' }}>{a.fassungen[a.fassungen.length - 1]?.text ?? '—'}</Text>
            <Text size="sm" c="dimmed" mt="sm">
              Diese Aufgabe ist abgeschlossen.
            </Text>
          </Card>
        ) : (
          <Card withBorder padding="lg">
            <Title order={4} mb="xs">
              {a.fassungen.length ? 'Überarbeiten' : 'Deine Lösung'}
            </Title>
            <Textarea autosize minRows={8} value={text} onChange={(e) => setText(e.currentTarget.value)} placeholder="Hier schreiben …" />
            {fehler && (
              <Alert color="red" mt="sm">
                {fehler}
              </Alert>
            )}
            <Group justify="space-between" mt="sm">
              <Text size="sm" c="dimmed">
                Noch {rest} von {a.runden} Feedback-Runden
              </Text>
              <Button loading={laeuft} disabled={rest <= 0 || text.trim().length < 20} onClick={() => void einreichen()}>
                Feedback anfordern
              </Button>
            </Group>
            {laeuft && (
              <Text size="sm" c="dimmed" mt="xs">
                Das Feedback wird geschrieben – das dauert etwa eine Minute.
              </Text>
            )}
          </Card>
        )}
      </Stack>
    </FokusRahmen>
  )
}
