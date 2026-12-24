/**
 * LESEFASSUNG DES SCHÜLERBLATTS (24.12.2026, abgestimmt mit der Lehrkraft; ersetzt die frühere „Liste")
 *
 * Befund: Die Liste zeigte je Aufgabe nur Anweisung und nackte Felder („Lücke 1", „Feld 2") – ohne Material, ohne den
 * Lückentext, ohne Tabelle. Die Lesefassung setzt stattdessen das ECHTE Blatt in eine lesbare Spalte um:
 *  - Jeder Baustein des Blatts (Material, Aufgabe, Merkkasten …) erscheint in Blattreihenfolge in Bildschirmbreite, mit den
 *    Stilen des Blatts, aber ohne feste Seitenbreite, ohne Seitenränder und ohne Zoomen.
 *  - Die Felder stehen dort, wo sie auf dem Blatt stehen: die Lücke mitten im Satz, das Kästchen in der Tabelle, die
 *    Schreiblinien als mitwachsendes Textfeld. Es sind dieselben Felder (Kennungen) wie im Blatt – was hier steht, steht dort.
 *  - Oben läuft eine Sprungleiste mit Material und Aufgaben (Stand je Aufgabe: offen / angefangen / fertig).
 *  - An jeder Aufgabe klappt ein Knopf das Material auf, das sie nennt („M2").
 *  - Zeichnen, Beschriften, Zuordnen an Bildern: Der Blattausschnitt samt Stift und Objekten erscheint als Bild, darunter
 *    „Auf dem Blatt bearbeiten" (springt an die Stelle im Blatt; dort führt ein Knopf zurück).
 *
 * Technik: Jeder Baustein steht in einem eigenen (offenen) Shadow-Root – die Stile des Blatts gelten nur dort und stoßen
 * sich nicht mit denen der App. Die Bausteine werden aus dem gemessenen Blatt-iframe geklont; die Feldelemente bekommen
 * vorher ihre Kennung (`data-lf`), damit der Klon weiß, welches Feld wohin gehört.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Alert, Box, Button, Group, Text, UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconChevronUp, IconPencil } from '@tabler/icons-react'
import { objekteSvg, type BlattObjekt } from '@shared/blattObjekte'
import { FELDER } from './blattDruck'

export interface LfFeld {
  id: string
  nr: number
  art: string
  seite: number
  x: number
  y: number
  w: number
  h: number
  el?: number
  zeilen?: number
  satzMitte?: boolean
  text?: string
}
export interface LfAufgabe {
  nr: number
  anweisung: string
  zeichnen?: boolean
}
export type LfMarke = 'r' | 'f' | 'fehlt'

interface Stueck {
  key: string
  /** Vorlage (Klon des Bausteins mit `data-lf`-Kennungen) */
  vorlage: HTMLElement
  /** Klassen und Stil der Blattseite (Akzentfarbe, Fach) */
  seitenKlasse: string
  seitenStil: string
  /** Aufgabennummer, wenn der Baustein eine Aufgabe ist (Fortsetzungen tragen dieselbe) */
  nr?: number
  fortsetzung?: boolean
  /** Materialnummer („M2") */
  mat?: string
  /** Lage im Blatt (für den Ausschnitt) */
  seite: number
  x: number
  y: number
  w: number
  h: number
  /** innere Breite ohne Verdichtung (offsetWidth) */
  innenBreite: number
  /** Material, das die Aufgabe nennt */
  nennt: string[]
  /** Breite der Blattseite (Maßstab der Stift-Ebene) */
  seitenW?: number
}

const MARKE_FARBE: Record<LfMarke, string> = { r: '#2f9e44', f: '#e03131', fehlt: '#f08c00' }
const MARKE_ZEICHEN: Record<LfMarke, string> = { r: '✓', f: '✗', fehlt: '!' }
const MARKE_TEXT: Record<LfMarke, string> = { r: 'richtig', f: 'falsch', fehlt: 'Hier wäre richtig gewesen' }

/** Zusätzliche Regeln der Lesefassung – nach den Blattstilen, darum gewinnen sie */
const LF_CSS = `
:host{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch;background:#fff;color:#111;color-scheme:light}
.lf-seite{width:auto!important;height:auto!important;min-height:0!important;max-width:none!important;overflow:visible!important;background:transparent!important;box-shadow:none!important;margin:0!important;padding:0!important}
.lf-inhalt{position:static!important;inset:auto!important;width:auto!important;height:auto!important;padding:0!important;display:block!important}
.lf-body{overflow:visible!important;padding:0!important;position:relative;height:auto!important}
.lf-body>*{position:relative!important;left:auto!important;top:auto!important;width:auto!important;max-width:100%!important;height:auto!important;margin-left:0!important;margin-right:0!important;transform:none!important}
.lf-body img{max-width:100%;height:auto}
.lf-body table{max-width:100%}
.lf-schmal .ws-gallery-grid,.lf-schmal .ws-helpcards,.lf-schmal .ws-info-paar{grid-template-columns:minmax(0,1fr)!important}
.lf-schmal .ws-side-image{float:none!important;width:auto!important;max-width:100%!important;margin:0 0 2mm 0!important}
[data-lf-rest]{display:none!important}
.lf-feld-luecke{width:auto!important;min-width:5em;height:auto!important;border-bottom:0!important;padding:0!important}
input.lf-luecke{font:inherit;color:#1d4ed8;border:0;border-bottom:2px solid #1d4ed8;background:#eef4ff;border-radius:3px 3px 0 0;padding:1px 4px;min-width:5em;max-width:100%;box-sizing:border-box}
input.lf-luecke:focus,textarea.lf-text:focus,input.lf-klein:focus{outline:2px solid #4c6ef5;outline-offset:1px}
textarea.lf-text{display:block;width:100%;box-sizing:border-box;font:inherit;color:#1d4ed8;border:1px solid #adb5bd;border-radius:6px;padding:6px 8px;background:#fff;resize:vertical;line-height:1.45;margin:2px 0}
input.lf-klein{font:inherit;color:#1d4ed8;border:1px solid #adb5bd;border-radius:4px;background:#fff;width:100%;min-width:2.4em;box-sizing:border-box;text-align:center;padding:1px 2px}
input.lf-zeile{font:inherit;color:#1d4ed8;border:0;border-bottom:1px solid #868e96;background:#f8f9fa;width:100%;box-sizing:border-box;padding:2px 4px}
input.lf-kreuz{width:1.25em;height:1.25em;margin:0;accent-color:#1d4ed8;vertical-align:middle;cursor:pointer}
.lf-feld-kreuz{display:inline-flex!important;align-items:center;justify-content:center;border:0!important;background:none!important}
.lf-marke{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:50%;font:800 11px/1 system-ui,sans-serif;margin-left:4px;vertical-align:middle;box-sizing:border-box}
input:disabled,textarea:disabled{opacity:1;background:#f1f3f5;cursor:default}
`

let gemeinsam: { blatt: CSSStyleSheet | null; text: string; doc: Document } | null = null
/** Stile des Blatts einmal je Dokument einsammeln (Schriften kommen ins Hauptdokument: im Shadow-Root gelten sie nicht) */
function blattStile(doc: Document): { blatt: CSSStyleSheet | null; text: string } {
  if (gemeinsam?.doc === doc) return gemeinsam
  let text = ''
  let schriften = ''
  for (const s of Array.from(doc.styleSheets)) {
    try {
      for (const r of Array.from(s.cssRules)) {
        if (r.cssText.startsWith('@font-face')) schriften += `${r.cssText}\n`
        else if (!r.cssText.startsWith('@page')) text += `${r.cssText}\n`
      }
    } catch {
      /* fremde Stilquelle */
    }
  }
  text = text.replace(/:root\b/g, ':host') + LF_CSS
  if (schriften && typeof document !== 'undefined') {
    let st = document.getElementById('lf-schriften') as HTMLStyleElement | null
    if (!st) {
      st = document.createElement('style')
      st.id = 'lf-schriften'
      document.head.appendChild(st)
    }
    st.textContent = schriften
  }
  let blatt: CSSStyleSheet | null = null
  try {
    blatt = new CSSStyleSheet()
    blatt.replaceSync(text)
  } catch {
    blatt = null
  }
  gemeinsam = { blatt, text, doc }
  return gemeinsam
}

/** Bausteine des Blatts in Lesereihenfolge klonen; Feldelemente vorher mit ihrer Kennung versehen */
export function lesefassungStuecke(doc: Document, felder: LfFeld[]): Stueck[] {
  const alle = [...doc.querySelectorAll<HTMLElement>(FELDER)]
  const markiert: HTMLElement[] = []
  for (const f of felder) {
    if (f.el === undefined) continue
    const el = alle[f.el]
    if (!el) continue
    el.setAttribute('data-lf', f.id)
    markiert.push(el)
    if (f.art === 'zeilen' && (f.zeilen ?? 1) > 1)
      for (const x of alle.slice(f.el + 1, f.el + (f.zeilen ?? 1)).filter((x) => x.classList.contains('ws-line'))) {
        x.setAttribute('data-lf-rest', '')
        markiert.push(x)
      }
  }
  // Aufgabennummern wie auf dem Blatt (Fortsetzungen zählen nicht)
  const nrVon = new Map<Element, number>()
  let n = 0
  for (const t of Array.from(doc.querySelectorAll('.ws-task'))) {
    if (!t.classList.contains('ws-continued')) n++
    nrVon.set(t, n)
  }
  const stuecke: Stueck[] = []
  doc.querySelectorAll<HTMLElement>('.ws-page').forEach((seite, si) => {
    const s = seite.getBoundingClientRect()
    const bausteine = [...seite.querySelectorAll<HTMLElement>('.ws-flow[data-fluss], [data-free-block]')]
      .filter((b) => !b.parentElement?.closest('.ws-flow[data-fluss], [data-free-block]'))
      .map((b) => ({ b, r: b.getBoundingClientRect() }))
      .filter((x) => x.r.height >= 2)
      // Frei platzierte Bausteine liegen über dem Fluss: nach ihrer Höhe einsortieren
      .sort((a, b) => a.r.top - b.r.top)
    bausteine.forEach(({ b, r }, k) => {
      const task = b.querySelector('.ws-task')
      const nr = task ? nrVon.get(task) : undefined
      const mat = b.querySelector('.ws-material-no')?.textContent?.trim()
      const vorlage = b.cloneNode(true) as HTMLElement
      vorlage.removeAttribute('data-free-block')
      const text = task ? task.textContent ?? '' : ''
      stuecke.push({
        key: `${si}-${k}`,
        vorlage,
        seitenKlasse: seite.className,
        seitenStil: seite.getAttribute('style') ?? '',
        ...(nr !== undefined ? { nr, fortsetzung: Boolean(task?.classList.contains('ws-continued')) } : {}),
        ...(mat && /^M\d+$/.test(mat) ? { mat } : {}),
        seite: si,
        x: r.left - s.left,
        y: r.top - s.top,
        w: r.width,
        h: r.height,
        innenBreite: b.offsetWidth || r.width,
        nennt: [...new Set(text.match(/\bM\d+\b/g) ?? [])]
      })
    })
  })
  for (const el of markiert) {
    el.removeAttribute('data-lf')
    el.removeAttribute('data-lf-rest')
  }
  return stuecke
}

interface Eingaben {
  felder: Map<string, LfFeld>
  antworten: Record<string, string>
  marken?: Record<string, LfMarke | undefined>
  gesperrt: boolean
  grossKlein?: boolean
  eingeben: (f: LfFeld, el: HTMLInputElement | HTMLTextAreaElement) => void
  kreuzen: (f: LfFeld, an: boolean) => void
}

/** Ein Baustein im Shadow-Root; `fest`: als Ausschnitt in Blattbreite, verkleinert, mit Stift und Objekten */
function BausteinSicht(p: { st: Stueck; doc: Document; ein: Eingaben; fest?: { tinte?: string; objekte: BlattObjekt[] } }): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const ein = useRef(p.ein)
  ein.current = p.ein
  const [breite, setBreite] = useState(0)
  const fest = p.fest
  // Aufbau (einmal je Vorlage)
  useLayoutEffect(() => {
    const h = host.current
    if (!h) return
    const root = h.shadowRoot ?? h.attachShadow({ mode: 'open' })
    root.innerHTML = ''
    const { blatt, text } = blattStile(p.doc)
    if (blatt && 'adoptedStyleSheets' in root) root.adoptedStyleSheets = [blatt]
    else {
      const st = document.createElement('style')
      st.textContent = text
      root.appendChild(st)
    }
    const seite = document.createElement('div')
    seite.className = `${p.st.seitenKlasse} ${fest ? 'lf-fest' : 'lf-seite'}`
    seite.setAttribute('style', p.st.seitenStil)
    // Schrift wie auf dem Blatt (die Regeln für html/body greifen im Shadow-Root nicht)
    const vorbild = p.doc.querySelector('.ws-page') ?? p.doc.body
    const cs = p.doc.defaultView?.getComputedStyle(vorbild)
    if (cs) Object.assign(seite.style, { fontFamily: cs.fontFamily, fontSize: cs.fontSize, lineHeight: cs.lineHeight, color: cs.color })
    if (fest) Object.assign(seite.style, { width: `${p.st.innenBreite}px`, height: 'auto', overflow: 'visible', position: 'relative' })
    const inhalt = document.createElement('div')
    inhalt.className = fest ? 'ws-content' : 'ws-content lf-inhalt'
    if (fest) inhalt.style.cssText = 'position:static;width:auto;height:auto;padding:0'
    const body = document.createElement('div')
    body.className = fest ? 'ws-body' : 'ws-body lf-body'
    if (fest) body.style.cssText = 'padding:0;overflow:visible;height:auto'
    const klon = p.st.vorlage.cloneNode(true) as HTMLElement
    if (fest) klon.style.cssText += ';position:relative;left:auto;top:auto;width:100%'
    body.appendChild(klon)
    inhalt.appendChild(body)
    seite.appendChild(inhalt)
    root.appendChild(seite)
    if (fest) {
      root.appendChild(document.createElement('slot'))
      // Felder nur anzeigen (bearbeitet wird auf dem Blatt)
      for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-lf]'))) {
        const f = ein.current.felder.get(el.getAttribute('data-lf') ?? '')
        const wert = f ? ein.current.antworten[f.id] ?? '' : ''
        if (!f || !wert.trim()) continue
        el.style.position = el.style.position || 'relative'
        const d = document.createElement('span')
        d.textContent = f.art === 'kreuz' ? '✗' : wert
        d.style.cssText =
          'position:absolute;left:2px;bottom:1px;color:#1d4ed8;font-family:"Segoe Print","Comic Sans MS",system-ui,sans-serif;white-space:nowrap;z-index:20'
        el.appendChild(d)
      }
      return
    }
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-lf]'))) {
      const f = ein.current.felder.get(el.getAttribute('data-lf') ?? '')
      if (!f) continue
      const marke = document.createElement('span')
      marke.className = 'lf-marke'
      marke.setAttribute('data-lf-marke', f.id)
      marke.style.display = 'none'
      if (f.art === 'kreuz') {
        el.textContent = ''
        el.classList.add('lf-feld-kreuz')
        const c = document.createElement('input')
        c.type = 'checkbox'
        c.className = 'lf-kreuz'
        c.setAttribute('data-listen-feld', f.id)
        c.setAttribute('aria-label', f.text || 'Ankreuzen')
        c.addEventListener('change', () => ein.current.kreuzen(f, c.checked))
        el.appendChild(c)
        el.after(marke)
        continue
      }
      const mehrzeilig = (f.art === 'zeilen' && (f.zeilen ?? 1) > 1) || (f.art === 'flaeche' && !el.matches('.ws-cell-empty'))
      const feld = mehrzeilig || f.art === 'flaeche' ? document.createElement('textarea') : document.createElement('input')
      feld.setAttribute('data-listen-feld', f.id)
      feld.setAttribute('autocomplete', 'off')
      feld.setAttribute('autocorrect', 'off')
      feld.setAttribute('spellcheck', 'false')
      feld.setAttribute('autocapitalize', ein.current.grossKlein ? 'sentences' : 'none')
      if (f.text) feld.setAttribute('aria-label', f.text)
      if (feld instanceof HTMLTextAreaElement) {
        feld.className = 'lf-text'
        feld.rows = f.art === 'zeilen' ? Math.max(2, Math.min(8, f.zeilen ?? 2)) : el.matches('.ws-cell-empty') ? 2 : 4
        const wachsen = (): void => {
          feld.style.height = 'auto'
          feld.style.height = `${Math.max(feld.scrollHeight + 2, 0)}px`
        }
        feld.addEventListener('input', wachsen)
        requestAnimationFrame(wachsen)
      } else {
        feld.type = 'text'
        feld.className = f.art === 'luecke' ? 'lf-luecke' : f.art === 'text' ? 'lf-klein' : 'lf-zeile'
      }
      feld.addEventListener('input', () => {
        ein.current.eingeben(f, feld)
        if (feld instanceof HTMLInputElement && f.art === 'luecke') feld.size = Math.max(5, feld.value.length + 1)
      })
      if (f.art === 'zeilen' || (f.art === 'flaeche' && !el.matches('.ws-cell-empty'))) {
        // Linie bzw. Fläche durch das Feld ersetzen
        el.replaceWith(feld)
        feld.after(marke)
      } else {
        el.textContent = ''
        if (f.art === 'luecke') el.classList.add('lf-feld-luecke')
        el.appendChild(feld)
        el.appendChild(marke)
      }
    }
  }, [p.st, p.doc, fest])
  // Werte, Sperre und Prüfzeichen nachziehen
  useEffect(() => {
    const root = host.current?.shadowRoot
    if (!root || fest) return
    const aktiv = root.activeElement
    for (const el of Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-listen-feld]'))) {
      const id = el.getAttribute('data-listen-feld') ?? ''
      const wert = p.ein.antworten[id] ?? ''
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = Boolean(wert)
      else if (el !== aktiv && el.value !== wert) {
        el.value = wert
        if (el instanceof HTMLInputElement && el.classList.contains('lf-luecke')) el.size = Math.max(5, wert.length + 1)
        if (el instanceof HTMLTextAreaElement) {
          el.style.height = 'auto'
          el.style.height = `${el.scrollHeight + 2}px`
        }
      }
      el.disabled = p.ein.gesperrt
    }
    for (const m of Array.from(root.querySelectorAll<HTMLElement>('[data-lf-marke]'))) {
      const marke = p.ein.marken?.[m.getAttribute('data-lf-marke') ?? '']
      if (!marke) {
        m.style.display = 'none'
        continue
      }
      const farbe = MARKE_FARBE[marke]
      Object.assign(m.style, {
        display: 'inline-flex',
        background: marke === 'fehlt' ? '#fff' : farbe,
        border: `2px solid ${farbe}`,
        color: marke === 'fehlt' ? farbe : '#fff'
      })
      m.textContent = MARKE_ZEICHEN[marke]
      m.title = MARKE_TEXT[marke]
      m.setAttribute('data-pruef-marke', marke)
    }
  })
  // Schmale Geräte: Spalten untereinander; Ausschnitt: Maßstab aus der Breite
  useEffect(() => {
    const h = host.current
    if (!h) return
    const ro = new ResizeObserver(() => {
      setBreite(h.clientWidth)
      h.shadowRoot?.querySelector('.lf-seite')?.classList.toggle('lf-schmal', h.clientWidth < 560)
    })
    ro.observe(h)
    return () => ro.disconnect()
  }, [])
  // Ausschnitt: in Blattbreite gesetzt, auf die Bildschirmbreite verkleinert (höchstens 1,4-fach)
  const massstab = breite ? Math.min(1.4, breite / p.st.w) : 0
  const innen = p.st.w / p.st.innenBreite
  useEffect(() => {
    const el = host.current?.shadowRoot?.querySelector<HTMLElement>('.lf-fest')
    if (!el || !massstab) return
    el.style.transformOrigin = 'top left'
    el.style.transform = `scale(${massstab * innen})`
  }, [massstab, innen, fest])
  if (!fest) return <div ref={host} data-lf-baustein={p.st.key} />
  return (
    <div
      ref={host}
      style={{ width: '100%', height: massstab ? p.st.h * massstab : undefined, overflow: 'hidden', position: 'relative' }}
      data-lf-ausschnitt={p.st.nr}
    >
      {massstab > 0 && <AusschnittEbene st={p.st} fest={fest} massstab={massstab} innen={innen} />}
    </div>
  )
}

/** Stift und Objekte über dem Ausschnitt (wie in der Druckfassung je Baustein ausgeschnitten) */
function AusschnittEbene(p: { st: Stueck; fest: { tinte?: string; objekte: BlattObjekt[] }; massstab: number; innen: number }): React.JSX.Element {
  const [bild, setBild] = useState<string | null>(null)
  const { st, fest } = p
  useEffect(() => {
    if (!fest.tinte) return setBild(null)
    let aus = false
    const img = new Image()
    img.onload = () => {
      if (aus) return
      // Breite der Stift-Ebene = Seitenbreite (die Ebene deckt die ganze Seite)
      const k = img.naturalWidth / Math.max(1, st.seitenW ?? img.naturalWidth)
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(st.w * k))
      c.height = Math.max(1, Math.round(st.h * k))
      c.getContext('2d')?.drawImage(img, st.x * k, st.y * k, st.w * k, st.h * k, 0, 0, c.width, c.height)
      setBild(c.toDataURL('image/png'))
    }
    img.src = fest.tinte
    return () => {
      aus = true
    }
  }, [fest.tinte, st])
  const objekte = fest.objekte
    .filter((o) => o.y >= st.y - 2 && o.y <= st.y + st.h + 2)
    .map((o) => ({
      ...o,
      x: o.x - st.x,
      y: o.y - st.y,
      ...(o.x2 !== undefined ? { x2: o.x2 - st.x } : {}),
      ...(o.y2 !== undefined ? { y2: o.y2 - st.y } : {})
    }))
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: st.w,
          height: st.h,
          transform: `scale(${p.massstab})`,
          transformOrigin: 'top left',
          pointerEvents: 'none',
          zIndex: 2
        }}
      >
        {bild && <img src={bild} alt="" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: st.w, height: st.h, mixBlendMode: 'multiply' }} />}
        {objekte.length > 0 && <div style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: objekteSvg(objekte, st.w, st.h) }} />}
      </div>
    </>
  )
}

export function Lesefassung(p: {
  doc: Document
  /** Ändert sich, sobald sich Sperren oder Merkkästen ändern – dann wird neu geklont */
  stand: string
  /** Sperren des Blatts anwenden (vor dem Klonen) */
  vorbereiten: () => void
  seiten: { w: number }[]
  felder: LfFeld[]
  aufgaben: LfAufgabe[]
  antworten: Record<string, string>
  marken?: Record<string, LfMarke | undefined>
  gesperrt: boolean
  grossKlein?: boolean
  eingeben: (f: LfFeld, el: HTMLInputElement | HTMLTextAreaElement) => void
  kreuzen: (f: LfFeld, an: boolean) => void
  tinte: Record<string, string>
  objekte: BlattObjekt[]
  /** Knöpfe und Hilfen über einer Aufgabe (Hilfe, Wendungen, Prüfen) */
  aufgabeKopf: (nr: number) => React.ReactNode
  /** Rückmeldung, Lösung unter einer Aufgabe */
  aufgabeFuss: (nr: number) => React.ReactNode
  zumBlatt: (nr: number) => void
  /** Ampel je Aufgabe aus den Rückmeldungen (falls vorhanden) */
  ampeln?: Record<number, 'rot' | 'gelb' | 'gruen'> | null
  /** Beim Öffnen hierhin rollen (Rückkehr vom Blatt) */
  start?: number
}): React.JSX.Element {
  const stuecke = useMemo(() => {
    p.vorbereiten()
    return lesefassungStuecke(p.doc, p.felder).map((s) => ({ ...s, seitenW: p.seiten[s.seite]?.w }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.doc, p.stand, p.felder])
  const felderMap = useMemo(() => new Map(p.felder.map((f) => [f.id, f])), [p.felder])
  const ein: Eingaben = {
    felder: felderMap,
    antworten: p.antworten,
    marken: p.marken,
    gesperrt: p.gesperrt,
    grossKlein: p.grossKlein,
    eingeben: p.eingeben,
    kreuzen: p.kreuzen
  }
  const zeichnen = new Set(p.aufgaben.filter((a) => a.zeichnen).map((a) => a.nr))
  const sichtbar = new Set(p.aufgaben.map((a) => a.nr))
  const materialien = [...new Set(stuecke.map((s) => s.mat).filter((m): m is string => Boolean(m)))]
  const [offenesMaterial, setOffenesMaterial] = useState<Record<string, boolean>>({})
  // Stand je Aufgabe: offen / angefangen / fertig (ausgefüllte Felder)
  const stand = (nr: number): 'offen' | 'angefangen' | 'fertig' => {
    const fs = p.felder.filter((f) => f.nr === nr)
    const voll = fs.filter((f) => (p.antworten[f.id] ?? '').trim()).length
    if (!fs.length) return 'offen'
    return voll === 0 ? 'offen' : voll >= fs.length ? 'fertig' : 'angefangen'
  }
  // Aktuelle Aufgabe beim Rollen (Leiste hebt sie hervor)
  const [aktuell, setAktuell] = useState<string | null>(null)
  const wurzel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const w = wurzel.current
    if (!w) return
    const ziele = [...w.querySelectorAll<HTMLElement>('[data-lf-ziel]')]
    const io = new IntersectionObserver(
      (eintraege) => {
        const oben = eintraege.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (oben) setAktuell(oben.target.getAttribute('data-lf-ziel'))
      },
      { rootMargin: '-80px 0px -55% 0px' }
    )
    ziele.forEach((z) => io.observe(z))
    return () => io.disconnect()
  }, [stuecke])
  const springen = (ziel: string): void => {
    wurzel.current?.querySelector(`[data-lf-ziel="${ziel}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  useEffect(() => {
    if (p.start) setTimeout(() => wurzel.current?.querySelector(`[data-lf-ziel="a${p.start}"]`)?.scrollIntoView({ block: 'start' }), 60)
  }, [p.start])
  const materialStueck = (m: string): Stueck | undefined => stuecke.find((s) => s.mat === m)
  const farbe = { offen: 'gray', angefangen: 'yellow', fertig: 'green' } as const
  const AMPEL = { rot: '#e03131', gelb: '#f59f00', gruen: '#2f9e44' } as const
  // Letztes Stück einer Aufgabe (Fortsetzungen): dort stehen Rückmeldung und Lösung
  const letztes = new Map<number, string>()
  for (const s of stuecke) if (s.nr !== undefined) letztes.set(s.nr, s.key)
  return (
    <div ref={wurzel} data-blatt-liste data-lesefassung>
      <Box
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: 'var(--mantine-color-body)',
          borderBottom: '1px solid var(--mantine-color-gray-3)',
          padding: '6px 0',
          marginBottom: 8,
          overflowX: 'auto',
          whiteSpace: 'nowrap'
        }}
        data-sprungleiste
      >
        <Group gap={6} wrap="nowrap">
          {materialien.map((m) => (
            <UnstyledButton
              key={m}
              onClick={() => springen(`m${m}`)}
              style={{
                padding: '3px 8px',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 600,
                border: '1px solid var(--mantine-color-blue-3)',
                background: aktuell === `m${m}` ? 'var(--mantine-color-blue-1)' : undefined,
                color: 'var(--mantine-color-blue-8)'
              }}
              data-sprung-material={m}
            >
              {m}
            </UnstyledButton>
          ))}
          {materialien.length > 0 && <span style={{ width: 1, alignSelf: 'stretch', background: 'var(--mantine-color-gray-3)' }} />}
          {p.aufgaben.map((a) => {
            const st = stand(a.nr)
            const ampel = p.ampeln?.[a.nr]
            return (
              <UnstyledButton
                key={a.nr}
                onClick={() => springen(`a${a.nr}`)}
                title={`Aufgabe ${a.nr}: ${st === 'fertig' ? 'alles ausgefüllt' : st === 'angefangen' ? 'angefangen' : 'noch offen'}`}
                style={{
                  minWidth: 34,
                  padding: '3px 8px',
                  borderRadius: 999,
                  fontSize: 13,
                  fontWeight: 700,
                  textAlign: 'center',
                  border: `2px solid ${ampel ? AMPEL[ampel] : `var(--mantine-color-${farbe[st]}-${st === 'offen' ? 4 : 6})`}`,
                  background:
                    aktuell === `a${a.nr}`
                      ? 'var(--mantine-color-gray-2)'
                      : st === 'fertig'
                      ? 'var(--mantine-color-green-0)'
                      : st === 'angefangen'
                      ? 'var(--mantine-color-yellow-0)'
                      : undefined
                }}
                data-sprung-aufgabe={a.nr}
                data-stand={st}
              >
                {st === 'fertig' ? '✓ ' : st === 'angefangen' ? '◐ ' : ''}
                {a.nr}
              </UnstyledButton>
            )
          })}
        </Group>
      </Box>
      <Box style={{ background: '#fff', color: '#111', borderRadius: 10, padding: '12px 12px 4px', boxShadow: '0 1px 6px rgba(0,0,0,.18)' }} data-lf-papier>
        {stuecke.map((s, i) => {
          const neueAufgabe = s.nr !== undefined && !s.fortsetzung && sichtbar.has(s.nr)
          const alsAusschnitt = s.nr !== undefined && zeichnen.has(s.nr)
          const ziel = neueAufgabe ? `a${s.nr}` : s.mat ? `m${s.mat}` : undefined
          // Material, das direkt über der Aufgabe steht (seit der vorigen Aufgabe), braucht keinen Knopf
          const darueber = new Set<string>()
          for (let k = i - 1; k >= 0 && stuecke[k].nr === undefined; k--) if (stuecke[k].mat) darueber.add(stuecke[k].mat!)
          const nennt = neueAufgabe ? s.nennt.filter((m) => materialStueck(m) && !darueber.has(m)) : []
          return (
            <div key={s.key} data-lf-ziel={ziel} style={{ scrollMarginTop: 64, marginBottom: 10 }}>
              {neueAufgabe && (
                <Group gap={6} mb={4} justify="flex-end" wrap="wrap" data-aufgabe-leiste={s.nr}>
                  {nennt.map((m) => (
                    <Button
                      key={m}
                      size="compact-xs"
                      variant={offenesMaterial[`${s.nr}${m}`] ? 'filled' : 'light'}
                      rightSection={offenesMaterial[`${s.nr}${m}`] ? <IconChevronUp size={12} /> : <IconChevronDown size={12} />}
                      onClick={() => setOffenesMaterial((o) => ({ ...o, [`${s.nr}${m}`]: !o[`${s.nr}${m}`] }))}
                      data-material-auf={m}
                    >
                      {m} ansehen
                    </Button>
                  ))}
                  {p.aufgabeKopf(s.nr!)}
                </Group>
              )}
              {neueAufgabe &&
                nennt
                  .filter((m) => offenesMaterial[`${s.nr}${m}`])
                  .map((m) => (
                    <Box
                      key={m}
                      mb={8}
                      p={8}
                      style={{ border: '1px dashed var(--mantine-color-blue-4)', borderRadius: 8, background: 'var(--mantine-color-blue-0)' }}
                      data-material-kopie={m}
                    >
                      <BausteinSicht st={materialStueck(m)!} doc={p.doc} ein={{ ...ein, gesperrt: true }} />
                    </Box>
                  ))}
              {alsAusschnitt ? (
                <Box style={{ border: '1px solid var(--mantine-color-grape-3)', borderRadius: 8, padding: 6 }}>
                  <BausteinSicht st={s} doc={p.doc} ein={ein} fest={{ tinte: p.tinte[String(s.seite)], objekte: p.objekte.filter((o) => o.s === s.seite) }} />
                  {!s.fortsetzung && (
                    <Alert variant="light" color="grape" p="xs" mt={6} data-auf-dem-blatt={s.nr}>
                      <Group justify="space-between" gap="xs">
                        <Text size="sm">Hier wird gezeichnet, beschriftet oder zugeordnet – das geht auf dem Blatt.</Text>
                        <Button size="xs" color="grape" leftSection={<IconPencil size={14} />} onClick={() => p.zumBlatt(s.nr!)} data-zum-blatt={s.nr}>
                          Auf dem Blatt bearbeiten
                        </Button>
                      </Group>
                    </Alert>
                  )}
                </Box>
              ) : (
                <BausteinSicht st={s} doc={p.doc} ein={ein} />
              )}
              {s.nr !== undefined && sichtbar.has(s.nr) && letztes.get(s.nr) === s.key && p.aufgabeFuss(s.nr)}
            </div>
          )
        })}
      </Box>
    </div>
  )
}
