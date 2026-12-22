/**
 * Achievements der Lernenden (08.10.2026, mit der Lehrkraft abgestimmt) – Server. Katalog und Berechnung in
 * shared/achievements.ts, gespeicherter Teil (erreicht, Zähler, Übungstage) in achievementsDaten.ts.
 *
 * Berechnet wird aus dem, was ohnehin da ist (Kästen der Vokabeln, Vokabelweg, Grammatik, Rekordbuch, Wochenziel),
 * und zwar beim Öffnen des Fensters und nach Antworten/Spielen (der Trainer fragt kurz danach nach Neuem für den
 * Glückwunsch). Die Lehrkraft sieht die Achievements nicht.
 * Seit 09.10.2026: Lernende sehen alle Achievements mit Fortschritt (geheime erst, wenn erreicht), den Anteil der
 * Lernenden der Schule und ihren eigenen Platz in der Klasse – nur Zahlen, keine Namen (achievementsVergleich.ts).
 *
 *  Lernende: GET /s/api/achievements      → { alle, erreicht, verborgen, gruppen, neu, lernende, platz }
 *            GET /s/api/achievements/neu  → { neu, auszeichnungen } (noch nicht gemeldete, danach als gemeldet markiert)
 *
 * Medaillen und Titel je Sprache (10.10.2026, shared/auszeichnungen.ts, Konzept recherche/achievements-medaillen-titel.md):
 * werden in derselben Auswertung fortgeschrieben (nie entzogen); die alten Achievements einmalig übernommen.
 *  Lernende: GET  /s/api/auszeichnungen        → { sprachen, wahl, anzeige, formOffen }
 *            GET  /s/api/auszeichnungen/titel  → { wahl, anzeige, formOffen } (Startseite; nur Gespeichertes)
 *            POST /s/api/auszeichnungen/wahl   {form?, anzeige?} → wie GET /titel
 */
import { datenbank, nutzerNachId, protokolliereServer, type NutzerInfo } from './datenbank'
import { json, type Anfrage } from './http'
import { db as vokDb, json_, klasseFuer, teileVon, vokIstFuer, zeile as vokZeile, type VokStand, type Zeile as VokZeile } from './vokabeln'
import { buchFuer, buchNamen } from './vokabelweg'
import { grammatikFuerAchievements, lehrwerkAutomatisch, lehrwerkStandVon } from './grammatik'
import { kalenderHeute } from './schulkalender'
import { gespielteSpiele } from './rekordbuch'
import {
  achDatenLesen,
  achDatenSchreiben,
  auszeichnungenVon,
  bossDatenVon,
  bossFigurMerken,
  rundeAbschliessen,
  tageVereinen,
  titelWahlSetzen,
  type AchDaten,
  type Erreicht
} from './achievementsDaten'
import { bildInfo, bildSvg, bilderFuerSprache, freigeschaltet, freigeschaltetIn } from '../shared/auszeichnungenBilder'
import { RESSOURCEN } from './pfade'
import { figurenFuer } from '../shared/klassenspiel/bossBestand'
import { jahrgangAus } from '../shared/lernstand'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  angezeigterTitel,
  AUSZ_REGEL,
  berichtigen,
  fortschreiben,
  hatFormen,
  hauptsprache,
  jahresLabel,
  jahresMedaillen,
  schwellenVon,
  jahresPunkte,
  jahresTitelText,
  jahresWerte,
  jahrgangsBand,
  jahreUmstellen,
  KATEGORIEN,
  LEERE_SPRACH_ZAEHLER,
  medaillenMit,
  offenBerichtigt,
  punkteVon,
  schuljahrRahmen,
  sprachName,
  sprachWerte,
  stufenName,
  tageImRahmen,
  TITEL_AB,
  TITEL_AB_GESAMT,
  TYPISCHER_BAND,
  titelLeiter,
  titelFuerSprache,
  titelText,
  uebernahmeAnwenden,
  zaehlerAusAlt,
  type AuszNeu,
  type AuszStand,
  type JahresGrundlage,
  type JahrStand,
  type SprachEingabe,
  type TitelForm,
  type TitelWahl
} from '../shared/auszeichnungen'
import {
  bandFuerJahr,
  bandKapitel,
  bandWoerter,
  grammatikBandZu,
  grammatikFormenImBand,
  grammatikImBand,
  grammatikLatein,
  lateinBuch,
  lateinLernjahr
} from '../shared/auszeichnungenBand'
import { bankKernJeForm } from './grammatikBank'
import { schuljahrText, schuljahrVon } from '../shared/schulkalender'
import { normName } from '../shared/lehrwerkVorwahl'
import { ACH_GRUPPEN, achievementSicht, berechneAchievements, type Achievement, type AchEingabe } from '../shared/achievements'
import { klassenPlatz, schulAnteile } from './achievementsVergleich'
import { abschnitteAus, quelleAusTitel, quelleUnits, reiheVon, type Buch, type Quelle } from '../shared/vokabelLaufbahn'
import { istSicher, kernform, type Vokabel, type WortStand } from '../shared/vokabeltrainer'

const normal = (t: string): string => kernform(t).toLowerCase()
const sicher = <T>(f: () => T, r: T): T => {
  try {
    return f()
  } catch {
    return r
  }
}

/** Bester Stand eines Worts über alle Listen und den Vokabelweg */
export interface WortBest {
  /** Kennengelernt = mindestens einmal richtig erkannt oder geschrieben (12.10.2026: nicht schon beim Zeigen) */
  g: boolean
  /** Mindestens einmal frei (selbst geschrieben) richtig gewusst */
  frei: boolean
  s: boolean
  f: number
}

/**
 * Kennengelernt im Sinne der Medaillen und Etappen (12.10.2026, Entscheidung der Lehrkraft): erst mit einer richtigen
 * Antwort – Fach ≥ 2 (einmal richtig erkannt oder geschrieben), ein richtiges Erkennen oder ein freier Abruf. Bloßes
 * Zeigen der Lernkarte, „wusste ich" auf der Karte (Selbsteinschätzung) oder nur Fehlversuche zählen nicht.
 */
export const wortKennengelernt = (st: Pick<WortStand, 'fach' | 'erkannt' | 'frei'>): boolean =>
  st.fach >= 2 || (Number(st.erkannt) || 0) > 0 || (Array.isArray(st.frei) && st.frei.length > 0)

/** Wortkennung im Vokabelweg „b:<band>:<unit>:<abschnitt>:<nr>" → Band (12.10.2026) */
export const bandAusWortId = (id: string): string | null => /^b:(.+):\d+:\d+:\d+$/.exec(id)?.[1] ?? null

/** Besten Stand eines Worts fortschreiben (gleiches Wort aus mehreren Listen bzw. dem Vokabelweg) */
export function wortMerken(best: Map<string, WortBest>, k: string, st: WortStand | undefined): void {
  if (!st || !st.versuche) return
  const b = best.get(k) ?? { g: false, frei: false, s: false, f: 0 }
  b.g = b.g || wortKennengelernt(st)
  b.frei = b.frei || (Array.isArray(st.frei) && st.frei.length > 0)
  b.s = b.s || istSicher(st)
  b.f = Math.max(b.f, st.fach)
  best.set(k, b)
}

/**
 * Wortschatz über alle Listen und den Vokabelweg: gleiches Wort (je Sprache) zählt einmal, mit seinem besten Stand.
 * 12.10.2026: Die Wörter des Vokabelwegs werden über den Band in ihrer Kennung auf ihr Wort abgebildet – auch wenn
 * kein eigener Kurs aus diesem Band einen Lernstand hat. Vorher landeten sie dann unter einer erfundenen Sprache „lb"
 * (Phantom-Reihe bei den Medaillen) bzw. – bei Wörtern anderer Bände derselben Reihe – doppelt neben dem gleichen Wort
 * aus dem Kurs. Was sich keinem Band zuordnen lässt, zählt nur noch für die alten Achievements (ohne Sprache), nie für
 * eine Medaillenreihe.
 */
async function wortschatz(ich: NutzerInfo): Promise<{
  woerter: AchEingabe['woerter']
  lehrwerk: AchEingabe['lehrwerk']
  tage: string[]
  /** Je Sprache (10.10.2026; gestuft seit 12.10.2026): wiedererkannt, frei gewusst, sichere Wörter, Übungstage */
  jeSprache: Map<string, WortschatzSprache>
  /** Bester Stand je Wort („sprache:begriff") – für die Etappen im Band des Schuljahres */
  best: Map<string, WortBest>
}> {
  const best = new Map<string, WortBest>()
  const merke = (k: string, st: WortStand | undefined): void => wortMerken(best, k, st)
  const tage = new Set<string>()
  const tageJe = new Map<string, Set<string>>()
  const tagJe = (sprache: string | undefined, t: string): void => {
    if (!sprache) return
    const m = tageJe.get(sprache) ?? new Set<string>()
    m.add(t)
    tageJe.set(sprache, m)
  }
  const buecher = new Map<string, { buch: Buch; units: Set<string> }>()
  const lehrkraefte = new Set<string>()
  const zeilen = sicher(
    () => vokDb().prepare('SELECT zuweisung_id, daten FROM vok_stand WHERE schueler_id = ?').all(ich.id) as { zuweisung_id: string; daten: string }[],
    []
  )
  for (const r of zeilen) {
    const z = vokZeile(r.zuweisung_id)
    if (!z) continue
    lehrkraefte.add(z.lehrkraft_id)
    const st = json_(r.daten, { woerter: {}, tage: [] } as VokStand)
    for (const t of st.tage ?? []) {
      tage.add(t)
      tagJe(z.sprache, t)
    }
    for (const v of json_(z.woerter, [] as Vokabel[])) merke(`${z.sprache}:${normal(v.term)}`, st.woerter?.[v.id])
    // Herkunft aus dem Lehrwerk: gespeichert oder aus dem Titel
    let q = json_(z.quelle, null as Quelle | null)
    if (!q) q = quelleAusTitel(z.titel, await buchNamen(z.lehrkraft_id).catch(() => []))
    if (!q) continue
    const buch = await buchFuer(q.lehrwerk, z.lehrkraft_id).catch(() => null)
    if (!buch) continue
    const e = buecher.get(buch.id) ?? { buch, units: new Set<string>() }
    for (const u of quelleUnits(q)) e.units.add(u.unit)
    buecher.set(buch.id, e)
  }
  // Vokabelweg: Lehrwerkswörter über ihren Band (steht in der Kennung) auf ihr Wort abbilden
  const weg = sicher(
    () => datenbank().prepare('SELECT reihe, daten FROM vok_laufbahn WHERE schueler_id = ?').all(ich.id) as { reihe: string; daten: string }[],
    []
  )
  const wegStaende = weg.map((r) => ({ reihe: r.reihe, st: json_(r.daten, { woerter: {}, tage: [] } as VokStand) }))
  const baende = new Map<string, Buch>()
  for (const { buch } of buecher.values()) baende.set(buch.id, buch)
  if (wegStaende.length)
    for (const liste of sicher(() => kurseDerSprachen(ich).kurse, new Map<string, VokZeile[]>()).values())
      for (const k of liste) lehrkraefte.add(k.lehrkraft_id)
  for (const id of new Set(wegStaende.flatMap((w) => Object.keys(w.st.woerter ?? {}).map(bandAusWortId)))) {
    if (!id || baende.has(id)) continue
    for (const lk of lehrkraefte) {
      const b = await buchFuer(id, lk).catch(() => null)
      if (b) {
        baende.set(id, b)
        break
      }
    }
  }
  const begriff = new Map<string, string>()
  const reiheSprache = new Map<string, string>()
  for (const buch of baende.values()) {
    reiheSprache.set(reiheVon(buch), buch.language)
    for (const a of abschnitteAus(buch)) for (const v of a.woerter) begriff.set(v.id, `${buch.language}:${normal(v.term)}`)
  }
  for (const { reihe, st } of wegStaende) {
    const sprache = reiheSprache.get(reihe)
    for (const t of st.tage ?? []) {
      tage.add(t)
      tagJe(sprache, t)
    }
    // Ohne auffindbaren Band: eigene Kennung ohne Sprache (zählt für keine Medaillenreihe – keine Phantom-Sprache)
    for (const [id, x] of Object.entries(st.woerter ?? {})) merke(begriff.get(id) ?? `§weg:${reihe}:${id}`, x)
  }
  const lehrwerk: AchEingabe['lehrwerk'] = []
  for (const { buch, units } of buecher.values()) {
    const abschnitte = abschnitteAus(buch)
    const zaehle = (woerter: Vokabel[]): { gesamt: number; gelernt: number; sicher: number } => {
      const terme = new Set(woerter.map((v) => `${buch.language}:${normal(v.term)}`))
      let gelernt = 0
      let sicherN = 0
      for (const t of terme) {
        const b = best.get(t)
        if (b?.g) gelernt++
        if (b?.s) sicherN++
      }
      return { gesamt: terme.size, gelernt, sicher: sicherN }
    }
    const alle = zaehle(abschnitte.flatMap((a) => a.woerter))
    lehrwerk.push({
      buch: buch.id,
      name: buch.name,
      gesamt: alle.gesamt,
      gelernt: alle.gelernt,
      sprache: buch.language,
      units: [...new Set(abschnitte.map((a) => a.unit))]
        .filter((u) => units.has(u))
        .map((u) => {
          const x = zaehle(abschnitte.filter((a) => a.unit === u).flatMap((a) => a.woerter))
          return { unit: u, gesamt: x.gesamt, sicher: x.sicher, gelernt: x.gelernt }
        })
    })
  }
  const werte = [...best.values()]
  return {
    woerter: { gelernt: werte.filter((b) => b.g).length, sicher: werte.filter((b) => b.s).length, langzeit: werte.filter((b) => b.f >= 6).length },
    lehrwerk,
    tage: [...tage],
    jeSprache: wortschatzJeSprache(best, tageJe),
    best
  }
}

/** Wortschatz einer Sprache für die Medaillen (12.10.2026, gestuft) */
export interface WortschatzSprache {
  erkannt: number
  frei: number
  sicher: number
  tage: Set<string>
}

/**
 * Wortschatz je Sprache (12.10.2026, gestuft): wiedererkannt, frei gewusst, sicher – jedes Wort einmal, nur
 * kennengelernte. Nur echte Sprachkürzel vor dem Begriff zählen (keine Phantom-Sprache aus dem Vokabelweg).
 */
export function wortschatzJeSprache(best: Map<string, WortBest>, tageJe: Map<string, Set<string>> = new Map()): Map<string, WortschatzSprache> {
  const jeSprache = new Map<string, WortschatzSprache>()
  const eintrag = (sprache: string): WortschatzSprache => {
    const e = jeSprache.get(sprache) ?? { erkannt: 0, frei: 0, sicher: 0, tage: new Set<string>() }
    jeSprache.set(sprache, e)
    return e
  }
  for (const [k, b] of best) {
    const i = k.indexOf(':')
    const sprache = i > 0 ? k.slice(0, i) : ''
    if (!SPRACHE.test(sprache) || !b.g) continue
    const e = eintrag(sprache)
    e.erkannt++
    if (b.frei) e.frei++
    if (b.s) e.sicher++
  }
  for (const [sprache, t] of tageJe) if (SPRACHE.test(sprache)) for (const x of t) eintrag(sprache).tage.add(x)
  return jeSprache
}

/** Sprachkürzel (en, fr, la, grc …) */
const SPRACHE = /^[a-z]{2,3}$/

/**
 * Sprachen, in denen die Person einen Kurs hat (Vokabeltrainings der eigenen Lerngruppen, auch beendete), mit dem
 * Jahrgang des neuesten Kurses mit Angabe – für die Medaillen je Sprache (10.10.2026).
 */
export function sprachKurse(ich: NutzerInfo): Map<string, number | null> {
  return kurseDerSprachen(ich).jahrgang
}

/** Wie `sprachKurse`, dazu die Kurse je Sprache (älteste zuerst) – für den Band des Schuljahres */
function kurseDerSprachen(ich: NutzerInfo): { jahrgang: Map<string, number | null>; kurse: Map<string, VokZeile[]> } {
  const jahrgang = new Map<string, number | null>()
  const kurse = new Map<string, VokZeile[]>()
  const zeilen = sicher(() => vokDb().prepare('SELECT * FROM vok_zuweisungen ORDER BY erstellt ASC').all() as unknown as VokZeile[], [])
  for (const z of zeilen) {
    const s = String(z.sprache ?? '').toLowerCase()
    if (!SPRACHE.test(s) || !sicher(() => vokIstFuer(z, ich), false)) continue
    jahrgang.set(s, sicher(() => klasseFuer(z, ich), null) ?? jahrgang.get(s) ?? null)
    kurse.set(s, [...(kurse.get(s) ?? []), z])
  }
  return { jahrgang, kurse }
}

/** Band des Schuljahres mit seinem Umfang (Jahresreihen, 10.10.2026) */
interface JahresBand {
  id: string
  name: string
  buch: Buch | null
  woerter: number | null
  units: number | null
  grammatik: number | null
  /** Formen (Katalogthemen) des Bands aus der Grammatikliste (13.10.2026) – leer: unbekannt (z. B. Latein) */
  formen?: string[]
}

/**
 * Lehrwerksband des laufenden Schuljahres einer Sprache: aus den Kursen der Person (Herkunft und Band je Abschnitt) der
 * Band zum Jahrgang, sonst der höchste; ohne Lehrwerk in den Kursen der Lehrwerk-Stand der Lerngruppe („Meine Klassen",
 * gesetzt oder automatisch erkannt). Latein: das Lehrwerk der Lerngruppe, Grammatik der Lektionen dieses Lernjahres.
 * null = kein Lehrwerk bekannt (dann gilt ein typischer Band, shared/auszeichnungen.ts `TYPISCHER_BAND`).
 */
async function jahresBand(kurse: VokZeile[], jahrgang: number | null): Promise<JahresBand | null> {
  const buecher = new Map<string, Buch & { grade?: number }>()
  for (const z of [...kurse].reverse()) {
    const q = json_(z.quelle, null as Quelle | null)
    const ids = new Set<string>([q?.lehrwerk ?? '', ...sicher(() => teileVon(z), []).map((t) => t.lehrwerk ?? '')].filter(Boolean))
    for (const id of ids) {
      if (buecher.has(id)) continue
      const b = await buchFuer(id, z.lehrkraft_id).catch(() => null)
      if (b) buecher.set(id, b as Buch & { grade?: number })
    }
  }
  const umfang = (b: Buch, latein?: string): JahresBand => {
    const lat = latein ? grammatikLatein(latein, lateinLernjahr(jahrgang)) : null
    const gb = grammatikBandZu(b.id, b.name)
    return {
      id: b.id,
      name: b.name,
      buch: b,
      woerter: bandWoerter(b),
      units: bandKapitel(b),
      grammatik: lat?.grammatik ?? (gb ? grammatikImBand(gb) : null),
      formen: gb ? grammatikFormenImBand(gb) : []
    }
  }
  const gewaehlt = bandFuerJahr([...buecher.values()], jahrgang)
  if (gewaehlt) return umfang(gewaehlt)
  // Lehrwerk-Stand der Lerngruppen (neueste Kurse zuerst)
  for (const z of [...kurse].reverse()) {
    if (!z.lerngruppe_id) continue
    const stand = sicher(() => lehrwerkStandVon(z.lerngruppe_id), null) ?? sicher(() => lehrwerkAutomatisch(z.lerngruppe_id), null)
    const name = stand?.buch ?? ''
    if (!name) continue
    const latein = lateinBuch(name)
    const treffer = (await buchNamen(z.lehrkraft_id).catch(() => [])).filter(
      (b) => normName(b.name) === normName(name) || normName(b.id).startsWith(normName(name))
    )
    const b = treffer.length ? await buchFuer(treffer.sort((a, c) => a.id.length - c.id.length)[0].id, z.lehrkraft_id).catch(() => null) : null
    if (b) return umfang(b, latein)
    const lat = latein ? grammatikLatein(latein, lateinLernjahr(jahrgang)) : null
    const gb = grammatikBandZu(name)
    return {
      id: `band:${normName(name)}`,
      name,
      buch: null,
      woerter: null,
      units: null,
      grammatik: lat?.grammatik ?? (gb ? grammatikImBand(gb) : null),
      formen: gb ? grammatikFormenImBand(gb) : []
    }
  }
  return null
}

/** Etappen im Band des Jahres: jedes Kapitel des Bands (nicht nur die freigegebenen) mit dem besten Stand je Wort */
function bandEtappen(band: JahresBand, best: Map<string, { g: boolean; s: boolean }>): number | null {
  if (!band.buch || !band.units) return null
  let n = 0
  const abschnitte = abschnitteAus(band.buch)
  for (const unit of new Set(abschnitte.map((a) => a.unit))) {
    const terme = new Set(abschnitte.filter((a) => a.unit === unit).flatMap((a) => a.woerter.map((v) => `${band.buch!.language}:${normal(v.term)}`)))
    if (!terme.size) continue
    let gelernt = 0
    let sicherN = 0
    for (const t of terme) {
      const b = best.get(t)
      if (b?.g) gelernt++
      if (b?.s) sicherN++
    }
    if (gelernt / terme.size >= 0.8 - 1e-9) n++
    if (sicherN / terme.size >= 0.8 - 1e-9) n += 2
  }
  return n
}

/** Wochenziel aus Einstellungen › Lernen (wie lernstand.ts) */
function wochenzielVon(nutzerId: string): number {
  const d = sicher(
    () =>
      json_(
        (datenbank().prepare('SELECT daten FROM nutzer_darstellung WHERE nutzer_id = ?').get(nutzerId) as { daten: string } | undefined)?.daten,
        {} as {
          wochenziel?: number
        }
      ),
    {} as { wochenziel?: number }
  )
  const z = Number(d.wochenziel)
  return Number.isFinite(z) && z >= 1 && z <= 7 ? Math.round(z) : 3
}

/** Wer gespeichert wird: Lernende ohne Vorschaukonten */
const zaehlt = (n: NutzerInfo): boolean => n.rolle === 'schueler' && n.quelle !== 'vorschau'
/**
 * Wer die Liste sieht: alle Lernenden, auch die Musterschüler-Vorschau (09.10.2026: dort stand „0 von 0") – die
 * Vorschau wird nur berechnet, nicht gespeichert, und meldet nichts als neu (sonst käme der Glückwunsch bei jedem Öffnen).
 */
const siehtListe = (n: NutzerInfo): boolean => n.rolle === 'schueler'

/** Laufende Auswertung je Person – gleichzeitige Anfragen teilen sie */
const laufend = new Map<string, Promise<Auswertung>>()

interface Auswertung {
  d: AchDaten
  katalog: Achievement[]
  /** Medaillen je Sprache: was gesammelt wurde (Sprachen mit Kurs zuerst) */
  eingaben: SprachEingabe[]
  /** Laufendes Schuljahr (Beginn-Jahr) */
  schuljahr: number
}

/**
 * Alles neu berechnen und Neues mit Zeitpunkt festhalten (nie entziehen). Erst wird gesammelt (asynchron, Lehrwerke),
 * dann in einem Zug gelesen, ergänzt und geschrieben – so gehen gleichzeitig gezählte Antworten nicht verloren.
 */
export function achievementsAuswerten(ich: NutzerInfo, jetzt = Date.now()): Promise<Auswertung> {
  const da = laufend.get(ich.id)
  if (da) return da
  const p = (async () => {
    const ws = await wortschatz(ich)
    const gr = sicher(() => grammatikFuerAchievements(ich), {
      regeln: [],
      extrasGeschafft: 0,
      tage: [] as string[],
      tageJe: {} as Record<string, string[]>,
      bank: {}
    })
    const spiele = sicher(() => gespielteSpiele(ich.id).size, 0)
    const wochenziel = wochenzielVon(ich.id)
    const { jahrgang: kurse, kurse: kurseJe } = kurseDerSprachen(ich)
    // Jahresreihen (10.10.2026): Schuljahr nach dem Schulkalender (in Browsertests mit verstellbarer Uhr), Band je Sprache
    const schuljahr = schuljahrVon(kalenderHeute())
    const baende = new Map<string, JahresBand | null>()
    for (const [s, z] of kurseJe) baende.set(s, await jahresBand(z, kurse.get(s) ?? null).catch(() => null))
    const d = achDatenLesen(ich.id)
    // Medaillen je Sprache (10.10.2026): Eingaben sammeln; Übernahme der alten Achievements vor deren Neuberechnung
    jahreUmstellen(d.ausz, schuljahr, jetzt)
    // Berichtigung (12.10.2026): die Phantom-Sprache des Vokabelwegs („lb") verschwindet ganz – ohne Kurs in dieser Sprache
    if ((d.ausz.regel ?? 0) < AUSZ_REGEL) phantomEntfernen(d, kurse)
    // Regelstand 3 (13.10.2026): die alten Grammatik-Trainings sind gelöscht – ihre Achievements fallen still weg
    if ((d.ausz.regel ?? 0) < 3) grammatikAltEntfernen(d)
    // Regelstand 4 (28.10.2026): Grammatik-Neubeginn – Aufgabenbank und Kurs-Trainings gelöscht, Grammatik-Achievements still weg
    if ((d.ausz.regel ?? 0) < 4) grammatikAltEntfernen(d)
    const eingaben = sprachEingaben(kurse, ws, gr, d, schuljahr, baende)
    const frischUebernommen = !d.uebernommen
    if (!d.uebernommen) uebernehmen(d, eingaben, spiele, jetzt, schuljahr)
    // Einmal still auf die neue Regel berichtigen (12.10.2026, shared/auszeichnungen.ts `berichtigen`) – auch gleich nach
    // einer Übernahme: Übernommenes bleibt nur, soweit es nach der neuen Regel ebenfalls erreicht wäre
    if (berichtigen(d.ausz, eingaben, jetzt, frischUebernommen && Boolean(d.uebernommen) && d.uebernommen !== '-'))
      d.offenAusz = offenBerichtigt(d.ausz, d.offenAusz)
    rundeAbschliessen(d, jetzt)
    d.tage = tageVereinen(d.tage, [...ws.tage, ...gr.tage])
    for (const r of gr.regeln) if (r.schwaeche && !d.warSchwaeche.includes(r.schluessel)) d.warSchwaeche.push(r.schluessel)
    const katalog = berechneAchievements({
      tage: d.tage,
      wochenziel,
      woerter: ws.woerter,
      lehrwerk: ws.lehrwerk,
      regeln: gr.regeln,
      warSchwaeche: d.warSchwaeche,
      extrasGeschafft: gr.extrasGeschafft,
      spiele,
      zaehler: d.zaehler
    })
    for (const a of katalog)
      if (a.erreicht && !d.erreicht[a.id]) {
        d.erreicht[a.id] = { am: jetzt, titel: a.titel, text: a.text, gruppe: a.gruppe, medaille: a.medaille }
        d.offen.push(a.id)
      }
    const neu = fortschreiben(d.ausz, eingaben, jetzt)
    d.offenAusz = [...d.offenAusz, ...neu].slice(-30)
    if (zaehlt(ich)) achDatenSchreiben(ich.id, d)
    return { d, katalog, eingaben, schuljahr }
  })().finally(() => laufend.delete(ich.id))
  laufend.set(ich.id, p)
  return p
}

/** Je Sprache die Eingabe für die Medaillen */
function sprachEingaben(
  kurse: Map<string, number | null>,
  ws: Awaited<ReturnType<typeof wortschatz>>,
  gr: {
    regeln: { sicher: boolean; geuebt?: boolean; sprache?: string }[]
    tageJe?: Record<string, string[]>
    bank?: Record<string, { formen: Record<string, string>; geloest: Record<string, number> }>
  },
  d: AchDaten,
  schuljahr = schuljahrVon(kalenderHeute()),
  baende: Map<string, JahresBand | null> = new Map()
): SprachEingabe[] {
  const rahmen = schuljahrRahmen(schuljahr)
  const sprachen = new Set<string>(kurse.keys())
  for (const s of [...ws.jeSprache.keys(), ...Object.keys(d.je), ...Object.keys(d.ausz.medaillen), ...gr.regeln.map((r) => r.sprache ?? '')])
    if (SPRACHE.test(s)) sprachen.add(s)
  return [...sprachen]
    .sort((a, b) => Number(kurse.has(b)) - Number(kurse.has(a)) || sprachName(a).localeCompare(sprachName(b), 'de'))
    .map((s) => {
      const w = ws.jeSprache.get(s)
      // Grammatik (12.10.2026): „geübt" erst mit einer richtigen Aufgabe; Zähler höchstens so groß wie der Nenner (Formen
      // des Bands) – Themen aus anderen Bänden oder feiner geteilte Regeln heben die Punkte nicht über das Mögliche
      const regeln = gr.regeln.filter((r) => r.sprache === s && r.geuebt !== false)
      const tage = new Set<string>([...(w?.tage ?? []), ...(gr.tageJe?.[s] ?? []), ...(d.je[s]?.tage ?? [])])
      const jahrgang = kurse.get(s) ?? null
      const band = baende.get(s) ?? null
      const deckel = band?.grammatik ?? Infinity
      const grundlage: JahresGrundlage = {
        jahrgang,
        band: band ? { id: band.id, name: band.name } : null,
        woerter: band?.woerter ?? null,
        grammatik: band?.grammatik ?? null,
        units: band?.units ?? null,
        schultage: rahmen.schultage
      }
      return {
        sprache: s,
        jahrgang,
        jahr: { schuljahr, grundlage, tageImJahr: tageImRahmen(tage, rahmen), bandEtappen: band ? bandEtappen(band, ws.best) : null },
        woerterErkannt: w?.erkannt ?? 0,
        woerterFrei: w?.frei ?? 0,
        woerterSicher: w?.sicher ?? 0,
        regelnGeuebt: Math.min(deckel, regeln.length),
        regelnSicher: Math.min(deckel, regeln.filter((r) => r.sicher).length),
        grammatikProzent: grammatikProzent(gr.bank?.[s], band, s),
        tage: tage.size,
        units: ws.lehrwerk.filter((b) => b.sprache === s).flatMap((b) => b.units.map((u) => ({ gesamt: u.gesamt, gelernt: u.gelernt ?? 0, sicher: u.sicher }))),
        zaehler: d.je[s]?.z ?? {}
      }
    })
}

/** Alte Grammatik-Achievements (Regeln geübt/sicher, Schwäche → Stärke, Extras) samt gemerkter Schwächen entfernen */
function grammatikAltEntfernen(d: AchDaten): void {
  for (const [id, e] of Object.entries(d.erreicht)) if (e.gruppe === 'grammatik') delete d.erreicht[id]
  d.offen = d.offen.filter((id) => d.erreicht[id])
  d.warSchwaeche = []
}

/**
 * Grammatik in Prozent des ganzen Bands (13.10.2026, Entscheidung der Lehrkraft): zur Hälfte die sicheren Formen (von
 * allen Formen des Bands), zur Hälfte die richtig gelösten Kern-Aufgaben (von allen hinterlegten Kern-Aufgaben zu diesen
 * Formen). Ohne Formenliste des Bands (Latein, unbekannter Band): die Formen, die der Person zugewiesen sind, mindestens
 * so viele wie der Band Grammatikthemen hat.
 *
 * Nachweis statt Vollständigkeit (20.10.2026, Entscheidung der Lehrkraft: „nicht erst gemeistert, wenn alle Übungen
 * erledigt sind"): Eine sichere Form zählt auch bei den Kern-Aufgaben voll – „sicher" verlangt je Teilbereich in
 * Erkennen, Bilden und Anwenden je mindestens 5 Übungen mit 80 % beim ersten Versuch richtig (shared/grammatikSicher.ts),
 * das ist der Nachweis. Meister (100 %) = alle Formen des Bands sicher, nicht jede hinterlegte Aufgabe gelöst.
 */
export function grammatikProzent(
  b: { formen: Record<string, string>; geloest: Record<string, number> } | undefined,
  band: { formen?: string[]; grammatik: number | null } | null,
  sprache: string,
  kernJeForm: (sprache: string) => Record<string, number> = (x) => sicher(() => bankKernJeForm(x), {})
): number {
  if (!b) return 0
  const bandFormen = band?.formen ?? []
  const formen = bandFormen.length ? bandFormen : Object.keys(b.formen)
  const nenner = bandFormen.length ? bandFormen.length : Math.max(formen.length, band?.grammatik ?? 0)
  if (!nenner) return 0
  const sichere = formen.filter((f) => b.formen[f] === 'sicher').length
  const kern = kernJeForm(sprache)
  const gesamt = formen.reduce((n, f) => n + (kern[f] ?? 0), 0)
  const geloest = formen.reduce((n, f) => n + (b.formen[f] === 'sicher' ? kern[f] ?? 0 : Math.min(kern[f] ?? 0, b.geloest[f] ?? 0)), 0)
  const anteil = 0.5 * (sichere / nenner) + 0.5 * (gesamt ? geloest / gesamt : 0)
  return Math.max(0, Math.min(100, Math.floor(anteil * 100 + 1e-9)))
}

/**
 * Phantom-Sprache „lb" (12.10.2026): Wörter des Vokabelwegs ohne geladenen Band liefen unter der Kennung „lb:§lb:…" und
 * öffneten eine eigene Medaillenreihe. Ohne Kurs in dieser Sprache wird sie samt Zählern einmal entfernt.
 */
function phantomEntfernen(d: AchDaten, kurse: Map<string, number | null>): void {
  for (const s of ['lb']) {
    if (kurse.has(s)) continue
    delete d.ausz.medaillen[s]
    delete d.ausz.titel[s]
    if (d.ausz.jahre) delete d.ausz.jahre[s]
    delete d.je[s]
    d.offenAusz = d.offenAusz.filter((n) => n.sprache !== s)
    if (d.titelWahl.anzeige && typeof d.titelWahl.anzeige === 'object' && d.titelWahl.anzeige.sprache === s) d.titelWahl.anzeige = undefined
  }
}

/**
 * Einmalige Übernahme (10.10.2026): Wer schon alte Achievements hat, bekommt sie als Medaillen in der Hauptsprache
 * (die alten galten für alle Sprachen zusammen), dazu die alten Zähler als Startwerte – abzüglich dessen, was seit der
 * Umstellung schon je Sprache gezählt wurde. Ohne Sprache wird gewartet, bis eine da ist.
 */
function uebernehmen(d: AchDaten, eingaben: SprachEingabe[], spiele: number, jetzt: number, schuljahr: number): void {
  if (!Object.keys(d.erreicht).length) {
    d.uebernommen = '-'
    return
  }
  const h = hauptsprache(eingaben)
  if (!h) return
  const schon = Object.values(d.je).reduce(
    (a, e) => ({
      rekorde: a.rekorde + (e.z?.rekorde ?? 0),
      hoeren: a.hoeren + (e.z?.hoeren ?? 0),
      zusammenRunden: a.zusammenRunden + (e.z?.zusammenRunden ?? 0),
      teamZiele: a.teamZiele + (e.z?.teamZiele ?? 0)
    }),
    { rekorde: 0, hoeren: 0, zusammenRunden: 0, teamZiele: 0 }
  )
  const alt = zaehlerAusAlt(d.zaehler, spiele)
  const e = (d.je[h] ??= { z: LEERE_SPRACH_ZAEHLER(), tage: [] })
  e.z = { ...LEERE_SPRACH_ZAEHLER(), ...e.z }
  e.z.spielrunden += alt.spielrunden
  e.z.rekorde += Math.max(0, alt.rekorde - schon.rekorde)
  e.z.hoeren += Math.max(0, alt.hoeren - schon.hoeren)
  e.z.zusammenRunden += Math.max(0, alt.zusammenRunden - schon.zusammenRunden)
  e.z.teamZiele += Math.max(0, alt.teamZiele - schon.teamZiele)
  const ein = eingaben.find((x) => x.sprache === h)
  if (ein) ein.zaehler = e.z
  uebernahmeAnwenden(d.ausz, d.erreicht, h, jetzt, schuljahr)
  d.uebernommen = h
}

/** Text eines neuen Medaillen- oder Titel-Ereignisses für den Glückwunsch */
function auszText(n: AuszNeu, form: TitelForm | undefined): { art: 'medaille' | 'titel'; sprache: string; stufe: number; titel: string; text: string } {
  if (n.art === 'titel')
    return {
      art: 'titel',
      sprache: n.sprache,
      stufe: n.stufe,
      titel: `Neuer Titel in ${sprachName(n.sprache)}`,
      text: titelText(n.sprache, n.stufe, form) ?? ''
    }
  // Jahrestitel (10.10.2026): wie ein Titel gemeldet, mit dem Schuljahr
  if (n.art === 'jahrestitel')
    return {
      art: 'titel',
      sprache: n.sprache,
      stufe: n.stufe,
      titel: `Jahrestitel ${schuljahrText(n.schuljahr)} in ${sprachName(n.sprache)}`,
      text: jahresTitelText(n.sprache, n.stufe, form, n.jahrgang, n.schuljahr) ?? ''
    }
  const k = KATEGORIEN.find((x) => x.id === n.kategorie)
  return {
    art: 'medaille',
    sprache: n.sprache,
    stufe: n.stufe,
    titel: `${stufenName(n.stufe)} in ${sprachName(n.sprache)}`,
    text: `${k?.name ?? ''}${n.schuljahr ? ` · ${jahresLabel(n.jahrgang ?? null, n.schuljahr)}` : ''}`
  }
}

/** Woraus die Schwellen des Jahres stammen – für die Zeile über den Medaillen */
function grundlageSicht(js: JahrStand): Record<string, unknown> {
  const g = js.grundlage
  return {
    band: g?.band?.name ?? null,
    woerter: g?.woerter ?? null,
    grammatik: g?.grammatik ?? null,
    units: g?.units ?? null,
    schultage: g?.schultage ?? null,
    // Ohne bekannten Umfang: typischer Band (shared/auszeichnungen.ts `TYPISCHER_BAND`)
    typisch: TYPISCHER_BAND
  }
}

/** Frühere Schuljahre einer Sprache: erreichte Medaillen mit Jahr und Jahrestitel (neueste zuerst) */
function fruehereJahre(ausz: AuszStand, sprache: string, schuljahr: number, form: TitelForm | undefined): Record<string, unknown>[] {
  return Object.entries(ausz.jahre?.[sprache] ?? {})
    .map(([j, js]) => [Number(j), js] as const)
    .filter(([j, js]) => j < schuljahr && jahresPunkte(js) > 0)
    .sort((a, b) => b[0] - a[0])
    .map(([j, js]) => ({
      schuljahr: j,
      label: jahresLabel(js.jahrgang, j),
      punkte: jahresPunkte(js),
      medaillen: KATEGORIEN.filter((k) => (js.medaillen[k.id]?.stufe ?? 0) >= 1).map((k) => ({
        kategorie: k.id,
        name: k.name,
        stufe: js.medaillen[k.id]!.stufe,
        am: js.medaillen[k.id]!.am
      })),
      jahrestitel: js.titel ? jahresTitelText(sprache, js.titel.stufe, form, js.jahrgang, j) : null,
      jahrestitelStufe: js.titel?.stufe ?? 0
    }))
}

/** Was die Seite „Medaillen und Titel" braucht */
function auszeichnungenSicht(a: Auswertung): Record<string, unknown> {
  const { d, eingaben, schuljahr } = a
  const form = d.titelWahl.form
  const sprachen = eingaben.map((e) => {
    // Jahresreihe des laufenden Schuljahres (in der Vorschau nicht gespeichert, aber in `d` fortgeschrieben)
    const js = d.ausz.jahre?.[e.sprache]?.[String(schuljahr)]
    const k = e.jahr
    const m0 = js && k ? jahresMedaillen(js, jahresWerte(sprachWerte(e), js.start, k)) : medaillenMit({}, {})
    // Schwellen aller Stufen (10.10.2026): das Medaillen-Raster nennt auch für spätere Stufen die Zahl
    const sw = js ? schwellenVon(js) : {}
    const m = m0.map((x) => ({ ...x, schwellen: sw[x.kategorie]?.length === 6 ? sw[x.kategorie] : null }))
    const stufe = d.ausz.titel[e.sprache]?.stufe ?? 0
    const jt = js?.titel?.stufe ?? 0
    const jahrgang = js?.jahrgang ?? e.jahrgang
    return {
      sprache: e.sprache,
      name: sprachName(e.sprache),
      jahrgang,
      band: jahrgangsBand(jahrgang).name,
      // Jahresreihe (10.10.2026)
      schuljahr,
      schuljahrText: schuljahrText(schuljahr),
      jahr: jahresLabel(jahrgang, schuljahr),
      grundlage: js ? grundlageSicht(js) : null,
      punkte: punkteVon(d.ausz, e.sprache),
      punkteJahr: jahresPunkte(js),
      medaillen: m,
      jahrestitel: {
        stufe: jt,
        text: jahresTitelText(e.sprache, jt, form, jahrgang, schuljahr),
        naechsteAb: jt < TITEL_AB.length ? TITEL_AB[jt] : null,
        naechster: jt < TITEL_AB.length ? jahresTitelText(e.sprache, jt + 1, form, jahrgang, schuljahr) : null
      },
      frueher: fruehereJahre(d.ausz, e.sprache, schuljahr, form),
      titel: {
        stufe,
        text: titelText(e.sprache, stufe, form),
        am: d.ausz.titel[e.sprache]?.am ?? null,
        naechsteAb: stufe < TITEL_AB_GESAMT.length ? TITEL_AB_GESAMT[stufe] : null,
        leiter: titelLeiter(e.sprache).map((x, i) => ({ stufe: i + 1, ab: TITEL_AB_GESAMT[i], ...x }))
      },
      // Sammlung (10.10.2026): alle Bilder dieser Sprache, gesperrt oder frei
      sammlung: bilderFuerSprache(e.sprache).map((b) => ({
        id: b.id,
        art: b.art,
        name: b.name,
        wie: b.wie,
        stufe: b.stufe,
        frei: freigeschaltetIn(d.ausz, e.sprache, b.id)
      }))
    }
  })
  return { sprachen, ...titelKurz(d) }
}

/** Profilbild aus der Darstellung – nur, wenn es (noch) freigeschaltet ist */
function avatarVon(nutzerId: string, ausz: AchDaten['ausz']): string | null {
  const d = sicher(
    () =>
      json_(
        (datenbank().prepare('SELECT daten FROM nutzer_darstellung WHERE nutzer_id = ?').get(nutzerId) as { daten: string } | undefined)?.daten,
        {} as { avatar?: unknown }
      ),
    {} as { avatar?: unknown }
  )
  return typeof d.avatar === 'string' && d.avatar && freigeschaltet(ausz, d.avatar) ? d.avatar : null
}

const profile = new Map<string, { t: number; v: { titel: string | null; avatar: string | null } }>()

/**
 * Titel und Profilbild einer Person im Spielraum einer Sprache (10.10.2026): der Titel dieser Sprache (der gewählte,
 * wenn er aus ihr stammt, sonst der höchste) – nichts, wenn die Person „keinen Titel zeigen" gewählt hat.
 * Kurz zwischengespeichert, die Lobby fragt oft.
 */
export function profilFuer(nutzerId: string, sprache: string, jetzt = Date.now()): { titel: string | null; avatar: string | null } {
  const k = `${nutzerId}|${sprache}`
  const c = profile.get(k)
  if (c && jetzt - c.t < 20_000) return c.v
  const { ausz, titelWahl } = auszeichnungenVon(nutzerId)
  const v = { titel: titelFuerSprache(sprache, ausz.titel[sprache]?.stufe ?? 0, titelWahl), avatar: avatarVon(nutzerId, ausz) }
  profile.set(k, { t: jetzt, v })
  if (profile.size > 2000) profile.clear()
  return v
}

/**
 * Für die Lehrkraft (Meine Klassen, 10.10.2026): Medaillen, Titel und Profilbild in der Sprache der Lerngruppe – als
 * Gesprächsanlass, nicht als Rangliste. Der Titel steht in der gewählten Form (ohne Wahl neutral); hat die Person
 * „Keinen Titel zeigen" gewählt, sieht auch die Lehrkraft keinen (Entscheidung der Lehrkraft, 10.10.2026).
 */
export function auszeichnungFuerLehrkraft(
  nutzerId: string,
  sprache: string
): {
  titel: string | null
  titelStufe: number
  punkte: number
  avatar: string | null
  medaillen: { kategorie: string; stufe: number; wert?: number; schwellen?: number[]; am?: number }[]
  /** Jahresreihe (10.10.2026): die Medaillen oben sind die des laufenden Schuljahres */
  schuljahr: string
  jahr: string
  punkteJahr: number
} {
  const { ausz, titelWahl } = auszeichnungenVon(nutzerId)
  const sj = schuljahrVon(kalenderHeute())
  // Vor der Umstellung (seitdem nichts geöffnet): wie die Wartung – Bisheriges gehört zum laufenden Jahr (nur gelesen)
  jahreUmstellen(ausz, sj, Date.now())
  const js = ausz.jahre?.[sprache]?.[String(sj)]
  const stufe = ausz.titel[sprache]?.stufe ?? 0
  return {
    titel: titelWahl.anzeige === 'aus' ? null : titelText(sprache, stufe, titelWahl.form),
    titelStufe: stufe,
    punkte: punkteVon(ausz, sprache),
    avatar: avatarVon(nutzerId, ausz),
    // Für das Medaillen-Fenster in „Meine Klassen" (12.10.2026): aktueller Wert, Schwellen und Datum je Kategorie
    medaillen: KATEGORIEN.map((k) => ({
      kategorie: k.id,
      stufe: js?.medaillen[k.id]?.stufe ?? 0,
      // Gezählt wird der Zuwachs seit Beginn der Reihe (zuletzt − start)
      ...(typeof js?.zuletzt?.[k.id] === 'number' ? { wert: Math.max(0, js.zuletzt[k.id]! - (js.start?.[k.id] ?? 0)) } : {}),
      ...(js?.schwellen?.[k.id]?.length ? { schwellen: js.schwellen[k.id] } : {}),
      ...(js?.medaillen[k.id]?.am ? { am: js.medaillen[k.id]!.am } : {})
    })),
    schuljahr: schuljahrText(sj),
    jahr: jahresLabel(js?.jahrgang ?? null, sj),
    punkteJahr: jahresPunkte(js)
  }
}

/** Bild ausliefern: Ersatz aus resources/auszeichnungen (nur freigeschaltete Ansicht), sonst der Platzhalter */
function bildAusliefern(res: Parameters<typeof json>[0], id: string, gesperrt: boolean): void {
  if (!gesperrt)
    for (const [endung, typ] of [
      ['svg', 'image/svg+xml'],
      ['png', 'image/png']
    ] as const) {
      const pfad = join(RESSOURCEN, 'auszeichnungen', `${id}.${endung}`)
      if (existsSync(pfad)) {
        res.writeHead(200, { 'content-type': typ, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' })
        res.end(readFileSync(pfad))
        return
      }
    }
  res.writeHead(200, {
    'content-type': 'image/svg+xml; charset=utf-8',
    'cache-control': 'private, max-age=86400',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'"
  })
  res.end(bildSvg(id, gesperrt) ?? '')
}

/** Angezeigter Titel und ob die Form noch gewählt werden sollte */
function titelKurz(d: AchDaten): {
  wahl: TitelWahl
  anzeige: ReturnType<typeof angezeigterTitel>
  formOffen: boolean
  /** Formen des höchsten erreichten Titels – Beispiel für die Wahl der Form */
  beispiel: { m: string; w: string; n: string } | null
} {
  const erreicht = Object.fromEntries(Object.entries(d.ausz.titel).map(([s, t]) => [s, { stufe: t.stufe, punkte: punkteVon(d.ausz, s) }]))
  // Gefragt wird beim ersten Titel – auch wenn er selbst in allen Formen gleich lautet (Traveller), dann mit dem Beispiel
  // der ersten Stufe, deren Formen sich unterscheiden (Sir / Dame / Knight)
  const formOffen = !d.titelWahl.form && Object.entries(d.ausz.titel).some(([s, t]) => t.stufe >= 1 && titelLeiter(s).some((_, i) => hatFormen(s, i + 1)))
  const hoechster = Object.entries(d.ausz.titel).sort((a, b) => b[1].stufe - a[1].stufe)[0]
  const leiter = hoechster ? titelLeiter(hoechster[0]) : []
  const x = hoechster
    ? leiter.slice(hoechster[1].stufe - 1).find((_, i) => hatFormen(hoechster[0], hoechster[1].stufe + i)) ?? leiter[hoechster[1].stufe - 1]
    : undefined
  return { wahl: d.titelWahl, anzeige: angezeigterTitel(erreicht, d.titelWahl), formOffen, beispiel: x ? { m: x.m, w: x.w, n: x.n } : null }
}

/** Eingabe der Wahl prüfen – null, wenn etwas nicht passt */
function wahlAus(k0: Record<string, unknown>, d: AchDaten): TitelWahl | null {
  const wahl: TitelWahl = {}
  if ('form' in k0) {
    if (k0.form !== 'm' && k0.form !== 'w' && k0.form !== 'n') return null
    wahl.form = k0.form
  }
  if ('anzeige' in k0) {
    const x = k0.anzeige
    if (x === 'aus') wahl.anzeige = 'aus'
    else if (x === null) wahl.anzeige = undefined
    else if (x && typeof x === 'object') {
      const sprache = String((x as Record<string, unknown>).sprache ?? '')
      const stufe = Math.floor(Number((x as Record<string, unknown>).stufe))
      // Nur ein erreichter Titel lässt sich zeigen
      if (!SPRACHE.test(sprache) || !(stufe >= 1) || stufe > (d.ausz.titel[sprache]?.stufe ?? 0)) return null
      wahl.anzeige = { sprache, stufe }
    } else return null
  }
  return wahl
}

type Eintrag = Erreicht & { id: string }
const eintraege = (d: AchDaten, ids: string[]): Eintrag[] => ids.filter((id) => d.erreicht[id]).map((id) => ({ id, ...d.erreicht[id] }))

/** Gemeldete aus „offen" streichen (frisch gelesen, damit nichts anderes überschrieben wird) */
function alsGemeldet(ich: NutzerInfo, ids: string[], auszeichnungen = 0): void {
  if ((!ids.length && !auszeichnungen) || !zaehlt(ich)) return
  const d = achDatenLesen(ich.id)
  d.offen = d.offen.filter((x) => !ids.includes(x))
  d.offenAusz = d.offenAusz.slice(auszeichnungen)
  achDatenSchreiben(ich.id, d)
}

/** Medaillen und Titel (10.10.2026) */
async function auszeichnungenRoute({ req, res, url, sitzung, koerper }: Anfrage): Promise<boolean> {
  if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
  const ich = sitzung.nutzer
  // Bilder (Platzhalter oder Ersatz) – für alle Angemeldeten (auch die Lehrkraft sieht Profilbilder)
  if (url.pathname.startsWith('/s/api/auszeichnungen/bild/')) {
    if (req.method !== 'GET') return json(res, 405, { fehler: 'Nur lesen.' }), true
    const id = decodeURIComponent(url.pathname.slice('/s/api/auszeichnungen/bild/'.length)).replace(/\.svg$/, '')
    if (!bildInfo(id)) return json(res, 404, { fehler: 'Unbekanntes Bild.' }), true
    bildAusliefern(res, id, url.searchParams.get('gesperrt') === '1')
    return true
  }
  if (url.pathname === '/s/api/auszeichnungen' || url.pathname === '/s/api/auszeichnungen/titel') {
    if (req.method !== 'GET') return json(res, 405, { fehler: 'Nur lesen.' }), true
    if (!siehtListe(ich)) return json(res, 200, { sprachen: [], wahl: {}, anzeige: null, formOffen: false }), true
    if (url.pathname.endsWith('/titel')) {
      // Startseite: nur Gespeichertes – gerechnet wird, wenn noch nie gerechnet wurde (und immer in der Vorschau)
      const d0 = achDatenLesen(ich.id)
      const d = d0.uebernommen && zaehlt(ich) ? d0 : (await achievementsAuswerten(ich)).d
      return json(res, 200, { ...titelKurz(d), avatar: avatarVon(ich.id, d.ausz) }), true
    }
    const a = await achievementsAuswerten(ich)
    return json(res, 200, { ...auszeichnungenSicht(a), avatar: avatarVon(ich.id, a.d.ausz) }), true
  }
  if (url.pathname === '/s/api/auszeichnungen/wahl') {
    if (req.method !== 'POST') return json(res, 405, { fehler: 'Nicht erlaubt.' }), true
    if (typeof req.headers['x-schulapps-token'] !== 'string') return json(res, 403, { fehler: 'Nur aus der App.' }), true
    if (!siehtListe(ich)) return json(res, 403, { fehler: 'Nur für Lernende.' }), true
    const d = achDatenLesen(ich.id)
    const wahl = wahlAus(((await koerper()) ?? {}) as Record<string, unknown>, d)
    if (!wahl) return json(res, 400, { fehler: 'Diese Auswahl gibt es nicht.' }), true
    d.titelWahl = titelWahlSetzen(ich, wahl)
    return json(res, 200, { ...titelKurz(d), avatar: avatarVon(ich.id, d.ausz) }), true
  }
  return json(res, 404, { fehler: 'Unbekannt.' }), true
}

/**
 * Eine Figur im Konto für alle Spiele (Spiele-Grafik, 22.12.2026): GET → { figur, figuren } (Figuren des eigenen
 * Jahrgangsbands), POST { figur } wählt. Dieselbe Figur wie in den Klassenspielen (bossFigur). Gäste und Vorschau: ohne.
 */
async function figurRoute(k: Anfrage): Promise<boolean> {
  const { req, res, sitzung } = k
  if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
  const ich = sitzung.nutzer
  const jahrgang = ich.gruppen.map((g) => jahrgangAus(g.name)).find((j) => j && j >= 1 && j <= 13) ?? null
  const figuren = figurenFuer(jahrgang).map((f) => f.id)
  if (req.method === 'GET') return json(res, 200, { figur: zaehlt(ich) ? bossDatenVon(ich).figur : null, figuren: zaehlt(ich) ? figuren : [] }), true
  if (req.method !== 'POST') return json(res, 405, { fehler: 'Nicht erlaubt.' }), true
  if (typeof req.headers['x-schulapps-token'] !== 'string') return json(res, 403, { fehler: 'Nur aus der App.' }), true
  if (!zaehlt(ich)) return json(res, 403, { fehler: 'Nur mit eigenem Schülerkonto.' }), true
  const figur = String(((await k.koerper()) as Record<string, unknown> | null)?.figur ?? '').slice(0, 40)
  if (!figuren.includes(figur)) return json(res, 400, { fehler: 'Diese Figur gibt es nicht.' }), true
  bossFigurMerken(ich, figur)
  return json(res, 200, { figur }), true
}

export function achievementsRoute(): (k: Anfrage) => Promise<boolean> {
  return async (k) => {
    const { req, res, url, sitzung } = k
    if (url.pathname.startsWith('/s/api/auszeichnungen')) return auszeichnungenRoute(k)
    if (url.pathname === '/s/api/figur') return figurRoute(k)
    if (url.pathname !== '/s/api/achievements' && url.pathname !== '/s/api/achievements/neu') return false
    if (req.method !== 'GET') return json(res, 405, { fehler: 'Nur lesen.' }), true
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    const ich = sitzung.nutzer
    if (!siehtListe(ich) || (!zaehlt(ich) && url.pathname.endsWith('/neu')))
      return (
        json(
          res,
          200,
          url.pathname.endsWith('/neu')
            ? { neu: [], auszeichnungen: [] }
            : { alle: [], erreicht: [], verborgen: 0, gruppen: ACH_GRUPPEN, neu: [], lernende: 0, platz: null }
        ),
        true
      )
    const { d, katalog } = await achievementsAuswerten(ich)
    const offen = zaehlt(ich) ? [...d.offen] : []
    // Neue Medaillen und Titel (10.10.2026) meldet nur der Glückwunsch
    const offenAusz = zaehlt(ich) && url.pathname.endsWith('/neu') ? [...d.offenAusz] : []
    alsGemeldet(ich, offen, offenAusz.length)
    if (url.pathname.endsWith('/neu'))
      return json(res, 200, { neu: eintraege(d, offen), auszeichnungen: offenAusz.map((n) => auszText(n, d.titelWahl.form)), ...titelKurz(d) }), true
    const reihenfolge = ACH_GRUPPEN.map((g) => g.id)
    const erreicht = eintraege(d, Object.keys(d.erreicht)).sort(
      (a, b) => reihenfolge.indexOf(a.gruppe) - reihenfolge.indexOf(b.gruppe) || b.am - a.am || a.titel.localeCompare(b.titel, 'de')
    )
    // Alle mit Fortschritt (09.10.2026); geheime nur als Zahl, bis sie erreicht sind
    const schule = schulAnteile()
    const { liste, verborgen } = achievementSicht(katalog, d.erreicht, schule.anteile)
    return (
      json(res, 200, {
        alle: liste,
        erreicht,
        verborgen,
        gruppen: ACH_GRUPPEN,
        neu: offen,
        // Zahl der Lernenden im Schulvergleich nur, wenn Anteile gezeigt werden
        lernende: schule.anteile ? schule.lernende : 0,
        platz: klassenPlatz(ich)
      }),
      true
    )
  }
}

/**
 * Stille Berichtigung für alle (12.10.2026, Befund der Lehrkraft: Erin W. hatte nach dem Update noch alle Medaillen): Die
 * Berichtigung lief nur, wenn das Kind selbst die App öffnet. Jetzt wertet der Server beim Start jede Person mit älterem
 * Regelstand einmal aus – nacheinander, im Hintergrund. Das Protokoll nennt nur Zahlen.
 */
export async function alleBerichtigen(): Promise<number> {
  const d = datenbank()
  if (!d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'achievements'").get()) return 0
  let n = 0
  for (const z of d.prepare('SELECT nutzer_id, daten FROM achievements').all() as { nutzer_id: string; daten: string }[]) {
    let regel = 0
    try {
      regel = Number((JSON.parse(z.daten) as { ausz?: { regel?: number } })?.ausz?.regel ?? 0)
    } catch {
      continue
    }
    if (regel >= AUSZ_REGEL) continue
    const nutzer = nutzerNachId(z.nutzer_id)
    if (!nutzer || nutzer.rolle !== 'schueler') continue
    try {
      await achievementsAuswerten(nutzer)
      n++
    } catch {
      // eine Person ohne lesbare Daten hält die anderen nicht auf
    }
  }
  if (n) protokolliereServer('achievements', `Medaillen nach neuer Regel berichtigt: ${n} Lernende`)
  return n
}
