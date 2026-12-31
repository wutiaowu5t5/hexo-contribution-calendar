'use strict';

/**
 * Build-time snapshot (optional, `build_snapshot: true`) + provider probe for
 * `hexo ghc check`.
 *
 * While `hexo generate` runs, fetch each user's contributions once and hand the
 * result to the browser as part of the injected config. The first paint then
 * needs no network request, and the widget still works when the public APIs are
 * down or the visitor is offline.
 *
 * The cache lives in `<site>/.contribution-calendar.cache.json` and honours
 * `cache_minutes`. Errors are swallowed (a warning is logged) — a snapshot
 * failure must never break a build.
 */

const fs = require('fs');
const path = require('path');

const CACHE_FILE = '.contribution-calendar.cache.json';

function pick(obj, dotted) {
  if (!dotted) return obj;
  let cur = obj;
  for (const key of String(dotted).split('.')) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[key];
  }
  return cur;
}

function parseBody(providerName, json, cfg) {
  const out = [];
  if (providerName === 'custom') {
    const cp = (cfg && cfg.custom_provider) || {};
    const raw = pick(json, cp.path || '');
    if (!Array.isArray(raw)) throw new Error('unexpected payload (custom)');
    const list = cp.nested ? raw.flat().filter(Boolean) : raw.filter(Boolean);
    for (const item of list) {
      const date = item[cp.date_key || 'date'];
      if (!date) continue;
      out.push({ date: String(date), count: Number(item[cp.count_key || 'count']) || 0, level: item.level });
    }
  } else if (providerName === 'circle-api') {
    const weeks = json && json.contributions;
    if (!Array.isArray(weeks)) throw new Error('unexpected payload (circle-api)');
    for (const week of weeks) {
      if (!Array.isArray(week)) continue;
      for (const day of week) if (day && day.date) out.push(day);
    }
  } else {
    const days = json && json.contributions;
    if (!Array.isArray(days)) throw new Error('unexpected payload (' + providerName + ')');
    for (const day of days) if (day && day.date) out.push(day);
  }
  // normalise + sort + dedupe
  const map = new Map();
  for (const d of out) {
    const prev = map.get(d.date);
    map.set(d.date, {
      date: d.date,
      count: (prev ? prev.count : 0) + (Number(d.count) || 0),
      level: d.level !== undefined ? d.level : prev && prev.level
    });
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function buildUrl(provider, cfg, user, year) {
  if (provider === 'circle-api') {
    const base = cfg.api || 'https://hexo-circle-of-friends-api-jade.vercel.app/api';
    return base + (base.indexOf('?') === -1 ? '?' : '&') + 'user=' + encodeURIComponent(user);
  }
  if (provider === 'custom') {
    const tpl = (cfg.custom_provider && cfg.custom_provider.url) || '';
    return tpl
      .replace(/\{user\}/g, encodeURIComponent(user))
      .replace(/\{year\}/g, year === null || year === undefined ? 'last' : String(year));
  }
  return 'https://github-contributions-api.jogruber.de/v4/' + encodeURIComponent(user) + '?y=' +
    (year === null || year === undefined ? 'last' : year);
}

async function fetchJson(url, timeout) {
  if (typeof fetch !== 'function') throw new Error('global fetch is unavailable (Node >= 18 required)');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDays(provider, cfg, user, year) {
  const json = await fetchJson(buildUrl(provider, cfg, user, year), cfg.timeout);
  const days = parseBody(provider, json, cfg);
  if (!days.length) throw new Error('empty contributions');
  return days;
}

function readCache(baseDir) {
  try {
    const raw = fs.readFileSync(path.join(baseDir, CACHE_FILE), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && parsed.users ? parsed : { users: {} };
  } catch (err) {
    return { users: {} };
  }
}

function writeCache(baseDir, cache) {
  try {
    fs.writeFileSync(path.join(baseDir, CACHE_FILE), JSON.stringify(cache));
  } catch (err) {
    /* read-only fs — the snapshot simply is not persisted */
  }
}

function userList(cfg) {
  const list = cfg.users && cfg.users.length ? cfg.users : [cfg.user];
  return list.map((u) => (u && typeof u === 'object' ? u.user : u)).filter(Boolean);
}

/**
 * @returns {Promise<Object>} map of user → { ts, days, provider } for the last 12 months
 */
async function collect(hexo, cfg) {
  const baseDir = hexo.base_dir || process.cwd();
  const ttl = Math.max(0, Number(cfg.cache_minutes) || 0) * 60 * 1000;
  const cache = readCache(baseDir);
  const wanted = userList(cfg);
  const result = {};
  let dirty = false;

  for (const user of wanted) {
    const hit = cache.users[user];
    if (hit && ttl > 0 && Date.now() - hit.ts < ttl && Array.isArray(hit.days) && hit.days.length) {
      result[user] = hit;
      hexo.log.debug('[contribution-calendar] snapshot cache hit for %s (%d days)', user, hit.days.length);
      continue;
    }
    let ok = false;
    for (const provider of cfg.providers) {
      try {
        const days = await fetchDays(provider, cfg, user, null);
        result[user] = { ts: Date.now(), days, provider };
        cache.users[user] = result[user];
        dirty = true;
        ok = true;
        hexo.log.info('[contribution-calendar] snapshot: %s ← %s (%d days)', user, provider, days.length);
        break;
      } catch (err) {
        hexo.log.warn('[contribution-calendar] snapshot provider %s failed for %s: %s', provider, user, err.message);
      }
    }
    if (!ok && hit && Array.isArray(hit.days) && hit.days.length) {
      result[user] = hit; // stale beats nothing
      hexo.log.warn('[contribution-calendar] snapshot: using stale cache for %s', user);
    }
  }

  if (dirty) writeCache(baseDir, cache);
  return result;
}

/**
 * Try every configured provider once (for `hexo ghc check`).
 * @returns {Promise<Array<{provider, ok, days, ms, error}>>}
 */
async function probe(cfg) {
  const user = userList(cfg)[0] || '';
  const out = [];
  if (!user) return out;
  for (const provider of cfg.providers) {
    const started = Date.now();
    try {
      const days = await fetchDays(provider, cfg, user, null);
      out.push({ provider, ok: true, days: days.length, ms: Date.now() - started });
    } catch (err) {
      out.push({ provider, ok: false, days: 0, ms: Date.now() - started, error: err.message });
    }
  }
  return out;
}

module.exports = { collect, parseBody, probe, buildUrl, userList };
