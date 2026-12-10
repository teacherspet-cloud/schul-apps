/**
 * Suche nach Lernenden für Freigaben an Einzelne (10.12.2026, Wunsch der Lehrkraft: „intelligente Suchfunktion und
 * Mehrfachauswahl"): mehrere Wörter in beliebiger Reihenfolge (Vor- und Nachname, Klasse), Groß/klein, Umlaute und
 * Akzente egal („jurgen", „juergen" → Jürgen), Wortanfänge genügen. Eine Klassen-Angabe („7b") bietet zusätzlich
 * „alle aus 7b" an.
 */

export interface LernendeEintrag {
  benutzer: string
  name: string
  klasse: string
  /** In einer eigenen Lerngruppe der Lehrkraft */
  eigen?: boolean
  /** Weiterer Suchbegriff, z. B. der IServ-Benutzername eines verbundenen Gastkontos (10.12.2026) */
  auch?: string
}

/** Für den Vergleich: klein, ohne Akzente, ä/ö/ü/ß wie ae/oe/ue/ss geschrieben */
export function normiert(s: string): string {
  return s
    .toLocaleLowerCase('de')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
/** Zusätzlich ohne Umlaut-Ersatz („jurgen" für „Jürgen") */
const flach = (s: string): string => normiert(s.replace(/ä/gi, 'a').replace(/ö/gi, 'o').replace(/ü/gi, 'u'))

/** Passt die Eingabe? Jedes Wort der Eingabe muss den Anfang eines Wortes im Namen oder die Klasse treffen */
export function passtLernende(l: LernendeEintrag, eingabe: string): boolean {
  const woerter = normiert(eingabe).split(' ').filter(Boolean)
  if (!woerter.length) return true
  const teile = [...new Set([...normiert(l.name).split(' '), ...flach(l.name).split(' '), ...normiert(l.auch ?? '').split(' '), normiert(l.klasse).replace(/ /g, '')])].filter(Boolean)
  const klasse = normiert(l.klasse).replace(/ /g, '')
  return woerter.every((w) => teile.some((t) => t.startsWith(w)) || (klasse !== '' && klasse === w.replace(/ /g, '')))
}

/** Treffer: eigene Lerngruppen zuerst, dann nach Klasse und Name */
export function sucheLernende<L extends LernendeEintrag>(liste: L[], eingabe: string, max = 60): L[] {
  return liste
    .filter((l) => passtLernende(l, eingabe))
    .sort(
      (a, b) =>
        Number(Boolean(b.eigen)) - Number(Boolean(a.eigen)) ||
        a.klasse.localeCompare(b.klasse, 'de', { numeric: true }) ||
        a.name.localeCompare(b.name, 'de')
    )
    .slice(0, max)
}

/** Nennt die Eingabe genau eine Klasse („7b", „Klasse 7b")? Dann ihre Lernenden – für „alle aus 7b" */
export function klasseAusEingabe<L extends LernendeEintrag>(liste: L[], eingabe: string): { klasse: string; lernende: L[] } | null {
  const w = normiert(eingabe).replace(/^klasse /, '').replace(/ /g, '')
  if (!w) return null
  const treffer = [...new Set(liste.map((l) => l.klasse).filter((k) => k && normiert(k).replace(/ /g, '') === w))]
  if (treffer.length !== 1) return null
  return { klasse: treffer[0], lernende: liste.filter((l) => l.klasse === treffer[0]) }
}
