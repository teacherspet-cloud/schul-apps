import { describe, expect, it, vi } from 'vitest'

/*
 * Lernvideos Etappe 3 (10.12.2026): Sprecher-Avatar (HeyGen) und Anschauungsclips (Gemini Omni) – Rechenregeln,
 * öffentliche Fassung, Auslesen der Anbieter-Antwort und die Kostenbremse über den Schlüssel der Schule. Kein Netz.
 */
vi.mock('electron', () => ({ app: { getPath: () => '/tmp/nie-benutzt' }, safeStorage: { isEncryptionAvailable: () => false } }))
vi.mock('../src/main/services/ai/verbrauch', () => ({ merkeVerbrauch: vi.fn(), setzeVerbrauchsHaken: vi.fn() }))

const lv = await import('../src/shared/lernvideo')
const { videoAusAntwort } = await import('../src/main/services/video/videoKi')
const { mitKiNutzung, fremdKosten } = await import('../src/server/kiNutzung')
type Umgebung = import('../src/server/kiNutzung').NutzungsUmgebung

const video = (p: Partial<import('../src/shared/lernvideo').Lernvideo> = {}): import('../src/shared/lernvideo').Lernvideo => ({
  id: 'abcd1234',
  titel: 'Simple past',
  art: 'erklaerfilm',
  thema: 'simple past',
  lernziel: '',
  ziel: { fachId: 'englisch', fach: 'Englisch', jahrgang: 6 },
  stufe: 'standard',
  sprache: 'de',
  sprachNiveau: 'einfach',
  zielSekunden: 150,
  drehbuch: [
    { id: 's1', art: 'titel', ueberschrift: 'Simple past', punkte: ['Gestern'], hervorheben: [], sprechtext: 'Hallo.' },
    { id: 's2', art: 'regel', ueberschrift: 'Regel', punkte: ['-ed'], hervorheben: [], sprechtext: 'Man hängt ed an.' }
  ],
  ton: { fileName: 'lv-abcd1234.mp3', sekunden: 42.3, zeitmarken: [0, 20], skript: 'x', stimme: 'v' },
  fragen: [],
  fragenAn: false,
  herkunft: 'ki',
  erstellt: '2026-12-10T10:00:00Z',
  geaendert: '2026-12-10T10:00:00Z',
  ...p
})

const sprecher = (p: Partial<import('../src/shared/lernvideo').SprecherAuftrag> = {}): import('../src/shared/lernvideo').SprecherAuftrag => ({
  anbieter: 'heygen',
  avatarId: 'a1',
  avatarName: 'Anna',
  status: 'fertig',
  gestartet: '2026-12-10T10:00:00Z',
  tonSekunden: 42.3,
  euro: 2.58,
  fileName: 'abcd1234-s.mp4',
  ...p
})

describe('Sprecher-Avatar', () => {
  it('ist nur bereit, wenn er fertig ist und zur aktuellen Vertonung passt', () => {
    expect(lv.sprecherBereit(video({ sprecher: sprecher() }))).toBe(true)
    expect(lv.sprecherBereit(video({ sprecher: sprecher({ status: 'laeuft' }) }))).toBe(false)
    // Neu vertont (andere Länge) → veraltet, wird nicht gezeigt
    const neu = video({ sprecher: sprecher(), ton: { fileName: 'lv-abcd1234.mp3', sekunden: 50, zeitmarken: [0, 25], skript: 'y', stimme: 'v' } })
    expect(lv.sprecherBereit(neu)).toBe(false)
    expect(lv.sprecherVeraltet(neu)).toBe(true)
    expect(lv.sprecherVeraltet(video({ sprecher: sprecher() }))).toBe(false)
  })

  it('öffentliche Fassung: Sprecher und Clips als Merkmal, ohne Dateinamen und Prompt', () => {
    const v = video({
      sprecher: sprecher(),
      drehbuch: video().drehbuch!.map((s, i) => (i === 1 ? { ...s, clip: { fileName: 'abcd1234-c-s2.mp4', sekunden: 6, prompt: 'geheim', erstellt: 'x' } } : s))
    })
    const o = lv.oeffentlicheFassung(v, 'en')
    expect(o.sprecher).toBe(true)
    expect(o.drehbuch?.map((s) => Boolean(s.clip))).toEqual([false, true])
    const json = JSON.stringify(o)
    expect(json).not.toContain('abcd1234-s.mp4')
    expect(json).not.toContain('geheim')
    expect(o.kiHinweis).toMatch(/Sprecher-Avatar, Anschauungsclips/)
    expect(lv.oeffentlicheFassung(video({ sprecher: sprecher({ status: 'laeuft' }) }), 'en').sprecher).toBeUndefined()
  })
})

describe('Kosten und Clips', () => {
  it('schätzt nach Sekunden (Faustregel) und rundet auf Cent', () => {
    expect(lv.videoKosten('heygen', 60)).toBe(3.6)
    expect(lv.videoKosten('gemini', 6)).toBe(0.42)
    expect(lv.videoKosten('gemini', -3)).toBe(0)
    expect(lv.euroText(0.42)).toBe('0,42 €')
    expect(fremdKosten({ anbieter: 'google', art: 'video', sekunden: 6 })).toBe(0.42)
    expect(fremdKosten({ anbieter: 'heygen', art: 'video', sekunden: 60 })).toBe(3.6)
  })

  it('Cliplänge bleibt zwischen 3 und 15 Sekunden', () => {
    expect(lv.clipSekunden(1)).toBe(3)
    expect(lv.clipSekunden(40)).toBe(15)
    expect(lv.clipSekunden('x')).toBe(6)
    expect(lv.clipSekunden(8)).toBe(8)
  })

  it('Dateinamen gehören erkennbar zum Video (Aufräumen löscht sie nicht als verwaist)', () => {
    expect(lv.clipDateiName('abcd1234', 's-2!')).toBe('abcd1234-c-s2.mp4')
    expect(lv.videoIdVonDatei('abcd1234-c-s2.mp4')).toBe('abcd1234')
    expect(lv.videoIdVonDatei('abcd1234-s.mp4')).toBe('abcd1234')
    expect(lv.videoIdVonDatei('abcd1234.mp4')).toBe('abcd1234')
  })

  it('Vorschlag für den Clip: ohne Text und Sprache im Bild', () => {
    const p = lv.clipVorschlag({ ueberschrift: 'Vulkan', punkte: ['Magma steigt auf'] }, 'Vulkane')
    expect(p).toContain('Magma steigt auf')
    expect(p).toMatch(/No text/)
    expect(p).toMatch(/no speech/)
  })
})

describe('Antwort von Gemini Omni auslesen', () => {
  const b64 = 'A'.repeat(200)
  it('findet das Video in den Schritten (inline)', () => {
    const j = { id: 'i1', status: 'completed', steps: [{ type: 'user_input' }, { type: 'model_output', content: [{ type: 'text', text: 'ok' }, { type: 'video', mime_type: 'video/mp4', data: b64 }] }] }
    expect(videoAusAntwort(j)).toEqual({ daten: b64 })
  })
  it('findet eine Datei-Adresse und meldet fehlende Videos', () => {
    expect(videoAusAntwort({ outputs: [{ mimeType: 'video/mp4', uri: 'https://generativelanguage.googleapis.com/v1beta/files/x' }] })).toEqual({
      uri: 'https://generativelanguage.googleapis.com/v1beta/files/x'
    })
    expect(videoAusAntwort({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'abgelehnt' }] }] })).toBeNull()
  })
})

describe('Kostenbremse über den Schlüssel der Schule', () => {
  function umgebung(o: { schule: boolean; stand: { verbraucht: number; grenze: number } | null; rolle?: string }): { u: Umgebung; gebucht: unknown[] } {
    const gebucht: unknown[] = []
    return {
      gebucht,
      u: {
        nutzer: () => ({ id: 'lk1', rolle: o.rolle ?? 'lehrkraft' }),
        einstellung: () => ({ textProvider: 'openai', access: {}, imageProvider: 'openai', imageAccess: {} }),
        eigenerSchluessel: () => !o.schule,
        schulSchluessel: () => o.schule,
        merke: () => undefined,
        budgetStand: () => o.stand,
        fremdBuchen: (f) => void gebucht.push(f)
      }
    }
  }

  it('lehnt ab, wenn die Schätzung das Monatsbudget übersteigt – der Anbieter wird nicht gefragt', async () => {
    const roh = vi.fn().mockResolvedValue({ sekunden: 42 })
    const { u, gebucht } = umgebung({ schule: true, stand: { verbraucht: 18, grenze: 20 } })
    await expect(mitKiNutzung(roh, u)('lernvideos:sprecher-starten', ['abcd1234', { id: 'a1', name: 'Anna' }, 2.58])).rejects.toThrow(/Budget/)
    await expect(mitKiNutzung(roh, u)('lernvideos:clip', ['abcd1234', 's1', 'prompt', 15])).resolves.toEqual({ sekunden: 42 })
    expect(roh).toHaveBeenCalledTimes(1)
    expect(gebucht).toEqual([{ nutzerId: 'lk1', anbieter: 'google', art: 'video', sekunden: 42 }])
  })

  it('bucht die tatsächlichen Sekunden; eigener Schlüssel wird weder geprüft noch gebucht', async () => {
    const roh = vi.fn().mockResolvedValue({ sekunden: 42 })
    const schule = umgebung({ schule: true, stand: { verbraucht: 0, grenze: 20 } })
    await mitKiNutzung(roh, schule.u)('lernvideos:sprecher-starten', ['abcd1234', { id: 'a1', name: 'Anna' }, 2.58])
    expect(schule.gebucht).toEqual([{ nutzerId: 'lk1', anbieter: 'heygen', art: 'video', sekunden: 42 }])
    const privat = umgebung({ schule: false, stand: { verbraucht: 999, grenze: 20 } })
    await mitKiNutzung(roh, privat.u)('lernvideos:sprecher-starten', ['abcd1234', { id: 'a1', name: 'Anna' }, 2.58])
    expect(privat.gebucht).toEqual([])
  })
})
