/**
 * Bearbeiten der weiteren Frageformate für Hörtexte (16.12.2026, shared/hoerFragen.ts): Richtig/Falsch, Zuordnen,
 * Notizen/Lücken ergänzen, Reihenfolge ordnen. Die Arbeitsanweisung steht wie bisher im Feld „Frage“.
 */
import { ActionIcon, Button, Checkbox, Group, Select, Stack, Text, TextInput } from '@mantine/core'
import { IconArrowDown, IconArrowUp, IconPlus, IconX } from '@tabler/icons-react'
import type { Kontrollfrage } from '@shared/lernvideo'
import type { FrageArt, FrageFelder, RfWert } from '@shared/hoerFragen'

type Aendern = (p: Partial<Kontrollfrage>) => void

/** Leere Felder beim Wechsel der Art */
export function felderFuerArt(art: FrageArt, f: Kontrollfrage): Partial<Kontrollfrage> {
  const leer: FrageFelder = {
    aussagen: undefined,
    mitNicht: undefined,
    ziele: undefined,
    eintraege: undefined,
    zuordnung: undefined,
    luecken: undefined,
    schritte: undefined
  }
  switch (art) {
    case 'rf':
      return {
        ...leer,
        art,
        optionen: [],
        richtig: -1,
        aussagen: f.aussagen ?? [
          { text: '', loesung: 'r' },
          { text: '', loesung: 'f' },
          { text: '', loesung: 'r' }
        ],
        mitNicht: false
      }
    case 'zuordnen':
      return { ...leer, art, optionen: [], richtig: -1, ziele: ['', ''], eintraege: ['', '', ''], zuordnung: [0, 1, 0] }
    case 'luecke':
      return {
        ...leer,
        art,
        optionen: [],
        richtig: -1,
        luecken: [
          { vor: '', nach: '', antworten: [''] },
          { vor: '', nach: '', antworten: [''] }
        ]
      }
    case 'reihe':
      return { ...leer, art, optionen: [], richtig: -1, schritte: ['', '', '', ''] }
    case 'offen':
      return { ...leer, art, optionen: [], richtig: -1 }
    default:
      return { ...leer, art: 'mc', optionen: f.optionen.length >= 2 ? f.optionen : ['', '', ''], richtig: Math.max(0, f.richtig) }
  }
}

const RF_WERTE: { value: RfWert; label: string }[] = [
  { value: 'r', label: 'richtig' },
  { value: 'f', label: 'falsch' },
  { value: 'n', label: 'nicht gesagt' }
]

function Hinzu({ text, onClick, aus }: { text: string; onClick: () => void; aus?: boolean }): React.JSX.Element | null {
  if (aus) return null
  return (
    <Button size="compact-xs" variant="subtle" leftSection={<IconPlus size={12} />} w="fit-content" onClick={onClick}>
      {text}
    </Button>
  )
}

function Weg({ onClick, aus }: { onClick: () => void; aus?: boolean }): React.JSX.Element | null {
  if (aus) return null
  return (
    <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Entfernen" onClick={onClick}>
      <IconX size={14} />
    </ActionIcon>
  )
}

export function FrageFelderEditor({ f, aendern }: { f: Kontrollfrage; aendern: Aendern }): React.JSX.Element | null {
  if (f.art === 'rf') {
    const a = f.aussagen ?? []
    const setzeA = (i: number, p: Partial<{ text: string; loesung: RfWert }>): void => aendern({ aussagen: a.map((x, j) => (j === i ? { ...x, ...p } : x)) })
    return (
      <Stack gap={4} data-felder="rf">
        <Checkbox
          size="xs"
          label="Dritte Spalte „nicht gesagt“"
          checked={Boolean(f.mitNicht)}
          onChange={(e) =>
            aendern({
              mitNicht: e.currentTarget.checked,
              ...(e.currentTarget.checked ? {} : { aussagen: a.map((x) => (x.loesung === 'n' ? { ...x, loesung: 'f' as RfWert } : x)) })
            })
          }
        />
        {a.map((x, i) => (
          <Group key={i} gap="xs" wrap="nowrap">
            <TextInput
              size="xs"
              style={{ flex: 1 }}
              value={x.text}
              placeholder={`Aussage ${i + 1}`}
              onChange={(e) => setzeA(i, { text: e.currentTarget.value })}
            />
            <Select
              size="xs"
              w={130}
              value={x.loesung ?? 'r'}
              data={RF_WERTE.filter((w) => f.mitNicht || w.value !== 'n')}
              onChange={(w) => w && setzeA(i, { loesung: w as RfWert })}
              allowDeselect={false}
              aria-label="Lösung"
            />
            <Weg aus={a.length <= 2} onClick={() => aendern({ aussagen: a.filter((_, j) => j !== i) })} />
          </Group>
        ))}
        <Hinzu text="Aussage" aus={a.length >= 10} onClick={() => aendern({ aussagen: [...a, { text: '', loesung: 'r' }] })} />
      </Stack>
    )
  }
  if (f.art === 'zuordnen') {
    const ziele = f.ziele ?? []
    const ein = f.eintraege ?? []
    const zu = f.zuordnung ?? []
    const zielDaten = [...ziele.map((z, i) => ({ value: String(i), label: `${i + 1}) ${z || '…'}` })), { value: '-1', label: 'passt zu keinem' }]
    return (
      <Stack gap={4} data-felder="zuordnen">
        <Text size="xs" fw={600}>
          Zuordnen zu (z. B. Sprecherinnen und Sprecher)
        </Text>
        {ziele.map((z, i) => (
          <Group key={i} gap="xs" wrap="nowrap">
            <Text size="xs" w={18}>
              {i + 1})
            </Text>
            <TextInput
              size="xs"
              style={{ flex: 1 }}
              value={z}
              placeholder={`Ziel ${i + 1}`}
              onChange={(e) => aendern({ ziele: ziele.map((x, j) => (j === i ? e.currentTarget.value : x)) })}
            />
            <Weg
              aus={ziele.length <= 2}
              onClick={() => aendern({ ziele: ziele.filter((_, j) => j !== i), zuordnung: zu.map((x) => (x === i ? -1 : x > i ? x - 1 : x)) })}
            />
          </Group>
        ))}
        <Hinzu text="Ziel" aus={ziele.length >= 8} onClick={() => aendern({ ziele: [...ziele, ''] })} />
        <Text size="xs" fw={600} mt={4}>
          Einträge (Aussagen) mit Lösung
        </Text>
        {ein.map((t, i) => (
          <Group key={i} gap="xs" wrap="nowrap">
            <TextInput
              size="xs"
              style={{ flex: 1 }}
              value={t}
              placeholder={`Eintrag ${i + 1}`}
              onChange={(e) => aendern({ eintraege: ein.map((x, j) => (j === i ? e.currentTarget.value : x)) })}
            />
            <Select
              size="xs"
              w={170}
              value={String(zu[i] ?? -1)}
              data={zielDaten}
              onChange={(w) => w !== null && aendern({ zuordnung: ein.map((_, j) => (j === i ? Number(w) : zu[j] ?? -1)) })}
              allowDeselect={false}
              aria-label="gehört zu"
            />
            <Weg aus={ein.length <= 2} onClick={() => aendern({ eintraege: ein.filter((_, j) => j !== i), zuordnung: zu.filter((_, j) => j !== i) })} />
          </Group>
        ))}
        <Hinzu text="Eintrag" aus={ein.length >= 10} onClick={() => aendern({ eintraege: [...ein, ''], zuordnung: [...zu, 0] })} />
      </Stack>
    )
  }
  if (f.art === 'luecke') {
    const l = f.luecken ?? []
    const setzeL = (i: number, p: Partial<{ vor: string; nach: string; antworten: string[] }>): void =>
      aendern({ luecken: l.map((x, j) => (j === i ? { ...x, ...p } : x)) })
    return (
      <Stack gap={4} data-felder="luecke">
        <Text size="xs" c="dimmed">
          Je Zeile: Text vor der Lücke, erlaubte Antworten (mit Komma getrennt), Text danach. Groß/klein und ein Tippfehler zählen nicht.
        </Text>
        {l.map((x, i) => (
          <Group key={i} gap="xs" wrap="nowrap">
            <TextInput
              size="xs"
              style={{ flex: 1 }}
              value={x.vor}
              placeholder="z. B. Train leaves at"
              onChange={(e) => setzeL(i, { vor: e.currentTarget.value })}
            />
            <TextInput
              size="xs"
              w={170}
              value={x.antworten.join(', ')}
              placeholder="Lösung(en)"
              onChange={(e) => setzeL(i, { antworten: e.currentTarget.value.split(',').map((s) => s.trimStart()) })}
              aria-label="erlaubte Antworten"
            />
            <TextInput size="xs" w={110} value={x.nach} placeholder="danach" onChange={(e) => setzeL(i, { nach: e.currentTarget.value })} />
            <Weg aus={l.length <= 1} onClick={() => aendern({ luecken: l.filter((_, j) => j !== i) })} />
          </Group>
        ))}
        <Hinzu text="Lücke" aus={l.length >= 10} onClick={() => aendern({ luecken: [...l, { vor: '', nach: '', antworten: [''] }] })} />
      </Stack>
    )
  }
  if (f.art === 'reihe') {
    const s = f.schritte ?? []
    const tausch = (i: number, j: number): void => {
      const n = [...s]
      ;[n[i], n[j]] = [n[j], n[i]]
      aendern({ schritte: n })
    }
    return (
      <Stack gap={4} data-felder="reihe">
        <Text size="xs" c="dimmed">
          In der richtigen Reihenfolge eintragen – die Lernenden sehen sie gemischt.
        </Text>
        {s.map((x, i) => (
          <Group key={i} gap="xs" wrap="nowrap">
            <Text size="xs" w={18}>
              {i + 1}.
            </Text>
            <TextInput
              size="xs"
              style={{ flex: 1 }}
              value={x}
              placeholder={`Schritt ${i + 1}`}
              onChange={(e) => aendern({ schritte: s.map((y, j) => (j === i ? e.currentTarget.value : y)) })}
            />
            <ActionIcon size="sm" variant="subtle" color="gray" aria-label="nach oben" disabled={i === 0} onClick={() => tausch(i, i - 1)}>
              <IconArrowUp size={14} />
            </ActionIcon>
            <ActionIcon size="sm" variant="subtle" color="gray" aria-label="nach unten" disabled={i === s.length - 1} onClick={() => tausch(i, i + 1)}>
              <IconArrowDown size={14} />
            </ActionIcon>
            <Weg aus={s.length <= 3} onClick={() => aendern({ schritte: s.filter((_, j) => j !== i) })} />
          </Group>
        ))}
        <Hinzu text="Schritt" aus={s.length >= 8} onClick={() => aendern({ schritte: [...s, ''] })} />
      </Stack>
    )
  }
  return null
}

/** Kurzfassung für den Vorschlag in der Liste */
export function felderKurz(f: Kontrollfrage): string {
  switch (f.art) {
    case 'rf':
      return (f.aussagen ?? []).map((a) => `${a.text} (${a.loesung === 'r' ? 'R' : a.loesung === 'f' ? 'F' : 'n. g.'})`).join(' · ')
    case 'zuordnen':
      return (f.eintraege ?? [])
        .map((e, i) => `${e} → ${(f.zuordnung ?? [])[i] === -1 ? '–' : (f.ziele ?? [])[(f.zuordnung ?? [])[i] ?? 0] ?? '?'}`)
        .join(' · ')
    case 'luecke':
      return (f.luecken ?? []).map((l) => `${l.vor} [${l.antworten[0] ?? ''}] ${l.nach}`.trim()).join(' · ')
    case 'reihe':
      return (f.schritte ?? []).map((x, i) => `${i + 1}. ${x}`).join(' · ')
    default:
      return ''
  }
}
