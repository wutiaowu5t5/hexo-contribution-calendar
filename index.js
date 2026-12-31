/*
 * hexo-contribution-calendar — Hexo entry
 *
 * Hexo loads plugin files as plain scripts with a `hexo` variable in scope
 * (see hexo/dist/hexo/index.js → loadPlugin), so this file registers directly
 * instead of exporting a function.
 *
 * Registers:
 *   - routes   contribution-calendar/{core.js,calendar.js,calendar.css,config.js}
 *   - injects  the stylesheet (head_end) and the runtime (body_end)
 *   - tag      {% contribution_calendar [user=] [view=] [year=] [title=] %}
 *   - console  `hexo ghc [init|check]` — effective config / scaffold / probe providers
 *   - filter   before_generate → optional build-time snapshot
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { loadConfig } = require('./lib/config');
const { collect, probe } = require('./lib/snapshot');

const LOG = '[contribution-calendar]';
const ROUTE_DIR = 'contribution-calendar';
const CORE_FILE = path.join(__dirname, 'lib', 'core.js');
const JS_FILE = path.join(__dirname, 'lib', 'calendar.js');
const CSS_FILE = path.join(__dirname, 'lib', 'calendar.css');
const TEMPLATE_FILE = path.join(__dirname, '_config.yml');

function readAsset(file) {
  return fs.readFileSync(file, 'utf8');
}

function jsString(value) {
  // safe to embed inside <script>
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function escapeAttr(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function siteRoot() {
  const root = String((hexo.config && hexo.config.root) || '/');
  return root.slice(-1) === '/' ? root : root + '/';
}

const PKG_VERSION = require('./package.json').version;

function configScript(state) {
  const payload = Object.assign({}, state.cfg, {
    root: siteRoot(),
    version: PKG_VERSION,
    snapshot: state.snapshot || null
  });
  return 'window.__CCAL_CONFIG__=' + jsString(payload) + ';';
}

function parseTagArgs(args) {
  const out = {};
  (args || []).forEach((arg) => {
    const idx = String(arg).indexOf('=');
    if (idx === -1) return;
    out[arg.slice(0, idx).trim()] = arg.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
  });
  return out;
}

let state = null;

function getState(reload) {
  if (!state || reload) {
    const { cfg, warnings } = loadConfig(hexo);
    state = { cfg, warnings, snapshot: null };
  }
  return state;
}

// ------------------------------------------------------------ old config
function warnLegacyConfig() {
  const legacy = hexo.config && hexo.config.githubcalendar;
  if (legacy !== undefined) {
    hexo.log.warn(LOG + ' `githubcalendar:` in _config.yml belongs to the old hexo-githubcalendar plugin and is no longer read.');
    hexo.log.warn(LOG + '   → move your GitHub login to `contribution_calendar: { user: <login> }` (see the plugin README / `npx hexo ghc`).');
  }
  try {
    const pkgFile = path.join(hexo.base_dir || process.cwd(), 'package.json');
    if (fs.existsSync(pkgFile)) {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
      const deps = Object.assign({}, pkg.dependencies, pkg.devDependencies);
      if (deps['hexo-githubcalendar']) {
        hexo.log.warn(LOG + ' `hexo-githubcalendar` is still in package.json — it injects its own canvas calendar and now runs alongside this plugin.');
        hexo.log.warn(LOG + '   → remove it: npm uninstall hexo-githubcalendar');
      }
    }
  } catch (err) { /* package.json unreadable — skip the hint */ }
}

// ---------------------------------------------------------------- console
hexo.extend.console.register('ghc', 'contribution-calendar: show the effective config, scaffold it or probe the providers', {
  usage: '[init|check]',
  arguments: [{ name: 'action', desc: 'init = write _config.contribution_calendar.yml, check = probe the providers' }]
}, function (args) {
  const action = (args && args._ && args._[0]) || '';
  const st = getState(true);

  if (action === 'init') {
    const dest = path.join(hexo.base_dir || process.cwd(), '_config.contribution_calendar.yml');
    if (fs.existsSync(dest)) {
      hexo.log.warn(LOG + ' _config.contribution_calendar.yml already exists — edit it (or delete it and run `hexo ghc init` again).');
      return;
    }
    fs.writeFileSync(dest, readAsset(TEMPLATE_FILE));
    hexo.log.info(LOG + ' wrote _config.contribution_calendar.yml — fill in `user:` (it wins over the contribution_calendar: block in _config.yml).');
    return;
  }

  if (action === 'check') {
    return probe(st.cfg).then((results) => {
      if (!results.length) {
        hexo.log.warn(LOG + ' no user configured yet — set `contribution_calendar.user` first.');
        return;
      }
      hexo.log.info(LOG + ' provider probe for ' + (st.cfg.user || (st.cfg.users[0] && st.cfg.users[0].user)) + ':');
      results.forEach((r) => {
        const line = r.provider + ': ' + (r.ok ? 'OK · ' + r.days + ' days · ' + r.ms + 'ms' : 'FAILED · ' + r.error + ' · ' + r.ms + 'ms');
        if (r.ok) hexo.log.info(LOG + '   ' + line);
        else hexo.log.warn(LOG + '   ' + line);
      });
      if (st.warnings.length) {
        hexo.log.warn(LOG + ' config warnings:');
        st.warnings.forEach((w) => hexo.log.warn(LOG + '   - ' + w));
      }
    });
  }

  const view = Object.assign({}, st.cfg, { snapshot: st.snapshot ? Object.keys(st.snapshot) : null });
  hexo.log.info('Effective configuration (' + (st.cfg.enable ? 'enabled' : 'disabled') + ', v' + PKG_VERSION + '):');
  console.log(JSON.stringify(view, null, 2));
  if (st.warnings.length) {
    hexo.log.warn('Warnings:');
    st.warnings.forEach((w) => hexo.log.warn('  - ' + w));
  } else {
    hexo.log.info('No configuration warnings.');
  }
});

// ------------------------------------------------------------------ setup
warnLegacyConfig();

const st = getState(true);
const cfg = st.cfg;

if (st.warnings.length && cfg.enable && (cfg.user || cfg.users.length)) {
  hexo.log.warn(st.warnings.join('\n' + LOG + ' '));
}

if (!cfg.enable) {
  hexo.log.info(LOG + ' disabled (enable: false)');
} else if (!cfg.user && !cfg.users.length) {
  hexo.log.info(LOG + ' no `user` configured — nothing injected. Add contribution_calendar.user to _config.yml.');
} else {
  // ---------------------------------------------------------------- assets
  // NOTE: routes must be produced by a generator, not by hexo.route.set() at
  // load time — hexo's _routerRefresh() drops every route that existed before
  // the generators ran (hexo/dist/hexo/index.js). A generator also runs after
  // `before_generate`, so the snapshot below is already in place.
  hexo.extend.generator.register('contribution-calendar', function () {
    return [
      { path: ROUTE_DIR + '/core.js', data: readAsset(CORE_FILE) },
      { path: ROUTE_DIR + '/calendar.js', data: readAsset(JS_FILE) },
      { path: ROUTE_DIR + '/calendar.css', data: readAsset(CSS_FILE) },
      { path: ROUTE_DIR + '/config.js', data: configScript(state) }
    ];
  });

  // ------------------------------------------------------------- injection
  const root = siteRoot();
  const headTag = '<link rel="stylesheet" href="' + root + ROUTE_DIR + '/calendar.css">';
  const bodyTag =
    '<script src="' + root + ROUTE_DIR + '/config.js"></script>' +
    '<script src="' + root + ROUTE_DIR + '/core.js"></script>' +
    '<script defer src="' + root + ROUTE_DIR + '/calendar.js"></script>';

  hexo.extend.injector.register('head_end', headTag, 'default');

  // `pages` is a whitelist evaluated in the browser, so when it is set the
  // runtime has to be on every page (it is tiny; it mounts only where allowed).
  if (!cfg.home_only || cfg.pages.length) {
    hexo.extend.injector.register('body_end', bodyTag, 'default');
  } else {
    hexo.extend.injector.register('body_end', bodyTag, 'home');
    if (cfg.tag) {
      // the tag works on any post/page, so the runtime must be there too
      hexo.extend.injector.register('body_end', bodyTag, 'post');
      hexo.extend.injector.register('body_end', bodyTag, 'page');
    }
  }

  // ------------------------------------------------------------------- tag
  // Registered even when `tag: false`: an unknown tag is a Nunjucks build
  // error, so a disabled tag must degrade (empty + warning), not break the site.
  let warnedTag = false;
  hexo.extend.tag.register('contribution_calendar', function (args) {
    if (!cfg.tag) {
      if (!warnedTag) {
        warnedTag = true;
        hexo.log.warn(LOG + ' {% contribution_calendar %} used but `tag: false` — enable it in the config.');
      }
      return '';
    }
    const opts = parseTagArgs(args);
    const attrs = ['data-ccal-tag="1"'];
    ['user', 'view', 'year', 'title'].forEach((key) => {
      if (opts[key]) attrs.push('data-ccal-' + key + '="' + escapeAttr(opts[key]) + '"');
    });
    return '<div class="ccal-tag" ' + attrs.join(' ') + '></div>';
  });

  // ------------------------------------------------------- build snapshot
  if (cfg.build_snapshot) {
    hexo.extend.filter.register('before_generate', function () {
      return collect(hexo, cfg)
        .then((map) => {
          state.snapshot = map;
          const names = Object.keys(map);
          hexo.log.info(LOG + ' snapshot ready for ' + (names.length ? names.join(', ') : 'nobody'));
        })
        .catch((err) => {
          hexo.log.warn(LOG + ' snapshot failed: ' + (err && err.message ? err.message : err));
        });
    }, 9);
  }
}
