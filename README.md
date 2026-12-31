# hexo-contribution-calendar

给 Hexo 博客用的 **GitHub 贡献日历** 卡片：热力图 / 月度柱状 / 星期分布三视图、两个数据源自动回退（还可接自定义 JSON）、localStorage 缓存、构建期快照、同比与年度目标、i18n（中/英）、明暗主题与自定义暗色选择器、SVG 导出、完整键鼠与触屏交互。**所有行为都在 YAML 里配置，不用改任何源码。**

[English README](./README.en.md)

| 热力图（浅色） | 深色模式 |
| --- | --- |
| ![热力图](./docs/screenshots/light.png) | ![深色模式](./docs/screenshots/dark.png) |
| **月度柱状** | **星期分布** |
| ![月度柱状](./docs/screenshots/bars.png) | ![星期分布](./docs/screenshots/weekday.png) |

> 截图来自同一份配置的真实渲染（数据为脚本生成的示例）。

## 特点

- **零前端依赖**：自己写的 DOM + CSS Grid，没有 canvas 手绘、没有运行时 `<style>` 注入；371 个格子由浏览器排版，DPI / 缩放 / 窄屏滚动都不用管。
- **颜色走 CSS 变量**：`--ccal-l0…l4` 五档色板，`[data-theme="dark"]` 只换变量，明暗切换零重绘；也可以让色板跟随主题主色（`colors.follow_theme`）。
- **两个数据源自动切换**：`circle-api`（hexo-circle-of-friends 格式）→ `jogruber`（github-contributions-api）。单源 8 秒超时，失败自动换下一个，还失败就按 `retry` 退避重试。
- **三种数据来源**：新鲜缓存（30 分钟）→ 构建期快照（首屏零请求）→ 在线获取；旧缓存会先画出来再后台刷新（stale-while-revalidate）。
- **三种视图**：热力图、月度柱状、星期分布（周一到周日各自多少提交），`views` 里挑。
- **同比 / 目标**：`compare_yoy: true` 在底部对比行追加「同比 +12%」（自动抓上一年，仅需 `jogruber`）；`goal: 365` 生成带进度条的年度目标统计格。
- **交互**：悬停/点触 tooltip、周小计、同列同行高亮、拖选区间统计、日期选择框（`range_input`）或 URL `?ccal_from=&ccal_to=`、点统计卡高亮对应日期、月份标签跳转、键盘逐格、`↻` 刷新、`◎` 跳到今天、分享、导出 SVG 海报、`‹ 年 ›` 切换、视图切换。
- **响应式**：格子 12 / 11 / 10 / 9 px 四档，统计块 6 列 → 3 列，窄屏横向滚动并带右侧淡出提示；头部操作区在窄屏自动换行，320px 也不溢出。
- **明暗模式**：`colors.preset` 五套色板；`colors.dark_mode` 可选 `[data-theme="dark"]` / `prefers-color-scheme` / 自定义 `dark_selector`（非 Butterfly 主题也能跟上）。
- **色阶可控**：`colors.thresholds: [1, 5, 12, 20]` 自己定义 4 档阈值，不再受 API `level` 摆布。
- **未来日期不冒充「没提交」**：自然年视图里今天之后的格子画成空心描边，不参与统计。
- **时区**：`timezone: 'Asia/Shanghai'` 固定「今天」，读者在哪个时区看都按你的口径算。
- **可访问性**：`aria-label` 摘要、`aria-live` 播报当前格子、状态提示 `role="status"`、方向键 + Home/End + Enter/Esc、`prefers-reduced-motion` 关动画、`forced-colors` 兜底。
- **打印**：`@media print` 去掉阴影、禁用遮罩、保留颜色。
- **多用户**：`users: [a, b]` 或 `users: [{ user: a, title: '我', view: bar, year: 2025 }]`（每张卡独立标题/视图/年份）。
- **页面白名单**：`pages: ['/', '/about/', 'regex:^/posts/']`，比 `home_only` 更准。
- **自定义数据源**：`providers: [custom]` + `custom_provider` 接任意 JSON。
- **标签插件**：`{% contribution_calendar %}` 可以在任意文章/页面里插一个日历。
- **可单测**：纯逻辑在 `lib/core.js`（UMD，Node 与浏览器共用），`npm test` 45 个用例。

## 安装

```bash
npm install hexo-contribution-calendar
```

需要 Hexo ≥ 6、Node ≥ 18。

## 快速开始

在站点 `_config.yml` 里加：

```yaml
contribution_calendar:
  enable: true
  user: your-github-login
```

生成后首页（`mount` 指定的容器）顶部就会出现日历卡片。想单独放配置文件也可以：

```bash
cp node_modules/hexo-contribution-calendar/_config.yml _config.contribution_calendar.yml
```

`_config.contribution_calendar.yml` 的优先级高于 `_config.yml` 里的同名配置块（文件里写不写 `contribution_calendar:` 这层外壳都行）。

三个维护命令：

```bash
npx hexo ghc          # 打印合并默认值后的最终配置 + 所有校验警告
npx hexo ghc check    # 真的去请求每个数据源，报告可用性 / 天数 / 耗时
npx hexo ghc init     # 在站点根目录生成 _config.contribution_calendar.yml 模板
```

旧配置检测：`_config.yml` 里如果还留着老插件 `hexo-githubcalendar` 的 `githubcalendar:` 块，或 `package.json` 里还装着它，构建时会直接提示怎么迁移。

## 配置项

所有键都可省略，下面是默认值。

### 基本

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enable` | `true` | 总开关 |
| `user` | `''` | GitHub 用户名（必填，或改用 `users`） |
| `users` | `[]` | 多张卡：`['a', 'b']` 或 `[{ user: a, title: '我', view: bar, year: 2025 }]`（优先级高于 `user`） |
| `users` | `[]` | 多用户；非空时忽略 `user` |
| `title` | `''` | 卡片标题；留空用本地化默认（「提交日历」/「Contribution Calendar」） |
| `year` | `null` | 初始年份（如 `2025`）；`null` = 过去 12 个月 |

### 挂载位置

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `home_only` | `true` | 只在首页注入；`false` = 所有页面都注入 |
| `mount` | `'#recent-posts'` | 宿主容器选择器 |
| `position` | `'before'` | `before` / `after` / `append` |
| `pages` | `[]` | 页面白名单，写了就覆盖 `home_only`：`['/', '/about/', 'regex:^/posts/']` |
| `tag` | `true` | 启用 `{% contribution_calendar %}`（并会在文章/页面注入脚本） |

### 数据

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `providers` | `[circle-api, jogruber]` | 顺序即回退顺序 |
| `api` | `''` | 自定义 circle-api 格式地址（返回 `{contributions: [[{date,count}…]]}`），留空用内置地址 |
| `timeout` | `8000` | 单次请求超时（毫秒） |
| `cache_minutes` | `30` | localStorage 缓存时长 |
| `lazy` | `true` | 进入视口附近才加载；`false` 关闭，或写 rootMargin 字符串（`'300px'`） |
| `retry` | `1` | 失败后的自动重试次数 |
| `retry_delay` | `1500` | 重试间隔（毫秒） |
| `build_snapshot` | `false` | 构建时抓一次数据内联进页面：首屏零请求 |
| `year_nav` | `true` | `‹ 年 ›` 切换（需要能按年查询的 `jogruber`，没有它会被自动关掉并警告） |
| `compare_yoy` | `false` | 底部对比行追加「同比 ±x%」（会多抓上一年，需 `jogruber`） |
| `timezone` | `''` | 计算「今天」用的 IANA 时区（如 `Asia/Shanghai`）；空 = 读者本地时区 |
| `custom_provider.url` | `''` | `providers` 含 `custom` 时的地址，支持 `{user}` / `{year}` 占位（`{year}` 在滚动窗口下为 `last`） |
| `custom_provider.path` | `''` | JSON 里数组的点路径，如 `data.contributions`；空 = 根就是数组 |
| `custom_provider.nested` | `false` | `true` = 数组套数组（按周分组，同 circle-api） |
| `custom_provider.date_key` / `.count_key` | `date` / `count` | 字段名映射 |

### 外观

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `cell` | `null` | 格子边长（px）；`null` = 响应式默认 12/11/10/9 |
| `cell_gap` | `null` | 格子间隙；`null` = 3/2 |
| `radius` | `null` | 卡片圆角（px）；`null` = 8 |
| `week_start` | `'sunday'` | `sunday` / `monday` |
| `colors.follow_theme` | `false` | 从主题 CSS 变量派生四档色阶 |
| `colors.theme_var` | `'--anzhiyu-main'` | 上面用的变量名（Butterfly 常用） |
| `colors.light` / `.dark` | 蓝色系 5 档 | 必须正好 5 个颜色（0 档 = 无提交） |
| `colors.preset` | `''` | 一键色板：`github` / `ocean` / `green` / `purple` / `neon`（你自己的 `light`/`dark` 仍然优先） |
| `colors.thresholds` | `[]` | 4 个递增的提交数阈值（如 `[1, 5, 12, 20]`）→ 1~4 档；留空才看 API 的 `level` |
| `colors.dark_mode` | `'auto'` | `auto`（butterfly 用 `[data-theme="dark"]`，none 用 `prefers-color-scheme`）/ `theme` / `media` |
| `colors.dark_selector` | `''` | 自定义暗色选择器，如 `body.dark`；写了就只用它 |
| `goal` | `0` | 年度目标提交数，配合 `stats.items` 里的 `goal` 显示百分比 + 进度条 |
| `theme_adapter` | `'butterfly'` | `butterfly` 继承主题卡片背景/字体色；`none` 自成一套面板（跟随系统深浅色） |

### 统计块

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `stats.enable` | `true` | 开关 |
| `stats.items` | `[total, last30, last7, current_streak, longest_streak, best_day]` | 可选：`total`、`last30`、`last7`、`this_week`、`this_month`、`current_streak`、`longest_streak`、`best_day`、`last_commit`、`top_weekday`、`weekday_ratio`、`avg_per_day`、`goal` |
| `stats.columns` | `null` | `null` = 自适应；或写数字（如 `3`） |
| `compare_last_visit` | `true` | 显示「较上次访问 +N 次」 |
| `badges.enable` | `true` | 成就徽章 |
| `badges.streak` | `[7, 30]` | 连续天数阈值（只显示达成的最高一档） |
| `badges.best_day` | `[10, 25]` | 单日次数阈值 |
| `badges.total` | `[365, 1000]` | 全年总数阈值 |

### 视图与交互

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `views` | `[heatmap, bar]` | 可用视图：`heatmap` / `bar` / `weekday`；只留一个就隐藏切换按钮 |
| `default_view` | `'heatmap'` | 默认视图 |
| `remember_view` | `true` | 记住用户上次选的视图 |
| `tooltip` | `true` | 悬停/点触提示 |
| `click_to_github` | `true` | 点格子打开 GitHub 当日贡献 |
| `keyboard` | `true` | 网格内方向键 / Home / End / Enter |
| `hotkeys` | `true` | 页面快捷键：`t` 今天、`r` 刷新、`[` `]` 换年 |
| `week_summary` | `true` | 悬停时显示本周合计 |
| `hover_highlight` | `true` | 高亮同列（同周）+ 同行（同星期），其余淡化 |
| `range_select` | `true` | 鼠标/触控笔拖选一段日期并统计 |
| `today_button` | `true` | 右上「跳到今天」按钮 |
| `scroll_to_today` | `'auto'` | `auto`（窄屏溢出时才滚到最右）/ `always` / `never` |
| `share` | `true` | 分享按钮 |
| `share_mode` | `'auto'` | `auto`（触屏走系统分享，桌面复制）/ `native` / `clipboard` |
| `range_input` | `false` | 卡片下方显示两个 `<input type="date">`，可直接选区间（URL 传 `?ccal_from=&ccal_to=` 永远可用，无需开这个） |
| `export` | `true` | 导出按钮：把当前数据拼成独立 SVG 海报下载（零依赖） |

### 其它

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `animation` | `true` | 数字滚动与渐入（`prefers-reduced-motion` 下自动关） |
| `skeleton` | `true` | 加载骨架屏 |
| `locale` | `'zh-CN'` | `zh-CN` / `en` / `auto`（跟随 `hexo.config.language`） |
| `locale_overrides` | `{}` | 覆盖任意文案，键是点分路径，如 `{"stats.total": "Total"}` |
| `debug` | `false` | 打印全链路日志 |

## 交互一览

| 操作 | 效果 |
| --- | --- |
| 悬停/点按格子 | tooltip（含本周合计、提交次数、日期）+ 同列同行高亮 |
| 点格子 | 在 GitHub 打开该日期的贡献记录 |
| 按住拖动 | 拖选区间，底部显示「起–止 · 天数 · 总数 · 日均」 |
| 点统计卡 | 高亮对应日期（连续段 / 最活跃那一天 / 近 30 天…），再点一次取消 |
| 点月份标签 | 高亮并滚动到该月 |
| 下载图标 | 导出当前视图为 SVG 海报（含热力图 + 统计格） |
| 日期框 / `?ccal_from=&ccal_to=` | 常驻统计某个区间 |
| 网格聚焦后按方向键 | 逐格移动；`Home`/`End` 首尾；`Enter`/空格 打开；`Esc` 清除 |
| `↻` | 强制刷新（绕过缓存） |
| `◎` | 跳到今天 |
| `↗` | 分享（系统分享或复制文案） |
| `‹ 年 ›` | 过去一年 ↔ 各自然年 循环切换 |
| 热力图 / 月度柱状 / 星期分布 | 切换视图（默认记住选择） |
| `t` / `r` / `[` `]` | 页面级快捷键（输入框内不触发） |

## 年份切换

`‹ 年 ›` 在「过去一年」和各自然年之间循环（靠 jogruber 的 `?y=`），切年时**卡片高度不变**：

- 两种模式下统计块数量一致：命名年份把「近 30 天 / 近 7 天」改称「年末 30 天 / 年末 7 天」（英文 `Final 30 days / Final 7 days`），数值按该年最后 30 / 7 天算；
- 统计块下方那行恒定存在：过去一年显示「较上次访问 +N 次」，命名年份显示 `统计区间 2025.01.01 → 2025.12.31 · 共 365 天`；上次访问记录只在「过去一年」模式读写；
- 骨架屏的统计块与真实块同结构，加载中也是最终高度；
- 热力图滚动区预留了横向滚动条高度，53 周和 54 周（过去一年跨周）不会差一行；
- 命名年份的「近 N 天 / 当前连续」只统计到今天，不会把全年数据里的未来日期算进去；
- 今天之后的格子画成**空心描边**（不显示为「0 次提交」），也不进任何统计；
- 开了 `compare_yoy` 时，对比行会多一段 `同比 +12%`（命名年份比上一年整年，过去一年比去年同期）。

## 目标与同比

```yaml
contribution_calendar:
  goal: 365                      # 年度目标
  compare_yoy: true              # 同比（多抓上一自然年，仅 jogruber）
  stats:
    items: [total, last30, last7, this_week, current_streak, goal]
```

- `goal` 统计格显示达成百分比，`hint` 是「还差 N 次 · 已 / 目标」，格子底部带进度条；`goal: 0` 时该格显示 `—`。
- 同比的比较口径：命名年份 → 该年总数 vs 上一年总数；「过去一年」→ 今年年初到今天 vs 去年同一天。上一年拿不到（比如 2008 年之前或请求失败）时这一段直接不显示，其余照常。
- 上一年数据同样写进 `localStorage` 缓存（`ccal:v1:<user>:<year>`），切到那个年份时直接命中。

## 页面白名单与多用户

```yaml
contribution_calendar:
  pages: ['/', '/about/', 'regex:^/posts/']   # 写了就不看 home_only
  users:
    - { user: wutiaowu5t5, title: '我的提交', view: bar }
    - { user: torvalds, title: 'Linus' }
```

- `pages` 里的普通路径按「站点根 + 路径」比较，末尾斜杠、`index.html` 都等价；以 `regex:` 开头的按正则匹配整个 pathname。命中白名单后仍需要页面里有 `mount` 指定的容器。
- `users` 的对象形式里 `title`、`view`、`year` 只影响那一张卡；显式写了 `view` 时不会被 `remember_view` 覆盖。

## 自定义数据源

任何能返回 JSON 的接口都行（自己的 Worker、静态 JSON、GitHub Action 生成的文件…）：

```yaml
contribution_calendar:
  providers: [custom, jogruber]
  custom_provider:
    url: 'https://example.com/contributions.json?u={user}'
    path: 'data.days'        # 点路径，留空表示根就是数组
    nested: false            # true = 数组套数组（按周）
    date_key: date
    count_key: count
```

## 配色、暗色与色阶

```yaml
contribution_calendar:
  colors:
    preset: github                 # github | ocean | green | purple | neon
    thresholds: [1, 5, 12, 20]     # 自定 4 档阈值，优先级高于 API 给的 level
    dark_mode: auto                # auto | theme | media
    dark_selector: 'body.dark'     # 非 Butterfly 主题就写它
```

`dark_mode` 的 `auto`：`theme_adapter: butterfly` 时用 `[data-theme="dark"]`，`none` 时用 `prefers-color-scheme`。设了 `dark_selector` 就只用那个选择器（它会作为祖先选择器套在 `.ccal-card` 外面）。

## 数据源

两种都试，按 `providers` 顺序（`custom` 也可以排在任意位置）：

1. **`circle-api`** —— hexo-circle-of-friends 格式：`{ contributions: [[{date,count}, …], …] }`。默认地址是公共部署，可用 `api` 换成你自己的。
2. **`jogruber`** —— `https://github-contributions-api.jogruber.de/v4/<user>?y=last`（按年查询用 `?y=2025`），只此一家支持年份切换。

数据在浏览器里按 `user + 年份` 缓存到 `localStorage`（`ccal:v1:<user>:<year|last>`），TTL 为 `cache_minutes`。

**为什么全是灰色？** GitHub 默认不把私有仓库的提交计入贡献图。到 GitHub 个人主页 → Profile → 勾上 *Include private contributions on my profile* 即可，与本插件无关。

## 构建期快照

```yaml
contribution_calendar:
  user: your-login
  build_snapshot: true
```

`hexo generate` 期间会抓一次数据，写进 `.contribution-calendar.cache.json`（站点根目录，记得加入 `.gitignore`），并内联进页面配置。首屏因此不需要任何请求，API 挂了 / 离线也能正常显示。抓取失败只会警告，不会让构建失败；30 分钟内命中该缓存。页面上的 `↻` 仍然会走真实请求。

## 标签插件

任意文章或页面里写：

```markdown
{% contribution_calendar %}
```

可以覆盖单个实例的字段：

```markdown
{% contribution_calendar user=torvalds view=bar year=2025 title="Torvalds 的贡献" %}
```

| 参数 | 说明 |
| --- | --- |
| `user` | 覆盖 `user` |
| `view` | `heatmap` / `bar` |
| `year` | 初始年份 |
| `title` | 卡片标题 |

> `tag: false` 时该标签不会被解析为组件（构建只会打一条警告，不会报错）。

## 主题适配与配色

- `theme_adapter: butterfly`（默认）：用主题的 `--card-bg`、`--font-color`、`--card-box-shadow` 等变量，卡片看起来就是主题里的一张卡。
- `theme_adapter: none`：自带一套白/深色面板（`prefers-color-scheme` 跟随系统），适合其他主题。
- 自定义色板：

```yaml
contribution_calendar:
  colors:
    light: ['#ebedf0', '#bcd9ff', '#8bbdff', '#4f93f5', '#1f6feb']
    dark: ['#2a2a2a', '#123a5e', '#1c5c9c', '#3a86d9', '#79c0ff']
```

- 跟随主题主色：

```yaml
contribution_calendar:
  colors:
    follow_theme: true
    theme_var: '--anzhiyu-main'   # 你的主题主色变量
```

## 调试

三种打开方式：`debug: true`、`localStorage.ccal_debug = '1'`、URL 加 `?ccal_debug`。控制台会打印：

```
[ccal +123ms] boot {…}
[ccal +130ms] mount · your-login
[ccal +140ms] fetch ← circle-api https://…
[ccal +1500ms] provider circle-api failed: HTTP 502
[ccal +1520ms] fetch ← jogruber https://…
[ccal +2100ms] fetch ✓ jogruber 580ms · 366 days
[ccal +2110ms] grid: 53 cols × 7 rows · 366 days
[ccal +2115ms] stats {…}
```

## FAQ

- **换配置不生效**：`hexo server` 不监听 `_config.yml`，重启；或跑 `npx hexo clean && npx hexo generate`。
- **`year_nav` 不显示**：把 `jogruber` 留在 `providers` 里。
- **想强制拿最新数据**：点卡片上的 `↻`，或清掉 `localStorage` 里的 `ccal:v1:*`。
- **不想每次都请求**：`build_snapshot: true`。
- **卡片和主题样式打架**：所有样式都在 `.ccal-*` 命名空间下，不会影响其它元素；若主题有全局 `i` / `button` 规则，用 `theme_adapter: none` 隔离。

## 本地开发

```bash
git clone https://github.com/wutiaowu5t5/hexo-contribution-calendar.git
cd hexo-contribution-calendar
npm install
npm test          # node:test：配置合并/校验/数据解析 + lib/core.js 纯逻辑（统计、闰年、未来日期、同比、SVG…）
```

`lib/core.js` 是 UMD：浏览器里是 `window.CCalCore`，Node 里 `require` 得到同一批函数（`computeStats` / `buildWeeks` / `levelOf` / `buildStatItems` / `yoyCompare` / `buildSvg` …）。改统计口径先改它，再跑 `npm test`。

在一个 Hexo 站点里试：

```bash
npm install ../hexo-contribution-calendar   # 或者 file: 依赖
```

## License

MIT
