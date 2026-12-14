import { Alert, Badge, Button, Checkbox, Group, Loader, Modal, ScrollArea, Stack, Text, Textarea } from '@mantine/core'
import { IconAlertTriangle, IconArrowBackUp, IconClipboard, IconSparkles } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { notifyError } from '../../../shared/util'
import type { LearnerProfile } from '../didactics/profile'
import { zwischenablageZuBausteinen, type Zwischenablage } from '../generation/einfuegen'
import { eingefuegtOptimieren, type OptimierZiel } from '../generation/generate'
import { BLOCK_LABELS } from '../model/factory'
import type { ImageBlock, Sheet, Worksheet, WsBlock } from '../model/types'
import { BlattVorschau } from '../render/BlattVorschau'
import { VorlageSpeichernKnopf } from './BausteinVorlagen'
import type { VorlagenProgramm } from '@shared/bausteinVorlagen'
import type { EinfuegeStelleWahl } from './EigenerBausteinDialog'

/**
 * Einfüge-Baustein (Wunsch der Lehrkraft, 14.12.2026): leerer Baustein, in den Material aus Word, Webseiten, PDF oder
 * Excel kopiert wird. Die App wandelt es ohne KI in Bausteine um (Text mit Auszeichnung, Listen, Tabellen mit verbundenen
 * Zellen, Bilder – Webbilder werden geladen). „Mit KI optimieren" erkennt Aufgaben, räumt das Layout auf, passt an die
 * Lerngruppe an oder folgt einer freien Anweisung. Erst „Einfügen" ändert das Blatt.
 */
const ZIELE: { wert: OptimierZiel; label: string; text: string }[] = [
  { wert: 'aufgaben', label: 'Aufgaben erkennen', text: 'Arbeitsaufträge werden Aufgaben mit Antwortbereich und Lösung' },
  { wert: 'layout', label: 'Layout aufräumen', text: 'Umbrüche, Trennstriche, Kopf-/Fußzeilen; Überschriften und Merkkästen' },
  { wert: 'lerngruppe', label: 'An Lerngruppe anpassen', text: 'Sprache, Anrede und Schwierigkeit passend zu Jahrgang und Niveau' }
]
const SCHNELL = ['Lückentext daraus machen', 'Merkkasten mit den Kernaussagen', 'kürzer', 'Fragen zum Text ergänzen', 'Wichtige Begriffe fett']

/** Inhalt eines paste-Ereignisses lesen (HTML, Text, Bilddateien) */
export async function ausPasteEreignis(daten: DataTransfer): Promise<Zwischenablage> {
  const dateien = [...daten.items].filter((it) => it.kind === 'file' && it.type.startsWith('image/')).map((it) => it.getAsFile())
  const bilder = await Promise.all(
    dateien
      .filter((f): f is File => Boolean(f))
      .map(
        (f) =>
          new Promise<string>((ok) => {
            const r = new FileReader()
            r.onload = () => ok(String(r.result ?? ''))
            r.onerror = () => ok('')
            r.readAsDataURL(f)
          })
      )
  )
  return { html: daten.getData('text/html'), text: daten.getData('text/plain'), bilder: bilder.filter(Boolean) }
}

/** Zwischenablage über die Schnittstelle des Browsers (Knopf statt Strg+V; auf dem iPad mit Rückfrage des Systems) */
async function ausNavigator(): Promise<Zwischenablage> {
  const z: Zwischenablage = { html: '', text: '', bilder: [] }
  const teile = await navigator.clipboard.read()
  for (const t of teile)
    for (const typ of t.types) {
      const blob = await t.getType(typ)
      if (typ === 'text/html') z.html = await blob.text()
      else if (typ === 'text/plain') z.text = await blob.text()
      else if (typ.startsWith('image/'))
        z.bilder.push(
          await new Promise<string>((ok) => {
            const r = new FileReader()
            r.onload = () => ok(String(r.result ?? ''))
            r.readAsDataURL(blob)
          })
        )
    }
  return z
}

/** Offene Bilder laden: Webadressen über die App (https), sonst Bildplatz zum Wählen */
async function bilderLaden(bausteine: WsBlock[], offen: { blockId: string; src: string }[]): Promise<{ bausteine: WsBlock[]; web: number; fehlt: number }> {
  let web = 0
  let fehlt = 0
  const geladen = new Map<string, { dataUrl: string; credit: string }>()
  await Promise.all(
    offen.map(async (o) => {
      const url = o.src.startsWith('//') ? `https:${o.src}` : o.src.replace(/^http:\/\//i, 'https://')
      if (!/^https:\/\//i.test(url)) {
        fehlt++
        return
      }
      try {
        const dataUrl = await window.api.images.fetch(url)
        geladen.set(o.blockId, { dataUrl, credit: `Bild: ${new URL(url).hostname}` })
        web++
      } catch {
        fehlt++
      }
    })
  )
  return {
    bausteine: bausteine.map((b) => {
      const g = geladen.get(b.id)
      return g && b.type === 'image' ? ({ ...b, image: { dataUrl: g.dataUrl, source: 'own', credit: g.credit } } as ImageBlock) : b
    }),
    web,
    fehlt
  }
}

export function EinfuegeBausteinDialog({
  opened,
  ws,
  sheet,
  stelle,
  profile,
  vorgabe,
  programm = 'arbeitsblatt',
  onClose,
  onEinfuegen
}: {
  opened: boolean
  /** Etappe 4: Prüfungsregeln beim Optimieren in Klassenarbeit, Lernzielkontrolle, Grammatiktest */
  programm?: VorlagenProgramm
  ws: Worksheet
  sheet: Sheet
  stelle: EinfuegeStelleWahl | null
  profile: LearnerProfile
  /** schon eingefügter Inhalt (Strg+V direkt auf dem Blatt) */
  vorgabe?: Zwischenablage | null
  onClose: () => void
  onEinfuegen: (bloecke: WsBlock[], stelle: EinfuegeStelleWahl) => void
}): React.JSX.Element {
  const [original, setOriginal] = useState<WsBlock[] | null>(null)
  const [bausteine, setBausteine] = useState<WsBlock[] | null>(null)
  const [bildInfo, setBildInfo] = useState<{ web: number; fehlt: number }>({ web: 0, fehlt: 0 })
  const [ziele, setZiele] = useState<OptimierZiel[]>([])
  const [anweisung, setAnweisung] = useState('')
  const [hinweis, setHinweis] = useState('')
  const [laeuft, setLaeuft] = useState<'' | 'lesen' | 'ki'>('')
  const flaeche = useRef<HTMLDivElement>(null)

  const verarbeiten = async (z: Zwischenablage): Promise<void> => {
    setLaeuft('lesen')
    try {
      const e = zwischenablageZuBausteinen(z)
      if (!e.bausteine.length) {
        notifyError(new Error('In der Zwischenablage war nichts Verwendbares.'), 'Nichts eingefügt')
        return
      }
      const g = await bilderLaden(e.bausteine, e.offeneBilder)
      setOriginal(g.bausteine)
      setBausteine(g.bausteine)
      setBildInfo({ web: g.web, fehlt: g.fehlt })
      setHinweis('')
    } finally {
      setLaeuft('')
    }
  }

  useEffect(() => {
    if (!opened) return
    setOriginal(null)
    setBausteine(null)
    setZiele([])
    setAnweisung('')
    setHinweis('')
    setBildInfo({ web: 0, fehlt: 0 })
    if (vorgabe) void verarbeiten(vorgabe)
    else setTimeout(() => flaeche.current?.focus(), 150)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, vorgabe])

  const optimieren = async (extra?: string): Promise<void> => {
    if (!bausteine || !stelle) return
    setLaeuft('ki')
    try {
      const e = await eingefuegtOptimieren(
        ws,
        sheet,
        { bausteine, ziele, anweisung: extra ?? anweisung, ...stelle, programm },
        profile,
        window.api.ai.structured
      )
      setBausteine(e.bausteine)
      setHinweis(e.hinweis)
      setAnweisung('')
    } catch (err) {
      notifyError(err, 'Optimieren nicht möglich')
    } finally {
      setLaeuft('')
    }
  }

  const vorschauBlatt = useMemo(() => (bausteine?.length ? { ...ws, sheets: [{ ...sheet, blocks: bausteine }] } : null), [bausteine, ws, sheet])
  const warnungen = (bausteine ?? []).flatMap((b) => (b.warnings ?? []).filter((w) => w.startsWith('[Prüfung]')).map((w) => w.replace('[Prüfung] ', '')))
  const zaehlung = Object.entries(
    (bausteine ?? []).reduce<Record<string, number>>((a, b) => ({ ...a, [BLOCK_LABELS[b.type]]: (a[BLOCK_LABELS[b.type]] ?? 0) + 1 }), {})
  )

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="xl"
      title={
        <Group gap="xs">
          <IconClipboard size={18} />
          <Text fw={600}>Baustein zum Einfügen</Text>
          {stelle && (
            <Badge size="xs" variant="light">
              {stelle.versatz ? 'darunter' : 'darüber'}
            </Badge>
          )}
        </Group>
      }
      data-einfuege-baustein
    >
      {!bausteine ? (
        <Stack gap="sm">
          <div
            ref={flaeche}
            className="ws-einfuege-flaeche"
            contentEditable
            suppressContentEditableWarning
            tabIndex={0}
            data-einfuege-flaeche
            onPaste={(e) => {
              e.preventDefault()
              void ausPasteEreignis(e.clipboardData).then(verarbeiten)
            }}
            onDrop={(e) => {
              e.preventDefault()
              void ausPasteEreignis(e.dataTransfer).then(verarbeiten)
            }}
            onKeyDown={(e) => {
              // Nur Einfügen erlaubt – Tippen landet sonst als Text in der Fläche
              if (!(e.ctrlKey || e.metaKey)) e.preventDefault()
            }}
            style={{
              minHeight: 180,
              border: '2px dashed var(--mantine-color-gray-5)',
              borderRadius: 12,
              display: 'grid',
              placeItems: 'center',
              textAlign: 'center',
              padding: 16,
              caretColor: 'transparent',
              outline: 'none'
            }}
          >
            {laeuft ? (
              <Loader size="sm" />
            ) : (
              <div contentEditable={false}>
                <Text fw={600}>Hier mit Strg+V einfügen</Text>
                <Text size="sm" c="dimmed">
                  Aus Word, einer Webseite, einem PDF oder Excel – Text, Tabellen und Bilder. Auf dem iPad: lange tippen → Einfügen.
                </Text>
              </div>
            )}
          </div>
          <Group justify="space-between">
            <Button
              variant="light"
              leftSection={<IconClipboard size={16} />}
              onClick={() => void ausNavigator().then(verarbeiten, (e) => notifyError(e, 'Zwischenablage nicht lesbar'))}
              data-einfuege-zwischenablage
            >
              Aus der Zwischenablage holen
            </Button>
            <Button variant="default" onClick={onClose}>
              Abbrechen
            </Button>
          </Group>
        </Stack>
      ) : (
        <Stack gap="sm">
          <Group gap={6} data-einfuege-zaehlung>
            {zaehlung.map(([art, n]) => (
              <Badge key={art} size="sm" variant="light">
                {n} × {art}
              </Badge>
            ))}
          </Group>
          {hinweis && (
            <Alert variant="light" p="xs" icon={<IconSparkles size={16} />} data-einfuege-hinweis>
              {hinweis}
            </Alert>
          )}
          {(bildInfo.web > 0 || bildInfo.fehlt > 0) && (
            <Text size="xs" c="dimmed" data-einfuege-bildinfo>
              {bildInfo.web > 0 && `${bildInfo.web} Bild${bildInfo.web > 1 ? 'er' : ''} aus dem Internet geladen – Nutzungsrechte prüfen. `}
              {bildInfo.fehlt > 0 && `${bildInfo.fehlt} Bild${bildInfo.fehlt > 1 ? 'er' : ''} nicht ladbar – auf dem Blatt über „Bild wählen“ ersetzen.`}
            </Text>
          )}
          {warnungen.length > 0 && (
            <Alert variant="light" color="orange" p="xs" icon={<IconAlertTriangle size={16} />}>
              {warnungen.map((w) => (
                <Text key={w} size="sm">
                  {w}
                </Text>
              ))}
            </Alert>
          )}
          <ScrollArea.Autosize mah="34vh" type="auto" data-einfuege-vorschau>
            {vorschauBlatt && <BlattVorschau ws={vorschauBlatt} markiert={[]} nr={0} />}
          </ScrollArea.Autosize>
          <Stack gap={6} data-einfuege-optimieren>
            <Text size="sm" fw={600}>
              Mit KI optimieren (optional)
            </Text>
            <Group gap="md">
              {ZIELE.map((z) => (
                <Checkbox
                  key={z.wert}
                  size="xs"
                  label={z.label}
                  title={z.text}
                  checked={ziele.includes(z.wert)}
                  onChange={(e) => setZiele((alt) => (e.currentTarget.checked ? [...alt, z.wert] : alt.filter((x) => x !== z.wert)))}
                  data-einfuege-ziel={z.wert}
                />
              ))}
            </Group>
            <Textarea
              size="xs"
              autosize
              minRows={1}
              placeholder="Eigene Anweisung, z. B. Teilaufgaben a) bis c) daraus machen"
              value={anweisung}
              onChange={(e) => setAnweisung(e.currentTarget.value)}
              data-einfuege-anweisung
            />
            <Group gap={6}>
              {SCHNELL.map((s) => (
                <Button
                  key={s}
                  size="compact-xs"
                  variant="light"
                  radius="xl"
                  disabled={Boolean(laeuft)}
                  onClick={() => void optimieren(s)}
                  data-einfuege-schnell
                >
                  {s}
                </Button>
              ))}
            </Group>
          </Stack>
          <Group justify="space-between">
            <Group gap="xs">
              <Button
                variant="subtle"
                leftSection={<IconArrowBackUp size={16} />}
                disabled={Boolean(laeuft)}
                onClick={() => {
                  setBausteine(null)
                  setOriginal(null)
                  setTimeout(() => flaeche.current?.focus(), 150)
                }}
              >
                Anderes einfügen
              </Button>
              {original && bausteine !== original && (
                <Button variant="subtle" disabled={Boolean(laeuft)} onClick={() => (setBausteine(original), setHinweis(''))} data-einfuege-original>
                  Original wiederherstellen
                </Button>
              )}
            </Group>
            <Group gap="xs">
              <VorlageSpeichernKnopf bausteine={bausteine} wunsch="" ws={ws} programm={programm} />
              <Button
                variant="light"
                leftSection={<IconSparkles size={16} />}
                loading={laeuft === 'ki'}
                disabled={!ziele.length && !anweisung.trim()}
                onClick={() => void optimieren()}
                data-einfuege-ki
              >
                Optimieren
              </Button>
              <Button
                disabled={Boolean(laeuft)}
                onClick={() => {
                  if (stelle && bausteine) onEinfuegen(bausteine, stelle)
                  onClose()
                }}
                data-einfuege-uebernehmen
              >
                Einfügen
              </Button>
            </Group>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}
