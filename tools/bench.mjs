/**
 * Loads an archive through the browser code path and reports what came out.
 *
 *   node tools/bench.mjs sample/sample-history.zip
 *   node tools/bench.mjs ~/my_spotify_data.zip
 *   node tools/bench.mjs "path/to/Spotify Extended Streaming History"
 *
 * The loader has no browser-only dependencies, so the numbers here are the
 * numbers the page will show — which makes this the fastest way to check the
 * port against the Python prototype.
 */

import { openAsBlob } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { load } from '../src/loader.js';
import { STREAM_MS, timeOrder } from '../src/columns.js';

const target = process.argv[2] || 'sample/sample-history.zip';

/** Node's openAsBlob gives a Blob without a name; the loader keys off `name`. */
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
    .filter((n) => /^Streaming_History.*\.json$/i.test(n))
    .sort();
  input = await Promise.all(names.map((n) => named(join(target, n))));
} else {
  input = await named(target);
}

const t0 = performance.now();
const d = await load(input, (p) => {
  if (p.file) process.stderr.write(`\r  ${p.done + 1}/${p.total} ${p.file}          `);
});
const elapsed = performance.now() - t0;
process.stderr.write('\r' + ' '.repeat(60) + '\r');

let totalMs = 0;
let streams = 0;
const days = new Set();
for (let i = 0; i < d.n; i++) {
  totalMs += d.ms[i];
  if (d.ms[i] >= STREAM_MS) streams++;
  days.add(`${d.year[i]}-${d.month[i]}-${d.day[i]}`);
}
const order = timeOrder(d);
const first = new Date(d.ts[order[0]]);
const last = new Date(d.ts[order[d.n - 1]]);

const bytes = [d.ts, d.ms, d.artist, d.track, d.album, d.flags, d.platform,
  d.country, d.reasonStart, d.reasonEnd, d.year, d.month, d.day, d.hour,
  d.weekday].reduce((n, a) => n + a.byteLength, 0);
const stringBytes = [d.artists, d.tracks, d.albums, d.platforms, d.countries,
  d.reasons].reduce((n, xs) => n + xs.reduce((m, s) => m + s.length * 2, 0), 0);

const fmt = (n, dec = 0) => n.toLocaleString('tr-TR', {
  minimumFractionDigits: dec, maximumFractionDigits: dec,
});

console.log(`source      ${target}`);
console.log(`files       ${d.files.length}`);
console.log(`plays       ${fmt(d.n)}  (${fmt(d.duplicates)} duplicates dropped`
  + `${d.skippedRows ? `, ${fmt(d.skippedRows)} unusable` : ''})`);
console.log(`listening   ${fmt(totalMs / 3.6e6)} h  (${fmt(totalMs / 8.64e7, 1)} days)`);
console.log(`streams     ${fmt(streams)}  (>= 30 s)`);
console.log(`artists     ${fmt(d.artists.length)}`);
console.log(`tracks      ${fmt(d.tracks.length)}`);
console.log(`albums      ${fmt(d.albums.filter(Boolean).length)}`);
console.log(`active days ${fmt(days.size)}`);
console.log(`range       ${first.toISOString().slice(0, 10)} … ${last.toISOString().slice(0, 10)}`);
console.log(`platforms   ${d.platforms.join(', ')}`);
console.log(`countries   ${d.countries.join(', ')}`);
console.log(`time zone   ${d.timeZone}`);
console.log(`columns     ${fmt(bytes / 1048576, 2)} MB typed + `
  + `${fmt(stringBytes / 1048576, 2)} MB strings`);
// heapUsed is the live figure at this instant, not a high-water mark, so label
// it as such — and show what survives a collection, which is what actually has
// to fit on a phone.
console.log(`heap in use  ${fmt(process.memoryUsage().heapUsed / 1048576)} MB`);
if (typeof global.gc === 'function') {
  global.gc();
  console.log(`heap retained ${fmt(process.memoryUsage().heapUsed / 1048576)} MB`
    + '  (after forced collection)');
} else {
  console.log('heap retained  run with --expose-gc to measure');
}
console.log(`loaded in    ${fmt(elapsed, 0)} ms`);
