/**
 * Lernvideo in einen Video-Baustein übernehmen (10.12.2026): Auswahl der eigenen Lernvideos mit Adresse für Lernende;
 * setzt Titel, Adresse (QR-Code), Plattform und Länge am Baustein.
 */
import { Select } from '@mantine/core'
import { useEffect, useState } from 'react'
import type { Lernvideo } from '@shared/lernvideo'

export interface LernvideoUebernahme {
  titel: string
  url: string
  minuten: number
  thema: string
}

export function LernvideoWahl({ onWahl }: { onWahl: (u: LernvideoUebernahme) => void }): React.JSX.Element | null {
  const [liste, setListe] = useState<Lernvideo[]>([])
  useEffect(() => {
    void window.api.lernvideos?.liste().then(
      (l) => setListe(l.filter((v) => v.url && !v.geloescht)),
      () => setListe([])
    )
  }, [])
  if (!liste.length) return null
  return (
    <Select
      size="xs"
      label="Lernvideo übernehmen"
      placeholder="Eigenes Lernvideo wählen …"
      searchable
      clearable
      value={null}
      data={liste.map((v) => ({ value: v.id, label: `${v.titel} – ${v.ziel.fach}, Kl. ${v.ziel.jahrgang}` }))}
      onChange={(id) => {
        const v = liste.find((x) => x.id === id)
        if (!v?.url) return
        const sek = v.ton?.sekunden ?? v.datei?.sekunden ?? 0
        onWahl({ titel: v.titel, url: v.url, minuten: sek ? Math.max(1, Math.round(sek / 60)) : 0, thema: v.thema })
      }}
      data-lernvideo-wahl
    />
  )
}
