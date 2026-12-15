/**
 * Deckblätter für Arbeitsblätter.
 *
 * Das Deckblatt richtet sich an Lehrkräfte, nicht an Lernende: Wer eine Sammlung durchblättert
 * oder ein Blatt weitergibt, soll in Sekunden sehen, worum es geht, welches Fach und welcher
 * Jahrgang gemeint sind und ob Lösungen dabei sind.
 *
 * Es ist bewusst vom Design der Arbeitsblätter getrennt: Ein zurückhaltendes Blatt darf ein
 * kräftiges Deckblatt haben, und dieselbe Deckblattfarbe kann über verschiedene Fächer laufen.
 *
 * Die Vorgabe „Blau" stammt aus einem Deckblatt der Lehrkraft; die Farbwerte sind daraus
 * ausgelesen (dunkel #2F528F, mittel #B4C7E7, hell #DAE3F3).
 */
import {
  abdunkeln,
  akzentFarbe,
  akzentSchrift,
  aufhellen,
  fachMuster,
  geltendeFachfarbe,
  musterEbene,
  musterGroesse,
  type FachMuster,
} from "../../../shared/fachfarben";

export interface CoverDesign {
  id: string;
  label: string;
  /** Kräftige Farbe für Kopfbereich und Schrift darauf */
  dark: string;
  /** Mittlerer Ton für Flächen und Rahmen */
  mid: string;
  /** Heller Grund der unteren Hälfte */
  light: string;
  /** Schriftfarbe auf dunklem Grund */
  onDark: string;
  description: string;
  /** Muster des Fachs über der kräftigen Farbe (Farbe + Muster, 30.09.2026) – nur bei der Fachfarbe */
  muster?: FachMuster;
}

/** CSS-Variablen der Deckblattfarben – mit dem Muster des Fachs im Kopfbereich (CoverPage, Deckblattbilder) */
export const deckblattVariablen = (d: CoverDesign): Record<string, string> => ({
  // Neue Deckblätter (15.12.2026): tiefer Ton für Verläufe, Akzentfarbe zur Farbe (shared/fachfarben.ts › akzentFarbe)
  "--cover-tief": abdunkeln(d.dark, 0.42),
  "--cover-akzent": akzentFarbe(d.dark),
  "--cover-akzent-schrift": akzentSchrift(akzentFarbe(d.dark)),
  "--cover-dark": d.dark,
  "--cover-mid": d.mid,
  "--cover-light": d.light,
  "--cover-muster": musterEbene(d.muster, "mm"),
  "--cover-muster-groesse": musterGroesse(d.muster, "mm"),
});

export const COVER_DESIGNS: CoverDesign[] = [
  {
    id: "blau",
    label: "Blau",
    dark: "#2f528f",
    mid: "#b4c7e7",
    light: "#dae3f3",
    onDark: "#ffffff",
    description: "Die Vorlage: kräftiges Blau oben, heller Verlauf darunter.",
  },
  {
    id: "gruen",
    label: "Grün",
    dark: "#375623",
    mid: "#c5e0b4",
    light: "#e2f0d9",
    onDark: "#ffffff",
    description: "Ruhig und sachlich – passt zu Naturwissenschaften.",
  },
  {
    id: "rot",
    label: "Rot",
    dark: "#843c0c",
    mid: "#f8cbad",
    light: "#fbe5d6",
    onDark: "#ffffff",
    description:
      "Warm und auffällig – gut für Sprachen und Gesellschaftsfächer.",
  },
  {
    id: "violett",
    label: "Violett",
    dark: "#4a2a6d",
    mid: "#d6c7e8",
    light: "#ece5f4",
    onDark: "#ffffff",
    description: "Kräftig, aber nicht laut.",
  },
  {
    id: "anthrazit",
    label: "Anthrazit",
    dark: "#33383d",
    mid: "#c9ced3",
    light: "#e9ecef",
    onDark: "#ffffff",
    description: "Zurückhaltend und sehr gut kopierbar.",
  },
  {
    id: "sand",
    label: "Sand",
    dark: "#7f6000",
    mid: "#ffe699",
    light: "#fff2cc",
    onDark: "#ffffff",
    description: "Freundlich und hell – gut für die Unterstufe.",
  },
];

export const coverDesign = (id?: string): CoverDesign =>
  COVER_DESIGNS.find((d) => d.id === id) ?? COVER_DESIGNS[0];

/** Kennung der Deckblattfarbe, die der Fachfarbe folgt (Paket 10a) */
export const FACH_COVER_ID = "fach";

/**
 * Farben des Deckblatts für ein Blatt.
 *
 * Paket 10a: Ohne eigene Wahl folgt das Deckblatt der Fachfarbe – dunkel die Fachfarbe selbst,
 * mittel und hell daraus aufgehellt, so wie die mitgelieferten Farbsätze aufgebaut sind. Eine
 * ausdrücklich gewählte Deckblattfarbe (Blau, Grün …) behält Vorrang; bei „Farbe der Vorlage
 * verwenden" oder unbekanntem Fach bleibt es beim bisherigen Blau. Das neue Deckblatt aus
 * Paket 11 übernimmt diese Farbe.
 */
export function deckblattFarben(meta: {
  coverDesign?: string;
  subjectId?: string;
  vorlagenfarbe?: boolean;
}): CoverDesign {
  const eigene =
    meta.coverDesign && meta.coverDesign !== FACH_COVER_ID
      ? COVER_DESIGNS.find((d) => d.id === meta.coverDesign)
      : undefined;
  if (eigene) return eigene;
  const fach = geltendeFachfarbe(meta.subjectId, meta.vorlagenfarbe);
  if (!fach) return COVER_DESIGNS[0];
  return {
    id: FACH_COVER_ID,
    label: "Fachfarbe",
    dark: fach,
    mid: aufhellen(fach, 0.65),
    light: aufhellen(fach, 0.85),
    onDark: "#ffffff",
    description: "Folgt der Farbe des Fachs aus den Einstellungen.",
    muster: fachMuster(meta.subjectId) ?? undefined,
  };
}

/**
 * Mitgelieferter Fuchs, solange keiner erzeugt wurde.
 * Bewusst eine schlichte Zeichnung: Sie druckt sauber und kostet kein Kontingent.
 */
export function foxPlaceholder(dark: string, mid: string): string {
  // Neu gezeichnet (15.12.2026, Befund „grobe Platzhalterzeichnung"): Fuchs in seinen eigenen Farben auf hellem Grund
  void dark;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <circle cx="60" cy="60" r="58" fill="${mid}" opacity="0.35"/>
  <path d="M22 52 L30 14 L56 40 Z" fill="#e8743b"/><path d="M98 52 L90 14 L64 40 Z" fill="#e8743b"/>
  <path d="M29 47 L33 25 L47 39 Z" fill="#2b2b2b"/><path d="M91 47 L87 25 L73 39 Z" fill="#2b2b2b"/>
  <path d="M60 33c24 0 40 16 40 36 0 8-4 14-10 18L60 106 30 87c-6-4-10-10-10-18 0-20 16-36 40-36z" fill="#f08a4b"/>
  <path d="M60 64c11 0 23 7 31 23L60 106 29 87c8-16 20-23 31-23z" fill="#fff6ee"/>
  <circle cx="45" cy="64" r="5.2" fill="#1d2b3a"/><circle cx="75" cy="64" r="5.2" fill="#1d2b3a"/>
  <circle cx="46.8" cy="62.3" r="1.7" fill="#fff"/><circle cx="76.8" cy="62.3" r="1.7" fill="#fff"/>
  <path d="M53.5 90c0-3.4 3-5.4 6.5-5.4s6.5 2 6.5 5.4-3 4.6-6.5 4.6-6.5-1.2-6.5-4.6z" fill="#1d2b3a"/>
  <path d="M60 95v4" stroke="#1d2b3a" stroke-width="2" stroke-linecap="round"/>
</svg>`;
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}

/**
 * Kurztext des Deckblatts: der eigene, sonst das Lernziel des Blattes (15.12.2026 – vorher blieb die Fläche leer, wenn
 * niemand einen Satz eintrug). Ein ausdrücklich geleerter Text (leere Zeichenkette) bleibt leer.
 */
export function deckblattKurztext(meta: { coverText?: string; learningGoals?: string }): string {
  if (meta.coverText !== undefined) return meta.coverText;
  const ziel = (meta.learningGoals ?? "").split(/\n|;/)[0]?.trim() ?? "";
  if (!ziel) return "";
  const satz = ziel.charAt(0).toUpperCase() + ziel.slice(1);
  return /[.!?]$/.test(satz) ? satz : `${satz}.`;
}

/** Bildstil der KI-Maskottchen (15.12.2026): einheitlich flach, mit Gegenstand zum Thema, auf Neongrün zum Freistellen */
const MASKOTTCHEN_STIL = [
  "Stil: moderne, flache Vektor-Illustration wie in einem hochwertigen Schulbuch-Verlagskatalog – klare Formen, weiche Schattierung in wenigen Tönen, keine dicken schwarzen Konturen.",
  "Freundlicher, aufgeweckter Gesichtsausdruck, Brustbild leicht schräg, mittig, mit etwas Rand.",
  "Hintergrund vollflächig reines Neongrün (#00FF00) ohne Verlauf und ohne Schatten – er wird danach entfernt. Kein Grün an der Figur.",
  "Bild ohne Text, ohne Buchstaben, ohne Zahlen, ohne Logos und Marken, keine realen Personen.",
].join(" ");

/** Gegenstand in der Hand: passend zum Thema, aber ohne Fachliches zu behaupten */
const gegenstand = (subject: string, topic: string): string =>
  topic
    ? `Die Figur hält einen einfachen Gegenstand, der sofort an das Thema „${topic}" (Fach ${subject}) denken lässt – z. B. eine Filmklappe bei Filmthemen, ein Mikroskop bei Zellen, eine Landkarte bei Erdkunde.`
    : `Die Figur hält einen einfachen Gegenstand, der zum Fach ${subject} passt.`;

/**
 * Auftrag für das KI-Bild.
 * Der Fuchs soll zum Fach passen, aber nichts Fachliches behaupten – er ist Schmuck,
 * kein Material.
 */
export function foxPrompt(subject: string, topic: string): string {
  return [
    `Maskottchen für das Deckblatt eines Unterrichtsmaterials: ein freundlicher, leicht vermenschlichter Fuchs in natürlichen Fuchsfarben (Orange, Weiß, dunkle Ohrspitzen).`,
    gegenstand(subject, topic),
    MASKOTTCHEN_STIL,
  ].join(" ");
}

/** Wie `foxPrompt`, für ein anderes Tier (render/maskottchen.ts › tierPrompt) */
export function tierMaskottchenPrompt(wer: string, subject: string, topic: string): string {
  return [`Maskottchen für das Deckblatt eines Unterrichtsmaterials: ${wer}, leicht vermenschlicht, in natürlichen Farben.`, gegenstand(subject, topic), MASKOTTCHEN_STIL].join(" ");
}

/**
 * Themenbild des Deckblatts „Themenbild" (15.12.2026): eine stimmungsvolle Szene zum Thema als breiter Bildstreifen,
 * ohne Text – die App färbt es in der Fachfarbe ein und setzt den Titel darauf.
 */
export function themenbildPrompt(subject: string, topic: string, title: string): string {
  return [
    `Breites Titelbild (Querformat 16:9) für das Deckblatt eines Unterrichtsmaterials im Fach ${subject}: „${title || topic}".`,
    topic ? `Thema: ${topic}. Zeige eine stimmungsvolle, sofort verständliche Szene oder Gegenstände zum Thema.` : "",
    "Hochwertige, ruhige Illustration im Stil eines Verlagscovers, weiche Lichtstimmung, eher dunkle untere Bildhälfte (dort steht später der Titel).",
    "Ohne Text, Buchstaben, Logos und Marken; keine erkennbaren realen Personen, keine Filmplakate oder Szenen aus echten Filmen.",
  ]
    .filter(Boolean)
    .join(" ");
}
