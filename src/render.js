/**
 * Raporun HTML'ini kurar.
 *
 * Saf: istatistik girer, metin çıkar. DOM'a ve worker'a dokunmaz, bu yüzden aynı
 * fonksiyon canlı sayfaya, statik çıktıya ve testlere hizmet eder.
 */

import * as C from './charts.js';
import { lang, months, num, pct, t, weekdays, weekdaysLong } from './i18n.js';

export const SECTION_IDS = ['temel', 'turler', 'zaman', 'ritim', 'takvim',
  'birakma', 'kesif', 'baglilik', 'saplanti', 'seans', 'davranis', 'gece',
  'cografya', 'rekor'];

/** Grafik geometrisi ekran sınıfına göre değişir. */
function metrics(narrow) {
  return narrow
    ? { full: C.W_NARROW, half: C.W_NARROW, mini: 168, transposeClock: true }
    : { full: C.W_FULL, half: C.W_HALF, mini: 250, transposeClock: false };
}

// ------------------------------------------------------------------ parçalar
function card(title, sub, body, table = '', cls = '') {
  return `<div class="card ${cls}"><h3>${C.esc(title)}</h3>`
    + (sub ? `<p class="sub">${C.esc(sub)}</p>` : '')
    + body
    + (table ? `<details><summary>${C.esc(t('ui.showTable'))}</summary>${table}</details>` : '')
    + '</div>';
}

function table(headers, rows, numeric = []) {
  const num2 = new Set(numeric);
  const th = headers
    .map((h, i) => `<th class="${num2.has(i) ? 'n' : ''}">${C.esc(h)}</th>`).join('');
  const body = rows.map((r) => `<tr>${r
    .map((v, i) => `<td class="${num2.has(i) ? 'n' : ''}">${C.esc(v)}</td>`)
    .join('')}</tr>`).join('');
  return `<div class="tbl-wrap"><table><thead><tr>${th}</tr></thead>`
    + `<tbody>${body}</tbody></table></div>`;
}

function tile(k, v, note = '') {
  return `<div class="tile"><span class="k">${C.esc(k)}</span>`
    + `<div class="v">${v}</div>`
    + (note ? `<span class="n">${C.esc(note)}</span>` : '') + '</div>';
}

function section(id, body) {
  return `<section id="${id}"><p class="kicker">${C.esc(t(`${id}.kicker`))}</p>`
    + `<h2>${C.esc(t(`${id}.title`, sectionVars[id] || {}))}</h2>`
    + `<p class="intro">${t(`${id}.intro`, sectionVars[id] || {})}</p>${body}</section>`;
}

const scroll = (svg) => `<div class="scroll">${svg}</div>`;
const grid = (...cards) => `<div class="grid2">${cards.join('')}</div>`;

/** Bölüm başlıklarına ve girişlerine giren değerler; her raporda yeniden kurulur. */
let sectionVars = {};

const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}`);
const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`;

// ------------------------------------------------------------------- rapor
export function renderReport(s, { narrow = false, filtered = false } = {}) {
  const m = metrics(narrow);
  const o = s.overview;
  const ys = s.yearly;
  const years = ys.years;
  const ylab = years.map(String);
  const H = t('units.hours');
  const emptyLabel = t('ui.noRows');
  const out = [];

  // Girişlerde kullanılacak gerçek değerler.
  const topArtist = s.tops.artists[0];
  const heaviest = ys.rows.reduce((a, b) => (b.hours > a.hours ? b : a), ys.rows[0]);
  const lightest = ys.rows.reduce((a, b) => (b.hours < a.hours ? b : a), ys.rows[0]);
  const topGenre = s.genres.allTime[0];
  const firstYearRow = ys.rows[0];
  const lastYearRow = ys.rows[ys.rows.length - 1];
  const rh = s.rhythms;
  const sk = s.skipping;
  const dp = s.dayparts;
  const co = s.countries;
  const home = co[0];
  const bh = s.behaviour;
  const shuffleAvg = bh.shuffle.length
    ? bh.shuffle.reduce((n, r) => n + r.share, 0) / bh.shuffle.length : 0;
  const topObsession = s.obsessions.day[0];

  sectionVars = {
    temel: { artist: topArtist ? topArtist.name : '—', hours: num(topArtist ? topArtist.hours : 0) },
    turler: topGenre
      ? { pct: num(topGenre.share), genre: topGenre.genre, n: s.genres.allTime.length }
      : {},
    zaman: {
      year: heaviest.year, hours: num(heaviest.hours),
      lowYear: lightest.year, lowHours: num(lightest.hours),
    },
    ritim: {
      hour: hourLabel(rh.peak),
      weekday: weekdaysLong()[rh.busiestDay],
      diff: num(Math.abs(rh.weekendDelta)),
      more: rh.weekendDelta >= 0 ? t('ritim.moreUp') : t('ritim.moreDown'),
    },
    takvim: {
      days: num(o.spanDays), active: num(o.activeDays),
      idle: num(o.spanDays - o.activeDays),
    },
    birakma: {
      n: sk.overallRate > 0 ? num(Math.round(100 / sk.overallRate)) : '—',
      pct: num(sk.quickShare),
    },
    kesif: {
      firstYear: firstYearRow.year, firstCount: num(firstYearRow.newArtists),
      lastYear: lastYearRow.year, lastCount: num(lastYearRow.newArtists),
    },
    baglilik: {
      half: num(s.loyalty.halfLifeArtists), total: num(s.loyalty.artistCount),
    },
    saplanti: topObsession
      ? { n: num(topObsession.plays), track: topObsession.name } : { n: '—', track: '—' },
    seans: {
      n: num(s.sessions.count), min: num(s.sessions.medianMin),
      longest: num(s.sessions.longest.length ? s.sessions.longest[0].hours : 0, 1),
    },
    davranis: {
      shuffle: num(shuffleAvg), device: bh.platformTotal[0] ? bh.platformTotal[0].name : '—',
    },
    gece: { hours: num(dp.nightHours), pct: num(dp.nightShare, 1) },
    cografya: {
      n: co.length,
      pct: num(home ? (100 * home.hours) / (o.hours || 1) : 0, 1),
      country: home ? home.code : '—',
    },
    rekor: {
      date: s.records.bestDay.date, hours: num(s.records.bestDay.hours, 1),
      plays: num(s.records.bestDay.plays),
    },
  };

  // ---------------------------------------------------------------- başlık
  out.push(`
<header>
  <p class="eyebrow">${C.esc(t('header.eyebrow'))}${filtered
    ? ` · ${C.esc(t('header.filtered'))}` : ''}</p>
  <h1 class="title">${C.esc(t('header.title', { days: num(o.spanDays) }))}<br>
    <em>${C.esc(t('header.titleEm'))}</em></h1>
  <p class="lede">${C.esc(t('header.lede', {
    plays: num(o.plays), first: o.first, last: o.last,
  }))}</p>
  <div class="hero"><b>${num(o.hours)}</b>
    <span>${C.esc(t('header.heroUnit', {
    days: num(o.daysEquiv, 1), minutes: num(o.dailyMinutes),
  }))}</span></div>
  <div class="tiles">
    ${tile(t('header.tilePlays'), num(o.plays), t('header.tilePlaysNote', { n: num(o.streams) }))}
    ${tile(t('header.tileArtists'), num(o.artists))}
    ${tile(t('header.tileTracks'), num(o.tracks), t('header.tileTracksNote', { n: num(o.albums) }))}
    ${tile(t('header.tileActive'), num(o.activeDays),
    t('header.tileActiveNote', { days: num(o.spanDays), pct: num(o.activeShare) }))}
    ${tile(t('header.tileStreak'), `${num(s.streaks.longest)} ${t('units.days')}`,
    `${s.streaks.longestFrom} → ${s.streaks.longestTo}`)}
    ${tile(t('header.tileSkip'), pct(sk.overallRate, 1),
    t('header.tileSkipNote', { n: num(sk.totalSkips) }))}
  </div>
</header>`);

  // -------------------------------------------------------------- 1 temel
  out.push(section('temel',
    grid(
      card(t('temel.artists'), t('temel.allSelection'),
        C.barRows(s.tops.artists.slice(0, 25), {
          value: (x) => x.hours,
          label: (x) => x.name,
          sub: (x) => t('units.plays') && `${num(x.plays)} ${t('units.plays')}`,
          action: (x) => ` data-artist="${x.id}" title="${C.esc(t('ui.filterByArtist'))}"`,
          emptyLabel,
        }),
        table([`#`, t('temel.thArtist'), t('temel.thHours'), t('temel.thPlays')],
          s.tops.artists.map((r, i) => [i + 1, r.name, num(r.hours, 1), num(r.plays)]),
          [0, 2, 3])),
      card(t('temel.tracks'), t('temel.allSelection'),
        C.barRows(s.tops.tracks.slice(0, 25), {
          value: (x) => x.hours,
          label: (x) => x.name,
          sub: (x) => `${x.artist} · ${num(x.plays)} ${t('units.plays')}`,
          emptyLabel,
        }),
        table([`#`, t('temel.thTrack'), t('temel.thArtist'), t('temel.thHours'),
          t('temel.thPlays')],
        s.tops.tracks.map((r, i) => [i + 1, r.name, r.artist, num(r.hours, 1),
          num(r.plays)]), [0, 3, 4])),
      card(t('temel.albums'), t('temel.allSelection'),
        C.barRows(s.tops.albums.slice(0, 25), {
          value: (x) => x.hours, label: (x) => x.name, sub: (x) => x.artist, emptyLabel,
        }),
        table([`#`, t('temel.thAlbum'), t('temel.thArtist'), t('temel.thHours')],
          s.tops.albums.map((r, i) => [i + 1, r.name, r.artist, num(r.hours, 1)]),
          [0, 3])),
      card(t('temel.albumDepth'), t('temel.albumDepthSub'),
        C.barRows(s.albumDepth.slice(0, 20), {
          value: (x) => x.tracks, label: (x) => x.name,
          sub: (x) => `${x.artist} · ${num(x.hours, 1)} ${H}`, dec: 0, emptyLabel,
        }),
        table([t('temel.thAlbum'), t('temel.thArtist'), t('temel.thDistinctTracks'),
          t('temel.thHours')],
        s.albumDepth.map((r) => [r.name, r.artist, r.tracks, num(r.hours, 1)]),
        [2, 3])),
      card(t('temel.champions'), t('temel.championsSub'), '',
        table([t('temel.thYear'), t('temel.thHours'), t('temel.thArtist'),
          t('temel.thTrack'), t('temel.thNewArtists')],
        ys.rows.map((r) => [r.year, num(r.hours), r.topArtist,
          `${r.topTrack} — ${r.topTrackArtist}`, num(r.newArtists)]), [0, 1, 4]),
        'full'),
    )));

  // ------------------------------------------------------------- 2 türler
  const gs = s.genres;
  if (gs.available && gs.allTime.length) {
    const gtop = gs.top;
    const shares = {};
    for (const g of gtop) {
      shares[g] = years.map((y) => {
        const cy = gs.byYear.get(y);
        let tot = 0;
        for (const [k, v] of cy) if (k !== gs.unlabelled) tot += v;
        return tot ? (100 * (cy.get(g) || 0)) / tot : 0;
      });
    }
    const smax = Math.max(...gtop.map((g) => Math.max(...shares[g])));
    const minis = gtop.map((g) => `<figure><figcaption><b>${C.esc(g)}</b>`
      + `<span>${pct(shares[g][shares[g].length - 1], 1)}</span></figcaption>`
      + C.miniArea(ylab, shares[g], { sharedMax: smax, dec: 1, aria: g, w: m.mini })
      + '</figure>').join('');

    out.push(section('turler',
      grid(
        card(t('turler.distribution'),
          t('turler.distributionSub', { pct: num(gs.coverage, 1) }),
          C.barRows(gs.allTime.slice(0, 14), {
            value: (x) => x.hours, label: (x) => x.genre,
            sub: (x) => pct(x.share, 1), emptyLabel,
          }),
          table([`#`, t('turler.thGenre'), t('temel.thHours'), t('turler.thShare')],
            gs.allTime.map((r, i) => [i + 1, r.genre, num(r.hours, 1), pct(r.share, 1)]),
            [0, 2, 3]), 'full'),
        card(t('turler.overYears'), t('turler.overYearsSub', { max: num(smax) }),
          `<div class="mini">${minis}</div>`,
          table([t('turler.thGenre'), ...ylab],
            gtop.map((g) => [g, ...shares[g].map((v) => num(v, 1))]),
            years.map((_, i) => i + 1)), 'full'),
      )
      + `<p class="note">${t('turler.coverageNote', { pct: num(gs.coverage, 1) })}</p>`));
  } else {
    sectionVars.turler = {};
    out.push(`<section id="turler"><p class="kicker">${C.esc(t('turler.kicker'))}</p>`
      + `<h2>${C.esc(t('turler.title'))}</h2>`
      + `<p class="intro">${C.esc(t('turler.introEmpty'))}</p>`
      + card(t('turler.missingTitle'), '',
        `<p class="quote">${t('turler.missingBody')}</p>`)
      + '</section>');
  }

  // -------------------------------------------------------------- 3 zaman
  const mon = s.monthly;
  const yearMarks = {};
  mon.forEach((x, i) => { if (x.month === 1) yearMarks[i] = String(x.year); });
  out.push(section('zaman',
    grid(
      card(t('zaman.yearly'), H,
        scroll(C.columns(ylab, ys.rows.map((r) => r.hours),
          { unit: H, aria: t('zaman.yearly'), w: m.full })),
        table([t('temel.thYear'), t('temel.thHours'), t('temel.thPlays'),
          t('temel.thArtist'), t('temel.thTrack')],
        ys.rows.map((r) => [r.year, num(r.hours), num(r.plays), num(r.artists),
          num(r.tracks)]), [0, 1, 2, 3, 4]), 'full'),
      card(t('zaman.monthly'), t('zaman.monthlySub', { n: mon.length }),
        scroll(C.area(mon.map((x) => x.label), mon.map((x) => x.hours),
          { unit: H, yearMarks, aria: t('zaman.monthly'), w: m.full })),
        table([t('zaman.thMonth'), t('temel.thHours')],
          mon.map((x) => [x.label, num(x.hours, 1)]), [1]), 'full'),
      card(t('zaman.cumulative'), t('zaman.cumulativeSub'),
        scroll(C.area(mon.map((x) => x.label), mon.map((x) => x.cumulative),
          { unit: H, yearMarks, aria: t('zaman.cumulative'), w: m.full, dec: 0 })),
        table([t('zaman.thMonth'), t('zaman.cumulative')],
          mon.map((x) => [x.label, num(x.cumulative, 1)]), [1]), 'full'),
    )));

  // -------------------------------------------------------------- 4 ritim
  const flatGrid = rh.grid.flat();
  const hmax = Math.max(...flatGrid);
  const hmin = Math.min(...flatGrid);
  const wd = weekdays();
  const clock = m.transposeClock
    ? C.heatmap(HOURS, wd, HOURS.map((_, h) => wd.map((__, k) => rh.grid[k][h])),
      { unit: H, aria: t('ritim.clockMobile'), cell: 30, rowW: 34 })
    : C.heatmap(wd, HOURS, rh.grid, { unit: H, aria: t('ritim.clock') });
  const driftMax = Math.max(...rh.yearHourShare.flat());

  out.push(section('ritim',
    card(m.transposeClock ? t('ritim.clockMobile') : t('ritim.clock'), t('ritim.clockSub'),
      scroll(clock) + C.seqLegend(hmin, hmax, H),
      table([t('ritim.thDay'), ...HOURS],
        wd.map((d, i) => [d, ...rh.grid[i].map((v) => num(v, 1))]),
        HOURS.map((_, i) => i + 1)), 'full')
    + card(t('ritim.hours'), t('ritim.hoursSub'),
      scroll(C.columns(HOURS, rh.hour, {
        unit: H, highlight: rh.peak, aria: t('ritim.hours'), height: 280, w: m.full,
      })),
      table([t('ritim.thHour'), t('temel.thHours')],
        rh.hour.map((v, i) => [hourLabel(i), num(v, 1)]), [1]), 'full')
    + card(t('ritim.drift'), t('ritim.driftSub'),
      scroll(C.heatmap(ylab, HOURS, rh.yearHourShare,
        { unit: '%', aria: t('ritim.drift'), cell: m.transposeClock ? 22 : 26 }))
      + C.seqLegend(0, driftMax, '%', 1),
      table([t('temel.thYear'), ...HOURS],
        ylab.map((y, i) => [y, ...rh.yearHourShare[i].map((v) => num(v, 1))]),
        HOURS.map((_, i) => i + 1)), 'full')
    + grid(
      card(t('ritim.weekendSplit'), t('ritim.weekendSplitSub'),
        C.lines(HOURS, [
          { name: t('ritim.weekday'), values: rh.weekdayHour },
          { name: t('ritim.weekend'), values: rh.weekendHour },
        ], { unit: H, dec: 1, aria: t('ritim.weekendSplit'), w: m.half })
        + C.legend([t('ritim.weekday'), t('ritim.weekend')]),
        table([t('ritim.thHour'), t('ritim.weekday'), t('ritim.weekend')],
          HOURS.map((_, i) => [hourLabel(i), num(rh.weekdayHour[i], 2),
            num(rh.weekendHour[i], 2)]), [1, 2])),
      card(t('ritim.weekdays'), H,
        C.columns(wd, rh.weekday,
          { unit: H, aria: t('ritim.weekdays'), height: 260, w: m.half }),
        table([t('ritim.thDay'), t('temel.thHours')],
          wd.map((d, i) => [d, num(rh.weekday[i], 1)]), [1])),
      card(t('ritim.months'), t('ritim.monthsSub'),
        C.columns(months(), rh.month,
          { unit: H, aria: t('ritim.months'), height: 260, w: m.half }),
        table([t('ritim.thMonth'), t('temel.thHours')],
          months().map((mo, i) => [mo, num(rh.month[i], 1)]), [1])),
    )));

  // ------------------------------------------------------------- 5 takvim
  const cal = s.calendar;
  out.push(section('takvim',
    card(t('takvim.calendar'), t('takvim.calendarSub'),
      scroll(C.calendarHeatmap(cal.days, cal.first, cal.last, {
        aria: t('takvim.calendar'), monthLabels: months(), hoursLabel: H,
        emptyLabel: t('units.noListening'),
      }))
      + C.quantileLegend(cal.days, H, t('takvim.quantileNote')),
      table([t('temel.thYear'), t('takvim.thActiveDays'), t('takvim.thTotalHours')],
        years.map((y) => {
          const keys = Object.keys(cal.days).filter((k) => k.startsWith(`${y}-`));
          return [y, num(keys.length), num(keys.reduce((n, k) => n + cal.days[k], 0))];
        }), [0, 1, 2]), 'full')));

  // ------------------------------------------------------------ 6 bırakma
  const compLabels = Array.from({ length: 20 },
    (_, i) => (i % 4 === 0 ? pct(i * 5) : ''));
  const bailLabels = Array.from({ length: 23 },
    (_, i) => (i % 4 === 0 ? `${i * 5}s` : '')).concat('115s+');
  const reasons = ['trackdone', 'fwdbtn', 'endplay', 'backbtn'];
  const reasonNames = [t('birakma.done'), t('birakma.fwd'), t('birakma.closed'),
    t('birakma.back')];
  const rmat = sk.years.map((y) => {
    const cy = sk.reasonYear.get(y);
    let tot = 0;
    for (const v of cy.values()) tot += v;
    return reasons.map((r) => (tot ? (100 * (cy.get(r) || 0)) / tot : 0));
  });
  const recordsUnit = t('units.records');

  out.push(section('birakma',
    grid(
      card(t('birakma.rateByYear'), '%',
        C.lines(ylab, [{
          name: t('birakma.byHourLine'), values: sk.rateByYear.map((r) => r.rate),
        }], { unit: '%', dec: 1, aria: t('birakma.rateByYear'), w: m.half }),
        table([t('temel.thYear'), t('birakma.thRate'), t('birakma.thTimes')],
          sk.rateByYear.map((r) => [r.year, num(r.rate, 1), num(r.skips)]), [0, 1, 2])),
      card(t('birakma.byHour'), t('birakma.byHourSub'),
        C.lines(HOURS, [{ name: t('birakma.byHourLine'), values: sk.byHour }],
          { unit: '%', dec: 1, aria: t('birakma.byHour'), w: m.half }),
        table([t('ritim.thHour'), t('birakma.thRate')],
          sk.byHour.map((v, i) => [hourLabel(i), num(v, 1)]), [1])),
      card(t('birakma.completion'), t('birakma.completionSub'),
        C.columns(compLabels, sk.completion, {
          unit: recordsUnit, aria: t('birakma.completion'), height: 260, w: m.half,
        }),
        table([t('birakma.thRatio'), t('units.records')],
          sk.completion.map((v, i) => [`${pct(i * 5)}–${pct((i + 1) * 5)}`, num(v)]),
          [1])),
      card(t('birakma.bail'), t('birakma.bailSub'),
        C.columns(bailLabels, sk.bail, {
          unit: recordsUnit, aria: t('birakma.bail'), height: 260, w: m.half,
          tipFor: (i) => (i < 23
            ? `${i * 5}–${(i + 1) * 5} s · ${num(sk.bail[i])} ${recordsUnit}`
            : `${t('birakma.andAfter', { n: 115 })} · ${num(sk.bail[23])} ${recordsUnit}`),
        }),
        table([t('birakma.thSecond'), t('units.records')],
          sk.bail.map((v, i) => [i < 23 ? `${i * 5}–${(i + 1) * 5} s`
            : t('birakma.andAfter', { n: 115 }), num(v)]), [1])),
      card(t('birakma.endReason'), t('birakma.endReasonSub'),
        C.stacked(sk.years.map(String), reasonNames, rmat,
          { unit: '%', aria: t('birakma.endReason'), w: m.half })
        + C.legend(reasonNames),
        table([t('temel.thYear'), ...reasonNames],
          sk.years.map((y, i) => [y, ...rmat[i].map((v) => num(v, 1))]),
          [0, 1, 2, 3, 4])),
      card(t('birakma.abandoned'), t('birakma.abandonedSub'),
        C.barRows(sk.abandoned.slice(0, 20), {
          value: (x) => x.rate, label: (x) => x.name,
          sub: (x) => `${x.artist} · ${num(x.plays)} ${t('units.plays')}`,
          dec: 1, top: 100, emptyLabel,
        }),
        table([t('temel.thTrack'), t('temel.thArtist'), t('temel.thPlays'),
          t('birakma.thSkips'), t('birakma.thRate')],
        sk.abandoned.map((r) => [r.name, r.artist, num(r.plays), num(r.skips),
          num(r.rate, 1)]), [2, 3, 4])),
      card(t('birakma.stubborn'), t('birakma.stubbornSub'),
        C.barRows(sk.stubborn.slice(0, 15), {
          value: (x) => x.skips, label: (x) => x.name,
          sub: (x) => `${x.artist} · ${pct(x.rate)} / ${num(x.plays)} ${t('units.plays')}`,
          dec: 0, emptyLabel,
        }),
        table([t('temel.thTrack'), t('temel.thArtist'), t('temel.thPlays'),
          t('birakma.thSkips'), t('birakma.thRate')],
        sk.stubborn.map((r) => [r.name, r.artist, num(r.plays), num(r.skips),
          num(r.rate, 1)]), [2, 3, 4])),
    )
    + `<p class="note">${t('birakma.note')}</p>`));

  // -------------------------------------------------------------- 7 keşif
  const dc = s.discovery;
  const rm = s.rankMovement;
  out.push(section('kesif',
    grid(
      card(t('kesif.newArtists'), t('kesif.newArtistsSub'),
        C.columns(ylab, ys.rows.map((r) => r.newArtists),
          { unit: t('units.artists'), aria: t('kesif.newArtists'), w: m.half }),
        table([t('temel.thYear'), t('temel.thNewArtists'), t('kesif.thArtistCount')],
          ys.rows.map((r) => [r.year, num(r.newArtists), num(r.artists)]), [0, 1, 2])),
      card(t('kesif.share'), t('kesif.shareSub', { year: years[0] }),
        C.lines(ylab.slice(1), [{
          name: t('kesif.share'), values: dc.rows.slice(1).map((r) => r.newShare),
        }], { unit: '%', dec: 1, aria: t('kesif.share'), w: m.half }),
        table([t('temel.thYear'), t('kesif.thNew'), t('kesif.thOld'),
          t('kesif.thNewShare')],
        dc.rows.map((r) => [r.year, num(r.newHours, 1), num(r.oldHours, 1),
          num(r.newShare, 1)]), [0, 1, 2, 3])
        + `<p class="note">${C.esc(t('kesif.shareNote', { year: years[0] }))}</p>`),
      card(t('kesif.ranks'), t('kesif.ranksSub'),
        scroll(C.bumpChart(rm.years, rm.series,
          { aria: t('kesif.ranks'), w: m.full })),
        table([t('temel.thArtist'), ...rm.years.map(String)],
          rm.series.map((x) => [x.name, ...x.ranks.map((r) => (r ? String(r) : '—'))]),
          rm.years.map((_, i) => i + 1)), 'full'),
      card(t('kesif.evergreen', { n: s.longevity.nYears }),
        t('kesif.evergreenSub', { n: num(s.longevity.evergreen.length) }),
        C.barRows(s.longevity.evergreen.slice(0, 20), {
          value: (x) => x.hours, label: (x) => x.name, sub: (x) => x.artist, emptyLabel,
        }),
        table([t('temel.thTrack'), t('temel.thArtist'), t('temel.thHours')],
          s.longevity.evergreen.slice(0, 60)
            .map((r) => [r.name, r.artist, num(r.hours, 1)]), [2])),
      card(t('kesif.comebacks'), t('kesif.comebacksSub'), '',
        table([t('temel.thArtist'), t('kesif.thGap'), t('kesif.thReturn'),
          t('kesif.thAfter')],
        s.comebacks.map((r) => [r.name, `${r.gapDays} ${t('units.days')}`,
          `${r.left} → ${r.back}`, num(r.playsAfter)]), [1, 3])),
    )
    + `<p class="note">${C.esc(t('kesif.oneOffs', {
      n: num(dc.oneOffs), pct: num(dc.oneOffShare, 1),
    }))}</p>`));

  // ----------------------------------------------------------- 8 bağlılık
  const ly = s.loyalty;
  out.push(section('baglilik',
    grid(
      card(t('baglilik.lorenz'), t('baglilik.lorenzSub'),
        C.lorenz(ly.lorenz, ly.gini, {
          aria: t('baglilik.lorenz'), w: m.half,
          equalLabel: t('baglilik.equal'), axisLabel: t('baglilik.lorenzAxis'),
        }),
        table([t('baglilik.thArtistShare'), t('baglilik.thListenShare')],
          ly.lorenz.filter((_, i) => i % 10 === 0)
            .map(([a, b]) => [num(a, 1), num(b, 1)]), [0, 1])),
      card(t('baglilik.concentration'), t('baglilik.concentrationSub'),
        C.lines(ylab, [
          { name: t('baglilik.top10'), values: ly.concentration.map((r) => r.top10) },
          { name: t('baglilik.top50'), values: ly.concentration.map((r) => r.top50) },
        ], { unit: '%', dec: 1, aria: t('baglilik.concentration'), w: m.half })
        + C.legend([t('baglilik.top10'), t('baglilik.top50')]),
        table([t('temel.thYear'), t('baglilik.top10'), t('baglilik.top50'),
          t('temel.thArtist')],
        ly.concentration.map((r) => [r.year, num(r.top10, 1), num(r.top50, 1),
          num(r.artists)]), [0, 1, 2, 3])),
      card(t('baglilik.constant'),
        t('baglilik.constantSub', { n: ly.nYears, m: Math.max(ly.nYears - 1, 1) }),
        C.barRows(ly.constant.slice(0, 20), {
          value: (x) => x.hours, label: (x) => x.name,
          sub: (x) => `${x.years} ${t('kesif.thYearCount').toLowerCase()}`, emptyLabel,
        }),
        table([t('temel.thArtist'), t('kesif.thYearCount'), t('temel.thHours')],
          ly.constant.map((r) => [r.name, r.years, num(r.hours, 1)]), [1, 2])),
    )
    + `<p class="note">${C.esc(t('baglilik.giniNote', { n: num(ly.gini, 3) }))}</p>`));

  // ---------------------------------------------------------- 9 saplantı
  const ob = s.obsessions;
  out.push(section('saplanti',
    grid(
      card(t('saplanti.perDay'), t('saplanti.perDaySub'),
        C.barRows(ob.day.slice(0, 15), {
          value: (x) => x.plays, label: (x) => x.name,
          sub: (x) => `${x.artist} · ${x.when}`, dec: 0, emptyLabel,
        }),
        table([t('temel.thTrack'), t('temel.thArtist'), t('saplanti.thDate'),
          t('temel.thPlays')],
        ob.day.map((r) => [r.name, r.artist, r.when, r.plays]), [3])),
      card(t('saplanti.perWeek'), t('saplanti.perWeekSub'),
        C.barRows(ob.week.slice(0, 15), {
          value: (x) => x.plays, label: (x) => x.name,
          sub: (x) => `${x.artist} · ${x.when}`, dec: 0, emptyLabel,
        }),
        table([t('temel.thTrack'), t('temel.thArtist'), t('saplanti.thWeek'),
          t('temel.thPlays')],
        ob.week.map((r) => [r.name, r.artist, r.when, r.plays]), [3])),
    )
    + `<p class="note">${C.esc(t('saplanti.note'))}</p>`));

  // ------------------------------------------------------------ 10 seans
  const se = s.sessions;
  const sessLabels = Array.from({ length: 12 },
    (_, i) => (i % 2 === 0 ? String((i + 1) * 15) : '')).concat('180+');
  out.push(section('seans',
    grid(
      card(t('seans.lengths'), t('seans.lengthsSub'),
        C.columns(sessLabels, se.hist,
          { unit: t('units.sessions'), aria: t('seans.lengths'), w: m.half }),
        table([t('birakma.thLength'), t('seans.thSessions')],
          se.hist.map((v, i) => [i < 12 ? `${i * 15}–${(i + 1) * 15} ${lang() === 'tr' ? 'dk' : 'min'}`
            : `180 ${lang() === 'tr' ? 'dk' : 'min'}+`, num(v)]), [1])),
      card(t('seans.perYear'), t('seans.perYearSub'),
        C.columns(ylab, years.map((y) => se.perYear.get(y) || 0),
          { unit: t('units.sessions'), aria: t('seans.perYear'), w: m.half }),
        table([t('temel.thYear'), t('seans.thSessions')],
          years.map((y) => [y, num(se.perYear.get(y) || 0)]), [0, 1])),
      card(t('seans.longest'), t('seans.longestSub'), '',
        table([t('seans.thStart'), t('seans.thDuration'), t('temel.thTrack'),
          t('seans.thOpened'), t('seans.thDominant')],
        se.longest.map((r) => [r.date, num(r.hours, 1), r.tracks, r.opened,
          r.artists]), [1, 2]), 'full'),
    )));

  // --------------------------------------------------------- 11 davranış
  const plats = bh.topPlatforms;
  const otherLabel = t('davranis.other');
  const pnames = [...plats, otherLabel];
  const pmat = bh.years.map((y) => {
    const cy = bh.platformYear.get(y);
    let tot = 0;
    for (const v of cy.values()) tot += v;
    const row = plats.map((p) => (tot ? (100 * (cy.get(p) || 0)) / tot : 0));
    let rest = 0;
    for (const [k, v] of cy) if (!plats.includes(k)) rest += v;
    row.push(tot ? (100 * rest) / tot : 0);
    return row;
  });
  out.push(section('davranis',
    grid(
      card(t('davranis.byDevice'), t('davranis.byDeviceSub'),
        C.stacked(bh.years.map(String), pnames, pmat, {
          unit: '%', aria: t('davranis.byDevice'), w: m.half, otherLast: true,
        }) + C.legend(plats, { extraOther: true, otherLabel }),
        table([t('temel.thYear'), ...pnames],
          bh.years.map((y, i) => [y, ...pmat[i].map((v) => num(v, 1))]),
          pnames.map((_, i) => i + 1))),
      card(t('davranis.deviceTotals'), t('davranis.deviceTotalsSub'),
        C.barRows(bh.platformTotal, {
          value: (x) => x.hours, label: (x) => x.name, emptyLabel,
        }),
        table([t('davranis.thDevice'), t('temel.thHours')],
          bh.platformTotal.map((r) => [r.name, num(r.hours, 1)]), [1])),
      card(t('davranis.shuffleOffline'), t('davranis.shuffleOfflineSub'),
        C.lines(ylab, [
          { name: t('davranis.shuffleOn'), values: bh.shuffle.map((r) => r.share) },
          { name: t('davranis.offline'), values: bh.offline.map((r) => r.share) },
        ], { unit: '%', dec: 1, aria: t('davranis.shuffleOffline'), w: m.half })
        + C.legend([t('davranis.shuffleOn'), t('davranis.offline')]),
        table([t('temel.thYear'), t('davranis.thShuffle'), t('davranis.thOffline')],
          bh.shuffle.map((r, i) => [r.year, num(r.share, 1),
            num(bh.offline[i].share, 1)]), [0, 1, 2])),
    )
    + `<div class="tiles">${tile(t('davranis.tileIncognito'), num(bh.incognito),
      t('units.records'))}`
    + `${tile(t('davranis.tileShuffleAvg'), pct(shuffleAvg, 1))}`
    + `${tile(t('davranis.tileDeviceCount'), num(bh.platformTotal.length))}</div>`));

  // -------------------------------------------------------------- 12 gece
  out.push(section('gece',
    grid(
      card(t('gece.nightArtists'), t('gece.nightArtistsSub'),
        C.barRows(dp.nightArtists.slice(0, 15), {
          value: (x) => x.hours, label: (x) => x.name, emptyLabel,
        }),
        table([t('temel.thArtist'), t('temel.thHours')],
          dp.nightArtists.map((r) => [r.name, num(r.hours, 1)]), [1])),
      card(t('gece.firstOfDay'), t('gece.firstOfDaySub'),
        C.barRows(dp.firstOfDay, {
          value: (x) => x.count, label: (x) => x.name, sub: (x) => x.artist,
          dec: 0, emptyLabel,
        }),
        table([t('temel.thTrack'), t('temel.thArtist'), t('gece.thDays')],
          dp.firstOfDay.map((r) => [r.name, r.artist, r.count]), [2])),
      card(t('gece.lastOfDay'), t('gece.lastOfDaySub'),
        C.barRows(dp.lastOfDay, {
          value: (x) => x.count, label: (x) => x.name, sub: (x) => x.artist,
          dec: 0, emptyLabel,
        }),
        table([t('temel.thTrack'), t('temel.thArtist'), t('gece.thDays')],
          dp.lastOfDay.map((r) => [r.name, r.artist, r.count]), [2])),
    )
    + `<p class="note">${t('gece.note', { zone: s.meta.timeZone })}</p>`));

  // ---------------------------------------------------------- 13 coğrafya
  const abroad = co.filter((c) => c !== home && c.code !== 'ZZ');
  out.push(section('cografya',
    grid(
      card(t('cografya.abroad'), t('cografya.abroadSub'),
        C.barRows(abroad.slice(0, 12), {
          value: (x) => x.hours, label: (x) => x.code,
          sub: (x) => `${x.first} – ${x.last}`, dec: 2, emptyLabel,
        }),
        table([t('cografya.thCountry'), t('temel.thHours'), t('temel.thPlays'),
          t('cografya.thFirst'), t('cografya.thLast')],
        co.map((c) => [c.code, num(c.hours, 2), num(c.plays), c.first, c.last]),
        [1, 2])),
      card(t('cografya.summary'), '',
        `<div class="tiles">${tile(t('cografya.tileCountries'), num(co.length))}`
        + `${tile(t('cografya.tileHome'), home ? home.code : '—',
          home ? pct((100 * home.hours) / (o.hours || 1), 1) : '')}`
        + `${tile(t('cografya.tileAbroad'),
          num(abroad.reduce((n, c) => n + c.hours, 0), 1), H)}</div>`
        + `<p class="note">${t('cografya.note')}</p>`),
    )));

  // ---------------------------------------------------------- 14 rekorlar
  const rec = s.records;
  const st = s.streaks;
  out.push(section('rekor',
    `<div class="tiles">`
    + tile(t('rekor.tileBestDay'), `${num(rec.bestDay.hours, 1)} ${H}`, rec.bestDay.date)
    + tile(t('rekor.tileBestDayPlays'), num(rec.bestDay.plays))
    + tile(t('rekor.tileBestWeek'), `${num(rec.bestWeek.hours, 1)} ${H}`,
      t('rekor.weekOf', { date: rec.bestWeek.week }))
    + tile(t('rekor.tileStreak'), `${num(st.longest)} ${t('units.days')}`,
      `${st.longestFrom} → ${st.longestTo}`)
    + tile(t('rekor.tileLongestSession'), se.longest.length
      ? `${num(se.longest[0].hours, 1)} ${H}` : '—',
    se.longest.length ? se.longest[0].date : '')
    + tile(t('rekor.tileIncognito'), `${num(bh.incognito)} ${t('units.records')}`)
    + '</div>'
    + '<div class="grid2" style="margin-top:16px">'
    + card(t('rekor.dayDetail'), rec.bestDay.date,
      `<p class="quote">${C.esc(t('rekor.dayDetailBody', {
        hours: num(rec.bestDay.hours, 1), plays: num(rec.bestDay.plays),
        artists: rec.bestDay.artists,
      }))}</p>`)
    + card(t('rekor.silences'), t('rekor.silencesSub'), '',
      table([t('seans.thStart'), t('rekor.thEnd'), t('units.days')],
        st.silences.map((g) => [g.from, g.to, g.days]), [2]))
    + '</div>'));

  // ------------------------------------------------------------- altlık
  out.push(`
<footer>
  <p><b>unwrapped</b> — ${C.esc(t('footer.files', {
    files: num(s.meta.files.length), plays: num(o.plays),
  }))}${s.meta.duplicates
    ? `, ${C.esc(t('footer.duplicates', { n: num(s.meta.duplicates) }))}` : ''}.
  ${t('footer.zone', { zone: C.esc(s.meta.timeZone) })}</p>
  <p>${t('footer.privacy')}</p>
  <p>${t('footer.tables')}</p>
</footer>`);

  return out.join('');
}

export function renderNav() {
  return `<nav class="sections"><ul>${SECTION_IDS
    .map((id) => `<li><a href="#${id}">${C.esc(t(`nav.${id}`))}</a></li>`)
    .join('')}</ul></nav>`;
}
