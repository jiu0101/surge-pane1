/*
  Surge 启动时间 · Surge Panel
  显示: Surge 启动于哪天几点、已运行多久
  说明: Surge 本身不给脚本提供真正的启动时间, 所以启动时间是本面板
  第一次刷到的时候记下来的, 存在本机, Surge 重启 / 重新安装后会重新计时。
  参数(argument, 都可省略):
    icon=power&color=#10B981
  刷新间隔在 .sgmodule 里设置, 默认 1800 秒 (30 分钟)
*/

const TITLE = "⏱️ Surge 启动时间";
const FIRST_RUN_KEY = "surge_uptime_first_run";

const params = parseArgs(typeof $argument === "string" ? $argument : "");
const ICON = params.icon || "power";
const COLOR = params.color || "#10B981";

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

const now = new Date();
let firstRun = read(FIRST_RUN_KEY);
if (!firstRun) {
  firstRun = String(now.getTime());
  write(FIRST_RUN_KEY, firstRun);
}
const started = new Date(parseInt(firstRun, 10));
const elapsedDays = Math.floor((now - started) / 86400000);
const elapsedHours = Math.floor(((now - started) % 86400000) / 3600000);
const elapsedMins = Math.floor(((now - started) % 3600000) / 60000);
const uptimeText = elapsedDays > 0
  ? "已运行 " + elapsedDays + " 天 " + elapsedHours + " 小时 " + elapsedMins + " 分钟"
  : "已运行 " + elapsedHours + " 小时 " + elapsedMins + " 分钟";

const lines = [
  "启动于 " + fmtDate(started) + " " + fmtTime(started),
  uptimeText,
];
$done({ title: TITLE, content: lines.join("\n"), icon: ICON, "icon-color": COLOR });
