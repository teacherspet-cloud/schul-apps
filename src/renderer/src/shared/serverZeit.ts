/**
 * Uhr des Servers (01.12.2026, Befund der Lehrkraft: „wenn man in Meine Klassen Vokabeln/Grammatik hinzufügt, muss man
 * die Seite neu laden, bevor es angezeigt wird").
 *
 * Ursache: Freigaben tragen die Zeit des SERVERS (`zeit`, `geplantAb`), verglichen wurde mit der Uhr des Rechners
 * (`Date.now()`). Geht der Rechner auch nur Sekunden nach (gemessen 1,7 s, Windows-Zeitdienst aus), war ein eben
 * hinzugefügter Abschnitt „noch nicht frei" – und die einmal berechnete Liste zeigte ihn erst nach dem Neuladen.
 *
 * Jede Serverantwort trägt ihre Uhrzeit im Kopf `Date` (sekundengenau). Daraus der Abstand zur eigenen Uhr – nach
 * oben gerundet (die Serverzeit liegt in [Date, Date + 1 s)): Lieber zeigt eine Liste etwas eine Sekunde zu früh als
 * Freigegebenes bis zum Neuladen gar nicht.
 */
let abstand = 0

/** Den Kopf `Date` einer Serverantwort auswerten */
export function serverUhrMerken(datum: string | null | undefined, jetzt = Date.now()): void {
  if (!datum) return
  const d = Date.parse(datum)
  if (!Number.isFinite(d)) return
  const a = d + 1000 - jetzt
  // Unplausibles (Zwischenspeicher, kaputte Uhr) nicht übernehmen
  if (Math.abs(a) < 864e5) abstand = a
}

/** „Jetzt" nach der Uhr des Servers – für Vergleiche mit Zeiten, die der Server vergeben hat */
export const serverJetzt = (): number => Date.now() + abstand

/** Nur für Tests */
export const serverAbstand = (): number => abstand
