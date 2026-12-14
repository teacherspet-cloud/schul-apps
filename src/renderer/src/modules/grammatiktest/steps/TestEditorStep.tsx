import { Button, Container, Stack, Box, Menu, ScrollArea } from '@mantine/core'
import { WenigerSeitenKnopf } from '../../arbeitsblatt/render/WenigerSeitenKnopf'
import { bilderVerkleinern } from '../../arbeitsblatt/didactics/seitenAnpassung'
import { wendeKuerzungAn } from '../../arbeitsblatt/generation/kuerzen'
import { NurExperte, OptionenBereich, useAlleOptionen } from '../../../shared/components/NurExperte'
import { IconCopy, IconTable, IconTrash } from '@tabler/icons-react'
import { querBausteine } from '../../arbeitsblatt/model/seitenformat'
import { blattBreitePx, seitenFormatWerkzeug } from '../../arbeitsblatt/render/SeitenFormatKnopf'
import { fragenAusBlatt } from '../../../shared/export/lms/fragen'
import LmsExport from '../../../shared/export/lms/LmsExport'
import RueckmeldungKnopf from '../../rueckmeldung/RueckmeldungKnopf'
import { BlattOnlinetestKnopf } from '../../onlinetest/OnlinetestKnopf'
import { fassungenAusBlatt } from '../../onlinetest/blattOnline'
import { useEffect, useMemo, useRef, useState } from 'react'
import FitToWidth from '../../../shared/render/FitToWidth'
import { useAppSettings } from '../../../shared/settingsStore'
import { druckAusgabe, speichereBlatt, type BlattQuelle } from '../../arbeitsblatt/export/blattAusgabe'
import { ablageZiel } from '../../../shared/export/ablageZiel'
import { meldeAblage } from '../../../shared/export/ausgabe'
import PrintPreview from '../../../shared/components/PrintPreview'
import AnredeHinweise, { anredeBefunde } from '../../../shared/components/AnredeHinweise'
import OperatorformHinweis from '../../../shared/components/OperatorformHinweis'
import McBlindHinweis from '../../../shared/components/McBlindHinweis'
import { uebernimmBlindprobe } from '../../../shared/verstehen/blindprobe'
import { operatorformBefunde, operatorformenUmsetzen } from '../../../shared/operatorformen'
import { anweisungenDeutsch } from '../../arbeitsblatt/didactics/anrede'
import { AusgabeDialog, type AusgabeModus } from '../../../shared/components/LoesungsWahl'
import { contextFor, pageInfoFor, profileFromMeta, SheetPages, useSheetLayouts } from '../../arbeitsblatt/render/SheetPages'
import { buildWorksheetHtml } from '../../arbeitsblatt/render/printHtml'
import { useDruckFuerWachen } from '../../../shared/render/druckFuerWachen'
import { BausteinRahmen } from '../../arbeitsblatt/render/BausteinRahmen'
import type { PlacedItem } from '../../arbeitsblatt/render/paginate'
import type { WsBlock } from '../../arbeitsblatt/model/types'
import { testHeadBlock, testToWorksheet } from '../render/testWorksheet'
import { KiMenue, VersionSwitcher } from '../../arbeitsblatt/steps/BlockRevision'
import { BlockSettings } from '../../arbeitsblatt/steps/BlockSettings'
import { EinfuegenUntermenue } from '../../arbeitsblatt/steps/EinfuegenMenue'
import { useBausteinWerkzeuge } from '../../arbeitsblatt/steps/BausteinWerkzeuge'
import { ersetzeBilder, NeongruenKnopf } from '../../../shared/neongruen'
import type { EinfuegeStelleWahl } from '../../arbeitsblatt/steps/EigenerBausteinDialog'
import LevelnMenue from '../../arbeitsblatt/steps/LevelnMenue'
import WarningButton from '../../../shared/components/WarningButton'
import { dupliziereBaustein, newBlock } from '../../arbeitsblatt/model/factory'
import { switchVersion } from '../../arbeitsblatt/model/versions'
import { wunschKontextFuer } from '../../arbeitsblatt/generation/wunsch'
import { alleFassungsListen, alleTestBloecke, fassungsListe, testFassungen, testPoints, testTaskCount } from '../model/types'
import { aiCall, useGrammatiktest } from '../store'
import { GRAMMATIKTEST_FILTER, serializeGrammarTest } from '../project'
import { defaultTestName, legeTestAb, testOffen } from '../library'
import { type BausteinZiel } from '../../arbeitsblatt/steps/bausteinAuftrag'
import EditorLeiste from '../../../shared/components/EditorLeiste'
import BlattoptionenFelder from '../../../shared/components/BlattoptionenFelder'
import { anmerkungsArt, hatAnmerkungen } from '../../arbeitsblatt/didactics/anmerkungen'
import CanaryDialog from '../../../shared/components/CanaryDialog'
import { canaryWordFor } from '../../../shared/aiCanary'
import { notifyError } from '../../../shared/util'
import type { DesignTemplate } from '@shared/design'
import { useDruck } from '../../../shared/navigation'
import { useThemenbereich } from '../../../shared/themenbereiche'
import { mitThemenbereich } from '../../../shared/ueberthema'
import { useLaufendeSchluessel } from '../../../shared/auftraege'
import { testBausteinNachWunsch, testHinweiseBeheben, testRasterAuftrag } from '../beheben'

/**
 * Schritt 2: Test ansehen, bearbeiten und ausgeben.
 *
 * Bearbeitet wird unmittelbar auf der Seite – dieselbe Darstellung wie im Arbeitsblatt. Der
 * Lösungsteil trägt den Notenschlüssel und das Fehlerprofil; beides erscheint nur dort.
 */
/** Standardmodus (07.10.2026): wie im Arbeitsblatt – Leveln, Raster, Baustein-Einstellungen, Lernplattform und feinere Blattoptionen über „Alle Werkzeuge" */
export default function TestEditorStep(): React.JSX.Element {
  return (
    <OptionenBereich>
      <TestEditorInhalt />
    </OptionenBereich>
  )
}

function TestEditorInhalt(): React.JSX.Element {
  const voll = useAlleOptionen()
  const { test, setStep, update, undo, redo, verlauf, docName, savedAt, setDocName } = useGrammatiktest()
  // Blattoptionen, KI-Test-Dialog – die Leiste ist dieselbe wie beim Arbeitsblatt (27.09.2026)
  const [designs, setDesigns] = useState<DesignTemplate[]>([])
  useEffect(() => {
    window.api.designs.list().then(setDesigns).catch(notifyError)
  }, [])
  const [canaryOffen, setCanaryOffen] = useState(false)
  const settings = useAppSettings((s) => s.settings)
  const logo = useAppSettings((s) => s.logoDataUrl)
  const [view, setView] = useState<'student' | 'key'>('student')
  // Gruppe A–D (30.09.2026, A–D seit 06.10.2026): welche Fassung der Editor zeigt
  const [fassung, setFassung] = useState(0)
  /*
   * Word, PDF und Drucken fragen jetzt nach den Lösungen (ohne / anhängen / eigene Datei) –
   * vorher wurden sie stillschweigend angehängt, sobald sie eingeschaltet waren. Gedruckt wird
   * über die Druckvorschau wie im Arbeitsblatt statt direkt über den Dialog von Windows.
   */
  const [ausgabe, setAusgabe] = useState<AusgabeModus | null>(null)
  const [druck, setDruck] = useState<ReturnType<typeof druckAusgabe> | null>(null)

  /*
   * Das Blatt NUR neu bauen, wenn sich der Test ändert.
   *
   * Ohne useMemo entstand bei jedem Rendern ein neues Objekt. `useSheetLayouts` misst daran
   * die Seitenhöhen, setzt den gemessenen Zustand – und löste damit das nächste Rendern aus.
   * Die Folge war eine Endlosschleife („Maximum update depth exceeded"): Der Test wurde
   * fertig erzeugt, aber der Editor kam nie zum Vorschein, und es erschien auch keine
   * Fehlermeldung. Die Klassenarbeit macht es seit jeher so.
   */
  // Überthema (Paket 11): der Themenbereich des Tests steht dezent im Kopf – nur zum Anzeigen eingesetzt
  const bereich = useThemenbereich(
    'grammatiktest',
    useGrammatiktest((s) => s.docId)
  )?.name
  const ws = useMemo(() => (test ? mitThemenbereich(testToWorksheet(test), bereich) : null), [test, bereich])
  const { layouts, measure } = useSheetLayouts(ws, logo, settings.schoolName)
  // Seitenrand-Wache: Druck-HTML mit Lösungen, so wie der Export es baut
  useDruckFuerWachen(ws ? () => buildWorksheetHtml(ws, layouts, { sheetIds: ws.sheets.map((s) => s.id), includeKey: true }, logo, settings.schoolName) : null, [
    ws,
    layouts,
    logo,
    settings.schoolName
  ])
  // Anrede der Lernenden am angezeigten Test prüfen – auch nach Änderungen von Hand (Paket 8b)
  const anrede = useMemo(() => (ws ? anredeBefunde(ws.meta, ws.sheets) : []), [ws])
  // Operatoren in falscher Satzstellung („Zusammenfassen Sie …“), 01.10.2026
  const formen = useMemo(() => (ws ? operatorformBefunde(ws.sheets, anweisungenDeutsch(ws.meta)) : []), [ws])
  const docId = useGrammatiktest((s) => s.docId)
  const laufend = useLaufendeSchluessel(docId)
  // Strg+P druckt wie der Knopf „Drucken"; vor dem frühen return, weil es ein Hook ist
  const drucken = useRef<() => void>(() => undefined)
  useDruck('grammatiktest', test && ws ? () => drucken.current() : null)
  drucken.current = () => setAusgabe('print')
  // Eigener Baustein mit KI, Einfüge-Baustein, Meine Bausteine (14.12.2026, Etappe 4) – mit Prüfungsregeln
  const einfuegenRef = useRef<(neu: WsBlock[], st: EinfuegeStelleWahl) => void>(() => undefined)
  const profilKi = useMemo(() => (ws ? profileFromMeta(ws.meta) : null), [ws])
  const werkzeuge = useBausteinWerkzeuge({
    ws,
    sheet: ws ? ws.sheets[Math.min(fassung, ws.sheets.length - 1)] : null,
    profile: profilKi,
    programm: 'grammatiktest',
    aktiv: Boolean(test && ws) && view !== 'key',
    einfuegen: (neu, st) => einfuegenRef.current(neu, st),
    ziel:
      docId && test && ws
        ? (() => {
            const f = Math.max(0, Math.min(fassung, ws.sheets.length - 1))
            return {
              moduleId: 'grammatiktest',
              docId,
              titel: docName || defaultTestName(test),
              istOffen: () => testOffen(docId),
              bearbeiten: (fn) =>
                legeTestAb(docId, test, (aktuell) => {
                  const k = structuredClone(aktuell)
                  fn([fassungsListe(k, f)])
                  return k
                })
            } satisfies BausteinZiel
          })()
        : null
  })
  if (!test || !ws) return <Container py="xl">Kein Test geladen.</Container>

  const sheet = ws.sheets[Math.min(fassung, ws.sheets.length - 1)]
  /** Die Bausteine der angezeigten Fassung im Entwurf */
  const fassungsIndex = Math.max(0, ws.sheets.indexOf(sheet))
  const bloeckeVon = (d: typeof test): WsBlock[] => fassungsListe(d, fassungsIndex)
  /** Eine Änderung an der Liste der angezeigten Fassung, an der Stelle des Bausteins */
  const anDerStelle = (id: string, fn: (liste: WsBlock[], i: number) => void): void =>
    update((d) => {
      const liste = bloeckeVon(d)
      const i = liste.findIndex((b) => b.id === id)
      if (i >= 0) fn(liste, i)
    })
  einfuegenRef.current = (neu, st) => anDerStelle(st.nebenId, (liste, i) => void liste.splice(i + st.versatz, 0, ...neu))
  const eigeneBloecke = alleTestBloecke(test)
  const key = view === 'key'
  const points = testPoints(test)

  const quelle: BlattQuelle = {
    ws,
    layouts,
    // Beide Gruppen gehen in die Ausgabe – wie bei der Lernzielkontrolle
    sheetIds: ws.sheets.map((s) => s.id),
    name: ws.meta.title || 'Grammatiktest',
    logo,
    schoolName: settings.schoolName,
    begriff: 'Lösungen',
    ziel: ablageZiel('grammatiktest', docId, ws.meta.subjectLabel || ws.meta.subjectId, { jahrgang: ws.meta.grade, thema: ws.meta.topic })
  }

  /*
   * Bausteine von Hand ordnen und frei platzieren – derselbe Rahmen wie im Arbeitsblatt.
   * Bis 24.09.2026 ließ sich hier nur der Text bearbeiten, nichts verschieben.
   */
  const wrapBlock = (block: WsBlock, placed: PlacedItem, content: React.ReactNode): React.ReactNode => (
    <BausteinRahmen
      block={block}
      placed={placed}
      onUpdate={(fn, gruppe) =>
        update((d) => {
          const b = bloeckeVon(d).find((x) => x.id === block.id)
          if (b) fn(b)
        }, gruppe)
      }
      onMove={(richtung) =>
        update((d) => {
          const liste = bloeckeVon(d)
          const i = liste.findIndex((x) => x.id === block.id)
          const j = i + richtung
          if (i < 0 || j < 0 || j >= liste.length) return
          ;[liste[i], liste[j]] = [liste[j], liste[i]]
        })
      }
      busy={laufend.has(block.id)}
      extras={
        /*
         * Dieselben Werkzeuge wie in der Klassenarbeit (06.10.2026): Hinweise, KI-Menü (Überarbeiten,
         * Neu erzeugen, Leveln, Bewertungsraster), Einstellungen – nicht am errechneten Kopfkasten.
         */
        eigeneBloecke.some((b) => b.id === block.id) ? (
          <>
            {!key && block.warnings && block.warnings.length > 0 && (
              <WarningButton
                warnings={block.warnings}
                onDismiss={() => anDerStelle(block.id, (liste, i) => (liste[i].warnings = []))}
                onBeheben={(liste) => testHinweiseBeheben(test, docId, liste)}
                laeuft={laufend.has('beheben')}
              />
            )}
            <KiMenue
              block={block}
              busy={laufend.has(block.id) || laufend.has(`raster-${block.id}`)}
              kontext={() => wunschKontextFuer(block, ws.meta, 'Grammatiktest')}
              onWunsch={(art, wunsch) => testBausteinNachWunsch(test, docId, block.id, art, wunsch)}
            >
              <NurExperte>
                <LevelnMenue block={block} meta={ws.meta} onRevise={(anweisung) => testBausteinNachWunsch(test, docId, block.id, 'ueberarbeiten', anweisung)} />
              </NurExperte>
              <NurExperte>
                {block.type === 'task' && (
                  <Menu.Item leftSection={<IconTable size={14} />} onClick={() => testRasterAuftrag(test, docId, block.id)} data-raster-erstellen>
                    Bewertungsraster erstellen
                  </Menu.Item>
                )}
              </NurExperte>
            </KiMenue>
            <NeongruenKnopf
              block={block}
              ersetzen={(neu) =>
                update((d) => {
                  const b = bloeckeVon(d).find((x) => x.id === block.id)
                  if (b) ersetzeBilder(b, neu)
                })
              }
            />
            <NurExperte>
              <BlockSettings
                block={block}
                combined={false}
                update={(fn, gruppe) =>
                  update((d) => {
                    const b = bloeckeVon(d).find((x) => x.id === block.id)
                    if (b) fn(b)
                  }, gruppe)
                }
              />
            </NurExperte>
          </>
        ) : undefined
      }
      menue={
        eigeneBloecke.some((b) => b.id === block.id) ? (
          <>
            <Menu.Label>Baustein</Menu.Label>
            <Menu.Item
              leftSection={<IconCopy size={14} />}
              onClick={() => anDerStelle(block.id, (liste, i) => void liste.splice(i + 1, 0, dupliziereBaustein(liste[i])))}
            >
              Duplizieren
            </Menu.Item>
            {werkzeuge.vorlagePunkt(block)}
            <EinfuegenUntermenue
              titel="Darüber einfügen"
              onWaehlen={(typ) => anDerStelle(block.id, (liste, i) => void liste.splice(i, 0, newBlock(typ)))}
              {...werkzeuge.menue(block.id, 0)}
            />
            <EinfuegenUntermenue
              titel="Darunter einfügen"
              onWaehlen={(typ) => anDerStelle(block.id, (liste, i) => void liste.splice(i + 1, 0, newBlock(typ)))}
              {...werkzeuge.menue(block.id, 1)}
            />
            <Menu.Divider />
            <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => anDerStelle(block.id, (liste, i) => void liste.splice(i, 1))}>
              Baustein löschen
            </Menu.Item>
          </>
        ) : undefined
      }
    >
      {!placed.continued && !key && eigeneBloecke.some((b) => b.id === block.id) && (
        <VersionSwitcher block={block} onSwitch={(v) => anDerStelle(block.id, (liste, i) => (liste[i] = switchVersion(liste[i], v)))} />
      )}
      {content}
    </BausteinRahmen>
  )

  /*
   * Den Kopfkasten (ⓘ) von Hand ändern (30.09.2026, Vorbild Klassenarbeit): Er wird aus den
   * Angaben errechnet und gehört keinem Baustein des Tests – eine Eingabe verpuffte bisher. Jetzt
   * schreibt sie Titel und Wortlaut in den Test zurück (meta.title, meta.kopfText).
   */
  const aendere = (blockId: string, fn: (b: WsBlock) => void): void =>
    update((d) => {
      if (blockId.startsWith('test-head')) {
        const kopf = testHeadBlock(d)
        if (!kopf || kopf.type !== 'infoBox') return
        const entwurf = structuredClone(kopf)
        fn(entwurf)
        if (entwurf.type !== 'infoBox') return
        d.meta.title = entwurf.title.trim()
        d.meta.kopfText = entwurf.body
        return
      }
      const block = alleFassungsListen(d)
        .flat()
        .find((b) => b.id === blockId)
      if (block) fn(block)
    })

  return (
    <Box style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <EditorLeiste
        zurueck={{ label: 'Einstellungen', onClick: () => setStep(0) }}
        undo={{ canUndo: verlauf.past.length > 0, canRedo: verlauf.future.length > 0, onUndo: undo, onRedo: redo }}
        fassungen={
          ws.sheets.length > 1
            ? {
                value: String(fassung),
                onChange: (v) => setFassung(Number(v)),
                data: ws.sheets.map((s, i) => ({ value: String(i), label: s.label })),
                ariaLabel: 'Gruppe'
              }
            : null
        }
        ansichten={{
          value: view,
          onChange: (v) => setView(v as 'student' | 'key'),
          data: [
            { value: 'student', label: 'Test' },
            { value: 'key', label: 'Lösungen' }
          ]
        }}
        optionen={
          <BlattoptionenFelder
            designs={designs}
            designId={test.design.id}
            onDesign={(d) => update((x) => (x.design = structuredClone(d)))}
            kiVermerk={{ wert: test.meta.kiVermerk, ki: test.meta.ki, onChange: (v) => update((d) => (d.meta.kiVermerk = v)) }}
            schulangaben={{ checked: test.meta.showSchool !== false, onChange: (an) => update((d) => (d.meta.showSchool = an)) }}
            korrekturrand={{ checked: Boolean(test.meta.correctionMargin), onChange: (an) => update((d) => (d.meta.correctionMargin = an)) }}
            notizrand={voll ? { checked: Boolean(test.meta.notesMargin), onChange: (an) => update((d) => (d.meta.notesMargin = an)) } : undefined}
            anmerkungen={
              voll
                ? hatAnmerkungen(alleTestBloecke(test))
                  ? { wert: anmerkungsArt(test.meta), onChange: (art) => update((d) => (d.meta.anmerkungen = art)) }
                  : undefined
                : undefined
            }
            blocksatz={
              voll ? { checked: test.design.page.justifyText !== false, onChange: (an) => update((d) => (d.design.page.justifyText = an)) } : undefined
            }
            fach={test.meta.subjectId}
            vorlagenfarbe={voll ? { checked: Boolean(test.meta.vorlagenfarbe), onChange: (an) => update((d) => (d.meta.vorlagenfarbe = an)) } : undefined}
            ueberthema={
              voll ? { werte: test.meta, bereich: bereich ?? '', onChange: (patch) => update((d) => Object.assign(d.meta, patch), 'ueberthema') } : undefined
            }
            vorKiTest={
              voll ? (
                test.meta.kopfText?.trim() ? (
                  <Button size="compact-xs" variant="subtle" onClick={() => update((d) => (d.meta.kopfText = undefined))}>
                    Kopfkasten wieder berechnen
                  </Button>
                ) : null
              ) : undefined
            }
            kiTest={
              voll
                ? {
                    an: Boolean(test.meta.aiCanary),
                    woerter: test.meta.aiCanaryWords,
                    vorschlagFuer: `${test.meta.title}|${test.meta.topics.join(', ')}`,
                    onEin: () => setCanaryOffen(true),
                    onAus: () => update((d) => (d.meta.aiCanary = false))
                  }
                : undefined
            }
          />
        }
        info={`${testTaskCount(test)} Aufgaben · ${points} Punkte`}
        name={{ value: docName, placeholder: defaultTestName(test), onChange: setDocName }}
        gesichertAm={savedAt}
        dateiSpeichern={{
          tooltip: 'Als Datei speichern … (.grammatiktest, z. B. zum Weitergeben)',
          onClick: async () => {
            try {
              const path = await window.api.files.save(`${quelle.name}.grammatiktest`, GRAMMATIKTEST_FILTER, serializeGrammarTest(test), quelle.ziel)
              if (path) meldeAblage(path, 'Datei gespeichert.')
            } catch (e) {
              notifyError(e)
            }
          }
        }}
        ausgabe={{ onWord: () => setAusgabe('docx'), onPdf: () => setAusgabe('pdf'), onDrucken: () => setAusgabe('print') }}
        extras={
          <>
            <RueckmeldungKnopf art="grammatiktest" docId={docId} />
            {/* Auf weniger Seiten (23.10.2026): App rechnet Schrift/Abstände/Bilder für alle Fassungen gleich; ein Rückgängig-Schritt */}
            {ws && (
              <WenigerSeitenKnopf
                ws={ws}
                layouts={layouts}
                logo={logo}
                schule={settings.schoolName}
                uebernehmen={(v) =>
                  update((x) => {
                    x.design = structuredClone(v.design)
                    if (v.bilder) Object.assign(x, bilderVerkleinern({ ...x }).doc)
                  })
                }
                quelle={test}
                kuerzungUebernehmen={(k) => update((x) => void Object.assign(x, wendeKuerzungAn({ ...x }, k)))}
              />
            )}
            {/* Als Onlinetest (05.10.2026): dieselbe Durchführung wie beim Vokabeltest */}
            <BlattOnlinetestKnopf
              quelle={() => ({
                art: 'Grammatiktest',
                fach: test.meta.subjectLabel,
                titel: test.meta.title || 'Grammatiktest',
                thema: test.meta.title || '',
                varianten: testToWorksheet(test).sheets.map((s, i) => s.label || String.fromCharCode(65 + i)),
                fassungen: () => fassungenAusBlatt(testToWorksheet(test), logo, settings.schoolName)
              })}
            />
            <NurExperte>
              <LmsExport titel={test.meta.title || 'Grammatiktest'} bericht={() => fragenAusBlatt(testToWorksheet(test))} ziel={quelle.ziel} />
            </NurExperte>
          </>
        }
      />
      <CanaryDialog
        offen={canaryOffen}
        vorschlag={canaryWordFor(`${test.meta.title}|${test.meta.topics.join(', ')}`)}
        wert={test.meta.aiCanaryWords ?? ''}
        onAbbruch={() => setCanaryOffen(false)}
        onFertig={(woerter) => {
          update((d) => {
            d.meta.aiCanary = true
            d.meta.aiCanaryWords = woerter
          })
          setCanaryOffen(false)
        }}
      />
      <ScrollArea style={{ flex: 1, minHeight: 0 }}>
        <Container size="xl" py="md">
          <Stack>
            {!key && (
              <AnredeHinweise
                befunde={anrede}
                // Paket 12: „Mit KI beheben" – ein kleiner Auftrag, Ergebnis als ein Rückgängig-Schritt
                onBeheben={(liste) => testHinweiseBeheben(test, docId, liste)}
                laeuft={laufend.has('beheben')}
              />
            )}
            {!key && (
              <OperatorformHinweis
                befunde={formen}
                onUmsetzen={() =>
                  update((d) => {
                    for (const liste of alleFassungsListen(d)) operatorformenUmsetzen(liste)
                  })
                }
              />
            )}
            {/* Ankreuzfragen zu einem Lese- oder Hörtext ohne Blindprobe (01.10.2026) – nur ausgewiesene Verstehensaufgaben */}
            <McBlindHinweis
              listen={testFassungen(test)}
              ai={aiCall}
              streng
              uebernehmen={(ergebnisse) =>
                update((d) => {
                  const vorher = ergebnisse.flatMap((e) => e.vorher)
                  const nachher = ergebnisse.flatMap((e) => e.nachher)
                  alleFassungsListen(d).forEach((liste, i) => {
                    const neu = uebernimmBlindprobe(liste, vorher, nachher)
                    fassungsListe(d, i).splice(0, liste.length, ...neu)
                  })
                })
              }
            />
            <FitToWidth className="ws-editor-pages" widthPx={blattBreitePx(layouts.get(`${sheet.id}:${key ? 'key' : 'print'}`))}>
              <SheetPages
                ws={ws}
                sheet={sheet}
                plans={layouts.get(`${sheet.id}:${key ? 'key' : 'print'}`) ?? []}
                info={pageInfoFor(ws, sheet, logo, settings.schoolName, key, settings.citationStyle)}
                context={contextFor(ws, sheet, key ? 'keyEdit' : 'edit', {
                  update: aendere,
                  // Textauswahl-Menü (01.10.2026): neuer Baustein hinter dem Material – in jeder Fassung, die es enthält
                  einfuegenNach: (anker, neu) =>
                    update((d) => {
                      for (const liste of alleFassungsListen(d)) {
                        const i = liste.findIndex((b) => b.id === anker)
                        if (i >= 0) liste.splice(i + 1, 0, structuredClone(neu))
                      }
                    })
                })}
                wrapBlock={wrapBlock}
                seitenWerkzeug={key ? undefined : seitenFormatWerkzeug(sheet, aendere, querBausteine(sheet.blocks))}
              />
            </FitToWidth>
          </Stack>
          {measure}
          {werkzeuge.dialoge}
          <AusgabeDialog
            modus={ausgabe}
            onClose={() => setAusgabe(null)}
            modul="grammatiktest"
            hatLoesungen={test.meta.answerKey}
            onAusgabe={async (modus, loesung) => {
              if (modus === 'print') setDruck(druckAusgabe(quelle, loesung))
              else await speichereBlatt(quelle, modus, loesung)
            }}
          />
          <PrintPreview
            html={druck?.html ?? null}
            loesung={druck?.loesung}
            title={`Drucken – ${ws.meta.title || 'Grammatiktest'}`}
            onClose={() => setDruck(null)}
          />
        </Container>
      </ScrollArea>
    </Box>
  )
}
