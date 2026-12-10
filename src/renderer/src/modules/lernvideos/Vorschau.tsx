/**
 * Vorschau eines Lernvideos in der App (10.12.2026): Folie im Takt der Stimme (wie die Abspielseite /v/<kennung>),
 * eigene Videodateien als <video>. Kontrollfragen erscheinen als Hinweis an der Folie.
 */
import { Badge, Box, Group, Loader, Stack, Text } from '@mantine/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { szeneZurZeit, type Lernvideo, type Szene } from '@shared/lernvideo'

/** Text mit hervorgehobenen Stellen */
function markiert(text: string, hervorheben: string[]): React.ReactNode[] {
  let teile: (string | { h: string })[] = [text]
  for (const h of hervorheben.filter(Boolean)) {
    const neu: (string | { h: string })[] = []
    for (const t of teile) {
      if (typeof t !== 'string') {
        neu.push(t)
        continue
      }
      let rest = t
      let i: number
      while ((i = rest.toLowerCase().indexOf(h.toLowerCase())) >= 0) {
        neu.push(rest.slice(0, i), { h: rest.slice(i, i + h.length) })
        rest = rest.slice(i + h.length)
      }
      neu.push(rest)
    }
    teile = neu
  }
  return teile.map((t, i) => (typeof t === 'string' ? t : <mark key={i} style={{ background: '#ffe08a', borderRadius: 3, padding: '0 2px' }}>{t.h}</mark>))
}

export function Folie({ s, klein }: { s: Szene | undefined; klein?: boolean }): React.JSX.Element {
  const merk = s?.art === 'merksatz'
  return (
    <Box
      data-lernvideo-folie={s?.art ?? ''}
      style={{
        aspectRatio: '16 / 9',
        background: merk ? '#fff6d6' : '#fdfcf7',
        color: '#1d2329',
        borderRadius: 12,
        padding: klein ? '4% 5%' : '5% 6%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        textAlign: s?.art === 'titel' ? 'center' : 'left',
        overflow: 'hidden'
      }}
    >
      {s ? (
        <>
          <div style={{ fontWeight: 700, color: merk ? '#8a5a00' : '#1b4f72', fontSize: klein ? 15 : s.art === 'titel' ? 34 : 26, marginBottom: klein ? 4 : 12 }}>{s.ueberschrift}</div>
          <ul style={{ margin: 0, paddingLeft: s.art === 'titel' ? 0 : '1.2em', listStyle: s.art === 'titel' ? 'none' : undefined, fontSize: klein ? 11 : 19, lineHeight: 1.45 }}>
            {s.punkte.map((p, i) => (
              <li key={i}>{markiert(p, s.hervorheben)}</li>
            ))}
          </ul>
        </>
      ) : (
        <Text c="dimmed">Noch keine Folien.</Text>
      )}
    </Box>
  )
}

export function Vorschau({ v }: { v: Lernvideo }): React.JSX.Element {
  const [ton, setTon] = useState<string | null>(null)
  const [video, setVideo] = useState<string | null>(null)
  const [laedt, setLaedt] = useState(false)
  const [szene, setSzene] = useState(0)
  const audio = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    let weg = false
    let blobUrl: string | null = null
    setTon(null)
    setVideo(null)
    if (v.art === 'erklaerfilm' && v.ton) {
      setLaedt(true)
      void window.api.audio
        .read(v.ton.fileName)
        .then((d) => !weg && setTon(d))
        .finally(() => !weg && setLaedt(false))
    } else if (v.art === 'datei' && v.datei) {
      setLaedt(true)
      void window.api.lernvideos
        .dateiLesen(v.datei.fileName)
        .then((d) => {
          if (weg || !d) return
          blobUrl = URL.createObjectURL(new Blob([d as BlobPart], { type: v.datei!.mime }))
          setVideo(blobUrl)
        })
        .finally(() => !weg && setLaedt(false))
    }
    return () => {
      weg = true
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [v.art, v.ton?.fileName, v.ton?.sekunden, v.datei?.fileName, v.datei?.bytes, v.datei?.mime])

  const fragenAn = useMemo(() => new Set(v.fragenAn ? v.fragen.map((f) => f.nachSzene) : []), [v.fragen, v.fragenAn])
  const d = v.drehbuch ?? []

  if (laedt) return <Loader size="sm" />
  if (v.art === 'datei') return video ? <video src={video} controls style={{ width: '100%', borderRadius: 12 }} data-lernvideo-video /> : <Text c="dimmed">Noch keine Videodatei.</Text>
  if (v.art === 'link') return <Text size="sm">Verweis: {v.link?.url || '–'}</Text>
  return (
    <Stack gap="xs" data-lernvideo-vorschau>
      <Folie s={d[szene]} />
      <Text size="sm" ta="center" mih={40}>
        {d[szene]?.sprechtext}
      </Text>
      {ton ? (
        <audio
          ref={audio}
          src={ton}
          controls
          style={{ width: '100%' }}
          onTimeUpdate={(e) => v.ton && setSzene(szeneZurZeit(v.ton.zeitmarken, e.currentTarget.currentTime))}
        />
      ) : (
        <Text size="xs" c="dimmed">
          Noch nicht vertont – die Folien lassen sich trotzdem durchblättern.
        </Text>
      )}
      <Group gap={4}>
        {d.map((s, i) => (
          <Badge
            key={s.id}
            variant={i === szene ? 'filled' : 'light'}
            color={fragenAn.has(i) ? 'orange' : 'gray'}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setSzene(i)
              if (audio.current && v.ton) audio.current.currentTime = v.ton.zeitmarken[i] ?? 0
            }}
            title={fragenAn.has(i) ? 'Nach dieser Folie kommt eine Kontrollfrage' : s.ueberschrift}
          >
            {i + 1}
            {s.kapitel && (i === 0 || d[i - 1].kapitel !== s.kapitel) ? ` · Kap. ${s.kapitel}` : ''}
          </Badge>
        ))}
      </Group>
    </Stack>
  )
}
