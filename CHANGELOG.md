# Changelog

## 0.2.0 — 2026-12-31

### New features

- **Weekday distribution view** (`views: [heatmap, bar, weekday]`): seven columns, one per weekday.
- **Year-over-year compare** (`compare_yoy: true`): appends `同比 ±x%` to the compare line. Named year vs the year
  before, rolling window vs the same period last year; the previous year is fetched once (jogruber) and cached.
- **Yearly goal** (`goal: 365` + `stats.items: [..., goal]`): percentage tile with a progress bar.
- **New stat tiles**: `this_week`, `this_month`, `goal` (in addition to the existing ones).
- **Custom colour thresholds** (`colors.thresholds: [1, 5, 12, 20]`): your own 4 levels, no longer at the mercy of
  the API's `level` field.
- **Colour presets** (`colors.preset`): `github`, `ocean`, `green`, `purple`, `neon`.
- **Dark mode control** (`colors.dark_mode: auto | theme | media`, `colors.dark_selector`): non-Butterfly themes can
  point at their own dark class.
- **Timezone** (`timezone: 'Asia/Shanghai'`): fixes what "today" means for every reader.
- **Future days** in a calendar-year view are drawn as a hollow outline and excluded from all figures.
- **SVG export** (`export: true`): downloads the current data as a standalone SVG poster (no dependencies).
- **Date range inputs** (`range_input: true`) and URL params `?ccal_from=&ccal_to=`.
- **Page whitelist** (`pages: ['/', '/about/', 'regex:^/posts/']`).
- **Per-user overrides**: `users: [{ user, title, view, year }, 'login']`.
- **Custom provider**: `providers: [custom]` + `custom_provider` (url with `{user}`/`{year}`, dot path, nested
  weeks, custom field names).
- **Locale** `auto` follows `hexo.config.language`.
- **Console commands**: `hexo ghc` (effective config + warnings), `hexo ghc check` (probe providers),
  `hexo ghc init` (write a commented config template).
- **Legacy detection**: warns when the old `githubcalendar:` block or the `hexo-github-calendar` dependency is still
  around, with migration hints.
- **Accessibility**: `aria-live` region announcing the focused cell, `role="status"` on notices, goal progress is
  not colour-only (label + hint).
- **Print styles** (`@media print`): no shadows/masks, colours preserved.
- **English plurals** ("1 contribution", "1 day").

### Fixes

- Narrow screens: the action row can now wrap, so the card no longer overflows at 320–390 px.
- A per-user `view` is no longer overridden by the remembered view.
- A zero "today" no longer breaks the current streak (matches the documented behaviour).
- English `hints.coveredDays` / `hints.range` no longer say "1 days".

### Internal

- Pure logic moved to `lib/core.js` (UMD): `computeStats`, `buildWeeks`, `levelOf`, `monthGroups`, `weekdayDist`,
  `yoyCompare`, `goalProgress`, `buildStatItems`, `buildBadges`, `pagesMatch`, `buildSvg`.
- `test/core.test.js` (node:test) covers dates/leap years/streaks/future days/YoY/goal/tiles/SVG.
- CI workflow `.github/workflows/test.yml` runs `npm test` on Node 18/20/22/24.

## 0.1.3

- Fix the height jump when switching years: constant stat tile count, fixed compare line, reserved scrollbar height.
- `year_nav`: `‹ year ›` cycles past-year ↔ calendar years; last-visit comparison only applies to the rolling window.
- Fresh cache (30 min), build-time snapshot, stale-while-revalidate background refresh.
- README (zh + en), `_config.contribution_calendar.yml` support, config validation warnings.
