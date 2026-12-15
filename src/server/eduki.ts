/**
 * eduki-Funktionen nur für freigeschaltete Konten (15.12.2026, Entscheidung der Lehrkraft: „nur für meinen Account auf
 * dem VPS"). /server/ich.js meldet `eduki` mit dem Namensvorschlag für den Urhebervermerk; nur dann zeigt die
 * Oberfläche den eduki-Modus, die Prüfung und den Steckbrief (renderer › arbeitsblatt/render/eduki.ts).
 *
 * Freigeschaltet: die Konten in SCHULAPPS_EDUKI (Kennungen durch Komma getrennt), sonst die Vorgabe unten.
 */
const VORGABE: Record<string, string> = { '9c33542bd1e6434b9496': 'TeachersPet' }

function freigaben(): Record<string, string> {
  const roh = process.env.SCHULAPPS_EDUKI?.trim()
  if (!roh) return VORGABE
  return Object.fromEntries(
    roh
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => {
        const [id, name] = x.split('=')
        return [id.trim(), (name ?? VORGABE[id.trim()] ?? '').trim()]
      })
  )
}

/** Angaben für /server/ich.js – `null`, wenn das Konto nicht freigeschaltet ist */
export function edukiFuer(nutzerId: string): { vorschlag: string } | null {
  const f = freigaben()
  return nutzerId in f ? { vorschlag: f[nutzerId] } : null
}
