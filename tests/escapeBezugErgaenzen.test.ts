import { describe, expect, it } from 'vitest'
import { bezuegeErgaenzen } from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'

/* Fehlende Bezüge ergänzt die App (23.12.2026, abgestimmt): Ziffern-Verknüpfung mit dem Code eines früheren Rätsels */
const g = (code: string, schritte = ['Löst das Rätsel.', 'Die Ziffern sind euer Code.']) => ({ bloecke: [], code, herleitung: 'h', schritte, probleme: [] })

describe('Bezüge ergänzen', () => {
  it('Stufe 5: zwei fehlende, hinten zuerst, Quelle ohne Bezug bevorzugt, Wert nie im Text', () => {
    const gebaut = [
      { nr: 1, g: g('4821') },
      { nr: 2, g: g('3570') },
      { nr: 3, g: g('912') },
      { nr: 4, g: g('6634') },
      { nr: 5, g: g('258') }
    ]
    const neu = bezuegeErgaenzen(gebaut, [{ von: 1, nach: 2 }], 3, 5, false, false, createRng(3))
    // die hintersten beiden, von vorn umgerechnet
    expect(neu.map((b) => b.nach)).toEqual([4, 5])
    for (const b of neu) {
      const x = gebaut.find((y) => y.nr === b.nach)!
      const quelle = gebaut.find((y) => y.nr === b.von)!.g.code
      expect(b.von).toBeLessThan(b.nach)
      expect(x.g.code[0]).not.toBe('0')
      const letzter = x.g.schritte[x.g.schritte.length - 1]
      expect(letzter).toMatch(
        /^Die Ziffern sind euer Code\. Bevor ihr ihn eingebt: Zählt zu jeder Ziffer eures Codes die \w+ Ziffer des Codes aus Rätsel \d dazu/
      )
      const stelle = ['erste', 'zweite', 'dritte', 'vierte'].indexOf(/die (\w+) Ziffer/.exec(letzter)![1])
      const d = Number(quelle[stelle])
      expect(d).toBeGreaterThan(0)
      expect(x.g.herleitung).toContain(`+ ${d} je Ziffer`)
    }
    // Quelle 1 liefert schon einen Bezug → Rätsel 4 nimmt 3, Rätsel 5 nimmt das schon umgerechnete Rätsel 4
    expect(neu.map((b) => b.von)).toEqual([3, 4])
    const r5 = gebaut[4].g.herleitung
    const d5 = Number(/\+ (\d) je Ziffer/.exec(r5)![1])
    expect(gebaut[3].g.code).toContain(String(d5))
  })
  it('keine führende 0; Wortcodes und schon verknüpfte Rätsel bleiben; Du-Form', () => {
    const gebaut = [
      { nr: 1, g: g('5') },
      { nr: 2, g: g('ROM') },
      { nr: 3, g: g('51') }
    ]
    // 5 + 5 → 0 vorn wäre die einzige Möglichkeit → kein Bezug
    expect(bezuegeErgaenzen(gebaut, [], 1, 3, false, false, createRng(1))).toEqual([])
    const zwei = [
      { nr: 1, g: g('27') },
      { nr: 2, g: g('34', ['Der Code.']) }
    ]
    const neu = bezuegeErgaenzen(zwei, [], 1, 3, false, true, createRng(1))
    expect(neu).toHaveLength(1)
    expect(zwei[1].g.schritte[0]).toMatch(/Bevor du ihn eingibst: Zähle zu jeder Ziffer deines Codes/)
    expect(bezuegeErgaenzen(zwei, [{ von: 1, nach: 2 }], 1, 3, false, false, createRng(1))).toEqual([])
  })
})
