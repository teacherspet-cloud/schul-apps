import { ActionIcon, Menu, Tooltip } from '@mantine/core'
import { IconArrowDown, IconArrowUp, IconArrowsMove, IconDots, IconLayoutAlignTop, IconLayoutDistributeHorizontal } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import type { PlacedItem } from './paginate'
import { leisteAusrichten } from '../../../shared/touch/leistenLage'
import type { WsBlock } from '../model/types'
/*
 * Die Leisten-Regeln gehören zum Rahmen (01.12.2026, Befund LZK „Gewitter im Wald"): Eingebunden waren sie nur im
 * Arbeitsblatt- und Vokabeltest-Editor. Wer Lernzielkontrolle oder Klassenarbeit direkt öffnete, sah jede Leiste
 * ungestylt und dauerhaft mitten im Blatt – nicht zuzuordnen, zu welchem Baustein sie gehört.
 */
import '../../vokabeltest/steps/editor.css'

/**
 * Rahmen um einen Baustein im Editor: Anfassen, Ziehen, Ordnen.
 *
 * Gemeinsam für Arbeitsblatt, Klassenarbeit, Lernzielkontrolle und Grammatiktest – die vier
 * zeigen dasselbe Blatt über `SheetPages`, sollen sich also auch gleich bedienen lassen.
 *
 * ZIEHEN nimmt den Baustein aus dem automatischen Satz heraus und legt ihn fest auf die
 * Seite. Das ist ausdrücklich gewünscht („frei platzieren"), hat aber einen Preis: Ein frei
 * liegender Baustein schiebt nichts mehr weiter und kann anderen Inhalt überdecken. Deshalb
 * gilt es nur für den einen gezogenen Baustein, und „wieder einreihen" holt ihn zurück.
 */

/** Maße der Seite, auf der gerade gezogen wird. */
interface Ziel {
  body: HTMLElement
  seite: number
}

/** Welche Seite liegt unter diesem Punkt? Der Messbereich der App zählt nicht mit. */
function zielUnter(x: number, y: number): Ziel | null {
  const treffer = document.elementsFromPoint(x, y).find((e) => e.classList.contains('ws-body') && !e.closest('.ws-measure'))
  if (!treffer) return null
  const seiten = [...document.querySelectorAll('.ws-page')].filter((p) => !p.closest('.ws-measure'))
  const seite = treffer.closest('.ws-page')
  const index = seite ? seiten.indexOf(seite) : -1
  return index < 0 ? null : { body: treffer as HTMLElement, seite: index + 1 }
}

/** Rollt mit, wenn der Finger an den oberen oder unteren Rand kommt. */
function mitrollen(y: number): void {
  const roller = document.querySelector<HTMLElement>('.editor-canvas .mantine-ScrollArea-viewport')
  if (!roller) return
  const r = roller.getBoundingClientRect()
  const rand = 70
  if (y < r.top + rand) roller.scrollTop -= Math.ceil((r.top + rand - y) / 6)
  else if (y > r.bottom - rand) roller.scrollTop += Math.ceil((y - (r.bottom - rand)) / 6)
}

/**
 * So weit muss der Zeiger wandern, bevor aus dem Anfassen ein Verschieben wird.
 *
 * Acht Punkte sind dieselbe Schwelle, mit der das lange Druecken eine Wischbewegung erkennt –
 * darunter liegt jeder gewoehnliche Klick, auch ein zittriger.
 */
const ZIEH_SCHWELLE = 8

/** Eine Stelle im Satz, an die ein Baustein beim Verschieben im Fluss kommen kann */
interface Luecke {
  /** Kennung des Bausteins, hinter dem er dann steht */
  nach: string
  x: number
  y: number
  breite: number
}

/**
 * Alle Stellen zwischen den Bausteinen im Satz (ohne die Stücke des gezogenen selbst).
 *
 * Nie vor dem ersten Baustein (Kopf des Blattes) und nie mitten in einen geteilten Baustein:
 * Vor einem Folgestück liegt keine Lücke. Am Seitenende gibt es zusätzlich eine Lücke unter dem
 * letzten Stück – sonst käme man auf einer vollen Seite nicht ans Ende.
 */
function lueckenImFluss(eigen: string): Luecke[] {
  const stuecke = [...document.querySelectorAll<HTMLElement>('[data-fluss]')].filter((e) => !e.closest('.ws-measure') && e.dataset.fluss !== eigen)
  const out: Luecke[] = []
  const flaeche = (e: HTMLElement): DOMRect => (e.closest('.ws-body') ?? e).getBoundingClientRect()
  stuecke.forEach((e, i) => {
    const r = e.getBoundingClientRect()
    const f = flaeche(e)
    const davor = stuecke[i - 1]
    if (davor && !('fortsetzung' in e.dataset)) {
      const gleicheSeite = davor.closest('.ws-page') === e.closest('.ws-page')
      out.push({ nach: davor.dataset.fluss!, x: f.left, y: gleicheSeite ? (davor.getBoundingClientRect().bottom + r.top) / 2 : r.top, breite: f.width })
    }
    const danach = stuecke[i + 1]
    if (!danach || (danach.closest('.ws-page') !== e.closest('.ws-page') && !('fortsetzung' in danach.dataset)))
      out.push({ nach: e.dataset.fluss!, x: f.left, y: r.bottom, breite: f.width })
  })
  return out
}

/** Die Lücke, die dem Zeiger am nächsten liegt (auch bei nebeneinanderstehenden Seiten) */
function naechsteLuecke(luecken: Luecke[], x: number, y: number): Luecke | null {
  let beste: Luecke | null = null
  let abstand = Infinity
  for (const l of luecken) {
    const dx = x < l.x ? l.x - x : x > l.x + l.breite ? x - l.x - l.breite : 0
    const d = Math.hypot(dx, y - l.y)
    if (d < abstand) {
      abstand = d
      beste = l
    }
  }
  return beste
}

export function BausteinRahmen({
  block,
  placed,
  children,
  extras,
  onUpdate,
  onMove,
  menue,
  busy,
  imFluss
}: {
  block: WsBlock
  placed: PlacedItem
  children: React.ReactNode
  /** Zusätzliche Knöpfe des jeweiligen Programms (KI, Löschen, Einstellungen …) */
  extras?: React.ReactNode
  /**
   * Ändert den Baustein – Lage beim Ziehen, Anordnung über das Menü.
   * `gruppe` kennzeichnet eine Geste: Alle Änderungen eines Zuges sind EIN Verlaufsschritt.
   */
  onUpdate: (fn: (d: WsBlock) => void, gruppe?: string) => void
  /** Eine Stelle nach oben (-1) oder unten (+1); fehlt, wenn das Programm es nicht kann */
  onMove?: (richtung: -1 | 1) => void
  /**
   * Einträge des „⋯“-Menüs (Menu.Item) für seltene Aktionen – Duplizieren, darüber/darunter
   * einfügen, Löschen … (Paket 6: vorher stand jede Aktion als eigenes Symbol am Rand, bis zu
   * zehn übereinander). Fehlt es, gibt es kein „⋯“.
   */
  menue?: React.ReactNode
  busy?: boolean
  /**
   * Ziehen verschiebt IM FLUSS statt frei (01.10.2026, Operatorenliste der Klausur): Der
   * Baustein wandert nach oben oder unten an eine Stelle zwischen zwei anderen, die übrigen
   * rücken nach – nichts überdeckt etwas. Gemeldet wird die Kennung des Bausteins davor.
   */
  imFluss?: (nach: string) => void
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  // Abstand zwischen Fingerspitze und linker oberer Ecke – sonst springt der Baustein
  const griff = useRef<{ dx: number; dy: number; breite: number } | null>(null)
  const halten = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  /*
   * ANGEKLICKT: Die Werkzeugleiste erscheint sonst nur beim Überfahren (editor.css). Ein Klick
   * in den Baustein hält sie offen, bis irgendwo anders geklickt wird – auch auf dem Tablet,
   * wo es kein Überfahren gibt. Klicks in ein aufgeklapptes Menü oder Pop-up (Mantine-Portal
   * außerhalb des Bausteins) gelten als „drinnen“, sonst schlösse die Leiste beim Auswählen.
   */
  const [aktiv, setAktiv] = useState(false)
  const leiste = useRef<HTMLDivElement>(null)

  /*
   * Die Leiste bleibt sichtbar und antippbar (26.09.2026, erweitert 01.10.2026).
   *
   * Sie hängt 6 mm unter der Oberkante des Bausteins und ist bei kurzen Bausteinen länger als
   * er. Vor dem Einblenden wird gemessen und die Leiste so gerückt, dass sie senkrecht ganz auf
   * der Seite und ganz im sichtbaren Bereich steht – nicht unter den Zoom-Knöpfen, nicht hinter
   * dem rechten Fensterrand (shared/touch/leistenLage.ts). Beim Rollen und Zoomen rückt sie mit.
   */
  const [ueber, setUeber] = useState(false)
  const ausrichten = (): void => {
    const t = leiste.current
    const rahmen = box.current
    if (!t || !rahmen) return
    // Begrenzung ist die Inhaltsfläche (.ws-body): Sie schneidet oben und unten ab (ws.css), nicht erst
    // der Seitenrand – sonst lief die Leiste eines Bausteins unten auf der Seite ins Abgeschnittene (03.10.2026)
    leisteAusrichten(t, rahmen, rahmen.closest<HTMLElement>('.ws-body') ?? rahmen.closest<HTMLElement>('.ws-page'))
  }
  useEffect(() => {
    if (aktiv || ueber || block.free) ausrichten()
  })
  useEffect(() => {
    if (!(aktiv || ueber || block.free)) return
    let takt = 0
    const spaeter = (): void => {
      if (takt) return
      takt = requestAnimationFrame(() => {
        takt = 0
        ausrichten()
      })
    }
    document.addEventListener('scroll', spaeter, { capture: true, passive: true })
    window.addEventListener('resize', spaeter)
    return () => {
      document.removeEventListener('scroll', spaeter, { capture: true })
      window.removeEventListener('resize', spaeter)
      if (takt) cancelAnimationFrame(takt)
    }
    // ausrichten liest nur Refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktiv, ueber, block.free])
  useEffect(() => {
    if (!aktiv) return
    const draussen = (e: PointerEvent): void => {
      const ziel = e.target as HTMLElement | null
      if (!ziel || box.current?.contains(ziel) || leiste.current?.contains(ziel)) return
      if (ziel.closest('.mantine-Menu-dropdown, .mantine-Popover-dropdown, .mantine-Modal-root, .mantine-Tooltip-tooltip')) return
      setAktiv(false)
    }
    document.addEventListener('pointerdown', draussen, true)
    return () => document.removeEventListener('pointerdown', draussen, true)
  }, [aktiv])

  const setzen = (ziel: Ziel, x: number, y: number, breite: number, geste: string): void =>
    onUpdate((d) => {
      d.free = {
        page: ziel.seite,
        // Nicht über den Rand hinaus – ein Baustein außerhalb des Blattes wäre unauffindbar
        x: Math.round(Math.min(100 - breite, Math.max(0, x))),
        y: Math.round(Math.min(98, Math.max(0, y))),
        width: breite
      }
    }, geste)

  /*
   * Die Verfolgung hängt am FENSTER, nicht am Baustein.
   *
   * Beim ersten Anfassen verlässt der Baustein den Fluss und wird neu aufgebaut. Hingen die
   * Zeigerereignisse an ihm, risse die Verfolgung genau dann ab – der Baustein blieb an der
   * Stelle liegen, an der er angefasst wurde, und ließ sich nicht bewegen. Genau das hat die
   * Wache `tests/e2e/ziehen.mjs` gefunden.
   */
  /*
   * Verschieben im Fluss: Der Baustein hängt sichtbar am Finger, eine Linie zeigt, wo er
   * landet; erst beim Loslassen ändert sich die Reihenfolge (ein Verlaufsschritt). Hinge die
   * Reihenfolge schon während des Zuges um, sprängen die Bausteine unter dem Finger hin und her.
   */
  const beginnenImFluss = (x: number, y: number, melden: (nach: string) => void): void => {
    const el = box.current
    if (!el) return
    const anfang = el.getBoundingClientRect()
    const dy = y - anfang.top
    // Die Seiten sind verkleinert dargestellt: Bildschirmpunkte in Punkte des Blattes umrechnen
    const massstab = el.offsetHeight ? anfang.height / el.offsetHeight : 1
    const eigen = block.id
    const bisher = (() => {
      const alle = [...document.querySelectorAll<HTMLElement>('[data-fluss]')].filter((e) => !e.closest('.ws-measure'))
      const i = alle.findIndex((e) => e.dataset.fluss === eigen)
      return i > 0 ? alle[i - 1].dataset.fluss : undefined
    })()
    const linie = document.createElement('div')
    Object.assign(linie.style, {
      position: 'fixed',
      height: '3px',
      borderRadius: '2px',
      background: 'var(--mantine-color-blue-6)',
      boxShadow: '0 0 0 2px rgba(255,255,255,0.8)',
      pointerEvents: 'none',
      zIndex: '1000'
    })
    linie.setAttribute('data-fluss-linie', '')
    let laeuft = false
    let wahl: Luecke | null = null
    const bewegen = (ev: PointerEvent): void => {
      if (!laeuft) {
        if (Math.abs(ev.clientX - x) < ZIEH_SCHWELLE && Math.abs(ev.clientY - y) < ZIEH_SCHWELLE) return
        laeuft = true
        document.body.append(linie)
        Object.assign(el.style, { position: 'relative', zIndex: '20', opacity: '0.85', pointerEvents: 'none' })
      }
      ev.preventDefault()
      mitrollen(ev.clientY)
      // Lage ohne Versatz messen – beim Mitrollen wandert der Baustein selbst mit
      el.style.transform = ''
      const oben = el.getBoundingClientRect().top
      el.style.transform = `translateY(${(ev.clientY - dy - oben) / massstab}px)`
      wahl = naechsteLuecke(lueckenImFluss(eigen), ev.clientX, ev.clientY)
      linie.style.display = wahl ? 'block' : 'none'
      if (wahl) Object.assign(linie.style, { left: `${wahl.x}px`, top: `${wahl.y - 1.5}px`, width: `${wahl.breite}px` })
    }
    const schluss = (): void => {
      window.removeEventListener('pointermove', bewegen)
      window.removeEventListener('pointerup', schluss)
      window.removeEventListener('pointercancel', schluss)
      linie.remove()
      Object.assign(el.style, { position: '', zIndex: '', opacity: '', pointerEvents: '', transform: '' })
      if (laeuft && wahl && wahl.nach !== bisher) melden(wahl.nach)
    }
    window.addEventListener('pointermove', bewegen)
    window.addEventListener('pointerup', schluss)
    window.addEventListener('pointercancel', schluss)
  }

  const beginnen = (x: number, y: number, vomGriff = false): void => {
    if (imFluss) return beginnenImFluss(x, y, imFluss)
    const el = box.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const ziel = zielUnter(x, y) ?? zielUnter(r.left + r.width / 2, r.top + 4)
    if (!ziel) return
    const b = ziel.body.getBoundingClientRect()
    const breite = block.free?.width ?? Math.min(100, Math.max(15, Math.round((r.width / b.width) * 100)))
    /*
     * Wo hängt der Baustein am Finger?
     *
     * Beim langen Drücken bleibt der Punkt erhalten, an dem angefasst wurde – der Baustein
     * wandert genau mit. Der ANFASSKNOPF sitzt dagegen 40 Punkte neben dem Baustein; würde
     * man diesen Abstand beibehalten, liefe der Baustein weit links vom Finger hinterher und
     * verschwände bei einem Zug nach links sofort am Blattrand. Deshalb hängt er dann an
     * seiner linken oberen Ecke.
     */
    griff.current = vomGriff ? { dx: Math.min(24, r.width / 2), dy: Math.min(20, r.height / 2), breite } : { dx: x - r.left, dy: y - r.top, breite }

    /*
     * Der Baustein verlaesst den Fluss erst, wenn der Zeiger sich WIRKLICH bewegt.
     *
     * Gemeldet am 25.09.2026: „Ich habe im Menü ‚Bearbeiten & Export' in ein Textfeld geklickt
     * (ohne etwas zu ändern darin)" – danach stand das ganze Blatt auf einer einzigen Seite
     * uebereinander. Ursache: Langes Druecken legte die freie Lage sofort an, ohne Bewegung.
     * Wer beim Klicken kurz zoegert, hat damit ungewollt verschoben; ein frei gelegter
     * Baustein wird aus der Seitenberechnung genommen und hat danach keine gemessene Hoehe
     * mehr – alles landet auf Seite 1 und laeuft unten heraus.
     */
    let laeuft = Boolean(block.free)
    const anfang = { x, y }
    /*
     * Jede Mausbewegung ändert die Lage – bis 25.09.2026 war das je ein Eintrag im Verlauf.
     * Ein Zug quer übers Blatt füllte ihn damit ganz, und Strg+Z führte nur Pixel für Pixel
     * zurück. Mit einer Kennung je Zug wird daraus ein einziger Schritt.
     */
    const geste = `ziehen:${block.id}:${Date.now()}`

    const bewegen = (ev: PointerEvent): void => {
      if (!griff.current) return
      if (!laeuft) {
        if (Math.abs(ev.clientX - anfang.x) < ZIEH_SCHWELLE && Math.abs(ev.clientY - anfang.y) < ZIEH_SCHWELLE) return
        laeuft = true
      }
      ev.preventDefault()
      mitrollen(ev.clientY)
      const z = zielUnter(ev.clientX, ev.clientY)
      if (!z) return
      const bb = z.body.getBoundingClientRect()
      setzen(
        z,
        ((ev.clientX - griff.current.dx - bb.left) / bb.width) * 100,
        ((ev.clientY - griff.current.dy - bb.top) / bb.height) * 100,
        griff.current.breite,
        geste
      )
    }
    const schluss = (): void => {
      griff.current = null
      window.removeEventListener('pointermove', bewegen)
      window.removeEventListener('pointerup', schluss)
      window.removeEventListener('pointercancel', schluss)
    }
    window.addEventListener('pointermove', bewegen)
    window.addEventListener('pointerup', schluss)
    window.addEventListener('pointercancel', schluss)
  }

  const abbrechen = (): void => {
    if (halten.current) window.clearTimeout(halten.current)
    halten.current = null
    start.current = null
  }

  /*
   * Langes Drücken als zweiter Weg (ausdrücklich gewünscht, 24.09.2026).
   *
   * Zwei Sicherungen, damit es nicht beim Lesen und Schreiben dazwischenfunkt: In Textfeldern
   * wird gar nicht erst gezählt, und wandert der Finger vorher mehr als acht Punkte, war es
   * eine Wischbewegung zum Rollen – dann wird abgebrochen.
   */
  const druckBeginn = (e: React.PointerEvent): void => {
    /*
     * Ein ZWEITER Finger heißt Zoomen (shared/touch/zoom.tsx), nicht Verschieben: Der Zug des
     * ersten Fingers wird abgebrochen. Vorher lief dessen Uhr weiter – der Baustein löste sich
     * beim Aufziehen mit zwei Fingern aus dem Fluss (30.09.2026).
     */
    if (!e.isPrimary) {
      abbrechen()
      return
    }
    /*
     * ACHTUNG: `[contenteditable="true"]` reicht NICHT. Die bearbeitbaren Texte dieser App
     * stehen auf `contenteditable="plaintext-only"` – mit der engeren Abfrage hätte langes
     * Drücken mitten im Schreiben den Baustein weggezogen.
     */
    const ziel = e.target as HTMLElement
    const editierbar = ziel.closest('[contenteditable]')
    /*
     * `.rt-editable` und `[role="textbox"]` gehoeren dazu: Ein formatierter Text traegt im
     * Ruhezustand GAR KEIN `contenteditable` – das entsteht erst durch den Klick, der das
     * Eingabefeld oeffnet. Die alte Abfrage lief dort ins Leere, und langes Druecken im Text
     * zog den Baustein aus dem Fluss (gemeldet 25.09.2026).
     */
    if (
      (editierbar && editierbar.getAttribute('contenteditable') !== 'false') ||
      ziel.closest('input, textarea, button, a, [role="textbox"], .rt-editable, .vt-editable, .editor-block-toolbar')
    )
      return
    abbrechen()
    const x = e.clientX
    const y = e.clientY
    start.current = { x, y }
    halten.current = window.setTimeout(() => {
      halten.current = null
      beginnen(x, y)
    }, 400)
  }

  const druckBewegung = (e: React.PointerEvent): void => {
    if (!start.current || !halten.current) return
    if (Math.abs(e.clientX - start.current.x) > 8 || Math.abs(e.clientY - start.current.y) > 8) abbrechen()
  }

  return (
    <div
      ref={box}
      className={`editor-block ${busy ? 'editor-block-busy' : ''} ${block.free ? 'editor-block-frei' : ''} ${aktiv ? 'editor-block-aktiv' : ''}`}
      // Ziel für „Zum Auftrag" (shared/navigation.ts: geheZuDokument)
      data-baustein={block.id}
      onPointerDown={(e) => {
        setAktiv(true)
        druckBeginn(e)
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setUeber(true)
        ausrichten()
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setUeber(false)}
      onPointerMove={druckBewegung}
      onPointerUp={abbrechen}
      onPointerCancel={abbrechen}
    >
      {!placed.continued && (
        <div className="editor-block-toolbar" ref={leiste}>
          {/*
            Der Anfassknopf. Er ist bewusst groß (Fingerbreite) und trägt `touch-action: none`:
            Nur hier beginnt das Ziehen, überall sonst bleibt Wischen zum Rollen.
          */}
          <Tooltip label={imFluss ? 'Ziehen: im Blatt nach oben oder unten verschieben' : 'Ziehen: frei auf der Seite platzieren'} position="right">
            <ActionIcon
              size="sm"
              variant={block.free ? 'filled' : 'default'}
              className="editor-block-griff"
              aria-label="Baustein verschieben"
              onPointerDown={(e) => {
                e.stopPropagation()
                e.preventDefault()
                beginnen(e.clientX, e.clientY, true)
              }}
            >
              <IconArrowsMove size={14} />
            </ActionIcon>
          </Tooltip>
          {block.free && (
            <Tooltip label="Wieder in den Fluss einreihen" position="right">
              <ActionIcon size="sm" variant="default" aria-label="Wieder einreihen" onClick={() => onUpdate((d) => delete d.free)}>
                <IconLayoutAlignTop size={14} />
              </ActionIcon>
            </Tooltip>
          )}
          {/*
            ANORDNUNG für Bild und Tabelle – in allen vier Programmen an derselben Stelle.
            „daneben" heißt: Der folgende Baustein steht daneben und läuft darunter in voller
            Breite weiter. Frei platzierte Bausteine kennen keine Anordnung mehr.
          */}
          {(block.type === 'image' || block.type === 'table') && !block.free && (
            <Menu position="right-start" withArrow>
              <Menu.Target>
                <Tooltip label="Anordnung auf dem Blatt" position="right">
                  <ActionIcon size="sm" variant="default" aria-label="Anordnung">
                    <IconLayoutDistributeHorizontal size={14} />
                  </ActionIcon>
                </Tooltip>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>Anordnung auf dem Blatt</Menu.Label>
                {(
                  [
                    ...(block.type === 'image' ? [{ wert: undefined, text: 'Automatisch' }] : []),
                    { wert: 'none' as const, text: 'Untereinander' },
                    { wert: 'left' as const, text: 'Links daneben' },
                    { wert: 'right' as const, text: 'Rechts daneben' }
                  ] as { wert: 'left' | 'right' | 'none' | undefined; text: string }[]
                ).map((o) => (
                  <Menu.Item
                    key={o.text}
                    fw={block.side === o.wert ? 700 : undefined}
                    onClick={() =>
                      onUpdate((d) => {
                        if (d.type === 'image') d.side = o.wert
                        // Von Hand gewählt (03.11.2026): gilt auch für große Tabellen (didactics/tabelleDaneben.ts)
                        if (d.type === 'table') (d.side = o.wert), (d.seiteVonHand = true)
                      })
                    }
                  >
                    {o.text}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          )}
          {onMove && !block.free && (
            <>
              <Tooltip label="Nach oben" position="right">
                <ActionIcon size="sm" variant="default" aria-label="Nach oben" onClick={() => onMove(-1)}>
                  <IconArrowUp size={14} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label="Nach unten" position="right">
                <ActionIcon size="sm" variant="default" aria-label="Nach unten" onClick={() => onMove(1)}>
                  <IconArrowDown size={14} />
                </ActionIcon>
              </Tooltip>
            </>
          )}
          {extras}
          {menue && (
            <Menu position="left-start" withArrow shadow="md">
              <Menu.Target>
                <Tooltip label="Weitere Aktionen" position="right">
                  <ActionIcon size="sm" variant="default" aria-label="Weitere Aktionen">
                    <IconDots size={14} />
                  </ActionIcon>
                </Tooltip>
              </Menu.Target>
              <Menu.Dropdown>{menue}</Menu.Dropdown>
            </Menu>
          )}
        </div>
      )}
      {children}
    </div>
  )
}
