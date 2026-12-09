/**
 * Belege und Zählung je Kriterium (09.12.2026, Konzept „Korrigieren wie auf Papier", Etappe 3, abgestimmt): Jede
 * Markierung gehört zu einem Kriterium der Bewertung – von der Lehrkraft gewählt, von der KI vorgeschlagen oder aus dem
 * Korrekturzeichen abgeleitet. Daraus: Belege je Kriterium, Fehler gezählt (Flüchtigkeit getrennt, Wiederholungsfehler
 * „s. o." nicht doppelt), eine Fehlerquote nur als Information und nur, wo das Land sie nicht ausschließt.
 * Die Lehrkraft entscheidet über Punkte und Stufen; die KI kann sie mit dieser Zählung neu vorschlagen.
 */
import { wortNorm } from './handschrift/lage'
import { spracheRegel } from './laenderRegeln'
import type { Abgabe, RandKommentar, Rueckmeldung } from './model/types'

/** Zeichen der sprachlichen Richtigkeit (gezählt) */
export const SPRACH_ZEICHEN = new Set(['R', 'Z', 'Gr', 'T', 'Sb', 'Art', 'Präp', 'M', 'N', 'Bz', 'Zit', 'Sp', 'K'])
/** Zeichen für Ausdruck, Stil, Wortwahl */
const AUSDRUCK_ZEICHEN = new Set(['A', 'W', 'St', 'Wdh', 'Ausdr', '~', 'Id'])
/** Zeichen für Inhalt und Gedankenführung */
const INHALT_ZEICHEN = new Set(['Inh', 'Log', 'Sa', 'Bg', 'D', 'I', 'f', 'Th'])

const MUSTER: { zeichen: Set<string>; kriterium: RegExp }[] = [
  {
    zeichen: SPRACH_ZEICHEN,
    kriterium: /sprachrichtig|richtigkeit|korrektheit|grammat|orthogra|rechtschreib|accuracy|sprachliche (leistung|richtigkeit)|darstellung/i
  },
  { zeichen: AUSDRUCK_ZEICHEN, kriterium: /ausdruck|stil|wortschatz|wortwahl|vocab|range|spektrum|sprachliche (leistung|gestaltung)|darstellung/i },
  { zeichen: INHALT_ZEICHEN, kriterium: /inhalt|argument|gedank|aufbau|struktur|content|aufgabenerf|aufgabenbez/i }
]

/** Die Kriterien, nach denen bewertet wird: Bewertungstabelle, sonst „Worauf es ankam" */
export function kriterienNamen(r: Rueckmeldung, a: Abgabe): string[] {
  const namen = r.tabelle?.kriterien.length ? r.tabelle.kriterien.map((k) => k.kriterium) : (a.bogen?.kriterien ?? []).map((k) => k.kriterium)
  return [...new Set(namen.map((n) => n.trim()).filter(Boolean))]
}

/**
 * Kriterium eines Kommentars: das gewählte (wenn es noch existiert), sonst aus dem Korrekturzeichen abgeleitet
 * (R → Sprachrichtigkeit, A → Ausdruck, Inh → Inhalt …). `abgeleitet` zeigt, dass niemand es gewählt hat.
 */
export function kriteriumVon(k: Pick<RandKommentar, 'kriterium' | 'zeichen'>, namen: string[]): { name: string; abgeleitet: boolean } | null {
  if (k.kriterium && namen.includes(k.kriterium)) return { name: k.kriterium, abgeleitet: false }
  if (!k.zeichen) return null
  for (const m of MUSTER) {
    if (!m.zeichen.has(k.zeichen)) continue
    const treffer = namen.find((n) => m.kriterium.test(n))
    if (treffer) return { name: treffer, abgeleitet: true }
  }
  return null
}

/** Wiederholungsfehler: gesetzt – oder derselbe Fehler (Zeichen + Wort) steht schon weiter vorn */
export function wiederholungen(rand: RandKommentar[]): Set<string> {
  const gesehen = new Set<string>()
  const out = new Set<string>()
  for (const k of rand) {
    if (k.art !== 'fehler') continue
    const schluessel = `${k.zeichen ?? ''}|${k.zitat.split(/\s+/).map(wortNorm).join(' ')}`
    const auto = Boolean(k.zeichen) && gesehen.has(schluessel)
    if (k.wiederholung === true || (k.wiederholung !== false && auto)) out.add(k.id)
    gesehen.add(schluessel)
  }
  return out
}

export interface KriteriumBelege {
  name: string
  belege: RandKommentar[]
  /** Fehler je Zeichen (gewertet: ohne Wiederholungen) */
  fehler: Record<string, number>
  gewertet: number
  fluechtig: number
  wiederholung: number
  lob: number
}

export interface Zaehlung {
  kriterien: KriteriumBelege[]
  ohneKriterium: RandKommentar[]
  woerter: number
  /** Gewertete Fehler der sprachlichen Richtigkeit (alle Kriterien) */
  sprachfehler: number
  /** Je 100 Wörter – nur als Information; null, wo das Land einen Fehlerquotienten ausschließt */
  je100: number | null
  regel: string
}

/** Belege und Zählung einer Abgabe – nur bestätigte Markierungen zählen (Vorschläge der KI noch nicht) */
export function zaehlung(r: Rueckmeldung, a: Abgabe): Zaehlung {
  const rand = (a.bogen?.rand ?? []).filter((k) => !k.vorschlag)
  const namen = kriterienNamen(r, a)
  const wdh = wiederholungen(rand)
  const kriterien: KriteriumBelege[] = namen.map((name) => ({ name, belege: [], fehler: {}, gewertet: 0, fluechtig: 0, wiederholung: 0, lob: 0 }))
  const ohneKriterium: RandKommentar[] = []
  let sprachfehler = 0
  for (const k of rand) {
    const kr = kriteriumVon(k, namen)
    const ziel = kr ? kriterien.find((x) => x.name === kr.name) : undefined
    if (!ziel) {
      ohneKriterium.push(k)
      if (k.art === 'fehler' && k.zeichen && SPRACH_ZEICHEN.has(k.zeichen) && !wdh.has(k.id)) sprachfehler++
      continue
    }
    ziel.belege.push(k)
    if (k.art === 'lob') ziel.lob++
    if (k.art !== 'fehler') continue
    if (wdh.has(k.id)) {
      ziel.wiederholung++
      continue
    }
    const z = k.zeichen || '–'
    ziel.fehler[z] = (ziel.fehler[z] ?? 0) + 1
    ziel.gewertet++
    if (k.fluechtig) ziel.fluechtig++
    if (k.zeichen && SPRACH_ZEICHEN.has(k.zeichen)) sprachfehler++
  }
  const woerter = a.text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length
  const regel = spracheRegel(r.meta)
  const ohneQuote = /Fehlerquotient ist unzulässig|kein Fehlerquotient/i.test(regel)
  return { kriterien, ohneKriterium, woerter, sprachfehler, je100: ohneQuote || !woerter ? null : Math.round((sprachfehler / woerter) * 1000) / 10, regel }
}

/** Kurztext der Zählung eines Kriteriums: „7 R, 3 Gr · davon 2 Flüchtigkeit · 1 s. o." */
export function zaehlText(k: KriteriumBelege): string {
  const fehler = Object.entries(k.fehler)
    .sort((a, b) => b[1] - a[1])
    .map(([z, n]) => `${n} ${z}`)
    .join(', ')
  return [
    fehler,
    k.fluechtig ? `davon ${k.fluechtig} Flüchtigkeit` : '',
    k.wiederholung ? `${k.wiederholung} s. o. (nicht gewertet)` : '',
    k.lob ? `${k.lob} ✓` : ''
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Die Zählung als Feststellung für die KI (Vorschlag für Punkte und Stufen neu) */
export function zaehlungFuerKi(z: Zaehlung): string {
  const zeilen = z.kriterien.map((k) => {
    const belege = k.belege
      .slice(0, 12)
      .map(
        (b) =>
          `„${b.zitat.slice(0, 60)}"${b.zeichen ? ` (${b.zeichen})` : ''}${b.art === 'lob' ? ' (gelungen)' : ''}${b.text ? `: ${b.text.slice(0, 80)}` : ''}`
      )
      .join('; ')
    return `- ${k.name}: ${zaehlText(k) || 'keine markierten Fehler'}${belege ? ` – Belege: ${belege}` : ''}`
  })
  return [
    'FESTSTELLUNGEN DER LEHRKRAFT AM TEXT (verbindlich – die Markierungen hat die Lehrkraft geprüft):',
    ...zeilen,
    `Umfang: ${z.woerter} Wörter. Gewertete Verstöße gegen die sprachliche Richtigkeit: ${z.sprachfehler}${
      z.je100 != null ? ` (${z.je100} je 100 Wörter)` : ''
    }.`,
    z.regel ? `Regel des Landes: ${z.regel}` : '',
    'Begründe die Punkte bzw. Stufe jedes Kriteriums mit diesen Belegen.'
  ]
    .filter(Boolean)
    .join('\n')
}
