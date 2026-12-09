/**
 * Kommentarbank (09.12.2026, Konzept „Korrigieren wie auf Papier", Etappe 4, abgestimmt). Recherche:
 * recherche/kommentarbank-feedback-2026-12-09.md.
 *
 * - Grundbank je Fachgruppe (wie die Korrekturzeichen): informativ statt Floskel, jede Kritik mit nächstem Schritt
 *   (feed-forward), Ebenen Aufgabe · Vorgehen · Selbstkontrolle (Hattie & Timperley), Lob benennt, WAS gelungen ist.
 * - Unpersönlich wie am Korrekturrand üblich („Beleg ergänzen") – passt zu „du" und „Sie" ohne zwei Fassungen.
 * - Fremdsprachen: jeder Eintrag auch auf Englisch, Französisch, Spanisch (abgestimmt: Kommentare auch in Sek I in der
 *   Zielsprache, je Rückmeldung umstellbar); Latein bleibt deutsch.
 * - Eigene Kommentare der Lehrkraft (Einstellungen) und die gemeinsame Bank der Fachgruppe (Fachvorgaben am Server,
 *   von den Fachobleuten gepflegt) kommen dazu.
 * - Platzhalter {verbesserung}: die Verbesserung der Stelle (falls eingetragen).
 */
import type { ZeichenGruppe } from '../../shared/korrekturzeichen'
import type { WerkzeugId } from './markieren'
import type { RandKommentar } from './model/types'

export type BankSprache = 'de' | 'en' | 'fr' | 'es'
export type BankEbene = 'aufgabe' | 'prozess' | 'selbst'
export type BankBereich = 'inhalt' | 'aufbau' | 'methode' | 'sprache'

export interface BankEintrag {
  id: string
  gruppe: ZeichenGruppe
  bereich: BankBereich
  art: RandKommentar['art']
  ebene: BankEbene
  zeichen?: string
  /** Passendes Werkzeug (Klammer für Passagen, Einfügen …) */
  werkzeug?: WerkzeugId
  /** Text (deutsch) – unpersönlich, mit nächstem Schritt */
  text: string
  /** Fremdsprachen: Fassungen in der Zielsprache */
  ziel?: Partial<Record<Exclude<BankSprache, 'de'>, string>>
  /** Herkunft: Grundbank, eigene, Fachgruppe */
  quelle?: 'grund' | 'eigen' | 'fach'
  /** Fachgruppe: wer ihn geteilt hat */
  von?: string
}

type E = Omit<BankEintrag, 'id' | 'gruppe' | 'quelle'>
/** Frage = Hinweis in Frageform (Art „hinweis" am Rand) */
const f = (art: RandKommentar['art'] | 'frage', bereich: BankBereich, ebene: BankEbene, text: string, x: Partial<E> = {}): E => ({
  art: art === 'frage' ? 'hinweis' : art,
  bereich,
  ebene,
  text,
  ...x
})

const DEUTSCH: E[] = [
  f('fehler', 'inhalt', 'aufgabe', 'Unbelegte Behauptung – mit einem Zitat (Zeilenangabe) stützen.', { werkzeug: 'klammer', zeichen: 'Inh' }),
  f('fehler', 'inhalt', 'aufgabe', 'Stilmittel benannt, Wirkung fehlt – erklären, wozu es an dieser Stelle dient.', { zeichen: 'Inh' }),
  f('fehler', 'inhalt', 'aufgabe', 'Inhaltlich ungenau – am Text überprüfen, was dort genau steht.', { zeichen: 'Inh' }),
  f('fehler', 'inhalt', 'aufgabe', 'Nacherzählung statt Deutung – fragen: Was zeigt diese Stelle über die Figur/das Thema?', { werkzeug: 'klammer' }),
  f('fehler', 'methode', 'aufgabe', 'Zitat ohne Zeilenangabe – (Z. …) ergänzen.', { zeichen: 'Zit' }),
  f('fehler', 'methode', 'aufgabe', 'Zitat nicht in den Satz eingebunden – Einleitung oder Doppelpunkt ergänzen.', { zeichen: 'Zit' }),
  f('fehler', 'methode', 'aufgabe', 'Operator nicht erfüllt: „beurteilen" verlangt ein eigenes, begründetes Urteil.', { werkzeug: 'klammer' }),
  f('fehler', 'aufbau', 'aufgabe', 'Gedankensprung – eine Überleitung ergänzen, die beide Gedanken verbindet.', { zeichen: 'Log', werkzeug: 'einfuegen' }),
  f('fehler', 'aufbau', 'aufgabe', 'Absatz enthält mehrere Gedanken – nach Behauptung, Begründung, Beispiel ordnen.', { werkzeug: 'klammer' }),
  f('fehler', 'aufbau', 'aufgabe', 'Einleitung ohne Bezug zum Thema – Autor, Titel, Textsorte, Thema nennen.', { werkzeug: 'klammer' }),
  f('fehler', 'aufbau', 'aufgabe', 'Schluss fasst nur zusammen – ein eigenes Fazit oder einen Ausblick ergänzen.', { werkzeug: 'klammer' }),
  f('fehler', 'sprache', 'aufgabe', 'Rechtschreibung: {verbesserung}', { zeichen: 'R' }),
  f('fehler', 'sprache', 'aufgabe', 'Komma fehlt vor dem Nebensatz (Konjunktion/Relativpronomen).', { zeichen: 'Z', werkzeug: 'einfuegen' }),
  f('fehler', 'sprache', 'aufgabe', 'Zeitform wechselt – Inhaltsangabe und Analyse stehen im Präsens.', { zeichen: 'T' }),
  f('fehler', 'sprache', 'aufgabe', 'Satzbau unklar – den Satz in zwei kürzere teilen.', { zeichen: 'Sb', werkzeug: 'welle' }),
  f('fehler', 'sprache', 'aufgabe', 'Bezug unklar – das Nomen wiederholen statt „er/es/dies".', { zeichen: 'Bz' }),
  f('fehler', 'sprache', 'aufgabe', 'Umgangssprachlich – sachlichen Ausdruck wählen: {verbesserung}', { zeichen: 'A', werkzeug: 'welle' }),
  f('fehler', 'sprache', 'aufgabe', 'Wiederholung – ein Synonym oder einen anderen Satzanfang wählen.', { zeichen: 'Wdh', werkzeug: 'welle' }),
  f('fehler', 'sprache', 'aufgabe', 'Überflüssig – streichen, der Satz wird klarer.', { werkzeug: 'streichen' }),
  f('lob', 'inhalt', 'aufgabe', 'Treffende Deutung, am Text belegt.'),
  f('lob', 'aufbau', 'aufgabe', 'Gelungene Überleitung – verbindet die Absätze schlüssig.'),
  f('lob', 'methode', 'aufgabe', 'Zitat sauber eingebunden und ausgewertet.'),
  f('lob', 'sprache', 'aufgabe', 'Präziser Fachbegriff – genau der passende Ausdruck.'),
  f('hinweis', 'aufbau', 'prozess', 'Vor dem Schreiben: Gliederung mit Behauptung – Begründung – Beispiel je Absatz notieren.'),
  f('hinweis', 'sprache', 'selbst', 'Den Text einmal nur auf Kommas vor Nebensätzen durchlesen.'),
  f('frage', 'inhalt', 'prozess', 'Woran im Text lässt sich das erkennen?')
]

/** Fremdsprachen: deutsch und Zielsprachen (Englisch, Französisch, Spanisch) */
const FREMDSPRACHE: E[] = [
  f('fehler', 'sprache', 'aufgabe', 'Zeitform: {verbesserung}', {
    zeichen: 'T',
    ziel: { en: 'Tense: {verbesserung}', fr: 'Temps : {verbesserung}', es: 'Tiempo verbal: {verbesserung}' }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Signalwort beachten – nach „yesterday/last …" steht die Vergangenheit.', {
    zeichen: 'T',
    ziel: {
      en: 'Check the signal word – after "yesterday/last …" use the past tense.',
      fr: 'Attention au mot-clé : après « hier » → passé.',
      es: 'Ojo con la palabra clave: después de «ayer» → pasado.'
    }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Grammatik: {verbesserung}', {
    zeichen: 'Gr',
    ziel: { en: 'Grammar: {verbesserung}', fr: 'Grammaire : {verbesserung}', es: 'Gramática: {verbesserung}' }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Verbform passt nicht zum Subjekt (3. Person Singular).', {
    zeichen: 'Gr',
    ziel: {
      en: 'Verb form does not agree with the subject (3rd person singular -s).',
      fr: "Le verbe ne s'accorde pas avec le sujet.",
      es: 'El verbo no concuerda con el sujeto.'
    }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Wortstellung: {verbesserung}', {
    zeichen: 'Sb',
    ziel: { en: 'Word order: {verbesserung}', fr: 'Ordre des mots : {verbesserung}', es: 'Orden de las palabras: {verbesserung}' }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Rechtschreibung: {verbesserung}', {
    zeichen: 'R',
    ziel: { en: 'Spelling: {verbesserung}', fr: 'Orthographe : {verbesserung}', es: 'Ortografía: {verbesserung}' }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Präposition: {verbesserung}', {
    zeichen: 'Präp',
    ziel: { en: 'Preposition: {verbesserung}', fr: 'Préposition : {verbesserung}', es: 'Preposición: {verbesserung}' }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Artikel fehlt oder ist falsch.', {
    zeichen: 'Art',
    werkzeug: 'einfuegen',
    ziel: { en: 'Article missing or wrong.', fr: 'Article manquant ou incorrect.', es: 'Falta el artículo o no es correcto.' }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Wortwahl: im Wörterbuch die passende Bedeutung prüfen.', {
    zeichen: 'W',
    werkzeug: 'welle',
    ziel: {
      en: 'Word choice: check the right meaning in a dictionary.',
      fr: 'Choix du mot : vérifier le sens dans le dictionnaire.',
      es: 'Vocabulario: comprueba el significado en el diccionario.'
    }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Germanismus – so sagt man es in der Zielsprache nicht: {verbesserung}', {
    zeichen: 'A',
    werkzeug: 'welle',
    ziel: {
      en: 'Germanism – not idiomatic in English: {verbesserung}',
      fr: 'Germanisme – pas idiomatique : {verbesserung}',
      es: 'Germanismo – no es idiomático: {verbesserung}'
    }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Register zu umgangssprachlich für diese Textsorte.', {
    zeichen: 'A',
    werkzeug: 'welle',
    ziel: {
      en: 'Register too informal for this type of text.',
      fr: 'Registre trop familier pour ce type de texte.',
      es: 'Registro demasiado coloquial para este tipo de texto.'
    }
  }),
  f('fehler', 'aufbau', 'aufgabe', 'Verbindungswort fehlt – Gedanken mit however / therefore / in addition verknüpfen.', {
    werkzeug: 'einfuegen',
    ziel: {
      en: 'Linking word missing – connect your ideas (however, therefore, in addition).',
      fr: 'Il manque un connecteur (cependant, donc, de plus).',
      es: 'Falta un conector (sin embargo, por eso, además).'
    }
  }),
  f('fehler', 'inhalt', 'aufgabe', 'Aufgabe nur teilweise erfüllt – alle Punkte der Aufgabenstellung abarbeiten.', {
    werkzeug: 'klammer',
    ziel: {
      en: 'Task only partly completed – cover every point of the task.',
      fr: 'Consigne partiellement respectée – traiter tous les points.',
      es: 'Tarea cumplida solo en parte – trata todos los puntos.'
    }
  }),
  f('fehler', 'inhalt', 'aufgabe', 'Beispiel oder Beleg ergänzen.', {
    werkzeug: 'einfuegen',
    ziel: { en: 'Add an example or evidence.', fr: 'Ajouter un exemple ou une preuve.', es: 'Añade un ejemplo o una prueba.' }
  }),
  f('fehler', 'methode', 'aufgabe', 'Sprachmittlung: nur das Wesentliche für den Adressaten übertragen, nicht wörtlich übersetzen.', {
    werkzeug: 'klammer',
    ziel: {
      en: 'Mediation: give the key points for your reader – no word-for-word translation.',
      fr: "Médiation : l'essentiel pour le destinataire, pas de traduction mot à mot.",
      es: 'Mediación: lo esencial para el destinatario, sin traducir palabra por palabra.'
    }
  }),
  f('fehler', 'sprache', 'aufgabe', 'Überflüssig – streichen.', {
    werkzeug: 'streichen',
    ziel: { en: 'Not needed – delete.', fr: 'Inutile – à supprimer.', es: 'Innecesario – suprímelo.' }
  }),
  f('lob', 'sprache', 'aufgabe', 'Gelungene, idiomatische Wendung.', {
    ziel: { en: 'Good idiomatic phrase.', fr: 'Expression idiomatique réussie.', es: 'Expresión idiomática lograda.' }
  }),
  f('lob', 'sprache', 'aufgabe', 'Abwechslungsreicher Wortschatz – passende, nicht nur einfache Wörter.', {
    ziel: { en: 'Varied vocabulary – well-chosen, not just basic words.', fr: 'Vocabulaire varié et bien choisi.', es: 'Vocabulario variado y bien elegido.' }
  }),
  f('lob', 'aufbau', 'aufgabe', 'Klar gegliedert, gut verknüpft.', {
    ziel: { en: 'Clearly structured and well linked.', fr: 'Bien structuré et bien enchaîné.', es: 'Bien estructurado y bien enlazado.' }
  }),
  f('lob', 'sprache', 'aufgabe', 'Komplexer Satz, korrekt gebaut.', {
    ziel: { en: 'Complex sentence, correctly built.', fr: 'Phrase complexe, correctement construite.', es: 'Oración compleja bien construida.' }
  }),
  f('hinweis', 'sprache', 'selbst', 'Den Text einmal nur auf die Verbformen hin durchlesen.', {
    ziel: {
      en: 'Read your text once just to check the verb forms.',
      fr: 'Relire le texte une fois uniquement pour les verbes.',
      es: 'Lee tu texto una vez solo para revisar los verbos.'
    }
  }),
  f('hinweis', 'aufbau', 'prozess', 'Vor dem Schreiben Stichpunkte zu jedem Punkt der Aufgabe notieren.', {
    ziel: {
      en: 'Before writing, note key words for each point of the task.',
      fr: 'Avant d’écrire, noter des mots-clés pour chaque point.',
      es: 'Antes de escribir, apunta palabras clave para cada punto.'
    }
  }),
  f('frage', 'inhalt', 'prozess', 'Warum ist das so? Begründung ergänzen.', {
    ziel: { en: 'Why? Give a reason.', fr: 'Pourquoi ? Justifier.', es: '¿Por qué? Justifícalo.' }
  })
]

const MATHEMATIK: E[] = [
  f('fehler', 'methode', 'aufgabe', 'Rechenfehler – der Ansatz stimmt; der Rest ist als Folgefehler gewertet.'),
  f('fehler', 'methode', 'aufgabe', 'Ansatz fehlt – zuerst aufschreiben, welche Größe gesucht ist und wie sie zusammenhängt.', { werkzeug: 'einfuegen' }),
  f('fehler', 'methode', 'aufgabe', 'Begründung fehlt: Warum gilt dieser Schritt?', { werkzeug: 'einfuegen' }),
  f('fehler', 'methode', 'aufgabe', 'Vorzeichenfehler beim Umformen.'),
  f('fehler', 'methode', 'aufgabe', 'Einheit fehlt im Ergebnis.', { werkzeug: 'einfuegen' }),
  f('fehler', 'methode', 'aufgabe', 'Antwortsatz fehlt – das Ergebnis auf die Frage beziehen.', { werkzeug: 'einfuegen' }),
  f('fehler', 'methode', 'aufgabe', 'Gleichheitszeichen falsch verwendet – nur zwischen gleichen Werten.'),
  f('fehler', 'methode', 'aufgabe', 'Skizze/Zeichnung ungenau – Maße und Beschriftung ergänzen.'),
  f('fehler', 'methode', 'aufgabe', 'Ergebnis nicht plausibel – mit einer Überschlagsrechnung prüfen.'),
  f('fehler', 'sprache', 'aufgabe', 'Fachbegriff ungenau: {verbesserung}', { werkzeug: 'welle' }),
  f('lob', 'methode', 'aufgabe', 'Saubere Fallunterscheidung – alle Fälle bedacht.'),
  f('lob', 'methode', 'aufgabe', 'Lösungsweg nachvollziehbar dokumentiert.'),
  f('lob', 'methode', 'aufgabe', 'Geschickter Lösungsansatz – spart Rechenarbeit.'),
  f('hinweis', 'methode', 'selbst', 'Probe durch Einsetzen machen.'),
  f('hinweis', 'methode', 'prozess', 'Gegebenes und Gesuchtes zuerst notieren.'),
  f('frage', 'methode', 'prozess', 'Gilt das immer? Gegenbeispiel suchen.')
]

const NATURWISSENSCHAFT: E[] = [
  f('fehler', 'methode', 'aufgabe', 'Beobachtung und Deutung vermischt – zuerst nur beschreiben, dann erklären.', { werkzeug: 'klammer' }),
  f('fehler', 'methode', 'aufgabe', 'Hypothese fehlt oder ist nicht überprüfbar – als Wenn-dann-Satz formulieren.'),
  f('fehler', 'methode', 'aufgabe', 'Einheit fehlt.', { werkzeug: 'einfuegen' }),
  f('fehler', 'methode', 'aufgabe', 'Diagramm: Achsen beschriften (Größe und Einheit).'),
  f('fehler', 'methode', 'aufgabe', 'Versuchsaufbau unvollständig – Material und Skizze ergänzen.'),
  f('fehler', 'inhalt', 'aufgabe', 'Fachlich falsch: {verbesserung}', { zeichen: 'Inh' }),
  f('fehler', 'inhalt', 'aufgabe', 'Stoff- und Teilchenebene vermischt – Ebene klar benennen.', { werkzeug: 'klammer' }),
  f('fehler', 'sprache', 'aufgabe', 'Fachbegriff fehlt oder ist ungenau: {verbesserung}', { werkzeug: 'welle' }),
  f('fehler', 'inhalt', 'aufgabe', 'Zusammenhang nur behauptet – als Je-desto-Satz begründen.'),
  f('lob', 'sprache', 'aufgabe', 'Je-desto-Zusammenhang präzise formuliert.'),
  f('lob', 'methode', 'aufgabe', 'Sauber protokolliert – Beobachtung und Deutung getrennt.'),
  f('lob', 'inhalt', 'aufgabe', 'Fachlich genau erklärt.'),
  f('hinweis', 'methode', 'selbst', 'Prüfen: Stimmt die Deutung mit den Messwerten überein?'),
  f('frage', 'inhalt', 'prozess', 'Welche Fehlerquellen gibt es bei diesem Versuch?')
]

const GESELLSCHAFT: E[] = [
  f('fehler', 'methode', 'aufgabe', 'Operator „beurteilen" verlangt ein eigenes, begründetes Urteil – bisher nur Beschreibung.', { werkzeug: 'klammer' }),
  f('fehler', 'methode', 'aufgabe', 'Operator „analysieren": Aussagen der Quelle auf Absicht und Wirkung untersuchen, nicht nacherzählen.', {
    werkzeug: 'klammer'
  }),
  f('fehler', 'methode', 'aufgabe', 'Beleg fehlt – Material und Zeile angeben (M2, Z. …).', { werkzeug: 'einfuegen' }),
  f('fehler', 'methode', 'aufgabe', 'Sach- und Werturteil vermischt – erst sachlich klären, dann bewerten.', { werkzeug: 'klammer' }),
  f('fehler', 'methode', 'aufgabe', 'Quellenangaben fehlen – Autor, Zeit, Adressat, Absicht einordnen.'),
  f('fehler', 'methode', 'aufgabe', 'Nur eine Perspektive – die Gegenposition ergänzen.', { werkzeug: 'einfuegen' }),
  f('fehler', 'inhalt', 'aufgabe', 'Sachfehler: {verbesserung}', { zeichen: 'Inh' }),
  f('fehler', 'inhalt', 'aufgabe', 'Anachronismus – den Begriff der damaligen Zeit verwenden.', { werkzeug: 'welle' }),
  f('fehler', 'inhalt', 'aufgabe', 'Begründung fehlt: Warum? Ursache oder Folge benennen.', { werkzeug: 'einfuegen' }),
  f('fehler', 'methode', 'aufgabe', 'Karte: Legende und Maßstab bei der Auswertung nutzen.'),
  f('fehler', 'sprache', 'aufgabe', 'Fachbegriff ungenau: {verbesserung}', { werkzeug: 'welle' }),
  f('fehler', 'aufbau', 'aufgabe', 'Gedankensprung – Zusammenhang zwischen den Aussagen herstellen.', { zeichen: 'Log', werkzeug: 'einfuegen' }),
  f('lob', 'methode', 'aufgabe', 'Multiperspektivisch: beide Sichtweisen gegenübergestellt.'),
  f('lob', 'methode', 'aufgabe', 'Urteil klar begründet und am Material belegt.'),
  f('lob', 'inhalt', 'aufgabe', 'Sachkundig in den historischen Zusammenhang eingeordnet.'),
  f('hinweis', 'methode', 'prozess', 'Vor dem Schreiben den Operator markieren und klären, was er verlangt.'),
  f('hinweis', 'methode', 'selbst', 'Jede Aussage prüfen: Steht ein Beleg dabei?'),
  f('frage', 'inhalt', 'prozess', 'Wem nützt diese Darstellung?')
]

const ALLGEMEIN: E[] = [
  f('fehler', 'inhalt', 'aufgabe', 'Aufgabe nur teilweise bearbeitet – Aufgabenstellung noch einmal Punkt für Punkt abgleichen.', { werkzeug: 'klammer' }),
  f('fehler', 'inhalt', 'aufgabe', 'Inhaltlich ungenau: {verbesserung}', { zeichen: 'Inh' }),
  f('fehler', 'aufbau', 'aufgabe', 'Hier fehlt etwas – Begründung oder Beispiel ergänzen.', { werkzeug: 'einfuegen' }),
  f('fehler', 'sprache', 'aufgabe', 'Rechtschreibung: {verbesserung}', { zeichen: 'R' }),
  f('fehler', 'sprache', 'aufgabe', 'Fachbegriff verwenden: {verbesserung}', { werkzeug: 'welle' }),
  f('fehler', 'sprache', 'aufgabe', 'Überflüssig – streichen.', { werkzeug: 'streichen' }),
  f('lob', 'inhalt', 'aufgabe', 'Genau auf die Aufgabe bezogen – nichts Überflüssiges.'),
  f('lob', 'aufbau', 'aufgabe', 'Übersichtlich gegliedert und gut nachvollziehbar.'),
  f('hinweis', 'aufbau', 'selbst', 'Vor der Abgabe prüfen: Sind alle Teilaufgaben beantwortet?'),
  f('frage', 'inhalt', 'prozess', 'Woher weißt du das? Quelle angeben.')
]

const ROH: Record<ZeichenGruppe, E[]> = {
  deutsch: DEUTSCH,
  fremdsprache: FREMDSPRACHE,
  mathematik: MATHEMATIK,
  naturwissenschaft: NATURWISSENSCHAFT,
  gesellschaft: GESELLSCHAFT,
  allgemein: ALLGEMEIN
}

/** Die mitgelieferte Grundbank einer Fachgruppe */
export function grundbank(gruppe: ZeichenGruppe): BankEintrag[] {
  return (ROH[gruppe] ?? ALLGEMEIN).map((e, i) => ({ ...e, id: `grund-${gruppe}-${i}`, gruppe, quelle: 'grund' as const }))
}

/** Sprache der Randkommentare einer Rückmeldung: Zielsprache des Fachs (en/fr/es) oder Deutsch */
export function zielspracheVon(subjectId: string): Exclude<BankSprache, 'de'> | null {
  return subjectId === 'englisch' ? 'en' : subjectId === 'franzoesisch' ? 'fr' : subjectId === 'spanisch' ? 'es' : null
}

/** Sprache der Randkommentare einer Rückmeldung (Zielsprache als Vorgabe, umstellbar auf Deutsch) */
export function randSprache(meta: { subjectId: string; kommentarSprache?: 'de' | 'ziel' }): BankSprache {
  const z = zielspracheVon(meta.subjectId)
  return z && meta.kommentarSprache !== 'de' ? z : 'de'
}

export const SPRACH_NAME: Record<BankSprache, string> = { de: 'Deutsch', en: 'Englisch', fr: 'Französisch', es: 'Spanisch' }

/** Text eines Eintrags in der gewünschten Sprache (fehlt die Fassung: deutsch), Platzhalter ersetzt */
export function bankText(e: Pick<BankEintrag, 'text' | 'ziel'>, sprache: BankSprache, verbesserung = ''): string {
  const t = sprache !== 'de' ? e.ziel?.[sprache] ?? e.text : e.text
  return t
    .replace(/\{verbesserung\}/g, verbesserung.trim())
    .replace(/[:：]\s*$/, '')
    .replace(/\s+–\s*$/, '')
    .trim()
}

/** Wörter für die Suche: klein, ohne Satzzeichen */
const norm = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')

/**
 * Passende Einträge zur Stelle: gleiches Werkzeug, gleiches Zeichen und gleiche Art zuerst, dann Suche. Eigene und
 * die der Fachgruppe vor der Grundbank.
 */
export function passendeEintraege(
  liste: BankEintrag[],
  k: Partial<Pick<RandKommentar, 'art' | 'zeichen'>> & { werkzeug?: WerkzeugId },
  suche = '',
  max = 12
): BankEintrag[] {
  const s = norm(suche.trim())
  const punkte = (e: BankEintrag): number => {
    let p = 0
    if (k.werkzeug && e.werkzeug === k.werkzeug) p += 4
    if (k.zeichen && e.zeichen === k.zeichen) p += 5
    if (k.art && e.art === k.art) p += 3
    if (e.quelle === 'eigen') p += 2
    if (e.quelle === 'fach') p += 1
    return p
  }
  return liste
    .filter((e) => !s || norm(`${e.text} ${Object.values(e.ziel ?? {}).join(' ')} ${e.zeichen ?? ''}`).includes(s))
    .map((e, i) => ({ e, p: punkte(e), i }))
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .slice(0, max)
    .map((x) => x.e)
}

/** Eigenen Kommentar aus einer Randnotiz anlegen (für „In die Bank übernehmen") */
export function eintragAus(
  k: Pick<RandKommentar, 'art' | 'text' | 'zeichen' | 'markierung'>,
  gruppe: ZeichenGruppe,
  quelle: 'eigen' | 'fach',
  von?: string
): BankEintrag {
  const werkzeug: WerkzeugId | undefined =
    k.markierung === 'klammer' || k.markierung === 'einfuegen' || k.markierung === 'streichen' ? k.markierung : k.markierung === 'welle' ? 'welle' : undefined
  return {
    id: `${quelle}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    gruppe,
    bereich: k.zeichen && ['R', 'Z', 'Gr', 'T', 'Sb', 'A', 'W'].includes(k.zeichen) ? 'sprache' : 'inhalt',
    art: k.art,
    ebene: 'aufgabe',
    text: k.text.trim(),
    quelle,
    ...(k.zeichen ? { zeichen: k.zeichen } : {}),
    ...(werkzeug ? { werkzeug } : {}),
    ...(von ? { von } : {})
  }
}

/** Gespeicherte Einträge (Einstellungen, Fachvorgaben) bereinigen */
export function eintraegeBereinigt(roh: unknown, quelle: 'eigen' | 'fach', max = 300): BankEintrag[] {
  const arten = ['fehler', 'hinweis', 'lob', 'frage']
  return (Array.isArray(roh) ? roh : [])
    .map((x) => (x ?? {}) as Record<string, unknown>)
    .filter((x) => typeof x.text === 'string' && x.text.trim())
    .slice(0, max)
    .map((x, i) => ({
      id: String(x.id ?? `${quelle}-${i}`).slice(0, 60),
      gruppe: (String(x.gruppe ?? 'allgemein') as ZeichenGruppe) || 'allgemein',
      bereich: (['inhalt', 'aufbau', 'methode', 'sprache'].includes(String(x.bereich)) ? x.bereich : 'inhalt') as BankBereich,
      art: (arten.includes(String(x.art)) ? (x.art === 'frage' ? 'hinweis' : x.art) : 'hinweis') as RandKommentar['art'],
      ebene: (['aufgabe', 'prozess', 'selbst'].includes(String(x.ebene)) ? x.ebene : 'aufgabe') as BankEbene,
      text: String(x.text).trim().slice(0, 400),
      quelle,
      ...(typeof x.zeichen === 'string' && x.zeichen ? { zeichen: x.zeichen.slice(0, 8) } : {}),
      ...(typeof x.werkzeug === 'string' && x.werkzeug ? { werkzeug: x.werkzeug as WerkzeugId } : {}),
      ...(typeof x.von === 'string' && x.von ? { von: x.von.slice(0, 80) } : {})
    }))
}
