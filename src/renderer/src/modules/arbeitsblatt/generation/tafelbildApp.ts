/**
 * Tafelbild zum Arbeitsblatt über die Pipeline der Tafelbild-App (28.11.2026, abgestimmt mit der Lehrkraft).
 *
 * Befund: Die Tafelbilder beim Arbeitsblatt waren deutlich schwächer als in der Tafelbild-App – eigener, einfacher Weg
 * (Stichpunkte in drei Textspalten, keine Pfeile/Farben/Zeichnungen, keine Prüf- und Kürzschleife, Arbeitsblatt- statt
 * Tafelbild-Regeln). Jetzt entsteht es GENAU wie in der App (tafelbild/auftrag.ts › tafelbildRechnen): Struktur mit
 * Beziehungen, Zeichnungen, Layout je Format, Prüfung, Kürzen. Abgestimmt:
 *  - Es liegt zusätzlich als eigenes Tafelbild in „Meine Tafelbilder" (verknüpft über `bild.tafelbildId`), dort wird es
 *    bearbeitet, präsentiert und exportiert.
 *  - Alle Formate der App: Klapptafel, Whiteboard/digitale Tafel, Flipchart, Heft (30.11.2026; vorher nur Klapptafel + Heft).
 *  - Eigenheiten des Arbeitsblatts bleiben: Herkunft je Kasten („aus Aufgabe …") und Ablauf mit Impuls und erwarteten
 *    Beiträgen (Tabelle unter der Tafel).
 * Auf dem Arbeitsblatt steht je Format ein `BoardPlan` mit dem gezeichneten Bild (`bild`) und dem Text als Rückfall
 * (Word-Ausgabe ohne Bild, Hinweise, ältere Programme).
 */
import { boardPlanAus, inhaltAusBoardPlan } from '../../tafelbild/material'
import { tafelbildRechnen } from '../../tafelbild/auftrag'
import { pngDataUrl } from '../../tafelbild/ausgabe'
import { FORMAT_IDS, formatInfo } from '../../tafelbild/formate'
import { trenntWort } from '../../tafelbild/kasten'
import { setzeLayout } from '../../tafelbild/layout'
import { leeresTafelbild, neueId, normalisiere, type Tafelbild, type TbInhalt, type TbTafel } from '../../tafelbild/model'
import { tafelbildAblegen } from '../../tafelbild/store'
import type { BoardPlan, Konstruktion, Worksheet } from '../model/types'
import { describeSheetForBoard } from './board'
import type { AiCall } from './generate'
import { szenenBereit } from './filmSzenen'

export interface TafelbildBlattDeps {
  ai: AiCall
  /** Bild-KI (Zeichnungen im Tafelstil); fehlt sie, bleiben Skizzen, Piktogramme und Diagramme */
  bild?: (prompt: string) => Promise<string>
  melde?: (text: string) => void
}

/** Hinweis an die KI: Ergebnissicherung eines Arbeitsblatts (steht im Feld „Wünsche" des Tafelbilds) */
export const BLATT_WUNSCH =
  'Das Tafelbild sichert die Ergebnisse des Arbeitsblatts (Material) im Unterrichtsgespräch: Es entsteht aus den Lösungen der Aufgaben, ' +
  'nicht aus neuem Stoff. Die Kästen enthalten die ERGEBNISSE – Regel, Begriffe, Beispiele, Zusammenhänge, typische Fehler –, NICHT die ' +
  'Aufgaben oder Arbeitsschritte: kein Kasten heißt wie eine Aufgabe oder ein Operator („Find and sort", „Complete the rule"). Lieber ' +
  'wenige, inhaltlich volle Kästen als einer je Aufgabe. Nenne bei jedem Kasten in „ausAufgaben", aus welchen Aufgaben er stammt ' +
  '(z. B. „A2, A3") – genau die Nummern, unter denen die Aufgaben im Material stehen („Aufgabe 2" = A2), nicht pauschal A1. ' +
  // 16.12.2026, Befund Film-Review-Blatt: Filmmusik (Kern von Aufgabe 2) fehlte, der Aufbau des Reviews (Aufgabe 3) auch
  'Jede Aufgabe des Blatts mit ihrem Kernergebnis kommt an die Tafel: Analysiert eine Aufgabe zwei Mittel (z. B. Kamera und Musik), ' +
  'stehen beide da; führt eine Schreibaufgabe zu einem Text, steht der Aufbau der Textsorte da (Teile in Reihenfolge). Grammatik nur, ' +
  'wenn sie zum Text passt und das Blatt sie übt. Die Schritte führen durch die Stunde in ihren echten Phasen (Einstieg mit dem Impuls, ' +
  'Besprechung der einzelnen Aufgaben, Sicherung des Merksatzes) – nicht jeder Schritt „Sicherung": je Schritt die Phase, ein ' +
  'Arbeitsauftrag mit Operator als Impuls und in „erwartet" die erwarteten Beiträge der Lernenden.'

/**
 * Konstruktionen des Blatts für das Tafelbild (02.12.2026, Wunsch der Lehrkraft: „sinnvolle Zeichnungen aus den
 * Lösungsblättern auch auf den Tafelbildern"): Musterkonstruktionen der Aufgaben und Zeichenflächen, vorgegebene
 * Figuren – je Fassung, Doppeltes einmal, höchstens sechs. Kennungen K1, K2 … wählt die KI als Zeichnung „konstruktion".
 */
export function blattKonstruktionen(ws: Worksheet): NonNullable<Tafelbild['meta']['konstruktionen']> {
  const ohneTex = (t: string): string =>
    t
      .replace(/\\mathrm\{([^}]*)\}/g, '$1')
      .replace(/\\[,;!]/g, ' ')
      .replace(/[$\\{}]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  const aus: NonNullable<Tafelbild['meta']['konstruktionen']> = []
  const gesehen = new Set<string>()
  const dazu = (k: Konstruktion | undefined, titel: string): void => {
    if (!k || k.punkte.length < 2 || aus.length >= 6) return
    const schluessel = JSON.stringify(k)
    if (gesehen.has(schluessel)) return
    gesehen.add(schluessel)
    aus.push({ id: `K${aus.length + 1}`, titel: ohneTex(titel).slice(0, 140), konstruktion: k })
  }
  for (const s of ws.sheets) {
    let nr = 0
    const fassung = ws.sheets.length > 1 ? ` (Fassung ${s.label || ''})`.replace(' ()', '') : ''
    for (const b of s.blocks) {
      if (b.type === 'task') {
        nr++
        const kurz = ohneTex(b.instruction ?? '').slice(0, 90)
        dazu(b.answer?.konstruktion, `Musterkonstruktion zu Aufgabe ${nr}${fassung}: ${kurz}`)
        for (const p of b.parts ?? []) dazu(p.answer?.konstruktion, `Musterkonstruktion zu Aufgabe ${nr}${fassung}: ${ohneTex(p.instruction ?? '').slice(0, 90)}`)
      } else if (b.type === 'grid') {
        dazu(b.konstruktion, `Musterkonstruktion in „${b.title || 'Zeichenfläche'}"${fassung}`)
        dazu(b.figur, `Vorgegebene Figur „${b.title || 'Figur'}"${fassung}`)
      }
    }
  }
  return aus
}

/** Tafelbild-Einstellungen aus dem Arbeitsblatt */
export function tafelbildMetaFuer(ws: Worksheet, wunsch = ''): Tafelbild['meta'] {
  const m = ws.meta
  const t = leeresTafelbild({
    stateId: m.stateId,
    schoolTypeId: m.schoolTypeId,
    schoolTypeName: m.schoolTypeName,
    subjectId: m.subjectId,
    subjectLabel: m.subjectLabel,
    grade: m.grade
  })
  const ziele = [m.learningGoals?.trim(), ...(ws.outline?.learningGoals ?? [])].filter(Boolean).join('\n')
  const konstruktionen = blattKonstruktionen(ws)
  return {
    ...t.meta,
    title: `Tafelbild: ${m.title || m.topic || 'Arbeitsblatt'}`.slice(0, 120),
    // Alle Formate der App (30.11.2026, Wunsch der Lehrkraft): Klapptafel, Whiteboard/digitale Tafel, Flipchart, Heft
    formate: [...FORMAT_IDS],
    thema: m.topic || m.title || '',
    lernziel: ziele,
    // Mehrere Niveaus des Blatts → Niveaustufen auch an der Tafel
    varianten: { ...t.meta.varianten, niveaus: ws.sheets.length > 1 },
    appMaterial: ws.sheets.map((s, i) => ({
      moduleId: 'arbeitsblatt',
      id: s.id,
      name: ws.sheets.length > 1 ? `Arbeitsblatt, Fassung ${s.label || i + 1}` : 'Arbeitsblatt',
      // wie in der App: höchstens etwa 6000 Zeichen je Material
      text: describeSheetForBoard(s).slice(0, 6000),
      aktiv: true
    })).concat(
      // Filminhalt absichern (24.12.2026): die bestätigte Szenenliste als verbindliches Material – das Tafelbild sagt über
      // den Film nichts, was dort nicht steht
      szenenBereit(m.video)
        ? [
            {
              moduleId: 'arbeitsblatt',
              id: `${ws.sheets[0]?.id ?? 'blatt'}-szenen`,
              name: `Szenenliste „${m.video!.title}" (bestätigt – einzige Grundlage für den Filminhalt)`,
              text: m.video!.szenenliste!.text.slice(0, 6000),
              aktiv: true
            }
          ]
        : []
    ),
    wuensche: [BLATT_WUNSCH, wunsch.trim()].filter(Boolean).join('\n'),
    ...(m.ueberthema ? { ueberthema: m.ueberthema } : {}),
    ...(konstruktionen.length ? { konstruktionen } : {})
  }
}

/** PNG → JPEG (Qualität 0,88): das Arbeitsblatt bleibt klein; ohne Leinwand (Tests) bleibt es beim PNG */
async function alsJpeg(png: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return png
  try {
    const img = new Image()
    img.src = png
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    const g = c.getContext('2d')
    if (!g) return png
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0)
    const jpg = c.toDataURL('image/jpeg', 0.88)
    return jpg.length < png.length ? jpg : png
  } catch {
    return png
  }
}

/**
 * Zeichenstand der Tafelbilder auf dem Blatt. Das Blatt trägt ein fertig gezeichnetes Bild; ein Fix am Zeichnen oder am
 * Heilen beim Öffnen (tafelbild/model.ts › normalisiere) kommt dort sonst nie an (02.12.2026: Bild aus 0.4.360 mit
 * Text unter dem Kastenrand blieb, obwohl 0.4.361 das Einpassen behob). Bei jeder solchen Änderung hochzählen – ältere
 * Bilder zeichnet der Tafelbild-Bereich beim Öffnen von selbst neu (ohne KI).
 */
export const TAFEL_BILD_STAND = 3

/** Bild älter als der aktuelle Zeichenstand? */
export const tafelBildVeraltet = (b: BoardPlan): boolean => Boolean(b.bild) && (b.bild?.stand ?? 0) < TAFEL_BILD_STAND

/** Die gezeichneten Formate als Tafelbild-Bausteine des Arbeitsblatts (Bild + Text als Rückfall) */
export async function boardsAusTafelbild(inhalt: TbInhalt, tafeln: TbTafel[], tafelbildId: string): Promise<BoardPlan[]> {
  const aus: BoardPlan[] = []
  for (const tafel of tafeln) {
    const plan = boardPlanAus(inhalt, tafel)
    const f = formatInfo(tafel.format)
    // Herkunft je Kasten und erwartete Beiträge – die Eigenheiten des Arbeitsblatts
    const herkunft = new Map(inhalt.knoten.map((k) => [k.titel, k.ausAufgaben ?? '']))
    plan.sections = plan.sections.map((s) => ({ ...s, fromTasks: herkunft.get(s.heading) ?? s.fromTasks }))
    plan.steps = inhalt.schritte.map((s) => ({ phase: s.phase, impulse: s.impuls, expected: s.erwartet ?? '' }))
    aus.push({ ...plan, bild: { dataUrl: await alsJpeg(await pngDataUrl(tafel, {}, 2000)), tafelbildId, format: tafel.format, seitenverhaeltnis: f.breite / f.hoehe, stand: TAFEL_BILD_STAND } })
  }
  return aus
}

/**
 * Tafelbild zum Blatt erzeugen bzw. überarbeiten. `vorhanden` = Kennung des verknüpften Tafelbilds (dann wird es
 * ersetzt bzw. überarbeitet, sonst neu angelegt). Liefert die Bausteine fürs Arbeitsblatt.
 */
export async function tafelbildFuerBlatt(
  ws: Worksheet,
  deps: TafelbildBlattDeps,
  o: { wunsch?: string; art?: 'neu' | 'ueberarbeiten'; vorhanden?: string } = {}
): Promise<{ boards: BoardPlan[]; tafelbildId: string; hinweise: string[] }> {
  let t: Tafelbild = { ...leeresTafelbild(), meta: tafelbildMetaFuer(ws, o.wunsch) }
  let id = o.vorhanden ?? ''
  if (id) {
    // Vorhandenes Tafelbild (vielleicht in der App bearbeitet): Inhalt und eigene Einstellungen bleiben
    try {
      const alt = normalisiere((await window.api.tafelbilder.get(id)).payload as Tafelbild)
      // Formate: die des Tafelbilds und alle der App (ältere Tafelbilder zum Blatt hatten nur Klapptafel und Heft)
      const formate = FORMAT_IDS.filter((f) => alt.meta.formate.includes(f) || t.meta.formate.includes(f))
      t = {
        ...alt,
        meta: {
          ...alt.meta,
          formate,
          appMaterial: t.meta.appMaterial,
          wuensche: [BLATT_WUNSCH, o.wunsch?.trim()].filter(Boolean).join('\n'),
          // Konstruktionen immer frisch aus dem Blatt (02.12.2026)
          konstruktionen: t.meta.konstruktionen
        }
      }
    } catch {
      id = ''
    }
  }
  if (!id) id = neueId('tb')
  const k = {
    ai: deps.ai as <T>(req: Parameters<AiCall>[0]) => Promise<T>,
    bild: deps.bild ?? (() => Promise.reject(new Error('Keine Bild-KI eingerichtet.'))),
    melde: deps.melde ?? (() => undefined)
  }
  const e = await tafelbildRechnen(t, k, o.art === 'ueberarbeiten' && t.inhalt ? 'ueberarbeiten' : 'neu', o.wunsch ?? '')
  const fertig: Tafelbild = { ...t, inhalt: e.inhalt, tafeln: e.tafeln, pruefung: e.pruefung }
  await tafelbildAblegen(id, fertig)
  return { boards: await boardsAusTafelbild(e.inhalt, e.tafeln, id), tafelbildId: id, hinweise: e.pruefung.map((b) => b.text) }
}

/** Nach dem Bearbeiten in der Tafelbild-App: Bilder und Text des Blatts aus dem gespeicherten Tafelbild neu holen */
export async function tafelbildAktualisieren(tafelbildId: string): Promise<BoardPlan[]> {
  const t = normalisiere((await window.api.tafelbilder.get(tafelbildId)).payload as Tafelbild)
  // Nur Inhalt, noch keine Flächen (16.12.2026: Inhalt von Hand überarbeitet): alle Formate werden unten frisch gesetzt
  if (!t.inhalt || (!t.tafeln.length && !t.inhalt.knoten.length)) throw new Error('Das verknüpfte Tafelbild ist leer.')
  // Fehlende Formate (ältere Tafelbilder zum Blatt: nur Klapptafel + Heft) ohne KI aus dem Inhalt setzen – vorhandene,
  // vielleicht von Hand verschobene Formate bleiben, wie sie sind (30.11.2026)
  const inhalt = t.inhalt
  const o = { regler: t.meta.regler, varianten: t.meta.varianten, zeitachse: t.meta.zeitachse }
  const fehlend = FORMAT_IDS.filter((f) => !t.tafeln.some((x) => x.format === f))
  const neu = fehlend.map((f) => setzeLayout(inhalt, f, o).tafel)
  /*
   * Formate mit getrennten Wörtern neu setzen (15.12.2026, Befund „How can I review Project Hail Mary?": fünf schmale Spalten
   * auf Klapptafel und Flipchart, Text über den Rahmen). Das neue Layout wählt Spalten ohne Trennung; nur wenn es selbst
   * keine Trennung mehr braucht, ersetzt es die gespeicherte Fassung – alle anderen Formate bleiben, wie sie sind.
   */
  const getrennt = (x: TbTafel): boolean => x.elemente.some((e) => trenntWort(e, x.format, x.schrift))
  let neuGesetzt = false
  const vorhanden = t.tafeln.map((x) => {
    if (!getrennt(x)) return x
    const n = setzeLayout(inhalt, x.format, { ...o, schrift: x.schrift }).tafel
    if (getrennt(n)) return x
    neuGesetzt = true
    return n
  })
  if (fehlend.length || neuGesetzt) {
    const tafeln = FORMAT_IDS.map((f) => vorhanden.find((x) => x.format === f) ?? neu.find((x) => x.format === f)).filter((x): x is TbTafel => Boolean(x))
    const fertig: Tafelbild = { ...t, tafeln, meta: { ...t.meta, formate: tafeln.map((x) => x.format) } }
    await tafelbildAblegen(tafelbildId, fertig)
    return boardsAusTafelbild(inhalt, tafeln, tafelbildId)
  }
  return boardsAusTafelbild(inhalt, t.tafeln, tafelbildId)
}

/** Ein Stichpunkt-Tafelbild ohne Verknüpfung zur Tafelbild-App (alter Weg bis 0.4.334 bzw. einfacher Rückfall) */
export const istStichpunktTafelbild = (b: BoardPlan): boolean => !b.bild

/**
 * Stichpunkt-Tafelbilder OHNE KI so setzen wie die Tafelbild-App (01.12.2026, Befund der Lehrkraft: beim Erdkunde-Blatt
 * „Gradnetz" sahen alle Tafelbilder aus wie die Klapptafel – drei Textfelder links/Mitte/rechts, auch Heft, Whiteboard
 * und Flipchart). Ursache: Diese Tafelbilder kamen noch aus dem alten Erzeugungsweg (generateBoard, Felder der
 * Klapptafel für jede Fläche); der Editor bot ihn weiter an („Neu erstellen", Format-Auswahl), ebenso der Rückfall beim
 * Erzeugen und „Ins Arbeitsblatt übernehmen" der App (ohne Bild). Jetzt: Inhalt übernehmen (inhaltAusBoardPlan), für
 * alle Formate mit dem Layout der App setzen, in „Meine Tafelbilder" ablegen, als Bild aufs Blatt.
 * Bei mehreren alten Flächen zählt die Klapptafel (sonst die mit dem meisten Inhalt).
 */
export async function tafelbildAusStichpunkten(ws: Worksheet, alt: BoardPlan[]): Promise<{ boards: BoardPlan[]; tafelbildId: string }> {
  const umfang = (b: BoardPlan): number => b.sections.reduce((n, s) => n + s.points.length + 1, 0)
  const quelle = alt.find((b) => b.format === 'volltafel') ?? [...alt].sort((a, b) => umfang(b) - umfang(a))[0]
  if (!quelle) throw new Error('Kein Tafelbild vorhanden.')
  const inhalt = inhaltAusBoardPlan(quelle)
  const t: Tafelbild = { ...leeresTafelbild(), meta: tafelbildMetaFuer(ws) }
  const o = { regler: t.meta.regler, varianten: t.meta.varianten, zeitachse: t.meta.zeitachse }
  const tafeln = FORMAT_IDS.map((f) => setzeLayout(inhalt, f, o).tafel)
  const id = neueId('tb')
  await tafelbildAblegen(id, { ...t, inhalt, tafeln, pruefung: [] })
  const boards = await boardsAusTafelbild(inhalt, tafeln, id)
  // Hier bearbeiteter Ablauf (Impuls/Erwartung) bleibt
  return { boards: boards.map((b) => (b.steps.length ? b : { ...b, steps: quelle.steps })), tafelbildId: id }
}

/** Kennung des verknüpften Tafelbilds (aus einem der Bausteine) */
export const verknuepftesTafelbild = (boards: BoardPlan[]): string | undefined => boards.find((b) => b.bild?.tafelbildId)?.bild?.tafelbildId
