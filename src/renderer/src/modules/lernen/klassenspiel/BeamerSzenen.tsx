/**
 * Bildszenen der Klassenspiele am Beamer (Spiele-Grafik, abgestimmt 18.11.2026, gebaut 22.12.2026): Expedition mit vier
 * Welten (Lager, Fahnen, Gipfel, Sturm bei zu vielen Fehlern), Rennen auf Bahnen, Tauziehen am Seil, Gebiet auf einer
 * Inselkarte. Vorne laufen die eigenen Figuren der Kinder (ohne Namen) in den Bewegungsposen. Fehlt ein Bild, zeigt
 * BeamerBloecke die schlichte Ansicht.
 */
import { Group, Paper, Progress, Text } from '@mantine/core'
import type { CSSProperties, ReactNode } from 'react'
import type { BBlock, SzeneInfo } from '@shared/klassenspiel/kern'
import { bossBild, figurBild, type FigurPose } from './bossBilder'

/** Fahne in der Teamfarbe (Teamfarben aus shared/klassenspiel/teams.ts) */
const FAHNE: Record<string, string> = { red: 'rot', blue: 'blau', teal: 'teal', yellow: 'gelb', grape: 'lila', orange: 'orange' }
export const fahneBild = (farbe: string): string | undefined => bossBild(`fahne-${FAHNE[farbe] ?? 'weiss'}`)

const BEWEGT = 'left .9s ease-in-out, top .9s ease-in-out'

/** Bild mit Fußpunkt bei (x %, y %) – Höhe in % der Szene */
export function Teil({
  src,
  x,
  y,
  h,
  spiegeln,
  stil,
  titel
}: {
  src?: string
  x: number
  y: number
  h: number
  spiegeln?: boolean
  stil?: CSSProperties
  titel?: string
}): React.JSX.Element | null {
  if (!src) return null
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      title={titel}
      style={{
        position: 'absolute',
        left: `${x}%`,
        top: `${y}%`,
        height: `${h}%`,
        width: 'auto',
        transform: `translate(-50%, -100%)${spiegeln ? ' scaleX(-1)' : ''}`,
        transition: BEWEGT,
        pointerEvents: 'none',
        filter: 'drop-shadow(0 4px 6px rgba(0,0,0,.35))',
        ...stil
      }}
    />
  )
}

export function Buehne({
  bild,
  verhaeltnis = '16 / 9',
  children,
  daten
}: {
  bild: string
  verhaeltnis?: string
  children: ReactNode
  daten?: Record<string, string | number>
}): React.JSX.Element {
  return (
    <div
      {...daten}
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: verhaeltnis === '16 / 9' ? 'min(100%, 128vh)' : 'min(100%, 92vh)',
        margin: '0 auto',
        aspectRatio: verhaeltnis,
        borderRadius: 18,
        overflow: 'hidden',
        background: `#1e293b url(${bild}) center / cover no-repeat`
      }}
    >
      {children}
    </div>
  )
}

function Schild({ x, y, children, farbe }: { x: number; y: number; children: ReactNode; farbe?: string }): React.JSX.Element {
  return (
    <div
      style={{
        position: 'absolute',
        left: `${x}%`,
        top: `${y}%`,
        transform: 'translate(-50%, 0)',
        background: 'rgba(15, 23, 42, .78)',
        color: '#fff',
        borderRadius: 10,
        padding: '2px 10px',
        fontWeight: 800,
        fontSize: 'clamp(12px, 1.6vw, 22px)',
        whiteSpace: 'nowrap',
        borderBottom: farbe ? `4px solid var(--mantine-color-${farbe}-filled)` : undefined,
        transition: BEWEGT
      }}
    >
      {children}
    </div>
  )
}

/** Wer jubelt: Koop bei Sieg, Teamspiele das (oder die) vorn liegende(n) Team(s) am Ende */
const jubelPose = (sz: SzeneInfo, vorn: boolean, sonst: FigurPose): FigurPose => (sz.ende && (sz.sieg || vorn) ? 'jubeln' : sonst)

// ---------------------------------------------------------------- Expedition

/** Pfad je Szenenbild: Start unten links, drei Lager bis oben rechts (passt zu allen acht Expeditionsbildern) */
const PFAD = [
  { x: 11, y: 90 },
  { x: 37, y: 72 },
  { x: 61, y: 54 },
  { x: 84, y: 36 }
]
const aufPfad = (t: number): { x: number; y: number } => {
  const k = Math.max(0, Math.min(PFAD.length - 1, t))
  const i = Math.min(PFAD.length - 2, Math.floor(k))
  const f = k - i
  return { x: PFAD[i].x + (PFAD[i + 1].x - PFAD[i].x) * f, y: PFAD[i].y + (PFAD[i + 1].y - PFAD[i].y) * f }
}
const SICHTBAR = 12

export function ExpeditionSzene({ b }: { b: Extract<BBlock, { typ: 'berg' }> }): React.JSX.Element | null {
  const sz = b.szene!
  // Zwei Bilder je Welt: Lager 1–3 unten, 4–6 oben (ab Lager 3 erreicht)
  const teil = b.lager >= 3 && b.von > 3 ? 1 : 0
  const bild = bossBild(`szene-${sz.ort}-${teil + 1}`)
  if (!bild) return null
  const basis = teil * 3
  const pos = Math.min(b.von, b.lager + b.anteil) - basis
  const figuren = sz.figuren[0] ?? []
  const pose = jubelPose(sz, false, pos <= 0 && b.anteil === 0 ? 'ruhe' : 'klettern')
  const vorne = aufPfad(pos)
  return (
    <Paper radius="lg" p="md" withBorder data-beamer-berg={b.lager} data-beamer-szene={`${sz.ort}-${teil + 1}`}>
      <Buehne bild={bild}>
        {[1, 2, 3].map((k) => {
          const nr = basis + k
          if (nr > b.von) return null
          const p = PFAD[k]
          const gipfel = nr === b.von
          return (
            <div key={k}>
              <Teil src={bossBild(`${sz.ort}-${gipfel ? 'gipfel' : 'lager'}`)} x={p.x} y={p.y} h={gipfel ? 24 : 17} />
              {nr <= b.lager && <Teil src={bossBild(`${sz.ort}-fahne`)} x={p.x + 6} y={p.y - 2} h={13} stil={{ filter: 'drop-shadow(0 0 10px #facc15)' }} />}
              <Schild x={p.x} y={p.y + 1}>
                {nr <= b.lager ? '✔ ' : ''}
                {b.namen[nr - 1] ?? ''}
              </Schild>
            </div>
          )
        })}
        {teil === 1 && (
          <Schild x={PFAD[0].x} y={PFAD[0].y - 6}>
            ✔ {b.namen[2] ?? ''}
          </Schild>
        )}
        {figuren
          .slice(0, SICHTBAR)
          .map((f, i) => ({ f, i, p: aufPfad(Math.max(0, pos - i * 0.16)) }))
          .reverse()
          .map(({ f, i, p }) => (
            <Teil
              key={i}
              src={figurBild(f, pose)}
              x={p.x - (i % 2) * 1.5}
              y={p.y - 2 + (i % 3)}
              h={i === 0 ? 20 : 17}
              stil={pose === 'jubeln' ? { animation: `ks-jubel 0.9s ${(i % 4) * 0.15}s ease-in-out infinite` } : undefined}
            />
          ))}
        {figuren.length > SICHTBAR && (
          <Schild x={Math.max(6, aufPfad(Math.max(0, pos - SICHTBAR * 0.16)).x - 4)} y={aufPfad(Math.max(0, pos - SICHTBAR * 0.16)).y - 12}>
            +{figuren.length - SICHTBAR}
          </Schild>
        )}
        {b.hinweis && <Teil src={bossBild(`${sz.ort}-sturm`)} x={vorne.x} y={vorne.y - 18} h={26} stil={{ animation: 'ks-sturm 2.4s ease-in-out infinite' }} />}
        <style>{`@keyframes ks-jubel{0%,100%{margin-top:0}50%{margin-top:-2%}}@keyframes ks-sturm{0%,100%{margin-left:-1%}50%{margin-left:1%}}@media (prefers-reduced-motion: reduce){[data-beamer-szene] img{animation:none!important;transition:none!important}}`}</style>
      </Buehne>
      <Group justify="space-between" mt="xs" wrap="nowrap">
        <Progress value={b.anteil * 100} size={22} radius="xl" color="teal" style={{ flex: 1 }} />
        <Text fw={800} size="xl" w={220} ta="right">
          {b.titel ?? `${b.lager}/${b.von}`}
        </Text>
      </Group>
      {b.hinweis && (
        <Text fw={800} size="xl" c="orange" ta="center" mt="xs" data-beamer-hinweis>
          {b.hinweis}
        </Text>
      )}
    </Paper>
  )
}

// ---------------------------------------------------------------- Rennen (Bahnen) und Tauziehen (Seil)

const vornIndizes = (werte: number[]): Set<number> => {
  const max = Math.max(...werte)
  return new Set(werte.flatMap((w, i) => (w === max ? [i] : [])))
}

export function BahnSzene({ b }: { b: Extract<BBlock, { typ: 'bahnen' }> }): React.JSX.Element | null {
  const sz = b.szene!
  const bild = bossBild(`szene-${sz.ort}`)
  if (!bild || b.seil) return null
  const n = b.teams.length
  const vorn = vornIndizes(b.teams.map((t) => t.wert))
  // Bahnen im unteren Teil des Bildes (Laufbahn/Weg), die hinterste zuerst gezeichnet
  const bahnY = (i: number): number => (n === 1 ? 80 : 50 + (i * 44) / (n - 1))
  const h = Math.max(13, Math.min(22, 60 / n + 6))
  return (
    <Paper radius="lg" p="md" withBorder data-beamer-bahnen data-beamer-szene={sz.ort}>
      <Buehne bild={bild}>
        <Teil src={bossBild('req-ziel')} x={91} y={97} h={58} stil={{ opacity: 0.95 }} />
        {b.teams.map((t, i) => {
          const anteil = Math.max(0, Math.min(1, t.wert / Math.max(1, t.ziel)))
          const x = 10 + anteil * 76
          const y = bahnY(i)
          const figuren = (sz.figuren[i] ?? []).slice(0, 3)
          const pose = jubelPose({ ...sz, sieg: false }, vorn.has(i), 'laufen')
          return (
            <div key={t.name}>
              <Teil src={fahneBild(t.farbe)} x={4} y={y} h={h * 0.9} />
              {anteil > 0.02 && !sz.ende && <Teil src={bossBild('req-staub')} x={x - 7} y={y} h={h * 0.45} stil={{ opacity: 0.8 }} />}
              {figuren
                .map((f, k) => ({ f, k }))
                .reverse()
                .map(({ f, k }) => (
                  <Teil key={k} src={figurBild(f, pose)} x={x - k * 3.2} y={y - k * 1.2} h={h - k * 1.5} />
                ))}
              {figuren.length === 0 && (
                <Text
                  component="span"
                  style={{ position: 'absolute', left: `${x}%`, top: `${y - 8}%`, fontSize: 'clamp(20px, 3vw, 44px)', transition: BEWEGT }}
                >
                  {t.symbol}
                </Text>
              )}
              <Schild x={Math.min(78, x + 15)} y={y - h * 0.55} farbe={t.farbe}>
                {t.symbol} {t.name} · {t.wert}
                {t.ziel ? ` / ${t.ziel}` : ''}
              </Schild>
            </div>
          )
        })}
      </Buehne>
      {b.zielText && (
        <Text ta="center" c="dimmed" mt="sm" size="lg">
          {b.zielText}
        </Text>
      )}
    </Paper>
  )
}

export function SeilSzene({ b }: { b: Extract<BBlock, { typ: 'bahnen' }> }): React.JSX.Element | null {
  const sz = b.szene!
  const bild = bossBild(`szene-${sz.ort}`)
  if (!bild || !b.seil || b.teams.length !== 2) return null
  const [l, r] = b.teams
  const diff = Math.max(-1, Math.min(1, (l.wert - r.wert) / Math.max(1, l.ziel / 2)))
  // Mitte des Seils: zieht Links stärker, wandert sie nach links
  const mitte = 50 - diff * 22
  const Y = 86
  const vorn = vornIndizes([l.wert, r.wert])
  const seite = (i: 0 | 1): React.JSX.Element[] =>
    (sz.figuren[i] ?? [])
      .slice(0, 5)
      .map((f, k) => ({ f, k }))
      .reverse()
      .map(({ f, k }) => (
        <Teil
          key={`${i}-${k}`}
          src={figurBild(f, jubelPose({ ...sz, sieg: false }, vorn.has(i) && l.wert !== r.wert, 'ziehen'))}
          x={i === 0 ? mitte - 9 - k * 7 : mitte + 9 + k * 7}
          y={Y + (k % 2)}
          h={30 - k * 1.5}
          spiegeln={i === 1}
        />
      ))
  return (
    <Paper radius="lg" p="md" withBorder data-beamer-seil={Math.round(diff * 100)} data-beamer-szene={sz.ort}>
      <Group justify="space-between" mb="sm">
        <Text fw={900} size="2rem" c={l.farbe}>
          {l.symbol} {l.name} · {l.wert}
        </Text>
        <Text fw={900} size="2rem" c={r.farbe}>
          {r.wert} · {r.name} {r.symbol}
        </Text>
      </Group>
      <Buehne bild={bild}>
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '45%',
            bottom: '4%',
            width: 6,
            marginLeft: -3,
            background: 'repeating-linear-gradient(#fff 0 14px, transparent 14px 26px)',
            opacity: 0.9
          }}
        />
        <Teil src={fahneBild(l.farbe)} x={6} y={70} h={22} />
        <Teil src={fahneBild(r.farbe)} x={94} y={70} h={22} spiegeln />
        <Teil src={bossBild('req-seil')} x={mitte} y={Y - 12} h={6} stil={{ width: '78%', height: 'auto', aspectRatio: '744 / 95' }} />
        <div
          style={{
            position: 'absolute',
            left: `${mitte}%`,
            top: `${Y - 19}%`,
            width: 18,
            height: '8%',
            marginLeft: -9,
            borderRadius: 4,
            background: '#dc2626',
            border: '3px solid #fff',
            transition: BEWEGT
          }}
        />
        {seite(0)}
        {seite(1)}
      </Buehne>
      {b.zielText && (
        <Text ta="center" c="dimmed" mt="sm" size="lg">
          {b.zielText}
        </Text>
      )}
    </Paper>
  )
}

// ---------------------------------------------------------------- Gebiet

export function KartenSzene({ b }: { b: Extract<BBlock, { typ: 'karte' }> }): React.JSX.Element | null {
  const sz = b.szene!
  const bild = bossBild(`szene-${sz.ort}`)
  if (!bild) return null
  const vorn = vornIndizes(b.teams.map((t) => t.wert))
  return (
    <div data-beamer-karte={b.felder.filter((f) => f.team !== null).length} data-beamer-szene={sz.ort}>
      <Buehne bild={bild} verhaeltnis="1448 / 1086">
        <div
          style={{
            position: 'absolute',
            inset: '5%',
            display: 'grid',
            gridTemplateColumns: `repeat(${b.spalten}, 1fr)`,
            gridTemplateRows: `repeat(${Math.ceil(b.felder.length / Math.max(1, b.spalten))}, 1fr)`,
            gap: '1.2%'
          }}
        >
          {b.felder.map((f, i) => {
            const t = f.team !== null ? b.teams[f.team] : null
            return (
              <div
                key={i}
                style={{
                  position: 'relative',
                  minHeight: 0,
                  overflow: 'hidden',
                  borderRadius: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 'clamp(14px, 2.4vw, 30px)',
                  fontWeight: 900,
                  color: '#fff',
                  textShadow: '0 2px 4px rgba(0,0,0,.8)',
                  background: t ? `color-mix(in srgb, var(--mantine-color-${t.farbe}-filled) 58%, transparent)` : 'rgba(255,255,255,.12)',
                  border: `3px solid ${t ? `var(--mantine-color-${t.farbe}-filled)` : 'rgba(255,255,255,.55)'}`,
                  boxShadow: f.neu ? '0 0 0 5px #facc15, 0 0 24px #facc15' : undefined,
                  transition: 'background .4s, box-shadow .4s'
                }}
              >
                {t && fahneBild(t.farbe) ? (
                  <img
                    src={fahneBild(t.farbe)}
                    alt=""
                    aria-hidden
                    style={{ position: 'absolute', inset: '12%', width: '76%', height: '76%', objectFit: 'contain' }}
                  />
                ) : t ? (
                  t.symbol
                ) : (
                  '★'.repeat(f.sterne)
                )}
              </div>
            )
          })}
        </div>
      </Buehne>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, b.teams.length)}, 1fr)`, gap: 12, marginTop: 12 }}>
        {b.teams.map((t, i) => (
          <Paper key={t.name} radius="lg" p="sm" withBorder ta="center" style={{ borderTop: `6px solid var(--mantine-color-${t.farbe}-filled)` }}>
            <Group gap={2} justify="center" wrap="nowrap" h={70} align="flex-end">
              {(sz.figuren[i] ?? []).slice(0, 4).map((f, k) => (
                <img
                  key={k}
                  src={figurBild(f, jubelPose({ ...sz, sieg: false }, vorn.has(i), 'ruhe'))}
                  alt=""
                  aria-hidden
                  style={{ height: 66, width: 'auto' }}
                />
              ))}
            </Group>
            <Text fw={900} size="xl" c={t.farbe}>
              {t.symbol} {t.name}
            </Text>
            <Text fw={800} size="1.6rem">
              {t.text ?? `${t.wert} ★`}
            </Text>
          </Paper>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Leichte Aufwertung: Turnier, Wette, Rekord, Podest

/** Hintergrundbild für schlichte Bausteine (Turnierhalle, Wett-Bühne) – Inhalt bleibt lesbar auf heller Karte */
export function SzenenRahmen({ ort, children }: { ort: string; children: ReactNode }): React.JSX.Element {
  const bild = bossBild(`szene-${ort}`)
  if (!bild) return <>{children}</>
  return (
    <div data-beamer-szene={ort} style={{ borderRadius: 18, padding: 'clamp(12px, 3vw, 40px)', background: `#1e293b url(${bild}) center / cover no-repeat` }}>
      <div style={{ opacity: 0.96 }}>{children}</div>
    </div>
  )
}

/** Kleine Figurenreihe (Wette, Rekord): die Klasse schaut zu */
export function FigurenReihe({ figuren, pose, max = 14 }: { figuren: string[]; pose: FigurPose; max?: number }): React.JSX.Element | null {
  if (!figuren.length) return null
  return (
    <Group gap={0} justify="center" wrap="nowrap" align="flex-end" style={{ overflow: 'hidden' }} data-beamer-figurenreihe={figuren.length}>
      {figuren.slice(0, max).map((f, i) => (
        <img key={i} src={figurBild(f, pose)} alt="" aria-hidden style={{ height: 'min(12vh, 110px)', width: 'auto', marginLeft: i ? -14 : 0 }} />
      ))}
      {figuren.length > max && (
        <Text fw={900} size="xl" ml="xs">
          +{figuren.length - max}
        </Text>
      )}
    </Group>
  )
}

/** Gibt es das Szenenbild (sonst schlichte Ansicht)? */
export const hatSzene = (sz: SzeneInfo | undefined): boolean => Boolean(sz && (bossBild(`szene-${sz.ort}`) || bossBild(`szene-${sz.ort}-1`)))

export const reqBild = (name: string): string | undefined => bossBild(`req-${name}`)
