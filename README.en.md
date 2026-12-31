# hexo-contribution-calendar

A **GitHub contribution calendar** card for Hexo blogs: heatmap + monthly-bar views, two data providers with automatic fallback, localStorage cache, optional build-time snapshot, zh-CN / English UI, light & dark themes, and full mouse / keyboard / touch interaction. **Everything is configured in YAML — you never edit the source.**

[中文说明](./README.md)

## Highlights

- **No front-end dependencies.** A hand-written DOM + CSS Grid widget: no canvas drawing, no runtime `<style>` injection. The browser lays out the 371 cells, so DPI, zoom and narrow-screen scrolling take care of themselves.
- **Colours are CSS variables.** Five shades `--ccal-l0…l4`; `[data-theme="dark"]` only swaps variables, so switching themes costs no redraw. You can also derive the palette from your theme's accent colour (`colors.follow_theme`).
- **Two providers, automatic fallback.** `circle-api` (hexo-circle-of-friends shape) → `jogruber` (github-contributions-api). 8 s timeout per provider, then retries with back-off (`retry`, `retry_delay`).
- **Three data sources.** Fresh cache (30 min) → build snapshot (zero requests on first paint) → live fetch. Stale cache is rendered first and refreshed in the background.
- **Interaction.** Hover/tap tooltips, week totals, column/row highlight, drag-to-sum a date range, click a stat to light up its days, clickable month labels, per-cell keyboard navigation, `↻` refresh, `◎` jump to today, share, `‹ year ›` switcher, heatmap ↔ monthly bars.
- **Responsive.** Cell size 12 / 11 / 10 / 9 px; stats grid 6 → 3 columns; the heatmap scrolls inside the card on narrow screens with a fade hint.
- **Accessible.** `aria-label` summary, arrow keys + Home/End + Enter/Esc, animations off under `prefers-reduced-motion`, `forced-colors` fallback.
- **Multi-user.** `users: [a, b]` renders several cards.
- **Tag plugin.** `{% contribution_calendar %}` inserts a calendar in any post or page.

## Install

```bash
npm install hexo-contribution-calendar
```

Requires Hexo ≥ 6 and Node ≥ 18.

## Quick start

Add to your site's `_config.yml`:

```yaml
contribution_calendar:
  enable: true
  user: your-github-login
```

After `hexo generate` the card appears on the home page (before `#recent-posts` by default). Or keep a dedicated config file:

```bash
cp node_modules/hexo-contribution-calendar/_config.yml _config.contribution_calendar.yml
```

`_config.contribution_calendar.yml` wins over the `_config.yml` block (with or without the `contribution_calendar:` wrapper).

Print the effective configuration (merged defaults + validation warnings):

```bash
npx hexo ghc
```

## Configuration

Every key is optional; these are the defaults.

### Basics

| Key | Default | Description |
| --- | --- | --- |
| `enable` | `true` | master switch |
| `user` | `''` | GitHub login (required unless `users` is set) |
| `users` | `[]` | several cards at once; ignores `user` |
| `title` | `''` | card title; empty = localized default |
| `year` | `null` | initial year (e.g. `2025`); `null` = last 12 months |

### Mounting

| Key | Default | Description |
| --- | --- | --- |
| `home_only` | `true` | inject on the home page only; `false` = every page |
| `mount` | `'#recent-posts'` | host container selector |
| `position` | `'before'` | `before` / `after` / `append` |
| `tag` | `true` | enable `{% contribution_calendar %}` (also injects the runtime on posts/pages) |

### Data

| Key | Default | Description |
| --- | --- | --- |
| `providers` | `[circle-api, jogruber]` | order = fallback order |
| `api` | `''` | custom circle-api style endpoint, empty = built-in |
| `timeout` | `8000` | per-request timeout in ms |
| `cache_minutes` | `30` | localStorage TTL |
| `lazy` | `true` | load when the card nears the viewport; `false` or a rootMargin string (`'300px'`) |
| `retry` | `1` | automatic retries after a failed load |
| `retry_delay` | `1500` | ms between retries |
| `build_snapshot` | `false` | fetch once while generating → zero requests on first paint |
| `year_nav` | `true` | `‹ year ›` switcher (needs `jogruber`; auto-disabled with a warning otherwise) |

### Look

| Key | Default | Description |
| --- | --- | --- |
| `cell` | `null` | cell size in px; `null` = responsive 12/11/10/9 |
| `cell_gap` | `null` | gap in px; `null` = 3/2 |
| `radius` | `null` | card radius in px; `null` = 8 |
| `week_start` | `'sunday'` | `sunday` / `monday` |
| `colors.follow_theme` | `false` | derive the four shades from a theme CSS variable |
| `colors.theme_var` | `'--anzhiyu-main'` | variable to read |
| `colors.light` / `.dark` | blue palette | exactly 5 colours (index 0 = no contribution) |
| `theme_adapter` | `'butterfly'` | `butterfly` inherits the theme card background/text; `none` = self-contained panel following `prefers-color-scheme` |

### Stats

| Key | Default | Description |
| --- | --- | --- |
| `stats.enable` | `true` | switch |
| `stats.items` | `[total, last30, last7, current_streak, longest_streak, best_day]` | any of `total`, `last30`, `last7`, `current_streak`, `longest_streak`, `best_day`, `last_commit`, `top_weekday`, `weekday_ratio`, `avg_per_day` |
| `stats.columns` | `null` | `null` = auto, or a number |
| `compare_last_visit` | `true` | show “+N since your last visit” |
| `badges.enable` | `true` | achievement badges |
| `badges.streak` | `[7, 30]` | day thresholds (only the highest reached is shown) |
| `badges.best_day` | `[10, 25]` | commits-per-day thresholds |
| `badges.total` | `[365, 1000]` | totals thresholds |

### Views & interaction

| Key | Default | Description |
| --- | --- | --- |
| `views` | `[heatmap, bar]` | any of them; a single view hides the switcher |
| `default_view` | `'heatmap'` | initial view |
| `remember_view` | `true` | remember the chosen view |
| `tooltip` | `true` | hover/tap tooltip |
| `click_to_github` | `true` | click a cell to open that day on GitHub |
| `keyboard` | `true` | arrows / Home / End / Enter inside the grid |
| `hotkeys` | `true` | page hotkeys: `t` today, `r` refresh, `[` `]` year |
| `week_summary` | `true` | week total while hovering |
| `hover_highlight` | `true` | light up the hovered week column + weekday row |
| `range_select` | `true` | drag to sum a date range (mouse / pen) |
| `today_button` | `true` | “jump to today” button |
| `scroll_to_today` | `'auto'` | `auto` (only when overflowing) / `always` / `never` |
| `share` | `true` | share button |
| `share_mode` | `'auto'` | `auto` (native on touch, clipboard on desktop) / `native` / `clipboard` |

### Misc

| Key | Default | Description |
| --- | --- | --- |
| `animation` | `true` | count-up numbers and fade-in (off under `prefers-reduced-motion`) |
| `skeleton` | `true` | loading skeleton |
| `locale` | `'zh-CN'` | `zh-CN` / `en` |
| `locale_overrides` | `{}` | override any string, dotted path keys, e.g. `{"stats.total": "Total"}` |
| `debug` | `false` | verbose logging |

## Interaction cheat-sheet

| Action | Result |
| --- | --- |
| Hover / tap a cell | tooltip (week total, commits, date) + column/row highlight |
| Click a cell | open that day's contributions on GitHub |
| Press and drag | range summary: `from – to · days · total · avg` |
| Click a stat card | highlight its days (streak / best day / last 30 days…); click again to clear |
| Click a month label | highlight and scroll to that month |
| Focus the grid, press arrows | move cell by cell; `Home`/`End`; `Enter`/space opens; `Esc` clears |
| `↻` | force refresh, bypassing cache |
| `◎` | jump to today |
| `↗` | share (native sheet or clipboard) |
| `‹ year ›` | cycle: past year ↔ calendar years |
| heatmap / monthly bars | switch views (remembered) |
| `t` / `r` / `[` `]` | page hotkeys (ignored inside inputs) |

## Switching years

`‹ year ›` cycles between the rolling last-12-months view and calendar years (via jogruber's `?y=`). **The card
keeps the same height** across the switch:

- both modes render the same number of stat tiles — a named year relabels 近 30 天 / 近 7 天 as 年末 30 天 / 年末 7 天
  (`Final 30 days` / `Final 7 days`) and computes them over that year's last 30 / 7 days;
- the line under the tiles is always there: the rolling window shows “较上次访问 +N 次”, a named year shows
  `统计区间 2025.01.01 → 2025.12.31 · 共 365 天`; the last-visit memory is only read/written for the rolling window;
- skeleton tiles have the same three lines as real tiles, so the loading state is already the final height;
- the heatmap scroller reserves the horizontal scrollbar height, so a 53-week and a 54-week window match;
- for a named year, “last N days” and the current streak count up to today only (a full-year payload includes
  future zero days).

## Providers

Tried in `providers` order:

1. **`circle-api`** — hexo-circle-of-friends shape: `{ contributions: [[{date,count}, …], …] }`. The default URL is a public deployment; override with `api`.
2. **`jogruber`** — `https://github-contributions-api.jogruber.de/v4/<user>?y=last` (or `?y=2025`). The only one that can serve past years.

Data is cached per `user + year` in `localStorage` (`ccal:v1:<user>:<year|last>`), TTL `cache_minutes`.

**Why is everything grey?** GitHub does not count private-repository contributions by default. Enable *Include private contributions on my profile* in your GitHub profile settings — nothing to do with this plugin.

## Build-time snapshot

```yaml
contribution_calendar:
  user: your-login
  build_snapshot: true
```

During `hexo generate` the plugin fetches once, stores it in `.contribution-calendar.cache.json` (site root — add it to `.gitignore`) and inlines it into the page config. The first paint then needs no request at all and works offline / when the APIs are down. A failed fetch only warns — it never breaks the build; the cache is reused for `cache_minutes`. The `↻` button still performs a real request.

## Tag plugin

In any post or page:

```markdown
{% contribution_calendar %}
```

Per-instance overrides:

```markdown
{% contribution_calendar user=torvalds view=bar year=2025 title="Torvalds' contributions" %}
```

| Argument | Description |
| --- | --- |
| `user` | overrides `user` |
| `view` | `heatmap` / `bar` |
| `year` | initial year |
| `title` | card title |

> With `tag: false` the tag is not rendered as a widget; the build only logs a warning (it never fails).

## Theming

- `theme_adapter: butterfly` (default) uses `--card-bg`, `--font-color`, `--card-box-shadow`, so the card looks like any other card of the theme.
- `theme_adapter: none` ships its own light/dark panel driven by `prefers-color-scheme`.
- Custom palettes: `colors.light` / `colors.dark` (5 colours each).
- Follow the theme accent: `colors.follow_theme: true` + `colors.theme_var: '--your-main-colour'`.

## Debugging

Enable with `debug: true`, `localStorage.ccal_debug = '1'`, or `?ccal_debug` in the URL. The console shows boot → mount → each fetch with timings → grid/stats render.

## FAQ

- **Config changes are ignored**: `hexo server` does not watch `_config.yml` — restart it, or run `npx hexo clean && npx hexo generate`.
- **No year switcher**: keep `jogruber` in `providers`.
- **Force fresh data**: press `↻`, or clear `ccal:v1:*` from `localStorage`.
- **No requests at all**: `build_snapshot: true`.
- **Style clashes with the theme**: every selector lives under `.ccal-*`; `theme_adapter: none` isolates it further.

## Development

```bash
git clone https://github.com/wutiaowu5t5/hexo-contribution-calendar.git
cd hexo-contribution-calendar
npm install
npm test          # node:test: config merge/validation + payload parsing
```

Try it inside a Hexo site with `npm install ../hexo-contribution-calendar`.

## License

MIT
