/*
  GLaDOS 自动签到 · Surge
  每天 07:15 自动签到, 成功后推送通知, 显示剩余天数
  凭据不写在文件里, 也不上传 GitHub:
  安装模块后, 在浏览器里登录一次 GLaDOS 并刷新, 脚本会自动抓取 Cookie
  存到 Surge 本机的 $persistentStore 里, 只有你的手机能读到

  注意 (2026-11 之后):
  GLaDOS 官方加了 challenge/proof 校验, 旧的纯 HTTP 签到仍能请求成功,
  但可能只拿到 1 分, 而不是以前的满分。
  这是 GLaDOS 那边的规则变化, 不是脚本坏了。
  如果想拿满分, 需要用浏览器里真实签到, 或用已同步新协议的
  GitHub Actions 版。Surge 版的优点是手机上就能跑, 不用开电脑。

  安装后必须开: 脚本 (Scripting) / 改写 (Rewrite) / MitM,
  并安装信任 Surge 的 CA 证书, 否则抓不到 Cookie。
*/

const COOKIE_KEY = "glados_cookie";
const ORIGIN_KEY = "glados_origin";
const LAST_KEY = "glados_last_checkin_date";
const DEFAULT_ORIGIN = "https://glados.rocks";
const CHECKIN_PATH = "/api/user/checkin";
const STATUS_PATH = "/api/user/status";

function read(key) {
  try { return $persistentStore.read(key); } catch (_) { return null; }
}
function write(key, value) {
  try { $persistentStore.write(value, key); } catch (_) {}
}
function notify(title, subtitle, body) {
  try {
    if (typeof $notification !== "undefined") $notification.post(title, subtitle, body || "");
    else $notify(title, subtitle, body || "");
  } catch (_) {}
}
function todayKey() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function fail(msg) {
  notify("GLaDOS 签到失败", "", msg);
  $done({});
}

// ---------- 1. 抓 Cookie: 打开 GLaDOS 页面 / 刷新状态时触发 ----------
// Surge 的 http-request 脚本会在请求 glados.rocks 时运行, $request 里有 Cookie
if (typeof $request !== "undefined" && $request && $request.url) {
  try {
    const url = $request.url || "";
    const headers = $request.headers || {};
    const cookie = headers.Cookie || headers.cookie || "";
    if (cookie && (cookie.indexOf("koa:sess") >= 0 || cookie.indexOf("gld:sess") >= 0)) {
      write(COOKIE_KEY, cookie);
      const m = url.match(/^https:\/\/[^\/]+/);
      if (m) write(ORIGIN_KEY, m[0]);
      notify("GLaDOS", "已抓到登录凭据", "明天 07:15 会自动签到, 不用再管了");
    }
  } catch (e) {
    // 抓不到也不中断正常请求
  }
  $done({});
} else {
  // ---------- 2. 定时签到: cron 触发 ----------
  const cookie = read(COOKIE_KEY);
  const origin = read(ORIGIN_KEY) || DEFAULT_ORIGIN;
  if (!cookie) {
    fail("还没抓到 Cookie, 请先在浏览器里登录 GLaDOS (glados.rocks) 并刷新一次页面");
  } else {
    const token = origin.replace(/^https:\/\//, "");
    const headers = {
      "Cookie": cookie,
      "Referer": origin + "/console/checkin",
      "Origin": origin,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
    };
    $httpClient.post(
      { url: origin + CHECKIN_PATH, headers: headers, body: JSON.stringify({ token: token }), timeout: 15 },
      (error, response, data) => {
        if (error) return fail("请求失败: " + error);
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        const message = (json && (json.message || json.msg)) || ("HTTP " + (response && response.status));
        // 查一下剩余天数, 一起推给你
        $httpClient.get(
          { url: origin + STATUS_PATH, headers: headers, timeout: 15 },
          (_e2, _r2, data2) => {
            let left = "";
            try {
              const s = JSON.parse(data2);
              if (s && s.data && s.data.leftDays != null) left = "剩余 " + String(s.data.leftDays).split(".")[0] + " 天";
              if (s && s.data && s.data.email) left = (s.data.email + " ") + left;
            } catch (_) {}
            const body = left ? message + "\n" + left : message;
            write(LAST_KEY, todayKey());
            notify("GLaDOS 签到", message, left);
            $done({});
          }
        );
      }
    );
  }
}
