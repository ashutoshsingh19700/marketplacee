/**
 * utils/validators.js — Input sanitization and validation
 */

export function sanitizeText(str = '') {
  if (typeof DOMPurify !== 'undefined') {
    return DOMPurify.sanitize(String(str).trim(), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
  }
  return String(str).trim()
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#x27;');
}

export function sanitizeTags(input = '') {
  const arr = Array.isArray(input) ? input : String(input).split(',');
  return arr.map(t => sanitizeText(t).toLowerCase().replace(/\s+/g,'-').slice(0,32)).filter(t => t.length > 0).slice(0, 20);
}

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

export function validatePassword(pw) {
  if (!pw || pw.length < 6)  return { ok: false, msg: 'Password must be at least 6 characters.' };
  if (pw.length > 72)        return { ok: false, msg: 'Password too long.' };
  return { ok: true };
}

export function validateProductForm({ title, price, categoryId, description }) {
  if (!title?.trim())          return { ok: false, field: 'title',       msg: 'Title is required.' };
  if (title.trim().length < 3) return { ok: false, field: 'title',       msg: 'Title must be at least 3 characters.' };
  if (!description?.trim())    return { ok: false, field: 'description', msg: 'Description is required.' };
  if (!categoryId)             return { ok: false, field: 'category',    msg: 'Please select a category.' };
  const p = parseFloat(price);
  if (isNaN(p) || p < 0)      return { ok: false, field: 'price',       msg: 'Enter a valid price (0 or more).' };
  return { ok: true };
}

export function validateFileUpload(file, maxMB = 100) {
  if (!file) return { ok: false, msg: 'No file selected.' };
  if (file.size > maxMB * 1024 * 1024) return { ok: false, msg: `File too large. Max ${maxMB}MB.` };
  return { ok: true };
}

export function validateImageFile(file, maxMB = 5) {
  if (!file) return { ok: false, msg: 'No image selected.' };
  if (!file.type.startsWith('image/')) return { ok: false, msg: 'Must be an image file.' };
  if (file.size > maxMB * 1024 * 1024) return { ok: false, msg: `Image too large. Max ${maxMB}MB.` };
  return { ok: true };
}

const _rateLimits = {};
export function rateLimit(key, max = 5, windowMs = 60000) {
  const now = Date.now();
  if (!_rateLimits[key]) _rateLimits[key] = [];
  _rateLimits[key] = _rateLimits[key].filter(t => now - t < windowMs);
  if (_rateLimits[key].length >= max) return { ok: false, msg: 'Too many attempts. Please wait.' };
  _rateLimits[key].push(now);
  return { ok: true };
}

export function formatCardNumber(val) {
  return val.replace(/\D/g,'').replace(/(\d{4})/g,'$1 ').trim().slice(0,19);
}

export function formatExpiry(val) {
  return val.replace(/\D/g,'').replace(/(\d{2})(\d)/,'$1/$2').slice(0,5);
}