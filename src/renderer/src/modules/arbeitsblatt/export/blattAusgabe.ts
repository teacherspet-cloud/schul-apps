import type { Worksheet } from '../model/types'
import type { PagePlan } from '../render/paginate'
import { buildWorksheetHtml, type WorksheetPrintSelection } from '../render/printHtml'
import { wordSeitenQuelle } from './wordSeiten'
import { buildWorksheetDocx } from './docx'
import { browserDocxDeps } from './browserDeps'
import { speichereAusgabe, WORD_FILTER, type AusgabeDatei } from '../../../shared/export/ausgabe'
import type { AblageZiel } from '@shared/types'
import type { LoesungsModus } from '../../../shared/components/LoesungsWahl'

/**
 * Word, PDF und Druck für die Programme, die ihr Blatt als Arbeitsblatt darstellen
 * (Lernzielkontrolle, Grammatiktest, Klassenarbeit).
 *
 * Anlass (25.09.2026): Die drei riefen je eigene Export-Zeilen auf und hängten Lösungen immer
 * an, sobald sie eingeschaltet waren. Jetzt ein Weg für alle drei mit der Lösungswahl aus
 * shared/components/LoesungsWahl – eine Korrektur hier gilt für alle drei zugleich.
 */
export interface BlattQuelle {
  ws: Worksheet
  layouts: Map<string, PagePlan[]>
  sheetIds: string[]
  /** Dateiname ohne Endung */
  name: string
  logo: string | null
  schoolName: string
  /** „Lösungen" oder – bei der Klassenarbeit – „Erwartungshorizont" */
  begriff: string
  /** Wohin das Material gehört (iPad: Schulmaterial/<Fach>/<Themenbereich>, export/ablageZiel.ts) */
  ziel?: AblageZiel
}

const auswahl = (q: BlattQuelle, teil: 'blatt' | 'loesung', anhaengen: boolean): WorksheetPrintSelection =>
  // Diktate (30.11.2026): Vorlesetext und Hinweise stehen vorn – im Blatt und in einer eigenen Lösungsdatei
  teil === 'loesung' ? { sheetIds: q.sheetIds, includeKey: false, keyOnly: true, includeDiktat: true } : { sheetIds: q.sheetIds, includeKey: anhaengen, includeDiktat: true }

const html = (q: BlattQuelle, teil: 'blatt' | 'loesung', anhaengen: boolean): string => buildWorksheetHtml(q.ws, q.layouts, auswahl(q, teil, anhaengen), q.logo, q.schoolName)

/** Für die Druckvorschau: das Blatt und – bei „separat drucken" – die Lösungen als eigener Auftrag */
export function druckAusgabe(q: BlattQuelle, loesung: LoesungsModus): { html: string; loesung: { html: string; titel: string } | null } {
  return {
    html: html(q, 'blatt', loesung === 'append'),
    loesung: loesung === 'separate' ? { html: html(q, 'loesung', false), titel: q.begriff } : null
  }
}

/** Word oder PDF speichern; bei „als eigene Datei" zwei Dateien (einmal Ordner wählen). */
export function speichereBlatt(q: BlattQuelle, art: 'docx' | 'pdf', loesung: LoesungsModus): Promise<number> {
  const dateien: AusgabeDatei[] = []
  const teile: ('blatt' | 'loesung')[] = loesung === 'separate' ? ['blatt', 'loesung'] : ['blatt']
  for (const teil of teile) {
    const name = teil === 'loesung' ? `${q.name} - ${q.begriff}` : q.name
    if (art === 'pdf') dateien.push({ name: `${name}.pdf`, html: html(q, teil, loesung === 'append') })
    else
      dateien.push({
        name: `${name}.docx`,
        filter: WORD_FILTER,
        daten: () => buildWorksheetDocx(q.ws, auswahl(q, teil, loesung === 'append'), browserDocxDeps(q.logo, q.schoolName)),
        // Seitenauswahl (01.10.2026): an den Seiten des Druck-HTML wählen, Word bekommt deren Inhalte
        seiten: wordSeitenQuelle(q.ws, q.layouts, auswahl(q, teil, loesung === 'append'), q.logo, q.schoolName, (seiten) =>
          buildWorksheetDocx(q.ws, { ...auswahl(q, teil, loesung === 'append'), seiten }, browserDocxDeps(q.logo, q.schoolName))
        )
      })
  }
  return speichereAusgabe(dateien, art === 'pdf' ? 'PDF gespeichert.' : 'Word-Dokument gespeichert.', q.ziel)
}
