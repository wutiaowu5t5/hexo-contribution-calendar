/*
 * hexo-contribution-calendar — pure logic (no DOM, no globals)
 *
 * UMD: `module.exports` under Node (unit tests), `window.CCalCore` in the browser.
 * Everything here is deterministic: dates are 'YYYY-MM-DD' strings and "today"
 * is passed in, so the tests never depend on the machine clock or timezone.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CCalCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function parseParts(str) {
    var p = String(str).split('-');
    return { y: Number(p[0]), m: Number(p[1]), d: Number(p[2]) };
  }
  function fmtDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function toDate(str) {
    var p = parseParts(str);
    return new Date(p.y, p.m - 1, p.d);
  }
  function dowOf(str) { return toDate(str).getDay(); }
  function addDays(str, n) {
    var d = toDate(str);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }
  function isDate(str) { return /^\d{4}-\d{2}-\d{2}$/.test(String(str || '')); }

  // "today" in the configured timezone (empty = the machine's local time)
  function todayIn(tz) {
    if (tz) {
      try {
        var parts = new Intl.DateTimeFormat('en-US', {
          timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'
        }).formatToParts(new Date());
        var out = {};
        parts.forEach(function (p) { out[p.type] = p.value; });
        if (out.year && out.month && out.day) return out.year + '-' + out.month + '-' + out.day;
      } catch (e) { /* invalid timezone → fall through to local */ }
    }
    return fmtDate(new Date());
  }

  // ---------- weeks ----------
  function buildWeeks(days, weekStart) {
    var offset = (dowOf(days[0].date) - (weekStart === 1 ? 1 : 0) + 7) % 7;
    var weeks = [], col = [];
    for (var i = 0; i < offset; i++) col.push(null);
    for (var k = 0; k < days.length; k++) {
      col.push(days[k]);
      if (col.length === 7) { weeks.push(col); col = []; }
    }
    if (col.length) {
      while (col.length < 7) col.push(null);
      weeks.push(col);
    }
    return weeks;
  }

  function weekStartOf(dateStr, weekStart) {
    var ws = weekStart === 1 ? 1 : 0;
    var diff = (dowOf(dateStr) - ws + 7) % 7;
    return addDays(dateStr, -diff);
  }

  function sumRange(days, from, to) {
    var s = 0;
    for (var i = from; i < to; i++) s += days[i].count || 0;
    return s;
  }

  function sumBetween(days, covered, from, to) {
    var s = 0;
    for (var i = 0; i < covered; i++) {
      var d = days[i].date;
      if (d >= from && d <= to) s += days[i].count || 0;
    }
    return s;
  }

  // ---------- stats ----------
  // year === null → rolling 12-month window; otherwise a calendar year.
  // A named year can contain future dates (full-year API payloads), so every
  // figure is measured up to `today`, never past it.
  function computeStats(days, year, opts) {
    opts = opts || {};
    var today = opts.today || fmtDate(new Date());
    var weekStart = opts.weekStart === 1 ? 1 : 0;
    var n = days.length;
    var currentYear = Number(today.slice(0, 4));
    var isPastYear = year !== null && year < currentYear;
    var includesToday = year === null || year === currentYear;

    var end = n - 1;
    if (includesToday) {
      while (end >= 0 && days[end].date > today) end--;
    }
    var covered = Math.max(0, end + 1);

    var total = 0, best = null, lastCommit = null;
    var byDow = [0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < covered; i++) {
      var d = days[i], c = d.count || 0;
      total += c;
      if (!best || c > best.count) best = { date: d.date, count: c };
      if (c > 0) lastCommit = { date: d.date, count: c };
      byDow[dowOf(d.date)] += c;
    }
    var last30Start = Math.max(0, covered - 30);
    var last7Start = Math.max(0, covered - 7);
    var last30 = sumRange(days, last30Start, covered);
    var last7 = sumRange(days, last7Start, covered);

    // longest streak
    var longest = { len: 0, from: '', to: '' };
    var start = -1;
    for (var k = 0; k < covered; k++) {
      if ((days[k].count || 0) > 0) {
        if (start < 0) start = k;
        var len = k - start + 1;
        if (len > longest.len) longest = { len: len, from: days[start].date, to: days[k].date };
      } else start = -1;
    }

    // current streak — from the last covered day; a zero "today" does not break it
    var cur = end;
    if (includesToday && cur >= 0 && !(days[cur].count > 0)) cur--;
    var curStart = cur;
    while (curStart >= 0 && (days[curStart].count || 0) > 0) curStart--;
    var current = cur > curStart
      ? { len: cur - curStart, from: days[curStart + 1].date, to: days[cur].date }
      : { len: 0, from: '', to: '' };

    // top weekday + weekday/weekend split
    var topDow = 0;
    for (var w = 1; w < 7; w++) if (byDow[w] > byDow[topDow]) topDow = w;
    var weekdaySum = 0, weekendSum = 0;
    for (var v = 0; v < 7; v++) {
      if (v === 0 || v === 6) weekendSum += byDow[v];
      else weekdaySum += byDow[v];
    }

    // this week / this month (calendar week / month containing the last covered day)
    var lastDate = covered ? days[covered - 1].date : today;
    var wkFrom = weekStartOf(lastDate, weekStart);
    var monthKey = lastDate.slice(0, 7);
    var thisWeek = { from: wkFrom, to: lastDate, sum: sumBetween(days, covered, wkFrom, lastDate) };
    var thisMonth = { from: monthKey + '-01', to: lastDate, sum: sumBetween(days, covered, monthKey + '-01', lastDate), month: Number(monthKey.slice(5, 7)) - 1 };

    return {
      year: year,
      isPastYear: isPastYear,
      total: total,
      last30: last30,
      last7: last7,
      thisWeek: thisWeek.sum,
      thisWeekFrom: thisWeek.from,
      thisWeekTo: thisWeek.to,
      thisMonth: thisMonth.sum,
      thisMonthMonth: thisMonth.month,
      thisMonthFrom: thisMonth.from,
      current: current,
      longest: longest,
      best: best && best.count ? best : null,
      lastCommit: lastCommit,
      topWeekday: { dow: topDow, count: byDow[topDow] },
      weekdayDist: byDow,
      ratio: { weekday: weekdaySum, weekend: weekendSum },
      avgPerDay: covered ? total / covered : 0,
      first: days[0] ? days[0].date : '',
      last: covered ? days[covered - 1].date : '',
      last30From: days[last30Start] ? days[last30Start].date : '',
      last7From: days[last7Start] ? days[last7Start].date : '',
      covered: covered,
      days: n
    };
  }

  // level 0..4. thresholds (4 ascending counts) win over the API's level and
  // over the relative-to-max ratio.
  function levelOf(day, max, thresholds) {
    if (!day || !day.count) return 0;
    if (thresholds && thresholds.length === 4) {
      var lvl = 1;
      for (var i = 0; i < 4; i++) if (day.count >= thresholds[i]) lvl = i + 1;
      return lvl;
    }
    if (typeof day.level === 'number' && day.level > 0) return Math.min(4, day.level);
    var ratio = max > 0 ? day.count / max : 0;
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.5) return 2;
    if (ratio <= 0.75) return 3;
    return 4;
  }

  // monthly buckets for the bar view (chronological)
  function monthGroups(days, covered) {
    var groups = [], index = {};
    var stop = covered === undefined ? days.length : covered;
    for (var i = 0; i < stop; i++) {
      var d = parseParts(days[i].date);
      var key = d.y + '-' + d.m;
      if (!(key in index)) {
        index[key] = groups.length;
        groups.push({ month: d.m - 1, year: d.y, sum: 0 });
      }
      groups[index[key]].sum += days[i].count || 0;
    }
    return groups;
  }

  // weekday distribution (7 buckets, Sunday first), for the "weekday" view
  function weekdayDist(days, covered) {
    var out = [0, 0, 0, 0, 0, 0, 0];
    var stop = covered === undefined ? days.length : covered;
    for (var i = 0; i < stop; i++) out[dowOf(days[i].date)] += days[i].count || 0;
    return out;
  }

  // year-over-year: named year vs the year before; rolling window → year to
  // date vs the same calendar window last year.
  function yoyCompare(days, year, prevDays, today) {
    if (!prevDays || !prevDays.length) return null;
    today = today || fmtDate(new Date());
    var currentYear = Number(today.slice(0, 4));
    var s;
    if (year !== null) {
      s = computeStats(days, year, { today: today });
      var p = computeStats(prevDays, year - 1, { today: today });
      return yoy(s.total, p.total);
    }
    s = computeStats(days, null, { today: today });
    var cur = 0;
    for (var i = 0; i < s.covered; i++) {
      if (days[i].date.slice(0, 4) === String(currentYear)) cur += days[i].count || 0;
    }
    var mmdd = today.slice(5);
    var prevYear = currentYear - 1;
    if (mmdd === '02-29' && !isLeap(prevYear)) mmdd = '02-28';
    var cut = prevYear + '-' + mmdd;
    var prev = 0;
    for (var k = 0; k < prevDays.length; k++) {
      if (prevDays[k].date.slice(0, 4) === String(prevYear) && prevDays[k].date <= cut) prev += prevDays[k].count || 0;
    }
    return yoy(cur, prev);
  }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function yoy(cur, prev) {
    var pct = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;
    return { cur: cur, prev: prev, pct: pct, diff: cur - prev };
  }

  function goalProgress(total, goal) {
    if (!(goal > 0)) return null;
    var pct = Math.round((total / goal) * 100);
    return { total: total, goal: goal, pct: pct, remaining: Math.max(0, goal - total), done: total >= goal };
  }

  // ---------- stat tiles ----------
  // Same tile count in every mode + short single-line hints: the card must not
  // change height when switching years.
  function buildStatItems(st, cfg, t, ctx) {
    ctx = ctx || {};
    var months = ctx.months || [];
    var weekdays = ctx.weekdays || [];
    var firstDate = st.first;
    var lastDate = st.last;
    var yearMode = st.year !== null;
    var pastYear = st.isPastYear;
    var items = [];
    var num = ctx.num || function (v) { return String(v); };
    var intFmt = function (v) { return num(Math.round(v)); };
    var perDayFmt = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
    var unitDays = function (n) { var u = t('units.days'); return typeof u === 'function' ? u(n) : u; };
    var unitTimes = function (n) { var u = t('units.times'); return typeof u === 'function' ? u(n) : u; };

    (cfg.stats.items || []).forEach(function (key) {
      var item = null;
      if (key === 'total') {
        item = {
          key: key,
          label: yearMode ? t('stats.totalYear', { year: st.year }) : t('stats.total'),
          n: st.total,
          fmt: intFmt,
          hint: yearMode ? t('hints.coveredDays', { n: num(st.covered) }) : t('hints.months12'),
          title: st.first + ' → ' + st.last,
          focus: { type: 'range', from: firstDate, to: lastDate }
        };
      } else if (key === 'last30' || key === 'last7') {
        var span = key === 'last30' ? 30 : 7;
        var from = (key === 'last30' ? st.last30From : st.last7From) || firstDate;
        var value = key === 'last30' ? st.last30 : st.last7;
        item = {
          key: key,
          label: pastYear ? t(key === 'last30' ? 'stats.last30_year' : 'stats.last7_year') : t(key === 'last30' ? 'stats.last30' : 'stats.last7'),
          n: value,
          fmt: intFmt,
          hint: t('hints.perDay', { v: (value / span).toFixed(1) }),
          focus: { type: 'range', from: from, to: lastDate }
        };
      } else if (key === 'this_week') {
        var days7 = 7;
        item = {
          key: key,
          label: yearMode ? t('stats.this_week_year') : t('stats.this_week'),
          n: st.thisWeek,
          fmt: intFmt,
          hint: t('hints.perDay', { v: (st.thisWeek / days7).toFixed(1) }),
          focus: { type: 'range', from: st.thisWeekFrom, to: st.thisWeekTo }
        };
      } else if (key === 'this_month') {
        var monthName = months[st.thisMonthMonth] || '';
        item = {
          key: key,
          label: yearMode ? t('stats.this_month_year') : t('stats.this_month'),
          n: st.thisMonth,
          fmt: intFmt,
          hint: monthName,
          focus: { type: 'range', from: st.thisMonthFrom, to: lastDate }
        };
      } else if (key === 'current_streak') {
        var cur = st.current;
        item = {
          key: key,
          label: (pastYear && st.year !== null) ? t('stats.current_streak_year') : t('stats.current_streak'),
          n: cur.len,
          fmt: intFmt,
          unit: unitDays,
          hint: cur.len ? (pastYear ? t('hints.until', { d: cur.to.replace(/-/g, '.') }) : t('hints.keepGoing')) : (pastYear ? t('hints.none') : t('hints.idleToday')),
          focus: cur.len ? { type: 'range', from: cur.from, to: cur.to } : null
        };
      } else if (key === 'longest_streak') {
        var lg = st.longest;
        item = {
          key: key,
          label: t('stats.longest_streak'),
          n: lg.len,
          fmt: intFmt,
          unit: unitDays,
          hint: lg.len ? t('hints.until', { d: lg.to.replace(/-/g, '.') }) : t('hints.none'),
          focus: lg.len ? { type: 'range', from: lg.from, to: lg.to } : null
        };
      } else if (key === 'best_day') {
        item = {
          key: key,
          label: t('stats.best_day'),
          n: st.best ? st.best.count : null,
          text: st.best ? null : '—',
          fmt: intFmt,
          unit: unitTimes,
          hint: st.best ? st.best.date.replace(/-/g, '.') : '',
          focus: st.best ? { type: 'date', date: st.best.date } : null
        };
      } else if (key === 'last_commit') {
        item = {
          key: key,
          label: t('stats.last_commit'),
          n: st.lastCommit ? st.lastCommit.count : null,
          text: st.lastCommit ? null : '—',
          fmt: intFmt,
          unit: unitTimes,
          hint: st.lastCommit ? st.lastCommit.date.replace(/-/g, '.') : '',
          focus: st.lastCommit ? { type: 'date', date: st.lastCommit.date } : null
        };
      } else if (key === 'top_weekday') {
        item = {
          key: key,
          label: t('stats.top_weekday'),
          n: null,
          text: st.topWeekday.count ? (weekdays[st.topWeekday.dow] || '') : '—',
          hint: st.topWeekday.count ? t('hints.topWeekday', { n: num(st.topWeekday.count) }) : '',
          focus: st.topWeekday.count ? { type: 'row', dow: st.topWeekday.dow } : null
        };
      } else if (key === 'weekday_ratio') {
        item = {
          key: key,
          label: t('stats.weekday_ratio'),
          n: null,
          text: num(st.ratio.weekday) + ' / ' + num(st.ratio.weekend),
          hint: t('hints.ratio', { a: num(st.ratio.weekday), b: num(st.ratio.weekend) }),
          focus: null
        };
      } else if (key === 'avg_per_day') {
        item = {
          key: key,
          label: t('stats.avg_per_day'),
          n: st.avgPerDay,
          fmt: perDayFmt,
          unit: t('units.perDay'),
          hint: t('hints.avg'),
          focus: null
        };
      } else if (key === 'goal') {
        var g = goalProgress(st.total, cfg.goal);
        item = {
          key: key,
          label: yearMode ? t('stats.goal_year') : t('stats.goal'),
          n: g ? g.pct : null,
          text: g ? null : '—',
          fmt: intFmt,
          unit: g ? '%' : null,
          hint: g ? t(g.done ? 'hints.goalDone' : 'hints.goalLeft', { n: num(g.remaining), goal: num(g.goal), total: num(st.total) }) : t('hints.noGoal'),
          progress: g ? Math.max(0, Math.min(100, g.pct)) : null,
          focus: null
        };
      }
      if (item) items.push(item);
    });
    return items;
  }

  function buildBadges(st, stCfg, t) {
    if (!stCfg || !stCfg.enable) return [];
    var out = [];
    var num = function (v) { return Number(v).toLocaleString(); };
    var top = function (list, value) {
      var best = null;
      (list || []).forEach(function (nth) { if (value >= nth && (best === null || nth > best)) best = nth; });
      return best;
    };
    var streak = top(stCfg.streak, st.longest.len);
    if (streak !== null) out.push(t('badges.streak', { n: streak }));
    var bestDay = top(stCfg.best_day, st.best ? st.best.count : 0);
    if (bestDay !== null) out.push(t('badges.best', { n: bestDay }));
    var total = top(stCfg.total, st.total);
    if (total !== null) out.push(t('badges.total', { n: num(total) }));
    return out;
  }

  // ---------- routing ----------
  // pages: exact paths ("/", "/about/") or regex sources prefixed with "regex:"
  // (e.g. "regex:^/posts/"). Returns null when `pages` is empty (not configured).
  function pagesMatch(pathname, pages, root) {
    if (!pages || !pages.length) return null;
    var base = root || '/';
    for (var i = 0; i < pages.length; i++) {
      var p = String(pages[i]);
      if (p.indexOf('regex:') === 0) {
        try { if (new RegExp(p.slice(6)).test(pathname)) return true; } catch (e) { /* ignore */ }
        continue;
      }
      if (p === '/') p = base;
      else {
        if (p.charAt(0) !== '/') p = base + p;
        if (p.length > 1 && p.charAt(p.length - 1) !== '/') p += '/';
      }
      // normalise the request path the same way: no index.html, always one
      // trailing slash, so "/about", "/about/" and "/about/index.html" all match
      var path = pathname.replace(/index\.html?$/, '');
      if (path.charAt(path.length - 1) !== '/') path += '/';
      if (path === p) return true;
    }
    return false;
  }

  // ---------- SVG export ----------
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // model: { title, user, days, year, weekStart, today, stats, palette, months,
  //          weekdays, labels: {...}, t }
  function buildSvg(model) {
    var days = model.days || [];
    if (!days.length) return '';
    var weeks = buildWeeks(days, model.weekStart);
    var max = 0, i;
    for (i = 0; i < days.length; i++) if (days[i].count > max) max = days[i].count;
    var palette = model.palette;
    var W = 760, P = 20;
    var cell = 10, gap = 3, step = cell + gap;
    var gridW = weeks.length * step - gap;
    var gridX = P + Math.max(0, Math.round((W - P * 2 - gridW) / 2));
    var top = 78;
    var gridH = 7 * step - gap;
    var statsTop = top + gridH + 34;
    var H = statsTop + 74 + 18;

    var out = [];
    out.push('<?xml version="1.0" encoding="UTF-8"?>');
    out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="-apple-system,BlinkMacSystemFont,\'Segoe UI\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif">');
    out.push('<rect width="' + W + '" height="' + H + '" rx="14" fill="#ffffff"/>');
    out.push('<text x="' + P + '" y="42" font-size="20" font-weight="700" fill="#1f2328">' + esc(model.title) + '</text>');
    out.push('<text x="' + (W - P) + '" y="42" font-size="12" fill="#57606a" text-anchor="end">@' + esc(model.user) + '</text>');

    // month labels
    var lastMonth = -1;
    for (i = 0; i < weeks.length; i++) {
      var label = null;
      for (var k = 0; k < weeks[i].length; k++) {
        var day = weeks[i][k];
        if (!day) continue;
        var p = parseParts(day.date);
        if (p.d === 1 && p.m - 1 !== lastMonth) { label = p.m - 1; lastMonth = label; break; }
      }
      if (label !== null && model.months && model.months[label]) {
        out.push('<text x="' + (gridX + i * step) + '" y="' + (top - 8) + '" font-size="10" fill="#57606a">' + esc(model.months[label]) + '</text>');
      }
    }

    // heatmap
    for (i = 0; i < weeks.length; i++) {
      for (k = 0; k < 7; k++) {
        var d = weeks[i][k];
        if (!d) continue;
        var lvl = levelOf(d, max, model.thresholds);
        var x = gridX + i * step;
        var y = top + k * step;
        out.push('<rect x="' + x + '" y="' + y + '" width="' + cell + '" height="' + cell + '" rx="2" fill="' + esc(palette[lvl]) + '"/>');
      }
    }

    // stats row (6 across)
    var items = model.items || [];
    if (items.length) {
      var colW = (W - P * 2) / items.length;
      for (i = 0; i < items.length; i++) {
        var it = items[i];
        var cx = P + i * colW + colW / 2;
        var value = it.n !== null && it.n !== undefined && it.fmt ? it.fmt(it.n) : (it.text || '—');
        if (it.unit) value += ' ' + (typeof it.unit === 'function' ? it.unit(it.n) : it.unit);
        out.push('<rect x="' + (P + i * colW + 3) + '" y="' + statsTop + '" width="' + (colW - 6) + '" height="60" rx="6" fill="#f2f4f7"/>');
        out.push('<text x="' + cx + '" y="' + (statsTop + 20) + '" font-size="10" fill="#57606a" text-anchor="middle">' + esc(it.label) + '</text>');
        out.push('<text x="' + cx + '" y="' + (statsTop + 44) + '" font-size="19" font-weight="700" fill="#1f2328" text-anchor="middle">' + esc(value) + '</text>');
        if (it.hint) out.push('<text x="' + cx + '" y="' + (statsTop + 57) + '" font-size="8" fill="#8c959f" text-anchor="middle">' + esc(it.hint) + '</text>');
      }
    }

    if (model.meta) out.push('<text x="' + (W - P) + '" y="' + (H - 9) + '" font-size="9" fill="#8c959f" text-anchor="end">' + esc(model.meta) + '</text>');
    out.push('</svg>');
    return out.join('');
  }

  return {
    pad2: pad2,
    parseParts: parseParts,
    fmtDate: fmtDate,
    toDate: toDate,
    dowOf: dowOf,
    addDays: addDays,
    isDate: isDate,
    todayIn: todayIn,
    buildWeeks: buildWeeks,
    weekStartOf: weekStartOf,
    sumRange: sumRange,
    computeStats: computeStats,
    levelOf: levelOf,
    monthGroups: monthGroups,
    weekdayDist: weekdayDist,
    yoyCompare: yoyCompare,
    goalProgress: goalProgress,
    buildStatItems: buildStatItems,
    buildBadges: buildBadges,
    pagesMatch: pagesMatch,
    buildSvg: buildSvg
  };
});
