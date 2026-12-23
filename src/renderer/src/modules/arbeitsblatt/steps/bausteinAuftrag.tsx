import { Button, Group, Modal, Stack, Text, TextInput } from '@mantine/core'
import { IconArrowBackUp, IconArrowForwardUp, IconSparkles } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { notifyError } from '../../../shared/util'
import { useEffect, useState } from 'react'
import type { VorlagenProgramm } from '@shared/bausteinVorlagen'
import { starteAuftrag, useRueckfrage } from '../../../shared/auftraege'
import type { LearnerProfile } from '../didactics/profile'
import { browserWorksheetImageDeps } from '../generation/browserImages'
import { eigenerBaustein, eingefuegtOptimieren, type EigeneRueckfrage, type OptimierZiel } from '../generation/generate'
import { browserSourceServices, completeOriginalSources } from '../generation/originalSources'
import { completeWorksheetImages } from '../generation/worksheetImages'
import type { ErzaehlungSetup, Sheet, Worksheet, WsBlock } from '../model/types'
import { erzaehlungErzeugen } from '../generation/erzaehlungBlatt'
import type { EinfuegeStelleWahl } from './EigenerBausteinDialog'

/**
 * „Eigener Baustein mit KI …" und „Mit KI optimieren" als Hintergrund-Aufträge (14.12.2026, Wunsch der Lehrkraft: „erscheint
 * nicht als gequeueter Auftrag … kann die Seite nicht weiter verwenden"). Das Fenster schließt nach dem Start, der Auftrag
 * steht in der Auftragsleiste, das Ergebnis kommt DIREKT an die gewählte Stelle (abgestimmt; Strg+Z nimmt es zurück) – im
 * Dokument, in dem er gestartet wurde, auch wenn inzwischen ein anderes offen ist. Rückfragen der KI: kleines Fenster.
 */
export interface BausteinZiel {
  moduleId: string
  docId: string
  titel: string
  istOffen: () => boolean
  /**
   * Die Bausteinlisten des Dokuments `docId` ändern (über lege…Ab des Programms – auch wenn es nicht mehr offen ist).
   * Die Liste, in der gestartet wurde, steht vorn; `neben` sucht den Anker in allen.
   */
  bearbeiten: (fn: (listen: WsBlock[][]) => void) => Promise<void>
}

export const EIGEN_RUECKFRAGE = 'eigener-baustein'
export interface EigenFrage {
  wunsch: string
  rueckfragen: EigeneRueckfrage[]
}
type Antworten = { frage: string; antwort: string }[]

const gruppe = (): string => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const kurz = (s: string): string => (s.length > 60 ? `${s.slice(0, 58)}…` : s)

/** Bausteine neben dem Anker einsetzen – in der Liste, die ihn enthält (sonst ans Ende der ersten) */
export function neben(listen: WsBlock[][], neu: WsBlock[], stelle: EinfuegeStelleWahl): void {
  const liste = listen.find((l) => l.some((b) => b.id === stelle.nebenId)) ?? listen[0]
  if (!liste) return
  const i = liste.findIndex((b) => b.id === stelle.nebenId)
  liste.splice(i < 0 ? liste.length : i + stelle.versatz, 0, ...neu)
}

async function vervollstaendigen(bausteine: WsBlock[], ws: Worksheet): Promise<void> {
  // Wie „Baustein füllen": Originalquellen und Bilder gleich vervollständigen
  await completeOriginalSources(bausteine, browserSourceServices()).catch(() => undefined)
  if (bausteine.some((b) => b.type === 'image'))
    await completeWorksheetImages(
      bausteine,
      { ...ws.meta, imageSource: ws.meta.imageSource === 'placeholder' ? 'auto' : ws.meta.imageSource },
      await browserWorksheetImageDeps()
    ).catch(() => undefined)
}

const meldungVon = (hinweis: string, bausteine: WsBlock[]): string => {
  const pruefung = bausteine.flatMap((b) => (b.warnings ?? []).filter((w) => w.startsWith('[Prüfung]')).map((w) => w.replace('[Prüfung] ', '')))
  return [hinweis, ...pruefung].filter(Boolean).join(' ') || 'Der Baustein steht auf dem Blatt (Strg+Z nimmt ihn zurück).'
}

export function eigenerBausteinAuftrag(
  ziel: BausteinZiel,
  a: {
    ws: Worksheet
    sheet: Sheet
    profile: LearnerProfile
    stelle: EinfuegeStelleWahl
    wunsch: string
    programm?: VorlagenProgramm
    /** „Für dieses Blatt neu erzeugen" aus Meine Bausteine */
    vorher?: WsBlock[]
    aenderung?: string
  }
): void {
  void starteAuftrag({
    moduleId: ziel.moduleId,
    docId: ziel.docId,
    titel: ziel.titel,
    art: `Eigener Baustein: ${kurz(a.wunsch)}`,
    eingabe: { ws: a.ws, sheet: a.sheet },
    istOffen: ziel.istOffen,
    sperrt: false,
    schluessel: `eigen-${gruppe()}`,
    fehlerTitel: 'Der eigene Baustein konnte nicht erstellt werden',
    arbeit: async ({ ws, sheet }, k) => {
      k.melde('Die KI entwirft den Baustein …')
      const auftrag = { ...a.stelle, wunsch: a.wunsch, programm: a.programm, vorher: a.vorher, aenderung: a.aenderung }
      let e = await eigenerBaustein(ws, sheet, auftrag, a.profile, k.ai)
      if (e.rueckfragen.length) {
        const antworten = await k.frage<Antworten>(EIGEN_RUECKFRAGE, { wunsch: a.wunsch, rueckfragen: e.rueckfragen } satisfies EigenFrage)
        k.melde('Die KI baut den Baustein …')
        e = await eigenerBaustein(ws, sheet, { ...auftrag, antworten }, a.profile, k.ai)
      }
      if (!e.bausteine.length) throw new Error('Die KI hat keinen Baustein geliefert – bitte den Wunsch genauer fassen.')
      k.melde('Quellen und Bilder …')
      await vervollstaendigen(e.bausteine, ws)
      const g = { gruppe: gruppe(), wunsch: a.wunsch }
      return { bausteine: e.bausteine.map((b) => ({ ...b, kiWunsch: g })), meldung: meldungVon(e.hinweis, e.bausteine) }
    },
    abschluss: (e) => e.meldung,
    ablegen: async (e) => {
      await ziel.bearbeiten((l) => neben(l, e.bausteine, a.stelle))
      rueckgaengigHinweis(ziel, e.bausteine, a.stelle, 'Eigener Baustein')
    }
  })
}

export function optimierenAuftrag(
  ziel: BausteinZiel,
  a: {
    ws: Worksheet
    sheet: Sheet
    profile: LearnerProfile
    stelle: EinfuegeStelleWahl
    bausteine: WsBlock[]
    ziele: OptimierZiel[]
    anweisung: string
    programm?: VorlagenProgramm
  }
): void {
  void starteAuftrag({
    moduleId: ziel.moduleId,
    docId: ziel.docId,
    titel: ziel.titel,
    art: 'Eingefügtes Material optimieren',
    eingabe: { ws: a.ws, sheet: a.sheet, bausteine: a.bausteine },
    istOffen: ziel.istOffen,
    sperrt: false,
    schluessel: `optimieren-${gruppe()}`,
    fehlerTitel: 'Das Material konnte nicht optimiert werden',
    arbeit: async ({ ws, sheet, bausteine }, k) => {
      k.melde('Die KI optimiert das eingefügte Material …')
      const e = await eingefuegtOptimieren(ws, sheet, { bausteine, ziele: a.ziele, anweisung: a.anweisung, ...a.stelle, programm: a.programm }, a.profile, k.ai)
      return { bausteine: e.bausteine, meldung: meldungVon(e.hinweis, e.bausteine) }
    },
    abschluss: (e) => e.meldung,
    ablegen: async (e) => {
      await ziel.bearbeiten((l) => neben(l, e.bausteine, a.stelle))
      rueckgaengigHinweis(ziel, e.bausteine, a.stelle, 'Optimiertes Material')
    }
  })
}

/**
 * Rückgängig / Wiederherstellen für das Ergebnis eines Auftrags (14.12.2026, Wunsch der Lehrkraft): ein Hinweis mit zwei
 * Knöpfen. Wirkt im Dokument des Auftrags, auch wenn ein anderes offen ist; Änderungen von Hand bleiben beim
 * Wiederherstellen erhalten (es kommt zurück, was beim Rückgängigmachen entfernt wurde).
 */
export function rueckgaengigHinweis(ziel: BausteinZiel, bausteine: WsBlock[], stelle: EinfuegeStelleWahl, was: string): void {
  const id = `ki-baustein-${gruppe()}`
  const ids = new Set(bausteine.map((b) => b.id))
  let entfernt: WsBlock[] = bausteine
  let drin = true
  let laeuft = false
  let erstes = true
  const schalten = async (): Promise<void> => {
    if (laeuft) return
    laeuft = true
    try {
      if (drin)
        await ziel.bearbeiten((listen) => {
          const weg: WsBlock[] = []
          for (const l of listen)
            for (let i = 0; i < l.length; i++)
              if (ids.has(l[i].id)) {
                weg.push(l[i])
                l.splice(i--, 1)
              }
          if (weg.length) entfernt = weg
        })
      else await ziel.bearbeiten((listen) => !listen.some((l) => l.some((b) => ids.has(b.id))) && neben(listen, entfernt, stelle))
      drin = !drin
      zeigen()
    } catch (e) {
      notifyError(e, drin ? 'Nicht zurückgenommen' : 'Nicht wiederhergestellt')
    } finally {
      laeuft = false
    }
  }
  const zeigen = (): void => {
    const inhalt = {
      id,
      autoClose: 30000,
      withCloseButton: true,
      title: drin ? `${was} eingefügt` : `${was} zurückgenommen`,
      message: (
        <Group gap="xs" mt={4}>
          <Button
            size="compact-xs"
            variant="light"
            leftSection={<IconArrowBackUp size={14} />}
            disabled={!drin}
            onClick={() => void schalten()}
            data-ki-rueckgaengig
          >
            Rückgängig
          </Button>
          <Button
            size="compact-xs"
            variant="light"
            leftSection={<IconArrowForwardUp size={14} />}
            disabled={drin}
            onClick={() => void schalten()}
            data-ki-wiederherstellen
          >
            Wiederherstellen
          </Button>
        </Group>
      )
    }
    if (erstes) notifications.show(inhalt)
    else notifications.update(inhalt)
    erstes = false
  }
  zeigen()
}

/** Rückfragen der KI zu einem laufenden „Eigener Baustein"-Auftrag dieses Dokuments – erscheint nur, solange er wartet */
export function EigenRueckfrageFenster({ docId }: { docId: string | null | undefined }): React.JSX.Element | null {
  const r = useRueckfrage(docId, EIGEN_RUECKFRAGE)
  const daten = r?.daten as EigenFrage | undefined
  const [antworten, setAntworten] = useState<Record<number, string>>({})
  useEffect(() => setAntworten({}), [r])
  if (!r || !daten) return null
  const weiter = (): void =>
    r.antworte(daten.rueckfragen.map((f, n) => ({ frage: f.frage, antwort: antworten[n]?.trim() || 'egal – sinnvoll entscheiden' })) satisfies Antworten)
  return (
    <Modal
      opened
      onClose={weiter}
      size="lg"
      title={
        <Group gap="xs">
          <IconSparkles size={18} />
          <Text fw={600}>Rückfrage zum eigenen Baustein</Text>
        </Group>
      }
      data-eigen-rueckfrage
    >
      <Stack>
        <Text size="sm" c="dimmed">
          {kurz(daten.wunsch)} – vorher kurz geklärt:
        </Text>
        {daten.rueckfragen.map((f, n) => (
          <Stack key={n} gap={6} data-eigen-frage={n}>
            <Text fw={600} size="sm">
              {f.frage}
            </Text>
            <Group gap={6}>
              {f.optionen.map((o) => (
                <Button
                  key={o}
                  size="compact-sm"
                  radius="xl"
                  variant={antworten[n] === o ? 'filled' : 'light'}
                  onClick={() => setAntworten((x) => ({ ...x, [n]: o }))}
                  data-eigen-option={o}
                >
                  {o}
                </Button>
              ))}
            </Group>
            <TextInput
              size="xs"
              placeholder="oder eigene Antwort"
              value={f.optionen.includes(antworten[n] ?? '') ? '' : antworten[n] ?? ''}
              onChange={(e) => setAntworten((x) => ({ ...x, [n]: e.currentTarget.value }))}
            />
          </Stack>
        ))}
        <Group justify="flex-end">
          <Button leftSection={<IconSparkles size={16} />} onClick={weiter} data-eigen-antworten>
            Weiter im Hintergrund
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

/** Alle Bausteine, die mit diesem zusammen entstanden sind (gleiche Gruppe), in Blattreihenfolge – sonst nur er */
export function vorlageGruppe(bloecke: WsBlock[], block: WsBlock): { bausteine: WsBlock[]; wunsch: string } {
  const g = block.kiWunsch?.gruppe
  const bausteine = g ? bloecke.filter((b) => b.kiWunsch?.gruppe === g) : [block]
  return { bausteine: (bausteine.length ? bausteine : [block]).map(({ kiWunsch: _w, ...b }) => b as WsBlock), wunsch: block.kiWunsch?.wunsch ?? '' }
}

/**
 * „Geschichtserzählung mit KI …" (23.12.2026, abgestimmt: Materialform UND Baustein): Erzählung, Hörfassung, Aufgaben
 * und Prüfbericht entstehen wie in der Materialform (generation/erzaehlungBlatt.ts) und stehen an der gewählten Stelle.
 */
export function erzaehlungAuftrag(
  ziel: BausteinZiel,
  a: { ws: Worksheet; sheet: Sheet; profile: LearnerProfile; stelle: EinfuegeStelleWahl; setup: ErzaehlungSetup }
): void {
  void starteAuftrag({
    moduleId: ziel.moduleId,
    docId: ziel.docId,
    titel: ziel.titel,
    art: 'Geschichtserzählung',
    eingabe: { ws: a.ws, sheet: a.sheet },
    istOffen: ziel.istOffen,
    sperrt: false,
    schluessel: `erzaehlung-${gruppe()}`,
    fehlerTitel: 'Die Geschichtserzählung konnte nicht erstellt werden',
    arbeit: async ({ ws, sheet }, k) => {
      const e = await erzaehlungErzeugen(ws, a.profile, k.ai, a.setup, (t) => k.melde(t))
      const bausteine = e.bloecke.map((b) => ({ ...b, stars: sheet.stars ?? undefined }))
      return {
        bausteine,
        meldung: e.probleme.length
          ? `Die Erzählung steht auf dem Blatt – bitte den Prüfbericht ansehen.`
          : 'Die Erzählung steht auf dem Blatt (Strg+Z nimmt sie zurück).'
      }
    },
    abschluss: (e) => e.meldung,
    ablegen: async (e) => {
      await ziel.bearbeiten((l) => neben(l, e.bausteine, a.stelle))
      rueckgaengigHinweis(ziel, e.bausteine, a.stelle, 'Geschichtserzählung')
    }
  })
}
