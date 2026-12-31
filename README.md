# hexo-contribution-calendar

给 Hexo 博客用的 **GitHub 贡献日历** 卡片：热力图 + 月度柱状双视图、两个数据源自动回退、localStorage 缓存、构建期快照、i18n（中/英）、明暗主题、完整键鼠与触屏交互。**所有行为都在 YAML 里配置，不用改任何源码。**

[English README](./README.en.md)

## 特点

- **零前端依赖**：自己写的 DOM + CSS Grid，没有 canvas 手绘、没有运行时 `<style>` 注入；371 个格子由浏览器排版，DPI / 缩放 / 窄屏滚动都不用管。
- **颜色走 CSS 变量**：`--ccal-l0…l4` 五档色板，`[data-theme="dark"]` 只换变量，明暗切换零重绘；也可以让色板跟随主题主色（`colors.follow_theme`）。
- **两个数据源自动切换**：`circle-api`（hexo-circle-of-friends 格式）→ `jogruber`（github-contributions-api）。单源 8 秒超时，失败自动换下一个，还失败就按 `retry` 退避重试。
- **三种数据来源**：新鲜缓存（30 分钟）→ 构建期快照（首屏零请求）→ 在线获取；旧缓存会先画出来再后台刷新（stale-while-revalidate）。
- **交互**：悬停/点触 tooltip、周小计、同列同行高亮、拖选区间统计、点统计卡高亮对应日期、月份标签跳转、键盘逐格、`↻` 刷新、`◎` 跳到今天、分享、`‹ 年 ›` 切换、热力图 ↔ 月度柱状切换。
- **响应式**：格子 12 / 11 / 10 / 9 px 四档，统计块 6 列 → 3 列，窄屏横向滚动并带右侧淡出提示。
- **可访问性**：`aria-label` 摘要、方向键 + Home/End + Enter/Esc、`prefers-reduced-motion` 关动画、`forced-colors` 兜底。
- **多用户**：`users: [a, b]` 一次渲染多张卡。
- **标签插件**：`{% contribution_calendar %}` 可以在任意文章/页面里插一个日历。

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

检查最终生效的配置（合并默认值 + 校验警告）：

```bash
npx hexo ghc
```

## 配置项

所有键都可省略，下面是默认值。

### 基本

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enable` | `true` | 总开关 |
| `user` | `''` | GitHub 用户名（必填，或改用 `users`） |
| `users` | `[]` | 多用户；非空时忽略 `user` |
| `title` | `''` | 卡片标题；留空用本地化默认（「提交日历」/「Contribution Calendar」） |
| `year` | `null` | 初始年份（如 `2025`）；`null` = 过去 12 个月 |

### 挂载位置

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `home_only` | `true` | 只在首页注入；`false` = 所有页面都注入 |
| `mount` | `'#recent-posts'` | 宿主容器选择器 |
| `position` | `'before'` | `before` / `after` / `append` |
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
| `theme_adapter` | `'butterfly'` | `butterfly` 继承主题卡片背景/字体色；`none` 自成一套面板（跟随系统深浅色） |

### 统计块

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `stats.enable` | `true` | 开关 |
| `stats.items` | `[total, last30, last7, current_streak, longest_streak, best_day]` | 可选：`total`、`last30`、`last7`、`current_streak`、`longest_streak`、`best_day`、`last_commit`、`top_weekday`、`weekday_ratio`、`avg_per_day` |
| `stats.columns` | `null` | `null` = 自适应；或写数字（如 `3`） |
| `compare_last_visit` | `true` | 显示「较上次访问 +N 次」 |
| `badges.enable` | `true` | 成就徽章 |
| `badges.streak` | `[7, 30]` | 连续天数阈值（只显示达成的最高一档） |
| `badges.best_day` | `[10, 25]` | 单日次数阈值 |
| `badges.total` | `[365, 1000]` | 全年总数阈值 |

### 视图与交互

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `views` | `[heatmap, bar]` | 可用视图，只留一个就隐藏切换按钮 |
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

### 其它

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `animation` | `true` | 数字滚动与渐入（`prefers-reduced-motion` 下自动关） |
| `skeleton` | `true` | 加载骨架屏 |
| `locale` | `'zh-CN'` | `zh-CN` / `en` |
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
| 网格聚焦后按方向键 | 逐格移动；`Home`/`End` 首尾；`Enter`/空格 打开；`Esc` 清除 |
| `↻` | 强制刷新（绕过缓存） |
| `◎` | 跳到今天 |
| `↗` | 分享（系统分享或复制文案） |
| `‹ 年 ›` | 过去一年 ↔ 各自然年 循环切换 |
| 热力图 / 月度柱状 | 切换视图（默认记住选择） |
| `t` / `r` / `[` `]` | 页面级快捷键（输入框内不触发） |

## 年份切换

`‹ 年 ›` 在「过去一年」和各自然年之间循环（靠 jogruber 的 `?y=`），切年时**卡片高度不变**：

- 两种模式下统计块数量一致：命名年份把「近 30 天 / 近 7 天」改称「年末 30 天 / 年末 7 天」（英文 `Final 30 days / Final 7 days`），数值按该年最后 30 / 7 天算；
- 统计块下方那行恒定存在：过去一年显示「较上次访问 +N 次」，命名年份显示 `统计区间 2025.01.01 → 2025.12.31 · 共 365 天`；上次访问记录只在「过去一年」模式读写；
- 骨架屏的统计块与真实块同结构，加载中也是最终高度；
- 热力图滚动区预留了横向滚动条高度，53 周和 54 周（过去一年跨周）不会差一行；
- 命名年份的「近 N 天 / 当前连续」只统计到今天，不会把全年数据里的未来日期算进去。

## 数据源

两种都试，按 `providers` 顺序：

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
npm test          # node:test，覆盖配置合并/校验与数据解析
```

在一个 Hexo 站点里试：

```bash
npm install ../hexo-contribution-calendar   # 或者 file: 依赖
```

## License

MIT
