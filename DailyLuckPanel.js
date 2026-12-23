/*
  今日利与小人 · Surge Panel
  回答四个问题: 今天利我还是不利我 / 有没有小人害我 / 会不会发生口舌是非 /
  穿什么衣服带来好运。
  数据源: 闲言 API / 魅族日历源, 无需 key (和双鱼座运势面板同一个接口)
  https://tools.wktyl.com/api/horoscope/query?sign=pisces&date=today
  规则 (都在代码里写明了, 不是凭空编的):
    利与不利: 综合运势星级 >=4 利我, 3 平, <=2 不利。
    小人: 接口给的 enemy_sign (不利星座) 就是今天对冲的人,
          没有就是无明显对冲; friend_sign 是贵人星座。
    口舌是非: 从今日事业/爱情运势文本里找 纷争/争执/冲突/口舌/纠纷/
          调解 这些词, 有就提示, 没有就按星级说。
    穿衣: 接口给的幸运色, 穿这个颜色系的衣服; 吉时和方位也一起给。
  参数(argument, 都可省略, 用 & 连接):
    sign=pisces        换星座: aries / taurus / gemini / cancer / leo / virgo /
                       libra / scorpio / sagittarius / capricorn / aquarius / pisces
    icon=clover        SF Symbol 图标
    color=#22C55E      图标颜色
  刷新间隔在 .sgmodule 里设置, 默认 3600 秒 (1 小时)
*/

const SIGN = "pisces";
const TITLE = "🍀 今日利与小人";
const HTTP_TIMEOUT = 8; // 秒
const ERROR_ICON = "exclamationmark.triangle.fill";
const ERROR_COLOR = "#EF4444";

const params = parseArgs(typeof $argument === "string" ? $argument : "");
const ICON = params.icon || "clover";
const COLOR = params.color || "#22C55E";
const signParam = (params.sign || SIGN).toLowerCase();
const apiUrl = "https://tools.wktyl.com/api/horoscope/query?sign=" + encodeURIComponent(signParam) + "&date=today";

function parseArgs(str) {
  const out = {};
  for (const pair of str.split("&")) {
    const idx = pair.indexOf("=");
    if (idx < 0) continue;
    let value = pair.slice(idx + 1);
    try { value = decodeURIComponent(value); } catch (_) {}
    out[pair.slice(0, idx).trim()] = value.trim();
  }
  return out;
}

function stars(score) {
  const s = Math.max(0, Math.min(5, Number(score) || 0));
  return "★".repeat(s) + "☆".repeat(5 - s);
}

function fail(msg) {
  $done({ title: TITLE, content: "❌ " + msg, icon: ERROR_ICON, "icon-color": ERROR_COLOR });
}

function clean(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function formatLuckyTime(text) {
  // "pm:3:00--5:00" -> "15:00-17:00"
  const m = String(text || "").match(/^(am|pm):(\d{1,2}):(\d{2})--(\d{1,2}):(\d{2})$/i);
  if (!m) return clean(text);
  const conv = (h) => {
    let n = Number(h);
    if (m[1].toLowerCase() === "pm" && n < 12) n += 12;
    if (m[1].toLowerCase() === "am" && n === 12) n = 0;
    return String(n).padStart(2, "0");
  };
  return conv(m[2]) + ":" + m[3] + "-" + conv(m[4]) + ":" + m[5];
}

$httpClient.get({ url: apiUrl, timeout: HTTP_TIMEOUT }, (error, response, data) => {
  try {
    if (error) return fail("请求失败: " + error);
    if (!response || response.status !== 200) return fail("接口返回 HTTP " + (response && response.status));

    let json;
    try { json = JSON.parse(data); } catch (_) {}
    const d = json && json.data;
    if (!d || !d.dimensions) return fail("接口返回的数据无法解析");

    const dim = d.dimensions;
    const lucky = d.lucky || {};
    const overall = Number(dim.overall && dim.overall.score) || 0;
    const lines = [];

    // 1. 利我还是不利我: 看综合运势星级
    const luckWord = overall >= 4 ? "利我" : overall === 3 ? "平" : "不利我";
    lines.push("今日" + luckWord + " · 综合 " + stars(overall) + "　爱情 " + stars(dim.love && dim.love.score));
    lines.push("事业 " + stars(dim.career && dim.career.score) + "　财运 " + stars(dim.fortune && dim.fortune.score) + "　健康 " + stars(dim.health && dim.health.score));
    const summary = clean(d.summary);
    if (summary) lines.push(summary);

    // 2. 小人: 接口的不利星座; 没有就是无明显对冲, 贵人是 friend_sign
    if (lucky.enemy_sign) {
      lines.push("⚠️ 小人: 今天对冲 " + lucky.enemy_sign + "，少跟这个星座的人较劲");
    } else {
      lines.push("🛡️ 小人: 今天没有明显对冲的星座");
    }
    if (lucky.friend_sign) lines.push("🤝 贵人: " + lucky.friend_sign);

    // 3. 口舌是非: 从今日运势文本里找相关词
    const allText = clean((dim.overall && dim.overall.text) || "") + " " +
      clean((dim.career && dim.career.text) || "") + " " +
      clean((dim.love && dim.love.text) || "");
    const disputeWords = ["纷争", "争执", "冲突", "口舌", "纠纷", "调解", "争吵", "矛盾"];
    const hit = disputeWords.filter((w) => allText.indexOf(w) >= 0);
    if (hit.length > 0) {
      const careerText = clean(dim.career && dim.career.text);
      if (careerText) lines.push("🗣️ 口舌: " + careerText.slice(0, 40) + (careerText.length > 40 ? "…" : ""));
      lines.push("今天可能有口舌，但你是调解的一方，不是主角；少掺和，别站队");
    } else if (overall >= 4) {
      lines.push("🗣️ 口舌: 今天没看到口舌的迹象，说话顺");
    } else {
      lines.push("🗣️ 口舌: 今天运势一般，说话先过脑，少接话茬");
    }

    // 4. 穿什么衣服带来好运: 接口的幸运色
    if (lucky.color) {
      lines.push("👕 穿衣: 穿 " + lucky.color + " 系的衣服，带来好运");
    }
    if (lucky.number) lines.push("幸运数字 " + lucky.number + (lucky.time ? "　吉时 " + formatLuckyTime(lucky.time) : "") + (lucky.direction ? "　方位 " + lucky.direction : ""));

    const date = d.date ? d.date.slice(5) : "";
    $done({
      title: date ? TITLE + " · " + date : TITLE,
      content: lines.join("\n"),
      icon: ICON,
      "icon-color": COLOR,
    });
  } catch (e) {
    fail(String((e && e.message) || e));
  }
});
