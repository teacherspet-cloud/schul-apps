/**
 * Lineal und Zirkel auf dem freigegebenen Arbeitsblatt (02.12.2026, Wunsch der Lehrkraft; Bedienung abgestimmt).
 *
 * LINEAL: Vom Anfangs- zum Endpunkt ziehen. Beim Ziehen liegt ein Lineal mit Zentimeter- und Millimeterskala unter
 * der Strecke, groß daneben „6,0 cm · 30°". Die Länge rastet auf ganze Millimeter, die Richtung auf ganze Grad (nahe
 * 0°/45°/90° genau dort); Enden rasten an Fangpunkten ein (Enden, Einstiche, Schnittpunkte von Zirkelbögen).
 *
 * ZIRKEL „wie echt": 1. Einstich setzen und nach außen ziehen – der Zirkel spreizt sich, „r = 5,0 cm" (auf Millimeter;
 * an einem Fangpunkt genau dessen Abstand). 2. Der Zirkel bleibt stehen. Irgendwo im Kreis (oder am Griff oben)
 * ansetzen und herumziehen zeichnet den Bogen, so weit gedreht wird – einmal herum = ganzer Kreis. 3. Nadel ziehen = Zirkel versetzen (Radius
 * bleibt, wie beim echten Zirkel), Mine ziehen = Radius ändern. Daneben in der Leiste: Radius eintippen, ganzer Kreis.
 *
 * Gezeichnete Strecken und Bögen sind Objekte (shared/blattObjekte.ts) – die Objektebene zeigt sie, radiert sie und
 * öffnet ihr Menü (Länge/Radius genau eintippen, Maß ein-/ausblenden). Hier entsteht nur Neues.
 */
import type { BlattObjekt } from '@shared/blattObjekte'
import {
  PX_JE_CM,
  PX_JE_MM,
  aufGrad,
  aufKreis,
  aufMillimeter,
  bogenPfad,
  cmText,
  fangen,
  fangpunkte,
  streckenWinkel,
  type Fangpunkt
} from '@shared/blattGeometrie'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ansagen } from '../../shared/ansage'
import type { Werkzeug } from './blattWerkzeuge'

/** Zirkel auf einer Seite: Einstich, Radius (Seitenpixel), Lage der Mine (Bildschirmwinkel) */
interface Zirkel {
  x: number
  y: number
  r: number
  mine: number
}

type Zug =
  | { art: 'lineal'; von: { x: number; y: number }; nach: { x: number; y: number }; fang?: boolean }
  | { art: 'aufziehen' | 'spreizen'; fang?: boolean }
  | { art: 'versetzen'; dx: number; dy: number }
  | { art: 'drehen'; start: number; letzt: number; summe: number; tipp?: { x: number; y: number }; weg?: number }

/** Ereignis der Leiste: ganzen Kreis mit dem gestellten Zirkel zeichnen */
export const VOLLKREIS_EREIGNIS = 'blatt-zirkel-vollkreis'

const neueId = (): string => Math.random().toString(36).slice(2, 10)
const grad = (rad: number): number => (rad * 180) / Math.PI
const GRAU = '#475569'

export function GeometrieEbene(p: {
  seite: number
  lage: { x: number; y: number; w: number; h: number }
  objekte: BlattObjekt[]
  aendern: (neu: BlattObjekt[]) => void
  werkzeug: Werkzeug
  farbe: string
  gesperrt: boolean
  /** Radius des Zirkels in cm (Leiste) – gilt für jeden neu gestellten Zirkel */
  zirkelCm: number
  setZirkelCm: (cm: number) => void
}): React.JSX.Element | null {
  const flaeche = useRef<HTMLDivElement>(null)
  const [zug, setZug] = useState<Zug | null>(null)
  const [zirkel, setZirkel] = useState<Zirkel | null>(null)
  const [zeiger, setZeiger] = useState<{ x: number; y: number } | null>(null)
  const [fang, setFang] = useState<Fangpunkt | null>(null)
  const aktiv = !p.gesperrt && (p.werkzeug === 'lineal' || p.werkzeug === 'zirkel')
  const eigene = useMemo(() => p.objekte.filter((o) => o.s === p.seite), [p.objekte, p.seite])
  const punkte = useMemo(() => fangpunkte(eigene), [eigene])

  // Werkzeug gewechselt: der Zirkel wird weggelegt
  useEffect(() => {
    if (p.werkzeug !== 'zirkel') setZirkel(null)
    setZug(null)
    setFang(null)
  }, [p.werkzeug])
  // Radius aus der Leiste eingetippt: der gestellte Zirkel spreizt sich mit
  useEffect(() => {
    setZirkel((z) => (z && Math.abs(z.r - p.zirkelCm * PX_JE_CM) > 0.5 ? { ...z, r: p.zirkelCm * PX_JE_CM } : z))
  }, [p.zirkelCm])
  // Ganzer Kreis aus der Leiste
  const zirkelRef = useRef(zirkel)
  zirkelRef.current = zirkel
  const neuRef = useRef<(o: BlattObjekt) => void>(() => undefined)
  neuRef.current = (o) => p.aendern([...p.objekte, o])
  useEffect(() => {
    const kreis = (): void => {
      const z = zirkelRef.current
      if (!z) return
      neuRef.current({ id: neueId(), s: p.seite, t: 'bogen', x: z.x, y: z.y, r: z.r, a1: 0, a2: 360, farbe: p.farbe })
      ansagen(`Kreis mit r = ${cmText(z.r)} gezeichnet`)
    }
    window.addEventListener(VOLLKREIS_EREIGNIS, kreis)
    return () => window.removeEventListener(VOLLKREIS_EREIGNIS, kreis)
  }, [p.seite, p.farbe])

  if (!aktiv && !zirkel) return null

  const punkt = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const r = flaeche.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * p.lage.w, y: ((e.clientY - r.top) / r.height) * p.lage.h }
  }
  /** Fangradius in Seitenpixeln: am Bildschirm etwa gleich groß, auch gezoomt */
  const fangRadius = (): number => {
    const r = flaeche.current?.getBoundingClientRect()
    return 14 * (r && r.width ? p.lage.w / r.width : 1)
  }
  const gefangen = (q: { x: number; y: number }): Fangpunkt | null => fangen(q, punkte, fangRadius())
  /** Radius aus dem Abstand: an einem Fangpunkt genau, sonst auf Millimeter */
  const radiusBis = (m: { x: number; y: number }, q: { x: number; y: number }): { r: number; fang: Fangpunkt | null } => {
    const f = gefangen(q)
    const d = Math.hypot((f ?? q).x - m.x, (f ?? q).y - m.y)
    return { r: f ? d : Math.max(PX_JE_MM, Math.round(d / PX_JE_MM) * PX_JE_MM), fang: f }
  }
  const mineVon = (z: Zirkel): { x: number; y: number } => aufKreis(z, z.mine)

  const runter = (e: React.PointerEvent): void => {
    if (!aktiv || e.button !== 0) return
    const q = punkt(e)
    flaeche.current!.setPointerCapture(e.pointerId)
    e.preventDefault()
    if (p.werkzeug === 'lineal') {
      const f = gefangen(q)
      const von = f ?? q
      setZug({ art: 'lineal', von, nach: von, fang: Boolean(f) })
      return
    }
    // Zirkel
    const z = zirkel
    const nah = fangRadius() * 1.2
    if (z) {
      const mine = mineVon(z)
      if (Math.hypot(q.x - z.x, q.y - z.y) <= nah) return setZug({ art: 'versetzen', dx: z.x - q.x, dy: z.y - q.y })
      if (Math.hypot(q.x - mine.x, q.y - mine.y) <= nah) return setZug({ art: 'spreizen' })
      const griff = griffVon(z)
      /*
       * Zeichnen = irgendwo IM Kreis oder knapp außerhalb ansetzen und herumziehen (02.12.2026, Befund der Lehrkraft: „mit
       * dem Zirkel kann man keinen Kreis einzeichnen"). Vorher zählte nur ein Ansetzen genau auf der gestrichelten
       * Kreislinie (± etwa 2 mm am Bildschirm); jeder andere Druck setzte still einen NEUEN Einstich – mit Maus und Stift
       * entstand so nie ein Bogen. Ein neuer Einstich entsteht jetzt nur deutlich außerhalb des Kreises.
       */
      const abstand = Math.hypot(q.x - z.x, q.y - z.y)
      const imKreis = abstand <= z.r + nah * 2.5
      // Auf einem anderen Fangpunkt (z. B. B bei SSS – liegt oft im ersten Kreis) = dort neu einstechen
      const fp = gefangen(q)
      const andererPunkt = fp && Math.hypot(fp.x - z.x, fp.y - z.y) > nah
      if (!andererPunkt && (imKreis || Math.hypot(q.x - griff.x, q.y - griff.y) <= nah)) {
        const w = imKreis ? grad(Math.atan2(q.y - z.y, q.x - z.x)) : z.mine
        setZirkel({ ...z, mine: w })
        // Kurz antippen ohne zu drehen = Nadel dorthin versetzen (hoch)
        return setZug({ art: 'drehen', start: w, letzt: w, summe: 0, tipp: q, weg: 0 })
      }
    }
    // Neuer Einstich: Radius aus der Leiste, bis aufgezogen wird
    const f = gefangen(q)
    const m = f ?? q
    setZirkel({ x: m.x, y: m.y, r: Math.max(PX_JE_MM, p.zirkelCm * PX_JE_CM), mine: -30 })
    setZug({ art: 'aufziehen' })
  }

  const bewegen = (e: React.PointerEvent): void => {
    if (!aktiv) return
    const q = punkt(e)
    setZeiger(q)
    if (!zug) {
      setFang(gefangen(q))
      return
    }
    if (zug.art === 'lineal') {
      const f = gefangen(q)
      setFang(f)
      const nach = f ?? aufMillimeter(zug.von, aufGrad(zug.von, q))
      setZug({ ...zug, nach, fang: Boolean(f) })
      return
    }
    if (!zirkel) return
    if (zug.art === 'versetzen') {
      const f = gefangen({ x: q.x + zug.dx, y: q.y + zug.dy })
      setFang(f)
      setZirkel({ ...zirkel, x: f?.x ?? q.x + zug.dx, y: f?.y ?? q.y + zug.dy })
      return
    }
    if (zug.art === 'aufziehen' || zug.art === 'spreizen') {
      // Erst ab ein paar Pixeln Weg: ein Antippen stellt nur den Einstich (Radius aus der Leiste)
      if (zug.art === 'aufziehen' && Math.hypot(q.x - zirkel.x, q.y - zirkel.y) < fangRadius() * 0.6) return
      const { r, fang: f } = radiusBis(zirkel, q)
      setFang(f)
      setZirkel({ ...zirkel, r, mine: grad(Math.atan2(q.y - zirkel.y, q.x - zirkel.x)) })
      return
    }
    // Drehen: Winkel fortlaufend aufsummieren (über ±180° hinweg), höchstens einmal herum
    if (zug.art !== 'drehen') return
    const w = grad(Math.atan2(q.y - zirkel.y, q.x - zirkel.x))
    let d = w - zug.letzt
    if (d > 180) d -= 360
    if (d < -180) d += 360
    const summe = Math.max(-360, Math.min(360, zug.summe + d))
    const weg = Math.max(zug.weg ?? 0, zug.tipp ? Math.hypot(q.x - zug.tipp.x, q.y - zug.tipp.y) : 0)
    setZug({ ...zug, letzt: w, summe, weg })
    setZirkel({ ...zirkel, mine: zug.start + summe })
  }

  const hoch = (): void => {
    const z = zug
    setZug(null)
    setFang(null)
    if (!z) return
    if (z.art === 'lineal') {
      if (Math.hypot(z.nach.x - z.von.x, z.nach.y - z.von.y) >= 3 * PX_JE_MM) {
        const o: BlattObjekt = { id: neueId(), s: p.seite, t: 'strecke', x: r1(z.von.x), y: r1(z.von.y), x2: r1(z.nach.x), y2: r1(z.nach.y), farbe: p.farbe }
        p.aendern([...p.objekte, o])
        ansagen(`Strecke ${cmText(Math.hypot(z.nach.x - z.von.x, z.nach.y - z.von.y))} gezeichnet`)
      }
      return
    }
    if (!zirkel) return
    if (z.art === 'aufziehen' || z.art === 'spreizen') {
      p.setZirkelCm(Math.round((zirkel.r / PX_JE_CM) * 100) / 100)
      ansagen(`Zirkel steht, r = ${cmText(zirkel.r)}. Jetzt im Kreis herumziehen.`)
      return
    }
    // Nur angetippt (kaum bewegt): Nadel an diese Stelle, Radius bleibt – wie den Zirkel umsetzen
    if (z.art === 'drehen' && z.tipp && (z.weg ?? 0) < fangRadius() * 0.6 && Math.abs(z.summe) < 3) {
      const f = gefangen(z.tipp)
      setZirkel({ ...zirkel, x: (f ?? z.tipp).x, y: (f ?? z.tipp).y })
      ansagen(`Zirkel versetzt, r = ${cmText(zirkel.r)}`)
      return
    }
    if (z.art === 'drehen' && Math.abs(z.summe) >= 3) {
      const voll = Math.abs(z.summe) >= 355
      p.aendern([
        ...p.objekte,
        {
          id: neueId(),
          s: p.seite,
          t: 'bogen',
          x: r1(zirkel.x),
          y: r1(zirkel.y),
          r: r1(zirkel.r),
          a1: voll ? 0 : r1(z.start),
          a2: voll ? 360 : r1(z.summe),
          farbe: p.farbe
        }
      ])
      ansagen(voll ? `Kreis mit r = ${cmText(zirkel.r)} gezeichnet` : `Bogen mit r = ${cmText(zirkel.r)} gezeichnet`)
    }
  }

  // ---------- Zeichnung ----------
  const blase = (x: number, y: number, text: string): React.JSX.Element => {
    const b = Math.max(70, text.length * 9.5)
    return (
      <g data-mess-blase={text} style={{ pointerEvents: 'none' }}>
        <rect x={x - b / 2} y={y - 40} width={b} height={28} rx={14} fill="#0ca678" />
        <text x={x} y={y - 20.5} textAnchor="middle" fontSize={16} fontWeight={700} fill="#fff" fontFamily="system-ui, sans-serif">
          {text}
        </text>
      </g>
    )
  }

  const lineal = zug?.art === 'lineal' ? zug : null
  const linealLaenge = lineal ? Math.hypot(lineal.nach.x - lineal.von.x, lineal.nach.y - lineal.von.y) : 0
  const drehen = zug?.art === 'drehen' ? zug : null

  return (
    <div
      ref={flaeche}
      style={{
        position: 'absolute',
        left: p.lage.x,
        top: p.lage.y,
        width: p.lage.w,
        height: p.lage.h,
        zIndex: 13,
        pointerEvents: aktiv ? 'auto' : 'none',
        touchAction: aktiv ? 'none' : 'auto',
        cursor: aktiv ? 'crosshair' : undefined
      }}
      data-geometrie={p.seite}
      data-zeichen-seite={p.seite}
      onPointerDown={runter}
      onPointerMove={bewegen}
      onPointerUp={hoch}
      onPointerCancel={hoch}
      onPointerLeave={() => !zug && (setZeiger(null), setFang(null))}
    >
      <svg width={p.lage.w} height={p.lage.h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>
        {/* Fangpunkte zart, der getroffene deutlich */}
        {aktiv && punkte.map((f, i) => <circle key={i} cx={f.x} cy={f.y} r={2.4} fill="none" stroke="#0ca678" strokeOpacity={0.5} strokeWidth={1} />)}
        {fang && <circle cx={fang.x} cy={fang.y} r={7} fill="rgba(12,166,120,0.18)" stroke="#0ca678" strokeWidth={2} data-fang />}
        {/* Lineal beim Ziehen: Skala in echten Millimetern, unter der Strecke */}
        {lineal && linealLaenge > 2 && (
          <>
            <LinealBild von={lineal.von} nach={lineal.nach} />
            <line x1={lineal.von.x} y1={lineal.von.y} x2={lineal.nach.x} y2={lineal.nach.y} stroke={p.farbe} strokeWidth={1.6} strokeLinecap="round" />
            {blase(
              lineal.nach.x,
              lineal.nach.y - 6,
              `${cmText(linealLaenge)} · ${streckenWinkel({ x: lineal.von.x, y: lineal.von.y, x2: lineal.nach.x, y2: lineal.nach.y })}°`
            )}
          </>
        )}
        {/* Zirkel: Bogen beim Drehen, Führungskreis gestrichelt, der Zirkel selbst */}
        {zirkel && (
          <>
            <circle cx={zirkel.x} cy={zirkel.y} r={zirkel.r} fill="none" stroke={GRAU} strokeOpacity={0.35} strokeDasharray="4 5" strokeWidth={1} />
            {drehen && Math.abs(drehen.summe) > 0.5 && (
              <path
                d={bogenPfad({ x: zirkel.x, y: zirkel.y, r: zirkel.r, a1: drehen.start, a2: Math.abs(drehen.summe) >= 355 ? 360 : drehen.summe })}
                fill="none"
                stroke={p.farbe}
                strokeWidth={1.3}
              />
            )}
            <ZirkelBild z={zirkel} />
            {(zug?.art === 'aufziehen' || zug?.art === 'spreizen' || drehen || !zug) &&
              blase(
                mineVon(zirkel).x,
                Math.min(mineVon(zirkel).y, griffVon(zirkel).y) - 8,
                drehen ? `r = ${cmText(zirkel.r)} · ${Math.round(Math.abs(drehen.summe))}°` : `r = ${cmText(zirkel.r)}`
              )}
          </>
        )}
        {/* Zirkel steht: sichtbar sagen, wie es weitergeht (vorher nur für Bildschirmleser angesagt) */}
        {aktiv && !zug && zirkel && p.werkzeug === 'zirkel' && (
          <text
            x={zirkel.x}
            y={zirkel.y + zirkel.r + 22}
            textAnchor="middle"
            fontSize={13}
            fontWeight={600}
            fill="#0ca678"
            stroke="#fff"
            strokeWidth={3}
            paintOrder="stroke"
            fontFamily="system-ui, sans-serif"
            style={{ pointerEvents: 'none' }}
            data-zirkel-hinweis
          >
            Im Kreis herumziehen = zeichnen · Nadel ziehen = versetzen
          </text>
        )}
        {/* Hinweis am Zeiger, solange noch nichts gestellt ist */}
        {aktiv && !zug && zeiger && p.werkzeug === 'zirkel' && !zirkel && (
          <text x={zeiger.x + 14} y={zeiger.y - 10} fontSize={12} fill={GRAU} fontFamily="system-ui, sans-serif" style={{ pointerEvents: 'none' }}>
            Einstich setzen und nach außen ziehen
          </text>
        )}
      </svg>
    </div>
  )
}

const r1 = (n: number): number => Math.round(n * 10) / 10

/** Griff oben am Zirkel: über der Mitte zwischen Nadel und Mine */
function griffVon(z: Zirkel): { x: number; y: number } {
  const mine = aufKreis(z, z.mine)
  const mx = (z.x + mine.x) / 2
  const my = (z.y + mine.y) / 2
  const l = Math.hypot(mine.x - z.x, mine.y - z.y) || 1
  // Senkrecht zur Verbindung, nach oben (Bildschirm)
  let nx = (mine.y - z.y) / l
  let ny = -(mine.x - z.x) / l
  if (ny > 0) (nx = -nx), (ny = -ny)
  const h = Math.max(36, Math.min(110, l * 0.7))
  return { x: mx + nx * h, y: my + ny * h }
}

/** Zirkel als Zeichnung: zwei Schenkel, Nadel, Mine, Griff */
function ZirkelBild({ z }: { z: Zirkel }): React.JSX.Element {
  const mine = aufKreis(z, z.mine)
  const g = griffVon(z)
  return (
    <g data-zirkel style={{ pointerEvents: 'none' }}>
      <line x1={g.x} y1={g.y} x2={z.x} y2={z.y} stroke={GRAU} strokeWidth={4} strokeLinecap="round" strokeOpacity={0.75} />
      <line x1={g.x} y1={g.y} x2={mine.x} y2={mine.y} stroke={GRAU} strokeWidth={4} strokeLinecap="round" strokeOpacity={0.75} />
      <circle cx={g.x} cy={g.y} r={7} fill="#e2e8f0" stroke={GRAU} strokeWidth={2} data-zirkel-griff />
      <circle cx={z.x} cy={z.y} r={4} fill="#fff" stroke="#0f172a" strokeWidth={2} data-zirkel-nadel />
      <circle cx={mine.x} cy={mine.y} r={5} fill="#1d4ed8" stroke="#fff" strokeWidth={1.5} data-zirkel-mine />
    </g>
  )
}

/** Lineal unter der Strecke: durchscheinend, Teilstriche je mm, Zahlen je cm (ab dem Anfangspunkt) */
function LinealBild({ von, nach }: { von: { x: number; y: number }; nach: { x: number; y: number } }): React.JSX.Element {
  const l = Math.hypot(nach.x - von.x, nach.y - von.y)
  const w = grad(Math.atan2(nach.y - von.y, nach.x - von.x))
  const ueber = 10
  const mm = Math.ceil((l + ueber) / PX_JE_MM)
  const striche: React.JSX.Element[] = []
  for (let i = 0; i <= mm; i++) {
    const x = i * PX_JE_MM
    const lang = i % 10 === 0 ? 11 : i % 5 === 0 ? 7.5 : 4.5
    striche.push(<line key={i} x1={x} y1={0} x2={x} y2={lang} stroke="#334155" strokeWidth={i % 10 === 0 ? 1 : 0.6} />)
    if (i % 10 === 0)
      striche.push(
        <text key={`t${i}`} x={x} y={21} textAnchor="middle" fontSize={9} fill="#334155" fontFamily="system-ui, sans-serif">
          {i / 10}
        </text>
      )
  }
  return (
    <g transform={`translate(${von.x} ${von.y}) rotate(${w})`} data-lineal style={{ pointerEvents: 'none' }}>
      <rect x={-ueber} y={0} width={l + 2 * ueber} height={26} rx={3} fill="rgba(186,230,253,0.55)" stroke="#0284c7" strokeOpacity={0.6} />
      {striche}
    </g>
  )
}
