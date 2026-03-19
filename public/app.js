// DOM elements
const appGrid = document.getElementById('app-grid');
const modal = document.getElementById('password-modal');
const passwordInput = document.getElementById('password-input');
const passwordError = document.getElementById('password-error');
const modalCancel = document.getElementById('modal-cancel');
const modalConfirm = document.getElementById('modal-confirm');

// State
let allTools = [];
let editMode = false;
let draggedCard = null;
let pendingTool = null;
const editBtn = document.getElementById('edit-mode-btn');

function getSavedOrder() {
  try { return JSON.parse(localStorage.getItem('toolbox-order')); } catch { return null; }
}

function saveOrder() {
  localStorage.setItem('toolbox-order', JSON.stringify(allTools.map(t => t.id)));
}

function isUnlocked() {
  const ts = sessionStorage.getItem('toolbox-unlocked');
  // Valid for 30 minutes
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
  window.open(tool.external, '_blank');
}

function renderGrid() {
  appGrid.innerHTML = '';
  allTools.forEach((tool, idx) => {
    const card = document.createElement('div');
    card.className = 'app-card';
    if (tool.protected) card.classList.add('protected');
    card.dataset.idx = idx;
    card.draggable = editMode;
    card.innerHTML = tool.iconUrl
      ? `<img class="app-icon-img" src="${tool.iconUrl}" alt="${tool.name}">
         <div class="app-name">${tool.name}</div>
         <div class="app-desc">${tool.description}</div>`
      : `<span class="app-icon">${tool.icon}</span>
         <div class="app-name">${tool.name}</div>
         <div class="app-desc">${tool.description}</div>`;

    card.addEventListener('click', () => {
      if (editMode) return;
      openTool(tool);
    });

    // Drag events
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
      if (e.clientX < midX) {
        card.classList.add('drop-before');
      } else {
        card.classList.add('drop-after');
      }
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

    appGrid.appendChild(card);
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
      if (pendingTool) window.open(pendingTool.external, '_blank');
      pendingTool = null;
    } else {
      passwordError.textContent = '密码错误';
      passwordInput.select();
    }
  } catch {
    passwordError.textContent = '验证失败';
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

// Load tools and render grid
fetch('/api/tools')
  .then(r => r.json())
  .then(tools => {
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

  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const dateStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 星期${weekdays[now.getDay()]}`;
  document.getElementById('hero-date').textContent = dateStr;
}
updateClock();
setInterval(updateClock, 10000);

// === Weather ===
function loadWeather() {
  fetch('/api/weather')
    .then(r => r.json())
    .then(w => {
      document.getElementById('weather-icon').textContent = w.icon || '🌡️';
      document.getElementById('weather-temp').textContent = `${w.temp}°C`;
      document.getElementById('weather-desc').textContent = w.desc || 'N/A';
    })
    .catch(() => {});
}
loadWeather();
setInterval(loadWeather, 30 * 60 * 1000);

// === Background rotation (wallhaven) ===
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
