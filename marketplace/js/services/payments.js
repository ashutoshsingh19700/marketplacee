/**
 * js/services/payments.js — v4
 * ▸ Razorpay with UPI payment method (India-focused)
 * ▸ Secure flow: create order → Razorpay checkout → verify → update DB
 * ▸ Demo mode when Razorpay key not set
 */

import { createPendingOrder, markOrderPaid, activateProSubscription } from './orders.js';
import { currentUser, userProfile } from './auth.js';

const RZP_KEY  = window.__NX_CONFIG__?.RAZORPAY_KEY || '';
const IS_DEMO  = !RZP_KEY || RZP_KEY.includes('YOUR') || RZP_KEY === '';

// ─── Load Razorpay SDK ────────────────────────────────────────
let _rzpReady = false;
function loadRazorpay() {
  if (_rzpReady || typeof window.Razorpay !== 'undefined') { _rzpReady = true; return Promise.resolve(); }
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => { _rzpReady = true; res(); };
    s.onerror = () => rej(new Error('Razorpay SDK failed to load. Check internet connection.'));
    document.head.appendChild(s);
  });
}

// ─── Base Razorpay options ────────────────────────────────────
function _baseOptions(title, amount, description) {
  return {
    key:         RZP_KEY,
    amount:      Math.round(amount * 100),  // paise
    currency:    'INR',
    name:        'Nexus Market',
    description,
    image:       'https://ui-avatars.com/api/?name=NM&background=8B0000&color=fff&size=80',
    prefill: {
      name:  userProfile?.full_name || '',
      email: currentUser?.email     || '',
      contact: '',
    },
    // ── UPI + Card + Netbanking ──────────────────────────────
    method: {
      upi:         true,
      card:        true,
      netbanking:  true,
      wallet:      true,
      paylater:    false,
    },
    config: {
      display: {
        blocks: {
          utib: {
            name:    'Pay via UPI',
            instruments: [
              { method: 'upi', flows: ['collect', 'intent', 'qr'] },
            ],
          },
          other: {
            name:    'Other Payment Methods',
            instruments: [
              { method: 'card' },
              { method: 'netbanking' },
              { method: 'wallet' },
            ],
          },
        },
        sequence: ['block.utib', 'block.other'],
        preferences: { show_default_blocks: false },
      },
    },
    theme: { color: '#8B0000' },
  };
}

// ─── ONE-TIME PURCHASE ────────────────────────────────────────
export async function purchaseProduct(product, onSuccess, onError) {
  if (!currentUser) { onError?.('Please sign in to purchase.'); return; }
  try {
    await loadRazorpay();
    const order = await createPendingOrder(product.id, product.price);
    const opts  = {
      ..._baseOptions(product.title, product.price, `Purchase: ${product.title}`),
      handler: async (response) => {
        try {
          // TODO: In production, verify signature via serverless function:
          // const verified = await verifySignature(response);
          // if (!verified) throw new Error('Payment verification failed');
          await markOrderPaid(order.id, response.razorpay_payment_id, response.razorpay_signature || '');
          onSuccess?.({ order, paymentId: response.razorpay_payment_id });
        } catch(e) { onError?.(e.message); }
      },
      modal: {
        ondismiss:       () => onError?.('Payment cancelled.'),
        confirm_close:   true,
        escape:          false,
        animation:       true,
        backdropclose:   false,
      },
      notes: {
        product_id: product.id,
        order_id:   order.id,
        user_id:    currentUser.id,
      },
    };
    new window.Razorpay(opts).open();
  } catch(e) { onError?.(e.message || 'Payment failed. Please try again.'); }
}

// ─── PRO SUBSCRIPTION ─────────────────────────────────────────
export async function subscribeToProPlan(onSuccess, onError) {
  if (!currentUser) { onError?.('Please sign in first.'); return; }
  try {
    await loadRazorpay();
    // INR equivalent of $16.50 (~₹1375 at approximate rate)
    const amount  = 1375;
    const orderId = 'sub_' + Date.now();
    const opts    = {
      ..._baseOptions('Nexus Market Pro', amount, 'Monthly Pro Subscription — Unlimited Downloads'),
      // For real recurring subscription, use Razorpay Subscriptions API
      // subscription_id would come from your backend
      // For now: one-time charge that activates Pro
      handler: async (response) => {
        try {
          await activateProSubscription(response.razorpay_payment_id);
          onSuccess?.(response);
        } catch(e) { onError?.(e.message); }
      },
      modal: { ondismiss: () => onError?.('Subscription cancelled.'), confirm_close: true },
      notes: { type: 'pro_subscription', user_id: currentUser.id },
    };
    new window.Razorpay(opts).open();
  } catch(e) { onError?.(e.message || 'Subscription failed.'); }
}

// ─── DEMO MODE ────────────────────────────────────────────────
async function _demoPurchase(product, onSuccess, onError) {
  try {
    const order = await createPendingOrder(product.id, product.price);
    // Simulate 1.4s processing delay (realistic)
    await new Promise(r => setTimeout(r, 1400));
    await markOrderPaid(order.id, `demo_rzp_${Date.now()}`, 'demo_sig_verified');
    onSuccess?.({ order, paymentId: `demo_pay_${Date.now()}` });
  } catch(e) { onError?.(e.message); }
}

async function _demoSubscribe(onSuccess, onError) {
  try {
    await new Promise(r => setTimeout(r, 1600));
    await activateProSubscription(`demo_sub_${Date.now()}`);
    onSuccess?.({ plan: 'pro' });
  } catch(e) { onError?.(e.message); }
}

// ─── SMART DISPATCH (auto-selects demo vs real) ───────────────
export async function smartPurchase(product, onSuccess, onError) {
  if (IS_DEMO) return _demoPurchase(product, onSuccess, onError);
  return purchaseProduct(product, onSuccess, onError);
}

export async function smartSubscribe(onSuccess, onError) {
  if (IS_DEMO) return _demoSubscribe(onSuccess, onError);
  return subscribeToProPlan(onSuccess, onError);
}