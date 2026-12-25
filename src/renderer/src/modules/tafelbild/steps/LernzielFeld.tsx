import { Button, Group, Stack, Text, Textarea, Tooltip } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'
import { LernzielVorschlaege } from '../../../shared/components/LernzielVorschlaege'
import { ladeKcKandidaten, zieleSammeln } from '../../../shared/lernzielPaket'
import { useRef, useState } from 'react'
import { notifyError } from '../../../shared/util'
import { materialFuer } from '../auftrag'
import { lernzielAnfrage, lernzieleAus, lernzielEntfernen, lernzielGewaehlt, lernzielOperatoren, lernzielUebernehmen, lernzielZeilen, type LernzielVorschlag } from '../lernziele'
import type { TafelbildMeta } from '../model'

/**
 * Lernziele des Tafelbilds (Wunsch 30.09.2026): Feld wie im Arbeitsblatt, dazu „Lernziele vorschlagen
 * (KI)" – vier operatorisierte Ziele (Operatoren der Landesliste, gemischte AFB), seit 22.12.2026 gleich im Feld.
 * Ein Klick auf ein Kärtchen nimmt das Ziel heraus, ein zweiter wieder hinein.
 */
export default function LernzielFeld({ meta, onChange, kiDa }: { meta: TafelbildMeta; onChange: (lernziel: string) => void; kiDa: boolean }): React.JSX.Element {
  const [vorschlaege, setVorschlaege] = useState<{ fuer: string; liste: LernzielVorschlag[] }>({ fuer: '', liste: [] })
  const [laeuft, setLaeuft] = useState(false)
  const material = materialFuer(meta).texte
  // Vorschläge gelten für die Lerngruppe und das Thema, zu denen sie entstanden
  const schluessel = `${meta.subjectId}|${meta.grade}|${meta.stateId}|${meta.schoolTypeId}|${meta.thema.trim()}`
  const liste = vorschlaege.fuer === schluessel ? vorschlaege.liste : []
  const grundlage = Boolean(meta.thema.trim() || material.length)
  const gewaehlt = lernzielZeilen(meta.lernziel)

  // Stand des Felds nach der Anfrage (die Lehrkraft kann währenddessen weitergeschrieben haben)
  const feldRef = useRef(meta.lernziel)
  feldRef.current = meta.lernziel

  /** Vier Ziele (22.12.2026), gleich ins Feld angehängt; die Kärtchen nehmen einzelne heraus oder wieder hinein */
  const vorschlagen = async (): Promise<void> => {
    setLaeuft(true)
    try {
      const { operatoren } = lernzielOperatoren(meta)
      // Lehrplan-Einträge des Landes zum Thema (21.12.2026): jedes Ziel stützt sich auf einen davon
      const kandidaten = await ladeKcKandidaten({
        stateId: meta.stateId,
        fachId: meta.subjectId,
        schoolTypeId: meta.schoolTypeId,
        grade: meta.grade,
        thema: meta.thema.trim() || material.map((x) => x.name).join(' '),
        fachName: meta.subjectLabel
      }, (r) => window.api.ai.structured<unknown>(r)).catch(() => [])
      const neu = await zieleSammeln(
        async (schon, fehlend) =>
          lernzieleAus(await window.api.ai.structured<unknown>(lernzielAnfrage(meta, material, schon, kandidaten, fehlend)), operatoren, kandidaten, fehlend),
        [...gewaehlt, ...liste.map((v) => v.text)]
      )
      if (!neu.length) throw new Error('Die KI hat keine passenden Lernziele geliefert.')
      setVorschlaege({ fuer: schluessel, liste: [...liste, ...neu] })
      onChange(neu.reduce((feld, v) => lernzielUebernehmen(feld, v), feldRef.current))
    } catch (e) {
      notifyError(e, 'Lernziele konnten nicht vorgeschlagen werden')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <Stack gap={6} data-tb-lernziele>
      <Textarea
        label="Lernziele (optional)"
        description="Ein Lernziel je Zeile – sie steuern Aufbau, Merksatz und Prüfung des Tafelbilds."
        placeholder="Die Schülerinnen und Schüler … (z. B. die Ursachen der Hyperinflation 1923 erläutern)"
        autosize
        minRows={2}
        value={meta.lernziel}
        onChange={(e) => onChange(e.currentTarget.value)}
        data-tb-lernziel
      />
      <Group gap="xs">
        <Tooltip label={!kiDa ? 'Ohne KI-Zugang nicht verfügbar' : grundlage ? 'Vier Ziele zu Fach, Jahrgang, Land, Schulform, Thema und Material – kommen gleich ins Feld' : 'Zuerst Thema oder Material angeben'}>
          <Button
            size="compact-sm"
            variant="light"
            leftSection={<IconSparkles size={14} />}
            loading={laeuft}
            disabled={!kiDa || !grundlage}
            onClick={() => void vorschlagen()}
            data-tb-lernziele-vorschlagen
          >
            Lernziele vorschlagen (KI)
          </Button>
        </Tooltip>
        {liste.length > 0 && (
          <Text size="xs" c="dimmed">
            Die Vorschläge stehen im Feld. Antippen nimmt ein Ziel heraus, nochmals antippen wieder hinein.
          </Text>
        )}
      </Group>
      <LernzielVorschlaege
        liste={liste}
        gewaehlt={(v) => lernzielGewaehlt(meta.lernziel, v)}
        umschalten={(v) => onChange(lernzielGewaehlt(meta.lernziel, v) ? lernzielEntfernen(meta.lernziel, v) : lernzielUebernehmen(meta.lernziel, v))}
      />
    </Stack>
  )
}
