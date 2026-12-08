/**
 * Uhrzeit – „What's the time?" (08.12.2026, Auftrag der Lehrkraft für Green Line 1, Unit 2, Station 3; Memory
 * „gl1-wordorder-uhrzeit-2026-12-08"). Abgestimmt:
 *  - Aufgaben PER PROGRAMM, ohne KI – die Sprechweisen werden gerechnet und sind damit immer richtig.
 *  - Alle Wege aus dem Buch: o'clock, half past, quarter past/to, five … twenty-five past/to, „seven past four" und die
 *    Zahlenform („six forty-three", „one oh nine"). Beide Sprechweisen gelten, wo die Aufgabe keine verlangt.
 *  - Mit gezeichneter Uhr (Zifferblatt) – Feld `uhr` der Aufgabe („3:15"), gezeichnet von `uhrSvg`.
 *
 * Reine Funktionen ohne Oberfläche – für die Lern-App, die Aufgabenbank, das Arbeitsblatt und die Tests.
 */

/** Katalogkennung der Form (Grammatikthema ohne Teilformen) */
export const UHRZEIT_SCHLUESSEL = 'en.num.time'
export const istUhrzeitSchluessel = (k: string | undefined): boolean => String(k ?? '').replace(/^mix:/, '') === UHRZEIT_SCHLUESSEL

export interface Zeit {
  /** Stunde 1–12 */
  h: number
  /** Minute 0–59 */
  m: number
}

const EINER = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const ZEHNER: Record<number, string> = { 2: 'twenty', 3: 'thirty', 4: 'forty', 5: 'fifty' }

/** Zahlwort 0–59 („forty-three") */
export function zahlwort(n: number): string {
  if (n < 20) return EINER[n]
  const z = ZEHNER[Math.floor(n / 10)]
  return n % 10 ? `${z}-${EINER[n % 10]}` : z
}

const stundeVon = (h: number): number => ((((h - 1) % 12) + 12) % 12) + 1
const naechste = (h: number): number => stundeVon(h + 1)

/** „3:15", „15:15" oder „03:15" → { h: 3, m: 15 }; sonst null */
export function zeitLesen(s: string | undefined | null): Zeit | null {
  const t = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(String(s ?? ''))
  if (!t) return null
  const h = Number(t[1])
  const m = Number(t[2])
  if (h > 23 || m > 59) return null
  return { h: stundeVon(h === 0 ? 12 : h), m }
}
export const zeitText = (z: Zeit): string => `${z.h}:${String(z.m).padStart(2, '0')}`
const gleicheZeit = (a: Zeit, b: Zeit): boolean => a.h === b.h && a.m === b.m

/**
 * Mit past/to (Buch: „It's quarter past three", „It's five to three", „It's seven past four"). `mitA` = „a quarter",
 * `mitMinutes` = „seven minutes past four" (nur bei Minuten, die keine Fünfer sind).
 */
export function mitPastTo(z: Zeit, o: { mitA?: boolean; mitMinutes?: boolean } = {}): string {
  const H = zahlwort(z.h)
  const N = zahlwort(naechste(z.h))
  if (z.m === 0) return `${H} o'clock`
  if (z.m === 30) return `half past ${H}`
  if (z.m === 15) return `${o.mitA ? 'a ' : ''}quarter past ${H}`
  if (z.m === 45) return `${o.mitA ? 'a ' : ''}quarter to ${N}`
  const min = z.m < 30 ? z.m : 60 - z.m
  const w = `${zahlwort(min)}${o.mitMinutes && min % 5 ? (min === 1 ? ' minute' : ' minutes') : ''}`
  return z.m < 30 ? `${w} past ${H}` : `${w} to ${N}`
}

/** Nur mit Zahlen (Buch: „six forty-three", „one – 'oh' – nine"); volle Stunde „three o'clock" */
export function mitZahlen(z: Zeit): string {
  const H = zahlwort(z.h)
  if (z.m === 0) return `${H} o'clock`
  return z.m < 10 ? `${H} oh ${zahlwort(z.m)}` : `${H} ${zahlwort(z.m)}`
}

export type Sprechweise = 'pastto' | 'zahlen' | 'beide'

/** Alle gültigen Sprechweisen ohne „It's" – die erste ist die übliche */
export function sprechweisen(z: Zeit, welche: Sprechweise = 'beide'): string[] {
  const p = [mitPastTo(z), mitPastTo(z, { mitA: true }), mitPastTo(z, { mitMinutes: true })]
  const aus = [...(welche !== 'zahlen' ? p : []), ...(welche !== 'pastto' ? [mitZahlen(z)] : [])]
  return [...new Set(aus)]
}
/** Als Satz: „It's quarter past three." */
export const uhrSatz = (phrase: string): string => `It's ${phrase}.`
export const uhrSaetze = (z: Zeit, welche: Sprechweise = 'beide'): string[] => sprechweisen(z, welche).map(uhrSatz)
/** Lösung fürs Arbeitsblatt: „It's quarter past three. / It's three fifteen." */
export const uhrLoesungText = (z: Zeit, eintrag?: string): string =>
  `${eintrag ? `${eintrag} – ` : ''}${[mitPastTo(z), ...(z.m ? [mitZahlen(z)] : [])].map(uhrSatz).join(' / ')}`

/**
 * Bindestriche in Zahlwörtern zählen nicht (Antwortprüfung): „forty-three" = „forty three", „one-oh-nine" = „one oh nine".
 * Nur zwischen Zahlwörtern – andere Bindestriche bleiben.
 */
const ZAHL = '(?:oh|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty)'
const ZAHL_BINDESTRICH = new RegExp(`\\b(${ZAHL})\\s*[-–]\\s*(?=${ZAHL}\\b)`, 'gi')
export const zahlBindestricheEgal = (s: string): string => s.replace(ZAHL_BINDESTRICH, '$1 ').replace(ZAHL_BINDESTRICH, '$1 ')

/** Kurze Erklärung auf Deutsch – wie das Buch: past bis zur halben Stunde, to danach (mit der nächsten Stunde) */
export function uhrErklaerung(z: Zeit): string {
  const N = zahlwort(naechste(z.h))
  const p = mitPastTo(z)
  const zahlen = z.m ? ` Nur mit Zahlen: ${mitZahlen(z)}.` : ''
  if (z.m === 0) return `Der große Zeiger steht auf der 12 – volle Stunde: ${p}.`
  if (z.m <= 30) {
    const wie = z.m === 15 ? 'eine Viertelstunde' : z.m === 30 ? 'eine halbe Stunde' : `${z.m} Minute${z.m === 1 ? '' : 'n'}`
    return `${wie[0].toUpperCase()}${wie.slice(1)} nach der vollen Stunde → past: ${p}.${zahlen}`
  }
  const rest = 60 - z.m
  const wie = rest === 15 ? 'eine Viertelstunde' : `${rest} Minute${rest === 1 ? '' : 'n'}`
  return `Bis zur nächsten vollen Stunde fehlt ${wie} → to und schon die nächste Stunde (${N}): ${p}.${zahlen}`
}

// ---------------------------------------------------------------- Zifferblatt

/**
 * Zifferblatt als SVG (wie im Buch: Ziffern 1–12, Minutenstriche, kurzer Stunden- und langer Minutenzeiger). Der
 * Stundenzeiger rückt mit den Minuten weiter. `groesse` in der gewünschten Einheit (px bzw. mm über viewBox).
 */
export function uhrSvg(zeit: Zeit | string, o: { groesse?: number | string; farbe?: string; einheit?: string } = {}): string {
  const z = typeof zeit === 'string' ? zeitLesen(zeit) : zeit
  if (!z) return ''
  const farbe = o.farbe ?? '#1f2933'
  const g = o.groesse ?? 140
  const groesse = typeof g === 'number' ? `${g}${o.einheit ?? ''}` : g
  const r = (n: number): string => n.toFixed(2)
  const punkt = (winkel: number, abstand: number): [number, number] => {
    const w = ((winkel - 90) * Math.PI) / 180
    return [100 + abstand * Math.cos(w), 100 + abstand * Math.sin(w)]
  }
  const teile: string[] = []
  teile.push(`<circle cx="100" cy="100" r="94" fill="#ffffff" stroke="${farbe}" stroke-width="4"/>`)
  for (let i = 0; i < 60; i++) {
    const voll = i % 5 === 0
    const [x1, y1] = punkt(i * 6, voll ? 80 : 85)
    const [x2, y2] = punkt(i * 6, 90)
    teile.push(`<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}" stroke="${farbe}" stroke-width="${voll ? 3 : 1.2}" stroke-linecap="round"/>`)
  }
  for (let i = 1; i <= 12; i++) {
    const [x, y] = punkt(i * 30, 66)
    teile.push(
      `<text x="${r(x)}" y="${r(y)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="19" font-weight="700" fill="${farbe}">${i}</text>`
    )
  }
  const [hx, hy] = punkt(((z.h % 12) + z.m / 60) * 30, 44)
  const [mx, my] = punkt(z.m * 6, 74)
  teile.push(`<line x1="100" y1="100" x2="${r(hx)}" y2="${r(hy)}" stroke="${farbe}" stroke-width="8" stroke-linecap="round"/>`)
  teile.push(`<line x1="100" y1="100" x2="${r(mx)}" y2="${r(my)}" stroke="${farbe}" stroke-width="4.5" stroke-linecap="round"/>`)
  teile.push(`<circle cx="100" cy="100" r="6" fill="${farbe}"/>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${groesse}" height="${groesse}" role="img" aria-label="Uhr: ${zeitText(z)}">${teile.join('')}</svg>`
}

// ---------------------------------------------------------------- Aufgaben per Programm

export type UhrStufe = 'g' | 'm' | 'a'
export type UhrUebung = 'erkennen' | 'bilden' | 'anwenden' | 'unterscheiden' | 'fehler'
/** Rohe Bankaufgabe (wie in resources/grammatik-bank/*.json) */
export type UhrAufgabe = Record<string, unknown> & { art: string; uebung: UhrUebung; niveau: UhrStufe; loesungen: string[] }

/** Gleichmäßiger Zufall mit Startwert (mulberry32) – dieselbe Zahl gibt dieselben Aufgaben */
export function zufallAus(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Minuten je Stufe: grundlegend volle, halbe und Viertelstunden; mittel Fünfer; anspruchsvoll einzelne Minuten nahe der
 * vollen Stunde (Buch: „seven past four") – „twenty-eight to twelve" sagt niemand, dafür gibt es die Zahlenform
 */
const MINUTEN: Record<UhrStufe, number[]> = {
  g: [0, 15, 30, 45],
  m: [5, 10, 20, 25, 35, 40, 50, 55],
  a: Array.from({ length: 60 }, (_, i) => i).filter((i) => i % 5 !== 0 && (i < 15 || i > 45))
}

/** Kurze Sätze wie im Buch, zur Zeit passend (Morgen, Mittag, Abend) – Wortschatz Green Line 1 bis Unit 2 */
interface Vorlage {
  /** Text mit „{1}", „{2}" … für die Uhrzeiten */
  text: string
  /** Stundenbereich je Uhrzeit [von, bis] */
  stunden: [number, number][]
}
const DIALOGE: Vorlage[] = [
  { text: 'Ben: What\'s the time, please?\nMia: It\'s {1}.\nBen: Thank you. My bus is at {2}.', stunden: [[7, 7], [8, 8]] },
  { text: "Lucy: Mum, what's the time?\nMum: It's {1}.\nLucy: Oh no! The film starts at {2}!", stunden: [[6, 7], [8, 8]] },
  { text: "Tom: Excuse me, what's the time, please?\nWoman: It's {1}.\nTom: Thank you! I play football at {2}.", stunden: [[3, 3], [4, 5]] },
  { text: "Dad: What's the time, Emma?\nEmma: It's {1}.\nDad: OK. Your music lesson is at {2}.", stunden: [[2, 2], [3, 4]] },
  { text: "Jack: What's the time, please?\nGrandma: It's {1}.\nJack: Great! The party is at {2}.", stunden: [[4, 4], [5, 6]] },
  { text: "Olivia: Is it late? What's the time?\nLeo: It's {1}.\nOlivia: Oh! I go to bed at {2}.", stunden: [[8, 8], [9, 9]] }
]
const TAGESLAEUFE: Vorlage[] = [
  { text: 'On Mondays I get up at {1}. I have breakfast at {2}. School starts at {3}.', stunden: [[6, 6], [7, 7], [8, 8]] },
  { text: 'My brother gets up at {1}. He goes to school at {2}. He goes home at {3}.', stunden: [[6, 7], [7, 7], [1, 2]] },
  { text: 'After school I have lunch at {1}. I do my homework at {2}. At {3} I play football.', stunden: [[1, 1], [2, 3], [4, 5]] },
  { text: 'In the evenings we have dinner at {1}. We watch TV at {2}. I go to bed at {3}.', stunden: [[6, 6], [7, 7], [8, 9]] },
  { text: 'On Saturdays my sister gets up at {1}. She meets her friends at {2}. She goes home at {3}.', stunden: [[9, 9], [10, 11], [5, 6]] },
  { text: 'My mum gets up at {1}. She has breakfast at {2}. She goes to work at {3}.', stunden: [[5, 6], [6, 6], [7, 7]] }
]
const SATZ_ANFAENGE: { anfang: string; stunden: [number, number] }[] = [
  { anfang: 'I get up at', stunden: [6, 7] },
  { anfang: 'School starts at', stunden: [7, 8] },
  { anfang: 'We have lunch at', stunden: [12, 1] },
  { anfang: 'My brother goes to bed at', stunden: [8, 9] },
  { anfang: 'The film starts at', stunden: [7, 8] },
  { anfang: 'My dad goes to work at', stunden: [6, 7] },
  { anfang: 'I play football at', stunden: [3, 4] },
  { anfang: 'We watch TV at', stunden: [6, 7] }
]

/** Falsche Sprechweisen mit past/to – die typischen Fehler (past/to vertauscht, Stunde bei to nicht weitergezählt) */
function falscheSaetze(z: Zeit): string[] {
  const H = zahlwort(z.h)
  const N = zahlwort(naechste(z.h))
  const V = zahlwort(stundeVon(z.h - 1))
  const aus: string[] = []
  if (z.m === 0) aus.push(`${N} o'clock`, `half past ${H}`, `${V} o'clock`)
  else if (z.m === 30) aus.push(`half past ${N}`, `quarter past ${H}`, `half past ${V}`)
  else if (z.m < 30) {
    const w = z.m === 15 ? 'quarter' : zahlwort(z.m)
    aus.push(`${w} to ${H}`, `${w} past ${N}`, `${w} to ${N}`)
  } else {
    const w = z.m === 45 ? 'quarter' : zahlwort(60 - z.m)
    aus.push(`${w} to ${H}`, `${w} past ${N}`, `${w} past ${H}`)
  }
  const richtig = new Set(sprechweisen(z).map((x) => x.toLowerCase()))
  return [...new Set(aus)].filter((x) => !richtig.has(x.toLowerCase())).map(uhrSatz)
}

/**
 * Ein-Wort-Fehler mit eindeutiger Berichtigung: bei to die Stunde (Klassiker „quarter to three" für 3:45), bei past das
 * „past" (→ to), bei voller und halber Stunde die Stunde. Stundenwort und Minutenwort dürfen nicht gleich sein.
 */
function einWortFehler(z: Zeit): { satz: string; fehlerWort: string; korrektur: string } | null {
  const H = zahlwort(z.h)
  const N = zahlwort(naechste(z.h))
  const p = mitPastTo(z)
  const woerter = p.split(/\s+/)
  if (new Set(woerter).size !== woerter.length) return null
  if (z.m === 0) return { satz: uhrSatz(`${N} o'clock`), fehlerWort: N, korrektur: H }
  if (z.m === 30) return { satz: uhrSatz(`half past ${N}`), fehlerWort: N, korrektur: H }
  if (z.m > 30) {
    // „twenty to three" für 3:40 – die Stunde ist falsch
    const falsch = p.replace(new RegExp(`${N}$`), H)
    if (falsch.split(/\s+/).filter((w) => w === H).length !== 1) return null
    return { satz: uhrSatz(falsch), fehlerWort: H, korrektur: N }
  }
  return { satz: uhrSatz(p.replace(' past ', ' to ')), fehlerWort: 'to', korrektur: 'past' }
}

/** Zufällige Auswahl ohne Wiederholung */
const nimm = <T>(l: readonly T[], zufall: () => number): T => l[Math.floor(zufall() * l.length) % l.length]
const gemischt = <T>(l: readonly T[], zufall: () => number): T[] =>
  [...l]
    .map((x) => [zufall(), x] as const)
    .sort((p, q) => p[0] - q[0])
    .map(([, x]) => x)

/**
 * Aufgaben einer Übungsart und Stufe. `belegt` (Zeiten „h:mm") verhindert Wiederholungen über mehrere Aufrufe. Die
 * Formate je Übungsart folgen der Bank (4 Erkennen, 4 Bilden, 3 Anwenden, je 1 Unterscheiden und Fehler finden).
 */
export function uhrzeitAufgaben(uebung: UhrUebung, niveau: UhrStufe, anzahl: number, zufall: () => number, belegt: Set<string> = new Set()): UhrAufgabe[] {
  const zeit = (o: { stunden?: [number, number]; ohne0?: boolean; einWort?: boolean; mit?: number[] } = {}): Zeit => {
    const minuten = (o.mit ?? MINUTEN[niveau]).filter((m) => !(o.ohne0 && m === 0))
    for (let versuch = 0; versuch < 400; versuch++) {
      const [von, bis] = o.stunden ?? [1, 12]
      const spanne = ((bis - von + 12) % 12) + 1
      const z: Zeit = { h: stundeVon(von + Math.floor(zufall() * spanne)), m: nimm(minuten, zufall) }
      if (o.einWort && !einWortFehler(z)) continue
      if (belegt.has(zeitText(z)) && versuch < 300) continue
      belegt.add(zeitText(z))
      return z
    }
    return { h: 3, m: minuten[0] ?? 15 }
  }
  const basis = (art: string, x: Record<string, unknown>): UhrAufgabe => ({ art, uebung, niveau, ...x }) as UhrAufgabe
  // Anspruchsvoll: die Zahlenform wird ausdrücklich verlangt, sonst past/to (beide gelten, wo nichts verlangt ist)
  const formate: Record<UhrUebung, ((i: number) => UhrAufgabe)[]> = {
    erkennen: [
      () => {
        const z = zeit()
        const richtig = uhrSatz(mitPastTo(z))
        return basis('auswahl', {
          anweisung: 'Schau auf die Uhr. Welcher Satz passt?',
          satz: '___',
          uhr: zeitText(z),
          loesungen: [richtig],
          optionen: gemischt([richtig, ...falscheSaetze(z).slice(0, 2)], zufall),
          erklaerung: uhrErklaerung(z)
        })
      },
      () => {
        const zeiten: Zeit[] = []
        // Ein Paar mit Spiegelzeit (3:15 und 2:45 bzw. 3:45) – past und to unterscheiden
        const a = zeit({ ohne0: true, mit: MINUTEN[niveau].filter((m) => m && m !== 30) })
        zeiten.push(a)
        const spiegel: Zeit = { h: a.m < 30 ? a.h : naechste(a.h), m: 60 - a.m }
        if (!belegt.has(zeitText(spiegel))) (belegt.add(zeitText(spiegel)), zeiten.push(spiegel))
        while (zeiten.length < 4) {
          const z = zeit()
          if (!zeiten.some((x) => gleicheZeit(x, z))) zeiten.push(z)
        }
        const zahlen = niveau === 'a'
        const paare = gemischt(zeiten, zufall).map((z, i) => ({ links: zeitText(z), rechts: zahlen && i % 2 ? mitZahlen(z) : mitPastTo(z) }))
        return basis('zuordnen', {
          anweisung: 'Ordne jeder Uhrzeit die passenden Wörter zu.',
          satz: '',
          paare,
          loesungen: [paare.map((p) => `${p.links} ${p.rechts}`).join(' | ')],
          erklaerung: 'Bis zur halben Stunde past (nach), danach to (vor) und schon die nächste Stunde.'
        })
      },
      (i) => {
        const korrekt = i % 2 === 0 ? zufall() < 0.5 : zufall() < 0.4
        const z = zeit({ einWort: !korrekt })
        const f = einWortFehler(z)
        const anweisung = 'Schau auf die Uhr. Ist der Satz richtig oder falsch? Wenn er falsch ist, berichtige das falsche Wort.'
        if (korrekt || !f) {
          const s = uhrSatz(mitPastTo(z))
          return basis('richtigfalsch', { anweisung, satz: s, uhr: zeitText(z), korrekt: true, loesungen: [s], erklaerung: `Richtig: ${uhrErklaerung(z)}` })
        }
        return basis('richtigfalsch', {
          anweisung,
          satz: f.satz,
          uhr: zeitText(z),
          korrekt: false,
          fehlerWort: f.fehlerWort,
          loesungen: [f.korrektur],
          erklaerung: `Falsch: ${uhrErklaerung(z)}`
        })
      },
      () => {
        const z = zeit({ ohne0: true })
        const richtig = uhrSaetze(z, 'beide').filter((s, k, l) => k === 0 || s === l[l.length - 1])
        const falschZahl = uhrSatz(mitZahlen({ h: naechste(z.h), m: z.m }))
        const optionen = gemischt([...new Set([...richtig, ...falscheSaetze(z).slice(0, 2), falschZahl])], zufall)
        return basis('mehrfach', {
          anweisung: 'Schau auf die Uhr. Kreuze alle Sätze an, die passen.',
          satz: '',
          uhr: zeitText(z),
          optionen,
          loesungen: richtig,
          erklaerung: uhrErklaerung(z)
        })
      }
    ],
    bilden: [
      () => {
        const z = zeit()
        const p = mitPastTo(z)
        const [satz, loes] =
          z.m === 0
            ? [`It's ${zahlwort(z.h)} ___.`, ["o'clock"]]
            : z.m === 15 || z.m === 45
            ? [`It's ___ ${p.replace(/^quarter /, '')}.`, ['quarter', 'a quarter']]
            : z.m === 30
            ? [`It's ___ ${p.replace(/^half /, '')}.`, ['half']]
            : (() => {
                const min = z.m < 30 ? z.m : 60 - z.m
                const rest = p.split(' ').slice(-2).join(' ')
                return [`It's ___ ${rest}.`, [...new Set([zahlwort(min), `${zahlwort(min)} ${min === 1 ? 'minute' : 'minutes'}`])].slice(0, min % 5 ? 2 : 1)]
              })()
        return basis('luecke', {
          anweisung: 'Schau auf die Uhr und ergänze die Minuten.',
          satz,
          vorgabe: `(${zeitText(z)})`,
          uhr: zeitText(z),
          loesungen: loes,
          erklaerung: uhrErklaerung(z)
        })
      },
      () => {
        const z = zeit({ ohne0: niveau !== 'g', mit: niveau === 'g' ? [0, 30, 45] : MINUTEN[niveau].filter((m) => m > 30 || zufall() < 0.3) })
        const p = mitPastTo(z)
        const woerter = p.split(' ')
        const stunde = z.m === 0 ? woerter[0] : woerter[woerter.length - 1]
        const satz = z.m === 0 ? `It's ___ o'clock.` : `It's ${woerter.slice(0, -1).join(' ')} ___.`
        return basis('luecke', {
          anweisung: 'Schau auf die Uhr und ergänze die Stunde.',
          satz,
          vorgabe: `(${zeitText(z)})`,
          uhr: zeitText(z),
          loesungen: [stunde],
          erklaerung: uhrErklaerung(z)
        })
      },
      () => {
        const z = zeit()
        return basis('umformen', {
          anweisung: z.m ? 'Schau auf die Uhr. Schreib die Uhrzeit mit past oder to.' : "Schau auf die Uhr. Schreib die Uhrzeit mit o'clock.",
          satz: "What's the time, please?",
          uhr: zeitText(z),
          anfang: "It's",
          loesungen: uhrSaetze(z, 'pastto'),
          erklaerung: uhrErklaerung(z)
        })
      },
      (i) => {
        const z = zeit({ ohne0: true })
        const zurZahl = niveau === 'a' && i % 2 === 1
        return basis('umformen', {
          anweisung: zurZahl ? 'Sag die Uhrzeit anders – nur mit Zahlen.' : 'Sag die Uhrzeit anders – mit past oder to.',
          satz: zurZahl ? uhrSatz(mitPastTo(z)) : uhrSatz(mitZahlen(z)),
          anfang: "It's",
          loesungen: zurZahl ? uhrSaetze(z, 'zahlen') : uhrSaetze(z, 'pastto'),
          erklaerung: uhrErklaerung(z)
        })
      }
    ],
    anwenden: [
      (i) => lueckentextAus(nimm(DIALOGE, zufall), i, 'Lies den Dialog. Schreib die Uhrzeiten in Klammern in Wörtern.'),
      () => {
        const s = nimm(SATZ_ANFAENGE, zufall)
        const z = zeit({ stunden: s.stunden })
        return basis('umformen', {
          anweisung: 'Schreib den Satz ab und die Uhrzeit in Wörtern.',
          satz: `${s.anfang} ${zeitText(z)}.`,
          anfang: s.anfang,
          loesungen: sprechweisen(z).map((p) => `${s.anfang} ${p}.`).slice(0, 6),
          erklaerung: uhrErklaerung(z)
        })
      },
      (i) => lueckentextAus(nimm(TAGESLAEUFE, zufall), i, 'Lies den Text. Schreib die Uhrzeiten in Klammern in Wörtern.')
    ],
    unterscheiden: [
      () => {
        const z = zeit({ ohne0: true, mit: MINUTEN[niveau].filter((m) => m && m !== 30) })
        const p = mitPastTo(z)
        const richtig = z.m < 30 ? 'past' : 'to'
        return basis('auswahl', {
          anweisung: 'Schau auf die Uhr. past oder to?',
          satz: uhrSatz(p.replace(` ${richtig} `, ' ___ ')),
          uhr: zeitText(z),
          optionen: ['past', 'to'],
          loesungen: [richtig],
          erklaerung: uhrErklaerung(z)
        })
      }
    ],
    fehler: [
      () => {
        const z = zeit({ einWort: true })
        const f = einWortFehler(z)!
        return basis('fehler', {
          anweisung: 'Schau auf die Uhr. Ein Wort ist falsch. Finde es und berichtige es.',
          satz: f.satz,
          uhr: zeitText(z),
          fehlerWort: f.fehlerWort,
          loesungen: [f.korrektur],
          erklaerung: uhrErklaerung(z)
        })
      }
    ]
  }
  function lueckentextAus(v: Vorlage, _i: number, anweisung: string): UhrAufgabe {
    const zeiten = v.stunden.map((st) => zeit({ stunden: st }))
    let satz = v.text
    const luecken = zeiten.map((z, k) => {
      satz = satz.replace(`{${k + 1}}`, '___')
      return { vorgabe: `(${zeitText(z)})`, loesungen: sprechweisen(z).slice(0, 6) }
    })
    return basis('lueckentext', {
      anweisung,
      satz,
      luecken,
      loesungen: [luecken.map((l) => l.loesungen[0]).join(' | ')],
      erklaerung: 'Bis zur halben Stunde past, danach to und schon die nächste Stunde – oder nur mit Zahlen.'
    })
  }
  const liste = formate[uebung]
  return Array.from({ length: Math.max(0, anzahl) }, (_, i) => liste[i % liste.length](i))
}

/** Anzahl je Übungsart wie in der Bank (4/4/3/1/1) */
export const UHR_JE_UEBUNG: Record<UhrUebung, number> = { erkennen: 4, bilden: 4, anwenden: 3, unterscheiden: 1, fehler: 1 }

/** Ein vollständiger Satz Bankaufgaben: alle Übungsarten in allen Stufen (39 Aufgaben), mit Startwert wiederholbar */
export function uhrzeitBank(seed = 20261208): UhrAufgabe[] {
  const zufall = zufallAus(seed)
  const aus: UhrAufgabe[] = []
  for (const niveau of ['g', 'm', 'a'] as UhrStufe[]) {
    const belegt = new Set<string>()
    for (const u of Object.keys(UHR_JE_UEBUNG) as UhrUebung[]) aus.push(...uhrzeitAufgaben(u, niveau, UHR_JE_UEBUNG[u], zufall, belegt))
  }
  return aus
}

/** Regelkarte der Form */
export const UHRZEIT_REGEL = {
  titel: "Uhrzeit: What's the time?",
  erklaerung:
    "Bis zur halben Stunde sagst du past (nach): ten past three = 3:10, quarter past three = 3:15, half past three = 3:30. Danach sagst du to (vor) und nennst schon die NÄCHSTE Stunde: twenty to four = 3:40, quarter to four = 3:45. Zur vollen Stunde: three o'clock. Du kannst die Uhrzeit auch nur mit Zahlen sagen: 6:43 = six forty-three, 1:09 = one oh nine.",
  beispiele: ["It's quarter past three.", "It's twenty to four.", "It's six forty-three."]
}
