/**
 * Turns a user-supplied archive into a columnar dataset.
 *
 * Accepts what people actually have: the my_spotify_data.zip straight from
 * Spotify, or a handful of loose Streaming_History_*.json files.
 *
 * Files are parsed one at a time and folded into columns immediately, so peak
 * memory is one file's object graph (~30 MB) rather than the whole archive's.
 *
 * Runs in a worker (see worker.js), but has no worker-specific code, so it can
 * be driven from Node in tests just as well.
 */

import { ColumnBuilder } from './columns.js';
import { ZipError, isHistoryEntry, listEntries, readEntryText } from './unzip.js';
import { t } from './i18n.js';

const noop = () => {};

function shortName(path) {
  return path.slice(path.lastIndexOf('/') + 1);
}

/**
 * @param {Blob|File|Array<Blob|File>} input
 * @param {(p: {phase: string, done: number, total: number, file?: string}) => void} onProgress
 */
export async function load(input, onProgress = noop) {
  const inputs = Array.isArray(input) ? input : [input];
  const builder = new ColumnBuilder(1 << 16);

  const jobs = [];
  for (const item of inputs) {
    const name = item.name || '';
    if (/\.zip$/i.test(name) || (!name && item.size > 0 && !/\.json$/i.test(name))) {
      let entries;
      try {
        entries = await listEntries(item);
      } catch (err) {
        if (err instanceof ZipError && /\.json$/i.test(name)) {
          jobs.push({ kind: 'blob', name, blob: item });
          continue;
        }
        throw err;
      }
      const history = entries.filter((e) => isHistoryEntry(e.name));
      if (!history.length) {
        throw new ZipError(t('errors.noHistory'));
      }
      history.sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of history) {
        jobs.push({ kind: 'entry', name: shortName(entry.name), zip: item, entry });
      }
    } else {
      jobs.push({ kind: 'blob', name: shortName(name) || 'history.json', blob: item });
    }
  }

  if (!jobs.length) throw new ZipError(t('errors.noFiles'));

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    onProgress({ phase: 'parse', done: i, total: jobs.length, file: job.name });
    const text = job.kind === 'entry'
      ? await readEntryText(job.zip, job.entry)
      : await job.blob.text();

    let records;
    try {
      records = JSON.parse(text);
    } catch {
      throw new ZipError(t('errors.badJson', { name: job.name }));
    }
    if (!Array.isArray(records)) {
      throw new ZipError(t('errors.notArray', { name: job.name }));
    }
    builder.addFile(job.name, records);
    // Let the parsed graph go before the next file is read.
    records = null;
  }

  onProgress({ phase: 'parse', done: jobs.length, total: jobs.length });
  const dataset = builder.finish();
  if (dataset.n === 0) {
    throw new ZipError(t('errors.noRecords'));
  }
  return dataset;
}
