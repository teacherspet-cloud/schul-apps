import { Badge, Box, Button, Container, ScrollArea } from '@mantine/core'
import { IconChalkboard, IconFilePlus, IconFolderOpen } from '@tabler/icons-react'
import { useEffect, useMemo, useRef } from 'react'
import { Explorer } from '../../../shared/components/explorer/Explorer'
import { ReiheMarke } from '../../../shared/reiheZuordnung'
import { nurListe } from '../../../shell/materialien'
import type { SavedWorksheetMeta } from '@shared/types'
import { notifyError } from '../../../shared/util'
import { openSavedWorksheet, vorschauenNachtragen } from '../library'
import { useArbeitsblatt } from '../store'
import { BibliothekKopf, BibliothekLeer, useBibliothek } from '../../../shared/components/Bibliothek'

/**
 * Startseite des Arbeitsblatt-Programms: gespeicherte Blätter nach Fach › Themenbereich
 * (Paket 10b, shared/components/Themenbereiche.tsx), der Jahrgang als Filter oben. Mit Suche
 * statt der Ordner eine flache Trefferliste über alle Fächer.
 *
 * Bis Paket 10b gab es hier Ordner „nach Jahrgang" oder „nach Thema" – die Themenordner
 * entstanden aus dem wörtlichen Themen-Text und zersplitterten: „Fotosynthese" und
 * „Photosynthese – Versuch" lagen in zwei Ordnern mit je einem Blatt.
 * Verhalten (Suche, Umbenennen, Kopie, Löschen) aus shared/components/Bibliothek.
 */
export default function WorksheetLibrary({
  onNew,
  onNeuImBereich,
  onOpenFile,
  onOpened,
  zurueck,
  onZurueck
}: {
  onNew: () => void
  /** Neues Blatt anlegen und seine Kennung liefern („Neu in diesem Bereich") */
  onNeuImBereich: () => Promise<string>
  onOpenFile: () => void
  onOpened: () => void
  /** Name des offenen Blattes – dann gibt es „Zurück zu …" */
  zurueck: string | null
  onZurueck: () => void
}): React.JSX.Element {
  const docId = useArbeitsblatt((s) => s.docId)
  const bib = useBibliothek<SavedWorksheetMeta>(window.api.sheets, {
    offeneId: () => useArbeitsblatt.getState().docId,
    // Ist das Blatt gerade offen, übernimmt es den Namen – sonst schriebe die nächste Sicherung den alten zurück
    umbenannt: (meta) => useArbeitsblatt.getState().markSaved(meta.id, meta.updatedAt, meta.name),
    // Das offene Blatt darf nicht weiter auf den gelöschten Eintrag zeigen – sonst legte die
    // nächste Sicherung ihn unter derselben Kennung stillschweigend wieder an
    geloescht: () => useArbeitsblatt.getState().forgetSaved(),
    moduleId: 'arbeitsblatt'
  })
  // Fehlende Vorschaubilder nachtragen (Blätter, die ohne offenen Editor fertig wurden) – einmal je Öffnen
  const nachgetragen = useRef(false)
  useEffect(() => {
    if (!bib.eintraege || nachgetragen.current) return
    nachgetragen.current = true
    void vorschauenNachtragen(bib.eintraege).then((etwas) => etwas && bib.neuLaden())
  }, [bib.eintraege, bib])
  const sheets = useMemo(() => bib.eintraege ?? [], [bib.eintraege])
  const suche = bib.suche.trim()
  const treffer = bib.treffer((s) => [s.topic, s.subjectLabel, `Klasse ${s.grade}`, s.grade, s.schoolTypeName])
  const eigene = useMemo(() => nurListe({ sheets }), [sheets])
  const nachId = useMemo(() => new Map(sheets.map((s) => [s.id, s])), [sheets])

  const open = async (id: string): Promise<void> => {
    if (id === docId && zurueck !== null) return onZurueck()
    try {
      await openSavedWorksheet(id)
      onOpened()
    } catch (e) {
      notifyError(e, 'Arbeitsblatt konnte nicht geöffnet werden')
    }
  }

  // Explorer (03.12.2026): Ordnerbaum links, Inhalt rechts; Blätter als große Symbole mit Vorschaubild oder als Liste
  const kennzeichen = (s: SavedWorksheetMeta): React.ReactNode => (
    <>
      {s.sheetCount === 0 && (
        <Badge size="xs" variant="light" color="gray">
          Entwurf
        </Badge>
      )}
      {s.sheetCount > 1 && (
        <Badge size="xs" variant="light">
          {s.sheetCount} Niveaustufen
        </Badge>
      )}
      {s.hasBoard && (
        <Badge size="xs" variant="light" leftSection={<IconChalkboard size={11} />}>
          Tafelbild
        </Badge>
      )}
      {bib.reihe.verweis(s.id) && <ReiheMarke verweis={bib.reihe.verweis(s.id)!} size="xs" />}
    </>
  )

  return (
    <ScrollArea h="100%">
      <Container size="xl" py="lg">
        <BibliothekKopf
          titel="Meine Arbeitsblätter"
          untertitel={`${sheets.length} gespeicherte Arbeitsblätter – automatisch gesichert und hier weiter bearbeitbar.`}
          zurueck={zurueck}
          onZurueck={onZurueck}
          suche={bib.suche}
          onSuche={bib.setSuche}
          suchHinweis="Name, Thema, Fach, Klasse"
          reihe={bib.reihe}
        >
          <Button variant="default" leftSection={<IconFolderOpen size={16} />} onClick={onOpenFile}>
            Datei öffnen …
          </Button>
          <Button leftSection={<IconFilePlus size={16} />} onClick={onNew}>
            Neues Arbeitsblatt
          </Button>
        </BibliothekKopf>

        {bib.eintraege && sheets.length === 0 && !suche && (
          <BibliothekLeer
            ausgeblendet={bib.reihe.anzahl}
            leer
            text="Noch keine Arbeitsblätter gespeichert. Neue Blätter werden ab dem ersten Schritt automatisch gesichert."
          />
        )}

        <Explorer<SavedWorksheetMeta>
          moduleId="arbeitsblatt"
          artPlural="Arbeitsblätter"
          eigene={eigene}
          treffer={suche ? nurListe({ sheets: treffer }) : null}
          ansichtVorgabe="symbole"
          onNeu={onNeuImBereich}
          eigen={{
            bib,
            nachId,
            oeffnen: (id) => void open(id),
            offenId: zurueck !== null ? docId : null,
            kennzeichen,
            vorschau: (s) => s.thumb
          }}
        />

        <Box h="lg" />
      </Container>
    </ScrollArea>
  )
}
