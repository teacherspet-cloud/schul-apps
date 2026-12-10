/**
 * KI-Aufträge der Lernvideo-App (10.12.2026): Drehbuch erstellen bzw. überarbeiten – über die Auftragsleiste, damit die
 * Lehrkraft weiterarbeiten kann. Das Ergebnis landet in der Ablage; ein offener Editor lädt es über das Ereignis
 * LERNVIDEO_GEAENDERT nach.
 */
import type { Lernvideo } from '@shared/lernvideo'
import { starteAuftrag } from '../../shared/auftraege'
import { drehbuchAnfrage, drehbuchAus, type DrehbuchAntwort } from './drehbuch'

export const LERNVIDEO_GEAENDERT = 'lernvideo-geaendert'

export function drehbuchErstellen(v: Lernvideo, wunsch = ''): void {
  void starteAuftrag({
    moduleId: 'lernvideos',
    docId: v.id,
    titel: v.titel || v.thema || 'Lernvideo',
    art: v.drehbuch?.length && wunsch.trim() ? 'Drehbuch überarbeiten' : 'Drehbuch erstellen',
    eingabe: { v, wunsch },
    sperrt: false,
    schluessel: `lernvideo-${v.id}`,
    fehlerTitel: 'Das Drehbuch konnte nicht erstellt werden',
    arbeit: async ({ v: vid, wunsch: w }, k) => {
      k.melde('Die KI schreibt das Drehbuch …')
      const a = await k.ai<DrehbuchAntwort>(drehbuchAnfrage(vid, w))
      const erg = drehbuchAus(a, vid)
      if (!erg.drehbuch.length) throw new Error('Die KI hat kein Drehbuch geliefert – bitte erneut versuchen.')
      return erg
    },
    abschluss: (e) => `Drehbuch fertig – ${e.drehbuch.length} Folien, ${e.fragen.length} Kontrollfragen. Bitte prüfen und freigeben.`,
    ablegen: async (e, { v: vid }) => {
      const aktuell = (await window.api.lernvideos.holen(vid.id)) ?? vid
      await window.api.lernvideos.speichern({
        ...aktuell,
        titel: aktuell.titel && aktuell.titel !== 'Neues Lernvideo' ? aktuell.titel : e.titel,
        drehbuch: e.drehbuch,
        fragen: e.fragen.length ? e.fragen : aktuell.fragen,
        drehbuchFrei: false,
        herkunft: 'ki'
      })
      window.dispatchEvent(new CustomEvent(LERNVIDEO_GEAENDERT, { detail: vid.id }))
    }
  })
}
