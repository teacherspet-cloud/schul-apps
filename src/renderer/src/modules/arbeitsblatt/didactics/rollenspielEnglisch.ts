/**
 * Rollenspiel Englisch auf Papier (18.12.2026, Etappe 3; abgestimmt per Multiple Choice, Gedächtnis
 * „Escape/Rollenspiel EN+GE 18.12.2026").
 *
 * Anders als in Geschichte bekommen die Lernenden KEINE fertigen Rollen: Die Karte gibt nur einen Kern (Name, Alter,
 * Lage, Ziel). Die Lernenden entwickeln die Rolle selbst weiter:
 *  - Role on the wall / Profilbogen: außen, was andere sehen und wissen; innen, was die Figur denkt, fühlt, will.
 *  - Hot seating: Die Gruppe befragt die Figur; Antworten nur aus der Rolle – so wächst die Figur.
 *  - Wendungskarten (plot twists), die mitten im Spiel gezogen werden: Spontanes Reagieren statt Ablesen.
 *  - Redemittel in drei Stufen: erste Zeilen → Satzanfänge → Stichwörter (jede Person wählt ihre Stufe).
 * Anlässe: Alltag, Konflikt/Problemlösen, Figuren aus Lektüre/Unit, Simulation (z. B. Interview, Planungsrunde).
 * Rückmeldung: Beobachtungsbogen (Mitlernende), Can-do-Selbsteinschätzung, Bewertungsraster der Lehrkraft nach den
 * Dimensionen dialogischen Sprechens der KMK-Bildungsstandards (Aufgabenerfüllung, Interaktion, sprachliche Mittel,
 * Aussprache/Flüssigkeit). Keine Aufnahme.
 *
 * Sprache: Spielinhalte immer Englisch; Arbeitsanweisungen in Klasse 5/6 Deutsch, ab Klasse 7 Englisch.
 * Grenzen: keine realen lebenden Personen in erfundenen Lagen, keine Klischees über Länder oder Gruppen, keine Rollen,
 * die jemanden bloßstellen; bei heiklen Themen (Mobbing, Ausgrenzung) spielt niemand Opfer oder Täter – nur Zeugen,
 * Freundinnen und Freunde, Eltern, Lehrkräfte, Streitschlichtung.
 */
import { arr, enumOf, int, obj, str } from '../../../shared/aiSchema'
import { newId } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { InfoBoxBlock, PhrasesBlock, RollenspielSetup, TableBlock, TaskBlock, TextBlock, WorksheetMeta, WsBlock } from '../model/types'
import { berichtTabelle, type Pruefung } from './rollenspiel'
import { isSensitiveForRolePlay } from './rolePlay'
import { steckbriefPrompt } from '../generation/lektuereRecherche'

const s = (x: unknown): string => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '')

export type EnAnlass = 'alltag' | 'konflikt' | 'lektuere' | 'simulation'

export const EN_ANLAESSE: { value: EnAnlass; label: string; beschreibung: string; prompt: string }[] = [
  {
    value: 'alltag',
    label: 'Alltag',
    beschreibung: 'Einkaufen, Verabreden, Wegbeschreibung, Arztbesuch – Situationen, die man wirklich braucht.',
    prompt:
      'ANLASS: Alltagssituation (z. B. einkaufen, sich verabreden, nach dem Weg fragen, im Restaurant, beim Arzt, in der Gastfamilie). Jede Rolle hat ein eigenes, leicht anderes Ziel, sodass verhandelt werden muss.'
  },
  {
    value: 'konflikt',
    label: 'Konflikt / Problem lösen',
    beschreibung: 'Ein Streit oder Problem, für das die Rollen gemeinsam eine Lösung finden müssen.',
    prompt:
      'ANLASS: Konflikt oder Problem, das die Rollen gemeinsam lösen müssen (z. B. Streit um eine Party, ein verlorenes Handy, eine Klassenfahrt planen, Ärger in der WG). Die Ziele der Rollen widersprechen sich teilweise; ein Kompromiss ist möglich, aber nicht vorgegeben.'
  },
  {
    value: 'lektuere',
    label: 'Figuren aus Lektüre / Unit',
    beschreibung: 'Figuren aus der Lektüre oder dem Lehrbuchtext in einer neuen Szene, die im Text fehlt.',
    prompt:
      'ANLASS: Figuren aus der Lektüre bzw. dem Unit-Text (Namen nennt die Lehrkraft unter „Rollen"; sonst bekannte Lehrbuchfiguren passend zum Thema) in einer NEUEN Szene, die im Text nicht vorkommt (vorher, nachher, eine Lücke im Text). Bekannte Eigenschaften und Beziehungen der Figuren bleiben erhalten; nichts widerspricht dem Text.'
  },
  {
    value: 'simulation',
    label: 'Simulation',
    beschreibung: 'Interview, Planungsrunde, Bewerbung, Talkshow – ein „echtes" Format mit klaren Aufgaben.',
    prompt:
      'ANLASS: Simulation eines echten Formats (z. B. Bewerbungsgespräch für einen Ferienjob, Radiointerview, Planungsrunde des Schülerrats, Talkshow, Kundengespräch). Die Rollen haben klare Aufgaben im Format und eigene Interessen.'
  }
]

export const enAnlass = (a: string | undefined): (typeof EN_ANLAESSE)[number] => EN_ANLAESSE.find((x) => x.value === a) ?? EN_ANLAESSE[0]

/**
 * Deutsch (18.12.2026, abgestimmt „szenisch zur Lektüre"): szenisches Interpretieren nach Scheller – Rollenbiografie in
 * Ich-Form, heißer Stuhl, dann eines von drei Spielformaten. Immer mit Lektürefiguren und recherchiertem Steckbrief.
 */
export type DeFormat = 'leerstelle' | 'gericht' | 'talkshow'
export const DE_FORMATE: { value: DeFormat; label: string; beschreibung: string; prompt: string }[] = [
  {
    value: 'leerstelle',
    label: 'Rollengespräch zu einer Leerstelle',
    beschreibung: 'Ein Gespräch, das im Text fehlt oder nur angedeutet ist – die Figuren handeln es aus.',
    prompt:
      'FORMAT: Rollengespräch zu einer LEERSTELLE des Textes – ein Gespräch, das im Werk nicht ausgeführt ist (zwischen zwei Kapiteln, hinter einer Tür, ein Brief, der beantwortet wird). Die Figuren haben verschiedene Ziele; das Gespräch muss zu dem passen, was danach im Text bis zur Stelle geschieht.'
  },
  {
    value: 'gericht',
    label: 'Figurengericht',
    beschreibung: 'Eine Figur steht vor Gericht (z. B. „Ist … schuld?"); Anklage, Verteidigung und Figuren als Zeugen.',
    prompt:
      'FORMAT: FIGURENGERICHT zu einer Streitfrage des Werks (z. B. „Trägt … Schuld an …?"). Rollen: die angeklagte Figur, Figuren des Werks als Zeuginnen und Zeugen, dazu Anklage und Verteidigung (Lernende, keine Werkfiguren – rolle als Funktion). Alle Aussagen der Figuren stützen sich auf den Text; das Urteil fällt die Klasse.'
  },
  {
    value: 'talkshow',
    label: 'Talkshow mit Figuren',
    beschreibung: 'Figuren sitzen in einer Talkshow und streiten über eine Frage des Werks; eine Moderation leitet.',
    prompt:
      'FORMAT: TALKSHOW, in der Figuren des Werks zu einer Streitfrage des Werks sprechen (aus ihrer Sicht zum Zeitpunkt der Stelle). Eine Rolle ist die Moderation (keine Werkfigur), die die Figuren mit Fragen aus dem Text herausfordert.'
  }
]
export const deFormat = (f: string | undefined): (typeof DE_FORMATE)[number] => DE_FORMATE.find((x) => x.value === f) ?? DE_FORMATE[0]

export const STANDARD_ROLLENSPIEL_DE: RollenspielSetup = { format: 'dialog', anlassArt: 'lektuere', deFormat: 'leerstelle', anzahl: 3, bilder: false }

export const istDeutschRollenspiel = (meta: Pick<WorksheetMeta, 'subjectId'>): boolean => meta.subjectId === 'deutsch'

/** Mit Lektürefiguren (Recherche + bestätigter Steckbrief): Deutsch immer, Englisch beim Anlass „Lektüre" */
export const mitLektuere = (meta: Pick<WorksheetMeta, 'subjectId' | 'rollenspiel'>): boolean =>
  istDeutschRollenspiel(meta) || meta.rollenspiel?.anlassArt === 'lektuere'

export const STANDARD_ROLLENSPIEL_EN: RollenspielSetup = { format: 'dialog', anlassArt: 'alltag', anzahl: 3, bilder: false }

export function setupEnglisch(meta: Pick<WorksheetMeta, 'rollenspiel'>): RollenspielSetup & { anlassArt: EnAnlass; anzahl: number } {
  const r = { ...STANDARD_ROLLENSPIEL_EN, ...meta.rollenspiel }
  return { ...r, anlassArt: enAnlass(r.anlassArt).value, anzahl: Math.min(5, Math.max(2, Number(r.anzahl) || 3)) }
}

/** Arbeitsanweisungen ab Klasse 7 auf Englisch (abgestimmt) */
export const anweisungEnglisch = (meta: Pick<WorksheetMeta, 'grade'> & Partial<Pick<WorksheetMeta, 'subjectId'>>): boolean =>
  meta.subjectId !== 'deutsch' && Number(meta.grade) >= 7

// ---------- KI-Auftrag ----------

export function englischRegeln(meta: WorksheetMeta, setup: RollenspielSetup): string {
  if (istDeutschRollenspiel(meta)) return deutschRegeln(meta, setup)
  const r = setupEnglisch({ rollenspiel: setup })
  const a = enAnlass(r.anlassArt)
  const en = anweisungEnglisch(meta)
  const heikel =
    isSensitiveForRolePlay(`${meta.topic} ${meta.learningGoals}`) ||
    /bully|mobbing|ausgrenz|exclu|racis|rassis|diskrimin/i.test(`${meta.topic} ${meta.learningGoals}`)
  return [
    `AUFGABE: Erstelle ein ROLLENSPIEL für den Englischunterricht, Klasse ${meta.grade}${meta.cefrLevel ? `, Niveau ${meta.cefrLevel}` : ''}, zum Thema „${
      meta.topic
    }". Gespielt wird in Gruppen zu ${r.anzahl} Personen; alle Gruppen spielen gleichzeitig, danach spielen einzelne Gruppen vor.`,
    'GRUNDHALTUNG (Fremdsprachendidaktik): Die Lernenden ENTWICKELN IHRE ROLLEN SELBST WEITER. Du gibst je Rolle nur einen KERN (Name, Alter, Lage, Ziel) und gute Fragen – keine fertigen Dialoge, keine ausformulierten Persönlichkeiten. Das Gespräch ist ein echter Austausch mit Informationslücke: Jede Rolle weiß etwas oder will etwas, das die anderen nicht wissen.',
    a.prompt,
    r.anlassArt === 'lektuere' && r.lektuere?.steckbrief ? steckbriefPrompt(r.lektuere) : '',
    r.anlass ? `SITUATION (Vorgabe der Lehrkraft, übernehmen): ${r.anlass}` : '',
    r.rollen ? `ROLLEN (Wunsch der Lehrkraft, übernehmen): ${r.rollen}` : '',
    `ROLLEN (Feld rollen): GENAU ${r.anzahl}. Je Rolle:`,
    '- name (englischer Vorname, bei Lektüre der Figurenname), alter (Zahl oder leer), wer: EIN Satz, wer die Person ist („a shop assistant who has just started the job").',
    '- lage: 2–3 kurze Sätze in der Du-Form („You …") – was die Person gerade erlebt hat oder braucht. ziel: EIN überprüfbarer Satz („You want to … by the end of the conversation."). geheimnis: eine Information, die nur diese Rolle kennt und die das Gespräch verändert, wenn sie herauskommt (oder leer).',
    '- profil: 3 Fragen an die Figur, die nur die spielende Person beantworten kann und die die Rolle für DIESE Situation weiterentwickeln („Why is this so important to you?", „Who are you worried about?"). Keine allgemeinen Steckbrieffragen wie Lieblingsfarbe.',
    '- hotseat: 4 Fragen, die die Gruppe der Figur beim Hot Seating stellt (offene Fragen, die zum Erzählen bringen; enden mit „?").',
    '- anspruch: 1 (leicht, viel Hilfe im Ziel), 2 (mittel), 3 (anspruchsvoll, z. B. vermitteln oder überzeugen). Verteile die Stufen.',
    r.anlassArt === 'lektuere'
      ? '- belege: 2–3 Angaben aus dem Steckbrief dieser Figur, ins einfache ENGLISCH übertragen, mit Fundstelle in Klammern wie im Steckbrief („He was sent to Camp Green Lake for 18 months. (Q1)").'
      : '- belege: leer.',
    'SITUATION (Feld situation): titel, ort, ausgangslage (für alle gleich, 40–90 Wörter, Gegenwart: Wer trifft sich wo, was ist das Problem – ohne Lösung), aufgabe (was am Ende des Gesprächs feststehen muss, z. B. „Agree on a present and a price.").',
    'WENDUNGEN (Feld wendungen): genau 4 Plot-Twist-Karten, die mitten im Spiel gezogen werden („Your phone rings: your mum says you have to be home by six."). Jede verändert die Lage, macht das Gespräch aber nicht unmöglich.',
    'REDEMITTEL IN DREI STUFEN (Feld redemittel): 4–5 Sprachhandlungen passend zur Situation (z. B. „Making suggestions", „Disagreeing politely", „Finding a compromise", „Asking for details"). Je Sprachhandlung: zeilen = 2 vollständige Beispielsätze (Stufe 1, viel Hilfe), anfaenge = 3 Satzanfänge, die offen enden („Why don\'t we …", Stufe 2), stichwoerter = 3–4 Stichwörter oder Wendungen mit 1–3 Wörtern („compromise", „fair deal", Stufe 3).',
    `WORTSCHATZ (Feld wortschatz): 6–10 Wörter oder Wendungen, die die Situation braucht und die neu sein könnten; erklaerung = ${
      en ? 'kurze einfache englische Erklärung' : 'deutsche Bedeutung'
    }.`,
    'CAN-DO (Feld cando): 4 Aussagen zur Selbsteinschätzung, je beginnend mit „I can …", passend zu Situation und Sprachhandlungen.',
    `SPRACHE: Alles, was gespielt oder gesprochen wird (situation, rollen, wendungen, redemittel, hotseat, profil, cando), auf ENGLISCH, einfach und ${
      Number(meta.grade) <= 6 ? 'kurz (Sätze mit höchstens 12 Wörtern, Wortschatz der Klassen 5/6)' : `passend zu Klasse ${meta.grade}`
    }. Nur Strukturen und Wortschatz, die die Klasse kennt; das Thema „${meta.topic}" soll im Gespräch gebraucht werden.`,
    'GRENZEN: Keine realen lebenden Personen in erfundenen Lagen (Prominente nur, wenn die Lehrkraft es verlangt, dann respektvoll). Keine Klischees über Länder, Herkunft, Geschlecht oder Aussehen. Keine Rolle, die jemanden bloßstellt oder lächerlich macht.',
    heikel
      ? 'HEIKLES THEMA (z. B. Mobbing, Ausgrenzung, Diskriminierung): Niemand spielt Opfer oder Täter. Rollen sind Zeugen, Freundinnen und Freunde, Eltern, Lehrkräfte, Streitschlichtung oder Beratung; gespielt wird, wie man hilft und handelt.'
      : '',
    `teacherNote: kurzer Hinweis für die Lehrkraft (${en ? 'auf Deutsch' : 'auf Deutsch'}: Einstieg, Wortschatz vorentlasten, worauf beim Vorspielen achten).`
  ]
    .filter(Boolean)
    .join('\n')
}

/** Deutsch: szenisches Interpretieren mit Lektürefiguren (Scheller), alles auf Deutsch */
export function deutschRegeln(meta: WorksheetMeta, setup: RollenspielSetup): string {
  const r = setupEnglisch({ rollenspiel: setup })
  const f = deFormat(r.deFormat)
  return [
    `AUFGABE: Erstelle ein ROLLENSPIEL (szenisches Interpretieren) für den Deutschunterricht, Klasse ${meta.grade}, zum Thema „${meta.topic}". Gespielt wird in Gruppen zu ${r.anzahl} Personen; alle Gruppen spielen gleichzeitig, danach spielen einzelne Gruppen vor.`,
    'GRUNDHALTUNG (Literaturdidaktik, szenische Interpretation nach Scheller): Die Lernenden fühlen sich in Figuren ein, um den Text zu verstehen – Haltungen, Motive, Beziehungen. Jede Aussage im Spiel muss sich am Text messen lassen: „steht im Text", „aus dem Text erschlossen" oder „erfunden, passt aber". Du gibst je Rolle einen KERN und gute Fragen; die Lernenden schreiben die Rollenbiografie selbst.',
    f.prompt,
    r.lektuere?.steckbrief ? steckbriefPrompt(r.lektuere) : '',
    r.anlass ? `SITUATION (Vorgabe der Lehrkraft, übernehmen): ${r.anlass}` : '',
    `ROLLEN (Feld rollen): GENAU ${r.anzahl}. Je Rolle:`,
    '- name: Name wie im Werk (bei Anklage/Verteidigung/Moderation die Funktion), alter (wenn bekannt, sonst leer), wer: EIN Satz, wer die Figur zu diesem Zeitpunkt ist.',
    '- lage: 2–3 Sätze in der Du-Form – was die Figur bis zur Stelle erlebt hat und wie es ihr gerade geht (nur Belegtes und Erschlossenes). ziel: EIN Satz, was die Figur in diesem Gespräch erreichen will. geheimnis: was nur diese Figur weiß (aus dem Text) oder leer.',
    '- profil: 3 Leitfragen für die Rollenbiografie in Ich-Form, die die Figur in DIESER Lage weiterdenken lassen („Was fürchtest du, wenn … erfährt, dass …?"). Keine Fragen, deren Antwort erst nach der Stelle im Text steht.',
    '- hotseat: 4 offene Fragen an die Figur für den heißen Stuhl (enden mit „?"), die zum Text zurückführen.',
    '- belege: 2–3 Angaben aus dem Steckbrief dieser Figur mit Fundstelle (Anklage/Verteidigung/Moderation: die wichtigsten Belege zur Streitfrage).',
    '- anspruch: 1 (leicht), 2 (mittel), 3 (anspruchsvoll). Verteile die Stufen.',
    'SITUATION (Feld situation): titel, ort (im Werk), ausgangslage (für alle gleich, 60–120 Wörter, Gegenwart: wann im Werk, wer trifft sich, worum geht es – ohne Lösung), aufgabe (was am Ende feststehen muss).',
    'WENDUNGEN (Feld wendungen): genau 4 Ereigniskarten, die mitten im Spiel gezogen werden – sie müssen zum Werk passen (keine Handlung nach der Stelle).',
    'REDEMITTEL IN DREI STUFEN (Feld redemittel): 4–5 Gesprächshandlungen (z. B. „Sich rechtfertigen", „Vorwürfe machen", „Mit dem Text belegen", „Widersprechen", „Einlenken"). zeilen = 2 Beispielsätze im Ton der Figuren, anfaenge = 3 Satzanfänge, die offen enden, stichwoerter = 3–4 Stichwörter (1–3 Wörter).',
    'WORTSCHATZ (Feld wortschatz): leer.',
    'CAN-DO (Feld cando): 4 Aussagen zur Selbsteinschätzung, je beginnend mit „Ich kann …" (z. B. „Ich kann meine Figur mit Textstellen begründen.").',
    'SPRACHE: Deutsch, altersgemäß. Keine längeren wörtlichen Zitate aus dem Werk (höchstens ein kurzer Satz, mit Fundstelle).',
    'GRENZEN: Keine Rolle, die jemanden bloßstellt; bei Gewalt oder Missbrauch im Werk wird nicht die Tat gespielt, sondern das Gespräch darüber.',
    'teacherNote: kurzer Hinweis für die Lehrkraft (Einstieg, Textkenntnis bis zur Stelle sichern, worauf beim Auswerten achten).'
  ]
    .filter(Boolean)
    .join('\n')
}

/** Belege für die Rollenkarte: nur echte Angaben mit Fundstelle (L oder Q-Nummer), nie Sätze über fehlende Quellen (Praxislauf) */
export function belegeMitQuelle(belege: string[] | undefined): string[] {
  return (belege ?? []).map(s).filter((b) => /\((L|Q\d+)\b/.test(b) && !/Quellen?\b.*\b(nicht|keine)|sources?\b.*\b(not|no)\b|Zeitpunkt unklar/i.test(b))
}

/** Aussagen des Rollenspiels für die Treue-Prüfung gegen den Steckbrief */
export function rollenAussagen(d: EnAntwort): string[] {
  return [
    s(d.situation?.ausgangslage),
    ...(d.rollen ?? []).flatMap((x) => [s(x.wer), s(x.lage), s(x.geheimnis)].filter(Boolean).map((t) => `${s(x.name)}: ${t}`)),
    ...(d.wendungen ?? []).map(s)
  ].filter(Boolean)
}

export const ROLLENSPIEL_EN_SCHEMA = obj({
  titel: str('Titel (englisch)'),
  situation: obj({ titel: str(), ort: str(), ausgangslage: str(), aufgabe: str() }),
  rollen: arr(
    obj({
      name: str(),
      alter: str(),
      wer: str(),
      lage: str(),
      ziel: str(),
      geheimnis: str(),
      profil: arr(str()),
      hotseat: arr(str()),
      belege: arr(str()),
      anspruch: int()
    })
  ),
  wendungen: arr(str()),
  redemittel: arr(obj({ funktion: str(), zeilen: arr(str()), anfaenge: arr(str()), stichwoerter: arr(str()) })),
  wortschatz: arr(obj({ wort: str(), erklaerung: str() })),
  cando: arr(str()),
  stufe: enumOf(['A1', 'A2', 'B1', 'B2']),
  teacherNote: str()
})

export interface EnRolle {
  name?: string
  alter?: string
  wer?: string
  lage?: string
  ziel?: string
  geheimnis?: string
  profil?: string[]
  hotseat?: string[]
  belege?: string[]
  anspruch?: number
}

export interface EnAntwort {
  titel?: string
  situation?: { titel?: string; ort?: string; ausgangslage?: string; aufgabe?: string }
  rollen?: EnRolle[]
  wendungen?: string[]
  redemittel?: { funktion?: string; zeilen?: string[]; anfaenge?: string[]; stichwoerter?: string[] }[]
  wortschatz?: { wort?: string; erklaerung?: string }[]
  cando?: string[]
  stufe?: string
  teacherNote?: string
}

// ---------- Prüfungen ----------

const DEUTSCH = ['und', 'der', 'das', 'ist', 'nicht', 'ich', 'du', 'mit', 'auf', 'eine', 'einen', 'sich', 'wir', 'dein', 'deine', 'oder', 'aber', 'für', 'wenn']

/** Deutsch im englischen Spieltext? (mindestens drei verschiedene deutsche Funktionswörter) */
export function klingtDeutsch(t: string): boolean {
  const w = new Set(
    t
      .toLowerCase()
      .split(/[^a-zäöüß]+/)
      .filter(Boolean)
  )
  return DEUTSCH.filter((x) => w.has(x)).length >= 3 || /[äöüß]/i.test(t)
}

const saetze = (t: string): string[] =>
  t
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter((x) => /\w/.test(x))

export function englischPruefen(meta: WorksheetMeta, setup: RollenspielSetup, d: EnAntwort): { probleme: string[]; pruefungen: Pruefung[] } {
  const r = setupEnglisch({ rollenspiel: setup })
  const probleme: string[] = []
  const pruefungen: Pruefung[] = []
  const rollen = d.rollen ?? []
  if (rollen.length !== r.anzahl) probleme.push(`Es sind ${rollen.length} Rollen statt genau ${r.anzahl}.`)
  rollen.forEach((x, i) => {
    const n = s(x.name) || `Rolle ${i + 1}`
    if (!s(x.ziel)) probleme.push(`${n}: Das Ziel fehlt.`)
    if ((x.hotseat ?? []).filter((q) => s(q).endsWith('?')).length < 3) probleme.push(`${n}: Es braucht mindestens 3 Hot-Seating-Fragen, die mit „?" enden.`)
    if ((x.profil ?? []).filter(s).length < 2) probleme.push(`${n}: Es braucht mindestens 2 Profilfragen zum Weiterentwickeln der Rolle.`)
  })
  const ziele = rollen.map((x) => s(x.ziel).toLowerCase()).filter(Boolean)
  if (new Set(ziele).size < ziele.length) probleme.push('Zwei Rollen haben dasselbe Ziel – dann gibt es nichts auszuhandeln.')
  const sit = d.situation ?? {}
  if (!s(sit.ausgangslage)) probleme.push('Die Ausgangslage fehlt.')
  if (!s(sit.aufgabe)) probleme.push('Die Aufgabe (was am Ende feststehen muss) fehlt.')
  if ((d.wendungen ?? []).filter(s).length < 3) probleme.push('Es braucht mindestens 3 Wendungskarten.')
  const red = (d.redemittel ?? []).filter((g) => s(g.funktion))
  if (red.length < 3) probleme.push('Es braucht mindestens 3 Sprachhandlungen mit Redemitteln.')
  for (const g of red) {
    const f = s(g.funktion)
    if (!(g.zeilen ?? []).some(s) || !(g.anfaenge ?? []).some(s) || !(g.stichwoerter ?? []).some(s))
      probleme.push(`Redemittel „${f}": Es fehlt eine der drei Stufen (Beispielsätze, Satzanfänge, Stichwörter).`)
    const lang = (g.stichwoerter ?? []).map(s).filter((w) => w.split(/\s+/).length > 4)
    if (lang.length) probleme.push(`Redemittel „${f}": Stichwörter sind zu lang (${lang.join('; ')}) – höchstens drei Wörter.`)
    const fertig = (g.anfaenge ?? []).map(s).filter((w) => /[.!?]$/.test(w))
    if (fertig.length) probleme.push(`Redemittel „${f}": Satzanfänge sind ganze Sätze (${fertig.join('; ')}) – sie sollen offen enden („…").`)
  }
  const cando = (d.cando ?? []).map(s).filter(Boolean)
  const deutschFach = istDeutschRollenspiel(meta)
  if (cando.length < 3 || cando.some((c) => !(deutschFach ? /^Ich kann\b/i : /^I can\b/i).test(c)))
    probleme.push(`Die Can-do-Aussagen müssen mit „${deutschFach ? 'Ich kann' : 'I can'} …" beginnen (mindestens 3).`)

  // Lektüre: Rollen sind Figuren aus dem bestätigten Steckbrief (bzw. Funktionen wie Anklage/Moderation)
  const sb = mitLektuere(meta) ? r.lektuere?.steckbrief : undefined
  if (sb) {
    const bekannt = sb.figuren.map((f) => f.name.toLowerCase())
    const passt = (n: string): boolean => {
      const w = n
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((x) => x.length > 2)
      return bekannt.some((b) => w.some((x) => b.includes(x)))
    }
    const funktion = /anklage|verteidig|moderat|richter|staatsanw|prosecut|defen|host|judge|erzähl|reporter|narrator|interview/i
    const fremd = rollen.map((x) => s(x.name)).filter((n) => n && !passt(n) && !funktion.test(n))
    if (fremd.length) probleme.push(`Figuren nicht im Steckbrief: ${fremd.join(', ')} – nur Figuren aus dem bestätigten Steckbrief verwenden.`)
    const ohneBeleg = rollen.filter((x) => !funktion.test(s(x.name)) && !belegeMitQuelle(x.belege).length).map((x) => s(x.name))
    if (ohneBeleg.length) probleme.push(`Ohne Textbelege: ${ohneBeleg.join(', ')} – je Figur 2–3 Belege aus dem Steckbrief.`)
    pruefungen.push({
      name: 'Figuren aus dem Steckbrief',
      ok: !fremd.length && !ohneBeleg.length,
      text:
        fremd.length || ohneBeleg.length
          ? [fremd.length ? `fremd: ${fremd.join(', ')}` : '', ohneBeleg.length ? `ohne Belege: ${ohneBeleg.join(', ')}` : ''].filter(Boolean).join('; ')
          : `Alle Rollen stammen aus dem Steckbrief und tragen Textbelege.`
    })
  }

  // Sprache: alles Gespielte auf Englisch
  const spieltexte = [
    s(sit.ausgangslage),
    s(sit.aufgabe),
    ...rollen.flatMap((x) => [s(x.lage), s(x.ziel), s(x.geheimnis), ...(x.profil ?? []).map(s), ...(x.hotseat ?? []).map(s)]),
    ...(d.wendungen ?? []).map(s),
    ...red.flatMap((g) => [...(g.zeilen ?? []), ...(g.anfaenge ?? [])].map(s))
  ].filter(Boolean)
  const deutsch = deutschFach ? [] : spieltexte.filter(klingtDeutsch)
  if (deutsch.length) probleme.push(`Spieltexte auf Deutsch statt Englisch: „${deutsch.slice(0, 2).join('" · „')}".`)
  pruefungen.push({
    name: 'Sprache',
    ok: !deutsch.length,
    text: deutsch.length
      ? `Deutsch im Spieltext: ${deutsch.slice(0, 3).join(' · ')}`
      : `${spieltexte.length} Spieltexte auf ${deutschFach ? 'Deutsch' : 'Englisch'}.`
  })

  // Satzlänge nach Jahrgang (Hinweis, keine Nachbesserung)
  const grenze = (Number(meta.grade) <= 6 ? 12 : Number(meta.grade) <= 8 ? 16 : 22) + (deutschFach ? 6 : 0)
  const zuLang = spieltexte.flatMap(saetze).filter((x) => x.split(/\s+/).length > grenze)
  pruefungen.push({
    name: 'Satzlänge',
    ok: zuLang.length <= 1,
    text: zuLang.length
      ? `${zuLang.length} ${zuLang.length === 1 ? 'Satz' : 'Sätze'} mit mehr als ${grenze} Wörtern, z. B. „${zuLang[0]}"${
          zuLang.length > 1 ? '' : ' – vertretbar'
        }.`
      : `Alle Sätze höchstens ${grenze} Wörter (Klasse ${meta.grade}).`
  })
  pruefungen.push({
    name: 'Rollen und Ziele',
    ok: rollen.length === r.anzahl && new Set(ziele).size === ziele.length,
    text: `${rollen.length} Rollen mit verschiedenen Zielen${
      rollen.some((x) => s(x.geheimnis)) ? `, ${rollen.filter((x) => s(x.geheimnis)).length} mit Geheimnis (Informationslücke)` : ''
    }.`
  })
  pruefungen.push({
    name: 'Redemittel in drei Stufen',
    ok: red.length >= 3 && !probleme.some((p) => p.startsWith('Redemittel')),
    text: `${red.length} Sprachhandlungen: ${red.map((g) => s(g.funktion)).join(', ')}.`
  })
  const heikel =
    isSensitiveForRolePlay(`${meta.topic} ${meta.learningGoals}`) ||
    /bully|mobbing|ausgrenz|exclu|racis|rassis|diskrimin/i.test(`${meta.topic} ${meta.learningGoals}`)
  if (heikel)
    pruefungen.push({
      name: 'Heikles Thema',
      ok: true,
      text: 'Thema berührt Mobbing, Ausgrenzung oder Gewalt: Bitte prüfen, dass niemand Opfer oder Täter spielt und die Rollen helfend handeln.'
    })
  return { probleme, pruefungen }
}

// ---------- Mappe bauen ----------

const sterne = (n: number | undefined): string => '★'.repeat(Math.min(3, Math.max(1, Number(n) || 2)))

function text(title: string, body: string, extra: Partial<TextBlock> = {}): TextBlock {
  return { id: newId(), type: 'text', title, body, lineNumbers: false, source: '', glossary: [], ...extra }
}

function info(title: string, body: string, extra: Partial<InfoBoxBlock> = {}): InfoBoxBlock {
  return { id: newId(), type: 'infoBox', variant: 'wissen', title, body, ...extra } as InfoBoxBlock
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

function tabelle(headers: string[], rows: string[][]): TaskBlock['answer'] {
  return { ...emptyAnswer('tableFill'), headers, rows, solutionRows: rows }
}

/** Profilbogen: außen feste Steckbrieffragen, innen zuerst die Fragen der KI zu DIESER Situation (Praxislauf: doppelte Zeilen) */
export function profilZeilen(profil: string[]): string[][] {
  const aussen = [
    'Name, age, family:',
    'Where I live, school or job:',
    'Hobbies, what I am good at:',
    'What people notice about me:',
    'What I say about the others:'
  ]
  const innen = [...profil.slice(0, 3), 'What am I afraid of?', 'What do I really think of the others?'].slice(0, 5)
  return aussen.map((x, k) => [x, innen[k] ?? ''])
}

/** Ablauf in sieben Schritten (vom Programm) */
export function ablaufDeutsch(anzahl: number, format: string): string[][] {
  return [
    ['1', 'alle', 'Lest die Situation und die Stelle im Buch noch einmal. Verteilt die Rollenkarten in eurer Gruppe.', '5 min'],
    [
      '2',
      'allein',
      'Rollenbiografie: Schreibt in der Ich-Form, wer ihr seid und was ihr bis zu dieser Stelle erlebt habt. Belegt zwei Aussagen mit der Seite.',
      '15 min'
    ],
    ['3', `Gruppe (${anzahl})`, 'Heißer Stuhl: Jede Figur wird befragt und antwortet in der Rolle. Ordnet die Antworten ein: T, E oder F.', '10 min'],
    ['4', 'allein', 'Wählt eure Redemittel-Stufe und markiert drei Wendungen, die ihr benutzen wollt.', '5 min'],
    ['5', 'Gruppe', `Spielt: ${format}. Nach etwa der Hälfte zieht eine Person eine Ereigniskarte – spielt weiter.`, '10 min'],
    ['6', 'Klasse', 'Zwei Gruppen spielen vor. Die anderen beobachten mit dem Beobachtungsbogen.', '10 min'],
    ['7', 'alle', 'Rolle ablegen, Textcheck und Selbsteinschätzung: Was im Spiel stand im Text, was war erschlossen, was erfunden?', '10 min']
  ]
}

export function ablaufEnglisch(en: boolean, anzahl: number, lektuere = false): string[][] {
  const L = (de: string, e: string): string => (en ? e : de)
  return [
    [
      '1',
      L('alle', 'everyone'),
      L('Lest die Situation. Verteilt die Rollenkarten in eurer Gruppe.', 'Read the situation. Hand out the role cards in your group.'),
      '5 min'
    ],
    [
      '2',
      L('allein', 'on your own'),
      L(
        'Role on the wall: Füllt euren Profilbogen aus. Außen steht, was andere sehen und wissen; innen, was eure Figur denkt, fühlt und will. Erfindet dazu, was auf der Karte fehlt.',
        'Role on the wall: Fill in your profile. Outside: what others can see and know. Inside: what your character thinks, feels and wants. Invent what is not on the card.'
      ) + (lektuere ? L(' Was ihr erfindet, muss zum Buch passen.', ' What you invent must fit the book.') : ''),
      '10 min'
    ],
    [
      '3',
      L(`Gruppe (${anzahl})`, `group (${anzahl})`),
      L(
        'Hot seating: Jede Figur setzt sich einmal auf den heißen Stuhl. Die anderen stellen die Fragen von der Karte und eigene. Antwortet nur aus der Rolle.',
        'Hot seating: Each character sits on the hot seat once. The others ask the questions from the card and their own. Answer in role only.'
      ),
      '10 min'
    ],
    [
      '4',
      L('allein', 'on your own'),
      L(
        'Wählt eure Redemittel-Stufe (1, 2 oder 3) und markiert drei Wendungen, die ihr im Gespräch benutzen wollt.',
        'Choose your phrase level (1, 2 or 3) and mark three phrases you want to use.'
      ),
      '5 min'
    ],
    [
      '5',
      L('Gruppe', 'group'),
      L(
        'Spielt die Szene. Nach etwa der Hälfte zieht eine Person eine Wendungskarte und liest sie vor – spielt weiter, ohne abzubrechen.',
        'Act out the scene. About halfway through, one person draws a twist card and reads it out – keep playing.'
      ),
      '10 min'
    ],
    [
      '6',
      L('Klasse', 'class'),
      L(
        'Zwei Gruppen spielen vor. Die anderen beobachten mit dem Beobachtungsbogen.',
        'Two groups perform. Everyone else watches and fills in the observation sheet.'
      ),
      '10 min'
    ],
    [
      '7',
      L('alle', 'everyone'),
      L(
        'Gebt Rückmeldung mit dem Beobachtungsbogen und schätzt euch selbst ein (Can-do).',
        'Give feedback with the observation sheet and assess yourself (can-do).'
      ),
      '10 min'
    ]
  ]
}

export interface EnGebaut {
  bloecke: WsBlock[]
  titel: string
  pruefungen: Pruefung[]
  probleme: string[]
}

export function englischBloecke(meta: WorksheetMeta, setup: RollenspielSetup, d: EnAntwort): EnGebaut {
  const r = setupEnglisch({ rollenspiel: setup })
  const en = anweisungEnglisch(meta)
  const L = (de: string, e: string): string => (en ? e : de)
  const deutschFach = istDeutschRollenspiel(meta)
  const lekt = mitLektuere(meta) ? r.lektuere : undefined
  const { probleme, pruefungen } = englischPruefen(meta, setup, d)
  const bloecke: WsBlock[] = []
  const titel = s(d.titel) || s(d.situation?.titel) || `Role play: ${meta.topic}`
  const rollen = d.rollen ?? []
  const namen = rollen.map((x, i) => s(x.name) || `Role ${i + 1}`)
  const a = enAnlass(r.anlassArt)

  // Lehrkraft (nur Lösung)
  bloecke.push(
    info(
      'Für die Lehrkraft',
      [
        `**${deutschFach ? 'Format' : 'Anlass'}:** ${deutschFach ? deFormat(r.deFormat).label : a.label}${
          lekt ? ` – „${lekt.werk}"${lekt.autor ? ` (${lekt.autor})` : ''}${lekt.stelle ? `, Stand: ${lekt.stelle}` : ''}` : ''
        }. **Gruppen:** je ${r.anzahl} Personen, alle Gruppen spielen gleichzeitig. **Dauer:** etwa 60 Minuten.`,
        deutschFach
          ? '**Idee (szenisches Interpretieren):** Die Rollenkarten geben nur einen Kern mit Textbelegen. Rollenbiografie in Ich-Form und heißer Stuhl lassen die Lernenden die Figur aus dem Text heraus entwickeln; im Textcheck nach dem Spiel ordnen sie Aussagen ein: steht im Text, erschlossen, erfunden.'
          : '**Idee:** Die Rollenkarten geben nur einen Kern. Profilbogen (Role on the wall) und Hot Seating lassen die Lernenden ihre Rolle selbst weiterentwickeln; die Wendungskarten verlangen spontanes Reagieren.',
        lekt?.steckbrief
          ? `**Figurensteckbrief:** recherchiert und von der Lehrkraft bestätigt. Quellen: ${lekt.steckbrief.quellen
              .map((q) => `${q.nr} ${q.titel}${q.url ? ` (${q.url})` : ''}`)
              .join('; ')}.`
          : '',
        '**Differenzierung:** Redemittel in drei Stufen (1 Beispielsätze, 2 Satzanfänge, 3 Stichwörter) – jede Person wählt selbst; Rollen nach Anspruch ★–★★★.',
        '**Vorbereiten:** Rollenkarten und Wendungskarten ausschneiden (je Gruppe ein Satz). Wortschatz vorher klären.',
        s(d.teacherNote) ? `**Hinweis:** ${s(d.teacherNote)}` : ''
      ]
        .filter(Boolean)
        .join('\n\n'),
      { nurLoesung: true, variant: 'merke' }
    )
  )

  // Situation (für alle)
  const sit = d.situation ?? {}
  bloecke.push(
    text(
      s(sit.titel) || 'The situation',
      [s(sit.ausgangslage), s(sit.aufgabe) ? `**${L('Euer Auftrag', 'Your task')}:** ${s(sit.aufgabe)}` : ''].filter(Boolean).join('\n\n'),
      {
        ref: 'situation',
        source: [lekt ? `${lekt.werk}${lekt.stelle ? `, ${lekt.stelle}` : ''}` : '', s(sit.ort)].filter(Boolean).join(' – ')
      }
    )
  )

  // Wortschatz
  const wort = deutschFach ? [] : (d.wortschatz ?? []).filter((w) => s(w.wort))
  if (wort.length)
    bloecke.push({
      id: newId(),
      type: 'phrases',
      title: L('Wörter für die Situation', 'Useful words'),
      hint: '',
      groups: [{ label: L('Wortschatz', 'Vocabulary'), items: wort.map((w) => ({ text: s(w.wort), german: s(w.erklaerung) })) }]
    } as PhrasesBlock)

  // Ablauf
  bloecke.push({
    id: newId(),
    type: 'table',
    title: L('So geht ihr vor', 'How it works'),
    headers: [L('Schritt', 'Step'), L('Wer', 'Who'), L('Was ihr tut', 'What you do'), L('Zeit', 'Time')],
    rows: deutschFach ? ablaufDeutsch(r.anzahl, deFormat(r.deFormat).label) : ablaufEnglisch(en, r.anzahl, Boolean(lekt))
  } as TableBlock)

  // Rollenkarte + Profilbogen + Hot-Seating-Fragen je Rolle, jede auf eigener Seite
  rollen.forEach((x, i) => {
    const kopf = `${namen[i]}${s(x.alter) ? `, ${s(x.alter)}` : ''}`
    bloecke.push(
      info(
        `${L('Rollenkarte', 'Role card')}: ${kopf} ${sterne(x.anspruch)}`,
        [
          s(x.wer) ? `**${s(x.wer)}**` : '',
          s(x.lage),
          s(x.ziel) ? `**${L('Dein Ziel', 'Your goal')}:** ${s(x.ziel)}` : '',
          s(x.geheimnis) ? `**${L('Nur du weißt', 'Only you know')}:** ${s(x.geheimnis)}` : '',
          lekt && belegeMitQuelle(x.belege).length
            ? `**${L('Das weißt du aus dem Text', 'From the text')}:**\n${belegeMitQuelle(x.belege)
                .map((b) => `- ${b}`)
                .join('\n')}`
            : ''
        ]
          .filter(Boolean)
          .join('\n\n'),
        { ref: `rolle${i + 1}`, pageBreakBefore: true }
      )
    )
    const profil = (x.profil ?? []).map(s).filter(Boolean)
    if (deutschFach)
      bloecke.push(
        aufgabe(
          `**Rollenbiografie – ${kopf}.** Schreibe in der Ich-Form, wer du bist und wie es dir bis zu dieser Stelle ergangen ist. Stütze dich auf den Text und nenne zu zwei Aussagen die Seite. Leitfragen:\n${[
            'Wer bin ich, wo lebe ich, mit wem habe ich zu tun?',
            'Was habe ich bis jetzt erlebt?',
            ...profil
          ]
            .map((q) => `- ${q}`)
            .join('\n')}`,
          { ...emptyAnswer('lines'), count: 12 },
          'Offen – Ich-Form, figurengerecht, mit mindestens zwei Textbelegen; nichts, was erst nach der Stelle geschieht.',
          'verfasse',
          'II',
          15
        )
      )
    else
      bloecke.push(
        aufgabe(
          L(
            `**Role on the wall – ${kopf}.** Entwickelt eure Figur weiter: Schreibt auf Englisch in Stichwörtern. Was auf der Karte fehlt, erfindet ihr – passend zur Situation.`,
            `**Role on the wall – ${kopf}.** Develop your character: take notes in English. Invent what is not on the card – it must fit the situation.`
          ),
          {
            ...tabelle(
              [
                L('Außen: was andere sehen und wissen', 'Outside: what others can see and know'),
                L('Innen: was ich denke, fühle, will', 'Inside: what I think, feel and want')
              ],
              profilZeilen(profil)
            ),
            // Platz zum Schreiben unter der Frage (Praxislauf: Zeilen nur so hoch wie die Frage)
            cellHeightMm: 18,
            colWidths: [50, 50],
            colWidthsVonHand: true
          },
          'Offen – die Rolle passt zu Karte und Situation; Gefühle und Wünsche sind konkret.',
          L('entwickle', 'develop'),
          'II',
          10
        )
      )
    const fragen = (x.hotseat ?? []).map(s).filter(Boolean)
    if (fragen.length)
      bloecke.push(
        aufgabe(
          `**Hot seating – ${L('Fragen an', 'questions for')} ${namen[i]}.** ${L(
            'Die Gruppe fragt, die Figur antwortet in der Rolle. Notiert Stichwörter zu euren Antworten.',
            'The group asks, the character answers in role. Note key words for your answers.'
          )}${
            lekt
              ? L(
                  ' Ordnet jede Antwort ein: T = steht im Text, E = aus dem Text erschlossen, F = frei erfunden (passt aber zur Figur).',
                  ' Mark each answer: T = in the text, I = inferred from the text, F = free invention (but fits the character).'
                )
              : ''
          }`,
          {
            ...tabelle(
              [
                L('Die Gruppe fragt', 'The group asks'),
                L('Stichwörter zur Antwort (in der Rolle)', 'Notes for your answer (in role)'),
                ...(lekt ? [L('T / E / F', 'T / I / F')] : [])
              ],
              [...fragen, L('Eure eigene Frage: …', 'Your own question: …')].map((q) => (lekt ? [q, '', ''] : [q, '']))
            ),
            cellHeightMm: 12,
            colWidths: lekt ? [42, 46, 12] : [45, 55],
            colWidthsVonHand: true
          },
          'Offen – Antworten passen zur Rolle und zur Situation.',
          L('antworte', 'answer'),
          'II',
          10
        )
      )
  })

  // Redemittel in drei Stufen
  const red = (d.redemittel ?? []).filter((g) => s(g.funktion))
  const stufen: [string, 'zeilen' | 'anfaenge' | 'stichwoerter'][] = [
    [L('Stufe 1 – Beispielsätze (viel Hilfe)', 'Level 1 – example sentences (lots of help)'), 'zeilen'],
    [L('Stufe 2 – Satzanfänge', 'Level 2 – sentence starters'), 'anfaenge'],
    [L('Stufe 3 – Stichwörter (wenig Hilfe)', 'Level 3 – key words (little help)'), 'stichwoerter']
  ]
  stufen.forEach(([titelStufe, feld], k) => {
    bloecke.push({
      id: newId(),
      type: 'phrases',
      title: titelStufe,
      hint: k === 0 ? L('Wählt eine Stufe. Ihr könnt jederzeit wechseln.', 'Choose a level. You can switch at any time.') : '',
      groups: red.map((g) => ({
        label: s(g.funktion),
        items: (g[feld] ?? [])
          .map(s)
          .filter(Boolean)
          .map((t) => ({ text: feld === 'anfaenge' && !/…|\.\.\.$/.test(t) ? `${t} …` : t, german: '' }))
      })),
      ...(k === 0 ? { pageBreakBefore: true } : {})
    } as PhrasesBlock)
  })

  // Wendungskarten
  const wendungen = (d.wendungen ?? []).map(s).filter(Boolean)
  if (wendungen.length)
    bloecke.push({
      id: newId(),
      type: 'table',
      title: L(
        'Wendungskarten – ausschneiden, verdeckt hinlegen, mitten im Spiel eine ziehen',
        'Twist cards – cut out, place face down, draw one during the scene'
      ),
      headers: ['', 'Twist'],
      rows: wendungen.map((w, k) => [`${k + 1}`, w]),
      pageBreakBefore: true
    } as TableBlock)

  // Ergebnisbogen der Gruppe (Etappe 4, 18.12.2026: digital füllt ihn die Gruppe gemeinsam aus)
  const ergebnisZeilen = deutschFach
    ? r.deFormat === 'gericht'
      ? ['Urteil', 'Wichtigste Begründung (mit Textbeleg)', 'Stärkstes Gegenargument']
      : r.deFormat === 'talkshow'
      ? ['Ergebnis der Diskussion', 'Überzeugendste Aussage (Figur, Textbeleg)', 'Was offen bleibt']
      : ['So endet unsere Szene', 'Was die Figuren dabei denken (Textbezug)', 'Was offen bleibt']
    : [
        L('Darauf haben wir uns geeinigt', 'What we agreed on'),
        L('Wer hat nachgegeben – und warum?', 'Who changed their mind – and why?'),
        L('Was ist noch offen?', 'What is still open?')
      ]
  bloecke.push(
    aufgabe(
      L('**Unser Ergebnis.** Haltet nach dem Spiel fest, wie eure Szene ausgegangen ist.', '**Our result.** After the scene, write down how it ended.'),
      {
        ...tabelle(
          ['', L('Unser Ergebnis', 'Our result')],
          ergebnisZeilen.map((z) => [z, ''])
        ),
        cellHeightMm: 16,
        colWidths: [32, 68],
        colWidthsVonHand: true
      },
      'Offen – das Ergebnis passt zu den Rollen und ist begründet.',
      L('halte fest', 'write down'),
      'II',
      5
    )
  )
  ;(bloecke[bloecke.length - 1] as TaskBlock).pageBreakBefore = true

  // Beobachtungsbogen (Mitlernende)
  const kriterien = [
    L('bleibt in der Rolle', 'stays in role'),
    L('reagiert auf die anderen (fragt nach, antwortet)', 'reacts to the others (asks, answers)'),
    L('benutzt Redemittel', 'uses useful phrases'),
    L('reagiert auf die Wendungskarte', 'reacts to the twist card'),
    L('spricht deutlich und verständlich', 'speaks clearly'),
    ...(lekt ? [L('bleibt nah am Text (passt zur Figur im Buch)', 'stays true to the book')] : [])
  ]
  bloecke.push(
    aufgabe(
      L(
        '**Beobachtungsbogen.** Beobachtet eine Gruppe beim Vorspielen. Setzt je Figur ✓✓ (klappt gut), ✓ (klappt) oder ○ (noch nicht). Notiert unten eine gelungene Wendung und einen Tipp.',
        '**Observation sheet.** Watch one group perform. For each character, write ✓✓ (very good), ✓ (good) or ○ (not yet). Below, note one good phrase and one tip.'
      ),
      {
        ...tabelle(
          [L('Die Figur …', 'The character …'), ...namen],
          [
            ...kriterien.map((k) => [k, ...namen.map(() => '')]),
            [L('Gelungene Wendung', 'Good phrase'), ...namen.map(() => '')],
            [L('Tipp', 'Tip'), ...namen.map(() => '')]
          ]
        ),
        cellHeightMm: 10
      },
      'Offen.',
      L('beobachte', 'observe'),
      'II',
      10
    )
  )
  ;(bloecke[bloecke.length - 1] as TaskBlock).pageBreakBefore = true

  // Can-do
  const cando = (d.cando ?? []).map(s).filter(Boolean)
  bloecke.push(
    aufgabe(
      L('**Selbsteinschätzung.** Kreuzt an, wie gut ihr das schon könnt.', '**Self-assessment.** Tick how well you can do this.'),
      {
        ...tabelle(['', '✓✓', '✓', '○'], [...cando.map((c) => [c, '', '', '']), [L('Das übe ich als Nächstes:', 'Next I want to practise:'), '', '', '']]),
        colWidths: [64, 12, 12, 12],
        colWidthsVonHand: true
      },
      'Offen.',
      L('beurteile', 'assess'),
      'I',
      5
    )
  )

  // Textcheck nach dem Spiel (Lektüre): Spiel und Text auseinanderhalten
  if (lekt)
    bloecke.push(
      aufgabe(
        L(
          '**Textcheck.** Schreibt drei Aussagen aus dem Spiel auf. Ordnet sie ein (T = steht im Text, E = aus dem Text erschlossen, F = frei erfunden) und sucht für T und E die Textstelle.',
          '**Text check.** Write down three statements from the scene. Mark them (T = in the text, I = inferred from the text, F = free invention) and find the page for T and I.'
        ),
        {
          ...tabelle(
            [L('Aussage im Spiel', 'Statement in the scene'), 'T / ' + L('E', 'I') + ' / F', L('Textstelle (Seite)', 'Page')],
            [
              ['', '', ''],
              ['', '', ''],
              ['', '', '']
            ]
          ),
          cellHeightMm: 14,
          colWidths: [60, 14, 26],
          colWidthsVonHand: true
        },
        'Offen – Einordnung stimmt mit dem Text überein; erfundene Aussagen passen zur Figur oder werden als unpassend erkannt.',
        L('überprüfe', 'check'),
        'III',
        10
      )
    )

  // Bewertungsraster (Lehrkraft) – Dimensionen dialogischen Sprechens (KMK)
  bloecke.push({
    id: newId(),
    type: 'table',
    title: deutschFach ? 'Bewertungsraster für die Lehrkraft (szenisches Interpretieren)' : 'Bewertungsraster für die Lehrkraft (dialogisches Sprechen)',
    headers: ['Kriterium', 'voll erfüllt', 'weitgehend erfüllt', 'ansatzweise erfüllt'],
    rows: deutschFach
      ? [
          [
            'Textbezug und Figurengerechtheit',
            'Figur stimmig zum Text, Aussagen mit Textbelegen, nichts nach der Stelle',
            'Figur meist stimmig, einzelne Belege',
            'Figur kaum am Text orientiert'
          ],
          ['Interaktion', 'reagiert in der Rolle auf die anderen, greift Ereigniskarte auf', 'reagiert meist, braucht gelegentlich Hilfe', 'reagiert kaum'],
          [
            'Sprechhaltung und Ausdruck',
            'Ton und Haltung passen zur Figur, deutlich und lebendig',
            'Haltung erkennbar, Ausdruck stellenweise flach',
            'Haltung nicht erkennbar'
          ],
          ['Reflexion (Textcheck)', 'unterscheidet sicher Text, Erschlossenes und Erfundenes, begründet', 'unterscheidet meist richtig', 'unterscheidet kaum']
        ]
      : [
          [
            'Aufgabenerfüllung',
            'verfolgt das Ziel der Rolle, nutzt Profil und Geheimnis, trägt zur Lösung bei',
            'verfolgt das Ziel meist, Rolle erkennbar',
            'Ziel kaum erkennbar, liest ab'
          ],
          [
            'Interaktion',
            'reagiert spontan, fragt nach, greift Wendung auf, hält das Gespräch in Gang',
            'reagiert meist, braucht gelegentlich Hilfe',
            'reagiert kaum auf die anderen'
          ],
          [
            'Sprachliche Mittel',
            `passender Wortschatz zum Thema „${meta.topic}", Redemittel sicher, Strukturen weitgehend korrekt`,
            'Wortschatz meist passend, Fehler stören das Verstehen selten',
            'Wortschatz eng, Fehler erschweren das Verstehen'
          ],
          [
            'Aussprache und Flüssigkeit',
            'verständlich, flüssig mit kurzen Pausen',
            'verständlich mit Pausen und Neuansätzen',
            'schwer verständlich, viele Abbrüche'
          ]
        ],
    nurLoesung: true,
    pageBreakBefore: true
  } as TableBlock)

  pruefungen.unshift({
    name: deutschFach ? 'Format' : 'Anlass',
    ok: true,
    text: `${deutschFach ? deFormat(r.deFormat).label : a.label}: ${s(sit.titel) || titel}${
      lekt ? ` („${lekt.werk}"${lekt.stelle ? `, ${lekt.stelle}` : ''})` : ''
    }`
  })
  bloecke.push(berichtTabelle(pruefungen))
  return { bloecke, titel, pruefungen, probleme }
}
