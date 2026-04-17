/**
 * store.js — Client-side backend using localStorage.
 * Manages Cart state and custom Products.
 */

// Cart Store
export const CartStore = {
  getItems: () => JSON.parse(localStorage.getItem('cart') || '[]'),
  
  save: (items) => {
    localStorage.setItem('cart', JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('cart:updated', { detail: items }));
  },
  
  add: (product) => {
    const items = CartStore.getItems();
    const existing = items.find(i => i.id === product.id);
    if (existing) {
      existing.quantity += 1;
    } else {
      items.push({ ...product, quantity: 1 });
    }
    CartStore.save(items);
  },
  
  remove: (id) => {
    const items = CartStore.getItems().filter(i => i.id !== id);
    CartStore.save(items);
  },
  
  updateQuantity: (id, quantity) => {
    if (quantity <= 0) {
      CartStore.remove(id);
      return;
    }
    const items = CartStore.getItems();
    const item = items.find(i => i.id === id);
    if (item) {
      item.quantity = quantity;
      CartStore.save(items);
    }
  },
  
  clear: () => CartStore.save([]),
  
  getTotal: () => CartStore.getItems().reduce((sum, item) => sum + (item.price * item.quantity), 0),
  
  getCount: () => CartStore.getItems().reduce((sum, item) => sum + item.quantity, 0)
};

// Product Store
export const ProductStore = {
  getCustomProducts: () => JSON.parse(localStorage.getItem('custom_products') || '[]'),
  
  save: (products) => {
    localStorage.setItem('custom_products', JSON.stringify(products));
    window.dispatchEvent(new CustomEvent('products:updated'));
  },
  
  add: (product) => {
    const products = ProductStore.getCustomProducts();
    // Generate a unique ID
    const newProduct = {
      ...product,
      id: 'custom-' + Date.now().toString()
    };
    products.push(newProduct);
    ProductStore.save(products);
    return newProduct;
  }
};
