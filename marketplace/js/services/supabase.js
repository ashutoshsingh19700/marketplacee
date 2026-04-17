/**
 * js/services/supabase.js
 * Supabase client — gracefully degrades to null if not configured.
 * This prevents import errors from crashing the whole app.
 */

// ─── CONFIG ──────────────────────────────────────────────────
const SUPABASE_URL  = window.__NX_CONFIG__?.SUPABASE_URL  || '';
const SUPABASE_ANON = window.__NX_CONFIG__?.SUPABASE_ANON || '';

export const IS_CONFIGURED = !!(
  SUPABASE_URL &&
  !SUPABASE_URL.includes('YOUR_PROJECT') &&
  SUPABASE_ANON &&
  !SUPABASE_ANON.includes('YOUR_ANON')
);

// ─── CLIENT (lazy — only created when configured) ────────────
let _client = null;

export async function getSupabase() {
  if (!IS_CONFIGURED) return null;
  if (_client) return _client;
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    _client = createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'nx_sb_session',
      },
    });
    return _client;
  } catch (e) {
    console.warn('[Nexus] Supabase client failed to load:', e.message);
    return null;
  }
}

// Synchronous accessor (null if not yet initialized)
export function supabaseSync() { return _client; }

// ─── HELPERS ─────────────────────────────────────────────────
export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

export async function getSignedUrl(path, expiresIn = 86400) {
  const sb = await getSupabase();
  if (!sb) throw new Error('Supabase not configured');
  const { data, error } = await sb.storage.from('files').createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

export async function uploadFile(bucket, path, file, opts = {}) {
  const sb = await getSupabase();
  if (!sb) throw new Error('Supabase not configured');
  const { data, error } = await sb.storage.from(bucket).upload(path, file, { upsert: true, ...opts });
  if (error) throw error;
  if (bucket === 'previews' || bucket === 'thumbnails') {
    const { data: pub } = sb.storage.from(bucket).getPublicUrl(data.path);
    return pub.publicUrl;
  }
  return data.path;
}

export function pageRange(page, limit = 12) {
  const from = (page - 1) * limit;
  return { from, to: from + limit - 1 };
}