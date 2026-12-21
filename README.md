# ♓ 双鱼座今日运势 · Surge Panel

在 Surge 首页显示双鱼座当日运势, 每小时刷新一次。

## 实际效果 (2026-12-18 实测)

```
♓ 双鱼座今日运势 · 12-18
综合 ★★★★☆　爱情 ★★★★★
事业 ★★★☆☆　财运 ★★★★☆
健康 ★★★★★　幸运数字 4
幸运色 猪肝紫　贵人 白羊座
吉时 15:00-16:00　方位 正西方向
心情愉悦感大大增强。
```

## 文件

- `PiscesPanel.js` — Panel 脚本, 调免费运势接口, 无需 key
- `PiscesPanel.sgmodule` — Surge 模块, 引用上面的脚本

数据源: `https://tools.wktyl.com/api/horoscope/query?sign=pisces&date=today`
(闲言 API, 代理魅族日历源, 无需登录)

## 安装

Surge 的模块和脚本都要通过链接加载, 所以需要先托管这两个文件。
按你的账号 yoo678, 建议建一个叫 `surge-pane1` 的公开仓库:

1. 把 `PiscesPanel.js` 和 `PiscesPanel.sgmodule` 传到 GitHub 仓库 `yoo678/surge-pane1`。
2. 这个模块文件里的 `script-path=` 已经写好了, 就是
   `https://raw.githubusercontent.com/yoo678/surge-pane1/main/PiscesPanel.js`,
   传上去直接用, 不用再改。
3. 在 Surge 里打开「模块」, 选择安装模块, 粘贴 `PiscesPanel.sgmodule` 的 Raw 链接:
   `https://raw.githubusercontent.com/yoo678/surge-pane1/main/PiscesPanel.sgmodule`
4. 回到 Surge 首页, 就能看到双鱼座运势 Panel 了。点 Panel 可以手动刷新。

不想托管也可以直接在 Surge 里手动加 Panel:
把 `PiscesPanel.js` 的内容粘贴为一个 `type=generic` 的脚本,
再在配置的 `[Panel]` 里加一行
`双鱼座今日运势=script-name=双鱼座今日运势,update-interval=3600`。

## 换星座

在模块的 `argument=` 里把 `sign=pisces` 改成其他英文名即可:

aries 白羊 / taurus 金牛 / gemini 双子 / cancer 巨蟹 / leo 狮子 /
virgo 处女 / libra 天秤 / scorpio 天蝎 / sagittarius 射手 /
capricorn 摩羯 / aquarius 水瓶 / pisces 双鱼

也可以改图标和颜色: `argument=icon=moon.stars&color=#7C8CF8`

## 注意

- 运势仅供娱乐参考, 不同来源说法会有出入。
- 接口每天更新, Panel 每小时刷新一次, 不用调得太频繁。
- 如果 Panel 显示 `❌ 请求失败`, 先检查网络 / 代理是否能访问上面那个接口地址。
