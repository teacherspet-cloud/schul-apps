import {
  AlignmentType,
  BorderStyle,
  HeightRule,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType
} from 'docx'
import { imageRun, MM, NO_BORDERS, RED, run, unterLinie } from '../../../../shared/export/docxKit'
import {
  ausmalZeichnung,
  graphZeichnung,
  kreuzzahlZeichnung,
  piktogrammZeichnung,
  strukturKartenZeichnung,
  punkteZeichnung,
  schablonenZeichnung,
  type EscapeZeichnung
} from '../../render/escapeSvg'
import { ghsVon } from '../../../../../../shared/chemie/ghs'
import { ESCAPE_ABLAUF, ESCAPE_ABLAUF_EINZEL, ESCAPE_ABLAUF_SUCHE, ESCAPE_FORMEN, escapeKette } from '../../didactics/escape'
import { KOMPETENZEN } from '../../didactics/escapeQualitaet'
import { zeige } from '../../didactics/escapeBasis'
import type { EscapeBlock, EscapeMaterial } from '../../model/types'
import { boxTable, spacer } from './bausteine'
import { Child, Ctx, PX_MM, PX_PER_MM, tint } from './grundlagen'
import { rich, richRun } from './kopf'

/**
 * Escape Room in Word (17.12.2026) – dieselben Teile wie auf dem Blatt (render/baustein/escape.tsx): Einstieg (im
 * Lösungsteil mit den Hinweisen für die Lehrkraft und der Codeübersicht), Rätsel-Kopf auf neuer Seite mit „CODE …",
 * Schloss mit einem Kästchen je Zeichen. Die Kette kommt aus den Bausteinen des Blattes (`ctx.blattBausteine`).
 */
export async function escapeDocx(ctx: Ctx, block: EscapeBlock): Promise<Child[]> {
  const key = ctx.key
  const { je, glieder, ablenker } = escapeKette(ctx.blattBausteine ?? [block])
  const glied = je.get(block.id)
  const rand = { style: BorderStyle.SINGLE, size: 4, color: '999999' }
  const raender = { top: rand, bottom: rand, left: rand, right: rand }
  const marke = (text: string) =>
    new TextRun({ text: ` ${text} `, bold: true, color: 'FFFFFF', shading: { type: ShadingType.CLEAR, color: 'auto', fill: ctx.accent } })

  if (block.rolle === 'schloss') {
    const code = glied?.code ?? ''
    const laenge = Math.max(3, code.length)
    const zelle = Math.round(9 * MM)
    return [
      new Paragraph({
        spacing: { before: 200, after: 80 },
        keepNext: true,
        children: [
          run(
            glied?.en
              ? glied.letztes
                ? '🔒 Final code – it opens the lock:'
                : '🔒 Code of this puzzle:'
              : glied?.letztes
              ? `🔒 Abschlusscode – damit öffnest ${glied.einzel ? 'du' : 'ihr'} das Schloss:`
              : '🔒 Code dieses Rätsels:',
            { bold: true }
          )
        ]
      }),
      new Table({
        layout: TableLayoutType.FIXED,
        columnWidths: Array.from({ length: laenge }, () => zelle),
        rows: [
          new TableRow({
            height: { value: Math.round(10 * MM), rule: HeightRule.EXACT },
            children: Array.from(
              { length: laenge },
              (_, i) =>
                new TableCell({
                  width: { size: zelle, type: WidthType.DXA },
                  verticalAlign: VerticalAlign.CENTER,
                  borders: {
                    top: { ...rand, size: 8, color: '333333' },
                    bottom: { ...rand, size: 8, color: '333333' },
                    left: { ...rand, size: 8, color: '333333' },
                    right: { ...rand, size: 8, color: '333333' }
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [run(key ? code[i] ?? '' : ' ', { bold: true, color: RED, size: ctx.size + 6 })]
                    })
                  ]
                })
            )
          })
        ]
      }),
      spacer()
    ]
  }

  if (block.rolle === 'material') return block.material ? await materialDocx(ctx, block.material, key) : []

  const aus: Child[] = []
  if (block.rolle === 'einstieg') {
    if (key) {
      const sb = block.steckbrief
      const innen: Child[] = [
        new Paragraph({ spacing: { after: 80 }, children: [run('Escape Room – Hinweise für die Lehrkraft', { bold: true, size: ctx.size + 2 })] }),
        ...(sb
          ? [
              new Paragraph({
                spacing: { after: 80 },
                children: [
                  run([`Dauer: ${sb.dauer}`, block.einzel ? 'Einzelarbeit' : `Gruppen: ${sb.gruppe} Lernende`, `Ziel: ${sb.ziel}`].join('   ·   '), {
                    size: ctx.size - 2
                  }),
                  // Vorkenntnisse können Formeln enthalten ($f(x)=a\cdot b^x$) – darum als RichText (Befund Praxislauf 17.12.2026)
                  ...(sb.vorkenntnisse
                    ? [run('   ·   Vorkenntnisse: ', { size: ctx.size - 2 }), ...(await richRun(ctx, sb.vorkenntnisse, { size: ctx.size - 2 }))]
                    : [])
                ]
              })
            ]
          : []),
        ...(block.suche ? ESCAPE_ABLAUF_SUCHE : block.einzel ? ESCAPE_ABLAUF_EINZEL : ESCAPE_ABLAUF).map(
          (a, i) => new Paragraph({ indent: { left: 280, hanging: 280 }, spacing: { after: 40 }, children: [run(`${i + 1}.\t${a}`, { size: ctx.size - 2 })] })
        )
      ]
      aus.push(boxTable(ctx, innen, { color: RED }), spacer())
      const breiten = [0.07, 0.25, 0.2, 0.13, 0.35].map((b) => Math.floor(ctx.contentWidth * b))
      const zelle = (text: string, opts: { fett?: boolean; rot?: boolean; kopf?: boolean } = {}) =>
        new TableCell({
          borders: raender,
          margins: { top: 40, bottom: 40, left: 80, right: 80 },
          ...(opts.kopf ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'EEEEEE' } } : {}),
          children: text
            .split('\n')
            .map((z) => new Paragraph({ children: [run(z, { bold: opts.fett || opts.kopf, color: opts.rot ? RED : undefined, size: ctx.size - 3 })] }))
        })
      aus.push(
        new Table({
          layout: TableLayoutType.FIXED,
          width: { size: ctx.contentWidth, type: WidthType.DXA },
          columnWidths: breiten,
          rows: [
            new TableRow({
              tableHeader: true,
              children: ['Nr.', 'Rätsel', block.suche ? 'Seite trägt' : 'Umschlag-Aufschrift', 'Code', 'So ergibt sich der Code'].map((t) =>
                zelle(t, { kopf: true })
              )
            }),
            ...glieder.map(
              (g) =>
                new TableRow({
                  cantSplit: true,
                  children: [
                    zelle(String(g.nr)),
                    zelle(`${g.titel}${g.form ? `\n${ESCAPE_FORMEN.find((f) => f.value === g.form)?.label ?? ''}` : ''}`),
                    zelle(g.oeffnetMit ? `CODE ${g.oeffnetMit}` : 'START'),
                    zelle(`${g.code || '–'}${g.letztes ? '\nAbschlusscode' : ''}`, { rot: true, fett: true }),
                    zelle(g.herleitung)
                  ]
                })
            ),
            ...ablenker.map(
              (x) =>
                new TableRow({
                  cantSplit: true,
                  children: [zelle('–'), zelle(`${x.titel}\nAblenkerseite`), zelle(`CODE ${x.code}`), zelle('–'), zelle(x.herleitung)]
                })
            )
          ]
        }),
        spacer()
      )
      const b = block.bericht
      if (b) {
        const breiten2 = [0.06, 0.28, 0.66].map((x) => Math.floor(ctx.contentWidth * x))
        aus.push(
          new Paragraph({
            keepNext: true,
            spacing: { after: 60 },
            children: [
              run(
                `Qualitätsprüfung · Stufe ${b.stufe}${
                  b.kompetenzen.length ? ` · Kompetenzen ${b.kompetenzen.join(', ')}` : ''
                } · direkte Funktionswerte ${Math.round(b.anteilWert * 100)} %${
                  b.abhaengigkeiten.length ? ` · Bezüge ${b.abhaengigkeiten.map((a) => `${a.von}→${a.nach} (${a.wert})`).join(', ')}` : ''
                }`,
                { bold: true, size: ctx.size - 2 }
              )
            ]
          }),
          new Table({
            layout: TableLayoutType.FIXED,
            width: { size: ctx.contentWidth, type: WidthType.DXA },
            columnWidths: breiten2,
            rows: b.pruefungen.map(
              (p) =>
                new TableRow({
                  cantSplit: true,
                  children: [
                    zelle(p.ok ? '✓' : '✗', { fett: true }),
                    zelle(`${p.name}\n${p.art === 'hart' ? 'Programmprüfung' : p.art === 'probe' ? 'Probelauf (KI) + Programm' : 'Einschätzung'}`),
                    zelle(p.text)
                  ]
                })
            )
          }),
          spacer()
        )
      }
    }
    aus.push(
      new Paragraph({
        keepNext: true,
        spacing: { after: 120 },
        children: [marke('EINSTIEG'), run('  '), run(block.title || 'Einstieg', { bold: true, size: ctx.size + 4 })]
      })
    )
    const text = await rich(ctx, block.text)
    if (block.bild?.startsWith('data:image/')) {
      // Szenenbild rechts neben dem Text (Word kennt kein Umfließen in Tabellen – zwei Spalten)
      const bildMm = 50
      const links = ctx.contentWidth - Math.round((bildMm + 6) * MM)
      aus.push(
        new Table({
          layout: TableLayoutType.FIXED,
          width: { size: ctx.contentWidth, type: WidthType.DXA },
          columnWidths: [links, ctx.contentWidth - links],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: links, type: WidthType.DXA },
                  borders: NO_BORDERS,
                  children: [boxTable(ctx, text, { leftColor: ctx.accent, fill: tint(ctx.accent, 0.05) })]
                }),
                new TableCell({
                  width: { size: ctx.contentWidth - links, type: WidthType.DXA },
                  borders: NO_BORDERS,
                  children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [imageRun(block.bild, bildMm * PX_MM, bildMm * PX_MM)] })]
                })
              ]
            })
          ]
        }),
        spacer()
      )
    } else aus.push(boxTable(ctx, text, { leftColor: ctx.accent, fill: tint(ctx.accent, 0.05) }), spacer())
    return aus
  }

  // Ablenkerseite (Suchmodus): Kopf wie eine Rätselseite, darunter die Sackgasse
  if (block.rolle === 'ablenker')
    return [
      new Paragraph({
        pageBreakBefore: true,
        keepNext: true,
        spacing: { after: 120 },
        border: unterLinie({ style: BorderStyle.SINGLE, size: 12, color: ctx.accent, space: 4 }),
        children: [
          marke(`🔒 CODE ${block.code ?? ''}`),
          run('  '),
          run(block.title || 'Rätsel', { bold: true, size: ctx.size + 4 }),
          ...(key ? [run('   Ablenker', { color: '666666', size: ctx.size - 2 })] : [])
        ]
      }),
      spacer(),
      boxTable(ctx, await rich(ctx, block.text), { color: RED, fill: 'FDF1EF' }),
      spacer(),
      ...(key && block.herleitung ? [new Paragraph({ children: [run(block.herleitung, { color: RED })] })] : [])
    ]

  // Rätsel-Kopf: neue Seite, Schloss-Leiste
  aus.push(
    new Paragraph({
      pageBreakBefore: true,
      keepNext: true,
      spacing: { after: 120 },
      border: unterLinie({ style: BorderStyle.SINGLE, size: 12, color: ctx.accent, space: 4 }),
      children: [
        marke(`🔒 ${glied?.oeffnetMit ? `CODE ${glied.oeffnetMit}` : glied?.suche ? 'START' : glied?.en ? 'START PUZZLE' : 'STARTRÄTSEL'}`),
        run('  '),
        run(block.title || 'Rätsel', { bold: true, size: ctx.size + 4 }),
        ...(glied && (!glied.suche || key) ? [run(`   Rätsel ${glied.nr}`, { color: '666666', size: ctx.size - 2 })] : [])
      ]
    }),
    ...(await rich(ctx, block.text)),
    spacer()
  )
  if (block.kasten?.length)
    aus.push(boxTable(ctx, [new Paragraph({ children: [run(block.kasten.join('     '))] })], { dashed: true, color: '888888' }), spacer())
  if (key)
    aus.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [
          run(`Code: ${block.code || '–'}`, { bold: true, color: RED }),
          run(block.herleitung ? ` – ${block.herleitung}` : '', { color: RED }),
          ...(block.afb || block.kompetenzen?.length || block.bezuege?.length
            ? [
                run(
                  `   (${[
                    block.afb ? `AFB ${block.afb}` : '',
                    (block.kompetenzen ?? []).map((k) => `${k} ${KOMPETENZEN[k] ?? ''}`).join(', '),
                    block.bezuege?.length ? `braucht ${block.bezuege.map((x) => `${x.wert} aus Rätsel ${x.von}`).join(', ')}` : ''
                  ]
                    .filter(Boolean)
                    .join(' · ')})`,
                  { color: '666666', size: ctx.size - 3 }
                )
              ]
            : [])
        ]
      })
    )
  return aus
}

/** Zeichnung als Bild (maßhaltig wie die Diagramme) */
async function bild(ctx: Ctx, z: EscapeZeichnung) {
  const png = await ctx.deps.raster(z.svg, z.widthMm * PX_PER_MM, z.heightMm * PX_PER_MM)
  return imageRun(png, z.widthMm * PX_MM, z.heightMm * PX_MM)
}

const GESTRICHELT = { style: BorderStyle.DASHED, size: 6, color: '7D8B97' }
const KANTEN = { top: GESTRICHELT, bottom: GESTRICHELT, left: GESTRICHELT, right: GESTRICHELT }

/** Karten zum Ausschneiden: je Zeile `spalten` Karten, gestrichelte Schnittkanten, kleiner Abstand */
function kartenTabelle(ctx: Ctx, karten: Child[][], spalten = 2): Table {
  const breite = Math.round(ctx.contentWidth / spalten)
  const reihen = Array.from({ length: Math.ceil(karten.length / spalten) }, (_, r) => karten.slice(r * spalten, r * spalten + spalten))
  return new Table({
    layout: TableLayoutType.FIXED,
    columnWidths: Array.from({ length: spalten }, () => breite),
    rows: reihen.map(
      (reihe) =>
        new TableRow({
          cantSplit: true,
          children: Array.from(
            { length: spalten },
            (_, i) =>
              new TableCell({
                width: { size: breite, type: WidthType.DXA },
                margins: { top: 100, bottom: 100, left: 140, right: 140 },
                borders: reihe[i] ? KANTEN : NO_BORDERS,
                children: reihe[i] ?? [new Paragraph('')]
              })
          )
        })
    )
  })
}

/** Gezeichnetes Material in Word (Etappe 2) – dieselben Teile wie render/baustein/escape.tsx */
async function materialDocx(ctx: Ctx, m: EscapeMaterial, key: boolean): Promise<Child[]> {
  const klein = ctx.size - 2
  if (m.art === 'domino') {
    // Eine Dominokarte = Tabelle mit zwei Hälften (durchgezogener Mittelstrich) in einer gestrichelten Kartenzelle
    const karte = async (k: (typeof m.karten)[number], i: number): Promise<Child[]> => {
      const halb = (Math.round(ctx.contentWidth / 2) - 400) / 2
      const zelle = async (text: string, mitte: boolean, buchstabe = ''): Promise<TableCell> =>
        new TableCell({
          width: { size: halb, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { ...NO_BORDERS, ...(mitte ? { right: { style: BorderStyle.SINGLE, size: 12, color: '333C44' } } : {}) },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                ...(buchstabe ? [run(`${buchstabe}  `, { bold: true, color: ctx.accent })] : []),
                ...(await richRun(ctx, zeige(text), { bold: mitte }))
              ]
            })
          ]
        })
      return [
        new Table({
          layout: TableLayoutType.FIXED,
          columnWidths: [halb, halb],
          rows: [
            new TableRow({
              height: { value: Math.round(14 * MM), rule: HeightRule.ATLEAST },
              children: [await zelle(k.links, true), await zelle(k.rechts, false, k.buchstabe)]
            })
          ]
        }),
        ...(key
          ? [
              new Paragraph({
                children: [
                  run(m.kette.indexOf(i) < 0 ? 'Ablenkerkarte' : `${m.kette.indexOf(i) + 1}. Karte der Kette`, { color: RED, bold: true, size: klein })
                ]
              })
            ]
          : [])
      ]
    }
    return [kartenTabelle(ctx, await Promise.all(m.karten.map(karte))), spacer()]
  }
  if (m.art === 'trio') {
    const achsen = { x: m.xName, y: m.yName }
    const terme = await Promise.all(
      m.terme.map(async (t, i) => [
        new Paragraph({ children: [run(`${t.marke}   `, { bold: true, color: ctx.accent }), ...(await richRun(ctx, zeige(t.term)))] }),
        ...(key ? [new Paragraph({ children: [run(`Graph ${m.loesung[i]?.graph} · Situation ${m.loesung[i]?.situation}`, { color: RED, size: klein })] })] : [])
      ])
    )
    const graphen = await Promise.all(
      m.graphen.map(async (g) => [
        new Paragraph({ alignment: AlignmentType.CENTER, children: [await bild(ctx, graphZeichnung(g.term, m.fenster, g.ziffer, achsen))] }),
        ...(key ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [run(zeige(g.term), { color: RED, size: klein })] })] : [])
      ])
    )
    const situationen = await Promise.all(
      m.situationen.map(async (x) => [
        new Paragraph({ children: [run(`${x.marke}   `, { bold: true, color: ctx.accent }), ...(await richRun(ctx, zeige(x.text)))] })
      ])
    )
    return [kartenTabelle(ctx, terme, 3), spacer(), kartenTabelle(ctx, graphen), spacer(), kartenTabelle(ctx, situationen), spacer()]
  }
  if (m.art === 'ausmal')
    return [
      new Paragraph({ alignment: AlignmentType.CENTER, children: [await bild(ctx, ausmalZeichnung(m, key, Math.min(160, ctx.contentWidth / MM)))] }),
      spacer()
    ]
  if (m.art === 'punkte') {
    const bilder = await Promise.all(m.felder.map((f, i) => bild(ctx, punkteZeichnung(f.punkte, key, `Feld ${i + 1}`))))
    return [new Paragraph({ alignment: AlignmentType.CENTER, children: bilder.flatMap((b, i) => (i ? [run('     '), b] : [b])) }), spacer()]
  }
  if (m.art === 'labyrinth') {
    // Türen je Fach und englische Texte (18.12.2026) wie in der Vorschau
    const tw = m.tueren?.wahr ?? 'wahr'
    const tf = m.tueren?.falsch ?? 'falsch'
    const fw = m.en ? 'Field' : 'Feld'
    const alle = [...m.stationen.map((st) => ({ ...st, taeusch: false })), ...(m.taeusch ?? []).map((st) => ({ ...st, taeusch: true }))]
    const felder: { feld: string; inhalt: Child[] }[] = [
      ...(await Promise.all(
        alle.map(async (st, i) => ({
          feld: st.feld ?? String(i + 1),
          inhalt: [
            new Paragraph({
              spacing: { after: 40 },
              children: [run(`${fw} ${st.feld ?? i + 1}${key && st.taeusch ? (m.en ? ' · decoy' : ' · Täuschfeld') : ''}`, { bold: true, color: ctx.accent })]
            }),
            ...(await rich(ctx, zeige(st.aussage))),
            new Paragraph({
              spacing: { before: 60 },
              children: [
                run(`${tw} ⟨${st.wahr}⟩ → ${fw} ${st.zielWahr ?? '…'}`, {
                  bold: key && !st.taeusch && st.richtig === 'wahr',
                  color: key && !st.taeusch && st.richtig === 'wahr' ? RED : undefined,
                  size: klein
                }),
                run('     '),
                run(`${tf} ⟨${st.falsch}⟩ → ${fw} ${st.zielFalsch ?? '…'}`, {
                  bold: key && !st.taeusch && st.richtig === 'falsch',
                  color: key && !st.taeusch && st.richtig === 'falsch' ? RED : undefined,
                  size: klein
                })
              ]
            })
          ]
        }))
      )),
      ...(m.sackgassen ?? []).map((sg) => ({
        feld: sg.feld,
        inhalt: [
          new Paragraph({ spacing: { after: 40 }, children: [run(`${fw} ${sg.feld}`, { bold: true, color: ctx.accent })] }),
          new Paragraph({
            children: [
              run(m.en ? `Dead end! Go back to field ${sg.zurueck} and check again.` : `Sackgasse! Zurück zu Feld ${sg.zurueck} und noch einmal prüfen.`, {
                italics: true
              })
            ]
          })
        ]
      })),
      ...(m.ausgaenge ?? []).map((a) => ({
        feld: a.feld,
        inhalt: [
          new Paragraph({
            spacing: { after: 40 },
            children: [
              run(`${fw} ${a.feld}${key ? (a.echt ? (m.en ? ' · real exit' : ' · echter Ausgang') : m.en ? ' · false exit' : ' · falscher Ausgang') : ''}`, {
                bold: true,
                color: ctx.accent
              })
            ]
          }),
          new Paragraph({
            children: [
              run(
                m.en
                  ? `EXIT – check number ${m.pruefzahl}. Only if your door signs add up to ${m.pruefzahl} is this the real exit.`
                  : `AUSGANG – Prüfzahl ${m.pruefzahl}. Nur wenn die Zeichen eurer Türen zusammen ${m.pruefzahl} ergeben, ist das der echte Ausgang.`,
                { bold: true }
              )
            ]
          })
        ]
      })),
      ...(m.ziel && !m.ausgaenge?.length
        ? [
            {
              feld: m.ziel,
              inhalt: [
                new Paragraph({ spacing: { after: 40 }, children: [run(`${fw} ${m.ziel}`, { bold: true, color: ctx.accent })] }),
                new Paragraph({
                  children: [
                    run(
                      m.en ? 'EXIT – you made it! The signs of your doors are your code.' : 'AUSGANG – geschafft! Die Zeichen eurer Türen ergeben den Code.',
                      { bold: true }
                    )
                  ]
                })
              ]
            }
          ]
        : [])
    ].sort((a, b) => a.feld.localeCompare(b.feld))
    return [
      kartenTabelle(
        ctx,
        felder.map((f) => f.inhalt)
      ),
      spacer()
    ]
  }
  if (m.art === 'piktogramme')
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          await bild(
            ctx,
            piktogrammZeichnung(m.tafeln, (g) => ghsVon(g)?.bild)
          )
        ]
      }),
      spacer()
    ]
  if (m.art === 'strukturen')
    return [new Paragraph({ alignment: AlignmentType.CENTER, children: [await bild(ctx, strukturKartenZeichnung(m, key))] }), spacer()]
  if (m.art === 'kreuzzahl') return [new Paragraph({ alignment: AlignmentType.CENTER, children: [await bild(ctx, kreuzzahlZeichnung(m, key))] }), spacer()]
  if (m.art === 'lochschablone')
    return [
      new Paragraph({
        children: [run('Zahlenfeld (Kästchen mit euren Ergebnissen ausschneiden) und Codefeld', { bold: true, color: ctx.accent, size: klein })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [await bild(ctx, schablonenZeichnung(m, 'zahlen', key)), run('      '), await bild(ctx, schablonenZeichnung(m, 'buchstaben', key))]
      }),
      spacer()
    ]
  const karten = await Promise.all(
    m.karten.map(async (k) => [
      new Paragraph({
        spacing: { after: 60 },
        children: [run(m.einzel ? `Infokarte ${k.person}` : `Person ${k.person} · nur vorlesen, nicht zeigen`, { bold: true, color: ctx.accent, size: klein })]
      }),
      ...(await rich(ctx, zeige(k.text)))
    ])
  )
  return [kartenTabelle(ctx, karten), spacer()]
}
