import { Chip, Group, Paper, SegmentedControl, Select, Stack, Switch, Text, Textarea, TextInput } from '@mantine/core'
import { NurExperte } from '../../../shared/components/NurExperte'
import { ESCAPE_FORMEN, escapeDauer, escapeFormPasst, escapeReihenfolge } from '../didactics/escape'
import { ESCAPE_STUFEN, SCHWIERIGKEIT, stufeVon } from '../didactics/escapeQualitaet'

const gross = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)
import { escapeFachVon, FACH_FORM_INFO, FACH_FORMEN, FACH_STUFEN } from '../didactics/escapeFach'
import type { EscapeForm, EscapeSetup, EscapeStufe, WorksheetMeta } from '../model/types'

/**
 * Einstellungen eines Escape Rooms (17.12.2026, abgestimmt): Rätselformen (Mehrfachauswahl; die App ordnet so, dass das
 * letzte Rätsel eine Zahl ergibt – der Abschlusscode), Wunsch zur Geschichte, Gruppengröße. Codes und Kette setzt die App.
 */
/** Zwei Reihen (Etappe 2, 17.12.2026): Rätsel zum Rechnen und Schreiben, Rätsel mit Karten und Bildern (zum Ausschneiden) */
const GRUPPEN: { titel: string; formen: EscapeForm[] }[] = [
  { titel: 'Rechnen & Schreiben', formen: ['tabelle', 'fehler', 'sortieren', 'luecken', 'labyrinth', 'kreuzzahl'] },
  { titel: 'Legen & Zeichnen', formen: ['domino', 'trio', 'ausmal', 'punkte', 'verteilt', 'lochschablone'] }
]

export default function EscapeKarte({
  setup,
  onChange,
  thema
}: {
  setup: EscapeSetup
  onChange: (s: EscapeSetup) => void
  /** Thema und Lernziele: Formen, die nicht passen, sind gesperrt (18.12.2026) */
  thema?: Pick<WorksheetMeta, 'topic' | 'learningGoals'> & { subjectId?: string }
}): React.JSX.Element {
  const set = (p: Partial<EscapeSetup>): void => onChange({ ...setup, ...p })
  // Englisch/Geschichte (18.12.2026): eigene Formen, Stufen und Beschriftungen
  const fach = escapeFachVon(thema?.subjectId)
  const gruppen = fach ? [{ titel: '', formen: FACH_FORMEN[fach] }] : GRUPPEN
  const stufen = fach
    ? FACH_STUFEN[fach].map((x) => ({ wert: x.wert, name: x.name, beschreibung: x.prompt.replace(/^STUFE \d – [^:]+: /, '') }))
    : ESCAPE_STUFEN
  const reihe = escapeReihenfolge(setup.formen, thema)
  const sichtbar = gruppen.flatMap((g) => g.formen)
  const gesperrt = ESCAPE_FORMEN.filter((f) => sichtbar.includes(f.value))
    .map((f) => ({ form: f, grund: escapeFormPasst(f.value, thema) }))
    .filter((x) => x.grund)
  const label = (f: EscapeForm): string => (fach ? FACH_FORM_INFO[fach][f]?.label : undefined) ?? ESCAPE_FORMEN.find((x) => x.value === f)?.label ?? f
  const beschreibung = (f: EscapeForm): string =>
    (fach ? FACH_FORM_INFO[fach][f]?.beschreibung : undefined) ?? ESCAPE_FORMEN.find((x) => x.value === f)?.beschreibung ?? ''
  const nurWort = setup.formen.length > 0 && setup.formen.every((f) => ESCAPE_FORMEN.find((x) => x.value === f)?.code === 'wort')
  return (
    <Paper withBorder p="md" radius="md" data-escape-karte>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Eine Rätselkette: Jedes Rätsel ergibt einen Code, das nächste Blatt trägt diesen Code als Überschrift und wird erst gegen den richtigen Code
          ausgegeben. Die App {fach ? 'bildet und prüft' : 'rechnet'} alle Codes {fach ? '' : 'nach '}und legt die Hinweise für die Lehrkraft, die Codeübersicht
          und gestufte Hilfekarten an. Dauer und Zahl der Aufgaben ergeben sich aus den Rätseln.
        </Text>
        <div>
          <Text size="sm" fw={600} mb={4}>
            Arbeitsform
          </Text>
          <SegmentedControl
            data={[
              { value: 'gruppe', label: 'Gruppen' },
              { value: 'einzel', label: 'Einzelarbeit' }
            ]}
            value={setup.einzel ? 'einzel' : 'gruppe'}
            onChange={(v) => set({ einzel: v === 'einzel' ? true : undefined })}
            data-escape-arbeitsform
          />
          <Text size="xs" c="dimmed" mt={4}>
            {setup.einzel
              ? 'Die Texte wenden sich an eine einzelne Person; beim verteilten Wissen liegen alle Infokarten vor.'
              : 'Die Gruppe löst die Rätsel gemeinsam; beim verteilten Wissen hat jede Person eine eigene Infokarte.'}
          </Text>
        </div>
        <div>
          <Text size="sm" fw={600}>
            Rätselformen (mehrere möglich)
          </Text>
          <Text size="xs" c="dimmed" mb={6}>
            Je Form ein Rätsel. Das letzte Rätsel ergibt immer eine Zahl – den Abschlusscode für das Zahlenschloss.
          </Text>
          <Chip.Group multiple value={setup.formen} onChange={(v) => set({ formen: ESCAPE_FORMEN.map((f) => f.value).filter((f) => v.includes(f)) })}>
            {gruppen.map((g) => (
              <div key={g.titel} style={{ marginBottom: 6 }}>
                {g.titel && (
                  <Text size="xs" c="dimmed" mb={3}>
                    {g.titel}
                  </Text>
                )}
                <Group gap={6}>
                  {ESCAPE_FORMEN.filter((f) => g.formen.includes(f.value)).map((f) => (
                    <Chip
                      key={f.value}
                      value={f.value}
                      size="xs"
                      title={escapeFormPasst(f.value, thema) ?? beschreibung(f.value)}
                      disabled={Boolean(escapeFormPasst(f.value, thema))}
                      data-escape-form={f.value}
                    >
                      {label(f.value)}
                      {f.code === 'wort' ? ' (Wort)' : ''}
                    </Chip>
                  ))}
                </Group>
              </div>
            ))}
          </Chip.Group>
          {gesperrt.length > 0 && (
            <Text size="xs" c="dimmed" mt={4} data-escape-gesperrt>
              {gesperrt.map((x) => x.grund).join(' ')}
            </Text>
          )}
          <Text size="xs" c={nurWort ? 'orange' : 'dimmed'} mt={6} data-escape-reihe>
            {nurWort ? 'Ein Rätsel mit Zahlencode kommt dazu (Abschlusscode). ' : ''}
            Reihenfolge: {reihe.map((f, i) => `${i + 1}. ${label(f)}`).join(' → ')} · Dauer: {escapeDauer(reihe, setup.stufe)}
          </Text>
          {reihe.length > 5 && (
            <Text size="xs" c="orange" data-escape-lang>
              Mehr als fünf Rätsel: eher für eine Doppelstunde oder zwei Stunden planen.
            </Text>
          )}
        </div>
        <div>
          <Text size="sm" fw={600} mb={4}>
            Schwierigkeit
          </Text>
          {/* Umbrechende Knöpfe statt fester Leiste (21.12.2026): im schmalen Browserfenster war ab Stufe 3 nichts mehr zu sehen */}
          <Chip.Group value={String(stufeVon(setup.stufe))} onChange={(v) => set({ stufe: Number(v) as EscapeStufe })}>
            <Group gap={6} wrap="wrap" data-escape-stufe>
              {stufen.map((x) => (
                <Chip key={x.wert} value={String(x.wert)} size="sm" title={`Schwerpunkt ${x.name}: ${x.beschreibung}`}>
                  {gross(SCHWIERIGKEIT[x.wert])}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
          <Text size="xs" c="dimmed" mt={4}>
            {(() => {
              const st = stufen.find((x) => x.wert === stufeVon(setup.stufe))
              return st ? `Schwerpunkt ${st.name}: ${st.beschreibung}` : ''
            })()}{' '}
            Die Klassenstufe bestimmt den Stoff, die Schwierigkeit die Denkleistung.
          </Text>
        </div>
        <Group grow align="start">
          <div>
            <Text size="sm" fw={600} mb={4}>
              Ausgabe auf Papier
            </Text>
            <SegmentedControl
              data={[
                { value: 'umschlag', label: 'Umschläge' },
                { value: 'suche', label: 'Suchmodus' }
              ]}
              value={setup.ausgabe ?? 'umschlag'}
              onChange={(v) => set({ ausgabe: v === 'suche' ? 'suche' : undefined })}
              data-escape-ausgabe
            />
            <Text size="xs" c="dimmed" mt={4}>
              {setup.ausgabe === 'suche'
                ? 'Alle Rätselseiten liegen gemischt aus, ohne Nummern; jede trägt den Code, der sie öffnet.'
                : 'Jedes Rätsel in einem eigenen Umschlag, beschriftet mit dem Code, der ihn öffnet.'}
            </Text>
          </div>
          <Stack gap={6} pt={4}>
            {setup.ausgabe === 'suche' && (
              <Switch
                label="Ablenkerseiten"
                description="Zu jedem Code eine Seite mit einem typischen Fehlcode (Sackgasse mit Hinweis) – so lassen sich die Codes nicht von den Seitenköpfen ablesen."
                checked={setup.ablenker !== false}
                onChange={(e) => set({ ablenker: e.currentTarget.checked ? undefined : false })}
                data-escape-ablenker
              />
            )}
            <Switch
              label="Bild zur Geschichte"
              description="Die Bild-KI zeichnet eine Szene, die der Einstiegstext umfließt."
              checked={setup.bild !== false}
              onChange={(e) => set({ bild: e.currentTarget.checked ? undefined : false })}
              data-escape-bild
            />
            {!fach && (
              <NurExperte geaendert={setup.logarithmus ? 'Logarithmen bekannt' : false}>
                <Switch
                  label="Logarithmen sind bekannt"
                  description="Sonst müssen Zeitpunkte durch Probieren oder eine Tabelle lösbar sein."
                  checked={Boolean(setup.logarithmus)}
                  onChange={(e) => set({ logarithmus: e.currentTarget.checked || undefined })}
                  data-escape-log
                />
              </NurExperte>
            )}
          </Stack>
        </Group>
        <Group grow align="start">
          <TextInput
            label="Geschichte (optional)"
            description="Leer lassen: Die KI wählt eine Rahmenhandlung passend zum Thema."
            placeholder={
              fach === 'geschichte'
                ? 'z. B. nach Schließung im Stadtmuseum eingeschlossen'
                : fach === 'englisch'
                ? 'z. B. locked in a London museum after closing time'
                : fach === 'chemie'
                ? 'z. B. im Schullabor eingeschlossen, die Tür öffnet nur der Laborcode'
                : 'z. B. eingeschlossen im Labor, ein Virus breitet sich aus'
            }
            value={setup.geschichte}
            onChange={(e) => set({ geschichte: e.currentTarget.value })}
            data-escape-geschichte
          />
          {!setup.einzel && (
            <Select
              label="Gruppengröße"
              data={['2–3', '2–4', '3–4', '3–5']}
              value={setup.gruppe}
              onChange={(v) => v && set({ gruppe: v })}
              allowDeselect={false}
            />
          )}
        </Group>
        {fach === 'geschichte' && (
          <Textarea
            label="Eigene Quellen (optional)"
            description="Quellentexte mit Herkunft (Verfasser, Jahr, Fundstelle). Die KI baut die Rätsel daraus und verändert den Wortlaut nicht; ohne eigene Quellen schreibt sie nachempfundene, gekennzeichnete Quellen."
            autosize
            minRows={2}
            maxRows={8}
            value={setup.quellen ?? ''}
            onChange={(e) => set({ quellen: e.currentTarget.value || undefined })}
            data-escape-quellen
          />
        )}
      </Stack>
    </Paper>
  )
}
