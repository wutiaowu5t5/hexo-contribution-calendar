'use strict';

const test = require('node:test');
const assert = require('node:assert');

const core = require('../lib/core');
const { DEFAULTS } = require('../lib/config');

// ---- fixtures -------------------------------------------------------------
// build a contiguous series of days ending on `end` (inclusive)
function series(startDate, days) {
  const out = [];
  for (let i = 0; i < days; i++) out.push({ date: core.addDays(startDate, i), count: 0 });
  return out;
}
function set(out, date, count) {
  const hit = out.find((d) => d.date === date);
  assert.ok(hit, 'no day ' + date + ' in fixture');
  hit.count = count;
  return out;
}

const t = (key, vars) => {
  const units = {
    'units.days': (n) => (n === 1 ? 'day' : 'days'),
    'units.times': (n) => (n === 1 ? 'commit' : 'commits'),
    'units.perDay': '/ day'
  };
  if (units[key]) return units[key];
  if (!vars) return key;
  return key + JSON.stringify(vars);
};
const ctx = { months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], num: (n) => String(n) };

// ---- dates -----------------------------------------------------------------
test('date helpers are pure string math', () => {
  assert.strictEqual(core.addDays('2024-02-28', 1), '2024-02-29', 'leap year');
  assert.strictEqual(core.addDays('2025-02-28', 1), '2025-03-01');
  assert.strictEqual(core.addDays('2026-01-01', -1), '2025-12-31');
  assert.strictEqual(core.dowOf('2026-01-01'), 4, '2026-01-01 is a Thursday');
  assert.strictEqual(core.weekStartOf('2026-01-01', 0), '2025-12-28', 'Sunday-based week');
  assert.strictEqual(core.weekStartOf('2026-01-01', 1), '2025-12-29', 'Monday-based week');
  assert.ok(core.isDate('2026-01-01'));
  assert.ok(!core.isDate('2026-1-1'));
  assert.ok(!core.isDate(''));
});

test('todayIn falls back to local time for an unknown timezone', () => {
  const local = core.fmtDate(new Date());
  assert.strictEqual(core.todayIn(''), local);
  assert.strictEqual(core.todayIn('Not/AZone'), local);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(core.todayIn('Asia/Shanghai')));
});

// ---- weeks -----------------------------------------------------------------
test('buildWeeks pads the first and last column to 7 rows', () => {
  // 2026-01-01 is a Thursday (index 4 for week_start sunday)
  const days = series('2026-01-01', 10);
  const weeks = core.buildWeeks(days, 0);
  assert.strictEqual(weeks[0].length, 7);
  assert.strictEqual(weeks[0][4].date, '2026-01-01');
  assert.strictEqual(weeks[weeks.length - 1].length, 7);
  const filled = weeks.flat().filter(Boolean);
  assert.strictEqual(filled.length, 10);
});

test('buildWeeks honours week_start and gives 53/54 columns', () => {
  const sunday = core.buildWeeks(series('2025-01-01', 365), 0);
  const monday = core.buildWeeks(series('2025-01-01', 365), 1);
  assert.ok(sunday.length === 53 || sunday.length === 54);
  assert.ok(monday.length === 53 || monday.length === 54);
  assert.strictEqual(sunday.flat().filter(Boolean).length, 365);
});

// ---- levels ----------------------------------------------------------------
test('levelOf: thresholds win, then API level, then the ratio', () => {
  const day = { date: '2026-01-01', count: 5, level: 4 };
  assert.strictEqual(core.levelOf({ date: '2026-01-01', count: 0 }, 10), 0, 'zero is always level 0');
  assert.strictEqual(core.levelOf(day, 10, [1, 5, 12, 20]), 2);
  assert.strictEqual(core.levelOf({ date: '2026-01-01', count: 20 }, 20, [1, 5, 12, 20]), 4);
  assert.strictEqual(core.levelOf({ date: '2026-01-01', count: 3 }, 20, [1, 5, 12, 20]), 1);
  assert.strictEqual(core.levelOf(day, 10), 4, 'API level is used without thresholds');
  assert.strictEqual(core.levelOf({ date: '2026-01-01', count: 3 }, 100), 1);
  assert.strictEqual(core.levelOf({ date: '2026-01-01', count: 40 }, 100), 2);
  assert.strictEqual(core.levelOf({ date: '2026-01-01', count: 60 }, 100), 3);
  assert.strictEqual(core.levelOf({ date: '2026-01-01', count: 90 }, 100), 4);
});

// ---- stats -----------------------------------------------------------------
const TODAY = '2026-06-15'; // a Monday

test('computeStats rolling window: totals, last N days, streaks', () => {
  const days = series('2025-06-16', 365);
  set(days, TODAY, 3);
  set(days, '2026-06-14', 2);
  set(days, '2026-06-13', 1);
  set(days, '2026-06-12', 5);
  set(days, '2026-06-11', 0);
  set(days, '2026-06-10', 4);
  set(days, '2026-06-09', 4);
  set(days, '2026-06-08', 4);
  set(days, '2026-06-07', 4);
  set(days, '2026-06-06', 4);

  const st = core.computeStats(days, null, { today: TODAY, weekStart: 0 });
  assert.strictEqual(st.total, 3 + 2 + 1 + 5 + 4 * 5);
  assert.strictEqual(st.last30, st.total, 'everything in this fixture is inside 30 days');
  assert.strictEqual(st.last7, 3 + 2 + 1 + 5 + 0 + 4 + 4, 'Jun 9..Jun 15');
  assert.deepStrictEqual(st.current, { len: 4, from: '2026-06-12', to: '2026-06-15' });
  assert.deepStrictEqual(st.longest, { len: 5, from: '2026-06-06', to: '2026-06-10' });
  assert.deepStrictEqual(st.best, { date: '2026-06-12', count: 5 });
  assert.deepStrictEqual(st.lastCommit, { date: '2026-06-15', count: 3 });
  assert.strictEqual(st.covered, 365);
  assert.strictEqual(st.first, '2025-06-16');
  assert.strictEqual(st.last, TODAY);
  // 2026-06-15 is a Monday: this week is Sun 14 .. Mon 15
  assert.strictEqual(st.thisWeek, 2 + 3);
  assert.strictEqual(st.thisWeekFrom, '2026-06-14');
  assert.strictEqual(st.thisMonth, 3 + 2 + 1 + 5 + 4 * 5);
  assert.strictEqual(st.thisMonthMonth, 5, 'June (0-based)');
  assert.strictEqual(st.weekdayDist.reduce((a, b) => a + b, 0), st.total);
  assert.strictEqual(st.topWeekday.count, Math.max(...st.weekdayDist));
  assert.strictEqual(st.ratio.weekday + st.ratio.weekend, st.total);
  assert.ok(st.avgPerDay > 0 && st.avgPerDay < 1);
});

test('a zero "today" does not break the current streak', () => {
  const days = series('2026-06-01', 15); // ends TODAY
  set(days, '2026-06-14', 1);
  set(days, '2026-06-13', 1);
  const st = core.computeStats(days, null, { today: TODAY });
  assert.strictEqual(st.current.len, 2);
  assert.strictEqual(st.current.to, '2026-06-14');
  assert.strictEqual(st.last7, 2);
});

test('named year: future days from a full-year payload are never counted', () => {
  const days = series('2026-01-01', 365);
  set(days, '2026-01-05', 2);
  set(days, '2026-12-31', 99); // future relative to TODAY
  const st = core.computeStats(days, 2026, { today: TODAY, weekStart: 0 });
  assert.strictEqual(st.total, 2, 'December is ignored');
  assert.strictEqual(st.isPastYear, false);
  assert.strictEqual(st.covered, 166, 'Jan 1 .. Jun 15');
  assert.strictEqual(st.last, TODAY);
  assert.deepStrictEqual(st.best, { date: '2026-01-05', count: 2 });
  assert.strictEqual(st.last30, 0);
  assert.strictEqual(st.last30From, '2026-05-17');
  assert.strictEqual(st.thisWeek, 0);
  assert.strictEqual(st.thisMonthFrom, '2026-06-01');
});

test('named past year covers all 365 days and reports isPastYear', () => {
  const days = series('2025-01-01', 365);
  set(days, '2025-12-31', 7);
  const st = core.computeStats(days, 2025, { today: TODAY, weekStart: 1 });
  assert.strictEqual(st.total, 7);
  assert.strictEqual(st.isPastYear, true);
  assert.strictEqual(st.covered, 365);
  assert.strictEqual(st.last, '2025-12-31');
  assert.strictEqual(st.thisMonth, 7, 'December 2025');
  assert.strictEqual(st.thisMonthMonth, 11);
  assert.strictEqual(st.thisWeek, 7, 'the week containing Dec 31');
  assert.deepStrictEqual(st.current, { len: 1, from: '2025-12-31', to: '2025-12-31' });
});

test('an empty year (all zero) yields zeroed stats and no best day', () => {
  const st = core.computeStats(series('2025-01-01', 365), 2025, { today: TODAY });
  assert.strictEqual(st.total, 0);
  assert.strictEqual(st.best, null);
  assert.strictEqual(st.lastCommit, null);
  assert.strictEqual(st.longest.len, 0);
  assert.strictEqual(st.current.len, 0);
  assert.strictEqual(st.avgPerDay, 0);
});

// ---- month / weekday buckets ------------------------------------------------
test('monthGroups and weekdayDist bucket the covered days only', () => {
  const days = series('2026-01-01', 365);
  days[0].count = 1;            // 2026-01-01 Thu
  days[3].count = 2;            // 2026-01-04 Sun
  const groups = core.monthGroups(days, 4);
  assert.strictEqual(groups.length, 1);
  assert.deepStrictEqual(groups[0], { month: 0, year: 2026, sum: 3 });
  const dist = core.weekdayDist(days, 4);
  assert.deepStrictEqual(dist, [2, 0, 0, 0, 1, 0, 0]);
});

// ---- year over year ---------------------------------------------------------
test('yoyCompare: named year vs the year before', () => {
  const prev = series('2024-01-01', 366);
  set(prev, '2024-03-01', 10);
  const cur = series('2025-01-01', 365);
  set(cur, '2025-03-01', 15);
  const r = core.yoyCompare(cur, 2025, prev, TODAY);
  assert.strictEqual(r.cur, 15);
  assert.strictEqual(r.prev, 10);
  assert.strictEqual(r.pct, 50);
  assert.strictEqual(r.diff, 5);
});

test('yoyCompare: rolling window compares year to date', () => {
  const prev = series('2025-01-01', 365);
  set(prev, '2025-02-01', 4);
  set(prev, '2025-12-01', 100); // after "same date last year" (Jun 15) → ignored
  const cur = series('2025-06-16', 365);
  // cur must span Jan 1 2026 .. today for the YTD window
  const ytd = series('2026-01-01', 166);
  set(ytd, '2026-03-01', 6);
  const r = core.yoyCompare(ytd, null, prev, TODAY);
  assert.strictEqual(r.cur, 6);
  assert.strictEqual(r.prev, 4);
  assert.strictEqual(r.pct, 50);
  assert.ok(cur.length === 365);
});

test('yoyCompare: no previous-year data or zero baseline', () => {
  assert.strictEqual(core.yoyCompare(series('2026-01-01', 10), null, [], TODAY), null);
  const zeroPrev = series('2025-01-01', 365);
  const cur = series('2026-01-01', 166);
  set(cur, '2026-02-02', 3);
  const r = core.yoyCompare(cur, null, zeroPrev, TODAY);
  assert.strictEqual(r.prev, 0);
  assert.strictEqual(r.pct, null);
  assert.strictEqual(r.cur, 3);
});

test('yoyCompare: Feb 29 today clamps to Feb 28 last year', () => {
  const prev = series('2023-01-01', 365);
  set(prev, '2023-02-28', 5);
  const cur = series('2024-01-01', 60);
  set(cur, '2024-02-29', 8);
  const r = core.yoyCompare(cur, null, prev, '2024-02-29');
  assert.strictEqual(r.prev, 5, 'the Feb 28 count of the non-leap year is included');
  assert.strictEqual(r.cur, 8);
});

// ---- goal -------------------------------------------------------------------
test('goalProgress describes done / remaining', () => {
  assert.strictEqual(core.goalProgress(10, 0), null);
  assert.deepStrictEqual(core.goalProgress(182, 365), { total: 182, goal: 365, pct: 50, remaining: 183, done: false });
  assert.deepStrictEqual(core.goalProgress(400, 365), { total: 400, goal: 365, pct: 110, remaining: 0, done: true });
});

// ---- stat tiles -------------------------------------------------------------
function cfgWith(extra) {
  return Object.assign({}, DEFAULTS, { goal: 0 }, extra || {});
}

test('buildStatItems keeps one tile per configured key in every mode', () => {
  const items = ['total', 'last30', 'last7', 'current_streak', 'longest_streak', 'best_day'];
  const cfg = cfgWith({ stats: { enable: true, items } });
  const days = series('2025-06-16', 365);
  set(days, TODAY, 2);
  const rolling = core.buildStatItems(core.computeStats(days, null, { today: TODAY }), cfg, t, ctx);
  const named = core.buildStatItems(core.computeStats(series('2025-01-01', 365), 2025, { today: TODAY }), cfg, t, ctx);
  assert.strictEqual(rolling.length, items.length);
  assert.strictEqual(named.length, items.length);
  assert.deepStrictEqual(rolling.map((i) => i.key), items);
  assert.deepStrictEqual(named.map((i) => i.key), items);
  // every tile keeps a hint in both modes (single line, no height jump)
  rolling.forEach((i) => assert.ok(typeof i.hint === 'string'));
  named.forEach((i) => assert.ok(typeof i.hint === 'string'));
  // the unit is a function for streaks so English can say "1 day"
  const streak = rolling.find((i) => i.key === 'current_streak');
  assert.strictEqual(typeof streak.unit, 'function');
  assert.strictEqual(streak.unit(1), 'day');
  assert.strictEqual(streak.unit(2), 'days');
});

test('buildStatItems: new tiles (this_week / this_month / goal)', () => {
  const days = series('2025-06-16', 365);
  set(days, TODAY, 3);
  set(days, '2026-06-14', 2);
  set(days, '2026-06-01', 10);
  const items = ['this_week', 'this_month', 'goal'];
  const cfg = cfgWith({ goal: 60, stats: { enable: true, items } });
  const st = core.computeStats(days, null, { today: TODAY, weekStart: 0 });
  const built = core.buildStatItems(st, cfg, t, ctx);
  assert.strictEqual(built.length, 3);
  const week = built.find((i) => i.key === 'this_week');
  assert.strictEqual(week.n, 5);
  assert.deepStrictEqual(week.focus, { type: 'range', from: '2026-06-14', to: TODAY });
  const month = built.find((i) => i.key === 'this_month');
  assert.strictEqual(month.n, 15);
  assert.strictEqual(month.hint, 'Jun');
  const goal = built.find((i) => i.key === 'goal');
  assert.strictEqual(goal.n, 25);
  assert.strictEqual(goal.unit, '%');
  assert.strictEqual(goal.progress, 25);
  assert.strictEqual(goal.text, null);

  // without a goal the tile shows a dash instead of "0%"
  const noGoal = core.buildStatItems(st, cfgWith({ stats: { enable: true, items: ['goal'] } }), t, ctx)[0];
  assert.strictEqual(noGoal.n, null);
  assert.strictEqual(noGoal.text, '—');
  assert.strictEqual(noGoal.progress, null);
});

test('stat tiles carry a focus hint only when there is data', () => {
  const empty = core.computeStats(series('2025-01-01', 365), 2025, { today: TODAY });
  const built = core.buildStatItems(empty, cfgWith({ stats: { enable: true, items: ['best_day', 'last_commit', 'longest_streak', 'top_weekday'] } }), t, ctx);
  built.forEach((i) => assert.strictEqual(i.focus, null, i.key + ' should not be clickable without data'));
  assert.strictEqual(built[0].text, '—');
});

test('buildBadges reports only the highest threshold reached per kind', () => {
  const st = core.computeStats(series('2025-01-01', 365), 2025, { today: TODAY });
  st.longest.len = 9;
  st.best = { date: '2025-05-05', count: 12 };
  st.total = 400;
  const badges = core.buildBadges(st, DEFAULTS.badges, t);
  assert.strictEqual(badges.length, 3);
  assert.ok(badges[0].includes('7') && !badges[0].includes('30'));
  assert.ok(badges[1].includes('10') && !badges[1].includes('25'));
  assert.ok(badges[2].includes('365') && !badges[2].includes('1000'));
  assert.deepStrictEqual(core.buildBadges(st, { enable: false }, t), []);
});

// ---- routing ----------------------------------------------------------------
test('pagesMatch: exact paths with or without trailing slash, sub-path root, regex', () => {
  assert.strictEqual(core.pagesMatch('/', [], '/'), null, 'no whitelist configured');
  assert.strictEqual(core.pagesMatch('/', ['/'], '/'), true);
  assert.strictEqual(core.pagesMatch('/index.html', ['/'], '/'), true);
  assert.strictEqual(core.pagesMatch('/about/', ['/about'], '/'), true);
  assert.strictEqual(core.pagesMatch('/about', ['/about/'], '/'), true);
  assert.strictEqual(core.pagesMatch('/posts/hello/', ['/'], '/'), false);
  assert.strictEqual(core.pagesMatch('/blog/', ['/'], '/blog/'), true);
  assert.strictEqual(core.pagesMatch('/posts/x/', ['regex:^/posts/'], '/'), true);
  assert.strictEqual(core.pagesMatch('/about/', ['regex:^/posts/'], '/'), false);
  assert.strictEqual(core.pagesMatch('/about/', ['regex:[unclosed'], '/'), false);
});

// ---- SVG export -------------------------------------------------------------
test('buildSvg renders a standalone poster with one rect per day', () => {
  const days = series('2025-06-16', 365);
  set(days, TODAY, 2);
  const st = core.computeStats(days, null, { today: TODAY });
  const items = core.buildStatItems(st, cfgWith({ stats: { enable: true, items: ['total', 'current_streak', 'best_day'] } }), t, ctx);
  const svg = core.buildSvg({
    title: 'Past year · Contribution Calendar',
    user: 'octocat',
    days,
    weekStart: 0,
    today: TODAY,
    thresholds: [1, 5, 12, 20],
    palette: DEFAULTS.colors.light,
    months: ctx.months,
    items,
    meta: '@octocat · example.com'
  });
  assert.ok(svg.startsWith('<?xml'));
  assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  const rects = svg.match(/<rect /g) || [];
  // 365 day cells + card background + one background per stat tile
  assert.strictEqual(rects.length, 365 + 1 + 3);
  assert.ok(svg.includes('@octocat'));
  assert.ok(svg.includes('contributions') === false, 'no labels leaked from the stub for values');
  assert.strictEqual(core.buildSvg({ days: [] }), '');
});
