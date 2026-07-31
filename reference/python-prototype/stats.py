"""Every statistic the exploration report draws from.

`compute(data)` returns one nested dict; `build.py` only reads from it. Each
section is a small function over the columnar arrays, so a pass costs a few
milliseconds and clarity wins over cleverness.
"""

from __future__ import annotations

import math
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

import genres as G
from spotify import (F_INCOGNITO, F_OFFLINE, F_SHUFFLE, STREAM_MS, Dataset,
                     track_durations)

H = 3.6e6  # ms per hour
SESSION_GAP = 30 * 60  # seconds of silence that ends a listening session

WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]
MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz",
          "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"]
MONTHS_LONG = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz",
               "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]


def long_date(d: date) -> str:
    """strftime('%B') follows the C locale, so month names get spelled out here."""
    return f"{d.day} {MONTHS_LONG[d.month - 1]} {d.year}"


def _label(data: Dataset, i: int) -> tuple[str, str]:
    return (data.tracks[data.track[i]] or "?", data.artists[data.artist[i]] or "?")


# ---------------------------------------------------------------- overview
def overview(data: Dataset, order: list[int]) -> dict:
    total = sum(data.ms)
    streams = sum(1 for i in range(len(data)) if data.ms[i] >= STREAM_MS)
    days = {data.date_key(i) for i in range(len(data))}
    first, last = data.local(order[0]), data.local(order[-1])
    span = (last.date() - first.date()).days + 1
    return {
        "plays": len(data),
        "streams": streams,
        "hours": total / H,
        "days_equiv": total / 8.64e7,
        "artists": sum(1 for _ in data.artists.values),
        "tracks": sum(1 for _ in data.tracks.values),
        "albums": sum(1 for a in data.albums.values if a),
        "first": first.strftime("%d.%m.%Y"),
        "last": last.strftime("%d.%m.%Y"),
        "span_days": span,
        "active_days": len(days),
        "active_share": 100 * len(days) / span,
        "daily_minutes": total / 60000 / span,
        "duplicates": data.duplicates,
    }


# ---------------------------------------------------------------- top lists
def top_lists(data: Dataset, n: int = 30) -> dict:
    a_ms, a_pl = Counter(), Counter()
    t_ms, t_pl = Counter(), Counter()
    b_ms = Counter()
    for i in range(len(data)):
        ms = data.ms[i]
        if data.artist[i] >= 0:
            a_ms[data.artist[i]] += ms
            a_pl[data.artist[i]] += 1
        if data.track[i] >= 0:
            key = (data.track[i], data.artist[i])
            t_ms[key] += ms
            t_pl[key] += 1
        if data.album[i] >= 0:
            b_ms[(data.album[i], data.artist[i])] += ms

    return {
        "artists": [
            {"name": data.artists[a], "hours": v / H, "plays": a_pl[a]}
            for a, v in a_ms.most_common(n)
        ],
        "tracks": [
            {"name": data.tracks[t], "artist": data.artists[a],
             "hours": v / H, "plays": t_pl[(t, a)]}
            for (t, a), v in t_ms.most_common(n)
        ],
        "albums": [
            {"name": data.albums[b], "artist": data.artists[a], "hours": v / H}
            for (b, a), v in b_ms.most_common(n)
        ],
        "_artist_ms": a_ms,
    }


# ---------------------------------------------------------------- per year
def yearly(data: Dataset) -> dict:
    ms = defaultdict(int)
    plays = defaultdict(int)
    art = defaultdict(Counter)
    trk = defaultdict(Counter)
    for i in range(len(data)):
        y = data.year[i]
        ms[y] += data.ms[i]
        plays[y] += 1
        if data.artist[i] >= 0:
            art[y][data.artist[i]] += data.ms[i]
        if data.track[i] >= 0:
            trk[y][(data.track[i], data.artist[i])] += data.ms[i]

    first_seen: dict[int, int] = {}
    for i in range(len(data)):
        a = data.artist[i]
        if a >= 0:
            y = data.year[i]
            if a not in first_seen or y < first_seen[a]:
                first_seen[a] = y

    new_per_year = Counter(first_seen.values())
    years = sorted(ms)
    rows = []
    for y in years:
        top_a = art[y].most_common(1)
        top_t = trk[y].most_common(1)
        rows.append({
            "year": y,
            "hours": ms[y] / H,
            "plays": plays[y],
            "artists": len(art[y]),
            "tracks": len(trk[y]),
            "new_artists": new_per_year.get(y, 0),
            "top_artist": data.artists[top_a[0][0]] if top_a else "—",
            "top_artist_hours": top_a[0][1] / H if top_a else 0,
            "top_track": data.tracks[top_t[0][0][0]] if top_t else "—",
            "top_track_artist": data.artists[top_t[0][0][1]] if top_t else "",
        })
    return {"rows": rows, "years": years, "artist_ms_by_year": art,
            "first_seen": first_seen}


def monthly(data: Dataset) -> list[dict]:
    ms = defaultdict(int)
    for i in range(len(data)):
        ms[(data.year[i], data.month[i])] += data.ms[i]
    keys = sorted(ms)
    return [{"year": y, "month": m, "label": f"{MONTHS[m - 1]} {y}",
             "hours": ms[(y, m)] / H} for y, m in keys]


# ---------------------------------------------------------------- rhythms
def rhythms(data: Dataset) -> dict:
    grid = [[0] * 24 for _ in range(7)]
    hour = [0] * 24
    wday = [0] * 7
    month = [0] * 12
    for i in range(len(data)):
        m = data.ms[i]
        grid[data.weekday[i]][data.hour[i]] += m
        hour[data.hour[i]] += m
        wday[data.weekday[i]] += m
        month[data.month[i] - 1] += m
    return {
        "grid": [[v / H for v in row] for row in grid],
        "hour": [v / H for v in hour],
        "weekday": [v / H for v in wday],
        "month": [v / H for v in month],
        "peak": max(range(24), key=lambda h: hour[h]),
    }


def calendar(data: Dataset, order: list[int]) -> dict:
    per_day: dict[str, int] = defaultdict(int)
    for i in range(len(data)):
        per_day[data.date_key(i)] += data.ms[i]
    first = data.local(order[0]).date()
    last = data.local(order[-1]).date()
    return {"days": {k: v / H for k, v in per_day.items()},
            "first": first.isoformat(), "last": last.isoformat()}


# ---------------------------------------------------------------- genres
def genre_stats(data: Dataset) -> dict:
    g_ms = Counter()
    by_year: dict[int, Counter] = defaultdict(Counter)
    origin_year: dict[int, Counter] = defaultdict(Counter)
    labelled = 0
    total = 0
    for i in range(len(data)):
        name = data.artists[data.artist[i]]
        ms = data.ms[i]
        total += ms
        g = G.genre_of(name)
        g_ms[g] += ms
        by_year[data.year[i]][g] += ms
        o = G.origin_of(name)
        if g != G.UNLABELLED:
            labelled += ms
        origin_year[data.year[i]][o or "?"] += ms

    ranked = [(g, v) for g, v in g_ms.most_common() if g != G.UNLABELLED]
    return {
        "all_time": [{"genre": g, "hours": v / H,
                      "share": 100 * v / labelled} for g, v in ranked],
        "coverage": 100 * labelled / total,
        "by_year": by_year,
        "origin_by_year": origin_year,
        "top": [g for g, _ in ranked[:10]],
    }


# ---------------------------------------------------------------- discovery
def discovery(data: Dataset, year_info: dict) -> dict:
    first_seen = year_info["first_seen"]
    years = year_info["years"]
    # How much of each year's listening went to artists met that year vs before?
    cohort = {y: {"new": 0, "old": 0} for y in years}
    for i in range(len(data)):
        a = data.artist[i]
        if a < 0:
            continue
        y = data.year[i]
        bucket = "new" if first_seen.get(a) == y else "old"
        cohort[y][bucket] += data.ms[i]

    rows = []
    for y in years:
        c = cohort[y]
        tot = c["new"] + c["old"] or 1
        rows.append({"year": y, "new_hours": c["new"] / H,
                     "old_hours": c["old"] / H,
                     "new_share": 100 * c["new"] / tot})

    # Artists heard exactly once, ever.
    plays = Counter()
    for i in range(len(data)):
        if data.artist[i] >= 0:
            plays[data.artist[i]] += 1
    once = [a for a, n in plays.items() if n == 1]
    return {"rows": rows, "one_offs": len(once),
            "one_off_share": 100 * len(once) / max(len(plays), 1)}


def bump(data: Dataset, year_info: dict, top_n: int = 6) -> dict:
    """Rank of the overall top artists within each year."""
    art_by_year = year_info["artist_ms_by_year"]
    years = year_info["years"]
    overall = Counter()
    for y in years:
        overall.update(art_by_year[y])
    leaders = [a for a, _ in overall.most_common(top_n)]

    series = []
    for a in leaders:
        ranks = []
        for y in years:
            ordered = [x for x, _ in art_by_year[y].most_common()]
            ranks.append(ordered.index(a) + 1 if a in art_by_year[y] else None)
        series.append({"name": data.artists[a], "ranks": ranks})
    return {"years": years, "series": series}


# ---------------------------------------------------------------- skipping
def skipping(data: Dataset) -> dict:
    dur = track_durations(data)
    by_year_total = defaultdict(int)
    by_year_skip = defaultdict(int)
    reason_year: dict[int, Counter] = defaultdict(Counter)
    trk_total, trk_skip, trk_ms = Counter(), Counter(), Counter()
    ratios = [0] * 20      # completion histogram, 5% buckets
    bail = [0] * 24        # where in the first 2 minutes a skip happens (5s bins)

    for i in range(len(data)):
        y = data.year[i]
        by_year_total[y] += 1
        reason_year[y][data.reasons[data.reason_end[i]]] += 1
        skip = data.is_skip(i)
        if skip:
            by_year_skip[y] += 1
        t = data.track[i]
        if t < 0:
            continue
        key = (t, data.artist[i])
        trk_total[key] += 1
        trk_ms[key] += data.ms[i]
        if skip:
            trk_skip[key] += 1
            b = min(data.ms[i] // 5000, 23)
            bail[b] += 1
        d = dur.get(t, 0)
        if d >= STREAM_MS:
            r = min(int(20 * data.ms[i] / d), 19)
            ratios[r] += 1

    years = sorted(by_year_total)
    abandoned = [
        {"name": data.tracks[t], "artist": data.artists[a],
         "plays": trk_total[(t, a)], "skips": trk_skip[(t, a)],
         "rate": 100 * trk_skip[(t, a)] / trk_total[(t, a)],
         "hours": trk_ms[(t, a)] / H}
        for (t, a) in trk_total
        if trk_total[(t, a)] >= 12
    ]
    abandoned.sort(key=lambda r: (-r["rate"], -r["plays"]))

    # Tracks you skip a lot yet keep going back to.
    stubborn = sorted(
        (r for r in abandoned if r["skips"] >= 10),
        key=lambda r: -(r["plays"] * r["rate"] / 100),
    )

    total_skips = sum(by_year_skip.values())
    return {
        "rate_by_year": [
            {"year": y, "rate": 100 * by_year_skip[y] / by_year_total[y],
             "skips": by_year_skip[y]} for y in years
        ],
        "overall_rate": 100 * total_skips / len(data),
        "total_skips": total_skips,
        "abandoned": abandoned[:25],
        "stubborn": stubborn[:15],
        "completion": ratios,
        "bail": bail,
        "reason_year": reason_year,
        "years": years,
    }


# ---------------------------------------------------------------- sessions
def sessions(data: Dataset, order: list[int]) -> dict:
    out = []
    cur: list[int] = []
    prev_end = None
    for i in order:
        start = data.ts[i]
        if prev_end is not None and start - prev_end > SESSION_GAP:
            out.append(cur)
            cur = []
        cur.append(i)
        prev_end = start + data.ms[i] // 1000
    if cur:
        out.append(cur)

    lengths = []
    for s in out:
        ms = sum(data.ms[i] for i in s)
        lengths.append({"idx": s, "ms": ms, "n": len(s),
                        "start": data.ts[s[0]]})
    lengths.sort(key=lambda r: -r["ms"])

    hist = [0] * 13  # 0-15m, 15-30, ... 3h+ in 15-minute bins
    for s in out:
        ms = sum(data.ms[i] for i in s)
        hist[min(int(ms / (15 * 60000)), 12)] += 1

    def describe(rec):
        s = rec["idx"]
        counts = Counter(_label(data, i)[1] for i in s)
        return {
            "date": data.local(s[0]).strftime("%d.%m.%Y %H:%M"),
            "hours": rec["ms"] / H,
            "tracks": rec["n"],
            "artists": ", ".join(a for a, _ in counts.most_common(4)),
            "opened": _label(data, s[0])[0],
        }

    per_year = defaultdict(int)
    for s in out:
        per_year[data.year[s[0]]] += 1

    return {
        "count": len(out),
        "median_min": sorted(sum(data.ms[i] for i in s) for s in out)[len(out) // 2] / 60000,
        "hist": hist,
        "longest": [describe(r) for r in lengths[:10]],
        "per_year": dict(per_year),
    }


# ---------------------------------------------------------------- streaks
def streaks(data: Dataset, order: list[int]) -> dict:
    days = sorted({data.date_key(i) for i in range(len(data))})
    as_dates = [date.fromisoformat(d) for d in days]
    best = cur = 1
    best_end = cur_start = as_dates[0]
    best_start = as_dates[0]
    for a, b in zip(as_dates, as_dates[1:]):
        if (b - a).days == 1:
            cur += 1
        else:
            cur = 1
            cur_start = b
        if cur > best:
            best, best_end, best_start = cur, b, cur_start

    gaps = []
    for a, b in zip(as_dates, as_dates[1:]):
        d = (b - a).days
        if d > 1:
            gaps.append({"from": a.strftime("%d.%m.%Y"),
                         "to": b.strftime("%d.%m.%Y"), "days": d - 1})
    gaps.sort(key=lambda g: -g["days"])

    return {
        "longest": best,
        "longest_from": best_start.strftime("%d.%m.%Y"),
        "longest_to": best_end.strftime("%d.%m.%Y"),
        "silences": gaps[:8],
    }


# ---------------------------------------------------------------- obsessions
def obsessions(data: Dataset) -> dict:
    per_day = Counter()
    per_week = Counter()
    for i in range(len(data)):
        if data.track[i] < 0 or data.ms[i] < STREAM_MS:
            continue
        key = (data.track[i], data.artist[i])
        per_day[(data.date_key(i), key)] += 1
        d = date(data.year[i], data.month[i], data.day[i])
        iso = d.isocalendar()
        per_week[((iso[0], iso[1]), key)] += 1

    def fmt_day(item):
        (day, (t, a)), n = item
        return {"name": data.tracks[t], "artist": data.artists[a],
                "plays": n, "when": datetime.fromisoformat(day).strftime("%d.%m.%Y")}

    def fmt_week(item):
        ((iso_y, iso_w), (t, a)), n = item
        monday = date.fromisocalendar(iso_y, iso_w, 1)
        return {"name": data.tracks[t], "artist": data.artists[a],
                "plays": n, "when": monday.strftime("%d.%m.%Y") + " haftası"}

    return {"day": [fmt_day(x) for x in per_day.most_common(15)],
            "week": [fmt_week(x) for x in per_week.most_common(15)]}


# ---------------------------------------------------------------- behaviour
def behaviour(data: Dataset) -> dict:
    plat_year: dict[int, Counter] = defaultdict(Counter)
    plat_total = Counter()
    shuffle_year = defaultdict(lambda: [0, 0])
    offline_year = defaultdict(lambda: [0, 0])
    incognito = 0
    for i in range(len(data)):
        y = data.year[i]
        p = data.platforms[data.platform[i]]
        plat_year[y][p] += data.ms[i]
        plat_total[p] += data.ms[i]
        f = data.flags[i]
        shuffle_year[y][0 if f & F_SHUFFLE else 1] += 1
        offline_year[y][0 if f & F_OFFLINE else 1] += 1
        if f & F_INCOGNITO:
            incognito += 1

    years = sorted(plat_year)
    return {
        "platform_total": [{"name": p, "hours": v / H}
                           for p, v in plat_total.most_common()],
        "platform_year": plat_year,
        "top_platforms": [p for p, _ in plat_total.most_common(4)],
        "shuffle": [{"year": y,
                     "share": 100 * shuffle_year[y][0] / sum(shuffle_year[y])}
                    for y in years],
        "offline": [{"year": y,
                     "share": 100 * offline_year[y][0] / sum(offline_year[y])}
                    for y in years],
        "incognito": incognito,
        "years": years,
    }


def countries(data: Dataset) -> list[dict]:
    ms, first, last, plays = Counter(), {}, {}, Counter()
    for i in range(len(data)):
        c = data.countries[data.country[i]]
        ms[c] += data.ms[i]
        plays[c] += 1
        t = data.ts[i]
        if c not in first or t < first[c]:
            first[c] = t
        if c not in last or t > last[c]:
            last[c] = t
    out = []
    for c, v in ms.most_common():
        out.append({
            "code": c, "hours": v / H, "plays": plays[c],
            "first": datetime.fromtimestamp(first[c], data.tz).strftime("%d.%m.%Y"),
            "last": datetime.fromtimestamp(last[c], data.tz).strftime("%d.%m.%Y"),
        })
    return out


# ---------------------------------------------------------------- dayparts
def dayparts(data: Dataset, order: list[int]) -> dict:
    night, day = Counter(), Counter()
    for i in range(len(data)):
        a = data.artist[i]
        if a < 0:
            continue
        (night if 0 <= data.hour[i] < 5 else day)[a] += data.ms[i]

    firsts, lasts = {}, {}
    for i in order:
        k = data.date_key(i)
        if k not in firsts:
            firsts[k] = i
        lasts[k] = i

    def top_tracks(idxs, n=12):
        c = Counter(_label(data, i) for i in idxs if data.track[i] >= 0)
        return [{"name": t, "artist": a, "count": v}
                for (t, a), v in c.most_common(n)]

    night_total = sum(night.values())
    return {
        "night_artists": [{"name": data.artists[a], "hours": v / H}
                          for a, v in night.most_common(15)],
        "night_hours": night_total / H,
        "night_share": 100 * night_total / (night_total + sum(day.values())),
        "first_of_day": top_tracks(firsts.values()),
        "last_of_day": top_tracks(lasts.values()),
    }


# ---------------------------------------------------------------- loyalty
def loyalty(data: Dataset, tops: dict, year_info: dict) -> dict:
    art_ms = tops["_artist_ms"]
    values = sorted(art_ms.values())
    total = sum(values) or 1
    # Lorenz curve: cumulative share of listening vs cumulative share of artists
    lorenz = []
    run = 0
    n = len(values)
    for idx, v in enumerate(values, 1):
        run += v
        if idx % max(n // 200, 1) == 0 or idx == n:
            lorenz.append((100 * idx / n, 100 * run / total))
    gini = 1 - 2 * sum(
        (lorenz[i][1] + lorenz[i - 1][1]) / 2 * (lorenz[i][0] - lorenz[i - 1][0]) / 100
        for i in range(1, len(lorenz))
    ) / 100

    conc = []
    for y in year_info["years"]:
        c = year_info["artist_ms_by_year"][y]
        tot = sum(c.values()) or 1
        ranked = [v for _, v in c.most_common()]
        conc.append({
            "year": y,
            "top10": 100 * sum(ranked[:10]) / tot,
            "top50": 100 * sum(ranked[:50]) / tot,
            "artists": len(ranked),
        })

    # Artists present across the most distinct years.
    span = defaultdict(set)
    for i in range(len(data)):
        if data.artist[i] >= 0:
            span[data.artist[i]].add(data.year[i])
    n_years = len(year_info["years"])
    loyal = sorted(span.items(), key=lambda kv: (-len(kv[1]), -art_ms[kv[0]]))
    return {
        "lorenz": lorenz,
        "gini": gini,
        "concentration": conc,
        "constant": [{"name": data.artists[a], "years": len(ys),
                      "hours": art_ms[a] / H}
                     for a, ys in loyal[:20] if len(ys) >= n_years - 1],
        "n_years": n_years,
    }


def longevity(data: Dataset, year_info: dict) -> dict:
    """Tracks and artists that appear in every single year of the archive."""
    years = set(year_info["years"])
    t_years = defaultdict(set)
    t_ms = Counter()
    for i in range(len(data)):
        if data.track[i] < 0:
            continue
        key = (data.track[i], data.artist[i])
        t_years[key].add(data.year[i])
        t_ms[key] += data.ms[i]
    evergreen = [
        {"name": data.tracks[t], "artist": data.artists[a],
         "hours": t_ms[(t, a)] / H, "years": len(t_years[(t, a)])}
        for (t, a) in t_years if t_years[(t, a)] >= years
    ]
    evergreen.sort(key=lambda r: -r["hours"])
    return {"evergreen": evergreen, "n_years": len(years)}


def records(data: Dataset, order: list[int]) -> dict:
    per_day = defaultdict(int)
    tracks_day = defaultdict(list)
    for i in range(len(data)):
        k = data.date_key(i)
        per_day[k] += data.ms[i]
        tracks_day[k].append(i)
    best_day = max(per_day, key=lambda k: per_day[k])
    idxs = tracks_day[best_day]
    art = Counter(_label(data, i)[1] for i in idxs)

    per_week = defaultdict(int)
    for i in range(len(data)):
        iso = date(data.year[i], data.month[i], data.day[i]).isocalendar()
        per_week[(iso[0], iso[1])] += data.ms[i]
    bw = max(per_week, key=lambda k: per_week[k])

    return {
        "best_day": {
            "date": long_date(date.fromisoformat(best_day)),
            "hours": per_day[best_day] / H,
            "plays": len(idxs),
            "artists": ", ".join(a for a, _ in art.most_common(5)),
        },
        "best_week": {
            "week": date.fromisocalendar(bw[0], bw[1], 1).strftime("%d.%m.%Y"),
            "hours": per_week[bw] / H,
        },
    }


def comebacks(data: Dataset, order: list[int]) -> list[dict]:
    """Artists you dropped for a long time and then came back to."""
    seq = defaultdict(list)
    for i in order:
        if data.artist[i] >= 0:
            seq[data.artist[i]].append(data.ts[i])
    out = []
    for a, ts in seq.items():
        if len(ts) < 25:
            continue
        best_gap, at = 0, None
        for x, y in zip(ts, ts[1:]):
            if y - x > best_gap:
                best_gap, at = y - x, (x, y)
        after = sum(1 for t in ts if t >= at[1])
        if best_gap > 400 * 86400 and after >= 10:
            out.append({
                "name": data.artists[a],
                "gap_days": best_gap // 86400,
                "left": datetime.fromtimestamp(at[0], data.tz).strftime("%m.%Y"),
                "back": datetime.fromtimestamp(at[1], data.tz).strftime("%m.%Y"),
                "plays_after": after,
            })
    out.sort(key=lambda r: -r["gap_days"])
    return out[:12]


# ---------------------------------------------------------------- entry point
def compute(data: Dataset) -> dict:
    order = sorted(range(len(data)), key=lambda i: data.ts[i])
    tops = top_lists(data)
    year_info = yearly(data)
    return {
        "overview": overview(data, order),
        "tops": tops,
        "yearly": year_info,
        "monthly": monthly(data),
        "rhythms": rhythms(data),
        "calendar": calendar(data, order),
        "genres": genre_stats(data),
        "discovery": discovery(data, year_info),
        "bump": bump(data, year_info),
        "skipping": skipping(data),
        "sessions": sessions(data, order),
        "streaks": streaks(data, order),
        "obsessions": obsessions(data),
        "behaviour": behaviour(data),
        "countries": countries(data),
        "dayparts": dayparts(data, order),
        "loyalty": loyalty(data, tops, year_info),
        "longevity": longevity(data, year_info),
        "records": records(data, order),
        "comebacks": comebacks(data, order),
    }
