/**
 * payment.js — Nexus Market Payment Gateway
 * Full checkout flow: Order summary → Payment method → Processing → Success
 * Supports Credit/Debit Card, UPI, Net Banking, and Wallet payments
 */

import { CartStore } from './store.js';

/* ══════════════════════════════════════════════════
   PAYMENT GATEWAY
══════════════════════════════════════════════════ */
export const PaymentGateway = {
  currentStep: 1,
  selectedMethod: 'card',
  orderId: null,

  open() {
    const items = CartStore.getItems();
    if (items.length === 0) return;

    this.currentStep = 1;
    this.selectedMethod = 'card';
    this.orderId = 'NXM-' + Date.now().toString(36).toUpperCase();

    const overlay = document.getElementById('modal-checkout');
    if (!overlay) return;

    this.render();
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';

    // Close cart drawer if open
    const cartDrawer = document.getElementById('cart-drawer');
    if (cartDrawer) {
      cartDrawer.classList.remove('open');
    }
  },

  close() {
    const overlay = document.getElementById('modal-checkout');
    if (overlay) overlay.classList.remove('open');
    document.body.style.overflow = '';
  },

  render() {
    const body = document.getElementById('checkout-modal-body');
    if (!body) return;

    const items = CartStore.getItems();
    const subtotal = CartStore.getTotal();
    const tax = +(subtotal * 0.18).toFixed(2);
    const total = +(subtotal + tax).toFixed(2);

    body.innerHTML = `
      <div class="checkout-layout">
        <!-- LEFT: Order Summary -->
        <div class="checkout-summary">
          <div class="checkout-section-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
            Order Summary
          </div>
          
          <div class="checkout-items" id="checkout-items">
            ${items.map(item => `
              <div class="checkout-item">
                <img src="${item.image}" alt="${item.title}" class="checkout-item-img" />
                <div class="checkout-item-info">
                  <div class="checkout-item-title">${item.title}</div>
                  <div class="checkout-item-cat">${item.category || 'Digital Asset'}</div>
                  <div class="checkout-item-qty">Qty: ${item.quantity}</div>
                </div>
                <div class="checkout-item-price">$${(item.price * item.quantity).toFixed(2)}</div>
              </div>
            `).join('')}
          </div>
          
          <div class="checkout-totals">
            <div class="checkout-total-row">
              <span>Subtotal</span>
              <span>$${subtotal.toFixed(2)}</span>
            </div>
            <div class="checkout-total-row">
              <span>Tax (GST 18%)</span>
              <span>$${tax.toFixed(2)}</span>
            </div>
            <div class="checkout-total-row">
              <span>Platform Fee</span>
              <span class="text-ok">Free</span>
            </div>
            <div class="checkout-total-row total-final">
              <span>Total</span>
              <span>$${total.toFixed(2)}</span>
            </div>
          </div>

          <div class="checkout-secure-badges">
            <div class="secure-badge">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
              SSL Encrypted
            </div>
            <div class="secure-badge">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              Secure Payment
            </div>
            <div class="secure-badge">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
              Money-Back Guarantee
            </div>
          </div>
        </div>

        <!-- RIGHT: Payment Form -->
        <div class="checkout-payment">
          <!-- Step indicator -->
          <div class="checkout-steps">
            <div class="checkout-step ${this.currentStep >= 1 ? 'active' : ''} ${this.currentStep > 1 ? 'done' : ''}" data-step="1">
              <div class="step-num">${this.currentStep > 1 ? '✓' : '1'}</div>
              <span>Payment</span>
            </div>
            <div class="step-connector ${this.currentStep > 1 ? 'active' : ''}"></div>
            <div class="checkout-step ${this.currentStep >= 2 ? 'active' : ''}" data-step="2">
              <div class="step-num">2</div>
              <span>Confirm</span>
            </div>
          </div>

          ${this.currentStep === 1 ? this._renderPaymentStep(total) : ''}
          ${this.currentStep === 2 ? this._renderProcessingStep(total) : ''}
        </div>
      </div>
    `;

    this._attachEvents(total);
  },

  _renderPaymentStep(total) {
    return `
      <div class="payment-method-section">
        <div class="checkout-section-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
          Choose Payment Method
        </div>

        <div class="payment-methods" id="payment-methods">
          <button class="pay-method-btn ${this.selectedMethod === 'card' ? 'active' : ''}" data-method="card">
            <div class="pay-method-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
            </div>
            <div class="pay-method-info">
              <div class="pay-method-name">Credit / Debit Card</div>
              <div class="pay-method-desc">Visa, Mastercard, Amex, RuPay</div>
            </div>
            <div class="pay-method-select"></div>
          </button>
          
          <button class="pay-method-btn ${this.selectedMethod === 'upi' ? 'active' : ''}" data-method="upi">
            <div class="pay-method-icon upi-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M8 12l3 3 5-5"/></svg>
            </div>
            <div class="pay-method-info">
              <div class="pay-method-name">UPI</div>
              <div class="pay-method-desc">Google Pay, PhonePe, Paytm</div>
            </div>
            <div class="pay-method-select"></div>
          </button>

          <button class="pay-method-btn ${this.selectedMethod === 'netbanking' ? 'active' : ''}" data-method="netbanking">
            <div class="pay-method-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M12 3l9 7H3l9-7z"/><path d="M5 10v9"/><path d="M19 10v9"/><path d="M9 10v9"/><path d="M15 10v9"/></svg>
            </div>
            <div class="pay-method-info">
              <div class="pay-method-name">Net Banking</div>
              <div class="pay-method-desc">All major banks supported</div>
            </div>
            <div class="pay-method-select"></div>
          </button>

          <button class="pay-method-btn ${this.selectedMethod === 'wallet' ? 'active' : ''}" data-method="wallet">
            <div class="pay-method-icon wallet-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4h-4z"/></svg>
            </div>
            <div class="pay-method-info">
              <div class="pay-method-name">Wallet</div>
              <div class="pay-method-desc">Paytm, Amazon Pay, Mobikwik</div>
            </div>
            <div class="pay-method-select"></div>
          </button>
        </div>
      </div>

      <!-- Dynamic form area -->
      <div class="payment-form-area" id="payment-form-area">
        ${this._renderMethodForm()}
      </div>

      <button class="btn-pay-now" id="btn-pay-now">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        Pay $${total.toFixed(2)} Securely
      </button>
      <div id="checkout-error" class="form-error mt-8" style="display:none;text-align:center"></div>
      
      <p class="checkout-terms">
        By completing this purchase, you agree to our 
        <a href="#">Terms of Service</a> and <a href="#">Refund Policy</a>.
        All transactions are secured with 256-bit SSL encryption.
      </p>
    `;
  },

  _renderMethodForm() {
    switch (this.selectedMethod) {
      case 'card': return this._renderCardForm();
      case 'upi': return this._renderUPIForm();
      case 'netbanking': return this._renderNetBankingForm();
      case 'wallet': return this._renderWalletForm();
      default: return '';
    }
  },

  _renderCardForm() {
    return `
      <div class="pay-form-card">
        <div class="form-group">
          <label for="checkout-card-number">Card Number</label>
          <div class="card-input-wrap checkout-card-input">
            <input type="text" id="checkout-card-number" placeholder="1234 5678 9012 3456" maxlength="19" autocomplete="cc-number" />
            <div class="card-brand-icons">
              <span class="card-brand" data-brand="visa">
                <svg width="28" height="18" viewBox="0 0 28 18"><rect width="28" height="18" rx="3" fill="#1A1F71"/><text x="14" y="12" font-size="8" fill="#fff" text-anchor="middle" font-weight="bold" font-family="sans-serif">VISA</text></svg>
              </span>
              <span class="card-brand" data-brand="mastercard">
                <svg width="28" height="18" viewBox="0 0 28 18"><rect width="28" height="18" rx="3" fill="#2D2D2D"/><circle cx="11" cy="9" r="5.5" fill="#EB001B" opacity=".9"/><circle cx="17" cy="9" r="5.5" fill="#F79E1B" opacity=".9"/></svg>
              </span>
              <span class="card-brand" data-brand="amex">
                <svg width="28" height="18" viewBox="0 0 28 18"><rect width="28" height="18" rx="3" fill="#2E77BC"/><text x="14" y="12" font-size="6" fill="#fff" text-anchor="middle" font-weight="bold" font-family="sans-serif">AMEX</text></svg>
              </span>
            </div>
          </div>
        </div>
        <div class="payment-row">
          <div class="form-group">
            <label for="checkout-card-expiry">Expiry Date</label>
            <div class="card-input-wrap checkout-card-input">
              <input type="text" id="checkout-card-expiry" placeholder="MM / YY" maxlength="7" autocomplete="cc-exp" />
            </div>
          </div>
          <div class="form-group">
            <label for="checkout-card-cvc">CVV</label>
            <div class="card-input-wrap checkout-card-input">
              <input type="password" id="checkout-card-cvc" placeholder="•••" maxlength="4" autocomplete="cc-csc" />
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--txt-m)" stroke-width="2" style="flex-shrink:0"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            </div>
          </div>
        </div>
        <div class="form-group">
          <label for="checkout-card-name">Cardholder Name</label>
          <div class="card-input-wrap checkout-card-input">
            <input type="text" id="checkout-card-name" placeholder="Name on card" autocomplete="cc-name" />
          </div>
        </div>
        <label class="save-card-label">
          <input type="checkbox" id="save-card" checked />
          <span>Save card for future payments</span>
        </label>
      </div>
    `;
  },

  _renderUPIForm() {
    return `
      <div class="pay-form-upi">
        <div class="upi-apps">
          <button class="upi-app-btn active" data-app="gpay">
            <div class="upi-app-icon" style="background:linear-gradient(135deg,#4285f4,#34a853,#fbbc04,#ea4335)"></div>
            <span>Google Pay</span>
          </button>
          <button class="upi-app-btn" data-app="phonepe">
            <div class="upi-app-icon" style="background:linear-gradient(135deg,#5f259f,#8047c6)"></div>
            <span>PhonePe</span>
          </button>
          <button class="upi-app-btn" data-app="paytm">
            <div class="upi-app-icon" style="background:linear-gradient(135deg,#00b9f5,#0088cc)"></div>
            <span>Paytm</span>
          </button>
          <button class="upi-app-btn" data-app="other">
            <div class="upi-app-icon" style="background:var(--bg-hover)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--txt-m)" stroke-width="2"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
            </div>
            <span>Other</span>
          </button>
        </div>
        <div class="upi-divider">
          <span>or enter UPI ID</span>
        </div>
        <div class="form-group">
          <label for="checkout-upi-id">UPI ID</label>
          <div class="card-input-wrap checkout-card-input">
            <input type="text" id="checkout-upi-id" placeholder="yourname@upi" />
          </div>
        </div>
      </div>
    `;
  },

  _renderNetBankingForm() {
    return `
      <div class="pay-form-netbanking">
        <div class="popular-banks">
          <div class="bank-grid">
            <button class="bank-btn active" data-bank="sbi">
              <div class="bank-icon" style="background:linear-gradient(135deg,#1a4b8d,#2563a8)">SBI</div>
              <span>State Bank</span>
            </button>
            <button class="bank-btn" data-bank="hdfc">
              <div class="bank-icon" style="background:linear-gradient(135deg,#004b87,#0068b5)">HDFC</div>
              <span>HDFC Bank</span>
            </button>
            <button class="bank-btn" data-bank="icici">
              <div class="bank-icon" style="background:linear-gradient(135deg,#f37020,#e55812)">ICICI</div>
              <span>ICICI Bank</span>
            </button>
            <button class="bank-btn" data-bank="axis">
              <div class="bank-icon" style="background:linear-gradient(135deg,#97144d,#c41e56)">AXIS</div>
              <span>Axis Bank</span>
            </button>
            <button class="bank-btn" data-bank="kotak">
              <div class="bank-icon" style="background:linear-gradient(135deg,#ed1c24,#c21a1f)">KTK</div>
              <span>Kotak</span>
            </button>
            <button class="bank-btn" data-bank="bob">
              <div class="bank-icon" style="background:linear-gradient(135deg,#f47920,#d4621a)">BOB</div>
              <span>Bank of Baroda</span>
            </button>
          </div>
        </div>
        <div class="form-group" style="margin-top:14px">
          <label for="checkout-bank-select">Or select your bank</label>
          <select id="checkout-bank-select" class="checkout-select">
            <option value="">Choose a bank…</option>
            <option value="sbi">State Bank of India</option>
            <option value="hdfc">HDFC Bank</option>
            <option value="icici">ICICI Bank</option>
            <option value="axis">Axis Bank</option>
            <option value="kotak">Kotak Mahindra Bank</option>
            <option value="bob">Bank of Baroda</option>
            <option value="pnb">Punjab National Bank</option>
            <option value="canara">Canara Bank</option>
            <option value="union">Union Bank</option>
            <option value="idbi">IDBI Bank</option>
          </select>
        </div>
      </div>
    `;
  },

  _renderWalletForm() {
    return `
      <div class="pay-form-wallet">
        <div class="wallet-grid">
          <button class="wallet-btn active" data-wallet="paytm">
            <div class="wallet-icon" style="background:linear-gradient(135deg,#00b9f5,#0088cc)"></div>
            <div class="wallet-info">
              <div class="wallet-name">Paytm Wallet</div>
              <div class="wallet-bal">Balance: ₹2,450</div>
            </div>
            <div class="pay-method-select"></div>
          </button>
          <button class="wallet-btn" data-wallet="amazon">
            <div class="wallet-icon" style="background:linear-gradient(135deg,#ff9900,#e68a00)"></div>
            <div class="wallet-info">
              <div class="wallet-name">Amazon Pay</div>
              <div class="wallet-bal">Balance: ₹1,200</div>
            </div>
            <div class="pay-method-select"></div>
          </button>
          <button class="wallet-btn" data-wallet="mobikwik">
            <div class="wallet-icon" style="background:linear-gradient(135deg,#e23744,#c42d3a)"></div>
            <div class="wallet-info">
              <div class="wallet-name">Mobikwik</div>
              <div class="wallet-bal">Balance: ₹800</div>
            </div>
            <div class="pay-method-select"></div>
          </button>
        </div>
      </div>
    `;
  },

  _renderProcessingStep(total) {
    return `
      <div class="payment-processing" id="payment-processing">
        <div class="processing-animation">
          <div class="pay-spinner">
            <div class="spinner-ring"></div>
            <div class="spinner-ring delay"></div>
            <svg class="spinner-check hidden" width="48" height="48" viewBox="0 0 48 48">
              <circle cx="24" cy="24" r="22" fill="none" stroke="var(--accent)" stroke-width="3" stroke-dasharray="138" stroke-dashoffset="138" class="check-circle"/>
              <polyline points="14 24 22 32 34 18" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="40" stroke-dashoffset="40" class="check-mark"/>
            </svg>
          </div>
          <h3 class="processing-title" id="processing-title">Processing your payment…</h3>
          <p class="processing-desc" id="processing-desc">Please wait while we securely process your transaction.</p>
          <div class="processing-progress">
            <div class="processing-bar" id="processing-bar"></div>
          </div>
        </div>
      </div>
    `;
  },

  _attachEvents(total) {
    // Payment method selection
    document.getElementById('payment-methods')?.querySelectorAll('.pay-method-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.selectedMethod = btn.dataset.method;
        document.querySelectorAll('.pay-method-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const formArea = document.getElementById('payment-form-area');
        if (formArea) {
          formArea.innerHTML = this._renderMethodForm();
          this._attachFormEvents();
        }
      });
    });

    // Pay button
    document.getElementById('btn-pay-now')?.addEventListener('click', () => {
      if (this._validatePayment()) {
        this.processPayment(total);
      }
    });

    // Close handlers
    const overlay = document.getElementById('modal-checkout');
    overlay?.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });

    overlay?.querySelector('.modal-close')?.addEventListener('click', () => this.close());

    // Attach form-specific events
    this._attachFormEvents();
  },

  _attachFormEvents() {
    // Card number formatting
    const cardNum = document.getElementById('checkout-card-number');
    cardNum?.addEventListener('input', function () {
      let v = this.value.replace(/\D/g, '');
      let formatted = v.replace(/(\d{4})/g, '$1 ').trim();
      this.value = formatted.slice(0, 19);

      // Highlight card brand
      const brands = document.querySelectorAll('.card-brand');
      brands.forEach(b => b.classList.remove('detected'));
      if (v.startsWith('4')) document.querySelector('[data-brand="visa"]')?.classList.add('detected');
      else if (v.startsWith('5') || v.startsWith('2')) document.querySelector('[data-brand="mastercard"]')?.classList.add('detected');
      else if (v.startsWith('3')) document.querySelector('[data-brand="amex"]')?.classList.add('detected');
    });

    // Expiry formatting
    const cardExp = document.getElementById('checkout-card-expiry');
    cardExp?.addEventListener('input', function () {
      let v = this.value.replace(/\D/g, '');
      if (v.length >= 2) v = v.slice(0, 2) + ' / ' + v.slice(2);
      this.value = v.slice(0, 7);
    });

    // CVC max length
    const cardCvc = document.getElementById('checkout-card-cvc');
    cardCvc?.addEventListener('input', function () {
      this.value = this.value.replace(/\D/g, '').slice(0, 4);
    });

    // UPI app buttons
    document.querySelectorAll('.upi-app-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.upi-app-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Bank buttons
    document.querySelectorAll('.bank-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.bank-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const select = document.getElementById('checkout-bank-select');
        if (select) select.value = btn.dataset.bank;
      });
    });

    // Wallet buttons
    document.querySelectorAll('.wallet-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.wallet-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  },

  _validatePayment() {
    const errEl = document.getElementById('checkout-error');
    if (!errEl) return false;

    errEl.style.display = 'none';

    const session = JSON.parse(localStorage.getItem('nx_session') || 'null');
    if (!session) {
      errEl.textContent = 'Please sign in to complete your purchase.';
      errEl.style.display = 'block';
      return false;
    }

    if (this.selectedMethod === 'card') {
      const num = document.getElementById('checkout-card-number')?.value.replace(/\s/g, '') || '';
      const exp = document.getElementById('checkout-card-expiry')?.value || '';
      const cvc = document.getElementById('checkout-card-cvc')?.value || '';
      const name = document.getElementById('checkout-card-name')?.value.trim() || '';

      if (num.length < 16) { errEl.textContent = 'Please enter a valid 16-digit card number.'; errEl.style.display = 'block'; return false; }
      if (exp.length < 7) { errEl.textContent = 'Please enter a valid expiry date (MM / YY).'; errEl.style.display = 'block'; return false; }
      if (cvc.length < 3) { errEl.textContent = 'Please enter a valid CVV code.'; errEl.style.display = 'block'; return false; }
      if (!name) { errEl.textContent = 'Please enter the cardholder name.'; errEl.style.display = 'block'; return false; }
    }

    if (this.selectedMethod === 'upi') {
      const upiId = document.getElementById('checkout-upi-id')?.value.trim() || '';
      const hasApp = document.querySelector('.upi-app-btn.active');
      if (!upiId && !hasApp) {
        errEl.textContent = 'Please select a UPI app or enter your UPI ID.';
        errEl.style.display = 'block';
        return false;
      }
    }

    if (this.selectedMethod === 'netbanking') {
      const bank = document.querySelector('.bank-btn.active') || document.getElementById('checkout-bank-select')?.value;
      if (!bank) {
        errEl.textContent = 'Please select a bank.';
        errEl.style.display = 'block';
        return false;
      }
    }

    return true;
  },

  processPayment(total) {
    this.currentStep = 2;
    this.render();

    const bar = document.getElementById('processing-bar');
    const title = document.getElementById('processing-title');
    const desc = document.getElementById('processing-desc');
    const spinner = document.querySelector('.pay-spinner');
    let progress = 0;

    const messages = [
      { at: 10, title: 'Verifying payment details…', desc: 'Checking your payment information.' },
      { at: 35, title: 'Connecting to payment gateway…', desc: 'Establishing a secure connection.' },
      { at: 60, title: 'Processing transaction…', desc: 'Your payment is being processed.' },
      { at: 85, title: 'Finalizing order…', desc: 'Almost there! Completing your purchase.' },
    ];

    const interval = setInterval(() => {
      progress += 2 + Math.random() * 4;
      if (bar) bar.style.width = Math.min(progress, 95) + '%';

      const msg = messages.find(m => progress >= m.at && progress < m.at + 10);
      if (msg) {
        if (title) title.textContent = msg.title;
        if (desc) desc.textContent = msg.desc;
      }

      if (progress >= 95) {
        clearInterval(interval);
        setTimeout(() => {
          if (bar) bar.style.width = '100%';
          this._showSuccess(total);
        }, 600);
      }
    }, 150);
  },

  _showSuccess(total) {
    const items = CartStore.getItems();
    const body = document.getElementById('checkout-modal-body');
    if (!body) return;

    // Save order to localStorage
    const orders = JSON.parse(localStorage.getItem('nx_orders') || '[]');
    orders.push({
      id: this.orderId,
      items: items.map(i => ({ id: i.id, title: i.title, price: i.price, quantity: i.quantity })),
      total,
      method: this.selectedMethod,
      date: new Date().toISOString(),
      userId: JSON.parse(localStorage.getItem('nx_session') || '{}').id,
    });
    localStorage.setItem('nx_orders', JSON.stringify(orders));

    // Clear cart
    CartStore.clear();

    body.innerHTML = `
      <div class="payment-success">
        <div class="success-animation">
          <div class="success-circle">
            <svg width="64" height="64" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="30" fill="none" stroke="var(--accent)" stroke-width="3" class="success-ring"/>
              <polyline points="18 32 28 42 46 24" fill="none" stroke="var(--accent)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" class="success-check"/>
            </svg>
          </div>
          <div class="success-confetti" id="success-confetti"></div>
        </div>

        <h2 class="success-title">Payment Successful! 🎉</h2>
        <p class="success-desc">Your payment of <strong>$${total.toFixed(2)}</strong> has been processed successfully.</p>

        <div class="success-order-card">
          <div class="order-card-header">
            <span class="order-label">Order ID</span>
            <span class="order-id">${this.orderId}</span>
          </div>
          <div class="order-details">
            <div class="order-detail-row">
              <span>Items</span>
              <span>${items.length} item${items.length !== 1 ? 's' : ''}</span>
            </div>
            <div class="order-detail-row">
              <span>Payment Method</span>
              <span>${this._getMethodLabel()}</span>
            </div>
            <div class="order-detail-row">
              <span>Date</span>
              <span>${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</span>
            </div>
            <div class="order-detail-row total">
              <span>Total Paid</span>
              <span>$${total.toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div class="success-actions">
          <button class="btn-sm btn-sm-accent" id="btn-success-download" style="flex:1">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Download Assets
          </button>
          <button class="btn-sm btn-sm-outline" id="btn-success-close" style="flex:1">
            Continue Shopping
          </button>
        </div>

        <p class="success-note">A confirmation email has been sent to your registered email address.</p>
      </div>
    `;

    // Trigger confetti
    this._spawnConfetti();

    // Button events
    document.getElementById('btn-success-download')?.addEventListener('click', () => {
      // Simulate download of purchased items
      const content = `/* Nexus Market — Order Receipt
   Order ID: ${this.orderId}
   Date: ${new Date().toLocaleString()}
   Items: ${items.map(i => i.title).join(', ')}
   Total: $${total.toFixed(2)}
   
   Thank you for your purchase!
   Your files are ready for download.
*/`;
      const blob = new Blob([content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexus-order-${this.orderId}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('btn-success-close')?.addEventListener('click', () => {
      this.close();
    });
  },

  _getMethodLabel() {
    const labels = { card: 'Credit/Debit Card', upi: 'UPI', netbanking: 'Net Banking', wallet: 'Wallet' };
    return labels[this.selectedMethod] || 'Card';
  },

  _spawnConfetti() {
    const container = document.getElementById('success-confetti');
    if (!container) return;
    const colors = ['#3dba4e', '#f59e0b', '#3b82f6', '#a855f7', '#ec4899', '#ef4444', '#06b6d4'];
    for (let i = 0; i < 50; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.cssText = `
        left: ${Math.random() * 100}%;
        background: ${colors[Math.floor(Math.random() * colors.length)]};
        width: ${4 + Math.random() * 6}px;
        height: ${4 + Math.random() * 6}px;
        animation-delay: ${Math.random() * 0.5}s;
        animation-duration: ${1.5 + Math.random() * 1.5}s;
        border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
      `;
      container.appendChild(piece);
    }
  },
};

// Expose globally for cart checkout button
window.PaymentGateway = PaymentGateway;
