import { ActionIcon, Menu, TextInput, Tooltip } from '@mantine/core'
import { IconCheck, IconCursorText, IconTrash, IconX } from '@tabler/icons-react'
import { Fragment } from 'react'
import { absatzFolge, MARKER_FARBEN, markenStil, notizText, teilStil } from '../blattLayout'
import type { NummerierterKommentar, Textteil } from '../korrekturrand'
import type { RandKommentar } from '../model/types'
import { Editierbar, useBlatt, Zauberstab } from './blattTeile'
import { kommentarAus, markerKriterien, WERKZEUGE, werkzeugVon } from '../markieren'
import { kriterienNamen, kriteriumVon } from '../belege'
import KommentarBank, { kiHinweisFuer, useBank } from './KommentarBank'
import { bankText, passendeEintraege, randSprache, type BankEintrag } from '../kommentarbank'

export const ART_FARBE: Record<RandKommentar['art'], string> = { fehler: '#c62828', lob: '#2e7d32', hinweis: '#c62828' }
export const ARTEN: { value: RandKommentar['art']; label: string }[] = [
  { value: 'fehler', label: 'Fehler' },
  { value: 'lob', label: 'Lob' },
  { value: 'hinweis', label: 'Hinweis' }
]

/**
 * Eine Randnotiz auf dem Blatt (29.09.2026): Nummer, Häkchen bzw. Korrekturzeichen und Text in
 * Handschrift – der Text direkt bearbeitbar. Ein Klick auf die Nummer öffnet Art, Korrekturzeichen,
 * „Textstelle neu markieren" und Löschen; daneben der Zauberstab. Beginnt der Text schon mit dem
 * Korrekturzeichen („W: …"), steht es nur einmal da (`notizText`).
 */
export function RandNotiz({
  g,
  verschieben,
  ohneNr = false,
  stil,
  verbesserung
}: {
  g: NummerierterKommentar
  verschieben?: (id: string) => void
  /** Handschrift (09.12.2026): wie von Hand ohne Nummer – das Menü öffnet sich über Zeichen bzw. Haken */
  ohneNr?: boolean
  stil?: React.CSSProperties
  /** Handschrift: Verbesserung am Rand (enge Zeilen) – geändert wird sie im Menü */
  verbesserung?: string
}): React.JSX.Element {
  const c = useBlatt()
  const k = g.k
  const aendern = (fn: (x: RandKommentar) => void, gruppe?: string): void =>
    c.setzeRand((rand) => {
      const x = rand.find((y) => y.id === k.id)
      if (!x) return
      fn(x)
      // Bearbeiten bestätigt einen Vorschlag der KI (Etappe 2)
      delete x.vorschlag
    }, gruppe)
  const loeschen = (): void =>
    c.setzeRand((rand) => {
      const i = rand.findIndex((y) => y.id === k.id)
      if (i >= 0) rand.splice(i, 1)
    })
  const stelle = { art: 'rand' as const, id: k.id }
  const bank = useBank(c.r.meta.subjectId)
  const sprache = randSprache(c.r.meta)
  const wahl = { art: k.art, zeichen: k.zeichen, werkzeug: werkzeugVon(k) }
  const schnell = k.text.trim() ? [] : passendeEintraege(bank.liste, wahl, '', 3)
  /** Text aus der Bank übernehmen; ein Zeichen des Eintrags gilt, wenn die Notiz noch keins hat */
  const ausBank = (t: string, e: BankEintrag): void =>
    aendern((y) => {
      y.text = c.roh(t)
      if (e.zeichen && !y.zeichen && c.zeichen.some((z) => z.zeichen === e.zeichen)) y.zeichen = e.zeichen
    })
  return (
    <div
      className={`bl-notiz ${k.art} rm-notiz${c.laeuft(stelle) ? ' rm-laeuft' : ''}${k.vorschlag ? ' vorschlag' : ''}${
        c.gewaehlt === k.id ? ' rm-gewaehlt' : ''
      }`}
      style={stil}
      onPointerDown={() => c.waehle(k.id)}
      data-rand-kommentar
      data-notiz={k.id}
      data-notiz-nr={g.nr}
      {...(k.vorschlag ? { 'data-rm-vorschlag': k.id } : {})}
      data-kein-text
    >
      <Menu position="bottom-start" width={230} withinPortal>
        <Menu.Target>
          {ohneNr ? (
            <span
              className={`${k.art === 'lob' ? 'bl-haken' : 'bl-zeichen'} rm-klick`}
              role="button"
              tabIndex={0}
              aria-label={`Notiz ${g.nr}: Art und Zeichen`}
              data-notiz-griff
            >
              {k.art === 'lob' ? '✓' : k.zeichen ? `${k.zeichen}${notizText(k).trim() || verbesserung ? ':' : ''}` : '•'}
            </span>
          ) : (
            <span className="bl-nr rm-klick" role="button" tabIndex={0} aria-label={`Notiz ${g.nr}: Art und Zeichen`}>
              {g.nr}
            </span>
          )}
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>Art</Menu.Label>
          {ARTEN.map((x) => (
            <Menu.Item key={x.value} leftSection={k.art === x.value ? <IconCheck size={14} /> : <span style={{ width: 14 }} />} onClick={() => aendern((y) => (y.art = x.value))}>
              {x.label}
            </Menu.Item>
          ))}
          {/* Markierungsart nachträglich ändern (09.12.2026) – Textmarker mit Farbe je Kriterium */}
          <Menu.Label>Markierung</Menu.Label>
          <div className="rm-zeichenwahl" data-rm-markierung-wahl>
            {WERKZEUGE.filter((w) => w.id !== 'marker').map((w) => (
              <Tooltip key={w.id} label={w.hilfe} withinPortal>
                <button
                  type="button"
                  className={werkzeugVon(k) === w.id ? 'aktiv' : ''}
                  onClick={() =>
                    aendern((y) => {
                      const neu = kommentarAus(w.id, c.zeichen)
                      y.art = neu.art
                      y.markierung = neu.markierung
                      delete y.farbe
                      delete y.kriterium
                    })
                  }
                  data-rm-markierung={w.id}
                >
                  {w.symbol}
                </button>
              </Tooltip>
            ))}
            {markerKriterien(c.r, c.a).map((m, i) => (
              <Tooltip key={m.farbe} label={`Textmarker${m.kriterium ? `: ${m.kriterium}` : ''}`} withinPortal>
                <button
                  type="button"
                  className={k.markierung === 'marker' && k.farbe === m.farbe ? 'aktiv' : ''}
                  onClick={() =>
                    aendern((y) => {
                      y.art = 'hinweis'
                      y.markierung = 'marker'
                      y.farbe = m.farbe
                      if (m.kriterium) y.kriterium = m.kriterium
                      else delete y.kriterium
                    })
                  }
                  data-rm-markierung="marker"
                  data-rm-marker-farbe={i}
                >
                  <span className="rm-farbfeld" style={{ background: m.farbe }} />
                </button>
              </Tooltip>
            ))}
          </div>
          {/* Kriterium der Bewertung, Flüchtigkeit, Wiederholung (Etappe 3) */}
          {kriterienNamen(c.r, c.a).length > 0 && (
            <>
              <Menu.Label>Kriterium{kriteriumVon(k, kriterienNamen(c.r, c.a))?.abgeleitet ? ' (aus dem Zeichen)' : ''}</Menu.Label>
              {kriterienNamen(c.r, c.a).map((n) => (
                <Menu.Item
                  key={n}
                  leftSection={kriteriumVon(k, kriterienNamen(c.r, c.a))?.name === n ? <IconCheck size={14} /> : <span style={{ width: 14 }} />}
                  onClick={() => aendern((y) => (y.kriterium = n))}
                  data-rm-kriterium-wahl={n}
                >
                  {n}
                </Menu.Item>
              ))}
            </>
          )}
          {k.art === 'fehler' && (
            <>
              <Menu.Item
                leftSection={k.fluechtig ? <IconCheck size={14} /> : <span style={{ width: 14 }} />}
                onClick={() =>
                  aendern((y) => {
                    if (y.fluechtig) delete y.fluechtig
                    else y.fluechtig = true
                  })
                }
                data-rm-fluechtig
              >
                Flüchtigkeitsfehler
              </Menu.Item>
              <Menu.Item
                leftSection={k.wiederholung ? <IconCheck size={14} /> : <span style={{ width: 14 }} />}
                onClick={() => aendern((y) => (y.wiederholung = !y.wiederholung))}
                data-rm-wiederholung
              >
                Wiederholungsfehler (s. o.)
              </Menu.Item>
            </>
          )}
          <Menu.Label>Korrekturzeichen</Menu.Label>
          <div className="rm-zeichenwahl">
            <button type="button" className={!k.zeichen ? 'aktiv' : ''} onClick={() => aendern((y) => delete y.zeichen)}>
              –
            </button>
            {c.zeichen
              .filter((z) => z.zeichen)
              .map((z) => (
                <Tooltip key={z.zeichen} label={z.bedeutung} withinPortal>
                  <button type="button" className={k.zeichen === z.zeichen ? 'aktiv' : ''} onClick={() => aendern((y) => (y.zeichen = z.zeichen))}>
                    {z.zeichen}
                  </button>
                </Tooltip>
              ))}
          </div>
          {ohneNr && k.art !== 'lob' && (
            <>
              <Menu.Label>Verbesserung (über dem Wort bzw. am Rand)</Menu.Label>
              <div style={{ padding: '0 8px 6px' }}>
                <TextInput
                  size="xs"
                  defaultValue={k.verbesserung ?? ''}
                  placeholder="z. B. with"
                  onChange={(e) => {
                    const v = e.currentTarget.value
                    aendern((y) => {
                      if (v.trim()) y.verbesserung = v
                      else delete y.verbesserung
                    }, `rm-verb-${k.id}`)
                  }}
                  data-rm-verbesserung
                />
              </div>
            </>
          )}
          <Menu.Divider />
          {verschieben && (
            <Menu.Item leftSection={<IconCursorText size={14} />} onClick={() => verschieben(k.id)} data-rm-verschieben>
              Textstelle neu markieren
            </Menu.Item>
          )}
          <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={loeschen}>
            Notiz löschen
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {!ohneNr && k.art === 'lob' && <span className="bl-haken">✓</span>}
      {!ohneNr && k.zeichen && <span className="bl-zeichen">{k.zeichen}:</span>}
      {k.wiederholung && k.art === 'fehler' && (
        <span className="bl-so" data-kein-text>
          s. o.{' '}
        </span>
      )}
      {verbesserung && (
        <span className="bl-hs-vr" data-hs-verb-rand={k.id}>
          {c.n(verbesserung)}
          {' – '}
        </span>
      )}
      <Editierbar
        wert={c.n(notizText(k))}
        onText={(x) => aendern((y) => (y.text = c.roh(x)), `rm-notiz-${k.id}`)}
        platzhalter="Notiz"
        label={`Randnotiz ${g.nr}`}
        mehrzeilig
        autoFokus={c.fokus === k.id}
        leerLoeschen={loeschen}
      />
      {k.ohneWertung && <span className="bl-ow"> (ohne Wertung)</span>}
      {k.vorschlag && (
        <span className="rm-vorschlag-knoepfe rm-nur-ansicht" data-kein-text>
          <Tooltip label="Vorschlag der KI übernehmen – steht dann im Bogen">
            <ActionIcon size="sm" variant="light" color="teal" onClick={() => aendern(() => undefined)} aria-label="Vorschlag übernehmen" data-rm-vorschlag-ja>
              <IconCheck size={14} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Vorschlag verwerfen">
            <ActionIcon size="sm" variant="light" color="gray" onClick={loeschen} aria-label="Vorschlag verwerfen" data-rm-vorschlag-nein>
              <IconX size={14} />
            </ActionIcon>
          </Tooltip>
        </span>
      )}
      {/* Leere Notiz (eben markiert): Vorschläge aus der Kommentarbank und KI-Vorschlag direkt darunter (Etappe 4) */}
      {!k.text.trim() && (
        <span className="rm-bank-schnell rm-nur-ansicht" data-kein-text data-rm-bank-schnell>
          {schnell.map((e) => (
            <button key={e.id} type="button" onClick={() => ausBank(bankText(e, sprache, k.verbesserung), e)} data-rm-bank-schnell-eintrag={e.id}>
              {bankText(e, sprache, k.verbesserung || '…')}
            </button>
          ))}
          <button
            type="button"
            className="rm-bank-ki"
            onClick={() => c.stab({ art: 'rand', id: k.id }, 'hinweis', kiHinweisFuer(k, passendeEintraege(bank.liste, wahl), sprache))}
            data-rm-bank-schnell-ki
          >
            ✨ KI-Vorschlag
          </button>
        </span>
      )}
      <span className="rm-werkzeug rm-nur-ansicht">
        <KommentarBank k={k} setzeText={ausBank} />
        <Zauberstab stelle={stelle} label="Notiz mit KI bearbeiten" />
        <Tooltip label="Notiz löschen (Entf)">
          <ActionIcon size="sm" variant="subtle" color="red" onClick={loeschen} aria-label="Notiz löschen">
            <IconTrash size={14} />
          </ActionIcon>
        </Tooltip>
      </span>
    </div>
  )
}

/** Eine Stelle im Schülertext – angestrichen und nummeriert (wie `teilHtml` im Druck) */
export function TextTeil({ t, stil }: { t: Textteil; stil: (nr: number | undefined) => ReturnType<typeof markenStil> }): React.JSX.Element {
  if (!t.art) return <Fragment>{t.text}</Fragment>
  const s = teilStil(t, stil)
  return (
    <>
      {s === 'klammer' && t.anfang && t.text && (
        <span className="bl-kl" data-kein-text>
          [
        </span>
      )}
      {t.text && (
        <span className={`bl-m ${s}${t.vorschlag ? ' vorschlag' : ''}`} style={s === 'marker' ? { backgroundColor: t.farbe ?? MARKER_FARBEN[0] } : undefined}>
          {t.text}
        </span>
      )}
      {s === 'klammer' && t.nr != null && (
        <span className="bl-kl" data-kein-text>
          ]
        </span>
      )}
      {s === 'einfuegen' && t.nr != null && (
        <span className="bl-einf" data-kein-text>
          ∧
        </span>
      )}
      {t.nr != null && (
        <sup className={`bl-nr-t ${s === 'lob' ? 'lob' : ''}`} data-kein-text>
          {s === 'lob' ? '✓' : ''}
          {t.text ? '' : ','}
          {t.nr}
        </sup>
      )}
    </>
  )
}

/**
 * Ein Absatz des Schülertexts mit seinen Randnotizen (29.09.2026). Im Text lässt sich eine
 * Stelle markieren – das Blatt bietet dann an, eine Notiz dazu anzulegen.
 *
 * Jede Notiz steht direkt hinter ihrer Stelle und floatet von dort in den Korrekturrand – so steht
 * sie auf der Höhe ihrer Zeile, genau wie im Druck (`absatzFolge`, CSS in blattLayout.ts).
 */
export default function RandEditor({
  index,
  teile,
  notizen,
  stil,
  verschieben
}: {
  index: number
  teile: Textteil[]
  notizen: NummerierterKommentar[]
  stil: (nr: number | undefined) => ReturnType<typeof markenStil>
  verschieben: (id: string) => void
}): React.JSX.Element {
  return (
    <div className="bl-block bl-abs">
      <div className="bl-text" data-absatz={index}>
        {absatzFolge(teile, notizen).map((x, j) =>
          'teil' in x ? <TextTeil key={j} t={x.teil} stil={stil} /> : <RandNotiz key={x.notiz.k.id} g={x.notiz} verschieben={verschieben} />
        )}
      </div>
    </div>
  )
}
