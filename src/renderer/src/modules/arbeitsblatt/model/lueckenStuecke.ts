/*
 * Lückentext in natürliche Stücke – EINE Aufteilung für Vorschau/PDF (render/Answers.tsx) und Word (export/docx).
 * Bis 01.12.2026 setzte Word den ganzen Lückentext als einen Absatz: Ausfüll-Listen („Ort 2: 52° N, 10° [[W]]",
 * „Breite: [[…]]") liefen in eine Zeile zusammen, Zwischenüberschriften verloren ihr Fett.
 */
/**
 * Ein natürliches Stück eines Lückentextes: ein Absatz oder ein Listenpunkt (01.10.2026).
 *
 * `start`/`ende` sind Zeilen der Quelle [start, ende) – darüber wird beim Bearbeiten genau dieses
 * Stück ersetzt. Einzelne Zeilenumbrüche innerhalb eines Absatzes trennen nichts: `RichText`
 * setzt sie als Leerzeichen, der Absatz fließt – mitten darin wäre mitten im Satz.
 */
export interface LueckenStueck {
  start: number
  ende: number
  text: string
  art: 'absatz' | 'punkt' | 'formel' | 'titel'
}

/*
 * Ausfüll-Listen (18.11.2026, Befund der Lehrkraft: „Maya's flat 1 Books on Maya's shelves: ___ 2 Colour of the cooker:
 * ___ Leo's house 3 …" stand in EINER Zeile). Die KI schreibt solche Aufgaben Zeile für Zeile – mit Nummer ohne Punkt
 * („1 Books …"), als „Stichwort: [[Lösung]]" und mit Zwischenüberschriften. Als Absatz gelesen floss alles zusammen.
 */
/** Listenzeile: Aufzählungszeichen, „1." / „1)" oder eine bloße Nummer vor einer Zeile mit Lücke oder Doppelpunkt */
export const istPunktZeile = (z: string): boolean => /^\s*[-•*]\s+/.test(z) || /^\s*\d+[.)]\s+/.test(z) || (/^\s*\d{1,2}\s+\S/.test(z) && /\[\[|:/.test(z))
/** „Stichwort: [[Lösung]]" bzw. „Stichwort: … [[Lösung]]" – eine Zeile einer Ausfüll-Liste */
const istEintragZeile = (z: string): boolean => /^[^.!?\[]{1,60}:\s*\S/.test(z.trim()) && /\[\[/.test(z)
/** Zwischenüberschrift: kurz, ohne Lücke, ohne Satzende – nur vor einer Listenzeile */
const istTitelZeile = (z: string): boolean => {
  const t = z.trim()
  return t.length > 0 && t.length <= 60 && !/\[\[/.test(t) && !/[.!?,;]$/.test(t) && !istPunktZeile(t)
}

export function lueckenStuecke(source: string): LueckenStueck[] {
  const zeilen = (source ?? '').replace(/\r\n?/g, '\n').split('\n')
  const aus: LueckenStueck[] = []
  let absatz: number | null = null
  const schliessen = (bis: number): void => {
    if (absatz === null) return
    aus.push({ start: absatz, ende: bis, text: zeilen.slice(absatz, bis).join('\n'), art: 'absatz' })
    absatz = null
  }
  zeilen.forEach((z, i) => {
    if (!z.trim()) return schliessen(i)
    if (/^\s*\$\$[\s\S]+?\$\$\s*$/.test(z)) {
      schliessen(i)
      aus.push({ start: i, ende: i + 1, text: z, art: 'formel' })
      return
    }
    if (istPunktZeile(z)) {
      schliessen(i)
      aus.push({ start: i, ende: i + 1, text: z, art: 'punkt' })
      return
    }
    if (absatz === null) absatz = i
  })
  schliessen(zeilen.length)
  // Absätze, deren Zeilen alle „Stichwort: [[Lösung]]" sind (oder Überschriften davor), Zeile für Zeile setzen
  const fein: LueckenStueck[] = []
  for (const st of aus) {
    const zz = zeilen.slice(st.start, st.ende)
    if (st.art === 'absatz' && zz.length > 1 && zz.every((z) => istEintragZeile(z) || istTitelZeile(z)) && zz.some(istEintragZeile)) {
      zz.forEach((z, k) => fein.push({ start: st.start + k, ende: st.start + k + 1, text: z, art: 'punkt' }))
    } else fein.push(st)
  }
  // Einzeilige Absätze ohne Lücke direkt vor einer Listenzeile sind Zwischenüberschriften („Maya's flat")
  return fein.map((st, k) =>
    st.art !== 'formel' && st.ende - st.start === 1 && istTitelZeile(st.text) && fein[k + 1]?.art === 'punkt' ? { ...st, art: 'titel' } : st
  )
}
