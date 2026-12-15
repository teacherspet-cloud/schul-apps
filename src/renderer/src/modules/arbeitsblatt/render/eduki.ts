/**
 * eduki-Funktionen (15.12.2026, abgestimmt mit der Lehrkraft; nur für freigeschaltete Konten, server/eduki.ts).
 *
 * Grundlage: AGB von eduki (Teil IV, Stand 07/2025) und die Hilfe-Artikel zu Quellen, Schriften und CC-Lizenzen –
 * vollständiges Quellenverzeichnis (Bilder, Texte, Schriften mit Name und Link, Werkzeuge; Eigenes „selbst erstellt"),
 * Bilder kommerziell nutzbar, keine CC-Lizenz mit NC, Personen nur mit Einwilligung, beim Hochladen Titel,
 * Beschreibung, Schlagworte, Fach, höchstens zwei Klassenstufen, Materialtyp, Schulform und Bundesland.
 * Dazu die EU-KI-Verordnung (Art. 50, ab 02.08.2026): realistisch wirkende KI-Bilder sichtbar kennzeichnen.
 *
 * Reine Funktionen: Prüfung, Steckbrief und die Kennzeichnung am Bild – Vorschau, PDF und Word nutzen dieselben.
 */
import { LAENDER } from '@shared/schulformen'
import { plainText } from '../../../shared/richtext/parse'
import type { ImageRef, Worksheet, WsBlock } from '../model/types'
import { ueberthemaVon } from '../../../shared/ueberthema'

/** Alle Bilder eines Bausteins, auch in gestalteten und eingefügten Bausteinen (jedes Objekt mit Bilddaten und Herkunft) */
export function bilderIn(wert: unknown, aus: ImageRef[] = [], tiefe = 0): ImageRef[] {
  if (!wert || typeof wert !== 'object' || tiefe > 12) return aus
  if (Array.isArray(wert)) {
    for (const x of wert) bilderIn(x, aus, tiefe + 1)
    return aus
  }
  const o = wert as Record<string, unknown>
  if (typeof o.dataUrl === 'string' && typeof o.source === 'string') aus.push(o as unknown as ImageRef)
  for (const [k, v] of Object.entries(o)) if (k !== 'versions' && k !== 'dataUrl') bilderIn(v, aus, tiefe + 1)
  return aus
}

/**
 * Wirkt ein KI-Bild realistisch (Foto, Porträt, Person)? Die Prüfung warnt dann vor Ähnlichkeit mit echten Personen.
 * Gekennzeichnet sind ohnehin alle KI-Bilder sichtbar am Bild (Zeichen „KI", Word „(KI-erzeugt)", seit 2025/26).
 */
export function realistischesKiBild(img: ImageRef | undefined): boolean {
  if (img?.source !== 'ai') return false
  const p = (img.aiPrompt ?? '').toLowerCase()
  if (/illustration|cartoon|comic|zeichnung|gezeichnet|vektor|vector|clipart|piktogramm|icon|skizze|aquarell|flat/.test(p)) return false
  return /foto|photo|realisti|porträt|portrait|gesicht|face|person|mensch|man\b|woman|frau\b|mann\b|kind\b|child|people|leute|schauspiel|actor|actress/.test(p)
}

export type EdukiStufe = 'fehler' | 'warnung' | 'hinweis'
export interface EdukiBefund {
  stufe: EdukiStufe
  text: string
  blockId?: string
}

const NC = /\bNC\b|non[- ]?commercial|nicht[- ]?kommerziell/i
const SCHULBUCH =
  /\b(klett|cornelsen|westermann|diesterweg|schroedel|buchner|green line|access\b|camden town|découvertes|à plus|¡apúntate|prima nova|campus|schulbuch|lehrwerk)/i

/** Prüfung vor dem Export für eduki – Fehler verhindern die Freigabe sicher, Warnungen wahrscheinlich, Hinweise helfen */
export function edukiPruefung(ws: Worksheet, autorName: string): EdukiBefund[] {
  const aus: EdukiBefund[] = []
  const m = ws.meta
  if (!m.quellenanhang) aus.push({ stufe: 'fehler', text: 'Das Quellenverzeichnis ist aus – eduki verlangt eines. Im eduki-Modus wird es mitgedruckt.' })
  if (!autorName.trim()) aus.push({ stufe: 'warnung', text: 'Kein Name für Veröffentlichungen eingetragen – der Urhebervermerk bleibt ohne Namen.' })
  for (const sheet of ws.sheets) {
    for (const b of sheet.blocks) {
      const name = blockName(b)
      for (const img of bilderIn(b)) {
        const lizenz = img.citation?.license ?? ''
        const nachweis = `${lizenz} ${img.credit ?? ''}`
        if (NC.test(nachweis))
          aus.push({
            stufe: 'fehler',
            text: `${name}: Bild mit nicht-kommerzieller Lizenz (${lizenz || 'NC'}) – auf eduki nicht erlaubt. Bitte ersetzen.`,
            blockId: b.id
          })
        else if (['openverse', 'wikimedia', 'pixabay'].includes(img.source) && !lizenz && !img.credit?.trim())
          aus.push({ stufe: 'warnung', text: `${name}: Bild aus dem Netz ohne Lizenzangabe – Urheber, Titel/Link und Lizenz ergänzen.`, blockId: b.id })
        else if (img.source === 'material' && !img.credit?.trim() && !img.citation)
          aus.push({
            stufe: 'warnung',
            text: `${name}: Bild aus einem Material ohne Herkunft – nur verwenden, wenn es kommerziell genutzt werden darf.`,
            blockId: b.id
          })
        if (realistischesKiBild(img))
          aus.push({
            stufe: 'hinweis',
            text: `${name}: realistisch wirkendes KI-Bild (am Bild als KI gekennzeichnet). Ähnelt es einer echten Person (z. B. einem Schauspieler), lieber eine Zeichnung verwenden – eduki verlangt bei Personen deren Einwilligung.`,
            blockId: b.id
          })
      }
      if (b.type === 'text') {
        const quelle = `${b.source ?? ''} ${b.sourceHeader?.found ?? ''}`
        if (SCHULBUCH.test(quelle))
          aus.push({ stufe: 'fehler', text: `${name}: Text aus einem Schulbuch – darf nicht verkauft werden. Eigenen Text verwenden.`, blockId: b.id })
        else if (b.sourceHeader?.author?.trim() && !plainText(quelle).trim())
          aus.push({ stufe: 'warnung', text: `${name}: fremder Text ohne Fundstelle – Quelle ergänzen (gemeinfrei oder mit Erlaubnis).`, blockId: b.id })
      }
    }
  }
  if (!m.eduki)
    aus.push({ stufe: 'hinweis', text: 'eduki-Modus ist aus: Schulname/Logo stehen im Kopf, der Nutzungshinweis verbietet die kommerzielle Nutzung.' })
  return aus
}

function blockName(b: WsBlock): string {
  const t = 'title' in b && typeof b.title === 'string' ? plainText(b.title).trim() : ''
  return t ? `„${t.length > 40 ? `${t.slice(0, 40)} …` : t}"` : 'Baustein'
}

export interface EdukiSteckbrief {
  titel: string
  beschreibung: string
  schlagworte: string[]
  fach: string
  klassenstufen: string
  materialtyp: string
  schulform: string
  bundesland: string
}

/** Angaben für das Hochladen bei eduki – aus dem Blatt, ohne KI, zum Kopieren */
export function edukiSteckbrief(ws: Worksheet): EdukiSteckbrief {
  const m = ws.meta
  const bloecke = ws.sheets.flatMap((s) => s.blocks)
  const aufgaben = bloecke.filter((b) => b.type === 'task').length
  const texte = bloecke
    .filter((b): b is Extract<WsBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => plainText(b.title).trim())
    .filter(Boolean)
  const ueber = ueberthemaVon(m)
  const ziel = (m.coverText?.trim() ? plainText(m.coverText) : m.learningGoals).split(/\n|;/)[0]?.trim() ?? ''
  const umfang = [
    aufgaben ? `${aufgaben} Aufgaben` : '',
    m.minutes ? `ca. ${m.minutes} Minuten` : '',
    m.differentiation.levels > 1 ? `${m.differentiation.levels} Niveaustufen` : '',
    m.answerKey ? 'mit Lösungen' : '',
    m.boardPlan ? 'mit Tafelbild' : '',
    m.helpCards !== false ? 'mit Hilfekarten' : ''
  ].filter(Boolean)
  const beschreibung = [
    ziel ? (/[.!?]$/.test(ziel) ? ziel : `${ziel}.`) : '',
    texte.length ? `Enthält: ${texte.map((t) => `„${t}"`).join(', ')}.` : '',
    umfang.length ? `Umfang: ${umfang.join(', ')}.` : '',
    m.cefrLevel ? `Niveau: ${m.cefrLevel} (GER).` : '',
    'Sofort einsetzbar, als PDF und bearbeitbar als Word-Datei.'
  ]
    .filter(Boolean)
    .join(' ')
  const worte = [m.topic, ueber, m.subjectLabel, ...texte, m.cefrLevel ? `${m.cefrLevel}` : '', m.answerKey ? 'mit Lösungen' : '', 'Arbeitsblatt']
    .map((w) => String(w ?? '').trim())
    .filter(Boolean)
  const schlagworte = [...new Map(worte.map((w) => [w.toLowerCase(), w])).values()].slice(0, 10)
  return {
    titel: plainText(m.title).trim(),
    beschreibung,
    schlagworte,
    fach: m.subjectLabel,
    // eduki erlaubt höchstens zwei Klassenstufen: die des Blattes und die nächste
    klassenstufen: m.grade ? `${m.grade}${m.grade < 13 ? `–${m.grade + 1}` : ''}` : '',
    materialtyp: aufgaben ? 'Arbeitsblatt' : 'Material',
    schulform: m.schoolTypeName,
    bundesland: LAENDER.find((l) => l.id === m.stateId)?.name ?? ''
  }
}

/** Steckbrief als Text zum Einfügen */
export const steckbriefText = (s: EdukiSteckbrief): string =>
  [
    `Titel: ${s.titel}`,
    `Beschreibung: ${s.beschreibung}`,
    `Schlagworte: ${s.schlagworte.join(', ')}`,
    `Fach: ${s.fach}`,
    `Klassenstufen: ${s.klassenstufen}`,
    `Materialtyp: ${s.materialtyp}`,
    `Schulform: ${s.schulform}`,
    `Bundesland: ${s.bundesland}`
  ].join('\n')
