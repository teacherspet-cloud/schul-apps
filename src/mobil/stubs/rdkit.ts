/**
 * iPad-App (22.12.2026): kein RDKit – der WKWebView darf kein WebAssembly übersetzen (CSP), und die App soll klein
 * bleiben. Ohne Prüfung gelten nur die Stoffe der Molekülliste (escapeStruktur.ts lehnt andere ab).
 */
import type { SmilesErgebnis } from '@shared/chemie/smiles'

export async function smilesListePruefen(liste: unknown): Promise<SmilesErgebnis[] | null> {
  if (!Array.isArray(liste)) throw new Error('Erwartet wird eine Liste von Stoffen.')
  return null
}
