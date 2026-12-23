/**
 * GESCHICHTSERZÄHLUNG als Materialform und Baustein (23.12.2026, abgestimmt mit der Lehrkraft).
 *
 * Fachliche Grundlage (Recherche 22./23.12.2026, ergänzt um didactics/narration.ts):
 *  - Triftigkeit nach Rüsen: empirisch (nichts widerspricht den Quellen), normativ (Perspektive offengelegt),
 *    narrativ (schlüssiger Zusammenhang, Sinn für heute).
 *  - Historischer Kern, fiktiver Rahmen (Pandel): Figuren und Gespräche dürfen erfunden sein, Ereignisse, Daten,
 *    Lebensumstände und Begriffe nicht – und die Erzählung ist als Erzählung gekennzeichnet.
 *  - Personifizierung statt Personalisierung: eine typische Figur der Zeit erlebt die Geschichte, nicht „große Männer".
 *  - Anschaulichkeit, Spannungsbogen, wörtliche Rede, Problem im Mittelpunkt, 5–10 Minuten Vortrag.
 *  - Kein Ersatz für Quellenarbeit: Dekonstruktion danach (Was ist belegt, was erfunden? Aus wessen Sicht?),
 *    Überwältigungsverbot, Handlungsspielräume statt Teleologie, keine Anachronismen, altersgemäß.
 *
 * Fest eingebaut (nicht wählbar, wie in narration.ts): Kennzeichnung über dem Text, mindestens eine
 * Dekonstruktionsaufgabe, keine wörtlichen Zitate realer Personen. Wörtliche Rede ist NUR erfundenen Figuren
 * erlaubt – das prüft die App, deshalb gilt die Rede in „…" hier nicht als erfundenes Quellenzitat.
 *
 * Abgestimmt: Perspektive wählbar (Standard Ich-Figur), alle vier Aufgabenarten, Vertonung mit Erzählstimme und
 * Figurenstimmen über den Hörtext-Weg (AudioBlock → ElevenLabs → Freigabe /h/ → QR-Code), Geräusche nur per Schalter.
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { newId } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { AudioBlock, ErzaehlungSetup, TableBlock, TaskBlock, TextBlock, WorksheetMeta, WsBlock } from '../model/types'
import { hasVerbatimQuote, NARRATION_SUBJECTS } from './narration'

export type ErzaehlAufgabe = NonNullable<ErzaehlungSetup['aufgaben']>[number]
export const ALLE_AUFGABEN: ErzaehlAufgabe[] = ['inhalt', 'fakt', 'perspektive', 'schreiben']
export const STANDARD_ERZAEHLUNG: ErzaehlungSetup = { perspektive: 'ich', laenge: 'mittel', aufgaben: ALLE_AUFGABEN, vertonen: true, figurenstimmen: true }

export const LAENGEN: { value: NonNullable<ErzaehlungSetup['laenge']>; label: string; woerter: number; minuten: number }[] = [
  { value: 'kurz', label: 'kurz (≈ 3 Min.)', woerter: 350, minuten: 3 },
  { value: 'mittel', label: 'mittel (≈ 5 Min.)', woerter: 600, minuten: 5 },
  { value: 'lang', label: 'lang (≈ 8 Min.)', woerter: 900, minuten: 8 }
]
export const PERSPEKTIVEN: { value: NonNullable<ErzaehlungSetup['perspektive']>; label: string; beschreibung: string }[] = [
  { value: 'ich', label: 'Ich-Figur', beschreibung: 'Eine erfundene, typische Figur der Zeit erzählt selbst, was sie erlebt (Personifizierung).' },
  { value: 'aussen', label: 'Erzähler von außen', beschreibung: 'Ein Erzähler begleitet eine erfundene Hauptfigur und weiß etwas mehr als sie.' },
  { value: 'mehrere', label: 'Zwei Sichten', beschreibung: 'Dasselbe Geschehen, erzählt von zwei Figuren mit verschiedenen Interessen.' }
]
export const AUFGABEN_NAMEN: Record<ErzaehlAufgabe, string> = {
  inhalt: 'Inhalt sichern',
  fakt: 'Fakt oder Fiktion',
  perspektive: 'Perspektive prüfen',
  schreiben: 'Umerzählen'
}

/** Geschichtserzählung als Materialform: Geschichte und Politik (wie die Textsorte Erzählung, narration.ts) */
export const erzaehlungMoeglich = (subjectId: string): boolean => NARRATION_SUBJECTS.includes(subjectId)
export const istErzaehlungBlatt = (meta: Pick<WorksheetMeta, 'erzaehlung' | 'subjectId'>): boolean =>
  Boolean(meta.erzaehlung) && erzaehlungMoeglich(meta.subjectId)

export function erzaehlSetup(s?: ErzaehlungSetup): Required<Pick<ErzaehlungSetup, 'perspektive' | 'laenge' | 'aufgaben'>> & ErzaehlungSetup {
  const r = { ...STANDARD_ERZAEHLUNG, ...s }
  const aufgaben = ALLE_AUFGABEN.filter((a) => (r.aufgaben ?? ALLE_AUFGABEN).includes(a))
  // Dekonstruktion ist Pflicht (narration.ts): ohne „Fakt oder Fiktion" und „Perspektive" kommt die Perspektive dazu
  if (!aufgaben.includes('fakt') && !aufgaben.includes('perspektive')) aufgaben.splice(Math.min(1, aufgaben.length), 0, 'perspektive')
  return { ...r, perspektive: r.perspektive ?? 'ich', laenge: r.laenge ?? 'mittel', aufgaben }
}

// ---------- KI-Antwort ----------

export const ERZAEHLUNG_SCHEMA = obj({
  titel: str('kurzer, anschaulicher Titel der Erzählung'),
  zeitOrt: str('Ort und Zeitpunkt der erzählten Handlung, z. B. „Peterswaldau, Juni 1844"'),
  figuren: arr(
    obj({
      name: str('Name, wie er in sprecher steht'),
      beschreibung: str('Stand, Alter, Lage, Interessen'),
      erfunden: enumOf(['ja', 'nein']),
      geschlecht: enumOf(['w', 'm'])
    }),
    'alle Figuren, die erzählen oder wörtlich sprechen'
  ),
  teile: arr(
    obj({
      erzaehler: str('Ich-Erzählung: Name der erzählenden Figur; Erzähler von außen: „Erzähler"'),
      abschnitte: arr(
        obj({
          sprecher: str('„Erzähler" für den Erzähltext (auch bei Ich-Erzählung), sonst der Name der Figur, die wörtlich spricht; „Geräusch" nur wenn erlaubt'),
          text: str('der Text dieses Abschnitts, wörtliche Rede OHNE Anführungszeichen'),
          absatz: enumOf(['ja', 'nein'])
        }),
        'Erzähltext und wörtliche Rede im Wechsel, in Lesereihenfolge'
      )
    }),
    'genau ein Teil; bei zwei Sichten genau zwei Teile'
  ),
  kennzeichnung: arr(
    obj({
      stelle: str('WÖRTLICH aus dem Erzähltext, 3–12 Wörter'),
      art: enumOf(['belegt', 'erfunden']),
      erklaerung: str('belegt: wodurch (Quelle/Forschung, sinngemäß); erfunden: warum erfunden und ob es plausibel ist')
    }),
    '5–6 Stellen, mindestens 2 belegt und 2 erfunden'
  ),
  nachwort: str('2–4 Sätze für die Lernenden: was an der Erzählung belegt ist, was erfunden, und eine offene Frage oder Kontroverse der Forschung'),
  quellenbasis: str('worauf die Erzählung beruht – Quellen und Darstellungen sinngemäß genannt, ohne wörtliche Zitate'),
  glossar: arr(obj({ term: str(), explanation: str() }), '2–5 Begriffe der Zeit, die die Lernenden nicht kennen'),
  fragen: arr(obj({ frage: str(), antwort: str() }), 'Inhalt sichern: 3 Fragen mit Antwort'),
  blindeFlecken: arr(str(), '2–3 Dinge, die die Erzählfigur nicht wissen oder sehen kann (für die Lösung)'),
  gegenperspektive: obj({ figur: str('wer dieselben Ereignisse anders erzählen würde'), unterschied: str('wie und warum anders (für die Lösung)') }),
  schreibauftrag: obj({
    sicht: str('eine andere Figur der Zeit im Nominativ, z. B. „ein junger Soldat, der am 5. Juni 1844 der Menge gegenübersteht" (ohne „aus der Sicht")'),
    hinweis: str('Erwartungshorizont')
  }),
  vergleich: str('nur bei zwei Sichten: Musterlösung zum Vergleich – was beide gleich sehen, wo sie sich unterscheiden und warum (sonst leer)'),
  teacherNote: str('kurzer Hinweis für die Lehrkraft (Einsatz, Vortrag, Grenzen der Erzählung)')
})

export interface ErzaehlAntwort {
  titel?: string
  zeitOrt?: string
  figuren?: { name?: string; beschreibung?: string; erfunden?: string; geschlecht?: string }[]
  teile?: { erzaehler?: string; abschnitte?: { sprecher?: string; text?: string; absatz?: string }[] }[]
  kennzeichnung?: { stelle?: string; art?: string; erklaerung?: string }[]
  nachwort?: string
  quellenbasis?: string
  glossar?: { term?: string; explanation?: string }[]
  fragen?: { frage?: string; antwort?: string }[]
  blindeFlecken?: string[]
  gegenperspektive?: { figur?: string; unterschied?: string }
  schreibauftrag?: { sicht?: string; hinweis?: string }
  vergleich?: string
  teacherNote?: string
}

const s = (x: unknown): string => (typeof x === 'string' ? x.trim() : x == null ? '' : String(x).trim())
const norm = (t: string): string =>
  s(t)
    .toLowerCase()
    .replace(/[„“”"«»‚‘’']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const istErzaehler = (sp: string): boolean => /^(erzähler(in)?|narrator)$/i.test(s(sp))
const istGeraeusch = (sp: string): boolean => /^geräusch$/i.test(s(sp))
const ohneAnfuehrung = (t: string): string => s(t).replace(/^[„“”"»«]+|[„“”"»«]+$/g, '')
/** Artikel am Anfang klein, damit die Angabe mitten im Satz steht („wie ein erfundener Schreiber …") */
const klein = (t: string): string => s(t).replace(/^(Ein|Eine|Einer|Eines|Der|Die|Das|Den|Dem)\b/, (w) => w.toLowerCase())
/** Sicht für den Schreibauftrag: ohne doppeltes „aus der Sicht", ohne Schlusspunkt */
const sichtText = (t: string): string =>
  klein(
    s(t)
      .replace(/^aus\s+(der\s+)?sicht\s+(von\s+)?/i, '')
      .replace(/[.]+$/, '')
  )

export function erzaehlungRegeln(meta: Pick<WorksheetMeta, 'grade' | 'topic'>, setup: ErzaehlungSetup): string {
  const e = erzaehlSetup(setup)
  const laenge = LAENGEN.find((l) => l.value === e.laenge) ?? LAENGEN[1]
  const zwei = e.perspektive === 'mehrere'
  return [
    `GESCHICHTSERZÄHLUNG für Klasse ${meta.grade}: eine erzählende Darstellung zum Thema „${meta.topic}", etwa ${laenge.woerter} Wörter (${
      laenge.minuten
    } Minuten Vortrag)${zwei ? ' – zusammen für beide Teile' : ''}.`,
    e.perspektive === 'ich'
      ? 'PERSPEKTIVE: Eine ERFUNDENE, für die Zeit typische Figur (kein „großer Mann", keine reale Person) erzählt in der Ich-Form, was sie selbst erlebt, sieht und hört. Sie weiß nur, was eine solche Person damals wissen konnte.'
      : e.perspektive === 'aussen'
      ? 'PERSPEKTIVE: Ein Erzähler von außen (er/sie-Form) begleitet eine ERFUNDENE, für die Zeit typische Hauptfigur. Der Erzähler darf Hintergründe erklären, aber nicht auf das spätere Ergebnis hin erzählen.'
      : 'PERSPEKTIVE: ZWEI Teile – dasselbe Geschehen, jeweils in der Ich-Form erzählt von zwei ERFUNDENEN Figuren der Zeit mit verschiedenen Interessen (anderer Stand, andere Lage). Beide sind glaubwürdig; keine ist „die richtige".',
    s(e.figur) ? `Wunsch der Lehrkraft zu Figur, Ort oder Zeitpunkt (umsetzen): ${s(e.figur)}` : '',
    [
      'HISTORISCHER KERN, FIKTIVER RAHMEN:',
      '- Orte, Zeiten, Ereignisse, Lebensumstände, Preise, Arbeitsweisen, Begriffe und belegte Personen sind historisch korrekt (empirische Triftigkeit). Erfunden sind nur die Figuren, ihre Gedanken und Gespräche.',
      '- Reale Personen sprechen NIE wörtlich; was sie sagten, steht nur sinngemäß im Erzähltext. Wörtliche Rede haben nur erfundene Figuren.',
      '- Keine Quellenzitate und keine erfundenen Quellen; worauf die Erzählung beruht, steht sinngemäß in quellenbasis.',
      '- Keine Anachronismen in Dingen, Begriffen, Denkweisen und Sprache; keine Jahreszahl nach dem erzählten Zeitpunkt.',
      '- Keine Teleologie: Die Figuren kennen den Ausgang nicht; zeige Handlungsspielräume, Hoffnungen und Ängste der Zeit.',
      '- Überwältigungsverbot: Die Erzählung legt keine Meinung nahe; Strittiges bleibt strittig (Kontroverse ins nachwort).'
    ].join('\n'),
    [
      'GESTALTUNG:',
      '- Spannungsbogen: Ausgangslage – Problem oder Zuspitzung – Wendepunkt – Ende (offen oder wie belegt).',
      '- Anschaulich: konkrete Alltagsdetails, Sinneseindrücke, Gefühle der Figur – aus Quellen erschlossen, nicht ausgeschmückt bis zum Klischee.',
      `- Wörtliche Rede: mindestens ${
        e.figurenstimmen === false ? 'zwei' : 'drei'
      } kurze Abschnitte, in denen erfundene Figuren sprechen (sprecher = Name der Figur, text ohne Anführungszeichen). JEDE Rede wird im Erzählabschnitt direkt davor oder danach der Figur zugeordnet – natürlich, mit Vor- ODER Nachnamen bzw. Rolle wie in figuren (nicht jedes Mal der volle Name) und einem Verb des Sagens, z. B. „sagt Mutter leise" oder „Friedrich schüttelt den Kopf:"; spricht die Ich-Figur, genügt „antworte ich".`,
      '- Die Figur bleibt in ihrer Zeit: KEIN Satz in der Erzählung sagt, dass sie erfunden oder aus Quellen erschlossen ist – das steht über dem Text und im nachwort.',
      '- Zeitangaben (Tage, Uhrzeiten) folgen in der Erzählung der wirklichen Reihenfolge und widersprechen sich nicht.',
      `- Sprache für Klasse ${meta.grade}: kurze, klare Sätze; Begriffe der Zeit kommen ins glossar.`,
      '- Abschnitt mit absatz „ja" beginnt einen neuen Absatz (etwa alle 60–100 Wörter).',
      e.geraeusche
        ? '- GERÄUSCHE (für die Hörfassung, erlaubt): 2–4 Abschnitte mit sprecher „Geräusch", text = kurze Beschreibung des Klangs (z. B. „Webstühle klappern, gedämpft"). Sie erscheinen nur in der Hörfassung.'
        : '- KEINE Abschnitte mit sprecher „Geräusch".'
    ].join('\n'),
    'KENNZEICHNUNG: 5–6 Stellen WÖRTLICH aus dem Erzähltext (je 3–12 Wörter), mindestens 2 historisch belegt und 2 erfunden, verteilt über den ganzen Text. Erfundene Stellen sind erfundene INHALTE (Erlebnis, Gespräch, Gefühl, Einzelheit) – keine Redebegleitsätze wie „sagt sie leise". Daraus macht die App die Aufgabe „Fakt oder Fiktion".',
    'AUFGABEN-ANGABEN: fragen (3 Inhaltsfragen mit Antwort), blindeFlecken (was die Figur nicht wissen oder sehen kann), gegenperspektive (wer dasselbe anders erzählen würde), schreibauftrag (eine andere Figur der Zeit zum Umerzählen). Die App formuliert die Aufgaben daraus.'
  ]
    .filter(Boolean)
    .join('\n\n')
}

// ---------- Aufbau ----------

export interface ErzaehlPruefung {
  name: string
  ok: boolean
  text: string
}

export interface ErzaehlGebaut {
  bloecke: WsBlock[]
  titel: string
  probleme: string[]
  pruefungen: ErzaehlPruefung[]
  /** Der Text, wie er auf dem Blatt steht (für die Faktenprüfung) */
  text: string
}

const jahrAus = (t: string): number | null => {
  const m = s(t).match(/\b(\d{3,4})\b/)
  return m ? Number(m[1]) : null
}

/** Erzähltext eines Teils: Erzählabschnitte als Prosa, wörtliche Rede in „…", Geräusche nur in der Hörfassung */
function teilText(abschnitte: { sprecher: string; text: string; absatz: boolean }[]): string {
  const absaetze: string[] = []
  let nachRede = false
  for (const a of abschnitte) {
    if (istGeraeusch(a.sprecher) || !a.text) continue
    const erz = istErzaehler(a.sprecher)
    const stueck = erz ? a.text : `„${ohneAnfuehrung(a.text)}“`
    // Praxislauf 23.12.2026: der Begleitsatz direkt nach einer Rede („Mutter sagt es leise.") bleibt bei ihr
    if ((a.absatz && !(erz && nachRede)) || !absaetze.length) absaetze.push(stueck)
    else absaetze[absaetze.length - 1] = `${absaetze[absaetze.length - 1]} ${stueck}`
    nachRede = !erz
  }
  return absaetze.join('\n\n')
}

export function erzaehlungBloecke(meta: Pick<WorksheetMeta, 'grade' | 'topic'>, setup: ErzaehlungSetup, d: ErzaehlAntwort): ErzaehlGebaut {
  const e = erzaehlSetup(setup)
  const probleme: string[] = []
  const titel = s(d.titel) || `Erzählung: ${meta.topic}`
  const figuren = (d.figuren ?? []).map((f) => ({
    name: s(f.name),
    beschreibung: s(f.beschreibung),
    erfunden: s(f.erfunden) !== 'nein',
    geschlecht: s(f.geschlecht) === 'm' ? ('m' as const) : ('w' as const)
  }))
  const figurVon = (name: string): (typeof figuren)[number] | undefined => figuren.find((f) => norm(f.name) === norm(name))
  const teile = (d.teile ?? [])
    .map((t) => ({
      erzaehler: s(t.erzaehler),
      abschnitte: (t.abschnitte ?? [])
        .map((a) => ({ sprecher: s(a.sprecher) || 'Erzähler', text: s(a.text), absatz: s(a.absatz) === 'ja' }))
        .filter((a) => a.text && (e.geraeusche || !istGeraeusch(a.sprecher)))
    }))
    .filter((t) => t.abschnitte.length)
  const soll = e.perspektive === 'mehrere' ? 2 : 1
  if (teile.length !== soll)
    probleme.push(`Die Erzählung braucht ${soll === 2 ? 'genau zwei Teile (zwei Sichten)' : 'genau einen Teil'} (geliefert: ${teile.length}).`)
  const nutzTeile = teile.slice(0, soll)

  // Text auf dem Blatt
  const text = nutzTeile
    .map((t, i) => {
      const f = figurVon(t.erzaehler)
      const kurzBeschreibung = (f?.beschreibung ?? '')
        .split(/[;:.]/)[0]
        .replace(/^erfundene[rs]?\s+/i, '')
        .trim()
      const kopf = soll === 2 ? `**${i + 1}. Sicht: ${f?.name || t.erzaehler}${kurzBeschreibung ? ` (${kurzBeschreibung})` : ''}**\n\n` : ''
      return `${kopf}${teilText(t.abschnitte)}`
    })
    .join('\n\n')
  const woerter = text
    .replace(/\*\*[^*]*\*\*/g, '')
    .split(/\s+/)
    .filter(Boolean).length
  const laenge = LAENGEN.find((l) => l.value === e.laenge) ?? LAENGEN[1]
  if (woerter < laenge.woerter * 0.65 || woerter > laenge.woerter * 1.45)
    probleme.push(`Die Erzählung hat ${woerter} Wörter – gewünscht sind etwa ${laenge.woerter} (${laenge.label}).`)

  // Perspektive: Ich-Figur erfunden, Ich-Form
  if (e.perspektive !== 'aussen')
    for (const t of nutzTeile) {
      const f = figurVon(t.erzaehler)
      if (!f) probleme.push(`Die erzählende Figur „${t.erzaehler}" fehlt in figuren.`)
      else if (!f.erfunden)
        probleme.push(`„${f.name}" ist eine reale Person – eine Ich-Erzählung legt ihr erfundene Gedanken in den Mund. Die Ich-Figur muss erfunden sein.`)
      const prosa = t.abschnitte
        .filter((a) => istErzaehler(a.sprecher))
        .map((a) => a.text)
        .join(' ')
      if (!/\b(ich|mir|mich|mein\w*)\b/i.test(prosa)) probleme.push(`Der Teil von „${t.erzaehler}" ist nicht in der Ich-Form erzählt.`)
    }

  // Wörtliche Rede: nur erfundene Figuren; im Erzähltext keine Zitate
  const rede = nutzTeile.flatMap((t) => t.abschnitte.filter((a) => !istErzaehler(a.sprecher) && !istGeraeusch(a.sprecher)))
  const realeSprecher = [...new Set(rede.map((a) => a.sprecher).filter((n) => figurVon(n)?.erfunden === false))]
  if (realeSprecher.length)
    probleme.push(`Reale Personen sprechen wörtlich (${realeSprecher.join(', ')}) – das wären erfundene Zitate. Ihre Äußerungen nur sinngemäß im Erzähltext.`)
  const unbekannt = [...new Set(rede.map((a) => a.sprecher).filter((n) => !figurVon(n)))]
  if (unbekannt.length) probleme.push(`Sprecher ohne Eintrag in figuren: ${unbekannt.join(', ')}.`)
  const mindRede = e.figurenstimmen === false ? 2 : 3
  if (rede.length < mindRede) probleme.push(`Zu wenig wörtliche Rede: ${rede.length} Abschnitt(e), nötig mindestens ${mindRede}.`)
  // Praxislauf 23.12.2026: jede Rede braucht im Erzähltext daneben den Namen der Figur (bei der Ich-Figur reicht „ich")
  const ohneZuordnung = nutzTeile.flatMap((t) =>
    t.abschnitte.flatMap((a, i) => {
      if (istErzaehler(a.sprecher) || istGeraeusch(a.sprecher)) return []
      const nachbar = (j: number, vorn: boolean): string => {
        const b = t.abschnitte[j]
        return b && istErzaehler(b.sprecher) ? (vorn ? b.text.slice(-140) : b.text.slice(0, 140)) : ''
      }
      const umgebung = norm(`${nachbar(i - 1, true)} ${nachbar(i + 1, false)}`)
      const namen = norm(a.sprecher)
        .split(' ')
        .filter((w) => w.length >= 3)
      const ich = norm(a.sprecher) === norm(t.erzaehler) && /\b(ich|mir|mich)\b/.test(umgebung)
      return ich || namen.some((w) => new RegExp(`(^|[^a-zäöüß])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(umgebung))
        ? []
        : [`„${ohneAnfuehrung(a.text).slice(0, 50)}" (${a.sprecher})`]
    })
  )
  if (ohneZuordnung.length)
    probleme.push(
      `Wörtliche Rede ohne Zuordnung im Text: ${ohneZuordnung.join(
        ', '
      )} – direkt davor oder danach steht im Erzählabschnitt, wer spricht (Name und Verb des Sagens).`
    )
  const selbst = nutzTeile
    .flatMap((t) => t.abschnitte.filter((a) => istErzaehler(a.sprecher)).map((a) => a.text))
    .join(' ')
    .match(/[^.!?]*\b(erfunden\w*|ausgedacht\w*|fiktiv\w*|nicht wirklich gegeben|(quellen|berichten)\b[^.!?]{0,40}erschlossen)\b[^.!?]*[.!?]?/i)
  if (selbst)
    probleme.push(
      `Die Erzählung kommentiert sich selbst („${selbst[0].trim()}") – dass die Figur erfunden ist, steht über dem Text und im nachwort; die Figur bleibt in ihrer Zeit.`
    )
  if (nutzTeile.some((t) => t.abschnitte.some((a) => istErzaehler(a.sprecher) && hasVerbatimQuote(a.text))))
    probleme.push(
      'Im Erzähltext steht ein Zitat in Anführungszeichen – keine wörtlichen Quellenzitate; wörtliche Rede nur als eigener Abschnitt einer erfundenen Figur.'
    )

  // Keine Jahreszahl nach dem erzählten Zeitpunkt (Ich-Figuren kennen die Zukunft nicht)
  const jahr = jahrAus(s(d.zeitOrt))
  if (jahr !== null && e.perspektive !== 'aussen') {
    const spaeter = (text.match(/\b\d{3,4}\b/g) ?? []).map(Number).filter((j) => j > jahr && j <= 2100)
    if (spaeter.length) probleme.push(`Die Erzählung nennt das Jahr ${spaeter[0]} – die Figuren erleben ${jahr} und kennen die Zukunft nicht.`)
  }

  // Kennzeichnung: wörtlich, beide Arten
  const textNorm = norm(text.replace(/\*\*/g, ''))
  const kennz = (d.kennzeichnung ?? [])
    .map((k) => ({
      stelle: ohneAnfuehrung(s(k.stelle)),
      art: s(k.art) === 'erfunden' ? ('erfunden' as const) : ('belegt' as const),
      erklaerung: s(k.erklaerung)
    }))
    .filter((k) => k.stelle)
  const fehlt = kennz.filter((k) => !textNorm.includes(norm(k.stelle)))
  if (fehlt.length) probleme.push(`Diese Stellen der Kennzeichnung stehen nicht wörtlich im Text: ${fehlt.map((k) => `„${k.stelle}"`).join(', ')}.`)
  const gueltig = kennz.filter((k) => !fehlt.includes(k)).sort((a, b) => textNorm.indexOf(norm(a.stelle)) - textNorm.indexOf(norm(b.stelle)))
  const belegt = gueltig.filter((k) => k.art === 'belegt').length
  const erfunden = gueltig.length - belegt
  if (e.aufgaben.includes('fakt') && (belegt < 2 || erfunden < 2 || gueltig.length < 4))
    probleme.push(`Für „Fakt oder Fiktion" fehlen Stellen: ${belegt} belegte und ${erfunden} erfundene (nötig je mindestens 2, zusammen 4–6).`)

  // Angaben für die übrigen Aufgaben
  const fragen = (d.fragen ?? []).map((f) => ({ frage: s(f.frage), antwort: s(f.antwort) })).filter((f) => f.frage)
  if (e.aufgaben.includes('inhalt') && fragen.length < 2) probleme.push('Für „Inhalt sichern" fehlen Fragen (nötig: 3).')
  const flecken = (d.blindeFlecken ?? []).map(s).filter(Boolean)
  const gegen = { figur: s(d.gegenperspektive?.figur), unterschied: s(d.gegenperspektive?.unterschied) }
  if (e.aufgaben.includes('perspektive') && (flecken.length < 2 || !gegen.figur))
    probleme.push('Für „Perspektive prüfen" fehlen blindeFlecken (2–3) oder die gegenperspektive.')
  const schreib = { sicht: s(d.schreibauftrag?.sicht), hinweis: s(d.schreibauftrag?.hinweis) }
  if (e.aufgaben.includes('schreiben') && !schreib.sicht) probleme.push('Für „Umerzählen" fehlt die Sicht im schreibauftrag.')

  // ---- Bausteine
  // Erzähler von außen (Praxislauf 23.12.2026): die Hauptfigur ist die erste erfundene Figur, nicht „Erzähler"
  const haupt = figurVon(nutzTeile[0]?.erzaehler ?? '') ?? (e.perspektive === 'aussen' ? figuren.find((f) => f.erfunden) : undefined)
  const textBlock: TextBlock = {
    id: newId(),
    type: 'text',
    title: titel,
    body: text,
    lineNumbers: true,
    source: '',
    // nur Begriffe, die im Text vorkommen (sonst Fußnote ohne Zahl im Text)
    glossary: (d.glossar ?? [])
      .map((g) => ({ term: s(g.term), explanation: s(g.explanation) }))
      .filter((g) => g.term && g.explanation && norm(text).includes(norm(g.term).slice(0, Math.max(4, norm(g.term).length - 2)))),
    narration: {
      perspective: e.perspektive === 'aussen' ? 'er' : 'ich',
      fictional: e.perspektive === 'aussen' ? true : haupt?.erfunden !== false,
      redeErfunden: !realeSprecher.length
    }
  }
  const bloecke: WsBlock[] = [textBlock]
  // QR-Code VOR dem Text (Praxislauf 23.12.2026): erst scannen, dann mitlesen – sonst rutscht der Kasten auf Seite 2
  if (e.vertonen !== false) bloecke.unshift(hoerfassung(textBlock, nutzTeile, figuren, e, s(d.zeitOrt)))

  const aufgaben: TaskBlock[] = []
  const task = (
    instruction: string,
    answer: TaskBlock['answer'],
    solution: string,
    afb: 'I' | 'II' | 'III',
    minuten: number,
    parts: TaskBlock['parts'] = []
  ): TaskBlock => ({
    id: newId(),
    type: 'task',
    instruction,
    operator: (/\*\*([^*]+)\*\*/.exec(instruction)?.[1] ?? '').toLowerCase(),
    afb,
    afbReason: 'Geschichtserzählung',
    socialForm: 'EA',
    answer,
    parts,
    solution,
    points: 0,
    minutes: minuten
  })
  const teil = (instruction: string, solution: string, zeilen = 3): TaskBlock['parts'][number] => ({
    id: newId(),
    instruction,
    answer: { ...emptyAnswer('lines'), count: zeilen },
    solution
  })
  for (const a of e.aufgaben) {
    if (a === 'inhalt' && fragen.length)
      aufgaben.push(
        task(
          '**Beantworte** die Fragen zur Erzählung.',
          { ...emptyAnswer('none') },
          '',
          'I',
          8,
          fragen.slice(0, 4).map((f) => teil(f.frage, f.antwort, 2))
        )
      )
    if (a === 'fakt' && gueltig.length)
      aufgaben.push(
        task(
          '**Prüfe** diese Stellen der Erzählung: Ist das historisch belegt oder erfunden? **Begründe** jeweils kurz.',
          {
            ...emptyAnswer('tableFill'),
            headers: ['Stelle in der Erzählung', 'belegt oder erfunden?', 'Begründung'],
            rows: gueltig.map((k) => [`„${k.stelle}"`, '', '']),
            solutionRows: gueltig.map((k) => [`„${k.stelle}"`, k.art, k.erklaerung])
          },
          gueltig.map((k) => `„${k.stelle}": ${k.art} – ${k.erklaerung}`).join('\n'),
          'II',
          10
        )
      )
    if (a === 'perspektive' && (flecken.length || gegen.figur)) {
      const erster =
        e.perspektive === 'mehrere'
          ? teil(
              '**Vergleiche** die beiden Sichten: Was sehen beide gleich, wo unterscheiden sie sich – und warum?',
              s(d.vergleich) || nutzTeile.map((t) => `${t.erzaehler}: ${figurVon(t.erzaehler)?.beschreibung ?? ''}`).join(' · '),
              5
            )
          : teil(
              e.perspektive === 'aussen'
                ? '**Beschreibe**, wessen Erleben der Erzähler folgt: Stand, Lage und Interessen der Hauptfigur.'
                : '**Beschreibe**, wer erzählt: Stand, Lage und Interessen der Erzählfigur.',
              haupt?.beschreibung ?? '',
              3
            )
      aufgaben.push(
        task('**Untersuche** die Perspektive der Erzählung.', { ...emptyAnswer('none') }, '', 'III', 12, [
          erster,
          ...(flecken.length
            ? [
                teil(
                  `**Nenne** zwei Dinge, die die ${e.perspektive === 'aussen' ? 'Hauptfigur' : 'Erzählfigur'} nicht wissen oder nicht sehen kann.`,
                  flecken.join(' · '),
                  3
                )
              ]
            : []),
          ...(gegen.figur
            ? [
                teil(
                  `**Erläutere**, wie ${klein(gegen.figur)}${gegen.figur.includes(',') ? ',' : ''} dieselben Ereignisse erzählen würde.`,
                  gegen.unterschied,
                  4
                )
              ]
            : [])
        ])
      )
    }
    if (a === 'schreiben' && schreib.sicht)
      aufgaben.push(
        task(
          `**Erzähle** einen Abschnitt der Geschichte neu – aus einer anderen Sicht: ${sichtText(
            schreib.sicht
          )} (etwa 150 Wörter). Belegte Ereignisse bleiben gleich, Erfundenes darf sich ändern. **Unterstreiche** danach zwei Stellen, die du erfunden hast.`,
          { ...emptyAnswer('lines'), count: 14 },
          schreib.hinweis,
          'III',
          20
        )
      )
  }
  bloecke.push(...aufgaben)
  const nachwort = s(d.nachwort)
  if (nachwort || s(d.quellenbasis))
    bloecke.push({
      id: newId(),
      type: 'text',
      title: 'Was wir wissen – und was nicht',
      body: [nachwort, s(d.quellenbasis) ? `Die Erzählung stützt sich auf: ${s(d.quellenbasis)}` : ''].filter(Boolean).join('\n\n'),
      lineNumbers: false,
      source: '',
      glossary: []
    } as TextBlock)

  const pruefungen: ErzaehlPruefung[] = [
    { name: 'Länge', ok: !probleme.some((p) => p.includes('Wörter –')), text: `${woerter} Wörter (gewünscht etwa ${laenge.woerter}).` },
    {
      name: 'Wörtliche Rede nur erfundener Figuren',
      ok: !realeSprecher.length && !unbekannt.length,
      text: realeSprecher.length
        ? `Reale Personen sprechen wörtlich: ${realeSprecher.join(', ')}.`
        : `${rede.length} Abschnitte wörtliche Rede, alle von erfundenen Figuren.`
    },
    {
      name: 'Kennzeichnung belegt/erfunden',
      ok: !fehlt.length && belegt >= 2 && erfunden >= 2,
      text: `${belegt} belegte, ${erfunden} erfundene Stellen${
        fehlt.length ? `; nicht wörtlich im Text: ${fehlt.length}` : ''
      }. Bitte die belegten Angaben beim Durchsehen prüfen.`
    },
    {
      name: 'Dekonstruktion',
      ok: e.aufgaben.includes('fakt') || e.aufgaben.includes('perspektive'),
      text: `Aufgaben: ${e.aufgaben.map((a) => AUFGABEN_NAMEN[a]).join(', ')}.`
    }
  ]
  return { bloecke, titel, probleme, pruefungen, text }
}

/**
 * Hörfassung: Erzählstimme (Ich-Figur bzw. Erzähler) und – wenn gewünscht – eigene Stimmen für die wörtliche Rede.
 * Sie vertont den Textbaustein (vertontText): auf dem Blatt stehen nur Titel und QR-Code, der Text steht schon dort.
 */
function hoerfassung(
  text: TextBlock,
  teile: { erzaehler: string; abschnitte: { sprecher: string; text: string }[] }[],
  figuren: { name: string; geschlecht: 'w' | 'm' }[],
  e: ErzaehlungSetup,
  zeitOrt: string
): AudioBlock {
  const geschlechtVon = (n: string): 'w' | 'm' => figuren.find((f) => norm(f.name) === norm(n))?.geschlecht ?? 'w'
  const zeilen: string[] = []
  const stimmen = new Map<string, 'w' | 'm'>()
  for (const t of teile) {
    const erzName = e.perspektive === 'aussen' || !s(t.erzaehler) ? 'Erzähler' : t.erzaehler
    const erzGeschlecht = e.stimme ?? (erzName === 'Erzähler' ? 'w' : geschlechtVon(erzName))
    if (!stimmen.has(erzName)) stimmen.set(erzName, erzGeschlecht)
    for (const a of t.abschnitte) {
      if (istGeraeusch(a.sprecher)) {
        if (e.geraeusche) zeilen.push(`Geräusch: ${a.text}`)
        continue
      }
      if (istErzaehler(a.sprecher) || e.figurenstimmen === false || norm(a.sprecher) === norm(erzName)) {
        const stueck = istErzaehler(a.sprecher) ? a.text : `„${ohneAnfuehrung(a.text)}“`
        // aufeinanderfolgende Stücke derselben Stimme zu einer Zeile
        const letzte = zeilen[zeilen.length - 1]
        if (letzte?.startsWith(`${erzName}: `)) zeilen[zeilen.length - 1] = `${letzte} ${stueck}`
        else zeilen.push(`${erzName}: ${stueck}`)
      } else {
        if (!stimmen.has(a.sprecher)) stimmen.set(a.sprecher, geschlechtVon(a.sprecher))
        zeilen.push(`${a.sprecher}: ${ohneAnfuehrung(a.text)}`)
      }
    }
  }
  const woerter = zeilen.join(' ').split(/\s+/).length
  return {
    id: newId(),
    type: 'audio',
    title: `Zum Anhören: ${text.title}`,
    textType: 'Geschichtserzählung',
    transcript: zeilen.join('\n'),
    speakers: [...stimmen.entries()].map(([name, geschlecht], i) => ({ id: `${text.id}-s${i}`, name, voiceId: '', voiceName: '', geschlecht })),
    plays: 1,
    ...(e.geraeusche ? { geraeusche: true } : {}),
    beforeListening: `Scanne den QR-Code und höre die Erzählung${zeitOrt ? ` (${zeitOrt})` : ''}. Lies dabei im Text mit.`,
    seconds: Math.round((woerter / 130) * 60),
    vertontText: text.id
  }
}

/** Prüfbericht (nur Lehrkraft) */
export function erzaehlBericht(pruefungen: ErzaehlPruefung[]): TableBlock {
  return {
    id: newId(),
    type: 'table',
    title: 'Prüfbericht für die Lehrkraft',
    headers: ['Prüfung', 'Ergebnis', 'Hinweis'],
    rows: pruefungen.map((p) => [p.name, p.ok ? 'in Ordnung' : 'bitte prüfen', p.text]),
    nurLoesung: true,
    pageBreakBefore: true
  } as TableBlock
}

/** Angaben für die zweite, unabhängige Faktenprüfung: die als belegt gekennzeichneten Stellen samt Zeit und Ort */
export function erzaehlFakten(d: ErzaehlAntwort): string[] {
  const wo = s(d.zeitOrt)
  return (d.kennzeichnung ?? [])
    .filter((k) => s(k.art) === 'belegt' && s(k.stelle))
    .map((k) => `${wo ? `${wo}: ` : ''}${ohneAnfuehrung(s(k.stelle))}${s(k.erklaerung) ? ` (${s(k.erklaerung)})` : ''}`)
}

const MONAT = /\b(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|uhr|mitternacht)\b/i
/**
 * Praxislauf 23.12.2026 (Weberaufstand: „Am 6. Juni … fallen Schüsse" – es war der 5. Juni): auch nicht gekennzeichnete
 * Sätze mit Daten, Zahlen und Uhrzeiten gehen in die Zweitprüfung, in der Reihenfolge des Textes (Widersprüche sichtbar),
 * dazu die Musterantworten der Inhaltsfragen mit Zahlen.
 */
export function erzaehlZeitangaben(text: string, d: ErzaehlAntwort): string[] {
  const saetze = text
    .replace(/\*\*[^*]*\*\*/g, ' ')
    .split(/(?<=[.!?])(?<!\d\.)\s+/)
    .map((x) => x.trim())
    .filter((x) => x && (/\d/.test(x) || MONAT.test(x)))
    // persönliche Zeitangaben der erfundenen Figur („Meine Schicht endet um sieben") sind nicht prüfbar – nur Rauschen
    .filter((x) => !/(^|[^a-zäöüß])(ich|mein\w*|mir|mich)([^a-zäöüß]|$)/i.test(x) || /\b1\d{3}\b/.test(x))
  const antworten = (d.fragen ?? []).map((f) => s(f.antwort)).filter((a) => /\d/.test(a))
  return [...new Set(saetze)].slice(0, 12).concat(antworten.slice(0, 3).map((a) => `(Musterantwort) ${a}`))
}
