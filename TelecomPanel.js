/*
  中国电信 流量 / 话费 / 套餐 · Surge Panel
  显示: 话费余额、本月消费、总流量已用/剩余、通用流量、定向流量、积分、语音余量
  接口 (社区开源实现 cn-carrier-monitor 的电信 v1 通道, 只读查询):
    POST https://appfuwu.189.cn:9021/query/qryImportantData
    请求体里带 token、provinceCode、cityCode 和 Caesar 加密后的手机号,
    返回 responseData.data, 其中:
      话费余额 balanceInfo.indexBalanceDataInfo.balance (元, 欠费看 arrear)
      本月消费 balanceInfo.phoneBillRegion.subTitleHh (去掉“元”)
      流量 flowInfo.totalAmount / commonFlow / specialAmount 的 used / balance (单位 KB)
      积分 integralInfo.integral
      语音 voiceInfo.voiceDataInfo.used / total / balance
    注意: v1 接口不返回套餐名称, 套餐名只在 v2 通道里, 所以本面板
    抓到 v1 时只显示流量分项, 抓到 v2 时才能显示套餐名。

  凭据不写在文件里, 也不上传 GitHub:
  安装模块后, 打开中国电信 App, 进“余量查询 / 话费账单”页刷新一次,
  脚本会自动抓取这次查询请求的 URL 和请求体 (含 token) 存到 Surge 本机的
  $persistentStore 里, 只有你的手机能读到。面板之后就拿这个 token
  原样重放查询, 抓的是 v1 还是 v2 通道就重放哪条, v2 通道还能带出套餐名。
  token 失效后 (面板提示重新登录), 再打开 App 刷新一次即可。

  限制 (先说清楚):
  电信登录有设备信任校验 (错误码 3006) 和滑块/短信验证, Surge 脚本
  做不了登录, 只能重放 App 已经登录好的那次查询。如果 App 做了证书
  锁定导致抓不到, 面板会一直提示“还没抓到凭据”, 那就只能用电信 App
  或发短信 108 到 10001 查。

  安装后必须开: 脚本 (Scripting) / 改写 (Rewrite) / MitM,
  并安装信任 Surge 的 CA 证书, 否则抓不到。
*/

const REQ_KEY = "telecom_req_body";
const REQ_URL_KEY = "telecom_req_url";
const COOKIE_KEY = "telecom_cookie";
const DEFAULT_QUERY_URL = "https://appfuwu.189.cn:9021/query/qryImportantData";

function read(key) { try { return $persistentStore.read(key); } catch (_) { return null; } }
function write(key, value) { try { $persistentStore.write(value, key); } catch (_) {} }
function notify(title, subtitle, body) {
  try {
    if (typeof $notification !== "undefined") $notification.post(title, subtitle, body || "");
    else $notify(title, subtitle, body || "");
  } catch (_) {}
}
function toFloat(v) {
  const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.\-]/g, ""));
  return isFinite(n) ? n : null;
}
function kbToGB(kb) {
  const n = toFloat(kb);
  if (n == null) return null;
  return n / 1024 / 1024;
}
function fmtGB(v) { return v == null ? "—" : v.toFixed(2) + " GB"; }
function timestampNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + "00";
}

// ---------- 1. 抓查询凭据: 中国电信 App 查余量/账单时触发 ----------
// 抓两条通道, 哪条 App 实际走了就抓哪条:
//   v1: https://appfuwu.189.cn:9021/query/qryImportantData
//   v2: https://appfuwuhd.189.cn/query/qryUserUsage (带套餐名)
// 只存请求体和 URL, 面板之后原样重放, 不猜接口格式。
if (typeof $request !== "undefined" && $request && $request.url) {
  try {
    const url = $request.url || "";
    const body = $request.body || "";
    const isQuery = /\/query\/(qryImportantData|qryUserUsage)/.test(url);
    if (isQuery && body && body.length > 20) {
      write(REQ_URL_KEY, url.split("?")[0]);
      write(REQ_KEY, body);
      const headers = $request.headers || {};
      const cookie = headers.Cookie || headers.cookie || "";
      if (cookie) write(COOKIE_KEY, cookie);
      notify("中国电信", "已抓到查询凭据", "流量和话费面板可以刷数据了");
    }
  } catch (_) {}
  $done({});
} else {
  // ---------- 2. 面板: 重放上次抓到的查询 ----------
  const TITLE = "📱 中国电信";
  const params = parseArgs(typeof $argument === "string" ? $argument : "");
  const ICON = params.icon || "phone.fill";
  const COLOR = params.color || "#E11D48";
  const stored = read(REQ_KEY);
  const storedUrl = read(REQ_URL_KEY) || DEFAULT_QUERY_URL;
  if (!stored) {
    $done({ title: TITLE, content: "❌ 还没抓到凭据\n请打开中国电信 App, 进余量查询页刷新一次", icon: "exclamationmark.triangle.fill", "icon-color": "#EF4444" });
  } else {
    let reqBody = null;
    try { reqBody = JSON.parse(stored); } catch (_) {}
    if (!reqBody) {
      $done({ title: TITLE, content: "❌ 抓到的凭据不完整\n请重新打开中国电信 App 刷新一次", icon: "exclamationmark.triangle.fill", "icon-color": "#EF4444" });
    } else {
      if (reqBody.headerInfos) reqBody.headerInfos.timestamp = timestampNow();
      const headers = {
        "Accept": "application/json",
        "Content-Type": "application/json; charset=UTF-8",
        "user-agent": "P216010901",
      };
      const cookie = read(COOKIE_KEY);
      if (cookie) headers["Cookie"] = cookie;
      $httpClient.post({ url: storedUrl, headers: headers, body: JSON.stringify(reqBody), timeout: 15 }, (error, _response, data) => {
        if (error) {
          $done({ title: TITLE, content: "❌ 请求失败: " + error, icon: "exclamationmark.triangle.fill", "icon-color": "#EF4444" });
          return;
        }
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        const resp = json && json.responseData;
        const header = json && json.headerInfos;
        const code = header && header.code;
        const reason = (header && header.reason) || "";
        if (!resp || resp.resultCode !== "0000" || !resp.data ||
            ["1001", "2001", "9999", "X201", "X110"].indexOf(String(code)) >= 0 ||
            /重新登录|鉴权失败|未登录|token失效/.test(reason)) {
          $done({ title: TITLE, content: "❌ 登录已失效\n请重新打开中国电信 App, 进余量查询页刷新一次", icon: "exclamationmark.triangle.fill", "icon-color": "#EF4444" });
          return;
        }
        const d = resp.data;
        const lines = [];
        // v2 通道才有套餐名: productOFFInformation.content
        const planName = d.productOFFInformation && d.productOFFInformation.content;
        if (planName) lines.push("套餐 " + planName);
        const balInfo = (d.balanceInfo && d.balanceInfo.indexBalanceDataInfo) || {};
        let balance = toFloat(balInfo.balance);
        const arrear = toFloat(balInfo.arrear);
        if (balance === 0 && arrear != null && arrear > 0) balance = -arrear;
        lines.push("话费余额 " + (balance == null ? "—" : "¥" + balance.toFixed(2)));
        const monthCost = d.balanceInfo && d.balanceInfo.phoneBillRegion && toFloat(d.balanceInfo.phoneBillRegion.subTitleHh);
        if (monthCost != null) lines.push("本月消费 ¥" + monthCost.toFixed(2));
        const flow = d.flowInfo || {};
        const showFlow = (label, item) => {
          if (!item) return;
          const used = kbToGB(item.used);
          const left = kbToGB(item.balance);
          if (used == null && left == null) return;
          const total = (used != null && left != null) ? (used + left) : null;
          lines.push(label + " 已用 " + fmtGB(used) + "　剩余 " + fmtGB(left) + (total != null ? "　共 " + total.toFixed(2) + " GB" : ""));
        };
        showFlow("总流量", flow.totalAmount);
        showFlow("通用流量", flow.commonFlow);
        showFlow("定向流量", flow.specialAmount);
        if (d.integralInfo && d.integralInfo.integral != null) lines.push("积分 " + d.integralInfo.integral);
        const voice = (d.voiceInfo && d.voiceInfo.voiceDataInfo) || {};
        if (voice.used != null || voice.balance != null) {
          lines.push("语音 已用 " + (voice.used || "—") + " 分钟　剩余 " + (voice.balance || "—") + " 分钟");
        }
        $done({ title: TITLE, content: lines.join("\n"), icon: ICON, "icon-color": COLOR });
      });
    }
  }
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
