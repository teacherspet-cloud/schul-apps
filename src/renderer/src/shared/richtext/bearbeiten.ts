/**
 * Formatiert bearbeiten (15.12.2026, Wunsch der Lehrkraft: Leiste beim Klick in ein Textfeld).
 *
 * Gespeichert wird weiter das leichte Textformat (parse.ts) – Druck, PDF, Word, KI-Prüfungen und alle Ablagen
 * bleiben, wie sie sind. Zum Bearbeiten wird es in HTML für ein contentEditable-Feld übersetzt und beim
 * Verlassen zurück. Die Rückrichtung liest nur eine schmale Knoten-Schnittstelle (Tag, Attribute, Kinder),
 * damit sie ohne Browser prüfbar ist; Stile liest sie aus dem style-Attribut, nicht aus berechneten Werten.
 */
import { DESIGN_FONTS } from '@shared/design'
import { texToSvg } from './math'
import { strukturDataUrl, strukturMarkenLesen, strukturZeichnung } from './struktur'
import { AUSRICHTUNG_KUERZEL, parseRichText, schreibeLaeufe, type Ausrichtung, type Auszeichnung, type Inline } from './parse'

/** Schriftgrößen der Leiste als Faktor der umgebenden Schrift */
export const GROESSEN: { wert: number; label: string }[] = [
  { wert: 0.8, label: 'Klein' },
  { wert: 1, label: 'Normal' },
  { wert: 1.2, label: 'Groß' },
  { wert: 1.5, label: 'Größer' },
  { wert: 2, label: 'Sehr groß' }
]

/** Schriften der Leiste – dieselben wie in den Gestaltungsvorlagen (am Server vorhanden, in Word bekannt) */
export const SCHRIFTEN: { name: string; label: string }[] = DESIGN_FONTS.map((f) => ({ name: f.word, label: f.label.replace(/\s*\(.*\)$/, '') }))

export const TEXTFARBEN = ['#1f2937', '#c62828', '#d84315', '#2e7d32', '#1565c0', '#6a1b9a', '#6d4c41', '#757575']
export const MARKERFARBEN = ['#fff176', '#a5d6a7', '#90caf9', '#f48fb1', '#ffcc80', '#e0e0e0']
/** Platzhalter für „Automatisch" (execCommand kennt kein Zurücksetzen der Farbe) */
export const FARBE_AUTOMATISCH = '#010203'

export const SONDERZEICHEN = [
  '„',
  '“',
  '‚',
  '‘',
  '»',
  '«',
  '–',
  '—',
  '…',
  '·',
  '•',
  '→',
  '←',
  '↔',
  '⇒',
  '⇔',
  '↑',
  '↓',
  '✓',
  '✗',
  '°',
  '€',
  '£',
  '$',
  '§',
  '%',
  '‰',
  '½',
  '¼',
  '¾',
  '²',
  '³',
  '×',
  '÷',
  '±',
  '≈',
  '≠',
  '≤',
  '≥',
  '∞',
  '√',
  '∑',
  'π',
  'α',
  'β',
  'γ',
  'δ',
  'Δ',
  'λ',
  'μ',
  'Ω',
  'ß',
  'ẞ',
  'é',
  'è',
  'ê',
  'à',
  'ç',
  'ñ',
  '¿',
  '¡',
  '©'
]

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Strukturformel-Zeile im Bearbeitungsfeld: nicht bearbeitbar, die Zeile bleibt als Text im Attribut erhalten */
export function strukturBlockHtml(roh: string): string {
  return `<div class="rt-ed-formel rt-ed-block rt-struktur" contenteditable="false" data-roh="${esc(roh)}">${strukturMarkenLesen(roh)
    .map((m) => {
      const z = strukturZeichnung(m, 70)
      return z
        ? `<img src="${strukturDataUrl(z.svg)}" style="width:${z.widthMm}mm;height:${z.heightMm}mm" alt="" />`
        : `<span class="rt-struktur-fehlt">${esc(m.name)}</span>`
    })
    .join('')}</div>`
}

export function formelHtml(tex: string, display = false): string {
  const svg = tex.trim() ? texToSvg(tex, display).svg : '<span class="rt-ed-formel-leer">Formel</span>'
  return `<${display ? 'div' : 'span'} class="rt-ed-formel${display ? ' rt-ed-block' : ''}" contenteditable="false" data-tex="${esc(tex)}"${
    display ? ' data-display="1"' : ''
  }>${svg}</${display ? 'div' : 'span'}>`
}

function inlineHtml(inlines: Inline[]): string {
  return inlines
    .map((i) => {
      if (i.t === 'math') return formelHtml(i.tex)
      let h = esc(i.text).replace(/\n/g, '<br>')
      if (i.sup) h = `<sup>${h}</sup>`
      else if (i.sub) h = `<sub>${h}</sub>`
      if (i.underline) h = `<u>${h}</u>`
      if (i.mark || i.hinter) h = `<mark class="rt-mark"${i.hinter ? ` data-h="${i.hinter}" style="background-color:${i.hinter}"` : ''}>${h}</mark>`
      if (i.italic) h = `<em>${h}</em>`
      if (i.bold) h = `<strong>${h}</strong>`
      if (i.farbe || i.groesse || i.schrift) {
        const stil = [
          i.farbe ? `color:${i.farbe}` : '',
          i.groesse ? `font-size:${i.groesse}em` : '',
          i.schrift ? `font-family:${esc(DESIGN_FONTS.find((f) => f.word === i.schrift)?.value ?? i.schrift)}` : ''
        ].filter(Boolean)
        const daten = [i.farbe ? ` data-f="${i.farbe}"` : '', i.groesse ? ` data-g="${i.groesse}"` : '', i.schrift ? ` data-s="${esc(i.schrift)}"` : ''].join(
          ''
        )
        h = `<span${daten} style="${stil.join(';')}">${h}</span>`
      }
      return h
    })
    .join('')
}

/** Textformat → HTML für das Bearbeitungsfeld */
export function markupZuHtml(value: string): string {
  const bloecke = parseRichText(value)
  if (!bloecke.length) return '<div><br></div>'
  return bloecke
    .map((b) => {
      if (b.t === 'math') return formelHtml(b.tex, true)
      // Strukturformeln: nicht bearbeitbar, die Zeile bleibt als Text im Attribut erhalten
      if (b.t === 'struktur') return strukturBlockHtml(b.roh)
      if (b.t === 'list') {
        const tag = b.ordered ? 'ol' : 'ul'
        return `<${tag}${b.ordered && b.start && b.start !== 1 ? ` start="${b.start}"` : ''}>${b.items
          .map((it) => `<li>${inlineHtml(it) || '<br>'}</li>`)
          .join('')}</${tag}>`
      }
      return `<div${b.align ? ` style="text-align:${b.align}"` : ''}>${inlineHtml(b.inlines) || '<br>'}</div>`
    })
    .join('')
}

// ---------- HTML → Textformat

/** Was die Rückrichtung von einem Knoten braucht (DOM-Knoten erfüllen das) */
export interface Knoten {
  nodeType: number
  nodeName: string
  nodeValue: string | null
  childNodes: ArrayLike<Knoten>
  getAttribute?: (name: string) => string | null
}

type Lauf = { text: string; f: Auszeichnung } | { tex: string }
type Absatz = { art: 'p' | 'ul' | 'ol'; align?: Ausrichtung; start?: number; laeufe: Lauf[] } | { art: 'formel'; tex: string } | { art: 'roh'; text: string }

const BLOCK = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE'])

function stile(el: Knoten): Record<string, string> {
  const out: Record<string, string> = {}
  for (const teil of (el.getAttribute?.('style') ?? '').split(';')) {
    const i = teil.indexOf(':')
    if (i > 0) out[teil.slice(0, i).trim().toLowerCase()] = teil.slice(i + 1).trim()
  }
  return out
}

/** CSS-Farbe → #rrggbb; durchsichtig oder unbekannt → null */
export function hexFarbe(css: string | null | undefined): string | null {
  if (!css) return null
  const s = css.trim().toLowerCase()
  if (s === 'transparent' || s === 'inherit' || s === 'initial' || s === 'currentcolor') return null
  let m = /^#([0-9a-f]{6})$/.exec(s)
  if (m) return `#${m[1]}`
  m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s)
  if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`
  const r = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s)
  if (r) {
    const alpha = r[4] === undefined ? 1 : r[4].endsWith('%') ? Number(r[4].slice(0, -1)) / 100 : Number(r[4])
    if (alpha === 0) return null
    return `#${[r[1], r[2], r[3]].map((x) => Math.min(255, Number(x)).toString(16).padStart(2, '0')).join('')}`
  }
  const namen: Record<string, string> = { black: '#000000', white: '#ffffff', red: '#ff0000', yellow: '#ffff00', blue: '#0000ff', green: '#008000' }
  return namen[s] ?? null
}

function schriftName(css: string | null | undefined): string | undefined {
  if (!css) return undefined
  const erste = css
    .split(',')[0]
    .trim()
    .replace(/^["']|["']$/g, '')
  if (!erste || erste === 'inherit' || erste === 'initial') return undefined
  return SCHRIFTEN.find((s) => s.name.toLowerCase() === erste.toLowerCase())?.name
}

/** Auszeichnung eines Elements auf die geerbte legen */
function auszeichnungVon(el: Knoten, geerbt: Auszeichnung): Auszeichnung {
  const f: Auszeichnung = { ...geerbt }
  const tag = el.nodeName.toUpperCase()
  const st = stile(el)
  const attr = (n: string): string | null => el.getAttribute?.(n) ?? null
  if (tag === 'B' || tag === 'STRONG') f.bold = true
  if (tag === 'I' || tag === 'EM') f.italic = true
  if (tag === 'U' || tag === 'INS') f.underline = true
  if (tag === 'SUP') (f.sup = true), (f.sub = false)
  if (tag === 'SUB') (f.sub = true), (f.sup = false)
  if (tag === 'MARK') {
    f.mark = true
    const h = hexFarbe(attr('data-h')) ?? hexFarbe(st['background-color'] ?? st.background)
    if (h) f.hinter = h
  }
  if (tag === 'FONT') {
    const c = hexFarbe(attr('color'))
    if (c) f.farbe = c
    const s = schriftName(attr('face'))
    if (s) f.schrift = s
  }
  const gewicht = st['font-weight']
  if (gewicht) f.bold = gewicht === 'bold' || gewicht === 'bolder' || Number(gewicht) >= 600
  if (st['font-style']) f.italic = st['font-style'] === 'italic' || st['font-style'] === 'oblique'
  const deko = st['text-decoration-line'] ?? st['text-decoration']
  if (deko !== undefined) f.underline = deko.includes('underline')
  const va = st['vertical-align']
  if (va === 'super') (f.sup = true), (f.sub = false)
  if (va === 'sub') (f.sub = true), (f.sup = false)
  if ('color' in st || attr('data-f')) {
    const c = hexFarbe(attr('data-f')) ?? hexFarbe(st.color)
    if (c && c !== FARBE_AUTOMATISCH) f.farbe = c
    else delete f.farbe
  }
  if (tag !== 'MARK' && ('background-color' in st || 'background' in st)) {
    const h = hexFarbe(st['background-color'] ?? st.background)
    if (h) (f.mark = true), (f.hinter = h)
    else delete f.hinter, (f.mark = false)
  }
  const g = Number(attr('data-g') ?? /^([\d.]+)em$/.exec(st['font-size'] ?? '')?.[1] ?? NaN)
  if (g >= 0.5 && g <= 3) {
    if (g === 1) delete f.groesse
    else f.groesse = g
  }
  if (attr('data-s') || st['font-family']) {
    const s = schriftName(attr('data-s')) ?? schriftName(st['font-family'])
    if (s) f.schrift = s
    else delete f.schrift
  }
  return f
}

function ausrichtungVon(el: Knoten): Ausrichtung | undefined {
  const a = (stile(el)['text-align'] ?? el.getAttribute?.('align') ?? '').toLowerCase()
  return a === 'center' ? 'center' : a === 'right' || a === 'end' ? 'right' : a === 'justify' ? 'justify' : undefined
}

/** HTML des Bearbeitungsfelds → Textformat */
export function htmlZuMarkup(wurzel: Knoten): string {
  const absaetze: Absatz[] = []
  let aktuell: Extract<Absatz, { laeufe: Lauf[] }> | null = null
  const sichern = (): Extract<Absatz, { laeufe: Lauf[] }> => {
    if (!aktuell) {
      aktuell = { art: 'p', laeufe: [] }
      absaetze.push(aktuell)
    }
    return aktuell
  }
  const gehe = (k: Knoten, f: Auszeichnung, liste?: { art: 'ul' | 'ol'; start: number }): void => {
    if (k.nodeType === 3) {
      const text = (k.nodeValue ?? '').replace(/ /g, ' ').replace(/​/g, '')
      if (text) sichern().laeufe.push({ text, f })
      return
    }
    if (k.nodeType !== 1) return
    const tag = k.nodeName.toUpperCase()
    const klasse = k.getAttribute?.('class') ?? ''
    if (/\brt-ed-formel\b/.test(klasse) && k.getAttribute?.('data-roh')) {
      aktuell = null
      absaetze.push({ art: 'roh', text: k.getAttribute('data-roh') ?? '' })
      return
    }
    if (/\brt-ed-formel\b/.test(klasse)) {
      const tex = (k.getAttribute?.('data-tex') ?? '').trim()
      if (!tex) return
      if (k.getAttribute?.('data-display')) {
        aktuell = null
        absaetze.push({ art: 'formel', tex })
      } else sichern().laeufe.push({ tex })
      return
    }
    if (tag === 'BR') {
      sichern().laeufe.push({ text: '\n', f: {} })
      return
    }
    if (tag === 'UL' || tag === 'OL') {
      aktuell = null
      const neu = { art: tag === 'OL' ? ('ol' as const) : ('ul' as const), start: Number(k.getAttribute?.('start')) || 1 }
      for (const c of Array.from(k.childNodes)) gehe(c, f, neu)
      aktuell = null
      return
    }
    if (tag === 'LI') {
      aktuell = { art: liste?.art ?? 'ul', laeufe: [], ...(liste?.art === 'ol' ? { start: liste.start } : {}) }
      absaetze.push(aktuell)
      for (const c of Array.from(k.childNodes)) gehe(c, f)
      aktuell = null
      return
    }
    if (BLOCK.has(tag)) {
      const align = ausrichtungVon(k)
      aktuell = { art: 'p', laeufe: [], ...(align ? { align } : {}) }
      absaetze.push(aktuell)
      for (const c of Array.from(k.childNodes)) gehe(c, f)
      aktuell = null
      return
    }
    if (tag === 'SCRIPT' || tag === 'STYLE') return
    const g = auszeichnungVon(k, f)
    for (const c of Array.from(k.childNodes)) gehe(c, g)
  }
  for (const c of Array.from(wurzel.childNodes)) gehe(c, {})

  const zeile = (laeufe: Lauf[]): string => {
    // Zeilenwechsel am Ende (Platzhalter <br> leerer Absätze) zählen nicht
    const l = [...laeufe]
    while (l.length) {
      const letzter = l[l.length - 1]
      if ('text' in letzter && !letzter.text.replace(/\n/g, '')) l.pop()
      else break
    }
    let out = ''
    let text: { text: string; f: Auszeichnung }[] = []
    const leeren = (): void => {
      out += schreibeLaeufe(text)
      text = []
    }
    for (const x of l) {
      if ('tex' in x) {
        leeren()
        out += `$${x.tex}$`
      } else text.push(x)
    }
    leeren()
    return out
  }

  const teile: string[] = []
  let vorher: Absatz['art'] | null = null
  let nummer = 1
  for (const a of absaetze) {
    if (a.art === 'formel') {
      teile.push(`${teile.length ? '\n\n' : ''}$$${a.tex}$$`)
      vorher = 'formel'
      continue
    }
    if (a.art === 'roh') {
      teile.push(`${teile.length ? '\n\n' : ''}${a.text}`)
      vorher = 'formel'
      continue
    }
    const inhalt = zeile(a.laeufe)
    if (!inhalt.trim()) continue
    if (a.art === 'p') {
      teile.push(`${teile.length ? '\n\n' : ''}${a.align ? `::${AUSRICHTUNG_KUERZEL[a.align]}:: ` : ''}${inhalt}`)
      vorher = 'p'
      continue
    }
    if (vorher !== a.art) nummer = a.start ?? 1
    const marke = a.art === 'ol' ? `${nummer++}. ` : '- '
    teile.push(`${teile.length ? (vorher === a.art ? '\n' : '\n\n') : ''}${marke}${inhalt.replace(/\n/g, ' ')}`)
    vorher = a.art
  }
  return teile.join('')
}
