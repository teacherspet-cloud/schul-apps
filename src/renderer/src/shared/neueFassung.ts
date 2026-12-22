/*
 * NEUE FASSUNG (22.12.2026, Wunsch der Lehrkraft): Offene Tabs der Web-App (iPad, Browser) blieben nach dem
 * Aufspielen auf dem alten Stand, bis man selbst neu lud. Jetzt merkt sich die Seite beim Laden die Fassung des
 * Servers (GET /fassung) und fragt alle paar Minuten – und wenn der Tab wieder sichtbar wird – erneut nach. Läuft
 * inzwischen eine andere Fassung, erscheint oben eine Leiste „Neue Fassung – neu laden“. Nie automatisch neu laden:
 * offene Arbeit (Editor, Test) könnte verloren gehen. Ohne DOM-Rahmen, damit Lehrkraft- und Schülerbereich sie teilen.
 */

const ABSTAND_MS = 5 * 60 * 1000

/** Unterscheidet sich die Fassung jetzt von der beim Laden? Leere oder fehlende Angaben gelten nie als neu. */
export const istNeueFassung = (beimLaden: string, jetzt: string): boolean => Boolean(beimLaden && jetzt && beimLaden !== jetzt)

async function holeFassung(): Promise<string> {
  try {
    const r = await fetch('/fassung', { cache: 'no-store' })
    if (!r.ok) return ''
    const j = (await r.json()) as { fassung?: unknown }
    return typeof j.fassung === 'string' ? j.fassung : ''
  } catch {
    return ''
  }
}

function leisteZeigen(): void {
  if (document.querySelector('[data-neue-fassung]')) return
  const leiste = document.createElement('div')
  leiste.setAttribute('data-neue-fassung', '')
  leiste.setAttribute('role', 'status')
  leiste.style.cssText = [
    'position:fixed',
    'top:0',
    'left:0',
    'right:0',
    'z-index:100000',
    'display:flex',
    'gap:12px',
    'align-items:center',
    'justify-content:center',
    'flex-wrap:wrap',
    'padding:8px 14px',
    'padding-top:calc(8px + env(safe-area-inset-top, 0px))',
    'background:#1c7ed6',
    'color:#fff',
    'font:500 15px/1.35 system-ui, sans-serif',
    'box-shadow:0 2px 10px rgba(0,0,0,.25)'
  ].join(';')
  const text = document.createElement('span')
  text.textContent = 'Es gibt eine neue Fassung der Schul-Apps. Speichere offene Arbeit und lade die Seite neu.'
  const knopf = document.createElement('button')
  knopf.type = 'button'
  knopf.textContent = 'Neu laden'
  knopf.setAttribute('data-neue-fassung-laden', '')
  knopf.style.cssText = 'background:#fff;color:#1c7ed6;border:0;border-radius:6px;padding:6px 14px;font:600 15px system-ui, sans-serif;cursor:pointer'
  knopf.onclick = () => window.location.reload()
  const zu = document.createElement('button')
  zu.type = 'button'
  zu.textContent = '×'
  zu.setAttribute('aria-label', 'Hinweis schließen')
  zu.style.cssText = 'background:transparent;color:#fff;border:0;font:600 22px/1 system-ui, sans-serif;cursor:pointer;padding:0 4px'
  zu.onclick = () => leiste.remove()
  leiste.append(text, knopf, zu)
  document.body.appendChild(leiste)
}

/** Einmal beim Start aufrufen – nur im Browser am Server (die Exe aktualisiert sich selbst). */
export function neueFassungBeobachten(): void {
  let beimLaden = ''
  let gemeldet = ''
  const pruefen = async (): Promise<void> => {
    const jetzt = await holeFassung()
    if (!beimLaden) {
      beimLaden = jetzt
      return
    }
    // Geschlossen und dieselbe neue Fassung: nicht erneut aufdrängen
    if (istNeueFassung(beimLaden, jetzt) && jetzt !== gemeldet) {
      gemeldet = jetzt
      leisteZeigen()
    }
  }
  void pruefen()
  window.setInterval(() => void pruefen(), ABSTAND_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void pruefen()
  })
}
