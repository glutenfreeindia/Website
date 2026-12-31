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
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart))
  } catch {
    alert('Your cart could not be saved. Please allow site storage or order directly on WhatsApp.')
    return
  }
  refreshCart()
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
      brand: product.brand,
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

function packOptions(product) {
  const weights = (product.weight || '').split(',').map(size => size.trim()).filter(Boolean)
  return weights.length > 1 ? weights : []
}

function packLabel(size) {
  const grams = /^(\d+)\s*g$/i.exec(size)
  if (!grams) return size
  return Number(grams[1]) % 1000 === 0 ? Number(grams[1]) / 1000 + ' kg' : grams[1] + ' g'
}

function orderLink(product, weight = product.weight, qty = 1) {
  const message = buildWhatsAppMessage([{ ...product, weight, qty }])
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`
}

function buildWhatsAppMessage(cart) {
  if (cart.length === 0) return null
  const lines = ['Hello! I would like to place an order.', '']
  cart.forEach((item, index) => {
    const brand = item.brand ? `(${item.brand}) ` : ''
    const size = item.weight ? ` — ${packLabel(item.weight)}` : ''
    const count = item.qty > 1 ? ` × ${item.qty}` : ''
    lines.push(`${index + 1}. ${brand}${item.name}${size}${count}`)
  })
  lines.push('', 'Please confirm availability and the total. Thank you!')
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
function refreshCart() {
  updateCartBadge()
  window.dispatchEvent(new Event('cart-change'))
}

window.addEventListener('pageshow', event => {
  if (event.persisted) refreshCart()
})
window.addEventListener('storage', event => {
  if (event.key === CART_KEY || event.key === null) refreshCart()
})
