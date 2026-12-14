// Formelsatz mit MathJax (TeX → SVG). Läuft ohne DOM und ohne Schriftdateien, daher auch im Druck und in Tests.
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js'
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js'
import 'mathjax-full/js/input/tex/base/BaseConfiguration.js'
import 'mathjax-full/js/input/tex/mhchem/MhchemConfiguration.js'
import { TeX } from 'mathjax-full/js/input/tex.js'
import { getRange } from 'mathjax-full/js/core/MmlTree/OperatorDictionary.js'
import { mathjax } from 'mathjax-full/js/mathjax.js'
import { SVG } from 'mathjax-full/js/output/svg.js'

const adaptor = liteAdaptor()
RegisterHTMLHandler(adaptor)

const doc = mathjax.document('', {
  InputJax: new TeX({ packages: ['base', 'ams', 'mhchem'] }),
  OutputJax: new SVG({ fontCache: 'none' })
})

const cache = new Map<string, MathSvg>()

export interface MathSvg {
  /** vollständiges <svg>-Element */
  svg: string
  /** Größe in ex (bezogen auf die Schriftgröße) */
  widthEx: number
  heightEx: number
  /** vertikale Verschiebung zur Grundlinie in ex */
  valignEx: number
}

/*
 * Verlorene Backslashes heilen (02.12.2026, Befund Mathe „Dreiecke sicher konstruieren": auf dem Blatt stand
 * „a = 6, mathrmcm" statt „a = 6 cm"). Zwei Wege, auf denen ein „\" verloren geht:
 * 1. Er wird weggelassen oder beim Weiterreichen geschluckt („6,mathrm{cm}") – MathJax setzt das als Buchstaben.
 * 2. Ein einfacher „\" im JSON wird zum Steuerzeichen („\frac" → Seitenvorschub + „rac", „\text" → Tab + „ext",
 *    „\beta" → Rückschritt + „eta", „\right" → Wagenrücklauf + „ight") – früher still entfernt.
 * Geheilt wird nur, was in einer Formel nie gemeint ist.
 */
const STEUERZEICHEN: Record<string, string> = { '\b': '\\b', '\f': '\\f', '\t': '\\t', '\r': '\\r', '\v': '\\v' }
const MIT_KLAMMER = 'mathrm|mathbf|mathit|text|textbf|frac|dfrac|tfrac|sqrt|vec|overline|underline|overrightarrow|operatorname|boxed'
// Nur Namen, die als Variablenfolge nie vorkommen (nicht „pm", „div", „pi" – „p·m" usw. wären möglich)
const OHNE_KLAMMER = 'cdot|times|approx|circ|leq|geq|neq|Rightarrow|Leftrightarrow|infty'

export function heileTex(tex: string): string {
  return (
    tex
      // 2. Steuerzeichen vor Buchstaben waren ein Befehl („\f" + „rac" = „\frac"); \n nur vor bekannten Befehlen
      .replace(/[\b\f\t\r\v](?=[a-zA-Z])/g, (z) => STEUERZEICHEN[z])
      .replace(/\n(?=(?:eq|eg|abla|u|ot|i|ewline|leq|geq|exists|mid|parallel)(?![a-zA-Z]))/g, '\\n')
      // 1. Befehl ohne Backslash: „6,mathrm{cm}" → „6\,\mathrm{cm}"
      .replace(new RegExp(`(\\d),(${MIT_KLAMMER})\\{`, 'g'), '$1\\,\\$2{')
      .replace(new RegExp(`(^|[^\\\\a-zA-Z])(${MIT_KLAMMER})\\{`, 'g'), '$1\\$2{')
      .replace(new RegExp(`(^|[^\\\\a-zA-Z])(${OHNE_KLAMMER})(?![a-zA-Z])`, 'g'), '$1\\$2')
  )
}

/*
 * Kernursache (14.12.2026, Lösung „von $6\,€$ auf …" im Mathe-Blatt Proportionen – die ganze Formel erschien rot als
 * Rohtext): ein Fehler in MathJax 3.2.2. Für ein Zeichen im Formelmodus schlägt `Other()` (input/tex/base) die
 * Zeichenklasse in der Operator-Tabelle nach (`getRange`) und liest danach `range[4]`, auch wenn es keinen Eintrag
 * gibt → „Cannot read properties of null". Ohne Eintrag sind u. a. alle Währungszeichen U+20A0–20FF (€, ₹, ₽ …),
 * Lautschrift (ə, ʃ …) und neuere Emojis; £, °, ä, ≤, × usw. haben einen und gehen. Mit der Auszeichnung
 * (**fett**, *kursiv*, $…$) hat das nichts zu tun – sie trennt Formel und Text richtig.
 * Abhilfe: Solche Zeichen werden außerhalb von Textgruppen als \text{…} gesetzt (dort prüft MathJax die Tabelle
 * nicht); \mathrm{€} usw. stürzt ebenso ab und wird zu \text{€}.
 */
const TEXT_BEFEHL = /^\\(?:text|textrm|textbf|textit|mbox)\s*\{/
const ohneTabelle = (z: string): boolean => z.codePointAt(0)! > 0x7f && !getRange(z)
const SCHRIFT_ALS_TEXT: Record<string, string> = { mathrm: 'text', mathbf: 'textbf', mathit: 'textit' }
export function zeichenAlsText(tex: string): string {
  const zeichen = Array.from(tex)
  if (!zeichen.some(ohneTabelle)) return tex
  const t = Array.from(
    tex.replace(/\\(mathrm|mathbf|mathit)\s*\{([^{}\\]*)\}/g, (ganz, befehl: string, inhalt: string) =>
      Array.from(inhalt).some(ohneTabelle) ? `\\${SCHRIFT_ALS_TEXT[befehl]}{${inhalt}}` : ganz
    )
  )
  let aus = ''
  let tiefe = 0 // Klammertiefe innerhalb einer Textgruppe (0 = Formelmodus)
  for (let i = 0; i < t.length; i++) {
    const z = t[i]
    if (tiefe === 0 && z === '\\') {
      const m = TEXT_BEFEHL.exec(t.slice(i, i + 12).join(''))
      if (m) {
        aus += m[0]
        i += Array.from(m[0]).length - 1
        tiefe = 1
        continue
      }
    }
    if (z === '\\' && i + 1 < t.length) {
      aus += z + t[i + 1]
      i++
      continue
    }
    if (tiefe > 0) {
      if (z === '{') tiefe++
      else if (z === '}') tiefe--
      aus += z
      continue
    }
    aus += ohneTabelle(z) ? `\\text{${z}}` : z
  }
  return aus
}

/** Wandelt TeX in SVG um; Fehler erscheinen rot in der Formel statt einer Ausnahme. */
export function texToSvg(tex: string, display = false): MathSvg {
  const key = `${display ? 'D' : 'I'}:${tex}`
  const hit = cache.get(key)
  if (hit) return hit
  let svg: string
  try {
    // Steuerzeichen (z. B. aus KI-Antworten) bringen MathJax zum Absturz
    const clean = zeichenAlsText(heileTex(tex)).replace(/[\x00-\x08\x0b-\x1f]/g, '')
    svg = adaptor.innerHTML(doc.convert(clean, { display }))
  } catch {
    svg = errorSvg(tex)
  }
  const num = (attr: string): number => Number((new RegExp(`${attr}="(-?[\\d.]+)ex"`).exec(svg) ?? [])[1] ?? 0)
  const valign = /vertical-align:\s*(-?[\d.]+)ex/.exec(svg)
  const result: MathSvg = { svg, widthEx: num('width'), heightEx: num('height'), valignEx: valign ? Number(valign[1]) : 0 }
  cache.set(key, result)
  return result
}

function errorSvg(tex: string): string {
  const text = tex.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
  const width = Math.max(2, tex.length * 0.55)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}ex" height="2.2ex" style="vertical-align: -0.5ex;" viewBox="0 0 ${
    width * 10
  } 22"><text x="0" y="16" font-size="16" fill="#c62828">${text}</text></svg>`
}
