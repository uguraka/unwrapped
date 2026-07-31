/**
 * Paylaşılabilir kartlar ve PNG çıktısı.
 *
 * Kartlar kendi renklerini içinde taşır: bir SVG `Image` üzerinden canvas'a
 * çizildiğinde sayfanın CSS değişkenleri geçmez. Bu aynı zamanda kartın nerede
 * paylaşılırsa paylaşılsın aynı görünmesini sağlar.
 *
 * PNG tarayıcıda üretilir ve doğrudan indirilir; yükleme adımı yoktur.
 */

import { locale, num, pct, t } from './i18n.js';

const W = 1080;
const H = 1350;

const INK = '#ffffff';
const DIM = '#a8a7a0';
const BG = '#141413';
const PANEL = '#1e1e1c';
const ACCENT = '#3987e5';
const ACCENT2 = '#d95926';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Karakter bütçesine göre kısaltır; kırpılmış metin çizmekten iyidir. */
function fit(text, max) {
  const s = String(text == null ? '' : text);
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

function shell(inner, { kicker, title }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" `
    + `viewBox="0 0 ${W} ${H}" font-family="${FONT}">`
    + `<rect width="${W}" height="${H}" fill="${BG}"/>`
    + `<rect x="0" y="0" width="${W}" height="6" fill="${ACCENT}"/>`
    + `<text x="80" y="146" fill="${ACCENT}" font-size="30" font-weight="600" `
    + `letter-spacing="4">${esc(String(kicker).toLocaleUpperCase(locale()))}</text>`
    + `<text x="80" y="226" fill="${INK}" font-size="62" font-weight="640">`
    + `${esc(title)}</text>`
    + inner
    + `<text x="80" y="${H - 72}" fill="${DIM}" font-size="26">unwrapped</text>`
    + `<text x="${W - 80}" y="${H - 72}" fill="${DIM}" font-size="26" `
    + `text-anchor="end">${esc(t('cards.art.footer'))}</text>`
    + '</svg>';
}

/** Arkasında oranlı bar olan sıralı liste; CSS kullanmadan. */
function rankedRows(items, { value, label, sub, unit, dec = 1, y0 = 330 }) {
  const top = Math.max(...items.map(value)) || 1;
  const rowH = 128;
  let y = y0;
  const parts = [];
  items.forEach((it, i) => {
    const v = value(it);
    const width = Math.max(28, (W - 160) * (v / top));
    parts.push(`<rect x="80" y="${y}" width="${W - 160}" height="94" rx="14" `
      + `fill="${PANEL}"/>`);
    parts.push(`<rect x="80" y="${y}" width="${width.toFixed(0)}" height="94" rx="14" `
      + `fill="${ACCENT}" opacity="${i === 0 ? 0.85 : 0.3}"/>`);
    parts.push(`<text x="108" y="${y + 42}" fill="${INK}" font-size="38" `
      + `font-weight="600">${esc(fit(label(it), 24))}</text>`);
    if (sub) {
      parts.push(`<text x="108" y="${y + 76}" fill="${DIM}" font-size="26">`
        + `${esc(fit(sub(it), 32))}</text>`);
    }
    parts.push(`<text x="${W - 104}" y="${y + 58}" fill="${INK}" font-size="40" `
      + `font-weight="640" text-anchor="end">${esc(num(v, dec))}</text>`);
    y += rowH;
  });
  if (unit) {
    parts.push(`<text x="80" y="${y + 36}" fill="${DIM}" font-size="26">`
      + `${esc(unit)}</text>`);
  }
  return parts.join('');
}

function bigNumber(value, caption, note, y = 600) {
  return `<text x="80" y="${y}" fill="${INK}" font-size="210" font-weight="660" `
    + `letter-spacing="-8">${esc(value)}</text>`
    + `<text x="80" y="${y + 78}" fill="${ACCENT}" font-size="44" font-weight="600">`
    + `${esc(caption)}</text>`
    + `<text x="80" y="${y + 156}" fill="${DIM}" font-size="32">${esc(note)}</text>`;
}

/** Saat başına dinleme sütunları, satır içi çizilmiş. */
function hourBars(hours, peak, base = 900, height = 300) {
  const max = Math.max(...hours) || 1;
  const x0 = 80;
  const band = (W - 160) / 24;
  const bw = Math.min(28, band - 6);
  const parts = [];
  hours.forEach((v, h) => {
    const bh = Math.max(4, height * (v / max));
    const cx = x0 + band * h + band / 2;
    parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${(base - bh).toFixed(1)}" `
      + `width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="6" `
      + `fill="${h === peak ? ACCENT2 : ACCENT}"/>`);
    if (h % 6 === 0) {
      parts.push(`<text x="${cx.toFixed(1)}" y="${base + 44}" fill="${DIM}" `
        + `font-size="26" text-anchor="middle">${String(h).padStart(2, '0')}</text>`);
    }
  });
  return parts.join('');
}

/** Yıl başına tek sütun; keşif kartında kullanılıyor. */
function yearBars(rows, base = 1000, height = 260) {
  const max = Math.max(...rows.map((r) => r.value)) || 1;
  const x0 = 80;
  const band = (W - 160) / rows.length;
  const bw = Math.min(64, band - 14);
  const parts = [];
  rows.forEach((r, i) => {
    const bh = Math.max(4, height * (r.value / max));
    const cx = x0 + band * i + band / 2;
    parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${(base - bh).toFixed(1)}" `
      + `width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="8" `
      + `fill="${i === rows.length - 1 ? ACCENT2 : ACCENT}"/>`);
    parts.push(`<text x="${cx.toFixed(1)}" y="${base + 44}" fill="${DIM}" `
      + `font-size="24" text-anchor="middle">${esc(r.label)}</text>`);
  });
  return parts.join('');
}

// ------------------------------------------------------------------ kart seti
export function buildCards(s) {
  const o = s.overview;
  const a = (key, vars) => t(`cards.art.${key}`, vars);
  const cards = [];

  cards.push({
    id: 'toplam',
    svg: shell(
      bigNumber(num(o.hours), a('totalUnit'),
        `${o.first} – ${o.last}`)
      + `<text x="80" y="900" fill="${INK}" font-size="40">`
      + `${esc(a('totalMeta', {
        plays: num(o.plays), artists: num(o.artists), tracks: num(o.tracks),
      }))}</text>`
      + `<text x="80" y="966" fill="${DIM}" font-size="32">`
      + `${esc(a('totalMeta2', {
        minutes: num(o.dailyMinutes), days: num(o.spanDays), pct: num(o.activeShare),
      }))}</text>`,
      { kicker: a('totalKicker'), title: a('totalTitle') },
    ),
  });

  if (s.tops.artists.length) {
    cards.push({
      id: 'sanatcilar',
      svg: shell(rankedRows(s.tops.artists.slice(0, 6), {
        value: (x) => x.hours,
        label: (x) => x.name,
        sub: (x) => a('plays', { n: num(x.plays) }),
        unit: t('units.hours'),
      }), { kicker: a('artistsKicker'), title: a('artistsTitle') }),
    });
  }

  if (s.tops.tracks.length) {
    cards.push({
      id: 'parcalar',
      svg: shell(rankedRows(s.tops.tracks.slice(0, 6), {
        value: (x) => x.hours,
        label: (x) => x.name,
        sub: (x) => x.artist,
        unit: t('units.hours'),
      }), { kicker: a('tracksKicker'), title: a('tracksTitle') }),
    });
  }

  const rh = s.rhythms;
  cards.push({
    id: 'saat',
    svg: shell(
      `<text x="80" y="440" fill="${INK}" font-size="160" font-weight="660">`
      + `${String(rh.peak).padStart(2, '0')}:00</text>`
      + `<text x="80" y="510" fill="${ACCENT}" font-size="40" font-weight="600">`
      + `${esc(a('clockPeak'))}</text>`
      + `<text x="80" y="580" fill="${DIM}" font-size="32">`
      + `${esc(a('clockNight', {
        hours: num(s.dayparts.nightHours), pct: num(s.dayparts.nightShare, 1),
      }))}</text>`
      + hourBars(rh.hour, rh.peak),
      { kicker: a('clockKicker'), title: a('clockTitle') },
    ),
  });

  const sk = s.skipping;
  const worst = sk.abandoned[0];
  cards.push({
    id: 'birakma',
    svg: shell(
      bigNumber(pct(sk.overallRate, 1), a('skipUnit'),
        a('skipMeta', { n: num(sk.totalSkips), total: num(o.plays) }))
      + (worst
        ? `<text x="80" y="900" fill="${DIM}" font-size="30">`
          + `${esc(a('skipWorst'))}</text>`
          + `<text x="80" y="962" fill="${INK}" font-size="42" font-weight="600">`
          + `${esc(fit(worst.name, 28))}</text>`
          + `<text x="80" y="1014" fill="${DIM}" font-size="30">`
          + `${esc(fit(worst.artist, 26))} · ${esc(a('skipWorstMeta', {
            plays: num(worst.plays), pct: num(worst.rate),
          }))}</text>`
        : ''),
      { kicker: a('skipKicker'), title: a('skipTitle') },
    ),
  });

  if (s.dayparts.nightArtists.length) {
    cards.push({
      id: 'gece',
      svg: shell(
        bigNumber(num(s.dayparts.nightHours), a('nightUnit'),
          a('nightMeta', { pct: num(s.dayparts.nightShare, 1) }), 560)
        + `<text x="80" y="820" fill="${DIM}" font-size="30">`
        + `${esc(a('nightTop'))}</text>`
        + rankedRows(s.dayparts.nightArtists.slice(0, 3), {
          value: (x) => x.hours,
          label: (x) => x.name,
          unit: t('units.hours'),
          y0: 856,
        }),
        { kicker: a('nightKicker'), title: a('nightTitle') },
      ),
    });
  }

  const rows = s.yearly.rows;
  if (rows.length > 1) {
    const peakYear = rows.reduce((x, y) => (y.newArtists > x.newArtists ? y : x), rows[0]);
    const share = s.discovery.rows.find((r) => r.year === peakYear.year);
    cards.push({
      id: 'kesif',
      svg: shell(
        bigNumber(num(peakYear.newArtists), a('discoveryUnit'),
          a('discoveryMeta', {
            year: peakYear.year, pct: pct(share ? share.newShare : 0, 1),
          }), 520)
        + yearBars(rows.map((r) => ({ label: String(r.year), value: r.newArtists }))),
        { kicker: a('discoveryKicker'), title: a('discoveryTitle') },
      ),
    });
  }

  const st = s.streaks;
  const rec = s.records;
  cards.push({
    id: 'rekor',
    svg: shell(
      bigNumber(num(st.longest), a('recordUnit'),
        `${st.longestFrom} → ${st.longestTo}`)
      + `<text x="80" y="890" fill="${DIM}" font-size="30">`
      + `${esc(a('recordBestDay'))}</text>`
      + `<text x="80" y="952" fill="${INK}" font-size="44" font-weight="600">`
      + `${esc(rec.bestDay.date)} · ${esc(num(rec.bestDay.hours, 1))} `
      + `${esc(t('units.hours'))}</text>`
      + `<text x="80" y="1006" fill="${DIM}" font-size="30">`
      + `${esc(a('recordBestDayMeta', {
        plays: num(rec.bestDay.plays), artists: fit(rec.bestDay.artists, 40),
      }))}</text>`,
      { kicker: a('recordKicker'), title: a('recordTitle') },
    ),
  });

  return cards.map((c) => ({ ...c, name: t(`cards.names.${c.id}`) }));
}

// -------------------------------------------------------------------- çıktı
/** SVG'yi sayfa içinde kart çözünürlüğünde rasterleştirir. */
function toPng(svgText, scale = 1) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(
        (out) => (out ? resolve(out) : reject(new Error(t('errors.pngFailed')))),
        'image/png',
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t('errors.cardFailed')));
    };
    img.src = url;
  });
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --------------------------------------------------------------------- modal
export function openCards(stats) {
  const existing = document.getElementById('cardmodal');
  if (existing) existing.remove();

  const cards = buildCards(stats);
  if (!cards.length) return;
  let index = 0;

  const wrap = document.createElement('div');
  wrap.id = 'cardmodal';
  wrap.className = 'modal';
  wrap.innerHTML = `
    <div class="viewer" role="dialog" aria-modal="true"
         aria-label="${esc(t('cards.title'))}">
      <div class="viewer-head">
        <div>
          <h2>${esc(t('cards.title'))}</h2>
          <p class="note">${esc(t('cards.sub'))}</p>
        </div>
        <button class="btn" type="button" data-close>${esc(t('cards.close'))}</button>
      </div>

      <div class="viewer-stage">
        <button class="navarrow" type="button" data-step="-1"
                aria-label="${esc(t('cards.prev'))}">‹</button>
        <div class="viewer-art" data-art></div>
        <button class="navarrow" type="button" data-step="1"
                aria-label="${esc(t('cards.next'))}">›</button>
      </div>

      <div class="viewer-foot">
        <div class="viewer-meta">
          <b data-name></b>
          <span class="counter" data-counter></span>
        </div>
        <div class="viewer-actions">
          <button class="btn primary" type="button" data-one>
            ${esc(t('cards.download'))}</button>
          <button class="btn" type="button" data-all>
            ${esc(t('cards.downloadAll'))}</button>
        </div>
      </div>

      <div class="thumbs" data-thumbs role="tablist">
        ${cards.map((c, i) => `<button class="thumb" type="button" role="tab"
            data-go="${i}" aria-selected="${i === 0}"
            title="${esc(c.name)}">${c.svg}</button>`).join('')}
      </div>
      <p class="note viewer-hint">${esc(t('cards.hint'))}</p>
    </div>`;
  document.body.appendChild(wrap);

  const art = wrap.querySelector('[data-art]');
  const nameEl = wrap.querySelector('[data-name]');
  const counter = wrap.querySelector('[data-counter]');
  const thumbs = [...wrap.querySelectorAll('.thumb')];
  const stamp = new Date().toISOString().slice(0, 10);

  function show(next) {
    index = (next + cards.length) % cards.length;
    art.innerHTML = cards[index].svg;
    nameEl.textContent = cards[index].name;
    counter.textContent = t('cards.counter', { i: index + 1, n: cards.length });
    thumbs.forEach((th, i) => {
      th.setAttribute('aria-selected', String(i === index));
      if (i === index) th.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }
  show(0);

  function close() {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowRight') show(index + 1);
    else if (event.key === 'ArrowLeft') show(index - 1);
  }
  document.addEventListener('keydown', onKey);

  async function save(card, button) {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = t('cards.working');
    try {
      download(await toPng(card.svg), `unwrapped-${card.id}-${stamp}.png`);
      button.textContent = t('cards.saved');
      setTimeout(() => { button.textContent = label; }, 1200);
    } catch {
      button.textContent = label;
    } finally {
      button.disabled = false;
    }
  }

  wrap.addEventListener('click', async (event) => {
    const target = event.target;
    if (target === wrap || target.closest('[data-close]')) { close(); return; }
    const step = target.closest('[data-step]');
    if (step) { show(index + Number(step.dataset.step)); return; }
    const go = target.closest('[data-go]');
    if (go) { show(Number(go.dataset.go)); return; }
    const one = target.closest('[data-one]');
    if (one) { await save(cards[index], one); return; }
    const all = target.closest('[data-all]');
    if (all) {
      const label = all.textContent;
      all.disabled = true;
      all.textContent = t('cards.working');
      for (const card of cards) {
        download(await toPng(card.svg), `unwrapped-${card.id}-${stamp}.png`);
        // Tarayıcılar art arda gelen indirmeleri kısıyor; aralık bırakmak gerekiyor.
        await new Promise((r) => setTimeout(r, 350));
      }
      all.textContent = label;
      all.disabled = false;
    }
  });

  // Dokunmatikte yatay sürükleme kartlar arasında gezinir.
  let startX = null;
  const stage = wrap.querySelector('.viewer-stage');
  stage.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 45) show(index + (dx < 0 ? 1 : -1));
    startX = null;
  }, { passive: true });
}
