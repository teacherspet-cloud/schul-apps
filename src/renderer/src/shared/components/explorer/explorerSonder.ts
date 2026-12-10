/**
 * Sonderbereiche im Explorer (09.12.2026, Etappe 2; abgestimmt 03.12.2026): unter den Fächern stehen eigene Zweige für
 * Unterrichtsreihen (je Reihe ein Ordner mit ihren Materialien), freigegebene Blätter und Elternbriefe (Schuljahr ›
 * Klasse). Es sind besondere Ordner: öffnen ja, verschieben, umbenennen oder löschen nein – das bleibt in ihren
 * Programmen.
 *
 * Ort im Explorer: `spezial` = 'reihen' | 'reihe:<id>' | 'freigaben' | 'eltern' | 'eltern:<Schuljahr>' |
 * 'eltern:<Schuljahr>:<Klasse>'.
 */

export const SONDER_WURZELN = ['reihen', 'freigaben', 'eltern', 'fachschaft', 'papierkorb'] as const
export type SonderWurzel = (typeof SONDER_WURZELN)[number]

export const SONDER_NAME: Record<SonderWurzel, string> = {
  reihen: 'Unterrichtsreihen',
  freigaben: 'Freigegebene Blätter',
  eltern: 'Elternbriefe',
  // Etappe 3 (09.12.2026): Material der Fachschaft – nur lesen, Ziehen in einen eigenen Ordner = eigene Kopie
  fachschaft: 'Fachschaft',
  // Etappe 4 (09.12.2026): gelöschtes Material 30 Tage
  papierkorb: 'Papierkorb'
}

/** Programme, deren Material beim Löschen in den Papierkorb kommt (wie KORB_ARTEN in main/services/storage/papierkorb.ts) */
export const KORB_PROGRAMME = ['arbeitsblatt', 'vokabeltest', 'klassenarbeit', 'lernzielkontrolle', 'grammatiktest', 'elternbrief', 'tafelbild']
export const kommtInPapierkorb = (moduleId: string | undefined): boolean => KORB_PROGRAMME.includes(moduleId ?? '')

/** Schuljahr eines Datums: ab August das neue („2026/27") */
export function schuljahrVon(iso: string | undefined): string {
  const d = new Date(iso ?? '')
  if (Number.isNaN(d.getTime())) return 'Ohne Datum'
  const j = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1
  return `${j}/${String((j + 1) % 100).padStart(2, '0')}`
}

/** Klasse eines Elternbriefs aus seiner Angabe „Klasse 5a" – sonst „Ohne Klasse" */
export function klasseVon(angabe: string | undefined): string {
  const m = /klasse\s+(.+)/i.exec(angabe ?? '')
  return m ? m[1].trim() : 'Ohne Klasse'
}

export interface Brief {
  id: string
  name: string
  updatedAt: string
  createdAt?: string
  subjectLabel?: string
}

/** Elternbriefe → Schuljahr › Klasse (neueste Schuljahre zuerst, Klassen natürlich sortiert, „Ohne Klasse" zuletzt) */
export function elternBaum<B extends Brief>(briefe: B[]): { jahr: string; klassen: { klasse: string; briefe: B[] }[] }[] {
  const jahre = new Map<string, Map<string, B[]>>()
  for (const b of briefe) {
    const j = schuljahrVon(b.createdAt || b.updatedAt)
    const k = klasseVon(b.subjectLabel)
    const m = jahre.get(j) ?? new Map<string, B[]>()
    m.set(k, [...(m.get(k) ?? []), b])
    jahre.set(j, m)
  }
  const kSort = (a: string, b: string): number =>
    a === 'Ohne Klasse' ? 1 : b === 'Ohne Klasse' ? -1 : a.localeCompare(b, 'de', { numeric: true })
  return [...jahre.entries()]
    .sort(([a], [b]) => (a === 'Ohne Datum' ? 1 : b === 'Ohne Datum' ? -1 : b.localeCompare(a)))
    .map(([jahr, m]) => ({
      jahr,
      klassen: [...m.entries()]
        .sort(([a], [b]) => kSort(a, b))
        .map(([klasse, liste]) => ({ klasse, briefe: [...liste].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)) }))
    }))
}

/** Teile eines Sonder-Orts: ['eltern', '2026/27', '5a'] bzw. ['reihe', '<id>'] */
export function sonderTeile(s: string): string[] {
  if (s.startsWith('reihe:')) return ['reihe', s.slice(6)]
  if (s.startsWith('fachschaft:')) return ['fachschaft', s.slice(11)]
  if (s.startsWith('eltern:')) {
    const rest = s.slice(7)
    const i = rest.indexOf(':')
    return i < 0 ? ['eltern', rest] : ['eltern', rest.slice(0, i), rest.slice(i + 1)]
  }
  return [s]
}

/** Eine Ebene höher; null = „Alle Fächer" */
export function sonderHoch(s: string): string | null {
  const t = sonderTeile(s)
  if (t[0] === 'reihe') return 'reihen'
  if (t[0] === 'fachschaft' && t.length === 2) return 'fachschaft'
  if (t[0] === 'eltern' && t.length === 3) return `eltern:${t[1]}`
  if (t[0] === 'eltern' && t.length === 2) return 'eltern'
  return null
}

/** Stücke der Adresszeile (ohne „Alle Fächer"): Name und Ziel */
export function sonderPfad(s: string, reiheName: (id: string) => string, fachName: (id: string) => string = (x) => x): { name: string; ziel: string }[] {
  const t = sonderTeile(s)
  if (t[0] === 'fachschaft') return [{ name: SONDER_NAME.fachschaft, ziel: 'fachschaft' }, ...(t[1] ? [{ name: fachName(t[1]), ziel: s }] : [])]
  if (t[0] === 'reihe') return [{ name: SONDER_NAME.reihen, ziel: 'reihen' }, { name: reiheName(t[1]), ziel: s }]
  if (t[0] === 'eltern')
    return [
      { name: SONDER_NAME.eltern, ziel: 'eltern' },
      ...(t[1] ? [{ name: `Schuljahr ${t[1]}`, ziel: `eltern:${t[1]}` }] : []),
      ...(t[2] ? [{ name: t[2] === 'Ohne Klasse' ? t[2] : `Klasse ${t[2]}`, ziel: s }] : [])
    ]
  if (t[0] === 'freigaben') return [{ name: SONDER_NAME.freigaben, ziel: 'freigaben' }]
  if (t[0] === 'papierkorb') return [{ name: SONDER_NAME.papierkorb, ziel: 'papierkorb' }]
  if (t[0] === 'reihen') return [{ name: SONDER_NAME.reihen, ziel: 'reihen' }]
  return []
}
