/**
 * Grammatik der Green-Line-Bände je Unit und Station – Ausgabe Niedersachsen, zusammengestellt von der Lehrkraft
 * (Liste „Grammatikthemen", 07.10.2026) und hier fest den Katalogthemen zugeordnet. Unklare Angaben mit der Lehrkraft
 * abgestimmt (07.10.2026): Artikel = a vs. an; Präpositionen in GL1 nur Ort; Linking words, Modalverben (GL2 U5),
 * Infinitive constructions (GL4), Emphatic forms (GL5), Modal expressions (GL6) wie im jeweiligen Text genannt;
 * Adverbs of manner in GL3 ohne Steigerung; Passiv in GL6 = Passiv für formellere Texte. Trailer sind optional:
 * Ihre Grammatik wird vorgeschlagen, gilt aber nicht als bekannt.
 *
 * Wozu: Die Grammatikauswahl schlägt je Unit bzw. Station die passenden Katalogthemen vor (sicher, nicht geraten),
 * und die Erzeugung weiß, welche Grammatik eine Lerngruppe an ihrer Stelle im Lehrwerk schon kennt
 * (`bekannteGrammatik`) – alles aus früheren Bänden, Units und Stationen.
 *
 * Je Eintrag: `text` wie in der Liste (Tippfehler berichtigt), `t` die Katalogthemen bzw. Teilformen („thema/teilform"),
 * `w` = Wiederholung (schon früher eingeführt). Ein leeres `t` ist keine Grammatik im Katalogsinn (z. B. australisches
 * Englisch) und wird nur genannt. Station '' = das ganze Kapitel (Welcome back, Trailer).
 * Green Line 5 Trailer 1–2 und Unit 3 Station 3 haben laut Liste keine Grammatik.
 *
 * Green Line Transition (21.10.2026, Wunsch der Lehrkraft): Die Bundesausgabe ab 2024 ordnet ihre Grammatik nicht den
 * Topics zu, sondern Grammatikabschnitten A–E mit G1–G18 (Liste der Lehrkraft). Laut Klett-Stoffverteilungsplan
 * Niedersachsen 2024 gehört jeder Abschnitt zur „Spot on language"-Seite eines Topics (A → Topic 1 … E → Topic 5) –
 * abgestimmt: der Abschnitt steht als Station unter seinem Topic, so gelten Freigaben und „schon bekannt" wie bei den
 * anderen Bänden. Parallele Ausgaben eines Bands (Ausgabe-Zusatz im Namen, z. B. „… (Ausgabe 2018)") gelten
 * füreinander nicht als früher. Der mitgelieferte Platzhalter-Band „Green Line Transition (Ausgabe 2018)" wurde am
 * 27.10.2026 auf Wunsch der Lehrkraft wieder entfernt (ein anderes Buch mit Topic 1–6, ohne Wortschatz).
 */

export interface LehrwerkGrammatikPunkt {
  text: string
  /** Katalogthemen („en.verb.past_simple") oder Teilformen („en.verb.past_simple/fragen") */
  t: string[]
  /** Wiederholung eines früher eingeführten Themas */
  w?: true
}

type Band = Record<string, Record<string, LehrwerkGrammatikPunkt[]>>
/** Band → Kapitel (Unit) → Station ('' = ganzes Kapitel) → Punkte */
export type LehrwerkGrammatikBand = Band

const P = (text: string, t: string[], w?: true): LehrwerkGrammatikPunkt => (w ? { text, t, w } : { text, t })

/** Grammatikabschnitte von Green Line Transition ab 2024 (Stationen unter ihrem Topic) */
export const TRANSITION_2024_ABSCHNITTE = [
  'A Talking about the present and the past',
  'B Talking about conditions, consequences and modality',
  'C Linking ideas',
  'D Talking about the future',
  'E Shifting focus'
] as const
const [TA, TB, TC, TD, TE] = TRANSITION_2024_ABSCHNITTE

export const QUELLE_NDS = 'Grammatikthemen Green Line Niedersachsen (Liste der Lehrkraft, 07.10.2026)'

/**
 * ¡Apúntate! 2, Ausgabe 2016 (Cornelsen, Niedersachsen Jg. 7) – Liste der Lehrkraft „Spanisch_Grammatik_nach_Abschnitten"
 * (20.11.2026, nach dem Inhaltsverzeichnis), den spanischen Katalog-Teilformen zugeordnet (nur was die Liste nennt). Reiner Themenwortschatz und
 * Redemittel (Uhrzeit, Wegbeschreibung, Ratschläge, Zahlen) haben kein Katalogthema und werden nur genannt.
 * Módulos ohne Stationen ('' = ganzes Kapitel).
 */
const APUNTATE_2016_2: Band = {
  'Unidad 1': {
    '¡Acércate!': [P('das Verb gustar', ['es.pron.oi/mit-gustar'], true), P('die indirekten Objektpronomen nos, os, les', ['es.pron.oi/formen', 'es.pron.oi/mit-gustar'])],
    'Texto A': [P('estar + gerundio', ['es.verb.gerundio/bildung', 'es.verb.gerundio/estar-gerundio']), P('das Verb dar', ['es.verb.presente_irr/saber-dar-ver'])],
    'Texto B': [
      P('die Verben salir, tener und hacer', ['es.verb.presente_irr/go'], true),
      P('das Verb poner', ['es.verb.presente_irr/go']),
      P('der Begleiter todo/-a', ['es.pron.indefinit/todo'])
    ]
  },
  'Módulo 1': { '': [P('das Verb doler', ['es.pron.oi/dativ-besitz', 'es.verb.presente_irr/o-ue'])] },
  'Unidad 2': {
    '¡Acércate!': [P('die Schulfächer', [], true), P('bueno/-a, malo/-a; Verkürzung buen/mal', ['es.adj.angleichung/apokope'])],
    'Texto A': [
      P('die Angabe der Uhrzeit', [], true),
      P('reflexive Verben (Singular)', ['es.verb.reflexiv/praesens', 'es.pron.reflexiv/formen']),
      P('der Begleiter otro/-a', ['es.pron.indefinit/otro'])
    ],
    'Texto B': [
      P('die Diphthongverben o → ue', ['es.verb.presente_irr/o-ue'], true),
      P('das Verb jugar', ['es.verb.presente_irr/o-ue']),
      P('reflexive Verben (Plural)', ['es.verb.reflexiv/praesens', 'es.pron.reflexiv/formen'])
    ]
  },
  'Módulo 2': { '': [P('Personenbeschreibung', [], true), P('Kleidung und Farben (Themenwortschatz)', [])] },
  'Unidad 3': {
    '¡Acércate!': [
      P('die Adjektive', ['es.adj.angleichung/o-a', 'es.adj.angleichung/e-konsonant'], true),
      P('die Zahlen bis 1000', []),
      P('der Superlativ', ['es.adj.komparation/superlativ-rel'])
    ],
    'Texto A': [
      P('die direkten Objektpronomen', ['es.pron.od/formen', 'es.pron.od/angleichung']),
      P('der reale Bedingungssatz mit si', ['es.satz.bedingung_real/praesens-praesens', 'es.satz.bedingung_real/praesens-futur', 'es.satz.bedingung_real/praesens-imperativ']),
      P('das Verb conocer', ['es.verb.presente_irr/zco'])
    ],
    'Texto B': [
      P('Wegbeschreibung', [], true),
      P('der Komparativ', ['es.adj.komparation/mas-menos', 'es.adj.komparation/tan-como', 'es.adj.komparation/unregelmaessig']),
      P('die Verben decir und saber', ['es.verb.presente_irr/go', 'es.verb.presente_irr/saber-dar-ver']),
      P('die Höflichkeitsformen usted/ustedes', ['es.pron.subjekt/usted'])
    ]
  },
  'Módulo 3': { '': [P('Lebensmittel und Mengenangaben (Themenwortschatz)', [])] },
  'Unidad 4': {
    '¡Acércate!': [P('mucho/-a, poco/-a, otro/-a', ['es.pron.indefinit/mucho-poco'], true), P('Essen (Themenwortschatz)', [])],
    'Texto A': [
      P('ser/estar', ['es.verb.ser_estar_hay/ser-eigenschaft', 'es.verb.ser_estar_hay/estar-befinden'], true),
      P('das pretérito indefinido der Verben auf -ar', ['es.verb.indefinido_reg/ar', 'es.verb.indefinido_reg/signalwoerter']),
      P('das pretérito indefinido der Verben ir und ser', ['es.verb.indefinido_irr/ser-ir'])
    ],
    'Texto B': [
      P('Ratschläge geben', [], true),
      P('das pretérito indefinido der Verben auf -er und -ir', ['es.verb.indefinido_reg/er-ir']),
      P('antes de / después de + infinitivo', ['es.satz.infinitivkonstr/antes-despues'])
    ]
  },
  'Unidad 5': {
    '¡Acércate!': [
      P('der Imperativ', ['es.verb.imperativo_afirm/tu-regelmaessig', 'es.verb.imperativo_afirm/tu-unregelmaessig', 'es.verb.imperativo_afirm/vosotros'], true),
      P('die Zahlen über 1000', []),
      P('der Imperativ der reflexiven Verben', ['es.verb.imperativo_afirm/pronomen', 'es.verb.imperativo_afirm/vosotros-reflexiv'])
    ],
    'Texto A': [
      P('unregelmäßige Formen des pretérito indefinido (estar, hacer, venir)', ['es.verb.indefinido_irr/u-stamm', 'es.verb.indefinido_irr/i-stamm']),
      P('nada, nadie, nunca', ['es.pron.indefinit/algo-alguien', 'es.satz.negation/vorangestellt'])
    ],
    'Texto B': [
      P('die unregelmäßigen Verben im Präsens', ['es.verb.presente_irr/e-ie', 'es.verb.presente_irr/go'], true),
      P('unregelmäßige Formen des pretérito indefinido (dar, poder, poner, tener)', ['es.verb.indefinido_irr/dar-ver', 'es.verb.indefinido_irr/u-stamm']),
      P('der absolute Superlativ (-ísimo/-a)', ['es.adj.superl_abs/isimo', 'es.adj.superl_abs/orthographie']),
      P('no … nada/nadie/nunca', ['es.satz.negation/doppelt'])
    ]
  },
  'Unidad 6': {
    '¡Acércate!': [P('¿para qué?, ¿en qué?, ¿de qué?, ¿a quién?', ['es.pron.interrogativ/praeposition'])],
    'Texto A': [
      P('die Fragewörter', ['es.pron.interrogativ/grundformen'], true),
      P('die indirekte Rede/Frage im Präsens', ['es.satz.indirekte_rede/praesens', 'es.satz.indirekte_rede/fragen', 'es.satz.indirekte_rede/deixis'])
    ],
    'Texto B': [
      P('Stellung der Objektpronomen beim Imperativ', ['es.pron.stellung/imperativ']),
      P('die Ordinalzahlen', ['es.adj.angleichung/ordinal']),
      P('hay que + infinitivo', []),
      P('die Verben encantar, interesar und parecer', ['es.pron.oi/mit-gustar'])
    ]
  },
  'Módulo 4': {
    '': [
      P('das pretérito perfecto', ['es.verb.perfecto/bildung', 'es.verb.perfecto/unregelmaessig', 'es.verb.perfecto/signalwoerter', 'es.verb.perfecto/erfahrung']),
      P('Verwendung von pretérito indefinido und pretérito perfecto', ['es.verb.perf_vs_indef/zeitraum', 'es.verb.perf_vs_indef/erfahrung-ereignis', 'es.verb.perf_vs_indef/signalwoerter'])
    ]
  }
}

/**
 * Die eingebaute Liste (unverändert seit 07.10.2026). Gelesen wird überall `LEHRWERK_GRAMMATIK` – die wirksame Fassung
 * mit den Bearbeitungen aus der App „Grammatikformen" (12.10.2026, siehe `wendeGrammatikAn`).
 */
export const LEHRWERK_GRAMMATIK_EINGEBAUT: Record<string, Band> = {
  'Green Line 1': {
    'Unit 1': {
      'Station 1': [
        P('Nomen und Artikel (a vs. an)', ['en.noun.articles/a-an']),
        P('to be: Kurzformen, Verneinung, Fragen und Kurzantworten', [
          'en.verb.be_have/be-praesens',
          'en.verb.be_have/be-kurzformen',
          'en.verb.be_have/be-fragen',
          'en.syn.short_answers/be'
        ])
      ],
      'Station 2': [
        P('Präpositionen (in, on, in front of, between …)', ['en.prep.basic/ort']),
        P('there is / there are: Aussagesätze, Fragen', ['en.verb.there_is/praesens', 'en.verb.there_is/fragen'])
      ],
      'Station 3': [
        P('Modalverb can / can’t', ['en.verb.modals_basic/can']),
        P('Imperativ', ['en.syn.imperative/bejaht', 'en.syn.imperative/verneint']),
        P('Personalpronomen', ['en.pron.personal/subjekt']),
        P('Possessivbegleiter', ['en.pron.possessive_det'])
      ]
    },
    'Unit 2': {
      'Station 1': [P('Besitzangaben mit ’s und s’', ['en.noun.genitive/s-genitiv', 'en.noun.genitive/plural-genitiv'])],
      'Station 2': [P('simple present: Aussagesätze', ['en.verb.present_simple/bejahung', 'en.verb.present_simple/schreibung'])],
      'Station 3': [
        // 08.12.2026 (Befund der Lehrkraft): das Buch übt hier „word order (adverbials of time)" – Zeitangaben vorn oder
        // hinten, S–V–O bleibt; die Aufgaben der Teilform svo sind entsprechend neu (resources/grammatik-bank/
        // greenline1-u2s3-2026-12-08.json). Dazu die Uhrzeit (Vocabulary „What's the time, please?").
        P('simple present: Bildung; word order mit Zeitangaben (adverbials of time)', ['en.verb.present_simple/bejahung', 'en.syn.word_order/svo']),
        P('Objektformen der Personalpronomen', ['en.pron.personal/objekt']),
        P('Uhrzeit (What’s the time?)', ['en.num.time'])
      ]
    },
    'Unit 3': {
      'Station 1': [
        P('simple present: Fragen und Kurzantworten mit do/does, Verneinung', [
          'en.verb.present_simple/fragen',
          'en.verb.present_simple/kurzantworten',
          'en.verb.present_simple/verneinung',
          'en.syn.short_answers/do-does-did',
          'en.syn.negation/do-praesens'
        ])
      ],
      'Station 2': [P('simple present: Fragen mit Fragewörtern', ['en.syn.questions/w-fragen', 'en.pron.interrogative'])]
    },
    'Unit 4': {
      'Station 1': [
        P('some, any', ['en.noun.quantifiers/some-any']),
        P('much, many', ['en.noun.quantifiers/much-many']),
        P('a lot of / lots of', ['en.noun.quantifiers/a-lot-of']),
        P('a few, a little, a couple of', ['en.noun.quantifiers/few-little']),
        P('Mengenangaben mit of', ['en.noun.count_uncount/partitive'])
      ],
      'Station 2': [
        P('present progressive: Aussagesätze, Fragen und Kurzantworten', [
          'en.verb.present_progressive/bildung',
          'en.verb.present_progressive/schreibung',
          'en.verb.present_progressive/fragen',
          'en.syn.short_answers/be'
        ]),
        P('Vergleich: simple present und present progressive', ['en.verb.present_contrast'])
      ]
    },
    Trailer: { '': [P('going to-future', ['en.verb.going_to/bildung', 'en.verb.going_to/absicht'])] }
  },
  'Green Line 2': {
    'Welcome back': { '': [P('simple past: Formen von be', ['en.verb.past_simple/was-were', 'en.verb.be_have/be-vergangenheit'])] },
    'Unit 1': {
      'Station 1': [
        P('simple past: regelmäßige und unregelmäßige Verben', [
          'en.verb.past_simple/regelmaessig',
          'en.verb.past_simple/schreibung',
          'en.verb.past_simple/aussprache',
          'en.verb.past_simple/unregelmaessig',
          'en.verb.past_simple/signalwoerter'
        ])
      ],
      'Station 3': [
        P('simple past: Verneinung, Fragen', [
          'en.verb.past_simple/verneinung',
          'en.verb.past_simple/fragen',
          'en.verb.past_simple/kurzantworten',
          'en.syn.negation/did'
        ])
      ]
    },
    'Unit 2': {
      'Station 1': [P('going to-future: Aussagen, Fragen', ['en.verb.going_to'])],
      'Station 2': [P('Steigerung von Adjektiven', ['en.adj.comparison'])]
    },
    'Unit 3': {
      'Station 1': [
        P('present perfect: Aussagen', [
          'en.verb.present_perfect/bildung',
          'en.verb.present_perfect/partizip',
          'en.verb.present_perfect/resultativ',
          'en.verb.present_perfect/erfahrung'
        ])
      ],
      'Station 2': [P('present perfect: Fragen', ['en.verb.present_perfect/verneinung-fragen'])],
      'Station 3': [P('Vergleich: present perfect und simple past', ['en.verb.pp_vs_past']), P('Zusammensetzungen mit some und any', ['en.pron.indefinite'])]
    },
    'Unit 4': {
      // Vergleich will / going to (29.10.2026, Befund der Lehrkraft: „Transition klingt mit der 11. Klasse zu spät"): Die Liste
      // nennt hier nur das will-future, going to ist seit Unit 2 bekannt – ab hier lassen sich beide gegeneinander üben (der
      // Katalog führt den Vergleich im 2. Lernjahr). Transition G13 wiederholt ihn nur.
      'Station 1': [P('will-future: Aussagen, Fragen', ['en.verb.will_future']), P('will-future oder going to-future?', ['en.verb.will_vs_goingto'])],
      'Station 2': [P('Bedingungssätze Typ 1', ['en.cond.type1']), P('Vergleich present perfect und simple past', ['en.verb.pp_vs_past'], true)],
      'Station 3': [
        P('Linking words (and, but, so, when, whenever, because, so that, although / though / even though)', [
          'en.clause.adverbial_basic/und-aber-oder',
          'en.clause.adverbial_basic/zeit',
          'en.clause.adverbial_basic/grund',
          'en.clause.adverbial_basic/folge',
          'en.clause.adverbial_ext/zweck',
          'en.clause.adverbial_ext/einraeumung'
        ])
      ]
    },
    'Unit 5': {
      'Station 1': [
        P('Stützwörter one / ones', ['en.pron.prop_one']),
        P('Wortbildung: Präfixe, Suffixe', ['en.wf.affixes1']),
        P('Demonstrativpronomen', ['en.pron.demonstrative']),
        P('Question tags', ['en.syn.question_tags'])
      ],
      'Station 2': [
        P('Adverbs of manner', ['en.adv.manner', 'en.adv.formation']),
        P('Vergleich: Adjektive und Adverbien', ['en.adv.formation/adjektiv-adverb']),
        P('Steigerung von Adverbien', ['en.adv.comparison'])
      ],
      'Station 3': [
        P("Modalverben (can, can't, must, mustn't, should, could, would)", [
          'en.verb.modals_basic/can',
          'en.verb.modals_basic/must',
          'en.verb.modals_basic/mustnt',
          'en.verb.modals_ext/could',
          'en.verb.modals_ext/should',
          'en.verb.modals_ext/would-like'
        ])
      ]
    },
    'Trailer 1': { '': [P('Defining relative clauses', ['en.clause.relative_def']), P('Contact clauses', ['en.clause.relative_def/kontaktsatz'])] },
    'Trailer 2': { '': [P('past progressive', ['en.verb.past_progressive'])] },
    'Trailer 3': { '': [P('Bedingungssätze Typ 2', ['en.cond.type2'])] },
    'Trailer 4': { '': [P('Ersatzformen der Modalverben', ['en.verb.modals_subst'])] },
    'Trailer 5': { '': [P('Indirekte Rede ohne tense shift', ['en.reported.no_backshift'])] }
  },
  'Green Line 3': {
    'Unit 1': {
      'Station 1': [P('Modalverben und ihre Ersatzformen', ['en.verb.modals_subst'])],
      'Station 2': [P('Kontrastierung present perfect und simple past', ['en.verb.pp_vs_past'], true)],
      'Station 3': [P('Notwendige Relativsätze', ['en.clause.relative_def']), P('Contact clauses', ['en.clause.relative_def/kontaktsatz'])]
    },
    'Unit 2': {
      'Station 1': [P('Bedingungssätze Typ 1', ['en.cond.type1'], true)],
      'Station 2': [P('Bedingungssätze Typ 2', ['en.cond.type2'])],
      'Station 3': [
        P('Reflexivpronomen', ['en.pron.reflexive/formen', 'en.pron.reflexive/dt-reflexiv', 'en.pron.reflexive/engl-reflexiv', 'en.pron.reflexive/by-myself']),
        P('each other', ['en.pron.reflexive/each-other'])
      ]
    },
    'Unit 3': {
      'Station 1': [P('Passivformen', ['en.verb.passive_basic'])],
      'Station 2': [P('past progressive', ['en.verb.past_progressive'])],
      'Station 3': [P('Adjectives after certain verbs', ['en.adj.perception'])]
    },
    'Unit 4': {
      'Station 1': [P('Adverbs of manner', ['en.adv.manner', 'en.adv.formation'])],
      'Station 2': [P('past perfect', ['en.verb.past_perfect']), P('Adverbs of degree', ['en.adv.degree'])]
    },
    Trailer: { '': [P('Indirekte Rede ohne tense shift', ['en.reported.no_backshift'])] }
  },
  'Green Line 4': {
    'Unit 1': {
      'Station 1': [
        P(
          'simple present, present progressive, present perfect, simple past, past perfect',
          ['en.verb.present_simple', 'en.verb.present_progressive', 'en.verb.present_perfect', 'en.verb.past_simple', 'en.verb.past_perfect'],
          true
        )
      ],
      'Station 2': [
        P('Indirect speech: statements', [
          'en.reported.backshift/backshift-zeiten',
          'en.reported.backshift/modalverben',
          'en.reported.backshift/orts-zeitangaben',
          'en.reported.backshift/say-tell'
        ]),
        P('Question tags', ['en.syn.question_tags'])
      ],
      'Station 3': [
        P('Amerikanisches vs. britisches Englisch', ['en.var.ame']),
        P('Indirect speech: questions, commands and requests', [
          'en.reported.backshift/ja-nein-fragen',
          'en.reported.backshift/w-fragen',
          'en.reported.backshift/aufforderungen'
        ])
      ]
    },
    'Unit 2': {
      'Station 1': [P('present perfect progressive', ['en.verb.present_perfect_prog'])],
      'Station 2': [
        P('defining relative clauses, contact clauses', ['en.clause.relative_def'], true),
        P('Non-defining relative clauses', ['en.clause.relative_nondef'])
      ]
    },
    'Unit 3': {
      'Station 1': [P('Conditional sentences type 1 and 2', ['en.cond.type1', 'en.cond.type2'], true)],
      'Station 2': [P('past perfect', ['en.verb.past_perfect'], true)],
      'Station 3': [P('Conditional sentences type 3', ['en.cond.type3/bildung', 'en.cond.type3/could-might-have', 'en.cond.type3/bedauern'])]
    },
    'Unit 4': {
      'Station 1': [
        P('Gerunds', ['en.verb.gerund']),
        P(
          'Infinitive constructions (indirect questions with infinitives / after whether, with and without to, after certain verbs, after verb + question word, after superlatives, after verb + object, without to after modal verbs and after let / make + object)',
          [
            'en.verb.infinitive/fragewort',
            'en.verb.infinitive/ohne-to',
            'en.verb.infinitive/first-to',
            'en.verb.infinitive/verb-objekt-inf',
            'en.verb.ger_vs_inf/nur-infinitiv',
            'en.verb.make_let/make',
            'en.verb.make_let/let'
          ]
        )
      ],
      'Station 2': [P('Gerund or infinitive?', ['en.verb.ger_vs_inf'])],
      'Station 3': [
        P('Adverbial clauses of time, purpose, result', ['en.clause.adverbial_basic/zeit', 'en.clause.adverbial_basic/folge', 'en.clause.adverbial_ext/zweck'])
      ]
    },
    'Trailer 1': { '': [P('simple present and present progressive with future meaning', ['en.verb.future_present'])] },
    'Trailer 2': { '': [P('past perfect progressive', ['en.verb.past_perfect_prog'])] },
    'Trailer 3': { '': [P('future perfect', ['en.verb.future_perfect'])] }
  },
  'Green Line 5': {
    'Unit 1': {
      // „Australisches Englisch" (Liste der Lehrkraft) am 19.10.2026 entfernt: Wortschatz, Aussprache und Schreibung,
      // keine eigene Grammatik – es gab dazu keine Formen und keine Aufgaben
      'Station 1': [
        P('Emphatic forms (Inversion, betontes do, cleft sentences, -self zur Betonung)', [
          'en.focus.emphasis',
          'en.focus.emphatic_do',
          'en.focus.cleft',
          'en.focus.inversion',
          'en.pron.emphatic'
        ])
      ],
      'Station 2': [P('Passive forms', ['en.verb.passive_basic', 'en.verb.passive_ext'], true), P('Two-part conjunctions', ['en.syn.linking/either-or'])],
      'Station 3': [P('Indirect speech with tense shift', ['en.reported.backshift'], true)]
    },
    'Unit 2': {
      'Station 1': [P('Conditional sentences type 1, 2 and 3', ['en.cond.type1', 'en.cond.type2', 'en.cond.type3'], true)],
      'Station 2': [P('Present participle or infinitive after verbs of perception', ['en.verb.perception_object']), P('Phrasal verbs', ['en.verb.phrasal'])],
      'Station 3': [
        P('Dynamic and stative verbs', ['en.verb.stative_dynamic']),
        P('Future progressive', ['en.verb.future_prog']),
        P('Future perfect', ['en.verb.future_perfect'])
      ]
    },
    'Unit 3': {
      'Station 1': [P('Sentence adverbs', ['en.adv.sentence'])],
      'Station 2': [P('past perfect progressive', ['en.verb.past_perfect_prog']), P('Participle clauses', ['en.verb.participle'])]
    },
    'Trailer 3': {
      '': [P('Defining relative clauses', ['en.clause.relative_def'], true), P('Non-defining relative clauses', ['en.clause.relative_nondef'], true)]
    },
    'Trailer 4': { '': [P('Gerund constructions', ['en.verb.gerund'])] }
  },
  'Green Line 6': {
    'Unit 1': {
      'Station 1': [P('Tense revision', ['en.verb.tense_aspect_overview'], true)],
      'Station 2': [
        P('Passive forms (Passiv für formellere Texte)', ['en.verb.passive_reporting', 'en.verb.passive_ext', 'en.syn.nominal_style/unpersoenlich'])
      ],
      'Station 3': [P('simple present and present progressive with future meaning', ['en.verb.future_present'])]
    },
    'Unit 2': {
      'Station 1': [
        P('Modal expressions (be said to, be supposed to, be certain to, happen to, be likely to, ought to, shall, should, might, used to, would)', [
          'en.verb.passive_reporting/persoenlich',
          'en.verb.passive_reporting/supposed-likely',
          'en.verb.modals_adv/ought-to',
          'en.verb.modals_adv/be-supposed-to',
          'en.verb.modals_adv/shall-should',
          'en.verb.modals_adv/might-could-moeglichkeit',
          'en.verb.used_to/used-to-bejahung',
          'en.verb.used_to/used-to-verneinung',
          'en.verb.used_to/used-to-fragen',
          'en.verb.used_to/would-gewohnheit'
        ])
      ],
      'Station 2': [P('Conditional sentences type 1, 2 and 3', ['en.cond.type1', 'en.cond.type2', 'en.cond.type3'], true)],
      'Station 3': [
        P('Phrasal verbs', ['en.verb.phrasal']),
        P('Infinitives with and without to', ['en.verb.infinitive']),
        P('Gerund with its own subject', ['en.verb.gerund/eigenes-subjekt'])
      ]
    }
  },
  'Green Line Transition': {
    'Topic 1': {
      [TA]: [
        P('G1 Aspect', ['en.verb.tense_aspect_overview/aspekt', 'en.verb.stative_dynamic'], true),
        P('G2 Tenses referring to the present', ['en.verb.present_contrast', 'en.verb.present_perfect', 'en.verb.present_perfect_prog'], true),
        P(
          'G3 Tenses referring to the past',
          ['en.verb.past_simple', 'en.verb.past_progressive', 'en.verb.pp_vs_past', 'en.verb.past_perfect', 'en.verb.past_perfect_prog', 'en.verb.used_to'],
          true
        ),
        P('G4 Modal auxiliaries and their substitute forms', ['en.verb.modals_ext', 'en.verb.modals_subst', 'en.verb.modals_adv'], true),
        P('G5 Reported (indirect) speech', ['en.reported.backshift', 'en.syn.indirect_questions', 'en.verb.reporting_verbs'])
      ]
    },
    'Topic 2': {
      [TB]: [
        P('G6 Conditional sentences', ['en.cond.type1', 'en.cond.type2', 'en.cond.type3', 'en.cond.wish', 'en.cond.alternatives']),
        P('G7 Modality', ['en.verb.modals_adv', 'en.verb.modal_perfect', 'en.verb.had_better'])
      ]
    },
    'Topic 3': {
      [TC]: [
        P('G8 Relative clauses', ['en.clause.relative_def', 'en.clause.relative_nondef', 'en.clause.relative_which']),
        P('G9 Adverbial clauses', ['en.clause.adverbial_ext', 'en.syn.linking']),
        P('G10 Gerund constructions', ['en.verb.gerund', 'en.verb.ger_vs_inf']),
        P('G11 Participle constructions', ['en.verb.participle']),
        P('G12 -ing forms with subjects of their own', ['en.verb.gerund/eigenes-subjekt', 'en.verb.participle/eigenes-subjekt'])
      ]
    },
    'Topic 4': {
      [TD]: [
        P('G13 Tenses referring to the future', [
          'en.verb.will_vs_goingto',
          'en.verb.future_present',
          'en.verb.future_prog',
          'en.verb.future_perfect',
          'en.verb.be_to'
        ])
      ]
    },
    'Topic 5': {
      [TE]: [
        P('G14 Position of adverbs and adverbials', ['en.adv.sequence', 'en.adv.sentence']),
        P('G15 Active versus passive', ['en.verb.passive_ext', 'en.verb.passive_personal', 'en.verb.passive_prep', 'en.verb.passive_reporting']),
        P('G16 Adding emphasis to a sentence', ['en.focus.emphasis', 'en.focus.emphatic_do']),
        P('G17 Inversion', ['en.focus.inversion']),
        P('G18 Cleft constructions', ['en.focus.cleft'])
      ]
    }
  }
}

LEHRWERK_GRAMMATIK_EINGEBAUT['¡Apúntate! 2 (Ausgabe 2016)'] = APUNTATE_2016_2

const kopie = (b: Record<string, Band>): Record<string, Band> => JSON.parse(JSON.stringify(b)) as Record<string, Band>

/**
 * Die WIRKSAME Grammatik je Band (12.10.2026, App „Grammatikformen"): die eingebaute Liste, überlagert von den
 * Bearbeitungen der Admins und Fachobleute (Server: gemeinsamer Speicher <DATEN>/lehrwerke-grammatik, PC: userData).
 * Dasselbe Objekt für alle Nutzer (Grammatikauswahl, Kurse, Vorwissen, Zeitform-Sperre, Server) – `wendeGrammatikAn`
 * ändert es an Ort und Stelle, damit alle bisherigen Aufrufer ohne Umbau die überlagerte Fassung lesen. Ohne
 * Bearbeitungen ist es eine Kopie der eingebauten Liste (Rückfall).
 */
export const LEHRWERK_GRAMMATIK: Record<string, Band> = kopie(LEHRWERK_GRAMMATIK_EINGEBAUT)

/** Eine gespeicherte Bearbeitung: die GANZE Grammatik eines Bands (ersetzt die eingebaute bzw. kommt hinzu) */
export interface LehrwerkGrammatikEintrag {
  /** Kennung des Lehrwerks (Dateiname) */
  lehrwerkId: string
  /** Name des Bands – Schlüssel in LEHRWERK_GRAMMATIK („Green Line 1") */
  buch: string
  /** Sprache des Lehrwerks (Fach für die Rechte) */
  sprache: string
  /** Kapitel in Buchreihenfolge → Station ('' = ganzes Kapitel) → Punkte */
  kapitel: Band
  /** Zeitpunkt der letzten Änderung (ISO) */
  geaendert?: string
}

let stand = 0
const hoerer = new Set<() => void>()
const ueberlagert = new Set<string>()

/** Gilt für diesen Band eine Bearbeitung aus der App „Grammatikformen" (statt der eingebauten Liste)? */
export const istUeberlagert = (buch: string): boolean => ueberlagert.has(buch)

/** Zählt jede Überlagerung – Oberflächen merken daran, dass sie neu rechnen müssen */
export const grammatikStand = (): number => stand

/** Bei jeder neuen Überlagerung benachrichtigen (z. B. lehrwerkThemen.ts); liefert das Abmelden */
export function beiGrammatikAenderung(fn: () => void): () => void {
  hoerer.add(fn)
  return () => void hoerer.delete(fn)
}

/** Ist ein Eintrag brauchbar? (Kapitel → Station → Punkte mit Text und Kennungen) */
export function gueltigerEintrag(e: unknown): e is LehrwerkGrammatikEintrag {
  if (!e || typeof e !== 'object') return false
  const x = e as Partial<LehrwerkGrammatikEintrag>
  if (typeof x.buch !== 'string' || !x.buch.trim() || typeof x.lehrwerkId !== 'string' || !x.kapitel || typeof x.kapitel !== 'object') return false
  return Object.values(x.kapitel).every(
    (k) =>
      k &&
      typeof k === 'object' &&
      Object.values(k).every(
        (l) => Array.isArray(l) && l.every((p) => p && typeof p.text === 'string' && Array.isArray(p.t) && p.t.every((t) => typeof t === 'string'))
      )
  )
}

const sammler = new Intl.Collator('de', { numeric: true })

/**
 * Bearbeitungen über die eingebaute Liste legen (12.10.2026). Jeder Eintrag ersetzt die Grammatik SEINES Bands ganz;
 * Bände ohne Eintrag bleiben eingebaut. Bände, die es eingebaut nicht gibt (Découvertes, ¡Apúntate! …), kommen
 * dahinter. Ein leerer Aufruf stellt die eingebaute Liste wieder her.
 */
export function wendeGrammatikAn(eintraege: readonly LehrwerkGrammatikEintrag[]): void {
  const ueber = new Map<string, Band>()
  for (const e of eintraege) if (gueltigerEintrag(e)) ueber.set(e.buch, e.kapitel)
  const neu = kopie(LEHRWERK_GRAMMATIK_EINGEBAUT)
  for (const [buch, kapitel] of ueber) neu[buch] = kopie({ x: kapitel }).x
  const reihenfolge = [
    ...Object.keys(LEHRWERK_GRAMMATIK_EINGEBAUT),
    ...[...ueber.keys()].filter((b) => !(b in LEHRWERK_GRAMMATIK_EINGEBAUT)).sort(sammler.compare)
  ]
  for (const k of Object.keys(LEHRWERK_GRAMMATIK)) delete LEHRWERK_GRAMMATIK[k]
  for (const k of reihenfolge) LEHRWERK_GRAMMATIK[k] = neu[k]
  ueberlagert.clear()
  for (const b of ueber.keys()) ueberlagert.add(b)
  stand++
  for (const fn of hoerer) {
    try {
      fn()
    } catch {
      // ein fehlerhafter Hörer hält die anderen nicht auf
    }
  }
}

/** Band ohne Ausgabe-Zusatz („Green Line 3 (Ausgabe 2014)" → „Green Line 3", 21.10.2026) */
export const ohneAusgabe = (band: string): string => band.replace(/\s*\([^)]*\)\s*$/, '').trim() || band

/** Reihe eines Bands („Green Line 3", „Green Line Transition" → „Green Line") */
export const reiheDesBands = (band: string): string =>
  ohneAusgabe(band)
    .replace(/\s*(\d+|transition|oberstufe)\s*$/i, '')
    .trim() || band

/**
 * Frühere Bände DERSELBEN Reihe in der Reihenfolge der Liste (12.10.2026): Seit andere Lehrwerke hinzukommen können,
 * sind „alle Schlüssel davor" nicht mehr nur Green Line – Französisch soll nicht die Green-Line-Grammatik als bekannt
 * voraussetzen.
 */
export function fruehereBaendeDerReihe(band: string): string[] {
  const baende = Object.keys(LEHRWERK_GRAMMATIK)
  const i = baende.indexOf(band)
  const reihe = reiheDesBands(band)
  // Andere Ausgabe desselben Bands (Ausgabe-Zusatz im Namen) ist kein früherer Band (21.10.2026)
  return baende.slice(0, Math.max(0, i)).filter((b) => reiheDesBands(b) === reihe && ohneAusgabe(b) !== ohneAusgabe(band))
}

/** Reihenfolge der Abschnitte innerhalb einer Unit (wie in den Lehrwerksdateien) */
export const ABSCHNITT_FOLGE = ['Check-in', 'Introduction', 'Station 1', 'Station 2', 'Station 3', 'Story', 'Unit task', 'Check-out', 'Vocabulario', '¡Acércate!', 'Texto A', 'Texto B']

/** Kurztext eines Kapitels aus der Liste („Artikel, to be …") – für Vorwissen und Planung */
export function grammatikText(buch: string, kapitel: string): string | undefined {
  const k = LEHRWERK_GRAMMATIK[buch]?.[kapitel]
  if (!k) return undefined
  return Object.values(k)
    .flat()
    .map((p) => (p.w ? `${p.text} (Wiederholung)` : p.text))
    .join(', ')
}

/** Stationen eines Kapitels mit Grammatik, in Buchreihenfolge ('' = ganzes Kapitel) */
export function grammatikStationen(buch: string, kapitel: string): string[] {
  const k = LEHRWERK_GRAMMATIK[buch]?.[kapitel]
  if (!k) return []
  return Object.keys(k).sort((a, b) => ABSCHNITT_FOLGE.indexOf(a) - ABSCHNITT_FOLGE.indexOf(b))
}

/** Trailer sind optional (abgestimmt 07.10.2026): vorgeschlagen ja, als bekannt vorausgesetzt nein */
export const istOptional = (kapitel: string): boolean => /^trailer\b/i.test(kapitel)

/** Liegt die Station vor dem Abschnitt? (unbekannter Abschnitt: nichts aus dieser Unit gilt als bekannt) */
function stationVor(station: string, abschnitt: string | undefined): boolean {
  const a = abschnitt ? ABSCHNITT_FOLGE.indexOf(abschnitt) : -1
  const s = ABSCHNITT_FOLGE.indexOf(station)
  return a >= 0 && s >= 0 && s < a
}

/**
 * Was eine Lerngruppe an dieser Stelle im Lehrwerk an Grammatik kennt: alles aus früheren Bänden, früheren Kapiteln
 * und früheren Stationen der Unit. `neu` = die Grammatik der gewählten Unit ab dem Abschnitt (wird gerade gelernt),
 * `spaeter` = was im Band danach kommt (soll noch nicht vorausgesetzt werden).
 */
export function bekannteGrammatik(
  kapitelFolge: string[],
  buch: string,
  unit: string,
  abschnitt?: string,
  fruehereBaende: { buch: string; kapitel: string[] }[] = []
): { bekannt: LehrwerkGrammatikPunkt[]; neu: LehrwerkGrammatikPunkt[]; spaeter: LehrwerkGrammatikPunkt[] } {
  const alle = (b: string, k: string): LehrwerkGrammatikPunkt[] => Object.values(LEHRWERK_GRAMMATIK[b]?.[k] ?? {}).flat()
  const bekannt: LehrwerkGrammatikPunkt[] = fruehereBaende.flatMap((f) => f.kapitel.filter((k) => !istOptional(k)).flatMap((k) => alle(f.buch, k)))
  const neu: LehrwerkGrammatikPunkt[] = []
  const spaeter: LehrwerkGrammatikPunkt[] = []
  const i = kapitelFolge.indexOf(unit)
  kapitelFolge.forEach((k, j) => {
    if (i < 0 || j > i) return spaeter.push(...alle(buch, k))
    if (j < i) return istOptional(k) ? undefined : bekannt.push(...alle(buch, k))
    for (const s of grammatikStationen(buch, k)) (stationVor(s, abschnitt) ? bekannt : neu).push(...(LEHRWERK_GRAMMATIK[buch][k][s] ?? []))
  })
  return { bekannt, neu, spaeter }
}

/** Alle Katalogkennungen (Themen und Teilformen) der eingebauten Liste – für die Prüfung in tests/lehrwerkGrammatik.test.ts */
export const ALLE_KENNUNGEN = Object.values(LEHRWERK_GRAMMATIK_EINGEBAUT).flatMap((b) =>
  Object.values(b).flatMap((k) => Object.values(k).flatMap((l) => l.flatMap((p) => p.t)))
)
