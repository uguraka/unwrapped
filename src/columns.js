/**
 * Turns parsed streaming-history records into a compact columnar dataset.
 *
 * A decade of listening is ~130k records and ~104 MB of JSON. Holding the parsed
 * objects costs a couple of hundred megabytes, which a phone will not forgive;
 * folded into typed arrays with interned strings it is about 4 MB, and every
 * statistic becomes a tight loop over Int32Arrays.
 *
 * `ip_addr` is never read.
 */

export const STREAM_MS = 30_000;

export const F_SHUFFLE = 1;
export const F_SKIPPED = 2;
export const F_OFFLINE = 4;
export const F_INCOGNITO = 8;

/** Maps repeated strings to small integers, keeping one copy of each. */
export class Interner {
  constructor() {
    this.values = [];
    this.index = new Map();
  }

  intern(value) {
    if (value == null || value === '') return -1;
    let i = this.index.get(value);
    if (i === undefined) {
      i = this.values.length;
      this.index.set(value, i);
      this.values.push(value);
    }
    return i;
  }
}

// Order matters: the first match wins. Device family is the primary axis, so
// "web_player ios 15.6;safari" is an iPhone before it is a web player, while a
// bare "Partner spotify web_player" has no device to attribute it to.
const PLATFORM_RULES = [
  ['Android tablet', [/android[- ]tablet/]],
  ['Android', [/^android/, /\bandroid os\b/]],
  ['iPhone / iPad', [/iphone/, /ipad/, /^ios/, /\bios \d/]],
  ['Windows', [/windows/, /^win32/, /^wp$/]],
  ['macOS', [/^os ?x/, /macos/, /\bmac\b/]],
  ['Linux', [/linux/, /ubuntu/]],
  ['Console', [/playstation/, /xbox/, /\bps[45]\b/]],
  ['Web player', [/web_?player/, /chrome/, /firefox/, /safari/]],
  ['Speaker / TV', [/tizen/, /cast/, /sonos/, /partner/, /_tv\b/, /echo/, /alexa/]],
];

/** Collapses Spotify's dozens of free-text platform strings into device families. */
export function normalisePlatform(raw) {
  if (!raw) return 'Bilinmiyor';
  const low = String(raw).toLowerCase();
  for (const [label, patterns] of PLATFORM_RULES) {
    for (const re of patterns) if (re.test(low)) return label;
  }
  return 'Diğer';
}

/** A typed column that doubles its buffer as rows arrive. */
class Column {
  constructor(Type, capacity) {
    this.Type = Type;
    this.data = new Type(capacity);
    this.length = 0;
  }

  push(value) {
    if (this.length === this.data.length) {
      const bigger = new this.Type(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data[this.length++] = value;
  }

  /** A view of exactly the filled part, sharing the same buffer. */
  finish() {
    return this.data.length === this.length
      ? this.data
      : this.data.slice(0, this.length);
  }
}

export class ColumnBuilder {
  constructor(capacity = 4096) {
    this.ts = new Column(Float64Array, capacity);   // epoch ms; exceeds Int32 range
    this.ms = new Column(Int32Array, capacity);
    this.artist = new Column(Int32Array, capacity);
    this.track = new Column(Int32Array, capacity);
    this.album = new Column(Int32Array, capacity);
    this.flags = new Column(Uint8Array, capacity);
    this.platform = new Column(Uint8Array, capacity);
    this.country = new Column(Uint8Array, capacity);
    this.reasonStart = new Column(Uint8Array, capacity);
    this.reasonEnd = new Column(Uint8Array, capacity);
    this.year = new Column(Int16Array, capacity);
    this.month = new Column(Uint8Array, capacity);
    this.day = new Column(Uint8Array, capacity);
    this.hour = new Column(Uint8Array, capacity);
    this.weekday = new Column(Uint8Array, capacity);
    // Local days since the epoch. Grouping by day or week is the most common
    // thing the statistics do, and doing it on integers rather than on
    // "YYYY-MM-DD" strings is worth about half the total runtime.
    this.dayNum = new Column(Int32Array, capacity);

    this.artists = new Interner();
    this.tracks = new Interner();
    this.albums = new Interner();
    this.platforms = new Interner();
    this.countries = new Interner();
    this.reasons = new Interner();

    // One representative track URI per artist. Genre enrichment needs a Spotify
    // artist id, and the export only ever carries track URIs — so this is the
    // cheapest bridge to the API, at one short string per artist.
    this.artistUri = [];

    this.seen = new Set();
    this.duplicates = 0;
    this.files = [];
    this.skippedRows = 0;
  }

  /**
   * Folds one file's records in. Rows already seen are dropped: Spotify's
   * archives repeat a handful of plays either side of each year boundary.
   */
  addFile(name, records) {
    this.files.push(name);
    for (const r of records) {
      const tsRaw = r.ts;
      if (!tsRaw) { this.skippedRows++; continue; }
      const at = Date.parse(tsRaw);
      if (Number.isNaN(at)) { this.skippedRows++; continue; }

      const uri = r.spotify_track_uri || r.spotify_episode_uri || '';
      const key = `${tsRaw}|${uri}|${r.ms_played}`;
      if (this.seen.has(key)) { this.duplicates++; continue; }
      this.seen.add(key);

      this.ts.push(at);
      this.ms.push(r.ms_played | 0);
      const artistId = this.artists.intern(
        r.master_metadata_album_artist_name || r.episode_show_name,
      );
      this.artist.push(artistId);
      if (artistId >= 0 && this.artistUri[artistId] === undefined
          && typeof r.spotify_track_uri === 'string') {
        this.artistUri[artistId] = r.spotify_track_uri;
      }
      this.track.push(this.tracks.intern(
        r.master_metadata_track_name || r.episode_name,
      ));
      this.album.push(this.albums.intern(r.master_metadata_album_album_name));

      let flags = 0;
      if (r.shuffle) flags |= F_SHUFFLE;
      if (r.skipped) flags |= F_SKIPPED;
      if (r.offline) flags |= F_OFFLINE;
      if (r.incognito_mode) flags |= F_INCOGNITO;
      this.flags.push(flags);

      this.platform.push(this.platforms.intern(normalisePlatform(r.platform)));
      this.country.push(this.countries.intern(r.conn_country || '??'));
      this.reasonStart.push(this.reasons.intern(r.reason_start || 'unknown'));
      this.reasonEnd.push(this.reasons.intern(r.reason_end || 'unknown'));

      // Local-time breakdown, computed once. Every time-of-day question wants
      // local time, and redoing this per chart is the slowest thing there is.
      const d = new Date(at);
      this.year.push(d.getFullYear());
      this.month.push(d.getMonth() + 1);
      this.day.push(d.getDate());
      this.hour.push(d.getHours());
      this.weekday.push((d.getDay() + 6) % 7); // Monday = 0
      this.dayNum.push(Math.floor(
        Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000,
      ));
    }
  }

  /** Freezes the builder into a plain object safe to postMessage. */
  finish() {
    // The dedupe index is the single largest transient here — one string per
    // row — and nothing needs it once the columns are built.
    this.seen.clear();
    const zone = typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : 'UTC';
    return {
      n: this.ts.length,
      ts: this.ts.finish(),
      ms: this.ms.finish(),
      artist: this.artist.finish(),
      track: this.track.finish(),
      album: this.album.finish(),
      flags: this.flags.finish(),
      platform: this.platform.finish(),
      country: this.country.finish(),
      reasonStart: this.reasonStart.finish(),
      reasonEnd: this.reasonEnd.finish(),
      year: this.year.finish(),
      month: this.month.finish(),
      day: this.day.finish(),
      hour: this.hour.finish(),
      weekday: this.weekday.finish(),
      dayNum: this.dayNum.finish(),
      artists: this.artists.values,
      tracks: this.tracks.values,
      albums: this.albums.values,
      platforms: this.platforms.values,
      countries: this.countries.values,
      reasons: this.reasons.values,
      artistUri: this.artistUri,
      duplicates: this.duplicates,
      skippedRows: this.skippedRows,
      files: this.files,
      timeZone: zone,
    };
  }
}

/** The buffers worth transferring rather than copying across the worker boundary. */
export function transferables(dataset) {
  return [
    dataset.ts, dataset.ms, dataset.artist, dataset.track, dataset.album,
    dataset.flags, dataset.platform, dataset.country, dataset.reasonStart,
    dataset.reasonEnd, dataset.year, dataset.month, dataset.day, dataset.hour,
    dataset.weekday, dataset.dayNum,
  ].map((a) => a.buffer);
}

/**
 * Index order sorted by time. Exports are per-year files that overlap at the
 * seams, so the concatenation is not globally sorted, and anything that walks
 * the timeline (sessions, streaks, first play of a day) needs this.
 */
export function timeOrder(d) {
  const order = new Int32Array(d.n);
  for (let i = 0; i < d.n; i++) order[i] = i;
  const ts = d.ts;
  order.sort((a, b) => ts[a] - ts[b]);
  return order;
}

/**
 * Approximates each track's length as the longest play ever recorded for it.
 * Streaming history has no duration field, but any track finished once reveals
 * its own length — which covers essentially everything played more than twice.
 */
export function trackDurations(d) {
  const longest = new Int32Array(d.tracks.length);
  for (let i = 0; i < d.n; i++) {
    const t = d.track[i];
    if (t < 0) continue;
    if (d.ms[i] > longest[t]) longest[t] = d.ms[i];
  }
  return longest;
}

/**
 * Monday-based week index for a local day number. Epoch day 0 was a Thursday,
 * hence the +3: weeks then start on Monday and the index is monotonic, which is
 * all the "same week" grouping needs.
 */
export function weekOf(dayNum) {
  return Math.floor((dayNum + 3) / 7);
}

/** The Monday that opens a given week index, as a day number. */
export function mondayOf(weekIndex) {
  return weekIndex * 7 - 3;
}

/** The honest skip signal: the user pressed next. */
export function skipReasonId(d) {
  return d.reasons.indexOf('fwdbtn');
}
