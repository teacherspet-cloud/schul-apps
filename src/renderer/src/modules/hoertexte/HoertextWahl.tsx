/**
 * Hörtext aus der Hörtext-App in einen Hörtext-Baustein übernehmen (21.12.2026, abgestimmt im Plan vom 12.12.: „Baustein
 * aus der Hörtext-App“, Kopie). Wie beim Lernvideo eine Auswahl in den Einstellungen des Bausteins. Der Hörtext merkt
 * sich, dass eine Kopie in einem Material steht (`imMaterial`): Der QR-Code spielt dann den Ton, und der Papierkorb
 * löscht die Aufnahme nicht mit.
 */
import { Select, Text } from '@mantine/core'
import { useEffect, useState } from 'react'
import type { EigenerHoertext } from '@shared/hoertext'
import type { HoertextVorlage } from '../arbeitsblatt/model/types'
import { notifyError } from '../../shared/util'
import { vorlageVon } from './vorlage'

export function HoertextWahl({ onWahl, hatAufgaben }: { onWahl: (v: HoertextVorlage) => void; hatAufgaben: boolean }): React.JSX.Element | null {
  const [liste, setListe] = useState<EigenerHoertext[]>([])
  useEffect(() => {
    void window.api.hoertexte
      .eigene()
      .then((l) => setListe(l.filter((h) => !h.geloescht && h.block.transcript.trim())))
      .catch(() => setListe([]))
  }, [])
  if (!liste.length) return null
  return (
    <>
      <Select
        size="xs"
        label="Hörtext aus der Hörtext-App übernehmen"
        placeholder="Eigenen Hörtext wählen …"
        searchable
        clearable
        value={null}
        data={liste.map((h) => ({
          value: h.id,
          label: `${h.titel || h.thema || 'Hörtext'} – ${h.ziel.fach}, Kl. ${h.ziel.jahrgang}${h.block.audio?.fileName ? '' : ' (noch ohne Aufnahme)'}`
        }))}
        onChange={(id) => {
          const h = liste.find((x) => x.id === id)
          if (!h) return
          onWahl(vorlageVon(h.block as never))
          if (!h.imMaterial)
            void window.api.hoertexte
              .eigenenSpeichern({ ...h, imMaterial: new Date().toISOString() })
              .catch((e: unknown) => notifyError(e, 'Hörtext nicht vermerkt'))
        }}
        data-hoertext-wahl
      />
      <Text size="xs" c="dimmed">
        Übernimmt Skript, Stimmen, Aufnahme und QR-Adresse als Kopie.{hatAufgaben ? ' Aufgaben zum bisherigen Text bitte danach prüfen.' : ''}
      </Text>
    </>
  )
}
