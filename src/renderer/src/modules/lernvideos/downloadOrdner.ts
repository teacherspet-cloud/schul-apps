/**
 * Download-Ordner für den NotebookLM-Rückweg (10.12.2026, NotebookLmHelfer.tsx): Griff des Ordners in IndexedDB
 * (File System Access API, nur Lesen – Edge/Chrome) und die Suche nach einem neuen, fertig geladenen Video.
 */
/* ---------------------------------------------------------------- Ordnergriff (IndexedDB) */

export interface OrdnerGriff {
  name: string
  values: () => AsyncIterable<{ kind: 'file' | 'directory'; name: string; getFile?: () => Promise<File> }>
  queryPermission?: (o: { mode: 'read' }) => Promise<PermissionState>
  requestPermission?: (o: { mode: 'read' }) => Promise<PermissionState>
}

const DB = 'schulapps-lernvideo'
const STORE = 'griffe'
const SCHLUESSEL = 'downloads'

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fehler) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fehler(r.error)
  })
}
export async function griffLesen(): Promise<OrdnerGriff | null> {
  try {
    const d = await db()
    return await new Promise((ok) => {
      const r = d.transaction(STORE).objectStore(STORE).get(SCHLUESSEL)
      r.onsuccess = () => ok((r.result as OrdnerGriff) ?? null)
      r.onerror = () => ok(null)
    })
  } catch {
    return null
  }
}
export async function griffSpeichern(g: OrdnerGriff | null): Promise<void> {
  const d = await db()
  await new Promise<void>((ok, fehler) => {
    const t = d.transaction(STORE, 'readwrite')
    if (g) t.objectStore(STORE).put(g, SCHLUESSEL)
    else t.objectStore(STORE).delete(SCHLUESSEL)
    t.oncomplete = () => ok()
    t.onerror = () => fehler(t.error)
  })
}

/** Kann dieser Browser einen Ordner lesen? (Edge, Chrome; nicht Firefox, Safari, iPad) */
export const ordnerMoeglich = (): boolean => typeof window !== 'undefined' && 'showDirectoryPicker' in window

const VIDEO = /\.(mp4|webm|mov)$/i

/**
 * Neues Video im Ordner: geändert nach `seit`, fertig heruntergeladen (keine .crdownload/.part) und seit der letzten
 * Abfrage gleich groß. Liefert das neueste.
 */
export async function neuesVideo(g: OrdnerGriff, seit: number, groessen: Map<string, number>): Promise<File | null> {
  let bestes: File | null = null
  for await (const e of g.values()) {
    if (e.kind !== 'file' || !VIDEO.test(e.name) || !e.getFile) continue
    const f = await e.getFile()
    if (f.lastModified < seit - 5000 || !f.size) continue
    const vorher = groessen.get(f.name)
    groessen.set(f.name, f.size)
    if (vorher !== f.size) continue
    if (!bestes || f.lastModified > bestes.lastModified) bestes = f
  }
  return bestes
}

