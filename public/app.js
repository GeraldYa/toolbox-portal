// DOM elements
const appGrid = document.getElementById('app-grid');
const modal = document.getElementById('password-modal');
const passwordInput = document.getElementById('password-input');
const passwordError = document.getElementById('password-error');
const modalCancel = document.getElementById('modal-cancel');
const modalConfirm = document.getElementById('modal-confirm');
const langBtn = document.getElementById('lang-btn');

// i18n
const I18N = {
  zh: {
    modalTitle: '🔒 需要密码',
    modalPlaceholder: '输入访问密码',
    cancel: '取消',
    confirm: '确认',
    wrongPassword: '密码错误',
    verifyFailed: '验证失败',
    loading: '加载中',
    editTitle: '编辑布局',
    cat_services: '服务',
    cat_media: '媒体',
    cat_ai: 'AI',
    cat_external: '外部链接',
  },
  en: {
    modalTitle: '🔒 Password Required',
    modalPlaceholder: 'Enter access password',
    cancel: 'Cancel',
    confirm: 'Confirm',
    wrongPassword: 'Wrong password',
    verifyFailed: 'Verification failed',
    loading: 'Loading',
    editTitle: 'Edit layout',
    cat_services: 'Services',
    cat_media: 'Media',
    cat_ai: 'AI',
    cat_external: 'External',
  },
};

const CATEGORY_ORDER = ['services', 'media', 'ai', 'external'];

let lang = localStorage.getItem('toolbox-lang') || 'zh';

function t(key) {
  return I18N[lang][key] || key;
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  langBtn.textContent = lang === 'zh' ? 'EN' : '中';
  langBtn.title = lang === 'zh' ? 'Switch to English' : '切换为中文';
  editBtn.title = t('editTitle');
}

// State
let allTools = [];
let editMode = false;
let draggedCard = null;
let pendingTool = null;
let isInternalNetwork = false;
let autoDetectedNetwork = false;
const editBtn = document.getElementById('edit-mode-btn');
const netBtn = document.getElementById('net-mode-btn');
const toast = document.getElementById('toast');

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2000);
}

const iconWan = document.getElementById('icon-wan');
const iconLan = document.getElementById('icon-lan');

function updateNetBtn() {
  iconWan.style.display = isInternalNetwork ? 'none' : '';
  iconLan.style.display = isInternalNetwork ? '' : 'none';
  netBtn.title = isInternalNetwork
    ? (lang === 'zh' ? '当前: 内网 (点击切换外网)' : 'Current: LAN (click for WAN)')
    : (lang === 'zh' ? '当前: 外网 (点击切换内网)' : 'Current: WAN (click for LAN)');
}

netBtn.addEventListener('click', () => {
  isInternalNetwork = !isInternalNetwork;
  localStorage.setItem('toolbox-net-mode', isInternalNetwork ? 'lan' : 'wan');
  updateNetBtn();
  const msg = isInternalNetwork
    ? (lang === 'zh' ? '已切换到内网模式 🏠' : 'Switched to LAN mode 🏠')
    : (lang === 'zh' ? '已切换到外网模式 🌐' : 'Switched to WAN mode 🌐');
  showToast(msg);
});

function getSavedOrder() {
  try { return JSON.parse(localStorage.getItem('toolbox-order')); } catch { return null; }
}

function saveOrder() {
  localStorage.setItem('toolbox-order', JSON.stringify(allTools.map(t => t.id)));
}

function isUnlocked() {
  const ts = sessionStorage.getItem('toolbox-unlocked');
  return ts && Date.now() - parseInt(ts) < 30 * 60 * 1000;
}

function clearDropIndicators() {
  document.querySelectorAll('.app-card.drop-before, .app-card.drop-after').forEach(c => {
    c.classList.remove('drop-before', 'drop-after');
  });
}

function openTool(tool) {
  if (tool.protected && !isUnlocked()) {
    pendingTool = tool;
    passwordInput.value = '';
    passwordError.textContent = '';
    modal.classList.add('active');
    passwordInput.focus();
    return;
  }
  const url = (isInternalNetwork && tool.internal) ? tool.internal : tool.external;
  window.open(url, '_blank');
}

function createCard(tool, globalIdx) {
  const card = document.createElement('div');
  card.className = 'app-card';
  if (tool.protected) card.classList.add('protected');
  card.dataset.idx = globalIdx;
  card.draggable = editMode;
  const name = tool.name[lang] || tool.name;
  const desc = tool.description[lang] || tool.description;
  card.innerHTML = tool.iconUrl
    ? `<img class="app-icon-img" src="${tool.iconUrl}" alt="${name}">
       <div class="app-name">${name}</div>
       <div class="app-desc">${desc}</div>`
    : `<span class="app-icon">${tool.icon || '🔗'}</span>
       <div class="app-name">${name}</div>
       <div class="app-desc">${desc}</div>`;

  card.addEventListener('click', () => {
    if (editMode) return;
    openTool(tool);
  });

  card.addEventListener('contextmenu', (e) => {
    if (!isInternalNetwork) return;
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, tool);
  });

  card.addEventListener('dragstart', (e) => {
    if (!editMode) return e.preventDefault();
    draggedCard = card;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  card.addEventListener('dragend', () => {
    card.classList.remove('dragging');
    draggedCard = null;
    clearDropIndicators();
  });
  card.addEventListener('dragover', (e) => {
    if (!editMode || !draggedCard || draggedCard === card) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearDropIndicators();
    const rect = card.getBoundingClientRect();
    const midX = rect.left + rect.width / 2;
    card.classList.add(e.clientX < midX ? 'drop-before' : 'drop-after');
  });
  card.addEventListener('dragleave', () => {
    card.classList.remove('drop-before', 'drop-after');
  });
  card.addEventListener('drop', (e) => {
    e.preventDefault();
    const insertBefore = card.classList.contains('drop-before');
    clearDropIndicators();
    if (!draggedCard || draggedCard === card) return;
    const fromIdx = parseInt(draggedCard.dataset.idx);
    let toIdx = parseInt(card.dataset.idx);
    const [moved] = allTools.splice(fromIdx, 1);
    if (fromIdx < toIdx) toIdx--;
    if (!insertBefore) toIdx++;
    allTools.splice(toIdx, 0, moved);
    saveOrder();
    renderGrid();
  });

  return card;
}

function renderGrid() {
  appGrid.innerHTML = '';

  // Group tools by category preserving allTools order
  const grouped = {};
  CATEGORY_ORDER.forEach(c => { grouped[c] = []; });
  allTools.forEach((tool, idx) => {
    const cat = tool.category || 'external';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push({ tool, idx });
  });

  CATEGORY_ORDER.forEach(cat => {
    const items = grouped[cat];
    if (!items || items.length === 0) return;

    const section = document.createElement('div');
    section.className = 'category-section';

    const label = document.createElement('div');
    label.className = 'category-label';
    label.textContent = t(`cat_${cat}`);
    section.appendChild(label);

    const grid = document.createElement('div');
    grid.className = 'category-grid';

    items.forEach(({ tool, idx }) => {
      grid.appendChild(createCard(tool, idx));
    });

    section.appendChild(grid);
    appGrid.appendChild(section);
  });
}

// === Password modal ===
async function verifyPassword() {
  const pw = passwordInput.value;
  if (!pw) return;
  try {
    const res = await fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    });
    const data = await res.json();
    if (data.ok) {
      sessionStorage.setItem('toolbox-unlocked', String(Date.now()));
      modal.classList.remove('active');
      if (pendingTool) {
        const url = (isInternalNetwork && pendingTool.internal) ? pendingTool.internal : pendingTool.external;
        window.open(url, '_blank');
      }
      pendingTool = null;
    } else {
      passwordError.textContent = t('wrongPassword');
      passwordInput.select();
    }
  } catch {
    passwordError.textContent = t('verifyFailed');
  }
}

modalConfirm.addEventListener('click', verifyPassword);
modalCancel.addEventListener('click', () => {
  modal.classList.remove('active');
  pendingTool = null;
});
passwordInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') verifyPassword();
  if (e.key === 'Escape') { modal.classList.remove('active'); pendingTool = null; }
});
modal.addEventListener('click', (e) => {
  if (e.target === modal) { modal.classList.remove('active'); pendingTool = null; }
});

// Toggle edit mode
editBtn.addEventListener('click', () => {
  editMode = !editMode;
  editBtn.classList.toggle('active', editMode);
  appGrid.classList.toggle('editing', editMode);
  renderGrid();
});

// Toggle language
langBtn.addEventListener('click', () => {
  lang = lang === 'zh' ? 'en' : 'zh';
  localStorage.setItem('toolbox-lang', lang);
  applyI18n();
  renderGrid();
  loadWeather();
});

// Load tools and render grid
fetch('/api/tools')
  .then(r => r.json())
  .then(data => {
    autoDetectedNetwork = data.internal;
    const saved = localStorage.getItem('toolbox-net-mode');
    isInternalNetwork = saved ? saved === 'lan' : autoDetectedNetwork;
    updateNetBtn();
    const tools = data.tools;
    const savedOrder = getSavedOrder();
    if (savedOrder) {
      const toolMap = new Map(tools.map(t => [t.id, t]));
      allTools = savedOrder.filter(id => toolMap.has(id)).map(id => toolMap.get(id));
      tools.forEach(t => { if (!savedOrder.includes(t.id)) allTools.push(t); });
    } else {
      allTools = tools;
    }
    renderGrid();
  });

// === Clock ===
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('hero-time').textContent = `${h}:${m}`;

  if (lang === 'en') {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    document.getElementById('hero-date').textContent =
      `${weekdays[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
  } else {
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    document.getElementById('hero-date').textContent =
      `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 星期${weekdays[now.getDay()]}`;
  }
}
updateClock();
setInterval(updateClock, 1000);

// === Weather ===
const WEATHER_ZH = {
  'Clear sky': '晴', 'Mainly clear': '大部晴朗', 'Partly cloudy': '多云', 'Overcast': '阴天',
  'Fog': '雾', 'Rime fog': '雾凇', 'Light drizzle': '小毛雨', 'Drizzle': '毛毛雨',
  'Dense drizzle': '密毛雨', 'Freezing drizzle': '冻毛雨', 'Dense freezing drizzle': '密冻毛雨',
  'Light rain': '小雨', 'Rain': '中雨', 'Heavy rain': '大雨',
  'Freezing rain': '冻雨', 'Heavy freezing rain': '大冻雨',
  'Light snow': '小雪', 'Snow': '中雪', 'Heavy snow': '大雪', 'Snow grains': '雪粒',
  'Light showers': '小阵雨', 'Showers': '阵雨', 'Violent showers': '暴雨',
  'Light snow showers': '小阵雪', 'Heavy snow showers': '大阵雪',
  'Thunderstorm': '雷暴', 'Thunderstorm + hail': '雷暴+冰雹', 'Thunderstorm + heavy hail': '雷暴+大冰雹',
};

function loadWeather() {
  fetch('/api/weather')
    .then(r => r.json())
    .then(w => {
      document.getElementById('weather-icon').textContent = w.icon || '🌡️';
      document.getElementById('weather-temp').textContent = `${w.temp}°C`;
      const desc = lang === 'zh' ? (WEATHER_ZH[w.desc] || w.desc) : w.desc;
      document.getElementById('weather-desc').textContent = desc || 'N/A';
    })
    .catch(() => {});
}
loadWeather();
setInterval(loadWeather, 30 * 60 * 1000);

// === Background rotation ===
let bgPhotos = [];
let bgIndex = 0;
const layerA = document.getElementById('bg-layer-a');
const layerB = document.getElementById('bg-layer-b');
let activeLayer = layerA;

function preloadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(url);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function setBackground() {
  if (bgPhotos.length === 0) return;
  const url = bgPhotos[bgIndex];
  const loaded = await preloadImage(url);
  if (!loaded) { bgIndex = (bgIndex + 1) % bgPhotos.length; return; }

  const nextLayer = activeLayer === layerA ? layerB : layerA;
  nextLayer.style.backgroundImage = `url(${url})`;

  activeLayer.classList.remove('active');
  nextLayer.classList.add('active');
  activeLayer = nextLayer;

  bgIndex = (bgIndex + 1) % bgPhotos.length;
}

fetch('/api/wallpapers')
  .then(r => r.json())
  .then(urls => {
    if (urls.length === 0) return;
    for (let i = urls.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [urls[i], urls[j]] = [urls[j], urls[i]];
    }
    bgPhotos = urls;
    setBackground();
    setInterval(setBackground, 45000);
  })
  .catch(() => {});

// === Context menu (LAN only) ===
let ctxMenu = null;

function showContextMenu(x, y, tool) {
  removeContextMenu();
  ctxMenu = document.createElement('div');
  ctxMenu.className = 'ctx-menu';
  const name = tool.name[lang] || tool.name;
  const delLabel = lang === 'zh' ? `删除「${name}」` : `Remove "${name}"`;
  ctxMenu.innerHTML = `<div class="ctx-item ctx-delete" data-id="${tool.id}">${delLabel}</div>`;
  ctxMenu.style.left = Math.min(x, window.innerWidth - 160) + 'px';
  ctxMenu.style.top = Math.min(y, window.innerHeight - 40) + 'px';
  document.body.appendChild(ctxMenu);

  ctxMenu.querySelector('.ctx-delete').addEventListener('click', async () => {
    removeContextMenu();
    const ok = confirm(lang === 'zh' ? `确定删除「${name}」？` : `Delete "${name}"?`);
    if (!ok) return;
    await fetch('/api/tools/hide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: tool.id }),
    });
    allTools = allTools.filter(t => t.id !== tool.id);
    renderGrid();
    showToast(lang === 'zh' ? `已删除「${name}」` : `Removed "${name}"`);
  });
}

function removeContextMenu() {
  if (ctxMenu) { ctxMenu.remove(); ctxMenu = null; }
}

document.addEventListener('click', removeContextMenu);
document.addEventListener('scroll', removeContextMenu);

// === Init i18n ===
applyI18n();
