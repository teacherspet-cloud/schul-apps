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
 *    Ergebnissen werden ausgeschnitten und auf das gleich große Buchstabenfeld gelegt – zeilenweise gelesen ergibt sich ein
 *    themenfernes Lösungswort.
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { shuffle, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeMaterial } from '../model/types'
import type { EscapeRaetselAntwort } from './escape'
import { aufgabe, s, zeige, type Gebaut } from './escapeBasis'
import { AUFGABEN_ARTEN } from './escapeQualitaet'
import { deZahl, ganz, rechne, zahlAus } from './escapeRechnen'

const REGELN_EXP = {
  labyrinth:
    'FORM labyrinth (Labyrinth): GENAU 5 Aussagen (aussagen) zum Thema, jede eine Station auf dem Weg. Jede Aussage: text (kurz, eine mathematische Behauptung, die man prüfen muss – z. B. „Bei einer Abnahme um 20 % je Jahr ist der Faktor 0,8." oder „500 · 1,1² = 600"), wahr ("wahr" oder "falsch"), dazu – wenn die Aussage etwas ausrechnet – rechnung (der Ausdruck, z. B. „500 · 1,1^2") und behauptet (der in der Aussage behauptete Wert, z. B. „600"), sonst beide leer. Die rechnung berechnet GENAU die Größe, über die die Aussage etwas behauptet. Mindestens DREI Aussagen haben eine Rechnung. Mindestens zwei Aussagen sind wahr und mindestens zwei falsch; falsche Aussagen enthalten einen TYPISCHEN Fehler (falscher Faktor, linear statt exponentiell, falscher Exponent) und sind nicht offensichtlich. Die App baut den Weg und die Türen.',
  kreuzzahl:
    'FORM kreuzzahl (Kreuzzahlrätsel): GENAU 12 kurze Rechenaufgaben (kreuzaufgaben), jede mit text (mit allen nötigen Zahlen), rechnung (ein Ausdruck) und art. Alle Ergebnisse sind GANZE Zahlen mit 3 oder 4 Ziffern, alle verschieden, und ihre Endziffern sind möglichst bunt gemischt (nicht alle auf 0). Die App wählt daraus die Aufgaben, deren Ergebnisse sich zu einem Kreuzzahlgitter verketten lassen.',
  lochschablone:
    'FORM lochschablone (Lochschablone): Ein Lösungswort (loesungswort, ein THEMENFERNES Alltagswort mit 6–8 Buchstaben, nur A–Z, kein Fachbegriff, nichts aus der Geschichte) und GENAU so viele kurze Rechenaufgaben (kurzaufgaben) wie das Wort Buchstaben hat, jede mit text (mit allen nötigen Zahlen), rechnung, art und einer TYPISCHEN fehlrechnung. Alle richtigen Ergebnisse sind GANZE Zahlen, verschieden, höchstens fünfstellig; Fehlergebnisse unterscheiden sich von allen richtigen. Die App baut Zahlenfeld, Schablone und Buchstabenfeld.'
} as const

/** Dieselben Regeln für jedes andere Thema (18.12.2026): themenneutrale Beispiele, Fehler des jeweiligen Themas */
const REGELN_ALLG = {
  labyrinth:
    'FORM labyrinth (Labyrinth): GENAU 5 Aussagen (aussagen) zum THEMA, jede eine Station auf dem Weg. Jede Aussage: text (kurz, eine mathematische Behauptung, die man prüfen muss), wahr ("wahr" oder "falsch"), dazu – wenn die Aussage etwas ausrechnet – rechnung (der Ausdruck für GENAU die Größe, über die die Aussage etwas behauptet – z. B. bei „Die Hypotenuse ist 13 cm lang" die Rechnung „√(5^2 + 12^2)", nicht „5^2 + 12^2") und behauptet (der in der Aussage behauptete Wert, z. B. „13"), sonst beide leer. Mindestens DREI Aussagen haben eine Rechnung. Mindestens zwei Aussagen sind wahr und mindestens zwei falsch; falsche Aussagen enthalten einen TYPISCHEN Fehler des Themas und sind nicht offensichtlich. Die App baut den Weg und die Türen.',
  kreuzzahl:
    'FORM kreuzzahl (Kreuzzahlrätsel): GENAU 12 kurze Aufgaben zum THEMA (kreuzaufgaben – nicht bloß Grundrechenarten, wenn das Thema etwas anderes ist), jede mit text (mit allen nötigen Zahlen, ohne die Rechnung selbst), rechnung (ein Ausdruck) und art. Alle Ergebnisse sind GANZE Zahlen mit 3 oder 4 Ziffern, alle verschieden, und ihre Endziffern sind möglichst bunt gemischt (nicht alle auf 0). Die App wählt daraus die Aufgaben, deren Ergebnisse sich zu einem Kreuzzahlgitter verketten lassen.',
  lochschablone:
    'FORM lochschablone (Lochschablone): Ein Lösungswort (loesungswort, ein THEMENFERNES Alltagswort mit 6–8 Buchstaben, nur A–Z, kein Fachbegriff, nichts aus der Geschichte) und GENAU so viele kurze Aufgaben zum THEMA (kurzaufgaben) wie das Wort Buchstaben hat, jede mit text (mit allen nötigen Zahlen, ohne die Rechnung selbst), rechnung, art und einer TYPISCHEN fehlrechnung. Alle richtigen Ergebnisse sind GANZE Zahlen, verschieden, höchstens fünfstellig; Fehlergebnisse unterscheiden sich von allen richtigen. Die App baut Zahlenfeld, Schablone und Buchstabenfeld.'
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
  // Türen: richtige Tür bekommt eine Ziffer des Codes, falsche eine andere Ziffer; erste Ziffer nie 0
  const code: string[] = []
  const stationen = aussagen.map((a, i) => {
    const gut = String(i === 0 ? 1 + Math.floor(rng() * 9) : Math.floor(rng() * 10))
    let falsch = gut
    while (falsch === gut) falsch = String(Math.floor(rng() * 10))
    code.push(gut)
    return { aussage: a.text, richtig: (a.wahr ? 'wahr' : 'falsch') as 'wahr' | 'falsch', wahr: a.wahr ? gut : falsch, falsch: a.wahr ? falsch : gut }
  })
  // Validierung des Wegs: genau ein Weg zum Ziel, über die richtigen Türen
  const wege = labyrinthWege(labyrinthGraph(stationen))
  if (wege.length !== 1) return leer([`${marke}: Der Weg ist nicht eindeutig (${wege.length} Wege zum Ziel).`])
  // Felder gemischt beschriften: Stationen, Sackgassen (je Station eine) und Ziel bekommen zufällige Buchstaben
  const namen = shuffle('ABCDEFGHKLMNPRSTUVW'.split(''), rng).slice(0, stationen.length * 2 + 1)
  const feldSt = stationen.map((_, i) => namen[i])
  const feldSack = stationen.map((_, i) => namen[stationen.length + i])
  const ziel = namen[stationen.length * 2]
  const mitFeldern = stationen.map((st, i) => {
    const weiter = i + 1 < stationen.length ? feldSt[i + 1] : ziel
    const gut = st.richtig === 'wahr'
    return { ...st, feld: feldSt[i], zielWahr: gut ? weiter : feldSack[i], zielFalsch: gut ? feldSack[i] : weiter }
  })
  const material: EscapeMaterial = {
    art: 'labyrinth',
    stationen: mitFeldern,
    sackgassen: feldSack.map((f, i) => ({ feld: f, zurueck: feldSt[i] })),
    ziel
  }
  return {
    bloecke: [
      aufgabe(
        `Startet im Feld ${feldSt[0]}. Prüft dort die Aussage. Ist sie wahr, geht durch die Tür „wahr", sonst durch „falsch", und weiter zu dem Feld, das an der Tür steht. Notiert das Zeichen jeder Tür, durch die ihr geht.`,
        { ...emptyAnswer('gapText'), gapText: stationen.map((st, i) => `${i + 1}. Tür: [[${st.richtig === 'wahr' ? st.wahr : st.falsch}]]`).join('   ') },
        mitFeldern.map((st, i) => `${i + 1}. Feld ${st.feld}: ${st.richtig}`).join(' · '),
        'prüfe'
      )
    ],
    material,
    code: code.join(''),
    herleitung: mitFeldern.map((st, i) => `Feld ${st.feld}: ${st.richtig} → ${code[i]}`).join(' · '),
    schritte: [
      `Startet im Feld ${feldSt[0]}. Entscheidet, ob die Aussage wahr oder falsch ist – rechnet nach, wo es nötig ist.`,
      'Geht durch die passende Tür zum Feld, das dort steht. Landet ihr in einer Sackgasse, war die Entscheidung falsch: zurück und neu prüfen (das Zeichen dieser Tür streichen).',
      'Im Feld AUSGANG seid ihr durch. Die Zeichen der Türen auf eurem Weg ergeben der Reihe nach den Code.'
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
}

/**
 * Treppenkette: Eintrag i+1 beginnt an der letzten Ziffer von Eintrag i, abwechselnd waagerecht (nach rechts) und senkrecht
 * (nach unten). Gesucht wird die längste Kette (höchstens 6) aus den Ergebnissen; jede Zahl nur einmal.
 */
export function kreuzKette(zahlen: string[], hoechstens = 6): number[] {
  let beste: number[] = []
  const gehe = (kette: number[]): void => {
    if (kette.length > beste.length) beste = [...kette]
    if (kette.length >= hoechstens) return
    const letzte = zahlen[kette[kette.length - 1]]
    for (let i = 0; i < zahlen.length; i++) if (!kette.includes(i) && zahlen[i][0] === letzte[letzte.length - 1]) gehe([...kette, i])
  }
  for (let i = 0; i < zahlen.length; i++) gehe([i])
  return beste
}

/** Lage der Einträge im Gitter (Treppe von links oben nach rechts unten) */
export function kreuzLage(kette: string[]): KreuzEintrag[] {
  const aus: KreuzEintrag[] = []
  let r = 0
  let c = 0
  kette.forEach((zahl, i) => {
    const richtung = i % 2 === 0 ? 'waagerecht' : 'senkrecht'
    aus.push({ zahl, richtung, r, c })
    if (richtung === 'waagerecht') c += zahl.length - 1
    else r += zahl.length - 1
  })
  return aus
}

/** Gitter aus den Einträgen; null, wenn sich zwei Einträge in einer Zelle widersprechen */
export function kreuzGitter(lage: KreuzEintrag[]): Map<string, string> | null {
  const zellen = new Map<string, string>()
  for (const e of lage)
    for (let k = 0; k < e.zahl.length; k++) {
      const key = e.richtung === 'waagerecht' ? `${e.r},${e.c + k}` : `${e.r + k},${e.c}`
      const alt = zellen.get(key)
      if (alt !== undefined && alt !== e.zahl[k]) return null
      zellen.set(key, e.zahl[k])
    }
  return zellen
}

export function baueKreuzzahl(r: EscapeRaetselAntwort & NeuAntwort, nr: number, rng: Rng): Gebaut & { genutzt: number[] } {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Kreuzzahl)`
  const pool = (r.kreuzaufgaben ?? []).map((k, i) => ({ i, text: s(k.text), rechnung: s(k.rechnung), wert: glatt(rechne(s(k.rechnung))) }))
  const brauchbar = pool.filter((k) => k.text && k.wert !== null && ganz(k.wert) && k.wert >= 100 && k.wert <= 9999)
  const eindeutig = brauchbar.filter((k, i) => brauchbar.findIndex((x) => x.wert === k.wert) === i)
  if (eindeutig.length < 6)
    return { ...leer([`${marke}: Zu wenige brauchbare Aufgaben mit drei- oder vierstelligem, ganzem Ergebnis (${eindeutig.length}, nötig 12).`]), genutzt: [] }
  const zahlen = eindeutig.map((k) => String(k.wert))
  const kette = kreuzKette(zahlen)
  if (kette.length < 3)
    return {
      ...leer([
        `${marke}: Die Ergebnisse lassen sich nicht zu einem Gitter verketten (Endziffer eines Ergebnisses = Anfangsziffer eines anderen; gefunden: ${kette.length} von mindestens 3). Ergebnisse mit bunter gemischten Anfangs- und Endziffern wählen.`
      ]),
      genutzt: []
    }
  const lage = kreuzLage(kette.map((i) => zahlen[i]))
  const gitter = kreuzGitter(lage)
  if (!gitter) return { ...leer([`${marke}: Gitter widersprüchlich.`]), genutzt: [] }
  // Kreuzungen (Zellen in zwei Einträgen) sind die Selbstkontrolle; der Code nimmt drei andere Zellen, erste Ziffer ≠ 0
  const zaehl = new Map<string, number>()
  for (const e of lage)
    for (let k = 0; k < e.zahl.length; k++) {
      const key = e.richtung === 'waagerecht' ? `${e.r},${e.c + k}` : `${e.r + k},${e.c}`
      zaehl.set(key, (zaehl.get(key) ?? 0) + 1)
    }
  const frei = [...gitter.keys()].filter((k) => zaehl.get(k) === 1)
  const ordnung = (k: string): number => {
    const [a, b] = k.split(',').map(Number)
    return a * 100 + b
  }
  let markiert: string[] = []
  for (let v = 0; v < 50; v++) {
    markiert = shuffle(frei, rng)
      .slice(0, 3)
      .sort((a, b) => ordnung(a) - ordnung(b))
    if (markiert.length === 3 && gitter.get(markiert[0]) !== '0') break
  }
  if (markiert.length < 3 || gitter.get(markiert[0]) === '0') return { ...leer([`${marke}: Zu wenige freie Felder für den Code.`]), genutzt: [] }
  const code = markiert.map((k) => gitter.get(k)).join('')
  const zeilen = Math.max(...[...gitter.keys()].map((k) => Number(k.split(',')[0]))) + 1
  const spalten = Math.max(...[...gitter.keys()].map((k) => Number(k.split(',')[1]))) + 1
  const genutzt = kette.map((i) => eindeutig[i])
  const material: EscapeMaterial = {
    art: 'kreuzzahl',
    zeilen,
    spalten,
    zellen: [...gitter.entries()].map(([k, ziffer]) => {
      const [rr, cc] = k.split(',').map(Number)
      const start = lage.findIndex((e) => e.r === rr && e.c === cc)
      return { r: rr, c: cc, ziffer, ...(start >= 0 ? { nr: start + 1 } : {}), ...(markiert.includes(k) ? { markiert: true } : {}) }
    }),
    eintraege: lage.map((e, i) => ({ nr: i + 1, richtung: e.richtung, text: genutzt[i].text }))
  }
  return {
    bloecke: [
      aufgabe(
        'Berechnet die Aufgaben und tragt die Ergebnisse ins Gitter ein – eine Ziffer je Kästchen.',
        {
          ...emptyAnswer('gapText'),
          gapText: lage.map((e, i) => `${i + 1} (${e.richtung}): ${zeige(genutzt[i].text)} = [[${deZahl(Number(e.zahl))}]]`).join('\n')
        },
        lage.map((e, i) => `${i + 1}: ${genutzt[i].rechnung} = ${e.zahl}`).join('\n'),
        'berechne'
      )
    ],
    material,
    code,
    herleitung: `Kette ${lage.map((e) => e.zahl).join(' → ')}; markierte Felder: ${code}`,
    schritte: [
      'Berechnet die Aufgaben 1, 2, 3 … und tragt die Ergebnisse ins Gitter ein (waagerecht nach rechts, senkrecht nach unten).',
      'Jeder Eintrag beginnt im letzten Kästchen des vorigen – passt eine Ziffer dort nicht, steckt in einer der beiden Aufgaben ein Fehler.',
      'Die Ziffern in den grau markierten Kästchen ergeben von oben nach unten (in einer Zeile von links nach rechts) den Code.'
    ],
    probleme,
    genutzt: genutzt.map((k) => k.i)
  }
}

// ---------- Lochschablone ----------

const BUCHSTABEN = 'ABCDEFGHIJKLMNOPRSTUVWZ'

export function baueLochschablone(r: EscapeRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const probleme: string[] = []
  const marke = `Rätsel ${nr} (Lochschablone)`
  const wort = s(r.loesungswort).toUpperCase().replace(/ß/g, 'SS')
  const roh = (r.kurzaufgaben ?? []).map((k) => ({
    text: s(k.text),
    rechnung: s(k.rechnung),
    wert: glatt(rechne(s(k.rechnung))),
    fehl: glatt(rechne(s(k.fehlrechnung)))
  }))
  if (wort.length < 5 || wort.length > 9 || !/^[A-ZÄÖÜ]+$/.test(wort)) probleme.push(`${marke}: Das Lösungswort „${wort}" ist ungeeignet (5–9 Buchstaben A–Z).`)
  if (roh.length !== wort.length) probleme.push(`${marke}: ${roh.length} Aufgaben für ${wort.length} Buchstaben.`)
  const unklar = roh.filter((k) => k.wert === null || !ganz(k.wert) || k.wert <= 0)
  if (unklar.length) probleme.push(`${marke}: Aufgaben ohne glattes, positives Ergebnis: ${unklar.map((k) => `„${k.rechnung}"`).join(', ')}.`)
  if (new Set(roh.map((k) => k.wert)).size < roh.length) probleme.push(`${marke}: Zwei Aufgaben haben dasselbe Ergebnis.`)
  if (probleme.length) return leer(probleme)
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
  // Löcher: zufällige Lage; das Wort wird zeilenweise gelesen → Buchstaben in der Reihenfolge der Löcher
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
      buchstaben[i] = BUCHSTABEN[Math.floor(rng() * BUCHSTABEN.length)]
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
    code: wort,
    herleitung: `Löcher (zeilenweise): ${loecher.map((p) => `${zahlen[p]}→${buchstaben[p]}`).join(', ')}`,
    schritte: [
      'Berechnet alle Aufgaben.',
      'Sucht eure Ergebnisse im Zahlenfeld und schneidet genau diese Kästchen aus – so entsteht eine Lochschablone. (Digital: markiert die Kästchen.)',
      'Legt die Schablone deckungsgleich auf das Buchstabenfeld. Die Buchstaben in den Löchern ergeben zeilenweise von links oben gelesen das Lösungswort – das ist euer Code.'
    ],
    probleme
  }
}
