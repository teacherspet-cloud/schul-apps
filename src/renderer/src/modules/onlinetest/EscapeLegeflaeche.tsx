/**
 * Legefläche des digitalen Escape Rooms (Etappe 5, 17.12.2026; abgestimmt: „Antippen statt Ziehen" überall, Domino rastet an
 * JEDE freie Kante, die Fläche verrät nicht, ob etwas richtig liegt – das prüft nur das Schloss).
 *  - Domino: Karte antippen, dann eine freie Kante (Anfang/Ende der Kette) – oder die Karte dorthin ziehen, sie rastet ein.
 *    Eine gelegte Karte antippen oder aus der Kette ziehen nimmt sie wieder heraus.
 *  - Graph – Term – Situation: Graph bzw. Situation antippen, dann das Feld am Term – oder hinziehen.
 * Unten steht, was sich aus der Lage ablesen lässt (Buchstaben bzw. Ziffern) – reine Lesehilfe.
 * Die Lage wird je Person auf dem Server gespeichert (/s/api/blatt/escape/legen).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Badge, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { IconPuzzle } from '@tabler/icons-react'
import { lageAblesen, type EscapeLage, type EscapeLegen } from '@shared/escapeDigital'
import { senden } from './serverApi'

type Ziel = { id: string; nimmt: (teil: string) => boolean }
type Zug = { teil: string; x: number; y: number; startX: number; startY: number; aktiv: boolean; breite: number }

/** Ziehen mit Zeiger (Maus, Finger, Stift) und Einrasten am nächsten passenden Ziel; ohne Bewegung zählt es als Antippen */
function useZiehen(p: { abgelegt: (teil: string, ziel: string | null) => void; angetippt: (teil: string) => void }) {
  const ziele = useRef(new Map<string, { el: HTMLElement; nimmt: (teil: string) => boolean }>())
  const [zug, setZug] = useState<Zug | null>(null)
  const [nahe, setNahe] = useState<string | null>(null)
  const zugRef = useRef<Zug | null>(null)
  const naheRef = useRef<string | null>(null)
  const pRef = useRef(p)
  pRef.current = p

  const ziel = useCallback(
    (z: Ziel) => (el: HTMLElement | null) => {
      if (el) ziele.current.set(z.id, { el, nimmt: z.nimmt })
      else ziele.current.delete(z.id)
    },
    []
  )
  const naechstes = (teil: string, x: number, y: number): string | null => {
    let best: string | null = null
    let abstand = 90
    for (const [id, z] of ziele.current) {
      if (!z.nimmt(teil)) continue
      const r = z.el.getBoundingClientRect()
      const dx = Math.max(r.left - x, 0, x - r.right)
      const dy = Math.max(r.top - y, 0, y - r.bottom)
      const d = Math.hypot(dx, dy)
      if (d < abstand) {
        abstand = d
        best = id
      }
    }
    return best
  }
  useEffect(() => {
    if (!zug) return
    const bewegt = (e: PointerEvent): void => {
      const z = zugRef.current
      if (!z) return
      const aktiv = z.aktiv || Math.hypot(e.clientX - z.startX, e.clientY - z.startY) > 8
      const neu = { ...z, x: e.clientX, y: e.clientY, aktiv }
      zugRef.current = neu
      setZug(neu)
      if (aktiv) {
        naheRef.current = naechstes(z.teil, e.clientX, e.clientY)
        setNahe(naheRef.current)
      }
    }
    const los = (): void => {
      const z = zugRef.current
      zugRef.current = null
      setZug(null)
      setNahe(null)
      if (!z) return
      if (z.aktiv) pRef.current.abgelegt(z.teil, naheRef.current)
      else pRef.current.angetippt(z.teil)
    }
    window.addEventListener('pointermove', bewegt)
    window.addEventListener('pointerup', los)
    window.addEventListener('pointercancel', los)
    return () => {
      window.removeEventListener('pointermove', bewegt)
      window.removeEventListener('pointerup', los)
      window.removeEventListener('pointercancel', los)
    }
  }, [zug !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const greifen = (teil: string) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button > 0) return
    e.preventDefault()
    const z = { teil, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, aktiv: false, breite: e.currentTarget.getBoundingClientRect().width }
    zugRef.current = z
    naheRef.current = null
    setZug(z)
  }
  return { ziel, greifen, zug, nahe }
}

const KARTE: React.CSSProperties = {
  border: '2px solid var(--mantine-color-dark-2)',
  borderRadius: 10,
  background: 'var(--mantine-color-body)',
  touchAction: 'none',
  userSelect: 'none',
  cursor: 'grab'
}
const FREI: React.CSSProperties = {
  border: '2px dashed var(--mantine-color-blue-4)',
  borderRadius: 10,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--mantine-color-blue-6)',
  fontWeight: 700,
  cursor: 'pointer',
  minHeight: 72
}

function DominoKarte({
  k,
  gewaehlt,
  ...rest
}: { k: { links: string; rechts: string; buchstabe: string }; gewaehlt?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      style={{
        ...KARTE,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        width: 'min(300px, 86vw)',
        minHeight: 72,
        position: 'relative',
        outline: gewaehlt ? '3px solid var(--mantine-color-yellow-5)' : undefined,
        ...rest.style
      }}
    >
      <div
        style={{
          padding: '8px 10px',
          borderRight: '2px dashed var(--mantine-color-dark-1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          fontSize: 15
        }}
      >
        {k.links}
      </div>
      <div style={{ padding: '8px 14px 8px 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: 13 }}>
        {k.rechts}
      </div>
      {k.buchstabe && (
        <span style={{ position: 'absolute', top: 2, right: 6, fontSize: 11, fontWeight: 700, color: 'var(--mantine-color-blue-7)' }}>{k.buchstabe}</span>
      )}
    </div>
  )
}

function Domino({ legen, lage, setLage }: { legen: Extract<EscapeLegen, { art: 'domino' }>; lage: number[]; setLage: (k: number[]) => void }) {
  const [gewaehlt, setGewaehlt] = useState<number | null>(null)
  const kette = lage
  const vorrat = legen.karten.map((_, i) => i).filter((i) => !kette.includes(i))
  const anlegen = (i: number, wo: 'anfang' | 'ende'): void => {
    const ohne = kette.filter((x) => x !== i)
    setLage(wo === 'anfang' ? [i, ...ohne] : [...ohne, i])
    setGewaehlt(null)
  }
  const herausnehmen = (i: number): void => setLage(kette.filter((x) => x !== i))
  const z = useZiehen({
    abgelegt: (teil, ziel) => {
      const i = Number(teil)
      if (ziel === 'anfang' || ziel === 'ende') anlegen(i, ziel)
      else if (ziel === 'vorrat' || kette.includes(i)) herausnehmen(i)
    },
    angetippt: (teil) => {
      const i = Number(teil)
      if (kette.includes(i)) herausnehmen(i)
      else setGewaehlt((g) => (g === i ? null : i))
    }
  })
  const kante = (wo: 'anfang' | 'ende') => (
    <div
      ref={z.ziel({ id: wo, nimmt: () => true })}
      style={{ ...FREI, width: 76, background: z.nahe === wo ? 'var(--mantine-color-blue-1)' : undefined }}
      onClick={() => gewaehlt !== null && anlegen(gewaehlt, wo)}
      data-escape-kante={wo}
      aria-label={wo === 'anfang' ? 'An den Anfang legen' : 'Ans Ende legen'}
    >
      +
    </div>
  )
  const gezogen = z.zug?.aktiv ? Number(z.zug.teil) : null
  return (
    <Stack gap="md">
      <Text size="sm" fw={700}>
        Eure Kette
      </Text>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'stretch' }} data-escape-kette>
        {kette.length === 0 ? (
          <div style={{ display: 'contents' }}>{kante('ende')}</div>
        ) : (
          <>
            {kante('anfang')}
            {kette.map((i) => (
              <DominoKarte
                key={i}
                k={legen.karten[i]}
                onPointerDown={z.greifen(String(i))}
                style={{ opacity: gezogen === i ? 0.35 : 1 }}
                data-escape-gelegt={i}
              />
            ))}
            {kante('ende')}
          </>
        )}
      </div>
      <Text size="sm" fw={700}>
        Noch nicht gelegt {gewaehlt !== null ? '– jetzt eine freie Kante (+) antippen' : '– antippen oder ziehen'}
      </Text>
      <div
        ref={z.ziel({ id: 'vorrat', nimmt: (t) => kette.includes(Number(t)) })}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          minHeight: 80,
          padding: 6,
          borderRadius: 10,
          background: z.nahe === 'vorrat' ? 'var(--mantine-color-gray-1)' : undefined
        }}
        data-escape-vorrat
      >
        {vorrat.map((i) => (
          <DominoKarte
            key={i}
            k={legen.karten[i]}
            gewaehlt={gewaehlt === i}
            onPointerDown={z.greifen(String(i))}
            style={{ opacity: gezogen === i ? 0.35 : 1 }}
            data-escape-karte={i}
          />
        ))}
        {!vorrat.length && (
          <Text size="sm" c="dimmed">
            Alle Karten liegen.
          </Text>
        )}
      </div>
      {z.zug?.aktiv && (
        <div
          style={{
            position: 'fixed',
            left: z.zug.x - z.zug.breite / 2,
            top: z.zug.y - 36,
            pointerEvents: 'none',
            zIndex: 1000,
            opacity: 0.9,
            transform: 'rotate(-2deg)'
          }}
        >
          <DominoKarte k={legen.karten[Number(z.zug.teil)]} style={{ width: z.zug.breite, boxShadow: '0 8px 24px rgba(0,0,0,.25)' }} />
        </div>
      )}
    </Stack>
  )
}

function Trio({
  legen,
  zu,
  setZu
}: {
  legen: Extract<EscapeLegen, { art: 'trio' }>
  zu: Record<string, { graph?: string; situation?: string }>
  setZu: (z: Record<string, { graph?: string; situation?: string }>) => void
}) {
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  // Teile: „g:<ziffer>" bzw. „s:<marke>"; Ziele: „<term>|graph" bzw. „<term>|situation"
  const belegt = (teil: string): string | null => {
    const [art, w] = teil.split(':')
    const feld = art === 'g' ? 'graph' : 'situation'
    return Object.keys(zu).find((m) => zu[m][feld] === w) ?? null
  }
  const legenAuf = (teil: string, ziel: string): void => {
    const [art, w] = teil.split(':')
    const feld = art === 'g' ? 'graph' : 'situation'
    const [term, zielFeld] = ziel.split('|')
    if (zielFeld !== feld) return
    const neu: typeof zu = {}
    for (const [m, v] of Object.entries(zu)) neu[m] = { ...v, ...(v[feld] === w ? { [feld]: undefined } : {}) }
    neu[term] = { ...(neu[term] ?? {}), [feld]: w }
    setZu(neu)
    setGewaehlt(null)
  }
  const zurueck = (teil: string): void => {
    const [art, w] = teil.split(':')
    const feld = art === 'g' ? 'graph' : 'situation'
    const neu: typeof zu = {}
    for (const [m, v] of Object.entries(zu)) neu[m] = { ...v, ...(v[feld] === w ? { [feld]: undefined } : {}) }
    setZu(neu)
  }
  const z = useZiehen({
    abgelegt: (teil, ziel) => {
      if (ziel && ziel !== 'vorrat') legenAuf(teil, ziel)
      else if (ziel === 'vorrat' || belegt(teil)) zurueck(teil)
    },
    angetippt: (teil) => {
      if (belegt(teil)) zurueck(teil)
      else setGewaehlt((g) => (g === teil ? null : teil))
    }
  })
  const graphBild = (ziffer: string, breite = 170) => {
    const g = legen.graphen.find((x) => x.ziffer === ziffer)
    return g ? <img src={g.bild} alt={`Graph ${ziffer}`} draggable={false} style={{ width: breite, display: 'block', pointerEvents: 'none' }} /> : null
  }
  const situ = (marke: string) => legen.situationen.find((x) => x.marke === marke)
  const teil = (t: string, inhalt: React.ReactNode, extra?: React.CSSProperties) => (
    <div
      key={t}
      onPointerDown={z.greifen(t)}
      style={{
        ...KARTE,
        padding: 6,
        color: 'var(--mantine-color-text)',
        fontWeight: 400,
        textAlign: 'left',
        outline: gewaehlt === t ? '3px solid var(--mantine-color-yellow-5)' : undefined,
        opacity: z.zug?.aktiv && z.zug.teil === t ? 0.35 : 1,
        ...extra
      }}
      data-escape-teil={t}
    >
      {inhalt}
    </div>
  )
  const situKarte = (m: string) => (
    <div style={{ maxWidth: 230, fontSize: 13 }}>
      <b>{m}</b> {situ(m)?.text}
    </div>
  )
  const feld = (term: string, art: 'graph' | 'situation') => {
    const id = `${term}|${art}`
    const w = zu[term]?.[art]
    const passt = gewaehlt?.startsWith(art === 'graph' ? 'g:' : 's:')
    return (
      <div
        ref={z.ziel({ id, nimmt: (t) => t.startsWith(art === 'graph' ? 'g:' : 's:') })}
        onClick={() => !w && gewaehlt && passt && legenAuf(gewaehlt, id)}
        style={{
          ...FREI,
          minWidth: art === 'graph' ? 180 : 240,
          minHeight: art === 'graph' ? 120 : 72,
          borderStyle: w ? 'solid' : 'dashed',
          background: z.nahe === id ? 'var(--mantine-color-blue-1)' : passt && !w ? 'var(--mantine-color-blue-0)' : undefined
        }}
        data-escape-feld={id}
      >
        {w
          ? teil(`${art === 'graph' ? 'g' : 's'}:${w}`, art === 'graph' ? graphBild(w) : situKarte(w), { border: 'none' })
          : art === 'graph'
          ? 'Graph hierher'
          : 'Situation hierher'}
      </div>
    )
  }
  const freieGraphen = legen.graphen.filter((g) => !belegt(`g:${g.ziffer}`))
  const freieSitu = legen.situationen.filter((s) => !belegt(`s:${s.marke}`))
  return (
    <Stack gap="md">
      {legen.terme.map((t) => (
        <Group key={t.marke} gap="sm" align="stretch" wrap="wrap" data-escape-term={t.marke}>
          <div style={{ ...KARTE, cursor: 'default', padding: '10px 14px', display: 'flex', alignItems: 'center', fontWeight: 700, minWidth: 150 }}>
            {t.marke}: {t.term}
          </div>
          {feld(t.marke, 'graph')}
          {feld(t.marke, 'situation')}
        </Group>
      ))}
      <Text size="sm" fw={700}>
        Noch nicht zugeordnet {gewaehlt ? '– jetzt ein passendes Feld antippen' : '– antippen oder ziehen'}
      </Text>
      <div
        ref={z.ziel({ id: 'vorrat', nimmt: (t) => Boolean(belegt(t)) })}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minHeight: 80, padding: 6, borderRadius: 10 }}
        data-escape-vorrat
      >
        {freieGraphen.map((g) => teil(`g:${g.ziffer}`, graphBild(g.ziffer)))}
        {freieSitu.map((s) => teil(`s:${s.marke}`, situKarte(s.marke)))}
      </div>
      {z.zug?.aktiv && (
        <div style={{ position: 'fixed', left: z.zug.x - z.zug.breite / 2, top: z.zug.y - 40, pointerEvents: 'none', zIndex: 1000, opacity: 0.9 }}>
          <div style={{ ...KARTE, padding: 6, width: z.zug.breite, boxShadow: '0 8px 24px rgba(0,0,0,.25)' }}>
            {z.zug.teil.startsWith('g:') ? graphBild(z.zug.teil.slice(2), z.zug.breite - 16) : situKarte(z.zug.teil.slice(2))}
          </div>
        </div>
      )}
    </Stack>
  )
}

export function EscapeLegeflaeche(p: { id: string; nr: number; legen: EscapeLegen; lage?: EscapeLage; nurAnsehen?: boolean }): React.JSX.Element {
  const [offen, setOffen] = useState(false)
  const [lage, setLage] = useState<EscapeLage>(p.lage ?? (p.legen.art === 'domino' ? { kette: [] } : { zu: {} }))
  const erstes = useRef(true)
  useEffect(() => {
    if (erstes.current || p.nurAnsehen) {
      erstes.current = false
      return
    }
    const t = window.setTimeout(() => void senden('/s/api/blatt/escape/legen', { id: p.id, nr: p.nr, lage }).catch(() => undefined), 500)
    return () => window.clearTimeout(t)
  }, [lage, p.id, p.nr, p.nurAnsehen])
  const abgelesen = lageAblesen(p.legen, lage)
  return (
    <>
      <Button variant="light" leftSection={<IconPuzzle size={16} />} onClick={() => setOffen(true)} data-escape-legen>
        {p.legen.art === 'domino' ? 'Karten legen' : 'Zuordnen'}
      </Button>
      <Modal
        opened={offen}
        onClose={() => setOffen(false)}
        fullScreen
        title={p.legen.art === 'domino' ? 'Dominokarten legen' : 'Graph – Term – Situation zuordnen'}
        data-escape-legeflaeche
      >
        <Stack gap="lg" pb="xl">
          {p.legen.art === 'domino' && 'kette' in lage && <Domino legen={p.legen} lage={lage.kette} setLage={(kette) => setLage({ kette })} />}
          {p.legen.art === 'trio' && 'zu' in lage && <Trio legen={p.legen} zu={lage.zu} setZu={(zu) => setLage({ zu })} />}
          <Group gap="xs">
            <Text size="sm">{p.legen.art === 'domino' ? 'Buchstaben in eurer Reihenfolge:' : 'Ziffern der Graphen in der Reihenfolge der Terme:'}</Text>
            <Badge size="lg" variant="light" style={{ letterSpacing: 3 }} data-escape-abgelesen>
              {abgelesen || '–'}
            </Badge>
          </Group>
          <Text size="xs" c="dimmed">
            Ob es stimmt, zeigt nur das Schloss. Eure Lage wird gespeichert.
          </Text>
          <Button w="fit-content" onClick={() => setOffen(false)}>
            Fertig – zum Schloss
          </Button>
        </Stack>
      </Modal>
    </>
  )
}
