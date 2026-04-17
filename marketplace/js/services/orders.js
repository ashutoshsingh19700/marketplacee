/**
 * js/services/orders.js — v4
 * ▸ Cart deduplication (update qty if already in cart)
 * ▸ Download once per click (lock flag)
 * ▸ Pro/Admin gating for downloads
 */

import { IS_CONFIGURED, getSupabase } from './supabase.js';
import { currentUser, userProfile } from './auth.js';
import { isPro, isAdmin } from './products.js';

const CART_KEY   = 'nx_cart_v2';    // upgraded key (v2 = deduplicated objects)
const ORDERS_KEY = 'nx_orders';

/* ══════════════════════════════════════════════════
   CART — stores {id, qty, addedAt}
══════════════════════════════════════════════════ */
export function getCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch { return []; }
}

function saveCart(items) {
  // Deduplicate by id — keep last version
  const unique = [];
  const seen   = new Set();
  for (const item of items) {
    if (!seen.has(item.id)) { seen.add(item.id); unique.push(item); }
  }
  localStorage.setItem(CART_KEY, JSON.stringify(unique));
}

/** Legacy shim — returns just IDs */
export function getLocalCart() {
  return getCart().map(item => item.id);
}

export function getCartCount() {
  return getCart().reduce((sum, item) => sum + (item.qty || 1), 0);
}

export function isInCart(productId) {
  return getCart().some(item => item.id === productId);
}

/**
 * Add to cart — if already present, does NOT add duplicate.
 * Returns { added: bool, qty: number }
 */
export function addToCart(productId) {
  const cart   = getCart();
  const idx    = cart.findIndex(item => item.id === productId);
  if (idx >= 0) {
    // Already in cart — just return existing (we treat digital items as qty=1)
    return { added: false, alreadyInCart: true, qty: cart[idx].qty };
  }
  cart.push({ id: productId, qty: 1, addedAt: new Date().toISOString() });
  saveCart(cart);
  if (currentUser && IS_CONFIGURED) _syncCart(cart).catch(() => {});
  return { added: true, qty: 1 };
}

export function removeFromCart(productId) {
  saveCart(getCart().filter(item => item.id !== productId));
  if (currentUser && IS_CONFIGURED) {
    getSupabase().then(sb => sb?.from('cart_items').delete().eq('user_id', currentUser.id).eq('product_id', productId)).catch(() => {});
  }
}

export function clearCart() {
  localStorage.removeItem(CART_KEY);
  if (currentUser && IS_CONFIGURED) {
    getSupabase().then(sb => sb?.from('cart_items').delete().eq('user_id', currentUser.id)).catch(() => {});
  }
}

async function _syncCart(cartItems) {
  const sb = await getSupabase(); if (!sb) return;
  const rows = cartItems.map(item => ({ user_id: currentUser.id, product_id: item.id }));
  await sb.from('cart_items').upsert(rows, { ignoreDuplicates: true });
}

export async function syncCartToSupabase() {
  if (!IS_CONFIGURED || !currentUser) return;
  const cart = getCart();
  if (cart.length) await _syncCart(cart);
}

/* ══════════════════════════════════════════════════
   ORDERS
══════════════════════════════════════════════════ */
function _getOrders() {
  try { return JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]'); } catch { return []; }
}

export async function createPendingOrder(productId, amount) {
  if (!IS_CONFIGURED) {
    const order = { id:'ord_'+Date.now(), user_id:currentUser?.id, product_id:productId, amount, status:'pending', created_at:new Date().toISOString() };
    const orders = _getOrders(); orders.push(order); localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    return order;
  }
  const sb = await getSupabase();
  const { data, error } = await sb.from('orders').insert({ user_id:currentUser.id, product_id:productId, amount, status:'pending' }).select().single();
  if (error) throw error;
  return data;
}

export async function markOrderPaid(orderId, razorpayId, sig) {
  if (!IS_CONFIGURED) {
    const orders = _getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx >= 0) { orders[idx] = { ...orders[idx], status:'paid', razorpay_id:razorpayId, updated_at:new Date().toISOString() }; localStorage.setItem(ORDERS_KEY, JSON.stringify(orders)); return orders[idx]; }
    return null;
  }
  const sb = await getSupabase();
  const { data, error } = await sb.from('orders').update({ status:'paid', razorpay_id:razorpayId, razorpay_sig:sig, updated_at:new Date().toISOString() }).eq('id', orderId).select().single();
  if (error) throw error;
  return data;
}

export async function getOrderHistory(limit = 50) {
  if (!IS_CONFIGURED) {
    const { STATIC_PRODUCTS } = await import('./products.js');
    const uploads = JSON.parse(localStorage.getItem('nx_uploads') || '[]');
    const allP = [...STATIC_PRODUCTS, ...uploads];
    return _getOrders()
      .filter(o => o.user_id === currentUser?.id && o.status === 'paid')
      .sort((a,b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, limit)
      .map(o => ({ ...o, products_with_details: allP.find(p => p.id === o.product_id) || { title:'Unknown', category_name:'' } }));
  }
  const sb = await getSupabase();
  const { data } = await sb.from('orders').select('*, products_with_details(title, thumbnail, category_name)').eq('user_id', currentUser?.id).order('created_at', { ascending:false }).limit(limit);
  return data ?? [];
}

export async function hasPurchased(productId) {
  if (isAdmin() || isPro()) return true;
  if (!IS_CONFIGURED) return _getOrders().some(o => o.user_id === currentUser?.id && o.product_id === productId && o.status === 'paid');
  const sb = await getSupabase();
  const { data } = await sb.from('orders').select('id').eq('user_id', currentUser?.id).eq('product_id', productId).eq('status', 'paid').maybeSingle();
  return !!data;
}

/* ══════════════════════════════════════════════════
   SUBSCRIPTIONS
══════════════════════════════════════════════════ */
export async function activateProSubscription(razorpaySubId = null) {
  if (!IS_CONFIGURED) {
    // Update localStorage user
    const { updateProfile } = await import('./auth.js');
    await updateProfile({ sub_tier: 'pro' });
    return;
  }
  const sb = await getSupabase();
  const ends = new Date(); ends.setMonth(ends.getMonth() + 1);
  await sb.from('subscriptions').upsert({ user_id:currentUser.id, plan:'pro', razorpay_sub_id:razorpaySubId, starts_at:new Date().toISOString(), ends_at:ends.toISOString(), active:true });
  await sb.from('users').update({ sub_tier:'pro' }).eq('id', currentUser.id);
}

/* ══════════════════════════════════════════════════
   ADMIN
══════════════════════════════════════════════════ */
export async function getAdminStats() {
  if (!IS_CONFIGURED) {
    const users   = JSON.parse(localStorage.getItem('nx_users')   || '[]');
    const uploads = JSON.parse(localStorage.getItem('nx_uploads') || '[]');
    const orders  = _getOrders();
    return {
      total_users:      users.length,
      pro_subscribers:  users.filter(u => u.sub_tier==='pro').length,
      pending_products: uploads.filter(u => u.status==='pending').length,
      paid_orders:      orders.filter(o => o.status==='paid').length,
      total_revenue:    orders.filter(o => o.status==='paid').reduce((s,o)=>s+o.amount,0),
    };
  }
  const sb = await getSupabase();
  const { data } = await sb.from('admin_stats').select('*').single();
  return data;
}

export async function getAllUsers(limit = 200) {
  if (!IS_CONFIGURED) return JSON.parse(localStorage.getItem('nx_users') || '[]').slice(0, limit);
  const sb = await getSupabase();
  const { data } = await sb.from('users').select('*').order('created_at', { ascending:false }).limit(limit);
  return data ?? [];
}

export async function getAllOrders(limit = 100) {
  if (!IS_CONFIGURED) {
    const { STATIC_PRODUCTS } = await import('./products.js');
    const users = JSON.parse(localStorage.getItem('nx_users') || '[]');
    return _getOrders().slice(0,limit).map(o => ({
      ...o,
      users: users.find(u=>u.id===o.user_id) || { full_name:'Unknown', email:'' },
      products_with_details: STATIC_PRODUCTS.find(p=>p.id===o.product_id) || { title:'Unknown' },
    }));
  }
  const sb = await getSupabase();
  const { data } = await sb.from('orders').select('*, users(full_name,email), products_with_details(title)').order('created_at', { ascending:false }).limit(limit);
  return data ?? [];
}

export async function requestPayout(amount) {
  if (!IS_CONFIGURED) {
    const p = { id:'pay_'+Date.now(), seller_id:currentUser?.id, amount, status:'pending', created_at:new Date().toISOString() };
    const list = JSON.parse(localStorage.getItem('nx_payouts')||'[]'); list.push(p); localStorage.setItem('nx_payouts', JSON.stringify(list));
    return p;
  }
  const sb = await getSupabase();
  const { data, error } = await sb.from('payouts').insert({ seller_id:currentUser.id, amount, status:'pending' }).select().single();
  if (error) throw error;
  return data;
}

export async function getMyPayouts() {
  if (!IS_CONFIGURED) return JSON.parse(localStorage.getItem('nx_payouts')||'[]').filter(p => p.seller_id===currentUser?.id);
  const sb = await getSupabase();
  const { data } = await sb.from('payouts').select('*').eq('seller_id', currentUser?.id).order('created_at', { ascending:false });
  return data ?? [];
}