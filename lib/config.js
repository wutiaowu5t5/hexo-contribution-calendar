'use strict';

/**
 * hexo-contribution-calendar — configuration loading, merging and validation.
 *
 * Config sources, in increasing priority:
 *   1. DEFAULTS (below)
 *   2. `_config.yml` → `contribution_calendar:`
 *   3. `_config.contribution_calendar.yml` (site root; top-level keys, no wrapper needed)
 *
 * Every key here is documented in README.md / README.en.md. The same object is
 * serialised to the browser as `window.__CCAL_CONFIG__`, so the front-end never
 * needs rebuilding when a user changes a field.
 */

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  // -------- identity --------
  enable: true,
  user: '',                 // GitHub login, e.g. 'wutiaowu5t5'
  users: [],                // multiple users (each gets its own card); ignores `user` when non-empty
  title: '',                // card title; empty = localized default
  year: null,               // initial year (number) or null = the last 12 months

  // -------- where to mount --------
  home_only: true,          // only inject on the home page (set false to inject on every page)
  mount: '#recent-posts',   // CSS selector of the container
  position: 'before',       // before | after | append
  tag: true,                // enable the {% contribution_calendar %} tag plugin

  // -------- data --------
  providers: ['circle-api', 'jogruber'], // tried in order, first success wins
  api: '',                  // override the circle-api endpoint (must return {contributions: [[{date,count}]]})
  timeout: 8000,
  cache_minutes: 30,        // localStorage TTL
  lazy: true,               // defer loading until the card is near the viewport (true | false | rootMargin string)
  retry: 1,                 // automatic retries after a failed load
  retry_delay: 1500,        // ms between retries
  build_snapshot: false,    // fetch a snapshot while generating, so the first paint needs no request
  year_nav: true,           // ‹ year › switcher (needs a year-capable provider, i.e. jogruber)

  // -------- look --------
  cell: null,               // px; null = responsive default (12 / 11 / 10 / 9)
  cell_gap: null,           // px; null = responsive default (3 / 2)
  radius: null,             // px; null = theme default (8)
  week_start: 'sunday',     // sunday | monday
  colors: {
    follow_theme: false,    // derive the 4 shades from a theme CSS variable
    theme_var: '--anzhiyu-main',
    light: ['#ebedf0', '#bcd9ff', '#8bbdff', '#4f93f5', '#1f6feb'],
    dark: ['#2a2a2a', '#123a5e', '#1c5c9c', '#3a86d9', '#79c0ff']
  },
  theme_adapter: 'butterfly', // butterfly | none

  // -------- stats --------
  stats: {
    enable: true,
    items: ['total', 'last30', 'last7', 'current_streak', 'longest_streak', 'best_day'],
    columns: null           // null = auto (auto-fit), or a number
  },
  compare_last_visit: true, // "比上次访问 +3 次"
  badges: { enable: true, streak: [7, 30], best_day: [10, 25], total: [365, 1000] },

  // -------- views & interaction --------
  views: ['heatmap', 'bar'], // any of: heatmap, bar
  default_view: 'heatmap',
  remember_view: true,
  tooltip: true,
  click_to_github: true,
  keyboard: true,           // arrow keys inside the grid
  hotkeys: true,            // t = today, r = refresh, [ / ] = year
  week_summary: true,       // "this week: 3/1 – 3/7 · 5 commits"
  hover_highlight: true,    // highlight the hovered week column + weekday row
  range_select: true,       // drag across cells for a range summary (mouse / pen)
  today_button: true,
  scroll_to_today: 'auto',  // auto (only when overflowing) | always | never
  share: true,
  share_mode: 'auto',       // auto (native on touch, clipboard otherwise) | native | clipboard

  // -------- misc --------
  animation: true,
  skeleton: true,
  locale: 'zh-CN',          // zh-CN | en
  locale_overrides: {},     // { "stats.total": "Total", "notice.error": "..." }
  debug: false              // or localStorage.ccal_debug = '1' / ?ccal_debug
};

const ENUMS = {
  position: ['before', 'after', 'append'],
  week_start: ['sunday', 'monday'],
  theme_adapter: ['butterfly', 'none'],
  scroll_to_today: ['auto', 'always', 'never'],
  share_mode: ['auto', 'native', 'clipboard'],
  locale: ['zh-CN', 'en']
};

const PROVIDER_NAMES = ['circle-api', 'jogruber'];
const STAT_KEYS = [
  'total', 'last30', 'last7', 'current_streak', 'longest_streak', 'best_day',
  'last_commit', 'top_weekday', 'weekday_ratio', 'avg_per_day'
];
const VIEW_KEYS = ['heatmap', 'bar'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function deepMerge(base, extra) {
  if (!isObject(extra)) return base;
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  for (const key of Object.keys(extra)) {
    const value = extra[key];
    if (value === undefined) continue;
    if (isObject(value) && isObject(out[key])) out[key] = deepMerge(out[key], value);
    else out[key] = value;
  }
  return out;
}

function readYaml(file) {
  let yaml;
  try {
    yaml = require('js-yaml');
  } catch (err) {
    throw new Error('js-yaml is required to read ' + path.basename(file));
  }
  return yaml.load(fs.readFileSync(file, 'utf8'));
}

function loadConfig(hexo) {
  const warnings = [];
  const baseDir = hexo.base_dir || process.cwd();

  // 1) _config.yml → contribution_calendar
  let fromMain = hexo.config ? hexo.config.contribution_calendar : undefined;
  if (fromMain !== undefined && !isObject(fromMain)) {
    warnings.push('`contribution_calendar` in _config.yml must be a mapping — ignored.');
    fromMain = {};
  }

  // 2) _config.contribution_calendar.yml (optional, wins over _config.yml)
  let fromFile = {};
  const file = path.join(baseDir, '_config.contribution_calendar.yml');
  if (fs.existsSync(file)) {
    try {
      let parsed = readYaml(file);
      if (isObject(parsed) && isObject(parsed.contribution_calendar)) parsed = parsed.contribution_calendar;
      if (isObject(parsed)) fromFile = parsed;
      else warnings.push('_config.contribution_calendar.yml is empty or not a mapping — ignored.');
    } catch (err) {
      warnings.push('Failed to parse _config.contribution_calendar.yml: ' + err.message);
    }
  }

  const userCfg = deepMerge(fromMain || {}, fromFile);
  const cfg = normalize(deepMerge(DEFAULTS, userCfg));
  validate(cfg, userCfg, warnings);

  return { cfg, warnings };
}

function normalize(cfg) {
  // users: accept a comma separated string as well as an array; drop empties/dupes
  let users = cfg.users;
  if (typeof users === 'string') users = users.split(',');
  if (!Array.isArray(users)) users = [];
  users = users.map((u) => String(u).trim().replace(/^@/, '')).filter(Boolean);
  cfg.users = Array.from(new Set(users));

  if (typeof cfg.user === 'string') cfg.user = cfg.user.trim().replace(/^@/, '');

  if (Array.isArray(cfg.providers)) cfg.providers = cfg.providers.map((p) => String(p).trim());
  if (Array.isArray(cfg.views)) cfg.views = cfg.views.map((v) => String(v).trim());
  if (cfg.stats && Array.isArray(cfg.stats.items)) cfg.stats.items = cfg.stats.items.map((s) => String(s).trim());

  // numbers given as strings in yaml ("30") are fine
  const toNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  cfg.timeout = toNum(cfg.timeout, DEFAULTS.timeout);
  cfg.cache_minutes = toNum(cfg.cache_minutes, DEFAULTS.cache_minutes);
  cfg.retry = Math.max(0, Math.floor(toNum(cfg.retry, DEFAULTS.retry)));
  cfg.retry_delay = Math.max(0, toNum(cfg.retry_delay, DEFAULTS.retry_delay));
  cfg.cell = cfg.cell === null || cfg.cell === undefined || cfg.cell === '' ? null : toNum(cfg.cell, null);
  cfg.cell_gap = cfg.cell_gap === null || cfg.cell_gap === undefined || cfg.cell_gap === '' ? null : toNum(cfg.cell_gap, null);
  cfg.radius = cfg.radius === null || cfg.radius === undefined || cfg.radius === '' ? null : toNum(cfg.radius, null);
  if (cfg.year !== null && cfg.year !== undefined && cfg.year !== '') cfg.year = toNum(cfg.year, null);
  else cfg.year = null;

  return cfg;
}

function validate(cfg, userCfg, warnings) {
  // unknown keys (only reported for what the user actually wrote)
  const unknown = (obj, defaults, prefix) => {
    if (!isObject(obj)) return;
    for (const key of Object.keys(obj)) {
      if (!(key in defaults)) warnings.push('Unknown option `' + (prefix ? prefix + '.' : '') + key + '` (ignored).');
      else if (isObject(defaults[key]) && isObject(obj[key])) unknown(obj[key], defaults[key], (prefix ? prefix + '.' : '') + key);
    }
  };
  unknown(userCfg, DEFAULTS, '');

  for (const [key, allowed] of Object.entries(ENUMS)) {
    if (!allowed.includes(cfg[key])) {
      warnings.push('`' + key + '` must be one of ' + allowed.join(' | ') + ' (got ' + JSON.stringify(cfg[key]) + '), falling back to "' + DEFAULTS[key] + '".');
      cfg[key] = DEFAULTS[key];
    }
  }

  if (!cfg.users.length && !cfg.user) warnings.push('`user` is empty — nothing will be rendered. Set `user: <github login>` or `users: [...]`.');
  if (cfg.users.length && cfg.user) warnings.push('`users` is set, so `user` is ignored.');

  cfg.providers = (cfg.providers || []).filter((name) => {
    if (PROVIDER_NAMES.includes(name)) return true;
    warnings.push('Unknown provider `' + name + '` (removed).');
    return false;
  });
  if (!cfg.providers.length) {
    warnings.push('No usable provider left, falling back to ' + DEFAULTS.providers.join(', ') + '.');
    cfg.providers = DEFAULTS.providers.slice();
  }

  cfg.views = (cfg.views || []).filter((v) => {
    if (VIEW_KEYS.includes(v)) return true;
    warnings.push('Unknown view `' + v + '` (removed).');
    return false;
  });
  if (!cfg.views.length) cfg.views = DEFAULTS.views.slice();
  if (!cfg.views.includes(cfg.default_view)) cfg.default_view = cfg.views[0];

  if (cfg.stats.enable) {
    cfg.stats.items = (cfg.stats.items || []).filter((k) => {
      if (STAT_KEYS.includes(k)) return true;
      warnings.push('Unknown stats item `' + k + '` (removed).');
      return false;
    });
    if (!cfg.stats.items.length) cfg.stats.items = DEFAULTS.stats.items.slice();
    if (cfg.stats.columns !== null && !(Number(cfg.stats.columns) > 0)) {
      warnings.push('`stats.columns` must be a positive number or null.');
      cfg.stats.columns = null;
    }
  }

  for (const mode of ['light', 'dark']) {
    const palette = cfg.colors[mode];
    if (!Array.isArray(palette) || palette.length !== 5 || palette.some((c) => typeof c !== 'string' || !c.trim())) {
      warnings.push('`colors.' + mode + '` must be an array of 5 CSS colours — using the default palette.');
      cfg.colors[mode] = DEFAULTS.colors[mode].slice();
    }
  }

  if (cfg.cell !== null && !(cfg.cell >= 4 && cfg.cell <= 40)) {
    warnings.push('`cell` must be between 4 and 40 (px) — using the responsive default.');
    cfg.cell = null;
  }
  if (cfg.cell_gap !== null && !(cfg.cell_gap >= 0 && cfg.cell_gap <= 12)) {
    warnings.push('`cell_gap` must be between 0 and 12 (px) — using the default.');
    cfg.cell_gap = null;
  }

  if (cfg.build_snapshot && !cfg.providers.includes('jogruber') && cfg.year_nav) {
    warnings.push('`year_nav` needs the `jogruber` provider to browse past years.');
  }
  if (cfg.year_nav && !cfg.providers.includes('jogruber')) {
    cfg.year_nav = false;
    warnings.push('`year_nav` disabled: no year-capable provider (jogruber) configured.');
  }
}

module.exports = { DEFAULTS, ENUMS, PROVIDER_NAMES, STAT_KEYS, VIEW_KEYS, loadConfig, deepMerge };
