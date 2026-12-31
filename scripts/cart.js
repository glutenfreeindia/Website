const SHOW_PRODUCT_PRICES = false

// Cart System - GFI Website
// Stores cart in localStorage as an array of { slug, name, qty, weight }

const CART_KEY = 'gfi_cart'
const WHATSAPP_NUMBER = '919871124465'

/* ─── Core Storage ──────────────────────────────────────────────── */

function getCart() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY))
    return Array.isArray(cart) ? cart.filter(item => item?.slug && Number.isSafeInteger(item.qty) && item.qty > 0) : []
  } catch {
    return []
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart))
  updateCartBadge()
}

function getCartItemCount() {
  return getCart().reduce((sum, item) => sum + item.qty, 0)
}

/* ─── Mutations ─────────────────────────────────────────────────── */

function addToCart(product, qty = 1, weight = null, price = null) {
  const cart = getCart()
  const key = weight ? `${product.slug}__${weight}` : product.slug
  const existing = cart.find(i => i.key === key)
  if (existing) {
    existing.qty += qty
    // Update price if provided (in case it changed)
    if (price) existing.price = price
  } else {
    cart.push({
      key,
      slug: product.slug,
      name: product.shortName || product.name,
      qty,
      weight: weight || '',
      price: price || '',
    })
  }
  saveCart(cart)
  return getCartItemCount()
}

function removeFromCart(key) {
  const cart = getCart().filter(i => i.key !== key)
  saveCart(cart)
}

function updateQty(key, qty) {
  if (qty <= 0) { removeFromCart(key); return }
  const cart = getCart()
  const item = cart.find(i => i.key === key)
  if (item) item.qty = qty
  saveCart(cart)
}

function clearCart() {
  saveCart([])
}

/* ─── Badge ─────────────────────────────────────────────────────── */

function updateCartBadge() {
  const count = getCartItemCount()
  document.querySelectorAll('.cart-badge').forEach(badge => {
    badge.textContent = count
    badge.style.display = count > 0 ? 'flex' : 'none'
  })
  // update cart button text on larger screens if needed
  document.querySelectorAll('.cart-nav-count').forEach(el => {
    el.textContent = count > 0 ? ` (${count})` : ''
  })
}

/* ─── WhatsApp ──────────────────────────────────────────────────── */

function buildWhatsAppMessage(cart) {
  if (cart.length === 0) return null
  let lines = ['Hello! I would like to place an order:\n']
  cart.forEach((item, idx) => {
    const weight = item.weight ? ` (${item.weight})` : ''
    const price = SHOW_PRODUCT_PRICES && item.price ? ` — ${item.price}` : ''
    lines.push(`${idx + 1}. ${item.name}${weight}${price} × ${item.qty}`)
  })
  lines.push('\nPlease let me know the total and how to proceed. Thank you!')
  return lines.join('\n')
}

function orderCartOnWhatsApp(cart = getCart()) {
  if (cart.length === 0) return
  const msg = buildWhatsAppMessage(cart)
  const url = `https://api.whatsapp.com/send?phone=${WHATSAPP_NUMBER}&text=${encodeURIComponent(msg)}`
  window.open(url, '_blank')
}

/* ─── Expose ─────────────────────────────────────────────────────── */

window.GFICart = {
  getCart,
  addToCart,
  removeFromCart,
  updateQty,
  clearCart,
  getCartItemCount,
  updateCartBadge,
  orderCartOnWhatsApp,
  buildWhatsAppMessage,
}

document.addEventListener('DOMContentLoaded', updateCartBadge)
window.addEventListener('pageshow', updateCartBadge)
window.addEventListener('storage', event => {
  if (event.key === CART_KEY || event.key === null) updateCartBadge()
})
