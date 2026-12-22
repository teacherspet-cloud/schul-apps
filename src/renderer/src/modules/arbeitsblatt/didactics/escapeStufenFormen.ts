/**
 * Stufen je Form (abgestimmt 21.12.2026): Was ab Stufe 4 und 5 bei Domino, Verteiltem Wissen, Englisch-Grammatik,
 * Text-Labyrinth und den Chemie-Formen anders sein muss – als KI-Auftrag und als Programmprüfung nach dem Bauen.
 * Befunde gehen wie alle Programmprobleme in die Nachbesserung und, wenn sie bleiben, rot in den Prüfbericht.
 */
import type { EscapeStufe, SourceMaterial } from '../model/types'
import { s, sichtbareZahlen } from './escapeBasis'
import { chemieStufenProbleme, chemieStufenRegeln, type ChemieRaetselAntwort } from './escapeChemie'
import { textNormal, type EscapeFach, type FachRaetselAntwort } from './escapeFach'

/** Häufige lange Wörter, die Frage und Antwort teilen dürfen */
const FUELLWOERTER = new Set(
  "welch,beträ,gehör,nennt,warum,diese,which,where,there,about,their,these,those,would,could,shoul,what's,wahrs,heißt,bezei,beson,immer,einer,eines,einem,einen,ergib,ergeb,entst,berec,enthä,besit,erhal,besti,ermit,angeg,folge,liegt,könne,müsse,werde,wurde,nachd,danac,zunäc".split(
    ','
  )
)

/** Wortstämme (erste fünf Buchstaben der Wörter ab fünf Buchstaben) */
export function stammWoerter(text: string): Set<string> {
  const w = textNormal(text)
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter((x) => x.length >= 5)
    .map((x) => x.slice(0, 5))
  return new Set(w.filter((x) => !FUELLWOERTER.has(x)))
}

const SIGNAL =
  /\b(yesterday|ago|last (?:week|month|year|night|summer|winter|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|since|already|just|yet|ever|never|so far|recently|lately|tomorrow|next (?:week|month|year|summer|weekend|monday|friday)|right now|at the moment|now|every (?:day|week|morning|evening|year|weekend)|usually|often|always|sometimes|in \d{4}|for (?:two|three|four|five|six|ten|many|a long time|years|ages|\d+))\b/i

const UNREGELMAESSIG_PAST = new Set(
  'went,saw,came,took,made,got,had,said,gave,found,wrote,ate,ran,began,bought,thought,told,left,met,knew,felt,became,drank,swam,sang,rode,drove,flew,forgot,slept,spoke,stood,taught,caught,brought,sat,won,lost,paid,heard,read,sent,spent,built,woke,broke,chose,fell,hid'.split(
    ','
  )
)

/** Zeitform einer englischen Lösungsform (grob, für „gemischte Zeiten"); '' = nicht zuzuordnen */
export function zeitform(form: string): string {
  const f = form.trim().toLowerCase().replace(/’/g, "'")
  if (/^(will|won't|'ll|shall)\b/.test(f)) return 'will-future'
  if (/\bgoing to\b/.test(f)) return 'going to'
  if (/^(had|hadn't)\b/.test(f) && f.includes(' ')) return 'past perfect'
  if (/^(have|has|haven't|hasn't|'ve)\b/.test(f) && f.includes(' ')) return 'present perfect'
  if (/^(was|were|wasn't|weren't)\b.*ing\b/.test(f)) return 'past progressive'
  if (/^(am|is|are|'m|'re|isn't|aren't)\b.*ing\b/.test(f)) return 'present progressive'
  if (/^(did|didn't)\b/.test(f)) return 'simple past'
  if (/^(do|does|don't|doesn't)\b/.test(f)) return 'simple present'
  if (!f.includes(' ')) {
    if (/ed$/.test(f) || UNREGELMAESSIG_PAST.has(f)) return 'simple past'
    if (/[^s]s$/.test(f)) return 'simple present'
  }
  return ''
}

/** Text aller Lehrkraft-Materialien und Buchseiten (für „Ergebnis steht nirgends") */
export function materialText(sources: SourceMaterial[] | undefined): string {
  return (sources ?? [])
    .filter((q) => q.useAsBasis)
    .map((q) => [q.text, ...(q.schulbuch?.abschnitte ?? []).map((a) => `${s(a.titel)} ${s(a.text)}`)].join(' '))
    .join(' ')
}

const zahlenOhneFormeln = (texte: string[]): number[] => sichtbareZahlen(texte.map((t) => t.replace(/\$[^$]*\$/g, ' ').replace(/[A-Za-z)\]]\d+/g, ' ')))
const rechenZahlen = (rechnung: string): number[] =>
  (rechnung.replace(/\b[A-Za-zÄÖÜäöü]+\((?:[^()]|\([^()]*\))*\)/g, ' ').match(/\d+(?:,\d+)?/g) ?? []).map((z) => Number(z.replace(',', '.')))
const rechenSchritte = (rechnung: string): number => (rechnung.replace(/\b[A-Za-zÄÖÜäöü]+\((?:[^()]|\([^()]*\))*\)/g, 'x').match(/[+\-−·*:/×÷]/g) ?? []).length

function alsWortIn(text: string, wert: string): boolean {
  const esc = wert.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}([^\\p{L}\\p{N}]|$)`, 'u').test(text)
}

type Antwort = FachRaetselAntwort & ChemieRaetselAntwort & { infokarten?: string[]; rechnung?: string; frage?: string }

/** Programmprüfung der Stufe für ein gebautes Rätsel (nur Rätsel mit Code) */
export function formStufenProbleme(
  form: string,
  r: Antwort,
  stufe: EscapeStufe,
  fach: EscapeFach | undefined,
  nr: number,
  code: string,
  material = ''
): string[] {
  const p: string[] = []
  if (stufe < 4 || !code) return p
  if (fach === 'chemie') p.push(...chemieStufenProbleme(form, r, stufe, nr))
  if (form === 'zuordnung') {
    const paare = (r.paare ?? []).map((x) => ({ frage: s(x.frage), antwort: s(x.antwort) })).filter((x) => x.frage && x.antwort)
    for (const x of paare) {
      const gemeinsam = [...stammWoerter(x.antwort)].filter((w) => stammWoerter(x.frage).has(w))
      if (gemeinsam.length) {
        p.push(`Rätsel ${nr} (Domino): „${x.frage}" und „${x.antwort}" teilen ein Wort („${gemeinsam[0]}…") – ab Stufe 4 muss die Antwort zu erschließen sein.`)
        break
      }
    }
    if (stufe >= 5) {
      const antworten = new Set(paare.map((x) => textNormal(x.antwort)))
      const fragen = new Set(paare.map((x) => textNormal(x.frage)))
      const ablenker = (r.ablenkerKarten ?? []).filter(
        (k) => s(k.links) && s(k.rechts) && !antworten.has(textNormal(s(k.links))) && !fragen.has(textNormal(s(k.rechts)))
      )
      if (ablenker.length < 2) p.push(`Rätsel ${nr} (Domino): Stufe 5 verlangt mindestens zwei Ablenkerkarten (geliefert: ${ablenker.length}).`)
    }
  }
  if (form === 'verteilt') {
    const karten = (r.infokarten ?? []).map(s).filter(Boolean)
    const rechnung = s(r.rechnung)
    const genutzt = rechenZahlen(rechnung)
    const ueberfluessig = zahlenOhneFormeln(karten).filter(
      (z) => z !== 0 && !genutzt.some((g) => Math.abs(g - z) < 1e-9 || Math.abs(g - (1 + z / 100)) < 1e-9 || Math.abs(g - (1 - z / 100)) < 1e-9)
    )
    if (!ueberfluessig.length) p.push(`Rätsel ${nr} (Verteiltes Wissen): Ab Stufe 4 trägt eine Karte eine Zahlenangabe, die man nicht braucht – es gibt keine.`)
    if (stufe >= 5) {
      if (fach === 'geschichte') {
        const jahre = new Set(zahlenOhneFormeln(karten).filter((z) => Number.isInteger(z) && z >= 100 && z <= 2100))
        if (jahre.size < 2)
          p.push(`Rätsel ${nr} (Verteiltes Wissen): Stufe 5 verlangt mindestens zwei Jahreszahlen auf den Karten, zwischen denen man wählen muss.`)
      } else if (rechenSchritte(rechnung) < 2)
        p.push(`Rätsel ${nr} (Verteiltes Wissen): Stufe 5 verlangt zwei verknüpfte Rechenschritte („${rechnung}" hat weniger).`)
      if (code.length >= 3 && (alsWortIn(karten.join(' '), code) || alsWortIn(material, code)))
        p.push(`Rätsel ${nr} (Verteiltes Wissen): Das Ergebnis ${code} steht schon im Material oder auf den Buchseiten – die Gruppe könnte abkürzen.`)
    }
  }
  if (form === 'grammatik' && fach === 'englisch') {
    const saetze = (r.saetze ?? []).map(s).filter(Boolean)
    const mitSignal = saetze.filter((x) => SIGNAL.test(x.replace(/\[\[[^\]]*\]\]/g, ' ')))
    if (mitSignal.length > 1)
      p.push(`Rätsel ${nr} (Grammatik): Ab Stufe 4 höchstens ein Satz mit Signalwort (${mitSignal.length} haben eins, z. B. „${mitSignal[0]}").`)
    if (stufe >= 5) {
      const formen = saetze.map((x) => /\[\[([^\]]+)\]\]/.exec(x)?.[1] ?? '').map(zeitform)
      const bekannt = formen.filter(Boolean)
      if (bekannt.length >= 3 && new Set(bekannt).size < 3)
        p.push(`Rätsel ${nr} (Grammatik): Stufe 5 verlangt mindestens drei verschiedene Zeitformen (bisher: ${[...new Set(bekannt)].join(', ')}).`)
    }
  }
  if (form === 'textlabyrinth') {
    const text = textNormal(s(r.quelle?.text))
    const sauber = (b: string): string =>
      textNormal(b)
        .replace(/^\.\.\.|\.\.\.$/g, '')
        .trim()
    for (const a of (r.aussagen ?? []).filter((x) => s(x.wahr) === 'falsch')) {
      const b1 = sauber(s(a.beleg))
      const b2 = sauber(s(a.beleg2))
      if (!b2 || !text.includes(b2) || b2 === b1 || b1.includes(b2) || b2.includes(b1)) {
        p.push(`Rätsel ${nr} (Labyrinth): Ab Stufe 4 braucht jede falsche Aussage eine zweite, andere Textstelle (beleg2) – fehlt bei „${s(a.text)}".`)
        break
      }
    }
  }
  return p
}

/** KI-Auftrag zu den Stufen je Form (leer unter Stufe 4) */
export function formStufenRegeln(stufe: EscapeStufe, formen: string[], fach: EscapeFach | undefined): string {
  if (stufe < 4) return ''
  const r: string[] = []
  if (formen.includes('zuordnung'))
    r.push(
      `FORM zuordnung (Stufe ${stufe}): Keine antwort teilt ein Wort oder einen Wortstamm mit ihrer frage – sie ist erst zu erschließen (Rechnung, Schluss, Umschreibung).${
        stufe >= 5
          ? ' Dazu 2–3 ablenkerKarten: links eine plausible, aber FALSCHE Antwort auf eine der Fragen (typischer Fehler: Verwechslung, Vorzeichen, Einheit), rechts eine weitere, VOLLSTÄNDIG lösbare Frage zum Thema (alle Angaben dabei, gleich gebaut wie die echten) – nur ihre Antwort steht auf keiner Karte. Keine Fragen, denen erkennbar Angaben fehlen.'
          : ''
      }`
    )
  if (formen.includes('verteilt'))
    r.push(
      `FORM verteilt (Stufe ${stufe}): ${
        fach === 'geschichte'
          ? 'Die Zahlenangabe, die man NICHT braucht, ist die der widersprüchlichen Karte (siehe FORM verteilt) – keine Uhrzeiten, Temperaturen oder Seitenzahlen; die Gruppe muss nach dem Quellenwert entscheiden, was zählt.'
          : 'Eine Karte trägt zusätzlich eine passende Zahlenangabe, die man NICHT braucht (z. B. Temperatur, Uhrzeit, ein anderes Jahr) – die Gruppe muss entscheiden, was zählt.'
      }${
        stufe >= 5
          ? fach === 'geschichte'
            ? ' Die Karten nennen mindestens zwei Jahreszahlen; welche der Ausgangspunkt ist, ergibt sich erst aus dem Zusammenhang. Das gesuchte Jahr steht weder auf einer Karte noch im Material oder auf den Buchseiten.'
            : ' Die rechnung hat mindestens zwei verknüpfte Rechenschritte (z. B. erst Stoffmenge, dann Masse), und das Ergebnis steht weder auf einer Karte noch im Material oder auf den Buchseiten.'
          : ''
      }`
    )
  if (formen.includes('grammatik') && fach === 'englisch')
    r.push(
      `FORM grammatik (Stufe ${stufe}): ABWEICHEND von der Formregel höchstens EIN Satz mit Signalwort (yesterday, since, already, now, every day …) – die Form folgt aus dem Zusammenhang (Situation, vorheriger Satz, Bedeutung).${
        stufe >= 5 ? ' Mische mindestens drei verschiedene Zeitformen, die die Klasse kennt.' : ''
      }`
    )
  if (formen.includes('textlabyrinth'))
    r.push(
      `FORM textlabyrinth (Stufe ${stufe}): Jede FALSCHE Aussage ist erst durch Verknüpfen ZWEIER Textstellen widerlegbar: beleg = die eine, beleg2 = die andere Stelle, beide wörtlich und verschieden.`
    )
  if (fach === 'chemie') r.push(chemieStufenRegeln(stufe, formen))
  return r.filter(Boolean).join(' ')
}
