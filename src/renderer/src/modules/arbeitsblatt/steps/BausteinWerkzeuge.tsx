import { useEffect, useRef, useState } from 'react'
import type { VorlagenProgramm } from '@shared/bausteinVorlagen'
import type { LearnerProfile } from '../didactics/profile'
import type { Zwischenablage } from '../generation/einfuegen'
import type { Sheet, Worksheet, WsBlock } from '../model/types'
import { BausteinVorlagenDialog } from './BausteinVorlagen'
import { EigenerBausteinDialog, type EinfuegeStelleWahl } from './EigenerBausteinDialog'
import { ausPasteEreignis, EinfuegeBausteinDialog } from './EinfuegeBausteinDialog'

/**
 * „Eigener Baustein mit KI …", „Leerer Baustein zum Einfügen …" und „Aus meinen Bausteinen …" für die Editoren von
 * Klassenarbeit, Lernzielkontrolle und Grammatiktest (14.12.2026, Etappe 4) – samt Strg+V auf dem Blatt.
 * `einfuegen` setzt die fertigen Bausteine neben den Anker (in die angezeigte Fassung des Teils).
 */
export function useBausteinWerkzeuge({
  ws,
  sheet,
  profile,
  programm,
  aktiv,
  einfuegen
}: {
  /** null, solange nichts geladen ist (der Hook steht vor dem frühen return der Editoren) */
  ws: Worksheet | null
  sheet: Sheet | null
  profile: LearnerProfile | null
  programm: VorlagenProgramm
  /** Strg+V nur, solange der Editor sichtbar ist und Inhalt hat */
  aktiv: boolean
  einfuegen: (neu: WsBlock[], stelle: EinfuegeStelleWahl) => void
}): {
  menue: (blockId: string, versatz: 0 | 1) => { onEigener: () => void; onLeer: () => void; onVorlagen: () => void }
  dialoge: React.ReactNode
} {
  const [eigen, setEigen] = useState<EinfuegeStelleWahl | null>(null)
  const [eigenStart, setEigenStart] = useState<{ wunsch: string; vorlage: WsBlock[] } | null>(null)
  const [leer, setLeer] = useState<EinfuegeStelleWahl | null>(null)
  const [leerInhalt, setLeerInhalt] = useState<Zwischenablage | null>(null)
  const [vorlagen, setVorlagen] = useState<EinfuegeStelleWahl | null>(null)
  const letzter = useRef('')
  const ankerFallback = useRef('')
  ankerFallback.current = sheet?.blocks[sheet.blocks.length - 1]?.id ?? ''

  useEffect(() => {
    if (!aktiv) return
    const merken = (e: PointerEvent): void => {
      const id = (e.target as HTMLElement | null)?.closest?.('[data-baustein]')?.getAttribute('data-baustein')
      if (id) letzter.current = id
    }
    const paste = (e: ClipboardEvent): void => {
      if (e.defaultPrevented || !e.clipboardData) return
      const a = document.activeElement as HTMLElement | null
      if (a?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return
      if ([...document.querySelectorAll('.mantine-Modal-content, .mantine-Drawer-content')].some((el) => el.getClientRects().length > 0)) return
      const d = e.clipboardData
      if (!d.getData('text/html') && !d.getData('text/plain').trim() && ![...d.items].some((it) => it.type.startsWith('image/'))) return
      e.preventDefault()
      void ausPasteEreignis(d).then((z) => {
        setLeerInhalt(z)
        setLeer({ nebenId: letzter.current || ankerFallback.current, versatz: 1 })
      })
    }
    document.addEventListener('pointerdown', merken, true)
    document.addEventListener('paste', paste)
    return () => {
      document.removeEventListener('pointerdown', merken, true)
      document.removeEventListener('paste', paste)
    }
  }, [aktiv])

  const menue = (blockId: string, versatz: 0 | 1): { onEigener: () => void; onLeer: () => void; onVorlagen: () => void } => ({
    onEigener: () => (setEigenStart(null), setEigen({ nebenId: blockId, versatz })),
    onLeer: () => (setLeerInhalt(null), setLeer({ nebenId: blockId, versatz })),
    onVorlagen: () => setVorlagen({ nebenId: blockId, versatz })
  })

  const dialoge =
    profile && ws && sheet ? (
      <>
        <EigenerBausteinDialog
          opened={Boolean(eigen)}
          ws={ws}
          sheet={sheet}
          stelle={eigen}
          profile={profile}
          start={eigenStart}
          programm={programm}
          onClose={() => (setEigen(null), setEigenStart(null))}
          onEinfuegen={einfuegen}
        />
        <EinfuegeBausteinDialog
          opened={Boolean(leer)}
          ws={ws}
          sheet={sheet}
          stelle={leer}
          profile={profile}
          vorgabe={leerInhalt}
          programm={programm}
          onClose={() => (setLeer(null), setLeerInhalt(null))}
          onEinfuegen={einfuegen}
        />
        <BausteinVorlagenDialog
          opened={Boolean(vorlagen)}
          ws={{ ...ws, sheets: [sheet] }}
          stelle={vorlagen}
          onClose={() => setVorlagen(null)}
          onEinfuegen={einfuegen}
          onNeuErzeugen={(v, st) => {
            setEigenStart({ wunsch: v.wunsch, vorlage: v.bausteine as WsBlock[] })
            setEigen(st)
          }}
        />
      </>
    ) : null

  return { menue, dialoge }
}
