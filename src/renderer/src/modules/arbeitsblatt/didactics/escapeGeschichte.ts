/**
 * Geschichte: Quellenarbeit als Escape-Rätsel (22.12.2026, abgestimmt nach Probe-Räumen Jg. 6–10 und Recherche zu
 * Verlags-Breakouts): Quelle datieren, Anachronismus finden, Wer schrieb was?, Sach- oder Werturteil und die
 * Caesar-Chiffre mit Fachschlüssel. Wie in escapeFach.ts liefert die KI nur Inhalte; Ziffern, Verschiebung und Code
 * setzt das Programm und prüft, was sich prüfen lässt (Belege wörtlich, Jahre in sich stimmig, Ziffern eindeutig).
 *
 * Kein Laufzeit-Import aus escapeFach.ts: escapeFach braucht die Schemafelder dieser Datei beim Laden – ein Ringverweis
 * ließe sie dort undefiniert.
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import { shuffle, newId, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeStufe, TextBlock } from '../model/types'
import { aufgabe, formelKlartext, s, type Gebaut } from './escapeBasis'
import type { FachRaetselAntwort } from './escapeFach'

const leer = (probleme: string[]): Gebaut => ({ bloecke: [], code: '', herleitung: '', schritte: [], probleme })

const norm = (t: string): string =>
  formelKlartext(t)
    .toLowerCase()
    .replace(/[„“”"«»‚‘’']/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

const ohneAuslassung = (b: string): string =>
  norm(b)
    .replace(/^\.\.\.|\.\.\.$|^…|…$/g, '')
    .trim()

/** Jahreszahl („1525", „-44", „44 v. Chr.") */
function jahrVon(t: string): number | null {
  const m = /(-?\d{1,4})\s*(v\.?\s*Chr\.?)?/.exec(t)
  if (!m) return null
  const j = Number(m[1])
  return m[2] && j > 0 ? -j : j
}

const EINER: Record<string, number> = { ein: 1, eins: 1, einem: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 }
const ZEHNER: Record<string, number> = { zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 }
const BESONDERE: Record<string, number> = {
  zehn: 10,
  elf: 11,
  zwölf: 12,
  dreizehn: 13,
  vierzehn: 14,
  fünfzehn: 15,
  sechzehn: 16,
  siebzehn: 17,
  achtzehn: 18,
  neunzehn: 19,
  hundert: 100
}

/** Zahlen im Text, auch als Wort bis 99 („fünfzehn", „einundzwanzig") – für die Spuren im Zeitstrahl */
export function zahlenImText(text: string): number[] {
  const t = text.toLowerCase()
  const aus = (t.match(/\d+/g) ?? []).map(Number)
  for (const w of t.split(/[^\p{L}]+/u).filter(Boolean)) {
    if (w in BESONDERE) aus.push(BESONDERE[w])
    else if (w in ZEHNER) aus.push(ZEHNER[w])
    else if (w in EINER) aus.push(EINER[w])
    else {
      const m = /^(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und(zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig)$/.exec(w)
      if (m) aus.push(EINER[m[1]] + ZEHNER[m[2]])
    }
  }
  return aus
}

/**
 * Absolute Wörter verraten Fehler (Probe-Räume 22.12.2026: „sämtliche", „ausschließlich", „alle" standen nur in den
 * falschen Aussagen – die Fehler fand man ohne Fachwissen). Liefert einen Befund oder null.
 */
const ABSOLUT =
  /(?<![\p{L}])(alle[nmrs]?|sämtliche[nmrs]?|ausschließlich|nur|nie|niemals|immer|jede[nmrs]?|völlig|vollständig|allein|einzig[e]?[nmrs]?)(?![\p{L}])/iu
export function signalwortVerrat(richtige: string[], falsche: string[], marke: string): string | null {
  const f = falsche.filter((t) => ABSOLUT.test(t)).length
  const r = richtige.filter((t) => ABSOLUT.test(t)).length
  if (f >= 2 && f * 2 >= falsche.length && r === 0)
    return `${marke}: ${f} der ${falsche.length} falschen Stellen tragen absolute Wörter (alle, nur, sämtliche, ausschließlich …), keine richtige – so verraten sich die Fehler ohne Fachwissen. Absolute Wörter auch in richtigen Aussagen verwenden oder die Fehler anders formulieren.`
  return null
}

/**
 * Fehlerzeilen ohne erkennbares Muster (Probe-Räume 22.12.2026: 246, 246, 247, 346, 2468 – nach zwei gefundenen
 * Fehlern rät man den Rest). Gleiche Abstände oder lauter gerade bzw. ungerade Zeilen sind ab Stufe 3 ein Befund.
 */
export function fehlerzeilenMuster(zeilen: number[], marke: string): string | null {
  const z = [...zeilen].sort((a, b) => a - b)
  if (z.length < 3) return null
  const abstand = z[1] - z[0]
  const gleich = z.every((x, i) => i === 0 || x - z[i - 1] === abstand)
  const paritaet = z.every((x) => x % 2 === 0) || z.every((x) => x % 2 === 1)
  if (gleich || paritaet)
    return `${marke}: Die Fehlerzeilen ${z.join(', ')} bilden ein Muster (${
      gleich ? 'gleiche Abstände' : z[0] % 2 ? 'nur ungerade Zeilen' : 'nur gerade Zeilen'
    }) – nach zwei Funden rät man den Rest. Die Fehler anders verteilen.`
  return null
}

/** Kennzeichnung einer KI-Quelle (wie quellenZeile in escapeFach.ts) */
function quellZeile(q: FachRaetselAntwort['quelle']): { zeile: string; problem?: string } {
  const art = s(q?.art)
  const herkunft = s(q?.herkunft)
  if (art === 'echt') return herkunft ? { zeile: `Quelle: ${herkunft}` } : { zeile: '', problem: 'Die Quelle ist als echt angegeben, aber ohne Herkunft.' }
  const h = herkunft
    .replace(/^nachempfunden(?:e[nrs]?)?\s*/i, '')
    .replace(/\.$/, '')
    .trim()
  return { zeile: `Nachempfundene Quelle${h ? ` (${h})` : ''} – für dieses Material verfasst, kein historisches Dokument.` }
}

/** n verschiedene Ziffern, die erste nicht 0 */
function verschiedeneZiffern(n: number, rng: Rng): number[] {
  for (let v = 0; v < 50; v++) {
    const z = shuffle(
      Array.from({ length: 10 }, (_, i) => i),
      rng
    ).slice(0, n)
    if (z[0] !== 0) return z
  }
  return Array.from({ length: n }, (_, i) => (i + 1) % 10)
}

// ---------- Schema und KI-Regeln ----------

export const GESCHICHTE_SCHEMA_FELDER = {
  zeittafel: arr(
    obj({
      ereignis: str(),
      jahr: str('Jahreszahl'),
      rolle: enumOf(['erwaehnt', 'nochnicht', 'ablenker']),
      beleg: str('erwaehnt/nochnicht: Stelle der Quelle wörtlich, bei ablenker leer')
    }),
    'datieren: Zeittafel, sonst leer'
  ),
  datum: str('anachronismus: Jahr, aus dem der Bericht angeblich stammt, sonst leer'),
  ersatzAblenker: arr(
    str(),
    'anachronismus ab Stufe 5: 2–3 weitere Ersatzbegriffe, die plausibel klingen, aber zur Zeit des Berichts AUCH nicht passen, sonst leer'
  ),
  auszuege: arr(
    obj({
      text: str(),
      verfasser: str('kurze Bezeichnung mit Standort, z. B. „Pariser Handwerker, 1789"'),
      merkmal: str('erstes Merkmal: woran man die Gruppe erkennt'),
      merkmal2: str('zweites Merkmal: was zwischen den beiden ähnlichen Verfassern entscheidet'),
      zweitkandidat: str('ein anderer Verfasser aus dem Kasten, auf den das erste Merkmal AUCH passt'),
      steckbrief: str('ab Stufe 4: Lebenslage des Verfassers ohne Berufs- oder Standeswort (8–16 Wörter), sonst leer')
    }),
    'verfasser: 4–5 Quellenauszüge, sonst leer'
  ),
  ablenkerVerfasser: arr(str(), 'verfasser: 1–2 weitere Verfasser ohne Auszug, sonst leer'),
  ablenkerSteckbriefe: arr(
    str(),
    'verfasser ab Stufe 4: je ablenkerVerfasser (gleiche Reihenfolge) seine Lebenslage ohne Berufs- oder Standeswort, sonst leer'
  ),
  urteile: arr(
    obj({ text: str(), art: enumOf(['sachaussage', 'sachurteil', 'werturteil']), begruendung: str('für die Lehrkraft') }),
    'urteil: 5–7 Aussagen, sonst leer'
  ),
  geheimAussagen: arr(obj({ text: str('kurz, höchstens 12 Wörter'), wahr: enumOf(['wahr', 'falsch']) }), 'chiffre: 3–5 Aussagen, sonst leer'),
  schluesselFrage: str('chiffre ohne Bezug: Frage, deren Antwort eine Zahl von 1 bis 25 ist, sonst leer'),
  schluessel: str('chiffre bis Stufe 2: die Zahl (1–25) – Antwort auf die Schlüsselfrage bzw. der Wert aus dem früheren Rätsel, sonst leer'),
  schluesselwort: str(
    'chiffre ab Stufe 3: das Schlüsselwort (ein Fachbegriff, 4–10 Buchstaben) – Antwort auf die Schlüsselfrage bzw. das Wort aus dem früheren Rätsel, sonst leer'
  )
}

export function geschichteFormRegeln(stufe: EscapeStufe): Record<string, string> {
  const offen = stufe >= 4
  return {
    datieren: `FORM datieren (Quelle datieren): Eine Quelle (quelle: text 120–220 Wörter, art „nachempfunden" mit herkunft OHNE Jahreszahl – oder „echt" mit Fundstelle, dann aber ohne Datum in der herkunft) und eine zeittafel mit 5–7 Ereignissen zum Thema (ereignis, jahr – gesichertes Schulbuchwissen, alle Jahre verschieden, 300–2100). rolle „erwaehnt": Die Quelle setzt das Ereignis als GESCHEHEN voraus (beleg = die Stelle wörtlich, das Ereignis umschrieben, nicht beim Namen mit Jahr); rolle „nochnicht": Die Quelle spricht davon als Zukunft, Hoffnung, Befürchtung oder Plan (beleg wörtlich); rolle „ablenker": Die Quelle sagt dazu NICHTS – Ablenker gehören aber zum selben Ort oder Thema wie die Quelle (keine sachfremden Ereignisse, die man sofort aussortiert). Mindestens ${
      offen ? 'drei' : 'zwei'
    } erwaehnt, ${offen ? 'zwei' : 'ein'} nochnicht, mindestens ein ablenker${
      stufe >= 3
        ? ' – einer davon liegt zeitlich ZWISCHEN dem letzten erwähnten und dem ersten noch nicht geschehenen Ereignis (Falle: „nicht erwähnt" heißt nicht „noch nicht geschehen")'
        : ''
    }. Alle erwähnten liegen VOR allen noch nicht geschehenen. Keine Jahreszahl der Zeittafel steht in der Quelle. Die App berechnet den Code (frühestes und spätestes mögliches Jahr).`,
    anachronismus: `FORM anachronismus: Ein angeblich zeitgenössischer Bericht (quelle.herkunft = wer berichtet, z. B. „Tagebuch eines Pariser Handwerkers"; datum = das Jahr des Berichts) in 6–9 Zeilen (textzeilen, je Zeile ein Satz). ${
      offen ? 'DREI ODER VIER' : 'GENAU DREI'
    } Zeilen (verteilt, ohne Muster wie 2-4-6) enthalten je GENAU EINEN Anachronismus: etwas, das es im Jahr des Berichts noch nicht gab oder das noch nicht geschehen war (Gegenstand, Begriff, Institution, Ereignis, Person). fehlerliste: zeile, falsch = der Ausdruck WÖRTLICH wie in der Zeile, richtig = was zur Zeit des Berichts passen würde, erklaerung = kurz für die Lehrkraft, seit = das Jahr, ab dem es das gab (größer als datum). Keine plump modernen Dinge (Handy, Auto, Internet) – die Anachronismen liegen nur wenige Jahre bis Jahrzehnte daneben und verlangen Fachwissen. Alle anderen Zeilen passen genau in die Zeit. KEINE Jahreszahl in einer Zeile liegt nach dem Jahr des Berichts – der Anachronismus steckt im Ausdruck, nicht in einer genannten Zahl (sonst findet man ihn durch bloßen Zahlenvergleich).${
      stufe >= 5
        ? ' STUFE 5 – ZWEITER SCHRITT: Zu jeder Fehlerzeile wählen die Lernenden den passenden Ersatz (richtig) aus einem Kasten; die App vergibt die Ziffern. Alle richtig verschieden und kurz (1–4 Wörter). ersatzAblenker = 2–3 weitere Ersatzbegriffe, die plausibel klingen, aber zur Zeit des Berichts AUCH nicht passen (etwas zu spät oder schon überholt) – nur mit Fachwissen auszusortieren.'
        : ''
    }`,
    verfasser: `FORM verfasser (Wer schrieb was?): 4–5 kurze nachempfundene Quellenauszüge (auszuege: text 20–60 Wörter, verfasser, merkmal) zum Thema aus VERSCHIEDENEN Standorten (Stand, Beruf, Partei, Land, Religion, Geschlecht, Alter). Der Verfasser ist NUR aus Perspektive, Interessen, Sprache und Wissen erschließbar – kein Auszug nennt seinen Verfasser oder dessen Berufsbezeichnung wörtlich. Alle verfasser verschieden. Keine Schlüsselwörter, die den Verfasser auf einen Blick verraten (Gebet → Mönch, Tuch aus Flandern → Fernhändler): Man erkennt ihn an Interessen, Haltung und dem, was er weiß oder nicht weiß. Mindestens zwei Verfasser sind sich nah (gleicher Ort oder Stand, aber andere Interessen, z. B. Meister und Geselle), sodass man genau lesen muss. Dazu 1–2 ablenkerVerfasser: Verfasser aus derselben Zeit und demselben Stand oder Ort wie ein echter Verfasser, aber in anderer Lage (z. B. zwei Bauern – einer mit, einer ohne Land; Ratsherr und Kaufmann derselben Stadt), deren Perspektive zu KEINEM Auszug passt – das Wortfeld allein reicht nie zur Zuordnung. Die App vergibt die Ziffern.${
      stufe >= 3
        ? ' ZWEI MERKMALE JE AUSZUG: merkmal = woran man die Gruppe erkennt (z. B. „spricht als Handwerker"); merkmal2 = was zwischen zwei ähnlichen Verfassern entscheidet (z. B. „hofft auf eigene Werkstatt → Geselle, nicht Meister"); zweitkandidat = ein ANDERER Verfasser aus dem Kasten (Auszug oder ablenkerVerfasser, wörtlich wie dort), auf den merkmal ebenfalls passt. Erst merkmal2 schließt den zweitkandidaten aus.'
        : ''
    }${
      stufe >= 4
        ? ' STECKBRIEFE IM KASTEN (Stufe 4–5): Im Kasten stehen keine Berufe, sondern Lebenslagen. steckbrief = die Lage des Verfassers in 8–16 Wörtern OHNE Berufs-, Standes- oder Ortswort aus verfasser (z. B. statt „Pariser Handwerksgeselle": „arbeitet in einer fremden Werkstatt gegen Tageslohn und hofft auf eine eigene"); ablenkerSteckbriefe = dasselbe für jeden ablenkerVerfasser (gleiche Reihenfolge). Ein Wort im Auszug darf auf keinen Steckbrief allein zeigen: Der Steckbrief wiederholt KEIN Wort (auch keine Wortfamilie) seines Auszugs.'
        : ''
    }`,
    urteil: `FORM urteil (Sach- oder Werturteil): 5–7 Aussagen (urteile) zum Thema, jeweils art: „sachaussage" = überprüfbare Tatsache (Wer, Was, Wann, Wo), „sachurteil" = begründbare Deutung von Ursachen, Folgen, Zusammenhängen oder Bedeutung aus damaliger Sicht, „werturteil" = Bewertung nach Werten und Normen (gerecht, verwerflich, vorbildlich …), oft aus heutiger Sicht. Mindestens eine sachaussage, zwei sachurteile und zwei werturteile. Signalwörter wie „muss", „darf", „gerecht" stehen NICHT nur in den Werturteilen. Schwierig sind Aussagen, die WIE eine andere Art klingen (ein Sachurteil mit wertendem Wort in der Sache, ein Werturteil im sachlichen Ton). begruendung kurz für die Lehrkraft. Die App vergibt die Ziffern.`,
    chiffre:
      stufe >= 3
        ? 'FORM chiffre (Geheimschrift mit Schlüsselwort, Vigenère): 5–6 kurze Aussagen (geheimAussagen: text höchstens 6 Wörter und 35 Buchstaben – von Hand zu entschlüsseln –, wahr „wahr"/„falsch") zum Thema, mindestens eine wahre und eine falsche; falsche widersprechen gesichertem Wissen deutlich. Die App verschlüsselt sie: Jeder Buchstabe des Schlüsselworts verschiebt einen Buchstaben des Textes um seine Stelle im Alphabet. Schlüsselwort (schluesselwort): ein Fachbegriff zum Thema mit 4–10 Buchstaben, mindestens 3 verschiedenen. Es kommt möglichst aus einem FRÜHEREN Rätsel (bezugVon/bezugWert/bezugHinweis: bezugWert ist dann dieses WORT, das man dort HERAUSBEKOMMT, z. B. ein Lösungswort oder ein gesuchter Begriff). Liefere IMMER zusätzlich eine schluesselFrage mit schluesselwort (gleiches Wort) – sie gilt, falls der Bezug nicht trägt. Die schluesselFrage ist mit gesichertem Wissen eindeutig beantwortbar und nennt die Buchstabenzahl.'
        : `FORM chiffre (Caesar-Chiffre mit Fachschlüssel): 3–5 kurze Aussagen (geheimAussagen: text höchstens 12 Wörter, wahr „wahr"/„falsch") zum Thema, mindestens eine wahre und eine falsche; falsche widersprechen gesichertem Wissen deutlich. Die App verschlüsselt sie mit dem Caesar-Verfahren. Schlüssel (schluessel, Zahl 1–25): eine schluesselFrage zum Thema, deren Antwort diese Zahl ist (z. B. „Wie viele Stände gab es?"). Die schluesselFrage ist mit gesichertem Wissen eindeutig beantwortbar.`
  }
}

// ---------- Quelle datieren ----------

export function baueDatieren(r: FachRaetselAntwort, nr: number, stufe: EscapeStufe): Gebaut {
  const marke = `Rätsel ${nr} (Quelle datieren)`
  const text = s(r.quelle?.text)
  const tafel = (r.zeittafel ?? []).map((z) => ({ ereignis: s(z.ereignis), jahr: jahrVon(s(z.jahr)), rolle: s(z.rolle), beleg: s(z.beleg) }))
  const probleme: string[] = []
  const woerter = text.split(/\s+/).filter(Boolean).length
  if (woerter < 60) probleme.push(`${marke}: Die Quelle ist zu kurz (${woerter} Wörter, nötig etwa 120–220).`)
  if (tafel.length < 5 || tafel.length > 8) probleme.push(`${marke}: 5 bis 8 Ereignisse in der Zeittafel nötig (geliefert: ${tafel.length}).`)
  if (tafel.some((z) => !z.ereignis || z.jahr === null || z.jahr < 300 || z.jahr > 2100))
    probleme.push(`${marke}: Jedes Ereignis braucht Text und eine Jahreszahl zwischen 300 und 2100.`)
  if (new Set(tafel.map((z) => z.jahr)).size < tafel.length) probleme.push(`${marke}: Zwei Ereignisse der Zeittafel haben dasselbe Jahr.`)
  const kopf = quellZeile(r.quelle)
  if (kopf.problem) probleme.push(`${marke}: ${kopf.problem}`)
  if (probleme.length) return leer(probleme)
  const erwaehnt = tafel.filter((z) => z.rolle === 'erwaehnt')
  const nochnicht = tafel.filter((z) => z.rolle === 'nochnicht')
  const ablenker = tafel.filter((z) => z.rolle === 'ablenker')
  const offen = stufe >= 4
  if (erwaehnt.length < (offen ? 3 : 2))
    probleme.push(`${marke}: Mindestens ${offen ? 'drei' : 'zwei'} Ereignisse, die die Quelle schon kennt (geliefert: ${erwaehnt.length}).`)
  if (nochnicht.length < (offen ? 2 : 1))
    probleme.push(`${marke}: Mindestens ${offen ? 'zwei Ereignisse' : 'ein Ereignis'}, das die Quelle noch nicht kennt (geliefert: ${nochnicht.length}).`)
  if (!ablenker.length) probleme.push(`${marke}: Mindestens ein Ereignis, zu dem die Quelle nichts sagt (Ablenker).`)
  for (const z of [...erwaehnt, ...nochnicht])
    if (!z.beleg || !norm(text).includes(ohneAuslassung(z.beleg))) probleme.push(`${marke}: Der Beleg zu „${z.ereignis}" steht nicht wörtlich in der Quelle.`)
  const verraten = tafel.find((z) => new RegExp(`(^|\\D)${z.jahr}(\\D|$)`).test(text + ' ' + s(r.quelle?.herkunft)))
  if (verraten) probleme.push(`${marke}: Die Quelle nennt das Jahr ${verraten.jahr} – dann muss man nicht eingrenzen.`)
  // Probe-Raum Jg. 7 (22.12.2026): Die Belege wiederholten „Dom", „Stapelrecht", „Worringen" aus der Zeittafel – zuordnen
  // ging per Wortvergleich. Ab Stufe 4 umschreibt die Quelle die Ereignisse (höchstens eines darf ein Wort teilen).
  if (stufe >= 4) {
    const lang = (x: string): string[] =>
      norm(x)
        .replace(/[^\p{L}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 6)
        .map((w) => w.slice(0, 6))
    const thema = new Set(lang(text).filter((w, _i, l) => l.indexOf(w) !== l.lastIndexOf(w)))
    const gleich = [...erwaehnt, ...nochnicht].filter((z) => {
      const beleg = new Set(lang(z.beleg))
      return lang(z.ereignis).some((x) => beleg.has(x) && !thema.has(x))
    })
    if (gleich.length >= 2)
      probleme.push(
        `${marke}: Die Belege wiederholen Stichwörter der Zeittafel (${gleich
          .map((z) => `„${z.ereignis}"`)
          .join(', ')}) – die Quelle soll die Ereignisse umschreiben, sodass man sie erst mit Wissen zuordnet.`
      )
  }
  if (probleme.length) return leer(probleme)
  const frueh = Math.max(...erwaehnt.map((z) => z.jahr!))
  const spaet = Math.min(...nochnicht.map((z) => z.jahr!))
  if (frueh >= spaet)
    return leer([`${marke}: Ein Ereignis, das die Quelle schon kennt (${frueh}), liegt nicht vor dem ersten, das sie noch nicht kennt (${spaet}).`])
  if (stufe >= 3 && !ablenker.some((z) => z.jahr! > frueh && z.jahr! < spaet))
    return leer([
      `${marke}: Ab Stufe 3 liegt ein Ablenker zeitlich zwischen ${frueh} und ${spaet} – sonst prüft niemand, ob „nicht erwähnt" wirklich „noch nicht geschehen" heißt.`
    ])
  const code = `${frueh}${spaet}`
  const quelle: TextBlock = { id: newId(), type: 'text', title: 'Quelle', body: text, lineNumbers: true, source: kopf.zeile, glossary: [] }
  const liste = [...tafel].sort((a, b) => a.jahr! - b.jahr!).map((z) => `- **${z.jahr}**: ${z.ereignis}`)
  const regel =
    'Die Quelle entstand frühestens im Jahr des spätesten Ereignisses, das sie schon kennt, und spätestens im Jahr des frühesten Ereignisses, das sie noch nicht kennt. Sagt die Quelle zu einem Ereignis nichts, hilft es nicht weiter.'
  const loesung = [
    ...erwaehnt.map((z) => `schon geschehen: ${z.ereignis} (${z.jahr}) – „${z.beleg}"`),
    ...nochnicht.map((z) => `noch nicht geschehen: ${z.ereignis} (${z.jahr}) – „${z.beleg}"`),
    ...ablenker.map((z) => `nicht erwähnt: ${z.ereignis} (${z.jahr})`)
  ].join('\n')
  return {
    bloecke: [
      quelle,
      aufgabe(
        // Die Regel gehört zur Codebildung und steht immer da (Probe-Raum Jg. 10: ohne sie kam „1956" statt „1957" heraus)
        `Wann ist die Quelle entstanden? Prüft jedes Ereignis der Zeittafel: Kennt die Quelle es schon, kennt sie es noch nicht – oder sagt sie nichts dazu? ${regel}${
          offen ? ' Belegt eure Grenzen mit Zeilen der Quelle.' : ''
        }\n\n**Zeittafel**\n${liste.join('\n')}`,
        { ...emptyAnswer('gapText'), gapText: `Die Quelle entstand frühestens [[${frueh}]] und spätestens [[${spaet}]].` },
        `${loesung}\nZeitraum: ${frueh}–${spaet}`,
        'ordne'
      )
    ],
    code,
    herleitung: `frühestens ${frueh} (letztes bekanntes Ereignis), spätestens ${spaet} (erstes noch nicht geschehenes) → ${code}`,
    ergebnisse: [code, String(frueh), String(spaet)],
    schritte: [
      'Lest die Quelle und die Zeittafel.',
      'Sucht zu jedem Ereignis eine Stelle in der Quelle: schon geschehen, noch nicht geschehen oder gar nicht erwähnt?',
      'Das früheste und das späteste mögliche Jahr hintereinander, ohne Leerzeichen, ergeben euren Code.'
    ],
    probleme
  }
}

// ---------- Anachronismus finden ----------

export function baueAnachronismus(r: FachRaetselAntwort, nr: number, stufe: EscapeStufe, rng: Rng = Math.random): Gebaut {
  const marke = `Rätsel ${nr} (Anachronismus finden)`
  const zeilen = (r.textzeilen ?? []).map((z) => s(z).replace(/^\s*(zeile\s*)?\d+[.:)]\s*/i, '')).filter(Boolean)
  const datum = jahrVon(s(r.datum))
  const fehler = (r.fehlerliste ?? []).map((f) => ({
    zeile: Number(s(f.zeile)),
    falsch: s(f.falsch),
    richtig: s(f.richtig),
    erklaerung: s(f.erklaerung),
    seit: jahrVon(s((f as { seit?: string }).seit))
  }))
  const offen = stufe >= 4
  const probleme: string[] = []
  if (zeilen.length < 6 || zeilen.length > 9) probleme.push(`${marke}: 6 bis 9 Zeilen nötig (geliefert: ${zeilen.length}).`)
  if (datum === null) probleme.push(`${marke}: Das Jahr des Berichts (datum) fehlt.`)
  if (offen ? fehler.length < 3 || fehler.length > 4 : fehler.length !== 3)
    probleme.push(`${marke}: ${offen ? 'Drei oder vier' : 'Genau drei'} Anachronismen nötig (geliefert: ${fehler.length}).`)
  if (new Set(fehler.map((f) => f.zeile)).size < fehler.length) probleme.push(`${marke}: Zwei Anachronismen stehen in derselben Zeile.`)
  // Probe-Raum Jg. 7 (22.12.2026): „des Schwarzen Todes von 1349" in einem Bericht von 1335 – per Zahlenvergleich lösbar
  if (datum !== null)
    zeilen.forEach((z, i) => {
      const spaeter = (z.match(/\b\d{3,4}\b/g) ?? []).map(Number).filter((j) => j > datum && j <= 2100)
      if (spaeter.length)
        probleme.push(`${marke}: Zeile ${i + 1} nennt das Jahr ${spaeter[0]} (nach ${datum}) – der Anachronismus darf nicht durch eine Jahreszahl auffallen.`)
    })
  fehler.forEach((f, i) => {
    if (!Number.isInteger(f.zeile) || f.zeile < 1 || f.zeile > zeilen.length)
      return void probleme.push(`${marke}: Anachronismus ${i + 1} nennt die Zeile „${f.zeile}", die es nicht gibt.`)
    if (!f.falsch || !norm(zeilen[f.zeile - 1]).includes(norm(f.falsch))) probleme.push(`${marke}: „${f.falsch}" steht nicht wörtlich in Zeile ${f.zeile}.`)
    if (!f.richtig || norm(f.richtig) === norm(f.falsch)) probleme.push(`${marke}: Zu „${f.falsch}" fehlt, was zur Zeit des Berichts passen würde.`)
    if (datum !== null && (f.seit === null || f.seit <= datum))
      probleme.push(`${marke}: „${f.falsch}" gab es laut Angabe ab ${f.seit ?? '?'} – das ist kein Anachronismus für einen Bericht von ${datum}.`)
  })
  if (!probleme.length && stufe >= 3) {
    const muster = fehlerzeilenMuster(
      fehler.map((f) => f.zeile),
      marke
    )
    if (muster) probleme.push(muster)
  }
  /*
   * STUFE 5 – ZWEITER SCHRITT (22.12.2026, abgestimmt „zweistufige Formen"): Zu jeder Fehlerzeile wählen die Lernenden den
   * zeitgemäßen Ersatz aus einem Kasten mit 2–3 Ablenkern, die ebenfalls nicht in die Zeit passen. Code = Ziffern der
   * Ersatzbegriffe in Zeilenfolge: finden UND wissen, was damals galt. (Ein Lexikon mit Jahren – erster Versuch – verriet
   * die Anachronismen ohne Fachwissen.)
   */
  const zweistufig = stufe >= 5
  const ablenker = (r.ersatzAblenker ?? []).map(s).filter(Boolean)
  if (zweistufig && !probleme.length) {
    if (new Set(fehler.map((f) => norm(f.richtig))).size < fehler.length)
      probleme.push(`${marke}: Zwei Ersatzbegriffe sind gleich – die Zuordnung wäre nicht eindeutig.`)
    if (ablenker.length < 2) probleme.push(`${marke}: Stufe 5 braucht 2–3 ersatzAblenker (geliefert: ${ablenker.length}).`)
    for (const a of ablenker)
      if (fehler.some((f) => norm(f.richtig) === norm(a))) probleme.push(`${marke}: Der Ablenker „${a}" ist zugleich ein richtiger Ersatz.`)
  }
  if (probleme.length) return leer(probleme)
  const sortiert = [...fehler].sort((a, b) => a.zeile - b.zeile)
  const kastenListe = zweistufig ? [...sortiert.map((f) => f.richtig), ...ablenker.slice(0, 3)] : []
  const ziffern = zweistufig ? verschiedeneZiffern(kastenListe.length, rng) : []
  const kasten = kastenListe.map((k, i) => `${k} ⟨${ziffern[i]}⟩`).sort((a, b) => a.localeCompare(b, 'de'))
  const code = zweistufig ? ziffern.slice(0, sortiert.length).join('') : sortiert.map((f) => f.zeile).join('')
  const wer = s(r.quelle?.herkunft)
  const text = zeilen.map((z, i) => `**Zeile ${i + 1}:** ${z}`).join('\n\n')
  const kopf = `Dieser Bericht${wer ? ` (${wer})` : ''} soll aus dem Jahr ${datum} stammen.`
  return {
    bloecke: [
      aufgabe(
        `${kopf} ${
          offen ? 'Einige Zeilen' : 'In drei Zeilen'
        } verrät ihn ein Anachronismus: etwas, das es damals noch nicht gab oder das noch nicht geschehen war. ${
          zweistufig
            ? 'Findet diese Zeilen und wählt zu jeder aus dem Kasten, was zur Zeit des Berichts gepasst hätte – nicht alles im Kasten passt. Nicht alle Antwortzeilen müssen gefüllt werden.'
            : 'Notiert die Nummern dieser Zeilen (kleinste zuerst) und schreibt dazu, was zur Zeit des Berichts gepasst hätte.'
        }\n\n${text}`,
        {
          ...emptyAnswer('gapText'),
          gapText: zweistufig
            ? // Zwei Antwortzeilen mehr (23.12.2026, abgestimmt): die Zahl der Zeilen verrät sonst, wie viele Anachronismen es gibt
              [
                ...sortiert.map((f, i) => `Zeile [[${f.zeile}]]: passend wäre [[${f.richtig}]] – Ziffer [[${ziffern[i]}]]`),
                ...(offen ? ['Zeile ____: passend wäre ________________ – Ziffer ____', 'Zeile ____: passend wäre ________________ – Ziffer ____'] : [])
              ].join('\n')
            : offen
            ? `Anachronismen in den Zeilen: [[${sortiert.map((f) => f.zeile).join(', ')}]]\nPassend wäre: [[${sortiert.map((f) => f.richtig).join('; ')}]]`
            : `Anachronismen in den Zeilen: ${sortiert.map((f) => `[[${f.zeile}]]`).join(' ')}\n${sortiert
                .map((f, i) => `Passend wäre ${i + 1}: [[${f.richtig}]]`)
                .join('\n')}`
        },
        sortiert.map((f) => `Zeile ${f.zeile}: ${f.falsch} (erst ab ${f.seit}) → ${f.richtig} (${f.erklaerung})`).join('\n'),
        'finde'
      )
    ],
    code,
    herleitung: sortiert.map((f, i) => `Zeile ${f.zeile}: „${f.falsch}" erst ab ${f.seit}${zweistufig ? ` → ${f.richtig} ⟨${ziffern[i]}⟩` : ''}`).join(' · '),
    ...(zweistufig ? { kasten } : {}),
    schritte: [
      `Lest den Bericht Zeile für Zeile. Er soll aus dem Jahr ${datum} stammen.`,
      'Fragt bei jeder Zeile: Gab es das damals schon? War das schon geschehen?',
      zweistufig
        ? 'Die Ziffern hinter den passenden Ersatzbegriffen, in der Reihenfolge der Zeilen (kleinste Zeile zuerst), ergeben euren Code.'
        : 'Die Nummern der verräterischen Zeilen, von der kleinsten zur größten, ergeben euren Code.'
    ],
    probleme
  }
}

// ---------- Wer schrieb was? ----------

const stamm = (t: string): Set<string> =>
  new Set(
    norm(t)
      .replace(/[^\p{L}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 5)
      .map((w) => w.slice(0, 5))
  )

/** Füllwörter (Stamm aus 5 Buchstaben), die kein Echo zwischen Steckbrief und Auszug sind */
const FUELL = new Set([
  'einen',
  'einer',
  'einem',
  'eines',
  'unser',
  'diese',
  'seine',
  'ihren',
  'ihrer',
  'nicht',
  'wiede',
  'schon',
  'immer',
  'sowie',
  'durch',
  'gegen',
  'unter',
  'zwisc',
  'damit',
  'denen',
  'deren',
  'dessen',
  'meine',
  'keine',
  'viele',
  'alles',
  'jeden',
  'jeder',
  'etwas',
  'seit',
  'weite'
])

/**
 * Auszüge, die ihren Verfasser beim Namen nennen (Wort mit gleichem Stamm wie in „verfasser") – mit dem Wort, wie es im
 * Text steht. Für die Selbstreparatur (23.12.2026): das Programm lässt genau dieses Wort ersetzen.
 */
export function verfasserNennungen(r: FachRaetselAntwort): { auszug: number; wort: string }[] {
  const aus: { auszug: number; wort: string }[] = []
  ;(r.auszuege ?? [])
    .filter((a) => s(a.text) && s(a.verfasser))
    .forEach((a, i) => {
      const staemme = [...stamm(s(a.verfasser))]
      const wort = s(a.text)
        .split(/[^\p{L}]+/u)
        .find((w) => w.length >= 5 && staemme.includes(norm(w).slice(0, 5)))
      if (wort) aus.push({ auszug: i, wort })
    })
  return aus
}

export function baueVerfasser(r: FachRaetselAntwort, nr: number, rng: Rng, stufe: EscapeStufe): Gebaut {
  const marke = `Rätsel ${nr} (Wer schrieb was?)`
  const auszuege = (r.auszuege ?? [])
    .map((a) => ({
      text: s(a.text),
      verfasser: s(a.verfasser),
      merkmal: s(a.merkmal),
      merkmal2: s((a as { merkmal2?: string }).merkmal2),
      zweitkandidat: s((a as { zweitkandidat?: string }).zweitkandidat),
      steckbrief: s((a as { steckbrief?: string }).steckbrief)
    }))
    .filter((a) => a.text && a.verfasser)
  const probleme: string[] = []
  if (auszuege.length < 4 || auszuege.length > 5) probleme.push(`${marke}: 4 oder 5 Auszüge nötig (geliefert: ${auszuege.length}).`)
  if (new Set(auszuege.map((a) => norm(a.verfasser))).size < auszuege.length) probleme.push(`${marke}: Zwei Auszüge haben denselben Verfasser.`)
  const bekannt = new Set(auszuege.map((a) => norm(a.verfasser)))
  const ablenkerPaare = (r.ablenkerVerfasser ?? [])
    .map((v, i) => ({ v: s(v), steckbrief: s((r.ablenkerSteckbriefe ?? [])[i]) }))
    .filter((x, i, alle) => x.v && !bekannt.has(norm(x.v)) && alle.findIndex((y) => norm(y.v) === norm(x.v)) === i)
    .slice(0, 2)
  const ablenker = ablenkerPaare.map((x) => x.v)
  if (!ablenker.length) probleme.push(`${marke}: Mindestens ein weiterer Verfasser ohne Auszug nötig (ablenkerVerfasser).`)
  if (stufe >= 3)
    for (const a of auszuege) {
      const gemeinsam = [...stamm(a.verfasser)].filter((w) => stamm(a.text).has(w))
      if (gemeinsam.length) {
        probleme.push(
          `${marke}: Der Auszug nennt seinen Verfasser („${gemeinsam[0]}…" in „${a.verfasser}") – er soll nur aus der Perspektive erschließbar sein.`
        )
        break
      }
    }
  /*
   * ZWEI MERKMALE JE AUSZUG (22.12.2026, Probe-Raum Jg. 7: „ausbilde", „Reise", „Hof nicht frei verlassen" verrieten die
   * Zuordnung sofort): Ab Stufe 3 nennt die KI je Auszug ein zweites Merkmal und einen anderen Verfasser aus dem Kasten,
   * auf den das erste Merkmal ebenfalls passt – erst das zweite entscheidet.
   */
  if (stufe >= 3 && !probleme.length) {
    // Abgleich tolerant (Probe-Raum Jg. 8, 22.12.2026: „…, 1791" an einem Namen ohne Jahr ließ das Rätsel ausfallen)
    const kurz = (x: string): string =>
      norm(x)
        .replace(/\([^)]*\)/g, ' ')
        .replace(/,?\s*\d{3,4}(er)?(\s*jahre)?\s*$/, '')
        .replace(/[^\p{L}\d\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    const kastenKurz = [...auszuege.map((a) => kurz(a.verfasser)), ...ablenker.map(kurz)]
    const imKasten = (x: string, eigen = ''): string | undefined => {
      const k = kurz(x)
      if (k.length < 4) return undefined
      const genau = kastenKurz.find((n) => n === k || (n.length >= 6 && k.length >= 6 && (n.includes(k) || k.includes(n))))
      if (genau && genau !== eigen) return genau
      /*
       * Unscharf (23.12.2026, abgestimmt „Programm repariert selbst"): sonst der Eintrag (nicht der eigene Verfasser) mit den
       * meisten gemeinsamen Wortstämmen – nur, wenn er eindeutig vorn liegt
       */
      const st = [...stamm(k)].filter((w) => !FUELL.has(w))
      const wertung = kastenKurz
        .filter((n) => n !== eigen)
        .map((n) => ({ n, t: [...stamm(n)].filter((w) => st.includes(w)).length }))
        .sort((a, b) => b.t - a.t)
      return wertung[0]?.t && wertung[0].t > (wertung[1]?.t ?? 0) ? wertung[0].n : genau
    }
    for (const [i, a] of auszuege.entries()) {
      if (!a.merkmal || !a.merkmal2 || norm(a.merkmal) === norm(a.merkmal2)) {
        probleme.push(`${marke}: Auszug ${i + 1} braucht zwei verschiedene Merkmale (merkmal, merkmal2).`)
        break
      }
      const treffer = imKasten(a.zweitkandidat, kurz(a.verfasser))
      if (!treffer || treffer === kurz(a.verfasser)) {
        probleme.push(
          `${marke}: Auszug ${
            i + 1
          } braucht als zweitkandidat einen ANDEREN Verfasser aus dem Kasten (wörtlich), auf den das erste Merkmal auch passt (geliefert: „${
            a.zweitkandidat
          }").`
        )
        break
      }
    }
  }
  if (probleme.length) return leer(probleme)
  const alle = [...auszuege.map((a) => a.verfasser), ...ablenker]
  /*
   * STECKBRIEFE (23.12.2026, abgestimmt „Kasten als Steckbriefe ab Stufe 4"): Im Kasten steht die Lebenslage statt des
   * Berufs – ein Berufswort im Auszug zeigt dann auf nichts. Fehlt ein Steckbrief oder nennt er den Beruf, bleibt der Kasten
   * mit Namen (das Rätsel hat trotzdem einen Code) und die KI bessert nach.
   */
  const briefe = [...auszuege.map((a) => a.steckbrief), ...ablenkerPaare.map((x) => x.steckbrief)]
  const hinweise: string[] = []
  let mitBrief = false
  if (stufe >= 4) {
    const fehlt = briefe.findIndex((b) => !b || b.split(/\s+/).length < 5)
    const verraet = briefe.findIndex((b, i) => b && [...stamm(alle[i])].some((w) => stamm(b).has(w)))
    const doppelt = new Set(briefe.map(norm)).size < briefe.length
    if (fehlt >= 0) hinweise.push(`${marke}: Zu „${alle[fehlt]}" fehlt ein Steckbrief (Lebenslage in 8–16 Wörtern, steckbrief bzw. ablenkerSteckbriefe).`)
    else if (verraet >= 0)
      hinweise.push(`${marke}: Der Steckbrief zu „${alle[verraet]}" nennt den Verfasser selbst („${briefe[verraet]}") – nur die Lage beschreiben.`)
    else if (doppelt) hinweise.push(`${marke}: Zwei Steckbriefe sind gleich – jede Lage muss sich unterscheiden.`)
    else {
      mitBrief = true
      // Echo (Probe-Raum Weimar 23.12.2026: „vergeblich" in Auszug und Steckbrief): Der Steckbrief wiederholt kein Wort
      // seines Auszugs, sonst ordnet man über das Wort zu
      const echo = auszuege.map((a, i) => ({ i, w: [...stamm(a.steckbrief)].filter((w) => !FUELL.has(w) && stamm(a.text).has(w)) })).find((x) => x.w.length)
      if (echo)
        hinweise.push(
          `${marke}: Der Steckbrief zu Auszug ${echo.i + 1} wiederholt ein Wort des Auszugs („${
            echo.w[0]
          }…") – so ordnet man über das Wort zu, nicht über die Lage.`
        )
    }
  }
  const kastenName = (i: number): string => (mitBrief ? briefe[i] : alle[i])
  const ziffern = verschiedeneZiffern(alle.length, rng)
  const code = ziffern.slice(0, auszuege.length).join('')
  const kasten = alle.map((_, i) => `${kastenName(i)} ⟨${ziffern[i]}⟩`).sort((a, b) => a.localeCompare(b, 'de'))
  return {
    bloecke: [
      aufgabe(
        `Wer hat was geschrieben? Ordnet jedem Auszug seinen Verfasser aus dem Kasten zu.${
          mitBrief ? ' Im Kasten steht nicht der Beruf, sondern die Lebenslage der Verfasser.' : ''
        } Achtet auf Standort, Interessen, Wissen und Sprache.${
          ablenker.length === 1 ? ' Ein Verfasser bleibt übrig.' : ` ${ablenker.length} Verfasser bleiben übrig.`
        }\n\n${auszuege
          .map((a, i) => `**Auszug ${i + 1}:** „${a.text}"`)
          .join('\n\n')}\n\n*Alle Auszüge sind nachempfunden – für dieses Material verfasst, keine historischen Dokumente.*`,
        { ...emptyAnswer('gapText'), gapText: auszuege.map((_, i) => `Auszug ${i + 1}: [[${ziffern[i]}]]`).join('   ') },
        auszuege
          .map(
            (a, i) =>
              `Auszug ${i + 1}: ${a.verfasser}${mitBrief ? ` („${a.steckbrief}")` : ''} ⟨${ziffern[i]}⟩ – ${a.merkmal}${
                a.merkmal2 ? `; entscheidend: ${a.merkmal2}` : ''
              }${a.zweitkandidat ? ` (nicht ${a.zweitkandidat})` : ''}`
          )
          .join('\n'),
        'ordne'
      )
    ],
    code,
    herleitung: auszuege.map((a, i) => `Auszug ${i + 1}: ${a.verfasser} ⟨${ziffern[i]}⟩`).join(' · '),
    kasten,
    schritte: [
      'Lest alle Auszüge. Fragt: Wer spricht hier – mit welchem Stand, Beruf, welchen Interessen?',
      'Ordnet jedem Auszug einen Verfasser aus dem Kasten zu. Nicht jeder Verfasser passt.',
      'Die Ziffern der Verfasser in der Reihenfolge der Auszüge (Auszug 1 zuerst) ergeben euren Code.'
    ],
    probleme: hinweise
  }
}

// ---------- Sach- oder Werturteil ----------

const ARTEN = [
  { wert: 'sachaussage', name: 'Sachaussage' },
  { wert: 'sachurteil', name: 'Sachurteil' },
  { wert: 'werturteil', name: 'Werturteil' }
] as const

/** Normative Signalwörter (Probe-Raum Jg. 8: „darf nicht" und „muss" verrieten jedes Werturteil) */
const NORMATIV =
  /(?<![\p{L}])(muss|müssen|musste|darf|dürfen|durfte|durften|unvereinbar|menschenwürde|soll|sollte|sollen|gerecht\p{L}*|ungerecht\p{L}*|verwerflich\p{L}*|vorbildlich\p{L}*|richtig|falsch|gut|schlecht|zu verurteilen|rechtfertig\p{L}*|unverzeihlich|bewundernswert|moralisch\p{L}*|vertretbar\p{L}*|unmenschlich\p{L}*|verbrecherisch\p{L}*)(?![\p{L}])/iu

export function baueUrteil(r: FachRaetselAntwort, nr: number, rng: Rng, stufe: EscapeStufe = 4): Gebaut {
  const marke = `Rätsel ${nr} (Sach- oder Werturteil)`
  const urteile = (r.urteile ?? []).map((u) => ({ text: s(u.text), art: s(u.art), begruendung: s(u.begruendung) })).filter((u) => u.text)
  const probleme: string[] = []
  if (urteile.length < 5 || urteile.length > 7) probleme.push(`${marke}: 5 bis 7 Aussagen nötig (geliefert: ${urteile.length}).`)
  const zahl = (a: string): number => urteile.filter((u) => u.art === a).length
  if (urteile.some((u) => !ARTEN.some((x) => x.wert === u.art)))
    probleme.push(`${marke}: Jede Aussage braucht die Art sachaussage, sachurteil oder werturteil.`)
  if (zahl('sachaussage') < 1 || zahl('sachurteil') < 2 || zahl('werturteil') < 2)
    probleme.push(`${marke}: Mindestens eine Sachaussage, zwei Sachurteile und zwei Werturteile nötig.`)
  if (new Set(urteile.map((u) => norm(u.text))).size < urteile.length) probleme.push(`${marke}: Eine Aussage steht doppelt.`)
  if (!probleme.length && stufe >= 3) {
    const wert = urteile.filter((u) => u.art === 'werturteil')
    const sach = urteile.filter((u) => u.art !== 'werturteil')
    if (wert.every((u) => NORMATIV.test(u.text)) && !sach.some((u) => NORMATIV.test(u.text)))
      probleme.push(
        // Konkret, damit die Rettungsrunde gezielt umformulieren kann (Probe-Raum Industrialisierung 23.12.2026)
        `${marke}: Nur die Werturteile tragen wertende Signalwörter (${urteile
          .map((u, i) => ({ i, u, w: NORMATIV.exec(u.text)?.[0] }))
          .filter((x) => x.u.art === 'werturteil' && x.w)
          .map((x) => `Aussage ${x.i + 1}: „${x.w}"`)
          .join(
            ', '
          )}) – so ordnet man ohne Nachdenken ein. Formuliere mindestens ein Werturteil ohne diese Wörter um (die Wertung steckt dann in Adjektiven oder im Vergleich, z. B. „ein Rückschritt", „ein Gewinn für alle") oder gib einem Sachurteil ein wertend klingendes Wort, das dort nur die Sache beschreibt.`
      )
  }
  if (probleme.length) return leer(probleme)
  // Je Zeile drei verschiedene Ziffern; die erste Ziffer des Codes ist nie 0
  const zeilen = urteile.map((u, i) => {
    let z = verschiedeneZiffern(3, rng)
    for (let v = 0; i === 0 && v < 20 && z[ARTEN.findIndex((x) => x.wert === u.art)] === 0; v++) z = verschiedeneZiffern(3, rng)
    return { ...u, ziffern: z, richtig: z[ARTEN.findIndex((x) => x.wert === u.art)] }
  })
  const code = zeilen.map((z) => z.richtig).join('')
  const liste = zeilen.map((z, i) => `${i + 1}. „${z.text}" – ${ARTEN.map((a, k) => `${a.name} ⟨${z.ziffern[k]}⟩`).join(' · ')}`).join('\n\n')
  return {
    bloecke: [
      aufgabe(
        `Ordnet jede Aussage ein. **Sachaussage:** überprüfbare Tatsache (wer, was, wann, wo). **Sachurteil:** begründete Deutung von Ursachen, Folgen oder Bedeutung. **Werturteil:** Bewertung nach Werten und Normen. Notiert die Ziffer hinter der richtigen Art.\n\n${liste}`,
        { ...emptyAnswer('gapText'), gapText: zeilen.map((z, i) => `${i + 1}: [[${z.richtig}]]`).join('   ') },
        zeilen.map((z, i) => `${i + 1}. ${ARTEN.find((a) => a.wert === z.art)!.name} ⟨${z.richtig}⟩ – ${z.begruendung}`).join('\n'),
        'ordne'
      )
    ],
    code,
    herleitung: zeilen.map((z, i) => `${i + 1}: ${z.art} ⟨${z.richtig}⟩`).join(' · '),
    schritte: [
      'Lest jede Aussage. Fragt: Lässt sie sich überprüfen, deutet sie Zusammenhänge oder bewertet sie?',
      'Achtung: Wertende Wörter allein machen noch kein Werturteil – und ein sachlicher Ton noch kein Sachurteil.',
      'Die Ziffern hinter den richtigen Arten, Aussage 1 zuerst, ergeben euren Code.'
    ],
    probleme
  }
}

// ---------- Caesar-Chiffre ----------

const ALPHABET_ZAHLEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  .split('')
  .map((c, i) => `${c}${i + 1}`)
  .join(' ')

/** Großbuchstaben A–Z, Umlaute ausgeschrieben – so lässt sich jeder Buchstabe verschieben */
export function chiffreText(t: string): string {
  return t
    .toUpperCase()
    .replace(/Ä/g, 'AE')
    .replace(/Ö/g, 'OE')
    .replace(/Ü/g, 'UE')
    .replace(/ß|ẞ/g, 'SS')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function caesar(t: string, schluessel: number): string {
  const k = ((schluessel % 26) + 26) % 26
  return chiffreText(t).replace(/[A-Z]/g, (c) => String.fromCharCode(65 + ((c.charCodeAt(0) - 65 + k) % 26)))
}

/** Schlüsselwort aus Großbuchstaben (Umlaute ausgeschrieben, sonst nichts) */
export const schluesselWort = (t: string): string => chiffreText(t).replace(/[^A-Z]/g, '')

/**
 * Geheimschrift ab Stufe 3 (23.12.2026, abgestimmt „Schlüsselwort ab Stufe 3": Caesar war mit 25 Versuchen an einem kurzen
 * Wort zu knacken). Vigenère in der Schulform: Jeder Buchstabe des Schlüsselworts verschiebt um seine Stelle im Alphabet
 * (A = 1 … Z = 26); nur Buchstaben rücken im Schlüsselwort weiter, Leer- und Satzzeichen bleiben stehen.
 */
export function vigenere(t: string, wort: string, zurueck = false): string {
  const k = schluesselWort(wort)
  if (!k) return chiffreText(t)
  let i = 0
  return chiffreText(t).replace(/[A-Z]/g, (c) => {
    const v = (k.charCodeAt(i++ % k.length) - 64) % 26
    return String.fromCharCode(65 + ((c.charCodeAt(0) - 65 + (zurueck ? 26 - v : v)) % 26))
  })
}

export function baueChiffre(r: FachRaetselAntwort, nr: number, rng: Rng, stufe: EscapeStufe, grade: number): Gebaut {
  const marke = `Rätsel ${nr} (Geheimschrift)`
  const aussagen = (r.geheimAussagen ?? []).map((a) => ({ text: s(a.text), wahr: s(a.wahr) === 'wahr' })).filter((a) => a.text)
  // Bezug nur mit einer ZAHL als Schlüssel (Probe-Raum Jg. 7: bezugWert „Zunftmeister" – das Rätsel fiel aus);
  // sonst gilt die Schlüsselfrage
  const wortModus = stufe >= 3
  const bezug = Boolean(s(r.bezugVon) && (wortModus ? /^[A-Za-zÄÖÜäöüß]{4,12}$/.test(s(r.bezugWert)) : /^\s*\d{1,2}\s*$/.test(s(r.bezugWert))))
  const schluessel = wortModus ? 0 : Number((bezug ? s(r.bezugWert) : s(r.schluessel)).replace(/[^\d]/g, ''))
  const wort = wortModus ? schluesselWort(bezug ? s(r.bezugWert) : s(r.schluesselwort) || s(r.schluessel)) : ''
  const frage = s(r.schluesselFrage)
  const probleme: string[] = []
  // Ab Stufe 3 fünf bis sechs Aussagen (Probe-Raum Jg. 7: vier Aussagen = nur 16 mögliche Codes zum Ausprobieren)
  const mindest = stufe >= 3 ? 5 : 3
  if (aussagen.length < mindest || aussagen.length > 6) probleme.push(`${marke}: ${mindest} bis 6 Aussagen nötig (geliefert: ${aussagen.length}).`)
  if (!aussagen.some((a) => a.wahr) || aussagen.every((a) => a.wahr)) probleme.push(`${marke}: Mindestens eine wahre und eine falsche Aussage nötig.`)
  if (stufe >= 3) {
    const verrat = signalwortVerrat(
      aussagen.filter((a) => a.wahr).map((a) => a.text),
      aussagen.filter((a) => !a.wahr).map((a) => a.text),
      marke
    )
    if (verrat) probleme.push(verrat)
  }
  // Schlüsselwort: jeder Buchstabe einzeln nachschlagen (Probe Reformation Jg. 7: sechs Aussagen mit bis zu 70 Buchstaben)
  const buchstaben = (t: string): number => chiffreText(t).replace(/[^A-Z]/g, '').length
  const lang = aussagen.find((a) => a.text.split(/\s+/).length > (wortModus ? 8 : 14) || (wortModus && buchstaben(a.text) > 42))
  if (lang) probleme.push(`${marke}: „${lang.text}" ist zu lang zum Entschlüsseln (höchstens ${wortModus ? '6 Wörter und 35 Buchstaben' : '12 Wörter'}).`)
  if (wortModus) {
    if (wort.length < 4 || wort.length > 12 || new Set(wort).size < 3)
      probleme.push(
        `${marke}: Das Schlüsselwort muss 4 bis 10 Buchstaben mit mindestens 3 verschiedenen haben (${
          bezug ? `Wert aus Rätsel ${s(r.bezugVon)}` : 'Antwort der Schlüsselfrage'
        }: „${bezug ? s(r.bezugWert) : s(r.schluesselwort)}").`
      )
  } else if (!Number.isInteger(schluessel) || schluessel < 1 || schluessel > 25)
    probleme.push(
      `${marke}: Der Schlüssel muss eine Zahl von 1 bis 25 sein (${bezug ? `Wert aus Rätsel ${s(r.bezugVon)}` : 'Antwort der Schlüsselfrage'}: „${
        bezug ? s(r.bezugWert) : s(r.schluessel)
      }").`
    )
  if (!bezug && !frage) probleme.push(`${marke}: Die Schlüsselfrage fehlt (oder ein Bezug auf ein früheres Rätsel).`)
  // Probe-Raum Jg. 10: „Die typische Verschiebung um drei lässt sich schon an GHU → DER erkennen"
  if (!wortModus && stufe >= 3 && [1, 3, 13, 25].includes(schluessel))
    probleme.push(
      `${marke}: Der Schlüssel ${schluessel} ist ein Standardwert (Caesar 3, ROT13, ±1) – den probiert man zuerst. Ab Stufe 3 einen anderen Schlüssel wählen.`
    )
  if (probleme.length) return leer(probleme)
  const zeilen = aussagen.map((a, i) => {
    let z = verschiedeneZiffern(2, rng)
    for (let v = 0; i === 0 && v < 20 && z[a.wahr ? 0 : 1] === 0; v++) z = verschiedeneZiffern(2, rng)
    return { ...a, geheim: wortModus ? vigenere(a.text, wort) : caesar(a.text, schluessel), ziffern: z, richtig: a.wahr ? z[0] : z[1] }
  })
  const code = zeilen.map((z) => z.richtig).join('')
  const alphabet = 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z'
  const jung = grade <= 6 || stufe <= 2
  const anleitung = wortModus
    ? stufe >= 4
      ? 'Der Text ist mit einem Schlüsselwort verschlüsselt: Jeder Buchstabe des Schlüsselworts gibt an, um wie viele Stellen ein Buchstabe des Textes verschoben ist (A = 1, B = 2 … Z = 26); jede Aussage beginnt wieder mit dem ersten Buchstaben.'
      : 'Der Text ist mit einem Schlüsselwort verschlüsselt. Schreibt das Schlüsselwort immer wieder über die Buchstaben einer Aussage (Leer- und Satzzeichen überspringen; jede Aussage beginnt wieder mit dem ersten Buchstaben). Jeder Buchstabe darüber sagt, um wie viele Stellen verschoben wurde: A = 1, B = 2 … Z = 26. Zum Entschlüsseln geht ihr um so viele Stellen zurück.'
    : jung
    ? 'Jeder Buchstabe ist im Alphabet um den Schlüssel nach hinten verschoben. Beispiel: Bei Schlüssel 3 wird aus A ein D. Zum Entschlüsseln geht ihr also um den Schlüssel zurück (aus D wird wieder A). Tipp: Schreibt das Alphabet zweimal untereinander und verschiebt die untere Reihe.'
    : stufe >= 4
    ? 'Der Text ist mit dem Caesar-Verfahren verschlüsselt: Jeder Buchstabe ist um dieselbe Zahl im Alphabet verschoben.'
    : 'Der Text ist mit dem Caesar-Verfahren verschlüsselt: Jeder Buchstabe ist um den Schlüssel im Alphabet nach hinten verschoben. Zum Entschlüsseln geht ihr um den Schlüssel zurück.'
  return {
    bloecke: [
      aufgabe(
        `${bezug ? '' : `**Schlüsselfrage:** ${frage} – die Antwort (${wortModus ? 'ein Wort' : 'eine Zahl'}) ist euer Schlüssel.\n\n`}${anleitung}\n\n**${
          wortModus ? ALPHABET_ZAHLEN : alphabet
        }**\n\nEntschlüsselt die Aussagen und entscheidet: wahr oder falsch?\n\n${zeilen
          .map((z, i) => `${i + 1}. **${z.geheim}** – wahr ⟨${z.ziffern[0]}⟩ · falsch ⟨${z.ziffern[1]}⟩`)
          .join('\n\n')}`,
        { ...emptyAnswer('gapText'), gapText: zeilen.map((z, i) => `${i + 1}: [[${z.richtig}]]`).join('   ') },
        `Schlüssel ${wortModus ? wort : schluessel}${bezug ? '' : ` (${frage})`}\n${zeilen
          .map((z, i) => `${i + 1}. ${chiffreText(z.text)} – ${z.wahr ? 'wahr' : 'falsch'} ⟨${z.richtig}⟩`)
          .join('\n')}`,
        'entschlüssele'
      )
    ],
    code,
    herleitung: `Schlüssel ${wortModus ? wort : schluessel} · ${zeilen.map((z, i) => `${i + 1}: ${z.wahr ? 'wahr' : 'falsch'} ⟨${z.richtig}⟩`).join(' · ')}`,
    ergebnisse: [code, wortModus ? wort : String(schluessel)],
    schritte: [
      bezug
        ? 'Holt euch den Schlüssel aus dem früheren Rätsel.'
        : `Beantwortet die Schlüsselfrage – ${wortModus ? 'das Wort' : 'die Zahl'} ist euer Schlüssel.`,
      'Entschlüsselt jede Aussage Buchstabe für Buchstabe und entscheidet, ob sie stimmt.',
      'Die Ziffern hinter euren Entscheidungen, Aussage 1 zuerst, ergeben euren Code.'
    ],
    probleme
  }
}

/** Jahreszahlen der neuen Formen für die zweite KI-Prüfung */
export function geschichteJahresAngaben(r: FachRaetselAntwort): { text: string; jahr: string }[] {
  if (s(r.form) === 'datieren') return (r.zeittafel ?? []).map((z) => ({ text: s(z.ereignis), jahr: s(z.jahr) }))
  if (s(r.form) === 'anachronismus')
    return (r.fehlerliste ?? [])
      .filter((f) => s((f as { seit?: string }).seit))
      .map((f) => ({ text: `Erstes Auftreten von „${s(f.falsch)}"`, jahr: s((f as { seit?: string }).seit) }))
  return []
}

// ---------- Leitjahre des Themas (23.12.2026) ----------

/*
 * BLINDE LEITJAHR-LISTE (23.12.2026, abgestimmt): Eine eigene KI-Anfrage nennt – ohne den Raum zu kennen – die Jahre, die
 * Lernende zum Thema kennen. Sie gehen als Verbot in den Auftrag; das Programm prüft jeden Code dagegen (escape.ts).
 * Blind, damit die Liste nicht von den Codes des Raums gefärbt ist.
 */
export const LEITJAHRE_SCHEMA = obj({
  jahre: arr(obj({ jahr: str('Jahreszahl, nur Ziffern'), ereignis: str('das Ereignis, kurz') }))
})
export interface LeitjahreAntwort {
  jahre?: { jahr?: string; ereignis?: string }[]
}

export function leitjahreAnfrage(meta: { topic: string; grade: string | number; learningGoals?: string }): {
  system: string
  user: string
  schemaName: string
  schema: typeof LEITJAHRE_SCHEMA
} {
  return {
    system:
      'Du bist Geschichtslehrkraft. Du nennst die Jahreszahlen, die Lernende zu einem Thema typischerweise kennen oder im Schulbuch hervorgehoben finden (Zeitleisten, Merkkästen, Überschriften) – also die Jahre, die eine Gruppe an einem Zahlenschloss zuerst ausprobieren würde.',
    user: [
      `Thema: „${meta.topic}", Klasse ${meta.grade}.`,
      s(meta.learningGoals) ? `Lernziele: ${s(meta.learningGoals)}` : '',
      'Nenne 10–15 solche Jahre (jahr, ereignis), die bekanntesten zuerst. Nur gesicherte Jahreszahlen, keine Spannen.'
    ]
      .filter(Boolean)
      .join('\n'),
    schemaName: 'escape_leitjahre',
    schema: LEITJAHRE_SCHEMA
  }
}

/** Gültige Leitjahre (3–4 Ziffern, 300–2100, ohne Dopplung) */
export function leitjahreAus(d: LeitjahreAntwort | null): { jahr: string; ereignis: string }[] {
  const aus = new Map<string, string>()
  for (const j of d?.jahre ?? []) {
    const jahr = s(j.jahr).replace(/\D/g, '')
    if (/^\d{3,4}$/.test(jahr) && Number(jahr) >= 300 && Number(jahr) <= 2100 && !aus.has(jahr)) aus.set(jahr, s(j.ereignis))
  }
  return [...aus].slice(0, 20).map(([jahr, ereignis]) => ({ jahr, ereignis }))
}

/** Zeile für den KI-Auftrag */
export const leitjahreRegel = (l: { jahr: string; ereignis: string }[]): string =>
  l.length
    ? `BEKANNTE JAHRE DES THEMAS (Lernende probieren sie am Schloss zuerst aus): ${l
        .map((x) => `${x.jahr}${x.ereignis ? ` (${x.ereignis})` : ''}`)
        .join(', ')}. Kein Code eines Rätsels darf eines dieser Jahre sein – auch keine Jahreszahl, die man als Code eingibt; die App prüft es nach.`
    : ''
