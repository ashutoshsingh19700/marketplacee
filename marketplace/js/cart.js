/**
 * cart.js — Manages the slide-in cart drawer UI.
 */
import { CartStore } from './store.js';
import { PaymentGateway } from './payment.js';

export function initCartDrawer() {
  const toggleBtns = document.querySelectorAll('.nav-cart, #nav-cart-btn, .btn-primary.btn-buy'); // Any cart trigger we want to open cart with
  const overlay = document.getElementById('cart-drawer');
  
  if (!overlay) return;
  
  // Render structure if not already there
  if (!overlay.innerHTML.trim()) {
      overlay.innerHTML = `
        <div class="cart-backdrop"></div>
        <div class="cart-panel">
          <div class="cart-header">
            <h2>Your Cart</h2>
            <button class="cart-close" aria-label="Close cart">✕</button>
          </div>
          <div class="cart-body"></div>
          <div class="cart-footer">
            <div class="cart-subtotal">
              <span>Subtotal</span>
              <span class="subtotal-val">$0</span>
            </div>
            <button class="btn-primary btn-checkout">Checkout</button>
          </div>
        </div>
      `;
  }
  
  const backdrop = overlay.querySelector('.cart-backdrop');
  const closeBtn = overlay.querySelector('.cart-close');
  const cartBody = overlay.querySelector('.cart-body');
  const subtotalVal = overlay.querySelector('.subtotal-val');
  
  function openCart(e) {
    if(e) e.preventDefault();
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden'; // Prevent background scroll
    renderCartItems();
  }
  
  function closeCart() {
    overlay.classList.remove('open');
    document.body.style.overflow = '';
  }
  
  // Notice we don't bind toggleBtns here directly anymore if we are opening it from specific places.
  // We'll update header cart buttons dynamically.
  document.querySelectorAll('.nav-cart, #nav-cart-btn').forEach(btn => {
      // Remove old listeners to avoid duplicates if re-inited
      const newBtn = btn.cloneNode(true);
      btn.parentNode.replaceChild(newBtn, btn);
      newBtn.addEventListener('click', openCart);
  });
  
  backdrop.addEventListener('click', closeCart);
  closeBtn.addEventListener('click', closeCart);
  
  // Checkout button → Payment Gateway
  const checkoutBtn = overlay.querySelector('.btn-checkout');
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', () => {
      closeCart();
      PaymentGateway.open();
    });
  }
  
  // Expose openCart for external use (like after Add To Cart)
  window.openCartDrawer = openCart;
  
  function renderCartItems() {
    const items = CartStore.getItems();
    
    if (items.length === 0) {
      cartBody.innerHTML = `
        <div class="cart-empty">
          <p>Your cart is empty.</p>
          <button class="btn-secondary" onclick="document.getElementById('cart-drawer').classList.remove('open'); document.body.style.overflow = '';">Continue Shopping</button>
        </div>
      `;
    } else {
      cartBody.innerHTML = items.map(item => `
        <div class="cart-item" data-id="${item.id}">
          <img src="${item.image}" alt="${item.title}" class="cart-item-img" />
          <div class="cart-item-info">
            <h4 class="cart-item-title">${item.title}</h4>
            <div class="cart-item-price">$${item.price}</div>
            <div class="cart-item-qty">
              <button class="qty-btn decrement">-</button>
              <span class="qty-val">${item.quantity}</span>
              <button class="qty-btn increment">+</button>
            </div>
          </div>
          <button class="cart-remove" aria-label="Remove item">✕</button>
        </div>
      `).join('');
      
      // Attach event listeners to new elements
      cartBody.querySelectorAll('.cart-item').forEach(el => {
        const id = el.dataset.id;
        el.querySelector('.decrement').addEventListener('click', () => {
          CartStore.updateQuantity(id, items.find(i => i.id === id).quantity - 1);
        });
        el.querySelector('.increment').addEventListener('click', () => {
          CartStore.updateQuantity(id, items.find(i => i.id === id).quantity + 1);
        });
        el.querySelector('.cart-remove').addEventListener('click', () => {
          CartStore.remove(id);
        });
      });
    }
    
    subtotalVal.textContent = '$' + CartStore.getTotal().toFixed(2);
  }
  
  // Listen for cart changes
  window.addEventListener('cart:updated', renderCartItems);
  
  // Initial render if open
  // Update header count initially
  updateGlobalCartCount();
}

export function updateGlobalCartCount() {
    const count = CartStore.getCount();
    document.querySelectorAll('#cart-count').forEach(el => {
        el.textContent = count;
        if(count > 0) {
            el.classList.add('bump');
            setTimeout(() => el.classList.remove('bump'), 300);
        }
    });
}

// Global listener for updating badges
window.addEventListener('cart:updated', updateGlobalCartCount);
