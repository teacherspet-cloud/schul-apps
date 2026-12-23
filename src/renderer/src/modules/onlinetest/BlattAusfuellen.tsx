/**
 * Arbeitsblatt ausfüllen (Etappe 5 des Schülerbereichs, 02.10.2026; Server: src/server/arbeitsblaetter.ts).
 *
 * Abgestimmt: am iPad/PC direkt AUF dem Blatt – Felder an Linien, Lücken und Kästchen, gemessen hier
 * auf dem Gerät wie beim ausfüllbaren PDF (main/services/export/fillablePdf.ts); am Telefon als
 * Liste je Aufgabe. Tippen oder mit dem Stift (eigene Ebene je Seite; der Server legt sie für die
 * KI über das Blatt). Lösungen gibt es hier nicht – das Blatt ist die Schülerfassung.
 *
 * Das Blatt steht in einem iframe ohne Skripte (sandbox, nur same-origin zum Messen); darüber
 * liegen die Eingabefelder, beides gemeinsam auf die Breite des Geräts skaliert.
 */
import { amSatzanfang, grossAmSatzanfang } from '@shared/grossKlein'
import { materialMitZeilen } from './materialZeilen'
import type { Stil } from './objektOptionen'
import { HilfeFenster, hilfekartenAus, type Hilfekarten } from './hilfeFenster'
import { Mitlauf, SichtKontext, useSichtStore } from './mitlauf'
import { WoerterbuchFenster, WoerterbuchKnopf } from './WoerterbuchFenster'
import type { WoerterbuchId } from '@shared/woerterbuecher'
import { FormulierungsKasten, FormulierungsKnopf, formulierungshilfenAus, type Formulierungshilfe } from './formulierungsLeiste'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Checkbox,
  Group,
  Loader,
  Modal,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
  Tooltip
} from '@mantine/core'
import {
  IconArrowLeft,
  IconDownload,
  IconEye,
  IconHelp,
  IconLayoutSidebarRight,
  IconMessageCircle,
  IconMessageDots,
  IconPrinter,
  IconSend,
  IconShare,
  IconZoomIn
} from '@tabler/icons-react'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { notenvorschlag } from '@shared/diktat'
import DiktatAbspieler, { diktatToeneAus } from './DiktatAbspieler'
import HoerAbspieler, { hoerToeneAus } from './HoerAbspieler'
import { useBlaettern } from '../lernen/regal/blaettern'
import { FokusRahmen, seiteNachOben, seiteRollenUm } from '../lernen/fokus/FokusRahmen'
import { digitalisieren, KORREKTURRAND_MM, zusatzLinien } from '@shared/blattDigital'
import { druckenImRahmen, druckfassung, FELDER } from './blattDruck'
import type { Andock, Vorgaben, VorgabeArt } from './blattWerkzeuge'
import { kriseVerdacht } from '@shared/krise'
import { KrisenHilfe } from '../../shared/KrisenHilfe'
import { objekteAus, OBJEKTE_SCHLUESSEL, type BlattObjekt } from '@shared/blattObjekte'
import { aufgabenBereiche, type MaterialLage } from './aufgabenBereiche'
import { MARKER_FARBEN, ObjektEbene, STIFT_FARBEN, Werkzeugleiste, type Werkzeug } from './blattWerkzeuge'
// Stift-Ebene in eigener Datei – mit Tastaturbedienung (23.10.2026, Barrierefreiheit)
import { TintenSeite } from './tintenSeite'
import { ansagen } from '../../shared/ansage'
import { GeometrieEbene } from './geometrieWerkzeuge'
import { NotizFaehnchen, NotizStreifen } from './BlattNotizrand'
import { istRandObjekt, NOTIZRAND_SCHLUESSEL, RAND_BREITE, randTinteSchluessel } from '@shared/blattNotizrand'
import { BildVollbild, type BildLage } from './BildVollbild'
import { BILD_SEITE, bildTinteSchluessel, blattBilder } from '@shared/blattBilder'
import type { FormArt } from '@shared/blattObjekte'
import { FeldMarkierung, fundstellen, Rand, type Anmerkung } from './blattKorrektur'
import { ampelVon, sichtbarBis, vollstaendigBearbeitet, type Ampel, type BlattFeldArt } from '@shared/blattFreigabe'
import { markeGilt, markenAusVerlauf, pruefRunden, type AbgabeFeedback, type FeldMarke } from '@shared/blattPruefung'
import { ReiheWeiterNachBlatt } from './ReiheWeiter'
import { eingabenAus, eingabeVerbuchen, PLAUS_SCHLUESSEL, ZUORDNUNG_SCHLUESSEL } from '@shared/blattAuswertung'
import { holen, senden } from './serverApi'
import { EscapeSchloss, type EscapeLiveSicht } from './EscapeSchloss'
import type { EscapeSicht } from '@shared/escapeDigital'
import type { RollenspielSicht } from '@shared/rollenspielDigital'
import { RollenspielLeiste } from './RollenspielLeiste'
import { BogenAnsicht, type FeedbackBogen } from './SchuelerBereich'
import { KiMarke } from './KiMarke'
import { BildNachweisListe } from '../../shared/components/BildNachweis'
import { blattBildNachweise } from './testBildNachweise'
import { useTouch } from '../../shared/touch/touchModus'
import { useBlattAnsicht, type BlattZoom } from '../../shared/touch/zoom'
import { StiftDiagnose, stiftDiagnoseAktiv } from './StiftDiagnose'
import { loesungenJeAufgabe } from './loesungJeAufgabe'
import { stiftAutomatikEinrichten, type TintenApi } from './stiftAutomatik'

/** Breite einer A4-Seite in CSS-Pixeln (210 mm bei 96 dpi) */
const BREITE = 794
/** Blatt mit Querseiten (06.10.2026): so breit wie eine Querseite – Hochseiten stehen darin wie gewohnt */
const QUER_BREITE = 1123
/** Korrekturrand in Pixeln (34 mm bei 96 dpi) */
const RAND_PX = Math.round((KORREKTURRAND_MM * 96) / 25.4)

interface Feld {
  id: string
  nr: number
  art: BlattFeldArt
  seite: number
  /** Lage im Dokument des iframes (px) */
  x: number
  y: number
  w: number
  h: number
  /** zeilen: Zahl und Abstand der Linien */
  zeilen?: number
  abstand?: number
  /** Beschriftung für die Listenansicht (Text der Zeile/Option) */
  text?: string
  /** zeilen: Nummer der letzten Originallinie (Anker für zusätzliche Linien, blattDigital.ts) */
  anker?: number
  /** Index des (ersten) Elements in doc.querySelectorAll(FELDER) – die Druckfassung schreibt dort hinein */
  el?: number
  /** Stelle im Lösungsschlüssel (shared/blattPruefung.ts) – für die automatische Prüfung beim Einreichen */
  bezug?: string
  /** Zweites Feld an derselben Stelle (Kästchen in der Richtig/Falsch-Zelle) – zählt nicht, Nummern bleiben stabil */
  doppelt?: boolean
  /** Lücke mitten im Satz (18.11.2026): der erste Buchstabe wird nicht automatisch groß */
  satzMitte?: boolean
}

interface Seite {
  andocken?: Andock[]
  x: number
  y: number
  w: number
  h: number
}

interface AufgabeInfo {
  nr: number
  anweisung: string
  /** Lage des Aufgabenkopfs (für den Feedback-Knopf) */
  x: number
  y: number
  seite: number
  /** Aufgabe mit Diagramm, Zeitleiste, Skizze o. Ä. – wird auf dem Blatt bearbeitet */
  zeichnen?: boolean
  /** Freiwillig (Reihen-Schritt, 05.10.2026): hält das Freischalten nicht auf, zählt nicht für „vollständig" */
  freiwillig?: boolean
  /** Hilfekarten zu dieser Aufgabe (06.10.2026) – digital am ?-Symbol rechts */
  hilfe?: Hilfekarten
  /** Formulierungshilfen (Phrases, Wortspeicher, Satzanfänge) – digital am Schreibfeld (26.11.2026) */
  phrasen?: Formulierungshilfe[]
}

export interface BlattDaten {
  id: string
  titel: string
  offen: boolean
  feedback: boolean
  runden: number
  genutzt: number
  html: string
  einstellungen: {
    feedback: boolean
    aufgabenFeedback: boolean
    aufgabenRunden: number
    stift: boolean
    /** Groß-/Kleinschreibung automatisch (27.10.2026); fehlt es: an */
    grossKlein?: boolean
    /** Aufgaben schrittweise freischalten (05.10.2026) */
    schrittweise?: boolean
    /** Merkkästen erst nach vollständiger Bearbeitung */
    merkAmEnde?: boolean
    /** Freigeschaltete Wörterbücher (27.11.2026) */
    woerterbuecher?: WoerterbuchId[]
  }
  /** Von der Lehrkraft freigeschaltete Aufgaben (zählen wie „teilweise") */
  freigeschaltet?: number[]
  /** Geöffnete Hilfekarten je Aufgabe (06.10.2026) */
  hilfen?: Record<string, number>
  antworten: Record<string, string>
  tinte: Record<string, string>
  aufgabenFeedback: Record<string, AufgabenFb[]>
  fassungen: { nr: number; zeit: string; bogen?: FeedbackBogen; fehler?: string; krise?: boolean }[]
  /** Lösungsblatt – nur nach dem ersten Einreichen (03.10.2026) */
  loesung?: string
  /** Escape Room (17.12.2026): Stand am Schloss – das Blatt enthält nur die Seiten bis zum aktuellen Rätsel */
  escape?: EscapeSicht
  /** Rollenspiel digital (18.12.2026): Gruppe, Rolle, gemeinsame Bögen – fremde Rollenkarten sind im Blatt verdeckt */
  rollenspiel?: RollenspielSicht
}

type AufgabenFb = {
  einschaetzung: string
  text: string
  zeit: number
  gelungen?: string
  fehlt?: string
  schritt?: string
  markierungen?: { zitat: string; art: 'lob' | 'fehler' | 'hinweis'; text: string }[]
  /** Beim Einreichen entstanden (08.10.2026): Nummer der Einreichung, automatisch geprüft, ✓/✗ je Feld */
  abgabe?: number
  /** Krisenhinweis (22.10.2026): fester Hilfetext statt Vorwurf */
  krise?: boolean
  auto?: AbgabeFeedback['auto']
  marken?: Record<string, FeldMarke>
  /** Eingetipptes Diktat (26.11.2026) – ohne Notenvorschlag; den rechnet nur die Lehrkraftansicht */
  diktat?: AbgabeFeedback['diktat']
}

/** Ansicht der Lehrkraft (App „Freigegebene Blätter"): zeigt z. B. den Notenvorschlag eines Diktats */
const LehrkraftSicht = createContext(false)

// Wie das ausfüllbare PDF, dazu die leeren Zellen von Ausfülltabellen

/** Felder, Seiten und Aufgaben im gezeichneten Blatt messen (Dokumentreihenfolge = Lesereihenfolge) */
/** Dunkel genug für eine Achse (Karoraster und Hilfslinien sind hell); rgb(…) oder #rrggbb */
function dunkel(farbe: string | null): boolean {
  if (!farbe) return false
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(farbe.trim())
  const m = hex ? hex.slice(1).map((x) => parseInt(x, 16)) : /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(farbe)?.slice(1).map(Number)
  if (!m) return false
  return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255 < 0.55
}

/** Linien und Beschriftungen einer Diagramm-Grafik (SVG als Bild eingebettet) in Seitenpixeln */
function ausDiagrammBild(img: HTMLImageElement, r: DOMRect): Andock[] {
  const roh = img.getAttribute('src') ?? ''
  const i = roh.indexOf(',')
  if (!roh.startsWith('data:image/svg+xml') || i < 0) return []
  let svg: Document
  try {
    svg = new DOMParser().parseFromString(decodeURIComponent(roh.slice(i + 1)), 'image/svg+xml')
  } catch {
    return []
  }
  const wurzel = svg.documentElement
  const vb = (wurzel.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
  const b = img.getBoundingClientRect()
  const vw = vb.length === 4 && vb[2] > 0 ? vb[2] : b.width
  const vh = vb.length === 4 && vb[3] > 0 ? vb[3] : b.height
  const ox = vb.length === 4 ? vb[0] : 0
  const oy = vb.length === 4 ? vb[1] : 0
  const kx = b.width / vw
  const ky = b.height / vh
  const pt = (x: number, y: number): { x: number; y: number } => ({ x: b.left - r.left + (x - ox) * kx, y: b.top - r.top + (y - oy) * ky })
  const aus: Andock[] = []
  // Zeitleiste: Skala der Achse (06.10.2026, render/diagramSvg.ts)
  wurzel.querySelectorAll('line[data-skala]').forEach((l) => {
    const a = pt(Number(l.getAttribute('x1')), Number(l.getAttribute('y1')))
    const e = pt(Number(l.getAttribute('x2')), Number(l.getAttribute('y2')))
    const s = skalaAus(l.getAttribute('data-skala'), a, e)
    if (s) aus.push(s)
  })
  wurzel.querySelectorAll('line').forEach((l) => {
    if (l.hasAttribute('data-skala')) return
    if (!dunkel(l.getAttribute('stroke') ?? l.closest('[stroke]')?.getAttribute('stroke') ?? null)) return
    const a = pt(Number(l.getAttribute('x1')), Number(l.getAttribute('y1')))
    const e = pt(Number(l.getAttribute('x2')), Number(l.getAttribute('y2')))
    const laenge = Math.hypot(e.x - a.x, e.y - a.y)
    if (laenge > 30) aus.push({ art: 'strecke', x1: a.x, y1: a.y, x2: e.x, y2: e.y })
    else if (laenge > 1) aus.push({ art: 'punkt', x: a.x, y: a.y }, { art: 'punkt', x: e.x, y: e.y })
  })
  wurzel.querySelectorAll('text').forEach((t) => {
    const x = Number(t.getAttribute('x'))
    const y = Number(t.getAttribute('y'))
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    const groesse = Number(t.getAttribute('font-size')) || 3
    const breite = (t.textContent ?? '').length * groesse * 0.55
    const anker = t.getAttribute('text-anchor')
    const mitte = anker === 'middle' ? x : anker === 'end' ? x - breite / 2 : x + breite / 2
    aus.push({ art: 'punkt', ...pt(mitte, y - groesse - 0.3) }, { art: 'punkt', ...pt(mitte, y + 0.8) })
  })
  return aus
}

/**
 * Andockstellen einer Seite für Verbindungslinien und Punkte (03.10.2026): Achsen (lange dunkle
 * SVG-Linien) als Strecken, ihre Markierungen (kurze Linien) und Beschriftungen als Punkte.
 */
function andockstellen(seite: Element, r: DOMRect): Andock[] {
  const aus: Andock[] = []
  seite.querySelectorAll('svg line').forEach((el) => {
    const l = el as SVGLineElement
    const m = l.getScreenCTM()
    if (m && l.hasAttribute('data-skala')) {
      const p1 = new DOMPoint(l.x1.baseVal.value, l.y1.baseVal.value).matrixTransform(m)
      const p2 = new DOMPoint(l.x2.baseVal.value, l.y2.baseVal.value).matrixTransform(m)
      const s = skalaAus(l.getAttribute('data-skala'), { x: p1.x - r.left, y: p1.y - r.top }, { x: p2.x - r.left, y: p2.y - r.top })
      if (s) aus.push(s)
      return
    }
    if (!m || !dunkel(getComputedStyle(l).stroke)) return
    const p1 = new DOMPoint(l.x1.baseVal.value, l.y1.baseVal.value).matrixTransform(m)
    const p2 = new DOMPoint(l.x2.baseVal.value, l.y2.baseVal.value).matrixTransform(m)
    const a = { x: p1.x - r.left, y: p1.y - r.top }
    const b = { x: p2.x - r.left, y: p2.y - r.top }
    const laenge = Math.hypot(b.x - a.x, b.y - a.y)
    if (laenge > 30) aus.push({ art: 'strecke', x1: a.x, y1: a.y, x2: b.x, y2: b.y })
    else if (laenge > 1) aus.push({ art: 'punkt', x: a.x, y: a.y }, { art: 'punkt', x: b.x, y: b.y })
  })
  seite.querySelectorAll<HTMLImageElement>('img.ws-diagram-img, img[src^="data:image/svg+xml"]').forEach((img) => aus.push(...ausDiagrammBild(img, r)))
  seite.querySelectorAll('svg text').forEach((el) => {
    const b = el.getBoundingClientRect()
    if (b.width < 2) return
    aus.push(
      { art: 'punkt', x: b.left + b.width / 2 - r.left, y: b.top - 1 - r.top },
      { art: 'punkt', x: b.left + b.width / 2 - r.left, y: b.bottom + 1 - r.top }
    )
  })
  // Skalen zuerst – sie dürfen der Obergrenze nicht zum Opfer fallen
  const alle = ohneFangNebenSkala(aus)
  return [...alle.filter((a) => a.art === 'skala'), ...alle.filter((a) => a.art !== 'skala')].slice(0, 800)
}

/** Skala einer Zeitleisten-Achse aus `data-skala` („Anfang|Ende|Einheit|mit Jahr") */
function skalaAus(roh: string | null, a: { x: number; y: number }, e: { x: number; y: number }): Andock | null {
  const [va, vb, einheit, jahr] = (roh ?? '').split('|')
  const wa = Number(va)
  const wb = Number(vb)
  if (!Number.isFinite(wa) || !Number.isFinite(wb) || wa === wb || !['year', 'month', 'day'].includes(einheit)) return null
  return { art: 'skala', x1: a.x, y1: a.y, x2: e.x, y2: e.y, a: wa, b: wb, einheit: einheit as 'year' | 'month' | 'day', mitJahr: jahr === '1' }
}

/**
 * Marken und Beschriftungen einer Zeitleiste fangen nicht mehr selbst (06.10.2026, Befund der Lehrkraft: bei eng
 * liegenden Marken wie 475 und 476 sprang die Linie) – auf der Achse rastet sie jahresgenau ein.
 */
function ohneFangNebenSkala(aus: Andock[]): Andock[] {
  const skalen = aus.filter((a): a is Extract<Andock, { art: 'skala' }> => a.art === 'skala')
  if (!skalen.length) return aus
  const nahe = (x: number, y: number): boolean =>
    skalen.some((s) => {
      const links = Math.min(s.x1, s.x2) - 8
      const rechts = Math.max(s.x1, s.x2) + 8
      const my = (s.y1 + s.y2) / 2
      return x >= links && x <= rechts && Math.abs(y - my) < 28
    })
  return aus.filter((a) => (a.art === 'punkt' ? !nahe(a.x, a.y) : a.art === 'strecke' ? !(nahe(a.x1, a.y1) && nahe(a.x2, a.y2)) : true))
}

/**
 * Messen ohne Zoom (28.10.2026, Befund der Lehrkraft am iPad: beim Zoomen lagen die Eingaben in alter Größe neben ihren
 * Linien). Safari gibt den Zoom der Zoomfläche an das Blatt im Rahmen weiter; Lagen im Rahmen kommen dann um den
 * Zoomfaktor verkleinert zurück. Wurde im gezoomten Zustand neu gemessen (wachsende Linien, nächstes Blatt mit gemerktem
 * Zoom), passten die Felder nicht mehr. Der Faktor ergibt sich aus der Breite der Wurzel (gemessen ÷ gelayoutet) und wird
 * für die Dauer der Messung aus getBoundingClientRect und getScreenCTM herausgerechnet.
 */
function ohneZoom<T>(doc: Document, messung: () => T): T {
  const wurzel = doc.documentElement
  const breite = wurzel.offsetWidth
  const k = breite > 0 ? wurzel.getBoundingClientRect().width / breite : 1
  const win = doc.defaultView as (Window & typeof globalThis) | null
  if (!win || !Number.isFinite(k) || k <= 0 || Math.abs(k - 1) < 0.01) return messung()
  const el = win.Element.prototype
  const svg = win.SVGGraphicsElement?.prototype
  const rechteck = el.getBoundingClientRect
  const ctm = svg?.getScreenCTM
  el.getBoundingClientRect = function (this: Element): DOMRect {
    const r = rechteck.call(this)
    return new win.DOMRect(r.x / k, r.y / k, r.width / k, r.height / k)
  }
  if (svg && ctm)
    svg.getScreenCTM = function (this: SVGGraphicsElement): DOMMatrix | null {
      const m = ctm.call(this)
      return m ? new win.DOMMatrix().scale(1 / k).multiply(m) : m
    }
  try {
    return messung()
  } finally {
    el.getBoundingClientRect = rechteck
    if (svg && ctm) svg.getScreenCTM = ctm
  }
}

/** Codefeld „Code dieses Rätsels" eines Escape Rooms im Blatt (18.12.2026: dort tippen die Lernenden den Code ein) */
interface SchlossLage {
  nr: number
  x: number
  y: number
  w: number
  h: number
  /** Zahl der Kästchen (Länge des Codes, mindestens 3) */
  stellen: number
}

function messen(doc: Document): {
  felder: Feld[]
  seiten: Seite[]
  aufgaben: AufgabeInfo[]
  bilder: BildLage[]
  materialien: MaterialLage[]
  schloesser: SchlossLage[]
} {
  const seiten: Seite[] = []
  const roh: Omit<Feld, 'id'>[] = []
  const aufgaben: AufgabeInfo[] = []
  let nr = 0
  const gesehen = new Set<Element>()
  const nummerVon = (task: Element | null, seite: number): number => {
    if (!task) return 0
    if (!gesehen.has(task)) {
      gesehen.add(task)
      if (!task.classList.contains('ws-continued')) {
        nr++
        const kopf = (task.querySelector('.ws-task-num') ?? task).getBoundingClientRect()
        const anweisung = (task.querySelector('.ws-task-instruction') as HTMLElement | null)?.innerText ?? ''
        // Zeichnen, Zuordnen an Bildern: Diagramm, Raster, Skizzenfläche, Bild oder Grafik in der Aufgabe
        const zeichnen = Boolean(
          [...task.querySelectorAll('.ws-diagram, .ws-grid, .ws-space, .ws-workspace, .ws-protokoll-skizze, .ws-muster-skizze, svg, img')].find(
            (x) => !x.closest('.ws-task-head, .ws-social, .ws-task-instruction')
          )
        )
        const freiwillig = task.hasAttribute('data-freiwillig')
        aufgaben.push({
          nr,
          anweisung: anweisung.trim(),
          x: kopf.left,
          y: kopf.top,
          seite,
          ...(zeichnen ? { zeichnen } : {}),
          ...(freiwillig ? { freiwillig } : {})
        })
      }
    }
    return nr
  }
  const index = new Map<Element, number>()
  doc.querySelectorAll(FELDER).forEach((el, i) => index.set(el, i))
  /*
   * Stelle im Lösungsschlüssel (08.10.2026, shared/blattPruefung.ts): Teilaufgabe aus der letzten Marke „a)" bzw. „3."
   * (Fragenreihe) vor dem Feld, darin Möglichkeit, Aussage, Lücke oder Zeile – in Lesereihenfolge gezählt.
   */
  let teil = -1
  const zaehler = new Map<string, number>()
  const zaehle = (n: number, art: string): number => {
    const k = `${n}|${teil}|${art}`
    const v = zaehler.get(k) ?? 0
    zaehler.set(k, v + 1)
    return v
  }
  const tfZeilen = new Map<Element, number>()
  const text = (el: Element | null | undefined): string => ((el as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim()
  doc.querySelectorAll('.ws-page').forEach((p, i) => {
    const r = p.getBoundingClientRect()
    seiten.push({ x: r.left, y: r.top, w: r.width, h: r.height, andocken: andockstellen(p, r) })
    // Aufgaben auch ohne Felder zählen (Nummern wie auf dem Blatt)
    const elemente = [...p.querySelectorAll('.ws-task, .ws-part-letter, .ws-mc-num, ' + FELDER)]
    for (const el of elemente) {
      if (el.classList.contains('ws-task')) {
        if (!gesehen.has(el) && !el.classList.contains('ws-continued')) teil = -1
        nummerVon(el, i)
        continue
      }
      // Gelöstes Beispiel, Kopf (Name/Datum) und Fuß: nichts auszufüllen
      if (el.closest('.ws-example, .ws-header, .ws-footer')) continue
      if (el.matches('.ws-part-letter, .ws-mc-num')) {
        const m = el.matches('.ws-part-letter') ? /^([a-z])\)/.exec(text(el)) : /^(\d{1,2})\./.exec(text(el))
        if (m) teil = el.matches('.ws-part-letter') ? m[1].charCodeAt(0) - 97 : Number(m[1]) - 1
        continue
      }
      const b = el.getBoundingClientRect()
      if (b.width < 6 || b.height < 4) continue
      const n = nummerVon(el.closest('.ws-task'), i)
      // Zuordnen und Ordnen: Buchstabe bzw. Nummer eintragen, nicht ankreuzen (08.10.2026)
      const zuordnen = el.matches('.ws-box') && Boolean(el.closest('.ws-match-box'))
      const ordnen = el.matches('.ws-box') && Boolean(el.closest('.ws-order-row'))
      const art: BlattFeldArt = el.matches('.ws-gap, [data-feld-luecke]')
        ? 'luecke'
        : zuordnen || ordnen
        ? 'text'
        : el.matches('.ws-check, .ws-tf-cell') || (el.matches('.ws-box') && b.width < 40 && b.height < 40)
        ? 'kreuz'
        : el.matches('.ws-space, .ws-workspace, .ws-cell-empty, [data-feld-flaeche]')
        ? 'flaeche'
        : el.matches('.ws-box')
        ? 'text'
        : 'zeilen'
      const zeile = el.closest('li, tr, .ws-mc-option, .ws-tf-row, p') as HTMLElement | null
      const li = el.getAttribute('data-li')
      let bezug: string | undefined
      let beschriftung = art === 'kreuz' && zeile ? zeile.innerText.trim() : ''
      const option = el.matches('.ws-check') ? el.closest('.ws-mc-option') : null
      const tfZelle = el.matches('.ws-check') ? el.closest('.ws-tf-cell') : null
      if (n > 0 && el.matches('.ws-gap') && el.closest('.ws-gaptext')) bezug = `${teil}.luecke.${zaehle(n, 'luecke')}`
      else if (n > 0 && zuordnen) {
        bezug = `${teil}.zuordnen.${zaehle(n, 'zuordnen')}`
        beschriftung = text(el.closest('tr')?.querySelector('.ws-match-left'))
      } else if (n > 0 && ordnen) {
        bezug = `${teil}.ordnen.${zaehle(n, 'ordnen')}`
        beschriftung = text(el.closest('.ws-order-row'))
      } else if (n > 0 && option) {
        const buchstabe = /^([a-z])\)/.exec(text(option.querySelector('.ws-mc-letter')))
        const k = buchstabe
          ? buchstabe[1].charCodeAt(0) - 97
          : [...(option.parentElement?.children ?? [])].filter((c) => c.matches('.ws-mc-option')).indexOf(option)
        bezug = `${teil}.mc.${k}`
        // Kästchen-Text für die KI (08.10.2026): Frage der Fragenreihe bzw. Teilaufgabe und die Möglichkeit wie auf dem Blatt
        const frage = text(option.closest('td')?.querySelector('.ws-mc-question'))
        beschriftung = [frage || (teil >= 0 ? `Teilaufgabe ${String.fromCharCode(97 + teil)}` : ''), text(option)].filter(Boolean).join(': ')
      } else if (n > 0 && tfZelle) {
        const tr = tfZelle.closest('tr')!
        let r = tfZeilen.get(tr)
        if (r === undefined) {
          r = zaehle(n, 'rf')
          tfZeilen.set(tr, r)
        }
        const sp = [...tr.querySelectorAll('.ws-tf-cell')].indexOf(tfZelle)
        bezug = `${teil}.rf.${r}.${sp}`
        const kopf = text(tr.closest('table')?.querySelectorAll('thead th')[sp + 1])
        beschriftung = `${text(tr.querySelector('td'))} → ${kopf || (sp === 0 ? 'richtig' : 'falsch')}`
      } else if (el.matches('.ws-cell-empty')) {
        // Ausfülltabelle (auch aus leeren Materialtabellen, generation/antworttabellen.ts): Zeilenvorgabe und Spaltenkopf
        const tr = el.closest('tr')
        const c = tr ? [...tr.children].indexOf(el) : -1
        const kopf = c >= 0 ? text(el.closest('table')?.querySelectorAll('thead th')[c]) : ''
        beschriftung = [text(tr?.querySelector('td:not(.ws-cell-empty)')), kopf].filter(Boolean).join(' – ')
        // Stelle im Schlüssel (18.12.2026): Zeile.Spalte der Tabelle – zählt nur, wo der Schlüssel Zellen kennt (Escape Room)
        const zelle = /^(\d{1,3})\.(\d{1,2})$/.exec(el.getAttribute('data-zelle') ?? '')
        if (n > 0 && zelle) bezug = `${teil}.zelle.${zelle[1]}.${zelle[2]}`
      }
      // Lücke mitten im Satz? Text davor im selben Absatz bzw. in derselben Zelle (18.11.2026, Befund der Lehrkraft:
      // der erste Buchstabe wurde auch mitten im Satz großgeschrieben)
      let satzMitte = false
      if (art === 'luecke') {
        const absatz = el.closest('p, li, td, th, .ws-gaptext, .ws-task-instruction') ?? el.parentElement
        if (absatz) {
          try {
            const r = doc.createRange()
            r.setStart(absatz, 0)
            r.setEndBefore(el)
            satzMitte = !amSatzanfang(r.toString().replace(/\s+/g, ' '))
          } catch {
            satzMitte = false
          }
        }
      }
      roh.push({
        ...(satzMitte ? { satzMitte } : {}),
        ...(li !== null ? { anker: Number(li) } : {}),
        el: index.get(el),
        nr: n,
        art,
        seite: i,
        x: b.left,
        y: b.top,
        w: b.width,
        h: b.height,
        ...(beschriftung ? { text: beschriftung.slice(0, 160) } : {}),
        ...(bezug ? { bezug } : {}),
        // Richtig/Falsch: das Kästchen in der Zelle ist das Feld – die Zelle darum nicht noch einmal
        ...(el.matches('.ws-tf-cell') && el.querySelector('.ws-check:not(.ws-check-demo)') ? { doppelt: true } : {})
      })
    }
  })
  // Untereinanderliegende Linien derselben Aufgabe zu einem mehrzeiligen Feld zusammenfassen
  const felder: Feld[] = []
  for (const f of roh) {
    const vorher = felder[felder.length - 1]
    if (
      vorher &&
      f.art === 'zeilen' &&
      vorher.art === 'zeilen' &&
      vorher.nr === f.nr &&
      vorher.seite === f.seite &&
      Math.abs(vorher.x - f.x) < 3 &&
      Math.abs(vorher.w - f.w) < 3
    ) {
      // Oberkante der bisher letzten Linie und ihr Abstand zur neuen
      const n = vorher.zeilen ?? 1
      const abstand = n > 1 ? vorher.abstand! : f.y - vorher.y
      const letzteOben = vorher.y + (n - 1) * abstand
      const luecke = f.y - letzteOben
      if (abstand > 4 && luecke > abstand * 0.6 && luecke < abstand * 1.6) {
        vorher.zeilen = n + 1
        vorher.abstand = abstand
        vorher.h = f.y + f.h - vorher.y
        if (f.anker !== undefined) vorher.anker = f.anker
        continue
      }
    }
    felder.push({ ...f, id: '', ...(f.art === 'zeilen' ? { zeilen: 1, abstand: f.h } : {}) })
  }
  felder.forEach((f, i) => (f.id = `f${i}`))
  // Doppelte erst nach dem Nummerieren entfernen – die Nummern gespeicherter Antworten bleiben gleich
  const ohneDoppelte = felder.filter((f) => !f.doppelt)
  // Hilfekarten je Aufgabe (06.10.2026): am ?-Symbol statt auf der Schlussseite
  const hilfen = hilfekartenAus(doc)
  for (const a of aufgaben) {
    const h = hilfen.get(a.nr)
    if (h) a.hilfe = h
  }
  // Formulierungshilfen je Aufgabe, dazu die Kästen fürs ganze Blatt (26.11.2026)
  const phrasen = formulierungshilfenAus(doc)
  for (const a of aufgaben) {
    const liste = [...(phrasen.jeAufgabe.get(a.nr) ?? []), ...phrasen.allgemein]
    if (liste.length) a.phrasen = liste
  }
  // Bilder zum Vergrößern und Markieren (25.10.2026, shared/blattBilder.ts – dieselbe Auswahl wie am Server)
  const bilder: BildLage[] = blattBilder(doc).map((b, i) => {
    const r = b.el.getBoundingClientRect()
    return {
      id: `b${i}`,
      seite: b.seite,
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
      src: b.el.currentSrc || b.el.src,
      natW: b.el.naturalWidth,
      natH: b.el.naturalHeight
    }
  })
  // Materialien mit Nummer (02.12.2026): Was in einer Zeichenfläche „M3" eingezeichnet wird, gehört zu der Aufgabe, die
  // auf M3 verweist – auch wenn die Fläche auf der nächsten Seite oder über der Aufgabe steht (aufgabePruefen)
  const materialien: MaterialLage[] = []
  doc.querySelectorAll('.ws-page').forEach((p, i) =>
    p.querySelectorAll('.ws-material-no').forEach((el) => {
      const nr = text(el)
      const block = el.closest('.ws-block') ?? el.parentElement
      if (!/^M\d+$/.test(nr) || !block) return
      const r = block.getBoundingClientRect()
      materialien.push({ nr, seite: i, y: r.top, h: r.height })
    })
  )
  const schloesser: SchlossLage[] = []
  doc.querySelectorAll<HTMLElement>('[data-escape-schloss]').forEach((el) => {
    const nr = Number(el.getAttribute('data-escape-schloss'))
    const kaesten = el.querySelector('.ws-escape-kaestchen')
    if (!nr || !kaesten) return
    const r = kaesten.getBoundingClientRect()
    schloesser.push({ nr, x: r.left, y: r.top, w: r.width, h: r.height, stellen: kaesten.querySelectorAll('.ws-escape-kasten').length })
  })
  return { felder: ohneDoppelte, seiten, aufgaben, bilder, materialien, schloesser }
}

/**
 * Eingabe im Feld „Code dieses Rätsels" (18.12.2026, Befund der Lehrkraft: dort ließ sich nichts eintippen – der Code
 * ging nur über die Schlossleiste über dem Blatt). Liegt über den Kästchen des aktuellen Rätsels; Enter oder „Öffnen"
 * prüft wie die Schlossleiste (gleicher Code, gleiche Bremse, Gruppen-Bestätigung).
 */
function EscapeCodeFeld(p: {
  lage: SchlossLage
  code: string
  setCode: (c: string) => void
  pruefen: () => void
  meldung: { farbe: string; text: string } | null
  gesperrt: boolean
}): React.JSX.Element {
  const { lage } = p
  // Deckt die gedruckten Kästchen ganz ab (22.12.2026, Befund der Lehrkraft „Kästen übereinander": die Ränder der Kästchen
  // schauten über dem Feld heraus, „Öffnen" ragte rechts aus dem Rahmen) – Feld etwas größer als die Kästchen,
  // Knopf links daneben im Rahmen
  const rand = 4
  const hoehe = Math.max(30, lage.h) + 2 * rand
  return (
    <div
      style={{ position: 'absolute', left: lage.x - rand, top: lage.y + lage.h / 2 - hoehe / 2, zIndex: 6, pointerEvents: 'auto' }}
      data-escape-codefeld={lage.nr}
    >
      <div style={{ position: 'relative' }}>
        <input
          value={p.code}
          onChange={(e) => p.setCode(e.currentTarget.value.toUpperCase().replace(/\s+/g, '').slice(0, 12))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && p.code.trim()) p.pruefen()
          }}
          aria-label="Code dieses Rätsels"
          placeholder={'·'.repeat(Math.max(3, lage.stellen))}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          style={{
            width: Math.max(lage.w + 2 * rand, 90),
            height: hoehe,
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: 6,
            textAlign: 'center',
            border: '2px solid #1f2937',
            borderRadius: 6,
            background: '#fff',
            // Eigene Schriftfarbe: im dunklen Thema erbt das Feld sonst Weiß – Weiß auf Weiß
            color: '#111827',
            caretColor: '#111827',
            padding: '0 6px',
            boxSizing: 'border-box'
          }}
          data-escape-codeeingabe
        />
        <Button
          size="compact-sm"
          disabled={!p.code.trim() || p.gesperrt}
          onClick={p.pruefen}
          style={{ position: 'absolute', right: 'calc(100% + 6px)', top: '50%', transform: 'translateY(-50%)' }}
          data-escape-codefeld-oeffnen
        >
          Öffnen
        </Button>
      </div>
      {p.meldung && (
        <Text
          size="xs"
          c={p.meldung.farbe}
          mt={2}
          style={{ background: '#fff', maxWidth: 360, position: 'absolute', right: 0, whiteSpace: 'normal', width: 'max-content' }}
          data-escape-codefeld-meldung
        >
          {p.meldung.text}
        </Text>
      )}
    </div>
  )
}

export default function BlattAusfuellen({ id }: { id: string }): React.JSX.Element {
  const [d, setD] = useState<BlattDaten | null | undefined>(undefined)
  const [fehler, setFehler] = useState('')
  // Escape Room (17.12.2026): nach dem richtigen Code neu laden – das Blatt bekommt die Seiten des nächsten Rätsels
  const [fassung, setFassung] = useState(0)
  useEffect(() => {
    void holen<BlattDaten>(`/s/api/blatt?id=${encodeURIComponent(id)}`).then(setD, (e: unknown) => {
      setFehler(e instanceof Error ? e.message : String(e))
      setD(null)
    })
  }, [id, fassung])
  if (d === undefined)
    return (
      <Center py="xl">
        <Loader />
      </Center>
    )
  if (!d) return <Alert color="orange">{fehler || 'Dieses Arbeitsblatt gibt es nicht.'}</Alert>
  return (
    <Ausfuellen
      key={`${d.escape?.stufe ?? 0}|${d.rollenspiel?.meine ?? '-'}|${d.rollenspiel?.ausgangFrei ? 1 : 0}`}
      d={d}
      neuLaden={() => setFassung((f) => f + 1)}
    />
  )
}

/**
 * Das Blatt ausfüllen bzw. ansehen. Mit `lehrkraft` (App „Freigegebene Blätter", 03.10.2026): nur
 * ansehen, Rückweg in die App, PDF über den Lehrkraft-Weg des Servers.
 */
/**
 * Probe-Feedback (18.11.2026, Wunsch der Lehrkraft): In der Schüleransicht des Arbeitsblatt-Editors gibt es kein
 * freigegebenes Blatt und keinen Server – das Feedback zu einer Aufgabe entsteht dann über diese Funktion (KI der
 * Lehrkraft, nichts wird gespeichert). Ohne sie gilt wie bisher der Weg über den Server.
 */
export type ProbeFeedback = (x: {
  nr: number
  antworten: Record<string, string>
  felder: { id: string; nr: number; art: string; seite: number; text?: string; bezug?: string }[]
  material: string
  /** Kästchen, Linien, Lineal und Zirkel im Bereich der Aufgabe (02.12.2026) */
  objekte?: BlattObjekt[]
}) => Promise<{ einschaetzung: string; text: string; krise?: boolean }>

export function Ausfuellen(p: { d: BlattDaten; lehrkraft?: { zurueck: () => void }; probe?: ProbeFeedback; neuLaden?: () => void }): React.JSX.Element {
  return (
    <LehrkraftSicht.Provider value={Boolean(p.lehrkraft)}>
      <AusfuellenInnen {...p} />
    </LehrkraftSicht.Provider>
  )
}

function AusfuellenInnen({
  d,
  lehrkraft,
  probe,
  neuLaden
}: {
  d: BlattDaten
  lehrkraft?: { zurueck: () => void }
  probe?: ProbeFeedback
  neuLaden?: () => void
}): React.JSX.Element {
  const [antworten, setAntworten] = useState<Record<string, string>>(d.antworten)
  // Im Fachordner geöffnet (09.10.2026): dessen „Zurück" blättert zurück – kein eigener Rückweg
  const ordnerBlatt = useBlaettern()
  const imOrdner = Boolean(ordnerBlatt)
  // Zwei-Finger-Zoom und Zoom-Knöpfe am Handy/iPad (25.10.2026, Wunsch der Lehrkraft) – shared/touch/zoom.tsx
  const [tinte, setTinte] = useState<Record<string, string>>(d.tinte)
  const [gemessen, setGemessen] = useState<{
    felder: Feld[]
    seiten: Seite[]
    aufgaben: AufgabeInfo[]
    bilder: BildLage[]
    materialien?: MaterialLage[]
    schloesser?: SchlossLage[]
    hoehe: number
  } | null>(null)
  // Escape Room: Code im Feld „Code dieses Rätsels" – derselbe Code und dieselbe Prüfung wie in der Schlossleiste
  const [escapeCode, setEscapeCode] = useState('')
  const escapePruefen = useRef<(() => void) | null>(null)
  const [escapeMeldung, setEscapeMeldung] = useState<{ farbe: string; text: string } | null>(null)
  // Bild bildschirmfüllend mit Werkzeugen (25.10.2026): Nummer des geöffneten Bilds
  const [bildOffen, setBildOffen] = useState<number | null>(null)
  const [breite, setBreite] = useState(BREITE)
  const [ansicht, setAnsicht] = useState<'blatt' | 'liste'>(() => (window.innerWidth < 640 ? 'liste' : 'blatt'))
  const [werkzeug, setWerkzeug] = useState<Werkzeug>('tastatur')
  /*
   * Stift-Automatik (26.10.2026, Wunsch der Lehrkraft; stiftAutomatik.ts): Ein Stift schaltet von selbst auf den Stift
   * bzw. Radierer und beginnt den Strich schon beim Aufsetzen. Nur aus der Tastatur-Stellung; wer die Tastatur nach einem
   * Stift wieder gewählt hat, wird vom Schweben nicht mehr umgeschaltet.
   */
  const werkzeugRef = useRef(werkzeug)
  werkzeugRef.current = werkzeug
  const manuellTastatur = useRef(false)
  const werkzeugWaehlen = useCallback((w: Werkzeug): void => {
    manuellTastatur.current = w === 'tastatur'
    setWerkzeug(w)
  }, [])
  const tintenApis = useRef<Record<number, TintenApi>>({})
  const tinteAnmelden = useCallback((seite: number, api: TintenApi | null): void => {
    if (api) tintenApis.current[seite] = api
    else delete tintenApis.current[seite]
  }, [])
  // Werkzeug „Formen“ (05.10.2026): zuletzt gewählte Form
  const [form, setForm] = useState<FormArt>('dreieck')
  const [stiftFarbe, setStiftFarbe] = useState(STIFT_FARBEN[0])
  const [markerFarbe, setMarkerFarbe] = useState(MARKER_FARBEN[0])
  // Vorgaben je Werkzeug (Rechtsklick aufs Werkzeug, 06.10.2026)
  const [vorgaben, setVorgaben] = useState<Vorgaben>({})
  const setVorgabe = (art: VorgabeArt, patch: Partial<Stil>): void =>
    setVorgaben((v) => {
      const neu = { ...v[art], ...patch } as Stil & Record<string, unknown>
      for (const k of Object.keys(patch)) if (neu[k] === undefined) delete neu[k]
      return { ...v, [art]: neu }
    })
  const [fassungen, setFassungen] = useState(d.fassungen)
  const [genutzt, setGenutzt] = useState(d.genutzt)
  const [aufgabenFb, setAufgabenFb] = useState(d.aufgabenFeedback)
  // Geöffnete Hilfekarten je Aufgabe (06.10.2026); offene Hilfefenster (27.11.2026: verschiebbar in der Seite, mehrere zugleich)
  const [hilfen, setHilfen] = useState<Record<string, number>>(d.hilfen ?? {})
  const [hilfeOffen, setHilfeOffen] = useState<{ h: Hilfekarten; start?: { x: number; y: number } }[]>([])
  const hilfeGezeigt = useCallback(
    (nr: number, karten: number): void => {
      setHilfen((h) => ({ ...h, [String(nr)]: Math.max(h[String(nr)] ?? 0, karten) }))
      // Die Lehrkraft-Ansicht zählt nicht mit
      if (!lehrkraft) void senden('/s/api/blatt/hilfe', { id: d.id, nr, karten }).catch(() => undefined)
    },
    [d.id, lehrkraft]
  )
  const hilfeOeffnen = (a: AufgabeInfo, start?: { x: number; y: number }): void => {
    const h = a.hilfe
    if (!h) return
    // Ein zweiter Druck auf dasselbe ? schließt sein Fenster wieder
    setHilfeOffen((l) => (l.some((x) => x.h.nr === h.nr) ? l.filter((x) => x.h.nr !== h.nr) : [...l, { h, start }]))
  }
  const [laeuft, setLaeuft] = useState<string | null>(null)
  const [meldung, setMeldung] = useState('')
  // Lösung je Aufgabe (26.10.2026, Entscheidung der Lehrkraft): aus dem Lösungsblatt der Freigabe, aufklappbar an jeder Aufgabe
  const loesungen = useMemo(() => (d.loesung ? loesungenJeAufgabe(d.loesung) : undefined), [d.loesung])
  // Vorschau „vollständig bearbeitet" (25.10.2026): die Lösungen gleich aufgeklappt
  const loesungenAuf = d.antworten?._vorschau === 'vollstaendig'
  const rahmen = useRef<HTMLDivElement>(null)
  // Breite AUSSERHALB der Zoomfläche messen (25.10.2026): innerhalb von CSS-`zoom` schrumpft die gemessene Breite mit dem
  // Zoom, das Blatt passte sich neu ein und blieb optisch gleich groß
  const messRahmen = useRef<HTMLDivElement>(null)
  const iframe = useRef<HTMLIFrameElement>(null)
  const stand = useRef({ antworten, tinte, tinteGeaendert: false })
  stand.current.antworten = antworten
  stand.current.tinte = tinte
  /*
   * Einreichen und Weiterarbeiten getrennt (26.10.2026, Wunsch der Lehrkraft): `offen` = das Blatt kann noch eingereicht
   * werden (Runden übrig); `schreibbar` = die Lernenden dürfen eintragen, solange die Lehrkraft das Blatt nicht
   * abgeschlossen hat – auch nach der letzten Einreichung (Überarbeiten nach dem Feedback, Hefteintrag vervollständigen).
   * Gespeichert wird weiter; was die Lehrkraft sieht, ist der aktuelle Stand.
   */
  const offen = d.offen && genutzt < d.runden
  const schreibbar = d.offen

  // Kästchen, Linien, Punkte (blattWerkzeuge.tsx) und zusätzliche Schreiblinien (blattDigital.ts) stehen bei den Antworten
  const objekte = useMemo(() => objekteAus(antworten[OBJEKTE_SCHLUESSEL] ?? '[]'), [antworten])
  /*
   * Rückgängig und Wiederherstellen (02.12.2026, Wunsch der Lehrkraft): ganz links in der Leiste, Strg+Z bzw. Strg+Y.
   * Erfasst alles, was auf das Blatt gezeichnet wird – Stift, Textmarker, Radierer, Kästchen, Linien, Formen, Punkte,
   * Lineal, Zirkel (Getipptes in den Feldern hat das Rückgängig des Browsers). Ein Zug (Verschieben, Ziehen, Tippen in
   * ein Kästchen) ist EIN Schritt: gemerkt wird der Stand vor der ersten Änderung eines Zugs. Jedes Aufsetzen (Maus,
   * Finger, Stift) beginnt einen neuen Zug – auch schnell nacheinander Gezeichnetes bleibt einzeln zurücknehmbar;
   * Tippen in ein Kästchen zählt bis zu einer Pause von 0,6 s als ein Schritt.
   * Wiederherstellen nimmt das Rückgängigmachen zurück, bis wieder etwas Neues gezeichnet wird.
   */
  type VerlaufStand = { objekte: string; tinte: Record<string, string> }
  const zurueck = useRef<VerlaufStand[]>([])
  const vor = useRef<VerlaufStand[]>([])
  const letzteAenderung = useRef(0)
  const [, setVerlaufNr] = useState(0)
  const jetztStand = (): VerlaufStand => ({ objekte: stand.current.antworten[OBJEKTE_SCHLUESSEL] ?? '[]', tinte: stand.current.tinte })
  const merke = (): void => {
    const t = Date.now()
    if (t - letzteAenderung.current > 600) {
      zurueck.current = [...zurueck.current.slice(-59), jetztStand()]
      vor.current = []
      setVerlaufNr((n) => n + 1)
    }
    letzteAenderung.current = t
  }
  const verlaufAnwenden = (s: VerlaufStand): void => {
    setze(OBJEKTE_SCHLUESSEL, s.objekte)
    stand.current.tinteGeaendert = true
    setTinte(s.tinte)
    letzteAenderung.current = 0
    setVerlaufNr((n) => n + 1)
  }
  const rueckgaengig = (): void => {
    const s = zurueck.current.pop()
    if (!s) return ansagen('Nichts mehr rückgängig zu machen')
    vor.current.push(jetztStand())
    verlaufAnwenden(s)
    ansagen('rückgängig')
  }
  const wiederherstellen = (): void => {
    const s = vor.current.pop()
    if (!s) return ansagen('Nichts wiederherzustellen')
    zurueck.current.push(jetztStand())
    verlaufAnwenden(s)
    ansagen('wiederhergestellt')
  }
  const verlaufRef = useRef({ rueckgaengig, wiederherstellen })
  verlaufRef.current = { rueckgaengig, wiederherstellen }
  // Jedes Aufsetzen beginnt einen neuen Schritt
  useEffect(() => {
    const neuerZug = (): void => {
      letzteAenderung.current = 0
    }
    window.addEventListener('pointerdown', neuerZug, true)
    return () => window.removeEventListener('pointerdown', neuerZug, true)
  }, [])
  // Strg+Z / Strg+Y (Strg+Umschalt+Z) – nicht in Eingabefeldern, dort gilt das Rückgängig des Browsers
  useEffect(() => {
    if (!schreibbar) return
    const taste = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return
      const ziel = e.target as HTMLElement | null
      if (ziel && typeof ziel.closest === 'function' && ziel.closest('input, textarea, select, [contenteditable="true"]')) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault()
        verlaufRef.current.rueckgaengig()
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault()
        verlaufRef.current.wiederherstellen()
      }
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [schreibbar])
  const setObjekte = (neu: BlattObjekt[]): void => {
    const json = JSON.stringify(neu)
    // Unverändert neu gesetzt (Messen, Nachziehen): kein Schritt – sonst verschmölze alles zu einem
    if (json === (stand.current.antworten[OBJEKTE_SCHLUESSEL] ?? '[]')) return
    merke()
    setze(OBJEKTE_SCHLUESSEL, json)
  }
  /** Stift-Ebene einer Seite, des Notizrands oder eines Bilds geändert */
  const tinteAendern = (k: string, url: string): void => {
    merke()
    stand.current.tinteGeaendert = true
    setTinte((t) => ({ ...t, [k]: url }))
  }
  // Lineal und Zirkel (02.12.2026): Radius des Zirkels in cm, für alle Seiten
  const [zirkelCm, setZirkelCm] = useState(3)
  const zusatz = useRef<Record<string, number>>(
    (() => {
      try {
        return JSON.parse(d.antworten.linien ?? '{}') as Record<string, number>
      } catch {
        return {}
      }
    })()
  )

  // Breite des Geräts → Maßstab
  useEffect(() => {
    const el = ansicht === 'blatt' ? messRahmen.current ?? rahmen.current : rahmen.current
    if (!el) return
    const ro = new ResizeObserver(() => setBreite(el.clientWidth))
    ro.observe(el)
    setBreite(el.clientWidth)
    return () => ro.disconnect()
  }, [ansicht])
  /*
   * Randkommentare (03.10.2026): aus dem letzten Bogen und dem jeweils letzten Feedback je Aufgabe,
   * fortlaufend nummeriert. Auf breiten Bildschirmen in einer Spalte neben dem Blatt.
   */
  const letzteFassung = [...fassungen].reverse().find((f) => f.bogen)
  const anmerkungen = useMemo((): Anmerkung[] => {
    /*
     * Markierungen aus dem Feedback zu einer Aufgabe gehören nur zu ihr (Befund 03.10.2026: ein Kommentar
     * zur Zeitleiste erschien an derselben Wendung in Aufgabe 4, für die noch kein Feedback angefordert war)
     */
    const roh: (Omit<Anmerkung, 'nr'> & { zeichen?: unknown })[] = [
      ...(letzteFassung?.bogen?.rand ?? []),
      ...Object.entries(aufgabenFb).flatMap(([nr, l]) => (l.at(-1)?.markierungen ?? []).map((m) => ({ ...m, aufgabe: Number(nr) })))
    ]
    return roh.map((a, i) => {
      const zeichen = 'zeichen' in a ? String(a.zeichen ?? '') : ''
      const verbesserung = 'verbesserung' in a && a.verbesserung ? String(a.verbesserung) : ''
      return {
        nr: i + 1,
        zitat: a.zitat,
        art: a.art,
        text: a.text,
        ...(zeichen ? { zeichen } : {}),
        ...(verbesserung ? { verbesserung } : {}),
        ...(a.aufgabe ? { aufgabe: a.aufgabe } : {})
      }
    })
  }, [letzteFassung, aufgabenFb])
  // Randkommentare stehen im Korrekturrand der Seite (blattDigital.ts) – keine Spalte daneben
  const spalte = false
  const SPALTE = 0
  // Eine echte Querseite (Klassenattribut) – nicht die CSS-Regel, die in jedem Blatt steht
  const dokBreite = /class="ws-page ws-page-quer"/.test(d.html) ? QUER_BREITE : BREITE
  // Bildnachweise der Schlussseite (23.10.2026, Bildnachweise) – für den kleinen Link am Fuß
  const blattNachweise = useMemo(() => blattBildNachweise(d.html), [d.html])
  /*
   * Notizrand (03.11.2026, abgestimmt): Streifen rechts neben jeder Seite, ein/aus je Person und Blatt; das Blatt bleibt
   * unverändert, die Fläche passt sich nur etwas kleiner ein. Notizen ausgeblendet → Fähnchen (BlattNotizrand.tsx).
   */
  const notizrandAn = antworten[NOTIZRAND_SCHLUESSEL] === '1'
  const RAND_ABSTAND = 12
  const randExtra = notizrandAn ? RAND_BREITE + RAND_ABSTAND : 0
  const randNotizenDa = objekte.some(istRandObjekt) || Object.keys(tinte).some((k) => k.startsWith('rand:'))
  const massstab = Math.min(1.25, breite / (dokBreite + randExtra))
  /*
   * Zoom (03.11.2026, Befund der Lehrkraft auf allen Wegen – iPad zwei Finger und Knöpfe, iPad-App, PC: „zoomt nicht",
   * „Markierungen, Texte und Zeichnungen verschoben"): vorher CSS-`zoom` um das Blatt (nur mit Touch), im Rahmen auf
   * WebKit noch einmal nachgezogen – Blatt und Stift-Ebene konnten so auseinanderlaufen. Jetzt EIN Maßstab für beides:
   * `eff` = Einpassen × Zoom, dieselbe `scale()` für Rahmen und Ebene. Knöpfe in der Werkzeugleiste (sie verdeckten
   * „Einreichen"), Strg + Rad/Plus/Minus am PC, zwei Finger mit Vorschau per transform, übernommen beim Loslassen.
   */
  const zoomFlaeche = useRef<HTMLDivElement>(null)
  const zoomInhalt = useRef<HTMLDivElement>(null)
  const [zoomZustand, setZoomZustand] = useState<BlattZoom>({ einpassen: true, z: 1, doppelseite: false })
  const { zoom, knoepfe: zoomKnoepfe } = useBlattAnsicht({
    flaeche: zoomFlaeche,
    inhalt: zoomInhalt,
    breitePx: 1,
    minEinpassen: 1,
    obergrenze: 1,
    lokal: [zoomZustand, (teil) => setZoomZustand((z) => ({ ...z, ...teil }))],
    aktiv: ansicht === 'blatt',
    vorschau: true
  })
  // Nach der Geste: Vorschau weg, der neue Maßstab gilt
  useLayoutEffect(() => {
    if (zoomInhalt.current) zoomInhalt.current.style.transform = ''
  }, [zoom])
  const eff = massstab * zoom
  // Obere Sichtkante in Blattkoordinaten – für die mitlaufenden Knöpfe (? und Formulierungshilfen, 27.11.2026)
  const sicht = useSichtStore(zoomInhalt, eff)
  // Wörterbuch (27.11.2026): Buch-Knopf in der Werkzeugleiste, nur wenn die Lehrkraft eines freigeschaltet hat
  const [woerterbuchAuf, setWoerterbuchAuf] = useState(false)
  const woerterbuecher = d.einstellungen.woerterbuecher ?? []
  const woerterbuchKnopf =
    woerterbuecher.length && !lehrkraft ? <WoerterbuchKnopf offen={woerterbuchAuf} umschalten={() => setWoerterbuchAuf((x) => !x)} /> : null
  const notizrandSchalter = (
    <Tooltip label={notizrandAn ? 'Notizrand ausblenden' : 'Notizrand neben dem Blatt einblenden'}>
      <ActionIcon
        variant={notizrandAn ? 'light' : 'subtle'}
        radius="xl"
        size="lg"
        aria-label="Notizrand"
        aria-pressed={notizrandAn}
        onClick={() => setze(NOTIZRAND_SCHLUESSEL, notizrandAn ? '' : '1')}
        data-notizrand-schalter
      >
        <IconLayoutSidebarRight size={20} />
      </ActionIcon>
    </Tooltip>
  )

  const messe = useCallback((): void => {
    const doc = iframe.current?.contentDocument
    if (!doc) return
    const hoehe = doc.documentElement.scrollHeight
    if (iframe.current) iframe.current.style.height = `${hoehe}px`
    setGemessen({ ...ohneZoom(doc, () => messen(doc)), hoehe })
  }, [])
  const geladen = useCallback(() => {
    const doc = iframe.current?.contentDocument
    if (!doc) return
    // Digitale Fassung: Seiten wachsen mit, Fortsetzungen hängen an der Aufgabe (blattDigital.ts)
    digitalisieren(doc)
    zusatzLinien(doc, zusatz.current)
    // Schriften und Bilder abwarten, dann messen
    void (doc.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(messe, 150))
  }, [messe])
  /** Ein Schreibbereich braucht mehr Linien: anhängen (auch auf dem Server), neu messen */
  const wachsen = useCallback(
    (anker: number, mehr: number): void => {
      const doc = iframe.current?.contentDocument
      if (!doc || mehr <= 0) return
      const k = String(anker)
      const alt = zusatz.current[k] ?? 0
      const neu = Math.min(60, alt + mehr)
      /*
       * Obergrenze erreicht (27.10.2026, Befund der Lehrkraft: „Blatt ansehen“ hing nach kurzer Zeit mit React-Fehler #185):
       * Die Linienautomatik läuft nach jedem Rendern; wuchs der Bereich nicht mehr, setzte sie trotzdem Antworten und Maße
       * neu und löste damit das nächste Rendern aus – eine Endlosschleife. Ohne Änderung passiert jetzt nichts mehr.
       */
      if (neu === alt) return
      zusatz.current = { ...zusatz.current, e: 1, [k]: neu }
      zusatzLinien(doc, zusatz.current)
      setAntworten((a) => ({ ...a, linien: JSON.stringify(zusatz.current) }))
      messe()
    },
    [messe]
  )

  // Zwischenstände sichern (2 s nach der letzten Änderung)
  const sichern = useCallback(async (): Promise<void> => {
    const s = stand.current
    await senden('/s/api/blatt/speichern', { id: d.id, antworten: s.antworten, ...(s.tinteGeaendert ? { tinte: s.tinte } : {}) }).catch(() => undefined)
    s.tinteGeaendert = false
  }, [d.id])
  useEffect(() => {
    if (!schreibbar) return
    const t = setTimeout(() => void sichern(), 2000)
    return () => clearTimeout(t)
  }, [antworten, tinte, schreibbar, sichern])

  /*
   * Plausibilität (05.10.2026, shared/blattAuswertung.ts): je Feld getippte und auf einmal eingefügte
   * Zeichen und die aktive Zeit – nur Zählwerte, kein Text. Dazu die Zuordnung Feld → Aufgabe. Beides
   * geht mit den Antworten zum Server; die Lehrkraft sieht daraus Hinweise, kein Urteil.
   */
  const zuletzt = useRef<Record<string, number>>({})
  const setze = (f: string, w: string): void =>
    setAntworten((a) => {
      if (!/^f\d+$/.test(f) || lehrkraft) return { ...a, [f]: w }
      const jetzt = Date.now()
      const seit = zuletzt.current[f] ? jetzt - zuletzt.current[f] : 0
      zuletzt.current[f] = jetzt
      const eingaben = eingabenAus(a[PLAUS_SCHLUESSEL])
      eingaben[f] = eingabeVerbuchen(eingaben[f], a[f] ?? '', w, seit)
      return { ...a, [f]: w, [PLAUS_SCHLUESSEL]: JSON.stringify(eingaben) }
    })
  // Zuordnung Feld → Aufgabe, sobald gemessen
  useEffect(() => {
    if (!gemessen || lehrkraft) return
    const zuordnung = JSON.stringify(Object.fromEntries(gemessen.felder.filter((f) => f.nr > 0).map((f) => [f.id, f.nr])))
    setAntworten((a) => (a[ZUORDNUNG_SCHLUESSEL] === zuordnung ? a : { ...a, [ZUORDNUNG_SCHLUESSEL]: zuordnung }))
  }, [gemessen, lehrkraft])
  // Mit Kästchen-Text und Stelle im Lösungsschlüssel (08.10.2026) – für die KI und die automatische Prüfung
  // Escape Room live in Gruppen (Etappe 6): Teile anderer Personen nur ansehen, ihr Wert kommt vom Server
  const [live, setLive] = useState<EscapeLiveSicht | null>(null)
  // Rollenspiel digital (18.12.2026): Felder der gemeinsamen Bögen, die andere der Gruppe beschreiben
  const [rsWerte, setRsWerte] = useState<Record<string, { wert: string; name: string }> | null>(() => d.rollenspiel?.gruppe?.werte ?? null)
  const fremd = useMemo(() => {
    if ((!live || live.ich < 0) && !rsWerte) return undefined
    const aus: Record<string, { wert: string; name: string }> = { ...(rsWerte ?? {}) }
    if (live && live.ich >= 0)
      for (const f of gemessen?.felder ?? []) {
        const b = live.besitz[String(f.nr)]
        if (b === undefined || b === live.ich) continue
        aus[f.id] = { wert: live.werte[f.id]?.wert ?? '', name: live.mitglieder[b]?.name ?? 'jemand anderes' }
      }
    return aus
  }, [live, gemessen, rsWerte])
  // Nach dem Öffnen (Blatt neu geladen): zum neuen Rätsel rollen – einmal, sobald die Seiten stehen
  const gerollt = useRef(false)
  useEffect(() => {
    const stufe = d.escape?.stufe ?? 0
    if (gerollt.current || !gemessen || stufe < 2 || d.escape?.fertig) return
    // Das Blatt steht im iframe (22.12.2026, Browsertest server-escape): dort suchen – im äußeren Dokument gab es das Ziel nie.
    // scrollIntoView rollt auch die umgebende Seite (gleicher Ursprung), bei jedem Zoom.
    const sel = `[data-escape-nr="${stufe}"]`
    const ziel = iframe.current?.contentDocument?.querySelector<HTMLElement>(sel) ?? document.querySelector<HTMLElement>(sel)
    if (!ziel) return
    gerollt.current = true
    window.setTimeout(() => ziel.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
  }, [gemessen, d.escape])
  // Verteiltes Wissen in der Gruppe: jede anwesende Person sieht nur ihre Infokarte(n)
  useEffect(() => {
    const karten = [...document.querySelectorAll<HTMLElement>('[data-escape-person]')]
    const platz = live ? live.reihenfolge.indexOf(live.ich) : -1
    karten.forEach((k, i) => {
      const meine = !live || platz < 0 || i % Math.max(1, live.reihenfolge.length) === platz
      k.style.visibility = meine ? '' : 'hidden'
    })
  }, [live, gemessen])
  const felderAlsDaten = (): { id: string; nr: number; art: string; seite: number; text?: string; bezug?: string }[] =>
    (gemessen?.felder ?? []).map((f) => ({
      id: f.id,
      nr: f.nr,
      art: f.art,
      seite: f.seite,
      ...(f.text ? { text: f.text } : {}),
      ...(f.bezug ? { bezug: f.bezug } : {})
    }))
  // ✓/✗ der letzten Einreichung je Feld (08.10.2026) – gelten, solange das Feld unverändert ist
  const marken = useMemo(() => markenAusVerlauf(aufgabenFb), [aufgabenFb])
  const [pruefHinweis, setPruefHinweis] = useState('')

  const [pruefFehler, setPruefFehler] = useState<Record<string, string>>({})
  /*
   * Das Material mit Zeilennummern liest seit 22.10.2026 der Server selbst aus dem gespeicherten Blatt
   * (KI-Sicherheitsprüfung) – das Gerät schickt es nicht mehr mit.
   *
   * Krisenhinweis (22.10.2026): Deutet etwas im Eingetragenen auf Selbstgefährdung hin (Server: KI-Feld oder Wortliste;
   * hier zusätzlich die Wortliste, damit der Hilfetext auch bei einem Ausfall der KI erscheint), steht oben der feste
   * Hilfetext – nie eine Sperre.
   */
  const [hilfe, setHilfe] = useState(
    () => d.fassungen.some((f) => f.krise) || Object.values(d.aufgabenFeedback ?? {}).some((l) => (l ?? []).some((x) => x.krise))
  )
  const eigeneEintraege = (): string =>
    Object.entries(antworten)
      .filter(([k]) => /^f\d+$/.test(k))
      .map(([, v]) => v)
      .join('\n')
  const aufgabePruefen = async (nr: number): Promise<void> => {
    setLaeuft(`a${nr}`)
    setMeldung('')
    setPruefFehler((x) => ({ ...x, [String(nr)]: '' }))
    // Bereich der Aufgabe auf ihrer Seite (bis zur nächsten Aufgabe): Kästchen, Linien, Stift darin zählen mit
    const liste = gemessen?.aufgaben ?? []
    const a = liste.find((x) => x.nr === nr)
    // … dazu Folgeseite und verwiesene Materialien (aufgabenBereiche, 02.12.2026)
    const bereiche = aufgabenBereiche(nr, liste, gemessen?.seiten ?? [], gemessen?.materialien)
    const bereich = bereiche[0]
    if (kriseVerdacht(eigeneEintraege())) setHilfe(true)
    try {
      const fb = probe
        ? await probe({
            nr,
            antworten,
            felder: felderAlsDaten(),
            material: iframe.current?.contentDocument ? materialMitZeilen(iframe.current.contentDocument) : '',
            objekte: objekte.filter((o) => bereiche.some((b) => o.s === b.seite && o.y >= b.von && o.y <= b.bis))
          })
        : await senden<{ einschaetzung: string; text: string; krise?: boolean }>('/s/api/blatt/aufgabe', {
            id: d.id,
            nr,
            antworten,
            felder: felderAlsDaten(),
            ...(bereich ? { bereich } : {}),
            ...(bereiche.length > 1 ? { bereiche } : {}),
            ...(a?.zeichnen ? { nurZeichenflaeche: true } : {}),
            ...(stand.current.tinteGeaendert ? { tinte } : {})
          })
      stand.current.tinteGeaendert = false
      if (fb.krise) setHilfe(true)
      setAufgabenFb((x) => ({ ...x, [String(nr)]: [...(x[String(nr)] ?? []), { ...fb, zeit: Date.now() }] }))
    } catch (e) {
      // Im Fenster der Aufgabe zeigen – unten unter dem Blatt sah man die Meldung nicht (Befund 03.10.2026)
      setPruefFehler((x) => ({ ...x, [String(nr)]: e instanceof Error ? e.message : String(e) }))
    } finally {
      setLaeuft(null)
    }
  }

  const einreichen = async (): Promise<void> => {
    if (!window.confirm(d.feedback ? 'Blatt jetzt einreichen? Danach bekommst du ein Feedback.' : 'Blatt jetzt einreichen?')) return
    setLaeuft('abgabe')
    setMeldung('')
    if (kriseVerdacht(eigeneEintraege())) setHilfe(true)
    try {
      const r = await senden<{
        ok: boolean
        bogen?: FeedbackBogen
        nr: number
        fehler?: string
        aufgabenFeedback?: Record<string, AufgabenFb>
        pruefFehler?: string
        krise?: boolean
        rundeZurueck?: boolean
      }>('/s/api/blatt/abgeben', {
        id: d.id,
        antworten,
        felder: felderAlsDaten(),
        tinte
      })
      if (r.krise) setHilfe(true)
      // Ist die KI ausgefallen, gibt der Server die Runde zurück (22.10.2026) – dann zählt dieses Einreichen nicht
      if (!r.rundeZurueck) setGenutzt((g) => g + 1)
      setFassungen((f) => [...f, { nr: r.nr, zeit: new Date().toISOString(), bogen: r.bogen, fehler: r.fehler, ...(r.krise ? { krise: true } : {}) }])
      // Alles auf einmal (08.10.2026): ✓/✗ an Kästchen und Lücken, Ampel und Hinweis an jeder Aufgabe
      const neu = r.aufgabenFeedback ?? {}
      if (Object.keys(neu).length) setAufgabenFb((x) => ({ ...x, ...Object.fromEntries(Object.entries(neu).map(([nr, e]) => [nr, [...(x[nr] ?? []), e]])) }))
      setPruefHinweis(r.pruefFehler ? `Die Hinweise zu den offenen Aufgaben fehlen noch. ${r.pruefFehler}` : '')
      seiteNachOben()
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft(null)
    }
  }

  const letzte = letzteFassung

  /*
   * Speichern und Drucken (03.10.2026, Wunsch der Lehrkraft): das Blatt in seiner digitalen Fassung
   * mit allem, was eingetragen ist – getippter Text an seinen Linien, Stift, Kästchen und Linien.
   * Der Server macht daraus ein PDF (ohne Skripte, ohne Netz).
   */
  const [pdfLaeuft, setPdfLaeuft] = useState<'speichern' | 'drucken' | 'teilen' | null>(null)
  /*
   * Exportieren (06.10.2026, Wunsch der Lehrkraft): das PDF ins Teilen-Menü des Systems – OneNote, GoodNotes,
   * Notability, Dateien, Mail … Nur, wo das System Dateien teilen kann. Hat der Browser die Klick-Erlaubnis
   * nach dem Erstellen verbraucht (Safari), steht das fertige PDF in einem kleinen Fenster zum Teilen bereit.
   */
  const [teilBereit, setTeilBereit] = useState<File | null>(null)
  const kannTeilen = useMemo(() => {
    try {
      return typeof navigator.share === 'function' && navigator.canShare?.({ files: [new File(['%PDF'], 'probe.pdf', { type: 'application/pdf' })] }) === true
    } catch {
      return false
    }
  }, [])
  const teilen = async (datei: File): Promise<void> => {
    try {
      await navigator.share({ files: [datei], title: d.titel })
      setTeilBereit(null)
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return setTeilBereit(null)
      if (e instanceof Error && e.name === 'NotAllowedError') return setTeilBereit(datei)
      setTeilBereit(null)
      setMeldung(e instanceof Error ? e.message : String(e))
    }
  }
  const blattHtml = async (): Promise<string | null> => {
    const doc = iframe.current?.contentDocument
    if (!doc || !gemessen) return null
    return druckfassung(doc, gemessen, antworten, tinte, objekte, anmerkungen)
  }
  const pdf = async (art: 'speichern' | 'drucken' | 'teilen'): Promise<void> => {
    setPdfLaeuft(art)
    // iPad/iPhone drucken ein verstecktes Fenster nicht zuverlässig: dort das PDF vom Server als Seitenbilder im
    // aktuellen Dokument drucken – ohne neuen Tab, den Popup-Blocker verwerfen (09.10.2026, export/druckImDokument.ts)
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    try {
      const html = await blattHtml()
      if (!html) throw new Error('Das Blatt ist noch nicht geladen.')
      if (art === 'drucken' && !ios) {
        // Druckdialog mit Seitenvorschau: dieselbe Druckfassung, die auch das PDF bekommt
        await druckenImRahmen(html)
        return
      }
      const r = await fetch(lehrkraft ? '/server/blaetter/pdf' : '/s/api/blatt/pdf', {
        method: 'POST',
        headers: { 'x-schulapps-token': 'server', 'content-type': 'application/json' },
        body: JSON.stringify({ id: d.id, html })
      })
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { fehler?: string }).fehler ?? 'Das PDF konnte nicht erstellt werden.')
      const blob = await r.blob()
      if (art === 'teilen') return void (await teilen(new File([blob], `${d.titel.replace(/[\/:*?"<>|]+/g, '-')}.pdf`, { type: 'application/pdf' })))
      const dateiname = `${d.titel.replace(/[\\/:*?"<>|]+/g, '-')}.pdf`
      if (art === 'drucken') {
        const { druckeMitKnopf } = await import('../../shared/export/druckImDokument')
        await druckeMitKnopf(
          blob.arrayBuffer().then((b) => new Uint8Array(b)),
          dateiname
        )
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = dateiname
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : String(e))
    } finally {
      setPdfLaeuft(null)
    }
  }
  const lehrkraftSicht = Boolean(lehrkraft)
  // Vorlesestimme eines Diktats (26.11.2026): Anker im Blatt, nie der Text
  const diktatToene = useMemo(() => diktatToeneAus(d.html), [d.html])
  const hoerToene = useMemo(() => hoerToeneAus(d.html), [d.html])
  // Aus einer Unterrichtsreihe geöffnet (`?reihe=`): Rückweg und „Weiter" dorthin
  const reiheId = useMemo(() => {
    if (lehrkraft) return null
    const r = new URLSearchParams(window.location.search).get('reihe')
    return r && /^[a-f0-9]{8,32}$/.test(r) ? r : null
  }, [lehrkraft])
  // Ergebnis der letzten Einreichung je Aufgabe (Ampel und Hinweis) – als Übersicht über dem Blatt
  const abgabeErgebnis = Object.entries(aufgabenFb)
    .map(([nr, l]) => ({ nr: Number(nr), e: l?.at(-1) }))
    .filter((x): x is { nr: number; e: AufgabenFb } => Boolean(x.e?.abgabe) && x.e!.abgabe === genutzt)
    .sort((a, b) => a.nr - b.nr)
  /*
   * Schrittweise Freischaltung und Merkkästen am Ende (05.10.2026, shared/blattFreigabe.ts): Gesperrte
   * Aufgaben stehen unsichtbar im Blatt (die Seiten behalten ihre Maße), mit einem Hinweis darüber;
   * ihre Felder und Knöpfe fehlen. Die Lehrkraft sieht alles.
   */
  const alleAufgaben = gemessen?.aufgaben ?? []
  /*
   * Zeichenwerkzeuge (05.10.2026, Wunsch der Lehrkraft): Hat das Blatt Diagramme, Zeitleisten o. Ä. zum
   * Zeichnen, stehen Stift, Radierer, Kästchen, Linien, Punkte und Formen auch dann bereit, wenn die
   * Lehrkraft den Stift nicht freigegeben hat (dann ohne Textmarker).
   */
  const werkzeugeDa = d.einstellungen.stift || alleAufgaben.some((a) => a.zeichnen)
  // Groß-/Kleinschreibung automatisch (27.10.2026, Wunsch der Lehrkraft): Vorgabe an, je Freigabe abschaltbar; Onlinetests haben eigene Felder (HandFeld, immer aus)
  const grossKlein = d.einstellungen.grossKlein !== false
  useEffect(() => {
    if (!schreibbar || !werkzeugeDa) return
    return stiftAutomatikEinrichten({
      ziele: () => [window, iframe.current?.contentDocument],
      darf: (kontakt) => werkzeugRef.current === 'tastatur' && (kontakt || !manuellTastatur.current),
      aktivieren: (art) => {
        manuellTastatur.current = false
        setWerkzeug(art)
      },
      beginne: (cx, cy, druck, art) => Object.values(tintenApis.current).some((api) => api.beginneWenn(cx, cy, druck, art)),
      weiter: (cx, cy) => Object.values(tintenApis.current).forEach((api) => api.weiter(cx, cy))
    })
    // `gemessen` dabei: dann ist das Dokument des Rahmens geladen und bekommt seine Horcher
  }, [schreibbar, werkzeugeDa, gemessen])
  // Freiwillige Aufgaben halten weder das Freischalten auf noch zählen sie für „vollständig bearbeitet"
  const nummern = alleAufgaben.filter((a) => !a.freiwillig).map((a) => a.nr)
  const frei = d.freigeschaltet ?? []
  // Verbrauchte Feedback-Runden halten nicht mehr auf (25.10.2026)
  const bis = lehrkraftSicht
    ? Number.POSITIVE_INFINITY
    : sichtbarBis(nummern, aufgabenFb, frei, Boolean(d.einstellungen.schrittweise), d.einstellungen.aufgabenRunden)
  const merkZeigen = lehrkraftSicht || !d.einstellungen.merkAmEnde || vollstaendigBearbeitet(nummern, aufgabenFb, frei, d.einstellungen.aufgabenRunden)
  const aufgaben = alleAufgaben.filter((a) => a.nr <= bis)
  const felderSichtbar = (gemessen?.felder ?? []).filter((f) => f.nr <= bis)
  // Ampel auch ohne „prüfen lassen", sobald es Hinweise vom Einreichen gibt (08.10.2026)
  const ampeln =
    d.einstellungen.aufgabenFeedback || Object.values(aufgabenFb).some((l) => l?.length)
      ? Object.fromEntries(alleAufgaben.map((a) => [a.nr, ampelVon(aufgabenFb[String(a.nr)], frei.includes(a.nr))]))
      : null
  useEffect(() => {
    const doc = iframe.current?.contentDocument
    if (!doc || !gemessen) return
    sperrenAnwenden(doc, bis, merkZeigen)
  }, [gemessen, bis, merkZeigen])

  return (
    /*
     * Vollbild beim Lernen (09.10.2026): das Blatt füllt den Bildschirm – es schließt nicht von selbst (nach dem Einreichen
     * wird das Feedback gelesen), nur mit „× Beenden"/Esc. Für die Lehrkraft (nur ansehen) nicht.
     */
    <FokusRahmen
      name="arbeitsblatt"
      breit
      aktiv={!lehrkraft}
      // Erst den letzten Stand sichern (sonst gingen die letzten 2 s Eingaben verloren), dann zurück
      onEnde={() =>
        void (schreibbar ? sichern() : Promise.resolve()).finally(() =>
          ordnerBlatt ? ordnerBlatt.zurueck() : window.location.assign(reiheId ? `/s/r/${reiheId}` : '/s/blaetter')
        )
      }
    >
      <Stack data-blatt-ausfuellen>
        {/* Diktat (26.11.2026): Abspieler schwebt unten links – beim Schreiben bleibt er im Blick (nicht für die Lehrkraft) */}
        {!lehrkraft && diktatToene.length > 0 && (
          <div
            style={{
              position: 'fixed',
              left: 16,
              bottom: 96,
              zIndex: 40,
              maxWidth: 'calc(100vw - 32px)',
              boxShadow: '0 4px 16px rgba(0,0,0,.18)',
              borderRadius: 8
            }}
          >
            <DiktatAbspieler ton={diktatToene[0]} />
          </div>
        )}
        {/* Hörfassungen (23.12.2026): z. B. die Geschichtserzählung zum Mitlesen */}
        {hoerToene.length > 0 && !diktatToene.length && (
          <div
            style={{
              position: 'fixed',
              left: 16,
              bottom: 96,
              zIndex: 40,
              maxWidth: 'calc(100vw - 32px)',
              boxShadow: '0 4px 16px rgba(0,0,0,.18)',
              borderRadius: 8
            }}
          >
            <HoerAbspieler toene={hoerToene} />
          </div>
        )}
        {/* Stift-Diagnose (26.10.2026): nur mit ?diagnose=stift in der Adresse */}
        {stiftDiagnoseAktiv() && <StiftDiagnose />}
        {lehrkraft ? (
          <Button variant="subtle" w="fit-content" leftSection={<IconArrowLeft size={16} />} px={4} onClick={lehrkraft.zurueck} data-blatt-lehrkraft-zurueck>
            {d.id === 'vorschau' ? 'Zurück zum Blatt' : 'Zur Übersicht'}
          </Button>
        ) : reiheId ? (
          // Blatt einer Unterrichtsreihe (08.10.2026): zurück zur Reihe statt zur Liste der Arbeitsblätter
          <Button variant="light" component="a" href={`/s/r/${reiheId}`} w="fit-content" leftSection={<IconArrowLeft size={16} />} data-zur-reihe>
            Zur Unterrichtsreihe
          </Button>
        ) : imOrdner ? null : (
          <Button variant="subtle" component="a" href="/s/blaetter" w="fit-content" leftSection={<IconArrowLeft size={16} />} px={4}>
            Arbeitsblätter
          </Button>
        )}
        <Group justify="space-between" align="end">
          <div>
            <Title order={3}>{d.titel}</Title>
            <Text size="sm" c="dimmed">
              {genutzt ? `${genutzt}× eingereicht` : 'noch nicht eingereicht'}
              {d.runden > 1 ? ` · ${d.runden}× möglich` : ''}
              {!d.offen ? ' · abgeschlossen' : ''}
              {/* Speicherhinweis oben (03.11.2026): die Leiste unten steht jetzt erst am Blattende */}
              {schreibbar ? ' · ✓ wird automatisch gespeichert' : ''}
            </Text>
          </div>
          <Group gap={6}>
            <Button
              size="xs"
              variant="default"
              leftSection={<IconDownload size={14} />}
              loading={pdfLaeuft === 'speichern'}
              disabled={!gemessen}
              onClick={() => void pdf('speichern')}
              data-blatt-speichern
            >
              Speichern
            </Button>
            {kannTeilen && (
              <Button
                size="xs"
                variant="default"
                leftSection={<IconShare size={14} />}
                loading={pdfLaeuft === 'teilen'}
                disabled={!gemessen}
                onClick={() => void pdf('teilen')}
                data-blatt-exportieren
              >
                Exportieren
              </Button>
            )}
            <Button
              size="xs"
              variant="default"
              leftSection={<IconPrinter size={14} />}
              loading={pdfLaeuft === 'drucken'}
              disabled={!gemessen}
              onClick={() => void pdf('drucken')}
              data-blatt-drucken
            >
              Drucken
            </Button>
            <SegmentedControl
              size="xs"
              value={ansicht}
              onChange={(v) => setAnsicht(v as 'blatt' | 'liste')}
              data={[
                { value: 'blatt', label: 'Blatt' },
                { value: 'liste', label: 'Liste' }
              ]}
              data-ansicht
            />
          </Group>
        </Group>

        {teilBereit && (
          <Modal opened onClose={() => setTeilBereit(null)} title="PDF ist fertig" size="sm" centered>
            <Stack gap="sm">
              <Text size="sm">Das Blatt kann jetzt an eine andere App gegeben werden, z. B. OneNote oder GoodNotes.</Text>
              <Button leftSection={<IconShare size={16} />} onClick={() => void teilen(teilBereit)} data-teilen-jetzt>
                Exportieren
              </Button>
            </Stack>
          </Modal>
        )}
        {loesungen && (
          <Text size="sm" c="dimmed" data-loesung-hinweis>
            Die Lösung steht jetzt an jeder Aufgabe – über das Sprechblasen-Symbol neben der Aufgabe bzw. in der Liste.
          </Text>
        )}
        {letzte?.bogen && (
          <Card withBorder padding="lg" data-blatt-bogen>
            <Title order={4} mb="xs">
              Feedback zu{lehrkraft ? 'r' : ' deiner'} {letzte.nr}. Einreichung
            </Title>
            <BogenAnsicht b={letzte.bogen} />
            {offen && (
              <Text size="sm" c="dimmed" mt="sm">
                Du kannst das Blatt überarbeiten und noch {d.runden - genutzt}× einreichen.
              </Text>
            )}
          </Card>
        )}
        {abgabeErgebnis.length > 0 && (
          <Card withBorder padding="md" data-abgabe-ergebnis>
            <Title order={5} mb={4}>
              Deine Aufgaben nach dem Einreichen
            </Title>
            <Text size="xs" c="dimmed" mb="xs">
              ✓ und ✗ stehen an deinen Kästchen und Lücken, die Hinweise auch direkt an jeder Aufgabe.
            </Text>
            {/* Kennzeichnung (22.10.2026, Art. 50 KI-VO) */}
            <div style={{ marginBottom: 8 }}>
              <KiMarke />
            </div>
            <Stack gap={6}>
              {abgabeErgebnis.map(({ nr, e }) => (
                <Group key={nr} gap="xs" wrap="nowrap" align="start" data-abgabe-aufgabe={nr} data-einschaetzung={e.einschaetzung}>
                  <Badge
                    variant="filled"
                    color={e.einschaetzung === 'sicher' ? 'green' : e.einschaetzung === 'teilweise' ? 'yellow' : 'red'}
                    style={{ flexShrink: 0 }}
                  >
                    Aufgabe {nr}
                  </Badge>
                  <Text size="sm" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    {e.text}
                  </Text>
                </Group>
              ))}
            </Stack>
          </Card>
        )}
        {hilfe && <KrisenHilfe />}
        {pruefHinweis && <Alert color="orange">{pruefHinweis}</Alert>}
        {d.rollenspiel && !lehrkraft && schreibbar && (
          <RollenspielLeiste
            id={d.id}
            sicht={d.rollenspiel}
            felder={() => felderAlsDaten()}
            vorbereiten={sichern}
            werte={setRsWerte}
            neuLaden={() => neuLaden?.()}
          />
        )}
        {d.escape && (
          <EscapeSchloss
            id={d.id}
            sicht={d.escape}
            felder={() => felderAlsDaten()}
            live={setLive}
            nurAnsehen={Boolean(lehrkraft) || !schreibbar}
            code={escapeCode}
            setCode={setEscapeCode}
            pruefenRef={escapePruefen}
            meldungAn={setEscapeMeldung}
            vorbereiten={async () => {
              await sichern()
              return { antworten: stand.current.antworten, felder: felderAlsDaten() }
            }}
            geoeffnet={() => neuLaden?.()}
          />
        )}
        {reiheId && genutzt > 0 && <ReiheWeiterNachBlatt zid={reiheId} blattId={d.id} stand={genutzt} />}
        {fassungen.at(-1)?.fehler && <Alert color="orange">{fassungen.at(-1)!.fehler} Deine Lehrkraft sieht dein Blatt trotzdem.</Alert>}

        {ansicht === 'blatt' && schreibbar && werkzeugeDa && (
          <Werkzeugleiste
            rueckgaengig={rueckgaengig}
            wiederherstellen={wiederherstellen}
            kannRueckgaengig={zurueck.current.length > 0}
            kannWiederherstellen={vor.current.length > 0}
            zirkelCm={zirkelCm}
            setZirkelCm={setZirkelCm}
            form={form}
            setForm={setForm}
            nurZeichnen={!d.einstellungen.stift}
            werkzeug={werkzeug}
            setWerkzeug={werkzeugWaehlen}
            stiftFarbe={stiftFarbe}
            setStiftFarbe={setStiftFarbe}
            markerFarbe={markerFarbe}
            setMarkerFarbe={setMarkerFarbe}
            vorgaben={vorgaben}
            setVorgabe={setVorgabe}
            rechts={
              <Group gap={4} wrap="nowrap" className="zoom-in-leiste">
                {woerterbuchKnopf}
                {notizrandSchalter}
                {zoomKnoepfe}
              </Group>
            }
          />
        )}
        {/* Ohne Werkzeugleiste (eingereicht/gesperrt, nur Ansehen): die Zoom-Knöpfe in einer eigenen, mitlaufenden Zeile */}
        {ansicht === 'blatt' && !(schreibbar && werkzeugeDa) && (
          <Group justify="flex-end" className="zoom-in-leiste" style={{ position: 'sticky', top: 8, zIndex: 30 }}>
            {woerterbuchKnopf}
            {(schreibbar || randNotizenDa) && notizrandSchalter}
            {zoomKnoepfe}
          </Group>
        )}
        {/* Stift-Einträge gehen als Seitenbild an die KI – Namen in Bildern erkennt der Namensfilter nicht (22.10.2026) */}
        {ansicht === 'blatt' && schreibbar && werkzeugeDa && (d.feedback || d.einstellungen.aufgabenFeedback) && (
          <Text size="xs" c="dimmed" data-bild-hinweis>
            Bitte keine Namen oder Gesichter fotografieren oder zeichnen – was du mit dem Stift einträgst, sieht die KI als Bild.
          </Text>
        )}

        {/* In der Listenansicht bleibt das Blatt unsichtbar da – sonst ließen sich die Felder nicht messen */}
        {/* Mit dem Finger: Zwei-Finger-Zoom und Zoom-Knöpfe, das Blatt rollt dann seitwärts; am PC unverändert */}
        {!gemessen && ansicht === 'blatt' && (
          <Group gap="xs" c="dimmed" data-blatt-laedt>
            <Loader size="sm" />
            <Text size="sm" c="dimmed">
              Blatt wird aufgebaut …
            </Text>
          </Group>
        )}
        <div ref={messRahmen} style={{ width: '100%' }}>
          <div
            ref={zoomFlaeche}
            className="zoom-flaeche blatt-zoom"
            style={{ overflowX: zoom > 1 ? 'auto' : undefined, touchAction: 'pan-x pan-y' }}
            data-gezoomt={zoom > 1 || undefined}
            data-blatt-zoom={zoom.toFixed(2)}
          >
            <div
              ref={rahmen}
              style={ansicht === 'blatt' ? { width: '100%' } : { width: dokBreite, position: 'absolute', left: -20000, top: 0, visibility: 'hidden' }}
              aria-hidden={ansicht !== 'blatt'}
            >
              <div
                ref={zoomInhalt}
                style={{
                  width: (dokBreite + (spalte ? SPALTE : 0) + randExtra) * eff,
                  height: (gemessen?.hoehe ?? 1123) * eff,
                  position: 'relative',
                  overflow: 'hidden',
                  margin: '0 auto'
                }}
                data-blatt-massstab={eff.toFixed(3)}
              >
                <div style={{ width: dokBreite, transform: `scale(${eff})`, transformOrigin: 'top left', position: 'absolute', left: 0, top: 0 }}>
                  <iframe
                    ref={iframe}
                    title={d.titel}
                    srcDoc={d.html}
                    sandbox="allow-same-origin"
                    onLoad={geladen}
                    style={{ width: dokBreite, height: 1123, border: 0, display: 'block', pointerEvents: 'none', background: '#fff' }}
                  />
                  {gemessen && (
                    <SichtKontext.Provider value={sicht}>
                      <Ebene
                        fremd={fremd}
                        grossKlein={grossKlein}
                        breite={dokBreite}
                        felder={felderSichtbar}
                        ampeln={ampeln}
                        seiten={gemessen.seiten}
                        aufgaben={aufgaben}
                        antworten={antworten}
                        setze={setze}
                        gesperrt={!schreibbar}
                        werkzeug={schreibbar && werkzeugeDa ? werkzeug : 'tastatur'}
                        form={form}
                        stiftFarbe={stiftFarbe}
                        markerFarbe={markerFarbe}
                        vorgaben={vorgaben}
                        objekte={objekte}
                        setObjekte={setObjekte}
                        wachsen={wachsen}
                        anmerkungen={anmerkungen}
                        tinte={tinte}
                        setTinte={(s, url) => tinteAendern(String(s), url)}
                        rueckgaengig={rueckgaengig}
                        zirkelCm={zirkelCm}
                        setZirkelCm={setZirkelCm}
                        pruefen={schreibbar && d.einstellungen.aufgabenFeedback ? aufgabePruefen : undefined}
                        marken={marken}
                        pruefFehler={pruefFehler}
                        laeuft={laeuft}
                        fb={aufgabenFb}
                        loesungen={loesungen}
                        loesungenAuf={loesungenAuf}
                        anmelden={tinteAnmelden}
                        runden={d.einstellungen.aufgabenRunden}
                        hilfen={hilfen}
                        hilfeOeffnen={hilfeOeffnen}
                        bilder={gemessen.bilder}
                        bildOeffnen={setBildOffen}
                        bildMarkiert={(b, i) => Boolean(tinte[bildTinteSchluessel(b.id)]) || objekte.some((o) => o.s === BILD_SEITE + i)}
                      />
                    </SichtKontext.Provider>
                  )}
                  {gemessen &&
                    d.escape &&
                    !d.escape.fertig &&
                    !lehrkraft &&
                    schreibbar &&
                    (() => {
                      const lage = gemessen.schloesser?.find((x) => x.nr === d.escape!.stufe)
                      return lage ? (
                        <EscapeCodeFeld
                          lage={lage}
                          code={escapeCode}
                          setCode={setEscapeCode}
                          pruefen={() => escapePruefen.current?.()}
                          meldung={escapeMeldung}
                          gesperrt={(d.escape.sperreSekunden ?? 0) > 0}
                        />
                      ) : null
                    })()}
                  {gemessen &&
                    gemessen.seiten.map((s, i) =>
                      notizrandAn ? (
                        <NotizStreifen
                          key={`rand-${i}`}
                          i={i}
                          seite={s}
                          x={dokBreite + RAND_ABSTAND}
                          tinte={tinte[randTinteSchluessel(i)]}
                          setTinte={tinteAendern}
                          objekte={objekte}
                          setObjekte={setObjekte}
                          werkzeug={schreibbar && werkzeugeDa ? werkzeug : 'tastatur'}
                          stiftFarbe={stiftFarbe}
                          markerFarbe={markerFarbe}
                          vorgaben={vorgaben}
                          form={form}
                          gesperrt={!schreibbar}
                          anmelden={tinteAnmelden}
                        />
                      ) : (
                        <NotizFaehnchen
                          key={`fahne-${i}`}
                          i={i}
                          seite={s}
                          x={s.x + s.w}
                          tinte={tinte[randTinteSchluessel(i)]}
                          objekte={objekte}
                          einblenden={() => setze(NOTIZRAND_SCHLUESSEL, '1')}
                        />
                      )
                    )}
                  {bildOffen !== null && gemessen?.bilder[bildOffen] && (
                    <BildVollbild
                      bild={gemessen.bilder[bildOffen]}
                      index={bildOffen}
                      tinte={tinte[bildTinteSchluessel(gemessen.bilder[bildOffen].id)]}
                      setTinte={(url) => tinteAendern(bildTinteSchluessel(gemessen.bilder[bildOffen].id), url)}
                      objekte={objekte}
                      setObjekte={setObjekte}
                      stiftFarbe={stiftFarbe}
                      setStiftFarbe={setStiftFarbe}
                      markerFarbe={markerFarbe}
                      setMarkerFarbe={setMarkerFarbe}
                      vorgaben={vorgaben}
                      setVorgabe={setVorgabe}
                      gesperrt={!schreibbar}
                      schliessen={() => setBildOffen(null)}
                      seite={(() => {
                        // Einträge der Blattseite über dem Bild mit anzeigen (02.12.2026: Lineal/Zirkel in der Zeichenfläche)
                        const b = gemessen.bilder[bildOffen]
                        const s = gemessen.seiten[b.seite]
                        return s
                          ? { lage: { x: s.x, y: s.y, w: s.w, h: s.h }, objekte: objekte.filter((o) => o.s === b.seite), tinte: tinte[String(b.seite)] }
                          : undefined
                      })()}
                    />
                  )}
                  {woerterbuchAuf && woerterbuecher.length > 0 && (
                    <WoerterbuchFenster
                      erlaubt={woerterbuecher}
                      pfad={(wb, q) => `/s/api/blatt/woerterbuch?id=${encodeURIComponent(d.id)}&wb=${wb}&q=${encodeURIComponent(q)}`}
                      schliessen={() => setWoerterbuchAuf(false)}
                    />
                  )}
                  {hilfeOffen.map(({ h, start }) => (
                    <HilfeFenster
                      key={h.nr}
                      h={h}
                      start={start}
                      offen={hilfen[String(h.nr)] ?? 0}
                      gezeigt={(k) => hilfeGezeigt(h.nr, k)}
                      schliessen={() => setHilfeOffen((l) => l.filter((x) => x.h.nr !== h.nr))}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {ansicht === 'liste' && gemessen && (
          <Liste
            grossKlein={grossKlein}
            felder={felderSichtbar}
            aufgaben={aufgaben}
            antworten={antworten}
            setze={setze}
            gesperrt={!schreibbar}
            pruefen={schreibbar && d.einstellungen.aufgabenFeedback ? aufgabePruefen : undefined}
            marken={marken}
            laeuft={laeuft}
            fb={aufgabenFb}
            loesungen={loesungen}
            loesungenAuf={loesungenAuf}
            runden={d.einstellungen.aufgabenRunden}
            tinte={Object.keys(tinte).length > 0}
            hilfeOeffnen={hilfeOeffnen}
            zumBlatt={(a) => {
              setAnsicht('blatt')
              // Nach dem Umschalten zur Aufgabe rollen (Lage im Blatt × Maßstab)
              setTimeout(() => {
                const r = rahmen.current?.getBoundingClientRect()
                if (r) seiteRollenUm(r.top + a.y * eff - 80)
              }, 120)
            }}
          />
        )}
        {!gemessen && (
          <Center py="md">
            <Loader size="sm" />
          </Center>
        )}

        {/* Bildnachweise des Blatts (23.10.2026): kleiner Link, klappt die Liste der Schlussseite auf */}
        <BildNachweisListe eintraege={blattNachweise} />
        {meldung && <Alert color="red">{meldung}</Alert>}
        {/*
         * Leiste unten (26.10.2026, Wunsch der Lehrkraft): erst, wenn das Blatt steht (gemessen) – vorher stand „Einreichen"
         * unter einem noch leeren Blatt. Schrittweise: solange eine Aufgabe das Weitere noch aufhält, heißt der Hauptknopf
         * „Aufgabe N prüfen" (das ist der nächste Schritt), „Einreichen" erst, wenn alle Aufgaben offen sind. Sind die
         * Einreichungen verbraucht, bleibt die Leiste als Hinweis: Weiterarbeiten geht, Einreichen nicht mehr.
         */}
        {schreibbar && gemessen && (offen || !lehrkraftSicht) && (
          // Am Blattende (03.11.2026, Entscheidung der Lehrkraft): die Leiste schwebte dauerhaft über dem Blatt – jetzt fest
          // darunter; nur „Aufgabe N prüfen" (schrittweise) bleibt mitlaufend, weil es der nächste Schritt mitten im Blatt ist
          <Paper
            withBorder
            p="sm"
            radius="md"
            style={offen && Number.isFinite(bis) && d.einstellungen.aufgabenFeedback ? { position: 'sticky', bottom: 8, zIndex: 5 } : undefined}
            data-blatt-leiste={offen ? (Number.isFinite(bis) ? 'pruefen' : 'einreichen') : 'verbraucht'}
          >
            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                {offen ? 'Wird automatisch gespeichert.' : `Alle ${d.runden} Einreichungen sind verbraucht – du kannst weiterarbeiten, es wird gespeichert.`}
              </Text>
              {offen && Number.isFinite(bis) && d.einstellungen.aufgabenFeedback ? (
                <Button
                  leftSection={<IconSend size={16} />}
                  loading={laeuft === `a${bis}`}
                  onClick={() => void aufgabePruefen(bis)}
                  data-blatt-aufgabe-pruefen={bis}
                >
                  Aufgabe {bis} prüfen
                </Button>
              ) : offen ? (
                <Button leftSection={<IconSend size={16} />} loading={laeuft === 'abgabe'} onClick={() => void einreichen()} data-blatt-einreichen>
                  Einreichen
                </Button>
              ) : null}
            </Group>
            {laeuft === 'abgabe' && d.feedback && (
              <Text size="sm" c="dimmed" mt={4}>
                Das Feedback wird geschrieben – das dauert etwa eine Minute.
              </Text>
            )}
          </Paper>
        )}
      </Stack>
    </FokusRahmen>
  )
}

const FARBE = STIFT_FARBEN[0]

/** Feedback-Verlauf zu einer Aufgabe */
/**
 * Lösung zu einer Aufgabe (26.10.2026, Entscheidung der Lehrkraft): aufklappbar an der Aufgabe, als Rahmen ohne Skripte
 * mit der Höhe des Inhalts – im Fenster neben dem Blatt und in der Liste.
 */
function LoesungTeil({ nr, html, offenVorgabe = false }: { nr: number; html: string; offenVorgabe?: boolean }): React.JSX.Element {
  const [offen, setOffen] = useState(offenVorgabe)
  const [hoehe, setHoehe] = useState(140)
  return (
    <Stack gap={4}>
      <Button
        size="xs"
        variant="light"
        color="green"
        w="fit-content"
        leftSection={<IconEye size={14} />}
        onClick={() => setOffen((o) => !o)}
        data-aufgabe-loesung={nr}
      >
        {offen ? 'Lösung ausblenden' : `Lösung zu Aufgabe ${nr}`}
      </Button>
      {offen && (
        <iframe
          title={`Lösung zu Aufgabe ${nr}`}
          srcDoc={html}
          sandbox="allow-same-origin"
          style={{ width: '100%', height: hoehe, border: '1px solid var(--mantine-color-default-border)', borderRadius: 6, background: '#fff' }}
          onLoad={(e) => {
            const h = e.currentTarget.contentDocument?.documentElement.scrollHeight
            if (h) setHoehe(Math.min(900, h + 4))
          }}
          data-aufgabe-loesung-frame={nr}
        />
      )}
    </Stack>
  )
}

function AufgabenFeedbackText({ liste }: { liste?: AufgabenFb[] }): React.JSX.Element | null {
  const l = liste?.at(-1)
  const lehrkraft = useContext(LehrkraftSicht)
  if (!l) return null
  const farbe = l.einschaetzung === 'sicher' ? 'green' : l.einschaetzung === 'teilweise' ? 'yellow' : 'orange'
  // Diktat (26.11.2026): ohne KI geprüft – keine KI-Marke; Notenvorschlag nur für die Lehrkraft
  if (l.diktat)
    return (
      <Alert
        color={farbe}
        variant="light"
        p="xs"
        data-aufgaben-feedback
        data-diktat-feedback
        {...(l.abgabe ? { 'data-abgabe-feedback': l.einschaetzung } : {})}
      >
        <Text size="xs" fw={700} c="dimmed">
          Diktat · nach dem Einreichen
        </Text>
        <Text size="sm">{l.text}</Text>
        {lehrkraft && (
          <Text size="xs" mt={4} data-diktat-note>
            Notenvorschlag (nur für dich, Faustregel {l.diktat.sechsAbProzent} % = 6):{' '}
            {notenvorschlag(l.diktat.fehler, l.diktat.woerter, l.diktat.sechsAbProzent)} · {String(l.diktat.fehlerJe100).replace('.', ',')} Fehler je 100 Wörter
          </Text>
        )}
      </Alert>
    )
  // Gegliedert seit 03.10.2026: gelungen / noch offen / nächster Schritt; ältere Antworten als Text
  if (!l.gelungen && !l.fehlt && !l.schritt)
    return (
      <Alert color={farbe} variant="light" p="xs" data-aufgaben-feedback {...(l.abgabe ? { 'data-abgabe-feedback': l.einschaetzung } : {})}>
        <KiMarke />
        {l.abgabe ? (
          <Text size="xs" fw={700} c="dimmed">
            Nach dem Einreichen{l.auto ? ` · ${l.auto.richtig} von ${l.auto.gesamt} richtig` : ''}
          </Text>
        ) : null}
        <Text size="sm">{l.text}</Text>
      </Alert>
    )
  return (
    <Alert color={farbe} variant="light" p="xs" data-aufgaben-feedback>
      <Stack gap={4}>
        {/* Kennzeichnung (22.10.2026, Art. 50 KI-VO) */}
        <div>
          <KiMarke />
        </div>
        {l.gelungen && (
          <Text size="sm">
            <b>✓ Gelungen:</b> {l.gelungen}
          </Text>
        )}
        {l.fehlt && (
          <Text size="sm">
            <b>○ Noch offen:</b> {l.fehlt}
          </Text>
        )}
        {l.schritt && (
          <Text size="sm">
            <b>→ Nächster Schritt:</b> {l.schritt}
          </Text>
        )}
        {l.markierungen?.length ? (
          <Text size="xs" c="dimmed">
            Markierungen und Kommentare stehen an deinem Text.
          </Text>
        ) : null}
      </Stack>
    </Alert>
  )
}

/**
 * Unteres Ende einer Aufgabe in Blattkoordinaten (für das mitlaufende ?): ihr unterstes Feld, sonst der Kopf der
 * nächsten Aufgabe auf derselben Seite, sonst das Seitenende.
 */
function aufgabeEnde(a: AufgabeInfo, aufgaben: AufgabeInfo[], felder: Feld[], s: Seite): number {
  const feldEnde = Math.max(-Infinity, ...felder.filter((f) => f.nr === a.nr).map((f) => f.y + f.h))
  if (Number.isFinite(feldEnde)) return Math.max(feldEnde, a.y + 40)
  const naechste = aufgaben.filter((x) => x.seite === a.seite && x.y > a.y).map((x) => x.y)
  return naechste.length ? Math.min(...naechste) - 8 : s.y + s.h - 16
}

/** Eingabefelder und Stift-Ebene über dem Blatt */
function Ebene(p: {
  /** Breite des Dokuments (mit Querseiten 1123 px) */
  breite?: number
  /** Escape Room live in Gruppen (Etappe 6): Felder, die eine andere Person bearbeitet – nur ansehen, mit ihrem Wert */
  fremd?: Record<string, { wert: string; name: string }>
  felder: Feld[]
  seiten: Seite[]
  aufgaben: AufgabeInfo[]
  antworten: Record<string, string>
  setze: (f: string, w: string) => void
  gesperrt: boolean
  /** Satzanfänge beim Tippen großschreiben (27.10.2026) */
  grossKlein?: boolean
  werkzeug: Werkzeug
  stiftFarbe: string
  markerFarbe: string
  vorgaben?: Vorgaben
  objekte: BlattObjekt[]
  setObjekte: (o: BlattObjekt[]) => void
  wachsen?: (anker: number, mehr: number) => void
  anmerkungen: Anmerkung[]
  tinte: Record<string, string>
  setTinte: (seite: number, url: string) => void
  /** Gemeinsames Rückgängig (02.12.2026) */
  rueckgaengig?: () => void
  /** Zirkel: Radius in cm (Leiste) */
  zirkelCm?: number
  setZirkelCm?: (cm: number) => void
  pruefen?: (nr: number) => Promise<void>
  /** Bilder zum Vergrößern und Markieren (25.10.2026): Lupe unten rechts am Bild */
  bilder?: BildLage[]
  bildOeffnen?: (i: number) => void
  bildMarkiert?: (b: BildLage, i: number) => boolean
  /** ✓/✗ der letzten Einreichung je Feld (08.10.2026) */
  marken?: Record<string, FeldMarke>
  pruefFehler: Record<string, string>
  laeuft: string | null
  fb: BlattDaten['aufgabenFeedback']
  runden: number
  /** Lösung je Aufgabe (26.10.2026): kleines Dokument je Aufgabe aus dem Lösungsblatt; `loesungenAuf`: gleich aufgeklappt */
  loesungen?: Record<number, string>
  loesungenAuf?: boolean
  /** Stift-Automatik (26.10.2026, stiftAutomatik.ts): Tintenseiten melden sich an */
  anmelden?: (seite: number, api: TintenApi | null) => void
  /** Ampel je Aufgabe (nur mit Feedback je Aufgabe) */
  ampeln?: Record<number, Ampel> | null
  /** Gewählte Form (Werkzeug „Formen“) */
  form?: FormArt
  /** Geöffnete Hilfekarten je Aufgabe und Öffnen des Hilfefensters (06.10.2026) */
  hilfen?: Record<string, number>
  hilfeOeffnen?: (a: AufgabeInfo, start?: { x: number; y: number }) => void
}): React.JSX.Element {
  const [offenesFb, setOffenesFb] = useState<number | null>(null)
  // Feedback-Knopf an der Aufgabe: zum Prüfen lassen oder um vorhandenes Feedback zu lesen
  const knopfDa = (nr: number): boolean => Boolean(p.pruefen) || Boolean(p.fb[String(nr)]?.length) || Boolean(p.loesungen?.[nr])
  // Mit dem Finger ist der Knopf 44 statt 28 Punkte breit – Knopf und Ampel rücken entsprechend weiter nach links,
  // sonst lagen sie am iPad auf der Aufgabennummer (09.10.2026)
  const knopfBreite = useTouch() ? 44 : 28
  const schreibt = p.werkzeug !== 'tastatur'
  const flaechen = useRef<Map<string, HTMLTextAreaElement>>(new Map())
  // Lücke mit Schreibmarke: zeigt beim Tippen den ganzen Text (18.11.2026)
  const [fokus, setFokus] = useState<string | null>(null)
  // Lage der markierten Stellen (Seitenpixel) für die Randkommentare
  const [lagen, setLagen] = useState<Record<number, { y: number; feld: string; ende: { x: number; y: number } }>>({})
  // Pendeln abfangen (28.10.2026, Fehler #185): je Kommentar höchstens 20 neue Lagen in kurzer Folge, danach erst wieder nach 1 s
  const lageZaehler = useRef<Record<number, { n: number; seit: number }>>({})
  const meldeLage = useCallback((nr: number, y: number, feld: string, ende: { x: number; y: number }): void => {
    const jetzt = Date.now()
    const z = lageZaehler.current[nr]
    if (z && jetzt - z.seit < 1000 && z.n >= 20) return
    setLagen((l) => {
      if (l[nr] && Math.abs(l[nr].y - y) < 1 && l[nr].feld === feld && Math.abs(l[nr].ende.x - ende.x) < 1 && Math.abs(l[nr].ende.y - ende.y) < 1) return l
      const alt = lageZaehler.current[nr]
      lageZaehler.current[nr] = alt && jetzt - alt.seit < 1000 ? { n: alt.n + 1, seit: alt.seit } : { n: 1, seit: jetzt }
      return { ...l, [nr]: { y, feld, ende } }
    })
  }, [])
  // Kommentar und Stelle gemeinsam hervorheben
  const [aktivAnm, setAktivAnm] = useState<number | null>(null)
  // Jede Anmerkung höchstens einmal markieren – im ersten Feld, in dem ihr Zitat steht
  const vergeben = new Set<number>()
  const trefferVon = (wert: string, aufgabe: number): ReturnType<typeof fundstellen> => {
    if (!wert || !p.anmerkungen.length) return []
    const t = fundstellen(
      wert,
      p.anmerkungen.filter((a) => !vergeben.has(a.nr) && (a.aufgabe === undefined || a.aufgabe === aufgabe))
    )
    t.forEach((x) => vergeben.add(x.a.nr))
    return t
  }
  /*
   * Mitwachsende Schreiblinien (03.10.2026): Reicht der Platz nicht, kommen Linien dazu – der Text
   * scrollt nie in seinem Feld, sondern steht immer auf Linien, und das Blatt wird länger.
   */
  /*
   * Absicherung (28.10.2026, Befund „Blatt ansehen“ in Firefox, React-Fehler #185): Brachte das letzte Wachsen eines Felds
   * nichts (gleicher Überstand), wächst es nicht weiter – sonst konnte jede Zeichnung eine weitere Linie anfordern, bis React
   * nach 50 verschachtelten Aktualisierungen abbricht. Gewachsen wird im nächsten Bild, nicht mitten im Zeichnen.
   */
  const ueberstand = useRef<Record<string, number>>({})
  useLayoutEffect(() => {
    if (!p.wachsen) return
    const wachsen = p.wachsen
    const auftraege: [number, number][] = []
    for (const f of p.felder) {
      if (f.art !== 'zeilen' || (f.zeilen ?? 1) < 2 || f.anker === undefined) continue
      const t = flaechen.current.get(f.id)
      if (!t) continue
      const zuViel = t.scrollHeight - t.clientHeight
      if (zuViel <= 2) {
        delete ueberstand.current[f.id]
        continue
      }
      if (ueberstand.current[f.id] !== undefined && Math.abs(ueberstand.current[f.id] - zuViel) < 2) continue
      ueberstand.current[f.id] = zuViel
      auftraege.push([f.anker, Math.ceil(zuViel / (f.abstand ?? 24))])
    }
    if (!auftraege.length) return
    const id = requestAnimationFrame(() => {
      for (const [anker, mehr] of auftraege) wachsen(anker, mehr)
    })
    return () => cancelAnimationFrame(id)
  })
  return (
    <div
      style={{ position: 'absolute', left: 0, top: 0, width: p.breite ?? BREITE, height: '100%' }}
      onPointerDown={(e) => {
        // Klick neben das Feedback-Fenster schließt es
        if (offenesFb !== null && !(e.target as HTMLElement).closest('[data-fb-fenster]')) setOffenesFb(null)
      }}
    >
      {p.felder.map((f) => {
        const fr = p.fremd?.[f.id]
        const wert = fr ? fr.wert : p.antworten[f.id] ?? ''
        const stil: React.CSSProperties = {
          position: 'absolute',
          left: f.x,
          top: f.y,
          width: f.w,
          height: f.h,
          border: 0,
          background: wert ? 'transparent' : 'rgba(29, 78, 216, 0.05)',
          color: FARBE,
          fontFamily: '"Segoe Print", "Comic Sans MS", system-ui, sans-serif',
          padding: '0 3px',
          outline: 'none',
          pointerEvents: schreibt ? 'none' : 'auto',
          boxSizing: 'border-box'
        }
        if (f.art === 'kreuz')
          return (
            <button
              key={f.id}
              type="button"
              disabled={p.gesperrt || Boolean(fr)}
              onClick={() => p.setze(f.id, wert ? '' : 'x')}
              aria-label={f.text ? `Ankreuzen: ${f.text}` : 'Ankreuzen'}
              style={{ ...stil, padding: 0, cursor: 'pointer', fontSize: Math.min(f.w, f.h) * 0.9, lineHeight: 1, fontWeight: 700 }}
              data-feld={f.id}
            >
              {wert ? '✗' : ''}
            </button>
          )
        if (f.art === 'luecke' || (f.art === 'zeilen' && (f.zeilen ?? 1) === 1) || f.art === 'text') {
          const hoehe = f.art === 'zeilen' ? Math.max(f.h, 22) : f.h
          const schrift = Math.max(12, Math.min(18, hoehe * 0.65))
          const seite = p.seiten[f.seite]
          const eingabeStil: React.CSSProperties = {
            ...stil,
            top: f.y + f.h - hoehe,
            height: hoehe,
            fontSize: schrift,
            // Lücken: Text bleibt sichtbar, ohne das Blatt umzubrechen (18.11.2026)
            ...(f.art === 'luecke' ? lueckenGroesse(wert, f, schrift, lueckenRand(f, p.felder, seite), fokus === f.id) : {})
          }
          const treffer = trefferVon(wert, f.nr)
          return [
            treffer.length ? (
              <FeldMarkierung
                key={`m${f.id}`}
                wert={wert}
                treffer={treffer}
                stil={{ ...eingabeStil, lineHeight: `${hoehe}px` }}
                einzeilig
                lage={(nr, y, e) => meldeLage(nr, f.y + f.h - hoehe + y, f.id, { x: f.x + e.x, y: f.y + f.h - hoehe + e.y })}
                aktiv={aktivAnm}
              />
            ) : null,
            <input
              key={f.id}
              value={wert}
              disabled={p.gesperrt || Boolean(fr)}
              title={fr ? `Bearbeitet ${fr.name}` : undefined}
              onChange={(e) => p.setze(f.id, eingabeWert(e.currentTarget, p.grossKlein, !f.satzMitte))}
              onFocus={() => setFokus(f.id)}
              onBlur={() => setFokus((x) => (x === f.id ? null : x))}
              autoComplete="off"
              autoCorrect="off"
              // Lücke mitten im Satz: die Tastatur (iPad) beginnt klein
              autoCapitalize={p.grossKlein && !f.satzMitte ? 'sentences' : 'none'}
              spellCheck={false}
              style={{ ...eingabeStil, ...(treffer.length ? { background: 'transparent' } : {}) }}
              data-feld={f.id}
            />
          ]
        }
        const zeilenhoehe = f.abstand ?? 24
        const flaechenStil: React.CSSProperties = {
          ...stil,
          resize: 'none',
          overflow: f.art === 'zeilen' ? 'hidden' : 'auto',
          fontSize: Math.max(12, Math.min(18, zeilenhoehe * 0.6)),
          lineHeight: f.art === 'zeilen' ? `${zeilenhoehe}px` : 1.4,
          paddingTop: f.art === 'zeilen' ? Math.max(0, zeilenhoehe * 0.2) : 4
        }
        const treffer = trefferVon(wert, f.nr)
        return [
          treffer.length ? (
            <FeldMarkierung
              key={`m${f.id}`}
              wert={wert}
              treffer={treffer}
              stil={flaechenStil}
              einzeilig={false}
              lage={(nr, y, e) => meldeLage(nr, f.y + y, f.id, { x: f.x + e.x, y: f.y + e.y })}
              aktiv={aktivAnm}
            />
          ) : null,
          <textarea
            key={f.id}
            ref={(el) => {
              if (el) flaechen.current.set(f.id, el)
              else flaechen.current.delete(f.id)
            }}
            value={wert}
            disabled={p.gesperrt || Boolean(fr)}
            title={fr ? `Bearbeitet ${fr.name}` : undefined}
            onChange={(e) => p.setze(f.id, eingabeWert(e.currentTarget, p.grossKlein))}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize={p.grossKlein ? 'sentences' : 'none'}
            spellCheck={false}
            style={{ ...flaechenStil, ...(treffer.length ? { background: 'transparent' } : {}) }}
            data-feld={f.id}
          />
        ]
      })}
      {/* ✓/✗ nach dem Einreichen (08.10.2026): an jedem automatisch geprüften Kästchen und Feld */}
      {p.felder.map((f) => {
        const m = p.marken?.[f.id]
        if (!markeGilt(m, p.antworten[f.id])) return null
        const g = 16
        // Kästchen: links daneben (rechts steht der Text der Möglichkeit), Lücken und Felder: rechts am Ende
        const x = f.art === 'kreuz' ? f.x - g - 2 : f.x + f.w - g / 2
        return (
          <PruefZeichen
            key={`pm-${f.id}`}
            marke={m.m}
            stil={{ position: 'absolute', left: Math.max(0, x), top: f.y + f.h / 2 - g / 2, zIndex: 18 }}
            feld={f.id}
          />
        )
      })}
      <Rand
        eintraege={p.anmerkungen
          .filter((a) => lagen[a.nr] !== undefined && vergeben.has(a.nr))
          .map((a) => {
            const l = lagen[a.nr]
            const f = p.felder.find((x) => x.id === l.feld)
            // Neben Schreiblinien: in den Korrekturrand (zwischen Linienende und Seitenrand)
            return f && f.art === 'zeilen' && (f.zeilen ?? 1) > 1
              ? { a, y: l.y, x: f.x + f.w + 6, w: Math.max(80, RAND_PX - 12), ende: l.ende, feldRechts: f.x + f.w }
              : { a, y: l.y }
          })}
        randX={(p.breite ?? BREITE) - 30}
        aktiv={aktivAnm}
        setAktiv={setAktivAnm}
      />
      {p.seiten.map((s, i) => (
        <TintenSeite
          key={i}
          seite={i}
          lage={s}
          bild={p.tinte[String(i)]}
          werkzeug={p.werkzeug}
          farbe={p.werkzeug === 'marker' ? p.markerFarbe : p.stiftFarbe}
          stil={p.werkzeug === 'marker' ? p.vorgaben?.marker : p.vorgaben?.stift}
          setTinte={p.setTinte}
          anmelden={p.anmelden}
          rueckgaengig={p.rueckgaengig}
        />
      ))}
      {p.seiten.map((s, i) => (
        <ObjektEbene
          key={`o${i}`}
          seite={i}
          lage={s}
          objekte={p.objekte}
          aendern={p.setObjekte}
          andocken={s.andocken}
          werkzeug={p.werkzeug}
          farbe={p.stiftFarbe}
          gesperrt={p.gesperrt}
          form={p.form}
          vorgabe={p.vorgaben}
        />
      ))}
      {/* Lineal und Zirkel (02.12.2026): über den Objekten, nur mit diesen Werkzeugen aktiv */}
      {p.setZirkelCm &&
        p.seiten.map((s, i) => (
          <GeometrieEbene
            key={`g${i}`}
            seite={i}
            lage={s}
            objekte={p.objekte}
            aendern={p.setObjekte}
            werkzeug={p.werkzeug}
            farbe={p.stiftFarbe}
            gesperrt={p.gesperrt}
            zirkelCm={p.zirkelCm ?? 3}
            setZirkelCm={p.setZirkelCm!}
          />
        ))}
      {/* Formulierungshilfen am Schreibfeld (26.11.2026): Knopf rechts oben am Feld, Leiste daneben, nur ansehen */}
      {p.felder.map((f) => {
        if (f.art !== 'zeilen' || (f.zeilen ?? 1) < 2) return null
        const hilfen = p.aufgaben.find((a) => a.nr === f.nr)?.phrasen
        if (!hilfen?.length) return null
        return (
          <Mitlauf key={`phr-${f.id}`} x={f.x + f.w + 6} von={f.y - 2} bis={f.y + f.h} hoehe={30} z={21}>
            <FormulierungsKnopf hilfen={hilfen} feldId={f.id} stil={{}} />
          </Mitlauf>
        )
      })}
      {/* Hilfekarten rechts neben der Aufgabe (06.10.2026): eigenes kleines Fenster, Karten schrittweise */}
      {p.hilfeOeffnen &&
        p.aufgaben
          .filter((a) => a.hilfe)
          .map((a) => {
            const s = p.seiten[a.seite]
            if (!s) return null
            const genutzt = p.hilfen?.[String(a.nr)] ?? 0
            return (
              <Mitlauf key={`hilfe-${a.nr}`} x={s.x + s.w - 46} von={a.y - 4} bis={aufgabeEnde(a, p.aufgaben, p.felder, s)} hoehe={38}>
                <Tooltip
                  label={`Hilfekarten zu Aufgabe ${a.nr} (${
                    genutzt ? `${genutzt} von ${a.hilfe!.karten.length} geöffnet` : `${a.hilfe!.karten.length} Karten`
                  })`}
                >
                  <ActionIcon
                    variant="filled"
                    color="yellow"
                    radius="xl"
                    size="lg"
                    style={{ boxShadow: '0 1px 4px rgba(0,0,0,.18)' }}
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      p.hilfeOeffnen!(a, { x: r.left - 370, y: r.top })
                    }}
                    aria-label={`Hilfe zu Aufgabe ${a.nr}`}
                    data-hilfe-nr={a.nr}
                  >
                    <IconHelp size={20} />
                  </ActionIcon>
                </Tooltip>
              </Mitlauf>
            )
          })}
      {/* Bild vergrößern und markieren (25.10.2026): Lupe unten rechts am Bild, grün sobald es Markierungen trägt */}
      {p.bildOeffnen &&
        (p.bilder ?? []).map((b, i) => {
          const markiert = p.bildMarkiert?.(b, i) ?? false
          return (
            <Tooltip key={`bild-${b.id}`} label={markiert ? 'Bild mit Markierungen vergrößern' : 'Bild vergrößern und markieren'}>
              <ActionIcon
                variant="filled"
                color={markiert ? 'teal' : 'dark'}
                radius="xl"
                size="lg"
                style={{ position: 'absolute', left: b.x + b.w - 40, top: b.y + b.h - 40, zIndex: 20, boxShadow: '0 1px 4px rgba(0,0,0,.25)', opacity: 0.92 }}
                onClick={() => p.bildOeffnen!(i)}
                aria-label="Bild vergrößern"
                data-bild-zoom={b.id}
                data-bild-markiert={markiert || undefined}
              >
                <IconZoomIn size={20} />
              </ActionIcon>
            </Tooltip>
          )
        })}
      {/* Ampel links neben der Aufgabe (05.10.2026): rot = noch nicht, gelb = teilweise, grün = treffend */}
      {p.ampeln &&
        p.aufgaben.map((a) => (
          <AmpelZeichen
            key={`ampel-${a.nr}`}
            stand={p.ampeln![a.nr] ?? 'rot'}
            x={Math.max(0, a.x - (knopfDa(a.nr) ? knopfBreite + 8 : 4) - 16)}
            y={a.y - 1}
            nr={a.nr}
          />
        ))}
      {/* Feedback bleibt sichtbar, auch nach der letzten Runde (08.10.2026) – „prüfen lassen" nur, solange es geht */}
      {p.aufgaben
        .filter((a) => knopfDa(a.nr))
        .map((a) => {
          const liste = p.fb[String(a.nr)]
          const rest = p.pruefen ? p.runden - pruefRunden(liste) : 0
          return (
            <div key={a.nr} style={{ position: 'absolute', left: Math.max(2, a.x - knopfBreite - 6), top: a.y - 2, zIndex: 20 }} data-fb-fenster>
              <Tooltip label={rest > 0 ? `Feedback zu Aufgabe ${a.nr} (noch ${rest}×)` : 'Feedback ansehen'}>
                <ActionIcon
                  size="md"
                  radius="xl"
                  variant={liste?.length ? 'filled' : 'light'}
                  color={liste?.at(-1)?.einschaetzung === 'sicher' ? 'green' : 'blue'}
                  loading={p.laeuft === `a${a.nr}`}
                  onClick={() => (offenesFb === a.nr ? setOffenesFb(null) : setOffenesFb(a.nr))}
                  aria-label={`Feedback zu Aufgabe ${a.nr}`}
                  data-aufgabe-pruefen={a.nr}
                >
                  <IconMessageCircle size={16} />
                </ActionIcon>
              </Tooltip>
              {offenesFb === a.nr && (
                <Paper
                  withBorder
                  shadow="md"
                  p="xs"
                  w={p.loesungen?.[a.nr] ? 'min(560px, 80vw)' : 300}
                  style={{ position: 'absolute', left: knopfBreite + 8, top: 0 }}
                >
                  <Stack gap={6}>
                    <AufgabenFeedbackText liste={liste} />
                    {p.loesungen?.[a.nr] && <LoesungTeil nr={a.nr} html={p.loesungen[a.nr]} offenVorgabe={p.loesungenAuf} />}
                    {p.pruefFehler[String(a.nr)] && (
                      <Alert color="red" p="xs" data-pruef-fehler>
                        {p.pruefFehler[String(a.nr)]}
                      </Alert>
                    )}
                    {rest > 0 && p.pruefen ? (
                      <Button size="xs" loading={p.laeuft === `a${a.nr}`} onClick={() => void p.pruefen!(a.nr)} data-aufgabe-pruefen-los>
                        {liste?.length ? 'Noch einmal prüfen lassen' : `Aufgabe ${a.nr} prüfen lassen`}
                      </Button>
                    ) : p.pruefen ? (
                      <Text size="xs" c="dimmed" data-aufgabe-runden-aus>
                        Kein weiteres Feedback mehr zu dieser Aufgabe – mach mit der nächsten weiter oder reiche das Blatt ein.
                      </Text>
                    ) : null}
                  </Stack>
                </Paper>
              )}
            </div>
          )
        })}
    </div>
  )
}

/** Listenansicht (Telefon): je Aufgabe die Anweisung und ihre Felder */
function Liste(p: {
  felder: Feld[]
  aufgaben: AufgabeInfo[]
  antworten: Record<string, string>
  setze: (f: string, w: string) => void
  gesperrt: boolean
  /** Satzanfänge beim Tippen großschreiben (27.10.2026) */
  grossKlein?: boolean
  pruefen?: (nr: number) => Promise<void>
  /** ✓/✗ der letzten Einreichung je Feld (08.10.2026) */
  marken?: Record<string, FeldMarke>
  laeuft: string | null
  fb: BlattDaten['aufgabenFeedback']
  runden: number
  tinte: boolean
  /** Lösung je Aufgabe (26.10.2026) */
  loesungen?: Record<number, string>
  loesungenAuf?: boolean
  zumBlatt: (a: AufgabeInfo) => void
  /** Hilfekarten öffnen (06.10.2026) */
  hilfeOeffnen?: (a: AufgabeInfo, start?: { x: number; y: number }) => void
}): React.JSX.Element {
  const gruppen = useMemo(() => {
    // Auch Aufgaben ohne Felder, die auf dem Blatt gezeichnet werden (Diagramm, Zeitleiste …)
    const nummern = [...new Set([...p.felder.map((f) => f.nr), ...p.aufgaben.filter((a) => a.zeichnen).map((a) => a.nr)])].sort((a, b) => a - b)
    return nummern.map((nr) => ({ nr, aufgabe: p.aufgaben.find((a) => a.nr === nr), felder: p.felder.filter((f) => f.nr === nr) }))
  }, [p.felder, p.aufgaben])
  // Formulierungshilfen je Aufgabe aufgeklappt (26.11.2026)
  const [phrasenAuf, setPhrasenAuf] = useState<number | null>(null)
  return (
    <Stack data-blatt-liste>
      {p.tinte && (
        <Alert variant="light" color="blue">
          Auf dem Blatt gibt es Stift-Einträge – sie bleiben erhalten und zählen mit.
        </Alert>
      )}
      {gruppen.map((g) => {
        const liste = p.fb[String(g.nr)]
        const rest = p.runden - pruefRunden(liste)
        const zeichen = (id: string): React.ReactNode => {
          const m = p.marken?.[id]
          return markeGilt(m, p.antworten[id]) ? (
            <PruefZeichen marke={m.m} feld={id} stil={{ display: 'inline-flex', marginLeft: 6, verticalAlign: 'middle' }} />
          ) : null
        }
        return (
          <Card key={g.nr} withBorder padding="md">
            <Group justify="space-between" mb={6} wrap="nowrap" align="start">
              <Text fw={700} style={{ flex: 1, minWidth: 0 }}>
                {g.nr ? `Aufgabe ${g.nr}` : 'Weitere Felder'}
                {g.aufgabe?.anweisung ? (
                  <Text span fw={400}>
                    {' '}
                    – {g.aufgabe.anweisung}
                  </Text>
                ) : null}
              </Text>
              {g.aufgabe?.hilfe && p.hilfeOeffnen && (
                <Button
                  size="xs"
                  variant="light"
                  color="yellow"
                  leftSection={<IconHelp size={14} />}
                  onClick={() => p.hilfeOeffnen!(g.aufgabe!)}
                  style={{ flexShrink: 0 }}
                  data-hilfe-nr={g.nr}
                >
                  Hilfe
                </Button>
              )}
              {g.aufgabe?.phrasen?.length && g.felder.some((f) => f.art === 'zeilen' && (f.zeilen ?? 1) >= 2) ? (
                <Button
                  size="xs"
                  variant={phrasenAuf === g.nr ? 'filled' : 'light'}
                  color="indigo"
                  leftSection={<IconMessageDots size={14} />}
                  onClick={() => setPhrasenAuf((x) => (x === g.nr ? null : g.nr))}
                  style={{ flexShrink: 0 }}
                  data-phrasen-nr={g.nr}
                >
                  Wendungen
                </Button>
              ) : null}
              {p.pruefen && g.nr > 0 && rest > 0 && (
                <Button
                  size="xs"
                  variant="light"
                  loading={p.laeuft === `a${g.nr}`}
                  onClick={() => void p.pruefen!(g.nr)}
                  leftSection={<IconMessageCircle size={14} />}
                  style={{ flexShrink: 0 }}
                  data-listen-pruefen={g.nr}
                >
                  Prüfen
                </Button>
              )}
            </Group>
            <Stack gap={6}>
              {phrasenAuf === g.nr && g.aufgabe?.phrasen && <FormulierungsKasten hilfen={g.aufgabe.phrasen} schliessen={() => setPhrasenAuf(null)} />}
              {g.aufgabe?.zeichnen && (
                <Alert variant="light" color="grape" p="xs" data-auf-dem-blatt={g.nr}>
                  <Group justify="space-between" gap="xs">
                    <Text size="sm">Hier wird gezeichnet, beschriftet oder zugeordnet – das geht auf dem Blatt.</Text>
                    <Button size="xs" variant="light" color="grape" onClick={() => p.zumBlatt(g.aufgabe!)}>
                      Auf dem Blatt bearbeiten
                    </Button>
                  </Group>
                </Alert>
              )}
              {g.felder
                .filter((f) => !(g.aufgabe?.zeichnen && f.art === 'flaeche'))
                .map((f, i) =>
                  f.art === 'kreuz' ? (
                    <Checkbox
                      key={f.id}
                      label={
                        <>
                          {f.text || `Kästchen ${i + 1}`}
                          {zeichen(f.id)}
                        </>
                      }
                      checked={Boolean(p.antworten[f.id])}
                      disabled={p.gesperrt}
                      onChange={(e) => p.setze(f.id, e.currentTarget.checked ? 'x' : '')}
                      data-listen-feld={f.id}
                    />
                  ) : f.art === 'zeilen' && (f.zeilen ?? 1) > 1 ? (
                    <Textarea
                      key={f.id}
                      autosize
                      minRows={Math.min(6, f.zeilen ?? 2)}
                      label={`${i + 1}`}
                      value={p.antworten[f.id] ?? ''}
                      disabled={p.gesperrt}
                      onChange={(e) => p.setze(f.id, eingabeWert(e.currentTarget, p.grossKlein))}
                      data-listen-feld={f.id}
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                  ) : f.art === 'flaeche' ? (
                    <Textarea
                      key={f.id}
                      autosize
                      minRows={f.text ? 2 : 3}
                      label={f.text ? `${i + 1}. ${f.text}` : `${i + 1}`}
                      value={p.antworten[f.id] ?? ''}
                      disabled={p.gesperrt}
                      onChange={(e) => p.setze(f.id, eingabeWert(e.currentTarget, p.grossKlein))}
                      data-listen-feld={f.id}
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                  ) : (
                    <TextInput
                      key={f.id}
                      label={
                        <>
                          {f.art === 'luecke' ? `Lücke ${i + 1}` : f.text ? `${f.text} – Buchstabe/Nummer` : `Feld ${i + 1}`}
                          {zeichen(f.id)}
                        </>
                      }
                      value={p.antworten[f.id] ?? ''}
                      disabled={p.gesperrt}
                      onChange={(e) => p.setze(f.id, eingabeWert(e.currentTarget, p.grossKlein))}
                      data-listen-feld={f.id}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize={p.grossKlein ? 'sentences' : 'none'}
                      spellCheck={false}
                    />
                  )
                )}
              <AufgabenFeedbackText liste={liste} />
              {p.loesungen?.[g.nr] && <LoesungTeil nr={g.nr} html={p.loesungen[g.nr]} offenVorgabe={p.loesungenAuf} />}
              {liste?.length ? (
                <Badge variant="light" size="sm">
                  noch {Math.max(0, rest)}× Feedback
                </Badge>
              ) : null}
            </Stack>
          </Card>
        )
      })}
    </Stack>
  )
}

/*
 * Breite einer Lücke beim Online-Ausfüllen (18.11.2026, Befund der Lehrkraft: längerer Text verschwand in der kleinen
 * Lücke). Das Blatt bleibt, wie es ist – das Feld liegt darüber:
 *  1. Passt der Text, bleibt alles wie gedruckt.
 *  2. Etwas zu lang: Die Schrift wird kleiner (bis drei Viertel), die Lücke bleibt gleich breit.
 *  3. Noch länger oder beim Tippen: Das Feld wird nach rechts breiter, weiß hinterlegt mit leichtem Schatten, damit es
 *     lesbar über dem Text daneben liegt – höchstens bis kurz vor die NÄCHSTE Lücke derselben Zeile bzw. bis zum
 *     Seitenrand (sonst ließe sich die nächste Lücke nicht mehr antippen). Reicht auch das nicht, wird die Schrift
 *     weiter kleiner (bis 60 %).
 */
const LUECKE_MINDEST = 0.6
/** Rechter Rand für eine Lücke: Seitenrand oder kurz vor dem nächsten Feld in derselben Zeile */
function lueckenRand(f: Feld, felder: Feld[], seite: Seite | undefined): number {
  let rand = seite ? seite.x + seite.w - 8 : f.x + f.w * 3
  const mitte = f.y + f.h / 2
  for (const g of felder) {
    if (g === f || g.seite !== f.seite || g.x <= f.x + 1) continue
    if (Math.abs(g.y + g.h / 2 - mitte) < Math.max(f.h, 12)) rand = Math.min(rand, g.x - 4)
  }
  return rand
}
let messFlaeche: CanvasRenderingContext2D | null | undefined
function textBreite(text: string, schrift: number): number {
  if (messFlaeche === undefined) messFlaeche = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
  if (!messFlaeche) return text.length * schrift * 0.6
  messFlaeche.font = `${schrift}px "Segoe Print", "Comic Sans MS", system-ui, sans-serif`
  return messFlaeche.measureText(text).width
}
const LUECKE_POLSTER = 10
const LUECKE_KLEINSTE = 0.75
function lueckenGroesse(wert: string, f: { x: number; w: number }, schrift: number, rechterRand: number, fokus: boolean): React.CSSProperties {
  if (!wert) return {}
  const voll = textBreite(wert, schrift) + LUECKE_POLSTER
  if (voll <= f.w) return {}
  const platz = Math.max(f.w, rechterRand - f.x)
  const ueberBlatt = (breite: number, groesse: number): React.CSSProperties => ({
    width: Math.min(platz, Math.ceil(breite)),
    fontSize: groesse,
    background: '#fff',
    boxShadow: '0 1px 4px rgba(0,0,0,.18)',
    borderRadius: 3,
    zIndex: 16
  })
  // Breite bei Schriftmaßstab s
  const noetig = (s: number): number => (voll - LUECKE_POLSTER) * s + LUECKE_POLSTER
  // Passt es nicht einmal über dem Blatt: so klein wie nötig (bis 60 %), Feld so breit wie möglich
  const knapp = (): React.CSSProperties =>
    ueberBlatt(platz, Math.max(9, schrift * Math.max(LUECKE_MINDEST, (platz - LUECKE_POLSTER) / (voll - LUECKE_POLSTER))))
  if (fokus) return noetig(1) <= platz ? ueberBlatt(voll, schrift) : knapp()
  if (noetig(LUECKE_KLEINSTE) <= f.w) return { fontSize: Math.max(9, (schrift * (f.w - LUECKE_POLSTER)) / (voll - LUECKE_POLSTER)) }
  return noetig(LUECKE_KLEINSTE) <= platz ? ueberBlatt(noetig(LUECKE_KLEINSTE), Math.max(9, schrift * LUECKE_KLEINSTE)) : knapp()
}

const MARKE_TEXT: Record<FeldMarke['m'], string> = { r: 'richtig', f: 'falsch', fehlt: 'Hier wäre richtig gewesen' }

/** ✓ (grün), ✗ (rot) bzw. Hinweis auf das Fehlende (orange) an einem geprüften Feld (08.10.2026) */
/**
 * Wert eines Textfelds nach dem Tippen (27.10.2026): mit Groß-/Kleinschreibung automatisch wird ein eben getippter Kleinbuchstabe
 * am Satzanfang groß (shared/grossKlein.ts); der Wert wird direkt im Feld gesetzt, damit die Schreibmarke stehen bleibt.
 */
function eingabeWert(el: HTMLInputElement | HTMLTextAreaElement, grossKlein?: boolean, feldanfang = true): string {
  if (!grossKlein) return el.value
  const pos = el.selectionStart ?? el.value.length
  const neu = grossAmSatzanfang(el.value, pos, feldanfang)
  if (neu === null) return el.value
  el.value = neu
  try {
    el.setSelectionRange(pos, pos)
  } catch {
    /* Feldart ohne Auswahl */
  }
  return neu
}

function PruefZeichen({ marke, stil, feld }: { marke: FeldMarke['m']; stil?: React.CSSProperties; feld: string }): React.JSX.Element {
  const farbe = marke === 'r' ? '#2f9e44' : marke === 'f' ? '#e03131' : '#f08c00'
  return (
    <span
      role="img"
      aria-label={MARKE_TEXT[marke]}
      title={MARKE_TEXT[marke]}
      data-pruef-marke={marke}
      data-pruef-feld={feld}
      style={{
        width: 16,
        height: 16,
        borderRadius: '50%',
        background: marke === 'fehlt' ? '#fff' : farbe,
        border: `2px solid ${farbe}`,
        color: marke === 'fehlt' ? farbe : '#fff',
        fontSize: 11,
        fontWeight: 800,
        lineHeight: 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        ...stil
      }}
    >
      {marke === 'r' ? '✓' : marke === 'f' ? '✗' : '!'}
    </span>
  )
}

const AMPEL_TEXT: Record<Ampel, string> = {
  rot: 'Noch nicht (treffend) bearbeitet',
  gelb: 'Teilweise treffend erledigt',
  gruen: 'Treffend erledigt'
}

/** Kleine Ampel neben der Aufgabe – drei Lichter, das zutreffende leuchtet */
function AmpelZeichen({ stand, x, y, nr }: { stand: Ampel; x: number; y: number; nr: number }): React.JSX.Element {
  const licht = (farbe: Ampel, an: string): React.JSX.Element => (
    <span
      style={{
        display: 'block',
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: stand === farbe ? an : '#d0d4d9',
        boxShadow: stand === farbe ? `0 0 4px ${an}` : 'none'
      }}
    />
  )
  return (
    <Tooltip label={`Aufgabe ${nr}: ${AMPEL_TEXT[stand]}`}>
      <div
        data-ampel={stand}
        data-ampel-nr={nr}
        aria-label={`Aufgabe ${nr}: ${AMPEL_TEXT[stand]}`}
        style={{
          position: 'absolute',
          left: x,
          top: y,
          zIndex: 19,
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          padding: 2,
          borderRadius: 6,
          background: '#2b2f33'
        }}
      >
        {licht('rot', '#e03131')}
        {licht('gelb', '#f59f00')}
        {licht('gruen', '#2f9e44')}
      </div>
    </Tooltip>
  )
}

/** Gesperrte Aufgaben und (noch) verborgene Merkkästen im Blatt ausblenden – Platz bleibt, ein Hinweis steht darauf */
/**
 * Materialien zu gesperrten Aufgaben (06.10.2026, Befund der Lehrkraft: „das Material für spätere Aufgaben ist von Anfang
 * an sichtbar"). Ein Material erscheint mit der ersten Aufgabe, die es nennt („M2"); nennt keine es, mit der nächsten
 * Aufgabe danach. Grundlage sind die Bausteinmarken des Blatts (`.ws-flow[data-fluss]`, auch für Fortsetzungsstücke).
 */
export function materialSperren(doc: Document, bis: number): void {
  const eintraege = new Map<string, { nr?: number; mat?: string; bloecke: HTMLElement[]; text: string }>()
  const reihenfolge: string[] = []
  let nr = 0
  for (const f of Array.from(doc.querySelectorAll<HTMLElement>('.ws-flow[data-fluss]'))) {
    const id = f.dataset.fluss ?? ''
    let e = eintraege.get(id)
    if (!e) {
      e = { bloecke: [], text: '' }
      eintraege.set(id, e)
      reihenfolge.push(id)
    }
    const block = (f.firstElementChild as HTMLElement | null) ?? f
    e.bloecke.push(block)
    e.text += ` ${f.textContent ?? ''}`
    if (block.classList.contains('ws-task') && !block.classList.contains('ws-continued') && e.nr === undefined) e.nr = ++nr
    const marke = f.querySelector('.ws-material-no')?.textContent?.trim()
    if (marke && !e.mat) e.mat = marke
  }
  const aufgaben = reihenfolge.map((id) => eintraege.get(id)!).filter((e) => e.nr !== undefined)
  reihenfolge.forEach((id, i) => {
    const e = eintraege.get(id)!
    if (!e.mat || e.nr !== undefined) return
    const muster = new RegExp(`\\b${e.mat}\\b`)
    const nennen = aufgaben.filter((a) => muster.test(a.text)).map((a) => a.nr!)
    const naechste = reihenfolge
      .slice(i + 1)
      .map((x) => eintraege.get(x)!.nr)
      .find((n) => n !== undefined)
    const ab = nennen.length ? Math.min(...nennen) : naechste ?? 1
    const zu = ab > bis
    for (const b of e.bloecke) {
      b.classList.toggle('sa-gesperrt', zu)
      if (zu) b.setAttribute('data-sperre', `${e.mat} erscheint mit Aufgabe ${ab}.`)
      else b.removeAttribute('data-sperre')
    }
  })
}

function sperrenAnwenden(doc: Document, bis: number, merkZeigen: boolean): void {
  if (!doc.getElementById('sa-sperre-stil')) {
    const st = doc.createElement('style')
    st.id = 'sa-sperre-stil'
    st.textContent = `.sa-gesperrt{position:relative;visibility:hidden}
.sa-gesperrt::before{content:attr(data-sperre);visibility:visible;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:4mm;border:0.4mm dashed #adb5bd;border-radius:2mm;background:#f8f9fa;color:#495057;font-size:0.9em;z-index:2}`
    doc.head.appendChild(st)
  }
  let nr = 0
  for (const t of Array.from(doc.querySelectorAll<HTMLElement>('.ws-task'))) {
    if (!t.classList.contains('ws-continued')) nr++
    const zu = nr > bis
    t.classList.toggle('sa-gesperrt', zu)
    if (zu) t.setAttribute('data-sperre', `Aufgabe ${nr} wird freigeschaltet, sobald Aufgabe ${bis} mindestens teilweise gelöst ist.`)
    else t.removeAttribute('data-sperre')
  }
  materialSperren(doc, bis)
  // Tipps, Satzanfänge, Wortspeicher zu gesperrten Aufgaben (06.10.2026)
  for (const h of Array.from(doc.querySelectorAll<HTMLElement>('[data-hilfe-fuer]'))) {
    if (h.classList.contains('ws-scaffold-hilfekarten')) continue
    const fuer = Number(h.dataset.hilfeFuer)
    const zu = fuer > bis
    h.classList.toggle('sa-gesperrt', zu)
    if (zu) h.setAttribute('data-sperre', `Diese Hilfe erscheint mit Aufgabe ${fuer}.`)
    else h.removeAttribute('data-sperre')
  }
  /*
   * Nur Kästen NACH der ersten Aufgabe warten aufs Ende (06.10.2026, Befund der Lehrkraft: auch der Einstiegskasten
   * zu Beginn des Blatts verschwand). Was vor der ersten Aufgabe steht – Einstieg, Vorwissen – braucht man zum Arbeiten.
   */
  let nachAufgabe = false
  for (const m of Array.from(doc.querySelectorAll<HTMLElement>('.ws-task, .ws-info'))) {
    if (m.classList.contains('ws-task')) {
      nachAufgabe = true
      continue
    }
    const zu = nachAufgabe && !merkZeigen
    m.classList.toggle('sa-gesperrt', zu)
    if (zu) m.setAttribute('data-sperre', 'Dieser Merkkasten erscheint, wenn alle Aufgaben bearbeitet sind.')
    else m.removeAttribute('data-sperre')
  }
}
