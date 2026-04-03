const $ = id => document.getElementById(id);
const CIRCUMFERENCE = 2 * Math.PI * 52; // 326.73

let currentDays = 1;

// ===== Gauge =====
function setGauge(id, pct) {
  const fill = $(`fill-${id}`);
  const text = $(`pct-${id}`);
  const offset = CIRCUMFERENCE * (1 - pct / 100);
  fill.style.strokeDashoffset = offset;

  // Color: green < 50, orange 50-80, red > 80
  if (pct < 50) fill.style.stroke = 'var(--cyan)';
  else if (pct < 80) fill.style.stroke = 'var(--orange)';
  else fill.style.stroke = 'var(--red)';

  text.textContent = `${Math.round(pct)}%`;
}

function formatCountdown(isoStr) {
  if (!isoStr) return '--';
  const diff = new Date(isoStr).getTime() - Date.now();
  if (diff <= 0) return '即将重置';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d}天${h % 24}时后`;
  }
  return `${h}时${m}分后`;
}

// ===== Chart Drawing =====
function drawChart(canvasId, data, key, color) {
  const canvas = $(canvasId);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;

  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  ctx.scale(dpr, dpr);

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const pad = { top: 10, right: 10, bottom: 28, left: 36 };
  const cw = w - pad.left - pad.right;
  const ch = h - pad.top - pad.bottom;

  ctx.clearRect(0, 0, w, h);

  if (data.length < 2) {
    ctx.fillStyle = '#6c6c8a';
    ctx.font = '13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('数据采集中...', w / 2, h / 2);
    return;
  }

  const values = data.map(d => d[key]);
  const times = data.map(d => d.ts);
  const maxVal = Math.max(100, ...values);
  const minTime = times[0];
  const maxTime = times[times.length - 1];
  const timeRange = maxTime - minTime || 1;

  const toX = t => pad.left + ((t - minTime) / timeRange) * cw;
  const toY = v => pad.top + ch - (v / maxVal) * ch;

  // Grid lines
  ctx.strokeStyle = '#1e1e30';
  ctx.lineWidth = 1;
  for (let v = 0; v <= 100; v += 25) {
    const y = toY(v);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + cw, y);
    ctx.stroke();

    ctx.fillStyle = '#6c6c8a';
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${v}%`, pad.left - 6, y + 3);
  }

  // Time labels
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6c6c8a';
  ctx.font = '10px Inter, sans-serif';
  const labelCount = Math.min(6, data.length);
  for (let i = 0; i < labelCount; i++) {
    const idx = Math.floor(i * (data.length - 1) / (labelCount - 1));
    const d = new Date(data[idx].ts);
    let label;
    if (currentDays <= 1) {
      label = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    } else if (currentDays <= 7) {
      const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
      label = `周${weekdays[d.getDay()]} ${d.getHours()}时`;
    } else {
      label = `${d.getMonth() + 1}/${d.getDate()}`;
    }
    ctx.fillText(label, toX(data[idx].ts), h - 6);
  }

  // Area fill
  ctx.beginPath();
  ctx.moveTo(toX(times[0]), toY(0));
  data.forEach(d => ctx.lineTo(toX(d.ts), toY(d[key])));
  ctx.lineTo(toX(times[times.length - 1]), toY(0));
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ch);
  grad.addColorStop(0, color + '30');
  grad.addColorStop(1, color + '05');
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  data.forEach((d, i) => {
    const x = toX(d.ts), y = toY(d[key]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Latest point
  const last = data[data.length - 1];
  ctx.beginPath();
  ctx.arc(toX(last.ts), toY(last[key]), 4, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#161b22';
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ===== Data Loading =====
async function loadCurrent() {
  try {
    const r = await fetch('/api/usage/current');
    const d = await r.json();
    if (!d.authed || !d.usage) return;

    const h5 = d.usage.five_hour?.utilization || 0;
    const d7 = d.usage.seven_day?.utilization || 0;
    const sonnet = d.usage.seven_day_sonnet?.utilization || 0;

    setGauge('5h', h5);
    setGauge('7d', d7);
    setGauge('sonnet', sonnet);

    $('reset-5h').textContent = `重置: ${formatCountdown(d.usage.five_hour?.resets_at)}`;
    $('reset-7d').textContent = `重置: ${formatCountdown(d.usage.seven_day?.resets_at)}`;
    $('reset-sonnet').textContent = `重置: ${formatCountdown(d.usage.seven_day_sonnet?.resets_at)}`;

    $('update-time').textContent = `更新于 ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`;
  } catch {}
}

async function loadHistory(days) {
  try {
    const r = await fetch(`/api/usage/history?days=${days}`);
    const data = await r.json();
    drawChart('chart-5h', data, 'h5', '#22d3ee');
    drawChart('chart-7d', data, 'd7', '#4ade80');
    drawChart('chart-sonnet', data, 'sonnet', '#a78bfa');
  } catch {}
}

// ===== Range Buttons =====
document.querySelectorAll('.range-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.range-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentDays = parseInt(btn.dataset.days);
    loadHistory(currentDays);
  });
});

// ===== Init & Auto Refresh =====
loadCurrent();
loadHistory(currentDays);

setInterval(loadCurrent, 60000); // refresh gauges every 1 min
setInterval(() => loadHistory(currentDays), 5 * 60000); // refresh charts every 5 min

// Redraw charts on resize
window.addEventListener('resize', () => loadHistory(currentDays));
