/**
 * Thema und Lernziel vorschlagen – für Lernvideos und neue Hörtexte (10.12.2026, abgestimmt mit der Lehrkraft).
 *
 * Stufe 1 (hier, ohne KI, sofort): Kandidaten aus dem, was die App über die Lerngruppe weiß – laufende Unterrichtsreihe
 * (nächste Schritte mit ihren Lernzielen), Vorwissen (häufige Fehler, Unsicheres; nur Anteile, keine Namen),
 * Lehrwerk-Stand (Grammatik der Unit bzw. Themen des Kapitels, dazu die nächste Unit als Vorbereitung), Materialien der
 * letzten Wochen und das Kerncurriculum (Überthemen des Jahrgangs). Jeder Kandidat trägt seine Herkunft.
 * Stufe 2 (renderer/modules/lernvideos/themenKi.ts, nur auf Knopfdruck): Die KI wählt daraus die videotauglichen,
 * schneidet sie auf ein Video zu und formuliert ein überprüfbares Lernziel mit Schülerfassung.
 *
 * Den Lehrwerk-Stand rät die App nie aus dem Jahrgang (Befund 13.10.2026) – er kommt aus der Lerngruppe.
 */
import { stamme } from './ueberthemen'

export type ThemenZweck = 'video' | 'hoertext'

export type ThemenQuelle = 'reihe' | 'fehler' | 'unsicher' | 'lehrwerk' | 'naechste' | 'kapitel' | 'material' | 'kc' | 'ki'

/** Beschriftung des Herkunfts-Chips */
export const QUELLE_TEXT: Record<ThemenQuelle, string> = {
  reihe: 'Aus der Reihe',
  fehler: 'Häufiger Fehler',
  unsicher: 'Noch unsicher',
  lehrwerk: 'Lehrwerk',
  naechste: 'Nächste Unit',
  kapitel: 'Lehrwerk-Kapitel',
  material: 'Zum Material',
  kc: 'Kerncurriculum',
  ki: 'KI-Vorschlag'
}

export const QUELLE_FARBE: Record<ThemenQuelle, string> = {
  reihe: 'indigo',
  fehler: 'red',
  unsicher: 'orange',
  lehrwerk: 'teal',
  naechste: 'cyan',
  kapitel: 'teal',
  material: 'gray',
  kc: 'grape',
  ki: 'violet'
}

export type VideoArtVorschlag = 'erklaerfilm' | 'notebooklm' | 'clip'

export interface ThemenVorschlag {
  id: string
  thema: string
  /** Fassung für die Lehrkraft (Operator, überprüfbar) */
  lernziel: string
  /** „Nach dem Video kannst du …" (für die Lernenden) */
  ichKann?: string
  quelle: ThemenQuelle
  /** Zusatz zur Herkunft, z. B. „9 von 24", „Green Line 3, Unit 2", Reihentitel */
  hinweis?: string
  /** Nur KI: warum dieses Thema jetzt */
  begruendung?: string
  /** Nur KI, Lernvideos: passende Videoart */
  art?: VideoArtVorschlag
  /** Nur KI, Hörtexte: Textsorte/Situation */
  textsorte?: string
  /** Gibt es schon (eigenes Lernvideo) */
  vorhanden?: { id: string; titel: string }
}

export interface ReiheKontext {
  titel: string
  oberthema?: string
  lernziele: { text: string; ichKann?: string }[]
  /** Schritte der kommenden Stunden (bzw. die ersten, wenn die Reihe keine Termine hat) */
  naechste: { titel: string; lernziele: { text: string; ichKann?: string }[] }[]
}

/** Alles, was in die Vorschläge eingeht – ohne Namen von Lernenden */
export interface ThemenKontext {
  fachId: string
  fach: string
  jahrgang: number
  schulform?: string
  bundesland?: string
  niveau?: string
  /** „Green Line 3, Unit 2" */
  lehrwerk?: string
  reihen?: ReiheKontext[]
  /** Vorwissen: „Titel (6 von 24)" bzw. „Lernziel (erst 30 % erreicht)" */
  unsicher?: string[]
  fehler?: string[]
  behandelt?: string[]
  /** Grammatik der aktuellen bzw. nächsten Unit (Lehrwerk-Stand der Lerngruppe) */
  grammatik?: { aktuell: string[]; naechste: string[]; unit?: string; naechsteUnit?: string }
  /** Themen des Lehrwerk-Kapitels (Hörtexte: Situationen, Orte) */
  kapitel?: { aktuell?: string; naechste?: string }
  /** Titel der Materialien der letzten Wochen */
  materialien?: string[]
  /** Themen aus Kerncurriculum bzw. schulinternem Curriculum für den Jahrgang */
  kc?: string[]
  /** Aktuelles Überthema (aus den letzten Materialien) – steht im KC vorn */
  kcAktuell?: string
  /** Vorhandene eigene Lernvideos (Doppeltes erkennen) */
  vorhanden?: { id: string; titel: string; thema: string }[]
}

const leer = (s: string | undefined): boolean => !s || !s.trim()
const ohneKlammer = (s: string): { text: string; hinweis?: string } => {
  const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(s.trim())
  return m ? { text: m[1].trim(), hinweis: m[2].trim() } : { text: s.trim() }
}
const kurz = (s: string, n = 120): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/**
 * Zwei Themen meinen dasselbe? Wortstämme, mindestens die Hälfte aller vorkommenden gemeinsam (Befund im Test: mit „ein
 * gemeinsames Wort genügt" galt „past progressive" als dasselbe wie „Simple past").
 */
export function aehnlich(a: string, b: string): boolean {
  const x = new Set(stamme(a))
  const y = new Set(stamme(b))
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase()
  const gemeinsam = [...x].filter((w) => y.has(w)).length
  return gemeinsam / new Set([...x, ...y]).size >= 0.5
}

/** Eigenes Lernvideo zum selben Thema */
export function vorhandenesZu(thema: string, vorhanden: ThemenKontext['vorhanden']): { id: string; titel: string } | undefined {
  const v = (vorhanden ?? []).find((x) => aehnlich(thema, x.thema || x.titel))
  return v ? { id: v.id, titel: v.titel || v.thema } : undefined
}

/** Lernziel-Vorlagen der Stufe 1 (die KI formuliert sie in Stufe 2 genauer) */
function ziel(zweck: ThemenZweck, art: 'regel' | 'fehler' | 'sicher' | 'inhalt' | 'situation', thema: string): { lernziel: string; ichKann: string } {
  if (zweck === 'hoertext')
    return {
      lernziel: `Die Lernenden können einem Hörtext zu „${thema}" die Hauptaussagen und wichtige Einzelinformationen entnehmen.`,
      ichKann: `Ich kann einen Hörtext zu „${thema}" verstehen und die wichtigsten Informationen heraushören.`
    }
  switch (art) {
    case 'regel':
      return { lernziel: `Die Lernenden können ${thema} erklären und in eigenen Beispielen richtig anwenden.`, ichKann: `Ich kann ${thema} erklären und richtig anwenden.` }
    case 'fehler':
      return {
        lernziel: `Die Lernenden erkennen den typischen Fehler bei „${thema}", können die richtige Form begründen und wenden sie sicher an.`,
        ichKann: `Ich erkenne den Fehler bei „${thema}" und weiß, wie es richtig geht.`
      }
    case 'sicher':
      return { lernziel: `Die Lernenden können „${thema}" sicher anwenden und ihre Lösung begründen.`, ichKann: `Ich kann „${thema}" sicher anwenden.` }
    default:
      return { lernziel: `Die Lernenden können zentrale Aspekte von „${thema}" erklären.`, ichKann: `Ich kann erklären, worum es bei „${thema}" geht.` }
  }
}

/**
 * Stufe 1: Kandidaten in fester Reihenfolge – was gerade im Unterricht dran ist und was der Gruppe schwerfällt zuerst,
 * dann Lehrwerk, Materialien und Kerncurriculum. Doppelte (gleiche Wortstämme) fallen weg; höchstens `max`.
 */
export function kandidatenAus(k: ThemenKontext, zweck: ThemenZweck, max = 10): ThemenVorschlag[] {
  const aus: ThemenVorschlag[] = []
  const dazu = (quelle: ThemenQuelle, thema0: string, art: Parameters<typeof ziel>[1], extra: Partial<ThemenVorschlag> = {}): void => {
    const thema = kurz(thema0.replace(/\s+/g, ' ').trim(), 110)
    if (leer(thema) || aus.some((v) => aehnlich(v.thema, thema))) return
    const z = ziel(zweck, art, thema)
    const vorhanden = zweck === 'video' ? vorhandenesZu(thema, k.vorhanden) : undefined
    aus.push({ id: `${quelle}-${aus.length}`, thema, ...z, quelle, ...extra, ...(vorhanden ? { vorhanden } : {}) })
  }

  // 1. Laufende Reihe: Schritte der nächsten Stunden mit ihren Lernzielen
  for (const r of k.reihen ?? [])
    for (const s of r.naechste.slice(0, 3)) {
      const lz = s.lernziele[0]
      dazu('reihe', s.titel, 'inhalt', {
        hinweis: r.titel,
        ...(lz?.text ? { lernziel: lz.text } : {}),
        ...(lz?.ichKann ? { ichKann: lz.ichKann } : {})
      })
    }
  // 2. Häufige Fehler und Unsicheres (Grammatik eignet sich für Erklärvideos; Wortlisten nicht)
  if (zweck === 'video') {
    for (const f of (k.fehler ?? []).slice(0, 3)) {
      const { text, hinweis } = ohneKlammer(f)
      dazu('fehler', text, 'fehler', hinweis ? { hinweis } : {})
    }
    for (const u of (k.unsicher ?? []).slice(0, 4)) {
      if (/^wörter\b/i.test(u)) continue
      const { text, hinweis } = ohneKlammer(u)
      dazu('unsicher', text, 'sicher', hinweis ? { hinweis } : {})
    }
  }
  // 3. Lehrwerk: Grammatik der Unit (Video) bzw. Kapitelthema (Hörtext), dann die nächste Unit als Vorbereitung
  const g = k.grammatik
  if (zweck === 'video' && g) {
    for (const p of g.aktuell.slice(0, 3)) dazu('lehrwerk', p, 'regel', { hinweis: [k.lehrwerk?.split(',')[0], g.unit].filter(Boolean).join(', ') || k.lehrwerk })
    for (const p of g.naechste.slice(0, 2)) dazu('naechste', p, 'regel', g.naechsteUnit ? { hinweis: `Vorbereitung ${g.naechsteUnit}` } : {})
  }
  if (zweck === 'hoertext' && k.kapitel) {
    if (k.kapitel.aktuell) dazu('kapitel', k.kapitel.aktuell, 'situation', k.lehrwerk ? { hinweis: k.lehrwerk } : {})
    if (k.kapitel.naechste) dazu('naechste', k.kapitel.naechste, 'situation', { hinweis: 'Vorbereitung' })
  }
  // 4. Materialien der letzten Wochen
  for (const m of (k.materialien ?? []).slice(0, 3)) dazu('material', m, 'inhalt')
  // 5. Kerncurriculum (aktuelles Überthema zuerst)
  const kc = [...(k.kcAktuell ? [k.kcAktuell] : []), ...(k.kc ?? [])]
  for (const t of kc.slice(0, 4)) dazu('kc', t, 'inhalt', t === k.kcAktuell ? { hinweis: 'gerade dran' } : {})
  return aus.slice(0, max)
}

/** Kontext als Text für die KI (ohne Namen; nur, was da ist) */
export function kontextText(k: ThemenKontext): string {
  const z: string[] = [
    `Fach: ${k.fach}; Jahrgang ${k.jahrgang}${k.schulform ? `; Schulform: ${k.schulform}` : ''}${k.bundesland ? `; Bundesland: ${k.bundesland}` : ''}${k.niveau ? `; GER-Niveau: ${k.niveau}` : ''}.`
  ]
  if (k.lehrwerk) z.push(`Lehrwerk-Stand der Lerngruppe: ${k.lehrwerk}.`)
  for (const r of k.reihen ?? []) {
    z.push(`Laufende Unterrichtsreihe: „${r.titel}"${r.oberthema ? ` (Oberthema: ${r.oberthema})` : ''}.`)
    if (r.lernziele.length) z.push(`  Lernziele der Reihe: ${r.lernziele.map((l) => l.text).join(' | ')}`)
    if (r.naechste.length) z.push(`  Als Nächstes dran: ${r.naechste.map((s) => s.titel).join(' | ')}`)
  }
  if (k.fehler?.length) z.push(`Häufige Fehler der Lerngruppe: ${k.fehler.join(' | ')}`)
  if (k.unsicher?.length) z.push(`Noch unsicher: ${k.unsicher.join(' | ')}`)
  if (k.behandelt?.length) z.push(`Schon behandelt: ${k.behandelt.join(' | ')}`)
  if (k.grammatik?.aktuell.length) z.push(`Grammatik der aktuellen Unit: ${k.grammatik.aktuell.join(' | ')}`)
  if (k.grammatik?.naechste.length) z.push(`Grammatik der nächsten Unit: ${k.grammatik.naechste.join(' | ')}`)
  if (k.kapitel?.aktuell) z.push(`Thema des aktuellen Lehrwerk-Kapitels: ${k.kapitel.aktuell}`)
  if (k.kapitel?.naechste) z.push(`Thema des nächsten Kapitels: ${k.kapitel.naechste}`)
  if (k.materialien?.length) z.push(`Materialien der letzten Wochen: ${k.materialien.join(' | ')}`)
  if (k.kcAktuell) z.push(`Aktuelles Thema laut Kerncurriculum: ${k.kcAktuell}`)
  if (k.kc?.length) z.push(`Themen des Kerncurriculums für den Jahrgang: ${k.kc.join(' | ')}`)
  if (k.vorhanden?.length) z.push(`Dazu gibt es schon Lernvideos (nicht noch einmal vorschlagen): ${k.vorhanden.map((v) => v.thema || v.titel).join(' | ')}`)
  return z.join('\n')
}

/** Antwort der KI in Vorschläge (unbrauchbare fallen weg) */
export function kiVorschlaegeAus(
  roh: { vorschlaege?: { thema?: string; lernziel?: string; ichKann?: string; begruendung?: string; quelle?: string; art?: string; textsorte?: string }[] } | null,
  k: ThemenKontext,
  zweck: ThemenZweck
): ThemenVorschlag[] {
  const quellen = new Set<string>(Object.keys(QUELLE_TEXT))
  const arten = new Set(['erklaerfilm', 'notebooklm', 'clip'])
  const aus: ThemenVorschlag[] = []
  for (const r of roh?.vorschlaege ?? []) {
    const thema = String(r.thema ?? '').trim()
    const lernziel = String(r.lernziel ?? '').trim()
    if (!thema || !lernziel || aus.some((v) => v.thema.toLowerCase() === thema.toLowerCase())) continue
    const vorhanden = zweck === 'video' ? vorhandenesZu(thema, k.vorhanden) : undefined
    aus.push({
      id: `ki-${aus.length}`,
      thema: kurz(thema, 110),
      lernziel: kurz(lernziel, 300),
      ...(r.ichKann?.trim() ? { ichKann: kurz(r.ichKann.trim(), 200) } : {}),
      ...(r.begruendung?.trim() ? { begruendung: kurz(r.begruendung.trim(), 220) } : {}),
      quelle: r.quelle && quellen.has(r.quelle) ? (r.quelle as ThemenQuelle) : 'ki',
      ...(zweck === 'video' && r.art && arten.has(r.art) ? { art: r.art as VideoArtVorschlag } : {}),
      ...(zweck === 'hoertext' && r.textsorte?.trim() ? { textsorte: kurz(r.textsorte.trim(), 80) } : {}),
      ...(vorhanden ? { vorhanden } : {})
    })
    if (aus.length >= 5) break
  }
  return aus
}

/** Antwort des Servers für eine Lerngruppe (GET /server/themenkontext?gruppe=) */
export interface ThemenKontextAntwort {
  vorwissen: import('./vorwissenLerngruppe').VorwissenAntwort
  reihen: ReiheKontext[]
  materialien: string[]
  kc: string[]
  kcAktuell?: string
}
