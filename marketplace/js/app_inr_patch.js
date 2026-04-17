/**
 * PATCH FILE — Apply these changes to your app.js
 * 
 * 1. Update initSubscribeModal() price references from $16.50 to ₹1,375
 * 2. Update the sidebar subscription price from $16.50 to ₹1,375
 * 3. The templates.js already has INR prices — no change needed for product prices
 * 
 * KEY CHANGES SUMMARY:
 * ─────────────────────────────────────────────────────────
 * In index.html sidebar:
 *   Change: $16.50 /month  →  ₹1,375 /month
 *   Change: Subscribe for $16.50/month → Subscribe for ₹1,375/month
 * 
 * In app.js initSubscribeModal():
 *   Change: $16.50 /month  →  ₹1,375 /month
 *   Change: btn-pay text   →  Subscribe for ₹1,375/month
 * 
 * In templates.js (already updated):
 *   PLANS.pro.price = 1375 (INR)
 * 
 * INSTRUCTIONS:
 * ─────────────────────────────────────────────────────────
 * Replace your existing data/templates.js with the new templates.js file.
 * Then apply the following find/replace in app.js and index.html:
 * 
 * In app.js — find initSubscribeModal function, update:
 *   "$16.50 <span>/month</span>"  →  "₹1,375 <span>/month</span>"
 *   "Subscribe for $16.50/month"  →  "Subscribe for ₹1,375/month"
 * 
 * In index.html — find sub-sidebar section, update:
 *   "$16.50"  →  "₹1,375"
 *   "Subscribe for $16.50/month" → "Subscribe for ₹1,375/month"
 * 
 * Product prices are stored in INR in templates.js (e.g., 2499, 4999)
 * The renderProducts() function in app.js uses: $${p.price}
 * Change the price display format to: ₹${p.price.toLocaleString('en-IN')}
 */

// ─── UPDATED PRICE FORMATTER (replace in app.js renderProducts function) ───
// Old: <span class="price">$${p.price}</span>
// New: <span class="price">₹${p.price.toLocaleString('en-IN')}</span>

// ─── UPDATED SUBSCRIBE MODAL (replace initSubscribeModal in app.js) ─────────
function initSubscribeModal_UPDATED() {
  const body = document.getElementById('subscribe-modal-body');
  if (!body) return;
  
  body.innerHTML = `
    <p style="font-size:13.5px;color:var(--txt-2);margin-bottom:20px">Unlock unlimited downloads, AI tools, and exclusive content.</p>

    <div class="plan-cards">
      <div class="plan-card" data-plan="free">
        <div class="plan-name">Free</div>
        <div class="plan-price-big">₹0 <span>forever</span></div>
        <ul class="plan-features">
          <li>3 downloads per month</li>
          <li>Basic assets</li>
          <li>Community support</li>
        </ul>
      </div>
      <div class="plan-card popular selected" data-plan="pro">
        <div class="plan-name">Pro ★</div>
        <div class="plan-price-big">₹1,375 <span>/month</span></div>
        <ul class="plan-features">
          <li>Unlimited downloads</li>
          <li>27M+ premium assets</li>
          <li>AI Tools (video, image, audio)</li>
          <li>Lifetime commercial license</li>
          <li>Priority support</li>
        </ul>
      </div>
    </div>

    <div id="payment-section">
      <div style="font-size:13px;font-weight:700;color:var(--txt);margin-bottom:14px">Payment Details</div>
      <div class="payment-form">
        <div class="card-input-wrap">
          <input type="text" id="card-number" placeholder="Card number (any 16 digits)" maxlength="19" />
          <div class="card-icons"><span class="card-icon">💳</span></div>
        </div>
        <div class="payment-row">
          <div class="card-input-wrap"><input type="text" id="card-expiry" placeholder="MM/YY" maxlength="5" /></div>
          <div class="card-input-wrap"><input type="text" id="card-cvc" placeholder="CVC" maxlength="3" /></div>
        </div>
        <div class="card-input-wrap"><input type="text" id="card-name" placeholder="Name on card" /></div>
        <div class="secure-note">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          Payments are simulated — no real charges. Demo only.
        </div>
        <button class="btn-full btn-accent" id="btn-pay">Subscribe for ₹1,375/month</button>
        <div id="pay-error" class="form-error mt-8" style="display:none"></div>
      </div>
    </div>`;

  // Plan selection
  body.querySelectorAll('.plan-card').forEach(card => {
    card.addEventListener('click', () => {
      body.querySelectorAll('.plan-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      const selectedPlan = card.dataset.plan;
      const paySection = document.getElementById('payment-section');
      if (paySection) paySection.style.display = selectedPlan === 'pro' ? 'block' : 'none';
    });
  });

  // Card number formatting
  document.getElementById('card-number')?.addEventListener('input', function() {
    this.value = this.value.replace(/\D/g,'').replace(/(\d{4})/g,'$1 ').trim().slice(0,19);
  });
  document.getElementById('card-expiry')?.addEventListener('input', function() {
    this.value = this.value.replace(/\D/g,'').replace(/(\d{2})(\d)/, '$1/$2').slice(0,5);
  });
}

export { initSubscribeModal_UPDATED };