/**
 * js/services/products.js — v4
 * ▸ Pro-gated uploads (non-admin must be Pro to upload)
 * ▸ Admin bypasses all restrictions
 * ▸ Professional template catalog with realistic descriptions
 */

import { IS_CONFIGURED, getSupabase, uploadFile, getSignedUrl, pageRange } from './supabase.js';
import { currentUser, userProfile } from './auth.js';

// ─── ROLE CHECKS (re-exported for convenience) ────────────────
export function isAdmin()  { return userProfile?.role === 'admin' || userProfile?.isAdmin === true; }
export function isPro()    { return userProfile?.sub_tier === 'pro' || isAdmin(); }
export function canUpload(){ return isPro() || isAdmin(); }
export function canDownloadFree() { return isAdmin(); } // admins DL freely

// ─── PROFESSIONAL TEMPLATE CATALOG ───────────────────────────
// Industry-grade, realistic assets — no placeholder content
const STATIC_PRODUCTS = [
  {
    id:"t1",
    title:"Lumina Design System",
    category:"UI Kits", category_name:"UI Kits", category_slug:"ui-kits",
    price:0,           // free to encourage signups
    badge:"Free",
    thumbnail:"https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1561070791-2526d30994b5?w=1400&q=90",
    preview_iframe:null,
    tags:["figma","design system","components","tokens"],
    description:"A complete, production-ready Figma design system featuring 600+ components, semantic color tokens, responsive grids, and full dark/light mode support. Used by 3,000+ teams.",
    features:["600+ Components","Design Tokens","Dark & Light Mode","Auto Layout","Variable Support","Free updates"],
    seller_name:"PixelForge Studio", seller_avatar:"https://i.pravatar.cc/40?img=1",
    updated_at:"2025-04-10", file_size:"92 MB", file_type:"Figma (.fig)",
    compatible:"Figma 2024+ (Variables)", status:"approved",
    colors:["#8B0000","#1a1714","#ffffff","#ffe5e5","#f0f0f0"],
  },
  {
    id:"t2",
    title:"Zenith SaaS Dashboard",
    category:"Templates", category_name:"Templates", category_slug:"templates",
    price:49,
    badge:"Bestseller",
    thumbnail:"https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1400&q=90",
    preview_iframe:null,
    tags:["dashboard","saas","analytics","admin","html"],
    description:"A fully responsive SaaS admin dashboard with 18 pre-built pages, real Chart.js integration, dark mode, and component-based architecture. Includes authentication pages and onboarding flows.",
    features:["18 HTML Pages","Chart.js Integration","Dark Mode Toggle","Auth Pages","Responsive","SEO Optimized"],
    seller_name:"CodeCraft Labs", seller_avatar:"https://i.pravatar.cc/40?img=2",
    updated_at:"2025-04-08", file_size:"8.4 MB", file_type:"HTML/CSS/JS",
    compatible:"All modern browsers", status:"approved",
    colors:["#2563eb","#0f172a","#f8fafc","#e2e8f0","#7c3aed"],
  },
  {
    id:"t3",
    title:"Canela Display Typeface",
    category:"Fonts", category_name:"Fonts", category_slug:"fonts",
    price:29,
    badge:null,
    thumbnail:"https://images.unsplash.com/photo-1586339949916-3e9457bef6d3?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1586339949916-3e9457bef6d3?w=1400&q=90",
    preview_iframe:null,
    tags:["font","display","editorial","serif","variable"],
    description:"An elegant variable display serif with optical sizing, 12 weights, authentic italics, and extensive OpenType features. Ideal for premium editorial, luxury branding, and high-end digital publications.",
    features:["12 Weights","Variable Font","Optical Sizing","OpenType","Web Fonts (WOFF2)","Print & Digital"],
    seller_name:"TypeFoundry Co.", seller_avatar:"https://i.pravatar.cc/40?img=3",
    updated_at:"2025-03-20", file_size:"3.8 MB", file_type:"OTF/TTF/WOFF2",
    compatible:"All platforms & browsers", status:"approved",
    colors:["#1a1714","#5a544d","#ffffff","#f5f3f0"],
  },
  {
    id:"t4",
    title:"Kinetic Motion Pack Vol.3",
    category:"Motion Graphics", category_name:"Motion Graphics", category_slug:"motion-graphics",
    price:79,
    badge:"New",
    thumbnail:"https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=1400&q=90",
    preview_iframe:null,
    tags:["motion","after-effects","premiere","transitions","4k"],
    description:"80 professional motion graphic elements: smooth transitions, kinetic text presets, modular lower thirds, and logo reveals. All built natively in After Effects with no third-party plugins required.",
    features:["80 Elements","AE + Premiere Pro","Plugin-Free","4K UHD","Modular System","Tutorial Included"],
    seller_name:"MotionBrew", seller_avatar:"https://i.pravatar.cc/40?img=4",
    updated_at:"2025-04-15", file_size:"3.2 GB", file_type:"AEP / MOGRT",
    compatible:"After Effects CC 2022+, Premiere Pro 2022+", status:"approved",
    colors:["#0ea5e9","#0f172a","#f8fafc","#7c3aed","#f59e0b"],
  },
  {
    id:"t5",
    title:"Orin Brand Identity System",
    category:"Graphics", category_name:"Graphics", category_slug:"graphics",
    price:59,
    badge:null,
    thumbnail:"https://images.unsplash.com/photo-1611532736597-de2d4265fba3?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1611532736597-de2d4265fba3?w=1400&q=90",
    preview_iframe:null,
    tags:["branding","logo","identity","ai","guidelines"],
    description:"Complete brand identity package: logo system in 6 lock-ups, brand guidelines document, business card, letterhead, 12 social media templates, and packaging mockups. Editable in Illustrator and Figma.",
    features:["6 Logo Lock-ups","Brand Guidelines PDF","Print Collateral","Social Media Kit","Mockups","AI + EPS + PDF"],
    seller_name:"BrandAtelier", seller_avatar:"https://i.pravatar.cc/40?img=5",
    updated_at:"2025-03-12", file_size:"248 MB", file_type:"AI/EPS/PDF/Figma",
    compatible:"Illustrator CS6+, Figma", status:"approved",
    colors:["#d4842a","#1a1714","#ffffff","#fdf6ee","#e8d5b0"],
  },
  {
    id:"t6",
    title:"Ambient UI Sound Kit",
    category:"Audio", category_name:"Audio", category_slug:"audio",
    price:39,
    badge:"Popular",
    thumbnail:"https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=1400&q=90",
    preview_iframe:null,
    tags:["audio","ui-sounds","sfx","notification","ambient"],
    description:"340 premium UI sound effects recorded and mastered at 48kHz/24-bit. Covers notifications, interactions, transitions, ambient loops, and micro-sounds. Includes both short and sustained versions of every effect.",
    features:["340 Audio Files","48kHz/24-bit","WAV + MP3 + OGG","Royalty-Free Commercial","Named & Tagged","DAW Ready"],
    seller_name:"AudioDepot", seller_avatar:"https://i.pravatar.cc/40?img=6",
    updated_at:"2025-02-28", file_size:"680 MB", file_type:"WAV/MP3/OGG",
    compatible:"All DAWs and video editors", status:"approved",
    colors:["#7c3aed","#0f172a","#f8f8ff","#ede9fe","#c4b5fd"],
  },
  {
    id:"t7",
    title:"Framer — Portfolio Pro",
    category:"Templates", category_name:"Templates", category_slug:"templates",
    price:49,
    badge:null,
    thumbnail:"https://images.unsplash.com/photo-1467232004584-a241de8bcf5d?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1467232004584-a241de8bcf5d?w=1400&q=90",
    preview_iframe:null,
    tags:["framer","portfolio","creative","agency","cms"],
    description:"A visually rich Framer portfolio template with scroll-triggered animations, CMS-ready project pages, a services section, contact form, and full dark mode. Perfect for designers and creative agencies.",
    features:["CMS Ready","Scroll Animations","Dark Mode","Contact Form","SEO Optimized","Free Font Included"],
    seller_name:"FrameWorks Studio", seller_avatar:"https://i.pravatar.cc/40?img=7",
    updated_at:"2025-04-12", file_size:"14 MB", file_type:"Framer (.framer)",
    compatible:"Framer (latest)", status:"approved",
    colors:["#1a1714","#111827","#ffffff","#f9fafb","#f59e0b"],
  },
  {
    id:"t8",
    title:"Heroicons Pro Extended",
    category:"Icons", category_name:"Icons", category_slug:"icons",
    price:19,
    badge:null,
    thumbnail:"https://images.unsplash.com/photo-1545235617-9465d2a55698?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1545235617-9465d2a55698?w=1400&q=90",
    preview_iframe:null,
    tags:["icons","svg","ui","figma","react"],
    description:"2,400 pixel-perfect SVG icons in three styles (outline, solid, duotone), 6 sizes, and React/Vue components included. Consistent 24px grid, complete Figma library, and web font variant.",
    features:["2,400 Icons","3 Styles","React + Vue Components","Figma Library","Web Font","MIT License"],
    seller_name:"IconStudio", seller_avatar:"https://i.pravatar.cc/40?img=8",
    updated_at:"2025-01-30", file_size:"28 MB", file_type:"SVG/JSX/Figma",
    compatible:"Universal — any framework", status:"approved",
    colors:["#1a1714","#374151","#ffffff","#f3f4f6"],
  },
  {
    id:"t9",
    title:"Nomad Lightroom Collection",
    category:"Photography", category_name:"Photography", category_slug:"photography",
    price:24,
    badge:"New",
    thumbnail:"https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?w=1400&q=90",
    preview_iframe:null,
    tags:["lightroom","presets","travel","portrait","moody"],
    description:"72 professional Lightroom presets covering travel, portrait, street, and lifestyle photography. Developed by a National Geographic contributor. Works on both desktop and Lightroom Mobile.",
    features:["72 Presets","Desktop + Mobile","Before/After Guide","Installation Video","Skin-Safe Tones","RAW + JPEG Support"],
    seller_name:"LensLab", seller_avatar:"https://i.pravatar.cc/40?img=9",
    updated_at:"2025-04-05", file_size:"4.2 MB", file_type:"XMP/DNG/LRTEMPLATE",
    compatible:"Lightroom 6+, CC, Mobile", status:"approved",
    colors:["#d97706","#1a1714","#fdf6ee","#fed7aa","#fbbf24"],
  },
  {
    id:"t10",
    title:"Forge E-Commerce System",
    category:"UI Kits", category_name:"UI Kits", category_slug:"ui-kits",
    price:89,
    badge:"Top Rated",
    thumbnail:"https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=1400&q=90",
    preview_iframe:null,
    tags:["e-commerce","figma","shopify","checkout","variables"],
    description:"The most complete e-commerce UI kit — 420 screens across product listing, search, detail, cart, checkout, account, and admin. Built with Figma Variables and Interactive Components for realistic prototyping.",
    features:["420 Screens","Figma Variables","Interactive Components","Shopify Integration Docs","Dark + Light","Free Lifetime Updates"],
    seller_name:"PixelForge Studio", seller_avatar:"https://i.pravatar.cc/40?img=10",
    updated_at:"2025-04-01", file_size:"310 MB", file_type:"Figma (.fig)",
    compatible:"Figma 2024+ (Variables)", status:"approved",
    colors:["#2563eb","#0f172a","#f8fafc","#dbeafe","#eff6ff"],
  },
  {
    id:"t11",
    title:"Blueprint Architecture UI",
    category:"UI Kits", category_name:"UI Kits", category_slug:"ui-kits",
    price:69,
    badge:null,
    thumbnail:"https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=1400&q=90",
    preview_iframe:null,
    tags:["architecture","real-estate","3d","visualization","figma"],
    description:"Premium UI kit for architectural firms, real estate platforms, and property developers. Features property listing templates, floor plan viewers, 3D render galleries, and virtual tour integrations.",
    features:["280 Components","Property Listing","3D Gallery","Floor Plan Viewer","Light & Dark","Documentation"],
    seller_name:"ArchDev Studio", seller_avatar:"https://i.pravatar.cc/40?img=11",
    updated_at:"2025-03-25", file_size:"185 MB", file_type:"Figma (.fig)",
    compatible:"Figma 2024+", status:"approved",
    colors:["#374151","#111827","#f9fafb","#e5e7eb","#d4a17a"],
  },
  {
    id:"t12",
    title:"Pulse — React Native Starter",
    category:"Templates", category_name:"Templates", category_slug:"templates",
    price:79,
    badge:"Popular",
    thumbnail:"https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=800&q=85",
    preview_url:"https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=1400&q=90",
    preview_iframe:null,
    tags:["react-native","expo","mobile","ios","android","starter"],
    description:"Production-ready React Native + Expo starter with 40+ screens, Supabase auth, push notifications, in-app purchases via RevenueCat, Stripe payments, and comprehensive documentation.",
    features:["40+ Screens","Supabase Auth","Push Notifications","RevenueCat IAP","Stripe Payments","TypeScript"],
    seller_name:"MobileForge", seller_avatar:"https://i.pravatar.cc/40?img=12",
    updated_at:"2025-04-14", file_size:"42 MB", file_type:"TypeScript / Expo ZIP",
    compatible:"Expo SDK 50+, iOS 15+, Android 11+", status:"approved",
    colors:["#06b6d4","#0f172a","#f8fafc","#cffafe","#0891b2"],
  },
];

// ─── LIST / SEARCH ────────────────────────────────────────────
export async function listProducts({ category='', query='', sort='popular', page=1, limit=12 } = {}) {
  if (!IS_CONFIGURED) return _localList({ category, query, sort, page, limit });
  const sb = await getSupabase();
  if (!sb) return _localList({ category, query, sort, page, limit });

  const { from, to } = pageRange(page, limit);
  let q = sb.from('products_with_details').select('*', { count: 'exact' }).eq('status', 'approved').range(from, to);
  if (category && category !== 'all') q = q.eq('category_slug', category);
  if (query.trim()) q = q.textSearch('title', query.trim(), { type: 'websearch', config: 'english' });
  switch (sort) {
    case 'newest':     q = q.order('created_at', { ascending: false }); break;
    case 'price-asc':  q = q.order('price',       { ascending: true  }); break;
    case 'price-desc': q = q.order('price',       { ascending: false }); break;
    default:           q = q.order('downloads',   { ascending: false });
  }
  const { data, error, count } = await q;
  if (error) throw error;
  return { products: data ?? [], total: count ?? 0, page, limit };
}

function _localList({ category, query, sort, page, limit }) {
  const uploads = _getUploads().filter(u => u.status === 'approved');
  const all = [...STATIC_PRODUCTS, ...uploads];
  const q = query.trim().toLowerCase();
  let filtered = all.filter(p => {
    const catOk = !category || category === 'all' || p.category_slug === category;
    const qOk   = !q || [p.title, p.category, ...(p.tags||[])].join(' ').toLowerCase().includes(q);
    return catOk && qOk;
  });
  switch (sort) {
    case 'newest':     filtered.sort((a,b) => new Date(b.updated_at) - new Date(a.updated_at)); break;
    case 'price-asc':  filtered.sort((a,b) => a.price - b.price); break;
    case 'price-desc': filtered.sort((a,b) => b.price - a.price); break;
    default:           filtered.sort((a,b) => (b.downloads||0) - (a.downloads||0));
  }
  const total = filtered.length;
  const start = (page - 1) * limit;
  return { products: filtered.slice(start, start + limit), total, page, limit };
}

function _getUploads() {
  try { return JSON.parse(localStorage.getItem('nx_uploads') || '[]'); } catch { return []; }
}

// ─── SINGLE PRODUCT ───────────────────────────────────────────
export async function getProduct(id) {
  if (!IS_CONFIGURED) {
    return [...STATIC_PRODUCTS, ..._getUploads()].find(p => p.id === id) || null;
  }
  const sb = await getSupabase();
  const { data, error } = await sb.from('products_with_details').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

// ─── CATEGORIES ───────────────────────────────────────────────
export async function getCategories() {
  if (!IS_CONFIGURED) {
    return [
      { id:1, name:'UI Kits',         slug:'ui-kits',        icon:'🎨' },
      { id:2, name:'Templates',       slug:'templates',      icon:'📄' },
      { id:3, name:'WordPress',       slug:'wordpress',      icon:'🌐' },
      { id:4, name:'Fonts',           slug:'fonts',          icon:'🔤' },
      { id:5, name:'Icons',           slug:'icons',          icon:'⭐' },
      { id:6, name:'Graphics',        slug:'graphics',       icon:'🖼'  },
      { id:7, name:'Motion Graphics', slug:'motion-graphics',icon:'🎬' },
      { id:8, name:'Audio',           slug:'audio',          icon:'🎵' },
      { id:9, name:'Photography',     slug:'photography',    icon:'📷' },
    ];
  }
  const sb = await getSupabase();
  const { data } = await sb.from('categories').select('*').order('sort_order');
  return data ?? [];
}

// ─── UPLOAD (Pro/Admin gated) ─────────────────────────────────
export async function uploadProduct({ title, description, price, categoryId, tags, thumbnailFile, mainFile, compatible, fileType }) {
  // ROLE CHECK — must be Pro or Admin
  if (!canUpload()) {
    throw new Error('Pro subscription required to upload templates. Please upgrade your plan.');
  }

  const catNames = { '1':'UI Kits','2':'Templates','3':'WordPress','4':'Fonts','5':'Icons','6':'Graphics','7':'Motion Graphics','8':'Audio','9':'Photography' };
  const catSlugs = { '1':'ui-kits','2':'templates','3':'wordpress','4':'fonts','5':'icons','6':'graphics','7':'motion-graphics','8':'audio','9':'photography' };

  const item = {
    id:           'up_' + Date.now(),
    title:        title.trim(),
    description:  description.trim(),
    tags:         Array.isArray(tags) ? tags : tags.split(',').map(t=>t.trim()).filter(Boolean),
    price:        parseFloat(price) || 0,
    category_id:  categoryId,
    category:     catNames[String(categoryId)] || 'Other',
    category_name: catNames[String(categoryId)] || 'Other',
    category_slug: catSlugs[String(categoryId)] || 'other',
    seller_id:    currentUser?.id,
    seller_name:  userProfile?.full_name || 'Unknown',
    seller_avatar: userProfile?.avatar_url || '',
    status:       isAdmin() ? 'approved' : 'pending',  // admins auto-approved
    downloads:    0, avg_rating: 0, review_count: 0,
    created_at:   new Date().toISOString(),
    updated_at:   new Date().toISOString(),
    file_size:    mainFile ? `${(mainFile.size/1024/1024).toFixed(1)} MB` : null,
    file_type:    fileType || mainFile?.name.split('.').pop().toUpperCase(),
    compatible,
    colors: ['#8B0000','#1a1714','#ffffff','#ffe5e5'],
  };

  if (thumbnailFile) {
    item.thumbnail = await _fileToDataURL(thumbnailFile);
    item.preview_url = item.thumbnail;
  }

  if (IS_CONFIGURED) {
    const sb = await getSupabase();
    if (thumbnailFile) {
      item.thumbnail = await uploadFile('thumbnails', `${currentUser.id}/${Date.now()}-${thumbnailFile.name}`, thumbnailFile);
      item.preview_url = item.thumbnail;
    }
    if (mainFile) {
      item.file_url = await uploadFile('files', `${currentUser.id}/${Date.now()}-${mainFile.name}`, mainFile);
    }
    const { data, error } = await sb.from('products').insert(item).select().single();
    if (error) throw error;
    return data;
  }

  const ups = _getUploads(); ups.push(item);
  localStorage.setItem('nx_uploads', JSON.stringify(ups));
  return item;
}

function _fileToDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = e => res(e.target.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

// ─── DOWNLOAD (deduplication + auth check) ────────────────────
const _dlLock = new Set(); // prevent double-clicks

export async function downloadProduct(productId) {
  if (_dlLock.has(productId)) throw new Error('Download already in progress.');
  _dlLock.add(productId);
  setTimeout(() => _dlLock.delete(productId), 4000);

  if (!currentUser) throw new Error('Sign in required to download.');

  const product = [...STATIC_PRODUCTS, ..._getUploads()].find(p => p.id === productId);

 if (!IS_CONFIGURED) {
  // Demo: generate a realistic-looking text file
  const content = [
    `/* ================================================`,
    `   NEXUS MARKET — Download Receipt`,
    `   Template: ${product?.title || productId}`,
    `   Category: ${product?.category || '—'}`,
    `   File Type: ${product?.file_type || '—'}`,
    `   Downloaded: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
    `   ================================================`,
    ``,
    `   Thank you for downloading from Nexus Market!`,
    `   This is a demo download.`,
    `   In production, a 24-hour Supabase signed URL`,
    `   would deliver the actual file from private storage.`,
    ``,
    `   Features included in full version:`,
    ...(product?.features?.map(f => `   • ${f}`) || []),
    `*/`,
  ].join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    return { signedUrl: URL.createObjectURL(blob), title: (product?.title || 'template').replace(/\s+/g,'-').toLowerCase() + '-receipt.txt' };
  }

  const sb = await getSupabase();
  const { data: p } = await sb.from('products').select('file_url, title').eq('id', productId).single();
  if (!p?.file_url) throw new Error('File not yet available. Contact the seller.');
  const signedUrl = await getSignedUrl(p.file_url, 86400);
  // Log download event async
  sb.from('download_events').insert({ user_id: currentUser.id, product_id: productId }).catch(() => {});
  return { signedUrl, title: p.title };
}

// ─── MODERATION ───────────────────────────────────────────────
export async function moderateProduct(id, status) {
  if (!IS_CONFIGURED) {
    const ups = _getUploads();
    const idx = ups.findIndex(u => u.id === id);
    if (idx >= 0) { ups[idx].status = status; localStorage.setItem('nx_uploads', JSON.stringify(ups)); return ups[idx]; }
    return null;
  }
  const sb = await getSupabase();
  const { data, error } = await sb.from('products').update({ status }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function getPendingProducts() {
  if (!IS_CONFIGURED) return _getUploads().filter(u => u.status === 'pending');
  const sb = await getSupabase();
  const { data } = await sb.from('products_with_details').select('*').eq('status', 'pending').order('created_at', { ascending: false });
  return data ?? [];
}

export async function getMyProducts() {
  if (!IS_CONFIGURED) return _getUploads().filter(u => u.seller_id === currentUser?.id);
  const sb = await getSupabase();
  const { data } = await sb.from('products_with_details').select('*').eq('seller_id', currentUser?.id).order('created_at', { ascending: false });
  return data ?? [];
}

// ─── REVIEWS ─────────────────────────────────────────────────
export async function getReviews(productId, limit = 20) {
  if (!IS_CONFIGURED) {
    try { return JSON.parse(localStorage.getItem(`nx_rev_${productId}`) || '[]').slice(0, limit); } catch { return []; }
  }
  const sb = await getSupabase();
  const { data } = await sb.from('reviews').select('*, users(full_name, avatar_url)').eq('product_id', productId).order('created_at', { ascending: false }).limit(limit);
  return data ?? [];
}

export async function submitReview(productId, rating, comment) {
  if (!IS_CONFIGURED) {
    const key = `nx_rev_${productId}`;
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    const idx  = list.findIndex(r => r.user_id === currentUser?.id);
    const rev  = { id:'rev_'+Date.now(), product_id:productId, user_id:currentUser?.id, rating:parseInt(rating), comment, created_at:new Date().toISOString(), users:{full_name:userProfile?.full_name||'Anonymous',avatar_url:userProfile?.avatar_url||''} };
    if (idx>=0) list[idx]=rev; else list.unshift(rev);
    localStorage.setItem(key, JSON.stringify(list));
    return rev;
  }
  const sb = await getSupabase();
  const { data, error } = await sb.from('reviews').upsert({ product_id:productId, user_id:currentUser.id, rating:parseInt(rating), comment }).select().single();
  if (error) throw error;
  return data;
}

// ─── WISHLIST ─────────────────────────────────────────────────
export async function toggleWishlist(productId) {
  const key = `nx_wl_${currentUser?.id}`;
  if (!IS_CONFIGURED) {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    const idx  = list.indexOf(productId);
    if (idx>=0) { list.splice(idx,1); localStorage.setItem(key,JSON.stringify(list)); return false; }
    list.push(productId); localStorage.setItem(key,JSON.stringify(list)); return true;
  }
  const sb = await getSupabase();
  const { data: ex } = await sb.from('wishlists').select('id').eq('user_id',currentUser.id).eq('product_id',productId).single();
  if (ex) { await sb.from('wishlists').delete().eq('id',ex.id); return false; }
  await sb.from('wishlists').insert({ user_id:currentUser.id, product_id:productId }); return true;
}

export async function getWishlist() {
  if (!IS_CONFIGURED) {
    const key  = `nx_wl_${currentUser?.id}`;
    const ids  = JSON.parse(localStorage.getItem(key) || '[]');
    return [...STATIC_PRODUCTS, ..._getUploads()].filter(p => ids.includes(p.id));
  }
  const sb = await getSupabase();
  const { data } = await sb.from('wishlists').select('product_id, products_with_details(*)').eq('user_id', currentUser?.id);
  return (data ?? []).map(w => w.products_with_details);
}

export { STATIC_PRODUCTS };