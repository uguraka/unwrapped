/**
 * Parses the archive off the main thread.
 *
 * Inflating and parsing ~100 MB of JSON takes a couple of seconds; on the main
 * thread that is a frozen tab with no progress bar. The finished columns go back
 * as transferred buffers, so handing over a decade of listening costs nothing.
 */

import { transferables } from './columns.js';
import { load } from './loader.js';

self.onmessage = async (event) => {
  const { id, files } = event.data || {};
  try {
    const dataset = await load(files, (progress) => {
      self.postMessage({ id, type: 'progress', progress });
    });
    self.postMessage({ id, type: 'done', dataset }, transferables(dataset));
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      message: err && err.message ? err.message : String(err),
    });
  }
};
