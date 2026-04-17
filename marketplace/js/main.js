/**
 * js/main.js — Nexus Market v4
 * ▸ Clean cards: image + name + 3 hover actions (Preview / Cart / Download)
 * ▸ No ratings/prices/sales on cards
 * ▸ Cart deduplication — no duplicate entries
 * ▸ Download fires once per click (lock)
 * ▸ Pro subscription required to upload (non-admin)
 * ▸ Admin bypasses all restrictions
 * ▸ UPI payment flow via Razorpay
 * ▸ Full localStorage fallback (no Supabase needed for dev)
 */

import { IS_CONFIGURED } from './services/supabase.js';
import {
  initAuth, currentUser, userProfile,
  signIn, signUp, signOut, signInWithGoogle, updateProfile,
} from './services/auth.js';
import {
  listProducts, getProduct, getCategories,
  getReviews, submitReview, uploadProduct,
  moderateProduct, getPendingProducts,
  toggleWishlist, getMyProducts, downloadProduct,
  isAdmin, isPro, canUpload, STATIC_PRODUCTS,
} from './services/products.js';
import {
  getCart, addToCart, removeFromCart, getCartCount,
  isInCart, syncCartToSupabase, getOrderHistory,
  hasPurchased, getAdminStats, getAllUsers, getAllOrders,
  requestPayout, getMyPayouts,
} from './services/orders.js';
import { smartPurchase, smartSubscribe } from './services/payments.js';
import { sanitizeText, validateEmail, validatePassword, rateLimit } from '../utils/validators.js';

/* ══════════════════════════════════════════════════
   APP STATE
══════════════════════════════════════════════════ */
const State = {
  templates:  [],
  query:      '',
  category:   'all',
  sort:       'popular',
  view:       'grid',
  page:       1,
  total:      0,
};

/* ══════════════════════════════════════════════════
   TOAST
══════════════════════════════════════════════════ */
function toast(msg, type = 'success') {
  const c = document.getElementById('toast-container');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span>${type==='success'?'✓':type==='error'?'✕':'ℹ'}</span> ${sanitizeText(msg)}`;
  c.appendChild(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 350); }, 3800);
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
  async init() {
    await initAuth(this._onChange.bind(this));
  },
  _onChange(user, profile) {
    this.renderNav();
    if (user) syncCartToSupabase().catch(() => {});
    document.dispatchEvent(new CustomEvent('nx:authchange', { detail: { user, profile } }));
  },
  renderNav() {
    const el = document.getElementById('nav-user-area');
    if (!el) return;
    if (currentUser && userProfile) {
      const p = userProfile;
      el.innerHTML = `
        <button class="user-avatar-btn" id="user-menu-btn" title="${sanitizeText(p.full_name||p.email||'User')}" aria-label="User menu">
          <img src="${sanitizeText(p.avatar_url||`https://ui-avatars.com/api/?name=${encodeURIComponent(p.full_name||'U')}&background=8B0000&color=fff`)}" alt="" />
        </button>`;
      document.getElementById('user-menu-btn')?.addEventListener('click', UI.showMenu.bind(UI));
    } else {
      el.innerHTML = `
        <button class="hdr-link" id="btn-signin" style="font-weight:600">Sign In</button>
        <button class="btn-nav-cta" id="btn-getunlimited">Get unlimited downloads</button>`;
      document.getElementById('btn-signin')?.addEventListener('click', () => Modals.open('modal-auth'));
      document.getElementById('btn-getunlimited')?.addEventListener('click', () => Modals.open('modal-subscribe'));
    }
  },
  async login(email, pw) {
    const rl = rateLimit('login', 5, 60000);
    if (!rl.ok) return { ok:false, error:rl.msg };
    if (!validateEmail(email)) return { ok:false, error:'Invalid email.' };
    const pv = validatePassword(pw); if (!pv.ok) return pv;
    try { await signIn({ email, password:pw }); return { ok:true }; }
    catch(e) { return { ok:false, error: e.message.toLowerCase().includes('invalid') ? 'Invalid email or password.' : e.message }; }
  },
  async register(name, email, pw, pw2) {
    const rl = rateLimit('register', 3, 60000);
    if (!rl.ok) return { ok:false, error:rl.msg };
    if (!name?.trim()) return { ok:false, error:'Full name is required.' };
    if (!validateEmail(email)) return { ok:false, error:'Invalid email.' };
    const pv = validatePassword(pw); if (!pv.ok) return pv;
    if (pw !== pw2) return { ok:false, error:'Passwords do not match.' };
    try { await signUp({ email, password:pw, fullName:name }); return { ok:true }; }
    catch(e) { return { ok:false, error: e.message.includes('already') ? 'Email already registered.' : e.message }; }
  },
  async logout() {
    await signOut();
    this.renderNav();
    Dashboard.close();
    toast('Signed out.', 'info');
  },
};

/* ══════════════════════════════════════════════════
   USER MENU DROPDOWN
══════════════════════════════════════════════════ */
const UI = {
  _el: null,
  showMenu() {
    this.closeMenu();
    const btn  = document.getElementById('user-menu-btn');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const p    = userProfile;
    const plan = p?.sub_tier || 'free';
    const badge = plan === 'pro'
      ? `<span style="background:linear-gradient(135deg,#8B0000,#ff4d4d);color:#fff;font-size:10px;font-weight:700;padding:2px 9px;border-radius:99px">★ Pro</span>`
      : `<span style="background:#f0ede8;color:#5a544d;font-size:10px;font-weight:700;padding:2px 9px;border-radius:99px">Free</span>`;

    const menu = document.createElement('div');
    menu.id = 'user-menu';
    menu.style.cssText = `position:fixed;top:${rect.bottom+6}px;right:${window.innerWidth-rect.right}px;
      background:rgba(255,255,255,0.97);backdrop-filter:blur(14px);
      border:1px solid rgba(255,255,255,0.45);border-radius:16px;
      box-shadow:0 12px 40px rgba(139,0,0,0.16);min-width:215px;z-index:600;overflow:hidden;
      animation:cardSlideIn .18s ease both`;
    menu.innerHTML = `
      <div style="padding:15px 16px;border-bottom:1px solid rgba(139,0,0,0.07)">
        <div style="font-weight:600;font-size:14px;color:#1a1714">${sanitizeText(p?.full_name||p?.email||'User')}</div>
        <div style="font-size:12px;color:#9a948e;margin-bottom:6px">${sanitizeText(currentUser?.email||p?.email||'')}</div>
        ${badge}
      </div>
      ${[
        { a:'dashboard', i:'⊞', t:'Dashboard' },
        { a:'profile',   i:'👤',t:'Profile' },
        { a:'downloads', i:'↓', t:'My Downloads' },
        ...(isAdmin() ? [{ a:'admin', i:'⚡', t:'Admin Panel' }] : []),
      ].map(item => `<button data-a="${item.a}" style="display:flex;align-items:center;gap:10px;width:100%;padding:10px 16px;font-size:13px;font-weight:500;color:#5a544d;cursor:pointer;border:none;background:none;font-family:inherit;transition:background .15s;text-align:left">
        <span style="font-size:14px;width:18px">${item.i}</span>${item.t}</button>`).join('')}
      <div style="height:1px;background:rgba(139,0,0,0.06);margin:3px 0"></div>
      <button data-a="logout" style="display:flex;align-items:center;gap:10px;width:100%;padding:10px 16px;font-size:13px;font-weight:500;color:#e53e3e;cursor:pointer;border:none;background:none;font-family:inherit;transition:background .15s">
        <span style="font-size:14px;width:18px">→</span>Sign Out</button>`;
    menu.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('mouseenter', () => btn.style.background = 'rgba(139,0,0,0.05)');
      btn.addEventListener('mouseleave', () => btn.style.background = '');
      btn.addEventListener('click', () => {
        this.closeMenu();
        const a = btn.dataset.a;
        if (a==='logout')    Auth.logout();
        else if (a==='admin')    Dashboard.open('admin');
        else if (a==='dashboard') Dashboard.open('overview');
        else if (a==='profile')   Dashboard.open('profile');
        else if (a==='downloads') Dashboard.open('downloads');
      });
    });
    document.body.appendChild(menu);
    this._el = menu;
    setTimeout(() => document.addEventListener('click', this._closeH = e => {
      if (!menu.contains(e.target) && e.target.id !== 'user-menu-btn') this.closeMenu();
    }), 60);
  },
  closeMenu() {
    this._el?.remove(); this._el = null;
    document.removeEventListener('click', this._closeH);
  },
};

/* ══════════════════════════════════════════════════
   CART BADGE
══════════════════════════════════════════════════ */
function updateCartBadge() {
  const el = document.getElementById('cart-count');
  if (!el) return;
  const count = getCartCount();
  el.textContent = count;
  el.style.display = count > 0 ? 'flex' : 'none';
  el.classList.add('bump');
  setTimeout(() => el.classList.remove('bump'), 320);
}

/* ══════════════════════════════════════════════════
   CATEGORIES
══════════════════════════════════════════════════ */
async function loadCategories() {
  const bar = document.getElementById('category-bar');
  if (!bar) return;
  let cats = [{ name:'All', slug:'all' }];
  try { cats = [{ name:'All', slug:'all' }, ...(await getCategories())]; } catch {}
  bar.innerHTML = cats.map(c =>
    `<button class="cat-pill${c.slug===State.category?' active':''}" data-slug="${c.slug}" data-cat="${c.name}">
      ${c.icon ? c.icon+' ' : ''}${c.name}</button>`
  ).join('');
  bar.querySelectorAll('.cat-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      State.category = btn.dataset.slug;
      State.page = 1;
      bar.querySelectorAll('.cat-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const sel = document.getElementById('search-cat-select');
      if (sel) sel.value = btn.dataset.cat;
      applyFilters();
    });
  });
}

/* ══════════════════════════════════════════════════
   SKELETON
══════════════════════════════════════════════════ */
function renderSkeletons(el, n = 8) {
  el.innerHTML = Array(n).fill(0).map(() => `
    <div class="product-card skeleton-card">
      <div class="card-img-wrap skeleton-box"></div>
      <div class="card-body">
        <div class="skeleton-line w-30 sm"></div>
        <div class="skeleton-line w-70"></div>
        <div class="skeleton-line w-50 sm"></div>
      </div>
    </div>`).join('');
}

/* ══════════════════════════════════════════════════
   PRODUCT GRID — NEW CARD DESIGN
   Card = image + category + title + hover overlay (3 btns)
   No ratings, no prices, no sales count
══════════════════════════════════════════════════ */
export async function applyFilters() {
  const grid = document.getElementById('product-grid');
  if (!grid) return;
  renderSkeletons(grid, 8);
  try {
    const result = await listProducts({
      category: State.category === 'all' ? '' : State.category,
      query:    State.query,
      sort:     State.sort,
      page:     State.page,
      limit:    12,
    });
    State.templates = result.products;
    State.total     = result.total;
  } catch(err) {
    console.error('[Nexus] Products error:', err);
    toast('Failed to load products.', 'error');
    State.templates = []; State.total = 0;
  }
  renderGrid();
}

function renderGrid() {
  const grid    = document.getElementById('product-grid');
  const countEl = document.getElementById('result-count');
  if (!grid) return;
  if (countEl) countEl.textContent = State.total;

  if (!State.templates.length) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-icon">◎</div><h3>No results found</h3><p>Try a different search or category.</p></div>`;
    renderPagination();
    return;
  }

  const viewClass = State.view === 'list' ? ' list-view' : '';
  grid.className  = `product-grid${viewClass}`;
  grid.id         = 'product-grid';

  grid.innerHTML = State.templates.map((p, i) => {
    const inCart    = isInCart(p.id);
    const imgSrc    = sanitizeText(p.thumbnail || p.preview_url || p.image || `https://picsum.photos/seed/${p.id}/600/390`);
    const title     = sanitizeText(p.title);
    const catName   = sanitizeText(p.category_name || p.category || '');
    const fallback  = `https://picsum.photos/seed/${p.id}/600/390`;

    return `<article class="product-card" data-id="${p.id}" style="--delay:${i*30}ms" role="listitem" tabindex="0" aria-label="${title}">
      <div class="card-img-wrap">
        <img src="${imgSrc}" alt="${title}" loading="lazy" class="card-img"
             onerror="this.src='${fallback}'" />
        ${p.badge ? `<span class="badge badge-${p.badge.toLowerCase().replace(/\s/g,'-')}">${p.badge}</span>` : ''}

        <!-- Hover action overlay -->
        <div class="card-overlay" aria-hidden="true">
          <div class="card-actions-row">
            <button class="card-action-btn btn-ca-preview" data-id="${p.id}" data-action="preview" title="Preview">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              <span>Preview</span>
            </button>
            <button class="card-action-btn btn-ca-cart${inCart?' in-cart':''}" data-id="${p.id}" data-action="cart" title="${inCart?'Already in cart':'Add to cart'}">
              ${inCart
                ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg><span>In Cart</span>`
                : `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg><span>Cart</span>`}
            </button>
            <button class="card-action-btn btn-ca-dl" data-id="${p.id}" data-price="${p.price}" data-title="${title}" data-action="download" title="${p.price>0?'Buy &amp; Download':'Download Free'}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>${p.price > 0 ? 'Buy' : 'Free'}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Card body: ONLY category + title -->
      <div class="card-body">
        <span class="card-category">${catName}</span>
        <h3 class="card-title">${title}</h3>
      </div>
    </article>`;
  }).join('');

  // Staggered entrance animation
  requestAnimationFrame(() =>
    grid.querySelectorAll('.product-card').forEach(c => c.classList.add('card-enter'))
  );

  // Keyboard accessibility
  grid.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPreview(card.dataset.id); }
    });
  });

  // Event delegation — single listener for all card actions
  // Remove old listener first
  const freshGrid = document.getElementById('product-grid');
  freshGrid.replaceWith(freshGrid.cloneNode(true));
  const g = document.getElementById('product-grid');

  g.addEventListener('click', async (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) {
      // Clicking anywhere else on the card → open preview
      const card = e.target.closest('.product-card');
      if (card) openPreview(card.dataset.id);
      return;
    }
    e.stopPropagation();
    const id     = actionBtn.dataset.id;
    const action = actionBtn.dataset.action;
    if (action === 'preview')  openPreview(id);
    else if (action === 'cart')     handleCart(id, actionBtn);
    else if (action === 'download') await handleDownloadFlow(id, actionBtn);
  });

  renderPagination();
}

function renderPagination() {
  const el = document.getElementById('pagination');
  if (!el) return;
  const pages = Math.ceil(State.total / 12);
  if (pages <= 1) { el.innerHTML = ''; return; }
  el.innerHTML = Array.from({ length: pages }, (_, i) => i + 1).map(p =>
    `<button class="page-btn${p===State.page?' active':''}" data-page="${p}">${p}</button>`
  ).join('');
  el.querySelectorAll('.page-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      State.page = parseInt(btn.dataset.page);
      applyFilters();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

/* ══════════════════════════════════════════════════
   CART HANDLER — deduplication
══════════════════════════════════════════════════ */
function handleCart(id, btn) {
  const result = addToCart(id);
  if (result.alreadyInCart) {
    toast('Already in cart!', 'info');
    return;
  }
  // Update button state
  btn.classList.add('in-cart');
  btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg><span>In Cart</span>`;
  updateCartBadge();
  toast('Added to cart!', 'success');
}

/* ══════════════════════════════════════════════════
   DOWNLOAD FLOW
   Free items → direct download
   Paid items → payment modal
   Admin → always free
══════════════════════════════════════════════════ */
const _dlInProgress = new Set();

async function handleDownloadFlow(productId, btn) {
  if (_dlInProgress.has(productId)) return; // prevent double-click
  _dlInProgress.add(productId);
  setTimeout(() => _dlInProgress.delete(productId), 4500);

  if (!currentUser) {
    sessionStorage.setItem('nx_pending_dl', productId);
    Modals.open('modal-auth');
    toast('Sign in to download.', 'info');
    _dlInProgress.delete(productId);
    return;
  }

  const product = State.templates.find(t => t.id === productId);
  if (!product) { _dlInProgress.delete(productId); return; }

  // Free product or admin or already purchased
  if (product.price === 0 || isAdmin()) {
    await _triggerDownload(productId, btn);
    _dlInProgress.delete(productId);
    return;
  }

  // Check if already paid for
  let owned = false;
  try { owned = await hasPurchased(productId); } catch {}
  if (owned) {
    await _triggerDownload(productId, btn);
    _dlInProgress.delete(productId);
    return;
  }

  // Pro subscriber — free access to everything
  if (isPro()) {
    await _triggerDownload(productId, btn);
    _dlInProgress.delete(productId);
    return;
  }

  // Must purchase — open payment modal
  _openPayModal(product);
  _dlInProgress.delete(productId);
}

async function _triggerDownload(productId, btn) {
  const origText = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spin"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg><span>…</span>`;
  }
  try {
    const { signedUrl, title } = await downloadProduct(productId);
    const a = document.createElement('a');
    a.href = signedUrl; a.download = title;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    if (signedUrl.startsWith('blob:')) URL.revokeObjectURL(signedUrl);
    toast('Download started!', 'success');
  } catch(e) {
    if (e.message?.includes('Sign in')) { Modals.open('modal-auth'); }
    else { toast(e.message || 'Download failed.', 'error'); }
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = origText; }
  }
}

function _openPayModal(product) {
  const titleEl = document.getElementById('pay-product-title');
  const priceEl = document.getElementById('pay-product-price');
  const descEl  = document.getElementById('pay-product-desc');
  const btn     = document.getElementById('btn-pay');
  if (titleEl) titleEl.textContent  = sanitizeText(product.title);
  if (priceEl) priceEl.textContent  = product.price > 0 ? `₹${Math.round(product.price * 83)}\u00A0(~$${product.price})` : 'Free';
  if (descEl)  descEl.textContent   = sanitizeText(product.category_name || product.category || '');
  if (btn) {
    btn.dataset.productId    = product.id;
    btn.dataset.productPrice = product.price;
    btn.dataset.productTitle = product.title;
  }
  Modals.open('modal-pay');
}

/* ══════════════════════════════════════════════════
   PREVIEW MODAL — FUNCTIONAL
══════════════════════════════════════════════════ */
export async function openPreview(id) {
  let t = State.templates.find(x => x.id === id);
  if (!t) { try { t = await getProduct(id); } catch {} }
  if (!t) { toast('Product not found.', 'error'); return; }

  const body = document.getElementById('preview-modal-body');
  if (!body) return;

  document.getElementById('preview-modal-title').textContent = sanitizeText(t.title);

  const imgSrc   = sanitizeText(t.preview_url || t.thumbnail || t.image || `https://picsum.photos/seed/${t.id}/1200/800`);
  const colors   = t.colors || ['#8B0000','#1a1714','#ffffff','#ffe5e5'];
  const inCart   = isInCart(t.id);
  const price    = t.price > 0 ? `₹${Math.round(t.price*83)} (~$${t.price})` : 'Free';

  body.innerHTML = `
    <div class="preview-modal-inner">

      <!-- Left: image/iframe viewer -->
      <div class="preview-frame-wrap" id="preview-frame">
        <img id="preview-img"
          src="${imgSrc}"
          alt="${sanitizeText(t.title)}"
          onerror="this.src='https://picsum.photos/seed/${t.id}/1200/800'" />
        <div class="preview-zoom-controls">
          <button class="preview-btn" id="pz-out" title="Zoom out">−</button>
          <button class="preview-btn" id="pz-reset" title="Reset">⊙</button>
          <button class="preview-btn" id="pz-in" title="Zoom in">+</button>
          <button class="preview-btn" id="pz-fs" title="Fullscreen">⛶</button>
        </div>
      </div>

      <!-- Right: details + actions -->
      <div class="preview-side">

        <div>
          <span class="preview-cat">${sanitizeText(t.category_name||t.category||'')}</span>
          <h2 class="preview-title">${sanitizeText(t.title)}</h2>
          <p class="preview-desc" style="margin-top:8px">${sanitizeText((t.description||'').slice(0,200))}…</p>
        </div>

        <div class="preview-meta">
          <div class="preview-meta-row">
            <span class="preview-meta-label">Seller</span>
            <span class="preview-meta-val">${sanitizeText(t.seller_name||'—')}</span>
          </div>
          <div class="preview-meta-row">
            <span class="preview-meta-label">File Type</span>
            <span class="preview-meta-val">${sanitizeText(t.file_type||'—')}</span>
          </div>
          <div class="preview-meta-row">
            <span class="preview-meta-label">File Size</span>
            <span class="preview-meta-val">${sanitizeText(t.file_size||'—')}</span>
          </div>
          <div class="preview-meta-row">
            <span class="preview-meta-label">Compatible</span>
            <span class="preview-meta-val">${sanitizeText(t.compatible||'Universal')}</span>
          </div>
          <div class="preview-meta-row">
            <span class="preview-meta-label">Updated</span>
            <span class="preview-meta-val">${t.updated_at ? new Date(t.updated_at).toLocaleDateString('en-IN',{year:'numeric',month:'short',day:'numeric'}) : '—'}</span>
          </div>
        </div>

        ${t.features?.length ? `
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#9a948e;margin-bottom:8px">What's included</div>
            <ul style="display:flex;flex-direction:column;gap:5px">
              ${t.features.map(f => `<li style="display:flex;align-items:center;gap:7px;font-size:12.5px;color:#5a544d">
                <span style="color:#8B0000;font-weight:700;font-size:13px">✓</span>${sanitizeText(f)}</li>`).join('')}
            </ul>
          </div>` : ''}

        <div>
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#9a948e;margin-bottom:8px">Color Palette</div>
          <div class="preview-swatches" id="pv-swatches">
            ${colors.map((c,i) => `<div class="color-swatch${i===0?' active':''}" style="background:${c}" data-color="${c}" title="${c}"></div>`).join('')}
          </div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:9px">
            <label style="font-size:11.5px;color:#9a948e">Custom tint:</label>
            <input type="color" id="pv-custom-color" value="${colors[0]}" style="width:32px;height:26px;padding:2px;border:1.5px solid #e4e0da;border-radius:4px;cursor:pointer" />
          </div>
        </div>

        <div class="preview-price-box">
          <div class="preview-price-big">${price}</div>
          <div class="preview-price-note">${t.price > 0 ? 'One-time · Lifetime access · Commercial license' : 'Free forever · Commercial license'}</div>
        </div>

        <div class="preview-actions">
          <button class="btn-preview-buy" id="pv-btn-buy">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            ${t.price > 0 ? `Buy & Download` : 'Download Free'}
          </button>
          <button class="btn-preview-cart${inCart?' in-cart':''}" id="pv-btn-cart">
            ${inCart ? '✓ In Cart' : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg> Add to Cart`}
          </button>
          <div style="display:flex;gap:7px">
            <button class="btn-preview-secondary" id="pv-btn-snippet" style="flex:1">
              &lt;/&gt; Copy Snippet
            </button>
            <button class="btn-preview-secondary" id="pv-btn-png" style="flex:1">
              🖼 Export PNG
            </button>
          </div>
        </div>

      </div>
    </div>`;

  // Zoom controls
  let zoom = 1;
  const img = document.getElementById('preview-img');
  document.getElementById('pz-in').onclick    = () => { zoom = Math.min(3, zoom+.3); img.style.transform = `scale(${zoom})`; };
  document.getElementById('pz-out').onclick   = () => { zoom = Math.max(.5, zoom-.3); img.style.transform = `scale(${zoom})`; };
  document.getElementById('pz-reset').onclick = () => { zoom=1; img.style.transform='scale(1)'; img.style.filter=''; };
  document.getElementById('pz-fs').onclick    = () => document.getElementById('preview-frame')?.requestFullscreen?.();

  // Color tint
  document.getElementById('pv-swatches').addEventListener('click', e => {
    const sw = e.target.closest('.color-swatch');
    if (!sw) return;
    document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    _tintImg(sw.dataset.color);
    document.getElementById('pv-custom-color').value = sw.dataset.color;
  });
  document.getElementById('pv-custom-color').addEventListener('input', e => _tintImg(e.target.value));

  // Buy
  document.getElementById('pv-btn-buy').onclick = () => {
    Modals.close('modal-preview');
    setTimeout(() => handleDownloadFlow(t.id, null), 100);
  };

  // Cart
  document.getElementById('pv-btn-cart').onclick = function() {
    if (isInCart(t.id)) { toast('Already in cart!', 'info'); return; }
    addToCart(t.id);
    updateCartBadge();
    toast('Added to cart!', 'success');
    this.className = 'btn-preview-cart in-cart';
    this.textContent = '✓ In Cart';
  };

  // Snippet
  document.getElementById('pv-btn-snippet').onclick = () => _copySnippet(t);

  // PNG
  document.getElementById('pv-btn-png').onclick = () => _exportPNG(t);

  Modals.open('modal-preview');
}

function _tintImg(hex) {
  const img = document.getElementById('preview-img');
  if (!img) return;
  const r=parseInt(hex.slice(1,3),16)/255, g=parseInt(hex.slice(3,5),16)/255, b=parseInt(hex.slice(5,7),16)/255;
  const max=Math.max(r,g,b), d=max-Math.min(r,g,b);
  let h=0;
  if (d) {
    if (max===r) h=((g-b)/d+(g<b?6:0))*60;
    else if (max===g) h=((b-r)/d+2)*60;
    else h=((r-g)/d+4)*60;
  }
  img.style.filter = `hue-rotate(${Math.round(h)}deg) saturate(1.25)`;
}

function _exportPNG(t) {
  const c = document.createElement('canvas');
  c.width = 900; c.height = 562;
  const ctx = c.getContext('2d');
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.drawImage(img, 0, 0, 900, 562);
    ctx.fillStyle = 'rgba(139,0,0,0.1)'; ctx.fillRect(0,0,900,562);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 28px Georgia,serif';
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 8;
    ctx.fillText(sanitizeText(t.title), 24, 536);
    c.toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = sanitizeText(t.title).replace(/\s+/g,'-').toLowerCase()+'.png';
      a.click(); URL.revokeObjectURL(a.href);
      toast('PNG exported!', 'success');
    });
  };
  img.onerror = () => {
    const g=ctx.createLinearGradient(0,0,900,562); g.addColorStop(0,'#8B0000'); g.addColorStop(1,'#1a0000');
    ctx.fillStyle=g; ctx.fillRect(0,0,900,562);
    ctx.fillStyle='#fff'; ctx.font='bold 32px Georgia,serif';
    ctx.fillText(sanitizeText(t.title), 40, 281);
    c.toBlob(blob => {
      const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=sanitizeText(t.title).replace(/\s+/g,'-').toLowerCase()+'.png'; a.click();
      toast('PNG exported!', 'success');
    });
  };
  img.src = t.preview_url || t.thumbnail || t.image || '';
}

function _copySnippet(t) {
  const s = `<!-- Nexus Market: ${sanitizeText(t.title)} -->\n<div class="nx-card" style="font-family:Inter,sans-serif;max-width:300px;border:1px solid #ffe5e5;border-radius:14px;overflow:hidden;box-shadow:0 4px 20px rgba(139,0,0,0.08)">\n  <img src="${t.thumbnail||''}" alt="${sanitizeText(t.title)}" style="width:100%;aspect-ratio:16/10;object-fit:cover"/>\n  <div style="padding:14px 16px">\n    <span style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#8B0000">${sanitizeText(t.category_name||'')}</span>\n    <h3 style="font-size:15px;margin:5px 0 10px;font-weight:600;color:#1a1714">${sanitizeText(t.title)}</h3>\n    <a href="#" style="display:block;text-align:center;padding:9px;background:#8B0000;color:#fff;border-radius:8px;font-size:13px;font-weight:600">Get Template</a>\n  </div>\n</div>`;
  navigator.clipboard?.writeText(s)
    .then(() => toast('HTML snippet copied!', 'success'))
    .catch(() => {
      const ta = document.createElement('textarea'); ta.value=s; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      toast('Snippet copied!', 'success');
    });
}

/* ══════════════════════════════════════════════════
   SEARCH
══════════════════════════════════════════════════ */
function initSearch() {
  const input = document.getElementById('search-input');
  const clear = document.getElementById('search-clear');
  const sel   = document.getElementById('search-cat-select');
  if (!input) return;

  let timer;
  input.addEventListener('input', () => {
    const hasVal = !!input.value;
    if (clear) { clear.style.opacity = hasVal ? '1' : '0'; clear.style.pointerEvents = hasVal ? 'auto' : 'none'; }
    clearTimeout(timer);
    timer = setTimeout(() => { State.query = input.value; State.page = 1; applyFilters(); }, 280);
  });

  clear?.addEventListener('click', () => {
    input.value = ''; State.query = '';
    clear.style.opacity = '0'; clear.style.pointerEvents = 'none';
    applyFilters(); input.focus();
  });

  sel?.addEventListener('change', function() {
    const map = {'All':'all','UI Kits':'ui-kits','Templates':'templates','WordPress':'wordpress','Fonts':'fonts','Icons':'icons','Graphics':'graphics','Motion Graphics':'motion-graphics','Audio':'audio','Photography':'photography'};
    State.category = map[this.value] || 'all';
    State.page = 1;
    const pill = document.querySelector(`.cat-pill[data-cat="${this.value}"]`);
    if (pill) { document.querySelectorAll('.cat-pill').forEach(p=>p.classList.remove('active')); pill.classList.add('active'); }
    applyFilters();
  });
}

/* ══════════════════════════════════════════════════
   SORT / VIEW
══════════════════════════════════════════════════ */
function initSortView() {
  document.getElementById('sort-select')?.addEventListener('change', function() {
    State.sort = this.value; State.page = 1; applyFilters();
  });
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      State.view = btn.dataset.view;
      renderGrid();
    });
  });
}

/* ══════════════════════════════════════════════════
   CATEGORY NAV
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
  document.addEventListener('click', e => {
    if (!e.target.closest('.site-header')) catNav?.classList.remove('mob-open');
  });
}

/* ══════════════════════════════════════════════════
   MODALS
══════════════════════════════════════════════════ */
function initModals() {
  document.querySelectorAll('.modal-overlay').forEach(ov => {
    ov.addEventListener('click', e => { if (e.target === ov) Modals.close(ov.id); });
  });
  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => { const ov = btn.closest('.modal-overlay'); if (ov) Modals.close(ov.id); });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') Modals.closeAll(); });
}

/* ══════════════════════════════════════════════════
   AUTH MODAL
══════════════════════════════════════════════════ */
function initAuthModal() {
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.auth-pane').forEach(p => p.style.display = 'none');
      document.querySelector(`.auth-pane[data-pane="${tab.dataset.tab}"]`).style.display = 'block';
    });
  });

  document.getElementById('btn-login')?.addEventListener('click', async () => {
    const email = document.getElementById('login-email').value.trim();
    const pw    = document.getElementById('login-password').value;
    const err   = document.getElementById('login-error');
    const result = await Auth.login(email, pw);
    if (!result.ok) { err.textContent = result.error || result.msg || 'Login failed.'; return; }
    err.textContent = '';
    Modals.close('modal-auth');
    toast(`Welcome back!`, 'success');
    Auth.renderNav();
    // Resume pending download
    const pendingDl = sessionStorage.getItem('nx_pending_dl');
    if (pendingDl) { sessionStorage.removeItem('nx_pending_dl'); setTimeout(() => handleDownloadFlow(pendingDl, null), 500); }
    const pendingPurchase = sessionStorage.getItem('nx_pending_purchase');
    if (pendingPurchase) { sessionStorage.removeItem('nx_pending_purchase'); setTimeout(() => { try { _openPayModal(JSON.parse(pendingPurchase)); } catch {} }, 500); }
  });

  document.getElementById('btn-register')?.addEventListener('click', async () => {
    const name  = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const pw    = document.getElementById('reg-password').value;
    const pw2   = document.getElementById('reg-password2').value;
    const err   = document.getElementById('reg-error');
    const result = await Auth.register(name, email, pw, pw2);
    if (!result.ok) { err.textContent = result.error || result.msg || 'Failed.'; return; }
    err.textContent = '';
    Modals.close('modal-auth');
    Auth.renderNav();
    toast(IS_CONFIGURED ? 'Account created! Check your email.' : `Welcome, ${name}! 🎉`, 'success');
  });

  document.getElementById('btn-google')?.addEventListener('click', async () => {
    try { await signInWithGoogle(); }
    catch(e) { toast(e.message, 'error'); }
  });
}

/* ══════════════════════════════════════════════════
   PAYMENT MODAL
══════════════════════════════════════════════════ */
function initPayModal() {
  document.getElementById('btn-pay')?.addEventListener('click', async () => {
    const btn   = document.getElementById('btn-pay');
    const id    = btn.dataset.productId;
    const price = parseFloat(btn.dataset.productPrice);
    const title = btn.dataset.productTitle;
    const errEl = document.getElementById('pay-error');
    const orig  = btn.innerHTML;
    btn.innerHTML = '<span style="display:inline-flex;align-items:center;gap:7px"><svg class="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>Processing…</span>';
    btn.disabled = true;
    if (errEl) errEl.style.display = 'none';

    await smartPurchase({ id, price, title },
      () => {
        btn.innerHTML = orig; btn.disabled = false;
        Modals.close('modal-pay');
        toast('Payment successful! Preparing download…', 'success');
        setTimeout(() => _triggerDownload(id, null), 800);
      },
      msg => {
        btn.innerHTML = orig; btn.disabled = false;
        if (errEl) { errEl.textContent = msg; errEl.style.display = 'block'; }
        else toast(msg, 'error');
      }
    );
  });
}

/* ══════════════════════════════════════════════════
   SUBSCRIBE MODAL
══════════════════════════════════════════════════ */
function initSubscribeModal() {
  const body = document.getElementById('subscribe-modal-body');
  if (!body) return;

  body.innerHTML = `
    <p style="font-size:13.5px;color:#5a544d;margin-bottom:18px">
      Unlock unlimited downloads, upload &amp; sell templates, AI tools, and lifetime commercial license.
    </p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px">
      <div class="plan-card" data-plan="free" style="cursor:pointer">
        <div class="plan-name" style="font-size:14px;font-weight:700;margin-bottom:8px">Free</div>
        <div style="font-family:var(--font-d);font-size:1.9rem;color:#1a1714;line-height:1;margin-bottom:10px">$0 <span style="font-size:13px;font-weight:400;color:#9a948e">forever</span></div>
        <ul style="list-style:none;display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:#5a544d">
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#8B0000;font-weight:700">✓</span> 3 downloads/month</li>
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#8B0000;font-weight:700">✓</span> Browse all assets</li>
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#ccc">✗</span> Upload &amp; sell</li>
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#ccc">✗</span> Unlimited downloads</li>
        </ul>
      </div>
      <div class="plan-card selected" data-plan="pro" style="cursor:pointer;position:relative">
        <div style="position:absolute;top:-11px;left:50%;transform:translateX(-50%);background:#8B0000;color:#fff;font-size:10px;font-weight:700;padding:2px 12px;border-radius:99px;white-space:nowrap">Most Popular</div>
        <div class="plan-name" style="font-size:14px;font-weight:700;margin-bottom:8px;color:#8B0000">Pro ★</div>
        <div style="font-family:var(--font-d);font-size:1.9rem;color:#1a1714;line-height:1;margin-bottom:10px">
          ₹1,375 <span style="font-size:13px;font-weight:400;color:#9a948e">/month<br><span style="font-size:11px">~$16.50</span></span>
        </div>
        <ul style="list-style:none;display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:#5a544d">
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#8B0000;font-weight:700">✓</span> Unlimited downloads</li>
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#8B0000;font-weight:700">✓</span> Upload &amp; sell templates</li>
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#8B0000;font-weight:700">✓</span> AI Tools</li>
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#8B0000;font-weight:700">✓</span> Commercial license</li>
          <li style="display:flex;align-items:center;gap:6px"><span style="color:#8B0000;font-weight:700">✓</span> Priority support</li>
        </ul>
      </div>
    </div>
    <button id="btn-sub-pay" style="display:block;width:100%;padding:14px;background:#8B0000;color:#fff;border:none;border-radius:10px;font-size:14px;font-weight:700;cursor:pointer;transition:all .3s;margin-bottom:8px">
      ${IS_CONFIGURED ? '🔒 Subscribe via Razorpay (UPI/Card/Netbanking)' : '🚀 Activate Pro (Demo)'}
    </button>
    <p style="font-size:11.5px;color:#9a948e;text-align:center;margin-bottom:10px">
      ${IS_CONFIGURED ? 'UPI · Cards · Netbanking · Wallets · Cancel anytime' : 'Demo mode — no real payment'}
    </p>
    <div id="sub-err" style="font-size:12px;color:#e53e3e;display:none;text-align:center"></div>`;

  body.querySelectorAll('.plan-card').forEach(c => {
    c.addEventListener('click', () => { body.querySelectorAll('.plan-card').forEach(x => x.classList.remove('selected')); c.classList.add('selected'); });
  });

  document.getElementById('btn-sub-pay')?.addEventListener('click', async () => {
    if (!currentUser) { Modals.close('modal-subscribe'); Modals.open('modal-auth'); return; }
    const plan  = body.querySelector('.plan-card.selected')?.dataset.plan;
    if (plan === 'free') { Modals.close('modal-subscribe'); toast('You are on the Free plan.', 'info'); return; }
    const btn   = document.getElementById('btn-sub-pay');
    const errEl = document.getElementById('sub-err');
    const orig  = btn.innerHTML;
    btn.innerHTML = '<span style="display:inline-flex;align-items:center;gap:8px"><svg class="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>Processing…</span>';
    btn.disabled = true;
    await smartSubscribe(
      async () => {
        btn.innerHTML = orig; btn.disabled = false;
        Modals.close('modal-subscribe');
        toast('🎉 Pro activated! You can now upload & download unlimited assets.', 'success');
        Auth.renderNav();
        // Update profile in UI
        await initAuth(() => {}); // re-fetch profile
      },
      msg => {
        btn.innerHTML = orig; btn.disabled = false;
        errEl.textContent = msg; errEl.style.display = 'block';
      }
    );
  });
}

/* ══════════════════════════════════════════════════
   DASHBOARD
══════════════════════════════════════════════════ */
const Dashboard = {
  open(panel = 'overview') {
    if (!currentUser) { Modals.open('modal-auth'); return; }
    const dash = document.getElementById('dashboard-page');
    const main = document.getElementById('main-content');
    if (!dash || !main) return;
    main.style.display = 'none'; dash.style.display = 'block';
    document.getElementById('admin-nav-item').style.display = isAdmin() ? '' : 'none';
    this.switchPanel(panel);
    window.scrollTo({ top: 0 });
  },
  close() {
    const dash = document.getElementById('dashboard-page');
    const main = document.getElementById('main-content');
    if (dash) dash.style.display = 'none';
    if (main) main.style.display = '';
  },
  switchPanel(name) {
    document.querySelectorAll('.dash-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.dash-nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById(`dash-${name}`)?.classList.add('active');
    document.querySelector(`.dash-nav-item[data-panel="${name}"]`)?.classList.add('active');
    this._render(name);
  },
  _render(name) {
    if (name==='overview')  this._overview();
    if (name==='downloads') this._downloads();
    if (name==='uploads')   this._uploads();
    if (name==='profile')   this._profile();
    if (name==='admin')     this._admin();
  },

  async _overview() {
    const u   = userProfile;
    const plan = u?.sub_tier || 'free';
    const badge = plan==='pro'
      ? `<span class="plan-badge pro">★ Pro</span>`
      : `<span class="plan-badge free">Free</span>`;
    let recentHtml = '<p style="color:#9a948e;font-size:13px">No downloads yet.</p>';
    try {
      const orders = await getOrderHistory(5);
      if (orders.length) recentHtml = `<table class="dl-table"><thead><tr><th>Template</th><th>Date</th></tr></thead><tbody>${
        orders.map(o=>`<tr><td>${sanitizeText(o.products_with_details?.title||'—')}</td><td>${new Date(o.created_at||o.date).toLocaleDateString('en-IN')}</td></tr>`).join('')
      }</tbody></table>`;
    } catch {}

    document.getElementById('dash-overview').innerHTML = `
      <h1 class="panel-title">Welcome back, ${sanitizeText(u?.full_name||'Creator')} 👋</h1>
      <div class="overview-grid">
        <div class="ov-card green"><div class="ov-card-val">${u?.downloads_this_month||0}</div><div class="ov-card-label">Downloads this month</div></div>
        <div class="ov-card"><div class="ov-card-val">${plan==='pro'?'∞':Math.max(0,3-(u?.downloads_this_month||0))}</div><div class="ov-card-label">Remaining</div></div>
        <div class="ov-card amber"><div class="ov-card-val">₹${parseFloat(u?.wallet_balance||0).toFixed(0)}</div><div class="ov-card-label">Wallet</div></div>
        <div class="ov-card"><div class="ov-card-val">${plan==='pro'?'Pro':'Free'}</div><div class="ov-card-label">Plan</div></div>
      </div>
      <div class="dash-section">
        <h3>Current Plan</h3>
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
          ${badge}
          <span style="font-size:13px;color:#5a544d">${plan==='pro'?'Unlimited downloads + Upload & Sell':'3 downloads/month · Cannot upload templates'}</span>
          ${plan!=='pro' ? `<button style="padding:8px 16px;background:#8B0000;color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer" onclick="Modals.open('modal-subscribe')">Upgrade to Pro →</button>` : ''}
        </div>
      </div>
      <div class="dash-section"><h3>Recent Downloads</h3>${recentHtml}</div>`;
  },

  async _downloads() {
    let html = '<p style="color:#9a948e;font-size:13px">No purchases yet.</p>';
    try {
      const orders = await getOrderHistory(100);
      if (orders.length) html = `<table class="dl-table"><thead><tr><th>Template</th><th>Category</th><th>Date</th><th></th></tr></thead><tbody>${
        orders.map(o=>`<tr>
          <td>${sanitizeText(o.products_with_details?.title||'—')}</td>
          <td style="font-size:12px;color:#8B0000">${sanitizeText(o.products_with_details?.category_name||'—')}</td>
          <td>${new Date(o.created_at||o.date).toLocaleDateString('en-IN')}</td>
          <td><button style="padding:4px 10px;border:1px solid rgba(139,0,0,0.2);border-radius:6px;font-size:12px;color:#8B0000;font-weight:600;cursor:pointer;background:none" onclick="window._dl('${o.product_id}')">↓ Download</button></td>
        </tr>`).join('')
      }</tbody></table>`;
    } catch {}
    document.getElementById('dash-downloads').innerHTML = `<h1 class="panel-title">My Downloads</h1><div class="dash-section"><h3>Purchase History</h3>${html}</div>`;
    window._dl = id => _triggerDownload(id, null);
  },

  _uploads() {
    // Pro/Admin gate
    if (!canUpload()) {
      document.getElementById('dash-uploads').innerHTML = `
        <h1 class="panel-title">Upload &amp; Sell</h1>
        <div class="dash-section" style="text-align:center;padding:40px 20px">
          <div style="font-size:2.5rem;margin-bottom:16px">🔒</div>
          <h3 style="font-size:1.1rem;color:#1a1714;margin-bottom:8px">Pro Plan Required</h3>
          <p style="font-size:13.5px;color:#5a544d;margin-bottom:18px">Upgrade to Pro to upload and sell your templates on Nexus Market.</p>
          <button style="padding:12px 28px;background:#8B0000;color:#fff;border:none;border-radius:10px;font-size:14px;font-weight:700;cursor:pointer" onclick="Dashboard.close();Modals.open('modal-subscribe')">Upgrade to Pro →</button>
        </div>`;
      return;
    }
    _renderUploadsPanel();
    this._loadMyUploads();
  },

  async _loadMyUploads() {
    const el = document.getElementById('my-uploads-list');
    if (!el) return;
    try {
      const products = await getMyProducts();
      el.innerHTML = products.length
        ? `<table class="dl-table"><thead><tr><th>Title</th><th>Category</th><th>Price</th><th>Status</th></tr></thead><tbody>${
            products.map(p=>`<tr>
              <td>${sanitizeText(p.title)}</td>
              <td>${sanitizeText(p.category_name||p.category||'—')}</td>
              <td>$${p.price}</td>
              <td><span class="status-pill status-${p.status}">${p.status}</span></td>
            </tr>`).join('')
          }</tbody></table>`
        : '<p style="color:#9a948e;font-size:13px">No uploads yet.</p>';
    } catch {}
  },

  _profile() {
    const u = userProfile;
    document.getElementById('dash-profile').innerHTML = `
      <h1 class="panel-title">Profile</h1>
      <div class="dash-section">
        <h3>Personal Information</h3>
        <div class="profile-avatar-row">
          <img id="prof-av" src="${sanitizeText(u?.avatar_url||'https://ui-avatars.com/api/?name=U&background=8B0000&color=fff')}" class="profile-avatar" alt="Avatar"/>
          <div>
            <button class="btn-change-avatar" id="btn-chg-av">Change Photo</button>
            <input type="file" id="av-input" accept="image/*" style="display:none"/>
            <p style="font-size:11.5px;color:#9a948e;margin-top:4px">JPG / PNG, max 2MB</p>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div class="form-group"><label>Full Name</label><input type="text" id="pn" value="${sanitizeText(u?.full_name||'')}"/></div>
          <div class="form-group"><label>Email</label><input type="email" id="pe" value="${sanitizeText(u?.email||'')}"/></div>
          <div class="form-group" style="grid-column:1/-1"><label>Bio</label><textarea id="pb" rows="2" style="width:100%;padding:9px 13px;border:1.5px solid rgba(139,0,0,0.15);border-radius:8px;font-size:14px;font-family:inherit;resize:none;outline:none">${sanitizeText(u?.bio||'')}</textarea></div>
        </div>
        <div id="prf-msg" style="font-size:13px;margin-top:5px"></div>
        <button id="btn-save-prf" style="margin-top:10px;padding:9px 20px;background:#8B0000;color:#fff;border:none;border-radius:8px;font-size:13.5px;font-weight:600;cursor:pointer">Save Changes</button>
      </div>
      <div class="dash-section">
        <h3>Session</h3>
        <button id="btn-so" style="padding:8px 16px;border:1.5px solid rgba(229,62,62,0.3);border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;background:transparent;color:#e53e3e;transition:all .3s">Sign Out</button>
      </div>`;

    document.getElementById('btn-save-prf').onclick = async () => {
      try {
        await updateProfile({ full_name: document.getElementById('pn').value.trim(), bio: document.getElementById('pb').value.trim() });
        const m = document.getElementById('prf-msg');
        m.textContent='✓ Saved!'; m.style.color='#065f46';
        toast('Profile updated!', 'success');
      } catch(e) { const m=document.getElementById('prf-msg'); m.textContent=e.message; m.style.color='#e53e3e'; }
    };
    document.getElementById('btn-chg-av').onclick = () => document.getElementById('av-input').click();
    document.getElementById('av-input').onchange = function() {
      if (!this.files[0]) return;
      const reader = new FileReader();
      reader.onload = async e => {
        document.getElementById('prof-av').src = e.target.result;
        try { await updateProfile({ avatar_url: e.target.result }); Auth.renderNav(); toast('Avatar updated!','success'); }
        catch(err) { toast(err.message,'error'); }
      };
      reader.readAsDataURL(this.files[0]);
    };
    document.getElementById('btn-so').onclick = async () => { await Auth.logout(); this.close(); };
  },

  async _admin() {
    if (!isAdmin()) { document.getElementById('dash-admin').innerHTML='<h1 class="panel-title">Access Denied</h1>'; return; }
    const el = document.getElementById('dash-admin');
    el.innerHTML = `<h1 class="panel-title">Admin Panel</h1>
      <div class="overview-grid" id="adm-stats"></div>
      <div class="dash-section"><h3>Pending Reviews</h3><div id="adm-pending"><p style="color:#9a948e;font-size:13px">Loading…</p></div></div>
      <div class="dash-section"><h3>All Users</h3><div id="adm-users"><p style="color:#9a948e;font-size:13px">Loading…</p></div></div>`;

    try {
      const s = await getAdminStats();
      document.getElementById('adm-stats').innerHTML = `
        <div class="ov-card green"><div class="ov-card-val">${s?.total_users||0}</div><div class="ov-card-label">Users</div></div>
        <div class="ov-card"><div class="ov-card-val">${s?.pro_subscribers||0}</div><div class="ov-card-label">Pro</div></div>
        <div class="ov-card amber"><div class="ov-card-val">${s?.pending_products||0}</div><div class="ov-card-label">Pending</div></div>
        <div class="ov-card"><div class="ov-card-val">₹${parseFloat(s?.total_revenue||0).toFixed(0)}</div><div class="ov-card-label">Revenue</div></div>`;
    } catch {}

    try {
      const pending = await getPendingProducts();
      document.getElementById('adm-pending').innerHTML = pending.length
        ? `<table class="moderate-table"><thead><tr><th>Title</th><th>Seller</th><th>Cat.</th><th>Actions</th></tr></thead><tbody>${
            pending.map(p=>`<tr>
              <td>${sanitizeText(p.title)}</td>
              <td>${sanitizeText(p.seller_name||'—')}</td>
              <td>${sanitizeText(p.category_name||p.category||'—')}</td>
              <td style="display:flex;gap:6px">
                <button class="btn-approve" onclick="window._mod('${p.id}','approved')">Approve</button>
                <button class="btn-reject"  onclick="window._mod('${p.id}','rejected')">Reject</button>
              </td>
            </tr>`).join('')
          }</tbody></table>`
        : '<p style="color:#9a948e;font-size:13px">No pending submissions.</p>';
    } catch {}

    try {
      const users = await getAllUsers(100);
      document.getElementById('adm-users').innerHTML = `<table class="dl-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Plan</th></tr></thead><tbody>${
        users.map(u=>`<tr>
          <td>${sanitizeText(u.full_name||u.name||'—')}</td>
          <td style="font-size:12px;color:#9a948e">${sanitizeText(u.email)}</td>
          <td><span class="status-pill ${u.role==='admin'?'status-approved':'status-pending'}">${u.role||'buyer'}</span></td>
          <td><span class="plan-badge ${u.sub_tier||'free'}">${u.sub_tier||'free'}</span></td>
        </tr>`).join('')
      }</tbody></table>`;
    } catch {}

    window._mod = async (id, status) => {
      try {
        await moderateProduct(id, status);
        toast(`Template ${status}! ${status === 'approved' ? 'It is now live on the marketplace.' : ''}`, status === 'approved' ? 'success' : 'error');
        this._admin();
        // Refresh marketplace grid so approved product appears immediately
        if (status === 'approved') {
          try { await applyFilters(); } catch {}
        }
      }
      catch(e) { toast(e.message,'error'); }
    };
  },
};

function _renderUploadsPanel() {
  document.getElementById('dash-uploads').innerHTML = `
    <h1 class="panel-title">Upload &amp; Sell</h1>
    <div class="dash-section">
      <h3>Submit New Template</h3>
      <p style="font-size:12.5px;color:#5a544d;margin-bottom:16px">Your template will be reviewed by our team. <strong>${isAdmin() ? 'As admin, your submissions are auto-approved.' : 'Approval typically takes 24–48 hours.'}</strong></p>
      <div class="upload-zone" id="upload-zone">
        <input type="file" id="uf-input" multiple accept=".zip,.html,.css,.js,.figma,.sketch,.otf,.ttf,.woff2,.png,.jpg,.jpeg"/>
        <div class="upload-icon">📁</div>
        <h4>Drag &amp; drop files here</h4>
        <p>ZIP, HTML, Figma, fonts, images · Max 100MB each</p>
        <button style="margin-top:12px;padding:9px 20px;background:#8B0000;color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer" onclick="document.getElementById('uf-input').click()">Browse Files</button>
      </div>
      <div id="uf-thumbs" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px"></div>
      <div id="uf-form" style="display:none;margin-top:18px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
          <div class="form-group"><label>Title *</label><input type="text" id="uf-title" placeholder="e.g. Minimal SaaS Dashboard"/></div>
          <div class="form-group"><label>Category *</label>
            <select id="uf-cat">
              <option value="">Select…</option>
              ${['UI Kits','Templates','WordPress','Fonts','Icons','Graphics','Motion Graphics','Audio','Photography'].map((c,i)=>`<option value="${i+1}">${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Price (USD)</label><input type="number" id="uf-price" min="0" step="0.01" placeholder="0 = Free"/></div>
          <div class="form-group"><label>Tags</label><input type="text" id="uf-tags" placeholder="figma, ui, dashboard"/></div>
        </div>
        <div class="form-group"><label>Description *</label><textarea id="uf-desc" rows="3" placeholder="Describe your template in detail…" style="width:100%;padding:10px 14px;border:1.5px solid rgba(139,0,0,0.15);border-radius:8px;font-size:14px;font-family:inherit;resize:vertical;outline:none"></textarea></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:2px">
          <div class="form-group"><label>Compatible With</label><input type="text" id="uf-compat" placeholder="Figma 2024+"/></div>
          <div class="form-group"><label>Demo URL</label><input type="url" id="uf-demo" placeholder="https://…"/></div>
        </div>
        <div class="upload-progress"><div class="upload-progress-bar" id="uf-prog" style="width:0%"></div></div>
        <div id="uf-err" style="font-size:12px;color:#e53e3e;margin-top:6px;display:none"></div>
        <button id="btn-uf-submit" style="margin-top:14px;padding:11px 24px;background:#8B0000;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">Submit for Review</button>
      </div>
    </div>
    <div class="dash-section"><h3>My Submissions</h3><div id="my-uploads-list"><p style="color:#9a948e;font-size:13px">Loading…</p></div></div>`;

  let files = [];
  const zone  = document.getElementById('upload-zone');
  const input = document.getElementById('uf-input');
  const thumbs = document.getElementById('uf-thumbs');
  const form  = document.getElementById('uf-form');

  const handleFiles = fs => {
    files = fs;
    thumbs.innerHTML = fs.map((f,i) => {
      const src = f.type.startsWith('image/') ? URL.createObjectURL(f) : `https://picsum.photos/seed/${i+20}/120/80`;
      return `<div style="width:100px;height:70px;border-radius:8px;overflow:hidden;border:1px solid rgba(139,0,0,0.15);flex-shrink:0"><img src="${src}" style="width:100%;height:100%;object-fit:cover" alt="${sanitizeText(f.name)}"/></div>`;
    }).join('');
    if (fs[0] && !document.getElementById('uf-title').value) {
      document.getElementById('uf-title').value = fs[0].name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
    }
    form.style.display = 'block';
  };

  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('dragover'); handleFiles(Array.from(e.dataTransfer.files)); });
  input.addEventListener('change', () => handleFiles(Array.from(input.files)));

  document.getElementById('btn-uf-submit').addEventListener('click', async () => {
    const title  = document.getElementById('uf-title').value.trim();
    const catId  = document.getElementById('uf-cat').value;
    const price  = document.getElementById('uf-price').value || '0';
    const tags   = document.getElementById('uf-tags').value;
    const desc   = document.getElementById('uf-desc').value.trim();
    const compat = document.getElementById('uf-compat').value.trim();
    const errEl  = document.getElementById('uf-err');

    if (!title||!catId||!desc) { errEl.textContent='Please fill in all required fields.'; errEl.style.display='block'; return; }
    errEl.style.display='none';

    const btn = document.getElementById('btn-uf-submit');
    btn.textContent='Uploading…'; btn.disabled=true;

    let prog = 0;
    const bar = document.getElementById('uf-prog');
    const iv  = setInterval(() => { prog=Math.min(prog+7+Math.random()*9,92); if(bar) bar.style.width=prog+'%'; }, 180);

    try {
      const mainFile  = files.find(f=>!f.type.startsWith('image/'))||files[0];
      const thumbFile = files.find(f=>f.type.startsWith('image/'));
      await uploadProduct({ title, description:desc, price, categoryId:catId, tags, thumbnailFile:thumbFile, mainFile, compatible:compat });
      clearInterval(iv); if(bar) bar.style.width='100%';
      toast(isAdmin() ? 'Template published! ✅' : 'Submitted for review! Our team will notify you within 24–48h. 🎉', 'success');
      btn.textContent='Submit for Review'; btn.disabled=false;
      form.style.display='none'; thumbs.innerHTML=''; files=[];
      setTimeout(() => { if(bar) bar.style.width='0%'; }, 1200);
      Dashboard._loadMyUploads();
    } catch(err) {
      clearInterval(iv); if(bar) bar.style.width='0%';
      errEl.textContent=err.message; errEl.style.display='block';
      btn.textContent='Submit for Review'; btn.disabled=false;
      // If Pro required error
      if (err.message.includes('Pro subscription')) {
        Dashboard.close();
        Modals.open('modal-subscribe');
      }
    }
  });
}

/* ══════════════════════════════════════════════════
   GLOBAL HELPERS (used by HTML onclick attributes)
══════════════════════════════════════════════════ */
window.filterByCategory = (cat) => {
  document.getElementById('dashboard-page').style.display = 'none';
  document.getElementById('main-content').style.display   = '';
  const map = {'All':'all','UI Kits':'ui-kits','Templates':'templates','WordPress':'wordpress','Fonts':'fonts','Icons':'icons','Graphics':'graphics','Motion Graphics':'motion-graphics','Audio':'audio','Photography':'photography'};
  State.category = map[cat] || cat.toLowerCase().replace(/\s+/g,'-');
  State.page = 1;
  const tryClick = () => {
    const pill = document.querySelector(`.cat-pill[data-cat="${cat}"]`);
    if (pill) { document.querySelectorAll('.cat-pill').forEach(p=>p.classList.remove('active')); pill.classList.add('active'); applyFilters(); window.scrollTo({top:0,behavior:'smooth'}); }
    else setTimeout(tryClick, 80);
  };
  tryClick();
};

window.filterByTag = (tag) => {
  document.getElementById('dashboard-page').style.display = 'none';
  document.getElementById('main-content').style.display   = '';
  const trySet = () => {
    const input = document.getElementById('search-input');
    if (input) { input.value=tag; State.query=tag; State.page=1; applyFilters(); window.scrollTo({top:0,behavior:'smooth'}); }
    else setTimeout(trySet, 80);
  };
  trySet();
};

// Legacy handlers for old inline onclicks in index.html
window.demoLogin  = () => {
  const users = JSON.parse(localStorage.getItem('nx_users')||'[]');
  if (!users.find(u=>u.email==='demo@nexus.com')) {
    document.querySelector('.auth-tab[data-tab="register"]')?.click();
    setTimeout(()=>{
      document.getElementById('reg-name').value='Demo User';
      document.getElementById('reg-email').value='demo@nexus.com';
      document.getElementById('reg-password').value='demo123';
      document.getElementById('reg-password2').value='demo123';
      document.getElementById('btn-register')?.click();
    },50); return;
  }
  document.getElementById('login-email').value='demo@nexus.com';
  document.getElementById('login-password').value='demo123';
  document.getElementById('btn-login')?.click();
};

window.adminLogin = () => {
  const users = JSON.parse(localStorage.getItem('nx_users')||'[]');
  if (!users.find(u=>u.email==='admin@nexus.com')) {
    document.querySelector('.auth-tab[data-tab="register"]')?.click();
    setTimeout(()=>{
      document.getElementById('reg-name').value='Admin';
      document.getElementById('reg-email').value='admin@nexus.com';
      document.getElementById('reg-password').value='admin123';
      document.getElementById('reg-password2').value='admin123';
      document.getElementById('btn-register')?.click();
    },50); return;
  }
  document.getElementById('login-email').value='admin@nexus.com';
  document.getElementById('login-password').value='admin123';
  document.getElementById('btn-login')?.click();
};

// Expose
window.Modals     = Modals;
window.Dashboard  = Dashboard;
window.Auth       = Auth;
window.openPreview = openPreview;

/* CSS for spinner */
const spinStyle = document.createElement('style');
spinStyle.textContent = `.spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }`;
document.head.appendChild(spinStyle);

/* ══════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════ */
async function init() {
  await Auth.init();
  await loadCategories();
  applyFilters();
  initSearch();
  initSortView();
  initCatNav();
  initModals();
  initAuthModal();
  initPayModal();
  initSubscribeModal();
  updateCartBadge();

  const hash = location.hash.slice(1);
  if (hash==='subscribe') Modals.open('modal-subscribe');
  else if (hash==='auth') Modals.open('modal-auth');
  else if (location.search.includes('auth=1') && !currentUser) Modals.open('modal-auth');

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  console.log(`[Nexus Market v4] Supabase: ${IS_CONFIGURED ? 'CONNECTED' : 'DEMO (localStorage)'}`);
}

document.addEventListener('DOMContentLoaded', init);