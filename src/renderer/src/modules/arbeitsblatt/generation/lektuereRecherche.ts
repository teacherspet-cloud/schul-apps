/**
 * Recherche zu Lektürefiguren für Rollenspiele (18.12.2026, abgestimmt; Gedächtnis „Lektüre-Rollenspiel 18.12.2026").
 *
 * Wunsch der Lehrkraft: Figuren aus Lektüren sollen LEKTÜREGETREU ins Rollenspiel kommen. Deshalb:
 *  1. Websuche nach Fundstellen (Verlags- und Lehrermaterial, Lektürehilfen, Artikel zum Werk, gemeinfreie Volltexte).
 *     Die KI nennt nur Adressen; den Text lädt die App selbst (wie bei den Originalquellen) – eine erfundene Adresse
 *     liefert keinen Text und fällt heraus.
 *  2. Eingefügte Textstellen der Lehrkraft (Quelle „L") haben Vorrang.
 *  3. Die KI baut den Steckbrief NUR aus diesen Texten: jede Angabe mit Fundstelle, „belegt" oder „erschlossen";
 *     was erst nach der gewählten Stelle geschieht, steht getrennt („nicht verwenden").
 *  4. Das Programm verwirft Angaben ohne vorhandene Quelle und meldet Figuren mit zu wenig Belegen.
 *  5. Die Lehrkraft sichtet, korrigiert und bestätigt den Steckbrief (Karte), erst dann entsteht das Rollenspiel.
 * Prinzip aus der Hot-Seating-Praxis: Aussagen in der Rolle sind „steht im Text", „erschlossen" oder „erfunden".
 */
import { arr, enumOf, obj, str } from '../../../shared/aiSchema'
import type { GeladeneQuelle, Quellentreffer } from '@shared/types'
import type { LektuereSetup, LektuereSteckbrief } from '../model/types'
import type { AiCall } from './generate'
import { szenenBereit } from './filmSzenen'

const s = (x: unknown): string => (typeof x === 'string' ? x.trim() : '')

export interface RechercheDienste {
  netzsuche: (auftrag: string) => Promise<Quellentreffer[]>
  laden: (url: string) => Promise<GeladeneQuelle>
  ai: AiCall
}

/** Kennung, für welche Angaben recherchiert wurde – ändert die Lehrkraft Werk, Stelle oder Figuren, ist der Steckbrief veraltet */
export const rechercheFuer = (l: Pick<LektuereSetup, 'werk' | 'autor' | 'stelle' | 'film'>, figuren: string): string =>
  [l.werk, l.autor ?? '', l.stelle ?? '', figuren, ...(l.film ? [`film:${l.film.szenenliste?.text.length ?? 0}`] : [])].map((x) => x.trim().toLowerCase()).join('|')

export const steckbriefAktuell = (l: LektuereSetup | undefined, figuren: string): boolean =>
  Boolean(l?.steckbrief && l.steckbrief.fuer === rechercheFuer(l, figuren))

/** Vom Text nur, was die Figuren oder das Werk betrifft (Absätze mit Namen ± Umfeld), höchstens `max` Zeichen */
export function relevanterText(text: string, namen: string[], max = 9000): string {
  const absaetze = text
    .split(/\n\s*\n|\n(?=[A-ZÄÖÜ])/)
    .map((a) => a.trim())
    .filter((a) => a.length > 40)
  const muster = namen
    .flatMap((n) => n.split(/\s+/))
    .filter((w) => w.length >= 3 && !/^(the|der|die|das|und|and|von|mr|mrs|ms)$/i.test(w.replace(/\.$/, '')))
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = muster.length ? new RegExp(`\\b(${muster.join('|')})`, 'i') : null
  const treffer = new Set<number>()
  absaetze.forEach((a, i) => {
    if (!re || re.test(a)) [i - 1, i, i + 1].filter((k) => k >= 0 && k < absaetze.length).forEach((k) => treffer.add(k))
  })
  const auswahl = [...treffer].sort((a, b) => a - b).map((i) => absaetze[i])
  let out = ''
  for (const a of auswahl.length ? auswahl : absaetze) {
    if (out.length + a.length > max) break
    out += `${a}\n\n`
  }
  return out.trim() || text.slice(0, max)
}

const STECKBRIEF_SCHEMA = obj({
  figuren: arr(
    obj({
      name: str('Name wie im Werk'),
      rolle: str('Rolle im Werk in einem Satz'),
      angaben: arr(
        obj({
          text: str('Merkmal, Handlung, Haltung oder Beziehung – eigene Worte, kein längeres Zitat'),
          art: enumOf(['belegt', 'erschlossen']),
          quelle: str('L oder Q1, Q2 …'),
          stelle: str('Kapitel/Szene/Seite, falls die Quelle sie nennt, sonst leer'),
          zeitpunkt: enumOf(['vor', 'nach', 'unklar'])
        })
      ),
      sprechweise: str('Wie die Figur spricht (Ton, Wortwahl), mit Quelle in Klammern'),
      wissen: str('Was die Figur bis zur Stelle weiß und erlebt hat'),
      spaeter: str('Was erst nach der Stelle geschieht und im Rollenspiel NICHT vorkommen darf (leer bei ganzer Lektüre)')
    })
  ),
  handlung: str('Handlung bis zur Stelle in 4–8 Sätzen'),
  widersprueche: arr(str(), 'Stellen, an denen sich Quellen widersprechen'),
  nichtGefunden: arr(str(), 'gewünschte Figuren, zu denen die Texte nichts sagen')
})

interface SteckbriefAntwort {
  figuren?: {
    name?: string
    rolle?: string
    angaben?: { text?: string; art?: string; quelle?: string; stelle?: string; zeitpunkt?: string }[]
    sprechweise?: string
    wissen?: string
    spaeter?: string
  }[]
  handlung?: string
  widersprueche?: string[]
  nichtGefunden?: string[]
}

/** Steckbrief aus der KI-Antwort: Angaben ohne vorhandene Quelle fallen heraus; Text je Figur zum Sichten und Ändern */
export function steckbriefBauen(
  d: SteckbriefAntwort,
  quellen: { nr: string; titel: string; url?: string }[],
  l: LektuereSetup,
  figurenWunsch: string,
  en: boolean
): LektuereSteckbrief {
  const nrn = new Set(quellen.map((q) => q.nr.toUpperCase()))
  const hinweise: string[] = []
  const figuren = (d.figuren ?? [])
    .filter((f) => s(f.name))
    .map((f) => {
      const alle = (f.angaben ?? []).filter((a) => s(a.text))
      const mitQuelle = alle.filter((a) => nrn.has(s(a.quelle).toUpperCase()))
      // Handlungsstand (Praxislauf „Holes": Zeros Schuhdiebstahl kommt erst spät heraus, die Quelle nannte kein Kapitel):
      // „nach" der Stelle → nicht verwenden; „unklar" → getrennt und gesperrt, bis die Lehrkraft es freigibt
      const mitStand = Boolean(l.stelle?.trim())
      const gut = mitQuelle.filter((a) => !mitStand || a.zeitpunkt === 'vor' || !a.zeitpunkt)
      const nach = mitStand ? mitQuelle.filter((a) => a.zeitpunkt === 'nach') : []
      const unklar = mitStand ? mitQuelle.filter((a) => a.zeitpunkt === 'unklar') : []
      const belegt = gut.filter((a) => a.art !== 'erschlossen').length
      const ohne = alle.length - mitQuelle.length
      const hinweis = [
        ohne ? `${ohne} Angabe(n) ohne nachprüfbare Quelle verworfen.` : '',
        unklar.length ? `${unklar.length} Angabe(n): Zeitpunkt in der Handlung unklar – bitte prüfen.` : '',
        gut.length < 2
          ? 'Weniger als zwei Angaben bis zur Stelle – Textstellen ergänzen oder die Figur entfernen.'
          : belegt < 2
          ? 'Weniger als zwei ausdrücklich belegte Angaben.'
          : ''
      ]
        .filter(Boolean)
        .join(' ')
      const zeilen = [
        s(f.rolle) ? `${en ? 'Rolle im Werk' : 'Rolle im Werk'}: ${s(f.rolle)}` : '',
        ...gut.map(
          (a) => `• ${s(a.text)} (${s(a.quelle).toUpperCase()}${s(a.stelle) ? `, ${s(a.stelle)}` : ''})${a.art === 'erschlossen' ? ' [erschlossen]' : ''}`
        ),
        s(f.sprechweise) ? `Sprechweise: ${s(f.sprechweise)}` : '',
        s(f.wissen) ? `Weiß bis zur Stelle: ${s(f.wissen)}` : '',
        [s(f.spaeter), ...nach.map((a) => `${s(a.text)} (${s(a.quelle).toUpperCase()}${s(a.stelle) ? `, ${s(a.stelle)}` : ''})`)].filter(Boolean).length
          ? `Erst später – nicht verwenden: ${[
              s(f.spaeter),
              ...nach.map((a) => `${s(a.text)} (${s(a.quelle).toUpperCase()}${s(a.stelle) ? `, ${s(a.stelle)}` : ''})`)
            ]
              .filter(Boolean)
              .join(' · ')}`
          : '',
        ...unklar.map(
          (a) => `? ${s(a.text)} (${s(a.quelle).toUpperCase()}) [Zeitpunkt unklar – gesperrt; diesen Vermerk löschen, wenn es bis zur Stelle bekannt ist]`
        )
      ].filter(Boolean)
      return { name: s(f.name), text: zeilen.join('\n'), ...(hinweis ? { hinweis } : {}) }
    })
  for (const w of d.widersprueche ?? []) if (s(w)) hinweise.push(`Quellen widersprechen sich: ${s(w)}`)
  // Die KI schrieb im Praxislauf ganze Erklärsätze statt Namen hinein – lange Einträge stehen als eigener Hinweis
  for (const n of d.nichtGefunden ?? [])
    if (s(n))
      hinweise.push(s(n).split(/\s+/).length > 5 ? s(n) : `Zu „${s(n)}" sagen die Quellen nichts – bitte Textstellen einfügen oder die Figur entfernen.`)
  return { figuren, handlung: s(d.handlung), quellen, hinweise, fuer: rechercheFuer(l, figurenWunsch) }
}

/** Zahl der verwendbaren Angaben einer Figur (Zeilen mit „•") – unter zwei lässt sich der Steckbrief nicht bestätigen */
export const angabenZahl = (text: string): number => text.split('\n').filter((z) => z.trim().startsWith('•')).length

/** Recherche bis zum Steckbrief (ohne Bestätigung) */
export async function figurenRecherchieren(
  l: LektuereSetup,
  figurenWunsch: string,
  fach: 'englisch' | 'deutsch',
  dienste: RechercheDienste,
  melde: (t: string) => void = () => undefined
): Promise<LektuereSteckbrief> {
  const film = l.film
  const werk = `${film ? 'Film ' : ''}„${l.werk.trim()}"${l.autor?.trim() ? ` von ${l.autor.trim()}` : ''}`
  const namen = [l.werk, ...figurenWunsch.split(/[,;]/)].map((x) => x.trim()).filter(Boolean)
  const en = fach === 'englisch'
  // Verfilmung (24.12.2026): nur die bestätigte Szenenliste (S), Untertitel (U) und eigene Notizen (L) – keine Netzsuche
  if (film) {
    if (!szenenBereit(film)) throw new Error('Bitte zuerst die Szenenliste zum Film erstellen und bestätigen.')
    melde('Steckbrief aus der Szenenliste …')
  } else melde('Suche nach Quellen zum Werk …')
  const treffer = film
    ? ([] as Quellentreffer[])
    : await dienste
    .netzsuche(
      [
        `Lektüre ${werk}${figurenWunsch.trim() ? `, Figuren: ${figurenWunsch.trim()}` : ''}.`,
        `Suche Seiten, die die Figuren (Charakter, Beziehungen, Entwicklung) und die Handlung${
          l.stelle?.trim() ? ` bis ${l.stelle.trim()}` : ''
        } zuverlässig beschreiben: Verlags- und Lehrermaterial, Lektürehilfen von Bildungsservern, Artikel zum Werk (z. B. Wikipedia), Figurencharakterisierungen, KAPITELWEISE Zusammenfassungen mit Kapitelnummern (wichtig, damit der Handlungsstand stimmt); bei gemeinfreien Werken auch den Volltext (Projekt Gutenberg, Wikisource).`,
        `Bevorzuge Seiten auf ${en ? 'Englisch oder Deutsch' : 'Deutsch'}. Mindestens vier verschiedene Seiten, darunter eine kapitelweise Zusammenfassung.`
      ].join('\n')
    )
    .catch(() => [] as Quellentreffer[])
  const quellen: { nr: string; titel: string; url?: string; text: string }[] = []
  const auszuege = l.auszuege?.trim() ?? ''
  if (auszuege) quellen.push({ nr: 'L', titel: film ? 'Notizen der Lehrkraft zum Film' : 'Textstellen der Lehrkraft', text: auszuege.slice(0, 20000) })
  if (film) {
    quellen.push({ nr: 'S', titel: 'Szenenliste (von der Lehrkraft bestätigt)', text: film.szenenliste!.text })
    const u = film.untertitel?.text.trim() || (/^\[\d{1,2}:\d{2}/m.test(film.summary) ? film.summary.trim() : '')
    if (u) quellen.push({ nr: 'U', titel: 'Untertitel (Gesprochenes, für die Sprechweise)', text: u.slice(0, 60000) })
  }
  melde(`Lade ${Math.min(6, treffer.length)} Fundstellen …`)
  const geladen = await Promise.all(treffer.slice(0, 6).map((t) => dienste.laden(t.url).catch(() => null)))
  geladen.forEach((g, i) => {
    if (g && !g.fehler && g.text && g.wortzahl >= 150)
      quellen.push({
        nr: `Q${quellen.filter((q) => q.nr !== 'L').length + 1}`,
        titel: g.titel || treffer[i].titel,
        url: g.url || treffer[i].url,
        text: relevanterText(g.text, namen)
      })
  })
  if (!quellen.length) throw new Error('Keine Quelle gefunden. Fügen Sie Textstellen aus Ihrer Ausgabe ein und recherchieren Sie erneut.')
  melde(`Die KI erstellt den Figurensteckbrief aus ${quellen.length} Quelle(n) …`)
  const d = await dienste.ai<SteckbriefAntwort>({
    system:
      'Du bist Fachlehrkraft für Literatur. Du arbeitest AUSSCHLIESSLICH mit den gegebenen Texten. Was dort nicht steht, behauptest du nicht – auch wenn du das Werk zu kennen glaubst.',
    user: [
      `WERK: ${werk}.`,
      l.stelle?.trim()
        ? `HANDLUNGSSTAND: Das Rollenspiel spielt bei „${l.stelle.trim()}". Die Figuren wissen nur, was bis dahin geschehen ist. Was danach geschieht, gehört in „spaeter".`
        : film
        ? 'HANDLUNGSSTAND: ganzer Film.'
        : 'HANDLUNGSSTAND: ganze Lektüre.',
      film
        ? 'FILM: Die Szenenliste S ist nummeriert und in Filmreihenfolge – „vor"/„nach" richtet sich nach den Szenennummern; stelle = Szenennummer(n), z. B. „Szene 7". Die Sprechweise stützt du auf die Untertitel U, sonst auf das Verhalten in S.'
        : '',
      figurenWunsch.trim() ? `FIGUREN: ${figurenWunsch.trim()}` : 'FIGUREN: die 3–5 wichtigsten Figuren.',
      'ZEITPUNKT je Angabe: „vor" = geschieht bzw. ist bekannt bis zur Stelle, „nach" = erst danach (gehört nicht ins Spiel), „unklar" = die Texte lassen nicht erkennen, wann es im Buch geschieht oder herauskommt. Enthüllungen und Wendungen (wer etwas getan hat, Geheimnisse) im Zweifel „unklar". Ohne Handlungsstand immer „vor".',
      'REGELN: Jede Angabe mit quelle (L, S, U oder Q-Nummer). art = „belegt", wenn die Quelle es ausdrücklich sagt; „erschlossen", wenn du es aus der Quelle folgerst. Quelle L (Textstellen der Lehrkraft) hat Vorrang; widersprechen sich Quellen, nenne es in widersprueche. Keine längeren wörtlichen Zitate (höchstens fünf Wörter). 5–9 Angaben je Figur: Herkunft und Lage, Charakter, Haltungen, Beziehungen zu den anderen Figuren, wichtige Handlungen bis zur Stelle.',
      `SPRACHE: Deutsch (Namen wie im Werk).`,
      'TEXTE:',
      ...quellen.map((q) => `--- ${q.nr}: ${q.titel}${q.url ? ` (${q.url})` : ''} ---\n${q.text}`)
    ].filter(Boolean).join('\n\n'),
    schemaName: 'lektuere_steckbrief',
    schema: STECKBRIEF_SCHEMA
  })
  return steckbriefBauen(
    d,
    quellen.map(({ nr, titel, url }) => ({ nr, titel, ...(url ? { url } : {}) })),
    l,
    figurenWunsch,
    en
  )
}

/** Der bestätigte Steckbrief als Vorgabe für die Erstellung */
export function steckbriefPrompt(l: LektuereSetup): string {
  const sb = l.steckbrief
  if (!sb) return ''
  return [
    `${l.film ? 'FILM' : 'LEKTÜRE'}: „${l.werk}"${l.autor ? ` von ${l.autor}` : ''}${
      l.stelle ? `; das Rollenspiel spielt bei „${l.stelle}" – die Figuren wissen NUR, was bis dahin geschehen ist` : ''
    }.`,
    'FIGURENSTECKBRIEF (recherchiert und von der Lehrkraft bestätigt – VERBINDLICH): Die Rollen sind genau diese Figuren (oder eine Auswahl). Charakter, Beziehungen, Lage und Sprechweise bleiben lektüregetreu; nichts widerspricht dem Steckbrief; nichts, was unter „Erst später – nicht verwenden" steht, kommt vor. Erfinden darfst du nur, was der Text offenlässt (eine Leerstelle), und es muss zu den Figuren passen.',
    ...sb.figuren.map((f) => `### ${f.name}\n${f.text}`),
    sb.handlung ? `HANDLUNG BIS ZUR STELLE: ${sb.handlung}` : '',
    'GESPERRT: Zeilen mit „[Zeitpunkt unklar" und alles unter „Erst später" kommen weder in Rollenkarten noch in Belegen, Situation oder Ereigniskarten vor.',
    'Sind es weniger Figuren als Rollen, sind die übrigen Rollen Funktionen (z. B. Erzähler/in, Reporter/in, Moderation, Anklage, Verteidigung) – keine erfundenen Figuren des Werks.',
    'BELEGE: Gib jeder Figur im Feld belege 2–3 Angaben aus ihrem Steckbrief mit Fundstelle in Klammern (z. B. „(Q2, Kap. 3)"), die die Lernenden für ihre Rolle brauchen. Nur echte Angaben über die Figur – nie Sätze über fehlende Quellen.'
  ]
    .filter(Boolean)
    .join('\n\n')
}

// ---------- Treue-Prüfung nach dem Erstellen ----------

const TREUE_SCHEMA = obj({
  pruefungen: arr(
    obj({
      aussage: str(),
      urteil: enumOf(['belegt', 'erschlossen', 'erfunden_passend', 'widerspricht', 'spaeter']),
      grund: str('bei widerspricht/spaeter: was laut Steckbrief stimmt, sonst leer')
    })
  )
})

export interface TreueErgebnis {
  verstoesse: string[]
  zaehlung: Record<string, number>
}

/** Zweite KI-Anfrage: jede Aussage der Rollenkarten gegen den Steckbrief (lektüregetreu? nach der Stelle?) */
export async function treuePruefen(l: LektuereSetup, aussagen: string[], ai: AiCall): Promise<TreueErgebnis> {
  const sb = l.steckbrief
  if (!sb || !aussagen.length) return { verstoesse: [], zaehlung: {} }
  const r = await ai<{ pruefungen?: { aussage?: string; urteil?: string; grund?: string }[] }>({
    system: 'Du prüfst als Literaturlehrkraft streng gegen einen Figurensteckbrief. Du kennst nur diesen Steckbrief.',
    user: [
      `Werk: „${l.werk}"${l.stelle ? `, Stand: ${l.stelle}` : ''}.`,
      'STECKBRIEF:',
      ...sb.figuren.map((f) => `### ${f.name}\n${f.text}`),
      sb.handlung ? `Handlung bis zur Stelle: ${sb.handlung}` : '',
      'Beurteile JEDE Aussage aus dem Rollenspiel: belegt (steht im Steckbrief), erschlossen (folgt daraus), erfunden_passend (Leerstelle, passt zu den Figuren), widerspricht (steht im Widerspruch zum Steckbrief), spaeter (setzt Handlung nach der Stelle voraus).',
      'AUSSAGEN:',
      ...aussagen.map((a, i) => `${i + 1}. ${a}`)
    ]
      .filter(Boolean)
      .join('\n'),
    schemaName: 'lektuere_treue',
    schema: TREUE_SCHEMA
  })
  const zaehlung: Record<string, number> = {}
  const verstoesse: string[] = []
  for (const p of r.pruefungen ?? []) {
    const u = s(p.urteil)
    zaehlung[u] = (zaehlung[u] ?? 0) + 1
    if (u === 'widerspricht' || u === 'spaeter')
      verstoesse.push(
        `${u === 'spaeter' ? 'Greift vor (nach der Stelle)' : 'Widerspricht dem Steckbrief'}: „${s(p.aussage)}"${s(p.grund) ? ` – ${s(p.grund)}` : ''}`
      )
  }
  return { verstoesse, zaehlung }
}
