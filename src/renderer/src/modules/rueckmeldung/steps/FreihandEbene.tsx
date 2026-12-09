import { useRef, useState } from 'react'
import { newId } from '../../vokabeltest/model/random'
import { ausduennen, BLOCK_BREITE_MM, FREIHAND_FARBE, pfadD, stricheFuer, strichNahe, type FreihandFarbe, type FreihandStrich } from '../freihand'
import { useBlatt } from './blattTeile'

/** Stift-Einstellung über dem Blatt (Leiste im Kopf des Bogens) */
export interface StiftWahl {
  farbe: FreihandFarbe
  breite: number
  radieren: boolean
}

/**
 * Freihand-Ebene eines Blocks (09.12.2026, Etappe 5): zeigt die Striche des Blocks; mit eingeschaltetem Stift wird
 * gezeichnet (Maus, Finger, Apple Pencil) bzw. radiert. Hat das Gerät schon einen Stift benutzt, zeichnet der Finger
 * nicht (Handballen auf dem iPad).
 */
export default function FreihandEbene({
  basis,
  von,
  vonListe,
  stift
}: {
  basis: string
  von: number
  vonListe: number[]
  stift: StiftWahl | null
}): React.JSX.Element | null {
  const c = useBlatt()
  const flaeche = useRef<HTMLDivElement>(null)
  const [neu, setNeu] = useState<number[] | null>(null)
  const striche = stricheFuer(c.a.bogen?.freihand, basis, von, vonListe)
  if (!stift && !striche.length) return null

  const mm = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const el = flaeche.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    const proMm = r.width / BLOCK_BREITE_MM
    return [Math.round(((e.clientX - r.left) / proMm) * 10) / 10, Math.round(((e.clientY - r.top) / proMm) * 10) / 10]
  }
  const radieren = (x: number, y: number): void => {
    if (!striche.some((s) => strichNahe(s, x, y))) return
    c.setzeBogen((b) => {
      b.freihand = (b.freihand ?? []).filter((s) => !(s.basis === basis && strichNahe(s, x, y)))
    }, `freihand-radieren-${basis}`)
  }

  const unten = Math.max(10, ...striche.flatMap((s) => s.punkte.filter((_, i) => i % 2 === 1)), ...(neu ?? []).filter((_, i) => i % 2 === 1)) + 3
  return (
    <div
      ref={flaeche}
      className="rm-freihand"
      data-rm-freihand={basis}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 6,
        pointerEvents: stift ? 'auto' : 'none',
        cursor: stift ? (stift.radieren ? 'cell' : 'crosshair') : undefined,
        touchAction: stift ? 'none' : undefined
      }}
      onPointerDown={(e) => {
        if (!stift) return
        if (e.pointerType === 'pen') window.__rmStift = true
        if (e.pointerType === 'touch' && window.__rmStift) return
        e.preventDefault()
        e.stopPropagation()
        const p = mm(e)
        if (!p) return
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        if (stift.radieren) radieren(p[0], p[1])
        else setNeu([p[0], p[1]])
      }}
      onPointerMove={(e) => {
        if (!stift || !(e.buttons & 1)) return
        const p = mm(e)
        if (!p) return
        if (stift.radieren) radieren(p[0], p[1])
        else setNeu((n) => (n ? [...n, p[0], p[1]] : n))
      }}
      onPointerUp={() => {
        if (!stift || stift.radieren || !neu) return setNeu(null)
        const punkte = ausduennen(neu)
        setNeu(null)
        if (punkte.length < 2) return
        const strich: FreihandStrich = {
          id: newId(),
          basis,
          von,
          farbe: stift.farbe,
          breite: stift.breite,
          punkte: punkte.length === 2 ? [...punkte, punkte[0] + 0.1, punkte[1]] : punkte
        }
        c.setzeBogen((b) => {
          b.freihand = [...(b.freihand ?? []), strich]
        })
      }}
    >
      <svg
        viewBox={`0 0 ${BLOCK_BREITE_MM} ${Math.ceil(unten)}`}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: `${BLOCK_BREITE_MM}mm`,
          height: `${Math.ceil(unten)}mm`,
          overflow: 'visible',
          pointerEvents: 'none'
        }}
      >
        {striche.map((s) => (
          <path
            key={s.id}
            d={pfadD(s.punkte)}
            fill="none"
            stroke={FREIHAND_FARBE[s.farbe]}
            strokeWidth={s.breite}
            strokeLinecap="round"
            strokeLinejoin="round"
            data-rm-strich={s.id}
          />
        ))}
        {neu && stift && (
          <path d={pfadD(neu)} fill="none" stroke={FREIHAND_FARBE[stift.farbe]} strokeWidth={stift.breite} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    </div>
  )
}

declare global {
  interface Window {
    /** Gerät hat schon einen Stift benutzt – Finger zeichnen dann nicht (Handballen) */
    __rmStift?: boolean
  }
}
