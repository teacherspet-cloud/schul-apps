/**
 * Bild eines digitalen Arbeitsblatts bildschirmfüllend (25.10.2026, Wunsch der Lehrkraft): Lernende vergrößern ein Bild,
 * markieren und beschriften es mit denselben Werkzeugen wie auf dem Blatt (Stift, Textmarker, Radierer, Text, Linie,
 * Formen). Die Markierungen gehören zur Abgabe: Tinte als PNG unter `tinte["bild:<id>"]`, Kästchen und Linien als
 * Objekte auf einer eigenen „Seite" je Bild (shared/blattBilder.ts BILD_SEITE + Nummer) – die Lehrkraft sieht sie in
 * der Abgabe (dieselbe Ansicht, nur ansehen) und auf den Seitenbildern für die KI (druck.ts).
 *
 * Stift und Textmarker sind am Bild immer erlaubt – auch wenn der Stift auf dem Blatt nicht freigegeben ist: Markieren
 * ist hier der Zweck, nicht das Beantworten.
 *
 * Die Zeichenfläche hat eine feste logische Breite (1000 px) und wird mit `transform: scale` auf den Bildschirm
 * gebracht – so passen gespeicherte Striche auf jedem Gerät. Schließen: Knopf, Esc oder Tipp auf den dunklen Rand.
 */
import { ActionIcon, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { IconX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { BILD_SEITE } from '@shared/blattBilder'
import { objekteSvg, type BlattObjekt, type FormArt } from '@shared/blattObjekte'
import { ObjektEbene, Werkzeugleiste, type Vorgaben, type VorgabeArt, type Werkzeug } from './blattWerkzeuge'
import type { Stil } from './objektOptionen'
import { TintenSeite } from './tintenSeite'

/**
 * Einträge der Blattseite im Ausschnitt des Bilds: die ganze Seite (Stift-PNG + Objekte in Seitenpixeln) so verschoben
 * und skaliert, dass der Bildausschnitt die Fläche w × h füllt – außerhalb abgeschnitten.
 */
function SeitenEintraege(p: { bild: BildLage; seite: NonNullable<Parameters<typeof BildVollbild>[0]['seite']>; w: number; h: number }): React.JSX.Element | null {
  const { lage, objekte, tinte } = p.seite
  const f = p.w / Math.max(1, p.bild.w)
  const bx = p.bild.x - lage.x
  const by = p.bild.y - lage.y
  const hier = objekte.filter((o) => o.y >= by - 400 && o.y <= by + p.bild.h + 400)
  if (!tinte && !hier.length) return null
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: p.w, height: p.h, overflow: 'hidden', pointerEvents: 'none' }} data-seiten-eintraege>
      <div style={{ position: 'absolute', left: -bx * f, top: -by * f, width: lage.w, height: lage.h, transform: `scale(${f})`, transformOrigin: 'top left' }}>
        {tinte && <img src={tinte} alt="" aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: lage.w, height: lage.h }} draggable={false} />}
        {hier.length > 0 && <div dangerouslySetInnerHTML={{ __html: objekteSvg(hier, lage.w, lage.h) }} />}
      </div>
    </div>
  )
}

/** Logische Breite der Zeichenfläche – Tinte wird in dieser Auflösung gespeichert */
export const BILD_LOGISCH = 1000

/** Ein Bild des Blatts, wie `messen` es im iframe findet (Lage in Dokument-Pixeln) */
export interface BildLage {
  id: string
  seite: number
  x: number
  y: number
  w: number
  h: number
  src: string
  natW: number
  natH: number
}

export function BildVollbild(p: {
  bild: BildLage
  index: number
  tinte?: string
  setTinte: (url: string) => void
  objekte: BlattObjekt[]
  setObjekte: (o: BlattObjekt[]) => void
  stiftFarbe: string
  setStiftFarbe: (f: string) => void
  markerFarbe: string
  setMarkerFarbe: (f: string) => void
  vorgaben?: Vorgaben
  setVorgabe?: (art: VorgabeArt, patch: Partial<Stil>) => void
  /** Nach dem Einreichen bzw. in der Lehrkraft-Sicht: nur ansehen */
  gesperrt: boolean
  /**
   * Was auf der Blattseite über dem Bild liegt (02.12.2026, Befund der Lehrkraft: Lineal- und Zirkel-Einträge in der
   * Zeichenfläche fehlten in der vergrößerten Ansicht). Die Vollansicht hat eigene Markierungen (BILD_SEITE); die
   * Einträge der Seite selbst – Objekte und Stift – zeigt sie jetzt an derselben Stelle mit, nur zum Ansehen.
   */
  seite?: { lage: { x: number; y: number; w: number; h: number }; objekte: BlattObjekt[]; tinte?: string }
  schliessen: () => void
}): React.JSX.Element {
  const [werkzeug, setWerkzeug] = useState<Werkzeug>('stift')
  const [form, setForm] = useState<FormArt>('dreieck')
  const w = BILD_LOGISCH
  const h = Math.max(200, Math.round((BILD_LOGISCH * (p.bild.natH || p.bild.h)) / (p.bild.natW || p.bild.w || 1)))
  // Der Rahmen entsteht erst mit dem Einblenden des Fensters (Mantine Transition) – deshalb Callback-Ref und
  // ResizeObserver statt einmaliger Messung (Befund im Browsertest: Bild blieb halb so groß)
  const [rahmen, setRahmen] = useState<HTMLDivElement | null>(null)
  const [massstab, setMassstab] = useState(0.5)
  useEffect(() => {
    if (!rahmen) return
    const rechne = (): void => {
      const b = rahmen.getBoundingClientRect()
      if (b.width < 50 || b.height < 50) return
      setMassstab(Math.max(0.1, Math.min((b.width - 16) / w, (b.height - 16) / h, 2)))
    }
    rechne()
    const beobachter = new ResizeObserver(rechne)
    beobachter.observe(rahmen)
    return () => beobachter.disconnect()
  }, [rahmen, w, h])
  const lage = { x: 0, y: 0, w, h }
  const seite = BILD_SEITE + p.index
  const aktiv: Werkzeug = p.gesperrt ? 'tastatur' : werkzeug
  return (
    <Modal opened onClose={p.schliessen} fullScreen withCloseButton={false} padding={0} data-bild-vollbild={p.bild.id}>
      <Stack gap={0} style={{ height: '100dvh' }}>
        {/*
         * „Schließen" immer sichtbar (02.12.2026, Befund der Lehrkraft: in der vergrößerten Zeichenfläche gab es keinen
         * Knopf zum Schließen). Ursache: Die Leiste stand mit dem Knopf in einer Zeile ohne Umbruch; ein Flex-Kind
         * schrumpft nie unter seine Inhaltsbreite – seit Lineal und Zirkel (0.4.357) war die Leiste auf dem iPad breiter
         * als der Bildschirm und schob den Knopf hinaus. Jetzt bricht die Leiste um (minWidth 0), und zusätzlich steht
         * oben rechts in der Bildfläche ein runder Schließen-Knopf, unabhängig von der Leiste.
         */}
        <Group p="xs" justify="space-between" wrap="nowrap" align="start" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
          {p.gesperrt ? (
            <Text size="sm" c="dimmed">
              Markierungen auf dem Bild – nur ansehen
            </Text>
          ) : (
            <div style={{ flex: 1, minWidth: 0 }}>
            <Werkzeugleiste
              werkzeug={werkzeug}
              setWerkzeug={setWerkzeug}
              stiftFarbe={p.stiftFarbe}
              setStiftFarbe={p.setStiftFarbe}
              markerFarbe={p.markerFarbe}
              setMarkerFarbe={p.setMarkerFarbe}
              form={form}
              setForm={setForm}
              vorgaben={p.vorgaben}
              setVorgabe={p.setVorgabe}
            />
            </div>
          )}
          <Button variant="default" leftSection={<IconX size={16} />} onClick={p.schliessen} style={{ flexShrink: 0 }} data-bild-schliessen>
            Schließen
          </Button>
        </Group>
        <div
          ref={setRahmen}
          onClick={(e) => {
            // Tipp auf den dunklen Rand schließt – wie man es von Bildansichten kennt
            if (e.target === e.currentTarget) p.schliessen()
          }}
          style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#1f2328', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          data-bild-rand
        >
          <ActionIcon
            size={44}
            radius="xl"
            variant="filled"
            color="dark"
            onClick={p.schliessen}
            aria-label="Vergrößerte Ansicht schließen"
            style={{ position: 'absolute', top: 10, right: 10, zIndex: 40, border: '2px solid #fff', boxShadow: '0 2px 8px rgba(0,0,0,.4)' }}
            data-bild-schliessen-ecke
          >
            <IconX size={24} />
          </ActionIcon>
          <div style={{ width: w * massstab, height: h * massstab, position: 'relative', background: '#fff', boxShadow: '0 4px 24px rgba(0,0,0,.5)' }}>
            <div style={{ width: w, height: h, transform: `scale(${massstab})`, transformOrigin: 'top left', position: 'absolute', left: 0, top: 0 }}>
              <img src={p.bild.src} alt="Bild aus dem Arbeitsblatt, zum Markieren vergrößert" style={{ width: w, height: h, display: 'block', userSelect: 'none', pointerEvents: 'none' }} draggable={false} />
              {p.seite && <SeitenEintraege bild={p.bild} seite={p.seite} w={w} h={h} />}
              <TintenSeite
                seite={seite}
                lage={lage}
                bild={p.tinte}
                werkzeug={aktiv}
                farbe={werkzeug === 'marker' ? p.markerFarbe : p.stiftFarbe}
                stil={werkzeug === 'marker' ? p.vorgaben?.marker : p.vorgaben?.stift}
                setTinte={(_s, url) => p.setTinte(url)}
              />
              <ObjektEbene
                seite={seite}
                lage={lage}
                objekte={p.objekte}
                aendern={p.setObjekte}
                werkzeug={aktiv}
                farbe={p.stiftFarbe}
                gesperrt={p.gesperrt}
                form={form}
                vorgabe={p.vorgaben}
              />
            </div>
          </div>
        </div>
        <Text size="xs" c="dimmed" ta="center" py={4}>
          {p.gesperrt
            ? 'Zurück mit „Schließen“, Esc oder einem Tipp auf den Rand.'
            : 'Markiere oder beschrifte das Bild – zurück mit „Schließen“, Esc oder einem Tipp auf den Rand.'}
        </Text>
      </Stack>
    </Modal>
  )
}
