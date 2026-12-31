'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { loadConfig, DEFAULTS } = require('../lib/config');
const { parseBody } = require('../lib/snapshot');

function tmpdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ccal-'));
}

function hexoWith(userConfig, baseDir) {
  return {
    config: userConfig === undefined ? {} : { contribution_calendar: userConfig },
    base_dir: baseDir || tmpdir()
  };
}

test('defaults apply and nothing is warned when user is set', () => {
  const { cfg, warnings } = loadConfig(hexoWith({ user: 'octocat' }));
  assert.strictEqual(cfg.user, 'octocat');
  assert.strictEqual(cfg.position, DEFAULTS.position);
  assert.deepStrictEqual(cfg.views, DEFAULTS.views);
  assert.deepStrictEqual(warnings, []);
});

test('missing user warns', () => {
  const { warnings } = loadConfig(hexoWith({}));
  assert.ok(warnings.some((w) => w.includes('`user` is empty')));
});

test('empty config (no contribution_calendar at all) still yields defaults', () => {
  const { cfg } = loadConfig(hexoWith(undefined));
  assert.strictEqual(cfg.enable, true);
  assert.strictEqual(cfg.mount, '#recent-posts');
});

test('unknown keys are reported, nested too', () => {
  const { warnings } = loadConfig(hexoWith({ user: 'a', nope: 1, stats: { enable: true, bogus: 2 } }));
  assert.ok(warnings.some((w) => w.includes('Unknown option `nope`')));
  assert.ok(warnings.some((w) => w.includes('Unknown option `stats.bogus`')));
});

test('enum values fall back to the default', () => {
  const { cfg, warnings } = loadConfig(hexoWith({ user: 'a', position: 'inside', week_start: 'friday' }));
  assert.strictEqual(cfg.position, 'before');
  assert.strictEqual(cfg.week_start, 'sunday');
  assert.strictEqual(warnings.filter((w) => w.includes('must be one of')).length, 2);
});

test('users accepts a comma separated string and wins over user', () => {
  const { cfg, warnings } = loadConfig(hexoWith({ user: 'me', users: ' a, @b ,a' }));
  assert.deepStrictEqual(cfg.users, [{ user: 'a' }, { user: 'b' }]);
  assert.ok(warnings.some((w) => w.includes('`user` is ignored')));
});

test('users accepts per-user objects (title / view / year)', () => {
  const { cfg } = loadConfig(hexoWith({
    users: [{ user: '@alice', title: 'Alice', view: 'bar', year: 2025 }, 'bob']
  }));
  assert.deepStrictEqual(cfg.users, [
    { user: 'alice', title: 'Alice', view: 'bar', year: 2025 },
    { user: 'bob' }
  ]);
});

test('stats items are filtered and booleans are respected', () => {
  const { cfg, warnings } = loadConfig(hexoWith({
    user: 'a',
    stats: { items: ['total', 'nope', 'best_day'] }
  }));
  assert.deepStrictEqual(cfg.stats.items, ['total', 'best_day']);
  assert.ok(warnings.some((w) => w.includes('Unknown stats item `nope`')));

  const off = loadConfig(hexoWith({ user: 'a', stats: { enable: false, items: ['nope'] } })).cfg;
  assert.strictEqual(off.stats.enable, false);
  assert.deepStrictEqual(off.stats.items, ['nope']); // untouched when disabled
});

test('views are filtered and default_view is corrected', () => {
  const { cfg, warnings } = loadConfig(hexoWith({ user: 'a', views: ['bar', 'pie'], default_view: 'heatmap' }));
  assert.deepStrictEqual(cfg.views, ['bar']);
  assert.strictEqual(cfg.default_view, 'bar');
  assert.ok(warnings.some((w) => w.includes('Unknown view `pie`')));
});

test('providers are filtered and never end up empty', () => {
  const one = loadConfig(hexoWith({ user: 'a', providers: ['nope'] }));
  assert.deepStrictEqual(one.cfg.providers, DEFAULTS.providers);
  assert.ok(one.warnings.some((w) => w.includes('Unknown provider `nope`')));
});

test('year_nav is disabled without a year capable provider', () => {
  const { cfg, warnings } = loadConfig(hexoWith({ user: 'a', providers: ['circle-api'], year_nav: true }));
  assert.strictEqual(cfg.year_nav, false);
  assert.ok(warnings.some((w) => w.includes('year_nav')));
});

test('palette must be 5 colours', () => {
  const { cfg, warnings } = loadConfig(hexoWith({ user: 'a', colors: { light: ['#fff', '#000'] } }));
  assert.deepStrictEqual(cfg.colors.light, DEFAULTS.colors.light);
  assert.ok(warnings.some((w) => w.includes('colors.light')));
});

test('colour presets fill the palette unless the user set one explicitly', () => {
  const preset = loadConfig(hexoWith({ user: 'a', colors: { preset: 'github' } })).cfg;
  assert.strictEqual(preset.colors.light[4], '#216e39');
  assert.strictEqual(preset.colors.dark[4], '#39d353');

  const explicit = loadConfig(hexoWith({
    user: 'a', colors: { preset: 'github', light: ['#e', '#1', '#2', '#3', '#4'] }
  })).cfg;
  assert.deepStrictEqual(explicit.colors.light, ['#e', '#1', '#2', '#3', '#4']);
  assert.strictEqual(explicit.colors.dark[4], '#39d353', 'dark still comes from the preset');

  const bad = loadConfig(hexoWith({ user: 'a', colors: { preset: 'rainbow' } }));
  assert.strictEqual(bad.cfg.colors.preset, '');
  assert.ok(bad.warnings.some((w) => w.includes('colors.preset')));
});

test('thresholds must be 4 ascending positive numbers', () => {
  const ok = loadConfig(hexoWith({ user: 'a', colors: { thresholds: [1, 5, 12, 20] } }));
  assert.deepStrictEqual(ok.cfg.colors.thresholds, [1, 5, 12, 20]);
  assert.deepStrictEqual(ok.warnings, []);

  const bad = loadConfig(hexoWith({ user: 'a', colors: { thresholds: [5, 1] } }));
  assert.deepStrictEqual(bad.cfg.colors.thresholds, []);
  assert.ok(bad.warnings.some((w) => w.includes('colors.thresholds')));
});

test('dark_mode enum, dark_selector sanity and timezone validation', () => {
  const ok = loadConfig(hexoWith({ user: 'a', colors: { dark_mode: 'media' }, timezone: 'Asia/Shanghai' })).cfg;
  assert.strictEqual(ok.colors.dark_mode, 'media');
  assert.strictEqual(ok.timezone, 'Asia/Shanghai');

  const bad = loadConfig(hexoWith({ user: 'a', colors: { dark_mode: 'neon', dark_selector: 'body{x}' }, timezone: 'Mars/Base' }));
  assert.strictEqual(bad.cfg.colors.dark_mode, 'auto');
  assert.strictEqual(bad.cfg.colors.dark_selector, '');
  assert.strictEqual(bad.cfg.timezone, '');
  assert.ok(bad.warnings.some((w) => w.includes('dark_mode')));
  assert.ok(bad.warnings.some((w) => w.includes('dark_selector')));
  assert.ok(bad.warnings.some((w) => w.includes('timezone')));
});

test('compare_yoy needs jogruber; goal gets a hint when the tile is listed without a goal', () => {
  const noJog = loadConfig(hexoWith({ user: 'a', providers: ['circle-api'], compare_yoy: true }));
  assert.strictEqual(noJog.cfg.compare_yoy, false);
  assert.ok(noJog.warnings.some((w) => w.includes('compare_yoy')));

  const yes = loadConfig(hexoWith({ user: 'a', compare_yoy: true, goal: 365, stats: { items: ['total', 'goal'] } }));
  assert.strictEqual(yes.cfg.compare_yoy, true);
  assert.strictEqual(yes.cfg.goal, 365);
  assert.deepStrictEqual(yes.warnings, []);

  const missing = loadConfig(hexoWith({ user: 'a', stats: { items: ['goal'] } }));
  assert.ok(missing.warnings.some((w) => w.includes('`goal` is listed')));
});

test('custom provider requires a url; stats items accept the new keys', () => {
  const noUrl = loadConfig(hexoWith({ user: 'a', providers: ['custom'] }));
  assert.ok(noUrl.warnings.some((w) => w.includes('custom_provider.url')));
  assert.deepStrictEqual(noUrl.cfg.providers, DEFAULTS.providers);

  const yes = loadConfig(hexoWith({
    user: 'a',
    providers: ['custom', 'jogruber'],
    custom_provider: { url: 'https://example.test/c?u={user}', path: 'data.days', count_key: 'n' },
    stats: { items: ['this_week', 'this_month', 'goal', 'nope'] },
    goal: 100,
    views: ['heatmap', 'weekday'],
    pages: ['/']
  }));
  assert.deepStrictEqual(yes.cfg.providers, ['custom', 'jogruber']);
  assert.strictEqual(yes.cfg.custom_provider.count_key, 'n');
  assert.deepStrictEqual(yes.cfg.stats.items, ['this_week', 'this_month', 'goal']);
  assert.deepStrictEqual(yes.cfg.views, ['heatmap', 'weekday']);
  assert.deepStrictEqual(yes.cfg.pages, ['/']);
  assert.ok(yes.warnings.some((w) => w.includes('Unknown stats item `nope`')));
});

test('locale: auto follows hexo.config.language', () => {
  const zh = loadConfig({ config: { language: 'zh-CN', contribution_calendar: { user: 'a', locale: 'auto' } }, base_dir: tmpdir() });
  assert.strictEqual(zh.cfg.locale, 'zh-CN');
  const en = loadConfig({ config: { language: 'en', contribution_calendar: { user: 'a', locale: 'auto' } }, base_dir: tmpdir() });
  assert.strictEqual(en.cfg.locale, 'en');
  const none = loadConfig({ config: { contribution_calendar: { user: 'a', locale: 'auto' } }, base_dir: tmpdir() });
  assert.strictEqual(none.cfg.locale, 'zh-CN');
});

test('parseBody supports a custom payload shape', () => {
  const days = parseBody('custom', {
    data: { days: [{ d: '2026-01-02', n: '4' }, { d: '2026-01-01', n: 1 }] }
  }, { custom_provider: { path: 'data.days', date_key: 'd', count_key: 'n', nested: false } });
  assert.deepStrictEqual(days.map((x) => x.date), ['2026-01-01', '2026-01-02']);
  assert.strictEqual(days[1].count, 4);
});

test('numeric strings are coerced and cell size is range checked', () => {
  const ok = loadConfig(hexoWith({ user: 'a', timeout: '5000', cell: '13', cell_gap: 0, radius: 4 })).cfg;
  assert.strictEqual(ok.timeout, 5000);
  assert.strictEqual(ok.cell, 13);
  assert.strictEqual(ok.cell_gap, 0);
  assert.strictEqual(ok.radius, 4);

  const bad = loadConfig(hexoWith({ user: 'a', cell: 99 }));
  assert.strictEqual(bad.cfg.cell, null);
  assert.ok(bad.warnings.some((w) => w.includes('`cell` must be')));
});

test('_config.contribution_calendar.yml overrides _config.yml (with or without the wrapper key)', () => {
  const dir = tmpdir();
  fs.writeFileSync(path.join(dir, '_config.contribution_calendar.yml'), 'user: from-file\nposition: after\n');
  const { cfg } = loadConfig(hexoWith({ user: 'from-main', position: 'append' }, dir));
  assert.strictEqual(cfg.user, 'from-file');
  assert.strictEqual(cfg.position, 'after');

  const dir2 = tmpdir();
  fs.writeFileSync(path.join(dir2, '_config.contribution_calendar.yml'), 'contribution_calendar:\n  user: wrapped\n');
  assert.strictEqual(loadConfig(hexoWith({}, dir2)).cfg.user, 'wrapped');
});

test('broken yaml in the standalone file is reported, not thrown', () => {
  const dir = tmpdir();
  fs.writeFileSync(path.join(dir, '_config.contribution_calendar.yml'), 'user: [unclosed\n');
  const { cfg, warnings } = loadConfig(hexoWith({ user: 'fallback' }, dir));
  assert.strictEqual(cfg.user, 'fallback');
  assert.ok(warnings.some((w) => w.includes('Failed to parse')));
});

test('parseBody normalises both provider payloads', () => {
  const circle = parseBody('circle-api', {
    contributions: [
      [{ date: '2026-01-01', count: 2 }, { date: '2026-01-02', count: 0 }],
      [{ date: '2026-01-03', count: 5 }]
    ]
  });
  assert.deepStrictEqual(circle.map((d) => d.date), ['2026-01-01', '2026-01-02', '2026-01-03']);
  assert.strictEqual(circle[2].count, 5);

  const jogruber = parseBody('jogruber', {
    contributions: [
      { date: '2026-01-02', count: 1, level: 1 },
      { date: '2026-01-01', count: 3 },
      { date: '2026-01-02', count: 2 }
    ]
  });
  assert.deepStrictEqual(jogruber.map((d) => d.date), ['2026-01-01', '2026-01-02']);
  assert.strictEqual(jogruber[1].count, 3, 'duplicate dates are summed');
  assert.throws(() => parseBody('circle-api', { nope: true }), /unexpected payload/);
});
