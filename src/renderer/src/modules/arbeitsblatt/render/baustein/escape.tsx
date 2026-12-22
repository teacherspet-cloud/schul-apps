import { RichText } from '../../../../shared/richtext/RichText'
import { ESCAPE_ABLAUF, ESCAPE_ABLAUF_EINZEL, ESCAPE_ABLAUF_SUCHE, ESCAPE_FORMEN } from '../../didactics/escape'
import { KOMPETENZEN } from '../../didactics/escapeQualitaet'
import { zeige } from '../../didactics/escapeBasis'
import type { EscapeBlock, EscapeMaterial } from '../../model/types'
import {
  ausmalZeichnung,
  escapeDataUrl,
  graphZeichnung,
  kreuzzahlZeichnung,
  piktogrammZeichnung,
  strukturKartenZeichnung,
  punkteZeichnung,
  schablonenZeichnung,
  type EscapeZeichnung
} from '../escapeSvg'
import { ghsVon } from '../../../../../../shared/chemie/ghs'
import type { PlacedItem } from '../paginate'
import { isEditMode, isKeyMode, useWs } from '../WsContext'
import { Feld, FortsetzungsHinweis, useSetter } from './hilfen'

/**
 * Escape Room (17.12.2026, didactics/escape.ts): drei Rollen eines Bausteins.
 *  - Einstieg: die Geschichte; im Lösungsteil davor „Hinweise für die Lehrkraft" (Steckbrief, Ablauf, Codeübersicht).
 *  - Rätsel-Kopf: Schloss-Leiste mit „STARTRÄTSEL" bzw. „CODE 230" (= der Code, der dieses Blatt öffnet), Titel, Schritte,
 *    ggf. Wortkasten; im Lösungsteil der Code dieses Rätsels und seine Herleitung (rot).
 *  - Schloss: ein Kästchen je Zeichen des Codes; im Lösungsteil ausgefüllt.
 * Die Kette (wer öffnet wen) kommt aus dem Blatt (WsContext `escapeKette`), nicht aus dem Baustein – verschiebt oder
 * ändert die Lehrkraft ein Rätsel, stimmen die Überschriften trotzdem. Jeder Teil ist eine Einheit für den Seitenumbruch.
 */
export function SchlossSymbol({ offen = false }: { offen?: boolean }): React.JSX.Element {
  return (
    <svg className="ws-escape-schloss-symbol" viewBox="0 0 24 28" width="18" height="21" aria-hidden>
      <path d={offen ? 'M7 12 V8 a5 5 0 0 1 10 0' : 'M7 12 V8 a5 5 0 0 1 10 0 V12'} fill="none" stroke="currentColor" strokeWidth="2.4" />
      <rect x="3" y="12" width="18" height="14" rx="2.5" fill="currentColor" />
      <circle cx="12" cy="18" r="2" fill="#fff" />
      <rect x="11.2" y="19" width="1.6" height="4" fill="#fff" />
    </svg>
  )
}

const Bild = ({ z, alt }: { z: EscapeZeichnung; alt: string }): React.JSX.Element => (
  <img className="ws-escape-bild" src={escapeDataUrl(z)} alt={alt} style={{ width: `${z.widthMm}mm`, height: `${z.heightMm}mm` }} />
)

/** Paare bilden (zwei Karten oder Graphen je Zeile = eine Einheit für den Seitenumbruch) */
const paare = <T,>(liste: T[], n = 2): T[][] => Array.from({ length: Math.ceil(liste.length / n) }, (_, i) => liste.slice(i * n, i * n + n))

/**
 * Gezeichnetes Material (Etappe 2, didactics/escapeGezeichnet.ts). Im Lösungsteil: Dominokarten mit ihrem Platz in der
 * Kette, Trio-Zuordnung, ausgemalte Felder, nachgezogene Ziffern. Zum Ausschneiden gedachte Karten haben eine
 * gestrichelte Schnittkante.
 */
function materialEinheiten(m: EscapeMaterial, key: boolean): React.JSX.Element[] {
  if (m.art === 'domino')
    return paare(m.karten.map((k, i) => ({ k, platz: m.kette.indexOf(i) }))).map((reihe, r) => (
      <div key={`d${r}`} className="ws-escape-reihe" data-paar data-unit>
        {reihe.map(({ k, platz }, i) => (
          <div key={i} className="ws-escape-domino" data-escape-domino>
            <div className="ws-escape-domino-halb ws-escape-domino-links">
              <RichText value={zeige(k.links)} inline editable={false} />
            </div>
            <div className="ws-escape-domino-halb">
              {k.buchstabe && <span className="ws-escape-domino-buchstabe">{k.buchstabe}</span>}
              <RichText value={zeige(k.rechts)} inline editable={false} />
            </div>
            {key && <span className="ws-escape-domino-platz">{platz < 0 ? 'Ablenker' : `${platz + 1}.`}</span>}
          </div>
        ))}
      </div>
    ))
  if (m.art === 'trio') {
    const achsen = { x: m.xName, y: m.yName }
    return [
      <div key="terme" className="ws-escape-reihe ws-escape-terme" data-unit>
        {m.terme.map((t, i) => (
          <div key={t.marke} className="ws-escape-karte">
            <span className="ws-escape-karte-marke">{t.marke}</span>
            <RichText value={zeige(t.term)} inline editable={false} />
            {key && (
              <span className="ws-escape-karte-key">
                Graph {m.loesung[i]?.graph} · Situation {m.loesung[i]?.situation}
              </span>
            )}
          </div>
        ))}
      </div>,
      ...paare(m.graphen).map((reihe, r) => (
        <div key={`g${r}`} className="ws-escape-reihe" data-paar data-unit>
          {reihe.map((g) => (
            <div key={g.ziffer} className="ws-escape-graph">
              <Bild z={graphZeichnung(g.term, m.fenster, g.ziffer, achsen)} alt={`Graph ${g.ziffer}`} />
              {key && <div className="ws-escape-karte-key">{zeige(g.term)}</div>}
            </div>
          ))}
        </div>
      )),
      ...paare(m.situationen).map((reihe, r) => (
        <div key={`s${r}`} className="ws-escape-reihe" data-paar data-unit>
          {reihe.map((x) => (
            <div key={x.marke} className="ws-escape-karte">
              <span className="ws-escape-karte-marke">{x.marke}</span>
              <RichText value={zeige(x.text)} inline editable={false} />
            </div>
          ))}
        </div>
      ))
    ]
  }
  if (m.art === 'ausmal')
    return [
      <div key="bild" className="ws-escape-ausmal" data-unit>
        <Bild z={ausmalZeichnung(m, key)} alt="Ausmalbild" />
      </div>
    ]
  if (m.art === 'punkte')
    return [
      <div key="felder" className="ws-escape-reihe ws-escape-punkte" data-unit>
        {m.felder.map((f, i) => (
          <Bild key={i} z={punkteZeichnung(f.punkte, key, `Feld ${i + 1}`)} alt={`Feld ${i + 1}`} />
        ))}
      </div>
    ]
  if (m.art === 'labyrinth') {
    // Türen je Fach (18.12.2026): Geschichte belegt/widerlegt, Englisch true/false; Englisch ab Jg. 7 mit englischen Texten
    const tw = m.tueren?.wahr ?? 'wahr'
    const tf = m.tueren?.falsch ?? 'falsch'
    const feldWort = m.en ? 'Field' : 'Feld'
    // Felder alphabetisch (= zufällig gegenüber der Kette): Stationen, Sackgassen, Ausgang
    // Täuschfelder (21.12.2026) sehen aus wie Stationen; in der Lösung als solche gekennzeichnet
    const alleStationen = [...m.stationen.map((st) => ({ ...st, taeusch: false })), ...(m.taeusch ?? []).map((st) => ({ ...st, taeusch: true }))]
    const felder: { feld: string; el: React.JSX.Element }[] = [
      ...alleStationen.map((st, i) => ({
        feld: st.feld ?? String(i + 1),
        el: (
          <div className="ws-escape-station" data-escape-station>
            <div className="ws-escape-station-kopf">
              {feldWort} {st.feld ?? i + 1}
              {key && st.taeusch ? (m.en ? ' · decoy' : ' · Täuschfeld') : ''}
            </div>
            <RichText value={zeige(st.aussage)} editable={false} />
            <div className="ws-escape-tueren">
              <span className={key && !st.taeusch && st.richtig === 'wahr' ? 'ws-escape-tuer ws-escape-tuer-key' : 'ws-escape-tuer'}>
                {tw} ⟨{st.wahr}⟩ → {feldWort} {st.zielWahr ?? '…'}
              </span>
              <span className={key && !st.taeusch && st.richtig === 'falsch' ? 'ws-escape-tuer ws-escape-tuer-key' : 'ws-escape-tuer'}>
                {tf} ⟨{st.falsch}⟩ → {feldWort} {st.zielFalsch ?? '…'}
              </span>
            </div>
          </div>
        )
      })),
      ...(m.sackgassen ?? []).map((sg) => ({
        feld: sg.feld,
        el: (
          <div className="ws-escape-station ws-escape-sackgasse">
            <div className="ws-escape-station-kopf">
              {feldWort} {sg.feld}
            </div>
            {m.en ? `Dead end! Go back to field ${sg.zurueck} and check again.` : `Sackgasse! Zurück zu Feld ${sg.zurueck} und noch einmal prüfen.`}
          </div>
        )
      })),
      // Mehrere Ausgänge mit Prüfzahl (21.12.2026) – alle gleich beschriftet, nur einer echt
      ...(m.ausgaenge ?? []).map((a) => ({
        feld: a.feld,
        el: (
          <div className="ws-escape-station ws-escape-ausgang" data-escape-ausgang>
            <div className="ws-escape-station-kopf">
              {feldWort} {a.feld}
              {key ? (a.echt ? (m.en ? ' · real exit' : ' · echter Ausgang') : m.en ? ' · false exit' : ' · falscher Ausgang') : ''}
            </div>
            {m.en
              ? `EXIT – check number ${m.pruefzahl}. Only if your door signs add up to ${m.pruefzahl} is this the real exit.`
              : `AUSGANG – Prüfzahl ${m.pruefzahl}. Nur wenn die Zeichen eurer Türen zusammen ${m.pruefzahl} ergeben, ist das der echte Ausgang.`}
          </div>
        )
      })),
      ...(m.ziel && !m.ausgaenge?.length
        ? [
            {
              feld: m.ziel,
              el: (
                <div className="ws-escape-station ws-escape-ausgang">
                  <div className="ws-escape-station-kopf">
                    {feldWort} {m.ziel}
                  </div>
                  {m.en ? 'EXIT – you made it! The signs of your doors are your code.' : 'AUSGANG – geschafft! Die Zeichen eurer Türen ergeben den Code.'}
                </div>
              )
            }
          ]
        : [])
    ].sort((a, b) => a.feld.localeCompare(b.feld))
    return paare(felder).map((reihe, r) => (
      <div key={`l${r}`} className="ws-escape-reihe" data-paar data-unit>
        {reihe.map((f) => (
          <div key={f.feld} className="ws-escape-labyrinth-feld">
            {f.el}
          </div>
        ))}
      </div>
    ))
  }
  if (m.art === 'kreuzzahl')
    return [
      <div key="gitter" className="ws-escape-ausmal" data-unit>
        <Bild z={kreuzzahlZeichnung(m, key)} alt="Kreuzzahlgitter" />
      </div>
    ]
  if (m.art === 'piktogramme')
    return [
      <div key="ghs" className="ws-escape-ausmal" data-unit>
        <Bild z={piktogrammZeichnung(m.tafeln, (g) => ghsVon(g)?.bild)} alt="Neun GHS-Gefahrenpiktogramme mit Nummern" />
      </div>
    ]
  if (m.art === 'strukturen')
    return [
      <div key="strukturen" className="ws-escape-ausmal" data-unit>
        <Bild
          z={strukturKartenZeichnung(m, key)}
          alt={`${m.karten.length} nummerierte ${
            m.darstellung === 'valenz' ? 'Valenzstrichformeln' : m.darstellung === 'skelett' ? 'Skelettformeln' : 'Fischer- und Haworth-Formeln'
          }`}
        />
      </div>
    ]
  if (m.art === 'lochschablone')
    return [
      <div key="schablone" className="ws-escape-reihe ws-escape-schablone" data-unit>
        <div>
          <div className="ws-escape-karte-marke">Zahlenfeld (Kästchen mit euren Ergebnissen ausschneiden)</div>
          <Bild z={schablonenZeichnung(m, 'zahlen', key)} alt="Zahlenfeld" />
        </div>
        <div>
          <div className="ws-escape-karte-marke">Codefeld</div>
          <Bild z={schablonenZeichnung(m, 'buchstaben', key)} alt="Codefeld" />
        </div>
      </div>
    ]
  return paare(m.karten).map((reihe, r) => (
    <div key={`v${r}`} className="ws-escape-reihe" data-paar data-unit>
      {reihe.map((k) => (
        <div key={k.person} className="ws-escape-info" data-escape-info data-escape-person={k.person}>
          <div className="ws-escape-info-kopf">{m.einzel ? `Infokarte ${k.person}` : `Person ${k.person} · nur vorlesen, nicht zeigen`}</div>
          <RichText value={zeige(k.text)} editable={false} />
        </div>
      ))}
    </div>
  ))
}

/** Qualitätsbericht (Lehrkraftteil): Stufe, Kompetenzen, Anteil direkter Funktionswerte, Bezüge, Prüfungen */
function BerichtTabelle({ bericht }: { bericht: NonNullable<EscapeBlock['bericht']> }): React.JSX.Element {
  return (
    <table className="ws-escape-uebersicht ws-escape-bericht" data-unit data-escape-bericht>
      <thead>
        <tr>
          <th colSpan={3}>
            Qualitätsprüfung · Stufe {bericht.stufe} · {bericht.kompetenzen.length ? `Kompetenzen ${bericht.kompetenzen.join(', ')} · ` : ''}direkte
            Funktionswerte {Math.round(bericht.anteilWert * 100)} %
            {bericht.abhaengigkeiten.length ? ` · Bezüge: ${bericht.abhaengigkeiten.map((a) => `${a.von}→${a.nach} (${a.wert})`).join(', ')}` : ''}
          </th>
        </tr>
      </thead>
      <tbody>
        {bericht.pruefungen.map((p, i) => (
          <tr key={i} className={p.ok ? undefined : 'ws-escape-bericht-offen'}>
            <td>{p.ok ? '✓' : '✗'}</td>
            <td>
              {p.name}
              <div className="ws-escape-form">{p.art === 'hart' ? 'Programmprüfung' : p.art === 'probe' ? 'Probelauf (KI) + Programm' : 'Einschätzung'}</div>
            </td>
            <td>{p.text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function EscapeView({ block, placed }: { block: EscapeBlock; placed?: PlacedItem }): React.JSX.Element | null {
  const ctx = useWs()
  const schreiben = isEditMode(ctx.mode)
  const key = isKeyMode(ctx.mode)
  const set = useSetter(block)
  const glied = ctx.escapeKette?.get(block.id)

  if (block.rolle === 'schloss') {
    const code = glied?.code ?? ''
    const laenge = Math.max(3, code.length)
    return (
      <div className="ws-block ws-escape-schlossfeld" data-escape-schloss={glied?.nr ?? ''} data-unit>
        <SchlossSymbol />
        <span className="ws-escape-schloss-text">
          {glied?.en
            ? glied.letztes
              ? 'Final code – it opens the lock:'
              : 'Code of this puzzle:'
            : glied?.letztes
            ? `Abschlusscode – damit öffnest ${glied.einzel ? 'du' : 'ihr'} das Schloss:`
            : 'Code dieses Rätsels:'}
        </span>
        <span className="ws-escape-kaestchen">
          {Array.from({ length: laenge }, (_, i) => (
            <span key={i} className={`ws-escape-kasten ${key ? 'ws-escape-kasten-key' : ''}`}>
              {key ? code[i] ?? '' : ''}
            </span>
          ))}
        </span>
      </div>
    )
  }

  const einheiten: React.JSX.Element[] = []
  if (block.rolle === 'material') {
    if (block.material) einheiten.push(...materialEinheiten(block.material, key))
  } else if (block.rolle === 'einstieg') {
    if (key) {
      const sb = block.steckbrief
      const glieder = ctx.escapeGlieder ?? []
      einheiten.push(
        <div key="lk" className="ws-escape-lehrkraft" data-unit data-escape-lehrkraft>
          <div className="ws-escape-lehrkraft-titel">Escape Room – Hinweise für die Lehrkraft</div>
          {sb && (
            <div className="ws-escape-steckbrief">
              <span>Dauer: {sb.dauer}</span>
              <span>{block.einzel ? 'Einzelarbeit' : `Gruppen: ${sb.gruppe} Lernende`}</span>
              <span>Ziel: {sb.ziel}</span>
              {sb.vorkenntnisse && (
                <span>
                  Vorkenntnisse: <RichText value={sb.vorkenntnisse} inline editable={false} />
                </span>
              )}
            </div>
          )}
          <ol className="ws-escape-ablauf">
            {(block.suche ? ESCAPE_ABLAUF_SUCHE : block.einzel ? ESCAPE_ABLAUF_EINZEL : ESCAPE_ABLAUF).map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ol>
        </div>,
        <table key="uebersicht" className="ws-escape-uebersicht" data-unit>
          <thead>
            <tr>
              <th>Nr.</th>
              <th>Rätsel</th>
              <th>{block.suche ? 'Seite trägt' : 'Umschlag-Aufschrift'}</th>
              <th>Code</th>
              <th>So ergibt sich der Code</th>
            </tr>
          </thead>
          <tbody>
            {glieder.map((g) => (
              <tr key={g.raetselId}>
                <td>{g.nr}</td>
                <td>
                  {g.titel}
                  {g.form ? <div className="ws-escape-form">{ESCAPE_FORMEN.find((f) => f.value === g.form)?.label}</div> : null}
                </td>
                <td>{g.oeffnetMit ? `CODE ${g.oeffnetMit}` : 'START'}</td>
                <td className="ws-escape-code-key">
                  {g.code || '–'}
                  {g.letztes ? <div className="ws-escape-form">Abschlusscode</div> : null}
                </td>
                <td>{g.herleitung}</td>
              </tr>
            ))}
            {(ctx.escapeAblenker ?? []).map((a) => (
              <tr key={a.id} className="ws-escape-ablenker-zeile" data-escape-ablenker-zeile>
                <td>–</td>
                <td>
                  {a.titel}
                  <div className="ws-escape-form">Ablenkerseite</div>
                </td>
                <td>CODE {a.code}</td>
                <td>–</td>
                <td>{a.herleitung}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )
      if (block.bericht) einheiten.push(<BerichtTabelle key="bericht" bericht={block.bericht} />)
    }
    einheiten.push(
      <div key="kopf" className="ws-escape-einstieg-kopf" data-unit>
        <span className="ws-escape-marke">EINSTIEG</span>
        <Feld className="ws-escape-titel" value={block.title} editable={schreiben} placeholder="Titel der Geschichte" onChange={set((d, v) => (d.title = v))} />
      </div>,
      <div key="text" className="ws-escape-geschichte" data-unit>
        {block.bild && (
          // Freigestellt: der Text schmiegt sich an die Umrisse (shape-outside am Alphakanal)
          <img
            className="ws-escape-szene"
            src={block.bild}
            alt=""
            aria-hidden
            style={{ shapeOutside: `url("${block.bild}")`, shapeMargin: '2mm' }}
            data-escape-szene
          />
        )}
        <RichText
          value={block.text}
          editable={schreiben}
          placeholder="Die Geschichte, mit der der Escape Room beginnt …"
          onChange={set((d, v) => (d.text = v))}
        />
      </div>
    )
  } else if (block.rolle === 'ablenker') {
    // Suchmodus: Seite mit typischem Fehlcode – sieht im Kopf aus wie eine echte Rätselseite
    einheiten.push(
      <div key="leiste" className="ws-escape-leiste" data-unit data-escape-ablenker={block.code}>
        <span className="ws-escape-marke">
          <SchlossSymbol /> CODE {block.code}
        </span>
        <Feld
          className="ws-escape-titel"
          value={block.title}
          editable={schreiben}
          placeholder="Titel (wie die echte Seite)"
          onChange={set((d, v) => (d.title = v))}
        />
        {key && <span className="ws-escape-nr">Ablenker</span>}
      </div>,
      <div key="sackgasse" className="ws-escape-notizbox" data-unit>
        <RichText value={block.text} editable={schreiben} placeholder="Hinweis auf den Fehler …" onChange={set((d, v) => (d.text = v))} />
      </div>
    )
    if (key)
      einheiten.push(
        <div key="loesung" className="ws-escape-loesung" data-unit>
          {block.herleitung}
        </div>
      )
  } else {
    // Rätsel-Kopf
    einheiten.push(
      <div key="leiste" className="ws-escape-leiste" data-unit data-escape-nr={glied?.nr}>
        <span className="ws-escape-marke">
          <SchlossSymbol /> {glied?.oeffnetMit ? `CODE ${glied.oeffnetMit}` : glied?.suche ? 'START' : glied?.en ? 'START PUZZLE' : 'STARTRÄTSEL'}
        </span>
        <Feld className="ws-escape-titel" value={block.title} editable={schreiben} placeholder="Titel des Rätsels" onChange={set((d, v) => (d.title = v))} />
        {glied && (!glied.suche || key) && (
          <span className="ws-escape-nr">
            {glied.en ? 'Puzzle' : 'Rätsel'} {glied.nr}
          </span>
        )}
      </div>,
      <div key="schritte" className="ws-escape-schritte" data-unit>
        <RichText value={block.text} editable={schreiben} placeholder="Schritt 1: …" onChange={set((d, v) => (d.text = v))} />
      </div>
    )
    if (block.kasten?.length)
      einheiten.push(
        <div key="kasten" className="ws-escape-wortkasten" data-unit>
          {block.kasten.map((w, i) => (
            <span key={i}>
              <RichText value={w} inline editable={schreiben} onChange={set((d, v) => (d.kasten![i] = v))} />
            </span>
          ))}
        </div>
      )
    if (key)
      einheiten.push(
        <div key="loesung" className="ws-escape-loesung" data-unit>
          <span>Code: </span>
          <Feld
            className="ws-escape-code-key"
            value={block.code ?? ''}
            editable={schreiben}
            placeholder="Code"
            onChange={set((d, v) => (d.code = v.replace(/\s+/g, '').toUpperCase()))}
          />
          <span> – </span>
          <Feld value={block.herleitung ?? ''} editable={schreiben} placeholder="So ergibt sich der Code" onChange={set((d, v) => (d.herleitung = v))} />
          {(block.kompetenzen?.length || block.afb || block.bezuege?.length) && (
            <div className="ws-escape-form">
              {[
                block.afb ? `AFB ${block.afb}` : '',
                block.kompetenzen?.length ? block.kompetenzen.map((k) => `${k} ${KOMPETENZEN[k] ?? ''}`).join(', ') : '',
                block.bezuege?.length ? `braucht ${block.bezuege.map((b) => `${b.wert} aus Rätsel ${b.von}`).join(', ')}` : ''
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>
      )
  }
  const von = placed?.from ?? 0
  const bis = placed?.to ?? einheiten.length
  return (
    <div className={`ws-block ws-escape ws-escape-${block.rolle} ${placed?.continued ? 'ws-continued' : ''}`} data-escape={block.rolle}>
      {von > 0 && <FortsetzungsHinweis bezeichnung={block.title || 'Escape Room'} />}
      {einheiten.slice(von, bis)}
    </div>
  )
}
