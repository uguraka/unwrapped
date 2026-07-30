"""Inline-SVG chart builders. No JS libraries, no network, theme-aware.

Every colour is referenced as a CSS custom property so light/dark swap in one
place. Coordinates live in a fixed space per chart and the <svg> scales to its
container width, which keeps type and marks in proportion.

House rules enforced here (from the data-viz method):
  * one series -> one colour; never a value-ramp across nominal categories
  * bars capped at 24px with a 4px rounded data-end, square at the baseline
  * 2px surface gap between touching marks; no strokes drawn to separate them
  * hairline solid gridlines, never dashed
  * labels are selective (extremes and endpoints), never one per mark
"""

from __future__ import annotations

import html
import math
from datetime import date, timedelta

SERIES = ["--s1", "--s2", "--s3", "--s4", "--s5", "--s6"]
SEQ_STEPS = 9
BAR_MAX = 24
GAP = 2

# An SVG's viewBox units become CSS pixels at render time, so a chart drawn in
# an 820-unit space and shown in a 300px card renders its 11px labels at 4px.
# Every call site passes the width of the container it actually lands in.
W_FULL = 1040
W_HALF = 490
W_THIRD = 308


def esc(s) -> str:
    return html.escape(str(s), quote=True)


def tr(value: float, dec: int = 0) -> str:
    """Turkish number formatting: 12.345,6"""
    s = f"{value:,.{dec}f}"
    return s.replace(",", " ").replace(".", ",").replace(" ", ".")


def _svg(w: int, h: int, body: str, label: str) -> str:
    return (
        f'<svg class="chart" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid meet" '
        f'role="img" aria-label="{esc(label)}">{body}</svg>'
    )


def _ticks(top: float, n: int = 4) -> list[float]:
    """Round gridline values whose last tick is at or above the data maximum.

    The last tick is the scale's ceiling, so it must cover the largest value —
    otherwise marks overflow the plot and their labels land in the card title.
    """
    if top <= 0:
        return [0, 1]
    raw = top / n
    mag = 10 ** int(f"{raw:e}".split("e")[1])
    step = mag * 10
    for m in (1, 2, 2.5, 5, 10):
        if m * mag >= raw:
            step = m * mag
            break
    count = math.ceil(top / step - 1e-9)
    return [i * step for i in range(count + 1)]


def _grid(x0, x1, y0, y1, ticks, maxv, unit, tick_dec=0) -> str:
    parts = []
    for t in ticks:
        y = y1 - (y1 - y0) * (t / maxv if maxv else 0)
        parts.append(
            f'<line x1="{x0}" x2="{x1}" y1="{y:.1f}" y2="{y:.1f}" class="grid"/>'
            f'<text x="{x0 - 8}" y="{y + 4:.1f}" class="tick tick-y">'
            f'{tr(t, tick_dec)}</text>'
        )
    if unit:
        parts.append(f'<text x="{x0 - 8}" y="{y0 - 12}" class="tick tick-y unit">{esc(unit)}</text>')
    return "".join(parts)


# ------------------------------------------------------------------ columns
def columns(labels, values, unit="saat", label_every=1, dec=0,
            highlight=None, aria="", height=300, tip_fmt=None, w=W_FULL):
    """Single-series column chart. Labels only the max and the last column."""
    h = height
    x0, x1, y0, y1 = 54, w - 14, 26, h - 34
    maxv = max(values) if values else 1
    ticks = _ticks(maxv)
    top = ticks[-1]
    band = (x1 - x0) / max(len(values), 1)
    bw = min(BAR_MAX, band - GAP * 2)
    body = [_grid(x0, x1, y0, y1, ticks, top, unit)]

    peak = values.index(maxv) if values else -1
    marks = {peak, len(values) - 1}
    for i, v in enumerate(values):
        cx = x0 + band * i + band / 2
        bh = (y1 - y0) * (v / top if top else 0)
        y = y1 - bh
        colour = "var(--s2)" if highlight is not None and i == highlight else "var(--s1)"
        tip = tip_fmt(i) if tip_fmt else f"{labels[i]} · {tr(v, dec)} {unit}"
        r = min(4, bw / 2)
        body.append(
            f'<rect x="{cx - bw / 2:.1f}" y="{y:.1f}" width="{bw:.1f}" '
            f'height="{max(bh, 1):.1f}" rx="{r}" fill="{colour}" '
            f'class="mark" data-tip="{esc(tip)}" tabindex="0"/>'
        )
        # square off the baseline end so the bar grows from the axis
        if bh > 6:
            body.append(
                f'<rect x="{cx - bw / 2:.1f}" y="{y1 - r:.1f}" width="{bw:.1f}" '
                f'height="{r}" fill="{colour}" pointer-events="none"/>'
            )
        if i in marks and v > 0:
            body.append(
                f'<text x="{cx:.1f}" y="{y - 7:.1f}" class="dlabel">{tr(v, dec)}</text>'
            )
        if i % label_every == 0:
            body.append(
                f'<text x="{cx:.1f}" y="{y1 + 18:.1f}" class="tick tick-x">'
                f'{esc(labels[i])}</text>'
            )
    body.append(f'<line x1="{x0}" x2="{x1}" y1="{y1}" y2="{y1}" class="axis"/>')
    return _svg(w, h, "".join(body), aria)


# ------------------------------------------------------------------- lines
def lines(labels, series, unit="", dec=0, aria="", height=300, w=W_FULL):
    """One or more line series sharing a single y-axis."""
    h = height
    x0, x1, y0, y1 = 54, w - 78, 26, h - 34
    flat = [v for s in series for v in s["values"] if v is not None]
    maxv = max(flat) if flat else 1
    ticks = _ticks(maxv)
    top = ticks[-1]
    step = (x1 - x0) / max(len(labels) - 1, 1)
    body = [_grid(x0, x1, y0, y1, ticks, top, unit, dec if top < 10 else 0)]

    for si, s in enumerate(series):
        colour = f'var({SERIES[si % len(SERIES)]})'
        pts = []
        for i, v in enumerate(s["values"]):
            if v is None:
                continue
            pts.append((x0 + step * i, y1 - (y1 - y0) * (v / top if top else 0), i, v))
        if not pts:
            continue
        d = "M" + " L".join(f"{p[0]:.1f} {p[1]:.1f}" for p in pts)
        body.append(f'<path d="{d}" fill="none" stroke="{colour}" class="line"/>')
        for px, py, i, v in pts:
            body.append(
                f'<circle cx="{px:.1f}" cy="{py:.1f}" r="4" fill="{colour}" '
                f'class="dot" data-tip="{esc(f"{s["name"]} · {labels[i]} · {tr(v, dec)} {unit}")}" '
                f'tabindex="0"/>'
            )
        lx, ly, _, lv = pts[-1]
        body.append(
            f'<text x="{lx + 10:.1f}" y="{ly + 4:.1f}" class="dlabel end">'
            f'{tr(lv, dec)}</text>'
        )

    for i, lab in enumerate(labels):
        body.append(
            f'<text x="{x0 + step * i:.1f}" y="{y1 + 18:.1f}" class="tick tick-x">'
            f'{esc(lab)}</text>'
        )
    body.append(f'<line x1="{x0}" x2="{x1}" y1="{y1}" y2="{y1}" class="axis"/>')
    return _svg(w, h, "".join(body), aria)


# ------------------------------------------------------------------- area
def area(labels, values, unit="saat", dec=1, aria="", height=260,
         year_marks=None, w=W_FULL):
    """Single-series area for a long time axis; only year boundaries get ticks."""
    h = height
    x0, x1, y0, y1 = 54, w - 14, 26, h - 34
    maxv = max(values) if values else 1
    ticks = _ticks(maxv)
    top = ticks[-1]
    step = (x1 - x0) / max(len(values) - 1, 1)
    body = [_grid(x0, x1, y0, y1, ticks, top, unit)]

    pts = [(x0 + step * i, y1 - (y1 - y0) * (v / top if top else 0))
           for i, v in enumerate(values)]
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    body.append(
        f'<path d="{d} L{pts[-1][0]:.1f} {y1} L{pts[0][0]:.1f} {y1} Z" '
        f'fill="var(--s1)" opacity="0.10"/>'
    )
    body.append(f'<path d="{d}" fill="none" stroke="var(--s1)" class="line"/>')

    peak = values.index(maxv)
    body.append(
        f'<circle cx="{pts[peak][0]:.1f}" cy="{pts[peak][1]:.1f}" r="4.5" '
        f'fill="var(--s1)" class="dot"/>'
        f'<text x="{pts[peak][0]:.1f}" y="{pts[peak][1] - 10:.1f}" class="dlabel">'
        f'{esc(labels[peak])} · {tr(maxv, dec)}</text>'
    )
    # invisible hit bands so every month is hoverable
    for i, (px, py) in enumerate(pts):
        body.append(
            f'<rect x="{px - step / 2:.1f}" y="{y0}" width="{max(step, 3):.1f}" '
            f'height="{y1 - y0}" fill="transparent" class="hit" '
            f'data-tip="{esc(f"{labels[i]} · {tr(values[i], dec)} {unit}")}" tabindex="0"/>'
        )
    for i, lab in enumerate(labels):
        if year_marks and i in year_marks:
            body.append(
                f'<text x="{x0 + step * i:.1f}" y="{y1 + 18:.1f}" '
                f'class="tick tick-x">{esc(year_marks[i])}</text>'
            )
    body.append(f'<line x1="{x0}" x2="{x1}" y1="{y1}" y2="{y1}" class="axis"/>')
    return _svg(w, h, "".join(body), aria)


# --------------------------------------------------------- stacked columns
def stacked(labels, names, matrix, unit="%", dec=0, aria="", height=300,
            w=W_FULL, other_last=False):
    """matrix[i] = list of segment values for column i, in `names` order.

    `other_last` paints the final series with the neutral "other" grey instead of
    the next categorical slot, so a folded tail never impersonates an entity —
    and matches what legend(extra_other=True) draws.
    """
    h = height
    x0, x1, y0, y1 = 54, w - 14, 26, h - 34
    totals = [sum(row) for row in matrix]
    maxv = max(totals) if totals else 1
    ticks = _ticks(maxv)
    top = ticks[-1]
    band = (x1 - x0) / max(len(labels), 1)
    bw = min(BAR_MAX + 8, band - GAP * 3)
    body = [_grid(x0, x1, y0, y1, ticks, top, unit)]

    for i, row in enumerate(matrix):
        cx = x0 + band * i + band / 2
        cursor = y1
        for si, v in enumerate(row):
            if v <= 0:
                continue
            seg = (y1 - y0) * (v / top if top else 0)
            is_other = other_last and si == len(names) - 1
            colour = ("var(--other)" if is_other or si >= len(SERIES)
                      else f'var({SERIES[si]})')
            y = cursor - seg
            share = 100 * v / totals[i] if totals[i] else 0
            body.append(
                f'<rect x="{cx - bw / 2:.1f}" y="{y:.1f}" width="{bw:.1f}" '
                f'height="{max(seg - GAP, 1):.1f}" fill="{colour}" class="mark" '
                f'data-tip="{esc(f"{labels[i]} · {names[si]} · {tr(v, dec)} {unit} ({share:.0f}%)")}" '
                f'tabindex="0"/>'
            )
            cursor = y
        body.append(
            f'<text x="{cx:.1f}" y="{y1 + 18:.1f}" class="tick tick-x">'
            f'{esc(labels[i])}</text>'
        )
    body.append(f'<line x1="{x0}" x2="{x1}" y1="{y1}" y2="{y1}" class="axis"/>')
    return _svg(w, h, "".join(body), aria)


def legend(names, extra_other=False) -> str:
    items = []
    for i, n in enumerate(names):
        colour = f'var({SERIES[i]})' if i < len(SERIES) else "var(--other)"
        items.append(
            f'<span class="lg"><i style="background:{colour}"></i>{esc(n)}</span>'
        )
    if extra_other:
        items.append('<span class="lg"><i style="background:var(--other)"></i>Diğer</span>')
    return f'<div class="legend">{"".join(items)}</div>'


# ----------------------------------------------------------------- heatmap
def heatmap(rows, cols, matrix, unit="saat", dec=0, aria="", cell=26,
            row_w=46, dec_tip=1):
    """Sequential single-hue grid, scaled across the observed range.

    Anchoring the ramp at zero would be wrong here: every cell holds a decade of
    accumulated hours, so nothing sits near zero and the whole grid collapses
    into two mid steps. The legend states both ends of the range so the scale is
    never implied to start at zero.
    """
    flat = [v for r in matrix for v in r]
    maxv = max(flat) if flat else 1
    vmin = min(flat) if flat else 0
    span = (maxv - vmin) or 1
    w = row_w + len(cols) * cell + 10
    h = 22 + len(rows) * cell + 6
    body = []
    for ci, c in enumerate(cols):
        body.append(
            f'<text x="{row_w + ci * cell + cell / 2:.1f}" y="14" '
            f'class="tick tick-x">{esc(c)}</text>'
        )
    for ri, r in enumerate(rows):
        y = 22 + ri * cell
        body.append(
            f'<text x="{row_w - 10}" y="{y + cell / 2 + 4:.1f}" '
            f'class="tick tick-y">{esc(r)}</text>'
        )
        for ci, v in enumerate(matrix[ri]):
            step = max(0, min(int(SEQ_STEPS * (v - vmin) / span), SEQ_STEPS - 1))
            x = row_w + ci * cell
            tip = f"{r} {cols[ci]} · {tr(v, dec_tip)} {unit}"
            body.append(
                f'<rect x="{x + 1}" y="{y + 1}" width="{cell - GAP}" '
                f'height="{cell - GAP}" rx="3" fill="var(--seq{step})" class="mark" '
                f'data-tip="{esc(tip)}" tabindex="0"/>'
            )
    return _svg(w, h, "".join(body), aria)


def seq_legend(lo, hi, unit="saat", dec=0, note="") -> str:
    """Both ends of the ramp are stated, so no reader assumes it starts at zero."""
    swatches = "".join(
        f'<i style="background:var(--seq{i})"></i>' for i in range(SEQ_STEPS)
    )
    tail = f'<span class="seqnote">{esc(note)}</span>' if note else ""
    return (f'<div class="seqlg"><span>{tr(lo, dec)}</span>'
            f'<div class="ramp">{swatches}</div>'
            f'<span>{tr(hi, dec)} {esc(unit)}</span>{tail}</div>')


# -------------------------------------------------------- calendar heatmap
MONTH_ABBR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz",
              "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"]


def _quantile_steps(values, n=SEQ_STEPS):
    """Thresholds that put roughly equal numbers of days in each colour step.

    A linear ramp is useless for daily listening: a handful of 16-hour days set
    the maximum, so a typical 2-hour day lands in step 0 and the whole calendar
    renders as one flat colour. Quantiles spend the ramp where the data is.
    """
    ordered = sorted(v for v in values if v > 0)
    if not ordered:
        return []
    return [ordered[min(int(len(ordered) * k / n), len(ordered) - 1)]
            for k in range(1, n)]


def calendar_heatmap(days: dict, first: str, last: str, aria="") -> str:
    """GitHub-style year rows: one column per week, one cell per day."""
    d0 = date.fromisoformat(first)
    d1 = date.fromisoformat(last)
    years = list(range(d0.year, d1.year + 1))
    cell, gap = 11, 2
    pitch = cell + gap
    left, top_pad = 40, 20
    row_h = 7 * pitch + 16
    w = left + 54 * pitch + 8
    h = top_pad + len(years) * row_h + 4
    cuts = _quantile_steps(days.values())

    def step_of(v):
        lo = 0
        for c in cuts:
            if v <= c:
                return lo
            lo += 1
        return SEQ_STEPS - 1

    body = []
    # Month guides, positioned off a mid-archive year so the drift across years
    # stays under one column.
    ref = years[len(years) // 2]
    ref_offset = date(ref, 1, 1).weekday()
    for mi in range(12):
        doy = date(ref, mi + 1, 1).timetuple().tm_yday - 1
        col = (doy + ref_offset) // 7
        body.append(f'<text x="{left + col * pitch:.0f}" y="12" '
                    f'class="tick tick-x start">{MONTH_ABBR[mi]}</text>')

    for yi, y in enumerate(years):
        base = top_pad + yi * row_h
        body.append(f'<text x="{left - 8}" y="{base + 26}" class="tick tick-y">{y}</text>')
        jan1 = date(y, 1, 1)
        start_col_offset = jan1.weekday()
        cur = jan1
        while cur.year == y:
            if d0 <= cur <= d1:
                doy = cur.timetuple().tm_yday - 1
                col = (doy + start_col_offset) // 7
                row = cur.weekday()
                v = days.get(cur.isoformat(), 0)
                if v <= 0:
                    fill = "var(--empty)"
                    tip = f"{cur.strftime('%d.%m.%Y')} · dinleme yok"
                else:
                    fill = f"var(--seq{step_of(v)})"
                    tip = f"{cur.strftime('%d.%m.%Y')} · {tr(v, 1)} saat"
                body.append(
                    f'<rect x="{left + col * pitch}" y="{base + 14 + row * pitch}" '
                    f'width="{cell}" height="{cell}" rx="2" fill="{fill}" class="mark" '
                    f'data-tip="{esc(tip)}" tabindex="0"/>'
                )
            cur += timedelta(days=1)
    return _svg(w, h, "".join(body), aria)


def quantile_legend(days, unit="saat") -> str:
    """Legend for the quantile ramp: shows the cut points, not a linear range."""
    cuts = _quantile_steps(days.values())
    swatches = "".join(
        f'<i style="background:var(--seq{i})"></i>' for i in range(SEQ_STEPS)
    )
    lo = min((v for v in days.values() if v > 0), default=0)
    hi = max(days.values(), default=0)
    mid = cuts[len(cuts) // 2] if cuts else 0
    return (f'<div class="seqlg"><span>{tr(lo, 2)}</span>'
            f'<div class="ramp">{swatches}</div>'
            f'<span>{tr(hi, 1)} {esc(unit)}</span>'
            f'<span class="seqnote">eşit sayıda gün içeren dilimler · '
            f'ortanca gün {tr(mid, 1)} saat</span></div>')


# --------------------------------------------------------------- bump chart
def _declutter(anchors, min_gap, lo, hi):
    """Push overlapping label positions apart while preserving their order.

    Stacking colliding end-labels detaches them from their lines, so each label
    keeps its order but gets a leader line back to its own data point.
    """
    order = sorted(range(len(anchors)), key=lambda i: anchors[i])
    out = list(anchors)
    prev = lo - min_gap
    for i in order:
        out[i] = max(out[i], prev + min_gap)
        prev = out[i]
    overflow = out[order[-1]] - hi if order else 0
    if overflow > 0:  # ran off the bottom: walk back up
        prev = hi + min_gap
        for i in reversed(order):
            out[i] = min(out[i], prev - min_gap)
            prev = out[i]
    return out


def bump(years, series, aria="", height=380, w=W_FULL):
    """Rank over time on a log scale, rank 1 at the top.

    A linear rank axis wastes almost the whole plot: with a worst rank near 100,
    the top ten — the only part anyone reads — collapses into a tenth of the
    height. Log spacing gives the leaders room and still shows the falls.
    """
    h = height
    x0, x1, y0, y1 = 44, w - 210, 30, h - 32
    ranks = [r for s in series for r in s["ranks"] if r]
    worst = max(ranks) if ranks else 1
    denom = math.log10(max(worst, 2))
    step = (x1 - x0) / max(len(years) - 1, 1)

    def ypos(r):
        return y0 + (y1 - y0) * (math.log10(max(r, 1)) / denom)

    body = []
    for t in (1, 2, 3, 5, 10, 20, 50, 100, 200):
        if t <= worst:
            body.append(
                f'<line x1="{x0}" x2="{x1}" y1="{ypos(t):.1f}" y2="{ypos(t):.1f}" '
                f'class="grid"/><text x="{x0 - 8}" y="{ypos(t) + 4:.1f}" '
                f'class="tick tick-y">{t}.</text>'
            )

    ends = []
    for si, s in enumerate(series):
        colour = f'var({SERIES[si % len(SERIES)]})'
        pts = [(x0 + step * i, ypos(r), i, r)
               for i, r in enumerate(s["ranks"]) if r]
        if not pts:
            continue
        d = "M" + " L".join(f"{p[0]:.1f} {p[1]:.1f}" for p in pts)
        body.append(f'<path d="{d}" fill="none" stroke="{colour}" class="line"/>')
        for px, py, i, r in pts:
            tip = f"{s['name']} · {years[i]} · {r}. sıra"
            body.append(
                f'<circle cx="{px:.1f}" cy="{py:.1f}" r="4.5" fill="{colour}" '
                f'class="dot" data-tip="{esc(tip)}" tabindex="0"/>'
            )
        ends.append((pts[-1][0], pts[-1][1], s["name"], colour, pts[-1][3]))

    placed = _declutter([e[1] for e in ends], 15, y0 + 6, y1)
    for (px, py, name, colour, r), ly in zip(ends, placed):
        lx = x1 + 14
        if abs(ly - py) > 1.5:  # leader line keeps the label tied to its own line
            body.append(
                f'<path d="M{px + 5:.1f} {py:.1f} L{lx - 6:.1f} {ly:.1f}" '
                f'fill="none" stroke="{colour}" class="leader"/>'
            )
        body.append(
            f'<circle cx="{lx - 1:.1f}" cy="{ly:.1f}" r="3.5" fill="{colour}" '
            f'class="dot"/>'
            f'<text x="{lx + 8:.1f}" y="{ly + 4:.1f}" class="dlabel end">'
            f'{esc(name)} <tspan class="muted">{r}.</tspan></text>'
        )

    for i, y in enumerate(years):
        body.append(f'<text x="{x0 + step * i:.1f}" y="{y1 + 20:.1f}" '
                    f'class="tick tick-x">{esc(str(y))}</text>')
    return _svg(w, h, "".join(body), aria)


# ------------------------------------------------------------- lorenz curve
def lorenz(points, gini, aria="", height=320, w=W_HALF):
    h = height
    x0, x1, y0, y1 = 54, w - 20, 24, h - 40
    body = []
    for t in (0, 25, 50, 75, 100):
        yy = y1 - (y1 - y0) * t / 100
        body.append(f'<line x1="{x0}" x2="{x1}" y1="{yy:.1f}" y2="{yy:.1f}" class="grid"/>'
                    f'<text x="{x0 - 8}" y="{yy + 4:.1f}" class="tick tick-y">{t}%</text>')
    body.append(f'<line x1="{x0}" y1="{y1}" x2="{x1}" y2="{y0}" class="ref"/>')
    body.append(f'<text x="{x1 - 6}" y="{y0 + 14}" class="tick end-ref">eşit dağılım</text>')

    def px(v):
        return x0 + (x1 - x0) * v / 100

    def py(v):
        return y1 - (y1 - y0) * v / 100

    d = f"M{px(0):.1f} {py(0):.1f} " + " L".join(
        f"{px(a):.1f} {py(b):.1f}" for a, b in points)
    body.append(f'<path d="{d} L{px(100):.1f} {py(100):.1f} L{px(100):.1f} {py(0):.1f} Z" '
                f'fill="var(--s1)" opacity="0.10"/>')
    body.append(f'<path d="{d}" fill="none" stroke="var(--s1)" class="line"/>')
    body.append(f'<text x="{px(6):.0f}" y="{py(72):.0f}" class="dlabel start">'
                f'Gini {tr(gini, 3)}</text>')
    body.append(f'<line x1="{x0}" x2="{x1}" y1="{y1}" y2="{y1}" class="axis"/>')
    for t in (0, 25, 50, 75, 100):
        body.append(f'<text x="{px(t):.1f}" y="{y1 + 18:.1f}" class="tick tick-x">{t}%</text>')
    body.append(f'<text x="{(x0 + x1) / 2:.0f}" y="{h - 6}" class="tick axis-title">'
                f'sanatçıların kümülatif payı</text>')
    return _svg(w, h, "".join(body), aria)


# ------------------------------------------------------------ small multiple
def mini_area(labels, values, peak_label="", unit="%", dec=0, shared_max=None,
              aria=""):
    """One panel of a small-multiples grid: single series, shared y-scale.

    Past ~4 series a stacked chart stops being readable, so each category gets
    its own panel. `shared_max` keeps the panels comparable — the whole point.
    """
    w, h = 250, 84
    x0, x1, y0, y1 = 4, w - 4, 10, h - 16
    top = shared_max or (max(values) if values else 1)
    step = (x1 - x0) / max(len(values) - 1, 1)
    pts = [(x0 + step * i, y1 - (y1 - y0) * (min(v, top) / top if top else 0))
           for i, v in enumerate(values)]
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    body = [
        f'<line x1="{x0}" x2="{x1}" y1="{y1}" y2="{y1}" class="axis"/>',
        f'<path d="{d} L{pts[-1][0]:.1f} {y1} L{pts[0][0]:.1f} {y1} Z" '
        f'fill="var(--s1)" opacity="0.12"/>',
        f'<path d="{d}" fill="none" stroke="var(--s1)" class="line thin"/>',
    ]
    mx = values.index(max(values)) if values else 0
    body.append(f'<circle cx="{pts[mx][0]:.1f}" cy="{pts[mx][1]:.1f}" r="3.5" '
                f'fill="var(--s1)" class="dot"/>')
    for i, (px, py) in enumerate(pts):
        tip = f"{labels[i]} · {tr(values[i], dec)} {unit}"
        body.append(
            f'<rect x="{px - step / 2:.1f}" y="{y0}" width="{max(step, 3):.1f}" '
            f'height="{y1 - y0}" fill="transparent" class="hit" '
            f'data-tip="{esc(tip)}" tabindex="0"/>'
        )
    body.append(f'<text x="{x0}" y="{h - 4}" class="tick tick-x start">'
                f'{esc(labels[0])}</text>')
    body.append(f'<text x="{x1}" y="{h - 4}" class="tick tick-x end">'
                f'{esc(labels[-1])}</text>')
    return _svg(w, h, "".join(body), aria)


# ---------------------------------------------------------------- bar rows
def bar_rows(items, value, label, sub=None, unit="saat", dec=1, top=None,
             note=None) -> str:
    """Ranked list as HTML rows with a proportional bar behind each label."""
    if not items:
        return ""
    top = top or max(value(x) for x in items)
    out = ['<ol class="rows">']
    for i, it in enumerate(items, 1):
        v = value(it)
        pct = 100 * v / top if top else 0
        subtitle = f'<span class="sub">{esc(sub(it))}</span>' if sub else ""
        out.append(
            f'<li><span class="rank">{i}</span>'
            f'<span class="bar" style="--pct:{pct:.2f}%"></span>'
            f'<span class="name">{esc(label(it))}{subtitle}</span>'
            f'<span class="val">{tr(v, dec)}</span></li>'
        )
    out.append("</ol>")
    if note:
        out.append(f'<p class="note">{esc(note)}</p>')
    return "".join(out)
