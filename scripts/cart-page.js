document.addEventListener('DOMContentLoaded', renderCartPage)
window.addEventListener('catalog-ready', renderCartPage)
window.addEventListener('storage', event => {
  if (event.key === CART_KEY || event.key === null) renderCartPage()
})

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
})

function unitPrice(product, weight) {
  if (!product || !product.price) return null
  const weights = (product.weight || '').split(',').map(w => w.replace(/\s/g, '').toLowerCase())
  const prices = product.price.split(/,\s*(?=₹)/)
  const index = weights.indexOf((weight || '').replace(/\s/g, '').toLowerCase())
  if (weights.length > 1 && prices.length !== weights.length) return null
  if (index < 0 && weight) return null
  const raw = (prices[index < 0 ? 0 : index] || '').trim()
  if (!/^₹?\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)) return null
  return Math.round(Number(raw.replace(/[₹,\s]/g, '')) * 100)
}

function renderCartPage() {
  const container = document.getElementById('cartContent')
  if (!container) return

  const cart = window.GFICart.getCart()

  const categories = window.productsData?.categories || []
  const products = new Map(categories.flatMap(category => category.products.map(p => [p.slug, p])))
  if (cart.length === 0) {
    const browse = categories.filter(c => ['Our Bakery', 'Breads', 'Pastas & Noodles'].includes(c.name))
      .map(c => `<a class="cart-category" href="products.html?category=${encodeURIComponent(c.slug)}">
        <img src="${escHtml(c.image)}" alt=""><span>${escHtml(c.name)}</span></a>`).join('')

    container.innerHTML = `
      <div class="cart-empty">
        <i class="fas fa-shopping-basket"></i>
        <h2>Your cart is empty</h2>
        <p>Browse our products and add items to your cart.</p>
        <a href="products.html" class="btn-browse">
          <i class="fas fa-store"></i>
          Browse Products
        </a>
      </div>
      ${browse ? `<div class="cart-categories">${browse}</div>` : ''}
    `
    return
  }

  const totalItems = cart.reduce((s, i) => s + i.qty, 0)

  let subtotal = 0
  let quotedQty = 0
  const orderLines = []
  const itemsHtml = cart.map(item => {
    const product = products.get(item.slug)
    const img = product?.image
    const price = SHOW_PRODUCT_PRICES ? unitPrice(product, item.weight) : null
    if (price === null) quotedQty += item.qty
    else subtotal += price * item.qty
    orderLines.push({ ...item, price: price === null ? 'Price on request' : money.format(price / 100) })
    const imgEl = img
      ? `<img src="${escHtml(img)}" alt="${escHtml(item.name)}" onerror="handleImageError(this)">`
      : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#ccc;font-size:1.5rem;"><i class="fas fa-box-open"></i></div>`

    const priceHtml = price === null ? 'Price on request' : money.format(price / 100) + ' each'
    const lineTotal = price === null ? '' : money.format(price * item.qty / 100)
    return `
      <div class="cart-item-card" data-key="${escHtml(item.key)}">
        <div class="cart-item-image">${imgEl}</div>
        <div class="cart-item-info">
          <div class="cart-item-name">${escHtml(item.name)}</div>
          <div class="cart-item-meta">
            ${item.weight ? `<span class="cart-item-weight">${escHtml(item.weight)}</span>` : ''}
            ${SHOW_PRODUCT_PRICES ? priceHtml : ''}
          </div>
        </div>
        <div class="cart-item-controls">
          <strong class="line-total">${lineTotal}</strong>
          <div class="qty-control">
            <button class="qty-btn qty-minus" data-key="${escHtml(item.key)}" aria-label="Decrease quantity">−</button>
            <span class="qty-value">${item.qty}</span>
            <button class="qty-btn qty-plus" data-key="${escHtml(item.key)}" aria-label="Increase quantity">+</button>
          </div>
          <button class="btn-remove-item" data-key="${escHtml(item.key)}" aria-label="Remove item" title="Remove">
            Remove
          </button>
        </div>
      </div>
    `
  }).join('')

  container.innerHTML = `
    <div class="cart-header-row">
      <div>
        <span class="cart-title">Your selection</span>
        <span class="cart-item-count"> · ${totalItems} item${totalItems !== 1 ? 's' : ''}</span>
      </div>
      <button class="btn-clear-cart" id="clearCartBtn">
        <i class="fas fa-times"></i> Clear All
      </button>
    </div>

    <div class="cart-items-list" id="cartItemsList">
      ${itemsHtml}
    </div>

    <div class="cart-summary">
      <h2>Order summary</h2>
      <div class="cart-summary-info">
        <span class="cart-summary-label">Items</span>
        <span class="cart-summary-count">${totalItems}</span>
      </div>
      ${SHOW_PRODUCT_PRICES ? `<div class="cart-summary-info cart-total">
        <span>${quotedQty && quotedQty < totalItems ? 'Priced items subtotal' : 'Item total'}</span>
        <strong>${quotedQty === totalItems ? 'On request' : money.format(subtotal / 100)}</strong>
      </div>` : ''}
      <div class="cart-summary-note">
        <i class="fas fa-info-circle"></i>
        ${SHOW_PRODUCT_PRICES && quotedQty ? `We'll confirm pricing for ${quotedQty} ${quotedQty === 1 ? 'item' : 'items'} on WhatsApp.` : 'Delivery and availability are confirmed on WhatsApp.'}
      </div>
      <button class="btn-order-whatsapp" id="orderWhatsappBtn">
        <i class="fab fa-whatsapp"></i>
        Order on WhatsApp
      </button>
      <a href="products.html" class="btn-continue-shopping">
        <i class="fas fa-arrow-left"></i>
        Continue Shopping
      </a>
    </div>
  `

  // ── Event Listeners ──────────────────────────────────────────────

  document.getElementById('orderWhatsappBtn')?.addEventListener('click', () => {
    window.GFICart.orderCartOnWhatsApp(orderLines)
  })

  document.getElementById('clearCartBtn')?.addEventListener('click', () => {
    if (confirm('Remove all items from your cart?')) {
      window.GFICart.clearCart()
      renderCartPage()
    }
  })

  document.getElementById('cartItemsList')?.addEventListener('click', e => {
    const btn = e.target.closest('button')
    if (!btn) return

    const key = btn.getAttribute('data-key')

    if (btn.classList.contains('qty-minus')) {
      const cart = window.GFICart.getCart()
      const item = cart.find(i => i.key === key)
      if (!item) return
      if (item.qty <= 1) {
        if (confirm(`Remove "${item.name}" from cart?`)) {
          window.GFICart.removeFromCart(key)
          renderCartPage()
        }
      } else {
        window.GFICart.updateQty(key, item.qty - 1)
        renderCartPage()
      }
    }

    if (btn.classList.contains('qty-plus')) {
      const cart = window.GFICart.getCart()
      const item = cart.find(i => i.key === key)
      if (!item) return
      window.GFICart.updateQty(key, item.qty + 1)
      renderCartPage()
    }

    if (btn.classList.contains('btn-remove-item')) {
      const cart = window.GFICart.getCart()
      const item = cart.find(i => i.key === key)
      if (item && confirm(`Remove "${item.name}" from cart?`)) {
        window.GFICart.removeFromCart(key)
        renderCartPage()
      }
    }
  })
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
