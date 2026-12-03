import { Badge, Button, Container, ScrollArea } from '@mantine/core'
import { IconFilePlus, IconFolderOpen } from '@tabler/icons-react'
import type { SavedGrammarTestMeta } from '@shared/types'
import { notifyError } from '../../../shared/util'
import { useMemo } from 'react'
import { BibliothekKopf, BibliothekLeer, useBibliothek } from '../../../shared/components/Bibliothek'
import { Explorer } from '../../../shared/components/explorer/Explorer'
import { nurListe } from '../../../shell/materialien'
import { openSavedTest } from '../library'
import { useGrammatiktest } from '../store'

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Übersicht der gespeicherten Grammatiktests: Fach › Themenbereich (Paket 10b,
 * shared/components/Themenbereiche.tsx); mit Suche eine flache Trefferliste. Verhalten (Suche, Umbenennen, Kopie, Löschen) aus shared/components/Bibliothek.
 */
export default function TestLibrary({
  onNew,
  onNeuImBereich,
  onOpenFile,
  onOpened,
  zurueck,
  onZurueck
}: {
  onNew: () => void
  /** Neu anlegen und die Kennung liefern („Neu in diesem Bereich") */
  onNeuImBereich: () => Promise<string>
  /** Eine Datei des Programms öffnen (27.09.2026) */
  onOpenFile: () => void
  onOpened: () => void
  /** Name des offenen Tests – dann gibt es „Zurück zu …" */
  zurueck: string | null
  onZurueck: () => void
}): React.JSX.Element {
  const docId = useGrammatiktest((s) => s.docId)
  const bib = useBibliothek<SavedGrammarTestMeta>(window.api.grammarTests, {
    offeneId: () => useGrammatiktest.getState().docId,
    umbenannt: (meta) => useGrammatiktest.getState().markSaved(meta.id, meta.updatedAt, meta.name),
    geloescht: () => useGrammatiktest.getState().forgetSaved(),
    moduleId: 'grammatiktest'
  })
  const tests = bib.eintraege ?? []
  const treffer = bib.treffer((t) => [t.topics, t.subjectLabel, `Klasse ${t.grade}`, t.grade])
  const suche = bib.suche.trim() !== ''
  const eigene = useMemo(() => nurListe({ grammarTests: bib.eintraege ?? [] }), [bib.eintraege])
  const nachId = useMemo(() => new Map(tests.map((x) => [x.id, x])), [tests])

  const oeffnen = (id: string): void => {
    if (id === docId && zurueck !== null) return onZurueck()
    openSavedTest(id).then(onOpened).catch(notifyError)
  }

  // Explorer (03.12.2026): Kennzeichen und Kurzinfo je Eintrag
  const kennzeichen = (t: SavedGrammarTestMeta): React.ReactNode => (
    <>
          <Badge variant="light">Klasse {t.grade}</Badge>
          {/* Entwürfe werden ab dem ersten Schritt gesichert – noch ohne Aufgaben */}
          {t.taskCount === 0 && (
            <Badge variant="light" color="gray">
              Entwurf
            </Badge>
          )}
          {t.graded ? (
            <Badge variant="light" color="grape">
              benotet
            </Badge>
          ) : (
            <Badge variant="outline" color="gray">
              ohne Note
            </Badge>
          )}
        </>
  )
  const info = (t: SavedGrammarTestMeta): string =>
    [
        suche ? t.subjectLabel : '',
        t.topics || 'ohne Form',
        `${t.taskCount} ${t.taskCount === 1 ? 'Aufgabe' : 'Aufgaben'}`,
        `${t.points} Punkte`,
        `${t.minutes} Minuten`,
        dateFormat.format(new Date(t.updatedAt))
      ]
        .filter(Boolean)
        .join(' · ')

  return (
    <ScrollArea h="100%">
      <Container size="xl" py="lg">
        <BibliothekKopf
          titel="Meine Grammatiktests"
          untertitel={tests.length === 1 ? 'Ein gespeicherter Test' : `${tests.length} gespeicherte Tests`}
          zurueck={zurueck}
          onZurueck={onZurueck}
          suche={bib.suche}
          onSuche={bib.setSuche}
          suchHinweis="Name, Form, Fach, Klasse"
          reihe={bib.reihe}
        >
          <Button variant="default" leftSection={<IconFolderOpen size={16} />} onClick={onOpenFile}>
            Datei öffnen …
          </Button>
          <Button leftSection={<IconFilePlus size={16} />} onClick={onNew}>
            Neuer Test
          </Button>
        </BibliothekKopf>

        {bib.eintraege && !suche && treffer.length === 0 && (
          <BibliothekLeer ausgeblendet={bib.reihe.anzahl} leer={tests.length === 0} text="Noch kein Grammatiktest gespeichert. Neue Tests werden automatisch gesichert." />
        )}

        <Explorer<SavedGrammarTestMeta>
          moduleId="grammatiktest"
          artPlural="Grammatiktests"
          eigene={eigene}
          treffer={suche ? nurListe({ grammarTests: treffer }) : null}
          onNeu={onNeuImBereich}
          eigen={{
            bib,
            nachId,
            oeffnen: (id) => oeffnen(id),
            offenId: zurueck !== null ? docId : null,
            kennzeichen,
            info
          }}
        />
      </Container>
    </ScrollArea>
  )
}
