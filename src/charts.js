/**
 * Inline-SVG chart builders. No chart library, no network, theme-aware.
 *
 * Every colour is a CSS custom property, so light and dark swap in one place and
 * the markup is written against roles rather than hex.
 *
 * House rules (from the project's data-viz method):
 *   - one series -> one colour; never a value ramp across nominal categories
 *   - bars capped at 24px, 4px rounded data-end, square at the baseline
 *   - a 2px surface gap separates touching marks; no strokes drawn to separate
 *   - gridlines are solid hairlines, never dashed
 *   - labels are selective (extremes, endpoints), never one per mark
 *   - a legend whenever there are two or more series
 */

import { num } from './i18n.js';

export const SERIES = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'];
export const SEQ_STEPS = 9;
const BAR_MAX = 24;
const GAP = 2;

// An SVG's viewBox units become CSS pixels on screen, so a chart drawn in a
// 1040-unit space and shown in a 300px card renders its 11px labels at 3px.
// Callers pass the width of the container the chart actually lands in.
export const W_FULL = 1040;
export const W_HALF = 490;
export const W_NARROW = 340;

// ------------------------------------------------------------------ text
export function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Locale-aware number formatting, re-exported so chart code needs one import. */
export const tr = num;

function svg(w, h, body, label, cls = '') {
  return `<svg class="chart ${cls}" viewBox="0 0 ${w} ${h}" `
    + `preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(label)}">`
    + `${body}</svg>`;
}

// ------------------------------------------------------------------ scales
/**
 * Round gridline values whose last tick is at or above the data maximum.
 * The last tick is the scale ceiling, so it must cover the largest value —
 * otherwise marks overflow the plot and their labels land in the card title.
 */
export function ticks(top, n = 4) {
  if (!(top > 0)) return [0, 1];
  const raw = top / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = mag * 10;
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * mag >= raw) { step = m * mag; break; }
  }
  const count = Math.ceil(top / step - 1e-9);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

function gridLines(x0, x1, y0, y1, tickValues, top, unit, dec = 0) {
  const parts = [];
  for (const t of tickValues) {
    const y = y1 - (y1 - y0) * (top ? t / top : 0);
    parts.push(
      `<line x1="${x0}" x2="${x1}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="grid"/>`
      + `<text x="${x0 - 8}" y="${(y + 4).toFixed(1)}" class="tick tick-y">${tr(t, dec)}</text>`,
    );
  }
  if (unit) {
    parts.push(`<text x="${x0 - 8}" y="${y0 - 12}" class="tick tick-y unit">${esc(unit)}</text>`);
  }
  return parts.join('');
}

// ------------------------------------------------------------------ columns
export function columns(labels, values, opts = {}) {
  const {
    unit = '', labelEvery = 1, dec = 0, highlight = null, aria = '',
    height = 300, w = W_FULL, tipFor = null,
  } = opts;
  const x0 = 54;
  const x1 = w - 14;
  const y0 = 26;
  const y1 = height - 34;
  const maxv = values.length ? Math.max(...values) : 1;
  const tv = ticks(maxv);
  const top = tv[tv.length - 1];
  const band = (x1 - x0) / Math.max(values.length, 1);
  const bw = Math.min(BAR_MAX, band - GAP * 2);
  const r = Math.min(4, bw / 2);
  const body = [gridLines(x0, x1, y0, y1, tv, top, unit)];

  const peak = values.indexOf(maxv);
  const marked = new Set([peak, values.length - 1]);
  values.forEach((v, i) => {
    const cx = x0 + band * i + band / 2;
    const bh = (y1 - y0) * (top ? v / top : 0);
    const y = y1 - bh;
    const colour = highlight !== null && i === highlight ? 'var(--s2)' : 'var(--s1)';
    const tip = tipFor ? tipFor(i) : `${labels[i]} · ${tr(v, dec)} ${unit}`;
    body.push(
      `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" `
      + `height="${Math.max(bh, 1).toFixed(1)}" rx="${r}" fill="${colour}" class="mark" `
      + `data-tip="${esc(tip)}" tabindex="0"/>`,
    );
    // Square off the baseline end so the bar grows out of the axis.
    if (bh > 6) {
      body.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${(y1 - r).toFixed(1)}" `
        + `width="${bw.toFixed(1)}" height="${r}" fill="${colour}" pointer-events="none"/>`);
    }
    if (marked.has(i) && v > 0) {
      body.push(`<text x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}" class="dlabel">`
        + `${tr(v, dec)}</text>`);
    }
    if (i % labelEvery === 0 && labels[i] !== '') {
      body.push(`<text x="${cx.toFixed(1)}" y="${(y1 + 18).toFixed(1)}" class="tick tick-x">`
        + `${esc(labels[i])}</text>`);
    }
  });
  body.push(`<line x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}" class="axis"/>`);
  return svg(w, height, body.join(''), aria);
}

// ------------------------------------------------------------------- lines
export function lines(labels, series, opts = {}) {
  const { unit = '', dec = 0, aria = '', height = 300, w = W_FULL } = opts;
  const x0 = 54;
  const x1 = w - 78;
  const y0 = 26;
  const y1 = height - 34;
  const flat = series.flatMap((s) => s.values.filter((v) => v != null));
  const maxv = flat.length ? Math.max(...flat) : 1;
  const tv = ticks(maxv);
  const top = tv[tv.length - 1];
  const step = (x1 - x0) / Math.max(labels.length - 1, 1);
  const body = [gridLines(x0, x1, y0, y1, tv, top, unit, top < 10 ? dec : 0)];

  series.forEach((s, si) => {
    const colour = `var(${SERIES[si % SERIES.length]})`;
    const pts = [];
    s.values.forEach((v, i) => {
      if (v == null) return;
      pts.push([x0 + step * i, y1 - (y1 - y0) * (top ? v / top : 0), i, v]);
    });
    if (!pts.length) return;
    const path = `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L')}`;
    body.push(`<path d="${path}" fill="none" stroke="${colour}" class="line"/>`);
    for (const [px, py, i, v] of pts) {
      const tip = `${s.name} · ${labels[i]} · ${tr(v, dec)} ${unit}`;
      body.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="${colour}" `
        + `class="dot" data-tip="${esc(tip)}" tabindex="0"/>`);
    }
    const last = pts[pts.length - 1];
    body.push(`<text x="${(last[0] + 10).toFixed(1)}" y="${(last[1] + 4).toFixed(1)}" `
      + `class="dlabel end">${tr(last[3], dec)}</text>`);
  });

  labels.forEach((lab, i) => {
    body.push(`<text x="${(x0 + step * i).toFixed(1)}" y="${(y1 + 18).toFixed(1)}" `
      + `class="tick tick-x">${esc(lab)}</text>`);
  });
  body.push(`<line x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}" class="axis"/>`);
  return svg(w, height, body.join(''), aria);
}

// -------------------------------------------------------------------- area
export function area(labels, values, opts = {}) {
  const {
    unit = '', dec = 1, aria = '', height = 280, w = W_FULL, yearMarks = null,
  } = opts;
  const x0 = 54;
  const x1 = w - 14;
  const y0 = 26;
  const y1 = height - 34;
  const maxv = values.length ? Math.max(...values) : 1;
  const tv = ticks(maxv);
  const top = tv[tv.length - 1];
  const step = (x1 - x0) / Math.max(values.length - 1, 1);
  const body = [gridLines(x0, x1, y0, y1, tv, top, unit)];

  const pts = values.map((v, i) => [
    x0 + step * i, y1 - (y1 - y0) * (top ? v / top : 0),
  ]);
  const path = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}`;
  body.push(`<path d="${path} L${pts[pts.length - 1][0].toFixed(1)} ${y1} `
    + `L${pts[0][0].toFixed(1)} ${y1} Z" fill="var(--s1)" opacity="0.10"/>`);
  body.push(`<path d="${path}" fill="none" stroke="var(--s1)" class="line"/>`);

  const peak = values.indexOf(maxv);
  body.push(`<circle cx="${pts[peak][0].toFixed(1)}" cy="${pts[peak][1].toFixed(1)}" `
    + `r="4.5" fill="var(--s1)" class="dot"/>`
    + `<text x="${pts[peak][0].toFixed(1)}" y="${(pts[peak][1] - 10).toFixed(1)}" `
    + `class="dlabel">${esc(labels[peak])} · ${tr(maxv, dec)}</text>`);

  // Invisible hit bands, so every point is reachable by pointer and keyboard.
  pts.forEach(([px], i) => {
    body.push(`<rect x="${(px - step / 2).toFixed(1)}" y="${y0}" `
      + `width="${Math.max(step, 3).toFixed(1)}" height="${y1 - y0}" fill="transparent" `
      + `class="hit" data-tip="${esc(`${labels[i]} · ${tr(values[i], dec)} ${unit}`)}" `
      + `tabindex="0"/>`);
  });
  if (yearMarks) {
    for (const [i, label] of Object.entries(yearMarks)) {
      body.push(`<text x="${(x0 + step * Number(i)).toFixed(1)}" y="${(y1 + 18).toFixed(1)}" `
        + `class="tick tick-x">${esc(label)}</text>`);
    }
  }
  body.push(`<line x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}" class="axis"/>`);
  return svg(w, height, body.join(''), aria);
}

// --------------------------------------------------------- stacked columns
export function stacked(labels, names, matrix, opts = {}) {
  const {
    unit = '%', dec = 0, aria = '', height = 300, w = W_FULL, otherLast = false,
  } = opts;
  const x0 = 54;
  const x1 = w - 14;
  const y0 = 26;
  const y1 = height - 34;
  const totals = matrix.map((row) => row.reduce((a, b) => a + b, 0));
  const maxv = totals.length ? Math.max(...totals) : 1;
  const tv = ticks(maxv);
  const top = tv[tv.length - 1];
  const band = (x1 - x0) / Math.max(labels.length, 1);
  const bw = Math.min(BAR_MAX + 8, band - GAP * 3);
  const body = [gridLines(x0, x1, y0, y1, tv, top, unit)];

  matrix.forEach((row, i) => {
    const cx = x0 + band * i + band / 2;
    let cursor = y1;
    row.forEach((v, si) => {
      if (v <= 0) return;
      const seg = (y1 - y0) * (top ? v / top : 0);
      // A folded tail wears the neutral grey, never the next categorical slot,
      // so "Other" can't impersonate an entity — and matches the legend.
      const isOther = (otherLast && si === names.length - 1) || si >= SERIES.length;
      const colour = isOther ? 'var(--other)' : `var(${SERIES[si]})`;
      const y = cursor - seg;
      const share = totals[i] ? (100 * v) / totals[i] : 0;
      const tip = `${labels[i]} · ${names[si]} · ${tr(v, dec)} ${unit} `
        + `(${share.toFixed(0)}%)`;
      body.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" `
        + `width="${bw.toFixed(1)}" height="${Math.max(seg - GAP, 1).toFixed(1)}" `
        + `fill="${colour}" class="mark" data-tip="${esc(tip)}" tabindex="0"/>`);
      cursor = y;
    });
    body.push(`<text x="${cx.toFixed(1)}" y="${(y1 + 18).toFixed(1)}" class="tick tick-x">`
      + `${esc(labels[i])}</text>`);
  });
  body.push(`<line x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}" class="axis"/>`);
  return svg(w, height, body.join(''), aria);
}

export function legend(names, { extraOther = false, otherLabel = '' } = {}) {
  const items = names.map((n, i) => {
    const colour = i < SERIES.length ? `var(${SERIES[i]})` : 'var(--other)';
    return `<span class="lg"><i style="background:${colour}"></i>${esc(n)}</span>`;
  });
  if (extraOther) {
    items.push('<span class="lg"><i style="background:var(--other)"></i>'
      + `${esc(otherLabel)}</span>`);
  }
  return `<div class="legend">${items.join('')}</div>`;
}

// ----------------------------------------------------------------- heatmap
/**
 * Sequential single-hue grid, scaled across the observed range.
 * Anchoring at zero would be wrong here: every cell holds accumulated hours, so
 * nothing sits near zero and the grid collapses into two mid steps. The legend
 * states both ends, so the scale is never implied to start at zero.
 */
export function heatmap(rows, cols, matrix, opts = {}) {
  const { unit = '', aria = '', cell = 26, rowW = 46, dec = 1 } = opts;
  const flat = matrix.flat();
  const maxv = flat.length ? Math.max(...flat) : 1;
  const vmin = flat.length ? Math.min(...flat) : 0;
  const span = maxv - vmin || 1;
  const w = rowW + cols.length * cell + 10;
  const h = 22 + rows.length * cell + 6;
  const body = [];
  cols.forEach((c, ci) => {
    body.push(`<text x="${(rowW + ci * cell + cell / 2).toFixed(1)}" y="14" `
      + `class="tick tick-x">${esc(c)}</text>`);
  });
  rows.forEach((r, ri) => {
    const y = 22 + ri * cell;
    body.push(`<text x="${rowW - 10}" y="${(y + cell / 2 + 4).toFixed(1)}" `
      + `class="tick tick-y">${esc(r)}</text>`);
    matrix[ri].forEach((v, ci) => {
      const step = Math.max(0, Math.min(
        Math.floor((SEQ_STEPS * (v - vmin)) / span), SEQ_STEPS - 1,
      ));
      const tip = `${r} ${cols[ci]} · ${tr(v, dec)} ${unit}`;
      body.push(`<rect x="${rowW + ci * cell + 1}" y="${y + 1}" width="${cell - GAP}" `
        + `height="${cell - GAP}" rx="3" fill="var(--seq${step})" class="mark" `
        + `data-tip="${esc(tip)}" tabindex="0"/>`);
    });
  });
  return svg(w, h, body.join(''), aria);
}

/** Both ends of the ramp are stated, so no reader assumes it starts at zero. */
export function seqLegend(lo, hi, unit = '', dec = 0, note = '') {
  const swatches = Array.from({ length: SEQ_STEPS },
    (_, i) => `<i style="background:var(--seq${i})"></i>`).join('');
  const tail = note ? `<span class="seqnote">${esc(note)}</span>` : '';
  return `<div class="seqlg"><span>${tr(lo, dec)}</span>`
    + `<div class="ramp">${swatches}</div>`
    + `<span>${tr(hi, dec)} ${esc(unit)}</span>${tail}</div>`;
}

// -------------------------------------------------------- calendar heatmap
/**
 * Thresholds that put roughly equal numbers of days in each colour step.
 * A linear ramp is useless for daily listening: a handful of long days set the
 * maximum, so a typical day lands in step 0 and the calendar renders flat.
 */
export function quantileSteps(values, n = SEQ_STEPS) {
  const ordered = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (!ordered.length) return [];
  return Array.from({ length: n - 1 }, (_, k) => ordered[
    Math.min(Math.floor((ordered.length * (k + 1)) / n), ordered.length - 1)
  ]);
}

export function calendarHeatmap(days, first, last, opts = {}) {
  const {
    aria = '', cell = 11, gap = 2, monthLabels = [], hoursLabel = '',
    emptyLabel = '',
  } = opts;
  const [fy, fm, fd] = first.split('-').map(Number);
  const [ly, lm, ld] = last.split('-').map(Number);
  const start = Date.UTC(fy, fm - 1, fd);
  const end = Date.UTC(ly, lm - 1, ld);
  const years = [];
  for (let y = fy; y <= ly; y++) years.push(y);

  const pitch = cell + gap;
  const left = 40;
  const topPad = 20;
  const rowH = 7 * pitch + 16;
  const w = left + 54 * pitch + 8;
  const h = topPad + years.length * rowH + 4;
  const cuts = quantileSteps(Object.values(days));
  const stepOf = (v) => {
    let s = 0;
    for (const c of cuts) { if (v <= c) return s; s++; }
    return SEQ_STEPS - 1;
  };

  const body = [];
  // Month guides positioned off a mid-archive year, so the drift across years
  // stays under one column.
  const ref = years[Math.floor(years.length / 2)];
  const refOffset = (new Date(Date.UTC(ref, 0, 1)).getUTCDay() + 6) % 7;
  for (let mi = 0; mi < 12; mi++) {
    const doy = Math.round((Date.UTC(ref, mi, 1) - Date.UTC(ref, 0, 1)) / 86400000);
    const col = Math.floor((doy + refOffset) / 7);
    body.push(`<text x="${left + col * pitch}" y="12" class="tick tick-x start">`
      + `${esc(monthLabels[mi] || '')}</text>`);
  }

  years.forEach((y, yi) => {
    const base = topPad + yi * rowH;
    body.push(`<text x="${left - 8}" y="${base + 26}" class="tick tick-y">${y}</text>`);
    const jan1 = Date.UTC(y, 0, 1);
    const startCol = (new Date(jan1).getUTCDay() + 6) % 7;
    for (let doy = 0; ; doy++) {
      const at = jan1 + doy * 86400000;
      const dt = new Date(at);
      if (dt.getUTCFullYear() !== y) break;
      if (at < start || at > end) continue;
      const col = Math.floor((doy + startCol) / 7);
      const row = (dt.getUTCDay() + 6) % 7;
      const iso = `${y}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-`
        + `${String(dt.getUTCDate()).padStart(2, '0')}`;
      const v = days[iso] || 0;
      const stamp = `${String(dt.getUTCDate()).padStart(2, '0')}.`
        + `${String(dt.getUTCMonth() + 1).padStart(2, '0')}.${y}`;
      const fill = v > 0 ? `var(--seq${stepOf(v)})` : 'var(--empty)';
      const tip = v > 0
        ? `${stamp} · ${tr(v, 1)} ${hoursLabel}`
        : `${stamp} · ${emptyLabel}`;
      body.push(`<rect x="${left + col * pitch}" y="${base + 14 + row * pitch}" `
        + `width="${cell}" height="${cell}" rx="2" fill="${fill}" class="mark" `
        + `data-tip="${esc(tip)}" tabindex="0"/>`);
    }
  });
  return svg(w, h, body.join(''), aria);
}

export function quantileLegend(days, unit = '', note = '') {
  const values = Object.values(days);
  const cuts = quantileSteps(values);
  const positive = values.filter((v) => v > 0);
  const lo = positive.length ? Math.min(...positive) : 0;
  const hi = values.length ? Math.max(...values) : 0;
  const mid = cuts.length ? cuts[Math.floor(cuts.length / 2)] : 0;
  return seqLegend(lo, hi, unit, 2, note.replace('{n}', tr(mid, 1)));
}

// --------------------------------------------------------------- bump chart
/**
 * Spreads overlapping label positions apart while preserving their order.
 * Stacking colliding end-labels detaches them from their lines, so each label
 * keeps its order and gets a leader line back to its own point.
 */
export function declutter(anchors, minGap, lo, hi) {
  const order = anchors.map((v, i) => i).sort((a, b) => anchors[a] - anchors[b]);
  const out = anchors.slice();
  let prev = lo - minGap;
  for (const i of order) {
    out[i] = Math.max(out[i], prev + minGap);
    prev = out[i];
  }
  if (order.length && out[order[order.length - 1]] > hi) {
    prev = hi + minGap;
    for (let k = order.length - 1; k >= 0; k--) {
      const i = order[k];
      out[i] = Math.min(out[i], prev - minGap);
      prev = out[i];
    }
  }
  return out;
}

/**
 * Rank over time on a log scale, rank 1 at the top.
 * A linear rank axis wastes the plot: with a worst rank near 100 the top ten —
 * the only part anyone reads — collapses into a tenth of the height.
 */
export function bumpChart(years, series, opts = {}) {
  const { aria = '', height = 380, w = W_FULL } = opts;
  const x0 = 44;
  const x1 = w - 210;
  const y0 = 30;
  const y1 = height - 32;
  const ranks = series.flatMap((s) => s.ranks.filter(Boolean));
  const worst = ranks.length ? Math.max(...ranks) : 1;
  const denom = Math.log10(Math.max(worst, 2));
  const step = (x1 - x0) / Math.max(years.length - 1, 1);
  const ypos = (r) => y0 + (y1 - y0) * (Math.log10(Math.max(r, 1)) / denom);

  const body = [];
  for (const t of [1, 2, 3, 5, 10, 20, 50, 100, 200]) {
    if (t > worst) continue;
    body.push(`<line x1="${x0}" x2="${x1}" y1="${ypos(t).toFixed(1)}" `
      + `y2="${ypos(t).toFixed(1)}" class="grid"/>`
      + `<text x="${x0 - 8}" y="${(ypos(t) + 4).toFixed(1)}" class="tick tick-y">${t}.</text>`);
  }

  const ends = [];
  series.forEach((s, si) => {
    const colour = `var(${SERIES[si % SERIES.length]})`;
    const pts = [];
    s.ranks.forEach((r, i) => {
      if (!r) return;
      pts.push([x0 + step * i, ypos(r), i, r]);
    });
    if (!pts.length) return;
    const path = `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L')}`;
    body.push(`<path d="${path}" fill="none" stroke="${colour}" class="line"/>`);
    for (const [px, py, i, r] of pts) {
      body.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" `
        + `fill="${colour}" class="dot" `
        + `data-tip="${esc(`${s.name} · ${years[i]} · ${r}. sıra`)}" tabindex="0"/>`);
    }
    const last = pts[pts.length - 1];
    ends.push({ px: last[0], py: last[1], name: s.name, colour, rank: last[3] });
  });

  const placed = declutter(ends.map((e) => e.py), 15, y0 + 6, y1);
  ends.forEach((e, i) => {
    const ly = placed[i];
    const lx = x1 + 14;
    if (Math.abs(ly - e.py) > 1.5) {
      body.push(`<path d="M${(e.px + 5).toFixed(1)} ${e.py.toFixed(1)} `
        + `L${(lx - 6).toFixed(1)} ${ly.toFixed(1)}" fill="none" stroke="${e.colour}" `
        + `class="leader"/>`);
    }
    body.push(`<circle cx="${(lx - 1).toFixed(1)}" cy="${ly.toFixed(1)}" r="3.5" `
      + `fill="${e.colour}" class="dot"/>`
      + `<text x="${(lx + 8).toFixed(1)}" y="${(ly + 4).toFixed(1)}" class="dlabel end">`
      + `${esc(e.name)} <tspan class="muted">${e.rank}.</tspan></text>`);
  });

  years.forEach((y, i) => {
    body.push(`<text x="${(x0 + step * i).toFixed(1)}" y="${(y1 + 20).toFixed(1)}" `
      + `class="tick tick-x">${esc(y)}</text>`);
  });
  return svg(w, height, body.join(''), aria);
}

// ------------------------------------------------------------- lorenz curve
export function lorenz(points, gini, opts = {}) {
  const {
    aria = '', height = 320, w = W_HALF, equalLabel = '', axisLabel = '',
    giniLabel = 'Gini',
  } = opts;
  const x0 = 54;
  const x1 = w - 20;
  const y0 = 24;
  const y1 = height - 40;
  const px = (v) => x0 + (x1 - x0) * (v / 100);
  const py = (v) => y1 - (y1 - y0) * (v / 100);
  const body = [];
  for (const t of [0, 25, 50, 75, 100]) {
    body.push(`<line x1="${x0}" x2="${x1}" y1="${py(t).toFixed(1)}" y2="${py(t).toFixed(1)}" `
      + `class="grid"/><text x="${x0 - 8}" y="${(py(t) + 4).toFixed(1)}" `
      + `class="tick tick-y">${t}%</text>`);
  }
  body.push(`<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y0}" class="ref"/>`);
  body.push(`<text x="${x1 - 6}" y="${y0 + 14}" class="tick end-ref">`
    + `${esc(equalLabel)}</text>`);
  const path = `M${px(0).toFixed(1)} ${py(0).toFixed(1)} `
    + points.map(([a, b]) => `L${px(a).toFixed(1)} ${py(b).toFixed(1)}`).join(' ');
  body.push(`<path d="${path} L${px(100).toFixed(1)} ${py(0).toFixed(1)} Z" `
    + `fill="var(--s1)" opacity="0.10"/>`);
  body.push(`<path d="${path}" fill="none" stroke="var(--s1)" class="line"/>`);
  body.push(`<text x="${px(6).toFixed(0)}" y="${py(72).toFixed(0)}" class="dlabel start">`
    + `${esc(giniLabel)} ${tr(gini, 3)}</text>`);
  body.push(`<line x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}" class="axis"/>`);
  for (const t of [0, 25, 50, 75, 100]) {
    body.push(`<text x="${px(t).toFixed(1)}" y="${(y1 + 18).toFixed(1)}" `
      + `class="tick tick-x">${t}%</text>`);
  }
  body.push(`<text x="${((x0 + x1) / 2).toFixed(0)}" y="${height - 6}" `
    + `class="tick axis-title">${esc(axisLabel)}</text>`);
  return svg(w, height, body.join(''), aria);
}

// ------------------------------------------------------------ small multiple
/**
 * One panel of a small-multiples grid. Past about four series a stacked chart
 * stops being readable, so each category gets its own panel; `sharedMax` keeps
 * the panels comparable, which is the whole point of the form.
 */
export function miniArea(labels, values, opts = {}) {
  const {
    unit = '%', dec = 0, sharedMax = null, aria = '', w = 250, height = 84,
  } = opts;
  const x0 = 4;
  const x1 = w - 4;
  const y0 = 10;
  const y1 = height - 16;
  const top = sharedMax || (values.length ? Math.max(...values) : 1);
  const step = (x1 - x0) / Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => [
    x0 + step * i, y1 - (y1 - y0) * (top ? Math.min(v, top) / top : 0),
  ]);
  const path = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}`;
  const body = [
    `<line x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}" class="axis"/>`,
    `<path d="${path} L${pts[pts.length - 1][0].toFixed(1)} ${y1} `
      + `L${pts[0][0].toFixed(1)} ${y1} Z" fill="var(--s1)" opacity="0.12"/>`,
    `<path d="${path}" fill="none" stroke="var(--s1)" class="line thin"/>`,
  ];
  const mx = values.indexOf(Math.max(...values));
  body.push(`<circle cx="${pts[mx][0].toFixed(1)}" cy="${pts[mx][1].toFixed(1)}" r="3.5" `
    + `fill="var(--s1)" class="dot"/>`);
  pts.forEach(([p], i) => {
    body.push(`<rect x="${(p - step / 2).toFixed(1)}" y="${y0}" `
      + `width="${Math.max(step, 3).toFixed(1)}" height="${y1 - y0}" fill="transparent" `
      + `class="hit" data-tip="${esc(`${labels[i]} · ${tr(values[i], dec)} ${unit}`)}" `
      + `tabindex="0"/>`);
  });
  body.push(`<text x="${x0}" y="${height - 4}" class="tick tick-x start">`
    + `${esc(labels[0])}</text>`);
  body.push(`<text x="${x1}" y="${height - 4}" class="tick tick-x end">`
    + `${esc(labels[labels.length - 1])}</text>`);
  return svg(w, height, body.join(''), aria);
}

// ---------------------------------------------------------------- bar rows
/** Ranked list as HTML rows with a proportional bar behind each label. */
export function barRows(items, opts = {}) {
  const {
    value, label, sub = null, dec = 1, top = null, action = null,
    emptyLabel = '',
  } = opts;
  if (!items.length) return `<p class="empty">${esc(emptyLabel)}</p>`;
  const ceiling = top || Math.max(...items.map(value));
  const rows = items.map((it, i) => {
    const v = value(it);
    const pct = ceiling ? (100 * v) / ceiling : 0;
    const subtitle = sub ? `<span class="sub">${esc(sub(it))}</span>` : '';
    const act = action ? action(it) : '';
    return `<li${act}><span class="rank">${i + 1}</span>`
      + `<span class="bar" style="--pct:${pct.toFixed(2)}%"></span>`
      + `<span class="name">${esc(label(it))}${subtitle}</span>`
      + `<span class="val">${tr(v, dec)}</span></li>`;
  });
  return `<ol class="rows">${rows.join('')}</ol>`;
}
