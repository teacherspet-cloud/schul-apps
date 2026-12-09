import { useEffect, useRef, useState } from 'react'
import { newId } from '../../vokabeltest/model/random'
import { markenStil, notizText } from '../blattLayout'
import { anDerHandschrift, markenTeile, schriftRandVon, randLagen, scanHoeheMm, verbesserungAmRand } from '../handschrift/darstellung'
import { auswahlVon, seitenWoerter, wortIndexAn } from '../handschrift/lage'
import { kommentarAus, markerKriterien, type MarkerWahl, type WerkzeugId } from '../markieren'
import MarkierWerkzeug from './MarkierWerkzeug'
import { klemme, type NummerierterKommentar } from '../korrekturrand'
import { RandNotiz } from './RandEditor'
import { useBlatt } from './blattTeile'

/**
 * Kommentare am eingescannten Schülertext – als Seite des A4-Blatts (29.09.2026, abgestimmt:
 * „halbautomatisch, zum Feinjustieren ziehbar"): Die KI setzt nummerierte Marker ungefähr an die
 * Stelle; hier lassen sie sich mit der Maus oder dem Finger genau hinziehen. Ist „Marker setzen"
 * an (Leiste über dem Blatt), entsteht mit einem Klick ins Bild eine neue Notiz an dieser Stelle.
 * Die Notizen stehen am Korrekturrand daneben und sind dort direkt bearbeitbar.
 *
 * Handschrift (09.12.2026, abgestimmt „Rotstift wie von Hand"): Kommentare mit Stellen erscheinen als Unterstreichung
 * an den Wörtern, die Verbesserung darüber, die Notiz am Rand auf Höhe der Zeile – ohne Nummer. Eine Unterstreichung
 * lässt sich anfassen und verschieben.
 *
 * Markieren (09.12.2026, Etappe 1): Über die Wörter ziehen – auch über mehrere Zeilen – oder ein Wort anklicken; danach
 * die Leiste: Fehler, Ausdruck, Lob, Hinweis, Klammer, Einfügen, Streichen, Textmarker je Kriterium.
 */
export default function ScanEditor({
  seite,
  src,
  notizen,
  verhaeltnis,
  markerSetzen,
  gesetzt
}: {
  seite: number
  src: string
  notizen: NummerierterKommentar[]
  verhaeltnis?: number
  markerSetzen: boolean
  /** Nach dem Setzen eines Markers (schaltet „Marker setzen" wieder aus) */
  gesetzt: () => void
}): React.JSX.Element {
  const c = useBlatt()
  const [zieht, setZieht] = useState<{ id: string; x: number; y: number } | null>(null)
  const flaeche = useRef<HTMLDivElement>(null)
  const hs = c.a.handschrift
  const gross = c.a.ausgleich?.massnahmen.includes('grossdruck') ?? false
  const hoehe = scanHoeheMm(verhaeltnis)
  const lagen = randLagen(notizen, hoehe, (k) => c.n(notizText(k)), gross)

  const lage = (e: React.PointerEvent | React.MouseEvent): { x: number; y: number } | null => {
    const el = flaeche.current
    if (!el) return null
    const b = el.getBoundingClientRect()
    return { x: klemme(((e.clientX - b.left) / b.width) * 100), y: klemme(((e.clientY - b.top) / b.height) * 100) }
  }
  const r1 = (v: number): number => Math.round(v * 10) / 10

  /**
   * Ziehen: Marker bzw. Unterstreichung folgt dem Zeiger (Stellen um denselben Weg verschoben). Die Bewegung hört am
   * Fenster mit – die Ansicht baut die Seite nach jeder Änderung neu auf, ein Griff am Element ginge dabei verloren.
   */
  const ziehen = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation()
      e.preventDefault()
      // Anfassen wählt die Notiz – Entf löscht sie dann
      c.waehle(id)
      const el = flaeche.current
      const start = lage(e)
      if (!el || !start) return
      // Gerechnet wird mit dem Weg des Zeigers seit dem Anfassen (Bildschirmpixel → Prozent der Bildgröße) und dem
      // Stand beim Anfassen – verschiebt sich das Blatt während des Ziehens, springt die Markierung nicht
      const r0 = el.getBoundingClientRect()
      const sx = e.clientX
      const sy = e.clientY
      const vorher = c.a.bogen?.rand?.find((y) => y.id === id)
      const alt = vorher ? { x: vorher.x ?? 50, y: vorher.y ?? 50, stellen: vorher.stellen?.map((st) => ({ ...st })) } : null
      setZieht({ id, ...start })
      const bewegen = (ev: PointerEvent): void => {
        if (!alt) return
        const dx = ((ev.clientX - sx) / r0.width) * 100
        const dy = ((ev.clientY - sy) / r0.height) * 100
        c.setzeRand((rand) => {
          const x = rand.find((y) => y.id === id)
          if (!x) return
          if (alt.stellen?.length)
            x.stellen = alt.stellen.map((st) => (st.seite === seite ? { ...st, x: r1(klemme(st.x + dx)), y: r1(klemme(st.y + dy)) } : st))
          x.x = r1(klemme(alt.x + dx))
          x.y = r1(klemme(alt.y + dy))
          x.gesetzt = true
          // Verschieben bestätigt einen Vorschlag der KI
          delete x.vorschlag
        }, `marker-${id}`)
      }
      const ende = (): void => {
        window.removeEventListener('pointermove', bewegen)
        window.removeEventListener('pointerup', ende)
        window.removeEventListener('pointercancel', ende)
        setZieht(null)
      }
      window.addEventListener('pointermove', bewegen)
      window.addEventListener('pointerup', ende)
      window.addEventListener('pointercancel', ende)
    },
    onClick: (e: React.MouseEvent) => e.stopPropagation()
  })

  // ---------- Markieren durch Ziehen über die Wörter (09.12.2026, Etappe 1) ----------
  const woerter = hs ? seitenWoerter(hs, seite) : []
  const [wahl, setWahl] = useState<{ von: number; bis: number; x?: number; y?: number } | null>(null)
  const wahlRef = useRef(wahl)
  wahlRef.current = wahl
  // Leiste offen: ein Klick daneben schließt sie
  useEffect(() => {
    if (wahl?.x == null) return
    // Klicks in der Leiste und in ihrem Farbmenü (eigenes Fenster) lassen sie offen
    const zu = (ev: PointerEvent): void => {
      if ((ev.target as Element | null)?.closest?.('[data-rm-auswahl], .mantine-Menu-dropdown, .mantine-Tooltip-tooltip')) return
      setWahl(null)
    }
    window.addEventListener('pointerdown', zu)
    return () => window.removeEventListener('pointerdown', zu)
  }, [wahl?.x])
  const markierenStart = (e: React.PointerEvent): void => {
    if (!woerter.length || e.button !== 0) return
    const p = lage(e)
    if (!p) return
    const i = wortIndexAn(woerter, p.x, p.y)
    if (i < 0) return
    e.preventDefault()
    e.stopPropagation()
    setWahl({ von: i, bis: i })
    const bewegen = (ev: PointerEvent): void => {
      const el = flaeche.current
      if (!el) return
      const b = el.getBoundingClientRect()
      const j = wortIndexAn(woerter, ((ev.clientX - b.left) / b.width) * 100, ((ev.clientY - b.top) / b.height) * 100, 6)
      if (j >= 0) setWahl((w) => (w && w.x == null ? { ...w, bis: j } : w))
    }
    const ende = (ev: PointerEvent): void => {
      window.removeEventListener('pointermove', bewegen)
      window.removeEventListener('pointerup', ende)
      const w = wahlRef.current
      if (w) setWahl({ ...w, x: ev.clientX, y: ev.clientY + 10 })
    }
    window.addEventListener('pointermove', bewegen)
    window.addEventListener('pointerup', ende)
  }
  const anlegen = (wz: WerkzeugId, marker?: MarkerWahl, z?: string): void => {
    if (!wahl) return
    const { zitat, stellen } = auswahlVon(woerter, wahl.von, wahl.bis, seite)
    const erst = stellen[0]
    if (!erst) return
    const id = newId()
    c.setzeRand((r) =>
      r.push({
        id,
        zitat,
        text: '',
        ...kommentarAus(wz, c.zeichen, marker),
        ...(z ? { zeichen: z } : {}),
        seite,
        x: r1(erst.x + erst.w / 2),
        y: r1(erst.y + erst.h),
        stellen,
        gesetzt: true
      })
    )
    c.setFokus(id)
    setWahl(null)
  }
  const auswahl = wahl ? auswahlVon(woerter, wahl.von, wahl.bis, seite).stellen : []
  const teile = markenTeile(notizen, seite, (g) => markenStil(g.k), hoehe, schriftRandVon(hs, seite))

  return (
    <div className="bl-block bl-scan" data-rm-scan>
      <div className="bl-text">
        <div
          ref={flaeche}
          className="bl-scanbild"
          style={{ cursor: markerSetzen ? 'crosshair' : woerter.length ? 'text' : undefined, touchAction: zieht || wahl ? 'none' : undefined, userSelect: 'none' }}
          onPointerDown={markierenStart}
          onClick={(e) => {
            // Ältere Scans ohne vermessene Handschrift: „Marker setzen" setzt einen Punkt
            if (!markerSetzen || woerter.length) return
            const p = lage(e)
            if (!p) return
            const id = newId()
            c.setzeRand((r) => r.push({ id, zitat: '', text: '', art: 'fehler', seite, x: r1(p.x), y: r1(p.y), gesetzt: true }))
            c.setFokus(id)
            gesetzt()
          }}
          data-scan-seite={seite}
        >
          <img src={src} alt={`Seite ${seite + 1}`} draggable={false} />
          {teile.map((t) =>
            t.griff ? (
              <span
                key={t.key}
                className={`${t.klasse} ${t.nr != null ? 'rm-marker' : 'rm-hs-zieh'}${c.gewaehlt === t.id ? ' rm-gewaehlt' : ''}`}
                style={t.stil}
                {...ziehen(t.id)}
                data-rm-wahl={t.id}
                aria-label={t.nr != null ? `Marker ${t.nr}` : 'Markierung'}
                {...(t.nr != null ? { 'data-marker': t.nr } : { 'data-hs-stelle': t.id })}
              >
                {t.text}
              </span>
            ) : (
              <span key={t.key} className={t.klasse} style={t.stil} {...(t.klasse === 'bl-hs-verb' ? { 'data-hs-verb': t.id } : {})}>
                {t.text}
              </span>
            )
          )}
          {auswahl.map((st, i) => (
            <span key={`wahl-${i}`} className="rm-hs-auswahl" style={{ left: `${st.x}%`, top: `${st.y}%`, width: `${st.w}%`, height: `${st.h}%` }} />
          ))}
        </div>
      </div>
      {wahl?.x != null && (
        <MarkierWerkzeug
          x={wahl.x}
          y={wahl.y ?? 0}
          marker={markerKriterien(c.r, c.a)}
          waehle={anlegen}
          zeichen={c.zeichen.map((z) => z.zeichen).filter((z) => /^\p{L}+$/u.test(z))}
          schliessen={() => setWahl(null)}
        />
      )}
      <div className="bl-rand bl-hs-rand" style={{ height: `${(hoehe + 4).toFixed(1)}mm` }}>
        {notizen.map((g) => {
          const l = lagen.get(g.k.id)
          return (
            <RandNotiz
              key={g.k.id}
              g={g}
              ohneNr={anDerHandschrift(g.k)}
              verbesserung={verbesserungAmRand(g.k, hoehe) ? g.k.verbesserung : undefined}
              stil={l ? ({ top: `${l.oben}mm`, '--mass': l.mass } as React.CSSProperties) : undefined}
            />
          )
        })}
      </div>
    </div>
  )
}
