/**
 * Quellenanhang „Quellen und Urheberrecht" (05.10.2026, Wunsch der Lehrkraft: „Beim Speichern/Ausdrucken eine
 * Option, Quellenangaben und Urheberrechtshinweise auf einer Seite im Anhang hinzuzufügen – wie auf eduki").
 *
 * Gliederung nach den Gepflogenheiten von eduki (Quellenverzeichnis als letzte Seite): Bilder (TULLU – Titel,
 * Urheber, Lizenz, Link, Ursprungsort; KI-Bilder als „KI-generiert"), Texte (Verfasser, Textsorte, Datum,
 * Fundstelle; ohne Angabe „Eigene Darstellung"), Hörtexte und Videos, Schriftart, KI-Hinweis (Kennzeichnung,
 * EU-KI-Verordnung ab 08/2026) und ein Nutzungshinweis für den eigenen Unterricht – ohne Personennamen.
 *
 * Reine Funktion: Druck/PDF (SheetPages) und Word (export/docx) zeigen dieselben Abschnitte.
 */
import { kiVermerkText, kiWerkzeug } from '@shared/kiKennzeichnung'
import { plainText } from '../../../shared/richtext/parse'
import type { ImageRef, Sheet, Worksheet } from '../model/types'
import { imageCredits } from './SheetPages'
import { bilderIn } from './eduki'
import { formatCitation } from '../../../shared/citation'

export interface AnhangAbschnitt {
  titel: string
  zeilen: { label: string; text: string }[]
}

const SYSTEM_SCHRIFTEN = /calibri|arial|segoe|times|cambria|verdana|tahoma|georgia|helvetica|system-ui|sans-serif|serif/i

/** Die Abschnitte des Anhangs für ein Blatt */
export function quellenAnhang(ws: Worksheet, sheet: Sheet, schulName: string, jetzt = new Date()): AnhangAbschnitt[] {
  const aus: AnhangAbschnitt[] = []
  // Bilder: vorhandene Nachweise (Zitierstil), KI-Bilder gekennzeichnet
  const bilder: AnhangAbschnitt['zeilen'] = []
  let n = 0
  for (const b of sheet.blocks) {
    if (b.type !== 'image') continue
    const items = b.items?.length ? b.items : [{ image: b.image, caption: b.caption }]
    for (const it of items) {
      if (!it.image) continue
      n++
      const label = `Bild ${n}${it.caption?.trim() ? ` – ${plainText(it.caption).trim()}` : ''}`
      if (it.image.source === 'ai') bilder.push({ label, text: 'KI-generiert (Bild-KI), von der Lehrkraft ausgewählt' })
    }
  }
  for (const c of imageCredits(sheet)) if (!bilder.some((x) => x.label === c.label)) bilder.push({ label: c.label, text: c.credit })
  // Vollständig (15.12.2026, eduki: jedes Bild braucht eine Angabe): Bilder in gestalteten, eingefügten und anderen Bausteinen
  for (const b of sheet.blocks) {
    if (b.type === 'image') continue
    for (const img of bilderIn(b)) {
      n++
      bilder.push({ label: `Bild ${n}`, text: bildHerkunft(img) })
    }
  }
  // Deckblatt: KI-Figur, eigenes Bild, Themenbild
  if (ws.meta.coverPage) {
    const m = ws.meta
    const art = m.coverMascot ?? 'fuchs'
    if ((art === 'fuchs' && m.coverImage) || (art === 'tier' && m.coverAnimalImage))
      bilder.push({ label: 'Deckblatt – Maskottchen', text: 'KI-generiert (Bild-KI), von der Lehrkraft ausgewählt' })
    else if (art === 'fuchs' || art === 'tier') bilder.push({ label: 'Deckblatt – Maskottchen', text: 'selbst erstellt (Zeichnung der App Schul-Apps)' })
    if (art === 'bild' && m.coverOwnImage) bilder.push({ label: 'Deckblatt – Bild', text: 'eigenes Bild der Lehrkraft' })
    if (m.coverHead === 'themenbild' && m.coverThemaBild) bilder.push({ label: 'Deckblatt – Themenbild', text: 'KI-generiert (Bild-KI), von der Lehrkraft ausgewählt' })
  }
  // Illustrationen (Maskottchen-Posen) und Piktogramme
  if (sheet.blocks.some((b) => b.type === 'illustration' || ('illustration' in b && b.illustration)))
    bilder.push({ label: 'Illustrationen', text: 'KI-generiert (Bild-KI), von der Lehrkraft ausgewählt' })
  if (JSON.stringify(sheet.blocks).includes('"openmoji"'))
    bilder.push({ label: 'Piktogramme', text: 'OpenMoji – the open-source emoji and icon project, https://openmoji.org, Lizenz CC BY-SA 4.0' })
  if (bilder.length) aus.push({ titel: 'Bilder', zeilen: bilder })

  // Texte (Materialien)
  const texte: AnhangAbschnitt['zeilen'] = []
  let m = 0
  for (const b of sheet.blocks) {
    if (b.type !== 'text') continue
    m++
    const kopf = b.sourceHeader
    const teile = [kopf?.author, kopf?.textType, kopf?.date].map((x) => String(x ?? '').trim()).filter(Boolean)
    const fund = [kopf?.found, b.source].map((x) => plainText(String(x ?? '')).trim()).filter(Boolean)
    const titel = plainText(b.title ?? '').trim()
    texte.push({
      label: `M${m}${titel ? ` – ${titel}` : ''}`,
      // Ohne Angabe (15.12.2026): mit KI entstandene Texte ehrlich so benennen, sonst „selbst erstellt" (eduki)
      text: [...teile, ...fund].length
        ? [teile.join(', '), fund.join('; ')].filter(Boolean).join(' – ')
        : ws.meta.ki
          ? // eduki (16.12.2026): das Tool beim Namen – „Selbst erstellt mit ChatGPT"
            ws.meta.eduki
            ? `Selbst erstellt mit ${kiWerkzeug(ws.meta.ki)}, redaktionell bearbeitet`
            : 'Mit KI erstellt, redaktionell bearbeitet'
          : 'Eigene Darstellung (selbst erstellt)'
    })
  }
  if (texte.length) aus.push({ titel: 'Texte', zeilen: texte })

  // Hörtexte und Videos
  const medien: AnhangAbschnitt['zeilen'] = []
  for (const b of sheet.blocks) {
    if (b.type === 'audio') {
      const titel = plainText(b.title ?? '').trim() || 'Hörtext'
      medien.push({
        label: titel,
        text:
          b.origin === 'archiv' && b.url
            ? `Aufnahme: ${b.url}`
            : b.audio?.dataUrl || b.audio?.fileName
              ? 'Skript und Sprachausgabe KI-generiert (Sprach-KI)'
              : 'Skript zum Vorlesen'
      })
    }
    if (b.type === 'video') medien.push({ label: plainText(b.title ?? '').trim() || 'Video', text: [b.sourceTitle, b.url].filter(Boolean).join(' – ') })
  }
  if (medien.length) aus.push({ titel: 'Hörtexte und Videos', zeilen: medien })

  // Schriftart
  const schrift = String(ws.design?.page?.fontFamily ?? '')
    .split(',')[0]
    .replace(/["']/g, '')
    .trim()
  if (schrift)
    aus.push({
      titel: 'Schriftart',
      zeilen: [
        {
          label: schrift,
          text: schriftNachweis(schrift)
        }
      ]
    })

  // KI-Hinweis
  aus.push({
    titel: 'Künstliche Intelligenz',
    zeilen: [
      {
        label: 'Hinweis',
        text: ws.meta.ki ? kiVermerkText(ws.meta.ki) : 'Mit KI-Unterstützung erstellt (Schul-Apps) und von der Lehrkraft geprüft und bearbeitet.'
      }
    ]
  })

  // Nutzungshinweis – ohne Personennamen; im eduki-Modus mit dem Namen für Veröffentlichungen (15.12.2026)
  const jahr = jetzt.getFullYear()
  const eduki = ws.meta.eduki
  if (eduki) {
    aus.push({
      titel: 'Werkzeuge',
      zeilen: [
        { label: 'Schul-Apps', text: 'Gestaltung, Satz und Erstellung (mit KI-Unterstützung, von der Lehrkraft geprüft)' },
        ...(ws.meta.ki ? [{ label: kiWerkzeug(ws.meta.ki), text: 'Texte und Aufgaben selbst erstellt mit diesem KI-Tool, von der Lehrkraft geprüft und bearbeitet' }] : [])
      ]
    })
    aus.push({
      titel: 'Nutzungshinweis',
      zeilen: [
        {
          label: `© ${jahr}${eduki.autor.trim() ? ` ${eduki.autor.trim()}` : ''}`,
          text: 'Alle Inhalte ohne andere Angabe sind selbst erstellt. Die Nutzung richtet sich nach den Nutzungsbedingungen von eduki: Vervielfältigung für den eigenen Unterricht ist erlaubt; Weitergabe an Dritte, Veröffentlichung im Internet und Weiterverkauf sind nicht gestattet. Urheber- und Quellenvermerke dürfen nicht entfernt werden. Fremdinhalte unterliegen den oben genannten Lizenzen.'
        }
      ]
    })
    return aus
  }
  aus.push({
    titel: 'Nutzungshinweis',
    zeilen: [
      {
        label: `© ${jahr}${schulName.trim() ? ` ${schulName.trim()}` : ''}`,
        text: 'Dieses Material ist für den eigenen Unterricht bestimmt. Vervielfältigung und Weitergabe an die eigenen Lernenden im Rahmen des Unterrichts sind erlaubt. Nicht gestattet sind die Veröffentlichung im Internet (auch auf offenen Plattformen) und jede kommerzielle Nutzung. Fremdinhalte unterliegen den oben genannten Lizenzen.'
      }
    ]
  })
  return aus
}

/** Herkunft eines Bildes ohne Bildunterschrift (gestaltete und eingefügte Bausteine) */
function bildHerkunft(img: ImageRef): string {
  if (img.citation) return formatCitation(img.citation)
  if (img.credit?.trim()) return img.credit.trim()
  switch (img.source) {
    case 'ai':
      return 'KI-generiert (Bild-KI), von der Lehrkraft ausgewählt'
    case 'own':
      return 'eigenes Bild der Lehrkraft'
    case 'openmoji':
      return 'OpenMoji, https://openmoji.org, Lizenz CC BY-SA 4.0'
    case 'clipart':
      return 'Clipart (selbst erstellt)'
    default:
      return 'Herkunft nicht angegeben – bitte ergänzen'
  }
}

/** Schriften mit Name, Lizenz und Link (eduki verlangt Name und Link der Schrift) */
const FREIE_SCHRIFTEN: Record<string, string> = {
  'source sans 3': 'https://fonts.google.com/specimen/Source+Sans+3',
  'source sans pro': 'https://fonts.google.com/specimen/Source+Sans+3',
  'open sans': 'https://fonts.google.com/specimen/Open+Sans',
  'atkinson hyperlegible': 'https://brailleinstitute.org/freefont',
  lexend: 'https://fonts.google.com/specimen/Lexend',
  'andika': 'https://software.sil.org/andika/',
  'opendyslexic': 'https://opendyslexic.org',
  'nunito': 'https://fonts.google.com/specimen/Nunito',
  'lato': 'https://fonts.google.com/specimen/Lato',
  'merriweather': 'https://fonts.google.com/specimen/Merriweather',
  'roboto': 'https://fonts.google.com/specimen/Roboto',
  'inter': 'https://fonts.google.com/specimen/Inter'
}
function schriftNachweis(schrift: string): string {
  if (SYSTEM_SCHRIFTEN.test(schrift))
    return 'Systemschrift (Microsoft Windows/Office) – Nutzung in Dokumenten erlaubt, https://learn.microsoft.com/typography/fonts/font-faq'
  const link = FREIE_SCHRIFTEN[schrift.toLowerCase()]
  return `frei verwendbare Schrift (SIL Open Font License)${link ? `, ${link}` : ''}`
}
