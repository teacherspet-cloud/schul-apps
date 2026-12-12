/**
 * Vorschau eines Lernvideos in der App (10.12.2026): Folie im Takt der Stimme (wie die Abspielseite /v/<kennung>),
 * eigene Videodateien als <video>. Kontrollfragen erscheinen als Hinweis an der Folie.
 */
import { Badge, Box, Button, Group, Loader, Stack, Text } from '@mantine/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { sprecherBereit, szeneZurZeit, teileVon, youtubeKennung, type Lernvideo, type Szene } from '@shared/lernvideo'
import { medienAdresse } from './hochladen'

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
  return teile.map((t, i) =>
    typeof t === 'string' ? (
      t
    ) : (
      <mark key={i} style={{ background: '#ffe08a', borderRadius: 3, padding: '0 2px' }}>
        {t.h}
      </mark>
    )
  )
}

export function Folie({
  s,
  klein,
  clipUrl,
  platzRechts
}: {
  s: Szene | undefined
  klein?: boolean
  clipUrl?: string | null
  platzRechts?: boolean
}): React.JSX.Element {
  const merk = s?.art === 'merksatz'
  return (
    <Box
      data-lernvideo-folie={s?.art ?? ''}
      style={{
        aspectRatio: '16 / 9',
        background: merk ? '#fff6d6' : '#fdfcf7',
        color: '#1d2329',
        borderRadius: 12,
        padding: klein ? '4% 5%' : platzRechts && !clipUrl ? '5% 28% 5% 6%' : '5% 6%',
        display: 'flex',
        flexDirection: clipUrl ? 'row' : 'column',
        alignItems: clipUrl ? 'flex-start' : undefined,
        gap: clipUrl ? '4%' : undefined,
        justifyContent: 'center',
        textAlign: s?.art === 'titel' ? 'center' : 'left',
        overflow: 'hidden'
      }}
    >
      {s ? (
        <div style={{ flex: 1, alignSelf: 'center' }}>
          <div
            style={{ fontWeight: 700, color: merk ? '#8a5a00' : '#1b4f72', fontSize: klein ? 15 : s.art === 'titel' ? 34 : 26, marginBottom: klein ? 4 : 12 }}
          >
            {s.ueberschrift}
          </div>
          <ul
            style={{
              margin: 0,
              paddingLeft: s.art === 'titel' ? 0 : '1.2em',
              listStyle: s.art === 'titel' ? 'none' : undefined,
              fontSize: klein ? 11 : 19,
              lineHeight: 1.45
            }}
          >
            {s.punkte.map((p, i) => (
              <li key={i}>{markiert(p, s.hervorheben)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <Text c="dimmed">Noch keine Folien.</Text>
      )}
      {s && clipUrl && (
        <video
          src={clipUrl}
          muted
          loop
          autoPlay
          playsInline
          data-lernvideo-clip
          style={{ width: '46%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 10, flex: 'none' }}
        />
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
  const sprecherEl = useRef<HTMLVideoElement>(null)
  const [sprecher, setSprecher] = useState<string | null>(null)
  const [clips, setClips] = useState<Record<string, string>>({})
  const mitSprecher = v.art === 'erklaerfilm' && sprecherBereit(v)
  // Mehrere Videodateien (12.12.2026): ein Teil nach dem anderen, Wechsel über die Knöpfe oder am Ende von selbst
  const teile = teileVon(v)
  const [teilNr, setTeilNr] = useState(0)
  const weiter = useRef(false)
  const teil = teile[Math.min(teilNr, Math.max(0, teile.length - 1))]

  // Sprecher-Avatar und Clips (Etappe 3) als Blob laden
  useEffect(() => {
    let weg = false
    const urls: string[] = []
    const laden = async (fileName: string): Promise<string | null> => {
      // Am Server direkt abspielen (Bereichsanfragen, hochladen.ts)
      const direkt = medienAdresse(fileName)
      if (direkt) return `${direkt}?v=${encodeURIComponent(String(v.sprecher?.bytes ?? ''))}${encodeURIComponent((v.drehbuch ?? []).find((s) => s.clip?.fileName === fileName)?.clip?.erstellt ?? '')}`
      const d = await window.api.lernvideos.dateiLesen(fileName).catch(() => null)
      if (!d || weg) return null
      const u = URL.createObjectURL(new Blob([d as BlobPart], { type: 'video/mp4' }))
      urls.push(u)
      return u
    }
    setSprecher(null)
    setClips({})
    if (mitSprecher && v.sprecher?.fileName) void laden(v.sprecher.fileName).then((u) => !weg && setSprecher(u))
    for (const s of v.drehbuch ?? []) if (s.clip) void laden(s.clip.fileName).then((u) => u && !weg && setClips((alt) => ({ ...alt, [s.id]: u })))
    return () => {
      weg = true
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [mitSprecher, v.sprecher?.fileName, v.sprecher?.bytes, (v.drehbuch ?? []).map((s) => s.clip?.fileName + String(s.clip?.erstellt)).join('|')])

  // Avatar folgt dem Ton (stumm; derselbe Ablauf wie die Abspielseite)
  const gleich = (): void => {
    const a = audio.current
    const s = sprecherEl.current
    if (a && s && Math.abs(s.currentTime - a.currentTime) > 0.4) s.currentTime = a.currentTime
  }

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
    } else if (v.art === 'datei' && teil && medienAdresse(teil.fileName)) {
      // Am Server direkt abspielen – auch große Dateien (bis 500 MB) ohne sie ganz zu laden
      setVideo(`${medienAdresse(teil.fileName)}?v=${teil.bytes}`)
    } else if (v.art === 'datei' && teil) {
      setLaedt(true)
      void window.api.lernvideos
        .dateiLesen(teil.fileName)
        .then((d) => {
          if (weg || !d) return
          blobUrl = URL.createObjectURL(new Blob([d as BlobPart], { type: teil.mime }))
          setVideo(blobUrl)
        })
        .finally(() => !weg && setLaedt(false))
    }
    return () => {
      weg = true
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [v.art, v.ton?.fileName, v.ton?.sekunden, teil?.fileName, teil?.bytes, teil?.mime])

  const fragenAn = useMemo(() => new Set(v.fragenAn ? v.fragen.map((f) => f.nachSzene) : []), [v.fragen, v.fragenAn])
  const d = v.drehbuch ?? []

  if (laedt && v.art !== 'datei') return <Loader size="sm" />
  if (v.art === 'datei')
    return (
      <Stack gap="xs">
        {teile.length > 1 && (
          <Group gap={6} data-lernvideo-vorschau-teile>
            {teile.map((t, i) => (
              <Button key={t.id} size="compact-sm" radius="xl" variant={i === teilNr ? 'filled' : 'light'} onClick={() => setTeilNr(i)}>
                {i + 1}. {t.titel.trim() || `Teil ${i + 1}`}
              </Button>
            ))}
          </Group>
        )}
        {laedt ? (
          <Loader size="sm" />
        ) : video ? (
          <video
            src={video}
            controls
            autoPlay={weiter.current}
            style={{ width: '100%', borderRadius: 12 }}
            data-lernvideo-video
            onPlay={() => (weiter.current = false)}
            onEnded={() => {
              if (teilNr < teile.length - 1) {
                weiter.current = true
                setTeilNr(teilNr + 1)
              }
            }}
          />
        ) : (
          <Text c="dimmed">Noch keine Videodatei.</Text>
        )}
      </Stack>
    )
  if (v.art === 'link')
    return (
      <Stack gap={4}>
        <Text size="sm" style={{ wordBreak: 'break-all' }}>
          {youtubeKennung(v.link?.url) ? 'YouTube' : 'Verweis'}: {v.link?.url || '–'}
        </Text>
        <Text size="xs" c="dimmed">
          So sehen es die Lernenden: rechts „Adresse und QR-Code erzeugen“, dann „Öffnen“ – vor der Freigabe nur für dich.
        </Text>
      </Stack>
    )
  return (
    <Stack gap="xs" data-lernvideo-vorschau>
      <Box pos="relative">
        <Folie s={d[szene]} clipUrl={d[szene] ? clips[d[szene].id] : null} platzRechts={Boolean(sprecher)} />
        {sprecher && (
          <video
            ref={sprecherEl}
            src={sprecher}
            muted
            playsInline
            data-lernvideo-sprecher-video
            style={{
              position: 'absolute',
              right: '2%',
              bottom: '3%',
              width: '22%',
              aspectRatio: '1',
              objectFit: 'cover',
              borderRadius: 12,
              boxShadow: '0 4px 16px rgba(0,0,0,.3)'
            }}
          />
        )}
      </Box>
      <Text size="sm" ta="center" mih={40}>
        {d[szene]?.sprechtext}
      </Text>
      {ton ? (
        <audio
          ref={audio}
          src={ton}
          controls
          style={{ width: '100%' }}
          onTimeUpdate={(e) => {
            if (v.ton) setSzene(szeneZurZeit(v.ton.zeitmarken, e.currentTarget.currentTime))
            if (!e.currentTarget.paused) gleich()
          }}
          onPlay={() => {
            gleich()
            void sprecherEl.current?.play().catch(() => undefined)
          }}
          onPause={() => sprecherEl.current?.pause()}
          onSeeked={gleich}
          onRateChange={(e) => sprecherEl.current && (sprecherEl.current.playbackRate = e.currentTarget.playbackRate)}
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
