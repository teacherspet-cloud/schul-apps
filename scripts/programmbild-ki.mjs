// Entwürfe für Programmbilder über die Bild-KI der App (02.10.2026) – mit dem KI-Zugang der
// Lehrkraft, in einem Wegwerf-Profil (Kopie von settings.json, secrets.json und „Local State",
// siehe tests/e2e/praxis-04-echt.mjs). Verbraucht Bild-Kontingent: nur auf Wunsch der Lehrkraft.
//
//   node scripts/bauen.mjs && node scripts/programmbild-ki.mjs <Ausgabeordner> <id> [<id> …] [--anzahl=2]
//
// Ergebnis: <Ausgabeordner>/<id>-<n>.png. Die gewählten Bilder als <id>.png in einen Ordner legen
// und mit `npx electron scripts/programmbilder.mjs <Ordner>` zu Kachelbildern machen.
import { _electron as electron } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const STIL =
  'A single glossy 3D app icon in the style of modern macOS / iOS icons: a rounded-square (squircle) tile with a soft vertical colour gradient, subtle top highlight and slight thickness, ' +
  'on a plain flat white background, centred, no text, no letters, no words, no watermark. On the tile, clean white and light-grey objects with soft shadows, friendly and simple, ' +
  'matching a set of school app icons (worksheet with a pencil on blue, speech bubbles on green, letter with fountain pen on yellow).'

// Szenenbilder der Klassenspiele (03.11.2026, Wunsch der Lehrkraft: „motivierend", Bild oben auf jeder Karte im
// Startfenster). Querformat: Motiv in einem breiten Band in der Mitte, oben und unten nur Himmel/Boden – wird auf 16:9
// zugeschnitten (scripts/klassenspielbilder.mjs).
const STIL_SZENE =
  'A vibrant, joyful 3D cartoon illustration in the style of a modern animated family film (soft global lighting, rounded shapes, rich saturated colours, gentle depth of field). ' +
  'Wide cinematic landscape composition: all important elements sit in a horizontal band through the middle of the image, the top and bottom quarters contain only sky, background or ground so the image can be cropped to 16:9. ' +
  'Characters are diverse, friendly school children aged 10 to 14 in casual clothes, seen from a distance, energetic and happy, working together. ' +
  'Full-bleed scene with a colourful background (no white background, no frame, no border). Absolutely no text, no letters, no numbers, no words, no logos, no watermark.'

const MOTIVE = {
  'klassenspiel-expedition':
    'Scene: a whole school class climbing a friendly snowy mountain together on a winding trail, roped team, a few small tents as camps along the path, ' +
    'the first children are just planting a big colourful flag on the sunny summit, the others cheer from below; blue sky with small clouds.',
  'klassenspiel-boss':
    'Scene: a big, cute but grumpy purple dragon (not scary, child-friendly) with a glowing shield, facing a group of school children who throw sparkling glowing stars and light bolts at it together; ' +
    'the dragon looks surprised and a little dizzy; a castle courtyard at sunset with warm light.',
  'klassenspiel-rennen':
    'Scene: a tug-of-war on a green meadow – two teams of school children, one in red shirts, one in blue shirts, pulling hard on a thick rope with a ribbon marker in the middle, ' +
    'laughing and leaning back; in the background a colourful running track with lanes and a finish arch with balloons (no text).',
  'klassenspiel-puzzle':
    'Scene: four school children around a table, each holding a giant colourful jigsaw puzzle piece, about to click them together into one glowing complete puzzle in the middle; ' +
    'light sparkles where the pieces connect; bright classroom with plants, warm and cheerful.',
  'klassenspiel-rekord':
    'Scene: a whole school class jumping and cheering together in front of a giant golden trophy and a big glowing upward arrow made of light, confetti falling; ' +
    'in the background a stadium-like scoreboard showing only bright coloured bars (no numbers, no text).',
  'klassenspiel-gebiet':
    'Scene: a large colourful board-game island map seen from slightly above, divided into square fields in four team colours (red, blue, green, yellow) with small golden stars on some fields; ' +
    'little children figures in team colours plant small flags on fields; sea around the island, sunny.',
  'klassenspiel-turnier':
    'Scene: several small round tables in a bright gym hall, at each table three children compete in a friendly quiz duel pressing big round buzzers, ' +
    'one table celebrates with raised arms; colourful pennants and little trophies on the tables; energetic tournament atmosphere.',
  'klassenspiel-wette':
    'Scene: a cheerful game-show stage with spotlights, school children at podiums placing glowing poker-style chips stacked in heights of one, two and three onto their podiums with confident smiles; ' +
    'confetti and colourful lights, a big friendly question-mark shaped lamp hanging above (only the symbol ?, no letters).',

  // 12.10.2026: App „Grammatikformen" (Organisation; Kachelfarbe grape wie Grammatiktraining)
  grammatikformen:
    'Tile colour: grape purple (#cc5de8 to #9c36b5). Motif: a closed white textbook standing upright with three coloured bookmark tabs sticking out of the top, ' +
    'next to it a small white card with two short grey lines and a green check mark, and a tiny white puzzle piece in front.',
  // 10.12.2026: Hörtexte (Kachelfarbe pink) und Lernvideos (rot) – entstanden über die Bild-KI des VPS-Kontos, Entwurf 1
  hoertexte:
    'Tile colour: pink (#f06595 to #c2255c). Motif: a pair of white over-ear headphones resting around a white sheet of paper with three short grey text lines, ' +
    'next to it a small round white play button and a gentle sound wave in light pink rising from the headphones.',
  lernvideos:
    'Tile colour: red (#ff6b6b to #e03131). Motif: a white video screen (rounded rectangle on a small stand) showing a simple presentation slide with two short grey lines and a small bar chart, ' +
    'a large round white play button overlapping its lower right corner, and in front a small white film clapperboard.',
  // 18.12.2026: „Form des Materials" im Arbeitsblatt – über die Bild-KI des VPS-Kontos, Entwurf 1
  'form-blatt':
    'Tile colour: blue (#4dabf7 to #1c7ed6). Motif: a single white sheet of paper with a folded top right corner and three short light-grey lines, a yellow pencil lying diagonally across its lower right corner.',
  'form-escape':
    'Tile colour: warm orange (#ffa94d to #e8590c). Motif: a large closed white padlock with a round keyhole in the centre, a small golden key leaning against its lower right side.',
  'form-rollenspiel':
    'Tile colour: violet (#9775fa to #6741d9). Motif: two white theatre masks side by side, slightly overlapping – one smiling, one thoughtful – each with a small light-lilac ribbon, simple and friendly (not scary).',
  // 25.12.2026: Geschichtserzählung als Form des Materials – Bild-KI des VPS-Kontos, Entwurf 2
  'form-erzaehlung':
    'Tile colour: fresh teal green (#38d9a9 to #0ca678). Motif: an open white storybook seen slightly from the front, from its pages rises a small curling white parchment scroll; next to the book a white quill pen, and three gentle light-mint sound-wave arcs float above the book as if the story is being told aloud.',
  // 19.10.2026: App „Sprechprüfungen" (Organisation; Kachelfarbe grape)
  sprechpruefungen:
    'Tile colour: grape purple (#cc5de8 to #9c36b5). Motif: a classic white studio microphone on a small stand in the centre, ' +
    'behind it two overlapping speech bubbles (one white, one light lilac) as if two people are talking, ' +
    'and in front a small white clipboard with a short rating scale of five dots, three of them filled in green.',
  // 12.10.2026: Kopf der Startseite (Begrüßung + Tagesleiste, Wunsch der Lehrkraft)
  startseite:
    'Tile colour: warm morning gradient from soft yellow to orange (#ffd43b to #fd7e14). Motif: a small friendly white school building with a round clock above the door, ' +
    'a half sun rising behind it, in front an open white planner with a few coloured dots and a white coffee cup with a little steam.',
  onlinetest:
    'Tile colour: teal (#12b886 to #0c8599). Motif: a white tablet computer standing slightly tilted, its screen shows a short checklist with two green check marks and one empty box; ' +
    'in front of the tablet a small round white stopwatch with a teal hand; a tiny QR-code sticker in the corner of the tablet.',
  verwaltung:
    'Tile colour: slate grey-blue (#868e96 to #495057). Motif: a large white gear wheel, in front of it two simple white person silhouettes (head and shoulders) ' +
    'and a small golden key leaning against the gear.',
  // 03.10.2026: Unterrichtsreihe (Lernpfad) und „Meine Ergebnisse" im Schülerbereich
  unterrichtsreihe:
    'Tile colour: indigo (#5c7cfa to #3b5bdb). Motif: a winding white path seen from above that climbs from the lower left to the upper right like a board-game trail, ' +
    'with four round white stepping stones on it, the first two marked with small green check marks; at the top end a small golden flag on a pole.',
  ergebnisse:
    'Tile colour: warm orange to coral (#ff922b to #f76707). Motif: a white sheet of paper with a large friendly green check mark and three short grey lines, ' +
    'in front of it a small golden medal with a ribbon and a tiny white bar chart with three rising bars.',
  // 03.10.2026 abends: neue Apps und die vier Obermenüs der Leiste (Wunsch der Lehrkraft)
  laufendereihen:
    'Tile colour: violet (#9775fa to #7048e8). Motif: a white board with three horizontal progress bars of different lengths, filled in green, ' +
    'the longest ending at a small golden flag; in front a small round white clock.',
  freigaben:
    'Tile colour: bright blue (#4dabf7 to #1c7ed6). Motif: a white worksheet with grey lines and a pencil, from which a curved white arrow leads to two small white tablets ' +
    'standing side by side, each showing the same tiny worksheet.',
  vokabeltraining:
    'Tile colour: warm orange (#ffa94d to #f76707). Motif: a white index-card box (vocabulary card file) seen at an angle, with coloured divider tabs (red, yellow, green) ' +
    'and cards inside; one card is lifted out above the box and shows a green check mark.',
  // 21.12.2026: Sprachenlernen (Vokabeln + Grammatik je Kurs, Kachelfarbe orange wie das Vokabeltraining)
  sprachenlernen:
    'Tile colour: warm orange (#ffa94d to #f76707). Motif: two overlapping white rounded speech bubbles (blank, no letters), the front one with three short coloured stripes (blue, yellow, green) ' +
    'like sentence parts; in front of them a small white vocabulary card with a green check mark and a tiny white globe at the lower left.',
  'gruppe-unterricht':
    'Tile colour: fresh green (#51cf66 to #2f9e44). Motif: a dark green school chalkboard on a light wooden frame with a simple white chalk drawing of a sun and a tree, ' +
    'a piece of white chalk on the ledge and a small red apple in front.',
  'gruppe-planung':
    'Tile colour: sky blue (#74c0fc to #1971c2). Motif: an open white spiral-bound planner with a calendar grid, some days marked with small coloured dots, ' +
    'a yellow pencil and a short ruler lying diagonally across it.',
  'gruppe-pruefung':
    'Tile colour: rose red (#ff8787 to #e03131). Motif: a white clipboard holding a test sheet with short grey lines, three of them with red check marks; ' +
    'a red pen leaning against the clipboard and a small round white stopwatch.',
  'gruppe-verwaltung':
    'Tile colour: cool grey (#adb5bd to #495057). Motif: a white filing cabinet with two drawers, the top drawer slightly open showing coloured folders (blue, yellow, green), ' +
    'and a small silver gear wheel in front.',
  // 06.10.2026: „Meine Klassen" (Verwaltung) – Lernstand der eigenen Klassen auf einen Blick
  meineklassen:
    'Tile colour: emerald to ocean blue (#20c997 to #1c7ed6). Motif: three simple white person silhouettes (head and shoulders) of different heights standing side by side in front of ' +
    'a white board with a small bar chart of three rising bars (green, yellow, green); a small round golden badge with a white check mark at the upper right of the board.',
  // 07.10.2026: Grammatiktraining (Lern-App der Lernenden, Kachelfarbe grape wie in der Leiste)
  grammatiktraining:
    'Tile colour: grape purple (#cc5de8 to #9c36b5). Motif: three chunky rounded white building blocks lying in a row and snapping together like sentence parts, ' +
    'each block with a coloured stripe on top (blue, yellow, green) and no letters; above them a small white dumbbell for training and a green check mark badge at the upper right.',
  // 03.10.2026: Vokabelspiele („Spielen mit deinen Wörtern")
  'spiel-memory':
    'Tile colour: coral red (#ff8787 to #e03131). Motif: four white memory cards in a 2 by 2 grid, two of them turned face up showing a matching pair (a small sun symbol on both), two face down with a question mark.',
  'spiel-zuordnen':
    'Tile colour: purple (#cc5de8 to #9c36b5). Motif: two short columns of three white rounded word tiles (blank, no letters), connected left to right by two curved white lines; a small white stopwatch in the corner.',
  'spiel-blitz':
    'Tile colour: sunny yellow (#ffd43b to #f59f00). Motif: a big white lightning bolt in front of a round white clock face with a short orange segment, small sparkles around.',
  'spiel-satz':
    'Tile colour: cyan (#3bc9db to #0c8599). Motif: four white jigsaw puzzle pieces in a row, the last one slightly lifted and about to click into place, each with a short grey line suggesting a word.',
  'spiel-wortraten':
    'Tile colour: pink (#f783ac to #d6336c). Motif: a friendly white flower with seven petals, one petal gently falling off; below it three white letter tiles with blank spaces (no letters), like a word-guessing game.',
  'spiel-kreuzwort':
    'Tile colour: indigo (#748ffc to #4263eb). Motif: a white crossword grid with a few crossing rows of squares, some squares filled with small blue dots instead of letters, a yellow pencil lying diagonally.',
  'spiel-fallend':
    'Tile colour: teal (#38d9a9 to #099268). Motif: three white rounded word bubbles (blank) falling from the top at different heights with small motion lines, and a white keyboard key at the bottom.',
  'spiel-suchsel':
    'Tile colour: lime green (#a9e34b to #66a80f). Motif: a white square grid of small tiles (no letters, just light grey squares) with one diagonal row and one horizontal row highlighted in bright yellow, a small magnifying glass in front.'
}

const out = resolve(process.argv[2] ?? 'test-results/programmbilder')
const anzahl = Number(process.argv.find((a) => a.startsWith('--anzahl='))?.slice(9) ?? 2)
const ids = process.argv.slice(3).filter((a) => !a.startsWith('--'))
if (!ids.length || ids.some((i) => !MOTIVE[i])) {
  console.error(`Bitte Programme angeben: ${Object.keys(MOTIVE).join(', ')}`)
  process.exit(1)
}
mkdirSync(out, { recursive: true })
const echt = join(process.env.APPDATA ?? '', 'schul-apps')
const userData = mkdtempSync(join(tmpdir(), 'schulapps-bilder-'))
for (const f of ['settings.json', 'secrets.json', 'Local State']) if (existsSync(join(echt, f))) copyFileSync(join(echt, f), join(userData, f))
// --codex=<Pfad> (19.10.2026): Codex-Programm des ChatGPT-Abos, wenn es nicht im Suchpfad der App liegt (z. B. aus der Codex-App)
const codex = process.argv.find((a) => a.startsWith('--codex='))?.slice(8)
if (codex && existsSync(join(userData, 'settings.json'))) {
  const s = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  s.ai.cliPaths = { ...(s.ai.cliPaths ?? {}), openai: codex }
  writeFileSync(join(userData, 'settings.json'), JSON.stringify(s))
}
const app = await electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env, SCHULAPPS_KI_ATTRAPPE: '' } })
try {
  // Das erste Fenster kann ein Zwischenfenster sein – das Hauptfenster hat window.api
  let page = null
  for (let i = 0; i < 60 && !page; i++) {
    for (const w of app.windows()) if (await w.evaluate(() => Boolean(window.api?.ai?.image)).catch(() => false)) page = w
    if (!page) await new Promise((r) => setTimeout(r, 500))
  }
  if (!page) throw new Error('Kein Hauptfenster mit window.api gefunden.')
  for (const id of ids) {
    for (let n = 1; n <= anzahl; n++) {
      const t0 = Date.now()
      const dataUrl = await page.evaluate((prompt) => window.api.ai.image(prompt), `${id.startsWith('klassenspiel-') ? STIL_SZENE : STIL}\n\n${MOTIVE[id]}`)
      const datei = join(out, `${id}-${n}.png`)
      writeFileSync(datei, Buffer.from(String(dataUrl).split(',')[1] ?? '', 'base64'))
      console.log(`${datei} (${Math.round((Date.now() - t0) / 1000)} s)`)
    }
  }
} finally {
  await app.close()
  rmSync(userData, { recursive: true, force: true })
}
