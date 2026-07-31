/**
 * Sayfa bağlantıları: arşivi seç, iş parçacığı dışında ayrıştır, çiz, filtrele.
 *
 * Bütün durum tek nesnede; her değişiklik refresh() üzerinden geçer, böylece
 * filtre satırı, sanatçı bağlantıları, dil ve ekran genişliği aynı yolu izler.
 */

import { applyFilters, compute, fullView } from './stats.js';
import { SECTION_IDS, renderNav, renderReport } from './render.js';
import { esc } from './charts.js';
import { LANGS, lang, num, setLang, strings, t } from './i18n.js';

const $ = (id) => document.getElementById(id);
const NARROW = window.matchMedia('(max-width: 640px)');

const state = {
  data: null,
  base: null,
  view: null,
  filters: { years: [], artist: null, nightOnly: false, skipsOnly: false },
  genreMap: null,
  narrow: NARROW.matches,
  stats: null,
};

// ------------------------------------------------------------------------ dil
/** data-i18n taşıyan her düğümün metnini geçerli dile göre yazar. */
function applyStaticText() {
  document.documentElement.lang = lang();
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
  const button = $('lang');
  button.textContent = strings().lang.other;
  button.title = strings().lang.switchTo;
  button.setAttribute('aria-label', strings().lang.switchTo);
  if (state.stats) {
    document.title = `unwrapped — ${num(state.stats.overview.hours)} `
      + `${t('units.hours')}`;
  }
}

function initLanguage() {
  applyStaticText();
  $('lang').addEventListener('click', () => {
    const next = LANGS[(LANGS.indexOf(lang()) + 1) % LANGS.length];
    setLang(next);
    applyStaticText();
    if (state.stats) {
      const y = window.scrollY;
      // Tarihler ve ay adları hesaplama sırasında biçimlendiği için baştan hesap.
      refresh();
      window.scrollTo(0, y);
    }
  });
}

// -------------------------------------------------------------------- yükleme
function setStatus(text, pct) {
  const status = $('status');
  const bar = $('progress');
  if (text == null) {
    status.hidden = true;
    bar.hidden = true;
    return;
  }
  status.hidden = false;
  status.textContent = text;
  bar.hidden = false;
  bar.firstElementChild.style.width = `${Math.round((pct || 0) * 100)}%`;
}

function showError(message) {
  const box = $('landing-error');
  box.hidden = false;
  box.innerHTML = `<div class="error"><b>${esc(t('landing.failed'))}</b><br>`
    + `${esc(message)}</div>`;
  setStatus(null);
}

function reportProgress(p) {
  if (p.phase !== 'parse') return;
  setStatus(p.file ? t('landing.reading', { file: p.file }) : t('landing.building'),
    p.total ? p.done / p.total : 0);
}

/**
 * Modül worker'ında ayrıştırır, olmazsa ana iş parçacığına düşer.
 * Yedek yol `file://` için gerekli: orada modül worker'ları engelli.
 */
function parseArchive(files) {
  return new Promise((resolve, reject) => {
    const fallback = () => import('./loader.js')
      .then((m) => m.load(files, reportProgress))
      .then(resolve, reject);
    let worker;
    try {
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    } catch {
      fallback();
      return;
    }
    worker.onmessage = (event) => {
      const msg = event.data;
      if (msg.type === 'progress') reportProgress(msg.progress);
      else if (msg.type === 'done') { worker.terminate(); resolve(msg.dataset); }
      else if (msg.type === 'error') { worker.terminate(); reject(new Error(msg.message)); }
    };
    worker.onerror = () => {
      worker.terminate();
      fallback();
    };
    worker.postMessage({ id: 1, files });
  });
}

async function start(files) {
  $('landing-error').hidden = true;
  setStatus(t('landing.opening'), 0.02);
  try {
    const data = await parseArchive(files);
    state.data = data;
    state.base = fullView(data);
    state.filters = { years: [], artist: null, nightOnly: false, skipsOnly: false };
    setStatus(t('landing.computing'), 0.96);
    // İlerleme çubuğunun boyanması için bir kare bekle.
    await new Promise((r) => setTimeout(r, 16));
    refresh();
    $('landing').hidden = true;
    $('app').hidden = false;
    $('cards').hidden = false;
    if (state.onDataReady) state.onDataReady();
    applyStaticText();
    observeSections();
  } catch (err) {
    showError(err && err.message ? err.message : String(err));
  }
}

async function loadSample() {
  $('landing-error').hidden = true;
  setStatus(t('landing.downloading'), 0.05);
  try {
    const [zip, genres] = await Promise.all([
      fetch('sample/sample-history.zip').then((r) => {
        if (!r.ok) throw new Error(t('errors.sampleMissing', { status: r.status }));
        return r.blob();
      }),
      fetch('sample/sample-genres.json')
        .then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    state.genreMap = genres && genres.artists ? genres.artists : null;
    await start([new File([zip], 'sample-history.zip', { type: 'application/zip' })]);
  } catch (err) {
    showError(err && err.message ? err.message : String(err));
  }
}

// -------------------------------------------------------------------- filtre
function filterBar() {
  const allYears = [...new Set(Array.from(state.base, (i) => state.data.year[i]))]
    .sort((a, b) => a - b);
  const f = state.filters;
  const chip = (label, pressed, attrs) =>
    `<button class="chip" type="button" aria-pressed="${pressed}" ${attrs}>`
    + `${esc(label)}</button>`;

  const yearChips = allYears
    .map((y) => chip(y, f.years.includes(y), `data-year="${y}"`)).join('');
  const artistName = f.artist !== null ? state.data.artists[f.artist] : null;
  const artistPart = artistName
    ? `<div class="group"><span class="glabel">${esc(t('ui.artist'))}</span>`
      + chip(`${artistName} ✕`, true, 'data-clear-artist') + '</div>'
    : '';
  const shown = state.view.length;
  const total = state.data.n;
  const resetPart = shown !== total
    ? ` · <button class="chip" type="button" data-reset>${esc(t('ui.reset'))}</button>`
    : '';

  return `<div class="filters">
    <div class="group"><span class="glabel">${esc(t('ui.year'))}</span>
      ${chip(t('ui.all'), f.years.length === 0, 'data-year="all"')}${yearChips}</div>
    <div class="group"><span class="glabel">${esc(t('ui.slice'))}</span>
      ${chip(t('ui.night'), f.nightOnly, 'data-toggle="nightOnly"')}
      ${chip(t('ui.skipsOnly'), f.skipsOnly, 'data-toggle="skipsOnly"')}</div>
    ${artistPart}
    <div class="count">${t('ui.records', {
    shown: `<b>${num(shown)}</b>`, total: num(total),
  })}${resetPart}</div>
  </div>`;
}

function refresh() {
  const { data, base, filters } = state;
  filters.skipReasonId = data.reasons.indexOf('fwdbtn');
  const view = applyFilters(data, base, filters);
  state.view = view;
  if (!view.length) {
    $('report').innerHTML = renderNav() + filterBar()
      + `<section><p class="error" style="margin:24px 0">${esc(t('ui.emptyFilter'))}`
      + '</p></section>';
    return;
  }
  state.stats = compute(data, view, { genreMap: state.genreMap });
  $('report').innerHTML = renderNav() + filterBar()
    + renderReport(state.stats, {
      narrow: state.narrow, filtered: view.length !== data.n,
    });
  observeSections();
}

// -------------------------------------------------------------------- olaylar
function onReportClick(event) {
  const chipEl = event.target.closest ? event.target.closest('.chip') : null;
  if (chipEl) {
    const f = state.filters;
    const { dataset } = chipEl;
    if (dataset.year === 'all') f.years = [];
    else if (dataset.year) {
      const y = Number(dataset.year);
      f.years = f.years.includes(y) ? f.years.filter((x) => x !== y) : [...f.years, y];
    } else if (dataset.toggle) f[dataset.toggle] = !f[dataset.toggle];
    else if ('clearArtist' in dataset) f.artist = null;
    else if ('reset' in dataset) {
      state.filters = { years: [], artist: null, nightOnly: false, skipsOnly: false };
    }
    const y = window.scrollY;
    refresh();
    window.scrollTo(0, y);
    return;
  }
  const row = event.target.closest ? event.target.closest('li[data-artist]') : null;
  if (row) {
    state.filters.artist = Number(row.dataset.artist);
    refresh();
    const first = document.getElementById(SECTION_IDS[0]);
    if (first) first.scrollIntoView({ block: 'start' });
  }
}

function initTooltip() {
  const tip = $('tip');
  const show = (el, x, y) => {
    const text = el.getAttribute('data-tip');
    if (!text) return;
    tip.textContent = text;
    tip.classList.add('on');
    const box = tip.getBoundingClientRect();
    const left = Math.min(Math.max(8, x + 14), window.innerWidth - box.width - 8);
    let top = y - box.height - 14;
    if (top < 8) top = y + 18;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };
  const hide = () => tip.classList.remove('on');
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) show(el, e.clientX, e.clientY); else hide();
  }, { passive: true });
  document.addEventListener('pointerdown', hide);
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) { hide(); return; }
    const b = el.getBoundingClientRect();
    show(el, b.left + b.width / 2, b.top);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
}

function initTheme() {
  $('theme').addEventListener('click', () => {
    const root = document.documentElement;
    const current = root.getAttribute('data-theme');
    const dark = current
      ? current === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.setAttribute('data-theme', dark ? 'light' : 'dark');
  });
}

/** Kaydırırken gezinme çubuğunda o an okunan bölümü işaretler. */
let sectionObserver = null;
function observeSections() {
  if (sectionObserver) sectionObserver.disconnect();
  const links = new Map();
  for (const a of document.querySelectorAll('nav.sections a')) {
    links.set(a.getAttribute('href').slice(1), a);
  }
  if (!links.size || !('IntersectionObserver' in window)) return;
  sectionObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const a of links.values()) a.removeAttribute('aria-current');
      const active = links.get(entry.target.id);
      if (active) active.setAttribute('aria-current', 'true');
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  for (const id of links.keys()) {
    const el = document.getElementById(id);
    if (el) sectionObserver.observe(el);
  }
}

function initDropZone() {
  const drop = $('drop');
  const input = $('file');
  $('pick').addEventListener('click', () => input.click());
  $('demo').addEventListener('click', loadSample);
  input.addEventListener('change', () => {
    if (input.files.length) start([...input.files]);
  });
  for (const type of ['dragenter', 'dragover']) {
    drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add('over'); });
  }
  for (const type of ['dragleave', 'drop']) {
    drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.remove('over'); });
  }
  drop.addEventListener('drop', (e) => {
    const files = [...(e.dataTransfer.files || [])];
    if (files.length) start(files);
  });
}

/** Grafikler kap genişliğine göre çizildiği için kırılma noktası yeniden çizer. */
function initResponsive() {
  const onChange = () => {
    const wasNarrow = state.narrow;
    state.narrow = NARROW.matches;
    if (wasNarrow === state.narrow || !state.stats) return;
    const y = window.scrollY;
    refresh();
    window.scrollTo(0, y);
  };
  if (NARROW.addEventListener) NARROW.addEventListener('change', onChange);
  else NARROW.addListener(onChange);
}

function initCards() {
  $('cards').addEventListener('click', async () => {
    if (!state.stats) return;
    const mod = await import('./cards.js');
    mod.openCards(state.stats);
  });
}

/** Tür zenginleştirme kendi düğmesinde ve yalnızca tür yokken görünür. */
function initEnrich() {
  const button = document.createElement('button');
  button.className = 'btn';
  button.type = 'button';
  button.id = 'enrich';
  button.dataset.i18n = 'ui.genres';
  button.textContent = t('ui.genres');
  button.hidden = true;
  $('floating').prepend(button);
  button.addEventListener('click', async () => {
    const mod = await import('./enrich.js');
    await mod.openEnrich(state, (map) => {
      state.genreMap = map;
      button.hidden = true;
      refresh();
    });
  });
  state.onDataReady = () => { button.hidden = !!state.genreMap; };
}

initLanguage();
initDropZone();
initTooltip();
initTheme();
initResponsive();
initCards();
initEnrich();
$('report').addEventListener('click', onReportClick);

// #demo bağlantısı örnek arşivi doğrudan açar; README için kullanışlı.
if (window.location.hash === '#demo') loadSample();

export { state, refresh };
