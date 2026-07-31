# unwrapped

Your full Spotify listening history, unpacked in your own browser — including
everything Wrapped leaves out.

**English** · [Türkçe](README.tr.md)

[**Open the live demo →**](https://example.github.io/unwrapped/#demo) *(sample
data, no sign-up, nothing to install)*

![The report, opened on the sample archive](docs/report.png)

Spotify Wrapped looks at one year and shows only the flattering parts. The same
export also knows which tracks you skip in the first eight seconds, how your
listening hours drifted across a decade, which artist fell out of your top ten,
and how many days you never opened the app at all. unwrapped shows all of it.

## Nothing is uploaded

There is no server, no account, no cookie and no analytics. The archive is
unzipped and analysed entirely in the page, and the `ip_addr` field present in
every Spotify record is never read. Open the network tab to confirm it: once the
page has loaded, it makes no requests at all.

That is also why the whole thing is a handful of static files. It runs from
GitHub Pages, from a local folder, or from a USB stick.

## Getting your archive

Spotify has to prepare it for you:

**Account → Privacy settings → Extended streaming history**

It usually arrives by email within a few weeks. When it does, drop the
`my_spotify_data.zip` straight onto the page — there is no need to unzip it.
Loose `Streaming_History_*.json` files work too.

> There is no faster route. The Spotify Web API has no listening-history
> endpoint: `recently-played` returns the last 50 tracks and cannot page further
> back. This export is the only source for your own past.

## What is inside

Fourteen sections, 32 charts, and a table under every one of them.

| Section | What it covers |
|---|---|
| **Top** | Most played artists, tracks and albums; how much of each album you actually worked through; the champion of every year |
| **Genres** | Genre breakdown and how each genre's share moved over the years *(optional — see below)* |
| **Timeline** | Listening by year, month by month, and a running total |
| **Rhythm** | Day × hour heatmap, how your schedule drifted year over year, weekdays versus weekends, hour and season profiles |
| **Calendar** | Every single day as one square |
| **Skipping** | Skip rate over time and by hour, how far into a track you bail, the tracks you abandon most |
| **Discovery** | New artists per year, discovery share, rank movement, comebacks |
| **Loyalty** | Lorenz curve and Gini, concentration in your top 10 and top 50, the artists you never dropped |
| **Obsessions** | Most repeated track in a single day and in a single week |
| **Sessions** | Length distribution and your ten longest sittings |
| **Habits** | Device breakdown, shuffle and offline rates |
| **Night** | What plays between midnight and 5am, plus the first and last track of each day |
| **Geography** | Connection countries and when you were in them |
| **Records** | Heaviest day and week, longest streak, longest silences |

### Filters apply to everything at once

![The rhythm section](docs/rhythm.png)

The row above the report narrows every section together: pick a year, switch to
the *Night 00–05* or *Skipped only* slice, or click any artist row to recompute
the entire report for that artist alone. On a decade of listening a full
recomputation takes about half a second, so it feels immediate.

### Skipping, in detail

![The skipping section](docs/skipping.png)

### Shareable cards

![The card viewer](docs/cards.png)

Eight 1080×1350 cards, browsable one at a time with the arrows, the ← → keys or a
swipe. Download one or all of them. The PNG is drawn by canvas inside the page,
so these do not leave your device either unless you share them yourself.

### Two languages

The interface is available in English and Turkish, switchable at any time from
the button in the bottom right. Numbers, dates and percentages follow the chosen
language (`12,345.7` against `12.345,7`), and the choice is remembered.

## Running your own copy

There is no build step. The files are served as they are:

```bash
git clone https://github.com/<user>/unwrapped.git
cd unwrapped
python3 -m http.server 8000     # or any static file server
```

Then open <http://localhost:8000>. To publish it, point GitHub Pages at the
repository root; there is nothing else to configure.

> Opening `index.html` over `file://` also works, but module workers are blocked
> there, so parsing falls back to the main thread and a large archive will freeze
> the tab for a few seconds. A static server is better.

## Genres are optional

Spotify's export contains **no genre field at all**. Genre exists only on the Web
API's artist endpoint, so this one section is opt-in: press **Fetch genres** and
supply your own Spotify app Client ID. Requests then go straight from your
browser to Spotify — the archive itself is never sent anywhere — and the result
is cached in `localStorage`, so a second visit costs nothing.

Setting it up takes two minutes: create a free app in the
[Spotify developer dashboard](https://developer.spotify.com/dashboard) and add
your deployment's `callback.html` URL as a Redirect URI. The dialog shows the
exact string to paste.

Everything except that one section works without it.

## Three quirks of the data

These change how the numbers should be read, so they are worth stating plainly:

1. **The `skipped` field is unreliable.** It is set on only a small fraction of
   the plays that really did end with the next button. Every skip figure here
   comes from `reason_end = "fwdbtn"` instead, which is the honest signal.
2. **Track length is missing.** Each track's duration is therefore taken to be
   the longest play ever recorded for it. That is correct for anything finished
   at least once, which covers nearly everything played more than twice.
3. **Rows repeat.** The per-year files overlap at their boundaries. Duplicates
   are dropped on `(ts, uri, ms_played)` and the count appears in the footer.

The `platform` field is free text with dozens of variants
(`Android OS 13 API 33 (…)`), collapsed here into device families.

## How it works

A decade of listening is roughly 130,000 plays and 104 MB of JSON. Keeping the
parsed objects around costs a few hundred megabytes, which a phone will not
tolerate, so each file is inflated, folded into typed-array columns, and released
before the next one is read.

```
zip → DecompressionStream('deflate-raw') → JSON.parse (file by file)
    → typed-array columns + interned strings
```

Measured on a real ten-year archive with `node --expose-gc tools/bench.mjs`:

| | |
|---|---|
| Plays | 130,474 (887 duplicates dropped) |
| Load, including unzip | 1.0 s |
| Full statistics pass | 0.42 s |
| Columns | 4.36 MB typed arrays + 0.93 MB strings |
| Heap in use while parsing | 170 MB (transient JSON) |
| Retained afterwards | **9 MB** |

Every statistic is a flat loop over those columns, which is what makes the
filters instant.

**No dependencies.** The zip reader, the chart engine and the translations are
all in the repository. Nothing to install, nothing to bundle.

## Project layout

```
index.html          the page
app.css             one stylesheet, light and dark
callback.html       used only by the OAuth popup
src/
  i18n.js           English and Turkish strings, locale-aware formatting
  unzip.js          ZIP central directory + the platform's own inflate
  columns.js        columnar dataset, string interning, device families
  loader.js         files -> columns (identical in browser and Node)
  worker.js         keeps parsing off the main thread
  stats.js          twenty analysis sections, all computed over one view
  charts.js         inline SVG charts
  render.js         builds the report (pure: stats in, HTML out)
  main.js           page wiring, filters, language, theme
  cards.js          shareable cards and PNG export
  enrich.js         optional Spotify API genre lookup
sample/             synthetic archive used by the demo and the tests
tools/              generator, tests, benchmark, headless-Chrome driver
reference/          the original Python prototype, kept for cross-checking
```

## Development

```bash
node tools/test.mjs                # 47 tests, synthetic data only
node tools/make-sample.mjs         # regenerate the sample archive
node tools/bench.mjs <archive>     # load time and memory
node tools/drive.mjs <url> out.png --click='#demo' \
     --wait='document.querySelector("#report .filters")'
```

The test suite reads only the synthetic archive in `sample/`. That is deliberate:
a repository whose tests need someone's real listening history cannot be
published, and a contributor could not run them.

`reference/` holds the Python prototype this was ported from.
`tools/verify.mjs` checks 36 computed values against it on a real archive, so a
change that silently alters a definition fails loudly.

### Adding a chart

Three rules, each with a measurable reason:

- **One series, one colour.** In a ranked list the bar length already encodes the
  value; a colour ramp on top draws the same information twice.
- **Every chart gets a table twin.** No value may be reachable only through
  colour or a hover.
- **The axis ceiling must cover the data maximum,** or marks overflow the plot.

Charts are drawn in a fixed unit space, so every call passes the real width of
its container (`W_FULL`, `W_HALF`, `W_NARROW`). Without it, 11-pixel labels
render at four pixels on a phone.

### Adding text

Strings live in `src/i18n.js` and must exist in both languages. The tests fail on
a missing key or an unfilled `{placeholder}`.

## License

MIT. The catalogue under `sample/` is entirely fictional.
