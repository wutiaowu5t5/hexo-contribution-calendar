# hexo-contribution-calendar

A **GitHub contribution calendar** card for Hexo blogs: heatmap / monthly-bar / weekday views, two data providers with automatic fallback (plus a custom-JSON provider), localStorage cache, optional build-time snapshot, year-over-year compare and yearly goal, zh-CN / English UI, light & dark themes with a custom dark selector, SVG export, and full mouse / keyboard / touch interaction. **Everything is configured in YAML — you never edit the source.**

[中文说明](./README.md)

| Heatmap (light) | Dark mode |
| --- | --- |
| ![Heatmap](./docs/screenshots/light.png) | ![Dark mode](./docs/screenshots/dark.png) |
| **Monthly bars** | **Weekday distribution** |
| ![Monthly bars](./docs/screenshots/bars.png) | ![Weekday distribution](./docs/screenshots/weekday.png) |

> Screenshots are real renders of one config; the numbers come from a generated demo dataset.

## Highlights

- **No front-end dependencies.** A hand-written DOM + CSS Grid widget: no canvas drawing, no runtime `<style>` injection. The browser lays out the 371 cells, so DPI, zoom and narrow-screen scrolling take care of themselves.
- **Colours are CSS variables.** Five shades `--ccal-l0…l4`; `[data-theme="dark"]` only swaps variables, so switching themes costs no redraw. You can also derive the palette from your theme's accent colour (`colors.follow_theme`).
- **Two providers, automatic fallback.** `circle-api` (hexo-circle-of-friends shape) → `jogruber` (github-contributions-api). 8 s timeout per provider, then retries with back-off (`retry`, `retry_delay`).
- **Three data sources.** Fresh cache (30 min) → build snapshot (zero requests on first paint) → live fetch. Stale cache is rendered first and refreshed in the background.
- **Three views.** Heatmap, monthly bars and weekday distribution (commits per weekday) — pick any in `views`.
- **Year-over-year & goal.** `compare_yoy: true` appends “YoY +12%” to the compare line (fetches the previous year, needs `jogruber`); `goal: 365` adds a goal stat tile with a progress bar.
- **Interaction.** Hover/tap tooltips, week totals, column/row highlight, drag-to-sum a date range, date inputs (`range_input`) or URL `?ccal_from=&ccal_to=`, click a stat to light up its days, clickable month labels, per-cell keyboard navigation, `↻` refresh, `◎` jump to today, share, SVG poster export, `‹ year ›` switcher, view switcher.
- **Responsive.** Cell size 12 / 11 / 10 / 9 px; stats grid 6 → 3 columns; the heatmap scrolls inside the card on narrow screens with a fade hint; the action row wraps and nothing overflows even at 320 px.
- **Light/dark.** `colors.preset` (5 palettes); `colors.dark_mode` picks `[data-theme="dark"]` or `prefers-color-scheme`, and `colors.dark_selector` lets non-Butterfly themes follow their own dark class.
- **Explicit colour scale.** `colors.thresholds: [1, 5, 12, 20]` defines the four shades instead of trusting the API's `level`.
- **Future days don't pretend to be zeros.** In a calendar-year view, cells after today are drawn as a hollow outline and left out of every figure.
- **Timezone.** `timezone: 'Asia/Shanghai'` fixes what “today” means for readers in other zones.
- **Accessible.** `aria-label` summary, an `aria-live` region that announces the focused cell, `role="status"` notices, arrow keys + Home/End + Enter/Esc, animations off under `prefers-reduced-motion`, `forced-colors` fallback.
- **Print.** `@media print` drops shadows and masks while keeping colours.
- **Multi-user.** `users: [a, b]` or `users: [{ user: a, title: 'Me', view: bar, year: 2025 }]` (per-card title/view/year).
- **Page whitelist.** `pages: ['/', '/about/', 'regex:^/posts/']` is more precise than `home_only`.
- **Custom provider.** `providers: [custom]` + `custom_provider` accepts any JSON shape.
- **Tag plugin.** `{% contribution_calendar %}` inserts a calendar in any post or page.
- **Unit tested.** The pure logic lives in `lib/core.js` (UMD, shared by Node and the browser); `npm test` runs 45 cases.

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

Three maintenance commands:

```bash
npx hexo ghc          # print the effective config (merged defaults) + every validation warning
npx hexo ghc check    # really request each provider and report status / days / latency
npx hexo ghc init     # write a commented _config.contribution_calendar.yml template to the site root
```

Legacy detection: if `_config.yml` still carries the old `hexo-githubcalendar` block (`githubcalendar:`) or `package.json` still depends on it, the build tells you how to migrate.

## Configuration

Every key is optional; these are the defaults.

### Basics

| Key | Default | Description |
| --- | --- | --- |
| `enable` | `true` | master switch |
| `user` | `''` | GitHub login (required unless `users` is set) |
| `users` | `[]` | several cards: `['a', 'b']` or `[{ user: a, title: 'Me', view: bar, year: 2025 }]` (wins over `user`) |
| `title` | `''` | card title; empty = localized default |
| `year` | `null` | initial year (e.g. `2025`); `null` = last 12 months |

### Mounting

| Key | Default | Description |
| --- | --- | --- |
| `home_only` | `true` | inject on the home page only; `false` = every page |
| `mount` | `'#recent-posts'` | host container selector |
| `position` | `'before'` | `before` / `after` / `append` |
| `pages` | `[]` | explicit whitelist that overrides `home_only`: `['/', '/about/', 'regex:^/posts/']` |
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
| `compare_yoy` | `false` | append “YoY ±x%” to the compare line (fetches the previous year; needs `jogruber`) |
| `timezone` | `''` | IANA zone used for “today” (e.g. `Asia/Shanghai`); empty = the visitor's local time |
| `custom_provider.url` | `''` | URL used when `providers` contains `custom`; `{user}` and `{year}` are replaced (`last` for the rolling window) |
| `custom_provider.path` | `''` | dot path to the array inside the JSON, e.g. `data.contributions`; empty = root |
| `custom_provider.nested` | `false` | `true` = array of weeks (array of arrays), like circle-api |
| `custom_provider.date_key` / `.count_key` | `date` / `count` | field mapping |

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
| `colors.preset` | `''` | one of `github` / `ocean` / `green` / `purple` / `neon` (your own `light`/`dark` still wins) |
| `colors.thresholds` | `[]` | 4 ascending commit counts → levels 1..4 (e.g. `[1, 5, 12, 20]`); empty = use the API's `level` |
| `colors.dark_mode` | `'auto'` | `auto` (butterfly → `[data-theme="dark"]`, none → `prefers-color-scheme`) / `theme` / `media` |
| `colors.dark_selector` | `''` | custom dark selector such as `body.dark`; when set, only this one is used |
| `goal` | `0` | yearly commit target for the `goal` stat tile (0 = off) |
| `theme_adapter` | `'butterfly'` | `butterfly` inherits the theme card background/text; `none` = self-contained panel following `prefers-color-scheme` |

### Stats

| Key | Default | Description |
| --- | --- | --- |
| `stats.enable` | `true` | switch |
| `stats.items` | `[total, last30, last7, current_streak, longest_streak, best_day]` | any of `total`, `last30`, `last7`, `this_week`, `this_month`, `current_streak`, `longest_streak`, `best_day`, `last_commit`, `top_weekday`, `weekday_ratio`, `avg_per_day`, `goal` |
| `stats.columns` | `null` | `null` = auto, or a number |
| `compare_last_visit` | `true` | show “+N since your last visit” |
| `badges.enable` | `true` | achievement badges |
| `badges.streak` | `[7, 30]` | day thresholds (only the highest reached is shown) |
| `badges.best_day` | `[10, 25]` | commits-per-day thresholds |
| `badges.total` | `[365, 1000]` | totals thresholds |

### Views & interaction

| Key | Default | Description |
| --- | --- | --- |
| `views` | `[heatmap, bar]` | any of `heatmap` / `bar` / `weekday`; a single view hides the switcher |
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
| `range_input` | `false` | render two `<input type="date">` under the card (the URL params `?ccal_from=&ccal_to=` always work without it) |
| `export` | `true` | export button: build a standalone SVG poster of the current data (zero dependencies) |

### Misc

| Key | Default | Description |
| --- | --- | --- |
| `animation` | `true` | count-up numbers and fade-in (off under `prefers-reduced-motion`) |
| `skeleton` | `true` | loading skeleton |
| `locale` | `'zh-CN'` | `zh-CN` / `en` / `auto` (follows `hexo.config.language`) |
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
| Download icon | export the current data as an SVG poster (heatmap + stat tiles) |
| Date inputs / `?ccal_from=&ccal_to=` | keep a range summed |

| Focus the grid, press arrows | move cell by cell; `Home`/`End`; `Enter`/space opens; `Esc` clears |
| `↻` | force refresh, bypassing cache |
| `◎` | jump to today |
| `↗` | share (native sheet or clipboard) |
| `‹ year ›` | cycle: past year ↔ calendar years |
| heatmap / monthly bars / weekday | switch views (remembered) |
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
  future zero days);
- cells after today are drawn as a **hollow outline** and never counted;
- with `compare_yoy` the compare line gains a `同比 +12%` / `YoY +12%` segment (named year vs the year before,
  rolling window vs the same period last year).

## Goal & year-over-year

```yaml
contribution_calendar:
  goal: 365                      # yearly target
  compare_yoy: true              # fetches the previous calendar year (jogruber only)
  stats:
    items: [total, last30, last7, this_week, current_streak, goal]
```

- The `goal` tile shows the percentage with a progress bar and a `N to go · done / goal` hint; with `goal: 0` the tile shows `—`.
- YoY basis: named year → that year's total vs the previous year; rolling window → this year to date vs the same date last year. If the previous year cannot be fetched the segment is simply omitted.
- The previous year is cached like any other year (`ccal:v1:<user>:<year>`), so switching to it hits the cache.

## Page whitelist & multi-user

```yaml
contribution_calendar:
  pages: ['/', '/about/', 'regex:^/posts/']   # when set, home_only is ignored
  users:
    - { user: wutiaowu5t5, title: 'My commits', view: bar }
    - { user: torvalds, title: 'Linus' }
```

- Plain entries are compared as “site root + path” (trailing slash and `index.html` are equivalent); `regex:` entries match the whole pathname. A whitelisted page still needs the `mount` container.
- In the object form, `title`, `view` and `year` apply to that card only; an explicit `view` is never overridden by `remember_view`.

## Custom provider

Any endpoint that returns JSON works (your own Worker, a static file, a file produced by a GitHub Action…):

```yaml
contribution_calendar:
  providers: [custom, jogruber]
  custom_provider:
    url: 'https://example.com/contributions.json?u={user}'
    path: 'data.days'        # dot path; empty = the root is the array
    nested: false            # true = array of arrays (by week)
    date_key: date
    count_key: count
```

## Colours, dark mode & levels

```yaml
contribution_calendar:
  colors:
    preset: github                 # github | ocean | green | purple | neon
    thresholds: [1, 5, 12, 20]     # your own 4 thresholds; wins over the API level
    dark_mode: auto                # auto | theme | media
    dark_selector: 'body.dark'     # for themes that do not use Butterfly's attribute
```

`auto` means: `theme_adapter: butterfly` → `[data-theme="dark"]`, `none` → `prefers-color-scheme`. When `dark_selector` is set it is the only dark rule (it is used as an ancestor selector of `.ccal-card`).

## Providers

Tried in `providers` order (`custom` can sit anywhere in the list):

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
npm test          # node:test: config merge/validation/payload parsing + lib/core.js (stats, leap years, future days, YoY, SVG…)
```

`lib/core.js` is UMD: `window.CCalCore` in the browser, the same functions via `require` in Node (`computeStats`, `buildWeeks`, `levelOf`, `buildStatItems`, `yoyCompare`, `buildSvg` …). Change the maths there first, then run `npm test`.

Try it inside a Hexo site with `npm install ../hexo-contribution-calendar`.

## License

MIT
