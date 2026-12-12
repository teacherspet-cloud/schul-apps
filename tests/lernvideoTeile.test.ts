import { describe, expect, it } from 'vitest'
import { titelAusDatei } from '../src/renderer/src/modules/lernvideos/teile'

describe('Titel eines Videoteils aus dem Dateinamen', () => {
  it('ohne Endung, Unterstriche und Kopie-Zähler', () => {
    expect(titelAusDatei('Simple_past_Regel (1).mp4')).toBe('Simple past Regel')
    expect(titelAusDatei('Übung 2.webm')).toBe('Übung 2')
  })
  it('Kamera-Namen ergeben keinen Titel', () => {
    expect(titelAusDatei('IMG_2034.MOV')).toBe('')
    expect(titelAusDatei('video.mp4')).toBe('')
    expect(titelAusDatei('20261212-0815.mp4')).toBe('')
  })
})
