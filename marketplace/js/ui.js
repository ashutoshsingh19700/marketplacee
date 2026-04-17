/**
 * ui.js — All DOM rendering logic.
 * Each function receives data and returns/inserts HTML; no business logic here.
 */

import { CATEGORIES } from "./data.js";
import { CartStore } from "./store.js";

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function starRating(rating) {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  let stars = "";
  for (let i = 0; i < 5; i++) {
    if (i < full) stars += `<span class="star filled">★</span>`;
    else if (i === full && half) stars += `<span class="star half">★</span>`;
    else stars += `<span class="star empty">★</span>`;
  }
  return stars;
}

function formatPrice(price) {
  return `$${price}`;
}

function formatNumber(n) {
  return n >= 1000 ? (n / 1000).toFixed(1) + "k" : n;
}

/* ─── Skeleton loaders ──────────────────────────────────────────────────── */

export function renderSkeletons(container, count = 8) {
  container.innerHTML = Array(count)
    .fill(0)
    .map(
      () => `
    <div class="product-card skeleton-card">
      <div class="card-img skeleton-box"></div>
      <div class="card-body">
        <div class="skeleton-line w-60"></div>
        <div class="skeleton-line w-40 sm"></div>
        <div class="skeleton-line w-80 sm"></div>
        <div class="skeleton-line w-30"></div>
      </div>
    </div>`
    )
    .join("");
}

/* ─── Category filter pills ─────────────────────────────────────────────── */

export function renderCategories(container, activeCategory, onSelect) {
  container.innerHTML = CATEGORIES.map(
    (cat) =>
      `<button class="cat-pill ${cat === activeCategory ? "active" : ""}" data-cat="${cat}">${cat}</button>`
  ).join("");

  container.querySelectorAll(".cat-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".cat-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      onSelect(btn.dataset.cat);
    });
  });
}

/* ─── Product grid ──────────────────────────────────────────────────────── */

export function renderProducts(container, products, onCardClick) {
  if (products.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">◎</div>
        <h3>No results found</h3>
        <p>Try adjusting your search or category filters.</p>
      </div>`;
    return;
  }

  container.innerHTML = products
    .map(
      (p, i) => `
    <article class="product-card" data-id="${p.id}" style="--delay:${i * 40}ms">
      <div class="card-img-wrap">
        <img src="${p.image}" alt="${p.title}" loading="lazy" class="card-img" />
        ${p.badge ? `<span class="badge badge-${p.badge.toLowerCase().replace(" ", "-")}">${p.badge}</span>` : ""}
        <div class="card-overlay">
          <button class="btn-preview" data-id="${p.id}">View Details</button>
        </div>
      </div>
      <div class="card-body">
        <span class="card-category">${p.category}</span>
        <h3 class="card-title">${p.title}</h3>
        <div class="card-meta">
          <div class="rating">
            ${starRating(p.rating)}
            <span class="rating-val">${p.rating}</span>
            <span class="rating-count">(${p.reviews})</span>
          </div>
          <span class="sales-count">${formatNumber(p.sales)} sales</span>
        </div>
        <div class="card-footer">
          <span class="price">${formatPrice(p.price)}</span>
          <button class="btn-cart" data-id="${p.id}" aria-label="Add ${p.title} to cart">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
          </button>
        </div>
      </div>
    </article>`
    )
    .join("");

  // Staggered entrance animation
  requestAnimationFrame(() => {
    container.querySelectorAll(".product-card").forEach((card) => {
      card.classList.add("card-enter");
    });
  });

  // Event delegation
  container.addEventListener("click", (e) => {
    const card = e.target.closest("[data-id]");
    if (!card) return;
    if (e.target.closest(".btn-cart")) {
      const p = products.find(prod => String(prod.id) === String(card.dataset.id));
      handleAddToCart(p, e.target.closest(".btn-cart"));
      return;
    }
    if (e.target.closest(".btn-preview") || e.target.closest(".product-card")) {
      onCardClick(card.dataset.id);
    }
  });
}

function handleAddToCart(product, btn) {
  if (product) {
    CartStore.add(product);
  }
  btn.classList.add("added");
  btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
  setTimeout(() => {
    btn.classList.remove("added");
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>`;
  }, 1800);

  if (window.openCartDrawer) {
    window.openCartDrawer();
  }
}

/* ─── Product detail page ───────────────────────────────────────────────── */

export function renderProductDetail(container, product) {
  if (!product) {
    container.innerHTML = `<div class="detail-error"><h2>Product not found.</h2><a href="index.html" class="btn-primary">← Back to Marketplace</a></div>`;
    return;
  }

  container.innerHTML = `
    <div class="detail-wrap">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="index.html">Home</a>
        <span>/</span>
        <a href="index.html?cat=${encodeURIComponent(product.category)}">${product.category}</a>
        <span>/</span>
        <span>${product.title}</span>
      </nav>

      <div class="detail-grid">
        <!-- Left: image & gallery -->
        <div class="detail-media">
          <div class="detail-img-wrap">
            <img src="${product.image}" alt="${product.title}" class="detail-img" />
            ${product.badge ? `<span class="badge badge-${product.badge.toLowerCase().replace(" ", "-")} detail-badge">${product.badge}</span>` : ""}
          </div>
          <div class="detail-author">
            <img src="${product.authorAvatar}" alt="${product.author}" class="author-avatar" />
            <div>
              <span class="author-label">Created by</span>
              <strong class="author-name">${product.author}</strong>
            </div>
          </div>
          <div class="detail-tags">
            ${product.tags.map((t) => `<span class="tag">${t}</span>`).join("")}
          </div>
        </div>

        <!-- Right: info & actions -->
        <div class="detail-info">
          <span class="card-category">${product.category}</span>
          <h1 class="detail-title">${product.title}</h1>

          <div class="detail-rating">
            ${starRating(product.rating)}
            <strong>${product.rating}</strong>
            <span class="muted">${product.reviews} reviews · ${formatNumber(product.sales)} sales</span>
          </div>

          <p class="detail-desc">${product.description}</p>

          <ul class="feature-list">
            ${product.features.map((f) => `<li><span class="feature-check">✓</span>${f}</li>`).join("")}
          </ul>

          <div class="detail-price-row">
            <span class="detail-price">${formatPrice(product.price)}</span>
            <span class="price-note">One-time purchase · Lifetime access</span>
          </div>

          <div class="detail-actions">
            <button class="btn-primary btn-buy" data-id="${product.id}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
              Add to Cart
            </button>
            <button class="btn-secondary btn-download">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Live Preview
            </button>
          </div>

          <div class="detail-meta-row">
            <div class="meta-item">
              <span class="meta-label">Last Updated</span>
              <span class="meta-value">${new Date(product.updated).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">License</span>
              <span class="meta-value">Standard</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">File Type</span>
              <span class="meta-value">ZIP Archive</span>
            </div>
          </div>
        </div>
      </div>
    </div>`;

  // Buy button interaction
  container.querySelector(".btn-buy")?.addEventListener("click", function () {
    CartStore.add(product);
    this.textContent = "Added ✓";
    this.style.background = "var(--color-success)";
    if (window.openCartDrawer) {
      window.openCartDrawer();
    }
    setTimeout(() => {
      this.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg> Add to Cart`;
      this.style.background = "";
    }, 2000);
  });
}