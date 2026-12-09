import { describe, expect, it } from 'vitest'
import {
  seiteVermessen,
  stelleFinden,
  stellenSetzen,
  textAusZeilen,
  tinteFinden,
  wortAn,
  zeilenZuordnen,
  type AbschriftZeile,
  type Grau,
  type Handschrift
} from '../src/renderer/src/modules/rueckmeldung/handschrift/lage'
import { randLagen } from '../src/renderer/src/modules/rueckmeldung/handschrift/darstellung'
import { transkriptUebernehmen } from '../src/renderer/src/modules/rueckmeldung/generation'
import type { Abgabe, RandKommentar } from '../src/renderer/src/modules/rueckmeldung/model/types'

/*
 * Handschrift im Bogen markieren (09.12.2026, abgestimmt: „Rotstift wie von Hand", iPad-PDFs und Fotos gleich):
 * Die KI schreibt zeilenweise ab, die App findet Zeilen und Wörter im Bild, die Kommentare hängen über ihr Zitat an
 * den Wörtern.
 */

/** Künstliche Seite: Schreiblinien, darauf „Wörter" als Tintenblöcke mit Buchstabenlücken (wie Handschrift) */
function seite(zeilen: string[][], opt: { linien?: boolean; oben?: number; gestrichelt?: boolean } = {}): Grau {
  const b = 600
  const h = 800
  const px = new Uint8Array(b * h).fill(245)
  const abstand = 30
  const oben = opt.oben ?? 100
  const linien = opt.linien ?? true
  // Schreiblinien; „gestrichelt" wie im JPEG eines dünn gerenderten PDFs (jeder dritte Punkt fehlt) und direkt unter der Schrift
  if (linien)
    for (let i = 0; i < 20; i++)
      for (let x = 40; x < 560; x++) if (!opt.gestrichelt || x % 3) px[(oben + i * abstand - (opt.gestrichelt ? 4 : 0)) * b + x] = 150
  zeilen.forEach((woerter, z) => {
    const grund = oben + (z + 1) * abstand - 3
    let x = 50
    for (const w of woerter) {
      for (let c = 0; c < w.length; c++) {
        // Buchstabe: 7 px breit, 12 px hoch, 1 px Lücke zwischen Buchstaben
        for (let y = grund - 12; y < grund; y++) for (let dx = 0; dx < 7; dx++) px[y * b + x + dx] = 20
        x += 8
      }
      x += 14
    }
  })
  return { b, h, px }
}

const SATZ = [
  ['The', 'family', 'has', 'to', 'deal', 'wit', 'fear'],
  ['While', 'Buddy', 'tries', 'black-and-white', 'film'],
  ['outsid', 'also', 'makes', 'th', 'tensions', 'clear.']
]
// Mitten der Zeilen (Pixel 100+30·z+15) in Prozent – die KI schätzt etwas daneben und driftet
const zeilenVon = (ws: string[][], drift = 0): AbschriftZeile[] =>
  ws.map((w, z) => ({ seite: 0, y: ((115 + z * 30) / 800) * 100 + drift * (z + 1), text: w.join(' '), ...(z === 0 ? { absatz: true } : {}) }))

describe('Handschrift vermessen', () => {
  it('Schreiblinien, Zeilen und Wörter an der richtigen Stelle', () => {
    const t = tinteFinden(seite(SATZ))
    expect(t.linien.length).toBeGreaterThanOrEqual(19)
    const zeilen = seiteVermessen(t, zeilenVon(SATZ, 0.6))
    expect(zeilen.every((z) => z.k)).toBe(true)
    // Wort „wit": das 6. Wort der 1. Zeile beginnt bei x = 50 + Buchstaben davor·8 + 5·14
    const vor = ['The', 'family', 'has', 'to', 'deal'].join('').length
    const wit = zeilen[0].woerter[5]
    expect(wit.t).toBe('wit')
    expect(Math.abs((wit.k.x / 100) * 600 - (50 + vor * 8 + 5 * 14))).toBeLessThan(4)
    expect(Math.abs((wit.k.w / 100) * 600 - (3 * 8 - 1))).toBeLessThan(4)
    // Zeile 2 liegt über der zweiten Schreiblinie
    expect(zeilen[1].k!.y).toBeGreaterThan(zeilen[0].k!.y)
  })
  it('ohne Schreiblinien (Foto auf weißem Papier) findet sie die Zeilen über die Tinte', () => {
    const zeilen = seiteVermessen(tinteFinden(seite(SATZ, { linien: false })), zeilenVon(SATZ))
    expect(zeilen.map((z) => z.woerter.length)).toEqual(SATZ.map((w) => w.length))
  })
  it('unterbrochene Schreiblinie direkt unter der Schrift verbindet die Wörter nicht (Befund am echten iPad-PDF)', () => {
    const zeilen = seiteVermessen(tinteFinden(seite(SATZ, { gestrichelt: true })), zeilenVon(SATZ))
    const wit = zeilen[0].woerter[5]
    const vor = ['The', 'family', 'has', 'to', 'deal'].join('').length
    expect(Math.abs((wit.k.x / 100) * 600 - (50 + vor * 8 + 5 * 14))).toBeLessThan(4)
  })
  it('Zuordnung: Reihenfolge bleibt, Kopf- und Druckzeilen werden übersprungen, Drift schadet nicht', () => {
    // Gefunden: Kopf bei 5 %, Druck bei 12 %, dann die Schreibzeilen 50/54/58/62; die KI schätzt 46/52/58/64
    expect(zeilenZuordnen([46, 52, 58, 64], [5, 12, 50, 54, 58, 62], 3)).toEqual([2, 3, 4, 5])
  })
})

describe('Stellen der Kommentare', () => {
  const hs: Handschrift = { seiten: [{ b: 600, h: 800 }], zeilen: seiteVermessen(tinteFinden(seite(SATZ)), zeilenVon(SATZ)) }
  it('Zitat → Wörter; über zwei Zeilen zwei Kästen; Wortteil als Notlösung', () => {
    const wit = stelleFinden(hs, 'wit')!
    expect(wit.kaesten).toHaveLength(1)
    expect(wit.kaesten[0]).toMatchObject(hs.zeilen[0].woerter[5].k)
    expect(stelleFinden(hs, 'deal wit fear')!.kaesten).toHaveLength(1)
    expect(stelleFinden(hs, 'fear. While Buddy')!.kaesten).toHaveLength(2)
    expect(stelleFinden(hs, 'black-and-white')!.kaesten[0]).toMatchObject(hs.zeilen[1].woerter[3].k)
    expect(stelleFinden(hs, 'tension')).not.toBeNull()
    expect(stelleFinden(hs, 'gibt es nicht')).toBeNull()
  })
  it('gleiche Wörter: die Stelle nahe am Hinweis der KI bzw. nach dem vorigen Kommentar', () => {
    const doppelt: Handschrift = {
      ...hs,
      zeilen: [...hs.zeilen, { ...hs.zeilen[0], text: 'th again', woerter: [{ t: 'th', k: { x: 10, y: 60, w: 3, h: 3 } }] }]
    }
    expect(stelleFinden(doppelt, 'th', { y: 60 })!.kaesten[0].y).toBe(60)
    expect(stelleFinden(doppelt, 'th', { y: 20 })!.kaesten[0].y).not.toBe(60)
  })
  it('stellenSetzen: Stellen und x/y; Gesetztes der Lehrkraft bleibt', () => {
    const eingabe: RandKommentar[] = [
      { id: '1', zitat: 'wit', text: 'R', art: 'fehler' as const },
      { id: '2', zitat: 'Buddy', text: 'gut', art: 'lob' as const, gesetzt: true, x: 1, y: 2 },
      { id: '3', zitat: 'nicht da', text: '?', art: 'hinweis' as const, seite: 0, x: 40, y: 40 }
    ]
    const rand = stellenSetzen(eingabe, hs)
    expect(rand[0].stellen).toHaveLength(1)
    expect(rand[0].y).toBeCloseTo(rand[0].stellen![0].y + rand[0].stellen![0].h, 1)
    expect(rand[1]).toMatchObject({ x: 1, y: 2 })
    expect(rand[1].stellen).toBeUndefined()
    expect(rand[2]).toMatchObject({ x: 40, y: 40 })
  })
  it('Klick auf ein Wort rastet ein', () => {
    const w = hs.zeilen[0].woerter[5].k
    expect(wortAn(hs, 0, w.x + w.w / 2, w.y + w.h / 2)).toMatchObject(w)
    expect(wortAn(hs, 0, 99, 99)).toBeNull()
  })
})

describe('Abschrift zeilenweise', () => {
  it('Text aus Zeilen: Absätze, Trennstrich am Zeilenende', () => {
    expect(
      textAusZeilen([
        { seite: 0, text: 'The black-and-white cinema-', absatz: true },
        { seite: 0, text: 'tography creates a mood.' },
        { seite: 1, text: 'In addition, music', absatz: true }
      ])
    ).toBe('The black-and-white cinematography creates a mood.\n\nIn addition, music')
  })
  it('transkriptUebernehmen: Text, Namen ersetzt auch in den Zeilen, Zeilen für die Vermessung', () => {
    const a: Abgabe = { id: 'a', kuerzel: 'S1', name: '', dateiname: 'x.pdf', text: '', bilder: ['data:a', 'data:b'] }
    const neu = transkriptUebernehmen(a, {
      zeilen: [
        { seite: 0, y: 55, text: 'Lena Meyer: Belfast is a drama', absatz: true },
        { seite: 1, y: 14, text: 'that uses colour.', absatz: false }
      ],
      unleserlich: '',
      // seit 09.12.2026: der eigene Name eigens (bekommt das Kürzel der Abgabe), weitere als S1-P1 …
      eigenerName: 'Lena Meyer',
      erkannteNamen: []
    })
    expect(neu.text).toBe('S1: Belfast is a drama that uses colour.')
    expect(neu.scans).toEqual(['data:a', 'data:b'])
    expect(neu.handschrift?.zeilen.map((z) => [z.seite, z.y, z.text])).toEqual([
      [0, 55, 'S1: Belfast is a drama'],
      [1, 14, 'that uses colour.']
    ])
  })
  it('ältere Antwort nur mit text geht weiter', () => {
    const a: Abgabe = { id: 'a', kuerzel: 'S1', name: '', dateiname: 'x.jpg', text: '', bilder: ['data:a'] }
    const neu = transkriptUebernehmen(a, { text: 'Hallo Welt', unleserlich: '', erkannteNamen: [] })
    expect(neu.text).toBe('Hallo Welt')
    expect(neu.handschrift).toBeUndefined()
  })
})

describe('Randnotizen auf Höhe der Zeile', () => {
  const g = (id: string, y: number, text = 'R kurz') => ({
    nr: 1,
    k: { id, zitat: '', text, art: 'fehler' as const, stellen: [{ seite: 0, x: 10, y, w: 5, h: 2 }] }
  })
  it('an der Zeile, Überlappung rutscht nach unten, unten nicht über den Rand', () => {
    const l = randLagen([g('a', 20), g('b', 20.5), g('c', 98, 'lang '.repeat(30))], 170, (k) => k.text)
    expect(l.get('a')!.oben).toBeCloseTo(1 + 0.2 * 170, 0)
    expect(l.get('b')!.oben).toBeGreaterThan(l.get('a')!.oben + 4)
    expect(l.get('c')!.oben).toBeLessThan(171 - 10)
  })
})
