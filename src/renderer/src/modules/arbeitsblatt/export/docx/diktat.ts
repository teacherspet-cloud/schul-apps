/**
 * Diktat für die Lehrkraft in Word (30.11.2026, wie render/DiktatSeiten.tsx): Vorlesetext und Hinweise als eigene
 * Abschnitte VOR den Schülerseiten. Der Vorlesetext: 16 pt, doppelter Zeilenabstand, Blocksatz (oder Flattersatz),
 * keine Silbentrennung – Word trennt im Dokument sonst automatisch (WORD_TRENNUNG); deshalb trägt der Absatzstil
 * „Vorlesetext" `w:suppressAutoHyphens` (nachträglich ins XML, docx kennt es je Absatz nicht).
 */
import { AlignmentType, BorderStyle, ISectionOptions, Paragraph, TabStopType } from 'docx'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { PRINT_MARGINS } from '@shared/design'
import { notenvorschlag } from '@shared/diktat'
import { A4_HEIGHT, A4_WIDTH, hexColor, MM, run, unterLinie, ohneKopfUndFuss } from '../../../../shared/export/docxKit'
import { druckAkzent } from '../../../../shared/fachfarben'
import { diktatInfoTeile, fetteZielwoerter, vorleseAbsaetze, vorleseStuecke } from '../../didactics/diktat'
import type { DiktatBlock, Worksheet } from '../../model/types'

export const VORLESE_STIL = 'Vorlesetext'

/** Absatzstil für den Vorlesetext (in den Dokumentstilen anmelden) */
export const vorleseStil = {
  id: VORLESE_STIL,
  name: VORLESE_STIL,
  basedOn: 'Normal',
  run: { size: 32 },
  paragraph: { spacing: { line: 480, after: 240 } }
}

function abschnitt(ws: Worksheet, kopf: string, children: Paragraph[]): ISectionOptions {
  const margins = { top: 18, bottom: 18, left: PRINT_MARGINS.holePunchMm, right: 20 }
  const width = Math.round(A4_WIDTH - (margins.left + margins.right) * MM)
  return {
    // Eigene, leere Kopf-/Fußzeile – sonst erbt Word die eines vorigen Abschnitts (01.12.2026)
    ...ohneKopfUndFuss(),
    properties: {
      page: {
        size: { width: A4_WIDTH, height: A4_HEIGHT },
        margin: { top: Math.round(margins.top * MM), bottom: Math.round(margins.bottom * MM), left: Math.round(margins.left * MM), right: Math.round(margins.right * MM) }
      }
    },
    children: [
      new Paragraph({
        border: unterLinie({ style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC', space: 2 }),
        tabStops: [{ type: TabStopType.RIGHT, position: width }],
        spacing: { after: 360 },
        children: [
          run(`${kopf} · für die Lehrkraft`, { size: 18, color: '555555' }),
          run(`\t${[ws.meta.subjectLabel, ws.meta.grade ? `Klasse ${ws.meta.grade}` : ''].filter(Boolean).join(' · ')}`, { size: 18, color: '555555' })
        ]
      }),
      ...children
    ]
  }
}

/** Vorlesetext und Hinweise eines Diktats; `seiten` = gewählte Seiten (1 = Vorlesetext, 2 = Hinweise) */
export function diktatSections(ws: Worksheet, b: DiktatBlock, seiten: { vorlesen: boolean; hinweise: boolean } = { vorlesen: true, hinweise: true }): ISectionOptions[] {
  const akzent = hexColor(druckAkzent(ws))
  const titel = (size: number): Paragraph => new Paragraph({ spacing: { after: 480 }, children: [run(b.title || 'Diktat', { bold: true, size, color: akzent })] })
  const aus: ISectionOptions[] = []
  if (seiten.vorlesen)
    aus.push(
      abschnitt(ws, 'Vorlesetext', [
        titel(36),
        ...vorleseStuecke(b.text, fetteZielwoerter(b)).map(
          (a) =>
            new Paragraph({
              style: VORLESE_STIL,
              alignment: b.flattersatz ? AlignmentType.LEFT : AlignmentType.JUSTIFIED,
              children: a.map((s) => run(s.text, { size: 32, bold: s.fett }))
            })
        ),
        ...(b.text.includes('/') || fetteZielwoerter(b).length
          ? [
              new Paragraph({
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'DDDDDD', space: 2 } },
                spacing: { before: 480 },
                children: [run([...(b.text.includes('/') ? ['/ = Diktierpause'] : []), ...(fetteZielwoerter(b).length ? ['fett = Zielwörter'] : [])].join(' · '), { size: 18, color: '666666' })]
              })
            ]
          : [])
      ])
    )
  if (seiten.hinweise) {
    const kinder: Paragraph[] = [titel(28)]
    for (const t of diktatInfoTeile(b, notenvorschlag)) {
      if (t.art === 'hinweis') kinder.push(new Paragraph({ spacing: { after: 200 }, children: [run(t.text, { size: 22, color: '444444' })] }))
      else if (t.art === 'liste' || t.art === 'text') {
        kinder.push(new Paragraph({ spacing: { before: 240, after: 80 }, children: [run(t.titel ?? '', { bold: true, size: 23 })] }))
        const zeilen = t.art === 'liste' ? t.punkte.map((p, i) => `${i + 1}. ${p}`) : vorleseAbsaetze(t.text)
        for (const z of zeilen) kinder.push(new Paragraph({ spacing: { after: 60 }, children: [run(z, { size: 22 })] }))
      }
    }
    aus.push(abschnitt(ws, 'Diktat: Ablauf und Bewertung', kinder))
  }
  return aus
}

/**
 * Absatzstil „Wortspeicher" (01.12.2026): Begriffe brechen wie in der Vorschau nur ZWISCHEN den Begriffen um – Words
 * Silbentrennung trennte sonst „Nullmeri-dian" trotz geschützter Leerzeichen. Ohne Trennung wie der Vorlesetext.
 */
export const WORTSPEICHER_STIL = 'Wortspeicher'
export const wortspeicherStil = { id: WORTSPEICHER_STIL, name: WORTSPEICHER_STIL, basedOn: 'Normal' }

/** Absatzstile ohne automatische Silbentrennung (Word-XML nachträglich; die Bibliothek kennt `suppressAutoHyphens` nicht) */
const OHNE_TRENNUNG = [VORLESE_STIL, WORTSPEICHER_STIL]

export function vorleseOhneTrennung(datei: Uint8Array): Uint8Array {
  const dateien = unzipSync(datei)
  let stile = dateien['word/styles.xml'] ? strFromU8(dateien['word/styles.xml']) : ''
  let geaendert = false
  for (const id of OHNE_TRENNUNG) {
    if (!stile.includes(`w:styleId="${id}"`)) continue
    stile = stile.replace(new RegExp(`(<w:style\\b[^>]*w:styleId="${id}"[^>]*>)([\\s\\S]*?)(</w:style>)`), (_, auf: string, inhalt: string, zu: string) => {
      if (inhalt.includes('<w:suppressAutoHyphens')) return auf + inhalt + zu
      const mitPpr = /<w:pPr>/.test(inhalt) ? inhalt.replace('<w:pPr>', '<w:pPr><w:suppressAutoHyphens/>') : inhalt.replace(/(<w:rPr>|$)/, '<w:pPr><w:suppressAutoHyphens/></w:pPr>$1')
      return auf + mitPpr + zu
    })
    geaendert = true
  }
  if (!geaendert) return datei
  dateien['word/styles.xml'] = strToU8(stile)
  return zipSync(dateien)
}
