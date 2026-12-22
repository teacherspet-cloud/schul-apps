/**
 * Lösungstexte OHNE DOPPLUNG anzeigen (01.12.2026, Entscheidungen der Lehrkraft am Gradnetz-Blatt).
 *
 * Auf dem Lösungsblatt stand dieselbe Lösung bis zu dreimal: in den Lücken, als rote Zeile unter der Teilaufgabe
 * und noch einmal im Block „Lösung: a) … b) …" am Ende der Aufgabe. Abgestimmt:
 *  1. Bei Teilaufgaben steht die Lösung NUR bei der Teilaufgabe. Der Block am Ende entfällt, außer er sagt
 *     Übergreifendes – dann steht nur das dort. Sagt der Block zu einer Teilaufgabe mehr als deren eigene Lösung,
 *     wird seine Fassung bei der Teilaufgabe gezeigt.
 *  2. Steht die Lösung schon im Antwortfeld (Lücken, Tabellenzellen, Beschriftungen, Ankreuzen, Zeichenfläche mit
 *     eingetragener Lösung), bleiben vom Text nur ZUSATZHINWEISE („auch umgekehrt richtig", „Abweichungen von
 *     1–2° sind richtig").
 *
 * Das ist reine Anzeige: Die gespeicherten Texte bleiben vollständig (die KI-Prüfung des Onlinetests braucht sie).
 * Bildschirm, PDF und Word nutzen dieselbe Funktion, damit alle drei gleich aussehen.
 */
import type { Answer, TaskBlock } from './types'

export interface LoesungsAnzeige {
  /** Text für „Lösung:" am Ende der Aufgabe ('' = keiner) */
  aufgabe: string
  /** Text je Teilaufgabe ('' = keiner) */
  teile: string[]
}

/** Antwortformen, in denen die Lösung im Lösungsblatt schon sichtbar eingetragen ist */
export function zeigtLoesungImFeld(a: Answer | undefined): boolean {
  if (!a) return false
  switch (a.kind) {
    case 'gapText':
      return /\[\[.+?\]\]/.test(a.gapText ?? '')
    case 'tableFill':
      return (a.solutionRows ?? []).some((r) => r.some((z) => String(z ?? '').trim()))
    case 'labels':
      return (a.labels ?? []).length > 0
    case 'matching':
    case 'multipleChoice':
    case 'trueFalse':
    case 'ordering':
      return true
    case 'diagram':
      return Boolean(a.diagram?.loesung)
    default:
      return false
  }
}

/**
 * Die im Antwortfeld eingetragene Lösung als Text (Lücken, richtige Optionen, Tabellenzellen …) – für Prüfungen, die den
 * Lösungstext mit etwas vergleichen (Hörtext): Steht dort nur noch ein Zusatzhinweis, zählt die eingetragene Lösung.
 */
export function feldLoesungText(a: Answer | undefined): string {
  if (!a) return ''
  switch (a.kind) {
    case 'gapText':
      return [...(a.gapText ?? '').matchAll(/\[\[(?!struktur:)(.+?)\]\]/g)].map((m) => m[1]).join(' ')
    case 'multipleChoice':
      return (a.correct ?? []).map((i) => a.options?.[i] ?? '').join(' ')
    case 'tableFill':
      return (a.solutionRows ?? []).flat().join(' ')
    case 'labels':
      return (a.labels ?? []).join(' ')
    case 'ordering':
      return (a.items ?? []).join(' ')
    case 'matching':
      return (a.left ?? []).map((l, i) => `${l} ${a.right?.[a.pairs?.[i] ?? -1] ?? ''}`).join(' ')
    default:
      return ''
  }
}

/** Was im Antwortfeld schon zu sehen ist – Wörter und Werte, die ein Lösungstext nur wiederholen würde */
function sichtbareWerte(a: Answer | undefined, out: string[]): void {
  if (!a) return
  for (const m of (a.gapText ?? '').matchAll(/\[\[(?!struktur:)(.+?)\]\]/g)) out.push(...m[1].split(/\s*[/|]\s*/))
  for (const r of a.solutionRows ?? []) out.push(...r)
  // Vorgegebene Zellen (Kairo: „30° N") stehen ebenfalls sichtbar in der Tabelle
  if (a.kind === 'tableFill') for (const r of a.rows ?? []) out.push(...r)
  if (a.kind === 'labels') out.push(...(a.labels ?? []))
  if (a.kind === 'matching') out.push(...(a.left ?? []), ...(a.right ?? []))
  if (a.kind === 'multipleChoice') out.push(...(a.options ?? []))
  if (a.kind === 'ordering') out.push(...(a.items ?? []))
  const l = a.diagram?.loesung
  if (l) {
    out.push(...l.punkte.map((p) => p.text), ...l.achsenWerte.map((w) => w.text), ...l.ereignisse.map((e) => e.text), ...l.linien.map((li) => li.text))
  }
}

/*
 * Ein Zusatzhinweis sagt, was AUSSER der eingetragenen Lösung gilt oder worauf es ankommt. Die Merkmale stammen aus
 * den Lösungen der KI („auch umgekehrt richtig", „auch ‚Südosten' ist richtig", „Je nach Atlas sind Abweichungen …",
 * „Toleranz ±1°", „Wichtig ist jeweils …", „Zusatz (nicht verlangt)").
 */
const HINWEIS =
  /\bauch\b[^.;]*\b(richtig|möglich|akzeptiert|zulässig|korrekt|gültig)|\b(richtig|möglich|zulässig)\b[^.;]*\bauch\b|abweich|toleranz|toleriert|akzeptier|je nach|±|gilt auch|ebenfalls|wichtig ist|entscheidend|nicht verlangt|zusatz|alternativ|sinngemäß|gleichwertig|individuell|typische[rn]? fehler|häufige[rn]? fehler|achtung|beachte/i

/** Füllwörter, die nach dem Herausnehmen der sichtbaren Werte nichts mehr aussagen */
const FUELL = new Set(
  'und oder bzw sowie je die der das den dem des ein eine einer eines einem einen ist sind im in am an auf von vom zum zur bis mit als also jeweils alle'.split(
    ' '
  )
)

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Sätze und mit „;" getrennte Teile, jeweils mit ihrem Satzzeichen */
function klauseln(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=;)\s*|(?<=[.!?])\s+(?=[A-ZÄÖÜ„"(])/)
    .map((k) => k.trim())
    .filter(Boolean)
}

/** Wörter, die übrig bleiben, wenn die sichtbaren Werte, eine Vorsilbe „Kairo:" und Füllwörter herausgenommen sind */
function restWoerter(klausel: string, werte: string[], bekannt: Set<string>): string[] {
  let r = klausel
  for (const w of werte) r = r.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, 'giu'), ' ')
  r = r.replace(/^[^:]{1,40}:/, ' ')
  return r
    .split(/[^\p{L}]+/u)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 2 && !FUELL.has(w) && !bekannt.has(w))
}

/**
 * Nur die Zusatzhinweise eines Lösungstextes, dessen Lösung schon im Feld steht. `gezeichnet`: Die Lösung steht in
 * einer Zeichenfläche – dort zählt nur ein ausdrücklicher Hinweis, denn eine Beschreibung der Eintragung („Kreuz
 * 7 Kästchen rechts von …") wiederholt nur die Zeichnung.
 */
export function nurZusatzhinweise(text: string, werte: string[], gezeichnet = false, bekannt: Set<string> = new Set()): string {
  const sauber = werte.map((w) => String(w ?? '').trim()).filter((w) => w.length > 0)
  // Längere Werte zuerst, damit „52° N" nicht als „52°" + „N" zerfällt
  sauber.sort((a, b) => b.length - a.length)
  const behalten: string[] = []
  let nachHinweis = false
  for (const k of klauseln(text)) {
    const hinweis: boolean = HINWEIS.test(k)
    // Fortsetzung eines Hinweises nach „;" („Typischer Fehler: 52° W rechts …; westliche Länge nimmt nach links zu.") gehört
    // dazu, solange sie mehr als die eingetragenen Werte sagt – „…(auch umgekehrt richtig); kleiner." endet dagegen dort
    const fortsetzung: boolean = nachHinweis && /^[a-zäöüß]/.test(k) && restWoerter(k, sauber, bekannt).length >= 2
    if (hinweis || fortsetzung || (!gezeichnet && restWoerter(k, sauber, bekannt).length >= 3)) behalten.push(k)
    nachHinweis = (hinweis || fortsetzung) && k.endsWith(';')
  }
  if (!behalten.length) return ''
  return behalten
    .join(' ')
    .replace(/;\s*$/, '.')
    .replace(/;(?=\s*$)/, '.')
}

/** „a) … b) … c) …" in Stücke je Buchstabe; null, wenn der Text nicht so gegliedert ist */
export function nachBuchstaben(text: string): { vorweg: string; stuecke: Map<number, string> } | null {
  const marken = [...text.matchAll(/(^|[\s(])([a-z])\)\s/g)]
  // Nur eine Gliederung, die mit a) beginnt und lückenlos weiterzählt – „(N oder S)" o. Ä. zählt nicht
  const folge: RegExpMatchArray[] = []
  for (const m of marken) if (m[2].charCodeAt(0) - 97 === folge.length) folge.push(m)
  if (folge.length < 2) return null
  const stuecke = new Map<number, string>()
  folge.forEach((m, i) => {
    const start = (m.index ?? 0) + m[0].length
    const ende = i + 1 < folge.length ? (folge[i + 1].index ?? text.length) + folge[i + 1][1].length : text.length
    stuecke.set(i, text.slice(start, ende).trim())
  })
  return { vorweg: text.slice(0, (folge[0].index ?? 0) + folge[0][1].length).trim(), stuecke }
}

const woerter = (s: string): string[] =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2 && !FUELL.has(w))

/** Anteil der Inhaltswörter von `a`, die auch in `b` vorkommen */
function anteilIn(a: string, b: string): number {
  const wa = woerter(a)
  if (!wa.length) return 1
  const wb = new Set(woerter(b))
  return wa.filter((w) => wb.has(w)).length / wa.length
}

/** Klauseln des Gesamttextes, die schon in den Teillösungen stehen, fallen weg */
function ohneWiederholung(text: string, teile: string[]): string {
  const alle = teile.join(' ')
  if (!alle.trim()) return text
  return klauseln(text)
    .filter((k) => anteilIn(k, alle) < 0.8)
    .join(' ')
    .trim()
}

export function loesungsAnzeige(block: TaskBlock): LoesungsAnzeige {
  const roh = String(block.solution ?? '').trim()
  const parts = block.parts ?? []
  // Zeichenfläche mit eingetragener Lösung irgendwo in der Aufgabe: Teilaufgaben ohne eigenes Feld (Achsen beschriften,
  // Kreuz eintragen) zeichnen in DIESE Fläche
  const gezeichnet = [block.answer, ...parts.map((p) => p.answer)].some((a) => a?.kind === 'diagram' && a.diagram?.loesung)
  const werte: string[] = []
  sichtbareWerte(block.answer, werte)
  for (const p of parts) sichtbareWerte(p.answer, werte)
  // Wörter, die ohnehin auf dem Blatt stehen (Lückensatz ohne Lücken, Anweisungen, Tabellenkopf): „14 Minuten + 3 Minuten
  // = 17 Minuten" wiederholt nur „Von 50°14′ bis 50°00′ sind es [[14]] Minuten …"
  const bekannt = new Set(
    woerter(
      [
        block.instruction ?? '',
        (block.answer.gapText ?? '').replace(/\[\[.+?\]\]/g, ' '),
        ...(block.answer.headers ?? []),
        ...parts.flatMap((p) => [p.instruction ?? '', (p.answer.gapText ?? '').replace(/\[\[.+?\]\]/g, ' '), ...(p.answer.headers ?? [])])
      ].join(' ')
    )
  )

  if (!parts.length) {
    return { aufgabe: roh && zeigtLoesungImFeld(block.answer) ? nurZusatzhinweise(roh, werte, block.answer.kind === 'diagram', bekannt) : roh, teile: [] }
  }

  const gegliedert = roh ? nachBuchstaben(roh) : null
  const teile = parts.map((p, i) => {
    const eigen = String(p.solution ?? '').trim()
    const ausBlock = gegliedert?.stuecke.get(i) ?? ''
    // Die ausführlichere Fassung gewinnt – aber nur, wenn sie die eigene Lösung enthält (eine von Hand geänderte
    // Teillösung wird nie von der alten Gesamtlösung verdrängt)
    const text = ausBlock && (!eigen || (ausBlock.length > eigen.length && anteilIn(eigen, ausBlock) >= 0.6)) ? ausBlock : eigen
    if (!text) return ''
    const imFeld = zeigtLoesungImFeld(p.answer) || (gezeichnet && (p.answer.kind === 'none' || p.answer.kind === 'diagram'))
    return imFeld ? nurZusatzhinweise(text, werte, gezeichnet && p.answer.kind !== 'gapText' && p.answer.kind !== 'tableFill', bekannt) : text
  })
  // Was vom Gesamttext bleibt: der Teil vor „a)" bzw. ohne Gliederung alles – ohne das, was die Teillösungen schon sagen
  const rest = gegliedert ? gegliedert.vorweg : roh
  const vollTeile = parts.map((p, i) => [p.solution ?? '', gegliedert?.stuecke.get(i) ?? ''].join(' '))
  // Ein bloßer Verweis („Siehe Teilaufgaben.") sagt nichts Übergreifendes
  const aufgabe = ohneWiederholung(rest, vollTeile)
  return { aufgabe: /^(siehe|vgl\.?)\s+(die\s+)?teilaufgaben\.?$/i.test(aufgabe) ? '' : aufgabe, teile }
}
