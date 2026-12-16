import { DesignTemplate, FooterSlot, PRINT_MARGINS, geltenderKopfStil, type KopfStil } from '@shared/design'
import type { WorksheetMeta } from '../model/types'
import { kiVermerkText, vermerkSichtbar } from '@shared/kiKennzeichnung'
import type { CitationStyle } from '@shared/types'
import { CANARY_STYLE } from '../../../shared/aiCanary'
import { RichText } from '../../../shared/richtext/RichText'
import { fachPfad, ueberthemaVon, type UeberthemaStil } from '../../../shared/ueberthema'
import { abdunkeln, akzentFarbe, akzentSchrift, aufhellen, fachKuerzel, musterEbene, musterGroesse, musterHintergrund } from '../../../shared/fachfarben'
import { KOPF_LABELS, SEITE, type KopfLabels, type KopfSprache } from '../../../shared/kopfSprache'
import { linieMmFuerMeta } from '../didactics/schreibraum'

export interface PageInfo {
  /** Titel in der Kopfzeile direkt im Blatt ändern (27.09.2026) – fehlt = nur lesen */
  onTitle?: (title: string) => void
  design: DesignTemplate
  meta: WorksheetMeta
  logo: string | null
  schoolName: string
  /** Schriftgröße/Zeilenabstand (aus Vorlage oder Lerngruppen-Profil) */
  fontPt: number
  lineHeight: number
  isKey: boolean
  /** Sprache der festen Beschriftungen (Name, Klasse, Datum) – bei Englischarbeiten englisch */
  language?: KopfSprache
  /** z. B. „★★" bei getrennten Niveau-Blättern */
  levelMark?: string
  /** Regelwerk für die Quellenangaben auf der Nachweisseite */
  citationStyle?: CitationStyle
  /** Unsichtbarer Satz, der eine KI-Nutzung sichtbar macht (leer = aus) */
  canary?: string
}

/** Titel im Kopf; im Lösungsteil mit dem Begriff des Moduls („– Lösungen", „– Erwartungshorizont"). */
export const kopfTitel = (meta: WorksheetMeta, isKey: boolean): string => (meta.title || meta.topic) + (isKey ? ` – ${meta.loesungsBegriff || 'Lösungen'}` : '')

/**
 * Überthema im Kopf (Paket 11) – wie es die Designvorlage darstellen lässt.
 * - `fachZeile`: der Fachteil der Zeile unter dem Titel („Biologie › Ökologie" beim Pfad);
 * - `block`: das Überthema als eigener Block rechts im Kopf (Fach links / Überthema rechts
 *   bzw. betont mit dem Fach klein darüber) – bewusst beim Kopfband und nicht bei der
 *   Blattüberschrift.
 * Ohne Überthema bleibt alles wie vor Paket 11: kein Block, kein einsamer Pfeil.
 * Vorschau und Word-Export (export/docx.ts) lesen beide hier.
 */
export interface KopfUeberthema {
  stil: UeberthemaStil
  ueber: string
  fachZeile: string
  block: { fach: string; thema: string } | null
}

export function kopfUeberthema(info: PageInfo): KopfUeberthema {
  const stil = info.design.header.overTopicStyle ?? 'path'
  // „Fach abschalten" am Blatt (15.12.2026) wirkt wie „Fach nicht zeigen" in der Vorlage
  const fach = info.design.header.showSubject && !info.meta.fachAus ? info.meta.subjectLabel : ''
  const ueber = ueberthemaVon(info.meta)
  if (!ueber || stil === 'path') return { stil, ueber, fachZeile: fachPfad(fach, ueber), block: null }
  if (stil === 'split') return { stil, ueber, fachZeile: fach, block: { fach: '', thema: ueber } }
  return { stil, ueber, fachZeile: '', block: { fach, thema: ueber } }
}

/** Text vor dem Titel im kompakten Kopf: Fach bzw. „Fach › Überthema" (Pfad) */
export function kompaktVorTitel(info: PageInfo): string {
  const u = kopfUeberthema(info)
  const fach = u.stil === 'path' ? u.fachZeile : info.design.header.showSubject && !info.meta.fachAus ? info.meta.subjectLabel : ''
  return fach ? `${fach} · ` : ''
}

export function sidebarText(info: PageInfo): string {
  const s = info.design.sidebar
  if (s.content === 'subject') return info.meta.subjectLabel
  if (s.content === 'topic') return info.meta.topic || info.meta.title
  // Paket 11: das Überthema allein oder als Pfad hinter dem Fach (ohne Überthema nur das Fach)
  if (s.content === 'overTopic') return ueberthemaVon(info.meta)
  if (s.content === 'subjectOverTopic') return fachPfad(info.meta.subjectLabel, ueberthemaVon(info.meta))
  if (s.content === 'custom') return s.customText
  return ''
}

export function footerSlotText(slot: FooterSlot, info: PageInfo, page: number, pages: number): string {
  switch (slot) {
    case 'schoolName':
      return info.schoolName
    case 'subject':
      return info.meta.subjectLabel
    case 'topic':
      return info.meta.topic || info.meta.title
    case 'date':
      return new Date().toLocaleDateString('de-DE')
    case 'pageNumber':
      return pages > 1 ? `${SEITE[info.language ?? 'de']} ${page} / ${pages}` : ''
    case 'custom':
      return info.design.footer.customText
    default:
      return ''
  }
}

export const MM_PX = 96 / 25.4

/** Innenabstände der Inhaltsfläche in mm (Seitenrand + Seitenleiste). */
export function contentInsets(design: DesignTemplate): {
  left: number
  right: number
  top: number
  bottom: number
} {
  // Druckränder: nie näher als PRINT_MARGINS.minMm an der Kante, links optional Lochrand
  const m = Math.max(PRINT_MARGINS.minMm, design.page.marginMm)
  const left = design.page.holePunchMargin !== false ? Math.max(m, PRINT_MARGINS.holePunchMm) : m
  const sb = sidebarBox(design)
  return {
    left: sb && design.sidebar.side === 'left' ? Math.max(left, sb.start + design.sidebar.widthMm + 4) : left,
    right: sb && design.sidebar.side === 'right' ? Math.max(m, sb.start + design.sidebar.widthMm + 4) : m,
    top: m,
    bottom: Math.max(PRINT_MARGINS.footerMm, m)
  }
}

/** Lage der Seitenleiste: im bedruckbaren Bereich, links hinter dem Lochrand. */
export function sidebarBox(design: DesignTemplate): { start: number } | null {
  if (!design.sidebar.show) return null
  const holes = design.page.holePunchMargin !== false && design.sidebar.side === 'left'
  return {
    start: holes ? PRINT_MARGINS.holePunchMm - 5 : PRINT_MARGINS.bleedSafeMm
  }
}

/** Feste Beschriftungen in der Sprache des Faches */
/**
 * Beschriftungen und „Seite" in der Sprache des Kopfes – seit 30.09.2026 für alle Schulfremdsprachen
 * an einer Stelle (shared/kopfSprache.ts); SEITE bleibt hier für bestehende Importe erhalten.
 */
export { SEITE }

export const pageLabels = (info: PageInfo): KopfLabels => KOPF_LABELS[info.language ?? 'de']

/** Steht nur das Datum an, passt es neben den Titel – das spart eine ganze Zeile. */
export function dateInTitleRow(info: PageInfo): boolean {
  const f = info.design.header.fields
  return !info.isKey && Boolean(f.date) && !f.name && !f.class
}

/** Kleines Datumsfeld für die Titelzeile */
function DateField({ info }: { info: PageInfo }): React.JSX.Element {
  return (
    <div className="ws-field ws-field-date ws-field-inline">
      <span>{pageLabels(info).date}</span>
      <span className="ws-field-line" />
    </div>
  )
}

function Fields({ info }: { info: PageInfo }): React.JSX.Element | null {
  const f = info.design.header.fields
  const labels = pageLabels(info)
  if (info.isKey || (!f.name && !f.date && !f.class)) return null
  // Nur das Datum: Es steht dann in der Titelzeile, nicht in einer eigenen Zeile
  if (dateInTitleRow(info)) return null
  const dateOnly = false
  return (
    <div className={`ws-fields ${dateOnly ? 'ws-fields-date-only' : ''}`}>
      {f.name && (
        <div className="ws-field ws-field-name">
          <span>{labels.name}</span>
          <span className="ws-field-line" />
        </div>
      )}
      {f.class && (
        <div className="ws-field ws-field-class">
          <span>{labels.class}</span>
          <span className="ws-field-line" />
        </div>
      )}
      {f.date && (
        <div className="ws-field ws-field-date">
          <span>{labels.date}</span>
          <span className="ws-field-line" />
        </div>
      )}
    </div>
  )
}

function Logo({ info, heightMm }: { info: PageInfo; heightMm: number }): React.JSX.Element | null {
  if (!info.design.header.showLogo || !info.logo) return null
  return <img className="ws-logo" src={info.logo} alt="Schullogo" style={{ height: `${heightMm}mm` }} />
}

/** Überthema als eigener Block im Kopf (Fach links / Überthema rechts bzw. betont) */
function UeberthemaBlock({ u }: { u: KopfUeberthema }): React.JSX.Element | null {
  if (!u.block) return null
  return (
    <div className={`ws-ueberthema ws-ueberthema-${u.stil}`} data-ueberthema={u.ueber}>
      {u.block.fach && <span className="ws-ueberthema-fach">{u.block.fach}</span>}
      <span className="ws-ueberthema-thema">{u.block.thema}</span>
    </div>
  )
}

/** „Klasse 9" in der Sprache des Kopfes – leer ohne Jahrgang oder wenn am Blatt abgeschaltet (15.12.2026) */
export const kopfKlasse = (info: PageInfo): string => (info.meta.grade && !info.meta.klasseAus ? pageLabels(info).grade(info.meta.grade) : '')

/**
 * Farben der neuen Köpfe (15.12.2026): Fachfarbe der Vorlage, ein tiefer Ton für Verläufe, ein heller für Flächen und
 * die Akzentfarbe zur Fachfarbe (shared/fachfarben.ts › akzentFarbe) – als CSS-Variablen an der Seite (ws.css).
 */
export function kopfFarben(accent: string): Record<string, string> {
  const akzent = akzentFarbe(accent)
  return {
    '--ws-accent-tief': abdunkeln(accent, 0.38),
    '--ws-accent-hell': aufhellen(accent, 0.88),
    '--ws-akzent': akzent,
    '--ws-akzent-schrift': akzentSchrift(akzent)
  }
}

/** Was in den neuen Köpfen als Etikett steht: Fach, Überthema, Klasse (jeweils abschaltbar) */
export function kopfEtiketten(info: PageInfo): { fach: string; ueber: string; klasse: string } {
  return {
    fach: info.design.header.showSubject && !info.meta.fachAus ? info.meta.subjectLabel : '',
    ueber: ueberthemaVon(info.meta),
    klasse: kopfKlasse(info)
  }
}

/** Buchstaben der Seitenmarke: Fachkürzel (E, Bio …), sonst der Anfang des Fachs */
export function markenKuerzel(info: PageInfo): string {
  const k = fachKuerzel(info.meta.subjectId) ?? info.meta.subjectLabel?.trim().slice(0, 1) ?? ''
  return k.length > 3 ? k.slice(0, 3) : k
}

/**
 * Die neuen Köpfe (15.12.2026, Entwürfe 1–4, Entscheidung der Lehrkraft): Band mit Akzent, Seitenmarke, Karteireiter,
 * Klar und groß. Logo und Schulname stehen in jedem Stil mit; Name/Klasse/Datum wie bisher darunter bzw. das Datum
 * allein rechts in der Titelzeile. Der Word-Export baut dieselben Stile nach (export/docx/kopf.ts › neuerKopfWord).
 */
function NeuerKopf({ info, stil }: { info: PageInfo; stil: Exclude<KopfStil, 'klassisch'> }): React.JSX.Element {
  const h = info.design.header
  const title = kopfTitel(info.meta, info.isKey)
  const e = kopfEtiketten(info)
  const datum = dateInTitleRow(info) ? <DateField info={info} /> : null
  const logo = info.logo && h.showLogo ? (
    <div className="ws-kopf-logo">
      <Logo info={info} heightMm={Math.min(h.logoHeightMm, stil === 'band' ? 13 : 15)} />
    </div>
  ) : null
  const schule = h.showSchoolName && info.schoolName ? <div className="ws-school">{info.schoolName}</div> : null
  const titel = h.showTitle ? (
    <div className="ws-title">
      <RichText value={title} inline editable={Boolean(info.onTitle) && !info.isKey} onChange={info.onTitle} />
    </div>
  ) : null
  const badge =
    (h.showSheetNumber && info.meta.sheetNumber) || info.levelMark ? (
      <div className="ws-sheetno">
        {h.showSheetNumber && info.meta.sheetNumber && <span>AB {info.meta.sheetNumber}</span>}
        {info.levelMark && <span className="ws-level-mark">{info.levelMark}</span>}
      </div>
    ) : null
  const pfad = [fachPfad(e.fach, e.ueber), h.customText].filter(Boolean).join(' · ')

  if (stil === 'band') {
    const pills = [
      e.fach && <span key="f" className="ws-kopf-pill ws-kopf-pill-akzent">{e.fach}</span>,
      e.ueber && <span key="u" className="ws-kopf-pill" data-ueberthema={e.ueber}>{e.ueber}</span>,
      e.klasse && <span key="k" className="ws-kopf-pill">{e.klasse}</span>,
      h.customText && <span key="c" className="ws-kopf-pill">{h.customText}</span>
    ].filter(Boolean)
    return (
      <header className="ws-header ws-kopf ws-kopf-band" data-kopf-stil="band">
        <div className="ws-kopf-flaeche">
          <div className="ws-head-text">
            {schule}
            {titel}
            {(pills.length > 0 || datum) && (
              <div className="ws-kopf-zeile">
                <div className="ws-kopf-pills">{pills}</div>
                {datum}
              </div>
            )}
          </div>
          {badge}
          {logo}
        </div>
        <Fields info={info} />
      </header>
    )
  }
  if (stil === 'marke') {
    const kuerzel = e.fach ? markenKuerzel(info) : ''
    const jahrgang = e.klasse ? String(info.meta.grade) : ''
    const unter = [fachPfad('', e.ueber), h.customText].filter(Boolean).join(' · ')
    return (
      <header className="ws-header ws-kopf ws-kopf-marke" data-kopf-stil="marke">
        <div className="ws-kopf-flaeche">
          {(kuerzel || jahrgang) && (
            <div className="ws-kopf-markenfeld" aria-label={[e.fach, e.klasse].filter(Boolean).join(', ')}>
              <b>{kuerzel || jahrgang}</b>
              {kuerzel && jahrgang && <span>{jahrgang}</span>}
            </div>
          )}
          <div className="ws-head-text">
            {schule}
            {titel}
            <div className="ws-kopf-linie" />
            {unter && <div className="ws-subject" data-ueberthema={e.ueber || undefined}>{unter}</div>}
          </div>
          {badge}
          {datum}
          {logo}
        </div>
        <Fields info={info} />
      </header>
    )
  }
  if (stil === 'reiter') {
    const reiter = [e.fach, e.ueber, e.klasse].filter(Boolean).join(' · ')
    return (
      <header className={`ws-header ws-kopf ws-kopf-reiter ${reiter ? '' : 'ws-kopf-ohne-reiter'}`} data-kopf-stil="reiter">
        {reiter && (
          <span className="ws-kopf-reitertext" data-ueberthema={e.ueber || undefined}>
            {reiter}
          </span>
        )}
        <div className="ws-kopf-flaeche">
          {logo}
          <div className="ws-head-text">
            {schule}
            {titel}
            {h.customText && <div className="ws-subject">{h.customText}</div>}
          </div>
          {badge}
          {datum}
        </div>
        <Fields info={info} />
      </header>
    )
  }
  const unterzeile = [pfad, e.klasse].filter(Boolean).join(' · ')
  return (
    <header className="ws-header ws-kopf ws-kopf-klar" data-kopf-stil="klar">
      <div className="ws-kopf-flaeche">
        {logo}
        <div className="ws-head-text">
          {schule}
          {titel}
          {unterzeile && <div className="ws-subject" data-ueberthema={e.ueber || undefined}>{unterzeile}</div>}
        </div>
        {badge}
        {datum}
      </div>
      <div className="ws-kopf-balken" aria-hidden="true">
        <span />
        <span />
      </div>
      <Fields info={info} />
    </header>
  )
}

function FullHeader({ info }: { info: PageInfo }): React.JSX.Element {
  const h = info.design.header
  const title = kopfTitel(info.meta, info.isKey)
  const u = kopfUeberthema(info)
  const subjectLine = [u.fachZeile, kopfKlasse(info)].filter(Boolean).join(' · ')
  const neu = geltenderKopfStil(info.design, info.meta.kopfStil)
  if (neu !== 'klassisch') return <NeuerKopf info={info} stil={neu} />
  /*
   * Nur das Datum: Es steht rechts in der Zeile UNTER dem Titel (Fach · Klasse), nicht als eigene Spalte
   * neben ihm (05.10.2026, Befund der Lehrkraft) – sonst hielt die Spalte auch ohne Sternchen/AB-Nummer
   * darüber ihre Breite frei, und der Titel brach mitten im freien Platz um.
   */
  const datumUnten = dateInTitleRow(info) && h.layout !== 'centered'
  const meta = (
    <div className="ws-head-text">
      {h.showSchoolName && info.schoolName && <div className="ws-school">{info.schoolName}</div>}
      {/* Auch der Kopf: ein Mathematikblatt kann „Rechnen mit $a^m \cdot a^n$" heissen */}
      {h.showTitle && (
        <div className="ws-title">
          <RichText value={title} inline editable={Boolean(info.onTitle) && !info.isKey} onChange={info.onTitle} />
        </div>
      )}
      {(subjectLine || h.customText || datumUnten) && (
        <div className="ws-subject-zeile">
          {(subjectLine || h.customText) && (
            <div className="ws-subject" data-ueberthema={u.stil === 'path' && u.ueber ? u.ueber : undefined}>
              {[subjectLine, h.customText].filter(Boolean).join(' · ')}
            </div>
          )}
          {datumUnten && <DateField info={info} />}
        </div>
      )}
    </div>
  )
  const block = <UeberthemaBlock u={u} />
  const badge =
    h.showSheetNumber || info.levelMark ? (
      <div className="ws-sheetno">
        {h.showSheetNumber && info.meta.sheetNumber && <span>AB {info.meta.sheetNumber}</span>}
        {info.levelMark && <span className="ws-level-mark">{info.levelMark}</span>}
      </div>
    ) : null

  if (h.layout === 'colorBand') {
    return (
      <header className="ws-header ws-header-band">
        <div className="ws-band">
          {info.logo && h.showLogo && (
            <div className="ws-band-logo">
              <Logo info={info} heightMm={h.logoHeightMm} />
            </div>
          )}
          {meta}
          {block}
          {badge}
        </div>
        <Fields info={info} />
      </header>
    )
  }
  if (h.layout === 'centered') {
    return (
      <header className="ws-header ws-header-centered">
        <Logo info={info} heightMm={h.logoHeightMm} />
        {meta}
        {block}
        {badge}
        {dateInTitleRow(info) && <DateField info={info} />}
        <Fields info={info} />
      </header>
    )
  }
  return (
    <header className={`ws-header ws-header-row ${h.layout === 'logoRight' ? 'ws-header-reverse' : ''}`}>
      <div className="ws-head-row">
        <Logo info={info} heightMm={h.logoHeightMm} />
        {meta}
        {block}
        {badge}
      </div>
      <Fields info={info} />
    </header>
  )
}

function CompactHeader({ info }: { info: PageInfo }): React.JSX.Element {
  const title = kopfTitel(info.meta, info.isKey)
  const u = kopfUeberthema(info)
  return (
    <header className="ws-header ws-header-compact">
      {info.design.header.showLogo && info.logo && <img className="ws-logo" src={info.logo} alt="Schullogo" style={{ height: '7mm' }} />}
      <span className="ws-compact-text" data-ueberthema={u.stil === 'path' && u.ueber ? u.ueber : undefined}>
        {kompaktVorTitel(info)}
        <RichText value={title} inline editable={Boolean(info.onTitle) && !info.isKey} onChange={info.onTitle} />
      </span>
      {/* Auf Folgeseiten genügt das Überthema selbst – rechts, ohne das Fach ein zweites Mal */}
      {u.block && (
        <span className="ws-compact-ueberthema" data-ueberthema={u.ueber}>
          {u.ueber}
        </span>
      )}
      {info.levelMark && <span className="ws-level-mark">{info.levelMark}</span>}
    </header>
  )
}

/** Eine A4-Seite mit Kopf, Fuß und Seitenleiste nach Designvorlage. */
export function PageFrame({
  info,
  page,
  pages,
  children,
  quer,
  rand,
  seitenName
}: {
  info: PageInfo
  /** 1-basiert */
  page: number
  pages: number
  /** Seite außerhalb der Zählung (16.12.2026): ihr Name statt „Seite x / y" – ohne Marken, die Seitenauswahl zählt sie nicht */
  seitenName?: string
  children?: React.ReactNode
  /** Querformat (06.10.2026) */
  quer?: boolean
  /** Werkzeug am Seitenrand (Editor: Hoch/Quer umschalten) – steht außerhalb des Satzspiegels */
  rand?: React.ReactNode
}): React.JSX.Element {
  const d = info.design
  const insets = contentInsets(d)
  const first = page === 1
  /*
   * Die Seitenzahl mit Marken (01.10.2026): Bei einer Seitenauswahl zählt
   * shared/export/seitenAuswahl.ts die Zahlen für die Auswahl neu („Seite 1 / 5" statt „1 / 9").
   */
  const footerTexts: React.ReactNode[] = [d.footer.left, d.footer.center, d.footer.right].map((slot) =>
    slot === 'pageNumber' && seitenName ? (
      seitenName
    ) : slot === 'pageNumber' && pages > 1 ? (
      <span data-sa-zahl="">
        {SEITE[info.language ?? 'de']} <span data-sa-nr="">{page}</span> / <span data-sa-von="">{pages}</span>
      </span>
    ) : (
      footerSlotText(slot, info, page, pages)
    )
  )
  const style = {
    fontFamily: d.page.fontFamily,
    fontSize: `${info.fontPt}pt`,
    lineHeight: info.lineHeight,
    ['--ws-accent' as string]: d.page.accentColor,
    // Neue Köpfe (15.12.2026): tiefer und heller Ton der Fachfarbe, Akzentfarbe dazu
    ...kopfFarben(d.page.accentColor),
    // Abstand zwischen Bausteinen: eine Leerzeile mit einfachem Zeilenabstand der Blattschrift (05.10.2026, ws.css .ws-block)
    ['--ws-leerzeile' as string]: `${(info.fontPt * 1.2).toFixed(2)}pt`,
    // Schreiblinien nach Jahrgang (02.10.2026, didactics/schreibraum.ts) – SheetPages rechnet mit derselben Zahl
    ['--ws-linie' as string]: `${linieMmFuerMeta(info.meta)}mm`,
    // Farbe + Muster (30.09.2026): Farbband und Seitenleiste tragen das Muster des Fachs (ws.css)
    ['--ws-accent-muster' as string]: musterEbene(d.page.accentMuster, 'mm'),
    ['--ws-accent-muster-groesse' as string]: musterGroesse(d.page.accentMuster, 'mm')
  } as React.CSSProperties

  return (
    <div className={quer ? 'ws-page ws-page-quer' : 'ws-page'} style={style} data-seite-format={quer ? 'quer' : 'hoch'}>
      {rand}
      {/*
        Unsichtbarer KI-Test: für Lernende auf Papier und am Bildschirm nicht zu sehen,
        beim Kopieren des PDF-Textes aber enthalten. Steht nur auf dem Schülerblatt.
      */}
      {info.canary && !info.isKey && (
        <p style={CANARY_STYLE} aria-hidden>
          {info.canary}
        </p>
      )}
      {d.sidebar.show && (
        <div
          className={`ws-sidebar ws-sidebar-${d.sidebar.side}`}
          style={{
            width: `${d.sidebar.widthMm}mm`,
            background: d.sidebar.color === d.page.accentColor ? musterHintergrund(d.sidebar.color, d.page.accentMuster, 'mm') : d.sidebar.color,
            [d.sidebar.side]: `${sidebarBox(d)!.start}mm`,
            top: `${PRINT_MARGINS.bleedSafeMm}mm`,
            bottom: `${PRINT_MARGINS.bleedSafeMm}mm`,
            borderRadius: '1.5mm'
          }}
        >
          <span className="ws-sidebar-text">{sidebarText(info)}</span>
        </div>
      )}
      <div
        className="ws-content"
        style={{
          left: `${insets.left}mm`,
          right: `${insets.right}mm`,
          top: `${insets.top}mm`,
          bottom: `${insets.bottom}mm`
        }}
      >
        {first ? (
          <FullHeader info={info} />
        ) : d.header.followingPages === 'full' ? (
          <FullHeader info={info} />
        ) : d.header.followingPages === 'compact' ? (
          <CompactHeader info={info} />
        ) : null}
        <div className="ws-body">{children}</div>
        {d.footer.show && (
          <footer className="ws-footer">
            <span className="ws-footer-left">
              {d.footer.showLogoSmall && info.logo && <img className="ws-logo" src={info.logo} alt="" aria-hidden="true" style={{ height: '5mm' }} />}
              {footerTexts[0]}
            </span>
            <span className="ws-footer-center">{footerTexts[1]}</span>
            <span className="ws-footer-right">{footerTexts[2]}</span>
          </footer>
        )}
      </div>
      {/* KI-Vermerk (Großprogramm 0.4): unter dem Fuß, außerhalb des Satzspiegels – ändert keinen Seitenumbruch */}
      {vermerkSichtbar(info.meta.ki, info.meta.kiVermerk, info.isKey) && (
        <div
          className="ws-ki-vermerk"
          style={{
            left: `${insets.left}mm`,
            right: `${insets.right}mm`,
            bottom: `${PRINT_MARGINS.bleedSafeMm - 2}mm`
          }}
        >
          {kiVermerkText(info.meta.ki!, info.language === 'en' ? 'en' : 'de')}
        </div>
      )}
    </div>
  )
}
