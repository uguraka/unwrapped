"""Load Spotify Extended Streaming History into a compact columnar dataset.

Stdlib only. Accepts a directory of Streaming_History_*.json files or the
my_spotify_data.zip straight from Spotify's download.

The raw JSON is ~104 MB for a decade of listening; keeping the parsed records
around costs a few hundred MB. So each file is parsed, folded into typed
columns with interned strings, and dropped. `ip_addr` is never retained.
"""

from __future__ import annotations

import json
import re
import zipfile
from array import array
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
except ImportError:  # pragma: no cover
    ZoneInfo = None

# Spotify counts a play as a "stream" at 30 seconds.
STREAM_MS = 30_000

# Bit positions in the flags column.
F_SHUFFLE = 1
F_SKIPPED = 2
F_OFFLINE = 4
F_INCOGNITO = 8


class Interner:
    """Maps strings to small ints, keeping one copy of each string."""

    def __init__(self) -> None:
        self.values: list[str] = []
        self._index: dict[str, int] = {}

    def __call__(self, value: str | None) -> int:
        if value is None:
            return -1
        i = self._index.get(value)
        if i is None:
            i = len(self.values)
            self._index[value] = i
            self.values.append(value)
        return i

    def __len__(self) -> int:
        return len(self.values)

    def __getitem__(self, i: int) -> str | None:
        return self.values[i] if i >= 0 else None


# Order matters: the first match wins. Device family is the primary axis, so
# "web_player ios 15.6;safari" is an iPhone before it is a web player, while a
# bare "Partner spotify web_player" has no device to attribute it to.
_PLATFORM_RULES = (
    ("Android tablet", (r"android[- ]tablet",)),
    ("Android", (r"^android", r"\bandroid os\b")),
    ("iPhone / iPad", (r"iphone", r"ipad", r"^ios", r"\bios \d")),
    ("Windows", (r"windows", r"^win32", r"^wp$")),
    ("macOS", (r"^os ?x", r"macos", r"\bmac\b")),
    ("Linux", (r"linux", r"ubuntu")),
    ("Console", (r"playstation", r"xbox", r"\bps[45]\b")),
    ("Web player", (r"web_?player", r"chrome", r"firefox", r"safari")),
    ("Speaker / TV", (r"tizen", r"cast", r"sonos", r"partner", r"_tv\b", r"echo",
                      r"alexa")),
)


def normalise_platform(raw: str | None) -> str:
    """Collapse Spotify's 46 free-text platform strings into device families."""
    if not raw:
        return "Bilinmiyor"
    low = raw.lower()
    for label, patterns in _PLATFORM_RULES:
        for pattern in patterns:
            if re.search(pattern, low):
                return label
    return "Diğer"


class Dataset:
    """Columnar streaming history.

    Every column is parallel: index i describes one play. Times are stored as
    unix seconds (UTC) plus a precomputed local-time breakdown, because every
    time-of-day question wants local time and recomputing it per chart is the
    single most expensive thing in the pipeline.
    """

    __slots__ = (
        "ts", "ms", "artist", "track", "album", "flags", "platform",
        "country", "reason_start", "reason_end", "year", "month", "day",
        "hour", "weekday", "yearday", "artists", "tracks", "albums",
        "platforms", "countries", "reasons", "tz", "files", "duplicates",
    )

    def __init__(self) -> None:
        self.ts = array("i")
        self.ms = array("i")
        self.artist = array("i")
        self.track = array("i")
        self.album = array("i")
        self.flags = array("B")
        self.platform = array("B")
        self.country = array("B")
        self.reason_start = array("B")
        self.reason_end = array("B")
        # Local-time breakdown, precomputed.
        self.year = array("h")
        self.month = array("B")
        self.day = array("B")
        self.hour = array("B")
        self.weekday = array("B")
        self.yearday = array("h")

        self.artists = Interner()
        self.tracks = Interner()
        self.albums = Interner()
        self.platforms = Interner()
        self.countries = Interner()
        self.reasons = Interner()

        self.tz = timezone.utc
        self.files: list[str] = []
        self.duplicates = 0

    def __len__(self) -> int:
        return len(self.ts)

    # -- accessors -------------------------------------------------------
    def artist_name(self, i: int) -> str | None:
        return self.artists[self.artist[i]]

    def track_name(self, i: int) -> str | None:
        return self.tracks[self.track[i]]

    def local(self, i: int) -> datetime:
        return datetime.fromtimestamp(self.ts[i], self.tz)

    def date_key(self, i: int) -> str:
        return f"{self.year[i]:04d}-{self.month[i]:02d}-{self.day[i]:02d}"

    def is_skip(self, i: int) -> bool:
        """The honest skip signal: the user pressed next.

        Spotify's own `skipped` boolean is set on only a third of the plays
        that ended with the forward button, so it understates reality badly.
        """
        return self.reasons[self.reason_end[i]] == "fwdbtn"


def _iter_history(source: Path):
    """Yield (name, parsed_json) for each streaming-history file in source."""
    if source.is_file() and source.suffix.lower() == ".zip":
        with zipfile.ZipFile(source) as zf:
            names = [
                n for n in zf.namelist()
                if "Streaming_History" in n and n.endswith(".json")
            ]
            for name in sorted(names):
                with zf.open(name) as fh:
                    yield Path(name).name, json.load(fh)
        return

    root = source if source.is_dir() else source.parent
    paths = sorted(root.rglob("Streaming_History*.json"))
    if not paths and source.is_file():
        paths = [source]
    for path in paths:
        with path.open(encoding="utf-8") as fh:
            yield path.name, json.load(fh)


def load(source: str | Path, tz: str | None = "Europe/Istanbul") -> Dataset:
    data = Dataset()
    if tz and ZoneInfo is not None:
        try:
            data.tz = ZoneInfo(tz)
        except Exception:
            data.tz = timezone(timedelta(hours=3))

    seen: set[tuple] = set()
    epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)

    for name, records in _iter_history(Path(source)):
        data.files.append(name)
        for r in records:
            ts_raw = r.get("ts")
            if not ts_raw:
                continue
            uri = r.get("spotify_track_uri") or r.get("spotify_episode_uri")
            key = (ts_raw, uri, r.get("ms_played"))
            if key in seen:
                data.duplicates += 1
                continue
            seen.add(key)

            when = datetime.strptime(ts_raw, "%Y-%m-%dT%H:%M:%SZ").replace(
                tzinfo=timezone.utc
            )
            unix = int((when - epoch).total_seconds())
            loc = when.astimezone(data.tz)

            data.ts.append(unix)
            data.ms.append(int(r.get("ms_played") or 0))
            data.artist.append(
                data.artists(r.get("master_metadata_album_artist_name")
                             or r.get("episode_show_name"))
            )
            data.track.append(
                data.tracks(r.get("master_metadata_track_name")
                            or r.get("episode_name"))
            )
            data.album.append(
                data.albums(r.get("master_metadata_album_album_name"))
            )

            flags = 0
            if r.get("shuffle"):
                flags |= F_SHUFFLE
            if r.get("skipped"):
                flags |= F_SKIPPED
            if r.get("offline"):
                flags |= F_OFFLINE
            if r.get("incognito_mode"):
                flags |= F_INCOGNITO
            data.flags.append(flags)

            data.platform.append(
                data.platforms(normalise_platform(r.get("platform")))
            )
            data.country.append(data.countries(r.get("conn_country") or "??"))
            data.reason_start.append(data.reasons(r.get("reason_start") or "unknown"))
            data.reason_end.append(data.reasons(r.get("reason_end") or "unknown"))

            data.year.append(loc.year)
            data.month.append(loc.month)
            data.day.append(loc.day)
            data.hour.append(loc.hour)
            data.weekday.append(loc.weekday())
            data.yearday.append(loc.timetuple().tm_yday)

    return data


def track_durations(data: Dataset) -> dict[int, int]:
    """Approximate each track's length as the longest play ever recorded.

    Streaming history has no duration field. For any track finished at least
    once, the maximum ms_played is that duration — which covers essentially
    every track played more than a couple of times.
    """
    longest: dict[int, int] = {}
    ms, track = data.ms, data.track
    for i in range(len(data)):
        t = track[i]
        if t < 0:
            continue
        v = ms[i]
        if v > longest.get(t, 0):
            longest[t] = v
    return longest


if __name__ == "__main__":
    import sys
    import time

    src = sys.argv[1] if len(sys.argv) > 1 else "."
    t0 = time.perf_counter()
    d = load(src)
    elapsed = time.perf_counter() - t0
    total = sum(d.ms)
    print(f"files       {len(d.files)}")
    print(f"plays       {len(d):,} ({d.duplicates:,} duplicates dropped)")
    print(f"listening   {total / 3.6e6:,.0f} h  ({total / 8.64e7:,.1f} days)")
    print(f"artists     {len(d.artists):,}")
    print(f"tracks      {len(d.tracks):,}")
    print(f"platforms   {', '.join(sorted(d.platforms.values))}")
    print(f"loaded in   {elapsed:.2f}s")
