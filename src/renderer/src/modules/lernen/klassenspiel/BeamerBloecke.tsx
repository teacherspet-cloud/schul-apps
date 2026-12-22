/**
 * Bausteine des Beamers (Klassenspiele, 02.11.2026): groß, kontrastreich, aus der letzten Reihe lesbar. Der Server
 * beschreibt die Sicht (shared/klassenspiel/kern.ts `BBlock`) – nie Fragen, Lösungen oder Einzelergebnisse; Namen nur in
 * Teamlisten und am Ende im Podest (Top 3, abgestimmt).
 */
import { Badge, Group, Paper, Progress, SimpleGrid, Stack, Text } from '@mantine/core'
import type { BBlock } from '@shared/klassenspiel/kern'
import { kt, zahl2 } from '@shared/klassenspiel/texte'
import { BossArena } from './BossArena'
import { BahnSzene, ExpeditionSzene, FigurenReihe, KartenSzene, reqBild, SeilSzene, SzenenRahmen, hatSzene } from './BeamerSzenen'

const TON: Record<string, string> = { gut: 'teal', info: 'blue', warn: 'orange' }

/** Berg mit Lagern: Pfad von unten links nach oben rechts, Fahne an der erreichten Stelle */
function Berg({ b }: { b: Extract<BBlock, { typ: 'berg' }> }): React.JSX.Element {
  const W = 900
  const H = 380
  const punkte = Array.from({ length: b.von + 1 }, (_, i) => ({ x: 70 + (i * (W - 140)) / b.von, y: H - 40 - (i * (H - 110)) / b.von + (i % 2 ? 18 : -6) }))
  const pos = Math.min(b.von, b.lager + b.anteil)
  const i0 = Math.floor(pos)
  const t = pos - i0
  const a = punkte[Math.min(i0, b.von)]
  const c = punkte[Math.min(i0 + 1, b.von)]
  const kl = { x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t }
  return (
    <Paper radius="lg" p="md" withBorder data-beamer-berg={b.lager}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: '46vh', display: 'block' }} role="img" aria-label={`Lager ${b.lager} von ${b.von}`}>
        <defs>
          <linearGradient id="kb-himmel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dbeafe" />
            <stop offset="1" stopColor="#f0f9ff" />
          </linearGradient>
        </defs>
        <rect width={W} height={H} rx="18" fill="url(#kb-himmel)" />
        <path d={`M0 ${H} L${W * 0.35} ${H * 0.45} L${W * 0.55} ${H * 0.62} L${W * 0.86} ${H * 0.08} L${W} ${H * 0.3} L${W} ${H} Z`} fill="#94a3b8" />
        <path d={`M${W * 0.8} ${H * 0.2} L${W * 0.86} ${H * 0.08} L${W * 0.92} ${H * 0.2} Z`} fill="#fff" />
        <polyline points={punkte.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#475569" strokeWidth="5" strokeDasharray="10 9" strokeLinecap="round" />
        {punkte.slice(1).map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="17" fill={i < b.lager ? '#16a34a' : '#fff'} stroke="#334155" strokeWidth="3" />
            <text x={p.x} y={p.y + 46} textAnchor="middle" fontSize="20" fontWeight="700" fill="#1e293b">
              {b.namen[i] ?? ''}
            </text>
          </g>
        ))}
        <text x={kl.x} y={kl.y - 14} textAnchor="middle" fontSize="54" style={{ transition: 'all .6s' }}>
          🧗
        </text>
      </svg>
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

function Bahnen({ b }: { b: Extract<BBlock, { typ: 'bahnen' }> }): React.JSX.Element {
  if (b.seil && b.teams.length === 2) {
    const [l, r] = b.teams
    const diff = Math.max(-1, Math.min(1, (l.wert - r.wert) / Math.max(1, l.ziel / 2)))
    const pos = 50 - diff * 40
    return (
      <Paper radius="lg" p="lg" withBorder data-beamer-seil={Math.round(diff * 100)}>
        <Group justify="space-between" mb="md">
          <Text fw={900} size="2rem" c={l.farbe}>
            {l.symbol} {l.name} · {l.wert}
          </Text>
          <Text fw={900} size="2rem" c={r.farbe}>
            {r.wert} · {r.name} {r.symbol}
          </Text>
        </Group>
        <div style={{ position: 'relative', height: 64 }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 26, height: 12, borderRadius: 6, background: '#a16207' }} />
          <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 4, background: '#334155' }} />
          <div style={{ position: 'absolute', left: `calc(${pos}% - 22px)`, top: 8, width: 44, height: 48, borderRadius: 10, background: '#dc2626', transition: 'left .5s', border: '3px solid #fff' }} />
        </div>
        {b.zielText && (
          <Text ta="center" c="dimmed" mt="sm" size="lg">
            {b.zielText}
          </Text>
        )}
      </Paper>
    )
  }
  return (
    <Stack gap="md" data-beamer-bahnen>
      {b.teams.map((t) => (
        <Paper key={t.name} radius="lg" p="md" withBorder>
          <Group justify="space-between" wrap="nowrap" mb={6}>
            <Text fw={900} size="1.8rem" c={t.farbe}>
              {t.symbol} {t.name}
            </Text>
            <Text fw={800} size="1.6rem">
              {t.wert} / {t.ziel}
            </Text>
          </Group>
          <div style={{ position: 'relative', height: 30, borderRadius: 15, background: 'var(--mantine-color-gray-2)' }}>
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, (t.wert / t.ziel) * 100)}%`, borderRadius: 15, background: `var(--mantine-color-${t.farbe}-filled)`, transition: 'width .5s' }} />
            <span style={{ position: 'absolute', left: `calc(${Math.min(100, (t.wert / t.ziel) * 100)}% - 18px)`, top: -6, fontSize: 32, transition: 'left .5s' }}>{t.symbol}</span>
          </div>
        </Paper>
      ))}
    </Stack>
  )
}

/** Gebietseroberung: Karte mit Sternfeldern in Teamfarben, frisch Erobertes leuchtet kurz */
function Karte({ b }: { b: Extract<BBlock, { typ: 'karte' }> }): React.JSX.Element {
  return (
    <Stack gap="md" data-beamer-karte={b.felder.filter((f) => f.team !== null).length}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${b.spalten}, 1fr)`, gap: 6, maxWidth: 'min(100%, 120vh)', margin: '0 auto', width: '100%' }}>
        {b.felder.map((f, i) => {
          const t = f.team !== null ? b.teams[f.team] : null
          return (
            <div
              key={i}
              style={{
                aspectRatio: '1.35',
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 'min(3.2vh, 26px)',
                fontWeight: 900,
                background: t ? `var(--mantine-color-${t.farbe}-filled)` : 'var(--mantine-color-default)',
                color: t ? '#fff' : 'var(--mantine-color-dimmed)',
                border: '2px solid var(--mantine-color-default-border)',
                boxShadow: f.neu ? '0 0 0 4px #facc15' : undefined,
                transition: 'background .4s'
              }}
            >
              {t ? t.symbol : '★'.repeat(f.sterne)}
            </div>
          )
        })}
      </div>
      <SimpleGrid cols={Math.max(1, b.teams.length)} spacing="md">
        {b.teams.map((t) => (
          <Paper key={t.name} radius="lg" p="sm" withBorder ta="center" style={{ borderTop: `6px solid var(--mantine-color-${t.farbe}-filled)` }}>
            <Text fw={900} size="xl" c={t.farbe}>
              {t.symbol} {t.name}
            </Text>
            <Text fw={800} size="1.6rem">
              {t.text ?? `${t.wert} ★`}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
    </Stack>
  )
}

/** Klasse gegen den Rekord: zwei Balken (jetzt / Rekord) */
function Rekord({ b, sprache }: { b: Extract<BBlock, { typ: 'rekord' }>; sprache: string }): React.JSX.Element {
  const max = Math.max(1, b.jetzt, b.bisher ?? 0) * 1.1
  const zahl = (w: number): string => zahl2(sprache, w / 100)
  const tx = b.texte
  return (
    <Paper radius="lg" p="lg" withBorder data-beamer-rekord={b.jetzt}>
      {b.szene && reqBild('pokal') && (
        <img src={reqBild('pokal')} alt="" aria-hidden style={{ float: 'right', height: 'min(14vh, 130px)', width: 'auto', marginLeft: 16, filter: b.bisher !== null && b.jetzt > b.bisher ? 'drop-shadow(0 0 18px #facc15)' : 'grayscale(.35)' }} />
      )}
      <Stack gap="lg">
        <div>
          <Group justify="space-between">
            <Text fw={900} size="2rem">
              🏁 {tx?.jetzt ?? kt(sprache, 'rkJetzt')}
            </Text>
            <Text fw={900} size="2.6rem" c={b.bisher !== null && b.jetzt > b.bisher ? 'teal' : undefined}>
              {zahl(b.jetzt)}
            </Text>
          </Group>
          <Progress value={(b.jetzt / max) * 100} size={34} radius="xl" color="teal" />
        </div>
        <div>
          <Group justify="space-between">
            <Text fw={800} size="1.6rem" c="dimmed">
              🏆 {tx?.bisher ?? kt(sprache, 'rkBisher')}
            </Text>
            <Text fw={800} size="2rem" c="dimmed">
              {b.bisher === null ? tx?.keiner ?? kt(sprache, 'rkKeiner') : zahl(b.bisher)}
            </Text>
          </Group>
          <Progress value={b.bisher === null ? 0 : (b.bisher / max) * 100} size={34} radius="xl" color="yellow" />
        </div>
        <Text ta="center" size="lg" c="dimmed">
          {tx?.formel ?? kt(sprache, 'rkFormel')} · ✔ {b.richtig}
          {b.quote !== null ? ` · ${tx?.sorgfalt ?? ''}` : ''}
        </Text>
      </Stack>
    </Paper>
  )
}

/** Wett-Quiz: Treffsicherheit der Klasse je Einsatz */
function Treffsicherheit({ b }: { b: Extract<BBlock, { typ: 'treffsicherheit' }> }): React.JSX.Element {
  return (
    <Paper radius="lg" p="lg" withBorder data-beamer-treffsicherheit>
      <Text fw={900} size="1.8rem" mb="md">
        {b.titel}
      </Text>
      <Stack gap="md">
        {b.stufen.map((x) => {
          const q = x.anzahl ? x.richtig / x.anzahl : 0
          return (
            <div key={x.einsatz}>
              <Group justify="space-between">
                <Text fw={800} size="xl">
                  {x.name ?? x.einsatz}
                </Text>
                <Text fw={800} size="xl">
                  {x.text ?? (x.anzahl ? `${Math.round(q * 100)} %` : '–')}
                </Text>
              </Group>
              <Progress value={q * 100} size={28} radius="xl" color={['gray', 'blue', 'grape'][x.einsatz - 1]} />
            </div>
          )
        })}
      </Stack>
      {b.erklaerung && (
        <Text c="dimmed" mt="md" size="lg">
          {b.erklaerung}
        </Text>
      )}
    </Paper>
  )
}

/** Turnier: Runde und Fortschritt der Tische (ohne Namen) */
function Tische({ b }: { b: Extract<BBlock, { typ: 'tische' }> }): React.JSX.Element {
  return (
    <Paper radius="lg" p="md" withBorder data-beamer-tische={b.runde}>
      <Text fw={900} size="1.6rem" mb="sm">
        {b.titel ?? `${b.runde}/${b.von}`}
      </Text>
      <Group gap="sm">
        {b.tische.map((t) => (
          <Badge key={t.name} size="xl" variant={t.fertig === t.gesamt ? 'filled' : 'light'} color={t.fertig === t.gesamt ? 'teal' : 'blue'} tt="none" h="auto" py={8}>
            {t.text ?? `${t.name} · ${t.fertig}/${t.gesamt}`}
          </Badge>
        ))}
      </Group>
    </Paper>
  )
}

export function TeamKarten({ teams, gross = true }: { teams: { name: string; farbe: string; symbol: string; mitglieder: string[] }[]; gross?: boolean }): React.JSX.Element {
  return (
    <SimpleGrid cols={{ base: 1, sm: Math.min(3, teams.length) }} spacing="md" data-beamer-teams={teams.length}>
      {teams.map((t) => (
        <Paper key={t.name} radius="lg" p="md" withBorder style={{ borderTop: `8px solid var(--mantine-color-${t.farbe}-filled)` }}>
          <Text fw={900} size={gross ? '1.8rem' : 'lg'} c={t.farbe}>
            {t.symbol} {t.name}
          </Text>
          <Text size={gross ? 'lg' : 'sm'} mt={4}>
            {t.mitglieder.join(', ')}
          </Text>
        </Paper>
      ))}
    </SimpleGrid>
  )
}

export function Podest({ plaetze, titel }: { plaetze: { name: string; wert: string }[]; titel: string }): React.JSX.Element | null {
  if (!plaetze.length) return null
  // Reihenfolge 2 – 1 – 3 wie auf dem Siegertreppchen
  const ordnung = [1, 0, 2].filter((i) => plaetze[i])
  const hoehe = [150, 110, 80]
  return (
    <Stack gap={4} align="center" data-beamer-podest={plaetze.length} style={{ position: 'relative', isolation: 'isolate' }}>
      {reqBild('konfetti') && (
        <img src={reqBild('konfetti')} alt="" aria-hidden style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 'min(100%, 640px)', opacity: 0.3, zIndex: -1, pointerEvents: 'none' }} />
      )}
      {reqBild('pokal') && <img src={reqBild('pokal')} alt="" aria-hidden style={{ height: 'min(12vh, 110px)', width: 'auto' }} />}
      <Text fw={800} size="lg" c="dimmed">
        {titel}
      </Text>
      <Group align="flex-end" gap="sm">
        {ordnung.map((i) => (
          <Stack key={i} gap={4} align="center" w={180}>
            <Text fw={800} size="xl" ta="center">
              {plaetze[i].name}
            </Text>
            <Paper w="100%" h={hoehe[i]} radius="md" bg={['yellow.4', 'gray.4', 'orange.3'][i]} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Text fw={900} size="2.4rem" c="dark">
                {i + 1}
              </Text>
            </Paper>
            <Text size="sm" c="dimmed">
              {plaetze[i].wert}
            </Text>
          </Stack>
        ))}
      </Group>
    </Stack>
  )
}

export function BeamerBloecke({ bloecke, sprache = 'de' }: { bloecke: BBlock[]; sprache?: string }): React.JSX.Element {
  return (
    <Stack gap="md" data-beamer-bloecke>
      {bloecke.map((b, i) => {
        switch (b.typ) {
          case 'kopf':
            return (
              <Text key={i} fw={900} size="2rem">
                {b.titel}
              </Text>
            )
          case 'berg':
            return hatSzene(b.szene) ? <ExpeditionSzene key={i} b={b} /> : <Berg key={i} b={b} />
          case 'boss':
            return <BossArena key={i} b={b} />
          case 'bahnen':
            return hatSzene(b.szene) ? b.seil && b.teams.length === 2 ? <SeilSzene key={i} b={b} /> : <BahnSzene key={i} b={b} /> : <Bahnen key={i} b={b} />
          case 'teams':
            return <TeamKarten key={i} teams={b.teams} />
          case 'ticker':
            return (
              <Stack key={i} gap={6} data-beamer-ticker>
                {b.eintraege.map((e, k) => (
                  <Badge key={k} size="xl" radius="md" variant={k === b.eintraege.length - 1 ? 'filled' : 'light'} color={TON[e.ton]} tt="none" h="auto" py={8} style={{ whiteSpace: 'normal' }}>
                    {e.text}
                  </Badge>
                ))}
              </Stack>
            )
          case 'zahlen':
            return (
              <SimpleGrid key={i} cols={b.eintraege.length} spacing="md">
                {b.eintraege.map((e) => (
                  <Paper key={e.titel} radius="lg" p="sm" withBorder ta="center">
                    <Text size="sm" c="dimmed" fw={700}>
                      {e.titel}
                    </Text>
                    <Text fw={900} size="2.2rem">
                      {e.wert}
                    </Text>
                  </Paper>
                ))}
              </SimpleGrid>
            )
          case 'podest':
            return <Podest key={i} titel={b.titel} plaetze={b.plaetze} />
          case 'karte':
            return hatSzene(b.szene) ? <KartenSzene key={i} b={b} /> : <Karte key={i} b={b} />
          case 'rekord':
            return (
              <Stack key={i} gap="xs">
                <Rekord b={b} sprache={sprache} />
                {b.szene && <FigurenReihe figuren={b.szene.figuren[0] ?? []} pose={b.bisher !== null && b.jetzt > b.bisher ? 'jubeln' : 'laufen'} />}
              </Stack>
            )
          case 'treffsicherheit':
            return b.szene ? (
              <SzenenRahmen key={i} ort={b.szene.ort}>
                <Stack gap="xs">
                  <FigurenReihe figuren={b.szene.figuren[0] ?? []} pose={b.szene.ende ? 'jubeln' : 'ruhe'} />
                  <Treffsicherheit b={b} />
                </Stack>
              </SzenenRahmen>
            ) : (
              <Treffsicherheit key={i} b={b} />
            )
          case 'tische':
            return b.szene ? (
              <SzenenRahmen key={i} ort={b.szene.ort}>
                <Tische b={b} />
              </SzenenRahmen>
            ) : (
              <Tische key={i} b={b} />
            )
          case 'text':
            return (
              <Text key={i} fw={b.gross ? 900 : 600} size={b.gross ? '2rem' : 'lg'} c={b.ton ? TON[b.ton] : undefined} ta="center">
                {b.text}
              </Text>
            )
        }
        return null
      })}
    </Stack>
  )
}
