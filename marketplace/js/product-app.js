/**
 * product-app.js — Product detail page entry point.
 */

import { fetchProductById } from "./data.js";
import { renderProductDetail } from "./ui.js";
import { getQueryParam, setActiveNav } from "./router.js";
import { ProductStore } from "./store.js";
import { initCartDrawer } from "./cart.js";
import { initAdminModal } from "./admin.js";

async function loadCombinedProductById(id) {
  const custom = ProductStore.getCustomProducts().find(p => p.id === id);
  if (custom) return custom;
  return await fetchProductById(id);
}

async function init() {
  setActiveNav();

  const container = document.getElementById("product-detail");
  const id = getQueryParam("id");

  if (!id) {
    window.location.href = "index.html";
    return;
  }
  
  initCartDrawer();
  initAdminModal();

  const product = await loadCombinedProductById(id);
  renderProductDetail(container, product);

  // Update page title
  if (product) {
    document.title = `${product.title} — Nexus Market`;
  }
}

document.addEventListener("DOMContentLoaded", init);