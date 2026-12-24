/* eslint-disable @typescript-eslint/no-explicit-any */
import { istDiktatBlatt } from '../didactics/diktat'
import { diktatBlattErzeugen } from './diktatBlatt'
import { istEscapeBlatt } from '../didactics/escape'
import { istRollenspielBlatt } from '../didactics/rollenspiel'
import { rollenspielBlattErzeugen, rollenspielEnglischErzeugen } from './rollenspielBlatt'
import { escapeBlattErzeugen } from './escapeBlatt'
import { erzaehlungBlattErzeugen } from './erzaehlungBlatt'
import { istErzaehlungBlatt } from '../didactics/erzaehlung'
import { LUECKEN_PRUEFUNG_DE } from '@shared/luecken'
import { sehverstehenMitVideo } from '../didactics/sehtext'
import { wunschAuftrag, type WunschArt } from '../../../shared/kiWunsch'
import { setzeVersuchEin } from '../didactics/protokoll'
import type { StructuredRequest } from '@shared/types'
import { runLimited } from '../../../shared/async'
import { arr, bool, enumOf, int, obj, str } from '../../../shared/aiSchema'
import { FELD_ARTEN, gestaltetAus, istNummeriert, MAX_FELDER } from '../model/gestaltet'
import type { VorlagenProgramm } from '@shared/bausteinVorlagen'
import { plainText } from '../../../shared/richtext/parse'
import { createRng, newId, randomSeed } from '../../vokabeltest/model/random'
import {
  aufgabeOhneInhalt,
  checkIntegrity,
  checkListening,
  checkVideo,
  setzeVideoAdresse,
  toteVerweiseBereinigen,
  verschluesseleMaterialverweise
} from '../didactics/integrity'
import { markiereLoesungsbausteine } from '../didactics/loesungsteil'
import { lernzieleFormulieren } from './lernziele'
import { useThemen } from '../../../shared/themenbereiche'
import { pfadVon } from '@shared/themen'
import { checkDemand } from '../didactics/demand'
import { checkImages } from '../didactics/imageDesign'
import { checkAfbMix, checkOperators, checkStyle, checkText, DidacticWarning } from '../didactics/checks'
import { checkSheet } from '../didactics/sheetChecks'
import { anredeBefundeBaustein, anredeFuerMeta } from '../didactics/anrede'
import type { Anrede } from '../../../shared/anrede'
import { subjectById } from '../model/subjects'
import { COMBINED_RULES, DIFFERENTIATION_PRINCIPLES, STAR_LABELS, Stars } from '../didactics/differentiation'
import { fassungsLabel, istMittel, profilFuerStufe, stufeFuer, stufenRegeln, stufeText } from '../didactics/schwierigkeit'
import { lesbarkeitAngleichen } from './lesbarkeit'
import type { LearnerProfile } from '../didactics/profile'
import type {
  AudioBlock,
  ImageBlock,
  TableBlock,
  OriginalMaterialAblage,
  Outline,
  OutlineItem,
  SeitenFormat,
  Sheet,
  SourceMaterial,
  Worksheet,
  WorksheetMeta,
  WsBlock,
  WsBlockType
} from '../model/types'
import { BLOCK_LABELS } from '../model/factory'
import { vollstaendigeElemente } from '../../../shared/teilJson'
import { convertBlock, convertOutline } from './convert'
import { describeBlock, describeSheet } from './describe'
import { setzeMaterialEin } from './originalmaterial'
import { neuZuschneiden } from './zuschnitt'
import { istUebungsklausur } from './abiturPrompt'
import { bilingualAktiv, glossarZweck } from '../didactics/bilingual'
import {
  embeddableImages,
  materialImages,
  materialText,
  originalMaterialVorgabe,
  originalSourceRules,
  phraseSheetModus,
  systemPrompt,
  taskContext
} from './prompts'
import { FLAT_BLOCK, OUTLINE_SCHEMA, REVIEW_SCHEMA, WORKSHEET_SCHEMA } from './schemas'
import { tabellenZumAusfuellen } from './antworttabellen'
import { antwortRaumAnwenden, antwortRaumUebersicht, schreibRegelFuerMeta, schreibraumRichtwerte, type AntwortRaumVorschlag } from '../didactics/schreibraum'
import { seitenPlanAus, seitenPlanRegeln } from '../didactics/seiten'
import { linkListeningTasks, scriptForSheet, skriptAusBaustein, wantsListening, writeListeningScripts } from './listening'
// Useful vocabulary zu Hörtexten/Videos (02.10.2026)
import { mitHoerVokabular } from './hoerVokabular'
import type { ListeningScript } from './listening'
import { listeningCount } from '../didactics/listeningFormats'
import { expandObserverGroups } from '../render/observerGroups'
import { linkVideoTasks, sortViewingTasks } from './video'
// Unregelmäßige Verben (30.09.2026): die App hängt die Aufgaben aus der Verbliste an
import { mitVerbAufgabe } from './verbAufgabe'

import { blindprobeAktiv, blindprobeBloecke } from '../../../shared/verstehen/blindprobe'
import { zeigtLoesungImFeld } from '../model/loesungAnzeige'
import { aufBaustein } from '../../hoertexte/vorlage'
import { filmAbgleich, szenenBereit } from './filmSzenen'

export type AiCall = <T>(req: StructuredRequest) => Promise<T>
export type Progress = (message: string, done: number, total: number) => void

// ---------- Gliederung ----------

export async function generateOutline(
  meta: WorksheetMeta,
  profile: LearnerProfile,
  sources: SourceMaterial[],
  ai: AiCall,
  /** Bereits beschaffter Originaltext – die Aufgaben werden dann zu ihm geplant */
  material?: OriginalMaterialAblage | null
): Promise<Outline> {
  const images = embeddableImages(sources)
  const levels = meta.differentiation.levels
  const data = await ai<any>({
    system: systemPrompt(meta, profile),
    user: [
      'Plane die Gliederung eines Arbeitsblatts (noch ohne ausformulierte Inhalte).',
      taskContext(meta, profile),
      themenbereichVorgabe(meta.subjectId),
      originalSourceRules(meta, levels > 1 && meta.differentiation.mode === 'separate' ? (Math.min(3, levels) as Stars) : null, material),
      originalMaterialVorgabe(material),
      levels > 1 && meta.differentiation.mode === 'combined'
        ? `Differenzierung auf einem Blatt mit ${levels} Niveaustufen: markiere Zusatzaufgaben mit stars 2 bzw. 3, Pflichtaufgaben mit 0. ${COMBINED_RULES.join(
            ' '
          )}`
        : levels > 1
        ? `Es werden später ${levels} getrennte Niveaufassungen ausformuliert; plane die gemeinsame Grundstruktur (stars = 0).`
        : '',
      /*
       * Der Bauplan des Blattes. Was hier nicht steht, entsteht spaeter nicht: Beim
       * Ausformulieren gilt „Erzeuge KEINEN Baustein, der nicht in der Gliederung steht".
       *
       * Deshalb muessen die Ausnahmen HIER stehen und nicht nur in den allgemeinen Regeln.
       * Eine Uebungsklausur endet nicht mit einer Selbsteinschaetzung (in der Pruefung wird
       * bewertet, nicht angeleitet), und ein verlangtes Hilfsblatt gehoert ans Ende.
       */
      [
        'Gib für jede Aufgabe Anforderungsbereich (afb), Operator und Sozialform an und halte die Soll-Verteilung der Anforderungsbereiche ein.',
        'Beginne mit den Lernzielen und stelle Material (Texte, Kästen, Bilder) vor die zugehörigen Aufgaben. Jede Aufgabe steht direkt hinter dem Material, auf das sie sich bezieht (dieselbe Seite bzw. Doppelseite); eine Aufgabe, die nur ein frühes Material braucht, steht direkt hinter diesem – ans Ende gehören nur Aufgaben, die mehrere Materialien zusammenführen.',
        istUebungsklausur(meta) ? 'Dies ist eine Übungsklausur: KEINE Selbsteinschätzung.' : 'Ende mit einer Selbsteinschätzung.',
        phraseSheetModus(meta) !== 'aus'
          ? 'Die Lehrkraft hat ein Hilfsblatt mit nützlichen Ausdrücken verlangt: Setze dafür einen Gliederungspunkt vom Typ „phrases" ans ENDE.'
          : ''
      ]
        .filter(Boolean)
        .join(' '),
      images.length ? `Übernehmbare Bilder aus dem Material: ${images.map((i) => `Index ${i.index}: ${i.fileName}`).join('; ')}.` : '',
      materialText(sources)
    ]
      .filter(Boolean)
      .join('\n\n'),
    images: materialImages(sources),
    schemaName: 'worksheet_outline',
    schema: OUTLINE_SCHEMA
  })
  const outline = mitHilfsblatt(convertOutline(data), meta)
  // Lernziele in einer eigenen Anfrage aus der fertigen Gliederung (generation/lernziele.ts) – sonst Blatt für Blatt dieselben Formeln
  return { ...outline, learningGoals: await lernzieleFormulieren(meta, outline, ai) }
}

/**
 * Die vorhandenen Themenbereiche des Fachs für die Gliederung (27.09.2026): Die KI nennt in
 * „ueberthema" den Wortlaut des passenden Bereichs – so landet ein neues Blatt sicher in seinem
 * Ordner, statt dass die Wortähnlichkeit raten muss („Die Julikrise 1914" ↔ „Ursachen des
 * Ersten Weltkriegs"). Ohne Bereiche nennt sie die Unterrichtseinheit frei; daraus entsteht der Bereich.
 */
export function themenbereichVorgabe(fachId: string): string {
  const d = useThemen.getState().daten
  const namen = d.bereiche
    .filter((b) => b.fachId === fachId)
    .map((b) =>
      pfadVon(d, b.id)
        .map((x) => x.name)
        .join(' › ')
    )
  if (!namen.length) return 'ÜBERTHEMA: Nenne in „ueberthema" die Unterrichtseinheit (2–5 Wörter, lehrplannah), unter der dieses Blatt steht.'
  return `VORHANDENE THEMENBEREICHE DES FACHS: ${namen.join(
    '; '
  )}. Nenne in „ueberthema" GENAU den Wortlaut des Bereichs (bei Unterbereichen nur den letzten Teil), zu dem dieses Blatt gehört; passt keiner, die Unterrichtseinheit (2–5 Wörter, lehrplannah).`
}

/**
 * Ergänzt den Gliederungspunkt für das Hilfsblatt, wenn die Lehrkraft es verlangt hat.
 *
 * Gemeldet am 25.09.2026: In einer Übungsklausur (Englisch, Jg. 13, Sprachmittlung) fehlten
 * die sprachlichen Hilfsmittel, obwohl sie in Schritt 1 ausgewählt waren.
 *
 * Die Ursache ist eine Regel gegen eine andere: Beim Ausformulieren gilt „Erzeuge KEINEN
 * Baustein, der nicht in der Gliederung steht" – und sie schlägt die allgemeine Pflichtregel
 * aus dem System-Prompt. Fehlt der Punkt in der Gliederung, kann das Hilfsblatt danach nicht
 * mehr entstehen; die Lehrkraft sieht nur, dass ihre Auswahl wirkungslos blieb.
 *
 * Eine ausgewählte Option darf nicht davon abhängen, ob ein Sprachmodell sie eingeplant hat.
 */
export function mitHilfsblatt(outline: Outline, meta: WorksheetMeta): Outline {
  if (phraseSheetModus(meta) === 'aus') return outline
  if (outline.items.some((i) => i.type === 'phrases')) return outline
  const punkt: OutlineItem = {
    id: newId(),
    type: 'phrases',
    purpose: bilingualAktiv(meta)
      ? glossarZweck(meta)
      : `Hilfsblatt „nützliche Ausdrücke": Wendungen und Wortschatz auf ${meta.subjectLabel} für die Aufgaben dieses Blattes, nach Sprachhandlung geordnet.`,
    operator: '',
    socialForm: 'EA',
    answerKind: 'none'
  }
  // Ans Ende, aber vor eine Selbsteinschätzung: Die bleibt der Abschluss des Blattes
  const letzte = outline.items.length - (outline.items[outline.items.length - 1]?.type === 'selfCheck' ? 1 : 0)
  return { ...outline, items: [...outline.items.slice(0, letzte), punkt, ...outline.items.slice(letzte)] }
}

// ---------- Ausformulieren ----------

/**
 * Gliederungspunkte, die wirklich ausformuliert werden.
 *
 * Ein frisch hinzugefügter Baustein ist zunächst leer – er sagt nicht, was er enthalten soll.
 * Die KI machte daraus irgendetwas, das zum Thema passte, und es entstand ein Baustein, den
 * niemand bestellt hatte. Leere Punkte werden deshalb übersprungen; die übrigen werden
 * lückenlos neu gezählt, damit „outlineIndex" wieder stimmt.
 */
export const filledOutlineItems = (outline: Outline): Outline['items'] => outline.items.filter((it) => it.purpose.trim())

function outlineText(outline: Outline): string {
  return [
    `Titel: ${outline.title}`,
    `Lernziele: ${outline.learningGoals.join('; ')}`,
    'Gliederung:',
    ...filledOutlineItems(outline).map(
      (it, i) =>
        `${i}. ${it.type}${it.stars ? ` ★${it.stars}` : ''}${
          it.type === 'task' ? ` [AFB ${it.afb ?? '?'}, ${it.operator}, ${it.socialForm}, Antwortform ${it.answerKind}]` : ''
        }: ${it.purpose}`
    )
  ].join('\n')
}

/*
 * Schwierigkeit der Fassung (didactics/schwierigkeit.ts): Ein Blatt mit einem Niveau bekommt die
 * gewählte Stufe, bei getrennten Fassungen hat jedes ★ seine eigene. „mittel/mittel" ist der
 * Jahrgang selbst – dann steht hier nichts Zusätzliches, das Profil regelt es.
 */
export function levelInstruction(meta: WorksheetMeta, level: Stars | null, profile?: LearnerProfile): string {
  if (meta.differentiation.levels > 1 && meta.differentiation.mode === 'combined') return [...DIFFERENTIATION_PRINCIPLES, ...COMBINED_RULES].join('\n')
  const stufe = stufeFuer(meta, level)
  if (!level) return istMittel(stufe) ? '' : [`Schwierigkeit dieses Blattes: ${stufeText(stufe)}.`, ...stufenRegeln(stufe, profile)].join('\n')
  if (meta.differentiation.levels <= 1) return ''
  return [`Diese Fassung ist ${STAR_LABELS[level]} (${stufeText(stufe)}).`, ...DIFFERENTIATION_PRINCIPLES, ...stufenRegeln(stufe, profile)].join('\n')
}

export async function generateSheet(
  ws: Pick<Worksheet, 'meta' | 'outline' | 'sources'> & Partial<Pick<Worksheet, 'originalMaterial'>>,
  profile: LearnerProfile,
  level: Stars | null,
  ai: AiCall,
  /** Bereits geschriebene Hörtexte; die Aufgaben werden dann zu ihnen gebaut */
  script?: ListeningScript | ListeningScript[] | null,
  /**
   * Live-Vorschau (02.10.2026): das Blatt aus den bisher VOLLSTÄNDIG gelieferten Bausteinen und
   * die Gliederungspunkte, zu denen schon einer da ist (nur Anbieter mit Antwortstrom).
   */
  teil?: (sheet: Sheet, geliefert: Set<number>) => void
): Promise<Sheet> {
  const { meta, sources } = ws
  const outline = ws.outline!
  const images = embeddableImages(sources)
  // Anforderungsbereiche, Sprachgrenzen und Hilfen der gewählten Stufe
  profile = profilFuerStufe(profile, stufeFuer(meta, level))
  let bisher = 0
  const onTeilText = teil
    ? (text: string): void => {
        const roh = vollstaendigeElemente(text, 'blocks')
        if (roh.length <= bisher) return
        bisher = roh.length
        try {
          const geliefert = new Set<number>(
            roh.map((b: unknown) => Number((b as { outlineIndex?: unknown }).outlineIndex)).filter((n: number) => Number.isInteger(n) && n >= 0)
          )
          teil(buildSheet({ blocks: roh }, level, images, anredeFuerMeta(meta)), geliefert)
        } catch {
          // Ein Zwischenstand, der sich nicht bauen lässt, wird übersprungen – das fertige Blatt kommt ohnehin
        }
      }
    : undefined
  const data = await ai<any>({
    system: systemPrompt(meta, profile),
    user: [
      'Formuliere das komplette Arbeitsblatt nach der Gliederung aus. Erzeuge für jeden Gliederungspunkt genau einen Baustein in derselben Reihenfolge (outlineIndex). Zusätzliche Hilfen (scaffold) sind erlaubt (outlineIndex -1), wenn das Profil oder die Niveaustufe sie verlangt.',
      /*
       * Die Gliederung schlägt die allgemeinen Regeln.
       *
       * Unter den Profilregeln steht „Selbsteinschätzung am Ende" – die gilt für die PLANUNG.
       * Hatte die Lehrkraft sie danach aus der Gliederung entfernt, erschien sie trotzdem auf
       * dem Blatt: Zwei Anweisungen widersprachen sich, und die allgemeinere gewann.
       */
      `Die Gliederung ist verbindlich. Erzeuge KEINEN Baustein, der nicht darin steht – ausgenommen sind allein zusätzliche Hilfen (scaffold).${
        outline.items.some((i) => i.type === 'selfCheck') ? '' : ' Die Gliederung enthält KEINE Selbsteinschätzung; setze also auch keine ans Ende.'
      }`,
      taskContext(meta, profile),
      outlineText(outline),
      levelInstruction(meta, level, profile),
      originalSourceRules(meta, level, ws.originalMaterial),
      originalMaterialVorgabe(ws.originalMaterial),
      scriptForSheet(script ?? null),
      seitenPlanRegeln(meta),
      images.length ? `Übernehmbare Bilder (sourceImageIndex): ${images.map((i) => `${i.index}: ${i.fileName}`).join('; ')}.` : '',
      'Für alle nicht benötigten Felder leere Werte verwenden (leerer Text, leere Liste, 0 bzw. -1).',
      materialText(sources)
    ]
      .filter(Boolean)
      .join('\n\n'),
    images: materialImages(sources),
    schemaName: 'worksheet',
    schema: WORKSHEET_SCHEMA,
    ...(onTeilText ? { onTeilText } : {})
  })
  const sheet = buildSheet(data, level, images, anredeFuerMeta(meta))
  // Die Fassung heißt nach ihrer gewählten Stufe („★ grundlegend", „★★ anspruchsvoll") – so steht es im Blattwechsler und beim Export
  return level ? { ...sheet, label: fassungsLabel(level, stufeFuer(meta, level)) } : sheet
}

/**
 * Arbeitsblätter tragen keine Punkte (Schema: „Immer 0"). Seit `convertBlock` die Punkte der
 * KI übernimmt – LZK und Klassenarbeit brauchen sie –, wird das hier ausdrücklich
 * durchgesetzt: Schickt die KI doch welche, stünden sie sonst im Erwartungshorizont.
 */
export function ohnePunkte<T extends WsBlock | null>(block: T, punkte = 0): T {
  return block && block.type === 'task' ? ({ ...block, points: punkte } as T) : block
}

function buildSheet(data: any, level: Stars | null, images: ReturnType<typeof embeddableImages>, anrede: Anrede = 'du'): Sheet {
  const rng = createRng(randomSeed())
  const roh: (WsBlock | null)[] = (Array.isArray(data?.blocks) ? data.blocks : []).map((b: any) => ohnePunkte(convertBlock(b, rng, images, anrede)))
  // Erwartungshorizont & Co. als Baustein: nur im Lösungsteil (didactics/loesungsteil.ts)
  const blocks = markiereLoesungsbausteine(sortViewingTasks(roh.filter((b: WsBlock | null): b is WsBlock => Boolean(b))))
  // Hier, weil JEDER Weg durch buildSheet läuft – auch der Sparmodus, der die Prüfrunde
  // überspringt. Ohne die Zuordnung liefe die Lösungsprüfung gegen alle Skripte zugleich.
  linkListeningTasks(blocks)
  linkVideoTasks(blocks)
  // Angabe zur Seitenzahl: Die KI nennt Bausteine nach ihrer Stelle in ihrer Antwort – hier in Kennungen übersetzt
  const seitenPlan = seitenPlanAus(
    data?.seiten,
    roh.map((b) => b?.id)
  )
  return { id: newId(), stars: level ?? undefined, label: level ? STAR_LABELS[level] : 'Arbeitsblatt', blocks, ...(seitenPlan ? { seitenPlan } : {}) }
}

/** Nur für Tests: dasselbe Bauen eines Blattes aus einer KI-Antwort. */
export const buildSheetForTest = (data: unknown): Sheet => buildSheet(data, null, [])

// ---------- Prüfung ----------

/** Lokale didaktische Prüfungen (ohne KI). Hinweise werden an die Bausteine gehängt. */
export function localChecks(sheet: Sheet, profile: LearnerProfile, meta?: WorksheetMeta): DidacticWarning[] {
  const sheetWarnings: DidacticWarning[] = []
  let taskNo = 0
  for (const b of sheet.blocks) {
    const warnings: DidacticWarning[] = []
    if (b.type === 'text') warnings.push(...checkText(plainText(b.body), profile, 'Text'), ...checkStyle(plainText(b.body), 'Text'))
    if (b.type === 'infoBox') warnings.push(...checkText(plainText(b.body), profile, 'Kasten'))
    if (b.type === 'task') {
      taskNo++
      const instructions = [b.instruction, ...b.parts.map((p) => p.instruction)].join(' ')
      warnings.push(...checkOperators(instructions, profile, `Aufgabe ${taskNo}`))
      if (!b.solution.trim() && !zeigtLoesungImFeld(b.answer) && !b.parts.some((p) => p.solution.trim() || zeigtLoesungImFeld(p.answer)))
        warnings.push({ kind: 'scaffold', message: `Aufgabe ${taskNo}: Lösung fehlt.` })
    }
    // Nur die EIGENEN Hinweise ersetzen: Befunde der Vollständigkeitsprüfung und der
    // KI-Prüfung bleiben stehen, sonst gingen sie beim nächsten Lauf verloren.
    const other = (b.warnings ?? []).filter((w) => !w.startsWith('[Prüfung]'))
    b.warnings = [...other, ...warnings.map((w) => `[Prüfung] ${w.message}`)]
  }
  const tasks = sheet.blocks.filter((b) => b.type === 'task')
  sheetWarnings.push(
    ...checkAfbMix(
      tasks.map((t) => (t.type === 'task' ? t.afb : undefined)),
      profile.afbMix
    )
  )
  if (sheet.stars === 1 && !sheet.blocks.some((b) => b.type === 'scaffold')) {
    sheetWarnings.push({ kind: 'scaffold', message: 'Niveau ★ enthält keine Hilfen (Wortspeicher, Satzanfänge oder Hilfekarten).' })
  }
  if (meta) sheetWarnings.push(...checkSheet(sheet, meta, subjectById(meta.subjectId).foreignLanguage, profile))
  return sheetWarnings
}

/**
 * Bessert ein Blatt nach den Vollständigkeitsprüfungen nach.
 *
 * Schwere Befunde (z. B. Verweis auf ein Material, das es nicht gibt) werden einmal an die
 * KI zurückgegeben; gelingt die Korrektur nicht, bleibt der Befund als Hinweis stehen.
 * Jede Änderung wird protokolliert, damit die Lehrkraft sie nachvollziehen kann.
 */
/**
 * Filmabgleich (24.12.2026, abgestimmt; filmSzenen.ts): Eine getrennte KI-Anfrage prüft jede Aussage über den Film gegen
 * die bestätigte Szenenliste. Bausteine mit Befund werden einmal nachgebessert und noch einmal geprüft; was dann noch
 * offen ist, steht als „[Filmabgleich]" am Baustein.
 */
export async function mitFilmAbgleich(
  ws: Pick<Worksheet, 'meta'>,
  sheet: Sheet,
  profile: LearnerProfile,
  ai: AiCall,
  step: (message: string) => void = () => undefined,
  label = 'Arbeitsblatt'
): Promise<Sheet> {
  if (!szenenBereit(ws.meta.video)) return sheet
  step(`${label}: Abgleich mit der Szenenliste …`)
  const befunde = await filmAbgleich(sheet, ws.meta, ai).catch(() => [])
  if (!befunde.length) return sheet
  const jeBlock = new Map<string, string[]>()
  for (const b of befunde) jeBlock.set(b.blockId, [...(jeBlock.get(b.blockId) ?? []), b.text])
  step(`${label}: ${jeBlock.size} Baustein(e) passen nicht zur Szenenliste – werden nachgebessert …`)
  const blocks = [...sheet.blocks]
  await runLimited(
    [...jeBlock.entries()].map(([blockId, msgs]) => async () => {
      const i = blocks.findIndex((b) => b.id === blockId)
      if (i < 0) return
      try {
        blocks[i] = await regenerateBlock(
          { ...ws, sheets: [sheet] } as Worksheet,
          sheet,
          blockId,
          profile,
          ai,
          `Abgleich mit der bestätigten Szenenliste des Films: ${msgs.join(' · ')}. Stütze dich ausschließlich auf die Szenenliste.`,
          '',
          'ueberarbeiten',
          false
        )
      } catch {
        /* bleibt; Hinweis folgt unten */
      }
    }),
    3
  )
  let next = { ...sheet, blocks }
  const neu = new Set(jeBlock.keys())
  const rest = await filmAbgleich(next, ws.meta, ai, neu).catch(() => [])
  if (rest.length)
    next = {
      ...next,
      blocks: next.blocks.map((b) => {
        const m = rest.filter((r) => r.blockId === b.id).map((r) => `[Filmabgleich] ${r.text}`)
        return m.length ? { ...b, warnings: [...(b.warnings ?? []).filter((w) => !w.startsWith('[Filmabgleich]')), ...m] } : b
      })
    }
  return next
}

export async function repairSheet(
  ws: Pick<Worksheet, 'meta'>,
  sheet: Sheet,
  profile: LearnerProfile,
  ai: AiCall,
  step: (message: string) => void = () => undefined,
  label = 'Arbeitsblatt'
): Promise<Sheet> {
  // Tote Kennungen außerhalb von Aufgaben (Lernziele, Merkkästen, Materialtexte) ohne KI – ein neu erzeugtes Material
  // könnte den Inhalt ändern, auf den die Aufgaben bauen (02.12.2026). Aufgaben bessert zuerst die KI nach.
  sheet = mitBereinigtenVerweisen(sheet, (b) => b.type !== 'task')
  // Hörverstehen wird mitgeprüft: Aufgaben ohne Hörtext und Lösungen, die im Skript fehlen
  const findings = [...checkIntegrity(sheet), ...checkListening(sheet), ...checkVideo(sheet, ws.meta), ...checkDemand(sheet), ...checkImages(sheet, ws.meta)]
  if (!findings.length) return sheet
  const severe = findings.filter((f) => f.severity === 'hoch')
  step(`${label}: ${severe.length ? `${severe.length} Baustein(e) werden nachgebessert …` : 'Hinweise werden vermerkt …'}`)

  const blocks = [...sheet.blocks]
  const repaired: string[] = []
  const byBlock = new Map<string, string[]>()
  for (const f of severe) byBlock.set(f.blockId, [...(byBlock.get(f.blockId) ?? []), f.message])
  await runLimited(
    [...byBlock.entries()].map(([blockId, msgs]) => async () => {
      const index = blocks.findIndex((b) => b.id === blockId)
      if (index < 0) return
      try {
        blocks[index] = await regenerateBlock({ ...ws, sheets: [sheet] } as Worksheet, sheet, blockId, profile, ai, msgs.join(' '), '', 'ueberarbeiten', false)
        repaired.push(msgs.join(' '))
      } catch {
        // Eigenes Präfix: `localChecks` räumt seine eigenen `[Prüfung]`-Hinweise vor jedem
        // Lauf weg. Trügen die Befunde der Vollständigkeitsprüfung dasselbe Präfix, würden
        // sie dabei stillschweigend mitgelöscht – und die Lehrkraft sähe sie nie.
        blocks[index] = { ...blocks[index], warnings: [...(blocks[index].warnings ?? []), ...msgs.map((m) => `[Vollständigkeit] ${m}`)] }
      }
    }),
    3
  )
  // Mittlere Befunde bleiben als Hinweis am Baustein
  for (const f of findings.filter((x) => x.severity !== 'hoch')) {
    const b = blocks.find((x) => x.id === f.blockId)
    if (b) b.warnings = [...(b.warnings ?? []), `[Vollständigkeit] ${f.message}`]
  }
  let next = { ...sheet, blocks }
  /*
   * Nachgebessertes noch einmal prüfen (28.11.2026, Befund „He, she, it: add -s!", Aufgabe 4 ★★: „Correct the four
   * notes in M{planner}" – ein Material „planner" gab es nicht). Ein neu erzeugter Baustein kann selbst neue schwere
   * Befunde mitbringen (erfundener Materialverweis, fehlende Items); bis dahin wurde er nicht mehr geprüft. Jetzt: die
   * nachgebesserten Bausteine erneut prüfen, einmal nachbessern; was dann noch offen ist, steht sichtbar am Baustein.
   */
  const nachgebessert = new Set(byBlock.keys())
  if (nachgebessert.size) {
    const offen = new Map<string, string[]>()
    for (const f of checkIntegrity(next).filter((x) => x.severity === 'hoch' && nachgebessert.has(x.blockId)))
      offen.set(f.blockId, [...(offen.get(f.blockId) ?? []), f.message])
    if (offen.size) {
      const blocks2 = [...next.blocks]
      await runLimited(
        [...offen.entries()].map(([blockId, msgs]) => async () => {
          const index = blocks2.findIndex((b) => b.id === blockId)
          if (index < 0) return
          try {
            blocks2[index] = await regenerateBlock(
              { ...ws, sheets: [next] } as Worksheet,
              next,
              blockId,
              profile,
              ai,
              `PFLICHT: ${msgs.join(' ')}`,
              '',
              'ueberarbeiten',
              false
            )
          } catch {
            /* bleibt, wie es ist – der Befund wird unten vermerkt */
          }
        }),
        3
      )
      next = { ...next, blocks: blocks2 }
      for (const f of checkIntegrity(next).filter((x) => x.severity === 'hoch' && offen.has(x.blockId))) {
        const b = next.blocks.find((x) => x.id === f.blockId)
        if (b) b.warnings = [...(b.warnings ?? []), `[Vollständigkeit] ${f.message}`]
      }
    }
  }
  if (repaired.length && next.blocks[0]) {
    next.blocks[0].warnings = [...(next.blocks[0].warnings ?? []), `[Nachgebessert] ${repaired.join(' | ')}`]
  }
  // Was die KI nicht beheben konnte: Verweis ohne KI auflösen oder entfernen – auf dem Blatt steht nie „M{…}"
  return mitBereinigtenVerweisen(next)
}

/**
 * Tote Materialkennungen ohne KI bereinigen (didactics/integrity.ts, `toteVerweiseBereinigen`) und das für die Lehrkraft
 * am ersten Baustein vermerken. Läuft am Ende jeder Blatterzeugung und jeder Nachbesserung.
 */
export function mitBereinigtenVerweisen(sheet: Sheet, nur?: (b: WsBlock) => boolean): Sheet {
  const { sheet: next, bereinigt } = toteVerweiseBereinigen(sheet, sheet.blocks, nur)
  if (!bereinigt.length || !next.blocks[0]) return next
  const [erster, ...rest] = next.blocks
  return {
    ...next,
    blocks: [{ ...erster, warnings: [...(erster.warnings ?? []), `[Nachgebessert] Verweise ohne passendes Material: ${bereinigt.join('; ')}`] }, ...rest]
  }
}

export async function reviewSheet(
  ws: Pick<Worksheet, 'meta'>,
  sheet: Sheet,
  profile: LearnerProfile,
  ai: AiCall
): Promise<{ problems: { blockNumber: number; severity: string; problem: string }[]; answerSpace: AntwortRaumVorschlag[] }> {
  const regel = schreibRegelFuerMeta(ws.meta)
  const res = await ai<{ problems: { blockNumber: number; severity: string; problem: string }[]; answerSpace?: AntwortRaumVorschlag[] }>({
    system: systemPrompt(ws.meta, profile),
    user: [
      'Prüfe dieses Arbeitsblatt wie eine erfahrene Fachleitung. Melde NUR echte Probleme:',
      '- fachliche Fehler oder falsche Lösungen',
      LUECKEN_PRUEFUNG_DE,
      '- unklare oder mehrdeutige Arbeitsanweisungen; Aufgaben, die mit dem Material nicht lösbar sind',
      '- Sprache oder Anforderungen passen nicht zur Lerngruppe (Jahrgang, Schulform, Sprachniveau)',
      '- falsch eingeordneter Anforderungsbereich oder unpassender Operator',
      '- fehlender Lebensweltbezug bzw. unpassende Beispiele für die Schulform',
      'severity „hoch“ = muss korrigiert werden, „mittel“ = Hinweis für die Lehrkraft. Leere Liste, wenn alles passt.',
      // Schreibraum (02.10.2026): eigenes Feld statt Problem – die App übernimmt die Maße direkt (didactics/schreibraum.ts)
      'SCHREIBRAUM (Feld answerSpace, NICHT in problems): Prüfe jede Antwortfläche (Schreiblinien, freie Fläche, Ausfülltabelle), ob sie für ihre Funktion und die Altersgruppe groß genug ist – ein Wort, Stichpunkte, ganze Sätze oder eine Begründung brauchen unterschiedlich viel Platz. Melde nur zu kleine Flächen mit den nötigen Maßen; die App vergrößert sie.',
      schreibraumRichtwerte(regel),
      antwortRaumUebersicht(sheet, regel),
      sheet.stars ? `Niveaustufe dieser Fassung: ${STAR_LABELS[sheet.stars]} (${stufeText(stufeFuer(ws.meta, sheet.stars))}).` : '',
      describeSheet(sheet)
    ]
      .filter(Boolean)
      .join('\n\n'),
    schemaName: 'worksheet_review',
    schema: REVIEW_SCHEMA
  })
  return { problems: Array.isArray(res?.problems) ? res.problems : [], answerSpace: Array.isArray(res?.answerSpace) ? res.answerSpace : [] }
}

/**
 * Anrede im einzeln erzeugten Baustein prüfen (Paket 8b).
 *
 * Die Blattprüfung (`localChecks`) läuft nur beim Erzeugen des ganzen Blattes. Ein einzeln
 * neu erzeugter oder überarbeiteter Baustein ginge sonst ungeprüft aufs Blatt – ein eigener
 * Erzeugungsweg mit eigener Lücke. Gemeldet wird am Baustein, korrigiert wird nichts.
 */
function mitAnredePruefung(block: WsBlock, sheet: Sheet, meta: WorksheetMeta): WsBlock {
  let nummer = 0
  for (const b of sheet.blocks) {
    if (istNummeriert(b)) nummer++
    if (b.id === block.id) break
  }
  const befunde = anredeBefundeBaustein(block, meta, block.type === 'task' ? nummer : undefined)
  return befunde.length ? { ...block, warnings: [...(block.warnings ?? []), ...befunde.map((m) => `[Prüfung] ${m}`)] } : block
}

/**
 * Erzeugt einen einzelnen Baustein neu (mit dem übrigen Blatt als Zusammenhang).
 * `instruction`: eigener Auftrag der Lehrkraft (z. B. „einfacher formulieren“); `feedback`: zu behebende Probleme.
 * `art`: „ueberarbeiten" (Zauberstab – der Baustein bleibt erkennbar) oder „neu" (Kreis – ein
 * ganz neuer Entwurf, 30.09.2026); beide nehmen den Änderungswunsch mit (shared/kiWunsch.ts).
 */
export async function regenerateBlock(
  ws: Worksheet,
  sheet: Sheet,
  blockId: string,
  profile: LearnerProfile,
  ai: AiCall,
  feedback = '',
  instruction = '',
  art: WunschArt = 'ueberarbeiten',
  /**
   * Erfundene Materialkennungen sofort bereinigen (02.12.2026). Die Nachbesserung des ganzen Blatts setzt false: Sie
   * gibt der KI zuerst eine zweite Chance mit dem Befund und bereinigt erst am Ende (`repairSheet`).
   */
  verweiseBereinigen = true
): Promise<WsBlock> {
  /*
   * Aufgabe ohne ihre Items (18.11.2026, Befund 5b): Auch das Neuerzeugen lieferte „Complete the statements …" ohne
   * Sätze – dieser Weg lief an jeder Vollständigkeitsprüfung vorbei. Jetzt: prüfen, einmal mit dem Befund nachfordern,
   * und wenn auch das nicht hilft, den Befund sichtbar an den Baustein hängen statt still ein leeres Ergebnis zu liefern.
   */
  let block = await regenerateBlockEinmal(ws, sheet, blockId, profile, ai, feedback, instruction, art)
  const umfeld = (b: WsBlock): WsBlock[] => sheet.blocks.map((x) => (x.id === blockId ? b : x))
  const fertig = (b: WsBlock): WsBlock => (verweiseBereinigen ? toteVerweiseBereinigen({ ...sheet, blocks: [b] }, umfeld(b)).sheet.blocks[0] : b)
  let befunde = aufgabeOhneInhalt(block, umfeld(block))
  if (!befunde.length) return fertig(block)
  const nachforderung = `${feedback ? `${feedback} ` : ''}PFLICHT: ${befunde.join(' ')} Liefere alle Items vollständig.`
  try {
    block = await regenerateBlockEinmal(ws, sheet, blockId, profile, ai, nachforderung, instruction, art)
    befunde = aufgabeOhneInhalt(block, umfeld(block))
  } catch {
    // Die erste Fassung bleibt, mit Befund
  }
  return fertig(befunde.length ? { ...block, warnings: [...(block.warnings ?? []), ...befunde.map((m) => `[Vollständigkeit] ${m}`)] } : block)
}

async function regenerateBlockEinmal(
  ws: Worksheet,
  sheet: Sheet,
  blockId: string,
  profile: LearnerProfile,
  ai: AiCall,
  feedback: string,
  instruction: string,
  art: WunschArt
): Promise<WsBlock> {
  const index = sheet.blocks.findIndex((b) => b.id === blockId)
  const old = sheet.blocks[index]
  /*
   * Zugeschnittener Originaltext (01.10.2026): „kürzer", „länger", „anderer Ausschnitt" wählen den
   * Ausschnitt aus dem gespeicherten ORIGINAL neu – die KI darf ihn nicht umschreiben.
   */
  if (old?.type === 'text' && old.zuschnitt && !feedback) return neuZuschneiden(old, instruction, art, ai)
  const images = embeddableImages(ws.sources)
  profile = profilFuerStufe(profile, stufeFuer(ws.meta, sheet.stars ?? null))
  const data = await ai<any>({
    system: systemPrompt(ws.meta, profile),
    user: [
      feedback && !instruction
        ? `Überarbeite Baustein (${index + 1}) des folgenden Arbeitsblatts. Behalte Typ${
            old.type === 'task' ? ', Anforderungsbereich' : ''
          } und Zweck bei und passe ihn in den Zusammenhang ein.\nZu behebende Probleme: ${feedback}`
        : `${wunschAuftrag(art, instruction, index + 1)}\nBehalte Typ${
            old.type === 'task' ? ', Anforderungsbereich' : ''
          } und Zweck bei und passe ihn in den Zusammenhang des folgenden Arbeitsblatts ein.${feedback ? `\nZusätzlich zu beheben: ${feedback}` : ''}`,
      levelInstruction(ws.meta, sheet.stars ?? null, profile),
      taskContext(ws.meta, profile),
      originalSourceRules(ws.meta, sheet.stars ?? null),
      `Gesamtes Arbeitsblatt:\n${describeSheet(sheet)}`,
      art === 'neu'
        ? `Bisheriger Baustein (nur zur Orientierung, nicht übernehmen):\n${describeBlock(old)}`
        : `Zu überarbeitender Baustein:\n${describeBlock(old)}`,
      'Für nicht benötigte Felder leere Werte verwenden.',
      materialText(ws.sources)
    ]
      .filter(Boolean)
      .join('\n\n'),
    images: materialImages(ws.sources),
    schemaName: 'worksheet_block',
    schema: obj({ block: FLAT_BLOCK })
  })
  // Von Hand vergebene Punkte bleiben stehen; die KI vergibt auf Arbeitsblättern keine
  const block = ohnePunkte(
    convertBlock({ ...data?.block, type: old.type }, createRng(randomSeed()), images, anredeFuerMeta(ws.meta)),
    old.type === 'task' ? old.points : 0
  )
  if (!block) throw new Error('Die KI hat keinen Baustein geliefert.')
  // Kennung des Materials bleibt (26.11.2026): Aufgaben verweisen mit „M{kennung}" darauf
  const neu = { ...block, id: old.id, stars: old.stars, ...(old.ref ? { ref: old.ref } : {}), ...layoutBehalten(old, block) }
  // Nummern, die die KI schreibt, werden zu Kennungen – gezählt über das ganze Blatt; der neue Baustein steht an der Stelle des alten
  const [aufgeloest] = verschluesseleMaterialverweise(
    [neu],
    sheet.blocks.map((b) => (b.id === old.id ? neu : b))
  )
  return mitAnredePruefung(aufgeloest, sheet, ws.meta)
}

/**
 * Füllt einen noch LEEREN Baustein mit Inhalt, der an seine Stelle im Blatt passt.
 *
 * Wunsch der Lehrkraft (25.09.2026): „füge einen zauberstab in ‚bearbeiten & export' bei
 * einem noch leeren baustein hinzu, wodurch der inhalt hier von einer KI gefüllt wird."
 *
 * Ein eigener Weg neben `regenerateBlock`, weil der Auftrag ein anderer ist: Dort heißt es
 * „behalte Zweck und Inhalt bei und verbessere" – bei einem leeren Baustein gibt es weder
 * das eine noch das andere. Die KI erführe aus der Beschreibung nur, dass alle Felder leer
 * sind, und müsste raten, was gemeint ist.
 *
 * Stattdessen zählt hier die NACHBARSCHAFT: Was steht davor, was danach? Ein leerer Kasten
 * zwischen Material und erster Aufgabe wird etwas anderes als einer am Blattende.
 */
export async function fuelleBaustein(
  ws: Worksheet,
  sheet: Sheet,
  blockId: string,
  profile: LearnerProfile,
  ai: AiCall,
  /** Freier Wunsch der Lehrkraft, etwa „ein Beispiel aus dem Alltag" */
  wunsch = ''
): Promise<WsBlock> {
  const index = sheet.blocks.findIndex((b) => b.id === blockId)
  const old = sheet.blocks[index]
  if (!old) throw new Error('Der Baustein wurde nicht gefunden.')
  const images = embeddableImages(ws.sources)
  const nachbar = (i: number): string => (sheet.blocks[i] ? describeBlock(sheet.blocks[i]) : '')
  profile = profilFuerStufe(profile, stufeFuer(ws.meta, sheet.stars ?? null))
  const data = await ai<any>({
    system: systemPrompt(ws.meta, profile),
    user: [
      `Fülle den noch leeren Baustein (${index + 1}) des folgenden Arbeitsblatts. Er hat den Typ „${
        old.type
      }" und ist eben erst eingefügt worden – es gibt noch keinen Inhalt, den du übernehmen müsstest.`,
      'Entscheide aus dem Zusammenhang, was an dieser Stelle gebraucht wird, und formuliere es vollständig aus. Der Baustein muss zu Thema, Jahrgang und den übrigen Bausteinen passen und darf nichts wiederholen, was schon auf dem Blatt steht.',
      wunsch ? `Vorgabe der Lehrkraft (genau umsetzen): ${wunsch}` : '',
      index > 0 ? `Davor steht: ${nachbar(index - 1)}` : 'Er steht am Anfang des Blattes.',
      index < sheet.blocks.length - 1 ? `Danach folgt: ${nachbar(index + 1)}` : 'Er steht am Ende des Blattes.',
      levelInstruction(ws.meta, sheet.stars ?? null, profile),
      taskContext(ws.meta, profile),
      originalSourceRules(ws.meta, sheet.stars ?? null, ws.originalMaterial),
      `Gesamtes Arbeitsblatt:
${describeSheet(sheet)}`,
      'Für nicht benötigte Felder leere Werte verwenden.',
      materialText(ws.sources)
    ]
      .filter(Boolean)
      .join('\n\n'),
    images: materialImages(ws.sources),
    schemaName: 'worksheet_block',
    schema: obj({ block: FLAT_BLOCK })
  })
  // Von Hand vergebene Punkte bleiben stehen; die KI vergibt auf Arbeitsblättern keine
  const block = ohnePunkte(
    convertBlock({ ...data?.block, type: old.type }, createRng(randomSeed()), images, anredeFuerMeta(ws.meta)),
    old.type === 'task' ? old.points : 0
  )
  if (!block) throw new Error('Die KI hat keinen Baustein geliefert.')
  // Kennung des Materials bleibt (26.11.2026): Aufgaben verweisen mit „M{kennung}" darauf
  const neu = { ...block, id: old.id, stars: old.stars, ...(old.ref ? { ref: old.ref } : {}), ...layoutBehalten(old, block) }
  // Nummern, die die KI schreibt, werden zu Kennungen – gezählt über das ganze Blatt; der neue Baustein steht an der Stelle des alten
  const umfeld = sheet.blocks.map((b) => (b.id === old.id ? neu : b))
  const [aufgeloest] = verschluesseleMaterialverweise([neu], umfeld)
  // Erfundene Materialkennungen (02.12.2026): auflösen oder samt Wendung entfernen
  const [sauber] = toteVerweiseBereinigen({ ...sheet, blocks: [aufgeloest] }, umfeld).sheet.blocks
  return mitAnredePruefung(sauber, sheet, ws.meta)
}

// ---------- Eigener Baustein mit KI (14.12.2026) ----------

/** Rückfrage der KI, bevor sie einen eigenen Baustein baut */
export interface EigeneRueckfrage {
  frage: string
  optionen: string[]
}

export interface EigenerBausteinAuftrag {
  /** Wunsch der Lehrkraft, z. B. „Domino mit 12 Karten: Bruch ↔ Dezimalzahl" */
  wunsch: string
  /** Neben welchem Baustein eingefügt wird und ob darüber (0) oder darunter (1) */
  nebenId: string
  versatz: 0 | 1
  /** Beantwortete Rückfragen – danach fragt die KI nicht noch einmal */
  antworten?: { frage: string; antwort: string }[]
  /** Nachbessern: der bisherige Vorschlag und was anders werden soll */
  vorher?: WsBlock[]
  aenderung?: string
  /** Etappe 4: in Klassenarbeit, Lernzielkontrolle und Grammatiktest gelten Prüfungsregeln (Punkte, AFB, keine Hilfen) */
  programm?: VorlagenProgramm
}

/** Bausteinarten, die in Prüfungen nicht vorkommen (Hilfen, Lernziele, Selbsteinschätzung, Maskottchen) */
export const NICHT_IN_PRUEFUNG: WsBlockType[] = ['learningGoals', 'scaffold', 'selfCheck', 'illustration']
const PRUEFUNG_NAME: Record<VorlagenProgramm, string> = {
  arbeitsblatt: 'Arbeitsblatt',
  klassenarbeit: 'Klassenarbeit',
  lernzielkontrolle: 'Lernzielkontrolle',
  grammatiktest: 'Grammatiktest'
}
export const istPruefung = (p?: VorlagenProgramm): boolean => Boolean(p && p !== 'arbeitsblatt')

/** Prüfungsregeln für KI-Bausteine in Klassenarbeit, Lernzielkontrolle und Grammatiktest (Etappe 4, abgestimmt) */
export function pruefungsRegel(p?: VorlagenProgramm): string {
  if (!istPruefung(p)) return ''
  return [
    `PRÜFUNG (${PRUEFUNG_NAME[p!]}): Die Bausteine kommen in eine bewertete Arbeit.`,
    '- Jede Aufgabe bekommt ganzzahlige Punkte (points ≥ 1, passend zum Umfang) und einen Anforderungsbereich (afb I/II/III) mit kurzer Begründung.',
    '- Vollständiger Erwartungshorizont in solution (bei offenen Aufgaben die erwarteten Inhalte bzw. Kriterien, Teilpunkte nachvollziehbar).',
    '- KEINE Tipps, Hilfekarten, Wortspeicher, Lernziele, Selbsteinschätzung oder Maskottchen; keine Lösungen oder Beispiele auf dem Schülerblatt.',
    '- Operatoren fett und eindeutig; Arbeitsanweisungen knapp.',
    '- Was bewertet wird, als Aufgabe (task) mit Punkten anlegen; der freie Baustein (frei) nur für Material, Karten oder Bildvorlagen.'
  ].join('\n')
}

export interface EigenerBausteinErgebnis {
  rueckfragen: EigeneRueckfrage[]
  /** Kurzer Satz der KI: was entstanden ist bzw. was mit den vorhandenen Bausteinarten nicht ging */
  hinweis: string
  bausteine: WsBlock[]
}

export const EIGENER_MAX = 4

/**
 * Hilfekarten, zu denen es keine Aufgabe gibt, fallen weg (16.12.2026): Unter den neuen Bausteinen ist keine Aufgabe,
 * auch nicht direkt davor oder danach, und die Lehrkraft hat nicht ausdrücklich um Hilfen gebeten.
 */
export function ohneVerwaisteHilfekarten(neu: WsBlock[], nachbarn: (WsBlock | undefined)[], wunsch: string): WsBlock[] {
  const istKarte = (b: WsBlock): boolean => b.type === 'scaffold' && b.variant === 'hilfekarten'
  if (!neu.some(istKarte) || neu.some((b) => b.type === 'task') || nachbarn.some((b) => b?.type === 'task')) return neu
  if (/hilf|tipp|unterstütz|scaffold|help/i.test(wunsch)) return neu
  return neu.filter((b) => !istKarte(b))
}

const EIGENER_SCHEMA = obj({
  rueckfragen: arr(
    obj({ frage: str('kurze Rückfrage an die Lehrkraft'), optionen: arr(str(), '2–4 kurze Antwortvorschläge') }),
    'höchstens 2; nur wenn der Wunsch ohne Klärung nicht gut umsetzbar ist – sonst leer'
  ),
  hinweis: str('ein kurzer Satz für die Lehrkraft: was entstanden ist; oder was mit den vorhandenen Bausteinarten nur angenähert werden konnte'),
  bausteine: arr(FLAT_BLOCK, `0–${EIGENER_MAX} Bausteine in der Reihenfolge auf dem Blatt; leer, solange Rückfragen offen sind`),
  frei: obj({
    position: int('Stelle des gestalteten Bausteins zwischen den „bausteine" (0 = davor, 1 = nach dem ersten …); -1 = kein gestalteter Baustein'),
    title: str('Überschrift (darf leer sein)'),
    anweisung: str('Arbeitsanweisung über dem Raster, mit **Operator**'),
    spalten: int('Spalten des Rasters, 1–6'),
    karten: bool('true = gleich große Karten zum Ausschneiden mit gestrichelten Schneidelinien'),
    felder: arr(
      obj({
        art: enumOf(FELD_ARTEN),
        text: str('Inhalt des Feldes (Formatierung wie überall, Formeln in $…$); bei bild und gitter leer'),
        loesung: str('Lösung für das Lösungsblatt; bei gitter: die versteckten Wörter, durch Komma getrennt (die App baut das Buchstabenraster)'),
        breite: int('überspannte Spalten (1 = eine)'),
        hoeheMm: int('Höhe in mm bei linien, kaestchen, bild, sprechblase, leer; sonst 0'),
        rahmen: str('voll | gestrichelt | ohne'),
        ausrichtung: str('links | mitte'),
        betont: bool('leicht getönter Hintergrund, fett (Kopf einer Karte, START/ZIEL)'),
        bild: str('nur bei art=bild: was das Bild zeigen soll (die Lehrkraft sucht oder erzeugt es danach)')
      }),
      `höchstens ${MAX_FELDER} Felder in Lesereihenfolge, zeilenweise`
    )
  })
})

/**
 * „Eigener Baustein mit KI …" (Wunsch der Lehrkraft, 14.12.2026): Im Menü „Darüber/Darunter einfügen" beschreibt die
 * Lehrkraft frei, was sie braucht. Die KI setzt es mit den vorhandenen Bausteinarten um (auch mehrere zusammen) –
 * so bleiben Lösungsblatt, Word, Online-Bearbeitung und Prüfung erhalten. Ist der Wunsch unklar, stellt sie zuerst
 * höchstens zwei Rückfragen (nur in der ersten Runde). Das Ergebnis ist ein Vorschlag: Eingefügt wird erst im Fenster.
 */
export async function eigenerBaustein(
  ws: Worksheet,
  sheet: Sheet,
  auftrag: EigenerBausteinAuftrag,
  profile: LearnerProfile,
  ai: AiCall
): Promise<EigenerBausteinErgebnis> {
  const i = sheet.blocks.findIndex((b) => b.id === auftrag.nebenId)
  const stelle = i < 0 ? sheet.blocks.length : i + auftrag.versatz
  const davor = sheet.blocks[stelle - 1]
  const danach = sheet.blocks[stelle]
  const darfFragen = !auftrag.antworten?.length && !auftrag.vorher?.length
  const images = embeddableImages(ws.sources)
  profile = profilFuerStufe(profile, stufeFuer(ws.meta, sheet.stars ?? null))
  const anfrage = async (befund: string): Promise<{ data: any }> => ({
    data: await ai<any>({
      system: systemPrompt(ws.meta, profile),
      user: [
        `Die Lehrkraft möchte an dieser Stelle des Arbeitsblatts einen eigenen Baustein. Ihr Wunsch (so genau wie möglich umsetzen): ${auftrag.wunsch.trim()}`,
        auftrag.antworten?.length
          ? `Antworten der Lehrkraft auf die Rückfragen:\n${auftrag.antworten.map((a) => `- ${a.frage} → ${a.antwort}`).join('\n')}`
          : '',
        auftrag.vorher?.length
          ? `Bisheriger Vorschlag:\n${auftrag.vorher
              .map((b, n) => `(${n + 1}) ${describeBlock(b)}`)
              .join('\n')}\nDas soll anders werden (genau umsetzen, alles Übrige beibehalten): ${auftrag.aenderung?.trim() || 'verbessern'}`
          : '',
        `Setze den Wunsch mit den Bausteinarten des Schemas um (Feld „type"). Mehrere Bausteine zusammen sind erlaubt (höchstens ${EIGENER_MAX}), z. B. Merkkasten + Aufgabe mit Tabelle + Tipp. Jeder Baustein vollständig ausformuliert, mit allen Items, Lösungen und Erwartungen.`,
        [
          'Braucht der Wunsch eine Gestaltung, die keine Bausteinart hat (Domino, Wortgitter, Comic, Bildkarten, Rollenkarten, Laufzettel, Lernlandkarte …), dann baue sie in „frei" als Raster aus Feldern (position ≥ 0); sonst position = -1 und felder leer. Arten der Felder: text, linien (Schreiblinien), kaestchen (Rechenkästchen), luecke (Text mit Lücke am Ende), bild (nur Beschreibung, KEIN Bild erfinden), sprechblase, gitter (Wortgitter), leer (freie Fläche).',
          'Beispiele: Domino → karten=true, spalten=4, je Karte zwei Felder nebeneinander (links die Lösung der vorigen Karte, rechts die neue Aufgabe), erste Karte links „START“ (betont), letzte rechts „ZIEL“ (betont), die richtige Reihenfolge als loesung im ersten Feld; Karten gemischt. Wortgitter → ein Feld art=gitter mit breite=spalten und den Wörtern in loesung, dazu ein Textfeld mit der Wortliste oder Umschreibungen. Comic → je Bild ein Feld art=bild mit Beschreibung und darunter eine sprechblase (leer zum Ausfüllen oder mit Text). Bildkarten/Rollenkarten → karten=true, je Karte ein Feld (betont für Kopf).',
          'Ein gestalteter Baustein kann allein stehen oder mit „bausteine" kombiniert werden (z. B. Merkkasten + Domino). Lösungen gehören in „loesung" der Felder.'
        ].join('\n'),
        darfFragen
          ? 'Ist der Wunsch so unklar, dass ein guter Baustein nicht möglich ist, stelle stattdessen höchstens zwei kurze Rückfragen mit Antwortvorschlägen und lasse „bausteine" leer. Ist er klar genug, frage NICHT, sondern liefere die Bausteine.'
          : 'Keine Rückfragen mehr – „rueckfragen" bleibt leer; liefere die Bausteine.',
        stelle > 0 && davor ? `Davor steht: ${describeBlock(davor)}` : 'Er steht am Anfang des Blattes.',
        danach ? `Danach folgt: ${describeBlock(danach)}` : 'Er steht am Ende des Blattes.',
        'Nichts wiederholen, was schon auf dem Blatt steht; zu Thema, Jahrgang und Niveau passend.',
        // 16.12.2026, Befund Film-Review-Blatt: Lösung ohne Materialbezug, Schreibaufgabe ohne Mustertext, Hilfekarte ohne Aufgabe
        [
          'LÖSUNGEN UND HILFEN:',
          '- Jede Aufgabe hat in solution eine vollständige Lösung bzw. einen Erwartungshorizont; verlangt sie Belege aus dem Material, nennt die Lösung genau diese Belege. Bei offenen Aufgaben dazu eine kurze Beispielantwort in der Sprache der Lernenden.',
          '- Schreibaufgabe (Text mit brief): brief.model ist ein ausformulierter Mustertext in der Zielsprache, etwa so lang wie brief.words.',
          '- Hilfekarten (scaffold, variant „hilfekarten") NUR zu einer Aufgabe, die du hier anlegst oder die direkt davor bzw. danach steht; sonst keine. Ihr Titel heißt „Hilfekarten zu Aufgabe" – die Nummer setzt die App.'
        ].join('\n'),
        pruefungsRegel(auftrag.programm),
        befund ? `PFLICHT – im vorigen Versuch fehlte: ${befund}` : '',
        levelInstruction(ws.meta, sheet.stars ?? null, profile),
        taskContext(ws.meta, profile),
        originalSourceRules(ws.meta, sheet.stars ?? null, ws.originalMaterial),
        `Gesamtes Arbeitsblatt:\n${describeSheet(sheet)}`,
        'Für nicht benötigte Felder leere Werte verwenden.',
        materialText(ws.sources)
      ]
        .filter(Boolean)
        .join('\n\n'),
      images: materialImages(ws.sources),
      schemaName: 'eigener_baustein',
      schema: EIGENER_SCHEMA
    })
  })
  const umsetzen = (data: any): { bloecke: WsBlock[]; befunde: string[] } => {
    const rng = createRng(randomSeed())
    const roh = (Array.isArray(data?.bausteine) ? data.bausteine : []).slice(0, EIGENER_MAX)
    const pruefung = istPruefung(auftrag.programm)
    const neu: WsBlock[] = roh
      .map((b: any) => {
        const c = convertBlock(b, rng, images, anredeFuerMeta(ws.meta))
        return pruefung ? c : ohnePunkte(c)
      })
      .filter((b: WsBlock | null): b is WsBlock => Boolean(b) && !(pruefung && NICHT_IN_PRUEFUNG.includes(b!.type)))
      .map((b: WsBlock) => ({ ...b, id: newId(), stars: sheet.stars ?? b.stars }))
    // Freier Baustein (Etappe 2): an der gewünschten Stelle zwischen die übrigen
    const frei = Number(data?.frei?.position) >= 0 ? gestaltetAus(data.frei) : null
    if (frei) neu.splice(Math.min(neu.length, Math.max(0, Math.round(Number(data.frei.position)))), 0, { ...frei, stars: sheet.stars ?? undefined })
    neu.splice(EIGENER_MAX)
    // Hilfekarten ohne Aufgabe (16.12.2026, Befund Film-Review-Blatt: Merkkasten „Filmmusik" + Hilfekarten zu einer Aufgabe, die es nicht gab)
    const ohneWaisen = ohneVerwaisteHilfekarten(neu, [davor, danach], auftrag.wunsch)
    neu.splice(0, neu.length, ...ohneWaisen)
    const umfeld = [...sheet.blocks.slice(0, stelle), ...neu, ...sheet.blocks.slice(stelle)]
    const verschluesselt = verschluesseleMaterialverweise(neu, umfeld)
    const sauber = toteVerweiseBereinigen({ ...sheet, blocks: verschluesselt }, umfeld).sheet.blocks
    const bloecke = sauber.map((b) => mitAnredePruefung(b, { ...sheet, blocks: umfeld }, ws.meta))
    const ohnePunkteBefund = pruefung && bloecke.some((b) => b.type === 'task' && !(b.points! > 0)) ? ['Jede Aufgabe braucht Punkte (points ≥ 1).'] : []
    return { bloecke, befunde: [...bloecke.flatMap((b) => aufgabeOhneInhalt(b, umfeld)), ...ohnePunkteBefund] }
  }
  let { data } = await anfrage('')
  const rueckfragen: EigeneRueckfrage[] = darfFragen
    ? (Array.isArray(data?.rueckfragen) ? data.rueckfragen : [])
        .map((r: any) => ({
          frage: String(r?.frage ?? '').trim(),
          optionen: (Array.isArray(r?.optionen) ? r.optionen : [])
            .map((o: unknown) => String(o).trim())
            .filter(Boolean)
            .slice(0, 4)
        }))
        .filter((r: EigeneRueckfrage) => r.frage)
        .slice(0, 2)
    : []
  let { bloecke, befunde } = umsetzen(data)
  if (rueckfragen.length && !bloecke.length) return { rueckfragen, hinweis: String(data?.hinweis ?? '').trim(), bausteine: [] }
  // Leer oder Aufgabe ohne ihre Items: einmal mit dem Befund nachfordern (wie beim Neuerzeugen)
  if (!bloecke.length || befunde.length) {
    try {
      const zweiter = (await anfrage(bloecke.length ? befunde.join(' ') : 'Es kam kein Baustein. Liefere mindestens einen vollständigen Baustein.')).data
      const z = umsetzen(zweiter)
      if (z.bloecke.length && z.befunde.length <= befunde.length) {
        data = zweiter
        ;({ bloecke, befunde } = z)
      }
    } catch {
      // Der erste Vorschlag bleibt, mit Befund
    }
  }
  if (!bloecke.length) throw new Error('Die KI hat keinen Baustein geliefert.')
  bloecke = bloecke.map((b) => {
    const eigene = aufgabeOhneInhalt(b, bloecke)
    return eigene.length ? { ...b, warnings: [...(b.warnings ?? []), ...eigene.map((m) => `[Prüfung] ${m}`)] } : b
  })
  return { rueckfragen: [], hinweis: String(data?.hinweis ?? '').trim(), bausteine: bloecke }
}

// ---------- Gesamtablauf ----------

/** Ungefähre Höhe je Bausteinart (mm) – nur für die Platzhalter der Live-Vorschau */
const PLATZHALTER_MM: Partial<Record<WsBlockType, number>> = {
  learningGoals: 22,
  infoBox: 40,
  text: 70,
  image: 55,
  task: 45,
  scaffold: 30,
  phrases: 35,
  table: 50,
  workspace: 35,
  grid: 60,
  audio: 25,
  video: 30,
  selfCheck: 35,
  divider: 8,
  illustration: 30,
  protocol: 70
}

/** Kennung, an der die Vorschau einen Platzhalter erkennt (render/BlattVorschau.tsx) */
export const PLATZHALTER_PRAEFIX = 'platzhalter-'

/** Platzhalter für alle Gliederungspunkte, zu denen noch kein Baustein da ist */
export function platzhalter(outline: Outline | undefined, geliefert: Set<number>): WsBlock[] {
  return (outline?.items ?? []).flatMap((item, i) =>
    geliefert.has(i)
      ? []
      : [
          {
            id: `${PLATZHALTER_PRAEFIX}${item.id || i}`,
            type: 'workspace' as const,
            kind: 'blank' as const,
            heightMm: PLATZHALTER_MM[item.type] ?? 40,
            label: [BLOCK_LABELS[item.type] ?? item.type, item.purpose].filter(Boolean).join(' – ')
          }
        ]
  )
}

export interface GenerateOptions {
  ai: AiCall
  review: boolean
  onProgress?: Progress
  /** Sparmodus: eine Anfrage je Niveaustufe (parallel), ohne KI-Prüfrunde (nur lokale Prüfungen) */
  combined?: boolean
  /** Live-Vorschau (02.10.2026, shared/zwischenstand.ts): das Blatt nach jedem Schritt jeder Niveaustufe */
  zwischenstand?: (ws: Worksheet, was: string) => void
}

function addSheetWarnings(sheet: Sheet, profile: LearnerProfile, meta?: WorksheetMeta): Sheet {
  const sheetWarnings = localChecks(sheet, profile, meta)
  if (sheetWarnings.length && sheet.blocks[0]) {
    sheet.blocks[0].warnings = [...(sheet.blocks[0].warnings ?? []), ...sheetWarnings.map((w) => `[Blatt] ${w.message}`)]
  }
  return sheet
}

/**
 * Alle lokalen Prüfungen eines Blattes neu laufen lassen – ohne KI (Paket 12).
 *
 * Nach „Mit KI beheben" muss sichtbar werden, ob der Hinweis wirklich weg ist – und ob die
 * Reparatur einen neuen verursacht hat. Die Hinweise der Prüfungen (`[Prüfung]`, `[Blatt]`,
 * `[Vollständigkeit]`) werden dafür weggeräumt und frisch ermittelt; Hinweise der KI-Prüfrunde
 * und Notizen bleiben stehen, die lassen sich ohne KI nicht neu bewerten.
 */
export function pruefeBlattNeu(sheet: Sheet, profile: LearnerProfile, meta: WorksheetMeta): Sheet {
  const blocks = sheet.blocks.map((b) => ({ ...b, warnings: (b.warnings ?? []).filter((w) => !/^\[(Prüfung|Blatt|Vollständigkeit)\]/.test(w)) }))
  const next: Sheet = { ...sheet, blocks }
  const findings = [...checkIntegrity(next), ...checkListening(next), ...checkVideo(next, meta), ...checkDemand(next), ...checkImages(next, meta)]
  for (const f of findings) {
    const b = next.blocks.find((x) => x.id === f.blockId)
    if (b) b.warnings = [...(b.warnings ?? []), `[Vollständigkeit] ${f.message}`]
  }
  return addSheetWarnings(next, profile, meta)
}

/** Formuliert alle Niveaufassungen aus, prüft sie und korrigiert schwerwiegende Probleme gezielt. */
/**
 * Blindprobe der Ankreuzfragen zu Texten, Hörtexten und Videos (01.10.2026, shared/verstehen/blindprobe.ts):
 * Was ohne den Text lösbar ist, wird neu gefasst oder markiert. Schalter in den Einstellungen, voreingestellt an.
 */
export async function mitBlindprobe(sheet: Sheet, ai: AiCall, melde?: (text: string) => void): Promise<Sheet> {
  if (!blindprobeAktiv()) return sheet
  const b = await blindprobeBloecke(sheet.blocks, ai, { melde }).catch(() => null)
  return b?.geprueft ? { ...sheet, blocks: b.bloecke } : sheet
}

export async function generateWorksheet(ws: Worksheet, profile: LearnerProfile, opts: GenerateOptions): Promise<Worksheet> {
  const { meta } = ws
  // Diktat (26.11.2026): eigener Weg, eine Anfrage – das Diktat steht im Zentrum (generation/diktatBlatt.ts)
  if (istDiktatBlatt(meta)) return diktatBlattErzeugen(ws, profile, opts.ai, (m) => opts.onProgress?.(m, 0, 1))
  // Escape Room (17.12.2026): eigener Weg – Kette, Codes und Lücken setzt die App und rechnet sie nach (generation/escapeBlatt.ts)
  if (istEscapeBlatt(meta)) return escapeBlattErzeugen(ws, profile, opts.ai, (m) => opts.onProgress?.(m, 0, 1))
  // Rollenspiel (18.12.2026): eigener Weg – Ablauf, Bögen und Prüfbericht setzt die App (generation/rollenspielBlatt.ts)
  if (istRollenspielBlatt(meta))
    return meta.subjectId === 'englisch' || meta.subjectId === 'deutsch'
      ? rollenspielEnglischErzeugen(ws, profile, opts.ai, (m) => opts.onProgress?.(m, 0, 1))
      : rollenspielBlattErzeugen(ws, profile, opts.ai, (m) => opts.onProgress?.(m, 0, 1))
  // Geschichtserzählung (23.12.2026): eigener Weg – Text, Hörfassung, Aufgaben und Prüfbericht setzt die App (generation/erzaehlungBlatt.ts)
  if (istErzaehlungBlatt(meta)) return erzaehlungBlattErzeugen(ws, profile, opts.ai, (m) => opts.onProgress?.(m, 0, 1))
  const levels: (Stars | null)[] =
    meta.differentiation.levels > 1 && meta.differentiation.mode === 'separate' ? ([1, 2, 3] as Stars[]).slice(0, meta.differentiation.levels) : [null]
  /*
   * Ein einziger Maßstab für den ganzen Lauf.
   *
   * Vorher zählte jede Phase für sich: Die Hörtexte meldeten durchweg „0 von n", und der
   * Sparmodus rechnete mit einer anderen Gesamtzahl als der normale Weg. Der Balken stand
   * dadurch still und sprang danach. Jetzt zählen Hörtexte und Niveaufassungen in derselben
   * Einheit.
   */
  // Hör-/Sehverstehen mit Video (02.10.2026): das Video ist der Text, ein Hörtext entsteht nicht
  const mitHoertext = wantsListening(meta) && !sehverstehenMitVideo(meta)
  const scriptCount = mitHoertext ? listeningCount(meta) : 0
  const perLevel = opts.combined ? 1 : opts.review ? 3 : 1
  const total = scriptCount + levels.length * perLevel
  let done = 0
  const step = (msg: string): void => opts.onProgress?.(msg, done, total)
  /*
   * Vorschau: der jüngste Stand jeder Niveaustufe (die Stufen laufen gleichzeitig). Material und
   * Lehrkraft-Hinweis sind dieselben wie am Ende; Stufen ohne Stand fehlen noch.
   */
  const stand: (Sheet | null)[] = levels.map(() => null)
  const zeige = (i: number, sheet: Sheet, was: string): void => {
    if (!opts.zwischenstand) return
    stand[i] = sheet
    opts.zwischenstand({ ...ws, sheets: stand.filter((s): s is Sheet => s !== null) }, levels.length > 1 ? `${STAR_LABELS[levels[i]!]}: ${was}` : was)
  }
  /*
   * Live-Vorschau als Blatt (Lehrkraft, 02.10.2026): sofort das echte Blatt mit Platzhaltern je
   * Gliederungspunkt; jeder vollständig gelieferte Baustein ersetzt seinen Platzhalter (nur mit
   * Antwortstrom – beim Abo kommen alle zusammen).
   */
  const platzhalterBlatt = (i: number, sheet: Sheet | null, geliefert: Set<number>): Sheet => {
    const level = levels[i]
    const basis: Sheet = sheet ?? { id: `vorschau-${i}`, label: level ? STAR_LABELS[level] : 'Arbeitsblatt', blocks: [] }
    return { ...basis, blocks: [...basis.blocks, ...platzhalter(ws.outline ?? undefined, geliefert)] }
  }
  const teilFuer = opts.zwischenstand
    ? (i: number) =>
        (sheet: Sheet, geliefert: Set<number>): void =>
          zeige(i, platzhalterBlatt(i, mitMaterial(sheet), geliefert), `${sheet.blocks.length} Baustein${sheet.blocks.length === 1 ? '' : 'e'} ausformuliert`)
    : () => undefined

  /*
   * Den beschafften Originaltext setzt die APP ein, nicht die KI.
   *
   * Ein Sprachmodell, das einen Text „uebernimmt", aendert dabei Kleinigkeiten – ein Komma,
   * eine Schreibweise, ein Wort. Auf dem Blatt staende das mit Quellenangabe da und saehe aus
   * wie ein Zitat. Was die App selbst einsetzt, ist dagegen genau der Wortlaut, den sie
   * geladen und geprueft hat.
   */
  /*
   * Eingesetzt wird er DIREKT nach dem Ausformulieren, VOR den Prüfungen und der Nachbesserung
   * (Paket 12, 26.09.2026). Vorher kam er erst ganz am Ende hinzu: Die Prüfungen sahen ein
   * Blatt ohne Material und meldeten „Die Aufgabe verweist auf ‚M1‘, … kein Material so
   * bezeichnet" und „Es fehlt der deutsche Ausgangstext" – für einen Text, der auf dem fertigen
   * Blatt stand. Die Nachbesserung schrieb dann womöglich eine Aufgabe um, die in Ordnung war.
   */
  const mitMaterial = (sheet: Sheet): Sheet => {
    // Versuchsprotokoll (29.09.2026): Die App setzt den ausgearbeiteten Versuch selbst ein (didactics/protokoll.ts)
    const mitVersuch = setzeVideoAdresse(setzeVersuchEin(sheet, meta), meta)
    const mit = ws.originalMaterial ? setzeMaterialEin(mitVersuch, ws.originalMaterial, meta, newId) : mitVersuch
    // Gespeichert werden KENNUNGEN: Schreibt die KI trotzdem „M2", wird daraus die Kennung des Materials, das jetzt M2 ist.
    // Erst jetzt, wo alle Materialien an ihrem Platz stehen – auch der eingesetzte Ausgangstext. Die Nummern entstehen beim Darstellen.
    // Leere Tabellen sind Antwortbereiche, kein Material (08.10.2026): Ausfülltabelle der Aufgabe – im Druck und digital ausfüllbar
    return tabellenZumAusfuellen({ ...mit, blocks: verschluesseleMaterialverweise(mit.blocks) }).sheet
  }

  /*
   * Das Kuerzungsprotokoll gehoert in den Lehrkraft-Hinweis, nicht in eine Randnotiz.
   *
   * Die Lehrkraft verantwortet die Kuerzung, ohne den Originaltext daneben zu legen. Sie muss
   * deshalb sehen, wie viel wo fehlt – und vor allem, wenn die Pruefung einen Eingriff am
   * Wortlaut gefunden hat. Ein stillschweigend umformulierter Satz steht sonst mit
   * Quellenangabe auf dem Blatt und liest sich wie ein Zitat.
   */
  const metaMitProtokoll = (): WorksheetMeta => {
    const m = ws.originalMaterial
    if (!m) return meta
    const kopf = m.wortlautGeprueft
      ? `Originalquelle „${m.titel}": Wortlaut gegen die Fundstelle geprueft.`
      : `Originalquelle „${m.titel}": ACHTUNG – beim Abgleich mit der Fundstelle gab es Abweichungen. Vor dem Einsatz mit dem Original vergleichen.`
    // Zeilenweise – `didactics/hinweise.ts` gliedert daraus die Anzeige
    return { ...meta, teacherNote: [meta.teacherNote, kopf, ...m.protokoll].filter(Boolean).join('\n') }
  }

  if (opts.zwischenstand && ws.outline?.items.length)
    levels.forEach((_, i) => zeige(i, platzhalterBlatt(i, null, new Set()), 'Gliederung steht – die KI formuliert aus'))

  // Der Hörtext entsteht zuerst und in einer eigenen Anfrage – auf Wunsch mit einem stärkeren
  // Modell. Erst danach werden die Aufgaben dazu geschrieben. Bei mehreren Niveaustufen hören
  // alle denselben Text; unterschieden wird über die Aufgaben.
  let scripts: ListeningScript[] = []
  // Fertiger Hörtext aus der Hörtext-App (12.12.2026): wörtlich übernehmen statt neu schreiben
  if (mitHoertext && meta.hoertextVorlage?.transcript.trim()) scripts = [skriptAusBaustein(meta.hoertextVorlage)]
  else if (mitHoertext) {
    try {
      scripts = await writeListeningScripts(meta, profile, opts.ai, { provider: meta.audioProvider, model: meta.audioModel }, (i, n) =>
        opts.onProgress?.(n > 1 ? `Hörtext ${i + 1} von ${n} wird geschrieben …` : 'Der Hörtext wird geschrieben …', i, total)
      )
    } catch (e) {
      // Ohne eigenen Hörtext entsteht das Blatt trotzdem; die KI schreibt ihn dann mit
      scripts = []
      opts.onProgress?.(`Der Hörtext konnte nicht getrennt erzeugt werden (${e instanceof Error ? e.message : String(e)}).`, scriptCount, total)
    }
  }

  // Die geschriebenen Hörtexte sind erledigt – beide Wege zählen ab hier weiter
  done = scriptCount

  if (opts.combined) {
    // Sparmodus: jede Niveaustufe in genau einer Anfrage, alle gleichzeitig, ohne KI-Prüfrunde.
    // (Alle Stufen in EINER Antwort war im Praxistest unzuverlässig: bei drei vollständigen Blättern wurde die Antwort zu lang.)
    let finished = 0
    opts.onProgress?.(`${levels.length > 1 ? `${levels.length} Niveaustufen werden gleichzeitig` : 'Das Arbeitsblatt wird'} ausformuliert …`, done, total)
    const sheets = await runLimited(
      levels.map((level, i) => async () => {
        const label = level ? STAR_LABELS[level] : 'Arbeitsblatt'
        const stufe = stufeFuer(meta, level)
        const profil = profilFuerStufe(profile, stufe)
        let sheet = mitMaterial(await generateSheet(ws, profil, level, opts.ai, scripts, teilFuer(i)))
        zeige(i, sheet, 'ausformuliert')
        /*
         * Auch im Sparmodus: Die Vollständigkeitsprüfungen laufen und bessern einmal nach.
         *
         * Gespart wird die KI-PRÜFRUNDE, nicht die Prüfung auf Brauchbarkeit. Ein Blatt mit
         * einem Verweis auf ein Material, das es nicht gibt, oder mit einer Höraufgabe, deren
         * Lösung im Hörtext nicht vorkommt, spart kein Kontingent – es kostet Unterrichtszeit.
         * Sind keine schweren Befunde da, kostet das auch keine einzige Anfrage.
         */
        sheet = await repairSheet(ws, sheet, profil, opts.ai, () => undefined, label)
        sheet = await mitFilmAbgleich(ws, sheet, profil, opts.ai, () => undefined, label)
        zeige(i, sheet, 'Vollständigkeit geprüft')
        // Sprache nachmessen und bei Abweichung umschreiben lassen (Entscheidung der Lehrkraft: automatisch)
        sheet = await lesbarkeitAngleichen(meta, sheet, profil, stufe, opts.ai)
        zeige(i, sheet, 'Sprache angeglichen')
        // Ankreuzfragen zu Texten: Blindprobe ohne Text (01.10.2026) – auch im Sparmodus, sie ist eine Prüfung, keine Prüfrunde
        sheet = mitBereinigtenVerweisen(await mitBlindprobe(sheet, opts.ai))
        zeige(i, sheet, 'Ankreuzfragen geprüft')
        finished++
        opts.onProgress?.(`${label} fertig (${finished} von ${levels.length})`, done + finished, total)
        return addSheetWarnings(sheet, profil, meta)
      }),
      3
    )
    return mitHoerVokabular(
      await mitVerbAufgabe({ ...ws, meta: metaMitProtokoll(), sheets: expandObserverGroups(sheets.map((s) => setzeVideoAdresse(s, meta))) }, opts.ai),
      opts.ai
    )
  }

  const sheets = await runLimited(
    levels.map((level, i) => async () => {
      const label = level ? STAR_LABELS[level] : 'Arbeitsblatt'
      const stufe = stufeFuer(meta, level)
      const profil = profilFuerStufe(profile, stufe)
      step(`${label}: wird ausformuliert …`)
      let sheet = mitMaterial(await generateSheet(ws, profil, level, opts.ai, scripts, teilFuer(i)))
      zeige(i, sheet, 'ausformuliert')
      done++
      if (opts.review) {
        step(`${label}: wird geprüft …`)
        const { problems, answerSpace } = await reviewSheet(ws, sheet, profil, opts.ai)
        done++
        const severe = problems.filter((p) => p.severity === 'hoch' && p.blockNumber > 0 && p.blockNumber <= sheet.blocks.length)
        step(`${label}: ${severe.length ? `${severe.length} Baustein(e) werden verbessert …` : 'keine Korrekturen nötig'}`)
        const byBlock = new Map<number, string[]>()
        for (const p of severe) byBlock.set(p.blockNumber, [...(byBlock.get(p.blockNumber) ?? []), p.problem])
        const blocks = [...sheet.blocks]
        await runLimited(
          [...byBlock.entries()].map(([num, msgs]) => async () => {
            try {
              blocks[num - 1] = await regenerateBlock(
                { ...ws, sheets: [sheet] },
                sheet,
                sheet.blocks[num - 1].id,
                profil,
                opts.ai,
                msgs.join(' '),
                '',
                'ueberarbeiten',
                false
              )
              zeige(i, { ...sheet, blocks: [...blocks] }, `Baustein ${num} verbessert`)
            } catch {
              blocks[num - 1] = { ...blocks[num - 1], warnings: [...(blocks[num - 1].warnings ?? []), ...msgs] }
            }
          }),
          3
        )
        sheet = { ...sheet, blocks }
        // Mittlere Hinweise für die Lehrkraft sichtbar machen
        for (const p of problems.filter((x) => x.severity !== 'hoch')) {
          const b = sheet.blocks[p.blockNumber - 1]
          if (b) b.warnings = [...(b.warnings ?? []), `[KI-Hinweis] ${p.problem}`]
        }
        // Schreibraum (02.10.2026): Regel + Maße der Prüfrunde übernehmen – nur vergrößern
        sheet = antwortRaumAnwenden(sheet, answerSpace, schreibRegelFuerMeta(ws.meta))
        done++
      }
      // Vollständigkeit: tote Materialverweise, leeres Material, gleiche Reihenfolge in
      // Vergleichslisten. Läuft auf beiden Wegen – der Sparmodus tut dasselbe weiter oben.
      sheet = await repairSheet(ws, sheet, profil, opts.ai, step, label)
      zeige(i, sheet, 'Vollständigkeit geprüft')
      sheet = await mitFilmAbgleich(ws, sheet, profil, opts.ai, step, label)
      // Sprache nachmessen und bei Abweichung umschreiben lassen (Entscheidung der Lehrkraft: automatisch)
      sheet = await lesbarkeitAngleichen(meta, sheet, profil, stufe, opts.ai, (m) => step(`${label}: ${m}`))
      zeige(i, sheet, 'Sprache angeglichen')
      // Ankreuzfragen zu Texten: Blindprobe ohne Text, Lösbares neu fassen (01.10.2026)
      sheet = mitBereinigtenVerweisen(await mitBlindprobe(sheet, opts.ai, (m) => step(`${label}: ${m}`)))
      zeige(i, sheet, 'Ankreuzfragen geprüft')
      const sheetWarnings = localChecks(sheet, profil, ws.meta)
      if (sheetWarnings.length && sheet.blocks[0]) {
        sheet.blocks[0].warnings = [...(sheet.blocks[0].warnings ?? []), ...sheetWarnings.map((w) => `[Blatt] ${w.message}`)]
      }
      return sheet
    }),
    3
  )

  // Nachbesserungen erzeugen Bausteine neu – die Adresse des Videos geht dabei wieder verloren
  return mitHoertextVorlage(
    await mitHoerVokabular(
      await mitVerbAufgabe({ ...ws, meta: metaMitProtokoll(), sheets: expandObserverGroups(sheets.map((s) => setzeVideoAdresse(s, meta))) }, opts.ai),
      opts.ai
    )
  )
}

/**
 * Fertiger Hörtext aus der Hörtext-App (12.12.2026): Der erste Hörtext-Baustein jeder Fassung bekommt Skript, Stimmen,
 * Aufnahme und QR-Adresse der Vorlage (Kopie; die Kennung des Bausteins bleibt, die Aufgaben verweisen darauf).
 */
export function mitHoertextVorlage(ws: Worksheet): Worksheet {
  const v = ws.meta.hoertextVorlage
  if (!v) return ws
  const { hoertextVorlage: _v, ...meta } = ws.meta
  return {
    ...ws,
    meta,
    sheets: ws.sheets.map((s) => {
      const i = s.blocks.findIndex((b) => b.type === 'audio')
      if (i < 0) return s
      const blocks = [...s.blocks]
      blocks[i] = aufBaustein(s.blocks[i] as AudioBlock, v)
      return { ...s, blocks }
    })
  }
}

/**
 * Einen einzelnen Gliederungspunkt von der KI beschreiben lassen.
 *
 * Für den Knopf neben jedem Baustein: Die Lehrkraft legt Art, Anforderungsbereich, Operator,
 * Sozialform und Antwortform fest – die KI füllt nur, WAS darin stehen soll. Die Vorgaben
 * sind nicht verhandelbar, sonst wäre der Knopf ein Glücksspiel.
 */
export async function suggestOutlineItem(
  ws: Pick<Worksheet, 'meta' | 'sources'>,
  profile: LearnerProfile,
  outline: Outline,
  index: number,
  ai: AiCall,
  /** Änderungswunsch der Lehrkraft (27.09.2026): „anders gestalten", „umformulieren", „als Partnerarbeit" … */
  wunsch = ''
): Promise<{ purpose: string; operator: string }> {
  const item = outline.items[index]
  const umgebung = outline.items
    .map((it, i) => `${i === index ? '>>' : '  '} ${i + 1}. ${it.type}: ${it.purpose || '(dieser Baustein wird gerade beschrieben)'}`)
    .join('\n')
  const data = await ai<{ purpose?: string; operator?: string }>({
    system: systemPrompt(ws.meta, profile),
    user: [
      `Beschreibe NUR den mit >> markierten Gliederungspunkt (Nummer ${index + 1}) des folgenden Arbeitsblatts.`,
      taskContext(ws.meta, profile),
      `Titel: ${outline.title}`,
      `Lernziele: ${outline.learningGoals.join('; ')}`,
      umgebung,
      '',
      'VERBINDLICHE VORGABEN für diesen Baustein – ändere sie nicht:',
      `- Art des Bausteins: ${item.type}`,
      item.type === 'task' ? `- Anforderungsbereich: ${item.afb ?? 'II'}` : '',
      item.type === 'task' && item.operator ? `- Operator: ${item.operator}` : '',
      item.type === 'task' ? `- Sozialform: ${item.socialForm}` : '',
      item.type === 'task' ? `- Antwortform: ${item.answerKind}` : '',
      item.stars ? `- Niveaustufe: ${'*'.repeat(item.stars)}` : '',
      '',
      wunsch.trim()
        ? `ÄNDERUNGSWUNSCH der Lehrkraft (genau umsetzen, alles andere möglichst beibehalten): ${wunsch.trim()}${
            item.purpose.trim() ? `\nBisherige Beschreibung: ${item.purpose.trim()}` : ''
          }`
        : '',
      'Antworte mit „purpose": ein bis zwei Sätze, WAS dieser Baustein enthält bzw. verlangt – so genau, dass sich daraus das Blatt ausformulieren lässt. Er darf nicht wiederholen, was die anderen Bausteine schon leisten.',
      item.type === 'task' && !item.operator ? 'Nenne in „operator" den passenden Operator; sonst lasse das Feld leer.' : 'Lasse „operator" leer.',
      materialText(ws.sources)
    ]
      .filter(Boolean)
      .join('\n'),
    schemaName: 'outline_item',
    schema: obj({ purpose: str('Was dieser Baustein enthält bzw. verlangt (1–2 Sätze)'), operator: str('Operator der Aufgabe, sonst leer') })
  })
  return { purpose: String(data?.purpose ?? '').trim(), operator: String(data?.operator ?? '').trim() }
}

/**
 * Was am Platz des Bausteins hängt, bleibt beim Neu-Erzeugen erhalten (06.10.2026): das Seitenformat (von der
 * Lehrkraft gewählt immer, sonst nur, wenn die KI keins vorschlägt) und der erzwungene Seitenumbruch.
 */
export function layoutBehalten(old: WsBlock, neu: WsBlock): { seitenFormat?: SeitenFormat; seitenFormatFest?: boolean; pageBreakBefore?: boolean } {
  const format = old.seitenFormatFest ? old.seitenFormat : neu.seitenFormat ?? old.seitenFormat
  return {
    ...(format ? { seitenFormat: format } : {}),
    ...(old.seitenFormatFest ? { seitenFormatFest: true } : {}),
    ...(old.pageBreakBefore ? { pageBreakBefore: true } : {})
  }
}

// ---------- Einfüge-Baustein: eingefügten Inhalt mit KI optimieren (14.12.2026) ----------

export type OptimierZiel = 'aufgaben' | 'layout' | 'lerngruppe'
export const OPTIMIER_MAX = 30

export interface OptimierAuftrag {
  bausteine: WsBlock[]
  ziele: OptimierZiel[]
  /** freie Anweisung der Lehrkraft */
  anweisung: string
  nebenId: string
  versatz: number
  programm?: VorlagenProgramm
}

const OPTIMIER_SCHEMA = obj({
  hinweis: str('ein kurzer Satz für die Lehrkraft: was verändert wurde'),
  bausteine: arr(FLAT_BLOCK, `alle Bausteine in der Reihenfolge auf dem Blatt (höchstens ${OPTIMIER_MAX})`)
})

const ZIEL_TEXT: Record<OptimierZiel, string> = {
  aufgaben:
    'AUFGABEN ERKENNEN: Arbeitsaufträge im Text (nummeriert, mit Operator, Fragen) werden eigene Aufgaben-Bausteine (type task) mit passendem Antwortbereich (Linien, Lückentext, Ankreuzen, Zuordnen, Tabelle ausfüllen …), Operator fett, vollständige Lösung bzw. Erwartung; Teilaufgaben a), b) als parts. Materialtexte bleiben Text-Bausteine.',
  layout:
    'LAYOUT AUFRÄUMEN: zerrissene Zeilen und Silbentrennungen aus PDF zusammenfügen, doppelte Leerzeilen, Seitenzahlen, Kopf- und Fußzeilen entfernen; Überschriften als Titel, Merksätze und Definitionen als Merkkasten (infoBox), Tabellen als Tabelle. Inhalt und Wortlaut sonst NICHT verändern.',
  lerngruppe:
    'AN DIE LERNGRUPPE ANPASSEN: Sprache, Satzlänge und Schwierigkeit an Jahrgang und Niveau angleichen, Anrede wie im Blatt (du/Sie), schwierige Wörter in glossary erklären. Fachlich nichts weglassen.'
}

/**
 * Optimiert eingefügten Inhalt (Einfüge-Baustein) nach den gewählten Zielen und/oder einer freien Anweisung.
 * Bilder kann die KI nicht zurückgeben: Sie stehen als Kennung „B1", „B2" … im Auftrag; ein Bild-Baustein mit dieser
 * Kennung als description holt das Original zurück. Nicht genannte Bilder bleiben am Ende erhalten.
 */
export async function eingefuegtOptimieren(
  ws: Worksheet,
  sheet: Sheet,
  auftrag: OptimierAuftrag,
  profile: LearnerProfile,
  ai: AiCall
): Promise<{ hinweis: string; bausteine: WsBlock[] }> {
  const i = sheet.blocks.findIndex((b) => b.id === auftrag.nebenId)
  const stelle = i < 0 ? sheet.blocks.length : i + auftrag.versatz
  profile = profilFuerStufe(profile, stufeFuer(ws.meta, sheet.stars ?? null))
  const bilder = auftrag.bausteine.filter((b): b is ImageBlock => b.type === 'image')
  const kennung = new Map(bilder.map((b, k) => [b.id, `B${k + 1}`]))
  const vorher = auftrag.bausteine
    .map((b, n) =>
      b.type === 'image' ? `(${n + 1}) Bild [${kennung.get(b.id)}]${b.description ? `: ${b.description}` : ''}` : `(${n + 1}) ${describeBlock(b)}`
    )
    .join('\n')
  const data = await ai<any>({
    system: systemPrompt(ws.meta, profile),
    user: [
      'Die Lehrkraft hat Material in ihr Arbeitsblatt kopiert. Überarbeite es wie unten verlangt und gib ALLE Bausteine vollständig zurück (auch unveränderte).',
      `Eingefügtes Material:\n${vorher}`,
      ...auftrag.ziele.map((z) => ZIEL_TEXT[z]),
      auftrag.anweisung.trim() ? `Wunsch der Lehrkraft (genau umsetzen): ${auftrag.anweisung.trim()}` : '',
      bilder.length
        ? `Bilder: Ein Bild bleibt erhalten, wenn ein Baustein type=image mit description = seiner Kennung (z. B. „B1") an der gewünschten Stelle steht; caption darf ergänzt werden. Keine neuen Bilder erfinden.`
        : '',
      'Was nicht verlangt ist, bleibt wie es ist – Wortlaut von Quellen und Texten nie verfälschen, nichts hinzuerfinden.',
      pruefungsRegel(auftrag.programm),
      levelInstruction(ws.meta, sheet.stars ?? null, profile),
      taskContext(ws.meta, profile),
      stelle > 0 && sheet.blocks[stelle - 1] ? `Davor steht auf dem Blatt: ${describeBlock(sheet.blocks[stelle - 1])}` : '',
      'Für nicht benötigte Felder leere Werte verwenden.'
    ]
      .filter(Boolean)
      .join('\n\n'),
    schemaName: 'eingefuegt_optimieren',
    schema: OPTIMIER_SCHEMA
  })
  const rng = createRng(randomSeed())
  const nachKennung = new Map(bilder.map((b) => [kennung.get(b.id)!, b]))
  const benutzt = new Set<string>()
  const neu: WsBlock[] = []
  for (const roh of (Array.isArray(data?.bausteine) ? data.bausteine : []).slice(0, OPTIMIER_MAX)) {
    const k = String(roh?.description ?? roh?.title ?? '')
      .trim()
      .replace(/^\[|\]$/g, '')
      .toUpperCase()
    if (roh?.type === 'image') {
      const original = nachKennung.get(k)
      if (original && !benutzt.has(k)) {
        benutzt.add(k)
        neu.push({ ...original, ...(String(roh?.caption ?? '').trim() ? { caption: String(roh.caption).trim() } : {}) })
      }
      continue
    }
    const b = convertBlock(roh, rng, [], anredeFuerMeta(ws.meta))
    if (b && istPruefung(auftrag.programm) && NICHT_IN_PRUEFUNG.includes(b.type)) continue
    if (b) neu.push({ ...(istPruefung(auftrag.programm) ? b : ohnePunkte(b)), id: newId(), stars: sheet.stars ?? b.stars })
  }
  // Tabellen, die unverändert zurückkamen, behalten ihre verbundenen Zellen
  for (const [n, b] of neu.entries()) {
    if (b.type !== 'table') continue
    const alt = auftrag.bausteine.find((a): a is TableBlock => a.type === 'table' && Boolean(a.verbunden) && JSON.stringify(a.rows) === JSON.stringify(b.rows))
    if (alt) neu[n] = { ...b, verbunden: alt.verbunden }
  }
  for (const b of bilder) if (!benutzt.has(kennung.get(b.id)!)) neu.push(b)
  if (!neu.some((b) => b.type !== 'image')) throw new Error('Die KI hat keinen überarbeiteten Inhalt geliefert.')
  const umfeld = [...sheet.blocks.slice(0, stelle), ...neu, ...sheet.blocks.slice(stelle)]
  const bloecke = neu.map((b) => {
    const geprueft = b.type === 'image' ? b : mitAnredePruefung(b, { ...sheet, blocks: umfeld }, ws.meta)
    const befunde = aufgabeOhneInhalt(geprueft, umfeld)
    return befunde.length ? { ...geprueft, warnings: [...(geprueft.warnings ?? []), ...befunde.map((m) => `[Prüfung] ${m}`)] } : geprueft
  })
  return { hinweis: String(data?.hinweis ?? '').trim(), bausteine: bloecke }
}
