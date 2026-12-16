/**
 * KI-Schlagwörter in der Übersicht (16.12.2026, abgestimmt: „automatisch + einmal für alle"): Beim Öffnen der Übersicht
 * bekommen alle Medien ohne oder mit veralteten Schlagwörtern (Skript geändert) im Hintergrund neue – gebündelt zu je
 * sechs Medien, mit dem sparsamsten Modell. Nach dem Bearbeiten und Zurückkehren ist das geänderte Medium dran.
 *
 * Fehlt die KI oder schlägt eine Anfrage fehl, ruht der Lauf zehn Minuten (kein Dauerfeuer, keine Fehlermeldung –
 * Schlagwörter sind eine Zugabe).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  eintragBereinigt,
  quellenFingerabdruck,
  SCHLAGWORT_BUENDEL,
  schlagwortAnfrage,
  schlagwoerterAusAntwort,
  verschlagwortbar,
  type MedienQuelle,
  type MedienSchlagwoerter
} from '@shared/schlagwoerter'

const PAUSE_NACH_FEHLER = 10 * 60 * 1000
let ruhtBis = 0
let laeuft = false

export interface SchlagwortStand {
  karte: Record<string, MedienSchlagwoerter>
  /** Noch zu verschlagwortende Medien in diesem Lauf (0 = nichts zu tun) */
  offen: number
  /** Ein Fehler hat den Lauf angehalten */
  pause: boolean
  aendern: (id: string, neu: Pick<MedienSchlagwoerter, 'eigene' | 'entfernt'>) => Promise<void>
}

export function useSchlagwoerter(quellen: MedienQuelle[] | null, aktiv = true): SchlagwortStand {
  const [karte, setKarte] = useState<Record<string, MedienSchlagwoerter> | null>(null)
  const [offen, setOffen] = useState(0)
  const [pause, setPause] = useState(false)
  const karteRef = useRef<Record<string, MedienSchlagwoerter>>({})
  const lebt = useRef(true)

  useEffect(() => {
    lebt.current = true
    return () => void (lebt.current = false)
  }, [])

  useEffect(() => {
    if (!aktiv) return
    let weg = false
    void window.api.schlagwoerter
      .liste()
      .catch(() => ({}))
      .then((k) => {
        if (weg) return
        karteRef.current = k
        setKarte(k)
      })
    return () => void (weg = true)
  }, [aktiv])

  const merken = useCallback(async (eintraege: MedienSchlagwoerter[]): Promise<void> => {
    if (!eintraege.length) return
    const k = { ...karteRef.current, ...Object.fromEntries(eintraege.map((e) => [e.id, e])) }
    karteRef.current = k
    if (lebt.current) setKarte(k)
    await window.api.schlagwoerter.setzen(eintraege)
  }, [])

  // Hintergrundlauf: fehlende oder veraltete Schlagwörter ergänzen
  useEffect(() => {
    if (!aktiv || !karte || !quellen?.length || laeuft || Date.now() < ruhtBis) return
    const faellig = quellen.filter((q) => verschlagwortbar(q) && karte[q.id]?.fp !== quellenFingerabdruck(q))
    if (!faellig.length) return
    laeuft = true
    setOffen(faellig.length)
    setPause(false)
    void (async () => {
      try {
        for (let i = 0; i < faellig.length; i += SCHLAGWORT_BUENDEL) {
          if (!lebt.current) return
          const teil = faellig.slice(i, i + SCHLAGWORT_BUENDEL)
          const roh = await window.api.ai.structured<unknown>(schlagwortAnfrage(teil))
          const neu = schlagwoerterAusAntwort(
            roh,
            teil.map((q) => q.id)
          )
          const jetzt = new Date().toISOString()
          await merken(
            teil
              .map((q) => {
                const alt = karteRef.current[q.id]
                // Auch ohne Antwort für dieses Medium den Fingerabdruck merken – sonst fragte jeder Lauf erneut
                return eintragBereinigt({
                  id: q.id,
                  fp: quellenFingerabdruck(q),
                  ki: neu.get(q.id) ?? alt?.ki ?? [],
                  eigene: alt?.eigene ?? [],
                  entfernt: alt?.entfernt ?? [],
                  geaendert: jetzt
                })
              })
              .filter((e): e is MedienSchlagwoerter => Boolean(e))
          )
          if (lebt.current) setOffen(Math.max(0, faellig.length - i - teil.length))
        }
      } catch {
        ruhtBis = Date.now() + PAUSE_NACH_FEHLER
        if (lebt.current) {
          setPause(true)
          setOffen(0)
        }
      } finally {
        laeuft = false
      }
    })()
  }, [aktiv, karte, quellen, merken])

  const aendern = useCallback(
    async (id: string, neu: Pick<MedienSchlagwoerter, 'eigene' | 'entfernt'>): Promise<void> => {
      const alt = karteRef.current[id]
      const e = eintragBereinigt({ id, fp: alt?.fp ?? '', ki: alt?.ki ?? [], eigene: neu.eigene, entfernt: neu.entfernt, geaendert: new Date().toISOString() })
      if (e) await merken([e])
    },
    [merken]
  )

  return { karte: karte ?? {}, offen, pause, aendern }
}
