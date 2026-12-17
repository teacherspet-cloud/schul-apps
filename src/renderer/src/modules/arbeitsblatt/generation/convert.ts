/* eslint-disable @typescript-eslint/no-explicit-any */
import { gestaltetAus } from '../model/gestaltet'
import { lueckenAlsBeispiel } from '@shared/luecken'
import { nichtImTextBereinigen } from '../didactics/nichtImText'
import { tabelleZuGrossDaneben } from '../didactics/tabelleDaneben'
import { nurZeichenauftrag } from './zeichenauftrag'
import { lueckentextOhneDoppelte } from '@shared/luecken'
import { stufeAus } from '../../../shared/verstehen/stufen'
import { newId, Rng, shuffle } from '../../vokabeltest/model/random'
import type { Stars } from '../didactics/differentiation'
import { emptyAnswer } from '../model/factory'
import { sanitizeDiagram } from '../model/diagram'
import { konstruktionHoeheMm, sanitizeKonstruktion } from '../model/konstruktion'
import { anredeText, type Anrede } from '../../../shared/anrede'
import { korrigiereOperatorformen } from '@shared/operatoren/satzbau'
import { uhrLoesungText, zeitLesen, zeitText } from '@shared/uhrzeit'
import { uhrStilBereinigt, zeitNormiert, type UhrStil } from '@shared/uhrBilder'
import { ohneQuellenVorsatz } from '@shared/quellenVorsatz'
import { defaultAxes, gridDefaults, sanitizeAxes } from '../model/grid'
import type {
  Afb,
  Answer,
  AnswerKind,
  GridKind,
  ImageRole,
  InfoVariant,
  LanguageSkill,
  Outline,
  OutlineItem,
  ScaffoldVariant,
  SocialForm,
  TaskBrief,
  WsBlock,
  WsBlockType
} from '../model/types'
import {
  ANSWER_KINDS,
  BLOCK_TYPES,
  GRID_KIND_IDS,
  IMAGE_FUNCTION_IDS,
  IMAGE_ROLES,
  LANGUAGE_SKILLS,
  SOCIAL_FORMS,
  VIDEO_KIND_IDS,
  VIEWING_PHASE_IDS
} from './schemas'
import { standardBildbreite, type ImageFunction } from '../didactics/imageDesign'
import { bereinigeKennung, bereinigeVerweise, MATERIAL_TYPES, wandleTexte } from '../didactics/integrity'
import { satzanfaengeNachbessern } from '../didactics/redeeinleitung'
import type { VideoKind, ViewingPhase } from '../didactics/videoTasks'

/** Wörter je Minute beim Vorlesen eines Hörtextes (deutlich artikulierte Standardsprache). */
const WORDS_PER_MINUTE = 130

export function estimateSeconds(transcript: string): number {
  const words = transcript.split(/\s+/).filter(Boolean).length
  return Math.round((words / WORDS_PER_MINUTE) * 60)
}

function convertBrief(b: any): TaskBrief {
  return {
    situation: satzbau(text(b?.situation)),
    audience: text(b?.audience),
    textType: text(b?.textType),
    purpose: text(b?.purpose),
    words: Math.max(0, Math.min(1200, Number(b?.words) || 0)),
    points: strings(b?.points),
    // Leere Spalten fallen weg: Eine Tabelle mit einer Überschrift und nichts darunter
    // sähe auf dem Blatt aus wie ein Fehler.
    notes: (Array.isArray(b?.notes) ? b.notes : [])
      .map((s: any) => ({ title: text(s?.title), items: strings(s?.items), prompts: strings(s?.prompts) }))
      .filter((s: { title: string; items: string[]; prompts: string[] }) => s.items.length || s.prompts.length),
    form: strings(b?.form),
    criteria: strings(b?.criteria),
    expected: (Array.isArray(b?.expected) ? b.expected : [])
      .map((e: any) => ({
        aspect: text(e?.aspect),
        criterion: text(e?.criterion),
        examples: strings(e?.examples),
        points: Math.max(0, Math.min(100, Number(e?.points) || 0))
      }))
      .filter((e: { aspect: string; criterion: string }) => e.aspect || e.criterion),
    model: text(b?.model)
  }
}

const pick = <T extends string>(value: any, allowed: readonly string[], fallback: T): T => (allowed.includes(value) ? (value as T) : fallback)
const text = (v: any): string => (typeof v === 'string' ? v : '')

/** Von der KI selbst geschriebene Zeilennummern („1 …“, „2 …“) entfernen – die App nummeriert die Zeilen. */
export function stripManualLineNumbers(body: string): string {
  const lines = body.split('\n')
  const numbered = lines.filter((l) => l.trim())
  if (numbered.length < 2) return body
  let expected = 1
  for (const l of numbered) {
    const m = /^\s*(\d{1,3})[\s.:)]\s*/.exec(l)
    if (!m || Number(m[1]) !== expected) return body
    expected++
  }
  return lines.map((l) => l.replace(/^\s*\d{1,3}[\s.:)]\s*/, '')).join('\n')
}
const strings = (v: any): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : [])
const starsOf = (v: any): Stars | undefined => (v === 1 || v === 2 || v === 3 ? v : undefined)
const afbOf = (v: any): Afb | undefined => (v === 'I' || v === 'II' || v === 'III' ? v : undefined)
/**
 * Punkte, wie die KI sie geliefert hat – ganzzahlig und nie negativ.
 *
 * Bis Paket 6 (25.09.2026) stand hier fest `points: 0`. Das passte zum Arbeitsblatt (dort
 * „Immer 0"), aber LZK und Klassenarbeit verlangen ausdrücklich Punkte je Aufgabe – und
 * verloren sie auf diesem gemeinsamen Weg. Was ein Modul mit den Punkten macht, entscheidet
 * es selbst (Arbeitsblatt setzt sie wieder auf 0, `ohnePunkte` in generate.ts).
 */
export const punkteOf = (v: any): number => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function convertOutline(data: any): Outline {
  return {
    title: text(data?.title),
    learningGoals: strings(data?.learningGoals),
    minutes: Number(data?.minutes) || 45,
    teacherNote: text(data?.teacherNote),
    ...(text(data?.ueberthema).trim() ? { ueberthema: text(data?.ueberthema).trim().slice(0, 80) } : {}),
    ...(typeof data?.schrittweise === 'boolean' ? { schrittweise: data.schrittweise, schrittweiseGrund: text(data?.schrittweiseGrund).trim().slice(0, 240) } : {}),
    items: (Array.isArray(data?.items) ? data.items : []).map((it: any): OutlineItem => ({
      id: newId(),
      type: pick<WsBlockType>(it.type, BLOCK_TYPES, 'task'),
      purpose: text(it.purpose),
      afb: afbOf(it.afb),
      operator: text(it.operator),
      socialForm: pick<SocialForm>(it.socialForm, SOCIAL_FORMS, 'EA'),
      stars: starsOf(it.stars),
      answerKind: pick<AnswerKind>(it.answerKind, ANSWER_KINDS, 'lines')
    }))
  }
}

/** Antwortbereich übernehmen und Reihenfolgen mischen, damit die Lösung nicht an der Position erkennbar ist. */
export function convertAnswer(a: any, rng: Rng): Answer {
  const out = emptyAnswer(pick<AnswerKind>(a?.kind, ANSWER_KINDS, 'lines'))
  out.count = Math.max(0, Math.min(30, Number(a?.count) || (out.kind === 'grid' ? 6 : 3)))
  out.heightMm = Math.max(10, Math.min(200, Number(a?.heightMm) || 40))
  // Doppeltes an der Lücke aus der Lösung („to [[to reward]]“ → „to [[reward]]“, 02.10.2026)
  out.gapText = lueckentextOhneDoppelte(text(a?.gapText))
  out.labels = strings(a?.labels)
  // Beschriftungsliste (26.11.2026, Befund „Gradnetz", Aufgabe 1a): 6 Begriffe, aber nur 3 nummerierte Linien – mindestens eine Linie je Begriff
  if (out.kind === 'labels' && out.labels.length > out.count) out.count = Math.min(30, out.labels.length)
  // Zeichenfläche mit Achsen: bereinigt, damit Bereich und Schrittweite brauchbar sind
  if (out.kind === 'diagram') {
    const roh = a?.diagram ?? {}
    const ev = Array.isArray(roh?.timeline?.events)
      ? roh.timeline.events.map((e: any) => ({ ...e, level: typeof e?.level === 'number' && e.level >= 0 ? e.level : undefined }))
      : []
    out.diagram = sanitizeDiagram({ ...roh, timeline: { ...(roh?.timeline ?? {}), events: ev } })
  }
  // Kästchen bzw. freie Fläche: Musterkonstruktion fürs Lösungsblatt (02.12.2026)
  if (out.kind === 'grid' || out.kind === 'space') {
    const k = sanitizeKonstruktion(a?.konstruktion)
    if (k) {
      out.konstruktion = k
      // Platz für die Figur in Originalgröße – die Lernenden zeichnen sie so groß
      if (out.kind === 'space') out.heightMm = Math.max(out.heightMm, konstruktionHoeheMm(k))
      else out.count = Math.max(out.count, Math.ceil(konstruktionHoeheMm(k) / 5))
    }
  }
  switch (out.kind) {
    case 'matching': {
      const left = strings(a?.left)
      const right = strings(a?.right)
      const pairs: number[] = Array.isArray(a?.pairs) ? a.pairs.map(Number) : []
      const order = shuffle(
        right.map((_, i) => i),
        rng
      )
      out.left = left
      out.right = order.map((i) => right[i])
      out.pairs = left.map((_, i) => order.indexOf(pairs[i] ?? -1))
      break
    }
    case 'multipleChoice': {
      const options = strings(a?.options)
      const correct: number[] = Array.isArray(a?.correct) ? a.correct.map(Number) : []
      const order = shuffle(
        options.map((_, i) => i),
        rng
      )
      out.options = order.map((i) => options[i])
      out.correct = correct.map((c) => order.indexOf(c)).filter((c) => c >= 0)
      break
    }
    case 'trueFalse':
      out.statements = (Array.isArray(a?.statements) ? a.statements : []).map((s: any) => ({ text: text(s?.text), isTrue: Boolean(s?.isTrue) }))
      break
    case 'ordering': {
      out.items = strings(a?.items)
      let order = shuffle(
        out.items.map((_, i) => i),
        rng
      )
      // Nie die richtige Reihenfolge anzeigen
      if (order.length > 1 && order.every((v, i) => v === i)) order = [...order.slice(1), order[0]]
      out.displayOrder = order
      break
    }
    case 'tableFill':
      out.headers = strings(a?.headers)
      out.rows = (Array.isArray(a?.rows) ? a.rows : []).map((r: any) => (Array.isArray(r) ? r.map(text) : []))
      out.solutionRows = (Array.isArray(a?.solutionRows) ? a.solutionRows : []).map((r: any) => (Array.isArray(r) ? r.map(text) : []))
      break
  }
  return out
}

/**
 * Seitliche Anordnung aus der KI-Antwort.
 *
 * „auto" und alles Unbekannte bleiben leer – dann entscheidet die App wie bisher nach der
 * Rolle des Bildes. Nur eine ausdrückliche Angabe wird übernommen.
 */
/**
 * Operatoren in korrekter Satzstellung (01.10.2026): KI-Ausgaben wie „Zusammenfassen Sie anhand
 * von M1 …" werden zu „Fassen Sie anhand von M1 … zusammen" – nur die Stellung, nie der Inhalt.
 * Gilt für jede Erzeugung, Überarbeitung und Reparatur, weil alle über convertBlock laufen.
 */
const satzbau = (t: string): string => korrigiereOperatorformen(t).text

const seite = (v: unknown): 'left' | 'right' | 'none' | undefined => (v === 'left' || v === 'right' || v === 'none' ? v : undefined)

export function convertBlock(
  b: any,
  rng: Rng,
  images: { index: number; dataUrl: string; fileName: string }[],
  /** Anrede der Lernenden – nur für feste Texte, die die App selbst einsetzt (Paket 8b) */
  anrede: Anrede = 'du'
): WsBlock | null {
  const roh = convertBlockRoh(b, rng, images, anrede)
  if (!roh) return null
  // Verweise in allen Texten in derselben Schreibweise wie die Kennungen (25.10.2026): „M{kräfteverhältnis}" → „M{kraefteverhaeltnis}"
  const block = wandleTexte(roh, bereinigeVerweise) as WsBlock
  /*
   * Bild mit Schildern am Rand (25.10.2026, Befund „Stellungskrieg": 48 px breit neben der Aufgabe): Die Schilderspalten
   * brauchen 2 × 26 mm – neben der Aufgabe oder bei 45 % Breite bleibt vom Bild nichts übrig. Deshalb volle Breite,
   * nie daneben.
   */
  if (block.type === 'image' && block.labels?.some((l) => !l.inline)) {
    const { side: _s, ...ohneSeite } = block
    return { ...ohneSeite, widthPercent: 100 }
  }
  // Satzanfänge: redeeinleitendes Verb im Indikativ (26.10.2026, didactics/redeeinleitung.ts)
  if (block.type === 'phrases') return satzanfaengeNachbessern(block)
  return block
}

function convertBlockRoh(b: any, rng: Rng, images: { index: number; dataUrl: string; fileName: string }[], anrede: Anrede): WsBlock | null {
  const id = newId(rng)
  const type = pick<WsBlockType>(b?.type, BLOCK_TYPES, 'task')
  const stars = starsOf(b?.stars)
  // Kennung für Verweise („M{zeitleiste}") – nur bei Material, bereinigt auf Kleinbuchstaben, Ziffern und Bindestrich
  const ref = MATERIAL_TYPES.includes(type) ? bereinigeKennung(String(b?.ref ?? '')) : ''
  // Seitenformat ab diesem Baustein (06.10.2026) – die Prüfung nach Maßen (model/seitenformat.ts) korrigiert offensichtliche Fehlgriffe
  const seitenFormat = b?.pageFormat === 'landscape' ? 'quer' : b?.pageFormat === 'portrait' ? 'hoch' : undefined
  const base = { id, ...(stars ? { stars } : {}), ...(ref ? { ref } : {}), ...(seitenFormat ? { seitenFormat: seitenFormat as 'quer' | 'hoch' } : {}) }
  switch (type) {
    case 'learningGoals':
      return { ...base, type, title: text(b.title) || anredeText('lernziele', anrede), goals: strings(b.items) }
    case 'infoBox':
      return {
        ...base,
        type,
        variant: pick<InfoVariant>(b.variant, ['merke', 'definition', 'beispiel', 'wissen', 'regel'], 'merke'),
        title: text(b.title),
        body: text(b.body)
      }
    case 'text':
      return {
        ...base,
        type,
        title: text(b.title),
        body: stripManualLineNumbers(text(b.body)),
        lineNumbers: Boolean(b.lineNumbers),
        /*
         * Materialkopf nur, wenn die KI wenigstens eine Angabe geliefert hat. Ein leerer
         * Kopf wäre schlimmer als keiner: Er behauptet eine Quelle, ohne sie auszuweisen.
         */
        ...(text(b.sourceAuthor) || text(b.sourceDate) || text(b.sourceTextType)
          ? {
              sourceHeader: {
                author: text(b.sourceAuthor),
                date: text(b.sourceDate),
                textType: text(b.sourceTextType),
                found: text(b.source)
              }
            }
          : {}),
        source: ohneQuellenVorsatz(text(b.source)),
        // Einleitungssatz über dem Text (01.10.2026) – nur, wenn die KI einen geliefert hat
        ...(text(b.intro) ? { intro: text(b.intro) } : {}),
        glossary: (Array.isArray(b.glossary) ? b.glossary : [])
          .filter((g: any) => text(g?.term))
          .map((g: any) => ({ term: text(g.term), explanation: text(g.explanation) }))
      }
    case 'image': {
      const img = images.find((i) => i.index === Number(b.sourceImageIndex))
      const role = pick<ImageRole>(b.imageRole, IMAGE_ROLES, 'material')
      const fn = pick<ImageFunction>(b.imageFunction, IMAGE_FUNCTION_IDS, 'repraesentation')
      const side = seite(b.blockSide)
      return {
        ...base,
        type,
        description: text(b.imageDescription),
        // Bildunterschriften sind einfacher Text (ohne **fett**)
        caption: text(b.title).split('**').join(''),
        // Breite nach Funktion (didactics/imageDesign.ts): Ein Schema oder eine Zeitleiste braucht die ganze Blattbreite
        widthPercent: standardBildbreite(fn, role, side),
        ...(!img && text(b.imageSearch) ? { search: text(b.imageSearch) } : {}),
        ...(!img && b.imageIsSource ? { original: true } : {}),
        role,
        ...(side ? { side } : {}),
        fn,
        // Beschriftungen direkt am Bildteil; Werte außerhalb 0–100 wären unbrauchbar
        ...(Array.isArray(b.imageLabels) && b.imageLabels.length
          ? {
              labels: b.imageLabels
                .filter((l: any) => text(l?.text) && Number.isFinite(Number(l?.x)) && Number.isFinite(Number(l?.y)))
                .slice(0, 8)
                .map((l: any) => ({
                  id: newId(rng),
                  text: text(l.text),
                  x: Math.min(100, Math.max(0, Math.round(Number(l.x)))),
                  y: Math.min(100, Math.max(0, Math.round(Number(l.y)))),
                  ...(l.blank ? { blank: true } : {})
                }))
            }
          : {}),
        ...(!img && Array.isArray(b.imageItems) && b.imageItems.length > 1
          ? {
              items: b.imageItems
                .filter((it: any) => text(it?.description) || text(it?.search))
                .slice(0, 8)
                .map((it: any) => ({
                  id: newId(rng),
                  caption: text(it.caption).split('**').join(''),
                  description: text(it.description),
                  search: text(it.search) || undefined
                })),
              widthPercent: 100
            }
          : {}),
        ...(img ? { image: { dataUrl: img.dataUrl, source: 'material' as const, credit: img.fileName } } : {})
      }
    }
    case 'phrases':
      return {
        ...base,
        type,
        title: text(b.title) || 'Useful phrases',
        hint: text(b.body),
        // Gruppen nach Sprachhandlung; leere Einträge fallen weg
        groups: (Array.isArray(b.phraseGroups) ? b.phraseGroups : [])
          .map((g: any) => ({
            label: text(g?.label),
            items: (Array.isArray(g?.items) ? g.items : [])
              .filter((it: any) => text(it?.text))
              .map((it: any) => ({ text: text(it.text), german: text(it.german) }))
          }))
          .filter((g: { items: unknown[] }) => g.items.length)
      }
    case 'task': {
      const antwort0 = convertAnswer(b.answer, rng)
      // Zeichenfläche: nur der Zeichenauftrag – kein angehängtes „… und erkläre …" (zeichenauftrag.ts)
      // Lückenschreibweise im Beispiel der Anweisung → ausgefülltes Beispiel (28.11.2026)
      const anweisung0 = lueckenAlsBeispiel(satzbau(text(b.instruction)))
      // „Not in the text" (03.11.2026, didactics/nichtImText.ts): Belegzelle in jeder Zeile, klare Anweisung
      const nit = antwort0?.kind === 'tableFill' ? nichtImTextBereinigen(antwort0, anweisung0) : null
      const answer = nit ? nit.answer : antwort0
      const anweisung = nit ? nit.anweisung : anweisung0
      return {
        ...base,
        type,
        instruction: answer?.kind === 'diagram' && !(Array.isArray(b.parts) && b.parts.length) ? nurZeichenauftrag(anweisung) : anweisung,
        operator: text(b.operator),
        afb: afbOf(b.afb),
        afbReason: text(b.afbReason),
        socialForm: pick<SocialForm>(b.socialForm, SOCIAL_FORMS, 'EA'),
        minutes: Number(b.minutes) || 0,
        points: punkteOf(b.points),
        solution: mcLoesung(answer, text(b.solution)),
        answer,
        parts: (Array.isArray(b.parts) ? b.parts : [])
          .filter((p: any) => text(p?.instruction))
          .map((p: any) => ({
            id: newId(rng),
            instruction: satzbau(text(p.instruction)),
            ...((): { answer: ReturnType<typeof convertAnswer>; solution: string } => {
              const antwort = convertAnswer(p.answer, rng)
              return { answer: antwort, solution: mcLoesung(antwort, text(p.solution)) }
            })(),
            ...(stufeAus(p.stufe) ? { stufe: stufeAus(p.stufe) } : {}),
            ...(stufeAus(p.stufe) && text(p.stufeGrund) ? { stufeGrund: text(p.stufeGrund) } : {}),
            ...uhrTeil(p, b.uhren)
          })),
        ...(stufeAus(b.stufe) ? { stufe: stufeAus(b.stufe) } : {}),
        ...(stufeAus(b.stufe) && text(b.stufeGrund) ? { stufeGrund: text(b.stufeGrund) } : {}),
        ...(b.skill && LANGUAGE_SKILLS.includes(b.skill) ? { skill: b.skill as LanguageSkill } : {}),
        ...(b.viewingPhase && VIEWING_PHASE_IDS.includes(b.viewingPhase) ? { viewingPhase: b.viewingPhase as ViewingPhase } : {}),
        ...(text(b.observerGroup) ? { observerGroup: text(b.observerGroup).toUpperCase().slice(0, 2) } : {}),
        ...(text(b.timecode) ? { timecode: text(b.timecode) } : {}),
        ...(b.brief ? { brief: convertBrief(b.brief) } : {}),
        ...uhrenReihe(b.uhren)
      }
    }
    case 'scaffold':
      return {
        ...base,
        type,
        variant: pick<ScaffoldVariant>(b.variant, ['tipp', 'satzanfaenge', 'wortspeicher', 'hilfekarten'], 'tipp'),
        title: text(b.title) || 'Hilfe',
        items: strings(b.items)
      }
    case 'table':
      return {
        ...base,
        type,
        title: text(b.title),
        headers: strings(b.headers),
        rows: (Array.isArray(b.rows) ? b.rows : []).map((r: any) => (Array.isArray(r) ? r.map(text) : [])),
        // Daneben nur, wenn die Tabelle schmal genug bleibt (03.11.2026, didactics/tabelleDaneben.ts)
        ...(seite(b.blockSide) && !tabelleZuGrossDaneben({ title: text(b.title), headers: strings(b.headers), rows: (Array.isArray(b.rows) ? b.rows : []).map((r: any) => (Array.isArray(r) ? r.map(text) : [])) })
          ? { side: seite(b.blockSide) }
          : {})
      }
    case 'workspace':
      return {
        ...base,
        type,
        kind: pick(b.variant, ['lines', 'grid', 'blank'], 'lines'),
        heightMm: Math.max(15, Math.min(200, Number(b.heightMm) || 40)),
        label: text(b.title)
      }
    case 'illustration':
      // Setzt nur die App (Maskottchen), nie die KI
      return null
    case 'grid': {
      const kind = pick<GridKind>(b.variant, GRID_KIND_IDS, 'karo')
      const preset = gridDefaults(kind)
      // Zeitleiste als Material (27.09.2026): die App zeichnet sie aus den Daten – kein KI-Bild, kein Platzhalter
      const zeitleiste = b.variant === 'zeitleiste' || (Array.isArray(b.timeline?.events) && b.timeline.events.length > 0)
      const diagram = zeitleiste ? sanitizeDiagram({ kind: 'zeitleiste', heightMm: Number(b.heightMm) || undefined, timeline: b.timeline }) : undefined
      return {
        ...base,
        type,
        kind,
        title: text(b.title),
        caption: text(b.body),
        cellMm: Math.max(1, Math.min(10, Number(b.cellMm) || preset.cellMm)),
        heightMm: diagram
          ? diagram.heightMm
          : Math.max(
              Math.max(20, Math.min(220, Number(b.heightMm) || preset.heightMm)),
              // Figur bzw. Musterkonstruktion in Originalgröße (02.12.2026): die Fläche wächst, die Figur schrumpft nicht
              ...[sanitizeKonstruktion(b.figur), sanitizeKonstruktion(b.konstruktion)].filter(Boolean).map((k) => konstruktionHoeheMm(k!))
            ),
        axes: sanitizeAxes({ ...defaultAxes(kind), ...(b.axes ?? {}) }, kind),
        ...(diagram && diagram.timeline.events.length ? { diagram } : {}),
        // Zeichenfläche, auf der konstruiert wird: Musterkonstruktion fürs Lösungsblatt (02.12.2026)
        ...(!diagram && sanitizeKonstruktion(b.konstruktion) ? { konstruktion: sanitizeKonstruktion(b.konstruktion) } : {}),
        // Vorgegebene Figur als Material (z. B. eine fehlerhafte Konstruktion zum Beurteilen)
        ...(!diagram && sanitizeKonstruktion(b.figur) ? { figur: sanitizeKonstruktion(b.figur) } : {})
      }
    }
    case 'audio': {
      const script = text(b.body)
      return {
        ...base,
        type,
        title: text(b.title) || 'Hörtext',
        textType: text(b.variant) || 'Interview',
        transcript: script,
        speakers: (Array.isArray(b.speakers) ? b.speakers : [])
          .filter((s: any) => text(s?.name))
          .slice(0, 4)
          .map((s: any) => ({ id: newId(rng), name: text(s.name), voiceId: '', voiceName: '' })),
        plays: Math.max(1, Math.min(3, Number(b.plays) || 2)),
        beforeListening: text(b.instruction),
        seconds: estimateSeconds(script)
      }
    }
    case 'video':
      return {
        ...base,
        type,
        title: text(b.title) || 'Film',
        kind: pick<VideoKind>(b.videoKind, VIDEO_KIND_IDS, 'lernvideo'),
        sourceTitle: text(b.videoTitle),
        url: text(b.videoUrl),
        platform: text(b.videoPlatform),
        // Suchbegriffe nur, wenn keine Adresse genannt wurde – sonst wären sie überflüssig
        ...(!text(b.videoUrl) && Array.isArray(b.videoSearchTerms) && b.videoSearchTerms.length
          ? {
              searchTerms: (b.videoSearchTerms as unknown[])
                .map((t) => text(t as string))
                .filter(Boolean)
                .slice(0, 4)
            }
          : {}),
        minutes: Math.max(0, Number(b.videoMinutes) || 0),
        section: text(b.videoSection),
        summary: text(b.body),
        beforeViewing: text(b.instruction),
        plays: Math.max(1, Math.min(3, Number(b.plays) || 1)),
        teacherNote: text(b.videoTeacherNote)
      }
    case 'selfCheck':
      return {
        ...base,
        type,
        title: text(b.title) || 'Das kann ich jetzt',
        statements: strings(b.items),
        format: pick(b.variant, ['smileys', 'ampel', 'kompetenzraster'], 'smileys')
      }
    case 'divider':
      return { ...base, type, title: text(b.title) }
    case 'gestaltet': {
      // Freier Baustein (14.12.2026) – nur aus „Eigener Baustein mit KI …" (generate.ts, eigenerBaustein)
      const g = gestaltetAus(b)
      return g ? { ...g, ...base, type } : null
    }
    case 'protocol':
      // Platzhalter: Die App setzt das Protokoll aus dem ausgearbeiteten Versuch ein (setzeVersuchEin)
      return { ...base, type, title: text(b.title) || 'Versuchsprotokoll', art: 'versuch', stufe: 'offen', stil: 'praesens', abschnitte: [] }
    case 'escape':
      // Escape Room (17.12.2026): entsteht nur im eigenen Weg (generation/escapeBlatt.ts) – Kette und Codes setzt die App
      return null
    case 'diktat':
      // Diktat (26.11.2026): entsteht im eigenen Weg (generation/diktatBlatt.ts); hier nur ein lesbarer Rückfall
      return {
        ...base,
        type,
        title: text(b.title) || 'Diktat',
        form: 'klassisch',
        text: text(b.text ?? b.body),
        phaenomene: [],
        zielwoerter: [],
        kommasDiktiert: false,
        zaehlart: 'isb',
        sechsAbProzent: 10
      }
  }
}

/**
 * Musterlösung bei Multiple Choice (08.10.2026): Die Optionen werden gemischt, Buchstaben in der Lösung der KI
 * („a) Regen“) stimmen danach nicht mehr – die Lösung wird aus den gemischten Optionen neu geschrieben.
 */
function mcLoesung(antwort: unknown, loesung: string): string {
  const a = antwort as { kind?: string; options?: string[]; correct?: number[] } | undefined
  if (a?.kind !== 'multipleChoice' || !a.options?.length || !a.correct?.length) return loesung
  return a.correct.map((c) => `${String.fromCharCode(97 + c)}) ${a.options![c]}`).join(', ')
}

/**
 * Uhrzeit (08.12.2026, abgestimmt: „per Programm, mit gezeichneter Uhr"): Die App zeichnet die Uhr der Teilaufgabe und
 * rechnet die Lösung selbst aus – die der KI wird ersetzt (sie verwechselt gern past/to).
 */
function uhrTeil(p: any, reihe?: unknown): { uhr?: string; uhrStil?: UhrStil; solution?: string } {
  const roh = zeitNormiert(text(p?.uhr))
  const z = zeitLesen(roh)
  if (!z) return {}
  const stil = uhrStilBereinigt({ art: p?.uhrArt, leer: p?.uhrLeer, ohneZiffern: p?.uhrOhneZiffern, hilfe: p?.uhrHilfe, h24: p?.uhr24 })
  // Analog zählen 12 Stunden – „15:15" wird dort „3:15"
  const uhr = stil.h24 ? roh : zeitText(z)
  // Zuordnen zur Uhrenreihe: der Buchstabe der Uhr mit derselben Uhrzeit
  const k = (uhrenReihe(reihe).uhren ?? []).findIndex((x) => {
    const y = zeitLesen(x.zeit)
    return y && y.h === z.h && y.m === z.m
  })
  const buchstabe = k >= 0 ? `${String.fromCharCode(65 + k)}: ` : ''
  return { uhr, ...(Object.keys(stil).length ? { uhrStil: stil } : {}), solution: `${buchstabe}${uhrLoesungText(z, stil.leer ? uhr : undefined)}` }
}

/** Uhrenreihe als Material (08.12.2026) */
function uhrenReihe(roh: unknown): { uhren?: { zeit: string; stil: UhrStil }[] } {
  const l = (Array.isArray(roh) ? roh : [])
    .map((x: any) => {
      const stil = { ...uhrStilBereinigt(x), leer: undefined }
      const zeit = zeitNormiert(text(x?.zeit))
      const z = zeitLesen(zeit)
      return z ? { zeit: stil.h24 ? zeit : zeitText(z), stil: JSON.parse(JSON.stringify(stil)) as UhrStil } : null
    })
    .filter((x): x is { zeit: string; stil: UhrStil } => Boolean(x))
    .slice(0, 12)
  return l.length ? { uhren: l } : {}
}
