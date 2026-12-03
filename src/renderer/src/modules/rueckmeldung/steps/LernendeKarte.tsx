/**
 * „Lernende reichen selbst ein" (02.10.2026, nur mit dem Schul-Apps-Server; Server:
 * src/server/schuelerfeedback.ts).
 *
 * Die Lehrkraft gibt diese Rückmeldung (Aufgabe, Erwartung, Formen) für eine Lerngruppe frei.
 * Die Lernenden schreiben im Schülerbereich, fordern Feedback an, überarbeiten und fordern
 * erneut an (so oft, wie die Lehrkraft erlaubt). Mit „Abgaben holen" landen die jeweils neuesten
 * Fassungen samt Bogen hier als Abgaben – zum Durchsehen, Bearbeiten und Ausgeben wie immer.
 *
 * Etappe 4 (02.10.2026): an die ganze Lerngruppe ODER an einzelne Lernende; auf Wunsch Gäste per
 * QR-Code und Namen (solange IServ nicht eingerichtet ist). KI: Zugang der Lehrkraft, auch Abo.
 */
import { NurExperte } from '../../../shared/components/NurExperte'
import { Alert, Badge, Button, Checkbox, Group, Modal, MultiSelect, Select, Stack, Text } from '@mantine/core'
import { IconDownload, IconQrcode, IconSend } from '@tabler/icons-react'
import { Zugang } from '../../onlinetest/OnlinetestModule'
import { useCallback, useEffect, useState } from 'react'
import type { Abgabe, Bogen, Rueckmeldung } from '../model/types'
import { aufServer, qrHakenText } from '../../../shared/plattform'
import { holen, senden } from '../../onlinetest/serverApi'
import { notifyError, notifySuccess } from '../../../shared/util'
import { newId } from '../../vokabeltest/model/random'
import FreigabePlanen, { GeplantMarke, planBis, planGeaendert, planKnopf, planKoerper, planMeldung, planStart, type PlanWahl } from '../../../shared/components/FreigabePlanen'
import { gruppenAuswahl } from '../../../shared/lerngruppenWahl'
import ZahlFeld from '../../../shared/components/ZahlFeld'
import { SpitznamenHaken } from '../../../shared/components/SpitznamenHaken'

interface FreigabeListe {
  id: string
  titel: string
  status: string
  runden: number
  lerngruppe: string
  abgaben: number
  /** Zahl ausgewählter Lernender (0 = ganze Lerngruppe) */
  schueler?: number
  code?: string
  link?: string
  /** QR mit Spitznamen-Gästen (03.12.2026) bzw. IServ eingerichtet */
  spitznamen?: boolean
  iserv?: boolean
  /** Geplante Freischaltung (09.10.2026) */
  geplantAb?: number | null
  /** Abgaben mit Anweisungen an die KI (22.10.2026, KI-Sicherheitsprüfung) – bitte selbst prüfen */
  kiHinweise?: number
}

export default function LernendeKarte({
  r,
  docId,
  update
}: {
  r: Rueckmeldung
  /** Kennung dieser Rückmeldung – die Liste zeigt nur ihre Freigaben (23.10.2026) */
  docId: string
  update: (fn: (d: Rueckmeldung) => void) => void
}): React.JSX.Element | null {
  const [gruppen, setGruppen] = useState<{ id: string; name: string; fach?: string }[]>([])
  const [liste, setListe] = useState<FreigabeListe[]>([])
  // „Planen …" und Ende (09.10.2026)
  const [plan, setPlan] = useState<PlanWahl>(planStart)
  const [gruppe, setGruppe] = useState<string | null>(null)
  const [runden, setRunden] = useState(2)
  const [mitglieder, setMitglieder] = useState<{ benutzer: string; name: string }[]>([])
  const [einzelne, setEinzelne] = useState<string[]>([])
  const [gaeste, setGaeste] = useState(false)
  const [spitznamen, setSpitznamen] = useState(false)
  const [qr, setQr] = useState<{ titel: string; code: string; link: string } | null>(null)
  useEffect(() => {
    setEinzelne([])
    if (!gruppe) return setMitglieder([])
    void holen<{ mitglieder: { benutzer: string; name: string }[] }>(`/server/feedback/mitglieder?gruppe=${encodeURIComponent(gruppe)}`).then(
      (d) => setMitglieder(d.mitglieder),
      () => setMitglieder([])
    )
  }, [gruppe])
  const laden = useCallback(() => {
    void holen<{ freigaben: FreigabeListe[] }>(`/server/feedback?rueckmeldung=${encodeURIComponent(docId)}`).then(
      (d) => setListe(d.freigaben),
      () => setListe([])
    )
  }, [docId])
  useEffect(() => {
    if (!aufServer()) return
    void holen<{ gruppen: { id: string; name: string; fach?: string }[] }>('/server/lerngruppen').then(
      (d) => setGruppen(d.gruppen),
      () => setGruppen([])
    )
    laden()
  }, [laden])
  if (!aufServer()) return null

  const freigeben = async (): Promise<void> => {
    try {
      const titel = r.meta.title || r.grundlage.titel
      const neu = await senden<{ id: string; code?: string; link?: string }>('/server/feedback/freigeben', {
        rueckmeldung: r,
        rueckmeldungId: docId,
        lerngruppeId: gruppe ?? '',
        schueler: einzelne,
        gaeste,
        spitznamen: gaeste && spitznamen,
        runden,
        titel,
        ...(planBis(plan) ? { bis: planBis(plan) } : {}),
        ...planKoerper(plan)
      })
      planGeaendert()
      notifySuccess(planMeldung(plan, 'Schreibaufgabe') || 'Freigegeben – die Lernenden finden die Aufgabe im Schülerbereich unter „Rückmeldung“.')
      if (neu.code && neu.link) setQr({ titel: titel || 'Aufgabe', code: neu.code, link: neu.link })
      laden()
    } catch (e) {
      notifyError(e)
    }
  }

  const abholen = async (id: string): Promise<void> => {
    try {
      const d = await holen<{
        abgaben: { name: string; benutzer: string; kiHinweis?: boolean; fassungen: { nr: number; text: string; bogen?: Bogen; bilder?: string[] }[] }[]
      }>(
        `/server/feedback/${id}`
      )
      let neu = 0
      update((doc) => {
        for (const a of d.abgaben) {
          const letzte = a.fassungen[a.fassungen.length - 1]
          if (!letzte) continue
          const kennung = `online:${id}:${a.benutzer}`
          const vorhanden = doc.abgaben.find((x) => x.dateiname === kennung)
          // Arbeitsblatt mit Stift: Seitenbilder (Blatt + Einträge) als Scans dazu
          const daten: Partial<Abgabe> = {
            text: letzte.text,
            ...(letzte.bogen ? { bogen: letzte.bogen } : {}),
            ...(letzte.bilder?.length ? { scans: letzte.bilder } : {})
          }
          if (vorhanden) Object.assign(vorhanden, daten)
          else {
            const nr = Math.max(0, ...doc.abgaben.map((x) => Number(/^S(\d+)$/.exec(x.kuerzel)?.[1] ?? 0))) + 1
            doc.abgaben.push({
              id: newId(),
              kuerzel: `S${nr}`,
              name: a.name || a.benutzer,
              dateiname: kennung,
              text: letzte.text,
              bilder: [],
              ...(letzte.bogen ? { bogen: letzte.bogen } : {}),
              ...(letzte.bilder?.length ? { scans: letzte.bilder } : {})
            })
            neu++
          }
        }
      })
      // Anweisungen an die KI (22.10.2026): die Lehrkraft sieht, wessen Abgabe sie selbst prüfen sollte
      const auffaellig = d.abgaben.filter((a) => a.kiHinweis).map((a) => a.name || a.benutzer)
      notifySuccess(
        `${d.abgaben.length} Abgabe${d.abgaben.length === 1 ? '' : 'n'} geholt (${neu} neu, jeweils die neueste Fassung).` +
          (auffaellig.length ? ` Antwort enthält Anweisungen an die KI – bitte selbst prüfen: ${auffaellig.join(', ')}.` : '')
      )
    } catch (e) {
      notifyError(e)
    }
  }

  return (
    // Ohne eigenen Rahmen und Titel (23.10.2026): steht unter der Kachel „Lernende reichen online ein" (AbgabenSchritt.tsx)
    <div data-lernende-karte>
      <Text size="sm" c="dimmed" mb="sm">
        Die Lernenden schreiben ihre Lösung im Schülerbereich und bekommen sofort Feedback – ohne Notenvorschlag. Danach können sie überarbeiten und erneut
        Feedback anfordern. Die Anfragen laufen über den KI-Zugang der Lehrkraft (Schlüssel oder Abo), ohne Namen.
      </Text>
      <Stack mb="sm">
        <FreigabePlanen wert={plan} aendern={setPlan} mitEnde endeText="Danach lässt sich die Aufgabe nur noch ansehen – keine neuen Fassungen." />
      </Stack>
      <Group align="end" mb="md">
        <Select
          label="Lerngruppe"
          data={gruppenAuswahl(gruppen)}
          value={gruppe}
          onChange={setGruppe}
          clearable
          placeholder={gruppen.length ? 'wählen …' : 'in „Meine Klassen“ anlegen'}
          w={220}
        />
        <NurExperte>
          <ZahlFeld label="Feedback-Runden je Person" min={1} max={10} value={runden} onChange={(v) => setRunden(Number(v) || 2)} w={180} />
        </NurExperte>
        <Button
          leftSection={<IconSend size={16} />}
          disabled={(!gruppe && !gaeste) || !r.grundlage.aufgaben.trim()}
          onClick={() => void freigeben()}
          data-feedback-freigeben
        >
          {planKnopf(plan, 'Freigeben')}
        </Button>
      </Group>
      <NurExperte>
        {gruppe && (
          <MultiSelect
            mb="sm"
            label="Nur für einzelne Lernende"
            description="Leer lassen = die ganze Lerngruppe."
            data={mitglieder.map((m) => ({ value: m.benutzer, label: m.name }))}
            value={einzelne}
            onChange={setEinzelne}
            searchable
            clearable
            placeholder={mitglieder.length ? 'alle' : 'noch niemand in der Lerngruppe'}
            data-einzelne
          />
        )}
      </NurExperte>
      <NurExperte geaendert={gaeste && 'Gäste'}>
        <Checkbox
          mb="md"
          label={qrHakenText()}
          description="Die Lernenden scannen den QR-Code und geben Vorname + Anfangsbuchstaben ein. Lernende mit Konto kommen über denselben Code direkt hinein."
          checked={gaeste}
          onChange={(e) => setGaeste(e.currentTarget.checked)}
          data-feedback-gaeste
        />
        <SpitznamenHaken qr={gaeste} wert={spitznamen} setze={setSpitznamen} />
      </NurExperte>
      {!r.grundlage.aufgaben.trim() && (
        <Alert color="orange" mb="sm">
          Zuerst die Aufgabenstellung eintragen – sie sehen die Lernenden.
        </Alert>
      )}
      <Stack gap={6}>
        {liste.map((f) => (
          <Group key={f.id} justify="space-between">
            <div>
              <Text size="sm" fw={600}>
                {f.titel} <GeplantMarke ab={f.geplantAb} />
              </Text>
              <Text size="xs" c="dimmed">
                {[f.lerngruppe && (f.schueler ? `${f.lerngruppe} (${f.schueler} ausgewählt)` : f.lerngruppe), (f.code && (f.iserv ? (f.spitznamen ? 'QR: IServ oder Spitzname' : 'QR: nur mit IServ') : 'Gäste per QR'))]
                  .filter(Boolean)
                  .join(' · ')}{' '}
                · {f.runden} Runden · {f.abgaben} Abgabe{f.abgaben === 1 ? '' : 'n'}{' '}
                {(f.kiHinweise ?? 0) > 0 && (
                  <Badge size="xs" color="orange" variant="light" data-ki-hinweis>
                    {f.kiHinweise === 1 ? 'Eine Antwort enthält' : `${f.kiHinweise} Antworten enthalten`} Anweisungen an die KI – bitte selbst prüfen
                  </Badge>
                )}{' '}
                {f.status !== 'offen' && (
                  <Badge size="xs" color="gray">
                    beendet
                  </Badge>
                )}
              </Text>
            </div>
            <Group gap={4}>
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
              <Button size="xs" variant="light" leftSection={<IconDownload size={14} />} onClick={() => void abholen(f.id)}>
                Abgaben holen
              </Button>
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                onClick={() =>
                  void senden(`/server/feedback/${f.id}/status`, { status: f.status === 'offen' ? 'beendet' : 'offen' }).then(laden, (e: unknown) =>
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
      {qr && (
        <Modal opened onClose={() => setQr(null)} title={qr.titel} size="lg">
          <Zugang code={qr.code} link={qr.link} />
        </Modal>
      )}
    </div>
  )
}
