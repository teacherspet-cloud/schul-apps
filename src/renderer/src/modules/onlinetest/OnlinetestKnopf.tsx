/**
 * Knopf „Onlinetest" im Vokabeltest (02.10.2026, Wunsch der Lehrkraft) – nur mit dem
 * Schul-Apps-Server. Macht aus dem fertigen Test einen Onlinetest: Name, Lerngruppe, Zeitlimit,
 * Verteilung der Fassungen, Figur; danach Code, Link und QR-Code für die Lernenden. Gestartet
 * wird in der App „Onlinetest" – für alle gemeinsam.
 */
import { fachIdVon } from '../../shared/fachfarben'
import { WoerterbuchWahl } from '../freigaben/WoerterbuchWahl'
import type { WoerterbuchId } from '@shared/woerterbuecher'
import { AlleOptionen, NurExperte, OptionenBereich } from '../../shared/components/NurExperte'
import { Alert, Button, Checkbox, Group, Image, Modal, Select, Stack, Text, TextInput, Radio } from '@mantine/core'
import { IconAlertTriangle, IconDeviceLaptop, IconEye } from '@tabler/icons-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { TestDocument } from '../vokabeltest/model/types'
import { appFreigegeben, aufServer } from '../../shared/plattform'
import { openDocument, openModule } from '../../shared/navigation'
import { notifyError } from '../../shared/util'
import { abschnitteAusName } from '../../shared/ueberthema'
import { maskottchenBild, useMaskottchen } from '../../shared/maskottchenStore'
import { vokabeltestFigur } from '../vokabeltest/render/maskottchen'
import { holen, senden } from './serverApi'
import { onlineFassung, type OnlineFassung } from './kern'
import { druckBlattHtml } from './blattAnsicht'
import type { VorschauFassung } from './TestVorschau'

// Vorschau lädt die Schüler-Bausteine erst bei Bedarf (02.11.2026)
const TestVorschau = lazy(() => import('./TestVorschau'))
import { PRUEF_HINWEIS, Zugang } from './OnlinetestModule'
import { nameMitTermin } from '@shared/onlinetestTermin'
import KalenderHinweis from '../../shared/components/KalenderHinweis'
import { gruppenAuswahl } from '../../shared/lerngruppenWahl'
import ZahlFeld from '../../shared/components/ZahlFeld'
import { SpitznamenHaken } from '../../shared/components/SpitznamenHaken'

/** Thema des Tests (Unit, Themenbereich, Thema) – macht gleichnamige Tests unterscheidbar */
export function testThema(doc: Pick<TestDocument, 'header' | 'settings'>): string {
  const teile = [doc.header.ueberthemaAus ? '' : doc.header.ueberthema || doc.header.themenbereich || '', doc.settings.topic || '', doc.header.subtitle || '']
    .map((t) => t.trim())
    .filter(Boolean)
  return [...new Set(teile)].join(' – ')
}

/** Fundstelle der Vokabeln: „Green Line 6 › Unit 1 › Station 2" → „Green Line 6 - Unit 1 - Station 2" */
export function testFundstelle(doc: Pick<TestDocument, 'header' | 'settings'>): string {
  const roh = (doc.header.themenbereich || (doc.header.ueberthemaAus ? '' : doc.header.ueberthema) || doc.settings.topic || '').trim()
  return roh
    .split(/\s*(?:›|>|»|\/|–|—)\s*/)
    .map((t) => t.trim())
    .filter((t) => t && !/^(englisch|französisch|spanisch|latein|italienisch|russisch|deutsch)$/i.test(t))
    .join(' - ')
}

/**
 * Name eines Onlinetests (03.10.2026, Muster der Lehrkraft): „10b 03.10.2026 - Green Line 6 - Unit 1 - Station 2" –
 * Lerngruppe, Datum, Fundstelle. Ohne Fundstelle der Titel des Tests.
 */
export function onlinetestName(doc: Pick<TestDocument, 'header' | 'settings'>, gruppe: string, datum = new Date(), listName = ''): string {
  const tag = datum.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
  // Abschnitte der Unit aus dem Namen der Liste („… Unit 1, Station 1 + Station 2" → „Station 1 und 2", 03.10.2026)
  const teile = abschnitteAusName(listName)
  const basis = testFundstelle(doc) || (doc.header.title || 'Vokabeltest').trim()
  const fundstelle = teile && !basis.includes(teile) ? `${basis} - ${teile}` : basis
  return [[gruppe.trim(), tag].filter(Boolean).join(' '), fundstelle].join(' - ')
}

/** Namensvorschlag statt „Vocabulary Test": Thema und Klasse */
export function testNameVorschlag(doc: Pick<TestDocument, 'header' | 'settings'>): string {
  const thema = testThema(doc)
  const titel = (doc.header.title || 'Vokabeltest').trim()
  if (!thema) return titel
  return /^(vocabulary test|vokabeltest|test|vocab test)$/i.test(titel) ? `Vokabeltest ${thema}` : `${titel} – ${thema}`
}

/**
 * Grammatiktest oder Lernzielkontrolle als Onlinetest (05.10.2026): Die Quelle liefert die Fassungen schon
 * übersetzt (kernBlatt.ts); der Dialog ist derselbe wie beim Vokabeltest.
 */
export interface BlattQuelleOnline {
  art: 'Grammatiktest' | 'Lernzielkontrolle'
  fach: string
  titel: string
  thema: string
  /** Bezeichnungen der Fassungen (A, B …) */
  varianten: string[]
  fassungen: () => { label: string; fassung: OnlineFassung; blatt?: string }[]
}

/** Name: „10b 05.10.2026 - Lernzielkontrolle Potenzgesetze" */
const blattTestName = (q: BlattQuelleOnline, gruppe: string): string =>
  [
    [gruppe.trim(), new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })].filter(Boolean).join(' '),
    q.titel || q.art
  ].join(' - ')

export function BlattOnlinetestKnopf({ quelle }: { quelle: () => BlattQuelleOnline }): React.JSX.Element | null {
  const [offen, setOffen] = useState<BlattQuelleOnline | null>(null)
  // App-Freigaben (23.10.2026): ohne Freigabe der Ziel-App kein Weg dorthin
  if (!aufServer() || !appFreigegeben('onlinetest')) return null
  return (
    <>
      <Button
        variant="light"
        leftSection={<IconDeviceLaptop size={16} />}
        onClick={() => {
          try {
            setOffen(quelle())
          } catch (e) {
            notifyError(e, 'Onlinetest nicht möglich')
          }
        }}
        data-onlinetest-knopf
      >
        Onlinetest
      </Button>
      {offen && <Erstellen blatt={offen} schliessen={() => setOffen(null)} />}
    </>
  )
}

export default function OnlinetestKnopf({ doc, listName }: { doc: TestDocument; listName?: string }): React.JSX.Element | null {
  const [offen, setOffen] = useState(false)
  // App-Freigaben (23.10.2026): ohne Freigabe der Ziel-App kein Weg dorthin
  if (!aufServer() || !appFreigegeben('onlinetest')) return null
  return (
    <>
      <Button variant="light" leftSection={<IconDeviceLaptop size={16} />} onClick={() => setOffen(true)} data-onlinetest-knopf>
        Onlinetest
      </Button>
      {offen && <Erstellen doc={doc} listName={listName} schliessen={() => setOffen(false)} />}
    </>
  )
}

export function Erstellen({
  doc,
  blatt,
  listName = '',
  schliessen
}: {
  doc?: TestDocument
  blatt?: BlattQuelleOnline
  listName?: string
  schliessen: () => void
}): React.JSX.Element {
  const [gruppen, setGruppen] = useState<{ id: string; name: string; fach?: string }[]>([])
  /*
   * Termin (10.10.2026, Entscheidung der Lehrkraft): optionaler Tag für alle Testarten. Er steht im Namen an der Stelle des
   * Datums („10b Fr 17.10. - Green Line 6 - Unit 3"), die Lernenden sehen ihn als Ankündigung (außer „Für Lernende
   * ausblenden"). Gestartet wird weiter von Hand.
   */
  const [termin, setTermin] = useState('')
  const [terminVerborgen, setTerminVerborgen] = useState(false)
  const nameFuer = (gruppe: string, tag = termin): string =>
    nameMitTermin(doc ? onlinetestName(doc, gruppe, undefined, listName) : blattTestName(blatt!, gruppe), tag || null)
  const [titel, setTitel] = useState(() => nameFuer(''))
  // Solange der Name nicht von Hand geändert ist, folgt er der gewählten Lerngruppe
  const [titelVonHand, setTitelVonHand] = useState(false)
  const figurWahl = doc ? vokabeltestFigur(doc) : null
  const maskottchenGeladen = useMaskottchen((s) => s.geladen)
  useEffect(() => {
    if (!maskottchenGeladen) void useMaskottchen.getState().lade()
  }, [maskottchenGeladen])
  const winkend = doc ? maskottchenBild(figurWahl?.maskottchenId ?? doc.header.illustrationen?.maskottchenId, 'winkend') : undefined
  const jubelnd = doc ? maskottchenBild(figurWahl?.maskottchenId ?? doc.header.illustrationen?.maskottchenId, 'jubelnd') : undefined
  const [mitFigur, setMitFigur] = useState(Boolean(figurWahl))
  const [handschrift, setHandschrift] = useState(true)
  // Wörterbücher (27.11.2026): Vorgabe keins; im Test nur exakte Suche
  const [woerterbuecher, setWoerterbuecher] = useState<WoerterbuchId[]>([])
  // Etappe 3 (02.10.2026): nur mit Schülerkonto oder auch Gäste mit Namen
  const [gaeste, setGaeste] = useState(true)
  const [spitznamen, setSpitznamen] = useState(false)
  const [gruppe, setGruppe] = useState<string | null>(null)
  const [zeit, setZeit] = useState<number>(20)
  const [zuteilung, setZuteilung] = useState<string>('zufall')
  const [laeuft, setLaeuft] = useState(false)
  const [vorschau, setVorschau] = useState<VorschauFassung[] | null>(null)
  // Fertig: Detailansicht in der App „Onlinetest“ (die frühere Code-Ansicht hier bleibt ungenutzt)
  const [fertig] = useState<{ code: string; link: string } | null>(null)
  useEffect(() => {
    void holen<{ gruppen: { id: string; name: string; fach?: string }[] }>('/server/lerngruppen')
      .then((d) => setGruppen(d.gruppen))
      .catch(() => setGruppen([]))
  }, [])
  const erstellen = async (): Promise<void> => {
    setLaeuft(true)
    try {
      const bf = blatt ? blatt.fassungen() : []
      const r = await senden<{ id: string; code: string; link: string }>('/server/onlinetest/erstellen', {
        titel,
        ...(doc
          ? { thema: testThema(doc), test: doc }
          : { thema: blatt!.thema, blatt: { art: blatt!.art, fach: blatt!.fach, fassungen: bf.map(({ label, fassung }) => ({ label, fassung })) } }),
        // „Als Blatt ansehen" für die Lernenden (02.11.2026): je Fassung die Druckfassung ohne Lösungen
        blaetter: doc ? doc.variants.map((v) => druckBlattHtml(doc, v)) : bf.map((f) => f.blatt ?? ''),
        lerngruppeId: gruppe ?? '',
        ...(mitFigur && winkend ? { figur: { winkend, ...(jubelnd ? { jubelnd } : {}) } } : {}),
        handschrift,
        gaeste,
        spitznamen: gaeste && spitznamen,
        ...(woerterbuecher.length ? { woerterbuecher } : {}),
        ...(termin ? { termin, terminVerborgen } : {}),
        zeitMin: zeit,
        zuteilung: zuteilung === 'abwechselnd' || zuteilung === 'zufall' ? zuteilung : Number(zuteilung)
      })
      // Gleich in die Detailansicht des Tests (dort „Test für alle starten“, Code und QR-Code) – 03.10.2026
      schliessen()
      void openDocument('onlinetest', r.id)
    } catch (e) {
      notifyError(e, 'Onlinetest nicht erstellt')
    } finally {
      setLaeuft(false)
    }
  }
  const vorschauOeffnen = (): void => {
    try {
      const f = doc ? doc.variants.map((v) => ({ label: v.label, fassung: onlineFassung(v) })) : blatt!.fassungen().map(({ label, fassung }) => ({ label, fassung }))
      if (!f.length) throw new Error('Der Test hat noch keine Fassung.')
      setVorschau(f)
    } catch (e) {
      notifyError(e, 'Vorschau nicht möglich')
    }
  }
  return (
    <>
      {vorschau && (
        <Suspense fallback={null}>
          <TestVorschau
            fassungen={vorschau}
            titel={titel}
            zeitMin={zeit}
            ki={doc ? { sprache: doc.settings.targetLanguage, niveau: doc.settings.level, art: 'Vokabeltest' } : { art: blatt!.art, fach: blatt!.fach }}
            schliessen={() => setVorschau(null)}
          />
        </Suspense>
      )}
    <Modal opened onClose={schliessen} title="Als Onlinetest durchführen" size="lg">
      {fertig ? (
        <Stack>
          <Text>
            Der Test ist angelegt. Die Lernenden scannen den QR-Code oder öffnen den Link und landen im Wartebildschirm. Gestartet wird für alle gemeinsam in
            der App „Onlinetest“.
          </Text>
          <Zugang code={fertig.code} link={fertig.link} />
          <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
            {PRUEF_HINWEIS}
          </Alert>
          <Group justify="flex-end">
            <Button
              onClick={() => {
                schliessen()
                openModule('onlinetest')
              }}
            >
              Zum Start und Live-Stand
            </Button>
          </Group>
        </Stack>
      ) : (
        <OptionenBereich>
          <Stack>
            <TextInput
              label="Name des Tests"
              description="So steht er in der Liste der Onlinetests und bei den Lernenden."
              value={titel}
              onChange={(e) => (setTitel(e.currentTarget.value), setTitelVonHand(true))}
              data-onlinetest-name
            />
            <Select
              label="Lerngruppe"
              description="Nur Mitglieder dieser Lerngruppe können teilnehmen; die Ergebnisse stehen in ihrer Historie. Ohne Lerngruppe: jeder mit Code."
              data={gruppenAuswahl(gruppen)}
              value={gruppe}
              onChange={(g) => {
                setGruppe(g)
                if (!titelVonHand) setTitel(nameFuer(gruppen.find((x) => x.id === g)?.name ?? ''))
              }}
              clearable
              placeholder={gruppen.length ? 'wählen …' : 'noch keine – in „Meine Klassen“ anlegen'}
            />
            <Group align="flex-start" gap="md" wrap="wrap">
              <div style={{ width: 220 }}>
                <TextInput
                  type="date"
                  label="Termin (Tag)"
                  description="Optional – steht im Namen und wird angekündigt. Gestartet wird trotzdem von Hand."
                  value={termin}
                  onChange={(e) => {
                    const t = e.currentTarget.value
                    setTermin(t)
                    const gruppenName = gruppen.find((x) => x.id === gruppe)?.name ?? ''
                    setTitel(titelVonHand ? nameMitTermin(titel, t || null) : nameFuer(gruppenName, t))
                  }}
                  data-onlinetest-termin
                />
                <KalenderHinweis
                  wert={termin}
                  verschieben={(t) => {
                    setTermin(t)
                    setTitel(titelVonHand ? nameMitTermin(titel, t) : nameFuer(gruppen.find((x) => x.id === gruppe)?.name ?? '', t))
                  }}
                />
              </div>
              {termin && (
                <Checkbox
                  mt={28}
                  label="Für Lernende ausblenden"
                  description="Sonst sehen die Lernenden den Test vorher als angekündigt und üben gezielt."
                  checked={terminVerborgen}
                  onChange={(e) => setTerminVerborgen(e.currentTarget.checked)}
                  data-termin-verborgen
                />
              )}
            </Group>
            <NurExperte geaendert={gaeste && 'auch Gäste'}>
              <Radio.Group
                label="Wer darf teilnehmen?"
                value={gaeste ? 'gaeste' : 'konto'}
                onChange={(v) => setGaeste(v === 'gaeste')}
                description="Nur mit Konto: Die Ergebnisse stehen bei den Lernenden unter „Meine Ergebnisse“. Gäste geben per QR-Code nur ihren Namen ein (Vorname + Anfangsbuchstabe)."
              >
                <Group mt={6}>
                  <Radio value="konto" label="nur mit Schülerkonto" data-nur-konto />
                  <Radio value="gaeste" label="auch Gäste mit Namen" />
                </Group>
              </Radio.Group>
              <SpitznamenHaken qr={gaeste} wert={spitznamen} setze={setSpitznamen} />
            </NurExperte>
            <ZahlFeld label="Zeitlimit (Minuten)" min={1} max={240} value={zeit} onChange={(v) => setZeit(Number(v) || 20)} />
            <NurExperte geaendert={zuteilung !== 'abwechselnd' && 'Fassungen verteilen'}>
              {(doc ? doc.variants.length : blatt!.varianten.length) > 1 && (
                <Select
                  label="Fassungen verteilen"
                  data={[
                    { value: 'abwechselnd', label: 'abwechselnd (A, B, A, B … nach Reihenfolge des Startens)' },
                    { value: 'zufall', label: 'zufällig' },
                    ...(doc ? doc.variants.map((v) => v.label) : blatt!.varianten).map((l, i) => ({ value: String(i), label: `alle Fassung ${l}` }))
                  ]}
                  value={zuteilung}
                  onChange={(v) => v && setZuteilung(v)}
                  allowDeselect={false}
                />
              )}
            </NurExperte>
            <NurExperte>
              {winkend && (
                <Group gap="sm" wrap="nowrap">
                  <Checkbox
                    label="Figur zeigen (Wartebildschirm, Kopf, Ergebnis)"
                    checked={mitFigur}
                    onChange={(e) => setMitFigur(e.currentTarget.checked)}
                    data-figur-wahl
                  />
                  {mitFigur && <Image src={winkend} h={48} w="auto" fit="contain" alt="Vorschau der Figur" />}
                </Group>
              )}
            </NurExperte>
            <NurExperte geaendert={handschrift && 'Handschrift'}>
              <Checkbox
                label="Handschrift erlauben (Stift oder Finger, mit Erkennung)"
                description="Die Erkennung läuft über den eigenen KI-Zugang (API-Schlüssel oder Abo). Die Schrift bleibt gespeichert und ist in der Durchsicht zu sehen."
                checked={handschrift}
                onChange={(e) => setHandschrift(e.currentTarget.checked)}
                data-handschrift-wahl
              />
            </NurExperte>
            <WoerterbuchWahl
              wert={woerterbuecher}
              setze={setWoerterbuecher}
              pruefung
              fachId={doc ? fachIdVon(doc.settings.targetLanguage) ?? undefined : fachIdVon(blatt?.fach ?? '') ?? undefined}
            />
            <AlleOptionen />
            <Alert variant="light">
              Wer während des Tests die Seite verlässt (anderer Tab, andere App), gibt automatisch ab. Nach jeder Abgabe wertet die KI aus (eigener KI-Zugang,
              ohne Namen); kleine Fehler und abweichende, sinnvolle Antworten entscheidet die Lehrkraft – halbe Punkte gibt es nicht.
            </Alert>
            <Group justify="flex-end">
              {/* Vorschau (02.11.2026, Wunsch der Lehrkraft): den Test selbst durchführen wie die Lernenden – ohne Anlegen */}
              <Button variant="default" leftSection={<IconEye size={16} />} onClick={vorschauOeffnen} data-onlinetest-vorschau-knopf>
                Als Vorschau durchführen
              </Button>
              <Button loading={laeuft} onClick={() => void erstellen()}>
                Onlinetest erstellen
              </Button>
            </Group>
          </Stack>
        </OptionenBereich>
      )}
    </Modal>
    </>
  )
}
