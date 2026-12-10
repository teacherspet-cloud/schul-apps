import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'

/*
 * Papierkorb (09.12.2026, Explorer Etappe 4; abgestimmt 03.12.2026): Gelöschtes kommt mit Themenbereich in den
 * Papierkorb, 30 Tage wiederherstellbar, danach endgültig weg; verschlüsselt (Elternbriefe); interne Aufräumarbeiten
 * ohne Papierkorb; Rückmeldungen gar nicht (Löschkonzept).
 */
const wurzel = mkdtempSync(join(tmpdir(), 'schulapps-korb-'))
vi.mock('electron', () => ({ app: { getPath: () => wurzel } }))

const ruhend = await import('../src/main/services/storage/ruhend')
const korb = await import('../src/main/services/storage/papierkorb')
const { WEGE } = await import('../src/main/services/paket/wege')
const themen = await import('../src/main/services/storage/themen')

ruhend.ruhendEinschalten(wurzel, {
  verfuegbar: () => true,
  verschluesseln: (t) => new TextEncoder().encode(`DPAPI:${Buffer.from(t).toString('hex')}`),
  entschluesseln: (b) => Buffer.from(new TextDecoder().decode(b).slice(6), 'hex').toString()
})

describe('Papierkorb', () => {
  it('Löschen → im Papierkorb; Wiederherstellen samt Themenbereich', () => {
    WEGE.arbeitsblatt.save({ id: 'blatt0001', name: 'Fotosynthese', stats: { subjectId: 'biologie', grade: 7 }, payload: { version: 1, meta: { title: 'Fotosynthese' } } })
    themen.themenBereichSetzen({ id: 'bereich1', fachId: 'biologie', name: 'Pflanzen' })
    themen.themenZuordnen({ 'arbeitsblatt:blatt0001': { bereichId: 'bereich1', von: 'hand', am: new Date().toISOString() } })
    korb.inDenKorb('arbeitsblatt', 'blatt0001')
    const liste = korb.korbListe()
    expect(liste).toHaveLength(1)
    expect(liste[0]).toMatchObject({ art: 'arbeitsblatt', docId: 'blatt0001', name: 'Fotosynthese' })
    expect(new Date(liste[0].bis).getTime() - new Date(liste[0].geloescht).getTime()).toBe(30 * 86_400_000)
    // Zuordnung weg (wie nach dem Löschen) – das Wiederherstellen setzt sie wieder
    themen.themenZuordnen({ 'arbeitsblatt:blatt0001': null })
    const r = korb.korbWiederherstellen(liste[0].id)
    expect(r).toMatchObject({ art: 'arbeitsblatt', id: 'blatt0001', name: 'Fotosynthese' })
    expect((WEGE.arbeitsblatt.get('blatt0001') as { name: string }).name).toBe('Fotosynthese')
    expect(themen.leseThemen().zuordnungen['arbeitsblatt:blatt0001']?.bereichId).toBe('bereich1')
    expect(korb.korbListe()).toHaveLength(0)
  })
  it('verschlüsselt: Namen stehen nicht im Klartext auf der Platte', () => {
    WEGE.elternbrief.save({ id: 'brief0001', name: 'Wandertag', stats: {}, payload: { text: 'Malte Mustermann fährt mit' } })
    korb.inDenKorb('elternbrief', 'brief0001')
    const dir = join(wurzel, 'papierkorb')
    expect(existsSync(dir)).toBe(true)
    for (const f of readdirSync(dir)) expect(readFileSync(join(dir, f)).toString('latin1')).not.toContain('Malte')
    korb.korbLeeren()
  })
  it('nach 30 Tagen endgültig weg; interne Aufräumarbeiten ohne Papierkorb; keine Rückmeldungen', () => {
    WEGE.tafelbild.save({ id: 'tafel0001', name: 'Zelle', stats: {}, payload: {} })
    korb.inDenKorb('tafelbild', 'tafel0001')
    expect(korb.korbAufraeumen(Date.now() + 29 * 86_400_000)).toBe(0)
    expect(korb.korbAufraeumen(Date.now() + 31 * 86_400_000)).toBe(1)
    expect(korb.korbListe()).toHaveLength(0)
    korb.ohneKorb(() => korb.inDenKorb('tafelbild', 'tafel0001'))
    expect(korb.korbListe()).toHaveLength(0)
    expect(Object.values(korb.KORB_ARTEN)).not.toContain('rueckmeldung')
  })
})
