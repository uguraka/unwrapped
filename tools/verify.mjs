/**
 * Checks the JS port against the Python prototype's numbers.
 *
 *   TZ=Europe/Istanbul node tools/verify.mjs <archive>
 *
 * The expected values below were produced by reference/python-prototype on the
 * same archive. Any drift here means the port changed a definition, which is
 * exactly the bug class a rewrite introduces.
 */

import { openAsBlob } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { load } from '../src/loader.js';
import { compute, fullView } from '../src/stats.js';

const target = process.argv[2] || 'my_spotify_data.zip';

async function named(path) {
  const blob = await openAsBlob(path);
  return Object.defineProperty(blob, 'name', {
    value: path.slice(path.lastIndexOf('/') + 1),
  });
}

const info = await stat(target);
let input;
if (info.isDirectory()) {
  const names = (await readdir(target))
    .filter((n) => /^Streaming_History.*\.json$/i.test(n)).sort();
  input = await Promise.all(names.map((n) => named(join(target, n))));
} else {
  input = await named(target);
}

const t0 = performance.now();
const d = await load(input);
const tLoad = performance.now() - t0;
const t1 = performance.now();
const view = fullView(d);
const s = compute(d, view);
const tStats = performance.now() - t1;

/** Reference figures from the Python prototype, real archive. */
const EXPECTED = {
  'overview.plays': 130474,
  'overview.streams': 95213,
  'overview.artists': 4635,
  'overview.tracks': 14499,
  'overview.albums': 9228,
  'overview.spanDays': 3684,
  'overview.activeDays': 3310,
  'overview.first': '25.06.2016',
  'overview.last': '26.07.2026',
  'round(overview.hours)': 5873,
  'round(overview.activeShare,1)': 89.8,
  'round(overview.dailyMinutes,1)': 95.7,
  'skipping.totalSkips': 33352,
  'round(skipping.overallRate,1)': 25.6,
  'sessions.count': 10355,
  'round(sessions.medianMin)': 18,
  'streaks.longest': 212,
  'streaks.longestFrom': '31.01.2018',
  'streaks.longestTo': '30.08.2018',
  'round(loyalty.gini,3)': 0.911,
  'longevity.evergreen.length': 130,
  'records.bestDay.date': '10 Mart 2018',
  'round(records.bestDay.hours,1)': 16.1,
  'records.bestDay.plays': 245,
  'round(records.bestWeek.hours,1)': 40.2,
  'round(dayparts.nightHours)': 890,
  'round(dayparts.nightShare,1)': 15.2,
  'comebacks.length': 12,
  'countries.length': 11,
  'rhythms.peak': 18,
  'discovery.oneOffs': 2180,
  'round(discovery.oneOffShare,1)': 47.0,
  'tops.artists.0.name': 'Pink Floyd',
  'round(tops.artists.0.hours,1)': 272.7,
  'tops.tracks.0.name': 'Riders on the Storm',
  'yearly.years.length': 11,
};

function resolve(expr) {
  const m = /^round\((.+?)(?:,(\d+))?\)$/.exec(expr);
  const path = m ? m[1] : expr;
  let v = path.split('.').reduce((o, k) => (o == null ? o : o[k]), s);
  if (m && typeof v === 'number') {
    const dec = m[2] ? Number(m[2]) : 0;
    v = Math.round(v * 10 ** dec) / 10 ** dec;
  }
  return v;
}

let bad = 0;
for (const [expr, want] of Object.entries(EXPECTED)) {
  const got = resolve(expr);
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${expr.padEnd(34)} `
    + `${String(got).padEnd(22)}${ok ? '' : `expected ${want}`}`);
}

console.log();
console.log(`load ${tLoad.toFixed(0)} ms · stats ${tStats.toFixed(0)} ms · `
  + `${d.n.toLocaleString('tr-TR')} rows`);
console.log(bad === 0
  ? `all ${Object.keys(EXPECTED).length} reference values match the prototype`
  : `${bad} of ${Object.keys(EXPECTED).length} values drifted`);
process.exit(bad === 0 ? 0 : 1);
