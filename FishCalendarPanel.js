/*
  摸鱼日历 · Surge Panel
  显示: 今天星期几、离下班多久、离周末几天、今年/本月过去了多少、
        离下一个假期几天、Surge 启动时间 (首次刷到本面板的时间, 存在本机)
  参数(argument, 都可省略):
    off=18:00          下班时间, 默认 18:00
    icon=fish.fill&color=#0EA5E9
  刷新间隔在 .sgmodule 里设置, 默认 1800 秒 (30 分钟)
*/

const TITLE = "🐟 摸鱼日历";
const FIRST_RUN_KEY = "fish_panel_first_run";

const params = parseArgs(typeof $argument === "string" ? $argument : "");
const ICON = params.icon || "fish.fill";
const COLOR = params.color || "#0EA5E9";
const OFF = params.off || "18:00";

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
function read(key) { try { return $persistentStore.read(key); } catch (_) { return null; } }
function write(key, value) { try { $persistentStore.write(value, key); } catch (_) {} }
function fmtDate(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function fmtTime(d) {
  const p = (n) => String(n).padStart(2, "0");
  return p(d.getHours()) + ":" + p(d.getMinutes());
}
function daysBetween(a, b) {
  const d1 = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const d2 = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((d2 - d1) / 86400000);
}

const now = new Date();
const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][now.getDay()];

// 离下班
let offText;
const offParts = OFF.split(":");
const off = new Date(now);
off.setHours(parseInt(offParts[0], 10) || 18, parseInt(offParts[1], 10) || 0, 0, 0);
if (now >= off) {
  offText = "已下班 🎉";
} else {
  const mins = Math.round((off - now) / 60000);
  offText = "离下班 " + Math.floor(mins / 60) + " 小时 " + (mins % 60) + " 分钟";
}

// 离周末 (周六)
let toWeekend = (6 - now.getDay() + 7) % 7;
if (now.getDay() === 6) toWeekend = 0;
const weekendText = toWeekend === 0 ? "今天就是周末 🎉" : "离周末还有 " + toWeekend + " 天";

// 今年 / 本月进度
const yearStart = new Date(now.getFullYear(), 0, 1);
const yearEnd = new Date(now.getFullYear() + 1, 0, 1);
const yearPct = ((now - yearStart) / (yearEnd - yearStart) * 100).toFixed(1);
const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
const monthPct = ((now - monthStart) / (monthEnd - monthStart) * 100).toFixed(1);

// 下一个假期
const holidays = [
  ["圣诞节", new Date(2026, 11, 25)],
  ["元旦", new Date(2027, 0, 1)],
  ["春节", new Date(2027, 1, 5)],
  ["清明节", new Date(2027, 3, 3)],
  ["劳动节", new Date(2027, 4, 1)],
  ["端午节", new Date(2027, 5, 9)],
  ["中秋节", new Date(2027, 8, 15)],
  ["国庆节", new Date(2027, 9, 1)],
];
let nextHoliday = null;
for (const h of holidays) {
  if (daysBetween(now, h[1]) >= 0) { nextHoliday = h; break; }
}
const holidayText = nextHoliday
  ? "离" + nextHoliday[0] + "还有 " + daysBetween(now, nextHoliday[1]) + " 天"
  : "";

// Surge 启动时间: 首次刷到本面板的时间, 存在本机, Surge 重启 / 重新安装后会重新计时
let firstRun = read(FIRST_RUN_KEY);
if (!firstRun) {
  firstRun = String(now.getTime());
  write(FIRST_RUN_KEY, firstRun);
}
const started = new Date(parseInt(firstRun, 10));
const elapsedDays = Math.floor((now - started) / 86400000);
const elapsedHours = Math.floor(((now - started) % 86400000) / 3600000);
const uptimeText = elapsedDays > 0
  ? "Surge 已运行 " + elapsedDays + " 天 " + elapsedHours + " 小时"
  : "Surge 已运行 " + elapsedHours + " 小时";

const lines = [
  fmtDate(now) + " " + week + "　" + offText,
  weekendText + "　" + holidayText,
  "今年已过 " + yearPct + "%　本月已过 " + monthPct + "%",
  "Surge 启动于 " + fmtDate(started) + " " + fmtTime(started),
  uptimeText,
];
$done({ title: TITLE, content: lines.join("\n"), icon: ICON, "icon-color": COLOR });
