# 添加主题

1. 复制 `src/themes/christmas/` 或 `src/themes/spring-festival/` 到同级目录，例如 `src/themes/winter/`。目录名是持久化的主题 ID，使用小写字母、数字和连字符，避开 `github` 和已存在的 ID。
2. 在 `theme.json` 中修改 `name` 和配色，替换目录里的 SVG。删除不需要的 `schedule`，或改成独立的 ID、显示名和月份。保留原有 `christmas` 和 `december` 供旧设置使用。
3. 运行 `yarn preview:ui`，在 Settings → Appearance 选择新主题。用 `yarn tsc --noEmit` 和 `yarn build` 检查构建。Vite 在构建时收集主题，已安装的脚本需要升级后才能使用新配置。

| 字段 | 用途 |
|---|---|
| `colors` | 保留现有键。每项依次指定 GitHub 浅色、深色模式的颜色，通过 `--aad-theme-<键名>` 使用。 |
| `artwork` | `logo`、`garland`、`vignette`、`decoration`、`corner` 分别装饰站标、导航空位、仓库导航、卡片和宽屏页角。可省略单个图案，也可使用空对象。 |
| `scene` | 可选，工作面板背景 SVG。会内联到页面中，使用可信的静态 SVG，给内部 ID 添加唯一前缀。 |
| `schedule` | 可选，额外提供按本地月份自动启用的选项。`month` 取 1 到 12，`id` 在所有主题和时间选项中唯一。 |
| `effects` | 可选。每个键对应一个独立开关，提供 `name` 和 `description`。关闭时，根元素的 `data-aad-hidden-effects` 会包含该键。可参考春节主题的 `lanterns` 和 `fireworks` 样式。 |
| `particles` | 可选，省略后关闭飘落效果并隐藏相关控件。`name` 和 `coverage` 分别指定密度与范围的标签。`shapes` 至少包含一个透明背景的 SVG 文件名，图形用作蒙版。 |
| `particles.count` | 三档密度对应的粒子数。 |
| `particles.sizePx`、`particles.fallPxPerSecond` | 两个数值依次对应远处和近处的尺寸、下落速度。 |
| `particles.windPxPerSecond` | 各档位的风速基准值，均为非负数，`off` 为 0。风向由用户设置决定。 |

所有素材路径都相对于主题目录，SVG 直接放在 `theme.json` 旁。复用现有装饰位置和动效时，只需要 JSON 与素材。新动效需要在渲染代码中实现。

设置按目录 ID 保存在 `appearance_settings_<id>`。同一主题的定时选项和全年选项共用设置。旧版的全局动画和飘雪选项仅作为圣诞主题的初始值。
