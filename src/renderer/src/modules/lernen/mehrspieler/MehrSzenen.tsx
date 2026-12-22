/**
 * Szenen der Mehrspieler-Spiele auf dem Gerät (Spiele-Grafik, 22.12.2026, Plan vom 18.11.2026): Tauziehen auf der Wiese
 * der Klassenspiele mit den Kontofiguren beider Seiten, Wörterturm auf der Burgbaustelle aus Steinen. Fehlt das Bild,
 * zeichnet Bloecke.tsx die schlichte Fassung.
 */
import { bossBild, figurBild } from '../klassenspiel/bossBilder'
import { Buehne, Teil } from '../klassenspiel/BeamerSzenen'
import type { Block } from '@shared/mehrspieler/kern'

export function SeilSzene({ b }: { b: Extract<Block, { typ: 'seil' }> }): React.JSX.Element | null {
  const bild = bossBild('szene-seil-wiese')
  if (!bild) return null
  // Wert < 0: Links zieht stärker – die Mitte wandert nach links
  const mitte = 50 + (Math.max(-b.ziel, Math.min(b.ziel, b.wert)) / b.ziel) * 22
  const Y = 88
  const seite = (i: 0 | 1): React.JSX.Element[] =>
    (b.figuren?.[i] ?? [])
      .slice(0, 4)
      .map((f, k) => ({ f, k }))
      .reverse()
      .map(({ f, k }) => (
        <Teil
          key={`${i}-${k}`}
          src={figurBild(f, 'ziehen')}
          x={i === 0 ? mitte - 11 - k * 9 : mitte + 11 + k * 9}
          y={Y + (k % 2)}
          h={44 - k * 2}
          spiegeln={i === 1}
        />
      ))
  return (
    <Buehne bild={bild} daten={{ 'data-mehr-szene': 'seil' }}>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '40%',
          bottom: '4%',
          width: 4,
          marginLeft: -2,
          background: 'repeating-linear-gradient(#fff 0 10px, transparent 10px 18px)',
          opacity: 0.9
        }}
      />
      <Teil src={bossBild('req-seil')} x={mitte} y={Y - 16} h={8} stil={{ width: '82%', height: 'auto', aspectRatio: '744 / 95' }} />
      <div
        style={{
          position: 'absolute',
          left: `${mitte}%`,
          top: `${Y - 26}%`,
          width: 14,
          height: '11%',
          marginLeft: -7,
          borderRadius: 4,
          background: '#dc2626',
          border: '2px solid #fff',
          transition: 'left .6s ease-in-out'
        }}
      />
      {seite(0)}
      {seite(1)}
    </Buehne>
  )
}

export function TurmSzene({ b }: { b: Extract<Block, { typ: 'turm' }> }): React.JSX.Element | null {
  const bild = bossBild('szene-sp-turm')
  if (!bild) return null
  const stein = bossBild('req-stein')
  const fertig = b.hoehe >= b.ziel
  // Steine von unten (Plattform bei 86 %) nach oben, höchstens bis 10 %
  const h = Math.min(6.2, 74 / b.ziel)
  const figuren = (b.figuren ?? []).slice(0, 6)
  return (
    <Buehne bild={bild} daten={{ 'data-mehr-szene': 'turm' }}>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: '14%',
          width: '18%',
          height: `${b.ziel * h}%`,
          transform: `translateX(-50%) rotate(${b.wackeln ? (b.wackeln % 2 ? 2.5 : -2.5) : 0}deg)`,
          transformOrigin: '50% 100%',
          transition: 'transform .25s',
          display: 'flex',
          flexDirection: 'column-reverse'
        }}
      >
        {Array.from({ length: b.hoehe }, (_, k) =>
          stein ? (
            <img
              key={k}
              src={stein}
              alt=""
              aria-hidden
              style={{ height: `${100 / b.ziel}%`, width: k % 2 ? '92%' : '100%', alignSelf: 'center', objectFit: 'fill' }}
            />
          ) : (
            <div key={k} style={{ height: `${100 / b.ziel}%`, margin: '1px 0', borderRadius: 3, background: '#9ca3af', border: '1px solid #4b5563' }} />
          )
        )}
      </div>
      {figuren.map((f, k) => (
        <Teil key={k} src={figurBild(f, fertig ? 'jubeln' : 'ruhe')} x={k % 2 ? 66 + (k >> 1) * 9 : 34 - (k >> 1) * 9} y={90} h={30} spiegeln={k % 2 === 1} />
      ))}
    </Buehne>
  )
}

/** Hintergründe je Spiel (Meer bei Schiffe versenken, Studierzimmer beim Fluchtraum) – nur wenn die Bilder da sind */
export function mehrSzenenCss(): string {
  const url = (n: string): string | undefined => {
    const b = bossBild(n)
    return b ? `url("${b}")` : undefined
  }
  const schleier =
    'linear-gradient(color-mix(in srgb, var(--mantine-color-body) 66%, transparent), color-mix(in srgb, var(--mantine-color-body) 66%, transparent))'
  const meer = url('szene-sp-schiffe')
  const flucht = url('szene-sp-fluchtraum')
  return [
    meer &&
      `[data-mehr-spiel="schiffe"] [data-mehr-flotte-feld], [data-mehr-spiel="schiffe"] [data-mehr-kacheln] > .mantine-SimpleGrid-root { background: ${meer} center / cover; padding: 6px; border-radius: 12px; }`,
    // Offene Felder durchscheinend, damit man aufs Meer schaut (Treffer/Wasser behalten ihre Farbe – die steht direkt am Feld)
    meer &&
      `[data-mehr-spiel="schiffe"] [data-mehr-kacheln] .mantine-Card-root { background-color: rgba(255, 255, 255, 0.14); border-color: rgba(255, 255, 255, 0.45); backdrop-filter: none; }`,
    flucht &&
      `[data-mehr-spiel="fluchtraum"][data-mehr-seite="spiel"] { background: ${schleier}, ${flucht} center / cover; border-radius: 18px; padding: 12px; }`
  ]
    .filter(Boolean)
    .join('\n')
}

/** Bild für Treffer und Wasser auf dem Spielfeld (Schiffe versenken) */
export const trefferBild = (status: string | undefined): string | undefined =>
  status === 'treffer' ? bossBild('req-feuer') : status === 'wasser' ? bossBild('req-spritzer') : undefined
