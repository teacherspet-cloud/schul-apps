import { describe, expect, it } from 'vitest'
import { aufBaustein, vorlageVon } from '../src/renderer/src/modules/hoertexte/vorlage'
import type { AudioBlock } from '../src/renderer/src/modules/arbeitsblatt/model/types'

describe('Hörtext aus der Hörtext-App als Baustein (21.12.2026)', () => {
  const app = {
    id: 'ht1-block',
    type: 'audio',
    title: 'At the station',
    textType: 'Dialog',
    transcript: 'A: Hello.\nB: Hi.',
    speakers: [
      { id: 'x1', name: 'A', voiceId: 'v1' },
      { id: 'x2', name: 'B', voiceId: 'v2' }
    ],
    plays: 2,
    beforeListening: '',
    seconds: 30,
    audio: { fileName: 'ht1.mp3', dataUrl: 'data:audio/mpeg;base64,AAAA' },
    url: 'https://www.meineschulapps.de/h/abc'
  } as unknown as AudioBlock
  it('Kopie ohne Tondaten, Kennung und Vorentlastung des Bausteins bleiben', () => {
    const v = vorlageVon(app)
    expect(v.audio).toEqual({ fileName: 'ht1.mp3' })
    const ziel = {
      id: 'b7',
      type: 'audio',
      title: 'Hörtext',
      textType: 'Interview',
      transcript: '',
      speakers: [],
      plays: 2,
      beforeListening: 'Look at the picture.',
      seconds: 0
    } as unknown as AudioBlock
    const neu = aufBaustein(ziel, v)
    expect(neu.id).toBe('b7')
    expect(neu.transcript).toBe(app.transcript)
    expect(neu.url).toBe(app.url)
    expect(neu.speakers.map((s) => s.id)).toEqual(['b7-0', 'b7-1'])
    expect(neu.beforeListening).toBe('Look at the picture.')
    // Vorlage bleibt unverändert (echte Kopie)
    neu.speakers[0].name = 'Z'
    expect(v.speakers[0].name).toBe('A')
  })
})
