/**
 * admin.js — Modal form to "Upload Template" (add new product).
 */
import { ProductStore } from './store.js';

export function initAdminModal() {
  const triggerBtns = document.querySelectorAll('.btn-upload-template, .btn-nav-cta:not(.subscribe)'); 
  const overlay = document.getElementById('admin-modal');
  
  if (!overlay) return;
  
  if (!overlay.innerHTML.trim()) {
    overlay.innerHTML = `
      <div class="modal-backdrop"></div>
      <div class="modal-panel">
        <div class="modal-header">
          <h2>Add New Product</h2>
          <button class="modal-close" aria-label="Close modal">✕</button>
        </div>
        <form id="add-product-form" class="modal-body">
          <div class="form-group">
            <label for="p-title">Product Title</label>
            <input type="text" id="p-title" required placeholder="e.g. Acme Dashboard" />
          </div>
          <div class="form-group">
            <label for="p-category">Category</label>
            <select id="p-category" required>
              <option value="UI Kits">UI Kits</option>
              <option value="Templates">Templates</option>
              <option value="WordPress">WordPress</option>
              <option value="Fonts">Fonts</option>
              <option value="Icons">Icons</option>
              <option value="Graphics">Graphics</option>
              <option value="Motion Graphics">Motion Graphics</option>
              <option value="Audio">Audio</option>
              <option value="Photography">Photography</option>
            </select>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="p-price">Price ($)</label>
              <input type="number" id="p-price" required min="0" step="0.01" placeholder="29.00" />
            </div>
            <div class="form-group">
              <label for="p-badge">Badge (Optional)</label>
              <input type="text" id="p-badge" placeholder="e.g. New, Bestseller" />
            </div>
          </div>
          <div class="form-group">
            <label for="p-image">Image URL</label>
            <input type="url" id="p-image" required placeholder="https://..." value="https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=600&q=80"/>
          </div>
          <div class="form-group">
            <label for="p-desc">Description</label>
            <textarea id="p-desc" required rows="3" placeholder="Describe the product..."></textarea>
          </div>
          <div class="form-row">
             <div class="form-group">
                <label for="p-author">Author Name</label>
                <input type="text" id="p-author" required placeholder="Your Name" value="Nexus Creator"/>
             </div>
             <div class="form-group">
                <label for="p-tags">Tags (comma separated)</label>
                <input type="text" id="p-tags" required placeholder="design, ui, kit" />
             </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-secondary modal-cancel">Cancel</button>
            <button type="submit" class="btn-primary">Add Product</button>
          </div>
        </form>
      </div>
    `;
  }

  const backdrop = overlay.querySelector('.modal-backdrop');
  const closeBtn = overlay.querySelector('.modal-close');
  const cancelBtn = overlay.querySelector('.modal-cancel');
  const form = overlay.querySelector('#add-product-form');
  
  function openModal(e) {
    if(e) e.preventDefault();
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  
  function closeModal() {
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    form.reset(); // clear form
  }
  
  document.querySelectorAll('.btn-upload-template').forEach(btn => btn.addEventListener('click', openModal));
  backdrop.addEventListener('click', closeModal);
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const newProduct = {
      title: document.getElementById('p-title').value,
      category: document.getElementById('p-category').value,
      price: parseFloat(document.getElementById('p-price').value),
      badge: document.getElementById('p-badge').value || null,
      image: document.getElementById('p-image').value,
      description: document.getElementById('p-desc').value,
      author: document.getElementById('p-author').value,
      tags: document.getElementById('p-tags').value.split(',').map(s => s.trim()),
      rating: 5.0, // Default for new products
      reviews: 0,
      sales: 0,
      authorAvatar: 'https://i.pravatar.cc/40?img=' + Math.floor(Math.random() * 70),
      updated: new Date().toISOString().split('T')[0],
      features: ["Premium Quality", "Dedicated Support", "Free Updates"]
    };
    
    ProductStore.add(newProduct);
    closeModal();
    
    // Optional: show a toast notification
    alert('Product added successfully!');
  });
}
