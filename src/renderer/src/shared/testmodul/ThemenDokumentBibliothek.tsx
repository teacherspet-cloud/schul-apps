import { Button, Container, ScrollArea } from '@mantine/core'
import { IconFilePlus, IconFolderOpen } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import type { SavedDokumentMeta } from '@shared/apiShape'
import { BibliothekKopf, useBibliothek, type BibliotheksApi } from '../components/Bibliothek'
import type { VorschauInhalt } from '../components/ThemenBibliothek'
import { Explorer } from '../components/explorer/Explorer'
import { ReiheMarke } from '../reiheZuordnung'
import { beimVerschieben, ladeThemen, themenbereichVon, themenbereichVonHand, useThemen, verschieben } from '../themenbereiche'
import { fachSchluessel, nurListe, type Material } from '../../shell/materialien'
import { materialSchluessel } from '@shared/themen'
import { notifyError } from '../util'
import type { BibliotheksSeiteProps } from './ZweiSchrittModul'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/**
 * Themenbereich eines gespeicherten Dokuments setzen (09.10.2026): im Dokument (`meta.themenbereich`)
 * und im Verzeichnis (stats). Ist es gerade offen, auch im Store – sonst schriebe das automatische
 * Speichern den alten Stand zurück. `null` = wieder automatisch.
 */
export async function themenbereichSpeichern(
  api: BibliotheksApi<SavedDokumentMeta>,
  id: string,
  name: string | null,
  imOffenen?: (id: string, name: string | null) => void
): Promise<void> {
  imOffenen?.(id, name)
  const { id: _id, name: titel, createdAt: _c, updatedAt: _u, payload, thumb, ...stats } = await api.get(id)
  const p = (payload ?? {}) as { meta?: Record<string, unknown> }
  const meta = { ...(p.meta ?? {}) }
  const s: Record<string, unknown> = { ...stats }
  if (name === null) {
    delete meta.themenbereich
    delete s.themenbereich
  } else {
    meta.themenbereich = name
    s.themenbereich = name
  }
  await api.save({ id, name: titel, stats: s, payload: { ...p, meta }, ...(thumb ? { thumb } : {}) })
}

/**
 * Bibliothek der Dokument-Programme mit Themenbereichen (09.10.2026: Tafelbilder, Rückmeldungen):
 * Kopf, Suche, Umbenennen, Kopie, Löschen und Unterrichtsreihen-Schalter wie in EinfacheBibliothek
 * (shared/components/Bibliothek), die Liste selbst ist die ThemenBibliothek.
 */
export default function ThemenDokumentBibliothek({
  props,
  api,
  moduleId,
  titel,
  einzahl,
  mehrzahl,
  neuText,
  offeneId,
  umbenannt,
  geloescht,
  oeffnen,
  kennzeichen,
  info,
  quelleBereich
}: {
  props: BibliotheksSeiteProps
  api: BibliotheksApi<SavedDokumentMeta>
  moduleId: string
  titel: string
  einzahl: string
  mehrzahl: string
  neuText: string
  symbol: ReactNode
  offeneId: () => string
  umbenannt: (m: SavedDokumentMeta) => void
  geloescht: () => void
  oeffnen: (id: string) => Promise<void>
  /** Themenbereich im offenen Dokument nachführen */
  imOffenen: (id: string, name: string | null) => void
  kennzeichen?: (m: SavedDokumentMeta) => ReactNode
  info?: (m: SavedDokumentMeta) => string[]
  vorschau?: (m: SavedDokumentMeta) => (() => Promise<VorschauInhalt>) | undefined
  /** Material, aus dem das Dokument stammt (moduleId, id) – dessen Themenbereich gilt als Vorgabe */
  quelleBereich?: (m: SavedDokumentMeta) => { moduleId: string; id: string } | null
}): React.JSX.Element {
  const bib = useBibliothek<SavedDokumentMeta>(api, { offeneId, umbenannt, geloescht, moduleId })
  const offen = offeneId()
  const themen = useThemen((s) => s.daten)
  const themenDa = useThemen((s) => s.geladen)
  useEffect(() => {
    void ladeThemen().catch(() => undefined)
  }, [])
  const alle = useMemo(() => bib.eintraege ?? [], [bib.eintraege])
  const liste = (x: SavedDokumentMeta[]): Material[] => nurListe(moduleId === 'tafelbild' ? { tafelbilder: x } : { rueckmeldungen: x })
  const eigene = useMemo(() => liste(alle), [alle])
  const nachId = useMemo(() => new Map(alle.map((m) => [m.id, m])), [alle])
  const treffer = bib.treffer((m) => [text(m.thema), text(m.ueberthema), text(m.themenbereich), text(m.subjectLabel), m.grade ? `Klasse ${m.grade}` : ''])
  const suche = bib.suche.trim() !== ''

  /*
   * Übergang in den Explorer (09.12.2026, Etappe 2): Bisher stand der von Hand gewählte Bereich auch im Dokument
   * (meta.themenbereich), und ein Dokument aus einem Material stand bei diesem Material (Absprache 23.10.2026). Beides
   * geht beim Laden in die gemeinsame Zuordnung über – nur, wo es dort noch keine von Hand gibt.
   */
  const MERK = `schul-apps-explorer-uebernommen-${moduleId}`
  const uebernommen = useRef(
    new Set<string>(
      (() => {
        try {
          return JSON.parse(localStorage.getItem(MERK) ?? '[]') as string[]
        } catch {
          return []
        }
      })()
    )
  )
  useEffect(() => {
    if (!bib.eintraege || !themenDa) return
    void (async () => {
      for (const m of bib.eintraege ?? []) {
        if (uebernommen.current.has(m.id)) continue
        uebernommen.current.add(m.id)
        const k = materialSchluessel(moduleId, m.id)
        if (themen.zuordnungen[k]?.von !== 'hand') {
          const fach = fachSchluessel(text(m.subjectId) || text(m.subjectLabel))
          const q = quelleBereich?.(m)
          const qb = q ? themenbereichVon(q.moduleId, q.id, themen) : null
          if (qb) await verschieben([k], qb).catch(() => undefined)
          else if (text(m.themenbereich)) await themenbereichVonHand(moduleId, m.id, fach, text(m.themenbereich)).catch(() => undefined)
        }
      }
      // Einmal je Dokument (das Dokument selbst bleibt unverändert – sein Änderungsdatum zählt für „Zuletzt bearbeitet")
      try {
        localStorage.setItem(MERK, JSON.stringify([...uebernommen.current]))
      } catch {
        /* dann beim nächsten Mal erneut – schadet nicht */
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bib.eintraege, themenDa])

  // Verschieben im Explorer: das Material, aus dem ein Dokument stammt, zieht mit (Absprache 23.10.2026)
  useEffect(
    () =>
      beimVerschieben((schluessel) =>
        schluessel.flatMap((k) => {
          if (!k.startsWith(`${moduleId}:`)) return []
          const m = nachId.get(k.slice(moduleId.length + 1))
          const q = m ? quelleBereich?.(m) : null
          return q ? [materialSchluessel(q.moduleId, q.id)] : []
        })
      ),
    [nachId, moduleId, quelleBereich]
  )

  const auf = (id: string): void => {
    if (id === offen && props.zurueck !== null) props.onZurueck()
    else oeffnen(id).then(props.onOpened).catch(notifyError)
  }

  return (
    <ScrollArea h="100%">
      <Container size="xl" py="lg">
        <BibliothekKopf
          titel={titel}
          untertitel={alle.length === 1 ? `${einzahl} gespeichert` : `${alle.length} ${mehrzahl} gespeichert`}
          zurueck={props.zurueck}
          onZurueck={props.onZurueck}
          suche={bib.suche}
          onSuche={bib.setSuche}
          suchHinweis="Name, Thema, Themenbereich, Fach, Klasse"
          reihe={bib.reihe}
        >
          <Button variant="default" leftSection={<IconFolderOpen size={16} />} onClick={props.onOpenFile}>
            Datei öffnen …
          </Button>
          <Button leftSection={<IconFilePlus size={16} />} onClick={props.onNew}>
            {neuText}
          </Button>
        </BibliothekKopf>
        <Explorer<SavedDokumentMeta>
          moduleId={moduleId}
          artPlural={mehrzahl}
          eigene={eigene}
          treffer={suche ? liste(treffer) : null}
          onNeu={props.onNeuImBereich}
          eigen={{
            bib,
            nachId,
            oeffnen: auf,
            offenId: props.zurueck !== null ? offen : null,
            kennzeichen: (m) => (
              <>
                {kennzeichen?.(m)}
                {bib.reihe.verweis(m.id) && <ReiheMarke verweis={bib.reihe.verweis(m.id)!} size="xs" />}
              </>
            ),
            info: (m) => [...(info?.(m) ?? [text(m.thema)]), text(m.subjectLabel), m.grade ? `Klasse ${m.grade}` : ''].filter((x) => x && x !== m.name).join(' · ')
          }}
        />
      </Container>
    </ScrollArea>
  )
}
