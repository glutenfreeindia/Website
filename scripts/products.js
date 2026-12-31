// Products page JavaScript

let currentCategory = null
let allProducts = []
let baseUrl = ""

// The catalog, modal and grid must all be ready before processing deep links.
window.addEventListener("catalog-ready", () => {
  baseUrl = new URL("products.html", window.location.href).href
  initializeProductDetailModal()
  initializeProductsPage()
  window.addEventListener("popstate", handleURLRouting)
}, { once: true })

function selectedCartItem(cart, product, weight) {
  const hasPacks = packOptions(product).length > 0
  return cart.find(item => item.slug === product.slug && (!hasPacks || item.weight === weight))
}

function changeQuantity(product, weight, delta) {
  const item = selectedCartItem(window.GFICart.getCart(), product, weight)
  if (item) window.GFICart.updateQty(item.key, item.qty + delta)
  else if (delta > 0) window.GFICart.addToCart(product, 1, weight)
}

function initializeProductDetailModal() {
  const modal = document.getElementById("productDetailModal")
  const closeBtn = document.getElementById("productDetailClose")
  const backdrop = modal?.querySelector(".product-detail-modal-backdrop")
  const productsGrid = document.getElementById("productsGrid")
  let currentImageIndex = 0
  let currentProduct = null
  let refreshModal = null
  window.addEventListener('cart-change', () => refreshModal?.())

  if (!modal || !productsGrid) return

  // Expose to window for URL routing
  window.openProductModal = function(product, options = {}) {
    openModal(product, options);
  };
  window.closeProductModal = function(options = {}) {
    closeModal(options);
  };

  function openModal(product, options = {}) {
    const { updateUrl = true } = options;

    currentProduct = product
    currentImageIndex = 0

    // Get images array — prefer new `images` array, fallback to legacy fields
    const images = []
    if (product.images && product.images.length > 0) {
      product.images.forEach((src, i) => {
        if (src && src.trim() !== "") {
          images.push({ src, alt: i === 0 ? product.name : `${product.name} - Image ${i + 1}` })
        }
      })
    } else {
      if (product.image && product.image.trim() !== "") {
        images.push({ src: product.image, alt: product.name })
      }
      if (product.ingredientsImage && product.ingredientsImage.trim() !== "") {
        images.push({ src: product.ingredientsImage, alt: `${product.name} - Ingredients` })
      }
      if (product.secondaryImages && product.secondaryImages.length > 0) {
        product.secondaryImages.forEach((src, i) => {
          if (src && src.trim() !== "") {
            images.push({ src, alt: `${product.name} - Additional Image ${i + 1}` })
          }
        })
      }
    }

    // Update modal content - hide elements if empty
    document.getElementById("productDetailName").textContent = product.shortName || product.name || "Product"
    
    const tags = document.getElementById('productDetailTags')
    tags.replaceChildren()
    if (product.brand) {
      const brand = document.createElement('span')
      brand.className = 'product-tag brand-tag'
      brand.textContent = product.brand
      tags.append(brand)
    }

    const sizes = packOptions(product)
    const selectedPack = window.GFICart.getCart().find(item =>
      item.slug === product.slug && sizes.includes(item.weight))
    let currentWeight = selectedPack?.weight || sizes[0] || product.weight || ''
    if (!sizes.length && currentWeight) {
      const weight = document.createElement('span')
      weight.className = 'product-tag'
      weight.textContent = packLabel(currentWeight)
      tags.append(weight)
    }
    const variants = document.getElementById('productDetailVariants')
    variants.replaceChildren()
    variants.classList.toggle('active', sizes.length > 0)
    for (const size of sizes) {
      const button = document.createElement('button')
      button.className = 'product-variant-btn'
      button.textContent = packLabel(size)
      button.onclick = () => {
        currentWeight = size
        syncModalCart()
      }
      variants.append(button)
    }

    // Description - hide if empty
    const descEl = document.getElementById("productDetailDescription")
    const hasDesc = product.description && product.description.trim() !== "";
    if (hasDesc) {
      descEl.textContent = product.description
      descEl.style.display = "block"
    } else {
      descEl.style.display = "none"
    }

    // Ingredients - hide if empty
    const ingrEl = document.getElementById("productDetailIngredients")
    ingrEl.replaceChildren()
    for (const [label, value] of [
      ['Ingredients', product.ingredients || 'Please see the ingredient list on the pack.'],
      ['Allergen information', product.allergenStatement],
      ['Shelf life', product.shelfLife],
    ]) {
      if (!value) continue
      const line = document.createElement('p')
      const title = document.createElement('strong')
      title.textContent = label + ': '
      line.append(title, value)
      ingrEl.append(line)
    }
    const hasIngr = ingrEl.childElementCount > 0
    ingrEl.style.display = hasIngr ? 'block' : 'none'

    // Text Wrapper - hide if both empty
    const textWrapEl = document.querySelector(".product-detail-text-wrap")
    if (textWrapEl) {
      if (hasDesc || hasIngr) {
        textWrapEl.style.display = "flex"
      } else {
        textWrapEl.style.display = "none"
      }
    }

    // Modal Share Button
    const modalShareBtn = document.getElementById("modalShareBtn")
    if (modalShareBtn) {
      modalShareBtn.onclick = (e) => shareProduct(product.slug, e);
    }
    
    const addButton = document.getElementById('modalAddToCartBtn')
    const orderBtn = document.getElementById('productDetailOrderBtn')
    const stepper = document.getElementById('modalQtyStepper')
    const viewCart = document.getElementById('modalViewCart')
    const plus = document.getElementById('modalQtyPlus')
    const minus = document.getElementById('modalQtyMinus')
    function syncModalCart() {
      Array.from(variants.children).forEach((button, index) => {
        const selected = sizes[index] === currentWeight
        button.classList.toggle('active', selected)
        button.setAttribute('aria-pressed', String(selected))
      })
      const cart = window.GFICart.getCart()
      const item = selectedCartItem(cart, product, currentWeight)
      const qty = item?.qty || 0
      const focused = document.activeElement
      addButton.hidden = qty > 0
      stepper.classList.toggle('active', qty > 0)
      document.getElementById('modalQtyVal').textContent = qty
      viewCart.hidden = !cart.length
      viewCart.textContent = `View cart (${cart.reduce((sum, item) => sum + item.qty, 0)})`
      orderBtn.href = orderLink(product, currentWeight, qty || 1)
      if (qty && focused === addButton) plus.focus()
      if (!qty && stepper.contains(focused)) addButton.focus()
    }
    addButton.onclick = plus.onclick = () => changeQuantity(product, currentWeight, 1)
    minus.onclick = () => changeQuantity(product, currentWeight, -1)
    refreshModal = syncModalCart
    syncModalCart()

    // Update carousel - only show if we have images and more than one image
    updateCarousel(images)

    const alreadyOpen = modal.open
    if (!alreadyOpen) {
      document.body.classList.add("modal-open")
      modal.showModal()
    }
    modal.querySelector('.product-detail-card').scrollTop = 0
    modal.querySelector('.product-detail-scrollable').scrollTop = 0

    if (updateUrl) {
      const newUrl = new URL(window.location)
      newUrl.searchParams.set("product", product.slug)
      // Browsing adjacent products stays within one dialog history entry.
      if (alreadyOpen) history.replaceState(history.state, "", newUrl)
      else history.pushState({ modalOpen: true }, "", newUrl)
    }
  }

  function closeModal({ updateUrl = true } = {}) {
    if (!modal.open) return
    closeShareMenu()
    modal.close()
    document.body.classList.remove("modal-open")
    currentProduct = null
    refreshModal = null
    currentImageIndex = 0

    if (updateUrl) {
      if (history.state?.modalOpen) {
        history.back()
      } else {
        const newUrl = new URL(window.location)
        newUrl.searchParams.delete("product")
        history.replaceState(history.state, "", newUrl)
      }
    }
  }

  function updateCarousel(images) {
    const carouselContainer = document.querySelector(".product-detail-image-carousel")
    const carouselImages = document.getElementById("carouselImages")
    const carouselIndicators = document.getElementById("carouselIndicators")
    const carouselThumbnails = document.getElementById("carouselThumbnails")

    if (!carouselImages || !carouselIndicators || !carouselContainer) return

    // Clear existing content
    carouselImages.innerHTML = ""
    carouselIndicators.innerHTML = ""
    if (carouselThumbnails) carouselThumbnails.innerHTML = ""

    const card = modal.querySelector(".product-detail-card")
    
    if (images.length === 0) {
      carouselContainer.style.display = "none"
      if (card) card.classList.add("no-image")
      if (carouselThumbnails) carouselThumbnails.classList.remove("visible")
      return
    }

    carouselContainer.style.display = "flex"
    if (card) card.classList.remove("no-image")

    // Create image elements
    images.forEach((img, index) => {
      const imgElement = document.createElement("img")
      imgElement.src = img.src
      imgElement.alt = img.alt
      imgElement.classList.add("carousel-image")
      if (index === 0) imgElement.classList.add("active")
      carouselImages.appendChild(imgElement)

      // Create indicator only if more than one image
      if (images.length > 1) {
        const indicator = document.createElement("button")
        indicator.classList.add("carousel-indicator")
        if (index === 0) indicator.classList.add("active")
        indicator.setAttribute("aria-label", `Go to image ${index + 1}`)
        indicator.addEventListener("click", () => goToImage(index))
        carouselIndicators.appendChild(indicator)
      }
    })

    // Create thumbnail strip if more than one image
    if (carouselThumbnails) {
      if (images.length > 1) {
        images.forEach((img, index) => {
          const thumb = document.createElement("button")
          thumb.classList.add("carousel-thumbnail")
          if (index === 0) thumb.classList.add("active")
          thumb.setAttribute("aria-label", `View image ${index + 1}`)

          const thumbImg = document.createElement("img")
          thumbImg.src = img.src
          thumbImg.alt = img.alt
          thumb.appendChild(thumbImg)

          thumb.addEventListener("click", (e) => {
            e.stopPropagation()
            goToImage(index)
          })
          carouselThumbnails.appendChild(thumb)
        })
        carouselThumbnails.classList.add("visible")
      } else {
        carouselThumbnails.classList.remove("visible")
      }
    }

    // Show/hide arrows and indicators based on number of images
    const prevBtn = document.getElementById("carouselPrev")
    const nextBtn = document.getElementById("carouselNext")
    if (prevBtn) prevBtn.style.display = images.length > 1 ? "flex" : "none"
    if (nextBtn) nextBtn.style.display = images.length > 1 ? "flex" : "none"
    if (carouselIndicators) carouselIndicators.style.display = images.length > 1 ? "flex" : "none"

    currentImageIndex = 0
  }

  function goToImage(index, direction) {
    const images = document.querySelectorAll(".carousel-image")
    const indicators = document.querySelectorAll(".carousel-indicator")
    const thumbnails = document.querySelectorAll(".carousel-thumbnail")
    if (images.length === 0 || index === currentImageIndex) return

    const dir = direction || (index > currentImageIndex ? 'next' : 'prev')

    // Clear all inline styles and classes from every image
    images.forEach(img => {
      img.style.transform = ""
      img.style.opacity = ""
      img.classList.remove("active", "exit-left", "exit-right")
    })

    // Old image: exits in opposite direction
    const oldImg = images[currentImageIndex]
    if (oldImg) {
      oldImg.classList.add(dir === 'next' ? "exit-left" : "exit-right")
    }

    // New image: start offscreen, then animate in
    const newImg = images[index]
    if (newImg) {
      // Set starting position class (opposite of exit direction)
      newImg.classList.add(dir === 'next' ? "exit-right" : "exit-left")
      // Force layout, then switch to active
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          newImg.classList.remove("exit-left", "exit-right")
          newImg.classList.add("active")
        })
      })
    }

    // Update indicators
    indicators.forEach((ind, i) => ind.classList.toggle("active", i === index))

    // Update thumbnails and auto-scroll
    thumbnails.forEach((thumb, i) => thumb.classList.toggle("active", i === index))
    if (thumbnails.length > 0 && thumbnails[index]) {
      const container = document.getElementById("carouselThumbnails")
      if (container) {
        const thumb = thumbnails[index]
        const containerRect = container.getBoundingClientRect()
        const thumbRect = thumb.getBoundingClientRect()
        const scrollLeft = thumb.offsetLeft - container.offsetLeft - (containerRect.width / 2) + (thumbRect.width / 2)
        container.scrollTo({ left: scrollLeft, behavior: "smooth" })
      }
    }

    currentImageIndex = index
  }

  function nextImage() {
    const images = document.querySelectorAll(".carousel-image")
    if (images.length <= 1) return
    goToImage((currentImageIndex + 1) % images.length, 'next')
  }

  function prevImage() {
    const images = document.querySelectorAll(".carousel-image")
    if (images.length <= 1) return
    goToImage((currentImageIndex - 1 + images.length) % images.length, 'prev')
  }

  // ---- Image carousel touch/drag ----
  const carouselImagesEl = document.getElementById("carouselImages")
  if (carouselImagesEl) {
    let startX = 0, startY = 0, isDragging = false, locked = false, isHoriz = false

    carouselImagesEl.addEventListener("touchstart", e => {
      const imgs = document.querySelectorAll(".carousel-image")
      if (imgs.length <= 1) return
      startX = e.touches[0].clientX
      startY = e.touches[0].clientY
      isDragging = true; locked = false; isHoriz = false
      carouselImagesEl.classList.add("no-transition")
    }, { passive: true })

    carouselImagesEl.addEventListener("touchmove", e => {
      if (!isDragging) return
      const dx = e.touches[0].clientX - startX
      const dy = e.touches[0].clientY - startY
      if (!locked) {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          locked = true
          isHoriz = Math.abs(dx) > Math.abs(dy)
        }
        return
      }
      if (!isHoriz) { isDragging = false; carouselImagesEl.classList.remove("no-transition"); return }

      const imgs = document.querySelectorAll(".carousel-image")
      const w = carouselImagesEl.offsetWidth
      // Move current image
      const cur = imgs[currentImageIndex]
      if (cur) { cur.style.transform = `translateX(${dx}px)`; cur.style.opacity = "1" }
      // Peek adjacent image
      if (dx < 0) {
        const ni = (currentImageIndex + 1) % imgs.length
        if (imgs[ni]) { imgs[ni].style.transform = `translateX(${w + dx}px)`; imgs[ni].style.opacity = "1" }
      } else {
        const pi = (currentImageIndex - 1 + imgs.length) % imgs.length
        if (imgs[pi]) { imgs[pi].style.transform = `translateX(${-w + dx}px)`; imgs[pi].style.opacity = "1" }
      }
    }, { passive: true })

    carouselImagesEl.addEventListener("touchend", e => {
      if (!isDragging || !isHoriz) { isDragging = false; carouselImagesEl.classList.remove("no-transition"); return }
      isDragging = false
      carouselImagesEl.classList.remove("no-transition")
      const dx = e.changedTouches[0].clientX - startX
      const w = carouselImagesEl.offsetWidth
      const imgs = document.querySelectorAll(".carousel-image")

      if (Math.abs(dx) > w * 0.2) {
        // Commit slide
        if (dx < 0) goToImage((currentImageIndex + 1) % imgs.length, 'next')
        else goToImage((currentImageIndex - 1 + imgs.length) % imgs.length, 'prev')
      } else {
        // Snap back — clean up inline styles
        imgs.forEach((img, i) => {
          img.style.transform = ""
          img.style.opacity = ""
          if (i === currentImageIndex) { img.classList.add("active") }
          else { img.classList.remove("active") }
        })
      }
    }, { passive: true })
  }

  // ---- Product-level swipe (swipe on card content to go to next/prev product) ----
  const detailContent = modal.querySelector(".product-detail-content")
  if (detailContent) {
    let pStartX = 0, pStartY = 0, pDragging = false, pLocked = false, pIsHoriz = false

    detailContent.addEventListener("touchstart", e => {
      pStartX = e.touches[0].clientX
      pStartY = e.touches[0].clientY
      pDragging = true; pLocked = false; pIsHoriz = false
    }, { passive: true })

    detailContent.addEventListener("touchmove", e => {
      if (!pDragging) return
      const dx = e.touches[0].clientX - pStartX
      const dy = e.touches[0].clientY - pStartY
      if (!pLocked) {
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
          pLocked = true
          pIsHoriz = Math.abs(dx) > Math.abs(dy)
        }
      }
    }, { passive: true })

    detailContent.addEventListener("touchend", e => {
      if (!pDragging || !pIsHoriz) { pDragging = false; return }
      pDragging = false
      const dx = e.changedTouches[0].clientX - pStartX
      if (Math.abs(dx) < 60) return // minimum swipe distance

      navigateProduct(dx < 0 ? 'next' : 'prev')
    }, { passive: true })
  }

  modal.addEventListener("cancel", event => {
    event.preventDefault()
    if (modal.querySelector('.share-menu')) return closeShareMenu()
    closeModal()
  })

  if (closeBtn) {
    closeBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      closeModal()
    })
  }

  // Next/Prev Product Navigation
  function navigateProduct(direction) {
    const currentProducts = getFilteredProducts()
    if (!currentProducts || currentProducts.length <= 1 || !currentProduct) return

    const currentIdx = currentProducts.findIndex(p => p.slug === currentProduct.slug)
    if (currentIdx === -1) return

    let targetIdx
    if (direction === 'next') {
      targetIdx = (currentIdx + 1) % currentProducts.length
    } else {
      targetIdx = (currentIdx - 1 + currentProducts.length) % currentProducts.length
    }
    
    openModal(currentProducts[targetIdx])
  }

  const navPrevBtn = document.getElementById("modalProductPrev")
  const navNextBtn = document.getElementById("modalProductNext")
  const navPrevGlobalBtn = document.getElementById("modalProductPrevGlobal")
  const navNextGlobalBtn = document.getElementById("modalProductNextGlobal")

  if (navPrevBtn) {
    navPrevBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('prev')
    })
  }

  if (navNextBtn) {
    navNextBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('next')
    })
  }
  
  if (navPrevGlobalBtn) {
    navPrevGlobalBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('prev')
    })
  }

  if (navNextGlobalBtn) {
    navNextGlobalBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('next')
    })
  }

  if (backdrop) {
    backdrop.addEventListener("click", () => {
      closeModal()
    })
  }

  // Carousel navigation
  const prevBtn = document.getElementById("carouselPrev")
  const nextBtn = document.getElementById("carouselNext")

  if (prevBtn) {
    prevBtn.addEventListener("click", (e) => {
      e.stopPropagation()
      prevImage()
    })
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", (e) => {
      e.stopPropagation()
      nextImage()
    })
  }

  // Keyboard navigation
  document.addEventListener("keydown", (e) => {
    if (!modal.open) return

    if (e.key === "ArrowLeft") {
      prevImage()
    } else if (e.key === "ArrowRight") {
      nextImage()
    }

  })
}

function initializeProductsPage() {
  // Flatten all products from categories
  allProducts = []
  window.productsData.categories.forEach((category) => {
    category.products.forEach((product) => {
      allProducts.push({
        ...product,
        category: category.slug,
        categoryName: category.name,
      })
    })
  })

  if (!allProducts.length) {
    document.getElementById("productsGrid").innerHTML = `
      <div class="empty-state" role="alert">
        <h3>Products are unavailable right now</h3>
        <a href="">Try again</a>
      </div>`
    return
  }

  loadCategoriesSidebar()
  initializeMobileDropdown()
  bindGridCartControls()
  document.getElementById("searchInput")?.addEventListener("input", () => loadProducts(true))
  handleURLRouting()
}

function loadCategoriesSidebar() {
  const categoryList = document.getElementById("categoryList")
  if (!categoryList) return

  const categories = [{ name: 'All Categories', slug: 'all' }, ...window.productsData.categories]
  for (const category of categories) {
    const link = document.createElement('a')
    link.className = 'category-item'
    link.href = category.slug === 'all' ? baseUrl : `${baseUrl}?category=${encodeURIComponent(category.slug)}`
    link.textContent = category.name
    link.dataset.category = category.slug
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      selectCategory(category.slug)
    })
    categoryList.append(link)
  }
}

function selectCategory(categorySlug, options = {}) {
  const { updateUrl = true } = options
  currentCategory = categorySlug
  if (updateUrl) document.getElementById('searchInput').value = ''
  document.querySelectorAll(".category-item").forEach(item => {
    item.classList.toggle("active", item.dataset.category === currentCategory)
  })
  updateCategoryTrigger()

  // Update URL without page reload - proper URL handling
  if (updateUrl) {
    const newUrl = categorySlug === "all" ? baseUrl : `${baseUrl}?category=${categorySlug}`
    if (window.location.href !== newUrl) {
      window.history.pushState({}, "", newUrl)
    }
  }

  // Close mobile dropdown if open
  if (window.innerWidth <= 768) {
    const sidebar = document.querySelector(".categories-sidebar")
    const categoryList = document.getElementById("categoryList")
    if (sidebar) sidebar.classList.remove("active")
    if (categoryList) categoryList.classList.remove("active")
  }

  // Load filtered products
  loadProducts(updateUrl)
}

// Returns the currently filtered product list (same logic as loadProducts)
function getFilteredProducts() {
  const searchInput = document.getElementById("searchInput")
  const searchTerm = searchInput && searchInput.value.trim() ? searchInput.value.toLowerCase().trim() : ""

  if (searchTerm) {
    return allProducts.filter((product) => {
      const matchName = product.name.toLowerCase().includes(searchTerm);
      const matchBrand = product.brand && product.brand.toLowerCase().includes(searchTerm);
      const matchTags = product.tags && product.tags.some(t => {
        const lowerT = t.toLowerCase();
        if (searchTerm === 'egg' && lowerT.includes('eggless')) return false;
        return lowerT.includes(searchTerm);
      });
      return matchName || matchBrand || matchTags;
    });
  } else if (currentCategory !== "all") {
    return allProducts.filter((product) => product.category === currentCategory)
  }
  return allProducts
}

function loadProducts(scrollToResults = false) {
  const productsGrid = document.getElementById("productsGrid")
  if (scrollToResults && productsGrid.getBoundingClientRect().top < 0) {
    const headerHeight = document.querySelector('.header')?.offsetHeight || 0
    window.scrollBy(0, productsGrid.getBoundingClientRect().top - headerHeight - 16)
  }
  const filteredProducts = getFilteredProducts()

  if (filteredProducts.length === 0) {
    productsGrid.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-box-open"></i>
        <h3>No products found</h3>
        <p>Try adjusting your search or selecting a different category.</p>
      </div>
    `
    return
  }

  productsGrid.innerHTML = filteredProducts
    .map(
      (product) => {
        const shortName = product.shortName || product.name
        const hasPacks = packOptions(product).length > 0
        const tagsHtml = product.brand
          ? `<div class="product-card-tags"><span class="product-tag brand-tag">${product.brand}</span></div>`
          : ''
        return `
      <div class="product-card" data-product-slug="${product.slug}">
            <button class="share-btn" onclick="shareProduct('${product.slug}', event)" title="Share Product">
              <i class="fas fa-share"></i>
            </button>
        <div class="product-image">
          <img src="${product.image}" alt="${product.name}" loading="lazy" onerror="handleImageError(this);">
        </div>
        <div class="product-info">
          ${tagsHtml}
          <h3 class="product-name"><button type="button" class="product-open" aria-haspopup="dialog">${shortName}</button></h3>
          <div class="product-card-actions">
            <a href="${hasPacks ? '?product=' + product.slug : orderLink(product)}"
               target="_blank" rel="noopener" class="whatsapp-btn" aria-label="Order on WhatsApp">
              <i class="fab fa-whatsapp"></i>
              <span class="order-text">Order</span>
            </a>
            <button class="btn-add-to-cart" id="cartbtn-${product.slug}" data-slug="${product.slug}" title="${hasPacks ? 'Choose pack size' : 'Add to cart'}">
              <i class="fas fa-shopping-cart"></i>
              <span>Add</span>
            </button>
            ${hasPacks ? '' : `
              <div class="qty-stepper" hidden>
                <button class="qty-step-btn qty-step-minus" aria-label="Decrease quantity">−</button>
                <span class="qty-step-val" aria-live="polite"></span>
                <button class="qty-step-btn qty-step-plus" aria-label="Increase quantity">+</button>
              </div>`}
          </div>
        </div>
      </div>
    `;}
    )
    .join("")

  syncGridCart()
}

function syncGridCart() {
  const quantities = new Map()
  for (const item of window.GFICart.getCart()) {
    quantities.set(item.slug, (quantities.get(item.slug) || 0) + item.qty)
  }
  for (const card of document.querySelectorAll('#productsGrid .product-card')) {
    const qty = quantities.get(card.dataset.productSlug) || 0
    const previousQty = card.dataset.quantity
    if (previousQty === String(qty)) continue
    card.dataset.quantity = qty
    const button = card.querySelector('.btn-add-to-cart')
    const stepper = card.querySelector('.qty-stepper')
    if (!stepper) {
      // Multiple pack sizes need separate quantities in the dialog.
      button.classList.toggle('added', qty > 0)
      button.querySelector('span').textContent = qty ? String(qty) : 'Add'
      button.title = qty ? `Edit packs (${qty} in cart)` : 'Choose pack size'
      continue
    }
    const focused = document.activeElement
    button.hidden = qty > 0
    stepper.hidden = !qty
    stepper.querySelector('.qty-step-val').textContent = qty
    card.querySelector('.product-card-actions').classList.toggle('in-cart-mode', qty > 0)
    if (qty || previousQty !== undefined) {
      const product = allProducts.find(p => p.slug === card.dataset.productSlug)
      card.querySelector('.whatsapp-btn').href = orderLink(product, product.weight, qty || 1)
    }
    if (qty && focused === button) stepper.querySelector('.qty-step-plus').focus({ preventScroll: true })
    if (!qty && stepper.contains(focused)) button.focus({ preventScroll: true })
  }
}

function bindGridCartControls() {
  window.addEventListener('cart-change', syncGridCart)
  const grid = document.getElementById('productsGrid')
  grid.addEventListener('click', event => {
    const card = event.target.closest('.product-card')
    if (!card || event.target.closest('.share-btn')) return
    const product = allProducts.find(p => p.slug === card.dataset.productSlug)
    if (!product) return

    if (!packOptions(product).length) {
      if (event.target.closest('.whatsapp-btn')) return
      if (event.target.closest('.btn-add-to-cart, .qty-step-btn')) {
        changeQuantity(product, product.weight, event.target.closest('.qty-step-minus') ? -1 : 1)
        return
      }
      if (event.target.closest('.qty-stepper')) return
    }
    event.preventDefault()
    window.openProductModal(product)
  })
}

function initializeMobileDropdown() {
  const sidebar = document.querySelector(".categories-sidebar")
  const trigger = document.getElementById("categoryTrigger")
  if (!sidebar || !trigger) return

  trigger.addEventListener("click", (e) => {
    e.preventDefault()
    sidebar.classList.toggle("active")
    const categoryList = document.getElementById("categoryList")
    if (categoryList) {
      categoryList.classList.toggle("active")
    }
  })

  document.addEventListener("click", (e) => {
    if (!sidebar.contains(e.target)) {
      sidebar.classList.remove("active")
      const categoryList = document.getElementById("categoryList")
      if (categoryList) {
        categoryList.classList.remove("active")
      }
    }
  })
}

function updateCategoryTrigger() {
  const trigger = document.getElementById("categoryTrigger")
  if (!trigger) return
  if (currentCategory === "all") {
    trigger.textContent = "All Categories"
  } else {
    const category = window.productsData.categories.find((cat) => cat.slug === currentCategory)
    trigger.textContent = category ? category.name : "Categories"
  }
}

function shareProduct(productSlug, event) {
  event.stopPropagation()

  const product = allProducts.find((p) => p.slug === productSlug)
  if (!product) return

  // Create proper shareable URL
  const categoryParam = currentCategory !== "all" ? `?category=${currentCategory}&` : "?"
  const productUrl = `${baseUrl}${categoryParam}product=${productSlug}`
  const shareText = `Check out this gluten-free product: ${product.name} from Gluten Free India`

  // Check if native sharing is available (Android/iOS)
  if (navigator.share) {
    navigator
      .share({
        title: product.name,
        text: shareText,
        url: productUrl,
      })
      .catch((error) => {
        console.log("Error sharing:", error)
        fallbackShare(productUrl, shareText)
      })
  } else {
    fallbackShare(productUrl, shareText)
  }
}

function fallbackShare(url, text) {
  // Try to copy to clipboard first
  if (navigator.clipboard) {
    navigator.clipboard
      .writeText(url)
      .then(() => {
        showNotification("Product link copied to clipboard!", "success")
      })
      .catch(() => {
        // If clipboard fails, show share options
        showShareOptions(url, text)
      })
  } else {
    showShareOptions(url, text)
  }
}

function showShareOptions(url, text) {
  // Create a simple share menu
  const shareMenu = document.createElement("div")
  shareMenu.className = "share-menu"
  shareMenu.innerHTML = `
    <div class="share-menu-content">
      <h4>Share Product</h4>
      <div class="share-options">
        <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(text + " " + url)}" target="_blank" class="share-option">
          <i class="fab fa-whatsapp"></i>
          WhatsApp
        </a>
        <button onclick="copyToClipboard('${url}')" class="share-option">
          <i class="fas fa-copy"></i>
          Copy Link
        </button>
      </div>
      <button onclick="closeShareMenu()" class="share-close">Close</button>
    </div>
  `

  const host = document.querySelector('#productDetailModal[open]') || document.body
  host.appendChild(shareMenu)
  setTimeout(() => shareMenu.classList.add("active"), 10)
}

function copyToClipboard(text) {
  // Fallback for older browsers
  const textArea = document.createElement("textarea")
  textArea.value = text
  const host = document.querySelector('#productDetailModal[open]') || document.body
  host.appendChild(textArea)
  textArea.select()
  document.execCommand("copy")
  textArea.remove()
  showNotification("Link copied to clipboard!", "success")
  closeShareMenu()
}

function closeShareMenu() {
  const shareMenu = document.querySelector(".share-menu")
  if (shareMenu) {
    shareMenu.remove()
  }
}

// URL Routing - Fixed to handle proper URL structure
function handleURLRouting() {
  const urlParams = new URLSearchParams(window.location.search)
  const categoryParam = urlParams.get("category")
  const productParam = urlParams.get("product")

  const category = window.productsData.categories.find(c => c.slug === categoryParam)
  const targetCategory = category?.slug || "all"
  if (targetCategory !== currentCategory) {
    selectCategory(targetCategory, { updateUrl: false })
  }

  const product = allProducts.find(p => p.slug === productParam)
  if (product) window.openProductModal(product, { updateUrl: false })
  else window.closeProductModal({ updateUrl: false })
}

// Make functions globally available
window.selectCategory = selectCategory
window.shareProduct = shareProduct

// Declare showNotification function
function showNotification(message, type) {
  // Create notification element
  const notification = document.createElement("div")
  notification.className = `notification notification-${type}`
  notification.innerHTML = `
    <div class="notification-content">
      <i class="fas fa-${type === "success" ? "check-circle" : "exclamation-circle"}"></i>
      <span>${message}</span>
    </div>
  `

  // Add notification styles if not already present
  if (!document.querySelector("#notification-styles")) {
    const styles = document.createElement("style")
    styles.id = "notification-styles"
    styles.textContent = `
      .notification {
        position: fixed;
        top: 100px;
        right: 20px;
        background: white;
        padding: 1rem 1.5rem;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
        z-index: 4000;
        transform: translateX(400px);
        transition: transform 0.3s ease;
        border-left: 4px solid var(--primary-color);
      }
      .notification.show {
        transform: translateX(0);
      }
      .notification-success {
        border-left-color: #10b981;
      }
      .notification-error {
        border-left-color: #ef4444;
      }
      .notification-content {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
      .notification-success i {
        color: #10b981;
      }
      .notification-error i {
        color: #ef4444;
      }
    `
    document.head.appendChild(styles)
  }

  const host = document.querySelector('#productDetailModal[open]') || document.body
  host.appendChild(notification)

  setTimeout(() => notification.classList.add("show"), 100)
  setTimeout(() => {
    notification.classList.remove("show")
    setTimeout(() => notification.remove(), 300)
  }, 3000)
}
