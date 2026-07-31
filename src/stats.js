/**
 * Every statistic the report draws from.
 *
 * `compute(d, view, options)` returns one nested object; the renderer only reads
 * from it. Each section is a loop over `view` — an Int32Array of row indices in
 * time order — so the same code serves the whole archive and any filtered slice
 * without a second implementation.
 */

import {
  F_INCOGNITO, F_OFFLINE, F_SHUFFLE, STREAM_MS, mondayOf, timeOrder,
  trackDurations, weekOf,
} from './columns.js';
import { lang, locale, months, monthsLong, strings, t } from './i18n.js';

const H = 3.6e6;               // ms per hour
export const SESSION_GAP = 30 * 60 * 1000;

export const unlabelled = () => strings().unlabelled;

// ------------------------------------------------------------------ helpers
const pad = (n) => String(n).padStart(2, '0');

export function dateKey(d, i) {
  return `${d.year[i]}-${pad(d.month[i])}-${pad(d.day[i])}`;
}

/** "YYYY-MM-DD" for a local day number. Only ever called per distinct day. */
function isoOfDay(dayNum) {
  const t = new Date(dayNum * 86400000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** "dd.mm.yyyy" for a local day number. */
function fmtDay(dayNum) {
  const x = new Date(dayNum * 86400000);
  return fmtParts(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
}

function fmtParts(y, m, d) {
  return lang() === 'tr'
    ? `${pad(d)}.${pad(m)}.${y}`
    : `${d} ${months()[m - 1]} ${y}`;
}

function fmtDate(ms) {
  const x = new Date(ms);
  return fmtParts(x.getFullYear(), x.getMonth() + 1, x.getDate());
}

function fmtDateTime(ms) {
  const x = new Date(ms);
  return `${fmtDate(ms)} ${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

function longDate(iso) {
  const [y, m, day] = iso.split('-').map(Number);
  return lang() === 'tr'
    ? `${day} ${monthsLong()[m - 1]} ${y}`
    : `${day} ${monthsLong()[m - 1]} ${y}`;
}

function longDayName(dayNum) {
  return longDate(isoOfDay(dayNum));
}

/**
 * Track and album counters are keyed by (item, artist) so two artists' versions
 * of the same title stay apart. The stride comes from the dataset rather than a
 * round constant, so the packing is exact for any library size.
 */
function pairing(d) {
  const stride = d.artists.length + 2;
  return {
    enc: (item, artist) => item * stride + (artist + 1),
    dec: (key) => [Math.floor(key / stride), (key % stride) - 1],
  };
}

function bump(map, key, by = 1) {
  map.set(key, (map.get(key) || 0) + by);
}

function topEntries(map, n = Infinity) {
  const out = [...map.entries()].sort((a, b) => b[1] - a[1]);
  return n === Infinity ? out : out.slice(0, n);
}

// ------------------------------------------------------------------ view
/** Every row, in time order — the default view. */
export function fullView(d) {
  return timeOrder(d);
}

/**
 * Narrows a view. Filters compose, and the result stays in time order so the
 * timeline-walking sections (sessions, streaks, first play of a day) keep working.
 */
export function applyFilters(d, base, f = {}) {
  const wantYears = f.years && f.years.length ? new Set(f.years) : null;
  const wantArtist = Number.isInteger(f.artist) ? f.artist : null;
  const wantNight = !!f.nightOnly;
  const wantSkips = !!f.skipsOnly;
  const skipId = f.skipReasonId;
  const minMs = f.minMs || 0;
  if (!wantYears && wantArtist === null && !wantNight && !wantSkips && !minMs) {
    return base;
  }
  const out = new Int32Array(base.length);
  let k = 0;
  for (let j = 0; j < base.length; j++) {
    const i = base[j];
    if (wantYears && !wantYears.has(d.year[i])) continue;
    if (wantArtist !== null && d.artist[i] !== wantArtist) continue;
    if (wantNight && d.hour[i] >= 5) continue;
    if (wantSkips && d.reasonEnd[i] !== skipId) continue;
    if (minMs && d.ms[i] < minMs) continue;
    out[k++] = i;
  }
  return out.subarray(0, k);
}

// ------------------------------------------------------------------ sections
function overview(d, view) {
  let total = 0;
  let streams = 0;
  const days = new Set();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    total += d.ms[i];
    if (d.ms[i] >= STREAM_MS) streams++;
    days.add(d.dayNum[i]);
  }
  const firstDay = d.dayNum[view[0]];
  const lastDay = d.dayNum[view[view.length - 1]];
  const span = lastDay - firstDay + 1;
  return {
    plays: view.length,
    streams,
    hours: total / H,
    daysEquiv: total / 8.64e7,
    artists: new Set(Array.from(view, (i) => d.artist[i]).filter((a) => a >= 0)).size,
    tracks: new Set(Array.from(view, (i) => d.track[i]).filter((t) => t >= 0)).size,
    albums: new Set(Array.from(view, (i) => d.album[i]).filter((a) => a >= 0)).size,
    first: fmtDate(d.ts[view[0]]),
    last: fmtDate(d.ts[view[view.length - 1]]),
    firstIso: isoOfDay(firstDay),
    lastIso: isoOfDay(lastDay),
    spanDays: span,
    activeDays: days.size,
    activeShare: (100 * days.size) / span,
    dailyMinutes: total / 60000 / span,
  };
}

function topLists(d, view, n = 30) {
  const P = pairing(d);
  const aMs = new Map();
  const aPlays = new Map();
  const tMs = new Map();
  const tPlays = new Map();
  const bMs = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const ms = d.ms[i];
    if (d.artist[i] >= 0) {
      bump(aMs, d.artist[i], ms);
      bump(aPlays, d.artist[i]);
    }
    if (d.track[i] >= 0) {
      const k = P.enc(d.track[i], d.artist[i]);
      bump(tMs, k, ms);
      bump(tPlays, k);
    }
    if (d.album[i] >= 0) bump(bMs, P.enc(d.album[i], d.artist[i]), ms);
  }
  const unkey = P.dec;
  return {
    artists: topEntries(aMs, n).map(([a, v]) => ({
      id: a, name: d.artists[a], hours: v / H, plays: aPlays.get(a),
    })),
    tracks: topEntries(tMs, n).map(([k, v]) => {
      const [t, a] = unkey(k);
      return {
        name: d.tracks[t], artist: a >= 0 ? d.artists[a] : '—',
        hours: v / H, plays: tPlays.get(k),
      };
    }),
    albums: topEntries(bMs, n).map(([k, v]) => {
      const [b, a] = unkey(k);
      return { name: d.albums[b], artist: a >= 0 ? d.artists[a] : '—', hours: v / H };
    }),
    artistMs: aMs,
  };
}

/** Albums ranked by how many distinct tracks you played from them. */
function albumDepth(d, view, limit = 20) {
  const P = pairing(d);
  const tracks = new Map();
  const ms = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    if (d.album[i] < 0 || d.track[i] < 0) continue;
    const k = P.enc(d.album[i], d.artist[i]);
    if (!tracks.has(k)) tracks.set(k, new Set());
    tracks.get(k).add(d.track[i]);
    bump(ms, k, d.ms[i]);
  }
  const rows = [];
  for (const [k, set] of tracks) {
    const [b, a] = P.dec(k);
    rows.push({
      name: d.albums[b], artist: a >= 0 ? d.artists[a] : '—',
      tracks: set.size, hours: ms.get(k) / H,
    });
  }
  rows.sort((x, y) => y.tracks - x.tracks || y.hours - x.hours);
  return rows.slice(0, limit);
}

function yearly(d, view) {
  const P = pairing(d);
  const ms = new Map();
  const plays = new Map();
  const art = new Map();
  const trk = new Map();
  const firstSeen = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const y = d.year[i];
    bump(ms, y, d.ms[i]);
    bump(plays, y);
    if (!art.has(y)) { art.set(y, new Map()); trk.set(y, new Map()); }
    if (d.artist[i] >= 0) {
      bump(art.get(y), d.artist[i], d.ms[i]);
      const prev = firstSeen.get(d.artist[i]);
      if (prev === undefined || y < prev) firstSeen.set(d.artist[i], y);
    }
    if (d.track[i] >= 0) {
      bump(trk.get(y), P.enc(d.track[i], d.artist[i]), d.ms[i]);
    }
  }
  const newPerYear = new Map();
  for (const y of firstSeen.values()) bump(newPerYear, y);

  const years = [...ms.keys()].sort((a, b) => a - b);
  const rows = years.map((y) => {
    const topA = topEntries(art.get(y), 1)[0];
    const topT = topEntries(trk.get(y), 1)[0];
    const ta = topT ? P.dec(topT[0])[1] : -1;
    return {
      year: y,
      hours: ms.get(y) / H,
      plays: plays.get(y),
      artists: art.get(y).size,
      tracks: trk.get(y).size,
      newArtists: newPerYear.get(y) || 0,
      topArtist: topA ? d.artists[topA[0]] : '—',
      topTrack: topT ? d.tracks[P.dec(topT[0])[0]] : '—',
      topTrackArtist: ta >= 0 ? d.artists[ta] : '',
    };
  });
  return { rows, years, artistMsByYear: art, firstSeen };
}

function monthly(d, view) {
  const ms = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    bump(ms, d.year[i] * 100 + d.month[i], d.ms[i]);
  }
  let running = 0;
  return [...ms.keys()].sort((a, b) => a - b).map((k) => {
    const y = Math.floor(k / 100);
    const m = k % 100;
    const hours = ms.get(k) / H;
    running += hours;
    return { year: y, month: m, label: `${months()[m - 1]} ${y}`, hours, cumulative: running };
  });
}

function rhythms(d, view, years) {
  const grid = Array.from({ length: 7 }, () => new Float64Array(24));
  const hour = new Float64Array(24);
  const wday = new Float64Array(7);
  const month = new Float64Array(12);
  const byYearHour = new Map(years.map((y) => [y, new Float64Array(24)]));
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const m = d.ms[i];
    grid[d.weekday[i]][d.hour[i]] += m;
    hour[d.hour[i]] += m;
    wday[d.weekday[i]] += m;
    month[d.month[i] - 1] += m;
    byYearHour.get(d.year[i])[d.hour[i]] += m;
  }
  const toHours = (a) => Array.from(a, (v) => v / H);
  let peak = 0;
  for (let h = 1; h < 24; h++) if (hour[h] > hour[peak]) peak = h;
  let busiestDay = 0;
  for (let k = 1; k < 7; k++) if (wday[k] > wday[busiestDay]) busiestDay = k;

  // Weekday and weekend hour profiles, averaged per slot so five days do not
  // simply outweigh two.
  const weekdayHour = new Float64Array(24);
  const weekendHour = new Float64Array(24);
  for (let h = 0; h < 24; h++) {
    for (let k = 0; k < 5; k++) weekdayHour[h] += grid[k][h];
    for (let k = 5; k < 7; k++) weekendHour[h] += grid[k][h];
    weekdayHour[h] /= 5;
    weekendHour[h] /= 2;
  }
  let weekdayTotal = 0;
  let weekendTotal = 0;
  for (let k = 0; k < 5; k++) weekdayTotal += wday[k];
  for (let k = 5; k < 7; k++) weekendTotal += wday[k];
  const perWeekday = weekdayTotal / 5;
  const perWeekend = weekendTotal / 2;

  // Each year's own hour profile as a share of that year, so a quiet year is
  // still comparable with a heavy one.
  const yearHourShare = years.map((y) => {
    const row = byYearHour.get(y);
    let tot = 0;
    for (let h = 0; h < 24; h++) tot += row[h];
    return Array.from(row, (v) => (tot ? (100 * v) / tot : 0));
  });

  return {
    grid: grid.map(toHours),
    hour: toHours(hour),
    weekday: toHours(wday),
    month: toHours(month),
    weekdayHour: toHours(weekdayHour),
    weekendHour: toHours(weekendHour),
    yearHourShare,
    peak,
    busiestDay,
    weekendDelta: perWeekday ? (100 * (perWeekend - perWeekday)) / perWeekday : 0,
  };
}

function calendar(d, view) {
  const days = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    bump(days, d.dayNum[i], d.ms[i]);
  }
  // The chart wants ISO keys, but only once per distinct day rather than per row.
  const out = {};
  for (const [k, v] of days) out[isoOfDay(k)] = v / H;
  return {
    days: out,
    first: isoOfDay(d.dayNum[view[0]]),
    last: isoOfDay(d.dayNum[view[view.length - 1]]),
  };
}

/**
 * Genres come from a supplied map, never from a table baked into the code:
 * a hand-written list only ever fits the person who wrote it.
 * An artist with several genres is attributed to its first — Spotify orders
 * them by relevance, and splitting the time would make every share ambiguous.
 */
function genreStats(d, view, genreMap, years) {
  const UNL = unlabelled();
  const primary = new Map();
  const genreOf = (id) => {
    if (id < 0) return UNL;
    let g = primary.get(id);
    if (g === undefined) {
      const list = genreMap ? genreMap[d.artists[id]] : null;
      g = list && list.length ? list[0] : UNL;
      primary.set(id, g);
    }
    return g;
  };

  const gMs = new Map();
  const byYear = new Map();
  let labelled = 0;
  let total = 0;
  for (const y of years) byYear.set(y, new Map());
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const g = genreOf(d.artist[i]);
    total += d.ms[i];
    bump(gMs, g, d.ms[i]);
    bump(byYear.get(d.year[i]), g, d.ms[i]);
    if (g !== UNL) labelled += d.ms[i];
  }
  const ranked = topEntries(gMs).filter(([g]) => g !== UNL);
  return {
    available: !!genreMap,
    unlabelled: UNL,
    allTime: ranked.map(([g, v]) => ({
      genre: g, hours: v / H, share: labelled ? (100 * v) / labelled : 0,
    })),
    coverage: total ? (100 * labelled) / total : 0,
    byYear,
    top: ranked.slice(0, 8).map(([g]) => g),
  };
}

function discovery(d, view, yearInfo) {
  const { firstSeen, years } = yearInfo;
  const cohort = new Map(years.map((y) => [y, { fresh: 0, old: 0 }]));
  const plays = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const a = d.artist[i];
    if (a < 0) continue;
    const c = cohort.get(d.year[i]);
    if (firstSeen.get(a) === d.year[i]) c.fresh += d.ms[i]; else c.old += d.ms[i];
    bump(plays, a);
  }
  let once = 0;
  for (const n of plays.values()) if (n === 1) once++;
  return {
    rows: years.map((y) => {
      const c = cohort.get(y);
      const tot = c.fresh + c.old || 1;
      return {
        year: y, newHours: c.fresh / H, oldHours: c.old / H,
        newShare: (100 * c.fresh) / tot,
      };
    }),
    oneOffs: once,
    oneOffShare: plays.size ? (100 * once) / plays.size : 0,
  };
}

function rankMovement(d, yearInfo, topN = 6) {
  const { artistMsByYear, years } = yearInfo;
  const overall = new Map();
  for (const y of years) {
    for (const [a, v] of artistMsByYear.get(y)) bump(overall, a, v);
  }
  const leaders = topEntries(overall, topN).map(([a]) => a);
  const ranksByYear = new Map();
  for (const y of years) {
    const ordered = topEntries(artistMsByYear.get(y)).map(([a]) => a);
    const pos = new Map();
    ordered.forEach((a, idx) => pos.set(a, idx + 1));
    ranksByYear.set(y, pos);
  }
  return {
    years,
    series: leaders.map((a) => ({
      name: d.artists[a],
      ranks: years.map((y) => ranksByYear.get(y).get(a) || null),
    })),
  };
}

function skipping(d, view, skipId) {
  const P = pairing(d);
  const dur = trackDurations(d);
  const byYearTotal = new Map();
  const byYearSkip = new Map();
  const reasonYear = new Map();
  const trkTotal = new Map();
  const trkSkip = new Map();
  const trkMs = new Map();
  const completion = new Array(20).fill(0);
  const bail = new Array(24).fill(0);
  const hourTotal = new Float64Array(24);
  const hourSkip = new Float64Array(24);
  let quickSkips = 0;

  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const y = d.year[i];
    bump(byYearTotal, y);
    if (!reasonYear.has(y)) reasonYear.set(y, new Map());
    bump(reasonYear.get(y), d.reasons[d.reasonEnd[i]]);
    const isSkip = d.reasonEnd[i] === skipId;
    if (isSkip) bump(byYearSkip, y);
    hourTotal[d.hour[i]]++;
    if (isSkip) {
      hourSkip[d.hour[i]]++;
      if (d.ms[i] <= 10000) quickSkips++;
    }

    const t = d.track[i];
    if (t < 0) continue;
    const k = P.enc(t, d.artist[i]);
    bump(trkTotal, k);
    bump(trkMs, k, d.ms[i]);
    if (isSkip) {
      bump(trkSkip, k);
      bail[Math.min(Math.floor(d.ms[i] / 5000), 23)]++;
    }
    if (dur[t] >= STREAM_MS) {
      completion[Math.min(Math.floor((20 * d.ms[i]) / dur[t]), 19)]++;
    }
  }

  const years = [...byYearTotal.keys()].sort((a, b) => a - b);
  const abandoned = [];
  for (const [k, plays] of trkTotal) {
    if (plays < 12) continue;
    const skips = trkSkip.get(k) || 0;
    const [t, a] = P.dec(k);
    abandoned.push({
      name: d.tracks[t], artist: a >= 0 ? d.artists[a] : '—',
      plays, skips, rate: (100 * skips) / plays, hours: trkMs.get(k) / H,
    });
  }
  abandoned.sort((x, y) => y.rate - x.rate || y.plays - x.plays);
  const stubborn = abandoned.filter((r) => r.skips >= 10)
    .sort((x, y) => y.skips - x.skips);

  let totalSkips = 0;
  for (const v of byYearSkip.values()) totalSkips += v;
  return {
    byHour: Array.from(hourTotal, (tot, h) => (tot ? (100 * hourSkip[h]) / tot : 0)),
    quickShare: totalSkips ? (100 * quickSkips) / totalSkips : 0,
    rateByYear: years.map((y) => ({
      year: y,
      rate: (100 * (byYearSkip.get(y) || 0)) / byYearTotal.get(y),
      skips: byYearSkip.get(y) || 0,
    })),
    overallRate: view.length ? (100 * totalSkips) / view.length : 0,
    totalSkips,
    abandoned: abandoned.slice(0, 25),
    stubborn: stubborn.slice(0, 15),
    completion,
    bail,
    reasonYear,
    years,
  };
}

function sessions(d, view) {
  const groups = [];
  let current = [];
  let prevEnd = null;
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const start = d.ts[i];
    if (prevEnd !== null && start - prevEnd > SESSION_GAP) {
      groups.push(current);
      current = [];
    }
    current.push(i);
    prevEnd = start + d.ms[i];
  }
  if (current.length) groups.push(current);

  const hist = new Array(13).fill(0);
  const perYear = new Map();
  const sized = groups.map((g) => {
    let ms = 0;
    for (const i of g) ms += d.ms[i];
    hist[Math.min(Math.floor(ms / (15 * 60000)), 12)]++;
    bump(perYear, d.year[g[0]]);
    return { g, ms };
  });
  sized.sort((a, b) => b.ms - a.ms);
  const lengths = groups.map((g) => g.reduce((n, i) => n + d.ms[i], 0))
    .sort((a, b) => a - b);

  return {
    count: groups.length,
    medianMin: groups.length ? lengths[Math.floor(lengths.length / 2)] / 60000 : 0,
    hist,
    perYear,
    longest: sized.slice(0, 10).map(({ g, ms }) => {
      const counts = new Map();
      for (const i of g) if (d.artist[i] >= 0) bump(counts, d.artist[i]);
      return {
        date: fmtDateTime(d.ts[g[0]]),
        hours: ms / H,
        tracks: g.length,
        artists: topEntries(counts, 4).map(([a]) => d.artists[a]).join(', '),
        opened: d.track[g[0]] >= 0 ? d.tracks[d.track[g[0]]] : '—',
      };
    }),
  };
}

function streaks(d, view) {
  const nums = [...new Set(Array.from(view, (i) => d.dayNum[i]))]
    .sort((a, b) => a - b);
  let best = 1;
  let run = 1;
  let runStart = nums[0];
  let bestStart = nums[0];
  let bestEnd = nums[0];
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] - nums[i - 1] === 1) run++;
    else { run = 1; runStart = nums[i]; }
    if (run > best) { best = run; bestStart = runStart; bestEnd = nums[i]; }
  }
  const silences = [];
  for (let i = 1; i < nums.length; i++) {
    const gap = nums[i] - nums[i - 1];
    if (gap > 1) {
      silences.push({
        from: fmtDay(nums[i - 1]), to: fmtDay(nums[i]), days: gap - 1,
      });
    }
  }
  silences.sort((a, b) => b.days - a.days);
  return {
    longest: best,
    longestFrom: fmtDay(bestStart),
    longestTo: fmtDay(bestEnd),
    silences: silences.slice(0, 8),
  };
}

function obsessions(d, view) {
  const P = pairing(d);
  // Nested integer maps: bucket -> track key -> count. A composite key would
  // either be a string per row or wide enough to overflow exact arithmetic.
  const perDay = new Map();
  const perWeek = new Map();
  const nest = (outer, bucket, key) => {
    let inner = outer.get(bucket);
    if (!inner) { inner = new Map(); outer.set(bucket, inner); }
    bump(inner, key);
  };
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    if (d.track[i] < 0 || d.ms[i] < STREAM_MS) continue;
    const k = P.enc(d.track[i], d.artist[i]);
    nest(perDay, d.dayNum[i], k);
    nest(perWeek, weekOf(d.dayNum[i]), k);
  }
  const flatten = (outer, when) => {
    const rows = [];
    for (const [bucket, inner] of outer) {
      for (const [k, count] of inner) {
        const [t, a] = P.dec(k);
        rows.push({
          name: d.tracks[t], artist: a >= 0 ? d.artists[a] : '—',
          when: when(bucket), plays: count,
        });
      }
    }
    return rows.sort((x, y) => y.plays - x.plays).slice(0, 15);
  };
  return {
    day: flatten(perDay, (b) => fmtDay(b)),
    week: flatten(perWeek, (b) => `${fmtDay(mondayOf(b))} haftası`),
  };
}

function behaviour(d, view) {
  const platYear = new Map();
  const platTotal = new Map();
  const shuffleYear = new Map();
  const offlineYear = new Map();
  let incognito = 0;
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const y = d.year[i];
    const p = d.platforms[d.platform[i]];
    if (!platYear.has(y)) {
      platYear.set(y, new Map());
      shuffleYear.set(y, [0, 0]);
      offlineYear.set(y, [0, 0]);
    }
    bump(platYear.get(y), p, d.ms[i]);
    bump(platTotal, p, d.ms[i]);
    const f = d.flags[i];
    shuffleYear.get(y)[f & F_SHUFFLE ? 0 : 1]++;
    offlineYear.get(y)[f & F_OFFLINE ? 0 : 1]++;
    if (f & F_INCOGNITO) incognito++;
  }
  const years = [...platYear.keys()].sort((a, b) => a - b);
  const share = (pair) => (100 * pair[0]) / (pair[0] + pair[1] || 1);
  return {
    platformTotal: topEntries(platTotal).map(([p, v]) => ({ name: p, hours: v / H })),
    platformYear: platYear,
    topPlatforms: topEntries(platTotal, 4).map(([p]) => p),
    shuffle: years.map((y) => ({ year: y, share: share(shuffleYear.get(y)) })),
    offline: years.map((y) => ({ year: y, share: share(offlineYear.get(y)) })),
    incognito,
    years,
  };
}

function countries(d, view) {
  const ms = new Map();
  const plays = new Map();
  const first = new Map();
  const last = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const c = d.countries[d.country[i]];
    bump(ms, c, d.ms[i]);
    bump(plays, c);
    const t = d.ts[i];
    if (!first.has(c) || t < first.get(c)) first.set(c, t);
    if (!last.has(c) || t > last.get(c)) last.set(c, t);
  }
  return topEntries(ms).map(([c, v]) => ({
    code: c, hours: v / H, plays: plays.get(c),
    first: fmtDate(first.get(c)), last: fmtDate(last.get(c)),
  }));
}

function dayparts(d, view) {
  const P = pairing(d);
  const night = new Map();
  let nightMs = 0;
  let dayMs = 0;
  const firsts = new Map();
  const lasts = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const isNight = d.hour[i] < 5;
    if (isNight) nightMs += d.ms[i]; else dayMs += d.ms[i];
    if (isNight && d.artist[i] >= 0) bump(night, d.artist[i], d.ms[i]);
    const k = d.dayNum[i];
    if (!firsts.has(k)) firsts.set(k, i);
    lasts.set(k, i);
  }
  const topTracks = (idxs, n = 12) => {
    const c = new Map();
    for (const i of idxs) {
      if (d.track[i] >= 0) bump(c, P.enc(d.track[i], d.artist[i]));
    }
    return topEntries(c, n).map(([k, v]) => {
      const [t, a] = P.dec(k);
      return { name: d.tracks[t], artist: a >= 0 ? d.artists[a] : '—', count: v };
    });
  };
  return {
    nightArtists: topEntries(night, 15).map(([a, v]) => ({
      name: d.artists[a], hours: v / H,
    })),
    nightHours: nightMs / H,
    nightShare: (100 * nightMs) / (nightMs + dayMs || 1),
    firstOfDay: topTracks(firsts.values()),
    lastOfDay: topTracks(lasts.values()),
  };
}

function loyalty(d, view, tops, yearInfo) {
  const values = [...tops.artistMs.values()].sort((a, b) => a - b);
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const lorenz = [];
  let run = 0;
  const stride = Math.max(1, Math.floor(values.length / 200));
  values.forEach((v, idx) => {
    run += v;
    if ((idx + 1) % stride === 0 || idx === values.length - 1) {
      lorenz.push([(100 * (idx + 1)) / values.length, (100 * run) / total]);
    }
  });
  let area = 0;
  for (let i = 1; i < lorenz.length; i++) {
    area += ((lorenz[i][1] + lorenz[i - 1][1]) / 2) * (lorenz[i][0] - lorenz[i - 1][0]) / 100;
  }
  const gini = 1 - (2 * area) / 100;

  const concentration = yearInfo.years.map((y) => {
    const c = yearInfo.artistMsByYear.get(y);
    const tot = [...c.values()].reduce((a, b) => a + b, 0) || 1;
    const ranked = topEntries(c).map(([, v]) => v);
    const sum = (n) => ranked.slice(0, n).reduce((a, b) => a + b, 0);
    return {
      year: y, top10: (100 * sum(10)) / tot, top50: (100 * sum(50)) / tot,
      artists: ranked.length,
    };
  });

  const span = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    if (d.artist[i] < 0) continue;
    if (!span.has(d.artist[i])) span.set(d.artist[i], new Set());
    span.get(d.artist[i]).add(d.year[i]);
  }
  const nYears = yearInfo.years.length;
  const constant = [...span.entries()]
    .filter(([, ys]) => ys.size >= nYears - 1)
    .sort((a, b) => b[1].size - a[1].size
      || (tops.artistMs.get(b[0]) || 0) - (tops.artistMs.get(a[0]) || 0))
    .slice(0, 20)
    .map(([a, ys]) => ({
      name: d.artists[a], years: ys.size, hours: (tops.artistMs.get(a) || 0) / H,
    }));

  // How many artists account for half the listening — the single clearest
  // measure of how wide someone's taste actually is.
  const descending = [...tops.artistMs.values()].sort((a, b) => b - a);
  let half = 0;
  let cumulative = 0;
  for (const v of descending) {
    cumulative += v;
    half++;
    if (cumulative >= total / 2) break;
  }

  return {
    lorenz, gini, concentration, constant, nYears,
    halfLifeArtists: half,
    artistCount: descending.length,
  };
}

function longevity(d, view, yearInfo) {
  const P = pairing(d);
  const need = yearInfo.years.length;
  const tYears = new Map();
  const tMs = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    if (d.track[i] < 0) continue;
    const k = P.enc(d.track[i], d.artist[i]);
    if (!tYears.has(k)) tYears.set(k, new Set());
    tYears.get(k).add(d.year[i]);
    bump(tMs, k, d.ms[i]);
  }
  const evergreen = [];
  for (const [k, ys] of tYears) {
    if (ys.size < need) continue;
    const [t, a] = P.dec(k);
    evergreen.push({
      name: d.tracks[t], artist: a >= 0 ? d.artists[a] : '—',
      hours: tMs.get(k) / H, years: ys.size,
    });
  }
  evergreen.sort((x, y) => y.hours - x.hours);
  return { evergreen, nYears: need };
}

function records(d, view) {
  const perDay = new Map();
  const tracksDay = new Map();
  const perWeek = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    const k = d.dayNum[i];
    bump(perDay, k, d.ms[i]);
    if (!tracksDay.has(k)) tracksDay.set(k, []);
    tracksDay.get(k).push(i);
    bump(perWeek, weekOf(k), d.ms[i]);
  }
  const bestDay = topEntries(perDay, 1)[0];
  const bestWeek = topEntries(perWeek, 1)[0];
  const idxs = tracksDay.get(bestDay[0]);
  const art = new Map();
  for (const i of idxs) if (d.artist[i] >= 0) bump(art, d.artist[i]);
  return {
    bestDay: {
      date: longDayName(bestDay[0]),
      hours: bestDay[1] / H,
      plays: idxs.length,
      artists: topEntries(art, 5).map(([a]) => d.artists[a]).join(', '),
    },
    bestWeek: { week: fmtDay(mondayOf(bestWeek[0])), hours: bestWeek[1] / H },
  };
}

function comebacks(d, view) {
  const seq = new Map();
  for (let j = 0; j < view.length; j++) {
    const i = view[j];
    if (d.artist[i] < 0) continue;
    if (!seq.has(d.artist[i])) seq.set(d.artist[i], []);
    seq.get(d.artist[i]).push(d.ts[i]);
  }
  const out = [];
  const YEAR_PLUS = 400 * 86400000;
  for (const [a, ts] of seq) {
    if (ts.length < 25) continue;
    let bestGap = 0;
    let at = null;
    for (let i = 1; i < ts.length; i++) {
      if (ts[i] - ts[i - 1] > bestGap) { bestGap = ts[i] - ts[i - 1]; at = i; }
    }
    if (bestGap <= YEAR_PLUS || at === null) continue;
    const after = ts.length - at;
    if (after < 10) continue;
    const mm = (ms) => {
      const t = new Date(ms);
      return `${pad(t.getMonth() + 1)}.${t.getFullYear()}`;
    };
    out.push({
      name: d.artists[a],
      gapDays: Math.floor(bestGap / 86400000),
      left: mm(ts[at - 1]),
      back: mm(ts[at]),
      playsAfter: after,
    });
  }
  out.sort((x, y) => y.gapDays - x.gapDays);
  return out.slice(0, 12);
}

// ------------------------------------------------------------------ entry
export function compute(d, view, options = {}) {
  const skipId = d.reasons.indexOf('fwdbtn');
  const tops = topLists(d, view);
  const yearInfo = yearly(d, view);
  return {
    overview: overview(d, view),
    tops,
    yearly: yearInfo,
    monthly: monthly(d, view),
    rhythms: rhythms(d, view, yearInfo.years),
    calendar: calendar(d, view),
    genres: genreStats(d, view, options.genreMap, yearInfo.years),
    discovery: discovery(d, view, yearInfo),
    rankMovement: rankMovement(d, yearInfo),
    skipping: skipping(d, view, skipId),
    sessions: sessions(d, view),
    streaks: streaks(d, view),
    obsessions: obsessions(d, view),
    behaviour: behaviour(d, view),
    countries: countries(d, view),
    dayparts: dayparts(d, view),
    loyalty: loyalty(d, view, tops, yearInfo),
    longevity: longevity(d, view, yearInfo),
    records: records(d, view),
    comebacks: comebacks(d, view),
    albumDepth: albumDepth(d, view),
    meta: {
      files: d.files,
      duplicates: d.duplicates,
      timeZone: d.timeZone,
      artistsTotal: d.artists.length,
      tracksTotal: d.tracks.length,
    },
  };
}
