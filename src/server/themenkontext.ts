/**
 * Kontext für die Themenvorschläge von Lernvideos und Hörtexten (10.12.2026, shared/lernvideoThemen.ts):
 * Vorwissen der Lerngruppe (wie /server/vorwissen, ohne Namen), laufende Reihen mit den nächsten Schritten, Titel der
 * Materialien der letzten sechs Wochen, Überthemen des Jahrgangs (Kerncurriculum bzw. schulinternes Curriculum) und das
 * Überthema, zu dem zuletzt Material entstand. Nur die eigene Lerngruppe der Lehrkraft.
 */
import type { Anfrage } from './http'
import { json } from './http'
import { lerngruppe } from './onlinetest'
import { reihenKontextDerGruppe } from './reihen'
import { kandidatenDerGruppe, themenAus } from './ueberthemen'
import { vorwissenDerGruppe } from './vorwissen'
import { WEITERE } from '../shared/ueberthemen'
import type { ThemenKontextAntwort } from '../shared/lernvideoThemen'

const WOCHEN_MS = 42 * 864e5

export function themenKontextFuer(lehrkraftId: string, gruppeId: string, jetzt = Date.now()): ThemenKontextAntwort | null {
  const g = lerngruppe(gruppeId)
  if (!g || g.lehrkraft_id !== lehrkraftId) return null
  const themen = themenAus(g, [g], jetzt)
  const neu = themen
    .flatMap((t) => t.materialien.map((m) => ({ m, t })))
    .filter(({ m }) => m.art !== 'rueckmeldung' && jetzt - (Date.parse(m.erstellt) || 0) < WOCHEN_MS)
    .sort((a, b) => (Date.parse(b.m.erstellt) || 0) - (Date.parse(a.m.erstellt) || 0))
  const materialien = [...new Set(neu.map(({ m }) => m.titel.trim()).filter(Boolean))].slice(0, 5)
  const aktuell = neu.find(({ t }) => t.schluessel !== WEITERE)?.t.name
  return {
    vorwissen: vorwissenDerGruppe(g, jetzt),
    reihen: reihenKontextDerGruppe(lehrkraftId, g.id),
    materialien,
    kc: kandidatenDerGruppe(g, jetzt)
      .map((k) => k.name)
      .slice(0, 8),
    ...(aktuell ? { kcAktuell: aktuell } : {})
  }
}

export function themenKontextRoute(): (k: Anfrage) => Promise<boolean> {
  return async ({ url, req, res, sitzung }) => {
    if (url.pathname !== '/server/themenkontext') return false
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
    if (req.method !== 'GET') return json(res, 405, { fehler: 'Nicht erlaubt.' }), true
    const k = themenKontextFuer(sitzung.nutzer.id, String(url.searchParams.get('gruppe') ?? ''))
    if (!k) return json(res, 404, { fehler: 'Diese Lerngruppe gibt es nicht.' }), true
    return json(res, 200, k), true
  }
}
