import { useRef, useState } from 'react'
import { newId } from '../../vokabeltest/model/random'
import { markenStil, notizText } from '../blattLayout'
import { anDerHandschrift, kastenStil, randLagen, scanHoeheMm, verbesserungAmRand, verbesserungOben } from '../handschrift/darstellung'
import { wortAn } from '../handschrift/lage'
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
 * lässt sich anfassen und verschieben; „Marker setzen" rastet am angeklickten Wort ein.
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

  return (
    <div className="bl-block bl-scan" data-rm-scan>
      <div className="bl-text">
        <div
          ref={flaeche}
          className="bl-scanbild"
          style={{ cursor: markerSetzen ? 'crosshair' : undefined, touchAction: zieht ? 'none' : undefined, userSelect: 'none' }}
          onClick={(e) => {
            if (!markerSetzen) return
            const p = lage(e)
            if (!p) return
            const id = newId()
            // Handschrift: am angeklickten Wort einrasten
            const wort = hs ? wortAn(hs, seite, p.x, p.y) : null
            c.setzeRand((r) =>
              r.push(
                wort
                  ? { id, zitat: '', text: '', art: 'fehler', seite, x: r1(wort.x + wort.w / 2), y: r1(wort.y + wort.h), stellen: [wort], gesetzt: true }
                  : { id, zitat: '', text: '', art: 'fehler', seite, x: r1(p.x), y: r1(p.y), gesetzt: true }
              )
            )
            c.setFokus(id)
            gesetzt()
          }}
          data-scan-seite={seite}
        >
          <img src={src} alt={`Seite ${seite + 1}`} draggable={false} />
          {notizen.map((g) => {
            const { nr, k } = g
            const stellen = (k.stellen ?? []).filter((s) => s.seite === seite)
            if (!stellen.length)
              return (k.seite ?? 0) === seite ? (
                <span
                  key={k.id}
                  className={`bl-marker ${k.art} rm-marker`}
                  style={{ left: `${k.x ?? 50}%`, top: `${k.y ?? 50}%` }}
                  {...ziehen(k.id)}
                  aria-label={`Marker ${nr}`}
                  data-marker={nr}
                >
                  {nr}
                </span>
              ) : null
            const stil = markenStil(k)
            return stellen.map((st, i) => (
              <span key={`${k.id}-${i}`}>
                <span
                  className={`bl-hs-stelle ${stil} rm-hs-zieh`}
                  style={Object.fromEntries(
                    kastenStil(st)
                      .split(';')
                      .map((t) => t.split(':') as [string, string])
                  )}
                  {...ziehen(k.id)}
                  aria-label={`Markierung ${nr}`}
                  data-hs-stelle={k.id}
                />
                {i === 0 && verbesserungOben(k, hoehe) && (
                  <span className="bl-hs-verb" style={{ left: `${st.x}%`, top: `${st.y}%` }} data-hs-verb={k.id}>
                    {k.verbesserung}
                  </span>
                )}
                {i === stellen.length - 1 && k.art === 'lob' && (
                  <span className="bl-hs-haken" style={{ left: `${st.x + st.w}%`, top: `${st.y}%` }}>
                    ✓
                  </span>
                )}
              </span>
            ))
          })}
        </div>
      </div>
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
