import { VokabelStimmenCard } from '../shared/medien/VokabelStimmen'
import { einrichtungNeuStarten } from './einrichtungNeu'
import { ActionIcon, Anchor, Badge, Box, Button, Card, Checkbox, Container, Divider, Group, Modal, PasswordInput, ScrollArea, SegmentedControl, Select, SimpleGrid, Stack, Switch, Tabs, Text, Title, Tooltip, UnstyledButton, useComputedColorScheme, Alert } from '@mantine/core'
import {
  IconCheck,
  IconDeviceDesktop,
  IconDeviceTablet,
  IconTool,
  IconExternalLink,
  IconFileText,
  IconMoon,
  IconPalette,
  IconBooks,
  IconPhoto,
  IconRefresh,
  IconKey,
  IconWand,
  IconSchool,
  IconSparkles,
  IconSun
} from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { PasswortAendern } from '../shared/PasswortAendern'
import {
  AI_PROVIDERS,
  AiAccess,
  AiProviderId,
  AppSettings,
  CefrTable,
  ColorSchemeSetting,
  ImageProviderId,
  ModelKind,
  ModelListResult,
  SecretName,
  SUBSCRIPTIONS,
  aboInfo
} from '@shared/types'
import { useAppSettings } from '../shared/settingsStore'
import { openSettings, SettingsTab, useNavigation } from '../shared/navigation'
import SubscriptionSetup, { ImageTestRow } from './SubscriptionSetup'
import { anbieterGruppen, KompatibelZugang } from './KompatibelZugang'
import { istKompatibel, type KompatibelId } from '@shared/kiAnbieter'
import { AppTheme, kopfVerlauf, mix, THEMES } from '../shared/themes'
import DropZone, { FILE_TYPES } from '../shared/components/DropZone'
import { normalizeImage, notifyError, notifySuccess, readFileAsDataUrl } from '../shared/util'
import { CITATION_STYLES } from '../shared/citation'
import GradeScaleSettings from './GradeScaleSettings'
import KorrekturzeichenSettings from './KorrekturzeichenSettings'
import SchreibanteilSettings from './SchreibanteilSettings'
import MaskottchenSettings from './MaskottchenSettings'
import ProblemWoerterCard from './ProblemWoerterCard'
import KrisenPushKarte from './KrisenPushKarte'
import FachfarbenSettings from './FachfarbenSettings'
import NetzwerkCard from './NetzwerkCard'
import WartungCard from './WartungCard'
import SicherungenCard from './SicherungenCard'
import { EigenesMaterialSichernCard, ThemenbereicheCard } from './EigenesMaterialCard'
import VerbrauchCard from './VerbrauchCard'
import { schuleFest } from '@shared/schulFest'
import type { SchulEinrichtung } from '@shared/schulEinrichtung'
import { ladeServerSchule } from '../shared/serverSchule'
import { KlappKarte } from '../shared/components/KlappKarte'
import { meldeKiStatus, useKiStatus, useSchluesselDa } from './kiStatus'
import { verbrauchSichtbar } from '@shared/verbrauch'
import { bildKiStatus, bildsucheStatus, hoertextStatus, textKiStatus } from '@shared/einstellungsStatus'
import { imNetz } from '../shared/netzZugang'
import { amPc, appFreigegeben, aufIos, aufServer, hatClient, nurPcNetz, serverIch } from '../shared/plattform'
import PictogramStudio from './PictogramStudio'
import { PcKiVerbindung, PcKiWahl } from './PcKiZugang'
import AblageCard from './AblageCard'
import IservCard from './IservCard'
import { PICTOGRAMS } from '../modules/arbeitsblatt/render/pictograms'
import { PictogramIcon } from '../modules/arbeitsblatt/render/Pictogram'
import HaeufigSelect from '../shared/components/HaeufigSelect'
import SchulnameFeld from './Schulsuche'
import BriefkopfFelder from './BriefkopfFelder'
import { stateInfo } from '../modules/arbeitsblatt/didactics/states'
import { EigeneFaecherFeld, ProgrammeAnzeigenCard } from './ProgrammeAnzeigen'
import MeinFach from './MeinFach'
import { personenbezogenesAbmelden } from '@shared/lokaleDaten'

/**
 * Die Einstellungen in Reitern.
 *
 * Vorher standen alle Karten untereinander auf einer sehr langen Seite – der
 * Notenschlüssel lag hinter dem KI-Zugang, und wer ihn suchte, scrollte an sechs Karten
 * vorbei. Die Reiter sind nach der Frage geordnet, die man im Kopf hat, wenn man hierher
 * kommt: Wo unterrichte ich? Wie soll Material aussehen? Womit arbeitet die KI?
 *
 * Der gewählte Reiter wird NICHT gespeichert: Man kommt fast immer wegen einer bestimmten
 * Sache her, und dann ist der erste Reiter der bessere Startpunkt als der letzte, den man
 * vor drei Wochen offen hatte. Kommt man über einen Hinweis in einem Programm her
 * („KI-Zugang einrichten"), öffnet der Navigations-Store gleich den passenden Reiter.
 */
export default function SettingsPage(): React.JSX.Element {
  const { settings, update } = useAppSettings()
  const gewuenscht = useNavigation((s) => s.settingsTab)
  const setTab = useNavigation((s) => s.setSettingsTab)
  // Mein Fach (13.10.2026): Fachobleute und Admins am Server
  const meinFach = aufServer() && (serverIch()?.rolle === 'admin' || Boolean(serverIch()?.fachobmann?.length))
  const [passwortOffen, setPasswortOffen] = useState(false)
  // Verbrauch nur, wenn mindestens ein KI-Zugang eingerichtet ist (09.10.2026)
  const kiStand = useKiStatus()
  const elevenlabsDa = useSchluesselDa('elevenlabs')
  // KI-Zugang, Netzwerk und Wartung gibt es nur am Rechner – vom Tablet aus gilt dann der erste Reiter
  const tab =
    (imNetz() && (['netzwerk', 'wartung'].includes(gewuenscht) || (nurPcNetz() && gewuenscht === 'ki'))) || (aufIos() && gewuenscht === 'netzwerk')
      ? 'schule'
      : gewuenscht

  return (
    <Tabs
      value={tab}
      onChange={(v) => v && setTab(v as SettingsTab)}
      orientation="horizontal"
      keepMounted={false}
      h="100%"
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      <Container size="md" pt={40} pb={0} w="100%">
        <Title order={2} mb="md">
          Einstellungen
        </Title>
        {/* Server: Konto und Abmelden – auch auf dem Telefon, wo die Leiste fehlt (02.10.2026) */}
        {aufServer() && (
          <Group justify="space-between" mb="md" data-konto>
            <Group gap="xs" wrap="wrap">
              <Text size="sm" c="dimmed">
                Angemeldet als {serverIch()?.name || serverIch()?.benutzer} ({serverIch()?.benutzer})
              </Text>
              {/* Einrichtung neu starten (23.10.2026, Wunsch der Lehrkraft): mit allen eingetragenen Angaben zum Ändern */}
              <Button size="xs" variant="subtle" leftSection={<IconWand size={14} />} onClick={einrichtungNeuStarten} data-einrichtung-neu>
                Einrichtung neu starten
              </Button>
            </Group>
            <Group gap="xs">
              {/* Datenschutz und Impressum (22.10.2026, Prüfung des Schulträgers) – öffentliche Seiten des Servers */}
              <Anchor href="/datenschutz" target="_blank" rel="noopener" size="xs" c="dimmed" data-link-datenschutz>
                Datenschutz
              </Anchor>
              <Anchor href="/impressum" target="_blank" rel="noopener" size="xs" c="dimmed" data-link-impressum>
                Impressum
              </Anchor>
              {serverIch()?.quelle !== 'iserv' && (
                <Button size="xs" variant="light" leftSection={<IconKey size={14} />} onClick={() => setPasswortOffen(true)} data-passwort-knopf>
                  Passwort ändern
                </Button>
              )}
              <Button
                size="xs"
                variant="light"
                color="gray"
                onClick={() =>
                  // Personenbezogenes aus dem Gerät nehmen (23.10.2026, Nachprüfung des Schulträgers)
                  void Promise.resolve(personenbezogenesAbmelden())
                    .then(() => fetch('/auth/abmelden', { method: 'POST', headers: { 'x-schulapps-token': 'server' } }))
                    .catch(() => undefined)
                    .then(() => window.location.assign('/anmelden'))
                }
              >
                Abmelden
              </Button>
            </Group>
          </Group>
        )}
        {passwortOffen && (
          <Modal opened onClose={() => setPasswortOffen(false)} title="Passwort ändern">
            <PasswortAendern fertig={() => setPasswortOffen(false)} />
          </Modal>
        )}
        <Tabs.List>
          <Tabs.Tab value="schule" leftSection={<IconSchool size={16} />}>
            Schule
          </Tabs.Tab>
          <Tabs.Tab value="material" leftSection={<IconFileText size={16} />}>
            Material
          </Tabs.Tab>
          <Tabs.Tab value="darstellung" leftSection={<IconPalette size={16} />}>
            Darstellung
          </Tabs.Tab>
          {/* Mein Fach (13.10.2026): schulweite Vorgaben – nur Fachobleute und Admins, nur mit dem Server */}
          {meinFach && (
            <Tabs.Tab value="meinfach" leftSection={<IconBooks size={16} />} data-reiter-mein-fach>
              Mein Fach
            </Tabs.Tab>
          )}
          {/*
           * KI-Zugang und Netzwerk gibt es nur am Rechner.
           *
           * Beide richten etwas auf DIESEM Rechner ein – Anmeldefenster der KI-Anbieter,
           * den Netzzugang selbst. Vom Tablet aus wäre das wirkungslos oder gefährlich,
           * deshalb sind die Aufrufe gesperrt. Die Reiter dann trotzdem zu zeigen hieße,
           * jemanden in eine Fehlermeldung laufen zu lassen.
           */}
          {!nurPcNetz() && (
            <Tabs.Tab value="ki" leftSection={<IconSparkles size={16} />}>
              KI-Zugang
            </Tabs.Tab>
          )}
          <Tabs.Tab value="dienste" leftSection={<IconPhoto size={16} />}>
            Bilder und Hörtexte
          </Tabs.Tab>
          {/* Den Zugang aus dem Netz gibt es nur am PC – nicht im Browser und nicht in der iPad-App */}
          {amPc() && (
            <Tabs.Tab value="netzwerk" leftSection={<IconDeviceTablet size={16} />}>
              Netzwerk
            </Tabs.Tab>
          )}
          {/*
           * Wartung nur am Rechner: Das Zurücksetzen leert die Ablage DIESES Rechners.
           * Vom Tablet aus wäre das eine Fernsteuerung, die niemand erwartet.
           */}
          {!imNetz() && (
            <Tabs.Tab value="wartung" leftSection={<IconTool size={16} />}>
              Wartung
            </Tabs.Tab>
          )}
        </Tabs.List>
      </Container>

      <ScrollArea style={{ flex: 1 }}>
        <Container size="md" py="lg">
          <Tabs.Panel value="schule">
            <Stack gap="lg">
              <SchoolCard settings={settings} update={update} />
              <ProgrammeAnzeigenCard settings={settings} update={update} />
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="material">
            <Stack gap="lg">
              {/* Nur iPad: wohin erstellte Dateien kommen (30.09.2026) */}
              {aufIos() && <AblageCard settings={settings} update={update} />}
              {/* IServ per WebDAV: iPad (01.10.2026) und PC (02.10.2026) – nicht im Browser des Netzzugangs */}
              {(!imNetz() || hatClient()) && <IservCard settings={settings} update={update} />}
              {/* Aus dem entfallenen Menü „Daten und Material" (09.10.2026) */}
              <ThemenbereicheCard />
              <EigenesMaterialSichernCard />
              {/* Am Server legt die Verwaltung die Fachfarben für alle fest (09.10.2026); in der Exe bleiben es die eigenen */}
              {aufServer() ? (
                <Card withBorder padding="lg" data-fachfarben-schule>
                  <Title order={4} mb={4}>
                    Fachfarben
                  </Title>
                  <Text size="sm" c="dimmed">
                    Die Fachfarben gelten für die ganze Schule und werden von der Schulverwaltung festgelegt („Schule & Daten“ › Schule). Sie färben alle
                    Materialien, die Fachordner der Lernenden und „Meine Klassen“.
                  </Text>
                </Card>
              ) : (
                <FachfarbenSettings settings={settings} update={update} />
              )}
              {/* Empfindlichkeit der Problemwörter (12.10.2026) – nur am Server, dort liegen die Kurse */}
              {aufServer() && serverIch()?.rolle !== 'schueler' && (appFreigegeben('sprachenlernen') || appFreigegeben('meineklassen')) && <ProblemWoerterCard />}
              {/* Benachrichtigung für vertrauliche Hinweise (23.10.2026, Prüfung des Schulträgers, KrisenPushKarte.tsx) */}
              {aufServer() && serverIch()?.rolle !== 'schueler' && <KrisenPushKarte />}
              <GradeScaleSettings settings={settings} update={update} />
              {/* App-Freigaben (23.10.2026): Einstellungen nur zu Apps, die freigegeben sind */}
              {(appFreigegeben('rueckmeldung') || appFreigegeben('onlinetest')) && <KorrekturzeichenSettings settings={settings} update={update} />}
              {appFreigegeben('klassenarbeit') && <SchreibanteilSettings settings={settings} update={update} />}
              <MaskottchenSettings settings={settings} update={update} />
              <Card withBorder padding="lg">
                <Title order={4} mb="md">
                  KI-Kennzeichnung und Datenschutz
                </Title>
                <Stack gap="sm">
                  <Select
                    label="KI-Vermerk auf neuen Materialien"
                    description="Mit KI erstellte Materialien tragen in den Dateieigenschaften von Word und PDF immer eine maschinenlesbare Kennzeichnung. Sichtbar steht der Vermerk nach der Wahl hier; am einzelnen Material lässt sie sich in den Blattoptionen ändern."
                    data={[
                      { value: 'loesung', label: 'Nur im Lösungsteil' },
                      { value: 'ueberall', label: 'Auf jeder Seite' },
                      { value: 'aus', label: 'Nicht anzeigen' }
                    ]}
                    value={settings.kiVermerk ?? 'loesung'}
                    onChange={(v) => v && update({ kiVermerk: v as AppSettings['kiVermerk'] })}
                    allowDeselect={false}
                  />
                  <Switch
                    label="Namen vor dem Senden an die KI durch Kürzel ersetzen"
                    description="Erkannte Vor- und Nachnamen in hochgeladenen Texten werden vor der Anfrage durch S1, S2 … ersetzt. Die Zuordnung bleibt auf diesem Rechner. In Fotos und Scans lassen sich Namen nicht zuverlässig finden – die bitte vorher schwärzen."
                    checked={settings.datenschutz?.namenErsetzen !== false}
                    onChange={(e) => update({ datenschutz: { ...settings.datenschutz, namenErsetzen: e.currentTarget.checked } })}
                  />
                  {settings.datenschutz?.hinweisBestaetigt && (
                    <Group gap="xs">
                      <Text size="xs" c="dimmed">
                        Datenschutzhinweis bestätigt am {new Date(settings.datenschutz.hinweisBestaetigt).toLocaleDateString('de-DE')}.
                      </Text>
                      <Button size="compact-xs" variant="subtle" onClick={() => update({ datenschutz: { ...settings.datenschutz, hinweisBestaetigt: '' } })}>
                        Beim nächsten Hochladen wieder zeigen
                      </Button>
                    </Group>
                  )}
                </Stack>
              </Card>
              <Card withBorder padding="lg">
                <Title order={4} mb="md">
                  Quellenangaben
                </Title>
                <Select
                  label="Quellenangaben nach"
                  description={CITATION_STYLES.find((c) => c.value === (settings.citationStyle ?? 'deutsch'))?.description}
                  data={CITATION_STYLES.map((c) => ({ value: c.value, label: c.label }))}
                  value={settings.citationStyle ?? 'deutsch'}
                  onChange={(v) => v && update({ citationStyle: v as AppSettings['citationStyle'] })}
                  allowDeselect={false}
                />
                <Text size="xs" c="dimmed" mt={6}>
                  Beispiel: {CITATION_STYLES.find((c) => c.value === (settings.citationStyle ?? 'deutsch'))?.example}
                </Text>
              </Card>
              <Card withBorder padding="lg">
                <Title order={4} mb="md">
                  Symbole
                </Title>
                <PictogramField />
              </Card>
            </Stack>
          </Tabs.Panel>

          {meinFach && (
            <Tabs.Panel value="meinfach">
              <MeinFach />
            </Tabs.Panel>
          )}
          <Tabs.Panel value="darstellung">
            <AppearanceCard settings={settings} update={update} />
          </Tabs.Panel>

          {!nurPcNetz() && (
            <Tabs.Panel value="ki">
              <Stack gap="md">
                {/* Verbrauch oben, nur mit eingerichtetem Zugang; alle Karten eingeklappt (09.10.2026, Wunsch der Lehrkraft) */}
                {verbrauchSichtbar(kiStand) && <VerbrauchCard elevenlabs={Boolean(elevenlabsDa)} />}
                <AiCard settings={settings} update={update} klappbar />
              </Stack>
            </Tabs.Panel>
          )}

          <Tabs.Panel value="dienste">
            <Stack gap="lg">
              {/*
                Die Bild-KI stand bis 25.09.2026 im Reiter „KI-Zugang". Gesucht wurde sie aber hier,
                bei Bildern und Hörtexten – und die Piktogramm-Werkstatt verwies auf sie. Am Tablet
                nicht: Die Anmeldung beim Anbieter läuft auf dem Rechner.
              */}
              {!nurPcNetz() && <ImageAiCard settings={settings} update={update} klappbar />}
              <BildsucheKarte>
                <SecretField
                  name="pixabay"
                  label="Pixabay-API-Schlüssel (optional)"
                  placeholder="kostenlos unter pixabay.com/api/docs"
                  keyUrl="pixabay.com/api/docs"
                />
                <Text size="xs" c="dimmed" mt="xs">
                  Die Openverse-Suche funktioniert ohne Schlüssel.
                </Text>
              </BildsucheKarte>

              <HoertextCard settings={settings} update={update} klappbar />
              {/* Video-KI der Lernvideos (Etappe 3, 10.12.2026) */}
              {appFreigegeben('lernvideos') && <LernvideoKiCard />}
              {/* Untertitel für die Szenenliste zu Filmen (24.12.2026) */}
              {appFreigegeben('arbeitsblatt') && <UntertitelCard />}
              {/* Gesprächs-KI für das Sprechprüfungstraining (19.10.2026) – getrennt von der Hörtexte-KI */}
              {(appFreigegeben('sprechpruefungen') || appFreigegeben('sprachenlernen') || appFreigegeben('meineklassen')) && <GespraechCard settings={settings} update={update} />}
              {/* Standardstimme je Sprache für die Vokabel-Aussprache (05.10.2026) */}
              <VokabelStimmenCard klappbar />
            </Stack>
          </Tabs.Panel>

          {amPc() && (
            <Tabs.Panel value="netzwerk">
              <NetzwerkCard settings={settings} update={update} />
            </Tabs.Panel>
          )}
          {!imNetz() && (
            <Tabs.Panel value="wartung">
              <Stack gap="md">
                <SicherungenCard />
                <WartungCard />
              </Stack>
            </Tabs.Panel>
          )}
        </Container>
      </ScrollArea>
    </Tabs>
  )
}

type Update = (patch: Parameters<ReturnType<typeof useAppSettings.getState>['update']>[0]) => Promise<void>

// ---------- Darstellung ----------

export function AppearanceCard({ settings, update }: { settings: AppSettings; update: Update }): React.JSX.Element {
  const scheme = useComputedColorScheme('light')
  /*
   * Ohne Einklappen: Die Karte steht allein in ihrem Reiter (und allein im Schritt der
   * Einrichtung). Zugeklappt stand dort nur eine Überschrift, und der Pfeil war ein Klick
   * mehr ohne Nutzen.
   */
  return (
    <Card withBorder padding="lg">
      <Title order={4} mb="md">
        Darstellung
      </Title>
      <div>
        {/* Standard-/Expertenmodus (07.10.2026) – auch hier, damit man ihn findet; Schalter sonst links in der Leiste */}
        <Text size="sm" fw={500} mb={4}>
          Bedienung
        </Text>
        <SegmentedControl
          value={settings.oberflaeche === 'standard' ? 'standard' : 'experte'}
          onChange={(v) => update({ oberflaeche: v as 'standard' | 'experte' })}
          data={[
            { value: 'standard', label: 'Standardmodus' },
            { value: 'experte', label: 'Expertenmodus' }
          ]}
          data-modus-einstellung
        />
        <Text size="xs" c="dimmed" mt={4} mb="lg">
          Der Standardmodus zeigt in jedem Programm nur das Wichtigste; Feineinstellungen öffnet „Alle Optionen“ am Ende des Schritts. Der Expertenmodus zeigt
          alles. Einstellungen gehen beim Wechsel nicht verloren. Umschalten auch links in der Leiste.
        </Text>
        <Text size="sm" fw={500} mb={4}>
          Modus
        </Text>
        <SegmentedControl
          value={settings.appearance.colorScheme}
          onChange={(v) => update({ appearance: { colorScheme: v as ColorSchemeSetting } })}
          data={[
            {
              value: 'light',
              label: <ModeLabel icon={<IconSun size={16} />} text="Hell" />
            },
            {
              value: 'dark',
              label: <ModeLabel icon={<IconMoon size={16} />} text="Dunkel" />
            },
            {
              value: 'auto',
              label: <ModeLabel icon={<IconDeviceDesktop size={16} />} text="Wie Windows" />
            }
          ]}
        />
        <Text size="sm" fw={500} mt="lg" mb={6}>
          Thema
        </Text>
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
          {THEMES.map((t) => (
            <UnstyledButton
              key={t.id}
              className="theme-swatch"
              data-active={settings.appearance.theme === t.id}
              onClick={() => update({ appearance: { theme: t.id } })}
              p="sm"
              style={{ borderRadius: 10 }}
            >
              <ThemePreview theme={t} scheme={scheme} />
              <Text size="sm" fw={600} mt={8}>
                {t.label}
              </Text>
              <Text size="xs" c="dimmed" lh={1.3}>
                {t.description}
              </Text>
            </UnstyledButton>
          ))}
        </SimpleGrid>
        <Text size="xs" c="dimmed" mt="sm">
          Das Thema ändert Farben, Schriften, Ecken, Navigation und Karten der Oberfläche. Tests und Arbeitsblätter werden davon nicht verändert.
        </Text>
      </div>
    </Card>
  )
}

/** Miniatur der Oberfläche im jeweiligen Thema (Leiste, Kopfbereich, Karte, Knopf). */
function ThemePreview({ theme: t, scheme }: { theme: AppTheme; scheme: 'light' | 'dark' }): React.JSX.Element {
  const p = scheme === 'dark' ? t.dark : t.light
  const radius = { xs: 2, sm: 4, md: 6, lg: 9, xl: 13 }[String(t.radius)] ?? 0
  const primary = t.primary[scheme === 'dark' ? t.primaryShade.dark : t.primaryShade.light]
  // Rahmen (10.10.2026): Leiste und Kopf in jedem Thema farbig – dunkles Ende des Kopfverlaufs
  const filledNav = true
  const kopf = kopfVerlauf(t, scheme)
  const card: React.CSSProperties = {
    background: t.cards === 'flat' ? mix(p.surface, p.bg, 0.3) : p.surface,
    borderRadius: radius,
    padding: '5px 7px',
    border: t.cards === 'bold' ? `2px solid ${p.text}` : t.cards === 'border' ? `1px solid ${p.border}` : '1px solid transparent',
    boxShadow: t.cards === 'shadow' ? '0 2px 6px rgba(0,0,0,0.15)' : t.cards === 'bold' ? `2px 2px 0 ${primary}` : 'none'
  }
  return (
    <div className="theme-preview" style={{ background: p.bg }}>
      <div
        style={{
          width: 22,
          background: kopf.bis,
          borderRight: `1px solid ${filledNav ? 'transparent' : p.border}`,
          padding: '6px 4px'
        }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              height: 12,
              marginBottom: 4,
              borderRadius: Math.min(radius, 4),
              background: i === 0 ? (filledNav ? '#fff' : primary) : filledNav ? 'rgba(255,255,255,0.25)' : p.border
            }}
          />
        ))}
      </div>
      <div
        style={{
          flex: 1,
          padding: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
          minWidth: 0
        }}
      >
        <div
          style={{
            background: `linear-gradient(90deg, ${kopf.bis}, ${kopf.von})`,
            borderRadius: radius,
            color: '#fff',
            padding: '3px 7px',
            fontFamily: t.headingFontFamily,
            fontWeight: Number(t.headingWeight),
            fontSize: 12
          }}
        >
          Aa Schul-Apps
        </div>
        <div style={card}>
          <div
            style={{
              fontFamily: t.fontFamily,
              fontSize: 9,
              color: p.dimmed,
              whiteSpace: 'nowrap',
              overflow: 'hidden'
            }}
          >
            Vokabeltest
          </div>
          <div style={{ display: 'flex', gap: 4, marginTop: 3 }}>
            <div
              style={{
                height: 8,
                width: 30,
                borderRadius: radius,
                background: primary
              }}
            />
            <div
              style={{
                height: 8,
                width: 22,
                borderRadius: radius,
                border: `1px solid ${p.border}`,
                background: p.surface
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function ModeLabel({ icon, text }: { icon: React.ReactNode; text: string }): React.JSX.Element {
  return (
    <Group gap={6} wrap="nowrap" px={4}>
      {icon}
      <span>{text}</span>
    </Group>
  )
}

// ---------- KI ----------

export function AiCard({ settings, update, klappbar = false }: { settings: AppSettings; update: Update; klappbar?: boolean }): React.JSX.Element {
  const { ai } = settings
  const stand = useKiStatus()
  const textInfo = AI_PROVIDERS.find((p) => p.id === ai.textProvider)!
  const [reloadKey, setReloadKey] = useState(0)
  /*
   * Den Abo-Zugang gibt es auf dem iPad nicht direkt (kein Programm des Anbieters). Dort heißt
   * die Wahl „API-Schlüssel" oder „Abo über den PC": Die App am PC erzeugt mit IHREM Zugang
   * (30.09.2026, mobil/pcKi.ts).
   */
  const ios = aufIos()
  const ueberPc = ios && Boolean(settings.pcKi?.texte)
  // Abo gibt es nur bei den Kernanbietern; OpenAI-kompatible immer über Schlüssel bzw. lokal (09.10.2026)
  const kompatibel = istKompatibel(ai.textProvider)
  const zugang: AiAccess = ios || kompatibel ? 'api' : ai.access[ai.textProvider]

  return (
    <KartenRahmen
      klappbar={klappbar}
      id="ki-text"
      titel="Künstliche Intelligenz"
      status={textKiStatus(stand, textInfo.label, ueberPc)}
      ton={stand ? (stand.hasTextKey ? 'ok' : 'warnung') : 'neutral'}
      rahmen={{ 'data-ki-karte': 'text' }}
    >
      <Text size="sm" c="dimmed" mb="md">
        {ios
          ? 'Die KI erstellt Aufgaben und liest Vokabellisten aus Fotos. Zugang entweder über einen API-Schlüssel (nutzungsabhängig bezahlt; er liegt verschlüsselt im Schlüsselbund dieses Geräts) oder über Schul-Apps am PC: Dann erzeugt der PC mit seinem Abo oder Schlüssel, das iPad schickt nur den Auftrag.'
          : 'Die KI erstellt Aufgaben und liest Vokabellisten aus Fotos. Zugang entweder über einen API-Schlüssel (schnell, nutzungsabhängig bezahlt; Schlüssel werden verschlüsselt auf diesem PC gespeichert) oder über ein privates Abo mithilfe des offiziellen Programms des Anbieters (langsamer, mit Nutzungsgrenzen des Abos).'}{' '}
        Die KI für Bilder steht im Reiter{' '}
        <Anchor component="button" size="sm" onClick={() => openSettings('dienste')}>
          Bilder und Hörtexte
        </Anchor>
        .
      </Text>

      <Stack gap="md">
        {ios && <PcKiWahl settings={settings} update={update} gruppe="texte" />}
        {/* Über den PC wählt der PC Anbieter und Modell */}
        {!ueberPc && (
          <Select
            label="KI für Aufgaben und Texterkennung"
            data={anbieterGruppen(AI_PROVIDERS, aufServer() || ios)}
            value={ai.textProvider}
            onChange={(v) => v && update({ ai: { textProvider: v as AiProviderId } })}
            allowDeselect={false}
          />
        )}
        {!ios && !kompatibel && (
          <SegmentedControl
            value={ai.access[ai.textProvider]}
            onChange={(v) => update({ ai: { access: { [ai.textProvider]: v as AiAccess } } })}
            data={[
              { value: 'api', label: 'API-Schlüssel' },
              {
                value: 'subscription',
                label: `Abo (${aboInfo(ai.textProvider)?.plan ?? ''})`
              }
            ]}
          />
        )}
        {ueberPc ? (
          <PcKiVerbindung settings={settings} update={update} />
        ) : kompatibel ? (
          // OpenAI-kompatible Anbieter (09.10.2026): Adresse, Schlüssel, Modell (auch von Hand)
          <KompatibelZugang
            key={`kompatibel-${ai.textProvider}`}
            id={ai.textProvider as KompatibelId}
            settings={settings}
            update={update}
            schluesselFeld={
              <SecretField
                key={`text-${ai.textProvider}`}
                name={ai.textProvider}
                label={`API-Schlüssel für ${textInfo.label}`}
                placeholder={textInfo.keyPlaceholder}
                description={textInfo.keyUrl ? `Erhältlich unter ${textInfo.keyUrl}` : undefined}
                keyUrl={textInfo.keyUrl || undefined}
                testable
              />
            }
          />
        ) : zugang === 'subscription' ? (
          <SubscriptionSetup key={`sub-${ai.textProvider}`} provider={ai.textProvider} settings={settings} update={update} />
        ) : (
          <>
            <SecretField
              key={`text-${ai.textProvider}`}
              name={ai.textProvider}
              label={`API-Schlüssel für ${textInfo.label}`}
              placeholder={textInfo.keyPlaceholder}
              description={`Erhältlich unter ${textInfo.keyUrl}`}
              keyUrl={textInfo.keyUrl}
              onSaved={() => setReloadKey((k) => k + 1)}
              testable
            />
            <ModelSelect
              key={`text-model-${ai.textProvider}-${reloadKey}`}
              provider={ai.textProvider}
              kind="text"
              value={ai.textModels[ai.textProvider]}
              onChange={(id) =>
                update({
                  ai: {
                    textModels: { [ai.textProvider]: id },
                    autoLatest: false
                  }
                })
              }
              label="Modell"
            />
          </>
        )}

        {/* Über den PC gelten Sparmodus und Modellwahl des PCs */}
        {!ueberPc && (
          <>
            <Select
              label="Sparmodus"
              data={[
                { value: 'auto', label: 'Automatisch – beim Abo an' },
                { value: 'on', label: 'Immer an' },
                { value: 'off', label: 'Aus – größte Sorgfalt (mehr Anfragen)' }
              ]}
              value={ai.economy}
              onChange={(v) => v && update({ ai: { economy: v as AppSettings['ai']['economy'] } })}
              allowDeselect={false}
              description="Im Sparmodus entstehen alle Aufgaben einer Testvariante in einer einzigen KI-Anfrage, die zusätzliche Prüfrunde entfällt. Das spart beim Abo einen Großteil des Kontingents (etwa 5- bis 10-mal weniger Anfragen). Kleinere Modelle sparen zusätzlich."
            />

            {/* Blindprobe (01.10.2026): Ankreuzfragen zu Texten dürfen ohne den Text nicht lösbar sein */}
            <Checkbox
              checked={ai.mcBlindprobe !== false}
              onChange={(e) => update({ ai: { mcBlindprobe: e.currentTarget.checked } })}
              label="Blindprobe für Ankreuzfragen zu Texten"
              description="Nach dem Erzeugen beantwortet eine zweite KI-Anfrage die Ankreuzfragen zu Lese-, Hör- und Videotexten OHNE den Text. Was sie trotzdem lösen kann, wird neu gefasst (höchstens zweimal) oder als Hinweis markiert. Kostet je Aufgabe ein bis fünf zusätzliche Anfragen."
              data-testid="einstellung-mc-blindprobe"
            />

            <Divider />

            <Checkbox
              checked={ai.autoLatest}
              onChange={(e) => update({ ai: { autoLatest: e.currentTarget.checked } })}
              label="Modelle automatisch aktuell halten"
              description="Die Modellliste wird beim Start und alle 12 Stunden direkt beim Anbieter abgefragt. Ist diese Option aktiv, wird immer das empfohlene neueste Modell genutzt. Abgekündigte Modelle werden in jedem Fall automatisch ersetzt."
            />
          </>
        )}
      </Stack>
    </KartenRahmen>
  )
}

/**
 * Rahmen der Karten im Reiter „KI-Zugang" und „Bilder und Hörtexte" (09.10.2026): in den Einstellungen einklappbar
 * mit Statuszeile im Kopf (KlappKarte), im Einrichtungsassistenten wie bisher offen mit Überschrift.
 */
function KartenRahmen({
  klappbar,
  id,
  titel,
  status,
  ton,
  titelAbstand = 4,
  rahmen,
  children
}: {
  klappbar: boolean
  id: string
  titel: string
  status: string
  ton?: 'ok' | 'warnung' | 'neutral'
  titelAbstand?: number | string
  rahmen?: Record<string, string | boolean | undefined>
  children: React.ReactNode
}): React.JSX.Element {
  if (klappbar)
    return (
      <KlappKarte id={id} titel={titel} status={status} ton={ton} rahmen={rahmen}>
        {children}
      </KlappKarte>
    )
  return (
    <Card withBorder padding="lg" {...rahmen}>
      <Title order={4} mb={titelAbstand}>
        {titel}
      </Title>
      {children}
    </Card>
  )
}

/** Bildsuche (Openverse, Pixabay) – eingeklappt mit Statuszeile (09.10.2026) */
function BildsucheKarte({ children }: { children: React.ReactNode }): React.JSX.Element {
  const pixabay = useSchluesselDa('pixabay')
  return (
    <KlappKarte id="bildsuche" titel="Bildsuche" status={bildsucheStatus(pixabay)} rahmen={{ 'data-bildsuche': true }}>
      {children}
    </KlappKarte>
  )
}

/**
 * KI für Bilder – eigene Karte im Reiter „Bilder und Hörtexte" (vorher im Reiter „KI-Zugang").
 * Die Einstellungen selbst sind unverändert: Anbieter, Zugang per Schlüssel oder Abo, Modell.
 */
export function ImageAiCard({ settings, update, klappbar = false }: { settings: AppSettings; update: Update; klappbar?: boolean }): React.JSX.Element {
  const { ai } = settings
  const stand = useKiStatus()
  const imageProvider = ai.imageProvider === 'none' ? null : ai.imageProvider
  // iPad: API-Schlüssel oder über den PC (siehe AiCard)
  const ios = aufIos()
  const ueberPc = ios && Boolean(settings.pcKi?.bilder)
  const imageAccess = imageProvider && !ios ? ai.imageAccess[imageProvider] : 'api'
  const textZugang: AiAccess = ios ? 'api' : ai.access[ai.textProvider]
  const [reloadKey, setReloadKey] = useState(0)

  const bildLabel = imageProvider ? (AI_PROVIDERS.find((p) => p.id === imageProvider)?.label ?? imageProvider) : null
  return (
    <KartenRahmen
      klappbar={klappbar}
      id="ki-bild"
      titel="Bilder mit KI"
      status={bildKiStatus(stand, bildLabel, ueberPc)}
      ton={!imageProvider || !stand ? 'neutral' : stand.hasImageKey ? 'ok' : 'warnung'}
      rahmen={{ 'data-ki-karte': 'bild' }}
    >
      <Text size="sm" c="dimmed" mb="md">
        Erzeugt auf Wunsch Bilder für Arbeitsblätter und gestaltet Piktogramme neu. Der Zugang lässt sich getrennt von der KI für Texte wählen.
      </Text>
      <Stack gap="md">
        {ios && <PcKiWahl settings={settings} update={update} gruppe="bilder" />}
        {ueberPc && <PcKiVerbindung settings={settings} update={update} />}
        {!ueberPc && (
          <Select
            label="KI für Bilder"
            data={[
              { value: 'openai', label: 'OpenAI (ChatGPT)' },
              { value: 'google', label: 'Google (Gemini)' },
              {
                value: 'anthropic',
                label: 'Anthropic (Claude) – zeichnet Vektorgrafiken'
              },
              { value: 'none', label: 'Keine KI-Bilder' }
            ]}
            value={ai.imageProvider}
            onChange={(v) => v && update({ ai: { imageProvider: v as ImageProviderId } })}
            allowDeselect={false}
            description="Claude erzeugt keine Fotos, zeichnet aber einfache Vektorgrafiken (gut für Piktogramme)."
          />
        )}
        {imageProvider && !ueberPc && (
          <>
            {!ios && (
              <SegmentedControl
                value={imageAccess}
                onChange={(v) =>
                  update({
                    ai: { imageAccess: { [imageProvider]: v as AiAccess } }
                  })
                }
                data={[
                  { value: 'api', label: 'API-Schlüssel' },
                  {
                    value: 'subscription',
                    label: `Abo (${SUBSCRIPTIONS[imageProvider].plan})`
                  }
                ]}
              />
            )}
            {imageAccess === 'subscription' ? (
              textZugang === 'subscription' && ai.textProvider === imageProvider ? (
                <ImageTestRow
                  provider={imageProvider}
                  note={`Nutzt den im Reiter „KI-Zugang“ eingerichteten Abo-Zugang. ${SUBSCRIPTIONS[imageProvider].imageNote}`}
                />
              ) : (
                <SubscriptionSetup key={`sub-image-${imageProvider}`} provider={imageProvider} settings={settings} update={update} purpose="image" />
              )
            ) : (
              <>
                {(imageProvider !== ai.textProvider || textZugang === 'subscription') && (
                  <SecretField
                    key={`image-${imageProvider}`}
                    name={imageProvider}
                    label={`API-Schlüssel für ${AI_PROVIDERS.find((p) => p.id === imageProvider)!.label}`}
                    placeholder={AI_PROVIDERS.find((p) => p.id === imageProvider)!.keyPlaceholder}
                    keyUrl={AI_PROVIDERS.find((p) => p.id === imageProvider)!.keyUrl}
                    onSaved={() => setReloadKey((k) => k + 1)}
                    testable
                  />
                )}
                {imageProvider === 'anthropic' ? (
                  <Text size="xs" c="dimmed">
                    Für Zeichnungen wird das im Reiter „KI-Zugang“ zuletzt gewählte Claude-Textmodell verwendet ({ai.textModels.anthropic}).
                  </Text>
                ) : (
                  <ModelSelect
                    key={`image-model-${imageProvider}-${reloadKey}`}
                    provider={imageProvider}
                    kind="image"
                    value={ai.imageModels[imageProvider]}
                    onChange={(id) =>
                      update({
                        ai: {
                          imageModels: { [imageProvider]: id },
                          autoLatest: false
                        }
                      })
                    }
                    label="Bildmodell"
                  />
                )}
              </>
            )}
          </>
        )}
      </Stack>
    </KartenRahmen>
  )
}

/**
 * Hörtexte vertonen – eigene Karte (30.09.2026 herausgelöst), damit Einstellungsseite und
 * Einrichtungsassistent DIESELBE Karte zeigen.
 *
 * Vertont wird über ElevenLabs oder einen OpenAI-API-Schlüssel (services/audio). In der
 * iPad-App geht es auch über den PC: Dann vertont Schul-Apps am PC mit seinen Schlüsseln, und
 * die fertige Hördatei landet auf dem iPad.
 */
export function HoertextCard({ settings, update, klappbar = false }: { settings: AppSettings; update: Update; klappbar?: boolean }): React.JSX.Element {
  const ios = aufIos()
  const ueberPc = ios && Boolean(settings.pcKi?.hoertexte)
  const elevenlabs = useSchluesselDa('elevenlabs')
  const openai = useSchluesselDa('openai')
  return (
    <KartenRahmen
      klappbar={klappbar}
      id="hoertexte"
      titel="Hörtexte"
      titelAbstand="md"
      status={hoertextStatus(elevenlabs, openai, ueberPc)}
      ton={elevenlabs || openai || ueberPc ? 'ok' : 'neutral'}
      rahmen={{ 'data-ki-karte': 'hoertexte' }}
    >
      <Stack gap="sm">
        {ios && <PcKiWahl settings={settings} update={update} gruppe="hoertexte" lokal="Eigener Schlüssel" />}
        {ueberPc ? (
          <PcKiVerbindung settings={settings} update={update} />
        ) : (
          <div>
            <SecretField
              name="elevenlabs"
              label="ElevenLabs-API-Schlüssel (optional)"
              placeholder="sk_… (elevenlabs.io → Profil → API Keys)"
              keyUrl="elevenlabs.io/app/settings/api-keys"
            />
            <Text size="xs" c="dimmed" mt="xs">
              Nötig, um Hörverstehens-Aufgaben zu vertonen: Die KI schreibt das Skript, gesprochene Sprache erzeugt keiner der Abo-Zugänge. Ein
              OpenAI-API-Schlüssel (Reiter „KI-Zugang“) vertont ebenfalls – mit den OpenAI-Stimmen. Ohne Schlüssel bleibt das Skript als Lesetext für die
              Lehrkraft erhalten.
            </Text>
            {/* Der häufigste Einrichtungsfehler – die Seite zeigt beides untereinander an */}
            <Text size="xs" c="dimmed" mt={4}>
              Achtung: Der Schlüssel beginnt mit <b>sk_</b> und wird nur <b>einmal</b> angezeigt – beim Anlegen oder Erneuern. Die lange Zeichenfolge, die in
              der Übersicht steht, ist nur die Kennung des Schlüssels und funktioniert nicht.
            </Text>
          </div>
        )}
      </Stack>
    </KartenRahmen>
  )
}

/**
 * Video-KI der Lernvideo-App (Etappe 3, 10.12.2026): HeyGen für den Sprecher-Avatar (eigener Schlüssel oder der der
 * Schule); Anschauungsclips laufen über den Google-Schlüssel (Reiter „KI-Zugang“).
 */
function LernvideoKiCard(): React.JSX.Element {
  const heygen = useSchluesselDa('heygen')
  const google = useSchluesselDa('google')
  return (
    <KartenRahmen
      klappbar
      id="lernvideos"
      titel="Lernvideos"
      titelAbstand="md"
      status={heygen ? 'Sprecher-Avatar eingerichtet' : 'ohne Sprecher-Avatar'}
      ton={heygen ? 'ok' : 'neutral'}
      rahmen={{ 'data-ki-karte': 'lernvideos' }}
    >
      <Stack gap="sm">
        <SecretField name="heygen" label="HeyGen-API-Schlüssel (optional)" placeholder="HeyGen → Settings → API" keyUrl="app.heygen.com/settings?nav=API" />
        <Text size="xs" c="dimmed">
          Für den Sprecher-Avatar: Ein fertiger Avatar von HeyGen spricht die geprüfte Vertonung eines Erklärfilms lippensynchron. Abgerechnet wird nach
          Verbrauch über das HeyGen-Guthaben (Faustregel etwa 0,06 € je Sekunde); vor jedem Auftrag zeigt die App die Schätzung.
        </Text>
        <Text size="xs" c="dimmed">
          Anschauungsclips (wenige Sekunden zu einer Folie) erzeugt Gemini Omni über den Google-Schlüssel aus dem Reiter „KI-Zugang“
          {google ? ' – ist eingerichtet.' : ' – dort ist noch keiner hinterlegt.'}
        </Text>
      </Stack>
    </KartenRahmen>
  )
}

/**
 * Untertitel über OpenSubtitles (24.12.2026, Entscheidung der Lehrkraft: eigenes kostenloses Konto): Quelle der Szenenliste
 * zu Filmen im Arbeitsblatt. Gesendet wird nur der Filmtitel.
 */
function UntertitelCard(): React.JSX.Element {
  const da = useSchluesselDa('opensubtitles')
  return (
    <KartenRahmen
      klappbar
      id="untertitel"
      titel="Untertitel zu Filmen (OpenSubtitles)"
      titelAbstand="md"
      status={da ? 'eingerichtet' : 'nicht eingerichtet'}
      ton={da ? 'ok' : 'neutral'}
      rahmen={{ 'data-ki-karte': 'untertitel' }}
    >
      <Stack gap="sm">
        <SecretField
          name="opensubtitles"
          label="API-Schlüssel"
          placeholder="opensubtitles.com → Profil → API consumers"
          keyUrl="www.opensubtitles.com/consumers"
        />
        <SecretField
          name="opensubtitles_konto"
          label="Benutzername|Passwort (optional, für 20 Downloads am Tag)"
          placeholder="name|passwort"
          description="Ohne Anmeldung gilt nur das kleinere Kontingent des Schlüssels."
        />
        <Text size="xs" c="dimmed">
          Für die Szenenliste zum Film: Die App sucht Untertitel zum Filmtitel und übernimmt sie als Quelle (Zeitmarken und Gesprochenes). An OpenSubtitles
          geht nur der Filmtitel, keine Daten von Lernenden. Jede geladene Datei zählt gegen das Tageskontingent des Kontos.
        </Text>
      </Stack>
    </KartenRahmen>
  )
}

/**
 * Gesprächs-KI (19.10.2026, abgestimmt mit der Lehrkraft): Echtzeit-Gespräch für das Sprechprüfungstraining – Sprache
 * rein und raus, getrennt von der Hörtexte-KI. Bisher OpenAI Realtime über den OpenAI-API-Schlüssel (eigener oder der
 * der Schule); kein Abo-Weg. Die Lernenden-Gespräche laufen über den Schlüssel der Lehrkraft, die freigibt.
 */
export function GespraechCard({ settings, update }: { settings: AppSettings; update: Update }): React.JSX.Element {
  const g = settings.ai.gespraech ?? { anbieter: 'none' as const, modell: 'mini' as const }
  const openai = useSchluesselDa('openai')
  const setze = (patch: Partial<NonNullable<AppSettings['ai']['gespraech']>>): void => void update({ ai: { gespraech: { ...g, ...patch } } })
  const an = g.anbieter === 'openai'
  return (
    <KartenRahmen
      klappbar
      id="gespraech"
      titel="Gesprächs-KI (Sprechtraining)"
      status={an ? (openai ? 'OpenAI Realtime eingerichtet' : 'OpenAI-Schlüssel fehlt') : 'aus'}
      ton={an && openai ? 'ok' : an ? 'warnung' : 'neutral'}
      rahmen={{ 'data-ki-karte': 'gespraech' }}
    >
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Für das Sprechprüfungstraining: Die Lernenden sprechen in Echtzeit mit einer KI (Interview, Monolog, Dialog, ganze Prüfung). Das Audio geht direkt
          vom Gerät zum Anbieter – auf dem Schul-Apps-Server wird keine Aufnahme gespeichert. Die Gespräche laufen über den Schlüssel der Lehrkraft, die das
          Training freigibt (sonst über den Schlüssel der Schule).
        </Text>
        <SegmentedControl
          value={g.anbieter === 'openai' ? 'openai' : 'none'}
          onChange={(v) => setze({ anbieter: v as 'openai' | 'none' })}
          data={[
            { value: 'none', label: 'Aus' },
            { value: 'openai', label: 'OpenAI Realtime' }
          ]}
          data-gespraech-anbieter
        />
        {an && (
          <>
            <SegmentedControl
              value={g.modell}
              onChange={(v) => setze({ modell: v as 'mini' | 'gross' })}
              data={[
                { value: 'mini', label: 'Günstig (mini)' },
                { value: 'gross', label: 'Bestes Modell' }
              ]}
            />
            <Switch
              label="Ganze Sprechprüfung immer mit dem besten Modell"
              checked={Boolean(g.simulationGross)}
              onChange={(e) => setze({ simulationGross: e.currentTarget.checked })}
            />
            <Text size="xs" c={openai ? 'dimmed' : 'orange'}>
              {openai
                ? 'Genutzt wird der OpenAI-API-Schlüssel aus „KI-Zugang“ (oder der für die Schule freigegebene). Kosten etwa 0,15–0,50 $ je 10 Minuten (günstiges Modell).'
                : 'Es fehlt ein OpenAI-API-Schlüssel – unter „KI-Zugang“ eintragen oder von der Verwaltung freigeben lassen.'}
            </Text>
            <Alert color="yellow" variant="light" p="xs">
              <Text size="xs">
                Datenschutz: Für Lernende unter 16 verlangt OpenAI „Zero Data Retention“ – bitte bei OpenAI beantragen und den Datenschutz der Schule einbinden.
                Die Teilnahme ist freiwillig und nicht notenrelevant.
              </Text>
            </Alert>
          </>
        )}
      </Stack>
    </KartenRahmen>
  )
}

function ModelSelect({
  provider,
  kind,
  value,
  onChange,
  label
}: {
  provider: AiProviderId
  kind: ModelKind
  value: string
  onChange: (id: string) => void
  label: string
}): React.JSX.Element {
  const [list, setList] = useState<ModelListResult | null>(null)
  const [loading, setLoading] = useState(false)

  const load = async (refresh: boolean): Promise<void> => {
    setLoading(true)
    try {
      const res = await window.api.ai.models(provider, kind, refresh)
      setList(res)
      if (refresh && res.error) notifyError(res.error, 'Modellliste konnte nicht aktualisiert werden')
      else if (refresh) notifySuccess(`${res.models.length} passende Modelle gefunden.`)
    } catch (e) {
      notifyError(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, kind])

  const options = list?.models ?? []
  const data = options.map((m) => ({
    value: m.id,
    label: m.recommended ? `${m.label} · empfohlen` : m.label
  }))
  if (value && !options.some((m) => m.id === value)) data.unshift({ value, label: `${value} (aktuell gewählt)` })

  const status =
    list?.source === 'builtin'
      ? 'Vorläufige Liste – nach Eingabe des Schlüssels wird die aktuelle Liste des Anbieters geladen.'
      : list?.fetchedAt
      ? `Liste vom Anbieter, Stand ${new Date(list.fetchedAt).toLocaleString('de-DE')}`
      : ''

  return (
    <Group align="end" wrap="nowrap">
      <Select
        style={{ flex: 1 }}
        label={label}
        description={status}
        data={data}
        value={value}
        onChange={(v) => v && v !== value && onChange(v)}
        allowDeselect={false}
        maxDropdownHeight={320}
        nothingFoundMessage="Keine Modelle gefunden"
      />
      <Tooltip label="Modellliste jetzt beim Anbieter abfragen">
        <ActionIcon size={36} variant="default" loading={loading} onClick={() => load(true)} aria-label="Modellliste aktualisieren">
          <IconRefresh size={18} />
        </ActionIcon>
      </Tooltip>
    </Group>
  )
}

/** Merkt sich je Anbieter, dass ein Schlüssel einmal erfolgreich getestet wurde. */
const verifiedKey = (name: SecretName): string => `schul-apps-key-geprueft-${name}`
const readVerified = (name: SecretName): boolean => {
  try {
    return localStorage.getItem(verifiedKey(name)) === '1'
  } catch {
    return false
  }
}
const writeVerified = (name: SecretName, value: boolean): void => {
  try {
    if (value) localStorage.setItem(verifiedKey(name), '1')
    else localStorage.removeItem(verifiedKey(name))
  } catch {
    // ohne lokalen Speicher bleibt der Knopf sichtbar – unkritisch
  }
}

function SecretField({
  name,
  label,
  placeholder,
  description,
  keyUrl,
  onSaved,
  testable
}: {
  name: SecretName
  label: string
  placeholder: string
  description?: string
  /** Seite des Anbieters, auf der man den Schlüssel anlegt oder nachschaut */
  keyUrl?: string
  onSaved?: () => void
  testable?: boolean
}): React.JSX.Element {
  const [value, setValue] = useState('')
  const [stored, setStored] = useState(false)
  const [testing, setTesting] = useState(false)
  const [verified, setVerified] = useState(() => readVerified(name))

  useEffect(() => {
    window.api.secrets.has(name).then(setStored).catch(notifyError)
    setVerified(readVerified(name))
  }, [name])

  return (
    <Group align="end">
      <PasswordInput
        style={{ flex: 1 }}
        description={description}
        label={
          <Group gap={6}>
            {label}
            {stored ? (
              <Badge color="teal" size="xs" leftSection={<IconCheck size={10} />}>
                gespeichert
              </Badge>
            ) : (
              <Badge color="gray" size="xs">
                nicht hinterlegt
              </Badge>
            )}
          </Group>
        }
        placeholder={stored ? '•••••••• (zum Ändern neu eingeben)' : placeholder}
        value={value}
        onChange={(e) => setValue(e.currentTarget.value)}
      />
      <Button
        disabled={!value}
        onClick={async () => {
          try {
            await window.api.secrets.set(name, value.trim())
            setValue('')
            setStored(true)
            setVerified(false)
            writeVerified(name, false)
            notifySuccess('Schlüssel gespeichert.')
            meldeKiStatus()
            onSaved?.()
          } catch (e) {
            notifyError(e)
          }
        }}
      >
        Speichern
      </Button>
      {keyUrl && !(stored && verified) && (
        <Button
          variant="default"
          leftSection={<IconExternalLink size={16} />}
          component="a"
          href={keyUrl.startsWith('http') ? keyUrl : `https://${keyUrl}`}
          target="_blank"
        >
          Schlüssel anlegen / ansehen
        </Button>
      )}
      {stored && name === 'elevenlabs' && (
        <Button
          variant="light"
          loading={testing}
          onClick={async () => {
            setTesting(true)
            try {
              const voices = await window.api.audio.voices()
              notifySuccess(`Der Schlüssel funktioniert – ${voices.length} Stimmen verfügbar.`)
              setVerified(true)
              writeVerified(name, true)
              onSaved?.()
            } catch (e) {
              notifyError(e, 'ElevenLabs antwortet nicht')
            } finally {
              setTesting(false)
            }
          }}
        >
          Testen
        </Button>
      )}
      {stored && testable && name !== 'pixabay' && name !== 'elevenlabs' && (
        <Button
          variant="light"
          loading={testing}
          onClick={async () => {
            setTesting(true)
            try {
              const count = await window.api.ai.test(name as AiProviderId)
              notifySuccess(`Verbindung und Guthaben in Ordnung – eine Test-Anfrage hat funktioniert (${count} Modelle verfügbar).`)
              setVerified(true)
              writeVerified(name, true)
              onSaved?.()
            } catch (e) {
              notifyError(e, 'Verbindung fehlgeschlagen')
            } finally {
              setTesting(false)
            }
          }}
        >
          Testen
        </Button>
      )}
      {stored && (
        <Button
          variant="subtle"
          color="red"
          onClick={async () => {
            await window.api.secrets.set(name, '')
            setStored(false)
            setVerified(false)
            writeVerified(name, false)
            meldeKiStatus()
          }}
        >
          Entfernen
        </Button>
      )}
    </Group>
  )
}

// ---------- Schule ----------

/** Schulname sowie Bundesland und Schulform als Standard für neue Materialien. */
export function SchoolCard({ settings, update }: { settings: AppSettings; update: Update }): React.JSX.Element {
  const [table, setTable] = useState<CefrTable | null>(null)

  useEffect(() => {
    window.api.cefr.get().then(setTable).catch(notifyError)
  }, [])

  const { stateId, schoolTypeId } = settings.defaults
  const state = table?.states.find((s) => s.id === stateId)
  // IServ-Konten am Server: Schule fest aus der Verwaltung, keine eigene Schulwahl (09.10.2026, shared/schulFest.ts)
  const fest = schuleFest(serverIch())
  const [serverSchule, setServerSchule] = useState<SchulEinrichtung | null>(null)
  useEffect(() => {
    if (fest) void ladeServerSchule().then((d) => setServerSchule(d?.schule ?? null))
  }, [fest])
  const festeFormen = (serverSchule?.schulformen ?? []).map((id) => ({ value: id, label: state?.schoolTypes.find((t) => t.id === id)?.name ?? id }))

  return (
    <Card withBorder padding="lg">
      <Title order={4} mb={4}>
        Schule
      </Title>
      {/* Im Einrichtungsassistenten am Telefon ausgeblendet (touch.css `.karten-erklaerung`, 09.10.2026) */}
      <Text size="sm" c="dimmed" mb="md" className="karten-erklaerung">
        Bundesland und Schulform gelten für alle Programme. Dort werden sie nicht mehr abgefragt, sondern stehen nur noch als Zeile da – wer für eine andere
        Lerngruppe etwas erstellt, klappt sie mit „ändern" auf. Das Sprachniveau wird weiterhin im Programm gewählt.
      </Text>
      <Stack gap="md">
        <Switch
          label="Angaben zur Schule auf den Materialien abdrucken"
          description="Gilt für Arbeitsblätter, Vokabeltests und Klassenarbeiten. Am einzelnen Arbeitsblatt lässt sich das oben im Editor jederzeit umschalten."
          checked={settings.showSchool !== false}
          onChange={(e) => update({ showSchool: e.currentTarget.checked })}
        />
        {fest ? (
          <Text size="sm" data-schule-fest>
            Schule: <b>{settings.schoolName || serverSchule?.name || '–'}</b> (von der Schulverwaltung festgelegt)
            {state ? ` · ${state.name}` : ''}
          </Text>
        ) : (
          /* Mit Schulsuche im Verzeichnis der Länder (Paket 13) – auch im Einrichtungsassistenten */
          <SchulnameFeld settings={settings} update={update} table={table} disabled={settings.showSchool === false} />
        )}
        <LogoField />
        {!imNetz() && <BriefkopfFelder settings={settings} update={update} schuleFest={fest} />}
        {fest ? (
          // Mehrere Schulformen an der Schule: Wahl nur unter diesen
          festeFormen.length > 1 && (
            <Select
              label="Schulform"
              data={festeFormen}
              value={schoolTypeId}
              onChange={(v) => v && update({ defaults: { schoolTypeId: v } })}
              allowDeselect={false}
            />
          )
        ) : (
          <Group grow>
            <HaeufigSelect
              art="bundesland"
              label="Bundesland"
              data={(table?.states ?? []).map((s) => ({
                value: s.id,
                label: s.name
              }))}
              value={stateId}
              onChange={(v) => {
                if (!v) return
                const firstType = table?.states.find((s) => s.id === v)?.schoolTypes[0]?.id ?? ''
                update({ defaults: { stateId: v, schoolTypeId: firstType } })
              }}
              allowDeselect={false}
              maxDropdownHeight={400}
            />
            <HaeufigSelect
              art="schulform"
              label="Schulform"
              data={(state?.schoolTypes ?? []).map((s) => ({
                value: s.id,
                label: s.name
              }))}
              value={schoolTypeId}
              onChange={(v) => v && update({ defaults: { schoolTypeId: v } })}
              allowDeselect={false}
            />
          </Group>
        )}
        {/* Eigene Fächer (Paket 12) – hier, damit sie auch im Einrichtungsassistenten gefragt werden */}
        <EigeneFaecherFeld settings={settings} update={update} />
        {schoolTypeId !== 'grundschule' && (
          /*
           * G8 oder G9 an der eigenen Schule: In Ländern im Übergang und an Schulen mit eigener
           * Wahl ist das aus dem Land allein nicht abzulesen. Es entscheidet, ob Klasse 10 schon
           * Einführungsphase ist – dort werden die Lernenden auf dem Material gesiezt.
           */
          <Select
            label="Abitur an dieser Schule nach"
            description="Im G8 ist Klasse 10 die Einführungsphase der Oberstufe – dort werden die Lernenden auf dem Material gesiezt."
            data={[
              { value: 'land', label: `wie im Land üblich (${schoolTypeId === 'gymnasium' ? stateInfo(stateId).gymnasium : 'G9'})` },
              { value: 'G8', label: 'Klasse 12 (G8)' },
              { value: 'G9', label: 'Klasse 13 (G9)' }
            ]}
            value={settings.defaults.abiturNach ?? 'land'}
            onChange={(v) => v && update({ defaults: { abiturNach: v as 'land' | 'G8' | 'G9' } })}
            allowDeselect={false}
          />
        )}
      </Stack>
    </Card>
  )
}

/** Zugang zur Piktogramm-Werkstatt; zeigt zugleich, wie viele Symbole eigene sind. */
function PictogramField(): React.JSX.Element {
  const pictograms = useAppSettings((s) => s.pictograms)
  const [open, setOpen] = useState(false)
  const own = PICTOGRAMS.filter((p) => pictograms[p.id]).length

  return (
    <div>
      <Text size="sm" fw={500}>
        Piktogramme
      </Text>
      <Text size="xs" c="dimmed" mb={6}>
        Symbole für Arbeitsanweisungen und Sozialformen. Einzelne lassen sich von der Bild-KI neu gestalten; sie gelten dann in allen Programmen.
      </Text>
      <Group gap="xs" align="center">
        <Group gap={4}>
          {PICTOGRAMS.slice(0, 8).map((p) => (
            <PictogramIcon key={p.id} picto={p} size={18} />
          ))}
        </Group>
        <Button size="compact-sm" variant="light" onClick={() => setOpen(true)}>
          Gestalten
        </Button>
        {own > 0 && (
          <Text size="xs" c="dimmed">
            {own} selbst gestaltet
          </Text>
        )}
      </Group>
      <PictogramStudio opened={open} onClose={() => setOpen(false)} />
    </div>
  )
}

function LogoField(): React.JSX.Element {
  const { logoDataUrl, setLogo, update } = useAppSettings()
  const [busy, setBusy] = useState(false)

  const onFiles = async (files: File[]): Promise<void> => {
    if (!files[0]) return
    setBusy(true)
    try {
      // Als PNG speichern: Transparenz bleibt erhalten, SVG wird gerastert
      const png = await normalizeImage(await readFileAsDataUrl(files[0]), 800, 'png')
      await setLogo(png)
      // Selbst gewählt: folgt nicht mehr dem Logo der Schulverwaltung (23.10.2026)
      await update({ logoEigen: true, logoVonSchule: undefined })
      notifySuccess('Schullogo gespeichert.')
    } catch (e) {
      notifyError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Text size="sm" fw={500}>
        Schullogo
      </Text>
      <Text size="xs" c="dimmed" mb={6}>
        Das Logo kann in den Designvorlagen für Arbeitsblätter im Kopf- oder Fußbereich verwendet werden.
      </Text>
      <Group align="stretch" wrap="nowrap">
        {logoDataUrl && (
          <Stack gap={6} align="center" justify="center" className="picker-tile" p="sm" w={180}>
            <img src={logoDataUrl} alt="Schullogo" style={{ maxWidth: 150, maxHeight: 90, objectFit: 'contain' }} />
            <Button size="compact-xs" variant="subtle" color="red" onClick={() => void setLogo(null).then(() => update({ logoEigen: true, logoVonSchule: undefined }))}>
              Entfernen
            </Button>
          </Stack>
        )}
        <Box style={{ flex: 1 }}>
          <DropZone
            onFiles={onFiles}
            accept={[...FILE_TYPES.image, 'image/svg+xml']}
            multiple={false}
            loading={busy}
            minHeight={90}
            title={logoDataUrl ? 'Anderes Logo hierher ziehen' : 'Logo hierher ziehen oder klicken'}
            hint="PNG (am besten mit transparentem Hintergrund), JPG oder SVG"
          />
        </Box>
      </Group>
    </div>
  )
}
