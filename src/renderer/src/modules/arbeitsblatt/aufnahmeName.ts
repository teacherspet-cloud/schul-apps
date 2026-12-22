/*
 * NAME DER AUFNAHME (22.12.2026, Befund „Neuvertonen überschreibt die Kopie"): Die Vertonung lag als `<Baustein>.mp3` im
 * Hörtext-Ordner des Kontos, und die QR-Freigabe hängt am Dateinamen. „Kopie anlegen" behält die Kennungen der Bausteine –
 * wer die Kopie neu vertonte, überschrieb die Aufnahme des Originals, und dessen QR-Code spielte plötzlich die neue
 * Fassung. Jetzt gehört die Dokumentkennung zum Namen: Eine Kopie schreibt in ihre eigene Datei, neu vertonen im
 * selben Material ersetzt weiter nur dessen Aufnahme (QR-Adresse bleibt). Ältere Aufnahmen (`<Baustein>.mp3`) bleiben
 * unberührt; erst ihre nächste Vertonung bekommt den neuen Namen und eine neue Adresse.
 */

/** Kennung für audio.speak bzw. den Import: Dokument zuerst, damit das Kürzen auf 76 Zeichen sie nie abschneidet */
export const aufnahmeKennung = (docId: string, blockId: string): string => `${docId}-${blockId}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 76) || blockId
