/*
  有雨提醒 · Surge cron (下雨才推, 不下雨不打扰)
  每 30 分钟查一次 Open-Meteo minutely_15, 未来一小时要下雨才推一次通知,
  同一场雨只推一次 (用 $persistentStore 记下已推过的那场雨的开始时间),
  雨停了再下会再推。
  只在 06:00-23:00 之间推, 半夜不打扰。
  触发条件: 未来一小时内有降水量 (mm > 0), 或降水概率 >= 50%。
  临界毛毛雨注意: Open-Meteo 是 15 分钟一格, 没有苹果天气那种分钟级雷达,
  0.1mm 那种临界毛毛雨可能报不出来, 0.2mm 以上的能报出来。
  数据源: Open-Meteo (免费, 无需 key)
  https://api.open-meteo.com/v1/forecast
  参数(argument, 都可省略, 用 & 连接):
    lat=30.68         纬度 (默认 30.68, 桐乡)
    lon=120.61        经度 (默认 120.61)
    city=桐乡         城市名 (默认 桐乡)
    icon=cloud.rain   SF Symbol 图标
    color=#38BDF8     图标颜色
  注意: 只有 Surge 开着时定时脚本才跑, 用 Egern 当主力时这条不会跑。
  定时在 .sgmodule 里设置, 默认每 30 分钟一次 (cronexp "0,30 * * * *")。
*/

const DEFAULT_LAT = "30.68";
const DEFAULT_LON = "120.61";
const DEFAULT_CITY = "桐乡";
const TITLE = "🌧️ 有雨提醒";
const HTTP_TIMEOUT = 10; // 秒
const STORE_KEY = "RainAlert.lastNotified";

const params = parseArgs(typeof $argument === "string" ? $argument : "");
const ICON = params.icon || "cloud.rain";
const COLOR = params.color || "#38BDF8";
const lat = params.lat || DEFAULT_LAT;
const lon = params.lon || DEFAULT_LON;
const city = params.city || DEFAULT_CITY;

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(lat) +
  "&longitude=" + encodeURIComponent(lon) +
  "&current=temperature_2m,weather_code" +
  "&minutely_15=precipitation,precipitation_probability,weather_code&forecast_minutely_15=8" +
  "&timezone=Asia%2FShanghai&forecast_days=2";

// WMO 天气代码 -> 中文
const WMO = {
  51: "毛毛雨", 53: "毛毛雨", 55: "毛毛雨", 56: "冻毛毛雨", 57: "冻毛毛雨",
  61: "小雨", 63: "中雨", 65: "大雨", 66: "冻雨", 67: "冻雨",
  71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒",
  80: "阵雨", 81: "阵雨", 82: "暴雨",
  85: "阵雪", 86: "阵雪",
  95: "雷阵雨", 96: "冰雹雷阵雨", 99: "冰雹雷阵雨",
};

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

function rainName(code) {
  return WMO[code] || "小雨";
}

function hhmm(iso) {
  const m = String(iso || "").match(/T(\d{2}:\d{2})/);
  return m ? m[1] : "—";
}

$httpClient.get({ url: FORECAST_URL, timeout: HTTP_TIMEOUT }, (error, response, data) => {
  try {
    // 接口失败时静默退出, 不弹报错 (每 30 分钟跑一次, 报错刷屏没意义)
    if (error) return $done();
    if (!response || response.status !== 200) return $done();

    let j;
    try { j = JSON.parse(data); } catch (_) { return $done(); }
    const cur = j && j.current;
    const minutely = j && j.minutely_15;
    if (!cur || !minutely) return $done();

    // 半夜 23:00-06:00 不推
    const hour = Number(String(cur.time || "").slice(11, 13));
    if (hour >= 23 || hour < 6) return $done();

    // 未来一小时: 从当前时间往后 5 个 15 分钟点
    const mTimes = minutely.time || [];
    let start = 0;
    for (let i = 0; i < mTimes.length; i++) {
      if (mTimes[i] >= (cur.time || "")) { start = i; break; }
    }
    const pts = [];
    for (let i = start; i < Math.min(start + 5, mTimes.length); i++) {
      pts.push({
        time: mTimes[i],
        mm: Number((minutely.precipitation || [])[i]) || 0,
        prob: Number((minutely.precipitation_probability || [])[i]) || 0,
        code: Number((minutely.weather_code || [])[i]),
      });
    }
    if (!pts.length) return $done();

    let maxMm = 0;
    let maxProb = 0;
    let firstRain = null;
    let worst = null;
    for (const p of pts) {
      maxMm = Math.max(maxMm, p.mm);
      maxProb = Math.max(maxProb, p.prob);
      const isRain = p.mm > 0 || p.prob >= 50;
      if (isRain && firstRain == null) firstRain = p;
      if (p.mm > 0 && (worst == null || p.mm > worst.mm)) worst = p;
    }
    if (firstRain == null) return $done(); // 未来一小时没雨, 不推
    if (worst == null) {
      worst = pts[0];
      for (const p of pts) if (p.prob > worst.prob) worst = p;
    }

    // 同一场雨只推一次: 记下这场雨的开始时间, 一样就跳过
    const key = firstRain.time;
    let last = null;
    try { last = $persistentStore.read(STORE_KEY); } catch (_) {}
    if (last === key) return $done();
    try { $persistentStore.write(STORE_KEY, key); } catch (_) {}

    const body =
      city + " " + hhmm(firstRain.time) + " 开始下" + rainName(worst.code) +
      "，未来一小时最高降水概率 " + maxProb + "%" +
      (maxMm > 0 ? "，最大降水量 " + maxMm + "mm" : "") +
      "。\n☂️ 出门记得带伞";
    $notification.post(TITLE, "", body);
    $done();
  } catch (_) {
    $done();
  }
});
