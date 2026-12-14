/**
 * Prüfungen auf Vollständigkeit und Brauchbarkeit eines fertigen Blattes.
 *
 * Sie laufen ohne KI und fangen die Fehler ab, die ein Blatt für die Lernenden unbrauchbar
 * machen, obwohl es auf den ersten Blick vollständig aussieht:
 * - Eine Aufgabe verweist auf „M5", das es auf dem Blatt gar nicht gibt.
 * - Zwei Vergleichsgegenstände zählen ihre Merkmale in derselben Reihenfolge auf; dann
 *   lässt sich die Aufgabe durch Abgleichen der Position lösen, ohne zu vergleichen.
 * - Eine Aufgabe hat keine Lösung, ein Material keinen Inhalt.
 */
import type { Sheet, WorksheetMeta, WsBlock } from '../model/types'
import { DURING_ANSWER_KINDS, duringPolicy } from './videoTasks'
import { verweiseUmschreiben } from './aufgabenVerweise'
import { fehlenderAufgabeninhalt } from './antwortInhalt'
import { feldLoesungText, zeigtLoesungImFeld } from '../model/loesungAnzeige'
import { istNummeriert } from '../model/gestaltet'

export interface IntegrityFinding {
  /** Baustein, der nachgebessert werden muss */
  blockId: string
  message: string
  /** hoch = das Blatt ist so nicht brauchbar */
  severity: 'hoch' | 'mittel'
}

/** M2 vor M10 */
const nachNummer = (a: string, b: string): number => a.localeCompare(b, 'de', { numeric: true })

/** Materialbezeichnungen, die ein Baustein trägt („M1", „Q2", „B3"). */
const labelsOf = (block: WsBlock): string[] => {
  const texts: string[] = []
  if (block.type === 'text') texts.push(block.title ?? '')
  if (block.type === 'image') texts.push(block.caption ?? '')
  if (block.type === 'table') texts.push(block.title ?? '')
  if (block.type === 'grid') texts.push(block.title ?? '')
  if (block.type === 'audio') texts.push(block.title ?? '')
  if (block.type === 'video') texts.push(block.title ?? '')
  return texts.flatMap((t) => [...String(t).matchAll(/\b([MQB]\s?\d+)\b/g)].map((m) => m[1].replace(/\s+/g, '')))
}

/**
 * Verweise eines Bausteins („anhand von M3", „in M5", gespeichert „M{karte}").
 *
 * Kennungen „M{…}" in JEDEM Baustein (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren": der Lernzielkasten
 * zeigte „M{fehlerhafte-konstruktion}" im Druck – geprüft wurden bis dahin nur Aufgaben; Lernziele, Merkkästen,
 * Hilfen und Materialtexte nie). Sichtbare Nummern („M3") nur in Aufgaben: In Materialtexten können „B12" oder „M4"
 * etwas anderes meinen (Vitamin, Autobahn).
 */
const referencesOf = (block: WsBlock): string[] => {
  const kennungen: string[] = []
  // Hinweise und frühere Fassungen zitieren Verweise nur – sie stehen nicht auf dem Blatt
  wandleTexte({ ...block, warnings: undefined, versions: undefined }, (s) => {
    // Nicht aufgelöste Kennungen („M{karte}" ohne Material dieser Kennung) sind tote Verweise
    if (s.includes('M{')) for (const m of s.matchAll(MATERIAL_VERWEIS)) kennungen.push(m[0])
    return s
  })
  if (block.type !== 'task') return [...new Set(kennungen)]
  const texts = [block.instruction ?? '', block.brief?.situation ?? '', ...block.parts.map((p) => p.instruction ?? '')]
  return [...new Set([...texts.flatMap((t) => [...String(t).matchAll(/\b([MQB]\s?\d+)\b/g)].map((m) => m[1].replace(/\s+/g, ''))), ...kennungen])]
}

/** Eine Zeile „Alex: Buch, Stift, Heft" → die aufgezählten Dinge. */
function listedItems(line: string): { name: string; items: string[] } | null {
  const m = /^\s*([^:•\-–]{1,40}):\s*(.+)$/.exec(line)
  if (!m) return null
  const items = m[2]
    .split(/[,;]|\bund\b|\band\b/)
    .map((x) =>
      x
        .replace(/[.!?]+$/, '')
        .replace(/^(a|an|the|ein|eine|einen)\s+/i, '')
        .trim()
        .toLowerCase()
    )
    .filter((x) => x.length > 1)
  return items.length >= 3 ? { name: m[1].trim(), items } : null
}

/**
 * Zwei Aufzählungen in derselben Reihenfolge? Dann ist die Vergleichsaufgabe trivial:
 * Die Lernenden können Zeile für Zeile abgleichen, statt Gemeinsamkeiten zu suchen.
 */
export function sameOrder(a: string[], b: string[]): boolean {
  const shared = a.filter((x) => b.includes(x))
  if (shared.length < 3) return false
  const inB = b.filter((x) => shared.includes(x))
  return shared.every((x, i) => inB[i] === x)
}

/** Wörter eines Textes, klein geschrieben und ohne Satzzeichen – für den Abgleich. */
const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/\[\[|\]\]/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 3)

/**
 * Hörverstehen: Die Aufgaben müssen zu einem Hörtext gehören, der auch da ist – und ihre
 * Lösungen müssen im Skript vorkommen.
 *
 * Auf dem kritisierten Blatt entstanden Aufgaben ganz ohne Hörtext. Und eine Hörverstehens-
 * aufgabe, deren Antwort nicht im Skript steht, ist unlösbar: Die Lernenden hören etwas
 * anderes, als sie beantworten sollen.
 */
export function checkListening(sheet: Sheet): IntegrityFinding[] {
  const findings: IntegrityFinding[] = []
  const audio = sheet.blocks.filter((b) => b.type === 'audio')
  const listeningTasks = sheet.blocks.filter((b) => b.type === 'task' && b.skill === 'listening')

  if (listeningTasks.length && !audio.length) {
    for (const task of listeningTasks) {
      findings.push({ blockId: task.id, severity: 'hoch', message: 'Die Aufgabe prüft Hörverstehen, auf dem Blatt gibt es aber keinen Hörtext.' })
    }
    return findings
  }

  for (const block of audio) {
    if (block.type !== 'audio') continue
    if (!block.transcript.trim()) {
      findings.push({ blockId: block.id, severity: 'hoch', message: 'Der Hörtext hat kein Skript – er lässt sich weder vorlesen noch vertonen.' })
      continue
    }
    if (!listeningTasks.length) {
      findings.push({ blockId: block.id, severity: 'hoch', message: 'Zu diesem Hörtext gibt es keine Aufgabe.' })
    }
  }

  /*
   * Passen die Lösungen zum Gehörten?
   *
   * Verglichen wird mit DEM Skript, zu dem die Aufgabe gehört – nicht mit allen zusammen.
   * Bei zwei Hörtexten käme eine Lösung sonst auch dann durch, wenn sie im falschen Text
   * steht; die Aufgabe wäre beim Hören trotzdem unlösbar.
   */
  const scripts = new Map<string, Set<string>>()
  for (const b of audio) if (b.type === 'audio') scripts.set(b.id, new Set(wordsOf(`${b.transcript} ${b.title}`)))
  const allWords = new Set(audio.flatMap((b) => (b.type === 'audio' ? wordsOf(`${b.transcript} ${b.title}`) : [])))
  if (!allWords.size) return findings
  for (const task of listeningTasks) {
    if (task.type !== 'task') continue
    // Ohne Zuordnung bleibt nur der Abgleich mit allen Skripten (ältere Blätter)
    const inScript = (task.audioId && scripts.get(task.audioId)) || allWords
    for (const part of task.parts) {
      // Steht die Lösung im Antwortfeld, trägt der Text nur noch Zusatzhinweise (01.12.2026) – dann die Feldlösung prüfen
      const answer = (zeigtLoesungImFeld(part.answer) ? feldLoesungText(part.answer) : part.solution)?.trim()
      if (!answer || answer.length < 8) continue
      const words = wordsOf(answer)
      if (words.length < 3) continue
      const hits = words.filter((w) => inScript.has(w)).length
      // Weniger als ein Drittel der Wörter im Skript: Die Lösung steht dort so nicht
      if (hits / words.length < 0.34) {
        findings.push({
          blockId: task.id,
          severity: 'hoch',
          message: `Die erwartete Lösung („${answer.slice(0, 60)}…") kommt im Hörtext so nicht vor – die Aufgabe ist beim Hören nicht lösbar.`
        })
        break
      }
    }
  }
  return findings
}

/** Bausteintypen, die als Material gelten und von der App eine Nummer bekommen */
export const MATERIAL_TYPES: WsBlock['type'][] = ['text', 'image', 'table', 'grid', 'audio', 'video']

/** Bausteine, die als Material gelten und von der App eine Nummer bekommen (render/SheetPages.tsx nummeriert genauso). */
export const isMaterial = (block: WsBlock): boolean => MATERIAL_TYPES.includes(block.type) && !block.nurLoesung

/**
 * Verweis über die Kennung eines Materials, wie er GESPEICHERT wird: „M{zeitleiste}" (siehe `ref` in model/types.ts).
 * Die Klammer nimmt jede Schreibweise auf (25.10.2026, Befund „Erster Weltkrieg": die KI schrieb „M{kräfteverhältnis}"
 * in die Aufgabe, aber „kraefteverhaeltnis" als Kennung der Tabelle – der alte Ausdruck [a-z0-9-] übersah den Verweis
 * samt Fehlermeldung, die Aufgabe zeigte „M{kräfteverhältnis}" im Druck). Verglichen wird über `bereinigeKennung`.
 */
export const MATERIAL_VERWEIS = /M\{([^{}\s]+)\}/g

/** Kennung vergleichbar machen: klein, Umlaute umschreiben, Akzente weg, Rest zu Bindestrichen */
export function bereinigeKennung(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Gespeicherte Verweise in einem Text auf die bereinigte Schreibweise bringen – „M{kräfteverhältnis}" → „M{kraefteverhaeltnis}" */
export const bereinigeVerweise = (s: string): string => (s.includes('M{') ? s.replace(MATERIAL_VERWEIS, (_g, k: string) => `M{${bereinigeKennung(k)}}`) : s)
/** Verweis, wie er auf dem Blatt STEHT: „M3" */
const MATERIAL_NUMMER = /\bM(\d+)\b/g

/**
 * Kennung eines Materials für Verweise: die von der KI gewählte (`ref`), sonst die Kennung des
 * Bausteins – so lässt sich JEDES Material dynamisch ansprechen, auch von Hand eingefügte.
 */
export const refOf = (b: WsBlock): string => b.ref ?? b.id

/** Felder, die keine Texte sind und nie umgeschrieben werden */
const KEINE_TEXTE = new Set(['id', 'ref', 'dataUrl', 'aiPrompt', 'url'])

/** Wendet `fn` auf alle Texte eines Wertes an; unveränderte Teile bleiben dasselbe Objekt. */
export function wandleTexte(wert: unknown, fn: (s: string) => string): unknown {
  if (typeof wert === 'string') return fn(wert)
  if (Array.isArray(wert)) {
    let geaendert = false
    const neu = wert.map((w) => {
      const n = wandleTexte(w, fn)
      if (n !== w) geaendert = true
      return n
    })
    return geaendert ? neu : wert
  }
  if (wert && typeof wert === 'object') {
    let geaendert = false
    const neu: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(wert as Record<string, unknown>)) {
      const n = KEINE_TEXTE.has(k) ? v : wandleTexte(v, fn)
      if (n !== v) geaendert = true
      neu[k] = n
    }
    return geaendert ? neu : wert
  }
  return wert
}

/** Dasselbe AN ORT UND STELLE – für Entwürfe im Editor, die der Speicher gerade ändert */
function wandleTexteInPlace(wert: unknown, fn: (s: string) => string): void {
  if (Array.isArray(wert)) {
    wert.forEach((w, i) => {
      if (typeof w === 'string') wert[i] = fn(w)
      else wandleTexteInPlace(w, fn)
    })
    return
  }
  if (wert && typeof wert === 'object') {
    const o = wert as Record<string, unknown>
    for (const k of Object.keys(o)) {
      if (KEINE_TEXTE.has(k)) continue
      if (typeof o[k] === 'string') o[k] = fn(o[k] as string)
      else wandleTexteInPlace(o[k], fn)
    }
  }
}

/** Kennung → Nummer und Nummer → Kennung, gezählt über das Dokument */
function kennungen(dokument: WsBlock[]): { nachKennung: Map<string, string>; nachNummer: Map<string, string> } {
  const nummern = materialNummern(dokument)
  const nachKennung = new Map<string, string>()
  const nachNummer = new Map<string, string>()
  for (const b of dokument) {
    const n = nummern.get(b.id)
    if (!n) continue
    const r = bereinigeKennung(refOf(b))
    if (!nachKennung.has(r)) nachKennung.set(r, n)
    if (!nachNummer.has(n)) nachNummer.set(n, r)
  }
  return { nachKennung, nachNummer }
}

/**
 * ANZEIGE: Löst gespeicherte Verweise „M{kennung}" in die Nummern auf, die die App nach der
 * Reihenfolge der Bausteine vergibt – gezählt über `dokument` (Standard: die Bausteine selbst;
 * bei der Klassenarbeit alle Teile). Wird ein Material verschoben, wandern damit auch die
 * Nummern in den Aufgaben, Hilfen und Tabellenköpfen mit (Wunsch der Lehrkraft, 27.09.2026).
 * Unbekannte Kennungen bleiben stehen, damit die Prüfung sie melden kann. Bausteine ohne
 * Verweis kommen unverändert (dasselbe Objekt) zurück.
 */
export function loeseMaterialverweise<T extends WsBlock>(blocks: T[], dokument: WsBlock[] = blocks): T[] {
  const { nachKennung } = kennungen(dokument)
  if (!nachKennung.size) return blocks
  const ersetze = (s: string): string =>
    s.includes('M{') ? s.replace(MATERIAL_VERWEIS, (ganz, kennung: string) => nachKennung.get(bereinigeKennung(kennung)) ?? ganz) : s
  return gleichWennUnveraendert(blocks, ersetze)
}

/** Neue Liste nur, wenn sich ein Baustein geändert hat – sonst dieselbe (Anzeige-Zwischenspeicher, Vergleiche) */
function gleichWennUnveraendert<T extends WsBlock>(blocks: T[], fn: (s: string) => string): T[] {
  let geaendert = false
  const neu = blocks.map((b) => {
    const n = wandleTexte(b, fn) as T
    if (n !== b) geaendert = true
    return n
  })
  return geaendert ? neu : blocks
}

/**
 * SPEICHERN: der umgekehrte Weg. Nummern „M3", wie die Lehrkraft sie tippt oder wie die KI sie
 * trotz Anweisung schreibt, werden zur Kennung des Materials, das GERADE diese Nummer trägt.
 * Nummern ohne Material bleiben stehen.
 */
export function verschluesseleMaterialverweise<T extends WsBlock>(blocks: T[], dokument: WsBlock[] = blocks): T[] {
  const { nachNummer } = kennungen(dokument)
  if (!nachNummer.size) return blocks
  return gleichWennUnveraendert(blocks, (s) => verschluesseleText(s, nachNummer))
}

const verschluesseleText = (s: string, nachNummer: Map<string, string>): string =>
  /\bM\d/.test(s) ? s.replace(MATERIAL_NUMMER, (ganz, n: string) => (nachNummer.has(`M${n}`) ? `M{${nachNummer.get(`M${n}`)}}` : ganz)) : s

/**
 * Material, das eine tote Kennung eindeutig meint: JEDES Wort der Kennung beginnt wie ein Wort der Kennung des
 * Materials (gemeinsamer Anfang ≥ 5 Zeichen und ≥ 60 % des Worts) – „konstruktionsdaten" → „konstruktionsflaeche"
 * (★★★ hatte die Fläche anders benannt). „fehlerhafte-konstruktion" trifft nichts: „fehlerhafte" steht in keiner.
 * Mehrere Treffer = nicht eindeutig = keiner.
 */
function gemeintesMaterial(kennung: string, materialien: string[]): string | null {
  const woerter = (k: string): string[] => k.split('-').filter((w) => w.length >= 3)
  const anfang = (a: string, b: string): number => {
    let i = 0
    while (i < a.length && i < b.length && a[i] === b[i]) i++
    return i
  }
  const gesucht = woerter(kennung)
  if (!gesucht.length) return null
  const treffer = materialien.filter((m) =>
    gesucht.every((w) => woerter(m).some((x) => anfang(w, x) >= Math.max(5, Math.ceil(0.6 * Math.min(w.length, x.length)))))
  )
  return treffer.length === 1 ? treffer[0] : null
}

/** Wendungen, die mit einem toten Verweis wegfallen („anhand von M{x}", „(siehe M{x})", „based on M{x}") */
function ohneVerweis(s: string, kennung: string): string {
  const k = kennung.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const v = `M\\{${k}\\}`
  return s
    .replace(new RegExp(`\\s*\\((?:siehe|vgl\\.|see)?\\s*${v}\\)`, 'gi'), '')
    .replace(
      new RegExp(
        `\\s*(?:(?:anhand|mithilfe|mit Hilfe|ausgehend|auf der Grundlage|auf Grundlage)\\s+(?:von\\s+|des\\s+|der\\s+)?|(?:mit|in|aus|zu|nach|laut|gemäß|siehe|vgl\\.|using|based on|from|with|in|see)\\s+)(?:(?:dem|das|den|der|the)\\s+)?(?:Material\\s+)?${v}`,
        'gi'
      ),
      ''
    )
    .replace(new RegExp(`(?:(?:das|dem|im)\\s+)?(?:Material\\s+)?${v}`, 'gi'), '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?)])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/,\s*([.;:!?])/g, '$1')
    .replace(/^\s*,\s*/, '')
}

/**
 * Tote Kennungen OHNE KI bereinigen (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren": „M{fehlerhafte-
 * konstruktion}" stand nach der Nachbesserung weiter im Lernzielkasten – die Nachbesserung erzeugt nur Aufgaben neu,
 * und ein neu erzeugter Baustein kann wieder auf Erfundenes verweisen). Letzter Schritt jeder Blatterzeugung:
 * meint die Kennung eindeutig ein Material (`gemeintesMaterial`), wird sie dessen Kennung; sonst fällt der Verweis
 * samt seiner Wendung weg. Auf dem Blatt steht danach nie „M{…}". Hinweise und Fassungen bleiben unberührt.
 */
export function toteVerweiseBereinigen(
  sheet: Sheet,
  dokument: WsBlock[] = sheet.blocks,
  /** Nur diese Bausteine (Nachbesserung: Aufgaben bekommt zuerst die KI) */
  nur: (b: WsBlock) => boolean = () => true
): { sheet: Sheet; bereinigt: string[] } {
  const da = new Set(dokument.filter(isMaterial).map((b) => bereinigeKennung(refOf(b))))
  const bereinigt: string[] = []
  const blocks = sheet.blocks.map((b) => {
    if (!nur(b)) return b
    const { warnings, versions, ...rest } = b
    const neu = wandleTexte(rest, (s) => {
      if (!s.includes('M{')) return s
      let t = s
      for (const [, roh] of [...s.matchAll(MATERIAL_VERWEIS)]) {
        const k = bereinigeKennung(roh)
        if (da.has(k)) continue
        const ziel = gemeintesMaterial(k, [...da])
        bereinigt.push(ziel ? `„M{${roh}}“ → „M{${ziel}}“` : `„M{${roh}}“ entfernt (kein solches Material)`)
        t = ziel ? t.split(`M{${roh}}`).join(`M{${ziel}}`) : ohneVerweis(t, roh)
      }
      return t
    })
    if (neu === rest) return b
    return { ...(neu as WsBlock), ...(warnings ? { warnings } : {}), ...(versions ? { versions } : {}) } as WsBlock
  })
  return bereinigt.length ? { sheet: { ...sheet, blocks }, bereinigt: [...new Set(bereinigt)] } : { sheet, bereinigt }
}

/**
 * Für den Editor: Ein gerade geänderter Baustein (Entwurf des Speichers) wird an Ort und
 * Stelle verschlüsselt. Die Anzeige zeigt „M3", gespeichert wird „M{zeitleiste}" – tippt die
 * Lehrkraft „M3", meint sie das Material, das jetzt so heißt.
 */
export function verschluesseleBaustein(draft: WsBlock, dokument: WsBlock[]): void {
  const { nachNummer } = kennungen(dokument)
  if (!nachNummer.size) return
  wandleTexteInPlace(draft, (s) => verschluesseleText(s, nachNummer))
}

/**
 * Materialnummern, wie die App sie beim Darstellen vergibt: fortlaufend M1, M2 … in der
 * Reihenfolge der Bausteine des GANZEN Dokuments (bei der Klassenarbeit über alle Teile hinweg).
 */
export function materialNummern(blocks: WsBlock[]): Map<string, string> {
  const map = new Map<string, string>()
  let n = 0
  // Feste Nummer: ein Reihen-Schritt hat Materialien davor ausgeblendet (05.10.2026)
  for (const block of blocks) if (isMaterial(block)) map.set(block.id, (++n, block.festeNummer ?? `M${n}`))
  return map
}

/**
 * Vollständigkeit eines Blattes.
 *
 * `dokument`: alle Bausteine des Dokuments, in dem das Blatt steht – Standard: das Blatt selbst.
 *
 * Gemeldet am 26.09.2026 (Sprachmittlung, Übungsklausur): „Die Aufgabe verweist auf ‚M1‘, auf
 * dem Blatt ist aber kein Material so bezeichnet“ – obwohl M1 auf der nächsten Seite stand. Zwei
 * Kurzsichtigkeiten auf einmal: (1) Die Prüfung las nur Nummern aus den TITELN, die Nummern
 * vergibt aber seit Langem die App beim Darstellen (Titel tragen keine mehr); (2) sie sah nur
 * den gerade geprüften Ausschnitt – in der Klassenarbeit den einzelnen Teil, obwohl die Nummern
 * über alle Teile durchgezählt werden, und im Arbeitsblatt das Blatt VOR dem Einsetzen des
 * Originaltextes. Die Reihenfolge Aufgabe → Material (Klausur) ist ausdrücklich erlaubt: Es
 * zählt, ob das Material im Dokument steht, nicht ob es davor steht.
 */
/**
 * Befunde „Aufgabe ohne ihre Items" (antwortInhalt.ts) – mit Blick ins verwiesene Material: Stehen die Lücken dort
 * („Fill in the gaps in M2" mit „___" im Text), ist die Aufgabe vollständig.
 */
export function aufgabeOhneInhalt(block: WsBlock, dokument: WsBlock[]): string[] {
  if (block.type !== 'task') return []
  const material = verwieseneMaterialien(block, dokument, materialNummern(dokument))
  return fehlenderAufgabeninhalt(
    block,
    material.some((m) => /_{3,}|\[\[/.test(JSON.stringify(m)))
  )
}

/** Felder, die die Lernenden nicht sehen (Lösung, Prüfhinweise, Musterkonstruktion) */
const UNSICHTBAR = new Set(['warnings', 'solution', 'konstruktion', 'loesung', 'afbReason', 'model', 'expected', 'correct', 'solutionRows', 'id', 'ref'])
const sichtbareTexte = (wert: unknown, aus: string[] = []): string[] => {
  if (typeof wert === 'string') aus.push(wert)
  else if (Array.isArray(wert)) for (const w of wert) sichtbareTexte(w, aus)
  else if (wert && typeof wert === 'object') for (const [k, v] of Object.entries(wert)) if (!UNSICHTBAR.has(k) && !KEINE_TEXTE.has(k)) sichtbareTexte(v, aus)
  return aus
}
const BERUFT_SICH_AUF_WERTE =
  /\b(?:angegeben|vorgegeben|gegeben|genannt|gefordert|verlangt)\w*\s+(?:Seitenlängen|Seiten|Längen|Maßen?|Werten?|Winkeln?|Radien|Daten|Größen|Abmessungen|Zahlen)\b/i

/**
 * Aufgabe beruft sich auf Werte, die weder sie noch ihr Material nennt (02.12.2026, Befund Mathe „Dreiecke sicher
 * konstruieren", Aufgabe 5: „Beurteile mithilfe von M4, ob die Konstruktion ein Dreieck mit den angegebenen
 * Seitenlängen beweist" – die Sollmaße standen nur in Aufgabe 3, M4 trug allein „4 cm"; ohne sie war die Figur ein
 * fehlerfreies Dreieck). Gezählt werden verschiedene Zahlen in dem, was die Lernenden bei dieser Aufgabe sehen.
 */
export function sollwerteFehlen(block: WsBlock, dokument: WsBlock[]): string[] {
  if (block.type !== 'task') return []
  const eigen = [block.instruction ?? '', block.brief?.situation ?? '', ...block.parts.map((p) => p.instruction ?? '')].join('\n')
  const treffer = eigen.match(BERUFT_SICH_AUF_WERTE)
  if (!treffer) return []
  const material = verwieseneMaterialien(block, dokument, materialNummern(dokument))
  const sichtbar = [eigen, ...material.flatMap((m) => sichtbareTexte(m))].join('\n').replace(/M\{[^}]*\}|\bM\d+\b/g, ' ')
  const zahlen = new Set([...sichtbar.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => m[0].replace(',', '.')))
  if (zahlen.size >= 2) return []
  return [
    `Die Aufgabe beruft sich auf „${treffer[0]}“, aber weder sie noch ihr Material nennt diese Werte – die Sollwerte in die Aufgabe oder ins Material schreiben, nie nur in eine andere Aufgabe.`
  ]
}

export function checkIntegrity(sheet: Sheet, dokument: WsBlock[] = sheet.blocks): IntegrityFinding[] {
  const findings: IntegrityFinding[] = []
  const nummern = materialNummern(dokument)
  const present = new Set([...dokument.flatMap(labelsOf), ...nummern.values()])
  const materials = dokument.filter((b) => b.type !== 'task').length

  // Geprüft wird, was auf dem Blatt steht: Kennungen mit Material werden zu Nummern, unbekannte bleiben „M{…}"
  for (const block of loeseMaterialverweise(sheet.blocks, dokument)) {
    // 1. Verweise auf Material, das es nicht gibt
    for (const ref of referencesOf(block)) {
      if (present.has(ref)) continue
      findings.push({
        blockId: block.id,
        severity: 'hoch',
        message: ref.startsWith('M{')
          ? `${
              block.type === 'task' ? 'Die Aufgabe' : 'Der Baustein'
            } verweist auf „${ref}“, aber kein Material trägt diese Kennung – die Kennung des gemeinten Materials verwenden.`
          : present.size
          ? `Die Aufgabe verweist auf „${ref}“, im Material gibt es aber nur ${[...present].sort(nachNummer).join(', ')}.`
          : `Die Aufgabe verweist auf „${ref}“, es gibt aber kein Material so bezeichnet.`
      })
    }

    // 2. Aufgabe ohne Material, obwohl sie sich darauf beruft
    if (block.type === 'task' && !materials && referencesOf(block).length) {
      findings.push({ blockId: block.id, severity: 'hoch', message: 'Die Aufgabe beruft sich auf Material, das Blatt hat aber keines.' })
    }

    // 3. Leeres Material
    if (block.type === 'text' && !(block.body ?? '').trim()) {
      findings.push({ blockId: block.id, severity: 'hoch', message: 'Der Materialtext ist leer.' })
    }
    // 3b. Leere Tabelle (25.10.2026, Befund „Kräfteverhältnis 1917/18": nur ein Titel, kein Kopf, keine Zeile) –
    // eine Ausfülltabelle hat wenigstens Spaltenköpfe (antworttabellen.ts wandelt sie vorher um)
    if (
      block.type === 'table' &&
      !(block.headers ?? []).some((h) => String(h ?? '').trim()) &&
      !(block.rows ?? []).some((r) => r.some((z) => String(z ?? '').trim()))
    ) {
      findings.push({
        blockId: block.id,
        severity: 'hoch',
        message: `Die Tabelle${block.title ? ` „${block.title}“` : ''} ist leer – weder Spaltenköpfe noch Zeilen.`
      })
    }

    // 3c. Aufgabe ohne ihre Items (18.11.2026, Befund 5b: „Complete the statements …" ohne einen einzigen Satz)
    for (const m of aufgabeOhneInhalt(block, dokument)) findings.push({ blockId: block.id, severity: 'hoch', message: m })
    // 3d. Werte, auf die sich die Aufgabe beruft, stehen nirgends, wo die Lernenden sie sehen (02.12.2026)
    for (const m of sollwerteFehlen(block, dokument)) findings.push({ blockId: block.id, severity: 'hoch', message: m })

    // 4. Gleiche Reihenfolge in zwei Aufzählungen (Vergleichsaufgaben)
    if (block.type === 'text') {
      const lists = String(block.body ?? '')
        .split(/\n+/)
        .map(listedItems)
        .filter((x): x is { name: string; items: string[] } => Boolean(x))
      for (let i = 0; i < lists.length; i++) {
        for (let j = i + 1; j < lists.length; j++) {
          if (!sameOrder(lists[i].items, lists[j].items)) continue
          findings.push({
            blockId: block.id,
            severity: 'mittel',
            message: `„${lists[i].name}“ und „${lists[j].name}“ zählen dieselben Dinge in derselben Reihenfolge auf – zum Vergleichen muss die Reihenfolge sich unterscheiden.`
          })
        }
      }
    }
  }
  return findings
}

// ---------- Abstand zwischen Aufgabe und Material (08.10.2026) ----------
/*
 * Befund der Lehrkraft (Reihe „Vom Krieg zur Krise", Geschichte Kl. 9): Die letzte Aufgabe auf Seite 3 verwies
 * auf M1 auf Seite 1 – die Lernenden blätterten hin und her. Regel: Eine Aufgabe steht auf derselben Seite oder
 * Doppelseite wie das Material, auf das sie sich bezieht. Liegt es nach dem Umbruch ZWEI oder mehr Seiten davor,
 * rückt die App die Aufgabe (samt ihren Hilfen und Schreibflächen) hinter das Material, wenn die Reihenfolge es
 * erlaubt (`aufgabenNaheAmMaterial`); sonst nennt die Aufgabe die Seite: „M1 (S. 1)" (`mitSeitenHinweisen`).
 */

/** Seiten (0-basiert) eines Bausteins: erste und letzte, auf der ein Stück von ihm steht */
export interface BausteinSeiten {
  erste: number
  letzte: number
}

/** Seiten je Baustein aus einer Seitenaufteilung */
export function seitenJeBaustein(plaene: readonly { items: readonly { id: string }[] }[]): Map<string, BausteinSeiten> {
  const map = new Map<string, BausteinSeiten>()
  plaene.forEach((p, seite) => {
    for (const it of p.items) {
      const da = map.get(it.id)
      if (da) da.letzte = seite
      else map.set(it.id, { erste: seite, letzte: seite })
    }
  })
  return map
}

/** Ab so vielen Seiten Abstand gilt das Material als „zu weit weg" */
export const MATERIAL_ABSTAND_SEITEN = 2

export interface FernesMaterial {
  aufgabeId: string
  materialId: string
  /** Nummer, wie das Blatt sie zeigt („M1") */
  nummer: string
  /** Letzte Seite des Materials (0-basiert) */
  seite: number
}

/** Material-Bausteine, auf die eine Aufgabe verweist (gespeichert „M{karte}" oder sichtbar „M2") */
function verwieseneMaterialien(task: WsBlock, blocks: WsBlock[], nummern: Map<string, string>): WsBlock[] {
  if (task.type !== 'task') return []
  const texte = [task.instruction ?? '', task.brief?.situation ?? '', ...task.parts.map((p) => p.instruction ?? '')].join('\n')
  const nachNummer = new Map([...nummern].map(([id, nr]) => [nr, id]))
  const ids = new Set<string>()
  for (const m of texte.matchAll(MATERIAL_VERWEIS)) {
    const kennung = bereinigeKennung(m[1])
    const b = blocks.find((x) => isMaterial(x) && bereinigeKennung(refOf(x)) === kennung)
    if (b) ids.add(b.id)
  }
  for (const m of texte.matchAll(MATERIAL_NUMMER)) {
    const id = nachNummer.get(`M${m[1]}`)
    if (id) ids.add(id)
  }
  return blocks.filter((b) => ids.has(b.id))
}

/** Verweise auf Material, das zwei oder mehr Seiten vor der Aufgabe endet */
export function fernesMaterial(blocks: WsBlock[], seiten: Map<string, BausteinSeiten>, dokument: WsBlock[] = blocks): FernesMaterial[] {
  const nummern = materialNummern(dokument)
  const aus: FernesMaterial[] = []
  for (const task of blocks) {
    if (task.type !== 'task') continue
    const t = seiten.get(task.id)
    if (!t) continue
    for (const m of verwieseneMaterialien(task, dokument, nummern)) {
      const s = seiten.get(m.id)
      if (!s || t.erste - s.letzte < MATERIAL_ABSTAND_SEITEN) continue
      aus.push({ aufgabeId: task.id, materialId: m.id, nummer: nummern.get(m.id) ?? '', seite: s.letzte })
    }
  }
  return aus
}

/** Prüfung nach dem Umbruch: Aufgaben, deren Material zwei oder mehr Seiten davor steht */
export function checkMaterialAbstand(sheet: Sheet, seiten: Map<string, BausteinSeiten>): IntegrityFinding[] {
  return fernesMaterial(sheet.blocks, seiten).map((f) => ({
    blockId: f.aufgabeId,
    severity: 'mittel' as const,
    message: `Das Material ${f.nummer} steht auf Seite ${f.seite + 1}, die Aufgabe ${
      seiten.get(f.aufgabeId)!.erste - f.seite
    } Seiten später – die Aufgabe direkt hinter das Material rücken oder die Seite nennen.`
  }))
}

/**
 * ANZEIGE: „M1" → „M1 (S. 1)" in Aufgaben, deren Material zwei oder mehr Seiten davor steht. Nur für Druck,
 * Schülerblatt und Lösung – im Editor nicht, sonst würde der Hinweis beim Bearbeiten mitgespeichert.
 * `sheet` ist die Anzeigefassung (Nummern aufgelöst, siehe `loeseMaterialverweise`).
 */
export function mitSeitenHinweisen(sheet: Sheet, seiten: Map<string, BausteinSeiten>): Sheet {
  const fern = fernesMaterial(sheet.blocks, seiten)
  if (!fern.length) return sheet
  const je = new Map<string, FernesMaterial[]>()
  for (const f of fern) if (f.nummer) je.set(f.aufgabeId, [...(je.get(f.aufgabeId) ?? []), f])
  const setze = (text: string, f: FernesMaterial): { text: string; gesetzt: boolean } => {
    const muster = new RegExp(String.raw`\b${f.nummer}\b(?!\s*\(S\.)`)
    if (!muster.test(text)) return { text, gesetzt: false }
    return { text: text.replace(muster, `${f.nummer} (S. ${f.seite + 1})`), gesetzt: true }
  }
  return {
    ...sheet,
    blocks: sheet.blocks.map((b) => {
      const liste = b.type === 'task' ? je.get(b.id) : undefined
      if (!liste || b.type !== 'task') return b
      let instruction = b.instruction
      const parts = b.parts.map((p) => ({ ...p }))
      for (const f of liste) {
        const r = setze(instruction, f)
        instruction = r.text
        if (r.gesetzt) continue
        for (const p of parts) {
          const q = setze(p.instruction, f)
          p.instruction = q.text
          if (q.gesetzt) break
        }
      }
      return { ...b, instruction, parts }
    })
  }
}

/** Wörter, an denen eine Aufgabe erkennbar auf Vorheriges aufbaut – sie bleibt an ihrem Platz */
const BAUT_AUF = /\b(Ergebnis(?:se|sen)?|bisherig\w*|insgesamt|zusammenfass\w*|Erkenntnis(?:se|sen)?|vorherig\w*|alle(?:n)? Materialien|Aufgaben? \d)/i
/** Was zu einer Aufgabe gehört und mit ihr wandert */
const BEGLEITER = new Set<WsBlock['type']>(['scaffold', 'phrases', 'workspace'])

/**
 * Rückt Aufgaben hinter ihr Material, wenn es nach dem Umbruch zwei oder mehr Seiten davor steht und die
 * Reihenfolge es erlaubt: nicht bei Aufgaben, die auf andere Aufgaben oder Ergebnisse aufbauen, nicht bei Hör-,
 * Film- und Beobachtungsaufgaben, nicht bei frei platzierten Bausteinen und nicht bei Blättern mit erzwungenen
 * Umbrüchen (Übungsklausur: Aufgaben vorn, Material danach). Die Aufgabe kommt hinter das Material und die
 * Aufgaben, die direkt darauf folgen; Verweise „Aufgabe 4" werden umgezählt. Liefert die Hinweise für die Lehrkraft.
 */
export function aufgabenNaheAmMaterial(sheet: Sheet, seiten: Map<string, BausteinSeiten>): { sheet: Sheet; umgestellt: string[] } {
  const fern = fernesMaterial(sheet.blocks, seiten)
  if (!fern.length || sheet.blocks.some((b) => b.pageBreakBefore)) return { sheet, umgestellt: [] }
  const nummern = materialNummern(sheet.blocks)
  const vorher = new Map<string, number>()
  let n = 0
  for (const b of sheet.blocks) if (istNummeriert(b)) vorher.set(b.id, ++n)
  let blocks = [...sheet.blocks]
  const umgestellt: string[] = []
  for (const aufgabeId of [...new Set(fern.map((f) => f.aufgabeId))]) {
    const i = blocks.findIndex((b) => b.id === aufgabeId)
    const task = blocks[i]
    if (!task || task.type !== 'task' || task.free || task.audioId || task.videoId || task.viewingPhase || task.observerGroup) continue
    const text = [task.instruction, task.brief?.situation ?? '', ...task.parts.map((p) => p.instruction)].join('\n')
    if (BAUT_AUF.test(text)) continue
    const materialien = verwieseneMaterialien(task, blocks, nummern).map((m) => blocks.indexOf(m))
    if (!materialien.length || Math.max(...materialien) > i) continue
    const m = Math.max(...materialien)
    // Gruppe: die Aufgabe, eine Hilfe direkt davor (wenn sie ihr gehört) und ihre Begleiter danach
    let von = i
    const nr = vorher.get(task.id)
    while (von - 1 > m && blocks[von - 1].type === 'scaffold' && !blocks[von - 1].free && JSON.stringify(blocks[von - 1]).includes(`Aufgabe ${nr}`)) von--
    let bis = i + 1
    while (bis < blocks.length && BEGLEITER.has(blocks[bis].type) && !blocks[bis].free) bis++
    /*
     * Einfügestelle (25.10.2026, Befund „Erster Weltkrieg"): hinter dem Material und allem, was bis zum nächsten Material
     * folgt – Einstiegskasten, Aufgaben mit Begleitern. Vorher stoppte ein Infokasten die Suche, und die Aufgabe sprang
     * vor den Einstieg und vor die erste Aufgabe zum selben Material (AFB II vor AFB I). Außerdem nie vor eine Aufgabe,
     * die dasselbe Material nutzt – die Reihenfolge der Aufgaben zu einem Material bleibt.
     */
    let k = m + 1
    while (k < von && !isMaterial(blocks[k])) k++
    for (let j = k; j < von; j++) {
      if (blocks[j].type !== 'task' || !verwieseneMaterialien(blocks[j], blocks, nummern).some((x) => x.id === blocks[m].id)) continue
      let e = j + 1
      while (e < von && BEGLEITER.has(blocks[e].type) && !blocks[e].free) e++
      k = e
    }
    if (k >= von) continue
    // Nur, wenn es den Abstand wirklich verkürzt
    const davor = seiten.get(blocks[k - 1].id)
    const mat = seiten.get(blocks[m].id)
    if (!davor || !mat || davor.letzte - mat.letzte >= MATERIAL_ABSTAND_SEITEN) continue
    const gruppe = blocks.slice(von, bis)
    const materialNr = nummern.get(blocks[m].id)
    blocks = [...blocks.slice(0, k), ...gruppe, ...blocks.slice(k, von), ...blocks.slice(bis)]
    umgestellt.push(
      `Aufgabe ${nr} steht jetzt direkt hinter ${materialNr ?? 'ihrem Material'} – das Material lag ${seiten.get(task.id)!.erste - mat.letzte} Seiten davor.`
    )
  }
  if (!umgestellt.length) return { sheet, umgestellt }
  // Verweise „Aufgabe 4" auf die neue Zählung
  const neu = new Map<number, number | null>()
  let k = 0
  for (const b of blocks) if (istNummeriert(b)) neu.set(vorher.get(b.id)!, ++k)
  if ([...neu].some(([a, b]) => a !== b)) blocks = blocks.map((b) => wandleTexte(b, (s) => verweiseUmschreiben(s, neu)) as WsBlock)
  return { sheet: { ...sheet, blocks }, umgestellt }
}

/**
 * Prüfungen für Beobachtungsaufträge zu Filmen und Videos.
 *
 * Die drei Fehler, die ein Videoblatt unbrauchbar machen, obwohl es vollständig aussieht:
 * eine Beobachtungsaufgabe ohne Video, ein Video ohne Aufgabe – und eine Aufgabe, die
 * während des Sehens einen Fließtext verlangt. Der letzte ist der heimtückische: Das Blatt
 * sieht gut aus, aber wer schreibt, sieht nicht.
 */
export function checkVideo(sheet: Sheet, meta: WorksheetMeta): IntegrityFinding[] {
  const findings: IntegrityFinding[] = []
  const videos = sheet.blocks.filter((b): b is Extract<WsBlock, { type: 'video' }> => b.type === 'video')
  const tasks = sheet.blocks.filter((b): b is Extract<WsBlock, { type: 'task' }> => b.type === 'task')
  const viewing = tasks.filter((t) => t.viewingPhase)

  if (!videos.length) {
    for (const task of viewing) {
      findings.push({ blockId: task.id, severity: 'hoch', message: 'Die Aufgabe gehört zu einem Video, auf dem Blatt gibt es aber keines.' })
    }
    return findings
  }

  for (const video of videos) {
    if (!viewing.some((t) => t.videoId === video.id)) {
      findings.push({ blockId: video.id, severity: 'hoch', message: 'Zu diesem Video gibt es keine Aufgabe.' })
    }
    if (!video.sourceTitle.trim()) {
      findings.push({ blockId: video.id, severity: 'mittel', message: 'Das Video hat keinen Titel – so ist es nicht wiederzufinden.' })
    }
    // Ohne Adresse kein QR-Code und kein Link (Befund 02.10.2026: „Videoreportage … weder verlinkt noch per QR-Code erreichbar")
    if (!video.url.trim()) {
      findings.push({
        blockId: video.id,
        severity: 'mittel',
        message: 'Das Video hat keine Adresse – auf dem Blatt stehen weder QR-Code noch Link. Adresse in den Einstellungen des Bausteins eintragen.'
      })
    }
    if (video.url && !/^https?:\/\/\S+$/i.test(video.url.trim())) {
      findings.push({
        blockId: video.id,
        severity: 'mittel',
        message: 'Die Adresse ist keine gültige Internetadresse; daraus entsteht kein brauchbarer QR-Code.'
      })
    }
  }

  const during = meta.video ? duringPolicy(meta.video.kind, meta.video.during) : 'ankreuzen'
  const whileWatching = viewing.filter((t) => t.viewingPhase === 'waehrend')
  if (during === 'keine' && whileWatching.length) {
    for (const task of whileWatching) {
      findings.push({
        blockId: task.id,
        severity: 'mittel',
        message: 'Bei dieser Videoart soll während des Sehens nicht gearbeitet werden – die Aufgabe gehört vor oder nach den Film.'
      })
    }
  }
  if (during === 'ankreuzen') {
    for (const task of whileWatching) {
      const kinds = [task.answer.kind, ...task.parts.map((p) => p.answer.kind)]
      if (kinds.some((k) => !DURING_ANSWER_KINDS.includes(k as (typeof DURING_ANSWER_KINDS)[number]) && k !== 'none')) {
        findings.push({
          blockId: task.id,
          severity: 'mittel',
          message: 'Während des Sehens wird hier geschrieben statt angekreuzt. Wer schreibt, sieht nicht – ankreuzbares Format wählen.'
        })
      }
    }
    if (whileWatching.length > 2) {
      findings.push({
        blockId: whileWatching[2].id,
        severity: 'mittel',
        message: 'Mehr als zwei Aufgaben während des Sehens: Der Blick kann nicht auf so vielen Dingen zugleich liegen.'
      })
    }
  }

  // Arbeitsteilige Beobachtung: Kommen alle bestellten Gruppen vor?
  const wanted = meta.video?.groups ?? 0
  if (wanted > 1) {
    const present = new Set(viewing.map((t) => t.observerGroup).filter(Boolean))
    if (present.size < wanted) {
      findings.push({
        blockId: videos[0].id,
        severity: 'hoch',
        message: `Es sollten ${wanted} Beobachtergruppen entstehen, es gibt aber nur ${present.size || 'keine'}.`
      })
    }
    if (!viewing.some((t) => t.viewingPhase === 'nach' && !t.observerGroup)) {
      findings.push({
        blockId: videos[0].id,
        severity: 'mittel',
        message: 'Es fehlt eine gemeinsame Aufgabe nach dem Sehen, die die Beobachtungen der Gruppen zusammenträgt.'
      })
    }
  }
  return findings
}

/**
 * Die Adresse aus den Video-Angaben der Lehrkraft in jeden Videobaustein ohne Adresse setzen
 * (02.10.2026). Die KI bekam nur „es liegt eine Adresse vor", nie die Adresse selbst, und das
 * Schema verlangte sie „wie die Lehrkraft sie angegeben hat, sonst leer" – sie blieb also leer,
 * und auf dem Blatt fehlten QR-Code und Link. Die App setzt sie jetzt selbst ein, wie den
 * Originaltext: Was die Lehrkraft eingegeben hat, gibt die App unverändert weiter.
 */
export function setzeVideoAdresse(sheet: Sheet, meta: WorksheetMeta): Sheet {
  const v = meta.video
  const url = v?.url.trim()
  if (!v || !url) return sheet
  if (!sheet.blocks.some((b) => b.type === 'video' && !b.url.trim())) return sheet
  return {
    ...sheet,
    blocks: sheet.blocks.map((b) =>
      b.type === 'video' && !b.url.trim()
        ? { ...b, url, sourceTitle: b.sourceTitle.trim() || v.title, platform: b.platform.trim() || v.platform, searchTerms: undefined }
        : b
    )
  }
}
