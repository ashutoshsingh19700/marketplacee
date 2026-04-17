/**
 * js/services/auth.js
 * Auth flows with full localStorage fallback.
 * Works 100% offline/demo even without Supabase configured.
 */

import { IS_CONFIGURED, getSupabase } from './supabase.js';

// ─── LIVE STATE ───────────────────────────────────────────────
export let currentUser    = null;   // Supabase auth user OR localStorage user
export let userProfile    = null;   // public.users row OR localStorage profile

// ─── INIT ─────────────────────────────────────────────────────
export async function initAuth(onAuthChange) {
  if (IS_CONFIGURED) {
    await _initSupabaseAuth(onAuthChange);
  } else {
    await _initLocalAuth(onAuthChange);
  }
}

// ── Supabase path ──────────────────────────────────────────────
async function _initSupabaseAuth(onAuthChange) {
  const sb = await getSupabase();
  if (!sb) { await _initLocalAuth(onAuthChange); return; }

  sb.auth.onAuthStateChange(async (event, session) => {
    currentUser  = session?.user ?? null;
    userProfile  = currentUser ? await fetchProfile(currentUser.id) : null;
    onAuthChange?.(currentUser, userProfile);
  });

  const { data: { session } } = await sb.auth.getSession();
  currentUser  = session?.user ?? null;
  userProfile  = currentUser ? await fetchProfile(currentUser.id) : null;
  onAuthChange?.(currentUser, userProfile);
}

// ── localStorage fallback path ─────────────────────────────────
async function _initLocalAuth(onAuthChange) {
  const session = _getLocalSession();
  if (session) {
    const users = _getLocalUsers();
    const found = users.find(u => u.id === session.id);
    currentUser  = found || null;
    userProfile  = found || null;
    if (!found) _clearLocalSession();
  }
  onAuthChange?.(currentUser, userProfile);
}

// ─── LOCAL STORAGE HELPERS ────────────────────────────────────
function _getLocalUsers()   { try { return JSON.parse(localStorage.getItem('nx_users')   || '[]'); } catch { return []; } }
function _saveLocalUsers(u) { localStorage.setItem('nx_users', JSON.stringify(u)); }
function _getLocalSession() { try { return JSON.parse(localStorage.getItem('nx_session') || 'null'); } catch { return null; } }
function _saveLocalSession(u) { localStorage.setItem('nx_session', JSON.stringify(u)); }
function _clearLocalSession() { localStorage.removeItem('nx_session'); }

// ─── PROFILE ─────────────────────────────────────────────────
export async function fetchProfile(userId) {
  if (!IS_CONFIGURED) {
    return _getLocalUsers().find(u => u.id === userId) || null;
  }
  try {
    const sb = await getSupabase();
    const { data } = await sb.from('users').select('*').eq('id', userId).single();
    return data;
  } catch { return null; }
}

export async function updateProfile(updates) {
  if (!IS_CONFIGURED) {
    const users = _getLocalUsers();
    const idx = users.findIndex(u => u.id === currentUser?.id);
    if (idx >= 0) {
      users[idx] = { ...users[idx], ...updates };
      _saveLocalUsers(users);
      userProfile = users[idx];
      _saveLocalSession(users[idx]);
    }
    return userProfile;
  }
  const sb = await getSupabase();
  const { data, error } = await sb
    .from('users').update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', currentUser.id).select().single();
  if (error) throw error;
  userProfile = data;
  return data;
}

// ─── EMAIL AUTH ───────────────────────────────────────────────
export async function signUp({ email, password, fullName, role = 'buyer' }) {
  if (!IS_CONFIGURED) {
    // localStorage signup
    const users = _getLocalUsers();
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
      throw new Error('Email already registered.');
    }
    const user = {
      id:           'u_' + Date.now(),
      email,
      password,
      full_name:    fullName,
      role:         email === 'admin@nexus.com' ? 'admin' : role,
      sub_tier:     'free',
      avatar_url:   `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=8B0000&color=fff&size=80`,
      wallet_balance: 0,
      bio:          '',
      downloads_this_month: 0,
      joined:       new Date().toISOString(),
      isAdmin:      email === 'admin@nexus.com',
    };
    users.push(user);
    _saveLocalUsers(users);
    currentUser  = user;
    userProfile  = user;
    _saveLocalSession(user);
    return { user };
  }
  const sb = await getSupabase();
  const { data, error } = await sb.auth.signUp({
    email, password,
    options: { data: { full_name: fullName, role }, emailRedirectTo: `${location.origin}/index.html` },
  });
  if (error) throw error;
  return data;
}

export async function signIn({ email, password }) {
  if (!IS_CONFIGURED) {
    const users = _getLocalUsers();
    const user  = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
    if (!user) throw new Error('Invalid email or password.');
    currentUser = user;
    userProfile = user;
    _saveLocalSession(user);
    return { user };
  }
  const sb = await getSupabase();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (!IS_CONFIGURED) {
    currentUser = null; userProfile = null;
    _clearLocalSession();
    return;
  }
  const sb = await getSupabase();
  await sb?.auth.signOut();
  currentUser = null; userProfile = null;
}

export async function signInWithGoogle() {
  if (!IS_CONFIGURED) { throw new Error('Google sign-in requires Supabase to be configured.'); }
  const sb = await getSupabase();
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}/index.html` },
  });
  if (error) throw error;
}

// ─── ROLE CHECKS ─────────────────────────────────────────────
export function isLoggedIn() { return !!currentUser; }
export function isAdmin()    { return userProfile?.role === 'admin' || userProfile?.isAdmin === true; }
export function isSeller()   { return ['seller','admin'].includes(userProfile?.role); }
export function isPro()      { return userProfile?.sub_tier === 'pro'; }
export function getRole()    { return userProfile?.role ?? 'guest'; }
export function getDownloadsLeft() {
  if (isPro()) return Infinity;
  return Math.max(0, 3 - (userProfile?.downloads_this_month ?? 0));
}

// ─── ROUTE GUARDS ─────────────────────────────────────────────
export function requireAuth(redirectTo = 'index.html') {
  if (!isLoggedIn()) {
    sessionStorage.setItem('nx_redirect_after_login', location.href);
    location.href = redirectTo + '?auth=1';
    return false;
  }
  return true;
}

export function requireAdmin() {
  if (!requireAuth()) return false;
  if (!isAdmin()) { location.href = 'index.html'; return false; }
  return true;
}

export function redirectAfterLogin() {
  const dest = sessionStorage.getItem('nx_redirect_after_login');
  sessionStorage.removeItem('nx_redirect_after_login');
  location.href = dest || 'index.html';
}

// ─── UPGRADE TO PRO (local) ───────────────────────────────────
export async function upgradeToProLocal() {
  if (!IS_CONFIGURED) {
    const users  = _getLocalUsers();
    const idx    = users.findIndex(u => u.id === currentUser?.id);
    if (idx >= 0) { users[idx].sub_tier = 'pro'; _saveLocalUsers(users); }
    if (userProfile) { userProfile.sub_tier = 'pro'; }
    _saveLocalSession({ ...currentUser, sub_tier: 'pro' });
  }
}

export async function checkDownloadReset() {
  if (!userProfile) return;
  const resetAt = new Date(userProfile.downloads_reset_at || userProfile.joined || Date.now());
  const now = new Date();
  if (resetAt.getMonth() !== now.getMonth() || resetAt.getFullYear() !== now.getFullYear()) {
    await updateProfile({ downloads_this_month: 0, downloads_reset_at: now.toISOString() });
  }
}