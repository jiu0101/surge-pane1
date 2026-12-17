/*
  中国电信 流量 / 话费 · 手动版 Surge Panel
  给抓不到凭据时用: 数字是你自己在模块参数里填的, 面板只负责算剩余、
  用了百分之几、到月底还剩几天、每天还能用多少。
  参数(argument, 在 Surge 模块设置里改, 改完点面板刷新就更新):
    plan=5G 畅享套餐
    total=30        套餐总流量, 单位 GB
    used=10.5       本月已用流量, 单位 GB
    balance=52.36   话费余额, 单位元
    cost=128.5      本月消费, 单位元 (可省略)
    voice_total=300 套餐语音总分钟 (可省略)
    voice_used=120  语音已用分钟 (可省略)
    reset=1         每月几号重置流量, 默认 1 号
    icon=phone.fill&color=#E11D48
  刷新间隔在 .sgmodule 里设置, 默认 3600 秒 (1 小时)
  注意: 手动版不能自动刷新真实数据, 用量变了要自己来改 used / balance
  这两个数, 改完面板就跟着变。
*/

const TITLE = "📱 中国电信";

const params = parseArgs(typeof $argument === "string" ? $argument : "");
const ICON = params.icon || "phone.fill";
const COLOR = params.color || "#E11D48";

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
function num(v) {
  const n = parseFloat(v);
  return isFinite(n) ? n : null;
}
function fmtGB(v) { return v == null ? "—" : v.toFixed(2) + " GB"; }

const plan = params.plan || "";
const total = num(params.total);
const used = num(params.used);
const balance = num(params.balance);
const cost = num(params.cost);
const voiceTotal = num(params.voice_total);
const voiceUsed = num(params.voice_used);
const resetDay = parseInt(params.reset, 10) || 1;

const now = new Date();
const lines = [];
if (plan) lines.push("套餐 " + plan);
if (balance != null) lines.push("话费余额 ¥" + balance.toFixed(2));
if (cost != null) lines.push("本月消费 ¥" + cost.toFixed(2));
if (total != null && used != null) {
  const left = total - used;
  const pct = total > 0 ? (used / total * 100) : null;
  lines.push("流量 已用 " + fmtGB(used) + "　剩余 " + fmtGB(left) + "　共 " + fmtGB(total));
  if (pct != null) lines.push("已用 " + pct.toFixed(1) + "%" + (pct >= 90 ? " ⚠️ 快用完了" : pct >= 80 ? " ⚠️ 用了八成" : ""));
  // 到重置日还剩几天, 每天还能用多少
  let reset = new Date(now.getFullYear(), now.getMonth(), resetDay);
  if (reset <= now) reset = new Date(now.getFullYear(), now.getMonth() + 1, resetDay);
  const daysLeft = Math.ceil((reset - now) / 86400000);
  if (left != null && daysLeft > 0) {
    lines.push("离流量重置还有 " + daysLeft + " 天　每天还能用 " + (left / daysLeft).toFixed(2) + " GB");
  }
} else if (total != null) {
  lines.push("套餐总流量 " + fmtGB(total));
} else if (used != null) {
  lines.push("本月已用 " + fmtGB(used));
}
if (voiceTotal != null && voiceUsed != null) {
  lines.push("语音 已用 " + voiceUsed + " 分钟　剩余 " + (voiceTotal - voiceUsed) + " 分钟");
}
if (lines.length === 0) {
  lines.push("还没填数");
  lines.push("去模块设置里填 total / used / balance");
}
$done({ title: TITLE, content: lines.join("\n"), icon: ICON, "icon-color": COLOR });
