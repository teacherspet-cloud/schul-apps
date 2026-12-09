/**
 * Rückmeldungen erzeugen (Großprogramm 0.4, F3): ein Hintergrund-Auftrag für alle Abgaben ohne
 * Bogen. Fotos und Scans werden zuerst übertragen (erkannte Namen durch das Kürzel ersetzt),
 * dann entsteht je Abgabe ein Bogen – nacheinander, damit der Fortschritt stimmt und ein
 * Fehler nur eine Abgabe betrifft.
 */
import { starteAuftrag } from '../../shared/auftraege'
import { subjectById } from '../arbeitsblatt/model/subjects'
import {
  aufgabeAnfrage,
  aufgabeAus,
  ENTWURF_VERMERK,
  erwartungAus,
  erwartungAusDateiAnfrage,
  erwartungsEntwurfAnfrage,
  teileAnfrage,
  type GeleseneDatei
} from './aufgabeAusMaterial'
import { fremdsprachlich, spracheErgaenzen, teileAusKi } from './teilbewertung'
import { mitHandschriftLage } from './handschrift/bild'
import { bogenAnfrage, bogenAus, ohneNamen, transkriptAnfrage, transkriptUebernehmen, type BogenKontext } from './generation'
import type { Abgabe, Bewertungstabelle, Rueckmeldung } from './model/types'
import type { RueckmeldungsStand } from './steps/RueckmeldungVorschau'
import { bibliothek } from './store'
import { setzeForm } from './art'
import { useAppSettings } from '../../shared/settingsStore'
import { spracheNach } from '../../shared/familiensprachen'
import { obj, str } from '../../shared/aiSchema'
import type { StructuredRequest } from '@shared/types'
import { bogenKontextAus, rueckmeldungSystem } from './system'
import { tabelleAus, tabelleAusDateiAnfrage, tabelleEntwurfAnfrage } from './tabelle'
import { kiTrennungAnwenden, trennAnfrage, trenneNachAufgabe, trennungAnwenden } from './abgabeTrennen'
import { kiAufgaben } from './fundstellen'
import { mitFrischemMaterial } from './materialFundstellen'
import { zaehlung, zaehlungFuerKi } from './belege'

export { bilingualeRueckmeldung, rueckmeldungSystem } from './system'

/** Korrekturzeichen und Notenschlüssel aus den Einstellungen der Lehrkraft */
export function bogenKontext(r: Rueckmeldung): BogenKontext {
  return bogenKontextAus(useAppSettings.getState().settings, r)
}

export function rueckmeldungenErzeugen(r: Rueckmeldung, docId: string): void {
  const offen = r.abgaben.filter((a) => !a.bogen && (a.text.trim() || a.bilder.length))
  const ctx = bogenKontext(r)
  if (!offen.length) return
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: offen.length === 1 ? 'Rückmeldung schreiben' : `${offen.length} Rückmeldungen schreiben`,
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-${docId}`,
    fehlerTitel: 'Die Rückmeldungen konnten nicht erstellt werden',
    arbeit: async (rm, k) => {
      const fertig = new Map<string, Abgabe>()
      const fehler: string[] = []
      // Material frisch und mit Zeilen wie auf dem Blatt (23.10.2026, fundstellen.ts) – einmal für alle Bögen
      k.melde('Das Material wird gelesen …')
      const frisch = await mitFrischemMaterial(rm)
      for (const [i, roh] of offen.entries()) {
        k.melde(`${roh.kuerzel}: ${roh.text.trim() ? 'Rückmeldung wird geschrieben' : 'Text wird übertragen'} (${i + 1} von ${offen.length}) …`)
        try {
          let a = roh
          if (!a.text.trim() && a.bilder.length) {
            a = transkriptUebernehmen(a, await k.ai<unknown>(transkriptAnfrage(a)))
            // Handschrift: Lage jedes Wortes im Bild – die Kommentare sitzen dann direkt an den Wörtern (09.12.2026)
            k.melde(`${roh.kuerzel}: Handschrift wird vermessen …`)
            a = await mitHandschriftLage(a)
            // Mit übertragene Aufgabenzeilen (gedrucktes Arbeitsblatt) per Abgleich abtrennen – rückgängig machbar
            a = trennungAnwenden(a, trenneNachAufgabe(a.text, rm.grundlage.aufgaben, rm.grundlage.erwartung), 'abgleich')
          }
          // Namen verlassen den Rechner nicht: an die KI geht der bereinigte Text
          const { text, pseudonyme } = ohneNamen(a)
          const anonym = { ...a, text }
          const bogen = bogenAus(await k.ai<unknown>(bogenAnfrage(frisch.r, anonym, rueckmeldungSystem(rm), ctx)), frisch.r, anonym, ctx)
          // Markierungen der KI sind Vorschläge – erst Bestätigtes steht im Bogen für die Lernenden (09.12.2026, Etappe 2)
          if (bogen.rand) bogen.rand = bogen.rand.map((x) => ({ ...x, vorschlag: true as const }))
          fertig.set(a.id, { ...a, pseudonyme, bogen })
          // Live-Vorschau (02.10.2026): jeder Bogen, sobald er geschrieben ist
          k.zeige({ r: { ...rm, abgaben: rm.abgaben.map((x) => fertig.get(x.id) ?? x) }, fertig: [...fertig.keys()] } satisfies RueckmeldungsStand, {
            was: `${a.kuerzel}: Rückmeldung steht (${fertig.size} von ${offen.length})`
          })
        } catch (e) {
          if ((e as { name?: string })?.name === 'AbortError') throw e
          fehler.push(`${roh.kuerzel}: ${e instanceof Error ? e.message : String(e)}`)
        }
      }
      if (!fertig.size) throw new Error(fehler.join(' · ') || 'Keine Rückmeldung entstanden.')
      return { fertig, fehler, hinweis: frisch.hinweis }
    },
    abschluss: ({ fertig, fehler, hinweis }) =>
      `${fertig.size} Rückmeldung${fertig.size === 1 ? '' : 'en'} fertig${fehler.length ? ` – nicht gelungen: ${fehler.join(' · ')}` : ''}${hinweis ? ` (${hinweis})` : ''}`,
    ablegen: ({ fertig }, rm) => bibliothek.legeAb(docId, rm, (aktuell) => ({ ...aktuell, abgaben: aktuell.abgaben.map((a) => fertig.get(a.id) ?? a) }), 2)
  })
}

/**
 * Aufgabentext per KI abtrennen (29.09.2026, Fehlerbericht der Lehrkraft): für Abgaben, in denen
 * nach dem Abgleich noch Aufgabenteile vermutet werden oder zu denen keine Aufgabe eingetragen ist.
 * Die KI sieht nur den Text ohne Namen (Kürzel). Übernommen wird nur, wenn die Lehrkraft den Text
 * inzwischen nicht geändert hat.
 */
/**
 * Bewertung neu vorschlagen – mit den Belegen und der Zählung der Lehrkraft (09.12.2026, Etappe 3): Die KI bekommt die
 * geprüften Markierungen je Kriterium als verbindliche Feststellung und schlägt Punkte bzw. Stufen neu vor. Übernommen
 * werden nur die Bewertungsteile (Tabelle, Teile, Gesamt, Kriterienstufen) – als unbestätigter Vorschlag; Text,
 * Randnotizen und Markierungen bleiben, wie die Lehrkraft sie gesetzt hat.
 */
export function bewertungNeuVorschlagen(r: Rueckmeldung, docId: string, abgabeId: string): void {
  const roh = r.abgaben.find((a) => a.id === abgabeId)
  if (!roh?.bogen) return
  const ctx = bogenKontext(r)
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: `${roh.kuerzel}: Bewertung aus den Belegen`,
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-bewertung-${docId}-${abgabeId}`,
    fehlerTitel: 'Die Bewertung konnte nicht neu vorgeschlagen werden',
    arbeit: async (rm, k) => {
      const a = rm.abgaben.find((x) => x.id === abgabeId)
      if (!a?.bogen) throw new Error('Die Abgabe hat noch keinen Bogen.')
      k.melde(`${a.kuerzel}: Bewertung wird aus den Belegen vorgeschlagen …`)
      const frisch = await mitFrischemMaterial(rm)
      const { text } = ohneNamen(a)
      const anonym = { ...a, text }
      const anfrage = bogenAnfrage(frisch.r, anonym, rueckmeldungSystem(rm), ctx)
      anfrage.user = `${anfrage.user}\n\n${zaehlungFuerKi(zaehlung(rm, a))}`
      const neu = bogenAus(await k.ai<unknown>(anfrage), frisch.r, anonym, ctx)
      return { neu }
    },
    abschluss: () => 'Bewertung aus den Belegen vorgeschlagen – bitte prüfen und bestätigen',
    ablegen: ({ neu }, rm) =>
      bibliothek.legeAb(
        docId,
        rm,
        (aktuell) => ({
          ...aktuell,
          abgaben: aktuell.abgaben.map((x) => {
            if (x.id !== abgabeId || !x.bogen) return x
            const offen = <T extends { bestaetigt?: boolean } | null | undefined>(w: T): T => (w ? ({ ...w, bestaetigt: false } as T) : w)
            return {
              ...x,
              bogen: {
                ...x.bogen,
                ...(neu.tabelle ? { tabelle: neu.tabelle } : {}),
                ...(neu.teile ? { teile: neu.teile } : {}),
                ...(neu.gesamt ? { gesamt: offen(neu.gesamt) } : {}),
                ...(neu.kriterienStufen ? { kriterienStufen: neu.kriterienStufen.map(offen) } : {})
              }
            }
          })
        }),
        2
      )
  })
}

export function abgabenTrennen(r: Rueckmeldung, docId: string, ids: string[]): void {
  const offen = r.abgaben.filter((a) => ids.includes(a.id) && a.text.trim())
  if (!offen.length) return
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: offen.length === 1 ? 'Aufgabentext abtrennen' : `Aufgabentext in ${offen.length} Abgaben abtrennen`,
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-trennen-${docId}`,
    fehlerTitel: 'Der Aufgabentext konnte nicht abgetrennt werden',
    arbeit: async (rm, k) => {
      const fertig = new Map<string, { vorher: string; abgabe: Abgabe }>()
      for (const [i, a] of offen.entries()) {
        k.melde(`${a.kuerzel}: Schülertext wird vom Aufgabentext getrennt (${i + 1} von ${offen.length}) …`)
        const { text: anonym } = ohneNamen(a)
        const e = kiTrennungAnwenden(a.text, anonym, await k.ai<unknown>(trennAnfrage(anonym, rm.grundlage.aufgaben)))
        if (e?.zeilen) fertig.set(a.id, { vorher: a.text, abgabe: trennungAnwenden(a, e, 'ki') })
      }
      return fertig
    },
    abschluss: (f) => (f.size ? `Aufgabentext in ${f.size} Abgabe${f.size === 1 ? '' : 'n'} abgetrennt.` : 'Kein weiterer Aufgabentext gefunden.'),
    ablegen: (fertig, rm) =>
      bibliothek.legeAb(docId, rm, (aktuell) => ({
        ...aktuell,
        abgaben: aktuell.abgaben.map((a) => {
          const f = fertig.get(a.id)
          // Inzwischen von Hand geändert: nichts überschreiben
          if (!f || a.text !== f.vorher) return a
          return { ...a, text: f.abgabe.text, textOriginal: f.abgabe.textOriginal, trennung: f.abgabe.trennung }
        })
      }))
  })
}

/**
 * „Eigene Aufgabe" aus hineingezogenen Dateien (29.09.2026): Aufgabe wörtlich samt nötigem
 * Material, Erwartungshorizont aus dem Material oder als gekennzeichneter KI-Entwurf, Fach und
 * Jahrgang erkannt (änderbar, mit Hinweis).
 */
export function aufgabeAusDateien(r: Rueckmeldung, docId: string, dateien: GeleseneDatei[]): void {
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: 'Aufgabe aus dem Material übernehmen',
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-aufgabe-${docId}`,
    fehlerTitel: 'Die Aufgabe konnte nicht übernommen werden',
    arbeit: async (rm, k) => {
      k.melde('Die KI liest die Aufgabe aus dem Material …')
      const erkannt = aufgabeAus(await k.ai<unknown>(aufgabeAnfrage(dateien)))
      let erwartung = erkannt.erwartung
      let entwurf = false
      // Kein Erwartungshorizont im Material und keiner eingetragen: Entwurf der KI
      if (!erwartung && !rm.grundlage.erwartung?.trim()) {
        k.melde('Kein Erwartungshorizont im Material – die KI entwirft einen …')
        const fach = erkannt.fach ? subjectById(erkannt.fach).label : rm.meta.subjectLabel
        erwartung = erwartungAus(await k.ai<unknown>(erwartungsEntwurfAnfrage(erkannt.aufgaben, fach, erkannt.jahrgang || rm.meta.grade, erkannt.fach || rm.meta.subjectId)))
        entwurf = true
      }
      return { erkannt, erwartung, entwurf }
    },
    abschluss: ({ erkannt, entwurf }) =>
      `Aufgabe übernommen${entwurf ? ' – Erwartungshorizont als Entwurf der KI' : ''}${erkannt.fach || erkannt.jahrgang ? ' – Lerngruppe erkannt' : ''}.`,
    ablegen: ({ erkannt, erwartung, entwurf }, rm) =>
      bibliothek.legeAb(docId, rm, (aktuell) => {
        const meta = { ...aktuell.meta }
        const teile: string[] = []
        if (erkannt.fach) {
          meta.subjectId = erkannt.fach
          meta.subjectLabel = subjectById(erkannt.fach).label
          teile.push('Fach')
        }
        if (erkannt.jahrgang) {
          meta.grade = erkannt.jahrgang
          teile.push('Jahrgang')
        }
        if (teile.length)
          meta.erkannt = `${teile.join(' und ')} aus dem Material erkannt${erkannt.erkennbar.length ? ` (${erkannt.erkennbar.join('; ')})` : ''} – bitte prüfen.`
        // Teile mit Gewichtung (29.09.2026): Schreiben/Sprachmittlung in den Fremdsprachen, mehrere Teilkompetenzen
        const kiTeile = teileAusKi(erkannt.teile, meta)
        // Antwortsprache je Teil ergänzen, wo die KI sie offen ließ (29.09.2026)
        const erkannteTeile = kiTeile && { ...kiTeile, teile: spracheErgaenzen(kiTeile.teile, erkannt.aufgaben, meta.subjectId) }
        const mitTeilen = erkannteTeile && (erkannteTeile.teile.length > 1 || (fremdsprachlich(meta.subjectId) && erkannteTeile.teile.some((t) => t.art !== 'sonstig')))
        return {
          ...aktuell,
          meta,
          grundlage: {
            art: 'frei',
            titel: aktuell.grundlage.titel.trim() || erkannt.titel,
            aufgaben: erkannt.aufgaben,
            erwartung: erwartung ? (entwurf ? `${ENTWURF_VERMERK}\n${erwartung}` : erwartung) : aktuell.grundlage.erwartung,
            ...(mitTeilen ? erkannteTeile : {})
          }
        }
      })
  })
}

/**
 * „Teile erkennen" (29.09.2026): Schreib- und Sprachmittlungsteile und Gewichtungen aus der schon
 * eingetragenen Aufgabe (Material aus der Bibliothek, getippte Aufgabe).
 */
export function teileErkennen(r: Rueckmeldung, docId: string): void {
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: 'Teile der Arbeit erkennen',
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-teile-${docId}`,
    fehlerTitel: 'Die Teile der Arbeit konnten nicht erkannt werden',
    arbeit: async (rm, k) => {
      k.melde('Die KI sucht Schreib- und Sprachmittlungsteile und Gewichtungen …')
      const d = await k.ai<{ teile?: unknown }>(teileAnfrage(rm.grundlage.aufgaben, rm.grundlage.erwartung ?? ''))
      const erkannt = teileAusKi(d?.teile, rm.meta)
      // Nichts erkannt ist kein Fehler (die Erkennung läuft auch automatisch nach der Wahl der Aufgabe)
      if (!erkannt) return null
      return { ...erkannt, teile: spracheErgaenzen(erkannt.teile, rm.grundlage.aufgaben, rm.meta.subjectId) }
    },
    abschluss: (e) =>
      e
        ? `${e.teile.length} ${e.teile.length === 1 ? 'Teil' : 'Teile'} erkannt${e.teile.some((t) => t.quelle === 'material') ? ' – Gewichtung aus dem Material' : ''}.`
        : 'Keine getrennt zu bewertenden Teile erkannt.',
    ablegen: (e, rm) => (e ? bibliothek.legeAb(docId, rm, (aktuell) => ({ ...aktuell, grundlage: { ...aktuell.grundlage, ...e } })) : Promise.resolve())
  })
}

/** Erwartungshorizont aus einer eigenen Datei (Lösungsblatt) übertragen */
export function erwartungAusDateien(r: Rueckmeldung, docId: string, dateien: GeleseneDatei[]): void {
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: 'Erwartungshorizont übernehmen',
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-erwartung-${docId}`,
    fehlerTitel: 'Der Erwartungshorizont konnte nicht übernommen werden',
    arbeit: async (rm, k) => {
      k.melde('Die KI überträgt den Erwartungshorizont …')
      return erwartungAus(await k.ai<unknown>(erwartungAusDateiAnfrage(dateien, rm.grundlage.aufgaben)))
    },
    abschluss: () => 'Erwartungshorizont übernommen.',
    ablegen: (erwartung, rm) => bibliothek.legeAb(docId, rm, (aktuell) => ({ ...aktuell, grundlage: { ...aktuell.grundlage, erwartung } }))
  })
}

/**
 * Bewertungstabelle (29.09.2026): aus hineingezogenen Dateien übertragen oder aus Aufgaben und
 * Erwartungshorizont entwerfen – gilt danach für alle Abgaben dieser Rückmeldung.
 */
export function tabelleErzeugen(r: Rueckmeldung, docId: string, dateien: GeleseneDatei[] | null): void {
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: dateien ? 'Bewertungstabelle übernehmen' : 'Bewertungstabelle entwerfen',
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-tabelle-${docId}`,
    fehlerTitel: 'Die Bewertungstabelle konnte nicht erstellt werden',
    arbeit: async (rm, k): Promise<Bewertungstabelle> => {
      if (dateien) {
        k.melde('Die KI überträgt die Bewertungstabelle …')
        return tabelleAus(await k.ai<unknown>(tabelleAusDateiAnfrage(dateien)), 'datei')
      }
      // Material frisch und mit Zeilen wie auf dem Blatt (23.10.2026, fundstellen.ts)
      k.melde('Das Material wird gelesen …')
      const { r: mitMaterial } = await mitFrischemMaterial(rm)
      k.melde('Die KI entwirft eine Bewertungstabelle …')
      return tabelleAus(await k.ai<unknown>(tabelleEntwurfAnfrage(mitMaterial)), 'ki')
    },
    abschluss: (t) => `Bewertungstabelle mit ${t.kriterien.length} Kriterien${t.entwurf ? ' – Entwurf der KI, bitte prüfen' : ''}.`,
    // Mit Tabelle gehört die Form „Bewertungstabelle" dazu (23.10.2026)
    ablegen: (tabelle, rm) =>
      bibliothek.legeAb(docId, rm, (aktuell) => {
        const meta = { ...aktuell.meta }
        setzeForm(meta, 'tabelle', true)
        return { ...aktuell, meta, tabelle }
      })
  })
}

/** Musterlösung / Erwartungshorizont von der KI entwerfen (23.10.2026, Karte „Bewertungsgrundlage") – gekennzeichnet als Entwurf */
export function erwartungEntwerfen(r: Rueckmeldung, docId: string): void {
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: 'Erwartungshorizont entwerfen',
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-erwartung-${docId}`,
    fehlerTitel: 'Der Erwartungshorizont konnte nicht entworfen werden',
    arbeit: async (rm, k) => {
      // Material frisch und mit Zeilen wie auf dem Blatt (23.10.2026, fundstellen.ts); ein vorhandener Erwartungshorizont wird konkretisiert
      k.melde('Das Material wird gelesen …')
      const { r: mitMaterial } = await mitFrischemMaterial(rm)
      k.melde('Die KI entwirft einen Erwartungshorizont …')
      return erwartungAus(
        await k.ai<unknown>(
          erwartungsEntwurfAnfrage(kiAufgaben(mitMaterial.grundlage), rm.meta.subjectLabel, rm.meta.grade, rm.meta.subjectId, rm.grundlage.erwartung ?? '')
        )
      )
    },
    abschluss: () => 'Erwartungshorizont entworfen – bitte prüfen.',
    ablegen: (erwartung, rm) =>
      bibliothek.legeAb(docId, rm, (aktuell) => ({ ...aktuell, grundlage: { ...aktuell.grundlage, erwartung: `${ENTWURF_VERMERK}\n${erwartung}` } }))
  })
}

const UEBERSETZT = obj({ text: str('Die Übersetzung') })

export function elternUebersetzungsAnfrage(text: string, code: string): StructuredRequest {
  const sprache = spracheNach(code)
  return {
    system: `Du übersetzt Rückmeldungen deutscher Schulen an Eltern in die Familiensprache: ${sprache?.name ?? code} (${sprache?.eigen ?? ''}). Genau, vollständig, einfache und höfliche Alltagssprache; Begriffe des deutschen Schulsystems übersetzt und beim ersten Vorkommen kurz erklärt.`,
    user: `Übersetze ins ${sprache?.name ?? code}. Namen und Kürzel bleiben unverändert.\n\n${text}`,
    schemaName: 'rueckmeldung_eltern_uebersetzung',
    schema: UEBERSETZT
  }
}

/** Elternfassungen in die gewählten Familiensprachen übersetzen (nur Abgaben mit Sprache und ohne Übersetzung) */
export function elternUebersetzen(r: Rueckmeldung, docId: string): void {
  const offen = r.abgaben.filter((a) => a.familiensprache && a.bogen?.eltern && !a.bogen.elternUebersetzt?.[a.familiensprache])
  if (!offen.length) return
  void starteAuftrag({
    moduleId: 'rueckmeldung',
    docId,
    titel: r.meta.title || r.grundlage.titel || 'Rückmeldung',
    art: offen.length === 1 ? 'Elternfassung übersetzen' : `${offen.length} Elternfassungen übersetzen`,
    eingabe: r,
    istOffen: () => bibliothek.istOffen(docId),
    sperrt: false,
    schluessel: `rueckmeldung-eltern-${docId}`,
    fehlerTitel: 'Die Elternfassung konnte nicht übersetzt werden',
    arbeit: async (_rm, k) => {
      const fertig = new Map<string, { code: string; text: string }>()
      for (const [i, a] of offen.entries()) {
        k.melde(`${a.kuerzel}: Übersetzung (${i + 1} von ${offen.length}) …`)
        // Die Elternfassung kennt nur Kürzel – Namen setzt erst der Ausdruck ein
        const d = (await k.ai<unknown>(elternUebersetzungsAnfrage(a.bogen!.eltern!, a.familiensprache!))) as { text?: unknown }
        const text = String(d?.text ?? '').trim()
        if (text) fertig.set(a.id, { code: a.familiensprache!, text })
      }
      return fertig
    },
    abschluss: (f) => `${f.size} Elternfassung${f.size === 1 ? '' : 'en'} übersetzt.`,
    ablegen: (fertig, rm) =>
      bibliothek.legeAb(docId, rm, (aktuell) => ({
        ...aktuell,
        abgaben: aktuell.abgaben.map((a) => {
          const u = fertig.get(a.id)
          if (!u || !a.bogen) return a
          return { ...a, bogen: { ...a.bogen, elternUebersetzt: { ...(a.bogen.elternUebersetzt ?? {}), [u.code]: u.text } } }
        })
      }))
  })
}
