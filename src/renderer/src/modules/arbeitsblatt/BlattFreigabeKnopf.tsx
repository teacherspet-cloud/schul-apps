/**
 * „Für Lernende freigeben" im Arbeitsblatt-Editor (Etappe 5, 02.10.2026; nur mit Server –
 * src/server/arbeitsblaetter.ts).
 *
 * Gezeichnet wird hier, auf dem Rechner der Lehrkraft, die SCHÜLERFASSUNG des gewählten Blattes
 * (dasselbe HTML wie Druck/PDF, ohne Lösungsteil). Lösungen und Erwartungen gehen getrennt an den
 * Server – nur für die KI, nie an die Lernenden. Dazu die verknüpfte Rückmeldung (Aufgaben +
 * Lösungsblatt als Erwartungshorizont), in der alle Abgaben landen.
 */
import { EinzelneLernendeSuche } from '../lernen/LernendeWahl'
import { WoerterbuchWahl } from '../freigaben/WoerterbuchWahl'
import type { WoerterbuchId } from '@shared/woerterbuecher'
import { NurExperte } from '../../shared/components/NurExperte'
import KalenderHinweis from '../../shared/components/KalenderHinweis'
import { hilfenZuordnung } from './didactics/aufgabenVerweise'
import { Alert, Badge, Button, Checkbox, Group, Modal, MultiSelect, Select, Stack, Text, TextInput } from '@mantine/core'
import { IconQrcode, IconUsersGroup } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import type { BlattAufgabe } from '@shared/blattFreigabe'
import { appFreigegeben, aufServer, qrHakenText } from '../../shared/plattform'
import { notifyError, notifyInfo, notifySuccess } from '../../shared/util'
import { useAppSettings } from '../../shared/settingsStore'
import { diktateVertonen, tonAktuell } from './diktatVertonung'
import { legeArbeitsblattAb } from './library'
import { holen, senden } from '../onlinetest/serverApi'
import { Zugang } from '../onlinetest/OnlinetestModule'
import { STANDARD_ANREDE } from '../rueckmeldung/render/texte'
import type { Rueckmeldung } from '../rueckmeldung/model/types'
import { plainText } from '../../shared/richtext/parse'
import { describeBlock, describeSheet } from './generation/describe'
import type { Sheet, Worksheet } from './model/types'
import type { PagePlan } from './render/paginate'
import { buildWorksheetHtml } from './render/printHtml'
import { useArbeitsblatt } from './store'
import { messeSeiten } from './render/seitenMessen'
import { taskNumbersFor } from './render/SheetPages'
import { escapeFreigabeDaten, escapeKettenfolge, escapeStufenHtml, istEscapeBlatt } from './generation/escapeFreigabe'
import { istRollenspielFreigabe, rollenspielFreigabeDaten, rollenspielMarkenHtml } from './generation/rollenspielFreigabe'
import { aufgabenSchluessel } from './blattSchluessel'
import FreigabePlanen, { GeplantMarke, planGeaendert, planKnopf, planKoerper, planMeldung, planStart, type PlanWahl } from '../../shared/components/FreigabePlanen'
import { gruppenAuswahl } from '../../shared/lerngruppenWahl'
import ZahlFeld from '../../shared/components/ZahlFeld'
import { SpitznamenHaken } from '../../shared/components/SpitznamenHaken'

/** Aufgaben eines Blattes für den Server: Anweisung (wie gedruckt) und Erwartung samt Lösung */
export function blattAufgaben(sheet: Sheet): BlattAufgabe[] {
  const nummern = taskNumbersFor(sheet)
  // Hilfekarten je Aufgabe (06.10.2026): digital am ?-Symbol neben der Aufgabe
  const zuordnung = hilfenZuordnung(sheet)
  const karten = new Map<number, number>()
  for (const b of sheet.blocks)
    if (b.type === 'scaffold' && b.variant === 'hilfekarten' && zuordnung.has(b.id))
      karten.set(zuordnung.get(b.id)!, (karten.get(zuordnung.get(b.id)!) ?? 0) + b.items.filter((x) => x.trim()).length)
  const escape = istEscapeBlatt(sheet)
  return sheet.blocks.flatMap((b) => {
    if (b.type !== 'task') return []
    const nr = nummern.get(b.id) ?? 0
    const teile = b.parts.map((p, i) => `${String.fromCharCode(97 + i)}) ${plainText(p.instruction)}`)
    // Lösungsschlüssel für die automatische Prüfung beim Einreichen (08.10.2026)
    const schluessel = aufgabenSchluessel(b, sheet.blocks, { tabellen: escape })
    return [
      {
        nr,
        anweisung: [plainText(b.instruction), ...teile].join(' '),
        erwartung: describeBlock(b),
        ...(b.freiwillig ? { freiwillig: true } : {}),
        ...(karten.get(nr) ? { hilfekarten: karten.get(nr) } : {}),
        ...(schluessel ? { schluessel } : {})
      }
    ]
  })
}

/** Merkkästen des Blattes (für die Karteikästen der Lern-App) */
/**
 * Lösungsblatt für Lernende (03.10.2026): ohne alles, was nur für die Lehrkraft ist – Hinweise mit
 * AFB/Operator/Begründung, Video-Notizen samt Rechtlichem, Lehrerseiten. Entfernt, nicht versteckt:
 * es soll gar nicht erst beim Schülergerät ankommen.
 */
export function loesungFuerLernende(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('.ws-teacher-page').forEach((e) => (e.closest('.ws-page') ?? e).remove())
  // Diktat (30.11.2026): Lehrkraftblatt, Verweis und Ton-Anker – der Diktattext samt Notenvorschlag gehört nie zu den Lernenden
  doc.querySelectorAll('.ws-teacher-note, .ws-video-note, .ws-teacher-hint, .ws-diktat-lehrkraft, .ws-diktat-verweis').forEach((e) => e.remove())
  return `<!doctype html>${doc.documentElement.outerHTML}`
}

export function blattMerkkaesten(sheet: Sheet): { titel: string; text: string }[] {
  return sheet.blocks.flatMap((b) => (b.type === 'infoBox' && plainText(b.body).trim() ? [{ titel: b.title || 'Merkkasten', text: plainText(b.body) }] : []))
}

/** Verknüpfte Rückmeldung: Aufgaben als Aufgabenstellung, das ganze Blatt samt Lösungen als Erwartung */
export function blattRueckmeldung(ws: Worksheet, sheet: Sheet, titel: string): Rueckmeldung {
  const aufgaben = blattAufgaben(sheet)
  return {
    version: 1,
    meta: {
      title: titel,
      subjectId: ws.meta.subjectId,
      subjectLabel: ws.meta.subjectLabel,
      grade: ws.meta.grade,
      stateId: ws.meta.stateId,
      schoolTypeId: ws.meta.schoolTypeId,
      schoolTypeName: ws.meta.schoolTypeName,
      anrede: STANDARD_ANREDE,
      schwerpunkt: '',
      // Digitales Blatt: Fazit je Aufgabe, Randkommentare als Markierungen, Überarbeitungsauftrag (03.10.2026)
      digitalesBlatt: true,
      formen: ['schriftlich', 'tipps', 'rand', 'ueberarbeitung']
    },
    grundlage: {
      art: 'frei',
      titel,
      aufgaben: `Arbeitsblatt „${titel}“. Die Abgabe nennt die Einträge je Aufgabe.\n${aufgaben
        .map(
          (a) =>
            `Aufgabe ${a.nr}${a.freiwillig ? ' (FREIWILLIG – zählt nicht für die Gesamteinschätzung; fehlt sie, ist das kein Mangel)' : ''}: ${a.anweisung}`
        )
        .join('\n')}`,
      erwartung: describeSheet(sheet)
    },
    abgaben: [],
    createdAt: new Date().toISOString()
  } as Rueckmeldung
}

interface Freigegeben {
  id: string
  titel: string
  status: string
  lerngruppe: string
  schueler: number
  code?: string
  /** QR mit Spitznamen-Gästen (03.12.2026) bzw. IServ eingerichtet */
  spitznamen?: boolean
  iserv?: boolean
  link?: string
  abgaben: number
  begonnen: number
  /** Geplante Freischaltung (09.10.2026) */
  geplantAb?: number | null
}

export default function BlattFreigabeKnopf(props: {
  ws: Worksheet
  layouts: Map<string, PagePlan[]>
  logo: string | null
  schoolName: string
}): React.JSX.Element | null {
  const [offen, setOffen] = useState(false)
  // App-Freigaben (23.10.2026): ohne Freigabe der Ziel-App kein Weg dorthin
  if (!aufServer() || !appFreigegeben('freigaben')) return null
  return (
    <>
      <Button variant="light" leftSection={<IconUsersGroup size={16} />} onClick={() => setOffen(true)} data-blatt-freigeben-knopf>
        Für Lernende
      </Button>
      {offen && <Dialog {...props} schliessen={() => setOffen(false)} />}
    </>
  )
}

const Dialog = BlattFreigabeDialog

/**
 * Der Freigabe-Dialog – auch aus der App „Freigegebene Blätter“ heraus, mit einem gespeicherten Blatt
 * (03.10.2026). Ohne offene Seitenaufteilung (`layouts` leer) teilt der Druckweg selbst auf.
 */
export function BlattFreigabeDialog({
  ws,
  layouts,
  logo,
  schoolName,
  schliessen,
  ohneListe,
  freigegeben,
  gruppeVorwahl,
  docId,
  einzelneVorwahl,
  fuerDich
}: {
  ws: Worksheet
  layouts: Map<string, PagePlan[]>
  logo: string | null
  schoolName: string
  schliessen: () => void
  /** Die Liste „Bisher freigegeben“ weglassen (die aufrufende Seite zeigt sie schon) */
  ohneListe?: boolean
  /** Nach jeder Freigabe */
  freigegeben?: () => void
  /** Lerngruppe schon gewählt (aus „Meine Klassen", 06.10.2026) */
  gruppeVorwahl?: string
  /** Kennung des Arbeitsblatts in der eigenen Bibliothek – „Meine Klassen" kann es dann als Word ablegen */
  docId?: string
  /**
   * Förder-/Fordermaterial (12.10.2026): Lernende der bestätigten Gruppe vorgewählt (Benutzernamen, nur zusammen mit
   * `gruppeVorwahl`); `fuerDich` legt das Blatt bei ihnen in den Bereich „Für dich" des Fachordners.
   */
  einzelneVorwahl?: string[]
  fuerDich?: boolean
}): React.JSX.Element {
  const eigeneId = useArbeitsblatt((s) => s.docId)
  const quelleId = docId ?? eigeneId
  // Frist (optional) für „Meine Klassen" (06.10.2026)
  const [bis, setBis] = useState('')
  // „Planen …" (09.10.2026)
  const [plan, setPlan] = useState<PlanWahl>(planStart)
  // Harte Frist (09.10.2026): nur mit Haken, Vorgabe aus
  const [fristHart, setFristHart] = useState(false)
  const [titel, setTitel] = useState(ws.meta.title || ws.meta.topic || 'Arbeitsblatt')
  const [blatt, setBlatt] = useState(ws.sheets[0]?.id ?? '')
  const [gruppen, setGruppen] = useState<{ id: string; name: string; fach?: string }[]>([])
  const [gruppe, setGruppe] = useState<string | null>(gruppeVorwahl ?? null)
  const [mitglieder, setMitglieder] = useState<{ benutzer: string; name: string }[]>([])
  const [einzelne, setEinzelne] = useState<string[]>(einzelneVorwahl ?? [])
  const [gaeste, setGaeste] = useState(false)
  const [spitznamen, setSpitznamen] = useState(false)
  const [feedback, setFeedback] = useState(true)
  const [aufgabenFeedback, setAufgabenFeedback] = useState(true)
  /*
   * Einreichungen (03.11.2026, abgestimmt): mit „Feedback je Aufgabe" genügt EINE Einreichung als Abschluss (Rückmeldung
   * gibt es unterwegs je Aufgabe; eine zweite nach dem Lösungsblatt lädt eher zum Abschreiben ein), ohne es zwei. Von
   * Hand gewählt gilt die Wahl; das Feld steht nur im Expertenmodus.
   */
  const [rundenWahl, setRundenWahl] = useState<number | null>(null)
  // Rückmeldungen je Aufgabe (03.11.2026, Befund der Lehrkraft: „von 2 auf 4 erhöht, trotzdem nur 2× KI je Aufgabe" –
  // das Feld daneben waren die Einreichungen, die Zahl je Aufgabe stand fest auf 2)
  const [aufgabenRunden, setAufgabenRunden] = useState(3)
  const [stift, setStift] = useState(true)
  const [grossKlein, setGrossKlein] = useState(true)
  // Wörterbücher für die Lernenden (27.11.2026) – Vorgabe: keins, die Lehrkraft schaltet frei
  const [woerterbuecher, setWoerterbuecher] = useState<WoerterbuchId[]>([])
  // Korrekturrand (05.10.2026): Vorgabe an – digital steht dort das KI-Feedback, gedruckt bleibt er leer
  const [korrekturrand, setKorrekturrand] = useState(true)
  // Lösungsblatt nach dem ersten Einreichen (03.10.2026, Idee aus LearningView)
  const [loesungZeigen, setLoesungZeigen] = useState(true)
  // Schrittweise Freischaltung und Merkkästen am Ende (05.10.2026)
  const [schrittweise, setSchrittweise] = useState(false)
  // Escape Room (Etappe 6): Gruppen arbeiten live zusammen – jede Person am eigenen Gerät, gemeinsamer Stand
  // Gruppen live: die letzte Wahl der Lehrkraft gilt beim nächsten Escape Room wieder (18.12.2026)
  const [escGruppen, setEscGruppen] = useState(() => {
    try {
      return localStorage.getItem('schulapps.escapeGruppenLive') === '1'
    } catch {
      return false
    }
  })
  // Rollenspiel digital (18.12.2026): KI-Übungspartner – die letzte Wahl gilt beim nächsten Rollenspiel wieder
  const [rsKi, setRsKi] = useState(() => {
    try {
      return localStorage.getItem('schulapps.rollenspielKi') !== '0'
    } catch {
      return true
    }
  })
  const [merkAmEnde, setMerkAmEnde] = useState(false)
  const mitAufgabenFeedback = schrittweise || merkAmEnde || (feedback && aufgabenFeedback)
  const runden = rundenWahl ?? (mitAufgabenFeedback ? 1 : 2)
  const [laeuft, setLaeuft] = useState(false)
  const [liste, setListe] = useState<Freigegeben[]>([])
  const [qr, setQr] = useState<{ titel: string; code: string; link: string } | null>(null)
  const laden = (): void =>
    void holen<{ blaetter: Freigegeben[] }>('/server/blaetter').then(
      (d) => setListe(d.blaetter),
      () => setListe([])
    )
  useEffect(() => {
    void holen<{ gruppen: { id: string; name: string; fach?: string }[] }>('/server/lerngruppen').then(
      (d) => setGruppen(d.gruppen),
      () => setGruppen([])
    )
    laden()
  }, [])
  useEffect(() => {
    // Vorwahl der Förder-/Fordergruppe (12.10.2026) bleibt bei der vorgewählten Lerngruppe stehen
    setEinzelne(gruppe && gruppe === gruppeVorwahl && einzelneVorwahl?.length ? einzelneVorwahl : [])
    if (!gruppe) return setMitglieder([])
    void holen<{ mitglieder: { benutzer: string; name: string }[] }>(`/server/feedback/mitglieder?gruppe=${encodeURIComponent(gruppe)}`).then(
      (d) => setMitglieder(d.mitglieder),
      () => setMitglieder([])
    )
  }, [gruppe])
  const sheet = ws.sheets.find((s) => s.id === blatt) ?? ws.sheets[0]
  const aufgabenZahl = sheet ? sheet.blocks.filter((b) => b.type === 'task').length : 0

  const freigeben = async (): Promise<void> => {
    if (!sheet) return
    setLaeuft(true)
    try {
      // Diktat (26.11.2026): Vorlesestimme einmal beim Freigeben – nur, wenn sie fehlt oder der Text sich geändert hat
      let quelle = ws
      if (sheet.blocks.some((b) => b.type === 'diktat' && !tonAktuell(b))) {
        const stimme = useAppSettings.getState().settings.audio.voices.de ?? ''
        const t = await diktateVertonen(ws, sheet.id, stimme, useArbeitsblatt.getState().docId)
        quelle = t.ws
        if (t.fehler) notifyInfo(`Das Diktat ist ohne Vorlesestimme freigegeben (${t.fehler}). Du kannst es selbst vorlesen.`)
        // Nur die Aufnahme übernehmen – sonst nichts am gespeicherten Blatt ändern
        const toene = new Map(t.ws.sheets.flatMap((s) => s.blocks).flatMap((b) => (b.type === 'diktat' && b.ton ? [[b.id, b.ton] as const] : [])))
        if (t.vertont && quelleId)
          void legeArbeitsblattAb(quelleId, ws, (aktuell) => ({
            ...aktuell,
            sheets: aktuell.sheets.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.type === 'diktat' && toene.has(b.id) ? { ...b, ton: toene.get(b.id)! } : b)) }))
          }))
      }
      // Escape Room im Suchmodus: online in Kettenreihenfolge (das Schloss gibt die Rätsel nacheinander frei)
      quelle = escapeKettenfolge(quelle, sheet.id)
      const blatt = quelle.sheets.find((x) => x.id === sheet.id) ?? sheet
      // Fassung mit Korrekturrand nach Wahl; weicht sie vom Original ab oder fehlt die Messung, neu messen (wie im Editor)
      const fassung = korrekturrand === Boolean(quelle.meta.correctionMargin) ? quelle : { ...quelle, meta: { ...quelle.meta, correctionMargin: korrekturrand } }
      const plaene = fassung === ws && layouts.size ? layouts : await messeSeiten(fassung, logo, schoolName)
      // Schülerfassung: nur dieses Blatt, OHNE Lösungsteil
      const html0 = buildWorksheetHtml(fassung, plaene, { sheetIds: [sheet.id], includeKey: false, fuerLernende: true }, logo, schoolName)
      // Escape Room (17.12.2026): Rätsel nacheinander – Stufen im Blatt, Codes und Tipps nur auf dem Server
      const escape0 = istEscapeBlatt(blatt) ? escapeFreigabeDaten(blatt, ws.meta.subjectId) : null
      const escape = escape0 && !escape0.einzel && escGruppen ? { ...escape0, gruppen: true } : escape0
      if (istEscapeBlatt(sheet) && !escape) throw new Error('Mindestens ein Rätsel hat noch keinen Code – bitte im Editor ergänzen.')
      // Rollenspiel digital (18.12.2026): jede Person sieht nur ihre Rollenkarte – Karten und Steckbriefe bleiben am Server
      const rollenspiel = !escape && istRollenspielFreigabe(quelle, blatt) ? rollenspielFreigabeDaten(quelle, blatt, rsKi) : null
      const html = escape ? escapeStufenHtml(html0) : rollenspiel ? rollenspielMarkenHtml(html0, blatt) : html0
      const loesung = loesungZeigen
        ? loesungFuerLernende(buildWorksheetHtml(fassung, plaene, { sheetIds: [sheet.id], includeKey: false, keyOnly: true }, logo, schoolName))
        : ''
      const r = await senden<{ id: string; code?: string; link?: string }>('/server/blaetter/freigeben', {
        titel,
        html,
        // Escape Room: Hilfekarten gibt es am Schloss, nicht an der Aufgabe
        aufgaben: escape ? blattAufgaben(blatt).map(({ hilfekarten: _h, ...a }) => a) : blattAufgaben(sheet),
        ...(escape ? { escape } : {}),
        ...(rollenspiel ? { rollenspiel } : {}),
        rueckmeldung: blattRueckmeldung(ws, sheet, titel),
        fach: ws.meta.subjectLabel,
        thema: ws.meta.topic,
        // Lehrplan-Thema (25.10.2026): Fachordner der Lernenden ordnen danach zu
        ueberthema: ws.meta.ueberthema ?? ws.outline?.ueberthema ?? '',
        merk: blattMerkkaesten(sheet),
        ...(loesung ? { loesung } : {}),
        lerngruppeId: gruppe ?? '',
        schueler: einzelne,
        gaeste,
        spitznamen: gaeste && spitznamen,
        einstellungen: {
          feedback,
          // Schrittweise braucht das Urteil je Aufgabe
          aufgabenFeedback: schrittweise || merkAmEnde || (feedback && aufgabenFeedback),
          runden,
          aufgabenRunden,
          stift,
          // Groß-/Kleinschreibung automatisch (27.10.2026): Vorgabe an, nur das Abschalten wird gespeichert
          ...(grossKlein ? {} : { grossKlein: false }),
          ...(schrittweise ? { schrittweise: true } : {}),
          ...(merkAmEnde ? { merkAmEnde: true } : {}),
          ...(woerterbuecher.length ? { woerterbuecher } : {}),
          // „Für dich" im Fachordner (12.10.2026) – der Server setzt es nur bei Einzel-Freigabe
          ...(fuerDich && einzelne.length ? { fuerDich: true } : {}),
          ...(bis ? { bis: new Date(`${bis}T23:59:00`).getTime(), ...(fristHart ? { fristHart: true } : {}) } : {}),
          ...(quelleId ? { quelle: { docId: quelleId, sheetId: sheet.id } } : {})
        },
        ...planKoerper(plan)
      })
      planGeaendert()
      notifySuccess(planMeldung(plan, 'Arbeitsblatt') || 'Freigegeben – die Lernenden finden das Blatt im Schülerbereich unter „Arbeitsblätter“.')
      if (r.code && r.link) setQr({ titel, code: r.code, link: r.link })
      laden()
      freigegeben?.()
      // Ohne QR-Code ist hier nichts mehr zu tun
      if (ohneListe && !(r.code && r.link)) schliessen()
    } catch (e) {
      notifyError(e, 'Nicht freigegeben')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <Modal opened onClose={schliessen} title="Arbeitsblatt für Lernende freigeben" size="lg">
      <Stack>
        <Text size="sm" c="dimmed">
          Die Lernenden füllen das fertige Blatt am iPad oder PC direkt aus (tippen oder mit dem Stift), am Telefon als Liste. Lösungen bleiben auf dem Server.
          Alle Abgaben erscheinen in der Rückmeldungs-App unter „Lernende reichen selbst ein“.
        </Text>
        <TextInput label="Titel" value={titel} onChange={(e) => setTitel(e.currentTarget.value)} />
        {ws.sheets.length > 1 && (
          <Select
            label="Blatt"
            data={ws.sheets.map((s) => ({ value: s.id, label: s.label || s.id }))}
            value={blatt}
            onChange={(v) => v && setBlatt(v)}
            allowDeselect={false}
          />
        )}
        <Group align="end">
          <Select
            label="Lerngruppe"
            data={gruppenAuswahl(gruppen, ws.meta.subjectLabel)}
            value={gruppe}
            onChange={setGruppe}
            clearable
            placeholder="wählen …"
            w={220}
          />
          {/* Ohne Lerngruppe (10.12.2026): einzelne Lernende über alle Schülerkonten suchen und mehrere wählen */}
          {!gruppe && <EinzelneLernendeSuche style={{ flex: 1 }} value={einzelne} onChange={setEinzelne} />}
          {gruppe && (
            <MultiSelect
              style={{ flex: 1 }}
              label="Nur für einzelne Lernende"
              data={mitglieder.map((m) => ({ value: m.benutzer, label: m.name }))}
              value={einzelne}
              onChange={setEinzelne}
              searchable
              clearable
              placeholder="alle"
              data-blatt-einzelne
            />
          )}
        </Group>
        {fuerDich && (
          <Text size="xs" c="dimmed" data-blatt-fuer-dich={einzelne.length ? '' : undefined}>
            {einzelne.length
              ? 'Förder-/Fordermaterial: Nur die gewählten Lernenden sehen das Blatt – in ihrem Fachordner unter „Für dich“. Mitschüler sehen nicht, wer welches Blatt hat.'
              : 'Ohne Auswahl einzelner Lernender erscheint das Blatt bei allen unter „Arbeitsblätter“ (nicht unter „Für dich“).'}
          </Text>
        )}
        <Checkbox
          label={qrHakenText()}
          checked={gaeste}
          onChange={(e) => setGaeste(e.currentTarget.checked)}
          data-blatt-gaeste
        />
        <SpitznamenHaken qr={gaeste} wert={spitznamen} setze={setSpitznamen} />
        <Checkbox
          label="KI-Feedback nach dem Einreichen (Bogen wie in der Rückmeldungs-App)"
          checked={feedback}
          onChange={(e) => setFeedback(e.currentTarget.checked)}
          data-blatt-feedback
        />
        {feedback && (
          <Group pl="lg" align="end">
            <Checkbox
              label="Zusätzlich kurzes Feedback je Aufgabe (ohne die Lösung zu verraten)"
              checked={aufgabenFeedback}
              onChange={(e) => setAufgabenFeedback(e.currentTarget.checked)}
            />
            <NurExperte>
              <ZahlFeld
                label="Einreichungen je Person"
                description="Überarbeiten nach dem Gesamt-Feedback"
                min={1}
                max={5}
                value={runden}
                onChange={(v) => setRundenWahl(Number(v) || 1)}
                w={200}
                data-blatt-runden
              />
            </NurExperte>
          </Group>
        )}
        {mitAufgabenFeedback && (
          <ZahlFeld
            label="KI-Rückmeldungen je Aufgabe („Aufgabe prüfen“)"
            min={1}
            max={5}
            value={aufgabenRunden}
            onChange={(v) => setAufgabenRunden(Number(v) || 3)}
            w={300}
            ml="lg"
            data-blatt-aufgabenrunden
          />
        )}
        {/* Hinweis nur, wenn Handschrift wirklich an die KI geht: bei Rückmeldung oder Aufgaben-Feedback (26.10.2026) */}
        <Checkbox
          label={feedback || aufgabenFeedback || schrittweise || merkAmEnde ? 'Stift erlauben (Handschriftliches geht als Bild an die KI)' : 'Stift erlauben'}
          checked={stift}
          onChange={(e) => setStift(e.currentTarget.checked)}
        />
        <Checkbox
          label="Groß- und Kleinschreibung automatisch"
          description="Satzanfänge in Textfeldern werden beim Tippen großgeschrieben, auf dem iPad hilft zusätzlich die Tastatur. In Onlinetests ist das immer aus."
          checked={grossKlein}
          onChange={(e) => setGrossKlein(e.currentTarget.checked)}
          data-blatt-grossklein
        />
        <WoerterbuchWahl wert={woerterbuecher} setze={setWoerterbuecher} fachId={ws.meta.subjectId} />
        <TextInput
          type="date"
          label="Bearbeiten bis (optional)"
          description="Frist für die Lernenden – erscheint in „Meine Klassen“; danach meldet der Handlungsbedarf, wer noch nicht eingereicht hat."
          value={bis}
          onChange={(e) => setBis(e.currentTarget.value)}
          maw={260}
          data-blatt-frist
        />
        <KalenderHinweis wert={bis} richtung="vor" verschieben={setBis} />
        {bis && (
          <Checkbox
            label="Nach der Frist nur noch ansehen"
            description="Ohne Haken bleibt die Frist eine Erinnerung – die Lernenden können weiter abgeben."
            checked={fristHart}
            onChange={(e) => setFristHart(e.currentTarget.checked)}
            data-blatt-frist-hart
          />
        )}
        <Checkbox
          label="Korrekturrand"
          description="Rand neben den Schreiblinien – auf Ausdrucken leer für Korrekturen; digital stehen dort die KI-Kommentare. Das Original bleibt unverändert."
          checked={korrekturrand}
          onChange={(e) => setKorrekturrand(e.currentTarget.checked)}
          data-freigabe-korrekturrand
        />
        {sheet && istEscapeBlatt(sheet) && !escapeFreigabeDaten(sheet)?.einzel && (
          <Checkbox
            label="Gruppen arbeiten live zusammen"
            description="Jede Person am eigenen Gerät: Die Gruppe teilt den Stand, jede bearbeitet eigene Aufgaben, geöffnet wird erst, wenn alle denselben Code bestätigen. Gruppen bilden die Lernenden selbst per Code – oder du teilst sie unter „Freigegebene Blätter“ ein."
            checked={escGruppen}
            onChange={(e) => {
              const an = e.currentTarget.checked
              setEscGruppen(an)
              try {
                localStorage.setItem('schulapps.escapeGruppenLive', an ? '1' : '0')
              } catch {
                /* ohne Speicher: nur für diese Freigabe */
              }
            }}
            data-freigabe-escape-gruppen
          />
        )}
        {sheet && istRollenspielFreigabe(ws, sheet) && (
          <Checkbox
            label="KI-Übungspartner im Rollenspiel"
            description="Online sieht jede Person nur ihre eigene Rollenkarte; Gruppen bilden sich per Code und füllen Ergebnis-, Beobachtungs- und Textcheck-Bogen gemeinsam aus. Mit diesem Haken spielt die KI auf Wunsch eine andere Rolle als schriftlicher Übungspartner – mit festen Schutzregeln, das Gespräch wird nicht gespeichert."
            checked={rsKi}
            onChange={(e) => {
              const an = e.currentTarget.checked
              setRsKi(an)
              try {
                localStorage.setItem('schulapps.rollenspielKi', an ? '1' : '0')
              } catch {
                /* ohne Speicher: nur für diese Freigabe */
              }
            }}
            data-freigabe-rollenspiel-ki
          />
        )}
        <Checkbox
          label="Aufgaben schrittweise freischalten"
          description="Die nächste Aufgabe erscheint erst, wenn die vorige mindestens teilweise treffend gelöst ist (KI-Feedback je Aufgabe oder Freischaltung durch die Lehrkraft). Links neben jeder Aufgabe steht eine Ampel."
          checked={schrittweise}
          onChange={(e) => setSchrittweise(e.currentTarget.checked)}
          data-blatt-schrittweise
        />
        {aufgabenZahl > 0 && sheet && sheet.blocks.some((b) => b.type === 'infoBox') && (
          <Checkbox
            label="Merkkästen erst nach vollständiger Bearbeitung zeigen"
            description="Erst wenn alle Aufgaben mindestens teilweise treffend gelöst sind (Ampel gelb oder grün); Einreichen allein genügt nicht."
            checked={merkAmEnde}
            onChange={(e) => setMerkAmEnde(e.currentTarget.checked)}
            data-blatt-merk-am-ende
          />
        )}
        <Checkbox
          label="Lösungsblatt nach dem ersten Einreichen zeigen"
          description={istEscapeBlatt(sheet) ? 'Beim Escape Room erst, wenn das letzte Schloss offen ist – vorher stünden dort alle Codes.' : undefined}
          checked={loesungZeigen}
          onChange={(e) => setLoesungZeigen(e.currentTarget.checked)}
          data-blatt-loesung
        />
        {aufgabenZahl === 0 && <Alert color="orange">Dieses Blatt hat keine Aufgaben zum Ausfüllen.</Alert>}
        <FreigabePlanen wert={plan} aendern={setPlan} />
        {/* Am Telefon bleibt der Knopf unten am Blatt stehen (touch.css `dialog-fuss`, 09.10.2026) */}
        <Group justify="flex-end" className="dialog-fuss">
          <Button loading={laeuft} disabled={(!gruppe && !gaeste && !einzelne.length) || !aufgabenZahl || !titel.trim()} onClick={() => void freigeben()} data-blatt-freigeben>
            {planKnopf(plan, 'Freigeben')}
          </Button>
        </Group>
        {!ohneListe && liste.length > 0 && (
          <Stack gap={6} mt="sm">
            <Text fw={600} size="sm">
              Bisher freigegeben
            </Text>
            {liste.map((f) => (
              <Group key={f.id} justify="space-between" wrap="nowrap">
                <div>
                  <Text size="sm" fw={600}>
                    {f.titel} <GeplantMarke ab={f.geplantAb} />{' '}
                    {f.status !== 'offen' && (
                      <Badge size="xs" color="gray">
                        beendet
                      </Badge>
                    )}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {[
                      f.lerngruppe ? (f.schueler ? `${f.lerngruppe} (${f.schueler} ausgewählt)` : f.lerngruppe) : f.schueler ? `${f.schueler} einzelne Lernende` : '',
                      (f.code && (f.iserv ? (f.spitznamen ? 'QR: IServ oder Spitzname' : 'QR: nur mit IServ') : 'Gäste per QR')),
                      `${f.begonnen} begonnen`,
                      `${f.abgaben} eingereicht`
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </div>
                <Group gap={4} wrap="nowrap">
                  {f.code && f.link && (
                    <Button
                      size="xs"
                      variant="subtle"
                      leftSection={<IconQrcode size={14} />}
                      onClick={() => setQr({ titel: f.titel, code: f.code!, link: f.link! })}
                    >
                      QR-Code
                    </Button>
                  )}
                  <Button
                    size="xs"
                    variant="subtle"
                    color="gray"
                    onClick={() =>
                      void senden(`/server/blaetter/${f.id}/status`, { status: f.status === 'offen' ? 'beendet' : 'offen' }).then(laden, (e: unknown) =>
                        notifyError(e)
                      )
                    }
                  >
                    {f.status === 'offen' ? 'Beenden' : 'Wieder öffnen'}
                  </Button>
                </Group>
              </Group>
            ))}
          </Stack>
        )}
      </Stack>
      {qr && (
        <Modal opened onClose={() => (setQr(null), ohneListe && schliessen())} title={qr.titel} size="lg">
          <Zugang code={qr.code} link={qr.link} />
        </Modal>
      )}
    </Modal>
  )
}
