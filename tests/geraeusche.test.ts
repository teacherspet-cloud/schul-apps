import { describe, expect, it } from 'vitest'
import { mp3Rahmen, mp3Sekunden, stilleMp3, verbinde } from '../src/shared/mp3'
import { vertoneHoertext, type Sprecherzeile, type Synthese, type SyntheseTeil } from '../src/shared/vertonung'
import { geraeuschBeschreibung, geraeuschDauer, istGeraeuschName } from '../src/shared/geraeuschZeilen'
import { pcmZuMp3 } from '../src/shared/geraeuschTon'
import { schaetzeSekunden, istDialogSkript } from '../src/renderer/src/shared/verstehen/hoerzeit'
import { listeningFormatsFor } from '../src/renderer/src/modules/arbeitsblatt/didactics/listeningFormats'

/*
 * Wunsch der Lehrkraft (16.12.2026): Geräusche NUR, wenn sie beim Erstellen ausdrücklich eingeschaltet wurden.
 */
function dienst(): Synthese & { auftraege: Sprecherzeile[][] } {
  const auftraege: Sprecherzeile[][] = []
  return {
    modell: 'test',
    auftraege,
    async vertone(zeilen): Promise<SyntheseTeil[]> {
      auftraege.push(zeilen)
      const teile = zeilen.map((_, i) => stilleMp3(1, 20 + i))
      const d = mp3Sekunden(teile[0])
      return [{ mp3: verbinde(teile), zeilen: zeilen.length, zeiten: zeilen.map((_, i) => ({ von: i * d, bis: (i + 1) * d })) }]
    }
  }
}

const zeilen: Sprecherzeile[] = [
  { voiceId: 'a', text: 'Hello, is this the train to Leeds?' },
  { voiceId: 'geraeusch', text: 'train arriving at a platform (2 s)', geraeusch: true },
  { voiceId: 'b', text: 'Yes, it is. Hurry up!' }
]

describe('Geräusche nur ausdrücklich eingeschaltet', () => {
  it('ohne Geräuschfunktion bricht die Vertonung ab, statt eine Geräuschzeile vorzulesen', async () => {
    const d = dienst()
    await expect(vertoneHoertext(zeilen, { sprache: 'en' }, d)).rejects.toThrow(/nicht eingeschaltet/)
    expect(d.auftraege.flat().some((z) => z.geraeusch)).toBe(false)
  })

  it('mit Geräuschfunktion: Sprache an den Sprachdienst, das Geräusch an die Geräuschfunktion, Marken in Reihenfolge', async () => {
    const d = dienst()
    const gerufen: string[] = []
    const erg = await vertoneHoertext(zeilen, { sprache: 'en' }, d, null, undefined, async (t) => {
      gerufen.push(t)
      return stilleMp3(2, 99)
    })
    expect(gerufen).toEqual(['train arriving at a platform (2 s)'])
    expect(d.auftraege.map((a) => a.map((z) => z.voiceId))).toEqual([['a'], ['b']])
    expect(d.auftraege.flat().some((z) => z.geraeusch)).toBe(false)
    expect(erg.zeitmarken).toHaveLength(3)
    expect(erg.zeitmarken[1]).toBeGreaterThan(erg.zeitmarken[0])
    expect(erg.zeitmarken[2] - erg.zeitmarken[1]).toBeGreaterThan(1.9)
  })

  it('Namen, Dauer und Beschreibung der Geräuschzeilen', () => {
    expect(istGeraeuschName('Geräusch')).toBe(true)
    expect(istGeraeuschName('SFX')).toBe(true)
    expect(istGeraeuschName('Tom')).toBe(false)
    expect(geraeuschDauer('doorbell ringing (2 s)')).toBe(2)
    expect(geraeuschDauer('doorbell ringing')).toBe(3)
    expect(geraeuschDauer('rain (30 s)')).toBe(6)
    expect(geraeuschBeschreibung('doorbell ringing (2 s)')).toBe('doorbell ringing')
  })

  it('Geräuschzeilen zählen nicht als Sprecher und gehen mit ihrer Dauer in die Länge ein', () => {
    const skript = 'Tom: Hello there, how are you today?\nGeräusch: doorbell ringing (4 s)'
    expect(istDialogSkript(skript)).toBe(false)
    expect(schaetzeSekunden(skript)).toBe(schaetzeSekunden('Tom: Hello there, how are you today?') + 4)
  })

  it('die Textsorte „Szene mit Geräuschen" gibt es nur mit eingeschalteten Geräuschen', () => {
    expect(listeningFormatsFor('B1').some((f) => f.id === 'sound-scene')).toBe(false)
    expect(listeningFormatsFor('B1', true).some((f) => f.id === 'sound-scene')).toBe(true)
  })

  it('Stereo-Rohton wird zu MP3 im Format der Sprache (44,1 kHz mono)', () => {
    const pcm = new Uint8Array(24000 * 2 * 2)
    const dv = new DataView(pcm.buffer)
    for (let i = 0; i < 24000; i++) {
      dv.setInt16(i * 4, Math.round(Math.sin(i / 10) * 8000), true)
      dv.setInt16(i * 4 + 2, Math.round(Math.sin(i / 7) * 8000), true)
    }
    const mp3 = pcmZuMp3(pcm)
    const r = mp3Rahmen(mp3)
    expect(r.length).toBeGreaterThan(30)
    const h = (mp3[r[0].start + 2] << 8) | mp3[r[0].start + 3]
    expect((h >>> 6) & 3).toBe(3) // Kanalmodus mono
    expect((h >>> 10) & 3).toBe(0) // 44,1 kHz
    expect(mp3Sekunden(mp3)).toBeGreaterThan(0.95)
  })
})
