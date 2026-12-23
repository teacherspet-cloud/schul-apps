import { ActionIcon, Box, Button, Checkbox, Menu, ScrollArea, Stack, Text, Tooltip } from '@mantine/core'
import { erstesLernziel, LernvideoDazuKnopf } from '../../../lernvideos/LernvideoDazuKnopf'
import { NurExperte, OptionenBereich, useAlleOptionen } from '../../../../shared/components/NurExperte'
import { querBausteine } from '../../model/seitenformat'
import { blattBreitePx, seitenFormatWerkzeug } from '../../render/SeitenFormatKnopf'
import { fragenAusBlatt } from '../../../../shared/export/lms/fragen'
import LmsExport from '../../../../shared/export/lms/LmsExport'
import RueckmeldungKnopf from '../../../rueckmeldung/RueckmeldungKnopf'
import BlattFreigabeKnopf from '../../BlattFreigabeKnopf'
import SchuelerVorschauKnopf from '../../SchuelerVorschauKnopf'
import { escapeRaetselAuftrag, rasterAuftrag } from '../../auftraege'
import { StundenverlaufPanel } from '../StundenverlaufPanel'
import BlattLeveln from '../BlattLeveln'
import LevelnMenue from '../LevelnMenue'
import {
  IconMoodSmile,
  IconPhoto,
  IconTimeline,
  IconPlus,
  IconCircleNumber0,
  IconArrowsRightDown,
  IconClipboardCheck,
  IconCopy,
  IconHeadphones,
  IconNumber0Small,
  IconTrash,
  IconWand,
  IconTable
} from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { geltenderKopfStil, type DesignTemplate } from '@shared/design'
import { WenigerSeitenKnopf } from '../../render/WenigerSeitenKnopf'
import { bilderVerkleinern } from '../../didactics/seitenAnpassung'
import { wendeKuerzungAn } from '../../generation/kuerzen'
import ImagePicker from '../../../../shared/components/ImagePicker'
import PrintPreview from '../../../../shared/components/PrintPreview'
import { loesungsVorgabe } from '../../../../shared/components/LoesungsWahl'
import { meldeAblage, speichereAusgabe, WORD_FILTER, type AusgabeDatei } from '../../../../shared/export/ausgabe'
import { ablageZiel } from '../../../../shared/export/ablageZiel'
import FitToWidth from '../../../../shared/render/FitToWidth'
import { useAppSettings, useExperte } from '../../../../shared/settingsStore'
import { notifyError, notifySuccess, safeFileName } from '../../../../shared/util'
import { checkTasksPerPage } from '../../didactics/checks'
import { browserDocxDeps } from '../../export/browserDeps'
import { buildWorksheetDocx } from '../../export/docx'
import { wordSeitenQuelle } from '../../export/wordSeiten'
import { fuelleBaustein, regenerateBlock } from '../../generation/generate'
import { generateExample } from '../../generation/example'
import { generateSolution } from '../../generation/solution'
import { IllustrationDialog } from '../IllustrationDialog'
import { hoerenIstPruefgegenstand } from '../../didactics/audioRules'
import { plainText } from '../../../../shared/richtext/parse'
import { estimateSeconds } from '../../generation/convert'
import { dupliziereBaustein, EINFUEGBARE_LABELS, istLeer, newBlock } from '../../model/factory'
import { anredeFuerMeta, anweisungenDeutsch } from '../../didactics/anrede'
import type { DiktatBlock, SeitenVorschlag, TaskBlock, Worksheet, WsBlock, WsBlockType } from '../../model/types'
import { serializeWorksheet, WORKSHEET_FILTER } from '../../project'
import { BausteinRahmen } from '../../render/BausteinRahmen'
import type { PlacedItem } from '../../render/paginate'
import { buildWorksheetHtml } from '../../render/printHtml'
import { useDruckFuerWachen } from '../../../../shared/render/druckFuerWachen'
import { tafelbildZiel } from '../../export/tafelbildZiel'
import { contextFor, layoutKey, pageInfoFor, profileFromMeta, SheetPages, useSheetLayouts } from '../../render/SheetPages'
import { DiktatEditorSeiten, diktateDerBlaetter, diktatNurVorlesen } from '../../render/DiktatSeiten'
import { deckblattVorschau } from '../../render/deckblattVorschau'
import { deckblattBilder } from '../../render/deckblattBilder'
import { DeckblattSeitenwahl, DeckblattWerkzeuge } from '../DeckblattWerkzeuge'
import { MaskottchenKlick, ZEICHENBARE_MASKOTTCHEN } from '../MaskottchenKlick'
import { EdukiFenster, edukiFreigeschaltet } from '../EdukiFenster'
import EditorLeiste from '../../../../shared/components/EditorLeiste'
import { subjectById } from '../../model/subjects'
import BlattoptionenFelder, { wortzahlSchalter } from '../../../../shared/components/BlattoptionenFelder'
import { anmerkungsArt, hatAnmerkungen } from '../../didactics/anmerkungen'
import CanaryDialog from '../../../../shared/components/CanaryDialog'
import IllustrationenOption from '../IllustrationenOption'
import { useThemenbereich } from '../../../../shared/themenbereiche'
import { mitThemenbereich } from '../../../../shared/ueberthema'
import '../../render/ws.css'
import { aiCall, useArbeitsblatt } from '../../store'
import {
  bausteinAuftrag,
  bausteinMitFolgeAuftrag,
  deckblattBilderAuto,
  folgeAnpassenAuftrag,
  hinweiseBeheben,
  maskottchenZeichnen,
  themenbildZeichnen
} from '../../auftraege'
import { folgeBausteine } from '../../generation/folgekette'
import { useLaufendeSchluessel } from '../../../../shared/auftraege'
import { defaultWorksheetName, setPreviewLayouts } from '../../library'
import '../../../vokabeltest/steps/editor.css'
import { BlockSettings } from '../BlockSettings'
import WarningButton from '../../../../shared/components/WarningButton'
import { ohnePraefix } from '../../../../shared/kiBeheben'
import { KiMenue, VersionSwitcher } from '../BlockRevision'
import { wunschKontextFuer } from '../../generation/wunsch'
import type { WunschArt } from '../../../../shared/kiWunsch'
import { EinfuegenUntermenue } from '../EinfuegenMenue'
import { VerbEinfuegenDialog, verbenMoeglich } from '../VerbAufgabeKarte'
import { useBausteinWerkzeuge } from '../BausteinWerkzeuge'
import { ersetzeBilder, NeongruenKnopf } from '../../../../shared/neongruen'
import { neben, type BausteinZiel } from '../bausteinAuftrag'
import { blattOffen, legeArbeitsblattAb } from '../../library'
import { AudioPanel } from '../AudioPanel'
import { hoertextWunschAuftrag } from '../../hoertextAuftrag'
import { BoardPanel } from '../BoardPanel'
import { addVersion, switchVersion } from '../../model/versions'
import { seitenAbweichung, seitenVorgabe } from '../../didactics/seiten'
import { bildBausteine, lokaleVorschlaegeAnwenden, lokalUmsetzbar, schreibraumBausteine, vorschlagKurz } from '../../didactics/seitenAktionen'
import SeitenHinweis from '../SeitenHinweis'
import McBlindHinweis from '../../../../shared/components/McBlindHinweis'
import { uebernimmBlindprobe } from '../../../../shared/verstehen/blindprobe'
import OperatorformHinweis from '../../../../shared/components/OperatorformHinweis'
import { operatorformBefunde, operatorformenUmsetzen } from '../../../../shared/operatorformen'
import { browserSourceServices, completeOriginalSources } from '../../generation/originalSources'
import { browserWorksheetImageDeps } from '../../generation/browserImages'
import { completeWorksheetImages } from '../../generation/worksheetImages'
import { istZeitleiste, zeitleisteAusBeschreibung } from '../../generation/zeitleiste'
import { canaryWordFor } from '../../../../shared/aiCanary'
import { CoverPage } from '../../render/CoverPage'
import { useDruck } from '../../../../shared/navigation'
import { BlattHinweise } from './hinweise'
import { ExportModal } from './exportDialog'

/**
 * Standardmodus (07.10.2026): Im Editor bleiben Text bearbeiten, KI-Überarbeiten/Neu erzeugen, Einfügen, Löschen,
 * Ausgabe und Freigabe. Leveln, Bewertungsraster, Beispiellösung, Maskottchen, Hörfassung, Baustein-Einstellungen,
 * Stundenverlauf und die feineren Blattoptionen erscheinen im Expertenmodus oder über „Alle Werkzeuge" in der Leiste.
 */
export function EditorStep(): React.JSX.Element {
  return (
    <OptionenBereich>
      <EditorInhalt />
    </OptionenBereich>
  )
}

function EditorInhalt(): React.JSX.Element {
  const voll = useAlleOptionen()
  // Zurück: im Standardmodus zum ersten Schritt (die Gliederung ist dort kein eigener Schritt)
  const experte = useExperte()
  const { worksheet: gespeichert, update, updateBlock, undo, redo, verlauf, activeSheetId, setActiveSheet, setStep } = useArbeitsblatt()
  const logo = useAppSettings((s) => s.logoDataUrl)
  const schoolName = useAppSettings((s) => s.settings.schoolName)
  /*
   * Überthema (Paket 11): Der Themenbereich, in dem das Blatt liegt, steht im Kopf. Er wird nur
   * zum Anzeigen eingesetzt – Vorschau, Druck, PDF und Word nehmen dieses `ws` – und folgt so
   * sofort einem Umbenennen oder Verschieben in der Bibliothek.
   */
  const bereich = useThemenbereich(
    'arbeitsblatt',
    useArbeitsblatt((s) => s.docId)
  )
  const ws = useMemo(() => (gespeichert ? mitThemenbereich(gespeichert, bereich?.name) : gespeichert), [gespeichert, bereich?.name])
  // Seitenwahl des Deckblatts: offen, und ggf. welche Seite ausgetauscht wird
  const [seitenwahl, setSeitenwahl] = useState<{ tausch: string | null } | null>(null)
  // eduki (15.12.2026): nur freigeschaltete Konten
  const [edukiOffen, setEdukiOffen] = useState(false)
  const citationStyle = useAppSettings((s) => s.settings.citationStyle)
  // Nur zum Neuzeichnen: pageInfoFor liest die Fachfarbe außerhalb von React (shared/fachfarben.ts)
  useAppSettings((s) => s.settings.fachfarben)
  const [view, setView] = useState<'student' | 'key' | 'board' | 'verlauf' | 'audio'>('student')
  // Ausgeblendete Hinweise zur Seitenzahl („Blatt:Seitenzahl“) – eine neue Abweichung erscheint wieder
  const [seitenAus, setSeitenAus] = useState<string[]>([])
  // Bausteine, an denen gerade ein kleiner Auftrag arbeitet (überarbeiten, füllen, Beispiel)
  const busy = useLaufendeSchluessel(useArbeitsblatt((s) => s.docId))
  const [picker, setPicker] = useState<string | null>(null)
  const [exportMode, setExportMode] = useState<null | 'docx' | 'pdf' | 'print'>(null)
  // Strg+P öffnet denselben Druckdialog wie der Knopf „Drucken“
  useDruck('arbeitsblatt', () => setExportMode('print'))
  const [druck, setDruck] = useState<{ html: string; loesung: { html: string; titel: string } | null } | null>(null)
  const [designs, setDesigns] = useState<DesignTemplate[]>([])
  // Beim Einschalten des KI-Tests fragt die App nach den Wörtern (siehe CanaryDialog)
  const [canaryOffen, setCanaryOffen] = useState(false)
  const { layouts, measure } = useSheetLayouts(ws, logo, schoolName)
  const docName = useArbeitsblatt((s) => s.docName)
  const savedAt = useArbeitsblatt((s) => s.savedAt)
  const setDocName = useArbeitsblatt((s) => s.setDocName)
  // Gesichert wird im Programm (ab Schritt 1); der Editor liefert nur die Seiten fürs Vorschaubild
  useEffect(() => {
    setPreviewLayouts(layouts)
    return () => setPreviewLayouts(null)
  }, [layouts])

  /*
   * Die berechnete Seitenaufteilung fuer die Pruefwerkzeuge sichtbar machen.
   *
   * Der Export nimmt genau diese Karte. Ohne sie musste eine Wache das Druck-HTML mit einer
   * LEEREN Karte bauen – dann landet alles auf einer Seite, und ein falscher Umbruch faellt
   * nicht auf. Genau dieser Fehler wurde am 25.09.2026 gemeldet.
   */
  useEffect(() => {
    const w = window as unknown as { __selftest?: Record<string, unknown> }
    if (w.__selftest) w.__selftest.layouts = layouts
  }, [layouts])
  // Seitenrand-Wache: Druck-HTML mit Lösungen, so wie der Export es baut
  useDruckFuerWachen(ws ? () => buildWorksheetHtml(ws, layouts, { sheetIds: ws.sheets.map((s) => s.id), includeKey: true }, logo, schoolName) : null, [
    ws,
    layouts,
    logo,
    schoolName
  ])

  useEffect(() => {
    window.api.designs.list().then(setDesigns).catch(notifyError)
  }, [])
  // Maskottchen an einen Baustein heften (26.09.2026)
  const [illuBlockId, setIlluBlockId] = useState<string | null>(null)
  // Unregelmäßige Verben einfügen (30.09.2026): neben welchem Baustein, darüber (0) oder darunter (1)
  const [verbStelle, setVerbStelle] = useState<{ nebenId: string; versatz: 0 | 1 } | null>(null)

  const sheet = ws?.sheets.find((s) => s.id === activeSheetId) ?? ws?.sheets[0]
  const profile = useMemo(() => (ws ? profileFromMeta(ws.meta) : null), [ws])
  /*
   * Eigener Baustein mit KI, Einfüge-Baustein (auch Strg+V ohne aktives Textfeld), Meine Bausteine, Als Vorlage speichern
   * (14.12.2026) – gemeinsam mit Klassenarbeit, LZK und Grammatiktest. KI-Arbeit läuft als Auftrag im Hintergrund.
   */
  const werkzeugDocId = useArbeitsblatt.getState().docId
  const werkzeuge = useBausteinWerkzeuge({
    ws: ws ?? null,
    sheet: sheet ?? null,
    profile,
    programm: 'arbeitsblatt',
    aktiv: Boolean(ws) && view === 'student',
    einfuegen: (neu, st) =>
      update((d) => {
        const blocks = d.sheets.find((x) => x.id === sheet?.id)?.blocks
        if (blocks) neben([blocks], neu, st)
      }),
    ziel: ws
      ? (() => {
          const sheetId = sheet?.id
          return {
            moduleId: 'arbeitsblatt',
            docId: werkzeugDocId,
            titel: ws.meta.title.trim() || ws.meta.topic.trim() || 'Arbeitsblatt',
            istOffen: () => blattOffen(werkzeugDocId),
            bearbeiten: (fn) =>
              legeArbeitsblattAb(werkzeugDocId, ws, (aktuell) => {
                const k = structuredClone(aktuell)
                const eigenes = k.sheets.find((x) => x.id === sheetId)
                fn([...(eigenes ? [eigenes.blocks] : []), ...k.sheets.filter((x) => x !== eigenes).map((x) => x.blocks)])
                return k
              })
          } satisfies BausteinZiel
        })()
      : null
  })
  const key = view === 'key'
  const hasAudio = Boolean(ws?.sheets.some((s) => s.blocks.some((b) => b.type === 'audio')))

  /** Hörtexte beim Export als MP3 neben das Dokument legen – als Teil derselben Ausgabe (ein Ordner). */
  const audioDateien = (worksheet: Worksheet, name: string): AusgabeDatei[] =>
    worksheet.sheets
      .flatMap((s) => s.blocks)
      .flatMap((block) =>
        block.type === 'audio' && block.audio?.dataUrl
          ? [
              {
                name: `${name} - ${safeFileName(block.title || 'Hörtext')}.mp3`,
                filter: [{ name: 'MP3-Datei', extensions: ['mp3'] }],
                daten: Uint8Array.from(atob(block.audio.dataUrl.split(',')[1]), (c) => c.charCodeAt(0))
              }
            ]
          : []
      )

  // Nach „Vorschlag der App umsetzen": die neu gemessene Seitenzahl melden (die Messung läuft nach dem Zeichnen)
  const neuMessung = useRef<number | null>(null)
  const gemesseneSeiten = sheet ? (layouts.get(layoutKey(sheet.id, false)) ?? []).length : 0
  const seitenMeta = ws?.meta
  useEffect(() => {
    const vorher = neuMessung.current
    if (vorher === null || !gemesseneSeiten || gemesseneSeiten === vorher || !seitenMeta) return
    neuMessung.current = null
    const ziel = seitenVorgabe(seitenMeta)
    const passt = ziel && gemesseneSeiten >= ziel.min && gemesseneSeiten <= ziel.max
    notifySuccess(`Neu gemessen: ${gemesseneSeiten} statt ${vorher} Seiten${passt ? ' – die Seitenvorgabe ist eingehalten.' : '.'}`)
  }, [gemesseneSeiten, seitenMeta])

  if (!ws || !sheet || !profile) return <Box p="xl">Noch kein Arbeitsblatt.</Box>

  const plans = layouts.get(layoutKey(sheet.id, key))
  const tasksPerPage = (layouts.get(layoutKey(sheet.id, false)) ?? []).map(
    (p) => p.items.filter((i) => !i.continued && sheet.blocks.find((b) => b.id === i.id)?.type === 'task').length
  )
  const pageWarnings = [
    ...checkTasksPerPage(tasksPerPage, profile),
    ...(plans ?? []).flatMap((p, i) =>
      p.overflow
        ? [
            {
              message: `Seite ${i + 1}: Ein Baustein ist größer als die Seite.`
            }
          ]
        : []
    )
  ]
  const combined = ws.meta.differentiation.levels > 1 && ws.meta.differentiation.mode === 'combined'
  /*
   * Seitenvorgabe eingehalten? Gezählt werden die gesetzten Aufgaben- und Materialseiten des
   * Schülerblatts – die Schlussseiten (Hilfekarten usw.) plant `paginate` nicht mit (Paket 7).
   */
  const gezaehlteSeiten = (layouts.get(layoutKey(sheet.id, false)) ?? []).length
  const abweichung = seitenAbweichung(ws.meta, sheet, gezaehlteSeiten)
  const abweichungsSchluessel = `${sheet.id}:${gezaehlteSeiten}`
  const baseName = safeFileName(`${ws.meta.subjectLabel} - ${ws.meta.title || ws.meta.topic}`)
  // iPad: Ablage unter Schulmaterial/<Fach>/<Themenbereich> (shared/export/ablageZiel.ts)
  const ablage = (): ReturnType<typeof ablageZiel> =>
    ablageZiel('arbeitsblatt', useArbeitsblatt.getState().docId, ws.meta.subjectLabel || ws.meta.subjectId, { jahrgang: ws.meta.grade, thema: ws.meta.topic })
  // Seiten für das Deckblatt – dieselben, die Druck und Word nehmen (render/deckblattVorschau.tsx)
  const deckblatt = ws.meta.coverPage ? deckblattVorschau(ws, layouts, logo, schoolName, citationStyle) : null

  const moveBlock = (id: string, delta: number): void =>
    update((d) => {
      const blocks = d.sheets.find((s) => s.id === sheet.id)!.blocks
      const i = blocks.findIndex((b) => b.id === id)
      const j = i + delta
      if (i < 0 || j < 0 || j >= blocks.length) return
      const [b] = blocks.splice(i, 1)
      blocks.splice(j, 0, b)
    })

  /*
   * Die KI-Aktionen an einem Baustein laufen als kleine Aufträge (../auftraege.ts): Sie
   * erscheinen in der Auftragsleiste, blockieren nichts und ändern am Ende nur ihren Baustein
   * – auch wenn inzwischen ein anderes Blatt offen ist.
   */
  const docId = useArbeitsblatt.getState().docId

  /**
   * Eine als Bild beschriebene Zeitleiste von der App zeichnen lassen (27.09.2026) – für
   * Platzhalter auf vorhandenen Blättern; neue Blätter bekommen die Zeichnung beim Fertigstellen.
   */
  const zeitleisteZeichnen = (block: WsBlock): void => {
    if (block.type !== 'image') return
    bausteinAuftrag(ws, docId, 'Zeitleiste zeichnen', block.id, block.id, async (w, k) => {
      const grid = await zeitleisteAusBeschreibung(block, w.meta, k.ai)
      if (!grid) throw new Error('Aus der Beschreibung ließ sich keine Zeitleiste mit mindestens zwei Ereignissen ableiten.')
      return (current) => addVersion(current, grid)
    })
  }

  /** Ersetzt den Baustein durch einen neuen Entwurf; der bisherige Stand bleibt abrufbar. */
  const reviseBlock = (block: WsBlock, instruction = '', art: WunschArt = 'ueberarbeiten'): void =>
    // Escape Room (17.12.2026): ein Rätsel neu – mit Prüfung der ganzen Kette (generation/escapeBlatt.ts)
    block.type === 'escape' && block.rolle === 'raetsel'
      ? escapeRaetselAuftrag(ws, docId, sheet.id, block.id, profile, instruction)
      : // Hörtext (01.10.2026): Das Skript ändert sich, die Aufgaben dazu ziehen mit – ein Rückgängig-Schritt
      block.type === 'audio'
      ? hoertextWunschAuftrag(ws, docId, block.id, art, instruction, profile)
      : // Folgekette (26.11.2026): Aufgaben und Hilfen, die darauf aufbauen, ziehen automatisch mit
        bausteinMitFolgeAuftrag(
          ws,
          docId,
          art === 'neu' ? 'Baustein neu erzeugen' : 'Baustein überarbeiten',
          block.id,
          async (w, k) => {
            const blatt = w.sheets.find((s) => s.id === sheet.id) ?? sheet
            const fresh = await regenerateBlock(w, blatt, block.id, profile, k.ai, '', instruction, art)
            await completeOriginalSources([fresh], browserSourceServices())
            // Neuer Bild-Entwurf: passendes Bild suchen (auch bei „selbst wählen“, weil die Lehrkraft den Entwurf ausdrücklich anfordert)
            if (fresh.type === 'image')
              await completeWorksheetImages(
                [fresh],
                {
                  ...w.meta,
                  imageSource: w.meta.imageSource === 'placeholder' ? 'auto' : w.meta.imageSource
                },
                await browserWorksheetImageDeps({ ai: k.ai, bild: k.bild })
              )
            return fresh
          },
          profile
        )
  /**
   * Vorschläge aus dem Hinweis zur Seitenzahl umsetzen (Paket 7; „Vorschlag der App umsetzen",
   * 30.09.2026). Lokale Vorschläge – Hilfen auf die Hilfekarten, Schreibraum und Bilder eine Stufe
   * kleiner – wirken zusammen als EIN Schritt (Strg+Z). Inhaltliche laufen über die vorhandenen
   * Wege: einen Baustein überarbeiten lassen oder eine Aufgabe anfügen, die die KI nach dem
   * Vorschlag schreibt (Hintergrund-Aufträge, der vorige Stand bleibt als Entwurf abrufbar).
   * Danach misst die App neu; der Hinweis passt sich an und eine Meldung nennt die neue Seitenzahl.
   */
  const seitenUmsetzbar = (v: SeitenVorschlag): boolean =>
    v.art === 'hilfenAufKarten'
      ? sheet.blocks.some((b) => b.type === 'scaffold' && b.variant !== 'hilfekarten')
      : v.art === 'schreibraumKnapper'
      ? schreibraumBausteine(sheet.blocks).length > 0
      : v.art === 'bilderKleiner'
      ? bildBausteine(sheet.blocks).length > 0
      : v.art === 'vertiefung' || v.art === 'sicherung' || v.art === 'transfer'
      ? true
      : Boolean(v.blockId && sheet.blocks.some((b) => b.id === v.blockId))
  const seitenUmsetzen = (liste: SeitenVorschlag[]): void => {
    const lokal = liste.filter(lokalUmsetzbar)
    if (lokal.length) {
      let ergebnis: ReturnType<typeof lokaleVorschlaegeAnwenden> = []
      update((d) => {
        ergebnis = lokaleVorschlaegeAnwenden(d.sheets.find((x) => x.id === sheet.id)!.blocks, lokal)
      })
      const gemacht = ergebnis.filter((e) => e.geaendert > 0)
      if (gemacht.length) {
        neuMessung.current = gezaehlteSeiten
        notifySuccess(`Umgesetzt: ${gemacht.map((e) => vorschlagKurz(lokal.find((v) => v.art === e.art)!)).join(', ')}. Strg+Z nimmt es zurück.`)
      }
    }
    for (const v of liste.filter((x) => !lokalUmsetzbar(x))) {
      const ziel = v.blockId ? sheet.blocks.find((b) => b.id === v.blockId) : undefined
      if (ziel) {
        reviseBlock(ziel, v.text)
        continue
      }
      // Ergänzen: eine leere Aufgabe ans Ende, dann schreibt die KI sie nach dem Vorschlag
      const neu = newBlock('task')
      update((d) => {
        d.sheets.find((x) => x.id === sheet.id)!.blocks.push(neu)
      })
      const mitNeu = useArbeitsblatt.getState().worksheet
      if (!mitNeu) continue
      bausteinAuftrag(mitNeu, docId, 'Aufgabe ergänzen', neu.id, neu.id, async (w, k) => {
        const blatt = w.sheets.find((x) => x.id === sheet.id) ?? sheet
        const fresh = await regenerateBlock(w, blatt, neu.id, profile, k.ai, '', v.text)
        return (current) => addVersion(current, fresh)
      })
    }
  }
  /**
   * Füllt einen noch leeren Baustein mit KI-Inhalt.
   *
   * Wunsch der Lehrkraft (25.09.2026): „füge einen zauberstab in ‚bearbeiten & export' bei
   * einem noch leeren baustein hinzu, wodurch der inhalt hier von einer KI gefüllt wird."
   *
   * Ohne Rückfrage: Wer einen leeren Kasten an eine bestimmte Stelle setzt, hat die Absicht
   * schon gefasst – der Zusammenhang steht ringsum. Passt das Ergebnis nicht, führt der
   * Überarbeiten-Knopf daneben mit einem eigenen Auftrag weiter.
   */
  const fillBlock = (block: WsBlock): void =>
    bausteinAuftrag(ws, docId, 'Baustein füllen', block.id, block.id, async (w, k) => {
      const blatt = w.sheets.find((s) => s.id === sheet.id) ?? sheet
      const fresh = await fuelleBaustein(w, blatt, block.id, profile, k.ai)
      await completeOriginalSources([fresh], browserSourceServices())
      if (fresh.type === 'image')
        await completeWorksheetImages(
          [fresh],
          { ...w.meta, imageSource: w.meta.imageSource === 'placeholder' ? 'auto' : w.meta.imageSource },
          await browserWorksheetImageDeps({ ai: k.ai, bild: k.bild })
        )
      return (current) => addVersion(current, fresh)
    })

  /**
   * Lässt die KI ein gelöstes Beispiel (Punkt 0) zur Aufgabe schreiben.
   *
   * Eigener Schlüssel, damit der Knopf lädt und nicht der ganze Baustein ausgraut –
   * die Aufgabe selbst bleibt dabei unverändert.
   */
  const addExample = (block: WsBlock): void => {
    if (block.type !== 'task') return
    bausteinAuftrag(ws, docId, 'Beispiellösung schreiben', `beispiel-${block.id}`, block.id, async (w, k) => {
      const example = await generateExample(block, w.meta, k.ai)
      return (current) => (current.type === 'task' ? { ...current, example } : current)
    })
  }

  /**
   * „Lösung im Erwartungshorizont generieren" (Lösungsansicht, 26.09.2026).
   *
   * Schreibt Erwartungshorizont und – bei Linien, Rechenkästchen und freier Fläche – die
   * Musterlösung in Schülerform, ggf. mit Skizze (generation/solution.ts). Die Aufgabe bleibt
   * unverändert; der vorige Lösungsstand bleibt als Fassung abrufbar.
   */
  const addSolution = (block: WsBlock): void => {
    if (block.type !== 'task') return
    bausteinAuftrag(ws, docId, 'Lösung schreiben', `loesung-${block.id}`, block.id, async (w, k) => {
      const blatt = w.sheets.find((s) => s.id === sheet.id) ?? sheet
      const aktuell = blatt.blocks.find((b) => b.id === block.id)
      const fresh = await generateSolution(aktuell?.type === 'task' ? aktuell : block, blatt, w, k.ai)
      return (current) => (current.type === 'task' ? addVersion(current, fresh) : current)
    })
  }

  /**
   * Legt zu einem Textbaustein eine HOERFASSUNG an.
   *
   * Entscheidung der Lehrkraft (22.09.2026): Ausserhalb der Fremdsprachen ist Hoeren KEIN
   * eigener Kompetenzschwerpunkt, sondern eine Darbietungsform am Material. Die Aufgabe
   * bleibt eine Fachaufgabe; nur der Weg zum Text aendert sich. Das entspricht der
   * Rechtslage: Nur Deutsch und Musik haben ausserhalb der Sprachen einen eigenen
   * Hoer-Kompetenzbereich.
   *
   * Der Text wird NICHT umgeschrieben – die Hoerfassung ist derselbe Text, nur vorgelesen.
   * Vertont wird erst auf Knopfdruck im Reiter „Hoertexte"; hier entsteht nur der Baustein.
   */
  const addReadAloud = (block: WsBlock): void => {
    if (block.type !== 'text' || !block.body.trim()) return
    const neuerBlock: WsBlock = {
      id: `${block.id}-hoerfassung`,
      type: 'audio',
      title: `${block.title || 'Material'} – Hörfassung`,
      textType: 'Vorgelesener Text',
      transcript: plainText(block.body),
      speakers: [{ id: `${block.id}-sp0`, name: 'Sprecher', voiceId: '', voiceName: '' }],
      // Im Sachfach ist die Aufnahme Material: so oft abrufbar wie nötig (didactics/audioRules.ts)
      plays: 0,
      beforeListening: '',
      seconds: estimateSeconds(plainText(block.body))
    }
    update((d) => {
      const blocks = d.sheets.find((s) => s.id === sheet.id)?.blocks
      if (!blocks) return
      const i = blocks.findIndex((b) => b.id === block.id)
      blocks.splice(i + 1, 0, neuerBlock)
    })
    notifySuccess('Hörfassung angelegt. Im Reiter „Hörtexte" lässt sie sich vertonen.')
  }

  /*
   * Baustein an beliebiger Stelle einfügen und duplizieren (Paket 6, Wunsch der Lehrkraft) –
   * vorher ging beides nur am Blattende („Baustein hinzufügen“). Beides ist ein Verlaufsschritt,
   * Strg+Z nimmt es zurück.
   */
  const einfuegen = (nebenId: string, versatz: 0 | 1, typ: WsBlockType): void =>
    update((d) => {
      const blocks = d.sheets.find((s) => s.id === sheet.id)?.blocks
      if (!blocks) return
      const i = blocks.findIndex((b) => b.id === nebenId)
      blocks.splice(i < 0 ? blocks.length : i + versatz, 0, newBlock(typ, anredeFuerMeta(d.meta), d.meta))
    })
  const duplizieren = (id: string): void =>
    update((d) => {
      const blocks = d.sheets.find((s) => s.id === sheet.id)?.blocks
      const i = blocks?.findIndex((b) => b.id === id) ?? -1
      if (!blocks || i < 0) return
      blocks.splice(i + 1, 0, dupliziereBaustein(blocks[i]))
    })

  const replaceBlock = (blockId: string, fn: (current: WsBlock) => WsBlock): void =>
    updateBlock(sheet.id, blockId, (d) => {
      const next = fn(structuredClone(d))
      for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k]
      Object.assign(d, next)
    })

  // Diktat ohne Schülerteil: kein leerer Rahmen im Blatt, nur die Randmarke (bearbeitet auf der Vorleseseite)
  const wrapBlock = (block: WsBlock, placed: PlacedItem, content: React.ReactNode): React.ReactNode =>
    !key && diktatNurVorlesen(block) ? (
      content
    ) : (
      <BausteinRahmen
        block={block}
        placed={placed}
        busy={busy.has(block.id)}
        onUpdate={(fn, gruppe) => updateBlock(sheet.id, block.id, fn, gruppe)}
        onMove={(richtung) => moveBlock(block.id, richtung)}
        extras={
          <>
            {!key && block.warnings && block.warnings.length > 0 && (
              <WarningButton
                warnings={block.warnings}
                onDismiss={() => updateBlock(sheet.id, block.id, (d) => (d.warnings = []))}
                // Escape Room (23.12.2026): Befunde des Probelaufs behebt das Rätsel selbst – mit Kette und neuem Probelauf
                behebenLabel={block.type === 'escape' && block.rolle === 'raetsel' ? 'Mit diesen Befunden nachbessern' : undefined}
                // Paket 12: „Mit KI beheben" – ein kleiner Auftrag, Ergebnis als ein Rückgängig-Schritt, danach neue Prüfung
                onBeheben={(liste) =>
                  block.type === 'escape' && block.rolle === 'raetsel'
                    ? escapeRaetselAuftrag(ws, docId, sheet.id, block.id, profile, liste.map(ohnePraefix).join('\n'), 'berichtigen')
                    : hinweiseBeheben(
                        ws,
                        docId,
                        sheet.id,
                        liste.map((text) => ({ text, blockId: block.id }))
                      )
                }
                laeuft={busy.has(block.id) || busy.has(`beheben-${sheet.id}`)}
              />
            )}
            {!key && istLeer(block) && (
              <Tooltip label="Von der KI füllen lassen – passend zu dieser Stelle im Blatt" position="left" multiline w={260}>
                <ActionIcon
                  className="editor-ai-fill"
                  size="sm"
                  variant="filled"
                  color="grape"
                  loading={busy.has(block.id)}
                  aria-label="Baustein von der KI füllen lassen"
                  onClick={() => fillBlock(block)}
                >
                  <IconWand size={14} />
                </ActionIcon>
              </Tooltip>
            )}
            {/*
             * Zauberstab „Überarbeiten" und Kreis „Neu erzeugen" mit demselben Wunschfeld (30.09.2026),
             * darunter die weiteren KI-Aktionen in EINEM beschrifteten Menü (Paket 6).
             */}
            <KiMenue
              block={block}
              busy={busy.has(block.id) || busy.has(`beispiel-${block.id}`) || busy.has(`loesung-${block.id}`)}
              kontext={() => wunschKontextFuer(block, ws.meta, 'Arbeitsblatt')}
              onWunsch={(art, wunsch) => reviseBlock(block, wunsch, art)}
            >
              {/* Leveln (Großprogramm 0.4, F1): leichter, anspruchsvoller, Einfache/Leichte Sprache, GER-Stufe, DaZ-Worterklärungen */}
              <NurExperte>
                <LevelnMenue block={block} meta={ws.meta} onRevise={(instruction) => reviseBlock(block, instruction)} />
              </NurExperte>
              {/*
               * Gelöstes Beispiel (Punkt 0) – auf Knopfdruck von der KI. ÖSZ 2024 empfiehlt es für
               * jede Aufgabenstellung; ob es hier trägt, entscheidet die Lehrkraft an der fertigen
               * Aufgabe. Deshalb nachträglich und je Aufgabe; entfernen steht im „⋯“-Menü.
               */}
              {/* Bewertungsraster (Großprogramm 0.4, F2): als Tabelle hinter der Aufgabe, im Lösungsteil */}
              <NurExperte>
                {block.type === 'task' && (
                  <Menu.Item leftSection={<IconTable size={14} />} onClick={() => rasterAuftrag(ws, docId, block, profile)} data-raster-erstellen>
                    Bewertungsraster erstellen
                  </Menu.Item>
                )}
              </NurExperte>
              <NurExperte>
                {block.type === 'task' && !block.example && (
                  <Menu.Item leftSection={<IconCircleNumber0 size={14} />} onClick={() => addExample(block)}>
                    Beispiellösung in Aufgabe hinzufügen
                  </Menu.Item>
                )}
              </NurExperte>
              {/* Platzhalter einer Zeitleiste: die App zeichnet sie aus der Beschreibung (generation/zeitleiste.ts) */}
              {block.type === 'image' && !block.image && istZeitleiste(block) && (
                <Menu.Item leftSection={<IconTimeline size={14} />} onClick={() => zeitleisteZeichnen(block)}>
                  Als Zeitleiste zeichnen lassen
                </Menu.Item>
              )}
              {/*
               * Nur in der Lösungsansicht (26.09.2026): Dort fehlte im KI-Menü jeder Weg, eine
               * Lösung erzeugen zu lassen. Erwartungshorizont + Musterlösung in Schülerform.
               */}
              {block.type === 'task' && key && (
                <Menu.Item leftSection={<IconClipboardCheck size={14} />} onClick={() => addSolution(block)}>
                  Lösung im Erwartungshorizont generieren
                </Menu.Item>
              )}
              {/* Nach einer Handbearbeitung (26.11.2026): die Folgekette auf Knopfdruck nachziehen */}
              {folgeBausteine(sheet.blocks, block.id).length > 0 && (
                <Menu.Item
                  leftSection={<IconArrowsRightDown size={14} />}
                  onClick={() => folgeAnpassenAuftrag(ws, docId, block.id, profile)}
                  data-folge-anpassen
                >
                  Darauf aufbauende Bausteine anpassen ({folgeBausteine(sheet.blocks, block.id).length})
                </Menu.Item>
              )}
            </KiMenue>
            <NurExperte>
              <BlockSettings block={block} combined={combined} update={(fn, gruppe) => updateBlock(sheet.id, block.id, fn, gruppe)} />
            </NurExperte>
            {/* Neongrün-Reste in Bildern des Bausteins (14.12.2026) – nur sichtbar, wenn ein Bild Neongrün enthält */}
            <NeongruenKnopf block={block} ersetzen={(neu) => updateBlock(sheet.id, block.id, (d) => ersetzeBilder(d, neu))} />
            {block.type === 'image' && (
              <Tooltip label="Bild wählen" position="right">
                <ActionIcon size="sm" variant="default" aria-label="Bild wählen" onClick={() => setPicker(block.id)}>
                  <IconPhoto size={14} />
                </ActionIcon>
              </Tooltip>
            )}
          </>
        }
        menue={
          <>
            <Menu.Label>Baustein</Menu.Label>
            <Menu.Item leftSection={<IconCopy size={14} />} onClick={() => duplizieren(block.id)}>
              Duplizieren
            </Menu.Item>
            {werkzeuge.vorlagePunkt(block)}
            <NurExperte>
              {block.type !== 'illustration' && (
                <Menu.Item leftSection={<IconMoodSmile size={14} />} onClick={() => setIlluBlockId(block.id)}>
                  {block.illustration ? 'Maskottchen ändern …' : 'Maskottchen anheften …'}
                </Menu.Item>
              )}
            </NurExperte>
            <EinfuegenUntermenue
              titel="Darüber einfügen"
              onWaehlen={(typ) => einfuegen(block.id, 0, typ)}
              onVerben={verbenMoeglich(ws.meta) ? () => setVerbStelle({ nebenId: block.id, versatz: 0 }) : undefined}
              {...werkzeuge.menue(block.id, 0)}
            />
            <EinfuegenUntermenue
              titel="Darunter einfügen"
              onWaehlen={(typ) => einfuegen(block.id, 1, typ)}
              onVerben={verbenMoeglich(ws.meta) ? () => setVerbStelle({ nebenId: block.id, versatz: 1 }) : undefined}
              {...werkzeuge.menue(block.id, 1)}
            />
            {block.type === 'task' && block.example && (
              <Menu.Item leftSection={<IconNumber0Small size={16} />} onClick={() => updateBlock(sheet.id, block.id, (d) => delete (d as TaskBlock).example)}>
                Beispiellösung aus Aufgabe entfernen
              </Menu.Item>
            )}
            {/*
             * Hörfassung: nur bei Textbausteinen und nur, wo Hören NICHT selbst geprüft wird.
             * In den Sprachen wäre ein vorgelesener Lesetext widersinnig – dort ist der Text
             * der Prüfgegenstand.
             */}
            <NurExperte>
              {block.type === 'text' && !hoerenIstPruefgegenstand(ws.meta.subjectId) && (
                <Menu.Item leftSection={<IconHeadphones size={14} />} onClick={() => addReadAloud(block)}>
                  Hörfassung anlegen
                </Menu.Item>
              )}
            </NurExperte>
            <Menu.Divider />
            <Menu.Item
              color="red"
              leftSection={<IconTrash size={14} />}
              onClick={() =>
                update(
                  (d) => (d.sheets.find((s) => s.id === sheet.id)!.blocks = d.sheets.find((s) => s.id === sheet.id)!.blocks.filter((b) => b.id !== block.id))
                )
              }
            >
              Baustein löschen
            </Menu.Item>
          </>
        }
      >
        {!placed.continued && !key && <VersionSwitcher block={block} onSwitch={(i) => replaceBlock(block.id, (current) => switchVersion(current, i))} />}
        {content}
      </BausteinRahmen>
    )

  // picker = Baustein-ID oder „Baustein-ID::Einzelbild-ID“ (Bildreihe)
  const [pickerBlockId, pickerItemId] = picker ? picker.split('::') : []
  const imageBlock = pickerBlockId ? sheet.blocks.find((b) => b.id === pickerBlockId) : undefined
  const pickerItem = imageBlock?.type === 'image' && pickerItemId ? imageBlock.items?.find((it) => it.id === pickerItemId) : undefined
  // Bildfeld des freien Bausteins (14.12.2026): Beschreibung der KI als Suchwort
  const pickerFeld = imageBlock?.type === 'gestaltet' && pickerItemId ? imageBlock.felder.find((f) => f.id === pickerItemId) : undefined

  const illuBlock = illuBlockId ? sheet.blocks.find((b) => b.id === illuBlockId) : undefined
  return (
    <Box style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {measure}
      <IllustrationDialog
        opened={Boolean(illuBlock)}
        onClose={() => setIlluBlockId(null)}
        wert={illuBlock?.illustration}
        onChange={(neu) => illuBlock && updateBlock(sheet.id, illuBlock.id, (d) => (neu ? (d.illustration = neu) : delete d.illustration))}
      />
      {werkzeuge.dialoge}
      {verbenMoeglich(ws.meta) && (
        <VerbEinfuegenDialog
          opened={Boolean(verbStelle)}
          meta={ws.meta}
          onClose={() => setVerbStelle(null)}
          onEinfuegen={(neu) =>
            verbStelle &&
            update((d) => {
              const blocks = d.sheets.find((s) => s.id === sheet.id)?.blocks
              if (!blocks) return
              const i = blocks.findIndex((b) => b.id === verbStelle.nebenId)
              blocks.splice(i < 0 ? blocks.length : i + verbStelle.versatz, 0, ...neu)
            })
          }
        />
      )}
      <EditorLeiste
        zurueck={experte ? { label: 'Gliederung', onClick: () => setStep(1) } : { label: 'Thema & Lerngruppe', onClick: () => setStep(0) }}
        undo={{ canUndo: verlauf.past.length > 0, canRedo: verlauf.future.length > 0, onUndo: undo, onRedo: redo }}
        fassungen={
          ws.sheets.length > 1 && view !== 'board' && view !== 'verlauf' && view !== 'audio'
            ? { value: sheet.id, onChange: setActiveSheet, data: ws.sheets.map((s) => ({ value: s.id, label: s.label })), ariaLabel: 'Niveaustufe' }
            : null
        }
        ansichten={{
          value: view,
          onChange: (v) => setView(v as typeof view),
          data: [
            { value: 'student', label: 'Arbeitsblatt' },
            { value: 'key', label: 'Lösungen' },
            // Standardmodus: Tafelbild nur, wenn es eins gibt; Stundenverlauf nur im Expertenmodus (oder wenn er gerade offen ist)
            ...(voll || ws.board || view === 'board' ? [{ value: 'board', label: ws.board ? 'Tafelbild' : 'Tafelbild +' }] : []),
            // Stundenverlauf (Großprogramm 0.4, F4) – für die Lehrkraft, nie auf den Blättern
            ...(voll || view === 'verlauf' ? [{ value: 'verlauf', label: ws.stundenverlauf ? 'Verlauf' : 'Verlauf +' }] : []),
            ...(hasAudio ? [{ value: 'audio', label: 'Hörtexte' }] : [])
          ]
        }}
        optionen={
          /*
           * Blattoptionen gebündelt (Paket 6): Bis dahin standen Sternchen, Schulangaben,
           * Korrekturrand, Notizrand, Blocksatz, Deckblatt, KI-Test und Design einzeln in der
           * Leiste – rund zwanzig Elemente, die am Tablet seitlich weggewischt werden mussten.
           * Seit 27.09.2026 sind die Felder für alle Programme dieselben (BlattoptionenFelder).
           */
          <BlattoptionenFelder
            designs={designs}
            designId={ws.design.id}
            onDesign={(d) => update((w) => (w.design = structuredClone(d)))}
            nachDesign={
              <>
                {/* Quellenanhang (05.10.2026): letzte Seite „Quellen und Urheberrecht" im eduki-Stil */}
                <Checkbox
                  size="sm"
                  label="Quellenanhang"
                  description="Letzte Seite „Quellen und Urheberrecht“: Bilder, Texte, Medien, Schrift, KI-Hinweis, Nutzungshinweis"
                  checked={Boolean(ws.meta.quellenanhang)}
                  onChange={(e) => update((w) => (w.meta.quellenanhang = e.currentTarget.checked))}
                  data-quellenanhang
                />
                {/* Seitenzählung nur fürs Schülermaterial (16.12.2026): Hilfekarten und Quellen tragen ihren Namen */}
                <Checkbox
                  size="sm"
                  label="Seitenzahl nur fürs Material"
                  description="Hilfekarten, Bildnachweise und Quellenverzeichnis zählen nicht mit und tragen unten ihren Namen statt „Seite x / y“"
                  checked={ws.meta.seitenzahlNurMaterial !== false}
                  onChange={(e) => update((w) => (w.meta.seitenzahlNurMaterial = e.currentTarget.checked))}
                  data-seitenzahl-material
                />
                {ws.meta.differentiation.levels > 1 && (
                  <Checkbox
                    size="sm"
                    label="Sternchen zeigen"
                    description="Niveaustufe (★/★★/★★★) auf den Blättern anzeigen"
                    checked={ws.meta.showLevelMarks !== false}
                    onChange={(e) => update((w) => (w.meta.showLevelMarks = e.currentTarget.checked))}
                  />
                )}
              </>
            }
            kiVermerk={{ wert: ws.meta.kiVermerk, ki: ws.meta.ki, onChange: (v) => update((w) => (w.meta.kiVermerk = v)) }}
            schulangaben={{ checked: ws.meta.showSchool !== false, onChange: (an) => update((w) => (w.meta.showSchool = an)) }}
            nachSchule={voll ? <IllustrationenOption ws={ws} update={update} /> : undefined}
            korrekturrand={voll ? { checked: Boolean(ws.meta.correctionMargin), onChange: (an) => update((w) => (w.meta.correctionMargin = an)) } : undefined}
            notizrand={voll ? { checked: Boolean(ws.meta.notesMargin), onChange: (an) => update((w) => (w.meta.notesMargin = an)) } : undefined}
            wortzahlFremd={wortzahlSchalter(ws.meta, subjectById(ws.meta.subjectId).foreignLanguage, (an) => update((w) => (w.meta.wortzahlFremd = an)))}
            anmerkungen={
              voll && hatAnmerkungen(ws.sheets.flatMap((s) => s.blocks))
                ? { wert: anmerkungsArt(ws.meta), onChange: (art) => update((w) => (w.meta.anmerkungen = art)) }
                : undefined
            }
            blocksatz={voll ? { checked: ws.design.page.justifyText !== false, onChange: (an) => update((w) => (w.design.page.justifyText = an)) } : undefined}
            fach={ws.meta.subjectId}
            vorlagenfarbe={voll ? { checked: Boolean(ws.meta.vorlagenfarbe), onChange: (an) => update((w) => (w.meta.vorlagenfarbe = an)) } : undefined}
            ueberthema={
              voll
                ? { werte: ws.meta, bereich: bereich?.name ?? '', onChange: (patch) => update((w) => Object.assign(w.meta, patch), 'ueberthema') }
                : undefined
            }
            kopf={{
              stil: ws.meta.kopfStil,
              vorlage: geltenderKopfStil(ws.design),
              fachAus: Boolean(ws.meta.fachAus),
              klasseAus: Boolean(ws.meta.klasseAus),
              onChange: (patch) =>
                update((w) => {
                  if (patch.kopfStil !== undefined) {
                    if (patch.kopfStil) w.meta.kopfStil = patch.kopfStil
                    else delete w.meta.kopfStil
                  }
                  if (patch.fachAus !== undefined) {
                    if (patch.fachAus) w.meta.fachAus = true
                    else delete w.meta.fachAus
                  }
                  if (patch.klasseAus !== undefined) {
                    if (patch.klasseAus) w.meta.klasseAus = true
                    else delete w.meta.klasseAus
                  }
                })
            }}
            vorKiTest={
              voll && (
                <>
                  {/* Ganzes Blatt leveln (Großprogramm 0.4, F1): jeder Lesetext eine neue Fassung, Originalquellen bleiben */}
                  <BlattLeveln
                    bloecke={sheet.blocks}
                    meta={ws.meta}
                    onLeveln={(liste, instruction) => {
                      for (const b of liste) reviseBlock(b, instruction)
                      notifySuccess(`${liste.length} Text${liste.length === 1 ? '' : 'e'} werden umformuliert – jeweils als neue Fassung.`)
                    }}
                  />
                  <Checkbox
                    size="sm"
                    label="Deckblatt"
                    description="Ein Deckblatt als Seite 0 vor die Arbeitsblätter stellen – für Lehrkräfte, nicht für Lernende"
                    checked={Boolean(ws.meta.coverPage)}
                    onChange={(e) => {
                      const an = e.currentTarget.checked
                      update((w) => (w.meta.coverPage = an))
                      // Eingeschaltet: KI-Figur (und Themenbild) zeichnen, was noch fehlt (15.12.2026)
                      if (an) deckblattBilderAuto({ ...ws, meta: { ...ws.meta, coverPage: true } }, docId)
                    }}
                  />
                  {edukiFreigeschaltet() && (
                    <>
                      <Button size="xs" variant="light" onClick={() => setEdukiOffen(true)} data-eduki-knopf>
                        Für eduki vorbereiten …{ws.meta.eduki ? ' (eduki-Modus an)' : ''}
                      </Button>
                      <EdukiFenster
                        ws={ws}
                        offen={edukiOffen}
                        onClose={() => setEdukiOffen(false)}
                        update={(fn) => update(fn)}
                        zumBaustein={(id) =>
                          window.setTimeout(
                            () => document.querySelector(`[data-baustein="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                            200
                          )
                        }
                      />
                    </>
                  )}
                </>
              )
            }
            kiTest={
              voll
                ? {
                    an: Boolean(ws.meta.aiCanary),
                    woerter: ws.meta.aiCanaryWords,
                    vorschlagFuer: `${ws.meta.title}|${ws.meta.topic}`,
                    onEin: () => setCanaryOffen(true),
                    onAus: () => update((w) => (w.meta.aiCanary = false))
                  }
                : undefined
            }
          />
        }
        name={{ value: docName, placeholder: defaultWorksheetName(ws), onChange: setDocName }}
        gesichertAm={savedAt}
        dateiSpeichern={{
          tooltip: 'Als Datei speichern …',
          onClick: async () => {
            try {
              const path = await window.api.files.save(`${baseName}.arbeitsblatt`, WORKSHEET_FILTER, serializeWorksheet(ws), ablage())
              if (path) meldeAblage(path, 'Arbeitsblatt gespeichert.')
            } catch (e) {
              notifyError(e)
            }
          }
        }}
        ausgabe={{ onWord: () => setExportMode('docx'), onPdf: () => setExportMode('pdf'), onDrucken: () => setExportMode('print') }}
        rechts={
          /*
           * Hinweise der KI und der Prüfungen: als Symbol, nicht als Kasten.
           *
           * Wunsch der Lehrkraft (25.09.2026): „nach erstellung von material sind die
           * rot/orangenen kästen mit warnhinweisen für die nutzer inzwischen sehr lang. Mach es
           * aufrufbar über ein rotes Ausrufezeichen Symbol … Zeige die Warnhinweise nicht mehr
           * nach Erstellung der materialien, nur über das symbol."
           */
          <BlattHinweise
            note={ws.meta.teacherNote}
            warnings={pageWarnings.map((w) => w.message)}
            onBeheben={(liste) =>
              hinweiseBeheben(
                ws,
                docId,
                sheet.id,
                liste.map((text) => ({ text }))
              )
            }
            laeuft={busy.has(`beheben-${sheet.id}`)}
          />
        }
        extras={
          <>
            <RueckmeldungKnopf art="arbeitsblatt" docId={docId} />
            {/* Schüleransicht (26.10.2026): das Blatt wie bei den Lernenden, ohne Server */}
            <SchuelerVorschauKnopf ws={ws} layouts={layouts} logo={logo} schoolName={schoolName} sheetId={sheet.id} />
            <BlattFreigabeKnopf ws={ws} layouts={layouts} logo={logo} schoolName={schoolName} />
            {/* Lernvideo dazu (10.12.2026): Thema, Lernziel, Fach, Jahrgang und Lerngruppe des Blatts */}
            <LernvideoDazuKnopf
              vorgabe={() => ({
                fachId: ws.meta.subjectId,
                ...(ws.meta.grade ? { jahrgang: ws.meta.grade } : {}),
                ...(ws.meta.lerngruppe ? { lerngruppe: { id: ws.meta.lerngruppe.id, name: ws.meta.lerngruppe.name } } : {}),
                ...(ws.meta.topic?.trim() ? { thema: ws.meta.topic.trim() } : {}),
                ...(erstesLernziel(ws.meta.learningGoals) ? { lernziel: erstesLernziel(ws.meta.learningGoals) } : {}),
                von: { modul: 'arbeitsblatt', name: 'Arbeitsblatt' }
              })}
            />
            {/* Auf weniger Seiten (23.10.2026): App rechnet Schrift/Abstände/Bilder; ein Rückgängig-Schritt */}
            <WenigerSeitenKnopf
              ws={ws}
              layouts={layouts}
              logo={logo}
              schule={schoolName}
              uebernehmen={(v) =>
                update((w) => {
                  w.design = structuredClone(v.design)
                  if (v.bilder) w.sheets = bilderVerkleinern(w.sheets).doc
                })
              }
              kuerzungUebernehmen={(k) => update((w) => void (w.sheets = wendeKuerzungAn(w.sheets, k)))}
            />
            <LmsExport titel={ws.meta.title || ws.meta.topic} bericht={() => fragenAusBlatt(ws)} ziel={ablage()} />
          </>
        }
      />

      <ScrollArea style={{ flex: 1 }} className="editor-canvas">
        <Stack align="center" py="lg" gap="md">
          {view === 'board' && <BoardPanel ws={ws} profile={profile} />}
          {view === 'verlauf' && <StundenverlaufPanel ws={ws} profile={profile} />}
          {view === 'audio' && (
            <AudioPanel
              ws={ws}
              // Änderungswunsch am Skript (01.10.2026): derselbe Weg wie am Baustein im Blatt
              onWunsch={(audioId, art, wunsch) => hoertextWunschAuftrag(ws, docId, audioId, art, wunsch, profile)}
              wunschKontext={(b) => wunschKontextFuer(b, ws.meta, 'Arbeitsblatt')}
              wunschLaeuft={(audioId) => busy.has(audioId)}
            />
          )}
          {view === 'student' && ws.meta.coverPage && deckblatt && (
            <>
              {/* Werkzeuge ÜBER der Seite, nicht darauf – nichts davon gerät in den Druck (Paket 11) */}
              <DeckblattWerkzeuge
                ws={ws}
                vorschau={deckblatt}
                update={(fn) => update(fn)}
                onZeichnen={() => maskottchenZeichnen(ws, docId)}
                onThemenbild={() => themenbildZeichnen(ws, docId)}
                onSeitenwahl={() => setSeitenwahl({ tausch: null })}
              />
              <FitToWidth className="ws-editor-pages" doppelseite="breite">
                {/* Klick aufs Maskottchen: neu generieren, mit Änderungswunsch (16.12.2026) */}
                <MaskottchenKlick
                  aktiv={ZEICHENBARE_MASKOTTCHEN.includes(ws.meta.coverMascot ?? 'fuchs')}
                  bisher={ws.meta.coverGezeichnet?.szene}
                  onGenerieren={(wunsch) => maskottchenZeichnen(ws, docId, wunsch)}
                >
                  <CoverPage
                    ws={ws}
                    vorschau={deckblatt}
                    onChange={(fn, gruppe) => update(fn, gruppe)}
                    onAustauschen={(seite) => setSeitenwahl({ tausch: seite })}
                  />
                </MaskottchenKlick>
              </FitToWidth>
            </>
          )}
          {/* Operatoren in falscher Satzstellung („Zusammenfassen Sie …“), 01.10.2026 – auch in älteren Blättern */}
          {view === 'student' && !key && (
            <OperatorformHinweis
              befunde={operatorformBefunde(ws.sheets, anweisungenDeutsch(ws.meta))}
              onUmsetzen={() =>
                update((w) => {
                  for (const s of w.sheets) operatorformenUmsetzen(s.blocks)
                })
              }
            />
          )}
          {/* Ankreuzfragen zu Texten ohne Blindprobe (01.10.2026): auf Abruf prüfen und Lösbares neu fassen – je Blatt */}
          {view === 'student' && !key && (
            <McBlindHinweis
              listen={ws.sheets.map((s) => s.blocks)}
              ai={aiCall}
              uebernehmen={(ergebnisse) =>
                update((w) => {
                  const vorher = ergebnisse.flatMap((e) => e.vorher)
                  const nachher = ergebnisse.flatMap((e) => e.nachher)
                  for (const s of w.sheets) s.blocks = uebernimmBlindprobe(s.blocks, vorher, nachher)
                })
              }
            />
          )}
          {/* Lehrkraft-Bausteine fehlen in dieser Ansicht (18.12.2026) – Hinweis mit Sprung in den Lösungsteil */}
          {view === 'student' && sheet.blocks.some((b) => b.nurLoesung) && (
            <Text size="sm" c="dimmed" ta="center" data-lehrkraft-hinweis>
              {sheet.blocks.filter((b) => b.nurLoesung).length === 1
                ? '1 Baustein nur für die Lehrkraft steht im Lösungsteil.'
                : `${sheet.blocks.filter((b) => b.nurLoesung).length} Bausteine nur für die Lehrkraft stehen im Lösungsteil.`}{' '}
              <Button variant="subtle" size="compact-sm" onClick={() => setView('key')}>
                Zu den Lösungen
              </Button>
            </Text>
          )}
          {view === 'student' && abweichung && !seitenAus.includes(abweichungsSchluessel) && (
            <SeitenHinweis
              abweichung={abweichung}
              umsetzbar={seitenUmsetzbar}
              onUmsetzen={seitenUmsetzen}
              onAusblenden={() => setSeitenAus((a) => [...a, abweichungsSchluessel])}
            />
          )}
          {view !== 'board' && view !== 'verlauf' && view !== 'audio' && (
            <FitToWidth className={`ws-editor-pages ${key ? 'editor-sheet-key' : ''}`} widthPx={blattBreitePx(plans)}>
              {/* Diktat (30.11.2026): Vorlesetext und Hinweise wie im Druck vor dem Blatt – hier bearbeitbar */}
              {view === 'student' && !key && (
                <DiktatEditorSeiten
                  bloecke={diktateDerBlaetter([sheet])}
                  meta={ws.meta}
                  fontFamily={ws.design.page.fontFamily}
                  aendern={(id, fn) => updateBlock(sheet.id, id, (b) => fn(b as DiktatBlock))}
                  entfernen={(id) =>
                    update(
                      (d) => void (d.sheets.find((s) => s.id === sheet.id)!.blocks = d.sheets.find((s) => s.id === sheet.id)!.blocks.filter((b) => b.id !== id))
                    )
                  }
                />
              )}
              <SheetPages
                ws={ws}
                sheet={sheet}
                plans={plans}
                info={{
                  ...pageInfoFor(ws, sheet, logo, schoolName, key, citationStyle),
                  onTitle: (title) => update((w) => (w.meta.title = title.trim()), 'titel')
                }}
                context={contextFor(ws, sheet, key ? 'keyEdit' : 'edit', {
                  update: (id, fn) => updateBlock(sheet.id, id, fn),
                  // Textauswahl-Menü (01.10.2026): neue Aufgabe bzw. Wortspeicher hinter dem Material
                  einfuegenNach: (anker, neu) =>
                    update((d) => {
                      const blatt = d.sheets.find((s) => s.id === sheet.id)
                      const i = blatt?.blocks.findIndex((b) => b.id === anker) ?? -1
                      if (blatt) blatt.blocks.splice(i < 0 ? blatt.blocks.length : i + 1, 0, structuredClone(neu))
                    }),
                  actions: {
                    pickImage: (blockId, itemId) => setPicker(itemId ? `${blockId}::${itemId}` : blockId)
                  }
                })}
                wrapBlock={wrapBlock}
                seitenWerkzeug={
                  view === 'student' && !key ? seitenFormatWerkzeug(sheet, (id, fn) => updateBlock(sheet.id, id, fn), querBausteine(sheet.blocks)) : undefined
                }
              />
            </FitToWidth>
          )}
          {view === 'student' && (
            <Menu shadow="md" position="top">
              <Menu.Target>
                <Button variant="light" leftSection={<IconPlus size={16} />}>
                  Baustein hinzufügen
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {Object.entries(EINFUEGBARE_LABELS).map(([type, label]) => (
                  <Menu.Item
                    key={type}
                    onClick={() =>
                      update((d) => d.sheets.find((s) => s.id === sheet.id)!.blocks.push(newBlock(type as WsBlockType, anredeFuerMeta(d.meta), d.meta)))
                    }
                  >
                    {label}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          )}
          {view !== 'board' && view !== 'verlauf' && (
            <Text size="xs" c="dimmed" pb="lg">
              Texte anklicken zum Bearbeiten · Formatierung: **fett**, $Formel$ · In der Lösungsansicht richtige Antworten per Klick markieren
            </Text>
          )}
        </Stack>
      </ScrollArea>

      {imageBlock?.type === 'gestaltet' && pickerFeld && (
        <ImagePicker
          opened
          keywords={[pickerFeld.bild?.beschreibung ?? '', ws.meta.topic].filter(Boolean)}
          materialImages={ws.sources.filter((s) => s.kind === 'image' && s.pageImages[0]).map((s) => ({ name: s.fileName, dataUrl: s.pageImages[0] }))}
          onClose={() => setPicker(null)}
          onPick={(img) =>
            updateBlock(sheet.id, imageBlock.id, (d) => {
              const f = d.type === 'gestaltet' ? d.felder.find((x) => x.id === pickerItemId) : undefined
              if (f) f.bild = { beschreibung: f.bild?.beschreibung ?? '', dataUrl: img.dataUrl, ...(img.credit ? { credit: img.credit } : {}) }
            })
          }
        />
      )}
      {imageBlock?.type === 'image' && (
        <ImagePicker
          opened
          keywords={(pickerItem ? [pickerItem.search ?? '', pickerItem.description] : [imageBlock.search ?? '', imageBlock.description, ws.meta.topic]).filter(
            Boolean
          )}
          sourceSearch={imageBlock.original && !pickerItem ? imageBlock.search : undefined}
          materialImages={ws.sources.filter((s) => s.kind === 'image' && s.pageImages[0]).map((s) => ({ name: s.fileName, dataUrl: s.pageImages[0] }))}
          onClose={() => setPicker(null)}
          onPick={(img) =>
            updateBlock(sheet.id, imageBlock.id, (d) => {
              if (d.type !== 'image') return
              const item = pickerItemId ? d.items?.find((it) => it.id === pickerItemId) : undefined
              if (item) item.image = img
              else d.image = img
            })
          }
        />
      )}

      <CanaryDialog
        offen={canaryOffen}
        vorschlag={canaryWordFor(`${ws.meta.title}|${ws.meta.topic}`)}
        wert={ws.meta.aiCanaryWords ?? ''}
        onAbbruch={() => setCanaryOffen(false)}
        onFertig={(woerter) => {
          update((w) => {
            w.meta.aiCanary = true
            w.meta.aiCanaryWords = woerter
          })
          setCanaryOffen(false)
        }}
      />
      {deckblatt && (
        <DeckblattSeitenwahl
          ws={ws}
          vorschau={deckblatt}
          tausch={seitenwahl?.tausch ?? null}
          offen={seitenwahl !== null}
          onClose={() => setSeitenwahl(null)}
          update={(fn) => update(fn)}
        />
      )}
      <PrintPreview html={druck?.html ?? null} loesung={druck?.loesung} title={`Drucken – ${ws.meta.title || 'Arbeitsblatt'}`} onClose={() => setDruck(null)} />
      <ExportModal
        mode={exportMode}
        onClose={() => setExportMode(null)}
        run={async (sheetIds, keyMode, includeBoard, fillable) => {
          const deps = browserDocxDeps(logo, schoolName)
          const nurTafelbild = !sheetIds.length
          const suffix = nurTafelbild
            ? ' - Tafelbild'
            : ws.sheets.length > 1
            ? ` - ${ws.sheets
                .filter((s) => sheetIds.includes(s.id))
                .map((s) => '★'.repeat(s.stars ?? 1))
                .join(' ')}`
            : ''
          // Wohin das Tafelbild gehört, entscheidet `tafelbildZiel` – dieselbe Funktion beschriftet den Dialog
          const tafel = tafelbildZiel({
            tafelbild: includeBoard,
            blaetter: sheetIds.length,
            loesungen: keyMode,
            ausgabe: exportMode ?? 'pdf'
          })
          if (exportMode === 'print') {
            /*
             * Druckvorschau mit Seitenansicht. „Lösungen separat drucken" ist ein eigener
             * Druckauftrag (mit eigener Exemplarzahl) – vorher war diese Wahl beim Drucken
             * ungültig und es kamen gar keine Lösungen.
             */
            const loesung =
              keyMode === 'separate'
                ? {
                    html: buildWorksheetHtml(
                      ws,
                      layouts,
                      { sheetIds, includeKey: false, keyOnly: true, includeBoard: tafel.loesungsdatei, includeDiktat: true },
                      logo,
                      schoolName
                    ),
                    titel: 'Lösungen'
                  }
                : null
            setDruck({
              html: buildWorksheetHtml(
                ws,
                layouts,
                { sheetIds, includeKey: keyMode === 'append', includeBoard: tafel.hauptdokument, includeDiktat: true },
                logo,
                schoolName
              ),
              loesung
            })
            return
          }
          /*
           * Alle Dateien dieser Ausgabe in EINEM Zug: Blatt, ggf. Lösungen, ggf. Tafelbild und die
           * Hörtexte als MP3. Bei mehr als einer Datei wird einmal ein Ordner gewählt
           * (shared/export/ausgabe.tsx) – vorher kam für jede Datei ein eigener Speichern-Dialog.
           */
          const dateien: AusgabeDatei[] = []
          if (exportMode === 'pdf') {
            /*
             * Hörtexte wandern als Dateianlage ins PDF und bekommen dort einen Abspieler.
             * Die Anlage sehen Acrobat, Chrome, Edge, Firefox und Okular; der Abspieler
             * erscheint in Acrobat, Firefox, Foxit und Okular. Deshalb steht der Hinweis
             * auch im Seiteninhalt – siehe `main/services/export/audioInPdf.ts`.
             */
            const hoertexte = ws.sheets
              .flatMap((s) => s.blocks)
              .filter((b) => b.type === 'audio' && b.audio?.dataUrl)
              .map((b) => {
                const block = b as Extract<typeof b, { type: 'audio' }>
                const url = block.audio!.dataUrl!
                return {
                  id: block.id,
                  fileName: block.audio!.fileName || `${safeFileName(block.title || 'Hoertext')}.mp3`,
                  title: block.title || 'Hörtext',
                  base64: url.slice(url.indexOf(',') + 1)
                }
              })
            dateien.push({
              name: `${baseName}${suffix}${fillable ? ' - ausfuellbar' : ''}.pdf`,
              html: buildWorksheetHtml(
                ws,
                layouts,
                {
                  sheetIds,
                  includeKey: keyMode === 'append',
                  includeBoard: tafel.hauptdokument,
                  includeDiktat: true,
                  audioAttached: hoertexte.length > 0
                },
                logo,
                schoolName
              ),
              pdf: { fillable, audio: hoertexte }
            })
            // Das Lösungsblatt bleibt immer ein Abbild – dort ist nichts auszufüllen
            if (keyMode === 'separate')
              dateien.push({
                name: `${baseName}${suffix} - Lösungen.pdf`,
                html: buildWorksheetHtml(
                  ws,
                  layouts,
                  { sheetIds, includeKey: false, keyOnly: true, includeBoard: tafel.loesungsdatei, includeDiktat: true },
                  logo,
                  schoolName
                )
              })
            if (tafel.eigeneDatei)
              dateien.push({
                name: `${baseName} - Tafelbild.pdf`,
                html: buildWorksheetHtml(ws, layouts, { sheetIds: [], includeKey: false, includeBoard: true }, logo, schoolName)
              })
          } else {
            dateien.push({
              name: `${baseName}${suffix}.docx`,
              filter: WORD_FILTER,
              // Mit Deckblatt: seine Seite und die Vorschauen als Bilder in derselben Lage (Paket 11)
              daten: async () =>
                buildWorksheetDocx(
                  ws,
                  { sheetIds, includeKey: keyMode === 'append', includeBoard: tafel.hauptdokument, includeDiktat: true },
                  { ...deps, deckblatt: ws.meta.coverPage ? await deckblattBilder(ws, layouts, logo, schoolName, citationStyle) : undefined }
                ),
              // Seitenauswahl (01.10.2026, export/wordSeiten.ts): Word bekommt die Inhalte der gewählten Seiten
              seiten: wordSeitenQuelle(
                ws,
                layouts,
                { sheetIds, includeKey: keyMode === 'append', includeBoard: tafel.hauptdokument, includeDiktat: true },
                logo,
                schoolName,
                async (seiten) =>
                  buildWorksheetDocx(
                    ws,
                    { sheetIds, includeKey: keyMode === 'append', includeBoard: tafel.hauptdokument, includeDiktat: true, seiten },
                    {
                      ...deps,
                      deckblatt: ws.meta.coverPage && seiten.deckblatt ? await deckblattBilder(ws, layouts, logo, schoolName, citationStyle) : undefined
                    }
                  )
              )
            })
            if (keyMode === 'separate')
              dateien.push({
                name: `${baseName}${suffix} - Lösungen.docx`,
                filter: WORD_FILTER,
                daten: () =>
                  buildWorksheetDocx(ws, { sheetIds, includeKey: false, keyOnly: true, includeBoard: tafel.loesungsdatei, includeDiktat: true }, deps),
                seiten: wordSeitenQuelle(
                  ws,
                  layouts,
                  { sheetIds, includeKey: false, keyOnly: true, includeBoard: tafel.loesungsdatei, includeDiktat: true },
                  logo,
                  schoolName,
                  (seiten) =>
                    buildWorksheetDocx(ws, { sheetIds, includeKey: false, keyOnly: true, includeBoard: tafel.loesungsdatei, includeDiktat: true, seiten }, deps)
                )
              })
            if (tafel.eigeneDatei)
              dateien.push({
                name: `${baseName} - Tafelbild.docx`,
                filter: WORD_FILTER,
                daten: () => buildWorksheetDocx(ws, { sheetIds: [], includeKey: false, includeBoard: true }, deps),
                seiten: wordSeitenQuelle(ws, layouts, { sheetIds: [], includeKey: false, includeBoard: true }, logo, schoolName, (seiten) =>
                  buildWorksheetDocx(ws, { sheetIds: [], includeKey: false, includeBoard: true, seiten }, deps)
                )
              })
          }
          dateien.push(...audioDateien(ws, baseName))
          const hoertextImPdf = exportMode === 'pdf' && ws.sheets.some((s) => s.blocks.some((b) => b.type === 'audio' && b.audio?.dataUrl))
          await speichereAusgabe(
            dateien,
            exportMode === 'pdf'
              ? [fillable ? 'Ausfüllbares PDF gespeichert.' : 'PDF gespeichert.', hoertextImPdf ? 'Hörtexte sind im PDF enthalten.' : '']
                  .filter(Boolean)
                  .join(' ')
              : 'Word-Dokument gespeichert.',
            ablage()
          )
        }}
        sheets={ws.sheets.map((s) => ({ id: s.id, label: s.label }))}
        defaultKey={loesungsVorgabe('arbeitsblatt', ws.meta.answerKey)}
        hasBoard={Boolean(ws.board)}
        boardFirst={view === 'board'}
      />
    </Box>
  )
}
