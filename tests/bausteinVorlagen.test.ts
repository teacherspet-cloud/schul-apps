// Meine Bausteine + Fachschaft (14.12.2026, „Eigener Baustein mit KI …" Etappe 3)
import { randomBytes } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { setzeSchluesselFuerTests } from '../src/server/geheim'
import { datenbankFuerTests, nutzerAnlegen, type NutzerInfo } from '../src/server/datenbank'
import { fachBausteineRoute } from '../src/server/fachBausteine'
import type { Anfrage } from '../src/server/http'
import { vorlageBereinigt, vorlagenFiltern, VORLAGE_MAX_BYTES, type BausteinVorlage } from '../src/shared/bausteinVorlagen'

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => process.cwd(), getPath: () => `${process.cwd()}/nie-benutzt` } }))

const merke = { id: 'b1', type: 'infoBox', title: 'Merke: Brüche', body: 'Zähler durch Nenner.' }
const vorlage = (x: Partial<BausteinVorlage> = {}): BausteinVorlage => ({
  id: 'vorlage1',
  titel: 'Bruch-Domino',
  wunsch: 'Domino zu Brüchen',
  bausteine: [merke],
  fach: 'mathematik',
  jahrgang: 6,
  programm: 'arbeitsblatt',
  erstellt: '2026-12-14T10:00:00.000Z',
  geaendert: '2026-12-14T10:00:00.000Z',
  ...x
})

describe('Vorlage bereinigen', () => {
  it('übernimmt gültige Felder, lässt Unsinn weg', () => {
    const v = vorlageBereinigt({ ...vorlage(), jahrgang: 99, programm: 'quatsch', bausteine: [merke, 'kaputt', { ohne: 'typ' }] }, 'JETZT')!
    expect(v.bausteine).toHaveLength(1)
    expect(v.jahrgang).toBeUndefined()
    expect(v.programm).toBeUndefined()
    expect(v.geaendert).toBe('JETZT')
    expect(v.erstellt).toBe('2026-12-14T10:00:00.000Z')
  })
  it('ohne Bausteine, mit falscher Kennung oder zu groß: null', () => {
    expect(vorlageBereinigt({ ...vorlage(), bausteine: [] })).toBeNull()
    expect(vorlageBereinigt({ ...vorlage(), id: '../x' })).toBeNull()
    expect(vorlageBereinigt({ ...vorlage(), bausteine: [{ type: 'image', x: 'a'.repeat(VORLAGE_MAX_BYTES) }] })).toBeNull()
  })
  it('filtert nach Suchwörtern (auch im Inhalt) und Fach', () => {
    const l = [
      vorlage(),
      vorlage({ id: 'vorlage2', titel: 'Quellenkritik', wunsch: '', fach: 'geschichte', bausteine: [{ type: 'text', body: 'Weimarer Republik' }] })
    ]
    expect(vorlagenFiltern(l, 'nenner').map((v) => v.id)).toEqual(['vorlage1'])
    expect(vorlagenFiltern(l, 'weimarer republik').map((v) => v.id)).toEqual(['vorlage2'])
    expect(vorlagenFiltern(l, '', 'geschichte').map((v) => v.id)).toEqual(['vorlage2'])
  })
})

async function rufe(n: NutzerInfo, methode: 'GET' | 'POST', pfad: string, koerper: Record<string, unknown> = {}) {
  let code = 0
  let text = ''
  const res = { writeHead: (c: number) => ((code = c), res), setHeader: () => res, end: (s: string) => void (text = s) }
  const k = {
    req: { method: methode, headers: methode === 'POST' ? { 'x-schulapps-token': 'probe' } : {}, socket: {} },
    res,
    url: new URL(`http://x${pfad}`),
    sitzung: { nutzer: n, kennung: 'probe' },
    ip: '',
    koerper: async () => koerper
  } as unknown as Anfrage
  await fachBausteineRoute()(k)
  return { code, d: JSON.parse(text || '{}') as Record<string, unknown> }
}

describe('Bausteine der Fachschaft (Server)', () => {
  let anna: NutzerInfo
  let ben: NutzerInfo
  let admin: NutzerInfo
  let schueler: NutzerInfo
  beforeAll(() => {
    setzeSchluesselFuerTests(randomBytes(32))
    datenbankFuerTests()
    anna = nutzerAnlegen({ benutzer: 'a.lehr', name: 'Anna Lehr', rolle: 'lehrkraft', quelle: 'test' })
    ben = nutzerAnlegen({ benutzer: 'b.lehr', name: 'Ben Lehr', rolle: 'lehrkraft', quelle: 'test' })
    admin = nutzerAnlegen({ benutzer: 'chef', name: 'Chefin', rolle: 'admin', quelle: 'test' })
    schueler = nutzerAnlegen({ benutzer: 'max', name: 'Max', rolle: 'schueler', quelle: 'lokal' })
  })

  it('teilen: sofort sichtbar mit Namen; Fach ist Pflicht; Lernende ausgeschlossen', async () => {
    expect((await rufe(schueler, 'GET', '/server/fach-bausteine?fach=mathematik')).code).toBe(403)
    expect((await rufe(anna, 'POST', '/server/fach-bausteine/teilen', { vorlage: vorlage({ fach: undefined }) })).code).toBe(400)
    const t = await rufe(anna, 'POST', '/server/fach-bausteine/teilen', { vorlage: vorlage() })
    expect(t.code).toBe(200)
    const l = await rufe(ben, 'GET', '/server/fach-bausteine?fach=mathematik')
    const b = (l.d.bausteine as Record<string, unknown>[])[0]
    expect(b).toMatchObject({ titel: 'Bruch-Domino', von: 'Anna Lehr', eigene: false, empfohlen: false, wunsch: 'Domino zu Brüchen' })
    expect(b.id).toBe(t.d.id)
    expect(l.d.darf).toBe(false)
    expect(((await rufe(ben, 'GET', '/server/fach-bausteine?fach=geschichte')).d.bausteine as unknown[]).length).toBe(0)
  })

  it('entfernen nur Besitzer oder Pflegende; empfehlen nur Pflegende (Admin)', async () => {
    const id = String((await rufe(anna, 'POST', '/server/fach-bausteine/teilen', { vorlage: vorlage({ titel: 'Zweiter' }) })).d.id)
    expect((await rufe(ben, 'POST', '/server/fach-bausteine/entfernen', { id })).code).toBe(403)
    expect((await rufe(ben, 'POST', '/server/fach-bausteine/empfehlen', { id })).code).toBe(403)
    expect((await rufe(admin, 'POST', '/server/fach-bausteine/empfehlen', { id, an: true })).code).toBe(200)
    const l = (await rufe(ben, 'GET', '/server/fach-bausteine?fach=mathematik')).d.bausteine as Record<string, unknown>[]
    expect(l[0]).toMatchObject({ id, empfohlen: true })
    expect((await rufe(anna, 'POST', '/server/fach-bausteine/entfernen', { id })).code).toBe(200)
    expect(((await rufe(ben, 'GET', '/server/fach-bausteine?fach=mathematik')).d.bausteine as unknown[]).some((x) => (x as { id: string }).id === id)).toBe(
      false
    )
  })

  it('ohne App-Kopfzeile kein Schreiben', async () => {
    let code = 0
    const res = { writeHead: (c: number) => ((code = c), res), setHeader: () => res, end: () => undefined }
    await fachBausteineRoute()({
      req: { method: 'POST', headers: {}, socket: {} },
      res,
      url: new URL('http://x/server/fach-bausteine/teilen'),
      sitzung: { nutzer: anna, kennung: 'p' },
      ip: '',
      koerper: async () => ({ vorlage: vorlage() })
    } as unknown as Anfrage)
    expect(code).toBe(403)
  })
})
