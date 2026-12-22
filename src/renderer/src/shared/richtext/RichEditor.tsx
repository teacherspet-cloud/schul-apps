/**
 * Formatiert bearbeiten mit Leiste (15.12.2026, Wunsch der Lehrkraft).
 *
 * Klick in ein Textfeld des Blatts: Der Text erscheint so, wie er gedruckt wird, und darüber steht eine Leiste –
 * fett, kursiv, unterstrichen, Größe, Schrift, Farbe, Marker, Listen, Ausrichtung, hoch-/tiefgestellt, Formel,
 * Sonderzeichen, Formatierung entfernen. Formeln stehen als kleine Kästen im Text; ein Klick darauf bearbeitet sie.
 *
 * Die Leiste hängt als eigene Schicht am Fenster (position fixed) – Blattränder und Bausteinrahmen schneiden sie
 * nicht ab. Ihre Knöpfe nehmen dem Feld den Fokus nicht (preventDefault auf mousedown); Auswahllisten und das
 * Formelfeld dürfen ihn nehmen, die Markierung wird gemerkt und danach zurückgesetzt. Gespeichert wird erst beim
 * Verlassen von Feld und Leiste (wie vorher beim Textfeld), Escape verwirft.
 */
import { ActionIcon, Autocomplete, Button, Checkbox, Group, Popover, SegmentedControl, TextInput, Tooltip, UnstyledButton } from '@mantine/core'
import {
  IconAlignCenter,
  IconAlignJustified,
  IconAlignLeft,
  IconAlignRight,
  IconBold,
  IconClearFormatting,
  IconHexagon,
  IconHighlight,
  IconItalic,
  IconList,
  IconListNumbers,
  IconMathFunction,
  IconOmega,
  IconSubscript,
  IconSuperscript,
  IconTextColor,
  IconUnderline
} from '@tabler/icons-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ohneTrennung } from '../silbentrennung'
import {
  FARBE_AUTOMATISCH,
  formelHtml,
  GROESSEN,
  htmlZuMarkup,
  MARKERFARBEN,
  markupZuHtml,
  SCHRIFTEN,
  SONDERZEICHEN,
  strukturBlockHtml,
  TEXTFARBEN
} from './bearbeiten'
import { texToSvg } from './math'
import { strukturDataUrl, strukturMarkenLesen, strukturZeichnung } from './struktur'
import { hatAromat, projektionenVon, type DarstellungsArt } from '../../../../shared/chemie/projektionen'
import { MOLEKUELE, molekuelZuName } from '../../../../shared/chemie/molekuele'

/** Namen für die Stoffsuche (systematisch und Trivialnamen) */
const MOLEKUEL_NAMEN = [...new Set(MOLEKUELE.flatMap((m) => [m.name, ...(m.auch ?? [])]))]
import './richtext.css'

const STATUS = [
  'bold',
  'italic',
  'underline',
  'superscript',
  'subscript',
  'insertUnorderedList',
  'insertOrderedList',
  'justifyCenter',
  'justifyRight',
  'justifyFull'
] as const
type Status = Partial<Record<(typeof STATUS)[number], boolean>>

/** Feld mit Leiste; `onFertig` bekommt den Text im Textformat (unverändert = derselbe Wert wie hereingegeben) */
export function RichEditor({
  value,
  onFertig,
  onAbbruch,
  className,
  inline,
  startPunkt
}: {
  value: string
  onFertig: (v: string) => void
  onAbbruch: () => void
  className?: string
  inline?: boolean
  /** Klickstelle – die Schreibmarke landet dort */
  startPunkt?: { x: number; y: number }
}): React.JSX.Element {
  const feld = useRef<HTMLDivElement>(null)
  const leiste = useRef<HTMLDivElement>(null)
  const basis = useRef('')
  const markierung = useRef<Range | null>(null)
  const fertig = useRef(false)
  const [lage, setLage] = useState<{ top: number; left: number; unten: boolean } | null>(null)
  const [status, setStatus] = useState<Status>({})
  const [formel, setFormel] = useState<{ el: HTMLElement; tex: string; display: boolean } | null>(null)
  // Strukturformel (22.12.2026): Stoff aus der geprüften Liste, Darstellung, Name darunter; el = vorhandener Block
  const [struktur, setStruktur] = useState<{ el?: HTMLElement; name: string; art: DarstellungsArt; mitName: boolean; kreis?: boolean } | null>(null)
  // Offenes Auswahlfeld der Leiste – schließt nach der Wahl
  const [offen, setOffen] = useState<'farbe' | 'marker' | 'zeichen' | null>(null)

  // Inhalt einmal setzen (React verwaltet die Kinder des Felds nicht – das tut der Browser beim Bearbeiten)
  useLayoutEffect(() => {
    const el = feld.current
    if (!el) return
    el.innerHTML = markupZuHtml(value)
    basis.current = htmlZuMarkup(el)
    el.focus()
    const sel = window.getSelection()
    let r: Range | null = null
    if (startPunkt) {
      const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null }
      const pos = d.caretPositionFromPoint?.(startPunkt.x, startPunkt.y)
      if (pos && el.contains(pos.offsetNode)) {
        r = document.createRange()
        r.setStart(pos.offsetNode, pos.offset)
      } else {
        const alt = document.caretRangeFromPoint?.(startPunkt.x, startPunkt.y)
        if (alt && el.contains(alt.startContainer)) r = alt
      }
    }
    if (!r) {
      r = document.createRange()
      r.selectNodeContents(el)
      r.collapse(false)
    }
    r.collapse(true)
    sel?.removeAllRanges()
    sel?.addRange(r)
    markierung.current = r.cloneRange()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const abschliessen = useCallback(() => {
    if (fertig.current || !feld.current) return
    fertig.current = true
    const neu = ohneTrennung(htmlZuMarkup(feld.current))
    onFertig(neu === basis.current ? value : neu)
  }, [onFertig, value])

  // Lage der Leiste: über dem Feld, bei zu wenig Platz darunter
  const platziere = useCallback(() => {
    const el = feld.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const hoehe = leiste.current?.offsetHeight ?? 40
    const unten = r.top < hoehe + 8
    const breite = leiste.current?.offsetWidth ?? 600
    setLage({
      top: unten ? r.bottom + 4 : r.top - hoehe - 4,
      left: Math.max(4, Math.min(r.left, window.innerWidth - breite - 8)),
      unten
    })
  }, [])

  useLayoutEffect(() => {
    platziere()
    const neu = (): void => platziere()
    window.addEventListener('scroll', neu, true)
    window.addEventListener('resize', neu)
    // Auch die Leiste selbst: Formelfeld auf/zu ändert ihre Höhe – sonst stünde sie danach zu hoch
    const beobachter = new ResizeObserver(neu)
    if (feld.current) beobachter.observe(feld.current)
    if (leiste.current) beobachter.observe(leiste.current)
    return () => {
      window.removeEventListener('scroll', neu, true)
      window.removeEventListener('resize', neu)
      beobachter.disconnect()
    }
  }, [platziere])

  // Markierung merken und Knopfzustände nachführen
  useEffect(() => {
    const aenderung = (): void => {
      const sel = window.getSelection()
      if (!sel?.rangeCount || !feld.current) return
      const r = sel.getRangeAt(0)
      if (!feld.current.contains(r.commonAncestorContainer)) return
      markierung.current = r.cloneRange()
      const s: Status = {}
      for (const c of STATUS) {
        try {
          s[c] = document.queryCommandState(c)
        } catch {
          // unbekannter Befehl
        }
      }
      setStatus(s)
    }
    document.addEventListener('selectionchange', aenderung)
    return () => document.removeEventListener('selectionchange', aenderung)
  }, [])

  const zurueck = (): void => {
    const el = feld.current
    if (!el) return
    el.focus()
    const r = markierung.current
    if (r && el.contains(r.commonAncestorContainer)) {
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
    }
  }

  const befehl = (cmd: string, wert?: string): void => {
    zurueck()
    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand(cmd, false, wert)
    platziere()
  }

  const groesse = (g: number): void => {
    zurueck()
    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand('fontSize', false, '7')
    // execCommand kennt nur die Stufen 1–7: Stufe 7 als Marke setzen und durch den Faktor ersetzen
    for (const el of Array.from(feld.current?.querySelectorAll<HTMLElement>('font[size="7"], [style*="xxx-large"]') ?? [])) {
      const ziel = el.tagName === 'FONT' ? document.createElement('span') : el
      if (ziel !== el) {
        while (el.firstChild) ziel.appendChild(el.firstChild)
        el.replaceWith(ziel)
      }
      ziel.style.fontSize = g === 1 ? '' : `${g}em`
      if (g === 1) ziel.removeAttribute('data-g')
      else ziel.setAttribute('data-g', String(g))
    }
    platziere()
  }

  const formelEinfuegen = (): void => {
    zurueck()
    const sel = window.getSelection()
    if (!sel?.rangeCount || !feld.current) return
    const r = sel.getRangeAt(0)
    // Schreibmarke zwischen den Absätzen (ganz am Ende des Felds): in den Absatz davor, sonst entstünde ein neuer
    if (r.collapsed && r.startContainer === feld.current && r.startOffset > 0) {
      const davor = feld.current.childNodes[r.startOffset - 1]
      if (davor instanceof HTMLElement && /^(DIV|P|LI)$/.test(davor.tagName)) {
        r.selectNodeContents(davor)
        r.collapse(false)
        const br = davor.lastChild
        if (br instanceof HTMLBRElement) r.setStartBefore(br), r.collapse(true)
      }
    }
    const markiert = r.toString().trim()
    r.deleteContents()
    const hilfe = document.createElement('span')
    hilfe.innerHTML = formelHtml(markiert)
    const el = hilfe.firstElementChild as HTMLElement
    r.insertNode(el)
    r.setStartAfter(el)
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
    markierung.current = r.cloneRange()
    setFormel({ el, tex: markiert, display: false })
  }

  const strukturEinfuegen = (): void => {
    zurueck()
    const sel = window.getSelection()
    if (sel?.rangeCount && feld.current?.contains(sel.getRangeAt(0).startContainer)) markierung.current = sel.getRangeAt(0).cloneRange()
    setFormel(null)
    setStruktur({ name: '', art: 'valenz', mitName: false })
  }

  const strukturUebernehmen = (): void => {
    if (!struktur) return
    const mol = molekuelZuName(struktur.name)
    if (!mol) return
    // Darstellung nur, wenn es sie für den Stoff gibt (Fischer/Haworth/Sessel); Kreis nur bei Aromaten
    const art = struktur.art === 'valenz' || (struktur.art !== 'skelett' && !projektionenVon(mol.id).includes(struktur.art)) ? '' : `|${struktur.art}`
    const roh = `[[struktur:${mol.name}${art}${struktur.kreis && hatAromat(mol.id) ? '|kreis' : ''}${struktur.mitName ? '|name' : ''}]]`
    const hilfe = document.createElement('div')
    hilfe.innerHTML = strukturBlockHtml(roh)
    const neu = hilfe.firstElementChild as HTMLElement
    if (struktur.el) struktur.el.replaceWith(neu)
    else {
      const r = markierung.current
      if (r && feld.current?.contains(r.startContainer)) {
        // hinter den Absatz der Schreibmarke (eigene Zeile)
        let absatz: Node | null = r.startContainer
        while (absatz && absatz.parentNode !== feld.current) absatz = absatz.parentNode
        if (absatz) absatz.parentNode!.insertBefore(neu, absatz.nextSibling)
        else feld.current.appendChild(neu)
      } else feld.current?.appendChild(neu)
    }
    setStruktur(null)
    zurueck()
    platziere()
  }

  const formelUebernehmen = (): void => {
    if (!formel) return
    const { el, tex, display } = formel
    if (!tex.trim()) el.remove()
    else {
      const hilfe = document.createElement('div')
      hilfe.innerHTML = formelHtml(tex.trim(), display)
      el.replaceWith(hilfe.firstElementChild as HTMLElement)
    }
    setFormel(null)
    zurueck()
  }

  const verlassen = (e: React.FocusEvent): void => {
    const ziel = e.relatedTarget as Node | null
    if (ziel && (feld.current?.contains(ziel) || leiste.current?.contains(ziel))) return
    abschliessen()
  }

  const knopf = (label: string, icon: React.ReactNode, aktion: () => void, aktiv?: boolean): React.JSX.Element => (
    <Tooltip label={label} withArrow openDelay={400}>
      <ActionIcon
        size="sm"
        variant={aktiv ? 'filled' : 'subtle'}
        color={aktiv ? 'blue' : 'gray'}
        aria-label={label}
        aria-pressed={aktiv}
        onMouseDown={(e) => e.preventDefault()}
        onClick={aktion}
      >
        {icon}
      </ActionIcon>
    </Tooltip>
  )

  const farbfeld = (farben: string[], aktion: (f: string) => void, ohne: { label: string; wert: string }): React.JSX.Element => (
    <div className="rt-leiste-farben">
      {farben.map((f) => (
        <UnstyledButton
          key={f}
          className="rt-leiste-farbe"
          style={{ background: f }}
          aria-label={f}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setOffen(null)
            aktion(f)
          }}
        />
      ))}
      <Button
        size="compact-xs"
        variant="subtle"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setOffen(null)
          aktion(ohne.wert)
        }}
      >
        {ohne.label}
      </Button>
    </div>
  )

  return (
    <>
      <div
        ref={feld}
        className={`rt-wysiwyg rt ${inline ? 'rt-wysiwyg-inline' : ''} ${className ?? ''}`}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        role="textbox"
        aria-multiline={!inline}
        data-rt-editor=""
        onBlur={verlassen}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            fertig.current = true
            onAbbruch()
          }
        }}
        onPaste={(e) => {
          // Nur Text übernehmen – fremde Formatierung (Webseiten, Word) bliebe sonst als unsichtbarer Ballast
          e.preventDefault()
          const text = e.clipboardData.getData('text/plain')
          if (text) document.execCommand('insertText', false, text)
        }}
        onDrop={(e) => e.preventDefault()}
        onClick={(e) => {
          const f = (e.target as HTMLElement).closest<HTMLElement>('.rt-ed-formel')
          if (f && feld.current?.contains(f) && f.dataset.roh) {
            const m = strukturMarkenLesen(f.dataset.roh)[0]
            if (m) setStruktur({ el: f, name: m.name, art: m.art ?? 'valenz', mitName: m.mitName, kreis: m.kreis })
          } else if (f && feld.current?.contains(f)) setFormel({ el: f, tex: f.dataset.tex ?? '', display: Boolean(f.dataset.display) })
        }}
        onInput={() => platziere()}
      />
      {createPortal(
        <div
          ref={leiste}
          className={`rt-leiste ${lage?.unten ? 'rt-leiste-unten' : ''}`}
          style={{ top: lage?.top ?? -9999, left: lage?.left ?? 0 }}
          onBlur={verlassen}
          data-rt-leiste=""
          role="toolbar"
          aria-label="Text formatieren"
        >
          <Group gap={2} wrap="wrap">
            {knopf('Fett (Strg+B)', <IconBold size={15} />, () => befehl('bold'), status.bold)}
            {knopf('Kursiv (Strg+I)', <IconItalic size={15} />, () => befehl('italic'), status.italic)}
            {knopf('Unterstrichen (Strg+U)', <IconUnderline size={15} />, () => befehl('underline'), status.underline)}
            <span className="rt-leiste-trenner" />
            <select
              className="rt-leiste-auswahl"
              aria-label="Schriftgröße"
              defaultValue=""
              onChange={(e) => {
                const g = Number(e.currentTarget.value)
                e.currentTarget.value = ''
                if (g) groesse(g)
              }}
            >
              <option value="" disabled>
                Größe
              </option>
              {GROESSEN.map((g) => (
                <option key={g.wert} value={g.wert}>
                  {g.label}
                </option>
              ))}
            </select>
            <select
              className="rt-leiste-auswahl"
              aria-label="Schriftart"
              defaultValue=""
              onChange={(e) => {
                const s = e.currentTarget.value
                e.currentTarget.value = ''
                if (s) befehl('fontName', s === '-' ? 'inherit' : s)
              }}
            >
              <option value="" disabled>
                Schrift
              </option>
              <option value="-">Wie das Blatt</option>
              {SCHRIFTEN.map((s) => (
                <option key={s.name} value={s.name} style={{ fontFamily: s.name }}>
                  {s.label}
                </option>
              ))}
            </select>
            <span className="rt-leiste-trenner" />
            <Popover withinPortal={false} position="bottom-start" shadow="md" opened={offen === 'farbe'} onChange={(o) => setOffen(o ? 'farbe' : null)}>
              <Popover.Target>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label="Textfarbe"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setOffen((o) => (o === 'farbe' ? null : 'farbe'))}
                >
                  <IconTextColor size={15} />
                </ActionIcon>
              </Popover.Target>
              <Popover.Dropdown p={6}>
                {farbfeld(TEXTFARBEN, (f) => befehl('foreColor', f), { label: 'Automatisch', wert: FARBE_AUTOMATISCH })}
              </Popover.Dropdown>
            </Popover>
            <Popover withinPortal={false} position="bottom-start" shadow="md" opened={offen === 'marker'} onChange={(o) => setOffen(o ? 'marker' : null)}>
              <Popover.Target>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label="Textmarker"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setOffen((o) => (o === 'marker' ? null : 'marker'))}
                >
                  <IconHighlight size={15} />
                </ActionIcon>
              </Popover.Target>
              <Popover.Dropdown p={6}>
                {farbfeld(MARKERFARBEN, (f) => befehl('hiliteColor', f), { label: 'Kein Marker', wert: 'transparent' })}
              </Popover.Dropdown>
            </Popover>
            {!inline && (
              <>
                <span className="rt-leiste-trenner" />
                {knopf('Aufzählung', <IconList size={15} />, () => befehl('insertUnorderedList'), status.insertUnorderedList)}
                {knopf('Nummerierte Liste', <IconListNumbers size={15} />, () => befehl('insertOrderedList'), status.insertOrderedList)}
                <span className="rt-leiste-trenner" />
                {knopf(
                  'Linksbündig',
                  <IconAlignLeft size={15} />,
                  () => befehl('justifyLeft'),
                  !status.justifyCenter && !status.justifyRight && !status.justifyFull
                )}
                {knopf('Zentriert', <IconAlignCenter size={15} />, () => befehl('justifyCenter'), status.justifyCenter)}
                {knopf('Rechtsbündig', <IconAlignRight size={15} />, () => befehl('justifyRight'), status.justifyRight)}
                {knopf('Blocksatz', <IconAlignJustified size={15} />, () => befehl('justifyFull'), status.justifyFull)}
              </>
            )}
            <span className="rt-leiste-trenner" />
            {knopf('Hochgestellt', <IconSuperscript size={15} />, () => befehl('superscript'), status.superscript)}
            {knopf('Tiefgestellt', <IconSubscript size={15} />, () => befehl('subscript'), status.subscript)}
            {knopf('Formel einfügen (LaTeX)', <IconMathFunction size={15} />, formelEinfuegen)}
            {knopf('Strukturformel einfügen (Chemie)', <IconHexagon size={15} />, strukturEinfuegen)}
            <Popover withinPortal={false} position="bottom-start" shadow="md" opened={offen === 'zeichen'} onChange={(o) => setOffen(o ? 'zeichen' : null)}>
              <Popover.Target>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label="Sonderzeichen"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setOffen((o) => (o === 'zeichen' ? null : 'zeichen'))}
                >
                  <IconOmega size={15} />
                </ActionIcon>
              </Popover.Target>
              <Popover.Dropdown p={6}>
                <div className="rt-leiste-zeichen">
                  {SONDERZEICHEN.map((z) => (
                    <UnstyledButton
                      key={z}
                      className="rt-leiste-zeichen-knopf"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => (setOffen(null), befehl('insertText', z))}
                    >
                      {z}
                    </UnstyledButton>
                  ))}
                </div>
              </Popover.Dropdown>
            </Popover>
            {knopf('Formatierung entfernen', <IconClearFormatting size={15} />, () => {
              befehl('removeFormat')
              befehl('hiliteColor', 'transparent')
            })}
          </Group>
          {struktur && (
            <div className="rt-leiste-formel">
              <Autocomplete
                size="xs"
                autoFocus
                label="Stoff (geprüfte Molekülliste)"
                placeholder="z. B. Ethanol, Essigsäure, Glucose"
                data={MOLEKUEL_NAMEN}
                limit={12}
                value={struktur.name}
                onChange={(name) => setStruktur({ ...struktur, name })}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    setStruktur(null)
                    zurueck()
                  }
                }}
                style={{ flex: 1 }}
              />
              {(() => {
                const z = molekuelZuName(struktur.name)
                  ? strukturZeichnung({ name: struktur.name, art: struktur.art, mitName: false, kreis: struktur.kreis }, 60)
                  : null
                return z ? (
                  <img
                    className="rt-leiste-formel-vorschau"
                    src={strukturDataUrl(z.svg)}
                    alt={`Vorschau der Strukturformel ${struktur.name}`}
                    // Weißes Blatt hinter der Vorschau: die Formel ist schwarz, die Leiste im dunklen Modus dunkel
                    style={{ maxHeight: 120, background: '#fff', borderRadius: 4, padding: 4, alignSelf: 'flex-start' }}
                  />
                ) : null
              })()}
              <Group gap={6} mt={4}>
                {(() => {
                  // Fischer/Haworth/Sessel nur für Stoffe mit geprüfter Vorlage (22.12.2026)
                  const mol = molekuelZuName(struktur.name)
                  const extra = mol ? projektionenVon(mol.id) : []
                  const NAMEN: Record<string, string> = { fischer: 'Fischer', haworth: 'Haworth', sessel: 'Sessel' }
                  const wert = struktur.art === 'valenz' || struktur.art === 'skelett' || extra.includes(struktur.art) ? struktur.art : 'valenz'
                  return (
                    <>
                      <SegmentedControl
                        size="xs"
                        value={wert}
                        onChange={(art) => setStruktur({ ...struktur, art: art as DarstellungsArt })}
                        data={[
                          { value: 'valenz', label: 'Valenzstrichformel' },
                          { value: 'skelett', label: 'Skelettformel' },
                          ...extra.map((a) => ({ value: a, label: NAMEN[a] }))
                        ]}
                      />
                      {mol && hatAromat(mol.id) && (
                        <Checkbox
                          size="xs"
                          label="Kreis im Ring"
                          checked={!!struktur.kreis}
                          onChange={(e) => setStruktur({ ...struktur, kreis: e.currentTarget.checked })}
                        />
                      )}
                    </>
                  )
                })()}
                <Checkbox
                  size="xs"
                  label="Name darunter"
                  checked={struktur.mitName}
                  onChange={(e) => setStruktur({ ...struktur, mitName: e.currentTarget.checked })}
                />
                <Button size="compact-xs" disabled={!molekuelZuName(struktur.name)} onMouseDown={(e) => e.preventDefault()} onClick={strukturUebernehmen}>
                  Übernehmen
                </Button>
                {struktur.el && (
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    color="red"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      struktur.el?.remove()
                      setStruktur(null)
                      zurueck()
                    }}
                  >
                    Entfernen
                  </Button>
                )}
              </Group>
            </div>
          )}
          {formel && (
            <div className="rt-leiste-formel">
              <TextInput
                size="xs"
                autoFocus
                label="Formel (LaTeX)"
                placeholder="z. B. \frac{a}{b} oder x^2 + y_1"
                value={formel.tex}
                onChange={(e) => setFormel({ ...formel, tex: e.currentTarget.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    formelUebernehmen()
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    if (!formel.el.dataset.tex) formel.el.remove()
                    setFormel(null)
                    zurueck()
                  }
                }}
                style={{ flex: 1 }}
              />
              <div
                className="rt-leiste-formel-vorschau"
                dangerouslySetInnerHTML={{ __html: formel.tex.trim() ? texToSvg(formel.tex, formel.display).svg : '' }}
              />
              <Group gap={6} mt={4}>
                <Checkbox
                  size="xs"
                  label="Eigene Zeile"
                  checked={formel.display}
                  onChange={(e) => setFormel({ ...formel, display: e.currentTarget.checked })}
                />
                <Button size="compact-xs" onMouseDown={(e) => e.preventDefault()} onClick={formelUebernehmen}>
                  Übernehmen
                </Button>
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="red"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    formel.el.remove()
                    setFormel(null)
                    zurueck()
                  }}
                >
                  Entfernen
                </Button>
              </Group>
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  )
}
