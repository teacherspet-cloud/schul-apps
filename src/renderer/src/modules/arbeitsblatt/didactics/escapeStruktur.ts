/**
 * Escape Room Chemie: Strukturformeln (22.12.2026, abgestimmt: „Liste + Prüfung", Valenzstrich- und Skelettformel).
 *
 *  - strukturname: Stoffnamen den nummerierten Strukturformeln zuordnen. Die App zeichnet die gesuchten Moleküle und
 *    Ablenker aus der geprüften Liste (ab Stufe 4 Isomere mit derselben Summenformel, Skelettformel); die Nummern der
 *    passenden Formeln ergeben den Code.
 *  - strukturfehler: sechs Valenzstrichformeln, in drei baut die App einen typischen Fehler ein (fünfbindiges C,
 *    fehlendes H, dreibindiges O, fehlendes Elektronenpaar); die Nummern der fehlerhaften Formeln ergeben den Code.
 * Die KI nennt nur Stoffe. Stoffe außerhalb der Liste brauchen SMILES; RDKit prüft sie vor dem Bauen
 * (strukturenVorbereiten) – ungültige Strukturen oder eine abweichende Summenformel gehen als Befund zurück.
 */
import { arr, obj, str } from '../../../shared/aiSchema'
import { MOLEKUELE, molekuelZuName, type Molekuel } from '../../../../../shared/chemie/molekuele'
import { geometrieVon } from '../../../../../shared/chemie/molekuelGeometrie'
import { namePruefen } from '../../../../../shared/chemie/namen'
import { projektionenVon } from '../../../../../shared/chemie/projektionen'
import { SMILES_HOECHSTENS, zaehle, type SmilesErgebnis } from '../../../../../shared/chemie/smiles'
import { fehlerEinbauen, summenformel, valenzFehler, type StrukturArt, type StrukturGeo } from '../../../../../shared/chemie/struktur'
import { shuffle, type Rng } from '../../vokabeltest/model/random'
import { emptyAnswer } from '../model/factory'
import type { EscapeMaterial } from '../model/types'
import { aufgabe, s, type Gebaut } from './escapeBasis'
import { zahlenMuster } from './escapeNeu'

const leer = (probleme: string[]): Gebaut => ({ bloecke: [], code: '', herleitung: '', schritte: [], probleme })

/** Themen, zu denen Strukturformeln passen (organische Chemie, Bindungslehre, Naturstoffe) */
export const istStrukturThema = (t: string): boolean =>
  /organ|alkan|alken|alkin|alkohol|alkanol|carbon|ester|kohlenwasserstoff|struktur|isomer|valenz|elektronenpaar|lewis|molekül|bindung|funktionell|aldehyd|keton|alkanal|alkanon|fett|zucker|kohlenhydrat|glucose|aminosäure|protein|polymer|kunststoff|aromat|benzol|tensid|seife|farbstoff|arznei|amin|halogenalkan|homologe|nomenklatur|stoffklasse|ethanol|methan/i.test(
    t
  )

// ---------- KI-Auftrag ----------

const KLASSEN: Record<string, string> = {
  anorganisch: 'Anorganisch',
  ion: 'Ionen',
  alkan: 'Alkane',
  alken: 'Alkene',
  alkin: 'Alkine',
  halogen: 'Halogenverbindungen',
  alkohol: 'Alkohole',
  ether: 'Ether',
  aldehyd: 'Aldehyde',
  keton: 'Ketone',
  carbonsaeure: 'Carbonsäuren',
  ester: 'Ester/Fette',
  amin: 'Amine',
  amid: 'Amide',
  aminosaeure: 'Aminosäuren',
  kohlenhydrat: 'Kohlenhydrate',
  aromat: 'Aromaten',
  naturstoff: 'Natur-/Wirkstoffe',
  tensid: 'Tenside',
  farbstoff: 'Farbstoffe'
}

/** Die Liste für den KI-Auftrag, nach Stoffklassen */
export function molekuelListeText(): string {
  const je = new Map<string, string[]>()
  for (const m of MOLEKUELE) je.set(m.klasse, [...(je.get(m.klasse) ?? []), m.auch?.length ? `${m.name} (${m.auch[0]})` : m.name])
  return [...je].map(([k, n]) => `${KLASSEN[k] ?? k}: ${n.join(', ')}`).join('; ')
}

/**
 * Strukturformeln auf Arbeitsblättern (22.12.2026, richtext/struktur.ts): die KI setzt eine Marke in eine eigene Zeile,
 * die App zeichnet das geprüfte Molekül – nie ein Bild aus der Bild-KI (die erfindet Bindungen).
 */
export function strukturformelRegel(subjectId: string): string {
  if (subjectId !== 'chemie' && subjectId !== 'biologie') return ''
  return `- Strukturformeln (Valenzstrich- oder Skelettformel) NIE als Bild anfordern, sondern als eigene Zeile [[struktur:Name]] – die App zeichnet das geprüfte Molekül. Zusätze mit |: „skelett" (Skelettformel, Oberstufe), „fischer" (Fischer-Projektion – nur Zucker in Kettenform, Glycerinaldehyd, Aminosäuren, Milch- und Weinsäure), „haworth" (Haworth-Ring – nur α-/β-Zucker, Maltose, Lactose, Saccharose), „sessel" (Sesselform – nur Cyclohexan und α-/β-Glucose bzw. -Galactose), „kreis" (Benzolring mit Kreis statt Doppelbindungen), „name" (Name unter der Formel; weglassen, wenn die Lernenden den Stoff bestimmen sollen). Zuckerringe erscheinen ohne Zusatz automatisch als Haworth. Für D/L- oder α/β-Vergleiche die passenden Formen der Liste nehmen (z. B. [[struktur:α-Glucose|haworth]] [[struktur:β-Glucose|haworth]]). Mehrere Formeln nebeneinander: mehrere Marken in derselben Zeile. Nur in Arbeitsanweisungen, Materialtexten und Lösungen – nie in Lückentexten oder Tabellenzellen. Nur diese Stoffe (Name genau so): ${molekuelListeText()}. Andere Stoffe nur als Summenformel $\\ce{…}$ oder im Text.`
}

export const STRUKTUR_FORM_REGELN = {
  strukturname: () =>
    `FORM strukturname: 3–5 Stoffe (molekuele) zum Thema, je name = der Name, wie ihn die Klasse kennt. Nimm sie möglichst aus dieser geprüften Liste (Name genau so): ${molekuelListeText()}. Nur wenn ein Stoff des Themas dort fehlt: smiles = die SMILES-Zeichenkette, formel = die Summenformel und name = der systematische Name nach IUPAC (die App prüft alle drei; Trivialnamen gelten nur für Stoffe der Liste). Verschiedene Stoffe, gern aus einer Stoffklasse oder Isomere, damit genaues Hinsehen nötig ist. Zucker und Aminosäuren zeichnet die App ab mittlerer Schwierigkeit als Fischer- bzw. Haworth-Formel; dann eignen sich D/L- und α/β-Paare (z. B. α-Glucose, β-Glucose, β-Galactose). Die App zeichnet die Strukturformeln, mischt Ablenker dazu und nummeriert alles.`,
  strukturfehler: () =>
    `FORM strukturfehler: 6 kleine Moleküle (molekuele, höchstens 8 Atome außer H) zum Thema, je name. Nimm sie aus dieser geprüften Liste (Name genau so): ${molekuelListeText()}. Nur wenn ein Stoff des Themas dort fehlt: smiles, formel und name = systematischer Name nach IUPAC (die App prüft alle drei). Die App zeichnet Valenzstrichformeln und baut in drei davon einen Fehler ein (Bindigkeit, Elektronenpaare).`
}

export const STRUKTUR_SCHEMA_FELDER = {
  molekuele: arr(
    obj({
      name: str('Name des Stoffs (aus der Liste)'),
      smiles: str('nur außerhalb der Liste, sonst leer'),
      formel: str('nur außerhalb der Liste: Summenformel')
    }),
    'strukturname: 3–5, strukturfehler: 6, sonst leer'
  )
}

export interface StrukturRaetselAntwort {
  molekuele?: { name?: string; smiles?: string; formel?: string }[]
}

// ---------- Stoffe außerhalb der Liste: RDKit prüft und rechnet die Lage ----------

type Geprueft = SmilesErgebnis
/** Ergebnisse je SMILES (das Bauen ist synchron; strukturenVorbereiten füllt diesen Speicher vorher) */
const GEPRUEFT = new Map<string, Geprueft>()

export type SmilesPruefer = (liste: { smiles: string; formel: string }[]) => Promise<SmilesErgebnis[] | null>

/** Prüfung im Hauptprozess bzw. auf dem Server (main/services/chemie/rdkit.ts) – die Oberfläche lädt kein WebAssembly */
const amHintergrund: SmilesPruefer = async (liste) => {
  const api = (globalThis as { window?: { api?: { chemie?: { smilesPruefen?: SmilesPruefer } } } }).window?.api
  return api?.chemie?.smilesPruefen ? api.chemie.smilesPruefen(liste) : null
}

/**
 * Vor dem Bauen: Stoffe außerhalb der Liste prüfen lassen. Ohne Prüfung (iPad, Fehler) bleiben sie ungeprüft
 * und werden beim Bauen abgelehnt – dann gelten nur die Stoffe der Molekülliste.
 */
export async function strukturenVorbereiten(
  d: { raetsel?: (StrukturRaetselAntwort & { form?: string })[] },
  pruefen: SmilesPruefer = amHintergrund
): Promise<void> {
  const offen = [
    ...new Map(
      (d.raetsel ?? [])
        .filter((r) => r.form === 'strukturname' || r.form === 'strukturfehler')
        .flatMap((r) => r.molekuele ?? [])
        .filter((m) => !molekuelZuName(s(m.name)) && s(m.smiles))
        .map((m) => ({ smiles: s(m.smiles), formel: s(m.formel) }))
        .filter((m) => !GEPRUEFT.has(`${m.smiles}|${m.formel}`))
        .map((m) => [`${m.smiles}|${m.formel}`, m] as const)
    ).values()
  ].slice(0, SMILES_HOECHSTENS)
  if (!offen.length) return
  const ergebnisse = await pruefen(offen).catch(() => null)
  if (!ergebnisse) return
  offen.forEach((m, i) => {
    const e = ergebnisse[i]
    if (e && (e.geo || e.fehler)) GEPRUEFT.set(`${m.smiles}|${m.formel}`, e)
  })
}

// ---------- Stoffe auflösen ----------

interface Stoff {
  name: string
  formel: string
  geo: { s: StrukturGeo; v?: StrukturGeo }
  liste?: Molekuel
}

function stoffeAufloesen(r: StrukturRaetselAntwort, marke: string): { stoffe: Stoff[]; probleme: string[] } {
  const probleme: string[] = []
  const stoffe: Stoff[] = []
  for (const roh of r.molekuele ?? []) {
    const name = s(roh.name)
    if (!name) continue
    const m = molekuelZuName(name)
    if (m) {
      const geo = geometrieVon(m.id)
      if (geo) stoffe.push({ name: m.name, formel: m.formel, geo, liste: m })
      continue
    }
    const smiles = s(roh.smiles)
    if (!smiles) {
      probleme.push(`${marke}: „${name}" steht nicht in der Molekülliste – nimm einen Stoff der Liste oder gib smiles und formel an.`)
      continue
    }
    const g = GEPRUEFT.get(`${smiles}|${s(roh.formel)}`)
    if (!g) probleme.push(`${marke}: Die Struktur von „${name}" ließ sich nicht prüfen – nimm einen Stoff der Liste.`)
    else if (g.fehler) probleme.push(`${marke}, „${name}": ${g.fehler}`)
    else {
      // Name gegen die Struktur prüfen (namen.ts); angezeigt wird die aktuelle Schreibweise
      const n = namePruefen(name, g.geo!.s)
      if (n.ok) stoffe.push({ name: n.anzeige, formel: summenformel(g.geo!.s), geo: g.geo! })
      else if (n.grund === 'falsch')
        probleme.push(
          `${marke}: „${name}" passt nicht zur Struktur ${smiles} – systematisch heißt sie „${n.richtig}". Nimm diesen Namen (und passe die Aufgabe an) oder einen Stoff der Liste.`
        )
      else probleme.push(`${marke}: Den Namen von „${name}" kann die App nicht sicher prüfen – nimm einen Stoff der Liste.`)
    }
  }
  const namen = stoffe.map((x) => x.name.toLowerCase())
  if (new Set(namen).size < namen.length) probleme.push(`${marke}: Ein Stoff kommt doppelt vor.`)
  const formelGleich = new Set(stoffe.map((x) => JSON.stringify(x.geo.s)))
  if (formelGleich.size < stoffe.length) probleme.push(`${marke}: Zwei Namen meinen denselben Stoff.`)
  return { stoffe, probleme }
}

const schwer = (g: StrukturGeo): number => g.a.filter((x) => x[0] !== 'H').length

// ---------- Strukturformeln zuordnen ----------

export function baueStrukturName(r: StrukturRaetselAntwort, nr: number, rng: Rng, stufe: number): Gebaut {
  const marke = `Rätsel ${nr} (Strukturformeln)`
  const { stoffe, probleme } = stoffeAufloesen(r, marke)
  if (stoffe.length < 3 || stoffe.length > 5) probleme.push(`${marke}: 3–5 Stoffe nötig (geliefert: ${stoffe.length}).`)
  if (probleme.length) return leer(probleme)
  // Darstellung: Zucker und Aminosäuren ab Stufe 3 als Fischer/Haworth (22.12.2026, abgestimmt – α/β und D/L als
  // Ablenker); sonst bis Stufe 3 Valenzstrichformel (wenn alle klein genug), danach Skelettformel
  const bildArt = (id: string): 'fischer' | 'haworth' | null => {
    const p = projektionenVon(id)
    return p.includes('haworth') ? 'haworth' : p.includes('fischer') ? 'fischer' : null
  }
  const projektion = stufe >= 3 && stoffe.every((x) => x.liste && bildArt(x.liste.id))
  const art: StrukturArt = !projektion && stufe <= 3 && stoffe.every((x) => x.geo.v && schwer(x.geo.s) <= 10) ? 'valenz' : 'skelett'
  // Ablenker aus der Liste: ab Stufe 4 zuerst Isomere, sonst dieselbe Stoffklasse, dann ähnliche Größe
  const gesucht = new Set(stoffe.map((x) => x.liste?.id).filter(Boolean))
  const formeln = new Set(stoffe.map((x) => zaehle(x.formel)))
  const klassen = new Set(stoffe.map((x) => x.liste?.klasse).filter(Boolean))
  const sekI = stoffe.every((x) => (x.liste?.stufe ?? 2) === 1)
  const groesse = stoffe.reduce((n, x) => n + schwer(x.geo.s), 0) / stoffe.length
  const kandidaten = shuffle(
    MOLEKUELE.filter((m) => !gesucht.has(m.id) && (!sekI || m.stufe === 1)).filter((m) => {
      const g = geometrieVon(m.id)
      if (projektion) return g && bildArt(m.id) && !gesucht.has(m.id)
      return g && (art === 'skelett' || (g.v && schwer(g.s) <= 10)) && !stoffe.some((x) => JSON.stringify(x.geo.s) === JSON.stringify(g.s))
    }),
    rng
  )
  const wert = (m: Molekuel): number => {
    const g = geometrieVon(m.id)!
    let w = 0
    if (formeln.has(zaehle(m.formel))) w += stufe >= 4 ? 100 : 30
    if (klassen.has(m.klasse)) w += 50
    w -= Math.abs(schwer(g.s) - groesse) * 6
    return w
  }
  const ablenker = kandidaten.sort((a, b) => wert(b) - wert(a)).slice(0, 9 - stoffe.length)
  const karten = [
    ...stoffe.map((x) => ({ name: x.name, geo: x.geo, id: x.liste?.id })),
    ...ablenker.map((m) => ({ name: m.name, geo: geometrieVon(m.id)!, id: m.id as string | undefined }))
  ]
  // Nummern 1–9 verteilt; Code ohne Zahlenmuster
  let nummern: number[] = []
  let code = ''
  for (let v = 0; v < 40; v++) {
    nummern = shuffle(
      Array.from({ length: karten.length }, (_, i) => i + 1),
      rng
    )
    code = stoffe.map((_, i) => String(nummern[i])).join('')
    if (!zahlenMuster(code)) break
  }
  const material: EscapeMaterial = {
    art: 'strukturen',
    darstellung: projektion ? 'projektion' : art,
    karten: karten
      .map((k, i) => ({
        nr: String(nummern[i]),
        geo: art === 'valenz' ? k.geo.v! : k.geo.s,
        ...(projektion && k.id ? { bild: { id: k.id, art: bildArt(k.id)! } } : {})
      }))
      .sort((a, b) => Number(a.nr) - Number(b.nr))
  }
  // Stufe 5: nur systematische Namen; sonst mit dem bekannten Trivialnamen
  const zeigeName = (x: Stoff): string => (stufe >= 5 || !x.liste?.auch?.length ? x.name : `${x.name} (${x.liste.auch[0]})`)
  const darstellungWort = projektion ? 'Formeln' : art === 'valenz' ? 'Valenzstrichformeln' : 'Skelettformeln'
  return {
    bloecke: [
      aufgabe(
        `Welche der ${karten.length} ${darstellungWort} gehört zu welchem Stoff? Tragt die Nummer der Formel ein.\n\n${stoffe
          .map((x, i) => `**${i + 1}.** ${zeigeName(x)}`)
          .join('\n\n')}`,
        { ...emptyAnswer('gapText'), gapText: stoffe.map((x, i) => `${i + 1}. ${x.name}: Formel Nr. [[${nummern[i]}]]`).join('\n') },
        stoffe.map((x, i) => `${i + 1}. ${x.name} (${x.formel}) = Nr. ${nummern[i]}`).join('\n') +
          `\nAblenker: ${ablenker.map((m, k) => `Nr. ${nummern[stoffe.length + k]} ${m.name}`).join(', ')}`,
        'ordne zu'
      )
    ],
    material,
    code,
    herleitung: stoffe.map((x, i) => `${x.name} = ${nummern[i]}`).join(' · '),
    schritte: projektion
      ? [
          'Fischer-Projektion: Vergleicht Zeile für Zeile, ob die OH- bzw. NH2-Gruppe links oder rechts steht.',
          'D oder L entscheidet das unterste Stereozentrum: Gruppe rechts = D, links = L. Haworth: rechts in Fischer = unten im Ring.',
          'α oder β: Steht die OH-Gruppe am C1 (bei Fructose am C2) auf der Gegenseite der CH2OH-Gruppe, ist es α, auf derselben Seite β.'
        ]
      : [
          art === 'valenz'
            ? 'Zählt in jeder Formel die C-Atome und sucht die funktionelle Gruppe (–OH, C=O, –COOH …).'
            : 'In der Skelettformel ist jede Ecke und jedes Linienende ein C-Atom; die H-Atome am C sind weggelassen.',
          'Leitet aus dem Namen ab: Stammname = Zahl der C-Atome, Endung = Stoffklasse, Ziffern = Lage der Gruppe.',
          'Achtung: Manche Formeln haben dieselbe Summenformel (Isomere) – vergleicht die Lage der Gruppen genau.'
        ],
    probleme
  }
}

// ---------- Fehler in Strukturformeln ----------

const FEHLER_ARTEN: Record<number, ('c5' | 'c3' | 'o3' | 'paar')[]> = {
  1: ['c5', 'c3'],
  2: ['c5', 'c3'],
  3: ['c5', 'c3', 'o3'],
  4: ['c3', 'o3', 'paar'],
  5: ['o3', 'paar', 'c3']
}

export function baueStrukturFehler(r: StrukturRaetselAntwort, nr: number, rng: Rng, stufe: number): Gebaut {
  const marke = `Rätsel ${nr} (Fehler in Strukturformeln)`
  const { stoffe: alle, probleme } = stoffeAufloesen(r, marke)
  const stoffe = alle.filter((x) => x.geo.v && schwer(x.geo.s) <= 8)
  if (alle.length > stoffe.length)
    probleme.push(
      `${marke}: Für die Fehlersuche nur kleine Moleküle (höchstens 8 Atome außer H): ${alle
        .filter((x) => !stoffe.includes(x))
        .map((x) => x.name)
        .join(', ')}.`
    )
  if (stoffe.length < 4) probleme.push(`${marke}: Mindestens 4 kleine Moleküle nötig (geliefert: ${stoffe.length}).`)
  if (probleme.length) return leer(probleme)
  // auf sechs auffüllen (dieselbe Stoffklasse)
  const klassen = new Set(stoffe.map((x) => x.liste?.klasse))
  const dazu = shuffle(
    MOLEKUELE.filter((m) => klassen.has(m.klasse) && !stoffe.some((x) => x.liste?.id === m.id)).filter((m) => {
      const g = geometrieVon(m.id)
      return g?.v && schwer(g.s) <= 8
    }),
    rng
  )
    .slice(0, Math.max(0, 6 - stoffe.length))
    .map((m) => ({ name: m.name, formel: m.formel, geo: geometrieVon(m.id)!, liste: m }))
  const sechs = shuffle([...stoffe, ...dazu].slice(0, 6), rng)
  const arten = FEHLER_ARTEN[Math.min(5, Math.max(1, stufe))]
  const wahl = (n: number): number => Math.floor(rng() * n)
  // drei Formeln mit Fehler; Code = ihre Nummern aufsteigend, ohne Zahlenmuster
  for (let versuch = 0; versuch < 60; versuch++) {
    const falsch = shuffle(
      sechs.map((_, i) => i),
      rng
    )
      .slice(0, 3)
      .sort((a, b) => a - b)
    const code = falsch.map((i) => String(i + 1)).join('')
    if (zahlenMuster(code)) continue
    const bilder = falsch.map((i, k) => {
      const reihe = [arten[k % arten.length], ...arten]
      for (const a of reihe) {
        const f = fehlerEinbauen(sechs[i].geo.v!, a, wahl)
        if (f && valenzFehler(f.geo).length) return f
      }
      return null
    })
    if (bilder.some((b) => !b)) continue
    const material: EscapeMaterial = {
      art: 'strukturen',
      darstellung: 'valenz',
      karten: sechs.map((x, i) => {
        const k = falsch.indexOf(i)
        return k >= 0 ? { nr: String(i + 1), geo: bilder[k]!.geo, name: x.name, rot: bilder[k]!.atome } : { nr: String(i + 1), geo: x.geo.v!, name: x.name }
      })
    }
    return {
      bloecke: [
        aufgabe(
          'In drei der sechs Valenzstrichformeln steckt ein Fehler: Ein Atom hat zu viele oder zu wenige Bindungen oder Elektronenpaare. Prüft bei jedem Atom die Bindigkeit (C vier, N drei, O zwei, H und Halogene eine) und das Oktett. Tragt die Nummern der fehlerhaften Formeln der Größe nach ein.',
          { ...emptyAnswer('gapText'), gapText: `Fehlerhaft: Nr. [[${falsch[0] + 1}]], Nr. [[${falsch[1] + 1}]] und Nr. [[${falsch[2] + 1}]]` },
          falsch.map((i, k) => `Nr. ${i + 1} (${sechs[i].name}): ${bilder[k]!.text}`).join('\n'),
          'prüfe'
        )
      ],
      material,
      code,
      herleitung: falsch.map((i) => `Nr. ${i + 1} ${sechs[i].name}`).join(' · '),
      schritte: [
        'Zählt an jedem Atom die Striche: Bindungen und freie Elektronenpaare.',
        'C hat vier Bindungen, O zwei Bindungen und zwei freie Elektronenpaare, N drei Bindungen und ein Paar, H eine Bindung.',
        'Drei Formeln sind falsch – ihre Nummern, der Größe nach, ergeben den Code.'
      ],
      probleme
    }
  }
  return leer([`${marke}: Die App konnte keine passenden Fehler einbauen – andere Moleküle wählen (mit C–C- oder C–O-Bindungen).`])
}
