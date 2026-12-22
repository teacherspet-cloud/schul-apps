/**
 * Leichtes Textformat für Arbeitsblätter:
 *   **fett**, *kursiv*, $Formel$, $$abgesetzte Formel$$ (eigene Zeile), \ce{H2O} in Formeln,
 *   Aufzählungen mit "- " und nummerierte Listen mit "1. ".
 * Seit 01.10.2026 (Textauswahl-Menü der Materialtexte) außerdem ++unterstrichen++, ==markiert==
 * und ^{hochgestellt} (Fußnotenziffern im Word-Export).
 * Seit 15.12.2026 (Textleiste beim Bearbeiten): _{tiefgestellt}, Abschnitte mit Angaben
 * [[f=#c62828;h=#fff59d;g=1.25;s=Merriweather|Text]] (Farbe, Markerfarbe, Größe als Faktor, Schrift)
 * und die Ausrichtung eines Absatzes als Vorsatz ::m:: (Mitte), ::r:: (rechts), ::b:: (Blocksatz).
 * Dieselbe Struktur speist Editor, Druck und Word-Export.
 */

import { STRUKTUR_ZEILE, strukturMarkenLesen, type StrukturMarke } from './struktur'

export type Inline = ({ t: 'text'; text: string } & Auszeichnung) | { t: 'math'; tex: string }

export type Ausrichtung = 'center' | 'right' | 'justify'

export type RichBlock =
  | { t: 'para'; inlines: Inline[]; align?: Ausrichtung }
  | { t: 'list'; ordered: boolean; items: Inline[][]; /** erste Nummer nummerierter Listen */ start?: number }
  | { t: 'math'; tex: string }
  /** eigene Zeile mit Strukturformel-Marken [[struktur:Name|…]] (22.12.2026, richtext/struktur.ts); `roh` = die Zeile */
  | { t: 'struktur'; marken: StrukturMarke[]; roh: string }

const LIST_ITEM = /^\s*[-•*]\s+(.*)$/
const ORDERED_ITEM = /^\s*(\d+)[.)]\s+(.*)$/
const DISPLAY_MATH = /^\s*\$\$([\s\S]+?)\$\$\s*$/
const AUSRICHTUNG = /^::([mrb])::\s?/
const AUSRICHTUNGEN: Record<string, Ausrichtung> = { m: 'center', r: 'right', b: 'justify' }
export const AUSRICHTUNG_KUERZEL: Record<Ausrichtung, string> = { center: 'm', right: 'r', justify: 'b' }

export function parseRichText(source: string): RichBlock[] {
  const blocks: RichBlock[] = []
  const lines = (source ?? '').replace(/\r\n?/g, '\n').split('\n')
  let para: string[] = []

  const flushPara = (): void => {
    if (para.length) {
      const a = AUSRICHTUNG.exec(para[0])
      if (a) para[0] = para[0].slice(a[0].length)
      blocks.push({ t: 'para', inlines: parseInline(para.join('\n')), ...(a ? { align: AUSRICHTUNGEN[a[1]] } : {}) })
    }
    para = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (STRUKTUR_ZEILE.test(line)) {
      flushPara()
      blocks.push({ t: 'struktur', marken: strukturMarkenLesen(line), roh: line.trim() })
      continue
    }
    const display = DISPLAY_MATH.exec(line)
    if (display) {
      flushPara()
      blocks.push({ t: 'math', tex: display[1].trim() })
      continue
    }
    const bullet = LIST_ITEM.exec(line)
    const ordered = bullet ? null : ORDERED_ITEM.exec(line)
    if (bullet || ordered) {
      flushPara()
      const isOrdered = Boolean(ordered)
      const last = blocks[blocks.length - 1]
      const content = parseInline(bullet ? bullet[1] : ordered![2])
      if (last?.t === 'list' && last.ordered === isOrdered) last.items.push(content)
      else blocks.push({ t: 'list', ordered: isOrdered, items: [content], ...(ordered ? { start: Number(ordered[1]) } : {}) })
      continue
    }
    if (!line.trim()) {
      flushPara()
      continue
    }
    para.push(line)
  }
  flushPara()
  return blocks
}

/** Zerlegt eine Zeile in Text, fett/kursiv und Formeln. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  // Formeln zuerst herauslösen, damit * und _ in Formeln nicht als Formatierung gelten
  const parts = splitMath(text)
  for (const part of parts) {
    if (part.math) out.push({ t: 'math', tex: part.value })
    else out.push(...parseEmphasis(part.value))
  }
  return mergeText(out)
}

/** Stellen der Inline-Formeln ($…$ samt Zeichen) – dieselbe Regel wie die Anzeige. */
export function formelStellen(text: string): { von: number; bis: number }[] {
  const out: { von: number; bis: number }[] = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '$') {
      i++
      continue
    }
    if (text[i] !== '$') continue
    const end = findClosingDollar(text, i + 1)
    if (end > i + 1) {
      out.push({ von: i, bis: end + 1 })
      i = end
    }
  }
  return out
}

function splitMath(text: string): { math: boolean; value: string }[] {
  const parts: { math: boolean; value: string }[] = []
  let buf = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\' && text[i + 1] === '$') {
      buf += '$'
      i++
      continue
    }
    if (c === '$') {
      const end = findClosingDollar(text, i + 1)
      if (end > i + 1) {
        if (buf) parts.push({ math: false, value: buf })
        buf = ''
        parts.push({ math: true, value: text.slice(i + 1, end).trim() })
        i = end
        continue
      }
    }
    buf += c
  }
  if (buf) parts.push({ math: false, value: buf })
  return parts
}

/**
 * Schließendes $ einer Formel – nach der Regel von Pandoc, damit Währungsangaben („$5 und $10“,
 * „5 $ pro Stück“) Text bleiben: Nach dem öffnenden $ steht kein Leerraum, vor dem schließenden
 * keiner, und direkt dahinter keine Ziffer. Dazu: Ein „Formelinhalt“ aus mehreren normalen Wörtern
 * ohne LaTeX-Befehl ist Fließtext (Fund 26.11.2026: Text zwischen zwei $ wurde kursiv und ohne
 * Wortabstände gesetzt).
 */
function findClosingDollar(text: string, from: number): number {
  if (from >= text.length || /\s/.test(text[from])) return -1
  for (let j = from; j < text.length; j++) {
    if (text[j] === '\\') {
      j++
      continue
    }
    if (text[j] !== '$') continue
    if (/\s/.test(text[j - 1]) || /\d/.test(text[j + 1] ?? '')) continue
    return istFormelInhalt(text.slice(from, j)) ? j : -1
  }
  return -1
}

function istFormelInhalt(inhalt: string): boolean {
  if (inhalt.includes('\\')) return true
  const woerter = inhalt.match(/\p{L}{2,}/gu) ?? []
  return !(woerter.length >= 3 && /\p{L}{2,}\s+\p{L}{2,}/u.test(inhalt))
}

function parseEmphasis(text: string): Inline[] {
  return emphasisAbschnitte(text).map(({ von, bis, ...f }) => ({ t: 'text' as const, text: text.slice(von, bis), ...f }))
}

/**
 * Sichtbare Abschnitte eines Textstücks (ohne Formeln) mit ihrer Auszeichnung – als Stellen im
 * Rohtext. Grundlage der Anzeige UND des Textauswahl-Menüs (Formatieren einer Markierung).
 */
export function emphasisAbschnitte(text: string): ({ von: number; bis: number } & Auszeichnung)[] {
  // Neue Marken (unterstrichen, markiert, hoch-/tiefgestellt, Angaben) laufen über den Zähler mit Verschachtelung –
  // ebenso fett und kursiv ineinander (Textleiste, 15.12.2026: „**fett *und kursiv***")
  if (NEUE_MARKEN.test(text) || (text.includes('**') && text.replace(/\*\*/g, '').includes('*'))) return markenAbschnitte(text)
  const out: ({ von: number; bis: number } & Auszeichnung)[] = []
  const re = /\*\*([^*]+?)\*\*|\*([^*\s][^*]*?)\*/g
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ von: last, bis: m.index })
    if (m[1] !== undefined) out.push({ von: m.index + 2, bis: m.index + 2 + m[1].length, bold: true })
    else out.push({ von: m.index + 1, bis: m.index + 1 + m[2].length, italic: true })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ von: last, bis: text.length })
  return out.filter((a) => a.bis > a.von)
}

const NEUE_MARKEN = /==|\+\+|\^\{|_\{|\[\[[^\]|]*\|/

export type Auszeichnung = {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  mark?: boolean
  sup?: boolean
  /** tiefgestellt (15.12.2026) */
  sub?: boolean
  /** Textfarbe als #rrggbb */
  farbe?: string
  /** Markerfarbe (Hintergrund) als #rrggbb – ohne Angabe bei `mark` das übliche Gelb */
  hinter?: string
  /** Schriftgröße als Faktor der umgebenden Schrift (1 = normal) */
  groesse?: number
  /** Schriftart (Name aus SCHRIFTEN) */
  schrift?: string
}

/** Angaben eines Abschnitts [[…|Text]] lesen – nur, was sicher in CSS und Word passt */
export function leseAngaben(roh: string): Pick<Auszeichnung, 'farbe' | 'hinter' | 'groesse' | 'schrift'> {
  const out: Pick<Auszeichnung, 'farbe' | 'hinter' | 'groesse' | 'schrift'> = {}
  for (const teil of roh.split(';')) {
    const [k, v = ''] = teil.split('=').map((x) => x.trim())
    if ((k === 'f' || k === 'h') && /^#[0-9a-f]{6}$/i.test(v)) out[k === 'f' ? 'farbe' : 'hinter'] = v.toLowerCase()
    else if (k === 'g' && Number(v) >= 0.5 && Number(v) <= 3) out.groesse = Number(v)
    else if (k === 's' && /^[\p{L}0-9 -]{1,40}$/u.test(v)) out.schrift = v
  }
  return out
}

/** Angaben als Vorsatz eines Abschnitts schreiben (leer = keiner nötig) */
export function schreibeAngaben(a: Pick<Auszeichnung, 'farbe' | 'hinter' | 'groesse' | 'schrift'>): string {
  const teile = [a.farbe ? `f=${a.farbe}` : '', a.hinter ? `h=${a.hinter}` : '', a.groesse && a.groesse !== 1 ? `g=${a.groesse}` : '', a.schrift ? `s=${a.schrift}` : '']
  return teile.filter(Boolean).join(';')
}

/**
 * Sichtbare Abschnitte eines Textes mit Marken – als Stellen im ROHTEXT (von, bis).
 *
 * Paarweise Marken (`**`, `*`, `==`, `++`) gelten nur, wenn es ein Gegenstück gibt; `^{` endet an
 * der nächsten `}`. So lassen sich Marken verschachteln („==**wichtig** und richtig=="). Die
 * Stellen braucht das Textauswahl-Menü, um eine Markierung im Blatt dem Rohtext zuzuordnen.
 */
export function markenAbschnitte(text: string): ({ von: number; bis: number } & Auszeichnung)[] {
  const re = /\*\*|\*|==|\+\+|\^\{|_\{|\}|\[\[[^\]|]*\||\]\]/g
  const treffer: { art: string; i: number; laenge: number; angaben?: string }[] = []
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const angaben = m[0].startsWith('[[') ? m[0].slice(2, -1) : undefined
    treffer.push({ art: angaben !== undefined ? '[[' : m[0], i: m.index, laenge: m[0].length, ...(angaben !== undefined ? { angaben } : {}) })
  }
  // Gegenstücke bestimmen: je Art abwechselnd öffnen/schließen; eine unpaarige letzte Marke bleibt Text
  const gilt = new Set<number>()
  const offen = new Map<string, number>()
  let hochOffen = -1
  // Abschnitte mit Angaben schachteln sich (Stapel); `]]` schließt den innersten
  const angabenStapel: number[] = []
  const partner = new Map<number, number>()
  for (let k = 0; k < treffer.length; k++) {
    const { art } = treffer[k]
    if (art === '^{' || art === '_{') {
      if (hochOffen < 0) hochOffen = k
      continue
    }
    if (art === '}') {
      if (hochOffen >= 0) {
        gilt.add(hochOffen)
        gilt.add(k)
        partner.set(k, hochOffen)
        hochOffen = -1
      }
      continue
    }
    if (art === '[[') {
      angabenStapel.push(k)
      continue
    }
    if (art === ']]') {
      const auf = angabenStapel.pop()
      if (auf !== undefined) {
        gilt.add(auf)
        gilt.add(k)
        partner.set(k, auf)
      }
      continue
    }
    const vorher = offen.get(art)
    if (vorher === undefined) offen.set(art, k)
    else {
      gilt.add(vorher)
      gilt.add(k)
      offen.delete(art)
    }
  }
  const SCHALTER: Record<string, 'bold' | 'italic' | 'mark' | 'underline'> = { '**': 'bold', '*': 'italic', '==': 'mark', '++': 'underline' }
  const stand: { bold?: boolean; italic?: boolean; mark?: boolean; underline?: boolean; sup?: boolean; sub?: boolean } = {}
  // offene Abschnitte mit Angaben (innerster zuletzt) – ihre Angaben überlagern sich
  const angabenOffen: { k: number; a: ReturnType<typeof leseAngaben> }[] = []
  const out: ({ von: number; bis: number } & Auszeichnung)[] = []
  let pos = 0
  const abschnitt = (bis: number): void => {
    if (bis <= pos) return
    const f: Auszeichnung = {}
    for (const [k, v] of Object.entries(stand)) if (v) f[k as 'bold'] = true
    for (const { a } of angabenOffen) Object.assign(f, a)
    out.push({ von: pos, bis, ...f })
  }
  treffer.forEach((t, k) => {
    if (!gilt.has(k)) return
    abschnitt(t.i)
    if (t.art === '^{') stand.sup = true
    else if (t.art === '_{') stand.sub = true
    else if (t.art === '}') {
      const auf = treffer[partner.get(k) ?? -1]
      if (auf?.art === '_{') stand.sub = false
      else stand.sup = false
    } else if (t.art === '[[') angabenOffen.push({ k, a: leseAngaben(t.angaben ?? '') })
    else if (t.art === ']]') {
      const auf = partner.get(k)
      const stelle = angabenOffen.findIndex((o) => o.k === auf)
      if (stelle >= 0) angabenOffen.splice(stelle, 1)
    } else {
      const schalter = SCHALTER[t.art]
      stand[schalter] = !stand[schalter]
    }
    pos = t.i + t.laenge
  })
  abschnitt(text.length)
  return out
}

/**
 * Läufe mit Auszeichnung als Textformat schreiben (15.12.2026, Textleiste und Textauswahl-Menü): gleiche Nachbarn
 * werden zusammengelegt, Leerraum am Rand steht außerhalb der Marken (sonst gälte „* kursiv*" nicht). Reihenfolge von
 * außen nach innen: Angaben, fett, kursiv, unterstrichen, markiert, hoch-/tiefgestellt.
 */
export function schreibeLaeufe(laeufe: { text: string; f: Auszeichnung }[]): string {
  const zusammen: { text: string; f: Auszeichnung }[] = []
  for (const l of laeufe) {
    const letzter = zusammen[zusammen.length - 1]
    if (letzter && gleicheAuszeichnung(letzter.f, l.f)) letzter.text += l.text
    else if (l.text) zusammen.push({ text: l.text, f: { ...l.f } })
  }
  return zusammen
    .map(({ text, f }) => {
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!
      if (!m[2]) return text
      const angaben = schreibeAngaben({ farbe: f.farbe, hinter: f.mark || f.hinter ? f.hinter : undefined, groesse: f.groesse, schrift: f.schrift })
      const auf: string[] = []
      const zu: string[] = []
      if (angaben) auf.push(`[[${angaben}|`), zu.unshift(']]')
      if (f.bold) auf.push('**'), zu.unshift('**')
      if (f.italic) auf.push('*'), zu.unshift('*')
      if (f.underline) auf.push('++'), zu.unshift('++')
      if (f.mark || f.hinter) auf.push('=='), zu.unshift('==')
      if (f.sup) auf.push('^{'), zu.unshift('}')
      else if (f.sub) auf.push('_{'), zu.unshift('}')
      return `${m[1]}${auf.join('')}${m[2]}${zu.join('')}${m[3]}`
    })
    .join('')
}

const gleicheAuszeichnung = (a: Auszeichnung, b: Auszeichnung): boolean =>
  !!a.bold === !!b.bold &&
  !!a.italic === !!b.italic &&
  !!a.underline === !!b.underline &&
  !!a.mark === !!b.mark &&
  !!a.sup === !!b.sup &&
  !!a.sub === !!b.sub &&
  a.farbe === b.farbe &&
  a.hinter === b.hinter &&
  a.groesse === b.groesse &&
  a.schrift === b.schrift

function mergeText(items: Inline[]): Inline[] {
  const out: Inline[] = []
  for (const it of items) {
    const prev = out[out.length - 1]
    if (it.t === 'text' && prev?.t === 'text' && gleicheAuszeichnung(prev, it)) {
      prev.text += it.text
    } else out.push({ ...it })
  }
  return out.filter((i) => i.t === 'math' || i.text !== '')
}

/** Reiner Text ohne Markierungen (z. B. für KI-Prüfungen und Suche). */
export function plainText(source: string): string {
  return parseRichText(source)
    .map((b) =>
      b.t === 'math'
        ? b.tex
        : b.t === 'struktur'
        ? b.marken.map((m) => `[Strukturformel: ${m.name}]`).join(' ')
        : b.t === 'para'
          ? b.inlines.map((i) => (i.t === 'math' ? i.tex : i.text)).join('')
          : b.items.map((it) => `- ${it.map((i) => (i.t === 'math' ? i.tex : i.text)).join('')}`).join('\n')
    )
    .join('\n')
}
