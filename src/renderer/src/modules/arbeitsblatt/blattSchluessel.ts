/**
 * Lösungsschlüssel einer Aufgabe für die automatische Prüfung beim Einreichen (08.10.2026, shared/blattPruefung.ts).
 *
 * Aus den Antwortformen mit festen Lösungen – Ankreuzen, Richtig/Falsch, Lückentext, Zuordnen, Ordnen –, je
 * Teilaufgabe (Index wie a, b, c …; -1 = Aufgabe ohne Teilaufgaben). Schreib-, Tabellen- und Zeichenaufgaben fehlen
 * hier: Sie bewertet die KI. Der Schlüssel geht wie die Erwartung nur an den Server.
 */
import { plainText } from '../../shared/richtext/parse'
import type { AufgabenSchluessel, SchluesselTeil } from '@shared/blattPruefung'
import { lueckenLoesungen } from '@shared/blattPruefung'
import type { Answer, DiktatBlock, TaskBlock, WsBlock } from './model/types'
import { diktatOhnePausen } from './didactics/diktat'

function teilVon(a: Answer, teil: number, tabellen = false): SchluesselTeil | null {
  switch (a.kind) {
    case 'multipleChoice': {
      const optionen = (a.options ?? []).map((o) => plainText(o).trim())
      const richtig = (a.correct ?? []).filter((i) => i >= 0 && i < optionen.length)
      return optionen.length > 1 && richtig.length ? { teil, art: 'mc', optionen, richtig } : null
    }
    case 'trueFalse':
      return a.statements?.length ? { teil, art: 'rf', aussagen: a.statements.map((s) => plainText(s.text).trim()), werte: a.statements.map((s) => s.isTrue) } : null
    case 'gapText': {
      const loesungen = lueckenLoesungen(a.gapText ?? '')
      return loesungen.length ? { teil, art: 'luecke', loesungen } : null
    }
    case 'matching':
      // Nur vollständige Zuordnungen – eine fehlende Lösung ließe sich nicht prüfen
      return a.left?.length && a.pairs?.length >= a.left.length && a.pairs.slice(0, a.left.length).every((p) => p >= 0 && p < a.right.length)
        ? { teil, art: 'zuordnen', paare: a.pairs.slice(0, a.left.length) }
        : null
    case 'ordering': {
      if (!a.items?.length) return null
      const anzeige = a.displayOrder?.length === a.items.length ? a.displayOrder : a.items.map((_, i) => i)
      return { teil, art: 'ordnen', nummern: anzeige.map((k) => k + 1) }
    }
    case 'tableFill': {
      // Nur im Escape Room (18.12.2026): leere Zellen mit fester Lösung prüft das Programm – sonst bewertet die KI
      if (!tabellen) return null
      const zellen = a.rows.flatMap((row, r) =>
        row.flatMap((zelle, c) => {
          const loesung = plainText(a.solutionRows?.[r]?.[c] ?? '').trim()
          return !String(zelle ?? '').trim() ? [{ r, c, loesung }] : []
        })
      )
      return zellen.length && zellen.every((z) => z.loesung) ? { teil, art: 'zelle', zellen } : null
    }
    default:
      return null
  }
}

/** `tabellen`: Ausfülltabellen mit fester Lösung mitprüfen (nur Escape Room, 18.12.2026) */
export function aufgabenSchluessel(b: TaskBlock, bloecke: WsBlock[] = [], opts: { tabellen?: boolean } = {}): AufgabenSchluessel | undefined {
  /*
   * Niederschrift eines Diktats (26.11.2026): klassisch – der ganze Text gegen den Diktattext (shared/diktat.ts);
   * Lückendiktat – die Lücken GENAU (Groß/klein zählt, anders als bei Verstehenslücken).
   */
  const diktat = b.diktat ? bloecke.find((x): x is DiktatBlock => x.type === 'diktat' && x.id === b.diktat) : undefined
  if (diktat) {
    if (b.answer.kind === 'gapText') {
      const loesungen = lueckenLoesungen(b.answer.gapText ?? '')
      return loesungen.length ? { teile: [{ teil: -1, art: 'luecke', loesungen, exakt: true }] } : undefined
    }
    return {
      teile: [{ teil: -1, art: 'diktat', text: diktatOhnePausen(diktat.text), regeln: { zaehlart: diktat.zaehlart, kommasDiktiert: diktat.kommasDiktiert, sechsAbProzent: diktat.sechsAbProzent } }]
    }
  }
  const teile = (b.parts.length ? b.parts.map((p, i) => teilVon(p.answer, i, opts.tabellen)) : [teilVon(b.answer, -1, opts.tabellen)]).filter((t): t is SchluesselTeil => Boolean(t))
  return teile.length ? { teile } : undefined
}
