"""Hand-curated artist -> (genre, origin) map.

Spotify's extended streaming history contains no genre field; genre only comes
from the Web API's artist endpoint, which needs auth and a network round-trip.
This map is the offline stand-in: the ~260 most-played artists in this archive,
labelled by hand. They account for ~79% of total listening time, so the genre
breakdown is real even though it is not exhaustive.

Anything absent is reported as "Etiketlenmedi" rather than silently dropped —
the coverage number is shown on every genre chart.

origin: "TR" for Turkish acts, "INT" otherwise.
"""

from __future__ import annotations

CLASSIC = "Klasik Rock"
PROG = "Prog Rock"
PSYCH = "Psychedelic / Blues Rock"
HARD = "Hard Rock"
METAL = "Heavy Metal"
EXTREME = "Thrash / Extreme Metal"
GRUNGE = "Grunge / Alternative"
NU = "Nu-Metal / Rap Metal"
STONER = "Stoner / Desert Rock"
PUNK = "Punk / Post-Punk"
BLUES = "Blues"
ANADOLU = "Anadolu Rock"
TR_ROCK = "Türkçe Rock"
TR_INDIE = "Türkçe Indie"
TR_RAP = "Türkçe Rap"
TR_POP = "Türkçe Pop / Folk"
HIPHOP = "Hip-Hop"
REGGAE = "Reggae / Dub"
FUNK = "Funk / Soul"
ELECTRO = "Elektronik"
TRIPHOP = "Trip-Hop / Downtempo"
INDIE = "Indie / Pop"
FOLK = "Folk / Country"

UNLABELLED = "Etiketlenmedi"

# fmt: off
ARTISTS: dict[str, tuple[str, str]] = {
    # --- progressive / classic rock canon ---------------------------------
    "Pink Floyd": (PROG, "INT"),
    "David Gilmour": (PROG, "INT"),
    "Camel": (PROG, "INT"),
    "Eloy": (PROG, "INT"),
    "King Crimson": (PROG, "INT"),
    "Rush": (PROG, "INT"),
    "The Moody Blues": (PROG, "INT"),
    "Procol Harum": (PROG, "INT"),
    "Titanic": (PROG, "INT"),
    "Pain of Salvation": (PROG, "INT"),
    "Opeth": (PROG, "INT"),
    "TOOL": (PROG, "INT"),
    "Frank Zappa": (PROG, "INT"),
    "Break of Reality": (PROG, "INT"),

    "Led Zeppelin": (CLASSIC, "INT"),
    "The Rolling Stones": (CLASSIC, "INT"),
    "The Beatles": (CLASSIC, "INT"),
    "Queen": (CLASSIC, "INT"),
    "The Who": (CLASSIC, "INT"),
    "Fleetwood Mac": (CLASSIC, "INT"),
    "Dire Straits": (CLASSIC, "INT"),
    "Mark Knopfler": (CLASSIC, "INT"),
    "Lynyrd Skynyrd": (CLASSIC, "INT"),
    "Creedence Clearwater Revival": (CLASSIC, "INT"),
    "ZZ Top": (CLASSIC, "INT"),
    "Eagles": (CLASSIC, "INT"),
    "Crosby, Stills, Nash & Young": (CLASSIC, "INT"),
    "The Byrds": (CLASSIC, "INT"),
    "The Mamas & The Papas": (CLASSIC, "INT"),
    "Bee Gees": (CLASSIC, "INT"),
    "David Bowie": (CLASSIC, "INT"),
    "John Lennon": (CLASSIC, "INT"),
    "Elvis Presley": (CLASSIC, "INT"),
    "Chuck Berry": (CLASSIC, "INT"),
    "Status Quo": (CLASSIC, "INT"),
    "Foghat": (CLASSIC, "INT"),
    "Grand Funk Railroad": (CLASSIC, "INT"),
    "Boney M.": (CLASSIC, "INT"),
    "Laura Branigan": (CLASSIC, "INT"),
    "Joe Cocker": (CLASSIC, "INT"),
    "Sting": (CLASSIC, "INT"),
    "The Police": (CLASSIC, "INT"),
    "Talking Heads": (CLASSIC, "INT"),

    # --- psychedelic & blues rock -----------------------------------------
    "The Doors": (PSYCH, "INT"),
    "Jimi Hendrix": (PSYCH, "INT"),
    "Cream": (PSYCH, "INT"),
    "Steppenwolf": (PSYCH, "INT"),
    "Ten Years After": (PSYCH, "INT"),
    "The Animals": (PSYCH, "INT"),
    "Jefferson Airplane": (PSYCH, "INT"),
    "Blue Öyster Cult": (PSYCH, "INT"),
    "Spooky Tooth": (PSYCH, "INT"),
    "Rare Earth": (PSYCH, "INT"),
    "Janis Joplin": (PSYCH, "INT"),
    "Santana": (PSYCH, "INT"),
    "Iggy Pop": (PSYCH, "INT"),
    "Tame Impala": (PSYCH, "INT"),
    "Khruangbin": (PSYCH, "INT"),

    "Stevie Ray Vaughan": (BLUES, "INT"),
    "B.B. King": (BLUES, "INT"),
    "Albert King": (BLUES, "INT"),
    "Eric Clapton": (BLUES, "INT"),
    "Gary Moore": (BLUES, "INT"),
    "Rory Gallagher": (BLUES, "INT"),
    "Roy Buchanan": (BLUES, "INT"),
    "Kenny Wayne Shepherd": (BLUES, "INT"),
    "George Thorogood & The Destroyers": (BLUES, "INT"),
    "The Record Company": (BLUES, "INT"),
    "Richie Kotzen": (BLUES, "INT"),

    # --- hard rock ---------------------------------------------------------
    "Deep Purple": (HARD, "INT"),
    "Guns N' Roses": (HARD, "INT"),
    "AC/DC": (HARD, "INT"),
    "Aerosmith": (HARD, "INT"),
    "Scorpions": (HARD, "INT"),
    "Rainbow": (HARD, "INT"),
    "KISS": (HARD, "INT"),
    "Bon Jovi": (HARD, "INT"),
    "Skid Row": (HARD, "INT"),
    "Whitesnake": (HARD, "INT"),
    "Slash": (HARD, "INT"),
    "Alice Cooper": (HARD, "INT"),
    "Greta Van Fleet": (HARD, "INT"),
    "Halestorm": (HARD, "INT"),
    "Fit For Rivals": (HARD, "INT"),
    "Jet": (HARD, "INT"),
    "The Heavy": (HARD, "INT"),
    "Zayde Wølf": (HARD, "INT"),
    "The Trigger Code": (HARD, "INT"),
    "Hypnogaja": (HARD, "INT"),

    # --- heavy metal -------------------------------------------------------
    "Iron Maiden": (METAL, "INT"),
    "Black Sabbath": (METAL, "INT"),
    "Motörhead": (METAL, "INT"),
    "Dio": (METAL, "INT"),
    "Ozzy Osbourne": (METAL, "INT"),
    "Black Label Society": (METAL, "INT"),
    "Zakk Wylde": (METAL, "INT"),
    "John 5": (METAL, "INT"),
    "Sabaton": (METAL, "INT"),
    "Manowar": (METAL, "INT"),
    "Blind Guardian": (METAL, "INT"),
    "Iced Earth": (METAL, "INT"),
    "Bruce Dickinson": (METAL, "INT"),
    "Avenged Sevenfold": (METAL, "INT"),
    "Volbeat": (METAL, "INT"),
    "Rammstein": (METAL, "INT"),

    "Metallica": (EXTREME, "INT"),
    "Megadeth": (EXTREME, "INT"),
    "Pantera": (EXTREME, "INT"),
    "Slayer": (EXTREME, "INT"),
    "Death": (EXTREME, "INT"),
    "DOWN": (EXTREME, "INT"),

    # --- grunge / alternative ---------------------------------------------
    "Nirvana": (GRUNGE, "INT"),
    "Alice In Chains": (GRUNGE, "INT"),
    "Soundgarden": (GRUNGE, "INT"),
    "Pearl Jam": (GRUNGE, "INT"),
    "Eddie Vedder": (GRUNGE, "INT"),
    "Stone Temple Pilots": (GRUNGE, "INT"),
    "The Smashing Pumpkins": (GRUNGE, "INT"),
    "Foo Fighters": (GRUNGE, "INT"),
    "Muse": (GRUNGE, "INT"),
    "Radiohead": (GRUNGE, "INT"),
    "Audioslave": (GRUNGE, "INT"),
    "Shinedown": (GRUNGE, "INT"),
    "Chevelle": (GRUNGE, "INT"),
    "Band of Horses": (GRUNGE, "INT"),
    "Midlake": (GRUNGE, "INT"),
    "Primus": (GRUNGE, "INT"),

    "Rage Against The Machine": (NU, "INT"),
    "System Of A Down": (NU, "INT"),
    "Linkin Park": (NU, "INT"),
    "Limp Bizkit": (NU, "INT"),
    "Slipknot": (NU, "INT"),
    "Disturbed": (NU, "INT"),

    "Queens of the Stone Age": (STONER, "INT"),
    "Stoned Jesus": (STONER, "INT"),
    "Mother Engine": (STONER, "INT"),
    "Earthless": (STONER, "INT"),
    "MaidaVale": (STONER, "INT"),
    "1000mods": (STONER, "INT"),

    # --- punk / post-punk / indie rock ------------------------------------
    "The Clash": (PUNK, "INT"),
    "Pixies": (PUNK, "INT"),
    "Green Day": (PUNK, "INT"),
    "Sum 41": (PUNK, "INT"),
    "Billy Talent": (PUNK, "INT"),
    "Nouvelle Vague": (PUNK, "INT"),
    "Black Rebel Motorcycle Club": (PUNK, "INT"),
    "Depeche Mode": (PUNK, "INT"),

    "Arctic Monkeys": (INDIE, "INT"),
    "The Last Shadow Puppets": (INDIE, "INT"),
    "The Black Keys": (INDIE, "INT"),
    "The White Stripes": (INDIE, "INT"),
    "Franz Ferdinand": (INDIE, "INT"),
    "Cage The Elephant": (INDIE, "INT"),
    "alt-J": (INDIE, "INT"),
    "Gorillaz": (INDIE, "INT"),
    "Imagine Dragons": (INDIE, "INT"),
    "Twenty One Pilots": (INDIE, "INT"),
    "X Ambassadors": (INDIE, "INT"),
    "Electric Guest": (INDIE, "INT"),
    "Hozier": (INDIE, "INT"),
    "KALEO": (INDIE, "INT"),
    "Two Feet": (INDIE, "INT"),
    "Agar Agar": (INDIE, "INT"),
    "Passenger": (INDIE, "INT"),

    # --- folk / country ----------------------------------------------------
    "Bob Dylan": (FOLK, "INT"),
    "Johnny Cash": (FOLK, "INT"),
    "Leonard Cohen": (FOLK, "INT"),
    "Joan Baez": (FOLK, "INT"),
    "The Highwaymen": (FOLK, "INT"),
    "The White Buffalo": (FOLK, "INT"),
    "The Devil Makes Three": (FOLK, "INT"),
    "Sam Morrison and Turn The Page": (FOLK, "INT"),

    # --- funk / soul -------------------------------------------------------
    "Funkadelic": (FUNK, "INT"),
    "Cymande": (FUNK, "INT"),
    "Gnarls Barkley": (FUNK, "INT"),
    "Les Deux Love Orchestra": (FUNK, "INT"),
    "Ilhan Ersahin": (FUNK, "TR"),

    # --- reggae / dub ------------------------------------------------------
    "Bob Marley & The Wailers": (REGGAE, "INT"),
    "Stephen Marley": (REGGAE, "INT"),
    "Damian Marley": (REGGAE, "INT"),
    "Peter Tosh": (REGGAE, "INT"),
    "Protoje": (REGGAE, "INT"),
    "Max Romeo": (REGGAE, "INT"),
    "Dirty Heads": (REGGAE, "INT"),
    "Sattas": (REGGAE, "TR"),

    # --- hip-hop -----------------------------------------------------------
    "Eminem": (HIPHOP, "INT"),
    "Kendrick Lamar": (HIPHOP, "INT"),
    "Dr. Dre": (HIPHOP, "INT"),
    "JAY-Z": (HIPHOP, "INT"),
    "Kanye West": (HIPHOP, "INT"),
    "Outkast": (HIPHOP, "INT"),
    "Coolio": (HIPHOP, "INT"),
    "Rob $tone": (HIPHOP, "INT"),

    # --- electronic / downtempo -------------------------------------------
    "Daft Punk": (ELECTRO, "INT"),
    "Gramatik": (ELECTRO, "INT"),
    "Flume": (ELECTRO, "INT"),
    "Skrillex": (ELECTRO, "INT"),
    "Claptone": (ELECTRO, "INT"),
    "Stavroz": (ELECTRO, "INT"),
    "KAS:ST": (ELECTRO, "INT"),
    "DAVID AUGUST": (ELECTRO, "INT"),
    "Polo & Pan": (ELECTRO, "INT"),
    "NTO": (ELECTRO, "INT"),
    "The Architect": (ELECTRO, "INT"),
    "Hippie Sabotage": (ELECTRO, "INT"),

    "Moby": (TRIPHOP, "INT"),
    "Morcheeba": (TRIPHOP, "INT"),
    "Wax Tailor": (TRIPHOP, "INT"),

    # --- Anadolu rock ------------------------------------------------------
    "Cem Karaca": (ANADOLU, "TR"),
    "Barış Manço": (ANADOLU, "TR"),
    "Erkin Koray": (ANADOLU, "TR"),
    "Moğollar": (ANADOLU, "TR"),
    "3 Hürel": (ANADOLU, "TR"),
    "Altin Gün": (ANADOLU, "TR"),
    "MFÖ": (ANADOLU, "TR"),

    # --- Türkçe rock -------------------------------------------------------
    "Yavuz Çetin": (TR_ROCK, "TR"),
    "maNga": (TR_ROCK, "TR"),
    "Duman": (TR_ROCK, "TR"),
    "Kurban": (TR_ROCK, "TR"),
    "Redd": (TR_ROCK, "TR"),
    "mor ve ötesi": (TR_ROCK, "TR"),
    "Pilli Bebek": (TR_ROCK, "TR"),
    "Bulutsuzluk Özlemi": (TR_ROCK, "TR"),
    "Flört": (TR_ROCK, "TR"),
    "Athena": (TR_ROCK, "TR"),
    "Yüksek Sadakat": (TR_ROCK, "TR"),
    "Hayko Cepkin": (TR_ROCK, "TR"),
    "Ogün Sanlısoy": (TR_ROCK, "TR"),
    "Pinhani": (TR_ROCK, "TR"),
    "Luxus": (TR_ROCK, "TR"),
    "Hardal": (TR_ROCK, "TR"),
    "Pentagram": (METAL, "TR"),

    # --- Türkçe indie ------------------------------------------------------
    "Peyk": (TR_INDIE, "TR"),
    "Büyük Ev Ablukada": (TR_INDIE, "TR"),
    "Adamlar": (TR_INDIE, "TR"),
    "Son Feci Bisiklet": (TR_INDIE, "TR"),
    "Dolu Kadehi Ters Tut": (TR_INDIE, "TR"),
    "Yüzyüzeyken Konuşuruz": (TR_INDIE, "TR"),
    "Zeytin": (TR_INDIE, "TR"),
    "Palmiyeler": (TR_INDIE, "TR"),
    "Nova Norda": (TR_INDIE, "TR"),
    "Malt": (TR_INDIE, "TR"),
    "Kalben": (TR_INDIE, "TR"),
    "Can Gox": (TR_INDIE, "TR"),

    # --- Türkçe rap --------------------------------------------------------
    "Ezhel": (TR_RAP, "TR"),
    "Ceza": (TR_RAP, "TR"),
    "Aga B": (TR_RAP, "TR"),
    "Khontkar": (TR_RAP, "TR"),
    "Sayedar": (TR_RAP, "TR"),
    "Al'york": (TR_RAP, "TR"),
    "90 BPM": (TR_RAP, "TR"),
    "Dj Suppa": (TR_RAP, "TR"),

    # --- Türkçe pop / folk -------------------------------------------------
    "Tarkan": (TR_POP, "TR"),
    "Tanju Okan": (TR_POP, "TR"),
    "Grup Yorum": (TR_POP, "TR"),
    "Ezginin Günlügü": (TR_POP, "TR"),
}
# fmt: on


def genre_of(artist: str | None) -> str:
    if not artist:
        return UNLABELLED
    hit = ARTISTS.get(artist)
    return hit[0] if hit else UNLABELLED


def origin_of(artist: str | None) -> str | None:
    if not artist:
        return None
    hit = ARTISTS.get(artist)
    return hit[1] if hit else None
