/**
 * Optional genre enrichment through the Spotify Web API.
 *
 * Streaming-history exports carry no genre field at all; genre only exists on the
 * API's artist endpoint. So this is opt-in, and deliberately kept off the
 * critical path: the report works without it, and nobody is asked to sign in to
 * read their own archive.
 *
 * Design notes:
 *
 * - PKCE, no client secret. A secret cannot live in a page, and the plain
 *   client-credentials flow needs one, so this uses the authorization-code flow
 *   with PKCE and the visitor's own app credentials.
 * - A popup, not a redirect. Redirecting away would drop the parsed archive and
 *   force the visitor to pick the file again; the popup posts its code back and
 *   the page keeps everything in memory.
 * - Artists are reached via one representative track each (see columns.js):
 *   ~4.6k artists become ~190 requests rather than one search per artist.
 * - Results are cached in localStorage, so a second visit costs nothing.
 */

import { t } from './i18n.js';

const AUTH = 'https://accounts.spotify.com/authorize';
const TOKEN = 'https://accounts.spotify.com/api/token';
const API = 'https://api.spotify.com/v1';
const CACHE_KEY = 'unwrapped.genres.v1';
const CLIENT_KEY = 'unwrapped.clientId';

const redirectUri = () => new URL('callback.html', window.location.href).href;

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ------------------------------------------------------------------- PKCE
function randomString(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

function base64url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function challenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(digest);
}

/** Opens the consent popup and resolves with the returned authorization code. */
async function authorize(clientId) {
  const verifier = randomString(64);
  const state = randomString(16);
  const url = new URL(AUTH);
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: await challenge(verifier),
    state,
    scope: '',
  }).toString();

  const popup = window.open(url.toString(), 'unwrapped-auth',
    'width=520,height=680,menubar=no,toolbar=no');
  if (!popup) throw new Error(t('enrich.popupBlocked'));

  const code = await new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      if (popup.closed) { cleanup(); reject(new Error(t('enrich.windowClosed'))); }
    }, 500);
    function onMessage(event) {
      if (event.origin !== window.location.origin) return;
      const data = event.data || {};
      if (data.source !== 'unwrapped-auth') return;
      cleanup();
      popup.close();
      if (data.error) reject(new Error(t('enrich.rejected', { error: data.error })));
      else if (data.state !== state) reject(new Error(t('enrich.stateMismatch')));
      else resolve(data.code);
    }
    function cleanup() {
      clearInterval(timer);
      window.removeEventListener('message', onMessage);
    }
    window.addEventListener('message', onMessage);
  });

  const res = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      client_id: clientId,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`${t('enrich.tokenFailed', { status: res.status })} `
      + detail.slice(0, 160));
  }
  return (await res.json()).access_token;
}

// --------------------------------------------------------------- API calls
/** GET with one retry per 429, honouring Retry-After. */
async function get(path, token) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${API}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 429) {
      const wait = Number(res.headers.get('Retry-After') || 2);
      await new Promise((r) => setTimeout(r, (wait + 0.5) * 1000));
      continue;
    }
    if (res.status === 401) throw new Error(t('enrich.expired'));
    if (!res.ok) throw new Error(t('enrich.apiError', { status: res.status }));
    return res.json();
  }
  throw new Error(t('enrich.rateLimit'));
}

function chunk(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Resolves genres for every artist in the dataset.
 * Two hops: track ids give artist ids, artist ids give genres.
 */
export async function fetchGenres(data, token, onProgress = () => {}) {
  const wanted = [];
  for (let id = 0; id < data.artists.length; id++) {
    const uri = data.artistUri[id];
    if (typeof uri === 'string' && uri.startsWith('spotify:track:')) {
      wanted.push({ id, trackId: uri.slice('spotify:track:'.length) });
    }
  }

  const trackBatches = chunk(wanted, 50);
  const artistIdByName = new Map();
  let done = 0;
  for (const batch of trackBatches) {
    const json = await get(`/tracks?ids=${batch.map((b) => b.trackId).join(',')}`, token);
    (json.tracks || []).forEach((track, k) => {
      if (!track || !track.artists || !track.artists.length) return;
      const ourName = data.artists[batch[k].id];
      // A track lists every credited artist; prefer the one this row is filed
      // under, and only fall back to the lead artist.
      const match = track.artists.find((a) => a.name === ourName) || track.artists[0];
      if (match && match.id) artistIdByName.set(ourName, match.id);
    });
    done++;
    onProgress({ phase: 'tracks', done, total: trackBatches.length });
  }

  const ids = [...new Set(artistIdByName.values())];
  const nameById = new Map();
  for (const [name, id] of artistIdByName) {
    if (!nameById.has(id)) nameById.set(id, []);
    nameById.get(id).push(name);
  }

  const artistBatches = chunk(ids, 50);
  const genreMap = {};
  done = 0;
  for (const batch of artistBatches) {
    const json = await get(`/artists?ids=${batch.join(',')}`, token);
    for (const artist of json.artists || []) {
      if (!artist) continue;
      const genres = (artist.genres || []).slice(0, 4);
      if (!genres.length) continue;
      for (const name of nameById.get(artist.id) || []) genreMap[name] = genres;
    }
    done++;
    onProgress({ phase: 'artists', done, total: artistBatches.length });
  }
  return genreMap;
}

// ------------------------------------------------------------------- cache
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.artists ? parsed : null;
  } catch {
    return null;
  }
}

function writeCache(map) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      savedAt: new Date().toISOString(), artists: map,
    }));
  } catch {
    // A full quota is not worth failing the run over; the map stays in memory.
  }
}

// -------------------------------------------------------------------- modal
export async function openEnrich(state, onDone) {
  const cached = readCache();
  const existing = document.getElementById('enrichmodal');
  if (existing) existing.remove();

  const wrap = document.createElement('div');
  wrap.id = 'enrichmodal';
  wrap.className = 'modal';
  wrap.innerHTML = `
    <div class="modal-inner narrow" role="dialog" aria-modal="true"
         aria-label="${esc(t('enrich.title'))}">
      <div class="modal-head">
        <h2 style="margin:0">${esc(t('enrich.title'))}</h2>
        <button class="btn" type="button" data-close>${esc(t('cards.close'))}</button>
      </div>
      <p class="note" style="margin:0 0 16px">${esc(t('enrich.intro'))}</p>
      ${cached ? `<p class="note" style="margin:0 0 16px">
        ${esc(t('enrich.cached', {
    n: Object.keys(cached.artists).length, date: cached.savedAt.slice(0, 10),
  }))}
        <button class="btn" type="button" data-use-cache>
          ${esc(t('enrich.useCache'))}</button></p>` : ''}
      <ol class="steps">
        <li>${t('enrich.step1')}</li>
        <li>${t('enrich.step2')}<code class="pick">${esc(redirectUri())}</code></li>
        <li>${esc(t('enrich.step3'))}</li>
      </ol>
      <div class="row">
        <input id="clientid" type="text" placeholder="Client ID"
               autocomplete="off" spellcheck="false"
               value="${esc(localStorage.getItem(CLIENT_KEY) || '')}">
        <button class="btn primary" type="button" data-go>
          ${esc(t('enrich.start'))}</button>
      </div>
      <div class="progress" data-bar hidden><i></i></div>
      <p class="note" data-msg style="margin-top:12px"></p>
    </div>`;
  document.body.appendChild(wrap);

  const msg = wrap.querySelector('[data-msg]');
  const bar = wrap.querySelector('[data-bar]');
  const say = (text, pct) => {
    msg.textContent = text;
    if (pct == null) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.firstElementChild.style.width = `${Math.round(pct * 100)}%`;
  };

  wrap.addEventListener('click', async (event) => {
    const t = event.target;
    if (t.closest('[data-close]') || t === wrap) { wrap.remove(); return; }
    if (t.closest('[data-use-cache]')) {
      onDone(cached.artists);
      wrap.remove();
      return;
    }
    if (!t.closest('[data-go]')) return;

    const clientId = wrap.querySelector('#clientid').value.trim();
    if (!clientId) { say(t('enrich.needId')); return; }
    localStorage.setItem(CLIENT_KEY, clientId);
    const button = t.closest('[data-go]');
    button.disabled = true;
    try {
      say(t('enrich.waiting'), 0.03);
      const token = await authorize(clientId);
      const merged = { ...(cached ? cached.artists : {}) };
      const fetched = await fetchGenres(state.data, token, (p) => {
        const base = p.phase === 'tracks' ? 0 : 0.5;
        say(t(p.phase === 'tracks' ? 'enrich.resolving' : 'enrich.fetching',
          { done: p.done, total: p.total }), base + (0.5 * p.done) / p.total);
      });
      Object.assign(merged, fetched);
      writeCache(merged);
      say(t('enrich.done', { n: Object.keys(fetched).length }), 1);
      onDone(merged);
      setTimeout(() => wrap.remove(), 900);
    } catch (err) {
      say(err && err.message ? err.message : String(err));
      button.disabled = false;
    }
  });
}
