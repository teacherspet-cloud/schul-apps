import { useRef, useState } from 'react'
import { RichEditor } from './RichEditor'
import { texToSvg } from './math'
import { strukturDataUrl, strukturZeichnung, type StrukturMarke } from './struktur'
import { Inline, parseRichText, type Auszeichnung, type Ausrichtung } from './parse'
import { DESIGN_FONTS } from '@shared/design'

export const RICHTEXT_HELP = '**fett**   *kursiv*   $x^2$ Formel   $$…$$ abgesetzte Formel   \\ce{H2O} Chemie   „- " Aufzählung'

type TextRenderer = (text: string) => React.ReactNode

/** CSS-Name einer Schrift aus der Textleiste (Word-Name wie in DESIGN_FONTS) */
export function schriftCss(name: string): string {
  return DESIGN_FONTS.find((f) => f.word === name)?.value ?? `"${name}", sans-serif`
}

/** Farbe, Größe und Schrift eines Abschnitts (Textleiste, 15.12.2026) */
export function angabenStil(a: Auszeichnung): React.CSSProperties | undefined {
  if (!a.farbe && !a.groesse && !a.schrift) return undefined
  return {
    ...(a.farbe ? { color: a.farbe } : {}),
    ...(a.groesse ? { fontSize: `${a.groesse}em` } : {}),
    ...(a.schrift ? { fontFamily: schriftCss(a.schrift) } : {})
  }
}

const ausrichtungStil = (a?: Ausrichtung): React.CSSProperties | undefined => (a ? { textAlign: a } : undefined)

function InlineView({ inlines, renderText }: { inlines: Inline[]; renderText?: TextRenderer }): React.JSX.Element {
  return (
    <>
      {inlines.map((i, k) => {
        if (i.t === 'math') {
          return <span key={k} className="rt-math" dangerouslySetInnerHTML={{ __html: texToSvg(i.tex).svg }} />
        }
        let node: React.ReactNode = renderText ? renderText(i.text) : i.text
        if (i.sup) node = <sup>{node}</sup>
        if (i.sub) node = <sub>{node}</sub>
        if (i.underline) node = <u>{node}</u>
        if (i.mark || i.hinter)
          node = (
            <mark className="rt-mark" style={i.hinter ? { background: i.hinter } : undefined}>
              {node}
            </mark>
          )
        if (i.italic) node = <em>{node}</em>
        if (i.bold) node = <strong>{node}</strong>
        return (
          <span key={k} style={angabenStil(i)}>
            {node}
          </span>
        )
      })}
    </>
  )
}

/** Formatierter Text (fett, kursiv, Listen, Formeln) – nur Anzeige. */
export function RichTextView({
  value,
  className,
  renderText,
  inline
}: {
  value: string
  className?: string
  /** Eigene Darstellung von Textstücken (z. B. Lücken) */
  renderText?: TextRenderer
  /** Einzeilig ohne Absatz-Elemente (z. B. in Tabellenzellen) */
  inline?: boolean
}): React.JSX.Element {
  const blocks = parseRichText(value)
  if (inline) {
    return (
      <span className={`rt rt-inline ${className ?? ''}`}>
        {blocks.map((b, k) =>
          b.t === 'math' ? (
            <span key={k} className="rt-math" dangerouslySetInnerHTML={{ __html: texToSvg(b.tex).svg }} />
          ) : b.t === 'struktur' ? (
            <StrukturZeile key={k} marken={b.marken} klein />
          ) : b.t === 'para' ? (
            <span key={k}>
              {k > 0 && ' '}
              <InlineView inlines={b.inlines} renderText={renderText} />
            </span>
          ) : (
            b.items.map((it, j) => (
              <span key={`${k}-${j}`}>
                {k > 0 || j > 0 ? ' ' : ''}
                {b.ordered ? `${(b.start ?? 1) + j}. ` : '• '}
                <InlineView inlines={it} renderText={renderText} />
              </span>
            ))
          )
        )}
      </span>
    )
  }
  return (
    <div className={`rt ${className ?? ''}`}>
      {blocks.map((b, k) => {
        if (b.t === 'math') return <div key={k} className="rt-math-display" dangerouslySetInnerHTML={{ __html: texToSvg(b.tex, true).svg }} />
        if (b.t === 'struktur') return <StrukturZeile key={k} marken={b.marken} />
        if (b.t === 'list') {
          const Tag = b.ordered ? 'ol' : 'ul'
          return (
            <Tag key={k} className="rt-list" start={b.ordered && b.start && b.start !== 1 ? b.start : undefined}>
              {b.items.map((it, j) => (
                <li key={j}>
                  <InlineView inlines={it} renderText={renderText} />
                </li>
              ))}
            </Tag>
          )
        }
        return (
          <p key={k} className="rt-p" style={ausrichtungStil(b.align)}>
            <InlineView inlines={b.inlines} renderText={renderText} />
          </p>
        )
      })}
    </div>
  )
}

/**
 * Formatierter Text, der im Editor per Klick formatiert bearbeitet wird (seit 15.12.2026 mit Leiste, vorher Rohtext).
 * Im Druck erscheint immer nur die formatierte Ansicht.
 */
export function RichText({
  value,
  onChange,
  editable,
  className,
  placeholder,
  renderText,
  inline,
  anzeige
}: {
  value: string
  onChange?: (v: string) => void
  editable: boolean
  className?: string
  placeholder?: string
  renderText?: TextRenderer
  inline?: boolean
  /** Abweichende Anzeige (z. B. mit Fußnotenmarken an den Worthilfen); bearbeitet wird `value` */
  anzeige?: string
}): React.JSX.Element {
  const [editing, setEditing] = useState<false | { x: number; y: number } | true>(false)
  // Mit der Maus angeklickt: Bearbeiten erst beim Loslassen – so bleibt eine gezogene Markierung stehen (Textauswahl-Menü)
  const zeiger = useRef(false)
  const gezeigt = anzeige ?? value

  if (!editable || !onChange) return <RichTextView value={gezeigt} className={className} renderText={renderText} inline={inline} />

  if (editing) {
    // Formatiert bearbeiten mit Leiste (15.12.2026) – statt des Rohtexts im Textfeld
    return (
      <RichEditor
        value={value}
        className={className}
        inline={inline}
        startPunkt={editing === true ? undefined : editing}
        onFertig={(neu) => {
          setEditing(false)
          if (neu !== value) onChange(neu)
        }}
        onAbbruch={() => setEditing(false)}
      />
    )
  }
  return (
    <div
      className={`vt-editable rt-editable ${inline ? 'rt-editable-inline' : ''}`}
      role="textbox"
      tabIndex={0}
      title="Klicken zum Bearbeiten"
      data-placeholder={placeholder}
      onPointerDown={(e) => (zeiger.current = e.pointerType === 'mouse')}
      onClick={(e) => {
        zeiger.current = false
        // Eine gezogene Markierung (z. B. für das Textauswahl-Menü) nicht durch das Bearbeiten verwerfen
        const auswahl = window.getSelection()
        if (auswahl && !auswahl.isCollapsed && e.currentTarget.contains(auswahl.anchorNode)) return
        setEditing({ x: e.clientX, y: e.clientY })
      }}
      onFocus={() => {
        if (!zeiger.current) setEditing(true)
      }}
      onBlur={() => (zeiger.current = false)}
    >
      {value ? (
        <RichTextView value={gezeigt} className={className} renderText={renderText} inline={inline} />
      ) : (
        <span className="rt-placeholder">{placeholder}</span>
      )}
    </div>
  )
}

/** Strukturformeln einer Zeile nebeneinander (richtext/struktur.ts); unbekannte Stoffe als Hinweis */
function StrukturZeile({ marken, klein }: { marken: StrukturMarke[]; klein?: boolean }): React.JSX.Element {
  const Tag = klein ? 'span' : 'div'
  return (
    <Tag className={`rt-struktur${klein ? ' rt-struktur-klein' : ''}`}>
      {marken.map((m, i) => {
        const z = strukturZeichnung(m, klein ? 40 : 70)
        if (!z)
          return (
            <span key={i} className="rt-struktur-fehlt">
              Strukturformel „{m.name}“ nicht in der Molekülliste
            </span>
          )
        return (
          <span key={i} className="rt-struktur-bild">
            <img
              src={strukturDataUrl(z.svg)}
              alt={`Strukturformel ${m.mitName ? z.name : ''}`.trim()}
              style={{ width: `${z.widthMm}mm`, height: `${z.heightMm}mm` }}
            />
            {m.mitName && <span className="rt-struktur-name">{z.name}</span>}
          </span>
        )
      })}
    </Tag>
  )
}
