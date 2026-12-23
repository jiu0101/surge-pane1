/*
  天气面板 · Surge Panel (App 内面板, 不是桌面小组件)
  Surge 不能像 Egern 那样把脚本小组件放到桌面上, 自带小组件只有开关/网速/今日流量,
  所以天气在 Surge 里只能做成 App 内 Panel, 长这样:
    桐乡 6° 大部多云
    最高 10° 最低 4° 体感 4°
    未来一小时可能有毛毛雨 · 最高 75%
    降水强度 ▂ ▄ ▄ ▃ ▂  现在 15分 30分 45分 60分
    23时 ☁️ 6° 降水 4% / 0时 ☁️ 6° ...
    空气 AQI 195 中度污染 · PM2.5 132
  数据源: Open-Meteo (免费, 无需 key), 空气质量同为 Open-Meteo
  https://api.open-meteo.com/v1/forecast
  https://air-quality-api.open-meteo.com/v1/air-quality
  未来一小时降水用 minutely_15, 每 15 分钟一个点 (现在/15/30/45/60 分钟);
  Open-Meteo 是 15 分钟一格, 没有苹果天气那种分钟级雷达,
  临界的毛毛雨 (比如 0.1mm 那种) 可能报不出来, 明天中午那种 0.2mm 的能报出来。
  参数(argument, 都可省略, 用 & 连接):
    lat=30.68         纬度 (默认 30.68, 桐乡)
    lon=120.61        经度 (默认 120.61)
    city=桐乡         城市名 (默认 桐乡)
    icon=cloud.sun    SF Symbol 图标
    color=#38BDF8     图标颜色
  刷新间隔在 .sgmodule 里设置, 默认 1800 秒 (30 分钟)
*/

const DEFAULT_LAT = "30.68";
const DEFAULT_LON = "120.61";
const DEFAULT_CITY = "桐乡";
const TITLE_PREFIX = "🌦 ";
const HTTP_TIMEOUT = 10; // 秒
const ERROR_ICON = "exclamationmark.triangle.fill";
const ERROR_COLOR = "#EF4444";

const params = parseArgs(typeof $argument === "string" ? $argument : "");
const ICON = params.icon || "cloud.sun";
const COLOR = params.color || "#38BDF8";
const lat = params.lat || DEFAULT_LAT;
const lon = params.lon || DEFAULT_LON;
const city = params.city || DEFAULT_CITY;

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(lat) +
  "&longitude=" + encodeURIComponent(lon) +
  "&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m" +
  "&hourly=temperature_2m,precipitation_probability,weather_code" +
  "&daily=weather_code,temperature_2m_max,temperature_2m_min" +
  "&minutely_15=precipitation,precipitation_probability,weather_code&forecast_minutely_15=8" +
  "&timezone=Asia%2FShanghai&forecast_days=2";
const AQI_URL = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + encodeURIComponent(lat) +
  "&longitude=" + encodeURIComponent(lon) +
  "&current=us_aqi,pm2_5,pm10&timezone=Asia%2FShanghai";

// WMO 天气代码 -> [中文, emoji]
const WMO = {
  0: ["晴", "☀️"], 1: ["大部晴", "🌤️"], 2: ["多云", "⛅"], 3: ["阴", "☁️"],
  45: ["雾", "🌫️"], 48: ["雾凇", "🌫️"],
  51: ["毛毛雨", "🌦️"], 53: ["毛毛雨", "🌦️"], 55: ["毛毛雨", "🌦️"],
  56: ["冻毛毛雨", "🌧️"], 57: ["冻毛毛雨", "🌧️"],
  61: ["小雨", "🌧️"], 63: ["中雨", "🌧️"], 65: ["大雨", "🌧️"],
  66: ["冻雨", "🌧️"], 67: ["冻雨", "🌧️"],
  71: ["小雪", "🌨️"], 73: ["中雪", "🌨️"], 75: ["大雪", "❄️"], 77: ["雪粒", "🌨️"],
  80: ["阵雨", "🌦️"], 81: ["阵雨", "🌦️"], 82: ["暴雨", "🌧️"],
  85: ["阵雪", "🌨️"], 86: ["阵雪", "🌨️"],
  95: ["雷阵雨", "⛈️"], 96: ["冰雹雷阵雨", "⛈️"], 99: ["冰雹雷阵雨", "⛈️"],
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

function wmo(code) {
  return WMO[code] || ["未知", "🌡️"];
}

function windDir(deg) {
  const dirs = ["北", "北东北", "东北", "东东北", "东", "东东南", "东南", "南东南", "南", "南西南", "西南", "西西南", "西", "西西北", "西北", "北西北"];
  return dirs[Math.round(((Number(deg) || 0) % 360) / 22.5) % 16] + "风";
}

function aqiLevel(aqi) {
  aqi = Number(aqi) || 0;
  if (aqi <= 50) return "优";
  if (aqi <= 100) return "良";
  if (aqi <= 150) return "轻度污染";
  if (aqi <= 200) return "中度污染";
  if (aqi <= 300) return "重度污染";
  return "严重污染";
}

function round1(n) {
  return (Math.round(Number(n) * 10) / 10).toString();
}

function barChar(mm) {
  if (mm <= 0) return "▁";
  if (mm <= 0.05) return "▂";
  if (mm <= 0.1) return "▃";
  if (mm <= 0.2) return "▄";
  if (mm <= 0.5) return "▅";
  if (mm <= 1) return "▆";
  return "▇";
}

function rainName(code) {
  if ([51, 53, 55, 56, 57].indexOf(code) >= 0) return "毛毛雨";
  if (code === 61) return "小雨";
  if (code === 63) return "中雨";
  if (code === 65) return "大雨";
  if ([66, 67].indexOf(code) >= 0) return "冻雨";
  if ([80, 81].indexOf(code) >= 0) return "阵雨";
  if (code === 82) return "暴雨";
  if ([71, 73, 75, 77, 85, 86].indexOf(code) >= 0) return "雪";
  if ([95, 96, 99].indexOf(code) >= 0) return "雷阵雨";
  return "小雨";
}

function fail(msg, title) {
  $done({ title: title || (TITLE_PREFIX + city), content: "❌ " + msg, icon: ERROR_ICON, "icon-color": ERROR_COLOR });
}

$httpClient.get({ url: FORECAST_URL, timeout: HTTP_TIMEOUT }, (error, response, data) => {
  try {
    if (error) return fail("请求失败: " + error);
    if (!response || response.status !== 200) return fail("天气接口返回 HTTP " + (response && response.status));

    let j;
    try { j = JSON.parse(data); } catch (_) {}
    const cur = j && j.current;
    const daily = j && j.daily;
    const hourly = j && j.hourly;
    if (!cur || !daily || !hourly) return fail("天气接口返回的数据无法解析");

    const now = wmo(cur.weather_code);
    const title = TITLE_PREFIX + city + " " + round1(cur.temperature_2m) + "° " + now[0];
    const lines = [];

    lines.push("最高 " + round1(daily.temperature_2m_max[0]) + "°　最低 " + round1(daily.temperature_2m_min[0]) + "°　体感 " + round1(cur.apparent_temperature) + "°");

    // 未来一小时降水 (minutely_15, 现在/15/30/45/60 分钟)
    const minutely = j.minutely_15 || {};
    const mTimes = minutely.time || [];
    let start = 0;
    for (let i = 0; i < mTimes.length; i++) {
      if (mTimes[i] >= (cur.time || "")) { start = i; break; }
    }
    const pts = [];
    for (let i = start; i < Math.min(start + 5, mTimes.length); i++) {
      pts.push({
        mm: Number((minutely.precipitation || [])[i]) || 0,
        prob: Number((minutely.precipitation_probability || [])[i]) || 0,
        code: Number((minutely.weather_code || [])[i]),
      });
    }
    if (pts.length) {
      let maxMm = 0;
      let maxProb = 0;
      let worst = null;
      for (const p of pts) {
        maxMm = Math.max(maxMm, p.mm);
        maxProb = Math.max(maxProb, p.prob);
        if (p.mm > 0 && (worst == null || p.mm > worst.mm)) worst = p;
      }
      if (worst == null) {
        worst = pts[0];
        for (const p of pts) if (p.prob > worst.prob) worst = p;
      }
      const hasRain = maxMm > 0 || maxProb >= 30;
      const bar = pts.map((p) => barChar(p.mm)).join(" ");
      lines.push((hasRain ? "🌧️ " : "☁️ ") + (hasRain ? "未来一小时可能有" + rainName(worst.code) : "未来一小时无降水") + " · 最高 " + maxProb + "%");
      lines.push("降水强度 " + bar + "　现在 15分 30分 45分 60分");
    }

    // 未来 6 小时
    lines.push("—— 未来 6 小时 ——");
    const times = hourly.time || [];
    const nowHour = String(cur.time || "").slice(0, 13);
    let hStart = 0;
    for (let i = 0; i < times.length; i++) {
      if (times[i].slice(0, 13) === nowHour) { hStart = i; break; }
    }
    for (let i = hStart + 1; i < Math.min(hStart + 7, times.length); i++) {
      const h = wmo(hourly.weather_code[i]);
      lines.push(times[i].slice(11, 13) + "时 " + h[1] + " " + h[0] + " " + round1(hourly.temperature_2m[i]) + "°　降水 " + (hourly.precipitation_probability[i] == null ? "—" : hourly.precipitation_probability[i] + "%"));
    }

    lines.push("💧 湿度 " + cur.relative_humidity_2m + "%　🌬️ " + windDir(cur.wind_direction_10m) + " " + round1(cur.wind_speed_10m) + " km/h");

    // 空气质量: 再查一次, 只补一行, 失败也不影响主面板
    $httpClient.get({ url: AQI_URL, timeout: HTTP_TIMEOUT }, (_e2, _r2, data2) => {
      try {
        const j2 = JSON.parse(data2);
        const a = j2 && j2.current;
        if (a && a.us_aqi != null) {
          lines.push("😷 空气 AQI " + a.us_aqi + " " + aqiLevel(a.us_aqi) + " · PM2.5 " + round1(a.pm2_5) + " · PM10 " + round1(a.pm10));
        }
      } catch (_) {}
      $done({ title: title, content: lines.join("\n"), icon: ICON, "icon-color": COLOR });
    });
  } catch (e) {
    fail(String((e && e.message) || e));
  }
});
