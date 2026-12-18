/**
 * Rollenspiel als eigene Materialform (18.12.2026, per Multiple Choice abgestimmt; Gedächtnis
 * „Escape/Rollenspiel EN+GE 18.12.2026"). Etappe 2: Geschichte auf Papier.
 *
 * Geschichte: Die Lernenden führen anhand VORGEGEBENER historischer Rollen mit Informationen eine Diskussion oder einen
 * Dialog aus der Rolle heraus. Formate: Konferenz/Verhandlung, Dialog zu zweit, Fishbowl, Talkshow/Interview – der
 * Ablauf ist je Format wählbar (Konferenz als Gruppenpuzzle wie die Vorlage „Rollenspiel Versailler Vertrag": Verhandlungs-
 * gruppe → Delegationsgruppe je Rolle → Verhandlungsgruppe).
 *
 * Fachdidaktik (Recherche in didactics/rolePlay.ts: Bernhardt, Reckeweg, bpb, USHMM, Beutelsbacher Konsens):
 *  - Spiel und Geschichte bleiben getrennt: Rollen ablegen, Reflexion, Faktencheck, Vergleich mit dem tatsächlichen
 *    Ausgang (Karte „erst nach dem Spiel"), Urteil getrennt von der Rolle.
 *  - Belege auf jeder Karte (Zahlen und Fakten mit Herkunft), keine erfundenen Zitate, keine Anachronismen –
 *    das Programm prüft Jahreszahlen nach dem Zeitpunkt des Spiels, eine zweite KI-Anfrage Ämter, Lebensdaten, Zahlen.
 *  - SPERRE (breit, Wunsch der Lehrkraft: „nicht Rollen wie Adolf Hitler"): keine Führungsfiguren oder Täter
 *    totalitärer Regime; keine Täter- oder Opferrollen bei NS-Verbrechen, Völkermorden, Sklaverei, Kolonialverbrechen;
 *    stattdessen Zeitgenossen mit Handlungsspielraum, Beobachtende, Nachgeborene.
 *  - VORPRÜFUNG mit Begründung: offene Entscheidungssituation, Handlungsspielraum, mehrere Perspektiven – sonst ein
 *    passender Anlass oder eine andere Methode als Vorschlag statt Rollen.
 *  - Differenzierung (alle vier): Ergebnisbogen offen + A–D, Rollenkarten zweistufig (Das Wichtigste / Vertiefung),
 *    Argument- und Redemittelkarten, Rollen nach Anspruch (★–★★★).
 */
import { arr, bool, enumOf, int, obj, str } from '../../../shared/aiSchema'
import { newId } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type {
  ImageBlock,
  InfoBoxBlock,
  RollenFormat,
  RollenspielSetup,
  ScaffoldBlock,
  TableBlock,
  TaskBlock,
  TextBlock,
  WorksheetMeta,
  WsBlock
} from '../model/types'
import { isSensitiveForRolePlay } from './rolePlay'

const s = (x: unknown): string => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '')

// ---------- Formate und Abläufe ----------

export interface RollenAblauf {
  value: string
  label: string
  beschreibung: string
}

export interface FormatInfo {
  value: RollenFormat
  label: string
  beschreibung: string
  /** Spielrollen (ohne Moderation): von, bis, Standard */
  rollen: [number, number, number]
  moderation: boolean
  ablaeufe: RollenAblauf[]
}

export const ROLLEN_FORMATE: FormatInfo[] = [
  {
    value: 'konferenz',
    label: 'Konferenz / Verhandlung',
    beschreibung: 'Jede Rolle vertritt eine Partei mit eigenen Zielen und Grenzen; am Ende steht ein ausgehandeltes Ergebnis.',
    rollen: [3, 6, 5],
    moderation: true,
    ablaeufe: [
      {
        value: 'puzzle',
        label: 'Gruppenpuzzle',
        beschreibung: 'Verhandlungsgruppe → Delegationsgruppe je Rolle (vorbereiten) → zurück in die Verhandlungsgruppe (verhandeln).'
      },
      {
        value: 'plenum',
        label: 'Konferenz vor der Klasse',
        beschreibung: 'Je Rolle bereitet eine Gruppe vor, eine Person verhandelt; die übrigen beobachten mit Bogen.'
      }
    ]
  },
  {
    value: 'dialog',
    label: 'Dialog zu zweit',
    beschreibung: 'Zwei Rollen mit gegensätzlichen Sichtweisen sprechen über eine konkrete Entscheidung.',
    rollen: [2, 2, 2],
    moderation: false,
    ablaeufe: [
      { value: 'paare', label: 'Alle Paare gleichzeitig', beschreibung: 'Alle Paare spielen gleichzeitig; danach spielt ein Paar vor, die Klasse beobachtet.' },
      { value: 'kugellager', label: 'Kugellager', beschreibung: 'Innenkreis Rolle A, Außenkreis Rolle B; nach jeder Runde rückt der Außenkreis weiter.' }
    ]
  },
  {
    value: 'fishbowl',
    label: 'Fishbowl',
    beschreibung: 'Ein Innenkreis diskutiert in Rollen, der Außenkreis beobachtet und kann über den freien Stuhl einsteigen.',
    rollen: [3, 5, 4],
    moderation: true,
    ablaeufe: [
      {
        value: 'freierStuhl',
        label: 'Mit freiem Stuhl',
        beschreibung: 'Wer aus dem Außenkreis einen Beleg ergänzen will, setzt sich kurz auf den freien Stuhl.'
      },
      { value: 'wechsel', label: 'Wechsel nach Runden', beschreibung: 'Nach jeder Streitfrage tauschen Innen- und Außenkreis die Plätze.' }
    ]
  },
  {
    value: 'talkshow',
    label: 'Talkshow / Interview',
    beschreibung: 'Eine Moderation befragt Gäste aus der Zeit; das Publikum beobachtet und stellt am Ende Fragen.',
    rollen: [3, 5, 4],
    moderation: true,
    ablaeufe: [
      {
        value: 'expertengruppen',
        label: 'Expertengruppen je Gast',
        beschreibung: 'Je Gast bereitet eine Gruppe die Rolle vor und schickt eine Person in die Sendung.'
      },
      { value: 'direkt', label: 'Direkt (kurz)', beschreibung: 'Gäste bereiten sich allein vor; das Publikum erarbeitet Fragen.' }
    ]
  }
]

export const formatInfo = (f: RollenFormat | undefined): FormatInfo => ROLLEN_FORMATE.find((x) => x.value === f) ?? ROLLEN_FORMATE[0]

export const STANDARD_ROLLENSPIEL: RollenspielSetup = { format: 'konferenz', ablauf: 'puzzle', bilder: true }

/** Rollenspiel: Geschichte (vorgegebene Rollen) und Englisch (Rollen selbst weiterentwickeln, didactics/rollenspielEnglisch.ts) */
export const rollenspielMoeglich = (subjectId: string): boolean => subjectId === 'geschichte' || subjectId === 'englisch' || subjectId === 'deutsch'

export const istRollenspielBlatt = (meta: Pick<WorksheetMeta, 'subjectId' | 'rollenspiel'>): boolean =>
  Boolean(meta.rollenspiel) && rollenspielMoeglich(meta.subjectId)

export function setupVon(meta: Pick<WorksheetMeta, 'rollenspiel'>): Required<Pick<RollenspielSetup, 'format' | 'ablauf' | 'anzahl'>> & RollenspielSetup {
  const r = { ...STANDARD_ROLLENSPIEL, ...meta.rollenspiel }
  const f = formatInfo(r.format)
  const ablauf = f.ablaeufe.some((a) => a.value === r.ablauf) ? r.ablauf! : f.ablaeufe[0].value
  const anzahl = Math.min(f.rollen[1], Math.max(f.rollen[0], Number(r.anzahl) || f.rollen[2]))
  return { ...r, format: f.value, ablauf, anzahl }
}

/** Ablauf als Tabelle (vom Programm, nicht von der KI): Schritt | Wer | Was ihr tut | Zeit */
export function ablaufZeilen(format: RollenFormat, ablauf: string, rollen: string[]): string[][] {
  const liste = rollen.join(', ')
  const nachher: string[][] = [
    ['Rollen ablegen', 'alle', 'Namensschilder ab. Reihum ein Satz: „Ich bin nicht mehr …, sondern …". Wie hat sich die Rolle angefühlt?', '5 min'],
    ['Auswertung', 'Klasse', 'Ergebnis mit dem tatsächlichen Ausgang vergleichen (Karte „Erst nach dem Spiel"), Faktencheck, eigenes Urteil.', '15–20 min']
  ]
  if (format === 'konferenz' && ablauf === 'puzzle')
    return [
      ['1. Verhandlungsgruppe', `Gruppen mit je einer Person pro Rolle (${liste})`, 'Ausgangslage lesen, Rollen verteilen, Streitfragen ansehen.', '10 min'],
      [
        '2. Delegationsgruppe',
        'alle mit derselben Rolle',
        'Rollenkarte gemeinsam lesen, Ziele und Grenzen klären, Argumente mit Belegen vorbereiten, Kompromisse überlegen.',
        '15–20 min'
      ],
      [
        '3. Verhandlung',
        'zurück in die Verhandlungsgruppe',
        'Die Moderation leitet; Streitfrage für Streitfrage verhandeln und das Ergebnis im Verhandlungsbogen festhalten.',
        '20–25 min'
      ],
      ...nachher
    ]
  if (format === 'konferenz')
    return [
      [
        '1. Vorbereitung',
        `je Rolle eine Gruppe (${liste})`,
        'Rollenkarte lesen, Argumente mit Belegen vorbereiten, eine Person für die Konferenz bestimmen.',
        '15–20 min'
      ],
      [
        '2. Konferenz',
        'Spielende vorn, Klasse beobachtet',
        'Die Moderation leitet; Ergebnisse im Verhandlungsbogen; das Publikum füllt den Beobachtungsbogen.',
        '20–25 min'
      ],
      ...nachher
    ]
  if (format === 'dialog' && ablauf === 'kugellager')
    return [
      ['1. Vorbereitung', `Rolle A: ${rollen[0] ?? ''} · Rolle B: ${rollen[1] ?? ''}`, 'Rollenkarte lesen, Argumente mit Belegen markieren.', '10 min'],
      ['2. Kugellager', 'Innenkreis Rolle A, Außenkreis Rolle B', 'Je Runde eine Streitfrage (3 min), dann rückt der Außenkreis zwei Plätze weiter.', '15 min'],
      ...nachher
    ]
  if (format === 'dialog')
    return [
      ['1. Vorbereitung', `Rolle A: ${rollen[0] ?? ''} · Rolle B: ${rollen[1] ?? ''}`, 'Rollenkarte lesen, Argumente mit Belegen markieren.', '10 min'],
      ['2. Dialog', 'alle Paare gleichzeitig', 'Die Streitfragen nacheinander besprechen; Ergebnis im Gesprächsbogen festhalten.', '10–15 min'],
      ['3. Vorspielen', 'ein Paar vorn, Klasse beobachtet', 'Ein Paar spielt vor; die Klasse füllt den Beobachtungsbogen.', '10 min'],
      ...nachher
    ]
  if (format === 'fishbowl')
    return [
      ['1. Vorbereitung', `je Rolle eine Gruppe (${liste})`, 'Rollenkarte lesen, Argumente mit Belegen vorbereiten.', '15 min'],
      [
        '2. Fishbowl',
        'Innenkreis: Moderation und je eine Person pro Rolle',
        ablauf === 'wechsel'
          ? 'Eine Streitfrage je Runde; danach tauschen Innen- und Außenkreis.'
          : 'Der Außenkreis beobachtet; wer einen Beleg ergänzen will, setzt sich kurz auf den freien Stuhl.',
        '20–25 min'
      ],
      ...nachher
    ]
  // Talkshow
  return [
    [
      '1. Vorbereitung',
      ablauf === 'expertengruppen' ? `je Gast eine Gruppe (${liste}), Publikum erarbeitet Fragen` : 'Gäste allein, Publikum erarbeitet Fragen',
      'Rollenkarte lesen, Argumente mit Belegen vorbereiten; die Moderation plant den Ablauf.',
      '15 min'
    ],
    ['2. Sendung', 'Moderation und Gäste vorn, Publikum beobachtet', 'Die Moderation stellt die Streitfragen; am Ende Fragen aus dem Publikum.', '20–25 min'],
    ...nachher
  ]
}

// ---------- Sperre (breit) ----------

/**
 * Personen, die nie als Spielrolle vorkommen (Führungsfiguren und Täter totalitärer Regime). Die Liste ist ein
 * Netz unter der Regel im KI-Auftrag, kein Ersatz: Was hier fehlt, fängt die Vorprüfung der KI und der Prüfbericht.
 */
const GESPERRT = [
  'hitler',
  'himmler',
  'goebbels',
  'göring',
  'goering',
  'heydrich',
  'eichmann',
  'mengele',
  'bormann',
  'heß',
  'rudolf hess',
  'kaltenbrunner',
  'höß',
  'rudolf höss',
  'streicher',
  'ribbentrop',
  'freisler',
  'stalin',
  'berija',
  'beria',
  'jeschow',
  'mussolini',
  'pol pot',
  'ulbricht',
  'honecker',
  'mielke'
]

/** Gesperrte Rolle? (Name oder Amt) */
export function gesperrteRolle(name: string, amt = ''): string | null {
  const t = `${name} ${amt}`.toLowerCase()
  const treffer = GESPERRT.find((g) => new RegExp(`(^|[^a-zäöüß])${g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-zäöüß]|$)`).test(t))
  if (treffer) return `„${name}" ist als Spielrolle gesperrt (Führungsfigur oder Täter eines totalitären Regimes).`
  if (/\b(ss-|gestapo|kz-(kommandant|aufseher|wache)|wachmann im (kz|lager)|lagerkommandant|sklavenhändler|aufseher auf der plantage)/i.test(t))
    return `„${name}${amt ? `, ${amt}` : ''}" ist eine Täterrolle bei einem Verbrechen – als Spielrolle gesperrt.`
  return null
}

export const SPERRE_REGEL = [
  'SPERRE (verbindlich, Wunsch der Lehrkraft): Lernende übernehmen NIE die Rolle von Führungsfiguren oder Tätern totalitärer Regime (z. B. Hitler, Himmler, Goebbels, Stalin, Mussolini, Pol Pot, SED-Führung, Stasi-Spitze).',
  'Bei NS-Verbrechen, Völkermorden, Sklaverei und Kolonialverbrechen gibt es KEINE Täter- und KEINE Opferrollen – niemand spielt Verfolgung, Gewalt oder Leid nach.',
  'Stattdessen: Zeitgenossen mit Handlungsspielraum (z. B. Abgeordnete, Journalistinnen, Diplomaten, Kirchenleute, Gewerkschafter in einer offenen Entscheidung), Beobachtende (z. B. ausländische Korrespondenten) oder Nachgeborene (z. B. eine heutige Gedenkstätten-, Schulbuch- oder Straßennamen-Debatte).',
  'Gesperrte Personen dürfen im Material als historische Akteure VORKOMMEN (Darstellungstext, Ausgangslage), aber nie als Rolle, die jemand spricht.'
].join(' ')

// ---------- KI-Auftrag ----------

export function rollenspielRegeln(meta: WorksheetMeta, setup: RollenspielSetup): string {
  const r = setupVon({ rollenspiel: setup })
  const f = formatInfo(r.format)
  const ablauf = f.ablaeufe.find((a) => a.value === r.ablauf)!
  const heikel = isSensitiveForRolePlay(`${meta.topic} ${meta.learningGoals}`)
  return [
    `AUFGABE: Erstelle ein ROLLENSPIEL für den Geschichtsunterricht, Klasse ${meta.grade}. Format: ${f.label} – ${f.beschreibung} Ablauf: ${ablauf.label} – ${ablauf.beschreibung}`,
    'GRUNDHALTUNG (Geschichtsdidaktik): Spiel und Geschichte bleiben unterscheidbar. Die Rollen sind historische Personen oder typisierte Zeitgenossen mit Interessen und Handlungsspielraum in einer OFFENEN Entscheidungssituation. Die Lernenden sollen Perspektiven verstehen, nicht nachspielen, „wie es war". Nach dem Spiel legen sie die Rolle ab, prüfen Fakten und urteilen selbst.',
    'VORPRÜFUNG (zuerst, Feld vorpruefung): Gibt es eine offene Entscheidungssituation (das Ergebnis war damals nicht festgelegt), echten Handlungsspielraum der Rollen und mindestens zwei gegensätzliche Perspektiven? Begründe kurz. Ist das nicht der Fall oder verbietet die SPERRE die naheliegenden Rollen, setze geeignet = false, lass rollen leer und schlage in alternative einen passenden Anlass (z. B. eine Entscheidung eines Zeitgenossen, eine spätere Gedenk- oder Schulbuchdebatte) oder eine andere Methode vor.',
    SPERRE_REGEL,
    heikel
      ? 'DIESES THEMA IST HEIKEL (Verfolgung, Gewalt, Verbrechen): Nur Beobachtende, Zeitgenossen mit Handlungsspielraum außerhalb der Tat oder Nachgeborene. rollenart nie „entscheidungstraeger" für Tat oder Verbrechen.'
      : '',
    `ROLLEN (Feld rollen): genau ${r.anzahl} Spielrollen${f.moderation ? ' plus eine Moderation (Feld moderation)' : ''}${
      r.rollen ? `. Gewünschte Rollen der Lehrkraft (übernehmen, sofern nicht gesperrt): ${r.rollen}` : ''
    }. Je Rolle:`,
    '- name: echte Person mit vollem Namen ODER typisierte Figur („Eine Berliner Arbeiterin, 34 Jahre") – typ entsprechend. gruppe: Land, Partei oder Gruppe (kurz, z. B. „Frankreich").',
    '- amt: das Amt GENAU zum Zeitpunkt des Spiels (z. B. „Ministerpräsident und Kriegsminister Frankreichs", nicht ein späteres oder früheres Amt). lebensdaten: „1841–1929" (bei typisierten Figuren leer).',
    '- kurz: „Das Wichtigste" – 3–5 Sätze in der Du-Form („Du bist …, dein Ziel ist …"), einfach und klar (Grundstufe).',
    '- vertiefung: 3–5 Sätze mit Hintergründen, Zwängen, Rücksichten (z. B. auf Parlament oder Öffentlichkeit) – für Lernende, die mehr wollen.',
    '- ziele: 2–4 konkrete Ziele für die Streitfragen. grenzen: 1–2 Punkte, bei denen die Rolle NICHT nachgeben darf (sonst einigen sich alle sofort).',
    '- fakten: 2–4 Zahlen und Fakten für den Infokasten (z. B. Kriegstote, Kosten, Gebiete) mit beleg = Herkunft der Angabe (Statistik, Vertrag, Schulbuchwissen). NUR gesicherte Angaben; lieber gerundet als falsch genau.',
    '- argumente: genau 3 Argumente aus der Sicht der Rolle, je mit beleg (worauf sich die Rolle stützt). Keine erfundenen wörtlichen Zitate – Aussagen in eigenen Worten.',
    '- anspruch: 1 (leichte Rolle), 2 (mittel), 3 (anspruchsvoll, z. B. viele Rücksichten oder Vermittlerrolle). Verteile die Stufen.',
    '- rollenart: entscheidungstraeger | zeitgenosse | beobachtend | nachgeboren. bildSuche: für echte Personen nur der volle Name, wie er auf Wikimedia Commons steht (z. B. „Georges Clemenceau"), für typisierte Figuren leer.',
    f.moderation
      ? '- moderation: aufgabe (Du-Form: eröffnen, Reihenfolge, Zeit, Ergebnisse festhalten, auf Belege achten) und 4–6 fragen bzw. Impulse an die Rollen. Die Moderation ist eine neutrale Spielleitung (z. B. „Konferenzleitung" oder „Moderatorin einer Sendung"), keine historische Person.'
      : '',
    `ANLASS: ${
      r.anlass ? `Vorgabe der Lehrkraft: ${r.anlass}` : 'Wähle eine konkrete, offene Entscheidungssituation zum Thema.'
    } Feld szenario: titel, datum (z. B. „Mai 1919"), jahr (Zahl), ort, ausgangslage (Darstellungstext 120–220 Wörter in Gegenwart: Was ist geschehen, was steht zur Entscheidung, wer sitzt am Tisch – ohne den Ausgang zu verraten).`,
    'STREITFRAGEN (Feld streitfragen): 4–7 Fragen, die verhandelt bzw. diskutiert werden. Je Frage genau 4 optionen (A–D), alle ernsthaft vertretbar, und historisch = was tatsächlich entschieden wurde (mit Buchstabe, falls eine Option passt, sonst „keine der Optionen: …").',
    'AUSGANG (Feld ausgang): Was tatsächlich geschah (80–160 Wörter, Gegenwart, sachlich) – wird erst NACH dem Spiel ausgeteilt.',
    'URTEIL (Feld urteilsfrage): eine Frage für ein eigenes Sach- und Werturteil nach dem Spiel (z. B. „War der Vertrag ein tragfähiger Frieden?").',
    'BILDER (Feld bilder, höchstens 2): zeitgenössische Bildquellen oder Karten, die beim Spiel helfen (z. B. Karte der Grenzen vor dem Krieg), je mit beschreibung (deutsch), suche (kurzer ENGLISCHER Suchbegriff wie auf Wikimedia Commons, z. B. „map of Europe 1914" oder „Hall of Mirrors Versailles 1919 painting") und nachDemSpiel = true, wenn sie den Ausgang zeigt.',
    'REDEMITTEL (Feld redemittel): 4–5 Gruppen passend zum Format (z. B. eröffnen, Forderung stellen, widersprechen, Kompromiss anbieten, zustimmen), je 3 Satzanfänge.',
    r.quellen
      ? `QUELLEN DER LEHRKRAFT (haben Vorrang; Fakten und Argumente stützen sich wo möglich darauf, Wortlaut nicht verändern):\n${r.quellen}`
      : 'Quellen: Nur gesichertes Schulbuchwissen. Zitate nur, wenn sie wörtlich und eindeutig belegt sind – sonst indirekte Rede.',
    'ANACHRONISMEN: Rollentexte und Argumente enthalten nichts, was die Person zum Zeitpunkt des Spiels noch nicht wissen konnte (keine späteren Jahreszahlen oder Ereignisse).',
    'SPRACHE: Deutsch, altersgemäß für Klasse ' +
      meta.grade +
      '; Rollenkarten in der Du-Form. teacherNote: kurzer Hinweis für die Lehrkraft (Einstieg, Vorwissen, worauf in der Auswertung achten).'
  ]
    .filter(Boolean)
    .join('\n')
}

export const ROLLENSPIEL_SCHEMA = obj({
  titel: str('Titel des Rollenspiels'),
  vorpruefung: obj({
    geeignet: bool(),
    entscheidungssituation: str('Welche offene Entscheidung wird gespielt?'),
    handlungsspielraum: str('Welchen Spielraum hatten die Beteiligten?'),
    perspektiven: arr(str(), 'mindestens zwei gegensätzliche Perspektiven'),
    begruendung: str('Begründung in 2–3 Sätzen'),
    alternative: str('nur wenn nicht geeignet: passender Anlass oder andere Methode, sonst leer')
  }),
  szenario: obj({ titel: str(), datum: str(), jahr: int(), ort: str(), ausgangslage: str() }),
  rollen: arr(
    obj({
      name: str(),
      typ: enumOf(['historisch', 'typisiert']),
      gruppe: str(),
      amt: str(),
      lebensdaten: str(),
      rollenart: enumOf(['entscheidungstraeger', 'zeitgenosse', 'beobachtend', 'nachgeboren']),
      kurz: str(),
      vertiefung: str(),
      ziele: arr(str()),
      grenzen: arr(str()),
      fakten: arr(obj({ text: str(), beleg: str() })),
      argumente: arr(obj({ argument: str(), beleg: str() })),
      anspruch: int(),
      bildSuche: str()
    })
  ),
  moderation: obj({ bezeichnung: str(), aufgabe: str(), fragen: arr(str()) }),
  streitfragen: arr(obj({ frage: str(), optionen: arr(str()), historisch: str() })),
  ausgang: str(),
  urteilsfrage: str(),
  bilder: arr(obj({ beschreibung: str(), suche: str(), nachDemSpiel: bool() })),
  redemittel: arr(obj({ gruppe: str(), saetze: arr(str()) })),
  teacherNote: str()
})

export interface RollenAntwort {
  titel?: string
  vorpruefung?: {
    geeignet?: boolean
    entscheidungssituation?: string
    handlungsspielraum?: string
    perspektiven?: string[]
    begruendung?: string
    alternative?: string
  }
  szenario?: { titel?: string; datum?: string; jahr?: number; ort?: string; ausgangslage?: string }
  rollen?: Rolle[]
  moderation?: { bezeichnung?: string; aufgabe?: string; fragen?: string[] }
  streitfragen?: { frage?: string; optionen?: string[]; historisch?: string }[]
  ausgang?: string
  urteilsfrage?: string
  bilder?: { beschreibung?: string; suche?: string; nachDemSpiel?: boolean }[]
  redemittel?: { gruppe?: string; saetze?: string[] }[]
  teacherNote?: string
}

export interface Rolle {
  name?: string
  typ?: string
  gruppe?: string
  amt?: string
  lebensdaten?: string
  rollenart?: string
  kurz?: string
  vertiefung?: string
  ziele?: string[]
  grenzen?: string[]
  fakten?: { text?: string; beleg?: string }[]
  argumente?: { argument?: string; beleg?: string }[]
  anspruch?: number
  bildSuche?: string
}

// ---------- Prüfungen ----------

export interface Pruefung {
  name: string
  ok: boolean
  text: string
}

/** Option ohne eigenen Buchstaben der KI („A: …", „B) …") – die App setzt A–D selbst (Praxislauf 18.12.2026) */
export const optionText = (x: unknown): string => s(x).replace(/^\(?[A-D][):.]\s*/, '')

/** Jahreszahlen (vierstellig, 1000–2099) in einem Text */
const jahreIn = (t: string): number[] => [...t.matchAll(/(?<![\d.,])(1\d{3}|20\d{2})(?![\d.,])/g)].map((m) => Number(m[1]))

/** Anachronismen: Jahreszahlen nach dem Zeitpunkt des Spiels in Texten, die die Rolle spricht (Lebensdaten ausgenommen) */
export function anachronismen(d: RollenAntwort): string[] {
  const jahr = Number(d.szenario?.jahr)
  if (!jahr) return []
  const funde: string[] = []
  for (const r of d.rollen ?? []) {
    const texte = [s(r.kurz), s(r.vertiefung), ...(r.ziele ?? []).map(s), ...(r.grenzen ?? []).map(s), ...(r.argumente ?? []).map((a) => s(a.argument))]
    const spaeter = [...new Set(texte.flatMap(jahreIn).filter((j) => j > jahr))]
    if (spaeter.length) funde.push(`${s(r.name)}: nennt ${spaeter.join(', ')} – das liegt nach dem Spielzeitpunkt (${jahr}).`)
  }
  return funde
}

/** Prüft die KI-Antwort; liefert Probleme (für die Nachbesserung) und die Zeilen des Prüfberichts */
export function rollenspielPruefen(meta: WorksheetMeta, setup: RollenspielSetup, d: RollenAntwort): { probleme: string[]; pruefungen: Pruefung[] } {
  const r = setupVon({ rollenspiel: setup })
  const f = formatInfo(r.format)
  const probleme: string[] = []
  const pruefungen: Pruefung[] = []
  const rollen = d.rollen ?? []
  if (d.vorpruefung?.geeignet === false) return { probleme, pruefungen }

  // Sperre
  const sperren = rollen.map((x) => gesperrteRolle(s(x.name), s(x.amt))).filter((x): x is string => Boolean(x))
  const heikel = isSensitiveForRolePlay(`${meta.topic} ${meta.learningGoals}`)
  const taeter = heikel
    ? rollen.filter((x) => x.rollenart === 'entscheidungstraeger').map((x) => `„${s(x.name)}" ist bei diesem Thema als Entscheidungsträger nicht zulässig.`)
    : []
  probleme.push(...sperren, ...taeter)
  pruefungen.push({
    name: 'Rollensperre',
    ok: !sperren.length && !taeter.length,
    text:
      sperren.length || taeter.length
        ? [...sperren, ...taeter].join(' ')
        : `Keine gesperrte Rolle (Führungsfiguren/Täter totalitärer Regime, Täter- oder Opferrollen bei Verbrechen)${
            heikel ? '; heikles Thema – nur Beobachtende, Zeitgenossen, Nachgeborene' : ''
          }.`
  })

  // Rollen vollständig
  if (rollen.length !== r.anzahl) probleme.push(`Es sind ${rollen.length} Rollen – verlangt sind genau ${r.anzahl}.`)
  const namen = rollen.map((x) => s(x.name).toLowerCase())
  if (new Set(namen).size < namen.length) probleme.push('Zwei Rollen haben denselben Namen.')
  const luecken: string[] = []
  for (const x of rollen) {
    const n = s(x.name) || 'Rolle ohne Namen'
    if (!s(x.kurz)) luecken.push(`${n}: „Das Wichtigste" fehlt.`)
    if ((x.ziele ?? []).filter(s).length < 2) luecken.push(`${n}: weniger als 2 Ziele.`)
    if (r.format !== 'dialog' && !(x.grenzen ?? []).filter(s).length) luecken.push(`${n}: keine Grenze („darauf lässt du dich nicht ein").`)
    const fakten = (x.fakten ?? []).filter((y) => s(y.text))
    if (fakten.length < 2) luecken.push(`${n}: weniger als 2 Fakten im Infokasten.`)
    if (fakten.some((y) => !s(y.beleg))) luecken.push(`${n}: ein Fakt ohne Beleg.`)
    const arg = (x.argumente ?? []).filter((y) => s(y.argument))
    if (arg.length < 3) luecken.push(`${n}: weniger als 3 Argumente.`)
    if (arg.some((y) => !s(y.beleg))) luecken.push(`${n}: ein Argument ohne Beleg.`)
    if (x.typ === 'historisch' && !s(x.amt)) luecken.push(`${n}: Amt zum Zeitpunkt des Spiels fehlt.`)
  }
  probleme.push(...luecken)
  pruefungen.push({
    name: 'Belege auf den Karten',
    ok: !luecken.length,
    text: luecken.length ? luecken.join(' ') : 'Jede Rolle hat Ziele, Grenzen, Fakten und drei Argumente – alle mit Beleg.'
  })

  // Anspruch verteilt
  const stufen = new Set(rollen.map((x) => Math.min(3, Math.max(1, Number(x.anspruch) || 2))))
  pruefungen.push({
    name: 'Rollen nach Anspruch',
    ok: rollen.length < 3 || stufen.size >= 2,
    text: rollen.length < 3 || stufen.size >= 2 ? 'Die Rollen sind nach Anspruch gekennzeichnet (★–★★★).' : 'Alle Rollen haben denselben Anspruch.'
  })

  // Perspektiven / Konflikt
  const gruppen = new Set(rollen.map((x) => s(x.gruppe).toLowerCase()).filter(Boolean))
  if (rollen.length >= 2 && gruppen.size < 2) probleme.push('Alle Rollen gehören zu derselben Gruppe – es fehlen gegensätzliche Perspektiven.')

  // Streitfragen
  const fragen = d.streitfragen ?? []
  if (fragen.length < 3) probleme.push(`Nur ${fragen.length} Streitfragen – nötig sind mindestens 3.`)
  fragen.forEach((q, i) => {
    const o = (q.optionen ?? []).map(optionText).filter(Boolean)
    if (o.length !== 4) probleme.push(`Streitfrage ${i + 1}: ${o.length} statt 4 Optionen (A–D).`)
    if (new Set(o.map((x) => x.toLowerCase())).size < o.length) probleme.push(`Streitfrage ${i + 1}: zwei gleiche Optionen.`)
  })

  // Moderation
  if (f.moderation) {
    if (!s(d.moderation?.aufgabe)) probleme.push('Die Moderationskarte fehlt.')
    const m = `${s(d.moderation?.bezeichnung)} ${s(d.moderation?.aufgabe)}`
    const g = gesperrteRolle(m)
    if (g) probleme.push(`Moderation: ${g}`)
  }

  // Szenario und Ausgang
  if (!s(d.szenario?.ausgangslage)) probleme.push('Die Ausgangslage fehlt.')
  if (!Number(d.szenario?.jahr)) probleme.push('Das Jahr des Spiels (szenario.jahr) fehlt.')
  if (!s(d.ausgang)) probleme.push('Der tatsächliche Ausgang (für nach dem Spiel) fehlt.')

  // Anachronismen
  const ana = anachronismen(d)
  probleme.push(...ana)
  pruefungen.push({
    name: 'Anachronismen',
    ok: !ana.length,
    text: ana.length ? ana.join(' ') : 'Keine Jahreszahl nach dem Spielzeitpunkt in den Rollentexten.'
  })

  return { probleme, pruefungen }
}

/** Angaben für die zweite KI-Prüfung (Ämter, Lebensdaten, Zahlen, Ausgang) */
export function faktenAngaben(d: RollenAntwort): string[] {
  const zeit = [s(d.szenario?.datum), d.szenario?.jahr ? String(d.szenario.jahr) : ''].filter(Boolean).join(', ')
  return [
    ...(d.rollen ?? []).flatMap((r) =>
      r.typ === 'historisch'
        ? [
            `${s(r.name)}: Amt zum Zeitpunkt (${zeit}) = „${s(r.amt)}"${s(r.lebensdaten) ? `; Lebensdaten ${s(r.lebensdaten)}` : ''}`,
            ...(r.fakten ?? []).map((x) => `${s(r.name)} – Fakt: ${s(x.text)} (Beleg: ${s(x.beleg)})`)
          ]
        : (r.fakten ?? []).map((x) => `${s(r.name)} – Fakt: ${s(x.text)} (Beleg: ${s(x.beleg)})`)
    ),
    ...(d.streitfragen ?? []).map((q) => `Tatsächliches Ergebnis zu „${s(q.frage)}": ${s(q.historisch)}`),
    s(d.ausgang) ? `Ausgang: ${s(d.ausgang)}` : ''
  ].filter(Boolean)
}

// ---------- Mappe bauen ----------

const sterne = (n: number | undefined): string => '★'.repeat(Math.min(3, Math.max(1, Number(n) || 2)))

const liste = (xs: (string | undefined)[]): string =>
  xs
    .map(s)
    .filter(Boolean)
    .map((x) => `- ${x}`)
    .join('\n')

function text(title: string, body: string, extra: Partial<TextBlock> = {}): TextBlock {
  return { id: newId(), type: 'text', title, body, lineNumbers: false, source: '', glossary: [], ...extra }
}

function info(title: string, body: string, extra: Partial<InfoBoxBlock> = {}): InfoBoxBlock {
  return { id: newId(), type: 'infoBox', variant: 'wissen', title, body, ...extra } as InfoBoxBlock
}

function bild(beschreibung: string, suche: string, caption: string, extra: Partial<ImageBlock> = {}): ImageBlock {
  return { id: newId(), type: 'image', description: beschreibung, caption, widthPercent: 100, search: suche, original: true, ...extra }
}

function aufgabe(instruction: string, answer: TaskBlock['answer'], solution: string, operator: string, afb: 'I' | 'II' | 'III', minutes: number): TaskBlock {
  return {
    id: newId(),
    type: 'task',
    instruction,
    operator,
    afb,
    afbReason: 'Rollenspiel',
    socialForm: 'Rollenspiel',
    answer,
    parts: [],
    solution,
    points: 0,
    minutes
  }
}

function tabelle(headers: string[], rows: string[][], solutionRows: string[][]): TaskBlock['answer'] {
  return { ...emptyAnswer('tableFill'), headers, rows, solutionRows }
}

export interface RollenspielGebaut {
  bloecke: WsBlock[]
  titel: string
  pruefungen: Pruefung[]
  probleme: string[]
}

/** Die Mappe: Lehrkraftteil (nur Lösung), Ausgangslage, Ablauf, Rollenkarten, Bögen, „erst nach dem Spiel", Auswertung */
export function rollenspielBloecke(meta: WorksheetMeta, setup: RollenspielSetup, d: RollenAntwort): RollenspielGebaut {
  const r = setupVon({ rollenspiel: setup })
  const f = formatInfo(r.format)
  const { probleme, pruefungen } = rollenspielPruefen(meta, setup, d)
  const v = d.vorpruefung ?? {}
  const bloecke: WsBlock[] = []
  const titel = s(d.titel) || s(d.szenario?.titel) || `Rollenspiel: ${meta.topic}`

  // Vorprüfung (Lehrkraft)
  bloecke.push(
    info(
      'Für die Lehrkraft: Vorprüfung',
      [
        `**Entscheidungssituation:** ${s(v.entscheidungssituation) || '–'}`,
        `**Handlungsspielraum:** ${s(v.handlungsspielraum) || '–'}`,
        `**Perspektiven:** ${(v.perspektiven ?? []).map(s).filter(Boolean).join(' · ') || '–'}`,
        `**Begründung:** ${s(v.begruendung) || '–'}`
      ].join('\n\n'),
      { nurLoesung: true, variant: 'merke' }
    )
  )

  // Nicht geeignet: kein Spiel, sondern der Vorschlag
  if (v.geeignet === false) {
    bloecke.push(
      info(
        'Für dieses Thema kein Rollenspiel',
        `${s(v.begruendung)}\n\n**Vorschlag:** ${
          s(v.alternative) || 'Ein historiografisches Spiel (z. B. eine Redaktionssitzung oder Gedenkdebatte über das Ereignis) oder eine Quellenarbeit.'
        }`,
        { variant: 'merke' }
      )
    )
    pruefungen.unshift({ name: 'Vorprüfung', ok: false, text: `Nicht als Rollenspiel geeignet: ${s(v.begruendung)} Vorschlag: ${s(v.alternative)}` })
    bloecke.push(berichtTabelle(pruefungen))
    return { bloecke, titel, pruefungen, probleme: [] }
  }
  pruefungen.unshift({ name: 'Vorprüfung', ok: true, text: s(v.begruendung) || 'Offene Entscheidungssituation mit mehreren Perspektiven.' })

  const rollen = d.rollen ?? []
  const namen = rollen.map((x) => `${s(x.name)}${s(x.gruppe) ? ` (${s(x.gruppe)})` : ''}`)

  // Ausgangslage
  const sz = d.szenario ?? {}
  bloecke.push(
    text(s(sz.titel) || 'Ausgangslage', s(sz.ausgangslage), {
      ref: 'ausgangslage',
      source: [s(sz.ort), s(sz.datum)].filter(Boolean).join(', ')
        ? `Ausgangslage: ${[s(sz.ort), s(sz.datum)].filter(Boolean).join(', ')} (Darstellungstext)`
        : ''
    })
  )
  if (r.quellen) bloecke.push(text('Quellen', r.quellen, { ref: 'quellen', source: 'Von der Lehrkraft ausgewählt' }))
  const vorher = (d.bilder ?? []).filter((b) => s(b.suche) && !b.nachDemSpiel).slice(0, 2)
  const nachher = (d.bilder ?? []).filter((b) => s(b.suche) && b.nachDemSpiel).slice(0, 1)
  if (r.bilder !== false) for (const b of vorher) bloecke.push(bild(s(b.beschreibung), s(b.suche), s(b.beschreibung), { widthPercent: 70 }))

  // Ablauf (vom Programm)
  const ablauf: TableBlock = {
    id: newId(),
    type: 'table',
    title: `Ablauf: ${f.label} – ${f.ablaeufe.find((a) => a.value === r.ablauf)?.label ?? ''}`,
    headers: ['Schritt', 'Wer', 'Was ihr tut', 'Zeit'],
    rows: ablaufZeilen(f.value, r.ablauf, namen),
    pageBreakBefore: true
  } as TableBlock
  bloecke.push(ablauf)

  // Rollenkarten: Porträt links, Karte daneben; Argumentkarten zum Ausschneiden
  rollen.forEach((x, i) => {
    const mitBild = r.bilder !== false && x.typ === 'historisch' && Boolean(s(x.bildSuche))
    // Typisierte Figuren: Amt nur, wenn es mehr sagt als der Name (Praxislauf: „Ein gewählter Abgesandter … · Gewählter Abgesandter …")
    const amtNeu = s(x.amt) && !s(x.name).toLowerCase().includes(s(x.amt).toLowerCase().slice(0, 18)) ? s(x.amt) : ''
    const kopf = `${s(x.name)}${amtNeu ? ` · ${amtNeu}` : ''}${s(x.lebensdaten) ? ` (${s(x.lebensdaten)})` : ''}`
    // Jede Rolle auf eine eigene Seite (zum Austeilen)
    if (mitBild)
      bloecke.push(
        bild(`Porträt (Foto oder Gemälde) von ${s(x.name)}`, s(x.bildSuche).replace(/\s+(1\d{3}|20\d{2})$/, ''), kopf, {
          widthPercent: 28,
          side: 'left',
          pageBreakBefore: true
        } as Partial<ImageBlock>)
      )
    const fakten = (x.fakten ?? []).filter((y) => s(y.text)).map((y) => `${s(y.text)} *(${s(y.beleg)})*`)
    const argumente = (x.argumente ?? []).filter((y) => s(y.argument)).map((y) => `${s(y.argument)} *(Beleg: ${s(y.beleg)})*`)
    bloecke.push(
      info(
        `Rollenkarte: ${s(x.gruppe) || s(x.name)} ${sterne(x.anspruch)}`,
        [
          `**${kopf}**`,
          `**Das Wichtigste**\n${s(x.kurz)}`,
          `**Deine Ziele**\n${liste(x.ziele ?? [])}`,
          (x.grenzen ?? []).filter(s).length ? `**Darauf lässt du dich nicht ein**\n${liste(x.grenzen ?? [])}` : '',
          fakten.length ? `**Zahlen und Fakten**\n${liste(fakten)}` : '',
          // Argumentkarten auf der Rollenkarte (Praxislauf: als Hilfekarten landeten sie im Anhang „erst nehmen, wenn du nicht weiterkommst")
          argumente.length ? `**Deine Argumente – und worauf du dich stützt**\n${liste(argumente)}` : '',
          s(x.vertiefung) ? `**Vertiefung (wenn du mehr wissen willst)**\n${s(x.vertiefung)}` : ''
        ]
          .filter(Boolean)
          .join('\n\n'),
        { ref: `rolle${i + 1}`, ...(mitBild ? {} : { pageBreakBefore: true }) }
      )
    )
  })

  // Moderation
  if (f.moderation && d.moderation) {
    bloecke.push(
      info(
        `Moderationskarte: ${s(d.moderation.bezeichnung) || 'Spielleitung'}`,
        [`${s(d.moderation.aufgabe)}`, (d.moderation.fragen ?? []).filter(s).length ? `**Fragen und Impulse**\n${liste(d.moderation.fragen ?? [])}` : '']
          .filter(Boolean)
          .join('\n\n'),
        { ref: 'moderation', pageBreakBefore: true }
      )
    )
  }

  // Redemittel
  const red = (d.redemittel ?? []).filter((g) => s(g.gruppe) && (g.saetze ?? []).some(s))
  if (red.length)
    bloecke.push({
      id: newId(),
      type: 'scaffold',
      variant: 'satzanfaenge',
      title: 'Redemittel',
      items: red.map((g) => `**${s(g.gruppe)}:** ${(g.saetze ?? []).map(s).filter(Boolean).join(' · ')}`)
    } as ScaffoldBlock)

  // Ergebnisbogen offen + A–D
  const fragen = (d.streitfragen ?? []).filter((q) => s(q.frage))
  const bogenName = f.value === 'konferenz' ? 'Verhandlungsbogen' : f.value === 'dialog' ? 'Gesprächsbogen' : 'Ergebnisbogen'
  const loesung = fragen.map((q) => [s(q.frage), `Offen – historisch: ${s(q.historisch)}`])
  const offen = aufgabe(
    `**${bogenName} (offen).** ${
      f.value === 'konferenz'
        ? 'Formuliert eure Vereinbarungen wie in einem Vertrag (z. B. „Artikel 1: …").'
        : 'Haltet zu jeder Streitfrage fest, worauf ihr euch geeinigt habt – oder warum nicht.'
    }`,
    {
      ...tabelle(
        ['Streitfrage', f.value === 'konferenz' ? 'Eure Vereinbarung' : 'Ergebnis'],
        fragen.map((q) => [s(q.frage), '']),
        loesung
      ),
      colWidths: [34, 66],
      colWidthsVonHand: true
    },
    `Offen – maßgeblich ist, ob die Vereinbarungen zu den Rollen passen und begründet sind. Historisch:\n${fragen
      .map((q, i) => `${i + 1}. ${s(q.historisch)}`)
      .join('\n')}`,
    'formuliere',
    'II',
    20
  )
  offen.pageBreakBefore = true
  // A–D als Teilaufgaben zum Ankreuzen (Praxislauf: in Tabellenzellen liefen die Optionen ohne Umbruch ineinander)
  const ad = aufgabe(
    `**${bogenName} (mit Auswahl, vereinfacht).** Einigt euch je Streitfrage auf eine Lösung und kreuzt sie an. Begründet eure Wahl in der Verhandlung.`,
    emptyAnswer('none'),
    `Offen – historisch:\n${fragen.map((q, i) => `${i + 1}. ${s(q.historisch)}`).join('\n')}`,
    'entscheide',
    'II',
    20
  )
  ad.parts = fragen.map((q) => ({
    id: newId(),
    instruction: s(q.frage),
    answer: { ...emptyAnswer('multipleChoice'), options: (q.optionen ?? []).map(optionText).filter(Boolean).slice(0, 4), correct: [] },
    solution: `Offen – historisch: ${s(q.historisch)}`
  }))
  ad.pageBreakBefore = true
  bloecke.push(offen, ad)

  // Beobachtungsbogen
  bloecke.push(
    aufgabe(
      '**Beobachtungsbogen.** Wer gerade nicht spielt, beobachtet: Notiert zu jeder Rolle das stärkste Argument und ob es belegt war.',
      tabelle(
        ['Rolle', 'Stärkstes Argument', 'Belegt? (ja/nein, womit)', 'Eure Frage an die Rolle'],
        namen.map((n) => [n, '', '', '']),
        namen.map((n) => [n, '', '', ''])
      ),
      'Offen.',
      'beobachte',
      'II',
      20
    )
  )

  // Erst nach dem Spiel
  bloecke.push(
    info('Erst nach dem Spiel austeilen: So ist es tatsächlich ausgegangen', s(d.ausgang), { ref: 'ausgang', pageBreakBefore: true, variant: 'merke' })
  )
  if (r.bilder !== false)
    for (const b of nachher) bloecke.push(bild(s(b.beschreibung), s(b.suche), `${s(b.beschreibung)} – erst nach dem Spiel zeigen`, { widthPercent: 70 }))

  // Auswertung: Rolle ablegen, Vergleich, Faktencheck, Urteil
  bloecke.push(
    aufgabe(
      '**Rolle ablegen.** Nehmt euer Namensschild ab. Sagt reihum: „Ich bin nicht mehr …, sondern …". Beschreibt dann in zwei Sätzen, was euch an eurer Rolle schwergefallen ist.',
      { ...emptyAnswer('lines'), count: 3 },
      'Offen – Ziel ist die Distanz zur Rolle (Entrollung).',
      'beschreibe',
      'I',
      5
    ),
    aufgabe(
      'Vergleicht euer Ergebnis mit dem tatsächlichen Ausgang (Karte „So ist es tatsächlich ausgegangen"). Wo weicht es ab? Erklärt, warum die Beteiligten damals anders entschieden haben.',
      { ...emptyAnswer('lines'), count: 6 },
      `Abgleich mit: ${s(d.ausgang)}`,
      'vergleiche',
      'II',
      10
    ),
    aufgabe(
      '**Faktencheck.** Welche Aussagen im Spiel waren durch eure Rollenkarten belegt? Welche waren erfunden oder mit heutigem Wissen begründet?',
      { ...emptyAnswer('lines'), count: 5 },
      'Offen – belegt sind die Angaben unter „Zahlen und Fakten" und auf den Argumentkarten; alles Weitere ist zu prüfen.',
      'überprüfe',
      'II',
      10
    ),
    aufgabe(
      `**Urteil – ohne Rolle.** ${
        s(d.urteilsfrage) || 'Wie beurteilt ihr das Ergebnis aus heutiger Sicht?'
      } Unterscheidet ein Sachurteil (damalige Lage) von eurem Werturteil (heutige Maßstäbe).`,
      { ...emptyAnswer('lines'), count: 8 },
      'Offen – Sach- und Werturteil getrennt, begründet mit Fakten aus dem Material.',
      'beurteile',
      'III',
      15
    )
  )

  // Prüfbericht (nur Lehrkraft)
  bloecke.push(berichtTabelle(pruefungen))
  return { bloecke, titel, pruefungen, probleme }
}

export function berichtTabelle(pruefungen: Pruefung[]): TableBlock {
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
