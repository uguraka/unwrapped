"""Assemble the exploration report into one self-contained HTML file.

    python3 build.py "../Spotify Extended Streaming History" unwrapped.html

No network, no CDN, no build step: open the output file in a browser.
"""

from __future__ import annotations

import sys
from collections import Counter

import charts as C
import genres as G
import spotify
import stats as S

WD = S.WEEKDAYS
MO = S.MONTHS

# --------------------------------------------------------------------- CSS
CSS = """
*,*::before,*::after{box-sizing:border-box}
:root{
  color-scheme:light;
  --page:#f9f9f7; --surface:#fcfcfb; --ink:#0b0b0b; --ink2:#52514e;
  --muted:#898781; --grid:#e1e0d9; --axis:#c3c2b7;
  --border:rgba(11,11,11,.10); --wash:rgba(42,120,214,.09);
  --s1:#2a78d6; --s2:#eb6834; --s3:#1baf7a; --s4:#eda100;
  --s5:#e87ba4; --s6:#008300;
  --other:#c3c2b7; --empty:#ecebe6;
  --seq0:#cde2fb; --seq1:#b7d3f6; --seq2:#9ec5f4; --seq3:#86b6ef;
  --seq4:#6da7ec; --seq5:#5598e7; --seq6:#3987e5; --seq7:#256abf; --seq8:#104281;
}
@media (prefers-color-scheme:dark){
  :root:where(:not([data-theme=light])){
    color-scheme:dark;
    --page:#0d0d0d; --surface:#1a1a19; --ink:#fff; --ink2:#c3c2b7;
    --muted:#898781; --grid:#2c2c2a; --axis:#383835;
    --border:rgba(255,255,255,.10); --wash:rgba(57,135,229,.14);
    --s1:#3987e5; --s2:#d95926; --s3:#199e70; --s4:#c98500;
    --s5:#d55181; --s6:#008300;
    --other:#4a4a46; --empty:#222220;
    --seq0:#0d366b; --seq1:#104281; --seq2:#184f95; --seq3:#1c5cab;
    --seq4:#256abf; --seq5:#2a78d6; --seq6:#5598e7; --seq7:#86b6ef; --seq8:#cde2fb;
  }
}
:root[data-theme=dark]{
  color-scheme:dark;
  --page:#0d0d0d; --surface:#1a1a19; --ink:#fff; --ink2:#c3c2b7;
  --muted:#898781; --grid:#2c2c2a; --axis:#383835;
  --border:rgba(255,255,255,.10); --wash:rgba(57,135,229,.14);
  --s1:#3987e5; --s2:#d95926; --s3:#199e70; --s4:#c98500;
  --s5:#d55181; --s6:#008300;
  --other:#4a4a46; --empty:#222220;
  --seq0:#0d366b; --seq1:#104281; --seq2:#184f95; --seq3:#1c5cab;
  --seq4:#256abf; --seq5:#2a78d6; --seq6:#5598e7; --seq7:#86b6ef; --seq8:#cde2fb;
}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--page);color:var(--ink);
  font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px 96px}

/* ---- header ---- */
header{padding:64px 0 32px}
.eyebrow{font-size:12px;letter-spacing:.14em;text-transform:uppercase;
  color:var(--muted);margin:0 0 14px}
h1{font-size:clamp(38px,7vw,64px);line-height:1;margin:0 0 14px;font-weight:640;
  letter-spacing:-.02em}
h1 em{font-style:normal;color:var(--s1)}
.lede{font-size:17px;color:var(--ink2);max-width:60ch;margin:0}
.hero{display:flex;align-items:baseline;gap:14px;margin:34px 0 6px;flex-wrap:wrap}
.hero b{font-size:clamp(52px,10vw,84px);line-height:.92;font-weight:660;
  letter-spacing:-.03em}
.hero span{color:var(--ink2);font-size:16px}

/* ---- nav ---- */
nav{position:sticky;top:0;z-index:20;background:var(--page);
  border-bottom:1px solid var(--border);margin-bottom:8px}
nav ul{display:flex;gap:2px;list-style:none;margin:0;padding:9px 0;
  overflow-x:auto;scrollbar-width:thin}
nav a{color:var(--ink2);text-decoration:none;font-size:13px;white-space:nowrap;
  padding:5px 10px;border-radius:7px}
nav a:hover{background:var(--wash);color:var(--ink)}

/* ---- sections & cards ---- */
section{padding:44px 0 8px;scroll-margin-top:56px}
.kicker{font-size:12px;letter-spacing:.13em;text-transform:uppercase;
  color:var(--s1);margin:0 0 8px;font-weight:600}
h2{font-size:26px;margin:0 0 6px;font-weight:620;letter-spacing:-.01em}
.intro{color:var(--ink2);max-width:74ch;margin:0 0 26px}
/* 420px floor pins this at two columns on desktop: three would shrink each
   card below the width its charts were laid out for. */
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));
  gap:16px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;
  padding:20px 20px 16px;min-width:0}
.card.full{grid-column:1/-1}
.card h3{font-size:15px;margin:0 0 3px;font-weight:600}
.card .sub{display:block;color:var(--muted);font-size:12.5px;font-weight:400;
  margin-top:2px}
.card>p.sub{margin:0 0 14px}
.scroll{overflow-x:auto;margin:0 -6px;padding:0 6px}
svg.chart{display:block;width:100%;height:auto;overflow:visible}
svg.chart.fixed{width:auto;max-width:none}

/* ---- svg ink ---- */
.grid{stroke:var(--grid);stroke-width:1}
.axis{stroke:var(--axis);stroke-width:1}
.ref{stroke:var(--axis);stroke-width:1}
.line{stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.line.thin{stroke-width:1.6}
.leader{stroke-width:1;opacity:.55}
.dlabel .muted{fill:var(--muted);font-weight:400}
.dot{stroke:var(--surface);stroke-width:2}
.tick{fill:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}
.tick-x{text-anchor:middle}
.tick-x.start{text-anchor:start}
.tick-x.end,.tick-y{text-anchor:end}
.tick.unit{font-size:10px;letter-spacing:.06em;text-transform:uppercase}
.tick.axis-title{text-anchor:middle;font-size:10.5px;letter-spacing:.05em;
  text-transform:uppercase}
.end-ref{fill:var(--muted);font-size:10.5px;text-anchor:end}
.dlabel{fill:var(--ink);font-size:11.5px;font-weight:600;text-anchor:middle}
.dlabel.end{text-anchor:start;font-weight:500;fill:var(--ink2)}
.dlabel.start{text-anchor:start}
.mark,.dot,.hit{cursor:default}
.mark:focus,.dot:focus,.hit:focus{outline:2px solid var(--ink);outline-offset:1px}

/* ---- legend ---- */
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin:12px 0 0;
  font-size:12.5px;color:var(--ink2)}
.lg{display:inline-flex;align-items:center;gap:7px}
.lg i{width:11px;height:11px;border-radius:3px;flex:none}
.seqlg{display:flex;align-items:center;gap:9px;margin-top:12px;font-size:11.5px;
  color:var(--muted)}
.seqlg .ramp{display:flex;gap:2px}
.seqlg .ramp i{width:16px;height:9px;border-radius:2px}
.seqlg .seqnote{color:var(--muted);opacity:.85}

/* ---- ranked bar rows ---- */
ol.rows{list-style:none;margin:0;padding:0;counter-reset:r}
ol.rows li{position:relative;display:grid;
  grid-template-columns:26px 1fr auto;align-items:center;gap:10px;
  padding:7px 10px;border-radius:8px;font-size:13.5px}
ol.rows .bar{position:absolute;inset:2px auto 2px 0;width:var(--pct);
  background:var(--wash);border-radius:6px;z-index:0}
ol.rows .rank,ol.rows .name,ol.rows .val{position:relative;z-index:1;min-width:0}
ol.rows .rank{color:var(--muted);font-size:11.5px;font-variant-numeric:tabular-nums;
  text-align:right}
ol.rows .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
ol.rows .name .sub{display:block;color:var(--muted);font-size:11.5px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
ol.rows .val{font-variant-numeric:tabular-nums;font-weight:600;font-size:13px}

/* ---- stat tiles ---- */
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(158px,1fr));
  gap:12px;margin:22px 0 0}
.tile{background:var(--surface);border:1px solid var(--border);border-radius:12px;
  padding:14px 15px}
.tile .k{display:block;color:var(--muted);font-size:12px;margin-bottom:6px}
.tile .v{font-size:27px;font-weight:640;letter-spacing:-.01em;line-height:1.05}
.tile .n{display:block;color:var(--ink2);font-size:12px;margin-top:5px}

/* ---- tables ---- */
details{margin-top:14px;border-top:1px solid var(--border);padding-top:10px}
summary{cursor:pointer;color:var(--muted);font-size:12.5px;list-style:none}
summary::-webkit-details-marker{display:none}
summary::before{content:"▸ ";color:var(--s1)}
details[open] summary::before{content:"▾ "}
table{border-collapse:collapse;width:100%;font-size:12.5px;margin-top:12px}
th,td{text-align:left;padding:6px 10px 6px 0;border-bottom:1px solid var(--border);
  vertical-align:top}
th{color:var(--muted);font-weight:500;font-size:11.5px;letter-spacing:.04em;
  text-transform:uppercase;white-space:nowrap}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
tbody tr:last-child td{border-bottom:0}
.tbl-wrap{overflow-x:auto}

/* ---- misc ---- */
.note{color:var(--muted);font-size:12px;margin:12px 0 0;max-width:70ch}
.mini{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:18px 20px}
.mini figure{margin:0;min-width:0}
.mini figcaption{display:flex;justify-content:space-between;align-items:baseline;
  gap:8px;font-size:12.5px;margin-bottom:2px}
.mini figcaption b{font-weight:600}
.mini figcaption span{color:var(--muted);font-variant-numeric:tabular-nums}
.quote{border-left:2px solid var(--s1);padding:2px 0 2px 14px;margin:0;
  color:var(--ink2);font-size:14px}
footer{margin-top:64px;padding-top:22px;border-top:1px solid var(--border);
  color:var(--muted);font-size:12.5px}
#tip{position:fixed;z-index:99;pointer-events:none;opacity:0;transition:opacity .1s;
  background:var(--ink);color:var(--page);font-size:12px;padding:6px 9px;
  border-radius:7px;max-width:280px;line-height:1.4}
#tip.on{opacity:1}
.themetoggle{position:fixed;right:16px;bottom:16px;z-index:30;background:var(--surface);
  border:1px solid var(--border);color:var(--ink2);border-radius:99px;
  padding:8px 14px;font:inherit;font-size:12.5px;cursor:pointer}
@media print{nav,.themetoggle,#tip{display:none}details{display:block}}
"""

JS = """
(function(){
  var tip=document.getElementById('tip');
  function show(el,x,y){
    var t=el.getAttribute('data-tip'); if(!t) return;
    tip.textContent=t; tip.classList.add('on');
    var r=tip.getBoundingClientRect();
    var left=Math.min(Math.max(8,x+14),innerWidth-r.width-8);
    var top=y-r.height-14; if(top<8) top=y+18;
    tip.style.left=left+'px'; tip.style.top=top+'px';
  }
  function hide(){tip.classList.remove('on');}
  document.addEventListener('pointermove',function(e){
    var el=e.target.closest&&e.target.closest('[data-tip]');
    if(el) show(el,e.clientX,e.clientY); else hide();
  },{passive:true});
  document.addEventListener('pointerleave',hide);
  document.addEventListener('focusin',function(e){
    var el=e.target.closest&&e.target.closest('[data-tip]');
    if(!el) return hide();
    var b=el.getBoundingClientRect(); show(el,b.left+b.width/2,b.top);
  });
  document.addEventListener('focusout',hide);
  document.addEventListener('keydown',function(e){if(e.key==='Escape')hide();});

  var btn=document.querySelector('.themetoggle');
  btn.addEventListener('click',function(){
    var cur=document.documentElement.getAttribute('data-theme');
    var dark=cur? cur==='dark'
      : matchMedia('(prefers-color-scheme:dark)').matches;
    document.documentElement.setAttribute('data-theme',dark?'light':'dark');
  });
})();
"""


# ------------------------------------------------------------------ helpers
def card(title, sub, body, table=None, cls="") -> str:
    out = [f'<div class="card {cls}"><h3>{C.esc(title)}</h3>']
    if sub:
        out.append(f'<p class="sub">{C.esc(sub)}</p>')
    out.append(body)
    if table:
        out.append(f'<details><summary>Tabloyu göster</summary>{table}</details>')
    out.append("</div>")
    return "".join(out)


def table(headers, rows, numeric=()) -> str:
    th = "".join(
        f'<th class="{"n" if i in numeric else ""}">{C.esc(h)}</th>'
        for i, h in enumerate(headers)
    )
    body = []
    for r in rows:
        tds = "".join(
            f'<td class="{"n" if i in numeric else ""}">{C.esc(v)}</td>'
            for i, v in enumerate(r)
        )
        body.append(f"<tr>{tds}</tr>")
    return (f'<div class="tbl-wrap"><table><thead><tr>{th}</tr></thead>'
            f'<tbody>{"".join(body)}</tbody></table></div>')


def tile(k, v, n="") -> str:
    return (f'<div class="tile"><span class="k">{C.esc(k)}</span>'
            f'<div class="v">{v}</div>'
            f'{f"<span class=\"n\">{C.esc(n)}</span>" if n else ""}</div>')


def section(sid, kicker, title, intro, body) -> str:
    return (f'<section id="{sid}"><p class="kicker">{C.esc(kicker)}</p>'
            f'<h2>{C.esc(title)}</h2>'
            f'<p class="intro">{intro}</p>{body}</section>')


def scroll(svg) -> str:
    return f'<div class="scroll">{svg}</div>'


NAV = [
    ("temel", "Temel"), ("turler", "Türler"), ("zaman", "Zaman"),
    ("ritim", "Ritim"), ("takvim", "Takvim"), ("birakma", "Yarıda bırakma"),
    ("kesif", "Keşif"), ("baglilik", "Bağlılık"), ("saplanti", "Saplantı"),
    ("seans", "Seanslar"), ("davranis", "Davranış"), ("gece", "Gece"),
    ("cografya", "Coğrafya"), ("rekor", "Rekorlar"),
]


# ------------------------------------------------------------------ builder
def render(d: spotify.Dataset, s: dict) -> str:
    o = s["overview"]
    ys = s["yearly"]
    years = ys["years"]
    ylab = [str(y) for y in years]
    parts: list[str] = []

    # ---------------------------------------------------------- header
    nav = "".join(f'<li><a href="#{i}">{C.esc(t)}</a></li>' for i, t in NAV)
    parts.append(f"""
<header>
  <p class="eyebrow">unwrapped · keşif raporu</p>
  <h1>{C.tr(o['span_days'])} günün<br><em>dinleme dökümü</em></h1>
  <p class="lede">Spotify Extended Streaming History arşivinden çıkarılabilen her şey.
  {C.tr(o['plays'])} kayıt, {o['first']} – {o['last']}. Wrapped'in gösterdikleri de,
  göstermedikleri de.</p>
  <div class="hero"><b>{C.tr(o['hours'])}</b>
    <span>saat müzik · {C.tr(o['days_equiv'], 1)} güne eşit ·
    günde ortalama {C.tr(o['daily_minutes'])} dakika</span></div>
  <div class="tiles">
    {tile("Kayıt", C.tr(o['plays']), f"{C.tr(o['streams'])} tanesi 30 sn+")}
    {tile("Sanatçı", C.tr(o['artists']))}
    {tile("Parça", C.tr(o['tracks']), f"{C.tr(o['albums'])} albüm")}
    {tile("Aktif gün", C.tr(o['active_days']),
          f"{C.tr(o['span_days'])} günün %{C.tr(o['active_share'])}'i")}
    {tile("En uzun seri", f"{s['streaks']['longest']} gün",
          f"{s['streaks']['longest_from']} → {s['streaks']['longest_to']}")}
    {tile("Yarıda bırakma", f"%{C.tr(s['skipping']['overall_rate'], 1)}",
          f"{C.tr(s['skipping']['total_skips'])} kez ileri tuşu")}
  </div>
</header>
<nav><ul>{nav}</ul></nav>
""")

    # ---------------------------------------------------------- 1. temel
    tops = s["tops"]
    body = (
        '<div class="grid2">'
        + card("En çok dinlenen sanatçılar", "tüm zamanlar · saat",
               C.bar_rows(tops["artists"][:25], lambda x: x["hours"],
                          lambda x: x["name"],
                          sub=lambda x: f"{C.tr(x['plays'])} çalma"),
               table(["#", "Sanatçı", "Saat", "Çalma"],
                     [(i, r["name"], C.tr(r["hours"], 1), C.tr(r["plays"]))
                      for i, r in enumerate(tops["artists"], 1)], numeric=(0, 2, 3)))
        + card("En çok dinlenen parçalar", "tüm zamanlar · saat",
               C.bar_rows(tops["tracks"][:25], lambda x: x["hours"],
                          lambda x: x["name"],
                          sub=lambda x: f"{x['artist']} · {C.tr(x['plays'])} çalma"),
               table(["#", "Parça", "Sanatçı", "Saat", "Çalma"],
                     [(i, r["name"], r["artist"], C.tr(r["hours"], 1), C.tr(r["plays"]))
                      for i, r in enumerate(tops["tracks"], 1)], numeric=(0, 3, 4)))
        + card("En çok dinlenen albümler", "tüm zamanlar · saat",
               C.bar_rows(tops["albums"][:25], lambda x: x["hours"],
                          lambda x: x["name"], sub=lambda x: x["artist"]),
               table(["#", "Albüm", "Sanatçı", "Saat"],
                     [(i, r["name"], r["artist"], C.tr(r["hours"], 1))
                      for i, r in enumerate(tops["albums"], 1)], numeric=(0, 3)))
        + card("Yılın şampiyonları", "her yılın en çok dinlenen sanatçısı ve parçası",
               table(["Yıl", "Saat", "Sanatçı", "Parça", "Yeni sanatçı"],
                     [(r["year"], C.tr(r["hours"]), r["top_artist"],
                       f"{r['top_track']} — {r['top_track_artist']}",
                       C.tr(r["new_artists"]))
                      for r in ys["rows"]], numeric=(0, 1, 4)))
        + "</div>"
    )
    parts.append(section("temel", "temel", "Zirveler",
                         "Sıralı listelerde tek renk kullanılıyor: bar uzunluğu değeri "
                         "zaten kodluyor, üstüne renk rampası koymak aynı bilgiyi iki "
                         "kez çizmek olurdu.", body))

    # ---------------------------------------------------------- 2. türler
    gs = s["genres"]
    gtop = gs["top"][:8]
    minis = []
    shares = {}
    for g in gtop:
        vals = []
        for y in years:
            cy = gs["by_year"][y]
            tot = sum(v for k, v in cy.items() if k != G.UNLABELLED) or 1
            vals.append(100 * cy.get(g, 0) / tot)
        shares[g] = vals
    smax = max(max(v) for v in shares.values())
    for g in gtop:
        vals = shares[g]
        minis.append(
            f'<figure><figcaption><b>{C.esc(g)}</b>'
            f'<span>%{C.tr(vals[-1], 1)}</span></figcaption>'
            f'{C.mini_area(ylab, vals, shared_max=smax, dec=1, aria=g)}</figure>'
        )

    orows, onames = [], ["Türkçe", "Yabancı"]
    for y in years:
        cy = gs["origin_by_year"][y]
        tr_ms, int_ms = cy.get("TR", 0), cy.get("INT", 0)
        tot = tr_ms + int_ms or 1
        orows.append([100 * tr_ms / tot, 100 * int_ms / tot])

    body = (
        '<div class="grid2">'
        + card("Tür dağılımı", f"etiketli dinlemenin %{C.tr(gs['coverage'], 1)}'i · saat",
               C.bar_rows(gs["all_time"][:14], lambda x: x["hours"],
                          lambda x: x["genre"],
                          sub=lambda x: f"%{C.tr(x['share'], 1)}"),
               table(["#", "Tür", "Saat", "Pay"],
                     [(i, r["genre"], C.tr(r["hours"], 1), f"%{C.tr(r['share'], 1)}")
                      for i, r in enumerate(gs["all_time"], 1)], numeric=(0, 2, 3)))
        + card("Türkçe mi, yabancı mı?", "yıl içindeki payı · %",
               C.stacked(ylab, onames, orows, unit="%", aria="Türkçe/yabancı payı",
                         w=C.W_HALF)
               + C.legend(onames),
               table(["Yıl", "Türkçe %", "Yabancı %"],
                     [(y, C.tr(r[0], 1), C.tr(r[1], 1))
                      for y, r in zip(years, orows)], numeric=(0, 1, 2)))
        + card("Türlerin yıllara göre payı",
               f"ortak ölçek: 0–%{C.tr(smax)} · her panel bir tür",
               f'<div class="mini">{"".join(minis)}</div>',
               table(["Tür"] + ylab,
                     [[g] + [C.tr(v, 1) for v in shares[g]] for g in gtop],
                     numeric=tuple(range(1, len(years) + 1))),
               cls="full")
        + "</div>"
        + f'<p class="note">Tür bilgisi Spotify\'ın verdiği JSON\'da yok — sadece Web '
          f'API\'nin sanatçı ucundan geliyor. Buradaki türler en çok dinlenen '
          f'{C.tr(len(G.ARTISTS))} sanatçının elle etiketlenmesiyle üretildi ve toplam '
          f'dinlemenin %{C.tr(gs["coverage"], 1)}\'ini kapsıyor. Etiketlenmemiş kısım '
          f'yüzdelerin dışında tutuldu, gizlenmedi.</p>'
    )
    parts.append(section("turler", "türler", "Ne dinliyorsun",
                         "Dokuz türün yıllar içindeki seyri ayrı panellerde. Dörtten "
                         "fazla seriyi üst üste yığmak okunmaz hale getirdiği için "
                         "small multiples tercih edildi; paneller ortak ölçekte, "
                         "yani birbirleriyle karşılaştırılabilir.", body))

    # ---------------------------------------------------------- 3. zaman
    mon = s["monthly"]
    mlab = [m["label"] for m in mon]
    mvals = [m["hours"] for m in mon]
    ymark = {i: str(m["year"]) for i, m in enumerate(mon) if m["month"] == 1}
    yhours = [r["hours"] for r in ys["rows"]]
    body = (
        '<div class="grid2">'
        + card("Yıllara göre dinleme", "saat",
               C.columns(ylab, yhours, unit="saat", aria="Yıllık saat", w=C.W_FULL),
               table(["Yıl", "Saat", "Çalma", "Sanatçı", "Parça"],
                     [(r["year"], C.tr(r["hours"]), C.tr(r["plays"]),
                       C.tr(r["artists"]), C.tr(r["tracks"])) for r in ys["rows"]],
                     numeric=(0, 1, 2, 3, 4)), cls="full")
        + card("Ay ay, on yıl", f"{len(mon)} ay · saat",
               C.area(mlab, mvals, unit="saat", year_marks=ymark,
                      aria="Aylık dinleme", w=C.W_FULL, height=280),
               table(["Ay", "Saat"], [(m["label"], C.tr(m["hours"], 1)) for m in mon],
                     numeric=(1,)), cls="full")
        + "</div>"
    )
    parts.append(section("zaman", "zaman", "On yılın eğrisi",
                         "Aylık grafikte sadece yıl başlangıçları etiketli — 122 aya "
                         "tek tek etiket koymak grafiği okunmaz yapardı. Tepe nokta "
                         "işaretli, kalan değerler hover ve tabloda.", body))

    # ---------------------------------------------------------- 4. ritim
    rh = s["rhythms"]
    hgrid = rh["grid"]
    hmax = max(max(r) for r in hgrid)
    hmin = min(min(r) for r in hgrid)
    hours_lbl = [f"{h:02d}" for h in range(24)]
    body = (
        card("Haftanın saatleri", "gün × saat · on yılın toplamı",
             scroll(C.heatmap(WD, hours_lbl, hgrid, unit="saat",
                              aria="Gün-saat ısı haritası"))
             + C.seq_legend(hmin, hmax, "saat"),
             table(["Gün"] + hours_lbl,
                   [[WD[i]] + [C.tr(v, 1) for v in hgrid[i]] for i in range(7)],
                   numeric=tuple(range(1, 25))), cls="full")
        + card("Günün saatleri", "on yılın toplamı · saat · zirve turuncu",
               C.columns(hours_lbl, rh["hour"], unit="saat",
                         highlight=rh["peak"], aria="Saat profili",
                         height=280, w=C.W_FULL),
               table(["Saat", "Saat (toplam)"],
                     [(f"{i:02d}:00", C.tr(v, 1)) for i, v in enumerate(rh["hour"])],
                     numeric=(1,)), cls="full")
        + '<div class="grid2">'
        + card("Haftanın günleri", "saat",
               C.columns(WD, rh["weekday"], unit="saat", aria="Gün profili",
                         height=260, w=C.W_HALF),
               table(["Gün", "Saat"],
                     [(WD[i], C.tr(v, 1)) for i, v in enumerate(rh["weekday"])],
                     numeric=(1,)))
        + card("Mevsimler", "ayların on yıllık toplamı · saat",
               C.columns(MO, rh["month"], unit="saat", aria="Ay profili",
                         height=260, w=C.W_HALF),
               table(["Ay", "Saat"],
                     [(MO[i], C.tr(v, 1)) for i, v in enumerate(rh["month"])],
                     numeric=(1,)))
        + "</div>"
    )
    parts.append(section("ritim", "ritim", "Günün hangi saati",
                         f"Zirve saat <b>{rh['peak']:02d}:00</b>. Isı haritası tek hue "
                         "üzerinde açıktan koyuya gidiyor — büyüklük için doğru olan "
                         "kodlama bu; gökkuşağı rampası değeri yanlış okutur.", body))

    # ---------------------------------------------------------- 5. takvim
    cal = s["calendar"]
    body = card(
        "Her gün, tek karede", "koyu = o gün daha çok dinleme · boş = hiç açılmamış",
        scroll(C.calendar_heatmap(cal["days"], cal["first"], cal["last"],
                                 aria="Günlük takvim ısı haritası"))
        + C.quantile_legend(cal["days"], "saat"),
        table(["Yıl", "Aktif gün", "Toplam saat", "En yoğun gün"],
              [(y,
                C.tr(sum(1 for k in cal["days"] if k.startswith(str(y)))),
                C.tr(sum(v for k, v in cal["days"].items() if k.startswith(str(y)))),
                max((k for k in cal["days"] if k.startswith(str(y))),
                    key=lambda k: cal["days"][k], default="—"))
               for y in years], numeric=(0, 1, 2)),
        cls="full")
    parts.append(section("takvim", "takvim", "3.684 günün haritası",
                         f"{o['span_days']} günün {C.tr(o['active_days'])}'inde en az bir "
                         f"şey dinlenmiş — yani günlerin "
                         f"%{C.tr(o['active_share'])}'i. Boşluklar da bilgi.", body))

    # ---------------------------------------------------------- 6. bırakma
    sk = s["skipping"]
    comp_lbl = [f"%{i * 5}" if i % 4 == 0 else "" for i in range(20)]
    bail_lbl = [f"{i * 5}s" if i % 4 == 0 else "" for i in range(23)] + ["115s+"]
    reasons = ["trackdone", "fwdbtn", "endplay", "backbtn"]
    rmat = []
    for y in sk["years"]:
        cy = sk["reason_year"][y]
        tot = sum(cy.values()) or 1
        rmat.append([100 * cy.get(r, 0) / tot for r in reasons])
    rnames = ["Sonuna kadar", "İleri tuşu", "Kapattı", "Geri tuşu"]

    body = (
        '<div class="grid2">'
        + card("Yıllara göre yarıda bırakma oranı", "%",
               C.lines(ylab, [{"name": "İleri tuşu ile bitti",
                               "values": [r["rate"] for r in sk["rate_by_year"]]}],
                       unit="%", dec=1, aria="Skip oranı", w=C.W_HALF),
               table(["Yıl", "Oran %", "Kez"],
                     [(r["year"], C.tr(r["rate"], 1), C.tr(r["skips"]))
                      for r in sk["rate_by_year"]], numeric=(0, 1, 2)))
        + card("Parçanın neresinde bırakıyorsun", "dinlenen oran · kayıt sayısı",
               C.columns(comp_lbl, sk["completion"], unit="kayıt", dec=0,
                         aria="Tamamlanma dağılımı", height=260, w=C.W_HALF),
               table(["Dinlenen oran", "Kayıt"],
                     [(f"%{i * 5}–%{(i + 1) * 5}", C.tr(v))
                      for i, v in enumerate(sk["completion"])], numeric=(1,)))
        + card("İleri tuşuna kaçıncı saniyede basıyorsun",
               "son çubuk 115 sn ve sonrasının toplamı · kayıt sayısı",
               C.columns(bail_lbl, sk["bail"], unit="kayıt",
                         aria="Vazgeçme saniyesi", height=260, w=C.W_HALF,
                         tip_fmt=lambda i: f"{i * 5}–{(i + 1) * 5} sn · "
                                           f"{C.tr(sk['bail'][i])} kayıt" if i < 23
                                           else "115 sn ve sonrası · "
                                                f"{C.tr(sk['bail'][23])} kayıt"),
               table(["Saniye", "Kayıt"],
                     [(f"{i * 5}–{(i + 1) * 5} sn" if i < 23 else "115 sn ve sonrası",
                       C.tr(v)) for i, v in enumerate(sk["bail"])], numeric=(1,)))
        + card("Parça nasıl bitiyor", "yıl içindeki payı · %",
               C.stacked([str(y) for y in sk["years"]], rnames, rmat, unit="%",
                         aria="Bitiş sebebi", w=C.W_HALF)
               + C.legend(rnames, extra_other=False),
               table(["Yıl"] + rnames,
                     [[y] + [C.tr(v, 1) for v in row]
                      for y, row in zip(sk["years"], rmat)],
                     numeric=(0, 1, 2, 3, 4)))
        + card("En çok yarıda bırakılan parçalar",
               "en az 12 kez çalınmış · ileri tuşu oranı",
               C.bar_rows(sk["abandoned"][:20], lambda x: x["rate"],
                          lambda x: x["name"],
                          sub=lambda x: f"{x['artist']} · {x['plays']} çalma, "
                                        f"{x['skips']} kez atlandı",
                          dec=1, top=100),
               table(["Parça", "Sanatçı", "Çalma", "Atlama", "Oran %"],
                     [(r["name"], r["artist"], C.tr(r["plays"]), C.tr(r["skips"]),
                       C.tr(r["rate"], 1)) for r in sk["abandoned"]],
                     numeric=(2, 3, 4)))
        + card("Atlıyorsun ama vazgeçmiyorsun",
               "hem çok atlanan hem çok çalınan parçalar",
               C.bar_rows(sk["stubborn"][:15], lambda x: x["skips"],
                          lambda x: x["name"],
                          sub=lambda x: f"{x['artist']} · {x['plays']} çalmanın "
                                        f"%{C.tr(x['rate'])}'i atlandı", dec=0),
               table(["Parça", "Sanatçı", "Çalma", "Atlama", "Oran %"],
                     [(r["name"], r["artist"], C.tr(r["plays"]), C.tr(r["skips"]),
                       C.tr(r["rate"], 1)) for r in sk["stubborn"]],
                     numeric=(2, 3, 4)))
        + "</div>"
        + '<p class="note">Spotify\'ın kendi <code>skipped</code> alanı kayıtların '
          'sadece %9,3\'ünde <code>true</code>, ama <code>reason_end = fwdbtn</code> '
          '%25,6\'sında. Yani o boolean gerçeği epey eksik anlatıyor; buradaki bütün '
          'atlama hesapları ileri tuşu sinyaline dayanıyor. Parça süresi veride hiç yok '
          '— her parçanın en uzun çalınma değeri süresi kabul edildi.</p>'
    )
    parts.append(section("birakma", "yarıda bırakma", "Bitirmediklerin",
                         "Wrapped'in asla göstermediği bölüm.", body))

    # ---------------------------------------------------------- 7. keşif
    dc = s["discovery"]
    bp = s["bump"]
    body = (
        '<div class="grid2">'
        + card("Yılda kaç yeni sanatçı", "ilk kez o yıl dinlenenler",
               C.columns(ylab, [r["new_artists"] for r in ys["rows"]],
                         unit="sanatçı", aria="Yeni sanatçı", w=C.W_HALF),
               table(["Yıl", "Yeni sanatçı", "O yılın toplam sanatçısı"],
                     [(r["year"], C.tr(r["new_artists"]), C.tr(r["artists"]))
                      for r in ys["rows"]], numeric=(0, 1, 2)))
        + card("Keşif mi, konfor mu",
               f"yeni tanışılan sanatçıların o yıldaki payı · % · {years[0]} hariç",
               C.lines(ylab[1:], [{"name": "Yeni sanatçıların payı",
                                   "values": [r["new_share"] for r in dc["rows"][1:]]}],
                       unit="%", dec=1, aria="Keşif payı", w=C.W_HALF),
               table(["Yıl", "Yeni (saat)", "Eski (saat)", "Yeni payı %"],
                     [(r["year"], C.tr(r["new_hours"], 1), C.tr(r["old_hours"], 1),
                       C.tr(r["new_share"], 1)) for r in dc["rows"]],
                     numeric=(0, 1, 2, 3))
               + f'<p class="note">{years[0]} arşivin ilk yılı, o yüzden tanımı gereği '
                 f'%100 yeni — grafiğe alınmadı, tabloda duruyor.</p>')
        + card("Zirvenin el değiştirmesi",
               "genel ilk 6 sanatçının her yıldaki sırası · logaritmik sıra ekseni",
               C.bump(bp["years"], bp["series"], aria="Sıralama değişimi", w=C.W_FULL,
                      height=380),
               table(["Sanatçı"] + [str(y) for y in bp["years"]],
                     [[x["name"]] + [str(r) if r else "—" for r in x["ranks"]]
                      for x in bp["series"]],
                     numeric=tuple(range(1, len(bp["years"]) + 1))), cls="full")
        + card(f"{s['longevity']['n_years']} yılın tamamında dinlenen parçalar",
               f"{C.tr(len(s['longevity']['evergreen']))} parça bu testi geçiyor",
               C.bar_rows(s["longevity"]["evergreen"][:20], lambda x: x["hours"],
                          lambda x: x["name"], sub=lambda x: x["artist"]),
               table(["Parça", "Sanatçı", "Saat"],
                     [(r["name"], r["artist"], C.tr(r["hours"], 1))
                      for r in s["longevity"]["evergreen"][:60]], numeric=(2,)))
        + card("Geri dönenler", "uzun süre bırakılıp sonra tekrar dinlenen sanatçılar",
               table(["Sanatçı", "Ara", "Dönüş", "Sonrasında"],
                     [(r["name"], f"{r['gap_days']} gün",
                       f"{r['left']} → {r['back']}",
                       f"{C.tr(r['plays_after'])} çalma") for r in s["comebacks"]],
                     numeric=(1, 3)))
        + "</div>"
        + f'<p class="note">{C.tr(dc["one_offs"])} sanatçı hayatında tam olarak bir kez '
          f'çalınmış — tüm sanatçıların %{C.tr(dc["one_off_share"], 1)}\'i. '
          f'Sıralama grafiğinde bir sanatçı o yıl hiç dinlenmemişse çizgi kopar, '
          f'uydurma bir değerle doldurulmaz.</p>'
    )
    parts.append(section("kesif", "keşif", "Yeni bir şey var mı",
                         "Bir arşivin en çok şey anlatan tarafı: ne zaman yeni şeyler "
                         "aradın, ne zaman bildiğine sığındın.", body))

    # ---------------------------------------------------------- 8. bağlılık
    ly = s["loyalty"]
    body = (
        '<div class="grid2">'
        + card("Dinleme ne kadar tek elde toplanmış", "Lorenz eğrisi",
               C.lorenz(ly["lorenz"], ly["gini"], aria="Lorenz eğrisi", w=C.W_HALF),
               table(["Sanatçıların payı %", "Dinlemenin payı %"],
                     [(C.tr(a, 1), C.tr(b, 1)) for a, b in ly["lorenz"][::10]],
                     numeric=(0, 1)))
        + card("İlk 10 ve ilk 50 sanatçının payı", "yıla göre · %",
               C.lines(ylab,
                       [{"name": "İlk 10", "values": [r["top10"] for r in ly["concentration"]]},
                        {"name": "İlk 50", "values": [r["top50"] for r in ly["concentration"]]}],
                       unit="%", dec=1, aria="Yoğunlaşma", w=C.W_HALF)
               + C.legend(["İlk 10", "İlk 50"]),
               table(["Yıl", "İlk 10 %", "İlk 50 %", "Sanatçı sayısı"],
                     [(r["year"], C.tr(r["top10"], 1), C.tr(r["top50"], 1),
                       C.tr(r["artists"])) for r in ly["concentration"]],
                     numeric=(0, 1, 2, 3)))
        + card("Hiç bırakmadıkların",
               f"{ly['n_years']} yılın en az {ly['n_years'] - 1}'inde dinlenen sanatçılar",
               C.bar_rows(ly["constant"][:20], lambda x: x["hours"],
                          lambda x: x["name"],
                          sub=lambda x: f"{x['years']} yıl"),
               table(["Sanatçı", "Yıl sayısı", "Saat"],
                     [(r["name"], r["years"], C.tr(r["hours"], 1))
                      for r in ly["constant"]], numeric=(1, 2)))
        + "</div>"
        + f'<p class="note">Gini {C.tr(ly["gini"], 3)}: 0 olsa {C.tr(o["artists"])} '
          f'sanatçıyı eşit dinlerdin, 1 olsa hepsi tek sanatçı olurdu. Uzun kuyruk '
          f'gerçek — arşivdeki sanatçıların büyük kısmı bir iki kez uğramış.</p>'
    )
    parts.append(section("baglilik", "bağlılık", "Kaç sanatçı yeter",
                         "Aynı soruyu üç biçimde: eğri, oran, isim.", body))

    # ---------------------------------------------------------- 9. saplantı
    ob = s["obsessions"]
    body = (
        '<div class="grid2">'
        + card("Bir günde en çok tekrarlanan parçalar", "tek gün · çalma sayısı",
               C.bar_rows(ob["day"][:15], lambda x: x["plays"],
                          lambda x: x["name"],
                          sub=lambda x: f"{x['artist']} · {x['when']}", dec=0),
               table(["Parça", "Sanatçı", "Tarih", "Çalma"],
                     [(r["name"], r["artist"], r["when"], r["plays"])
                      for r in ob["day"]], numeric=(3,)))
        + card("Bir haftada en çok tekrarlananlar", "tek hafta · çalma sayısı",
               C.bar_rows(ob["week"][:15], lambda x: x["plays"],
                          lambda x: x["name"],
                          sub=lambda x: f"{x['artist']} · {x['when']}", dec=0),
               table(["Parça", "Sanatçı", "Hafta", "Çalma"],
                     [(r["name"], r["artist"], r["when"], r["plays"])
                      for r in ob["week"]], numeric=(3,)))
        + "</div>"
    )
    parts.append(section("saplanti", "saplantı", "Tekrar, tekrar, tekrar",
                         "30 saniyeden uzun çalmalar sayıldı, yoksa aç-kapa yapılan "
                         "her deneme tekrar gibi görünürdü.", body))

    # ---------------------------------------------------------- 10. seans
    se = s["sessions"]
    shist_lbl = [f"{(i + 1) * 15}" if i % 2 == 0 else "" for i in range(12)] + ["180+"]
    body = (
        '<div class="grid2">'
        + card("Seans uzunlukları", "15 dakikalık kovalar · seans sayısı",
               C.columns(shist_lbl, se["hist"], unit="seans", aria="Seans dağılımı",
                         w=C.W_HALF),
               table(["Uzunluk", "Seans"],
                     [(f"{i * 15}–{(i + 1) * 15} dk" if i < 12 else "180 dk+",
                       C.tr(v)) for i, v in enumerate(se["hist"])], numeric=(1,)))
        + card("Yılda kaç seans", "30 dakikalık sessizlik seansı bitirir",
               C.columns(ylab, [se["per_year"].get(y, 0) for y in years],
                         unit="seans", aria="Yıllık seans", w=C.W_HALF),
               table(["Yıl", "Seans"],
                     [(y, C.tr(se["per_year"].get(y, 0))) for y in years],
                     numeric=(0, 1)))
        + card("En uzun 10 seans", "kesintisiz dinleme",
               table(["Başlangıç", "Süre (saat)", "Parça", "Açılış parçası",
                      "Baskın sanatçılar"],
                     [(r["date"], C.tr(r["hours"], 1), r["tracks"], r["opened"],
                       r["artists"]) for r in se["longest"]], numeric=(1, 2)),
               cls="full")
        + "</div>"
        + f'<p class="note">Toplam {C.tr(se["count"])} seans, ortanca uzunluk '
          f'{C.tr(se["median_min"])} dakika.</p>'
    )
    parts.append(section("seans", "seanslar", "Bir oturuşta",
                         "Aralarında 30 dakikadan fazla sessizlik olan çalmalar ayrı "
                         "seans sayıldı.", body))

    # ---------------------------------------------------------- 11. davranış
    bh = s["behaviour"]
    plats = bh["top_platforms"]
    pmat = []
    for y in bh["years"]:
        cy = bh["platform_year"][y]
        tot = sum(cy.values()) or 1
        row = [100 * cy.get(p, 0) / tot for p in plats]
        row.append(100 * sum(v for k, v in cy.items() if k not in plats) / tot)
        pmat.append(row)
    pnames = plats + ["Diğer"]
    body = (
        '<div class="grid2">'
        + card("Hangi cihazdan", "yıl içindeki payı · %",
               C.stacked([str(y) for y in bh["years"]], pnames, pmat, unit="%",
                         aria="Cihaz payı", w=C.W_HALF, other_last=True)
               + C.legend(plats, extra_other=True),
               table(["Yıl"] + pnames,
                     [[y] + [C.tr(v, 1) for v in row]
                      for y, row in zip(bh["years"], pmat)],
                     numeric=tuple(range(1, len(pnames) + 1))))
        + card("Cihaz toplamları", "tüm zamanlar · saat",
               C.bar_rows(bh["platform_total"], lambda x: x["hours"],
                          lambda x: x["name"]),
               table(["Cihaz", "Saat"],
                     [(r["name"], C.tr(r["hours"], 1)) for r in bh["platform_total"]],
                     numeric=(1,)))
        + card("Karıştır ve çevrimdışı", "kayıtların payı · %",
               C.lines(ylab,
                       [{"name": "Karıştır açık",
                         "values": [r["share"] for r in bh["shuffle"]]},
                        {"name": "Çevrimdışı",
                         "values": [r["share"] for r in bh["offline"]]}],
                       unit="%", dec=1, aria="Karıştır ve çevrimdışı", w=C.W_HALF)
               + C.legend(["Karıştır açık", "Çevrimdışı"]),
               table(["Yıl", "Karıştır %", "Çevrimdışı %"],
                     [(a["year"], C.tr(a["share"], 1), C.tr(b["share"], 1))
                      for a, b in zip(bh["shuffle"], bh["offline"])],
                     numeric=(0, 1, 2)))
        + "</div>"
        + f'<div class="tiles">'
          f'{tile("Gizli mod", C.tr(bh["incognito"]), "kayıt")}'
          f'{tile("Karıştır ortalaması", "%" + C.tr(sum(r["share"] for r in bh["shuffle"]) / len(bh["shuffle"]), 1))}'
          f'{tile("Cihaz ailesi", C.tr(len(bh["platform_total"])))}'
          f'</div>'
    )
    parts.append(section("davranis", "davranış", "Nasıl dinliyorsun",
                         "Cihaz alanı ham veride 46 farklı serbest metin — "
                         "<code>Android OS 8.1.0 API 27 (HUAWEI, SNE-LX1)</code> gibi. "
                         "Cihaz ailesine indirildi.", body))

    # ---------------------------------------------------------- 12. gece
    dp = s["dayparts"]
    body = (
        '<div class="grid2">'
        + card("Gecenin sanatçıları", "00:00–05:00 arası · saat",
               C.bar_rows(dp["night_artists"][:15], lambda x: x["hours"],
                          lambda x: x["name"]),
               table(["Sanatçı", "Saat"],
                     [(r["name"], C.tr(r["hours"], 1)) for r in dp["night_artists"]],
                     numeric=(1,)))
        + card("Güne başlarken", "her günün ilk parçası · kaç gün",
               C.bar_rows(dp["first_of_day"], lambda x: x["count"],
                          lambda x: x["name"], sub=lambda x: x["artist"], dec=0),
               table(["Parça", "Sanatçı", "Gün"],
                     [(r["name"], r["artist"], r["count"])
                      for r in dp["first_of_day"]], numeric=(2,)))
        + card("Günü kapatırken", "her günün son parçası · kaç gün",
               C.bar_rows(dp["last_of_day"], lambda x: x["count"],
                          lambda x: x["name"], sub=lambda x: x["artist"], dec=0),
               table(["Parça", "Sanatçı", "Gün"],
                     [(r["name"], r["artist"], r["count"])
                      for r in dp["last_of_day"]], numeric=(2,)))
        + "</div>"
        + f'<p class="note">Gece 00:00–05:00 arasında {C.tr(dp["night_hours"])} saat, '
          f'toplam dinlemenin %{C.tr(dp["night_share"], 1)}\'i. Bütün saatler '
          f'Europe/Istanbul yerel saatine çevrildi — ham veri UTC.</p>'
    )
    parts.append(section("gece", "gece", "Kimse bakmıyorken",
                         "Günün ilk ve son parçası, bir de gecenin kendine ait "
                         "listesi.", body))

    # ---------------------------------------------------------- 13. coğrafya
    co = s["countries"]
    body = card(
        "Nerede dinledin", "bağlantı ülkesi · ZZ = belirsiz / VPN",
        C.bar_rows([c for c in co if c["code"] != "TR"][:12],
                   lambda x: x["hours"], lambda x: x["code"],
                   sub=lambda x: f"{x['first']} – {x['last']}"),
        table(["Ülke", "Saat", "Kayıt", "İlk", "Son"],
              [(c["code"], C.tr(c["hours"], 2), C.tr(c["plays"]), c["first"], c["last"])
               for c in co], numeric=(1, 2)))
    body = f'<div class="grid2">{body}' + card(
        "Türkiye dışı toplam", "",
        f'<div class="tiles">'
        f'{tile("Ülke sayısı", C.tr(len(co)))}'
        f'{tile("TR dışı saat", C.tr(sum(c["hours"] for c in co if c["code"] not in ("TR", "ZZ")), 1))}'
        f'{tile("TR payı", "%" + C.tr(next(c["hours"] for c in co if c["code"] == "TR") / o["hours"] * 100, 1))}'
        f'</div>'
        f'<p class="note">Bu alan Spotify\'ın gördüğü bağlantı ülkesi, yani kabaca '
        f'nerede olduğun. Tek başına bir seyahat kaydı sayılmaz — VPN ve dolaşım da '
        f'buraya düşer — ama tarihler tutuyorsa iyi bir ipucu.</p>') + "</div>"
    parts.append(section("cografya", "coğrafya", "11 ülke",
                         "Arşivin en beklenmedik alanı: her kaydın bağlantı ülkesi "
                         "var.", body))

    # ---------------------------------------------------------- 14. rekorlar
    rec = s["records"]
    st = s["streaks"]
    body = (
        f'<div class="tiles">'
        f'{tile("En yoğun gün", C.tr(rec["best_day"]["hours"], 1) + " saat", rec["best_day"]["date"])}'
        f'{tile("O gün çalma", C.tr(rec["best_day"]["plays"]))}'
        f'{tile("En yoğun hafta", C.tr(rec["best_week"]["hours"], 1) + " saat", rec["best_week"]["week"] + " haftası")}'
        f'{tile("En uzun seri", f"{st["longest"]} gün", f"{st["longest_from"]} → {st["longest_to"]}")}'
        f'{tile("En uzun seans", C.tr(se["longest"][0]["hours"], 1) + " saat", se["longest"][0]["date"])}'
        f'{tile("Gizli mod", C.tr(bh["incognito"]) + " kayıt")}'
        f'</div>'
        f'<div class="grid2" style="margin-top:16px">'
        + card("En yoğun günün künyesi", rec["best_day"]["date"],
               f'<p class="quote">{C.tr(rec["best_day"]["hours"], 1)} saat, '
               f'{C.tr(rec["best_day"]["plays"])} çalma. Baskın sanatçılar: '
               f'{C.esc(rec["best_day"]["artists"])}.</p>')
        + card("En uzun sessizlikler", "Spotify\'ın hiç açılmadığı aralıklar",
               table(["Başlangıç", "Bitiş", "Gün"],
                     [(g["from"], g["to"], g["days"]) for g in st["silences"]],
                     numeric=(2,)))
        + "</div>"
    )
    parts.append(section("rekor", "rekorlar", "Uç noktalar",
                         "Ortalamalar bir arşivi anlatmaz; uçlar anlatır.", body))

    # ---------------------------------------------------------- footer
    parts.append(f"""
<footer>
  <p><b>unwrapped</b> — keşif raporu. {C.tr(len(d.files))} dosya,
  {C.tr(o['plays'])} kayıt işlendi, {C.tr(o['duplicates'])} yinelenen satır atıldı
  (Spotify dosyaları yıl sınırlarında üst üste biniyor).
  Saatler Europe/Istanbul yerel saatine çevrildi.</p>
  <p>Bu dosya tamamen kendi kendine yeter: ağ isteği, CDN, harici font yok.
  Veri hiçbir yere gönderilmedi. <code>ip_addr</code> alanı hiç okunmadı.</p>
  <p>Her grafiğin altında “Tabloyu göster” var — hiçbir değer yalnızca renge veya
  hover'a bağlı değil.</p>
</footer>
""")

    return (
        '<!doctype html><html lang="tr"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<title>unwrapped — dinleme keşif raporu</title>'
        f"<style>{CSS}</style></head><body>"
        f'<div class="wrap">{"".join(parts)}</div>'
        '<div id="tip" role="status" aria-live="polite"></div>'
        '<button class="themetoggle" type="button">Tema</button>'
        f"<script>{JS}</script></body></html>"
    )


def main() -> None:
    src = sys.argv[1] if len(sys.argv) > 1 else "."
    out = sys.argv[2] if len(sys.argv) > 2 else "unwrapped.html"
    data = spotify.load(src)
    computed = S.compute(data)
    html = render(data, computed)
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(html)
    print(f"{out}  ·  {len(html) / 1024:.0f} KB  ·  {len(data):,} kayıt")


if __name__ == "__main__":
    main()
