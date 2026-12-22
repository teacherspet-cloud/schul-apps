// Escape Room Chemie: Strukturformeln (22.12.2026) – Zuordnen, Fehlersuche, KI-Stoffe außerhalb der Liste (RDKit)
import { describe, expect, it } from 'vitest'
import initRDKit from '@rdkit/rdkit'
import { escapeBloecke, escapeFormPasst, escapeKette, standardEscape } from '../src/renderer/src/modules/arbeitsblatt/didactics/escape'
import { escapeSchuelerSicht } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeProbe'
import { baueStrukturFehler, baueStrukturName, strukturenVorbereiten } from '../src/renderer/src/modules/arbeitsblatt/didactics/escapeStruktur'
import { smilesPruefenMit, type RdKitLike } from '../src/shared/chemie/smiles'
import { strukturKartenZeichnung } from '../src/renderer/src/modules/arbeitsblatt/render/escapeSvg'
import { createRng } from '../src/renderer/src/modules/vokabeltest/model/random'
import type { EscapeMaterial, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'
import { summenformel, valenzFehler } from '../src/shared/chemie/struktur'

type Strukturen = Extract<EscapeMaterial, { art: 'strukturen' }>
const gap = (g: { bloecke: unknown[] }): string => (g.bloecke[0] as { answer: { gapText: string } }).answer.gapText
const ALKOHOLE = { molekuele: [{ name: 'Ethanol' }, { name: 'Propan-1-ol' }, { name: 'Propan-2-ol' }, { name: 'Methoxyethan' }] }

describe('Strukturformeln zuordnen', () => {
  it('Stufe 2: Valenzstrichformeln, neun Karten, Code = Nummern der gesuchten Stoffe', () => {
    const g = baueStrukturName(ALKOHOLE, 1, createRng(3), 2)
    expect(g.probleme).toEqual([])
    const m = g.material as Strukturen
    expect(m.darstellung).toBe('valenz')
    expect(m.karten).toHaveLength(9)
    expect(m.karten.map((k) => k.nr)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9'])
    expect(g.code).toMatch(/^[1-9]{4}$/)
    // Die Lücken tragen genau die Ziffern des Codes; die Karte mit dieser Nummer ist der gesuchte Stoff
    expect([...gap(g).matchAll(/\[\[(\d)\]\]/g)].map((x) => x[1]).join('')).toBe(g.code)
    const ethanol = m.karten.find((k) => k.nr === g.code[0])!
    expect(summenformel(ethanol.geo)).toBe('C2H6O')
  })

  it('Stufe 4: Skelettformeln, Ablenker zuerst Isomere', () => {
    const g = baueStrukturName({ molekuele: [{ name: 'Butan-1-ol' }, { name: 'Diethylether' }, { name: 'Butanal' }] }, 2, createRng(5), 4)
    expect(g.probleme).toEqual([])
    const m = g.material as Strukturen
    expect(m.darstellung).toBe('skelett')
    const formeln = m.karten.map((k) => summenformel(k.geo))
    // C4H10O hat in der Liste mehrere Isomere (Butan-2-ol, 2-Methylpropan-1-ol, …): sie stehen als Ablenker da
    expect(formeln.filter((f) => f === 'C4H10O').length).toBeGreaterThanOrEqual(4)
  })

  it('unbekannter Stoff ohne SMILES wird abgelehnt', () => {
    const g = baueStrukturName({ molekuele: [{ name: 'Ethanol' }, { name: 'Phantasol' }, { name: 'Methanol' }] }, 1, createRng(1), 2)
    expect(g.probleme.join(' ')).toMatch(/„Phantasol" steht nicht in der Molekülliste/)
  })

  it('KI-Stoff außerhalb der Liste: RDKit prüft SMILES und Summenformel', async () => {
    const rd = (await initRDKit()) as unknown as RdKitLike
    const d = {
      raetsel: [
        {
          form: 'strukturname',
          molekuele: [{ name: 'Ethanol' }, { name: '2-Methylbutan-2-ol', smiles: 'CCC(C)(C)O', formel: 'C5H12O' }, { name: 'Pentan-1-ol' }]
        },
        {
          form: 'strukturname',
          molekuele: [
            { name: 'Falschol', smiles: 'CCCC(C)(C)O', formel: 'C5H12O' },
            { name: 'Kaputtol', smiles: 'C(C(' }
          ]
        },
        {
          form: 'strukturname',
          molekuele: [
            { name: '3-Methyl-2-butanol', smiles: 'CC(C)C(C)O', formel: 'C5H12O' },
            { name: 'Pentan-2-ol', smiles: 'CCCC(C)(C)O', formel: 'C6H14O' }
          ]
        }
      ]
    }
    await strukturenVorbereiten(d, async (liste) => liste.map((m) => smilesPruefenMit(rd, m.smiles, m.formel)))
    const gut = baueStrukturName(d.raetsel[0], 1, createRng(2), 3)
    expect(gut.probleme).toEqual([])
    expect((gut.material as Strukturen).karten.some((k) => summenformel(k.geo) === 'C5H12O')).toBe(true)
    const schlecht = baueStrukturName(d.raetsel[1], 2, createRng(2), 3)
    expect(schlecht.probleme.join(' ')).toMatch(/ergeben C6H14O, nicht C5H12O/)
    expect(schlecht.probleme.join(' ')).toMatch(/keine gültige Struktur/)
    // Namensgeber: alte Schreibweise gilt und wird aktuell angezeigt, falscher Name wird mit dem richtigen abgelehnt
    const namen = baueStrukturName(d.raetsel[2], 3, createRng(2), 3)
    expect(namen.probleme.join(' ')).toMatch(/„Pentan-2-ol" passt nicht zur Struktur .* „2-Methylpentan-2-ol"/)
    expect(namen.probleme.join(' ')).not.toMatch(/3-Methyl-2-butanol/)
    const anzeige = baueStrukturName(
      { molekuele: [{ name: '3-Methyl-2-butanol', smiles: 'CC(C)C(C)O', formel: 'C5H12O' }, { name: 'Ethanol' }, { name: 'Methanol' }] },
      4,
      createRng(2),
      3
    )
    expect(anzeige.probleme).toEqual([])
    expect(JSON.stringify(anzeige.bloecke)).toContain('3-Methylbutan-2-ol')
    expect(JSON.stringify(anzeige.bloecke)).not.toContain('3-Methyl-2-butanol')
  }, 60000)
})

describe('Fehler in Strukturformeln', () => {
  it('sechs Formeln, genau drei falsch; Code = ihre Nummern aufsteigend', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = baueStrukturFehler(
        { molekuele: [{ name: 'Ethanol' }, { name: 'Propan-1-ol' }, { name: 'Ethanal' }, { name: 'Propanon' }, { name: 'Ethansäure' }, { name: 'Methanol' }] },
        1,
        createRng(seed),
        seed
      )
      expect(g.probleme).toEqual([])
      const m = g.material as Strukturen
      expect(m.karten).toHaveLength(6)
      const falsch = m.karten.filter((k) => valenzFehler(k.geo).length).map((k) => k.nr)
      expect(falsch).toHaveLength(3)
      expect(falsch.join('')).toBe(g.code)
      expect(m.karten.filter((k) => k.rot).map((k) => k.nr)).toEqual(falsch)
    }
  })

  it('große Moleküle werden für die Fehlersuche abgelehnt', () => {
    const g = baueStrukturFehler({ molekuele: [{ name: 'Glucose (Kettenform)' }, { name: 'Ethanol' }] }, 1, createRng(1), 3)
    expect(g.probleme.join(' ')).toMatch(/nur kleine Moleküle/)
  })
})

describe('Strukturformeln im ganzen Escape Room', () => {
  const meta = {
    subjectId: 'chemie',
    subjectLabel: 'Chemie',
    grade: 10,
    topic: 'Alkohole und ihre Eigenschaften',
    learningGoals: '',
    priorKnowledge: ''
  } as unknown as WorksheetMeta
  it('passt zu organischen Themen, nicht zur Atombau-Stunde', () => {
    expect(escapeFormPasst('strukturname', meta)).toBeNull()
    expect(escapeFormPasst('strukturfehler', { ...meta, topic: 'Atombau und Periodensystem' })).toMatch(/Strukturformeln passen/)
  })
  it('baut, prüft, zeichnet und beschreibt beide Formen', () => {
    const r = (form: string, extra: object): object => ({ form, titel: form, einleitung: 'Im Labor.', tipp1: 'a', tipp2: 'b', tipp3: 'c', afb: 'II', ...extra })
    const antwort = {
      titel: 'Das Alkohol-Labor',
      geschichte: {
        titel: 'Start',
        text: 'Im Labor sind die Etiketten vertauscht. Ihr müsst die Flaschen wieder richtig beschriften, bevor die Prüfung beginnt.'
      },
      vorkenntnisse: '',
      raetsel: [
        r('strukturname', ALKOHOLE),
        r('strukturfehler', {
          molekuele: [{ name: 'Ethanol' }, { name: 'Methanol' }, { name: 'Propan-2-ol' }, { name: 'Ethanal' }, { name: 'Propanon' }, { name: 'Ethansäure' }]
        })
      ],
      teacherNote: ''
    }
    const setup = { ...standardEscape('chemie'), formen: ['strukturname', 'strukturfehler'] as never, stufe: 2 as const }
    const g = escapeBloecke(meta, setup, antwort as never, 7)
    expect(g.probleme.filter((p) => !/Bezug|Geschichte|Einstieg/.test(p))).toEqual([])
    const kette = escapeKette(g.bloecke).glieder
    expect(kette).toHaveLength(2)
    const materialien = g.bloecke.filter((b) => b.type === 'escape' && b.rolle === 'material').map((b) => (b as { material?: EscapeMaterial }).material)
    expect(materialien.filter((m) => m?.art === 'strukturen')).toHaveLength(2)
    for (const m of materialien) {
      if (m?.art !== 'strukturen') continue
      for (const loesung of [false, true]) {
        const z = strukturKartenZeichnung(m, loesung)
        expect(z.svg).not.toMatch(/NaN|Infinity|undefined/)
        expect(z.widthMm).toBeLessThanOrEqual(180)
      }
    }
    expect(strukturKartenZeichnung(materialien[1] as Strukturen, true).svg).toContain('#d0021b')
    expect(strukturKartenZeichnung(materialien[1] as Strukturen, false).svg).not.toContain('#d0021b')
    // Probelauf: die KI-Schüler bekommen die Zeichnungen als Text
    const sicht = escapeSchuelerSicht(g.bloecke)
      .map((x) => x.sicht)
      .join('\n')
    expect(sicht).toMatch(/Valenzstrichformeln/)
    expect(sicht).toMatch(/Bindungen C1–C2/)
  })
})

describe('Strukturformeln zuordnen mit Fischer/Haworth (22.12.2026)', () => {
  it('Zucker ab Stufe 3: Haworth-Karten, α/β-Partner als Ablenker; Lösung markiert D/L nur in Fischer', () => {
    const g = baueStrukturName({ molekuele: [{ name: 'α-Glucose' }, { name: 'β-Galactose' }, { name: 'β-Fructose' }] }, 1, createRng(4), 4)
    expect(g.probleme).toEqual([])
    const m = g.material as Extract<EscapeMaterial, { art: 'strukturen' }>
    expect(m.darstellung).toBe('projektion')
    expect(m.karten.every((k) => k.bild)).toBe(true)
    const ids = m.karten.map((k) => k.bild!.id)
    expect(ids).toContain('beta-glucose')
    const svg = strukturKartenZeichnung(m, false).svg
    expect(svg).not.toContain('NaN')
  })

  it('Aminosäuren als Fischer, D-Alanin als naheliegender Ablenker', () => {
    const g = baueStrukturName({ molekuele: [{ name: 'Alanin' }, { name: 'Serin' }, { name: 'Valin' }] }, 1, createRng(2), 4)
    const m = g.material as Extract<EscapeMaterial, { art: 'strukturen' }>
    expect(m.karten.every((k) => k.bild?.art === 'fischer')).toBe(true)
    expect(m.karten.map((k) => k.bild!.id)).toContain('d-alanin')
    expect(strukturKartenZeichnung(m, true).svg).toContain('#c62828')
  })

  it('Stufe 2 bleibt bei Valenzstrichformeln', () => {
    const g = baueStrukturName({ molekuele: [{ name: 'Alanin' }, { name: 'Serin' }, { name: 'Glycin' }] }, 1, createRng(2), 2)
    expect((g.material as Extract<EscapeMaterial, { art: 'strukturen' }>).darstellung).not.toBe('projektion')
  })
})
