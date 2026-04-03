const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3080;

// Open-Meteo coordinates (Niagara Falls, Canada)
const WEATHER_LAT = process.env.WEATHER_LAT || '43.06';
const WEATHER_LON = process.env.WEATHER_LON || '-79.09';

// Password hash for protected tools (SHA256)
const PROTECTED_HASH = 'f7749fd49131372478244fb84695a72ecbe9b88c050fae49aad0b4eab619ec4e';

// PIN gate for toolbox homepage (SHA256 of PIN)
const TOOLBOX_PIN_HASH = 'b3282a2f2a28757b3a18ab833de16a9c54518c0b0cf493e3f0a7cf09386f326a';

// HTML escape for SSR
function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Document viewer directory
const DOCS_DIR = process.env.DOCS_DIR || '/home/gerald/.claude/workspace/docs';
try { fs.mkdirSync(DOCS_DIR, { recursive: true }); } catch {}

// Docs auth (external access only)
const DOCS_AUTH_USER = 'gerald';
const DOCS_AUTH_HASH = 'a58b058ded39b3ea53a625cb8b22e9d2947692ee4cb201d01977131978d82dcd';
const DOCS_AUTH_SECRET = crypto.randomBytes(32).toString('hex');

function parseCookies(req) {
  const cookies = {};
  (req.headers.cookie || '').split(';').forEach(c => {
    const [k, ...rest] = c.trim().split('=');
    if (k) cookies[k] = decodeURIComponent(rest.join('=') || '');
  });
  return cookies;
}

function generateDocsToken() {
  const payload = Date.now().toString();
  const sig = crypto.createHmac('sha256', DOCS_AUTH_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyDocsToken(token) {
  if (!token) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  try {
    const expected = crypto.createHmac('sha256', DOCS_AUTH_SECRET).update(payload).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch { return false; }
}

function requireDocsAuth(req, res, next) {
  // Docs are public — no auth required
  return next();
}

// Short link: file path <-> 6-char hash
function fileToShortId(filePath) {
  return crypto.createHash('md5').update(filePath).digest('base64url').slice(0, 6);
}
function buildShortLinkMap() {
  const map = {};
  function scan(dir, prefix) {
    try {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name.startsWith('.')) continue;
        const rel = prefix ? `${prefix}/${e.name}` : e.name;
        if (e.isDirectory()) scan(path.join(dir, e.name), rel);
        else map[fileToShortId(rel)] = rel;
      }
    } catch {}
  }
  scan(DOCS_DIR, '');
  return map;
}
let shortLinkMap = buildShortLinkMap();
// Refresh map periodically
setInterval(() => { shortLinkMap = buildShortLinkMap(); }, 60 * 1000);

// All tools — each has a category: 'services' | 'media' | 'ai' | 'external'
const TOOLS = [
  // --- Services ---
  {
    id: 'thought-evolution',
    category: 'services',
    name: { zh: '思维进化', en: 'Thought Evolution' },
    description: { zh: 'AI 内容改写，多平台多风格', en: 'AI rewriting, multi-platform & style' },
    external: 'https://mirror.kan-pian.com',
    internal: 'http://192.168.2.91:8088',
  },
  {
    id: 'usage',
    category: 'services',
    name: { zh: 'Claude 用量', en: 'Claude Usage' },
    description: { zh: '用量监控、趋势图、重置倒计时', en: 'Usage monitor, trends & reset countdown' },
    external: '/usage/',
    internal: '/usage/',
  },
  {
    id: 'geeksquad-quote',
    category: 'services',
    name: { zh: 'Geek Squad 报价', en: 'Geek Squad Quote' },
    description: { zh: '输入 SKU 自动生成报价单', en: 'Generate quotes from Best Buy SKUs' },
    external: 'https://quote.kan-pian.com',
    internal: 'http://192.168.2.91:3081',
  },
  {
    id: 'polymarket',
    category: 'services',
    name: { zh: 'Polymarket', en: 'Polymarket' },
    description: { zh: '市场浏览、交易下单、持仓管理', en: 'Market explorer, trading & portfolio' },
    external: 'https://poly.kan-pian.com',
    internal: 'http://192.168.2.91:3082',
  },
  {
    id: 'docs',
    category: 'services',
    name: { zh: '文档阅读器', en: 'Doc Viewer' },
    description: { zh: '美观预览墨生成的文档', en: 'Beautiful document viewer' },
    external: '/docs/',
    internal: '/docs/',
  },
  {
    id: 'eink',
    category: 'services',
    name: { zh: 'E-ink 控制台', en: 'E-ink Dashboard' },
    description: { zh: 'E-ink 面板管理', en: 'E-ink dashboard manager' },
    external: 'https://display.kan-pian.com/eink',
    internal: 'http://192.168.2.91:3100/eink',
  },
  {
    id: 'fieldops',
    category: 'services',
    name: { zh: '外勤调度', en: 'FieldOps' },
    description: { zh: '智能外勤调度路线优化演示', en: 'Smart field service routing demo' },
    external: 'https://fieldops.kan-pian.com',
    internal: 'http://192.168.2.91:3083',
  },
  {
    id: 'storeops',
    category: 'services',
    name: { zh: '门店运营', en: 'StoreOps' },
    description: { zh: '门店P&L/库存/人力运营分析演示', en: 'Store P&L, inventory & workforce' },
    external: 'https://storeops.kan-pian.com',
    internal: 'http://192.168.2.91:3084',
  },
  {
    id: 'dashboard',
    category: 'services',
    name: { zh: '家庭仪表盘', en: 'Home Dashboard' },
    description: { zh: 'Bot/系统/服务实时监控', en: 'Real-time home infrastructure monitor' },
    external: 'https://dashboard.kan-pian.com',
    internal: 'http://192.168.2.91:3085',
  },
  // --- Media & NAS ---
  {
    id: 'jellyfin',
    category: 'media',
    name: { zh: 'Jellyfin', en: 'Jellyfin' },
    description: { zh: '影音媒体库', en: 'Media server' },
    external: 'https://jellyfin.kan-pian.com',
    internal: 'http://192.168.2.91:8096',
  },
  {
    id: 'qbittorrent',
    category: 'media',
    name: { zh: 'qBittorrent', en: 'qBittorrent' },
    description: { zh: 'BT 下载管理', en: 'Torrent manager' },
    external: 'https://torrent.kan-pian.com',
    internal: 'http://192.168.2.91:8989',
  },
  {
    id: 'ugos',
    category: 'media',
    name: { zh: 'UGOS', en: 'UGOS' },
    description: { zh: 'NAS 管理界面', en: 'NAS management' },
    external: 'https://nas.kan-pian.com',
    internal: 'http://192.168.2.91:9999',
  },
  // --- AI ---
  {
    id: 'chatgpt',
    category: 'ai',
    name: { zh: 'ChatGPT', en: 'ChatGPT' },
    description: { zh: 'OpenAI 大模型', en: 'OpenAI language model' },
    external: 'https://chatgpt.com',
  },
  {
    id: 'claude',
    category: 'ai',
    name: { zh: 'Claude', en: 'Claude' },
    description: { zh: 'Anthropic 大模型', en: 'Anthropic language model' },
    external: 'https://claude.ai/new',
  },
  {
    id: 'gemini',
    category: 'ai',
    name: { zh: 'Gemini', en: 'Gemini' },
    description: { zh: 'Google 大模型', en: 'Google language model' },
    external: 'https://gemini.google.com/app',
  },
  {
    id: 'grok',
    category: 'ai',
    name: { zh: 'Grok', en: 'Grok' },
    description: { zh: 'xAI 大模型', en: 'xAI language model' },
    external: 'https://grok.com',
  },
  {
    id: 'deepseek',
    category: 'ai',
    name: { zh: 'DeepSeek', en: 'DeepSeek' },
    description: { zh: 'DeepSeek 大模型', en: 'DeepSeek language model' },
    external: 'https://chat.deepseek.com',
  },
  // --- External ---
  {
    id: 'mteam',
    category: 'external',
    name: { zh: 'M-Team 馒头', en: 'M-Team' },
    description: { zh: 'PT 站', en: 'Private tracker' },
    external: 'https://kp.m-team.cc/index',
  },
  {
    id: 'dzmm',
    category: 'external',
    name: { zh: 'DZMM', en: 'DZMM' },
    description: { zh: 'AI 角色扮演创作平台', en: 'AI character roleplay platform' },
    external: 'https://www.dzmm.ai/',
  },
  {
    id: 'github',
    category: 'external',
    name: { zh: 'GitHub', en: 'GitHub' },
    description: { zh: '个人主页 & 代码仓库', en: 'Profile & repositories' },
    external: 'https://github.com/geraldya',
  },
];

app.use(express.json());

// Short link: /d/:id -> serve docs with SSR (not redirect, so bots get content directly)
app.get('/d/:id', requireDocsAuth, (req, res) => {
  const filePath = shortLinkMap[req.params.id];
  if (!filePath) return res.status(404).send('Not found');

  const fullPath = path.resolve(DOCS_DIR, filePath);
  if (!fullPath.startsWith(path.resolve(DOCS_DIR))) {
    return res.status(403).send('Access denied');
  }

  try {
    const content = fs.readFileSync(fullPath, 'utf-8');
    const name = path.basename(fullPath);
    const htmlContent = escapeHtml(content);
    const indexHtml = fs.readFileSync(path.join(__dirname, 'public/docs/index.html'), 'utf-8');
    const injection = `
    <meta name="description" content="${escapeHtml(name)} - 文档阅读器">
    <noscript><pre>${htmlContent}</pre></noscript>
    <script>window.__SSR_CONTENT__=${JSON.stringify({ content, name })};window.__SSR_FILE__=${JSON.stringify(filePath)};</script>`;
    const rendered = indexHtml
      .replace('</head>', injection + '\n</head>')
      .replace('href="docs.css"', 'href="/docs/docs.css"')
      .replace('src="docs.js"', 'src="/docs/docs.js"');
    res.send(rendered);
  } catch {
    res.redirect(`/docs/?file=${encodeURIComponent(filePath)}`);
  }
});

// API: get short link for a file
app.get('/api/docs/shortlink', requireDocsAuth, (req, res) => {
  const file = req.query.file;
  if (!file) return res.status(400).json({ error: 'No file specified' });
  const fullPath = path.resolve(DOCS_DIR, file);
  if (!fullPath.startsWith(path.resolve(DOCS_DIR)) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'File not found' });
  }
  const id = fileToShortId(file);
  shortLinkMap[id] = file; // ensure it's in the map
  res.json({ id, path: `/d/${id}` });
});

// API: check docs auth status
app.get('/api/docs/auth', (req, res) => {
  if (isLocalRequest(req)) return res.json({ ok: true, local: true });
  const token = parseCookies(req).docs_token;
  res.json({ ok: verifyDocsToken(token), local: false });
});

// API: docs login
app.post('/api/docs/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.json({ ok: false });
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  if (username === DOCS_AUTH_USER && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(DOCS_AUTH_HASH))) {
    const token = generateDocsToken();
    res.setHeader('Set-Cookie', `docs_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
    return res.json({ ok: true });
  }
  res.json({ ok: false });
});

// Serve docs with SSR when ?file= is present (so AI/bots can fetch content)
app.get('/docs/', (req, res, next) => {
  const file = req.query.file;
  if (!file) return next(); // no file param, serve static index.html

  const fullPath = path.resolve(DOCS_DIR, file);
  if (!fullPath.startsWith(path.resolve(DOCS_DIR))) {
    return res.status(403).send('Access denied');
  }

  try {
    const content = fs.readFileSync(fullPath, 'utf-8');
    const name = path.basename(fullPath);
    const htmlContent = escapeHtml(content);
    // Return a full HTML page with content embedded for bots,
    // plus the normal JS app for browser users
    const indexHtml = fs.readFileSync(path.join(__dirname, 'public/docs/index.html'), 'utf-8');
    // Insert content into a hidden <pre> and <meta> tags for SEO/bot access
    const injection = `
    <meta name="description" content="${escapeHtml(name)} - 文档阅读器">
    <noscript><pre>${htmlContent}</pre></noscript>
    <script>window.__SSR_CONTENT__=${JSON.stringify({ content, name })};</script>`;
    const rendered = indexHtml.replace('</head>', injection + '\n</head>');
    res.send(rendered);
  } catch {
    return next(); // file not found, fall through to static
  }
});

// ============ Claude Usage Tracker ============
const USAGE_DATA_FILE = path.join(__dirname, 'usage-history.json');
const USAGE_COLLECT_INTERVAL = 5 * 60 * 1000; // 5 min
const USAGE_MAX_AGE = 30 * 24 * 60 * 60 * 1000; // 30 days

function loadUsageHistory() {
  try { return JSON.parse(fs.readFileSync(USAGE_DATA_FILE, 'utf-8')); }
  catch { return []; }
}

function saveUsageHistory(data) {
  fs.writeFileSync(USAGE_DATA_FILE, JSON.stringify(data));
}

async function collectUsage() {
  try {
    const r = await fetch('http://localhost:3100/claude/status');
    const d = await r.json();
    if (!d.authed || !d.usage) return;
    const entry = {
      ts: Date.now(),
      h5: d.usage.five_hour?.utilization || 0,
      h5_reset: d.usage.five_hour?.resets_at || null,
      d7: d.usage.seven_day?.utilization || 0,
      d7_reset: d.usage.seven_day?.resets_at || null,
      sonnet: d.usage.seven_day_sonnet?.utilization || 0,
      sonnet_reset: d.usage.seven_day_sonnet?.resets_at || null,
    };
    const history = loadUsageHistory();
    history.push(entry);
    // Prune old entries
    const cutoff = Date.now() - USAGE_MAX_AGE;
    const pruned = history.filter(e => e.ts > cutoff);
    saveUsageHistory(pruned);
  } catch {}
}

// Collect on start, then every 5 min
collectUsage();
setInterval(collectUsage, USAGE_COLLECT_INTERVAL);

// API: current usage
app.get('/api/usage/current', async (req, res) => {
  try {
    const r = await fetch('http://localhost:3100/claude/status');
    const d = await r.json();
    res.json(d);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// API: usage history
app.get('/api/usage/history', (req, res) => {
  const days = parseInt(req.query.days) || 7;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const history = loadUsageHistory().filter(e => e.ts > cutoff);
  res.json(history);
});

// PIN gate: verify endpoint
app.post('/api/pin', (req, res) => {
  const { pin } = req.body || {};
  if (!pin) return res.json({ ok: false });
  const hash = crypto.createHash('sha256').update(pin).digest('hex');
  try {
    if (crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(TOOLBOX_PIN_HASH))) {
      res.setHeader('Set-Cookie', 'toolbox_pin=verified; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800');
      return res.json({ ok: true });
    }
  } catch {}
  res.json({ ok: false });
});

// PIN gate: middleware (public access to toolbox homepage requires PIN)
const PIN_GATE_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>访问验证</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Inter','Noto Sans SC',system-ui,sans-serif;background:#0d1117;color:#e6edf3;
  height:100vh;display:flex;align-items:center;justify-content:center}
.pin-box{text-align:center;padding:40px;border-radius:16px;background:#161b22;
  border:1px solid #30363d;min-width:300px}
.pin-icon{font-size:2.5rem;margin-bottom:16px}
.pin-title{font-size:1.2rem;font-weight:500;margin-bottom:24px;color:#8b949e}
.pin-inputs{display:flex;gap:12px;justify-content:center;margin-bottom:24px}
.pin-inputs input{width:52px;height:60px;text-align:center;font-size:1.5rem;font-weight:600;
  background:#0d1117;border:2px solid #30363d;border-radius:10px;color:#e6edf3;
  outline:none;transition:border-color .15s;caret-color:transparent}
.pin-inputs input:focus{border-color:#6c5ce7}
.pin-inputs input.shake{animation:shake .4s}
.pin-error{color:#f85149;font-size:.85rem;height:20px;margin-bottom:8px}
@keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
</style>
</head>
<body>
<div class="pin-box">
  <div class="pin-icon">🔑</div>
  <div class="pin-title">输入 PIN 码</div>
  <div class="pin-inputs" id="pin-inputs">
    <input type="tel" maxlength="1" inputmode="numeric" autofocus>
    <input type="tel" maxlength="1" inputmode="numeric">
    <input type="tel" maxlength="1" inputmode="numeric">
    <input type="tel" maxlength="1" inputmode="numeric">
  </div>
  <div class="pin-error" id="pin-error"></div>
</div>
<script>
const inputs=document.querySelectorAll('#pin-inputs input');
const error=document.getElementById('pin-error');
inputs.forEach((inp,i)=>{
  inp.addEventListener('input',()=>{
    inp.value=inp.value.replace(/\\D/g,'');
    if(inp.value&&i<3)inputs[i+1].focus();
    const pin=[...inputs].map(x=>x.value).join('');
    if(pin.length===4)verify(pin);
  });
  inp.addEventListener('keydown',e=>{
    if(e.key==='Backspace'&&!inp.value&&i>0){inputs[i-1].focus();inputs[i-1].value='';}
  });
  inp.addEventListener('paste',e=>{
    e.preventDefault();
    const text=(e.clipboardData.getData('text')||'').replace(/\\D/g,'').slice(0,4);
    text.split('').forEach((c,j)=>{if(inputs[j])inputs[j].value=c;});
    if(text.length===4)verify(text);else if(text.length>0)inputs[Math.min(text.length,3)].focus();
  });
});
async function verify(pin){
  try{
    const r=await fetch('/api/pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin})});
    const d=await r.json();
    if(d.ok){window.location.reload();}
    else{error.textContent='PIN 码错误';inputs.forEach(x=>{x.value='';x.classList.add('shake');});
      inputs[0].focus();setTimeout(()=>inputs.forEach(x=>x.classList.remove('shake')),400);}
  }catch{error.textContent='验证失败';}
}
</script>
</body>
</html>`;

app.use((req, res, next) => {
  // Always allow: docs, short links, PIN endpoint, favicon
  if (req.path.startsWith('/docs') || req.path.startsWith('/d/') ||
      req.path.startsWith('/api/docs') || req.path.startsWith('/usage') ||
      req.path.startsWith('/api/usage') || req.path === '/api/pin' ||
      req.path === '/favicon.ico') {
    return next();
  }

  // Local network bypasses PIN
  const remoteAddr = (req.socket.remoteAddress || '').replace('::ffff:', '');
  if (!req.headers['cf-connecting-ip'] &&
      (remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr.startsWith('192.168.'))) {
    return next();
  }

  // Check PIN cookie
  if (parseCookies(req).toolbox_pin === 'verified') return next();

  // Serve PIN gate for page requests, 401 for API
  if (req.method === 'GET' && (req.path === '/' || req.path === '/index.html')) {
    return res.send(PIN_GATE_HTML);
  }
  return res.status(401).json({ error: 'PIN required' });
});

app.use(express.static('public'));

// Detect if request comes from same network by comparing public IPs
let serverPublicIP = null;
async function fetchPublicIP() {
  try {
    const res = await fetch('https://api.ipify.org?format=json');
    const data = await res.json();
    serverPublicIP = data.ip;
    console.log(`Server public IP: ${serverPublicIP}`);
  } catch { console.log('Failed to fetch public IP'); }
}
fetchPublicIP();
setInterval(fetchPublicIP, 60 * 60 * 1000); // refresh hourly

function isLocalRequest(req) {
  const remoteAddr = (req.socket.remoteAddress || '').replace('::ffff:', '');
  // Direct local access (no tunnel)
  if (!req.headers['cf-connecting-ip'] && (remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr.startsWith('192.168.'))) {
    return true;
  }
  // Via Cloudflare tunnel: compare client public IP with server public IP
  const clientIP = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']?.split(',')[0]?.trim();
  return !!(serverPublicIP && clientIP && clientIP === serverPublicIP);
}

// Hidden tools persistence
const HIDDEN_FILE = path.join(__dirname, 'hidden-tools.json');
function loadHidden() {
  try { return JSON.parse(fs.readFileSync(HIDDEN_FILE, 'utf-8')); } catch { return []; }
}
function saveHidden(ids) {
  fs.writeFileSync(HIDDEN_FILE, JSON.stringify(ids));
}

// API: tool list (includes network detection)
app.get('/api/tools', (req, res) => {
  const internal = isLocalRequest(req);
  const hidden = loadHidden();
  res.json({ tools: TOOLS.filter(t => !hidden.includes(t.id)).map(t => {
    const pngPath = path.join(__dirname, 'public', 'icons', `${t.id}.png`);
    const iconUrl = fs.existsSync(pngPath) ? `/icons/${t.id}.png` : `/icons/${t.id}.svg`;
    return { ...t, iconUrl };
  }), internal });
});

// API: hide a tool (LAN only)
app.post('/api/tools/hide', (req, res) => {
  if (!isLocalRequest(req)) return res.status(403).json({ error: 'LAN only' });
  const { id } = req.body || {};
  if (!id) return res.status(400).json({ error: 'missing id' });
  const hidden = loadHidden();
  if (!hidden.includes(id)) { hidden.push(id); saveHidden(hidden); }
  res.json({ ok: true });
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

// API: list documents
app.get('/api/docs', requireDocsAuth, (req, res) => {
  const subdir = req.query.dir || '';
  const targetDir = path.resolve(DOCS_DIR, subdir);

  // Prevent directory traversal
  if (!targetDir.startsWith(path.resolve(DOCS_DIR))) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    if (!fs.existsSync(targetDir)) {
      return res.json({ items: [], dir: subdir });
    }
    const entries = fs.readdirSync(targetDir, { withFileTypes: true });
    const items = entries
      .filter(e => !e.name.startsWith('.'))
      .map(e => {
        const fullPath = path.join(targetDir, e.name);
        const stat = fs.statSync(fullPath);
        return {
          name: e.name,
          type: e.isDirectory() ? 'dir' : 'file',
          size: stat.size,
          modified: stat.mtime.toISOString(),
          path: subdir ? `${subdir}/${e.name}` : e.name,
        };
      });
    res.json({ items, dir: subdir });
  } catch {
    res.json({ items: [], dir: subdir });
  }
});

// API: recursive file tree
app.get('/api/docs/tree', requireDocsAuth, (req, res) => {
  function scanDir(dir, rel) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      return entries
        .filter(e => !e.name.startsWith('.'))
        .map(e => {
          const full = path.join(dir, e.name);
          const p = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) {
            return { name: e.name, type: 'dir', path: p, children: scanDir(full, p) };
          }
          const stat = fs.statSync(full);
          return { name: e.name, type: 'file', path: p, size: stat.size, modified: stat.mtime.toISOString() };
        })
        .sort((a, b) => {
          if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
          return a.name.localeCompare(b.name, 'zh-CN');
        });
    } catch { return []; }
  }
  res.json(scanDir(DOCS_DIR, ''));
});

// API: read document content
app.get('/api/docs/content', requireDocsAuth, (req, res) => {
  const file = req.query.file;
  if (!file) return res.status(400).json({ error: 'No file specified' });

  const fullPath = path.resolve(DOCS_DIR, file);

  // Prevent directory traversal
  if (!fullPath.startsWith(path.resolve(DOCS_DIR))) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const content = fs.readFileSync(fullPath, 'utf-8');
    const stat = fs.statSync(fullPath);
    res.json({
      content,
      name: path.basename(fullPath),
      size: stat.size,
      modified: stat.mtime.toISOString(),
    });
  } catch {
    res.status(404).json({ error: 'File not found' });
  }
});

// API: delete document
app.delete('/api/docs', requireDocsAuth, (req, res) => {
  const file = req.query.file;
  if (!file) return res.status(400).json({ error: 'No file specified' });

  const fullPath = path.resolve(DOCS_DIR, file);

  // Prevent directory traversal
  if (!fullPath.startsWith(path.resolve(DOCS_DIR))) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      fs.rmSync(fullPath, { recursive: true });
    } else {
      fs.unlinkSync(fullPath);
    }
    // Remove from short link map
    const id = fileToShortId(file);
    delete shortLinkMap[id];
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: 'File not found' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Toolbox running at http://0.0.0.0:${PORT}`);
});
