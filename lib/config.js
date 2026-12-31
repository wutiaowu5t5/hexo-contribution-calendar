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

const PRESETS = {
  github: {
    light: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
    dark: ['#2d333b', '#0e4429', '#006d32', '#26a641', '#39d353']
  },
  ocean: {
    light: ['#ebedf0', '#bcd9ff', '#8bbdff', '#4f93f5', '#1f6feb'],
    dark: ['#2a2a2a', '#123a5e', '#1c5c9c', '#3a86d9', '#79c0ff']
  },
  green: {
    light: ['#ebedf0', '#c6e9c9', '#8fd694', '#4caf50', '#2e7d32'],
    dark: ['#2a2a2a', '#14361f', '#1e5b31', '#2f8f4a', '#5fd47e']
  },
  purple: {
    light: ['#ebedf0', '#e0c7ff', '#c59bff', '#9b5de5', '#6a2fb8'],
    dark: ['#2a2a2a', '#2e1a47', '#4b2a73', '#7a4bb0', '#c59bff']
  },
  neon: {
    light: ['#ebedf0', '#ffe0a3', '#ffb84d', '#ff8a00', '#e05300'],
    dark: ['#2a2a2a', '#3d2a00', '#7a4a00', '#ff9f1a', '#ffd166']
  }
};

const DEFAULTS = {
  // -------- identity --------
  enable: true,
  user: '',                 // GitHub login, e.g. 'wutiaowu5t5'
  users: [],                // multiple cards: ['a', 'b'] or [{ user, title, view, year }]
  title: '',                // card title; empty = localized default
  year: null,               // initial year (number) or null = the last 12 months

  // -------- where to mount --------
  home_only: true,          // only inject on the home page (set false to inject on every page)
  pages: [],                // explicit page whitelist, overrides home_only. Exact paths or "regex:^/posts/"
  mount: '#recent-posts',   // CSS selector of the container
  position: 'before',       // before | after | append
  tag: true,                // enable the {% contribution_calendar %} tag plugin

  // -------- data --------
  providers: ['circle-api', 'jogruber'], // tried in order, first success wins ('custom' allowed)
  api: '',                  // override the circle-api endpoint (must return {contributions: [[{date,count}]]})
  custom_provider: {        // used when `providers` contains 'custom'
    url: '',                // supports {user} and {year} placeholders
    path: '',               // dot path to the array, e.g. 'data.contributions'; empty = the root
    nested: false,          // true = array of weeks (array of arrays), like circle-api
    date_key: 'date',
    count_key: 'count'
  },
  timeout: 8000,
  cache_minutes: 30,        // localStorage TTL
  lazy: true,               // true | false | rootMargin string
  retry: 1,                 // automatic retries after a failed load
  retry_delay: 1500,        // ms between retries
  build_snapshot: false,    // fetch a snapshot while generating, so the first paint needs no request
  year_nav: true,           // ‹ year › switcher (needs a year-capable provider, i.e. jogruber)
  compare_yoy: false,       // year-over-year line (needs jogruber to fetch the previous year)
  timezone: '',             // IANA zone for "today" (e.g. 'Asia/Shanghai'); empty = visitor's local time

  // -------- look --------
  cell: null,               // px; null = responsive default (12 / 11 / 10 / 9)
  cell_gap: null,           // px; null = responsive default (3 / 2)
  radius: null,             // px; null = theme default (8)
  week_start: 'sunday',     // sunday | monday
  goal: 0,                  // commits target shown by the `goal` stat tile (0 = off)
  colors: {
    preset: '',             // github | ocean | green | purple | neon ('' = custom light/dark below)
    follow_theme: false,    // derive the 4 shades from a theme CSS variable
    theme_var: '--anzhiyu-main',
    light: ['#ebedf0', '#bcd9ff', '#8bbdff', '#4f93f5', '#1f6feb'],
    dark: ['#2a2a2a', '#123a5e', '#1c5c9c', '#3a86d9', '#79c0ff'],
    thresholds: [],         // 4 ascending commit counts → levels 1..4 (empty = API level, else relative)
    dark_mode: 'auto',      // auto | theme ([data-theme="dark"]) | media (prefers-color-scheme)
    dark_selector: ''       // custom CSS selector for dark mode, e.g. 'body.dark'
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
  views: ['heatmap', 'bar'], // any of: heatmap, bar, weekday
  default_view: 'heatmap',
  remember_view: true,
  tooltip: true,
  click_to_github: true,
  keyboard: true,           // arrow keys inside the grid
  hotkeys: true,            // t = today, r = refresh, [ / ] = year
  week_summary: true,       // "this week: 3/1 – 3/7 · 5 commits"
  hover_highlight: true,    // highlight the hovered week column + weekday row
  range_select: true,       // drag across cells for a range summary (mouse / pen)
  range_input: false,       // show two <input type="date"> under the card (driven by ?ccal_from/&ccal_to too)
  today_button: true,
  scroll_to_today: 'auto',  // auto (only when overflowing) | always | never
  share: true,
  share_mode: 'auto',       // auto | native | clipboard
  export: true,             // download the calendar as an SVG poster

  // -------- misc --------
  animation: true,
  skeleton: true,
  locale: 'zh-CN',          // zh-CN | en | auto (= hexo.config.language)
  locale_overrides: {},     // { "stats.total": "Total", "notice.error": "..." }
  debug: false              // or localStorage.ccal_debug = '1' / ?ccal_debug
};

const ENUMS = {
  position: ['before', 'after', 'append'],
  week_start: ['sunday', 'monday'],
  theme_adapter: ['butterfly', 'none'],
  scroll_to_today: ['auto', 'always', 'never'],
  share_mode: ['auto', 'native', 'clipboard'],
  locale: ['zh-CN', 'en', 'auto']
};

const PROVIDER_NAMES = ['circle-api', 'jogruber', 'custom'];
const STAT_KEYS = [
  'total', 'last30', 'last7', 'this_week', 'this_month', 'current_streak', 'longest_streak',
  'best_day', 'last_commit', 'top_weekday', 'weekday_ratio', 'avg_per_day', 'goal'
];
const VIEW_KEYS = ['heatmap', 'bar', 'weekday'];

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

function resolveAutoLocale(language) {
  const list = Array.isArray(language) ? language : [language];
  for (const item of list) {
    const lang = String(item || '').trim().toLowerCase();
    if (!lang) continue;
    if (lang.startsWith('zh')) return 'zh-CN';
    return 'en';
  }
  return 'zh-CN';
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

  if (cfg.locale === 'auto') cfg.locale = resolveAutoLocale(hexo.config && hexo.config.language);

  return { cfg, warnings };
}

function normalize(cfg) {
  // users: comma separated string, array of strings, or array of { user, title, view, year }
  let raw = cfg.users;
  if (typeof raw === 'string') raw = raw.split(',');
  if (!Array.isArray(raw)) raw = [];
  const users = [];
  for (const entry of raw) {
    if (isObject(entry)) {
      const login = String(entry.user || entry.login || '').trim().replace(/^@/, '');
      if (!login) continue;
      const item = { user: login };
      if (entry.title !== undefined) item.title = String(entry.title);
      if (entry.view !== undefined) item.view = String(entry.view);
      if (entry.year !== undefined && entry.year !== null && entry.year !== '') item.year = Number(entry.year);
      users.push(item);
    } else {
      const login = String(entry || '').trim().replace(/^@/, '');
      if (login) users.push({ user: login });
    }
  }
  const seen = new Set();
  cfg.users = users.filter((u) => {
    if (seen.has(u.user)) return false;
    seen.add(u.user);
    return true;
  });

  if (typeof cfg.user === 'string') cfg.user = cfg.user.trim().replace(/^@/, '');

  if (Array.isArray(cfg.providers)) cfg.providers = cfg.providers.map((p) => String(p).trim());
  if (Array.isArray(cfg.views)) cfg.views = cfg.views.map((v) => String(v).trim());
  if (typeof cfg.pages === 'string') cfg.pages = [cfg.pages];
  if (!Array.isArray(cfg.pages)) cfg.pages = [];
  cfg.pages = cfg.pages.map((p) => String(p).trim()).filter(Boolean);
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
  cfg.goal = Math.max(0, Math.floor(toNum(cfg.goal, 0)));
  if (cfg.year !== null && cfg.year !== undefined && cfg.year !== '') cfg.year = toNum(cfg.year, null);
  else cfg.year = null;
  if (typeof cfg.timezone === 'string') cfg.timezone = cfg.timezone.trim();
  if (cfg.colors) {
    if (!Array.isArray(cfg.colors.thresholds)) cfg.colors.thresholds = [];
    cfg.colors.thresholds = cfg.colors.thresholds.map((n) => Number(n));
    if (typeof cfg.colors.preset === 'string') cfg.colors.preset = cfg.colors.preset.trim().toLowerCase();
    if (typeof cfg.colors.dark_selector === 'string') cfg.colors.dark_selector = cfg.colors.dark_selector.trim();
  }
  if (cfg.custom_provider && typeof cfg.custom_provider === 'object') {
    cfg.custom_provider.date_key = String(cfg.custom_provider.date_key || 'date');
    cfg.custom_provider.count_key = String(cfg.custom_provider.count_key || 'count');
    cfg.custom_provider.path = String(cfg.custom_provider.path || '');
    cfg.custom_provider.url = String(cfg.custom_provider.url || '');
    cfg.custom_provider.nested = !!cfg.custom_provider.nested;
  }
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
    if (!PROVIDER_NAMES.includes(name)) {
      warnings.push('Unknown provider `' + name + '` (removed).');
      return false;
    }
    if (name === 'custom' && !cfg.custom_provider.url) {
      warnings.push('Provider `custom` needs `custom_provider.url` (removed).');
      return false;
    }
    return true;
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
  if (cfg.stats.items.includes('goal') && !(cfg.goal > 0)) {
    warnings.push('Stats item `goal` is listed but `goal` is 0 — the tile stays empty. Set `goal: 365` or remove the item.');
  }

  // colour preset → palette unless the user set an explicit palette
  const colors = cfg.colors;
  const userColors = (userCfg && isObject(userCfg.colors)) ? userCfg.colors : {};
  if (colors.preset) {
    const preset = PRESETS[colors.preset];
    if (!preset) {
      warnings.push('Unknown `colors.preset` "' + colors.preset + '" (ignored). Available: ' + Object.keys(PRESETS).join(', '));
      colors.preset = '';
    } else {
      if (!Array.isArray(userColors.light)) colors.light = preset.light.slice();
      if (!Array.isArray(userColors.dark)) colors.dark = preset.dark.slice();
    }
  }
  for (const mode of ['light', 'dark']) {
    const palette = colors[mode];
    if (!Array.isArray(palette) || palette.length !== 5 || palette.some((c) => typeof c !== 'string' || !c.trim())) {
      warnings.push('`colors.' + mode + '` must be an array of 5 CSS colours — using the default palette.');
      colors[mode] = DEFAULTS.colors[mode].slice();
    }
  }
  const thr = colors.thresholds || [];
  if (thr.length) {
    const ok = thr.length === 4 && thr.every((n) => Number.isFinite(n) && n > 0) &&
      thr.every((n, i) => i === 0 || n > thr[i - 1]);
    if (!ok) {
      warnings.push('`colors.thresholds` must be 4 ascending positive numbers (e.g. [1, 5, 12, 20]) — ignored.');
      colors.thresholds = [];
    }
  }
  if (!['auto', 'theme', 'media'].includes(colors.dark_mode)) {
    warnings.push('`colors.dark_mode` must be auto | theme | media — using auto.');
    colors.dark_mode = 'auto';
  }

  if (cfg.cell !== null && !(cfg.cell >= 4 && cfg.cell <= 40)) {
    warnings.push('`cell` must be between 4 and 40 (px) — using the responsive default.');
    cfg.cell = null;
  }
  if (cfg.cell_gap !== null && !(cfg.cell_gap >= 0 && cfg.cell_gap <= 12)) {
    warnings.push('`cell_gap` must be between 0 and 12 (px) — using the default.');
    cfg.cell_gap = null;
  }

  if (cfg.timezone) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: cfg.timezone });
    } catch (err) {
      warnings.push('`timezone` "' + cfg.timezone + '" is not a valid IANA timezone — using the visitor\'s local time.');
      cfg.timezone = '';
    }
  }

  if (cfg.year_nav && !cfg.providers.includes('jogruber')) {
    cfg.year_nav = false;
    warnings.push('`year_nav` disabled: no year-capable provider (jogruber) configured.');
  }
  if (cfg.compare_yoy && !cfg.providers.includes('jogruber')) {
    cfg.compare_yoy = false;
    warnings.push('`compare_yoy` disabled: it needs the `jogruber` provider to fetch the previous year.');
  }
  if (cfg.colors.dark_selector && cfg.colors.dark_selector.indexOf('}') !== -1) {
    warnings.push('`colors.dark_selector` contains "}" — ignored.');
    cfg.colors.dark_selector = '';
  }
}

module.exports = {
  DEFAULTS, ENUMS, PRESETS, PROVIDER_NAMES, STAT_KEYS, VIEW_KEYS,
  loadConfig, deepMerge, resolveAutoLocale
};
