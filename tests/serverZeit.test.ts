// Uhr des Servers (01.12.2026, Befund „Meine Klassen": Hinzugefügtes erst nach Neuladen sichtbar – Rechneruhr 1,7 s nach)
import { describe, expect, it } from 'vitest'
import { serverAbstand, serverJetzt, serverUhrMerken } from '../src/renderer/src/shared/serverZeit'

describe('Serverzeit aus dem Kopf „Date"', () => {
  it('Rechner geht nach: serverJetzt liegt nicht vor der Serverzeit', () => {
    const lokal = Date.parse('2026-12-01T09:00:00.000Z')
    // Server ist 1,7 s voraus: sein Kopf sagt 09:00:01 (sekundengenau, eigentlich 09:00:01.700)
    serverUhrMerken('Tue, 01 Dec 2026 09:00:01 GMT', lokal)
    expect(serverAbstand()).toBe(2000)
    // Ein eben vom Server gestempelter Abschnitt (09:00:01.700) gilt als frei
    expect(lokal + serverAbstand()).toBeGreaterThanOrEqual(Date.parse('2026-12-01T09:00:01.700Z'))
  })
  it('Unbrauchbares wird ignoriert', () => {
    serverUhrMerken('Tue, 01 Dec 2026 09:00:01 GMT', Date.parse('2026-12-01T09:00:00.000Z'))
    serverUhrMerken('kaputt')
    serverUhrMerken(null)
    serverUhrMerken('Tue, 01 Dec 2020 09:00:01 GMT')
    expect(serverAbstand()).toBe(2000)
    expect(Math.abs(serverJetzt() - Date.now() - 2000)).toBeLessThan(50)
  })
})
