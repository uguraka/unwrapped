/**
 * Generates a synthetic Spotify "Extended Streaming History" archive.
 *
 *   node tools/make-sample.mjs
 *
 * Writes sample/sample-history.zip plus sample/sample-genres.json.
 *
 * Why this exists: a visitor who opens the live demo cannot be asked to first
 * file a GDPR request and wait a fortnight for their own export. The demo needs
 * something to show immediately. The same archive doubles as the test fixture,
 * so the test suite never touches anyone's real listening history.
 *
 * The catalogue is invented. Names are plausible but fictional on purpose —
 * a committed sample should not look like leaked data.
 */

import { deflateRawSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- randomness
/** mulberry32 — small, seeded, good enough for shaping fake data. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20260726);
const pick = (xs) => xs[Math.floor(rand() * xs.length)];
const chance = (p) => rand() < p;
const between = (lo, hi) => lo + rand() * (hi - lo);

/** Zipf-ish weights so a few artists dominate, like real listening. */
function zipf(n, s = 1.1) {
  const w = Array.from({ length: n }, (_, i) => 1 / Math.pow(i + 1, s));
  const total = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / total);
}
function weightedIndex(weights) {
  let r = rand();
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

// ---------------------------------------------------------------- catalogue
const GENRES = {
  'prog rock': ['Velvet Meridian', 'Hollow Cathedral', 'The Longitude', 'Amber Transit'],
  'classic rock': ['Copper Mule', 'The Salt Riders', 'Northbound Sons', 'Grand Lantern',
    'Ash & Anchor'],
  'heavy metal': ['Iron Sermon', 'Blacktooth Choir', 'Vault of Hours', 'Steel Marigold'],
  'thrash metal': ['Concrete Verdict', 'Rust Doctrine', 'Palefire'],
  grunge: ['Wet Cement Sky', 'Drowned Radio', 'Sofa Kingdom'],
  'stoner rock': ['Dune Barge', 'Motorlung', 'Cactus Provider'],
  'blues rock': ['Delta Fuse', 'Hound & Harrow', 'Bessie Loud'],
  psychedelic: ['Kaleido Post', 'Mirror Orchard', 'Slow Bloom Society'],
  'indie rock': ['Paper Antenna', 'Modern Kiosk', 'Halfway Ferry', 'Tiny Republic'],
  'post-punk': ['Concrete Garden', 'Nul Points', 'Static Wardrobe'],
  electronic: ['Nachtform', 'Pallas Loop', 'Sunken Grid', 'Ferrite'],
  'trip-hop': ['Lowlight Bureau', 'Molasses Fiction'],
  'hip-hop': ['Rook Avenue', 'Doctor Placeholder', 'Sixteen Bars Down'],
  reggae: ['Harbour Lions', 'Steady Meridian'],
  'funk / soul': ['The Gravy Question', 'Brass Umbrella'],
  folk: ['Wilder Ash', 'Two Crows Waiting', 'Harriet Pine'],
  jazz: ['Blue Aperture', 'The Nightporter Trio'],
};

const WORDS_A = ['Silver', 'Hollow', 'Burning', 'Quiet', 'Broken', 'Golden', 'Distant',
  'Velvet', 'Iron', 'Paper', 'Midnight', 'Endless', 'Crooked', 'Bitter', 'Slow',
  'Electric', 'Northern', 'Salt', 'Glass', 'Wild'];
const WORDS_B = ['Machine', 'Harbour', 'Weather', 'Cathedral', 'Animal', 'Highway',
  'Mountain', 'Riddle', 'Chorus', 'Signal', 'Winter', 'Daughter', 'Lantern', 'Ocean',
  'Kingdom', 'Engine', 'Garden', 'Thunder', 'Mirror', 'Fever'];
const SINGLE = ['Undertow', 'Kerosene', 'Landslide', 'Anhedonia', 'Ferryman', 'Halogen',
  'Sundowner', 'Bloodline', 'Cassette', 'Lodestar', 'Waterline', 'Nightshift'];

function trackTitle() {
  const r = rand();
  if (r < 0.22) return pick(SINGLE);
  if (r < 0.35) return `${pick(WORDS_A)} ${pick(WORDS_B)}, Pt. ${1 + Math.floor(rand() * 2)}`;
  return `${pick(WORDS_A)} ${pick(WORDS_B)}`;
}

const SUFFIX = ['Collective', 'Company', 'Union', 'Assembly', 'Orchestra', 'Brigade',
  'Society', 'Club', 'Choir', 'Ensemble', 'Machine', 'Project'];

/** Pads each genre out to a long tail, so the archive has thousands of plays
 *  spread over hundreds of names the way a real one does. */
function widen(names, genre, target) {
  const out = names.slice();
  while (out.length < target) {
    const candidate = chance(0.5)
      ? `${pick(WORDS_A)} ${pick(SUFFIX)}`
      : `${pick(WORDS_A)} ${pick(WORDS_B)}`;
    if (!out.includes(candidate)) out.push(candidate);
  }
  return out;
}

const artists = [];
const seenNames = new Set();
for (const [genre, baseNames] of Object.entries(GENRES)) {
  for (const name of widen(baseNames, genre, baseNames.length + 12)) {
    if (seenNames.has(name)) continue;
    seenNames.add(name);
    const albums = [];
    const albumCount = 1 + Math.floor(rand() * 3);
    // fall through: album/track shapes are built below
    for (let a = 0; a < albumCount; a++) {
      const tracks = [];
      const n = 5 + Math.floor(rand() * 7);
      for (let t = 0; t < n; t++) {
        tracks.push({
          name: trackTitle(),
          // Prog and psych get the long ones, as they should.
          durationMs: Math.round(
            (genre === 'prog rock' || genre === 'psychedelic'
              ? between(210, 520)
              : between(105, 380)) * 1000,
          ),
          uri: `spotify:track:${Math.floor(rand() * 1e15).toString(36).padStart(22, '0').slice(0, 22)}`,
        });
      }
      albums.push({ name: `${pick(WORDS_A)} ${pick(WORDS_B)}`, tracks });
    }
    // An era window: artists arrive and fade, which is what makes the
    // discovery and rank-over-time charts show anything at all.
    artists.push({
      name, genre, albums,
      from: rand(),          // 0..1 position in the archive's span
      life: between(0.3, 1.4),
    });
  }
}
const artistWeights = zipf(artists.length, 0.48);
// Used when an artist falls outside its era window: a wide pool, so the
// fallback spreads plays instead of feeding them back to the leader.
const staples = zipf(Math.min(80, artists.length), 0.6);

// ---------------------------------------------------------------- behaviour
const PLATFORMS = [
  ['Android OS 13 API 33 (Fictional, PX-2)', 0.44],
  ['android', 0.12],
  ['Windows 11 (10.0.22631; x64)', 0.2],
  ['iOS 17.4 (iPhone14,5)', 0.14],
  ['windows', 0.05],
  ['Android-tablet OS 12 API 31 (Fictional, TB-9)', 0.03],
  ['Partner tizen_tv fictional;TV-42;tpapi', 0.015],
  ['linux', 0.005],
];
function platform() {
  let r = rand();
  for (const [name, p] of PLATFORMS) {
    r -= p;
    if (r <= 0) return name;
  }
  return 'android';
}

const START = Date.UTC(2023, 0, 9);
const END = Date.UTC(2025, 10, 8);
const SPAN = END - START;
const DAY = 86400000;

/** Evening-heavy bimodal listening curve, with a small hour after midnight. */
const HOUR_WEIGHT = [
  0.030, 0.020, 0.012, 0.008, 0.006, 0.006, 0.010, 0.024, 0.042, 0.048,
  0.044, 0.042, 0.046, 0.050, 0.052, 0.056, 0.066, 0.078, 0.086, 0.080,
  0.068, 0.058, 0.048, 0.040,
];
const WEEKDAY_WEIGHT = [1.0, 0.96, 0.94, 0.98, 1.12, 1.05, 1.0];

/** Trips abroad: a few contiguous windows with a different connection country. */
const TRIPS = [
  { at: 0.18, days: 9, cc: 'NL' },
  { at: 0.42, days: 5, cc: 'DE' },
  { at: 0.63, days: 12, cc: 'GR' },
  { at: 0.81, days: 4, cc: 'GB' },
];
function countryFor(dayIndex, totalDays) {
  for (const t of TRIPS) {
    const start = Math.floor(t.at * totalDays);
    if (dayIndex >= start && dayIndex < start + t.days) return t.cc;
  }
  return chance(0.002) ? 'ZZ' : 'TR';
}

// A couple of dead stretches — holidays, a broken phone, whatever.
const SILENCES = [
  { at: 0.29, days: 17 },
  { at: 0.55, days: 6 },
  { at: 0.72, days: 9 },
];
function isSilent(dayIndex, totalDays) {
  return SILENCES.some((s) => {
    const start = Math.floor(s.at * totalDays);
    return dayIndex >= start && dayIndex < start + s.days;
  });
}

const REASON_END = [
  ['trackdone', 0.54], ['fwdbtn', 0.255], ['endplay', 0.11],
  ['unexpected-exit-while-paused', 0.038], ['logout', 0.022],
  ['backbtn', 0.011], ['remote', 0.014], ['trackerror', 0.005],
  ['unknown', 0.005],
];
function reasonEnd() {
  let r = rand();
  for (const [name, p] of REASON_END) {
    r -= p;
    if (r <= 0) return name;
  }
  return 'trackdone';
}

// ---------------------------------------------------------------- generation
const totalDays = Math.floor(SPAN / DAY);
const records = [];
let obsession = null;   // one track on repeat for a few days, now and then

for (let d = 0; d < totalDays; d++) {
  if (isSilent(d, totalDays)) continue;
  const dayStart = START + d * DAY;
  const weekday = new Date(dayStart).getUTCDay();
  const dow = WEEKDAY_WEIGHT[(weekday + 6) % 7];
  const progress = d / totalDays;

  // Listening volume drifts over the years and wobbles week to week.
  const trend = 0.75 + 0.5 * Math.sin(progress * Math.PI * 1.4);
  let sessions = Math.round(between(0.3, 2.3) * dow * trend);
  if (chance(0.04)) sessions += 3;                     // an occasional binge
  if (sessions <= 0) continue;

  if (obsession && obsession.until < d) obsession = null;
  if (!obsession && chance(0.012)) {
    const a = artists[weightedIndex(artistWeights)];
    const al = pick(a.albums);
    obsession = { artist: a, album: al, track: pick(al.tracks), until: d + 2 + Math.floor(rand() * 4) };
  }

  for (let s = 0; s < sessions; s++) {
    // Pick a start hour from the daily curve.
    let hour = 0;
    let r = rand();
    for (let h = 0; h < 24; h++) {
      r -= HOUR_WEIGHT[h];
      if (r <= 0) { hour = h; break; }
    }
    let t = dayStart + hour * 3600000 + Math.floor(rand() * 3600000);
    const shuffle = chance(progress > 0.5 ? 0.5 : 0.78);
    const offline = chance(0.05);
    const plat = platform();
    const cc = countryFor(d, totalDays);
    const length = Math.max(1, Math.round(between(1, 20) * (chance(0.07) ? 3 : 1)));

    // Sessions usually stay inside one artist unless shuffle is on.
    let anchor = artists[weightedIndex(artistWeights)];
    for (let i = 0; i < length; i++) {
      let artist = anchor;
      if (shuffle && chance(0.85)) artist = artists[weightedIndex(artistWeights)];
      else if (chance(0.25)) artist = artists[weightedIndex(artistWeights)];
      // Respect the artist's era window, else fall back to a staple.
      const dist = Math.abs(progress - artist.from);
      if (dist > artist.life / 2 && chance(0.55)) {
        artist = artists[weightedIndex(staples)];
      }

      let album = pick(artist.albums);
      let track = pick(album.tracks);
      if (obsession && chance(0.3)) {
        ({ artist, album, track } = obsession);
      }

      const reason = reasonEnd();
      let msPlayed;
      if (reason === 'trackdone') msPlayed = track.durationMs;
      else if (reason === 'fwdbtn') {
        // Most skips happen in the first seconds; a few late in the track.
        msPlayed = chance(0.62)
          ? Math.round(between(300, 22000))
          : Math.round(track.durationMs * between(0.1, 0.9));
      } else msPlayed = Math.round(track.durationMs * between(0.05, 0.95));
      msPlayed = Math.min(msPlayed, track.durationMs);

      records.push({
        ts: new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z'),
        platform: plat,
        ms_played: msPlayed,
        conn_country: cc,
        ip_addr: '203.0.113.' + (1 + Math.floor(rand() * 250)), // documentation range
        master_metadata_track_name: track.name,
        master_metadata_album_artist_name: artist.name,
        master_metadata_album_album_name: album.name,
        spotify_track_uri: track.uri,
        episode_name: null,
        episode_show_name: null,
        spotify_episode_uri: null,
        audiobook_title: null,
        audiobook_uri: null,
        audiobook_chapter_uri: null,
        audiobook_chapter_title: null,
        reason_start: i === 0 ? (chance(0.6) ? 'clickrow' : 'appload')
          : (reason === 'fwdbtn' ? 'fwdbtn' : 'trackdone'),
        reason_end: reason,
        shuffle,
        skipped: reason === 'fwdbtn' ? chance(0.36) : false, // deliberately unreliable
        offline,
        offline_timestamp: offline ? Math.floor(t / 1000) : null,
        incognito_mode: chance(0.002),
      });
      t += msPlayed + Math.round(between(0, 4000));
    }
  }
}

records.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));

// Split by year, and overlap the boundaries the way real exports do.
const byYear = new Map();
for (const r of records) {
  const y = r.ts.slice(0, 4);
  if (!byYear.has(y)) byYear.set(y, []);
  byYear.get(y).push(r);
}
const files = [];
const yearsSorted = [...byYear.keys()].sort();
yearsSorted.forEach((y, i) => {
  const rows = byYear.get(y).slice();
  // Real archives repeat a handful of rows across the year seam.
  if (i > 0) {
    const prev = byYear.get(yearsSorted[i - 1]);
    rows.unshift(...prev.slice(-6));
  }
  files.push({ name: `Streaming_History_Audio_${y}.json`, rows });
});

// ---------------------------------------------------------------- zip writer
function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })());
  c = -1;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ table[(c ^ buf[i]) & 0xff];
  return (c ^ -1) >>> 0;
}

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const raw = Buffer.from(e.data);
    const deflated = deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const body = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);          // version needed
    lh.writeUInt16LE(0x0800, 6);      // UTF-8 names
    lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(0, 10);          // time
    lh.writeUInt16LE(0x5a21, 12);     // date (fixed, so the zip is reproducible)
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, body);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0x5a21, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([Buffer.concat(locals), centralBuf, end]);
}

// ---------------------------------------------------------------- output
mkdirSync(join(ROOT, 'sample'), { recursive: true });

const zip = buildZip(files.map((f) => ({
  name: `Spotify Extended Streaming History/${f.name}`,
  data: Buffer.from(JSON.stringify(f.rows), 'utf8'),
})));
writeFileSync(join(ROOT, 'sample', 'sample-history.zip'), zip);

// The genre map ships beside the sample: the app takes genres from any source
// (this file, or the Spotify API), never from a table baked into the code.
const genreMap = {};
for (const a of artists) genreMap[a.name] = [a.genre];
writeFileSync(
  join(ROOT, 'sample', 'sample-genres.json'),
  JSON.stringify({ source: 'sample', artists: genreMap }, null, 1),
);

const totalRows = files.reduce((n, f) => n + f.rows.length, 0);
const hours = records.reduce((n, r) => n + r.ms_played, 0) / 3.6e6;
const byArtist = new Map();
for (const r of records) {
  const k = r.master_metadata_album_artist_name;
  byArtist.set(k, (byArtist.get(k) || 0) + r.ms_played);
}
const ranked = [...byArtist.entries()].sort((a, b) => b[1] - a[1]);
const totalMs = records.reduce((n, r) => n + r.ms_played, 0);
console.log('top artists: ' + ranked.slice(0, 5)
  .map(([k, v]) => `${k} ${(100 * v / totalMs).toFixed(1)}%`).join(' · '));
console.log(`${files.length} files · ${totalRows.toLocaleString()} rows ` +
  `(${records.length.toLocaleString()} unique) · ${hours.toFixed(0)} h`);
console.log(`artists ${artists.length} · zip ${(zip.length / 1024).toFixed(0)} KB`);
console.log(`${START.toString()} → range ${new Date(START).toISOString().slice(0, 10)} ` +
  `… ${new Date(END).toISOString().slice(0, 10)}`);
