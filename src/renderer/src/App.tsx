import { ProgrammInfo, useKopfWeg } from './shared/components/AppKopf'
import { fachVorgabenLaden } from './shared/fachvorgaben'
import { ActionIcon, Anchor, AppShell, Button, Center, Indicator, Loader, Tooltip, UnstyledButton } from '@mantine/core'
import { appFreigegeben, aufServer, hatClient, nurPcNetz, serverIch } from './shared/plattform'
import { DatenschutzDialog } from './shared/datenschutz'
import { useMediaQuery } from '@mantine/hooks'
import {
  IconApps,
  IconChalkboard,
  IconChevronDown,
  IconChevronRight,
  IconChevronsLeft,
  IconClipboardCheck,
  IconFolders,
  IconHome,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconListDetails,
  IconLogout,
  IconSettings
} from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useAppSettings } from './shared/settingsStore'
import { useMaskottchen } from './shared/maskottchenStore'
import { modules, LEISTE_OBEN, MODUL_GRUPPEN, gruppenBild } from './modules/registry'
import Home from './shell/Home'
import SettingsPage from './shell/SettingsPage'
import Themenuebersicht from './shell/Themenuebersicht'
import NetzAnmeldung from './shell/NetzAnmeldung'
import Einrichtung from './shell/Einrichtung'
import ModusSchalter from './shell/ModusSchalter'
import AuftragsLayer from './shell/AuftragsLayer'
import GesperrteApp from './shell/GesperrteApp'
import AnsichtBand from './shell/AnsichtBand'
import { useSichtbareProgramme } from './shell/programme'
import { abgemeldet, imNetz } from './shared/netzZugang'
import { sichereAlles } from './shared/autosave'
import { dokumentOeffnenWennBereit, druckeAktives, oeffneProgramm, openModule, openSettings, useNavigation } from './shared/navigation'
import { faecherAusIservUebernehmen } from './shared/iservAbgleich'
import { AktuellesProgramm, eigeneFensterMoeglich, einzelnesDokument, einzelnesProgramm, inEigenemFenster } from './shared/eigenesFenster'
import { useTelefon, useTouch } from './shared/touch/touchModus'
import { useLeistenDichte } from './shell/leistenDichte'
import { ZoomProgramm } from './shared/touch/zoom'
import { LeistenGriff, MobilTabs, ProgrammSchublade, useRandWischen, type NavigationsDaten } from './shared/touch/MobilNavigation'
import { FachschaftFachFrage, useFachschaftNeu } from './shared/components/Fachordner'
import { useOffenGemerkt } from './shared/sitzung'
import RahmenKopf, { KOPF_HOEHE, KOPF_HOEHE_TELEFON } from './shell/RahmenKopf'
import KrisenPunkt from './shell/KrisenPunkt'
import { useKopfDatenAktuell } from './shell/kopfDaten'
import { personenbezogenesAbmelden } from '@shared/lokaleDaten'

/** Breite Leiste (Symbol und Name) oder schmale (nur Symbole) – gemerkt je Rechner */
const LEISTE_KEY = 'schul-apps-leiste-breit'
const leseLeiste = (): boolean => {
  try {
    return localStorage.getItem(LEISTE_KEY) === '1'
  } catch {
    return false
  }
}
/** Mit dem Finger (iPad): Seitenleiste ganz ausgeblendet – gemerkt je Gerät */
const LEISTE_AUS_KEY = 'schul-apps-leiste-aus'
const leseLeisteAus = (): boolean => {
  try {
    return localStorage.getItem(LEISTE_AUS_KEY) === '1'
  } catch {
    return false
  }
}

/** Server: abmelden (Sitzung beenden) und zur Anmeldeseite */
async function abmelden(): Promise<void> {
  // Personenbezogenes dieses Kontos aus dem Gerät nehmen (23.10.2026, Nachprüfung des Schulträgers)
  personenbezogenesAbmelden()
  await fetch('/auth/abmelden', { method: 'POST', headers: { 'x-schulapps-token': 'server' }, cache: 'no-store' }).catch(() => undefined)
  window.location.assign('/anmelden')
}

export default function App(): React.JSX.Element {
  /*
   * Kommt die Oberfläche aus dem Netz, steht die PIN-Abfrage davor. Ohne Anmeldung weist der
   * Server ohnehin jeden Aufruf ab – dann lieber einmal klar fragen, als die Oberfläche mit
   * lauter Fehlermeldungen aufbauen.
   */
  // Auf dem Server meldet die Anmeldeseite an (Cookie) – die PIN-Abfrage gibt es dort nicht
  const [angemeldet, setAngemeldet] = useState(() => !imNetz() || aufServer() || !abgemeldet())
  // Wohin die App zeigt, steht im Navigations-Store – so können auch Hinweise und die Startseite dorthin führen
  const active = useNavigation((s) => s.active)
  // Für Fehlerberichte (30.10.2026, Fehlergrenze.tsx): welche App gerade offen ist
  useEffect(() => {
    document.documentElement.dataset.modul = active ?? ''
  }, [active])
  // Maskottchen beim Start laden (15.12.2026): Das Deckblatt zeigt die Vorlage der Figur, bis die KI eine Szene zeichnet
  useEffect(() => {
    if (!useMaskottchen.getState().geladen) void useMaskottchen.getState().lade()
  }, [])
  const laufpunkte = useNavigation((s) => s.laufpunkte)
  // Noch nicht angesehene Freigaben der Fachschaft je App (09.10.2026) – Zahl am Symbol in der Leiste
  const fachschaftNeu = useFachschaftNeu()
  const current = modules.find((m) => m.id === active)
  // Schon geöffnete Programme (26.10.2026, Ladezeiten): nach dem ersten Öffnen bleiben sie eingehängt wie bisher
  const [geoeffnet, setGeoeffnet] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    if (current) setGeoeffnet((s) => (s.has(current.id) ? s : new Set([...s, current.id])))
  }, [current])
  // Nur die Programme zu den eigenen Fächern (Paket 12) – geladen bleiben trotzdem alle
  const sichtbar = useSichtbareProgramme()
  /*
   * Aufgeklappte Gruppen der Leiste – je Sitzung (shared/sitzung.ts). Seit 10.10.2026 (Entscheidung der Lehrkraft) sind
   * zu Beginn jeder Sitzung ALLE Gruppen zugeklappt (nur „Meine Klassen" steht ohne Gruppe oben); innerhalb der Sitzung
   * bleibt, was die Lehrkraft auf- und zuklappt. Wird eine App geöffnet (auch per Sprung von der Startseite, aus der
   * Suche oder einem Verweis), klappt ihre Gruppe einmal auf – zuklappen lässt sie sich danach trotzdem.
   * Neuer Schlüssel: Der frühere („leiste-gruppen-zu") merkte die ZUgeklappten.
   */
  const [aufGruppen, setAufGruppen] = useOffenGemerkt<string[]>('leiste-gruppen-auf', [])
  const gruppeUmschalten = (id: string, offen: boolean): void =>
    setAufGruppen((alt) => (offen ? alt.filter((x) => x !== id) : [...new Set([...alt, id])]))
  useEffect(() => {
    const g = MODUL_GRUPPEN.find((x) => x.apps.includes(active))
    if (g) setAufGruppen((alt) => (alt.includes(g.id) ? alt : [...alt, g.id]))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Wechsel der App
  }, [active])
  // Der Tastenhorcher (unten) bleibt stehen; die aktuelle Liste liest er hier
  const sichtbarRef = useRef(sichtbar)
  sichtbarRef.current = sichtbar

  /*
   * Ausklappbare Leiste (Wunsch der Lehrkraft, 25.09.2026): Die Symbole allein waren nicht
   * für jedes Programm selbsterklärend. Auf schmalen Bildschirmen (Tablet hochkant, kleines
   * Fenster) bleibt sie schmal – dort braucht das Blatt jeden Zentimeter.
   */
  const [breitGewuenscht, setBreitGewuenscht] = useState(leseLeiste)
  const schmalerBildschirm = useMediaQuery('(max-width: 1100px)') ?? false
  const breit = breitGewuenscht && !schmalerBildschirm
  const umschalten = (): void => {
    const neu = !breitGewuenscht
    setBreitGewuenscht(neu)
    try {
      localStorage.setItem(LEISTE_KEY, neu ? '1' : '0')
    } catch {
      // ohne lokalen Speicher gilt die Wahl nur für diese Sitzung
    }
  }

  /*
   * Mit dem Finger (30.09.2026, shared/touch/MobilNavigation.tsx): Auf dem iPhone steht die
   * Navigation unten, auf dem iPad lässt sich die Seitenleiste ausblenden. Beide Male öffnet
   * „Programme" bzw. ein Wischen vom linken Rand die Programmliste. Am PC bleibt alles.
   */
  const touch = useTouch()
  const telefon = useTelefon()
  const [leisteAus, setLeisteAus] = useState(leseLeisteAus)
  const [schublade, setSchublade] = useState(false)
  // Ein Programm im eigenen Fenster (?einzeln=<id>, 02.10.2026): nur dieses Programm, ohne Leiste
  const einzeln = einzelnesProgramm()
  const ohneLeiste = Boolean(einzeln) || telefon || (touch && leisteAus)
  // Leiste dichter, solange sie sonst rollen müsste (09.10.2026, Notebook 1366 × 768) – shell/leistenDichte.ts
  const dichte = useLeistenDichte(`${breit}|${sichtbar.map((m) => m.id).join(',')}|${ohneLeiste}`, touch)
  const leisteAusblenden = (aus: boolean): void => {
    setLeisteAus(aus)
    try {
      localStorage.setItem(LEISTE_AUS_KEY, aus ? '1' : '0')
    } catch {
      // ohne lokalen Speicher gilt die Wahl nur für diese Sitzung
    }
  }
  const schubladeAuf = useCallback(() => setSchublade(true), [])
  useRandWischen(ohneLeiste, schubladeAuf)
  /*
   * Rahmen (10.10.2026, Entscheidung der Lehrkraft): Kopfleiste und Seitenleiste bilden ein „L" um den Inhalt – auf
   * jeder Seite, nur nicht im eigenen Fenster eines Programms. Die Info-Chips im Kopf bleiben aktuell (nur Server).
   */
  const rahmen = !einzeln
  // Schmale Kopfleiste am Telefon – und in jedem schmalen Fenster (bis 700 px), sonst würde der Titel die Chips verdrängen
  const schmalesFenster = useMediaQuery('(max-width: 700px)') ?? false
  const kopfSchmal = telefon || schmalesFenster
  useKopfDatenAktuell()
  // Leiste „Schul-Apps" beim Scrollen weg (15.12.2026, AppKopf.tsx useKopfWeg); ein anderes Programm zeigt sie wieder
  const kopfWeg = useKopfWeg((s) => s.weg)
  useEffect(() => {
    useKopfWeg.getState().zuruecksetzen()
  }, [active])
  const leisteBreite = ohneLeiste ? 0 : breit ? 232 : 76
  const navDaten: NavigationsDaten = { programme: sichtbar, active, laufpunkte, oeffnen: oeffneProgramm }
  useEffect(() => {
    if (!einzeln) return
    const m = modules.find((x) => x.id === einzeln)
    if (!m) return
    // Mit Dokument gleich dorthin, sonst die Übersicht der App
    if (einzelnesDokument()) openModule(m.id)
    else oeffneProgramm(m.id)
    document.title = `${m.name} – Schul-Apps`
    // Mit Dokument (z. B. ein Onlinetest aus der Liste): gleich öffnen
    const dok = einzelnesDokument()
    if (dok) void dokumentOeffnenWennBereit(m.id, dok)
  }, [einzeln])

  /*
   * Vor dem Schließen des Fensters alles sichern und dem Hauptprozess Bescheid geben – das
   * übernimmt die Auftragsleiste (shell/AuftragsLayer.tsx), weil sie vorher fragen muss,
   * wenn noch Aufträge laufen.
   */
  // Server mit der Exe „Schul-Apps Online": Fächer aus den IServ-Gruppen still abgleichen (Fachschaft)
  useEffect(() => {
    if (aufServer() && hatClient()) void faecherAusIservUebernehmen().catch(() => undefined)
  }, [])
  // Vorgaben der Fächer (13.10.2026, Fachobleute): Curriculum, Standards, schulinterne Operatoren
  useEffect(() => {
    void fachVorgabenLaden()
  }, [])

  // Im Browser (Zugang aus dem Netz) gibt es kein Schließen-Ereignis – dort zumindest anstoßen
  useEffect(() => {
    const weg = (): void => void sichereAlles()
    window.addEventListener('pagehide', weg)
    return () => window.removeEventListener('pagehide', weg)
  }, [])

  /*
   * Tastenkürzel der Hauptapp: Strg+1 … Strg+8 öffnen die SICHTBAREN Programme in der
   * Reihenfolge der Leiste (ausgeblendete zählen nicht mit – sonst stimmte die Ziffer nicht mit
   * der Stelle in der Leiste überein), Strg+0 die Startseite, Strg+P den Druck des vorderen Programms – aber nur, wenn
   * dort ein Editor mit Druck offen ist. Sonst bleibt Strg+P ohne Wirkung (am Rechner) bzw.
   * beim Browser (Zugang aus dem Netz).
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.defaultPrevented) return
      const ziffer = /^(Digit|Numpad)(\d)$/.exec(e.code)?.[2]
      if (ziffer !== undefined) {
        const n = Number(ziffer)
        const ziel = n === 0 ? 'home' : sichtbarRef.current[n - 1]?.id
        if (!ziel) return
        e.preventDefault()
        oeffneProgramm(ziel)
        return
      }
      if (e.code === 'KeyP' && druckeAktives()) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Hinweis, wenn die Modellliste im Hintergrund die KI-Auswahl aktualisiert hat
  useEffect(
    () =>
      window.api.ai.onModelsUpdated((notes) => {
        void useAppSettings.getState().load()
        void useMaskottchen.getState().lade()
        notifications.show({ title: 'KI-Modelle aktualisiert', message: notes.join(' '), autoClose: 12000 })
      }),
    []
  )

  /*
   * Warnung bei einem kostenlosen ChatGPT-Konto im Abo (03.10.2026): Codex bietet damit nur
   * Ersatzmodelle und keine Bilder – auf dem Server fiel das lange nicht auf. Einmal je Sitzung,
   * etwas verzögert, damit der Start nicht wartet.
   */
  useEffect(() => {
    if (!angemeldet || nurPcNetz()) return
    const t = setTimeout(() => {
      const ai = useAppSettings.getState().settings.ai
      const perAbo = ai.subscriptionAccepted.openai && (ai.access.openai === 'subscription' || ai.imageAccess.openai === 'subscription')
      if (!perAbo) return
      void window.api.ai
        .subscriptionStatus('openai')
        .then((s) => {
          if (!s.warnung) return
          notifications.show({
            id: 'abo-tarif',
            color: 'orange',
            title: 'ChatGPT-Konto im kostenlosen Tarif',
            message: (
              <>
                {s.warnung}{' '}
                <Anchor component="button" size="sm" onClick={() => (notifications.hide('abo-tarif'), openSettings('ki'))}>
                  Zu den Einstellungen
                </Anchor>
              </>
            ),
            autoClose: false
          })
        })
        .catch(() => undefined)
    }, 4000)
    return () => clearTimeout(t)
  }, [angemeldet])

  /*
   * Nach der Anmeldung die Einstellungen holen – VOR dem ersten Zeichnen der Oberflaeche.
   *
   * Vorher lief der Ladeaufruf schon beim Seitenaufbau, also bevor die PIN eingegeben war,
   * und scheiterte mit „Nicht angemeldet". Das Schullogo fehlte dann auf jedem Blatt
   * (gemeldet am 24.09.2026), ebenso Schulname, Farbschema und die uebrigen Einstellungen.
   */
  if (!angemeldet)
    return (
      <NetzAnmeldung
        onFertig={async () => {
          await useAppSettings.getState().load()
          setAngemeldet(true)
        }}
      />
    )

  return (
    <AppShell
      header={rahmen ? { height: kopfSchmal ? KOPF_HOEHE_TELEFON : KOPF_HOEHE, collapsed: kopfWeg && !kopfSchmal } : undefined}
      navbar={ohneLeiste ? undefined : { width: leisteBreite, breakpoint: 0 }}
      padding={0}
      className="app-rahmen"
      data-rahmen={rahmen || undefined}
    >
      {rahmen && (
        <AppShell.Header className="rahmen-kopf" withBorder={false}>
          <RahmenKopf telefon={kopfSchmal} eckeBreite={leisteBreite} />
        </AppShell.Header>
      )}
      {!ohneLeiste && (
        <AppShell.Navbar p={10} className="app-leiste" withBorder={false} data-breit={breit} data-dichte={dichte || undefined}>
          <AppShell.Section>
            <NavIcon label="Startseite" breit={breit} active={active === 'home'} onClick={() => openModule('home')}>
              {/* Roter Punkt: offene vertrauliche Hinweise (23.10.2026, Prüfung des Schulträgers, KrisenPunkt.tsx) */}
              <KrisenPunkt>
                <IconHome size={22} />
              </KrisenPunkt>
            </NavIcon>
            {/* „Materialien" in der Leiste wieder entfernt (10.10.2026, Wunsch der Lehrkraft) – am Telefon bleibt der Tab */}
          </AppShell.Section>
          {/*
          Die Programmliste rollt nur senkrecht und ohne eigenen Balken-Rahmen. Vorher lag sie in
          einer ScrollArea, deren waagerechter Balken unten als grauer Streifen über dem
          Einstellungs-Symbol stehen blieb.
        */}
          <AppShell.Section grow className="leiste-liste" mt="md">
            {/*
              Gruppen (03.10.2026, Entscheidung der Lehrkraft): Unterricht, Unterrichtsplanung,
              Leistungsüberprüfungen, Verwaltung. Ein Klick auf die Gruppe klappt ihre Apps auf oder zu;
              die Leiste merkt sich das je Sitzung (zu Beginn alle zu, 10.10.2026); die Gruppe einer geöffneten App klappt auf.
            */}
            {/* Ganz oben ohne Gruppe (09.10.2026): Meine Klassen – mit etwas Abstand zur ersten Gruppe (10.10.2026) */}
            <div className="leiste-oben">
            {LEISTE_OBEN.flatMap((id) => sichtbar.filter((m) => m.id === id)).map((m) => (
              <NavIcon
                key={m.id}
                label={m.name}
                breit={breit}
                active={active === m.id}
                badge={laufpunkte[m.id]}
                neu={fachschaftNeu[m.id]}
                bild={m.leistenbild}
                onClick={() => oeffneProgramm(m.id)}
                fenster={eigeneFensterMoeglich() ? () => inEigenemFenster(m.id) : undefined}
              >
                <m.icon size={22} />
              </NavIcon>
            ))}
            </div>
            {MODUL_GRUPPEN.map((g) => {
              // In der Reihenfolge der Gruppe (wie abgestimmt), nicht der Registrierung
              const apps = g.apps.flatMap((id) => sichtbar.filter((m) => m.id === id))
              if (!apps.length) return null
              const hatAktive = apps.some((m) => m.id === active)
              const offen = aufGruppen.includes(g.id)
              const Symbol = GRUPPEN_SYMBOL[g.id] ?? IconApps
              return (
                <div key={g.id} className="leiste-gruppe" data-gruppe={g.id} data-offen={offen}>
                  <GruppenKopf
                    label={g.name}
                    breit={breit}
                    bild={gruppenBild(g.id)}
                    offen={offen}
                    anzahl={apps.length}
                    active={hatAktive && !offen}
                    badge={!offen && apps.some((m) => laufpunkte[m.id] || fachschaftNeu[m.id])}
                    onClick={() => gruppeUmschalten(g.id, offen)}
                  >
                    <Symbol size={16} />
                  </GruppenKopf>
                  {offen && (
                    <div className="leiste-gruppe-apps">
                      {apps.map((m) => (
                        <NavIcon
                          key={m.id}
                          label={m.name}
                          breit={breit}
                          active={active === m.id}
                          badge={laufpunkte[m.id]}
                          neu={fachschaftNeu[m.id]}
                          bild={m.leistenbild}
                          onClick={() => oeffneProgramm(m.id)}
                          fenster={eigeneFensterMoeglich() ? () => inEigenemFenster(m.id) : undefined}
                        >
                          <m.icon size={22} />
                        </NavIcon>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
            {/* Apps ohne Gruppe (falls es künftig welche gibt) */}
            {sichtbar
              .filter((m) => !MODUL_GRUPPEN.some((g) => g.apps.includes(m.id)) && !LEISTE_OBEN.includes(m.id))
              .map((m) => (
                <NavIcon
                  key={m.id}
                  label={m.name}
                  breit={breit}
                  active={active === m.id}
                  badge={laufpunkte[m.id]}
                  neu={fachschaftNeu[m.id]}
                  bild={m.leistenbild}
                  onClick={() => oeffneProgramm(m.id)}
                  fenster={eigeneFensterMoeglich() ? () => inEigenemFenster(m.id) : undefined}
                >
                  <m.icon size={22} />
                </NavIcon>
              ))}
          </AppShell.Section>
          <AppShell.Section>
            {/*
              Namen ein-/ausklappen und (iPad) Leiste ausblenden in EINER Zeile (07.10.2026) – vorher zwei Zeilen;
              Farbe aus den Leisten-Variablen, damit das Symbol auch auf der farbigen Leiste zu sehen ist.
            */}
            {(!schmalerBildschirm || touch) && (
              <div className="leiste-umschalter-zeile">
                {!schmalerBildschirm && (
                  <Tooltip label={breit ? 'Namen einklappen' : 'Leiste mit Namen ausklappen'} position="right" withArrow disabled={touch}>
                    <ActionIcon
                      variant="subtle"
                      className="leiste-umschalter"
                      onClick={umschalten}
                      aria-label={breit ? 'Namen einklappen' : 'Leiste mit Namen ausklappen'}
                      aria-expanded={breit}
                      size={36}
                    >
                      {breit ? <IconLayoutSidebarLeftCollapse size={20} /> : <IconLayoutSidebarLeftExpand size={20} />}
                    </ActionIcon>
                  </Tooltip>
                )}
                {/* Mit dem Finger (iPad): die Leiste ganz ausblenden – dann mehr Platz für das Blatt */}
                {touch && (
                  <Tooltip label="Seitenleiste ganz ausblenden" position="right" withArrow disabled>
                    <ActionIcon
                      variant="subtle"
                      className="leiste-umschalter"
                      onClick={() => leisteAusblenden(true)}
                      aria-label="Seitenleiste ausblenden"
                      size={44}
                      data-leiste-ausblenden
                    >
                      <IconChevronsLeft size={20} />
                    </ActionIcon>
                  </Tooltip>
                )}
              </div>
            )}
            {/* Standard- / Expertenmodus (07.10.2026): links Standard, rechts Experte */}
            <ModusSchalter breit={breit} />
            <NavIcon label="Einstellungen" breit={breit} active={active === 'settings'} onClick={() => openModule('settings')}>
              <IconSettings size={22} />
            </NavIcon>
            {/* Server (02.10.2026): angemeldet bleibt man – abmelden geht nur hier, ausdrücklich */}
            {aufServer() && (
              <NavIcon label={`Abmelden (${serverIch()?.benutzer ?? ''})`} breit={breit} active={false} onClick={() => void abmelden()}>
                <IconLogout size={22} />
              </NavIcon>
            )}
          </AppShell.Section>
        </AppShell.Navbar>
      )}

      {/* Nach dem ersten Start und nach dem Zurücksetzen: die Einrichtung in drei Schritten */}
      {!einzeln && <Einrichtung />}

      <AppShell.Main className="app-main" data-mobil-tabs={telefon || undefined} data-rahmen={rahmen || undefined}>
        {/* Die Startseite wird bei jedem Zurückkommen neu aufgebaut – damit ist „Zuletzt bearbeitet" aktuell */}
        {active === 'home' && <Home />}
        {active === 'settings' && <SettingsPage />}
        {/* Themenbereiche über alle Programme (Paket 10b) – erreichbar von der Startseite */}
        {active === 'themen' && <Themenuebersicht />}
        {modules
          // Im eigenen Fenster nur dieses eine Programm
          .filter((m) => !einzeln || m.id === einzeln)
          // App-Freigaben (23.10.2026): gesperrte Apps gar nicht erst einhängen – sonst liefen sie im Hintergrund mit
          .filter((m) => appFreigegeben(m.id))
          // Erst nach dem ersten Öffnen (26.10.2026, Ladezeiten): jedes Programm ist ein eigenes Bündel (registry.ts) und
          // wird erst geladen, wenn es dran ist – danach bleibt es wie bisher im Hintergrund erhalten
          .filter((m) => m.id === current?.id || geoeffnet.has(m.id))
          .map((m) => (
            // Module bleiben gemountet, damit angefangene Arbeit beim Wechseln erhalten bleibt.
            <div key={m.id} hidden={m.id !== current?.id} className="module-container">
              {/* Zoom der Blätter je Programm (shared/touch/zoom.tsx); Programm für „In eigenem Fenster" */}
              <ZoomProgramm.Provider value={m.id}>
                <AktuellesProgramm.Provider value={m.id}>
                  {/* Gemeinsamer Kopf (Phase 6a): Name, Beschreibung, Farbe und Bild aus der Registry */}
                  <ProgrammInfo.Provider value={{ name: m.name, description: m.description, color: m.color, icon: m.icon, bild: m.leistenbild }}>
                    <Suspense
                      fallback={
                        <Center py="xl" data-programm-laedt={m.id}>
                          <Loader />
                        </Center>
                      }
                    >
                      <m.component active={m.id === current?.id} />
                    </Suspense>
                  </ProgrammInfo.Provider>
                </AktuellesProgramm.Provider>
              </ZoomProgramm.Provider>
            </div>
          ))}
      </AppShell.Main>

      {telefon && !einzeln && (
        <MobilTabs
          daten={navDaten}
          mehrOffen={schublade}
          setMehrOffen={setSchublade}
          {...(aufServer() ? { abmelden: () => void abmelden(), benutzer: serverIch()?.benutzer ?? '' } : {})}
        />
      )}
      {!telefon && ohneLeiste && !einzeln && <LeistenGriff onClick={schubladeAuf} />}
      {!telefon && ohneLeiste && !einzeln && (
        <ProgrammSchublade
          offen={schublade}
          onClose={() => setSchublade(false)}
          position={telefon ? 'bottom' : 'left'}
          daten={navDaten}
          onLeisteEinblenden={telefon ? undefined : () => leisteAusblenden(false)}
        />
      )}

      {/* Laufende und fertige Hintergrund-Aufträge – unten rechts über allen Programmen */}
      <AuftragsLayer />
      <GesperrteApp />
      <AnsichtBand />
      {/* Datenschutzhinweis vor dem Hochladen an eine KI (Großprogramm 0.4) */}
      <DatenschutzDialog />
      {/* Freigabe für die Fachschaft ohne erkanntes Fach: Frage nach dem Fach (10.10.2026) */}
      <FachschaftFachFrage />
    </AppShell>
  )
}

/**
 * Ein Eintrag der Leiste: schmal nur das Symbol mit Tooltip, breit Symbol und Name.
 * `badge` setzt einen Punkt ans Symbol (z. B. solange im Programm ein Auftrag läuft).
 *
 * `bild` (Paket 10a, Entscheidung der Lehrkraft): Die Programme zeigen hier ihre
 * Illustration von der Startseite, verkleinert – dieselben Bilder überall, statt zweier
 * Bildsprachen. Das Bild bringt seine eigene farbige Kachel mit; deshalb wird es nicht
 * eingefärbt. Der aktive Knopf hebt sich durch die Fläche UM das Bild ab (Themenfarbe, in
 * der farbigen Leiste weiß), die ruhenden Knöpfe bleiben ohne Fläche. Ohne Bild gilt das
 * Vektorsymbol wie bisher.
 */
/** Symbole der Gruppen in der Leiste */
const GRUPPEN_SYMBOL: Record<string, typeof IconApps> = {
  unterricht: IconChalkboard,
  planung: IconListDetails,
  pruefung: IconClipboardCheck,
  verwaltung: IconFolders
}

function NavIcon(props: {
  label: string
  active: boolean
  breit: boolean
  badge?: boolean
  /** Zahl neuer Freigaben der Fachschaft für diese App (09.10.2026) */
  neu?: number
  bild?: string
  onClick: () => void
  /**
   * Doppelklick: „In eigenem Fenster öffnen" (06.10.2026, Wunsch der Lehrkraft). Vorher öffnete ein Rechtsklick ein
   * kleines Menü – das blieb nach einem Klick auf die App offen stehen.
   */
  fenster?: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return <NavKnopf {...props} />
}

/**
 * Kopf einer Gruppe in der Leiste (06.10.2026, Befund der Lehrkraft: „designtechnisch nicht klar, was die Obermenüs und
 * was die Untermenüs sind"). Bis dahin trug die Gruppe dieselbe große Bildkachel wie ihre Apps. Jetzt:
 *  - Kopf: schmal, mit kleinem Symbol, Name in Kapitälchen-Optik und Pfeil (auf/zu) – sieht aus wie eine Überschrift,
 *    nicht wie ein Programm. In der schmalen Leiste eine flache Pille mit Symbol und Pfeil.
 *  - Apps darunter: die großen Kacheln in einer getönten Schale mit Akzentstreifen (app.css `.leiste-gruppe-apps`).
 * Farben aus den Variablen des Themas – hell, dunkel und die farbige Leiste.
 */
function GruppenKopf(props: {
  label: string
  breit: boolean
  bild?: string
  offen: boolean
  anzahl: number
  active: boolean
  badge?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const Pfeil = props.offen ? IconChevronDown : IconChevronRight
  // Am iPad blieb der Tooltip nach dem Antippen stehen (09.10.2026) – mit dem Finger ohne Tooltips
  const touch = useTouch()
  const symbol = props.bild ? <img src={props.bild} className="leiste-kopf-bild" alt="" aria-hidden="true" draggable={false} /> : props.children
  const knopf = (
    <UnstyledButton
      onClick={props.onClick}
      aria-label={props.label}
      aria-expanded={props.offen}
      className={`leiste-kopf ${props.breit ? 'leiste-kopf-breit' : 'leiste-kopf-schmal'}`}
      data-active={props.active}
      data-offen={props.offen}
      data-leiste-gruppe-kopf
    >
      <Indicator disabled={!props.badge} size={8} offset={2} processing color="orange" position="top-end">
        <span className="leiste-kopf-symbol">{symbol}</span>
      </Indicator>
      {props.breit && <span className="leiste-kopf-text">{props.label}</span>}
      {props.breit && !props.offen && <span className="leiste-kopf-zahl">{props.anzahl}</span>}
      <Pfeil size={props.breit ? 14 : 12} className="leiste-kopf-pfeil" />
    </UnstyledButton>
  )
  return props.breit ? (
    knopf
  ) : (
    <Tooltip label={`${props.label} – ${props.offen ? 'zuklappen' : `aufklappen (${props.anzahl})`}`} position="right" withArrow disabled={touch}>
      {knopf}
    </Tooltip>
  )
}

function NavKnopf(props: {
  label: string
  active: boolean
  breit: boolean
  badge?: boolean
  /** Zahl neuer Freigaben der Fachschaft für diese App (09.10.2026) */
  neu?: number
  bild?: string
  onClick: () => void
  fenster?: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const doppel = props.fenster ? { onDoubleClick: props.fenster, 'data-doppelklick-fenster': '' } : {}
  // Mit dem Finger keine Tooltips (09.10.2026): am iPad blieb „Meine Klassen / Doppelklick: eigenes Fenster" nach dem Antippen offen
  const touch = useTouch()
  // Farben kommen aus dem gewählten Thema (bei farbiger Leiste per app.css)
  const variant = props.active ? 'filled' : props.bild ? 'subtle' : 'light'
  const color = props.active ? undefined : 'gray'
  const symbol = (
    <Indicator disabled={!props.badge} size={10} offset={props.bild ? 2 : 4} processing color="orange" position="top-end">
      <Indicator
        disabled={!props.neu}
        label={props.neu}
        size={16}
        offset={props.bild ? 2 : 4}
        color="orange"
        position="bottom-end"
        title={props.neu ? `${props.neu} neu von der Fachschaft – in der Bibliothek unter „Auch Fachschaftsmaterial“` : undefined}
        data-fachschaft-neu={props.neu || undefined}
      >
        {props.bild ? (
          <img src={props.bild} className="nav-bild" width={props.breit ? 30 : 40} height={props.breit ? 30 : 40} alt="" aria-hidden="true" draggable={false} />
        ) : (
          props.children
        )}
      </Indicator>
    </Indicator>
  )
  if (props.breit)
    return (
      <Button
        onClick={props.onClick}
        {...doppel}
        title={props.fenster ? 'Doppelklick: in eigenem Fenster öffnen' : undefined}
        aria-label={props.label}
        className="nav-icon nav-breit"
        data-active={props.active}
        data-bild={Boolean(props.bild)}
        variant={variant}
        color={color}
        leftSection={symbol}
        justify="flex-start"
        fullWidth
        h={48}
        radius="md"
        mb={8}
      >
        {props.label}
      </Button>
    )
  return (
    <Tooltip
      label={
        props.fenster ? (
          <>
            {props.label}
            <br />
            <span style={{ opacity: 0.7, fontSize: 11 }}>Doppelklick: eigenes Fenster</span>
          </>
        ) : (
          props.label
        )
      }
      position="right"
      withArrow
      disabled={touch}
    >
      <ActionIcon
        onClick={props.onClick}
        {...doppel}
        aria-label={props.label}
        className="nav-icon"
        data-active={props.active}
        data-bild={Boolean(props.bild)}
        variant={variant}
        color={color}
        size={56}
        radius="md"
        mb={8}
      >
        {symbol}
      </ActionIcon>
    </Tooltip>
  )
}
