import { Menu } from '@mantine/core'
import { IconBookmark } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import type { VorlagenProgramm } from '@shared/bausteinVorlagen'
import type { LearnerProfile } from '../didactics/profile'
import type { Zwischenablage } from '../generation/einfuegen'
import type { Sheet, Worksheet, WsBlock } from '../model/types'
import { BausteinVorlagenDialog, VorlageSpeichernFenster } from './BausteinVorlagen'
import { EigenerBausteinDialog, type EinfuegeStelleWahl } from './EigenerBausteinDialog'
import { ausPasteEreignis, EinfuegeBausteinDialog } from './EinfuegeBausteinDialog'
import { eigenerBausteinAuftrag, EigenRueckfrageFenster, erzaehlungAuftrag, optimierenAuftrag, vorlageGruppe, type BausteinZiel } from './bausteinAuftrag'
import { ErzaehlungDialog } from './ErzaehlungDialog'
import { erzaehlungMoeglich } from '../didactics/erzaehlung'

/**
 * „Eigener Baustein mit KI …", „Leerer Baustein zum Einfügen …", „Aus meinen Bausteinen …" und „Als Vorlage speichern …"
 * für die Editoren von Arbeitsblatt, Klassenarbeit, Lernzielkontrolle und Grammatiktest (14.12.2026) – samt Strg+V auf dem Blatt.
 *  - `einfuegen`: sofort, ohne KI („So einfügen", Einfüge-Baustein ohne Optimieren) – ein Rückgängig-Schritt.
 *  - `ziel`: wohin Hintergrund-Aufträge (KI-Baustein, Optimieren, Neu erzeugen) ihr Ergebnis legen.
 */
export function useBausteinWerkzeuge({
  ws,
  sheet,
  profile,
  programm,
  aktiv,
  einfuegen,
  ziel
}: {
  /** null, solange nichts geladen ist (der Hook steht vor dem frühen return der Editoren) */
  ws: Worksheet | null
  sheet: Sheet | null
  profile: LearnerProfile | null
  programm: VorlagenProgramm
  /** Strg+V nur, solange der Editor sichtbar ist und Inhalt hat */
  aktiv: boolean
  einfuegen: (neu: WsBlock[], stelle: EinfuegeStelleWahl) => void
  ziel: BausteinZiel | null
}): {
  menue: (blockId: string, versatz: 0 | 1) => { onEigener: () => void; onLeer: () => void; onVorlagen: () => void; onErzaehlung?: () => void }
  /** „Als Vorlage speichern …" fürs ⋯-Menü eines Bausteins */
  vorlagePunkt: (block: WsBlock) => React.ReactNode
  dialoge: React.ReactNode
} {
  const [eigen, setEigen] = useState<EinfuegeStelleWahl | null>(null)
  const [leer, setLeer] = useState<EinfuegeStelleWahl | null>(null)
  const [leerInhalt, setLeerInhalt] = useState<Zwischenablage | null>(null)
  const [vorlagen, setVorlagen] = useState<EinfuegeStelleWahl | null>(null)
  const [erzaehlung, setErzaehlung] = useState<EinfuegeStelleWahl | null>(null)
  const [speichern, setSpeichern] = useState<{ bausteine: WsBlock[]; wunsch: string } | null>(null)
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

  const menue = (blockId: string, versatz: 0 | 1): { onEigener: () => void; onLeer: () => void; onVorlagen: () => void; onErzaehlung?: () => void } => ({
    onEigener: () => setEigen({ nebenId: blockId, versatz }),
    onLeer: () => (setLeerInhalt(null), setLeer({ nebenId: blockId, versatz })),
    onVorlagen: () => setVorlagen({ nebenId: blockId, versatz }),
    // Geschichtserzählung (23.12.2026): nur im Arbeitsblatt der Fächer Geschichte und Politik
    ...(programm === 'arbeitsblatt' && ws && erzaehlungMoeglich(ws.meta.subjectId) ? { onErzaehlung: () => setErzaehlung({ nebenId: blockId, versatz }) } : {})
  })

  const vorlagePunkt = (block: WsBlock): React.ReactNode => (
    <Menu.Item
      leftSection={<IconBookmark size={14} />}
      onClick={() => setSpeichern(vorlageGruppe(sheet?.blocks ?? [block], block))}
      data-menue-vorlage-speichern
    >
      Als Vorlage speichern …
    </Menu.Item>
  )

  const dialoge =
    profile && ws && sheet ? (
      <>
        <EigenerBausteinDialog
          opened={Boolean(eigen)}
          ws={ws}
          stelle={eigen}
          onClose={() => setEigen(null)}
          onStarten={(wunsch, stelle) => ziel && eigenerBausteinAuftrag(ziel, { ws, sheet, profile, stelle, wunsch, programm })}
        />
        <ErzaehlungDialog
          opened={Boolean(erzaehlung)}
          ws={ws}
          stelle={erzaehlung}
          onClose={() => setErzaehlung(null)}
          onStarten={(setup, stelle) => ziel && erzaehlungAuftrag(ziel, { ws, sheet, profile, stelle, setup })}
        />
        <EinfuegeBausteinDialog
          opened={Boolean(leer)}
          ws={ws}
          sheet={sheet}
          stelle={leer}
          vorgabe={leerInhalt}
          programm={programm}
          onClose={() => (setLeer(null), setLeerInhalt(null))}
          onEinfuegen={einfuegen}
          onOptimieren={(o, stelle) => ziel && optimierenAuftrag(ziel, { ws, sheet, profile, stelle, programm, ...o })}
        />
        <BausteinVorlagenDialog
          opened={Boolean(vorlagen)}
          ws={{ ...ws, sheets: [sheet] }}
          stelle={vorlagen}
          onClose={() => setVorlagen(null)}
          onEinfuegen={einfuegen}
          onNeuErzeugen={(v, stelle) =>
            ziel &&
            eigenerBausteinAuftrag(ziel, {
              ws,
              sheet,
              profile,
              stelle,
              programm,
              wunsch: v.wunsch,
              vorher: v.bausteine as WsBlock[],
              aenderung:
                'Diese Vorlage für dieses Blatt neu erzeugen: Art, Aufbau und Umfang beibehalten, Inhalte an Thema, Jahrgang und Niveau dieses Blattes anpassen.'
            })
          }
        />
        <VorlageSpeichernFenster angaben={speichern && { ...speichern, ws, programm }} onClose={() => setSpeichern(null)} />
        <EigenRueckfrageFenster docId={ziel?.docId} />
      </>
    ) : null

  return { menue, vorlagePunkt, dialoge }
}
