/**
 * Geprüfte Schulmoleküle für Strukturformeln (22.12.2026, abgestimmt: „Liste + Prüfung"). Je Molekül Name, SMILES und
 * die Summenformel, unabhängig von Hand eingetragen – tests/molekuele.test.ts rechnet sie mit RDKit aus der Struktur nach,
 * so fällt ein vertippter SMILES auf. Die Koordinaten für die Zeichnung erzeugt scripts/chemie/molekuele-bauen.mjs
 * (molekuelGeometrie.json); gezeichnet wird ohne RDKit (struktur.ts), damit PDF, Word, Server und iPad gleich aussehen.
 *
 * stufe: 1 = Sek I (Klasse 5–10), 2 = Sek II. Namen nach IUPAC wie im Unterricht, Trivialnamen in `auch`.
 */
export interface Molekuel {
  id: string
  name: string
  auch?: string[]
  smiles: string
  formel: string
  stufe: 1 | 2
  /** Stoffklasse für Auswahl und Rätsel */
  klasse: string
}

const m = (id: string, name: string, smiles: string, formel: string, stufe: 1 | 2, klasse: string, auch?: string[]): Molekuel => ({
  id,
  name,
  smiles,
  formel,
  stufe,
  klasse,
  ...(auch ? { auch } : {})
})

export const MOLEKUELE: Molekuel[] = [
  // ---------- Anorganische Moleküle
  m('wasserstoff', 'Wasserstoff', '[H][H]', 'H2', 1, 'anorganisch'),
  m('sauerstoff', 'Sauerstoff', 'O=O', 'O2', 1, 'anorganisch'),
  m('stickstoff', 'Stickstoff', 'N#N', 'N2', 1, 'anorganisch'),
  m('chlor', 'Chlor', 'ClCl', 'Cl2', 1, 'anorganisch'),
  m('wasser', 'Wasser', 'O', 'H2O', 1, 'anorganisch'),
  m('ammoniak', 'Ammoniak', 'N', 'H3N', 1, 'anorganisch'),
  m('kohlenstoffdioxid', 'Kohlenstoffdioxid', 'O=C=O', 'CO2', 1, 'anorganisch'),
  m('chlorwasserstoff', 'Chlorwasserstoff', 'Cl', 'HCl', 1, 'anorganisch'),
  m('schwefelwasserstoff', 'Schwefelwasserstoff', 'S', 'H2S', 1, 'anorganisch'),
  m('wasserstoffperoxid', 'Wasserstoffperoxid', 'OO', 'H2O2', 1, 'anorganisch'),
  m('ozon', 'Ozon', '[O-][O+]=O', 'O3', 2, 'anorganisch'),
  m('schwefeldioxid', 'Schwefeldioxid', 'O=S=O', 'O2S', 1, 'anorganisch'),
  m('schwefelsaeure', 'Schwefelsäure', 'OS(=O)(=O)O', 'H2O4S', 1, 'anorganisch'),
  m('salpetersaeure', 'Salpetersäure', 'O[N+](=O)[O-]', 'HNO3', 1, 'anorganisch'),
  m('phosphorsaeure', 'Phosphorsäure', 'OP(=O)(O)O', 'H3O4P', 1, 'anorganisch'),
  m('kohlensaeure', 'Kohlensäure', 'OC(=O)O', 'CH2O3', 1, 'anorganisch'),
  m('blausaeure', 'Cyanwasserstoff', 'C#N', 'CHN', 2, 'anorganisch', ['Blausäure']),
  m('ammonium', 'Ammonium-Ion', '[NH4+]', 'H4N', 1, 'ion'),
  m('hydroxid', 'Hydroxid-Ion', '[OH-]', 'HO', 1, 'ion'),
  m('oxonium', 'Oxonium-Ion', '[OH3+]', 'H3O', 1, 'ion'),
  m('carbonat', 'Carbonat-Ion', '[O-]C([O-])=O', 'CO3', 1, 'ion'),
  m('sulfat', 'Sulfat-Ion', '[O-]S(=O)(=O)[O-]', 'O4S', 1, 'ion'),
  m('nitrat', 'Nitrat-Ion', '[O-][N+](=O)[O-]', 'NO3', 2, 'ion'),
  m('acetat', 'Ethanoat-Ion', 'CC(=O)[O-]', 'C2H3O2', 2, 'ion', ['Acetat-Ion']),

  // ---------- Alkane
  m('methan', 'Methan', 'C', 'CH4', 1, 'alkan'),
  m('ethan', 'Ethan', 'CC', 'C2H6', 1, 'alkan'),
  m('propan', 'Propan', 'CCC', 'C3H8', 1, 'alkan'),
  m('butan', 'Butan', 'CCCC', 'C4H10', 1, 'alkan'),
  m('pentan', 'Pentan', 'CCCCC', 'C5H12', 1, 'alkan'),
  m('hexan', 'Hexan', 'CCCCCC', 'C6H14', 1, 'alkan'),
  m('heptan', 'Heptan', 'CCCCCCC', 'C7H16', 1, 'alkan'),
  m('octan', 'Octan', 'CCCCCCCC', 'C8H18', 1, 'alkan'),
  m('nonan', 'Nonan', 'CCCCCCCCC', 'C9H20', 1, 'alkan'),
  m('decan', 'Decan', 'CCCCCCCCCC', 'C10H22', 1, 'alkan'),
  m('methylpropan', '2-Methylpropan', 'CC(C)C', 'C4H10', 1, 'alkan', ['Isobutan']),
  m('methylbutan', '2-Methylbutan', 'CC(C)CC', 'C5H12', 1, 'alkan', ['Isopentan']),
  m('dimethylpropan', '2,2-Dimethylpropan', 'CC(C)(C)C', 'C5H12', 1, 'alkan', ['Neopentan']),
  m('methylpentan', '2-Methylpentan', 'CC(C)CCC', 'C6H14', 1, 'alkan'),
  m('3-methylpentan', '3-Methylpentan', 'CCC(C)CC', 'C6H14', 1, 'alkan'),
  m('dimethylbutan-22', '2,2-Dimethylbutan', 'CC(C)(C)CC', 'C6H14', 1, 'alkan'),
  m('dimethylbutan-23', '2,3-Dimethylbutan', 'CC(C)C(C)C', 'C6H14', 1, 'alkan'),
  m('isooctan', '2,2,4-Trimethylpentan', 'CC(C)CC(C)(C)C', 'C8H18', 2, 'alkan', ['Isooctan']),
  m('cyclohexan', 'Cyclohexan', 'C1CCCCC1', 'C6H12', 1, 'alkan'),
  m('cyclopentan', 'Cyclopentan', 'C1CCCC1', 'C5H10', 1, 'alkan'),

  // ---------- Alkene, Alkine
  m('ethen', 'Ethen', 'C=C', 'C2H4', 1, 'alken', ['Ethylen']),
  m('propen', 'Propen', 'CC=C', 'C3H6', 1, 'alken'),
  m('but-1-en', 'But-1-en', 'CCC=C', 'C4H8', 1, 'alken'),
  m('but-2-en', 'But-2-en', 'CC=CC', 'C4H8', 1, 'alken'),
  m('cis-but-2-en', 'cis-But-2-en', 'C/C=C\\C', 'C4H8', 2, 'alken', ['(Z)-But-2-en']),
  m('trans-but-2-en', 'trans-But-2-en', 'C/C=C/C', 'C4H8', 2, 'alken', ['(E)-But-2-en']),
  m('methylpropen', '2-Methylpropen', 'CC(C)=C', 'C4H8', 1, 'alken'),
  m('buta-13-dien', 'Buta-1,3-dien', 'C=CC=C', 'C4H6', 2, 'alken'),
  m('cyclohexen', 'Cyclohexen', 'C1CCC=CC1', 'C6H10', 2, 'alken'),
  m('ethin', 'Ethin', 'C#C', 'C2H2', 1, 'alkin', ['Acetylen']),
  m('propin', 'Propin', 'CC#C', 'C3H4', 1, 'alkin'),
  m('but-1-in', 'But-1-in', 'CCC#C', 'C4H6', 1, 'alkin'),
  m('chlorethen', 'Chlorethen', 'C=CCl', 'C2H3Cl', 2, 'halogen', ['Vinylchlorid']),
  m('tetrafluorethen', 'Tetrafluorethen', 'FC(F)=C(F)F', 'C2F4', 2, 'halogen'),

  // ---------- Halogenalkane
  m('chlormethan', 'Chlormethan', 'CCl', 'CH3Cl', 1, 'halogen'),
  m('dichlormethan', 'Dichlormethan', 'ClCCl', 'CH2Cl2', 1, 'halogen'),
  m('trichlormethan', 'Trichlormethan', 'ClC(Cl)Cl', 'CHCl3', 1, 'halogen', ['Chloroform']),
  m('tetrachlormethan', 'Tetrachlormethan', 'ClC(Cl)(Cl)Cl', 'CCl4', 1, 'halogen'),
  m('chlorethan', 'Chlorethan', 'CCCl', 'C2H5Cl', 1, 'halogen'),
  m('bromethan', 'Bromethan', 'CCBr', 'C2H5Br', 1, 'halogen'),
  m('2-brompropan', '2-Brompropan', 'CC(C)Br', 'C3H7Br', 2, 'halogen'),
  m('12-dibromethan', '1,2-Dibromethan', 'BrCCBr', 'C2H4Br2', 1, 'halogen'),
  m('2-chlor-2-methylpropan', '2-Chlor-2-methylpropan', 'CC(C)(C)Cl', 'C4H9Cl', 2, 'halogen'),

  // ---------- Alkohole, Ether
  m('methanol', 'Methanol', 'CO', 'CH4O', 1, 'alkohol'),
  m('ethanol', 'Ethanol', 'CCO', 'C2H6O', 1, 'alkohol'),
  m('propan-1-ol', 'Propan-1-ol', 'CCCO', 'C3H8O', 1, 'alkohol'),
  m('propan-2-ol', 'Propan-2-ol', 'CC(C)O', 'C3H8O', 1, 'alkohol', ['Isopropanol']),
  m('butan-1-ol', 'Butan-1-ol', 'CCCCO', 'C4H10O', 1, 'alkohol'),
  m('butan-2-ol', 'Butan-2-ol', 'CCC(C)O', 'C4H10O', 1, 'alkohol'),
  m('2-methylpropan-1-ol', '2-Methylpropan-1-ol', 'CC(C)CO', 'C4H10O', 1, 'alkohol'),
  m('2-methylpropan-2-ol', '2-Methylpropan-2-ol', 'CC(C)(C)O', 'C4H10O', 1, 'alkohol', ['tert-Butanol']),
  m('pentan-1-ol', 'Pentan-1-ol', 'CCCCCO', 'C5H12O', 1, 'alkohol'),
  m('hexan-1-ol', 'Hexan-1-ol', 'CCCCCCO', 'C6H14O', 1, 'alkohol'),
  m('ethandiol', 'Ethan-1,2-diol', 'OCCO', 'C2H6O2', 1, 'alkohol', ['Ethandiol', 'Glykol']),
  m('glycerin', 'Propan-1,2,3-triol', 'OCC(O)CO', 'C3H8O3', 1, 'alkohol', ['Glycerin']),
  m('cyclohexanol', 'Cyclohexanol', 'OC1CCCCC1', 'C6H12O', 2, 'alkohol'),
  m('dimethylether', 'Methoxymethan', 'COC', 'C2H6O', 1, 'ether', ['Dimethylether']),
  m('diethylether', 'Ethoxyethan', 'CCOCC', 'C4H10O', 1, 'ether', ['Diethylether']),
  m('methoxyethan', 'Methoxyethan', 'CCOC', 'C3H8O', 1, 'ether'),

  // ---------- Aldehyde, Ketone
  m('methanal', 'Methanal', 'C=O', 'CH2O', 1, 'aldehyd', ['Formaldehyd']),
  m('ethanal', 'Ethanal', 'CC=O', 'C2H4O', 1, 'aldehyd', ['Acetaldehyd']),
  m('propanal', 'Propanal', 'CCC=O', 'C3H6O', 1, 'aldehyd'),
  m('butanal', 'Butanal', 'CCCC=O', 'C4H8O', 1, 'aldehyd'),
  m('pentanal', 'Pentanal', 'CCCCC=O', 'C5H10O', 1, 'aldehyd'),
  m('benzaldehyd', 'Benzaldehyd', 'O=Cc1ccccc1', 'C7H6O', 2, 'aldehyd'),
  m('propanon', 'Propanon', 'CC(C)=O', 'C3H6O', 1, 'keton', ['Aceton']),
  m('butanon', 'Butanon', 'CCC(C)=O', 'C4H8O', 1, 'keton'),
  m('pentan-2-on', 'Pentan-2-on', 'CCCC(C)=O', 'C5H10O', 1, 'keton'),
  m('pentan-3-on', 'Pentan-3-on', 'CCC(=O)CC', 'C5H10O', 1, 'keton'),
  m('cyclohexanon', 'Cyclohexanon', 'O=C1CCCCC1', 'C6H10O', 2, 'keton'),

  // ---------- Carbonsäuren
  m('methansaeure', 'Methansäure', 'OC=O', 'CH2O2', 1, 'carbonsaeure', ['Ameisensäure']),
  m('ethansaeure', 'Ethansäure', 'CC(=O)O', 'C2H4O2', 1, 'carbonsaeure', ['Essigsäure']),
  m('propansaeure', 'Propansäure', 'CCC(=O)O', 'C3H6O2', 1, 'carbonsaeure', ['Propionsäure']),
  m('butansaeure', 'Butansäure', 'CCCC(=O)O', 'C4H8O2', 1, 'carbonsaeure', ['Buttersäure']),
  m('pentansaeure', 'Pentansäure', 'CCCCC(=O)O', 'C5H10O2', 1, 'carbonsaeure', ['Valeriansäure']),
  m('hexansaeure', 'Hexansäure', 'CCCCCC(=O)O', 'C6H12O2', 1, 'carbonsaeure', ['Capronsäure']),
  m('palmitinsaeure', 'Hexadecansäure', 'CCCCCCCCCCCCCCCC(=O)O', 'C16H32O2', 2, 'carbonsaeure', ['Palmitinsäure']),
  m('stearinsaeure', 'Octadecansäure', 'CCCCCCCCCCCCCCCCCC(=O)O', 'C18H36O2', 2, 'carbonsaeure', ['Stearinsäure']),
  m('oelsaeure', '(Z)-Octadec-9-ensäure', 'CCCCCCCC/C=C\\CCCCCCCC(=O)O', 'C18H34O2', 2, 'carbonsaeure', ['Ölsäure']),
  m('linolsaeure', 'Linolsäure', 'CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)O', 'C18H32O2', 2, 'carbonsaeure'),
  m('oxalsaeure', 'Ethandisäure', 'OC(=O)C(=O)O', 'C2H2O4', 1, 'carbonsaeure', ['Oxalsäure']),
  m('bernsteinsaeure', 'Butandisäure', 'OC(=O)CCC(=O)O', 'C4H6O4', 2, 'carbonsaeure', ['Bernsteinsäure']),
  m('adipinsaeure', 'Hexandisäure', 'OC(=O)CCCCC(=O)O', 'C6H10O4', 2, 'carbonsaeure', ['Adipinsäure']),
  m('milchsaeure', '2-Hydroxypropansäure', 'CC(O)C(=O)O', 'C3H6O3', 1, 'carbonsaeure', ['Milchsäure']),
  m('l-milchsaeure', 'L-Milchsäure', 'C[C@H](O)C(=O)O', 'C3H6O3', 2, 'carbonsaeure', ['(S)-2-Hydroxypropansäure', 'L-(+)-Milchsäure']),
  m('d-milchsaeure', 'D-Milchsäure', 'C[C@@H](O)C(=O)O', 'C3H6O3', 2, 'carbonsaeure', ['(R)-2-Hydroxypropansäure', 'D-(−)-Milchsäure']),
  m('brenztraubensaeure', '2-Oxopropansäure', 'CC(=O)C(=O)O', 'C3H4O3', 2, 'carbonsaeure', ['Brenztraubensäure']),
  m('aepfelsaeure', '2-Hydroxybutandisäure', 'OC(=O)CC(O)C(=O)O', 'C4H6O5', 2, 'carbonsaeure', ['Äpfelsäure']),
  m('weinsaeure', '2,3-Dihydroxybutandisäure', 'OC(=O)C(O)C(O)C(=O)O', 'C4H6O6', 2, 'carbonsaeure', ['Weinsäure']),
  m('l-weinsaeure', 'L-Weinsäure', 'O=C(O)[C@H](O)[C@@H](O)C(=O)O', 'C4H6O6', 2, 'carbonsaeure', ['(2R,3R)-2,3-Dihydroxybutandisäure', 'L-(+)-Weinsäure']),
  m('meso-weinsaeure', 'meso-Weinsäure', 'O=C(O)[C@@H](O)[C@@H](O)C(=O)O', 'C4H6O6', 2, 'carbonsaeure', ['(2R,3S)-2,3-Dihydroxybutandisäure']),
  m('zitronensaeure', '2-Hydroxypropan-1,2,3-tricarbonsäure', 'OC(=O)CC(O)(CC(=O)O)C(=O)O', 'C6H8O7', 1, 'carbonsaeure', ['Citronensäure', 'Zitronensäure']),
  m('acrylsaeure', 'Propensäure', 'C=CC(=O)O', 'C3H4O2', 2, 'carbonsaeure', ['Acrylsäure']),
  m('chloressigsaeure', 'Chlorethansäure', 'OC(=O)CCl', 'C2H3ClO2', 2, 'carbonsaeure', ['Chloressigsäure']),
  m('trichloressigsaeure', 'Trichlorethansäure', 'OC(=O)C(Cl)(Cl)Cl', 'C2HCl3O2', 2, 'carbonsaeure', ['Trichloressigsäure']),
  m('benzoesaeure', 'Benzoesäure', 'OC(=O)c1ccccc1', 'C7H6O2', 2, 'carbonsaeure'),
  m('salicylsaeure', '2-Hydroxybenzoesäure', 'OC(=O)c1ccccc1O', 'C7H6O3', 2, 'carbonsaeure', ['Salicylsäure']),
  m('terephthalsaeure', 'Benzol-1,4-dicarbonsäure', 'OC(=O)c1ccc(cc1)C(=O)O', 'C8H6O4', 2, 'carbonsaeure', ['Terephthalsäure']),

  // ---------- Ester, Fette
  m('methansaeuremethylester', 'Methansäuremethylester', 'COC=O', 'C2H4O2', 1, 'ester', ['Methylmethanoat']),
  m('ethansaeuremethylester', 'Ethansäuremethylester', 'COC(C)=O', 'C3H6O2', 1, 'ester', ['Methylethanoat']),
  m('ethansaeureethylester', 'Ethansäureethylester', 'CCOC(C)=O', 'C4H8O2', 1, 'ester', ['Ethylethanoat', 'Essigsäureethylester']),
  m('butansaeureethylester', 'Butansäureethylester', 'CCCC(=O)OCC', 'C6H12O2', 1, 'ester', ['Ethylbutanoat']),
  m('ethansaeurepentylester', 'Ethansäurepentylester', 'CCCCCOC(C)=O', 'C7H14O2', 1, 'ester', ['Pentylethanoat']),
  m('isoamylacetat', 'Ethansäure-3-methylbutylester', 'CC(C)CCOC(C)=O', 'C7H14O2', 2, 'ester', ['Isoamylacetat', 'Bananenaroma']),
  m('propansaeuremethylester', 'Propansäuremethylester', 'CCC(=O)OC', 'C4H8O2', 1, 'ester'),
  m('ass', '2-Acetoxybenzoesäure', 'CC(=O)Oc1ccccc1C(=O)O', 'C9H8O4', 2, 'ester', ['Acetylsalicylsäure', 'ASS']),
  m('tristearin', 'Glycerintristearat', 'CCCCCCCCCCCCCCCCCC(=O)OCC(COC(=O)CCCCCCCCCCCCCCCCC)OC(=O)CCCCCCCCCCCCCCCCC', 'C57H110O6', 2, 'ester', ['Tristearin']),

  // ---------- Stickstoffverbindungen
  m('methylamin', 'Methanamin', 'CN', 'CH5N', 2, 'amin', ['Methylamin']),
  m('ethylamin', 'Ethanamin', 'CCN', 'C2H7N', 2, 'amin', ['Ethylamin']),
  m('dimethylamin', 'N-Methylmethanamin', 'CNC', 'C2H7N', 2, 'amin', ['Dimethylamin']),
  m('trimethylamin', 'N,N-Dimethylmethanamin', 'CN(C)C', 'C3H9N', 2, 'amin', ['Trimethylamin']),
  m('hexandiamin', 'Hexan-1,6-diamin', 'NCCCCCCN', 'C6H16N2', 2, 'amin', ['Hexamethylendiamin']),
  m('anilin', 'Phenylamin', 'Nc1ccccc1', 'C6H7N', 2, 'amin', ['Anilin']),
  m('harnstoff', 'Harnstoff', 'NC(N)=O', 'CH4N2O', 1, 'amid'),
  m('ethanamid', 'Ethanamid', 'CC(N)=O', 'C2H5NO', 2, 'amid', ['Acetamid']),
  m('nitrobenzol', 'Nitrobenzol', '[O-][N+](=O)c1ccccc1', 'C6H5NO2', 2, 'aromat'),
  m('paracetamol', 'Paracetamol', 'CC(=O)Nc1ccc(O)cc1', 'C8H9NO2', 2, 'amid'),
  m('caprolactam', 'Caprolactam', 'O=C1CCCCCN1', 'C6H11NO', 2, 'amid'),
  m('coffein', 'Coffein', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', 'C8H10N4O2', 2, 'naturstoff', ['Koffein']),

  // ---------- Aminosäuren
  m('glycin', 'Glycin', 'NCC(=O)O', 'C2H5NO2', 2, 'aminosaeure', ['Aminoethansäure']),
  m('alanin', 'Alanin', 'C[C@H](N)C(=O)O', 'C3H7NO2', 2, 'aminosaeure', ['L-Alanin', '2-Aminopropansäure']),
  m('d-alanin', 'D-Alanin', 'C[C@@H](N)C(=O)O', 'C3H7NO2', 2, 'aminosaeure'),
  m('serin', 'Serin', 'N[C@@H](CO)C(=O)O', 'C3H7NO3', 2, 'aminosaeure', ['L-Serin']),
  m('cystein', 'Cystein', 'N[C@@H](CS)C(=O)O', 'C3H7NO2S', 2, 'aminosaeure', ['L-Cystein']),
  m('valin', 'Valin', 'CC(C)[C@H](N)C(=O)O', 'C5H11NO2', 2, 'aminosaeure', ['L-Valin']),
  m('leucin', 'Leucin', 'CC(C)C[C@H](N)C(=O)O', 'C6H13NO2', 2, 'aminosaeure', ['L-Leucin']),
  m('phenylalanin', 'Phenylalanin', 'N[C@@H](Cc1ccccc1)C(=O)O', 'C9H11NO2', 2, 'aminosaeure', ['L-Phenylalanin']),
  m('asparaginsaeure', 'Asparaginsäure', 'N[C@@H](CC(=O)O)C(=O)O', 'C4H7NO4', 2, 'aminosaeure', ['L-Asparaginsäure']),
  m('glutaminsaeure', 'Glutaminsäure', 'N[C@@H](CCC(=O)O)C(=O)O', 'C5H9NO4', 2, 'aminosaeure', ['L-Glutaminsäure']),
  m('lysin', 'Lysin', 'NCCCC[C@H](N)C(=O)O', 'C6H14N2O2', 2, 'aminosaeure', ['L-Lysin']),
  // Ergänzt 22.12.2026: alle 20 proteinogenen Aminosäuren (L-Form, Raumangaben nach PubChem; RDKit prüft R/S im Test)
  m('isoleucin', 'Isoleucin', 'CC[C@H](C)[C@@H](C(=O)O)N', 'C6H13NO2', 2, 'aminosaeure', ['L-Isoleucin']),
  m('threonin', 'Threonin', 'C[C@H]([C@@H](C(=O)O)N)O', 'C4H9NO3', 2, 'aminosaeure', ['L-Threonin']),
  m('methionin', 'Methionin', 'CSCC[C@@H](C(=O)O)N', 'C5H11NO2S', 2, 'aminosaeure', ['L-Methionin']),
  m('prolin', 'Prolin', 'C1C[C@H](NC1)C(=O)O', 'C5H9NO2', 2, 'aminosaeure', ['L-Prolin']),
  m('tryptophan', 'Tryptophan', 'c1ccc2c(c1)c(c[nH]2)C[C@@H](C(=O)O)N', 'C11H12N2O2', 2, 'aminosaeure', ['L-Tryptophan']),
  m('tyrosin', 'Tyrosin', 'Oc1ccc(cc1)C[C@@H](C(=O)O)N', 'C9H11NO3', 2, 'aminosaeure', ['L-Tyrosin']),
  m('histidin', 'Histidin', 'c1c([nH]cn1)C[C@@H](C(=O)O)N', 'C6H9N3O2', 2, 'aminosaeure', ['L-Histidin']),
  m('arginin', 'Arginin', 'NC(=N)NCCC[C@@H](C(=O)O)N', 'C6H14N4O2', 2, 'aminosaeure', ['L-Arginin']),
  m('asparagin', 'Asparagin', 'NC(=O)C[C@@H](C(=O)O)N', 'C4H8N2O3', 2, 'aminosaeure', ['L-Asparagin']),
  m('glutamin', 'Glutamin', 'NC(=O)CC[C@@H](C(=O)O)N', 'C5H10N2O3', 2, 'aminosaeure', ['L-Glutamin']),
  m('glycin-zwitterion', 'Glycin (Zwitterion)', '[NH3+]CC(=O)[O-]', 'C2H5NO2', 2, 'aminosaeure'),

  // ---------- Kohlenhydrate
  m('glucose-kette', 'Glucose (Kettenform)', 'OC[C@@H](O)[C@@H](O)[C@H](O)[C@@H](O)C=O', 'C6H12O6', 1, 'kohlenhydrat', ['Traubenzucker']),
  m('alpha-glucose', 'α-Glucose', 'OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O', 'C6H12O6', 2, 'kohlenhydrat'),
  m('beta-glucose', 'β-Glucose', 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O', 'C6H12O6', 2, 'kohlenhydrat'),
  m('d-glycerinaldehyd', 'D-Glycerinaldehyd', 'O=C[C@H](O)CO', 'C3H6O3', 2, 'kohlenhydrat', ['(R)-2,3-Dihydroxypropanal', 'D-Glyceraldehyd']),
  m('l-glycerinaldehyd', 'L-Glycerinaldehyd', 'O=C[C@@H](O)CO', 'C3H6O3', 2, 'kohlenhydrat', ['(S)-2,3-Dihydroxypropanal', 'L-Glyceraldehyd']),
  m('galactose-kette', 'Galactose (Kettenform)', 'O=C[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)CO', 'C6H12O6', 2, 'kohlenhydrat', ['Galaktose']),
  m('alpha-galactose', 'α-Galactose', 'OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@H]1O', 'C6H12O6', 2, 'kohlenhydrat'),
  m('beta-galactose', 'β-Galactose', 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@H]1O', 'C6H12O6', 2, 'kohlenhydrat'),
  m('mannose-kette', 'Mannose (Kettenform)', 'O=C[C@@H](O)[C@@H](O)[C@H](O)[C@H](O)CO', 'C6H12O6', 2, 'kohlenhydrat'),
  m('fructose-kette', 'Fructose (Kettenform)', 'OC[C@@H](O)[C@@H](O)[C@H](O)C(=O)CO', 'C6H12O6', 1, 'kohlenhydrat', ['Fruchtzucker']),
  m('alpha-fructose', 'α-Fructose', 'OC[C@H]1O[C@@](O)(CO)[C@@H](O)[C@@H]1O', 'C6H12O6', 2, 'kohlenhydrat', ['α-Fructofuranose']),
  m('beta-fructose', 'β-Fructose', 'OC[C@H]1O[C@](O)(CO)[C@@H](O)[C@@H]1O', 'C6H12O6', 2, 'kohlenhydrat', ['β-Fructofuranose']),
  m('ribose-kette', 'Ribose (Kettenform)', 'OC[C@@H](O)[C@@H](O)[C@@H](O)C=O', 'C5H10O5', 2, 'kohlenhydrat'),
  m('alpha-ribose', 'α-Ribose', 'OC[C@H]1O[C@H](O)[C@H](O)[C@@H]1O', 'C5H10O5', 2, 'kohlenhydrat', ['α-Ribofuranose']),
  m('beta-ribose', 'β-Ribose', 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H]1O', 'C5H10O5', 2, 'kohlenhydrat', ['β-Ribofuranose']),
  m('desoxyribose-kette', 'Desoxyribose (Kettenform)', 'O=CC[C@H](O)[C@H](O)CO', 'C5H10O4', 2, 'kohlenhydrat', ['2-Desoxyribose']),
  m('beta-desoxyribose', 'β-Desoxyribose', 'OC[C@H]1O[C@@H](O)C[C@@H]1O', 'C5H10O4', 2, 'kohlenhydrat', ['β-2-Desoxyribofuranose']),
  // Ergänzt 22.12.2026: Triosen, Tetrosen, weitere Pentosen (D-Formen, Kettenform)
  m('dihydroxyaceton', 'Dihydroxyaceton', 'OCC(=O)CO', 'C3H6O3', 2, 'kohlenhydrat', ['1,3-Dihydroxypropanon', 'Dihydroxypropanon']),
  m('erythrose-kette', 'Erythrose (Kettenform)', 'O=C[C@H](O)[C@H](O)CO', 'C4H8O4', 2, 'kohlenhydrat', ['D-Erythrose']),
  m('threose-kette', 'Threose (Kettenform)', 'O=C[C@@H](O)[C@H](O)CO', 'C4H8O4', 2, 'kohlenhydrat', ['D-Threose']),
  m('xylose-kette', 'Xylose (Kettenform)', 'O=C[C@H](O)[C@@H](O)[C@H](O)CO', 'C5H10O5', 2, 'kohlenhydrat', ['D-Xylose', 'Holzzucker']),
  m('arabinose-kette', 'Arabinose (Kettenform)', 'O=C[C@@H](O)[C@H](O)[C@H](O)CO', 'C5H10O5', 2, 'kohlenhydrat', ['D-Arabinose']),
  m('saccharose', 'Saccharose', 'OC[C@H]1O[C@@](CO)(O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@@H](O)[C@@H]1O', 'C12H22O11', 2, 'kohlenhydrat', [
    'Haushaltszucker'
  ]),
  m('maltose', 'Maltose', 'OC[C@H]1O[C@H](O[C@H]2[C@H](O)[C@@H](O)[C@H](O)O[C@@H]2CO)[C@H](O)[C@@H](O)[C@@H]1O', 'C12H22O11', 2, 'kohlenhydrat', [
    'Malzzucker'
  ]),

  m('lactose', 'Lactose', 'OC[C@H]1O[C@@H](O[C@H]2[C@H](O)[C@@H](O)[C@H](O)O[C@@H]2CO)[C@H](O)[C@@H](O)[C@H]1O', 'C12H22O11', 2, 'kohlenhydrat', [
    'Milchzucker',
    'Laktose'
  ]),

  // ---------- Aromaten
  m('benzol', 'Benzol', 'c1ccccc1', 'C6H6', 2, 'aromat'),
  m('toluol', 'Methylbenzol', 'Cc1ccccc1', 'C7H8', 2, 'aromat', ['Toluol']),
  m('phenol', 'Phenol', 'Oc1ccccc1', 'C6H6O', 2, 'aromat', ['Hydroxybenzol']),
  m('styrol', 'Ethenylbenzol', 'C=Cc1ccccc1', 'C8H8', 2, 'aromat', ['Styrol']),
  m('naphthalin', 'Naphthalin', 'c1ccc2ccccc2c1', 'C10H8', 2, 'aromat'),
  m('chlorbenzol', 'Chlorbenzol', 'Clc1ccccc1', 'C6H5Cl', 2, 'aromat'),
  m('brombenzol', 'Brombenzol', 'Brc1ccccc1', 'C6H5Br', 2, 'aromat'),
  m('vanillin', 'Vanillin', 'COc1cc(C=O)ccc1O', 'C8H8O3', 2, 'aromat'),

  // ---------- Weitere Stoffe aus dem Unterricht
  m('ibuprofen', 'Ibuprofen', 'CC(C)Cc1ccc(cc1)C(C)C(=O)O', 'C13H18O2', 2, 'naturstoff'),
  m('limonen', 'Limonen', 'CC1=CCC(CC1)C(C)=C', 'C10H16', 2, 'naturstoff'),
  m('natriumstearat', 'Natriumoctadecanoat', 'CCCCCCCCCCCCCCCCCC(=O)[O-].[Na+]', 'C18H35NaO2', 2, 'tensid', ['Natriumstearat', 'Kernseife']),
  m('phenolphthalein', 'Phenolphthalein', 'O=C1OC(c2ccccc12)(c1ccc(O)cc1)c1ccc(O)cc1', 'C20H14O4', 2, 'farbstoff'),
  m('indigo', 'Indigo', 'O=C1C(Nc2ccccc12)=C1Nc2ccccc2C1=O', 'C16H10N2O2', 2, 'farbstoff'),
  m('beta-carotin', 'β-Carotin', 'CC1=C(C(C)(C)CCC1)/C=C/C(C)=C/C=C/C(C)=C/C=C/C=C(C)/C=C/C=C(C)/C=C/C1=C(C)CCCC1(C)C', 'C40H56', 2, 'farbstoff')
]

const norm = (t: string): string =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9αβ]/g, '')

/** Molekül zu einem Namen (IUPAC oder Trivialname, ohne Groß-/Kleinschreibung, Bindestriche, Akzente) */
export function molekuelZuName(name: string): Molekuel | undefined {
  const n = norm(name)
  if (!n) return undefined
  return MOLEKUELE.find((x) => norm(x.name) === n || x.id === n || (x.auch ?? []).some((a) => norm(a) === n))
}

export const molekuelVon = (id: string): Molekuel | undefined => MOLEKUELE.find((x) => x.id === id)
