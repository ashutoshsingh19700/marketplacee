/**
 * router.js — Lightweight client navigation helpers.
 * Uses URL parameters to navigate between pages.
 */

/**
 * Navigate to the product detail page.
 * @param {string} productId
 */
export function navigateToProduct(productId) {
  window.location.href = `product.html?id=${encodeURIComponent(productId)}`;
}

/**
 * Get a URL query parameter value.
 * @param {string} key
 * @returns {string|null}
 */
export function getQueryParam(key) {
  return new URLSearchParams(window.location.search).get(key);
}

/**
 * Highlight the active nav link based on the current page.
 */
export function setActiveNav() {
  const currentPage = window.location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav-link").forEach((link) => {
    const href = link.getAttribute("href");
    if (href && (href === currentPage || (currentPage === "" && href === "index.html"))) {
      link.classList.add("active");
    }
  });
}

/**
 * Smooth scroll to top (used on page transitions).
 */
export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}