/**
 * Einfüge-Baustein (14.12.2026): Inhalt aus der Zwischenablage (Word, Webseite, PDF-Text, Excel, Bilder) möglichst
 * 1:1 in vorhandene Bausteine umwandeln – Text mit fett/kursiv/unterstrichen/markiert/hoch-/tiefgestellt und Listen,
 * Überschriften als Titel, Tabellen mit verbundenen Zellen, Bilder. Ohne KI; die KI-Optimierung baut darauf auf
 * (generate.ts › eingefuegtOptimieren). Webbilder bleiben zunächst als Adresse stehen und werden danach geladen.
 */
import { newBlock } from '../model/factory'
import type { ImageBlock, TableBlock, TextBlock, WsBlock } from '../model/types'

export interface Zwischenablage {
  html: string
  text: string
  /** Bilder, die direkt in der Zwischenablage lagen (Screenshot, einzeln kopiertes Bild) – als data:-URL */
  bilder: string[]
}

/** Bildbaustein, dessen Bild noch geladen werden muss: Webadresse oder Word-Zwischendatei */
export interface OffenesBild {
  blockId: string
  src: string
}

export interface EinfuegeErgebnis {
  bausteine: WsBlock[]
  offeneBilder: OffenesBild[]
}

// ---------- Inline: Läufe mit Auszeichnung → Textformat der App ----------

interface Lauf {
  text: string
  fett?: boolean
  kursiv?: boolean
  unter?: boolean
  mark?: boolean
  hoch?: boolean
  tief?: boolean
}
type Format = Omit<Lauf, 'text'>

const TIEF_ZIFFERN: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋'
}

/** Zeichen, die im Textformat etwas bedeuten, als Text sichern */
function sichern(t: string): string {
  return t.replace(/\$/g, '\\$').replace(/\*/g, '∗')
}

function formatVon(el: Element, geerbt: Format): Format {
  const tag = el.tagName.toLowerCase()
  const st = (el.getAttribute('style') ?? '').toLowerCase()
  const f: Format = { ...geerbt }
  if (tag === 'b' || tag === 'strong' || /font-weight\s*:\s*(bold|[6-9]00)/.test(st)) f.fett = true
  if (/font-weight\s*:\s*(normal|[1-4]00)/.test(st)) f.fett = false
  if (tag === 'i' || tag === 'em' || /font-style\s*:\s*italic/.test(st)) f.kursiv = true
  if (/font-style\s*:\s*normal/.test(st)) f.kursiv = false
  if (tag === 'u' || /text-decoration[^;]*underline/.test(st)) f.unter = true
  if (tag === 'mark' || /background(-color)?\s*:\s*(yellow|#ff0|#ffff00|lime|#0f0|#00ff00|aqua|#0ff|#00ffff)\b/.test(st)) f.mark = true
  if (tag === 'sup' || /vertical-align\s*:\s*super/.test(st)) f.hoch = true
  if (tag === 'sub' || /vertical-align\s*:\s*sub/.test(st)) f.tief = true
  return f
}

const gleich = (a: Format, b: Format): boolean =>
  Boolean(a.fett) === Boolean(b.fett) &&
  Boolean(a.kursiv) === Boolean(b.kursiv) &&
  Boolean(a.unter) === Boolean(b.unter) &&
  Boolean(a.mark) === Boolean(b.mark) &&
  Boolean(a.hoch) === Boolean(b.hoch) &&
  Boolean(a.tief) === Boolean(b.tief)

function laeufeZuText(laeufe: Lauf[]): string {
  // Gleich formatierte Nachbarn zusammenfassen, Leerraum an den Rändern aus der Auszeichnung nehmen
  const zus: Lauf[] = []
  for (const l of laeufe) {
    const letzter = zus[zus.length - 1]
    if (letzter && gleich(letzter, l)) letzter.text += l.text
    else zus.push({ ...l })
  }
  return zus
    .map((l) => {
      if (l.text === '\n') return '\n'
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(l.text)!
      let kern = m[2]
      if (!kern) return l.text
      if (l.tief) {
        kern = [...kern].every((z) => TIEF_ZIFFERN[z]) ? [...kern].map((z) => TIEF_ZIFFERN[z]).join('') : `$_{\\text{${kern.replace(/[{}\\$]/g, '')}}}$`
        return m[1] + kern + m[3]
      }
      kern = sichern(kern)
      if (l.hoch) kern = `^{${kern}}`
      if (l.mark) kern = `==${kern}==`
      if (l.unter) kern = `++${kern}++`
      // fett und kursiv zugleich: das Textformat kennt nur eins – fett gewinnt
      if (l.fett) kern = `**${kern}**`
      else if (l.kursiv) kern = `*${kern}*`
      return m[1] + kern + m[3]
    })
    .join('')
}

/** Inline-Inhalt eines Elements als Läufe; Bilder werden über `bild` gemeldet */
function laeufe(el: Node, f: Format, out: Lauf[], bild?: (img: Element) => void): void {
  for (const k of [...el.childNodes]) {
    if (k.nodeType === 3) {
      const t = (k.textContent ?? '').replace(/[\s ]+/g, ' ')
      if (t) out.push({ text: t, ...f })
      continue
    }
    if (k.nodeType !== 1) continue
    const e = k as Element
    const tag = e.tagName.toLowerCase()
    if (tag === 'br') out.push({ text: '\n' })
    else if (tag === 'img') bild?.(e)
    else if (!/^(script|style|o:p|xml|head|meta|title)$/.test(tag)) laeufe(e, formatVon(e, f), out, bild)
  }
}

function inlineText(el: Element, f: Format = {}, bild?: (img: Element) => void): string {
  const out: Lauf[] = []
  laeufe(el, formatVon(el, f), out, bild)
  return laeufeZuText(out)
    .split('\n')
    .map((z) => z.trim())
    .join('\n')
    .trim()
}

// ---------- Blockebene ----------

type Stueck =
  | { t: 'ueberschrift'; text: string }
  | { t: 'absatz'; text: string }
  | { t: 'liste'; geordnet: boolean; punkte: string[]; start: number }
  | { t: 'tabelle'; el: Element }
  | { t: 'bild'; src: string; alt: string; breitePx: number }

const BLOCKTAGS = /^(p|div|section|article|main|header|footer|aside|blockquote|figure|figcaption|center|body|li|dd|dt|dl|form|nav|address|pre)$/

/** Word-Listen: <p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·…</span>Text */
function wordListenpunkt(el: Element): { geordnet: boolean; nummer: number } | null {
  const st = el.getAttribute('style') ?? ''
  if (!/mso-list\s*:\s*l\d/i.test(st) && !/MsoListParagraph/i.test(el.getAttribute('class') ?? '')) return null
  const marke = [...el.querySelectorAll('span')].find((s) => /mso-list\s*:\s*ignore/i.test(s.getAttribute('style') ?? ''))
  const zeichen = (marke?.textContent ?? '').replace(/[\s ]+/g, '')
  marke?.remove()
  const n = /^(\d+)[.)]?$/.exec(zeichen)
  return n ? { geordnet: true, nummer: Number(n[1]) } : { geordnet: false, nummer: 0 }
}

function bildVon(img: Element): Stueck | null {
  const src = img.getAttribute('src') ?? ''
  if (!src) return null
  const breite = Number(img.getAttribute('width')) || Number(/width\s*:\s*([\d.]+)px/i.exec(img.getAttribute('style') ?? '')?.[1]) || 0
  return { t: 'bild', src, alt: (img.getAttribute('alt') ?? img.getAttribute('title') ?? '').trim(), breitePx: breite }
}

function stueckeVon(wurzel: Element): Stueck[] {
  const out: Stueck[] = []
  const bilder: Stueck[] = []
  const merkeBild = (img: Element): void => {
    const b = bildVon(img)
    if (b) bilder.push(b)
  }
  const absatz = (el: Element): void => {
    const text = inlineText(el, {}, merkeBild)
    const vollFett = text.length > 0 && text.length <= 90 && /^\*\*[^*]+\*\*$/.test(text) && !text.includes('\n')
    if (text) out.push(vollFett ? { t: 'ueberschrift', text: text.slice(2, -2) } : { t: 'absatz', text })
    out.push(...bilder.splice(0))
  }
  const laufen = (el: Element): void => {
    // Reiner Inline-Inhalt direkt im Container (Text ohne <p>) sammeln
    let inline: Node[] = []
    const inlineAbschliessen = (): void => {
      if (!inline.length) return
      const huelle = el.ownerDocument.createElement('span')
      inline.forEach((n) => huelle.appendChild(n.cloneNode(true)))
      absatz(huelle)
      inline = []
    }
    for (const k of [...el.childNodes]) {
      if (k.nodeType === 3) {
        if ((k.textContent ?? '').trim()) inline.push(k)
        continue
      }
      if (k.nodeType !== 1) continue
      const e = k as Element
      const tag = e.tagName.toLowerCase()
      if (/^(script|style|o:p|xml|head|meta|title|link|noscript|template|button|input|select|textarea|nav)$/.test(tag)) continue
      if (/^h[1-6]$/.test(tag) || /MsoTitle|MsoHeading|MsoSubtitle/i.test(e.getAttribute('class') ?? '')) {
        inlineAbschliessen()
        const t = inlineText(e, {}, merkeBild).replace(/^\*\*([\s\S]*)\*\*$/, '$1')
        if (t) out.push({ t: 'ueberschrift', text: t })
        out.push(...bilder.splice(0))
      } else if (tag === 'table') {
        inlineAbschliessen()
        // Layout-Tabellen mit nur einer Zelle (Webseiten, Word-Rahmen) sind keine Tabellen
        const zellen = e.querySelectorAll(':scope > tr > td, :scope > tr > th, :scope > * > tr > td, :scope > * > tr > th')
        if (zellen.length <= 1) laufen(zellen[0] ?? e)
        else out.push({ t: 'tabelle', el: e })
      } else if (tag === 'ul' || tag === 'ol') {
        inlineAbschliessen()
        const punkte = [...e.children].filter((c) => c.tagName.toLowerCase() === 'li').map((li) => inlineText(li, {}, merkeBild))
        if (punkte.some(Boolean)) out.push({ t: 'liste', geordnet: tag === 'ol', punkte: punkte.filter(Boolean), start: Number(e.getAttribute('start')) || 1 })
        out.push(...bilder.splice(0))
      } else if (tag === 'img') {
        inlineAbschliessen()
        const b = bildVon(e)
        if (b) out.push(b)
      } else if (tag === 'hr') {
        inlineAbschliessen()
      } else if (tag === 'p' || tag === 'li' || tag === 'pre' || tag === 'figcaption') {
        inlineAbschliessen()
        const lp = wordListenpunkt(e)
        if (lp) {
          const text = inlineText(e, {}, merkeBild)
          const letzte = out[out.length - 1]
          if (letzte?.t === 'liste' && letzte.geordnet === lp.geordnet) letzte.punkte.push(text)
          else out.push({ t: 'liste', geordnet: lp.geordnet, punkte: [text], start: lp.nummer || 1 })
          out.push(...bilder.splice(0))
        } else if (e.querySelector('table, ul, ol, h1, h2, h3, h4, h5, h6, p, div')) laufen(e)
        else absatz(e)
      } else if (BLOCKTAGS.test(tag)) {
        inlineAbschliessen()
        laufen(e)
      } else inline.push(e)
    }
    inlineAbschliessen()
  }
  laufen(wurzel)
  return out
}

// ---------- Tabellen mit verbundenen Zellen ----------

export interface Verbund {
  /** Zeile im Tabellenkörper; -1 = Kopfzeile */
  r: number
  c: number
  zeilen: number
  spalten: number
}

function tabelleAus(el: Element): { headers: string[]; rows: string[][]; verbunden: Verbund[]; titel: string } {
  const titel = el.querySelector(':scope > caption') ? inlineText(el.querySelector(':scope > caption')!) : ''
  const trs = [...el.querySelectorAll('tr')].filter((tr) => tr.closest('table') === el)
  const raster: (string | null)[][] = []
  const verbunden: Verbund[] = []
  const kopfZeilen = new Set<number>()
  trs.forEach((tr, r) => {
    raster[r] ??= []
    let c = 0
    const zellen = [...tr.children].filter((z) => /^t[dh]$/i.test(z.tagName))
    if (tr.parentElement?.tagName.toLowerCase() === 'thead' || (zellen.length && zellen.every((z) => z.tagName.toLowerCase() === 'th'))) kopfZeilen.add(r)
    for (const z of zellen) {
      while (raster[r][c] !== undefined) c++
      const sp = Math.max(1, Math.min(30, Number(z.getAttribute('colspan')) || 1))
      const zl = Math.max(1, Math.min(200, Number(z.getAttribute('rowspan')) || 1))
      raster[r][c] = inlineText(z).replace(/\n+/g, ' / ')
      for (let i = 0; i < zl; i++)
        for (let j = 0; j < sp; j++) {
          if (i === 0 && j === 0) continue
          ;(raster[r + i] ??= [])[c + j] = null
        }
      if (sp > 1 || zl > 1) verbunden.push({ r, c, zeilen: Math.min(zl, trs.length - r), spalten: sp })
      c += sp
    }
  })
  const breite = Math.max(1, ...raster.map((z) => z.length))
  const voll = raster.map((z) => Array.from({ length: breite }, (_, c) => z[c] ?? ''))
  // Kopfzeile: <thead>/<th> – oder erste Zeile ganz fett
  const ersteFett = voll[0]?.every((t) => !t || /^\*\*[^*]+\*\*$/.test(t)) && voll[0].some(Boolean)
  const mitKopf = kopfZeilen.has(0) || Boolean(ersteFett)
  const ohneFett = (t: string): string => t.replace(/^\*\*([^*]+)\*\*$/, '$1')
  const headers = mitKopf ? voll[0].map(ohneFett) : []
  const rows = mitKopf ? voll.slice(1) : voll
  // Kopfzeile in der Tabelle der App: nur waagerechte Verbünde; Kennung der Zeilen um die Kopfzeile verschieben
  const v = verbunden.map((x) => (mitKopf ? { ...x, r: x.r - 1, zeilen: x.r === 0 ? 1 : x.zeilen } : x)).filter((x) => x.spalten > 1 || x.zeilen > 1)
  return { headers, rows, verbunden: v, titel }
}

// ---------- Gesamt ----------

const PX_JE_PROZENT = 6.4

function textBaustein(titel: string, absaetze: string[]): TextBlock {
  return { ...(newBlock('text') as TextBlock), title: titel, body: absaetze.join('\n\n') }
}

/** Zwischenablage → Bausteine. `quelle`: Herkunftsadresse der Seite (für Bildnachweise), wenn bekannt */
export function zwischenablageZuBausteinen(z: Zwischenablage): EinfuegeErgebnis {
  const bausteine: WsBlock[] = []
  const offeneBilder: OffenesBild[] = []
  let titel = ''
  let absaetze: string[] = []
  const textAbschliessen = (): void => {
    if (absaetze.length) bausteine.push(textBaustein(titel, absaetze))
    else if (titel) bausteine.push(textBaustein(titel, []))
    titel = ''
    absaetze = []
  }
  const bildBaustein = (src: string, alt: string, breitePx: number): void => {
    const b: ImageBlock = {
      ...(newBlock('image') as ImageBlock),
      description: alt || 'eingefügtes Bild',
      caption: '',
      widthPercent: breitePx ? Math.max(20, Math.min(100, Math.round(breitePx / PX_JE_PROZENT / 5) * 5)) : 60
    }
    if (/^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(src)) b.image = { dataUrl: src, source: 'own' }
    else offeneBilder.push({ blockId: b.id, src })
    bausteine.push(b)
  }

  const html = z.html.trim()
  if (html) {
    const doc = new DOMParser().parseFromString(html.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, ''), 'text/html')
    // Word-Zwischendateien (file:///…/msohtmlclip…) der Reihe nach durch Bilder aus der Zwischenablage ersetzen
    let naechstesBild = 0
    for (const s of stueckeVon(doc.body)) {
      if (s.t === 'ueberschrift') {
        textAbschliessen()
        titel = s.text
      } else if (s.t === 'absatz') absaetze.push(s.text)
      else if (s.t === 'liste') absaetze.push(s.punkte.map((p, i) => (s.geordnet ? `${s.start + i}. ${p}` : `- ${p}`)).join('\n'))
      else if (s.t === 'tabelle') {
        const t = tabelleAus(s.el)
        if (!t.rows.length && !t.headers.length) continue
        // Überschrift direkt über der Tabelle wird ihr Titel
        const tabTitel = t.titel || (!absaetze.length ? titel : '')
        if (tabTitel === titel) titel = ''
        textAbschliessen()
        const block: TableBlock = {
          ...(newBlock('table') as TableBlock),
          title: tabTitel,
          headers: t.headers,
          rows: t.rows.length ? t.rows : [t.headers.map(() => '')],
          ...(t.verbunden.length ? { verbunden: t.verbunden } : {})
        }
        bausteine.push(block)
      } else {
        textAbschliessen()
        const src = /^file:/i.test(s.src) && z.bilder[naechstesBild] ? z.bilder[naechstesBild++] : s.src
        bildBaustein(src, s.alt, s.breitePx)
      }
    }
    textAbschliessen()
    // Bilder aus der Zwischenablage, die keinem <img> zugeordnet wurden, hinten anfügen (z. B. Bild + Text kopiert)
    for (const b of z.bilder.slice(naechstesBild)) if (!bausteine.some((x) => x.type === 'image' && x.image?.dataUrl === b)) bildBaustein(b, '', 0)
  } else if (z.text.trim()) {
    bausteine.push(...textZuBausteinen(z.text))
    for (const b of z.bilder) bildBaustein(b, '', 0)
  } else for (const b of z.bilder) bildBaustein(b, '', 0)

  return { bausteine, offeneBilder }
}

/** Reiner Text (z. B. aus PDF): Tabulator-Tabellen erkennen, Aufzählungszeichen zu Listen, Absätze an Leerzeilen */
export function textZuBausteinen(text: string): WsBlock[] {
  const zeilen = text.replace(/\r\n?/g, '\n').split('\n')
  const out: WsBlock[] = []
  let absatz: string[] = []
  let absaetze: string[] = []
  let tab: string[][] = []
  const absatzZu = (): void => {
    if (absatz.length) absaetze.push(absatz.join('\n'))
    absatz = []
  }
  const textZu = (): void => {
    absatzZu()
    if (absaetze.length) out.push(textBaustein('', absaetze))
    absaetze = []
  }
  const tabZu = (): void => {
    if (tab.length >= 2) {
      textZu()
      const breite = Math.max(...tab.map((z) => z.length))
      const voll = tab.map((z) => Array.from({ length: breite }, (_, c) => sichern(z[c]?.trim() ?? '')))
      out.push({ ...(newBlock('table') as TableBlock), title: '', headers: voll[0], rows: voll.slice(1) })
    } else for (const z of tab) absatz.push(sichern(z.join(' ')))
    tab = []
  }
  for (const roh of zeilen) {
    if (roh.includes('\t')) {
      tab.push(roh.split('\t'))
      continue
    }
    tabZu()
    const z = roh.trim()
    if (!z) {
      absatzZu()
      continue
    }
    const punkt = /^[•▪◦‣·●○■□–-]\s+(.*)$/.exec(z)
    absatz.push(punkt ? `- ${sichern(punkt[1])}` : sichern(z))
  }
  tabZu()
  textZu()
  return out
}
