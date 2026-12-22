/**
 * Escape Room Chemie (18.12.2026, per Multiple Choice abgestimmt, Gedächtnis „Escape Chemie 18.12.2026").
 *
 * Vier eigene Formen, die das PROGRAMM nachprüft (shared/chemie/elemente.ts):
 *  - gleichung: Reaktionsschemata ausgleichen; die App gleicht selbst aus (Atombilanz, eindeutig) und markiert je
 *    Gleichung einen Stoff – sein Koeffizient ist eine Ziffer des Codes.
 *  - element: Steckbriefe von Elementen; die App prüft jedes Merkmal im Steckbrief (Periode, Gruppe, Ordnungszahl,
 *    Protonen/Elektronen, Außenelektronen, Schalen, Elementfamilie) an der Elementtabelle; Code = Ordnungszahlen.
 *  - molmasse: Molare Masse, Stoffmenge, Masse; die App rechnet mit den Atommassen nach (auch mit Schultabelle auf eine
 *    Nachkommastelle – liegen beide Rundungen verschieden, ist die Aufgabe ungeeignet); Code = gerundete Ergebnisse.
 *  - ghs: Gefahrenbeschreibungen den neun GHS-Piktogrammen zuordnen; die App nummeriert die Piktogramme.
 * Dazu die passenden Formen aus Englisch/Geschichte mit Chemie-Inhalten: Domino (z. B. Nachweisreaktionen),
 * Fehlersuche im Versuchsprotokoll, Labyrinth am Sachtext. Nur Papier (abgestimmt): Beobachtungen werden beschrieben.
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import {
  ausgleichen,
  ce,
  elementVon,
  ELEMENTE,
  formelAtome,
  formelTeilchen,
  hauptgruppe,
  molareMasse,
  reaktionLesen,
  schulMasse,
  valenzelektronen,
  type Element
} from '../../../../../shared/chemie/elemente'
import { GHS, ghsVon } from '../../../../../shared/chemie/ghs'
import { shuffle, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeMaterial } from '../model/types'
import { aufgabe, formelKlartext, s, type Gebaut } from './escapeBasis'
import { zahlenMuster } from './escapeNeu'
import { rechne } from './escapeRechnen'

const leer = (probleme: string[]): Gebaut => ({ bloecke: [], code: '', herleitung: '', schritte: [], probleme })
const deZahl = (x: number, stellen = 2): string => (Math.round(x * 10 ** stellen) / 10 ** stellen).toString().replace('.', ',')

// ---------- KI-Auftrag ----------

export const CHEMIE_FORM_REGELN: Record<
  'gleichung' | 'element' | 'molmasse' | 'ghs' | 'zuordnung' | 'textfehler' | 'textlabyrinth' | 'kreuzzahl' | 'lochschablone' | 'verteilt',
  string
> = {
  kreuzzahl:
    'FORM kreuzzahl: GENAU 12 kurze Aufgaben (kreuzaufgaben) zum Thema, je text (kurz, nennt Stoff, Element oder gegebene Zahlen, nie das Ergebnis) und rechnung (Chemie-Rechnung, siehe CHEMIE-RECHNUNGEN). Alle Ergebnisse sind ganze Zahlen von 100 bis 9999 (gern überwiegend vierstellig), verschieden, mit bunt gemischten Ziffern – keine Zahlenmuster wie 123, 345 oder 1111 und keine Folge, aus der man die nächste Zahl erraten kann; die App ordnet sie zu einem Gitter, in dem sie sich an gleichen Ziffern kreuzen. Die Aufgaben sind verschieden gebaut (verschiedene Größen und Rechenwege, nicht zwölfmal dieselbe Formel). Geeignet: Teilchen- bzw. molare Massen größerer Moleküle („M(C6H12O6)"), Vielfache („3 · M(H2SO4)"), Massen aus Stoffmengen („4 · M(CaCO3)"), Protonenzahlen mehrerer Atome („10 · Z(Hg) + Z(Mg)"). Nie zwei Größen miteinander multiplizieren (kein „Z(Mo) · Z(S)"). bezug bleibt leer.',
  lochschablone:
    'FORM lochschablone: 6–8 kurze Aufgaben (kurzaufgaben); loesungswort bleibt leer – die App legt die Ziffern des Codes unter die Löcher. Jede Aufgabe: je text (kurz, ohne Ergebnis), rechnung (Chemie-Rechnung) und fehlrechnung = ein TYPISCHER Denkfehler als Chemie-Rechnung, der ein anderes Ergebnis ergibt (z. B. Index übersehen: „M(HO)" statt „M(H2O)", Ordnungszahl mit Massenzahl verwechselt). Alle richtigen Ergebnisse sind ganze, verschiedene, positive Zahlen bis 99999. Die App baut Zahlenfeld, Schablone und Codefeld.',
  verteilt:
    'FORM verteilt: 3–4 Infokarten (infokarten): Jede Karte trägt eine andere Angabe – Messwert, Formel, Steckbrief eines Elements, Beobachtung –, und nur alle zusammen lösen die Frage (frage). rechnung = die Chemie-Rechnung, die das Ergebnis liefert (ganze Zahl 10–9999), z. B. „88 : M(CO2)" oder „Z(Na) + Z(Cl)". Jede Zahl der Rechnung und jeder Stoff bzw. jedes Element der Rechnung steht auf einer Karte (als Formel, Symbol oder Name); Atommassen stehen NICHT auf den Karten (das Periodensystem liegt bereit).',
  gleichung:
    'FORM gleichung: 3–4 Reaktionen (gleichungen), die zum Thema passen und chemisch korrekt sind (gesichertes Schulbuchwissen, reale Reaktionen). Je Reaktion: reaktion = das Reaktionsschema OHNE Koeffizienten mit Summenformeln, Pfeil „->" und „ + " mit Leerzeichen (nur das FORMAT: „A + B2 -> AB" mit echten Formeln), keine Ladungen, keine Zustandsangaben; beschreibung = die Wortgleichung oder der Zusammenhang, ohne Punkt am Ende. Wähle Reaktionen, die GENAU zu diesem Thema und diesen Lernzielen gehören, und nicht die immer gleichen Standardbeispiele (Knallgas, Magnesiumoxid, Methan), wenn das Thema andere hergibt. Jede Reaktion muss sich eindeutig ausgleichen lassen (eine einzige Reaktion, keine zwei vermischt) und mindestens ein Koeffizient muss größer als 1 sein; kein Koeffizient über 9. Bis Klasse 10 Schwefel als S und Phosphor als P (nicht S8/P4), erst ab Klasse 11 S8/P4. Die App gleicht selbst aus, markiert den Stoff für den Code und setzt die Lücken.',
  element:
    'FORM element: 3–4 Element-Steckbriefe (elemente). Je Steckbrief: hinweis = 2–3 Merkmale, die GENAU EIN Element festlegen, in Schulsprache und mit Fachbegriffen der Klasse (z. B. „Ich stehe in der 3. Periode und in der VII. Hauptgruppe. Als Gas bin ich gelbgrün und giftig."), ohne Namen und ohne Symbol des Elements; symbol = das Elementsymbol der Lösung. Verwende für die Merkmale diese Schreibweisen, damit die App sie prüfen kann: „n. Periode", „n. Hauptgruppe" (I–VIII oder 1–8) bzw. „Gruppe n", „Ordnungszahl n", „n Protonen", „n Elektronen", „n Außenelektronen", „n Elektronenschalen", „Edelgas", „Alkalimetall", „Erdalkalimetall", „Halogen". Verschiedene Elemente; nur Elemente, die die Klasse kennt (meist Hauptgruppen, Ordnungszahl bis 56). Die Ordnungszahlen bilden den Code – die App setzt ihn zusammen.',
  molmasse:
    'FORM molmasse: 2–3 Rechenaufgaben (rechnungen) zu Stoffen des Themas. Je Aufgabe: text = Aufgabentext mit allen gegebenen Größen und der Angabe „Rundet auf ganze Zahlen" bzw. „auf ganze Gramm"; formel = die Summenformel des Stoffs (z. B. „H2SO4"); gesucht = „M" (molare Masse in g/mol), „n" (Stoffmenge in mol aus einer Masse) oder „m" (Masse in g aus einer Stoffmenge); masse = gegebene Masse in g (nur bei „n"), stoffmenge = gegebene Stoffmenge in mol (nur bei „m"). Außerdem „c" (Stoffmengenkonzentration in mmol/L aus masse in g und volumen in L) und „mc" (Masse in g aus konzentration in mol/L und volumen in L). Wähle die Werte so, dass ganze, höchstens dreistellige Ergebnisse herauskommen (bei „n" glatte Stoffmengen wie 2 oder 5 mol). Die App rechnet mit den Atommassen des Periodensystems nach; Atommassen schreibst du NICHT in den Text, die Lernenden nehmen ihr Periodensystem.',
  ghs: 'FORM ghs: 3–5 Gefahren (gefahren) zum Thema, je text = eine Situation oder Eigenschaft eines Stoffes aus dem Unterricht (z. B. „Spiritus für den Brenner: Seine Dämpfe entzünden sich schon an einem Funken.") und ghs = das EINE passende Piktogramm (GHS01 explodierende Bombe, GHS02 Flamme, GHS03 Flamme über einem Kreis, GHS04 Gasflasche, GHS05 Ätzwirkung, GHS06 Totenkopf, GHS07 Ausrufezeichen, GHS08 Gesundheitsgefahr, GHS09 Umwelt). Jedes Piktogramm höchstens einmal; der text nennt weder das Piktogramm noch seinen Namen, sondern die Gefahr, an der man es erkennt. Nur fachlich korrekte Einstufungen. Die App zeigt alle neun Piktogramme mit Nummern.',
  zuordnung:
    'FORM zuordnung: 5–7 Paare (paare); loesungswort bleibt leer – die App vergibt je Karte eine Ziffer. Chemie-Zuordnungen zum Thema, z. B. Nachweis ↔ Beobachtung („Glimmspanprobe" ↔ „Der Span glüht hell auf"), Stoff ↔ Formel, Fachbegriff ↔ Erklärung, Teilchen ↔ Eigenschaft. Jede antwort passt zu GENAU EINER frage, alle antworten sind verschieden, keine frage enthält ihre eigene antwort. Formeln in den Paaren als Summenformel ohne $ (z. B. „CO2").',
  textfehler:
    'FORM textfehler: Ein kurzes Versuchsprotokoll oder ein Sachtext zum Thema in 6–9 Zeilen (textzeilen, je Zeile ein Satz). GENAU DREI Zeilen enthalten je GENAU EINEN fachlichen Fehler: falsche Formel, falsche Beobachtung, Beobachtung und Deutung vermischt, falsche Sicherheitsregel, falscher Fachbegriff. fehlerliste: zeile = Nummer ab 1, falsch = der fehlerhafte Ausdruck WÖRTLICH wie in der Zeile, richtig = die Berichtigung, erklaerung = kurze Begründung für die Lehrkraft. Alle anderen Zeilen sind fachlich richtig.',
  textlabyrinth:
    'FORM textlabyrinth: Ein Sachtext oder eine Versuchsbeschreibung (quelle.text, 120–220 Wörter, quelle.art = „lesetext") zum Thema und GENAU 5 Aussagen (aussagen): text, wahr („wahr" oder „falsch" laut Text) und beleg = die Stelle des Textes, WÖRTLICH kopiert (5–15 Wörter). Mindestens zwei wahre und zwei falsche Aussagen; falsche Aussagen widersprechen dem Text klar (typische Fehlvorstellungen sind gute falsche Aussagen, z. B. „Beim Lösen verschwindet das Salz"). Dazu GENAU 4 weitere Aussagen (taeuschAussagen: text, wahr) zum selben Text für die Täuschfelder, ebenso am Text entscheidbar.'
}

export const CHEMIE_REGEL =
  'ZAHLEN NACHRECHENBAR (Chemie, verbindlich): Nennt eine antwort (zuordnung) oder eine Aussage (aussagen beim textlabyrinth) einen BERECHNETEN Wert (pH, pOH, pKS, Konzentration, Stoffmenge, Masse, Volumen, Ausbeute …), dann gib dazu rechnung (Ausdruck in Schulschreibweise, z. B. „-lg(0,060 : 6)", „4,76 + lg(10 : 10)", „-lg(√(1,8 · 10^(-5) · 0,025))", „2 · M(H2O)") und wert bzw. behauptet (genau die Zahl, wie sie im Text steht) an – die App rechnet nach. Rechne jede Angabe selbst sorgfältig durch (z. B. erst neutralisieren, dann Henderson-Hasselbalch). ' +
  'CHEMIEDIDAKTIK: Nur gesichertes Fachwissen, Fachsprache der Klasse, Stoff- und Teilchenebene sauber trennen. Formeln in Texten als Summenformel in $\\ce{…}$ (z. B. $\\ce{H2O}$); in den Feldern reaktion, formel, symbol und paare OHNE $. Rahmenhandlung im Labor, Museum oder Alltag – keine Anleitungen zu gefährlichen Versuchen, keine Herstellung giftiger oder explosiver Stoffe; Versuche werden nur beschrieben (Papier, keine Durchführung).'

/** Zusätzliche Felder im Antwortschema (nur Chemie) */
export const CHEMIE_SCHEMA_FELDER = {
  gleichungen: arr(obj({ reaktion: str('Reaktionsschema ohne Koeffizienten, Format „A + B2 -> AB"'), beschreibung: str() }), 'gleichung: 3–4, sonst leer'),
  elemente: arr(obj({ hinweis: str('Steckbrief ohne Name und Symbol'), symbol: str('Elementsymbol der Lösung') }), 'element: 3–4, sonst leer'),
  rechnungen: arr(
    obj({
      text: str('Aufgabentext mit allen gegebenen Größen'),
      formel: str('Summenformel'),
      gesucht: enumOf(['M', 'n', 'm', 'c', 'mc']),
      masse: str('gegebene Masse in g (bei n und c), sonst leer'),
      stoffmenge: str('gegebene Stoffmenge in mol (bei m), sonst leer'),
      volumen: str('gegebenes Volumen der Lösung in L (bei c und mc), sonst leer'),
      konzentration: str('gegebene Konzentration in mol/L (bei mc), sonst leer')
    }),
    'molmasse: 2–3, sonst leer'
  ),
  gefahren: arr(obj({ text: str('Gefahr/Situation ohne Piktogrammnamen'), ghs: enumOf(GHS.map((g) => g.code)) }), 'ghs: 3–5, sonst leer'),
  kreuzaufgaben: arr(obj({ text: str(), rechnung: str('Chemie-Rechnung') }), 'kreuzzahl: genau 12, sonst leer'),
  kurzaufgaben: arr(obj({ text: str(), rechnung: str('Chemie-Rechnung'), fehlrechnung: str('typischer Denkfehler') }), 'lochschablone: Aufgaben, sonst leer')
}

export interface ChemieRaetselAntwort {
  gleichungen?: { reaktion?: string; beschreibung?: string }[]
  elemente?: { hinweis?: string; symbol?: string }[]
  rechnungen?: { text?: string; formel?: string; gesucht?: string; masse?: string; stoffmenge?: string; volumen?: string; konzentration?: string }[]
  gefahren?: { text?: string; ghs?: string }[]
  kreuzaufgaben?: { text?: string; rechnung?: string }[]
  kurzaufgaben?: { text?: string; rechnung?: string; fehlrechnung?: string }[]
}

// ---------- Gleichungen ausgleichen ----------

/**
 * Schreibweise der Sekundarstufe I (22.12.2026, Wunsch der Lehrkraft): Bis Klasse 10 stehen Schwefel und Phosphor wie im
 * Schulbuch einatomig (S, P) – mit S8 bekam eine Jg.-9-Gleichung den ungewohnten Koeffizienten 8. Ab Klasse 11 bleibt
 * S8/P4, wie die KI es liefert. Nur ganze Stoffe werden ersetzt (nicht „SO2“, „P4O10“).
 */
export function schulSchreibweise(reaktion: string, klasse: number): string {
  if (klasse > 10) return reaktion
  return reaktion.replace(/(^|[\s+>])(\d*)(S8|P4)(?=\s|$)/g, (_, vor: string, k: string, stoff: string) => `${vor}${k}${stoff[0]}`)
}

/** Reaktionsgleichungen: die App gleicht aus; der Koeffizient vor dem markierten Stoff ist je Gleichung eine Ziffer */
export function baueGleichung(r: ChemieRaetselAntwort, nr: number, rng: Rng, klasse = 9): Gebaut {
  const marke = `Rätsel ${nr} (Gleichungen ausgleichen)`
  const roh = (r.gleichungen ?? []).filter((g) => s(g.reaktion)).map((g) => ({ ...g, reaktion: schulSchreibweise(s(g.reaktion), klasse) }))
  const probleme: string[] = []
  if (roh.length < 3 || roh.length > 4) probleme.push(`${marke}: 3–4 Reaktionen nötig (geliefert: ${roh.length}).`)
  const fertig: { stoffe: string[]; links: number; k: number[]; markiert: number; beschreibung: string }[] = []
  roh.forEach((g, i) => {
    const l = reaktionLesen(s(g.reaktion))
    if ('fehler' in l) return void probleme.push(`${marke}, Gleichung ${i + 1}: ${l.fehler}`)
    const a = ausgleichen(l, true)
    if ('fehler' in a) return void probleme.push(`${marke}, Gleichung ${i + 1} („${s(g.reaktion)}"): ${a.fehler}`)
    if (a.koeffizienten.some((k) => k > 9))
      return void probleme.push(`${marke}, Gleichung ${i + 1}: Ein Koeffizient ist größer als 9 – für den Code ungeeignet.`)
    if (a.koeffizienten.every((k) => k === 1))
      return void probleme.push(`${marke}, Gleichung ${i + 1} („${s(g.reaktion)}") ist schon ausgeglichen – nichts zu tun.`)
    const stoffe = [...l.edukte, ...l.produkte]
    // Markiert wird ein Stoff mit Koeffizient > 1 (sonst wäre die Ziffer „1" ohne Ausgleichen erratbar)
    const kandidaten = a.koeffizienten.map((k, j) => (k > 1 ? j : -1)).filter((j) => j >= 0)
    const markiert = kandidaten[Math.floor(rng() * kandidaten.length)]
    fertig.push({ stoffe, links: l.edukte.length, k: a.koeffizienten, markiert, beschreibung: s(g.beschreibung) })
  })
  if (probleme.length) return leer(probleme)
  // Kein erratbarer Code wie 222 oder 123 (22.12.2026, Befund Reaktionskinetik: 2 H2O2, 2 CO2, 2 C2H4 → 222) –
  // andere Stoffe mit Koeffizient > 1 markieren, solange es welche gibt
  for (let v = 0; v < 60 && zahlenMuster(fertig.map((g) => String(g.k[g.markiert])).join('')); v++) {
    const g = fertig[Math.floor(rng() * fertig.length)]
    const kandidaten = g.k.map((k, j) => (k > 1 ? j : -1)).filter((j) => j >= 0)
    g.markiert = kandidaten[Math.floor(rng() * kandidaten.length)]
  }
  const seite = (g: (typeof fertig)[number], mitLoesung: boolean, von: number, bis: number): string =>
    g.stoffe
      .slice(von, bis)
      .map((st, j) => {
        const idx = von + j
        // Eingerahmt statt fett (22.12.2026): „**" um eine Formel blieb als Sternchen stehen – Fettdruck wirkt in $…$ nicht
        const formel = idx === g.markiert ? ce(st).replace(/^\$(.*)\$$/, '$\\boxed{$1}$') : ce(st)
        return `${mitLoesung ? `[[${g.k[idx]}]]` : ''} ${formel}`.trim()
      })
      .join(' + ')
  const zeile = (g: (typeof fertig)[number], mitLoesung: boolean): string =>
    `${seite(g, mitLoesung, 0, g.links)} $\\ce{->}$ ${seite(g, mitLoesung, g.links, g.stoffe.length)}`
  const code = fertig.map((g) => String(g.k[g.markiert])).join('')
  return {
    bloecke: [
      aufgabe(
        'Gleicht die Reaktionsgleichungen aus: Setzt vor jeden Stoff die passende Zahl – auch die 1. Zählt danach die Atome auf beiden Seiten.',
        {
          ...emptyAnswer('gapText'),
          // „… zu Wasser.:" vermeiden (Praxislauf 18.12.2026)
          gapText: fertig.map((g, i) => `${i + 1}. ${g.beschreibung ? `${g.beschreibung.replace(/[.:;!]+$/, '')}:\n` : ''}${zeile(g, true)}`).join('\n\n')
        },
        fertig.map((g, i) => `${i + 1}. ${g.stoffe.map((st, j) => `${g.k[j]} ${st}`).join(' · ')}`).join('\n'),
        'gleiche aus'
      ),
      aufgabe(
        'Die Zahl vor dem eingerahmten Stoff jeder Gleichung ist eine Ziffer eures Codes (Gleichung 1 zuerst).',
        { ...emptyAnswer('gapText'), gapText: `Code: ${fertig.map((g) => `[[${g.k[g.markiert]}]]`).join(' ')}` },
        `Code: ${code}`,
        'ergänze'
      )
    ],
    code,
    herleitung: fertig.map((g) => `${g.stoffe[g.markiert]}: ${g.k[g.markiert]} (${g.stoffe.map((st, j) => `${g.k[j]} ${st}`).join(', ')})`).join(' · '),
    schritte: [
      'Zählt für jede Gleichung die Atome jeder Sorte links und rechts.',
      'Setzt Zahlen vor die Stoffe, bis links und rechts gleich viele Atome jeder Sorte stehen (bei Ionen auch gleich viele Ladungen). Die Formeln selbst dürft ihr nicht verändern.',
      'Die Zahlen vor den eingerahmten Stoffen ergeben der Reihe nach euren Code.'
    ],
    probleme
  }
}

// ---------- Element-Steckbriefe ----------

const ROEMISCH: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 }
const zahl = (x: string): number => ROEMISCH[x.toUpperCase()] ?? Number(x)

/** Merkmale im Steckbrief, die sich an der Tabelle prüfen lassen – jedes als Bedingung an ein Element */
export function merkmale(hinweis: string): { text: string; passt: (e: Element) => boolean }[] {
  const t = hinweis.replace(/\s+/g, ' ')
  const m: { text: string; passt: (e: Element) => boolean }[] = []
  const alle = (re: RegExp, f: (n: number, roh: string) => { text: string; passt: (e: Element) => boolean }): void => {
    for (const x of t.matchAll(re)) m.push(f(zahl(x[1] ?? x[2] ?? ''), x[0]))
  }
  alle(/(\d+)\.\s*Periode|Periode\s+(\d+)/gi, (_, roh) => {
    const n = Number(/\d+/.exec(roh)![0])
    return { text: roh, passt: (e) => e.periode === n }
  })
  alle(/\b(VIII|VII|VI|IV|V|III|II|I|[1-8])\.\s*Hauptgruppe|Hauptgruppe\s+(VIII|VII|VI|IV|V|III|II|I|[1-8])\b/g, (_, roh) => {
    const n = zahl(/(VIII|VII|VI|IV|V|III|II|I|[1-8])/.exec(roh)![1])
    return { text: roh, passt: (e) => hauptgruppe(e) === n }
  })
  alle(/(?<!Haupt|Neben)\bGruppe\s+(\d{1,2})\b/g, (n, roh) => ({ text: roh, passt: (e) => e.gruppe === n }))
  alle(/Ordnungszahl(?:\s+ist|\s+von|:)?\s+(\d{1,3})/gi, (n, roh) => ({ text: roh, passt: (e) => e.z === n }))
  alle(/(\d{1,3})\s+Protonen/gi, (n, roh) => ({ text: roh, passt: (e) => e.z === n }))
  alle(/(\d{1,3})\s+Elektronen(?!schale)/gi, (n, roh) =>
    // „n Elektronen" im neutralen Atom = Ordnungszahl; „n Außen-/Valenzelektronen" prüft die eigene Regel
    ({ text: roh, passt: (e) => e.z === n })
  )
  alle(/(\d)\s+(?:Außen|Valenz)elektronen/gi, (n, roh) => ({ text: roh, passt: (e) => valenzelektronen(e) === n }))
  alle(/(\d)\s+(?:Elektronen)?[Ss]chalen/g, (n, roh) => ({ text: roh, passt: (e) => e.periode === n }))
  if (/\bEdelgas/i.test(t)) m.push({ text: 'Edelgas', passt: (e) => e.gruppe === 18 })
  if (/\bAlkalimetall/i.test(t)) m.push({ text: 'Alkalimetall', passt: (e) => e.gruppe === 1 && e.symbol !== 'H' })
  if (/\bErdalkalimetall/i.test(t)) m.push({ text: 'Erdalkalimetall', passt: (e) => e.gruppe === 2 })
  if (/\bHalogen/i.test(t)) m.push({ text: 'Halogen', passt: (e) => e.gruppe === 17 })
  return m
}

/** Element-Steckbriefe: Merkmale an der Tabelle geprüft; Code = Ordnungszahlen in der Reihenfolge der Steckbriefe */
export function baueElement(r: ChemieRaetselAntwort, nr: number): Gebaut {
  const marke = `Rätsel ${nr} (Element-Steckbriefe)`
  const roh = (r.elemente ?? []).filter((x) => s(x.hinweis))
  const probleme: string[] = []
  if (roh.length < 3 || roh.length > 4) probleme.push(`${marke}: 3–4 Steckbriefe nötig (geliefert: ${roh.length}).`)
  const liste: { hinweis: string; e: Element; geprueft: number; eindeutig: boolean }[] = []
  roh.forEach((x, i) => {
    const e = elementVon(s(x.symbol))
    if (!e) return void probleme.push(`${marke}, Steckbrief ${i + 1}: „${s(x.symbol)}" ist kein Elementsymbol.`)
    const h = s(x.hinweis)
    if (new RegExp(`\\b${e.name}\\b`, 'i').test(h) || new RegExp(`(^|[^A-Za-z])${e.symbol}([^a-z]|$)`).test(h.replace(/\$[^$]*\$/g, '')))
      probleme.push(`${marke}, Steckbrief ${i + 1}: Der Steckbrief nennt das Element selbst („${e.name}").`)
    const mm = merkmale(h)
    const falsch = mm.filter((m) => !m.passt(e))
    if (falsch.length) probleme.push(`${marke}, Steckbrief ${i + 1}: „${falsch.map((f) => f.text).join('", „')}" passt nicht zu ${e.name} (${e.symbol}).`)
    const moegliche = ELEMENTE.filter((k) => mm.every((m) => m.passt(k)))
    liste.push({ hinweis: h, e, geprueft: mm.length, eindeutig: mm.length > 0 && moegliche.length === 1 })
  })
  if (new Set(liste.map((x) => x.e.z)).size < liste.length) probleme.push(`${marke}: Zwei Steckbriefe beschreiben dasselbe Element.`)
  if (liste.some((x) => x.geprueft === 0))
    probleme.push(`${marke}: Ein Steckbrief enthält kein prüfbares Merkmal (Periode, Hauptgruppe, Ordnungszahl, Elementfamilie …).`)
  if (probleme.length) return leer(probleme)
  const code = liste.map((x) => String(x.e.z)).join('')
  if (code.length > 8) return leer([`${marke}: Die Ordnungszahlen ergeben einen zu langen Code (${code.length} Ziffern) – kleinere Ordnungszahlen wählen.`])
  return {
    bloecke: [
      aufgabe(
        `Wer bin ich? Findet zu jedem Steckbrief das Element im Periodensystem. Notiert Name, Symbol und Ordnungszahl.\n\n${liste
          .map((x, i) => `**${i + 1}.** ${x.hinweis}`)
          .join('\n\n')}`,
        {
          ...emptyAnswer('gapText'),
          gapText: liste.map((x, i) => `${i + 1}. Element: [[${x.e.name}]]  Symbol: [[${x.e.symbol}]]  Ordnungszahl: [[${x.e.z}]]`).join('\n')
        },
        liste.map((x, i) => `${i + 1}. ${x.e.name} (${x.e.symbol}), Ordnungszahl ${x.e.z}`).join('\n'),
        'bestimme'
      )
    ],
    code,
    herleitung: liste
      .map((x) => `${x.e.symbol} = ${x.e.z}${x.eindeutig ? '' : ' (Merkmale allein nicht eindeutig – Rest des Steckbriefs prüfen)'}`)
      .join(' · '),
    schritte: [
      'Lest jeden Steckbrief. Sucht im Periodensystem die Periode, die Gruppe oder die Ordnungszahl, die genannt wird.',
      'Prüft mit den übrigen Angaben, ob nur noch ein Element passt.',
      'Schreibt die Ordnungszahlen der Elemente der Reihe nach hintereinander: Das ist euer Code.'
    ],
    probleme
  }
}

// ---------- Molare Masse / Stoffmenge / Masse ----------

const dezimal = (x: string): number =>
  Number(
    s(x)
      .replace(/[^\d,.-]/g, '')
      .replace(',', '.')
  )

/** Rechnet eine Aufgabe nach – exakt und mit Schultabelle (eine Nachkommastelle); null, wenn nicht rechenbar */
export function chemieRechnen(
  x: NonNullable<ChemieRaetselAntwort['rechnungen']>[number]
): { genau: number; schule: number; formel: string } | { fehler: string } {
  const formel = s(x.formel)
  const M = molareMasse(formel)
  const Ms = molareMasse(formel, schulMasse)
  if (M === null || Ms === null) return { fehler: `„${formel}" ist keine gültige Summenformel.` }
  const gesucht = s(x.gesucht)
  if (gesucht === 'M') return { genau: M, schule: Ms, formel: `M(${formel})` }
  if (gesucht === 'n') {
    const m = dezimal(s(x.masse))
    if (!(m > 0)) return { fehler: 'Für die Stoffmenge fehlt die gegebene Masse.' }
    return { genau: m / M, schule: m / Ms, formel: `n = ${deZahl(m)} g : M(${formel})` }
  }
  if (gesucht === 'm') {
    const n = dezimal(s(x.stoffmenge))
    if (!(n > 0)) return { fehler: 'Für die Masse fehlt die gegebene Stoffmenge.' }
    return { genau: n * M, schule: n * Ms, formel: `m = ${deZahl(n)} mol · M(${formel})` }
  }
  // Ab Stufe 4 (21.12.2026): Konzentration – drei Rechenschritte (M, n, c bzw. n, M, m)
  if (gesucht === 'c') {
    const m = dezimal(s(x.masse))
    const V = dezimal(s(x.volumen))
    if (!(m > 0) || !(V > 0)) return { fehler: 'Für die Konzentration fehlen Masse und Volumen.' }
    return { genau: (1000 * m) / (M * V), schule: (1000 * m) / (Ms * V), formel: `c = ${deZahl(m)} g : (M(${formel}) · ${deZahl(V, 3)} L)` }
  }
  if (gesucht === 'mc') {
    const c = dezimal(s(x.konzentration))
    const V = dezimal(s(x.volumen))
    if (!(c > 0) || !(V > 0)) return { fehler: 'Für die Masse fehlen Konzentration und Volumen.' }
    return { genau: c * V * M, schule: c * V * Ms, formel: `m = ${deZahl(c, 3)} mol/L · ${deZahl(V, 3)} L · M(${formel})` }
  }
  return { fehler: `Unbekannte Größe „${gesucht}" (M, n, m, c oder mc).` }
}

export function baueMolmasse(r: ChemieRaetselAntwort, nr: number): Gebaut {
  const marke = `Rätsel ${nr} (Molare Masse)`
  const roh = (r.rechnungen ?? []).filter((x) => s(x.text) && s(x.formel))
  const probleme: string[] = []
  if (roh.length < 2 || roh.length > 3) probleme.push(`${marke}: 2–3 Rechenaufgaben nötig (geliefert: ${roh.length}).`)
  const ergebnisse: { text: string; wert: number; weg: string; einheit: string }[] = []
  roh.forEach((x, i) => {
    const e = chemieRechnen(x)
    if ('fehler' in e) return void probleme.push(`${marke}, Aufgabe ${i + 1}: ${e.fehler}`)
    const a = Math.round(e.genau)
    const b = Math.round(e.schule)
    if (a !== b || Math.abs(e.genau - a) > 0.4)
      return void probleme.push(
        `${marke}, Aufgabe ${i + 1}: Das Ergebnis ${deZahl(e.genau)} liegt zu nah an einer Rundungsgrenze (Schultabelle ${deZahl(
          e.schule
        )}) – andere Werte wählen.`
      )
    if (s(x.gesucht) === 'n' && Math.abs(e.genau - a) > 0.05)
      return void probleme.push(`${marke}, Aufgabe ${i + 1}: Die Stoffmenge ${deZahl(e.genau)} mol ist nicht glatt – Masse passend wählen.`)
    if (a < 1 || a > 999) return void probleme.push(`${marke}, Aufgabe ${i + 1}: Ergebnis ${a} ist nicht 1–999.`)
    const gs = s(x.gesucht)
    const gegebene = (
      gs === 'n' ? [x.masse] : gs === 'm' ? [x.stoffmenge] : gs === 'c' ? [x.masse, x.volumen] : gs === 'mc' ? [x.konzentration, x.volumen] : []
    ).map(s)
    for (const gegeben of gegebene)
      if (
        gegeben &&
        !s(x.text)
          .replace(/\./g, ',')
          .includes(gegeben.replace(/\s*(g|mol\/L|mol|L)\s*$/, '').replace('.', ','))
      )
        probleme.push(`${marke}, Aufgabe ${i + 1}: Der gegebene Wert ${gegeben} steht nicht im Aufgabentext.`)
    if (new RegExp(`(^|\\D)${a}(\\D|$)`).test(s(x.text).replace(/\$[^$]*\$/g, '')))
      probleme.push(`${marke}, Aufgabe ${i + 1}: Der Text nennt schon das Ergebnis ${a}.`)
    const einheit = gs === 'M' ? 'g/mol' : gs === 'n' ? 'mol' : gs === 'c' ? 'mmol/L' : 'g'
    ergebnisse.push({ text: s(x.text), wert: a, weg: `${e.formel} = ${deZahl(e.genau)} ${einheit} ≈ ${a} ${einheit}`, einheit })
  })
  if (probleme.length) return leer(probleme)
  const code = ergebnisse.map((x) => String(x.wert)).join('')
  return {
    bloecke: [
      aufgabe(
        `Berechnet mit den Atommassen aus eurem Periodensystem. Rundet die Ergebnisse auf ganze Zahlen.\n\n${ergebnisse
          .map((x, i) => `**${i + 1}.** ${x.text}`)
          .join('\n\n')}`,
        { ...emptyAnswer('gapText'), gapText: ergebnisse.map((x, i) => `${i + 1}. Ergebnis: [[${x.wert}]] ${x.einheit}`).join('\n') },
        ergebnisse.map((x, i) => `${i + 1}. ${x.weg}`).join('\n'),
        'berechne'
      )
    ],
    code,
    herleitung: ergebnisse.map((x) => x.weg).join(' · '),
    schritte: [
      'Sucht die Atommassen der Elemente im Periodensystem und berechnet die molare Masse.',
      'Rechnet mit n = m : M, m = n · M bzw. c = n : V weiter, wo es verlangt ist. Rundet erst am Ende auf ganze Zahlen.',
      'Die Ergebnisse der Reihe nach hintereinander geschrieben ergeben euren Code.'
    ],
    probleme
  }
}

// ---------- GHS-Piktogramme ----------

export function baueGhs(r: ChemieRaetselAntwort, nr: number, rng: Rng): Gebaut {
  const marke = `Rätsel ${nr} (Gefahrenpiktogramme)`
  const roh = (r.gefahren ?? []).map((g) => ({ text: s(g.text), ghs: ghsVon(s(g.ghs)) })).filter((g) => g.text)
  const probleme: string[] = []
  if (roh.length < 3 || roh.length > 5) probleme.push(`${marke}: 3–5 Gefahren nötig (geliefert: ${roh.length}).`)
  if (roh.some((g) => !g.ghs)) probleme.push(`${marke}: Eine Gefahr hat kein gültiges Piktogramm (GHS01–GHS09).`)
  const codes = roh.map((g) => g.ghs?.code)
  if (new Set(codes).size < codes.length) probleme.push(`${marke}: Ein Piktogramm kommt zweimal vor – der Code wäre nicht eindeutig.`)
  for (const g of roh)
    if (g.ghs && new RegExp(g.ghs.name.split(' ')[0], 'i').test(g.text) && g.ghs.name.length > 6)
      probleme.push(`${marke}: Der Text „${g.text}" nennt das Piktogramm „${g.ghs.name}" selbst.`)
  if (probleme.length) return leer(probleme)
  // Nummern 1–9 auf die neun Piktogramme verteilt (gemischt, damit die Reihenfolge GHS01… nicht hilft)
  const nummern = shuffle(
    Array.from({ length: 9 }, (_, i) => i + 1),
    rng
  )
  const nrVon = new Map(GHS.map((g, i) => [g.code, nummern[i]]))
  const tafeln = GHS.map((g) => ({ ghs: g.code, nr: String(nrVon.get(g.code)) })).sort((a, b) => Number(a.nr) - Number(b.nr))
  const material: EscapeMaterial = { art: 'piktogramme', tafeln }
  const code = roh.map((g) => String(nrVon.get(g.ghs!.code))).join('')
  return {
    bloecke: [
      aufgabe(
        `Welches Gefahrenpiktogramm gehört zu welcher Gefahr? Tragt die Nummer des Piktogramms ein.\n\n${roh
          .map((g, i) => `**${i + 1}.** ${g.text}`)
          .join('\n\n')}`,
        { ...emptyAnswer('gapText'), gapText: roh.map((g, i) => `${i + 1}. Piktogramm Nr. [[${nrVon.get(g.ghs!.code)}]]`).join('\n') },
        roh.map((g, i) => `${i + 1}. ${g.ghs!.code} ${g.ghs!.name} (${g.ghs!.gefahr}) = Nr. ${nrVon.get(g.ghs!.code)}`).join('\n'),
        'ordne zu'
      )
    ],
    material,
    code,
    herleitung: roh.map((g) => `${g.ghs!.name} = ${nrVon.get(g.ghs!.code)}`).join(' · '),
    schritte: [
      'Schaut euch die neun Gefahrenpiktogramme genau an: Wovor warnt jedes?',
      'Lest jede Gefahr und sucht das Piktogramm, das genau davor warnt.',
      'Die Nummern der Piktogramme in der Reihenfolge der Gefahren ergeben euren Code.'
    ],
    probleme
  }
}

// ---------- Chemie-Ausdrücke für Kreuzzahl, Lochschablone und Verteiltes Wissen (Ergänzung 18.12.2026) ----------

/**
 * Was die App in Chemie-Rechnungen auswertet. Die KI schreibt die Größe als Funktion; die App setzt die Werte aus der
 * Elementtabelle ein und rechnet den Rest mit dem Rechner der Mathematik (escapeRechnen.ts).
 */
export const CHEMIE_RECHNER =
  'CHEMIE-RECHNUNGEN (rechnung, fehlrechnung): Die App rechnet sie mit dem Periodensystem nach. Schreibe Größen als Funktion: M(Formel) = molare Masse in g/mol (bzw. Teilchenmasse in u), Z(Symbol) = Ordnungszahl (= Protonen = Elektronen im Atom), VE(Symbol) = Außenelektronen, HG(Symbol) = Hauptgruppe, P(Symbol) = Periode, Atome(Formel) = Zahl aller Atome einer Formeleinheit, Atome(Formel; Symbol) = Zahl der Atome dieses Elements, K(Reaktionsschema; Stoff) = Koeffizient dieses Stoffs in der ausgeglichenen Gleichung. Addiere nur Größen derselben Art (Massen mit Massen, Protonenzahlen mit Protonenzahlen) – nie Stoffmengen mit Ordnungszahlen oder Ordnungszahlen mit Außenelektronen; die gesuchte Zahl ist immer EINE sinnvolle chemische Größe (eine Masse, eine Stoffmenge, eine Teilchen- oder Atomzahl). Verknüpfen mit + − · : und Klammern, Zahlen mit Dezimalkomma, z. B. „2 · M(H2SO4)", „Z(Na) + Z(Cl)", „Atome(C6H12O6; H)", „88 : M(CO2)". Der Text nennt Stoffe, Elemente und gegebene Zahlen, aber nie das Ergebnis und keine Atommassen. Ergebnisse müssen ganze Zahlen sein (molare Massen und Massen runden sich auf ganze Zahlen; die App prüft auch mit Schultabelle).'

const FUNKTION = /\b(M|Z|VE|HG|P|Atome|K)\(((?:[^()]|\([^()]*\))*)\)/g
const komma = (x: number): string => String(Math.round(x * 1e6) / 1e6).replace('.', ',')

/** Chemie-Funktionen durch Zahlen ersetzen (genau bzw. mit Schultabelle); Fehlertext bei unbekannten Angaben */
function einsetzen(ausdruck: string, schule: boolean): { text: string } | { fehler: string } {
  let fehler = ''
  const text = ausdruck.replace(FUNKTION, (_, fn: string, arg0: string) => {
    const arg = arg0.trim()
    const [a, b] = arg.split(';').map((x) => x.trim())
    const el = (): Element | undefined => {
      const e = elementVon(a)
      if (!e) fehler ||= `„${a}" ist kein Element.`
      return e
    }
    let w: number | null = null
    if (fn === 'M') {
      w = molareMasse(a, schule ? schulMasse : undefined)
      if (w === null) fehler ||= `„${a}" ist keine gültige Formel.`
    } else if (fn === 'Z') w = el()?.z ?? null
    else if (fn === 'P') w = el()?.periode ?? null
    else if (fn === 'HG' || fn === 'VE') {
      const e = el()
      w = e ? (fn === 'HG' ? hauptgruppe(e) : valenzelektronen(e)) : null
      if (e && w === null) fehler ||= `${e.name} ist kein Hauptgruppenelement.`
    } else if (fn === 'Atome') {
      const f = formelAtome(a)
      if ('fehler' in f) fehler ||= f.fehler
      else w = b ? f.atome.get(elementVon(b)?.symbol ?? b) ?? 0 : [...f.atome.values()].reduce((x, y) => x + y, 0)
      if (b && w === 0) fehler ||= `In ${a} gibt es kein ${b}.`
    } else if (fn === 'K') {
      const l = reaktionLesen(a)
      if ('fehler' in l) fehler ||= l.fehler
      else {
        const k = ausgleichen(l)
        const i = [...l.edukte, ...l.produkte].findIndex((x) => x.replace(/\s+/g, '') === (b ?? '').replace(/\s+/g, ''))
        if ('fehler' in k) fehler ||= k.fehler
        else if (i < 0) fehler ||= `„${b}" kommt in „${a}" nicht vor.`
        else w = k.koeffizienten[i]
      }
    }
    return w === null ? '0' : `(${komma(w)})`
  })
  return fehler ? { fehler } : { text }
}

/**
 * Summen nur aus Größen derselben Art (Praxislauf 18.12.2026: „Stoffmenge + Ordnungszahlen", „Ordnungszahl +
 * Außenelektronen" – rechnerisch eindeutig, fachlich sinnlos). Arten: Masse (M), Teilchenzahl im Atom (Z = Protonen),
 * Außenelektronen (VE), Stellung im PSE (HG, P), Atomanzahl (Atome), Koeffizient (K). Liefert den Grund oder null.
 */
export function artMischung(ausdruck: string): string | null {
  const ART: Record<string, string> = {
    M: 'Masse/Stoffmenge',
    Z: 'Protonen-/Elektronenzahl',
    VE: 'Außenelektronen',
    HG: 'Hauptgruppe',
    P: 'Periode',
    Atome: 'Atomanzahl',
    K: 'Koeffizient'
  }
  // oberste Ebene an + und − teilen (nicht in Klammern)
  const terme: string[] = []
  let tiefe = 0
  let akt = ''
  for (const c of ausdruck) {
    if (c === '(') tiefe++
    if (c === ')') tiefe--
    if (tiefe === 0 && /[+\-−–]/.test(c) && akt.trim() && !/->$/.test(akt + c)) {
      terme.push(akt)
      akt = ''
    } else akt += c
  }
  terme.push(akt)
  // Produkt oder Quotient zweier Größen („Z(Mo) · Z(S)") ist fachlich sinnlos (Praxislauf 18.12.2026)
  for (const t of terme) {
    const faktoren: string[] = []
    let d = 0
    let f = ''
    for (const c of t) {
      if (c === '(') d++
      if (c === ')') d--
      if (d === 0 && /[·*:/×]/.test(c)) {
        faktoren.push(f)
        f = ''
      } else f += c
    }
    faktoren.push(f)
    if (faktoren.filter((x) => new RegExp(FUNKTION.source).test(x)).length > 1)
      return `„${ausdruck}" multipliziert oder teilt zwei chemische Größen – fachlich sinnlos; gesucht ist eine Größe (z. B. Anzahl · Masse).`
  }
  const arten = terme.map((t) => [...new Set([...t.matchAll(FUNKTION)].map((m) => ART[m[1]]))].sort().join('+')).filter(Boolean)
  if (new Set(arten).size > 1) return `„${ausdruck}" addiert Größen verschiedener Art (${[...new Set(arten)].join(' und ')}) – fachlich sinnlos.`
  return null
}

/** Wert einer Chemie-Rechnung: ganze Zahl, wenn genau und mit Schultabelle dasselbe gerundete Ergebnis herauskommt */
export function chemieWert(ausdruck: string): { wert: number } | { fehler: string } {
  const a = s(ausdruck)
  if (!a) return { fehler: 'Die Rechnung fehlt.' }
  const art = artMischung(a)
  if (art) return { fehler: art }
  const genau = einsetzen(a, false)
  const schule = einsetzen(a, true)
  if ('fehler' in genau) return genau
  if ('fehler' in schule) return schule
  const g = rechne(genau.text)
  const sch = rechne(schule.text)
  if (g === null || sch === null || /[A-Za-zÄÖÜäöü]/.test(genau.text.replace(/\b(runde|ggT|kgV|abs|max|min)\b/g, '')))
    return { fehler: `„${a}" lässt sich nicht auswerten.` }
  const r = Math.round(g)
  if (Math.round(sch) !== r || Math.abs(g - r) > 0.4) return { fehler: `„${a}" ergibt ${deZahl(g)} – keine eindeutige ganze Zahl (Rundungsgrenze).` }
  return { wert: r }
}

/**
 * Zahlenangaben in Chemie-Texten nachrechnen (21.12.2026, Probelauf Jg. 12: Pufferkarte nannte pH 4,58 statt 4,76).
 * Gilt für Werte mit Nachkommastellen (pH, pKS, Konzentrationen, Volumina …): Die KI nennt Rechnung und Wert, die App
 * rechnet nach – mit dem Periodensystem für M(…) und mit lg/ln/√. `soll` = Aussage gilt als richtig (wahr) bzw. falsch.
 */
export function chemieZahlPruefen(marke: string, text: string, rechnung: string, behauptet: string, soll = true): string | null {
  const a = s(rechnung)
  const b = formelKlartext(s(behauptet)).trim()
  if (!a && !b) return null
  if (!a || !b)
    return `${marke}: Zu „${text.slice(0, 70)}" fehlt ${a ? 'der genannte Wert (wert/behauptet)' : 'die Rechnung'} – berechnete Werte rechnet die App nach.`
  const zahl = Number(
    b
      .replace(/\s/g, '')
      .replace(',', '.')
      .replace(/[^\d.eE+-]/g, '')
  )
  if (!Number.isFinite(zahl)) return `${marke}: Der genannte Wert „${b}" ist keine Zahl.`
  const roh = einsetzen(a, false)
  if ('fehler' in roh) return `${marke}: ${roh.fehler}`
  const w = rechne(roh.text)
  if (w === null) return `${marke}: Die Rechnung „${a}" lässt sich nicht auswerten.`
  const stellen = (b.split(/[.,]/)[1] ?? '').replace(/\D.*$/, '').length
  const toleranz = Math.max(0.5 * 10 ** -stellen + 1e-9, Math.abs(zahl) * 0.005)
  const stimmt = Math.abs(w - zahl) <= toleranz
  const imText = formelKlartext(text).replace(/\s/g, '').includes(formelKlartext(b).replace(/\s/g, '').replace('.', ','))
  if (!imText) return `${marke}: Der Wert „${b}" steht nicht im Text („${text.slice(0, 70)}").`
  if (soll && !stimmt) return `${marke}: „${text.slice(0, 80)}" – nachgerechnet ${deZahl(w, Math.max(stellen, 2))} statt ${b} (${a}).`
  if (!soll && stimmt) return `${marke}: „${text.slice(0, 80)}" ist als falsch angegeben, nachgerechnet stimmt ${b} aber (${a}).`
  return null
}

type Kurz = { text?: string; rechnung?: string; fehlrechnung?: string; art?: string; bezug?: string }

/**
 * Chemie-Aufgaben für die Bauer der Mathematik vorbereiten: Rechnungen werden zu Zahlen (die die Bauer selbst nicht
 * mehr auswerten müssen), Fehler gesammelt. Ungültige Aufgaben fallen heraus und stehen in `probleme`.
 */
export function chemieAufgaben(liste: Kurz[] | undefined, marke: string): { aufgaben: Kurz[]; probleme: string[]; wege: Map<string, string> } {
  const probleme: string[] = []
  const wege = new Map<string, string>()
  const aufgaben: Kurz[] = []
  ;(liste ?? []).forEach((k, i) => {
    const w = chemieWert(s(k.rechnung))
    if ('fehler' in w) return void probleme.push(`${marke}, Aufgabe ${i + 1}: ${w.fehler}`)
    const f = s(k.fehlrechnung) ? chemieWert(s(k.fehlrechnung)) : null
    wege.set(String(w.wert), s(k.rechnung))
    aufgaben.push({ ...k, rechnung: String(w.wert), fehlrechnung: f && 'wert' in f ? String(f.wert) : '', art: '', bezug: '' })
  })
  return { aufgaben, probleme, wege }
}

/** Verteiltes Wissen in Chemie: Rechnung mit Chemie-Funktionen; jede gegebene Zahl steht auf einer Karte */
export function verteiltChemieVorbereiten(
  r: { infokarten?: string[]; rechnung?: string },
  marke: string
): { rechnung: string; probleme: string[]; weg: string } {
  const roh = s(r.rechnung)
  const w = chemieWert(roh)
  if ('fehler' in w) return { rechnung: '', probleme: [`${marke}: ${w.fehler}`], weg: roh }
  const karten = (r.infokarten ?? []).map(s).join(' ')
  const probleme: string[] = []
  // Gegebene Zahlen (außerhalb der Funktionen) müssen auf einer Karte stehen
  const ohneFn = roh.replace(FUNKTION, ' ')
  for (const z of ohneFn.match(/\d+(?:,\d+)?/g) ?? [])
    if (!['0', '1', '2'].includes(z) && !new RegExp(`(^|[^\\d,])${z.replace(',', ',')}([^\\d]|$)`).test(karten))
      probleme.push(`${marke}: Die Zahl ${z} der Rechnung steht auf keiner Karte.`)
  // Stoffe der Funktionen prüft die App NICHT auf den Karten: Sie dürfen umschrieben sein („ein Atom mit 11 Protonen",
  // „das Gas, das Kalkwasser trübt") – genau das herauszufinden ist oft das Rätsel.
  return { rechnung: String(w.wert), probleme, weg: roh }
}

// ---------- Stufen der Chemie-Formen (21.12.2026, abgestimmt) ----------

/** Wörter, mit denen ein Gefahrentext sein Piktogramm schon nennt – ab Stufe 4 verboten (Gefahr über Stoffeigenschaft) */
export const GHS_WOERTER: Record<string, RegExp> = {
  GHS01: /explo/i,
  GHS02: /entzünd|entflamm|brennbar|Flamme/i,
  GHS03: /brandförd|oxidier/i,
  GHS04: /unter Druck|Druckgas|Gasflasche/i,
  GHS05: /ätz/i,
  GHS06: /giftig|tödlich|\bGift/i,
  GHS07: /reiz|gesundheitsschädlich/i,
  GHS08: /krebs|karzinogen|erbgut|fruchtbar|Gesundheitsgefahr/i,
  GHS09: /umwelt|Wasserorganism|Gewässer/i
}

const SCHRITTE: Record<string, number> = { M: 1, n: 2, m: 2, c: 3, mc: 3 }

/** Programmprüfung der Stufe für die Chemie-Formen (Stufe 4 und 5) */
export function chemieStufenProbleme(form: string, r: ChemieRaetselAntwort, stufe: number, nr: number): string[] {
  const p: string[] = []
  if (stufe < 4) return p
  if (form === 'gleichung') {
    const teilchen = (r.gleichungen ?? []).map((g) => {
      const l = reaktionLesen(s(g.reaktion))
      return 'fehler' in l ? [] : [...l.edukte, ...l.produkte]
    })
    const geladen = (st: string): boolean => {
      const x = formelTeilchen(st)
      return !('fehler' in x) && x.ladung !== 0
    }
    if (!teilchen.some((l) => l.some(geladen)))
      p.push(`Rätsel ${nr} (Gleichungen): Stufe ${stufe} verlangt mindestens eine Ionen- oder Protolysegleichung mit Ladungen (z. B. H3O+, OH-, Fe^3+).`)
    if (stufe >= 5 && !teilchen.some((l) => l.some((st) => /^e\^?[-−⁻]$/.test(st.replace(/\s/g, '')))))
      p.push(`Rätsel ${nr} (Gleichungen): Stufe 5 verlangt eine Redox-Teilgleichung mit Elektronen (e-).`)
  }
  if (form === 'molmasse') {
    const schritte = (r.rechnungen ?? []).map((x) => SCHRITTE[s(x.gesucht)] ?? 1)
    if (schritte.some((n) => n < 2))
      p.push(
        `Rätsel ${nr} (Molare Masse): Ab Stufe 4 braucht jede Aufgabe mindestens zwei Rechenschritte – keine reine molare Masse (gesucht n, m, c oder mc).`
      )
    if (stufe >= 5 && schritte.filter((n) => n >= 3).length < 2)
      p.push(`Rätsel ${nr} (Molare Masse): Stufe 5 verlangt mindestens zwei Aufgaben mit drei Schritten (Konzentration: gesucht c oder mc).`)
  }
  if (form === 'element')
    (r.elemente ?? []).forEach((x, i) => {
      const mm = merkmale(s(x.hinweis))
      const allein = mm.filter((m) => ELEMENTE.filter((e) => m.passt(e)).length === 1)
      if (allein.length)
        p.push(
          `Rätsel ${nr} (Steckbriefe), Steckbrief ${i + 1}: „${allein[0].text}" legt das Element schon allein fest – ab Stufe 4 erst zwei Merkmale zusammen.`
        )
      else if (mm.length && ELEMENTE.filter((e) => mm.every((m) => m.passt(e))).length !== 1)
        p.push(`Rätsel ${nr} (Steckbriefe), Steckbrief ${i + 1}: Die prüfbaren Merkmale legen das Element nicht eindeutig fest.`)
      if (stufe >= 5 && mm.length < 3) p.push(`Rätsel ${nr} (Steckbriefe), Steckbrief ${i + 1}: Stufe 5 verlangt mindestens drei prüfbare Merkmale.`)
    })
  if (form === 'ghs')
    for (const g of r.gefahren ?? []) {
      const re = GHS_WOERTER[s(g.ghs)]
      const w = re ? re.exec(s(g.text)) : null
      if (w)
        p.push(
          `Rätsel ${nr} (Gefahrenpiktogramme): „${s(g.text)}" benennt die Gefahr schon („${
            w[0]
          }…") – ab Stufe 4 nur über eine Stoffeigenschaft oder Beobachtung.`
        )
    }
  return p
}

/** KI-Auftrag zu den Stufen der Chemie-Formen */
export function chemieStufenRegeln(stufe: number, formen: string[]): string {
  if (stufe < 4) return ''
  const r: string[] = []
  if (formen.includes('gleichung'))
    r.push(
      `ABWEICHEND von FORM gleichung (Stufe ${stufe}): Mindestens eine Reaktion ist eine Ionen- oder Protolysegleichung MIT Ladungen (Schreibweise ohne Leerzeichen: H3O+, OH-, NH4+, Fe^3+, SO4^2-); die App gleicht Atome UND Ladungen aus.${
        stufe >= 5 ? ' Mindestens eine Reaktion ist eine Redox-Teilgleichung mit Elektronen „e-" (z. B. „MnO4- + H3O+ + e- -> Mn^2+ + H2O").' : ''
      }`
    )
  if (formen.includes('molmasse'))
    r.push(
      `FORM molmasse (Stufe ${stufe}): Jede Aufgabe hat mindestens zwei Rechenschritte (gesucht n, m, c oder mc), keine reine molare Masse${
        stufe >= 5 ? '; mindestens zwei Aufgaben mit Konzentration (c oder mc, drei Schritte)' : ''
      }.`
    )
  if (formen.includes('element'))
    r.push(
      `FORM element (Stufe ${stufe}): Kein Merkmal legt das Element allein fest (keine Ordnungszahl, Protonen- oder Elektronenzahl) – erst zwei Merkmale zusammen (z. B. Periode und Hauptgruppe, Elementfamilie und Schalenzahl).${
        stufe >= 5 ? ' Mindestens drei prüfbare Merkmale je Steckbrief.' : ''
      }`
    )
  if (formen.includes('ghs'))
    r.push(
      `FORM ghs (Stufe ${stufe}): Der text beschreibt die Gefahr NUR über eine Stoffeigenschaft, Messgröße oder Beobachtung (Flammpunkt, Reaktion mit Wasser, Wirkung auf Haut, Anreicherung in Muscheln …), ohne sie zu benennen – kein „entzündlich", „brennbar", „giftig", „ätzend", „explosiv", „reizend", „umweltgefährlich", „unter Druck".`
    )
  return r.join(' ')
}
