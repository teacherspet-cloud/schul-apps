/** Koordinaten der Schulmoleküle (erzeugt von scripts/chemie/molekuele-bauen.mjs aus molekuele.ts) */
import daten from './molekuelGeometrie.json'
import type { StrukturGeo } from './struktur'

const GEO = daten as unknown as Record<string, { s: StrukturGeo; v?: StrukturGeo }>

/** s = Skelettformel (implizite H), v = Valenzstrichformel (alle H; fehlt bei großen Molekülen) */
export const geometrieVon = (id: string): { s: StrukturGeo; v?: StrukturGeo } | undefined => GEO[id]
