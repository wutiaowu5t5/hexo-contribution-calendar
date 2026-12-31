'use strict';

/**
 * Build-time snapshot (optional, `build_snapshot: true`).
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

function parseBody(providerName, json) {
  const out = [];
  if (providerName === 'circle-api') {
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

function buildUrls(provider, cfg, user) {
  if (provider === 'circle-api') {
    const base = cfg.api || 'https://hexo-circle-of-friends-api-jade.vercel.app/api';
    return base + '?user=' + encodeURIComponent(user);
  }
  return 'https://github-contributions-api.jogruber.de/v4/' + encodeURIComponent(user) + '?y=last';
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

async function fetchDays(provider, cfg, user) {
  const json = await fetchJson(buildUrls(provider, cfg, user), cfg.timeout);
  const days = parseBody(provider, json);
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

/**
 * @returns {Promise<Object>} map of user → { ts, days, provider } for the last 12 months
 */
async function collect(hexo, cfg) {
  const baseDir = hexo.base_dir || process.cwd();
  const ttl = Math.max(0, Number(cfg.cache_minutes) || 0) * 60 * 1000;
  const cache = readCache(baseDir);
  const list = cfg.users.length ? cfg.users : [cfg.user];
  const wanted = list.filter(Boolean);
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
        const days = await fetchDays(provider, cfg, user);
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

module.exports = { collect, parseBody };
