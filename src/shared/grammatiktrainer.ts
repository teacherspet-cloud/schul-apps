/**
 * Grammatik-Lern-App (06.10.2026, abgestimmt mit der Lehrkraft) – Grundgerüst wie die Vokabel-Lern-App.
 *
 *  - Die Lehrkraft gibt ein Grammatikthema für eine Lerngruppe, Einzelne oder per QR-Code frei. Beim Freigeben erzeugt
 *    die KI (Zugang der Lehrkraft) EINMAL einen geprüften Pool: kurze Regelkarten und rund 40 Aufgaben je Thema und
 *    Niveau. Die Lernenden lösen keine KI-Anfragen aus.
 *  - Jede Aufgabe ist eine Karte im Kasten (fällig / wackelig / sicher) – dieselben Fächer und Abstände wie bei den
 *    Vokabeln (shared/vokabeltrainer.ts `nachAbfrage`, Übung „frei").
 *  - Nach der Tagesration Spiele: Fehler finden, Satzbau-Puzzle, Formen-Blitz, Regel zuordnen (nur eigener Rekord).
 *
 * Hier die reinen Regeln (ohne Oberfläche) für Server, Oberfläche und Tests.
 */
import { abstand, type Urteil } from './vokabeltrainer'
import { bereinigeVerbKarten, type VerbKarte } from './verbTraining'
import { istVerbSprache, type VerbSprache } from './verben'
import { APOSTROPHE } from './apostroph'
import type { Uebung } from './grammatikBank'
import { zahlBindestricheEgal, zeitLesen } from './uhrzeit'

export type AufgabenArt =
  | 'luecke'
  | 'auswahl'
  | 'umformen'
  | 'fehler'
  | 'satzbau'
  | 'bestimmen'
  | 'mehrfach'
  | 'tabelle'
  | 'uebersetzen'
  | 'zuordnen'
  | 'richtigfalsch'
  // Grammatik-Neubeginn (28.10.2026, abgestimmt nach Recherche): Kontext statt Einzelsatz, Sätze verbinden, Erkennen-Formate
  | 'lueckentext'
  | 'verbinden'
  | 'frage'
  | 'markieren'
  | 'sortieren'

/*
 * Zwei weitere Arten ohne KI (26.10.2026, Entscheidung der Lehrkraft):
 *  - zuordnen: Satzhälften (oder Form ↔ Verwendung) per Antippen verbinden – `paare` (3–6), die rechten Hälften erscheinen
 *    gemischt. Antwort: JSON-Liste, je linker Hälfte die Nummer der gewählten rechten. Alle richtig = richtig, mindestens
 *    die Hälfte = fast.
 *  - richtigfalsch: einen Satz beurteilen; ist er falsch (`korrekt: false`), das falsche Wort antippen (`fehlerWort`) und
 *    die richtige Form tippen (`loesungen`). Antwort: JSON {richtig, wort?, korrektur?}. Falsche Beurteilung = falsch;
 *    Fehler erkannt, aber Wort oder Korrektur daneben = fast.
 */

/*
 * Aufgabenarten für Latein (07.10.2026, abgestimmt mit der Lehrkraft nach Recherche – KC Niedersachsen 2017,
 * Pontes/Campus/prima, Navigium):
 *  - bestimmen: eine Form nach Merkmalen bestimmen (Kasus/Numerus/Genus bzw. Person/Numerus/Tempus/Modus/Genus verbi).
 *    Einzelne Form: ALLE Lesarten verlangt (rosae = Gen. Sg./Dat. Sg./Nom. Pl.), Teilpunkte je richtiger Lesart; steht
 *    die Form in einem Satz, gilt nur die eine passende Lesart.
 *  - mehrfach: Auswahl mit mehreren richtigen Möglichkeiten.
 *  - tabelle: Paradigma bzw. Formentabelle ausfüllen (vorgegebene Zellen stehen schon da).
 *  - uebersetzen: Übersetzung (z. B. mit Kasusfunktion) – stimmt sie nicht wörtlich mit einer Musterlösung überein,
 *    vergleichen die Lernenden selbst mit der Musterlösung (die Lernenden lösen keine KI-Anfragen aus).
 * Längenzeichen (ā ē ī ō ū) zählen bei Antworten nicht – angezeigt werden sie trotzdem.
 */

/** Eine Lesart: je Merkmal ein Wert, in der Reihenfolge von `merkmale` */
export type Lesart = string[]

export interface GrammatikRegel {
  id: string
  titel: string
  /** Kurze Erklärung auf Deutsch (2–4 Sätze) */
  erklaerung: string
  beispiele: string[]
  /** Förderaufgaben (08.10.2026): typische Stolperfallen, aus den Fehlern des Kindes */
  stolperfallen?: string[]
  /** Thema (Katalog-Bezeichnung), zu dem die Regel gehört – bei mehreren Themen je Freigabe ein Training je Thema (08.10.2026) */
  thema?: string
  /** Aufgabenbank (13.10.2026): Schlüssel des Teilbereichs bzw. der gemischten Aufgaben (shared/grammatikBank.ts) */
  kennung?: string
}

export interface GrammatikAufgabe {
  id: string
  art: AufgabenArt
  regelId: string
  /** Kurze Arbeitsanweisung (deutsch) */
  anweisung: string
  /** luecke: Satz mit „___"; umformen: Ausgangssatz; fehler: Satz mit genau einem Fehler; auswahl: Satz mit „___" */
  satz: string
  /** luecke/umformen: Vorgabe, z. B. Grundform „(to go)" oder „Verneine den Satz." */
  vorgabe?: string
  /** Alle richtigen Antworten (luecke/umformen: Wort bzw. ganzer Satz; fehler: die Korrektur; satzbau: der ganze Satz) */
  loesungen: string[]
  /** auswahl: 3–4 Möglichkeiten (die richtige dabei) */
  optionen?: string[]
  /** fehler: das falsche Wort, wie es im Satz steht */
  fehlerWort?: string
  /** satzbau: die Satzteile in RICHTIGER Reihenfolge */
  teile?: string[]
  /** Warum (kurz, deutsch) – nach der Antwort gezeigt */
  erklaerung?: string
  /** Förderaufgaben (08.10.2026): Stufe 1 erkennen, 2 gelenkt bilden, 3 selbst bilden */
  stufe?: 1 | 2 | 3
  /** Aufgabenbank (13.10.2026): Übungsart – Erkennen, Bilden, Anwenden (Kern) oder Unterscheiden, Fehler finden (Zusatz) */
  uebung?: Uebung
  /** Aufgabenbank (13.10.2026): Stufe – g grundlegend, m mittel (ohne Angabe), a anspruchsvoll */
  niveau?: 'g' | 'm' | 'a'
  /** Hilfe vor der Antwort (Tipp-Knopf) */
  tipp?: string
  /** bestimmen: die Form (steht sie im `satz`, gilt nur die Lesart im Satz) */
  form?: string
  /** bestimmen: Merkmale in Reihenfolge, z. B. ["Kasus", "Numerus", "Genus"] */
  merkmale?: string[]
  /** bestimmen: wählbare Werte je Merkmal (gleiche Reihenfolge wie `merkmale`) */
  werte?: string[][]
  /** bestimmen: alle richtigen Lesarten */
  lesarten?: Lesart[]
  /** tabelle: Spaltenköpfe (ohne die erste Spalte mit den Zeilennamen), z. B. ["Singular", "Plural"] */
  spalten?: string[]
  /** tabelle: Zeilen mit Namen (z. B. „Nom."), Lösungen je Spalte und vorgegebenen Zellen */
  zeilen?: { name: string; loesungen: string[]; vorgabe?: boolean[] }[]
  /** zuordnen (26.10.2026): die Paare in richtiger Zuordnung, 3–6 */
  paare?: { links: string; rechts: string }[]
  /** richtigfalsch (26.10.2026): der Satz ist richtig (true) oder enthält den Fehler `fehlerWort` (false) */
  korrekt?: boolean
  /**
   * Aufgabenbank (28.10.2026, shared/grammatikAufgabenRegeln.ts): Grund, warum die Aufgabe für die Lernenden
   * zurückgestellt ist (Mangel nach den Regeln oder Befund der Prüfung) – bis sie überarbeitet ist
   */
  pruefen?: string
  /**
   * Neue Formate (28.10.2026, Grammatik-Neubeginn – shared/grammatikAufgabenRegeln.ts):
   *  - kontext: 1–3 Sätze Vorlauf vor der eigentlichen Aufgabe (Situation, Zeit) – legt die Form fest
   *  - anfang: vorgegebener Satzanfang beim Tippen ganzer Sätze (umformen, verbinden, frage)
   *  - kommaPruefen: Kommas zählen (nur, wenn die geübte Grammatik eine Kommaregel ist) – sonst tolerant
   *  - lueckentext: `satz` ist ein kurzer Text (auch Dialog mit Zeilen) mit mehreren „___“, je Lücke `luecken[i]`
   *  - wortkasten: Wörter zum Einsetzen (jedes passt genau einmal)
   *  - markieren: in `satz` die Wörter mit den Nummern `ziele` (woerterVon) antippen
   *  - sortieren: `elemente` in `gruppen` ziehen
   */
  kontext?: string
  anfang?: string
  kommaPruefen?: boolean
  luecken?: { vorgabe?: string; loesungen: string[]; optionen?: string[] }[]
  wortkasten?: string[]
  ziele?: number[]
  gruppen?: string[]
  elemente?: { text: string; gruppe: number }[]
  /** Uhrzeit (08.12.2026, shared/uhrzeit.ts): gezeichnete Uhr über der Aufgabe, „3:15" */
  uhr?: string
}

export interface GrammatikPaket {
  thema: string
  regeln: GrammatikRegel[]
  aufgaben: GrammatikAufgabe[]
  /**
   * Förderreserve (13.10.2026, Entscheidung der Lehrkraft): grundlegende Aufgaben aus der Aufgabenbank für Kurse, die sonst
   * nur mittel/anspruchsvoll üben (Gymnasium). Sie zählen nirgends mit (nicht für „sicher", nicht in Spielen) und kommen
   * nur dran, wenn ein Kind in derselben Regel und Übungsart Schwierigkeiten hat (shared/grammatikVorrang.ts).
   */
  reserve?: GrammatikAufgabe[]
  /** Unregelmäßige Verben (07.10.2026): die Karten für die Verbspiele und die Sprache der Liste */
  verben?: VerbKarte[]
  verbSprache?: VerbSprache
}

export const ARTEN: AufgabenArt[] = [
  'luecke',
  'auswahl',
  'umformen',
  'fehler',
  'satzbau',
  'bestimmen',
  'mehrfach',
  'tabelle',
  'uebersetzen',
  'zuordnen',
  'richtigfalsch',
  'lueckentext',
  'verbinden',
  'frage',
  'markieren',
  'sortieren'
]
export const ART_NAME: Record<AufgabenArt, string> = {
  luecke: 'Lücke',
  auswahl: 'Auswahl',
  umformen: 'Umformen',
  fehler: 'Fehler finden',
  satzbau: 'Satzbau',
  bestimmen: 'Bestimmen',
  mehrfach: 'Mehrfachauswahl',
  tabelle: 'Tabelle',
  uebersetzen: 'Übersetzen',
  zuordnen: 'Zuordnen',
  richtigfalsch: 'Richtig oder falsch',
  lueckentext: 'Lückentext',
  verbinden: 'Sätze verbinden',
  frage: 'Frage bilden',
  markieren: 'Markieren',
  sortieren: 'Sortieren'
}

/** Arten, bei denen ganze Sätze getippt werden – dort gilt die Komma-Toleranz (28.10.2026, Entscheidung der Lehrkraft) */
export const SATZ_ARTEN: readonly AufgabenArt[] = ['umformen', 'verbinden', 'frage']

const text = (x: unknown, n = 400): string =>
  String(x ?? '')
    .trim()
    .slice(0, n)
/** Längen für sichtbare Teile – darüber wäre der Text abgeschnitten */
const LAENGE = { satz: 400, option: 160, teil: 80, paar: 200, element: 200, gruppe: 80 }
const laenger = (x: unknown, n: number): boolean => Array.isArray(x) && x.some((v) => String(v ?? '').trim().length > n)
function zuLang(y: Record<string, unknown>): boolean {
  const feld = (k: string): unknown[] => (Array.isArray(y[k]) ? (y[k] as unknown[]) : [])
  return (
    (y.art !== 'lueckentext' && String(y.satz ?? '').trim().length > LAENGE.satz) ||
    laenger(y.optionen, LAENGE.option) ||
    laenger(y.teile, LAENGE.teil) ||
    laenger(y.gruppen, LAENGE.gruppe) ||
    laenger(feld('elemente').map((e) => (e as { text?: unknown } | null)?.text), LAENGE.element) ||
    laenger(feld('paare').flatMap((p) => [(p as { links?: unknown } | null)?.links, (p as { rechts?: unknown } | null)?.rechts]), LAENGE.paar)
  )
}
const liste = (x: unknown, n = 12, m = 200): string[] =>
  Array.isArray(x)
    ? x
        .map((y) => text(y, m))
        .filter(Boolean)
        .slice(0, n)
    : []

/**
 * Paket der KI (oder vom Server gespeichert) bereinigen und unbrauchbare Aufgaben aussortieren: ohne Lösung, Lücke ohne
 * „___", Auswahl ohne die Lösung unter den Möglichkeiten, Fehler-Aufgabe, deren Fehlerwort nicht im Satz steht,
 * Satzbau mit weniger als drei Teilen. Höchstens 120 Aufgaben (seit 08.10.2026: „+ Aufgaben" hängt an), 12 Regeln.
 */
/** Höchstzahl der Aufgaben eines Pakets */
export const GRAMMATIK_HOECHSTENS = 120
/**
 * Pakete aus der Aufgabenbank (13.10.2026): je Teilbereich eine Regelkarte und rund 8 Aufgaben je Übungsart – eine
 * Form mit vielen Teilformen hat deutlich mehr als ein KI-Pool.
 */
export const BANK_GRENZEN = { aufgaben: 1200, regeln: 40 } as const
const UEBUNG_WERTE = ['erkennen', 'bilden', 'anwenden', 'unterscheiden', 'fehler']

export function paketBereinigt(
  roh: unknown,
  thema = '',
  grenzen: { aufgaben: number; regeln: number } = { aufgaben: GRAMMATIK_HOECHSTENS, regeln: 12 }
): GrammatikPaket {
  const r = (roh ?? {}) as Record<string, unknown>
  const regeln: GrammatikRegel[] = (Array.isArray(r.regeln) ? r.regeln : [])
    .slice(0, grenzen.regeln)
    .map((x, i) => {
      const y = (x ?? {}) as Record<string, unknown>
      return {
        id: /^[a-z0-9-]{1,30}$/i.test(String(y.id ?? '')) ? String(y.id) : `r${i + 1}`,
        titel: text(y.titel, 120),
        erklaerung: text(y.erklaerung, 900),
        beispiele: liste(y.beispiele, 6, 240),
        ...(liste(y.stolperfallen, 5, 240).length ? { stolperfallen: liste(y.stolperfallen, 5, 240) } : {}),
        ...(text(y.thema, 160) ? { thema: text(y.thema, 160) } : {}),
        ...(text(y.kennung, 400) ? { kennung: text(y.kennung, 400) } : {})
      }
    })
    .filter((x) => x.titel && x.erklaerung)
  const regelIds = new Set(regeln.map((x) => x.id))
  const gesehen = new Set<string>()
  const aufgaben: GrammatikAufgabe[] = []
  /*
   * Kennungen bleiben erhalten (08.10.2026: Aufgaben bearbeiten und löschen) – sonst rutschten nach einer gelöschten
   * Aufgabe alle späteren Kennungen nach und der Lernstand der Kinder hinge an falschen Aufgaben. Fehlt eine Kennung
   * oder ist sie doppelt, gibt es die nächste freie „a<n>".
   */
  const vergeben = new Set<string>()
  const kennung = (roh: unknown, i: number): string => {
    const k = String(roh ?? '')
    if (/^[a-z][a-z0-9-]{0,29}$/i.test(k) && !vergeben.has(k)) return k
    let n = i + 1
    while (vergeben.has(`a${n}`)) n++
    return `a${n}`
  }
  for (const [i, x] of (Array.isArray(r.aufgaben) ? r.aufgaben : []).slice(0, Math.max(160, grenzen.aufgaben + 40)).entries()) {
    const y = (x ?? {}) as Record<string, unknown>
    const art = String(y.art ?? '') as AufgabenArt
    if (!ARTEN.includes(art)) continue
    // Nie stumm kürzen (29.10.2026, Prüfung: Sortier-Elemente endeten in „… noch nic") – was Lernende sehen und zu lang ist,
    // lässt die Aufgabe wegfallen
    if (zuLang(y)) continue
    const a: GrammatikAufgabe = {
      id: kennung(y.id, i),
      art,
      regelId: regelIds.has(String(y.regelId)) ? String(y.regelId) : regeln[0]?.id ?? '',
      anweisung: text(y.anweisung, 200),
      satz: text(y.satz, 400),
      ...(text(y.vorgabe, 200) ? { vorgabe: text(y.vorgabe, 200) } : {}),
      loesungen: liste(y.loesungen, 6, 400),
      ...(art === 'auswahl' ? { optionen: liste(y.optionen, 5, LAENGE.option) } : {}),
      ...(art === 'fehler' && text(y.fehlerWort, 80) ? { fehlerWort: text(y.fehlerWort, 80) } : {}),
      ...(art === 'satzbau' ? { teile: liste(y.teile, 16, 80) } : {}),
      ...(text(y.erklaerung, 400) ? { erklaerung: text(y.erklaerung, 400) } : {}),
      ...(y.stufe === 1 || y.stufe === 2 || y.stufe === 3 ? { stufe: y.stufe } : {}),
      ...(text(y.tipp, 300) ? { tipp: text(y.tipp, 300) } : {}),
      ...(UEBUNG_WERTE.includes(String(y.uebung)) ? { uebung: y.uebung as Uebung } : {}),
      ...(y.niveau === 'g' || y.niveau === 'm' || y.niveau === 'a' ? { niveau: y.niveau } : {}),
      ...(text(y.pruefen, 300) ? { pruefen: text(y.pruefen, 300) } : {}),
      ...(text(y.kontext, 600) ? { kontext: text(y.kontext, 600) } : {}),
      ...(satzanfang(text(y.anfang, 160)) ? { anfang: satzanfang(text(y.anfang, 160)) } : {}),
      ...(y.kommaPruefen === true ? { kommaPruefen: true } : {}),
      ...(zeitLesen(text(y.uhr, 8)) ? { uhr: text(y.uhr, 8) } : {})
    }
    if (art === 'satzbau' && !a.loesungen.length && a.teile?.length) a.loesungen = [a.teile.join(' ')]
    if (art === 'bestimmen') {
      a.form = text(y.form, 80)
      a.merkmale = liste(y.merkmale, 6, 40)
      /*
       * Praxislauf mit echter KI (07.10.2026): Die KI schreibt Werte mal ausgeschrieben, mal abgekürzt und lässt die
       * Auswahl gelegentlich weg – vorher fiel dadurch JEDE Bestimmungsaufgabe heraus. Jetzt: fehlende Auswahl aus den
       * üblichen Werten des Merkmals, Lesarten auf die Schreibweise der Auswahl gebracht, fehlende Werte ergänzt.
       */
      const roheWerte = (Array.isArray(y.werte) ? y.werte : []).map((w) => liste(w, 12, 40))
      a.werte = a.merkmale.map((m, j) => (roheWerte[j]?.length ? roheWerte[j] : [...(STANDARDWERTE[merkmalSchluessel(m)] ?? [])]))
      const lesarten = (Array.isArray(y.lesarten) ? y.lesarten : [])
        .map((l) => liste(l, 6, 40))
        .filter((l) => l.length === a.merkmale!.length)
        .map((l) =>
          l.map((w, j) => {
            const da = a.werte![j].find((x) => wertGleich(x, w))
            if (da) return da
            a.werte![j] = [...a.werte![j], w]
            return w
          })
        )
      a.lesarten = lesarten.filter((l, i) => lesarten.findIndex((m) => lesartGleich(l, m)) === i).slice(0, 8)
      if (!a.form || a.merkmale.length < 1 || a.werte.length !== a.merkmale.length || !a.lesarten.length) continue
      a.loesungen = a.lesarten.map((l) => l.join(' '))
    }
    if (art === 'mehrfach') {
      a.optionen = liste(y.optionen, 8, LAENGE.option)
      a.loesungen = a.loesungen.filter((l) => a.optionen!.some((o) => gleich(o, l)))
      if (a.optionen.length < 3 || !a.loesungen.length) continue
    }
    if (art === 'tabelle') {
      a.spalten = liste(y.spalten, 6, 40)
      a.zeilen = (Array.isArray(y.zeilen) ? y.zeilen : []).slice(0, 12).map((z) => {
        const q = (z ?? {}) as Record<string, unknown>
        // Länge an die Spalten angleichen (die KI liefert gelegentlich eine Zelle zu viel oder zu wenig)
        const roh = (Array.isArray(q.loesungen) ? q.loesungen : []).slice(0, a.spalten!.length).map((x) => text(x, 80))
        const loes = [...roh, ...Array<string>(Math.max(0, a.spalten!.length - roh.length)).fill('')]
        const vorgabe = Array.isArray(q.vorgabe) ? q.vorgabe.slice(0, a.spalten!.length).map(Boolean) : []
        return { name: text(q.name, 40), loesungen: loes, ...(vorgabe.some(Boolean) ? { vorgabe } : {}) }
      })
      const offen = a.zeilen.flatMap((z) => z.loesungen.filter((l, j) => l && !z.vorgabe?.[j]))
      // Verbkarten (07.10.2026) haben eine Zeile mit mindestens einer offenen Form
      const minZeilen = a.regelId === 'verben' ? 1 : 2
      if (!a.spalten.length || a.zeilen.length < minZeilen || a.zeilen.some((z) => z.loesungen.length !== a.spalten!.length) || offen.length < minZeilen)
        continue
      a.loesungen = [offen.join(' | ')]
    }
    if (art === 'zuordnen') {
      // Paare (26.10.2026): links und rechts gefüllt, keine doppelte rechte Hälfte (sonst wäre die Zuordnung mehrdeutig)
      const roh = (Array.isArray(y.paare) ? y.paare : []).map((p) => {
        const q = (p ?? {}) as Record<string, unknown>
        return { links: text(q.links, LAENGE.paar), rechts: text(q.rechts, LAENGE.paar) }
      })
      const rechts = new Set<string>()
      a.paare = roh.filter((p) => p.links && p.rechts && !rechts.has(normiert(p.rechts)) && rechts.add(normiert(p.rechts))).slice(0, 6)
      if (a.paare.length < 3) continue
      a.loesungen = [a.paare.map((p) => `${p.links} ${p.rechts}`).join(' | ')]
    }
    if (art === 'richtigfalsch') {
      a.korrekt = y.korrekt === true || y.korrekt === 'true'
      if (!a.satz) continue
      if (a.korrekt) {
        delete a.fehlerWort
        a.loesungen = [a.satz]
      } else {
        a.fehlerWort = text(y.fehlerWort, 80)
        if (!a.fehlerWort || !woerterVon(a.satz).some((w) => gleich(w, a.fehlerWort!)) || !a.loesungen.length) continue
      }
    }
    // Neue Formate (28.10.2026)
    if (art === 'lueckentext') {
      a.satz = text(y.satz, 1600)
      a.luecken = (Array.isArray(y.luecken) ? y.luecken : []).slice(0, 10).map((l) => {
        const q = (l ?? {}) as Record<string, unknown>
        return {
          ...(text(q.vorgabe, 80) ? { vorgabe: text(q.vorgabe, 80) } : {}),
          loesungen: liste(q.loesungen, 6, 120),
          ...(liste(q.optionen, 5, 80).length >= 2 ? { optionen: liste(q.optionen, 5, 80) } : {})
        }
      })
      const wk = liste(y.wortkasten, 12, 60)
      if (wk.length) a.wortkasten = wk
      const n = (a.satz.match(/___/g) ?? []).length
      if (n < 2 || n !== a.luecken.length || a.luecken.some((l) => !l.loesungen.length)) continue
      a.loesungen = [a.luecken.map((l) => l.loesungen[0]).join(' | ')]
    }
    if (art === 'verbinden' || art === 'frage') a.satz = text(y.satz, 600)
    if (art === 'markieren') {
      const n = woerterVon(a.satz).length
      a.ziele = [...new Set((Array.isArray(y.ziele) ? y.ziele : []).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < n))].slice(0, 12)
      // Die KI nennt die Wörter selbst („zielWoerter“) – sicherer als Nummern; jedes Vorkommen im Text zählt
      const zw = liste(y.zielWoerter, 12, 60).map(normiert)
      if (!a.ziele.length && zw.length) a.ziele = woerterVon(a.satz).flatMap((w, i) => (zw.includes(normiert(w)) ? [i] : [])).slice(0, 12)
      if (!a.ziele.length) continue
      a.loesungen = [a.ziele.map((i) => woerterVon(a.satz)[i]).join(' | ')]
    }
    if (art === 'sortieren') {
      a.gruppen = liste(y.gruppen, 4, LAENGE.gruppe)
      a.elemente = (Array.isArray(y.elemente) ? y.elemente : [])
        .map((e) => {
          const q = (e ?? {}) as Record<string, unknown>
          return { text: text(q.text, LAENGE.element), gruppe: Number(q.gruppe) }
        })
        .filter((e) => e.text && Number.isInteger(e.gruppe) && e.gruppe >= 0 && e.gruppe < (a.gruppen?.length ?? 0))
        .slice(0, 10)
      if (a.gruppen.length < 2 || a.elemente.length < 4) continue
      a.loesungen = [a.gruppen.map((g, i) => `${g}: ${a.elemente!.filter((e) => e.gruppe === i).map((e) => e.text).join(', ')}`).join(' | ')]
    }
    if (art === 'uebersetzen' && !a.satz) continue
    if (!a.satz && art !== 'satzbau' && art !== 'bestimmen' && art !== 'tabelle' && art !== 'mehrfach' && art !== 'zuordnen' && art !== 'sortieren') continue
    if (!a.loesungen.length) continue
    if ((art === 'luecke' || art === 'auswahl') && !a.satz.includes('___')) continue
    if (art === 'auswahl' && (!a.optionen || a.optionen.length < 2 || !a.optionen.some((o) => gleich(o, a.loesungen[0])))) continue
    if (art === 'fehler' && (!a.fehlerWort || !woerterVon(a.satz).some((w) => gleich(w, a.fehlerWort!)))) continue
    if (art === 'satzbau' && (a.teile?.length ?? 0) < 3) continue
    const schluessel = `${art}|${a.satz}|${a.form ?? ''}|${a.loesungen[0]}`.toLowerCase()
    if (gesehen.has(schluessel)) continue
    gesehen.add(schluessel)
    vergeben.add(a.id)
    aufgaben.push(a)
    if (aufgaben.length >= grenzen.aufgaben) break
  }
  // Verben (07.10.2026): Karten bereinigt übernehmen
  const verbSprache = istVerbSprache(String(r.verbSprache ?? '')) ? (String(r.verbSprache) as VerbSprache) : undefined
  const verben: VerbKarte[] = bereinigeVerbKarten(r.verben)
  return {
    thema: text(r.thema, 160) || thema,
    regeln,
    aufgaben,
    ...(verben.length && verbSprache ? { verben, verbSprache } : {})
  }
}

/** Längenzeichen (Makron, Breve) weg: „rosā" = „rosa" – zählen bei Antworten nicht (Latein, 07.10.2026) */
export const ohneLaengen = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0304\u0306]/g, '')
    .normalize('NFC')

/** Für den Vergleich: Kleinschreibung, typografische Zeichen vereinheitlicht, Satzzeichen am Ende und Längenzeichen egal */
export function normiert(s: string): string {
  return (
    ohneLaengen(s)
      .normalize('NFC')
      // Alle Apostroph-Zeichen (’ ‘ ʼ ´ ` …) zählen gleich (08.10.2026)
      .replace(APOSTROPHE, "'")
      .replace(/[“”„]/g, '"')
      // Unsichtbare Zeichen (iPad-Tastatur, Einfügen) und Satzzeichen-Folgen am Ende („…“, „...“, „?!“) – 26.11.2026
      .replace(/[​-‍⁠﻿]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/[\s.,!?;:…]+$/g, '')
      .trim()
      .toLowerCase()
  )
}
const gleich = (a: string, b: string): boolean => normiert(a) === normiert(b)
/** Merkmalswerte vergleichen: „Gen." = „Genitiv" = „gen" (Abkürzung oder ausgeschrieben, Punkt egal) */
const KURZ: Record<string, string> = {
  sg: 'singular',
  pl: 'plural',
  m: 'maskulinum',
  f: 'femininum',
  n: 'neutrum',
  akt: 'aktiv',
  pass: 'passiv',
  präs: 'präsens',
  impf: 'imperfekt',
  perf: 'perfekt',
  plusqpf: 'plusquamperfekt',
  fut: 'futur',
  ind: 'indikativ',
  konj: 'konjunktiv',
  imp: 'imperativ',
  nom: 'nominativ',
  gen: 'genitiv',
  dat: 'dativ',
  akk: 'akkusativ',
  abl: 'ablativ',
  vok: 'vokativ'
}
/** Wert ausgeschrieben: „Fut. I" → „futur i", „Sg." → „singular" */
const ausgeschrieben = (s: string): string =>
  normiert(s)
    .replace(/\./g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => KURZ[t] ?? t)
    .join(' ')
const wertGleich = (a: string, b: string): boolean => ausgeschrieben(a) === ausgeschrieben(b)
/** Übliche Werte je Merkmal (Abkürzungen wie in den Schulbüchern) – wenn die KI keine Auswahl mitliefert */
const STANDARDWERTE: Record<string, string[]> = {
  kasus: ['Nom.', 'Gen.', 'Dat.', 'Akk.', 'Abl.', 'Vok.'],
  numerus: ['Sg.', 'Pl.'],
  genus: ['m.', 'f.', 'n.'],
  person: ['1.', '2.', '3.'],
  tempus: ['Präs.', 'Impf.', 'Fut. I', 'Perf.', 'Plusqpf.', 'Fut. II'],
  modus: ['Ind.', 'Konj.', 'Imp.'],
  'genus verbi': ['Akt.', 'Pass.']
}
const merkmalSchluessel = (m: string): string => normiert(m).replace(/\./g, '').trim()

const lesartGleich = (a: Lesart, b: Lesart): boolean => a.length === b.length && a.every((w, i) => wertGleich(w, b[i]))

/** Antwort einer Bestimmungs-, Mehrfach- oder Tabellenaufgabe aus dem Text (JSON) lesen */
function jsonListe(s: string): unknown[] {
  try {
    const x = JSON.parse(s)
    return Array.isArray(x) ? x : []
  } catch {
    return []
  }
}
/** Antwort als Objekt (richtigfalsch, 26.10.2026) – sonst leer */
function jsonObjekt(s: string): Record<string, unknown> {
  try {
    const x = JSON.parse(s)
    return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/**
 * Bestimmung bewerten (Teilpunkte): Anteil der richtigen Lesarten, falsche ziehen ab.
 * 1 = alle Lesarten und keine falsche; 0 = keine richtige.
 */
export function bestimmungsAnteil(a: GrammatikAufgabe, angegeben: Lesart[]): { anteil: number; richtig: number; falsch: number; gesamt: number } {
  const soll = a.lesarten ?? []
  const eindeutig = angegeben.filter((l, i) => angegeben.findIndex((m) => lesartGleich(l, m)) === i)
  const richtig = soll.filter((s) => eindeutig.some((l) => lesartGleich(l, s))).length
  const falsch = eindeutig.filter((l) => !soll.some((s) => lesartGleich(l, s))).length
  const anteil = soll.length ? Math.max(0, (richtig - falsch) / soll.length) : 0
  return { anteil, richtig, falsch, gesamt: soll.length }
}

/** Tabelle bewerten: Anteil der richtig gefüllten offenen Zellen (Längenzeichen egal, Varianten mit „/") */
export function tabellenAnteil(a: GrammatikAufgabe, zellen: string[][]): number {
  let n = 0
  let ok = 0
  for (const [i, z] of (a.zeilen ?? []).entries())
    for (const [j, l] of z.loesungen.entries()) {
      if (!l || z.vorgabe?.[j]) continue
      n++
      const ant = String(zellen[i]?.[j] ?? '')
      // Eine Variante („was") oder die ganze Zelle („was/were", auch mit Leerzeichen) zählt
      if (gleich(l.replace(/\s*\/\s*/g, '/'), ant.replace(/\s*\/\s*/g, '/')) || l.split('/').some((v) => gleich(v, ant))) ok++
    }
  return n ? ok / n : 0
}

/** Wörter eines Satzes (Satzzeichen ab) – für „Fehler finden" */
/**
 * Satzanfang ohne Auslassungspunkte (28.10.2026, Selbsttest der Bank: „While Maya was decorating the room, ..." – die
 * Punkte stehen nicht in der Lösung, keine Eingabe passte). Die App zeigt selbst „…" dahinter.
 */
export const satzanfang = (s: string | undefined): string => String(s ?? '').replace(/\s*(?:\.{2,}|…)\s*$/, '').trim()

export function woerterVon(satz: string): string[] {
  return satz
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
    .filter(Boolean)
}

/** Wortfolge ohne Satzzeichen, klein – für Stellungsfehler */
const wortfolge = (satz: string): string => woerterVon(normiert(satz)).join(' ')

/**
 * Stellungsfehler (22.12.2026, Entscheidung der Lehrkraft: Green Line „Fehler finden" bei der Adverbstellung): Richtig oder
 * falsch, bei dem der falsche Satz dieselben Wörter in falscher Reihenfolge hat. Die Lösung ist der ganze richtige Satz; die
 * Lernenden tippen das verrutschte Wort (`fehlerWort`) und dann die Stelle an, wohin es gehört – kein Tippen.
 */
export function stellungsfehler(a: Pick<GrammatikAufgabe, 'art' | 'korrekt' | 'satz' | 'loesungen' | 'fehlerWort'>): boolean {
  if (a.art !== 'richtigfalsch' || a.korrekt || !a.fehlerWort || !a.loesungen.length) return false
  const soll = [...woerterVon(normiert(a.satz))].sort().join(' ')
  return a.loesungen.every((l) => [...woerterVon(normiert(l))].sort().join(' ') === soll && wortfolge(l) !== wortfolge(a.satz))
}

/** Satz mit dem Wort an Position `wort` an die Lücke `luecke` versetzt (0 = vor dem ersten der übrigen Wörter) */
export function wortVersetzt(satz: string, wort: number, luecke: number): string {
  const w = woerterVon(satz)
  const [weg] = w.splice(wort, 1)
  w.splice(luecke, 0, weg)
  return w.join(' ')
}

/**
 * Antwort prüfen. Ganz oder gar nicht; „fast" nur bei einem einzelnen Tippfehler in langen Antworten (Umformen),
 * nicht bei kurzen Formen – „goes"/„gos" ist ein Grammatikfehler, kein Tippfehler.
 * `antwort` je Art: luecke/umformen/fehler = Text (bei fehler die Korrektur), auswahl = gewählte Möglichkeit,
 * satzbau = Teile in gelegter Reihenfolge, mit Leerzeichen verbunden.
 */
/**
 * Hinweis bei richtiger Antwort ohne Satzzeichen am Ende (29.10.2026, Wunsch der Lehrkraft: „Weise die Schüler darauf hin,
 * aber halte die Antwort richtig") – nur bei ganzen Sätzen
 */
export function satzzeichenHinweis(a: Pick<GrammatikAufgabe, 'art' | 'loesungen'>, antwort: string): string {
  if (!(SATZ_ARTEN as readonly string[]).includes(a.art) && a.art !== 'satzbau') return ''
  const ende = (a.loesungen[0] ?? '').trim().slice(-1)
  if (!/[.?!]/.test(ende) || /[.?!]\s*$/.test(antwort)) return ''
  return ende === '?' ? 'Vergiss das Fragezeichen am Ende nicht.' : ende === '!' ? 'Vergiss das Ausrufezeichen am Ende nicht.' : 'Vergiss den Punkt am Ende nicht.'
}


/**
 * Englische Kurzformen ausgeschrieben (29.10.2026) – für den Vergleich: „isn't" = „is not", „don't" = „do not", „can't" =
 * „cannot", „I'm" = „I am", „'s not" = „is not". „'s" nur nach Pronomen bzw. Fragewort und nicht vor einem Partizip
 * („she's been" = has), damit kein Besitz-s und kein „has" als „is" gilt. Erwartet einen normierten Text.
 */
export function ohneKurzformen(s: string): string {
  return s
    .replace(/\bcan't\b|\bcan not\b/g, 'cannot')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/\bshan't\b/g, 'shall not')
    .replace(/(\w)n't\b/g, '$1 not')
    .replace(/'m\b/g, ' am')
    .replace(/'re\b/g, ' are')
    .replace(/'ve\b/g, ' have')
    .replace(/'ll\b/g, ' will')
    .replace(/(^|\s)'s not\b/g, '$1is not')
    .replace(/\b(it|he|she|that|there|what|where|who|here|how)'s\b(?!\s+(?:been|got|gone|had|done|\w+ed)\b)/g, '$1 is')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Gilt die Kurz- gleich der Langform? Nicht, wenn die Aufgabe genau das übt (Anweisung bzw. Vorgabe nennt Kurz-/Langform, oder der Ausgangssatz unterscheidet sich nur darin) */
export function kurzformTolerant(a: Pick<GrammatikAufgabe, 'art' | 'anweisung' | 'vorgabe' | 'satz' | 'loesungen'>): boolean {
  if (/kurz-? ?form|lang-? ?form|short form|long form|contract/i.test(`${a.anweisung ?? ''} ${a.vorgabe ?? ''}`)) return false
  if (a.art === 'umformen' && a.loesungen?.length && ohneKurzformen(normiert(a.satz)) === ohneKurzformen(normiert(a.loesungen[0]))) return false
  return true
}

/** Den vorgegebenen Satzanfang nicht doppelt zählen, wenn die Eingabe ihn schon enthält */
export function ohneDoppeltenAnfang(antwort: string, anfang: string | undefined): string {
  const an = normiert(satzanfang(anfang))
  if (!an) return antwort
  let a = antwort.trim()
  // „Our school library, Our school library, which …" – den überlesenen Anfang einmal entfernen
  for (let i = 0; i < 2; i++) {
    const n = normiert(a)
    if (!n.startsWith(an)) break
    const rest = a.slice(satzanfang(anfang).length).trim()
    if (!normiert(rest).startsWith(an)) break
    a = rest
  }
  return a
}

/*
 * Satzteile vertauscht (01.12.2026, Befund der Lehrkraft: bei if-clauses galten grammatisch richtige Sätze als falsch,
 * weil der Hauptsatz VOR dem if-Satz stand). Die Musterlösungen nennen oft nur „If A, B." – „B if A." ist genauso
 * richtig. Erzeugt aus einer (normierten) Lösung die Fassung mit vertauschten Teilsätzen; steht im einen Teil ein
 * Pronomen (he/she/it/they) und im anderen ein Name bzw. Nomen („If Tom eats …, he feels cold"), auch die Fassung mit
 * getauschtem Bezug („Tom feels cold if he eats …"). Nur englische Konjunktionen; eine Fassung zählt nur, wenn ein Kind
 * sie wörtlich so schreibt – unsinnige Nebenprodukte schaden also nicht.
 */
const KONJUNKTION = "(?:even if|only if|as long as|in case|provided that|providing that|as soon as|whenever|unless|if|when)"
const PRONOMEN = /^(he|she|it|they)\s/

/** Bezug tauschen: erster Teil beginnt mit Pronomen, zweiter mit einem Nomen aus 1–3 Wörtern */
function bezugGetauscht(erster: string, zweiter: string, verbinde: (x: string, y: string) => string): string[] {
  const p = PRONOMEN.exec(erster)
  if (!p) return []
  const w = zweiter.split(' ')
  if (PRONOMEN.test(zweiter) || /^(i|you|we)\b/.test(zweiter)) return []
  const aus: string[] = []
  for (let k = 1; k <= Math.min(3, w.length - 1); k++) aus.push(verbinde(`${w.slice(0, k).join(' ')} ${erster.slice(p[0].length)}`, `${p[1]} ${w.slice(k).join(' ')}`))
  return aus
}

export function teilsaetzeVertauscht(l: string, frage = false): string[] {
  const aus: string[] = []
  const vorn = new RegExp(`^(${KONJUNKTION}) (.+?), (.+)$`).exec(l)
  if (vorn) {
    const [, k, neben, haupt] = vorn
    const v = (h: string, n: string): string => `${h} ${k} ${n}`
    aus.push(v(haupt, neben), ...bezugGetauscht(haupt, neben, v))
  } else {
    const mitte = new RegExp(`^(.+?),? (${KONJUNKTION}) (.+)$`).exec(l)
    // Fragen („What happens if …?") bleiben, wie sie sind – „If …, what happens?" nennt die Lösung meist selbst
    if (mitte && !frage) {
      const [, haupt, k, neben] = mitte
      const v = (n: string, h: string): string => `${k} ${n}, ${h}`
      aus.push(v(neben, haupt), ...bezugGetauscht(neben, haupt, v))
    }
  }
  return aus
}

/** Übt die Aufgabe gerade die Stellung der Teilsätze? Dann zählt nur die verlangte Reihenfolge */
export const stellungVerlangt = (a: Pick<GrammatikAufgabe, 'anweisung'>): boolean =>
  /an den anfang|ans ende|an das ende|stelle den|stelle die|beginne mit|vorgegebenen (?:satz)?anfang|reihenfolge|stellung|start with|begin with|at the (?:beginning|end)/i.test(a.anweisung ?? '')

export function pruefeGrammatik(
  a: GrammatikAufgabe,
  antwort: string,
  gewaehltesWort?: string,
  selbst?: Urteil
): { urteil: Urteil; richtig: string; hinweis?: string } {
  const { hinweis: stellung, ...e } = pruefeGrammatikOhneHinweis(a, antwort, gewaehltesWort, selbst)
  const hinweis = e.urteil === 'richtig' ? [stellung, satzzeichenHinweis(a, antwort)].filter(Boolean).join(' ') : ''
  return hinweis ? { ...e, hinweis } : e
}

function pruefeGrammatikOhneHinweis(a: GrammatikAufgabe, antwort: string, gewaehltesWort?: string, selbst?: Urteil): { urteil: Urteil; richtig: string; hinweis?: string } {
  const richtig = a.loesungen[0] ?? ''
  // Kurz- und Langform gleichwertig (29.10.2026, Blindprobe: „isn't" ohne „is not", „Don't" ohne „Do not") – außer die
  // Aufgabe übt gerade die Kurz- bzw. Langform
  const kt = kurzformTolerant(a)
  // Zahlwörter mit oder ohne Bindestrich („forty-three", „one-oh-nine") – 08.12.2026, Uhrzeit
  const nv = (x: string): string => zahlBindestricheEgal(kt ? ohneKurzformen(normiert(x)) : normiert(x))
  const gl = (x: string, y: string): boolean => nv(x) === nv(y)
  // Lösungen mit vertauschten Teilsätzen („B if A" zu „If A, B") – nicht, wenn die Aufgabe die Stellung übt
  const vertauscht = (): string[] => (stellungVerlangt(a) ? [] : a.loesungen.flatMap((l) => teilsaetzeVertauscht(nv(l), /\?\s*$/.test(l))))
  if (a.art === 'bestimmen') {
    const angegeben = jsonListe(antwort)
      .filter(Array.isArray)
      .map((l) => (l as unknown[]).map((w) => String(w ?? '')))
    const b = bestimmungsAnteil(a, angegeben)
    const alle = (a.lesarten ?? []).map((l) => l.join(' ')).join(' / ')
    return { urteil: b.anteil >= 1 ? 'richtig' : b.richtig > 0 ? 'fast' : 'falsch', richtig: alle }
  }
  if (a.art === 'mehrfach') {
    const gewaehlt = jsonListe(antwort).map(String)
    const soll = a.loesungen
    const treffer = soll.filter((s) => gewaehlt.some((g) => gl(g, s))).length
    const falsch = gewaehlt.filter((g) => !soll.some((s) => gl(g, s))).length
    return { urteil: treffer === soll.length && !falsch ? 'richtig' : treffer > falsch ? 'fast' : 'falsch', richtig: soll.join(' / ') }
  }
  if (a.art === 'tabelle') {
    const zellen = jsonListe(antwort).map((z) => (Array.isArray(z) ? z.map((w) => String(w ?? '')) : []))
    const anteil = tabellenAnteil(a, zellen)
    return { urteil: anteil >= 1 ? 'richtig' : anteil >= 0.75 ? 'fast' : 'falsch', richtig }
  }
  if (a.art === 'uebersetzen') {
    // Wörtlich wie eine Musterlösung = richtig; sonst entscheidet der Vergleich der Lernenden (`selbst`)
    if (a.loesungen.some((l) => gl(l, antwort))) return { urteil: 'richtig', richtig }
    return { urteil: selbst ?? 'falsch', richtig }
  }
  if (a.art === 'zuordnen') {
    // Antwort: je linker Hälfte die Nummer der gewählten rechten (Reihenfolge von `paare`)
    const wahl = jsonListe(antwort).map((x) => Number(x))
    const paare = a.paare ?? []
    const treffer = paare.filter((_, i) => wahl[i] === i).length
    const alle = paare.map((p) => `${p.links} ${p.rechts}`).join(' | ')
    return { urteil: treffer === paare.length ? 'richtig' : treffer * 2 >= paare.length ? 'fast' : 'falsch', richtig: alle }
  }
  if (a.art === 'richtigfalsch') {
    const w = jsonObjekt(antwort)
    const sagtRichtig = w.richtig === true || w.richtig === 'true'
    const soll = a.korrekt ? 'Der Satz ist richtig.' : stellungsfehler(a) ? richtig : `${a.fehlerWort ?? ''} → ${richtig}`
    if (sagtRichtig !== Boolean(a.korrekt)) return { urteil: 'falsch', richtig: soll }
    if (a.korrekt) return { urteil: 'richtig', richtig: soll }
    const wortPasst = Boolean(a.fehlerWort) && gl(String(w.wort ?? ''), a.fehlerWort!)
    // Stellungsfehler (22.12.2026): die Wortfolge zählt, Groß-/Kleinschreibung und Satzzeichen nicht
    const korrekturPasst = stellungsfehler(a)
      ? a.loesungen.some((l) => wortfolge(l) === wortfolge(String(w.korrektur ?? '')))
      : a.loesungen.some((l) => gl(l, String(w.korrektur ?? '')))
    // Stellungsfehler: stimmt der Satz danach, ist der Fehler behoben – gleich, welches Wort verschoben wurde ("turn off it")
    if (stellungsfehler(a) && korrekturPasst) return { urteil: 'richtig', richtig: soll }
    return { urteil: wortPasst && korrekturPasst ? 'richtig' : 'fast', richtig: soll }
  }
  // Neue Formate (28.10.2026)
  if (a.art === 'lueckentext') {
    const eingaben = jsonListe(antwort).map((x) => String(x ?? ''))
    const luecken = a.luecken ?? []
    const treffer = luecken.filter((l, i) => l.loesungen.some((s) => gl(s, eingaben[i] ?? ''))).length
    const alle = luecken.map((l, i) => `${i + 1}) ${l.loesungen[0]}`).join(' · ')
    return { urteil: treffer === luecken.length ? 'richtig' : treffer * 2 >= luecken.length ? 'fast' : 'falsch', richtig: alle }
  }
  if (a.art === 'markieren') {
    const gewaehlt = new Set(jsonListe(antwort).map(Number))
    const soll = new Set(a.ziele ?? [])
    const treffer = [...soll].filter((i) => gewaehlt.has(i)).length
    const zuviel = [...gewaehlt].filter((i) => !soll.has(i)).length
    const woerter = woerterVon(a.satz)
    const alle = [...soll].map((i) => woerter[i]).join(', ')
    return { urteil: treffer === soll.size && !zuviel ? 'richtig' : treffer > 0 && soll.size - treffer + zuviel <= 1 ? 'fast' : 'falsch', richtig: alle }
  }
  if (a.art === 'sortieren') {
    const wahl = jsonListe(antwort).map(Number)
    const el = a.elemente ?? []
    const treffer = el.filter((e, i) => wahl[i] === e.gruppe).length
    return { urteil: treffer === el.length ? 'richtig' : treffer * 4 >= el.length * 3 ? 'fast' : 'falsch', richtig }
  }
  if (SATZ_ARTEN.includes(a.art)) {
    // Satzanfang gehört zur Antwort; Kommas zählen nur bei Kommaregeln (28.10.2026, Entscheidung der Lehrkraft)
    const anfang = satzanfang(a.anfang)
    // Überlesener Satzanfang (29.10.2026, Befund der Lehrkraft): steht er doppelt da, zählt er einmal
    antwort = ohneDoppeltenAnfang(antwort, a.anfang)
    // Satzanfang in Lang- statt Kurzform getippt („It is …" zu „It's", 08.12.2026) zählt als getippter Anfang
    const voll = anfang && !nv(antwort).startsWith(nv(anfang)) ? `${anfang} ${antwort}` : antwort
    const komma = (x: string): string => (a.kommaPruefen ? x : x.replace(/\s*,\s*/g, ' ').replace(/\s+/g, ' ').trim())
    const ohne = (x: string): string => komma(nv(x))
    const ant = ohne(voll)
    if (!normiert(antwort)) return { urteil: 'falsch', richtig }
    if (a.loesungen.some((l) => ohne(l) === ant)) return { urteil: 'richtig', richtig }
    /*
     * Hauptsatz zuerst (01.12.2026): auch mit vorgegebenem Satzanfang („If Tom …") schreiben Lernende oft den ganzen Satz
     * selbst – „Tom feels cold if he eats …". Dann zählt die Eingabe für sich (ohne den davorgesetzten Anfang).
     */
    const andere = vertauscht().map(komma)
    const eingaben = [...new Set([ant, ohne(antwort)])]
    if (eingaben.some((e) => andere.includes(e)))
      return { urteil: 'richtig', richtig, ...(anfang ? { hinweis: `Auch richtig! Vorgesehen war der Satzanfang „${anfang} …".` } : {}) }
    const alle = [...a.loesungen.map(ohne), ...andere]
    if (ant.length > 12 && eingaben.some((e) => alle.some((l) => abstand(l, e) === 1))) return { urteil: 'fast', richtig }
    return { urteil: 'falsch', richtig }
  }
  if (a.art === 'fehler' && gewaehltesWort !== undefined && a.fehlerWort && !gl(gewaehltesWort, a.fehlerWort)) return { urteil: 'falsch', richtig }
  const ant = nv(antwort)
  if (!ant) return { urteil: 'falsch', richtig }
  if (a.loesungen.some((l) => nv(l) === ant)) return { urteil: 'richtig', richtig }
  if (a.art === 'fehler' && vertauscht().includes(ant)) return { urteil: 'richtig', richtig }
  if (a.art === 'umformen' && ant.length > 12 && a.loesungen.some((l) => abstand(normiert(l), ant) === 1)) return { urteil: 'fast', richtig }
  return { urteil: 'falsch', richtig }
}

/**
 * Eine falsche Antwort lesbar machen (18.11.2026, Befund der Lehrkraft im „Vorwissen der Lerngruppe": „Häufiger Fehler:
 * Possessivbegleiter: „[0,2,1,4,3]" statt „I my | we our …"").
 *
 * Gespeichert wird die Antwort so, wie die Übung sie prüft – bei Zuordnen, Sortieren, Markieren, Lückentext, Mehrfach,
 * Bestimmen, Tabelle und Richtig/Falsch als JSON (Nummern, Listen). Für Menschen und für die KI, die damit Material
 * plant, sagt das nichts. Hier wird daraus Text, und zwar nur der FALSCHE Teil samt seiner richtigen Entsprechung:
 * „uniform → an, horse → an" statt „uniform → a, horse → a".
 *
 * null = nichts Brauchbares (unlesbar, z. B. eine beim Speichern auf 60 Zeichen gekürzte JSON-Antwort, oder kein
 * falscher Teil erkennbar) – dann lieber gar keine Zeile als Zahlensalat.
 */
export function fehlerLesbar(a: GrammatikAufgabe, antwort: string): { antwort: string; richtig: string } | null {
  const roh = String(antwort ?? '').trim()
  if (!roh) return null
  const json = /^[[{]/.test(roh)
  let wert: unknown
  if (json) {
    try {
      wert = JSON.parse(roh)
    } catch {
      return null
    }
  }
  const liste = Array.isArray(wert) ? (wert as unknown[]) : []
  const leer = (s: string | undefined): string => (s && s.trim() ? s.trim() : '–')
  const ergebnis = (falsch: string[], richtig: string[], trenner = ' | '): { antwort: string; richtig: string } | null =>
    falsch.length ? { antwort: falsch.join(trenner), richtig: richtig.join(trenner) } : null
  switch (a.art) {
    case 'zuordnen': {
      if (!json) break
      const paare = a.paare ?? []
      const idx = paare.map((_, i) => i).filter((i) => Number(liste[i]) !== i)
      return ergebnis(
        idx.map((i) => `${paare[i].links} ${leer(paare[Number(liste[i])]?.rechts)}`),
        idx.map((i) => `${paare[i].links} ${paare[i].rechts}`)
      )
    }
    case 'lueckentext': {
      if (!json) break
      const luecken = a.luecken ?? []
      const idx = luecken.map((_, i) => i).filter((i) => !luecken[i].loesungen.some((l) => gleich(l, String(liste[i] ?? ''))))
      return ergebnis(
        idx.map((i) => leer(String(liste[i] ?? ''))),
        idx.map((i) => luecken[i].loesungen[0] ?? '')
      )
    }
    case 'sortieren': {
      if (!json) break
      const el = a.elemente ?? []
      const gruppen = a.gruppen ?? []
      const idx = el.map((_, i) => i).filter((i) => Number(liste[i]) !== el[i].gruppe)
      return ergebnis(
        idx.map((i) => `${el[i].text} → ${leer(gruppen[Number(liste[i])])}`),
        idx.map((i) => `${el[i].text} → ${gruppen[el[i].gruppe] ?? ''}`),
        ', '
      )
    }
    case 'markieren': {
      if (!json) break
      const woerter = woerterVon(a.satz)
      return {
        antwort: liste.map((i) => woerter[Number(i)]).filter(Boolean).join(', ') || 'nichts markiert',
        richtig: (a.ziele ?? []).map((i) => woerter[i]).filter(Boolean).join(', ')
      }
    }
    case 'mehrfach':
      if (!json) break
      return { antwort: liste.map(String).join(', ') || 'nichts gewählt', richtig: a.loesungen.join(', ') }
    case 'bestimmen':
      if (!json) break
      return {
        antwort: liste.map((l) => (Array.isArray(l) ? l.join(' ') : String(l))).join(' / ') || 'nichts bestimmt',
        richtig: (a.lesarten ?? []).map((l) => l.join(' ')).join(' / ')
      }
    case 'tabelle': {
      if (!json) break
      const falsch: string[] = []
      const richtig: string[] = []
      for (const [i, z] of (a.zeilen ?? []).entries())
        for (const [j, l] of z.loesungen.entries()) {
          if (!l || z.vorgabe?.[j]) continue
          const ant = String((liste[i] as unknown[] | undefined)?.[j] ?? '')
          if (gleich(l, ant) || l.split('/').some((v) => gleich(v, ant))) continue
          const wo = `${z.name}${a.spalten?.[j] ? ` ${a.spalten[j]}` : ''}`
          falsch.push(`${wo}: ${leer(ant)}`)
          richtig.push(`${wo}: ${l}`)
        }
      return ergebnis(falsch, richtig)
    }
    case 'richtigfalsch': {
      if (!json || !wert || typeof wert !== 'object') break
      const w = wert as { richtig?: unknown; wort?: unknown; korrektur?: unknown }
      const soll = a.korrekt ? 'Satz ist richtig' : `${a.fehlerWort ?? ''} → ${a.loesungen[0] ?? ''}`
      const sagtRichtig = w.richtig === true || w.richtig === 'true'
      return { antwort: sagtRichtig ? 'Satz für richtig gehalten' : `${leer(String(w.wort ?? ''))} → ${leer(String(w.korrektur ?? ''))}`, richtig: soll }
    }
  }
  // Textantworten (Lücke, Auswahl, Umformen, Fehler, Satzbau …) sind schon lesbar; JSON bei anderen Arten nicht
  return json ? null : { antwort: roh, richtig: a.loesungen[0] ?? '' }
}

/** Ids der Aufgaben als „Vokabeln" – damit Übersicht und Tagesration des Vokabeltrainers sie verwalten können */
export const alsKarten = (aufgaben: GrammatikAufgabe[]): { id: string; term: string; translation: string }[] =>
  aufgaben.map((a) => ({ id: a.id, term: a.satz || a.form || a.anweisung || a.loesungen[0], translation: a.loesungen[0] }))

// ---------------------------------------------------------------- Spiele

export type GrammatikSpielId =
  | 'fehlerjagd'
  | 'satzbaupuzzle'
  | 'formenblitz'
  | 'regelzuordnen'
  | 'verbtrio'
  | 'verbblitz'
  | 'bildverb'
  | 'muster'
  | 'richtigfalsch'
  | 'formenmemory'
  | 'tabellenpuzzle'
  | 'signalwort'

export const GRAMMATIK_SPIELE: {
  id: GrammatikSpielId
  name: string
  einheit: string
  kleinerBesser: boolean
  beschreibung: string
  braucht: AufgabenArt[]
  /** Verbspiel (07.10.2026): nur bei der Freigabe „Unregelmäßige Verben" */
  verben?: true
}[] = [
  {
    id: 'fehlerjagd',
    name: 'Fehler finden',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: 'Das falsche Wort antippen und verbessern.',
    braucht: ['fehler']
  },
  {
    id: 'satzbaupuzzle',
    name: 'Satzbau-Puzzle',
    einheit: 'Sätze',
    kleinerBesser: false,
    beschreibung: 'Die Wörter in die richtige Reihenfolge bringen.',
    braucht: ['satzbau']
  },
  {
    id: 'formenblitz',
    name: 'Formen-Blitz',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: '60 Sekunden – die richtige Form wählen.',
    braucht: ['auswahl']
  },
  {
    id: 'regelzuordnen',
    name: 'Regel zuordnen',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: 'Zum Beispielsatz die passende Regel finden.',
    braucht: []
  },
  // Unregelmäßige Verben (07.10.2026, Plan-Modus mit der Lehrkraft)
  {
    id: 'verbtrio',
    name: 'Stammformen-Trio',
    einheit: 'Züge',
    kleinerBesser: true,
    beschreibung: 'Die Formen eines Verbs zusammen aufdecken.',
    braucht: [],
    verben: true
  },
  {
    id: 'verbblitz',
    name: 'Formen-Blitz',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: '60 Sekunden: Welche Form hast du gehört?',
    braucht: [],
    verben: true
  },
  {
    id: 'bildverb',
    name: 'Bild-Verb',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: 'Zum Bild die Formen des Verbs nennen.',
    braucht: [],
    verben: true
  },
  {
    id: 'muster',
    name: 'Muster sortieren',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: 'Verben nach ihrem Formenmuster ordnen.',
    braucht: [],
    verben: true
  },
  // Vier neue Spiele (08.10.2026, Plan-Modus mit der Lehrkraft) – nur, wenn die Grammatik dazu passt
  {
    id: 'richtigfalsch',
    name: 'Richtig oder falsch?',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: '60 Sekunden: Stimmt der Satz grammatisch?',
    braucht: ['auswahl', 'fehler', 'luecke']
  },
  {
    id: 'formenmemory',
    name: 'Formen-Memory',
    einheit: 'Züge',
    kleinerBesser: true,
    beschreibung: 'Grundform und gebildete Form als Paar aufdecken.',
    braucht: ['luecke', 'umformen', 'tabelle']
  },
  {
    id: 'tabellenpuzzle',
    name: 'Tabellen-Puzzle',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: 'Die Formen in die richtigen Felder der Tabelle setzen.',
    braucht: ['tabelle']
  },
  {
    id: 'signalwort',
    name: 'Signalwort-Sortierer',
    einheit: 'richtig',
    kleinerBesser: false,
    beschreibung: 'Welche Zeitform verrät das Signalwort?',
    braucht: []
  }
]

/** Satz mit eingesetzter Lücke */
const eingesetzt = (satz: string, wort: string): string => satz.replace('___', wort)

/**
 * Richtig oder falsch? – Sätze aus geübten Aufgaben: Auswahl (richtige bzw. falsche Option eingesetzt), Fehler finden
 * (Satz mit Fehler bzw. verbessert), Lücke (richtig eingesetzt).
 */
export function richtigFalschSaetze(aufgaben: GrammatikAufgabe[], zufall: () => number = Math.random): { satz: string; stimmt: boolean; aufgabeId: string }[] {
  const aus: { satz: string; stimmt: boolean; aufgabeId: string }[] = []
  for (const a of aufgaben) {
    if (a.art === 'auswahl' && a.satz.includes('___')) {
      const falsch = (a.optionen ?? []).filter((o) => !a.loesungen.some((l) => normiert(l) === normiert(o)))
      aus.push({ satz: eingesetzt(a.satz, a.loesungen[0]), stimmt: true, aufgabeId: a.id })
      if (falsch.length) aus.push({ satz: eingesetzt(a.satz, falsch[Math.floor(zufall() * falsch.length)]), stimmt: false, aufgabeId: a.id })
    } else if (a.art === 'fehler' && a.fehlerWort) {
      aus.push({ satz: a.satz, stimmt: false, aufgabeId: a.id })
      aus.push({ satz: a.satz.replace(a.fehlerWort, a.loesungen[0]), stimmt: true, aufgabeId: a.id })
    } else if (a.art === 'luecke' && a.satz.includes('___')) aus.push({ satz: eingesetzt(a.satz, a.loesungen[0]), stimmt: true, aufgabeId: a.id })
    // Richtig/Falsch-Aufgaben (26.10.2026) passen unmittelbar ins Spiel
    else if (a.art === 'richtigfalsch') aus.push({ satz: a.satz, stimmt: Boolean(a.korrekt), aufgabeId: a.id })
  }
  return aus
}

/** Formen-Memory – Paare Grundform/Vorgabe ↔ gebildete Form aus Lücke (mit Grundform), Umformen (kurz) und Tabellen */
export function memoryPaare(aufgaben: GrammatikAufgabe[]): { links: string; rechts: string; aufgabeId: string }[] {
  const aus: { links: string; rechts: string; aufgabeId: string }[] = []
  for (const a of aufgaben) {
    if (a.art === 'luecke' && a.vorgabe && a.loesungen[0] && a.vorgabe.length <= 40)
      aus.push({ links: a.vorgabe.replace(/^\(|\)$/g, ''), rechts: a.loesungen[0], aufgabeId: a.id })
    else if (a.art === 'umformen' && a.satz.length <= 40 && (a.loesungen[0] ?? '').length <= 40)
      aus.push({ links: `${a.satz}${a.vorgabe ? ` → ${a.vorgabe}` : ''}`, rechts: a.loesungen[0], aufgabeId: a.id })
    else if (a.art === 'tabelle')
      for (const z of a.zeilen ?? [])
        z.loesungen.forEach((l, j) => {
          if (l && !z.vorgabe?.[j]) aus.push({ links: `${z.name} ${a.spalten?.[j] ?? ''}`.trim(), rechts: l, aufgabeId: a.id })
        })
  }
  // Gleiche Formen nur einmal (sonst gäbe es zwei passende Karten)
  const gesehen = new Set<string>()
  return aus.filter((p) => {
    const k = normiert(p.rechts)
    if (gesehen.has(k) || gesehen.has(`l:${normiert(p.links)}`)) return false
    gesehen.add(k)
    gesehen.add(`l:${normiert(p.links)}`)
    return true
  })
}

/**
 * Passt das Spiel? (08.10.2026, abgestimmt: unpassende Spiele werden ausgeblendet.) `geuebt` = schon eingeführte
 * Aufgaben (Fach > 0), `bekannteZeitformen` = Anzahl bekannter Zeitformen (Signalwort-Sortierer).
 */
export function grammatikSpielPasst(id: GrammatikSpielId, geuebt: GrammatikAufgabe[], regeln: number, bekannteZeitformen: number): boolean {
  switch (id) {
    case 'regelzuordnen':
      return regeln >= 2
    case 'richtigfalsch':
      return richtigFalschSaetze(geuebt).length >= 6
    case 'formenmemory':
      return memoryPaare(geuebt).length >= 4
    case 'tabellenpuzzle':
      return geuebt.some((a) => a.art === 'tabelle')
    case 'signalwort':
      return bekannteZeitformen >= 2
    default: {
      const s = GRAMMATIK_SPIELE.find((x) => x.id === id)
      return Boolean(s && !s.verben && geuebt.filter((a) => s.braucht.includes(a.art)).length >= 3)
    }
  }
}

export const grammatikRekord = (spiel: GrammatikSpielId, wert: number, bisher: number | undefined): boolean =>
  bisher === undefined || (GRAMMATIK_SPIELE.find((s) => s.id === spiel)?.kleinerBesser ? wert < bisher : wert > bisher)

/** Beispielsätze mit ihrer Regel (für „Regel zuordnen"): Beispiele der Regelkarten und gelöste Lückensätze */
export function regelBeispiele(p: GrammatikPaket): { satz: string; regelId: string }[] {
  const aus = p.regeln.flatMap((r) => r.beispiele.map((b) => ({ satz: b, regelId: r.id })))
  for (const a of p.aufgaben)
    if ((a.art === 'luecke' || a.art === 'auswahl') && a.satz.includes('___')) aus.push({ satz: a.satz.replace('___', a.loesungen[0]), regelId: a.regelId })
  return aus
}

/**
 * Regeln, die vor einer Runde gezeigt werden (26.10.2026, Entscheidung der Lehrkraft: Regelkarte beim ersten Üben einer
 * Form und nach Fehlern): je Regel der Runde, wenn noch KEINE Aufgabe dieser Regel geübt wurde (erstes Mal) oder die
 * zuletzt beantwortete Aufgabe der Regel falsch war (nach einer falschen Antwort ist die Aufgabe sofort wieder fällig –
 * `faellig` liegt dann nicht hinter `zuletzt`). Reihenfolge wie die Aufgaben der Runde.
 */
export function regelnVorab(
  runde: Pick<GrammatikAufgabe, 'id' | 'regelId'>[],
  alle: Pick<GrammatikAufgabe, 'id' | 'regelId'>[],
  staende: Record<string, { versuche: number; zuletzt: number; faellig: number }>,
  regeln: GrammatikRegel[]
): GrammatikRegel[] {
  const aus: GrammatikRegel[] = []
  for (const regelId of [...new Set(runde.map((a) => a.regelId))]) {
    const regel = regeln.find((r) => r.id === regelId)
    if (!regel || aus.includes(regel)) continue
    const geuebt = alle.filter((a) => a.regelId === regelId && (staende[a.id]?.versuche ?? 0) > 0)
    if (!geuebt.length) {
      aus.push(regel)
      continue
    }
    const letzte = geuebt.map((a) => staende[a.id]).sort((x, y) => y.zuletzt - x.zuletzt)[0]
    if (letzte.faellig <= letzte.zuletzt) aus.push(regel)
  }
  return aus
}
