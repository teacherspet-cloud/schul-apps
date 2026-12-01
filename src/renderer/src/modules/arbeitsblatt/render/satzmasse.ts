/**
 * SATZMASSE, die Vorschau/PDF (ws.css) und Word (export/docx) gemeinsam haben (01.12.2026).
 *
 * Befund Gradnetz-Blatt: Word setzte Materialtexte mit 1,5-fachem Word-Abstand (≈ 1,75 der Schrift), die App mit
 * dem Zeilenabstand des Blattes (1,35) – Seite 1 blieb in Word leer, das Blatt hatte eine Seite mehr. Ursache: Word-
 * Export und Stylesheet trugen die Maße je für sich, nichts verglich sie.
 *
 * Jetzt liest Word die Werte von hier, und tests/docxParitaet.test.ts prüft, dass ws.css dieselben Zahlen enthält.
 * Wer ein Maß ändert, ändert es HIER und im Stylesheet – sonst schlägt der Test an.
 */
export const SATZ = {
  /** Texte mit Zeilennummern: `.ws-text-numbered .ws-text-body { line-height }` */
  zeileNummerierterText: 1.5,
  /** Lückentexte: `.ws-gaptext { line-height }` */
  zeileLueckentext: 2,
  /** Erstzeileneinzug ab dem zweiten Absatz nummerierter Texte: `.ws-text-numbered .ws-paragraph + .ws-paragraph .rt-p:first-child { text-indent }` (em) */
  einzugFolgeabsatzEm: 1.2,
  /** Wortzahl unter dem Material: `.ws-wortzahl { font-size }` (em) */
  wortzahlSchrift: 0.85
} as const

/** Zeilenabstand des Blattes, wenn weder Design noch Lernprofil einen nennen (render/SheetPages.tsx › pageInfoFor) */
export const ZEILE_STANDARD = 1.35

/** Texte mit Zeilennummern: Einzug des Textes (`.ws-text-numbered .ws-text-body { padding-left }`, mm) */
export const ZEILENNUMMER_EINZUG_MM = 8
/** Spalte der Zeilennummern (`.ws-line-numbers { width }`, mm) – rechtsbündig, der Rest ist Abstand zum Text */
export const ZEILENNUMMER_SPALTE_MM = 6
/** Schriftgröße der Zeilennummern (`.ws-line-numbers small { font-size }`, em) und Farbe (`color`) */
export const ZEILENNUMMER_SCHRIFT = 0.7
export const ZEILENNUMMER_FARBE = '666666'
