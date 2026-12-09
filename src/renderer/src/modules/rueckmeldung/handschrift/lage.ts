/**
 * Handschrift vermessen (09.12.2026, abgestimmt mit der Lehrkraft): Bei handschriftlichen Abgaben bleibt im Bogen die
 * Handschrift stehen und wird markiert wie von einer Lehrkraft mit Rotstift – Unterstreichung an der Stelle, die
 * Verbesserung darüber, Zeichen und Kommentar am Rand auf Höhe der Zeile. Dafür braucht die App die Lage jedes Wortes.
 *
 * Weg (für iPad-PDFs, Scans und Fotos gleich):
 * 1. Die KI schreibt die Arbeit ZEILENWEISE ab, je Zeile mit ihrer ungefähren Höhe auf der Seite.
 * 2. Die App sucht im Seitenbild die Schreibzeilen: Tinte per örtlicher Schwelle, Schreiblinien des Blatts (lange
 *    waagerechte Striche) als Raster; ohne Linien die Tintenbänder, zu hohe Bänder an der dünnsten Stelle geteilt.
 * 3. Die Zeilen der Abschrift werden den gefundenen Zeilen zugeordnet (Reihenfolge bleibt, Höhe entscheidet).
 * 4. In jeder Zeile teilen die größten Lücken die Tinte in so viele Wörter, wie die Abschrift dort hat.
 * 5. Ein Kommentar der KI hängt über sein wörtliches Zitat an diesen Wörtern.
 *
 * Alles hier ist reine Rechnung (Graustufen-Feld rein, Kästen in Prozent der Seite raus) – prüfbar ohne Browser.
 */

/** Kasten in Prozent der Seitenbreite bzw. -höhe */
export interface Kasten {
  x: number
  y: number
  w: number
  h: number
}

/** Eine Zeile der Abschrift, wie die KI sie liefert */
export interface AbschriftZeile {
  /** Seite (0 = erstes Bild) */
  seite: number
  /** Mitte der Zeile in Prozent der Bildhöhe (Schätzung der KI) */
  y: number
  text: string
  /** Beginnt mit dieser Zeile ein neuer Absatz? */
  absatz?: boolean
}

export interface HandWort {
  t: string
  k: Kasten
}

export interface HandZeile {
  seite: number
  text: string
  /** Höhe laut Abschrift (Prozent) – solange die Zeile noch nicht im Bild vermessen ist */
  y?: number
  absatz?: boolean
  /** Kasten der ganzen Zeile – fehlt, wenn die Zeile im Bild nicht gefunden wurde */
  k?: Kasten
  woerter: HandWort[]
}

/** Vermessene Handschrift einer Abgabe – gespeichert an der Abgabe */
export interface Handschrift {
  /** Seitenmaße der Bilder in Pixeln (für das Seitenverhältnis) */
  seiten: { b: number; h: number }[]
  zeilen: HandZeile[]
}

/** Graustufenbild (0 = schwarz, 255 = weiß) */
export interface Grau {
  b: number
  h: number
  px: Uint8Array | Uint8ClampedArray | number[]
}

/** Tinte (1) und die gefundenen Schreiblinien (Pixelzeilen) */
export interface Tinte {
  b: number
  h: number
  dunkel: Uint8Array
  linien: number[]
}

const runde = (x: number): number => Math.round(x * 100) / 100

/**
 * Tinte finden: örtliche Schwelle (Mittel eines Fensters, robust gegen Schatten auf Fotos), danach lange waagerechte
 * Striche (Schreiblinien, Rahmen) und lange senkrechte (Randlinie) entfernen. Die Lage der Schreiblinien merkt sie sich.
 */
export function tinteFinden(g: Grau): Tinte {
  const { b: W, h: H, px } = g
  const k = Math.max(15, Math.round(W / 40)) | 1
  const r = k >> 1
  // Integralbild für das Fenstermittel
  const ii = new Float64Array((W + 1) * (H + 1))
  for (let y = 0; y < H; y++) {
    let zeile = 0
    for (let x = 0; x < W; x++) {
      zeile += px[y * W + x]
      ii[(y + 1) * (W + 1) + x + 1] = ii[y * (W + 1) + x + 1] + zeile
    }
  }
  const dunkel = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(H, y + r + 1)
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(W, x + r + 1)
      const summe = ii[y1 * (W + 1) + x1] - ii[y0 * (W + 1) + x1] - ii[y1 * (W + 1) + x0] + ii[y0 * (W + 1) + x0]
      const mittel = summe / ((y1 - y0) * (x1 - x0))
      const v = px[y * W + x]
      if (v < mittel * 0.82 && v < 200) dunkel[y * W + x] = 1
    }
  }
  // Lange waagerechte Läufe entfernen (Schreiblinien); Pixelzeilen mit langer Linie merken
  const lang = Math.round(W * 0.12)
  const linienLaenge = new Float64Array(H)
  for (let y = 0; y < H; y++) {
    let x = 0
    while (x < W) {
      if (!dunkel[y * W + x]) {
        x++
        continue
      }
      let e = x
      while (e < W && dunkel[y * W + e]) e++
      if (e - x > lang) {
        dunkel.fill(0, y * W + x, y * W + e)
        linienLaenge[y] += e - x
      }
      x = e
    }
  }
  // Unterbrochene Linien (JPEG, dünn gerendert – Befund 09.12.2026): Pixelzeilen, die über weite Strecken dunkel sind,
  // sind Schreiblinien, auch wenn kein einzelner Lauf lang genug ist
  // – aber nur, wenn die Zeilen knapp darüber und darunter viel heller sind (Linie dünn; Schrift ist überall dicht)
  const proZeile = new Float64Array(H)
  for (let y = 0; y < H; y++) {
    let n = 0
    for (let x = 0; x < W; x++) n += dunkel[y * W + x]
    proZeile[y] = n
  }
  const loeschen: number[] = []
  for (let y = 0; y < H; y++) {
    const n = proZeile[y]
    if (n <= W * 0.35) continue
    const umfeld = Math.max(proZeile[Math.max(0, y - 3)], proZeile[Math.min(H - 1, y + 3)])
    if (n > umfeld * 2.5) loeschen.push(y)
  }
  for (const y of loeschen) {
    linienLaenge[y] += proZeile[y]
    dunkel.fill(0, y * W, (y + 1) * W)
  }
  const langS = Math.round(H * 0.1)
  for (let x = 0; x < W; x++) {
    let y = 0
    while (y < H) {
      if (!dunkel[y * W + x]) {
        y++
        continue
      }
      let e = y
      while (e < H && dunkel[e * W + x]) e++
      if (e - y > langS) for (let z = y; z < e; z++) dunkel[z * W + x] = 0
      y = e
    }
  }
  // Schreiblinien: Pixelzeilen mit Linien über mindestens 30 % der Breite, benachbarte zusammengefasst
  const linien: number[] = []
  let gruppe: number[] = []
  const schliesse = (): void => {
    if (gruppe.length) linien.push(Math.round(gruppe.reduce((s, v) => s + v, 0) / gruppe.length))
    gruppe = []
  }
  for (let y = 0; y < H; y++) {
    if (linienLaenge[y] > W * 0.3) {
      if (gruppe.length && y - gruppe[gruppe.length - 1] > 2) schliesse()
      gruppe.push(y)
    }
  }
  schliesse()
  return { b: W, h: H, dunkel, linien }
}

/** Tinte je Pixelzeile */
function zeilenProfil(t: Tinte): Float64Array {
  const p = new Float64Array(t.h)
  for (let y = 0; y < t.h; y++) {
    let s = 0
    for (let x = 0; x < t.b; x++) s += t.dunkel[y * t.b + x]
    p[y] = s
  }
  return p
}

const median = (a: number[]): number => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}

/**
 * Schreibzeilen einer Seite als Pixelbänder [oben, unten]. Mit Schreiblinien: der Raum über jeder Linie (bis zur
 * vorigen), sofern Tinte darin ist. Ohne Linien: Tintenbänder; zu hohe Bänder werden an der dünnsten Stelle geteilt.
 */
export function zeilenFinden(t: Tinte): [number, number][] {
  const prof = zeilenProfil(t)
  const schwelle = Math.max(2, t.b * 0.004)
  const tinteIn = (a: number, b: number): number => {
    let s = 0
    for (let y = Math.max(0, a); y < Math.min(t.h, b); y++) s += prof[y]
    return s
  }
  const lin = t.linien
  if (lin.length >= 3) {
    const abstand = median(lin.slice(1).map((y, i) => y - lin[i]))
    const out: [number, number][] = []
    lin.forEach((ly, i) => {
      const oben = i === 0 || ly - lin[i - 1] > abstand * 1.5 ? Math.round(ly - abstand) : lin[i - 1]
      const a = Math.max(0, oben + 1)
      // Nur Zeilen mit echter Tinte (nicht bloß Unterlängen der Zeile darüber): Tinte in der unteren Hälfte
      if (tinteIn(a + Math.round((ly - a) / 2), ly) > schwelle * 4) out.push([a, ly])
    })
    if (out.length) return out
  }
  // Ohne Schreiblinien: Tintenbänder
  const baender: [number, number][] = []
  let y = 0
  while (y < t.h) {
    if (prof[y] <= schwelle) {
      y++
      continue
    }
    let e = y
    while (e < t.h && prof[e] > schwelle) e++
    if (baender.length && y - baender[baender.length - 1][1] < 4) baender[baender.length - 1][1] = e
    else baender.push([y, e])
    y = e
  }
  const echt = baender.filter(([a, b]) => b - a >= 5)
  const typisch = median(echt.map(([a, b]) => b - a))
  const out: [number, number][] = []
  for (const [a, b] of echt) {
    const n = typisch > 0 ? Math.round((b - a) / typisch) : 1
    if (n < 2) {
      out.push([a, b])
      continue
    }
    // Zu hoch: n Zeilen, Schnitt jeweils an der dünnsten Stelle um die gleichmäßige Teilung
    let start = a
    for (let i = 1; i < n; i++) {
      const soll = a + ((b - a) * i) / n
      const spiel = (b - a) / n / 3
      let best = Math.round(soll)
      for (let z = Math.round(soll - spiel); z <= Math.round(soll + spiel); z++) if (prof[z] < prof[best]) best = z
      out.push([start, best])
      start = best
    }
    out.push([start, b])
  }
  return out
}

/**
 * Wörter einer Zeile: waagerechte Lage [links, rechts] in Pixeln. Gesucht wird im Kern der Zeile (ohne die oberen 30 %,
 * dort hängen Unterlängen der Zeile darüber). Welche Lücken Wörter trennen, entscheidet eine Abwägung: große Lücken
 * und Wortbreiten passend zur Buchstabenzahl der Abschrift („black - and - white" bleibt ein Wort, „B uddy" auch).
 */
export function woerterFinden(t: Tinte, band: [number, number], woerter: string[]): [number, number][] {
  const anzahl = woerter.length
  const [a, b] = band
  const kern = a + Math.round((b - a) * 0.3)
  const zaehler = new Uint16Array(t.b)
  for (let y = kern; y < b; y++) for (let x = 0; x < t.b; x++) zaehler[x] += t.dunkel[y * t.b + x]
  // Eine Spalte zählt erst ab zwei Tintenpunkten – einzelne Pixel (Linienreste, Rauschen) verbinden sonst alle Wörter
  const spalte = zaehler.map((n) => (n >= 2 ? 1 : 0))
  // Tintenstücke (zwischen ihnen die Lücken)
  const stuecke: [number, number][] = []
  let x = 0
  while (x < t.b) {
    if (!spalte[x]) {
      x++
      continue
    }
    let e = x
    while (e < t.b && spalte[e]) e++
    stuecke.push([x, e])
    x = e
  }
  // Schmale Reste abseits am Anfang oder Ende (Randlinie des Blatts, Staub) gehören nicht zur Zeile
  const hoeheZ = b - a
  const rest = (s: [number, number]): boolean => s[1] - s[0] < hoeheZ * 0.35
  while (stuecke.length > 1 && rest(stuecke[stuecke.length - 1]) && stuecke[stuecke.length - 1][0] - stuecke[stuecke.length - 2][1] > hoeheZ * 0.8)
    stuecke.pop()
  while (stuecke.length > 1 && rest(stuecke[0]) && stuecke[1][0] - stuecke[0][1] > hoeheZ * 0.8) stuecke.shift()
  if (!stuecke.length || anzahl < 1) return []
  const links = stuecke[0][0]
  const laenge = Math.max(1, stuecke[stuecke.length - 1][1] - links)
  if (anzahl === 1 || stuecke.length === 1) return [[links, stuecke[stuecke.length - 1][1]]]
  // Kandidaten: Lücken ab einer Mindestbreite (sehr kleine Abstände trennen nie Wörter)
  const mindest = Math.max(2, (b - a) * 0.08)
  const kand = stuecke
    .slice(1)
    .map((s, i) => ({ i, breite: s[0] - stuecke[i][1] }))
    .filter((l) => l.breite >= mindest)
  const groesste = Math.max(1, ...kand.map((l) => l.breite))
  // Erwartete Breite je Wort nach Buchstaben (Satzzeichen zählen halb)
  const gewicht = woerter.map((w) => Math.max(1, w.replace(/[^\p{L}\p{N}]/gu, '').length + (w.length - w.replace(/[^\p{L}\p{N}]/gu, '').length) * 0.5))
  const summe = gewicht.reduce((p, q) => p + q, 0)
  const soll = gewicht.map((g) => (g / summe) * laenge * 0.86)
  const k = anzahl - 1
  const m = kand.length
  if (m <= k) {
    // Zu wenige Lücken: alle nehmen
    const out: [number, number][] = []
    let start = links
    for (const l of kand) {
      out.push([start, stuecke[l.i][1]])
      start = stuecke[l.i + 1][0]
    }
    out.push([start, stuecke[stuecke.length - 1][1]])
    return out
  }
  // d[j][c]: beste Kosten, wenn Lücke c als j-te Trennung (0-basiert) gewählt ist
  const ende = (c: number): number => stuecke[kand[c].i][1]
  const anfang = (c: number): number => stuecke[kand[c].i + 1][0]
  const wortKosten = (w: number, von: number, bis: number): number => (Math.abs(bis - von - soll[w]) / laenge) * 6
  const lueckeLohn = (c: number): number => (kand[c].breite / groesste) * 1.2
  const d: number[][] = Array.from({ length: k }, () => new Array<number>(m).fill(Infinity))
  const vor: number[][] = Array.from({ length: k }, () => new Array<number>(m).fill(-1))
  for (let c = 0; c < m; c++) d[0][c] = wortKosten(0, links, ende(c)) - lueckeLohn(c)
  for (let j = 1; j < k; j++)
    for (let c = j; c < m; c++)
      for (let p = j - 1; p < c; p++) {
        const v = d[j - 1][p] + wortKosten(j, anfang(p), ende(c)) - lueckeLohn(c)
        if (v < d[j][c]) {
          d[j][c] = v
          vor[j][c] = p
        }
      }
  let best = -1
  let bestWert = Infinity
  for (let c = k - 1; c < m; c++) {
    const v = d[k - 1][c] + wortKosten(k, anfang(c), stuecke[stuecke.length - 1][1])
    if (v < bestWert) {
      bestWert = v
      best = c
    }
  }
  const gewaehlt: number[] = []
  for (let j = k - 1, c = best; j >= 0 && c >= 0; c = vor[j][c], j--) gewaehlt.unshift(c)
  const out: [number, number][] = []
  let start = links
  for (const c of gewaehlt) {
    out.push([start, ende(c)])
    start = anfang(c)
  }
  out.push([start, stuecke[stuecke.length - 1][1]])
  return out
}

/**
 * Zeilen der Abschrift den gefundenen Zeilen zuordnen – Reihenfolge bleibt. Gefundene Zeilen vor der ersten und nach
 * der letzten Abschriftzeile (Kopf, gedruckter Text) kosten nichts, übersprungene dazwischen etwas, eine Abschriftzeile
 * ohne Partner viel. Die Höhe der KI zählt nur schwach – ihre Schätzung driftet oft über die Seite.
 * Liefert je Abschriftzeile den Index der gefundenen Zeile oder -1.
 */
export function zeilenZuordnen(soll: number[], ist: number[], zeilenHoehe = 3): number[] {
  const n = soll.length
  const m = ist.length
  const fehlen = zeilenHoehe * 4
  const luecke = zeilenHoehe * 1.2
  const d: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(Infinity))
  const weg: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let j = 0; j <= m; j++) d[0][j] = 0
  for (let i = 1; i <= n; i++) {
    d[i][0] = d[i - 1][0] + fehlen
    weg[i][0] = 1
    for (let j = 1; j <= m; j++) {
      const paar = d[i - 1][j - 1] + Math.abs(soll[i - 1] - ist[j - 1]) * 0.5
      const ohne = d[i - 1][j] + fehlen
      const ueber = d[i][j - 1] + (i < n ? luecke : 0)
      if (paar <= ohne && paar <= ueber) {
        d[i][j] = paar
        weg[i][j] = 0
      } else if (ohne <= ueber) {
        d[i][j] = ohne
        weg[i][j] = 1
      } else {
        d[i][j] = ueber
        weg[i][j] = 2
      }
    }
  }
  const out = new Array<number>(n).fill(-1)
  let i = n
  let j = m
  while (i > 0) {
    if (j === 0 || weg[i][j] === 1) {
      i--
      continue
    }
    if (weg[i][j] === 2) {
      j--
      continue
    }
    out[i - 1] = j - 1
    i--
    j--
  }
  return out
}

export const woerterVon = (text: string): string[] => text.split(/\s+/).filter(Boolean)

/**
 * Eine Seite vermessen: Zeilen finden, den Abschriftzeilen dieser Seite zuordnen, Wörter je Zeile. Liefert die
 * Zeilen der Seite in der Reihenfolge der Abschrift (Kästen in Prozent).
 */
export function seiteVermessen(t: Tinte, zeilen: AbschriftZeile[]): HandZeile[] {
  const baender = zeilenFinden(t)
  const mitte = baender.map(([a, b]) => ((a + b) / 2 / t.h) * 100)
  const zeilenHoehe = baender.length ? (median(baender.map(([a, b]) => b - a)) / t.h) * 100 : 3
  const zu = zeilenZuordnen(
    zeilen.map((z) => z.y),
    mitte,
    Math.max(1.5, zeilenHoehe)
  )
  return zeilen.map((z, i) => {
    const w = woerterVon(z.text)
    const basis: HandZeile = { seite: z.seite, text: z.text, ...(z.absatz ? { absatz: true } : {}), woerter: [] }
    if (zu[i] < 0 || !w.length) return basis
    const band = baender[zu[i]]
    const lagen = woerterFinden(t, band, w)
    if (!lagen.length) return basis
    const y = (band[0] / t.h) * 100
    const h = ((band[1] - band[0]) / t.h) * 100
    const kasten = (l: [number, number]): Kasten => ({ x: runde((l[0] / t.b) * 100), y: runde(y), w: runde(((l[1] - l[0]) / t.b) * 100), h: runde(h) })
    // Weniger Lücken als Wörter: die übrigen Wörter teilen sich das letzte Stück anteilig nach Buchstaben
    const woerter: HandWort[] = []
    for (let k = 0; k < w.length; k++) {
      if (k < lagen.length - 1 || lagen.length === w.length) {
        woerter.push({ t: w[k], k: kasten(lagen[k]) })
        continue
      }
      const rest = w.slice(lagen.length - 1)
      const [l0, l1] = lagen[lagen.length - 1]
      const gesamt = rest.reduce((s, x) => s + x.length + 1, 0)
      let pos = l0
      for (const x of rest) {
        const breite = ((l1 - l0) * (x.length + 1)) / gesamt
        woerter.push({ t: x, k: kasten([Math.round(pos), Math.round(pos + breite)]) })
        pos += breite
      }
      break
    }
    const links = Math.min(...woerter.map((x) => x.k.x))
    const rechts = Math.max(...woerter.map((x) => x.k.x + x.k.w))
    return { ...basis, k: { x: runde(links), y: runde(y), w: runde(rechts - links), h: runde(h) }, woerter }
  })
}

// ---------- Stellen der Kommentare ----------

/** Wort für den Vergleich: klein, ohne Satzzeichen und Anführungen */
export const wortNorm = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')

function aehnlich(a: string, b: string): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (Math.min(a.length, b.length) < 4) return false
  // Höchstens ein Zeichen Unterschied (Abschrift und Zitat der KI weichen manchmal leicht ab)
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let fehler = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    if (++fehler > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else {
      i++
      j++
    }
  }
  return fehler + (a.length - i) + (b.length - j) <= 1
}

/** Eine markierte Stelle: Seite und Kasten (je Zeile ein Kasten) */
export interface Stelle extends Kasten {
  seite: number
}

/**
 * Die Stelle eines Zitats in der Handschrift: alle Fundstellen der Wortfolge, die nächste zum Hinweis der KI (Seite,
 * Höhe) bzw. – ohne Hinweis – die erste nach `nach` (Reihenfolge der Kommentare). Liefert je berührter Zeile einen
 * Kasten über die markierten Wörter, oder null.
 */
export function stelleFinden(
  hs: Handschrift,
  zitat: string,
  hinweis?: { seite?: number; y?: number },
  nach?: { zeile: number; wort: number }
): { kaesten: Stelle[]; ab: { zeile: number; wort: number } } | null {
  const gesucht = woerterVon(zitat).map(wortNorm).filter(Boolean)
  if (!gesucht.length) return null
  // Alle Wörter mit Herkunft (Zeile, Wort), nur Zeilen mit Lage
  const liste: { z: number; w: number; n: string }[] = []
  hs.zeilen.forEach((zeile, z) => zeile.woerter.forEach((x, w) => liste.push({ z, w, n: wortNorm(x.t) })))
  const ohneLeere = liste.filter((x) => x.n)
  const treffer: number[] = []
  for (let i = 0; i + gesucht.length <= ohneLeere.length; i++) {
    let ok = true
    for (let k = 0; k < gesucht.length && ok; k++) ok = aehnlich(ohneLeere[i + k].n, gesucht[k])
    if (ok) treffer.push(i)
  }
  // Ein Zitat aus einem Wortteil (z. B. „wit" in „wit fear" ist ganz, aber „neighbour" in „neighbourhood") – Teilwort
  if (!treffer.length && gesucht.length === 1 && gesucht[0].length >= 3)
    ohneLeere.forEach((x, i) => {
      if (x.n.includes(gesucht[0])) treffer.push(i)
    })
  if (!treffer.length) return null
  const lageVon = (i: number): { seite: number; y: number; z: number; w: number } => {
    const x = ohneLeere[i]
    const zeile = hs.zeilen[x.z]
    return { seite: zeile.seite, y: zeile.woerter[x.w]?.k.y ?? zeile.k?.y ?? 0, z: x.z, w: x.w }
  }
  const kosten = (i: number): number => {
    const l = lageVon(i)
    let c = 0
    if (hinweis?.seite != null && Number.isFinite(hinweis.seite)) c += l.seite === hinweis.seite ? 0 : 200
    if (hinweis?.y != null && Number.isFinite(hinweis.y)) c += Math.abs(l.y - hinweis.y)
    // Nach dem vorigen Kommentar (Reihenfolge wie im Text) leicht bevorzugt
    if (nach && (l.z < nach.zeile || (l.z === nach.zeile && l.w < nach.wort))) c += 15
    return c
  }
  const beste = treffer.reduce((p, q) => (kosten(q) < kosten(p) ? q : p))
  const teile = ohneLeere.slice(beste, beste + gesucht.length)
  const proZeile = new Map<number, HandWort[]>()
  for (const t of teile) proZeile.set(t.z, [...(proZeile.get(t.z) ?? []), hs.zeilen[t.z].woerter[t.w]])
  const kaesten: Stelle[] = [...proZeile.entries()].map(([z, ws]) => {
    const links = Math.min(...ws.map((x) => x.k.x))
    const rechts = Math.max(...ws.map((x) => x.k.x + x.k.w))
    const k = ws[0].k
    return { seite: hs.zeilen[z].seite, x: runde(links), y: k.y, w: runde(rechts - links), h: k.h }
  })
  const letzte = teile[teile.length - 1]
  return { kaesten, ab: { zeile: letzte.z, wort: letzte.w } }
}

/** Text der Abgabe aus den Zeilen: Absätze mit Leerzeile, Trennstrich am Zeilenende verbindet („cinema-" + „tography") */
export function textAusZeilen(zeilen: { text: string; absatz?: boolean; seite: number }[]): string {
  let out = ''
  zeilen.forEach((z) => {
    const t = z.text.trim()
    if (!t) return
    if (!out) {
      out = t
      return
    }
    if (z.absatz) out += `\n\n${t}`
    else if (/\p{L}-$/u.test(out) && /^\p{Ll}/u.test(t)) out = out.slice(0, -1) + t
    else out += ` ${t}`
  })
  return out
}

/** Das Wort an einem Punkt (Prozent) – für „Markierung setzen" per Klick auf ein Wort */
export function wortAn(hs: Handschrift, seite: number, x: number, y: number): Stelle | null {
  let best: { s: Stelle; d: number } | null = null
  for (const z of hs.zeilen) {
    if (z.seite !== seite) continue
    for (const w of z.woerter) {
      const dx = x < w.k.x ? w.k.x - x : x > w.k.x + w.k.w ? x - (w.k.x + w.k.w) : 0
      const dy = y < w.k.y ? w.k.y - y : y > w.k.y + w.k.h ? y - (w.k.y + w.k.h) : 0
      const d = dx + dy * 2
      if (!best || d < best.d) best = { s: { seite, ...w.k }, d }
    }
  }
  return best && best.d < 4 ? best.s : null
}

/**
 * Stellen aller Kommentare in der Handschrift setzen (Reihenfolge wie im Text). Von der Lehrkraft gesetzte Kommentare
 * bleiben, wie sie sind. Gefunden: `stellen` und x/y (Mitte unter dem ersten Wort – für Marker und Word); nicht
 * gefunden: die Schätzung der KI bleibt (nummerierter Marker wie bisher).
 */
export function stellenSetzen<K extends { zitat: string; seite?: number; x?: number; y?: number; gesetzt?: boolean; stellen?: Stelle[] }>(
  rand: K[],
  hs: Handschrift
): K[] {
  let nach: { zeile: number; wort: number } | undefined
  return rand.map((k) => {
    if (k.gesetzt || !k.zitat.trim()) return k
    const f = stelleFinden(hs, k.zitat, { seite: k.seite, y: k.y }, nach)
    if (!f) return k
    nach = f.ab
    const erst = f.kaesten[0]
    return { ...k, stellen: f.kaesten, seite: erst.seite, x: runde(erst.x + erst.w / 2), y: runde(erst.y + erst.h) }
  })
}

// ---------- Markieren durch Ziehen (09.12.2026, Etappe 1) ----------

/** Ein Wort der Seite in Lesereihenfolge (Zeile der Abschrift, Wort darin) */
export interface SeitenWort {
  z: number
  w: number
  t: string
  k: Kasten
}

/** Alle vermessenen Wörter einer Seite in Lesereihenfolge */
export function seitenWoerter(hs: Handschrift, seite: number): SeitenWort[] {
  const out: SeitenWort[] = []
  hs.zeilen.forEach((zeile, z) => {
    if (zeile.seite !== seite) return
    zeile.woerter.forEach((x, w) => out.push({ z, w, t: x.t, k: x.k }))
  })
  return out
}

/** Index des Wortes an einem Punkt (Prozent) – das nächste in der Nähe, sonst -1 */
export function wortIndexAn(liste: SeitenWort[], x: number, y: number, toleranz = 4): number {
  let best = -1
  let bestD = Infinity
  liste.forEach((w, i) => {
    const dx = x < w.k.x ? w.k.x - x : x > w.k.x + w.k.w ? x - (w.k.x + w.k.w) : 0
    const dy = y < w.k.y ? w.k.y - y : y > w.k.y + w.k.h ? y - (w.k.y + w.k.h) : 0
    const d = dx + dy * 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return bestD <= toleranz ? best : -1
}

/** Wörter von–bis (Indizes, beliebige Richtung) → Zitat und je Zeile ein Kasten */
export function auswahlVon(liste: SeitenWort[], von: number, bis: number, seite: number): { zitat: string; stellen: Stelle[] } {
  const a = Math.max(0, Math.min(von, bis))
  const b = Math.min(liste.length - 1, Math.max(von, bis))
  const teil = liste.slice(a, b + 1)
  const proZeile = new Map<number, SeitenWort[]>()
  for (const w of teil) proZeile.set(w.z, [...(proZeile.get(w.z) ?? []), w])
  const stellen: Stelle[] = [...proZeile.values()].map((ws) => {
    const links = Math.min(...ws.map((x) => x.k.x))
    const rechts = Math.max(...ws.map((x) => x.k.x + x.k.w))
    const oben = Math.min(...ws.map((x) => x.k.y))
    const unten = Math.max(...ws.map((x) => x.k.y + x.k.h))
    return { seite, x: runde(links), y: runde(oben), w: runde(rechts - links), h: runde(unten - oben) }
  })
  return { zitat: teil.map((w) => w.t).join(' '), stellen }
}
