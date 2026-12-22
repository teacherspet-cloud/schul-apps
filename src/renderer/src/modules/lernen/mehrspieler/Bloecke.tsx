/**
 * Bausteine der Spielsicht (08.10.2026): Der Server beschreibt jede Sicht mit wenigen Bausteinen (shared/mehrspieler/
 * kern.ts `Block`), diese Datei zeichnet sie – für alle Mehrspieler-Spiele gleich. Groß und antippbar (iPad), Schreiben
 * nur, wo die Schwierigkeit es verlangt.
 */
import { bossBild } from '../klassenspiel/bossBilder'
import { mehrSzenenCss, SeilSzene, TurmSzene, trefferBild } from './MehrSzenen'
import { ActionIcon, Alert, Badge, Button, Card, Group, Image, Progress, SimpleGrid, Stack, Text, TextInput, UnstyledButton } from '@mantine/core'
import { IconArrowsShuffle, IconCheck, IconClock, IconRotateClockwise2, IconVolume, IconBackspace } from '@tabler/icons-react'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { spielText, type TextSchluessel } from '@shared/spielSprache'
import type { Block, Kachel } from '@shared/mehrspieler/kern'
import { kannSprechen, sprich } from '../VokabelTrainer'
import { BildNachweis } from '../../../shared/components/BildNachweis'

type Senden = (aktion: string, wert?: unknown) => void

/** Beschriftungen der Bausteine in der Zielsprache des Kurses (09.10.2026); ohne Angabe Deutsch */
const Sprache = createContext<{ sprache: string; jahrgang: number | null }>({ sprache: 'de', jahrgang: null })
function useT(): (k: TextSchluessel, ...w: (string | number)[]) => string {
  const { sprache, jahrgang } = useContext(Sprache)
  return (k, ...w) => spielText(sprache, jahrgang, k, ...w)
}

const TON_FARBE: Record<string, string> = { gut: 'teal', schlecht: 'red', info: 'blue', warn: 'orange', leise: 'gray' }
const KACHEL_FARBE: Record<string, string> = {
  gut: 'var(--mantine-color-teal-light)',
  schlecht: 'var(--mantine-color-red-light)',
  markiert: 'var(--mantine-color-teal-filled)',
  offen: 'var(--mantine-color-blue-light)',
  treffer: 'var(--mantine-color-red-filled)',
  wasser: 'var(--mantine-color-blue-light)',
  schiff: 'var(--mantine-color-gray-5)'
}

function Uhr({ bis, text }: { bis: number; text?: string }): React.JSX.Element {
  const [jetzt, setJetzt] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setJetzt(Date.now()), 250)
    return () => clearInterval(t)
  }, [])
  const s = Math.max(0, Math.ceil((bis - jetzt) / 1000))
  return (
    <Group gap={6} data-mehr-uhr>
      <IconClock size={16} />
      <Text size="sm" fw={700} c={s <= 10 ? 'red' : undefined}>
        {text ? `${text}: ` : ''}
        {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
      </Text>
    </Group>
  )
}

function Vorlesen({ text, sprache }: { text: string; sprache: string }): React.JSX.Element {
  const t = useT()
  const zuletzt = useRef('')
  useEffect(() => {
    if (zuletzt.current === text) return
    zuletzt.current = text
    if (kannSprechen(sprache)) sprich(text, sprache)
  }, [text, sprache])
  return (
    <Button variant="light" leftSection={<IconVolume size={18} />} onClick={() => sprich(text, sprache)} data-mehr-vorlesen>
      {t('uiNochmalHoeren')}
    </Button>
  )
}

/**
 * Buchstabensalat (Stufenleiter der Klassenspiele, 17.11.2026): Kacheln antippen legt sie in die Antwort, ⌫ nimmt die
 * letzte zurück; sind alle gelegt, geht die Antwort ab.
 */
function Salat({ b, senden }: { b: Extract<Block, { typ: 'frage' }>; senden: Senden }): React.JSX.Element {
  const [gelegt, setGelegt] = useState<number[]>([])
  const kacheln = b.salat ?? []
  useEffect(() => setGelegt([]), [b.frage, kacheln.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  const legen = (i: number): void => {
    if (b.gesperrt || gelegt.includes(i)) return
    const neu = [...gelegt, i]
    setGelegt(neu)
    if (neu.length === kacheln.length) {
      senden(b.aktion, neu.map((k) => kacheln[k]).join(b.salatTrenner ?? ''))
      setGelegt([])
    }
  }
  return (
    <Stack gap="sm" mt="sm" data-mehr-salat>
      <Group gap={4} justify="center" mih={48} style={{ borderBottom: '2px dashed var(--mantine-color-default-border)', paddingBottom: 6 }} data-mehr-salat-antwort>
        {gelegt.map((k, n) => (
          <Badge key={n} size="xl" radius="sm" variant="light" tt="none">
            {kacheln[k]}
          </Badge>
        ))}
        {gelegt.length > 0 && (
          <ActionIcon variant="subtle" size="lg" onClick={() => setGelegt(gelegt.slice(0, -1))} aria-label="⌫" data-mehr-salat-zurueck>
            <IconBackspace size={20} />
          </ActionIcon>
        )}
      </Group>
      <Group gap={6} justify="center">
        {kacheln.map((k, i) => (
          <Button key={i} size="lg" variant="default" radius="md" disabled={b.gesperrt || gelegt.includes(i)} onClick={() => legen(i)} data-mehr-salat-kachel={k} miw={48}>
            {k}
          </Button>
        ))}
      </Group>
    </Stack>
  )
}

function Frage({ b, senden }: { b: Extract<Block, { typ: 'frage' }>; senden: Senden }): React.JSX.Element {
  const t = useT()
  const [text, setText] = useState('')
  useEffect(() => setText(''), [b.frage])
  return (
    <Card withBorder radius="lg" padding="md" data-mehr-frage>
      <Text fw={800} size="xl" ta="center" data-mehr-frage-text>
        {b.frage}
      </Text>
      {b.zusatz && (
        <Text size="sm" c="dimmed" ta="center" mb="sm">
          {b.zusatz}
        </Text>
      )}
      {b.salat ? (
        <Salat b={b} senden={senden} />
      ) : b.tippen ? (
        <Group mt="sm" wrap="nowrap">
          <TextInput
            style={{ flex: 1 }}
            size="lg"
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && text.trim() && (senden(b.aktion, text), setText(''))}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            autoCapitalize="off"
            disabled={b.gesperrt}
            placeholder={t('uiAntwortSchreiben')}
            data-mehr-eingabe
          />
          <Button size="lg" disabled={b.gesperrt || !text.trim()} onClick={() => (senden(b.aktion, text), setText(''))} data-mehr-senden>
            OK
          </Button>
        </Group>
      ) : (
        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm" mt="sm">
          {b.optionen.map((o) => (
            <Button key={o} size="lg" radius="lg" variant="default" disabled={b.gesperrt} onClick={() => senden(b.aktion, o)} styles={{ label: { whiteSpace: 'normal' } }} h="auto" mih={56} data-mehr-option={o}>
              {o}
            </Button>
          ))}
          {!b.optionen.length && (
            <Text size="sm" c="dimmed">
              {t('uiKeineAntwort')}
            </Text>
          )}
        </SimpleGrid>
      )}
    </Card>
  )
}

function Kacheln({ b, senden }: { b: Extract<Block, { typ: 'kacheln' }>; senden: Senden }): React.JSX.Element {
  const t = useT()
  const [wahl, setWahl] = useState<string[]>([])
  // Neue Kacheln (nächste Runde, 29.10.2026): alte Auswahl verwerfen – sonst blieb das Limit mit Kacheln der vorigen
  // Runde belegt, nichts ließ sich mehr wählen, und „Abschicken" schickte Kennungen, die es nicht mehr gibt
  const schluessel = b.kacheln.map((k) => k.id).join()
  useEffect(() => setWahl([]), [schluessel])
  const mehr = Boolean(b.mehrfach && b.senden)
  const klick = (k: Kachel): void => {
    if (mehr) return setWahl((w) => (w.includes(k.id) ? w.filter((x) => x !== k.id) : w.length < b.mehrfach! ? [...w, k.id] : w))
    if (b.aktion && k.status !== 'aus') senden(b.aktion, k.id)
  }
  const tippbar = Boolean(b.aktion || mehr)
  return (
    <Stack gap={6} data-mehr-kacheln={b.aktion ?? b.senden ?? ''}>
      {b.titel && (
        <Text size="sm" fw={700}>
          {b.titel}
        </Text>
      )}
      <SimpleGrid cols={b.spalten ? b.spalten : { base: 2, xs: 3 }} spacing={b.spalten && b.spalten > 4 ? 4 : 'xs'}>
        {b.kacheln.map((k) => {
          const gewaehlt = wahl.includes(k.id)
          const inhalt = (
            <Card
              withBorder
              radius="md"
              padding={b.spalten && b.spalten > 4 ? 4 : 'xs'}
              style={{
                background: gewaehlt ? 'var(--mantine-color-blue-light)' : k.status ? KACHEL_FARBE[k.status] : undefined,
                opacity: k.status === 'aus' ? 0.45 : 1,
                minHeight: b.spalten && b.spalten > 4 ? 36 : 48,
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
                color: k.status === 'markiert' || k.status === 'treffer' ? 'white' : undefined
              }}
            >
              {k.bild && <Image src={k.bild} alt={k.text ? '' : 'Bildkarte'} aria-hidden={k.text ? true : undefined} w={64} h={64} fit="contain" draggable={false} />}
              {!k.bild && trefferBild(k.status) && <img src={trefferBild(k.status)} alt="" aria-hidden style={{ width: '70%', maxWidth: 40, aspectRatio: '1', objectFit: 'contain' }} />}
              {k.text && (
                <Text fw={600} size={b.spalten && b.spalten > 5 ? 'xs' : 'sm'}>
                  {k.text}
                </Text>
              )}
              {k.klein && (
                <Text size="xs" c="dimmed">
                  {k.klein}
                </Text>
              )}
              {gewaehlt && <IconCheck size={14} />}
            </Card>
          )
          // Bildnachweis (23.10.2026, Bildnachweise): kleines ⓘ NEBEN dem Knopf in seiner Ecke – löst die Kachel nicht aus
          const nachweis = k.bild && k.bildNachweis ? <BildNachweis kompakt text={k.bildNachweis} /> : null
          const kachel = tippbar ? (
            <UnstyledButton key={k.id} onClick={() => klick(k)} aria-pressed={gewaehlt} data-mehr-kachel={k.id} data-status={k.status} w={nachweis ? '100%' : undefined}>
              {inhalt}
            </UnstyledButton>
          ) : (
            <div key={k.id} data-mehr-kachel-fest={k.id} data-status={k.status}>
              {inhalt}
            </div>
          )
          return nachweis ? (
            <div key={k.id} style={{ position: 'relative' }}>
              {kachel}
              {nachweis}
            </div>
          ) : (
            kachel
          )
        })}
      </SimpleGrid>
      {mehr && (
        <Button disabled={!wahl.length} onClick={() => (senden(b.senden!, wahl), setWahl([]))} data-mehr-kacheln-senden>
          {t('uiAbschickenN', wahl.length)}
        </Button>
      )}
    </Stack>
  )
}

/** Codewort (Fluchtraum, 09.10.2026): freigeschaltete Buchstaben bzw. gefundene Buchstaben ohne Stelle, Wort eintippen */
function Codewort({ b, senden }: { b: Extract<Block, { typ: 'codewort' }>; senden: Senden }): React.JSX.Element {
  const [wort, setWort] = useState('')
  const schicken = (): void => {
    if (!wort.trim() || b.gesperrt) return
    senden(b.aktion, wort.trim())
    setWort('')
  }
  return (
    <Card withBorder radius="lg" padding="sm" data-mehr-codewort={b.felder.length}>
      <Text size="sm" fw={600} ta="center">
        {b.titel}
      </Text>
      <Group gap={6} justify="center" mt={6} wrap="wrap">
        {b.felder.map((f, i) => (
          <Card key={i} withBorder radius="md" padding={0} w={36} h={44} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }} data-mehr-codefeld={f ?? ''}>
            <Text fw={800} size="xl">
              {f ?? '·'}
            </Text>
          </Card>
        ))}
      </Group>
      {b.buchstaben && b.buchstaben.length > 0 && (
        <Group gap={6} justify="center" mt={8} data-mehr-codebuchstaben>
          {b.buchstaben.map((c, i) => (
            <Badge key={i} size="xl" variant="light" color="grape" tt="none">
              {c}
            </Badge>
          ))}
        </Group>
      )}
      <Group mt="xs" wrap="nowrap">
        <TextInput
          style={{ flex: 1 }}
          size="md"
          value={wort}
          onChange={(e) => setWort(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && schicken()}
          placeholder={b.platzhalter}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={b.gesperrt}
          data-mehr-codewort-eingabe
        />
        <Button size="md" disabled={b.gesperrt || !wort.trim()} onClick={schicken} data-mehr-codewort-senden>
          {b.knopf}
        </Button>
      </Group>
    </Card>
  )
}

function Eingaben({ b, senden }: { b: Extract<Block, { typ: 'eingaben' }>; senden: Senden }): React.JSX.Element {
  const t = useT()
  const [werte, setWerte] = useState<Record<string, string>>({})
  const schluessel = b.felder.map((f) => f.id).join()
  useEffect(() => setWerte({}), [schluessel])
  return (
    <Stack gap="xs" data-mehr-eingaben>
      {b.felder.map((f) => (
        <TextInput
          key={f.id}
          label={f.titel}
          value={werte[f.id] ?? ''}
          onChange={(e) => {
            const v = e.currentTarget.value
            setWerte((w) => ({ ...w, [f.id]: v }))
          }}
          disabled={b.gesperrt}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoCapitalize="off"
          data-mehr-feld={f.id}
        />
      ))}
      <Button disabled={b.gesperrt} onClick={() => senden(b.aktion, werte)} data-mehr-eingaben-senden>
        {t('uiAbschicken')}
      </Button>
    </Stack>
  )
}

/** Farbe je Schiff im Aufstellfeld – unterscheidbar, auch für Farbschwache durch die Nummer im Feld */
const SCHIFF_FARBE = ['var(--mantine-color-indigo-filled)', 'var(--mantine-color-teal-filled)', 'var(--mantine-color-orange-filled)', 'var(--mantine-color-grape-filled)', 'var(--mantine-color-cyan-filled)']

type Platz = { feld: number; quer: boolean }
const felderVon = (p: Platz, laenge: number, g: number): number[] | null => {
  const x = p.feld % g
  const y = Math.floor(p.feld / g)
  if (p.quer ? x + laenge > g : y + laenge > g) return null
  return Array.from({ length: laenge }, (_, i) => (p.quer ? p.feld + i : p.feld + i * g))
}
/** Wie auf dem Server (shared/mehrspieler/spiele/staffel.ts `einpassen`): am Rand angetippt, liegt das Schiff trotzdem ganz im Feld */
const einpassen = (feld: number, quer: boolean, laenge: number, g: number): Platz => {
  let x = feld % g
  let y = Math.floor(feld / g)
  if (quer) x = Math.min(x, g - laenge)
  else y = Math.min(y, g - laenge)
  return { feld: y * g + x, quer }
}

/**
 * Flotte aufstellen (Schiffe versenken, 12.11.2026, abgestimmt): Schiff im Hafen antippen, dann ein Feld – das Schiff liegt
 * dort (am Rand rückt es ins Feld). Ein gelegtes Schiff antippen = auswählen, noch einmal antippen = drehen; dazu der große
 * Knopf „Drehen", „In den Hafen", „Zufällig verteilen" und „Fertig!". Am PC zeigt eine Vorschau, wo das Schiff landet.
 * Der Server prüft jede Lage noch einmal (Überlappen, Rand).
 */
function Flotte({ b, senden }: { b: Extract<Block, { typ: 'flotte' }>; senden: Senden }): React.JSX.Element {
  const t = useT()
  const g = b.groesse
  const [wahl, setWahl] = useState<number | null>(() => {
    const i = b.schiffe.findIndex((s) => !s.platz)
    return i >= 0 ? i : null
  })
  const [querNeu, setQuerNeu] = useState(true)
  const [ueber, setUeber] = useState<number | null>(null)
  const [hinweis, setHinweis] = useState('')
  const besitzer = new Map<number, number>()
  b.schiffe.forEach((s, i) => s.platz && felderVon(s.platz, s.laenge, g)?.forEach((f) => besitzer.set(f, i)))
  const frei = (s: number, p: Platz): boolean => {
    const f = felderVon(p, b.schiffe[s].laenge, g)
    return Boolean(f && f.every((x) => !besitzer.has(x) || besitzer.get(x) === s))
  }
  const quer = (s: number): boolean => b.schiffe[s].platz?.quer ?? querNeu
  // Vorschau beim Darüberfahren (PC): wo würde das gewählte Schiff liegen?
  const vorschau = wahl !== null && ueber !== null && !besitzer.has(ueber) ? einpassen(ueber, quer(wahl), b.schiffe[wahl].laenge, g) : null
  const vorschauFelder = new Set(vorschau && wahl !== null ? (felderVon(vorschau, b.schiffe[wahl].laenge, g) ?? []) : [])
  const vorschauOk = vorschau !== null && wahl !== null && frei(wahl, vorschau)
  const alleGelegt = b.schiffe.every((s) => s.platz)
  const gesperrt = b.bereit

  const drehen = (s: number): void => {
    setHinweis('')
    if (!b.schiffe[s].platz) return setQuerNeu((q) => !q)
    const p = einpassen(b.schiffe[s].platz!.feld, !b.schiffe[s].platz!.quer, b.schiffe[s].laenge, g)
    if (!frei(s, p)) return setHinweis(t('schiffPasstNicht'))
    senden('drehen', s)
  }
  const tippe = (feld: number): void => {
    if (gesperrt) return
    setHinweis('')
    const s0 = besitzer.get(feld)
    if (s0 !== undefined) return s0 === wahl ? drehen(s0) : setWahl(s0)
    if (wahl === null) return setHinweis(t('flotteHilfe'))
    const p = einpassen(feld, quer(wahl), b.schiffe[wahl].laenge, g)
    if (!frei(wahl, p)) return setHinweis(t('schiffPasstNicht'))
    const warNeu = !b.schiffe[wahl].platz
    senden('legen', { s: wahl, feld, quer: p.quer })
    // Neu gelegt: gleich das nächste Schiff aus dem Hafen wählen
    if (warNeu) {
      const n = b.schiffe.findIndex((s, i) => i !== wahl && !s.platz)
      setWahl(n >= 0 ? n : null)
    }
  }

  return (
    <Stack gap="sm" data-mehr-flotte data-bereit={b.bereit || undefined}>
      {!gesperrt && (
        <Text size="sm" c="dimmed">
          {t('flotteHilfe')}
        </Text>
      )}
      <div>
        <Text size="sm" fw={700} mb={4}>
          {t('hafen')}
        </Text>
        <Group gap="xs">
          {b.schiffe.map((s, i) => (
            <UnstyledButton
              key={i}
              disabled={gesperrt}
              onClick={() => (setHinweis(''), setWahl(i))}
              aria-pressed={wahl === i}
              data-mehr-schiff={i}
              data-gelegt={s.platz ? true : undefined}
              style={{
                padding: '6px 10px',
                borderRadius: 10,
                border: `2px solid ${wahl === i ? SCHIFF_FARBE[i % SCHIFF_FARBE.length] : 'var(--mantine-color-gray-3)'}`,
                opacity: s.platz && wahl !== i ? 0.55 : 1
              }}
            >
              <Text size="xs" fw={700}>
                {s.platz ? '✓ ' : ''}
                {s.name}
              </Text>
              <div style={{ display: 'flex', flexDirection: wahl === i && !quer(i) ? 'column' : 'row', gap: 2, marginTop: 4 }}>
                {Array.from({ length: s.laenge }, (_, k) => (
                  <div key={k} style={{ width: 14, height: 14, borderRadius: 3, background: SCHIFF_FARBE[i % SCHIFF_FARBE.length] }} />
                ))}
              </div>
            </UnstyledButton>
          ))}
        </Group>
      </div>
      <div
        style={{ display: 'grid', gridTemplateColumns: `repeat(${g}, 1fr)`, gap: 3, maxWidth: 420, width: '100%', touchAction: 'manipulation' }}
        onMouseLeave={() => setUeber(null)}
        data-mehr-flotte-feld
      >
        {Array.from({ length: g * g }, (_, f) => {
          const s = besitzer.get(f)
          const inVorschau = vorschauFelder.has(f)
          return (
            <UnstyledButton
              key={f}
              disabled={gesperrt}
              onClick={() => tippe(f)}
              onMouseEnter={() => setUeber(f)}
              data-mehr-flotte-zelle={f}
              data-schiff={s}
              aria-label={s !== undefined ? b.schiffe[s].name : String(f + 1)}
              style={{
                aspectRatio: '1',
                borderRadius: 6,
                display: 'grid',
                placeItems: 'center',
                color: 'white',
                fontWeight: 800,
                fontSize: 12,
                background:
                  s !== undefined
                    ? SCHIFF_FARBE[s % SCHIFF_FARBE.length]
                    : inVorschau
                      ? vorschauOk
                        ? 'var(--mantine-color-teal-light)'
                        : 'var(--mantine-color-red-light)'
                      : 'var(--mantine-color-blue-light)',
                outline: s !== undefined && s === wahl ? '3px solid var(--mantine-color-yellow-filled)' : undefined,
                outlineOffset: -3
              }}
            >
              {s !== undefined ? s + 1 : ''}
            </UnstyledButton>
          )
        })}
      </div>
      {hinweis && (
        <Text size="sm" c="orange" fw={600} data-mehr-flotte-hinweis>
          {hinweis}
        </Text>
      )}
      {gesperrt ? (
        <>
          <Alert color="teal" radius="md" py={6}>
            <Text size="sm" fw={600}>
              {t('wirSindBereit')}
            </Text>
          </Alert>
          <Button variant="default" onClick={() => senden('aendern')} data-mehr-knopf="aendern">
            {t('flotteAendern')}
          </Button>
        </>
      ) : (
        <>
          <Group grow>
            <Button size="lg" variant="light" leftSection={<IconRotateClockwise2 size={20} />} disabled={wahl === null} onClick={() => wahl !== null && drehen(wahl)} data-mehr-knopf="drehen">
              {t('drehen')}
            </Button>
            {wahl !== null && b.schiffe[wahl].platz && (
              <Button size="lg" variant="default" onClick={() => (senden('hafen', wahl), setHinweis(''))} data-mehr-knopf="hafen">
                {t('zurueckInHafen')}
              </Button>
            )}
          </Group>
          <Group grow>
            <Button variant="default" leftSection={<IconArrowsShuffle size={18} />} onClick={() => (senden('zufall'), setWahl(null), setHinweis(''))} data-mehr-knopf="zufall">
              {t('zufaellig')}
            </Button>
            <Button color="teal" disabled={!alleGelegt} onClick={() => senden('fertig')} data-mehr-knopf="fertig">
              {t('flotteFertig')}
            </Button>
          </Group>
          {!alleGelegt && (
            <Text size="xs" c="dimmed" ta="center">
              {t('erstAlleSchiffe')}
            </Text>
          )}
        </>
      )}
    </Stack>
  )
}

/**
 * Nichts markieren im Spiel (29.10.2026, Befund der Lehrkraft: Lernende tippen nebenbei herum, Texte werden markiert,
 * danach reagiert der Bildschirm nicht mehr): Am iPad schluckt eine Markierung samt Menü den nächsten Tipp, am PC startet
 * ein Ziehen über Text eine Markierung statt eines Klicks, Bilder lassen sich wegziehen. Eingabefelder bleiben normal.
 */
export const SPIEL_OHNE_MARKIEREN = `
[data-mehr-seite], [data-spiel], [data-verbspiel] { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
:is([data-mehr-seite], [data-spiel], [data-verbspiel]) img { -webkit-user-drag: none; }
:is([data-mehr-seite], [data-spiel], [data-verbspiel]) :is(input, textarea, [contenteditable="true"]) {
  -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; }
`

export function Bloecke({
  bloecke,
  senden,
  sprache = 'de',
  jahrgang = null
}: {
  bloecke: Block[]
  senden: Senden
  sprache?: string
  jahrgang?: number | null
}): React.JSX.Element {
  return (
    <Sprache.Provider value={{ sprache, jahrgang }}>
      <Stack gap="sm" data-mehr-bloecke>
        <style>{mehrSzenenCss()}</style>
        {bloecke.map((b, i) => {
          switch (b.typ) {
            case 'titel':
              return (
                <Text key={i} fw={800} size="lg">
                  {b.text}
                </Text>
              )
            case 'text':
              return b.ton && b.ton !== 'leise' ? (
                <Alert key={i} color={TON_FARBE[b.ton]} radius="md" py={6} data-mehr-text={b.ton}>
                  <Text size={b.gross ? 'lg' : 'sm'} fw={b.gross ? 700 : 500}>
                    {b.text}
                  </Text>
                </Alert>
              ) : (
                <Text key={i} size={b.gross ? 'xl' : 'sm'} fw={b.gross ? 800 : 400} c={b.ton === 'leise' ? 'dimmed' : undefined} ta={b.gross ? 'center' : undefined} data-mehr-text={b.ton ?? ''}>
                  {b.text}
                </Text>
              )
            case 'frage':
              return <Frage key={i} b={b} senden={senden} />
            case 'kacheln':
              return <Kacheln key={i} b={b} senden={senden} />
            case 'reihe':
              return (
                <div key={i} data-mehr-reihe>
                  {b.titel && (
                    <Text size="sm" fw={700} mb={4}>
                      {b.titel}
                    </Text>
                  )}
                  <Group gap={6}>
                    {b.teile.map((t, k) => (
                      <Badge key={k} size="lg" radius="sm" variant="light" tt="none">
                        {t}
                      </Badge>
                    ))}
                    {Array.from({ length: b.leer ?? 0 }, (_, k) => (
                      <Badge key={`l${k}`} size="lg" radius="sm" variant="outline" color="gray">
                        …
                      </Badge>
                    ))}
                  </Group>
                </div>
              )
            case 'seil': {
              const p = ((b.wert + b.ziel) / (2 * b.ziel)) * 100
              return (
                <div key={i} data-mehr-seil={b.wert}>
                  <Group justify="space-between">
                    <Text size="sm" fw={700}>
                      {b.links}
                    </Text>
                    <Text size="sm" fw={700}>
                      {b.rechts}
                    </Text>
                  </Group>
                  {/* Szene mit Figuren (Spiele-Grafik, 22.12.2026), sonst der schlichte Balken */}
                  {bossBild('szene-seil-wiese') ? (
                    <SeilSzene b={b} />
                  ) : (
                    <div style={{ position: 'relative', height: 28, borderRadius: 14, background: 'var(--mantine-color-gray-light)' }}>
                      <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: 'var(--mantine-color-gray-5)' }} />
                      <div style={{ position: 'absolute', left: `calc(${p}% - 14px)`, top: 0, width: 28, height: 28, borderRadius: 14, background: 'var(--mantine-color-orange-filled)', transition: 'left .3s' }} />
                    </div>
                  )}
                </div>
              )
            }
            case 'fortschritt':
              return (
                <div key={i}>
                  <Text size="sm" fw={600}>
                    {b.titel}
                  </Text>
                  <Progress value={(b.wert / Math.max(1, b.max)) * 100} color={TON_FARBE[b.ton ?? 'info']} radius="xl" size="lg" />
                </div>
              )
            case 'punkte':
              return (
                <Group key={i} gap="xs" data-mehr-punkte>
                  {b.eintraege.map((e, k) => (
                    <Badge key={k} size="lg" variant={e.ich ? 'filled' : 'light'} tt="none">
                      {e.name}: {e.wert}
                    </Badge>
                  ))}
                </Group>
              )
            case 'uhr':
              return <Uhr key={i} bis={b.bis} text={b.text} />
            case 'codewort':
              return <Codewort key={i} b={b} senden={senden} />
            case 'vorlesen':
              return <Vorlesen key={i} text={b.text} sprache={b.sprache} />
            case 'knoepfe':
              return (
                <Group key={i} grow data-mehr-knoepfe>
                  {b.knoepfe.map((k, n) => (
                    <Button key={n} size="lg" color={k.farbe} variant={k.farbe ? 'filled' : 'default'} disabled={k.gesperrt} onClick={() => senden(k.aktion, k.wert)} data-mehr-knopf={k.aktion} styles={{ label: { whiteSpace: 'normal' } }} h="auto" mih={52}>
                      {k.text}
                    </Button>
                  ))}
                </Group>
              )
            case 'flotte':
              return <Flotte key={i} b={b} senden={senden} />
            case 'eingaben':
              return <Eingaben key={i} b={b} senden={senden} />
            case 'turm':
              if (bossBild('szene-sp-turm'))
                return (
                  <div key={i} data-mehr-turm={b.hoehe}>
                    <TurmSzene b={b} />
                  </div>
                )
              return (
                <Stack key={i} gap={2} align="center" data-mehr-turm={b.hoehe} style={{ transform: b.wackeln ? `rotate(${b.wackeln % 2 ? 2 : -2}deg)` : undefined }}>
                  {Array.from({ length: b.ziel }, (_, k) => b.ziel - 1 - k).map((k) => (
                    <div key={k} style={{ width: 120, height: 14, borderRadius: 3, background: k < b.hoehe ? 'var(--mantine-color-orange-filled)' : 'var(--mantine-color-gray-light)' }} />
                  ))}
                </Stack>
              )
          }
          return null
        })}
      </Stack>
    </Sprache.Provider>
  )
}
