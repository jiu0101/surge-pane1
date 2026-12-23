/*
  运势 · Surge Panel
  回答: 今天利我还是不利我 / 有没有小人害我 / 会不会发生口舌是非 /
  穿什么衣服带来好运 / 太岁 (今年谁犯太岁、今天冲什么) /
  再加事业、工作、人际关系, 最后加化解 (口舌矛盾、太岁和不好的事
  怎么化解)。
  数据源: 闲言 API / 魅族日历源, 无需 key (和双鱼座运势面板同一个接口)
  https://tools.wktyl.com/api/horoscope/query?sign=pisces&date=today
  规则 (都在代码里写明了, 不是凭空编的):
    利与不利: 综合运势星级 >=4 利我, 3 平, <=2 不利。
    小人: 接口给的 enemy_sign (不利星座) 就是今天对冲的人,
          没有就是无明显对冲; friend_sign 是贵人星座。
    口舌是非: 从今日事业/爱情运势文本里找 纷争/争执/冲突/口舌/纠纷/
          调解 这些词, 有就提示, 没有就按星级说。
    穿衣: 接口给的幸运色, 穿这个颜色系的衣服; 吉时和方位也一起给。
    太岁: 年干支按 (年份-4) 取余算, 犯太岁按地支关系算:
          值太岁=同支, 冲太岁=对冲, 刑太岁=子卯刑/寅巳申三刑/丑戌未三刑/
          辰午酉亥自刑, 害太岁=子未/丑午/寅巳/卯辰/申亥/酉戌相害,
          破太岁=子酉/丑辰/寅亥/卯午/巳申/未戌相破。
    今日冲煞: 日干支按 2024-02-10 甲辰日为锚点推算 (已用万年历核对过,
          2026-12-23 是辛未日, 2026-12-24 是壬申日); 冲=日支对冲,
          煞方按三合局: 申子辰煞南, 亥卯未煞西, 寅午戌煞北, 巳酉丑煞东。
  参数(argument, 都可省略, 用 & 连接):
    sign=pisces        换星座: aries / taurus / gemini / cancer / leo / virgo /
                       libra / scorpio / sagittarius / capricorn / aquarius / pisces
    shengxiao=鼠       你的生肖 (鼠/牛/虎/兔/龙/蛇/马/羊/猴/鸡/狗/猪),
                       填了会在太岁那行告诉你今年犯不犯太岁, 不填只列今年犯太岁的生肖
    icon=clover        SF Symbol 图标
    color=#22C55E      图标颜色
  刷新间隔在 .sgmodule 里设置, 默认 3600 秒 (1 小时)
*/

const SIGN = "pisces";
const TITLE = "🍀 运势";
const HTTP_TIMEOUT = 8; // 秒
const ERROR_ICON = "exclamationmark.triangle.fill";
const ERROR_COLOR = "#EF4444";

const params = parseArgs(typeof $argument === "string" ? $argument : "");
const ICON = params.icon || "clover";
const COLOR = params.color || "#22C55E";
const signParam = (params.sign || SIGN).toLowerCase();
const myShengxiao = (params.shengxiao || "").trim();
const apiUrl = "https://tools.wktyl.com/api/horoscope/query?sign=" + encodeURIComponent(signParam) + "&date=today";

// ---- 干支 / 太岁 / 冲煞 (纯算, 不靠接口) ----
const GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const SHENGXIAO = ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"];

// 年干支: (年份-4)%10 为干, (年份-4)%12 为支
function yearGanzhi(year) {
  const n = year - 4;
  return GAN[((n % 10) + 10) % 10] + ZHI[((n % 12) + 12) % 12];
}

// 日干支: 以 2024-02-10 甲辰日 (六十甲子第 41 位, 下标 40) 为锚点
function dayGanzhi(date) {
  const anchor = Date.UTC(2024, 1, 10);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((today - anchor) / 86400000);
  const idx = (((40 + days) % 60) + 60) % 60;
  return { ganzhi: GAN[idx % 10] + ZHI[idx % 12], zhi: idx % 12 };
}

// 犯太岁: 返回 {值, 冲, 刑, 害, 破} 各自的生肖
function taiSui(yearBranch) {
  const opposite = (b) => (b + 6) % 12;
  // 刑: 子卯互刑, 寅巳申三刑, 丑戌未三刑, 辰午酉亥自刑
  const XING = { 0: 3, 3: 0, 2: 5, 5: 8, 8: 2, 1: 10, 10: 7, 7: 1, 4: 4, 6: 6, 9: 9, 11: 11 };
  // 害: 子未, 丑午, 寅巳, 卯辰, 申亥, 酉戌
  const HAI = { 0: 7, 7: 0, 1: 6, 6: 1, 2: 5, 5: 2, 3: 4, 4: 3, 8: 11, 11: 8, 9: 10, 10: 9 };
  // 破: 子酉, 丑辰, 寅亥, 卯午, 巳申, 未戌
  const PO = { 0: 9, 9: 0, 1: 4, 4: 1, 2: 11, 11: 2, 3: 6, 6: 3, 5: 8, 8: 5, 7: 10, 10: 7 };
  return {
    zhi: SHENGXIAO[yearBranch],
    chong: SHENGXIAO[opposite(yearBranch)],
    xing: SHENGXIAO[XING[yearBranch]],
    hai: SHENGXIAO[HAI[yearBranch]],
    po: SHENGXIAO[PO[yearBranch]],
  };
}

// 今日冲煞: 冲=日支对冲, 煞方按三合局
function dayChongSha(dayBranch) {
  const chong = SHENGXIAO[(dayBranch + 6) % 12];
  const sha = (dayBranch === 0 || dayBranch === 4 || dayBranch === 8) ? "南" :
    (dayBranch === 2 || dayBranch === 6 || dayBranch === 10) ? "北" :
    (dayBranch === 3 || dayBranch === 7 || dayBranch === 11) ? "西" : "东";
  return { chong: chong, sha: sha };
}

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

function short(text, n) {
  const t = clean(text);
  return t.length > n ? t.slice(0, n) + "…" : t;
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
      lines.push("🗣️ 口舌: 今天可能有口舌，但你是调解的一方，不是主角；少掺和，别站队");
    } else if (overall >= 4) {
      lines.push("🗣️ 口舌: 今天没看到口舌的迹象，说话顺");
    } else {
      lines.push("🗣️ 口舌: 今天运势一般，说话先过脑，少接话茬");
    }

    // 3b. 事业 / 工作 / 人际关系
    // 接口只有事业一个维度, 工作就是事业运势的文本; 人际关系从事业文本里
    // 找 同事/合作/朋友/团队 这些词, 没有就用贵人星座 + 综合星级来推断。
    const careerText = clean(dim.career && dim.career.text);
    if (careerText) lines.push("💼 工作: " + short(careerText, 60));
    // 人际不重复贴事业那句话, 用贵人星座 + 文本里的关系词拼一句
    const peopleParts = [];
    if (lucky.friend_sign) peopleParts.push("贵人" + lucky.friend_sign);
    if (careerText.indexOf("同事") >= 0) peopleParts.push("今天同事信赖你");
    if (careerText.indexOf("合作") >= 0 || careerText.indexOf("团队") >= 0) peopleParts.push("适合合作");
    if (lucky.enemy_sign) peopleParts.push("少惹" + lucky.enemy_sign);
    if (peopleParts.length > 0) {
      lines.push("👥 人际: " + peopleParts.join("，") + (overall >= 4 ? "，人际顺" : ""));
    } else if (overall >= 4) {
      lines.push("👥 人际: 今天人际顺，说话做事都容易得人帮");
    } else {
      lines.push("👥 人际: 今天少说话多做事，别掺和别人的事");
    }

    // 5. 太岁 + 今日冲煞 (纯算, 不靠接口)
    const now = new Date();
    const yearBranch = (((now.getFullYear() - 4) % 12) + 12) % 12;
    const ts = taiSui(yearBranch);
    const day = dayGanzhi(now);
    const cs = dayChongSha(day.zhi);
    // 犯太岁去重: 比如马年马既是值太岁又是刑太岁, 只列一次
    const fan = [];
    const seen = {};
    const addFan = (sx, label) => { if (!seen[sx]) { seen[sx] = true; fan.push(sx + "(" + label + ")"); } };
    addFan(ts.zhi, "值太岁");
    addFan(ts.chong, "冲太岁");
    addFan(ts.xing, "刑太岁");
    addFan(ts.hai, "害太岁");
    addFan(ts.po, "破太岁");
    lines.push("🐴 太岁: " + now.getFullYear() + "年" + yearGanzhi(now.getFullYear()) + "年 · 犯太岁: " + fan.join("、"));
    if (myShengxiao && SHENGXIAO.indexOf(myShengxiao) >= 0) {
      if (seen[myShengxiao]) {
        const kinds = [];
        if (ts.zhi === myShengxiao) kinds.push("值太岁");
        if (ts.chong === myShengxiao) kinds.push("冲太岁");
        if (ts.xing === myShengxiao) kinds.push("刑太岁");
        if (ts.hai === myShengxiao) kinds.push("害太岁");
        if (ts.po === myShengxiao) kinds.push("破太岁");
        lines.push("⚠️ 你属" + myShengxiao + "，今年犯太岁 (" + kinds.join("、") + ")，大事稳一点");
      } else {
        lines.push("✅ 你属" + myShengxiao + "，今年不犯太岁");
      }
    }
    lines.push("📅 今日: " + day.ganzhi + "日 · 冲" + cs.chong + " 煞" + cs.sha);

    // 4. 穿什么衣服带来好运: 接口的幸运色
    if (lucky.color) {
      lines.push("👕 穿衣: 穿 " + lucky.color + " 系的衣服，带来好运");
    }
    // 6. 化解: 口舌矛盾、太岁、不好的事
    // 口舌有苗头就给口舌的化解; 犯太岁就给太岁的化解 (民俗: 安太岁、戴红绳;
    // 实际: 大事稳一点, 话说清楚、钱写清楚、人别掺和);
    // 太岁方按年支算: 子北、丑寅东北、卯东、辰巳东南、午南、未申西南、
    // 酉西、戌亥西北, 岁破是太岁对面的方向。
    const TAI_SUI_DIR = ["北", "东北", "东北", "东", "东南", "东南", "南", "西南", "西南", "西", "西北", "西北"];
    const taiSuiDir = TAI_SUI_DIR[yearBranch];
    const suiPoDir = TAI_SUI_DIR[(yearBranch + 6) % 12];
    const resolve = [];
    if (hit.length > 0) resolve.push("口舌: 别站队，听到抱怨别转述，重要的事留记录");
    if (myShengxiao && seen[myShengxiao]) {
      resolve.push("太岁: 安太岁、戴红绳，别在太岁" + taiSuiDir + "方动土，岁破" + suiPoDir + "方也别大修");
    }
    if (resolve.length > 0) {
      lines.push("🧧 化解: " + resolve.join("；"));
      lines.push("大事稳一点，话说清楚、钱写清楚、人别掺和");
    } else {
      lines.push("🧧 化解: 今天没什么要化解的，顺其自然");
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
