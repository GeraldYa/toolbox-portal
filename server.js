const express = require('express');
const crypto = require('crypto');

const app = express();
const PORT = 3080;

// Open-Meteo coordinates (Niagara Falls, Canada)
const WEATHER_LAT = process.env.WEATHER_LAT || '43.06';
const WEATHER_LON = process.env.WEATHER_LON || '-79.09';

// Password hash for protected tools (SHA256)
const PROTECTED_HASH = 'f7749fd49131372478244fb84695a72ecbe9b88c050fae49aad0b4eab619ec4e';

// All tools are external links
const TOOLS = [
  {
    id: 'thought-evolution', name: '思维进化', icon: '🧠', color: '#8B5CF6',
    description: 'AI 内容改写工具，多平台多风格',
    external: 'https://mirror.kan-pian.com',
  },
  {
    id: 'files', name: '文件管理器', icon: '📁', color: '#4A90D9',
    description: '浏览和管理服务器文件',
    external: 'https://files.kan-pian.com',
    protected: true,
  },
  {
    id: 'terminal', name: 'Web 终端', icon: '🖥️', color: '#4EC9B0',
    description: '浏览器内访问服务器终端',
    external: 'https://terminal.kan-pian.com',
    protected: true,
  },
  {
    id: 'usage', name: 'Claude 用量', icon: '📊', color: '#D4A574',
    description: '查看 Claude 订阅用量',
    external: 'https://claude.ai/settings/usage',
  },
];

app.use(express.static('public'));
app.use(express.json());

// API: tool list
app.get('/api/tools', (_req, res) => {
  res.json(TOOLS.map(t => ({ ...t, iconUrl: `/icons/${t.id}.svg` })));
});

// API: verify password for protected tools
app.post('/api/verify', (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.json({ ok: false });
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  res.json({ ok: crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(PROTECTED_HASH)) });
});

// API: weather (cached 30min) via Open-Meteo
let weatherCache = { data: null, ts: 0 };
app.get('/api/weather', async (_req, res) => {
  const now = Date.now();
  if (weatherCache.data && now - weatherCache.ts < 30 * 60 * 1000) {
    return res.json(weatherCache.data);
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${WEATHER_LAT}&longitude=${WEATHER_LON}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code&timezone=America/Toronto`;
    const resp = await fetch(url);
    const json = await resp.json();
    const c = json.current;
    const result = {
      temp: String(Math.round(c.temperature_2m)),
      feelsLike: String(Math.round(c.apparent_temperature)),
      desc: wmoDescription(c.weather_code),
      humidity: String(c.relative_humidity_2m),
      icon: wmoEmoji(c.weather_code),
    };
    weatherCache = { data: result, ts: now };
    res.json(result);
  } catch {
    res.json({ temp: '--', desc: 'N/A', icon: '\u{1F321}\uFE0F' });
  }
});

function wmoEmoji(code) {
  if (code === 0) return '\u2600\uFE0F';
  if (code <= 2) return '\u26C5';
  if (code === 3) return '\u2601\uFE0F';
  if ([45, 48].includes(code)) return '\u{1F32B}\uFE0F';
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return '\u{1F327}\uFE0F';
  if ([71,73,75,77,85,86].includes(code)) return '\u{1F328}\uFE0F';
  if ([95,96,99].includes(code)) return '\u26C8\uFE0F';
  return '\u{1F321}\uFE0F';
}

function wmoDescription(code) {
  const desc = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Rime fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle',
    56: 'Freezing drizzle', 57: 'Dense freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    66: 'Freezing rain', 67: 'Heavy freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Light showers', 81: 'Showers', 82: 'Violent showers',
    85: 'Light snow showers', 86: 'Heavy snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm + hail', 99: 'Thunderstorm + heavy hail',
  };
  return desc[code] || 'Unknown';
}

// API: wallpapers (cached 6h, from wallhaven)
let wallpaperCache = { data: null, ts: 0 };
app.get('/api/wallpapers', async (_req, res) => {
  const now = Date.now();
  if (wallpaperCache.data && now - wallpaperCache.ts < 6 * 60 * 60 * 1000) {
    return res.json(wallpaperCache.data);
  }
  try {
    const queries = ['sexy+girl', 'model', 'bikini+girl'];
    const urlSet = new Set();
    for (const q of queries) {
      for (const page of [1, 2]) {
        const resp = await fetch(`https://wallhaven.cc/api/v1/search?q=${q}&categories=100&purity=110&sorting=toplist&order=desc&topRange=3y&atleast=1920x1080&page=${page}`);
        const json = await resp.json();
        for (const w of json.data || []) urlSet.add(w.path);
      }
    }
    wallpaperCache = { data: [...urlSet], ts: now };
    res.json(wallpaperCache.data);
  } catch {
    res.json([]);
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Toolbox running at http://0.0.0.0:${PORT}`);
});
