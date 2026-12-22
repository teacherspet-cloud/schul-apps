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
import { fehlerEinbauen, geoAusRdkit, summenformel, valenzFehler, type StrukturArt, type StrukturGeo } from '../../../../../shared/chemie/struktur'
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

export const STRUKTUR_FORM_REGELN = {
  strukturname: () =>
    `FORM strukturname: 3–5 Stoffe (molekuele) zum Thema, je name = der Name, wie ihn die Klasse kennt. Nimm sie möglichst aus dieser geprüften Liste (Name genau so): ${molekuelListeText()}. Nur wenn ein Stoff des Themas dort fehlt: smiles = die SMILES-Zeichenkette und formel = die Summenformel (die App prüft beides). Verschiedene Stoffe, gern aus einer Stoffklasse oder Isomere, damit genaues Hinsehen nötig ist. Die App zeichnet die Strukturformeln, mischt Ablenker dazu und nummeriert alles.`,
  strukturfehler: () =>
    `FORM strukturfehler: 6 kleine Moleküle (molekuele, höchstens 8 Atome außer H) zum Thema, je name. Nimm sie aus dieser geprüften Liste (Name genau so): ${molekuelListeText()}. Nur wenn ein Stoff des Themas dort fehlt: smiles und formel. Die App zeichnet Valenzstrichformeln und baut in drei davon einen Fehler ein (Bindigkeit, Elektronenpaare).`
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

type Geprueft = { geo?: { s: StrukturGeo; v?: StrukturGeo }; fehler?: string }
/** Ergebnisse je SMILES (das Bauen ist synchron; strukturenVorbereiten füllt diesen Speicher vorher) */
const GEPRUEFT = new Map<string, Geprueft>()

interface RdMol {
  is_valid(): boolean
  get_molblock(): string
  get_json(): string
  add_hs(): string
  set_new_coords(b?: boolean): boolean
  normalize_depiction(): number
  straighten_depiction(): void
  delete(): void
}
export interface RdKitLike {
  get_mol(smiles: string): RdMol | null
}

let rdkit: Promise<RdKitLike> | null = null
/** RDKit nur bei Bedarf (WASM ≈ 6 MB, eingebettet – lädt auch aus file:// in der Exe) */
async function rdkitLaden(): Promise<RdKitLike> {
  rdkit ??= (async () => {
    const [{ default: init }, { default: wasm }] = await Promise.all([import('@rdkit/rdkit'), import('@rdkit/rdkit/RDKit_minimal.wasm?inline')])
    const wasmBinary = await (await fetch(wasm)).arrayBuffer()
    return (await (init as unknown as (o: object) => Promise<RdKitLike>)({ wasmBinary })) as RdKitLike
  })()
  return rdkit
}

const zaehle = (f: string): string =>
  JSON.stringify(
    Object.entries(
      [...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce<Record<string, number>>((z, [, e, n]) => ((z[e] = (z[e] ?? 0) + (n ? Number(n) : 1)), z), {})
    ).sort()
  )

function lage(mol: RdMol): void {
  for (const f of [() => mol.set_new_coords(true), () => mol.normalize_depiction(), () => mol.straighten_depiction()])
    try {
      f()
    } catch {
      // Lage davor bleibt
    }
}

/** SMILES mit RDKit prüfen und zeichnen (ohne RDKit-Aufruf, wenn schon geprüft) */
export function smilesPruefen(rd: RdKitLike, smiles: string, formel: string): Geprueft {
  const schluessel = `${smiles}|${formel}`
  const da = GEPRUEFT.get(schluessel)
  if (da) return da
  let aus: Geprueft
  const mol = rd.get_mol(smiles)
  if (!mol || !mol.is_valid()) aus = { fehler: `Die SMILES „${smiles}" sind keine gültige Struktur.` }
  else {
    lage(mol)
    const sGeo = geoAusRdkit(mol.get_molblock(), mol.get_json())
    const ist = summenformel(sGeo)
    if (formel && zaehle(ist) !== zaehle(formel.replace(/\s/g, ''))) aus = { fehler: `Die SMILES „${smiles}" ergeben ${ist}, nicht ${formel}.` }
    else {
      let v: StrukturGeo | undefined
      if (sGeo.a.length <= 20) {
        const mitH = rd.get_mol(mol.add_hs())
        if (mitH?.is_valid()) {
          lage(mitH)
          v = geoAusRdkit(mitH.get_molblock(), mitH.get_json())
          if (valenzFehler(v).length) v = undefined
          mitH.delete()
        }
      }
      aus = { geo: { s: sGeo, ...(v ? { v } : {}) } }
    }
    mol.delete()
  }
  GEPRUEFT.set(schluessel, aus)
  return aus
}

/** Vor dem Bauen: Stoffe außerhalb der Liste mit RDKit prüfen (lädt RDKit nur, wenn es solche Stoffe gibt) */
export async function strukturenVorbereiten(
  d: { raetsel?: (StrukturRaetselAntwort & { form?: string })[] },
  laden: () => Promise<RdKitLike> = rdkitLaden
): Promise<void> {
  const offen = (d.raetsel ?? [])
    .filter((r) => r.form === 'strukturname' || r.form === 'strukturfehler')
    .flatMap((r) => r.molekuele ?? [])
    .filter((m) => !molekuelZuName(s(m.name)) && s(m.smiles) && !GEPRUEFT.has(`${s(m.smiles)}|${s(m.formel)}`))
  if (!offen.length) return
  const rd = await laden().catch(() => null)
  if (!rd) return
  for (const m of offen) smilesPruefen(rd, s(m.smiles), s(m.formel))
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
    else stoffe.push({ name, formel: summenformel(g.geo!.s), geo: g.geo! })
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
  // Darstellung: bis Stufe 3 Valenzstrichformel (wenn alle klein genug), danach Skelettformel
  const art: StrukturArt = stufe <= 3 && stoffe.every((x) => x.geo.v && schwer(x.geo.s) <= 10) ? 'valenz' : 'skelett'
  // Ablenker aus der Liste: ab Stufe 4 zuerst Isomere, sonst dieselbe Stoffklasse, dann ähnliche Größe
  const gesucht = new Set(stoffe.map((x) => x.liste?.id).filter(Boolean))
  const formeln = new Set(stoffe.map((x) => zaehle(x.formel)))
  const klassen = new Set(stoffe.map((x) => x.liste?.klasse).filter(Boolean))
  const sekI = stoffe.every((x) => (x.liste?.stufe ?? 2) === 1)
  const groesse = stoffe.reduce((n, x) => n + schwer(x.geo.s), 0) / stoffe.length
  const kandidaten = shuffle(
    MOLEKUELE.filter((m) => !gesucht.has(m.id) && (!sekI || m.stufe === 1)).filter((m) => {
      const g = geometrieVon(m.id)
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
  const karten = [...stoffe.map((x) => ({ name: x.name, geo: x.geo })), ...ablenker.map((m) => ({ name: m.name, geo: geometrieVon(m.id)! }))]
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
    darstellung: art,
    karten: karten.map((k, i) => ({ nr: String(nummern[i]), geo: art === 'valenz' ? k.geo.v! : k.geo.s })).sort((a, b) => Number(a.nr) - Number(b.nr))
  }
  // Stufe 5: nur systematische Namen; sonst mit dem bekannten Trivialnamen
  const zeigeName = (x: Stoff): string => (stufe >= 5 || !x.liste?.auch?.length ? x.name : `${x.name} (${x.liste.auch[0]})`)
  const darstellungWort = art === 'valenz' ? 'Valenzstrichformeln' : 'Skelettformeln'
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
    schritte: [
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
