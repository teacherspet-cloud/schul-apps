/**
 * Quellenangabe ohne eigenes „Quelle:" (08.12.2026, Befund der Lehrkraft am Blatt „Review of Belfast": „Quelle: Quelle: …")
 * – die KI schreibt den Vorsatz oft mit, das Blatt setzt ihn selbst davor. Auch „Source:", „Quellenangabe:", „Fuente:".
 */
export const ohneQuellenVorsatz = (s: string | undefined | null): string =>
  String(s ?? '').replace(/^\s*(?:(?:quelle|quellenangabe|source|sources|fuente|fonte)\s*:\s*)+/i, '')
