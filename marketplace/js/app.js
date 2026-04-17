/**
 * js/app.js — Nexus Market v2
 * Full platform: Auth, Dashboard, Preview, Upload, Download, Admin, Payments
 * Uses ES6 modules + localStorage for persistence
 */

import { TEMPLATES, CATEGORIES, PLANS, fetchTemplates } from '../data/templates.js';

/* ══════════════════════════════════════════════════
   STATE
══════════════════════════════════════════════════ */
const State = {
  templates: [],
  filtered:  [],
  query:     '',
  category:  'All',
  sort:      'popular',
  view:      'grid',   // 'grid' | 'list'
  user:      null,     // current logged-in user object
  get users()      { return JSON.parse(localStorage.getItem('nx_users')     || '[]'); },
  get downloads()  { return JSON.parse(localStorage.getItem('nx_downloads') || '[]'); },
  get uploads()    { return JSON.parse(localStorage.getItem('nx_uploads')   || '[]'); },
};

/* ══════════════════════════════════════════════════
   STORAGE HELPERS
══════════════════════════════════════════════════ */
const DB = {
  saveUsers(u)     { localStorage.setItem('nx_users',     JSON.stringify(u)); },
  saveDownloads(d) { localStorage.setItem('nx_downloads', JSON.stringify(d)); },
  saveUploads(u)   { localStorage.setItem('nx_uploads',   JSON.stringify(u)); },
  saveSession(u)   { localStorage.setItem('nx_session',   JSON.stringify(u)); },
  clearSession()   { localStorage.removeItem('nx_session'); },
  getSession()     { return JSON.parse(localStorage.getItem('nx_session') || 'null'); },

  getUserDownloadCount(userId) {
    const now = new Date();
    return State.downloads.filter(d =>
      d.userId === userId &&
      new Date(d.date).getMonth() === now.getMonth() &&
      new Date(d.date).getFullYear() === now.getFullYear()
    ).length;
  },

  recordDownload(userId, templateId, templateTitle) {
    const dl = State.downloads;
    dl.push({ userId, templateId, templateTitle, date: new Date().toISOString(), id: Date.now() });
    DB.saveDownloads(dl);
  },

  getUserDownloads(userId) {
    return State.downloads.filter(d => d.userId === userId).reverse();
  },

  updateUser(updated) {
    const users = State.users;
    const idx = users.findIndex(u => u.id === updated.id);
    if (idx >= 0) { users[idx] = updated; DB.saveUsers(users); }
    if (State.user?.id === updated.id) {
      State.user = updated;
      DB.saveSession(updated);
    }
  },

  addUpload(item) {
    const ups = State.uploads;
    ups.push(item);
    DB.saveUploads(ups);
  },

  moderateUpload(id, status) {
    const ups = State.uploads;
    const idx = ups.findIndex(u => u.id === id);
    if (idx >= 0) { ups[idx].status = status; DB.saveUploads(ups); }
  },
};

/* ══════════════════════════════════════════════════
   TOAST
══════════════════════════════════════════════════ */
function toast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icon = type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ';
  t.innerHTML = `<span>${icon}</span> ${msg}`;
  container.appendChild(t);
  requestAnimationFrame(() => { requestAnimationFrame(() => t.classList.add('show')); });
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 350);
  }, 3500);
}

/* ══════════════════════════════════════════════════
   MODAL ENGINE
══════════════════════════════════════════════════ */
const Modals = {
  stack: [],

  open(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    this.stack.push(id);
    document.body.style.overflow = 'hidden';
  },

  close(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    this.stack = this.stack.filter(i => i !== id);
    if (!this.stack.length) document.body.style.overflow = '';
  },

  closeAll() {
    document.querySelectorAll('.modal-overlay.open').forEach(el => el.classList.remove('open'));
    this.stack = [];
    document.body.style.overflow = '';
  },
};

/* ══════════════════════════════════════════════════
   AUTH
══════════════════════════════════════════════════ */
const Auth = {
  init() {
    const session = DB.getSession();
    if (session) {
      // Re-validate against stored users
      const users = State.users;
      const found = users.find(u => u.id === session.id);
      State.user = found || null;
      if (!found) DB.clearSession();
    }
    this.renderNav();
  },

  register(name, email, password) {
    const users = State.users;
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
      return { ok: false, error: 'Email already registered.' };
    }
    const user = {
      id: 'u_' + Date.now(),
      name, email, password,
      plan: 'free',
      avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=3dba4e&color=fff&size=80`,
      bio: '',
      joined: new Date().toISOString(),
      isAdmin: email === 'admin@nexus.com',
    };
    users.push(user);
    DB.saveUsers(users);
    State.user = user;
    DB.saveSession(user);
    this.renderNav();
    return { ok: true };
  },

  login(email, password) {
    const users = State.users;
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
    if (!user) return { ok: false, error: 'Invalid email or password.' };
    State.user = user;
    DB.saveSession(user);
    this.renderNav();
    return { ok: true };
  },

  logout() {
    State.user = null;
    DB.clearSession();
    this.renderNav();
    // If on dashboard, go home
    if (window.location.hash === '#dashboard') {
      window.location.hash = '';
      window.location.reload();
    }
    toast('Logged out successfully.', 'info');
  },

  renderNav() {
    const actionsEl = document.getElementById('nav-user-area');
    if (!actionsEl) return;
    if (State.user) {
      actionsEl.innerHTML = `
        <button class="user-avatar-btn" id="user-menu-btn" title="${State.user.name}" aria-label="User menu">
          <img src="${State.user.avatar}" alt="${State.user.name}" />
        </button>`;
      document.getElementById('user-menu-btn')?.addEventListener('click', () => {
        UI.showUserMenu();
      });
    } else {
      actionsEl.innerHTML = `
        <button class="hdr-link" id="btn-signin" style="font-weight:600">Sign In</button>
        <a href="#" class="btn-nav-cta" id="btn-getunlimited">Get unlimited downloads</a>`;
      document.getElementById('btn-signin')?.addEventListener('click', () => Modals.open('modal-auth'));
      document.getElementById('btn-getunlimited')?.addEventListener('click', (e) => {
        e.preventDefault();
        Modals.open('modal-subscribe');
      });
    }
  },
};

/* ══════════════════════════════════════════════════
   USER MENU DROPDOWN
══════════════════════════════════════════════════ */
const UI = {
  menuEl: null,

  showUserMenu() {
    this.closeUserMenu();
    const btn = document.getElementById('user-menu-btn');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.id = 'user-menu';
    menu.style.cssText = `position:fixed;top:${rect.bottom+6}px;right:${window.innerWidth-rect.right}px;background:var(--bg-white);border:1px solid var(--border);border-radius:var(--r-lg);box-shadow:var(--sh-dd);min-width:200px;z-index:500;overflow:hidden;animation:cardIn .18s ease both`;
    const plan = State.user?.plan || 'free';
    menu.innerHTML = `
      <div style="padding:14px 16px;border-bottom:1px solid var(--border)">
        <div style="font-weight:600;font-size:14px;color:var(--txt)">${State.user?.name}</div>
        <div style="font-size:12px;color:var(--txt-m)">${State.user?.email}</div>
        <div style="margin-top:7px"><span class="plan-badge ${plan}">${plan === 'pro' ? '★ Pro' : 'Free'}</span></div>
      </div>
      <button class="menu-item" data-action="dashboard">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
        Dashboard
      </button>
      <button class="menu-item" data-action="profile">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        Profile
      </button>
      <button class="menu-item" data-action="downloads">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        My Downloads
      </button>
      ${State.user?.isAdmin ? `<button class="menu-item" data-action="admin"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M6.34 17.66l-1.41 1.41M4.93 4.93l1.41 1.41M17.66 6.34l1.41 1.41M2 12h2M20 12h2M12 2v2M12 20v2"/></svg>Admin Panel</button>` : ''}
      <div style="height:1px;background:var(--border);margin:4px 0"></div>
      <button class="menu-item text-danger" data-action="logout">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        Sign Out
      </button>`;
    menu.querySelectorAll('.menu-item').forEach(item => {
      item.style.cssText = 'display:flex;align-items:center;gap:10px;width:100%;padding:10px 16px;font-size:13px;font-weight:500;color:var(--txt-2);cursor:pointer;transition:var(--ease);background:none;border:none;font-family:inherit';
      item.addEventListener('mouseenter', () => item.style.background = 'var(--bg-hover)');
      item.addEventListener('mouseleave', () => item.style.background = '');
      item.addEventListener('click', () => {
        this.closeUserMenu();
        const action = item.dataset.action;
        if (action === 'logout') Auth.logout();
        else if (action === 'dashboard') Dashboard.open('overview');
        else if (action === 'profile') Dashboard.open('profile');
        else if (action === 'downloads') Dashboard.open('downloads');
        else if (action === 'admin') Dashboard.open('admin');
      });
    });
    document.body.appendChild(menu);
    this.menuEl = menu;
    setTimeout(() => document.addEventListener('click', this._closeMenuHandler = (e) => {
      if (!menu.contains(e.target) && e.target.id !== 'user-menu-btn') this.closeUserMenu();
    }), 50);
  },

  closeUserMenu() {
    this.menuEl?.remove();
    this.menuEl = null;
    document.removeEventListener('click', this._closeMenuHandler);
  },
};

/* ══════════════════════════════════════════════════
   RENDER HELPERS
══════════════════════════════════════════════════ */
function starRating(r) {
  const full = Math.floor(r), half = r % 1 >= 0.5;
  return Array(5).fill(0).map((_, i) =>
    `<span class="star ${i < full ? 'filled' : (i === full && half ? 'half' : 'empty')}">★</span>`
  ).join('');
}

function fmtNum(n) { return n >= 1000 ? (n/1000).toFixed(1)+'k' : n; }

function renderSkeletons(el, n = 8) {
  el.innerHTML = Array(n).fill(0).map(() => `
    <div class="product-card skeleton-card">
      <div class="card-img-wrap skeleton-box"></div>
      <div class="card-body">
        <div class="skeleton-line w-40 sm"></div>
        <div class="skeleton-line w-60"></div>
        <div class="skeleton-line w-80 sm"></div>
        <div class="skeleton-line w-30"></div>
      </div>
    </div>`).join('');
}

function renderCategories() {
  const bar = document.getElementById('category-bar');
  if (!bar) return;
  bar.innerHTML = CATEGORIES.map(c =>
    `<button class="cat-pill${c === State.category ? ' active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');
  bar.querySelectorAll('.cat-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      State.category = btn.dataset.cat;
      bar.querySelectorAll('.cat-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      // sync header select
      const sel = document.getElementById('search-cat-select');
      if (sel) sel.value = State.category;
      applyFilters();
    });
  });
}

function renderProducts() {
  const grid = document.getElementById('product-grid');
  const countEl = document.getElementById('result-count');
  if (!grid) return;

  if (!State.filtered.length) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-icon">◎</div><h3>No results found</h3><p>Try adjusting your search or category.</p></div>`;
    if (countEl) countEl.textContent = '0';
    return;
  }

  if (countEl) countEl.textContent = State.filtered.length;

  // Sort
  const sorted = [...State.filtered].sort((a, b) => {
    if (State.sort === 'popular')   return b.sales - a.sales;
    if (State.sort === 'newest')    return new Date(b.updated) - new Date(a.updated);
    if (State.sort === 'price-asc') return a.price - b.price;
    if (State.sort === 'price-desc')return b.price - a.price;
    if (State.sort === 'rating')    return b.rating - a.rating;
    return 0;
  });

  // Combine catalog + user-uploaded approved items
  const uploaded = State.uploads.filter(u => u.status === 'approved');

  grid.className = 'product-grid' + (State.view === 'list' ? ' list-view' : '');
  grid.id = 'product-grid';

  grid.innerHTML = sorted.map((p, i) => `
    <article class="product-card" data-id="${p.id}" style="--delay:${i*35}ms" role="listitem">
      <div class="card-img-wrap">
        <img src="${p.image}" alt="${p.title}" loading="lazy" class="card-img" />
        ${p.badge ? `<span class="badge badge-${p.badge.toLowerCase().replace(' ','-')}">${p.badge}</span>` : ''}
        <div class="card-overlay">
          <button class="btn-preview-card" data-id="${p.id}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            Preview
          </button>
          <button class="btn-preview-card" data-id="${p.id}" data-action="download" style="background:var(--accent);color:#fff">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Get
          </button>
        </div>
      </div>
      <div class="card-body">
        <span class="card-category">${p.category}</span>
        <h3 class="card-title">${p.title}</h3>
        <div class="card-meta">
          <div class="rating">${starRating(p.rating)}<span class="rating-val">${p.rating}</span><span class="rating-count">(${p.reviews})</span></div>
          <span class="sales-count">${fmtNum(p.sales)} sales</span>
        </div>
        <div class="card-footer">
          <span class="price">$${p.price}</span>
          <button class="btn-cart" data-id="${p.id}" aria-label="Add to cart">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
          </button>
        </div>
      </div>
    </article>`).join('');

  requestAnimationFrame(() => {
    grid.querySelectorAll('.product-card').forEach(c => c.classList.add('card-enter'));
  });

  // Events
  grid.addEventListener('click', (e) => {
    const card = e.target.closest('[data-id]');
    if (!card) return;
    const id = card.dataset.id;
    if (e.target.closest('[data-action="download"]') || e.target.closest('.btn-cart')) {
      handleDownload(id);
    } else if (e.target.closest('.btn-preview-card') || e.target.closest('.product-card')) {
      openPreview(id);
    }
  });
}

/* ══════════════════════════════════════════════════
   FILTER + SORT
══════════════════════════════════════════════════ */
function applyFilters() {
  const q = State.query.trim().toLowerCase();
  State.filtered = State.templates.filter(t => {
    const catOk = State.category === 'All' || t.category === State.category;
    const fields = [t.title, t.category, ...(t.tags||[])].join(' ').toLowerCase();
    const qOk = !q || fields.includes(q);
    return catOk && qOk && t.approved !== false;
  });
  renderProducts();
}

/* ══════════════════════════════════════════════════
   DOWNLOAD HANDLER
══════════════════════════════════════════════════ */
function handleDownload(id) {
  if (!State.user) {
    toast('Please sign in to download templates.', 'info');
    Modals.open('modal-auth');
    return;
  }
  const template = [...State.templates, ...State.uploads].find(t => t.id === id);
  if (!template) return;

  const plan = State.user.plan || 'free';
  if (plan === 'free') {
    const count = DB.getUserDownloadCount(State.user.id);
    if (count >= PLANS.free.downloads) {
      toast(`Free plan limit reached (${PLANS.free.downloads}/month). Upgrade to Pro for unlimited!`, 'error');
      Modals.open('modal-subscribe');
      return;
    }
  }

  // Simulate download
  DB.recordDownload(State.user.id, id, template.title);
  simulateDownload(template);
  toast(`Downloading "${template.title}"…`, 'success');
}

function simulateDownload(template) {
  // Create a fake blob download
  const content = `/* Nexus Market Download
   Template: ${template.title}
   Category: ${template.category}
   Price: $${template.price}
   Downloaded: ${new Date().toLocaleString()}
   
   Thank you for downloading from Nexus Market!
   This is a demo download. Real files would be served from CDN.
*/`;
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${template.title.replace(/\s+/g,'-').toLowerCase()}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ══════════════════════════════════════════════════
   PREVIEW MODAL
══════════════════════════════════════════════════ */
let previewTemplate = null;
let previewZoom = 1;
let activeColor = 0;

function openPreview(id) {
  const t = [...State.templates, ...State.uploads].find(x => x.id === id);
  if (!t) return;
  previewTemplate = t;
  previewZoom = 1;
  activeColor = 0;

  const body = document.getElementById('preview-modal-body');
  const colors = t.colors || ['#3dba4e','#1a1714','#ffffff','#f5f3f0'];

  body.innerHTML = `
    <div class="preview-modal-inner">
      <div class="preview-frame-wrap" id="preview-frame">
        <img id="preview-img" src="${t.previewUrl || t.image}" alt="${t.title}" style="transform:scale(${previewZoom})" />
        <div class="preview-controls">
          <button class="preview-btn" id="prev-zoom-out" title="Zoom out">−</button>
          <button class="preview-btn" id="prev-zoom-reset" title="Reset zoom">⊙</button>
          <button class="preview-btn" id="prev-zoom-in" title="Zoom in">+</button>
          <button class="preview-btn" id="prev-fullscreen" title="Fullscreen">⛶</button>
        </div>
      </div>
      <div class="preview-side">
        <div>
          <span style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--txt-m)">${t.category}</span>
          <h3 style="margin-top:4px">${t.title}</h3>
          <p style="font-size:12.5px;color:var(--txt-2);margin-top:6px;line-height:1.6">${t.description?.slice(0,120)}…</p>
        </div>
        <div>
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--txt-m);margin-bottom:10px">Color Palette</div>
          <div class="color-swatches" id="color-swatches">
            ${colors.map((c,i) => `<div class="color-swatch${i===0?' active':''}" style="background:${c}" data-color="${c}" data-idx="${i}" title="${c}"></div>`).join('')}
          </div>
          <div class="color-picker-row mt-8">
            <label style="font-size:12px;color:var(--txt-m)">Custom:</label>
            <input type="color" id="custom-color" value="${colors[0]}" title="Pick custom color" />
            <span id="custom-color-hex" style="font-size:11.5px;font-family:monospace;color:var(--txt-m)">${colors[0]}</span>
          </div>
        </div>
        <div>
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--txt-m);margin-bottom:8px">File Info</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:var(--txt-2)">
            <div>📦 ${t.fileSize || '—'}</div>
            <div>📄 ${t.fileType || '—'}</div>
            <div>✅ ${t.compatible || 'All Platforms'}</div>
          </div>
        </div>
        <div class="preview-actions">
          <button class="btn-sm btn-sm-accent" id="btn-preview-download">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Download Template
          </button>
          <button class="btn-sm btn-sm-outline" id="btn-export-snippet">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
            Export HTML Snippet
          </button>
          <button class="btn-sm btn-sm-outline" id="btn-export-png">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            Export PNG
          </button>
        </div>
      </div>
    </div>`;

  // Zoom
  const img = document.getElementById('preview-img');
  document.getElementById('prev-zoom-in').onclick = () => { previewZoom = Math.min(3, previewZoom + 0.25); img.style.transform = `scale(${previewZoom})`; };
  document.getElementById('prev-zoom-out').onclick = () => { previewZoom = Math.max(0.5, previewZoom - 0.25); img.style.transform = `scale(${previewZoom})`; };
  document.getElementById('prev-zoom-reset').onclick = () => { previewZoom = 1; img.style.transform = 'scale(1)'; };
  document.getElementById('prev-fullscreen').onclick = () => {
    const frame = document.getElementById('preview-frame');
    if (frame.requestFullscreen) frame.requestFullscreen();
  };

  // Color swatches — tint the preview image via CSS filter
  document.getElementById('color-swatches').addEventListener('click', (e) => {
    const sw = e.target.closest('.color-swatch');
    if (!sw) return;
    document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    applyColorTint(sw.dataset.color);
    document.getElementById('custom-color').value = sw.dataset.color;
    document.getElementById('custom-color-hex').textContent = sw.dataset.color;
  });

  document.getElementById('custom-color').addEventListener('input', (e) => {
    applyColorTint(e.target.value);
    document.getElementById('custom-color-hex').textContent = e.target.value;
  });

  // Export PNG
  document.getElementById('btn-export-png').onclick = () => exportPNG(t);

  // Export HTML snippet
  document.getElementById('btn-export-snippet').onclick = () => exportHTMLSnippet(t);

  // Download
  document.getElementById('btn-preview-download').onclick = () => {
    Modals.close('modal-preview');
    handleDownload(t.id);
  };

  Modals.open('modal-preview');
}

function applyColorTint(hex) {
  // Simple visual tint via hue-rotate + sepia simulation using CSS filter
  const img = document.getElementById('preview-img');
  if (!img) return;
  // Convert hex to hue
  const r = parseInt(hex.slice(1,3),16)/255;
  const g = parseInt(hex.slice(3,5),16)/255;
  const b = parseInt(hex.slice(5,7),16)/255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b);
  let h = 0;
  if (max !== min) {
    const d = max - min;
    if (max === r) h = ((g-b)/d + (g<b?6:0)) * 60;
    else if (max === g) h = ((b-r)/d + 2) * 60;
    else h = ((r-g)/d + 4) * 60;
  }
  img.style.filter = `hue-rotate(${Math.round(h)}deg) saturate(1.2)`;
}

function exportPNG(t) {
  const canvas = document.createElement('canvas');
  canvas.width = 800; canvas.height = 500;
  const ctx = canvas.getContext('2d');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.drawImage(img, 0, 0, 800, 500);
    ctx.fillStyle = 'rgba(61,186,78,0.15)';
    ctx.fillRect(0,0,800,500);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText(t.title, 24, 460);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.fillText(`nexusmarket.com · ${t.category}`, 24, 488);
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${t.title.replace(/\s+/g,'-').toLowerCase()}.png`;
      a.click(); URL.revokeObjectURL(url);
      toast('PNG exported!', 'success');
    });
  };
  img.onerror = () => {
    // Fallback: draw gradient
    const grd = ctx.createLinearGradient(0,0,800,500);
    grd.addColorStop(0,'#3dba4e'); grd.addColorStop(1,'#1a1714');
    ctx.fillStyle = grd; ctx.fillRect(0,0,800,500);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 36px Georgia,serif';
    ctx.fillText(t.title, 40, 260);
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${t.title.replace(/\s+/g,'-').toLowerCase()}.png`;
      a.click(); URL.revokeObjectURL(url);
      toast('PNG exported!', 'success');
    });
  };
  img.src = t.previewUrl || t.image;
}

function exportHTMLSnippet(t) {
  const snippet = `<!-- Nexus Market: ${t.title} -->
<div class="nx-template-card" style="font-family:sans-serif;max-width:320px;border:1px solid #e4e0da;border-radius:14px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08)">
  <img src="${t.image}" alt="${t.title}" style="width:100%;aspect-ratio:16/10;object-fit:cover" />
  <div style="padding:14px 16px">
    <span style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#2ea03d">${t.category}</span>
    <h3 style="font-size:15px;font-weight:600;margin:6px 0 8px;color:#1a1714">${t.title}</h3>
    <div style="display:flex;align-items:center;justify-content:space-between">
      <span style="font-size:1.1rem;font-weight:700;color:#1a1714">$${t.price}</span>
      <a href="#" style="padding:7px 14px;background:#3dba4e;color:#fff;border-radius:6px;font-size:12px;font-weight:600;text-decoration:none">Download</a>
    </div>
  </div>
</div>`;
  navigator.clipboard?.writeText(snippet).then(() => {
    toast('HTML snippet copied to clipboard!', 'success');
  }).catch(() => {
    // Fallback
    const ta = document.createElement('textarea');
    ta.value = snippet; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy');
    document.body.removeChild(ta);
    toast('HTML snippet copied!', 'success');
  });
}

/* ══════════════════════════════════════════════════
   SUBSCRIPTION MODAL
══════════════════════════════════════════════════ */
let selectedPlan = 'pro';

function initSubscribeModal() {
  const body = document.getElementById('subscribe-modal-body');
  body.innerHTML = `
    <p style="font-size:13.5px;color:var(--txt-2);margin-bottom:20px">Unlock unlimited downloads, AI tools, and exclusive content.</p>

    <div class="plan-cards">
      <div class="plan-card" data-plan="free">
        <div class="plan-name">Free</div>
        <div class="plan-price-big">$0 <span>forever</span></div>
        <ul class="plan-features">
          <li>3 downloads per month</li>
          <li>Basic assets</li>
          <li>Community support</li>
        </ul>
      </div>
      <div class="plan-card popular selected" data-plan="pro">
        <div class="plan-name">Pro ★</div>
        <div class="plan-price-big">$16.50 <span>/month</span></div>
        <ul class="plan-features">
          <li>Unlimited downloads</li>
          <li>27M+ premium assets</li>
          <li>AI Tools (video, image, audio)</li>
          <li>Lifetime commercial license</li>
          <li>Priority support</li>
        </ul>
      </div>
    </div>

    <div id="payment-section">
      <div style="font-size:13px;font-weight:700;color:var(--txt);margin-bottom:14px">Payment Details</div>
      <div class="payment-form">
        <div class="card-input-wrap">
          <input type="text" id="card-number" placeholder="Card number (any 16 digits)" maxlength="19" />
          <div class="card-icons"><span class="card-icon">💳</span></div>
        </div>
        <div class="payment-row">
          <div class="card-input-wrap"><input type="text" id="card-expiry" placeholder="MM/YY" maxlength="5" /></div>
          <div class="card-input-wrap"><input type="text" id="card-cvc" placeholder="CVC" maxlength="3" /></div>
        </div>
        <div class="card-input-wrap"><input type="text" id="card-name" placeholder="Name on card" /></div>
        <div class="secure-note">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          Payments are simulated — no real charges. Demo only.
        </div>
        <button class="btn-full btn-accent" id="btn-pay">Subscribe for $16.50/month</button>
        <div id="pay-error" class="form-error mt-8" style="display:none"></div>
      </div>
    </div>`;

  // Plan selection
  body.querySelectorAll('.plan-card').forEach(card => {
    card.addEventListener('click', () => {
      body.querySelectorAll('.plan-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedPlan = card.dataset.plan;
      const paySection = document.getElementById('payment-section');
      paySection.style.display = selectedPlan === 'pro' ? 'block' : 'none';
    });
  });

  // Card number formatting
  document.getElementById('card-number')?.addEventListener('input', function() {
    this.value = this.value.replace(/\D/g,'').replace(/(\d{4})/g,'$1 ').trim().slice(0,19);
  });
  document.getElementById('card-expiry')?.addEventListener('input', function() {
    this.value = this.value.replace(/\D/g,'').replace(/(\d{2})(\d)/, '$1/$2').slice(0,5);
  });

  // Pay button
  document.getElementById('btn-pay')?.addEventListener('click', () => {
    if (!State.user) {
      Modals.close('modal-subscribe');
      Modals.open('modal-auth');
      return;
    }
    const num = document.getElementById('card-number').value.replace(/\s/g,'');
    const exp = document.getElementById('card-expiry').value;
    const cvc = document.getElementById('card-cvc').value;
    const errEl = document.getElementById('pay-error');
    if (num.length < 16) { errEl.textContent = 'Please enter a valid card number.'; errEl.style.display='block'; return; }
    if (exp.length < 5)   { errEl.textContent = 'Please enter a valid expiry date.'; errEl.style.display='block'; return; }
    if (cvc.length < 3)   { errEl.textContent = 'Please enter a valid CVC.'; errEl.style.display='block'; return; }
    errEl.style.display = 'none';

    // Simulate payment processing
    const btn = document.getElementById('btn-pay');
    btn.textContent = 'Processing…';
    btn.disabled = true;
    setTimeout(() => {
      const updated = { ...State.user, plan: 'pro' };
      DB.updateUser(updated);
      Auth.renderNav();
      Modals.close('modal-subscribe');
      toast('🎉 Welcome to Nexus Pro! Unlimited downloads unlocked.', 'success');
    }, 1800);
  });
}

/* ══════════════════════════════════════════════════
   AUTH MODAL
══════════════════════════════════════════════════ */
function initAuthModal() {
  const modal = document.getElementById('modal-auth');
  if (!modal) return;

  // Tabs
  modal.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      modal.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab;
      modal.querySelectorAll('.auth-pane').forEach(p => p.style.display = 'none');
      modal.querySelector(`.auth-pane[data-pane="${target}"]`).style.display = 'block';
    });
  });

  // Login
  document.getElementById('btn-login')?.addEventListener('click', () => {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    if (!email || !password) { errEl.textContent = 'Please fill in all fields.'; return; }
    const result = Auth.login(email, password);
    if (!result.ok) { errEl.textContent = result.error; return; }
    errEl.textContent = '';
    Modals.close('modal-auth');
    toast(`Welcome back, ${State.user.name}!`, 'success');
  });

  // Register
  document.getElementById('btn-register')?.addEventListener('click', () => {
    const name  = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const pass  = document.getElementById('reg-password').value;
    const pass2 = document.getElementById('reg-password2').value;
    const errEl = document.getElementById('reg-error');
    if (!name || !email || !pass) { errEl.textContent = 'Please fill in all fields.'; return; }
    if (pass !== pass2) { errEl.textContent = 'Passwords do not match.'; return; }
    if (pass.length < 6) { errEl.textContent = 'Password must be at least 6 characters.'; return; }
    const result = Auth.register(name, email, pass);
    if (!result.ok) { errEl.textContent = result.error; return; }
    errEl.textContent = '';
    Modals.close('modal-auth');
    toast(`Welcome to Nexus Market, ${name}! 🎉`, 'success');
  });
}

/* ══════════════════════════════════════════════════
   DASHBOARD
══════════════════════════════════════════════════ */
const Dashboard = {
  open(panel = 'overview') {
    if (!State.user) { Modals.open('modal-auth'); return; }
    const page = document.getElementById('dashboard-page');
    if (!page) return;
    document.getElementById('main-content').style.display = 'none';
    page.style.display = 'block';
    this.switchPanel(panel);
    window.scrollTo({ top: 0 });
  },

  close() {
    document.getElementById('dashboard-page').style.display = 'none';
    document.getElementById('main-content').style.display = '';
  },

  switchPanel(name) {
    document.querySelectorAll('.dash-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.dash-nav-item').forEach(n => n.classList.remove('active'));
    const panel = document.getElementById(`dash-${name}`);
    const navItem = document.querySelector(`.dash-nav-item[data-panel="${name}"]`);
    if (panel) panel.classList.add('active');
    if (navItem) navItem.classList.add('active');
    this.renderPanel(name);
  },

  renderPanel(name) {
    if (name === 'overview')   this.renderOverview();
    if (name === 'downloads')  this.renderDownloads();
    if (name === 'uploads')    this.renderUploads();
    if (name === 'profile')    this.renderProfile();
    if (name === 'admin')      this.renderAdmin();
  },

  renderOverview() {
    const u = State.user;
    const dlCount = DB.getUserDownloadCount(u.id);
    const totalDl = DB.getUserDownloads(u.id).length;
    const uploadCount = State.uploads.filter(up => up.userId === u.id).length;
    const plan = u.plan || 'free';

    document.getElementById('dash-overview').innerHTML = `
      <h1>Welcome back, ${u.name} 👋</h1>
      <div class="overview-grid">
        <div class="ov-card">
          <div class="ov-card-val">${dlCount}</div>
          <div class="ov-card-label">Downloads this month</div>
        </div>
        <div class="ov-card green">
          <div class="ov-card-val">${totalDl}</div>
          <div class="ov-card-label">Total downloads</div>
        </div>
        <div class="ov-card amber">
          <div class="ov-card-val">${uploadCount}</div>
          <div class="ov-card-label">Uploaded templates</div>
        </div>
        <div class="ov-card">
          <div class="ov-card-val">${plan === 'pro' ? '∞' : `${Math.max(0,3-dlCount)}`}</div>
          <div class="ov-card-label">${plan === 'pro' ? 'Unlimited plan' : 'Downloads remaining'}</div>
        </div>
      </div>
      <div class="dash-section">
        <h3>Current Plan</h3>
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <span class="plan-badge ${plan}">${plan === 'pro' ? '★ Pro' : 'Free'}</span>
          <span style="font-size:13px;color:var(--txt-2)">${PLANS[plan].label}</span>
          ${plan === 'free' ? `<button class="btn-sm btn-sm-accent" onclick="Modals.open('modal-subscribe')">Upgrade to Pro →</button>` : '<span class="chip" style="background:var(--accent-dim);color:var(--accent-d)">✓ Active</span>'}
        </div>
      </div>
      <div class="dash-section">
        <h3>Recent Downloads</h3>
        ${this._recentDownloadsHTML(u.id)}
      </div>`;
  },

  _recentDownloadsHTML(userId) {
    const dls = DB.getUserDownloads(userId).slice(0, 5);
    if (!dls.length) return '<p style="color:var(--txt-m);font-size:13px">No downloads yet.</p>';
    return `<table class="dl-table"><thead><tr><th>Template</th><th>Date</th><th></th></tr></thead><tbody>
      ${dls.map(d => `<tr>
        <td>${d.templateTitle}</td>
        <td>${new Date(d.date).toLocaleDateString()}</td>
        <td><button class="btn-redownload" onclick="handleDownload('${d.templateId}')">↓ Re-download</button></td>
      </tr>`).join('')}
    </tbody></table>`;
  },

  renderDownloads() {
    const dls = DB.getUserDownloads(State.user.id);
    document.getElementById('dash-downloads').innerHTML = `
      <h1>My Downloads</h1>
      <div class="dash-section">
        <h3>${dls.length} item${dls.length !== 1 ? 's' : ''} downloaded</h3>
        ${dls.length ? `<table class="dl-table"><thead><tr><th>Template</th><th>Date</th><th></th></tr></thead><tbody>
          ${dls.map(d => `<tr>
            <td>${d.templateTitle}</td>
            <td>${new Date(d.date).toLocaleString()}</td>
            <td><button class="btn-redownload" onclick="handleDownload('${d.templateId}')">↓ Download</button></td>
          </tr>`).join('')}
        </tbody></table>` : '<p style="color:var(--txt-m);font-size:13px">No downloads yet. Browse the marketplace!</p>'}
      </div>`;
  },

  renderUploads() {
    const myUploads = State.uploads.filter(u => u.userId === State.user.id);
    document.getElementById('dash-uploads').innerHTML = `
      <h1>Upload Templates</h1>
      <div class="dash-section">
        <h3>Upload New Template</h3>
        <div class="upload-zone" id="upload-zone">
          <input type="file" id="upload-file-input" multiple accept=".html,.css,.js,.zip,.png,.jpg,.jpeg,.gif,.svg,.figma,.sketch" />
          <div class="upload-icon">📁</div>
          <h4>Drag &amp; drop files here</h4>
          <p>HTML, CSS, JS, ZIP, PNG, JPG, SVG accepted · Max 100MB</p>
          <button class="btn-sm btn-sm-accent" style="margin-top:12px" onclick="document.getElementById('upload-file-input').click()">Browse Files</button>
        </div>
        <div id="upload-preview" class="upload-preview"></div>
        <div id="upload-meta-form" style="display:none;margin-top:16px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
            <div class="form-group"><label>Template Title *</label><input type="text" id="up-title" placeholder="e.g. My Awesome UI Kit" /></div>
            <div class="form-group"><label>Category *</label>
              <select id="up-category">
                ${CATEGORIES.filter(c => c !== 'All').map(c => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Price ($) *</label><input type="number" id="up-price" min="0" step="0.01" placeholder="e.g. 29" /></div>
            <div class="form-group"><label>Tags (comma-separated)</label><input type="text" id="up-tags" placeholder="e.g. figma, ui kit, components" /></div>
          </div>
          <div class="form-group mt-8"><label>Description *</label><textarea id="up-desc" rows="3" placeholder="Describe your template…"></textarea></div>
          <div class="upload-progress"><div class="upload-progress-bar" id="upload-progress-bar" style="width:0%"></div></div>
          <button class="btn-sm btn-sm-accent mt-16" id="btn-submit-upload">Submit for Review</button>
        </div>
      </div>
      <div class="dash-section">
        <h3>My Uploads (${myUploads.length})</h3>
        ${myUploads.length ? myUploads.map(u => `
          <div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--border)">
            <img src="${u.thumbnail || u.image || 'https://picsum.photos/seed/'+u.id+'/60/40'}" style="width:60px;height:40px;object-fit:cover;border-radius:6px;border:1px solid var(--border)" alt="${u.title}" />
            <div style="flex:1">
              <div style="font-size:13.5px;font-weight:600;color:var(--txt)">${u.title}</div>
              <div style="font-size:12px;color:var(--txt-m)">${u.category} · $${u.price}</div>
            </div>
            <span class="status-pill ${u.status === 'approved' ? 'status-approved' : u.status === 'rejected' ? 'status-rejected' : 'status-pending'}">${u.status || 'pending'}</span>
          </div>`).join('') : '<p style="color:var(--txt-m);font-size:13px">No uploads yet.</p>'}
      </div>`;

    // Upload zone drag/drop
    Upload.initZone();
  },

  renderProfile() {
    const u = State.user;
    document.getElementById('dash-profile').innerHTML = `
      <h1>Edit Profile</h1>
      <div class="dash-section">
        <h3>Personal Information</h3>
        <div class="profile-avatar-row">
          <img src="${u.avatar}" alt="${u.name}" class="profile-avatar" id="profile-avatar-img" />
          <div>
            <button class="btn-change-avatar" id="btn-change-avatar">Change Avatar</button>
            <input type="file" id="avatar-file-input" accept="image/*" style="display:none" />
            <p style="font-size:11.5px;color:var(--txt-m);margin-top:6px">JPG, PNG, GIF up to 2MB</p>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div class="form-group"><label>Full Name</label><input type="text" id="prof-name" value="${u.name}" /></div>
          <div class="form-group"><label>Email</label><input type="email" id="prof-email" value="${u.email}" /></div>
          <div class="form-group" style="grid-column:1/-1"><label>Bio</label><textarea id="prof-bio" rows="3">${u.bio || ''}</textarea></div>
        </div>
        <button class="btn-sm btn-sm-accent mt-16" id="btn-save-profile">Save Changes</button>
        <div id="profile-msg" style="margin-top:8px;font-size:13px"></div>
      </div>
      <div class="dash-section">
        <h3>Change Password</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div class="form-group"><label>Current Password</label><input type="password" id="pass-current" /></div>
          <div class="form-group" style="grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:14px">
            <div class="form-group"><label>New Password</label><input type="password" id="pass-new" /></div>
            <div class="form-group"><label>Confirm New</label><input type="password" id="pass-confirm" /></div>
          </div>
        </div>
        <button class="btn-sm btn-sm-outline mt-16" id="btn-change-pass">Update Password</button>
        <div id="pass-msg" style="margin-top:8px;font-size:13px"></div>
      </div>`;

    // Save profile
    document.getElementById('btn-save-profile').onclick = () => {
      const name  = document.getElementById('prof-name').value.trim();
      const email = document.getElementById('prof-email').value.trim();
      const bio   = document.getElementById('prof-bio').value.trim();
      const msg   = document.getElementById('profile-msg');
      if (!name || !email) { msg.textContent = 'Name and email are required.'; msg.className = 'text-danger'; return; }
      DB.updateUser({ ...State.user, name, email, bio });
      msg.textContent = '✓ Profile saved!'; msg.className = 'text-ok';
      toast('Profile updated!', 'success');
    };

    // Change password
    document.getElementById('btn-change-pass').onclick = () => {
      const cur  = document.getElementById('pass-current').value;
      const nw   = document.getElementById('pass-new').value;
      const conf = document.getElementById('pass-confirm').value;
      const msg  = document.getElementById('pass-msg');
      if (cur !== State.user.password) { msg.textContent = 'Current password is incorrect.'; msg.className = 'text-danger'; return; }
      if (nw.length < 6)  { msg.textContent = 'New password must be at least 6 characters.'; msg.className = 'text-danger'; return; }
      if (nw !== conf)    { msg.textContent = 'Passwords do not match.'; msg.className = 'text-danger'; return; }
      DB.updateUser({ ...State.user, password: nw });
      msg.textContent = '✓ Password updated!'; msg.className = 'text-ok';
      toast('Password changed!', 'success');
    };

    // Avatar upload
    document.getElementById('btn-change-avatar').onclick = () => document.getElementById('avatar-file-input').click();
    document.getElementById('avatar-file-input').onchange = function() {
      if (!this.files[0]) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        const avatar = e.target.result;
        document.getElementById('profile-avatar-img').src = avatar;
        DB.updateUser({ ...State.user, avatar });
        Auth.renderNav();
        toast('Avatar updated!', 'success');
      };
      reader.readAsDataURL(this.files[0]);
    };
  },

  renderAdmin() {
    if (!State.user?.isAdmin) {
      document.getElementById('dash-admin').innerHTML = '<h1>Access Denied</h1><p>Admin access required.</p>';
      return;
    }
    const uploads = State.uploads;
    const allUsers = State.users;
    document.getElementById('dash-admin').innerHTML = `
      <h1>Admin Panel</h1>
      <div class="overview-grid" style="margin-bottom:20px">
        <div class="ov-card"><div class="ov-card-val">${allUsers.length}</div><div class="ov-card-label">Total users</div></div>
        <div class="ov-card green"><div class="ov-card-val">${allUsers.filter(u=>u.plan==='pro').length}</div><div class="ov-card-label">Pro subscribers</div></div>
        <div class="ov-card amber"><div class="ov-card-val">${uploads.filter(u=>u.status==='pending').length}</div><div class="ov-card-label">Pending review</div></div>
        <div class="ov-card"><div class="ov-card-val">${State.downloads.length}</div><div class="ov-card-label">Total downloads</div></div>
      </div>
      <div class="dash-section">
        <h3>Template Moderation (${uploads.length} submissions)</h3>
        ${uploads.length ? `<table class="moderate-table"><thead><tr><th>Title</th><th>Author</th><th>Category</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          ${uploads.map(u => `<tr>
            <td>${u.title}</td>
            <td>${allUsers.find(user=>user.id===u.userId)?.name || 'Unknown'}</td>
            <td>${u.category}</td>
            <td><span class="status-pill status-${u.status||'pending'}">${u.status||'pending'}</span></td>
            <td><div class="moderate-actions">
              <button class="btn-approve" onclick="Dashboard.moderateItem('${u.id}','approved')">Approve</button>
              <button class="btn-reject" onclick="Dashboard.moderateItem('${u.id}','rejected')">Reject</button>
            </div></td>
          </tr>`).join('')}
        </tbody></table>` : '<p style="color:var(--txt-m);font-size:13px">No submissions to review.</p>'}
      </div>
      <div class="dash-section">
        <h3>Users (${allUsers.length})</h3>
        <table class="dl-table"><thead><tr><th>Name</th><th>Email</th><th>Plan</th><th>Joined</th></tr></thead><tbody>
          ${allUsers.map(u => `<tr>
            <td>${u.name}</td>
            <td>${u.email}</td>
            <td><span class="plan-badge ${u.plan||'free'}">${u.plan||'free'}</span></td>
            <td>${new Date(u.joined).toLocaleDateString()}</td>
          </tr>`).join('')}
        </tbody></table>
      </div>`;
  },

  moderateItem(id, status) {
    DB.moderateUpload(id, status);
    this.renderAdmin();
    toast(`Template ${status}!`, status === 'approved' ? 'success' : 'error');
  },
};

/* ══════════════════════════════════════════════════
   UPLOAD MODULE
══════════════════════════════════════════════════ */
const Upload = {
  files: [],

  initZone() {
    const zone = document.getElementById('upload-zone');
    const input = document.getElementById('upload-file-input');
    const preview = document.getElementById('upload-preview');
    const metaForm = document.getElementById('upload-meta-form');
    if (!zone) return;

    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('dragover');
      this.handleFiles(Array.from(e.dataTransfer.files));
    });

    input.addEventListener('change', () => {
      this.handleFiles(Array.from(input.files));
    });

    document.getElementById('btn-submit-upload')?.addEventListener('click', () => this.submit());
  },

  handleFiles(files) {
    this.files = files;
    const preview = document.getElementById('upload-preview');
    const metaForm = document.getElementById('upload-meta-form');
    if (!files.length) return;

    preview.innerHTML = files.map((f, i) => {
      const isImage = f.type.startsWith('image/');
      const src = isImage ? URL.createObjectURL(f) : `https://picsum.photos/seed/${i+1}/120/80`;
      return `<div class="upload-thumb">
        <img src="${src}" alt="${f.name}" />
        <button class="upload-thumb-remove" onclick="Upload.removeFile(${i})">✕</button>
      </div>`;
    }).join('');

    metaForm.style.display = 'block';

    // Auto-fill title from filename
    if (files[0]) {
      const titleEl = document.getElementById('up-title');
      if (titleEl && !titleEl.value) {
        titleEl.value = files[0].name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      }
    }
  },

  removeFile(idx) {
    this.files = this.files.filter((_, i) => i !== idx);
    this.handleFiles(this.files);
  },

  submit() {
    const title  = document.getElementById('up-title')?.value.trim();
    const cat    = document.getElementById('up-category')?.value;
    const price  = parseFloat(document.getElementById('up-price')?.value);
    const tags   = document.getElementById('up-tags')?.value.split(',').map(t => t.trim()).filter(Boolean);
    const desc   = document.getElementById('up-desc')?.value.trim();

    if (!title || !cat || isNaN(price) || !desc) {
      toast('Please fill in all required fields.', 'error');
      return;
    }

    const btn = document.getElementById('btn-submit-upload');
    btn.textContent = 'Uploading…';
    btn.disabled = true;

    // Fake progress
    let progress = 0;
    const bar = document.getElementById('upload-progress-bar');
    const interval = setInterval(() => {
      progress += 8 + Math.random() * 12;
      if (bar) bar.style.width = Math.min(progress, 95) + '%';
      if (progress >= 95) {
        clearInterval(interval);
        setTimeout(() => {
          if (bar) bar.style.width = '100%';

          // Generate thumbnail via canvas or use placeholder
          const thumbSrc = this.files[0]?.type?.startsWith('image/')
            ? URL.createObjectURL(this.files[0])
            : `https://picsum.photos/seed/${Date.now()}/300/200`;

          const item = {
            id: 'up_' + Date.now(),
            title, category: cat, price, tags, description: desc,
            userId: State.user.id,
            author: State.user.name,
            authorAvatar: State.user.avatar,
            thumbnail: thumbSrc,
            image: thumbSrc,
            previewUrl: thumbSrc,
            status: 'pending',
            approved: false,
            uploaded: new Date().toISOString(),
            rating: 0, reviews: 0, sales: 0,
            features: [], colors: [],
            fileSize: this.files.map(f => (f.size/1024/1024).toFixed(1)+'MB').join(', '),
            fileType: this.files.map(f => f.name.split('.').pop().toUpperCase()).join(', '),
          };

          DB.addUpload(item);
          toast('Template submitted for review! 🎉', 'success');
          Dashboard.renderUploads();
          btn.textContent = 'Submit for Review';
          btn.disabled = false;
          if (bar) bar.style.width = '0%';
        }, 400);
      }
    }, 120);
  },
};

/* ══════════════════════════════════════════════════
   SEARCH
══════════════════════════════════════════════════ */
function initSearch() {
  const input = document.getElementById('search-input');
  const clear = document.getElementById('search-clear');
  const catSel = document.getElementById('search-cat-select');
  if (!input) return;

  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const hasVal = !!input.value;
    clear.style.opacity = hasVal ? '1' : '0';
    clear.style.pointerEvents = hasVal ? 'auto' : 'none';
    timer = setTimeout(() => {
      State.query = input.value;
      applyFilters();
    }, 200);
  });

  clear.addEventListener('click', () => {
    input.value = ''; State.query = '';
    clear.style.opacity = '0'; clear.style.pointerEvents = 'none';
    applyFilters(); input.focus();
  });

  catSel?.addEventListener('change', function() {
    State.category = this.value;
    const pill = document.querySelector(`.cat-pill[data-cat="${this.value}"]`);
    if (pill) { document.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active')); pill.classList.add('active'); }
    applyFilters();
  });
}

/* ══════════════════════════════════════════════════
   SORT + VIEW TOGGLE
══════════════════════════════════════════════════ */
function initSortView() {
  document.getElementById('sort-select')?.addEventListener('change', function() {
    State.sort = this.value;
    renderProducts();
  });

  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      State.view = btn.dataset.view;
      renderProducts();
    });
  });
}

/* ══════════════════════════════════════════════════
   CATEGORY NAV DROPDOWNS
══════════════════════════════════════════════════ */
function initCatNav() {
  document.querySelectorAll('.cat-nav-item.has-dd').forEach(item => {
    item.addEventListener('mouseenter', () => item.classList.add('dd-open'));
    item.addEventListener('mouseleave', () => item.classList.remove('dd-open'));
  });

  const toggle = document.getElementById('nav-toggle');
  const catNav = document.getElementById('cat-nav');
  toggle?.addEventListener('click', () => {
    const open = catNav.classList.toggle('mob-open');
    toggle.setAttribute('aria-expanded', open);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.site-header')) catNav?.classList.remove('mob-open');
  });
}

/* ══════════════════════════════════════════════════
   MODAL INIT
══════════════════════════════════════════════════ */
function initModals() {
  // Close on overlay click or X button
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) Modals.close(overlay.id);
    });
  });

  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      const overlay = btn.closest('.modal-overlay');
      if (overlay) Modals.close(overlay.id);
    });
  });

  // ESC key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') Modals.closeAll();
  });
}

/* ══════════════════════════════════════════════════
   URL HASH ROUTING
══════════════════════════════════════════════════ */
function handleHash() {
  const hash = window.location.hash.slice(1);
  if (hash === 'dashboard') Dashboard.open('overview');
  else if (hash === 'profile') Dashboard.open('profile');
  else if (hash === 'uploads') Dashboard.open('uploads');
  else if (hash === 'downloads') Dashboard.open('downloads');
  else {
    // Product ID?
    const t = State.templates.find(x => x.id === hash);
    if (t) openPreview(t.id);
  }
}

/* ══════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════ */
async function init() {
  // Render skeletons
  renderSkeletons(document.getElementById('product-grid'), 8);

  // Load data
  State.templates = await fetchTemplates();
  State.filtered  = [...State.templates];

  // Restore session
  Auth.init();

  // Render UI
  renderCategories();
  renderProducts();
  initSearch();
  initSortView();
  initCatNav();
  initModals();
  initAuthModal();
  initSubscribeModal();

  // Handle URL hash
  handleHash();
  window.addEventListener('hashchange', handleHash);

  // Service worker (PWA)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// Expose globals needed by inline onclick handlers
window.handleDownload  = handleDownload;
window.openPreview     = openPreview;
window.Modals          = Modals;
window.Dashboard       = Dashboard;
window.Upload          = Upload;
window.Auth            = Auth;

document.addEventListener('DOMContentLoaded', init);