/**
 * Escape Room, Etappe 7 (17.12.2026; Formen abgestimmt, Gedächtnis „Escape Room 17.12.2026"): Labyrinth (wahr/falsch-Pfad),
 * Kreuzzahlrätsel, Lochschablone. Wie überall liefert die KI nur Inhalte; Wege, Gitter, Löcher und Codes baut und prüft
 * das PROGRAMM:
 *  - Labyrinth: Stationen nacheinander, je Station eine Aussage und zwei Türen (wahr/falsch). Die richtige Tür führt zur
 *    nächsten Station, die falsche in eine Sackgasse („zurück"). Der Code sind die Zeichen der richtigen Türen. Aussagen mit
 *    Rechnung prüft das Programm selbst (behaupteter Wert gegen nachgerechneten); der Weg wird per Breitensuche geprüft:
 *    genau ein Weg erreicht das Ziel, falsche Türen enden in Sackgassen.
 *  - Kreuzzahl: die Ergebnisse werden als Treppe verkettet (Ende eines Eintrags = Anfang des nächsten, abwechselnd
 *    waagerecht/senkrecht) – die Kreuzungen sind die Selbstkontrolle. Drei markierte Felder (keine Kreuzung) ergeben den Code.
 *  - Lochschablone: Zahlenfeld mit den richtigen Ergebnissen und typischen Fehlergebnissen; die Felder mit richtigen
 *    Ergebnissen werden ausgeschnitten und auf das gleich große Codefeld gelegt – zeilenweise gelesen ergeben die Ziffern
 *    unter den Löchern den Code (bis 21.12.2026 ein Lösungswort).
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { shuffle, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeMaterial } from '../model/types'
import type { EscapeRaetselAntwort } from './escape'
import { aufgabe, s, zeige, zifferncode, type Gebaut } from './escapeBasis'
import { AUFGABEN_ARTEN } from './escapeQualitaet'
import { deZahl, ganz, rechne, zahlAus } from './escapeRechnen'

const REGELN_EXP = {
  labyrinth:
    'FORM labyrinth (Labyrinth): GENAU 5 Aussagen (aussagen) zum Thema, jede eine Station auf dem Weg. Jede Aussage: text (kurz, eine mathematische Behauptung, die man prüfen muss – z. B. „Bei einer Abnahme um 20 % je Jahr ist der Faktor 0,8." oder „500 · 1,1² = 600"), wahr ("wahr" oder "falsch"), dazu – wenn die Aussage etwas ausrechnet – rechnung (der Ausdruck, z. B. „500 · 1,1^2") und behauptet (der in der Aussage behauptete Wert, z. B. „600"), sonst beide leer. Die rechnung berechnet GENAU die Größe, über die die Aussage etwas behauptet. Mindestens DREI Aussagen haben eine Rechnung. Mindestens zwei Aussagen sind wahr und mindestens zwei falsch; falsche Aussagen enthalten einen TYPISCHEN Fehler (falscher Faktor, linear statt exponentiell, falscher Exponent) und sind nicht offensichtlich. Dazu GENAU 4 weitere Aussagen (taeuschAussagen: text, wahr) zum selben Thema für die Täuschfelder – genauso plausibel und prüfbar, mit typischen Fehlern. Die App baut den Weg, die Täuschfelder und die Türen.',
  kreuzzahl:
    'FORM kreuzzahl (Kreuzzahlrätsel): GENAU 12 kurze Rechenaufgaben (kreuzaufgaben), jede mit text (mit allen nötigen Zahlen), rechnung (ein Ausdruck) und art. Alle Ergebnisse sind GANZE Zahlen mit 3 oder 4 Ziffern (gern überwiegend 4), alle verschieden, mit bunt gemischten Ziffern – keine Zahlenmuster wie 123, 345, 1111 oder 2468 und keine Folge, aus der man die nächste Zahl erraten kann. Die Aufgaben sind verschieden gebaut (nicht zwölfmal dieselbe Formel mit anderen Zahlen). Die App ordnet die Ergebnisse zu einem Kreuzzahlgitter, in dem sie sich an gleichen Ziffern kreuzen.',
  lochschablone:
    'FORM lochschablone (Lochschablone): 6–8 kurze Rechenaufgaben (kurzaufgaben); loesungswort bleibt leer – die App legt die Ziffern des Codes unter die Löcher. Jede Aufgabe jede mit text (mit allen nötigen Zahlen), rechnung, art und einer TYPISCHEN fehlrechnung. Alle richtigen Ergebnisse sind GANZE Zahlen, verschieden, höchstens fünfstellig; Fehlergebnisse unterscheiden sich von allen richtigen. Die App baut Zahlenfeld, Schablone und Codefeld.'
} as const

/** Dieselben Regeln für jedes andere Thema (18.12.2026): themenneutrale Beispiele, Fehler des jeweiligen Themas */
const REGELN_ALLG = {
  labyrinth:
    'FORM labyrinth (Labyrinth): GENAU 5 Aussagen (aussagen) zum THEMA, jede eine Station auf dem Weg. Jede Aussage: text (kurz, eine mathematische Behauptung, die man prüfen muss), wahr ("wahr" oder "falsch"), dazu – wenn die Aussage etwas ausrechnet – rechnung (der Ausdruck für GENAU die Größe, über die die Aussage etwas behauptet – z. B. bei „Die Hypotenuse ist 13 cm lang" die Rechnung „√(5^2 + 12^2)", nicht „5^2 + 12^2") und behauptet (der in der Aussage behauptete Wert, z. B. „13"), sonst beide leer. Mindestens DREI Aussagen haben eine Rechnung. Mindestens zwei Aussagen sind wahr und mindestens zwei falsch; falsche Aussagen enthalten einen TYPISCHEN Fehler des Themas und sind nicht offensichtlich. Dazu GENAU 4 weitere Aussagen (taeuschAussagen: text, wahr) zum selben Thema für die Täuschfelder – genauso plausibel und prüfbar, mit typischen Fehlern. Die App baut den Weg, die Täuschfelder und die Türen.',
  kreuzzahl:
    'FORM kreuzzahl (Kreuzzahlrätsel): GENAU 12 kurze Aufgaben zum THEMA (kreuzaufgaben – nicht bloß Grundrechenarten, wenn das Thema etwas anderes ist), jede mit text (mit allen nötigen Zahlen, ohne die Rechnung selbst), rechnung (ein Ausdruck) und art. Alle Ergebnisse sind GANZE Zahlen mit 3 oder 4 Ziffern (gern überwiegend 4), alle verschieden, mit bunt gemischten Ziffern – keine Zahlenmuster wie 123, 345, 1111 oder 2468 und keine Folge, aus der man die nächste Zahl erraten kann. Die Aufgaben sind verschieden gebaut (nicht zwölfmal dieselbe Formel mit anderen Zahlen). Die App ordnet die Ergebnisse zu einem Kreuzzahlgitter, in dem sie sich an gleichen Ziffern kreuzen.',
  lochschablone:
    'FORM lochschablone (Lochschablone): 6–8 kurze Aufgaben zum THEMA (kurzaufgaben); loesungswort bleibt leer – die App legt die Ziffern des Codes unter die Löcher. Jede Aufgabe jede mit text (mit allen nötigen Zahlen, ohne die Rechnung selbst), rechnung, art und einer TYPISCHEN fehlrechnung. Alle richtigen Ergebnisse sind GANZE Zahlen, verschieden, höchstens fünfstellig; Fehlergebnisse unterscheiden sich von allen richtigen. Die App baut Zahlenfeld, Schablone und Codefeld.'
} as const

export const NEU_REGELN = REGELN_EXP
/** Regeln je Form – Wachstumsthema mit seinen Beispielen, sonst themenneutral */
export const neuRegeln = (exp: boolean): Record<keyof typeof REGELN_EXP, string> => (exp ? REGELN_EXP : REGELN_ALLG)

export const NEU_SCHEMA_FELDER = {
  aussagen: arr(
    obj({
      text: str(),
      wahr: enumOf(['wahr', 'falsch']),
      rechnung: str('Ausdruck, sonst leer'),
      behauptet: str('Behaupteter Wert, sonst leer'),
      art: enumOf([...AUFGABEN_ARTEN])
    }),
    'labyrinth: genau 5 Aussagen, sonst leer'
  ),
  taeuschAussagen: arr(obj({ text: str(), wahr: enumOf(['wahr', 'falsch']) }), 'labyrinth: genau 4 weitere Aussagen für die Täuschfelder, sonst leer'),
  kreuzaufgaben: arr(
    obj({
      text: str(),
      rechnung: str(),
      art: enumOf([...AUFGABEN_ARTEN]),
      bezug: str('Nummer eines FRÜHEREN Rätsels, dessen Wert die Aufgabe braucht, sonst leer')
    }),
    'kreuzzahl: genau 12 Aufgaben, sonst leer'
  )
}

export interface NeuAntwort {
  aussagen?: { text?: string; wahr?: string; rechnung?: string; behauptet?: string; art?: string }[]
  taeuschAussagen?: { text?: string; wahr?: string }[]
  kreuzaufgaben?: { text?: string; rechnung?: string; art?: string; bezug?: string }[]
}

/**
 * Stimmt die behauptete Gleichheit einer Aussage? Strenger als `stimmt` (das bei „2" auf ganze Zahlen rundet): ohne „≈"
 * muss der Wert GENAU stimmen; Rundung nur bei „≈" oder auf so viele Nachkommastellen, wie die Behauptung angibt (ab einer).
 */
export function aussageStimmt(text: string, wert: number, behauptet: string): boolean {
  const c = zahlAus(behauptet)
  if (c === null) return false
  if (Math.abs(wert - c) <= 1e-9 * Math.max(1, Math.abs(c))) return true
  const stellen = (/,(\d+)\s*$/.exec(behauptet.trim()) ?? [, ''])[1]!.length
  if (/≈|etwa|ungefähr|rund/.test(text) || stellen > 0) return Math.abs(wert - c) <= 0.5 * 10 ** -stellen + 1e-9
  return false
}

const leer = (probleme: string[]): Gebaut => ({ bloecke: [], code: '', herleitung: '', schritte: [], probleme })
const glatt = (w: number | null): number | null => (w !== null && ganz(w) ? Math.round(w) : w)

// ---------- Labyrinth ----------

export interface LabyrinthKnoten {
  id: string
  /** Kanten zu anderen Knoten */
  nach: string[]
}

/** Weggraph aus den Stationen: Station i → richtige Tür → Station i+1 (bzw. ZIEL), falsche Tür → Sackgasse i (ohne Ausgang) */
export function labyrinthGraph(stationen: { richtig: 'wahr' | 'falsch' }[]): Map<string, string[]> {
  const g = new Map<string, string[]>()
  stationen.forEach((st, i) => {
    const weiter = i + 1 < stationen.length ? `S${i + 1}` : 'ZIEL'
    g.set(`S${i}`, [`S${i}:${st.richtig}`, `S${i}:${st.richtig === 'wahr' ? 'falsch' : 'wahr'}`])
    g.set(`S${i}:${st.richtig}`, [weiter])
    g.set(`S${i}:${st.richtig === 'wahr' ? 'falsch' : 'wahr'}`, [`SACK${i}`])
    g.set(`SACK${i}`, [])
  })
  g.set('ZIEL', [])
  return g
}

/** Alle Wege vom Start zum Ziel (Tiefensuche ohne Wiederholung) – ein gültiges Labyrinth hat genau einen */
export function labyrinthWege(g: Map<string, string[]>): string[][] {
  const wege: string[][] = []
  const gehe = (k: string, weg: string[]): void => {
    if (k === 'ZIEL') return void wege.push(weg)
    for (const n of g.get(k) ?? []) if (!weg.includes(n)) gehe(n, [...weg, n])
  }
  gehe('S0', ['S0'])
  return wege
}

// ---------- Täuschfelder und mehrere Ausgänge (21.12.2026) ----------

export interface LabStation {
  aussage: string
  richtig: 'wahr' | 'falsch'
}

export interface LabVerdrahtet {
  stationen: { aussage: string; richtig: 'wahr' | 'falsch'; wahr: string; falsch: string; feld: string; zielWahr: string; zielFalsch: string }[]
  taeusch: NonNullable<Extract<EscapeMaterial, { art: 'labyrinth' }>['taeusch']>
  ausgaenge: { feld: string; echt: boolean }[]
  pruefzahl: number
  code: string[]
}

const quersumme = (z: string[]): number => z.reduce((n, x) => n + Number(x), 0)

/** Alle Wege vom Start zu einem Ausgang: Felder, Türzeichen, Ausgang (der Weg läuft immer vorwärts, ohne Kreise) */
export function labyrinthAlleWege(v: Pick<LabVerdrahtet, 'stationen' | 'taeusch' | 'ausgaenge'>): { felder: string[]; zeichen: string[]; ausgang: string }[] {
  const feld = new Map<string, { wahr: string; falsch: string; zielWahr: string; zielFalsch: string }>()
  for (const x of [...v.stationen, ...v.taeusch]) feld.set(x.feld, x)
  const aus = new Set(v.ausgaenge.map((a) => a.feld))
  const wege: { felder: string[]; zeichen: string[]; ausgang: string }[] = []
  const gehe = (f: string, felder: string[], zeichen: string[]): void => {
    if (aus.has(f)) return void wege.push({ felder, zeichen, ausgang: f })
    const x = feld.get(f)
    if (!x || felder.includes(f)) return
    gehe(x.zielWahr, [...felder, f], [...zeichen, x.wahr])
    gehe(x.zielFalsch, [...felder, f], [...zeichen, x.falsch])
  }
  gehe(v.stationen[0]?.feld ?? '', [], [])
  return wege
}

/**
 * Labyrinth verdrahten: Station i → richtige Tür → Station i+1 (zuletzt: echter Ausgang); falsche Tür → Täuschfeld i
 * (letzte Station: falscher Ausgang). Täuschfeld i → zur Aussage passende Tür → Station i+2 (bzw. echter Ausgang), andere
 * Tür → falscher Ausgang. So kommen auch falsche Wege nach gleich vielen Türen an einen Ausgang – rückwärts lesen hilft
 * nicht. Alle Ausgänge zeigen dieselbe Prüfzahl; gewürfelt wird, bis NUR der richtige Weg auf sie kommt.
 * Fehlen Täuschaussagen, führt die falsche Tür direkt zu einem falschen Ausgang.
 */
export function labyrinthVerdrahten(stationen: LabStation[], taeuschRoh: LabStation[], rng: Rng): LabVerdrahtet | null {
  const n = stationen.length
  const nT = Math.min(taeuschRoh.length, Math.max(0, n - 1))
  const nX = Math.max(2, Math.min(3, nT))
  const namen = shuffle('ABCDEFGHKLMNPRSTUVWXYZ'.split(''), rng).slice(0, n + nT + 1 + nX)
  const fS = namen.slice(0, n)
  const fT = namen.slice(n, n + nT)
  const echt = namen[n + nT]
  const fX = namen.slice(n + nT + 1)
  const ziffer = (erste = false): string => String(erste ? 1 + Math.floor(rng() * 9) : Math.floor(rng() * 10))
  const anders = (z: string): string => {
    let x = z
    while (x === z) x = ziffer()
    return x
  }
  for (let versuch = 0; versuch < 200; versuch++) {
    const code = stationen.map((_, i) => ziffer(i === 0))
    const st = stationen.map((a, i) => {
      const gut = code[i]
      const falschZ = anders(gut)
      const weiter = i + 1 < n ? fS[i + 1] : echt
      const daneben = i < nT ? fT[i] : fX[Math.floor(rng() * nX)]
      const w = a.richtig === 'wahr'
      return {
        aussage: a.aussage,
        richtig: a.richtig,
        feld: fS[i],
        wahr: w ? gut : falschZ,
        falsch: w ? falschZ : gut,
        zielWahr: w ? weiter : daneben,
        zielFalsch: w ? daneben : weiter
      }
    })
    const ta = taeuschRoh.slice(0, nT).map((a, i) => {
      const zurueck = i + 2 < n ? fS[i + 2] : echt
      const weg = fX[Math.floor(rng() * nX)]
      const w = a.richtig === 'wahr'
      return {
        aussage: a.aussage,
        richtig: a.richtig,
        feld: fT[i],
        wahr: ziffer(),
        falsch: ziffer(),
        zielWahr: w ? zurueck : weg,
        zielFalsch: w ? weg : zurueck
      }
    })
    const v = { stationen: st, taeusch: ta, ausgaenge: [{ feld: echt, echt: true }, ...fX.map((feld) => ({ feld, echt: false }))] }
    const pruef = quersumme(code)
    const wege = labyrinthAlleWege(v)
    const richtig = wege.filter((w) => w.ausgang === echt && w.felder.join() === fS.join())
    const treffer = wege.filter((w) => quersumme(w.zeichen) === pruef)
    // Jeder falsche Ausgang wird erreicht (sonst wäre er als Attrappe erkennbar) und nur der richtige Weg trifft die Prüfzahl
    const erreicht = new Set(wege.map((w) => w.ausgang))
    if (richtig.length === 1 && treffer.length === 1 && treffer[0] === richtig[0] && fX.every((x) => erreicht.has(x)))
      return { ...v, ausgaenge: v.ausgaenge.sort((a, b) => a.feld.localeCompare(b.feld)), pruefzahl: pruef, code }
  }
  return null
}

/** Satz für die Lernenden: mehrere Ausgänge, nur einer echt, Prüfzahl entscheidet (Wunsch der Lehrkraft 21.12.2026) */
export const ausgangRegel = (pruef: number, en: boolean): string =>
  en
    ? `Careful: there are several EXIT fields, but only ONE is real. Every exit shows the check number ${pruef}. Add up the signs of your doors: only if the sum is ${pruef} have you found the real exit. Otherwise you decided wrongly on the way – go back and check the statements again.`
    : `Achtung: Es gibt mehrere Felder AUSGANG, aber nur EINER ist echt. An jedem Ausgang steht die Prüfzahl ${pruef}. Zählt die Zeichen eurer Türen zusammen: Nur wenn ihr auf ${pruef} kommt, habt ihr den echten Ausgang gefunden. Sonst habt ihr unterwegs falsch entschieden – zurück und die Aussagen noch einmal prüfen.`

export function baueLabyrinth(r: EscapeRaetselAntwort & NeuAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Labyrinth)`
  const aussagen = (r.aussagen ?? []).map((a) => ({
    text: s(a.text),
    wahr: s(a.wahr) === 'wahr',
    rechnung: s(a.rechnung),
    behauptet: s(a.behauptet)
  }))
  if (aussagen.length < 4 || aussagen.length > 6) probleme.push(`${marke}: 4–6 Aussagen nötig (geliefert: ${aussagen.length}).`)
  aussagen.forEach((a, i) => {
    if (!a.text) probleme.push(`${marke}, Station ${i + 1}: Die Aussage fehlt.`)
    if (a.rechnung && a.behauptet) {
      const w = rechne(a.rechnung)
      if (w === null) probleme.push(`${marke}, Station ${i + 1}: Die Rechnung „${a.rechnung}" lässt sich nicht auswerten.`)
      else if (aussageStimmt(a.text, w, a.behauptet) !== a.wahr)
        probleme.push(
          `${marke}, Station ${i + 1}: „${a.text}" ist als ${a.wahr ? 'wahr' : 'falsch'} angegeben, nachgerechnet aber ${a.wahr ? 'falsch' : 'wahr'} (${
            a.rechnung
          } = ${deZahl(w)}).`
        )
    }
  })
  if (aussagen.filter((a) => a.rechnung && a.behauptet).length < 3) probleme.push(`${marke}: Mindestens drei Aussagen brauchen eine nachprüfbare Rechnung.`)
  const wahre = aussagen.filter((a) => a.wahr).length
  if (wahre < 2 || aussagen.length - wahre < 2) probleme.push(`${marke}: Mindestens zwei wahre und zwei falsche Aussagen nötig (wahr: ${wahre}).`)
  if (probleme.length) return leer(probleme)
  const taeusch = (r.taeuschAussagen ?? [])
    .map((a) => ({ aussage: s(a.text), richtig: (s(a.wahr) === 'wahr' ? 'wahr' : 'falsch') as 'wahr' | 'falsch' }))
    .filter((a) => a.aussage)
  if (taeusch.length < 2)
    return leer([`${marke}: Mindestens zwei weitere Aussagen für die Täuschfelder nötig (taeuschAussagen, geliefert: ${taeusch.length}).`])
  const v = labyrinthVerdrahten(
    aussagen.map((a) => ({ aussage: a.text, richtig: a.wahr ? 'wahr' : 'falsch' })),
    taeusch,
    rng
  )
  if (!v) return leer([`${marke}: Das Labyrinth ließ sich nicht eindeutig bauen – bitte andere Aussagen.`])
  const material: EscapeMaterial = { art: 'labyrinth', stationen: v.stationen, taeusch: v.taeusch, ausgaenge: v.ausgaenge, pruefzahl: v.pruefzahl }
  const start = v.stationen[0].feld
  return {
    bloecke: [
      aufgabe(
        `Startet im Feld ${start}. Prüft dort die Aussage. Ist sie wahr, geht durch die Tür „wahr", sonst durch „falsch", und weiter zu dem Feld, das an der Tür steht. Notiert das Zeichen jeder Tür, durch die ihr geht.\n\n${ausgangRegel(
          v.pruefzahl,
          false
        )}`,
        { ...emptyAnswer('gapText'), gapText: v.stationen.map((st, i) => `${i + 1}. Tür: [[${st.richtig === 'wahr' ? st.wahr : st.falsch}]]`).join('   ') },
        v.stationen.map((st, i) => `${i + 1}. Feld ${st.feld}: ${st.richtig}`).join(' · '),
        'prüfe'
      )
    ],
    material,
    code: v.code.join(''),
    herleitung: `${v.stationen.map((st, i) => `Feld ${st.feld}: ${st.richtig} → ${v.code[i]}`).join(' · ')} · Prüfzahl ${v.pruefzahl}`,
    schritte: [
      `Startet im Feld ${start}. Entscheidet, ob die Aussage wahr oder falsch ist – rechnet nach, wo es nötig ist.`,
      'Geht durch die passende Tür zum Feld, das dort steht, und notiert das Zeichen der Tür.',
      'Am AUSGANG: Zählt die Zeichen eurer Türen zusammen und vergleicht die Summe mit der Prüfzahl. Stimmt sie, sind die Zeichen der Reihe nach euer Code.'
    ],
    probleme
  }
}

// ---------- Kreuzzahl ----------

export interface KreuzEintrag {
  zahl: string
  richtung: 'waagerecht' | 'senkrecht'
  r: number
  c: number
  /** Nummer im Gitter (wie im Kreuzworträtsel: Startkästchen in Lesereihenfolge; waagerecht und senkrecht können sie teilen) */
  nr?: number
}

const zelleVon = (e: KreuzEintrag, k: number): string => (e.richtung === 'waagerecht' ? `${e.r},${e.c + k}` : `${e.r + k},${e.c}`)

/**
 * Zahlenmuster, die man ohne Rechnen errät (22.12.2026, Befund der Lehrkraft: Kette 123 → 345 → 567 → 789 → 912 → 234):
 * gleiche Ziffern (1111), Ziffernfolgen im Abstand 1 oder 2 (123, 4321, 2468)
 */
export function zahlenMuster(z: string): boolean {
  if (z.length < 3) return false
  const d = [...z].map(Number)
  const schritte = d.slice(1).map((x, i) => x - d[i])
  return schritte.every((x) => x === schritte[0]) && Math.abs(schritte[0]) <= 2
}

/** Gitter aus den Einträgen; null, wenn sich zwei Einträge in einer Zelle widersprechen */
export function kreuzGitter(lage: KreuzEintrag[]): Map<string, string> | null {
  const zellen = new Map<string, string>()
  for (const e of lage)
    for (let k = 0; k < e.zahl.length; k++) {
      const key = zelleVon(e, k)
      const alt = zellen.get(key)
      if (alt !== undefined && alt !== e.zahl[k]) return null
      zellen.set(key, e.zahl[k])
    }
  return zellen
}

/**
 * Echtes Kreuzzahlgitter (22.12.2026, ersetzt die Treppe „Ende = Anfang"): Einträge kreuzen sich an JEDER gleichen Ziffer,
 * abwechselnd waagerecht und senkrecht, ohne dass sich Einträge seitlich berühren oder verlängern (wie im
 * Kreuzworträtsel). Viele Zufallsversuche, gewertet nach Zahl der Einträge, Kreuzungen und kompakter Fläche.
 */
export function kreuzAnordnung(zahlen: string[], rng: Rng, ziel = 6, versuche = 400): KreuzEintrag[] {
  const passt = (lage: KreuzEintrag[], zellen: Map<string, { ziffer: string; w: boolean; s: boolean }>, e: KreuzEintrag): number => {
    const w = e.richtung === 'waagerecht'
    const vor = w ? `${e.r},${e.c - 1}` : `${e.r - 1},${e.c}`
    const nach = w ? `${e.r},${e.c + e.zahl.length}` : `${e.r + e.zahl.length},${e.c}`
    if (zellen.has(vor) || zellen.has(nach)) return -1
    let kreuz = 0
    for (let k = 0; k < e.zahl.length; k++) {
      const key = zelleVon(e, k)
      const z = zellen.get(key)
      const [r, c] = key.split(',').map(Number)
      if (z) {
        if (z.ziffer !== e.zahl[k] || (w ? z.w : z.s)) return -1
        kreuz++
      } else {
        const seiten = w ? [`${r - 1},${c}`, `${r + 1},${c}`] : [`${r},${c - 1}`, `${r},${c + 1}`]
        if (seiten.some((x) => zellen.has(x))) return -1
      }
    }
    void lage
    return kreuz
  }
  const setze = (zellen: Map<string, { ziffer: string; w: boolean; s: boolean }>, e: KreuzEintrag): void => {
    for (let k = 0; k < e.zahl.length; k++) {
      const key = zelleVon(e, k)
      const z = zellen.get(key) ?? { ziffer: e.zahl[k], w: false, s: false }
      if (e.richtung === 'waagerecht') z.w = true
      else z.s = true
      zellen.set(key, z)
    }
  }
  let beste: { lage: KreuzEintrag[]; wert: number } = { lage: [], wert: -Infinity }
  for (let v = 0; v < versuche; v++) {
    const reihe = shuffle(
      zahlen.map((_, i) => i),
      rng
    )
    const lage: KreuzEintrag[] = [{ zahl: zahlen[reihe[0]], richtung: 'waagerecht', r: 0, c: 0 }]
    const zellen = new Map<string, { ziffer: string; w: boolean; s: boolean }>()
    setze(zellen, lage[0])
    let kreuzungen = 0
    for (const i of reihe.slice(1)) {
      if (lage.length >= ziel) break
      const zahl = zahlen[i]
      const moeglich: { e: KreuzEintrag; k: number }[] = []
      for (const [key, z] of zellen) {
        if (z.w && z.s) continue
        const [r, c] = key.split(',').map(Number)
        const richtung = z.w ? 'senkrecht' : 'waagerecht'
        for (let k = 0; k < zahl.length; k++) {
          if (zahl[k] !== z.ziffer) continue
          const e: KreuzEintrag = richtung === 'waagerecht' ? { zahl, richtung, r, c: c - k } : { zahl, richtung, r: r - k, c }
          const n = passt(lage, zellen, e)
          if (n > 0) moeglich.push({ e, k: n })
        }
      }
      if (!moeglich.length) continue
      const wahl = moeglich[Math.floor(rng() * moeglich.length)]
      lage.push(wahl.e)
      setze(zellen, wahl.e)
      kreuzungen += wahl.k
    }
    const rs = [...zellen.keys()].map((k) => Number(k.split(',')[0]))
    const cs = [...zellen.keys()].map((k) => Number(k.split(',')[1]))
    const flaeche = (Math.max(...rs) - Math.min(...rs) + 1) * (Math.max(...cs) - Math.min(...cs) + 1)
    // Mindestens eine Kreuzung mitten in einem Eintrag – sonst sähe es wieder wie eine Treppe aus
    const mitte = lage.some((e) =>
      [...Array(e.zahl.length).keys()].slice(1, -1).some((k) => {
        const z = zellen.get(zelleVon(e, k))
        return z?.w && z?.s
      })
    )
    const wert = lage.length * 100 + kreuzungen * 12 + (mitte ? 40 : 0) - flaeche * 0.8
    if (wert > beste.wert) beste = { lage, wert }
  }
  // Auf 0,0 schieben und nummerieren (Startkästchen in Lesereihenfolge)
  const r0 = Math.min(...beste.lage.flatMap((e) => [...Array(e.zahl.length).keys()].map((k) => Number(zelleVon(e, k).split(',')[0]))))
  const c0 = Math.min(...beste.lage.flatMap((e) => [...Array(e.zahl.length).keys()].map((k) => Number(zelleVon(e, k).split(',')[1]))))
  const lage = beste.lage.map((e) => ({ ...e, r: e.r - r0, c: e.c - c0 }))
  const starts = [...new Set(lage.map((e) => `${e.r},${e.c}`))].sort((a, b) => {
    const [ar, ac] = a.split(',').map(Number)
    const [br, bc] = b.split(',').map(Number)
    return ar - br || ac - bc
  })
  return lage.map((e) => ({ ...e, nr: starts.indexOf(`${e.r},${e.c}`) + 1 })).sort((a, b) => a.nr - b.nr || (a.richtung === 'waagerecht' ? -1 : 1))
}

export function baueKreuzzahl(r: EscapeRaetselAntwort & NeuAntwort, nr: number, rng: Rng): Gebaut & { genutzt: number[] } {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Kreuzzahl)`
  const pool = (r.kreuzaufgaben ?? []).map((k, i) => ({ i, text: s(k.text), rechnung: s(k.rechnung), wert: glatt(rechne(s(k.rechnung))) }))
  const brauchbar = pool.filter((k) => k.text && k.wert !== null && ganz(k.wert) && k.wert >= 100 && k.wert <= 9999)
  const eindeutig = brauchbar.filter((k, i) => brauchbar.findIndex((x) => x.wert === k.wert) === i)
  // Zahlenmuster (123, 1111, 2468) kommen nicht ins Gitter; sind es so viele, dass keine sechs übrig bleiben, wird das
  // Rätsel nachgebessert (Befund 22.12.2026: alle zwölf Ergebnisse waren Zählfolgen 123, 234, 345 … – erratbar)
  const ohneMuster = eindeutig.filter((k) => !zahlenMuster(String(k.wert)))
  if (eindeutig.length >= 6 && ohneMuster.length < 6)
    return {
      ...leer([
        `${marke}: Die Ergebnisse folgen Zahlenmustern (${eindeutig
          .filter((k) => zahlenMuster(String(k.wert)))
          .map((k) => k.wert)
          .join(', ')}) – man kann sie ohne Rechnen erraten. Neue Aufgaben mit unregelmäßigen Ergebnissen wählen.`
      ]),
      genutzt: []
    }
  const auswahl = ohneMuster
  if (auswahl.length < 6)
    return { ...leer([`${marke}: Zu wenige brauchbare Aufgaben mit drei- oder vierstelligem, ganzem Ergebnis (${auswahl.length}, nötig 12).`]), genutzt: [] }
  const zahlen = auswahl.map((k) => String(k.wert))
  const lage = kreuzAnordnung(zahlen, rng)
  if (lage.length < 4)
    return {
      ...leer([
        `${marke}: Die Ergebnisse lassen sich nicht zu einem Gitter kreuzen (gefunden: ${lage.length} von mindestens 4 Einträgen). Ergebnisse mit bunter gemischten Ziffern wählen.`
      ]),
      genutzt: []
    }
  const gitter = kreuzGitter(lage)
  if (!gitter) return { ...leer([`${marke}: Gitter widersprüchlich.`]), genutzt: [] }
  // Kreuzungen (Zellen in zwei Einträgen) sind die Selbstkontrolle; der Code nimmt drei andere Zellen aus drei
  // verschiedenen Einträgen (eine falsche Aufgabe verdirbt dann genau eine Ziffer), erste Ziffer ≠ 0
  const zaehl = new Map<string, number>()
  const eintragVon = new Map<string, number>()
  lage.forEach((e, i) =>
    [...Array(e.zahl.length).keys()].forEach((k) => {
      const key = zelleVon(e, k)
      zaehl.set(key, (zaehl.get(key) ?? 0) + 1)
      eintragVon.set(key, i)
    })
  )
  const frei = [...gitter.keys()].filter((k) => zaehl.get(k) === 1)
  const ordnung = (k: string): number => {
    const [a, b] = k.split(',').map(Number)
    return a * 100 + b
  }
  let markiert: string[] = []
  for (let v = 0; v < 200; v++) {
    const wahl: string[] = []
    for (const k of shuffle(frei, rng)) if (wahl.length < 3 && !wahl.some((x) => eintragVon.get(x) === eintragVon.get(k))) wahl.push(k)
    markiert = wahl.sort((a, b) => ordnung(a) - ordnung(b))
    const code = markiert.map((k) => gitter.get(k)).join('')
    if (markiert.length === 3 && code[0] !== '0' && !zahlenMuster(code)) break
  }
  if (markiert.length < 3 || gitter.get(markiert[0]) === '0') return { ...leer([`${marke}: Zu wenige freie Felder für den Code.`]), genutzt: [] }
  const code = markiert.map((k) => gitter.get(k)).join('')
  const zeilen = Math.max(...[...gitter.keys()].map((k) => Number(k.split(',')[0]))) + 1
  const spalten = Math.max(...[...gitter.keys()].map((k) => Number(k.split(',')[1]))) + 1
  const genutzt = lage.map((e) => auswahl[zahlen.indexOf(e.zahl)])
  const material: EscapeMaterial = {
    art: 'kreuzzahl',
    zeilen,
    spalten,
    zellen: [...gitter.entries()].map(([k, ziffer]) => {
      const [rr, cc] = k.split(',').map(Number)
      const start = lage.find((e) => e.r === rr && e.c === cc)
      return { r: rr, c: cc, ziffer, ...(start ? { nr: start.nr } : {}), ...(markiert.includes(k) ? { markiert: true } : {}) }
    }),
    eintraege: lage.map((e, i) => ({ nr: e.nr ?? i + 1, richtung: e.richtung, text: genutzt[i].text }))
  }
  return {
    bloecke: [
      aufgabe(
        'Berechnet die Aufgaben und tragt die Ergebnisse ins Gitter ein – eine Ziffer je Kästchen.',
        {
          ...emptyAnswer('gapText'),
          gapText: lage.map((e, i) => `${e.nr} (${e.richtung}): ${zeige(genutzt[i].text)} = [[${deZahl(Number(e.zahl))}]]`).join('\n')
        },
        lage.map((e, i) => `${e.nr} ${e.richtung}: ${genutzt[i].rechnung} = ${e.zahl}`).join('\n'),
        'berechne'
      )
    ],
    material,
    code,
    herleitung: `Gitter ${lage.map((e) => `${e.nr}${e.richtung === 'waagerecht' ? 'w' : 's'} ${e.zahl}`).join(' · ')}; markierte Felder: ${code}`,
    schritte: [
      'Berechnet die Aufgaben und tragt die Ergebnisse ins Gitter ein (waagerecht nach rechts, senkrecht nach unten, beginnend beim Kästchen mit der Nummer).',
      'Wo sich zwei Einträge kreuzen, steht dieselbe Ziffer – passt sie nicht, steckt in einer der beiden Aufgaben ein Fehler.',
      'Die Ziffern in den grau markierten Kästchen ergeben von oben nach unten (in einer Zeile von links nach rechts) den Code.'
    ],
    probleme,
    genutzt: genutzt.map((k) => k.i)
  }
}

// ---------- Lochschablone ----------

export function baueLochschablone(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Lochschablone)`
  const roh = (r.kurzaufgaben ?? []).map((k) => ({
    text: s(k.text),
    rechnung: s(k.rechnung),
    wert: glatt(rechne(s(k.rechnung))),
    fehl: glatt(rechne(s(k.fehlrechnung)))
  }))
  if (roh.length < 5 || roh.length > 9) probleme.push(`${marke}: 5 bis 9 Aufgaben nötig (geliefert: ${roh.length}).`)
  const unklar = roh.filter((k) => k.wert === null || !ganz(k.wert) || k.wert <= 0)
  if (unklar.length) probleme.push(`${marke}: Aufgaben ohne glattes, positives Ergebnis: ${unklar.map((k) => `„${k.rechnung}"`).join(', ')}.`)
  if (new Set(roh.map((k) => k.wert)).size < roh.length) probleme.push(`${marke}: Zwei Aufgaben haben dasselbe Ergebnis.`)
  if (probleme.length) return leer(probleme)
  // Zahlencode statt Lösungswort (21.12.2026): unter den Löchern liegen die Ziffern des Codes, sonst Zufallsziffern
  const wort = zifferncode(roh.length, rng)
  const groesse = wort.length <= 7 ? 5 : 6
  const n = groesse * groesse
  const richtige = roh.map((k) => k.wert!)
  // Fehlergebnisse: zuerst die typischen der KI, dann naheliegende Verwechsler; nie ein richtiges Ergebnis, nie doppelt
  const belegt = new Set(richtige)
  const fuell: number[] = []
  const dazu = (f: number | null): void => {
    if (f !== null && ganz(f) && f > 0 && !belegt.has(Math.round(f))) {
      fuell.push(Math.round(f))
      belegt.add(Math.round(f))
    }
  }
  roh.forEach((k) => dazu(k.fehl))
  for (const w of richtige)
    for (const f of [w * 2, w + 10, w - 10, Math.round(w * 1.1), Math.round(w / 2), w + 100, w * 3]) if (fuell.length < n - richtige.length) dazu(f)
  for (let x = 11; fuell.length < n - richtige.length; x += 7) dazu(x)
  // Löcher: zufällige Lage; der Code wird zeilenweise gelesen → Ziffern in der Reihenfolge der Löcher
  const loecher = shuffle(
    Array.from({ length: n }, (_, i) => i),
    rng
  )
    .slice(0, richtige.length)
    .sort((a, b) => a - b)
  const zahlen: string[] = Array(n).fill('')
  const buchstaben: string[] = Array(n).fill('')
  const loch: boolean[] = Array(n).fill(false)
  const reihenfolge = shuffle(
    richtige.map((_, i) => i),
    rng
  )
  loecher.forEach((pos, k) => {
    zahlen[pos] = deZahl(richtige[reihenfolge[k]])
    buchstaben[pos] = wort[k]
    loch[pos] = true
  })
  const fehlGemischt = shuffle(fuell, rng)
  let f = 0
  for (let i = 0; i < n; i++)
    if (!loch[i]) {
      zahlen[i] = deZahl(fehlGemischt[f++])
      buchstaben[i] = String(Math.floor(rng() * 10))
    }
  const material: EscapeMaterial = { art: 'lochschablone', groesse, zahlen, buchstaben, loch }
  return {
    bloecke: [
      aufgabe(
        'Berechnet die Aufgaben.',
        { ...emptyAnswer('gapText'), gapText: roh.map((k, i) => `${i + 1}. ${zeige(k.text)} = [[${deZahl(k.wert!)}]]`).join('\n') },
        roh.map((k, i) => `${i + 1}. ${k.rechnung} = ${deZahl(k.wert!)}`).join('\n'),
        'berechne'
      )
    ],
    material,
    code: wort.join(''),
    herleitung: `Löcher (zeilenweise): ${loecher.map((p) => `${zahlen[p]}→${buchstaben[p]}`).join(', ')}`,
    schritte: [
      'Berechnet alle Aufgaben.',
      'Sucht eure Ergebnisse im Zahlenfeld und schneidet genau diese Kästchen aus – so entsteht eine Lochschablone. (Digital: markiert die Kästchen.)',
      'Legt die Schablone deckungsgleich auf das Codefeld. Die Ziffern in den Löchern ergeben zeilenweise von links oben gelesen euren Code.'
    ],
    probleme
  }
}
