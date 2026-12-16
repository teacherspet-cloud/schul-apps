/**
 * Lernvideos (Etappe 2, 10.12.2026; abgestimmt mit der Lehrkraft): Erklärfilme passend zur Lerngruppe (KI-Drehbuch,
 * Prüfung, Vertonung), Videos aus NotebookLM, eigene Dateien und Links – mit Kontrollfragen und QR-Code.
 * Ein Video je Lerngruppe; Basis- bzw. Plus-Fassung auf Knopfdruck. Löschen: Warnung, 30 Tage Papierkorb.
 *
 * Übersicht neu (16.12.2026, abgestimmt): Filterleiste links (KI-Schlagwörter je Art, Art des Videos, Zuordnung, Fach,
 * Klasse), Sammlungen oben, Kacheln mit Schlagwörtern, Hörprobe (Erklärfilm) bzw. stummer Vorschau (Videodatei am Server),
 * Standleiste und „verwendet in" (shared/components/MedienUebersicht.tsx).
 */
import { ActionIcon, Alert, Badge, Box, Button, Center, Container, Group, Loader, Menu, Modal, SimpleGrid, Stack, Table, Text, TextInput, Tooltip } from '@mantine/core'
import { IconBrandYoutube, IconBulb, IconDots, IconFileUpload, IconLink, IconMovie, IconNotebook, IconPencil, IconPlus, IconRestore, IconSearch, IconSparkles, IconTags, IconTrash } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { sprecherBereit, dauerText, youtubeKennung, zeitSekunden, fuerLernendeFrei, korbBis, LERNVIDEO_KORB_TAGE, liegtImLehrwerk, vorschlaegeFuer, zuordnungenBereinigt, zuordnungSchluessel, type Lernvideo, type VideoStufe, type Zielgruppe } from '@shared/lernvideo'
import { AppKopf } from '../../shared/components/AppKopf'
import { passtAuswahl, SCHLAGWORT_ARTEN, schlagwoerterAusDaten, schlagwoerterVon, swFilter, zaehle, type FilterWert, type MedienQuelle, type Schlagwort } from '@shared/schlagwoerter'
import { AnsichtWahl, BildPlatzhalter, MedienKachel, MedienRaster, MiniFolie, useAnsicht } from '../../shared/components/MedienKachel'
import {
  FilterLeiste,
  MedienLayout,
  ProbeKnopf,
  SammlungsWahl,
  SchlagwortChips,
  SchlagwortFenster,
  SchlagwortHinweis,
  Standleiste,
  useHoerprobe,
  type FilterGruppe
} from '../../shared/components/MedienUebersicht'
import { useSchlagwoerter } from '../../shared/schlagwortDienst'
import { medienAdresse } from './hochladen'
import { WahlKachel } from '../../shared/components/WahlKachel'
import { aufServer } from '../../shared/plattform'
import { useAppSettings, useExperte } from '../../shared/settingsStore'
import { notifyError, notifySuccess } from '../../shared/util'
import { subjectById } from '../arbeitsblatt/model/subjects'
import { holen } from '../onlinetest/serverApi'
import { drehbuchErstellen } from './auftrag'
import { geschaetzteSekunden, zielsprache } from './drehbuch'
import { LernvideoEditor, zielAusLerngruppe } from './LernvideoEditor'
import { useLernvideoStart } from './start'
import { ZuordnungPlaketten } from './ZuordnungWahl'
import { ladeVorwissen } from '../../shared/lerngruppeVorwissen'

type Neu = 'erklaerfilm' | 'notebooklm' | 'datei' | 'link'
/** Sammlungen oben (16.12.2026) */
type Sammlung = 'alle' | 'zuletzt' | 'ohneTon' | 'ohneFragen' | 'frei'
const ZULETZT = 12


const neueId = (): string => `lv${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Neues Video mit Fach, Land und Schulform aus den Einstellungen; Vorschläge aus dem Jahrgang */
/** Filterwerte aus den Zuordnungen aller Videos, gruppiert (Lehrwerk mit Units, Grammatikformen, Themen) */
function zuordnungsOptionen(liste: Lernvideo[]): { group: string; items: { value: string; label: string }[] }[] {
  const lw = new Map<string, string>()
  const formen = new Map<string, string>()
  const themen = new Map<string, string>()
  let ohne = false
  for (const v of liste) {
    if (!v.zuordnungen?.length) ohne = true
    for (const z of v.zuordnungen ?? []) {
      if (z.art === 'thema') themen.set(`s:${zuordnungSchluessel(z)}`, z.name)
      else {
        if (z.buch) {
          lw.set(`b:${z.buch}`, z.buch)
          if (z.unit) lw.set(`u:${z.buch}|${z.unit}`, `${z.buch} › ${z.unit}`)
        }
        if (z.art === 'form') formen.set(`s:${zuordnungSchluessel(z)}`, z.text)
      }
    }
  }
  const sortiert = (m: Map<string, string>): { value: string; label: string }[] =>
    [...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'de', { numeric: true }))
  return [
    { group: 'Lehrwerk', items: sortiert(lw) },
    { group: 'Grammatikform', items: sortiert(formen) },
    { group: 'Thema', items: sortiert(themen) },
    { group: 'Sonstiges', items: ohne && liste.some((v) => v.zuordnungen?.length) ? [{ value: 'ohne', label: 'Ohne Zuordnung' }] : [] }
  ].filter((g) => g.items.length)
}

function passtZuFilter(v: Lernvideo, f: string): boolean {
  if (f === 'ohne') return !v.zuordnungen?.length
  if (f.startsWith('b:')) return liegtImLehrwerk(v, f.slice(2))
  if (f.startsWith('u:')) {
    const [buch, unit] = f.slice(2).split('|')
    return liegtImLehrwerk(v, buch, unit)
  }
  const schluessel = f.slice(2)
  return (v.zuordnungen ?? []).some((z) => zuordnungSchluessel(z) === schluessel)
}

function neuesVideo(art: Neu): Lernvideo {
  const s = useAppSettings.getState().settings
  const fachId = s.eigeneFaecher?.[0] ?? 'englisch'
  const ziel = {
    fachId,
    fach: subjectById(fachId).label,
    jahrgang: 7,
    bundeslandId: s.defaults?.stateId,
    bundesland: s.defaults?.stateId,
    schulformId: s.defaults?.schoolTypeId
  }
  const jetzt = new Date().toISOString()
  return {
    id: neueId(),
    titel: 'Neues Lernvideo',
    art: art === 'notebooklm' ? 'datei' : art,
    thema: '',
    lernziel: '',
    ziel,
    stufe: 'standard',
    ...vorschlaegeFuer(ziel, Boolean(zielsprache(fachId))),
    fragen: [],
    fragenAn: art === 'erklaerfilm',
    // Neue Videos sieht erst nur die Lehrkraft (12.12.2026); „Für Lernende freigeben“ schaltet sie frei
    freigabe: 'vorschau',
    herkunft: art === 'erklaerfilm' ? 'ki' : art === 'notebooklm' ? 'notebooklm' : 'eigen',
    erstellt: jetzt,
    geaendert: jetzt
  }
}

/** Basis- bzw. Plus-Fassung: eigenes Video mit derselben Zielgruppe, das Drehbuch schreibt die KI neu */
function fassung(v: Lernvideo, stufe: Exclude<VideoStufe, 'standard'>): Lernvideo {
  const jetzt = new Date().toISOString()
  const { url: _u, ton: _t, datei: _d, teile: _tl, geloescht: _g, drehbuchFrei: _f, gruppen: _gr, ...rest } = v
  return {
    ...rest,
    freigabe: 'vorschau',
    id: neueId(),
    titel: `${v.titel.replace(/ \((Basis|Plus)\)$/, '')} (${stufe === 'basis' ? 'Basis' : 'Plus'})`,
    stufe,
    grundVideo: v.id,
    drehbuch: undefined,
    fragen: [],
    sprachNiveau: stufe === 'basis' && v.sprachNiveau !== 'einfach' ? 'einfach' : v.sprachNiveau,
    erstellt: jetzt,
    geaendert: jetzt
  }
}

/**
 * Kopie für eine andere Lerngruppe (10.12.2026, Themenvorschläge „gibt es schon"): Thema, Lernziel, Drehbuch und Fragen
 * bleiben, die Zielgruppe ist die neue; Ton, Avatar, Clips, Datei und Adresse gehören zum Original (neu vertonen).
 */
export function kopieFuer(v: Lernvideo, ziel: Zielgruppe): Lernvideo {
  const jetzt = new Date().toISOString()
  const { url: _u, ton: _t, datei: _d, teile: _tl, geloescht: _g, drehbuchFrei: _f, sprecher: _s, grundVideo: _gv, gruppen: _gr, ...rest } = v
  return {
    ...rest,
    freigabe: 'vorschau',
    id: neueId(),
    titel: ziel.lerngruppe ? `${v.titel} (${ziel.lerngruppe.name})` : `${v.titel} (Kopie)`,
    ziel: { ...v.ziel, ...ziel },
    stufe: 'standard',
    drehbuch: v.drehbuch?.map(({ clip: _c, ...s }) => s),
    erstellt: jetzt,
    geaendert: jetzt
  }
}

const standText = (v: Lernvideo): { text: string; farbe: string } => {
  if (v.geloescht) return { text: 'Papierkorb', farbe: 'red' }
  if (v.art === 'erklaerfilm') {
    if (v.sprecher?.status === 'laeuft') return { text: 'Avatar entsteht', farbe: 'blue' }
    if (v.ton && sprecherBereit(v)) return { text: 'Mit Avatar', farbe: 'green' }
    if (v.ton) return { text: 'Vertont', farbe: 'green' }
    if (v.drehbuchFrei) return { text: 'Geprüft', farbe: 'teal' }
    if (v.drehbuch?.length) return { text: 'Drehbuch', farbe: 'yellow' }
    return { text: 'Entwurf', farbe: 'gray' }
  }
  if (v.art === 'datei') return v.datei ? { text: 'Bereit', farbe: 'green' } : { text: 'Ohne Datei', farbe: 'gray' }
  return v.link?.url ? { text: 'Bereit', farbe: 'green' } : { text: 'Ohne Adresse', farbe: 'gray' }
}

/** Art des Videos als Filterwert */
const artWert = (v: Lernvideo): FilterWert => `art:${v.art === 'erklaerfilm' ? 'erklaerfilm' : v.herkunft === 'notebooklm' ? 'notebooklm' : v.art}`
const ARTEN: { wert: FilterWert; text: string }[] = [
  { wert: 'art:erklaerfilm', text: 'Erklärfilme' },
  { wert: 'art:notebooklm', text: 'NotebookLM' },
  { wert: 'art:datei', text: 'Videodateien' },
  { wert: 'art:link', text: 'Links' }
]

/** Was die KI zum Verschlagworten bekommt: Sprechtexte des Drehbuchs, sonst das Transkript */
const quelleVon = (v: Lernvideo): MedienQuelle => ({
  id: `v:${v.id}`,
  art: artText(v),
  titel: v.titel,
  fach: v.ziel.fach,
  jahrgang: v.ziel.jahrgang,
  thema: v.thema,
  lernziel: v.lernziel,
  textSorte: v.art === 'erklaerfilm' ? 'Erklärfilm' : '',
  text: v.drehbuch?.length ? v.drehbuch.map((x) => x.sprechtext).join('\n') : (v.transkript ?? '')
})

/** Ton-Stand für die Standleiste: Erklärfilm vertont, Datei bzw. Adresse vorhanden */
function tonVon(v: Lernvideo): { ton: 'ok' | 'fehlt'; text: string } {
  const st = standText(v)
  if (v.art === 'erklaerfilm') return { ton: v.ton ? 'ok' : 'fehlt', text: v.ton ? st.text.toLowerCase() : `${st.text.toLowerCase()} – nicht vertont` }
  return { ton: st.text === 'Bereit' ? 'ok' : 'fehlt', text: st.text === 'Bereit' ? 'bereit' : st.text.toLowerCase() }
}

const dauer = (v: Lernvideo): string =>
  v.ton?.sekunden ? dauerText(v.ton.sekunden) : v.datei?.sekunden ? dauerText(v.datei.sekunden) : v.drehbuch?.length ? `≈ ${dauerText(geschaetzteSekunden(v))}` : '–'

export default function LernvideosModule(): React.JSX.Element {
  const [liste, setListe] = useState<Lernvideo[] | null>(null)
  const [offen, setOffen] = useState<Lernvideo | null>(null)
  const [suche, setSuche] = useState('')
  // Filterleiste (16.12.2026): Schlagwörter, Art, Zuordnung (Lehrwerk, Unit, Grammatikform, Thema), Fach, Klasse
  const [auswahl, setAuswahl] = useState<FilterWert[]>([])
  const [sammlung, setSammlung] = useState<Sammlung>('alle')
  const [korbAn, setKorbAn] = useState(false)
  const [swOffen, setSwOffen] = useState<Lernvideo | null>(null)
  const probe = useHoerprobe()
  const [abrufe, setAbrufe] = useState<Record<string, number>>({})
  const [loeschen, setLoeschen] = useState<Lernvideo | null>(null)
  const [vorschlagStart, setVorschlagStart] = useState(false)
  // Neue Oberfläche (12.12.2026): Wahl als Kacheln, Kacheln/Liste, Dateien auf die Übersicht ziehen
  const [neuOffen, setNeuOffen] = useState(false)
  const [ziehen, setZiehen] = useState(false)
  const [startDateien, setStartDateien] = useState<File[] | null>(null)
  const [ansicht, setAnsicht] = useAnsicht('lernvideos')
  const experte = useExperte()

  const laden = useCallback(async () => {
    try {
      const l = await window.api.lernvideos.liste()
      setListe(l)
      // Laufende Avatar-Aufträge (Etappe 3) einmal nachfragen – ist einer fertig, die Liste auffrischen
      const laufend = l.filter((x) => x.sprecher?.status === 'laeuft')
      if (laufend.length)
        void Promise.all(laufend.map((x) => window.api.lernvideos.sprecherStand(x.id).catch(() => x))).then((neu) => {
          if (neu.some((x) => x.sprecher?.status !== 'laeuft')) setListe((alt) => alt?.map((y) => neu.find((x) => x.id === y.id) ?? y) ?? alt)
        })
    } catch (e) {
      notifyError(e, 'Lernvideos nicht geladen')
      setListe([])
    }
    if (aufServer())
      void holen<Record<string, { abrufe: number }>>('/server/lernvideo/stand').then(
        (s) => setAbrufe(Object.fromEntries(Object.entries(s).map(([id, x]) => [id, x.abrufe]))),
        () => undefined
      )
  }, [])
  useEffect(() => {
    if (!offen) void laden()
  }, [offen, laden])

  const neu = async (art: Neu, o: { dateien?: File[]; vorschlaege?: boolean; url?: string } = {}): Promise<void> => {
    const roh = neuesVideo(art)
    const v: Lernvideo = o.url ? { ...roh, link: { url: o.url } } : roh
    try {
      await window.api.lernvideos.speichern(v)
      setStartDateien(o.dateien?.length ? o.dateien : null)
      setVorschlagStart(Boolean(o.vorschlaege))
      setOffen(v)
    } catch (e) {
      notifyError(e, 'Lernvideo nicht angelegt')
    }
  }

  // Abkürzung (12.12.2026): Einen Video-Link in die Übersicht einfügen (Strg+V) legt gleich ein Link-Video an
  useEffect(() => {
    if (offen) return
    const einfuegen = (e: ClipboardEvent): void => {
      const ziel = e.target as HTMLElement | null
      if (ziel && (ziel.closest('input, textarea, [contenteditable="true"]') || document.querySelector('.mantine-Modal-root'))) return
      const text = e.clipboardData?.getData('text/plain')?.trim() ?? ''
      if (!/^https?:\/\/\S+$/.test(text)) return
      e.preventDefault()
      void neu('link', { url: text })
    }
    window.addEventListener('paste', einfuegen)
    return () => window.removeEventListener('paste', einfuegen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offen])

  const fassungAnlegen = async (v: Lernvideo, stufe: 'basis' | 'plus'): Promise<void> => {
    const f = fassung(v, stufe)
    try {
      await window.api.lernvideos.speichern(f)
      if (f.art === 'erklaerfilm' && f.thema.trim()) drehbuchErstellen(f)
      setOffen(f)
    } catch (e) {
      notifyError(e, 'Fassung nicht angelegt')
    }
  }

  const korb = async (v: Lernvideo, hinein: boolean): Promise<void> => {
    try {
      await window.api.lernvideos.korb(v.id, hinein)
      notifySuccess(hinein ? `In den Papierkorb gelegt – ${LERNVIDEO_KORB_TAGE} Tage wiederherstellbar` : 'Wiederhergestellt')
      setLoeschen(null)
      await laden()
    } catch (e) {
      notifyError(e, hinein ? 'Nicht gelöscht' : 'Nicht wiederhergestellt')
    }
  }

  // ---------------------------------------------------------------- Schlagwörter und Filter (16.12.2026)
  const lebend = useMemo(() => (liste ?? []).filter((v) => !v.geloescht), [liste])
  const quellen = useMemo(() => (liste ? lebend.map(quelleVon) : null), [liste, lebend])
  const sw = useSchlagwoerter(quellen, !offen)
  const ausDaten = (v: Lernvideo): Schlagwort[] => schlagwoerterAusDaten({ niveau: v.ziel.niveau })
  const schlagwoerter = (v: Lernvideo): Schlagwort[] => schlagwoerterVon(sw.karte[`v:${v.id}`], ausDaten(v))
  const zuOptionen = useMemo(() => zuordnungsOptionen(lebend), [lebend])
  const werte = useMemo(() => {
    const zu = zuOptionen.flatMap((g) => g.items.map((i) => i.value))
    const m = new Map<string, Set<FilterWert>>()
    for (const v of liste ?? []) {
      const w = new Set<FilterWert>(schlagwoerterVon(sw.karte[`v:${v.id}`], schlagwoerterAusDaten({ niveau: v.ziel.niveau })).map(swFilter))
      w.add(artWert(v))
      if (v.ziel.fach) w.add(`fach:${v.ziel.fach}`)
      if (v.ziel.jahrgang) w.add(`kl:${v.ziel.jahrgang}`)
      for (const z of zu) if (passtZuFilter(v, z)) w.add(`zu${z.startsWith('b:') || z.startsWith('u:') ? 'lw' : z === 'ohne' ? 'so' : (zuOptionen.find((g) => g.items.some((i) => i.value === z))?.group === 'Grammatikform' ? 'gf' : 'th')}:${z}`)
      m.set(v.id, w)
    }
    return m
  }, [liste, sw.karte, zuOptionen])
  const gruppen = useMemo((): FilterGruppe[] => {
    const texte = new Map<FilterWert, string>()
    for (const v of lebend) for (const s of schlagwoerterVon(sw.karte[`v:${v.id}`], schlagwoerterAusDaten({ niveau: v.ziel.niveau }))) if (!texte.has(swFilter(s))) texte.set(swFilter(s), s.text)
    const zuGruppe = (name: string, kurz: string): FilterGruppe => ({
      id: `zu${kurz}`,
      titel: name === 'Thema' ? 'Zugeordnetes Thema' : name,
      werte: (zuOptionen.find((g) => g.group === name)?.items ?? []).map((i) => ({ wert: `zu${kurz}:${i.value}`, text: i.label }))
    })
    const faecher = [...new Set(lebend.map((v) => v.ziel.fach).filter(Boolean))].map((f) => ({ wert: `fach:${f}`, text: f }))
    const klassen = [...new Set(lebend.map((v) => v.ziel.jahrgang).filter(Boolean))].sort((a, b) => a - b).map((j) => ({ wert: `kl:${j}`, text: `Klasse ${j}` }))
    const arten = ARTEN.filter((a) => lebend.some((v) => artWert(v) === a.wert))
    return [
      ...SCHLAGWORT_ARTEN.map((a) => ({
        id: a.art,
        titel: a.name,
        werte: [...texte].filter(([f]) => f.startsWith(`${a.art}:`)).map(([wert, text]) => ({ wert, text, farbe: a.farbe }))
      })),
      { id: 'art', titel: 'Art', werte: arten.length > 1 ? arten : [] },
      zuGruppe('Lehrwerk', 'lw'),
      zuGruppe('Grammatikform', 'gf'),
      zuGruppe('Thema', 'th'),
      zuGruppe('Sonstiges', 'so'),
      { id: 'fach', titel: 'Fach', werte: faecher.length > 1 ? faecher : [] },
      { id: 'kl', titel: 'Klasse', werte: klassen.length > 1 ? klassen : [] }
    ]
  }, [lebend, sw.karte, zuOptionen])

  const passtSuche = (v: Lernvideo): boolean => {
    const q = suche.trim().toLowerCase()
    if (!q) return true
    return [v.titel, v.thema, v.ziel.fach, v.ziel.lerngruppe?.name ?? '', ...(v.drehbuch ?? []).map((s) => s.sprechtext), ...schlagwoerter(v).map((s) => s.text)].some((t) =>
      t.toLowerCase().includes(q)
    )
  }
  const inSammlung = (v: Lernvideo, s: Sammlung): boolean => {
    if (s === 'ohneTon') return v.art === 'erklaerfilm' && !v.ton
    if (s === 'ohneFragen') return v.fragen.length === 0
    if (s === 'frei') return fuerLernendeFrei(v)
    return true
  }
  const basis = korbAn ? (liste ?? []).filter((v) => v.geloescht) : lebend
  const gefiltert = basis
    .filter((v) => passtAuswahl(werte.get(v.id) ?? new Set(), auswahl) && passtSuche(v))
    .sort((a, b) => (b.geaendert || '').localeCompare(a.geaendert || ''))
  const sichtbar = korbAn ? gefiltert : sammlung === 'zuletzt' ? gefiltert.slice(0, ZULETZT) : gefiltert.filter((v) => inSammlung(v, sammlung))
  const anzahl = zaehle(
    basis.filter((v) => (korbAn || sammlung === 'zuletzt' || inSammlung(v, sammlung)) && passtSuche(v)).map((v) => werte.get(v.id) ?? new Set<FilterWert>()),
    auswahl
  )
  const umschalten = (f: FilterWert): void => setAuswahl(auswahl.includes(f) ? auswahl.filter((x) => x !== f) : [...auswahl, f])
  const sAnzahl = (s: Sammlung): number => (s === 'zuletzt' ? Math.min(ZULETZT, gefiltert.length) : gefiltert.filter((v) => inSammlung(v, s)).length)
  /** „verwendet in": Lerngruppen (zugewiesen bzw. Zielgruppe) und Lehrwerk-Unit */
  const verwendet = (v: Lernvideo): string | undefined => {
    const gruppenNamen = [...new Set([...(v.gruppen ?? []).map((g) => g.name), ...(v.ziel.lerngruppe ? [v.ziel.lerngruppe.name] : [])])]
    const lw = (v.zuordnungen ?? []).find((z) => z.art !== 'thema' && z.buch)
    const teile = [gruppenNamen.length ? `für ${gruppenNamen.join(', ')}` : '', lw && lw.art !== 'thema' ? [lw.buch, lw.unit].filter(Boolean).join(' › ') : ''].filter(Boolean)
    return teile.length ? teile.join(' · ') : undefined
  }

  // Einstieg aus anderen Apps (start.ts): neues Video mit Vorgaben, Themenvorschläge gleich offen, wenn kein Thema feststeht
  const vorgabe = useLernvideoStart((x) => x.vorgabe)
  useEffect(() => {
    if (!vorgabe) return
    const vg = useLernvideoStart.getState().nimm()
    if (!vg) return
    if (vg.oeffnen) return void oeffnen(vg.oeffnen)
    void (async () => {
      const v = neuesVideo('erklaerfilm')
      let ziel: Zielgruppe = { ...v.ziel }
      if (vg.fachId) ziel = { ...ziel, fachId: vg.fachId, fach: subjectById(vg.fachId).label }
      if (vg.jahrgang) ziel.jahrgang = vg.jahrgang
      if (vg.lehrwerk) ziel.lehrwerk = vg.lehrwerk
      if (vg.lerngruppe) {
        const a = await ladeVorwissen(vg.lerngruppe.id).catch(() => null)
        ziel = a ? { ...ziel, ...zielAusLerngruppe(vg.lerngruppe, a) } : { ...ziel, lerngruppe: vg.lerngruppe }
        // Fach/Jahrgang der aufrufenden App gehen vor (die Lerngruppe kennt nur ihr eigenes Fach)
        if (vg.fachId) ziel = { ...ziel, fachId: vg.fachId, fach: subjectById(vg.fachId).label }
        if (vg.jahrgang) ziel.jahrgang = vg.jahrgang
      }
      const neu: Lernvideo = {
        ...v,
        ziel,
        ...vorschlaegeFuer(ziel, Boolean(zielsprache(ziel.fachId))),
        ...(vg.thema ? { thema: vg.thema, titel: vg.thema } : {}),
        ...(vg.lernziel ? { lernziel: vg.lernziel } : {}),
        ...(vg.ichKann ? { ichKann: vg.ichKann } : {}),
        ...(vg.zuordnungen?.length ? { zuordnungen: zuordnungenBereinigt(vg.zuordnungen) } : {})
      }
      await window.api.lernvideos.speichern(neu)
      setVorschlagStart(!vg.thema)
      setOffen(neu)
    })().catch((e: unknown) => notifyError(e, 'Lernvideo nicht angelegt'))
  }, [vorgabe])

  /** Anderes Lernvideo öffnen („gibt es schon") */
  const oeffnen = async (id: string): Promise<void> => {
    const x = await window.api.lernvideos.holen(id).catch(() => null)
    if (!x) return notifyError(new Error('Das Lernvideo gibt es nicht mehr.'), 'Nicht geöffnet')
    await leerenEntwurfWeg()
    setVorschlagStart(false)
    setOffen(x)
  }
  /** Ein gerade angelegtes, noch leeres Video nicht in der Liste stehen lassen */
  const leerenEntwurfWeg = async (): Promise<void> => {
    if (!offen) return
    const jetzt = await window.api.lernvideos.holen(offen.id).catch(() => null)
    if (jetzt && !jetzt.thema.trim() && !jetzt.drehbuch?.length && !jetzt.datei && !jetzt.link?.url && jetzt.titel === 'Neues Lernvideo')
      await window.api.lernvideos.korb(jetzt.id, true).catch(() => undefined)
  }
  /** Vorhandenes Lernvideo für die Lerngruppe des offenen kopieren: Drehbuch und Fragen bleiben, neu vertonen */
  const kopieren = async (id: string, ziel: Zielgruppe): Promise<void> => {
    const x = await window.api.lernvideos.holen(id).catch(() => null)
    if (!x) return notifyError(new Error('Das Lernvideo gibt es nicht mehr.'), 'Nicht kopiert')
    const k = kopieFuer(x, ziel)
    try {
      await window.api.lernvideos.speichern(k)
      await leerenEntwurfWeg()
      notifySuccess(`Kopie angelegt${ziel.lerngruppe ? ` für ${ziel.lerngruppe.name}` : ''} – bitte prüfen und neu vertonen.`)
      setVorschlagStart(false)
      setOffen(k)
    } catch (e) {
      notifyError(e, 'Nicht kopiert')
    }
  }

  if (offen)
    return (
      <Container size="xl" py="md">
        <LernvideoEditor
          key={offen.id}
          start={offen}
          onZurueck={() => setOffen(null)}
          vorschlaegeOffen={vorschlagStart}
          startDateien={startDateien ?? undefined}
          fassungAnlegen={(stufe) => void fassungAnlegen(offen, stufe)}
          oeffnen={(id) => void oeffnen(id)}
          kopieren={(id, ziel) => void kopieren(id, ziel)}
        />
      </Container>
    )

  const fassungen = (v: Lernvideo): Lernvideo[] => (liste ?? []).filter((x) => x.grundVideo === v.id && !x.geloescht)

  /** Menü je Video (Kachel und Liste) */
  const mehrMenue = (v: Lernvideo): React.ReactNode =>
    v.geloescht ? (
      <Button size="xs" variant="light" leftSection={<IconRestore size={14} />} onClick={() => void korb(v, false)} data-lernvideo-wiederherstellen>
        Wiederherstellen
      </Button>
    ) : (
      <Menu position="bottom-end" withinPortal>
        <Menu.Target>
          <ActionIcon variant="filled" color="dark" radius="xl" size="md" style={{ opacity: 0.85 }} aria-label="Mehr" data-lernvideo-mehr>
            <IconDots size={16} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => setOffen(v)}>
            Öffnen
          </Menu.Item>
          <Menu.Item leftSection={<IconTags size={14} />} onClick={() => setSwOffen(v)} data-lernvideo-schlagwoerter>
            Schlagwörter bearbeiten …
          </Menu.Item>
          {v.stufe === 'standard' && experte && (
            <>
              <Menu.Item onClick={() => void fassungAnlegen(v, 'basis')} data-lernvideo-fassung="basis">
                Basis-Fassung erstellen (Förderung)
              </Menu.Item>
              <Menu.Item onClick={() => void fassungAnlegen(v, 'plus')} data-lernvideo-fassung="plus">
                Plus-Fassung erstellen (Forderung)
              </Menu.Item>
            </>
          )}
          <Menu.Divider />
          <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => setLoeschen(v)} data-lernvideo-loeschen>
            Löschen …
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    )

  const plaketten = (v: Lernvideo): React.ReactNode => {
    if (v.geloescht)
      return (
        <Badge size="xs" color="red" variant="light">
          Papierkorb · bis {new Date(korbBis(v.geloescht)).toLocaleDateString('de-DE')}
        </Badge>
      )
    const t = tonVon(v)
    return (
      <Group gap={10} wrap="wrap">
        <Standleiste ton={t.ton} tonText={t.text} tonIcon={v.art === 'erklaerfilm' ? undefined : <IconMovie size={12} />} fragen={v.fragenAn || v.fragen.length ? v.fragen.length : null} frei={fuerLernendeFrei(v)} />
        {v.stufe !== 'standard' && (
          <Badge size="xs" color={v.stufe === 'basis' ? 'teal' : 'grape'}>
            {v.stufe === 'basis' ? 'Basis' : 'Plus'}
          </Badge>
        )}
        {aufServer() && (abrufe[v.id] ?? 0) > 0 && (
          <Text size="xs" c="dimmed">
            {abrufe[v.id]} Abrufe
          </Text>
        )}
      </Group>
    )
  }

  const leer = liste !== null && !liste.some((v) => !v.geloescht)
  const kachel = (v: Lernvideo): React.ReactNode => {
    const datei = v.art === 'datei' ? (v.teile?.[0]?.fileName ?? v.datei?.fileName) : undefined
    const adresse = datei ? medienAdresse(datei) : null
    return (
      <MedienKachel
        key={v.id}
        titel={v.titel}
        unter={`${v.ziel.fach} · Kl. ${v.ziel.jahrgang}${v.ziel.niveau ? ` · ${v.ziel.niveau}` : ''}`}
        bild={<LernvideoBild v={v} />}
        art={
          <Badge size="xs" variant="filled" color="dark" style={{ opacity: 0.8 }}>
            {artText(v)}
          </Badge>
        }
        sekunden={sekundenVon(v)}
        schlagwoerter={<SchlagwortChips liste={schlagwoerter(v)} aktiv={auswahl} onKlick={korbAn ? undefined : umschalten} />}
        verwendet={verwendet(v)}
        probe={v.ton && !v.geloescht ? <ProbeKnopf spielt={probe.spielt === v.id} onKlick={() => void probe.umschalten(v.id, v.ton!.fileName)} /> : undefined}
        vorschauVideo={adresse && !v.geloescht ? `${adresse}#t=1` : undefined}
        plaketten={plaketten(v)}
        menue={mehrMenue(v)}
        geloescht={Boolean(v.geloescht)}
        onOeffnen={() => !v.geloescht && setOffen(v)}
        data-lernvideo-zeile={v.id}
      />
    )
  }

  return (
    <Container
      size="xl"
      py="md"
      // Abkürzung (12.12.2026): Videodatei auf die Übersicht ziehen legt gleich ein Lernvideo an
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setZiehen(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setZiehen(false)}
      onDrop={(e) => {
        e.preventDefault()
        setZiehen(false)
        const fs = Array.from(e.dataTransfer.files ?? []).filter((f) => /\.(mp4|webm|mov)$/i.test(f.name) || f.type.startsWith('video/'))
        if (fs.length) void neu('datei', { dateien: fs })
        else if (e.dataTransfer.files?.length) notifyError(new Error('Bitte ein Video (MP4, WebM oder MOV) hierher ziehen.'), 'Nicht übernommen')
      }}
      style={ziehen ? { outline: '3px dashed var(--mantine-color-red-5)', outlineOffset: -6, borderRadius: 12 } : undefined}
      data-lernvideo-uebersicht
    >
      <AppKopf
        suche={false}
        links={
          korbAn ? (
            <Text fw={600} c="red">
              Papierkorb
            </Text>
          ) : (
            <SammlungsWahl
              wert={sammlung}
              setWert={setSammlung}
              optionen={[
                { wert: 'alle', text: 'Alle', anzahl: gefiltert.length },
                { wert: 'zuletzt', text: 'Zuletzt bearbeitet', tipp: `Die ${ZULETZT} zuletzt geänderten` },
                { wert: 'ohneTon', text: 'Noch nicht vertont', anzahl: sAnzahl('ohneTon'), tipp: 'Erklärfilme ohne Vertonung' },
                { wert: 'ohneFragen', text: 'Ohne Fragen', anzahl: sAnzahl('ohneFragen'), tipp: 'Ohne Kontrollfragen' },
                { wert: 'frei', text: 'Freigegeben', anzahl: sAnzahl('frei'), tipp: 'Für Lernende freigegeben' }
              ]}
            />
          )
        }
        rechts={
          <Group gap="xs" wrap="nowrap">
            <TextInput leftSection={<IconSearch size={14} />} placeholder="Suchen" w={150} value={suche} onChange={(e) => setSuche(e.currentTarget.value)} data-lernvideo-suche />
            <AnsichtWahl wert={ansicht} aendern={setAnsicht} />
            <Tooltip label={korbAn ? 'Papierkorb schließen' : `Papierkorb (${LERNVIDEO_KORB_TAGE} Tage wiederherstellbar)`}>
              <ActionIcon
                size="lg"
                variant={korbAn ? 'filled' : 'subtle'}
                color={korbAn ? 'red' : 'gray'}
                onClick={() => setKorbAn(!korbAn)}
                aria-label="Papierkorb"
                data-lernvideo-korb
              >
                <IconTrash size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        }
        hauptknopf={
          <Button leftSection={<IconPlus size={16} />} onClick={() => setNeuOffen(true)} data-lernvideo-neu>
            Neues Lernvideo
          </Button>
        }
      />

      {liste === null ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : leer && !korbAn ? (
        // Leerer Zustand: gleich die Wahl statt eines grauen Hinweises
        <Stack mt="lg" gap="sm" data-lernvideo-leer>
          <Text fw={700} size="lg">
            Das erste Lernvideo anlegen
          </Text>
          <NeuWahl waehlen={(a) => void neu(a)} vorschlaege={() => void neu('erklaerfilm', { vorschlaege: true })} />
          <Text size="sm" c="dimmed">
            Tipp: Eine Videodatei einfach hierher ziehen oder einen YouTube-Link einfügen (Strg+V).
          </Text>
        </Stack>
      ) : (
        <Box mt="md">
          <MedienLayout
            aktiv={auswahl.length}
            leiste={<FilterLeiste gruppen={gruppen} anzahl={anzahl} auswahl={auswahl} setAuswahl={setAuswahl} fuss={<SchlagwortHinweis offen={sw.offen} pause={sw.pause} />} />}
          >
            {!sichtbar.length ? (
              <Alert color="gray">{korbAn ? 'Der Papierkorb ist leer.' : 'Keine Lernvideos zu dieser Auswahl.'}</Alert>
            ) : ansicht === 'kacheln' ? (
              <MedienRaster>{sichtbar.map(kachel)}</MedienRaster>
            ) : (
              <Table highlightOnHover verticalSpacing="xs" data-lernvideo-tabelle>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Lernvideo</Table.Th>
                    <Table.Th>Zielgruppe</Table.Th>
                    <Table.Th>Dauer</Table.Th>
                    <Table.Th>Stand</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {sichtbar.map((v) => (
                    <Table.Tr key={v.id} data-lernvideo-zeile={v.id} style={{ cursor: v.geloescht ? undefined : 'pointer' }} onClick={() => !v.geloescht && setOffen(v)}>
                      <Table.Td>
                        <Text fw={600}>{v.titel}</Text>
                        <Text size="xs" c="dimmed">
                          {artText(v)}
                          {v.thema ? ` · ${v.thema}` : ''}
                        </Text>
                        <SchlagwortChips liste={schlagwoerter(v)} max={4} aktiv={auswahl} onKlick={korbAn ? undefined : umschalten} />
                        {Boolean(v.zuordnungen?.length) && (
                          <Box mt={4}>
                            <ZuordnungPlaketten liste={v.zuordnungen!} />
                          </Box>
                        )}
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm">{v.ziel.fach}</Text>
                        <Text size="xs" c="dimmed">
                          Kl. {v.ziel.jahrgang}
                          {v.ziel.niveau ? ` · ${v.ziel.niveau}` : ''}
                          {v.ziel.lerngruppe ? ` · ${v.ziel.lerngruppe.name}` : ''}
                        </Text>
                      </Table.Td>
                      <Table.Td>{dauer(v)}</Table.Td>
                      <Table.Td>{plaketten(v)}</Table.Td>
                      <Table.Td onClick={(e) => e.stopPropagation()}>
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          {mehrMenue(v)}
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </MedienLayout>
        </Box>
      )}

      <SchlagwortFenster
        titel={swOffen ? swOffen.titel : null}
        eintrag={swOffen ? sw.karte[`v:${swOffen.id}`] : undefined}
        ausDaten={swOffen ? ausDaten(swOffen) : []}
        onSpeichern={(n) => sw.aendern(`v:${swOffen!.id}`, n)}
        onSchliessen={() => setSwOffen(null)}
      />

      <Modal opened={neuOffen} onClose={() => setNeuOffen(false)} title="Was für ein Lernvideo?" size="xl" data-lernvideo-neu-fenster>
        <NeuWahl
          waehlen={(a) => {
            setNeuOffen(false)
            void neu(a)
          }}
          vorschlaege={() => {
            setNeuOffen(false)
            void neu('erklaerfilm', { vorschlaege: true })
          }}
        />
      </Modal>

      <Modal opened={Boolean(loeschen)} onClose={() => setLoeschen(null)} title="Lernvideo löschen?" centered>
        {loeschen && (
          <Stack gap="sm">
            <Text size="sm">„{loeschen.titel}" kommt in den Papierkorb und lässt sich {LERNVIDEO_KORB_TAGE} Tage lang wiederherstellen.</Text>
            {loeschen.url && (
              <Alert color="orange" data-lernvideo-loeschen-warnung>
                Das Video hat eine Adresse für Lernende (QR-Code). Sie spielt noch {LERNVIDEO_KORB_TAGE} Tage weiter, danach nicht mehr – gedruckte QR-Codes führen dann ins Leere.
              </Alert>
            )}
            {fassungen(loeschen).length > 0 && (
              <Alert color="yellow">Die Basis- bzw. Plus-Fassung bleibt erhalten ({fassungen(loeschen).map((f) => f.titel).join(', ')}).</Alert>
            )}
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setLoeschen(null)}>
                Abbrechen
              </Button>
              <Button color="red" onClick={() => void korb(loeschen, true)} data-lernvideo-loeschen-bestaetigen>
                In den Papierkorb
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Container>
  )
}

/** Wahl beim Anlegen (12.12.2026, abgestimmt): vier große Kacheln und die Themenvorschläge */
function NeuWahl({ waehlen, vorschlaege }: { waehlen: (a: Neu) => void; vorschlaege: () => void }): React.JSX.Element {
  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="md">
        <WahlKachel
          gross
          farbe="linear-gradient(135deg, var(--mantine-color-grape-5), var(--mantine-color-indigo-7))"
          icon={<IconSparkles size={36} />}
          titel="Erklärfilm mit KI"
          text="Die KI schreibt Folien und Sprechtext passend zur Lerngruppe; nach der Prüfung wird vertont."
          hinweis="KI-Kontingent"
          onClick={() => waehlen('erklaerfilm')}
          data-lernvideo-neu-art="erklaerfilm"
        />
        <WahlKachel
          gross
          farbe="linear-gradient(135deg, var(--mantine-color-teal-5), var(--mantine-color-cyan-7))"
          icon={<IconNotebook size={36} />}
          titel="Video aus NotebookLM"
          text="Steuertext kopieren, in NotebookLM erstellen lassen – die App holt das fertige Video ab."
          hinweis="kostenlos"
          onClick={() => waehlen('notebooklm')}
          data-lernvideo-neu-art="notebooklm"
        />
        <WahlKachel
          gross
          farbe="linear-gradient(135deg, var(--mantine-color-blue-5), var(--mantine-color-blue-8))"
          icon={<IconFileUpload size={36} />}
          titel="Eigene Videodatei"
          text="Eine oder mehrere Dateien hochladen (MP4, WebM, MOV) – mehrere werden Teile eines Videos."
          hinweis="bis 500 MB"
          onClick={() => waehlen('datei')}
          data-lernvideo-neu-art="datei"
        />
        <WahlKachel
          gross
          farbe="linear-gradient(135deg, var(--mantine-color-red-5), var(--mantine-color-red-8))"
          icon={<IconBrandYoutube size={36} />}
          titel="YouTube oder Link"
          text="Fremdes Video einbinden – YouTube datenschutzfreundlich mit Zwei-Klick, Start und Ende wählbar."
          hinweis="kostenlos"
          onClick={() => waehlen('link')}
          data-lernvideo-neu-art="link"
        />
      </SimpleGrid>
      <WahlKachel
        icon={<IconBulb size={22} />}
        titel="Themenvorschläge für meine Klassen"
        text="Passend zu Reihe, Lehrwerk und Kerncurriculum – danach ein Erklärfilm dazu."
        onClick={vorschlaege}
        data-lernvideo-neu-vorschlaege
      />
    </Stack>
  )
}

const artText = (v: Lernvideo): string =>
  v.art === 'erklaerfilm' ? 'Erklärfilm' : v.herkunft === 'notebooklm' ? 'NotebookLM' : v.art === 'datei' ? 'Videodatei' : youtubeKennung(v.link?.url) ? 'YouTube' : 'Link'

const sekundenVon = (v: Lernvideo): number | undefined =>
  v.ton?.sekunden || v.datei?.sekunden || (v.link ? Math.max(0, (zeitSekunden(v.link.ende) ?? 0) - (zeitSekunden(v.link.start) ?? 0)) : 0) || undefined

/** Bild der Kachel: erste Folie, Standbild, YouTube-Vorschaubild (über die App) oder Farbfläche */
function LernvideoBild({ v }: { v: Lernvideo }): React.JSX.Element {
  const erste = v.drehbuch?.[0]
  if (v.art === 'erklaerfilm' && erste) return <MiniFolie ueberschrift={erste.ueberschrift || v.titel} punkte={erste.punkte} />
  if (v.vorschauBild) return <img src={v.vorschauBild} alt="" aria-hidden loading="lazy" />
  const yt = youtubeKennung(v.link?.url)
  if (yt) return <YoutubeBild id={yt} />
  if (v.art === 'erklaerfilm') return <BildPlatzhalter icon={<IconSparkles size={34} />} farbe="grape" />
  if (v.herkunft === 'notebooklm') return <BildPlatzhalter icon={<IconNotebook size={34} />} farbe="teal" />
  if (v.art === 'datei') return <BildPlatzhalter icon={<IconMovie size={34} />} farbe="blue" />
  return <BildPlatzhalter icon={<IconLink size={34} />} farbe="red" />
}

const ytBilder = new Map<string, Promise<string | null>>()
function YoutubeBild({ id }: { id: string }): React.JSX.Element {
  const [bild, setBild] = useState<string | null>(null)
  useEffect(() => {
    let weg = false
    if (!ytBilder.has(id)) ytBilder.set(id, window.api.lernvideos.ytBild(id).catch(() => null))
    void ytBilder.get(id)!.then((b) => !weg && setBild(b))
    return () => void (weg = true)
  }, [id])
  return bild ? <img src={bild} alt="" aria-hidden loading="lazy" /> : <BildPlatzhalter icon={<IconBrandYoutube size={34} />} farbe="red" />
}
