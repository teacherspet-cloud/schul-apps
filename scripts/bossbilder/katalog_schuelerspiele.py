"""Bildkatalog für die Schülerspiele (Spiele-Grafik, 22.12.2026, Plan vom 18.11.2026 mit der Lehrkraft abgestimmt):
Hintergründe für Fallende Wörter, Wortraten, Schiffe versenken, Wörterturm, Fluchtraum und die Memory-Rückseite, dazu
drei Requisitenbögen (Schiffe; Spritzer/Treffer/Turmstein/Schlüssel; Truhe/Schloss/Tür/Karte). Tauziehen und Staffel
nutzen die Szenen der Klassenspiele.

  python -I katalog_schuelerspiele.py <ausgabeordner>   → <name>.txt, auftraege.txt („name|")

Dateinamen in der App (freistellen.py): szene-sp-<id> (Hintergrund, nicht freigestellt), req-<ding>.
"""
import os
import re
import sys

from katalog_szenen import GRUEN, OHNE, STIL


def hg(format_, inhalt):
    return f"""A background for a learning game for school children, {STIL}. {format_}.
{inhalt}
Slightly calm and less saturated in the middle so that text and small game pieces placed on top stay readable.
{OHNE}"""


def bogen(titel, felder):
    return f"""Sprite sheet of four separate game props for a {titel}, stylized 3D cartoon render with soft lighting and rich colours, each prop centred in its own quadrant of a 2x2 grid with generous empty space around it, nothing crossing quadrant boundaries:
top-left: {felder[0]};
top-right: {felder[1]};
bottom-left: {felder[2]};
bottom-right: {felder[3]}.
{GRUEN}"""


KATALOG = [
    ("szene-sp-fallend", hg("Landscape 16:9", "Scene: a friendly blue sky with soft white clouds; at the very bottom edge the colourful rooftops of a small town. The upper four fifths are open, empty sky where words will fall from the top.")),
    ("szene-sp-wortraten", hg("Landscape 16:9", "Scene: a cosy cottage garden in spring with a wooden fence, flower beds at the left and right edges and a small garden shed; the centre is a calm lawn with open space.")),
    ("szene-sp-schiffe", hg("Square 1:1", "Scene: top-down view straight down onto calm open sea water, turquoise to deep blue with subtle waves and light sparkles. No islands, no ships, no coast. Even and uniform everywhere so that a grid can be drawn over it.")),
    ("szene-sp-turm", hg("Landscape 16:9", "Scene: the courtyard of a castle building site seen from the side: wooden scaffolding and a wooden crane at the far left and right edges, castle walls behind, sky above. In the bottom centre a flat, empty stone platform on which a tall tower of blocks will be stacked later; the whole centre column above it stays open and empty.")),
    ("szene-sp-fluchtraum", hg("Landscape 16:9", "Scene: a mysterious old study used as an escape room, seen from the front: a big locked wooden door in the centre back, tall bookshelves, a desk with a green-shaded lamp, a wall clock and an old globe; warm dim light.")),
    ("szene-sp-karte", """A single square card back design for a memory card game for school children, Square 1:1, full-bleed: a symmetrical ornamental pattern of small stars, swirls and a central compass-rose-like emblem in deep blue, teal and gold, with a thin golden border. Flat, decorative, readable at small sizes.
Absolutely no text, letters, numbers, logos or watermark."""),
    ("requisiten-c", bogen("ship battle game seen from straight above (top-down)", [
        "a small wooden rowing boat seen from straight above, pointing to the right, short (about 2 units long)",
        "a small red fishing boat seen from straight above, pointing to the right (about 3 units long)",
        "a white ferry seen from straight above, pointing to the right (about 4 units long)",
        "a long blue cargo ship with coloured containers seen from straight above, pointing to the right (about 5 units long)",
    ])),
    ("requisiten-d", bogen("children's word game", [
        "a white water splash with droplets, seen from above",
        "a small cartoon fire with grey smoke puffs (a hit marker), friendly, not scary",
        "one rectangular grey castle stone brick seen from the front, slightly rounded edges",
        "an old golden key with an ornate bow",
    ])),
    ("requisiten-e", bogen("escape room game for children", [
        "an open wooden treasure chest with a warm golden glow inside (no coins with symbols)",
        "a closed heavy iron padlock",
        "an open wooden door seen from the front with bright light shining through",
        "an old rolled-out paper map with a dotted path and a red cross (no writing)",
    ])),
]

if __name__ == "__main__":
    ziel = sys.argv[1]
    os.makedirs(ziel, exist_ok=True)
    with open(os.path.join(ziel, "auftraege.txt"), "w", newline="\n", encoding="utf-8") as f:
        for name, text in KATALOG:
            assert re.fullmatch(r"[a-z0-9-]+", name), name
            f.write(f"{name}|\n")
            with open(os.path.join(ziel, f"{name}.txt"), "w", newline="\n", encoding="utf-8") as g:
                g.write(text)
    print(len(KATALOG), "Aufträge")
