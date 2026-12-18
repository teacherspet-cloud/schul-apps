import { describe, expect, it } from 'vitest'
import {
  angabenZahl,
  figurenRecherchieren,
  rechercheFuer,
  relevanterText,
  steckbriefAktuell,
  steckbriefBauen,
  steckbriefPrompt,
  treuePruefen
} from '../src/renderer/src/modules/arbeitsblatt/generation/lektuereRecherche'
import {
  belegeMitQuelle,
  deutschRegeln,
  englischBloecke,
  englischPruefen,
  englischRegeln,
  mitLektuere,
  rollenAussagen,
  type EnAntwort
} from '../src/renderer/src/modules/arbeitsblatt/didactics/rollenspielEnglisch'
import { rollenspielMoeglich } from '../src/renderer/src/modules/arbeitsblatt/didactics/rollenspiel'
import type { LektuereSetup, TableBlock, TaskBlock, WorksheetMeta } from '../src/renderer/src/modules/arbeitsblatt/model/types'

const lekt: LektuereSetup = {
  werk: 'Tschick',
  autor: 'Wolfgang Herrndorf',
  stelle: 'Kapitel 20',
  bestaetigt: true,
  steckbrief: {
    figuren: [
      { name: 'Maik Klingenberg', text: '• 14 Jahre, Außenseiter (Q1, Kap. 1)\n• schwärmt für Tatjana (Q1)' },
      { name: 'Andrej Tschichatschow („Tschick")', text: '• russischer Spätaussiedler (Q1)\n• fährt den Lada (Q2)' },
      { name: 'Isa', text: '• lebt auf der Müllkippe (Q2)' }
    ],
    handlung: 'Maik und Tschick fahren mit einem gestohlenen Lada los.',
    quellen: [
      { nr: 'Q1', titel: 'Lektürehilfe' },
      { nr: 'Q2', titel: 'Wikipedia' }
    ],
    hinweise: [],
    fuer: ''
  }
}
lekt.steckbrief!.fuer = rechercheFuer(lekt, 'Maik, Tschick, Isa')

const meta = (subjectId: string, rollenspiel: object): WorksheetMeta =>
  ({ subjectId, subjectLabel: subjectId, grade: 8, topic: 'Tschick', learningGoals: '', priorKnowledge: '', rollenspiel } as unknown as WorksheetMeta)

const rolle = (name: string, ziel: string, belege: string[]) => ({
  name,
  alter: '14',
  wer: 'ein Junge auf Reise',
  lage: 'Du bist seit Tagen unterwegs.',
  ziel,
  geheimnis: '',
  profil: ['Was fürchtest du gerade?', 'Wem vertraust du?', 'Was vermisst du?'],
  hotseat: ['Warum bist du losgefahren?', 'Was denkst du über Tschick?', 'Wie geht es dir?', 'Was willst du jetzt?'],
  belege,
  anspruch: 2
})

const antwort: EnAntwort = {
  titel: 'Am Lagerfeuer',
  situation: { titel: 'Nacht im Feld', ort: 'ein Feld', ausgangslage: 'Maik, Tschick und Isa sitzen am Feuer.', aufgabe: 'Entscheidet, ob Isa mitfährt.' },
  rollen: [
    rolle('Maik', 'Du willst, dass Isa mitfährt.', ['Außenseiter (Q1, Kap. 1)']),
    rolle('Tschick', 'Du willst allein mit Maik weiter.', ['fährt den Lada (Q2)']),
    rolle('Isa', 'Du willst nach Prag.', ['lebt auf der Müllkippe (Q2)'])
  ],
  wendungen: ['Ein Auto hält.', 'Es beginnt zu regnen.', 'Der Tank ist fast leer.', 'Isa findet Geld.'],
  redemittel: [
    { funktion: 'Sich rechtfertigen', zeilen: ['Ich habe das nur getan, weil …'], anfaenge: ['Ich musste'], stichwoerter: ['Grund'] },
    { funktion: 'Widersprechen', zeilen: ['Das sehe ich anders.'], anfaenge: ['Aber'], stichwoerter: ['anders'] },
    { funktion: 'Mit dem Text belegen', zeilen: ['Auf Seite 12 steht …'], anfaenge: ['Im Text'], stichwoerter: ['Seite'] }
  ],
  wortschatz: [],
  cando: ['Ich kann meine Figur mit Textstellen begründen.', 'Ich kann in der Rolle antworten.', 'Ich kann Text und Erfindung trennen.'],
  teacherNote: ''
}

describe('Lektüre-Recherche', () => {
  it('relevanter Text: nur Absätze mit Figuren (und Umfeld)', () => {
    const t = [
      'Einleitung über den Verlag und das Programm des Jahres, nichts zur Figur.',
      'Maik ist vierzehn und ein Außenseiter an seiner Schule in Berlin.',
      'Ein Absatz danach mit weiteren Angaben zum Roman insgesamt hier.',
      'Ganz anderes Thema: Preise, Bestellung, Versandbedingungen des Shops.',
      'Noch ein Absatz ohne Bezug, nur Werbung für andere Bücher im Programm.'
    ].join('\n\n')
    const r = relevanterText(t, ['Maik'])
    expect(r).toMatch(/Maik ist vierzehn/)
    expect(r).not.toMatch(/Werbung/)
  })
  it('Steckbrief: Angaben ohne vorhandene Quelle fallen heraus, wenig Belege gemeldet', () => {
    const sb = steckbriefBauen(
      {
        figuren: [
          {
            name: 'Maik',
            rolle: 'Ich-Erzähler',
            angaben: [
              { text: 'Außenseiter', art: 'belegt', quelle: 'Q1', stelle: 'Kap. 1' },
              { text: 'mag Tatjana', art: 'belegt', quelle: 'L' },
              { text: 'erfunden', art: 'belegt', quelle: 'Q9' }
            ],
            spaeter: 'Unfall mit dem Lada'
          },
          { name: 'Isa', angaben: [{ text: 'mutig', art: 'erschlossen', quelle: 'Q1' }] }
        ],
        handlung: 'Fahrt beginnt.',
        widersprueche: ['Alter von Isa'],
        nichtGefunden: ['Horst Fricke']
      },
      [
        { nr: 'L', titel: 'Textstellen der Lehrkraft' },
        { nr: 'Q1', titel: 'Lektürehilfe' }
      ],
      lekt,
      'Maik, Isa',
      false
    )
    expect(sb.figuren[0].text).toMatch(/Außenseiter \(Q1, Kap\. 1\)/)
    expect(sb.figuren[0].text).not.toMatch(/erfunden/)
    expect(sb.figuren[0].hinweis).toMatch(/1 Angabe\(n\) ohne nachprüfbare Quelle verworfen/)
    expect(sb.figuren[0].text).toMatch(/Erst später – nicht verwenden: Unfall/)
    expect(sb.figuren[1].text).toMatch(/\[erschlossen\]/)
    expect(sb.figuren[1].hinweis).toMatch(/Weniger als zwei Angaben bis zur Stelle/)
    expect(sb.hinweise.join(' ')).toMatch(/widersprechen sich: Alter von Isa/)
    expect(sb.hinweise.join(' ')).toMatch(/„Horst Fricke"/)
  })
  it('Handlungsstand: „nach" wandert zu „Erst später", „unklar" wird gesperrt; lange Nicht-gefunden-Sätze als Hinweis', () => {
    const sb = steckbriefBauen(
      {
        figuren: [
          {
            name: 'Zero',
            angaben: [
              { text: 'gräbt mit Stanley', art: 'belegt', quelle: 'Q1', zeitpunkt: 'vor' },
              { text: 'schweigsam', art: 'belegt', quelle: 'Q1', zeitpunkt: 'vor' },
              { text: 'hat die Schuhe gestohlen', art: 'belegt', quelle: 'Q1', zeitpunkt: 'unklar' },
              { text: 'läuft weg', art: 'belegt', quelle: 'Q1', stelle: 'Kap. 31', zeitpunkt: 'nach' }
            ]
          }
        ],
        nichtGefunden: ['Die Quellen ordnen die meisten Informationen keinen Kapitelnummern zu.']
      },
      [{ nr: 'Q1', titel: 'Guide' }],
      { werk: 'Holes', stelle: 'Chapter 20' },
      'Zero',
      true
    )
    const t = sb.figuren[0].text
    expect(t).toMatch(/• gräbt mit Stanley \(Q1\)/)
    expect(t).not.toMatch(/• hat die Schuhe/)
    expect(t).toMatch(/\? hat die Schuhe gestohlen \(Q1\) \[Zeitpunkt unklar – gesperrt/)
    expect(t).toMatch(/Erst später – nicht verwenden: läuft weg \(Q1, Kap\. 31\)/)
    expect(sb.figuren[0].hinweis).toMatch(/Zeitpunkt in der Handlung unklar/)
    expect(sb.hinweise).toEqual(['Die Quellen ordnen die meisten Informationen keinen Kapitelnummern zu.'])
    expect(angabenZahl(t)).toBe(2)
  })
  it('Belege auf der Karte: nur mit Fundstelle, keine Sätze über fehlende Quellen', () => {
    expect(
      belegeMitQuelle([
        'He digs a hole every day. (Q1, p. 9)',
        'Die bereitgestellten Quellen beschreiben Mr. Sirs Rolle nicht (Steckbrief Mr. Sir).',
        'The sources do not describe his voice (Q2).',
        'ohne Fundstelle'
      ])
    ).toEqual(['He digs a hole every day. (Q1, p. 9)'])
  })
  it('Recherche: Netzfunde werden geladen, zu kurze/fehlerhafte verworfen, Auszüge als L', async () => {
    let auftrag = ''
    const sb = await figurenRecherchieren({ werk: 'Tschick', autor: 'Wolfgang Herrndorf', auszuege: 'S. 12: Maik sitzt allein.' }, 'Maik', 'deutsch', {
      netzsuche: async () => [
        { titel: 'Gut', url: 'https://a.de', herkunft: 'netz', auszug: '' },
        { titel: 'Kaputt', url: 'https://b.de', herkunft: 'netz', auszug: '' },
        { titel: 'Kurz', url: 'https://c.de', herkunft: 'netz', auszug: '' }
      ],
      laden: async (url) =>
        url === 'https://a.de'
          ? { url, titel: 'Gut', text: 'Maik ist ein Außenseiter. '.repeat(80), wortzahl: 400 }
          : url === 'https://b.de'
          ? { url, titel: '', text: '', wortzahl: 0, fehler: '404' }
          : { url, titel: 'Kurz', text: 'Maik.', wortzahl: 1 },
      ai: (async (req: { user: string }) => {
        auftrag = req.user
        return {
          figuren: [
            {
              name: 'Maik',
              angaben: [
                { text: 'Außenseiter', art: 'belegt', quelle: 'Q1' },
                { text: 'sitzt allein', art: 'belegt', quelle: 'L', stelle: 'S. 12' }
              ]
            }
          ],
          handlung: 'x'
        }
      }) as never
    })
    expect(sb.quellen.map((q) => q.nr)).toEqual(['L', 'Q1'])
    expect(auftrag).toMatch(/--- L: Textstellen der Lehrkraft/)
    expect(auftrag).not.toMatch(/https:\/\/b\.de/)
    expect(sb.figuren[0].text).toMatch(/sitzt allein \(L, S\. 12\)/)
    expect(steckbriefAktuell({ werk: 'Tschick', autor: 'Wolfgang Herrndorf', steckbrief: sb }, 'Maik')).toBe(true)
    expect(steckbriefAktuell({ werk: 'Tschick', autor: 'Wolfgang Herrndorf', steckbrief: sb }, 'Maik, Isa')).toBe(false)
  })
  it('ohne jede Quelle: klarer Fehler', async () => {
    await expect(
      figurenRecherchieren({ werk: 'Unbekannt' }, '', 'englisch', {
        netzsuche: async () => [],
        laden: async () => ({} as never),
        ai: (async () => ({})) as never
      })
    ).rejects.toThrow(/Keine Quelle gefunden/)
  })
  it('Treue-Prüfung zählt und meldet Widersprüche und Vorgriffe', async () => {
    const t = await treuePruefen(lekt, rollenAussagen(antwort), (async () => ({
      pruefungen: [
        { aussage: 'Maik: Außenseiter', urteil: 'belegt' },
        { aussage: 'Isa will nach Prag', urteil: 'spaeter', grund: 'erst in Kapitel 30' },
        { aussage: 'Tschick ist Deutscher', urteil: 'widerspricht', grund: 'Spätaussiedler' }
      ]
    })) as never)
    expect(t.zaehlung).toEqual({ belegt: 1, spaeter: 1, widerspricht: 1 })
    expect(t.verstoesse.join(' ')).toMatch(/Greift vor.*Kapitel 30/)
    expect(t.verstoesse.join(' ')).toMatch(/Widerspricht dem Steckbrief.*Spätaussiedler/)
  })
  it('Prompt: Steckbrief verbindlich, Stand der Handlung', () => {
    const p = steckbriefPrompt(lekt)
    expect(p).toMatch(/VERBINDLICH/)
    expect(p).toMatch(/„Kapitel 20" – die Figuren wissen NUR/)
    expect(p).toMatch(/### Isa/)
  })
})

describe('Rollenspiel Deutsch und Englisch mit Lektüre', () => {
  it('Deutsch ist wählbar und immer mit Lektüre; Englisch nur beim Anlass Lektüre', () => {
    expect(rollenspielMoeglich('deutsch')).toBe(true)
    expect(mitLektuere(meta('deutsch', {}))).toBe(true)
    expect(mitLektuere(meta('englisch', { anlassArt: 'alltag' }))).toBe(false)
    expect(mitLektuere(meta('englisch', { anlassArt: 'lektuere' }))).toBe(true)
  })
  it('Deutsch-Prompt: szenisch, Format, Steckbrief', () => {
    const m = meta('deutsch', { format: 'dialog', deFormat: 'gericht', anzahl: 4, lektuere: lekt })
    const p = englischRegeln(m, m.rollenspiel!)
    expect(p).toBe(deutschRegeln(m, m.rollenspiel!))
    expect(p).toMatch(/szenisches Interpretieren/)
    expect(p).toMatch(/FIGURENGERICHT/)
    expect(p).toMatch(/GENAU 4/)
    expect(p).toMatch(/Ich kann/)
    expect(p).toMatch(/FIGURENSTECKBRIEF/)
  })
  it('Deutsch-Mappe: Rollenbiografie, heißer Stuhl mit T/E/F, Textcheck, Raster', () => {
    const m = meta('deutsch', { format: 'dialog', deFormat: 'leerstelle', anzahl: 3, lektuere: lekt, rollen: 'Maik, Tschick, Isa' })
    expect(englischPruefen(m, m.rollenspiel!, antwort).probleme).toEqual([])
    const g = englischBloecke(m, m.rollenspiel!, antwort)
    const aufgaben = g.bloecke.filter((b): b is TaskBlock => b.type === 'task')
    expect(aufgaben.filter((a) => a.instruction.startsWith('**Rollenbiografie'))).toHaveLength(3)
    const stuhl = aufgaben.find((a) => a.instruction.startsWith('**Hot seating'))!
    expect((stuhl.answer as { headers: string[] }).headers).toEqual(['Die Gruppe fragt', 'Stichwörter zur Antwort (in der Rolle)', 'T / E / F'])
    expect(aufgaben.some((a) => a.instruction.startsWith('**Textcheck'))).toBe(true)
    expect(g.bloecke.some((b) => b.type === 'phrases' && (b as { title: string }).title === 'Wörter für die Situation')).toBe(false)
    const karte = g.bloecke.find((b) => (b as { title?: string }).title?.startsWith('Rollenkarte: Maik')) as { body: string }
    expect(karte.body).toMatch(/Das weißt du aus dem Text/)
    const raster = g.bloecke.find((b) => (b as TableBlock).title?.startsWith('Bewertungsraster')) as TableBlock
    expect(raster.title).toMatch(/szenisches Interpretieren/)
    expect(raster.rows[0][0]).toBe('Textbezug und Figurengerechtheit')
    const ablauf = g.bloecke.find((b) => (b as TableBlock).title === 'So geht ihr vor') as TableBlock
    expect(ablauf.rows[1][2]).toMatch(/Rollenbiografie/)
  })
  it('fremde Figur und fehlende Belege fallen auf', () => {
    const m = meta('deutsch', { format: 'dialog', anzahl: 3, lektuere: lekt })
    const p = englischPruefen(m, m.rollenspiel!, {
      ...antwort,
      rollen: [antwort.rollen![0], rolle('Harry Potter', 'x', ['y']), rolle('Isa', 'z', [])]
    }).probleme.join(' | ')
    expect(p).toMatch(/Figuren nicht im Steckbrief: Harry Potter/)
    expect(p).toMatch(/Ohne Textbelege: .*Isa/)
  })
})
