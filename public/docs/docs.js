// State
let treeData = [];
let currentFile = null;
let sortBy = 'date';
let expandedDirs = new Set(JSON.parse(localStorage.getItem('docs-expanded') || '[]'));

function saveExpandedDirs() {
  localStorage.setItem('docs-expanded', JSON.stringify([...expandedDirs]));
}

// DOM references
const sidebar = document.getElementById('sidebar');
const overlay = document.getElementById('sidebar-overlay');
const fileList = document.getElementById('file-list');
const searchInput = document.getElementById('search-input');
const fileCount = document.getElementById('file-count');
const renderedContent = document.getElementById('rendered-content');
const welcome = document.getElementById('welcome');
const breadcrumb = document.getElementById('breadcrumb');
const fileMeta = document.getElementById('file-meta');
const menuBtn = document.getElementById('menu-btn');
const sidebarClose = document.getElementById('sidebar-close');
const refreshBtn = document.getElementById('refresh-btn');
const shareBtn = document.getElementById('share-btn');
const deleteBtn = document.getElementById('delete-btn');

// Configure marked (if loaded)
if (typeof marked !== 'undefined') {
  marked.setOptions({ gfm: true, breaks: true });
}

// === File tree ===

async function loadTree() {
  try {
    const res = await fetch('/api/docs/tree');
    treeData = await res.json();
    renderTree();
  } catch (e) {
    fileList.innerHTML = '<div class="empty-state">加载失败</div>';
  }
}

function countItems(nodes) {
  let files = 0, dirs = 0;
  for (const n of nodes) {
    if (n.type === 'dir') { dirs++; const c = countItems(n.children || []); files += c.files; dirs += c.dirs; }
    else files++;
  }
  return { files, dirs };
}

function flattenFiles(nodes) {
  let result = [];
  for (const n of nodes) {
    if (n.type === 'file') result.push(n);
    else if (n.children) result = result.concat(flattenFiles(n.children));
  }
  return result;
}

function sortNodes(nodes) {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    if (sortBy === 'date' && a.type === 'file') return new Date(b.modified) - new Date(a.modified);
    return a.name.localeCompare(b.name, 'zh-CN');
  }).map(n => n.type === 'dir' ? { ...n, children: sortNodes(n.children || []) } : n);
}

function renderTree(filter = '') {
  fileList.innerHTML = '';

  let data = treeData;
  if (filter) {
    // Flatten and filter
    const all = flattenFiles(data);
    const filtered = all.filter(f => f.name.toLowerCase().includes(filter.toLowerCase()));
    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'date') return new Date(b.modified) - new Date(a.modified);
      return a.name.localeCompare(b.name, 'zh-CN');
    });
    fileCount.textContent = `${sorted.length} 个匹配`;
    sorted.forEach(f => fileList.appendChild(createFileNode(f, 0)));
    if (sorted.length === 0) fileList.innerHTML = '<div class="empty-state">无匹配文件</div>';
    return;
  }

  const sorted = sortNodes(data);
  const { files, dirs } = countItems(sorted);
  fileCount.textContent = `${files} 个文件` + (dirs ? ` · ${dirs} 个目录` : '');

  renderNodes(sorted, 0);

  if (sorted.length === 0) fileList.innerHTML = '<div class="empty-state">暂无文件</div>';
}

function renderNodes(nodes, depth, container) {
  const target = container || fileList;
  nodes.forEach(node => {
    if (node.type === 'dir') {
      target.appendChild(createDirNode(node, depth));
      if (expandedDirs.has(node.path)) {
        const childWrap = document.createElement('div');
        childWrap.className = 'tree-children';
        renderNodes(node.children || [], depth + 1, childWrap);
        target.appendChild(childWrap);
      }
    } else {
      target.appendChild(createFileNode(node, depth));
    }
  });
}

function createDirNode(node, depth) {
  const div = document.createElement('div');
  div.className = 'file-item dir-item';
  const expanded = expandedDirs.has(node.path);
  const fileCountInDir = (node.children || []).filter(c => c.type === 'file').length;
  const subDirCount = (node.children || []).filter(c => c.type === 'dir').length;
  let meta = '';
  if (fileCountInDir > 0) meta += `${fileCountInDir} 文件`;
  if (subDirCount > 0) meta += `${meta ? ' · ' : ''}${subDirCount} 目录`;

  const folderSvg = expanded
    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v1"/><path d="M20 13H8.5A2.5 2.5 0 0 0 6 15.5V19h12.5a1.5 1.5 0 0 0 1.5-1.5V13z"/></svg>'
    : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';

  div.style.paddingLeft = `${12 + depth * 16}px`;
  div.innerHTML = `
    <span class="tree-chevron ${expanded ? 'expanded' : ''}">›</span>
    <span class="file-item-icon" style="line-height:0;color:var(--link)">${folderSvg}</span>
    <div class="file-item-info">
      <div class="file-item-name">${escapeHtml(node.name)}</div>
      ${meta ? `<div class="file-item-meta">${meta}</div>` : ''}
    </div>`;

  div.addEventListener('click', () => {
    const wasExpanded = expandedDirs.has(node.path);
    if (wasExpanded) {
      // Collapse animation
      const childWrap = div.nextElementSibling;
      if (childWrap && childWrap.classList.contains('tree-children')) {
        childWrap.style.maxHeight = childWrap.scrollHeight + 'px';
        requestAnimationFrame(() => {
          childWrap.classList.add('collapsing');
          childWrap.style.maxHeight = '0px';
        });
        setTimeout(() => {
          expandedDirs.delete(node.path);
          saveExpandedDirs();
          renderTree(searchInput.value);
        }, 300);
      } else {
        expandedDirs.delete(node.path);
        saveExpandedDirs();
        renderTree(searchInput.value);
      }
    } else {
      expandedDirs.add(node.path);
      saveExpandedDirs();
      renderTree(searchInput.value);
      // Expand animation - find the newly rendered childWrap after render
      requestAnimationFrame(() => {
        // Re-query the dir node by path after re-render
        const allDirItems = fileList.querySelectorAll('.dir-item');
        let targetDir = null;
        allDirItems.forEach(el => {
          if (el.querySelector('.file-item-name')?.textContent === node.name) {
            targetDir = el;
          }
        });
        const childWrap = targetDir?.nextElementSibling;
        if (childWrap && childWrap.classList.contains('tree-children')) {
          childWrap.style.overflow = 'hidden';
          childWrap.style.maxHeight = '0px';
          childWrap.style.opacity = '0';
          requestAnimationFrame(() => {
            const h = childWrap.scrollHeight;
            childWrap.style.transition = 'max-height 0.3s ease, opacity 0.25s ease';
            childWrap.style.maxHeight = h + 'px';
            childWrap.style.opacity = '1';
            setTimeout(() => {
              childWrap.style.maxHeight = 'none';
              childWrap.style.overflow = '';
              childWrap.style.transition = '';
            }, 350);
          });
        }
      });
    }
  });
  return div;
}

function createFileNode(node, depth) {
  const div = document.createElement('div');
  div.className = 'file-item';
  if (currentFile === node.path) div.classList.add('active');
  const icon = getFileIcon(node.name);
  const meta = `${formatSize(node.size)} · ${formatDate(node.modified)}`;
  div.style.paddingLeft = `${12 + depth * 16}px`;
  div.innerHTML = `
    <span class="file-item-icon">${icon}</span>
    <div class="file-item-info">
      <div class="file-item-name">${escapeHtml(node.name)}</div>
      <div class="file-item-meta">${meta}</div>
    </div>`;
  div.addEventListener('click', () => openFile(node.path));
  return div;
}

// === Open file ===

async function openFile(filePath) {
  try {
    const res = await fetch(`/api/docs/content?file=${encodeURIComponent(filePath)}`);
    if (!res.ok) throw new Error('Not found');
    const data = await res.json();

    currentFile = filePath;

    // Auto-expand parent dirs
    const parts = filePath.split('/');
    for (let i = 1; i < parts.length; i++) {
      expandedDirs.add(parts.slice(0, i).join('/'));
    }

    // Update URL without reload
    const url = new URL(window.location);
    url.searchParams.set('file', filePath);
    history.pushState({}, '', url);

    // Update document title
    document.title = `${data.name} - 文档阅读器`;

    // Breadcrumb
    let crumbs = '';
    parts.forEach((p, i) => {
      if (i < parts.length - 1) {
        const dir = parts.slice(0, i + 1).join('/');
        crumbs += `<a href="#" data-dir="${escapeHtml(dir)}">${escapeHtml(p)}</a><span class="sep">/</span>`;
      } else {
        crumbs += `<span>${escapeHtml(p)}</span>`;
      }
    });
    breadcrumb.innerHTML = crumbs;
    breadcrumb.querySelectorAll('a[data-dir]').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        expandedDirs.add(a.dataset.dir);
        renderTree(searchInput.value);
      });
    });

    // File meta
    const readMin = estimateReadingTime(data.content);
    fileMeta.innerHTML = `
      <span>${formatSize(data.size)}</span>
      <span>${formatDate(data.modified)}</span>
      <span>~${readMin} min</span>`;

    // Render content
    welcome.style.display = 'none';
    renderedContent.style.display = 'block';

    const ext = filePath.split('.').pop().toLowerCase();

    if (['md', 'markdown'].includes(ext) && typeof marked !== 'undefined') {
      renderedContent.className = '';
      renderedContent.innerHTML = marked.parse(data.content);
      if (typeof hljs !== 'undefined') {
        renderedContent.querySelectorAll('pre code').forEach(block => {
          hljs.highlightElement(block);
        });
      }
      renderedContent.querySelectorAll('a').forEach(a => {
        if (a.hostname && a.hostname !== location.hostname) {
          a.target = '_blank';
          a.rel = 'noopener';
        }
      });
      postProcessToc(renderedContent);
      buildTocNav(renderedContent);
    } else {
      clearTocNav();
      renderedContent.className = 'plain-text';
      renderedContent.textContent = data.content;
    }

    // Show share button
    shareBtn.style.display = '';
    shareBtn.onclick = async () => {
      try {
        const res = await fetch(`/api/docs/shortlink?file=${encodeURIComponent(filePath)}`);
        const data = await res.json();
        const shortUrl = `${location.origin}${data.path}`;
        await navigator.clipboard.writeText(shortUrl);
        shareBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
        setTimeout(() => {
          shareBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
        }, 2000);
      } catch {
        alert('复制失败');
      }
    };

    // Show delete button
    deleteBtn.style.display = '';
    deleteBtn.onclick = async () => {
      if (!confirm(`确定删除「${data.name}」？`)) return;
      try {
        const res = await fetch(`/api/docs?file=${encodeURIComponent(filePath)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
        currentFile = null;
        welcome.style.display = '';
        renderedContent.style.display = 'none';
        shareBtn.style.display = 'none';
        deleteBtn.style.display = 'none';
        breadcrumb.innerHTML = '';
        fileMeta.innerHTML = '';
        document.title = '文档阅读器';
        history.pushState({}, '', '/docs/');
        loadTree();
      } catch {
        alert('删除失败');
      }
    };

    // Update active state in file list
    renderTree(searchInput.value);

    // Close sidebar on mobile
    closeSidebar();

    // Scroll to top
    document.getElementById('reader').scrollTop = 0;

  } catch (e) {
    welcome.style.display = 'none';
    renderedContent.style.display = 'block';
    renderedContent.className = '';
    renderedContent.innerHTML = `<div class="empty-state" style="padding-top:80px;">无法打开文件: ${escapeHtml(filePath)}</div>`;
  }
}

// === Helpers ===

function getFileIcon(name) {
  const ext = name.split('.').pop().toLowerCase();
  const map = {
    md: '📝', markdown: '📝',
    txt: '📄', text: '📄',
    json: '📋', yaml: '📋', yml: '📋', toml: '📋',
    js: '📜', ts: '📜', py: '📜', go: '📜', rs: '📜', java: '📜',
    html: '🌐', htm: '🌐', xml: '🌐', svg: '🌐',
    css: '🎨', scss: '🎨', less: '🎨',
    sh: '⚙️', bash: '⚙️', zsh: '⚙️',
    csv: '📊', log: '📃', conf: '⚙️', ini: '⚙️', env: '⚙️',
  };
  return map[ext] || '📄';
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now - d;

  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`;

  const pad = n => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function estimateReadingTime(text) {
  const cjk = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const words = (text.match(/[a-zA-Z]+/g) || []).length;
  return Math.max(1, Math.ceil(cjk / 350 + words / 220));
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Auto-link TOC items to matching section anchors in rendered content
function postProcessToc(container) {
  const slugify = text => text.trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\u4e00-\u9fff\u3400-\u4dbf-]/g, '')
    .substring(0, 80);

  const sectionRe = /(第[一二三四五六七八九十百\d]+[章部分节篇回]|序[言章]|前言|结[尾语篇章]|附录|引[言子]|后记|尾声)/;

  container.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => {
    if (!h.id) h.id = slugify(h.textContent);
  });

  const firstHr = container.querySelector('hr');
  const isAfterBoundary = el =>
    !firstHr || !!(firstHr.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);

  container.querySelectorAll('p').forEach(p => {
    if (!isAfterBoundary(p)) return;
    const text = p.textContent.trim();
    if (sectionRe.test(text) || /^\[.{1,6}\]/.test(text)) {
      if (!p.id) p.id = slugify(text);
    }
  });

  const keyToId = new Map();
  container.querySelectorAll('[id]').forEach(el => {
    if (!isAfterBoundary(el) && !/^H[1-6]$/.test(el.tagName)) return;
    const text = el.textContent;
    const match = text.match(sectionRe);
    if (match && !keyToId.has(match[1])) keyToId.set(match[1], el.id);
    const bm = text.match(/\[(.{1,6})\]/);
    if (bm && !keyToId.has(bm[1])) {
      if (sectionRe.test(bm[1]) || /序|结|前言|附/.test(bm[1])) {
        keyToId.set(bm[1], el.id);
      }
    }
  });

  if (keyToId.size === 0) return;

  const linkTo = (el, targetId) => {
    if (el.querySelector('a')) return;
    const a = document.createElement('a');
    a.href = `#${targetId}`;
    a.innerHTML = el.innerHTML;
    el.innerHTML = '';
    el.appendChild(a);
  };

  container.querySelectorAll('li').forEach(li => {
    const match = li.textContent.match(sectionRe);
    if (!match) return;
    const targetId = keyToId.get(match[1]);
    if (targetId) linkTo(li, targetId);
  });

  if (firstHr) {
    container.querySelectorAll('p').forEach(p => {
      if (isAfterBoundary(p)) return;
      const strong = p.querySelector('strong');
      if (!strong || strong.textContent.trim() !== p.textContent.trim()) return;
      const match = p.textContent.match(sectionRe);
      if (!match) return;
      const targetId = keyToId.get(match[1]);
      if (targetId) linkTo(p, targetId);
    });
  }

  container.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const id = decodeURIComponent(link.getAttribute('href').slice(1));
    const target = document.getElementById(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}

// === Sidebar mobile ===

function openSidebar() {
  sidebar.classList.add('open');
  overlay.classList.add('active');
}

function closeSidebar() {
  sidebar.classList.remove('open');
  overlay.classList.remove('active');
}

menuBtn.addEventListener('click', openSidebar);
sidebarClose.addEventListener('click', closeSidebar);
overlay.addEventListener('click', closeSidebar);

// === Sort ===

document.querySelectorAll('.sort-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    sortBy = btn.dataset.sort;
    document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderTree(searchInput.value);
  });
});

// === Search ===

searchInput.addEventListener('input', () => {
  renderTree(searchInput.value);
});

// === Refresh ===

refreshBtn.addEventListener('click', () => {
  refreshBtn.classList.add('spinning');
  loadTree().then(() => {
    setTimeout(() => refreshBtn.classList.remove('spinning'), 600);
  });
});

// === Keyboard shortcuts ===

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    searchInput.focus();
  }
  if (e.key === 'Escape') {
    if (document.activeElement === searchInput) {
      searchInput.value = '';
      searchInput.blur();
      renderTree();
    } else {
      closeSidebar();
    }
  }
});

// === URL handling & init ===

window.addEventListener('popstate', () => {
  const params = new URLSearchParams(window.location.search);
  const file = params.get('file');
  if (file) openFile(file);
});

// === Auth ===

const loginOverlay = document.getElementById('login-overlay');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');

async function checkAuth() {
  try {
    const res = await fetch('/api/docs/auth');
    const data = await res.json();
    return data.ok || data.local;
  } catch { return false; }
}

// === TOC Navigation ===
function buildTocNav(container) {
  clearTocNav();
  const headings = container.querySelectorAll('h1, h2, h3');
  if (headings.length < 3) return; // Not worth showing for short docs

  const tocEl = document.createElement('div');
  tocEl.id = 'toc-nav';
  tocEl.className = 'toc-nav';
  const title = document.createElement('div');
  title.className = 'toc-title';
  title.textContent = '目录';
  tocEl.appendChild(title);

  headings.forEach(h => {
    if (!h.id) h.id = h.textContent.trim().replace(/\s+/g, '-').replace(/[^\w\u4e00-\u9fff-]/g, '').substring(0, 60);
    const item = document.createElement('a');
    item.className = 'toc-item toc-' + h.tagName.toLowerCase();
    item.textContent = h.textContent.trim();
    item.href = '#' + h.id;
    item.addEventListener('click', (e) => {
      e.preventDefault();
      h.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    tocEl.appendChild(item);
  });

  document.getElementById('content').appendChild(tocEl);
}

function clearTocNav() {
  const existing = document.getElementById('toc-nav');
  if (existing) existing.remove();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';
  const username = document.getElementById('login-user').value;
  const password = document.getElementById('login-pass').value;
  try {
    const res = await fetch('/api/docs/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (data.ok) {
      loginOverlay.classList.add('hidden');
      initApp();
    } else {
      loginError.textContent = '用户名或密码错误';
    }
  } catch {
    loginError.textContent = '登录失败，请重试';
  }
});

function initApp() {
  const params = new URLSearchParams(window.location.search);
  const initFile = params.get('file') || (window.__SSR_FILE__ || null);
  loadTree().then(() => {
    if (initFile) openFile(initFile);
  });
}


// Copy protection: block on WAN, allow on LAN
fetch('/api/tools').then(r => r.json()).then(d => {
  if (!d.internal) {
    renderedContent.style.userSelect = 'none';
    renderedContent.style.webkitUserSelect = 'none';
    renderedContent.addEventListener('copy', e => e.preventDefault());
    renderedContent.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'a' || e.key === 'u')) {
        if (renderedContent.style.display !== 'none') e.preventDefault();
      }
    });
  }
}).catch(() => {});

// Init: no auth required, start directly
loginOverlay.classList.add('hidden');
initApp();
