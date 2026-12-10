/**
 * Materialübersicht wie der Windows-Explorer (03.12.2026, Wunsch der Lehrkraft; Etappe 1, Entscheidungen abgestimmt):
 *
 *  - EIN Ordnerbaum für alle Programme (die Themenbereiche, shared/themen.ts), je Programm gefiltert – Schalter
 *    „nur <Art>" | „alle Materialien" wie bisher.
 *  - Oberste Ebene: die Fächer (wie Laufwerke), darunter freie Ordner beliebiger Tiefe. Die Lehrplan-Automatik
 *    bleibt (abgleichen beim Laden, Fach-Menü, Vorschläge).
 *  - PC/iPad quer: Baum links, Inhalt rechts, Adresszeile, Ansicht Details-Liste oder große Symbole. Schmale
 *    Fenster: nur der Inhalt, Ordner zum Hineintippen.
 *  - Verhalten: Klick wählt, Doppelklick (am Finger: Tippen) öffnet; Strg/Umschalt-Klick, Strg+A; Rechtsklick
 *    (am Finger: lang drücken) öffnet das Kontextmenü; F2 umbenennen, Entf löschen, Enter öffnen, Pfeiltasten,
 *    Rücktaste = eine Ebene hoch; Strg+X/C/V (explorerAblage.ts); Ziehen auf Ordner, Baum und Adresszeile.
 *
 * Papierkorb und Verknüpfungen folgen in Etappe 4, weitere Programme (Rückmeldung, Reihen, Freigaben, Elternbriefe)
 * in Etappe 2, die Fachschaft als eigener Zweig in Etappe 3.
 */
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Group,
  Image,
  Menu,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import {
  IconArrowLeft,
  IconArrowUp,
  IconChevronRight,
  IconClipboard,
  IconCopy,
  IconCut,
  IconDots,
  IconFilePlus,
  IconFolderOpen,
  IconFolderPlus,
  IconFolderShare,
  IconLayoutGrid,
  IconLink,
  IconLinkOff,
  IconList,
  IconFolder,
  IconUsersGroup,
  IconMail,
  IconPencil,
  IconRoute,
  IconShare,
  IconRestore,
  IconTrash,
  IconTrashX,
  IconWand
} from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import type { Themenbereich } from '@shared/themen'
import type { PapierkorbEintrag } from '@shared/apiShape'
import { bereicheMitInhalt, kinderVon, materialSchluessel, nachfahrenVon, pfadVon } from '@shared/themen'
import { istReiheMaterial } from '@shared/reiheMaterial'
import { modules } from '../../../modules/registry'
import { fachAnzeige, ladeMaterialien, type Material } from '../../../shell/materialien'
import { artFarbe } from '../../materialart'
import { neuAnlegen, openDocument } from '../../navigation'
import { setzeFachVorgabe } from '../../fachVorgabe'
import { appFreigegeben, aufServer, nurPcNetz } from '../../plattform'
import { holen } from '../../../modules/onlinetest/serverApi'
import { elternBaum, kommtInPapierkorb, SONDER_NAME, sonderHoch, sonderPfad, sonderTeile, type Brief } from './explorerSonder'
import { useReiheZuordnung } from '../../reiheZuordnung'
import { offenLesen, offenMerken } from '../../sitzung'
import { chronologisch, zeitpunktVon } from '../../themenChronologie'
import {
  abgleichen,
  bereichAnlegen,
  bereichLoeschen,
  bereichUmbenennen,
  bereichUmhaengen,
  ladeThemen,
  neuImBereich,
  reihenfolgeSetzen,
  useThemen,
  verknuepfen,
  verschieben
} from '../../themenbereiche'
import { SORTIERUNGEN, schluesselVon, sortiere, umstellen, type Sortierung } from '../../themenVorschlag'
import { useSichtbareProgramme } from '../../../shell/programme'
import { notifyError, notifySuccess } from '../../util'
import type { Bibliothek, BibliotheksEintrag } from '../Bibliothek'
import { FachOrdnerSymbol, FachPunkt } from '../FachFarbe'
import { fachschaftKopieren, freigabeOeffnen, TeilenMenuePunkt, useFachschaftEintraege, useFachschaftTreffer, type Freigabe as FachFreigabe } from '../Fachordner'
import { BereichVerschiebenDialog, FachMenue, useBandKlassen, VerschiebenDialog, VorschlagHinweis } from '../Themenbereiche'
import { ansichtLesen, ansichtMerken, materialKopieren, useExplorerAblage, type ExplorerAnsicht } from './explorerAblage'
import './explorer.css'

const MIME = 'application/x-schulapps-material'
const MIME_BEREICH = 'application/x-schulapps-bereich'
/** Material der Fachschaft (Etappe 3): Ziehen in einen eigenen Ordner legt eine eigene Kopie an */
const MIME_FS = 'application/x-schulapps-fachschaft'
const JAHRGANG_KEY = 'schul-apps-themen-jahrgang'
const SORTIERUNG_KEY = 'schul-apps-themen-sortierung'
const UMFANG_KEY = 'schul-apps-themen-umfang'

const lies = <T,>(k: string, f: T): T => {
  try {
    const v = localStorage.getItem(k)
    return v === null ? f : (JSON.parse(v) as T)
  } catch {
    return f
  }
}
const merke = (k: string, v: unknown): void => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* nur für die Sitzung */
  }
}
function useGemerkt<T>(key: string, f: T): [T, (v: T) => void] {
  const [w, setW] = useState<T>(() => lies(key, f))
  return [w, (v: T) => (setW(v), merke(key, v))]
}

/** Aufgeklappte Zweige im Baum (je Sitzung): `fach:<id>` und `bereich:<id>` */
const OFFEN_KEY = 'schul-apps-explorer-offen'
const useBaumOffen = create<{ offen: string[]; umschalten: (k: string) => void; oeffne: (ks: string[]) => void }>((set, get) => ({
  offen: offenLesen<string[]>(OFFEN_KEY) ?? [],
  umschalten: (k) => {
    const neu = get().offen.includes(k) ? get().offen.filter((x) => x !== k) : [...get().offen, k]
    offenMerken(OFFEN_KEY, neu)
    set({ offen: neu })
  },
  oeffne: (ks) => {
    const neu = [...new Set([...get().offen, ...ks])]
    if (neu.length === get().offen.length) return
    offenMerken(OFFEN_KEY, neu)
    set({ offen: neu })
  }
}))

const modul = (id: string): (typeof modules)[number] | undefined => modules.find((m) => m.id === id)
const arten = (): string[] => modules.map((m) => m.id).filter((id) => id !== 'vokabelliste')
const datum = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Eigene Einträge des Programms: Öffnen, Umbenennen, Kopie, Löschen über seine Bibliothek */
export interface ExplorerEigen<M extends BibliotheksEintrag> {
  bib: Bibliothek<M>
  nachId: Map<string, M>
  oeffnen: (id: string) => void
  /** Gerade im Programm offen („geöffnet") */
  offenId?: string | null
  kennzeichen?: (e: M) => React.ReactNode
  /** Kurzinfo (Thema, Punkte …) – als Hinweis beim Darüberfahren */
  info?: (e: M) => string
  /** Vorschaubild für die Symbol-Ansicht */
  vorschau?: (e: M) => string | undefined
  /** Weitere Punkte des Programms im Kontextmenü (z. B. Fachschaft) */
  menue?: (e: M) => React.ReactNode
}

export interface ExplorerProps<M extends BibliotheksEintrag> {
  /** Programm; null = alle Materialarten */
  moduleId: string | null
  artPlural?: string
  /** Einträge dieses Programms (aus der Bibliothek) */
  eigene: Material[]
  eigen?: ExplorerEigen<M>
  /** Neues Material dieses Programms anlegen – liefert seine Kennung */
  onNeu?: () => Promise<string>
  /** Suchtreffer (flach); null/undefiniert = keine Suche */
  treffer?: Material[] | null
  /** Sprung von außen */
  ziel?: { fachId?: string; bereichId?: string; n: number }
  /** Vorgabe der Ansicht (Arbeitsblatt: Symbole mit Vorschaubild) */
  ansichtVorgabe?: ExplorerAnsicht
}

/** `spezial`: Sonderbereich (explorerSonder.ts) – Unterrichtsreihen, Freigaben, Elternbriefe */
type Ort = { fachId: string | null; bereichId: string | null; spezial?: string | null }
type SonderSymbol = 'reihen' | 'reihe' | 'freigaben' | 'eltern' | 'ordner' | 'fachschaft' | 'papierkorb'
type Eintrag =
  | { art: 'fach'; key: string; fachId: string }
  | { art: 'ordner'; key: string; b: Themenbereich }
  /** `link`: als Verknüpfung in diesem Ordner gezeigt (Etappe 4) – das Material liegt woanders */
  | { art: 'material'; key: string; m: Material; link?: string }
  /** Sonderordner (Etappe 2): öffnet einen Sonder-Ort */
  | { art: 'sonder'; key: string; ziel: string; titel: string; anzahl: number; symbol: SonderSymbol }
  /** Verweis auf etwas in einem anderen Programm (Freigabe, Elternbrief, Reihe) – öffnet dort */
  | { art: 'verweis'; key: string; titel: string; detail: string; moduleId: string; docId: string; datum: string; fs?: FachFreigabe; korb?: PapierkorbEintrag }
interface FreigabeKurz {
  id: string
  titel: string
  status: string
  erstellt: string
  lerngruppe: string
}
type MenueZiel = { x: number; y: number; eintrag: Eintrag | null }

export function Explorer<M extends BibliotheksEintrag>({
  moduleId,
  artPlural,
  eigene,
  eigen,
  onNeu,
  treffer,
  ziel,
  ansichtVorgabe = 'details'
}: ExplorerProps<M>): React.JSX.Element {
  const daten = useThemen((s) => s.daten)
  const sitzung = useThemen((s) => s.sitzung)
  const schmal = useMediaQuery('(max-width: 820px)')
  const [geladen, setGeladen] = useState<Material[] | null>(null)
  // Start: Sprungziel, sonst der zuletzt geöffnete Ordner dieses Programms (wie im Windows-Explorer)
  const ORT_KEY = `schul-apps-explorer-ort-${moduleId ?? 'alle'}`
  const [ort, setOrt1] = useState<Ort>(() => (ziel ? { fachId: ziel.fachId ?? null, bereichId: ziel.bereichId ?? null } : lies<Ort>(ORT_KEY, { fachId: null, bereichId: null })))
  const setOrt0: typeof setOrt1 = (o) =>
    setOrt1((alt) => {
      const neu = typeof o === 'function' ? o(alt) : o
      merke(ORT_KEY, neu)
      return neu
    })
  const verlauf = useRef<Ort[]>([])
  const [ansicht, setAnsicht0] = useState<ExplorerAnsicht>(() => ansichtLesen(moduleId, ansichtVorgabe))
  const setAnsicht = (a: ExplorerAnsicht): void => (setAnsicht0(a), ansichtMerken(moduleId, a))
  const [jahrgang, setJahrgang] = useGemerkt<number | null>(JAHRGANG_KEY, null)
  const [sortierung, setSortierung] = useGemerkt<Sortierung>(SORTIERUNG_KEY, 'neu')
  const [umfangGemerkt, setUmfang] = useGemerkt<'nur' | 'alle'>(`${UMFANG_KEY}-${moduleId ?? 'alle'}`, 'nur')
  const umfang = moduleId ? umfangGemerkt : 'alle'
  const [auswahl, setAuswahl] = useState<string[]>([])
  const [anker, setAnker] = useState<string | null>(null)
  const [menue, setMenue] = useState<MenueZiel | null>(null)
  const [ordnerName, setOrdnerName] = useState<{ id: string; name: string } | null>(null)
  const [neuerOrdner, setNeuerOrdner] = useState<{ fachId: string; elternId: string | null; name: string } | null>(null)
  const [loeschen, setLoeschen] = useState<Eintrag[] | null>(null)
  const [verschiebenFuer, setVerschiebenFuer] = useState<string[] | null>(null)
  const [bereichVerschieben, setBereichVerschieben] = useState<Themenbereich | null>(null)
  const [ueber, setUeber] = useState<string | null>(null)
  const [gezogenerBereich, setGezogenerBereich] = useState<string | null>(null)
  const baumOffen = useBaumOffen((s) => s.offen)
  const umschalten = useBaumOffen((s) => s.umschalten)
  const oeffne = useBaumOffen((s) => s.oeffne)
  const ablage = useExplorerAblage()
  const sichtbareProgramme = useSichtbareProgramme()
  const flaeche = useRef<HTMLDivElement>(null)
  const baende = useBandKlassen()

  const setOrt = (o: Ort): void => {
    verlauf.current.push(ort)
    if (verlauf.current.length > 50) verlauf.current.shift()
    setOrt0(o)
    setAuswahl([])
    setAnker(null)
    if (o.spezial) {
      const t = sonderTeile(o.spezial)
      oeffne([`sonder:${t[0] === 'reihe' ? 'reihen' : t[0]}`, ...(t[0] === 'eltern' && t[1] ? [`sonder:eltern:${t[1]}`] : [])])
    }
    if (o.fachId)
      oeffne([
        `fach:${o.fachId}`,
        ...(o.bereichId
          ? pfadVon(useThemen.getState().daten, o.bereichId)
              .slice(0, -1)
              .map((b) => `bereich:${b.id}`)
          : [])
      ])
  }
  const zurueck = (): void => {
    const o = verlauf.current.pop()
    if (o) setOrt0(o), setAuswahl([])
  }

  useEffect(() => {
    if (!ziel) return
    setOrt({ fachId: ziel.fachId ?? null, bereichId: ziel.bereichId ?? null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ziel?.n])

  // Alle Materialien (für „alle Materialien", Vorschläge, Einsortieren) – neu, sobald sich die eigene Liste ändert
  useEffect(() => {
    let weg = false
    void ladeThemen().catch(notifyError)
    void ladeMaterialien().then((liste) => {
      if (weg) return
      const ohneListen = liste.filter((m) => m.moduleId !== 'vokabelliste')
      setGeladen(ohneListen)
      void abgleichen(ohneListen)
    })
    return () => {
      weg = true
    }
  }, [eigene])

  // Material aus Unterrichtsreihen: ausgeblendet, solange nicht eingeblendet (wie bisher)
  const reiheZuordnung = useReiheZuordnung((z) => z.zuordnung)
  const reiheEinblenden = useReiheZuordnung((z) => z.einblenden)
  useEffect(() => {
    void useReiheZuordnung.getState().laden()
  }, [])
  const alle = useMemo(
    () => [...eigene, ...(geladen ?? []).filter((m) => m.moduleId !== moduleId && (reiheEinblenden || !istReiheMaterial(reiheZuordnung.get(m.id), m.name)))],
    [eigene, geladen, moduleId, reiheZuordnung, reiheEinblenden]
  )

  // ---------- Sonderbereiche (Etappe 2, 09.12.2026): Unterrichtsreihen, Freigaben, Elternbriefe ----------
  const reihen = useReiheZuordnung((z) => z.reihen)
  const [freigaben, setFreigaben] = useState<FreigabeKurz[]>([])
  const [briefe, setBriefe] = useState<(Brief & { thema?: string })[]>([])
  const sonderAlle = !moduleId || umfangGemerkt === 'alle'
  useEffect(() => {
    if (!sonderAlle) return
    let weg = false
    if (aufServer() && appFreigegeben('freigaben'))
      holen<{ blaetter: FreigabeKurz[] }>('/server/blaetter').then(
        (d) => !weg && setFreigaben(d.blaetter ?? []),
        () => undefined
      )
    window.api.elternbriefe.list().then(
      (l) =>
        !weg &&
        setBriefe(
          l.map((b) => ({ id: b.id, name: b.name, updatedAt: b.updatedAt, createdAt: b.createdAt, subjectLabel: b.subjectLabel, thema: typeof b.thema === 'string' ? b.thema : '' }))
        ),
      () => undefined
    )
    return () => {
      weg = true
    }
  }, [sonderAlle, eigene])
  /** Material einer Reihe – auch solches, das in den Fächern ausgeblendet ist; im Programm nur seine Art */
  const reiheMaterial = (rid: string): Material[] => {
    const gesehen = new Set<string>()
    return [...eigene, ...(geladen ?? [])].filter((m) => {
      const k = schluesselVon(m)
      if (gesehen.has(k)) return false
      gesehen.add(k)
      return reiheZuordnung.get(m.id)?.reiheId === rid && (sonderAlle || m.moduleId === moduleId)
    })
  }
  const reihenMit = reihen.filter((r) => sonderAlle || reiheMaterial(r.id).length > 0)
  // Fachschaft (Etappe 3): Material anderer – im Programm nur seine Art; Ausgeblendetes nur für die, die ordnen dürfen
  const fsAlle = useFachschaftEintraege()
  // Papierkorb (Etappe 4): gelöschtes Material 30 Tage – im Programm nur seine Art
  const [korb, setKorb] = useState<PapierkorbEintrag[]>([])
  const korbLaden = (): void =>
    void window.api.papierkorb?.list().then(
      (l) => setKorb(l),
      () => undefined
    )
  useEffect(() => korbLaden(), [eigene])
  const korbListe = korb.filter((k) => sonderAlle || k.art === moduleId)
  const korbVerweis = (k: PapierkorbEintrag): Eintrag => ({
    art: 'verweis',
    key: `v:korb:${k.id}`,
    titel: k.name,
    detail: `gelöscht ${datum(k.geloescht)} · endgültig weg ab ${datum(k.bis)}`,
    moduleId: k.art,
    docId: k.docId,
    datum: k.geloescht,
    korb: k
  })
  const wiederherstellen = async (liste: PapierkorbEintrag[]): Promise<void> => {
    try {
      for (const k of liste) await window.api.papierkorb.wiederherstellen(k.id)
      notifySuccess(liste.length === 1 ? `„${liste[0].name}“ ist wiederhergestellt.` : `${liste.length} Materialien wiederhergestellt.`)
    } catch (e) {
      notifyError(e, 'Wiederherstellen hat nicht geklappt')
    }
    korbLaden()
    void eigen?.bib.neuLaden?.()
    void ladeThemen(true).catch(() => undefined)
    void ladeMaterialien().then((l) => setGeladen(l.filter((m) => m.moduleId !== 'vokabelliste')))
  }
  const [korbEndgueltig, setKorbEndgueltig] = useState<PapierkorbEintrag[] | 'alle' | null>(null)
  // Findet eine Suche nur Fachschaftsmaterial, steht darüber der Hinweis – dann kein „Nichts gefunden“ (10.10.2026)
  const fachschaftTreffer = useFachschaftTreffer((z) => z.n > 0)
  const fsListe = (fsAlle ?? []).filter((f) => !f.eigen && (!f.ausgeblendet || f.darfOrdnen) && (sonderAlle || f.art === moduleId))
  const fsFaecher = [...new Set(fsListe.map((f) => f.fach))].sort((a, b) => fachAnzeige(a).localeCompare(fachAnzeige(b), 'de'))
  const fsVerweis = (f: FachFreigabe): Eintrag => ({
    art: 'verweis',
    key: `v:fs:${f.id}`,
    titel: f.titel,
    detail: [f.vonName, f.empfohlen ? 'empfohlen' : '', f.jahrgang ? `Kl. ${f.jahrgang}` : ''].filter(Boolean).join(' · '),
    moduleId: f.art,
    docId: f.id,
    datum: f.datum,
    fs: f
  })
  const elt = useMemo(() => elternBaum(briefe), [briefe])
  const wurzeln: Eintrag[] = [
    ...(reihenMit.length ? [{ art: 'sonder' as const, key: 's:reihen', ziel: 'reihen', titel: SONDER_NAME.reihen, anzahl: reihenMit.length, symbol: 'reihen' as const }] : []),
    ...(sonderAlle && freigaben.length
      ? [{ art: 'sonder' as const, key: 's:freigaben', ziel: 'freigaben', titel: SONDER_NAME.freigaben, anzahl: freigaben.length, symbol: 'freigaben' as const }]
      : []),
    ...(sonderAlle && briefe.length ? [{ art: 'sonder' as const, key: 's:eltern', ziel: 'eltern', titel: SONDER_NAME.eltern, anzahl: briefe.length, symbol: 'eltern' as const }] : []),
    ...(fsListe.length
      ? [{ art: 'sonder' as const, key: 's:fachschaft', ziel: 'fachschaft', titel: SONDER_NAME.fachschaft, anzahl: fsListe.length, symbol: 'fachschaft' as const }]
      : []),
    ...(korbListe.length
      ? [{ art: 'sonder' as const, key: 's:papierkorb', ziel: 'papierkorb', titel: SONDER_NAME.papierkorb, anzahl: korbListe.length, symbol: 'papierkorb' as const }]
      : [])
  ]
  const sonderInhalt = (s: string): Eintrag[] => {
    const t = sonderTeile(s)
    if (t[0] === 'reihen')
      return reihenMit.map((r) => ({ art: 'sonder', key: `s:reihe:${r.id}`, ziel: `reihe:${r.id}`, titel: r.titel, anzahl: reiheMaterial(r.id).length, symbol: 'reihe' }))
    if (t[0] === 'reihe') {
      const r = reihen.find((x) => x.id === t[1])
      return [
        ...(r
          ? [{ art: 'verweis' as const, key: `v:reihe:${r.id}`, titel: `Reihe „${r.titel}“`, detail: [r.fach, r.oberthema].filter(Boolean).join(' · '), moduleId: 'unterrichtsreihe', docId: r.id, datum: r.geaendert ?? '' }]
          : []),
        ...sortiere(reiheMaterial(t[1]), sortierung, undefined, arten()).map((m) => ({ art: 'material' as const, key: schluesselVon(m), m }))
      ]
    }
    if (t[0] === 'papierkorb') return korbListe.map(korbVerweis)
    if (t[0] === 'fachschaft' && t.length === 1)
      return fsFaecher.map((f) => ({
        art: 'sonder',
        key: `s:fachschaft:${f}`,
        ziel: `fachschaft:${f}`,
        titel: fachAnzeige(f),
        anzahl: fsListe.filter((x) => x.fach === f).length,
        symbol: 'ordner'
      }))
    if (t[0] === 'fachschaft')
      return fsListe
        .filter((x) => x.fach === t[1])
        .sort((a, b) => Number(Boolean(b.empfohlen)) - Number(Boolean(a.empfohlen)) || b.datum.localeCompare(a.datum))
        .map(fsVerweis)
    if (t[0] === 'freigaben')
      return [...freigaben]
        .sort((a, b) => b.erstellt.localeCompare(a.erstellt))
        .map((f) => ({
          art: 'verweis',
          key: `v:f:${f.id}`,
          titel: f.titel,
          detail: `${f.lerngruppe || 'Gäste per QR-Code'} · ${f.status === 'offen' ? 'läuft' : 'abgeschlossen'}`,
          moduleId: 'freigaben',
          docId: f.id,
          datum: f.erstellt
        }))
    if (t[0] === 'eltern' && t.length === 1)
      return elt.map((j) => ({
        art: 'sonder',
        key: `s:eltern:${j.jahr}`,
        ziel: `eltern:${j.jahr}`,
        titel: `Schuljahr ${j.jahr}`,
        anzahl: j.klassen.reduce((n, k) => n + k.briefe.length, 0),
        symbol: 'ordner'
      }))
    if (t[0] === 'eltern' && t.length === 2)
      return (elt.find((j) => j.jahr === t[1])?.klassen ?? []).map((k) => ({
        art: 'sonder',
        key: `s:eltern:${t[1]}:${k.klasse}`,
        ziel: `eltern:${t[1]}:${k.klasse}`,
        titel: k.klasse === 'Ohne Klasse' ? k.klasse : `Klasse ${k.klasse}`,
        anzahl: k.briefe.length,
        symbol: 'ordner'
      }))
    if (t[0] === 'eltern')
      return (elt.find((j) => j.jahr === t[1])?.klassen.find((k) => k.klasse === t[2])?.briefe ?? []).map((b) => ({
        art: 'verweis',
        key: `v:e:${b.id}`,
        titel: b.name,
        detail: b.thema ?? '',
        moduleId: 'elternbrief',
        docId: b.id,
        datum: b.updatedAt
      }))
    return []
  }
  const reiheName = (id: string): string => reihen.find((r) => r.id === id)?.titel ?? 'Reihe'
  const zuordnung = (m: Material): string | null => daten.zuordnungen[schluesselVon(m)]?.bereichId ?? null
  const bereich = (id: string | null): Themenbereich | null => (id ? daten.bereiche.find((b) => b.id === id) ?? null : null)
  const fachVon = (m: Material): string => bereich(zuordnung(m))?.fachId ?? m.fachId
  const jahrgaenge = useMemo(() => [...new Set(alle.map((m) => m.grade).filter((g): g is number => !!g))].sort((a, b) => a - b), [alle])
  const imUmfang = umfang === 'nur' && moduleId ? alle.filter((m) => m.moduleId === moduleId) : alle
  const sichtbar = imUmfang.filter((m) => !jahrgang || m.grade === jahrgang)
  const eingeschraenkt = !!jahrgang || (umfang === 'nur' && !!moduleId)
  const sichtbareBereiche = useMemo(() => {
    if (!eingeschraenkt) return null
    const direkt = new Map<string, number>()
    for (const m of sichtbar) {
      const id = daten.zuordnungen[schluesselVon(m)]?.bereichId
      if (id) direkt.set(id, (direkt.get(id) ?? 0) + 1)
    }
    return bereicheMitInhalt(daten, direkt, sitzung)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eingeschraenkt, sichtbar.length, daten, sitzung])
  const zeigen = (b: Themenbereich): boolean => !sichtbareBereiche || sichtbareBereiche.has(b.id)
  const faecher = useMemo(() => {
    const set = new Set(sichtbar.map(fachVon))
    for (const b of daten.bereiche) if (zeigen(b)) set.add(b.fachId)
    if (ort.fachId) set.add(ort.fachId)
    return [...set].sort((a, b) => fachAnzeige(a).localeCompare(fachAnzeige(b), 'de'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sichtbar.length, daten, ort.fachId, sichtbareBereiche])
  const jahrgaengeIn = (id: string): number[] => {
    const ids = new Set([id, ...nachfahrenVon(daten, id)])
    return alle.filter((m) => ids.has(zuordnung(m) ?? '') && m.grade).map((m) => m.grade!)
  }
  const kinder = (fachId: string, elternId: string | null): Themenbereich[] =>
    chronologisch(kinderVon(daten, fachId, elternId), (b) => zeitpunktVon(b, daten.bereiche, baende, jahrgaengeIn)).filter(zeigen)
  const inOrdner = (fachId: string, id: string | null): Material[] =>
    sortiere(
      sichtbar.filter((m) => (id ? zuordnung(m) === id : !bereich(zuordnung(m)) && fachVon(m) === fachId)),
      sortierung,
      daten.reihenfolge[id ?? `ohne:${fachId}`],
      arten()
    )
  const anzahlIn = (b: Themenbereich): number => {
    const ids = new Set([b.id, ...nachfahrenVon(daten, b.id)])
    return sichtbar.filter((m) => ids.has(zuordnung(m) ?? '')).length
  }

  // Gelöschter Ordner: eine Ebene höher
  const offenerBereich = bereich(ort.bereichId)
  // Nur ein Fach vorhanden (und noch nichts gewählt): gleich hinein – ein einzelner Fach-Ordner wäre ein Klick zu viel
  const einFach = useRef(false)
  useEffect(() => {
    if (einFach.current || geladen === null || ort.fachId || faecher.length !== 1) return
    einFach.current = true
    setOrt0({ fachId: faecher[0], bereichId: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geladen, faecher])
  useEffect(() => {
    if (ort.bereichId && useThemen.getState().geladen && !offenerBereich) setOrt0((o) => ({ ...o, bereichId: null }))
  }, [ort.bereichId, offenerBereich])

  // ---------- Inhalt des aktuellen Orts ----------

  const suche = treffer !== undefined && treffer !== null
  const eintraege: Eintrag[] = useMemo(() => {
    if (suche) return treffer!.map((m) => ({ art: 'material' as const, key: schluesselVon(m), m }))
    if (ort.spezial) return sonderInhalt(ort.spezial)
    if (!ort.fachId) return [...faecher.map((f) => ({ art: 'fach' as const, key: `f:${f}`, fachId: f })), ...wurzeln]
    return [
      ...kinder(ort.fachId, ort.bereichId).map((b) => ({ art: 'ordner' as const, key: `b:${b.id}`, b })),
      ...inOrdner(ort.fachId, ort.bereichId).map((m) => ({ art: 'material' as const, key: schluesselVon(m), m })),
      // Verknüpfungen (Etappe 4): weiteres Material, das zusätzlich hier erscheint
      ...(ort.bereichId
        ? (daten.verknuepfungen?.[ort.bereichId] ?? []).flatMap((k) => {
            const m = sichtbar.find((x) => schluesselVon(x) === k)
            return m && zuordnung(m) !== ort.bereichId ? [{ art: 'material' as const, key: `l:${k}`, m, link: ort.bereichId! }] : []
          })
        : [])
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suche, treffer, ort, faecher, daten, sichtbar.length, sortierung, sichtbareBereiche, baende, reihen, freigaben, briefe, reiheZuordnung, geladen, sonderAlle, fsAlle, korb])
  const keys = eintraege.map((e) => e.key)
  const nachKey = new Map(eintraege.map((e) => [e.key, e]))
  const gewaehlt = auswahl.map((k) => nachKey.get(k)).filter((e): e is Eintrag => Boolean(e))
  const zielOrdner: Themenbereich | null = offenerBereich

  // ---------- Aktionen ----------

  const eigenEintrag = (m: Material): M | undefined => (eigen && m.moduleId === moduleId ? eigen.nachId.get(m.id) : undefined)
  const oeffnen = (e: Eintrag): void => {
    if (e.art === 'sonder') return setOrt({ fachId: null, bereichId: null, spezial: e.ziel })
    if (e.art === 'verweis' && e.korb) return void wiederherstellen([e.korb])
    if (e.art === 'verweis') return void (e.fs ? freigabeOeffnen(e.fs) : openDocument(e.moduleId, e.docId))
    if (e.art === 'fach') return setOrt({ fachId: e.fachId, bereichId: null })
    if (e.art === 'ordner') return setOrt({ fachId: e.b.fachId, bereichId: e.b.id })
    if (eigen && e.m.moduleId === moduleId) return eigen.oeffnen(e.m.id)
    void openDocument(e.m.moduleId, e.m.id)
  }
  const umbenennen = (e: Eintrag): void => {
    if (e.art === 'ordner') return setOrdnerName({ id: e.b.id, name: e.b.name })
    if (e.art === 'material') {
      const x = eigenEintrag(e.m)
      if (x) eigen!.bib.setUmbenennen({ id: x.id, name: x.name })
      else notifySuccess(`„${e.m.name}“ lässt sich in „${modul(e.m.moduleId)?.name ?? 'seinem Programm'}“ umbenennen.`)
    }
  }
  const loeschenFragen = (liste: Eintrag[]): void => {
    if (nurPcNetz()) return
    // Verknüpfungen: nur die Verknüpfung entfernen – ohne Rückfrage, mit „Rückgängig"
    const links = liste.filter((e): e is Extract<Eintrag, { art: 'material' }> => e.art === 'material' && !!e.link)
    if (links.length) {
      const b = bereich(links[0].link!)
      if (b) void verknuepfen(links.map((e) => schluesselVon(e.m)), b, false)
      liste = liste.filter((e) => !(e.art === 'material' && e.link))
      if (!liste.length) return
    }
    const passend = liste.filter((e) => e.art === 'ordner' || (e.art === 'material' && eigenEintrag(e.m)))
    if (passend.length) setLoeschen(passend)
    else if (liste.length) notifySuccess('Material anderer Programme wird in seinem eigenen Programm gelöscht.')
  }
  const ausschneiden = (liste: Eintrag[], modus: 'aus' | 'kopie'): void => {
    const mat = liste.flatMap((e) => (e.art === 'material' && !(modus === 'aus' && e.link) ? [schluesselVon(e.m)] : []))
    const ord = modus === 'aus' ? liste.flatMap((e) => (e.art === 'ordner' ? [e.b.id] : [])) : []
    if (modus === 'kopie' && liste.some((e) => e.art === 'ordner')) notifySuccess('Ordner lassen sich nur ausschneiden – kopiert werden die Materialien.')
    if (!mat.length && !ord.length) return
    ablage.setze(modus, mat, ord)
  }
  const einfuegen = async (ziel: Themenbereich | null, fachId: string | null): Promise<void> => {
    const { modus, materialien, ordner } = useExplorerAblage.getState()
    if (!modus || !fachId) return
    try {
      if (modus === 'aus') {
        if (materialien.length) await verschieben(materialien, ziel)
        for (const id of ordner) {
          const b = bereich(id)
          if (!b) continue
          if (b.fachId !== fachId) {
            notifySuccess(`„${b.name}“ bleibt in ${fachAnzeige(b.fachId)} – Ordner wechseln das Fach nicht.`)
            continue
          }
          if (ziel && (ziel.id === b.id || nachfahrenVon(daten, b.id).includes(ziel.id))) continue
          await bereichUmhaengen(b, ziel)
        }
        ablage.leeren()
      } else {
        const neu: string[] = []
        for (const k of materialien) {
          const i = k.indexOf(':')
          const mod = k.slice(0, i)
          const id = k.slice(i + 1)
          const x = eigen && mod === moduleId ? eigen.nachId.get(id) : undefined
          const kopie = x ? await eigen!.bib.kopieren(x.id).then((meta) => (meta ? materialSchluessel(mod, meta.id) : null)) : await materialKopieren(mod, id)
          if (kopie) neu.push(kopie)
        }
        if (neu.length) await verschieben(neu, ziel)
      }
    } catch (e) {
      notifyError(e, 'Einfügen hat nicht geklappt')
    }
  }
  /** Fachschafts-Material als eigene Kopie anlegen und (mit Ordner) dort einsortieren */
  const fachschaftNach = async (ids: string[], ziel: Themenbereich | null): Promise<void> => {
    const schluessel: string[] = []
    for (const id of ids) {
      const f = fsListe.find((x) => x.id === id)
      const k = f ? await fachschaftKopieren(f) : null
      if (k) schluessel.push(materialSchluessel(k.art, k.id))
    }
    if (!schluessel.length) return
    if (ziel) await verschieben(schluessel, ziel)
    notifySuccess(
      `${schluessel.length === 1 ? 'Eine eigene Kopie' : `${schluessel.length} eigene Kopien`} angelegt${ziel ? ` – in „${ziel.name}“` : ' – unter „Ohne Themenbereich" im Fach'}.`
    )
    void eigen?.bib.neuLaden?.()
    void ladeMaterialien().then((liste) => setGeladen(liste.filter((m) => m.moduleId !== 'vokabelliste')))
  }
  const neuHier = async (modulId?: string): Promise<void> => {
    try {
      const art = modulId ?? moduleId ?? ''
      if (ort.fachId) setzeFachVorgabe(art, ort.fachId)
      const id = modulId && modulId !== moduleId ? await neuAnlegen(modulId) : onNeu ? await onNeu() : null
      if (id && offenerBereich) await neuImBereich(art, id, offenerBereich)
    } catch (e) {
      notifyError(e)
    }
  }
  const ordnerAnlegen = async (): Promise<void> => {
    if (!neuerOrdner?.name.trim()) return setNeuerOrdner(null)
    const b = await bereichAnlegen(neuerOrdner.fachId, neuerOrdner.name, neuerOrdner.elternId)
    setNeuerOrdner(null)
    if (b)
      setAuswahl([`b:${b.id}`]),
        oeffne([
          `fach:${b.fachId}`,
          ...pfadVon(useThemen.getState().daten, b.id)
            .slice(0, -1)
            .map((x) => `bereich:${x.id}`)
        ])
  }
  const neuerOrdnerHier = (): void => {
    if (!ort.fachId) return notifySuccess('Ordner entstehen in einem Fach – zuerst ein Fach öffnen.')
    setNeuerOrdner({ fachId: ort.fachId, elternId: ort.bereichId, name: '' })
  }

  // ---------- Auswahl ----------

  const klick = (e: Eintrag, ev: React.MouseEvent | React.PointerEvent): void => {
    flaeche.current?.focus({ preventScroll: true })
    if (ev.shiftKey && anker && keys.includes(anker)) {
      const [a, b] = [keys.indexOf(anker), keys.indexOf(e.key)].sort((x, y) => x - y)
      setAuswahl(keys.slice(a, b + 1))
      return
    }
    if (ev.ctrlKey || ev.metaKey) {
      setAuswahl(auswahl.includes(e.key) ? auswahl.filter((k) => k !== e.key) : [...auswahl, e.key])
      setAnker(e.key)
      return
    }
    setAuswahl([e.key])
    setAnker(e.key)
  }
  const fokusIndex = anker ? keys.indexOf(anker) : -1
  const tasten = (ev: React.KeyboardEvent): void => {
    const t = ev.target as HTMLElement
    if (t.closest('input, textarea, [contenteditable="true"]')) return
    const strg = ev.ctrlKey || ev.metaKey
    const weiter = (i: number): void => {
      const k = keys[Math.max(0, Math.min(keys.length - 1, i))]
      if (!k) return
      if (ev.shiftKey && anker) {
        const [a, b] = [keys.indexOf(anker), keys.indexOf(k)].sort((x, y) => x - y)
        setAuswahl(keys.slice(a, b + 1))
      } else setAuswahl([k]), setAnker(k)
      document.querySelector(`[data-explorer-key="${CSS.escape(k)}"]`)?.scrollIntoView({ block: 'nearest' })
    }
    const schritt =
      ansicht === 'symbole' && !schmal ? Math.max(1, Math.floor((flaeche.current?.querySelector('.explorer-inhalt')?.clientWidth ?? 600) / 160)) : 1
    if (ev.key === 'ArrowDown') ev.preventDefault(), weiter(fokusIndex + schritt)
    else if (ev.key === 'ArrowUp' && !ev.altKey) ev.preventDefault(), weiter(fokusIndex - schritt)
    else if (ev.key === 'ArrowRight' && ansicht === 'symbole') ev.preventDefault(), weiter(fokusIndex + 1)
    else if (ev.key === 'ArrowLeft' && ansicht === 'symbole') ev.preventDefault(), weiter(fokusIndex - 1)
    else if (ev.key === 'Home') ev.preventDefault(), weiter(0)
    else if (ev.key === 'End') ev.preventDefault(), weiter(keys.length - 1)
    else if (ev.key === 'Enter' && gewaehlt.length === 1) ev.preventDefault(), oeffnen(gewaehlt[0])
    else if (ev.key === 'F2' && gewaehlt.length === 1) ev.preventDefault(), umbenennen(gewaehlt[0])
    else if (ev.key === 'Delete' && gewaehlt.length) ev.preventDefault(), loeschenFragen(gewaehlt)
    else if ((ev.key === 'Backspace' || (ev.key === 'ArrowUp' && ev.altKey)) && !suche) ev.preventDefault(), hoch()
    else if (ev.key === 'Escape') setAuswahl([])
    else if (strg && ev.key.toLowerCase() === 'a') ev.preventDefault(), setAuswahl(keys)
    else if (strg && ev.key.toLowerCase() === 'x' && gewaehlt.length) ev.preventDefault(), ausschneiden(gewaehlt, 'aus')
    else if (strg && ev.key.toLowerCase() === 'c' && gewaehlt.length) ev.preventDefault(), ausschneiden(gewaehlt, 'kopie')
    else if (strg && ev.key.toLowerCase() === 'v' && !suche) ev.preventDefault(), void einfuegen(zielOrdner, ort.fachId)
  }
  const hoch = (): void => {
    if (ort.spezial) return setOrt({ fachId: null, bereichId: null, spezial: sonderHoch(ort.spezial) })
    if (offenerBereich) setOrt({ fachId: offenerBereich.fachId, bereichId: offenerBereich.elternId ?? null })
    else if (ort.fachId) setOrt({ fachId: null, bereichId: null })
  }

  // ---------- Ziehen und Ablegen ----------

  const ziehStart = (e: Eintrag, ev: React.DragEvent): void => {
    if (e.art === 'material') {
      const liste = auswahl.includes(e.key) ? gewaehlt.filter((x) => x.art === 'material').map((x) => x.key) : [e.key]
      ev.dataTransfer.setData(MIME, JSON.stringify(liste))
    } else if (e.art === 'ordner') {
      ev.dataTransfer.setData(MIME_BEREICH, e.b.id)
      setGezogenerBereich(e.b.id)
    } else if (e.art === 'verweis' && e.fs) {
      const ids = auswahl.includes(e.key) ? gewaehlt.flatMap((x) => (x.art === 'verweis' && x.fs ? [x.fs.id] : [])) : [e.fs.id]
      ev.dataTransfer.setData(MIME_FS, JSON.stringify(ids))
      // Ablageorte setzen dropEffect „move“ – beides erlauben, sonst lehnt der Browser das Ablegen ab
      ev.dataTransfer.effectAllowed = 'copyMove'
      return
    }
    ev.dataTransfer.effectAllowed = 'move'
  }
  /** Ablageziel: Ordner (b) oder „oberste Ebene des Fachs" (b null, fachId gesetzt) */
  const ablageZiel = (id: string, b: Themenbereich | null, fachId: string): React.HTMLAttributes<HTMLElement> & { 'data-ueber': boolean } => ({
    'data-ueber': ueber === id,
    onDragOver: (ev) => {
      const karte = ev.dataTransfer.types.includes(MIME) || ev.dataTransfer.types.includes(MIME_FS)
      const ordner = ev.dataTransfer.types.includes(MIME_BEREICH)
      if (!karte && !ordner) return
      if (ordner && gezogenerBereich) {
        const g = bereich(gezogenerBereich)
        if (!g || g.fachId !== fachId || (b && (b.id === g.id || nachfahrenVon(daten, g.id).includes(b.id)))) return
      }
      ev.preventDefault()
      ev.stopPropagation()
      ev.dataTransfer.dropEffect = 'move'
      if (ueber !== id) setUeber(id)
    },
    onDragLeave: (ev) => {
      if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setUeber((u) => (u === id ? null : u))
    },
    onDrop: (ev) => {
      ev.preventDefault()
      ev.stopPropagation()
      setUeber(null)
      const bid = ev.dataTransfer.getData(MIME_BEREICH)
      setGezogenerBereich(null)
      const fs = ev.dataTransfer.getData(MIME_FS)
      if (fs) {
        try {
          void fachschaftNach(JSON.parse(fs) as string[], b)
        } catch {
          /* nichts Gezogenes */
        }
        return
      }
      if (bid) {
        const g = bereich(bid)
        if (g && g.id !== b?.id) void bereichUmhaengen(g, b)
        return
      }
      try {
        const liste = JSON.parse(ev.dataTransfer.getData(MIME)) as string[]
        // Mit gedrückter Alt-Taste (wie im Windows-Explorer): eine Verknüpfung statt Verschieben
        if (ev.altKey && b) {
          void verknuepfen(liste, b)
          setAuswahl([])
          return
        }
        const noetig = liste.filter((k) => !(daten.zuordnungen[k]?.von === 'hand' && daten.zuordnungen[k]?.bereichId === (b?.id ?? null)))
        if (noetig.length) void verschieben(noetig, b)
        setAuswahl([])
      } catch {
        /* nichts Gezogenes */
      }
    }
  })
  /** Eigene Reihenfolge: Material auf Material ziehen = davor einreihen */
  const einreihen = (ziel: Eintrag): React.HTMLAttributes<HTMLElement> =>
    sortierung === 'eigen' && ziel.art === 'material' && ort.fachId && !suche
      ? {
          onDragOver: (ev) => {
            if (!ev.dataTransfer.types.includes(MIME)) return
            ev.preventDefault()
            ev.stopPropagation()
            if (ueber !== `vor:${ziel.key}`) setUeber(`vor:${ziel.key}`)
          },
          onDrop: (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            setUeber(null)
            try {
              const liste = JSON.parse(ev.dataTransfer.getData(MIME)) as string[]
              if (liste.includes(ziel.key)) return
              const hier = eintraege.filter((x) => x.art === 'material').map((x) => x.key)
              const fremd = liste.filter((k) => !hier.includes(k))
              if (fremd.length) void verschieben(fremd, offenerBereich)
              void reihenfolgeSetzen(ort.bereichId ?? `ohne:${ort.fachId}`, umstellen(hier, liste, ziel.key))
            } catch {
              /* nichts */
            }
          }
        }
      : {}

  // ---------- Am Finger: Tippen öffnet, langer Druck = Menü ----------

  const druck = useRef<{ t: number; x: number; y: number; key: string } | null>(null)
  const zeiger = (e: Eintrag): React.HTMLAttributes<HTMLElement> => ({
    onPointerDown: (ev) => {
      if (ev.pointerType === 'mouse') return
      const x = ev.clientX
      const y = ev.clientY
      const t = window.setTimeout(() => {
        druck.current = null
        setAuswahl(auswahl.includes(e.key) ? auswahl : [e.key])
        setMenue({ x, y, eintrag: e })
      }, 550)
      druck.current = { t, x, y, key: e.key }
    },
    onPointerMove: (ev) => {
      const d = druck.current
      if (d && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 10) window.clearTimeout(d.t), (druck.current = null)
    },
    onPointerUp: (ev) => {
      const d = druck.current
      if (!d || ev.pointerType === 'mouse') return
      window.clearTimeout(d.t)
      druck.current = null
      if (d.key === e.key) oeffnen(e)
    },
    onPointerCancel: () => {
      if (druck.current) window.clearTimeout(druck.current.t)
      druck.current = null
    }
  })

  // ---------- Darstellung einzelner Einträge ----------

  const symbol = (e: Eintrag, gross: boolean): React.ReactNode => {
    const g = gross ? 64 : 20
    if (e.art === 'sonder') {
      const I =
        e.symbol === 'reihen' || e.symbol === 'reihe'
          ? IconRoute
          : e.symbol === 'freigaben'
            ? IconShare
            : e.symbol === 'eltern'
              ? IconMail
              : e.symbol === 'fachschaft'
                ? IconUsersGroup
                : e.symbol === 'papierkorb'
                  ? IconTrash
                  : IconFolder
      return <I size={gross ? 56 : 18} stroke={1.6} className="explorer-sonder-symbol" />
    }
    if (e.art === 'verweis') {
      const q = modul(e.moduleId)
      return q?.leistenbild ? (
        <img src={q.leistenbild} width={gross ? 56 : 20} height={gross ? 56 : 20} alt="" aria-hidden draggable={false} style={{ borderRadius: gross ? 12 : 5 }} />
      ) : q ? (
        <q.icon size={gross ? 48 : 18} />
      ) : null
    }
    if (e.art === 'fach') return <FachOrdnerSymbol fach={e.fachId} groesse={g} />
    if (e.art === 'ordner') return <FachOrdnerSymbol fach={e.b.fachId} groesse={g} />
    const x = eigenEintrag(e.m)
    const bild = gross && x && eigen?.vorschau?.(x)
    if (bild) return <Image src={bild} h={110} w="100%" fit="contain" alt="" aria-hidden draggable={false} />
    const p = modul(e.m.moduleId)
    return p?.leistenbild ? (
      <img src={p.leistenbild} width={gross ? 56 : 20} height={gross ? 56 : 20} alt="" aria-hidden draggable={false} style={{ borderRadius: gross ? 12 : 5 }} />
    ) : p ? (
      <p.icon size={gross ? 48 : 18} />
    ) : null
  }
  const name = (e: Eintrag): string =>
    e.art === 'fach' ? fachAnzeige(e.fachId) : e.art === 'ordner' ? e.b.name : e.art === 'material' ? e.m.name : e.titel
  const umbenennenFeld = (e: Eintrag): React.ReactNode => {
    if (e.art === 'ordner' && ordnerName?.id === e.b.id)
      return (
        <TextInput
          size="xs"
          autoFocus
          aria-label="Neuer Name des Ordners"
          value={ordnerName.name}
          onClick={(ev) => ev.stopPropagation()}
          onChange={(ev) => setOrdnerName({ id: e.b.id, name: ev.currentTarget.value })}
          onKeyDown={async (ev) => {
            ev.stopPropagation()
            if (ev.key === 'Escape') setOrdnerName(null)
            if (ev.key === 'Enter' && ordnerName.name.trim() && (await bereichUmbenennen(e.b, ordnerName.name))) setOrdnerName(null)
          }}
          onBlur={() => setOrdnerName(null)}
          data-explorer-umbenennen
        />
      )
    const x = e.art === 'material' ? eigenEintrag(e.m) : undefined
    if (x && eigen?.bib.umbenennen?.id === x.id)
      return (
        <TextInput
          size="xs"
          autoFocus
          aria-label="Neuer Name"
          value={eigen.bib.umbenennen.name}
          onClick={(ev) => ev.stopPropagation()}
          onChange={(ev) => eigen.bib.setUmbenennen({ id: x.id, name: ev.currentTarget.value })}
          onKeyDown={(ev) => {
            ev.stopPropagation()
            if (ev.key === 'Enter') void eigen.bib.umbenennenSpeichern()
            if (ev.key === 'Escape') eigen.bib.setUmbenennen(null)
          }}
          onBlur={() => eigen.bib.setUmbenennen(null)}
          data-explorer-umbenennen
        />
      )
    return null
  }
  const marken = (e: Eintrag): React.ReactNode => {
    if (e.art !== 'material') return null
    if (e.link) {
      const wo = bereich(zuordnung(e.m))
      return (
        <Tooltip label={`Verknüpfung – das Material liegt in „${wo?.name ?? fachAnzeige(fachVon(e.m))}“`} withinPortal>
          <span className="explorer-link" aria-label="Verknüpfung" data-explorer-link>
            <IconLink size={12} />
          </span>
        </Tooltip>
      )
    }
    const x = eigenEintrag(e.m)
    const z = daten.zuordnungen[e.key]
    return (
      <>
        {x && eigen?.offenId === x.id && (
          <Badge size="xs" variant="filled" color="gray">
            geöffnet
          </Badge>
        )}
        {x && eigen?.bib.neuId === x.id && (
          <Badge size="xs" variant="light" color="teal">
            neu
          </Badge>
        )}
        {x
          ? eigen?.kennzeichen?.(x)
          : e.m.entwurf && (
              <Badge size="xs" variant="light" color="gray">
                Entwurf
              </Badge>
            )}
        {z?.von === 'auto' && z.bereichId && (
          <Tooltip label="Automatisch einsortiert – durch Verschieben von Hand festlegen" withinPortal>
            <span className="explorer-auto" aria-label="automatisch einsortiert">
              <IconWand size={12} />
            </span>
          </Tooltip>
        )}
      </>
    )
  }
  const eintragProps = (e: Eintrag): React.HTMLAttributes<HTMLElement> & Record<string, unknown> => ({
    'data-explorer-key': e.key,
    'data-explorer-art': e.art,
    'data-explorer-name': name(e),
    'data-ausgewaehlt': auswahl.includes(e.key),
    'data-ausgeschnitten':
      ablage.modus === 'aus' && (e.art === 'material' ? ablage.materialien.includes(e.key) : e.art === 'ordner' && ablage.ordner.includes(e.b.id)),
    'data-einfuegen': ueber === `vor:${e.key}`,
    ...(e.art === 'material' ? { 'data-material': e.m.name, 'data-bibliothek-eintrag': e.m.name, title: infoText(e.m) } : {}),
    ...(e.art === 'verweis' && e.detail ? { title: e.detail } : {}),
    // Gekürzter Lehrplan-Name: der volle Wortlaut als Hinweis (wie bisher im Themenbaum)
    ...(e.art === 'ordner' && e.b.wortlaut && e.b.wortlaut !== e.b.name ? { title: e.b.wortlaut, 'data-wortlaut': e.b.wortlaut } : {}),
    role: 'row',
    'aria-selected': auswahl.includes(e.key),
    draggable: (e.art === 'material' && !e.link) || e.art === 'ordner' || (e.art === 'verweis' && !!e.fs),
    onDragStart: (ev: React.DragEvent) => ziehStart(e, ev),
    onDragEnd: () => setGezogenerBereich(null),
    onClick: (ev: React.MouseEvent) => klick(e, ev),
    onDoubleClick: () => oeffnen(e),
    onContextMenu: (ev: React.MouseEvent) => {
      ev.preventDefault()
      ev.stopPropagation()
      if (!auswahl.includes(e.key)) setAuswahl([e.key]), setAnker(e.key)
      setMenue({ x: ev.clientX, y: ev.clientY, eintrag: e })
    },
    ...zeiger(e),
    ...(e.art === 'ordner' ? ablageZiel(e.key, e.b, e.b.fachId) : e.art === 'fach' ? ablageZiel(e.key, null, e.fachId) : einreihen(e)),
    style: e.art === 'material' ? ({ '--art': artFarbe(e.m.moduleId) } as React.CSSProperties) : undefined
  })
  const infoText = (m: Material): string => {
    const x = eigenEintrag(m)
    return (x && eigen?.info?.(x)) || m.detail
  }
  const artText = (e: Eintrag): string =>
    e.art === 'fach'
      ? 'Fach'
      : e.art === 'ordner'
        ? 'Ordner'
        : e.art === 'sonder'
          ? e.symbol === 'reihe'
            ? 'Unterrichtsreihe'
            : 'Ordner'
          : e.art === 'verweis'
            ? modul(e.moduleId)?.name ?? e.moduleId
            : modul(e.m.moduleId)?.name ?? e.m.moduleId
  const zahlText = (e: Eintrag): string => {
    if (e.art === 'sonder') {
      const n = e.anzahl
      if (e.symbol === 'reihen') return n === 1 ? '1 Reihe' : `${n} Reihen`
      if (e.symbol === 'freigaben') return n === 1 ? '1 Freigabe' : `${n} Freigaben`
      if (e.symbol === 'fachschaft' || e.ziel.startsWith('fachschaft')) return n === 1 ? '1 Material' : `${n} Materialien`
      if (e.symbol === 'papierkorb') return n === 1 ? '1 gelöschtes' : `${n} gelöschte`
      if (e.symbol === 'eltern' || e.ziel.startsWith('eltern')) return n === 1 ? '1 Brief' : `${n} Briefe`
      return n === 1 ? '1 Material' : `${n} Materialien`
    }
    if (e.art === 'verweis') return e.detail
    if (e.art === 'ordner') {
      const n = anzahlIn(e.b)
      return n === 1 ? '1 Material' : `${n} Materialien`
    }
    if (e.art === 'fach') {
      const n = sichtbar.filter((m) => fachVon(m) === e.fachId).length
      return n === 1 ? '1 Material' : `${n} Materialien`
    }
    return ''
  }

  /** ⋯ am Eintrag: dasselbe Menü wie der Rechtsklick – am iPad leichter zu finden als der lange Druck */
  const punkte = (e: Eintrag): React.ReactNode =>
    e.art === 'fach' ? null : (
      <ActionIcon
        size="sm"
        variant="subtle"
        color="gray"
        className="explorer-punkte"
        aria-label={`Weitere Aktionen für „${name(e)}“`}
        onPointerDown={(ev) => ev.stopPropagation()}
        onPointerUp={(ev) => ev.stopPropagation()}
        onDoubleClick={(ev) => ev.stopPropagation()}
        onClick={(ev) => {
          ev.stopPropagation()
          const r = ev.currentTarget.getBoundingClientRect()
          if (!auswahl.includes(e.key)) (setAuswahl([e.key]), setAnker(e.key))
          setMenue({ x: r.left, y: r.bottom, eintrag: e })
        }}
      >
        <IconDots size={16} />
      </ActionIcon>
    )
  const detailZeile = (e: Eintrag): React.JSX.Element => (
    <div key={e.key} className="explorer-zeile" {...eintragProps(e)}>
      <div className="explorer-zelle explorer-name">
        <span className="explorer-symbol">{symbol(e, false)}</span>
        {umbenennenFeld(e) ?? (
          <>
            <Text size="sm" fw={e.art === 'material' ? 500 : 600} truncate>
              {name(e)}
            </Text>
            {e.art === 'fach' && <FachPunkt fach={e.fachId} groesse={8} />}
            {marken(e)}
          </>
        )}
      </div>
      <div className="explorer-zelle explorer-klein">{artText(e)}</div>
      <div className="explorer-zelle explorer-klein">{e.art === 'material' ? (e.m.grade ? `Kl. ${e.m.grade}` : '') : zahlText(e)}</div>
      <div className="explorer-zelle explorer-klein explorer-datum">
        <span>{e.art === 'material' ? datum(e.m.updatedAt) : e.art === 'verweis' ? datum(e.datum) : ''}</span>
        {punkte(e)}
      </div>
    </div>
  )
  const kachel = (e: Eintrag): React.JSX.Element => (
    <div key={e.key} className="explorer-kachel" {...eintragProps(e)}>
      <div className="explorer-kachel-punkte">{punkte(e)}</div>
      <div className="explorer-kachel-bild">
        {symbol(e, true)}
        {e.art === 'material' && e.link && (
          <span className="explorer-link-gross" aria-hidden>
            <IconLink size={16} />
          </span>
        )}
      </div>
      {umbenennenFeld(e) ?? (
        <>
          <Text size="sm" fw={500} lineClamp={2} ta="center" title={name(e)}>
            {name(e)}
          </Text>
          <Group gap={4} justify="center" wrap="wrap">
            {e.art === 'material' ? (
              <Text size="xs" c="dimmed">
                {[e.m.grade ? `Kl. ${e.m.grade}` : '', datum(e.m.updatedAt)].filter(Boolean).join(' · ')}
              </Text>
            ) : (
              <Text size="xs" c="dimmed">
                {zahlText(e)}
              </Text>
            )}
            {marken(e)}
          </Group>
        </>
      )}
    </div>
  )

  // ---------- Baum ----------

  const baumZweig = (fachId: string, elternId: string | null, tiefe: number): React.ReactNode =>
    kinder(fachId, elternId).map((b) => {
      const k = `bereich:${b.id}`
      const unter = kinder(fachId, b.id).length > 0
      const auf = baumOffen.includes(k)
      const aktiv = ort.bereichId === b.id
      return (
        <div key={b.id}>
          <div
            className="explorer-baum-zeile"
            data-aktiv={aktiv}
            data-baum-ordner={b.name}
            {...(b.wortlaut && b.wortlaut !== b.name ? { title: b.wortlaut, 'data-wortlaut': b.wortlaut } : {})}
            style={{ paddingLeft: 8 + tiefe * 14 }}
            {...ablageZiel(`baum:${b.id}`, b, fachId)}
            draggable
            onDragStart={(ev) => (ev.dataTransfer.setData(MIME_BEREICH, b.id), setGezogenerBereich(b.id))}
            onDragEnd={() => setGezogenerBereich(null)}
            onContextMenu={(ev) => {
              ev.preventDefault()
              setMenue({ x: ev.clientX, y: ev.clientY, eintrag: { art: 'ordner', key: `b:${b.id}`, b } })
            }}
          >
            <ActionIcon
              size="xs"
              variant="subtle"
              color="gray"
              aria-label={auf ? 'Zuklappen' : 'Aufklappen'}
              onClick={() => umschalten(k)}
              style={{ visibility: unter ? 'visible' : 'hidden' }}
            >
              <IconChevronRight size={12} className="explorer-pfeil" data-offen={auf} />
            </ActionIcon>
            <UnstyledButton className="explorer-baum-name" onClick={() => setOrt({ fachId, bereichId: b.id })}>
              <FachOrdnerSymbol fach={fachId} groesse={16} offen={aktiv} />
              <Text size="sm" truncate>
                {b.name}
              </Text>
            </UnstyledButton>
          </div>
          {auf && baumZweig(fachId, b.id, tiefe + 1)}
        </div>
      )
    })
  /** Sonderzweig im Baum (Etappe 2): Unterrichtsreihen › Reihe, Elternbriefe › Schuljahr › Klasse */
  const sonderZweig = (w: Extract<Eintrag, { art: 'sonder' }>, tiefe: number): React.ReactNode => {
    const k = `sonder:${w.ziel}`
    const unter = w.ziel === 'freigaben' || w.ziel.startsWith('reihe:') ? [] : sonderInhalt(w.ziel).filter((x): x is Extract<Eintrag, { art: 'sonder' }> => x.art === 'sonder')
    const auf = baumOffen.includes(k)
    const aktiv = ort.spezial === w.ziel
    const tiefer = sonderTeile(w.ziel).length >= 3
    return (
      <div key={w.key}>
        <div className="explorer-baum-zeile" data-aktiv={aktiv} data-baum-sonder={w.ziel} style={{ paddingLeft: 8 + tiefe * 14 }}>
          <ActionIcon
            size="xs"
            variant="subtle"
            color="gray"
            aria-label={auf ? 'Zuklappen' : 'Aufklappen'}
            onClick={() => umschalten(k)}
            style={{ visibility: unter.length && !tiefer ? 'visible' : 'hidden' }}
          >
            <IconChevronRight size={12} className="explorer-pfeil" data-offen={auf} />
          </ActionIcon>
          <UnstyledButton className="explorer-baum-name" onClick={() => setOrt({ fachId: null, bereichId: null, spezial: w.ziel })}>
            {symbol(w, false)}
            <Text size="sm" fw={tiefe ? 400 : 600} truncate>
              {w.titel}
            </Text>
          </UnstyledButton>
        </div>
        {auf && !tiefer && unter.map((u) => sonderZweig(u, tiefe + 1))}
      </div>
    )
  }
  const baum = (
    <nav className="explorer-baum" aria-label="Ordner" data-explorer-baum>
      <UnstyledButton className="explorer-baum-zeile explorer-baum-name" data-aktiv={!ort.fachId} onClick={() => setOrt({ fachId: null, bereichId: null })}>
        <IconFolderOpen size={16} />
        <Text size="sm" fw={600}>
          Alle Fächer
        </Text>
      </UnstyledButton>
      {faecher.map((f) => {
        const k = `fach:${f}`
        const auf = baumOffen.includes(k)
        const aktiv = ort.fachId === f && !ort.bereichId
        return (
          <div key={f}>
            <div className="explorer-baum-zeile" data-aktiv={aktiv} data-baum-fach={f} {...ablageZiel(`baumfach:${f}`, null, f)}>
              <ActionIcon
                size="xs"
                variant="subtle"
                color="gray"
                aria-label={auf ? 'Zuklappen' : 'Aufklappen'}
                onClick={() => umschalten(k)}
                style={{ visibility: kinder(f, null).length ? 'visible' : 'hidden' }}
              >
                <IconChevronRight size={12} className="explorer-pfeil" data-offen={auf} />
              </ActionIcon>
              <UnstyledButton className="explorer-baum-name" onClick={() => setOrt({ fachId: f, bereichId: null })}>
                <FachPunkt fach={f} groesse={10} />
                <Text size="sm" fw={600} truncate>
                  {fachAnzeige(f)}
                </Text>
              </UnstyledButton>
            </div>
            {auf && baumZweig(f, null, 1)}
          </div>
        )
      })}
      {wurzeln.length > 0 && <div className="explorer-baum-trenner" />}
      {wurzeln.map((w) => w.art === 'sonder' && sonderZweig(w, 0))}
    </nav>
  )

  // ---------- Adresszeile ----------

  const pfad = offenerBereich ? pfadVon(daten, offenerBereich.id) : []
  const adresse = (
    <div
      className="explorer-adresse"
      data-explorer-adresse={
        suche
          ? 'Suche'
          : [
              'Alle Fächer',
              ...(ort.spezial ? sonderPfad(ort.spezial, reiheName, fachAnzeige).map((x) => x.name) : []),
              ...(ort.fachId ? [fachAnzeige(ort.fachId)] : []),
              ...pfad.map((b) => b.name)
            ].join(' › ')
      }
    >
      {suche ? (
        <Text size="sm" fw={600} px={6}>
          Suchergebnisse ({treffer!.length})
        </Text>
      ) : (
        <>
          <UnstyledButton className="explorer-adresse-teil" onClick={() => setOrt({ fachId: null, bereichId: null })}>
            Alle Fächer
          </UnstyledButton>
          {ort.spezial &&
            sonderPfad(ort.spezial, reiheName, fachAnzeige).map((x) => (
              <span key={x.ziel} className="explorer-adresse-stueck">
                <IconChevronRight size={12} className="explorer-trenner" />
                <UnstyledButton className="explorer-adresse-teil" onClick={() => setOrt({ fachId: null, bereichId: null, spezial: x.ziel })}>
                  {x.name}
                </UnstyledButton>
              </span>
            ))}
          {ort.fachId && (
            <>
              <IconChevronRight size={12} className="explorer-trenner" />
              <UnstyledButton
                className="explorer-adresse-teil"
                onClick={() => setOrt({ fachId: ort.fachId, bereichId: null })}
                {...ablageZiel(`adr:${ort.fachId}`, null, ort.fachId)}
              >
                {fachAnzeige(ort.fachId)}
              </UnstyledButton>
            </>
          )}
          {pfad.map((b) => (
            <span key={b.id} className="explorer-adresse-stueck">
              <IconChevronRight size={12} className="explorer-trenner" />
              <UnstyledButton
                className="explorer-adresse-teil"
                onClick={() => setOrt({ fachId: b.fachId, bereichId: b.id })}
                {...ablageZiel(`adr:${b.id}`, b, b.fachId)}
              >
                {b.name}
              </UnstyledButton>
            </span>
          ))}
        </>
      )}
    </div>
  )

  // ---------- Kontextmenü ----------

  const menueInhalt = (z: MenueZiel): React.ReactNode => {
    const e = z.eintrag
    const mehrere = gewaehlt.length > 1 && e && auswahl.includes(e.key)
    const liste = mehrere ? gewaehlt : e ? [e] : []
    const kannEinfuegen = Boolean(ablage.modus && !suche && ort.fachId)
    if (!e)
      return (
        <>
          {ort.fachId && !suche && (
            <Menu.Item leftSection={<IconFolderPlus size={14} />} onClick={neuerOrdnerHier}>
              Neuer Ordner
            </Menu.Item>
          )}
          {moduleId && onNeu && (
            <Menu.Item leftSection={<IconFilePlus size={14} />} onClick={() => void neuHier()}>
              {`Neu: ${modul(moduleId)?.name ?? 'Material'}`}
            </Menu.Item>
          )}
          <Menu.Item leftSection={<IconClipboard size={14} />} disabled={!kannEinfuegen} onClick={() => void einfuegen(zielOrdner, ort.fachId)}>
            Einfügen
          </Menu.Item>
          {zielOrdner && ablage.modus === 'kopie' && ablage.materialien.length > 0 && !suche && (
            <Menu.Item leftSection={<IconLink size={14} />} onClick={() => void verknuepfen(ablage.materialien, zielOrdner)} data-explorer-verknuepfung-einfuegen>
              Als Verknüpfung einfügen
            </Menu.Item>
          )}
          <Menu.Item leftSection={<IconList size={14} />} onClick={() => setAuswahl(keys)}>
            Alles auswählen
          </Menu.Item>
        </>
      )
    if (e.art === 'material' && e.link) {
      const wo = zuordnung(e.m)
      return (
        <>
          <Menu.Item leftSection={<IconFolderOpen size={14} />} onClick={() => oeffnen(e)}>
            Öffnen
          </Menu.Item>
          <Menu.Item
            leftSection={<IconFolderShare size={14} />}
            onClick={() => {
              setOrt({ fachId: bereich(wo)?.fachId ?? fachVon(e.m), bereichId: wo })
              window.setTimeout(() => setAuswahl([schluesselVon(e.m)]), 50)
            }}
            data-explorer-original
          >
            Original anzeigen
          </Menu.Item>
          <Menu.Item leftSection={<IconLinkOff size={14} />} color="red" onClick={() => loeschenFragen(mehrere ? gewaehlt : [e])} data-explorer-verknuepfung-weg>
            Verknüpfung entfernen
          </Menu.Item>
        </>
      )
    }
    if (e.art === 'verweis' && e.korb) {
      const liste = mehrere ? gewaehlt.flatMap((x) => (x.art === 'verweis' && x.korb ? [x.korb] : [])) : [e.korb]
      return (
        <>
          <Menu.Item leftSection={<IconRestore size={14} />} onClick={() => void wiederherstellen(liste)} data-explorer-wiederherstellen>
            Wiederherstellen
          </Menu.Item>
          {!nurPcNetz() && (
            <Menu.Item leftSection={<IconTrashX size={14} />} color="red" onClick={() => setKorbEndgueltig(liste)} data-explorer-endgueltig>
              Endgültig löschen
            </Menu.Item>
          )}
        </>
      )
    }
    if (e.art === 'sonder' && e.symbol === 'papierkorb')
      return (
        <>
          <Menu.Item leftSection={<IconFolderOpen size={14} />} onClick={() => oeffnen(e)}>
            Öffnen
          </Menu.Item>
          {!nurPcNetz() && (
            <Menu.Item leftSection={<IconTrashX size={14} />} color="red" onClick={() => setKorbEndgueltig('alle')} data-explorer-korb-leeren>
              Papierkorb leeren
            </Menu.Item>
          )}
        </>
      )
    if (e.art === 'sonder' || e.art === 'verweis')
      return (
        <>
          <Menu.Item leftSection={<IconFolderOpen size={14} />} onClick={() => oeffnen(e)}>
            {e.art === 'verweis' ? `Öffnen in „${modul(e.moduleId)?.name ?? ''}“` : 'Öffnen'}
          </Menu.Item>
          {e.art === 'verweis' && e.fs && (
            <Menu.Item
              leftSection={<IconCopy size={14} />}
              onClick={() => void fachschaftNach(mehrere ? gewaehlt.flatMap((x) => (x.art === 'verweis' && x.fs ? [x.fs.id] : [])) : [e.fs!.id], null)}
              data-explorer-fs-kopie
            >
              In meine Materialien kopieren
            </Menu.Item>
          )}
        </>
      )
    const x = e.art === 'material' ? eigenEintrag(e.m) : undefined
    return (
      <>
        {!mehrere && (
          <Menu.Item leftSection={<IconFolderOpen size={14} />} onClick={() => oeffnen(e)}>
            {e.art === 'material' && !x ? `Öffnen in „${modul(e.m.moduleId)?.name ?? ''}“` : 'Öffnen'}
          </Menu.Item>
        )}
        {e.art === 'ordner' && !mehrere && (
          <Menu.Item leftSection={<IconFolderPlus size={14} />} onClick={() => setNeuerOrdner({ fachId: e.b.fachId, elternId: e.b.id, name: '' })}>
            Neuer Unterordner
          </Menu.Item>
        )}
        {e.art !== 'fach' && (
          <>
            <Menu.Item
              leftSection={<IconCut size={14} />}
              rightSection={
                <Text size="xs" c="dimmed">
                  Strg+X
                </Text>
              }
              onClick={() => ausschneiden(liste, 'aus')}
            >
              Ausschneiden
            </Menu.Item>
            {liste.some((y) => y.art === 'material') && (
              <Menu.Item
                leftSection={<IconCopy size={14} />}
                rightSection={
                  <Text size="xs" c="dimmed">
                    Strg+C
                  </Text>
                }
                onClick={() => ausschneiden(liste, 'kopie')}
              >
                Kopieren
              </Menu.Item>
            )}
          </>
        )}
        {(e.art === 'ordner' || e.art === 'fach') && !mehrere && (
          <Menu.Item
            leftSection={<IconClipboard size={14} />}
            disabled={!ablage.modus}
            onClick={() => void einfuegen(e.art === 'ordner' ? e.b : null, e.art === 'ordner' ? e.b.fachId : e.fachId)}
          >
            In diesen Ordner einfügen
          </Menu.Item>
        )}
        {e.art === 'ordner' && !mehrere && ablage.modus === 'kopie' && ablage.materialien.length > 0 && (
          <Menu.Item leftSection={<IconLink size={14} />} onClick={() => void verknuepfen(ablage.materialien, e.b)} data-explorer-verknuepfung-einfuegen>
            Als Verknüpfung einfügen
          </Menu.Item>
        )}
        {x && !mehrere && (
          <Menu.Item leftSection={<IconCopy size={14} />} onClick={() => void eigen!.bib.kopieren(x.id)}>
            Kopie anlegen
          </Menu.Item>
        )}
        {e.art === 'material' && (
          <Menu.Item
            leftSection={<IconFolderShare size={14} />}
            onClick={() => setVerschiebenFuer(liste.filter((y) => y.art === 'material').map((y) => y.key))}
          >
            Verschieben nach …
          </Menu.Item>
        )}
        {e.art === 'ordner' && !mehrere && (
          <Menu.Item leftSection={<IconFolderShare size={14} />} onClick={() => setBereichVerschieben(e.b)}>
            Verschieben nach …
          </Menu.Item>
        )}
        {(e.art === 'ordner' || x) && !mehrere && (
          <Menu.Item
            leftSection={<IconPencil size={14} />}
            rightSection={
              <Text size="xs" c="dimmed">
                F2
              </Text>
            }
            onClick={() => umbenennen(e)}
          >
            Umbenennen
          </Menu.Item>
        )}
        {x && !mehrere && eigen?.menue?.(x)}
        {/* Server: eine Kopie in den Fachordner der Fachschaft (wie im ⋯-Menü der Bibliotheken) */}
        {x && !mehrere && <TeilenMenuePunkt moduleId={eigen?.bib.moduleId} id={x.id} name={x.name} />}
        {!nurPcNetz() && e.art !== 'fach' && (
          <Menu.Item
            leftSection={<IconTrash size={14} />}
            color="red"
            rightSection={
              <Text size="xs" c="dimmed">
                Entf
              </Text>
            }
            onClick={() => loeschenFragen(liste)}
          >
            Löschen
          </Menu.Item>
        )}
      </>
    )
  }

  // ---------- Löschen ----------

  /** Kommt diese Art in den Papierkorb? (Rückmeldungen nicht – Löschkonzept) */
  const korbArt = (e: Eintrag): boolean => e.art === 'material' && kommtInPapierkorb(e.m.moduleId)
  const korbEndgueltigLos = async (): Promise<void> => {
    const was = korbEndgueltig
    setKorbEndgueltig(null)
    try {
      if (was === 'alle') await window.api.papierkorb.leeren()
      else for (const k of was ?? []) await window.api.papierkorb.loeschen(k.id)
    } catch (e) {
      notifyError(e)
    }
    korbLaden()
  }

  const loeschenLos = async (): Promise<void> => {
    const liste = loeschen ?? []
    setLoeschen(null)
    const ids = liste.flatMap((e) => (e.art === 'material' && eigenEintrag(e.m) ? [e.m.id] : []))
    if (ids.length && eigen) await eigen.bib.loescheMehrere(ids)
    for (const e of liste) if (e.art === 'ordner') await bereichLoeschen(e.b)
    setAuswahl([])
  }

  // ---------- Werkzeugleiste ----------

  const neuKnopf =
    moduleId && onNeu ? (
      <Button size="compact-sm" leftSection={<IconFilePlus size={14} />} onClick={() => void neuHier()} data-explorer-neu>
        {offenerBereich ? 'Neu in diesem Ordner' : `Neu`}
      </Button>
    ) : ort.fachId ? (
      <Menu withinPortal position="bottom-end">
        <Menu.Target>
          <Button size="compact-sm" leftSection={<IconFilePlus size={14} />}>
            Neu …
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          {sichtbareProgramme
            .filter((m) => arten().includes(m.id))
            .map((m) => (
              <Menu.Item key={m.id} onClick={() => void neuHier(m.id)}>
                {m.name}
              </Menu.Item>
            ))}
        </Menu.Dropdown>
      </Menu>
    ) : null
  const leiste = (
    <div className="explorer-leiste">
      <Group gap={4} wrap="nowrap" className="explorer-nav">
        <Tooltip label="Zurück" withinPortal>
          <ActionIcon variant="default" aria-label="Zurück" onClick={zurueck} disabled={!verlauf.current.length}>
            <IconArrowLeft size={16} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Eine Ebene höher (Rücktaste)" withinPortal>
          <ActionIcon variant="default" aria-label="Eine Ebene höher" onClick={hoch} disabled={!ort.fachId || suche}>
            <IconArrowUp size={16} />
          </ActionIcon>
        </Tooltip>
        {adresse}
      </Group>
      <Group gap={6} wrap="wrap" justify="space-between" mt={6}>
        <Group gap={6} wrap="wrap">
          {neuKnopf}
          {ort.fachId && !suche && (
            <Button size="compact-sm" variant="default" leftSection={<IconFolderPlus size={14} />} onClick={neuerOrdnerHier} data-explorer-neuer-ordner>
              Neuer Ordner
            </Button>
          )}
          {ort.fachId && !offenerBereich && !suche && (
            <FachMenue fachId={ort.fachId} materialien={() => alle.map((m) => ({ ...m, fachId: fachVon(m) }))} onNeu={neuerOrdnerHier} ohneKnopf />
          )}
          {ablage.modus && (
            <Button
              size="compact-sm"
              variant="light"
              leftSection={<IconClipboard size={14} />}
              disabled={!ort.fachId || suche}
              onClick={() => void einfuegen(zielOrdner, ort.fachId)}
              data-explorer-einfuegen
            >
              Einfügen ({ablage.materialien.length + ablage.ordner.length})
            </Button>
          )}
        </Group>
        <Group gap={6} wrap="wrap">
          {(jahrgaenge.length > 1 || jahrgang) && (
            <Select
              size="xs"
              w={130}
              aria-label="Jahrgang"
              data={[
                { value: 'alle', label: 'Alle Jahrgänge' },
                ...[...new Set([...jahrgaenge, ...(jahrgang ? [jahrgang] : [])])].sort((a, b) => a - b).map((g) => ({ value: String(g), label: `Klasse ${g}` }))
              ]}
              value={jahrgang ? String(jahrgang) : 'alle'}
              allowDeselect={false}
              onChange={(v) => setJahrgang(!v || v === 'alle' ? null : Number(v))}
              data-explorer-jahrgang
            />
          )}
          {moduleId && artPlural && (
            <SegmentedControl
              size="xs"
              value={umfang}
              onChange={(v) => setUmfang(v as 'nur' | 'alle')}
              aria-label="Welche Materialien"
              data={[
                { value: 'nur', label: `nur ${artPlural}` },
                { value: 'alle', label: 'alle Materialien' }
              ]}
            />
          )}
          <Select
            size="xs"
            w={170}
            aria-label="Sortierung"
            data={SORTIERUNGEN}
            value={sortierung}
            allowDeselect={false}
            onChange={(v) => v && setSortierung(v as Sortierung)}
          />
          <SegmentedControl
            size="xs"
            value={ansicht}
            onChange={(v) => setAnsicht(v as ExplorerAnsicht)}
            aria-label="Ansicht"
            data-explorer-ansicht
            data={[
              {
                value: 'details',
                label: (
                  <Tooltip label="Details" withinPortal>
                    <IconList size={14} />
                  </Tooltip>
                )
              },
              {
                value: 'symbole',
                label: (
                  <Tooltip label="Große Symbole" withinPortal>
                    <IconLayoutGrid size={14} />
                  </Tooltip>
                )
              }
            ]}
          />
        </Group>
      </Group>
    </div>
  )

  // ---------- Inhalt ----------

  const neuerOrdnerZeile = neuerOrdner && neuerOrdner.fachId === ort.fachId && neuerOrdner.elternId === ort.bereichId && (
    <div className="explorer-zeile explorer-neu" data-explorer-neuer-ordner-zeile>
      <div className="explorer-zelle explorer-name">
        <span className="explorer-symbol">
          <FachOrdnerSymbol fach={neuerOrdner.fachId} groesse={20} />
        </span>
        <TextInput
          size="xs"
          autoFocus
          placeholder="Name des neuen Ordners"
          aria-label="Name des neuen Ordners"
          value={neuerOrdner.name}
          onChange={(ev) => setNeuerOrdner({ ...neuerOrdner, name: ev.currentTarget.value })}
          onKeyDown={(ev) => {
            ev.stopPropagation()
            if (ev.key === 'Enter') void ordnerAnlegen()
            if (ev.key === 'Escape') setNeuerOrdner(null)
          }}
          onBlur={() => void ordnerAnlegen()}
          style={{ flex: 1 }}
        />
      </div>
    </div>
  )
  // Neuer Unterordner aus dem Kontextmenü eines Ordners an anderer Stelle: dorthin wechseln
  useEffect(() => {
    if (neuerOrdner && (neuerOrdner.fachId !== ort.fachId || neuerOrdner.elternId !== ort.bereichId)) {
      const n = neuerOrdner
      setOrt({ fachId: n.fachId, bereichId: n.elternId })
      setNeuerOrdner(n)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [neuerOrdner?.fachId, neuerOrdner?.elternId])

  const leerText = suche
    ? 'Nichts gefunden.'
    : !ort.fachId
    ? jahrgang
      ? `Für Klasse ${jahrgang} gibt es hier noch nichts.`
      : 'Noch keine Materialien.'
    : jahrgang
    ? `In Klasse ${jahrgang} liegt hier noch nichts.`
    : 'Dieser Ordner ist leer. Materialien hierher ziehen oder mit Strg+V einfügen.'
  const inhalt = (
    <div
      className="explorer-inhalt"
      data-explorer-inhalt
      data-ansicht={ansicht}
      onClick={(ev) => ev.target === ev.currentTarget && setAuswahl([])}
      onContextMenu={(ev) => {
        if ((ev.target as HTMLElement).closest('[data-explorer-key]')) return
        ev.preventDefault()
        setAuswahl([])
        setMenue({ x: ev.clientX, y: ev.clientY, eintrag: null })
      }}
      {...(ort.fachId && !suche ? ablageZiel(`hier:${ort.bereichId ?? ort.fachId}`, offenerBereich, ort.fachId) : {})}
    >
      {ort.fachId && !ort.bereichId && !suche && <VorschlagHinweis fachId={ort.fachId} alle={alle} jahrgang={jahrgang} />}
      {ansicht === 'details' ? (
        <div role="grid" aria-label="Inhalt" className="explorer-tabelle">
          <div className="explorer-zeile explorer-kopfzeile" role="row">
            <div className="explorer-zelle explorer-name">Name</div>
            <div className="explorer-zelle explorer-klein">Art</div>
            <div className="explorer-zelle explorer-klein">{ort.fachId || suche ? 'Jg. / Inhalt' : 'Inhalt'}</div>
            <div className="explorer-zelle explorer-klein">Geändert</div>
          </div>
          {neuerOrdnerZeile}
          {eintraege.map(detailZeile)}
        </div>
      ) : (
        <div className="explorer-kacheln" role="grid" aria-label="Inhalt">
          {neuerOrdnerZeile}
          {eintraege.map(kachel)}
        </div>
      )}
      {geladen !== null && !eintraege.length && !neuerOrdner && !(suche && fachschaftTreffer) && (
        <Text c="dimmed" size="sm" ta="center" py="xl" data-explorer-leer data-bereich-leer {...(suche ? { 'data-bibliothek-leer': true } : {})}>
          {leerText}
        </Text>
      )}
    </div>
  )

  const status = (
    <Group justify="space-between" className="explorer-status" gap="xs" wrap="wrap">
      <Text size="xs" c="dimmed" data-explorer-status>
        {eintraege.length === 1 ? '1 Element' : `${eintraege.length} Elemente`}
        {auswahl.length ? ` · ${auswahl.length} ausgewählt` : ''}
      </Text>
      {ablage.modus && (
        <Group gap={6}>
          <Text size="xs" c="dimmed" data-explorer-ablage={ablage.modus}>
            {ablage.materialien.length + ablage.ordner.length} {ablage.modus === 'aus' ? 'ausgeschnitten' : 'kopiert'} – mit Strg+V einfügen
          </Text>
          <Button size="compact-xs" variant="subtle" color="gray" onClick={ablage.leeren}>
            Leeren
          </Button>
        </Group>
      )}
    </Group>
  )

  return (
    <Box className="explorer" data-explorer={moduleId ?? 'alle'}>
      {leiste}
      <div ref={flaeche} className="explorer-flaeche" data-schmal={schmal} tabIndex={0} onKeyDown={tasten} aria-label="Materialübersicht">
        {!schmal && !suche && baum}
        {inhalt}
      </div>
      {status}

      {/* Kontextmenü an der Mausposition */}
      <Menu opened={menue !== null} onChange={(o) => !o && setMenue(null)} withinPortal position="bottom-start" offset={2} closeOnItemClick>
        <Menu.Target>
          <div style={{ position: 'fixed', left: menue?.x ?? 0, top: menue?.y ?? 0, width: 1, height: 1, pointerEvents: 'none' }} />
        </Menu.Target>
        <Menu.Dropdown data-explorer-menue>{menue && menueInhalt(menue)}</Menu.Dropdown>
      </Menu>

      <Modal opened={loeschen !== null} onClose={() => setLoeschen(null)} title="Löschen" size="md">
        <Stack gap="sm" data-explorer-loeschen>
          <Text size="sm">
            {loeschen?.length === 1
              ? loeschen[0].art === 'ordner'
                ? `Ordner „${loeschen[0].b.name}“ löschen? Die Materialien darin bleiben erhalten und rücken eine Ebene höher.`
                : korbArt(loeschen[0])
                  ? `„${name(loeschen[0])}“ löschen? Es liegt danach 30 Tage im Papierkorb und lässt sich dort wiederherstellen.`
                  : `„${name(loeschen[0])}“ endgültig löschen? Exportierte Dateien bleiben erhalten.`
              : `${loeschen?.length ?? 0} Elemente löschen? Materialien kommen für 30 Tage in den Papierkorb (Rückmeldungen werden sofort gelöscht), Ordner geben ihren Inhalt eine Ebene nach oben ab.`}
          </Text>
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={() => setLoeschen(null)}>
              Abbrechen
            </Button>
            <Button color="red" autoFocus onClick={() => void loeschenLos()} data-explorer-loeschen-ja>
              Löschen
            </Button>
          </Group>
        </Stack>
      </Modal>
      {/* Papierkorb (Etappe 4): endgültig löschen bzw. leeren – mit Rückfrage */}
      <Modal opened={korbEndgueltig !== null} onClose={() => setKorbEndgueltig(null)} title="Endgültig löschen" size="md">
        <Stack gap="sm" data-explorer-endgueltig-frage>
          <Text size="sm">
            {korbEndgueltig === 'alle'
              ? 'Den Papierkorb leeren? Alles darin ist danach endgültig weg.'
              : korbEndgueltig?.length === 1
                ? `„${korbEndgueltig[0].name}“ endgültig löschen? Es lässt sich danach nicht mehr wiederherstellen.`
                : `${korbEndgueltig?.length ?? 0} Materialien endgültig löschen? Sie lassen sich danach nicht mehr wiederherstellen.`}
          </Text>
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={() => setKorbEndgueltig(null)}>
              Abbrechen
            </Button>
            <Button color="red" autoFocus onClick={() => void korbEndgueltigLos()} data-explorer-endgueltig-ja>
              Endgültig löschen
            </Button>
          </Group>
        </Stack>
      </Modal>
      <VerschiebenDialog
        schluessel={verschiebenFuer}
        materialien={alle}
        fachVon={fachVon}
        onClose={() => setVerschiebenFuer(null)}
        onFertig={() => setAuswahl([])}
      />
      <BereichVerschiebenDialog bereich={bereichVerschieben} onClose={() => setBereichVerschieben(null)} />
    </Box>
  )
}
